/**
 * Lo stato del collegamento (Quadra_3.2.0_da_fare, punto 8). Dati di fantasia.
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { gestisci } from '../../scripts/mcp/protocollo'
import { segnalaServer, togliServer } from '../../scripts/mcp/scambio'
import { STRUMENTI } from '../../scripts/mcp/strumenti'
import type { ConfigMcp } from '../../scripts/mcp/tipi'
import { avvisoVersioni, nuovoComputo, nuovoLavoro, proposteInAttesa, salvataggio } from '../../src/shared/lavoro'

const ia = createRequire(import.meta.url)('../../ia.js')
let dir: string, cfg: ConfigMcp
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'quadra-stato-')); cfg = { prezzari: join(dir, 'prezzari'), lavori: [], dati: dir, cliente: 'Assistente di prova', versione: '3.2.0' } })
afterEach(() => rmSync(dir, { recursive: true, force: true }))
async function chiama(name: string, c = cfg) {
  const r = await gestisci({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: {} } }, STRUMENTI, c, { nome: 'quadra', versione: '0' }) as any
  return JSON.parse(r.result.content[0].text)
}
const L = nuovoComputo(nuovoLavoro({ oggetto: 'Piazza di Fantasia' }), { fase: 'esecutivo', data: '01/12/2026' }).lavoro
const apri = (altro = {}) => ia.scriviAperto(dir, 1, { percorso: '/lavori/Piazza.quadra', nome: 'Piazza', lavoro: L, ...altro })

describe('8 · lo stato del collegamento', () => {
  it('versioni diverse: lo dice; uguali: niente', async () => {
    ia.scriviApp(dir, '3.3.0')
    expect((await chiama('stato_quadra')).versioni).toEqual({ quadra: '3.3.0', server: '3.2.0', avviso: expect.stringMatching(/Chiudi e riapri/) })
    expect((await chiama('stato_quadra', { ...cfg, versione: '3.3.0' })).versioni).toEqual({ quadra: '3.3.0', server: '3.3.0' })
    expect(avvisoVersioni('3.3.0', '3.2.0', 'Claude')).toMatch(/riapri Claude/)
  })

  it('il lavoro aperto, se è salvato, le proposte per tipo', async () => {
    const proposte = [{ id: 'a', ts: 1, da: 'X', voci: [{ id: '1' }, { id: '2' }], atti: [{ id: '3' }] }]
    apri({ daSalvare: true, lavoro: { ...L, proposte } })
    const [l] = (await chiama('stato_quadra')).lavori
    expect(l).toMatchObject({ nome: 'Piazza', inUso: true, file: '/lavori/Piazza.quadra', salvataggio: 'ci sono modifiche non ancora salvate' })
    apri({ daSalvare: false }); expect((await chiama('stato_quadra')).lavori[0]).toMatchObject({ salvataggio: 'salvato', proposteInAttesa: 'nessuna' })
    expect(proposteInAttesa(proposte)).toEqual(['2 voci', '1 atto'])
    expect([salvataggio(null), salvataggio('/x')]).toEqual(['mai salvato', expect.stringMatching(/non è leggibile da qui/)])
  })

  it('14 · leggi_lavoro: ha un file, modifiche non salvate, ultimo salvataggio', async () => {
    const f = join(dir, 'Piazza.quadra'); writeFileSync(f, '{}'); utimesSync(f, new Date('2026-12-01T08:00:00Z'), new Date('2026-12-01T08:00:00Z'))
    const letto = async () => (await chiama('leggi_lavoro')).apertoInQuadra
    apri({ percorso: f, daSalvare: true })
    const prima = await letto()
    expect(prima).toMatchObject({ haUnFile: true, modificheNonSalvate: true, ultimoSalvataggio: expect.stringMatching(/^2026-12-01T\d\d:00:00[+-]\d\d:\d\d$/) })
    expect(new Date(prima.ultimoSalvataggio).toISOString()).toBe('2026-12-01T08:00:00.000Z')
    utimesSync(f, new Date('2026-12-01T09:30:00Z'), new Date('2026-12-01T09:30:00Z')); apri({ percorso: f, daSalvare: false })
    const dopo = await letto()
    expect(dopo.modificheNonSalvate).toBe(false); expect(new Date(dopo.ultimoSalvataggio).toISOString()).toBe('2026-12-01T09:30:00.000Z')
    // non si sa: si dice
    apri({ percorso: join(dir, 'altrove.quadra') })
    expect(await letto()).toMatchObject({ haUnFile: true, modificheNonSalvate: 'non leggibile da qui', ultimoSalvataggio: 'non leggibile da qui' })
  })

  it('quello che non si legge è dichiarato, mai vuoto', async () => {
    const s = await chiama('stato_quadra')
    expect(s.versioni.quadra).toMatch(/non leggibile da qui/)
    expect(s.lavori).toMatch(/nessun lavoro aperto/); expect(s.prezzari.avviso).toMatch(/nessun prezzario/)
    expect(s.nonLeggibileDaQui.join()).toMatch(/generalità del tecnico/)
    expect((await chiama('stato_quadra', { ...cfg, dati: undefined })).lavori).toMatch(/non leggibile da qui/)
    mkdirSync(cfg.prezzari); writeFileSync(join(cfg.prezzari, 'rotto-2026.json.gz'), 'non è un gzip')
    expect(await chiama('elenco_prezzari')).toEqual([{ slug: 'rotto-2026', nonLeggibile: expect.any(String) }])
  })

  it('l\'app vede i server aperti, e toglie quelli spenti', () => {
    segnalaServer(cfg)
    expect(ia.serverAttivi(dir)).toEqual([{ cliente: 'Assistente di prova', versione: '3.2.0' }])
    togliServer(cfg); expect(ia.serverAttivi(dir)).toEqual([])
    const morto = join(dir, 'ia', 'server-999999999.json'); writeFileSync(morto, '{"cliente":"X","versione":"1"}')
    expect(ia.serverAttivi(dir)).toEqual([]); expect(existsSync(morto)).toBe(false)
  })
})
