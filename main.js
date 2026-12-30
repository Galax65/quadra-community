const { app, BrowserWindow, Menu, shell, ipcMain, dialog, screen, nativeImage, session } = require('electron')
const path = require('path')
const fs = require('fs')
const os = require('os')
const crypto = require('crypto')
const blocco = require('./blocco')
const inLavorazione = require('./in-lavorazione')
const caratteri = require('./caratteri')
const recupero = require('./recupero')
const storico = require('./storico')
const lavoriStudio = require('./lavori-studio')
const ia = require('./ia')
const cartelleDocumenti = require('./cartelle-documenti')
const sicurezza = require('./sicurezza')
const cartellaStudio = require('./cartella-studio')
const cartellaUnica = require('./cartella-unica')
const archivioLavoro = require('./archivio-lavoro')
const { execFile } = require('child_process')

/* I COMANDI DELLA PAGINA (preload.js): si ascolta solo la pagina di Quadra (sicurezza.js). Ogni
   comando riceve un oggetto; i percorsi li controlla ognuno per sé. */
function comando(canale, fn) {
  ipcMain.handle(canale, (e, a) => {
    if (!sicurezza.ascolta(e.senderFrame, __dirname)) return { error: 'comando non ammesso da questa pagina' }
    return fn(e, a && typeof a === 'object' && !Array.isArray(a) ? a : {})
  })
}
// La cartella risorse, dove vivono gli .html degli strumenti: la pagina non legge file da sé (sandbox)
ipcMain.on('ehub:risorse', (e, a) => {
  try {
    if (!sicurezza.ascolta(e.senderFrame, __dirname)) throw new Error('comando non ammesso da questa pagina')
    const nome = a && a.nome != null ? String(a.nome) : null
    if (nome === null) { e.returnValue = { cartella: path.basename(__dirname) || 'Quadra', html: fs.readdirSync(__dirname, { withFileTypes: true }).filter((d) => d.isFile() && /\.html$/i.test(d.name)).map((d) => d.name) }; return }
    if (nome !== path.basename(nome) || !/\.html$/i.test(nome)) throw new Error('non è una pagina di Quadra: ' + nome)
    e.returnValue = { testo: fs.readFileSync(path.join(__dirname, nome), 'utf8') }
  } catch (err) { e.returnValue = { error: String((err && err.message) || err) } }
})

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
/* La cartella dei lavori: quella scelta nelle impostazioni (`cartellaLavori`: resta quella, anche se
   adesso non risponde o si salva altrove); se no l'ultima usata (`projectDir`). Da lì partono «Apri» e
   il primo «Salva»; il file va dove dice l'utente. */
const cartellaLavori = () => { const c = readConfig().cartellaLavori; return typeof c === 'string' && path.isAbsolute(c) ? c : null }
const dirLavori = () => cartellaLavori() || readConfig().projectDir || null
const dirLavoriCheRisponde = () => [cartellaLavori(), readConfig().projectDir].find((d) => d && fs.existsSync(d)) || null
const ricordaDirLavori = (dir) => { if (!cartellaLavori()) writeConfig({ ...readConfig(), projectDir: dir }) }
async function pickProjectDir() {
  const win = BrowserWindow.getFocusedWindow()
  const res = await dialog.showOpenDialog(win, {
    title: 'Scegli la cartella dei lavori',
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
  recentiPerIa()
}
function dimenticaRecente(p) {
  const cfg = readConfig()
  if (Array.isArray(cfg.recenti)) writeConfig({ ...cfg, recenti: cfg.recenti.filter((x) => x !== p) })
  recentiPerIa()
}
/** Con un assistente collegato, i percorsi dei recenti stanno anche in ia/ (ia.js); se no, niente. */
function recentiPerIa() {
  try { ia.scriviRecenti(app.getPath('userData'), iaAttivo() ? readConfig().recenti || [] : null) } catch (e) { /* al prossimo cambio */ }
}
/* LO STORICO DEI SALVATAGGI (storico.js): ogni «Salva» lascia una copia datata. Si scrive nella
   cartella scelta (configurazione, `storico`: { cartella, prima[] }), o nella cartella dati di
   Quadra; si legge anche da quelle scelte prima. */
const storicoPredefinito = () => path.join(app.getPath('userData'), 'storico')
const sceltaStorico = () => { const s = readConfig().storico || {}; return { cartella: typeof s.cartella === 'string' && path.isAbsolute(s.cartella) ? s.cartella : null, prima: Array.isArray(s.prima) ? s.prima.filter((x) => typeof x === 'string') : [] } }
const basiScrittura = () => { const c = sceltaStorico().cartella; return c ? [c, storicoPredefinito()] : [storicoPredefinito()] }
const basiLettura = () => [...new Set([...basiScrittura(), ...sceltaStorico().prima])]
/** Scrive un lavoro e ne lascia copia nello storico: prima il file che c'era, se lo storico non lo ha. → lo stato della copia. */
function scriviConStorico(full, content) {
  storico.archiviaFile(basiScrittura(), full)
  scriviSicuro(full, content)
  return storico.archivia(basiScrittura(), full, content)
}
comando('ehub:storico', async (_e, { azione, percorso, file, riassunto } = {}) => {
  try {
    const basi = basiLettura()
    if (percorso != null && (!eProgetto(percorso) || !path.isAbsolute(percorso))) return { error: 'percorso non valido' }
    if (azione === 'elenco') {
      const { cartella } = sceltaStorico()
      return { versioni: percorso ? storico.versioni(basi, percorso) : [], lavori: storico.lavori(basi), cartella: cartella || storicoPredefinito(), scelta: !!cartella, manca: !!cartella && !fs.existsSync(cartella) }
    }
    if (azione === 'apertura') return percorso && !storico.dentroStorico(basi, percorso) ? storico.archiviaFile(basiScrittura(), percorso) : {}
    if (azione === 'leggi') return { content: storico.leggi(basi, file) }
    if (azione === 'annota') { storico.annota(basi, file, riassunto); return { ok: true } }
    if (azione === 'ripristina') return { path: storico.ripristina(basi, percorso, file, { altrove: dirLavoriCheRisponde() }) }
    if (azione === 'apri-cartella') {
      const d = basiScrittura().find((b) => fs.existsSync(b))
      if (!d) return { error: 'la cartella nasce col primo salvataggio' }
      const err = await shell.openPath(d); return err ? { error: err } : { ok: true }
    }
    if (azione === 'scegli-cartella' || azione === 'cartella-predefinita') {
      const s = sceltaStorico()
      let nuova = null
      if (azione === 'scegli-cartella') {
        const res = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow(), { title: 'Scegli dove tenere le copie dei salvataggi', properties: ['openDirectory', 'createDirectory'] })
        if (res.canceled || !res.filePaths || !res.filePaths.length) return { canceled: true }
        nuova = res.filePaths[0]
      }
      const prima = [...new Set([...s.prima, s.cartella].filter((x) => x && x !== nuova))]
      writeConfig({ ...readConfig(), storico: { ...(nuova ? { cartella: nuova } : {}), prima } })
      return { ok: true }
    }
    return { error: 'azione sconosciuta' }
  } catch (err) { return { error: String((err && err.message) || err) } }
})

/* I DATI DELLO STUDIO (cartella-studio.js): la cartella con i file dello studio, e i loro backup.
   Nella configurazione `studio`: { cartella? } e `backupStudio`: { cartella?, controllato? }. */
const studioPredefinito = () => path.join(app.getPath('documents'), cartellaStudio.NOME)
const sceltaStudio = () => { const c = (readConfig().studio || {}).cartella; return typeof c === 'string' && path.isAbsolute(c) ? c : null }
const dirStudio = () => sceltaStudio() || studioPredefinito()
const backupPredefinito = () => path.join(app.getPath('userData'), 'backup-studio')
const sceltaBackup = () => { const c = (readConfig().backupStudio || {}).cartella; return typeof c === 'string' && path.isAbsolute(c) ? c : null }
const basiBackup = () => { const c = sceltaBackup(); return c ? [c, backupPredefinito()] : [backupPredefinito()] }
const chiediCartella = async (titolo) => {
  const res = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow(), { title: titolo, properties: ['openDirectory', 'createDirectory'] })
  return res.canceled || !res.filePaths || !res.filePaths.length ? null : res.filePaths[0]
}
/* LA CARTELLA COMUNE (cartella-unica.js): `cartellaUnica` è la cartella scelta; dove stanno i dati dello
   studio e i modelli resta scritto ognuno per sé, così una parte può restare altrove. La cartella dei
   lavori è un'altra scelta, `cartellaLavori`. */
const oggiUnica = () => ({
  studio: { cartella: dirStudio(), scelta: !!sceltaStudio() },
  modelli: { cartella: readConfig().modelliDir || path.join(app.getPath('documents'), 'Modelli di Quadra'), scelta: !!readConfig().modelliDir },
})
const statoUnica = () => {
  const c = readConfig().cartellaUnica
  if (typeof c !== 'string' || !path.isAbsolute(c)) return null
  return { cartella: c, manca: !fs.existsSync(c), parti: cartellaUnica.proposta(c, oggiUnica()).map(({ nome, oggi, uguale }) => ({ nome, cartella: oggi, dentro: uguale })) }
}
let lavoriCambiati = () => {} // l'elenco dei lavori si rilegge per intero
let _unicaInAttesa = null // la cartella indicata, in attesa della conferma: si usa solo quella
comando('ehub:cartella-unica', async (_e, a) => {
  try {
    if (a.azione === 'scegli') {
      const c = await chiediCartella('La cartella comune: i dati dello studio e i modelli'); if (!c) return { canceled: true }
      const radice = cartellaUnica.radiceDa(c), prova = cartellaUnica.prova(radice)
      if (prova.some((p) => !p.ok)) { _unicaInAttesa = null; return { radice, prova } }
      _unicaInAttesa = radice
      return { radice, prova, parti: cartellaUnica.proposta(radice, oggiUnica()) }
    }
    if (a.azione === 'usa') {
      const radice = _unicaInAttesa; _unicaInAttesa = null
      if (!radice) return { error: 'prima si sceglie la cartella' }
      const tieni = Array.isArray(a.tieni) ? a.tieni : [], oggi = oggiUnica()
      const usa = cartellaUnica.proposta(radice, oggi).filter((p) => !tieni.includes(p.id)), di = (id) => (usa.find((p) => p.id === id) || {}).cartella
      cartellaUnica.prepara(radice, usa, { modelliDa: di('modelli') && !uguale(cartellaModelli(), di('modelli')) ? cartellaModelli() : null })
      const cfg = readConfig()
      writeConfig({ ...cfg, cartellaUnica: radice,
        ...(di('studio') ? { studio: { cartella: di('studio') } } : {}),
        ...(di('modelli') ? { modelliDir: di('modelli') } : {}) })
      return { ok: true }
    }
    if (a.azione === 'prova') { const s = statoUnica(); return s ? { radice: s.cartella, prova: cartellaUnica.prova(s.cartella) } : { error: 'la cartella non è scelta' } }
    if (a.azione === 'scegli-lavori') {
      const c = await chiediCartella('La cartella che contiene i lavori'); if (!c) return { canceled: true }
      const prova = cartellaUnica.prova(c)
      if (!prova[0].ok) return { radice: c, prova }
      writeConfig({ ...readConfig(), cartellaLavori: path.resolve(c) }); lavoriCambiati()
      return { ok: true, radice: c, prova }
    }
    if (a.azione === 'lascia-lavori') { const { cartellaLavori: _via, ...cfg } = readConfig(); writeConfig(cfg); lavoriCambiati(); return { ok: true } }
    if (a.azione === 'prova-lavori') return cartellaLavori() ? { radice: cartellaLavori(), prova: cartellaUnica.prova(cartellaLavori()) } : { error: 'la cartella non è scelta' }
    if (a.azione === 'apri-lavori') { const c = cartellaLavori(); if (!c || !fs.existsSync(c)) return { error: 'la cartella non risponde' }; const err = await shell.openPath(c); return err ? { error: err } : { ok: true } }
    if (a.azione === 'apri') { const s = statoUnica(); if (!s || s.manca) return { error: 'la cartella non risponde' }; const err = await shell.openPath(s.cartella); return err ? { error: err } : { ok: true } }
    return { error: 'azione sconosciuta' }
  } catch (err) { return { error: String((err && err.message) || err) } }
})
const uguale = (a, b) => path.resolve(a) === path.resolve(b)
comando('ehub:studio', async (_e, a) => {
  try {
    const dir = dirStudio(), basi = basiBackup()
    if (a.azione === 'stato') {
      const elenco = cartellaStudio.elencoBackup(basi), scelta = sceltaBackup()
      const nella = scelta ? cartellaStudio.elencoBackup([scelta]) : elenco
      return {
        unica: statoUnica(), lavori: cartellaLavori() ? { cartella: cartellaLavori(), manca: !fs.existsSync(cartellaLavori()) } : null, cartella: dir, scelta: !!sceltaStudio(), manca: !!sceltaStudio() && !fs.existsSync(dir),
        backup: { cartella: basi[0], scelta: !!scelta, manca: !!scelta && !fs.existsSync(scelta), ultimo: nella[0] ? nella[0].ts : null, controllato: (readConfig().backupStudio || {}).controllato || null, elenco: elenco.slice(0, 60) },
      }
    }
    if (a.azione === 'prepara') return { id: cartellaStudio.prepara(dir, { crea: !sceltaStudio() }) }
    if (a.azione === 'leggi') return cartellaStudio.leggiParte(dir, a.parte)
    if (a.azione === 'scrivi') return cartellaStudio.scriviParte(dir, a.parte, a.dati, a.firma, a.daParte)
    if (a.azione === 'da-parte') { cartellaStudio.mettiDaParte(dir, a.parte, a.elementi); return { ok: true } }
    if (a.azione === 'scegli-cartella' || a.azione === 'cartella-predefinita') {
      let nuova = null
      if (a.azione === 'scegli-cartella') { const c = await chiediCartella('La cartella dello studio'); if (!c) return { canceled: true }; nuova = cartellaStudio.daScelta(c); cartellaStudio.prepara(nuova) }
      writeConfig({ ...readConfig(), studio: nuova ? { cartella: nuova } : {} })
      return { ok: true }
    }
    if (a.azione === 'backup') {
      const r = cartellaStudio.backup(basi, String(a.testo || ''))
      if (!r.errore && !r.ripiego) writeConfig({ ...readConfig(), backupStudio: { ...(readConfig().backupStudio || {}), controllato: Date.now() } })
      return r
    }
    if (a.azione === 'prezzari-mancanti') return { mancano: cartellaStudio.prezzariMancanti(basi, Array.isArray(a.elenco) ? a.elenco : []) }
    if (a.azione === 'backup-prezzario') return cartellaStudio.backupPrezzario(basi, a.prezzario, String(a.testo || ''))
    if (a.azione === 'leggi-backup') return { testo: cartellaStudio.leggiBackup(basi, a.file) }
    if (a.azione === 'scegli-backup' || a.azione === 'backup-predefinito') {
      const c = a.azione === 'scegli-backup' ? await chiediCartella('Dove tenere i backup dei dati dello studio') : null
      if (a.azione === 'scegli-backup' && !c) return { canceled: true }
      writeConfig({ ...readConfig(), backupStudio: c ? { cartella: c } : {} })
      return { ok: true }
    }
    if (a.azione === 'apri-cartella' || a.azione === 'apri-backup') {
      const d = a.azione === 'apri-cartella' ? dir : basi.find((b) => fs.existsSync(b))
      if (!d || !fs.existsSync(d)) return { error: 'la cartella non c\'è' }
      const err = await shell.openPath(d); return err ? { error: err } : { ok: true }
    }
    return { error: 'azione sconosciuta' }
  } catch (err) { return { error: String((err && err.message) || err) } }
})

/** Legge un progetto e lo mette in cima ai recenti. Ritorna { path, content, firma } | { error, mancante? }.
 *  Una copia dello storico, aperta dal Finder, si guarda e basta: { content, versioneDi }. */
function leggiProgetto(p) {
  if (!eProgetto(p)) return { error: 'non è un file di Quadra' }
  if (!fs.existsSync(p)) { dimenticaRecente(p); return { error: 'il file non c\'è più', mancante: true } }
  const content = fs.readFileSync(p, 'utf8')
  const copia = storico.diChi(basiLettura(), p)
  if (copia) return { path: p, content, versioneDi: copia.percorso || p }
  ricordaRecente(p)
  return { path: p, content, firma: cartelleDocumenti.firma(content) }
}
comando('ehub:recenti', async () => {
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
let lavoriNoti = () => [] // quelli dell'elenco, dove c'è: stanno anche più in fondo nelle cartelle
// I lavori dello studio, per cercarci voci e analisi già fatte: si leggono, e non passano fra i recenti.
const dirsLavori = () => {
  const cfg = readConfig(), rec = Array.isArray(cfg.recenti) ? cfg.recenti : []
  return { file: rec, cartelle: [cartellaLavori(), cfg.projectDir, ...rec.map((p) => path.dirname(p))].filter(Boolean), escluse: basiLettura().filter(Boolean) }
}
comando('ehub:lavori-studio', async (_e, { azione, percorso }) => {
  try {
    const dove = dirsLavori(); dove.file = [...new Set([...dove.file, ...lavoriNoti()])]
    if (azione === 'elenco') return await lavoriStudio.elenco(dove)
    if (azione === 'leggi') return await lavoriStudio.leggi(dove, percorso)
    return { error: 'azione sconosciuta' }
  } catch (err) { return { error: String((err && err.message) || err) } }
})
// «Apri»: la finestra del sistema, nella cartella dei progetti.
comando('ehub:apri-progetto', async () => {
  try {
    const win = BrowserWindow.getFocusedWindow()
    const res = await dialog.showOpenDialog(win, {
      title: 'Apri un lavoro di Quadra',
      defaultPath: dirLavoriCheRisponde() || app.getPath('documents'),
      filters: [{ name: 'Lavoro di Quadra', extensions: ['quadra', 'ehub'] }],
      properties: ['openFile'],
    })
    if (res.canceled || !res.filePaths || !res.filePaths.length) return { canceled: true }
    return leggiProgetto(res.filePaths[0])
  } catch (err) { return { error: String((err && err.message) || err) } }
})
// Un lavoro recente, dal suo percorso (solo file .quadra/.ehub).
comando('ehub:leggi-progetto', async (_e, { path: p }) => {
  try { return leggiProgetto(p) } catch (err) { return { error: String((err && err.message) || err) } }
})

/* IL DOPPIO CLIC SU UN FILE .quadra (Finder, Esplora risorse). Su Mac il file
   arriva con l'evento «open-file», anche PRIMA che il programma sia pronto
   (è il file che l'ha avviato); su Windows e Linux arriva tra gli argomenti,
   all'avvio o, se Quadra è già aperto, alla seconda istanza. Il file resta in
   attesa finché una finestra non è pronta a riceverlo: la finestra lo chiede
   all'avvio (ehub:file-da-aprire) e, dopo, lo riceve con ehub:apri-file. */
const fileInAttesa = []
const finestrePronte = new Set() // webContents id delle finestre che hanno già chiesto
const fileDagliArgomenti = (argv) => argv.slice(1).filter((a) => eProgetto(a) && !a.startsWith('-') && fs.existsSync(a)).map((a) => path.resolve(a))
function consegnaFile(p) {
  if (!eProgetto(p)) return
  const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0]
  if (win && !win.webContents.isDestroyed() && finestrePronte.has(win.webContents.id)) {
    if (win.isMinimized()) win.restore()
    win.focus()
    win.webContents.send('ehub:apri-file', { percorso: p })
    return
  }
  fileInAttesa.push(p)
  // Quadra aperto senza finestre (può succedere un attimo su Mac): se ne apre una
  if (app.isReady() && !win) createWindow()
}
app.on('open-file', (e, p) => { e.preventDefault(); consegnaFile(p) })
fileInAttesa.push(...fileDagliArgomenti(process.argv))
comando('ehub:file-da-aprire', async (e) => {
  finestrePronte.add(e.sender.id)
  e.sender.once('destroyed', () => finestrePronte.delete(e.sender.id))
  return fileInAttesa.shift() || null
})

/* IL LAVORO IN PIÙ PERSONE (blocco.js): chi apre un lavoro lo prende in modifica;
   gli altri lo aprono in sola lettura e lo vedono aggiornarsi quando chi lo
   modifica salva. Ogni avvio di Quadra è una SESSIONE: il blocco è della
   sessione, non della persona (la stessa persona su due computer è due sessioni). */
const SESSIONE = crypto.randomUUID()
const tenuti = new Set() // i lavori presi in modifica da questa sessione: si lasciano all'uscita
const osservati = new Map() // percorso → funzione dell'osservatore
const io = (chi) => ({ sessione: SESSIONE, chi: String(chi || '').trim() || os.userInfo().username, computer: os.hostname().replace(/\.local$/i, '') })
let chiUltimo = ''
comando('ehub:blocco', async (e, { azione, percorso, chi, forza, firma } = {}) => {
  try {
    if (azione === 'smetti') { for (const [p, f] of osservati) fs.unwatchFile(p, f); osservati.clear(); return { ok: true } }
    if (!eProgetto(percorso) || !path.isAbsolute(percorso)) return { error: 'percorso non valido' }
    if (chi) chiUltimo = chi
    const me = io(chi || chiUltimo)
    if (azione === 'prendi') {
      const r = blocco.prendi(percorso, me, { forza: !!forza })
      if (r.ok) tenuti.add(percorso)
      return r
    }
    if (azione === 'rinnova') {
      // il blocco non c'è più (questo computer era in stop, un collega lo ha preso e lasciato): si
      // riprende solo se il file è ancora quello che avevamo letto
      if (!blocco.leggi(percorso) && cartelleDocumenti.cambiato(percorso, firma)) { tenuti.delete(percorso); return { cambiato: true } }
      const r = blocco.rinnova(percorso, me)
      if (!r.ok) tenuti.delete(percorso)
      return r
    }
    if (azione === 'lascia') { blocco.lascia(percorso, me); tenuti.delete(percorso); return { ok: true } }
    if (azione === 'stato') {
      const b = blocco.leggi(percorso)
      // stessoComputer: il blocco rimasto da una sessione di Quadra chiusa male su QUESTO computer (crash)
      return { blocco: b && blocco.vivo(b) ? b : null, mio: !!b && b.sessione === SESSIONE, stessoComputer: !!b && b.computer === me.computer }
    }
    // il file cambia (chi lo modifica ha salvato): lo si dice alla finestra. Sul NAS fs.watch
    // non è affidabile: si guarda la data del file ogni due secondi.
    if (azione === 'osserva') {
      for (const [p, f] of osservati) { if (p !== percorso) { fs.unwatchFile(p, f); osservati.delete(p) } }
      if (!osservati.has(percorso)) {
        const wc = e.sender
        const f = (cur, prev) => { if (cur.mtimeMs !== prev.mtimeMs && !wc.isDestroyed()) wc.send('ehub:progetto-cambiato', { percorso }) }
        fs.watchFile(percorso, { interval: 2000 }, f)
        osservati.set(percorso, f)
      }
      return { ok: true }
    }
    return { error: 'azione sconosciuta' }
  } catch (err) { return { error: String((err && err.message) || err) } }
})
/** Prima di scrivere un lavoro: se un altro lo ha in modifica, no. */
function bloccatoDaAltri(p) {
  if (blocco.puoScrivere(p, io(chiUltimo))) return null
  const b = blocco.leggi(p)
  return `Il lavoro è in modifica da ${b.chi || 'un altro'}${b.computer ? ` (${b.computer})` : ''}: in sola lettura non si sovrascrive. Usa «Salva con nome» per farne una copia.`
}
app.on('will-quit', () => {
  for (const p of tenuti) { try { blocco.lascia(p, io(chiUltimo)) } catch { /* cartella non raggiungibile */ } }
  for (const [p, f] of osservati) fs.unwatchFile(p, f)
})

/* LA COPIA DI RECUPERO: il lavoro non ancora salvato, scritto ogni minuto
   dall'hub nella cartella dati di Quadra. Il «Salva» la cancella; al riavvio,
   se c'è, l'hub chiede se ripristinarla. Una per finestra (recupero.js): ogni
   finestra ha il suo posto e scrive, legge e cancella solo la sua copia. */
const postiFinestre = new Map() // webContents id → posto della finestra
comando('ehub:recupero', async (e, { azione, content }) => {
  const fileRecupero = () => recupero.fileCopia(app.getPath('userData'), postiFinestre.get(e.sender.id) || 1)
  try {
    if (azione === 'scrivi') { scriviSicuro(fileRecupero(), String(content)); return { ok: true } }
    if (azione === 'leggi') return fs.existsSync(fileRecupero()) ? { content: fs.readFileSync(fileRecupero(), 'utf8') } : {}
    if (azione === 'cancella') { if (fs.existsSync(fileRecupero())) fs.unlinkSync(fileRecupero()); return { ok: true } }
    return { error: 'azione sconosciuta' }
  } catch (err) { return { error: String((err && err.message) || err) } }
})

/* L'ASSISTENTE IA (ia.js, scripts/mcp/LEGGIMI.md). Facoltativo: finché l'utente non
   collega un assistente dal pannello dell'hub, qui non si scrive niente. Il server
   MCP è mcp/quadra-mcp.cjs (fuori dall'asar) e gira con questo stesso eseguibile
   come Node; il pannello mette la voce nella configurazione dell'assistente. Con
   l'assistente collegato ogni finestra scrive la fotografia del suo lavoro, e le
   proposte che il server lascia in ia/proposte arrivano alle finestre. */
function voceIa() {
  const base = app.isPackaged ? path.join(process.resourcesPath, 'app.asar.unpacked') : __dirname
  return ia.voceServer({
    eseguibile: process.execPath,
    script: path.join(base, 'mcp', 'quadra-mcp.cjs'),
    dati: app.getPath('userData'),
    prezzari: path.join(__dirname, 'prezzari'),
  })
}
const iaAttivo = () => !!(readConfig().ia && readConfig().ia.attivo)
function impostaIa(attivo) {
  const cfg = readConfig()
  writeConfig({ ...cfg, ia: { ...(cfg.ia || {}), attivo: !!attivo } })
  recentiPerIa()
  if (attivo) { osservaProposte(); try { ia.scriviApp(app.getPath('userData'), app.getVersion()) } catch (e) { /* si riprova al prossimo avvio */ } }
  else {
    for (const posto of postiFinestre.values()) ia.togliAperto(app.getPath('userData'), posto)
    try { ia.svuotaPrezzari(app.getPath('userData')) } catch (e) { /* si riprova al prossimo scollegamento */ }
  }
}
let osservatoreProposte = null, attesaProposte = null
function osservaProposte() {
  if (osservatoreProposte) return
  const dir = ia.cartellaProposte(app.getPath('userData'))
  try {
    fs.mkdirSync(dir, { recursive: true })
    osservatoreProposte = fs.watch(dir, () => {
      clearTimeout(attesaProposte)
      attesaProposte = setTimeout(() => {
        for (const w of BrowserWindow.getAllWindows()) { try { w.webContents.send('ehub:ia-proposte') } catch (e) { /* finestra in chiusura */ } }
      }, 300)
    })
  } catch (e) { osservatoreProposte = null }
}
/** I prezzari che l'assistente vede: quelli del programma e le copie di quelli importati. */
function prezzariPerIa() {
  let programma = 0
  try { programma = new Set(fs.readdirSync(path.join(__dirname, 'prezzari', '_bundle')).filter((n) => n.endsWith('.js') && n !== 'manifest.js')).size } catch { /* non ce ne sono */ }
  return { programma, importati: ia.prezzariCopiati(app.getPath('userData')).length }
}
function statoIa() {
  const voce = voceIa()
  return {
    attivo: iaAttivo(),
    manuale: !!(readConfig().ia || {}).manuale,
    disponibile: fs.existsSync(voce.args[0]),
    clienti: ia.statoClienti(undefined, voce),
    configurazione: ia.configurazioneDaCopiare(voce),
    versione: app.getVersion(),
    server: ia.serverAttivi(app.getPath('userData')),
    prezzari: prezzariPerIa(),
  }
}
comando('ehub:ia', async (e, a = {}) => {
  const dati = app.getPath('userData')
  const posto = postiFinestre.get(e.sender.id) || 1
  try {
    switch (a.azione) {
      case 'stato': recentiPerIa(); if (iaAttivo()) ia.scriviApp(dati, app.getVersion()); return statoIa()
      case 'collega': {
        const voce = voceIa()
        if (!fs.existsSync(voce.args[0])) return { error: 'Il server per gli assistenti non è in questa copia di Quadra (manca mcp/quadra-mcp.cjs: npm run build:mcp)' }
        const esito = ia.collega(String(a.cliente), voce)
        impostaIa(true)
        return { ...statoIa(), esito }
      }
      case 'scollega': {
        const esito = ia.scollega(String(a.cliente))
        const ancora = ia.statoClienti(undefined, voceIa()).some((c) => c.collegato)
        if (!ancora && !(readConfig().ia || {}).manuale) impostaIa(false)
        return { ...statoIa(), esito }
      }
      // un assistente collegato a mano (configurazione copiata): si accende o si spegne lo scambio
      case 'manuale': {
        const cfg = readConfig()
        writeConfig({ ...cfg, ia: { ...(cfg.ia || {}), manuale: !!a.si } })
        impostaIa(!!a.si || ia.statoClienti(undefined, voceIa()).some((c) => c.collegato))
        return statoIa()
      }
      case 'aperto':
        if (!iaAttivo()) return { ok: false }
        ia.scriviAperto(dati, posto, { percorso: a.percorso || null, nome: a.nome || '', lavoro: a.lavoro, documenti: a.documenti || null, guidati: a.guidati || null, profilo: a.profilo || null, daSalvare: a.daSalvare })
        ia.scriviScelteStudio(dati, a.studio)
        ia.scriviApp(dati, app.getVersion())
        { const cm = readConfig().modelliDir; ia.scriviCartellaModelli(dati, cm && fs.existsSync(cm) ? cm : path.join(app.getPath('documents'), 'Modelli di Quadra')) }
        return { ok: true }
      case 'chiudi': ia.togliAperto(dati, posto); return { ok: true }
      case 'in-attesa': return { posto, proposte: iaAttivo() ? ia.proposteInAttesa(dati) : [] }
      // i prezzari importati dall'utente, che il server da solo non vede (l'hub li tiene uguali all'archivio)
      case 'prezzari': return { copiati: iaAttivo() ? ia.prezzariCopiati(dati).map(({ id, firma }) => ({ id, firma })) : null }
      case 'prezzario':
        if (!iaAttivo()) return { ok: false }
        ia.scriviPrezzario(dati, { id: a.id, firma: a.firma, pacchetto: a.pacchetto }); return { ok: true }
      case 'togli-prezzario': ia.togliPrezzario(dati, String(a.id)); return { ok: true }
      case 'prese': ia.togliProposte(dati, String(a.id)); return { ok: true }
      default: return { error: 'azione sconosciuta' }
    }
  } catch (err) { return { error: String((err && err.message) || err) } }
})

// «Salva con nome»: finestra di salvataggio nativa (nome + cartella, pulsante «Salva»).
// È anche il primo «Salva» di un lavoro nuovo. Si parte dalla cartella del file, se ne ha già uno, o da
// quella dei lavori. Ritorna { path } | { canceled } | { error }.
comando('ehub:save-project-as', async (_e, { filename, content, da }) => {
  try {
    const win = BrowserWindow.getFocusedWindow()
    const base = (typeof da === 'string' && path.isAbsolute(da) && fs.existsSync(path.dirname(da)) && path.dirname(da)) || dirLavoriCheRisponde() || app.getPath('documents')
    const res = await dialog.showSaveDialog(win, {
      title: 'Salva il lavoro',
      buttonLabel: 'Salva',
      defaultPath: path.join(base, path.basename(String(filename || 'progetto.quadra'))),
      filters: [{ name: 'Lavoro di Quadra', extensions: ['quadra'] }],
      properties: ['createDirectory', 'showOverwriteConfirmation'],
    })
    if (res.canceled || !res.filePath) return { canceled: true }
    const full = res.filePath.toLowerCase().endsWith('.quadra') ? res.filePath : res.filePath + '.quadra'
    if (storico.dentroStorico(basiLettura(), full)) return { error: 'è la cartella dello storico dei salvataggi: scegline un\'altra' }
    const occupato = bloccatoDaAltri(full); if (occupato) return { error: occupato }
    // la cartella dei documenti resta al lavoro che ce l'ha: una copia comincia con la sua
    const st = scriviConStorico(full, full === da ? cartelleDocumenti.conserva(full, content) : content)
    ricordaDirLavori(path.dirname(full))
    ricordaRecente(full)
    return { path: full, firma: cartelleDocumenti.firma(content), storico: st }
  } catch (err) {
    return { error: String((err && err.message) || err) }
  }
})

// L'ARCHIVIO DEL LAVORO in un file solo (archivio-lavoro.js): il .quadra com'è sul disco e i suoi documenti.
comando('ehub:archivio', async (_e, { path: p }) => {
  try {
    if (typeof p !== 'string' || !/\.quadra$/i.test(p) || !path.isAbsolute(p)) return { error: 'percorso non valido' }
    const oggi = new Date(), data = `${oggi.getFullYear()}-${String(oggi.getMonth() + 1).padStart(2, '0')}-${String(oggi.getDate()).padStart(2, '0')}`
    const res = await dialog.showSaveDialog(BrowserWindow.getFocusedWindow(), {
      title: 'Archivio del lavoro', buttonLabel: 'Crea l\'archivio', defaultPath: path.join(path.dirname(p), `${path.basename(p).replace(/\.quadra$/i, '')} - archivio ${data}.zip`),
      filters: [{ name: 'Archivio', extensions: ['zip'] }], properties: ['createDirectory'],
    })
    if (res.canceled || !res.filePath) return { canceled: true }
    return archivioLavoro.crea(readConfig(), p, res.filePath)
  } catch (err) { return { error: String((err && err.message) || err) } }
})

// Riscrive un progetto già salvato nello stesso file (dopo «Salva con nome»). `firma`: com'era il file
// quando lo si è letto o salvato; se adesso è un altro non si tocca → { error, cambiato: true }.
comando('ehub:save-project-to', async (_e, { path: p, content, firma }) => {
  try {
    if (!p || typeof p !== 'string' || !p.toLowerCase().endsWith('.quadra')) return { error: 'percorso non valido' }
    if (!fs.existsSync(path.dirname(p))) return { error: 'cartella non trovata' }
    if (storico.dentroStorico(basiLettura(), p)) return { error: 'è una copia dello storico: non si riscrive' }
    const occupato = bloccatoDaAltri(p); if (occupato) return { error: occupato, occupato: true }
    if (cartelleDocumenti.cambiato(p, firma)) return { error: 'il file è stato cambiato da un altro', cambiato: true }
    const st = scriviConStorico(p, cartelleDocumenti.conserva(p, content))
    ricordaRecente(p)
    return { path: p, firma: cartelleDocumenti.firma(content), storico: st }
  } catch (err) {
    return { error: String((err && err.message) || err) }
  }
})

// Cambia la cartella di salvataggio progetti.
/* La STAMPA di un PDF passa dal visore del sistema (Anteprima su Mac): ha
   tutte le opzioni della stampante e non dipende dal visore PDF di Chromium,
   che nell'app lasciava il riquadro bianco. Il file va in una cartella
   temporanea di Quadra, col nome del documento. */
comando('ehub:apri-pdf', async (_e, { data, filename }) => {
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
   (shared/bim/archicad.ts); quale Archicad, se ne sono aperti più d'uno, lo tiene comandi-bim.ts. */
const ARCHICAD_COMANDI = new Set([
  'API.IsAlive', 'API.GetProductInfo', 'API.GetAllElements', 'API.GetTypesOfElements', 'API.GetSelectedElements',
  'API.GetAllPropertyNames', 'API.GetPropertyIds', 'API.GetPropertyValuesOfElements',
  // la sola scrittura: le proprietà di Quadra (Assegnazioni, Voci EP, Stato computo), da comandi-bim.ts
  'API.SetPropertyValuesOfElements',
  'API.GetComponentsOfElements', 'API.GetPropertyValuesOfElementComponents',
  'API.GetAllClassificationSystems', 'API.GetAllClassificationsInSystem', 'API.GetClassificationsOfElements',
])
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
/** Le porte su cui adesso risponde un Archicad (se ne possono aprire più d'uno). */
async function archicadVive() {
  const porte = Array.from({ length: 22 }, (_, i) => 19723 + i)
  const vive = await Promise.all(porte.map(async (p) => {
    try { const j = await archicadPost(p, 'API.IsAlive', undefined, 800); return j && j.succeeded && j.result && j.result.isAlive ? p : null } catch { return null }
  }))
  return vive.filter((p) => p !== null)
}
/* GLI ARCHICAD APERTI, con quel che serve a riconoscerli: Archicad non dice il nome del
   file, quindi il nome nelle informazioni di progetto, quanti elementi, quanti selezionati
   adesso, e quanti di quelli del modello già letto (`guid`) ci sono. */
async function archicadAperti(guid) {
  const cercati = Array.isArray(guid) ? guid.map((g) => String(g).toUpperCase()) : []
  return Promise.all((await archicadVive()).map(async (porta) => {
    const chiedi = async (c, p) => { try { const j = await archicadPost(porta, c, p, 8000); return j && j.succeeded ? j.result : null } catch { return null } }
    const [info, tutti, scelti, albero] = [await chiedi('API.GetProductInfo'), await chiedi('API.GetAllElements'), await chiedi('API.GetSelectedElements'),
      await chiedi('API.GetNavigatorItemTree', { navigatorTreeId: { type: 'ProjectMap' } })]
    const suoi = tutti && new Set((tutti.elements || []).map((e) => String(e.elementId.guid).toUpperCase()))
    const radice = albero && albero.navigatorTree && albero.navigatorTree.rootItem
    const primo = radice && radice.children && radice.children[0] && radice.children[0].navigatorItem
    return { porta, versione: (info && info.version) || null, nome: (primo && primo.name) || '', elementi: suoi ? suoi.size : null,
      selezionati: scelti ? (scelti.elements || scelti.selectedElements || []).length : null, comuni: suoi ? cercati.filter((g) => suoi.has(g)).length : null }
  }))
}
/* Con `porta` si parla con quell'Archicad e con nessun altro: se non risponde più lo si dice
   (`persa`), senza passare a un altro progetto. Senza `porta` si usa l'unico aperto; se sono
   più d'uno la scelta è di chi lavora (`scegli`). */
comando('ehub:archicad', async (_e, { comando, parametri, porta }) => {
  if (comando === 'aperti') { try { return { result: await archicadAperti(parametri && parametri.guid) } } catch (e) { return { error: String(e && e.message || e) } } }
  const command = String(comando || '').startsWith('API.') ? String(comando) : 'API.' + comando
  if (!ARCHICAD_COMANDI.has(command)) return { error: 'Comando non ammesso: ' + command }
  try {
    let p = Number.isInteger(porta) && porta >= 19723 && porta <= 19744 ? porta : null
    if (p === null) {
      const vive = await archicadVive()
      if (!vive.length) return { error: 'Archicad non risponde: aprilo con il progetto, poi riprova.', assente: true }
      if (vive.length > 1) return { error: 'Sono aperti più Archicad: scegli quale con «⟳ Archicad».', scegli: true }
      p = vive[0]
    }
    let j
    try { j = await archicadPost(p, command, parametri, 120000) } catch { return { error: 'L\'Archicad collegato non risponde più: riaprilo e rileggi con «⟳ Archicad».', persa: true } }
    if (j && j.succeeded) return { result: j.result, porta: p }
    const code = j && j.error && j.error.code
    if (code === 4001) return { error: 'Archicad ha una finestra di dialogo aperta: chiudila e riprova.' }
    return { error: `${command}: ${(j && j.error && j.error.message) || 'errore'} (${code ?? '?'})` }
  } catch (e) { return { error: String(e && e.message || e) } }
})

/* LA CARTELLA DEI MODELLI DELLO STUDIO: carta intestata, lettere, schemi con i
   segnaposti {{campo}}, che Documenti compila con i dati del lavoro. Sta fuori
   dai lavori (Documenti/Modelli di Quadra, o quella scelta) ed è la stessa per
   tutti. La prima volta ci si copiano i modelli di partenza di `modelli/`.
   Si legge solo dentro la cartella: niente percorsi, solo nomi di file. */
/* i modelli di partenza arrivati dopo il registro dei modelli dati (config.modelliPartenza) */
const MODELLI_DOPO_IL_REGISTRO = ['Carta intestata.docx',
  "Testo tipo - Premessa, l'incarico.html", 'Testo tipo - Stato di fatto, sopralluoghi e rilievi.html', 'Testo tipo - Aspetti normativi, conformità e pareri.html',
  'Testo tipo - Criteri ambientali minimi.html', 'Testo tipo - Sicurezza, prime indicazioni.html', 'Testo tipo - Tempi e fasi dei lavori.html',
  'PSC - modello guidato.docx', "Fascicolo dell'opera - modello guidato.docx", 'Lettera al committente.docx', 'Relazione tecnica - schema.docx',
  'Capitolato speciale - modello guidato.docx', 'Schema di contratto - modello guidato.docx', 'Piano di manutenzione - modello guidato.docx',
  'Relazione CAM - modello guidato.docx', 'Relazione di sostenibilità - modello guidato.docx',
  'Capitolato speciale - biblioteca lavori edili e stradali.docx', 'Disciplinare descrittivo e prestazionale - modello guidato.docx',
  'Relazione barriere architettoniche - modello guidato.docx', 'Relazione a strutture ultimate - modello guidato.docx']
/* i modelli di partenza rifatti in una versione: quello che lo studio ha già si sposta in
   «Versioni precedenti» (con la versione nel nome: le sue modifiche restano lì) e arriva il nuovo,
   una volta sola (config.modelliRifatti). La chiave è la versione che lo ha rifatto. */
const MODELLI_RIFATTI = {
  'Capitolato speciale - modello guidato.docx': '2.16',
  'Relazione CAM - modello guidato.docx': '2.16',
  'Relazione di sostenibilità - modello guidato.docx': '2.16',
  // liberi (CC BY): PSC e fascicolo riscritti, contratto sulla biblioteca, manutenzione con le parti nuove
  // 2.31: PSC col terreno e il profilo (All. XV p. 2.1.4), fascicolo con i punti critici dell'All. XVI
  // 2.36: le lavorazioni proposte con parole più precise (il manto stradale non è una copertura)
  'PSC - modello guidato.docx': '2.36',
  "Fascicolo dell'opera - modello guidato.docx": '2.31',
  // 2.36: i rimandi al capitolato con la preposizione articolata («disciplinati dagli articoli»)
  'Schema di contratto - modello guidato.docx': '2.36',
  'Piano di manutenzione - modello guidato.docx': '2.21',
}
/* i modelli di partenza ritirati: quello che lo studio ha si sposta in «Versioni precedenti»,
   una volta sola (config.modelliRitirati); se lo rimette nella cartella, resta. */
const MODELLI_RITIRATI = {
  // lo sostituisce la biblioteca del capitolato
  'Capitolato speciale - modello guidato.docx': '2.21',
}
/** Sposta un modello dello studio in «Versioni precedenti», col nome della versione. */
function mettiDaParte(dir, n, versione) {
  const da = path.join(dir, 'Versioni precedenti')
  fs.mkdirSync(da, { recursive: true })
  let dove = path.join(da, n.replace(/(\.\w+)$/, ` (prima della ${versione})$1`))
  for (let k = 2; fs.existsSync(dove); k++) dove = path.join(da, n.replace(/(\.\w+)$/, ` (prima della ${versione}, ${k})$1`))
  fs.renameSync(path.join(dir, n), dove)
}
const MODELLI_ESTENSIONI = /\.(html?|docx|odt|doc|rtf|txt|md)$/i
function cartellaModelli() {
  const cfg = readConfig()
  const dir = cfg.modelliDir && fs.existsSync(cfg.modelliDir) ? cfg.modelliDir : path.join(app.getPath('documents'), 'Modelli di Quadra')
  const nuova = !fs.existsSync(dir)
  if (nuova) fs.mkdirSync(dir, { recursive: true })
  // i modelli di partenza: tutti la prima volta; dopo, solo quelli nuovi di una
  // versione nuova, una volta sola (uno che lo studio ha tolto non torna)
  const partenza = path.join(__dirname, 'modelli')
  if (fs.existsSync(partenza)) {
    const dati = readConfig()
    const giaDati = new Set(Array.isArray(dati.modelliPartenza) ? dati.modelliPartenza : [])
    const tutti = fs.readdirSync(partenza).filter((n) => MODELLI_ESTENSIONI.test(n))
    let cambiato = false
    for (const n of tutti) {
      if (!nuova && giaDati.has(n)) continue
      // una cartella che c'era prima di questo registro: i modelli di allora li ha già avuti
      const vecchio = !nuova && !Array.isArray(dati.modelliPartenza) && !MODELLI_DOPO_IL_REGISTRO.includes(n)
      if (!vecchio && !fs.existsSync(path.join(dir, n))) fs.copyFileSync(path.join(partenza, n), path.join(dir, n))
      if (!giaDati.has(n)) { giaDati.add(n); cambiato = true }
    }
    // i modelli rifatti: il vecchio da parte, il nuovo al suo posto
    const rifatti = { ...(dati.modelliRifatti || {}) }
    for (const [n, versione] of Object.entries(MODELLI_RIFATTI)) {
      if (rifatti[n] === versione || !tutti.includes(n)) continue
      const qui = path.join(dir, n)
      if (!nuova && fs.existsSync(qui)) {
        mettiDaParte(dir, n, versione)
        fs.copyFileSync(path.join(partenza, n), qui)
      }
      rifatti[n] = versione; cambiato = true
    }
    // i modelli ritirati: da parte, una volta sola
    const ritirati = { ...(dati.modelliRitirati || {}) }
    for (const [n, versione] of Object.entries(MODELLI_RITIRATI)) {
      if (ritirati[n] === versione) continue
      if (!nuova && fs.existsSync(path.join(dir, n))) mettiDaParte(dir, n, versione)
      ritirati[n] = versione; cambiato = true
    }
    if (cambiato) writeConfig({ ...readConfig(), modelliPartenza: [...giaDati], modelliRifatti: rifatti, modelliRitirati: ritirati })
  }
  return dir
}
const fileModello = (nome) => {
  const safe = path.basename(String(nome || ''))
  if (!safe || !MODELLI_ESTENSIONI.test(safe)) throw new Error('Non è un modello: ' + safe)
  return path.join(cartellaModelli(), safe)
}
comando('ehub:modelli', async (_e, { azione, nome, testo } = {}) => {
  try {
    if (azione === 'elenco') {
      const dir = cartellaModelli()
      const file = fs.readdirSync(dir, { withFileTypes: true })
        .filter((d) => d.isFile() && MODELLI_ESTENSIONI.test(d.name) && !d.name.startsWith('~$') && !d.name.startsWith('.'))
        .map((d) => { const st = fs.statSync(path.join(dir, d.name)); return { nome: d.name, dimensione: st.size, modificato: st.mtimeMs } })
        .sort((a, b) => a.nome.localeCompare(b.nome, 'it'))
      return { percorso: dir, file }
    }
    if (azione === 'leggi') {
      const f = fileModello(nome)
      return /\.html?$/i.test(f) ? { testo: fs.readFileSync(f, 'utf8') } : { base64: fs.readFileSync(f).toString('base64') }
    }
    if (azione === 'apri') { const err = await shell.openPath(fileModello(nome)); return err ? { error: err } : { ok: true } }
    // la carta intestata di un tecnico: una copia di quella dello studio, da ritoccare in Word; mai sopra un file che c'è
    if (azione === 'nuova-carta') {
      const f = fileModello(nome)
      if (!/^Carta intestata - .+\.docx$/.test(path.basename(f))) throw new Error('Non è una carta intestata: ' + path.basename(f))
      if (fs.existsSync(f)) throw new Error('C\'è già: ' + path.basename(f))
      const sua = path.join(cartellaModelli(), 'Carta intestata.docx')
      fs.copyFileSync(fs.existsSync(sua) ? sua : path.join(__dirname, 'modelli', 'Carta intestata.docx'), f, fs.constants.COPYFILE_EXCL)
      const err = await shell.openPath(f)
      return err ? { error: err } : { ok: true }
    }
    // un testo tipo nuovo, scritto dall'editor di Documenti: solo «Testo tipo - ….html», mai sopra un file che c'è
    if (azione === 'scrivi-testo-tipo') {
      const f = fileModello(nome)
      if (!/^Testo tipo - .+\.html$/.test(path.basename(f))) throw new Error('Non è un testo tipo: ' + path.basename(f))
      if (fs.existsSync(f)) throw new Error('C\'è già un testo tipo con questo nome')
      fs.writeFileSync(f, String(testo || ''), 'utf8')
      return { ok: true }
    }
    if (azione === 'apri-cartella') { const err = await shell.openPath(cartellaModelli()); return err ? { error: err } : { ok: true } }
    if (azione === 'scegli-cartella') {
      const res = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow(), { title: 'La cartella dei modelli dello studio', defaultPath: cartellaModelli(), properties: ['openDirectory', 'createDirectory'] })
      if (res.canceled || !res.filePaths || !res.filePaths.length) return { canceled: true }
      writeConfig({ ...readConfig(), modelliDir: res.filePaths[0] })
      return { percorso: res.filePaths[0] }
    }
    return { error: 'azione sconosciuta' }
  } catch (err) { return { error: String((err && err.message) || err) } }
})

/* I DOCUMENTI DI UN LAVORO: allegati, Word in lavorazione, esportazioni ed emissioni divise per
   fase (shared/documenti/emissioni.ts) stanno in una cartella sola, «Lavoro - Documenti» accanto
   al file o quella scelta per il lavoro (cartelle-documenti.js). Si scrive solo lì dentro: la
   cartella interna arriva come percorso relativo e non può uscirne.
   Il PDF di un documento HTML si fa qui, con il motore di stampa di Chromium,
   in una finestra nascosta: lo stesso foglio dell'anteprima, senza finestre di dialogo. */
const cartellaDocumenti = (progetto, rel) => cartelleDocumenti.cartella(readConfig(), progetto, rel)
/** «Allegati», o la cartella di una fase lì dentro; e un allegato com'è scritto nel lavoro («PFTE/Tavola 1.pdf»). */
const cartellaAllegati = (a) => cartelleDocumenti.cartellaAllegati(readConfig(), a.progetto, a.fase)
const conFase = (a, nome) => (a.fase ? `${a.fase}/${nome}` : nome)
const allegatoDi = (progetto, valore) => cartelleDocumenti.allegato(readConfig(), progetto, valore)
const trovaDocumenti = (progetto, rel) => cartelleDocumenti.trova(readConfig(), progetto, rel)
/** La cartella scelta, in attesa della conferma. */
let _uscitaInAttesa = null
const nomeFileSicuro = (n) => {
  const s = path.basename(String(n || '')).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim()
  if (!s || s === '.' || s === '..') throw new Error('Nome di file non valido')
  return s
}
async function pdfDaHtml(html, o = {}) {
  const dir = path.join(app.getPath('temp'), 'Quadra-stampe')
  fs.mkdirSync(dir, { recursive: true })
  const f = path.join(dir, `doc-${Date.now()}-${Math.random().toString(36).slice(2)}.html`)
  // i caratteri della carta che il sistema ha ma Chromium non vede (Century Gothic…): incorporati
  let c = { html: String(html), stile: '' }
  try { c = caratteri.conCaratteri(html, o.intestazione, o.piede) } catch { /* senza: ripiega su Arial */ }
  const ff = c.stile
  fs.writeFileSync(f, c.html, 'utf8')
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } })
  try {
    await w.loadFile(f)
    const testa = typeof o.intestazione === 'string' && o.intestazione ? ff + o.intestazione : ''
    const piede = typeof o.piede === 'string' && o.piede ? ff + o.piede : ''
    const dati = await w.webContents.printToPDF({
      // come «Stampa» di Chrome: niente sfondi, salvo quelli che il documento chiede (print-color-adjust:exact)
      printBackground: false, preferCSSPageSize: true,
      ...(testa || piede ? { displayHeaderFooter: true, headerTemplate: testa || '<span></span>', footerTemplate: piede || '<span></span>' } : {}),
    })
    return dati
  } finally {
    w.destroy()
    try { fs.unlinkSync(f) } catch { /* già tolto */ }
  }
}
async function heicInJpeg(dati) {
  const dir = fs.mkdtempSync(path.join(app.getPath('temp'), 'Quadra-foto-'))
  try {
    const da = path.join(dir, 'foto.heic'), a = path.join(dir, 'foto.jpg')
    fs.writeFileSync(da, dati)
    if (process.platform === 'darwin') {
      await new Promise((ok, no) => { execFile('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', da, '--out', a], { timeout: 60000 }, (e) => (e ? no(e) : ok())) })
      return fs.readFileSync(a)
    }
    const img = await nativeImage.createThumbnailFromPath(da, { width: 2400, height: 2400 })
    if (img.isEmpty()) throw new Error('vuota')
    return img.toJPEG(92)
  } catch { throw new Error('questo computer non converte gli HEIC: esportala in JPEG e riprova') } finally { fs.rmSync(dir, { recursive: true, force: true }) }
}
const IN_LAVORAZIONE = 'In lavorazione'
/** Word → PDF con LibreOffice, se è installato (null altrimenti: il PDF lo si salva da Word). */
function pdfConLibreOffice(docx) {
  const candidati = ['/Applications/LibreOffice.app/Contents/MacOS/soffice', 'C:\\Program Files\\LibreOffice\\program\\soffice.exe', '/usr/bin/soffice', '/usr/local/bin/soffice']
  const soffice = candidati.find((c) => { try { return fs.existsSync(c) } catch { return false } })
  if (!soffice || !fs.existsSync(docx)) return Promise.resolve(null)
  const out = fs.mkdtempSync(path.join(app.getPath('temp'), 'Quadra-pdf-'))
  return new Promise((ok) => {
    execFile(soffice, ['--headless', '--convert-to', 'pdf', '--outdir', out, docx], { timeout: 120000 }, (err) => {
      const f = path.join(out, path.basename(docx).replace(/\.[^.]+$/, '') + '.pdf')
      let dati = null
      if (!err && fs.existsSync(f)) { try { dati = fs.readFileSync(f) } catch { dati = null } }
      try { fs.rmSync(out, { recursive: true, force: true }) } catch { /* temporanea */ }
      ok(dati)
    })
  })
}
/** Sceglie dei file per un lavoro, ripartendo dall'ultima cartella da cui se n'è scelto uno (la prima volta, da quella del lavoro). null: annullato. */
async function scegliFile(a, opzioni) {
  const cfg0 = readConfig()
  const ultime = cfg0.cartelleAllegati && typeof cfg0.cartelleAllegati === 'object' ? cfg0.cartelleAllegati : {}
  const chiave = String(a.progetto || '')
  const prima = [ultime[chiave], chiave && path.dirname(chiave), cfg0.ultimaCartellaAllegati].find((d) => typeof d === 'string' && d && fs.existsSync(d))
  const res = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow(), { title: String(a.titolo || 'Il file dell\'elaborato'), ...opzioni, ...(prima ? { defaultPath: prima } : {}) })
  if (res.canceled || !res.filePaths || !res.filePaths.length) return null
  const cfg = readConfig()
  const da = path.dirname(res.filePaths[0])
  cfg.cartelleAllegati = { ...(cfg.cartelleAllegati && typeof cfg.cartelleAllegati === 'object' ? cfg.cartelleAllegati : {}), ...(chiave ? { [chiave]: da } : {}) }
  cfg.ultimaCartellaAllegati = da
  writeConfig(cfg)
  return res.filePaths
}
/** I PDF scelti per una consegna: alla pagina va solo il nome; si copiano in «Allegati» quando conferma. */
const _pdfScelti = new Map()
comando('ehub:documenti', async (_e, a = {}) => {
  try {
    if (a.azione === 'pdf') return { dati: new Uint8Array(await pdfDaHtml(a.html, a)) }
    if (a.azione === 'scrivi') {
      const dir = cartellaDocumenti(a.progetto, a.cartella)
      fs.mkdirSync(dir, { recursive: true })
      // un Word aperto non si riscrive: al salvataggio Word lo rimetterebbe com'era
      if (a.seChiuso && inLavorazione.apertoInWord(dir, a.nome)) return { aperto: true }
      const p = path.join(dir, nomeFileSicuro(a.nome))
      const tmp = p + '.' + process.pid + '.tmp'
      fs.writeFileSync(tmp, Buffer.from(a.dati))
      fs.renameSync(tmp, p)
      return { percorso: p }
    }
    // un'emissione annullata: la sua cartella si sposta da parte, non si cancella
    if (a.azione === 'sposta-cartella') {
      const da = trovaDocumenti(a.progetto, a.cartella)
      if (!fs.existsSync(da)) return { ok: true }
      // nella stessa radice in cui sta: un'emissione uscita accanto al lavoro resta lì
      const radice = da.slice(0, da.length - path.normalize(String(a.cartella)).length)
      const verso = path.relative(cartelleDocumenti.accanto(a.progetto), path.resolve(cartelleDocumenti.accanto(a.progetto), String(a.verso)))
      if (!verso || verso.startsWith('..') || path.isAbsolute(verso)) throw new Error('Cartella non valida: ' + a.verso)
      let a2 = path.join(radice, verso)
      for (let k = 2; fs.existsSync(a2); k++) a2 = path.join(radice, `${verso} ${k}`)
      fs.mkdirSync(path.dirname(a2), { recursive: true })
      fs.renameSync(da, a2)
      return { percorso: a2 }
    }
    // LE CARTELLE DELLE FASI col numero davanti (shared/documenti/cartelle-fasi.ts)
    if (a.azione === 'numera-cartelle') {
      const occupato = bloccatoDaAltri(a.progetto); if (occupato) return { error: occupato }
      return { fatte: cartelleDocumenti.rinomina(a.cambi.map((x) => {
        const da = trovaDocumenti(a.progetto, x.dentro ? `${x.dentro}/${nomeFileSicuro(x.da)}` : nomeFileSicuro(x.da))
        return { da, a: path.join(path.dirname(da), nomeFileSicuro(x.a)) }
      })) }
    }
    // LA DATA CORRETTA di un'emissione fatta di PDF: i nomi nuovi, e la cartella com'era in «Annullate»
    if (a.azione === 'correggi-emissione') {
      const occupato = bloccatoDaAltri(a.progetto); if (occupato) return { error: occupato }
      const dir = trovaDocumenti(a.progetto, a.cartella)
      const radice = dir.slice(0, dir.length - path.normalize(String(a.cartella)).length), parte = path.resolve(radice, String(a.parte))
      if (!parte.startsWith(path.resolve(radice) + path.sep)) throw new Error('Cartella non valida: ' + a.parte)
      const file = a.file.map((f) => ({ da: nomeFileSicuro(f.da), a: nomeFileSicuro(f.a), ...(f.con ? { con: path.join(trovaDocumenti(a.progetto, f.con.cartella), nomeFileSicuro(f.con.nome)) } : {}) }))
      return { percorso: cartelleDocumenti.correggiEmissione(dir, parte, file, (a.via || []).map(nomeFileSicuro)) }
    }
    // i Word di una cartella dei documenti (le copie compilate dei modelli): nome, data, se Word li tiene aperti
    if (a.azione === 'elenca') {
      const dir = cartellaDocumenti(a.progetto, a.cartella)
      if (!fs.existsSync(dir)) return { file: [] }
      const file = fs.readdirSync(dir).filter((n) => /\.docx$/i.test(n) && !n.startsWith('~$') && !n.startsWith('.'))
        .map((n) => ({ nome: n, modificato: fs.statSync(path.join(dir, n)).mtimeMs, aperto: inLavorazione.apertoInWord(dir, n) }))
      return { file }
    }
    // LA DOCUMENTAZIONE FOTOGRAFICA: le foto in «Allegati/Foto» (le scrive e le legge Documenti con scrivi e leggi)
    if (a.azione === 'elenca-foto') {
      const dir = cartellaDocumenti(a.progetto, 'Allegati/Foto')
      return { file: fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => !n.startsWith('.')) : [] }
    }
    // gli HEIC dell'iPhone, che Chromium non apre: li converte il sistema (sips sul Mac, il codec di Windows)
    if (a.azione === 'heic-jpeg') return { dati: new Uint8Array(await heicInJpeg(Buffer.from(a.dati))) }
    // GLI ELABORATI FATTI ALTROVE: il file si sceglie e si copia in «Allegati» (la cartella del
    // lavoro resta completa anche se l'originale si sposta); da lì entra nelle emissioni
    if (a.azione === 'scegli-allegato') {
      const scelti = await scegliFile(a, { properties: ['openFile'], ...(Array.isArray(a.estensioni) ? { filters: [{ name: 'File sorgente', extensions: a.estensioni.map(String) }] } : {}) })
      if (!scelti) return { canceled: true }
      const origine = scelti[0]
      const ext = path.extname(origine)
      // un file con lo stesso nome già in Allegati: se è lo stesso file si riusa, se no si numera
      return { nome: conFase(a, ia.copiaSenzaSovrascrivere(origine, cartellaAllegati(a), nomeFileSicuro(a.nome || path.basename(origine, ext)) + ext)) }
    }
    // I PDF DI UNA CONSEGNA (anche tanti insieme): si scelgono, si guardano, e solo alla conferma si copiano in «Allegati»
    if (a.azione === 'scegli-pdf') {
      const scelti = await scegliFile(a, { properties: a.uno ? ['openFile'] : ['openFile', 'multiSelections'], filters: [{ name: 'PDF', extensions: ['pdf'] }] })
      if (!scelti) return { canceled: true }
      return { file: scelti.filter((p) => /\.pdf$/i.test(p)).map((p) => { const id = crypto.randomUUID(); _pdfScelti.set(id, p); return { id, nome: path.basename(p) } }) }
    }
    if (a.azione === 'prendi-scelto') {
      const p = _pdfScelti.get(String(a.id))
      if (!p) return { error: 'Il file non è più fra quelli scelti: sceglilo di nuovo' }
      const ext = path.extname(p)
      return { nome: conFase(a, ia.copiaSenzaSovrascrivere(p, cartellaAllegati(a), nomeFileSicuro(path.basename(p, ext)) + ext)) }
    }
    // quali di questi file non ci sono («cartella/nome»), e il motivo se non se ne trova nessuno
    if (a.azione === 'mancano') {
      return cartelleDocumenti.mancanti(readConfig(), a.progetto, (Array.isArray(a.file) ? a.file : []).slice(0, 5000))
    }
    // le date di alcuni file di «Allegati» (il PDF e il suo sorgente: chi è più vecchio); quelli che non ci sono mancano
    if (a.azione === 'date-allegati') {
      const date = {}
      for (const n of (Array.isArray(a.file) ? a.file : []).slice(0, 2000)) { try { date[n] = fs.statSync(allegatoDi(a.progetto, n)).mtimeMs } catch { /* non c'è */ } }
      return { date }
    }
    // DIVIDERE GLI ALLEGATI PER FASE: si copiano; i doppioni rimasti in «Allegati» si tolgono a lavoro salvato
    if (a.azione === 'dividi-allegati' || a.azione === 'togli-doppioni') {
      const occupato = bloccatoDaAltri(a.progetto); if (occupato) return { error: occupato }
      return a.azione === 'dividi-allegati' ? cartelleDocumenti.riordina(readConfig(), a.progetto, Array.isArray(a.file) ? a.file.slice(0, 5000) : [], ia.copiaSenzaSovrascrivere)
        : { file: cartelleDocumenti.doppioni(readConfig(), a.progetto, a.usati, true) }
    }
    if (a.azione === 'doppioni') return { file: cartelleDocumenti.doppioni(readConfig(), a.progetto, a.usati) }
    // il file di una proposta dell'assistente (ia.js): si guarda, si prende in «Allegati», si toglie
    if (a.azione === 'allegato-ia') return { dati: new Uint8Array(fs.readFileSync(ia.allegatoProposto(app.getPath('userData'), a.copia))) }
    if (a.azione === 'apri-allegato-ia') { const err = await shell.openPath(ia.allegatoProposto(app.getPath('userData'), a.copia)); return err ? { error: err } : { ok: true } }
    if (a.azione === 'prendi-allegato-ia') return { nome: conFase(a, ia.prendiAllegato(app.getPath('userData'), a.copia, cartellaAllegati(a))) }
    if (a.azione === 'togli-allegato-ia') {
      if (a.pacchetto) ia.togliAllegatiPacchetto(app.getPath('userData'), a.pacchetto); else ia.togliAllegato(app.getPath('userData'), a.copia)
      return { ok: true }
    }
    if (a.azione === 'apri-allegato') {
      const f = allegatoDi(a.progetto, a.file)
      if (!fs.existsSync(f)) return { error: 'Il file non c\'è più in «Allegati»: ' + path.basename(f) }
      const err = await shell.openPath(f)
      return err ? { error: err } : { ok: true }
    }
    if (a.azione === 'copia-allegato') {
      const da = a.da === IN_LAVORAZIONE ? IN_LAVORAZIONE : 'Allegati'
      const f = da === IN_LAVORAZIONE ? path.join(cartellaDocumenti(a.progetto, da), nomeFileSicuro(a.file)) : allegatoDi(a.progetto, a.file)
      if (!fs.existsSync(f)) throw new Error(`Il file dell'elaborato non c'è più in «${da}»: ` + path.basename(f))
      const dir = cartellaDocumenti(a.progetto, a.cartella)
      fs.mkdirSync(dir, { recursive: true })
      fs.copyFileSync(f, path.join(dir, nomeFileSicuro(a.nome)))
      return { ok: true }
    }
    // GLI ELABORATI IN LAVORAZIONE (in-lavorazione.js): chi ha in carico che cosa, e il suo Word.
    // Non toccano il .quadra: anche chi ha il lavoro in sola lettura prende e completa un elaborato.
    if (a.azione === 'carichi') return { elenco: inLavorazione.elenco(cartellaDocumenti(a.progetto, IN_LAVORAZIONE)), ...io(a.chi) }
    if (a.azione === 'prendi-carico') {
      return inLavorazione.prendi(cartellaDocumenti(a.progetto, IN_LAVORAZIONE), String(a.voce), io(a.chi), { file: a.file, dati: a.dati, base: a.base, titolo: a.titolo, campi: a.campi, forza: !!a.forza })
    }
    // i dati del lavoro nel Word: si legge il file, Documenti riscrive i controlli contenuto, si riscrive
    if (a.azione === 'leggi-in-lavorazione') {
      const dir = cartellaDocumenti(a.progetto, IN_LAVORAZIONE)
      const s = inLavorazione.leggiScheda(dir, String(a.voce))
      if (!s) return { error: 'L\'elaborato non è in carico a nessuno' }
      const f = path.join(dir, nomeFileSicuro(s.file))
      if (!fs.existsSync(f)) return { error: `Il file non c'è più in «${IN_LAVORAZIONE}»: ` + s.file }
      return { dati: new Uint8Array(fs.readFileSync(f)), aperto: inLavorazione.apertoInWord(dir, s.file) }
    }
    if (a.azione === 'aggiorna-word') return inLavorazione.aggiornaWord(cartellaDocumenti(a.progetto, IN_LAVORAZIONE), String(a.voce), io(a.chi), a.dati, a.campi, { forza: !!a.forza })
    if (a.azione === 'imposta-carico') return inLavorazione.imposta(cartellaDocumenti(a.progetto, IN_LAVORAZIONE), String(a.voce), io(a.chi), a.stato, { forza: !!a.forza })
    if (a.azione === 'lascia-carico') return inLavorazione.lascia(cartellaDocumenti(a.progetto, IN_LAVORAZIONE), String(a.voce), io(a.chi), { forza: !!a.forza })
    if (a.azione === 'apri-in-lavorazione') {
      const dir = cartellaDocumenti(a.progetto, IN_LAVORAZIONE)
      const f = a.file ? path.join(dir, nomeFileSicuro(a.file)) : dir
      if (a.file && !fs.existsSync(f)) return { error: `Il file non c'è più in «${IN_LAVORAZIONE}»: ` + path.basename(f) }
      if (!a.file) fs.mkdirSync(dir, { recursive: true })
      const err = await shell.openPath(f)
      return err ? { error: err } : { ok: true }
    }
    // il PDF di un elaborato completato in Word: quello salvato da Word accanto al file, o fatto con LibreOffice se c'è
    if (a.azione === 'pdf-in-lavorazione') {
      const dir = cartellaDocumenti(a.progetto, IN_LAVORAZIONE)
      const accanto = inLavorazione.pdfAccanto(dir, a.file)
      if (accanto) return { dati: new Uint8Array(fs.readFileSync(accanto)) }
      const fatto = await pdfConLibreOffice(path.join(dir, nomeFileSicuro(a.file)))
      if (fatto) return { dati: new Uint8Array(fatto) }
      return { error: `Manca il PDF di «${path.basename(String(a.file))}»: in Word, File › Salva con nome › PDF, nella stessa cartella e con lo stesso nome.` }
    }
    // I FILE DEL LAVORO: che cosa c'è nella cartella dei documenti (shared/documenti/file-lavoro.ts)
    if (a.azione === 'elenca-file') return archivioLavoro.elenca(readConfig(), a.progetto)
    // LE CARTELLE DELLE FASI di un lavoro nuovo: quelle che mancano, vuote
    if (a.azione === 'crea-cartelle') {
      const nuove = []
      for (const c of (Array.isArray(a.cartelle) ? a.cartelle : []).slice(0, 60)) {
        const d = cartellaDocumenti(a.progetto, String(c))
        if (!fs.existsSync(d)) { fs.mkdirSync(d, { recursive: true }); nuove.push(String(c)) }
      }
      return { nuove }
    }
    if (a.azione === 'esiste') return { esiste: fs.existsSync(trovaDocumenti(a.progetto, a.cartella)) }
    if (a.azione === 'leggi') return { dati: new Uint8Array(fs.readFileSync(path.join(trovaDocumenti(a.progetto, a.cartella), nomeFileSicuro(a.nome)))) }
    // LA CARTELLA DEI DOCUMENTI DI QUESTO LAVORO: si legge; si sceglie (o si rinomina, o torna accanto al lavoro),
    // si vede quanti file si spostano, e solo dopo la conferma si applica. Il percorso non arriva mai dalla pagina.
    if (a.azione === 'uscita') return cartelleDocumenti.uscita(readConfig(), a.progetto)
    if (a.azione === 'scegli-uscita' || a.azione === 'rinomina-uscita' || a.azione === 'uscita-accanto') {
      const cfg = readConfig()
      let dir = null
      if (a.azione === 'rinomina-uscita') dir = cartelleDocumenti.conNome(cfg, a.progetto, a.nome)
      if (a.azione === 'scegli-uscita') {
        const u = cartelleDocumenti.uscita(cfg, a.progetto), adesso = u.esterna ? '' : u.percorso
        const res = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow(), { title: 'La cartella dei documenti di questo lavoro', message: 'La cartella del lavoro, o una sua sottocartella: ci staranno Allegati, In lavorazione, Esportazioni ed emissioni', buttonLabel: 'Usa questa cartella', defaultPath: fs.existsSync(adesso) ? adesso : path.dirname(String(a.progetto)), properties: ['openDirectory', 'createDirectory'] })
        if (res.canceled || !res.filePaths || !res.filePaths.length) return { canceled: true }
        dir = res.filePaths[0]
      }
      const x = cartelleDocumenti.prepara(cfg, a.progetto, dir)
      _uscitaInAttesa = { progetto: a.progetto, dir }
      return { percorso: x.dir, file: x.mosse.length, ...(x.copia ? { copia: true, daDove: x.daDove, manca: !!x.manca } : {}) }
    }
    if (a.azione === 'applica-uscita') {
      const x = _uscitaInAttesa; _uscitaInAttesa = null
      if (!x || x.progetto !== a.progetto) throw new Error('Scegli di nuovo la cartella')
      const occupato = bloccatoDaAltri(x.progetto); if (occupato) return { error: occupato }
      writeConfig(cartelleDocumenti.applica(readConfig(), x.progetto, x.dir, scriviSicuro))
      return cartelleDocumenti.uscita(readConfig(), a.progetto)
    }
    if (a.azione === 'apri') {
      const dir = trovaDocumenti(a.progetto, a.cartella)
      fs.mkdirSync(dir, { recursive: true })
      const f = a.nome ? path.join(dir, nomeFileSicuro(a.nome)) : dir
      if (a.nome && !fs.existsSync(f)) return { error: 'Il file non c\'è più: ' + path.basename(f) }
      const err = await shell.openPath(f)
      return err ? { error: err } : { ok: true, percorso: dir }
    }
    return { error: 'azione sconosciuta' }
  } catch (err) { return { error: String((err && err.message) || err) } }
})

comando('ehub:choose-project-dir', async () => {
  const dir = await pickProjectDir()
  if (!dir) return { canceled: true }
  ricordaDirLavori(dir)
  return { path: dir }
})

/**
 * Lo zoom del menu Vista: se in un riquadro c'è un'anteprima di stampa aperta,
 * ingrandisce il documento (shared/ui/anteprima-pdf.ts, __quadraZoomAnteprima);
 * altrimenti tutta la finestra.
 */
async function zoomVista(w, verso) {
  const wc = w && w.webContents
  if (!wc) return
  const js = `(()=>{try{return !!(window.__quadraZoomAnteprima&&window.__quadraZoomAnteprima(${JSON.stringify(verso)}))}catch(_){return false}})()`
  for (const f of wc.mainFrame.framesInSubtree) {
    try { if (await f.executeJavaScript(js)) return } catch { /* riquadro non pronto */ }
  }
  if (verso === 'adatta') wc.setZoomLevel(0)
  else wc.setZoomLevel(wc.getZoomLevel() + (verso === 'piu' ? 0.5 : -0.5))
}

/* Il menu File fa le stesse cose dei pulsanti in alto a sinistra (src/hub/ui/comandi.js). */
function comandoHub(w, comando) {
  if (!w || w.isDestroyed()) return
  w.webContents.executeJavaScript(`window.__quadraComando && void window.__quadraComando(${JSON.stringify(comando)})`).catch(() => { /* pagina non pronta */ })
}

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
      { label: 'Nuovo lavoro', accelerator: 'CmdOrCtrl+N', click: (_i, w) => comandoHub(w, 'nuovo') },
      { label: 'Apri…', accelerator: 'CmdOrCtrl+O', click: (_i, w) => comandoHub(w, 'apri') },
      { label: 'Salva', accelerator: 'CmdOrCtrl+S', click: (_i, w) => comandoHub(w, 'salva') },
      { label: 'Salva con nome…', accelerator: 'CmdOrCtrl+Shift+S', click: (_i, w) => comandoHub(w, 'salva-nome') },
      { label: 'Archivio del lavoro…', click: (_i, w) => comandoHub(w, 'archivio') },
      { type: 'separator' },
      { label: 'Cerca un comando…', accelerator: 'CmdOrCtrl+K', click: (_i, w) => comandoHub(w, 'cerca') },
      { type: 'separator' },
      { label: 'Nuova finestra', accelerator: 'CmdOrCtrl+Shift+N', click: () => createWindow() },
      { label: 'Affianca le finestre', accelerator: 'CmdOrCtrl+Alt+A', click: () => affiancaFinestre() },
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
        // con un'anteprima di stampa aperta ⌘+ ⌘− ⌘0 ingrandiscono il documento, come in un visore PDF;
        // altrimenti la finestra, come prima
        { label: 'Zoom 100%', accelerator: 'CmdOrCtrl+0', click: (_i, w) => zoomVista(w, 'adatta') },
        { label: 'Aumenta zoom', accelerator: 'CmdOrCtrl+Plus', click: (_i, w) => zoomVista(w, 'piu') },
        { label: 'Aumenta zoom', accelerator: 'CmdOrCtrl+=', visible: false, acceleratorWorksWhenHidden: true, click: (_i, w) => zoomVista(w, 'piu') },
        { label: 'Riduci zoom', accelerator: 'CmdOrCtrl+-', click: (_i, w) => zoomVista(w, 'meno') },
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
        { label: 'Affianca le finestre', click: () => affiancaFinestre() },
        { role: 'front', label: 'Porta tutte in primo piano' }
      ]
    }] : [])
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

/* Le finestre di Quadra una accanto all'altra, come «Affianca verticalmente» di
   PriMus: colonne uguali sullo schermo della finestra in uso, quella in uso a
   sinistra. Due computi a metà schermo stanno sotto la larghezza minima di una
   finestra sola: per queste la minima scende alla colonna. */
function affiancaFinestre() {
  const attiva = BrowserWindow.getFocusedWindow()
  // le finestre nascoste (quella che fa i PDF) non contano
  const tutte = BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed() && w.isVisible())
  // con una finestra sola si apre la seconda, e si affiancano
  if (tutte.length === 1) { const nuova = createWindow({ affiancata: true }); if (nuova && !tutte.includes(nuova)) tutte.push(nuova) }
  if (tutte.length < 2) return
  const fuori = tutte.find((w) => w.isFullScreen())
  if (fuori) { fuori.once('leave-full-screen', () => setTimeout(affiancaFinestre, 100)); fuori.setFullScreen(false); return }
  const ordine = attiva && tutte.includes(attiva) ? [attiva, ...tutte.filter((w) => w !== attiva)] : tutte
  const area = screen.getDisplayMatching((attiva || ordine[0]).getBounds()).workArea
  const larga = Math.floor(area.width / ordine.length)
  ordine.forEach((w, i) => {
    if (w.isMinimized()) w.restore()
    if (w.isMaximized()) w.unmaximize()
    w.setMinimumSize(Math.min(1024, larga), 600)
    w.setBounds({ x: area.x + i * larga, y: area.y, width: i === ordine.length - 1 ? area.width - i * larga : larga, height: area.height })
  })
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

function createWindow(o = {}) {
  const ricordata = leggiFinestra()
  // il posto della sua copia di recupero: quello dato (al riavvio, per una copia rimasta) o il primo libero
  const posto = o.posto || recupero.postoLibero(postiFinestre.values())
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
      // La pagina è anche nel recinto del sistema (sandbox): i file li legge solo main.js.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Il visore PDF di Chromium è un PLUGIN, e in Electron i plugin sono
      // spenti di default: senza questo, l'anteprima di stampa mostra una
      // pagina bianca invece del documento.
      plugins: true
    }
  })

  // una finestra che nasce per stare affiancata non si allarga a tutto schermo
  if (ricordata && ricordata.massimizzata && !o.affiancata) win.maximize()
  if (ricordata && ricordata.schermoIntero && !o.affiancata) win.setFullScreen(true)
  // si salva quando la si sposta o ridimensiona (con calma) e comunque alla chiusura
  let timer = null
  const salvaDopo = () => { clearTimeout(timer); timer = setTimeout(() => salvaFinestra(win), 800) }
  for (const ev of ['resize', 'move', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) win.on(ev, salvaDopo)
  /* NON CHIUDERE PORTANDOSI VIA IL LAVORO. Il progetto vive in memoria finché
     non lo si salva in un file .quadra: alla chiusura si chiede, come fa ogni
     programma che tratta documenti. La domanda arriva solo se c'è davvero
     qualcosa da salvare (lo sa l'hub). */
  let chiusuraConfermata = false
  let chiusuraInCorso = false
  win.on('close', (e) => {
    clearTimeout(timer)
    salvaFinestra(win)
    if (chiusuraConfermata || win.webContents.isDestroyed()) return
    e.preventDefault()
    if (chiusuraInCorso) return // la domanda, o il salvataggio, è già davanti
    chiusuraInCorso = true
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
        if (response === 2) { chiusuraInCorso = false; return }
        if (response === 0) {
          /* Si esce solo se il lavoro è salvato davvero. Se no (disco pieno, NAS scollegato, file
             cambiato, finestra annullata) si resta: la pagina ha già detto perché. Il salvataggio
             può avere una sua finestra aperta, quindi non ha un tempo massimo: si chiede se uscire
             solo quando la pagina non risponde più. */
          const salva = win.webContents.executeJavaScript('(async()=>{try{return await window.__quadraSalva()}catch(_){return false}})()').catch(() => false).then((ok) => ({ ok }))
          let esito = null
          while (!esito) {
            esito = await Promise.race([salva, entro(20000)])
            if (esito || await Promise.race([win.webContents.executeJavaScript('true').catch(() => false), entro(3000)])) continue
            const r = await dialog.showMessageBox(win, { type: 'warning', buttons: ['Aspetta', 'Esci senza salvare'], defaultId: 0, cancelId: 0, title: 'Quadra', message: 'Quadra non risponde.', detail: 'Il lavoro non risulta ancora salvato. Uscendo adesso resta l\'ultima copia di recupero, che Quadra propone alla prossima apertura.' })
            if (r.response === 1) break
          }
          if (esito && !esito.ok) { chiusuraInCorso = false; win.show(); return }
        }
        chiusuraConfermata = true
        win.destroy()
      })
      .catch(() => { chiusuraConfermata = true; win.destroy() })
  })

  const idContenuti = win.webContents.id
  postiFinestre.set(idContenuti, posto)
  win.on('closed', () => { postiFinestre.delete(idContenuti); ia.togliAperto(app.getPath('userData'), posto) })

  win.loadFile('Quadra.html')

  // La finestra resta su Quadra: i link esterni nel browser di sistema, il resto non si apre (sicurezza.js)
  const fuori = (url) => { if (sicurezza.esterno(url)) shell.openExternal(url) }
  win.webContents.setWindowOpenHandler(({ url }) => { fuori(url); return { action: 'deny' } })
  win.webContents.on('will-frame-navigate', (e) => {
    if (sicurezza.puoAndare(e.url, e.isMainFrame, __dirname)) return
    e.preventDefault()
    fuori(e.url)
  })
  win.webContents.on('will-attach-webview', (e) => e.preventDefault())
  return win
}

/* Una sola istanza: il secondo doppio clic (Windows, Linux) non apre un altro
   Quadra, consegna il file a quello aperto. */
const primaIstanza = app.requestSingleInstanceLock()
if (!primaIstanza) {
  app.quit()
} else {
  app.on('second-instance', (_e, argv) => {
    const files = fileDagliArgomenti(argv)
    if (files.length) { for (const f of files) consegnaFile(f); return }
    const win = BrowserWindow.getAllWindows()[0]
    if (win) { if (win.isMinimized()) win.restore(); win.focus() }
  })
}

app.whenReady().then(() => {
  if (!primaIstanza) return
  const sessione = session.defaultSession
  sessione.setPermissionRequestHandler((_wc, nome, rispondi) => rispondi(sicurezza.permesso(nome)))
  sessione.setPermissionCheckHandler((_wc, nome) => sicurezza.permesso(nome))
  sessione.webRequest.onBeforeRequest((r, rispondi) => rispondi({ cancel: !sicurezza.senzaRete(r.url) }))
  if (iaAttivo()) osservaProposte()
  buildMenu()
  createWindow()
  // le copie di recupero delle altre finestre (un crash con più finestre aperte):
  // una finestra per ognuna, al suo posto, e ognuna chiede se ripristinare la sua
  const altre = recupero.postiConCopia(app.getPath('userData')).filter((n) => n > 1)
  for (const n of altre) createWindow({ posto: n, affiancata: true })
  if (altre.length) affiancaFinestre()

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
