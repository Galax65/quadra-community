/**
 * LA CARTA INTESTATA DELLO STUDIO SU OGNI DOCUMENTO che esce da Quadra.
 *
 * «Carta intestata.docx» nella cartella dei modelli (carta-intestata.ts per il
 * modello e i suoi pezzi), o quella di chi firma il lavoro se ne ha una sua
 * («Carta intestata - Nome Cognome.docx»), vale per tutto: elaborati di Documenti, stampe di
 * Lavoro (computo, elenco prezzi, SAL, registri…), atti in pagina, Word.
 * Ogni strumento dice una volta come si compilano i campi della carta
 * (attivaCartaStudio), e i tre punti da cui escono i documenti la usano:
 *  - i PDF disegnati (stampa/registro-pdf): un «fondo» con intestazione e piè,
 *    e i margini della carta;
 *  - le anteprime degli atti in HTML (ui/anteprima-pdf): diventano PDF su carta;
 *  - il Word (doc/fascicolo, esportaEditabile): il testo entra nel modello.
 *
 * Solo nell'app desktop: la cartella dei modelli e il PDF da HTML li dà lei.
 * Nel browser, o senza la carta nella cartella, tutto resta com'era.
 */
import { loadJSZip } from '../vendor'
import { impostaFondoPdf } from '../stampa/registro-pdf'
import { impostaCartaAnteprima } from '../ui/anteprima-pdf'
import { cartaPer, nomeCartaDi, type IntestazionePdf, type JSZipCarta, inCartaIntestata, intestazioneDaModello, paginaSuCarta } from './carta-intestata'

type PonteModelli = (azione: string, nome?: string) => Promise<{ base64?: string; file?: { nome: string }[]; error?: string }>
type PonteDocumenti = (azione: string, a?: Record<string, unknown>) => Promise<{ dati?: Uint8Array; error?: string }>

function nativo<T>(k: 'modelli' | 'documenti'): T | null {
  const w = window as unknown as { ehubNative?: Record<string, unknown>; top?: { ehubNative?: Record<string, unknown> } | null }
  try { return ((w.ehubNative?.[k] ?? w.top?.ehubNative?.[k]) as T) ?? null } catch { return (w.ehubNative?.[k] as T) ?? null }
}

/**
 * I byte che tornano dall'app desktop vengono dalla finestra principale: per
 * uno strumento nel suo riquadro sono di un'altra finestra, e pdf-lib (che
 * controlla `instanceof Uint8Array`) li rifiuta. Si copiano in questa.
 */
const deQui = (b: ArrayLike<number> | ArrayBuffer): Uint8Array => (b instanceof ArrayBuffer ? new Uint8Array(b.slice(0)) : Uint8Array.from(b as ArrayLike<number>))

type ChiHaLaCarta = { titolo?: string; nome?: string }
let _valori: (() => Record<string, string>) | null = null
/** Chi firma il lavoro aperto: se ha una carta sua, i documenti escono su quella. */
let _chi: () => ChiHaLaCarta | null = () => null
/** Come si compilano i campi della carta nello strumento che stampa (null: niente carta). */
export function impostaValoriCarta(valori: (() => Record<string, string>) | null): void { _valori = valori }

const daBase64 = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
let _modello: { b64: string; bytes: Uint8Array } | null = null
/** La carta di questa persona nella cartella dei modelli: la sua o quella dello studio. Null: nessuna, o niente cartella. */
export async function cartaInUso(chi: ChiHaLaCarta | null): Promise<{ nome: string; sua: boolean } | null> {
  const p = nativo<PonteModelli>('modelli'); if (!p) return null
  try { const r = await p('elenco'); return r.error ? null : cartaPer((r.file ?? []).map((f) => f.nome), chi) } catch { return null }
}
/** Prepara la carta di un tecnico, copiando quella dello studio, e la apre in Word. Torna l'errore, o null. */
export async function nuovaCarta(chi: ChiHaLaCarta): Promise<string | null> {
  const p = nativo<PonteModelli>('modelli'), nome = nomeCartaDi(chi)
  if (!p) return 'La carta intestata si prepara nell\'app desktop'
  if (!nome) return 'Scrivi prima nome e cognome'
  try { return (await p('nuova-carta', nome)).error ?? null } catch (e) { return String(e) }
}
/** Il modello della carta, se c'è (letto ogni volta: chi lo cambia lo vede subito). */
export async function modelloCarta(): Promise<Uint8Array | null> {
  if (!_valori) return null
  const p = nativo<PonteModelli>('modelli'); if (!p) return null
  try {
    const c = await cartaInUso(_chi()); if (!c) return null
    const r = await p('leggi', c.nome)
    if (r.error || !r.base64) return null
    if (_modello?.b64 !== r.base64) _modello = { b64: r.base64, bytes: daBase64(r.base64) }
    return _modello.bytes
  } catch { return null }
}
async function jszip(): Promise<JSZipCarta> { await loadJSZip(); return (window as unknown as { JSZip: JSZipCarta }).JSZip }
/** I valori dei campi: quelli dello strumento; `extra` (il titolo del documento…) riempie solo quelli vuoti. */
const valori = (extra: Record<string, string> = {}): Record<string, string> => {
  let v: Record<string, string> = {}
  try { v = _valori?.() ?? {} } catch { v = {} }
  const out = { ...v }
  for (const [k, x] of Object.entries(extra)) if (x && !out[k]) out[k] = x
  return out
}

/** Intestazione e piè della carta per un documento (null se la carta non c'è). */
export async function intestazioneCarta(extra?: Record<string, string>): Promise<IntestazionePdf | null> {
  const m = await modelloCarta(); if (!m) return null
  const ip = await intestazioneDaModello(m, valori(extra), await jszip())
  return ip.intestazione || ip.piede ? ip : null
}

/** Una pagina HTML in PDF sulla carta dello studio; null se la carta (o l'app desktop) non c'è. */
export async function pdfSuCarta(html: string, extra?: Record<string, string>): Promise<Uint8Array | null> {
  const p = nativo<PonteDocumenti>('documenti'); if (!p) return null
  const ip = await intestazioneCarta(extra); if (!ip) return null
  const r = await p('pdf', { html: paginaSuCarta(html, ip), intestazione: ip.intestazione, piede: ip.piede })
  if (r.error || !r.dati) throw new Error(r.error || 'PDF non prodotto')
  return deQui(r.dati)
}

/** Un .docx fatto da Quadra dentro la carta dello studio; null se la carta non c'è. */
export async function wordSuCarta(docx: Uint8Array | Blob, extra?: Record<string, string>): Promise<Uint8Array | null> {
  const m = await modelloCarta(); if (!m) return null
  const b = docx instanceof Blob ? new Uint8Array(await docx.arrayBuffer()) : docx
  return inCartaIntestata(b, m, valori(extra), await jszip())
}

/** Il fondo dei PDF disegnati: una pagina con solo intestazione e piè, e i margini (mm) che lasciano. */
export interface FondoCarta { sopra: number; sotto: number; sinistra?: number; destra?: number; numera?: boolean; pdf: (pagine: number) => Promise<Uint8Array> }
const _fondi = new Map<string, Uint8Array>()
export async function fondoCarta(larghezzaPt: number, altezzaPt: number, extra?: Record<string, string>): Promise<FondoCarta | null> {
  const p = nativo<PonteDocumenti>('documenti'); if (!p) return null
  const ip = await intestazioneCarta(extra); if (!ip) return null
  const mm = (v: number): string => `${v.toFixed(1)}mm`
  // tante pagine vuote quante sono quelle del documento: così i numeri di pagina della carta sono giusti
  const pdf = async (pagine: number): Promise<Uint8Array> => {
    const n = ip.numera ? Math.max(1, pagine) : 1
    const chiave = JSON.stringify([larghezzaPt, altezzaPt, n, ip])
    const c = _fondi.get(chiave); if (c) return c
    const fogli = Array.from({ length: n }, (_, i) => `<div style="height:1px${i < n - 1 ? ';break-after:page' : ''}"></div>`).join('')
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:${larghezzaPt.toFixed(1)}pt ${altezzaPt.toFixed(1)}pt;margin:${mm(ip.alto || 10)} 0 ${mm(ip.basso || 10)} 0}html,body{margin:0}</style></head><body>${fogli}</body></html>`
    const r = await p('pdf', { html, intestazione: ip.intestazione, piede: ip.piede })
    if (r.error || !r.dati) throw new Error(r.error || 'La carta intestata non si prepara')
    const dati = deQui(r.dati)
    if (_fondi.size > 20) _fondi.clear()
    _fondi.set(chiave, dati)
    return dati
  }
  return { sopra: ip.alto, sotto: ip.basso, ...(ip.sx ? { sinistra: ip.sx } : {}), ...(ip.dx ? { destra: ip.dx } : {}), ...(ip.numera ? { numera: true } : {}), pdf }
}

/** Il titolo di un documento come va sulla carta: «COMPUTO METRICO» → «Computo metrico». */
const titoloCarta = (t: string): string => (t && t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t)

/**
 * Accende la carta dello studio per tutti i documenti dello strumento: PDF
 * disegnati, anteprime degli atti, Word (wordSuCarta). `valori` compila i campi;
 * `chi` è chi firma, che può avere la sua carta.
 */
export function attivaCartaStudio(valori: () => Record<string, string>, chi: () => ChiHaLaCarta | null = () => null): void {
  impostaValoriCarta(valori)
  _chi = chi
  impostaFondoPdf((w, h, titolo) => fondoCarta(w, h, { 'elaborato.titolo': titoloCarta(titolo) }))
  impostaCartaAnteprima((html, titolo) => pdfSuCarta(html, { 'elaborato.titolo': titolo }))
}

/**
 * Apre la cartella dei modelli dello studio (app desktop), dove va «Carta intestata.docx».
 * La prima volta l'app ci copia il modello di partenza. Torna l'errore, o null se è aperta.
 */
export async function apriCartellaModelli(): Promise<string | null> {
  const p = nativo<PonteModelli>('modelli')
  if (!p) return 'La cartella dei modelli si apre nell\'app desktop'
  try { const r = await p('apri-cartella'); return r.error ?? null } catch (e) { return String(e) }
}
