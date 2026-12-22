/**
 * Gli importi di una proposta, prima e dopo, e il pacchetto che ne sostituisce un altro
 * (Quadra_3.2.0_da_fare, punti 9 e 12). Dati di fantasia.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { gestisci } from '../../scripts/mcp/protocollo'
import { STRUMENTI } from '../../scripts/mcp/strumenti'
import type { ConfigMcp } from '../../scripts/mcp/tipi'
import { accettaSopra, effettoProposte, pacchettiInConflitto } from '../../src/shared/lavoro/effetto-proposte'
import { aggiungiArticolo, aggiungiVoce, chiudi, importiRevisione, nuovoComputo, nuovoLavoro, quantitaVoce, type Lavoro } from '../../src/shared/lavoro/modello'
import { aggiungiPacchetto, leggiPacchetto, togliDalPacchetto, type PacchettoProposte } from '../../src/shared/lavoro/proposte'

const ia = createRequire(import.meta.url)('../../ia.js')
let dir: string, cfg: ConfigMcp
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'quadra-eff-')); cfg = { prezzari: join(dir, 'nessuno'), lavori: [], dati: dir, cliente: 'Assistente di prova' } })
afterEach(() => rmSync(dir, { recursive: true, force: true }))

async function chiama(name: string, args: Record<string, unknown> = {}, c = cfg) {
  const r = await gestisci({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, STRUMENTI, c, { nome: 'quadra', versione: '0' }) as any
  const testo = r.result.content[0].text as string
  let dati: any = null
  try { dati = JSON.parse(testo) } catch { /* errore */ }
  return { errore: r.result.isError as boolean, testo, dati }
}
/** Quello che c'è nella cartella delle proposte: i pacchetti e i ritiri. */
const inCartella = (): any[] => { try { return readdirSync(ia.cartellaProposte(dir)).map((f) => JSON.parse(readFileSync(join(ia.cartellaProposte(dir), f), 'utf8')).pacchetto) } catch { return [] } }
const pacchetto = (id: string): PacchettoProposte => leggiPacchetto(inCartella().find((p) => p.id === id))
const vuota = (): void => rmSync(ia.cartellaProposte(dir), { recursive: true, force: true })
const apri = (l: Lavoro) => ia.scriviAperto(dir, 1, { percorso: null, nome: 'Piazza', lavoro: l })

/** Il PFTE consegnato e l'esecutivo aperto, con prezzi che arrotondano male apposta. */
function lavoro(): { l: Lavoro; rev: string; a: string; b: string } {
  let l = nuovoLavoro({ oggetto: 'Piazza di Fantasia' })
  const p = nuovoComputo(l, { fase: 'PFTE', data: '01/10/2026' }); l = p.lavoro
  const x = aggiungiArticolo(l, p.id, { codice: 'F.01', descrizione: 'Pavimentazione', um: 'm²', prezzo: 33.33, origine: 'np' }); l = x.lavoro
  l = aggiungiVoce(l, p.id, { articolo: x.id, quantita: 10.005 }).lavoro
  l = chiudi(l, p.id, '15/10/2026')
  const c = nuovoComputo(l, { fase: 'esecutivo', data: '01/12/2026' }); l = c.lavoro
  const r = l.revisioni.find((y) => y.id === c.id)!
  if (!r.articoli.length) l = aggiungiArticolo(l, c.id, { codice: 'F.01', descrizione: 'Pavimentazione', um: 'm²', prezzo: 33.33, origine: 'np' }).lavoro
  const art = l.revisioni.find((y) => y.id === c.id)!.articoli[0]!.id
  if (!r.voci.length) l = aggiungiVoce(l, c.id, { articolo: art, quantita: 10.005 }).lavoro
  const v = aggiungiVoce(l, c.id, { articolo: art, quantita: 7.77 }); l = v.lavoro
  return { l, rev: c.id, a: l.revisioni.find((y) => y.id === c.id)!.voci[0]!.id, b: v.id }
}
const totale = (l: Lavoro, rev: string): number => importiRevisione(l.revisioni.find((r) => r.id === rev)!).totale

describe('9 · gli importi di una proposta', () => {
  it('due pacchetti in attesa: il totale previsto è quello che si ottiene accettandoli', async () => {
    const x = lavoro(); apri(x.l)
    const uno = (await chiama('proponi_cantiere', { modifiche: [{ voce: x.a, quantita: 12.345 }] })).dati
    expect(uno.importi).toMatchObject({ altri: 0, totale: { prima: totale(x.l, x.rev) } })
    expect(uno.importi.nota).toMatch(/Non ci sono altri pacchetti/)
    // il secondo, mandato subito dopo: Quadra non ha ancora preso il primo, ma si conta lo stesso
    const due = (await chiama('proponi_cantiere', { modifiche: [{ voce: x.b, quantita: 9.999 }] })).dati
    expect(due.importi.altri).toBe(1)
    expect(due.importi.nota).toMatch(/conta anche un altro pacchetto/)
    let l = aggiungiPacchetto(aggiungiPacchetto(x.l, pacchetto(uno.id)), pacchetto(due.id))
    expect(effettoProposte(l, pacchetto(due.id))!.totale.dopo).toBe(due.importi.totale.dopo)
    l = accettaSopra(l, x.rev, uno.id).lavoro
    l = accettaSopra(l, x.rev, due.id).lavoro
    expect(totale(l, x.rev)).toBe(due.importi.totale.dopo)
    expect(l.proposte).toBeUndefined()
  })

  it('ogni modifica ha il suo importo, e lo scarto dalla revisione consegnata', async () => {
    const x = lavoro(); apri(x.l)
    const r = (await chiama('proponi_cantiere', { modifiche: [{ voce: x.a, quantita: 20 }, { voce: x.b, togli: true }] })).dati
    expect(r.modifiche[0].importo).toMatchObject({ dopo: 666.6 })
    expect(r.modifiche[1].importo).toMatchObject({ dopo: 0 })
    expect(r.modifiche[1].importo.differenza).toBe(-r.modifiche[1].importo.prima)
    const pfte = importiRevisione(x.l.revisioni[0]!).totale
    expect(r.importi.precedente).toMatchObject({ totale: pfte, differenza: Math.round((666.6 - pfte) * 100) / 100 })
  })

  it('un prezzo corretto muove tutte le voci che usano l\'articolo', async () => {
    const x = lavoro(); apri(x.l)
    const r = (await chiama('proponi_progetto', { articoli: [{ articolo: 'F.01', prezzo: 40 }] })).dati
    expect(r.articoli[0].importo.prima).toBe(totale(x.l, x.rev))
    expect(r.articoli[0].importo.dopo).toBe(r.importi.totale.dopo)
  })

  it('quello che non si può applicare non è nel conto, e si dice', () => {
    const x = lavoro()
    const p = leggiPacchetto({ id: 'k', da: 'A', voci: [], modifiche: [{ voce: 'sparita', quantita: 3 }, { voce: x.a, quantita: 1 }] })
    expect(effettoProposte(x.l, p)).toMatchObject({ nonContate: 1 })
  })
})

describe('12 · sostituire una propria proposta', () => {
  it('sostituito: resta solo il nuovo', async () => {
    const x = lavoro(); apri(x.l)
    const vecchio = (await chiama('proponi_cantiere', { modifiche: [{ voce: x.a, quantita: 12 }] })).dati
    let l = aggiungiPacchetto(x.l, pacchetto(vecchio.id)); vuota(); apri(l)
    const nuovo = (await chiama('proponi_cantiere', { sostituisce: vecchio.id, modifiche: [{ voce: x.a, quantita: 13 }] })).dati
    expect(nuovo).toMatchObject({ sostituita: vecchio.id, importi: { altri: 0 } })
    expect(nuovo.avvisoSostituzione).toBeUndefined()
    expect(inCartella()).toHaveLength(1)
    l = aggiungiPacchetto(l, pacchetto(nuovo.id))
    expect(l.proposte!.map((p) => p.id)).toEqual([nuovo.id])
    // riconsegnato, non si ripete
    expect(aggiungiPacchetto(l, pacchetto(nuovo.id))).toBe(l)
  })

  it('non ancora preso da Quadra: il vecchio sparisce dalla cartella', async () => {
    const x = lavoro(); apri(x.l)
    const vecchio = (await chiama('proponi_cantiere', { modifiche: [{ voce: x.a, quantita: 12 }] })).dati
    const nuovo = (await chiama('proponi_cantiere', { sostituisce: vecchio.id, modifiche: [{ voce: x.a, quantita: 13 }] })).dati
    expect(inCartella().map((p) => p.id)).toEqual([nuovo.id])
    expect(nuovo.conflitti).toBeUndefined()
  })

  it('già accettato: il nuovo entra come modifica normale, con l\'avviso', async () => {
    const x = lavoro(); apri(x.l)
    const vecchio = (await chiama('proponi_cantiere', { modifiche: [{ voce: x.a, quantita: 12 }] })).dati
    let l = accettaSopra(aggiungiPacchetto(x.l, pacchetto(vecchio.id)), x.rev, vecchio.id).lavoro; vuota(); apri(l)
    const nuovo = (await chiama('proponi_cantiere', { sostituisce: vecchio.id, modifiche: [{ voce: x.a, quantita: 13 }] })).dati
    expect(nuovo.avvisoSostituzione).toMatch(/non è più in attesa/)
    expect(nuovo.sostituita).toBeUndefined()
    l = accettaSopra(aggiungiPacchetto(l, pacchetto(nuovo.id)), x.rev, nuovo.id).lavoro
    expect(quantitaVoce(l.revisioni.find((r) => r.id === x.rev)!.voci[0]!)).toBe(13)
  })

  it('accettato in parte: si dice quanto', async () => {
    const x = lavoro(); apri(x.l)
    const vecchio = (await chiama('proponi_cantiere', { modifiche: [{ voce: x.a, quantita: 12 }, { voce: x.b, quantita: 8 }] })).dati
    const p = pacchetto(vecchio.id)
    vuota(); apri(togliDalPacchetto(aggiungiPacchetto(x.l, p), p.id, { modifica: p.modifiche![0]!.id }))
    expect((await chiama('proponi_cantiere', { sostituisce: vecchio.id, modifiche: [{ voce: x.b, quantita: 9 }] })).dati.avvisoSostituzione).toMatch(/1 di 2 cose/)
  })

  it('di un altro assistente non si tocca', async () => {
    const x = lavoro(); apri(x.l)
    const suo = (await chiama('proponi_cantiere', { modifiche: [{ voce: x.a, quantita: 12 }] })).dati
    const no = await chiama('proponi_cantiere', { sostituisce: suo.id, modifiche: [{ voce: x.a, quantita: 13 }] }, { ...cfg, cliente: 'Un altro' })
    expect(no.errore).toBe(true); expect(no.testo).toMatch(/altro assistente/)
    expect(inCartella()).toHaveLength(1)
    // e se il file fosse falsificato, Quadra guarda chi lo manda
    const l = aggiungiPacchetto(x.l, pacchetto(suo.id))
    expect(aggiungiPacchetto(l, { ...pacchetto(suo.id), id: 'altro', da: 'Un altro', sostituisce: suo.id }).proposte).toHaveLength(2)
  })

  it('due pacchetti sulla stessa voce si segnalano', async () => {
    const x = lavoro(); apri(x.l)
    const uno = (await chiama('proponi_cantiere', { titolo: 'Prima', modifiche: [{ voce: x.a, quantita: 12 }] })).dati
    const due = (await chiama('proponi_cantiere', { modifiche: [{ voce: x.a, quantita: 13 }] })).dati
    expect(due.conflitti).toEqual([{ pacchetto: uno.id, da: 'Assistente di prova', titolo: 'Prima', toccaAnche: ['la voce F.01'] }])
    const l = aggiungiPacchetto(aggiungiPacchetto(x.l, pacchetto(uno.id)), pacchetto(due.id))
    expect(pacchettiInConflitto(l, pacchetto(uno.id)).map((c) => c.id)).toEqual([due.id])
  })
})
