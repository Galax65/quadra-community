import { describe, it, expect } from 'vitest'
import { calcolaQE, inserisciRighe, integraRighe, normalizzaQE, righeBTipiche, righeDifferenza, righeIvaPerCategoria, basiDisponibili, togliRiga, type QuadroEconomico } from '../../src/shared/quadro-economico'
import { paginaQE } from '../../src/tools/lavoro/progetto-pagine'
import { nuovoLavoro, nuovoComputo, impostaQE } from '../../src/shared/lavoro'

/**
 * IL QUADRO ECONOMICO: righe libere, il TOTALE FISSO e le righe PER DIFFERENZA
 * (imprevisti e arrotondamenti prende quello che manca), la rinumerazione, il
 * controllo dell'IVA, le righe predisposte e la cancellazione. Dati di fantasia.
 */
const libere: QuadroEconomico = { righeB: [
  { codice: 'B1', descrizione: 'IVA sui lavori', tipo: 'percentuale', valore: 10, base: 'A' },
  { codice: 'B2', descrizione: 'Relazione geologica', tipo: 'importo', valore: 3_500 },
  { codice: 'B3', descrizione: 'Rilievi topografici', tipo: 'importo', valore: 2_200 },
  { codice: 'B4', descrizione: 'Allacciamenti ai pubblici servizi', tipo: 'importo', valore: 4_000 },
] }

describe('le righe libere', () => {
  it('ogni riga, con la descrizione che si vuole, entra nel totale', () => {
    const t = calcolaQE(libere, 100_000)
    expect(t.righeB.map((r) => r.importo)).toEqual([10_000, 3_500, 2_200, 4_000])
    expect(t.b).toBe(19_700)
    expect(t.totale).toBe(119_700)
    expect(t.totaleFisso).toBeUndefined()
  })
})

describe('il totale fisso e la riga per differenza', () => {
  const conDiff = (fisso: number | null): QuadroEconomico => normalizzaQE({ ...libere, totaleFisso: fisso, righeB: integraRighe(libere.righeB, righeDifferenza()) })

  it('imprevisti e arrotondamenti: una riga sola, quello che resta, senza arrotondare', () => {
    const t = calcolaQE(conDiff(125_037.45), 100_000)
    expect(t.righeB.at(-1)).toMatchObject({ descrizione: 'Imprevisti e arrotondamenti', importo: 5_337.45 })
    expect(t.totale).toBe(125_037.45)
    expect(t.scarto).toBe(0)
    expect(t.righeB.at(-1)!.avviso).toBeUndefined() // 5,3% dei lavori: va bene
  })

  it('fuori dal 5–10% dei lavori lo dice; se il totale non basta lo dice', () => {
    expect(calcolaQE(conDiff(121_000), 100_000).righeB.at(-1)!.avviso).toMatch(/1,3% dei lavori.*5% e il 10%/)
    expect(calcolaQE(conDiff(140_000), 100_000).righeB.at(-1)!.avviso).toMatch(/20,3% dei lavori/)
    const t = calcolaQE(conDiff(118_000), 100_000)
    expect(t.righeB.at(-1)!.importo).toBe(-1_700)
    expect(t.righeB.at(-1)!.avviso).toMatch(/non basta.*1\.700,00/)
  })

  it('una sola riga per differenza; senza totale fisso vale zero e lo dice; senza riga si vede lo scarto', () => {
    const due = normalizzaQE({ totaleFisso: 130_000, righeB: [...righeDifferenza(), { codice: 'X', descrizione: 'Altro', tipo: 'differenza', valore: 0 }] })
    const t = calcolaQE(due, 100_000)
    expect(t.righeB.map((r) => r.importo)).toEqual([30_000, 0])
    expect(t.righeB[1].avviso).toMatch(/una sola/)
    expect(calcolaQE(conDiff(null), 100_000).righeB.at(-1)).toMatchObject({ importo: 0, avviso: expect.stringMatching(/manca il totale fisso/) })
    expect(calcolaQE(normalizzaQE({ ...libere, totaleFisso: 120_000 }), 100_000).scarto).toBe(-300)
  })

  it('la riga per differenza non fa da base, e non compare fra le basi', () => {
    const q = normalizzaQE({ totaleFisso: 130_000, righeB: [...righeDifferenza(), { codice: 'B2', descrizione: 'IVA sugli imprevisti', tipo: 'percentuale', valore: 10, base: 'B1' }] })
    expect(calcolaQE(q, 100_000).righeB[1].avviso).toMatch(/per differenza/)
    expect(basiDisponibili(q, 2).map((b) => b.valore)).not.toContain('B1')
  })

  it('le righe nuove vanno prima della riga per differenza', () => {
    const q = conDiff(125_000)
    const r = inserisciRighe(q.righeB, [{ codice: 'N1', descrizione: 'Collaudo', tipo: 'importo', valore: 1_000 }])
    expect(r.map((x) => `${x.codice} ${x.descrizione}`)).toEqual(['B1 IVA sui lavori', 'B2 Relazione geologica', 'B3 Rilievi topografici', 'B4 Allacciamenti ai pubblici servizi', 'B5 Collaudo', 'B6 Imprevisti e arrotondamenti'])
    expect(calcolaQE({ ...q, righeB: r }, 100_000).righeB.at(-1)!.importo).toBe(4_300)
  })
})

describe('i codici, le righe predisposte, le cancellazioni', () => {
  it('i codici si rinumerano nell\'ordine e i rimandi li seguono', () => {
    const q = normalizzaQE({ righeB: [
      { codice: 'B3', descrizione: 'Spese tecniche', tipo: 'importo', valore: 1000 },
      { codice: 'B7', descrizione: 'Cassa', tipo: 'percentuale', valore: 4, base: 'B3' },
      { codice: 'B1', descrizione: 'IVA sulle spese', tipo: 'percentuale', valore: 22, base: 'B3+B7' },
    ] })
    expect(q.righeB.map((r) => `${r.codice} ${r.base ?? ''}`)).toEqual(['B1 ', 'B2 B1', 'B3 B1+B2'])
    expect(calcolaQE(q, 0).righeB[2].importo).toBe(228.8)
  })

  it('togliendo una riga, via i rimandi a lei, e le righe che vivevano solo di lei', () => {
    const r = normalizzaQE({ righeB: [
      { codice: 'B1', descrizione: 'IVA sui lavori', tipo: 'percentuale', valore: 10, base: 'A' },
      { codice: 'B2', descrizione: 'Spese tecniche', tipo: 'importo', valore: 1000 },
      { codice: 'B3', descrizione: 'Cassa', tipo: 'percentuale', valore: 4, base: 'B2' },
      { codice: 'B4', descrizione: 'IVA sulle spese tecniche', tipo: 'percentuale', valore: 22, base: 'B2+B3' },
      { codice: 'B5', descrizione: 'Rilievi', tipo: 'importo', valore: 500 },
      { codice: 'B6', descrizione: 'IVA sui rilievi', tipo: 'percentuale', valore: 22, base: 'B5+B2' },
    ] }).righeB
    const x = togliRiga(r, 1)
    expect(x.tolte).toEqual(['Spese tecniche', 'Cassa', 'IVA sulle spese tecniche'])
    expect(x.righe.map((y) => `${y.codice} ${y.descrizione} ${y.base ?? ''}`)).toEqual(['B1 IVA sui lavori A', 'B2 Rilievi ', 'B3 IVA sui rilievi B2'])
    expect(calcolaQE({ righeB: x.righe }, 1000).avvisi).toEqual([])
  })

  it('le righe tipiche rifanno quelle che ci sono già (l\'importo scritto resta), non le raddoppiano', () => {
    const q = normalizzaQE({ righeB: [
      { codice: 'B1', descrizione: 'Spese tecniche (progettazione, direzione lavori, sicurezza)', tipo: 'importo', valore: 8000 },
      { codice: 'B2', descrizione: 'Rilievi', tipo: 'importo', valore: 500 },
    ] })
    const una = integraRighe(q.righeB, righeBTipiche())
    const due = integraRighe(una, righeBTipiche())
    expect(due).toEqual(una)
    expect(una.filter((r) => /^Spese tecniche/.test(r.descrizione))).toHaveLength(1)
    expect(una[0]).toMatchObject({ codice: 'B1', valore: 8000 })
    // la cassa è sulle spese tecniche che c'erano: B1
    expect(una.find((r) => r.descrizione.startsWith('Contributo'))!.base).toBe('B1')
    expect(una.at(-1)!.tipo).toBe('differenza')
  })

  it('il controllo dell\'IVA: lavori coperti una volta sola, e le somme senza IVA', () => {
    const cat = { 'Opere edili': 60_000, Impianti: 40_000, 'Opere edili / Murature': 20_000 }
    const giusto = calcolaQE({ righeB: [...righeIvaPerCategoria({ 'Opere edili': 0, Impianti: 0 }), { codice: 'R', descrizione: 'Rilievi', tipo: 'importo', valore: 500 }] }, 100_000, 0, { categorie: cat })
    expect(giusto.controlliIva).toEqual(['Senza IVA: R Rilievi. Controlla che sia giusto.'])
    const doppio = calcolaQE({ righeB: [...righeIvaPerCategoria(cat)] }, 100_000, 0, { categorie: cat })
    expect(doppio.controlliIva![0]).toMatch(/120\.000,00, più dei lavori.*due volte/)
    const poco = calcolaQE({ righeB: [{ codice: 'B1', descrizione: 'IVA sui lavori', tipo: 'percentuale', valore: 10, base: 'A1' }] }, 100_000, 3_000)
    expect(poco.controlliIva![0]).toMatch(/mancano € 3\.000,00/)
    // senza righe di IVA, nessun controllo
    expect(calcolaQE({ righeB: libere.righeB.slice(1) }, 100_000).controlliIva).toBeUndefined()
    expect(calcolaQE(libere, 100_000).controlliIva).toEqual(['Senza IVA: B2 Relazione geologica, B3 Rilievi topografici, B4 Allacciamenti ai pubblici servizi. Controlla che sia giusto.'])
  })

  it('normalizza: il totale fisso vuoto sparisce, la parcella resta solo sugli importi', () => {
    expect(normalizzaQE({ righeB: [], totaleFisso: 0 }).totaleFisso).toBeUndefined()
    const q = normalizzaQE({ righeB: [{ codice: 'B1', descrizione: 'x', tipo: 'differenza', valore: 7, parcella: 'p', base: 'A' }] })
    expect(q.righeB[0]).toEqual({ codice: 'B1', descrizione: 'x', tipo: 'differenza', valore: 0, base: undefined })
  })

  it('la pagina: totale fisso, «per differenza», controlli, comandi validi', () => {
    let l = nuovoLavoro({ oggetto: 'Prova' })
    const r = nuovoComputo(l, { fase: 'PFTE', data: '01/01/2026' }); l = r.lavoro
    l = impostaQE(l, r.id, normalizzaQE({ ...libere, totaleFisso: 125_000, righeB: integraRighe(libere.righeB, righeDifferenza()) }))
    const h = paginaQE(l, l.revisioni[0])
    expect(h).toContain('Totale dell\'intervento fisso')
    expect(h).toContain('per differenza')
    expect(h).toContain('Senza IVA')
    const deco = (x: string): string => x.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    for (const m of h.matchAll(/on(?:change|click)="([^"]*)"/g)) expect(() => new Function(deco(m[1])), m[1]).not.toThrow()
  })
})
