import { describe, it, expect } from 'vitest'
import {
  M_PER_PT_1, aggiornaDaTavole, areaPt, centro, completa, dentro, improntaFile, lunghezzaPt, misuraSotto, nomeNuovo, ortogonale, perimetroMisura, rapportoDi,
  righeDaMisure, scalaDaRapporto, scalaDaTaratura, testoValore, valoreMisura, vociPerMisura, type MisuraPdf, type Tavola,
} from '../../src/shared/tavole/tavole'

/** 1 m alla scala 1:100 = 1 cm sulla carta = 72 / 2,54 punti. */
const PT_PER_M_100 = 1 / (100 * M_PER_PT_1)

function tavola(misure: MisuraPdf[] = [], scale: Tavola['scale'] = { 1: scalaDaRapporto(100) }): Tavola {
  return { id: 't1', nome: 'A01 Pianta.pdf', impronta: 'abc', byte: 10, pagine: 2, scale, misure }
}
const m = (id: string, tipo: MisuraPdf['tipo'], punti: [number, number][], extra: Partial<MisuraPdf> = {}): MisuraPdf =>
  ({ id, tipo, pagina: 1, punti, nome: id, ...extra })

describe('tavole PDF — geometria e scala', () => {
  it('lunghezza di una spezzata, area di un poligono', () => {
    expect(lunghezzaPt([[0, 0], [3, 4], [3, 10]])).toBe(11)
    expect(areaPt([[0, 0], [10, 0], [10, 5], [0, 5]])).toBe(50)
    // il verso non conta
    expect(areaPt([[0, 0], [0, 5], [10, 5], [10, 0]])).toBe(50)
    expect(areaPt([[0, 0], [1, 1]])).toBe(0)
  })

  it('la scala dal rapporto: 1 cm sulla carta a 1:100 è 1 m', () => {
    const s = scalaDaRapporto(100)
    expect(s.come).toBe('1:100')
    expect(72 / 2.54 * s.mPerPt).toBeCloseTo(1, 10)
    expect(rapportoDi(s)).toBe(100)
  })

  it('la taratura su una quota nota', () => {
    const s = scalaDaTaratura(200, 5)!
    expect(s.mPerPt).toBe(0.025)
    expect(s.come).toBe('tarata su 5 m')
    expect(scalaDaTaratura(0, 5)).toBeNull()
    expect(scalaDaTaratura(100, 0)).toBeNull()
    expect(scalaDaTaratura(100, Number.NaN)).toBeNull()
  })

  it('il valore nella realtà: metri al cm, m², pezzi; senza scala null (il conteggio no)', () => {
    const L = PT_PER_M_100
    const t = tavola([
      m('L1', 'lunghezza', [[0, 0], [4.5 * L, 0]]),
      m('A1', 'area', [[0, 0], [4 * L, 0], [4 * L, 3 * L], [0, 3 * L]]),
      m('N1', 'conteggio', [[1, 1], [2, 2], [3, 3]]),
      m('L2', 'lunghezza', [[0, 0], [10, 0]], { pagina: 2 }),
      m('N2', 'conteggio', [[1, 1]], { pagina: 2 }),
    ])
    expect(valoreMisura(t, t.misure[0]!)).toBe(4.5)
    expect(valoreMisura(t, t.misure[1]!)).toBe(12)
    expect(perimetroMisura(t, t.misure[1]!)).toBe(14)
    expect(valoreMisura(t, t.misure[2]!)).toBe(3)
    expect(valoreMisura(t, t.misure[3]!)).toBeNull()
    expect(valoreMisura(t, t.misure[4]!)).toBe(1)
    expect(testoValore(t, t.misure[0]!)).toBe('4,5 m')
    expect(testoValore(t, { ...t.misure[1]!, detrai: true })).toBe('− 12 m²')
    expect(testoValore(t, t.misure[3]!)).toContain('manca la scala')
  })

  it('completa: 2 punti per una lunghezza, 3 per un\'area, 1 per un conteggio', () => {
    expect(completa({ tipo: 'lunghezza', punti: [[0, 0]] })).toBe(false)
    expect(completa({ tipo: 'lunghezza', punti: [[0, 0], [1, 1]] })).toBe(true)
    expect(completa({ tipo: 'area', punti: [[0, 0], [1, 1]] })).toBe(false)
    expect(completa({ tipo: 'conteggio', punti: [[0, 0]] })).toBe(true)
  })

  it('i nomi nuovi seguono il più alto del tipo', () => {
    const t = tavola([m('a', 'lunghezza', [], { nome: 'L1' }), m('b', 'lunghezza', [], { nome: 'L7' }), m('c', 'area', [], { nome: 'soggiorno' })])
    expect(nomeNuovo(t, 'lunghezza')).toBe('L8')
    expect(nomeNuovo(t, 'area')).toBe('A1')
    expect(nomeNuovo(t, 'conteggio')).toBe('N1')
  })
})

describe('tavole PDF — righe di misura', () => {
  const L = PT_PER_M_100
  const t = tavola([
    m('L1', 'lunghezza', [[0, 0], [5 * L, 0]]),
    m('A1', 'area', [[0, 0], [4 * L, 0], [4 * L, 3 * L], [0, 3 * L]]),
    m('V1', 'area', [[0, 0], [1 * L, 0], [1 * L, 2 * L], [0, 2 * L]], { detrai: true }),
    m('N1', 'conteggio', [[1, 1], [2, 2]]),
    m('X', 'lunghezza', [[0, 0], [10, 0]], { pagina: 2 }),
  ])

  it('la lunghezza in LUNG., il correttivo in H/PESO, la nota nella descrizione', () => {
    const { righe, senzaScala } = righeDaMisure(t, [t.misure[0]!, t.misure[4]!], { k: 2.7, nota: 'altezza 2,70' })
    expect(senzaScala.map((x) => x.id)).toEqual(['X'])
    expect(righe).toHaveLength(1)
    expect(righe[0]).toMatchObject({ l1: 5, h: 2.7, quantita: 13.5, descrizione: 'A01 Pianta p.1 · L1 · altezza 2,70', pdf: { tavola: 't1', misura: 'L1', col: ['l1'], nota: 'altezza 2,70' } })
  })

  it('aree e pezzi in PAR.UG.; la detrazione col segno meno', () => {
    const { righe } = righeDaMisure(t, [t.misure[1]!, t.misure[2]!, t.misure[3]!])
    expect(righe.map((r) => [r.n, r.quantita])).toEqual([[12, 12], [-2, -2], [2, 2]])
    expect(righe.every((r) => r.h == null)).toBe(true)
    const lung = righeDaMisure(t, [{ ...t.misure[0]!, detrai: true }]).righe[0]!
    expect([lung.l1, lung.n, lung.quantita, lung.pdf?.col]).toEqual([5, -1, -5, ['l1', 'n']])
  })

  it('le righe seguono le misure: ritocco, scala, nome; il correttivo resta', () => {
    const voci = [{ id: 'v1', misure: [...righeDaMisure(t, [t.misure[0]!], { k: 3 }).righe, { descrizione: 'a mano', l1: 2, quantita: 2 }] }]
    // la misura si allunga a 6 m e cambia nome
    const t2: Tavola = { ...t, misure: t.misure.map((x) => (x.id === 'L1' ? { ...x, nome: 'muro nord', punti: [[0, 0], [6 * L, 0]] } : x)) }
    const es = aggiornaDaTavole(voci, [t2])
    expect(es.cambiate).toBe(1)
    expect(es.voci[0]!.misure[0]).toMatchObject({ l1: 6, h: 3, quantita: 18, descrizione: 'A01 Pianta p.1 · muro nord' })
    expect(es.voci[0]!.misure[1]).toBe(voci[0]!.misure[1])
    // la scala a 1:50 dimezza
    const es2 = aggiornaDaTavole(es.voci, [{ ...t2, scale: { 1: scalaDaRapporto(50) } }])
    expect(es2.voci[0]!.misure[0]).toMatchObject({ l1: 3, quantita: 9 })
    // senza cambi nulla si tocca (stesso oggetto)
    const es3 = aggiornaDaTavole(es2.voci, [{ ...t2, scale: { 1: scalaDaRapporto(50) } }])
    expect(es3.cambiate).toBe(0)
    expect(es3.voci[0]).toBe(es2.voci[0])
  })

  it('una misura diventata detrazione cambia segno; tornata somma, il segno se ne va', () => {
    const voci = [{ misure: righeDaMisure(t, [t.misure[0]!]).righe }]
    const meno = aggiornaDaTavole(voci, [{ ...t, misure: t.misure.map((x) => (x.id === 'L1' ? { ...x, detrai: true } : x)) }])
    expect(meno.voci[0]!.misure[0]).toMatchObject({ l1: 5, n: -1, quantita: -5 })
    const piu = aggiornaDaTavole(meno.voci, [t])
    expect(piu.voci[0]!.misure[0]!.n).toBeUndefined()
    expect(piu.voci[0]!.misure[0]!.quantita).toBe(5)
  })

  it('una misura che non c\'è più: la riga resta, segnata ⚠, una volta sola', () => {
    const voci = [{ misure: righeDaMisure(t, [t.misure[0]!]).righe }]
    const es = aggiornaDaTavole(voci, [{ ...t, misure: [] }])
    expect(es.mancanti).toBe(1)
    expect(es.voci[0]!.misure[0]!.descrizione).toMatch(/^⚠ misura non più sulla tavola · /)
    expect(es.voci[0]!.misure[0]!.quantita).toBe(5)
    const ancora = aggiornaDaTavole(es.voci, [])
    expect(ancora.voci[0]!.misure[0]!.descrizione!.match(/⚠/g)).toHaveLength(1)
    // la misura torna (un annulla): la riga si rimette a posto
    const torna = aggiornaDaTavole(es.voci, [t])
    expect(torna.voci[0]!.misure[0]!.descrizione).toBe('A01 Pianta p.1 · L1')
  })

  it('le voci di ogni misura, per la colonna «Voci»', () => {
    const r = righeDaMisure(t, [t.misure[0]!, t.misure[1]!]).righe
    const voci = [{ articolo: 'a1', misure: r }, { articolo: 'a2', misure: [r[0]!] }, { articolo: 'a1', misure: [r[0]!] }]
    const per = vociPerMisura(voci, (id) => id.toUpperCase())
    expect(per.get('L1')).toEqual(['A1', 'A2'])
    expect(per.get('A1')).toEqual(['A1'])
  })
})

describe('tavole PDF — scegliere col clic', () => {
  const misure = [
    m('L', 'lunghezza', [[0, 0], [100, 0]]),
    m('A', 'area', [[200, 200], [300, 200], [300, 300], [200, 300]]),
    m('N', 'conteggio', [[500, 500]]),
  ]
  it('vicino a un tratto, dentro un\'area, su un punto contato', () => {
    expect(misuraSotto(misure, [50, 3], 4)?.id).toBe('L')
    expect(misuraSotto(misure, [50, 10], 4)).toBeNull()
    expect(misuraSotto(misure, [250, 250], 4)?.id).toBe('A')
    expect(misuraSotto(misure, [503, 502], 4)?.id).toBe('N')
  })
  it('dentro, centro, ortogonale', () => {
    expect(dentro([5, 5], [[0, 0], [10, 0], [10, 10], [0, 10]])).toBe(true)
    expect(dentro([15, 5], [[0, 0], [10, 0], [10, 10], [0, 10]])).toBe(false)
    expect(centro([[0, 0], [10, 0], [10, 10], [0, 10]])).toEqual([5, 5])
    expect(ortogonale([0, 0], [10, 2])).toEqual([10, 0])
    expect(ortogonale([0, 0], [2, 10])).toEqual([0, 10])
  })
})

describe('tavole PDF — impronta', () => {
  it('SHA-256 del file', async () => {
    expect(await improntaFile(new TextEncoder().encode('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})
