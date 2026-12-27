import { describe, it, expect } from 'vitest'
import { calcolaCorrispettivi, nuoviCorrispettivi, parametroP, perOpera, qContabilita, ripartizione, spesePropostePct, type Corrispettivi } from '../../src/shared/corrispettivi/calcolo'
import { comandiParcelle } from '../../src/shared/corrispettivi/comandi'
import { type Parcella } from '../../src/shared/corrispettivi/parcelle'
import { TAVOLA_Z1, TAVOLA_Z2 } from '../../src/shared/corrispettivi/tavole'
import { nuovoLavoro, nuovoComputo, aggiungiArticolo, aggiungiVoce, modificaVoce, impostaQE, qeRevisione, nuovaParcella, impostaParcella, definisciParcella, riapriParcella, togliParcella, esitoParcella, parcella, righeParcellaQE, aggiornaRigaParcella, convertiCorrispettivi, chiudi, raffrontoVariante, type Lavoro } from '../../src/shared/lavoro'
import { normalizzaQE } from '../../src/shared/quadro-economico'
import { alberoLavoro } from '../../src/shared/lavoro'
import { paginaCorrispettivi, corrispettiviHTML } from '../../src/shared/lavoro/parcelle-pagina'

/**
 * I CORRISPETTIVI (All. I.13 D.Lgs. 36/2023; D.M. 17/06/2016): CP = V·G·Q·P, le
 * regole dell'All. I.13 per fase, BIM, spese, sconto; le parcelle del lavoro e il QE. Dati di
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
    // a scaglioni: il Q non è unico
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
    const c: Corrispettivi = { ...nuoviCorrispettivi(), prestazioni: [{ codice: 'QbII.16' }, { codice: 'QbI.17' }, { codice: 'QcI.10', qManuale: 0.05 }] }
    const e = calcolaCorrispettivi(c, 300_000)
    expect(e.opere[0].v).toBe(300_000)
    expect(e.righe[0]).toMatchObject({ compenso: 0, avviso: expect.stringMatching(/non prevista/) }) // QbII.16 è solo delle strutture
    expect(e.righe[1]).toMatchObject({ compenso: 0, avviso: expect.stringMatching(/scaglioni/) })
    expect(e.righe[2].q).toBe(0.05)
    expect(e.righe[2].compenso).toBeGreaterThan(0)
  })
})

describe('la contabilità dei lavori, a scaglioni', () => {
  const uno = (idOpera: string, valore: number, codice: string, x: Partial<Corrispettivi> = {}): ReturnType<typeof calcolaCorrispettivi>['righe'][number] =>
    calcolaCorrispettivi({ opere: [{ id: 'a', idOpera, valore }], prestazioni: [{ codice }], ...x }).righe[0]!
  it('fino a 500.000 € il primo Q; il limite è compreso', () => {
    expect(uno('E.20', 250_000, 'QcI.09')).toMatchObject({ q: 0.06, compenso: r2(250_000 * 0.95 * 0.06 * parametroP(250_000)) })
    expect(uno('E.20', 500_000, 'QcI.09').scaglioni).toHaveLength(1)
    expect(uno('IA.03', 40_000, 'QcI.09').q).toBe(0.045)
    expect(uno('IA.03', 40_000, 'QcI.10').q).toBe(0.035)
    expect(uno('E.20', 250_000, 'QcI.09').avviso).toBeUndefined()
  })
  it('oltre, ogni scaglione ha il suo Q; V, G e P restano quelli dell\'opera', () => {
    const P = parametroP(1_200_000)
    expect(uno('E.20', 1_200_000, 'QcI.09').compenso).toBe(r2((500_000 * 0.06 + 700_000 * 0.012) * 0.95 * P))
    expect(uno('E.20', 1_200_000, 'QcI.10').compenso).toBe(r2((500_000 * 0.045 + 700_000 * 0.09) * 0.95 * P))
    expect(uno('IA.03', 1_200_000, 'QcI.09').compenso).toBe(r2((500_000 * 0.045 + 700_000 * 0.09) * 1.15 * P))
  })
  it('lo 0,12 del D.M. 143/2013 solo a richiesta, solo per E e S, solo a misura', () => {
    expect(qContabilita('QcI.09', 'S', 1_000_000, true)!.q).toBeCloseTo(0.09, 10)
    expect(qContabilita('QcI.09', 'S', 1_000_000)!.q).toBeCloseTo(0.036, 10)
    expect(qContabilita('QcI.09', 'IA', 1_000_000, true)).toEqual(qContabilita('QcI.09', 'IA', 1_000_000))
    expect(qContabilita('QcI.10', 'E', 1_000_000, true)).toEqual(qContabilita('QcI.10', 'E', 1_000_000))
  })
  it('il Q a mano vince; il territorio non ce l\'ha', () => {
    expect(uno('E.20', 1_200_000, 'QcI.09', { prestazioni: [{ codice: 'QcI.09', qManuale: 0.05 }] })).toMatchObject({ q: 0.05 })
    expect(uno('U.01', 1_200_000, 'QcI.09')).toMatchObject({ compenso: 0, avviso: expect.stringMatching(/non prevista/) })
  })
  it('la scelta compare solo quando serve, e la stampa dice gli scaglioni', () => {
    const fai = (valore: number, x: Partial<Corrispettivi> = {}): [string, string] => {
      const n = nuovaParcella(nuovoLavoro(), { motivo: 'gara' }), l = impostaParcella(n.lavoro, n.id, { opere: [{ id: 'a', idOpera: 'E.20', valore }], prestazioni: [{ codice: 'QcI.09' }], ...x }), p = parcella(l, n.id)
      return [paginaCorrispettivi(l, p), corrispettiviHTML(l, p, esitoParcella(l, p), '01/02/2026')]
    }
    expect(fai(300_000)[0]).not.toContain('contabilita143')
    expect(fai(800_000)[0]).toContain('contabilita143')
    expect(fai(800_000)[1]).toMatch(/0,06 fino a € 500\.000,00, 0,012 sull&#39;eccedenza di € 300\.000,00/)
    expect(fai(800_000)[1]).not.toContain('D.M. 143/2013')
    expect(fai(800_000, { contabilita143: true })[1]).toContain('Q 0,12 del D.M. 143/2013')
  })
  it('la spunta dello 0,12 si accende e si spegne', () => {
    let pp: Parcella[] = [{ id: 'p', nome: 'P', motivo: 'gara', opere: [{ id: 'a', idOpera: 'E.20', valore: 800_000 }], prestazioni: [{ codice: 'QcI.09' }] }]
    const { comandi } = comandiParcelle({ parcelle: () => pp, cambia: (f) => { pp = f(pp) }, nuova: () => '', valuta: () => ({ valore: 0, spiega: '' }), conRevisioni: () => false, stampa: () => {}, render: () => {}, toast: () => {}, oggi: () => '01/01/2026' })
    comandi.lvCoSet('contabilita143', '1'); expect(pp[0]!.contabilita143).toBe(true)
    comandi.lvCoSet('contabilita143', ''); expect(pp[0]!.contabilita143).toBeUndefined()
  })
})

describe('diviso per categoria d\'opera', () => {
  const c: Corrispettivi = { opere: [{ id: 'a', idOpera: 'E.20', valore: 333_333.33 }, { id: 'b', idOpera: 'S.03', valore: 77_777.77 }, { id: 'c', idOpera: 'IA.01', valore: 25_000 }, { id: 'd', idOpera: 'IA.02', valore: 10_000 }],
    prestazioni: ['QbI.01', 'QbII.01', 'QbIII.01', 'QcI.01'].map((codice) => ({ codice, opere: ['a', 'b', 'c'] })), bim: true, scontoPct: 13.37 }
  it('le categorie sommano al centesimo; quella senza prestazioni non c\'è', () => {
    const e = calcolaCorrispettivi(c), x = perOpera(e)
    expect(x.map((q) => q.opera.idOpera)).toEqual(['E.20', 'S.03', 'IA.01'])
    for (const k of ['compenso', 'bim', 'spese', 'sconto', 'totale'] as const) expect(r2(x.reduce((s, q) => s + q[k], 0)), k).toBe(e[k])
    for (const f of e.perFase) expect(r2(x.reduce((s, q) => s + (q.perFase[f.fase] ?? 0), 0)), f.fase).toBe(f.importo)
  })
  it('l\'aliquota esclusa dall\'appalto integrato non entra nel compenso della categoria', () => {
    const e = calcolaCorrispettivi({ ...c, appaltoIntegrato: true, prestazioni: [{ codice: 'QbII.08', qManuale: 0.1 }, { codice: 'QbIII.01' }] })
    expect(r2(perOpera(e).reduce((s, q) => s + q.compenso, 0))).toBe(e.compenso)
  })
  it('senza prestazioni, o a zero: niente NaN', () => {
    expect(perOpera(calcolaCorrispettivi({ ...c, prestazioni: [] }))).toEqual([])
    expect(perOpera(calcolaCorrispettivi({ ...c, prestazioni: [{ codice: 'QbI.17' }] })).every((q) => q.totale === 0 && q.spese === 0)).toBe(true)
  })
  it('la stampa: prima tutte le prestazioni di una categoria, poi le altre, e il prospetto per categoria', () => {
    const { l: vuoto } = { l: nuovoLavoro() }
    const n = nuovaParcella(vuoto, { motivo: 'gara' }), l = impostaParcella(n.lavoro, n.id, c), p = parcella(l, n.id)
    const s = corrispettiviHTML(l, p, esitoParcella(l, p), '01/02/2026')
    const posti = ['E.20 — Edilizia', 'Compenso E.20', 'S.03 — Strutture', 'Compenso S.03', 'IA.01 — Impianti', 'Compenso IA.01', 'Compenso per categoria e fase', 'Corrispettivo per categoria', 'Prospetto generale'].map((x) => s.indexOf(x))
    expect(posti.every((x) => x > 0)).toBe(true)
    expect(posti).toEqual([...posti].sort((a, b) => a - b))
    const mano = impostaParcella(l, n.id, { importoManuale: 50_000 }), pm = parcella(mano, n.id)
    expect(corrispettiviHTML(mano, pm, esitoParcella(mano, pm), '01/02/2026')).not.toContain('Corrispettivo per categoria')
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

describe('le parcelle del lavoro', () => {
  /** Un computo di 400.000 €: 300.000 di edilizia, 100.000 di strutture. */
  function lavoro(): { l: Lavoro; id: string } {
    let l = nuovoLavoro({ oggetto: 'Scuola di prova' })
    const r = nuovoComputo(l, { fase: 'PFTE', data: '01/01/2026' }); l = r.lavoro
    const a = aggiungiArticolo(l, r.id, { codice: 'A', descrizione: 'Muratura', um: 'm2', prezzo: 100, origine: 'manuale' }); l = a.lavoro
    l = aggiungiVoce(l, r.id, { articolo: a.id, quantita: 3000, categoria: 'Edilizia' }).lavoro
    l = aggiungiVoce(l, r.id, { articolo: a.id, quantita: 1000, categoria: 'Strutture' }).lavoro
    return { l, id: r.id }
  }

  it('a base di gara: valori a mano, senza computo; più categorie d\'opera sommate', () => {
    let l = nuovoLavoro({ oggetto: 'Senza computo' })
    const n = nuovaParcella(l, { motivo: 'gara', data: '01/12/2025' }); l = n.lavoro
    expect(parcella(l, n.id).opere[0].fonte).toEqual({ da: 'mano' })
    l = impostaParcella(l, n.id, {
      opere: [{ id: 'op1', idOpera: 'E.20', valore: 350_000, fonte: { da: 'mano' } }, { id: 'op2', idOpera: 'S.03', valore: 150_000, fonte: { da: 'mano' } }, { id: 'op3', idOpera: 'IA.02', valore: 80_000, fonte: { da: 'mano' } }],
      prestazioni: [{ codice: 'QbIII.01' }],
    })
    const e = esitoParcella(l, parcella(l, n.id))
    expect(e.totaleOpere).toBe(580_000)
    expect(e.righe.length).toBe(3)
    expect(e.totale).toBeGreaterThan(0)
    // il calcolo c'è anche senza revisioni: la voce nell'albero
    const albero = alberoLavoro(l)
    expect(JSON.stringify(albero)).toContain('Corrispettivi professionali')
  })

  it('dal computo scelto, tutto o per categorie; e la scelta non segue l\'ultimo computo', () => {
    let { l, id } = lavoro()
    const n = nuovaParcella(l, { motivo: 'progetto' }); l = n.lavoro
    expect(parcella(l, n.id).opere[0].fonte).toEqual({ da: 'computo', rev: id })
    expect(esitoParcella(l, parcella(l, n.id)).opere[0].v).toBe(400_000)
    l = impostaParcella(l, n.id, { opere: [
      { id: 'op1', idOpera: 'E.20', fonte: { da: 'computo', rev: id, categorie: ['Edilizia'] } },
      { id: 'op2', idOpera: 'S.03', fonte: { da: 'computo', rev: id, categorie: ['Strutture'] } },
    ] })
    expect(esitoParcella(l, parcella(l, n.id)).opere.map((o) => o.v)).toEqual([300_000, 100_000])
    // un computo nuovo (esecutivo) non cambia la parcella legata al PFTE
    const r2c = nuovoComputo(l, { fase: 'esecutivo', data: '01/06/2026', da: id }); l = r2c.lavoro
    const v = l.revisioni.find((x) => x.id === r2c.id)!.voci[0]
    l = modificaVoce(l, r2c.id, v.id, { quantita: 9000 })
    expect(esitoParcella(l, parcella(l, n.id)).opere.map((o) => o.v)).toEqual([300_000, 100_000])
  })

  it('definita: i valori restano anche se il computo cambia; riaperta torna a seguirlo', () => {
    let { l, id } = lavoro()
    const n = nuovaParcella(l, { motivo: 'progetto' }); l = n.lavoro
    l = impostaParcella(l, n.id, { prestazioni: [{ codice: 'QbI.01' }] })
    l = definisciParcella(l, n.id, '02/02/2026')
    const prima = esitoParcella(l, parcella(l, n.id)).totale
    l = modificaVoce(l, id, l.revisioni[0].voci[0].id, { quantita: 6000 })
    expect(esitoParcella(l, parcella(l, n.id)).totale).toBe(prima)
    expect(() => impostaParcella(l, n.id, { bim: true })).toThrow(/definita/)
    expect(impostaParcella(l, n.id, { nome: 'Incarico definitivo' }).parcelle![0].nome).toBe('Incarico definitivo')
    l = riapriParcella(l, n.id)
    expect(esitoParcella(l, parcella(l, n.id)).totale).toBeGreaterThan(prima)
  })

  it('la perizia: sulla differenza fra perizia e la revisione prima', () => {
    let { l, id } = lavoro()
    const p = nuovoComputo(l, { fase: 'esecutivo', data: '01/03/2026', da: id }); l = p.lavoro
    // una «perizia» finta basta per il calcolo: tipo perizia, ordine dopo
    const base = l.revisioni.find((x) => x.id === p.id)!
    l = { ...l, revisioni: l.revisioni.map((x) => (x.id === p.id ? { ...base, tipo: 'perizia' as const, voci: base.voci.map((v, i) => (i === 0 ? { ...v, quantita: 3500 } : v)) } : x)) }
    const n = nuovaParcella(l, { motivo: 'perizia' }); l = n.lavoro
    expect(parcella(l, n.id).opere[0].fonte).toEqual({ da: 'differenza', rev: p.id })
    expect(esitoParcella(l, parcella(l, n.id)).opere[0].v).toBe(50_000)
  })

  it('nel QE: l\'importo si copia, la riga ricorda la parcella, avvisa se cambia, si aggiorna a richiesta', () => {
    let { l, id } = lavoro()
    const n = nuovaParcella(l, { motivo: 'progetto', nome: 'Incarico' }); l = n.lavoro
    l = impostaParcella(l, n.id, { prestazioni: [{ codice: 'QbIII.01' }, { codice: 'QcI.01' }] })
    const tot = esitoParcella(l, parcella(l, n.id)).totale
    const righe = righeParcellaQE(normalizzaQE(undefined), parcella(l, n.id), tot)!
    l = impostaQE(l, id, { ...normalizzaQE(undefined), righeB: righe })
    let t = qeRevisione(l, l.revisioni[0])
    expect(t.righeB.map((x) => x.codice)).toEqual(['B1', 'B2', 'B3'])
    expect(t.righeB[0]).toMatchObject({ importo: tot, parcella: n.id, parcellaNome: 'Incarico' })
    expect(t.righeB[0].parcellaOra).toBeUndefined()
    expect(t.righeB[1].importo).toBe(r2(tot * 0.04))
    expect(righeParcellaQE(normalizzaQE(l.revisioni[0].qe), parcella(l, n.id), tot)).toBeNull()
    // la parcella cambia: il QE NON cambia, ma lo dice
    l = impostaParcella(l, n.id, { bim: true })
    t = qeRevisione(l, l.revisioni[0])
    expect(t.righeB[0].importo).toBe(tot)
    const ora = esitoParcella(l, parcella(l, n.id)).totale
    expect(t.righeB[0].parcellaOra).toBe(ora)
    // aggiorna a richiesta
    l = impostaQE(l, id, aggiornaRigaParcella(l, normalizzaQE(l.revisioni[0].qe), 0))
    expect(qeRevisione(l, l.revisioni[0]).righeB[0]).toMatchObject({ importo: ora })
    expect(qeRevisione(l, l.revisioni[0]).righeB[0].parcellaOra).toBeUndefined()
    // anche a revisione chiusa il numero non si muove da solo
    l = chiudi(l, id, '03/03/2026')
    l = impostaParcella(l, n.id, { bim: false })
    expect(qeRevisione(l, l.revisioni[0]).righeB[0].importo).toBe(ora)
    // eliminata la parcella, la riga tiene l'importo senza legame
    l = togliParcella(l, n.id)
    expect(l.revisioni[0].qe!.righeB[0].parcella).toBeUndefined()
    expect(qeRevisione(l, l.revisioni[0]).righeB[0].importo).toBe(ora)
  })

  it('quadro di perizia: due parcelle, incarico e perizia, in due righe', () => {
    let { l, id } = lavoro()
    const a = nuovaParcella(l, { motivo: 'aggiudicata', nome: 'Incarico' }); l = a.lavoro
    l = impostaParcella(l, a.id, { opere: [{ id: 'op1', idOpera: 'E.20', valore: 380_000, fonte: { da: 'mano' } }], prestazioni: [{ codice: 'QcI.01' }], scontoPct: 20 })
    const b = nuovaParcella(l, { motivo: 'altro', nome: 'Perizia di variante' }); l = b.lavoro
    l = impostaParcella(l, b.id, { opere: [{ id: 'op1', idOpera: 'E.20', valore: 60_000, fonte: { da: 'mano' } }], prestazioni: [{ codice: 'QbIII.01' }] })
    let qe = normalizzaQE(undefined)
    qe = { ...qe, righeB: righeParcellaQE(qe, parcella(l, a.id), esitoParcella(l, parcella(l, a.id)).totale)! }
    qe = { ...qe, righeB: righeParcellaQE(qe, parcella(l, b.id), esitoParcella(l, parcella(l, b.id)).totale)! }
    l = impostaQE(l, id, qe)
    const t = qeRevisione(l, l.revisioni[0])
    expect(t.righeB.length).toBe(6)
    expect(t.righeB.filter((x) => x.parcella).map((x) => x.parcellaNome)).toEqual(['Incarico', 'Perizia di variante'])
    expect(t.righeB[4].base).toBe('B4')
  })

  it('i lavori di prima: il calcolo unico diventa la prima parcella, «100% di CORR» un importo preso da lei', () => {
    const { l: l0, id } = lavoro()
    const vecchio = { opere: [{ id: 'op1', idOpera: 'E.20', valore: null }], prestazioni: [{ codice: 'QbIII.01' }], cassaPct: 4, ivaPct: 22 }
    const l1 = impostaQE({ ...l0, corrispettivi: vecchio } as unknown as Lavoro, id, { righeB: [
      { codice: 'B1', descrizione: 'Spese tecniche', tipo: 'percentuale', valore: 100, base: 'CORR' },
      { codice: 'B2', descrizione: 'Cassa', tipo: 'percentuale', valore: 4, base: 'B1' },
    ] })
    const l = convertiCorrispettivi(l1)
    expect((l as unknown as { corrispettivi?: unknown }).corrispettivi).toBeUndefined()
    expect(l.parcelle!.length).toBe(1)
    expect(l.parcelle![0].opere[0].fonte).toEqual({ da: 'computo', rev: id })
    const tot = esitoParcella(l, l.parcelle![0]).totale
    expect(l.revisioni[0].qe!.righeB[0]).toMatchObject({ tipo: 'importo', valore: tot, parcella: l.parcelle![0].id })
    expect(convertiCorrispettivi(l)).toBe(l)
  })

  it('il corrispettivo scritto a mano vale lui, con lo sconto; il calcolo resta per confronto', () => {
    let { l } = lavoro()
    const n = nuovaParcella(l, { motivo: 'gara' }); l = n.lavoro
    l = impostaParcella(l, n.id, { importoManuale: 42_000, scontoPct: 25, prestazioni: [{ codice: 'QbIII.01' }], opere: [{ id: 'op1', idOpera: 'E.20', valore: 300_000, fonte: { da: 'mano' } }] })
    const e = esitoParcella(l, parcella(l, n.id))
    expect(e).toMatchObject({ manuale: 42_000, sconto: 10_500, totale: 31_500 })
    expect(e.calcolato).toBeGreaterThan(0)
    // senza opere e prestazioni: nessun avviso sulle opere senza valore
    l = impostaParcella(l, n.id, { prestazioni: [], opere: [{ id: 'op1', idOpera: 'E.20', valore: null, fonte: { da: 'mano' } }] })
    expect(esitoParcella(l, parcella(l, n.id)).avvisi).toEqual([])
    const h = paginaCorrispettivi(l, parcella(l, n.id))
    expect(h).toContain('Calcolo dettagliato, per confronto')
    expect(corrispettiviHTML(l, parcella(l, n.id), esitoParcella(l, parcella(l, n.id)), '01/01/2026')).toContain('Corrispettivo scritto a mano')
  })

  it('la variante: QcI.07 sul raffronto in valore assoluto, QcI.08 sulle voci a nuovo prezzo', () => {
    let { l, id } = lavoro() // 3000 m2 edilizia, 1000 strutture, a 100 €
    const p = nuovoComputo(l, { fase: 'esecutivo', data: '01/03/2026', da: id }); l = p.lavoro
    const base = l.revisioni.find((x) => x.id === p.id)!
    const np = { id: 'np1', codice: 'NP.01', descrizione: 'Nuova lavorazione', um: 'm2', prezzo: 50, origine: 'np' as const }
    // edilizia −500 m2 (−50.000), strutture +200 m2 (+20.000), un NP di 100 m2 in edilizia (+5.000)
    const perizia = { ...base, tipo: 'perizia' as const, articoli: [...base.articoli, np],
      voci: [...base.voci.map((v, i) => ({ ...v, quantita: i === 0 ? 2500 : 1200 })), { ...base.voci[0], id: 'vnp', articolo: 'np1', quantita: 100 }] }
    l = { ...l, revisioni: l.revisioni.map((x) => (x.id === p.id ? perizia : x)) }
    const rf = raffrontoVariante(perizia, l.revisioni[0])
    expect(rf).toEqual({ differenza: -25_000, raffronto: 50_000 + 20_000 + 5_000, nuoviPrezzi: 5_000 })
    expect(raffrontoVariante(perizia, l.revisioni[0], ['Strutture'])).toEqual({ differenza: 20_000, raffronto: 20_000, nuoviPrezzi: 0 })
    const n = nuovaParcella(l, { motivo: 'perizia' }); l = n.lavoro
    l = impostaParcella(l, n.id, { prestazioni: [{ codice: 'QcI.07' }, { codice: 'QcI.08' }] })
    const e = esitoParcella(l, parcella(l, n.id))
    expect(e.righe.map((r) => [r.codice, r.v])).toEqual([['QcI.07', 75_000], ['QcI.08', 5_000]])
    expect(e.righe[0].compenso).toBeGreaterThan(0)
    // definita: anche i V delle prestazioni restano
    l = definisciParcella(l, n.id, '05/03/2026')
    expect(esitoParcella(l, parcella(l, n.id)).righe.map((r) => r.v)).toEqual([75_000, 5_000])
  })

  it('le prestazioni in colonne: una per opera, con la casella di ciascuna', () => {
    let { l, id } = lavoro()
    const n = nuovaParcella(l, { motivo: 'progetto' }); l = n.lavoro
    l = impostaParcella(l, n.id, {
      opere: [{ id: 'op1', idOpera: 'E.20', fonte: { da: 'computo', rev: id, categorie: ['Edilizia'] } }, { id: 'op2', idOpera: 'S.03', fonte: { da: 'computo', rev: id, categorie: ['Strutture'] } }],
      prestazioni: [{ codice: 'QbIII.01', opere: ['op2'] }],
    })
    const h = paginaCorrispettivi(l, parcella(l, n.id))
    expect(h).toContain("lvCoCella(&#39;QbIII.01&#39;,&#39;op1&#39;,this.checked)")
    expect(h).toMatch(/<th class="lv-ct-n"[^>]*>E\.20/)
    expect(h).toMatch(/<th class="lv-ct-n"[^>]*>S\.03/)
    expect(esitoParcella(l, parcella(l, n.id)).righe.map((r) => r.idOpera)).toEqual(['S.03'])
  })

  it('la pagina e la stampa: comandi validi, niente buchi', () => {
    let { l } = lavoro()
    expect(paginaCorrispettivi(l, null)).toContain('Parcella nuova')
    const n = nuovaParcella(l, { motivo: 'progetto' }); l = n.lavoro
    l = impostaParcella(l, n.id, { prestazioni: [{ codice: 'QbIII.01' }] })
    const p = parcella(l, n.id)
    const h = paginaCorrispettivi(l, p)
    expect(h).toContain('QbIII.01')
    expect(h).toContain('Porta nel quadro economico')
    expect(h).toContain('Valore da')
    const deco = (x: string): string => x.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    for (const m of h.matchAll(/on(?:change|click)="([^"]*)"/g)) expect(() => new Function(deco(m[1])), m[1]).not.toThrow()
    expect(definisciParcella(l, n.id, '01/01/2026')).toBeTruthy()
    expect(paginaCorrispettivi(definisciParcella(l, n.id, '01/01/2026'), parcella(definisciParcella(l, n.id, '01/01/2026'), n.id))).toContain('<fieldset class="lv-co__corpo" disabled')
    const s = corrispettiviHTML(l, p, esitoParcella(l, p), '01/02/2026')
    expect(s).toContain('Calcolo dei corrispettivi professionali')
    expect(s).toContain('I — Corrispettivo')
    expect(s).not.toMatch(/undefined|NaN/)
  })
})
