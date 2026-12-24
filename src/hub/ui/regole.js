/* hub — LE REGOLE DEI CONTROLLI: quali accendere, con quali soglie, e la tabella delle lavorazioni
   collegate. Valgono per tutti i lavori su questo computer (shared/revisore/taratura-studio.ts).
   Gli strumenti si accorgono del cambio dalla memoria condivisa (evento «storage»). */
import { COLLEGATE, leggiCollegate } from '../../shared/revisore/collegate'
import { accesa, parametro, registro } from '../../shared/revisore/regole'
import { REGOLE_LAVORO } from '../../shared/revisore/regole-lavoro'
import { conParametro, conRegola, leggiScelte, scriviScelte } from '../../shared/revisore/taratura-studio'
import { REGOLE_ALTRE } from '../regole-documenti'
import { fotografiaSalvataggio } from './ia.js'
import { dlHub } from './progetto.js'
import { hubToast } from './shell.js'
import { studioCambiato } from './studio.js'
import { closeSettings } from './tema.js'

const REG = registro(REGOLE_LAVORO, REGOLE_ALTRE);
const LIVELLO = { errore: '✕ Da correggere', avviso: '⚠ Da guardare', nota: 'ℹ Promemoria' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const AREE = { qe: 'Quadro economico', crono: 'Cronoprogramma', psc: 'PSC', sal: 'SAL' };
const nomeArea = (a) => AREE[a] || a.charAt(0).toUpperCase() + a.slice(1);

function salva(s) {
  if (!scriviScelte(s)) hubToast('Non riesco a salvare la scelta: la memoria di questo computer è piena', { variant: 'bad' });
  else { fotografiaSalvataggio(); studioCambiato(); } // l'assistente controlla con le stesse regole
  disegna();
}
function disegna() {
  const box = document.getElementById('rg-body'); if (!box) return;
  const s = leggiScelte(), aperti = new Set([...box.querySelectorAll('details[open]')].map((d) => d.dataset.area)), fuoco = document.activeElement?.getAttribute?.('data-f');
  const gruppi = Map.groupBy ? Map.groupBy([...REG.values()], (r) => r.area) : [...REG.values()].reduce((m, r) => m.set(r.area, [...(m.get(r.area) || []), r]), new Map());
  const riga = (r) => {
    const on = accesa(r, s);
    return `<div class="rg-riga${on ? '' : ' is-spenta'}"><label><input type="checkbox" data-regola="${r.id}" data-f="${r.id}" ${on ? 'checked' : ''} ${r.ferma ? 'disabled' : ''}>
      <span><b>${esc(r.titolo)}</b> <small>${LIVELLO[r.livello]}${r.ferma ? ' · ferma l\'emissione: sempre accesa' : ''}</small><small>${esc(r.che)}</small></span></label>
      ${(r.parametri || []).map((p) => { const v = parametro(r, p.id, s); return `<label class="rg-num">${esc(p.etichetta)} <input class="ehb-input" type="number" step="any" min="${p.min}" max="${p.max}" value="${v}" data-di="${r.id}" data-par="${p.id}" data-f="${r.id}|${p.id}">${p.um ? ` ${esc(p.um)}` : ''}${v === p.valore ? '' : ` <small>di fabbrica ${p.valore}</small>`}</label>`; }).join('')}</div>`;
  };
  const cambiate = (s.spente || []).filter((id) => REG.has(id) && !REG.get(id).ferma).length + Object.keys(s.parametri || {}).filter((id) => REG.has(id)).length;
  box.innerHTML = `<p>Valgono per tutti i lavori, su questo computer. Una regola spenta non segnala più niente, e la stampa «Verifica interna» lo dice. Le note già messe nei lavori restano.</p>
    ${[...gruppi].map(([a, rr]) => { const off = rr.filter((r) => !accesa(r, s)).length; return `<details data-area="${a}" ${aperti.has(a) ? 'open' : ''}><summary>${esc(nomeArea(a))} <small>${rr.length} regol${rr.length === 1 ? 'a' : 'e'}${off ? ` · ${off} spent${off === 1 ? 'a' : 'e'}` : ''}</small></summary>${rr.map(riga).join('')}</details>`; }).join('')}
    <h4>Lavorazioni collegate</h4>
    <p>La tabella che fa domande come «c'è uno scavo: e il trasporto?». ${s.collegate ? `In uso quella dello studio, ${s.collegate.length} righe.` : `In uso quella di Quadra, ${COLLEGATE.length} righe.`} Si salva in un file di testo (JSON), si modifica e si ricarica.</p>
    <div class="bk-acts"><button class="ehb-btn" data-fa="scarica">↓ Salva la tabella</button><button class="ehb-btn" data-fa="carica">↑ Carica la tabella…</button>${s.collegate ? '<button class="ehb-btn ehb-btn--ghost" data-fa="tabella-quadra">Torna a quella di Quadra</button>' : ''}<input type="file" id="rg-file" accept=".json" hidden></div>
    <div class="bk-acts rg-fondo"><button class="ehb-btn" data-fa="fabbrica" ${cambiate ? '' : 'disabled'}>Rimetti tutte le regole come di fabbrica</button></div>`;
  if (fuoco) [...box.querySelectorAll('[data-f]')].find((x) => x.getAttribute('data-f') === fuoco)?.focus();
}
async function carica(input) {
  const f = input.files && input.files[0]; input.value = ''; if (!f) return;
  try {
    const x = JSON.parse(await f.text());
    leggiCollegate(x); // dice quale riga non va
    salva({ ...leggiScelte(), collegate: x }); hubToast(`Tabella dello studio in uso: ${x.length} righe`);
  } catch (e) { hubToast(`Tabella non caricata, resta quella di prima. ${e instanceof SyntaxError ? 'Il file non è un JSON valido.' : e.message}`, { variant: 'bad' }); }
}
function cambia(e) {
  const t = e.target;
  if (t.id === 'rg-file') { carica(t); return; }
  if (t.dataset.regola) { salva(conRegola(leggiScelte(), REG, t.dataset.regola, t.checked)); return; }
  if (t.dataset.par) {
    try { salva(conParametro(leggiScelte(), REG, t.dataset.di, t.dataset.par, t.value.trim() === '' ? null : Number(t.value))); }
    catch (err) { hubToast(err.message, { variant: 'bad' }); disegna(); }
  }
}
function premi(e) {
  const fa = e.target.closest?.('[data-fa]')?.dataset.fa; if (!fa) return;
  const s = leggiScelte();
  if (fa === 'scarica') dlHub(JSON.stringify(s.collegate || COLLEGATE, null, 2), 'lavorazioni-collegate.json', 'application/json');
  if (fa === 'carica') document.getElementById('rg-file').click();
  if (fa === 'tabella-quadra') { const { collegate: _via, ...resto } = s; salva(resto); }
  if (fa === 'fabbrica') salva(s.collegate ? { collegate: s.collegate } : {});
}
export function openRegole() {
  closeSettings(); disegna();
  const o = document.getElementById('regole-overlay'), box = document.getElementById('rg-body'); if (!o || !box) return;
  box.onchange = cambia; box.onclick = premi;
  o.classList.add('open');
}
export function closeRegole() { document.getElementById('regole-overlay')?.classList.remove('open'); }
