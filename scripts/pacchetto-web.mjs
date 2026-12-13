/**
 * La versione per browser, pronta da scaricare: dist/Quadra-web-<versione>.zip.
 *
 * Dentro c'è la cartella «Quadra-web-<versione>» con tutto quello che serve per aprire
 * Quadra.html col doppio clic, senza installare nulla e senza server: l'hub, gli
 * strumenti con la loro copia in forma di script (*.html.js, vedi place-builds.mjs),
 * versions.js, vendor/, assets/ e prezzari/_bundle/.
 *
 * Va lanciato dopo `npm run build:web` e `npm run bundle:prezzari` (lo fa release.yml,
 * nel job Linux). In locale: `npm run build:pacchetto-web`.
 */
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { resolve, join } from 'node:path'

const ROOT = resolve('.')
const versione = createRequire(import.meta.url)(join(ROOT, 'versions.js')).app.version
const nome = `Quadra-web-${versione}`
const OUT = join(ROOT, 'dist')
const DIR = join(OUT, nome)

/** Quello che serve a Quadra.html aperto da file. Documenti solo nell'edizione completa (la community non lo ha). */
const CON_DOCUMENTI = existsSync(join(ROOT, 'src/tools/documenti'))
export const FILE_WEB = [
  'Quadra.html', 'Lavoro.html', 'Lavoro.html.js', ...(CON_DOCUMENTI ? ['Documenti.html', 'Documenti.html.js'] : []),
  'Amministrazione.html', 'Amministrazione.html.js', 'versions.js',
  'vendor', 'assets', 'prezzari/_bundle',
]

const mancano = FILE_WEB.filter((f) => !existsSync(join(ROOT, f)))
if (mancano.length) {
  console.error(`✗ mancano: ${mancano.join(', ')}. Prima: npm run build:web && npm run bundle:prezzari`)
  process.exit(1)
}

rmSync(DIR, { recursive: true, force: true })
rmSync(DIR + '.zip', { force: true })
mkdirSync(DIR, { recursive: true })
for (const f of FILE_WEB) cpSync(join(ROOT, f), join(DIR, f), { recursive: true })

writeFileSync(join(DIR, 'LEGGIMI.txt'), `Quadra ${versione} — versione per browser
====================================

Per cominciare: apri Quadra.html con un doppio clic (Chrome, Edge, Safari o Firefox).
Non si installa nulla e non serve internet. Tieni insieme tutti i file di questa cartella.

Rispetto all'app da installare:
- «Salva» scarica il progetto (.quadra) nella cartella dei download; «Apri» lo sceglie
  dal disco. Niente cartella dei progetti né lavori recenti.
- Niente cartella dei modelli dello studio${CON_DOCUMENTI ? ', cartella dei documenti accanto al lavoro' : ''},
  blocco del lavoro in più persone, collegamento con Archicad.
- I prezzari regionali non sono inclusi: si importano con «⇩ Importa un prezzario…».

Il resto — computo, contabilità, ${CON_DOCUMENTI ? 'documenti, ' : ''}stampe — funziona allo stesso modo.
`)

execFileSync('zip', ['-qr', '-X', `${nome}.zip`, nome], { cwd: OUT, stdio: 'inherit' })
rmSync(DIR, { recursive: true, force: true })
console.log(`✓ dist/${nome}.zip`)
