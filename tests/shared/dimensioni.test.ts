/**
 * LE DIMENSIONI MINIME (Docs/06 §4) con la densità normale: nessun testo sotto 11 px, il testo di
 * lavoro della griglia a 13, i comandi piccoli a 24. La densità compatta è una scelta, e ne è fuori.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const src = resolve(__dirname, '../../src')
const fogli = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? fogli(join(d, e.name)) : e.name.endsWith('.css') ? [join(d, e.name)] : []))
const regole = (css: string): [string, string][] => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1]!.trim(), m[2]!])

describe('testi e comandi a misura', () => {
  it('nessun foglio di stile scrive sotto 11 px', () => {
    const piccoli: string[] = []
    for (const f of fogli(src)) for (const [sel, corpo] of regole(readFileSync(f, 'utf8'))) {
      if (sel.includes('data-density="compact"')) continue
      for (const m of corpo.matchAll(/(?:font(?:-size)?|--fs-[\w-]+):[^;]*?(\d+(?:\.\d+)?)px/g)) if (Number(m[1]) < 11) piccoli.push(`${f.slice(src.length)} ${sel}: ${m[1]}px`)
    }
    expect(piccoli).toEqual([])
  })
  it('la griglia lavora a 13 px, e la compatta a 12', () => {
    const r = regole(readFileSync(join(src, 'shared/ui/components.css'), 'utf8'))
    expect(r.filter(([s, c]) => s === '.ehb-gr' && c.includes('font-size')).at(-1)![1]).toContain('13px')
    expect(r.some(([s, c]) => s.includes('[data-density="compact"] .ehb-gr,') && c.includes('12px'))).toBe(true)
  })
  it('i pulsanti di riga sono almeno 24×24', () => {
    for (const f of ['shared/ui/components.css', 'tools/lavoro/styles/lavoro.css']) for (const [sel, corpo] of regole(readFileSync(join(src, f), 'utf8'))) {
      if (!/ehb-icon-btn$/.test(sel)) continue
      for (const m of corpo.matchAll(/(?:^|[\s;])(?:width|height):\s*(\d+)px/g)) expect(Number(m[1]), sel).toBeGreaterThanOrEqual(24)
    }
  })
})
