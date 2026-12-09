import { describe, it, expect } from 'vitest'
import {
  nuovoLavoro, nuovoComputo, aggiungiArticolo, aggiungiVoce, modificaVoce, revisione, chiudi, assegnaStruttura, cambiaArticoloVoci,
  type Lavoro,
} from '../../src/shared/lavoro'

/**
 * CAMBIA ARTICOLO: la voce resta dov'è, con misure, categoria e WBS; cambia solo
 * l'articolo a cui è agganciata (dell'elenco, o da fuori: si riusa se uguale).
 */
const D = '01/01/2026'
function computo(): { l: Lavoro; rev: string; v: string[]; a: string[] } {
  let l = nuovoLavoro()
  const r = nuovoComputo(l, { fase: 'esecutivo', data: D }); l = r.lavoro
  const a: string[] = [], v: string[] = []
  for (const [c, p] of [['A.01', 20], ['B.01', 50], ['C.01', 7]] as const) {
    const x = aggiungiArticolo(l, r.id, { codice: c, descrizione: `desc ${c}`, um: 'm', prezzo: p, origine: 'prezzario' }); l = x.lavoro; a.push(x.id)
    const y = aggiungiVoce(l, r.id, { articolo: x.id }); l = y.lavoro; v.push(y.id)
    l = modificaVoce(l, r.id, y.id, { misure: [{ descrizione: `misura ${c}`, l1: 2, l2: 3, quantita: 6 }] })
  }
  l = assegnaStruttura(l, r.id, [v[0]], { categoria: 'Strade', wbs: '01' })
  return { l, rev: r.id, v, a }
}

describe('cambia articolo', () => {
  it('con un articolo dell\'elenco: posto, misure, categoria e WBS restano', () => {
    const { l, rev, v, a } = computo()
    const x = cambiaArticoloVoci(l, rev, [v[0]], a[1])
    const r = revisione(x.lavoro, rev)
    expect(r.voci.map((y) => y.id)).toEqual(v)
    expect(r.voci[0]).toMatchObject({ articolo: a[1], categoria: 'Strade', wbs: '01' })
    expect(r.voci[0].misure[0]).toMatchObject({ descrizione: 'misura A.01', quantita: 6 })
    expect(x.nuovo).toBe(false)
    // l'articolo di prima resta nell'elenco
    expect(r.articoli.some((y) => y.id === a[0])).toBe(true)
  })

  it('più voci in un colpo, con un articolo che viene da fuori (entra nell\'elenco, o si riusa se uguale)', () => {
    const { l, rev, v } = computo()
    const x = cambiaArticoloVoci(l, rev, [v[0], v[2]], { codice: 'Z.09', descrizione: 'nuovo', um: 'm', prezzo: 9, origine: 'prezzario' })
    expect(x.nuovo).toBe(true)
    const r = revisione(x.lavoro, rev)
    expect([r.voci[0].articolo, r.voci[2].articolo]).toEqual([x.articolo, x.articolo])
    const y = cambiaArticoloVoci(x.lavoro, rev, [v[1]], { codice: 'Z.09', descrizione: 'nuovo', um: 'm', prezzo: 9, origine: 'prezzario' })
    expect(y.nuovo).toBe(false)
    expect(y.articolo).toBe(x.articolo)
  })

  it('non in una revisione consegnata, né con un articolo che non c\'è', () => {
    const { l, rev, v, a } = computo()
    expect(() => cambiaArticoloVoci(l, rev, [v[0]], 'art-inesistente')).toThrow()
    expect(() => cambiaArticoloVoci(chiudi(l, rev, D), rev, [v[0]], a[1])).toThrow()
  })
})
