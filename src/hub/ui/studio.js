/* hub — IL MIO STUDIO: i dati dello studio in una pagina, la cartella che li tiene uguali fra i
   computer e il backup automatico (app desktop). Gli strumenti leggono sempre la copia di questo
   computer (localStorage): qui la si confronta con i file della cartella (shared/memoria-studio/allinea.ts;
   i file li scrive il guscio, cartella-studio.js). Se la cartella non risponde si lavora lo stesso. */
import { PARTI, allinea, anteprima, chiaveDi, esporta, importa, valida } from '../../shared/memoria-studio'
import { elencoPrezzariSalvati, prezzariDisponibili, tuttiIPrezzari } from '../../shared/prezzari/archivio'
import { AMBITI_NORMATIVI } from '../../shared/lavoro/normativa'
import { PROFILI } from '../../shared/lavoro/incarico'
import { quandoDetto } from '../../shared/lavoro-condiviso'
import { leggiProfilo, firmaDi } from '../../shared/studio/profilo'
import { aggiornato, conTecnico, leggiTecnici, schedaDi, scriviTecnici, usaTecnico } from '../../shared/studio/tecnici'
import { leggiPredefiniti, proponiCommessa, schemaCommessaNo, scriviPredefiniti } from '../../shared/studio/predefiniti'
import { GENERI, campiDi, cercaContatti, leggiRubrica, scriviRubrica } from '../../shared/studio/rubrica'
import { leggiSchemi, scriviSchemi } from '../../shared/stampe/schemi'
import { leggiScelte } from '../../shared/revisore/taratura-studio'
import { openModal } from '../../shared/ui/components/modal'
import { aziendaSalvata, companyLogoHtml, recapitiAzienda, studio } from '../data/companies'
import { cambiaCartelle, cartelleHtml } from '../studio-cartelle'
import { broadcastCompany, renderAuthProfile } from './auth.js'
import { bkCompanyId, bkStudio, openBackup } from './backup.js'
import { launchApp } from './frames.js'
import { inviaRecenti } from './progetto.js'
import { fotografiaSalvataggio } from './ia.js'
import { openRegole } from './regole.js'
import { apriPaginaDi, apriTecnico, conDocumenti } from './revisioni-nav.js'
import { hubToast } from './shell.js'
import { closeSettings } from './tema.js'

const nativo = () => (window.ehubNative && typeof window.ehubNative.studio === 'function' ? window.ehubNative : null);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const attendi = (ms) => new Promise((r) => setTimeout(r, ms));
const GIORNO = 864e5, VECCHIO = 14 * GIORNO;

/* ── 1. la cartella ─────────────────────────────────────────────────────── */
const CHIAVE_BASE = 'quadra:studio-allineato'; // com'erano i dati all'ultimo allineamento, solo impronte
const leggiBase = () => { try { const b = JSON.parse(localStorage.getItem(CHIAVE_BASE) || 'null'); return b && typeof b.id === 'string' && b.parti ? b : null; } catch { return null; } };
let esito = null;      // { ts, errore?, illeggibili? }
let inCorso = null, daRifare = false, attesa = null;

/* Quello che si ridisegna quando i dati cambiano da un'altra parte. */
function avvisa(cambiate) {
  if (cambiate.includes('azienda')) { renderAuthProfile(); broadcastCompany(); }
  if (cambiate.length) fotografiaSalvataggio();
}
async function allineaParte(n, p, base) {
  const chiave = chiaveDi(p, bkCompanyId());
  for (let giro = 0; giro < 6; giro++) {
    const f = await n.studio('leggi', { parte: p.id });
    if (f.error) throw new Error(f.error);
    if (f.illeggibile) return { illeggibile: true };
    const qui = localStorage.getItem(chiave);
    let mio = null, rotto = false;
    try { mio = qui ? JSON.parse(qui) : null; } catch { rotto = true; } // rovinato non vuol dire cancellato
    const e = allinea(p, mio, f.manca ? undefined : f.dati, rotto ? null : base.parti[p.id] || null);
    // prima si mette al sicuro la versione che non resta, poi si tocca questa copia
    if (e.daParte.length) {
      const r = await n.studio('da-parte', { parte: p.id, elementi: e.daParte }); if (r.error) throw new Error(r.error);
      if (localStorage.getItem(chiave) !== qui) continue;
    }
    if (e.cambiatoMio || rotto) localStorage.setItem(chiave, JSON.stringify(e.valore));
    if (e.cambiatoSuo) {
      const w = await n.studio('scrivi', { parte: p.id, dati: e.valore, firma: f.firma || null });
      if (w.error) throw new Error(w.error);
      if (w.illeggibile) return { illeggibile: true };
      // un altro computer ha scritto nel frattempo: si rilegge. La base resta quella di prima.
      if (w.cambiato || w.occupato) { await attendi(300 * (giro + 1)); continue; }
    }
    // la base si segna solo quando il file ha davvero quei dati
    const b = leggiBase(); base.parti = { ...(b && b.id === base.id ? b.parti : base.parti), [p.id]: e.base };
    localStorage.setItem(CHIAVE_BASE, JSON.stringify(base));
    return { cambiata: e.cambiatoMio, daParte: e.daParte.length };
  }
  throw new Error(`«${p.nome}» è occupata da un altro computer`);
}
async function giroStudio() {
  const n = nativo(); if (!n) return;
  const r = await n.studio('prepara');
  if (r.error) { esito = { ts: esito?.ts, errore: r.error }; return; }
  let base = leggiBase();
  if (!base || base.id !== r.id) {
    // il primo allineamento con questa cartella: prima una copia di quello che c'è qui
    const b = await faiBackup();
    if (b.errore) { esito = { errore: `prima serve una copia dei dati, e non si è fatta: ${b.errore}` }; return; }
    base = { id: r.id, parti: {} };
  }
  const cambiate = [], illeggibili = []; let daParte = 0;
  try {
    for (const p of PARTI) {
      const x = await allineaParte(n, p, base);
      if (x.illeggibile) illeggibili.push(p.nome);
      if (x.cambiata) cambiate.push(p.id);
      daParte += x.daParte || 0;
    }
    esito = { ts: Date.now(), ...(illeggibili.length ? { illeggibili } : {}) };
  } catch (e) { esito = { ts: esito?.ts, errore: String((e && e.message) || e) }; }
  avvisa(cambiate);
  if (daParte) hubToast(`${daParte === 1 ? 'Un dato dello studio è cambiato' : `${daParte} dati dello studio sono cambiati`} anche da un altro computer: vale quello della cartella, il tuo è in «Da parte».`, { warn: true });
}
/** Tiene uguali questa copia e la cartella. Un giro alla volta; chi lo chiede durante, lo fa rifare. */
export function allineaStudio() {
  if (!nativo()) return Promise.resolve();
  if (inCorso) { daRifare = true; return inCorso; }
  inCorso = (async () => { do { daRifare = false; await giroStudio(); } while (daRifare); })().catch((e) => { esito = { errore: String((e && e.message) || e) }; }).finally(() => { inCorso = null; ridisegna(); });
  return inCorso;
}
/** Un dato dello studio è cambiato qui: fra poco si allinea. */
export function studioCambiato() { if (!nativo()) return; clearTimeout(attesa); attesa = setTimeout(allineaStudio, 2500); }

/* ── 2. il backup automatico ────────────────────────────────────────────── */
async function faiBackup() {
  const n = nativo(); if (!n) return {};
  const dump = esporta(localStorage, { companyId: bkCompanyId(), studio: bkStudio() });
  if (!Object.keys(dump.parti).length) return { vuoto: true };
  const r = await n.studio('backup', { testo: JSON.stringify(dump) });
  return r.error ? { errore: r.error } : r;
}
/* I prezzari importati pesano: ognuno nel suo file, solo quando cambia, uno alla volta. */
async function backupPrezzari() {
  const n = nativo(), elenco = (await elencoPrezzariSalvati().catch(() => [])).map((p) => ({ nome: p.filename, firma: `${p.salvato || 0}|${p.n}` }));
  if (!elenco.length) return;
  const { mancano } = await n.studio('prezzari-mancanti', { elenco });
  if (!mancano || !mancano.length) return;
  const nomi = new Map(mancano.map((p) => [p.nome, p]));
  for (const rec of await tuttiIPrezzari()) {
    const p = nomi.get(rec.filename); if (!p) continue;
    const dump = { ...esporta(localStorage, { studio: bkStudio(), parti: ['-'] }), prezzari: [rec] };
    const r = await n.studio('backup-prezzario', { prezzario: p, testo: JSON.stringify(dump) });
    if (r.error) throw new Error(r.error);
  }
}
async function backupAutomatico() {
  const r = await faiBackup();
  try { await backupPrezzari(); } catch (e) { r.errore = r.errore || String((e && e.message) || e); }
  if (r.errore) hubToast(`Il backup dei dati dello studio non si è fatto: ${r.errore}`, { warn: true });
  else if (r.ripiego) hubToast('La cartella dei backup non risponde: la copia dei dati dello studio è su questo computer', { warn: true });
  return r;
}
/** All'avvio, fuori dalla strada: prima il backup, poi la cartella; poi ogni tanto. */
export function initStudio() {
  if (!nativo()) return;
  const chiavi = new Set(PARTI.map((p) => chiaveDi(p, bkCompanyId())));
  window.addEventListener('storage', (e) => { if (chiavi.has(e.key)) studioCambiato(); });
  setTimeout(async () => { await backupAutomatico(); await allineaStudio(); }, 6000);
  setInterval(allineaStudio, 5 * 60 * 1000);
  setInterval(backupAutomatico, 4 * 60 * 60 * 1000);
  let ultimo = 0;
  window.addEventListener('focus', () => { if (Date.now() - ultimo > 60000) { ultimo = Date.now(); allineaStudio(); } });
}
/* gancio per le prove dell'app vera (scripts/e2e) */
window.__quadraStudio = { allinea: () => allineaStudio(), backup: () => backupAutomatico(), esito: () => esito };

/* ── 3. la pagina ───────────────────────────────────────────────────────── */
let stato = null, prezzari = [];
const aperta = () => !!document.getElementById('studio-overlay')?.classList.contains('open');
const ridisegna = () => { if (aperta()) carica(); };
const opzioni = (voci, val, vuota) => `<option value="">${esc(vuota)}</option>` + voci.map(([v, t]) => `<option value="${esc(v)}" ${v === val ? 'selected' : ''}>${esc(t)}</option>`).join('');
const riga = (etichetta, controllo, nota = '') => `<label class="ms-riga"><span>${esc(etichetta)}</span>${controllo}${nota ? `<small>${nota}</small>` : ''}</label>`;

/* La cartella comune (cartella-unica.js) e quella dei lavori: due scelte, una volta per computer. */
function sezUnica() {
  if (!stato || !window.ehubNative.cartellaUnica) return '';
  const u = stato.unica, l = stato.lavori, fuori = u ? u.parti.filter((p) => !p.dentro) : [];
  const b = (fa, testo, no) => `<button class="ehb-btn ehb-btn--ghost" data-fa="${fa}" ${no ? 'disabled' : ''}>${testo}</button>`;
  return `<h4>La cartella comune</h4>
    <p>Dati dello studio${conRubrica ? ', rubrica' : ''} e modelli, di solito su un NAS: si sceglie una volta per computer, la stessa per tutti.</p>
    ${u && u.manca ? '<p class="bk-warn">La cartella adesso non risponde. Si lavora con la copia dei dati che sta su questo computer.</p>' : ''}
    ${u ? `<p class="st-dove">${esc(u.cartella)}</p>` : ''}
    ${fuori.length ? `<p>${fuori.map((p) => `${esc(p.nome)}: ${esc(p.cartella)}.`).join(' ')}</p>` : ''}
    <div class="bk-acts"><button class="ehb-btn" data-fa="unica-scegli">${u ? 'Cambia' : 'Scegli la'} cartella…</button>${u ? b('unica-prova', 'Prova la cartella') + b('unica-apri', 'Apri', u.manca) : ''}</div>
    <h4>La cartella dei lavori</h4>
    <p>Quella che contiene i lavori, ognuno nella sua cartella. ${conRubrica ? 'Qui dentro si cercano i lavori dell\'elenco, e da' : 'Da'} qui partono «Apri» e il primo «Salva»: dove mettere il file lo dici tu.</p>
    ${l && l.manca ? '<p class="bk-warn">La cartella adesso non risponde.</p>' : ''}
    ${l ? `<p class="st-dove">${esc(l.cartella)}</p>` : ''}
    <div class="bk-acts"><button class="ehb-btn" data-fa="unica-scegli-lavori">${l ? 'Cambia' : 'Scegli la'} cartella…</button>${l ? b('unica-prova-lavori', 'Prova la cartella') + b('unica-apri-lavori', 'Apri', l.manca) + b('unica-lascia-lavori', 'Non usarla') : ''}</div>`;
}
const esitoProva = (pp) => pp.every((p) => p.ok) ? 'Si legge, si scrive, e un lavoro lo prende uno alla volta.'
  : pp.filter((p) => !p.ok).map((p) => `Non si riesce a ${p.che}: ${p.errore}`).join(' ');
async function unica(fa) {
  const n = window.ehubNative, azione = fa.slice('unica-'.length);
  const r = await n.cartellaUnica(azione);
  if (r.canceled) return;
  if (r.error) { hubToast(r.error, { warn: true }); return; }
  if (azione.startsWith('apri')) return;
  if (azione.endsWith('-lavori') && r.ok) {
    await carica(); inviaRecenti(); // la pagina iniziale rilegge i lavori da lì
    if (azione === 'lascia-lavori') { hubToast('L\'elenco torna ai lavori recenti e alle loro cartelle'); return; }
    if (r.prova.every((p) => p.ok)) { hubToast('Cartella dei lavori scelta'); return; }
    await openModal({ title: 'Cartella scelta, con un avviso', message: `${r.radice}. ${esitoProva(r.prova)} Se nelle cartelle dei singoli lavori si può scrivere, va bene così.`, actions: [{ label: 'Ho capito', variant: 'accent', value: true }] });
    return;
  }
  if (!r.parti) { // la prova da sola, o una cartella che non va bene
    await openModal({ title: r.prova.every((p) => p.ok) ? 'La cartella va bene' : 'La cartella non va bene', message: `${r.radice}. ${esitoProva(r.prova)}`, actions: [{ label: 'Chiudi', variant: 'accent', value: true }] });
    await carica(); return;
  }
  const body = document.createElement('div');
  body.innerHTML = `<p class="st-dove">${esc(r.radice)}</p><p>${esc(esitoProva(r.prova))}</p>
    ${r.parti.map((p) => p.uguale ? `<p><b>${esc(p.nome)}</b>: già qui.</p>` : `<label class="ms-riga"><span>${esc(p.nome)}</span><select class="ehb-select" data-parte="${p.id}">
      <option value="usa">${p.cE ? 'Usa quella della cartella' : 'Creala nella cartella'}</option>${p.oggi ? `<option value="tieni" ${p.tieni ? 'selected' : ''}>Lascia ${esc(p.oggi)}</option>` : ''}</select></label>`).join('')}
    <p class="hub-guide-note">Niente si sposta, e i lavori restano dove sono. I dati dello studio di questo computer si uniscono a quelli della cartella; i modelli si copiano, se la cartella non ne ha.</p>`;
  const v = await openModal({ title: 'La cartella comune', body, largo: true, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Usa questa cartella', variant: 'accent', value: true }] });
  if (v !== true) return;
  const u = await n.cartellaUnica('usa', { tieni: [...body.querySelectorAll('select')].filter((x) => x.value === 'tieni').map((x) => x.dataset.parte) });
  if (u.error) { hubToast(`La cartella non si è preparata: ${u.error}`, { warn: true }); return; }
  await allineaStudio(); await carica(); inviaRecenti(); // la pagina iniziale rilegge i lavori da lì
  hubToast(esito?.errore ? `Cartella scelta, ma i dati dello studio non sono allineati: ${esito.errore}` : 'Cartella comune scelta', esito?.errore ? { warn: true } : {});
}
function sezCartella() {
  if (!stato) return '<p>I dati dello studio stanno in questo browser. Nell\'app desktop hanno una cartella loro, e una copia automatica.</p>';
  const e = esito || {}, b = stato.backup, vecchio = b.scelta && (!b.ultimo || (b.controllato || b.ultimo) < Date.now() - VECCHIO);
  const guaio = stato.manca || e.errore ? `<p class="bk-warn">${stato.manca ? 'La cartella adesso non risponde' : `Non allineata: ${esc(e.errore)}`}. Si lavora con la copia di questo computer; quando torna, i cambiamenti si riuniscono.</p>` : '';
  // dentro la cartella unica si cambia quella, non questa
  const dentro = !!stato.unica && stato.unica.parti.some((p) => p.dentro && p.cartella === stato.cartella);
  return `<h4>Dati dello studio</h4><p>${dentro ? 'Libreria delle voci, modelli, regole, tecnici e predefiniti, uguali per tutti i computer.' : `Libreria delle voci, modelli, regole, tecnici e predefiniti stanno in una cartella, un file per parte. Mettila su un disco condiviso e scegli la stessa sugli altri computer: tutti hanno gli stessi dati.`}</p>
    ${guaio}${e.illeggibili ? `<p class="bk-warn">Non si leggono, e non li tocco: ${esc(e.illeggibili.join(', '))}. Forse la cartella si sta ancora sincronizzando.</p>` : ''}
    <p class="st-dove">${dentro ? 'Studio di Quadra' : esc(stato.cartella)}${e.ts ? ` · allineata ${esc(quandoDetto(new Date(e.ts).toISOString()))}` : ''}</p>
    <div class="bk-acts">${dentro ? '' : '<button class="ehb-btn" data-fa="cartella">Cambia cartella…</button>'}<button class="ehb-btn ehb-btn--ghost" data-fa="apri-cartella">Apri</button><button class="ehb-btn ehb-btn--ghost" data-fa="allinea">Allinea adesso</button>${stato.scelta && !dentro ? '<button class="ehb-btn ehb-btn--ghost" data-fa="cartella-predefinita">Di nuovo in Documenti</button>' : ''}</div>
    <h4>Backup automatico</h4>
    <p>${b.ultimo ? `Ultima copia ${esc(quandoDetto(new Date(b.ultimo).toISOString()))}${b.controllato && b.controllato - b.ultimo > 60000 ? `; da allora niente è cambiato (controllato ${esc(quandoDetto(new Date(b.controllato).toISOString()))})` : ''}.` : 'Nessuna copia ancora: si fa da sola quando c\'è qualcosa da salvare.'}</p>
    ${b.manca ? '<p class="bk-warn">La cartella dei backup non risponde: finché non torna, le copie vanno su questo computer.</p>' : vecchio ? '<p class="bk-warn">Il backup in questa cartella è vecchio: controlla che si possa scrivere.</p>' : b.scelta ? '' : '<p class="bk-warn">Le copie sono su questo stesso computer: se si rompe si perdono. Scegli un altro disco, o una cartella sincronizzata.</p>'}
    <p class="st-dove">${esc(b.cartella)}</p>
    <div class="bk-acts"><button class="ehb-btn" data-fa="scegli-backup">Cambia cartella…</button><button class="ehb-btn ehb-btn--ghost" data-fa="apri-backup">Apri</button><button class="ehb-btn ehb-btn--ghost" data-fa="riprendi" ${b.elenco.length ? '' : 'disabled'}>Riprendi una copia…</button><button class="ehb-btn ehb-btn--ghost" data-fa="backup-dati">Esporta o importa…</button>${b.scelta ? '<button class="ehb-btn ehb-btn--ghost" data-fa="backup-predefinito">Di nuovo su questo computer</button>' : ''}</div>`;
}
function sezStudio() {
  const c = aziendaSalvata() ? studio() : null;
  const io = leggiProfilo(), tt = leggiTecnici(), mia = schedaDi(tt, io);
  return `<h4>Studio e tecnici</h4>
    <div class="st-elenco"><div class="st-riga">${c ? companyLogoHtml(c, 'side-co__logo') : ''}<span><b>${esc(c ? c.name : 'Nome, logo e recapiti dello studio')}</b><small>${esc(c ? recapitiAzienda(c) || 'nessun recapito' : 'compaiono nelle intestazioni dei documenti')}</small></span><button class="ehb-btn ehb-btn--ghost" data-fa="azienda">Modifica…</button></div>
    ${tt.map((t) => `<div class="st-riga"><span><b>${esc(firmaDi(t.profilo))}</b><small>${esc([t.profilo.ordine, t.profilo.iscrizione && `n. ${t.profilo.iscrizione}`].filter(Boolean).join(' · ') || 'iscrizione da scrivere')}${t === mia ? ' · lavora su questo computer' : ''}</small></span>${t === mia ? '' : `<button class="ehb-btn ehb-btn--ghost" data-fa="usa-tecnico" data-id="${esc(t.id)}">Lavora qui</button>`}<button class="ehb-btn ehb-btn--ghost" data-fa="togli-tecnico" data-id="${esc(t.id)}">Togli</button></div>`).join('')}</div>
    <div class="bk-acts"><button class="ehb-btn" data-fa="scheda">La mia scheda…</button>${io.nome && !(mia && aggiornato(mia, io)) ? `<button class="ehb-btn" data-fa="metti-tecnico" title="Entra nella cartella dello studio, con codice fiscale e recapiti">${mia ? `Aggiorna ${esc(firmaDi(io))} nell'elenco` : `＋ Aggiungi ${esc(firmaDi(io))} ai tecnici`}</button>` : ''}</div>`;
}
/* La rubrica dei committenti e delle imprese (edizione completa): si corregge qui, si sceglie in «Dati del lavoro». */
const conRubrica = PARTI.some((p) => p.id === 'rubrica');
function sezRubrica() {
  if (!conRubrica) return '';
  const n = leggiRubrica().length;
  return `<h4>Rubrica</h4><div class="st-elenco"><div class="st-riga"><span><b>Committenti, enti e imprese</b><small>${n ? `${n} ${n === 1 ? 'scheda' : 'schede'}` : 'si riempie da «Dati del lavoro», o da qui'}</small></span><button class="ehb-btn ehb-btn--ghost" data-fa="rubrica">Apri…</button></div></div>`;
}
async function apriRubrica(cercato = '') {
  const body = document.createElement('div');
  body.innerHTML = `<p>Scelti in «Dati del lavoro», i dati si copiano nel lavoro: correggere una scheda non cambia i lavori già fatti.</p>
    <input class="ehb-input" type="search" placeholder="Cerca: nome, comune, codice fiscale" aria-label="Cerca nella rubrica"><div class="st-elenco ms-rubrica"></div>`;
  const cerca = body.querySelector('input'), box = body.querySelector('.ms-rubrica'); let scelta = null;
  const riempi = () => {
    const cc = cercaContatti(leggiRubrica(), cerca.value);
    box.innerHTML = cc.map((c) => `<div class="st-riga"><span><b>${esc(c.nome)}</b><small>${esc([GENERI.find((g) => g.id === c.genere).nome, c.indirizzo, c.pec].filter(Boolean).join(' · '))}</small></span><button class="ehb-btn ehb-btn--ghost" data-id="${esc(c.id)}">Apri…</button></div>`).join('') || '<div class="st-riga"><span><small>Nessuna scheda.</small></span></div>';
  };
  cerca.value = cercato; cerca.oninput = riempi; riempi();
  // «Apri…» sulla riga chiude questa finestra e apre la scheda
  box.onclick = (e) => { const b = e.target.closest('button[data-id]'); if (!b) return; scelta = b.dataset.id; [...body.closest('.ehb-modal').querySelectorAll('button')].find((x) => x.textContent === 'Chiudi').click(); };
  const v = await openModal({ title: 'Rubrica', body, largo: true, actions: [{ label: 'Chiudi', variant: 'ghost', value: 'chiudi' }, { label: '＋ Nuova scheda…', value: 'nuova' }] });
  if (!scelta && v !== 'nuova') { disegna(); return; }
  await schedaRubrica(leggiRubrica().find((c) => c.id === scelta) || null);
  await apriRubrica(cerca.value);
}
async function schedaRubrica(c) {
  const body = document.createElement('div'); let bozza = { genere: 'ente', ...(c || {}) };
  const raccogli = () => { for (const i of body.querySelectorAll('[data-c]')) bozza[i.dataset.c] = i.value.trim(); return bozza; };
  const riempi = () => {
    body.innerHTML = `<label class="ms-riga"><span>Che cos'è</span><select class="ehb-select" data-c="genere">${GENERI.map((g) => `<option value="${g.id}" ${g.id === bozza.genere ? 'selected' : ''}>${esc(g.nome)}</option>`).join('')}</select></label>
      ${campiDi(bozza.genere).map((x) => `<label class="ms-riga"><span>${esc(x.etichetta)}</span><input class="ehb-input" data-c="${x.campo}" value="${esc(bozza[x.campo])}"></label>`).join('')}`;
    body.querySelector('select').onchange = () => { raccogli(); riempi(); };
  };
  riempi();
  const v = await openModal({ title: c ? c.nome : 'Nuova scheda', body, largo: true, actions: [{ label: 'Annulla', variant: 'ghost', value: null }, ...(c ? [{ label: 'Togli dalla rubrica', value: 'togli' }] : []), { label: 'Salva', variant: 'accent', value: 'salva' }] });
  const cc = leggiRubrica();
  if (v === 'togli' && await chiedi(`Togliere ${c.nome} dalla rubrica?`, 'I lavori che hanno i suoi dati non cambiano.', 'Togli')) scriviRubrica(cc.filter((x) => x.id !== c.id));
  else if (v === 'salva') {
    raccogli();
    if (!bozza.nome) { hubToast('Senza nome la scheda non si salva', { warn: true }); return; }
    const nuova = { ...bozza, id: c ? c.id : `c${Date.now().toString(36)}` };
    if (!scriviRubrica(cc.some((x) => x.id === nuova.id) ? cc.map((x) => (x.id === nuova.id ? nuova : x)) : [...cc, nuova])) hubToast('Non riesco a salvare: la memoria di questo computer è piena', { warn: true });
  } else return;
  studioCambiato();
}
function sezNuovi() {
  const p = leggiPredefiniti(), no = p.commessa ? null : '';
  return `<h4>Un lavoro nuovo parte da qui</h4><p>Si propongono all'avvio, e si possono cambiare. I lavori che ci sono già restano come sono.</p>
    ${riga('Prezzario', `<select class="ehb-select" data-pre="prezzario">${opzioni([...prezzari, ...(p.prezzario && !prezzari.some(([id]) => id === p.prezzario) ? [[p.prezzario, 'quello scelto non è su questo computer']] : [])], p.prezzario, 'l\'ultimo usato')}</select>`)}
    ${riga('Normativa edilizia', `<select class="ehb-select" data-pre="ambito">${opzioni(AMBITI_NORMATIVI.filter((a) => a.stato === 'attivo').map((a) => [a.id, a.nome]), p.ambito, 'quella di Quadra')}</select>`, 'per i lavori privati')}
    ${riga('Incarico', `<select class="ehb-select" data-pre="incarico">${opzioni(PROFILI.map((x) => [x.id, x.titolo]), p.incarico, 'da scegliere ogni volta')}</select>`)}
    ${riga('Codice della commessa', `<input class="ehb-input" data-pre="commessa" value="${esc(p.commessa || '')}" placeholder="per esempio {aa}-{nnn}">`, no === null ? `il prossimo: <b>${esc(proponiCommessa(p))}</b>` : '{aaaa} o {aa} l\'anno, {n} {nn} {nnn} il numero')}`;
}
function sezAltro() {
  const s = leggiScelte(), n = (s.spente || []).length + Object.keys(s.parametri || {}).length, ss = leggiSchemi();
  return `<h4>Modelli, regole e stampe</h4><div class="st-elenco">
    ${nativo() ? '<div class="st-riga"><span><b>Carta intestata e modelli</b><small>carta intestata, testi ricorrenti e modelli dei documenti</small></span><button class="ehb-btn ehb-btn--ghost" data-fa="modelli">Apri la cartella</button></div>' : ''}
    ${conDocumenti() ? '<div class="st-riga"><span><b>Lettere e modelli da compilare</b><small>coi dati del lavoro aperto</small></span><button class="ehb-btn ehb-btn--ghost" data-fa="compila">Apri…</button></div>' : ''}
    <div class="st-riga"><span><b>Modelli di struttura</b><small>categorie e WBS da riusare</small></span><button class="ehb-btn ehb-btn--ghost" data-fa="azienda">Apri…</button></div>
    <div class="st-riga"><span><b>Regole dei controlli</b><small>${n ? `${n} ${n === 1 ? 'cambiata' : 'cambiate'} dallo studio` : 'quelle di Quadra'}</small></span><button class="ehb-btn ehb-btn--ghost" data-fa="regole">Apri…</button></div>
    ${ss.map((x) => `<div class="st-riga"><span><b>${esc(x.nome)}</b><small>schema di stampa</small></span><button class="ehb-btn ehb-btn--ghost" data-fa="togli-schema" data-id="${esc(x.id)}">Togli</button></div>`).join('')}</div>
    ${ss.length ? '' : '<p>Gli schemi di stampa si salvano dall\'anteprima di una stampa: «Opzioni», «Salva come schema…».</p>'}
    <p class="hub-guide-note">Tema, densità, dimensione del testo e colonne sono di chi usa questo computer: non vanno nella cartella dello studio.</p>`;
}
function disegna() {
  const box = document.getElementById('ms-body'); if (!box) return;
  const alto = box.scrollTop, fuoco = document.activeElement?.closest?.('#ms-body') ? document.activeElement.getAttribute('data-pre') || document.activeElement.getAttribute('data-ca') : null;
  box.innerHTML = sezUnica() + sezCartella() + sezStudio() + sezRubrica() + sezNuovi() + cartelleHtml(leggiPredefiniti()) + sezAltro();
  box.scrollTop = alto;
  if (fuoco) [...box.querySelectorAll('[data-pre],[data-ca]')].find((x) => (x.getAttribute('data-pre') || x.getAttribute('data-ca')) === fuoco)?.focus();
}
async function carica() {
  if (nativo()) { const r = await nativo().studio('stato'); if (r && !r.error) stato = r; }
  try { prezzari = (await prezzariDisponibili()).map((x) => [x.id, x.nome || x.id]); } catch { prezzari = []; }
  disegna();
}
function salvaPredefiniti(p) {
  if (!scriviPredefiniti(p)) hubToast('Non riesco a salvare: la memoria di questo computer è piena', { warn: true });
  studioCambiato(); disegna();
}
function cambia(e) {
  const t = e.target, p = leggiPredefiniti();
  if (t.dataset.pre === 'commessa') {
    const v = t.value.trim(), no = v ? schemaCommessaNo(v) : null;
    if (no) { hubToast(no, { warn: true }); return; }
    salvaPredefiniti({ ...p, commessa: v || undefined });
  } else if (t.dataset.pre) salvaPredefiniti({ ...p, [t.dataset.pre]: t.value || undefined });
  else if (t.dataset.ca) { try { salvaPredefiniti(cambiaCartelle(p, t.dataset.ca, t.type === 'checkbox' ? t.checked : t.value)); } catch (err) { hubToast(err.message, { warn: true }); disegna(); } }
}
/* Riprendere una copia: si guarda che cosa ha, poi si unisce o si torna com'era. */
async function riprendi() {
  const n = nativo(), body = document.createElement('div');
  body.innerHTML = `<p>Che cosa farne: <b>unire</b> aggiunge quello che qui non c'è più; <b>tornare com'era</b> rimette le parti di quella copia al posto di quelle di adesso, anche per gli altri computer dello studio.</p><label class="st-lavoro">Copia <select class="ehb-select">${stato.backup.elenco.map((x, i) => `<option value="${i}">${esc(quandoDetto(new Date(x.ts).toISOString()))}</option>`).join('')}</select></label><ul data-che></ul>`;
  let j = null;
  const mostra = async () => {
    const r = await n.studio('leggi-backup', { file: stato.backup.elenco[Number(body.querySelector('select').value)].file });
    try { j = JSON.parse(r.testo); if (!valida(j)) j = null; } catch { j = null; }
    body.querySelector('[data-che]').innerHTML = j ? anteprima(j).map((x) => `<li>${esc(x.parte.nome)}: ${x.parte.unico ? 'sì' : x.n}</li>`).join('') : '<li>questa copia non si legge: scegline un\'altra</li>';
  };
  body.querySelector('select').onchange = mostra; await mostra();
  const v = await openModal({ title: 'Riprendi una copia', body, actions: [{ label: 'Annulla', variant: 'ghost', value: null }, { label: 'Torna com\'era', value: 'sostituisci' }, { label: 'Unisci', variant: 'accent', value: 'unisci' }] });
  if (!v || !j) return;
  if (v === 'sostituisci') { const b = await faiBackup(); if (b.errore) { hubToast(`Prima serve una copia di adesso, e non si è fatta: ${b.errore}`, { warn: true }); return; } }
  const ee = importa(localStorage, j, { companyId: bkCompanyId(), modo: v });
  avvisa(ee.map((x) => x.parte.id)); await allineaStudio(); await carica();
  hubToast(v === 'unisci' ? `Copia unita: ${ee.reduce((s, x) => s + Math.max(0, x.dopo - x.prima), 0)} elementi ripresi` : 'I dati dello studio sono tornati quelli della copia');
}
async function premi(e) {
  const b = e.target.closest?.('button[data-fa]'); if (!b) return;
  const fa = b.dataset.fa, id = b.dataset.id, n = nativo();
  const vai = (f) => { closeStudio(); f(); };
  if (fa === 'azienda') return vai(() => launchApp('amministrazione'));
  if (fa === 'compila') return vai(() => apriPaginaDi('documenti', 'modelli'));
  if (fa === 'regole') return vai(openRegole);
  if (fa === 'scheda') return vai(apriTecnico);
  if (fa === 'rubrica') return apriRubrica();
  if (fa === 'backup-dati') return vai(openBackup);
  if (fa === 'modelli') { const r = await n.modelli('apri-cartella'); if (r.error) hubToast(r.error, { warn: true }); return; }
  if (fa === 'usa-tecnico') { const t = leggiTecnici().find((x) => x.id === id); if (t && await chiedi(`Su questo computer lavora ${firmaDi(t.profilo)}?`, 'La sua scheda prende il posto di quella di adesso. Firma i lavori dove non è scelto un tecnico.', 'Sì, lavora qui')) { usaTecnico(t); renderAuthProfile(); } disegna(); return; }
  if (fa === 'metti-tecnico') { scriviTecnici(conTecnico(leggiTecnici(), leggiProfilo(), `t${Date.now().toString(36)}`)); studioCambiato(); disegna(); return; }
  if (fa === 'togli-tecnico') { const t = leggiTecnici().find((x) => x.id === id); if (t && await chiedi(`Togliere ${firmaDi(t.profilo)}?`, 'Si toglie dall\'elenco dello studio. Nei lavori che firma resta il nome: iscrizione, codice fiscale e PEC saranno da completare.', 'Togli')) { scriviTecnici(leggiTecnici().filter((x) => x.id !== id)); studioCambiato(); } disegna(); return; }
  if (fa === 'togli-schema') { const s = leggiSchemi().find((x) => x.id === id); if (s && await chiedi(`Togliere lo schema «${s.nome}»?`, 'Le stampe già fatte non cambiano.', 'Togli')) { scriviSchemi(leggiSchemi().filter((x) => x.id !== id)); studioCambiato(); } disegna(); return; }
  if (b.dataset.ca) { salvaPredefiniti(cambiaCartelle(leggiPredefiniti(), b.dataset.ca, true)); return; }
  if (fa === 'allinea') { await allineaStudio(); hubToast(esito?.errore ? `Non allineata: ${esito.errore}` : 'Dati dello studio allineati', esito?.errore ? { warn: true } : {}); return; }
  if (fa.startsWith('unica-')) return unica(fa);
  if (fa === 'riprendi') return riprendi();
  const r = await n.studio(fa === 'cartella' ? 'scegli-cartella' : fa);
  if (r.error) hubToast(r.error, { warn: true });
  if (r.ok && /cartella/.test(fa) && !/^apri/.test(fa)) await allineaStudio();
  if (r.ok && /backup/.test(fa) && !/^apri/.test(fa)) await backupAutomatico();
  await carica();
}
const chiedi = async (title, message, si) => (await openModal({ title, message, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: si, variant: 'accent', value: true }] })) === true;
export async function openStudio() {
  closeSettings(); await carica();
  const box = document.getElementById('ms-body'); box.onclick = premi; box.onchange = cambia;
  document.getElementById('studio-overlay')?.classList.add('open');
}
export function closeStudio() {
  document.getElementById('studio-overlay')?.classList.remove('open');
  const b = document.getElementById('ms-body'); if (b) b.innerHTML = ''; // righe nascoste nella pagina non ne restano
}
