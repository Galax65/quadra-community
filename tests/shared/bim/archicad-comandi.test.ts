/**
 * Ogni comando che Quadra manda ad Archicad dev'essere fra quelli che main.js
 * lascia passare (ARCHICAD_COMANDI): uno dimenticato viene rifiutato prima di
 * arrivare ad Archicad, e la lettura perde un pezzo in silenzio (è successo con
 * le classificazioni, 3.1.0).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(__dirname, '../../..')
function sorgenti(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? sorgenti(p) : /\.ts$/.test(n) ? [p] : []
  })
}

describe('comandi Archicad ammessi', () => {
  it('main.js ammette tutti i comandi API usati dai sorgenti', () => {
    const main = readFileSync(join(ROOT, 'main.js'), 'utf-8')
    const blocco = main.match(/const ARCHICAD_COMANDI = new Set\(\[([\s\S]*?)\]\)/)?.[1] ?? ''
    const ammessi = new Set([...blocco.matchAll(/'(API\.[A-Za-z]+)'/g)].map((m) => m[1]))
    const usati = new Set<string>()
    for (const f of sorgenti(join(ROOT, 'src'))) {
      for (const m of readFileSync(f, 'utf-8').matchAll(/'(API\.[A-Za-z]+)'/g)) usati.add(m[1]!)
    }
    expect(usati.size).toBeGreaterThan(5)
    expect([...usati].filter((c) => !ammessi.has(c))).toEqual([])
  })
})
