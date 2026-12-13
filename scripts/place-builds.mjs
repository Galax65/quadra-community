/**
 * Cutover dei tool: copia gli HTML self-contained prodotti da `vite build`
 * (dist/web/<tool>/...) nei file a root che l'hub scopre e che electron-builder
 * impacchetta. Eseguito dopo i vite build (vedi script npm build:web).
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Nomi file STABILI (senza versione): la versione vive in versions.js.
const MAP = [
  ['dist/web/lavoro/src/tools/lavoro/index.html', 'Lavoro.html'],
  ['dist/web/documenti/src/tools/documenti/index.html', 'Documenti.html'],
  ['dist/web/amministrazione/src/tools/amministrazione/index.html', 'Amministrazione.html'],
  ['dist/web/hub/src/hub/index.html', 'Quadra.html'],
]

let ok = 0
for (const [src, dest] of MAP) {
  if (!existsSync(resolve(src))) continue
  copyFileSync(resolve(src), resolve(dest))
  console.log(`✓ cutover → ${dest}`)
  // Copia in forma di script, per Quadra.html aperto col doppio clic (file://): lì i
  // browser bloccano fetch, ma caricano uno <script>. La legge leggiDaScript() in
  // src/hub/ui/frames.js. L'app desktop non la usa (non è fra i file impacchettati).
  if (dest !== 'Quadra.html') {
    const html = readFileSync(resolve(dest), 'utf8')
    writeFileSync(resolve(dest + '.js'), `;(window.QUADRA_STRUMENTI = window.QUADRA_STRUMENTI || {})[${JSON.stringify(dest)}] = ${JSON.stringify(html)};\n`)
  }
  ok++
}
if (ok === 0) { console.error('✗ nessuna build trovata in dist/web/: esegui prima "vite build".'); process.exit(1) }
