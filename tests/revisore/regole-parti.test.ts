/** Fra le parti del lavoro: cronoprogramma, PSC, contratto. Ogni regola scatta, non scatta, e il caso limite. Dati di fantasia. */
import { describe, expect, it } from 'vitest'
import { aggiungiArticolo, aggiungiVoce, chiudi, chiudiControllo, cronoLavoro, esaminaLavoro, impostaCrono, modificaVoce, nuovoComputo, promuoviAContratto, type Lavoro } from '../../src/shared/lavoro'
import type { Cronoprogramma } from '../../src/shared/lavoro/cronoprogramma'
import { uominiGiorno } from '../../src/shared/lavoro/psc'
import { computoPulito, D } from './_lavori'

const trova = (l: Lavoro, regola: string, t = {}) => esaminaLavoro(l, { taratura: t }).aperti.filter((c) => c.regola === regola)
/** Il computo pulito, con la manodopera e un cronoprogramma. */
function conCrono(c: Partial<Cronoprogramma> = {}, q = 1000): { l: Lavoro; rev: string; voce: string } {
  const p = computoPulito()
  const l = { ...modificaVoce(p.l, p.rev, p.voce, { quantita: q }), revisioni: [] as Lavoro['revisioni'] }
  l.revisioni = modificaVoce(p.l, p.rev, p.voce, { quantita: q }).revisioni.map((r) => ({ ...r, articoli: r.articoli.map((a) => ({ ...a, incMdo: 30 })) }))
  return { l: impostaCrono(l, { inizio: '01/03/2027', costoOrario: 30, ...c }), rev: p.rev, voce: p.voce }
}
const utili = (l: Lavoro, giorniUtili: number): Lavoro => ({ ...l, contabilita: { sospensioni: [], proroghe: [], ...l.contabilita, giorniUtili } })
/** Una revisione nuova dopo la prima, con la quantità cambiata. */
const seconda = (l: Lavoro, rev: string, voce: string, q: number): Lavoro => { const c = nuovoComputo(chiudi(l, rev, D), { da: rev, fase: 'esecutivo', data: D }); return modificaVoce(c.lavoro, c.id, voce, { quantita: q }) }

describe('cronoprogramma e computo', () => {
  it('legge una revisione superata; non se segue da solo; non se quella dopo è vuota', () => {
    const { l, rev, voce } = conCrono(), due = seconda(l, rev, voce, 1200)
    const c = trova(impostaCrono(due, { revisione: rev }), 'crono.revisione-superata')
    expect(c).toEqual([expect.objectContaining({ livello: 'avviso', dove: rev, testo: expect.stringMatching(/10\.000,00 €.*12\.000,00 €/) })])
    expect(trova(due, 'crono.revisione-superata')).toEqual([])
    const vuota = nuovoComputo(chiudi(l, rev, D), { fase: 'esecutivo', data: D }).lavoro
    expect(trova(impostaCrono(vuota, { revisione: rev }), 'crono.revisione-superata')).toEqual([])
  })
  it('chiuso con una nota resta chiuso, e torna se cambia l\'importo', () => {
    const { l, rev, voce } = conCrono(), due = impostaCrono(seconda(l, rev, voce, 1200), { revisione: rev })
    const x = chiudiControllo(due, trova(due, 'crono.revisione-superata')[0]!, 'il cronoprogramma si aggiorna alla fine')
    expect(trova(x, 'crono.revisione-superata')).toEqual([])
    expect(trova(modificaVoce(x, x.revisioni[1]!.id, voce, { quantita: 1300 }), 'crono.revisione-superata')).toHaveLength(1)
  })
  it('una fase di una categoria che non c\'è più; non una fase libera; non senza cronoprogramma', () => {
    const { l } = conCrono(), fasi = cronoLavoro(l)!.righe
    const orfana = impostaCrono(l, { fasi: [{ id: 'f1', gruppo: 'Sparita' }] })
    expect(cronoLavoro(orfana)!.righe.some((x) => x.orfana)).toBe(true)
    expect(trova(orfana, 'crono.fase-senza-computo')).toHaveLength(1)
    expect(fasi.length).toBeGreaterThan(0)
    expect(trova(impostaCrono(l, { fasi: [{ id: 'f2', titolo: 'Allestimento', durataImposta: 2 }] }), 'crono.fase-senza-computo')).toEqual([])
    expect(trova(computoPulito().l, 'crono.fase-senza-computo')).toEqual([])
  })
  it('una fase senza durata fra le altre; non se le ha tutte; non se non ne ha nessuna', () => {
    const { l, rev } = conCrono()
    const a = aggiungiArticolo(l, rev, { codice: 'V.01', descrizione: 'Siepe', um: 'm', prezzo: 10, origine: 'np' })
    const due = aggiungiVoce(a.lavoro, rev, { articolo: a.id, quantita: 10, categoria: 'Verde' }).lavoro
    expect(trova(due, 'crono.fase-senza-durata')).toEqual([expect.objectContaining({ livello: 'nota', testo: expect.stringContaining('Verde') })])
    expect(trova(l, 'crono.fase-senza-durata')).toEqual([])
    const nessuna = { ...due, revisioni: due.revisioni.map((r) => ({ ...r, articoli: r.articoli.map(({ incMdo: _, ...x }) => x) })) } as Lavoro
    expect(trova(nessuna, 'crono.fase-senza-durata')).toEqual([])
  })
  it('più lungo dei giorni utili; uguale no; senza giorni utili no', () => {
    const { l } = conCrono(), g = cronoLavoro(l)!.giorniNaturali!
    expect(g).toBeGreaterThan(1)
    expect(trova(utili(l, g - 1), 'crono.oltre-i-giorni-utili')).toEqual([expect.objectContaining({ testo: expect.stringContaining(`${g} giorni naturali`) })])
    expect(trova(utili(l, g), 'crono.oltre-i-giorni-utili')).toEqual([])
    expect(trova(l, 'crono.oltre-i-giorni-utili')).toEqual([])
  })
  it('uomini-giorno lontani: oltre la soglia, non sotto, e la soglia si cambia', () => {
    const { l } = conCrono(), fase = cronoLavoro(l)!.righe[0]!.fase
    const lunga = impostaCrono(l, { fasi: [{ ...fase, durataImposta: 200, squadra: 4 }] })
    const s = uominiGiorno(lunga, cronoLavoro(lunga)!).scostamento!
    expect(s).toBeGreaterThan(1)
    expect(trova(lunga, 'psc.uomini-giorno')).toEqual([expect.objectContaining({ livello: 'nota' })])
    expect(trova(l, 'psc.uomini-giorno')).toEqual([])
    const stretta = uominiGiorno(l, cronoLavoro(l)!).scostamento!
    expect(Math.abs(stretta)).toBeLessThanOrEqual(0.3)
    expect(trova(lunga, 'psc.uomini-giorno', { spente: ['psc.uomini-giorno'] })).toEqual([])
  })
})

describe('sicurezza e contratto', () => {
  /** Lavori con 500 € di sicurezza, e il computo dei soli costi del coordinatore. */
  function dueComputi(delCoordinatore: number): Lavoro {
    const p = computoPulito()
    const a = aggiungiArticolo(p.l, p.rev, { codice: 'S.01', descrizione: 'Recinzione', um: 'm', prezzo: 10, origine: 'np', sicurezza: true })
    const l = chiudi(aggiungiVoce(a.lavoro, p.rev, { articolo: a.id, quantita: 50, categoria: 'Sicurezza' }).lavoro, p.rev, D)
    const c = nuovoComputo(l, { fase: 'esecutivo', data: D })
    const b = aggiungiArticolo(c.lavoro, c.id, { codice: 'S.01', descrizione: 'Recinzione', um: 'm', prezzo: 10, origine: 'np', sicurezza: true })
    return impostaCrono(aggiungiVoce(b.lavoro, c.id, { articolo: b.id, quantita: delCoordinatore, categoria: 'Sicurezza' }).lavoro, { revisioneCosti: c.id })
  }
  it('costi della sicurezza diversi fra PSC e computo; uguali no; un computo solo no', () => {
    expect(trova(dueComputi(80), 'psc.sicurezza-diversa')).toEqual([expect.objectContaining({ testo: expect.stringMatching(/800,00 €.*500,00 €/) })])
    expect(trova(dueComputi(50), 'psc.sicurezza-diversa')).toEqual([])
    expect(trova(computoPulito().l, 'psc.sicurezza-diversa')).toEqual([])
  })
  it('importo di contratto scritto e calcolato: oltre un euro sì, un euro no, non scritto no', () => {
    const p = computoPulito(), base = modificaVoce(p.l, p.rev, p.voce, { quantita: 100 })
    const c = promuoviAContratto(chiudi(base, p.rev, D), p.rev, { data: D, ribassoPct: 10 }).lavoro // 900 €
    const con = (importoOfferta: number | null): Lavoro => ({ ...c, contabilita: { sospensioni: [], proroghe: [], ...c.contabilita, importoOfferta } })
    expect(trova(con(950), 'contratto.importo-diverso')).toEqual([expect.objectContaining({ campo: 'contabilita.importoOfferta', testo: expect.stringMatching(/950,00 €.*900,00 €/) })])
    expect(trova(con(901), 'contratto.importo-diverso')).toEqual([])
    expect(trova(con(null), 'contratto.importo-diverso')).toEqual([])
  })
})
