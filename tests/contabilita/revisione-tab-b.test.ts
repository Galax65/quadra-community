/**
 * REVISIONE DEI PREZZI secondo l'Allegato II.2-bis, Tabella B (lavori):
 * SALr = SALc × 0,9 × ((ISpx − ISmo)/ISmo ∓ 0,03), con SALc COMPRESA la
 * sicurezza e il coefficiente arrotondato alla quarta cifra decimale.
 */
import { describe, it, expect } from 'vitest'
import { calcolaSals, compensazioneRevisione, salRevisionaleHTML } from '../../src/tools/contabilita/engine'
import type { Appalto, Partita, Sal } from '../../src/tools/contabilita/engine/types'

const A = (x: Partial<Appalto> = {}): Appalto => ({
  oggetto: 'Lavori', ente: { denominazione: 'Comune' }, impresa: { denominazione: 'Impresa' },
  modalita: 'misura', ivaPct: 10, revisione: { attiva: true, indiceBase: 100, descrizioneIndice: 'indice sintetico TOL' }, ...x,
})
const P: Partita[] = [
  { id: 'a', modalita: 'misura', codice: 'A.1', descrizione: 'Scavo', um: 'mc', prezzoUnitario: 10, qtyProgetto: 1000, introdottaSal: 1 },
  { id: 's', modalita: 'misura', codice: 'S.1', descrizione: 'Sicurezza', um: 'cad', prezzoUnitario: 100, qtyProgetto: 10, introdottaSal: 1, sicurezza: true },
]
const sal = (n: number, qa: number, qs: number, indice: number | null): Sal => ({ numero: n, data: `0${n}/07/2026`, righe: [{ partitaId: 'a', quantitaProgressiva: qa }, { partitaId: 's', quantitaProgressiva: qs }], indiceRevisione: indice })

describe('Tabella B', () => {
  it('la base SALc comprende gli oneri della sicurezza del periodo', () => {
    // lavori 1.000 + sicurezza 500 = 1.500; indice +5%: 1.500 × 0,9 × 0,02 = 27
    const r = calcolaSals(A(), P, [sal(1, 100, 5, 105)])[0]
    expect(r.baseRevisione).toBe(1500)
    expect(r.revisioneSal).toBe(27)
  })
  it('SALc è il maturato NEL PERIODO, non il progressivo', () => {
    const res = calcolaSals(A(), P, [sal(1, 100, 5, 105), sal(2, 150, 5, 105)])
    expect(res[1].baseRevisione).toBe(500)
    expect(res[1].revisioneSal).toBe(9)
  })
  it('il coefficiente si arrotonda alla quarta cifra decimale', () => {
    // (103,33333 − 100)/100 = 0,0333333 → 0,0333 (3,33%)
    expect(compensazioneRevisione(A(), 1000, 103.33333).variazionePct).toBe(3.33)
    // 0,033350 → 0,0334 (per eccesso dal 5)
    expect(compensazioneRevisione(A(), 1000, 103.335).variazionePct).toBe(3.34)
    // 1000 × 0,9 × (0,0334 − 0,03) = 3,06
    expect(compensazioneRevisione(A(), 1000, 103.335).importo).toBe(3.06)
  })
  it('esattamente al 3% non scatta', () => {
    expect(compensazioneRevisione(A(), 1000, 103).importo).toBe(0)
  })
})

describe('il SAL revisionale', () => {
  const html = salRevisionaleHTML(A(), P, [sal(1, 100, 5, 105), sal(2, 150, 5, 101)], 2)
  it('espone base, indici, formula e compensazione a tutto il SAL', () => {
    expect(html).toContain('SAL revisionale n. 2')
    expect(html).toContain('ISmo = 100')
    expect(html).toContain('indice sintetico TOL')
    expect(html).toContain('SALr = SALc × 0,90')
    expect(html).toContain('Allegato II.2-bis')
    expect(html).toMatch(/27,00/)
  })
  it('senza clausola attiva lo dice', () => {
    expect(() => salRevisionaleHTML(A({ revisione: undefined }), P, [sal(1, 100, 5, 105)], 1)).toThrow(/non è attiva/)
  })
})
