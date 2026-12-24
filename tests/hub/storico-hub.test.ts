// @vitest-environment jsdom
/** VERSIONI PRECEDENTI, CONTROLLO ALL'APERTURA E REGOLE nell'hub vero, con un guscio finto. */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { CON_DOCUMENTI } from '../edizione'

/* eslint-disable @typescript-eslint/no-explicit-any */
let P: any, F: any, B: any, T: any, R: any
const FILE = '/nas/Scuola.quadra', COPIA = '/dati/storico/Scuola [x]/2026-12-20 09.30.00.quadra'
const progetto = (n: number, altro: object = {}, lav: object = {}): string => JSON.stringify({ kind: 'quadra-project', v: 1, ts: 1, name: 'Scuola', ...altro, tools: { lavoro: { versione: 1, n, revisioni: [], avanzamenti: [], ...lav } } })
beforeAll(async () => {
  document.body.innerHTML = readFileSync(resolve(__dirname, '../../src/hub/index.html'), 'utf8').replace(/[\s\S]*<body[^>]*>/, '').replace(/<\/body>[\s\S]*/, '')
  if (typeof localStorage === 'undefined') {
    const m = new Map<string, string>()
    ;(globalThis as any).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, get length() { return m.size } }
  }
  ;(globalThis as any).fetch = async () => ({ ok: true, text: async () => '<html></html>' })
  // @ts-expect-error — moduli JS senza dichiarazioni di tipo
  await import('../../src/hub/main.js'); P = await import('../../src/hub/ui/progetto.js'); F = await import('../../src/hub/ui/frames.js'); B = await import('../../src/hub/ui/blocco.js'); T = await import('../../src/hub/ui/storico.js'); R = await import('../../src/hub/ui/regole.js')
  await new Promise((r) => setTimeout(r, 0))
})
let guscio: Record<string, any>, stato: any, disco: string, versioni: any[]
beforeEach(() => {
  stato = null; disco = progetto(7); versioni = [{ file: COPIA, ts: new Date(2026, 11, 20, 9, 30).getTime() }]
  for (const k of Object.keys(F.loadedFrames)) delete F.loadedFrames[k]
  F.loadedFrames.lavoro = { classList: { add() {}, remove() {} }, remove() {}, contentWindow: { postMessage(m: any) {
    if (m.type === 'hub:collect-state') window.dispatchEvent(new MessageEvent('message', { data: { type: 'app:full-state', appId: 'lavoro', state: { ...stato } } }))
    if (m.type === 'hub:restore-state') stato = m.state
  } } }
  guscio = {
    folderName: () => 'app', listHtml: () => ['Lavoro.html'], readText: () => '<html></html>', recenti: async () => [], recupero: async () => ({ ok: true }),
    saveProjectTo: vi.fn(async () => ({ path: FILE, firma: 'f2' })), saveProjectAs: vi.fn(async () => ({ canceled: true })), saveProject: vi.fn(async () => ({ canceled: true })),
    leggiProgetto: vi.fn(async (p: string) => ({ path: p, content: disco, firma: 'f1' })),
    blocco: vi.fn(async (a: string) => (a === 'stato' ? { blocco: null, mio: false } : { ok: true })),
    storico: vi.fn(async (a: string) => (a === 'elenco' ? { versioni, lavori: [{ percorso: FILE, nome: 'Scuola', ultima: 1 }], cartella: '/dati/storico', scelta: false, manca: false } : a === 'leggi' ? { content: progetto(3) } : a === 'ripristina' ? { path: '/nas/Scuola (versione).quadra' } : { ok: true })),
  }
  ;(window as any).ehubNative = guscio; (window as any).QUADRA_VERSIONS = { app: { version: '3.11.0' } }; window.confirm = () => true
})
afterEach(async () => { document.querySelectorAll('.ehb-modal-backdrop').forEach((x) => x.remove()); T.closeStorico(); R.closeRegole(); P.resetProjectSession(); localStorage.removeItem('quadra:regole-controlli'); await Promise.resolve(); delete (window as any).ehubNative })
async function premi(titolo: RegExp, pulsante: RegExp): Promise<string> {
  const m = await vi.waitFor(() => { const x = [...document.querySelectorAll('.ehb-modal')].find((e) => titolo.test(e.textContent ?? '')); if (!x) throw new Error('manca ' + titolo); return x })
  const t = m.textContent ?? ''; ;[...m.querySelectorAll('button')].find((b) => pulsante.test(b.textContent ?? ''))!.click(); return t
}
const azioni = (): string[] => guscio.storico.mock.calls.map((c: any[]) => c[0])

describe('all\'apertura', () => {
  it('il file com\'è va nello storico prima che gli strumenti lo ricevano', async () => {
    guscio.storico = vi.fn(async (a: string) => { if (a === 'apertura') expect(stato).toBeNull(); return {} })
    await P.apriRecente(FILE)
    expect(guscio.storico).toHaveBeenCalledWith('apertura', { percorso: FILE }); expect(stato.n).toBe(7)
  })
  it('salvato da una versione più recente: chiede, e annullando non si apre', async () => {
    disco = progetto(7, { app: { edizione: CON_DOCUMENTI ? 'completa' : 'community', versione: '3.12.0' } })
    const a = P.apriRecente(FILE); expect(await premi(/Prima di aprire/, /Annulla/)).toMatch(/3\.12\.0/); await a
    expect(stato).toBeNull()
    const b = P.apriRecente(FILE); await premi(/Prima di aprire/, /Apri lo stesso/); await b
    expect(stato.n).toBe(7)
  })
  it('un file troncato: lo dice, e porta alle versioni precedenti', async () => {
    disco = progetto(7).slice(0, 50)
    const a = P.apriRecente(FILE); expect(await premi(/non si apre/, /Versioni precedenti/)).toMatch(/c'è una versione precedente/); await a
    expect(document.getElementById('storico-overlay')!.classList.contains('open')).toBe(true); expect(stato).toBeNull()
  })
  it('un formato sconosciuto non si apre', async () => {
    disco = progetto(7, {}, { versione: 2 }); versioni = []
    const a = P.apriRecente(FILE); await premi(/versione di Quadra più recente/, /Ho capito/); await a
    expect(stato).toBeNull()
  })
})
describe('le versioni precedenti', () => {
  it('elenca data e importo, e ricorda il riassunto', async () => {
    await P.apriRecente(FILE); await T.openStorico()
    await vi.waitFor(() => expect(document.querySelector('.st-riga')!.textContent).toMatch(/20\/12\/2026 alle 09:30.*senza computo/s))
    expect(azioni()).toContain('annota')
  })
  it('si guarda in sola lettura: «Salva» non scrive sul lavoro, e si torna', async () => {
    await P.apriRecente(FILE); await P.guardaVersione(FILE, versioni[0])
    expect(stato.n).toBe(3); expect(B.solaLettura().versione).toMatch(/20\/12\/2026/); expect(P.percorsoCorrente()).toBeNull()
    expect(document.getElementById('sola-lettura')!.textContent).toMatch(/Versione precedente.*Torna al lavoro.*Ripristina come copia/s)
    const s = P.saveProgettoQuadra(); await premi(/versione precedente/, /Annulla/); await s
    expect(guscio.saveProjectTo).not.toHaveBeenCalled(); expect(guscio.saveProject).not.toHaveBeenCalled()
    ;[...document.querySelectorAll<HTMLButtonElement>('#sola-lettura button')].find((b) => /Torna/.test(b.textContent!))!.click()
    await vi.waitFor(() => { expect(stato.n).toBe(7); expect(P.percorsoCorrente()).toBe(FILE); expect(B.solaLettura()).toBeNull() })
  })
  it('ripristina in un file nuovo e apre quello', async () => {
    await P.apriRecente(FILE); await T.ripristinaVersione(FILE, COPIA)
    expect(guscio.storico).toHaveBeenCalledWith('ripristina', { percorso: FILE, file: COPIA })
    expect(P.percorsoCorrente()).toBe('/nas/Scuola (versione).quadra')
  })
  it('una copia aperta dal Finder si guarda, non si modifica', async () => {
    guscio.leggiProgetto = vi.fn(async () => ({ path: COPIA, content: progetto(3), versioneDi: FILE }))
    await P.apriRecente(COPIA)
    expect(B.solaLettura().versione).toMatch(/09:30/); expect(P.percorsoCorrente()).toBeNull()
  })
})
it('la copia nello storico non si è fatta: il lavoro è salvato, e lo dice', async () => {
  await P.apriRecente(FILE)
  guscio.saveProjectTo = vi.fn(async () => ({ path: FILE, firma: 'f2', storico: { errore: 'disco pieno' } }))
  expect(await P.saveProgettoQuadra()).toBe(true)
  expect(document.getElementById('hub-toast')!.textContent).toMatch(/salvato.*storico non si è fatta \(disco pieno\)/)
  expect(JSON.parse(guscio.saveProjectTo.mock.calls[0][1]).app).toEqual({ edizione: expect.any(String), versione: '3.11.0' })
})
describe('le regole dei controlli', () => {
  const scelte = (): any => JSON.parse(localStorage.getItem('quadra:regole-controlli') || '{}')
  it('si spengono e si tarano; quelle che fermano l\'emissione no', () => {
    R.openRegole()
    const c = document.querySelector<HTMLInputElement>('[data-regola="computo.quantita-zero"]')!
    c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); expect(scelte().spente).toEqual(['computo.quantita-zero'])
    const n = document.querySelector<HTMLInputElement>('[data-par]')!, id = n.dataset.di!
    n.value = n.min; n.dispatchEvent(new Event('change', { bubbles: true })); expect(Object.keys(scelte().parametri)).toEqual([id])
    const m = document.querySelector<HTMLInputElement>('[data-par]')!; m.value = '99999'; m.dispatchEvent(new Event('change', { bubbles: true })); expect(document.getElementById('hub-toast')!.textContent).toMatch(/Scrivi un numero fra/)
    document.querySelector<HTMLButtonElement>('[data-fa="fabbrica"]')!.click(); expect(scelte()).toEqual({})
    const f = document.querySelector<HTMLInputElement>('[data-regola="emissione.senza-cup"]'); if (f) expect(f.disabled).toBe(true)
  })
})
