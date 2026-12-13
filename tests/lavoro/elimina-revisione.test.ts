import { describe, it, expect } from 'vitest'
import {
  nuovoLavoro, nuovoComputo, aggiungiArticolo, aggiungiVoce, chiudi, riapri, promuoviAContratto,
  eliminaRevisione, motivoNonSiElimina, type Lavoro,
} from '../../src/shared/lavoro'
import { azioniTappa, type AzioneTappa } from '../../src/tools/lavoro/azioni'

/** «Elimina revisione»: solo un computo aperto, su cui niente poggia. */
const D = '01/01/2026'
const azioni = (l: Lavoro, id: string): string[] => azioniTappa(l, id).filter((v): v is Exclude<AzioneTappa, 'sep'> => v !== 'sep').map((v) => v.comando.split(':')[1])

function conVoce(l: Lavoro, id: string): Lavoro {
  const a = aggiungiArticolo(l, id, { codice: 'A.01', descrizione: 'Scavo', um: 'm3', prezzo: 10, origine: 'prezzario' })
  return aggiungiVoce(a.lavoro, id, { articolo: a.id }).lavoro
}

describe('elimina revisione', () => {
  it('la revisione nuova, aperta, si elimina e le altre restano', () => {
    let l = nuovoLavoro()
    const r0 = nuovoComputo(l, { fase: 'PFTE', data: D }); l = conVoce(r0.lavoro, r0.id)
    l = chiudi(l, r0.id, D)
    const r1 = nuovoComputo(l, { fase: 'esecutivo', data: D, da: r0.id }); l = r1.lavoro
    expect(azioni(l, r1.id)).toContain('elimina')
    expect(azioni(l, r0.id)).not.toContain('elimina')
    const dopo = eliminaRevisione(l, r1.id)
    expect(dopo.revisioni.map((r) => r.id)).toEqual([r0.id])
    expect(dopo.revisioni[0]).toEqual(l.revisioni[0])
  })

  it('consegnata, copiata da un\'altra o diventata contratto: non si elimina', () => {
    let l = nuovoLavoro()
    const r0 = nuovoComputo(l, { fase: 'esecutivo', data: D }); l = conVoce(r0.lavoro, r0.id)
    l = chiudi(l, r0.id, D)
    expect(motivoNonSiElimina(l, r0.id)).toMatch(/consegnata/)
    l = riapri(l, r0.id)
    const r1 = nuovoComputo(l, { fase: 'esecutivo', data: D, da: r0.id }); l = r1.lavoro
    expect(motivoNonSiElimina(l, r0.id)).toMatch(/copiata/)
    expect(() => eliminaRevisione(l, r0.id)).toThrow()
    l = eliminaRevisione(l, r1.id)
    const c = promuoviAContratto(chiudi(l, r0.id, D), r0.id, { data: D, ribassoPct: 10 })
    expect(motivoNonSiElimina(c.lavoro, c.id)).toMatch(/solo le revisioni di computo/)
    expect(azioni(c.lavoro, c.id)).not.toContain('elimina')
  })

  it('il cronoprogramma che la leggeva torna alla revisione proposta', () => {
    let l = nuovoLavoro()
    const r0 = nuovoComputo(l, { fase: 'esecutivo', data: D }); l = r0.lavoro
    const r1 = nuovoComputo(l, { fase: 'esecutivo', data: D }); l = r1.lavoro
    l = { ...l, cronoprogramma: { raggruppa: 'categorie', revisione: r1.id, revisioneCosti: r0.id } as Lavoro['cronoprogramma'] }
    const dopo = eliminaRevisione(l, r1.id)
    expect(dopo.cronoprogramma?.revisione).toBeUndefined()
    expect(dopo.cronoprogramma?.revisioneCosti).toBe(r0.id)
  })
})
