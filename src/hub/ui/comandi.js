/* hub — I COMANDI DI QUADRA: quelli che «Trova» elenca (ui/trova.js), ognuno lo stesso che si trova
   al suo posto.

   Qui passano anche le scorciatoie del file (⌘S, ⇧⌘S, ⌘O, ⌘N): arrivano dal menu dell'app, dalla
   tastiera dell'hub o da dentro uno strumento (app:scorciatoia). */
import { enabledApps } from './auth.js'
import { currentId, launchApp, loadedFrames } from './frames.js'
import { openAppearance, openCredits, openGuide, openLegal } from './guida.js'
import { archivioLavoro, newProgettoQuadra, openProgettoQuadra, saveProgettoQuadra, saveProgettoQuadraAs } from './progetto.js'
import { openRegole } from './regole.js'
import { documentiInVista } from './revisioni-nav.js'
import { toggleSidebar } from './shell.js'
import { openStorico } from './storico.js'
import { openStudio } from './studio.js'
import { toggleTheme } from './tema.js'
import { apriTrova, chiudiTrova, trovaAperta } from './trova.js'

const mac = /mac/i.test(navigator.platform || '');
export const tasto = (lettera, maiusc = false) => (mac ? `${maiusc ? '⇧' : ''}⌘${lettera}` : `Ctrl+${maiusc ? 'Maiusc+' : ''}${lettera}`);

export const diQuadra = () => [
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
  ...enabledApps().filter(a => a.id !== currentId && !['lavoro', 'documenti'].includes(a.id)).map(a => ({ etichetta: `Vai a ${a.name}`, dove: 'Strumenti', cerca: a.tagline || '', fai: () => launchApp(a.id) })),
  { etichetta: 'Guida', dove: 'Aiuto', tasti: 'F1', cerca: 'manuale istruzioni', fai: openGuide },
  { etichetta: 'Note legali', dove: 'Aiuto', fai: openLegal },
  { etichetta: 'Crediti', dove: 'Aiuto', fai: openCredits },
];

const telaio = () => currentId && loadedFrames[currentId];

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
  if (comando === 'cerca') { if (trovaAperta()) chiudiTrova(); else apriTrova(); return; }
  if (comando === 'documento') { apriTrova({ modo: 'az', soloDocumenti: true }); return; }
  if (document.querySelector('.ehb-modal-backdrop')) return; // c'è una domanda aperta
  chiudiTrova();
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
}
