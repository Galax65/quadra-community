/** L'archivio del lavoro in uno zip, e l'elenco dei file (archivio-lavoro.js): su disco, coi nomi che danno problemi. */
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const richiedi = createRequire(import.meta.url), radice = resolve(__dirname, '../..')
const a = richiedi(join(radice, 'archivio-lavoro.js')) as { crea(c: object, p: string, d: string): { percorso: string; file: number; no: string[] }; elenca(c: object, p: string): Promise<{ file: { p: string; peso: number; impronta?: string }[]; guaio?: string; delLavoro?: true }> }
const JSZip = richiedi(join(radice, 'vendor/jszip.min.js')) as { loadAsync(b: Uint8Array, o: { checkCRC32: boolean }): Promise<{ files: Record<string, { dir: boolean; async(t: 'nodebuffer' | 'uint8array'): Promise<Uint8Array> }> }> }
let D = ''
beforeEach(() => { D = mkdtempSync(join(tmpdir(), 'quadra-archivio-')) })
afterEach(() => { rmSync(D, { recursive: true, force: true }) })
const metti = (p: string, t: string | Uint8Array): void => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, t) }
const lavoro = (extra: object = {}): string => { const p = join(D, 'Città', 'Piazza però.quadra'); metti(p, JSON.stringify({ kind: 'quadra-project', ...extra, tools: {} })); return p }
const LUNGO = `Relazione ${'molto '.repeat(30)}lunga.txt`
const leggi = async (z: string): Promise<Record<string, Uint8Array>> => {
  const j = await JSZip.loadAsync(new Uint8Array(readFileSync(z)), { checkCRC32: true }), o: Record<string, Uint8Array> = {}
  for (const [n, f] of Object.entries(j.files)) if (!f.dir) o[n] = await f.async('uint8array')
  return o
}

describe('archivio del lavoro', () => {
  it('ci sono il lavoro, i documenti e l\'elenco con le impronte; estratto altrove è uguale', async () => {
    const p = lavoro(), doc = join(D, 'Città', 'Piazza però - Documenti')
    metti(join(doc, 'Allegati/1-PFTE/Tavola è.pdf'), new Uint8Array(5000).map((_, i) => i * 7)); metti(join(doc, `2-Esecutivo/Emissione 00/${LUNGO}`), 'x'.repeat(9000)); metti(join(doc, 'Allegati/vuoto.txt'), '')
    metti(join(doc, 'Allegati/~$aperto.docx'), 'no'); metti(join(doc, '.DS_Store'), 'no')
    const r = a.crea({}, p, join(D, 'Fuori.zip')), z = await leggi(r.percorso)
    expect(r).toMatchObject({ file: 4, no: [] })
    const nomi = Object.keys(z).map((n) => n.normalize('NFC'))
    expect(nomi).toContain('Piazza però/Piazza però.quadra'.normalize('NFC'))
    expect(nomi).toContain('Piazza però/Piazza però - Documenti/Allegati/1-PFTE/Tavola è.pdf'.normalize('NFC'))
    expect(nomi.some((n) => /~\$|DS_Store/.test(n))).toBe(false)
    const elenco = new TextDecoder().decode(z[Object.keys(z).find((n) => /ELENCO/.test(n))!])
    // prova di ripristino: estratto in un'altra cartella, ogni file ha l'impronta scritta nell'elenco
    for (const [n, b] of Object.entries(z)) {
      metti(join(D, 'altro posto', n), b)
      if (!/ELENCO/.test(n)) expect(elenco).toContain(`${createHash('sha256').update(b).digest('hex')}  ${String(b.length).padStart(12)}  ${n.normalize('NFC').split('/').slice(1).join('/')}`)
    }
    const nuovo = await a.elenca({}, join(D, 'altro posto', 'Piazza però', 'Piazza però.quadra')), prima = await a.elenca({}, p)
    expect(nuovo.file.map((f) => [f.p.normalize('NFC'), f.peso]).sort()).toEqual(prima.file.map((f) => [f.p.normalize('NFC'), f.peso]).sort())
  })
  it('non prende il posto di un file che c\'è, e non lascia pezzi', () => {
    const p = lavoro(); writeFileSync(join(D, 'A.zip'), 'mio')
    expect(a.crea({}, p, join(D, 'A.zip')).percorso).toBe(join(D, 'A 2.zip'))
    expect(readFileSync(join(D, 'A.zip'), 'utf8')).toBe('mio')
    expect(readdirSync(D).filter((n) => /tmp/.test(n))).toEqual([])
  })
  it('se i documenti stanno col lavoro prende solo le cartelle di Quadra', async () => {
    const p = lavoro({ cartellaDocumenti: { relativa: '.' } })
    metti(join(dirname(p), 'Allegati/a.pdf'), 'a'); metti(join(dirname(p), 'foto private.jpg'), 'no')
    const n = Object.keys(await leggi(a.crea({}, p, join(D, 'B.zip')).percorso))
    expect(n.some((x) => /Allegati\/a\.pdf$/.test(x))).toBe(true)
    expect(n.some((x) => /private/.test(x))).toBe(false)
  })
  it('se la cartella dei documenti non risponde non fa un archivio a metà', () => {
    const p = lavoro({ cartellaDocumenti: { relativa: 'Non arrivata' } })
    expect(() => a.crea({}, p, join(D, 'C.zip'))).toThrow(/non c'è/)
    expect(existsSync(join(D, 'C.zip'))).toBe(false)
  })
})
describe('elenco dei file', () => {
  it('l\'impronta solo agli allegati della stessa grandezza', async () => {
    const p = lavoro(), doc = join(D, 'Città', 'Piazza però - Documenti')
    metti(join(doc, 'Allegati/a.pdf'), 'uguale'); metti(join(doc, 'Allegati/b.pdf'), 'uguale'); metti(join(doc, 'Allegati/c.pdf'), 'altro ancora')
    const f = (await a.elenca({}, p)).file
    expect(f.filter((x) => x.impronta).map((x) => x.p).sort()).toEqual(['Allegati/a.pdf', 'Allegati/b.pdf'])
  })
})
