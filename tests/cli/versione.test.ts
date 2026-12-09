import { describe, it, expect } from 'vitest'
// @ts-expect-error — modulo .mjs degli script, senza tipi
import { bumpVer, eRc } from '../../scripts/versione.mjs'

/** La numerazione: sviluppo 0.x.y, poi 1.0.0-rc.N, poi 1.0.0 (scripts/versione.mjs). */
describe('numero di versione', () => {
  it('sviluppo: minor e patch come sempre', () => {
    expect(bumpVer('0.31.0', 'minor')).toBe('0.32.0')
    expect(bumpVer('0.31.0', 'patch')).toBe('0.31.1')
    expect(bumpVer('0.31.4', 'major')).toBe('1.0.0')
  })
  it('rc: dalla 0.x alla 1.0.0-rc.1, poi rc.2, rc.3…', () => {
    expect(bumpVer('0.31.0', 'rc')).toBe('1.0.0-rc.1')
    expect(bumpVer('1.0.0-rc.1', 'rc')).toBe('1.0.0-rc.2')
    expect(bumpVer('1.0.0-rc.9', 'rc')).toBe('1.0.0-rc.10')
  })
  it('finale: la rc diventa la versione stabile', () => {
    expect(bumpVer('1.0.0-rc.3', 'finale')).toBe('1.0.0')
  })
  it('errori: finale fuori da una rc, minor/patch durante la rc, tipo sconosciuto', () => {
    expect(() => bumpVer('0.31.0', 'finale')).toThrow()
    expect(() => bumpVer('1.0.0-rc.2', 'minor')).toThrow()
    expect(() => bumpVer('1.0.0-rc.2', 'patch')).toThrow()
    expect(() => bumpVer('0.31.0', 'boh')).toThrow()
    expect(() => bumpVer('versione', 'patch')).toThrow()
  })
  it('eRc riconosce la release candidate', () => {
    expect(eRc('1.0.0-rc.1')).toBe(true)
    expect(eRc('0.31.0')).toBe(false)
  })
})
