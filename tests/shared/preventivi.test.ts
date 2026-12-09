import { describe, it, expect } from 'vitest'
import { leggiPreventivo, abbinaPreventivo, listaDaCompilareAOA, offerenteDalFoglio, somiglianza, numeroCella } from '../../src/shared/preventivi'
import type { VoceComputo } from '../../src/shared/xpwe/xpwe'

const voci: VoceComputo[] = [
  { codice: 'D.01.010', desc_short: 'Scavo di sbancamento a sezione aperta', um: 'm³', prezzo: 9.8, qty: 200 },
  { codice: 'D.01.020', desc_short: 'Fondazione stradale in misto granulare', um: 'm³', prezzo: 32.5, qty: 100 },
  { codice: 'D.01.010', desc_short: 'Scavo di sbancamento a sezione aperta', um: 'm³', prezzo: 9.8, qty: 20 },
  { codice: 'D.02.010', desc_short: 'Stesa di terreno vegetale', um: 'm²', prezzo: 24, qty: 50 },
  { codice: 'S.01', desc_short: 'Costi della sicurezza', um: 'a corpo', prezzo: 2400, qty: 1, sicurezza: true },
] as VoceComputo[]

describe('lettura del foglio', () => {
  it('riconosce le colonne anche sotto un\'intestazione libera e salta titoli e totali', () => {
    const g = [
      ['PREVENTIVO DITTA BIANCHI'], [],
      ['Art.', 'Descrizione lavori', 'U.M.', 'Q.tà', 'Prezzo unitario €', 'Importo €'],
      ['', 'OPERE STRADALI'],
      ['D.01.010', 'Scavo di sbancamento', 'mc', '220', '9,50', '2.090,00'],
      ['', 'Totale', '', '', '', '2.090,00'],
      ['', 'Fondazione in misto granulare stabilizzato', 'mc', 100, '', 3000],
    ]
    const r = leggiPreventivo(g)
    expect(r).toHaveLength(2)
    expect(r[0]).toMatchObject({ codice: 'D.01.010', prezzo: 9.5, quantita: 220, importo: 2090 })
    expect(r[1]).toMatchObject({ prezzo: 30 }) // dall'importo diviso la quantità
  })
  it('senza le colonne necessarie lo dice', () => {
    expect(() => leggiPreventivo([['a', 'b'], ['1', '2']])).toThrow(/Descrizione/)
  })
  it('numeri all\'italiana e all\'inglese', () => {
    expect(numeroCella('1.234,56')).toBe(1234.56)
    expect(numeroCella('1234.56')).toBe(1234.56)
    expect(numeroCella('€ 12,5')).toBe(12.5)
    expect(numeroCella('—')).toBeUndefined()
  })
})

describe('abbinamento alle voci', () => {
  it('prima per codice (anche scritto diversamente), poi per descrizione, il resto sono lavorazioni in più', () => {
    const e = abbinaPreventivo([
      { codice: 'd 01 010', descrizione: 'Scavo', prezzo: 9.5, riga: 1 },
      { descrizione: 'Fondazione stradale con misto granulare stabilizzato', um: 'mc', prezzo: 30, riga: 2 },
      { descrizione: 'Pulizia finale del cantiere', prezzo: 500, riga: 3 },
    ], voci)
    expect(e.prezzi).toEqual({ 'D.01.010': 9.5, 'D.01.020': 30 })
    expect(e.abbinate.map((a) => a.modo)).toEqual(['codice', 'descrizione'])
    expect(e.mancanti).toEqual(['D.02.010'])
    expect(e.extra.map((r) => r.descrizione)).toEqual(['Pulizia finale del cantiere'])
  })
  it('descrizioni troppo diverse non si abbinano: meglio un prezzo mancante che uno sbagliato', () => {
    const e = abbinaPreventivo([{ descrizione: 'Tinteggiatura pareti interne', prezzo: 8, riga: 1 }], voci)
    expect(e.prezzi).toEqual({})
    expect(somiglianza('Stesa di terreno vegetale', 'Tinteggiatura pareti interne')).toBeLessThan(0.45)
  })
  it('la sicurezza non si offre', () => {
    const e = abbinaPreventivo([{ codice: 'S.01', descrizione: 'Sicurezza', prezzo: 1, riga: 1 }], voci)
    expect(e.prezzi['S.01']).toBeUndefined()
    expect(e.mancanti).not.toContain('S.01')
  })
})

describe('la lista da compilare', () => {
  const { aoa, rigaIntestazione } = listaDaCompilareAOA(voci, { oggetto: 'Casa Rossi' })
  it('una riga per articolo, con la quantità complessiva, il prezzo vuoto e l\'importo in formula', () => {
    const righe = aoa.slice(rigaIntestazione + 1).filter((r) => typeof r[0] === 'number')
    expect(righe.map((r) => r[1])).toEqual(['D.01.010', 'D.01.020', 'D.02.010'])
    expect(righe[0][4]).toBe(220)
    expect(righe[0][5]).toBeNull()
    expect(righe[0][6]).toMatchObject({ f: expect.stringContaining('E8*F8') })
    expect(aoa.flat().join(' ')).toContain('non soggetti a offerta')
  })
  it('compilata dall\'impresa, rientra e si abbina tutta per codice', () => {
    const compilata = aoa.map((r, i) => {
      if (i === 3) return ['Impresa offerente:', 'Edil Bianchi srl', '', 'Data:', '01/12/2026']
      return typeof r[0] === 'number' ? [...r.slice(0, 5), ({ 'D.01.010': '9,00', 'D.01.020': '31', 'D.02.010': '22,50' } as Record<string, string>)[r[1] as string], ''] : r.map((c) => (c && typeof c === 'object' ? '' : c))
    })
    expect(offerenteDalFoglio(compilata)).toBe('Edil Bianchi srl')
    const e = abbinaPreventivo(leggiPreventivo(compilata), voci)
    expect(e.prezzi).toEqual({ 'D.01.010': 9, 'D.01.020': 31, 'D.02.010': 22.5 })
    expect(e.abbinate.every((a) => a.modo === 'codice')).toBe(true)
    expect(e.mancanti).toEqual([])
    expect(e.extra).toEqual([])
  })
})
