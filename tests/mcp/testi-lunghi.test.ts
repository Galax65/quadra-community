/**
 * Niente testi tagliati di nascosto nelle proposte (Quadra_3.3.0_da_fare, punto 1). Dati di fantasia.
 */
import { describe, expect, it } from 'vitest'
import { leggiPacchetto, tagliDi } from '../../src/shared/lavoro/proposte'

const doc = (tipo: string, valore: unknown, x: object = {}) => leggiPacchetto({ id: 'p', da: 'Prova', voci: [], documenti: [{ elaborato: 'esecutivo.generale', tipo, ...(tipo === 'risposta' ? { domanda: 'd' } : { sezione: 's' }), valore, ...x }] })

describe('1 · i testi lunghi', () => {
  it('una risposta di 6.000 caratteri arriva intera; una di 25.000 è rifiutata, dicendo campo, lunghezza e massimo', () => {
    expect(doc('risposta', 'a'.repeat(6000)).documenti![0]!.valore).toHaveLength(6000)
    expect(() => doc('risposta', 'a'.repeat(25000))).toThrow(/risposta.*25\.000.*20\.000/)
    expect(() => doc('testo', 'a'.repeat(20001))).toThrow(/testo.*20\.001.*20\.000/)
    expect(doc('documento', 'a'.repeat(60000)).documenti![0]!.valore).toHaveLength(60000)
  })
  it('una nota troppo lunga passa, e il taglio è detto', () => {
    const p = doc('risposta', 'sì', { nota: 'n'.repeat(1500) })
    expect(p.documenti![0]!.nota).toHaveLength(1000)
    expect(tagliDi(p)).toEqual([expect.stringMatching(/nota.*1\.500.*1\.000/)])
    expect(tagliDi(doc('risposta', 'sì'))).toEqual([])
  })
  it('vale per tutto quello che finisce in un documento o nel computo', () => {
    const p = (x: object) => () => leggiPacchetto({ id: 'p', da: 'Prova', voci: [], ...x })
    expect(p({ atti: [{ tipo: 'ordine', data: '01/12/2026', testo: 'a'.repeat(20001) }] })).toThrow(/testo.*20\.001/)
    expect(p({ giornale: [{ data: '01/12/2026', note: 'a'.repeat(4001) }] })).toThrow(/note.*4\.001/)
    expect(p({ voci: [{ codice: 'A.1', misure: [{ descrizione: 'a'.repeat(301), n: 1 }] }] })).toThrow(/descrizione.*301.*300/)
    expect(p({ voci: [{ codice: 'A.1', misure: Array.from({ length: 201 }, () => ({ n: 1 })) }] })).toThrow(/misure.*201.*200/)
  })
})
