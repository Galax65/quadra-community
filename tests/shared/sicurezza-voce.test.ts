import { describe, expect, it } from 'vitest'
import { aggiungiArticolo, aggiungiVoce, diSicurezza, importiRevisione, modificaVoce, nuovoComputo, nuovoLavoro, revisione } from '../../src/shared/lavoro'

describe('la sicurezza è della voce', () => {
  const lavoro = () => {
    let l = nuovoLavoro()
    const r = nuovoComputo(l, { fase: 'PFTE', data: '01/12/2026' }); l = r.lavoro
    const a = aggiungiArticolo(l, r.id, { codice: 'S.01', descrizione: 'Recinzione di cantiere', um: 'm', prezzo: 10, origine: 'manuale' }); l = a.lavoro
    const v1 = aggiungiVoce(l, r.id, { articolo: a.id, quantita: 10 }); l = v1.lavoro
    const v2 = aggiungiVoce(l, r.id, { articolo: a.id, quantita: 5 }); l = v2.lavoro
    return { l, r: r.id, v1: v1.id, v2: v2.id }
  }
  it('una voce va nella sicurezza, l\'altra con lo stesso articolo resta lavori', () => {
    const x = lavoro()
    const l = modificaVoce(x.l, x.r, x.v1, { sicurezza: true })
    expect(importiRevisione(revisione(l, x.r))).toEqual({ lavori: 50, sicurezza: 100, totale: 150 })
  })
  it('la voce che tace segue l\'articolo; quella che dice no vince', () => {
    expect(diSicurezza({}, { sicurezza: true })).toBe(true)
    expect(diSicurezza({ sicurezza: false }, { sicurezza: true })).toBe(false)
    expect(diSicurezza(undefined, {})).toBe(false)
  })
})

describe('XPWE: la sicurezza della voce torna uguale', () => {
  it('due voci con lo stesso articolo, una sola di sicurezza', async () => {
    const { caricaVoci } = await import('../../src/shared/lavoro')
    let l = nuovoLavoro()
    const r = nuovoComputo(l, { fase: 'PFTE', data: '01/12/2026' }); l = r.lavoro
    const art = { codice: 'S.01', descrizione: 'Recinzione', um: 'm', prezzo: 10, origine: 'prezzario' as const }
    l = caricaVoci(l, r.id, [
      { articolo: art, voce: { misure: [], quantita: 10 } },
      { articolo: { ...art, sicurezza: true }, voce: { misure: [], quantita: 5 } },
    ])
    const rv = revisione(l, r.id)
    expect(rv.articoli).toHaveLength(1)
    expect(importiRevisione(rv)).toEqual({ lavori: 100, sicurezza: 50, totale: 150 })
  })
})
