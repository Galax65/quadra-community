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
 * CommonJS, senza Electron: lo usano main.js e il server MCP, lo provano i test.
 */
const fs = require('fs')
const os = require('os')
const path = require('path')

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
function scriviAperto(dati, posto, { percorso = null, nome = '', lavoro, documenti = null, guidati = null }) {
  // documenti: lo stato di Documenti; guidati: i modelli Word dello studio in uso (solo nella completa, se ci sono)
  const o = { ts: Date.now(), posto: Number(posto) || 1, percorso: percorso || null, nome: String(nome || ''), lavoro }
  if (documenti && typeof documenti === 'object') o.documenti = documenti
  if (guidati && typeof guidati === 'object' && Object.keys(guidati).length) o.guidati = guidati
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

function togliAperto(dati, posto) {
  try { fs.unlinkSync(fileAperto(dati, posto)) } catch { /* non c'era */ }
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
  scriviAperto, scriviCartellaModelli, togliAperto, lavoriAperti, scriviProposte, proposteInAttesa, togliProposte,
  clienti, voceServer, statoClienti, collega, scollega, configurazioneDaCopiare,
}
