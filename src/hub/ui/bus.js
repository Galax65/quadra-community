/* hub — il bus: stato condiviso fra i tool e listener dei messaggi dai frame. */
import { esegui } from './comandi.js'
import { valida } from '../../shared/memoria-studio'
import { APP_REGISTRY } from '../data/registry'
import { emptyHubProjectState, ensureProjectId, projectStateMessages, setToolProject, sourceForApp } from '../engine/index'
import { loadUsers, refreshToolVisibility } from './auth.js'
import { goHome, hideOverlay, launchApp, loadedFrames } from './frames.js'
import { consegnaProposte, copiaPrezzari, fotografiaDocumenti, fotografiaLavoro } from './ia.js'
import { mandaElencoLavori, mandaLavoriStudio } from './lavori.js'
import { _collector, apriRecente, inviaRecenti, markProjectDirty, openProgettoQuadra } from './progetto.js'
import { apriPaginaDi, renderRevisioni, setAlberoLavoro, setRevisioni, setSezioniLavoro, setTestaLavoro } from './revisioni-nav.js'
import { setTheme, suiteTheme } from './tema.js'
import { arrivanoComandi } from './trova.js'

/* ══════════════════════════════════════════════
   STATO CONDIVISO TRA APP (single source of truth)
   L'hub fa da bus: riceve lo stato da un'app e lo
   ritrasmette alle altre (es. un computo verso Contabilità).
   ══════════════════════════════════════════════ */
// UNA istanza di progetto corrente — identità (id/name) + stato per-appId GENERICO
// (niente più phiProject/pricelistComputo/tauComputo hard-coded; inclusi pi/lambda e ogni tool).
export let hubState; // { id, name, tools: { [appId]: project } }
// AVVIO SEMPRE PULITO (richiesta utente: niente residui di altri progetti): l'app
// parte da un progetto NUOVO e vuoto; per riprendere un lavoro si usa «Apri
// progetto» (.ehub). Non si ripristina più silenziosamente la sessione precedente.
// Il progetto vuoto riceve SUBITO un'identità: si entra direttamente al lavoro, senza
// la vecchia schermata bloccante «Prima di iniziare». Nuovo/Apri/Salva restano nella
// sidebar e nella barra del tool; al primo salvataggio si sceglie il nome del file.
hubState = ensureProjectId(emptyHubProjectState(),
  () => 'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8));
try { localStorage.removeItem('hub:state'); } catch(e) {}

export function persistHubState() {
  try {
    localStorage.setItem('hub:state', JSON.stringify(hubState));
  } catch(e) {}
}
export function relayToFrames(msg, exceptWindow) {
  Object.values(loadedFrames).forEach(f => {
    if (exceptWindow && f.contentWindow === exceptWindow) return;
    try { f.contentWindow.postMessage(msg, '*'); } catch(e) {}
  });
}
// Invia lo stato condiviso corrente a un singolo frame (al suo caricamento) — GENERICO per appId.
export function pushStateToFrame(frame) {
  for (const m of projectStateMessages(hubState)) {
    try { frame.contentWindow.postMessage(m, '*'); } catch(e) {}
  }
  // e le fotografie dei tool (il lavoro intero, per Documenti): chi arriva dopo le ha subito
  for (const [da, dati] of Object.entries(condivisi)) {
    if (frame.dataset.app === da) continue;
    try { frame.contentWindow.postMessage({ type: 'hub:condiviso', da, dati }, '*'); } catch(e) {}
  }
}

/* LE FOTOGRAFIE DEI TOOL: l'ultima che ognuno ha condiviso (app:condividi). Stanno
   solo in memoria: il lavoro intero non entra nel localStorage, e il file .quadra
   lo raccoglie già da sé (hub:collect-state). Un progetto nuovo o aperto le azzera. */
const condivisi = {};
/** L'ultima fotografia di un tool, o null se non è ancora stato aperto. */
export const condiviso = (id) => condivisi[id] || null;
export function azzeraCondivisi() { for (const k of Object.keys(condivisi)) delete condivisi[k]; }

/* ══════════════════════════════════════════════
   POST MESSAGE BUS
   ══════════════════════════════════════════════ */
window.addEventListener('message', event => {
  // Sicurezza (edizione cloud): ascolta solo messaggi same-origin. In desktop/
  // Electron i tool sono caricati da file:// → origin '' o 'null': consentito.
  if (event.origin && event.origin !== 'null' && event.origin !== location.origin) return;
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;
  switch (msg.type) {

    case 'hub:navigate': if (msg.appId && typeof msg.pagina === 'string' && msg.pagina) apriPaginaDi(msg.appId, msg.pagina); else if (msg.appId) launchApp(msg.appId); break;
    case 'hub:ready':    hideOverlay(); break;
    case 'hub:go-home':  goHome(); break;
    /* Amministrazione ha mutato gli utenti in localStorage (stesso storage, altro iframe):
       l'hub ricarica la sua copia in-memory e ridisegna sidebar/home. */
    case 'app:admin-changed': loadUsers(); refreshToolVisibility(); break;
    case 'app:theme': {
      // Il modo è UNICO per la suite: il toggle DENTRO un tool cambia il
      // tema di TUTTA la suite (hub + altri tool aperti). Se il modo segnalato
      // coincide con quello corrente è solo l'eco di boot (il frame parte già col
      // modo iniettato) → non propagare e non "pinnare". Altrimenti è una scelta
      // esplicita dell'utente: pinna, persiste e propaga a tutti gli altri frame.
      if (msg.theme !== 'light' && msg.theme !== 'dark') break;
      if (msg.theme !== suiteTheme.mode) setTheme(msg.theme, { user: true, exceptWindow: event.source });
      break;
    }
    // la ricerca dei comandi, e le scorciatoie premute dentro uno strumento (ui/trova.js, ui/comandi.js)
    case 'app:comandi': arrivanoComandi(msg.appId, msg.elenco); break;
    case 'app:scorciatoia': if (['cerca', 'documento', 'salva', 'salva-nome', 'apri'].includes(msg.comando)) esegui(msg.comando); break;
    case 'app:ready':
      hideOverlay(); inviaRecenti(event.source);
      // proposte dell'assistente rimaste in attesa che Lavoro fosse pronto
      if (['lavoro', 'documenti'].some(id => loadedFrames[id] && loadedFrames[id].contentWindow === event.source)) consegnaProposte();
      break;
    /* La pagina iniziale di un tool: «Apri un lavoro…» o un lavoro recente. */
    case 'app:apri-progetto':
      if (typeof msg.percorso === 'string' && msg.percorso) apriRecente(msg.percorso);
      else openProgettoQuadra();
      break;

    /* Risposta di un tool a hub:collect-state → accumula per il progetto Quadra. */
    case 'app:full-state':
      if (_collector && msg.appId) {
        _collector.states[msg.appId] = msg.state;
        if (_collector.expected.every(id => id in _collector.states)) {
          _collector.finish();
        }
      }
      break;

    /* Un'app pubblica il proprio progetto → l'hub lo memorizza,
       lo persiste e lo ritrasmette alle altre. */
    case 'app:project-update': {
      // GENERICO per qualsiasi appId del registry (nessun ramo per-tool hard-coded).
      if (!msg.appId || !APP_REGISTRY.some(a => a.id === msg.appId)) break;
      // da salvare solo se i dati sono cambiati: aprire un lavoro o cambiare pagina ripubblica e basta
      if (msg.cambiato !== false) markProjectDirty(msg.cambiato === true);
      hubState = setToolProject(hubState, msg.appId, msg.project || null);
      // la catena delle revisioni va in sidebar: è la cronologia del lavoro
      if (msg.appId === 'lavoro' && msg.project) setTestaLavoro(msg.project);
      if (msg.project && Array.isArray(msg.project.sezioni)) setSezioniLavoro(msg.project.sezioni, msg.project.azioniSezioni, msg.project.corrente, msg.appId);
      else if (msg.project && Array.isArray(msg.project.albero)) setAlberoLavoro(msg.project.albero, msg.project.azioniAlbero, msg.appId);
      else if (msg.project && Array.isArray(msg.project.revisioni)) setRevisioni(msg.project.revisioni);
      persistHubState();
      relayToFrames(
        { type:'hub:project-state', source: sourceForApp(msg.appId), project: hubState.tools[msg.appId] || null, appId: msg.appId },
        event.source);
      break;
    }

    /* Un tool condivide la sua fotografia: la si tiene e la si passa agli altri. */
    case 'app:condividi':
      if (!msg.appId || !APP_REGISTRY.some(a => a.id === msg.appId)) break;
      condivisi[msg.appId] = msg.dati;
      // con un assistente IA collegato, il lavoro aperto e i suoi documenti vanno anche a lui (ui/ia.js)
      if (msg.appId === 'lavoro') fotografiaLavoro(msg.dati);
      else if (msg.appId === 'documenti') fotografiaDocumenti(msg.dati);
      renderRevisioni(); // finché Documenti non è aperto, le sue fasi si ricavano da qui
      relayToFrames({ type: 'hub:condiviso', da: msg.appId, dati: msg.dati }, event.source);
      break;

    /* È cambiato l'archivio dei prezzari importati: la copia per l'assistente IA si aggiorna. */
    case 'app:prezzari': copiaPrezzari(); break;

    /* Le voci e le analisi degli altri lavori dello studio, per cercarle (ui/lavori.js). */
    case 'app:lavori-studio': mandaLavoriStudio(event.source); break;

    /* L'elenco dei lavori, per la pagina iniziale (ui/lavori.js). */
    case 'app:elenco-lavori': mandaElencoLavori(event.source, msg); break;

    /* Un tool chiede a un altro di cambiare i dati di quello: la si consegna al
       destinatario, che decide (e ripubblica). Il mittente si riconosce dal frame. */
    case 'app:richiesta': {
      const dest = loadedFrames[msg.a];
      const da = Object.keys(loadedFrames).find(id => loadedFrames[id].contentWindow === event.source);
      if (!dest || !da || !msg.richiesta || typeof msg.richiesta !== 'object') break;
      try { dest.contentWindow.postMessage({ type: 'hub:richiesta', da, richiesta: msg.richiesta }, '*'); } catch(e) {}
      break;
    }

    /* La risposta a una richiesta con id: torna a chi l'aveva fatta. */
    case 'app:risposta': {
      const dest = loadedFrames[msg.a];
      const da = Object.keys(loadedFrames).find(id => loadedFrames[id].contentWindow === event.source);
      if (!dest || !da || typeof msg.id !== 'string' || !msg.id) break;
      try { dest.contentWindow.postMessage({ type: 'hub:risposta', da, id: msg.id, dati: msg.dati, ...(msg.errore ? { errore: String(msg.errore) } : {}) }, '*'); } catch(e) {}
      break;
    }

    /* Un'app chiede lo stato condiviso corrente (es. Contabilità all'avvio, per il computo di Computo). */
    case 'app:request-state':
      try {
        // Replica lo stato di OGNI tool (i consumatori filtrano per `source`/`appId`).
        for (const m of projectStateMessages(hubState)) event.source.postMessage(m, '*');
      } catch(e) {}
      break;
  }
});

/* Lo stato del Progetto lo riscrive anche progetto.js (apri/nuovo/salva). */
export function setHubState(v) { hubState = v }

