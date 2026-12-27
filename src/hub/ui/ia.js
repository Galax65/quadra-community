/* hub — L'ASSISTENTE IA (ia.js lato app, scripts/mcp/LEGGIMI.md).

   Tre cose, tutte facoltative e solo nell'app desktop:
   1. il PANNELLO «Assistente IA» (Impostazioni): collega con un clic Claude, LM Studio,
      Cursor o Windsurf (scrive la voce nella loro configurazione), oppure dà la
      configurazione da copiare per gli altri. Niente terminale.
   2. la FOTOGRAFIA del lavoro aperto: con un assistente collegato, quella che Lavoro
      condivide (app:condividi) va anche, un secondo dopo l'ultima modifica, nella
      cartella dati: l'assistente legge quello che si vede, anche non salvato.
   3. le PROPOSTE: quando il server ne lascia un pacchetto per questa finestra, lo si
      consegna a Lavoro (hub:richiesta «proposte»), che lo mostra da rivedere.
   4. i PREZZARI IMPORTATI: l'assistente non può leggerli dal browser, e finché è collegato
      se ne tiene una copia nella cartella dati (shared/prezzari/per-assistente.ts).
   Senza assistente collegato non si scrive niente e Quadra resta com'è. */
import { elencoPrezzariSalvati, righePrezzarioSalvato } from '../../shared/prezzari/archivio'
import { impacchettaImportato, pianoCopia } from '../../shared/prezzari/per-assistente'
import { CHIAVE_PROFILO, statoProfilo } from '../../shared/studio/profilo'
import { CHIAVE_TECNICI } from '../../shared/studio/tecnici'
import { profiloDelLavoro } from '../../shared/studio/tecnico-lavoro'
import { NON_LEGGIBILE_DA_QUI, avvisoVersioni, proposteInAttesa, salvataggio } from '../../shared/lavoro/stato-assistente'
import { CHIAVE_REGOLE, leggiScelte } from '../../shared/revisore/taratura-studio'
import { CHIAVE_REGOLE_STUDIO, leggiRegoleStudio } from '../../shared/bim/libreria-regole'
import { hubState } from './bus.js'
import { APP_REGISTRY } from '../data/registry'
import { launchApp, loadedFrames } from './frames.js'
import { pendingRestore, percorsoCorrente, projectDirty } from './progetto.js'
import { escHtml, hubToast } from './shell.js'
import { closeSettings } from './tema.js'

const nativo = () => (window.ehubNative && typeof window.ehubNative.ia === 'function' ? window.ehubNative : null);
let attivo = false;
let stato = null;

export async function initIa() {
  const n = nativo();
  if (!n) return; // nel browser non c'è niente da collegare
  const voce = document.getElementById('set-ia');
  if (voce) voce.hidden = false;
  try { stato = await n.ia('stato'); attivo = !!stato.attivo; } catch { attivo = false; }
  if (typeof n.onIaProposte === 'function') n.onIaProposte(() => { consegnaProposte(); });
  // il profilo del tecnico si scrive in Lavoro: cambiato, l'assistente deve sapere quali campi ci sono
  window.addEventListener('storage', (e) => { if ([CHIAVE_PROFILO, CHIAVE_TECNICI, CHIAVE_REGOLE, CHIAVE_REGOLE_STUDIO].includes(e.key)) scriviFoto(); });
  if (attivo) { consegnaProposte(); copiaPrezzari(); }
}

/* ── 2. la fotografia del lavoro aperto ─────────────────────────────────── */
let attesaFoto = null, ultimaFoto = null, ultimiDocumenti = null, ultimiGuidati = null;
/* Documenti non ancora aperto in questa sessione: il suo stato è quello del progetto, in attesa. */
const documentiDelProgetto = () => ultimiDocumenti || pendingRestore['documenti'] || null;
/** Che cosa c'è in Documenti, per la barra: ha dei dati? ci sono proposte da rivedere? (Anche se non è aperto.) */
export function statoDocumenti() {
  const s = documentiDelProgetto() || {}, n = (x) => (x && typeof x === 'object' ? Object.keys(x).length : 0) > 0;
  return { dati: ['schede', 'aggiunti', 'capitolati', 'composti', 'emissioni', 'riaperte', 'testi', 'comuni'].some(k => n(s[k])), proposte: n(s.proposte) };
}
function scriviFoto() {
  if (!attivo || !nativo() || !ultimaFoto) return;
  clearTimeout(attesaFoto);
  attesaFoto = setTimeout(() => {
    nativo().ia('aperto', { percorso: percorsoCorrente() || null, nome: hubState.name || '', lavoro: ultimaFoto, documenti: documentiDelProgetto(), guidati: ultimiGuidati, profilo: statoProfilo(profiloDelLavoro(ultimaFoto), ultimaFoto?.dati?.progettista), daSalvare: projectDirty, studio: { controlli: leggiScelte(), regoleBim: leggiRegoleStudio() } }).catch(() => {});
  }, 1000);
}
/* Salvato, o con modifiche in sospeso: anche questo l'assistente lo sa. */
export const fotografiaSalvataggio = () => scriviFoto();
export function fotografiaLavoro(dati) { ultimaFoto = dati; scriviFoto(); }
/* Lo stato di Documenti (elenchi, schede, PSC, fascicolo, manutenzione, CAM…) e i modelli Word
   dello studio in uso, perché l'assistente veda le stesse domande e sezioni: vanno con il lavoro. */
export function fotografiaDocumenti(dati) {
  ultimiDocumenti = (dati && dati.stato) || null;
  ultimiGuidati = (dati && dati.guidati) || null;
  scriviFoto();
}

/* ── 4. i prezzari importati ────────────────────────────────────────────── */
let copiaInCorso = false, daRicopiare = false;
/* Uno alla volta: un prezzario regionale pesa diversi MB. Chi cambia l'archivio durante la copia la fa rifare. */
export async function copiaPrezzari() {
  const n = nativo();
  if (!n || !attivo) return;
  if (copiaInCorso) { daRicopiare = true; return; }
  copiaInCorso = true;
  try {
    const { copiati } = await n.ia('prezzari');
    if (!Array.isArray(copiati)) return;
    const archivio = await elencoPrezzariSalvati();
    const piano = pianoCopia(archivio, copiati);
    for (const id of piano.togli) await n.ia('togli-prezzario', { id });
    for (const { id, filename, firma } of piano.scrivi) {
      const rows = await righePrezzarioSalvato(filename);
      const r = await n.ia('prezzario', { id, firma, pacchetto: JSON.stringify(impacchettaImportato(archivio.find((x) => x.filename === filename), rows)) });
      if (r && r.error) throw new Error(r.error);
    }
  } catch (e) { console.warn('Prezzari per l\'assistente non aggiornati:', e); }
  finally { copiaInCorso = false; if (daRicopiare) { daRicopiare = false; copiaPrezzari(); } }
}

/* ── 3. le proposte arrivate ────────────────────────────────────────────── */
let consegnaInCorso = false;
export async function consegnaProposte() {
  const n = nativo();
  if (!n || !attivo || consegnaInCorso) return;
  consegnaInCorso = true;
  try {
    const r = await n.ia('in-attesa');
    const mio = percorsoCorrente() || null;
    for (const { destinazione = {}, pacchetto } of (r && r.proposte) || []) {
      // per questa finestra: lo stesso file, o (lavoro non salvato) lo stesso posto
      const perMe = destinazione.percorso ? destinazione.percorso === mio : destinazione.posto === r.posto;
      if (!perMe) continue;
      // un ritiro: chi l'aveva mandato toglie un suo pacchetto ancora da rivedere
      if (pacchetto.ritira) {
        const dove = ['lavoro', ...(APP_REGISTRY.some(a => a.id === 'documenti') && pacchetto.documenti ? ['documenti'] : [])];
        const manca = dove.find(id => !loadedFrames[id]);
        if (manca) { launchApp(manca); return; }
        for (const id of dove) loadedFrames[id].contentWindow.postMessage({ type: 'hub:richiesta', da: 'ia', richiesta: { cosa: 'ritira-proposte', id: pacchetto.ritira, da: pacchetto.da } }, '*');
        await n.ia('prese', { id: pacchetto.id });
        continue;
      }
      // la parte per Documenti va a Documenti (solo nella completa); il resto a Lavoro
      const { documenti, ...resto } = pacchetto;
      const perDocumenti = Array.isArray(documenti) && documenti.length && APP_REGISTRY.some(a => a.id === 'documenti');
      const quante = (k) => (Array.isArray(resto[k]) ? resto[k].length : 0);
      const nv = quante('voci'), perLavoro = nv + quante('analisi') + quante('testi') + quante('campi') + quante('qe') + quante('modifiche') + quante('misureSal') + quante('atti') + quante('giornale') + quante('economie') + quante('riserve') + quante('articoli') + quante('analisiModifiche') + quante('crono') + quante('completa') + quante('pratiche');
      const servono = [...(perLavoro || !perDocumenti ? ['lavoro'] : []), ...(perDocumenti ? ['documenti'] : [])];
      const manca = servono.find(id => !loadedFrames[id]);
      if (manca) { launchApp(manca); return; } // si riprende quando è pronto (app:ready)
      if (perLavoro || !perDocumenti) loadedFrames['lavoro'].contentWindow.postMessage({ type: 'hub:richiesta', da: 'ia', richiesta: { cosa: 'proposte', pacchetto: resto } }, '*');
      if (perDocumenti) loadedFrames['documenti'].contentWindow.postMessage({ type: 'hub:richiesta', da: 'ia', richiesta: { cosa: 'proposte', pacchetto: { id: pacchetto.id, ts: pacchetto.ts, da: pacchetto.da, titolo: pacchetto.titolo, fonti: pacchetto.fonti, sostituisce: pacchetto.sostituisce, quante: pacchetto.quante, documenti } } }, '*');
      await n.ia('prese', { id: pacchetto.id });
      // voci, analisi, testi, dati del lavoro, righe del quadro economico, documenti: tutto conta
      const tutte = perLavoro + (perDocumenti ? documenti.length : 0);
      const cosa = nv === tutte ? `${nv} ${nv === 1 ? 'voce' : 'voci'}` : tutte === 1 ? 'una cosa' : `${tutte} cose`;
      const dove = perDocumenti && perLavoro ? 'nel lavoro e fra i documenti' : perDocumenti ? 'fra i documenti' : 'nel lavoro';
      hubToast(`${pacchetto.da || 'L\'assistente'} propone ${cosa}${pacchetto.titolo ? ` («${pacchetto.titolo}»)` : ''}: le trovi ${dove}, da accettare o scartare.`);
    }
  } catch { /* si riprova al prossimo arrivo */ } finally { consegnaInCorso = false; }
}

/* ── 1. il pannello ─────────────────────────────────────────────────────── */
function rigaCliente(c) {
  const st = c.errore ? 'Configurazione illeggibile'
    : c.collegato ? (c.aggiornato ? 'Collegato' : 'Collegato a un\'altra copia di Quadra')
    : c.presente ? 'Da collegare' : 'Non trovato su questo computer';
  const azioni = c.errore ? ''
    : c.collegato
      ? `${c.aggiornato ? '' : `<button class="ehb-btn ehb-btn--accent" onclick="iaCollega('${c.id}')">Aggiorna</button>`}<button class="ehb-btn" onclick="iaScollega('${c.id}')">Scollega</button>`
      : `<button class="ehb-btn ehb-btn--accent" onclick="iaCollega('${c.id}')" ${c.presente ? '' : 'title="L\'assistente non sembra installato: la configurazione si prepara lo stesso, per quando lo installerai"'}>Collega</button>`;
  return `
    <div class="ia-row${c.collegato ? ' is-on' : ''}${c.presente || c.collegato ? '' : ' is-assente'}">
      <span class="ia-row__t">
        <b>${escHtml(c.nome)}</b>
        <small>${escHtml(st)}${c.collegato || c.presente ? ` · ${escHtml(c.nota)}` : ''}${c.errore ? ` · ${escHtml(c.errore)}` : ''}</small>
      </span>
      <span class="ia-row__a">${azioni}</span>
    </div>`;
}

/* Le stesse righe che l'assistente legge con «stato_quadra». */
function statoCollegamento() {
  if (!attivo) return '';
  const server = stato.server || [], p = stato.prezzari || {};
  const attesa = proposteInAttesa([...((ultimaFoto && ultimaFoto.proposte) || []), ...((documentiDelProgetto() || {}).proposte || [])]);
  const riga = (k, v) => `<li><b>${escHtml(k)}</b> ${v}</li>`;
  const chi = server.map((s) => {
    const a = avvisoVersioni(stato.versione, s.versione, s.cliente);
    return a ? `<p class="bk-warn">${escHtml(a)}.</p>` : '';
  }).join('');
  return `
    <details class="ia-altri" open>
      <summary>Stato del collegamento</summary>
      ${chi}
      <ul>
        ${riga('Quadra', escHtml(stato.versione || ''))}
        ${riga('Assistenti aperti', server.length ? server.map((s) => `${escHtml(s.cliente)} (server ${escHtml(s.versione)})`).join(', ') : 'nessuno in questo momento')}
        ${riga('Lavoro aperto', ultimaFoto ? `${escHtml(hubState.name || 'senza nome')} — ${escHtml(salvataggio(percorsoCorrente() || null, projectDirty))}` : 'nessuno')}
        ${riga('Prezzari che vede', `${Number(p.programma) || 0} del programma, ${Number(p.importati) || 0} importati da te`)}
        ${riga('Proposte da rivedere', attesa.length ? escHtml(attesa.join(', ')) : 'nessuna')}
        ${riga('Non può leggere', escHtml(NON_LEGGIBILE_DA_QUI.join('; ')))}
      </ul>
    </details>`;
}

export function renderIa() {
  const box = document.getElementById('ia-body');
  if (!box || !stato) return;
  if (!stato.disponibile) {
    box.innerHTML = '<p class="bk-warn">In questa copia di Quadra manca il server per gli assistenti (<code>mcp/quadra-mcp.cjs</code>). Nell\'app installata c\'è già; dai sorgenti si prepara con <code>npm run build:web</code>.</p>';
    return;
  }
  box.innerHTML = `
    <p>Collega l'assistente IA che usi già: potrà leggere il <b>lavoro aperto</b>, cercare nei <b>prezzari</b> e <b>proporre voci</b> per il computo. Non modifica niente da sé: le proposte arrivano nel lavoro e sei tu ad accettarle, correggerle o scartarle, con descrizione e prezzo presi dal prezzario.</p>
    <div class="ia-list">${stato.clienti.map(rigaCliente).join('')}</div>
    ${statoCollegamento()}
    <details class="ia-altri">
      <summary>Un altro assistente</summary>
      <p>Per un assistente che non è nell'elenco (Claude Code, Gemini, un altro programma compatibile MCP) copia questa configurazione nelle sue impostazioni MCP, poi spunta la casella.</p>
      <div class="bk-acts">
        <button class="ehb-btn" onclick="iaCopiaConfigurazione()">Copia la configurazione</button>
        <label class="ia-manuale"><input type="checkbox" ${stato.manuale ? 'checked' : ''} onchange="iaManuale(this.checked)"> Ho collegato un altro assistente</label>
      </div>
    </details>
    <p class="hub-guide-note">Quadra funziona uguale senza assistente. Quello che l'assistente legge (il lavoro aperto) va al servizio IA che usi, salvo i modelli sul computer come LM Studio. ChatGPT per ora si collega solo a server in rete, non a un programma sul computer: con Quadra non si può collegare.</p>`;
}

async function aggiornaStato(promessa) {
  try {
    const r = await promessa;
    if (r && r.error) { hubToast(r.error, { variant: 'bad' }); return null; }
    stato = r; attivo = !!r.attivo;
    renderIa();
    if (attivo && ultimaFoto) fotografiaLavoro(ultimaFoto);
    if (attivo) copiaPrezzari();
    return r;
  } catch (e) { hubToast(String(e && e.message || e), { variant: 'bad' }); return null; }
}

export async function openIa() {
  closeSettings();
  const n = nativo();
  if (!n) return;
  document.getElementById('ia-overlay')?.classList.add('open');
  await aggiornaStato(n.ia('stato'));
}
export function closeIa() { document.getElementById('ia-overlay')?.classList.remove('open'); }

export async function iaCollega(id) {
  const r = await aggiornaStato(nativo().ia('collega', { cliente: id }));
  if (r && r.esito) hubToast(`Collegato. ${r.esito.nota || ''}`);
}
export async function iaScollega(id) {
  const r = await aggiornaStato(nativo().ia('scollega', { cliente: id }));
  if (r) hubToast('Scollegato: l\'assistente non vede più Quadra.');
}
export async function iaManuale(si) { await aggiornaStato(nativo().ia('manuale', { si })); }
export async function iaCopiaConfigurazione() {
  try { await navigator.clipboard.writeText(stato.configurazione); hubToast('Configurazione copiata.'); }
  catch { prompt('Copia questa configurazione:', stato.configurazione); }
}
