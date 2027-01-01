import { describe, it, expect } from 'vitest'
import { aggiungiArticolo, aggiungiVoce, chiudi, importiRevisione, modificaVoce, nuovoComputo, nuovoLavoro, revisione, sostituisciDescrizioni, sostituisciTesto, trovaSostituzioni, type Articolo, type Lavoro } from '../../src/shared/lavoro'

const D = '01/01/2027'
function base(): { l: Lavoro; id: string; voci: string[] } {
  let l = nuovoLavoro()
  const r = nuovoComputo(l, { fase: 'esecutivo', data: D }); l = r.lavoro
  const voci: string[] = []
  const metti = (a: Partial<Articolo>, righe: string[]): void => {
    const x = aggiungiArticolo(l, r.id, { codice: 'A', descrizione: '', um: 'm2', prezzo: 10, origine: 'manuale', ...a } as Omit<Articolo, 'id'>); l = x.lavoro
    const v = aggiungiVoce(l, r.id, { articolo: x.id }); l = modificaVoce(v.lavoro, r.id, v.id, { misure: righe.map((descrizione) => ({ descrizione, l1: 2, quantita: 2 })) }); voci.push(v.id)
  }
  metti({ codice: 'A.01', descrizione: 'Intonaco piano terra', origine: 'prezzario' }, ['piano terra, cucina', 'Piano terra', 'piano primo'])
  metti({ codice: 'NP.01', descrizione: 'Posa al piano terra', estesa: 'Posa al piano terra, compreso tutto' }, ['bagno piano terra'])
  metti({ codice: 'F.01', descrizione: 'Acciaio', um: 'kg', ferro: true }, ['Ø 16 piano terra'])
  return { l, id: r.id, voci }
}

describe('trova e sostituisci', () => {
  it('testo: iniziale maiuscola, parole intere, caratteri speciali alla lettera', () => {
    expect(sostituisciTesto('Piano terra e piano terra', { cerca: 'piano terra', con: 'piano rialzato' })).toBe('Piano rialzato e piano rialzato')
    expect(sostituisciTesto('Piano terra', { cerca: 'piano', con: 'x', maiuscole: true })).toBe('Piano terra')
    expect(sostituisciTesto('pianoforte al piano, unità', { cerca: 'piano', con: 'livello', intere: true })).toBe('pianoforte al livello, unità')
    expect(sostituisciTesto('unità', { cerca: 'unit', con: 'x', intere: true })).toBe('unità')
    expect(sostituisciTesto('h (1.5)', { cerca: '(1.5)', con: '$& $1' })).toBe('h $& $1')
  })
  it('dice quali righe cambiano, e quantità e importi restano quelli', () => {
    const { l, id } = base(), o = { cerca: 'piano terra', con: 'piano rialzato' }
    expect(trovaSostituzioni(revisione(l, id), o).cambi.map((c) => [c.codice, c.riga, c.dopo])).toEqual([
      ['A.01', 0, 'piano rialzato, cucina'], ['A.01', 1, 'Piano rialzato'], ['NP.01', 0, 'bagno piano rialzato'], ['F.01', 0, 'Ø 16 piano rialzato']])
    const d = sostituisciDescrizioni(l, id, o)
    expect(revisione(d, id).articoli).toEqual(revisione(l, id).articoli)
    expect(importiRevisione(revisione(d, id))).toEqual(importiRevisione(revisione(l, id)))
    expect(revisione(d, id).voci[0]!.misure[1]!.descrizione).toBe('Piano rialzato')
  })
  it('solo le voci scelte; un articolo usato anche altrove lo dice', () => {
    const { l, id, voci } = base()
    const x = aggiungiVoce(l, id, { articolo: revisione(l, id).articoli[1]!.id }).lavoro
    const e = trovaSostituzioni(revisione(x, id), { cerca: 'piano terra', con: 'PT', voci: [voci[1]!], articoli: true })
    expect(e.cambi.map((c) => [c.dove, c.altreVoci])).toEqual([['misura', undefined], ['articolo', 1], ['estesa', 1]])
  })
  it('gli articoli di prezzario restano com\'erano, e si contano', () => {
    const { l, id } = base(), o = { cerca: 'piano terra', con: 'PT', articoli: true }
    expect(trovaSostituzioni(revisione(l, id), o).ufficiali).toBe(1)
    expect(revisione(sostituisciDescrizioni(l, id, o), id).articoli.map((a) => a.descrizione)).toEqual(['Intonaco piano terra', 'Posa al PT', 'Acciaio'])
  })
  it('ferro: il diametro non si cambia da qui', () => {
    const { l, id } = base()
    expect(trovaSostituzioni(revisione(l, id), { cerca: 'Ø 16', con: 'Ø 20' })).toMatchObject({ cambi: [], ferri: 1 })
  })
  it('una revisione chiusa non si tocca; testo vuoto non trova niente', () => {
    const { l, id } = base()
    expect(() => sostituisciDescrizioni(chiudi(l, id, D), id, { cerca: 'piano', con: 'x' })).toThrow(/chiusa/)
    expect(trovaSostituzioni(revisione(l, id), { cerca: '', con: 'x' }).cambi).toEqual([])
  })
})
