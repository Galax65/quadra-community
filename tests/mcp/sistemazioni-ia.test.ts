/**
 * Il collegamento con l'assistente dopo un lavoro vero (22/12/2026): prezzari importati,
 * codici non trovati, cambio e rimozione di articoli, modifica di un'analisi, ritiro e
 * conteggio delle proposte. Dati di fantasia.
 */
import { mkdtempSync, readFileSync, rmSync, utimesSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { gestisci } from '../../scripts/mcp/protocollo'
import { STRUMENTI } from '../../scripts/mcp/strumenti'
import type { ConfigMcp } from '../../scripts/mcp/tipi'
import { calcolaAnalisi, incidenzaManodopera } from '../../src/shared/compositore/analisi-prezzi'
import { aggiungiRigaAnalisi, analisiDi, applicaAnalisi, modificaAnalisi, nuovaAnalisi } from '../../src/shared/lavoro/analisi'
import { aggiungiArticolo, aggiungiVoce, chiudi, modificaVoce, nuovoComputo, nuovoLavoro, revisione, type Lavoro } from '../../src/shared/lavoro/modello'
import { accettaPacchetto, accettaProposta, aggiungiPacchetto, analisiDaProposta, contaProposte, correggiCodiceProposta, fonteProposta, leggiPacchetto, type RigaPerProposta } from '../../src/shared/lavoro/proposte'
import { accettaModifica, erroreModifica } from '../../src/shared/lavoro/proposte-cantiere'
import { accettaArticolo, accettaModificaAnalisi, confrontaAnalisi, erroreArticolo, erroreModificaAnalisi } from '../../src/shared/lavoro/proposte-progetto'
import { applicaRichiesta, leggiRichiesta } from '../../src/shared/lavoro/richieste'
import { impacchettaImportato, pianoCopia } from '../../src/shared/prezzari/per-assistente'
import { statoProfilo } from '../../src/shared/studio/profilo'
import type { PriceRow } from '../../src/tools/computo/engine/types'
import { CON_DOCUMENTI } from '../edizione'

const ia = createRequire(import.meta.url)('../../ia.js')
const D = '01/12/2026'
let dir: string
let cfg: ConfigMcp
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'quadra-sist-')); cfg = { prezzari: join(dir, 'nessuno'), lavori: [], dati: dir, cliente: 'Assistente di prova' } })
afterEach(() => rmSync(dir, { recursive: true, force: true }))

async function chiama(name: string, args: Record<string, unknown> = {}, c = cfg) {
  const r = await gestisci({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, STRUMENTI, c, { nome: 'quadra', versione: '0' }) as any
  const t = r.result.content[0].text as string
  let dati: any = null
  try { dati = JSON.parse(t) } catch { /* errore */ }
  return { errore: r.result.isError as boolean, testo: t, dati }
}

// come può arrivare da un file importato: senza tutti i campi dell'elenco ufficiale
const voci = [
  { codice: 'Z.01.B', desc_short: 'Pavimentazione in betonelle', um: 'm²', prezzo: 42.5, ru: 30 },
  { codice: 'Z.02.A', desc_short: 'Cordonata in calcestruzzo', um: 'm', prezzo: 18 },
] as PriceRow[]
function importa(filename = 'Prezzario di Fantasia 2026.xlsx', rows = voci, salvato = 1): string {
  const [w] = pianoCopia([{ filename, salvato, n: rows.length }], []).scrivi
  return ia.scriviPrezzario(dir, { id: w!.id, firma: w!.firma, pacchetto: JSON.stringify(impacchettaImportato({ filename, regione: 'Fantasia', anno: '2026' }, rows)) })
}

/** Un computo con una voce misurata, un articolo libero e l'analisi AP.01 che ne fa un altro. */
function lavoro(): { l: Lavoro; rev: string; voce: string; an: string } {
  let l = nuovoLavoro({ oggetto: 'Piazza di Fantasia' })
  const c = nuovoComputo(l, { fase: 'esecutivo', data: D }); l = c.lavoro
  const a = aggiungiArticolo(l, c.id, { codice: 'F.01', descrizione: 'Pavimentazione', um: 'm²', prezzo: 30, origine: 'prezzario' }); l = a.lavoro
  l = aggiungiArticolo(l, c.id, { codice: 'F.99', descrizione: 'Mai usato', um: 'm', prezzo: 5, origine: 'prezzario' }).lavoro
  const v = aggiungiVoce(l, c.id, { articolo: a.id, categoria: 'Finiture' })
  l = modificaVoce(v.lavoro, c.id, v.id, { misure: [{ descrizione: 'piazza', quantita: 20, n: null, l1: 5, l2: 4, h: null }] })
  l = aggiungiVoce(l, c.id, { articolo: a.id, quantita: 1, categoria: 'Altro' }).lavoro
  const n = nuovaAnalisi(l, { codice: 'AP.01', descrizioneBreve: 'Parapetto', um: 'm' }); l = n.lavoro
  l = aggiungiRigaAnalisi(l, n.id, { tipo: 'manodopera', descrizione: 'operaio', um: 'h', quantita: 2, prezzoUnitario: 30 })
  l = aggiungiRigaAnalisi(l, n.id, { tipo: 'materiale', descrizione: 'acciaio', um: 'kg', quantita: 10, prezzoUnitario: 4 })
  return { l, rev: c.id, voce: v.id, an: n.id }
}
const trovata: RigaPerProposta = { codice: 'Z.01.B', desc_short: 'Pavimentazione in betonelle', um: 'm²', prezzo: 42.5, ru: 30, da: { id: 'arc:Prezzario di Fantasia 2026.xlsx', nome: 'Fantasia 2026', regione: 'Fantasia', anno: '2026' } }

describe('1 · i prezzari importati', () => {
  it('importato, il server lo trova con tutti e tre gli strumenti; tolto, sparisce', async () => {
    expect((await chiama('elenco_prezzari')).dati).toEqual([])
    const slug = importa()
    expect(slug).toBe('importato-prezzario-di-fantasia-2026')
    expect((await chiama('elenco_prezzari')).dati).toEqual([expect.objectContaining({ slug, regione: 'Fantasia', voci: 2, origine: 'importato (Prezzario di Fantasia 2026.xlsx)' })])
    expect((await chiama('cerca_prezzario', { prezzario: slug, testo: 'betonelle' })).dati.voci[0]).toMatchObject({ codice: 'Z.01.B', prezzo: 42.5 })
    expect((await chiama('voce_prezzario', { prezzario: 'arc:Prezzario di Fantasia 2026.xlsx', codice: 'z.01.b' })).dati).toMatchObject({ codice: 'Z.01.B', manodoperaPct: 30 })
    ia.togliPrezzario(dir, 'arc:Prezzario di Fantasia 2026.xlsx')
    expect((await chiama('elenco_prezzari')).dati).toEqual([])
    expect((await chiama('voce_prezzario', { prezzario: slug, codice: 'Z.01.B' })).errore).toBe(true)
  })

  it('reimportato, la copia si aggiorna con lo stesso slug; due file dal nome simile non si pestano', async () => {
    const slug = importa()
    await chiama('voce_prezzario', { prezzario: slug, codice: 'Z.01.B' })
    expect(importa(undefined, [{ ...voci[0]!, prezzo: 50 }], 2)).toBe(slug)
    expect(importa('Prezzario di Fantasia 2026.xml')).toBe(`${slug}-2`)
    expect((await chiama('voce_prezzario', { prezzario: slug, codice: 'Z.01.B' })).dati.prezzo).toBe(50)
    expect(ia.prezzariCopiati(dir)).toHaveLength(2)
    ia.svuotaPrezzari(dir)
    expect((await chiama('elenco_prezzari')).dati).toEqual([])
  })

  it('rilegge il prezzo se la nuova copia ha la stessa data di modifica', async () => {
    const slug = importa()
    const file = join(ia.cartellaPrezzari(dir), `${slug}.json.gz`)
    const data = new Date('2026-01-01T00:00:00Z')
    const prezzo = async () => (await chiama('voce_prezzario', { prezzario: slug, codice: 'Z.01.B' })).dati.prezzo
    utimesSync(file, data, data)
    expect(await prezzo()).toBe(42.5)
    importa(undefined, [{ ...voci[0]!, prezzo: 50 }, voci[1]!], 2)
    utimesSync(file, data, data)
    expect(await prezzo()).toBe(50)
  })

  it('il piano della copia: solo quelli nuovi o cambiati, e via quelli tolti', () => {
    const p = pianoCopia([{ filename: 'a', salvato: 1, n: 3 }, { filename: 'b', salvato: 2, n: 3 }, { filename: 'vuoto', salvato: 1, n: 0 }], [{ id: 'arc:a', firma: '1|3' }, { id: 'arc:b', firma: '1|3' }, { id: 'arc:c', firma: '1|1' }])
    expect(p.scrivi.map((x) => x.id)).toEqual(['arc:b'])
    expect(p.togli).toEqual(['arc:c'])
  })
})

describe('2 · un codice non trovato', () => {
  it('lavoro senza prezzari registrati: il server lo trova fra gli importati, e porta l\'id di Quadra', async () => {
    importa(); const { l } = lavoro()
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'P', lavoro: l })
    const r = await chiama('proponi_voci', { voci: [{ codice: 'z.01.b', quantita: 3 }, { codice: 'NIENTE.1', quantita: 1 }] })
    expect(r.dati.voci[0]).toMatchObject({ esito: expect.stringMatching(/nel prezzario importato/), um: 'm²', prezzo: 42.5 })
    expect(r.dati.voci[1]).toMatchObject({ nonTrovato: true, esito: expect.stringMatching(/non si può accettare/) })
    const [x] = ia.proposteInAttesa(dir)
    expect(x.pacchetto.voci[0]).toMatchObject({ codice: 'Z.01.B', prezzario: 'arc:Prezzario di Fantasia 2026.xlsx' })
    expect(x.pacchetto.voci[0].trovata).toBeUndefined()
  })

  it('trovato: la voce entra con unità e prezzo giusti, e il prezzario si registra nel lavoro', () => {
    const { l, rev } = lavoro()
    const p = leggiPacchetto({ id: 'ia-1', voci: [{ codice: 'Z.01.B', quantita: 3, prezzario: trovata.da!.id }] })
    p.voci[0]!.trovata = trovata
    const y = aggiungiPacchetto(l, p)
    const x = accettaProposta(y, rev, 'ia-1', p.voci[0]!, fonteProposta(y, rev, p.voci[0]!))
    const r = revisione(x.lavoro, rev), v = r.voci.find((w) => w.id === x.voce)!
    expect(r.articoli.find((a) => a.id === v.articolo)).toMatchObject({ codice: 'Z.01.B', um: 'm²', prezzo: 42.5, incMdo: 30, origine: 'prezzario' })
    expect(x.lavoro.prezzari).toEqual([trovata.da])
  })

  it('inesistente: non si accetta e non nasce nessun NP.IA; corretto il codice sì', () => {
    const { l, rev } = lavoro()
    const p = leggiPacchetto({ id: 'ia-2', voci: [{ codice: '16.5.EQ4.01.B', quantita: 3 }, { codice: 'F.01', quantita: 2 }, { descrizione: 'Lavorazione senza codice', um: 'cad' }] })
    p.voci[0]!.trovata = null
    const y = aggiungiPacchetto(l, p), v = p.voci[0]!
    expect(fonteProposta(y, rev, v)).toEqual({ tipo: 'mancante', codice: '16.5.EQ4.01.B' })
    expect(() => accettaProposta(y, rev, 'ia-2', v, fonteProposta(y, rev, v))).toThrow(/non si trova/)
    const e = accettaPacchetto(y, rev, 'ia-2')
    expect(e).toMatchObject({ voci: 2, restano: 1 })
    // solo quella senza codice è un nuovo prezzo
    expect(revisione(e.lavoro, rev).articoli.filter((a) => a.codice.startsWith('NP.IA')).map((a) => a.descrizione)).toEqual(['Lavorazione senza codice'])
    expect(e.lavoro.proposte![0]!.voci.map((x) => x.codice)).toEqual(['16.5.EQ4.01.B'])
    const c = correggiCodiceProposta(e.lavoro, 'ia-2', v.id, 'Z.01.B', trovata, trovata.da!.id)
    expect(accettaPacchetto(c, rev, 'ia-2')).toMatchObject({ voci: 1, restano: 0 })
  })
})

describe('3 · cambiare l\'articolo di una voce', () => {
  it('la voce tiene id, posto, misure e categoria: cambia solo l\'articolo', () => {
    const { l, rev, voce } = lavoro()
    const p = leggiPacchetto({ id: 'ia-3', voci: [], modifiche: [{ voce, codice: 'Z.01.B' }] })
    p.modifiche![0]!.trovata = trovata
    const x = accettaModifica(aggiungiPacchetto(l, p), 'ia-3', p.modifiche![0]!.id)
    const prima = revisione(l, rev), dopo = revisione(x, rev)
    expect(dopo.voci.map((v) => v.id)).toEqual(prima.voci.map((v) => v.id))
    expect({ ...dopo.voci[0], articolo: '' }).toEqual({ ...prima.voci[0], articolo: '' })
    expect(dopo.articoli.find((a) => a.id === dopo.voci[0]!.articolo)).toMatchObject({ codice: 'Z.01.B', prezzo: 42.5 })
    expect(dopo.voci[1]).toEqual(prima.voci[1])
    expect(x.proposte).toBeUndefined()
  })

  it('con un\'analisi del lavoro, o un articolo dell\'elenco; un codice che non c\'è si rifiuta', () => {
    const { l, rev, voce, an } = lavoro()
    const con = (m: Record<string, unknown>) => leggiPacchetto({ id: 'ia-4', voci: [], modifiche: [{ voce, ...m }] })
    const p = con({ analisi: 'ap.01', quantita: 7 })
    const x = revisione(accettaModifica(aggiungiPacchetto(l, p), 'ia-4', p.modifiche![0]!.id), rev)
    expect(x.articoli.find((a) => a.id === x.voci[0]!.articolo)).toMatchObject({ analisi: an, codice: 'AP.01', prezzo: 126.5 })
    expect(x.voci[0]!.quantita).toBe(7)
    expect(erroreModifica(l, rev, con({ codice: 'F.99' }).modifiche![0]!)).toBeNull()
    expect(erroreModifica(l, rev, con({ codice: 'X.X' }).modifiche![0]!)).toMatch(/non trovato/)
    expect(() => con({ codice: 'F.99', togli: true })).toThrow(/togliere/)
  })

  it('il server cerca il codice e dice com\'è e come sarà; rifiuta quello che non trova', async () => {
    importa(); const { l, voce } = lavoro()
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'P', lavoro: l })
    const ok = await chiama('proponi_cantiere', { modifiche: [{ voce, codice: 'Z.02.A' }] })
    expect(ok.dati.modifiche[0]).toMatchObject({ voce: expect.stringMatching(/^F\.01/), dopo: expect.stringMatching(/Z\.02\.A.*unità cambia da m² a m/) })
    expect((await chiama('proponi_cantiere', { modifiche: [{ voce, codice: 'NO.1' }] })).testo).toMatch(/«NO\.1» non trovato/)
  })
})

describe('4 · togliere un articolo', () => {
  it('libero si toglie; usato da una voce no', () => {
    const { l, rev } = lavoro()
    const p = leggiPacchetto({ id: 'ia-5', voci: [], articoli: [{ articolo: 'F.99', togli: true }] })
    expect(revisione(accettaArticolo(aggiungiPacchetto(l, p), 'ia-5', p.articoli![0]!.id), rev).articoli.map((a) => a.codice)).toEqual(['F.01'])
    expect(erroreArticolo(l, rev, { id: 'z', articolo: 'F.01', togli: true })).toMatch(/usato da 2 voci/)
    expect(() => leggiPacchetto({ id: 'v', voci: [], articoli: [{ articolo: 'F.99', togli: true, prezzo: 1 }] })).toThrow(/togliere/)
  })
})

describe('5 · modificare un\'analisi che c\'è', () => {
  it('righe tenute, cambiate, nuove e tolte; percentuali; il confronto prima e dopo', () => {
    const { l, rev, an } = lavoro()
    const p = leggiPacchetto({ id: 'ia-6', voci: [], analisiModifiche: [{ analisi: 'AP.01', utileImpresaPct: 0, speseGeneraliPct: 0, righe: [{ riga: 1, quantita: 3 }, { codice: 'F.99', quantita: 2 }] }] })
    const c = confrontaAnalisi(l, rev, p.analisiModifiche![0]!)
    expect(c).toMatchObject({ prezzoPrima: 126.5, prezzoDopo: 100 })
    expect(c.righe.map((r) => r.cosa)).toEqual(['cambia', 'nuova', 'tolta'])
    expect(c.altro.map((a) => a.campo)).toEqual(['spese generali %', 'utile %'])
    const y = aggiungiPacchetto(l, p)
    expect(contaProposte(y)).toBe(1)
    const x = accettaModificaAnalisi(y, 'ia-6', p.analisiModifiche![0]!.id)
    expect(analisiDi(x)[0]).toMatchObject({ id: an, codice: 'AP.01' })
    expect(calcolaAnalisi(analisiDi(x)[0]!).prezzoUnitario).toBe(100)
    expect(x.proposte).toBeUndefined()
    expect(erroreModificaAnalisi(l, rev, { id: 'z', analisi: 'AP.01', righe: [{ codice: 'NO.1', quantita: 1 }] })).toMatch(/non trovato/)
    expect(erroreModificaAnalisi(l, rev, { id: 'z', analisi: 'AP.01', righe: [{ riga: 9 }] })).toMatch(/non ha la riga 9/)
  })

  it('applicata in una revisione chiusa: si avvisa, e la chiusa tiene la sua copia', () => {
    let { l, rev, an } = lavoro()
    l = chiudi(applicaAnalisi(l, an, rev).lavoro, rev, D)
    const p = leggiPacchetto({ id: 'ia-7', voci: [], analisiModifiche: [{ analisi: 'AP.01', speseGeneraliPct: 0 }] })
    expect(confrontaAnalisi(l, null, p.analisiModifiche![0]!).avvisi[0]).toMatch(/rev\.00, già chiusa/)
    const x = accettaModificaAnalisi(aggiungiPacchetto(l, p), 'ia-7', p.analisiModifiche![0]!.id)
    expect(calcolaAnalisi(revisione(x, rev).analisi![0]!).prezzoUnitario).toBe(126.5)
    expect(calcolaAnalisi(analisiDi(x)[0]!).prezzoUnitario).toBe(110)
  })

  it('se le righe cambiano dopo la proposta, i rimandi alle righe non valgono più', async () => {
    const { l, rev, an } = lavoro()
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'P', lavoro: l })
    const r = await chiama('proponi_progetto', { analisi: [{ analisi: 'AP.01', righe: [{ riga: 1 }] }] })
    expect(r.dati.analisi[0]).toMatchObject({ prezzoPrima: 126.5, prezzoDopo: 75.9 })
    const m = leggiPacchetto(ia.proposteInAttesa(dir)[0].pacchetto).analisiModifiche![0]!
    expect(erroreModificaAnalisi(l, rev, m)).toBeNull()
    expect(erroreModificaAnalisi(modificaAnalisi(l, an, { righe: [...analisiDi(l)[0]!.righe].reverse() }), rev, m)).toMatch(/sono cambiate/)
  })
})

describe('6 · la manodopera delle opere compiute', () => {
  it('una sola riga al 30%: incidenza 30%; con spese e utile la quota si riferisce al prezzo finale', () => {
    const { l, rev } = lavoro()
    const p = leggiPacchetto({ id: 'ia-8', voci: [], analisi: [{ descrizione: 'Pavimento', um: 'm²', speseGeneraliPct: 0, utileImpresaPct: 0, righe: [{ codice: 'Z.01.B', quantita: 1 }] }] })
    p.analisi![0]!.righe[0]!.trovata = trovata
    const { righe } = analisiDaProposta(l, rev, p.analisi![0]!)
    expect(righe[0]).toMatchObject({ tipo: 'materiale', incMdo: 30 })
    const an = nuovaAnalisi(l, { codice: 'AP.09', descrizioneBreve: 'x', um: 'm²' })
    let x = modificaAnalisi(an.lavoro, an.id, { speseGeneraliPct: 0, utileImpresaPct: 0 })
    x = aggiungiRigaAnalisi(x, an.id, righe[0]!)
    const ap = applicaAnalisi(x, an.id, rev)
    expect(revisione(ap.lavoro, rev).articoli.find((a) => a.id === ap.articolo)!.incMdo).toBe(30)
    const t = calcolaAnalisi({ ...analisiDi(x).at(-1)!, speseGeneraliPct: 15, utileImpresaPct: 10 })
    expect(t).toMatchObject({ totManodopera: 0, manodoperaCompresa: 12.75 })
    expect(incidenzaManodopera(t)).toBeCloseTo(12.75 / 53.76 * 100, 1)
  })
})

describe('7 e 8 · ritirare e contare le proposte', () => {
  it('prima che Quadra la prenda si toglie il file; solo le proprie', async () => {
    const { l, voce } = lavoro()
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'P', lavoro: l })
    const { dati } = await chiama('proponi_cantiere', { modifiche: [{ voce, quantita: 3 }] })
    expect((await chiama('ritira_proposta', { id: dati.id }, { ...cfg, cliente: 'Un altro' })).testo).toMatch(/altro assistente/)
    expect((await chiama('ritira_proposta', { id: dati.id })).errore).toBe(false)
    expect(ia.proposteInAttesa(dir)).toEqual([])
    expect((await chiama('ritira_proposta', { id: dati.id })).testo).toMatch(/già stata accettata o scartata/)
    expect((await chiama('ritira_proposta', { id: '../x' })).errore).toBe(true)
  })

  it('già nel lavoro: la richiesta passa a Quadra, che toglie quel che è ancora da rivedere', async () => {
    const { l, voce } = lavoro()
    const p = leggiPacchetto({ id: 'ia-9', da: 'Assistente di prova', titolo: 'Due cose', voci: [], modifiche: [{ voce, quantita: 3 }, { voce, togli: true }] })
    const y = aggiungiPacchetto(l, p)
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'P', lavoro: y })
    const [b] = (await chiama('parte_lavoro', { sezione: 'proposte' })).dati as Record<string, unknown>[]
    expect(b).toMatchObject({ id: 'ia-9', modifiche: 2, inAttesa: 2, contenuto: { modifiche: [expect.stringMatching(/F\.01.*20 m².*3 m²/), expect.stringMatching(/tolta/)] } })
    expect((await chiama('ritira_proposta', { id: 'ia-9' })).dati.messaggio).toMatch(/ancora da rivedere/)
    const [x] = ia.proposteInAttesa(dir)
    expect(x.pacchetto).toMatchObject({ ritira: 'ia-9', da: 'Assistente di prova' })
    const r = leggiRichiesta({ cosa: 'ritira-proposte', id: 'ia-9', da: 'Assistente di prova' })!
    expect(applicaRichiesta(y, r).proposte).toBeUndefined()
    expect(applicaRichiesta(y, { ...r, da: 'Un altro' } as typeof r)).toBe(y)
  })
})

describe.runIf(CON_DOCUMENTI)('12 · il profilo del tecnico', () => {
  const vero = { titolo: 'arch.', nome: 'Maria Rossi', luogoNascita: 'Paperopoli', dataNascita: '01/01/1980', codiceFiscale: 'RSSMRA80A41X000X', ordine: 'Ordine di Fantasia', iscrizione: '123' }
  const ID = 'esecutivo.asseverazioni'
  const apri = (profilo: unknown): void => ia.scriviAperto(dir, 1, { percorso: null, nome: 'P', lavoro: lavoro().l, profilo })

  it('all\'assistente arrivano i nomi dei campi, mai i valori; il testo ha il segnaposto e non conta come mancante', async () => {
    apri({ ...statoProfilo(vero, 'arch. Maria Rossi'), nome: vero.nome, campi: [...statoProfilo(vero).campi, 'RSSMRA80A41X000X'] })
    const foto = readFileSync(join(dir, 'ia', 'aperto-1.json'), 'utf8')
    for (const v of ['Maria Rossi', 'RSSMRA80A41X000X', 'Ordine di Fantasia']) expect(foto).not.toContain(v)
    const r = await chiama('documento_composto', { elaborato: ID, testi: true })
    expect(r.dati.testo).toMatch(/C\.F\. \[nel profilo del tecnico\]/)
    expect(r.dati.testo).not.toMatch(/nato a da completare/)
    // con tutti i dati, l'unico spazio che resta è quello del lavoro
    apri({ campi: [], progettista: true })
    const senza = await chiama('documento_composto', { elaborato: ID })
    expect(senza.dati.daCompletare - r.dati.daCompletare).toBeGreaterThanOrEqual(5)
  })

  it('senza la notizia, il controllo dice «non verificabile da qui»', async () => {
    apri(null)
    const c = await chiama('controlla_documenti', { fase: 'esecutivo' })
    expect(c.dati.controlli).toContainEqual(expect.objectContaining({ elaborato: ID, livello: 'nota', testo: expect.stringMatching(/non verificabile da qui/) }))
  })

  it('il segnaposto non si può proporre come testo del documento', async () => {
    apri(statoProfilo(vero))
    const r = await chiama('proponi_documenti', { proposte: [{ elaborato: ID, tipo: 'documento', valore: 'Il sottoscritto [nel profilo del tecnico] assevera.' }] })
    expect(r.testo).toMatch(/generalità del tecnico/)
  })

  it('il progettista del lavoro è un altro: lo dice l\'app, col suo sì o no', () => {
    expect(statoProfilo(vero, 'ing. Altro Tecnico').progettista).toBe(false)
    expect(statoProfilo(vero, 'Arch. MARIA  ROSSI').progettista).toBe(true)
  })
})
