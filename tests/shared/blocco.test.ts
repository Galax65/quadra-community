/**
 * Il lavoro in più persone: il blocco accanto al .quadra (blocco.js, usato da
 * main.js), come lo si racconta (shared/lavoro-condiviso) e il messaggio che
 * dice ai tool che il lavoro è in sola lettura.
 */
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { chiLoTiene, quandoDetto } from '../../src/shared/lavoro-condiviso'
import { parseHubMessage } from '../../src/shared/bus'

const require = createRequire(import.meta.url)
const blocco = require('../../blocco.js') as {
  DURATA: number
  fileBlocco: (p: string) => string
  leggi: (p: string) => { sessione: string; chi: string; computer: string; da: string; battito: string } | null
  vivo: (b: unknown, ora?: number) => boolean
  prendi: (p: string, io: object, o?: { forza?: boolean; ora?: number }) => { ok?: true; occupato?: { chi: string } }
  rinnova: (p: string, io: object, ora?: number) => { ok?: true; perso?: unknown }
  lascia: (p: string, io: object) => void
  puoScrivere: (p: string, io: object, ora?: number) => boolean
}

const anna = { sessione: 's-anna', chi: 'Anna Bianchi', computer: 'STUDIO-1' }
const marco = { sessione: 's-marco', chi: 'Marco Verdi', computer: 'STUDIO-2' }

let dir: string
let lavoro: string
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quadra-blocco-'))
  lavoro = path.join(dir, 'Piazza del paese.quadra')
  fs.writeFileSync(lavoro, '{}')
})
afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }) })

describe('blocco.js — un solo scrittore', () => {
  it('il file di blocco è nascosto, accanto al lavoro', () => {
    expect(blocco.fileBlocco(lavoro)).toBe(path.join(dir, '.Piazza del paese.quadra.blocco'))
  })

  it('il primo lo prende; il secondo lo trova occupato, con chi e dove', () => {
    expect(blocco.prendi(lavoro, anna)).toEqual({ ok: true })
    const r = blocco.prendi(lavoro, marco)
    expect(r.ok).toBeUndefined()
    expect(r.occupato).toMatchObject({ chi: 'Anna Bianchi', computer: 'STUDIO-1' })
    expect(blocco.puoScrivere(lavoro, anna)).toBe(true)
    expect(blocco.puoScrivere(lavoro, marco)).toBe(false)
  })

  it('riprenderlo nella stessa sessione rinnova soltanto', () => {
    const t0 = Date.parse('2026-12-07T10:00:00Z')
    blocco.prendi(lavoro, anna, { ora: t0 })
    expect(blocco.prendi(lavoro, anna, { ora: t0 + 1000 })).toEqual({ ok: true })
    const b = blocco.leggi(lavoro)!
    expect(b.da).toBe(new Date(t0).toISOString())
    expect(b.battito).toBe(new Date(t0 + 1000).toISOString())
  })

  it('senza battito da più di DURATA è abbandonato: si riprende', () => {
    const t0 = Date.parse('2026-12-07T10:00:00Z')
    blocco.prendi(lavoro, anna, { ora: t0 })
    expect(blocco.prendi(lavoro, marco, { ora: t0 + blocco.DURATA - 1 }).occupato).toBeTruthy()
    expect(blocco.puoScrivere(lavoro, marco, t0 + blocco.DURATA + 1)).toBe(true)
    expect(blocco.prendi(lavoro, marco, { ora: t0 + blocco.DURATA + 1 })).toEqual({ ok: true })
    expect(blocco.leggi(lavoro)!.chi).toBe('Marco Verdi')
  })

  it('il battito tiene vivo il blocco', () => {
    const t0 = Date.parse('2026-12-07T10:00:00Z')
    blocco.prendi(lavoro, anna, { ora: t0 })
    expect(blocco.rinnova(lavoro, anna, t0 + 120000)).toEqual({ ok: true })
    expect(blocco.prendi(lavoro, marco, { ora: t0 + blocco.DURATA + 1 }).occupato).toBeTruthy()
  })

  it('preso comunque: chi lo aveva se ne accorge al battito', () => {
    blocco.prendi(lavoro, anna)
    expect(blocco.prendi(lavoro, marco, { forza: true })).toEqual({ ok: true })
    const r = blocco.rinnova(lavoro, anna)
    expect(r.ok).toBeUndefined()
    expect(r.perso).toMatchObject({ chi: 'Marco Verdi' })
    expect(blocco.puoScrivere(lavoro, anna)).toBe(false)
  })

  it('lascia toglie solo il proprio blocco', () => {
    blocco.prendi(lavoro, anna)
    blocco.lascia(lavoro, marco)
    expect(blocco.leggi(lavoro)!.chi).toBe('Anna Bianchi')
    blocco.lascia(lavoro, anna)
    expect(blocco.leggi(lavoro)).toBeNull()
    expect(fs.existsSync(blocco.fileBlocco(lavoro))).toBe(false)
    expect(blocco.prendi(lavoro, marco)).toEqual({ ok: true })
  })

  it('un blocco cancellato a mano si riprende al battito', () => {
    blocco.prendi(lavoro, anna)
    fs.unlinkSync(blocco.fileBlocco(lavoro))
    expect(blocco.rinnova(lavoro, anna)).toEqual({ ok: true })
    expect(blocco.leggi(lavoro)!.sessione).toBe('s-anna')
  })

  it('un file di blocco illeggibile vale come assente', () => {
    fs.writeFileSync(blocco.fileBlocco(lavoro), 'non è json')
    expect(blocco.leggi(lavoro)).toBeNull()
    expect(blocco.puoScrivere(lavoro, marco)).toBe(true)
  })
})

describe('come si racconta chi ha il lavoro', () => {
  const ora = new Date(2026, 11, 7, 15, 0)
  it('oggi, ieri, un altro giorno', () => {
    expect(quandoDetto(new Date(2026, 11, 7, 10, 32).toISOString(), ora)).toBe('oggi alle 10:32')
    expect(quandoDetto(new Date(2026, 11, 6, 18, 5).toISOString(), ora)).toBe('ieri alle 18:05')
    expect(quandoDetto(new Date(2026, 11, 3, 9, 0).toISOString(), ora)).toBe('il 03/12/2026 alle 09:00')
    expect(quandoDetto(undefined, ora)).toBe('')
    expect(quandoDetto('non è una data', ora)).toBe('')
  })
  it('chi, dove, da quando — e senza nome «un altro»', () => {
    const da = new Date(2026, 11, 7, 10, 32).toISOString()
    expect(chiLoTiene({ chi: 'Anna Bianchi', computer: 'STUDIO-1', da }, ora)).toBe('Anna Bianchi, sul computer STUDIO-1, da oggi alle 10:32')
    expect(chiLoTiene({ chi: '' }, ora)).toBe('un altro')
    expect(chiLoTiene(null, ora)).toBe('un altro')
  })
})

describe('hub:progetto dice ai tool se il lavoro è in sola lettura', () => {
  it('con o senza sola lettura; una sola lettura senza «chi» non passa', () => {
    expect(parseHubMessage({ type: 'hub:progetto', percorso: '/NAS/Piazza.quadra', solaLettura: { chi: 'Anna Bianchi', computer: 'STUDIO-1', da: '' } })).toBeTruthy()
    expect(parseHubMessage({ type: 'hub:progetto', percorso: '/NAS/Piazza.quadra', solaLettura: null })).toBeTruthy()
    expect(parseHubMessage({ type: 'hub:progetto', percorso: null })).toBeTruthy()
    expect(parseHubMessage({ type: 'hub:progetto', percorso: '/NAS/Piazza.quadra', solaLettura: 'Anna' })).toBeNull()
    expect(parseHubMessage({ type: 'hub:progetto', percorso: '/NAS/Piazza.quadra', solaLettura: {} })).toBeNull()
  })
})

describe('il file cambiato mentre il blocco era scaduto', () => {
  const cd = require('../../cartelle-documenti.js') as { firma: (t: string) => string; cambiato: (p: string, f: string | null) => boolean }
  it('Anna in stop, Marco salva e chiude: il blocco torna libero, ma la firma dice che il file è un altro', () => {
    const letto = JSON.stringify({ v: 1, tools: { lavoro: 1 } })
    fs.writeFileSync(lavoro, letto)
    const t = Date.now(), firma = cd.firma(letto)
    blocco.prendi(lavoro, anna, { ora: t - 10 * 60_000 })
    expect(blocco.prendi(lavoro, marco, { ora: t })).toEqual({ ok: true })
    expect(cd.cambiato(lavoro, firma)).toBe(false) // aperto e chiuso senza salvare: è lo stesso
    fs.writeFileSync(lavoro, JSON.stringify({ v: 1, tools: { lavoro: 2 } })); blocco.lascia(lavoro, marco)
    expect(blocco.puoScrivere(lavoro, anna, t)).toBe(true) // il blocco da solo non basta
    expect(cd.cambiato(lavoro, firma)).toBe(true)
  })
  it('la cartella dei documenti e gli spazi non contano; senza firma, o senza file, non si sa', () => {
    const letto = JSON.stringify({ v: 1, tools: { lavoro: 1 } })
    fs.writeFileSync(lavoro, JSON.stringify({ v: 1, cartellaDocumenti: { relativa: '.' }, tools: { lavoro: 1 } }, null, 2))
    expect(cd.cambiato(lavoro, cd.firma(letto))).toBe(false)
    expect(cd.cambiato(lavoro, null)).toBe(false)
    expect(cd.cambiato(lavoro + '-manca', 'x')).toBe(false)
  })
})
