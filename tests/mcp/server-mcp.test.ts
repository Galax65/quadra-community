/**
 * Server MCP di Quadra (scripts/mcp) — prima fase, sola lettura.
 * Dati di fantasia: un prezzario di tre voci e un lavoro con un computo,
 * scritti in una cartella temporanea.
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { gestisci, type Risposta } from '../../scripts/mcp/protocollo'
import { STRUMENTI, STRUMENTI_BASE } from '../../scripts/mcp/strumenti'
import type { ConfigMcp } from '../../scripts/mcp/tipi'
import { aggiungiArticolo, aggiungiVoce, nuovoComputo, nuovoLavoro } from '../../src/shared/lavoro/modello'
import { packPrezzario } from '../../src/shared/prezzari/pack'
import { bundleProgettoQuadra } from '../../src/shared/progetto-quadra'
import type { PriceRow } from '../../src/tools/computo/engine/types'

const riga = (codice: string, desc: string, um: string, prezzo: number): PriceRow => ({
  codice, desc_short: desc, declaratoria: `${desc}, compreso ogni onere`, um, prezzo, importo_netto: 0, ru: 30,
  liv1: 'Opere edili', liv2: 'Demolizioni', liv3: '', liv4: '', materia: '', disciplina: '', sistema: '',
  attivita: '', settore: '', keywords: '', tipologia: '', regione: 'Fantasia', anno: '2026',
})

let dir: string
let cfg: ConfigMcp
let file: string
const info = { nome: 'quadra', versione: '0.0.0' }

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'quadra-mcp-'))
  const prezzari = join(dir, 'prezzari'); mkdirSync(prezzari)
  const rows = [
    riga('F.01.001', 'Demolizione di pavimentazione in piastrelle', 'm²', 12.5),
    riga('F.01.002', 'Demolizione di massetto in calcestruzzo', 'm²', 18),
    riga('F.02.001', 'Tubo corrugato in pvc diametro 32 mm', 'm', 2.1),
  ]
  writeFileSync(join(prezzari, 'fantasia-2026.json.gz'), gzipSync(JSON.stringify(packPrezzario({ regione: 'Fantasia', anno: '2026', family: 'test', source: 'test', count: rows.length }, rows))))
  // lo stesso pacchetto nella forma dell'app installata (scripts/bundle-prezzari.mjs)
  mkdirSync(join(prezzari, '_bundle'))
  const gz = gzipSync(JSON.stringify(packPrezzario({ regione: 'Utopia', anno: '2025', family: 'test', source: 'test', count: 1 }, [rows[2]!])))
  writeFileSync(join(prezzari, '_bundle', 'utopia-2025.js'), `(window.__PRZ=window.__PRZ||{})["utopia-2025"]=${JSON.stringify(gz.toString('base64'))};\n`)
  writeFileSync(join(prezzari, '_bundle', 'manifest.js'), 'window.__PRZ_MANIFEST=[];\n')

  const lavori = join(dir, 'lavori'); mkdirSync(lavori)
  let l = nuovoLavoro({ oggetto: 'Scuola di Fantasia', comune: 'Paperopoli' })
  const c = nuovoComputo(l, { fase: 'esecutivo', data: '01/12/2026' }); l = c.lavoro
  const a1 = aggiungiArticolo(l, c.id, { codice: 'F.01.001', descrizione: 'Demolizione di pavimentazione in piastrelle', um: 'm²', prezzo: 12.5, origine: 'prezzario' }); l = a1.lavoro
  const a2 = aggiungiArticolo(l, c.id, { codice: 'NP.01', descrizione: 'Ponteggio di servizio', um: 'corpo', prezzo: 800, origine: 'np', sicurezza: true }); l = a2.lavoro
  l = aggiungiVoce(l, c.id, { articolo: a1.id, quantita: 25, categoria: 'Edile · Demolizioni' }).lavoro
  l = aggiungiVoce(l, c.id, { articolo: a2.id, quantita: 1, categoria: 'Sicurezza' }).lavoro
  file = join(lavori, 'scuola.quadra')
  writeFileSync(file, JSON.stringify(bundleProgettoQuadra({ lavoro: l })))
  writeFileSync(join(dir, 'fuori.quadra'), JSON.stringify(bundleProgettoQuadra({ lavoro: l })))
  cfg = { prezzari, lavori: [lavori] }
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

let seq = 0
async function chiama(nome: string, args: Record<string, unknown> = {}): Promise<{ errore: boolean; testo: string; dati: any }> {
  const r = await gestisci({ jsonrpc: '2.0', id: ++seq, method: 'tools/call', params: { name: nome, arguments: args } }, STRUMENTI, cfg, info)
  const res = (r as Extract<Risposta, { result: unknown }>).result as { content: { text: string }[]; isError: boolean }
  const testo = res.content[0]!.text
  let dati: unknown = null
  try { dati = JSON.parse(testo) } catch { /* messaggio d'errore */ }
  return { errore: res.isError, testo, dati }
}

describe('server MCP — protocollo', () => {
  it('initialize risponde con la versione chiesta, se la conosce, e dice che non modifica il lavoro da sé', async () => {
    const r = await gestisci({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } }, STRUMENTI, cfg, info) as any
    expect(r.result.protocolVersion).toBe('2025-06-18')
    expect(r.result.capabilities.tools).toBeTruthy()
    expect(r.result.instructions).toMatch(/Non modifica mai il lavoro/)
    const r2 = await gestisci({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '1999-01-01' } }, STRUMENTI, cfg, info) as any
    expect(r2.result.protocolVersion).toBe('2025-11-25')
  })

  it('le notifiche non hanno risposta; un metodo sconosciuto è un errore JSON-RPC', async () => {
    expect(await gestisci({ jsonrpc: '2.0', method: 'notifications/initialized' }, STRUMENTI, cfg, info)).toBeNull()
    const r = await gestisci({ jsonrpc: '2.0', id: 3, method: 'resources/list' }, STRUMENTI, cfg, info) as any
    expect(r.error.code).toBe(-32601)
  })

  it('tools/list: tutti gli strumenti, con schema e marcati in sola lettura', async () => {
    const r = await gestisci({ jsonrpc: '2.0', id: 4, method: 'tools/list' }, STRUMENTI, cfg, info) as any
    const nomi = r.result.tools.map((t: { name: string }) => t.name)
    expect(nomi).toEqual(expect.arrayContaining(STRUMENTI_BASE.map((s) => s.nome)))
    expect(new Set(nomi).size).toBe(nomi.length)
    for (const t of r.result.tools) {
      expect(t.name).toMatch(/^[a-z_]+$/)
      expect(t.inputSchema.type).toBe('object')
      expect(t.annotations.readOnlyHint).toBe(!/^(proponi|ritira)_/.test(t.name))
      expect(t.annotations.destructiveHint).toBe(false)
    }
  })

  it('nessuno strumento scrive nel lavoro: leggono, cercano o elencano; solo proponi_ manda proposte da rivedere (e ritira_ toglie le proprie)', () => {
    for (const s of STRUMENTI_BASE) {
      if (s.propone) expect(s.nome).toMatch(/^(proponi|ritira)_/)
      else expect(s.nome).toMatch(/^(elenco|cerca|leggi|voce|voci|riepilogo|tavole|sezioni|campi|parte|controlla|stato|esito|confronta)_/)
    }
  })
})

describe('server MCP — prezzari', () => {
  it('elenco_prezzari e cerca_prezzario col motore del computo', async () => {
    const el = await chiama('elenco_prezzari')
    expect(el.dati).toEqual([expect.objectContaining({ slug: 'fantasia-2026', voci: 3 }), expect.objectContaining({ slug: 'utopia-2025', regione: 'Utopia', voci: 1 })])
    const c = await chiama('cerca_prezzario', { prezzario: 'fantasia-2026', testo: 'demolizione pavimentazione' })
    expect(c.errore).toBe(false)
    expect(c.dati.voci[0]).toMatchObject({ codice: 'F.01.001', um: 'm²', prezzo: 12.5 })
    expect(c.dati.voci.some((v: { codice: string }) => v.codice === 'F.02.001')).toBe(false)
  })

  it('si legge anche un prezzario nella forma installata dall\'app (_bundle/<slug>.js)', async () => {
    const c = await chiama('cerca_prezzario', { prezzario: 'utopia-2025', testo: 'tubo corrugato' })
    expect(c.dati.voci).toEqual([expect.objectContaining({ codice: 'F.02.001' })])
  })

  it('voce_prezzario dà la descrizione estesa; codice o prezzario sbagliati sono errori leggibili', async () => {
    const v = await chiama('voce_prezzario', { prezzario: 'fantasia-2026', codice: 'f.01.002' })
    expect(v.dati).toMatchObject({ codice: 'F.01.002', estesa: expect.stringContaining('compreso'), capitolo: 'Opere edili › Demolizioni', manodoperaPct: 30 })
    expect((await chiama('voce_prezzario', { prezzario: 'fantasia-2026', codice: 'X' })).errore).toBe(true)
    const no = await chiama('cerca_prezzario', { prezzario: 'manca', testo: 'tubo' })
    expect(no.errore).toBe(true)
    expect(no.testo).toMatch(/fantasia-2026/)
    expect((await chiama('cerca_prezzario', { prezzario: '../x', testo: 'tubo' })).errore).toBe(true)
  })
})

describe('server MCP — lavori', () => {
  it('elenco_lavori trova i .quadra nelle cartelle permesse', async () => {
    const r = await chiama('elenco_lavori')
    expect(r.dati.map((x: { file: string }) => x.file)).toEqual([expect.stringMatching(/scuola\.quadra$/)])
  })

  it('leggi_lavoro: dati, revisioni con gli importi del modello', async () => {
    const r = await chiama('leggi_lavoro', { file })
    expect(r.dati.dati).toMatchObject({ oggetto: 'Scuola di Fantasia', comune: 'Paperopoli' })
    expect(r.dati.revisioni).toHaveLength(1)
    expect(r.dati.revisioni[0]).toMatchObject({ sigla: 'rev.00', tipo: 'computo esecutivo', voci: 2, importi: { lavori: 312.5, sicurezza: 800, totale: 1112.5 } })
  })

  it('riepilogo_computo per categoria, con i nuovi prezzi', async () => {
    const r = await chiama('riepilogo_computo', { file, revisione: 'rev.00' })
    expect(r.dati.categorie).toEqual([
      { categoria: 'Edile · Demolizioni', voci: 1, importo: 312.5 },
      { categoria: 'Sicurezza', voci: 1, importo: 800 },
    ])
    expect(r.dati.nuoviPrezzi).toBe(1)
    expect((await chiama('riepilogo_computo', { file, revisione: '7' })).testo).toMatch(/non trovata/)
  })

  it('voci_computo a pagine e per categoria; cerca_elenco_prezzi negli articoli del lavoro', async () => {
    const tutte = await chiama('voci_computo', { file })
    expect(tutte.dati.totale).toBe(2)
    expect(tutte.dati.voci[0]).toMatchObject({ codice: 'F.01.001', quantita: 25, prezzo: 12.5, importo: 312.5 })
    const sic = await chiama('voci_computo', { file, categoria: 'sicurezza' })
    expect(sic.dati.voci).toEqual([expect.objectContaining({ codice: 'NP.01', sicurezza: true })])
    const cerca = await chiama('cerca_elenco_prezzi', { file, testo: 'ponteggio' })
    expect(cerca.dati).toEqual([expect.objectContaining({ codice: 'NP.01', origine: 'np', usi: 1 })])
  })

  it('fuori dalle cartelle permesse, o un file che non è di Quadra, non si legge', async () => {
    const fuori = await chiama('leggi_lavoro', { file: join(dir, 'fuori.quadra') })
    expect(fuori.errore).toBe(true)
    expect(fuori.testo).toMatch(/QUADRA_LAVORI/)
    expect((await chiama('leggi_lavoro', { file: join(dir, 'prezzari', 'fantasia-2026.json.gz') })).testo).toMatch(/solo file di Quadra/)
    expect((await chiama('leggi_lavoro', {})).errore).toBe(true)
  })
})
