/**
 * Che fine hanno fatto le proposte (Quadra_3.2.0_punti_nuovi, punto 15). Dati di fantasia.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { gestisci } from '../../scripts/mcp/protocollo'
import { STRUMENTI } from '../../scripts/mcp/strumenti'
import type { ConfigMcp } from '../../scripts/mcp/tipi'
import {
  type Lavoro, accettaCampoProposta, accettaProposta, aggiungiPacchetto, applicaRichiesta, correggiProposta, fonteProposta, leggiPacchetto,
  nuovoComputo, nuovoLavoro, segnaEsiti, statoPacchetto, togliProposta,
} from '../../src/shared/lavoro'

const ia = createRequire(import.meta.url)('../../ia.js')
let dir: string, cfg: ConfigMcp
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'quadra-esiti-')); cfg = { prezzari: join(dir, 'p'), lavori: [], dati: dir, cliente: 'Prova', versione: '1' } })
afterEach(() => rmSync(dir, { recursive: true, force: true }))
async function chiama(name: string, args: Record<string, unknown> = {}) {
  const r = await gestisci({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, STRUMENTI, cfg, { nome: 'quadra', versione: '0' }) as any
  return r.result.isError ? { errore: r.result.content[0].text } : JSON.parse(r.result.content[0].text)
}
const apri = (l: Lavoro) => ia.scriviAperto(dir, 1, { percorso: '/lavori/Piazza.quadra', nome: 'Piazza', lavoro: l })
const T = Date.UTC(2026, 11, 22, 9)
const pk = (id: string, ts: number, voci: string[]) => leggiPacchetto({ id, ts, da: 'Prova', titolo: `Pacchetto ${id}`, voci: voci.map((d, i) => ({ id: `${id}-${i}`, descrizione: d, um: 'm', quantita: 5 })) })

describe('15 · l\'esito delle proposte', () => {
  it('accettata, scartata, a metà, ritirata: giusti anche dopo aver chiuso e riaperto', async () => {
    const c = nuovoComputo(nuovoLavoro({ oggetto: 'Piazza di Fantasia' }), { fase: 'esecutivo', data: '01/12/2026' })
    let l = c.lavoro
    for (const p of [pk('si', T, ['Cordolo']), pk('no', T + 1, ['Muretto']), pk('meta', T + 2, ['Siepe', 'Panchina']), pk('via', T + 3, ['Fontana']), pk('attesa', T + 4, ['Lampione'])]) l = aggiungiPacchetto(l, p)
    const prendi = (l: Lavoro, id: string, i = 0): Lavoro => {
      const v = l.proposte!.find((p) => p.id === id)!.voci[i]!
      return segnaEsiti(l, accettaProposta(l, c.id, id, v, fonteProposta(l, c.id, v)).lavoro, 'accettata')
    }
    l = prendi(correggiProposta(l, 'si', 'si-0', 7.5), 'si')
    l = segnaEsiti(l, togliProposta(l, 'no'), 'scartata')
    l = prendi(l, 'meta'); l = segnaEsiti(l, togliProposta(l, 'meta', 'meta-1'), 'scartata')
    l = applicaRichiesta(l, { cosa: 'ritira-proposte', id: 'via', da: 'Prova' })
    apri(JSON.parse(JSON.stringify(l)))
    const e = await chiama('esito_proposte')
    expect(e.map((x: any) => [x.id, x.stato])).toEqual([['attesa', 'in attesa'], ['via', 'ritirata'], ['meta', 'accettata in parte'], ['no', 'scartata'], ['si', 'accettata']])
    expect(new Date(e[4].inviata).getTime()).toBe(T); expect(e[4].decisa).toMatch(/^\d{4}-\d\d-\d\dT/); expect(e[0].decisa).toBeUndefined()
    expect(e[4].corrette).toEqual([expect.objectContaining({ valoreFinale: 'quantità 7,5' })])
    expect(e[2]).toMatchObject({ accettate: [{ cosa: expect.stringMatching(/Siepe/) }], nonAccettate: [{ cosa: expect.stringMatching(/Panchina/) }] })
    expect(await chiama('esito_proposte', { id: 'no' })).toHaveLength(1)
    expect((await chiama('esito_proposte', { id: 'mai-vista' })).errore).toMatch(/non c'è traccia/)
  })

  it('sostituita, ritirata prima che Quadra la prendesse, non ancora presa', async () => {
    let l = aggiungiPacchetto(nuovoLavoro({ oggetto: 'Piazza' }), leggiPacchetto({ id: 'a', ts: T, da: 'Prova', voci: [], campi: [{ campo: 'dati.cup', valore: 'X' }] }))
    l = aggiungiPacchetto(l, leggiPacchetto({ id: 'b', ts: T + 1, da: 'Prova', sostituisce: 'a', voci: [], campi: [{ campo: 'dati.cup', valore: 'Y' }] }))
    l = segnaEsiti(l, accettaCampoProposta(l, 'b', l.proposte![0]!.campi![0]!.id), 'accettata')
    apri(l)
    const m = await chiama('proponi_voci', { titolo: 'Nuovi dati', campi: [{ campo: 'dati.cup', valore: 'J11B21000000001' }] })
    expect((await chiama('esito_proposte', { id: m.id }))[0]).toMatchObject({ stato: 'in attesa', nota: expect.stringMatching(/non l'ha ancora presa/) })
    await chiama('ritira_proposta', { id: m.id })
    const e = await chiama('esito_proposte')
    expect(e.map((x: any) => [x.id, x.stato, x.sostituitaDa])).toEqual([[m.id, 'ritirata', undefined], ['b', 'accettata', undefined], ['a', 'ritirata', 'b']])
  })

  it('a metà strada', () => {
    expect(statoPacchetto([{ stato: 'accettata' }], 1)).toBe('accettata in parte')
    expect(statoPacchetto([{ stato: 'scartata' }], 1)).toBe('in attesa')
    expect(statoPacchetto([{ stato: 'scartata' }, { stato: 'ritirata' }], 0)).toBe('ritirata')
  })
})
