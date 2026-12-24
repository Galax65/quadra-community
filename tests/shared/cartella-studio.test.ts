/** La cartella dello studio e il backup automatico su disco (cartella-studio.js), con la prova di ripristino. */
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PARTI, chiaveDi, esporta, importa, valida } from '../../src/shared/memoria-studio'

interface Esito { errore?: string; file?: string; gia?: true; ripiego?: true; firma?: string; cambiato?: true; occupato?: true; illeggibile?: true; manca?: true; dati?: unknown }
const c = createRequire(import.meta.url)(resolve(__dirname, '../../cartella-studio.js')) as {
  NOME: string; daScelta(d: string): string; prepara(d: string, o?: { crea?: boolean }): string
  leggiParte(d: string, id: string): Esito; scriviParte(d: string, id: string, dati: unknown, firma: string | null, daParte?: unknown[]): Esito
  backup(b: string[], t: string, adesso?: Date): Esito; elencoBackup(b: string[]): { file: string; ts: number }[]; leggiBackup(b: string[], f: string): string
  prezzariMancanti(b: string[], e: { nome: string; firma: string }[]): unknown[]; backupPrezzario(b: string[], p: { nome: string; firma: string }, t: string): Esito
}
let D = ''
beforeEach(() => { D = mkdtempSync(join(tmpdir(), 'quadra-studio-')) })
afterEach(() => { rmSync(D, { recursive: true, force: true }) })
const studio = (): string => { const d = join(D, 'Città però', c.NOME); c.prepara(d, { crea: true }); return d }

describe('la cartella dello studio', () => {
  it('nasce una volta, con un identificativo che resta', () => {
    const d = studio(), id = c.prepara(d)
    expect(c.prepara(d)).toBe(id)
    expect(readdirSync(d).sort()).toEqual(['LEGGIMI.txt', 'studio.json'])
  })
  it('scelta una cartella qualunque se ne fa una dentro; scelta quella dello studio, è quella', () => {
    expect(c.daScelta(D)).toBe(join(D, c.NOME))
    const d = join(D, 'rinominata'); c.prepara(d)
    expect(c.daScelta(d)).toBe(d)
  })
  it('un disco scollegato non si ricrea', () => {
    expect(() => c.prepara(join(D, 'Volumes', 'NAS', c.NOME))).toThrow(/non risponde/)
    expect(existsSync(join(D, 'Volumes'))).toBe(false)
  })
  it('un file che non si legge non si riscrive', () => {
    const d = studio(); writeFileSync(join(d, 'azienda.json'), '{"schema":"quadra/st')
    expect(c.leggiParte(d, 'azienda')).toEqual({ illeggibile: true })
    expect(c.scriviParte(d, 'azienda', { name: 'x' }, null)).toEqual({ illeggibile: true })
    expect(readFileSync(join(d, 'azienda.json'), 'utf8')).toBe('{"schema":"quadra/st')
    writeFileSync(join(d, 'studio.json'), 'mezzo'); expect(() => c.prepara(d)).toThrow(/non si legge/)
  })
  it('si scrive solo sopra quello che si è letto', () => {
    const d = studio(); expect(c.leggiParte(d, 'azienda')).toEqual({ manca: true })
    const a = c.scriviParte(d, 'azienda', { name: 'Uno' }, null)
    expect(c.scriviParte(d, 'azienda', { name: 'Due' }, null)).toEqual({ cambiato: true })
    expect(c.leggiParte(d, 'azienda')).toEqual({ dati: { name: 'Uno' }, firma: a.firma })
    expect(c.scriviParte(d, 'azienda', { name: 'Tre' }, a.firma!).firma).toBeTruthy()
  })
  it('mentre scrive un altro si aspetta; una serratura vecchia si toglie', () => {
    const d = studio(), s = join(d, '.azienda.occupato'); writeFileSync(s, '1')
    expect(c.scriviParte(d, 'azienda', {}, null)).toEqual({ occupato: true })
    const ieri = new Date(Date.now() - 864e5); utimesSync(s, ieri, ieri)
    expect(c.scriviParte(d, 'azienda', {}, null).firma).toBeTruthy()
    expect(existsSync(s)).toBe(false)
  })
  it('la versione che non resta va in «Da parte»', () => {
    const d = studio(); c.scriviParte(d, 'azienda', { name: 'suo' }, null, [{ chiave: 'name', mio: 'mio', suo: 'suo' }])
    const f = readdirSync(join(d, 'Da parte')); expect(f).toHaveLength(1)
    expect(readFileSync(join(d, 'Da parte', f[0]!), 'utf8')).toContain('"mio": "mio"')
  })
  it('il nome di una parte non esce dalla cartella', () => {
    for (const id of ['../x', 'a/b', '', 'studio.json']) expect(() => c.leggiParte(studio(), id)).toThrow(/non valida/)
  })
})

const memoria = (x: Record<string, string> = {}) => ({ x, getItem: (k: string) => x[k] ?? null, setItem: (k: string, v: string) => { x[k] = v } })
const pieno = () => memoria(Object.fromEntries(PARTI.map((p) => [chiaveDi(p), JSON.stringify(p.fusione === 'lista-unica' ? [{ id: `${p.id}-1`, nome: 'però €' }] : p.id === 'categorie' ? { sp: ['A'], cat: ['B'] } : { nome: p.id })])))

describe('il backup automatico', () => {
  it('PROVA DI RIPRISTINO: da un backup un computer vuoto torna uguale, parte per parte', () => {
    const da = pieno(), base = join(D, 'copie')
    expect(c.backup([base], JSON.stringify(esporta(da, { studio: 'Studio Prova' }))).file).toBeTruthy()
    const j = JSON.parse(c.leggiBackup([base], c.elencoBackup([base])[0]!.file)) as unknown
    expect(valida(j)).toBe(true)
    const a = memoria(); if (valida(j)) importa(a, j)
    expect(a.x).toEqual(da.x)
  })
  it('senza cambiamenti non se ne fa un altro, anche se la data è diversa', () => {
    const t = (o: string) => JSON.stringify(esporta(pieno(), { ora: new Date(o) }))
    c.backup([D], t('2026-01-01')); expect(c.backup([D], t('2026-01-02'))).toEqual({ gia: true })
    expect(c.elencoBackup([D])).toHaveLength(1)
  })
  it('una copia rovinata non conta come fatta', () => {
    const t = JSON.stringify(esporta(pieno())), r = c.backup([D], t, new Date(2026, 0, 1)); writeFileSync(r.file!, 'mezza')
    expect(c.backup([D], t, new Date(2026, 0, 2)).file).toBeTruthy()
  })
  it('tiene le recenti, una al giorno e una al mese', () => {
    for (let i = 0; i < 80; i++) c.backup([D], JSON.stringify({ parti: { n: i } }), new Date(2026, 0, 1 + i, 9))
    const n = c.elencoBackup([D]).length
    expect(n).toBeGreaterThanOrEqual(30); expect(n).toBeLessThan(35)
  })
  it('la cartella scelta non risponde: va nell\'altra, e lo dice', () => {
    expect(c.backup([join(D, 'nas'), join(D, 'qui')], '{"parti":{}}')).toMatchObject({ ripiego: true })
    expect(existsSync(join(D, 'nas'))).toBe(false)
  })
  it('un prezzario si copia solo quando cambia, e ne restano tre versioni', () => {
    const p = (f: string) => ({ nome: 'Listino [a].xlsx', firma: f }), t = '{"parti":{},"prezzari":[]}'
    expect(c.prezzariMancanti([D], [p('1')])).toHaveLength(1)
    c.backupPrezzario([D], p('1'), t); expect(c.prezzariMancanti([D], [p('1'), p('2')])).toEqual([p('2')])
    for (const f of ['2', '3', '4', '5']) c.backupPrezzario([D], p(f), t)
    expect(readdirSync(join(D, 'Prezzari importati'))).toHaveLength(3)
  })
  it('non legge altri file, e un testo qualunque non è un backup', () => {
    mkdirSync(join(D, 'x')); writeFileSync(join(D, 'x', 'y.json'), '{}')
    expect(() => c.leggiBackup([D], join(D, 'x', 'y.json'))).toThrow()
    expect(c.backup([D], '{"a":1}').errore).toBeTruthy()
  })
})
