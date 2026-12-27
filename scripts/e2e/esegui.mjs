/**
 * La prova end-to-end: prepara una cartella dati vuota e un computo grande,
 * lancia Quadra (il lavoro con un «crash» finale, il riavvio, le parti del file)
 * e scrive il rapporto. Esce con 1 se un passo non va.
 *   npm run test:e2e            (compila prima la build web)
 *   E2E_VOCI=500 npm run test:e2e   (computo di carico più piccolo)
 *   E2E_FOTO=cartella npm run test:e2e   (salva anche un'immagine della schermata)
 *   E2E_TIENI=1 npm run test:e2e   (non cancella la cartella della prova: i file emessi restano da guardare)
 * Gira anche in CI su Windows (.github/workflows/ci.yml, job «e2e-windows»).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
const electron = createRequire(import.meta.url)('electron')
const dati = mkdtempSync(join(tmpdir(), 'quadra-e2e-'))
const grande = join(dati, 'grande.xpwe')
const voci = process.env.E2E_VOCI || '2000'

// E2E_FASI=parti: solo quella fase, mezzo minuto («ripresa» vuole prima «lavoro»)
const FASI = (process.env.E2E_FASI || 'lavoro,ripresa,parti,studio').split(',')
  .filter((f) => f !== 'studio' || existsSync(join(ROOT, 'src/tools/documenti'))) // l'elenco dei lavori e la rubrica sono della completa

// su Windows npx è un .cmd: si lancia dalla shell
if (FASI.includes('lavoro')) spawnSync('npx', ['vite-node', 'scripts/e2e/grande.ts', '--', grande, voci], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' })

// quanto può durare una fase: le fotografie sono un centinaio e aggiungono qualche minuto. Oltre il tempo
// si chiude di colpo: con la chiusura normale Quadra chiede se salvare, e la finestra resta a schermo
const TEMPO = (process.env.E2E_FOTO ? 20 : 10) * 60000

const esiti = []
let codice = 0
for (const fase of FASI) {
  // le parti partono da un programma mai usato: una cartella dati loro
  const qui = fase === 'parti' || fase === 'studio' ? join(dati, fase) : dati
  mkdirSync(qui, { recursive: true })
  const r = spawnSync(electron, [join(ROOT, 'scripts/e2e/percorso.cjs')], {
    cwd: ROOT, encoding: 'utf8', timeout: TEMPO, killSignal: 'SIGKILL',
    env: { ...process.env, E2E_FASE: fase, E2E_DATI: qui, E2E_GRANDE: grande, ELECTRON_ENABLE_LOGGING: '0' },
  })
  // gli esiti dal file che la fase scrive passo per passo (restano anche se la fase viene chiusa); se no dallo stdout
  const file = join(qui, `esiti-${fase}.jsonl`)
  const righe = existsSync(file)
    ? readFileSync(file, 'utf8').split('\n').filter(Boolean)
    : (r.stdout || '').split('\n').filter((riga) => riga.startsWith('E2E ')).map((riga) => riga.slice(4))
  for (const riga of righe) esiti.push({ fase, ...JSON.parse(riga) })
  if (r.status !== 0) codice = 1
  if (r.error?.code === 'ETIMEDOUT') esiti.push({ fase, passo: `fase ${fase}: tempo scaduto`, ok: false, dettaglio: `più di ${TEMPO / 60000} minuti` })
  if (r.status !== 0 && (r.error || !esiti.some((e) => e.fase === fase))) console.error(`fase ${fase}: uscita ${r.status}\n${(r.stderr || '').slice(-2000)}`)
}

console.log('\nPROVA END-TO-END DI QUADRA')
for (const e of esiti) console.log(`${e.ok ? '✓' : '✗'} ${e.passo}${e.ms != null ? ` (${e.ms} ms)` : ''}${e.dettaglio ? ` — ${e.dettaglio}` : ''}`)
const ko = esiti.filter((e) => !e.ok).length
console.log(`\n${esiti.length - ko} passi riusciti, ${ko} falliti`)
if (process.env.E2E_TIENI) console.log(`cartella della prova: ${dati}`)
else rmSync(dati, { recursive: true, force: true })
process.exit(ko || !esiti.length ? 1 : codice)
