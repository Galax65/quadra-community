/**
 * LE REGOLE NELLA LIBRERIA DELLO STUDIO: valgono per ogni lavoro che non ne ha
 * di sue, e passano ai colleghi con la memoria dello studio. Dati inventati.
 */
import { describe, it, expect } from 'vitest'
import { CHIAVE_REGOLE_STUDIO, chiaveRegola, leggiRegoleStudio, regoleInUso, scriviRegoleStudio, unisciRegole } from '../../../src/shared/bim/libreria-regole'
import type { RegolaBim } from '../../../src/shared/bim/regole'
import { PARTI } from '../../../src/shared/memoria-studio'

const R = (id: string, codice: string, parole = 'Intonaco', k?: number): RegolaBim => ({ id, ambito: 'materiale', parole, codice, metodo: 'strato-area', ...(k ? { k } : {}) })
const store = (dati: Record<string, string> = {}) => ({ dati, getItem: (k: string) => dati[k] ?? null, setItem: (k: string, v: string) => { dati[k] = v } })

describe('le regole nella libreria dello studio', () => {
  it('si salvano e si rileggono; un dato rotto è una libreria vuota', () => {
    const s = store()
    expect(leggiRegoleStudio(s)).toEqual([])
    expect(scriviRegoleStudio([R('a', 'A.01')], s)).toBe(true)
    expect(leggiRegoleStudio(s)).toEqual([R('a', 'A.01')])
    expect(leggiRegoleStudio(store({ [CHIAVE_REGOLE_STUDIO]: '{rotto' }))).toEqual([])
    expect(leggiRegoleStudio(store({ [CHIAVE_REGOLE_STUDIO]: '[{"x":1}]' }))).toEqual([])
  })
  it('un lavoro senza regole sue usa quelle della libreria; con regole sue (anche nessuna) usa le sue', () => {
    const studio = () => [R('a', 'A.01')]
    expect(regoleInUso(undefined, studio)).toEqual({ regole: [R('a', 'A.01')], daLibreria: true })
    expect(regoleInUso([R('b', 'B.01')], studio)).toEqual({ regole: [R('b', 'B.01')], daLibreria: false })
    expect(regoleInUso([], studio)).toEqual({ regole: [], daLibreria: false }) // «Togli tutte»: niente regole, nemmeno della libreria
  })
  it('unire non ripete le regole uguali (l\'id non conta) e non fa id doppi', () => {
    const u = unisciRegole([R('a', 'A.01'), R('b', 'B.01')], [R('x', 'A.01'), R('a', 'C.01'), R('y', 'A.01', 'Intonaco', 2)])
    expect(u.aggiunte).toBe(2)
    expect(u.regole.map((r) => [r.id, r.codice, r.k ?? 1])).toEqual([['a', 'A.01', 1], ['b', 'B.01', 1], ['a-2', 'C.01', 1], ['y', 'A.01', 2]])
    expect(chiaveRegola(R('p', 'A.01'))).toBe(chiaveRegola(R('q', 'A.01')))
  })
  it('passano ai colleghi con la memoria dello studio', () => {
    expect(PARTI.find((p) => p.id === 'regole-bim')).toMatchObject({ chiave: CHIAVE_REGOLE_STUDIO, fusione: 'lista-unica' })
  })
})
