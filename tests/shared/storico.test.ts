/** LO STORICO DEI SALVATAGGI (storico.js): copie datate, rotazione, ripristino in un file nuovo. */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

/* eslint-disable @typescript-eslint/no-explicit-any */
const S = createRequire(import.meta.url)('../../storico.js') as any
let d: string, base: string, file: string
const lavoro = (n: number, altro: object = {}): string => JSON.stringify({ kind: 'quadra-project', v: 1, ts: n, name: 'Piazza', ...altro, tools: { lavoro: { versione: 1, n } } }, null, 2)
const il = (g: number, h = 10, m = 0, s = 0): Date => new Date(2026, 11, g, h, m, s)
const nomi = (b = base): string[] => readdirSync(S.cartellaDi(b, file)).filter((x) => x !== 'indice.json').sort()
beforeEach(() => { d = mkdtempSync(join(tmpdir(), 'storico-')); base = join(d, 'storico'); file = join(d, 'Piazza è nuova.quadra') })
afterEach(() => rmSync(d, { recursive: true, force: true }))

describe('la rotazione', () => {
  const ogni = (giorni: number, alGiorno: number): string[] => Array.from({ length: giorni }, (_, g) => Array.from({ length: alGiorno }, (_, k) => S.nomeCopia(new Date(2026, 11, 24 - g, 9 + k)))).flat()
  it('tiene le 10 recenti, una al giorno per 30 giorni, una al mese', () => {
    const tutte = ogni(120, 3), via = new Set(S.daTogliere(tutte, il(24, 20))), resta = tutte.filter((x) => !via.has(x)).sort()
    // 30 giorni (l'ultima di ognuno), più le altre fra le 10 recenti (24, 23, 22 dicembre: 6, e la 11 del 21 no: è già del giorno), più i mesi prima
    expect(resta.filter((x) => x.startsWith('2026-12-24'))).toHaveLength(3)
    expect(resta.filter((x) => x.startsWith('2026-12-10'))).toEqual(['2026-12-10 11.00.00.quadra'])
    expect(resta.filter((x) => x < '2026-11-25')).toEqual(['2026-08-31 11.00.00.quadra', '2026-09-30 11.00.00.quadra', '2026-10-31 11.00.00.quadra'])
    expect(resta).toHaveLength(30 + 6 + 3)
  })
  it('con poche copie non toglie niente', () => { expect(S.daTogliere(ogni(3, 3), il(24, 20))).toEqual([]) })
  it('non tocca quello che non è una copia, e non toglie mai la più recente', () => {
    expect(S.daTogliere(['Piazza.quadra', '2026-13-40 10.00.00.quadra', '2020-01-01 10.00.00.quadra', '.DS_Store'], il(24))).toEqual([])
  })
})

describe('le copie', () => {
  it('ogni salvataggio diverso lascia una copia uguale a quello che si è scritto', () => {
    expect(S.archivia([base], file, lavoro(1), { quando: il(24, 10), adesso: il(24, 10) })).toEqual({ nome: '2026-12-24 10.00.00.quadra' })
    S.archivia([base], file, lavoro(2), { quando: il(24, 11), adesso: il(24, 11) })
    expect(nomi()).toEqual(['2026-12-24 10.00.00.quadra', '2026-12-24 11.00.00.quadra'])
    expect(readFileSync(join(S.cartellaDi(base, file), nomi()[1]!), 'utf8')).toBe(lavoro(2))
  })
  it('salvare due volte senza cambiare niente non ne fa un\'altra; tornare a com\'era prima sì', () => {
    S.archivia([base], file, lavoro(1), { quando: il(24, 10), adesso: il(24) })
    expect(S.archivia([base], file, lavoro(1, { ts: 99 }), { quando: il(24, 11), adesso: il(24) })).toEqual({ gia: true })
    S.archivia([base], file, lavoro(2), { quando: il(24, 12), adesso: il(24) })
    expect(S.archivia([base], file, lavoro(1), { quando: il(24, 13), adesso: il(24) }).nome).toBeTruthy()
  })
  it('due nello stesso secondo non si sovrascrivono', () => {
    for (const n of [1, 2, 3]) S.archivia([base], file, lavoro(n), { quando: il(24), adesso: il(24) })
    expect(nomi()).toHaveLength(3)
    expect(JSON.parse(readFileSync(S.versioni([base], file)[0].file, 'utf8')).tools.lavoro.n).toBeGreaterThan(0)
  })
  it('il file trovato sul disco entra con la sua data, una volta sola', () => {
    writeFileSync(file, lavoro(5)); utimesSync(file, il(3), il(3))
    expect(S.archiviaFile([base], file)).toEqual({ nome: '2026-12-03 10.00.00.quadra' })
    S.archivia([base], file, lavoro(6), { quando: il(24), adesso: il(24) })
    expect(S.archiviaFile([base], file)).toEqual({ gia: true })
  })
  it('un file rotto non entra, e non dà un\'eccezione', () => {
    writeFileSync(file, lavoro(1).slice(0, 40))
    expect(S.archiviaFile([base], file).errore).toBeTruthy()
    expect(existsSync(base)).toBe(false)
  })
  it('la cartella scelta non risponde: la copia va in quella di Quadra, e lo dice', () => {
    const nas = join(d, 'nas-spento')
    expect(S.archivia([nas, base], file, lavoro(1))).toMatchObject({ ripiego: true })
    expect(existsSync(nas)).toBe(false)
    mkdirSync(nas); S.archivia([nas, base], file, lavoro(2))
    expect(S.versioni([nas, base], file)).toHaveLength(2)
  })
  it('nessuna cartella scrivibile: un errore da dire, non un\'eccezione', () => {
    writeFileSync(base, 'è un file')
    expect(S.archivia([base], file, lavoro(1)).errore).toBeTruthy()
  })
  it('l\'indice perso si rifà: le copie si vedono lo stesso', () => {
    S.archivia([base], file, lavoro(1), { quando: il(23), adesso: il(24) })
    writeFileSync(join(S.cartellaDi(base, file), 'indice.json'), '{rotto')
    expect(S.versioni([base], file)).toHaveLength(1)
    expect(S.archivia([base], file, lavoro(1), { quando: il(24), adesso: il(24) })).toEqual({ gia: true })
  })
  it('la rotazione gira davvero sul disco', () => {
    for (let k = 0; k < 25; k++) S.archivia([base], file, lavoro(k), { quando: il(24, 8, k), adesso: il(24, 9) })
    expect(nomi()).toHaveLength(10)
    expect(nomi().at(-1)).toBe('2026-12-24 08.24.00.quadra')
  })
})

describe('guardare e ripristinare', () => {
  const prima = (): string => { S.archivia([base], file, lavoro(1, { cartellaDocumenti: { relativa: 'Doc' } }), { quando: il(20, 9, 30), adesso: il(24) }); writeFileSync(file, lavoro(2)); return S.versioni([base], file)[0].file }
  it('ripristina in un file nuovo accanto al lavoro: quello di adesso non si tocca', () => {
    const v = prima(), a = S.ripristina([base], file, v)
    expect(a).toBe(join(d, 'Piazza è nuova (versione del 2026-12-20 09.30).quadra'))
    const o = JSON.parse(readFileSync(a, 'utf8'))
    expect(o.tools.lavoro.n).toBe(1); expect(o.name).toBe('Piazza è nuova (versione del 2026-12-20 09.30)'); expect(o.cartellaDocumenti).toBeUndefined()
    expect(readFileSync(file, 'utf8')).toBe(lavoro(2))
    expect(S.ripristina([base], file, v)).not.toBe(a)
  })
  it('il file del lavoro è stato cancellato: lo storico lo ricorda, e si ripristina', () => {
    const v = prima(); rmSync(file)
    expect(S.lavori([base])).toMatchObject([{ percorso: file, nome: 'Piazza è nuova', manca: true }])
    expect(existsSync(S.ripristina([base], file, v))).toBe(true)
  })
  it('la cartella del lavoro non c\'è più: va in quella dei progetti; senza, lo dice', () => {
    const v = prima(), via = join(d, 'via', 'X.quadra')
    expect(dirname(S.ripristina([base], via, v, { altrove: d }))).toBe(d)
    expect(() => S.ripristina([base], via, v)).toThrow(/non c'è più/)
  })
  it('legge solo le copie dello storico, e riconosce di chi sono', () => {
    const v = prima()
    expect(S.diChi([base], v)).toEqual({ percorso: file }); expect(S.diChi([base], file)).toBeNull()
    expect(() => S.leggi([base], file)).toThrow(/non è una versione/)
    expect(() => S.leggi([base], join(base, '..', '2026-12-20 09.30.00.quadra'))).toThrow()
    expect(S.dentroStorico([base], v)).toBe(true); expect(S.dentroStorico([base], file)).toBe(false)
  })
  it('il riassunto si scrive una volta e torna nell\'elenco', () => {
    const v = prima(); S.annota([base], v, { importo: 12.5 })
    expect(S.versioni([base], file)[0].riassunto).toEqual({ importo: 12.5 })
  })
})
