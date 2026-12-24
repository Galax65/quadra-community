/* hub — LE VERSIONI PRECEDENTI di un lavoro (app desktop). Le copie le fa il guscio a ogni «Salva»
   (storico.js, main.js); qui si elencano con data e importo, si guardano in sola lettura e si
   ripristinano, sempre in un file NUOVO: quello di adesso non si tocca. */
import { riassuntoFile } from '../../shared/lavoro/controllo-file'
import { quandoDetto } from '../../shared/lavoro-condiviso'
import { parseProgettoQuadra } from '../../shared/progetto-quadra'
import { apriRecente, guardaVersione, percorsoCorrente } from './progetto.js'
import { hubToast } from './shell.js'
import { closeSettings } from './tema.js'

const nativo = () => (window.ehubNative && typeof window.ehubNative.storico === 'function' ? window.ehubNative : null);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const euro = (n) => '€ ' + n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
let scelto = null, dati = null, giro = 0;

export function initStorico() { const v = document.getElementById('set-storico'); if (v && nativo()) v.hidden = false; }

const descrivi = (r) => (!r ? 'leggo…' : r.rovinata ? 'la copia non si legge' : `${r.revisione}${r.importo == null ? '' : ` · ${euro(r.importo)}`} · ${r.voci === 1 ? 'una voce' : `${r.voci} voci`}${r.sal ? ` · ${r.sal} SAL` : ''}`);
function disegna() {
  const box = document.getElementById('st-body'); if (!box || !dati) return;
  const vv = dati.versioni, altri = dati.lavori.some((l) => l.percorso === scelto) || !scelto ? dati.lavori : [{ percorso: scelto, nome: scelto.split(/[\\/]/).pop().replace(/\.(quadra|ehub)$/i, '') }, ...dati.lavori];
  box.innerHTML = `<p>A ogni «Salva» Quadra tiene una copia del lavoro: le 10 più recenti, una al giorno per 30 giorni, una al mese.</p>
    ${altri.length ? `<label class="st-lavoro">Lavoro <select class="ehb-select" data-fa="lavoro">${altri.map((l) => `<option value="${esc(l.percorso)}" ${l.percorso === scelto ? 'selected' : ''} title="${esc(l.percorso)}">${esc(l.nome)}${l.manca ? ' (il file non c\'è più)' : ''}</option>`).join('')}</select></label>` : ''}
    <div class="st-elenco">${vv.map((v, i) => `<div class="st-riga" data-i="${i}"><span><b>${esc(quandoDetto(new Date(v.ts).toISOString()))}</b><small>${esc(descrivi(v.riassunto))}</small></span>
      <button class="ehb-btn ehb-btn--ghost" data-fa="guarda" ${v.riassunto?.rovinata ? 'disabled' : ''}>Guarda</button><button class="ehb-btn" data-fa="ripristina" ${v.riassunto?.rovinata ? 'disabled' : ''}>Ripristina come copia</button></div>`).join('') || `<div class="bk-empty">${scelto ? 'Di questo lavoro non c\'è ancora nessuna copia: la prima si fa col prossimo «Salva».' : 'Non c\'è ancora nessuna copia: la prima si fa col primo «Salva».'}</div>`}</div>
    <h4>Dove stanno le copie</h4>
    ${dati.manca ? '<p class="bk-warn">La cartella scelta adesso non risponde: finché non torna, le copie nuove vanno nella cartella dati di Quadra, su questo computer.</p>' : ''}
    <p class="st-dove">${esc(dati.cartella)}${dati.scelta ? '' : ' (su questo computer)'}</p>
    <div class="bk-acts"><button class="ehb-btn" data-fa="cartella">Cambia cartella…</button><button class="ehb-btn ehb-btn--ghost" data-fa="apri">Apri la cartella</button>${dati.scelta ? '<button class="ehb-btn ehb-btn--ghost" data-fa="predefinita">Torna a quella di Quadra</button>' : ''}</div>
    <p class="hub-guide-note">Cambiando cartella, le copie già fatte restano dove sono e si vedono ancora qui.</p>`;
}
/* Data e importo si leggono dalla copia una volta, e il guscio se li ricorda. */
async function riassumi() {
  const n = nativo(), mio = ++giro;
  for (const v of dati.versioni) {
    if (v.riassunto) continue;
    let r;
    try { const x = await n.storico('leggi', { file: v.file }); if (x.error) throw new Error(x.error); r = riassuntoFile(parseProgettoQuadra(x.content)); } catch { r = { rovinata: true }; }
    if (mio !== giro) return; // intanto si è scelto un altro lavoro
    v.riassunto = r;
    if (!r.rovinata) n.storico('annota', { file: v.file, riassunto: r });
    const s = document.querySelector(`#st-body .st-riga[data-i="${dati.versioni.indexOf(v)}"]`);
    if (s) { s.querySelector('small').textContent = descrivi(r); if (r.rovinata) s.querySelectorAll('button').forEach((b) => { b.disabled = true; }); }
  }
}
async function carica() {
  const r = await nativo().storico('elenco', { percorso: scelto });
  if (!r || r.error) { hubToast('Non riesco a leggere le versioni' + (r && r.error ? ': ' + r.error : ''), { variant: 'bad' }); return false; }
  dati = r;
  // nessun lavoro aperto: si parte da quello salvato per ultimo
  if (!scelto && r.lavori.length) { scelto = r.lavori[0].percorso; return carica(); }
  disegna(); riassumi();
  return true;
}
async function cartella(azione) {
  const r = await nativo().storico(azione);
  if (r && r.error) hubToast(r.error, { variant: 'bad' });
  if (r && r.ok && azione !== 'apri-cartella') { giro++; await carica(); }
}
async function premi(e) {
  const b = e.target.closest?.('button[data-fa]'); if (!b) return;
  const fa = b.dataset.fa, v = dati.versioni[Number(b.closest('.st-riga')?.dataset.i)];
  if (fa === 'guarda') { closeStorico(); await guardaVersione(scelto, v); }
  if (fa === 'ripristina') await ripristinaVersione(scelto, v.file);
  if (fa === 'cartella') await cartella('scegli-cartella');
  if (fa === 'predefinita') await cartella('cartella-predefinita');
  if (fa === 'apri') await cartella('apri-cartella');
}
/** Scrive la versione in un file nuovo, accanto al lavoro, e lo apre. */
export async function ripristinaVersione(percorso, file) {
  const r = await nativo().storico('ripristina', { percorso, file });
  if (!r || !r.path) { hubToast('Non ripristinata: ' + ((r && r.error) || 'errore sconosciuto'), { variant: 'bad' }); return false; }
  closeStorico();
  await apriRecente(r.path);
  hubToast(percorsoCorrente() === r.path ? `Ripristinata in un file nuovo → ${r.path}` : `La copia è pronta, ma non l'ho aperta → ${r.path}`);
  return true;
}
export async function openStorico(percorso) {
  if (!nativo()) return;
  closeSettings(); giro++;
  scelto = percorso || percorsoCorrente() || null;
  if (!(await carica())) return;
  const box = document.getElementById('st-body');
  box.onclick = premi;
  box.onchange = (e) => { if (e.target.dataset.fa === 'lavoro') { scelto = e.target.value; giro++; carica(); } };
  document.getElementById('storico-overlay')?.classList.add('open');
}
export function closeStorico() { giro++; document.getElementById('storico-overlay')?.classList.remove('open'); }
