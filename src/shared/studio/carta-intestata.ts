/**
 * LA CARTA INTESTATA DELLO STUDIO: un modello Word («Carta intestata.docx»
 * nella cartella dei modelli) con l'intestazione e il piè di pagina dello
 * studio, i margini, i caratteri, e nel corpo il segnaposto {{contenuto}}.
 *
 * Due usi, così Word e PDF escono sulla stessa carta:
 *  - WORD (inCartaIntestata): il testo di un elaborato (il .docx che fa
 *    esportaEditabile) entra nel modello al posto di {{contenuto}}; il resto del
 *    modello (intestazioni, immagini, margini, stili) resta com'è, e i suoi
 *    segnaposti si compilano. Gli stili del testo che fa Quadra hanno nomi
 *    propri («Quadra Titolo 1»…, html-docx.ts), quindi il modello non li ha e
 *    si aggiungono: la carta dà pagina, intestazione, piè e margini, il testo
 *    resta impaginato come in anteprima (con il carattere scelto nelle stampe).
 *  - PDF (intestazioneDaModello): l'intestazione e il piè del modello diventano
 *    HTML semplice (testo, allineamento, grassetti, immagini) per la testata
 *    e il piede di ogni pagina del PDF, con lo spazio che serve.
 *
 * PURO: niente DOM, niente file. JSZip si passa da fuori.
 */
import { conTipiImmagine } from '../doc/html-docx'
import { compilaXmlWord, escXml } from './modelli'
import { type Contesto as ContestoWord, intestazioneHtml, stiliWord } from './word-layout'

interface ZipFile { async(t: 'string'): Promise<string>; async(t: 'base64'): Promise<string>; async(t: 'uint8array'): Promise<Uint8Array> }
interface Zip {
  file(nome: string): ZipFile | null
  file(nome: string, dati: string | Uint8Array): unknown
  files: Record<string, unknown>
  generateAsync(o: { type: 'uint8array'; compression?: 'DEFLATE' | 'STORE' }): Promise<Uint8Array>
}
export interface JSZipCarta { loadAsync(d: Uint8Array | ArrayBuffer): Promise<Zip> }

/** Il nome del modello nella cartella dei modelli dello studio. */
export const NOME_CARTA_INTESTATA = 'Carta intestata.docx'
/**
 * LA CARTA DI OGNI TECNICO: «Carta intestata - Nome Cognome.docx» nella stessa cartella. Vale per i
 * lavori che firma lui; chi non ha la sua usa quella dello studio. Il nome si riconosce anche col
 * titolo davanti, e senza badare a maiuscole e accenti.
 */
const RE_CARTA_TECNICO = /^Carta intestata - (.+)\.docx$/i
const pianoCarta = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
export const eCarta = (file: string): boolean => file === NOME_CARTA_INTESTATA || RE_CARTA_TECNICO.test(file)
/** Come si chiama la carta di un tecnico ('' senza nome). */
export const nomeCartaDi = (p: { nome?: string }): string => {
  const n = (p.nome ?? '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()
  return n ? `Carta intestata - ${n}.docx` : ''
}
/** La carta di chi firma, fra i file della cartella: la sua, o quella dello studio. Null: nessuna. */
export function cartaPer(file: string[], p: { titolo?: string; nome?: string } | null | undefined): { nome: string; sua: boolean } | null {
  const nome = pianoCarta(p?.nome ?? '')
  const buoni = nome ? [nome, pianoCarta(`${p?.titolo ?? ''} ${p?.nome ?? ''}`)] : []
  const sua = file.find((f) => { const m = RE_CARTA_TECNICO.exec(f.normalize('NFC')); return !!m && buoni.includes(pianoCarta(m[1])) })
  return sua ? { nome: sua, sua: true } : file.includes(NOME_CARTA_INTESTATA) ? { nome: NOME_CARTA_INTESTATA, sua: false } : null
}
/** Il segnaposto del corpo: lì entra il testo del documento. */
export const CONTENUTO = 'contenuto'

const RE_PARAGRAFO = /<w:p\b[^>]*>[\s\S]*?<\/w:p>|<w:p\b[^>]*\/>/g
const testoDi = (xml: string): string => [...xml.matchAll(/<w:t\b[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('')
const deXml = (s: string): string => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

/** Il contenuto di <w:body> di un document.xml, senza le proprietà di sezione (margini, intestazioni). */
export function corpoWord(documentXml: string): string {
  const m = /<w:body>([\s\S]*)<\/w:body>/.exec(documentXml)
  const corpo = m ? m[1] : ''
  return corpo.replace(/<w:sectPr\b[\s\S]*?<\/w:sectPr>\s*$/, '').replace(/<w:sectPr\b[^>]*\/>\s*$/, '')
}

/**
 * Mette `corpo` nel document.xml del modello: al posto del paragrafo che
 * contiene {{contenuto}}, o se manca in fondo, prima delle proprietà di sezione.
 */
export function innestaCorpo(modelloXml: string, corpo: string): string {
  let fatto = false
  const out = modelloXml.replace(RE_PARAGRAFO, (p) => {
    if (fatto || !/\{\{\s*contenuto\s*\}\}/.test(deXml(testoDi(p)))) return p
    fatto = true
    return corpo
  })
  if (fatto) return out
  const i = out.lastIndexOf('<w:sectPr')
  const j = out.lastIndexOf('</w:body>')
  const dove = i >= 0 && i < j ? i : j
  return dove < 0 ? out : out.slice(0, dove) + corpo + out.slice(dove)
}

interface Stile { id: string; nome: string; xml: string }
function stili(stylesXml: string): Stile[] {
  return [...stylesXml.matchAll(/<w:style\b[^>]*>[\s\S]*?<\/w:style>/g)].map((m) => ({
    id: /w:styleId="([^"]*)"/.exec(m[0])?.[1] ?? '',
    nome: (/<w:name w:val="([^"]*)"/.exec(m[0])?.[1] ?? '').toLowerCase(),
    xml: m[0],
  })).filter((s) => s.id)
}

/**
 * Lega gli stili del testo a quelli del modello. Per ogni stile usato nel
 * corpo: se il modello ne ha uno con lo stesso nome, il corpo usa il suo id
 * (in un Word italiano «heading 1» si chiama Titolo1); se non ce l'ha, la
 * definizione si aggiunge al modello. Restituisce corpo e stili nuovi.
 */
export function legaStili(corpo: string, stiliCorpo: string, stiliModello: string): { corpo: string; stili: string } {
  const delCorpo = stili(stiliCorpo)
  const delModello = stili(stiliModello)
  const usati = new Set([...corpo.matchAll(/<w:(?:pStyle|rStyle|tblStyle) w:val="([^"]*)"/g)].map((m) => m[1]))
  const rinomina = new Map<string, string>()
  const aggiunti: string[] = []
  for (const id of usati) {
    const s = delCorpo.find((x) => x.id === id)
    if (!s) continue
    const uguale = delModello.find((x) => x.nome && x.nome === s.nome)
    if (uguale) { if (uguale.id !== id) rinomina.set(id, uguale.id); continue }
    // un id già preso da un altro stile del modello: si aggiunge col nome di Quadra
    const nuovoId = delModello.some((x) => x.id === id) ? `Quadra${id}` : id
    if (nuovoId !== id) rinomina.set(id, nuovoId)
    aggiunti.push(s.xml.replace(/w:styleId="[^"]*"/, `w:styleId="${nuovoId}"`))
  }
  const c = rinomina.size
    ? corpo.replace(/(<w:(?:pStyle|rStyle|tblStyle) w:val=")([^"]*)(")/g, (m, a: string, id: string, b: string) => (rinomina.has(id) ? `${a}${rinomina.get(id)}${b}` : m))
    : corpo
  const st = aggiunti.length ? stiliModello.replace('</w:styles>', `${aggiunti.join('')}</w:styles>`) : stiliModello
  return { corpo: c, stili: st }
}

const PARTI_TESTO = /^word\/(document|header\d*|footer\d*)\.xml$/

/**
 * Un elaborato in Word sulla carta intestata dello studio: il testo di
 * `corpoDocx` nel modello, i segnaposti del modello compilati con `valori`.
 */
export async function inCartaIntestata(corpoDocx: Uint8Array | ArrayBuffer, modello: Uint8Array | ArrayBuffer, valori: Record<string, string>, JSZip: JSZipCarta): Promise<Uint8Array> {
  const [cz, mz] = await Promise.all([JSZip.loadAsync(corpoDocx), JSZip.loadAsync(modello)])
  const cDoc = await cz.file('word/document.xml')?.async('string')
  const mDoc = await mz.file('word/document.xml')?.async('string')
  if (!cDoc || !mDoc) throw new Error('Il modello della carta intestata non è un documento Word')
  // prima i segnaposti del modello ({{contenuto}} resta dov'è: è il posto del testo)
  const v = { ...valori, [CONTENUTO]: `{{${CONTENUTO}}}` }
  for (const nome of Object.keys(mz.files).filter((n) => PARTI_TESTO.test(n))) {
    const xml = await mz.file(nome)!.async('string')
    mz.file(nome, compilaXmlWord(xml, v))
  }
  const cStili = (await cz.file('word/styles.xml')?.async('string')) ?? ''
  const mStili = await mz.file('word/styles.xml')?.async('string')
  let corpo = corpoWord(cDoc)
  if (mStili) {
    const l = legaStili(corpo, cStili, mStili)
    corpo = l.corpo
    mz.file('word/styles.xml', l.stili)
  }
  // le foto del testo (html-docx.ts): i file, i loro rimandi e i formati passano nel modello
  const foto = Object.keys(cz.files).filter((n) => /^word\/media\/quadra-foto-\d+\.(jpeg|png)$/.test(n))
  if (foto.length) {
    const nomeRels = 'word/_rels/document.xml.rels', nomeTipi = '[Content_Types].xml'
    const delCorpo = [...((await cz.file(nomeRels)?.async('string')) ?? '').matchAll(/<Relationship\b[^>]*media\/quadra-foto-[^>]*\/>/g)].map((m) => m[0]).join('')
    const rels = (await mz.file(nomeRels)?.async('string')) ?? '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>'
    mz.file(nomeRels, rels.replace(/<Relationships\b([^>]*)\/>/, '<Relationships$1></Relationships>').replace('</Relationships>', `${delCorpo}</Relationships>`))
    mz.file(nomeTipi, conTipiImmagine((await mz.file(nomeTipi)?.async('string')) ?? ''))
    for (const n of foto) mz.file(n, await cz.file(n)!.async('uint8array'))
  }
  mz.file('word/document.xml', innestaCorpo((await mz.file('word/document.xml')!.async('string')), corpo))
  return mz.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}

/* ── L'intestazione per il PDF ─────────────────────────────────────────── */

export interface IntestazionePdf {
  /** HTML per la testata di ogni pagina (printToPDF headerTemplate), o '' */
  intestazione: string
  /** HTML per il piede, o '' */
  piede: string
  /** Lo spazio da lasciare in alto e in basso, in mm. */
  alto: number
  basso: number
  /** I margini laterali del modello, in mm (0 = quelli dello stile di stampa): testo e intestazione sulla stessa linea. */
  sx?: number
  dx?: number
  /** La carta numera le pagine da sé (campi PAGE/NUMPAGES): chi stampa non ripete «Pag. n». */
  numera?: boolean
}

/* ── I campi di Word in intestazione e piè ───────────────────────────────
   Word salva nel file l'ultimo valore di ogni campo («Pagina 1 di 1», la data
   del giorno in cui si è salvato il modello, il nome del file): stampati così
   sarebbero sbagliati. Numero e totale delle pagine diventano quelli del PDF,
   data e ora quelle di oggi, il nome del file è quello del documento (codice e
   titolo, o niente); gli altri campi tengono
   il valore salvato. */
const PAGINA = '\u27E6pagina\u27E7', PAGINE = '\u27E6pagine\u27E7'
const due = (n: number): string => String(n).padStart(2, '0')
function formatoData(figura: string, d: Date): string {
  return figura.replace(/\\/g, '').replace(/yyyy|yy|MMMM|MM|M|dd|d|HH|H|mm|ss/g, (k) => {
    switch (k) {
      case 'yyyy': return String(d.getFullYear())
      case 'yy': return due(d.getFullYear() % 100)
      case 'MMMM': return d.toLocaleDateString('it-IT', { month: 'long' })
      case 'MM': return due(d.getMonth() + 1)
      case 'M': return String(d.getMonth() + 1)
      case 'dd': return due(d.getDate())
      case 'd': return String(d.getDate())
      case 'HH': return due(d.getHours())
      case 'H': return String(d.getHours())
      case 'mm': return due(d.getMinutes())
      default: return due(d.getSeconds())
    }
  })
}
/** Il valore di un campo (null: resta quello salvato nel modello). */
function valoreCampo(istruzione: string, oggi: Date, nomeFile = ''): string | null {
  const nome = istruzione.trim().split(/\s+/)[0]?.toUpperCase() ?? ''
  const figura = /\\@\s*"([^"]*)"/.exec(istruzione)?.[1]
  if (nome === 'PAGE') return PAGINA
  if (nome === 'NUMPAGES' || nome === 'SECTIONPAGES') return PAGINE
  if (nome === 'DATE' || nome === 'PRINTDATE' || nome === 'SAVEDATE') return formatoData(figura || 'dd/MM/yyyy', oggi)
  if (nome === 'TIME') return formatoData(figura || 'HH.mm', oggi)
  if (nome === 'FILENAME') return nomeFile
  if (nome === 'FILESIZE' || nome === 'NUMWORDS' || nome === 'NUMCHARS' || nome === 'EDITTIME' || nome === 'REVNUM') return ''
  return null
}
const runCon = (rPr: string, t: string): string => (t ? `<w:r>${rPr}<w:t xml:space="preserve">${t}</w:t></w:r>` : '')
/** Toglie le copie di riserva delle caselle di testo e risolve i campi. */
export function campiWord(xml: string, oggi = new Date(), nomeFile = ''): string {
  // una casella di testo c'è due volte (mc:Choice e la copia mc:Fallback per i Word vecchi): se ne legge una
  let s = xml.replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/g, '')
  s = s.replace(/<w:fldSimple\b[^>]*w:instr="([^"]*)"[^>]*>([\s\S]*?)<\/w:fldSimple>/g, (_t, instr: string, dentro: string) => {
    const v = valoreCampo(deXml(instr), oggi, nomeFile)
    return v == null ? dentro : runCon(/<w:rPr>[\s\S]*?<\/w:rPr>/.exec(dentro)?.[0] ?? '', v)
  })
  let stato = 0, istr = '', rPr = '', salvato: string[] = []
  return s.replace(/<w:r\b[^>]*>[\s\S]*?<\/w:r>/g, (r) => {
    const fc = /w:fldCharType="(begin|separate|end)"/.exec(r)?.[1]
    if (fc === 'begin') { stato = 1; istr = ''; rPr = ''; salvato = []; return '' }
    if (stato === 0) return r
    if (stato === 1 && !fc) { istr += [...r.matchAll(/<w:instrText\b[^>]*>([^<]*)<\/w:instrText>/g)].map((m) => deXml(m[1])).join(''); return '' }
    if (fc === 'separate') { stato = 2; return '' }
    if (fc !== 'end') { if (!rPr) rPr = /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(r)?.[0] ?? ''; salvato.push(r); return '' }
    stato = 0
    const v = valoreCampo(istr, oggi, nomeFile)
    return v == null ? salvato.join('') : runCon(rPr, v)
  })
}

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', bmp: 'image/bmp' }

/**
 * Un'intestazione o un piè di Word in HTML (word-layout.ts: tabulazioni,
 * caselle e immagini posizionate, fondi, sottolineature, stili del modello),
 * con i campi risolti. Altezza in mm.
 */
export function parteHtml(xml: string, immagine: (rid: string) => string | null, ctx: Partial<Omit<ContestoWord, 'immagine'>> = {}, nomeFile = ''): { html: string; mm: number } {
  const x = intestazioneHtml(campiWord(xml, new Date(), nomeFile), { stili: ctx.stili ?? stiliWord(), larghezza: ctx.larghezza ?? 170, sx: ctx.sx ?? 20, alto: ctx.alto, immagine })
  // i numeri di pagina li mette chi stampa (printToPDF: le classi pageNumber e totalPages)
  return { html: x.html.split(PAGINA).join('<span class="pageNumber"></span>').split(PAGINE).join('<span class="totalPages"></span>'), mm: x.mm }
}

/** Il file di intestazione o di piè della prima sezione (quella «default»). */
async function parteDi(z: Zip, documentXml: string, tipo: 'header' | 'footer'): Promise<{ nome: string; xml: string } | null> {
  const rels = (await z.file('word/_rels/document.xml.rels')?.async('string')) ?? ''
  const refs = [...documentXml.matchAll(new RegExp(`<w:${tipo}Reference\\b[^>]*/>`, 'g'))].map((m) => m[0])
  const ref = refs.find((r) => /w:type="default"/.test(r)) ?? refs[0]
  const rid = ref && /r:id="([^"]*)"/.exec(ref)?.[1]
  const target = rid && new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]*)"`).exec(rels)?.[1]
    || rid && new RegExp(`<Relationship\\b[^>]*Target="([^"]*)"[^>]*Id="${rid}"`).exec(rels)?.[1]
  if (!target) return null
  const nome = `word/${target.replace(/^\/?word\//, '')}`
  const xml = await z.file(nome)?.async('string')
  return xml ? { nome, xml } : null
}

async function immaginiDi(z: Zip, nomeParte: string): Promise<(rid: string) => string | null> {
  const base = nomeParte.replace(/^word\//, '')
  const rels = (await z.file(`word/_rels/${base}.rels`)?.async('string')) ?? ''
  const mappa = new Map<string, string>()
  for (const m of rels.matchAll(/<Relationship\b[^>]*\/>/g)) {
    const id = /Id="([^"]*)"/.exec(m[0])?.[1]
    const t = /Target="([^"]*)"/.exec(m[0])?.[1]
    if (!id || !t || /TargetMode="External"/.test(m[0])) continue
    const ext = (t.split('.').pop() || '').toLowerCase()
    const f = z.file(`word/${t.replace(/^\/?word\//, '')}`)
    if (f && MIME[ext]) mappa.set(id, `data:${MIME[ext]};base64,${await f.async('base64')}`)
  }
  return (rid) => mappa.get(rid) ?? null
}

/** I margini della pagina del modello, in mm (per non stringere il testo più di Word). */
function marginiDi(documentXml: string): { alto: number; basso: number; header: number; footer: number; sx: number; dx: number } | null {
  const m = /<w:pgMar\b([^>]*)\/>/.exec(documentXml)
  if (!m) return null
  const v = (k: string): number => Number(new RegExp(`w:${k}="(-?\\d+)"`).exec(m[1])?.[1] ?? 0) / 56.6929
  return { alto: v('top'), basso: v('bottom'), header: v('header'), footer: v('footer'), sx: v('left'), dx: v('right') }
}

/**
 * L'intestazione e il piè di pagina del modello, in HTML per il PDF. I
 * segnaposti si compilano con `valori`; lo spazio in alto e in basso è quello
 * dell'intestazione più un respiro, mai meno dei margini del modello.
 */
export async function intestazioneDaModello(modello: Uint8Array | ArrayBuffer, valori: Record<string, string>, JSZip: JSZipCarta): Promise<IntestazionePdf> {
  const z = await JSZip.loadAsync(modello)
  const doc = await z.file('word/document.xml')?.async('string')
  if (!doc) throw new Error('Il modello della carta intestata non è un documento Word')
  const mg = marginiDi(doc)
  const sx = mg?.sx || 16, dx = mg?.dx || 16
  const largPagina = Number(/<w:pgSz\b[^>]*w:w="(\d+)"/.exec(doc)?.[1] ?? 11906) / 56.6929
  const leggi = async (n: string): Promise<string> => (await z.file(n)?.async('string')) ?? ''
  const stili = stiliWord(await leggi('word/styles.xml'), await leggi('word/theme/theme1.xml'), await leggi('word/settings.xml'))
  const nomeFile = valori.file || [valori['elaborato.codice'], valori['elaborato.titolo']].filter(Boolean).join(' — ')
  const fai = async (tipo: 'header' | 'footer'): Promise<{ html: string; mm: number; da: number }> => {
    const p = await parteDi(z, doc, tipo)
    const da = tipo === 'header' ? (mg?.header || 8) : (mg?.footer || 8)
    if (!p) return { html: '', mm: 0, da }
    const x = parteHtml(compilaXmlWord(p.xml, valori), await immaginiDi(z, p.nome), { stili, larghezza: largPagina - sx - dx, sx, ...(tipo === 'header' ? { alto: da } : {}) }, nomeFile)
    return { html: x.html, mm: x.html ? x.mm : 0, da }
  }
  const [h, f] = await Promise.all([fai('header'), fai('footer')])
  // come in Word: il testo comincia al margine del modello, o più giù se l'intestazione è più alta
  const alto = h.html ? Math.max(mg?.alto || 0, h.mm + h.da + 2) : 0
  const basso = f.html ? Math.max(mg?.basso || 0, f.mm + f.da + 2) : 0
  const base = `width:100%;box-sizing:border-box;font-size:10pt;color:#000;padding:0 ${dx.toFixed(1)}mm 0 ${sx.toFixed(1)}mm;-webkit-print-color-adjust:exact;print-color-adjust:exact;`
  // Chromium dà alle intestazioni un margine suo: lo si toglie, le misure sono quelle di Word
  const azzera = '<style>html,body{margin:0!important;padding:0!important}#header,#footer{padding:0!important;margin:0!important}</style>'
  return {
    intestazione: h.html ? `${azzera}<div style="${base}padding-top:${h.da.toFixed(1)}mm">${h.html}</div>` : '',
    // il piè di Chromium sta in fondo alla pagina: finisce alla distanza dal bordo del modello, come in Word
    piede: f.html ? `${azzera}<div style="${base}padding-bottom:${f.da.toFixed(1)}mm">${f.html}</div>` : '',
    alto,
    basso,
    sx: mg?.sx || 0,
    dx: mg?.dx || 0,
    numera: /class="(?:pageNumber|totalPages)"/.test(h.html + f.html),
  }
}

/**
 * Prepara la pagina HTML di un elaborato per il PDF su carta intestata: i
 * margini della pagina lasciano il posto a testata e piede, e l'intestazione
 * di studio di Quadra (se c'è) si toglie, perché la fa la carta.
 */
export function paginaSuCarta(html: string, c: IntestazionePdf): string {
  if (!c.intestazione && !c.piede) return html
  const mm = (k: string, v?: number): string => (v ? `margin-${k}:${v.toFixed(1)}mm;` : '')
  const css = `<style id="carta-intestata">@page{${mm('top', c.alto)}${mm('bottom', c.basso)}${mm('left', c.sx)}${mm('right', c.dx)}}.doc-letterhead{display:none!important}</style>`
  return html.includes('</head>') ? html.replace('</head>', `${css}</head>`) : css + html
}

/** Per i test e per chi scrive un modello: un testo in un paragrafo Word. */
export const paragrafoWord = (t: string): string => `<w:p><w:r><w:t xml:space="preserve">${escXml(t)}</w:t></w:r></w:p>`

/**
 * I campi della carta intestata che resterebbero vuoti (puntini sul foglio),
 * per avvisare prima di emettere. Quelli dell'elaborato e {{contenuto}} li
 * riempie l'emissione, e non contano.
 */
export async function campiVuotiCarta(modello: Uint8Array | ArrayBuffer, valori: Record<string, string>, JSZip: JSZipCarta): Promise<string[]> {
  const z = await JSZip.loadAsync(modello)
  const parti = Object.keys(z.files).filter((n) => PARTI_TESTO.test(n))
  const testo = (await Promise.all(parti.map((n) => z.file(n)!.async('string')))).map((x) => deXml(testoDi(x))).join('\n')
  const chiavi = [...new Set([...testo.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]))]
  return chiavi.filter((k) => k !== CONTENUTO && !k.startsWith('elaborato.') && k !== 'fase' && !String(valori[k] ?? '').trim())
}
