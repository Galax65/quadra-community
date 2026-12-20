/**
 * FASE 8 — le proposte di progetto dell'assistente: correzioni ad articoli che
 * l'elenco prezzi ha già e il cronoprogramma (impostazioni, fasi, fasi nuove).
 * Il server le prova prima di mandarle; Lavoro le applica solo quando l'utente
 * accetta, con le regole dei comandi (prezzario, perizia, revisione chiusa).
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { gestisci } from '../../scripts/mcp/protocollo'
import { STRUMENTI } from '../../scripts/mcp/strumenti'
import type { ConfigMcp } from '../../scripts/mcp/tipi'
import { aggiungiArticolo, aggiungiVoce, chiudi, nuovoComputo, nuovoLavoro, revisione, type Lavoro } from '../../src/shared/lavoro/modello'
import { aggiungiPacchetto, leggiPacchetto } from '../../src/shared/lavoro/proposte'
import { accettaArticolo, accettaTuttoCrono, erroreArticolo, erroreCrono, idFaseProposta } from '../../src/shared/lavoro/proposte-progetto'
import { cronoDi, cronoLavoro } from '../../src/shared/lavoro/cronoprogramma'
import { aggiungiRigaAnalisi, nuovaAnalisi } from '../../src/shared/lavoro/analisi'

const ia = createRequire(import.meta.url)('../../ia.js')
const D = '01/12/2026'

let dir: string
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'quadra-progetto-')) })
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** Un computo aperto: un articolo del prezzario e un nuovo prezzo senza prezzo, in due categorie. */
function computo(): { l: Lavoro; rev: string } {
  let l = nuovoLavoro({ oggetto: 'Biblioteca di Fantasia' })
  const c = nuovoComputo(l, { fase: 'esecutivo', data: D }); l = c.lavoro
  const a = aggiungiArticolo(l, c.id, { codice: 'F.01.001', descrizione: 'Demolizione di pavimentazione', um: 'm²', prezzo: 12.5, origine: 'prezzario' }); l = a.lavoro
  const b = aggiungiArticolo(l, c.id, { codice: 'NP.01', descrizione: 'Parapetto in vetro', um: 'm', prezzo: null, origine: 'np' }); l = b.lavoro
  l = aggiungiVoce(l, c.id, { articolo: a.id, quantita: 100, categoria: 'Demolizioni' }).lavoro
  l = aggiungiVoce(l, c.id, { articolo: b.id, quantita: 20, categoria: 'Finiture' }).lavoro
  return { l, rev: c.id }
}

async function chiama(cfg: ConfigMcp, name: string, args: Record<string, unknown> = {}) {
  const r = await gestisci({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, STRUMENTI, cfg, { nome: 'quadra', versione: '0' }) as any
  const t = r.result.content[0].text as string
  let dati: any = null
  try { dati = JSON.parse(t) } catch { /* errore */ }
  return { errore: r.result.isError as boolean, testo: t, dati }
}

describe('gli articoli dell\'elenco prezzi', () => {
  it('il prezzo di un NP, la descrizione; lo storico tiene il perché; un articolo del prezzario non cambia prezzo', () => {
    const { l, rev } = computo()
    const p = leggiPacchetto({ id: 'ia-a', voci: [], articoli: [{ articolo: 'np.01', prezzo: 185.4, descrizione: 'Parapetto in vetro stratificato', nota: 'dal preventivo della ditta' }] })
    const x = accettaArticolo(aggiungiPacchetto(l, p), 'ia-a', p.articoli![0]!.id)
    const a = revisione(x, rev).articoli.find((y) => y.codice === 'NP.01')!
    expect(a).toMatchObject({ prezzo: 185.4, descrizione: 'Parapetto in vetro stratificato', origine: 'np' })
    expect(a.storico?.[0]).toMatchObject({ da: null, a: 185.4, nota: 'dal preventivo della ditta' })
    expect(erroreArticolo(l, rev, { id: 'z', articolo: 'F.01.001', prezzo: 10 })).toMatch(/prezzario/)
    expect(erroreArticolo(l, rev, { id: 'z', articolo: 'X.99', um: 'm' })).toMatch(/non è nell'elenco/)
    expect(erroreArticolo(chiudi(l, rev, D), rev, { id: 'z', articolo: 'NP.01', prezzo: 1 })).toMatch(/chiusa/)
    expect(() => leggiPacchetto({ id: 'v', voci: [], articoli: [{ articolo: 'NP.01' }] })).toThrow(/non cambia niente/)
  })

  it('il prezzo da un\'analisi del lavoro', () => {
    let { l, rev } = computo()
    const an = nuovaAnalisi(l, { codice: 'AP.01', descrizioneBreve: 'Parapetto', um: 'm' }); l = an.lavoro
    l = aggiungiRigaAnalisi(l, an.id, { tipo: 'materiale', descrizione: 'vetro', um: 'm', quantita: 1, prezzoUnitario: 100 })
    const p = leggiPacchetto({ id: 'ia-b', voci: [], articoli: [{ articolo: 'NP.01', analisi: 'AP.01' }] })
    const x = accettaArticolo(aggiungiPacchetto(l, p), 'ia-b', p.articoli![0]!.id)
    const a = revisione(x, rev).articoli.find((y) => y.codice === 'NP.01')!
    expect(a.analisi).toBe(an.id)
    expect(a.prezzo).toBeGreaterThan(100) // con spese generali e utile
  })
})

describe('il cronoprogramma', () => {
  it('impostazioni, una fase del computo, una nuova che un\'altra segue', () => {
    const { l } = computo()
    const fasi = cronoLavoro(l)!.righe
    expect(fasi.map((r) => r.titolo)).toEqual(['Demolizioni', 'Finiture'])
    const p = leggiPacchetto({ id: 'ia-c', voci: [], crono: [
      { tipo: 'impostazioni', inizio: '2027-01-11', sabato: false, chiusure: [{ data: '15/01/2027', descrizione: 'patrono' }] },
      { id: 'cant', tipo: 'fase', titolo: 'Allestimento del cantiere', durata: 3, dopo: '' },
      { tipo: 'fase', fase: fasi[0]!.fase.id, durata: 6, squadra: 3, dopo: 'cant' },
      { tipo: 'fase', fase: 'Finiture', durata: 4, dopo: 'Demolizioni', sfasamento: -2 },
    ] })
    const e = accettaTuttoCrono(aggiungiPacchetto(l, p), 'ia-c')
    expect(e).toMatchObject({ accettate: 4, restano: 0 })
    const c = cronoDi(e.lavoro)
    expect(c).toMatchObject({ inizio: '11/01/2027', chiusure: [{ data: '15/01/2027', descrizione: 'patrono' }] })
    const r = cronoLavoro(e.lavoro)!.righe
    const nuova = r.find((x) => x.fase.id === idFaseProposta('cant'))!
    expect(nuova).toMatchObject({ titolo: 'Allestimento del cantiere', durata: 3 })
    expect(r.find((x) => x.titolo === 'Demolizioni')).toMatchObject({ durata: 6, squadra: 3, dopoN: nuova.n })
    expect(r.find((x) => x.titolo === 'Finiture')!.fase.sfasamento).toBe(-2)
    expect(e.lavoro.proposte).toBeUndefined()
    expect(erroreCrono(l, { id: 'q', tipo: 'fase', fase: 'Non esiste', durata: 2 })).toMatch(/non c'è/)
    expect(() => leggiPacchetto({ id: 'v', voci: [], crono: [{ tipo: 'fase', titolo: 'Pulizie' }] })).toThrow(/durata/)
  })
})

describe('il server', () => {
  it('leggi_crono; proponi_progetto manda articoli e cronoprogramma e rifiuta quel che non si applica', async () => {
    const { l } = computo()
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'Biblioteca', lavoro: l })
    const cfg = { prezzari: dir, lavori: [], dati: dir, cliente: 'Assistente di prova' }
    const cr = await chiama(cfg, 'leggi_crono')
    expect(cr.errore).toBe(false)
    expect(cr.dati.fasi.map((f: { titolo: string }) => f.titolo)).toEqual(['Demolizioni', 'Finiture'])
    const ok = await chiama(cfg, 'proponi_progetto', { articoli: [{ articolo: 'NP.01', prezzo: 190 }], crono: [{ tipo: 'fase', fase: cr.dati.fasi[1].fase, durata: 8 }] })
    expect(ok.errore).toBe(false)
    expect(ok.dati.inviate).toEqual({ articoli: 1, crono: 1 })
    expect(ia.proposteInAttesa(dir)[0].pacchetto.articoli[0]).toMatchObject({ articolo: 'NP.01', prezzo: 190 })
    const no = await chiama(cfg, 'proponi_progetto', { articoli: [{ articolo: 'F.01.001', prezzo: 1 }] })
    expect(no.errore).toBe(true)
    expect(no.testo).toMatch(/prezzario/)
  })
})
