/** L'indice sintetico dalle TOL (All. II.2-bis). Indici di fantasia. */
import { describe, expect, it } from 'vitest'
import { TOL, descrizioneTol, fonteIndici, indiceSintetico, leggiIndiciTol } from '../../src/shared/lavoro/tol'
import { indiceBaseDi } from '../../src/shared/lavoro/indici-revisione'

const IND = { 1: { '2026-01': 120, '2026-02': 126, '2026-03': 132 }, 14: { '2026-01': 80, '2026-02': 80, '2026-03': 76 } }
const Q = [{ n: 1, peso: 60 }, { n: 14, peso: 40 }]

describe("l'indice sintetico", () => {
  it('sono venti, e il nome si scrive nella stampa', () => { expect(TOL).toHaveLength(20); expect(descrizioneTol(Q)).toBe('indice sintetico: TOL.1 60%, TOL.14 40%') })
  it('media pesata degli indici, ognuno 100 nel mese di aggiudicazione', () => {
    // febbraio: 0,6 × 105 + 0,4 × 100 = 103; marzo: 0,6 × 110 + 0,4 × 95 = 104
    expect(indiceSintetico(Q, IND, '01/2026').tabella).toEqual({ '2026-01': 100, '2026-02': 103, '2026-03': 104 })
  })
  it('una TOL sola: la variazione è quella del suo indice', () => {
    expect(indiceSintetico([{ n: 1, peso: 100 }], IND, '02/2026').tabella!['2026-03']! / 100).toBeCloseTo(132 / 126, 7)
  })
  it('un mese che manca a una TOL non c\'è; quello che manca si dice', () => {
    expect(Object.keys(indiceSintetico(Q, { ...IND, 14: { '2026-01': 80 } }, '01/2026').tabella!)).toEqual(['2026-01'])
    expect(indiceSintetico([{ n: 1, peso: 60 }], IND, '01/2026').manca).toMatch(/i pesi fanno 60%/)
    expect(indiceSintetico(Q, IND, undefined).manca).toMatch(/mese di aggiudicazione/)
    expect(indiceSintetico(Q, { 1: IND[1] }, '01/2026').manca).toMatch(/TOL\.14/)
    expect(indiceSintetico(Q, IND, '01/2025').manca).toMatch(/TOL\.1, TOL\.14/)
    expect(indiceSintetico([{ n: 1, peso: 50 }, { n: 1, peso: 50 }], IND, '01/2026').manca).toMatch(/una volta sola/)
  })
  it('senza TOL gli indici sono quelli di sempre; con le TOL la base è 100 e lo scritto a mano non conta', () => {
    const d = { indiceBase: 99, meseAggiudicazione: '01/2026', indiciMensili: { '2026-01': 98 } }
    expect(fonteIndici(d)).toBe(d)
    expect(indiceBaseDi(fonteIndici({ ...d, tol: Q, indiciTol: IND }))?.valore).toBe(100)
    // TOL incomplete: nessun indice, non quello vecchio
    expect(indiceBaseDi(fonteIndici({ ...d, tol: Q }))).toBeNull()
  })
})

describe('la tabella degli indici', () => {
  const atteso = { 1: { '2022-01': 90.9, '2022-02': 91.6 }, 14: { '2022-01': 95, '2022-02': 96.2 } }
  it('coi mesi in testa, com\'è pubblicata, e con le TOL in testa', () => {
    expect(leggiIndiciTol('Indici\nDescrizione\tgen-22\tfeb-22\nTOL.1 - Opere edili\t90,9\t91,6\nTOL.14 - Impianti\t95\t96.2')).toEqual({ indici: atteso, scartate: 1 })
    expect(leggiIndiciTol('Mese;TOL 1;TOL 14\n01/2022;90,9;95\n02/2022;91,6;96,2').indici).toEqual(atteso)
  })
  it('una colonna prima della TOL, celle vuote, una TOL sola', () => {
    expect(leggiIndiciTol('Tipo;TOL;gen-22;feb-22\nEdile;TOL.1;90,9;\nImpianti;TOL.14;95;96,2').indici).toEqual({ 1: { '2022-01': 90.9 }, 14: atteso[14] })
    expect(leggiIndiciTol('Mese;TOL.1\n01/2022;90,9').indici).toEqual({ 1: { '2022-01': 90.9 } })
  })
  it('mesi in testa fuori ordine: la tabella non si prende, e si dice dove', () => {
    expect(leggiIndiciTol('x\tset-25\tott-26\tgen-26\nTOL.1\t100\t101\t102')).toMatchObject({ indici: {}, disordine: 'gen-26 dopo ott-26' })
  })
})
