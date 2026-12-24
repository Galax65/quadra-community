/** I PDF ARRIVANO DA FUORI: ogni apertura con pdf.js spegne l'esecuzione di codice (CVE-2024-4367, vedi SECURITY.md). */
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, it } from 'vitest'

const ROOT = resolve(__dirname, '../..')
const file = (d: string): string[] => readdirSync(join(ROOT, d), { recursive: true, encoding: 'utf8' }).filter((f) => /\.(ts|js|mjs|cjs)$/.test(f)).map((f) => join(d, f))

it('ogni getDocument() passa isEvalSupported: false', () => {
  const chiamate = [...file('src'), ...file('scripts/mcp')].flatMap((f) => readFileSync(join(ROOT, f), 'utf8').split('\n').flatMap((r) => (/\.getDocument\(/.test(r) ? [{ f, r }] : [])))
  expect(chiamate.length).toBeGreaterThanOrEqual(3)
  expect(chiamate.filter((c) => !/isEvalSupported: false/.test(c.r))).toEqual([])
})
