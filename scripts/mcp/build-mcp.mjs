/**
 * Impacchetta il server MCP in UN file, `mcp/quadra-mcp.cjs`, che viaggia dentro
 * l'app installata e gira con lo stesso eseguibile di Quadra (ELECTRON_RUN_AS_NODE):
 * chi usa Quadra non installa Node né altro. Lo chiama scripts/build-web.mjs.
 *
 *   node scripts/mcp/build-mcp.mjs
 */
import { copyFileSync, readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const STUB = resolve(ROOT, 'src/shared/compositore/catalog-data-empty.ts')
const ALIAS = Object.fromEntries(['libreria', 'sinonimi-parola', 'tematiche', 'macrocategorie', 'thesaurus', 'componi'].map((k) => [`compositore-catalog:${k}`, STUB]))

await build({
  root: ROOT,
  configFile: false,
  logLevel: 'warn',
  resolve: { alias: ALIAS },
  // nell'app installata il package.json sta nell'asar, il server no: la versione se la porta dentro
  define: { 'process.env.QUADRA_VERSIONE_SERVER': JSON.stringify(JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')).version) },
  ssr: { noExternal: true, target: 'node' },
  build: {
    ssr: resolve(ROOT, 'scripts/mcp/quadra-mcp.run.ts'),
    outDir: resolve(ROOT, 'mcp'),
    emptyOutDir: true,
    target: 'node20',
    minify: false,
    sourcemap: false,
    rollupOptions: { output: { format: 'cjs', entryFileNames: 'quadra-mcp.cjs' } },
  },
})
// il lettore dei PDF (leggi_allegato), lo stesso delle anteprime: accanto al server, che nell'app sta fuori dall'asar
for (const f of ['pdf.min.js', 'pdf.worker.min.js']) copyFileSync(resolve(ROOT, 'vendor', f), resolve(ROOT, 'mcp', f))
console.log('✓ mcp/quadra-mcp.cjs')
