/**
 * FASE 9 — gli atti che si ripetono e le pratiche private. L'assistente completa gli
 * atti che ci sono già (sospensioni, proroghe, ordini di servizio, perizie: i dati che
 * il loro documento riporta) e, nella completa, propone le pratiche edilizie di un lavoro
 * privato. Niente entra finché l'utente non accetta; le regole sono quelle dei comandi.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { gestisci } from '../../scripts/mcp/protocollo'
import { STRUMENTI } from '../../scripts/mcp/strumenti'
import type { ConfigMcp } from '../../scripts/mcp/tipi'
import { aggiungiArticolo, aggiungiVoce, chiudi, nuovaPerizia, nuovoComputo, nuovoLavoro, promuoviAContratto, revisione, type Lavoro } from '../../src/shared/lavoro/modello'
import { aggiungiProroga, aggiungiSospensione, datiContabilita, impostaContabilita } from '../../src/shared/lavoro/contabilita'
import { aggiungiAtto, attiDi } from '../../src/shared/lavoro/atti'
import { aggiungiPacchetto, leggiPacchetto } from '../../src/shared/lavoro/proposte'
import { accettaCantiere, accettaCompleta, descriviCompleta, erroreCompleta } from '../../src/shared/lavoro/proposte-cantiere'
import { accettaPratica, errorePratica } from '../../src/shared/lavoro/proposte-progetto'
import { praticheDi } from '../../src/shared/lavoro/pratiche'
import { CON_DOCUMENTI } from '../edizione'

const ia = createRequire(import.meta.url)('../../ia.js')
const D = '01/12/2026'

let dir: string
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'quadra-atti-')) })
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** Un lavoro a contratto, con una sospensione, una proroga, un ordine di servizio e una perizia in bozza. */
function cantiere(): Lavoro {
  let l = nuovoLavoro({ oggetto: 'Scuola di Fantasia' })
  const c = nuovoComputo(l, { fase: 'esecutivo', data: D }); l = c.lavoro
  const a = aggiungiArticolo(l, c.id, { codice: 'F.01.001', descrizione: 'Demolizione di pavimentazione', um: 'm²', prezzo: 12.5, origine: 'prezzario' }); l = a.lavoro
  l = aggiungiVoce(l, c.id, { articolo: a.id, quantita: 10 }).lavoro
  l = chiudi(l, c.id, D)
  l = promuoviAContratto(l, c.id, { data: D }).lavoro
  l = impostaContabilita(l, { dataConsegna: D })
  l = aggiungiSospensione(l, { dal: '10/12/2026', al: '20/12/2026' })
  l = aggiungiProroga(l, { data: '15/12/2026', giorni: 20 })
  l = aggiungiAtto(l, 'ordine', '05/12/2026').lavoro
  l = nuovaPerizia(l, { data: '18/12/2026' }).lavoro
  return l
}

const pacchetto = (l: Lavoro, extra: Record<string, unknown>): { l: Lavoro; pk: string } => {
  const p = leggiPacchetto({ id: 'pk1', ts: 1, da: 'Prova', voci: [], ...extra })
  return { l: aggiungiPacchetto(l, p), pk: p.id }
}

async function chiama(cfg: ConfigMcp, name: string, args: Record<string, unknown> = {}) {
  const r = await gestisci({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, STRUMENTI, cfg, { nome: 'quadra', versione: '0' }) as any
  const testo = r.result.content[0].text as string
  let dati: any = null
  try { dati = JSON.parse(testo) } catch { /* un errore in chiaro */ }
  return { errore: !!r.result.isError, testo, dati }
}

describe('completare gli atti che ci sono', () => {
  it('sospensione, proroga, ordine di servizio, perizia: i dati vanno nell\'atto, si vede com\'erano', () => {
    const l0 = cantiere()
    const perizia = l0.revisioni.find((r) => r.tipo === 'perizia')!
    const { l, pk } = pacchetto(l0, { completa: [
      { id: 's', atto: 'sospensione', data: '10/12/2026', motivo: 'Gelo persistente', statoLavori: 'Scavi eseguiti, getti da fare', cautele: 'Scavi recintati' },
      { id: 'p', atto: 'proroga', data: '15/12/2026', motivo: 'Ritardo nella fornitura', concessaCon: 'nota del RUP prot. 123' },
      { id: 'o', atto: 'atto', tipoAtto: 'ordine', numero: 1, oggetto: 'Recinzione dell\'area', testo: 'Si ordina di recintare.\n\nEntro tre giorni.' },
      { id: 'z', atto: 'perizia', revisione: 'rev.02', motivazione: 'Sorpresa geologica nello scavo' },
    ] })
    expect(descriviCompleta(l, l.proposte![0]!.completa![0]!)).toMatchObject({ atto: 'Sospensione del 10/12/2026 (ripresa il 20/12/2026)', campi: [{ campo: 'causa', ora: '', dopo: 'Gelo persistente' }, { campo: 'stato dei lavori' }, { campo: 'cautele' }] })
    const r = accettaCantiere(l, pk)
    expect(r).toMatchObject({ accettate: 4, restano: 0 })
    const d = datiContabilita(r.lavoro)
    expect(d.sospensioni[0]).toMatchObject({ motivo: 'Gelo persistente', statoLavori: 'Scavi eseguiti, getti da fare', cautele: 'Scavi recintati' })
    expect(d.proroghe[0]).toMatchObject({ motivo: 'Ritardo nella fornitura', atto: 'nota del RUP prot. 123' })
    expect(attiDi(r.lavoro).liberi[0]).toMatchObject({ oggetto: 'Recinzione dell\'area', testo: 'Si ordina di recintare.\n\nEntro tre giorni.' })
    expect(revisione(r.lavoro, perizia.id).motivazione).toBe('Sorpresa geologica nello scavo')
    expect(r.lavoro.proposte).toBeUndefined()
  })

  it('un atto che non c\'è, una relazione al RUP nel privato, un completamento che non aggiunge niente', () => {
    const l = cantiere()
    expect(erroreCompleta(l, { id: 'x', atto: 'sospensione', data: '01/01/2027', motivo: 'x' })).toMatch(/Non c'è una sospensione del 01\/01\/2027/)
    expect(erroreCompleta(l, { id: 'x', atto: 'atto', tipoAtto: 'ordine', numero: 4, testo: 'x' })).toMatch(/ordine di servizio n\. 4/)
    expect(erroreCompleta(l, { id: 'x', atto: 'perizia', revisione: 'rev.09', motivazione: 'x' })).toMatch(/perizia «rev\.09»/)
    const priv = aggiungiAtto(impostaContabilita(l, { privato: true }), 'relazioneRup', '06/12/2026').lavoro
    expect(erroreCompleta(priv, { id: 'x', atto: 'atto', tipoAtto: 'relazioneRup', numero: 1, testo: 'x' })).toMatch(/RUP/)
    expect(() => leggiPacchetto({ id: 'a', ts: 1, da: 'x', voci: [], completa: [{ atto: 'proroga', data: '15/12/2026' }] })).toThrow(/non aggiunge niente/)
    expect(() => leggiPacchetto({ id: 'a', ts: 1, da: 'x', voci: [], completa: [{ atto: 'sospensione', motivo: 'x' }] })).toThrow(/quale sospensione/)
    // accettata una volta, la proposta non c'è più
    const { l: l2, pk } = pacchetto(l, { completa: [{ id: 'p', atto: 'proroga', data: '15/12/2026', motivo: 'Pioggia' }] })
    const dopo = accettaCompleta(l2, pk, 'p')
    expect(() => accettaCompleta(dopo, pk, 'p')).toThrow(/non trovata/)
  })
})

describe('le pratiche edilizie del privato', () => {
  const privato = (): Lavoro => impostaContabilita(nuovoLavoro({ oggetto: 'Casa di Fantasia' }), { privato: true, pratiche: [{ id: 'pr1', tipo: 'scia' }] })

  it('una nuova in fondo, una che c\'è completata; il titolo deve stare nella normativa del lavoro', () => {
    const { l, pk } = pacchetto(privato(), { pratiche: [
      { id: 'n', tipo: 'pdc-sanatoria', nome: 'Sanatoria della tettoia', data: '02/12/2026' },
      { id: 'c', pratica: 'pr1', estremi: 'SUE n. 45/2026, prot. 9876' },
    ] })
    let x = accettaPratica(l, pk, 'n')
    x = accettaPratica(x, pk, 'c')
    expect(praticheDi(x).map((p) => [p.tipo, p.nome ?? '', p.estremi ?? ''])).toEqual([['scia', '', 'SUE n. 45/2026, prot. 9876'], ['pdc-sanatoria', 'Sanatoria della tettoia', '']])
    expect(x.proposte).toBeUndefined()
    // l'autotutela c'è solo nel codice FVG
    const naz = impostaContabilita(privato(), { ambitoNormativo: 'nazionale' } as never)
    expect(errorePratica(naz, { id: 'a', tipo: 'autotutela' })).toMatch(/non c'è nella normativa del lavoro/)
    expect(errorePratica(privato(), { id: 'a', tipo: 'libera' })).toMatch(/non è un titolo abilitativo con una pratica/)
    expect(errorePratica(impostaContabilita(privato(), { privato: false }), { id: 'a', tipo: 'scia' })).toMatch(/privati/)
    expect(errorePratica(privato(), { id: 'a', pratica: 'nessuna', data: D })).toMatch(/Non c'è una pratica/)
  })
})

describe('il server', () => {
  it('leggi_atti dice cosa manca; proponi_cantiere «completa» manda e rifiuta quel che non si applica', async () => {
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'Scuola', lavoro: cantiere() })
    const cfg = { prezzari: dir, lavori: [], dati: dir, cliente: 'Assistente di prova' }
    const at = await chiama(cfg, 'leggi_atti')
    expect(at.errore).toBe(false)
    expect(at.dati.sospensioni[0]).toMatchObject({ data: '10/12/2026', manca: ['motivo', 'statoLavori', 'cautele'] })
    expect(at.dati.proroghe[0].manca).toEqual(['motivo', 'concessaCon'])
    expect(at.dati.atti[0]).toMatchObject({ tipoAtto: 'ordine', numero: 1, manca: ['oggetto', 'testo'] })
    expect(at.dati.perizie[0]).toMatchObject({ revisione: 'rev.02', manca: ['motivazione', 'casoArt120'] })
    const ok = await chiama(cfg, 'proponi_cantiere', { completa: [{ atto: 'sospensione', data: '10/12/2026', motivo: 'Gelo' }] })
    expect(ok.errore).toBe(false)
    expect(ok.dati.inviate.completa).toBe(1)
    expect(ok.dati.completa[0].campi[0]).toEqual({ campo: 'causa', ora: '', dopo: 'Gelo' })
    const no = await chiama(cfg, 'proponi_cantiere', { completa: [{ atto: 'proroga', data: '01/02/2027', motivo: 'x' }] })
    expect(no.errore).toBe(true)
    expect(no.testo).toMatch(/Non c'è una proroga del 01\/02\/2027/)
  })

  it.runIf(CON_DOCUMENTI)('proponi_pratiche, solo nel privato e coi titoli della sua normativa', async () => {
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'Casa', lavoro: impostaContabilita(nuovoLavoro({ oggetto: 'Casa di Fantasia' }), { privato: true }) })
    const cfg = { prezzari: dir, lavori: [], dati: dir, cliente: 'Assistente di prova' }
    const ok = await chiama(cfg, 'proponi_pratiche', { pratiche: [{ tipo: 'scia', nome: 'SCIA del cappotto', data: '03/12/2026' }] })
    expect(ok.errore).toBe(false)
    expect(ok.dati.pratiche[0]).toBe('Pratica nuova: SCIA del cappotto · presentata il 03/12/2026')
    const no = await chiama(cfg, 'proponi_pratiche', { pratiche: [{ tipo: 'permesso' }] })
    expect(no.errore).toBe(true)
    expect(no.testo).toMatch(/I titoli della normativa del lavoro \(L\.R\. FVG 19\/2009\): .*scia \(SCIA\)/)
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'Scuola', lavoro: cantiere() })
    expect((await chiama(cfg, 'proponi_pratiche', { pratiche: [{ tipo: 'scia' }] })).testo).toMatch(/pubblico/)
  })

  it.runIf(!CON_DOCUMENTI)('nella community proponi_pratiche non c\'è', () => {
    expect(STRUMENTI.some((s) => s.nome === 'proponi_pratiche')).toBe(false)
  })
})
