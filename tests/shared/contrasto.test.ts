/**
 * IL CONTRASTO dell'accento usato come testo (--accent-text): almeno 4,5:1 (WCAG AA) in ogni
 * palette, chiara e scura, sui fondi su cui si scrive. I colori si leggono da tokens.css.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(__dirname, '../../src/shared/ui/tokens.css'), 'utf8')
type C = [number, number, number]
const rgb = (h: string): C => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as C
const mescola = (a: C, b: C, p: number): C => a.map((x, i) => x * p + b[i]! * (1 - p)) as C
const luce = (c: C): number => { const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! }
const contrasto = (a: C, b: C): number => { const [x, y] = [luce(a), luce(b)].sort((m, n) => n - m); return (x! + 0.05) / (y! + 0.05) }

const regole = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m): [string, string] => [m[1]!.replace(/\s+/g, ' ').trim(), m[2]!])
const temi = regole.filter(([, corpo]) => corpo.includes('--bg:')).map(([nome, corpo]) => ({
  nome, scuro: nome.includes('dark'), v: Object.fromEntries([...corpo.matchAll(/--(\w+):\s*(#[0-9a-f]{6})/g)].map((x) => [x[1], rgb(x[2]!)])) as Record<string, C>,
}))
const accento = (tool: string): C => rgb(new RegExp(`\\[data-tool="${tool}"\\]\\s*\\{ --accent: (#[0-9a-f]{6})`).exec(css)![1]!)
/** Le regole di --accent-q, nell'ordine del file. */
const quote = regole.flatMap(([sel, corpo]) => { const q = /--accent-q:\s*(\d+)%/.exec(corpo); return q ? [{ chiaro: sel.includes('data-theme="light"'), tool: [...sel.matchAll(/data-tool="(\w+)"/g)].map((x) => x[1]), q: Number(q[1]) }] : [] })
/** La quota di accento: l'ultima regola che vale per quel tool e quel tema. */
const quota = (tool: string, scuro: boolean): number =>
  quote.filter((r) => !(r.chiaro && scuro) && (!r.tool.length || r.tool.includes(tool))).at(-1)!.q / 100

describe('--accent-text si legge in ogni tema', () => {
  it('ci sono tutte le palette, chiare e scure', () => { expect(temi.length).toBeGreaterThanOrEqual(10) })
  it.each(['computo', 'documenti', 'contabilita', 'hub'])('%s: almeno 4,5:1', (tool) => {
    const a = accento(tool)
    for (const t of temi) {
      const testo = mescola(a, t.v.text!, quota(tool, t.scuro))
      for (const f of ['bg', 'panel', 'panel2'] as const) expect(contrasto(testo, t.v[f]!), `${t.nome} su --${f}`).toBeGreaterThanOrEqual(4.5)
      expect(contrasto(testo, mescola(a, t.v.panel!, 0.18)), `${t.nome} su --accent-soft`).toBeGreaterThanOrEqual(4.5)
    }
  })
})
