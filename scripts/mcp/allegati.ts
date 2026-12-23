/**
 * I FILE DEGLI ELABORATI, lato server: quelli già in «<lavoro> - Documenti» si leggono (nome,
 * dimensione, data, pagine, testo dei PDF); quelli che l'assistente propone si controllano e si
 * lasciano in `ia/allegati/<pacchetto>/`, da dove Quadra li copia in «Allegati» se l'utente
 * accetta (ia.js). Qui non si scrive mai nella cartella del lavoro.
 *
 * Il testo dei PDF lo legge pdf.js, lo stesso delle anteprime di Quadra (vendor/, copiato
 * accanto al server da build-mcp.mjs). Dove i caratteri non hanno una codifica leggibile, o la
 * pagina è un'immagine, lo si dice: non si ricavano quote per tentativi.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cartellaIa } from './scambio'

export const cartellaAllegati = (dati: string): string => join(cartellaIa(dati), 'allegati')
/** I formati che si possono proporre. */
export const ESTENSIONI_ALLEGATO = ['.pdf', '.png', '.jpg', '.jpeg', '.docx', '.dxf']
const MAX_MESSAGGIO = 10 * 1024 * 1024, MAX_DISCO = 50 * 1024 * 1024

const dentro = (f: string, dir: string): boolean => f === dir || f.startsWith(dir.endsWith(sep) ? dir : dir + sep)
const campoLetto = new Map<string, { firma: string; valore: { relativa?: unknown; assoluta?: unknown } | null }>()
const chiave = (d: string): string => resolve(d).normalize('NFC').toLowerCase()
/**
 * La cartella dei documenti di un lavoro: quella scelta in Quadra (`cartellaDocumenti` nel
 * .quadra, vedi cartelle-documenti.js: stessa lettura), o «Lavoro - Documenti». Sempre dentro la
 * cartella del .quadra: una scelta di prima che ne sta fuori non si legge, e lo si dice.
 */
export function cartellaDocumentiDi(percorso: string): string {
  const dir = dirname(percorso)
  let fuori: string | null = null
  try {
    const st = statSync(percorso), firma = `${st.mtimeMs}|${st.size}|${st.ino}`
    if (campoLetto.get(percorso)?.firma !== firma) {
      const v = (JSON.parse(readFileSync(percorso, 'utf8')) as { cartellaDocumenti?: unknown }).cartellaDocumenti
      campoLetto.set(percorso, { firma, valore: v && typeof v === 'object' ? v : null })
    }
    const o = campoLetto.get(percorso)!.valore
    const rel = typeof o?.relativa === 'string' && o.relativa ? resolve(dir, o.relativa) : null
    const ass = typeof o?.assoluta === 'string' && isAbsolute(o.assoluta) ? o.assoluta : null
    const scelta = [rel, ass].find((d) => d && dentro(chiave(d), chiave(dir)))
    if (scelta) return scelta
    fuori = ass || rel
  } catch { /* il file non si legge: la cartella di partenza */ }
  if (fuori) throw new Error(`I documenti di questo lavoro stanno fuori dalla sua cartella (${fuori}): non leggibili da qui. In Quadra l'utente li porta dentro, dalla pagina della fase, «⋯ Altro», «Cambia cartella…»`)
  return join(dir, `${basename(percorso).replace(/\.quadra$/i, '')} - Documenti`)
}
/** Le cartelle di Quadra lì dentro: la cartella scelta può avere anche file che col lavoro non c'entrano. */
const DI_QUADRA = /^(Allegati|In lavorazione|Modelli compilati|Esportazioni|Copie consegnate|[^/]+\/((Emissione|Bozza) \d+|Annullate))\//

/* ── leggere ─────────────────────────────────────────────────────────────── */

/** Un file dei documenti del lavoro: il nome in «Allegati», o il percorso dentro la cartella dei documenti. */
export function fileDeiDocumenti(percorso: string | null, nome: string): string {
  if (!percorso) throw new Error('Il lavoro non è ancora salvato: i suoi allegati stanno in una cartella accanto al file. Chiedi all\'utente di salvarlo')
  if (!nome.trim() || nome.includes('\0') || nome.split(/[\\/]/).includes('..')) throw new Error(`«${nome}»: percorso non valido`)
  const base = cartellaDocumentiDi(percorso)
  const f = [join(base, 'Allegati', nome), resolve(base, nome)].find((x) => DI_QUADRA.test(relative(base, x).split(sep).join('/')) && existsSync(x) && statSync(x).isFile())
  if (!f) throw new Error(`«${nome}» non c'è nella cartella dei documenti del lavoro (${base})${existsSync(base) ? '' : ', che non esiste'}. Se la cartella è sincronizzata (NAS, Drive), può non essere ancora arrivato`)
  const vero = realpathSync(f)
  if (!dentro(vero, realpathSync(base))) throw new Error(`«${nome}» sta fuori dalla cartella dei documenti del lavoro`)
  return vero
}

export interface InfoFile { nome: string; byte?: number; modificato?: string; pagine?: number; manca?: string; nonLeggibile?: string }
const pagineLette = new Map<string, number | null>()
/** Che file è, per gli elenchi. Collegato ma sparito dal disco: si dice. */
export async function infoAllegato(percorso: string | null, nome: string): Promise<InfoFile> {
  let f: string
  try { f = fileDeiDocumenti(percorso, nome) } catch (e) { return { nome, manca: (e as Error).message } }
  const st = statSync(f), out: InfoFile = { nome, byte: st.size, modificato: st.mtime.toISOString().slice(0, 16).replace('T', ' ') }
  if (extname(f).toLowerCase() !== '.pdf' || st.size > MAX_DISCO) return out
  const k = `${f}|${st.mtimeMs}`
  if (!pagineLette.has(k)) { try { const d = await apriPdf(readFileSync(f)); pagineLette.set(k, d.numPages); await d.destroy() } catch { pagineLette.set(k, null) } }
  const n = pagineLette.get(k)
  return n ? { ...out, pagine: n } : { ...out, nonLeggibile: 'il PDF non si apre da qui (protetto, o rovinato)' }
}

interface Pdf { numPages: number; getPage(n: number): Promise<{ getTextContent(): Promise<{ items: { str?: string; hasEOL?: boolean }[] }> }>; destroy(): Promise<void> }
interface PdfJs { GlobalWorkerOptions: { workerSrc: string }; getDocument(o: Record<string, unknown>): { promise: Promise<Pdf> } }
let pdfjs: PdfJs | undefined
async function apriPdf(byte: Uint8Array): Promise<Pdf> {
  if (!pdfjs) {
    const qui = dirname(fileURLToPath(import.meta.url))
    const dir = [qui, resolve(qui, '..', 'vendor'), resolve(qui, '..', '..', 'vendor')].find((d) => existsSync(join(d, 'pdf.min.js')))
    if (!dir) throw new Error('Il lettore dei PDF non è in questa copia di Quadra')
    pdfjs = createRequire(import.meta.url)(join(dir, 'pdf.min.js')) as PdfJs
    pdfjs.GlobalWorkerOptions.workerSrc = join(dir, 'pdf.worker.min.js')
  }
  return pdfjs.getDocument({ data: new Uint8Array(byte), isEvalSupported: false, useSystemFonts: false, verbosity: 0 }).promise
}

/** I caratteri di un PDF senza tabella di codifica escono come segni a caso: si riconoscono, non si interpretano. */
export function testoIlleggibile(t: string): boolean {
  const s = t.replace(/\s/g, '')
  if (s.length < 8) return false
  // segni di controllo, zone private di Unicode, segnaposto
  // eslint-disable-next-line no-control-regex
  if ((s.match(/[\u0000-\u001f\u007f-\u009f\ue000-\uf8ff\ufffd]/g) ?? []).length / s.length > 0.03) return true
  if ((s.match(/[\p{L}\p{N}]/gu) ?? []).length / s.length < 0.4) return true
  const lettere = s.match(/\p{L}/gu) ?? []
  return lettere.length >= 60 && (lettere.join('').match(/[aeiouàèéìòù]/gi) ?? []).length / lettere.length < 0.2
}

const MAX_TESTO = 60000
/** Il testo di un PDF, pagina per pagina. `da`–`a` comprese. */
export async function testoPdf(file: string, da = 1, a = Infinity): Promise<{ pagine: number; testo: { pagina: number; testo?: string; nonLeggibile?: string }[]; continua?: number }> {
  if (statSync(file).size > MAX_DISCO) throw new Error('Il PDF supera i 50 MB: non leggibile da qui')
  let d: Pdf
  try { d = await apriPdf(readFileSync(file)) } catch (e) { throw new Error(`Il PDF non si apre (protetto da password o rovinato): non leggibile da qui. ${(e as Error).message}`) }
  try {
    const testo: { pagina: number; testo?: string; nonLeggibile?: string }[] = []
    let tot = 0
    for (let n = Math.max(1, da); n <= Math.min(d.numPages, a); n++) {
      const c = await (await d.getPage(n)).getTextContent()
      const t = c.items.map((i) => (i.str ?? '') + (i.hasEOL ? '\n' : '')).join('').trim()
      if (tot && tot + t.length > MAX_TESTO) return { pagine: d.numPages, testo, continua: n }
      tot += t.length
      testo.push(!t ? { pagina: n, nonLeggibile: 'nessun testo: la pagina è un\'immagine o il testo è disegnato' }
        : testoIlleggibile(t) ? { pagina: n, nonLeggibile: 'il testo c\'è ma la codifica dei caratteri non si legge: non ricavarne parole né quote' } : { pagina: n, testo: t.slice(0, MAX_TESTO) })
    }
    return { pagine: d.numPages, testo }
  } finally { await d.destroy() }
}

/* ── proporre ────────────────────────────────────────────────────────────── */

/** Il nome del file, senza cartelle né segni che un disco non vuole. */
export function nomePulito(n: string): string {
  const base = basename(n.replace(/\\/g, '/')), ext = extname(base).toLowerCase()
  // eslint-disable-next-line no-control-regex
  const nome = base.slice(0, base.length - ext.length).normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 100).trim()
  if (!nome) throw new Error(`«${n}»: nome di file non valido`)
  if (!ESTENSIONI_ALLEGATO.includes(ext)) throw new Error(`«${n}»: si allegano solo PDF, immagini (PNG, JPEG), Word (.docx) e DXF`)
  return nome + ext
}

/** Il contenuto è davvero quello che dice l'estensione? */
function eDavvero(ext: string, b: Uint8Array): boolean {
  const inizio = (...x: number[]): boolean => x.every((v, i) => b[i] === v)
  if (ext === '.pdf') return Buffer.from(b.subarray(0, 1024)).includes('%PDF-')
  if (ext === '.png') return inizio(0x89, 0x50, 0x4e, 0x47)
  if (ext === '.jpg' || ext === '.jpeg') return inizio(0xff, 0xd8, 0xff)
  if (ext === '.docx') return inizio(0x50, 0x4b, 3, 4) && Buffer.from(b).includes('word/document.xml') && !Buffer.from(b).includes('vbaProject')
  const testa = Buffer.from(b.subarray(0, 4096)).toString('latin1')
  return testa.startsWith('AutoCAD Binary DXF') || /^\s*(999\s[^\n]*\n\s*)*0\s+SECTION/.test(testa)
}

export interface FileProposto { nome: string; byte: Uint8Array; /** Lasciato in ia/allegati: preso il file, quello lì si toglie. */ daTogliere?: string }
/**
 * Il file di una proposta, letto e controllato, senza scrivere niente: dal messaggio (base64) o da
 * un file che c'è già, in ia/allegati o nella cartella del lavoro. Nient'altro del disco.
 */
export function leggiFileProposto(p: Record<string, unknown>, dati: string, percorso: string): FileProposto {
  const file = typeof p['file'] === 'string' ? p['file'].trim() : ''
  if (!file) throw new Error('manca «file»: il nome del file da allegare')
  if (file.includes('\0') || file.split(/[\\/]/).includes('..')) throw new Error(`«${file}»: un percorso con «..» non si accetta`)
  const nome = nomePulito(file)
  let byte: Uint8Array, daTogliere: string | undefined
  if (typeof p['base64'] === 'string' && p['base64']) {
    const t = p['base64'].replace(/^data:[^,]*,/, '').replace(/\s/g, '')
    if (t.length > MAX_MESSAGGIO * 4 / 3 + 4) throw new Error(`«${nome}» supera i 10 MB: lascialo in ${cartellaAllegati(dati)}, o chiedi all'utente di sceglierlo in Quadra`)
    if (!t || t.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(t)) throw new Error(`«${nome}»: il base64 non è valido`)
    byte = new Uint8Array(Buffer.from(t, 'base64'))
  } else {
    const ia = cartellaAllegati(dati), lavoro = dirname(percorso)
    const prova = isAbsolute(file) ? [file] : [join(ia, file), join(lavoro, file)]
    const f = prova.find((x) => existsSync(x) && statSync(x).isFile())
    if (!f) throw new Error(`«${file}» non trovato: mandalo nel messaggio («base64», fino a 10 MB), oppure lascialo in ${ia} o nella cartella del lavoro (${lavoro})`)
    const vero = realpathSync(f), inIa = existsSync(ia) && dentro(vero, realpathSync(ia))
    if (!inIa && !dentro(vero, realpathSync(lavoro))) throw new Error(`«${file}» sta fuori dalla cartella del lavoro: si allegano solo file di ${lavoro}, o lasciati in ${ia}`)
    if (inIa && dirname(relative(realpathSync(ia), vero)) !== '.') throw new Error(`«${file}» è di un'altra proposta`)
    if (statSync(vero).size > MAX_DISCO) throw new Error(`«${nome}» supera i 50 MB: l'utente lo sceglie da sé in Quadra`)
    byte = new Uint8Array(readFileSync(vero))
    if (inIa) daTogliere = vero
  }
  if (!byte.length || !eDavvero(extname(nome), byte)) throw new Error(`«${nome}»: il contenuto non è quello di un file ${extname(nome)}`)
  return { nome, byte, ...(daTogliere ? { daTogliere } : {}) }
}

/** Lascia il file per Quadra, nella cartella del pacchetto. */
export function lasciaAllegato(dati: string, copia: string, f: FileProposto): void {
  const dest = join(cartellaAllegati(dati), copia)
  mkdirSync(dirname(dest), { recursive: true })
  const tmp = `${dest}.tmp`
  if (f.daTogliere) copyFileSync(f.daTogliere, tmp); else writeFileSync(tmp, f.byte)
  renameSync(tmp, dest)
  if (f.daTogliere) rmSync(f.daTogliere, { force: true })
}
/** Un pacchetto ritirato o sostituito prima di arrivare: i suoi file non servono più. */
export function togliAllegatiDi(dati: string, pacchetto: string): void {
  if (/^[\w-][\w.-]{0,99}$/.test(pacchetto)) rmSync(join(cartellaAllegati(dati), pacchetto), { recursive: true, force: true })
}
