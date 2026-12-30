/* ═══════════════════════════════════════════════════════
   HUB — punto d'ingresso.

   APP_REGISTRY e la logica pura (parseVersionFromFilename, resolveFiles,
   filterApps) vivono in src/hub/{data,engine}/, coperti dai test (tests/hub/):
   single source of truth. Lo strato DOM/iframe/bus/tema, un tempo tutto qui,
   è ora in ui/ — un modulo per tema. Questo file resta il BARREL: import,
   registrazione delle guide, wiring di avvio e, in coda, l'esposizione su
   window degli handler richiamati dagli attributi inline di index.html.

   Gli import fra moduli ui/ sono CIRCOLARI e va bene: i nomi si usano solo
   dentro i corpi funzione, mai al top-level, quindi i live-binding ESM sono già
   risolti quando parte il primo handler.
   ═══════════════════════════════════════════════════════ */
import { initComandi } from './ui/comandi.js'
import { apriTrova, initTrova } from './ui/trova.js'
import { initAnalytics } from '../shared/analytics'
import { UNSIGNED_NOTICE } from '../shared/edition'
import { bindGuideShortcut } from '../shared/ui/components/index'
import { registerGuide } from '../shared/ui/guide'
import { abilitaRidimensionamento } from '../shared/ui/ridimensiona'
import { HUB_GUIDE } from './data/guida'
import { LAVORO_GUIDE } from '../shared/guida/lavoro'
import { GUIDE_DOCUMENTI } from './guide-documenti'
import { applyDensity, applyFont, applyMotion, applyShadow, applyTextSize, nudgeUiScale, setDensity, setFont, setMotion, setShadow, setTextSize, setUiScale, setUiScalePct } from './ui/aspetto.js'
import { ascoltaAzienda, enabledApps, initAuth } from './ui/auth.js'
import { backupEsporta, backupImporta, closeBackup, openBackup } from './ui/backup.js'
import { closeIa, iaCollega, iaCopiaConfigurazione, iaManuale, iaScollega, initIa, openIa } from './ui/ia.js'
import { closeRegole, openRegole } from './ui/regole.js'
import { closeStudio, initStudio, openStudio } from './ui/studio.js'
import { closeStorico, initStorico, openStorico } from './ui/storico.js'
import { closeSession, goHome, initFolder, launchApp, lavoroDisponibile, reloadApp } from './ui/frames.js'
import { apriAtto, apriPartiFile, apriTecnico, apriDatiLavoro, apriRamo, apriRevisione, comandoAlbero, espandiRami, renderRevisioni, toggleGruppo, togliAperto, apriTab, menuAggiungi, toggleDocLavoro, apriNodoLavoro, apriDocumentoLavoro, menuNodoLavoro, menuSezioneLavoro, menuDocLavoro, trascinaSezione, sopraSezione, fuoriSezione, lasciaSezione, fineTrascina } from './ui/revisioni-nav.js'
import { closeAppearance, closeCredits, closeGuide, closeLegal, initHubExtras, openAppearance, openCredits, openGuide, openLegal, startHubTour } from './ui/guida.js'
import { apriLavoro, filterList, renderList, renderWelcomeCards } from './ui/navigazione.js'
import { newProgettoQuadra, onEhubFile, openProgettoQuadra, renderStatoFile, saveProgettoQuadra, saveProgettoQuadraAs, avviaRecupero, apriFileDelSistema } from './ui/progetto.js'
import { hubToast, toggleSidebar } from './ui/shell.js'
import { applyContextTheme, closeFontMenu, closePaletteMenu, closeSettings, setContextTool, setPalette, setTheme, toggleSettings, toggleTheme } from './ui/tema.js'
initAnalytics()

/* Manuale unico: la home mostra la guida dell'hub (indice a capitoli). */
registerGuide({ ...HUB_GUIDE, onTour: () => startHubTour() });
registerGuide(LAVORO_GUIDE);
GUIDE_DOCUMENTI.forEach((g) => registerGuide(g));
// barra laterale a misura: la larghezza salvata, e la maniglia viva
abilitaRidimensionamento();
bindGuideShortcut('hub');

document.addEventListener('DOMContentLoaded', () => {
  // Tema: UNICO per la suite. Finché l'utente non sceglie a mano segue il
  // sistema (prefers-color-scheme); poi vale la sua scelta, ricordata in
  // localStorage('hub:theme'). Vale per hub e per tutti i tool: niente più
  // sbalzo scuro↔chiaro navigando tra le app.
  setContextTool('hub');
  applyContextTheme();
  // Sidebar
  // Sidebar sempre chiusa all'avvio (le tiles fanno da launcher).
  // L'utente può aprirla con B durante la sessione.
  document.getElementById('sidebar').classList.add('collapsed');

  // Render iniziale (prima della risoluzione file)
  renderList(enabledApps());
  renderWelcomeCards();
  initHubExtras();   // include il footer edizione via refreshProfileUI()
  // .exe desktop NON firmato (solo Electron): avviso minimal d'uso all'avvio.
  // Nella web build servita sulla VM il bridge non c'è → nessun toast.
  if (window.ehubNative) setTimeout(() => hubToast(UNSIGNED_NOTICE), 700);

  // Risolvi subito i tool: bridge Electron (desktop) o fetch relativo (edizione web).
  // Poi si apre direttamente Lavoro, con l'albero: niente schermata di scelta.
  // Se Lavoro non si può caricare, compare la schermata di ripiego.
  initFolder().then(() => {
    if (lavoroDisponibile() && enabledApps().some(a => a.id === 'lavoro')) apriLavoro();
    else document.getElementById('welcome').classList.remove('hidden');
    // la domanda sul lavoro non salvato arriva quando Lavoro è pronto a riceverlo;
    // aperto col doppio clic su un file .quadra, si apre quel file (e la domanda aspetta)
    setTimeout(async () => {
      let daFile = false;
      try { daFile = await apriFileDelSistema(); } catch (e) { daFile = false; }
      avviaRecupero({ chiedi: !daFile });
    }, 1500);
  }).catch(() => document.getElementById('welcome').classList.remove('hidden'));

  // Densità UI applicata all'avvio + stato attivo dei controlli settings.
  applyDensity();
  // Font di sistema applicato all'avvio + stato attivo del selettore.
  applyFont();
  // Dimensione testo applicata all'avvio + stato attivo del selettore.
  applyTextSize();
  // Riduzione animazioni / intensità ombre: applicati all'avvio + stato attivo dei selettori.
  applyMotion();
  applyShadow();

  // Login aziendale (gate all'avvio, bypassabile) + profilo locale.
  initAuth();
  ascoltaAzienda();
  // l'assistente IA, se l'utente ne ha collegato uno (solo app desktop)
  initIa();
  initStorico();
  initStudio();
  initComandi(); initTrova();
  renderStatoFile();

  /* La sidebar si chiude col suo pulsante o col tasto B, e basta. Prima un
     clic su un punto «morto» la collassava: con l'albero dentro, i punti morti
     sono i titoli dei capitoli e le righe di stato — si cercava di leggere una
     tappa e la sidebar si chiudeva in faccia. */

  // Tendine palette/font e pannello Impostazioni: chiusura su click fuori o Esc.
  document.addEventListener('click', e => {
    const settings = document.getElementById('side-settings');
    if (settings && !settings.contains(e.target)) { closeSettings(); closePaletteMenu(); closeFontMenu(); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closePaletteMenu(); closeFontMenu(); closeSettings(); } });
});

// ── STEP 5 — esposizione su window delle funzioni richiamate dagli handler
// inline (onclick/onkeydown/oninput nel markup e nei template di renderList/
// renderWelcomeCards). Necessaria ora che questo script è un modulo ES (le
// funzioni top-level non sono globali). Comportamento invariato.
Object.assign(window, {
  openBackup, closeBackup, backupEsporta, backupImporta,
  openStudio, closeStudio, openStorico, closeStorico, openRegole, closeRegole,
  openIa, closeIa, iaCollega, iaScollega, iaManuale, iaCopiaConfigurazione,
  launchApp, filterList, goHome, reloadApp, closeSession,
  setTheme, setPalette, toggleTheme, toggleSidebar,
  toggleSettings, closeSettings, setDensity, setFont, setTextSize, setUiScale, setUiScalePct, nudgeUiScale, setMotion, setShadow,
  openGuide, closeGuide, startHubTour, openLegal, closeLegal, openCredits, closeCredits,
  openAppearance, closeAppearance,
  saveProgettoQuadra, saveProgettoQuadraAs, openProgettoQuadra, onEhubFile, newProgettoQuadra,
  apriAtto, apriPartiFile, apriTrova, apriDatiLavoro, apriTecnico, apriRamo, apriRevisione, comandoAlbero, espandiRami, renderRevisioni, apriLavoro,
  toggleGruppo, togliAperto, apriTab, menuAggiungi, toggleDocLavoro, apriNodoLavoro, apriDocumentoLavoro, menuNodoLavoro, menuSezioneLavoro, menuDocLavoro,
  trascinaSezione, sopraSezione, fuoriSezione, lasciaSezione, fineTrascina,
});

