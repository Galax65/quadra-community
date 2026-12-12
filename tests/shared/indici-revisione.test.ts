import { describe, expect, it } from 'vitest'
import { indiceBaseDi, indiceDelMese, indicePeriodo, indiciDeiSal, indiciInTesto, leggiIndici, meseDi } from '../../src/shared/lavoro/indici-revisione'

const T = { '2026-01': 100, '2026-02': 102, '2026-03': 104, '2026-04': 106 }

describe('indici della revisione prezzi, mese per mese', () => {
  it('legge i mesi in tutte le forme', () => {
    expect(meseDi('15/03/2026')).toBe('2026-03')
    expect(meseDi('3/2026')).toBe('2026-03')
    expect(meseDi('2026-3')).toBe('2026-03')
    expect(meseDi('marzo 2026')).toBe('2026-03')
    expect(meseDi('13/2026')).toBeNull()
  })
  it('un mese non ancora pubblicato prende il più recente prima', () => {
    expect(indiceDelMese(T, '2026-06')).toEqual({ mese: '2026-04', valore: 106 })
    expect(indiceDelMese(T, '2025-12')).toBeNull()
  })
  it("l'ISpx di un SAL di più mesi è la media del periodo, dal giorno dopo il SAL di prima", () => {
    // SAL di prima il 31/01: il periodo va da febbraio ad aprile
    const p = indicePeriodo(T, '20/04/2026', '31/01/2026')!
    expect(p.mesi.map((x) => x.mese)).toEqual(['2026-02', '2026-03', '2026-04'])
    expect(p.valore).toBe(104)
    // un SAL nello stesso mese: il mese del SAL
    expect(indicePeriodo(T, '28/03/2026', '10/03/2026')!.valore).toBe(104)
    expect(indicePeriodo(undefined, '28/03/2026')).toBeNull()
  })
  it('lo scritto a mano prevale sulla tabella; senza tabella né scritto, niente indice', () => {
    const av = [
      { id: 'a', tipo: 'sal', ordine: 1, data: '31/01/2026' },
      { id: 'b', tipo: 'sal', ordine: 2, data: '30/04/2026', indiceRevisione: 110 },
      { id: 'c', tipo: 'cre', ordine: 3, data: '30/05/2026' },
    ]
    const r = indiciDeiSal(av, T, '10/01/2026')
    expect(r.a).toMatchObject({ valore: 100, daTabella: true })
    expect(r.b).toMatchObject({ valore: 110, daTabella: false })
    expect(r.c).toBeUndefined()
    expect(indiciDeiSal(av, undefined).a).toBeNull()
  })
  it("l'ISmo dalla tabella col mese di aggiudicazione, se non scritto", () => {
    expect(indiceBaseDi({ meseAggiudicazione: '02/2026', indiciMensili: T })).toEqual({ valore: 102, daTabella: true })
    expect(indiceBaseDi({ indiceBase: 99, meseAggiudicazione: '02/2026', indiciMensili: T })).toEqual({ valore: 99, daTabella: false })
  })
  it('legge un testo incollato o un CSV, e conta le righe che non legge', () => {
    const { indici, scartate } = leggiIndici('Mese;Indice\n01/2026;103,9\n02/2026\t104,2\nmarzo 2026  1.004,5\n2026-04,105.1\nnon un indice')
    expect(indici).toEqual({ '2026-01': 103.9, '2026-02': 104.2, '2026-03': 1004.5, '2026-04': 105.1 })
    expect(scartate).toBe(2)
    expect(leggiIndici(indiciInTesto(indici)).indici).toEqual(indici)
  })
})

import { calcolaQE, normalizzaQE, risorseRevisione } from '../../src/shared/quadro-economico'
describe('le somme del quadro economico per la revisione (art. 60 c. 5 lett. a)', () => {
  it("l'accantonamento apposta più la metà degli imprevisti", () => {
    const qe = normalizzaQE({ righeB: [
      { codice: 'B1', descrizione: 'Imprevisti', tipo: 'percentuale', valore: 5, base: 'A' },
      { codice: 'B2', descrizione: 'Accantonamento per la revisione dei prezzi', tipo: 'importo', valore: 1000 },
      { codice: 'B3', descrizione: 'IVA sui lavori', tipo: 'percentuale', valore: 10, base: 'A' },
    ] })
    expect(risorseRevisione(calcolaQE(qe, 100_000))).toEqual({ accantonate: 1000, imprevisti: 2500, totale: 3500 })
  })
})
