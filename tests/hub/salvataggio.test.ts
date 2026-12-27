// @vitest-environment jsdom
/**
 * SALVARE SENZA PERDERE NIENTE: l'hub vero in jsdom, con un guscio desktop finto. Il file di un
 * collega non si sovrascrive, un salvataggio non riuscito ferma quello che veniva dopo, un file
 * senza una parte non si scrive, e se il disco non c'è non si salva altrove di nascosto.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/* eslint-disable @typescript-eslint/no-explicit-any */
let P: any, F: any, B: any
const FILE = '/nas/Scuola.quadra'
const progetto = (n: number): string => JSON.stringify({ kind: 'quadra-project', v: 1, ts: 1, name: 'Scuola', tools: { lavoro: { versione: 1, n } } })

beforeAll(async () => {
  const html = readFileSync(resolve(__dirname, '../../src/hub/index.html'), 'utf8')
  document.body.innerHTML = html.replace(/[\s\S]*<body[^>]*>/, '').replace(/<\/body>[\s\S]*/, '')
  if (typeof localStorage === 'undefined') {
    const m = new Map<string, string>()
    ;(globalThis as any).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, get length() { return m.size } }
  }
  ;(globalThis as any).fetch = async () => ({ ok: true, text: async () => '<html></html>' })
  // @ts-expect-error — moduli JS senza dichiarazioni di tipo
  await import('../../src/hub/main.js'); P = await import('../../src/hub/ui/progetto.js'); F = await import('../../src/hub/ui/frames.js'); B = await import('../../src/hub/ui/blocco.js')
  await new Promise((r) => setTimeout(r, 0))
})

let guscio: Record<string, any>, stato: { n: number }, muto: boolean
/** Lavoro finto: risponde con il suo stato, o tace. */
const strumento = (): any => ({
  classList: { add() {}, remove() {} }, remove() {},
  contentWindow: { postMessage(m: any) {
    if (m.type === 'hub:collect-state' && !muto) window.dispatchEvent(new MessageEvent('message', { data: { type: 'app:full-state', appId: 'lavoro', state: { ...stato } } }))
    if (m.type === 'hub:restore-state') stato = m.state
  } },
})
beforeEach(async () => {
  stato = { n: 1 }; muto = false
  for (const k of Object.keys(F.loadedFrames)) delete F.loadedFrames[k]
  F.loadedFrames.lavoro = strumento()
  guscio = {
    folderName: () => 'app', listHtml: () => ['Lavoro.html', 'Documenti.html'], readText: () => '<html></html>',
    saveProjectAs: vi.fn(async () => ({ path: '/altrove/Copia.quadra', firma: 'fc' })),
    saveProjectTo: vi.fn(async () => ({ path: FILE, firma: 'f2' })),
    leggiProgetto: vi.fn(async (p: string) => ({ path: p, content: progetto(7), firma: 'f1' })),
    recupero: vi.fn(async () => ({ ok: true })),
    recenti: async () => [],
    blocco: vi.fn(async (azione: string) => (azione === 'stato' ? { blocco: null, mio: false } : { ok: true })),
  }
  ;(window as any).ehubNative = guscio
  window.confirm = () => true
  await P.apriRecente(FILE) // «Scuola» aperto, letto con la firma f1
  await sporca()
  stato = { n: 8 }
})
afterEach(() => { document.querySelectorAll('.ehb-modal-backdrop').forEach((x) => x.remove()); P.resetProjectSession(); delete (window as any).ehubNative; vi.useRealTimers() })
// l'ultimo avviso aggancia il clic con un attimo di ritardo: la pagina finta deve esserci ancora
afterAll(() => new Promise((r) => setTimeout(r, 500)))
/** Segna il lavoro da salvare (l'hub ignora le modifiche subito dopo un'apertura). */
async function sporca(): Promise<void> {
  const ora = Date.now(), spia = vi.spyOn(Date, 'now').mockReturnValue(ora + 10_000)
  P.markProjectDirty(); spia.mockRestore()
  expect(P.projectDirty).toBe(true)
}
/** Aspetta la finestra con quel titolo e preme il pulsante. */
async function premi(titolo: RegExp, pulsante: RegExp): Promise<string> {
  const m = await vi.waitFor(() => {
    const x = [...document.querySelectorAll('.ehb-modal')].find((e) => titolo.test(e.textContent ?? ''))
    if (!x) throw new Error('manca la finestra ' + titolo); return x
  })
  const testo = m.textContent ?? ''
  ;[...m.querySelectorAll('button')].find((b) => pulsante.test(b.textContent ?? ''))!.click()
  return testo
}

describe('da salvare: solo se i dati sono cambiati', () => {
  const manda = (cambiato?: boolean): void => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'app:project-update', appId: 'lavoro', project: {}, ...(cambiato === undefined ? {} : { cambiato }) } })) }
  beforeEach(async () => { // @ts-expect-error modulo JS dell'hub: ascolta i messaggi appena caricato
    await import('../../src/hub/ui/bus.js'); await P.apriRecente(FILE) })
  it('ripubblicare, anche molto dopo l\'apertura, non segna niente; senza l\'indicazione vale come prima', () => {
    expect(P.projectDirty).toBe(false)
    const spia = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000)
    manda(false); expect(P.projectDirty).toBe(false)
    manda(); expect(P.projectDirty).toBe(true)
    spia.mockRestore()
  })
  it('una modifica vera conta anche appena aperto il lavoro', () => { manda(); expect(P.projectDirty).toBe(false); manda(true); expect(P.projectDirty).toBe(true) })
})

describe('salvare nel suo file', () => {
  it('riesce: dice la firma che aveva letto, e tiene quella nuova', async () => {
    expect(await P.saveProgettoQuadra()).toBe(true)
    expect(guscio.saveProjectTo.mock.calls[0]).toEqual([FILE, expect.stringContaining('"n": 8'), 'f1'])
    expect(P.projectDirty).toBe(false)
    await P.saveProgettoQuadra()
    expect(guscio.saveProjectTo.mock.calls[1][2]).toBe('f2')
  })

  it('un collega lo ha cambiato: non si sovrascrive; annullando resta tutto da salvare', async () => {
    guscio.saveProjectTo = vi.fn(async () => ({ error: 'cambiato', cambiato: true }))
    const s = P.saveProgettoQuadra()
    await premi(/cambiato da un collega/, /Annulla/)
    expect(await s).toBe(false)
    expect(P.projectDirty).toBe(true); expect(stato.n).toBe(8)
    // riprovando si riceve lo stesso avviso, e la copia salva le proprie modifiche
    const s2 = P.saveProgettoQuadra()
    await premi(/cambiato da un collega/, /Salva una copia/)
    expect(await s2).toBe(true)
    expect(guscio.saveProjectAs.mock.calls[0][1]).toContain('"n": 8')
    expect(P.percorsoCorrente()).toBe('/altrove/Copia.quadra')
  })

  it('«Rileggi il file» porta qui il lavoro del collega, e da lì si salva', async () => {
    guscio.saveProjectTo = vi.fn(async (_p: string, _c: string, firma: string) => (firma === 'f9' ? { path: FILE, firma: 'f10' } : { error: 'x', cambiato: true }))
    guscio.leggiProgetto = vi.fn(async (p: string) => ({ path: p, content: progetto(99), firma: 'f9' }))
    const s = P.saveProgettoQuadra()
    await premi(/cambiato da un collega/, /Rileggi/)
    await s
    expect(stato.n).toBe(99); expect(P.projectDirty).toBe(false)
    expect(await P.saveProgettoQuadra()).toBe(true)
  })

  it('il disco non si raggiunge: si dice, non si salva altrove, il lavoro resta da salvare', async () => {
    guscio.saveProjectTo = vi.fn(async () => ({ error: 'cartella non trovata' }))
    const s = P.saveProgettoQuadra()
    expect(await premi(/non è stato salvato/, /Annulla/)).toMatch(/cartella non trovata/)
    expect(await s).toBe(false)
    expect(guscio.saveProjectAs).not.toHaveBeenCalled()
    expect(P.projectDirty).toBe(true); expect(P.percorsoCorrente()).toBe(FILE)
  })

  it('«Riprova» salva quando il disco torna', async () => {
    guscio.saveProjectTo = vi.fn().mockResolvedValueOnce({ error: 'cartella non trovata' }).mockResolvedValue({ path: FILE, firma: 'f2' })
    const s = P.saveProgettoQuadra()
    await premi(/non è stato salvato/, /Riprova/)
    expect(await s).toBe(true)
  })

  it('il battito dice che il file è cambiato: senza modifiche si rilegge da solo', async () => {
    await P.saveProgettoQuadra()
    guscio.leggiProgetto = vi.fn(async (p: string) => ({ path: p, content: progetto(55), firma: 'f5' }))
    expect(await B.fileCambiato()).toBe(true)
    expect(stato.n).toBe(55)
  })
})

describe('se non si salva, ci si ferma', () => {
  beforeEach(() => { guscio.saveProjectTo = vi.fn(async () => ({ error: 'disco pieno' })) })

  it('«Nuovo progetto» › «Salva»: il lavoro resta aperto, la copia di recupero anche', async () => {
    guscio.recupero.mockClear()
    const n = P.newProgettoQuadra()
    await premi(/modifiche non salvate/, /^Salva$/)
    await premi(/non è stato salvato/, /Annulla/)
    await n
    expect(P.percorsoCorrente()).toBe(FILE); expect(P.projectDirty).toBe(true)
    expect(guscio.recupero).not.toHaveBeenCalledWith('cancella')
  })

  it('aprirne un altro: non si apre', async () => {
    const a = P.apriRecente('/nas/Ponte.quadra')
    await premi(/non è stato salvato/, /Annulla/)
    await a
    expect(stato.n).toBe(8); expect(P.percorsoCorrente()).toBe(FILE); expect(P.projectDirty).toBe(true)
  })

  it('uscire: il guscio riceve false, e non chiude', async () => {
    const q = (window as any).__quadraSalva()
    await premi(/non è stato salvato/, /Annulla/)
    expect(await q).toBe(false)
  })
})

describe('mai un file incompleto', () => {
  it('uno strumento che non risponde ferma il salvataggio; poi «Riprova»', async () => {
    muto = true; vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const s = P.saveProgettoQuadra()
    await vi.advanceTimersByTimeAsync(8100); vi.useRealTimers(); muto = false
    expect(guscio.saveProjectTo).not.toHaveBeenCalled()
    expect(await premi(/non è stato salvato/, /Riprova/)).toMatch(/Lavoro non risponde/)
    expect(await s).toBe(true)
    expect(guscio.saveProjectTo).toHaveBeenCalledTimes(1)
  })

  it('uno strumento non ancora aperto: vale il suo stato in attesa; Amministrazione non conta', async () => {
    P.pendingRestore.documenti = { versione: 1, schede: { a: {} } }
    F.loadedFrames.amministrazione = { classList: { add() {}, remove() {} }, contentWindow: { postMessage() {} } }
    expect(await P.saveProgettoQuadra()).toBe(true)
    expect(Object.keys(JSON.parse(guscio.saveProjectTo.mock.calls[0][1]).tools).sort()).toEqual(['documenti', 'lavoro'])
  })

  it('la copia di recupero e il «Salva» insieme: una raccolta sola, finiscono tutti e due', async () => {
    const [a, b] = await Promise.all([P.collectFullState(), P.collectFullState()])
    expect(a).toEqual({ states: { lavoro: { n: 8 } }, mancano: [] }); expect(b).toEqual(a)
  })

  it('ricaricando uno strumento il suo stato resta', async () => {
    expect(await P.tieniStatoPerRicarica('lavoro')).toBe(true)
    expect(P.pendingRestore.lavoro).toEqual({ n: 8 })
  })
})

describe('le parti di uno strumento che qui non c\'è restano nel file', () => {
  const PARTE = { versione: 1, parcelle: [{ id: 'p1', totale: 63652.89, nota: 'è «sua»' }] }
  const conParte = (tools: unknown): string => JSON.stringify({ kind: 'quadra-project', v: 1, ts: 1, name: 'Scuola', tools })
  const apri = async (testo: string, file = '/nas/Misto.quadra'): Promise<unknown> => {
    P.markProjectSaved(); guscio.leggiProgetto = vi.fn(async (p: string) => ({ path: p, content: testo, firma: 'm1' }))
    return P.apriRecente(file)
  }
  const salvato = (n = -1): any => JSON.parse(guscio.saveProjectTo.mock.calls.at(n)[1]).tools

  it('si apre, si salva due volte: la parte è identica, e il lavoro aggiornato', async () => {
    await apri(conParte({ lavoro: { versione: 1, n: 3 }, 'strumento-nuovo': PARTE }))
    stato = { n: 4 }
    expect(await P.saveProgettoQuadra()).toBe(true); expect(await P.saveProgettoQuadra()).toBe(true)
    for (const i of [0, 1]) expect(salvato(i)).toEqual({ lavoro: { n: 4 }, 'strumento-nuovo': PARTE })
  })
  it('sta anche nella copia di recupero', async () => {
    await apri(conParte({ lavoro: { versione: 1, n: 3 }, 'strumento-nuovo': PARTE }))
    await sporca(); guscio.recupero.mockClear()
    expect(await P.copiaDiRecupero()).toBe(true)
    expect(JSON.stringify(guscio.recupero.mock.calls)).toContain('strumento-nuovo')
  })
  it('non passa al lavoro aperto dopo, né a uno nuovo', async () => {
    await apri(conParte({ lavoro: { versione: 1, n: 3 }, 'strumento-nuovo': PARTE }))
    await apri(progetto(5), '/nas/Altro.quadra')
    await P.saveProgettoQuadra(); expect(Object.keys(salvato())).toEqual(['lavoro'])
    await apri(conParte({ lavoro: { versione: 1, n: 3 }, 'strumento-nuovo': PARTE }))
    P.resetProjectSession(); F.loadedFrames.lavoro = strumento()
    expect(Object.keys((await P.collectFullState()).states)).toEqual(['lavoro'])
  })
  it('un file con solo quella parte non si apre, lo dice, e il lavoro aperto resta', async () => {
    const prima = stato
    await apri(conParte({ 'strumento-nuovo': PARTE }), '/nas/Solo.quadra')
    expect(document.body.textContent).toMatch(/strumento che qui non c'è: strumento-nuovo/)
    expect(stato).toBe(prima)
  })
})

describe('un lavoro non si mescola con quello di prima', () => {
  it('uno strumento aperto di cui il file non ha la parte si svuota', async () => {
    const messaggi: any[] = []
    F.loadedFrames.documenti = { classList: { add() {}, remove() {} }, remove() {}, contentWindow: { postMessage(m: any) { messaggi.push(m) } } }
    P.markProjectSaved()
    await P.apriRecente('/nas/Altro.quadra')
    expect(messaggi.filter((m) => m.type === 'hub:restore-state')).toEqual([{ type: 'hub:restore-state', appId: 'documenti', state: null }])
    expect(stato).toMatchObject({ n: 7 })
  })

  it('il primo «Salva» chiede dove, e annullando il lavoro resta da salvare', async () => {
    P.resetProjectSession(); F.loadedFrames.lavoro = strumento()
    await sporca()
    guscio.saveProjectAs.mockResolvedValue({ canceled: true })
    expect(await P.saveProgettoQuadra()).toBe(false)
    expect(P.projectDirty).toBe(true); expect(P.percorsoCorrente()).toBeFalsy()
  })

  it('dopo il primo «Salva» il lavoro ha il suo file, e il secondo riscrive quello', async () => {
    P.resetProjectSession(); F.loadedFrames.lavoro = strumento()
    await sporca()
    guscio.saveProjectAs.mockResolvedValue({ path: '/progetti/progetto (2).quadra', firma: 'p1' })
    expect(await P.saveProgettoQuadra()).toBe(true)
    await sporca()
    expect(await P.saveProgettoQuadra()).toBe(true)
    expect(guscio.saveProjectAs).toHaveBeenCalledTimes(1)
    expect(guscio.saveProjectTo.mock.calls[0].slice(0, 1)).toEqual(['/progetti/progetto (2).quadra'])
    expect(guscio.saveProjectTo.mock.calls[0][2]).toBe('p1')
  })
})

describe('ripristino dopo un crash', () => {
  it('da salvare da subito, e la copia non si cancella: un altro crash non perde il lavoro', async () => {
    P.markProjectSaved() // all'avvio non c'è niente di modificato
    const copia = JSON.stringify({ ts: 1, nome: 'Scuola', percorso: null, firma: null, bundle: JSON.parse(progetto(9)) })
    guscio.recupero = vi.fn(async (azione: string) => (azione === 'leggi' ? { content: copia } : { ok: true }))
    const fine = P.avviaRecupero()
    await vi.waitFor(() => expect(document.querySelector('.ehb-modal')?.textContent).toMatch(/non salvato/))
    ;[...document.querySelectorAll<HTMLButtonElement>('.ehb-modal button')].find((b) => /Ripristina/.test(b.textContent ?? ''))!.click()
    await fine
    expect(stato).toMatchObject({ n: 9 })
    expect(P.projectDirty).toBe(true)
    expect(guscio.recupero.mock.calls.map((c: string[]) => c[0])).not.toContain('cancella')
  })
})
