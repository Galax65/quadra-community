import { describe, it, expect } from 'vitest'
import { aggiungiArticolo, aggiungiVoce, impostaCrono, nuovoComputo, nuovoLavoro, revisioneCosti, revisioneCrono, riepilogoPsc, type Lavoro } from '../../src/shared/lavoro'

/**
 * IL PSC CON DUE COMPUTI: il coordinatore ha il computo dei lavori del
 * progettista (spesso da XPWE) e il suo dei soli costi della sicurezza. Le
 * lavorazioni (cronoprogramma, uomini-giorno, schede proposte) vengono dal
 * primo, i costi della sicurezza dal secondo. Dati di fantasia.
 * In Documenti: tests/documenti/psc-due-computi.test.ts.
 */
const D = '10/03/2026'
function lavori(l: Lavoro): { l: Lavoro; id: string } {
  const r = nuovoComputo(l, { fase: 'esecutivo', data: D }); l = r.lavoro
  const a = aggiungiArticolo(l, r.id, { codice: 'E.01', descrizione: 'Scavo di fondazione a sezione obbligata', um: 'm3', prezzo: 30, origine: 'prezzario', incMdo: 40 }); l = a.lavoro
  l = aggiungiVoce(l, r.id, { articolo: a.id, quantita: 200, categoria: 'Opere edili' }).lavoro
  const b = aggiungiArticolo(l, r.id, { codice: 'E.02', descrizione: 'Muratura in blocchi', um: 'm2', prezzo: 60, origine: 'prezzario', incMdo: 50 }); l = b.lavoro
  l = aggiungiVoce(l, r.id, { articolo: b.id, quantita: 150, categoria: 'Opere edili' }).lavoro
  return { l, id: r.id }
}
function costi(l: Lavoro): { l: Lavoro; id: string } {
  const r = nuovoComputo(l, { fase: 'esecutivo', data: D }); l = r.lavoro
  const s = aggiungiArticolo(l, r.id, { codice: 'S.01', descrizione: 'Recinzione di cantiere con rete su basi', um: 'm', prezzo: 12, origine: 'manuale', sicurezza: true }); l = s.lavoro
  l = aggiungiVoce(l, r.id, { articolo: s.id, quantita: 100 }).lavoro
  return { l, id: r.id }
}

describe('il PSC con il computo dei lavori e quello dei costi', () => {
  it('da soli: le lavorazioni dal computo dei lavori, i costi dal computo dei soli costi della sicurezza', () => {
    const a = lavori(nuovoLavoro({ oggetto: 'Edificio di prova' }))
    const b = costi(a.l)
    expect(revisioneCrono(b.l)?.id).toBe(a.id)
    expect(revisioneCosti(b.l)?.id).toBe(b.id)
    const p = riepilogoPsc(b.l)!
    expect(p.revisione.id).toBe(a.id)
    expect(p.revisioneCosti.id).toBe(b.id)
    expect(p.costi.totale).toBe(1200)
    // l'importo dei lavori è quello delle lavorazioni, non dei costi della sicurezza
    expect(p.importoLavori).toBe(200 * 30 + 150 * 60)
  })

  it('il computo dei costi fatto per primo, i lavori importati dopo: si sceglie lo stesso bene', () => {
    const b = costi(nuovoLavoro({ oggetto: 'Edificio di prova' }))
    const a = lavori(b.l)
    const p = riepilogoPsc(a.l)!
    expect(p.revisione.id).toBe(a.id)
    expect(p.revisioneCosti.id).toBe(b.id)
  })

  it('un computo solo con lavori e sicurezza: lo stesso per tutte e due, come prima', () => {
    const a = lavori(nuovoLavoro({ oggetto: 'Edificio di prova' }))
    const s = aggiungiArticolo(a.l, a.id, { codice: 'S.01', descrizione: 'Ponteggio', um: 'm2', prezzo: 10, origine: 'manuale', sicurezza: true })
    const l = aggiungiVoce(s.lavoro, a.id, { articolo: s.id, quantita: 50 }).lavoro
    const p = riepilogoPsc(l)!
    expect(p.revisioneCosti.id).toBe(p.revisione.id)
    expect(p.costi.totale).toBe(500)
  })

  it('la scelta a mano vince', () => {
    const a = lavori(nuovoLavoro({ oggetto: 'Edificio di prova' }))
    const b = costi(a.l)
    const l = impostaCrono(b.l, { revisioneCosti: a.id })
    expect(riepilogoPsc(l)!.revisioneCosti.id).toBe(a.id)
    expect(riepilogoPsc(l)!.costi.totale).toBe(0)
  })
})
