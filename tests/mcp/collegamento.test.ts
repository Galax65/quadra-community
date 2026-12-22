/**
 * Il collegamento con l'app aperta (ia.js lato app, scripts/mcp/scambio.ts lato
 * server): il lavoro aperto, le proposte, la configurazione degli assistenti.
 * Dati di fantasia, cartelle temporanee: nessun file vero degli assistenti si tocca.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { gestisci } from '../../scripts/mcp/protocollo'
import { lavoriAperti as apertiServer, scriviProposte as scriviServer } from '../../scripts/mcp/scambio'
import { STRUMENTI } from '../../scripts/mcp/strumenti'
import type { ConfigMcp } from '../../scripts/mcp/tipi'
import { aggiungiArticolo, aggiungiVoce, chiudi, nuovoComputo, nuovoLavoro, type Lavoro } from '../../src/shared/lavoro/modello'
import { leggiPacchetto } from '../../src/shared/lavoro/proposte'

const ia = createRequire(import.meta.url)('../../ia.js')

let dir: string
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'quadra-ia-')) })
afterEach(() => rmSync(dir, { recursive: true, force: true }))

function lavoroDiProva(): { l: Lavoro; rev: string } {
  let l = nuovoLavoro({ oggetto: 'Asilo di Fantasia' })
  const c = nuovoComputo(l, { fase: 'definitivo', data: '01/12/2026' }); l = c.lavoro
  const a = aggiungiArticolo(l, c.id, { codice: 'F.01.001', descrizione: 'Demolizione di pavimentazione', um: 'm²', prezzo: 12.5, origine: 'prezzario' }); l = a.lavoro
  l = aggiungiVoce(l, c.id, { articolo: a.id, quantita: 10 }).lavoro
  return { l, rev: c.id }
}

async function chiama(cfg: ConfigMcp, name: string, args: Record<string, unknown> = {}) {
  const r = await gestisci({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, STRUMENTI, cfg, { nome: 'quadra', versione: '0' }) as any
  const t = r.result.content[0].text as string
  let dati: any = null
  try { dati = JSON.parse(t) } catch { /* errore */ }
  return { errore: r.result.isError as boolean, testo: t, dati }
}

describe('lo scambio fra app e server', () => {
  it('ia.js scrive il lavoro aperto, il server lo legge (il più recente vince); chiusa la finestra sparisce', () => {
    const { l } = lavoroDiProva()
    ia.scriviAperto(dir, 1, { percorso: '/x/vecchio.quadra', nome: 'vecchio', lavoro: l })
    ia.scriviAperto(dir, 2, { percorso: null, nome: 'nuovo', lavoro: { ...l, dati: { oggetto: 'Altro' } } })
    const aperti = apertiServer(dir)
    expect(aperti.map((a) => a.posto).sort()).toEqual([1, 2])
    expect(aperti[0]!.ts).toBeGreaterThanOrEqual(aperti[1]!.ts)
    ia.togliAperto(dir, 2)
    expect(apertiServer(dir).map((a) => a.nome)).toEqual(['vecchio'])
    expect(ia.lavoriAperti(dir)).toHaveLength(1)
  })

  it('il server scrive le proposte, ia.js le trova e le toglie', () => {
    const p = leggiPacchetto({ id: 'ia-prova-1', voci: [{ codice: 'F.01.001', quantita: 3 }] })
    scriviServer(dir, { posto: 1, percorso: null }, p)
    const attesa = ia.proposteInAttesa(dir)
    expect(attesa).toEqual([{ destinazione: { posto: 1, percorso: null }, pacchetto: p }])
    ia.togliProposte(dir, 'ia-prova-1')
    expect(ia.proposteInAttesa(dir)).toEqual([])
    expect(() => ia.scriviProposte(dir, { pacchetto: { id: '../fuori' } })).toThrow()
  })
})

describe('il server sul lavoro aperto', () => {
  it('leggi_lavoro senza file legge quello aperto in Quadra; senza Quadra lo dice', async () => {
    const { l } = lavoroDiProva()
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'Asilo', lavoro: l })
    const r = await chiama({ prezzari: dir, lavori: [], dati: dir }, 'leggi_lavoro')
    expect(r.dati.apertoInQuadra).toEqual({ nome: 'Asilo', file: null, haUnFile: false, modificheNonSalvate: true, ultimoSalvataggio: 'mai salvato' })
    expect(r.dati.dati.oggetto).toBe('Asilo di Fantasia')
    expect((await chiama({ prezzari: dir, lavori: [], dati: join(dir, 'vuota') }, 'riepilogo_computo')).testo).toMatch(/non c'è un lavoro aperto/)
    expect((await chiama({ prezzari: dir, lavori: [] }, 'voci_computo')).testo).toMatch(/QUADRA_DATI/)
  })

  it('proponi_voci manda un pacchetto alla finestra del lavoro, dice dove ha trovato ogni codice, firma col nome dell\'assistente', async () => {
    const { l } = lavoroDiProva()
    ia.scriviAperto(dir, 3, { percorso: '/lavori/asilo.quadra', nome: 'Asilo', lavoro: l })
    const cfg: ConfigMcp = { prezzari: dir, lavori: [], dati: dir }
    await gestisci({ jsonrpc: '2.0', id: 0, method: 'initialize', params: { clientInfo: { name: 'claude-ai', title: 'Claude' } } }, STRUMENTI, cfg, { nome: 'quadra', versione: '0' })
    const r = await chiama(cfg, 'proponi_voci', { titolo: 'Demolizioni', voci: [
      { codice: 'f.01.001', misure: [{ descrizione: 'soggiorno', l1: 5, l2: 4 }], nota: 'dalla pianta' },
      { descrizione: 'Smontaggio della caldaia esistente', um: 'cad', quantita: 1 },
      { codice: 'ZZ.99' },
    ] })
    expect(r.errore).toBe(false)
    expect(r.dati.inviate).toEqual({ voci: 3, analisi: 0, testi: 0, campi: 0, qe: 0 })
    expect(r.dati.voci.map((v: { esito: string }) => v.esito)).toEqual([
      'nell\'elenco prezzi del lavoro', 'nuovo prezzo da completare (senza prezzo)', expect.stringMatching(/non trovato/),
    ])
    const [arrivato] = ia.proposteInAttesa(dir)
    expect(arrivato.destinazione).toEqual({ posto: 3, percorso: '/lavori/asilo.quadra' })
    expect(arrivato.pacchetto).toMatchObject({ da: 'Claude', titolo: 'Demolizioni', revisione: l.revisioni[0]!.id })
    expect(arrivato.pacchetto.voci[0].misure).toEqual([{ descrizione: 'soggiorno', l1: 5, l2: 4 }])
  })

  it('proponi_voci rifiuta una revisione chiusa e un pacchetto senza voci', async () => {
    const { l, rev } = lavoroDiProva()
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'Asilo', lavoro: chiudi(l, rev, '02/12/2026') })
    const cfg: ConfigMcp = { prezzari: dir, lavori: [], dati: dir }
    expect((await chiama(cfg, 'proponi_voci', { voci: [{ codice: 'X', quantita: 1 }] })).testo).toMatch(/revisione aperta/)
    expect((await chiama(cfg, 'proponi_voci', { revisione: 'rev.00', voci: [{ codice: 'X' }] })).testo).toMatch(/chiusa/)
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'Asilo', lavoro: l })
    expect((await chiama(cfg, 'proponi_voci', { voci: [] })).testo).toMatch(/non propone niente/)
    expect(existsSync(ia.cartellaProposte(dir))).toBe(false)
  })
})

describe('collegare un assistente, senza terminale', () => {
  const voce = () => ia.voceServer({ eseguibile: '/Applications/Quadra.app/Contents/MacOS/Quadra', script: '/Applications/Quadra.app/Contents/Resources/app.asar.unpacked/mcp/quadra-mcp.cjs', dati: '/Users/x/Library/Application Support/Quadra' })

  it('i percorsi delle configurazioni per sistema', () => {
    const mac = ia.clienti({ home: '/Users/x', piattaforma: 'darwin' })
    expect(mac.find((c: { id: string }) => c.id === 'claude').file).toBe('/Users/x/Library/Application Support/Claude/claude_desktop_config.json')
    const win = ia.clienti({ home: 'C:\\\\Users\\\\x', piattaforma: 'win32', appdata: 'C:\\\\Users\\\\x\\\\AppData\\\\Roaming' })
    expect(win.find((c: { id: string }) => c.id === 'claude').file).toMatch(/Roaming.Claude.claude_desktop_config\.json$/)
    expect(voce().env.ELECTRON_RUN_AS_NODE).toBe('1')
  })

  it('collega aggiunge «quadra» lasciando il resto, con una copia del file di prima; scollega lo toglie', () => {
    const opz = { home: dir, piattaforma: 'linux' }
    const file = join(dir, '.config', 'Claude', 'claude_desktop_config.json')
    expect(ia.statoClienti(opz, voce()).find((c: { id: string }) => c.id === 'claude')).toMatchObject({ presente: false, collegato: false })
    mkdirSync(join(dir, '.config', 'Claude'), { recursive: true })
    writeFileSync(file, JSON.stringify({ tema: 'scuro', mcpServers: { altro: { command: 'x' } } }))
    ia.collega('claude', voce(), opz)
    const dopo = JSON.parse(readFileSync(file, 'utf8'))
    expect(dopo.tema).toBe('scuro')
    expect(Object.keys(dopo.mcpServers)).toEqual(['altro', 'quadra'])
    expect(JSON.parse(readFileSync(file + '.prima-di-quadra', 'utf8')).mcpServers.quadra).toBeUndefined()
    expect(ia.statoClienti(opz, voce()).find((c: { id: string }) => c.id === 'claude')).toMatchObject({ presente: true, collegato: true, aggiornato: true })
    ia.scollega('claude', opz)
    expect(JSON.parse(readFileSync(file, 'utf8')).mcpServers).toEqual({ altro: { command: 'x' } })
  })

  it('un file di configurazione rovinato non si tocca', () => {
    const opz = { home: dir, piattaforma: 'linux' }
    mkdirSync(join(dir, '.cursor'))
    writeFileSync(join(dir, '.cursor', 'mcp.json'), '{ non è json')
    expect(() => ia.collega('cursor', voce(), opz)).toThrow(/non lo tocco/)
    expect(readFileSync(join(dir, '.cursor', 'mcp.json'), 'utf8')).toBe('{ non è json')
    expect(ia.statoClienti(opz, voce()).find((c: { id: string }) => c.id === 'cursor').errore).toMatch(/non lo tocco/)
  })
})

describe('fase 3: tavole e analisi', () => {
  const TAVOLA = {
    id: 't1', nome: 'A01 - Pianta.pdf', impronta: 'x', byte: 1, pagine: 1, scale: { 1: { mPerPt: 0.01, come: 'tarata su 1,00 m' } },
    misure: [{ id: 'm1', tipo: 'area' as const, pagina: 1, nome: 'A1', punti: [[0, 0], [400, 0], [400, 300], [0, 300]] as [number, number][] }],
  }

  it('tavole_lavoro dice le misure disegnate col valore reale; proponi_voci le usa e calcola il prezzo dell\'analisi', async () => {
    const { l } = lavoroDiProva()
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'Asilo', lavoro: { ...l, tavole: [TAVOLA] } })
    const cfg: ConfigMcp = { prezzari: dir, lavori: [], dati: dir }
    const t = await chiama(cfg, 'tavole_lavoro')
    expect(t.dati.tavole[0].misure[0]).toMatchObject({ id: 'm1', nome: 'A1', tipo: 'area', valore: 12, um: 'm²', perimetro: 14, usataDa: [] })
    expect(t.dati.tavole[0].scale['1']).toMatch(/tarata su 1,00 m \(≈ 1:/)

    const r = await chiama(cfg, 'proponi_voci', {
      fonti: 'scheda-resina.pdf',
      analisi: [{ id: 'a1', descrizione: 'Pavimento in resina', um: 'm²', righe: [
        { codice: 'F.01.001', quantita: 0.1 },
        { descrizione: 'Resina epossidica', um: 'kg', quantita: 2, prezzo: 10, fonte: 'scheda tecnica' },
      ] }],
      voci: [{ analisi: 'a1', tavole: [{ tavola: 'A01 - Pianta', misura: 'A1' }, { tavola: 'A01 - Pianta', misura: 'A9' }] }],
    })
    expect(r.errore).toBe(false)
    expect(r.dati.inviate).toEqual({ voci: 1, analisi: 1, testi: 0, campi: 0, qe: 0 })
    // (1,25 + 20) × 1,15 × 1,10
    expect(r.dati.analisi[0]).toMatchObject({ prezzoUnitario: 26.88, righeDaVerificare: 1 })
    expect(r.dati.analisi[0].righe[0].esito).toBe('nell\'elenco prezzi del lavoro')
    expect(r.dati.voci[0]).toMatchObject({ esito: 'nuovo prezzo dall\'analisi', quantita: 12, misureDaTavole: 1 })
    expect(r.dati.voci[0].avviso).toMatch(/A9/)
    const [arrivato] = ia.proposteInAttesa(dir)
    expect(arrivato.pacchetto.fonti).toBe('scheda-resina.pdf')
    expect(arrivato.pacchetto.analisi[0].righe[0].trovata).toBeUndefined()
  })
})

describe('fase 4: tutto il lavoro, i campi, i controlli', () => {
  it('campi_lavoro, parte_lavoro e controlla_lavoro leggono il lavoro aperto; proponi_voci manda dati e righe del QE', async () => {
    const { l } = lavoroDiProva()
    ia.scriviAperto(dir, 1, { percorso: null, nome: 'Asilo', lavoro: l })
    const cfg: ConfigMcp = { prezzari: dir, lavori: [], dati: dir, cliente: 'Claude' }

    const c = await chiama(cfg, 'campi_lavoro', { solo_vuoti: true, gruppo: 'Committente' })
    expect(c.dati.lavoro).toBe('pubblico')
    expect(c.dati.campi.map((x: any) => x.campo)).toEqual(expect.arrayContaining(['dati.committente', 'dati.rup']))
    expect(c.dati.campi.every((x: any) => x.valore === null)).toBe(true)

    const k = await chiama(cfg, 'controlla_lavoro')
    expect(k.dati.riassunto.errore).toBeGreaterThan(0)
    expect(k.dati.controlli[0]).toMatchObject({ livello: 'errore', area: 'dati', campo: 'dati.committente' })

    const e = await chiama(cfg, 'parte_lavoro', { sezione: 'elenco_prezzi' })
    expect(e.dati.articoli[0]).toMatchObject({ codice: 'F.01.001', prezzo: 12.5, voci: 1 })
    expect((await chiama(cfg, 'parte_lavoro', { sezione: 'boh' })).errore).toBe(true)

    const p = await chiama(cfg, 'proponi_voci', {
      titolo: 'Dati dal contratto', fonti: 'contratto rep. 12/2027',
      campi: [{ campo: 'dati.committente', valore: 'Comune di Fantasia' }, { campo: 'contabilita.dataStipula', valore: '2027-01-20' }],
      qe: [{ descrizione: 'Imprevisti', tipo: 'percentuale', valore: 5, base: 'A' }],
    })
    expect(p.errore).toBe(false)
    expect(p.dati.inviate).toMatchObject({ voci: 0, campi: 2, qe: 1 })
    expect(p.dati.campi).toEqual([{ campo: 'dati.committente', valore: 'Comune di Fantasia', adesso: null }, { campo: 'contabilita.dataStipula', valore: '20/01/2027', adesso: null }])
    const [arrivo] = ia.proposteInAttesa(dir)
    expect(arrivo.pacchetto.campi).toHaveLength(2)
    expect(arrivo.pacchetto.qe[0]).toMatchObject({ descrizione: 'Imprevisti', tipo: 'percentuale', valore: 5, base: 'A' })

    const no = await chiama(cfg, 'proponi_voci', { campi: [{ campo: 'contabilita.dataStipula', valore: 'presto' }] })
    expect(no.errore).toBe(true)
    expect(no.testo).toMatch(/gg\/mm\/aaaa/)
  })
})
