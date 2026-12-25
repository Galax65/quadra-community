/* hub — Progetto Quadra (.quadra; si aprono anche i vecchi .ehub): raccolta dello stato dai tool, salvataggio,
   apertura, nuovo progetto e ripristino differito. */
import { bundleProgettoQuadra, parseProgettoQuadra } from '../../shared/progetto-quadra'
import { openModal } from '../../shared/ui/components/modal'
import { APP_REGISTRY } from '../data/registry'
import { ensureProjectId, setProjectIdentity } from '../engine/index'
import { azzeraCondivisi, hubState, persistHubState, relayToFrames, setHubState } from './bus.js'
import { fotografiaSalvataggio } from './ia.js'
import { goHome, launchApp, loadedFrames } from './frames.js'
import { hubToast } from './shell.js'
import { azzeraAlbero } from './revisioni-nav.js'
import { controllaFile } from '../../shared/lavoro/controllo-file'
import { cartelleDaCreare } from '../studio-cartelle'
import { openStorico } from './storico.js'
import { quandoDetto } from '../../shared/lavoro-condiviso'
import { guardaCopia, bloccoPerso, collegaBlocco, decidiApertura, entraNelLavoro, fileCambiato, lasciaLavoro, salvaInSolaLettura, solaLettura } from './blocco.js'

/* ══════════════════════════════════════════════
   PROGETTO QUADRA — salva/apri l'intero stato del programma in un file .quadra.
   L'hub chiede a ogni tool caricato il suo stato pieno (hub:collect-state →
   app:full-state), lo impacchetta (shared/progetto-quadra) e lo scarica. All'apertura
   ridistribuisce gli stati ai tool (hub:restore-state), anche al loro caricamento.
   ══════════════════════════════════════════════ */
export let _collector = null;                 // raccolta in corso degli stati (Promise)
export const pendingRestore = Object.create(null); // appId → stato da ripristinare al load

// Id stabile del progetto Quadra corrente (identità di ISTANZA UNICA).
export function genProjectId() { return 'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }

// Stato "modifiche non salvate": il pulsante Salva si colora finché lo stato
// del programma è cambiato dall'ultimo salvataggio/apertura di un progetto.
export let projectDirty = false;
export let _suppressDirtyUntil = Date.now() + 3000; // ignora gli update di avvio/ripristino
export function updateSaveButtons() {
  document.querySelectorAll('.js-save-project').forEach(b => b.classList.toggle('dirty', projectDirty));
  renderStatoFile();
}

/* LO STATO DEL FILE, sotto Nuovo · Apri · Salva: da salvare o salvato, quando, e dove sta il file. */
let _salvatoAlle = null; // ms dell'ultimo salvataggio del file aperto (null: mai, o non si sa)
function quandoSalvato(ms) {
  const d = new Date(ms), ora = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? `alle ${ora}` : `il ${d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' })} alle ${ora}`;
}
export function renderStatoFile() {
  const el = document.getElementById('stato-file');
  if (!el) return;
  const p = percorsoCorrente(), quando = _salvatoAlle ? quandoSalvato(_salvatoAlle) : '';
  const testo = projectDirty ? 'Da salvare' : quando ? `Salvato ${quando}` : p ? 'Nessuna modifica' : 'Non ancora salvato';
  const riga = document.createElement('span'); riga.className = 'stato-file__s' + (projectDirty ? ' is-dirty' : ''); riga.textContent = testo;
  if (projectDirty && quando) { const u = document.createElement('small'); u.textContent = ` · ultimo salvataggio ${quando}`; riga.append(u); }
  const dove = document.createElement('span'); dove.className = 'stato-file__p';
  // del percorso conta la fine: il nome del file e la sua cartella; per intero nel suggerimento
  dove.textContent = p ? p.split(/[\\/]/).slice(-2).join(' / ') : hubState.name || ''; if (p) dove.title = p;
  el.replaceChildren(riga, ...(dove.textContent ? [dove] : []));
}
/** `certo`: lo strumento dice che i dati sono cambiati, e conta anche appena aperto il lavoro. */
export function markProjectDirty(certo = false) {
  if (!certo && Date.now() < _suppressDirtyUntil) return;
  if (!projectDirty) { projectDirty = true; updateSaveButtons(); fotografiaSalvataggio(); }
}
/* ESCI SENZA SALVARE? Il lavoro vive in memoria finché non si salva il file
   del progetto: chiudere la finestra con modifiche in sospeso significa
   perderlo. Il browser (e Electron) mostrano l'avviso solo se qualcuno
   annulla l'evento: lo facciamo qui, una volta sola per tutta la suite. */
/* Il guscio desktop chiede QUI se c'è lavoro da salvare, e mostra una vera
   domanda (Salva · Esci senza salvare · Annulla). */
window.__quadraDirty = () => projectDirty;
/* true solo se il lavoro è salvato: se no il guscio non chiude la finestra. */
window.__quadraSalva = () => saveProgettoQuadra();

/* L'avviso del browser vale SOLO nel browser. Su desktop annullare la chiusura
   da qui blocca la finestra — la domanda la fa il guscio, e annullarla due
   volte significa non chiudersi più e dover forzare l'uscita. */
if (!window.ehubNative) {
  window.addEventListener('beforeunload', (e) => {
    if (!projectDirty) return;
    e.preventDefault();
    e.returnValue = '';
    return '';
  });
}

export function markProjectSaved() {
  if (projectDirty) { projectDirty = false; updateSaveButtons(); fotografiaSalvataggio(); }
  else updateSaveButtons();
  cancellaRecupero();
}

/* ══════════════════════════════════════════════
   LA COPIA DI RECUPERO. Il lavoro vive in memoria finché non si salva: se il
   programma si chiude di colpo (crash, batteria, aggiornamento del sistema),
   senza una copia è perso. Mentre ci sono modifiche non salvate, ogni minuto
   se ne scrive una copia (desktop: un file nella cartella dati di Quadra;
   browser: l'archivio locale); il «Salva» la cancella. All'avvio, SOLO se una
   copia c'è, si chiede se ripristinarla: l'avvio resta pulito, nessun
   ripristino silenzioso.
   ══════════════════════════════════════════════ */
const CHIAVE_RECUPERO = 'quadra:recupero';
const OGNI_MS = 60000;
let _ultimaCopia = 0;

async function scriviRecupero(testo) {
  if (window.ehubNative && window.ehubNative.recupero) { const r = await window.ehubNative.recupero('scrivi', testo); return !(r && r.error); }
  try { localStorage.setItem(CHIAVE_RECUPERO, testo); return true; } catch (e) { return false; }
}
async function leggiRecupero() {
  if (window.ehubNative && window.ehubNative.recupero) { const r = await window.ehubNative.recupero('leggi'); return (r && r.content) || null; }
  try { return localStorage.getItem(CHIAVE_RECUPERO); } catch (e) { return null; }
}
function cancellaRecupero() {
  _ultimaCopia = 0;
  if (window.ehubNative && window.ehubNative.recupero) { window.ehubNative.recupero('cancella'); return; }
  try { localStorage.removeItem(CHIAVE_RECUPERO); } catch (e) { /* niente da cancellare */ }
}

/** Scrive la copia di recupero, se ci sono modifiche e nessuna raccolta è già in corso. */
export async function copiaDiRecupero() {
  if (!projectDirty || _collector) return false;
  const { states, mancano } = await collectFullState();
  // uno strumento non ha risposto: vale il suo ultimo stato; senza, resta la copia di prima
  for (const id of mancano) { if (!(id in _ultimiStati)) return false; states[id] = _ultimiStati[id]; }
  // salvato nel frattempo: la copia riproporrebbe al riavvio un lavoro già al sicuro
  if (!projectDirty || !Object.keys(states).length) return false;
  const bundle = bundleProgettoQuadra(states, { now: Date.now(), name: hubState.name || undefined });
  const ok = await scriviRecupero(JSON.stringify({ ts: Date.now(), nome: hubState.name || null, percorso: percorsoCorrente(), firma: _firma, bundle }));
  if (ok) _ultimaCopia = Date.now();
  return ok;
}

/* gancio per i test end-to-end (scripts/e2e): scrive la copia senza aspettare il minuto */
window.__quadraCopiaRecupero = () => copiaDiRecupero();

/** All'avvio: se c'è una copia di lavoro non salvato, si chiede se ripristinarla; poi la copia periodica.
 *  Con `chiedi: false` (Quadra aperto col doppio clic su un file) la domanda aspetta il prossimo avvio. */
export async function avviaRecupero({ chiedi = true } = {}) {
  setInterval(() => { if (projectDirty && Date.now() - _ultimaCopia >= OGNI_MS - 1000) copiaDiRecupero(); }, OGNI_MS);
  if (!chiedi) return;
  let c = null;
  try { const t = await leggiRecupero(); c = t ? JSON.parse(t) : null; } catch (e) { c = null; }
  if (!c || !c.bundle) return;
  const quando = new Date(c.ts || Date.now());
  const data = quando.toLocaleDateString('it-IT') + ' alle ' + quando.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const scelta = await openModal({
    title: 'Lavoro non salvato',
    message: `La sessione precedente si è chiusa con modifiche non salvate${c.nome ? ` al progetto «${c.nome}»` : ''}: c'è una copia del ${data}. Ripristinarla? Il lavoro ripristinato resta da salvare.`,
    actions: [
      { label: 'Scarta la copia', variant: 'ghost', value: 'scarta' },
      { label: 'Ripristina', variant: 'accent', value: 'ripristina' },
    ],
  });
  if (scelta !== 'ripristina') { cancellaRecupero(); return; }
  let bundle;
  try { bundle = parseProgettoQuadra(JSON.stringify(c.bundle)); } catch (e) { hubToast('La copia di recupero non si legge', { warn: true }); return; }
  const testo = JSON.stringify(c);
  await applyProgettoQuadra(bundle);
  _firma = c.firma || null; // se intanto un collega ha salvato, il «Salva» se ne accorge
  if (c.nome) { setHubState(setProjectIdentity(hubState, hubState.id, c.nome)); persistHubState(); }
  if (c.percorso) {
    ricordaPercorso(hubState.id, c.percorso);
    // il file del lavoro: se intanto un collega lo ha preso, la copia si guarda in sola lettura
    await entraNelLavoro(c.percorso, (await decidiApertura(c.percorso)) || 'lettura');
  }
  // il lavoro ripristinato NON è salvato: resta segnato, e la copia resta finché non si salva
  setTimeout(() => { projectDirty = true; updateSaveButtons(); scriviRecupero(testo); }, 2700);
  hubToast('Lavoro ripristinato: ricordati di salvarlo');
}

/* Quale Quadra scrive i file (e legge): la versione, e l'edizione, perché i numeri delle due non si confrontano. */
function questaApp() {
  const v = window.QUADRA_VERSIONS && window.QUADRA_VERSIONS.app.version;
  return v ? { edizione: APP_REGISTRY.some(a => a.id === 'documenti') ? 'completa' : 'community', versione: v } : undefined;
}

export function dlHub(content, name, type) {
  const blob = new Blob([content], { type: type + ';charset=utf-8' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* Chiede lo stato pieno a tutti gli strumenti caricati → { states, mancano }. `mancano`: quelli
   che non hanno risposto in tempo. Un file scritto senza di loro perderebbe la loro parte: chi
   salva si ferma (contenutoProgetto). Uno strumento non ancora aperto ha il suo stato in attesa
   (pendingRestore), e vale quello. Il timeout è generoso perché un lavoro grande ci mette; se
   rispondono tutti si finisce subito. Una raccolta alla volta: chi arriva dopo aspetta la stessa. */
const tieneStato = (id) => !APP_REGISTRY.some(a => a.id === id && a.adminOnly); // Amministrazione non ha niente nel file
let _raccolta = null;
let _ultimiStati = {};
/* LE PARTI CHE QUESTA QUADRA NON HA: un file fatto dove c'è uno strumento in più (un'altra edizione, un
   pacchetto non installato) tiene anche i suoi dati. Qui nessuno li mostra né li tocca: restano da parte
   e tornano nel file a ogni salvataggio e nella copia di recupero, così chi ha lo strumento li ritrova. */
let _altreParti = {};
const NOMI_PARTI = { documenti: 'Documenti' };
const nomiParti = (ids) => ids.map(id => NOMI_PARTI[id] || id).join(', ');
export function collectFullState(timeoutMs = 8000) {
  if (_raccolta) return _raccolta;
  const states = { ..._altreParti };
  for (const id in pendingRestore) states[id] = pendingRestore[id];
  const expected = Object.keys(loadedFrames).filter(id => tieneStato(id) && !(id in states));
  if (!expected.length) return Promise.resolve({ states, mancano: [] });
  let resolve;
  const raccolta = _raccolta = new Promise(r => { resolve = r; });
  const finish = () => {
    clearTimeout(_collector.timer);
    _collector = null; _raccolta = null;
    const mancano = expected.filter(id => !(id in states));
    _ultimiStati = { ..._ultimiStati, ...states };
    resolve({ states: { ...states }, mancano });
  };
  _collector = { states, expected, finish, timer: setTimeout(finish, timeoutMs) };
  relayToFrames({ type: 'hub:collect-state' }); // per ultimo: la risposta può arrivare subito
  return raccolta;
}

/** Prima di ricaricare uno strumento: il suo stato si mette da parte, e torna al caricamento. → false se si rinuncia. */
export async function tieniStatoPerRicarica(id) {
  if (!tieneStato(id)) return true;
  const { states } = await collectFullState();
  if (id in states) { pendingRestore[id] = states[id]; return true; }
  const c = id in _ultimiStati;
  if (!window.confirm('Lo strumento non risponde. Ricaricandolo ' + (c ? 'torna a com\'era all\'ultimo salvataggio o all\'ultima copia di recupero.' : 'si perde il lavoro aperto non salvato.') + '\n\nRicaricare?')) return false;
  if (c) pendingRestore[id] = _ultimiStati[id];
  return true;
}

/* Percorso del file di ogni progetto salvato con «Salva con nome» (solo app desktop):
   «Salva progetto» poi riscrive lo STESSO file invece di crearne uno nuovo per data. */
const CHIAVE_PERCORSI = 'hub:percorsi-progetto';
function percorsoProgetto(id) {
  try { return (JSON.parse(localStorage.getItem(CHIAVE_PERCORSI) || '{}') || {})[id] || null; } catch { return null; }
}
/** Il file del lavoro aperto in questa finestra, o null se non è ancora salvato. */
export function percorsoCorrente() { return percorsoProgetto(hubState.id); }
function ricordaPercorso(id, p) {
  try { const m = JSON.parse(localStorage.getItem(CHIAVE_PERCORSI) || '{}') || {}; m[id] = p; localStorage.setItem(CHIAVE_PERCORSI, JSON.stringify(m)); } catch { /* best-effort */ }
  renderStatoFile();
}

/* La firma del file del lavoro com'era all'ultima lettura o all'ultimo salvataggio (null: non si sa).
   Il guscio la confronta prima di riscriverlo. */
let _firma = null;

/* Contenuto del file .quadra (null se non c'è niente da salvare, o se non sarebbe intero). */
async function contenutoProgetto() {
  hubToast('Preparo il salvataggio…');
  const { states, mancano } = await collectFullState();
  if (mancano.length) {
    const nomi = mancano.map(id => (APP_REGISTRY.find(a => a.id === id) || {}).name || id).join(' e ');
    const scelta = await openModal({
      title: 'Il lavoro non è stato salvato',
      message: `${nomi} non risponde, e il file uscirebbe senza la sua parte. Quello che c'è sul disco è rimasto com'era. Aspetta un momento, poi riprova.`,
      actions: [{ label: 'Annulla', variant: 'ghost', value: 'annulla' }, { label: 'Riprova', variant: 'accent', value: 'riprova' }],
    });
    return scelta === 'riprova' ? contenutoProgetto() : null;
  }
  if (!Object.keys(states).length) {
    hubToast('Niente da salvare: il lavoro è vuoto', { warn: true });
    return null;
  }
  // Il progetto corrente ha un'identità stabile (id) e un nome → nel bundle.
  setHubState(ensureProjectId(hubState, genProjectId));
  persistHubState();
  const bundle = bundleProgettoQuadra(states, { now: Date.now(), name: hubState.name || undefined, app: questaApp() });
  return { content: JSON.stringify(bundle, null, 2) };
}

/* Il lavoro è salvato. Se la copia nello storico non si è fatta, o è finita altrove, lo si dice: non è un errore del salvataggio. */
function salvatoToast(res) {
  _salvatoAlle = Date.now(); renderStatoFile();
  const s = res.storico || {};
  hubToast(`Progetto salvato → ${res.path}` + (s.errore ? `. Attenzione: la copia nello storico non si è fatta (${s.errore})`
    : s.ripiego ? '. La cartella dello storico non risponde: la copia è su questo computer' : ''), s.errore ? { warn: true } : {});
}

/* Al primo «Salva» di un lavoro nuovo le cartelle delle sue fasi, se lo studio lo vuole («Il mio studio»). */
async function creaCartelle(percorso, contenuto) {
  try {
    const cartelle = cartelleDaCreare(contenuto);
    if (!cartelle.length || !window.ehubNative.documenti) return;
    const r = await window.ehubNative.documenti('crea-cartelle', { progetto: percorso, cartelle });
    if (r.error) throw new Error(r.error);
  } catch (e) { hubToast(`Il lavoro è salvato, ma le sue cartelle non si sono create: ${(e && e.message) || e}`, { warn: true }); }
}

/* «Salva con nome». App desktop: la finestra di salvataggio del sistema (nome e
   cartella, pulsante «Salva»). Browser: si chiede il nome e il file si scarica. */
export async function saveProgettoQuadraAs() {
  if (window.ehubNative && window.ehubNative.saveProjectAs) {
    const c = await contenutoProgetto();
    if (!c) return false;
    const nome = (hubState.name || 'progetto').replace(/[\\/:*?"<>|]+/g, '_');
    const res = await window.ehubNative.saveProjectAs(`${nome}.quadra`, c.content, percorsoCorrente());
    if (res && res.path) {
      const nuovo = res.path.split(/[\\/]/).pop().replace(/\.quadra$/i, '');
      if (nuovo && nuovo !== hubState.name) { setHubState(setProjectIdentity(hubState, hubState.id, nuovo)); persistHubState(); }
      const primo = !percorsoCorrente(); // una copia di un lavoro già salvato comincia con le cartelle che le servono
      ricordaPercorso(hubState.id, res.path);
      _firma = res.firma || null;
      markProjectSaved(); salvatoToast(res);
      if (primo) creaCartelle(res.path, c.content);
      await entraNelLavoro(res.path, 'scrittura'); // la copia (o il file nuovo) è di chi l'ha salvata
      inviaRecenti();
      return true;
    }
    if (res && res.canceled) hubToast('Salvataggio annullato', { warn: true });
    else hubToast('Errore nel salvataggio' + (res && res.error ? `: ${res.error}` : ''), { warn: true });
    return false;
  }
  // Browser: qui c'era una `window.prompt()`, che in Electron non esiste: si usa il
  // modal condiviso, come ovunque nell'hub.
  const input = document.createElement('input');
  input.className = 'ehb-input';
  input.style.width = '100%';
  input.value = hubState.name || 'progetto';
  input.setAttribute('aria-label', 'Nome del progetto');
  const choice = await openModal({
    title: 'Salva con nome',
    body: input,
    actions: [
      { label: 'Annulla', variant: 'ghost', value: 'cancel' },
      { label: 'Salva', variant: 'accent', value: 'ok' },
    ],
  });
  if (choice !== 'ok') return false;
  const nm = (input.value || '').trim();
  if (nm) setHubState(setProjectIdentity(hubState, hubState.id, nm));
  return saveProgettoQuadra();
}

/** «Salva». → true solo se il lavoro è davvero salvato: chi deve proseguire (aprirne un altro, uscire) si ferma se no. */
export async function saveProgettoQuadra() {
  // in sola lettura il file è di un collega: si salva solo una copia
  if (await salvaInSolaLettura()) return !projectDirty;
  const c = await contenutoProgetto();
  if (!c) return false;
  const { content } = c;
  const stamp = new Date().toISOString().slice(0, 10);
  const safeName = (hubState.name || 'progetto').replace(/[^\w.-]+/g, '_');
  const filename = `${safeName}-${stamp}.quadra`; // estensione Quadra (i vecchi .ehub si aprono ancora)
  if (window.ehubNative && window.ehubNative.saveProject) {
    // Electron: un lavoro che ha già il suo file si riscrive lì, e solo lì
    const p = window.ehubNative.saveProjectTo && percorsoCorrente();
    if (p && /\.quadra$/i.test(p)) return salvaNelSuoFile(p, content);
    // mai salvato (o aperto da un vecchio .ehub): nella cartella dei progetti, chiesta la prima volta
    const res = await window.ehubNative.saveProject(filename, content);
    if (res && res.path) {
      // da qui in poi è il file di questo lavoro: «Salva» riscrive questo
      ricordaPercorso(hubState.id, res.path);
      _firma = res.firma || null;
      markProjectSaved(); salvatoToast(res);
      creaCartelle(res.path, content);
      await entraNelLavoro(res.path, 'scrittura');
      inviaRecenti();
      return true;
    }
    if (res && res.canceled) hubToast('Salvataggio annullato', { warn: true });
    else hubToast('Errore nel salvataggio' + (res && res.error ? `: ${res.error}` : ''), { warn: true });
    return false;
  }
  dlHub(content, filename, 'application/json');
  _salvatoAlle = Date.now();
  markProjectSaved();
  hubToast('Progetto Quadra salvato');
  return true;
}

/* L'archivio del lavoro: uno zip col .quadra salvato e i suoi documenti (archivio-lavoro.js). */
export async function archivioLavoro() {
  if (!window.ehubNative || !window.ehubNative.archivio) { hubToast('L\'archivio si fa dall\'app desktop', { warn: true }); return; }
  if (projectDirty || !percorsoCorrente()) {
    if (solaLettura()) hubToast('Il lavoro è in sola lettura: nell\'archivio va il file com\'è salvato');
    else {
      const ok = await openModal({ title: 'Archivio del lavoro', message: 'Nell\'archivio va il lavoro com\'è salvato: prima lo salvo.', actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Salva e continua', variant: 'accent', value: true }] });
      if (ok !== true || !(await saveProgettoQuadra())) return;
    }
  }
  const res = await window.ehubNative.archivio(percorsoCorrente());
  if (!res || res.canceled) return;
  if (res.error) { hubToast(`L'archivio non si è fatto: ${res.error}`, { warn: true }); return; }
  hubToast(`Archivio fatto e riletto: ${res.file} file → ${res.percorso}` + (res.no.length ? `. Attenzione: ${res.no.length} non si sono potuti leggere, sono scritti in ELENCO.txt` : ''), res.no.length ? { warn: true } : {});
}

/* Riscrive il file del lavoro. Se non si può (NAS scollegato, disco pieno, permessi) lo si dice e il
   lavoro resta DA SALVARE: prima se ne scriveva una copia datata in un'altra cartella, segnandolo
   come salvato, e il file vero restava vecchio. */
async function salvaNelSuoFile(p, content) {
  let res = null;
  try { res = await window.ehubNative.saveProjectTo(p, content, _firma); } catch (e) { res = { error: String((e && e.message) || e) }; }
  if (res && res.path) {
    _firma = res.firma || null;
    markProjectSaved(); salvatoToast(res); inviaRecenti();
    return true;
  }
  if (res && res.occupato) { await bloccoPerso(); return false; } // un collega l'ha preso nel frattempo
  if (res && res.cambiato) return fileCambiato();                 // o lo ha preso, salvato e chiuso
  const scelta = await openModal({
    title: 'Il lavoro non è stato salvato',
    message: `Non riesco a scrivere «${p}»: ${(res && res.error) || 'errore sconosciuto'}. ` +
      'Se è su un disco di rete, controlla che sia collegato, poi riprova. Le modifiche restano qui, da salvare. ' +
      'Con «Salva una copia…» scegli un altro posto: da lì in poi lavori sulla copia.',
    actions: [
      { label: 'Annulla', variant: 'ghost', value: 'annulla' },
      { label: 'Salva una copia…', value: 'copia' },
      { label: 'Riprova', variant: 'accent', value: 'riprova' },
    ],
  });
  if (scelta === 'copia') return saveProgettoQuadraAs();
  return scelta === 'riprova' ? saveProgettoQuadra() : false;
}

/* Chiede cosa fare delle modifiche non salvate PRIMA di azzerare la sessione
   (nuovo progetto o logout): un solo dialogo a 3 scelte (Salva/Scarta/Annulla)
   invece di due `confirm()` in sequenza — con `confirm()` premere "Annulla" sul
   primo ne apriva subito un secondo, percepito come una doppia richiesta.
   Ritorna true se si può procedere (salvato o scartato di proposito), false se
   l'utente ha annullato l'operazione. */
export async function confirmDiscardUnsaved(title) {
  if (!projectDirty) return true;
  const choice = await openModal({
    title,
    message: 'Il progetto Quadra corrente ha modifiche non salvate.',
    actions: [
      { label: 'Annulla', variant: 'ghost', value: 'cancel' },
      { label: 'Scarta', value: 'discard' },
      { label: 'Salva', variant: 'accent', value: 'save' },
    ],
  });
  if (choice === 'save') return saveProgettoQuadra(); // non salvato: ci si ferma, le modifiche restano
  if (choice === 'discard') return true;
  hubToast('Operazione annullata', { warn: true });
  return false;
}
/* Azzera identità e stato per-tool in memoria (nuova istanza di progetto) — nucleo
   condiviso da «Nuovo progetto» e dal logout: niente stato di un utente
   visibile al successivo su una macchina condivisa. */
export function resetProjectSession() {
  setHubState(ensureProjectId(setProjectIdentity({ ...hubState, tools: {} }, null, null), genProjectId));
  persistHubState();
  for (const k in pendingRestore) delete pendingRestore[k];
  _firma = null; _ultimiStati = {}; _altreParti = {}; _salvatoAlle = null;
  azzeraAlbero(); azzeraCondivisi(); // l'albero e le fotografie sono del progetto: uno nuovo parte senza
  markProjectSaved();
  lasciaLavoro(); // il blocco del lavoro di prima si toglie
}
/* Nuovo progetto: riparte da zero. Se ci sono tool aperti ricarica l'hub (i tool
   ripartono vuoti: il progetto non è persistito per-tool); altrimenti torna alla home. */
export async function newProgettoQuadra() {
  if (!(await confirmDiscardUnsaved('Nuovo progetto'))) return;
  resetProjectSession();
  if (Object.keys(loadedFrames).length > 0) { window.location.reload(); return; }
  goHome();
  hubToast('Nuovo progetto — si riparte da zero');
}

/* «Apri». App desktop: la finestra del sistema, così si conosce il percorso: il
   lavoro va nei recenti e «Salva» riscrive lo stesso file. Browser: il selettore. */
export async function openProgettoQuadra() {
  if (window.ehubNative && window.ehubNative.apriProgetto) {
    const res = await window.ehubNative.apriProgetto();
    if (res && res.versioneDi) await guardaVersione(res.versioneDi, { file: res.path, ts: dataCopia(res.path) });
    else if (res && res.content != null) await apriTesto(res.content, res.path, { firma: res.firma });
    else if (res && res.error) hubToast('Impossibile aprire il file: ' + res.error, { warn: true });
    return;
  }
  const inp = document.getElementById('ehub-file');
  if (inp) inp.click();
}

/* La data di una copia dello storico, dal suo nome (storico.js). */
function dataCopia(p) {
  const m = /(\d{4})-(\d\d)-(\d\d) (\d\d)\.(\d\d)\.(\d\d)[^\\/]*$/.exec(p);
  return m ? new Date(m[1], m[2] - 1, m[3], m[4], m[5], m[6]).getTime() : Date.now();
}

/** Un lavoro recente (app desktop), dal suo percorso. */
export async function apriRecente(percorso) {
  if (!window.ehubNative || !window.ehubNative.leggiProgetto) return;
  const res = await window.ehubNative.leggiProgetto(percorso);
  if (res && res.versioneDi) { await guardaVersione(res.versioneDi, { file: res.path, ts: dataCopia(res.path) }); return; }
  if (res && res.content != null) { await apriTesto(res.content, res.path, { firma: res.firma }); return; }
  hubToast(res && res.mancante ? 'Il file non c\'è più: è stato spostato o cancellato' : 'Impossibile aprire il file' + (res && res.error ? ': ' + res.error : ''), { warn: true });
  inviaRecenti();
}

/* IL DOPPIO CLIC SU UN FILE .quadra (app desktop, vedi main.js): il file con cui
   si è avviato Quadra si apre appena Lavoro è pronto, come con «Apri»; quelli
   aperti dopo, a programma avviato, arrivano qui da soli. Ritorna true se
   all'avvio c'era un file da aprire. */
export async function apriFileDelSistema() {
  const n = window.ehubNative;
  if (!n || typeof n.fileDaAprire !== 'function') return false;
  if (typeof n.onApriFile === 'function') n.onApriFile((d) => { if (d && d.percorso) apriRecente(d.percorso); });
  const f = await n.fileDaAprire();
  if (!f || !f.percorso) return false;
  await apriRecente(f.percorso);
  return true;
}

/* IL CONTROLLO ALL'APERTURA: il file è intero, e questa Quadra lo capisce? → true se si apre. Quello
   che non si può aprire senza perdere dati si ferma; il resto si dice, e decide l'utente. */
async function accettaFile(bundle, percorso) {
  const e = controllaFile(bundle, questaApp());
  if (e.blocca) { await fileRotto(e.blocca, percorso); return false; }
  if (!e.avvisi.length) return true;
  const corpo = document.createElement('div'), ul = document.createElement('ul');
  ul.className = 'hub-guide-ul';
  for (const t of e.avvisi) { const li = document.createElement('li'); li.textContent = t; ul.append(li); }
  corpo.append(ul);
  const p = document.createElement('p'); p.className = 'ehb-muted';
  p.textContent = percorso && window.ehubNative && window.ehubNative.storico ? 'Il file com\'è adesso resta nelle versioni precedenti, anche se poi salvi.' : 'Prima di salvarlo, tieni una copia del file com\'è adesso.';
  corpo.append(p);
  return (await openModal({ title: 'Prima di aprire questo lavoro', body: corpo, actions: [{ label: 'Annulla', variant: 'ghost', value: 'no' }, { label: 'Apri lo stesso', variant: 'accent', value: 'apri' }] })) === 'apri';
}
/* Un file che non si apre: se lo storico ne ha una copia, ci si arriva da qui. */
async function fileRotto(perche, percorso) {
  let copie = 0;
  const n = window.ehubNative;
  if (percorso && n && n.storico) { try { copie = ((await n.storico('elenco', { percorso })).versioni || []).length; } catch (e) { copie = 0; } }
  const s = await openModal({
    title: 'Il lavoro non si apre',
    message: `${perche} Il file sul disco non è stato toccato.${copie ? ` Nello storico ${copie === 1 ? 'c\'è una versione precedente' : `ci sono ${copie} versioni precedenti`}.` : ''}`,
    actions: copie ? [{ label: 'Chiudi', variant: 'ghost', value: 'no' }, { label: 'Versioni precedenti…', variant: 'accent', value: 'storico' }] : [{ label: 'Ho capito', variant: 'accent', value: 'no' }],
  });
  if (s === 'storico') await openStorico(percorso);
}

/** Guarda una versione dello storico: in sola lettura, senza il file del lavoro. Le modifiche si salvano solo come copia. */
export async function guardaVersione(percorso, v) {
  if (!(await confirmDiscardUnsaved('Guardare una versione precedente'))) return;
  const r = await window.ehubNative.storico('leggi', { file: v.file });
  let bundle;
  try { if (!r || r.error) throw new Error((r && r.error) || 'non si legge'); bundle = parseProgettoQuadra(r.content); }
  catch (e) { hubToast('La versione non si apre: ' + e.message, { warn: true }); return; }
  if (!(await accettaFile(bundle))) return;
  if (projectDirty) markProjectSaved(); // scartate di proposito, qui sopra
  await lasciaLavoro();
  if (!(await applyProgettoQuadra(bundle))) return;
  await guardaCopia({ percorso, file: v.file, quando: quandoDetto(new Date(v.ts).toISOString()) });
}

async function apriTesto(testo, percorso, o = {}) {
  let bundle;
  try { bundle = parseProgettoQuadra(String(testo)); }
  catch (err) { await fileRotto(`${(err && err.message) || 'File progetto non valido'}.`, percorso); return; }
  if (!o.ricarica) {
    if (!(await accettaFile(bundle, percorso))) { hubToast('Non aperto', { warn: true }); return; }
    // gli strumenti possono convertirlo: il file com'è adesso va nello storico, se non c'è già
    if (percorso && window.ehubNative && window.ehubNative.storico) {
      const c = await window.ehubNative.storico('apertura', { percorso }).catch((e) => ({ errore: String(e) }));
      if (c && (c.errore || c.error)) hubToast('La copia nello storico non si è fatta: ' + (c.errore || c.error), { warn: true });
    }
  }
  // un collega lo ha in modifica? si chiede PRIMA di aprirlo (sola lettura, o prenderlo comunque)
  const modo = o.ricarica ? null : await decidiApertura(percorso);
  if (!o.ricarica && !modo) { hubToast('Apertura annullata', { warn: true }); return; }
  // il nome del lavoro è quello del file, come dopo «Salva con nome»
  const nome = percorso ? percorso.split(/[\\/]/).pop().replace(/\.(quadra|ehub)$/i, '') : null;
  const ok = await applyProgettoQuadra(nome ? { ...bundle, name: bundle.name || nome } : bundle, { ...o, percorso });
  // era il lavoro già aperto, appena salvato: quello letto prima è vecchio
  if (ok === 'rileggi') { await apriRecente(percorso); return; }
  if (ok) { _firma = o.firma || null; _salvatoAlle = percorso ? bundle.ts || null : null; }
  if (ok && percorso) ricordaPercorso(hubState.id, percorso);
  if (ok && percorso && modo) await entraNelLavoro(percorso, modo);
  inviaRecenti();
}

/* Rilegge dal disco il lavoro aperto (in sola lettura: il collega ha salvato), senza
   cambiare la pagina in cui si è. */
async function ricaricaLavoro(percorso, o = {}) {
  if (!window.ehubNative || !window.ehubNative.leggiProgetto) return;
  const res = await window.ehubNative.leggiProgetto(percorso);
  if (!res || res.content == null) { hubToast('Non riesco a rileggere il lavoro' + (res && res.error ? ': ' + res.error : ''), { warn: true }); return false; }
  if (o.scarta) markProjectSaved();
  await apriTesto(res.content, percorso, { ricarica: true, firma: res.firma });
  return true;
}
collegaBlocco({
  ricarica: ricaricaLavoro,
  salvaCopia: () => saveProgettoQuadraAs(),
  riapri: (p) => apriRecente(p),
  confermaScarto: async (t) => { const si = await confirmDiscardUnsaved(t); if (si && projectDirty) markProjectSaved(); return si; },
  dirty: () => projectDirty,
  firma: () => _firma,
  avvisaTool: () => inviaRecenti(),
});

/* I LAVORI RECENTI (app desktop): l'hub li chiede al guscio e li manda ai tool,
   che li mostrano nella pagina iniziale. Nel browser l'elenco non c'è. */
export async function inviaRecenti(verso) {
  // con i recenti, dove sta il file del lavoro aperto (Documenti ci mette accanto le emissioni)
  const prog = { type: 'hub:progetto', percorso: percorsoProgetto(hubState.id) || null, solaLettura: solaLettura() };
  if (verso) { try { verso.postMessage(prog, '*'); } catch (e) { /* frame chiuso */ } }
  else relayToFrames(prog);
  if (!window.ehubNative || !window.ehubNative.recenti) return;
  let elenco = [];
  try { elenco = (await window.ehubNative.recenti()) || []; } catch (e) { elenco = []; }
  const msg = { type: 'hub:recenti', elenco };
  if (verso) { try { verso.postMessage(msg, '*'); } catch (e) { /* frame chiuso */ } }
  else relayToFrames(msg);
}

export function onEhubFile(input) {
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  const r = new FileReader();
  r.onload = async ev => {
    let bundle;
    try { bundle = parseProgettoQuadra(String(ev.target.result)); }
    catch (err) { await fileRotto(`${(err && err.message) || 'File progetto non valido'}.`); return; }
    if (await accettaFile(bundle)) await applyProgettoQuadra(bundle);
  };
  r.onerror = () => hubToast('Impossibile leggere il file', { warn: true });
  r.readAsText(file);
}

export async function applyProgettoQuadra(bundle, o = {}) {
  const tools = bundle.tools || {};
  const ids = Object.keys(tools).filter(id => APP_REGISTRY.some(a => a.id === id));
  const altre = Object.keys(tools).filter(id => !APP_REGISTRY.some(a => a.id === id));
  if (!ids.length) {
    hubToast(altre.length ? `Questo file è di uno strumento che qui non c'è: ${nomiParti(altre)}` : 'Il file non contiene un lavoro di Quadra', { warn: true });
    return false;
  }
  // GUARDIA IMPORT a livello Quadra — aprire un progetto con modifiche non salvate chiede
  // conferma esplicita (salva prima / scarta / annulla), così non si perde lavoro né si mescolano
  // istanze. Disponibile solo con conferme native del browser/Electron.
  // la rilettura in sola lettura (il collega ha salvato) passa solo senza modifiche, o dopo averle scartate di proposito
  if (projectDirty && typeof window.confirm === 'function' && !o.ricarica) {
    const salva = window.confirm(
      'Il progetto Quadra corrente ha modifiche non salvate.\n\n' +
      'OK = SALVA prima di aprire\nAnnulla = scegli se scartarle');
    if (salva) {
      if (!(await saveProgettoQuadra())) { hubToast('Non aperto: il lavoro di adesso non è stato salvato', { warn: true }); return false; }
      if (o.percorso && o.percorso === percorsoCorrente()) return 'rileggi';
    } else {
      const scarta = window.confirm(
        'Aprire il nuovo progetto SCARTANDO le modifiche non salvate?\n\n' +
        'OK = scarta e apri\nAnnulla = annulla apertura');
      if (!scarta) { hubToast('Apertura annullata', { warn: true }); return false; }
    }
  }
  // Aprire un .ehub stabilisce l'ISTANZA del progetto corrente (nuova identità + nome).
  // Lo stato per-appId riparte pulito: i tool ripubblicano il proprio progetto al ripristino.
  setHubState(ensureProjectId(setProjectIdentity({ ...hubState, tools: {} }, null, bundle.name || null), genProjectId));
  persistHubState();
  _firma = null; _ultimiStati = {};
  _altreParti = Object.fromEntries(altre.map(id => [id, tools[id]]));
  for (const k in pendingRestore) delete pendingRestore[k]; // quello di prima, mai aperto, non è di questo lavoro
  azzeraAlbero(); azzeraCondivisi(); // rami e fotografie li ripubblicano gli strumenti, al ripristino
  // Appena caricato = allineato al file: non "non salvato". Sopprime gli update
  // indotti dal ripristino (un tool che ripubblica il proprio stato) per ~2.5s.
  _suppressDirtyUntil = Date.now() + 2500;
  markProjectSaved();
  for (const id of ids) {
    if (loadedFrames[id]) {
      try { loadedFrames[id].contentWindow.postMessage({ type: 'hub:restore-state', appId: id, state: tools[id] }, '*'); } catch (e) {}
    } else {
      pendingRestore[id] = tools[id];        // ripristinato quando il tool verrà aperto
    }
  }
  // uno strumento già aperto di cui il file non ha la parte si svuota: se no terrebbe i dati del lavoro
  // di prima, e «Salva» li metterebbe in questo
  for (const id of Object.keys(loadedFrames)) {
    if (id in tools || (APP_REGISTRY.find(a => a.id === id) || {}).adminOnly) continue;
    try { loadedFrames[id].contentWindow.postMessage({ type: 'hub:restore-state', appId: id, state: null }, '*'); } catch (e) {}
  }
  // rilettura (sola lettura, il collega ha salvato): si resta dove si è
  if (o.ricarica) return true;
  hubToast(altre.length ? `Progetto caricato. Contiene anche dati che questa Quadra non mostra (${nomiParti(altre)}): restano nel file` : 'Progetto caricato');
  /* Il lavoro è uno: si caricano tutti gli strumenti che ne tengono una parte,
     così ognuno ripubblica i suoi rami e l'albero è intero da subito (prima si
     apriva solo il primo, e l'altro metà del lavoro restava fuori dall'albero
     finché non lo si apriva a mano). Si mostra il primo del progetto. */
  for (const id of ids.slice(1)) await launchApp(id);
  await launchApp(ids[0]);
  return true;
}

/* Al caricamento di un frame: se c'è uno stato in attesa per quel tool, applicalo. */
export function flushPendingRestore(id, frame) {
  if (!(id in pendingRestore)) return;
  const state = pendingRestore[id];
  delete pendingRestore[id];
  try { frame.contentWindow.postMessage({ type: 'hub:restore-state', appId: id, state }, '*'); } catch (e) {}
}
