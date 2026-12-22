/**
 * Leggere di più prima di proporre (Quadra_3.2.0_da_fare, punti 1 e 2): le righe di misura delle
 * voci, le modifiche che non sostituiscono righe non viste, i lavori recenti. Dati di fantasia.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { gestisci } from '../../scripts/mcp/protocollo'
import { STRUMENTI } from '../../scripts/mcp/strumenti'
import type { ConfigMcp } from '../../scripts/mcp/tipi'
import { aggiungiArticolo, aggiungiVoce, modificaVoce, nuovoComputo, nuovoLavoro, quantitaVoce, type Lavoro } from '../../src/shared/lavoro/modello'
import { aggiungiPacchetto, leggiPacchetto } from '../../src/shared/lavoro/proposte'
import { accettaCantiere, accettaModifica, descriviModifica, erroreModifica } from '../../src/shared/lavoro/proposte-cantiere'

const ia = createRequire(import.meta.url)('../../ia.js')
let dir: string, cfg: ConfigMcp
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'quadra-lett-')); cfg = { prezzari: join(dir, 'nessuno'), lavori: [], dati: dir, cliente: 'Assistente di prova' } })
afterEach(() => rmSync(dir, { recursive: true, force: true }))

async function chiama(name: string, args: Record<string, unknown> = {}, c = cfg) {
  const r = await gestisci({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, STRUMENTI, c, { nome: 'quadra', versione: '0' }) as any
  const testo = r.result.content[0].text as string
  let dati: any = null
  try { dati = JSON.parse(testo) } catch { /* errore */ }
  return { errore: r.result.isError as boolean, testo, dati }
}
const inviato = () => { const d = ia.cartellaProposte(dir); return leggiPacchetto(JSON.parse(readFileSync(join(d, readdirSync(d)[0]!), 'utf8')).pacchetto) }

const riga = (descrizione: string, l1: number, l2: number | null = null, n: number | null = null) => ({ descrizione, l1, l2, h: null, n, quantita: l1 * (l2 ?? 1) * (n ?? 1) })
function lavoro(): { l: Lavoro; rev: string; muri: string; altra: string } {
  let l = nuovoLavoro({ oggetto: 'Piazza di Fantasia' })
  const c = nuovoComputo(l, { fase: 'esecutivo', data: '01/12/2026' }); l = c.lavoro
  const a = aggiungiArticolo(l, c.id, { codice: 'F.01', descrizione: 'Pavimentazione', um: 'm²', prezzo: 30, origine: 'prezzario' }); l = a.lavoro
  const v = aggiungiVoce(l, c.id, { articolo: a.id, categoria: 'Finiture' })
  l = modificaVoce(v.lavoro, c.id, v.id, { misure: [riga('piazza', 5, 4), riga('scalinata nord', 3, 2, 2), riga('vialetto', 10, 1.5), riga('aiuole', 2, 2, -1), riga('raccordo', 1.25)] })
  const w = aggiungiVoce(l, c.id, { articolo: a.id, quantita: 7, categoria: 'Altro' })
  return { l: w.lavoro, rev: c.id, muri: v.id, altra: w.id }
}
const apri = (l: Lavoro) => ia.scriviAperto(dir, 1, { percorso: null, nome: 'Piazza', lavoro: l })

describe('1 · le righe di misura', () => {
  it('si leggono tutte, e la loro somma è la quantità', async () => {
    const x = lavoro(); apri(x.l)
    const senza = (await chiama('voci_computo')).dati.voci[0]
    expect(senza.misure).toBeUndefined()
    const con = (await chiama('voci_computo', { misure: true })).dati.voci
    expect(con[0].misure).toHaveLength(5)
    expect(con[0].misure[1]).toEqual({ descrizione: 'scalinata nord', n: 2, l1: 3, l2: 2, quantita: 12 })
    expect(con[0].misure.reduce((s: number, m: any) => s + m.quantita, 0)).toBeCloseTo(con[0].quantita, 3)
    expect(con[1].misure).toEqual([])
    const una = (await chiama('voci_computo', { voce: x.muri })).dati
    expect(una).toMatchObject({ totale: 1, voci: [{ id: x.muri, codice: 'F.01' }] })
    expect(una.voci[0].misure).toHaveLength(5)
    expect((await chiama('voci_computo', { voce: 'boh' })).testo).toMatch(/non c'è la voce/)
  })

  it('una parola che sta solo in una riga trova la voce', async () => {
    const x = lavoro(); apri(x.l)
    expect((await chiama('voci_computo', { testo: 'Scalinàta' })).dati.voci.map((v: any) => v.id)).toEqual([x.muri])
    expect((await chiama('voci_computo', { testo: 'pavimentazione' })).dati.totale).toBe(2)
    expect((await chiama('voci_computo', { testo: 'ponteggio' })).dati.totale).toBe(0)
  })

  it('la proposta mostra le righe prima e dopo; cambiate nel frattempo, non si applica in silenzio', async () => {
    const x = lavoro(); apri(x.l)
    const r = await chiama('proponi_cantiere', { modifiche: [{ voce: x.muri, misure: [{ descrizione: 'piazza', l1: 6, l2: 4 }] }] })
    expect(r.dati.modifiche[0].righeOra).toHaveLength(5)
    expect(r.dati.modifiche[0].righeOra[0]).toBe('piazza: 5 × 4 = 20')
    expect(r.dati.modifiche[0].righeDopo).toEqual(['piazza: 6 × 4 = 24'])
    const p = inviato(), id = p.modifiche![0]!.id
    const l = aggiungiPacchetto(x.l, p)
    expect(quantitaVoce(accettaModifica(l, p.id, id).revisioni[0]!.voci[0]!)).toBe(24)
    // l'utente ritocca una riga dopo la proposta
    const dopo = modificaVoce(l, x.rev, x.muri, { misure: [riga('piazza', 5, 4), riga('scalinata nord', 3, 2, 3)] })
    expect(erroreModifica(dopo, x.rev, p.modifiche![0]!)).toMatch(/cambiate dopo la proposta/)
    expect(() => accettaModifica(dopo, p.id, id)).toThrow(/cambiate dopo la proposta/)
    expect(accettaCantiere(dopo, p.id)).toMatchObject({ accettate: 0, restano: 1 })
    // cambiare solo la categoria non tocca le righe: si può
    expect(erroreModifica(dopo, x.rev, { id: 'c', voce: x.muri, categoria: 'Altro', impronta: 'vecchia' })).toBeNull()
    // e una proposta di una versione di prima, senza impronta, vale come sempre
    expect(erroreModifica(dopo, x.rev, { id: 'c', voce: x.muri, quantita: 3 })).toBeNull()
  })

  it('una voce senza righe lo dice', () => {
    const x = lavoro()
    expect(descriviModifica(x.l, x.rev, { id: 'm', voce: x.altra, misure: [{ l1: 4, l2: 2 }] })).toMatchObject({ righeOra: ['nessuna riga: quantità scritta'], righeDopo: ['4 × 2 = 8'] })
    expect(descriviModifica(x.l, x.rev, { id: 'm', voce: x.altra, categoria: 'X' }).righeOra).toBeUndefined()
  })
})

describe('2 · i lavori recenti', () => {
  const salva = (nome: string): string => { const f = join(dir, nome); writeFileSync(f, JSON.stringify({ kind: 'quadra-project', v: 1, ts: 1, tools: { lavoro: lavoro().l } })); return f }

  it('senza un lavoro aperto si elencano e si leggono; per proporre va aperto', async () => {
    const a = salva('a.quadra'), b = salva('b.quadra')
    ia.scriviRecenti(dir, [a, b, join(dir, 'sparito.quadra')])
    const e = (await chiama('elenco_lavori')).dati
    expect(e.map((x: any) => x.file)).toEqual([a, b])
    expect((await chiama('leggi_lavoro', { file: e[1].file })).dati.dati.oggetto).toBe('Piazza di Fantasia')
    const no = await chiama('leggi_lavoro')
    expect(no.errore).toBe(true)
    expect(no.testo).toContain(a); expect(no.testo).toContain(b)
    expect(no.testo).toMatch(/Per proporre qualcosa il lavoro deve essere aperto/)
    ia.scriviAperto(dir, 1, { percorso: a, nome: 'a', lavoro: lavoro().l })
    expect((await chiama('elenco_lavori')).dati[0]).toMatchObject({ file: a, apertoInQuadra: true })
  })

  it('scollegato l\'assistente l\'elenco sparisce', async () => {
    ia.scriviRecenti(dir, [salva('a.quadra')])
    ia.scriviRecenti(dir, null)
    expect(readdirSync(join(dir, 'ia'))).not.toContain('recenti.json')
    expect((await chiama('elenco_lavori')).testo).toMatch(/Nessun lavoro da elencare/)
  })

  it('con QUADRA_LAVORI i recenti fuori da quelle cartelle non si mostrano', async () => {
    const f = salva('a.quadra')
    ia.scriviRecenti(dir, [f])
    const altra = mkdtempSync(join(tmpdir(), 'quadra-lav-'))
    try {
      const c = { ...cfg, lavori: [altra] }
      expect((await chiama('elenco_lavori', {}, c)).dati).toEqual([])
      const no = await chiama('leggi_lavoro', {}, c)
      expect(no.errore).toBe(true); expect(no.testo).not.toContain(f)
      expect((await chiama('leggi_lavoro', { file: f }, c)).testo).toMatch(/QUADRA_LAVORI/)
    } finally { rmSync(altra, { recursive: true, force: true }) }
  })
})
