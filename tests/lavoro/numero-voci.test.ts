/** Il numero d'ordine delle voci (src/shared/lavoro/numero-voci.ts). Dati di fantasia. */
import { describe, expect, it } from 'vitest'
import { numeriVoci, nuovoComputo, nuovoLavoro, revisione, type Revisione } from '../../src/shared/lavoro'
import { vociRevisione } from '../../scripts/mcp/lettura'
import { vociVisibili } from '../../src/tools/lavoro/schermata'

function rev(): Revisione {
  const c = nuovoComputo(nuovoLavoro({ oggetto: 'Prova' }), { fase: 'esecutivo', data: '01/12/2026' })
  const r = revisione(c.lavoro, c.id)
  const voce = (id: string, categoria: string) => ({ id, articolo: 'a', misure: [], quantita: 1, categoria })
  return { ...r, articoli: [{ id: 'a', codice: 'A.01', descrizione: 'Scavo', um: 'm³', prezzo: 20, origine: 'prezzario' }],
    voci: [voce('v1', 'Scavi'), voce('v2', 'Opere'), voce('v3', 'Scavi')] } as unknown as Revisione
}

describe('numeriVoci', () => {
  it('la stessa tariffa in più voci: ognuna ha il suo numero, secondo l\'ordine', () => {
    expect([...numeriVoci(rev(), 'manuale')]).toEqual([['v1', 1], ['v2', 2], ['v3', 3]])
    expect([...numeriVoci(rev(), 'categorie')]).toEqual([['v1', 1], ['v3', 2], ['v2', 3]])
  })
  it('è il numero della griglia, anche durante una ricerca, e quello che legge l\'assistente', () => {
    const r = rev()
    const vista = { q: 'opere', ordine: 'categorie' as const, aperte: new Set<string>(), chiuse: new Set<string>() }
    expect(vociVisibili(r, vista).map((x) => [x.voce.id, x.n])).toEqual([['v2', 3]])
    expect(vociVisibili(r, { ...vista, q: '' }).map((x) => x.n)).toEqual([1, 2, 3])
    expect(vociRevisione(r).map((v) => [v.id, v.numero, v.numeroManuale])).toEqual([['v1', 1, undefined], ['v2', 3, 2], ['v3', 2, 3]])
  })
})
