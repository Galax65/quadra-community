/** Predefiniti dello studio, numerazione delle commesse, tecnici e schemi di stampa. */
import { describe, expect, it } from 'vitest'
import { type Predefiniti, commessaUsata, leggiPredefiniti, proponiCommessa, schemaCommessaNo } from '../../src/shared/studio/predefiniti'
import { conTecnico, leggiTecnici, schedaDi } from '../../src/shared/studio/tecnici'
import { conSchema, leggiSchemi, schemaInUso, scriviSchemi } from '../../src/shared/stampe/schemi'
import { PREFERENZE_STAMPA_DEFAULT } from '../../src/shared/stampe/preferenze'

const memoria = (iniziale: Record<string, string> = {}) => { const m = { ...iniziale }; return { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v }, removeItem: (k: string) => { delete m[k] } } }
const D26 = new Date(2026, 5, 1), D27 = new Date(2027, 0, 8)

describe('commesse', () => {
  it('propone il numero, lo conta solo se usato, e ricomincia l\'anno dopo', () => {
    let p: Predefiniti = { commessa: '{aa}-{nnn}' }
    expect(proponiCommessa(p, D26)).toBe('26-001')
    p = commessaUsata(p, '26-001', D26)
    expect(proponiCommessa(p, D26)).toBe('26-002')
    expect(proponiCommessa(commessaUsata(p, 'scritto a mano', D26), D26)).toBe('26-002')
    expect(proponiCommessa(p, D27)).toBe('27-001')
  })
  it('senza schema non propone niente; uno schema senza numero si dice', () => {
    expect(proponiCommessa({}, D26)).toBe('')
    expect(schemaCommessaNo('LAVORO')).not.toBeNull()
    expect(schemaCommessaNo('{aaaa}.{nn}')).toBeNull()
  })
  it('dati rovinati: come se non ci fossero', () => {
    expect(leggiPredefiniti(memoria({ 'quadra:predefiniti': '{rotto' }))).toEqual({})
    expect(leggiTecnici(memoria({ 'quadra:tecnici': '{"a":1}' }))).toEqual([])
    expect(leggiSchemi(memoria({ 'quadra:schemi-stampa': '[{"id":1},null]' }))).toEqual([])
  })
})
describe('tecnici', () => {
  it('lo stesso tecnico si aggiorna, non si ripete', () => {
    const io = { nome: 'Anna Prova', codiceFiscale: '' } as never
    const uno = conTecnico([], io, 't1'), due = conTecnico(uno, { ...(io as object), ordine: 'Ingegneri' } as never, 't2')
    expect(due).toHaveLength(1)
    expect(schedaDi(due, io)?.id).toBe('t1')
  })
})
describe('schemi di stampa', () => {
  it('si salvano con un nome, si ritrovano, lo stesso nome si riscrive', () => {
    const m = memoria(), p = { ...PREFERENZE_STAMPA_DEFAULT, misure: !PREFERENZE_STAMPA_DEFAULT.misure }
    scriviSchemi(conSchema([], ' Comune ', p, 'a'), m)
    expect(schemaInUso(leggiSchemi(m), p)?.nome).toBe('Comune')
    expect(schemaInUso(leggiSchemi(m), PREFERENZE_STAMPA_DEFAULT)).toBeUndefined()
    expect(conSchema(leggiSchemi(m), 'comune', PREFERENZE_STAMPA_DEFAULT, 'b')).toMatchObject([{ id: 'a' }])
  })
})
