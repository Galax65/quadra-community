/** Il registro delle norme: ogni atto citato nei sorgenti c'è, ogni atto del registro è citato. */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { NORME, cita, lettaIl, type Norma } from '../../src/shared/normativa/norme'
import { legalNoticeHTML } from '../../src/hub/data/legal'
import { REGOLE_LAVORO } from '../../src/shared/revisore/regole-lavoro'

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']
const ATTO = new RegExp(String.raw`(D\.\s?Lgs\.?|D\.\s?P\.\s?R\.?|D\.\s?P\.\s?C\.\s?M\.|D\.\s?L\.|D\.\s?M\.|D\.\s?D\.(?: MIT)?|L\.\s?R\.(?: (?:FVG|Veneto))?|L\.\s?P\.(?: (?:Trento|Bolzano))?|\bL\.|\blegge|Reg\. \(UE\)|Regolamento \(UE\))\s?(?:n\.\s?)?(\d{1,2}\/\d{1,2}\/\d{4}|\d+\/\d{4}|\d{1,2} (?:${MESI.join('|')}) \d{4}(?:, n\. \d+)?)`, 'gi')
const due = (n: string): string => n.padStart(2, '0')
const tipo = (t: string): string => t.toLowerCase().replace(/regolamento/, 'reg.').replace(/legge/, 'l.').replace(/ (fvg|veneto|trento|bolzano|mit)$/, '').replace(/\s/g, '').replace(/\.$/, '')
/** «6 giugno 2001, n. 380» → 380/2001; «24 novembre 2025» → 24/11/2025. */
function numero(n: string): string {
  const m = /^(\d+) (\S+) (\d{4})(?:, n\. (\d+))?$/.exec(n)
  if (m) return m[4] ? `${m[4]}/${m[3]}` : `${due(m[1]!)}/${due(String(MESI.indexOf(m[2]!.toLowerCase()) + 1))}/${m[3]}`
  const d = n.split('/'); return d.length === 3 ? `${due(d[0]!)}/${due(d[1]!)}/${d[2]}` : n
}
const taglia = (n: Norma): { t: string; nn: string[] } => { const i = n.cita.lastIndexOf(' '); return { t: tipo(n.cita.slice(0, i)), nn: [n.cita.slice(i + 1), ...(n.anche ?? [])] } }
const REGISTRO = NORME.map((n) => ({ n, ...taglia(n) }))
const file = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? file(join(d, x.name)) : x.name.endsWith('.ts') && x.name !== 'norme.ts' ? [join(d, x.name)] : []))
const radice = join(__dirname, '../..')
// tavole.ts riporta il testo del decreto dei corrispettivi: gli atti che nomina sono quelli del decreto, non di Quadra
const sorgenti = ['src', 'scripts/genera-modelli'].flatMap((d) => { try { return file(join(radice, d)) } catch { return [] } }).filter((f) => !f.endsWith('corrispettivi/tavole.ts'))
const citati = sorgenti.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(ATTO)].map((m) => ({ f: f.slice(radice.length + 1), t: tipo(m[1]!), n: numero(m[2]!), testo: m[0] })))
const cerca = (c: { t: string; n: string }) => REGISTRO.find((r) => r.t === c.t && r.nn.includes(c.n))

describe('il registro delle norme', () => {
  it('ogni atto citato nei sorgenti è nel registro', () => {
    expect(citati.length).toBeGreaterThan(50)
    expect([...new Set(citati.filter((c) => !cerca(c)).map((c) => `${c.testo} (${c.f})`))]).toEqual([])
  })
  it('ogni atto del registro è citato da qualche parte, e una volta sola nel registro', () => {
    const usati = new Set(citati.map((c) => cerca(c)?.n.cita))
    expect(NORME.map((n) => n.cita).filter((c) => !usati.has(c))).toEqual([])
    expect(new Set(NORME.map((n) => n.cita)).size).toBe(NORME.length)
  })
  it('un atto verificato ha la fonte e una data vera; un articolo che manca è un errore', () => {
    for (const n of NORME) {
      if (n.vigente) expect(n.fonte, n.cita).toMatch(/^https:\/\/www\.normattiva\.it\//)
      for (const d of [n.vigente, ...(n.letti ?? []).map((x) => x.il)]) if (d) expect(d, n.cita).toMatch(/^\d{2}\/\d{2}\/\d{4}$/)
    }
    expect(cita('D.Lgs. 36/2023', 'art. 60')).toBe('art. 60 D.Lgs. 36/2023')
    expect(() => cita('D.Lgs. 1/1900', 'art. 1')).toThrow()
    expect(() => lettaIl('D.Lgs. 36/2023', 'art. 1')).toThrow()
  })
  it('le regole dei controlli prendono la fonte da qui; Note legali mostra tutto', () => {
    const conFonte = REGOLE_LAVORO.filter((r) => r.fonte)
    expect(conFonte.map((r) => r.id)).toEqual(['computo.ferro-diametro', 'computo.ferro-peso', 'prezzi.prezzario-scaduto', 'prezzi.prezzario-in-scadenza'])
    const html = legalNoticeHTML()
    for (const n of NORME) expect(html).toContain(`<b>${n.cita}</b>`)
    expect(html).toContain('verificata il 24/12/2026')
    expect(html).toContain('Da verificare')
  })
})
