/**
 * L'ASSISTENTE IA COLLEGATO A QUADRA — la parte che sta sul computer.
 *
 * Quadra funziona uguale senza: niente di qui si accende finché l'utente non
 * collega un assistente dal pannello «Assistente IA» dell'hub.
 *
 * 1. IL COLLEGAMENTO, SENZA TERMINALE. Il server MCP (scripts/mcp, impacchettato in
 *    mcp/quadra-mcp.cjs) viaggia dentro l'app installata e gira con lo stesso
 *    eseguibile di Quadra (ELECTRON_RUN_AS_NODE: niente Node da installare). Il
 *    pannello scrive la voce «quadra» nel file di configurazione dell'assistente
 *    (Claude, Cursor, Windsurf, LM Studio), con una copia del file di prima; per
 *    gli altri dà la configurazione da copiare.
 * 2. IL LAVORO APERTO. Con l'assistente collegato, ogni finestra scrive la
 *    fotografia del suo lavoro in `ia/aperto-<posto>.json` nella cartella dati:
 *    il server la legge, così «nel computo aperto» vuol dire quello che si vede,
 *    anche non ancora salvato. Chiusa la finestra, il file sparisce.
 * 3. LE PROPOSTE. Il server non scrive nel lavoro: mette un pacchetto in
 *    `ia/proposte/<id>.json`; main.js lo vede arrivare e lo passa alla finestra
 *    del lavoro, che lo mostra da rivedere (src/shared/lavoro/proposte.ts). Il file
 *    si toglie quando il lavoro l'ha preso.
 *
 * 4. I PREZZARI IMPORTATI. Quelli del programma il server li legge dall'app; quelli
 *    importati dall'utente stanno nel browser: con l'assistente collegato l'hub ne tiene
 *    una copia in `ia/prezzari/` (stesso formato .json.gz, più `indice.json` con l'id di
 *    ognuno), aggiornata a ogni import o rimozione.
 *
 *    GLI ALLEGATI PROPOSTI. Il file di una proposta «allegato» aspetta in `ia/allegati/<id>/`:
 *    accettata si copia in «Allegati» del lavoro, senza sovrascrivere; decisa, si toglie.
 *
 * 5. I LAVORI RECENTI. I loro percorsi vanno in `ia/recenti.json`, così l'assistente li
 *    può leggere anche senza un lavoro aperto; scollegato l'assistente, il file sparisce.
 *
 * CommonJS, senza Electron: lo usano main.js e il server MCP, lo provano i test.
 */
const fs = require('fs')
const os = require('os')
const path = require('path')
const zlib = require('zlib')

const NOME_SERVER = 'quadra'

/* ── i file di scambio, nella cartella dati di Quadra ─────────────────────── */

const cartellaIa = (dati) => path.join(dati, 'ia')
const fileAperto = (dati, posto) => path.join(cartellaIa(dati), `aperto-${Number(posto) > 0 ? Number(posto) : 1}.json`)
const cartellaProposte = (dati) => path.join(cartellaIa(dati), 'proposte')

function scriviAtomico(file, testo) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, testo, 'utf8')
  fs.renameSync(tmp, file)
}

/** La fotografia del lavoro aperto in una finestra: { percorso, nome, lavoro }. */
function scriviAperto(dati, posto, { percorso = null, nome = '', lavoro, documenti = null, guidati = null, profilo = null, daSalvare }) {
  // documenti: lo stato di Documenti; guidati: i modelli Word dello studio in uso (solo nella completa, se ci sono)
  const o = { ts: Date.now(), posto: Number(posto) || 1, percorso: percorso || null, nome: String(nome || ''), lavoro, ...(typeof daSalvare === 'boolean' ? { daSalvare } : {}) }
  if (documenti && typeof documenti === 'object') o.documenti = documenti
  if (guidati && typeof guidati === 'object' && Object.keys(guidati).length) o.guidati = guidati
  // del tecnico solo QUALI campi sono compilati, mai i valori: qui si tengono i nomi dei campi e basta
  if (profilo && Array.isArray(profilo.campi)) o.profilo = { campi: profilo.campi.filter((k) => typeof k === 'string' && /^[a-zA-Z]{1,20}$/.test(k)), progettista: !!profilo.progettista }
  scriviAtomico(fileAperto(dati, posto), JSON.stringify(o))
}

/**
 * Dove sono i modelli Word dello studio: il server li legge da sé quando l'assistente lavora su
 * un file .quadra con Quadra chiuso (con Quadra aperto arrivano già letti nella fotografia).
 */
function scriviCartellaModelli(dati, cartella) {
  if (typeof cartella !== 'string' || !cartella) return
  const file = path.join(cartellaIa(dati), 'modelli.json')
  try { if (JSON.parse(fs.readFileSync(file, 'utf8')).cartella === cartella) return } catch { /* non c'era */ }
  scriviAtomico(file, JSON.stringify({ cartella }))
}

/**
 * Le scelte dello studio che stanno nella memoria dell'app: le regole dei controlli spente o tarate con
 * la tabella delle lavorazioni collegate (`controlli`) e la libreria delle regole del modello
 * (`regoleBim`). Con queste il server guarda il lavoro come lo guarda Quadra. Si riscrive solo se cambia.
 */
function scriviScelteStudio(dati, scelte) {
  if (!scelte || typeof scelte !== 'object') return
  const o = { controlli: scelte.controlli && typeof scelte.controlli === 'object' ? scelte.controlli : {}, regoleBim: Array.isArray(scelte.regoleBim) ? scelte.regoleBim : [] }
  const file = path.join(cartellaIa(dati), 'studio.json'), testo = JSON.stringify(o)
  try { if (fs.readFileSync(file, 'utf8') === testo) return } catch { /* non c'era */ }
  scriviAtomico(file, testo)
}

function togliAperto(dati, posto) {
  try { fs.unlinkSync(fileAperto(dati, posto)) } catch { /* non c'era */ }
}

/**
 * I lavori recenti (solo i percorsi), perché l'assistente li possa leggere anche con Quadra
 * chiuso: si scrivono solo con l'assistente collegato; null li toglie.
 */
function scriviRecenti(dati, percorsi) {
  const file = path.join(cartellaIa(dati), 'recenti.json')
  if (!Array.isArray(percorsi)) { try { fs.unlinkSync(file) } catch { /* non c'era */ } return }
  scriviAtomico(file, JSON.stringify(percorsi.filter((p) => typeof p === 'string' && p)))
}

/** La versione dell'app, perché il server si accorga se è di un'altra. */
function scriviApp(dati, versione) {
  const file = path.join(cartellaIa(dati), 'app.json')
  try { if (JSON.parse(fs.readFileSync(file, 'utf8')).versione === versione) return } catch { /* non c'era */ }
  scriviAtomico(file, JSON.stringify({ versione }))
}
/** I server in funzione, avviati dagli assistenti aperti: [{ cliente, versione }]. Quelli spenti male si tolgono. */
function serverAttivi(dati) {
  let nomi = []
  try { nomi = fs.readdirSync(cartellaIa(dati)).filter((n) => /^server-\d+\.json$/.test(n)) } catch { return [] }
  const out = []
  for (const n of nomi) {
    const f = path.join(cartellaIa(dati), n)
    try {
      const o = JSON.parse(fs.readFileSync(f, 'utf8'))
      process.kill(Number(/\d+/.exec(n)[0]), 0)
      out.push({ cliente: String(o.cliente || 'Un assistente').slice(0, 80), versione: String(o.versione || '0') })
    } catch (e) { if (e && e.code === 'ESRCH') try { fs.unlinkSync(f) } catch { /* già tolto */ } }
  }
  return out
}

/** I lavori aperti nelle finestre, dal più recente: [{ ts, posto, percorso, nome, lavoro }]. */
function lavoriAperti(dati) {
  let nomi = []
  try { nomi = fs.readdirSync(cartellaIa(dati)) } catch { return [] }
  const out = []
  for (const n of nomi) {
    if (!/^aperto-\d+\.json$/.test(n)) continue
    try {
      const o = JSON.parse(fs.readFileSync(path.join(cartellaIa(dati), n), 'utf8'))
      if (o && typeof o === 'object' && o.lavoro && typeof o.lavoro === 'object') out.push(o)
    } catch { /* a metà scrittura o rovinato: si salta */ }
  }
  return out.sort((a, b) => (b.ts || 0) - (a.ts || 0))
}

/** Un pacchetto di proposte per la finestra `destinazione.posto` (o per chi ha `destinazione.percorso`). */
function scriviProposte(dati, { destinazione, pacchetto }) {
  if (!pacchetto || typeof pacchetto.id !== 'string' || !/^[\w.-]{1,100}$/.test(pacchetto.id)) throw new Error('pacchetto senza un id valido')
  const file = path.join(cartellaProposte(dati), `${pacchetto.id}.json`)
  scriviAtomico(file, JSON.stringify({ destinazione: destinazione || {}, pacchetto }))
  return file
}

/** I pacchetti non ancora presi da una finestra, dal più vecchio. */
function proposteInAttesa(dati) {
  let nomi = []
  try { nomi = fs.readdirSync(cartellaProposte(dati)) } catch { return [] }
  const out = []
  for (const n of nomi.filter((x) => x.endsWith('.json')).sort()) {
    try {
      const o = JSON.parse(fs.readFileSync(path.join(cartellaProposte(dati), n), 'utf8'))
      if (o && o.pacchetto && typeof o.pacchetto.id === 'string') out.push({ destinazione: o.destinazione || {}, pacchetto: o.pacchetto })
    } catch { /* a metà scrittura: lo si riprende al giro dopo */ }
  }
  return out.sort((a, b) => (a.pacchetto.ts || 0) - (b.pacchetto.ts || 0))
}

/** Il lavoro ha preso il pacchetto: il file si toglie. */
function togliProposte(dati, id) {
  if (typeof id !== 'string' || !/^[\w.-]{1,100}$/.test(id)) return
  try { fs.unlinkSync(path.join(cartellaProposte(dati), `${id}.json`)) } catch { /* già tolto */ }
}

/* ── gli allegati proposti ────────────────────────────────────────────────── */

/**
 * Il file di una proposta «allegato» aspetta in `ia/allegati/<pacchetto>/<nome>`, dove l'ha
 * lasciato il server (scripts/mcp/allegati.ts). La posizione arriva da fuori: si ricontrolla qui.
 */
const cartellaAllegati = (dati) => path.join(cartellaIa(dati), 'allegati')
const FORMATI_ALLEGATO = /\.(pdf|png|jpe?g|docx|dxf)$/i
function allegatoProposto(dati, copia) {
  const base = cartellaAllegati(dati), x = String(copia || '')
  if (!/^[\w-][\w.-]{0,99}\/[^\\/\u0000-\u001f]{1,200}$/.test(x) || !FORMATI_ALLEGATO.test(x)) throw new Error('Allegato non valido')
  const f = path.join(base, x)
  if (!fs.existsSync(f)) throw new Error(`Il file della proposta non c'è più su questo computer: ${path.basename(f)}`)
  if (!fs.realpathSync(f).startsWith(fs.realpathSync(base) + path.sep) || !fs.statSync(f).isFile()) throw new Error('Allegato non valido')
  return f
}
/** Copia un file in una cartella senza sovrascrivere: lo stesso file si riusa, uno diverso con lo stesso nome si numera. */
function copiaSenzaSovrascrivere(origine, dir, nomeFile) {
  fs.mkdirSync(dir, { recursive: true })
  const ext = path.extname(nomeFile), base = path.basename(nomeFile, ext)
  for (let n = 1; ; n++) {
    const nome = n === 1 ? base + ext : `${base} (${n})${ext}`, dest = path.join(dir, nome)
    if (path.resolve(dest) === path.resolve(origine)) return nome
    if (!fs.existsSync(dest)) { 
      fs.copyFileSync(origine, dest, fs.constants.COPYFILE_EXCL)
      // la data resta quella dell'originale: dice se un PDF è più vecchio del suo sorgente
      try { const s = fs.statSync(origine); fs.utimesSync(dest, s.atime, s.mtime) } catch { /* disco che non lo permette */ }
      return nome
    }
    if (fs.statSync(dest).size === fs.statSync(origine).size && Buffer.compare(fs.readFileSync(dest), fs.readFileSync(origine)) === 0) return nome
  }
}
/** Proposta accettata: il file va in «Allegati» del lavoro (`dir`); restituisce il nome che ha lì. */
function prendiAllegato(dati, copia, dir) { const f = allegatoProposto(dati, copia); return copiaSenzaSovrascrivere(f, dir, path.basename(f)) }
/** Proposta decisa: del file non resta niente. */
function togliAllegato(dati, copia) {
  let f
  try { f = allegatoProposto(dati, copia) } catch { return } // già tolto
  fs.unlinkSync(f)
  try { fs.rmdirSync(path.dirname(f)) } catch { /* ce ne sono altri dello stesso pacchetto */ }
}
/** Un pacchetto sostituito o ritirato: via tutti i suoi file. */
function togliAllegatiPacchetto(dati, id) {
  if (/^[\w-][\w.-]{0,99}$/.test(String(id || ''))) fs.rmSync(path.join(cartellaAllegati(dati), String(id)), { recursive: true, force: true })
}

/* ── i prezzari importati dall'utente ─────────────────────────────────────── */

const cartellaPrezzari = (dati) => path.join(cartellaIa(dati), 'prezzari')
const fileIndice = (dati) => path.join(cartellaPrezzari(dati), 'indice.json')

/** I prezzari importati già copiati: [{ id: 'arc:<file>', slug, firma }]. */
function prezzariCopiati(dati) {
  try {
    const o = JSON.parse(fs.readFileSync(fileIndice(dati), 'utf8'))
    return Array.isArray(o) ? o.filter((x) => x && typeof x.id === 'string' && /^[\w.-]+$/.test(x.slug) && fs.existsSync(path.join(cartellaPrezzari(dati), `${x.slug}.json.gz`))) : []
  } catch { return [] }
}

/** Un nome breve per l'assistente: «Prezzario FVG 2026.xlsx» → «importato-prezzario-fvg-2026». Mai due uguali. */
function slugImportato(id, altri) {
  const base = 'importato-' + (id.replace(/^arc:/, '').replace(/\.[a-z0-9]{2,5}$/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'prezzario')
  let s = base, k = 2
  while (altri.has(s)) s = `${base}-${k++}`
  return s
}

/** Copia (o aggiorna) un prezzario importato. `pacchetto` è il JSON compatto (pack.ts), come testo. */
function scriviPrezzario(dati, { id, firma, pacchetto }) {
  if (typeof id !== 'string' || !id.startsWith('arc:') || typeof pacchetto !== 'string' || !pacchetto) throw new Error('prezzario non valido')
  const elenco = prezzariCopiati(dati), altri = elenco.filter((x) => x.id !== id)
  const slug = (elenco.find((x) => x.id === id) || {}).slug || slugImportato(id, new Set(altri.map((x) => x.slug)))
  scriviAtomico(path.join(cartellaPrezzari(dati), `${slug}.json.gz`), zlib.gzipSync(pacchetto))
  scriviAtomico(fileIndice(dati), JSON.stringify([...altri, { id, slug, firma: String(firma || '') }]))
  return slug
}

function togliPrezzario(dati, id) {
  const elenco = prezzariCopiati(dati), x = elenco.find((y) => y.id === id)
  if (!x) return
  scriviAtomico(fileIndice(dati), JSON.stringify(elenco.filter((y) => y.id !== id)))
  try { fs.unlinkSync(path.join(cartellaPrezzari(dati), `${x.slug}.json.gz`)) } catch { /* già tolto */ }
}

/** Assistente scollegato: le copie non servono più (l'archivio resta dov'è). */
function svuotaPrezzari(dati) { fs.rmSync(cartellaPrezzari(dati), { recursive: true, force: true }) }

/* ── gli assistenti che si collegano da soli ──────────────────────────────── */

/**
 * Gli assistenti con un file di configurazione MCP noto (la stessa forma:
 * `{ "mcpServers": { nome: { command, args, env } } }`). `nota` si legge nel pannello.
 */
function clienti({ home = os.homedir(), piattaforma = process.platform, appdata = process.env.APPDATA } = {}) {
  const claude = piattaforma === 'darwin' ? path.join(home, 'Library', 'Application Support', 'Claude')
    : piattaforma === 'win32' ? path.join(appdata || path.join(home, 'AppData', 'Roaming'), 'Claude')
    : path.join(home, '.config', 'Claude')
  return [
    { id: 'claude', nome: 'Claude (app per il computer)', file: path.join(claude, 'claude_desktop_config.json'), nota: 'Dopo il collegamento chiudi e riapri Claude.' },
    { id: 'lmstudio', nome: 'LM Studio (modelli sul tuo computer)', file: path.join(home, '.lmstudio', 'mcp.json'), nota: 'Tutto resta sul computer. Serve un modello che sappia usare gli strumenti.' },
    { id: 'cursor', nome: 'Cursor', file: path.join(home, '.cursor', 'mcp.json'), nota: 'Si attiva da solo; controlla in Impostazioni › MCP.' },
    { id: 'windsurf', nome: 'Windsurf', file: path.join(home, '.codeium', 'windsurf', 'mcp_config.json'), nota: 'Aggiorna gli strumenti MCP dal pannello di Cascade.' },
  ]
}

/** La voce «quadra» da mettere nella configurazione: lo stesso eseguibile di Quadra, come Node. */
function voceServer({ eseguibile, script, dati, prezzari }) {
  return {
    command: eseguibile,
    args: [script],
    env: { ELECTRON_RUN_AS_NODE: '1', QUADRA_DATI: dati, ...(prezzari ? { QUADRA_PREZZARI: prezzari } : {}) },
  }
}

function leggiConfig(file) {
  if (!fs.existsSync(file)) return {}
  const testo = fs.readFileSync(file, 'utf8')
  if (!testo.trim()) return {}
  let o
  try { o = JSON.parse(testo) } catch { throw new Error(`Il file di configurazione non è JSON valido, non lo tocco: ${file}`) }
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error(`Il file di configurazione ha una forma inattesa, non lo tocco: ${file}`)
  return o
}

/** Per ogni assistente: c'è sul computer? è collegato? e a questa copia di Quadra? */
function statoClienti(opzioni, voce) {
  return clienti(opzioni).map((c) => {
    const presente = fs.existsSync(path.dirname(c.file))
    let collegato = false, aggiornato = false, errore
    try {
      const v = leggiConfig(c.file).mcpServers?.[NOME_SERVER]
      collegato = !!v
      aggiornato = !!v && !!voce && v.command === voce.command && JSON.stringify(v.args) === JSON.stringify(voce.args)
    } catch (e) { errore = e.message }
    return { id: c.id, nome: c.nome, nota: c.nota, file: c.file, presente, collegato, aggiornato, ...(errore ? { errore } : {}) }
  })
}

/** Scrive (o riscrive) la voce «quadra» nella configurazione dell'assistente, con una copia del file di prima. */
function collega(id, voce, opzioni) {
  const c = clienti(opzioni).find((x) => x.id === id)
  if (!c) throw new Error(`Assistente sconosciuto: ${id}`)
  const cfg = leggiConfig(c.file)
  const copia = `${c.file}.prima-di-quadra`
  if (fs.existsSync(c.file) && !fs.existsSync(copia)) fs.copyFileSync(c.file, copia)
  const mcpServers = cfg.mcpServers && typeof cfg.mcpServers === 'object' ? cfg.mcpServers : {}
  scriviAtomico(c.file, JSON.stringify({ ...cfg, mcpServers: { ...mcpServers, [NOME_SERVER]: voce } }, null, 2) + '\n')
  return { file: c.file, nota: c.nota }
}

/** Toglie la voce «quadra»; il resto della configurazione resta com'è. */
function scollega(id, opzioni) {
  const c = clienti(opzioni).find((x) => x.id === id)
  if (!c) throw new Error(`Assistente sconosciuto: ${id}`)
  const cfg = leggiConfig(c.file)
  if (!cfg.mcpServers || !cfg.mcpServers[NOME_SERVER]) return { file: c.file }
  const { [NOME_SERVER]: _tolto, ...resto } = cfg.mcpServers
  scriviAtomico(c.file, JSON.stringify({ ...cfg, mcpServers: resto }, null, 2) + '\n')
  return { file: c.file }
}

/** La configurazione da copiare per un assistente che non si collega da solo. */
const configurazioneDaCopiare = (voce) => JSON.stringify({ mcpServers: { [NOME_SERVER]: voce } }, null, 2)

module.exports = {
  NOME_SERVER, cartellaIa, fileAperto, cartellaProposte,
  scriviAperto, scriviApp, serverAttivi, scriviCartellaModelli, scriviScelteStudio, scriviRecenti, togliAperto, lavoriAperti, scriviProposte, proposteInAttesa, togliProposte,
  cartellaAllegati, allegatoProposto, copiaSenzaSovrascrivere, prendiAllegato, togliAllegato, togliAllegatiPacchetto,
  cartellaPrezzari, prezzariCopiati, scriviPrezzario, togliPrezzario, svuotaPrezzari,
  clienti, voceServer, statoClienti, collega, scollega, configurazioneDaCopiare,
}
