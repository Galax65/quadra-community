/** I dati dello studio fra questo computer e la cartella condivisa (memoria-studio/allinea.ts): niente si perde. */
import { describe, expect, it } from 'vitest'
import { allinea, canonico, improntaElemento } from '../../src/shared/memoria-studio/allinea'
import { parteDi } from '../../src/shared/memoria-studio'

const LIB = parteDi('libreria-voci')!, AZ = parteDi('azienda')!, CAT = parteDi('categorie')!
const v = (id: string, prezzo = 1): { id: string; prezzo: number } => ({ id, prezzo })
const base = (x: { id: string }[]) => allinea(LIB, x, x, null).base

describe('allinea: il primo giro', () => {
  it('cartella vuota: ci va tutto, e qui non cambia niente', () => {
    const e = allinea(LIB, [v('a'), v('b')], undefined, null)
    expect(e).toMatchObject({ valore: [v('a'), v('b')], cambiatoMio: false, cambiatoSuo: true, daParte: [] })
  })
  it('computer nuovo: arriva tutto dalla cartella', () => {
    expect(allinea(LIB, null, [v('a')], null)).toMatchObject({ valore: [v('a')], cambiatoMio: true, cambiatoSuo: false })
  })
  it('due studi che si uniscono: restano le voci di tutti, e sullo stesso campo vale la cartella col nostro da parte', () => {
    expect((allinea(LIB, [v('a')], [v('b')], null).valore as { id: string }[]).map((x) => x.id)).toEqual(['a', 'b'])
    const e = allinea(AZ, { name: 'Mio', piva: '1' }, { name: 'Dello studio' }, null)
    expect(e.valore).toEqual({ name: 'Dello studio', piva: '1' })
    expect(e.daParte).toEqual([{ chiave: 'name', mio: 'Mio', suo: 'Dello studio' }])
  })
  it('niente da nessuna parte: non si scrive niente', () => {
    expect(allinea(LIB, null, undefined, null)).toMatchObject({ cambiatoMio: false, cambiatoSuo: false })
  })
})
describe('allinea: poi', () => {
  const prima = [v('a'), v('b'), v('c')]
  it('chi aggiunge e chi toglie, da due parti insieme', () => {
    const e = allinea(LIB, [v('a'), v('b'), v('mia')], [v('a'), v('c'), v('sua')], base(prima))
    expect((e.valore as { id: string }[]).map((x) => x.id).sort()).toEqual(['a', 'mia', 'sua'])
    expect(e.daParte).toEqual([])
  })
  it('tolto da uno ma cambiato dall\'altro: resta, da tutte e due le parti', () => {
    expect((allinea(LIB, [v('a'), v('b')], [v('a'), v('b'), v('c', 9)], base(prima)).valore as unknown[])).toContainEqual(v('c', 9))
    expect((allinea(LIB, [v('a'), v('b'), v('c', 9)], [v('a'), v('b')], base(prima)).valore as unknown[])).toContainEqual(v('c', 9))
  })
  it('cambiato da uno solo: vale quello', () => {
    expect(allinea(LIB, [v('a', 5), v('b'), v('c')], prima, base(prima))).toMatchObject({ cambiatoMio: false, cambiatoSuo: true, daParte: [] })
    expect(allinea(LIB, prima, [v('a', 5), v('b'), v('c')], base(prima))).toMatchObject({ cambiatoMio: true, cambiatoSuo: false, daParte: [] })
  })
  it('cambiato da tutti e due: resta quello della cartella, il nostro si mette da parte', () => {
    const e = allinea(LIB, [v('a', 5)], [v('a', 7)], base([v('a')]))
    expect(e.valore).toEqual([v('a', 7)])
    expect(e.daParte).toEqual([{ chiave: 'a', mio: v('a', 5), suo: v('a', 7) }])
  })
  it('un file sparito non è una cancellazione: si riscrive', () => {
    expect(allinea(LIB, prima, undefined, base(prima))).toMatchObject({ valore: prima, cambiatoMio: false, cambiatoSuo: true })
  })
  it('il secondo giro non trova più niente da fare, anche con l\'ordine diverso', () => {
    const e = allinea(LIB, [v('b'), v('a')], [v('a'), v('b')], null)
    expect(e).toMatchObject({ cambiatoMio: false, cambiatoSuo: false })
    expect(allinea(LIB, e.valore, e.valore, e.base)).toMatchObject({ cambiatoMio: false, cambiatoSuo: false, daParte: [] })
  })
  it('il vocabolario si confronta nome per nome, dentro i suoi elenchi', () => {
    const b = allinea(CAT, { sp: ['A', 'B'], cat: ['X'] }, { sp: ['A', 'B'], cat: ['X'] }, null).base
    const e = allinea(CAT, { sp: ['A', 'B', 'mio'], cat: [] }, { sp: ['B', 'suo'], cat: ['X'], sb: ['n'] }, b)
    expect(e.valore).toEqual({ sp: ['B', 'mio', 'suo'], cat: [], sb: ['n'] })
  })
  it('un id che si chiama come un campo degli oggetti non confonde', () => {
    expect(allinea(LIB, [v('constructor')], [], {}).valore).toEqual([v('constructor')])
  })
})
it('l\'impronta non dipende dall\'ordine dei campi', () => {
  expect(canonico({ b: 1, a: [2, { d: undefined, c: 3 }] })).toBe('{"a":[2,{"c":3}],"b":1}')
  expect(improntaElemento({ a: 1, b: 2 })).toBe(improntaElemento({ b: 2, a: 1 }))
  expect(improntaElemento({ a: 1 })).not.toBe(improntaElemento({ a: 2 }))
})
