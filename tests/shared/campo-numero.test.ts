/**
 * Il ribasso del 5,086% diventato 5086%: un certificato di pagamento con milioni di euro di segno
 * sbagliato. E «100.000» diventato 100 su un computer in inglese: una parcella da 12.237,76 € scesa a
 * 7.432,97 €. Quadra mostra i numeri all'italiana, e così li legge, qualunque sia la lingua del sistema.
 */
import { afterEach, describe, it, expect, vi } from 'vitest'
import { leggiNumeroCampo, leggiNumeroTesto } from '../../src/shared/campo-numero'

const casi: [string, number | null][] = [
  // tre cifre dopo un separatore solo: il caso ambiguo
  ['100.000', 100000], ['5.086', 5086], ['5,086', 5.086], ['12,345', 12.345], ['-1.234', -1234],
  // uno zero davanti non apre le migliaia
  ['0.125', 0.125], ['-0.125', -0.125], ['0,125', 0.125], ['10.125', 10125],
  ['1.234,56', 1234.56], ['102.843,01', 102843.01], ['1.250.000', 1250000],
  // una o due cifre: è il decimale, anche col punto
  ['4,5', 4.5], ['123.45', 123.45], ['0,5', 0.5],
  // due separatori diversi: l'ultimo è il decimale
  ['1,234.56', 1234.56], ['', null], ['abc', null],
]

describe('numero scritto in un campo', () => {
  afterEach(() => vi.unstubAllGlobals())
  it.each(casi)('«%s» → %s', (testo, atteso) => { expect(leggiNumeroTesto(testo)).toBe(atteso) })
  it.each(['en-US', 'de-CH', 'it-IT'])('la lingua del computer non conta: %s', (lingua) => {
    const Vero = Intl.NumberFormat
    vi.stubGlobal('Intl', { ...Intl, NumberFormat: function (l?: string, o?: Intl.NumberFormatOptions) { return new Vero(l ?? lingua, o) } })
    for (const [testo, atteso] of casi) expect(leggiNumeroTesto(testo), testo).toBe(atteso)
  })
})

describe('campo numerico (la quota % di un lavoro a corpo)', () => {
  it('il valore arriva col punto decimale, anche con tre cifre', () => {
    expect(leggiNumeroCampo('33.333')).toBe(33.333)
    expect(leggiNumeroCampo('12.5')).toBe(12.5)
    expect(leggiNumeroCampo('100')).toBe(100)
  })
  it('scritto con la virgola, vuoto o sbagliato', () => {
    expect(leggiNumeroCampo('33,333')).toBe(33.333)
    expect(leggiNumeroCampo('')).toBeNull()
    expect(leggiNumeroCampo('abc')).toBeNull()
  })
})
