/* hub — LA RICERCA DEI COMANDI (⌘K, Ctrl+K su Windows): una casella sola per tutto quello che si può
   fare adesso. Mette insieme i comandi di Quadra, le voci dell'albero (Lavoro e Documenti) e i comandi
   della pagina aperta, che lo strumento manda via bus (hub:elenca-comandi → app:comandi). Niente
   comandi nuovi: ognuno è lo stesso che si trova al suo posto, e qui si cerca per nome.

   Qui passano anche le scorciatoie del file (⌘S, ⇧⌘S, ⌘O, ⌘N): arrivano dal menu dell'app, dalla
   tastiera dell'hub o da dentro uno strumento (app:scorciatoia). */
import { cercaComandi } from '../engine/comandi'
import { enabledApps } from './auth.js'
import { currentId, launchApp, loadedFrames } from './frames.js'
import { openAppearance, openCredits, openGuide, openLegal } from './guida.js'
import { archivioLavoro, newProgettoQuadra, openProgettoQuadra, saveProgettoQuadra, saveProgettoQuadraAs } from './progetto.js'
import { openRegole } from './regole.js'
import { documentiInVista, nodiPerRicerca } from './revisioni-nav.js'
import { toggleSidebar } from './shell.js'
import { openStorico } from './storico.js'
import { openStudio } from './studio.js'
import { toggleTheme } from './tema.js'

const mac = /mac/i.test(navigator.platform || '');
export const tasto = (lettera, maiusc = false) => (mac ? `${maiusc ? '⇧' : ''}⌘${lettera}` : `Ctrl+${maiusc ? 'Maiusc+' : ''}${lettera}`);

const diQuadra = () => [
  { etichetta: 'Nuovo lavoro', dove: 'File', tasti: window.ehubNative ? tasto('N') : '', fai: newProgettoQuadra },
  { etichetta: 'Apri un lavoro…', dove: 'File', tasti: tasto('O'), fai: openProgettoQuadra },
  { etichetta: 'Salva', dove: 'File', tasti: tasto('S'), fai: () => esegui('salva') },
  { etichetta: 'Salva con nome…', dove: 'File', tasti: tasto('S', true), fai: () => esegui('salva-nome') },
  ...(window.ehubNative ? [{ etichetta: 'Versioni precedenti', dove: 'File', cerca: 'storico ripristina', fai: () => openStorico() },
    { etichetta: 'Archivio del lavoro…', dove: 'File', cerca: 'zip copia allegati impronte consegna archivia', fai: () => esegui('archivio') }] : []),
  { etichetta: 'Il mio studio', dove: 'Impostazioni', cerca: 'tecnici logo carta intestata predefiniti cartella backup commessa', fai: () => openStudio() },
  { etichetta: 'Regole dei controlli', dove: 'Impostazioni', cerca: 'revisore avvisi', fai: () => openRegole() },
  { etichetta: 'Aspetto', dove: 'Impostazioni', cerca: 'palette colori font carattere dimensione testo densità compatta animazioni ombre', fai: openAppearance },
  { etichetta: 'Tema chiaro o scuro', dove: 'Impostazioni', tasti: 'T', fai: () => toggleTheme() },
  { etichetta: 'Apri o chiudi la barra laterale', dove: 'Impostazioni', tasti: 'B', fai: toggleSidebar },
  ...enabledApps().filter(a => a.id !== currentId && (a.id !== 'documenti' || documentiInVista())).map(a => ({ etichetta: `Vai a ${a.name}`, dove: 'Strumenti', cerca: a.tagline || '', fai: () => launchApp(a.id) })),
  { etichetta: 'Guida', dove: 'Aiuto', tasti: 'F1', cerca: 'manuale istruzioni', fai: openGuide },
  { etichetta: 'Note legali', dove: 'Aiuto', fai: openLegal },
  { etichetta: 'Crediti', dove: 'Aiuto', fai: openCredits },
];

let elenco = [], visti = [], scelto = 0, dellaPagina = [], prima = null;
const $ = (id) => document.getElementById(id);
const aperta = () => !!$('comandi') && !$('comandi').hidden;

function componi() {
  if (!$('comandi')) {
    const d = document.createElement('div');
    d.id = 'comandi'; d.hidden = true;
    d.innerHTML = `<div class="cmd-box" role="dialog" aria-modal="true" aria-label="Cerca un comando">
      <input id="cmd-q" type="text" role="combobox" aria-expanded="true" aria-controls="cmd-lista" aria-autocomplete="list" aria-label="Cerca un comando o una pagina" placeholder="Cerca un comando o una pagina…" autocomplete="off" spellcheck="false">
      <div id="cmd-lista" role="listbox" aria-label="Comandi"></div>
      <div class="cmd-piede">↑ ↓ per scegliere · Invio per aprire · Esc per chiudere</div></div>`;
    document.body.append(d);
    d.addEventListener('mousedown', (e) => { if (e.target === d) chiudiComandi(); });
    $('cmd-q').addEventListener('input', () => { scelto = 0; disegna(); });
    $('cmd-q').addEventListener('keydown', tasti);
    $('cmd-lista').addEventListener('click', (e) => { const r = e.target.closest('[data-i]'); if (r) avvia(Number(r.dataset.i)); });
  }
  elenco = [...dellaPagina, ...nodiPerRicerca(), ...diQuadra()];
}

function disegna() {
  visti = cercaComandi(elenco, $('cmd-q').value);
  scelto = Math.min(scelto, Math.max(0, visti.length - 1));
  const lista = $('cmd-lista');
  lista.replaceChildren(...(visti.length ? visti.map((c, i) => {
    const r = document.createElement('div');
    r.className = 'cmd-riga' + (i === scelto ? ' is-scelto' : '');
    r.id = `cmd-${i}`; r.dataset.i = i; r.setAttribute('role', 'option'); r.setAttribute('aria-selected', String(i === scelto));
    if (c.titolo) r.title = c.titolo;
    const t = document.createElement('span'); t.className = 'cmd-t'; t.textContent = c.etichetta;
    const d = document.createElement('span'); d.className = 'cmd-d'; d.textContent = c.dove || '';
    r.append(t, d);
    if (c.tasti) { const k = document.createElement('kbd'); k.textContent = c.tasti; r.append(k); }
    return r;
  }) : [Object.assign(document.createElement('div'), { className: 'cmd-vuoto', textContent: 'Nessun comando con queste parole' })]));
  $('cmd-q').setAttribute('aria-activedescendant', visti.length ? `cmd-${scelto}` : '');
  lista.querySelector('.is-scelto')?.scrollIntoView({ block: 'nearest' });
}

function tasti(e) {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); chiudiComandi(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); e.stopPropagation();
    if (visti.length) scelto = (scelto + (e.key === 'ArrowDown' ? 1 : -1) + visti.length) % visti.length;
    disegna();
  } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); avvia(scelto); }
  else if (e.key === 'Tab') e.preventDefault(); // c'è solo la casella: il fuoco resta qui
}

function avvia(i) {
  const c = visti[i];
  if (!c) return;
  chiudiComandi();
  c.fai();
}

const telaio = () => currentId && loadedFrames[currentId];

export function apriComandi() {
  if (aperta()) { chiudiComandi(); return; }
  // sopra una domanda in corso non si apre: prima si risponde
  if (document.querySelector('.ehb-modal-backdrop, .cl-overlay.open')) return;
  prima = document.activeElement;
  dellaPagina = []; scelto = 0;
  componi();
  $('comandi').hidden = false;
  $('cmd-q').value = '';
  disegna();
  $('cmd-q').focus();
  try { telaio()?.contentWindow.postMessage({ type: 'hub:elenca-comandi' }, '*'); } catch (e) { /* strumento non pronto */ }
}
export function chiudiComandi() {
  if (!aperta()) return;
  $('comandi').hidden = true;
  if (prima && prima.focus) prima.focus();
}

/** Lo strumento aperto ha risposto coi comandi della sua pagina: vanno in cima. */
export function arrivanoComandi(appId, lista) {
  if (!aperta() || appId !== currentId || !Array.isArray(lista)) return;
  const f = loadedFrames[appId];
  dellaPagina = lista.filter(c => c && typeof c.id === 'string' && typeof c.etichetta === 'string').map(c => ({
    etichetta: c.etichetta, titolo: c.titolo, dove: 'Questa pagina',
    fai: () => { f.focus(); f.contentWindow.postMessage({ type: 'hub:esegui-comando', id: c.id }, '*'); },
  }));
  componi(); disegna();
}

/* Un campo che si sta scrivendo si conferma quando perde il fuoco: con la scorciatoia il fuoco non si
   sposta, e l'ultimo valore resterebbe fuori dal file. Si toglie e si rimette. */
function confermaCampo() {
  let el = null;
  try { el = telaio()?.contentDocument?.activeElement; } catch (e) { return; }
  if (!el || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.isContentEditable) return;
  el.blur();
  if (el.isConnected) el.focus();
}

/* La stessa scorciatoia può arrivare due volte (dal menu dell'app e dalla tastiera): vale una. */
let ultimo = { c: '', t: 0 };
let salvo = false;
export async function esegui(comando) {
  const ora = Date.now();
  if (ultimo.c === comando && ora - ultimo.t < 400) return;
  ultimo = { c: comando, t: ora };
  if (comando === 'cerca') { apriComandi(); return; }
  if (document.querySelector('.ehb-modal-backdrop')) return; // c'è una domanda aperta
  chiudiComandi();
  if (comando === 'nuovo') newProgettoQuadra();
  else if (comando === 'apri') openProgettoQuadra();
  else if (comando === 'archivio') archivioLavoro();
  else if ((comando === 'salva' || comando === 'salva-nome') && !salvo) {
    salvo = true;
    try { confermaCampo(); await (comando === 'salva' ? saveProgettoQuadra() : saveProgettoQuadraAs()); } finally { salvo = false; }
  }
}
window.__quadraComando = esegui; // il menu File dell'app desktop (main.js)

export function initComandi() {
  document.addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    const c = { k: 'cerca', s: e.shiftKey ? 'salva-nome' : 'salva', o: 'apri' }[e.key.toLowerCase()];
    if (c) { e.preventDefault(); esegui(c); }
  });
  const b = $('cerca-comandi');
  if (b) { b.querySelector('kbd').textContent = tasto('K'); b.title = `Cerca un comando o una pagina (${tasto('K')}, oppure /)`; }
}
