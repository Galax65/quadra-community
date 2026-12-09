const { app, BrowserWindow, Menu, shell, ipcMain, dialog, screen } = require('electron')
const path = require('path')
const fs = require('fs')

// ── Progetto Quadra: cartella di salvataggio ricordata (scelta la prima volta) ──
function configPath() {
  return path.join(app.getPath('userData'), 'ehub-config.json')
}
function readConfig() {
  try { return JSON.parse(fs.readFileSync(configPath(), 'utf8')) || {} } catch (e) { return {} }
}
function writeConfig(cfg) {
  try { fs.writeFileSync(configPath(), JSON.stringify(cfg, null, 2), 'utf8') } catch (e) { /* best-effort */ }
}
async function pickProjectDir() {
  const win = BrowserWindow.getFocusedWindow()
  const res = await dialog.showOpenDialog(win, {
    title: 'Scegli la cartella dei progetti Quadra',
    properties: ['openDirectory', 'createDirectory'],
  })
  if (res.canceled || !res.filePaths || !res.filePaths.length) return null
  return res.filePaths[0]
}

/* SCRITTURA SICURA. Il file si scrive accanto con un nome temporaneo, si
   forza su disco, e solo allora prende il posto del vecchio (rename: atomico
   sullo stesso disco). Se il programma o il computer si fermano a metà, il
   progetto di prima resta intatto invece di restare troncato. */
function scriviSicuro(full, content) {
  const tmp = full + '.salvataggio-in-corso'
  const fd = fs.openSync(tmp, 'w')
  try { fs.writeSync(fd, content, null, 'utf8'); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  fs.renameSync(tmp, full)
}

/* I LAVORI RECENTI: gli ultimi file .quadra aperti o salvati, per la pagina
   iniziale. Si tengono nella configurazione di Quadra (cartella dati), solo i
   percorsi; un file spostato o cancellato sparisce dall'elenco da solo. */
const MAX_RECENTI = 8
const eProgetto = (p) => typeof p === 'string' && /\.(quadra|ehub)$/i.test(p)
function ricordaRecente(p) {
  if (!eProgetto(p)) return
  const cfg = readConfig()
  const prima = Array.isArray(cfg.recenti) ? cfg.recenti.filter((x) => x && x !== p) : []
  writeConfig({ ...cfg, recenti: [p, ...prima].slice(0, MAX_RECENTI) })
}
function dimenticaRecente(p) {
  const cfg = readConfig()
  if (Array.isArray(cfg.recenti)) writeConfig({ ...cfg, recenti: cfg.recenti.filter((x) => x !== p) })
}
/** Legge un progetto e lo mette in cima ai recenti. Ritorna { path, content } | { error, mancante? }. */
function leggiProgetto(p) {
  if (!eProgetto(p)) return { error: 'non è un file di Quadra' }
  if (!fs.existsSync(p)) { dimenticaRecente(p); return { error: 'il file non c\'è più', mancante: true } }
  const content = fs.readFileSync(p, 'utf8')
  ricordaRecente(p)
  return { path: p, content }
}
ipcMain.handle('ehub:recenti', async () => {
  const lista = Array.isArray(readConfig().recenti) ? readConfig().recenti : []
  const out = []
  for (const p of lista) {
    try {
      const st = fs.statSync(p)
      out.push({ percorso: p, nome: path.basename(p).replace(/\.(quadra|ehub)$/i, ''), cartella: path.dirname(p), modificato: st.mtimeMs })
    } catch (e) { /* spostato o cancellato: non si mostra */ }
  }
  return out
})
// «Apri»: la finestra del sistema, nella cartella dei progetti.
ipcMain.handle('ehub:apri-progetto', async () => {
  try {
    const win = BrowserWindow.getFocusedWindow()
    const cfg = readConfig()
    const res = await dialog.showOpenDialog(win, {
      title: 'Apri un lavoro di Quadra',
      defaultPath: cfg.projectDir && fs.existsSync(cfg.projectDir) ? cfg.projectDir : app.getPath('documents'),
      filters: [{ name: 'Progetto Quadra', extensions: ['quadra', 'ehub'] }],
      properties: ['openFile'],
    })
    if (res.canceled || !res.filePaths || !res.filePaths.length) return { canceled: true }
    return leggiProgetto(res.filePaths[0])
  } catch (err) { return { error: String((err && err.message) || err) } }
})
// Un lavoro recente, dal suo percorso (solo file .quadra/.ehub).
ipcMain.handle('ehub:leggi-progetto', async (_e, { path: p }) => {
  try { return leggiProgetto(p) } catch (err) { return { error: String((err && err.message) || err) } }
})

/* LA COPIA DI RECUPERO: il lavoro non ancora salvato, scritto ogni minuto
   dall'hub nella cartella dati di Quadra. Il «Salva» la cancella; al riavvio,
   se c'è, l'hub chiede se ripristinarla. */
const fileRecupero = () => path.join(app.getPath('userData'), 'recupero.quadra')
ipcMain.handle('ehub:recupero', async (_e, { azione, content }) => {
  try {
    if (azione === 'scrivi') { scriviSicuro(fileRecupero(), String(content)); return { ok: true } }
    if (azione === 'leggi') return fs.existsSync(fileRecupero()) ? { content: fs.readFileSync(fileRecupero(), 'utf8') } : {}
    if (azione === 'cancella') { if (fs.existsSync(fileRecupero())) fs.unlinkSync(fileRecupero()); return { ok: true } }
    return { error: 'azione sconosciuta' }
  } catch (err) { return { error: String((err && err.message) || err) } }
})

// Salva un progetto Quadra: la prima volta chiede la cartella e la ricorda.
ipcMain.handle('ehub:save-project', async (_e, { filename, content }) => {
  try {
    let dir = readConfig().projectDir
    if (!dir || !fs.existsSync(dir)) {
      dir = await pickProjectDir()
      if (!dir) return { canceled: true }
      writeConfig({ ...readConfig(), projectDir: dir })
    }
    const safe = path.basename(String(filename || 'progetto.quadra'))
    const full = path.join(dir, safe)
    scriviSicuro(full, content)
    ricordaRecente(full)
    return { path: full }
  } catch (err) {
    return { error: String((err && err.message) || err) }
  }
})

// «Salva con nome»: finestra di salvataggio nativa (nome + cartella, pulsante «Salva»).
// La cartella scelta diventa quella dei progetti. Ritorna { path } | { canceled } | { error }.
ipcMain.handle('ehub:save-project-as', async (_e, { filename, content }) => {
  try {
    const win = BrowserWindow.getFocusedWindow()
    const cfg = readConfig()
    const base = cfg.projectDir && fs.existsSync(cfg.projectDir) ? cfg.projectDir : app.getPath('documents')
    const res = await dialog.showSaveDialog(win, {
      title: 'Salva il progetto Quadra',
      buttonLabel: 'Salva',
      defaultPath: path.join(base, path.basename(String(filename || 'progetto.quadra'))),
      filters: [{ name: 'Progetto Quadra', extensions: ['quadra'] }],
      properties: ['createDirectory', 'showOverwriteConfirmation'],
    })
    if (res.canceled || !res.filePath) return { canceled: true }
    const full = res.filePath.toLowerCase().endsWith('.quadra') ? res.filePath : res.filePath + '.quadra'
    scriviSicuro(full, content)
    writeConfig({ ...readConfig(), projectDir: path.dirname(full) })
    ricordaRecente(full)
    return { path: full }
  } catch (err) {
    return { error: String((err && err.message) || err) }
  }
})

// Riscrive un progetto già salvato nello stesso file (dopo «Salva con nome»).
ipcMain.handle('ehub:save-project-to', async (_e, { path: p, content }) => {
  try {
    if (!p || typeof p !== 'string' || !p.toLowerCase().endsWith('.quadra')) return { error: 'percorso non valido' }
    if (!fs.existsSync(path.dirname(p))) return { error: 'cartella non trovata' }
    scriviSicuro(p, content)
    ricordaRecente(p)
    return { path: p }
  } catch (err) {
    return { error: String((err && err.message) || err) }
  }
})

// Cambia la cartella di salvataggio progetti.
/* La STAMPA di un PDF passa dal visore del sistema (Anteprima su Mac): ha
   tutte le opzioni della stampante e non dipende dal visore PDF di Chromium,
   che nell'app lasciava il riquadro bianco. Il file va in una cartella
   temporanea di Quadra, col nome del documento. */
ipcMain.handle('ehub:apri-pdf', async (_e, { data, filename }) => {
  try {
    const dir = path.join(app.getPath('temp'), 'Quadra-stampe')
    fs.mkdirSync(dir, { recursive: true })
    const nome = path.basename(String(filename || 'stampa.pdf')).replace(/[^\w.\- àèéìòù]/gi, '_')
    const p = path.join(dir, nome.toLowerCase().endsWith('.pdf') ? nome : nome + '.pdf')
    fs.writeFileSync(p, Buffer.from(data))
    const err = await shell.openPath(p)
    return err ? { error: err } : { path: p }
  } catch (e) { return { error: String(e && e.message || e) } }
})

/* IL COLLEGAMENTO CON ARCHICAD: l'interfaccia JSON ufficiale che Archicad
   apre su 127.0.0.1 (porte 19723–19744) quando è aperto. Niente componenti
   aggiuntivi. Passano i comandi di lettura che servono al computo, e la
   scrittura dei valori delle proprietà (le voci assegnate, nel gruppo «Quadra»)
   (shared/bim/archicad.ts); la porta trovata si ricorda finché risponde. */
const ARCHICAD_COMANDI = new Set([
  'API.IsAlive', 'API.GetProductInfo', 'API.GetAllElements', 'API.GetTypesOfElements', 'API.GetSelectedElements',
  'API.GetAllPropertyNames', 'API.GetPropertyIds', 'API.GetPropertyValuesOfElements',
  // la sola scrittura: le proprietà di Quadra (Assegnazioni, Voci EP, Stato computo), da comandi-bim.ts
  'API.SetPropertyValuesOfElements',
  'API.GetComponentsOfElements', 'API.GetPropertyValuesOfElementComponents',
  'API.GetAllClassificationSystems', 'API.GetClassificationsOfElements',
])
let archicadPorta = null
async function archicadPost(porta, command, parameters, attesaMs) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), attesaMs)
  try {
    const r = await fetch(`http://127.0.0.1:${porta}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parameters === undefined ? { command } : { command, parameters }), signal: ctrl.signal,
    })
    return await r.json()
  } finally { clearTimeout(t) }
}
async function archicadTrova() {
  const porte = Array.from({ length: 22 }, (_, i) => 19723 + i)
  const vive = await Promise.all(porte.map(async (p) => {
    try { const j = await archicadPost(p, 'API.IsAlive', undefined, 800); return j && j.succeeded && j.result && j.result.isAlive ? p : null } catch { return null }
  }))
  return vive.find((p) => p !== null) ?? null
}
ipcMain.handle('ehub:archicad', async (_e, { comando, parametri }) => {
  const command = String(comando || '').startsWith('API.') ? String(comando) : 'API.' + comando
  if (!ARCHICAD_COMANDI.has(command)) return { error: 'Comando non ammesso: ' + command }
  try {
    for (let tentativo = 0; tentativo < 2; tentativo++) {
      if (archicadPorta === null) archicadPorta = await archicadTrova()
      if (archicadPorta === null) return { error: 'Archicad non risponde: aprilo con il progetto, poi riprova.', assente: true }
      let j
      try { j = await archicadPost(archicadPorta, command, parametri, 120000) } catch { archicadPorta = null; continue }
      if (j && j.succeeded) return { result: j.result }
      const code = j && j.error && j.error.code
      if (code === 4001) return { error: 'Archicad ha una finestra di dialogo aperta: chiudila e riprova.' }
      return { error: `${command}: ${(j && j.error && j.error.message) || 'errore'} (${code ?? '?'})` }
    }
    return { error: 'Archicad non risponde: aprilo con il progetto, poi riprova.', assente: true }
  } catch (e) { return { error: String(e && e.message || e) } }
})

ipcMain.handle('ehub:choose-project-dir', async () => {
  const dir = await pickProjectDir()
  if (!dir) return { canceled: true }
  writeConfig({ ...readConfig(), projectDir: dir })
  return { path: dir }
})

function buildMenu() {
  const isMac = process.platform === 'darwin'

  // Menu minimo: tiene attivi gli shortcut standard (copia/incolla/seleziona,
  // chiudi, ricarica, zoom). Senza questo, su macOS Cmd+C/V/Q smettono di
  // funzionare in un'app di data-entry.
  /* Due lavori affiancati. Capita spesso di pescare voci da un computo già
     fatto: si apre la seconda finestra, si mettono una accanto all'altra e si
     copiano le voci da una parte all'altra. */
  const menuFile = {
    label: 'File',
    submenu: [
      { label: 'Nuova finestra', accelerator: 'CmdOrCtrl+Shift+N', click: () => createWindow() },
      { type: 'separator' },
      { role: 'close', label: 'Chiudi finestra' },
    ],
  }
  const template = [
    ...(isMac ? [{
      label: app.name,
      submenu: [
        { role: 'about', label: 'Info su Quadra' },
        { type: 'separator' },
        { role: 'hide', label: 'Nascondi Quadra' },
        { role: 'hideOthers', label: 'Nascondi altre' },
        { role: 'unhide', label: 'Mostra tutte' },
        { type: 'separator' },
        { role: 'quit', label: 'Esci da Quadra' }
      ]
    }] : []),
    menuFile,
    {
      label: 'Modifica',
      submenu: [
        { role: 'undo', label: 'Annulla' },
        { role: 'redo', label: 'Ripeti' },
        { type: 'separator' },
        { role: 'cut', label: 'Taglia' },
        { role: 'copy', label: 'Copia' },
        { role: 'paste', label: 'Incolla' },
        { role: 'selectAll', label: 'Seleziona tutto' }
      ]
    },
    {
      label: 'Vista',
      submenu: [
        { role: 'reload', label: 'Ricarica' },
        { role: 'forceReload', label: 'Ricarica forzata' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Zoom 100%' },
        { role: 'zoomIn', label: 'Aumenta zoom' },
        { role: 'zoomOut', label: 'Riduci zoom' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Schermo intero' },
        { role: 'toggleDevTools', label: 'Strumenti sviluppatore' }
      ]
    },
    ...(isMac ? [{
      label: 'Finestra',
      submenu: [
        { role: 'minimize', label: 'Riduci a icona' },
        { role: 'zoom', label: 'Ingrandisci' },
        { role: 'front', label: 'Porta tutte in primo piano' }
      ]
    }] : [])
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

// ── Dimensione e posizione della finestra: si ricordano all'uscita ──────────
// Salvate in <userData>/finestra.json. All'avvio si riusano solo se la finestra
// cade ancora su uno schermo collegato (es. monitor esterno staccato → default).
const FILE_FINESTRA = () => path.join(app.getPath('userData'), 'finestra.json')

function leggiFinestra() {
  try {
    const f = JSON.parse(fs.readFileSync(FILE_FINESTRA(), 'utf8'))
    if (![f.x, f.y, f.width, f.height].every(Number.isFinite)) return null
    const area = screen.getDisplayMatching({ x: f.x, y: f.y, width: f.width, height: f.height }).workArea
    // almeno 100×50 px della barra del titolo devono restare sullo schermo trovato
    const visibile = f.x + f.width - 100 > area.x && f.x + 100 < area.x + area.width &&
      f.y >= area.y - 10 && f.y + 50 < area.y + area.height
    if (!visibile) return null
    return {
      x: f.x, y: f.y,
      width: Math.min(Math.max(f.width, 1024), area.width),
      height: Math.min(Math.max(f.height, 600), area.height),
      massimizzata: !!f.massimizzata, schermoIntero: !!f.schermoIntero,
    }
  } catch (e) { return null }
}

function salvaFinestra(win) {
  try {
    if (win.isDestroyed() || win.isMinimized()) return
    // da massimizzata o a schermo intero si ricordano le misure «normali» sottostanti
    const b = (win.isMaximized() || win.isFullScreen()) ? win.getNormalBounds() : win.getBounds()
    fs.writeFileSync(FILE_FINESTRA(), JSON.stringify({ ...b, massimizzata: win.isMaximized(), schermoIntero: win.isFullScreen() }))
  } catch (e) { /* non bloccare l'uscita */ }
}

function createWindow() {
  const ricordata = leggiFinestra()
  // La seconda finestra non si sovrappone alla prima: si sposta di un filo, così
  // si affiancano subito senza doverle inseguire.
  const aperte = BrowserWindow.getAllWindows().length
  const scarto = aperte * 28
  const win = new BrowserWindow({
    width: ricordata ? ricordata.width : 1440,
    height: ricordata ? ricordata.height : 900,
    ...(ricordata ? { x: ricordata.x + scarto, y: ricordata.y + scarto } : {}),
    minWidth: 1024,
    minHeight: 600,
    title: 'Quadra',
    backgroundColor: '#0d1117',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      // STEP 7 — hardening: il renderer (hub) è ISOLATO dal contesto Node. Il
      // preload espone solo un'API minima via contextBridge (window.ehubNative).
      // sandbox resta false perché il preload usa 'fs' per la cartella risorse;
      // il renderer non ha comunque accesso diretto a Node.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      // Il visore PDF di Chromium è un PLUGIN, e in Electron i plugin sono
      // spenti di default: senza questo, l'anteprima di stampa mostra una
      // pagina bianca invece del documento.
      plugins: true
    }
  })

  if (ricordata && ricordata.massimizzata) win.maximize()
  if (ricordata && ricordata.schermoIntero) win.setFullScreen(true)
  // si salva quando la si sposta o ridimensiona (con calma) e comunque alla chiusura
  let timer = null
  const salvaDopo = () => { clearTimeout(timer); timer = setTimeout(() => salvaFinestra(win), 800) }
  for (const ev of ['resize', 'move', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) win.on(ev, salvaDopo)
  /* NON CHIUDERE PORTANDOSI VIA IL LAVORO. Il progetto vive in memoria finché
     non lo si salva in un file .quadra: alla chiusura si chiede, come fa ogni
     programma che tratta documenti. La domanda arriva solo se c'è davvero
     qualcosa da salvare (lo sa l'hub). */
  let chiusuraConfermata = false
  win.on('close', (e) => {
    clearTimeout(timer)
    salvaFinestra(win)
    if (chiusuraConfermata || win.webContents.isDestroyed()) return
    e.preventDefault()
    /* La domanda si fa una volta sola, e alla fine si CHIUDE PER DAVVERO
       (destroy): con win.close() si ripasserebbe di qui e la finestra non si
       chiuderebbe più, costringendo all'uscita forzata. Se la pagina non
       risponde entro un attimo, si chiude lo stesso: non si tiene in ostaggio
       l'utente per un controllo. */
    const chiedi = win.webContents.executeJavaScript('(()=>{try{return !!(window.__quadraDirty&&window.__quadraDirty())}catch(_){return false}})()').catch(() => false)
    const entro = (ms) => new Promise((r) => setTimeout(() => r(false), ms))
    Promise.race([chiedi, entro(1500)])
      .then(async (sporco) => {
        if (!sporco) { chiusuraConfermata = true; win.destroy(); return }
        const { response } = await dialog.showMessageBox(win, {
          type: 'warning',
          buttons: ['Salva', 'Esci senza salvare', 'Annulla'],
          defaultId: 0,
          cancelId: 2,
          title: 'Quadra',
          message: 'Ci sono modifiche non salvate.',
          detail: 'Il lavoro di questa sessione non è ancora in un file .quadra. Salvandolo potrai riaprirlo da dove sei.',
        })
        if (response === 2) return
        if (response === 0) {
          await Promise.race([
            win.webContents.executeJavaScript('(async()=>{try{return await window.__quadraSalva()}catch(_){return false}})()').catch(() => false),
            entro(15000),
          ])
        }
        chiusuraConfermata = true
        win.destroy()
      })
      .catch(() => { chiusuraConfermata = true; win.destroy() })
  })

  win.loadFile('Quadra.html')

  // Apri i link esterni nel browser di sistema, non in una finestra Electron.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url)
      return { action: 'deny' }
    }
    return { action: 'allow' }
  })
}

app.whenReady().then(() => {
  buildMenu()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

/* Chiusa l'ultima finestra si chiude il programma, anche su Mac: la
   convenzione del Mac (l'app resta aperta nel Dock, senza finestre) qui
   costringeva a chiudere due volte — prima la finestra, con la domanda
   «Salva?», poi Quadra. Il salvataggio l'ha già chiesto la finestra. */
app.on('window-all-closed', () => {
  app.quit()
})
