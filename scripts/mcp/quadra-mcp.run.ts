/**
 * SERVER MCP DI QUADRA — trasporto stdio (un messaggio JSON per riga).
 *
 *   node_modules/.bin/vite-node scripts/mcp/quadra-mcp.run.ts
 *
 * Locale e facoltativo: nessun servizio in rete, nessuna chiave. Lo avvia
 * l'assistente (Claude Desktop, Claude Code, Cursor…) con la configurazione
 * descritta in scripts/mcp/LEGGIMI.md. Su stdout va SOLO il protocollo:
 * ogni diagnostica va su stderr.
 *
 * Variabili d'ambiente:
 *   QUADRA_PREZZARI  cartella dei prezzari (`<slug>.json.gz` o `_bundle/<slug>.js`, come nell'app
 *                    installata); predefinita: prezzari/ del repository
 *   QUADRA_DATI      la cartella dati di Quadra: il lavoro aperto e le proposte (la scrive
 *                    il pannello «Assistente IA» dell'app, insieme a tutto il resto)
 *   QUADRA_LAVORI    cartelle dei lavori, separate da «:» (su Windows «;»): se c'è,
 *                    si leggono solo i .quadra che stanno lì dentro
 */
import { existsSync, readFileSync } from 'node:fs'
import { delimiter, dirname, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { gestisci } from './protocollo'
import { STRUMENTI } from './strumenti'
import type { ConfigMcp } from './tipi'

// dai sorgenti si parte da scripts/mcp/, impacchettato da mcp/ (accanto a package.json, anche nell'app)
const QUI = dirname(fileURLToPath(import.meta.url))
const ROOT = [resolve(QUI, '..'), resolve(QUI, '..', '..')].find((d) => existsSync(resolve(d, 'package.json'))) ?? resolve(QUI, '..')
let versione = '0'
try { versione = (JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf-8')) as { version: string }).version } catch { /* senza package.json */ }
const cfg: ConfigMcp = {
  prezzari: resolve(process.env['QUADRA_PREZZARI'] || resolve(ROOT, 'prezzari')),
  ...(process.env['QUADRA_DATI'] ? { dati: resolve(process.env['QUADRA_DATI']) } : {}),
  lavori: (process.env['QUADRA_LAVORI'] || '').split(delimiter).map((s) => s.trim()).filter(Boolean).map((s) => resolve(s)),
}
const info = { nome: 'quadra', versione }

console.error(`quadra-mcp ${versione}: ${STRUMENTI.length} strumenti, prezzari in ${cfg.prezzari}${cfg.dati ? `, collegato a ${cfg.dati}` : ''}${cfg.lavori.length ? `, lavori in ${cfg.lavori.join(', ')}` : ''}`)

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
rl.on('line', (riga) => {
  if (!riga.trim()) return
  let msg: unknown
  try { msg = JSON.parse(riga) } catch {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON non valido' } }) + '\n')
    return
  }
  inCorso++
  void gestisci(msg, STRUMENTI, cfg, info)
    .then((r) => { if (r) process.stdout.write(JSON.stringify(r) + '\n') })
    .finally(() => { inCorso--; if (chiuso && !inCorso) process.exit(0) })
})
// chiuso stdin, si esce dopo aver dato le risposte ancora in corso
let inCorso = 0, chiuso = false
rl.on('close', () => { chiuso = true; if (!inCorso) process.exit(0) })
