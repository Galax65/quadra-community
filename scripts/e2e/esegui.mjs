/**
 * La prova end-to-end: prepara una cartella dati vuota e un computo grande,
 * lancia Quadra due volte (il lavoro con un «crash» finale, poi il riavvio)
 * e scrive il rapporto. Esce con 1 se un passo non va.
 *   npm run test:e2e            (compila prima la build web)
 *   E2E_VOCI=500 npm run test:e2e   (computo di carico più piccolo)
 *   E2E_FOTO=cartella npm run test:e2e   (salva anche un'immagine della schermata)
 * Gira anche in CI su Windows (.github/workflows/ci.yml, job «e2e-windows»).
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
const electron = createRequire(import.meta.url)('electron')
const dati = mkdtempSync(join(tmpdir(), 'quadra-e2e-'))
const grande = join(dati, 'grande.xpwe')
const voci = process.env.E2E_VOCI || '2000'

// su Windows npx è un .cmd: si lancia dalla shell
spawnSync('npx', ['vite-node', 'scripts/e2e/grande.ts', '--', grande, voci], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' })

const esiti = []
let codice = 0
for (const fase of ['lavoro', 'ripresa']) {
  const r = spawnSync(electron, [join(ROOT, 'scripts/e2e/percorso.cjs')], {
    cwd: ROOT, encoding: 'utf8', timeout: 600000,
    env: { ...process.env, E2E_FASE: fase, E2E_DATI: dati, E2E_GRANDE: grande, ELECTRON_ENABLE_LOGGING: '0' },
  })
  for (const riga of (r.stdout || '').split('\n')) if (riga.startsWith('E2E ')) esiti.push({ fase, ...JSON.parse(riga.slice(4)) })
  if (r.status !== 0) codice = 1
  if (r.status !== 0 && !esiti.some((e) => e.fase === fase)) console.error(`fase ${fase}: uscita ${r.status}\n${(r.stderr || '').slice(-2000)}`)
}

console.log('\nPROVA END-TO-END DI QUADRA')
for (const e of esiti) console.log(`${e.ok ? '✓' : '✗'} ${e.passo}${e.ms != null ? ` (${e.ms} ms)` : ''}${e.dettaglio ? ` — ${e.dettaglio}` : ''}`)
const ko = esiti.filter((e) => !e.ok).length
console.log(`\n${esiti.length - ko} passi riusciti, ${ko} falliti`)
rmSync(dati, { recursive: true, force: true })
process.exit(ko || !esiti.length ? 1 : codice)
