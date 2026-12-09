/**
 * RIPRENDI DAL MODELLO: i codici che l'elenco prezzi non ha si cercano nei
 * prezzari, prima in quelli del lavoro. Dati inventati.
 */
import { describe, it, expect } from 'vitest'
import { articoloDaRiga, cercaCodici, ordinePrezzari } from '../../src/shared/prezzari/cerca-codici'
import type { PrezzarioDisponibile } from '../../src/shared/prezzari/archivio'
import type { PriceRow } from '../../src/tools/computo/engine/types'

const pr = (id: string): PrezzarioDisponibile => ({ id, nome: id, regione: null, anno: null, n: 0, origine: 'archivio' } as PrezzarioDisponibile)
const riga = (codice: string, prezzo = 10): PriceRow => ({ codice, desc_short: `Voce ${codice}`, um: 'm²', prezzo } as PriceRow)

describe('cerca i codici nei prezzari', () => {
  it('prima i prezzari del lavoro (l\'ultimo usato per primo), poi l\'ultimo aperto, poi gli altri', () => {
    const o = ordinePrezzari([pr('a'), pr('b'), pr('c'), pr('d')], ['c', 'b'], 'd').map((p) => p.id)
    expect(o).toEqual(['b', 'c', 'd', 'a'])
  })
  it('trova i codici (maiuscole e spazi non contano), il primo prezzario vince, si ferma quando li ha tutti', async () => {
    const caricati: string[] = []
    const dati: Record<string, PriceRow[]> = { a: [riga('43.2.SG5.01.A', 5)], b: [riga('43.2.sg5.01.a ', 9), riga('20.3.DH2.01.A')], c: [riga('X')] }
    const t = await cercaCodici(['43.2.SG5.01.A', '20.3.DH2.01.A', 'NON.CE'], [pr('a'), pr('b'), pr('c')], async (id) => { caricati.push(id); return dati[id]! })
    expect(t.get('43.2.SG5.01.A')!.riga.prezzo).toBe(5)
    expect(t.get('20.3.DH2.01.A')!.prezzario.id).toBe('b')
    expect(t.has('NON.CE')).toBe(false)
    expect(caricati).toEqual(['a', 'b', 'c'])
    const due = await cercaCodici(['X'], [pr('c'), pr('a')], async (id) => { caricati.push(id); return dati[id]! })
    expect(due.size).toBe(1)
    expect(caricati.at(-1)).toBe('c') // trovato nel primo: il secondo non si carica
  })
  it('un prezzario che non si carica si salta', async () => {
    const t = await cercaCodici(['Y'], [pr('rotto'), pr('b')], async (id) => { if (id === 'rotto') throw new Error('no'); return [riga('Y')] })
    expect(t.get('Y')!.prezzario.id).toBe('b')
  })
  it('l\'articolo come dal ＋ del pannello prezzi', () => {
    expect(articoloDaRiga({ ...riga('A1', 12.5), declaratoria: 'Estesa' } as PriceRow, 'arc:fvg')).toEqual({
      codice: 'A1', descrizione: 'Voce A1', estesa: 'Estesa', um: 'm²', prezzo: 12.5, origine: 'prezzario', prezzario: 'arc:fvg',
    })
  })
})
