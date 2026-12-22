/**
 * DA PAGINA HTML A WORD, CON LA SUA FORMA.
 *
 * Gli atti e gli elaborati di Quadra sono pagine HTML (renderDocPage). Il Word
 * da ritoccare deve somigliare alla stampa: il frontespizio su una pagina sua,
 * centrato e con le sue grandezze; i titoli come titoli; grassetti e corsivi
 * dentro il testo; gli a capo; gli elenchi (anche annidati); le tabelle con le
 * colonne dei numeri a destra; le firme; i salti pagina.
 *
 * Il testo usa stili PROPRI di Quadra («Quadra Testo», «Quadra Titolo 1»…),
 * con nomi che un modello di Word non ha: sulla carta intestata dello studio
 * (carta-intestata.ts) si aggiungono ai suoi, e il testo non eredita i rientri
 * o i caratteri pensati per una lettera. La carta dà la pagina: intestazione,
 * piè, margini.
 *
 * Si cammina il DOM (DOMParser: browser, o jsdom nei test) e si scrive OOXML.
 */
import { escHtml as xesc } from './index'

export type CarattereWord = 'sans' | 'serif' | 'mono'
export interface OpzioniWord { carattere?: CarattereWord }

const FONT: Record<CarattereWord, string> = { sans: 'Arial', serif: 'Times New Roman', mono: 'Courier New' }

/* ── Gli stili di Quadra ───────────────────────────────────────────────── */

/** Gli stili del testo: id e nomi propri, perché un modello di Word non li abbia già. */
export function stiliQuadra(o: OpzioniWord = {}): string {
  const f = FONT[o.carattere ?? 'sans']
  const font = `<w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}" w:eastAsia="${f}"/>`
  const st = (id: string, nome: string, pPr: string, rPr: string, base = 'QuadraTesto'): string =>
    `<w:style w:type="paragraph" w:customStyle="1" w:styleId="${id}"><w:name w:val="${nome}"/>${id === 'QuadraTesto' ? '' : `<w:basedOn w:val="${base}"/>`}<w:next w:val="QuadraTesto"/><w:qFormat/><w:pPr>${pPr}</w:pPr><w:rPr>${rPr}</w:rPr></w:style>`
  return [
    st('QuadraTesto', 'Quadra Testo', '<w:spacing w:before="0" w:after="100" w:line="264" w:lineRule="auto"/><w:ind w:left="0" w:right="0" w:firstLine="0"/><w:jc w:val="both"/>', `${font}<w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="it-IT"/>`),
    st('QuadraTitolo', 'Quadra Titolo', '<w:keepNext/><w:spacing w:before="0" w:after="120"/><w:jc w:val="left"/>', '<w:b/><w:sz w:val="34"/><w:szCs w:val="34"/>'),
    st('QuadraTitolo1', 'Quadra Titolo 1', '<w:keepNext/><w:keepLines/><w:spacing w:before="360" w:after="120"/><w:jc w:val="left"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="28"/><w:szCs w:val="28"/>'),
    st('QuadraTitolo2', 'Quadra Titolo 2', '<w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="80"/><w:jc w:val="left"/><w:outlineLvl w:val="1"/>', '<w:b/><w:sz w:val="23"/><w:szCs w:val="23"/>'),
    st('QuadraTitolo3', 'Quadra Titolo 3', '<w:keepNext/><w:keepLines/><w:spacing w:before="180" w:after="60"/><w:jc w:val="left"/><w:outlineLvl w:val="2"/>', '<w:b/><w:i/><w:sz w:val="21"/><w:szCs w:val="21"/>'),
    st('QuadraElenco', 'Quadra Elenco', '<w:spacing w:after="40"/><w:jc w:val="left"/>', ''),
    st('QuadraTabella', 'Quadra Tabella', '<w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="left"/>', '<w:sz w:val="19"/><w:szCs w:val="19"/>'),
    st('QuadraNota', 'Quadra Nota', '<w:spacing w:after="80"/><w:jc w:val="left"/>', '<w:i/><w:color w:val="555555"/><w:sz w:val="19"/><w:szCs w:val="19"/>'),
    st('QuadraFrontespizio', 'Quadra Frontespizio', '<w:spacing w:before="0" w:after="80"/><w:jc w:val="center"/>', ''),
    st('QuadraFirma', 'Quadra Firma', '<w:keepNext/><w:keepLines/><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/>', ''),
  ].join('')
}

/* ── I pezzi di OOXML ──────────────────────────────────────────────────── */

interface Fmt { b?: boolean; i?: boolean; u?: boolean; sz?: number; color?: string; caps?: boolean; sup?: boolean; sub?: boolean; todo?: boolean }

const rPr = (f: Fmt): string => {
  const x = (f.b ? '<w:b/><w:bCs/>' : '') + (f.i || f.todo ? '<w:i/><w:iCs/>' : '') + (f.caps ? '<w:caps/>' : '')
    + (f.todo ? '<w:color w:val="9A6A00"/><w:shd w:val="clear" w:color="auto" w:fill="FBF1D8"/>' : f.color ? `<w:color w:val="${f.color}"/>` : '')
    + (f.sz ? `<w:sz w:val="${f.sz}"/><w:szCs w:val="${f.sz}"/>` : '') + (f.u ? '<w:u w:val="single"/>' : '')
    + (f.sup ? '<w:vertAlign w:val="superscript"/>' : f.sub ? '<w:vertAlign w:val="subscript"/>' : '')
  return x ? `<w:rPr>${x}</w:rPr>` : ''
}
const runTesto = (t: string, f: Fmt): string => `<w:r>${rPr(f)}<w:t xml:space="preserve">${xesc(t)}</w:t></w:r>`
const runA = (f: Fmt): string => `<w:r>${rPr(f)}<w:br/></w:r>`
const SALTO = '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>'

interface Par { stile: string; jc?: string; prima?: number; dopo?: number; rientro?: number; sporgente?: number; salto?: boolean; keepNext?: boolean }
const pPr = (p: Par): string => `<w:pPr><w:pStyle w:val="${p.stile}"/>${p.keepNext ? '<w:keepNext/>' : ''}${p.salto ? '<w:pageBreakBefore/>' : ''}`
  + (p.prima != null || p.dopo != null ? `<w:spacing${p.prima != null ? ` w:before="${p.prima}"` : ''}${p.dopo != null ? ` w:after="${p.dopo}"` : ''}/>` : '')
  + (p.rientro != null ? `<w:ind w:left="${p.rientro}"${p.sporgente ? ` w:hanging="${p.sporgente}"` : ''}/>` : '')
  + (p.jc ? `<w:jc w:val="${p.jc}"/>` : '') + '</w:pPr>'
const paragrafo = (p: Par, runs: string): string => `<w:p>${pPr(p)}${runs}</w:p>`

/* ── Il DOM ────────────────────────────────────────────────────────────── */

const INLINE = new Set(['A', 'ABBR', 'B', 'BR', 'CODE', 'EM', 'I', 'KBD', 'LABEL', 'MARK', 'Q', 'S', 'SMALL', 'SPAN', 'STRONG', 'SUB', 'SUP', 'TIME', 'U', 'VAR', 'FONT', 'BDI'])
const SALTA = new Set(['SCRIPT', 'STYLE', 'BUTTON', 'NOSCRIPT', 'TEMPLATE', 'INPUT', 'SELECT', 'TEXTAREA', 'SVG', 'CANVAS', 'IMG', 'IFRAME'])
const ELEMENT = 1, TESTO = 3

const stile = (el: Element): string => (el.getAttribute('style') || '').toLowerCase().replace(/\s+/g, '')
const saltoPrima = (el: Element): boolean => /(?:^|;)(?:page-)?break-before:(?:page|always)/.test(stile(el))
const saltoDopo = (el: Element): boolean => /(?:^|;)(?:page-)?break-after:(?:page|always)/.test(stile(el))
const allineamento = (el: Element | null): string | undefined => {
  for (let e = el; e; e = e.parentElement) {
    const m = /text-align:(left|right|center|justify)/.exec(stile(e))
    if (m) return m[1] === 'justify' ? 'both' : m[1]
    if (e.classList?.contains('num')) return 'right'
    if (e.classList?.contains('docbody') || e.tagName === 'BODY') return undefined
  }
  return undefined
}
/** font-size in mm, pt o px → mezzi punti di Word. */
const corpo = (el: Element): number | undefined => {
  const m = /font-size:([\d.]+)(mm|pt|px)/.exec(stile(el))
  if (!m) return undefined
  const v = Number(m[1]), pt = m[2] === 'mm' ? v * 2.835 : m[2] === 'px' ? v * 0.75 : v
  return Math.round(pt * 2)
}
const eInline = (n: Node): boolean => n.nodeType === TESTO || (n.nodeType === ELEMENT && INLINE.has((n as Element).tagName))
const vuoto = (n: Node): boolean => n.nodeType === TESTO && !/\S/.test(n.textContent || '')

/** I run di una sequenza di nodi in linea: grassetti, corsivi, a capo, spazi ridotti come nel browser. */
function runs(nodi: Node[], base: Fmt = {}): string {
  const out: string[] = []
  let spazio = true // inizio di paragrafo: niente spazi davanti
  const visita = (n: Node, f: Fmt): void => {
    if (n.nodeType === TESTO) {
      let t = (n.textContent || '').replace(/\s+/g, ' ')
      if (spazio) t = t.replace(/^ /, '')
      if (!t) return
      spazio = t.endsWith(' ')
      out.push(runTesto(t, f))
      return
    }
    if (n.nodeType !== ELEMENT) return
    const el = n as Element
    if (SALTA.has(el.tagName)) return
    if (el.tagName === 'BR') { out.push(runA(f)); spazio = true; return }
    const g: Fmt = { ...f }
    const s = stile(el)
    if (el.tagName === 'B' || el.tagName === 'STRONG' || /font-weight:(bold|[6-9]00)/.test(s)) g.b = true
    if (el.tagName === 'I' || el.tagName === 'EM' || /font-style:italic/.test(s)) g.i = true
    if (el.tagName === 'U') g.u = true
    if (el.tagName === 'SUP') g.sup = true
    if (el.tagName === 'SUB') g.sub = true
    if (el.classList.contains('bt-todo')) g.todo = true
    if (/text-transform:uppercase/.test(s)) g.caps = true
    const sz = corpo(el); if (sz) g.sz = sz
    for (const c of Array.from(el.childNodes)) visita(c, g)
  }
  for (const n of nodi) visita(n, base)
  // lo spazio in coda all'ultimo run non serve
  if (out.length) out[out.length - 1] = out[out.length - 1].replace(/ <\/w:t><\/w:r>$/, '</w:t></w:r>')
  return out.join('')
}

/* ── I blocchi ─────────────────────────────────────────────────────────── */

interface Stato { out: string[]; primo: boolean }
const metti = (st: Stato, xml: string): void => { if (xml) { st.out.push(xml); st.primo = false } }
const salto = (st: Stato): void => { if (!st.primo && !st.out[st.out.length - 1]?.endsWith(SALTO)) st.out.push(SALTO) }

function paragrafoDa(st: Stato, el: Element | null, nodi: Node[], p: Par, f: Fmt = {}): void {
  const r = runs(nodi, f)
  if (!r) return
  // Word giustifica anche le righe chiuse da un a capo, e le stira: con gli a capo si allinea a sinistra
  metti(st, paragrafo({ jc: allineamento(el) ?? (r.includes('<w:br/>') ? 'left' : undefined), ...p }, r))
}

function titolo(st: Stato, el: Element): void {
  const liv = Number(el.tagName[1])
  const id = liv <= 2 ? 'QuadraTitolo1' : liv === 3 ? 'QuadraTitolo2' : 'QuadraTitolo3'
  const prima = saltoPrima(el) && !st.primo
  const r = runs(Array.from(el.childNodes))
  if (r) metti(st, paragrafo({ stile: id, salto: prima }, r))
}

function elenco(st: Stato, el: Element, livello: number): void {
  const numerato = el.tagName === 'OL'
  let n = Number(el.getAttribute('start') || 1)
  const voci = Array.from(el.children).filter((x) => x.tagName === 'LI')
  for (const li of voci) {
    const testo: Node[] = [], annidati: Element[] = []
    for (const c of Array.from(li.childNodes)) {
      if (c.nodeType === ELEMENT && ((c as Element).tagName === 'UL' || (c as Element).tagName === 'OL')) annidati.push(c as Element)
      else testo.push(c)
    }
    const segno = numerato ? `${n++}.` : livello % 2 ? '–' : '•'
    const r = runs(testo)
    const ultima = li === voci[voci.length - 1] && !annidati.length && livello === 0
    metti(st, paragrafo({ stile: 'QuadraElenco', rientro: 360 + 360 * livello, sporgente: 284, ...(ultima ? { dopo: 120 } : {}) }, runTesto(segno, {}) + '<w:r><w:tab/></w:r>' + r))
    for (const a of annidati) elenco(st, a, livello + 1)
  }
}

function tabella(st: Stato, el: Element, o: { bordi?: boolean } = {}): void {
  const righe = Array.from(el.querySelectorAll('tr')).filter((tr) => tr.closest('table') === el)
  if (!righe.length) return
  const colonne = Math.max(...righe.map((tr) => Array.from(tr.children).reduce((s, c) => s + Number(c.getAttribute('colspan') || 1), 0)), 1)
  const larghezza = 9638 // la riga di un A4 con margini di 2 cm: Word la adatta alla pagina
  const griglia = `<w:tblGrid>${Array.from({ length: colonne }, () => `<w:gridCol w:w="${Math.floor(larghezza / colonne)}"/>`).join('')}</w:tblGrid>`
  const bordi = o.bordi === false ? '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>'
    : `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/>`).join('')}</w:tblBorders>`
  const xmlRighe = righe.map((tr) => {
    const testa = tr.parentElement?.tagName === 'THEAD'
    const celle = Array.from(tr.children).filter((c) => c.tagName === 'TD' || c.tagName === 'TH').map((c) => {
      const th = testa || c.tagName === 'TH'
      const span = Number(c.getAttribute('colspan') || 1)
      const sub: Stato = { out: [], primo: true }
      blocchi(sub, c, { stile: 'QuadraTabella', f: th ? { b: true } : {} })
      const dentro = sub.out.join('') || paragrafo({ stile: 'QuadraTabella' }, '')
      return `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${th ? '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/>' : ''}<w:vAlign w:val="center"/></w:tcPr>${dentro}</w:tc>`
    }).join('')
    return celle ? `<w:tr><w:trPr><w:cantSplit/>${testa ? '<w:tblHeader/>' : ''}</w:trPr>${celle}</w:tr>` : ''
  }).join('')
  if (!xmlRighe) return
  metti(st, `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>${bordi}<w:tblLayout w:type="autofit"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="04A0"/></w:tblPr>${griglia}${xmlRighe}</w:tbl>`)
  metti(st, paragrafo({ stile: 'QuadraTesto', dopo: 0 }, ''))
}

/** Le firme: ruolo, lo spazio per firmare, la riga, il nome. Una per colonna, a destra se è una sola. */
function firme(st: Stato, el: Element): void {
  const tutte = Array.from(el.querySelectorAll('.bt-firma'))
  if (!tutte.length) return
  const cella = (f: Element): string => {
    const ruolo = f.querySelector('.bt-firma__ruolo'), nome = f.querySelector('.bt-firma__nome')
    return '<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>'
      + paragrafo({ stile: 'QuadraFirma' }, ruolo ? runs([ruolo]) : '')
      + paragrafo({ stile: 'QuadraFirma', prima: 480 }, runTesto('______________________________', {}))
      + paragrafo({ stile: 'QuadraFirma', dopo: 120 }, nome ? runs([nome]) : '') + '</w:tc>'
  }
  const una = tutte.length === 1
  const nil = '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>'
  metti(st, paragrafo({ stile: 'QuadraTesto', dopo: 0, keepNext: true }, ''))
  metti(st, `<w:tbl><w:tblPr><w:tblW w:w="${una ? 2200 : 5000}" w:type="pct"/>${una ? '<w:jc w:val="right"/>' : ''}${nil}<w:tblLook w:val="0000"/></w:tblPr><w:tblGrid>${tutte.map(() => `<w:gridCol w:w="${Math.floor((una ? 4200 : 9638) / tutte.length)}"/>`).join('')}</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${tutte.map(cella).join('')}</w:tr></w:tbl>`)
  metti(st, paragrafo({ stile: 'QuadraTesto', dopo: 0 }, ''))
}

/** Il frontespizio di un elaborato: i suoi gruppi centrati e distanziati, le firme in fondo, poi la pagina nuova. */
function frontespizio(st: Stato, el: Element): void {
  const gruppi = Array.from(el.children)
  const spazi = [0, 2400, 2000, 1600]
  gruppi.forEach((g, i) => {
    if (g.classList.contains('bt-firme')) { metti(st, paragrafo({ stile: 'QuadraFrontespizio', prima: 1200 }, '')); firme(st, g); return }
    let primo = true
    const pezzi = g.tagName === 'P' ? [g] : Array.from(g.children).filter((c) => !SALTA.has(c.tagName))
    for (const p of pezzi) {
      const r = runs(Array.from(p.childNodes), corpo(p) ? { sz: corpo(p) } : {})
      if (!r) continue
      const extra = /margin-top:([\d.]+)mm/.exec(stile(p))
      metti(st, paragrafo({ stile: 'QuadraFrontespizio', prima: primo ? spazi[Math.min(i, spazi.length - 1)] : extra ? Math.round(Number(extra[1]) * 56.7) : undefined, keepNext: true }, r))
      primo = false
    }
  })
  salto(st)
}

/* ── Le immagini ─────────────────────────────────────────────────────────
   Quelle incorporate nella pagina (data:image/jpeg o png), con le dimensioni in pixel
   (data-px) e l'ingombro massimo sul foglio in millimetri (data-mm). */
const RE_IMMAGINE = /^data:image\/(jpeg|png);base64,/
const RID = 'rIdQuadraFoto'
const immaginiDi = (doc: Document): Element[] => Array.from(doc.getElementsByTagName('img')).filter((x) => RE_IMMAGINE.test(x.getAttribute('src') || '') && /^\d+x\d+$/.test(x.getAttribute('data-px') || ''))
/** Il paragrafo di un'immagine, che resta con la didascalia sotto. */
function figura(el: Element): string {
  const n = Number(el.getAttribute('data-n'))
  if (!n) return ''
  const [l, a] = el.getAttribute('data-px')!.split('x').map(Number), [ml, ma] = (/^\d+x\d+$/.test(el.getAttribute('data-mm') || '') ? el.getAttribute('data-mm')! : '168x200').split('x').map(Number)
  const k = Math.min(ml / l, ma / a) * 36000 // millimetri per pixel, in EMU
  const cx = Math.round(l * k), cy = Math.round(a * k), nome = xesc(el.getAttribute('alt') || `Foto ${n}`)
  return paragrafo({ stile: 'QuadraTesto', jc: 'center', dopo: 60, keepNext: true }, `<w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${9000 + n}" name="Foto ${n}" descr="${nome}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${9000 + n}" name="Foto ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="${RID}${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`)
}

interface Ctx { stile: string; f?: Fmt }

/** I figli di un contenitore: i blocchi uno per uno, il testo in linea fra un blocco e l'altro in un paragrafo. */
function blocchi(st: Stato, el: Element, ctx: Ctx = { stile: 'QuadraTesto' }): void {
  let linea: Node[] = []
  const chiudi = (): void => {
    if (linea.some((n) => !vuoto(n))) paragrafoDa(st, el, linea, { stile: ctx.stile }, ctx.f)
    linea = []
  }
  for (const n of Array.from(el.childNodes)) {
    if (eInline(n)) { linea.push(n); continue }
    if (n.nodeType !== ELEMENT) continue
    chiudi()
    blocco(st, n as Element, ctx)
  }
  chiudi()
}

function blocco(st: Stato, el: Element, ctx: Ctx): void {
  const t = el.tagName, cl = el.classList
  if (t === 'IMG') { metti(st, figura(el)); return }
  if (SALTA.has(t) || cl.contains('doc-bar') || cl.contains('doc-filigrana') || cl.contains('docfoot') || cl.contains('dochead') || el.getAttribute('aria-hidden') === 'true') return
  if (saltoPrima(el) && !/^H[1-6]$/.test(t)) salto(st)
  if (cl.contains('fr-pagina')) { frontespizio(st, el); return }
  if (cl.contains('bt-firme')) firme(st, el)
  else if (/^H[1-6]$/.test(t)) titolo(st, el)
  else if (t === 'P' || t === 'BLOCKQUOTE' || t === 'PRE' || t === 'DT' || t === 'DD' || t === 'CAPTION' || t === 'FIGCAPTION') {
    const r = Array.from(el.childNodes)
    if (r.some((n) => !eInline(n) && n.nodeType === ELEMENT)) blocchi(st, el, ctx)
    else paragrafoDa(st, el, r, { stile: ctx.stile, ...(t === 'BLOCKQUOTE' || t === 'DD' ? { rientro: 567 } : {}) }, { ...ctx.f, ...(corpo(el) ? { sz: corpo(el) } : {}) })
  } else if (t === 'UL' || t === 'OL') elenco(st, el, 0)
  // la griglia delle foto impagina e basta: niente bordi
  else if (t === 'TABLE') tabella(st, el, { bordi: !cl.contains('foto-griglia') })
  else if (t === 'HR') metti(st, '<w:p><w:pPr><w:pStyle w:val="QuadraTesto"/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="A6A6A6"/></w:pBdr></w:pPr></w:p>')
  else blocchi(st, el, ctx)
  if (saltoDopo(el)) salto(st)
}

/** La testata generica (titolo, sopratitolo, dati del documento) quando la pagina non ha un frontespizio suo. */
function testata(st: Stato, doc: Document): void {
  const h = doc.querySelector('.dochead')
  if (!h) return
  const kicker = h.querySelector('.dochead__kicker'), tit = h.querySelector('.dochead__title'), sub = h.querySelector('.dochead__sub')
  if (kicker) paragrafoDa(st, null, [kicker], { stile: 'QuadraNota', dopo: 40 })
  if (tit) paragrafoDa(st, null, Array.from(tit.childNodes), { stile: 'QuadraTitolo' })
  if (sub) paragrafoDa(st, null, Array.from(sub.childNodes), { stile: 'QuadraNota' })
  const k = Array.from(h.querySelectorAll('.dochead__meta .k')), v = Array.from(h.querySelectorAll('.dochead__meta .v'))
  if (!k.length) return
  const righe = k.map((x, i) => `<w:tr><w:tc><w:tcPr><w:tcW w:w="1400" w:type="pct"/></w:tcPr>${paragrafo({ stile: 'QuadraTabella' }, runs([x], { b: true }))}</w:tc><w:tc><w:tcPr><w:tcW w:w="3600" w:type="pct"/></w:tcPr>${paragrafo({ stile: 'QuadraTabella' }, v[i] ? runs([v[i]]) : '')}</w:tc></w:tr>`).join('')
  metti(st, `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:insideH w:val="single" w:sz="2" w:space="0" w:color="D9D9D9"/></w:tblBorders><w:tblLook w:val="0000"/></w:tblPr><w:tblGrid><w:gridCol w:w="2700"/><w:gridCol w:w="6938"/></w:tblGrid>${righe}</w:tbl>`)
  metti(st, paragrafo({ stile: 'QuadraTesto', dopo: 120 }, ''))
}

/**
 * Il corpo di `word/document.xml` (il contenuto di <w:body>, senza la sezione)
 * per una pagina HTML di Quadra. Gli stili che usa sono in `stiliQuadra()`.
 */
export function htmlACorpoWord(html: string): string {
  return corpoDa(new DOMParser().parseFromString(html, 'text/html'))
}
function corpoDa(doc: Document): string {
  immaginiDi(doc).forEach((x, i) => x.setAttribute('data-n', String(i + 1)))
  const st: Stato = { out: [], primo: true }
  if (doc.querySelector('.doc-filigrana')) metti(st, paragrafo({ stile: 'QuadraNota', jc: 'center' }, runTesto('COPIA DI LAVORO — documento non emesso, non valido come atto', { b: true, color: 'B42318' })))
  const body = doc.querySelector('.docbody')
  // un elaborato ha il suo frontespizio: la testata generica sarebbe un doppione
  if (!body?.querySelector('.fr-pagina')) testata(st, doc)
  blocchi(st, body ?? doc.body)
  // un salto in fondo farebbe una pagina bianca
  while (st.out.length && st.out[st.out.length - 1] === SALTO) st.out.pop()
  return st.out.join('') || paragrafo({ stile: 'QuadraTesto' }, '')
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>`
const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`
const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>`
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'

export const relazioneImmagine = (id: string, file: string): string => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${file}"/>`
/** [Content_Types].xml coi formati delle immagini, se non li ha già. */
export const conTipiImmagine = (xml: string): string => ['jpeg', 'png'].reduce((x, e) => (new RegExp(`Extension="${e}"`, 'i').test(x) ? x : x.replace(/(<Types\b[^>]*>)/, `$1<Default Extension="${e}" ContentType="image/${e}"/>`)), xml)

/** Il pacchetto .docx (percorso → contenuto) di una pagina HTML di Quadra: A4, margini di 2 cm. */
export function pacchettoWord(html: string, o: OpzioniWord = {}): Record<string, string | Uint8Array> {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const immagini = immaginiDi(doc).map((x, i) => {
    const src = x.getAttribute('src')!, ext = RE_IMMAGINE.exec(src)![1]!
    return { id: `${RID}${i + 1}`, file: `media/quadra-foto-${i + 1}.${ext}`, dati: Uint8Array.from(atob(src.slice(src.indexOf(',') + 1)), (c) => c.charCodeAt(0)) }
  })
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONT[o.carattere ?? 'sans']}" w:hAnsi="${FONT[o.carattere ?? 'sans']}"/><w:sz w:val="21"/><w:lang w:val="it-IT"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${stiliQuadra(o)}</w:styles>`
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${W}><w:body>${corpoDa(doc)}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`
  return {
    '[Content_Types].xml': immagini.length ? conTipiImmagine(CONTENT_TYPES) : CONTENT_TYPES,
    '_rels/.rels': RELS,
    'word/_rels/document.xml.rels': DOC_RELS.replace('</Relationships>', `${immagini.map((x) => relazioneImmagine(x.id, x.file)).join('')}</Relationships>`),
    ...Object.fromEntries(immagini.map((x) => [`word/${x.file}`, x.dati])),
    'word/styles.xml': styles,
    'word/settings.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings ${W}><w:defaultTabStop w:val="284"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
    'word/document.xml': document,
  }
}
