/**
 * Costruisce le librerie del VISORE IFC in `vendor/`:
 *   vendor/visore-ifc.min.js   three.js + OrbitControls + web-ifc (IIFE → globalThis.QuadraVisoreLib)
 *   vendor/web-ifc-wasm.js     il motore WebAssembly di web-ifc, in base64 (globalThis.QuadraWebIfcWasm)
 *
 * Il wasm sta in uno script e non in un file .wasm perché l'app desktop apre
 * le pagine da file://, dove fetch() non legge i file locali: dal base64 si fa
 * un Blob e web-ifc lo carica da lì (vedi src/tools/lavoro/visore-bim.ts).
 *
 *   npm run vendor:visore
 *
 * Si rifà solo quando si aggiornano three o web-ifc (devDependencies): i file
 * prodotti sono nel repository, come le altre librerie di vendor/.
 */
import { build } from 'vite'
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const VENDOR = resolve(ROOT, 'vendor')
const versione = (p) => JSON.parse(readFileSync(resolve(ROOT, 'node_modules', p, 'package.json'), 'utf8')).version

await build({
  root: ROOT,
  configFile: false,
  logLevel: 'warn',
  build: {
    outDir: resolve(ROOT, 'dist/vendor-visore'),
    emptyOutDir: true,
    minify: true,
    lib: {
      entry: resolve(ROOT, 'scripts/vendor/visore-ifc-entry.mjs'),
      name: 'QuadraVisoreLib',
      formats: ['iife'],
      fileName: () => 'visore-ifc.min.js',
    },
  },
})

const testata = `/*! Quadra — librerie del visore IFC: three.js ${versione('three')} (MIT, vendor/licenses/three-LICENSE.txt) e web-ifc ${versione('web-ifc')} (MPL-2.0, vendor/licenses/web-ifc-LICENSE.md, sorgente su https://github.com/ThatOpen/engine_web-ifc). Generato da scripts/vendor-visore.mjs: non modificare a mano. */\n`
writeFileSync(resolve(VENDOR, 'visore-ifc.min.js'), testata + readFileSync(resolve(ROOT, 'dist/vendor-visore/visore-ifc.min.js'), 'utf8'))

const wasm = readFileSync(resolve(ROOT, 'node_modules/web-ifc/web-ifc.wasm'))
writeFileSync(resolve(VENDOR, 'web-ifc-wasm.js'),
  `/*! web-ifc ${versione('web-ifc')} — motore WebAssembly (MPL-2.0, vendor/licenses/web-ifc-LICENSE.md). Generato da scripts/vendor-visore.mjs. */\n` +
  `globalThis.QuadraWebIfcWasm=${JSON.stringify(wasm.toString('base64'))};\n`)

copyFileSync(resolve(ROOT, 'node_modules/three/LICENSE'), resolve(VENDOR, 'licenses/three-LICENSE.txt'))
copyFileSync(resolve(ROOT, 'node_modules/web-ifc/LICENSE.md'), resolve(VENDOR, 'licenses/web-ifc-LICENSE.md'))
console.log('✓ vendor/visore-ifc.min.js, vendor/web-ifc-wasm.js e le licenze')
