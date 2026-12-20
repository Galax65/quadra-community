/**
 * Build di TUTTI gli HTML self-contained (hub + tool) in un colpo solo,
 * cross-platform (niente sintassi POSIX `TOOL=… vite build`, che su Windows
 * non funziona). Imposta TOOL via env per ogni target e poi fa il cutover.
 *   npm run build:web
 *
 * Quadra è offline-first: unica edizione 'desktop', nessun backend/login.
 */
import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
// Documenti c'è solo nell'edizione completa: nella community la sua cartella non esiste
const TOOLS = ['lavoro', 'documenti', 'amministrazione', 'hub'].filter((t) => t === 'hub' || existsSync(resolve(ROOT, 'src/tools', t)))

for (const tool of TOOLS) {
  console.log(`\n▶ vite build — ${tool}`)
  execSync('vite build', { cwd: ROOT, stdio: 'inherit', env: { ...process.env, TOOL: tool } })
}

// il server MCP per gli assistenti IA, che viaggia dentro l'app (scripts/mcp/LEGGIMI.md)
console.log('\n▶ server MCP (mcp/quadra-mcp.cjs)')
execSync('node scripts/mcp/build-mcp.mjs', { cwd: ROOT, stdio: 'inherit' })

console.log('\n▶ cutover (place-builds)')
execSync('node scripts/place-builds.mjs', { cwd: ROOT, stdio: 'inherit' })
