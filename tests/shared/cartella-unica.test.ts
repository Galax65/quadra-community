/** Una cartella sola per lo studio (cartella-unica.js): riconoscere, creare, provare. */
import { createRequire } from 'node:module'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

interface Parte { id: string; cartella: string; cE: boolean; uguale: boolean; tieni: boolean }
const req = createRequire(import.meta.url)
const u = req(resolve(__dirname, '../../cartella-unica.js')) as {
  radiceDa(d: string): string; proposta(r: string, oggi: Record<string, { cartella: string | null; scelta: boolean }>): Parte[]
  prepara(r: string, parti: Parte[], o?: { modelliDa?: string | null }): void; prova(d: string): { che: string; ok: boolean }[]
}
const st = req(resolve(__dirname, '../../cartella-studio.js')) as { prepara(d: string): string }
let D = '', NAS = ''
beforeEach(() => { D = mkdtempSync(join(tmpdir(), 'quadra-unica-')); NAS = join(D, 'NAS'); mkdirSync(NAS) })
afterEach(() => { chmodSync(NAS, 0o755); rmSync(D, { recursive: true, force: true }) })
const niente = { studio: { cartella: null, scelta: false } }

describe('la cartella unica', () => {
  it('vuota: propone le due cartelle, e le crea', () => {
    const p = u.proposta(NAS, niente)
    expect(p.map((x) => [x.id, x.cE, x.tieni])).toEqual([['studio', false, false], ['modelli', false, false]])
    u.prepara(NAS, p); expect(readdirSync(NAS).sort()).toEqual(['Modelli', 'Studio di Quadra']) // i lavori stanno altrove: qui non nasce niente per loro
    expect(u.proposta(NAS, niente).every((x) => x.cE)).toBe(true) // il secondo computer le riconosce
  })
  it('una cartella scelta altrove si propone di tenerla, se qui non ce n\'è una', () => {
    const altrove = join(D, 'Miei modelli'); mkdirSync(altrove)
    const oggi = { modelli: { cartella: altrove, scelta: true } }
    expect(u.proposta(NAS, oggi)[1].tieni).toBe(true)
    mkdirSync(join(NAS, 'Modelli')); expect(u.proposta(NAS, oggi)[1]).toMatchObject({ tieni: false, cE: true })
  })
  it('indicata una delle due, la cartella è quella che le contiene; una «Modelli» qualunque resta lei', () => {
    mkdirSync(join(NAS, 'Modelli')); expect(u.radiceDa(join(NAS, 'Modelli'))).toBe(join(NAS, 'Modelli'))
    st.prepara(join(NAS, 'Studio di Quadra'))
    expect(u.radiceDa(join(NAS, 'Studio di Quadra'))).toBe(NAS); expect(u.radiceDa(join(NAS, 'Modelli'))).toBe(NAS)
  })
  it('i modelli si copiano, mai sopra quelli della cartella', () => {
    const miei = join(D, 'Modelli di Quadra'); mkdirSync(miei); writeFileSync(join(miei, 'Lettera.html'), 'mia'); writeFileSync(join(miei, 'altro.zip'), 'x')
    const p = u.proposta(NAS, niente).filter((x) => x.id === 'modelli')
    u.prepara(NAS, p, { modelliDa: miei }); expect(readdirSync(p[0].cartella)).toEqual(['Lettera.html'])
    writeFileSync(join(p[0].cartella, 'Lettera.html'), 'dello studio'); u.prepara(NAS, p, { modelliDa: miei })
    expect(readFileSync(join(p[0].cartella, 'Lettera.html'), 'utf8')).toBe('dello studio')
    expect(existsSync(join(miei, 'Lettera.html'))).toBe(true)
  })
  it('un disco scollegato non si ricrea', () => { const v = join(D, 'spento'); expect(() => u.prepara(v, u.proposta(v, niente))).toThrow(/non risponde/); expect(existsSync(v)).toBe(false) })
  it('la prova passa e non lascia niente; dove non si scrive lo dice', () => {
    expect(u.prova(NAS).map((x) => x.ok)).toEqual([true, true, true]); expect(readdirSync(NAS)).toEqual([])
    expect(u.prova(join(D, 'manca'))).toMatchObject([{ che: 'leggere', ok: false }])
    if (process.platform === 'win32' || process.getuid?.() === 0) return
    chmodSync(NAS, 0o555); expect(u.prova(NAS).map((x) => [x.che, x.ok])).toEqual([['leggere', true], ['scrivere', false]])
  })
})
