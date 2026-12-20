/**
 * FASE 6 — le proposte di cantiere dell'assistente: modifiche a voci che il computo
 * ha già, misure dell'eseguito per il SAL in bozza, atti (ordini, sospensioni,
 * riprese, proroghe). Il server le prova prima di mandarle; Lavoro le applica solo
 * quando l'utente accetta, con le stesse regole dei comandi.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { gestisci } from '../../scripts/mcp/protocollo'
import { STRUMENTI } from '../../scripts/mcp/strumenti'
import type { ConfigMcp } from '../../scripts/mcp/tipi'
import { aggiungiArticolo, aggiungiVoce, chiudi, nuovoComputo, nuovoLavoro, nuovoSal, promuoviAContratto, quantitaEseguita, quantitaVoce, revisione, emetti, type Lavoro } from '../../src/shared/lavoro/modello'
import { aggiungiPacchetto, contaProposte, leggiPacchetto } from '../../src/shared/lavoro/proposte'
import { accettaGiorno, accettaLista, accettaRiserva, erroreGiorno, erroreLista, erroreRiserva } from '../../src/shared/lavoro/proposte-cantiere'
import { aggiungiGiorno, aggiungiRiserva, modificaRiserva, valoreLista } from '../../src/shared/lavoro/atti'
import { accettaAtto, accettaCantiere, accettaMisuraSal, accettaModifica, erroreAtto, erroreModifica, erroriCantiere } from '../../src/shared/lavoro/proposte-cantiere'
import { datiContabilita, impostaContabilita } from '../../src/shared/lavoro/contabilita'
import { attiDi } from '../../src/shared/lavoro/atti'

const ia = createRequire(import.meta.url)('../../ia.js')
const D = '01/12/2026'

let dir: string
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'quadra-cantiere-')) })
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** Un computo aperto con due voci di fantasia. */
function computo(): { l: Lavoro; rev: string; v1: string; v2: string } {
  let l = nuovoLavoro({ oggetto: 'Palestra di Fantasia' })
  const c = nuovoComputo(l, { fase: 'esecutivo', data: D }); l = c.lavoro
  const a = aggiungiArticolo(l, c.id, { codice: 'F.01.001', descrizione: 'Demolizione di pavimentazione', um: 'm²', prezzo: 12.5, origine: 'prezzario' }); l = a.lavoro
  const b = aggiungiArticolo(l, c.id, { codice: 'F.02.010', descrizione: 'Massetto in sabbia e cemento', um: 'm²', prezzo: 20, origine: 'prezzario' }); l = b.lavoro
  const x = aggiungiVoce(l, c.id, { articolo: a.id, quantita: 10 }); l = x.lavoro
  const y = aggiungiVoce(l, c.id, { articolo: b.id, quantita: 30 }); l = y.lavoro
  return { l, rev: c.id, v1: x.id, v2: y.id }
}

/** Lo stesso, a contratto, con il SAL n. 1 in bozza. */
function cantiere(): { l: Lavoro; contratto: string; sal: string; v1: string; v2: string } {
  let { l, rev } = computo()
  l = chiudi(l, rev, D)
  const k = promuoviAContratto(l, rev, { data: D }); l = k.lavoro
  l = impostaContabilita(l, { dataConsegna: D })
  const s = nuovoSal(l, '15/12/2026'); l = s.lavoro
  const [v1, v2] = revisione(l, k.id).voci.map((v) => v.id)
  return { l, contratto: k.id, sal: s.id, v1: v1!, v2: v2! }
}

async function chiama(cfg: ConfigMcp, name: string, args: Record<string, unknown> = {}) {
  const r = await gestisci({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, STRUMENTI, cfg, { nome: 'quadra', versione: '0' }) as any
  const t = r.result.content[0].text as string
  let dati: any = null
  try { dati = JSON.parse(t) } catch { /* errore */ }
  return { errore: r.result.isError as boolean, testo: t, dati }
}

describe('le modifiche a voci che il computo ha già', () => {
  it('cambia la quantità con le misure, la categoria; toglie una voce; accettata esce dal pacchetto', () => {
    const { l, rev, v1, v2 } = computo()
    const p = leggiPacchetto({ id: 'ia-m', voci: [], modifiche: [
      { voce: v1, misure: [{ descrizione: 'aula', l1: 4, l2: 5 }], categoria: 'Demolizioni', nota: 'misurato sul rilievo' },
      { voce: v2, togli: true },
    ] })
    let x = aggiungiPacchetto(l, p)
    expect(contaProposte(x)).toBe(2)
    x = accettaModifica(x, 'ia-m', p.modifiche![0]!.id)
    const v = revisione(x, rev).voci.find((y) => y.id === v1)!
    expect(quantitaVoce(v)).toBe(20)
    expect(v.categoria).toBe('Demolizioni')
    x = accettaModifica(x, 'ia-m', p.modifiche![1]!.id)
    expect(revisione(x, rev).voci).toHaveLength(1)
    expect(x.proposte).toBeUndefined()
  })

  it('su una revisione chiusa non si applica, e lo dice', () => {
    const { l, rev, v1 } = computo()
    const chiusa = chiudi(l, rev, D)
    expect(erroreModifica(chiusa, rev, { id: 'm', voce: v1, quantita: 3 })).toMatch(/chiusa/)
    expect(erroreModifica(l, rev, { id: 'm', voce: 'non-c-e', quantita: 3 })).toMatch(/non è nella revisione/)
    expect(() => leggiPacchetto({ id: 'x', voci: [], modifiche: [{ voce: v1 }] })).toThrow(/non cambia niente/)
  })
})

describe('le misure del SAL in bozza', () => {
  it('l\'eseguito a tutto il SAL entra nel libretto; su un SAL emesso no', () => {
    const { l, sal, v1 } = cantiere()
    const p = leggiPacchetto({ id: 'ia-s', voci: [], misureSal: [{ avanzamento: sal, voce: v1, misure: [{ descrizione: 'zona A', l1: 2, l2: 3 }] }] })
    const x = accettaMisuraSal(aggiungiPacchetto(l, p), 'ia-s', p.misureSal![0]!.id)
    expect(quantitaEseguita(x.avanzamenti[0]!.righe.find((r) => r.voce === v1)!)).toBe(6)
    const emesso = emetti(x, sal, '16/12/2026')
    expect(erroriCantiere(emesso, { ...p, misureSal: [{ ...p.misureSal![0]!, quantita: 8, misure: undefined }] })[0]).toMatch(/emesso/)
  })
})

describe('gli atti di cantiere', () => {
  it('sospensione e ripresa in ordine di data, proroga, ordine di servizio; due sospensioni insieme no', () => {
    const { l } = cantiere()
    const p = leggiPacchetto({ id: 'ia-a', voci: [], atti: [
      { tipo: 'ripresa', data: '2026-12-20' },
      { tipo: 'sospensione', data: '10/12/2026', motivo: 'neve', statoLavori: 'demolizioni finite', cautele: 'area recintata' },
      { tipo: 'proroga', data: '12/12/2026', giorni: 15, motivo: 'neve', atto: 'nota del RUP prot. 1' },
      { tipo: 'ordine', data: '11/12/2026', oggetto: 'Pulizia dell\'area', testo: 'Si ordina…' },
    ] })
    expect(p.atti![0]!.data).toBe('20/12/2026')
    const e = accettaCantiere(aggiungiPacchetto(l, p), 'ia-a')
    expect(e).toMatchObject({ accettate: 4, restano: 0 })
    const d = datiContabilita(e.lavoro)
    expect(d.sospensioni).toEqual([expect.objectContaining({ dal: '10/12/2026', al: '20/12/2026', motivo: 'neve', statoLavori: 'demolizioni finite' })])
    expect(d.proroghe[0]).toMatchObject({ giorni: 15, atto: 'nota del RUP prot. 1' })
    expect(attiDi(e.lavoro).liberi[0]).toMatchObject({ tipo: 'ordine', oggetto: 'Pulizia dell\'area', numero: 1 })
    // una ripresa senza sospensione, una seconda sospensione aperta
    expect(erroreAtto(l, { id: 'r', tipo: 'ripresa', data: D })).toMatch(/sospensione in corso/)
    const sospeso = accettaAtto(aggiungiPacchetto(l, leggiPacchetto({ id: 'ia-b', voci: [], atti: [{ tipo: 'sospensione', data: D }] })), 'ia-b', 'ia-b-t1')
    expect(erroreAtto(sospeso, { id: 's', tipo: 'sospensione', data: '05/12/2026' })).toMatch(/già una sospensione/)
    // nel privato niente sospensioni del Codice
    expect(erroreAtto(impostaContabilita(l, { privato: true }), { id: 's', tipo: 'sospensione', data: D })).toMatch(/privato/)
    expect(() => leggiPacchetto({ id: 'x', voci: [], atti: [{ tipo: 'proroga', data: D }] })).toThrow(/giorni/)
  })
})

describe('il server', () => {
  it('leggi_sal dà le voci del contratto; proponi_cantiere manda il pacchetto e rifiuta quel che non si applica', async () => {
    const { l, sal, v1 } = cantiere()
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'Palestra', lavoro: l })
    const cfg = { prezzari: dir, lavori: [], dati: dir, cliente: 'Assistente di prova' }
    const lib = await chiama(cfg, 'leggi_sal')
    expect(lib.errore).toBe(false)
    expect(lib.dati.avanzamento).toMatchObject({ id: sal, modificabile: true })
    expect(lib.dati.voci[0]).toMatchObject({ voce: v1, contratto: 10, eseguitoPrecedente: 0, eseguito: 0 })
    const ok = await chiama(cfg, 'proponi_cantiere', { titolo: 'Dal giornale', misureSal: [{ avanzamento: sal, voce: v1, quantita: 4 }], atti: [{ tipo: 'ordine', data: '16/12/2026', oggetto: 'Pulizia' }] })
    expect(ok.errore).toBe(false)
    expect(ok.dati.inviate).toEqual({ modifiche: 0, misureSal: 1, atti: 1, completa: 0, giornale: 0, economie: 0, riserve: 0 })
    const [arrivato] = ia.proposteInAttesa(dir)
    expect(arrivato.pacchetto).toMatchObject({ da: 'Assistente di prova', misureSal: [expect.objectContaining({ voce: v1, quantita: 4 })] })
    const no = await chiama(cfg, 'proponi_cantiere', { atti: [{ tipo: 'ripresa', data: '16/12/2026' }], modifiche: [{ voce: v1, quantita: 2 }] })
    expect(no.errore).toBe(true)
    expect(no.testo).toMatch(/sospensione in corso/)
    expect(no.testo).toMatch(/chiusa|revisione aperta/)
  })
})

describe('i registri di cantiere (fase 7)', () => {
  it('il giornale: un giorno nuovo; uno che c\'è si completa senza ripetere', () => {
    let { l } = cantiere()
    l = aggiungiGiorno(l, { data: '16/12/2026', meteo: 'sereno', lavorazioni: 'scavo' }).lavoro
    const p = leggiPacchetto({ id: 'ia-g', voci: [], giornale: [
      { data: '17/12/2026', meteo: 'nuvoloso', lavorazioni: 'getto del massetto', manodopera: '3 operai' },
      { data: '16/12/2026', meteo: 'sereno', mezzi: 'escavatore' },
    ] })
    let x = accettaGiorno(aggiungiPacchetto(l, p), 'ia-g', 'ia-g-g1')
    x = accettaGiorno(x, 'ia-g', 'ia-g-g2')
    const g = attiDi(x).giornale
    expect(g.map((r) => r.data)).toEqual(['16/12/2026', '17/12/2026'])
    expect(g[0]).toMatchObject({ meteo: 'sereno', lavorazioni: 'scavo', mezzi: 'escavatore' })
    expect(erroreGiorno(x, { id: 'z', data: '16/12/2026', meteo: 'sereno' })).toMatch(/dice già/)
    expect(() => leggiPacchetto({ id: 'v', voci: [], giornale: [{ data: '16/12/2026' }] })).toThrow(/non dice niente/)
  })

  it('le liste in economia: entrano col loro valore; in un SAL emesso no', () => {
    const { l, sal } = cantiere()
    const p = leggiPacchetto({ id: 'ia-e', voci: [], economie: [{ data: '14/12/2026', salNumero: 1, ordineRef: 'OdS n. 1',
      operai: [{ qualifica: 'operaio comune', ore: 8, tariffaOraria: 30 }], mezzi: [{ descrizione: 'miniescavatore', ore: 4, tariffaOraria: 50 }],
      provviste: [{ descrizione: 'sabbia', um: 'm³', quantita: 2, prezzoUnitario: 40 }] }] })
    const x = accettaLista(aggiungiPacchetto(l, p), 'ia-e', 'ia-e-e1')
    expect(valoreLista(attiDi(x).economie[0]!)).toMatchObject({ manodopera: 240, noli: 200, provviste: 80, totale: 520 })
    expect(erroreLista(emetti(l, sal, '16/12/2026'), p.economie![0]!)).toMatch(/già emesso/)
  })

  it('le riserve: una nuova, poi le controdeduzioni del DL; non su una definita, non nel privato', () => {
    const { l } = cantiere()
    const p = leggiPacchetto({ id: 'ia-r', voci: [], riserve: [
      { numero: 1, controdeduzioni: 'Le maggiori quantità non sono state ordinate.' },
      { oggetto: 'Maggiori oneri per la neve', data: '20/12/2026', importo: 5000, attoIscrizione: 'registro del SAL n. 1' },
    ] })
    const e = accettaCantiere(aggiungiPacchetto(l, p), 'ia-r')
    expect(e).toMatchObject({ accettate: 2, restano: 0 })
    expect(attiDi(e.lavoro).riserve[0]).toMatchObject({ numero: 1, oggetto: 'Maggiori oneri per la neve', importo: 5000, controdeduzioni: 'Le maggiori quantità non sono state ordinate.' })
    const r = aggiungiRiserva(l, { oggetto: 'x' })
    expect(erroreRiserva(modificaRiserva(r.lavoro, r.id, { esito: 'definita' }), { id: 'c', numero: 1, controdeduzioni: 'no' })).toMatch(/definita/)
    expect(erroreRiserva(impostaContabilita(l, { privato: true }), { id: 'n', oggetto: 'x' })).toMatch(/privato/)
    expect(accettaRiserva).toBeTypeOf('function')
  })

  it('il server: leggi_registri; proponi_cantiere con giornale, liste e riserve', async () => {
    let { l } = cantiere()
    l = aggiungiGiorno(l, { data: '16/12/2026', meteo: 'sereno' }).lavoro
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'Palestra', lavoro: l })
    const cfg = { prezzari: dir, lavori: [], dati: dir, cliente: 'Assistente di prova' }
    const reg = await chiama(cfg, 'leggi_registri')
    expect(reg.dati.giornale).toMatchObject({ giorni: 1, ultimo: '16/12/2026' })
    expect(reg.dati.riserve).toEqual([])
    const ok = await chiama(cfg, 'proponi_cantiere', {
      giornale: [{ data: '17/12/2026', lavorazioni: 'getto' }],
      economie: [{ data: '14/12/2026', operai: [{ qualifica: 'operaio', ore: 8, tariffaOraria: 30 }] }],
      riserve: [{ oggetto: 'Neve', data: '20/12/2026' }, { numero: 1, controdeduzioni: 'Respinta: evento prevedibile.' }],
    })
    expect(ok.errore).toBe(false)
    expect(ok.dati.inviate).toMatchObject({ giornale: 1, economie: 1, riserve: 2 })
    const no = await chiama(cfg, 'proponi_cantiere', { riserve: [{ numero: 4, controdeduzioni: 'x' }] })
    expect(no.errore).toBe(true)
    expect(no.testo).toMatch(/n\. 4 non c'è/)
  })
})
