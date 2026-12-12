import { describe, it, expect } from 'vitest'
import { calcolaCorrispettivi, nuoviCorrispettivi, parametroP, ripartizione, spesePropostePct, type Corrispettivi } from '../../src/shared/corrispettivi/calcolo'
import { TAVOLA_Z1, TAVOLA_Z2 } from '../../src/shared/corrispettivi/tavole'
import { nuovoLavoro, nuovoComputo, aggiungiArticolo, aggiungiVoce, impostaCorrispettivi, impostaQE, qeRevisione, righeCorrispettiviQE, corrispettiviLavoro, type Lavoro } from '../../src/shared/lavoro'
import { normalizzaQE } from '../../src/shared/quadro-economico'
import { paginaCorrispettivi, corrispettiviHTML } from '../../src/tools/lavoro/corrispettivi-pagina'

/**
 * I CORRISPETTIVI (All. I.13 D.Lgs. 36/2023; D.M. 17/06/2016): CP = V·G·Q·P, le
 * regole dell'All. I.13 per fase, BIM, spese, sconto; il rimando dal QE. Dati di
 * fantasia.
 */
const r2 = (n: number): number => Math.round(n * 100) / 100

describe('le tavole', () => {
  it('Z-1 e Z-2 hanno gli ID e i codici attesi, con G e Q numerici', () => {
    expect(TAVOLA_Z1.find((o) => o.id === 'E.20')?.g).toBe(0.95)
    expect(TAVOLA_Z1.filter((o) => o.categoria === 'E').length).toBe(22)
    expect(new Set(TAVOLA_Z1.map((o) => o.id)).size).toBe(TAVOLA_Z1.length)
    expect(new Set(TAVOLA_Z2.map((p) => p.codice)).size).toBe(TAVOLA_Z2.length)
    expect(TAVOLA_Z2.find((p) => p.codice === 'QcI.12')?.q.E).toBe(0.25)
    expect(TAVOLA_Z2.find((p) => p.codice === 'QbIII.07')?.q.E).toBe(0.1)
    for (const p of TAVOLA_Z2) for (const v of Object.values(p.q)) expect(v, p.codice).toBeGreaterThan(0)
    // a scaglioni: il Q non è unico, si scrive a mano
    expect(TAVOLA_Z2.find((p) => p.codice === 'QcI.09')).toMatchObject({ q: {}, scaglioni: expect.stringMatching(/500000/) })
  })
})

describe('il calcolo', () => {
  it('P, e sotto 25.000 € resta quello di 25.000', () => {
    expect(parametroP(500_000)).toBeCloseTo(0.03 + 10 / Math.pow(500_000, 0.4), 12)
    expect(parametroP(10_000)).toBe(parametroP(25_000))
    expect(parametroP(25_000)).toBeCloseTo(0.2041, 4)
  })

  it('le spese proposte: 25% fino a 1 milione, 10% da 25, interpolate', () => {
    expect(spesePropostePct(800_000)).toBe(25)
    expect(spesePropostePct(13_000_000)).toBeCloseTo(17.5, 10)
    expect(spesePropostePct(30_000_000)).toBe(10)
  })

  it('CP = V × G × Q × P, per opera e prestazione; E, F, G, H, I', () => {
    const c: Corrispettivi = { opere: [{ id: 'a', idOpera: 'E.20', valore: 500_000 }, { id: 'b', idOpera: 'S.03', valore: 200_000 }], prestazioni: [{ codice: 'QbIII.01' }, { codice: 'QcI.12', opere: ['a'] }], bim: true, scontoPct: 10 }
    const e = calcolaCorrispettivi(c)
    const pA = parametroP(500_000), pB = parametroP(200_000)
    const gS = TAVOLA_Z1.find((o) => o.id === 'S.03')!.g
    const atteso = [r2(500_000 * 0.95 * 0.07 * pA), r2(200_000 * gS * 0.12 * pB), r2(500_000 * 0.95 * 0.25 * pA)]
    expect(e.righe.map((x) => x.compenso)).toEqual(atteso)
    const E = r2(atteso.reduce((s, x) => s + x, 0))
    expect(e.compenso).toBeCloseTo(E, 2)
    expect(e.bim).toBe(r2(e.compenso * 0.1))
    expect(e.spesePct).toBe(25)
    expect(e.spese).toBe(r2((e.compenso + e.bim) * 0.25))
    expect(e.sconto).toBe(r2((e.compenso + e.bim + e.spese) * 0.1))
    expect(e.totale).toBe(r2(e.compenso + e.bim + e.spese - e.sconto))
    expect(e.perFase.map((f) => f.fase)).toEqual(['esecutivo', 'esecuzione'])
  })

  it('una sola opera senza valore prende il totale del computo; Q mancante o a scaglioni lo dice', () => {
    const c: Corrispettivi = { ...nuoviCorrispettivi(), prestazioni: [{ codice: 'QbII.16' }, { codice: 'QcI.09' }, { codice: 'QcI.10', qManuale: 0.05 }] }
    const e = calcolaCorrispettivi(c, 300_000)
    expect(e.opere[0].v).toBe(300_000)
    expect(e.righe[0]).toMatchObject({ compenso: 0, avviso: expect.stringMatching(/non prevista/) }) // QbII.16 è solo delle strutture
    expect(e.righe[1]).toMatchObject({ compenso: 0, avviso: expect.stringMatching(/scaglioni/) })
    expect(e.righe[2].q).toBe(0.05)
    expect(e.righe[2].compenso).toBeGreaterThan(0)
  })
})

describe('le fasi secondo l\'All. I.13 art. 2', () => {
  it('preliminare e definitivo al PFTE; QbII.05 e QbII.08; esecutivo; appalto integrato', () => {
    expect(ripartizione('QbI.01', false)).toEqual([{ fase: 'pfte', quota: 1 }])
    expect(ripartizione('QbII.01', false)).toEqual([{ fase: 'pfte', quota: 1 }])
    expect(ripartizione('QbII.05', false)).toEqual([{ fase: 'esecutivo', quota: 1 }])
    expect(ripartizione('QbII.05', true)).toEqual([{ fase: 'pfte', quota: 1 }])
    expect(ripartizione('QbII.08', true)).toEqual([])
    expect(ripartizione('QbIII.07', false)).toEqual([{ fase: 'esecutivo', quota: 1 }])
    expect(ripartizione('QbIII.07', true)).toEqual([{ fase: 'pfte', quota: 0.5 }, { fase: 'esecutivo', quota: 0.5 }])
    expect(ripartizione('QbIII.01', true)).toEqual([{ fase: 'esecutivo', quota: 1 }])
    expect(ripartizione('QcI.01', false)).toEqual([{ fase: 'esecuzione', quota: 1 }])
  })
})

describe('nel lavoro e nel quadro economico', () => {
  function lavoro(): { l: Lavoro; id: string } {
    let l = nuovoLavoro({ oggetto: 'Scuola di prova' })
    const r = nuovoComputo(l, { fase: 'esecutivo', data: '01/01/2026' }); l = r.lavoro
    const a = aggiungiArticolo(l, r.id, { codice: 'A', descrizione: 'Muratura', um: 'm2', prezzo: 100, origine: 'manuale' }); l = a.lavoro
    l = aggiungiVoce(l, r.id, { articolo: a.id, quantita: 4000 }).lavoro
    return { l: impostaCorrispettivi(l, { prestazioni: [{ codice: 'QbIII.01' }, { codice: 'QcI.01' }] }), id: r.id }
  }

  it('le spese tecniche nel QE seguono i corrispettivi da sole (base CORR), con cassa e IVA', () => {
    const { l, id } = lavoro()
    const corr = corrispettiviLavoro(l)!
    expect(corr.opere[0].v).toBe(400_000)
    const righe = righeCorrispettiviQE(normalizzaQE(undefined), l.corrispettivi!)!
    const l2 = impostaQE(l, id, { ...normalizzaQE(undefined), righeB: righe })
    const t = qeRevisione(l2, l2.revisioni[0])
    expect(t.righeB.map((x) => x.codice)).toEqual(['B1', 'B2', 'B3'])
    expect(t.righeB[0].importo).toBe(corr.totale)
    expect(t.righeB[1].importo).toBe(r2(corr.totale * 0.04))
    expect(t.righeB[2].importo).toBe(r2((t.righeB[0].importo + t.righeB[1].importo) * 0.22))
    // una seconda volta non si duplica
    expect(righeCorrispettiviQE(normalizzaQE({ righeB: righe }), l.corrispettivi!)).toBeNull()
    // cambia il calcolo, il QE segue
    const l3 = impostaCorrispettivi(l2, { bim: true })
    expect(qeRevisione(l3, l3.revisioni[0]).righeB[0].importo).toBe(corrispettiviLavoro(l3)!.totale)
    expect(corrispettiviLavoro(l3)!.totale).toBeGreaterThan(corr.totale)
  })

  it('la pagina e la stampa: comandi validi, niente buchi', () => {
    const { l } = lavoro()
    const e = corrispettiviLavoro(l)!
    const h = paginaCorrispettivi(l.corrispettivi!, l.revisioni[0], e)
    expect(h).toContain('QbIII.01')
    expect(h).toContain('Porta nel quadro economico')
    const deco = (x: string): string => x.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    for (const m of h.matchAll(/on(?:change|click)="([^"]*)"/g)) expect(() => new Function(deco(m[1])), m[1]).not.toThrow()
    const s = corrispettiviHTML(l, l.corrispettivi!, e, '01/02/2026')
    expect(s).toContain('Calcolo dei corrispettivi professionali')
    expect(s).toContain('I — Corrispettivo')
    expect(s).not.toMatch(/undefined|NaN/)
  })
})
