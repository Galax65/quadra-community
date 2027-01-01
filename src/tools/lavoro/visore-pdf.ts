/**
 * IL VISORE DELLE TAVOLE (pagina «Misure da PDF»): la pagina del PDF disegnata
 * da pdf.js su una tela grande quanto la vista, e sopra un livello SVG con le
 * misure. Si sposta e si ingrandisce senza ridisegnare la pagina HTML: la tela
 * si trasforma subito (CSS) e pdf.js rifà l'immagine appena ci si ferma, su una
 * seconda tela, così non lampeggia.
 *
 * Il visore è UNO per la sessione: la pagina si ridisegna con innerHTML, e a
 * ogni ridisegno il visore si rimette nel suo posto (#lv-tav-posto), come la
 * vista 3D del modello BIM.
 *
 * Il disegno: clic per i punti; un secondo clic sull'ultimo punto, doppio
 * clic, Invio o tasto destro per finire; un'area si chiude anche cliccando sul
 * primo punto. Maiusc: orizzontale o verticale. I punti si agganciano ai
 * vertici delle misure vicine e, in un PDF vettoriale, agli estremi delle linee del
 * disegno (shared/tavole/aggancio.ts); un segno dice a che cosa. Alt: senza aggancio. Esc annulla, ⌫ toglie
 * l'ultimo punto. Con «Scegli» il clic sceglie una misura, si trascinano i
 * suoi vertici, Canc la toglie. Rotella o due dita spostano, pizzico o
 * Ctrl/⌘ + rotella ingrandiscono; spazio + trascina, o il tasto centrale, spostano.
 *
 * I conti (lunghezze, aree, scala) sono nel modulo puro shared/tavole/tavole.ts.
 */
import { centro, distanza, misuraSotto, ortogonale, testoValore, lunghezzaPt, areaPt, type MisuraPdf, type PuntoPdf, type Tavola, type TipoMisuraPdf, fmtNum, scalaDi } from '../../shared/tavole/tavole'
import { estremiDellaPagina, estremoVicino, indicePunti, type Codici, type IndicePunti, type Istruzioni, type Matrice } from '../../shared/tavole/aggancio'

export type Strumento = 'scegli' | TipoMisuraPdf | 'taratura'

/* ── pdf.js (vendor/pdf.min.js), quanto basta ───────────────────────────── */

interface Viewport { width: number; height: number; transform: Matrice }
interface Compito { promise: Promise<void>; cancel(): void }
interface PdfPagina {
  getViewport(o: { scale: number; offsetX?: number; offsetY?: number }): Viewport
  getOperatorList(): Promise<Istruzioni>
  render(o: { canvasContext: CanvasRenderingContext2D; viewport: Viewport; background?: string }): Compito
}
export interface PdfDoc { numPages: number; getOptionalContentConfig?(): Promise<{ isVisible(gruppo: unknown): boolean }>; getPage(n: number): Promise<PdfPagina>; destroy(): Promise<void> }

/** Quello che serve al visore dalla pagina, a ogni ridisegno. */
export interface DatiVisorePdf {
  tavola: Tavola
  pagina: number
  strumento: Strumento
  sel: Set<string>
  /** Le misure che hanno almeno una voce (si colorano come computate). */
  conVoce: Set<string>
}

/** Che cosa il visore chiede ai comandi. */
export interface Ascolto {
  nuova(tipo: TipoMisuraPdf, punti: PuntoPdf[]): void
  ritocca(id: string, punti: PuntoPdf[]): void
  scegli(id: string | null, aggiungi: boolean): void
  togli(ids: string[]): void
  taratura(pt: number): void
  /** Il disegno è finito o annullato: si torna a «Scegli» (solo per la taratura). */
  fine(): void
}

interface Vista { z: number; ox: number; oy: number }

let radice: HTMLDivElement | null = null
let tela: HTMLCanvasElement
let buf: HTMLCanvasElement
let svg: SVGSVGElement
let info: HTMLDivElement
let dati: DatiVisorePdf | null = null
let doc: PdfDoc | null = null
let pg: { chiave: string; pagina: PdfPagina; w: number; h: number; linee?: IndicePunti | null } | null = null
/** A che cosa si aggancia il punto sotto il mouse: si vede il segno. */
let agganciato: 'misura' | 'disegno' | null = null
let caricando = ''
const viste = new Map<string, Vista>()
let v: Vista = { z: 1, ox: 0, oy: 0 }
let fatta: Vista | null = null
let compito: Compito | null = null
let tempo: ReturnType<typeof setTimeout> | undefined
let inCorso: PuntoPdf[] = []
let cursore: PuntoPdf | null = null
let strumentoPrima: Strumento = 'scegli'
let spazio = false
let presa: { tipo: 'sposta'; x: number; y: number; ox: number; oy: number; mosso: boolean; id: string | null; agg: boolean }
  | { tipo: 'vertice'; id: string; i: number; punti: PuntoPdf[] } | null = null
let ascolto: Ascolto = { nuova: () => undefined, ritocca: () => undefined, scegli: () => undefined, togli: () => undefined, taratura: () => undefined, fine: () => undefined }

export function ascolta(a: Ascolto): void { ascolto = a }

const chiavePg = (d: DatiVisorePdf): string => `${d.tavola.id}|${d.pagina}`
const NS = 'http://www.w3.org/2000/svg'

function crea(): HTMLDivElement {
  const r = document.createElement('div')
  r.className = 'lv-tav-vista'
  r.tabIndex = 0
  r.setAttribute('aria-label', 'Tavola: clic per misurare')
  tela = document.createElement('canvas'); tela.className = 'lv-tav-tela'
  buf = document.createElement('canvas')
  svg = document.createElementNS(NS, 'svg') as SVGSVGElement; svg.classList.add('lv-tav-svg')
  info = document.createElement('div'); info.className = 'lv-tav-info'
  r.append(tela, svg, info)
  r.addEventListener('pointerdown', giu)
  r.addEventListener('pointermove', muovi)
  r.addEventListener('pointerup', su)
  r.addEventListener('pointercancel', () => { presa = null })
  r.addEventListener('pointerleave', () => { cursore = null; agganciato = null; disegnaSvg() })
  r.addEventListener('wheel', rotella, { passive: false })
  r.addEventListener('keydown', tasto)
  r.addEventListener('keyup', (e) => { if (e.code === 'Space') { spazio = false; r.classList.remove('is-sposta') } })
  r.addEventListener('contextmenu', (e) => { if (inCorso.length) { e.preventDefault(); finisci() } })
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (radice?.isConnected) { vincola(); trasforma(); disegnaSvg(); pianifica(0) } }).observe(r)
  return r
}

/** Il documento della tavola mostrata (null = non caricato). */
export function impostaDoc(d: PdfDoc | null): void {
  if (doc === d) return
  doc = d; pg = null; fatta = null
}

/**
 * Dopo ogni ridisegno della pagina: il visore torna nel suo posto, con i dati
 * nuovi. Cambiando pagina o tavola si carica la pagina e si ritrova la vista.
 */
export function monta(posto: HTMLElement, d: DatiVisorePdf): void {
  if (!radice) radice = crea()
  const aveva = document.activeElement === radice
  if (radice.parentElement !== posto) posto.appendChild(radice)
  if (aveva) radice.focus({ preventScroll: true })
  const prima = dati
  dati = d
  if (!prima || prima.strumento !== d.strumento || chiavePg(prima) !== chiavePg(d)) { inCorso = []; if (d.strumento !== 'taratura') strumentoPrima = d.strumento }
  radice.dataset.strumento = d.strumento
  if (!pg || pg.chiave !== chiavePg(d)) void caricaPagina(d)
  else { trasforma(); disegnaSvg() }
}

async function caricaPagina(d: DatiVisorePdf): Promise<void> {
  const k = chiavePg(d)
  if (!doc || caricando === k) return
  caricando = k
  try {
    const p = await doc.getPage(Math.min(Math.max(1, d.pagina), doc.numPages))
    if (!dati || chiavePg(dati) !== k) return
    const vp = p.getViewport({ scale: 1 })
    if (pg) viste.set(pg.chiave, { ...v })
    pg = { chiave: k, pagina: p, w: vp.width, h: vp.height }
    fatta = null
    const vecchia = viste.get(k)
    if (vecchia) v = { ...vecchia }; else adatta(false)
    tela.width = 0; tela.height = 0
    trasforma(); disegnaSvg(); pianifica(0)
    if (daCentrare) centraSu(daCentrare)
    void leggiLinee(pg)
  } catch { /* documento chiuso nel frattempo */ } finally { if (caricando === k) caricando = '' }
}

/**
 * Gli estremi delle linee della pagina, per l'aggancio: si leggono dopo averla mostrata,
 * e finché non ci sono (o se è una scansione) ci si aggancia solo alle misure.
 */
async function leggiLinee(p: NonNullable<typeof pg>): Promise<void> {
  const OPS = (globalThis as unknown as { pdfjsLib?: { OPS?: Codici } }).pdfjsLib?.OPS
  const d = doc
  if (!OPS || !d) return
  try {
    const [ist, livelli] = await Promise.all([p.pagina.getOperatorList(), d.getOptionalContentConfig?.().catch(() => null)])
    if (pg !== p) return // intanto si è cambiata pagina
    const acceso = (g: unknown): boolean => { try { return livelli?.isVisible(g) ?? true } catch { return true } }
    p.linee = indicePunti(estremiDellaPagina(ist, OPS, p.pagina.getViewport({ scale: 1 }).transform, p, acceso), p)
  } catch { /* documento chiuso, o pagina che pdf.js non legge: si misura senza aggancio al disegno */ }
}

/* ── La vista: ingrandimento e posizione ─────────────────────────────── */

const dim = (): { W: number; H: number } => ({ W: radice?.clientWidth || 1, H: radice?.clientHeight || 1 })
const aSchermo = (p: PuntoPdf): [number, number] => [p[0] * v.z - v.ox, p[1] * v.z - v.oy]
const daSchermo = (x: number, y: number): PuntoPdf => [(x + v.ox) / v.z, (y + v.oy) / v.z]

/** Tutta la pagina nella vista. */
export function adatta(ridisegna = true): void {
  if (!pg) return
  const { W, H } = dim()
  const z = Math.min(W / pg.w, H / pg.h) * 0.96
  v = { z, ox: (pg.w * z - W) / 2, oy: (pg.h * z - H) / 2 }
  if (ridisegna) { trasforma(); disegnaSvg(); pianifica(0) }
}

/** Ingrandisce (f > 1) o rimpicciolisce attorno a un punto dello schermo (il centro, se non detto). */
export function ingrandisci(f: number, x?: number, y?: number): void {
  if (!pg) return
  const { W, H } = dim()
  const cx = x ?? W / 2, cy = y ?? H / 2
  const p = daSchermo(cx, cy)
  const min = Math.min(W / pg.w, H / pg.h) * 0.2
  const z = Math.max(min, Math.min(40, v.z * f))
  v = { z, ox: p[0] * z - cx, oy: p[1] * z - cy }
  vincola(); trasforma(); disegnaSvg(); pianifica()
}

/** La pagina non scappa dalla vista: ne resta sempre un pezzo. */
function vincola(): void {
  if (!pg) return
  const { W, H } = dim()
  const pw = pg.w * v.z, ph = pg.h * v.z, m = 60
  v.ox = Math.min(pw - m, Math.max(m - W, v.ox))
  v.oy = Math.min(ph - m, Math.max(m - H, v.oy))
}

/** La tela mostra l'ultima immagine fatta, spostata e scalata alla vista di adesso. */
function trasforma(): void {
  if (!fatta) { tela.style.transform = ''; return }
  const k = v.z / fatta.z
  tela.style.transform = `translate(${fatta.ox * k - v.ox}px, ${fatta.oy * k - v.oy}px) scale(${k})`
}

function pianifica(ms = 140): void {
  clearTimeout(tempo)
  tempo = setTimeout(() => void ridisegnaTela(), ms)
}

async function ridisegnaTela(): Promise<void> {
  if (!pg || !radice?.isConnected) return
  compito?.cancel()
  const { W, H } = dim()
  const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1))
  const fai: Vista = { ...v }
  buf.width = Math.max(1, Math.round(W * dpr)); buf.height = Math.max(1, Math.round(H * dpr))
  const ctx = buf.getContext('2d'); if (!ctx) return
  ctx.clearRect(0, 0, buf.width, buf.height)
  // il foglio bianco, dove c'è la pagina; fuori, il fondo della vista
  ctx.fillStyle = '#fff'
  ctx.fillRect(-fai.ox * dpr, -fai.oy * dpr, pg.w * fai.z * dpr, pg.h * fai.z * dpr)
  const vp = pg.pagina.getViewport({ scale: fai.z * dpr, offsetX: -fai.ox * dpr, offsetY: -fai.oy * dpr })
  const c = pg.pagina.render({ canvasContext: ctx, viewport: vp, background: 'rgba(0,0,0,0)' })
  compito = c
  try { await c.promise } catch { return } // annullato: ne è partito un altro
  if (compito !== c) return
  compito = null
  tela.width = buf.width; tela.height = buf.height
  tela.style.width = `${W}px`; tela.style.height = `${H}px`
  tela.getContext('2d')?.drawImage(buf, 0, 0)
  fatta = fai
  trasforma()
}

/* ── Il livello delle misure ─────────────────────────────────────────── */

const misurePagina = (): MisuraPdf[] => (dati ? dati.tavola.misure.filter((m) => m.pagina === dati!.pagina) : [])

function percorso(p: PuntoPdf[], chiuso: boolean): string {
  return p.map((q, i) => { const [x, y] = aSchermo(q); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}` }).join(' ') + (chiuso ? ' Z' : '')
}
const escSvg = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))

function etichetta(p: PuntoPdf, testo: string, cls = ''): string {
  const [x, y] = aSchermo(p)
  return `<text class="lv-tav-et ${cls}" x="${x.toFixed(1)}" y="${y.toFixed(1)}">${escSvg(testo)}</text>`
}

/** Il punto dove scrivere il nome di una lunghezza: a metà del suo tratto più lungo. */
function mezzoLunghezza(p: PuntoPdf[]): PuntoPdf {
  let best = 0, im = 1
  for (let i = 1; i < p.length; i++) { const d = distanza(p[i - 1]!, p[i]!); if (d > best) { best = d; im = i } }
  const a = p[im - 1] ?? p[0]!, b = p[im] ?? p[0]!
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
}

function disegnaSvg(): void {
  if (!radice || !dati) return
  const { W, H } = dim()
  svg.setAttribute('width', String(W)); svg.setAttribute('height', String(H))
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
  if (!pg) { svg.innerHTML = ''; info.textContent = ''; return }
  const t = dati.tavola
  let out = ''
  for (const m of misurePagina()) {
    const cls = `lv-tav-m lv-tav-m--${m.tipo}${dati.sel.has(m.id) ? ' is-sel' : ''}${dati.conVoce.has(m.id) ? ' is-voce' : ''}${m.detrai ? ' is-detrai' : ''}`
    const punti = presa?.tipo === 'vertice' && presa.id === m.id ? presa.punti : m.punti
    if (m.tipo === 'conteggio') {
      out += `<g class="${cls}">${punti.map((q, i) => { const [x, y] = aSchermo(q); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/><text class="lv-tav-n" x="${x.toFixed(1)}" y="${(y + 3.5).toFixed(1)}">${i + 1}</text>` }).join('')}</g>`
      out += etichetta([punti[0]![0], punti[0]![1]], `${m.nome} · ${punti.length}`, 'lv-tav-et--sotto')
    } else {
      out += `<path class="${cls}" d="${percorso(punti, m.tipo === 'area')}"/>`
      out += etichetta(m.tipo === 'area' ? centro(punti) : mezzoLunghezza(punti), `${m.nome} ${testoValore(t, { ...m, punti })}`)
    }
    if (dati.sel.has(m.id) && dati.strumento === 'scegli' && m.tipo !== 'conteggio') {
      out += punti.map((q) => { const [x, y] = aSchermo(q); return `<rect class="lv-tav-vertice" x="${(x - 4).toFixed(1)}" y="${(y - 4).toFixed(1)}" width="8" height="8"/>` }).join('')
    }
  }
  // la misura in corso, col tratto che segue il mouse
  let testo = ''
  if (dati.strumento !== 'scegli' && (inCorso.length || cursore)) {
    const p = [...inCorso, ...(cursore ? [cursore] : [])]
    const tipo = dati.strumento
    if (tipo === 'conteggio') {
      out += `<g class="lv-tav-m lv-tav-m--conteggio is-corso">${inCorso.map((q, i) => { const [x, y] = aSchermo(q); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/><text class="lv-tav-n" x="${x.toFixed(1)}" y="${(y + 3.5).toFixed(1)}">${i + 1}</text>` }).join('')}</g>`
      testo = inCorso.length ? `${inCorso.length} — clic per contare, Invio per finire` : 'Clic su ogni pezzo da contare'
    } else if (p.length) {
      out += `<path class="lv-tav-m lv-tav-m--${tipo === 'taratura' ? 'lunghezza' : tipo} is-corso" d="${percorso(p, tipo === 'area' && p.length > 2)}"/>`
      out += inCorso.map((q) => { const [x, y] = aSchermo(q); return `<circle class="lv-tav-punto" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"/>` }).join('')
      const s = scalaDi(t, dati.pagina)
      if (tipo === 'taratura') testo = inCorso.length ? 'Clic sull\'altro capo della quota nota' : 'Taratura: clic su un capo di una quota nota'
      else if (tipo === 'lunghezza') testo = s ? `${fmtNum(lunghezzaPt(p) * s.mPerPt)} m` : `${p.length} punti (la pagina non ha la scala)`
      else testo = s ? `${fmtNum(areaPt(p) * s.mPerPt * s.mPerPt)} m²` : `${p.length} punti (la pagina non ha la scala)`
      if (tipo !== 'taratura' && inCorso.length) testo += ' — doppio clic o Invio per finire, Esc annulla'
    }
  }
  if (cursore && agganciato && dati.strumento !== 'scegli') {
    const [x, y] = aSchermo(cursore)
    out += agganciato === 'disegno'
      ? `<rect class="lv-tav-aggancio" x="${(x - 6).toFixed(1)}" y="${(y - 6).toFixed(1)}" width="12" height="12"/>`
      : `<circle class="lv-tav-aggancio" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/>`
    if (testo) testo += agganciato === 'disegno' ? ' · sull\'estremo di una linea' : ' · sul vertice di una misura'
  }
  svg.innerHTML = out
  info.textContent = testo
  info.hidden = !testo
}

let _rq = 0
const ridisegnaSvgPresto = (): void => { if (_rq) return; _rq = requestAnimationFrame(() => { _rq = 0; disegnaSvg() }) }

/* ── Mouse e tastiera ───────────────────────────────────────────────── */

function locale(e: { clientX: number; clientY: number }): [number, number] {
  const r = radice!.getBoundingClientRect()
  return [e.clientX - r.left, e.clientY - r.top]
}

/** Il punto del mouse, ortogonale con Maiusc, agganciato ai vertici vicini e agli estremi delle linee del disegno (Alt: libero). */
function puntoDa(e: PointerEvent | MouseEvent): PuntoPdf {
  const [x, y] = locale(e)
  let p = daSchermo(x, y)
  const mouse = p
  const ultimo = inCorso.at(-1)
  agganciato = null
  if (e.shiftKey && ultimo) p = ortogonale(ultimo, p)
  if (!e.altKey) {
    const tol = 7 / v.z
    let meglio = tol
    const vicini: PuntoPdf[] = [...misurePagina().flatMap((m) => m.punti), ...(inCorso.length > 2 ? [inCorso[0]!] : [])]
    for (const q of vicini) { const d = distanza(q, p); if (d < meglio) { meglio = d; p = [q[0], q[1]]; agganciato = 'misura' } }
    // contando i pezzi il segno resta dove si clicca. Con Maiusc il tratto resta dritto: si ferma all'altezza dell'estremo
    const linea = agganciato || dati?.strumento === 'conteggio' ? null : estremoVicino(pg?.linee ?? null, mouse, tol)
    if (linea) { p = e.shiftKey && ultimo ? ortogonale(ultimo, linea) : linea; agganciato = 'disegno' }
  }
  return p
}

function verticeSotto(x: number, y: number): { id: string; i: number } | null {
  if (!dati) return null
  for (const m of misurePagina()) {
    if (!dati.sel.has(m.id) || m.tipo === 'conteggio') continue
    for (let i = 0; i < m.punti.length; i++) { const [sx, sy] = aSchermo(m.punti[i]!); if (Math.abs(sx - x) <= 6 && Math.abs(sy - y) <= 6) return { id: m.id, i } }
  }
  return null
}

function giu(e: PointerEvent): void {
  if (!radice || !dati || !pg) return
  radice.focus({ preventScroll: true })
  const [x, y] = locale(e)
  const sposta = e.button === 1 || (e.button === 0 && spazio)
  if (sposta || (e.button === 0 && dati.strumento === 'scegli')) {
    if (!sposta) {
      const vt = verticeSotto(x, y)
      if (vt) {
        const m = dati.tavola.misure.find((q) => q.id === vt.id)!
        presa = { tipo: 'vertice', id: vt.id, i: vt.i, punti: m.punti.map((q) => [q[0], q[1]] as PuntoPdf) }
        radice.setPointerCapture(e.pointerId)
        return
      }
    }
    const sotto = sposta ? null : misuraSotto(misurePagina(), daSchermo(x, y), 6 / v.z)
    presa = { tipo: 'sposta', x, y, ox: v.ox, oy: v.oy, mosso: false, id: sotto?.id ?? null, agg: e.shiftKey || e.metaKey || e.ctrlKey }
    radice.setPointerCapture(e.pointerId)
    e.preventDefault()
    return
  }
  if (e.button !== 0) return
  e.preventDefault()
  const p = puntoDa(e)
  const tipo = dati.strumento
  const ultimo = inCorso.at(-1)
  // un clic sull'ultimo punto (o il doppio clic) finisce; per l'area anche il clic sul primo
  if (ultimo && distanza(ultimo, p) * v.z < 4) { finisci(); return }
  if (tipo === 'area' && inCorso.length > 2 && distanza(inCorso[0]!, p) * v.z < 7) { finisci(); return }
  inCorso.push(p)
  if (tipo === 'taratura' && inCorso.length === 2) { finisci(); return }
  disegnaSvg()
}

function muovi(e: PointerEvent): void {
  if (!radice || !dati || !pg) return
  const [x, y] = locale(e)
  if (presa?.tipo === 'sposta') {
    if (Math.abs(x - presa.x) + Math.abs(y - presa.y) > 3) presa.mosso = true
    if (!presa.mosso) return
    radice.classList.add('is-sposta')
    v.ox = presa.ox - (x - presa.x); v.oy = presa.oy - (y - presa.y)
    vincola(); trasforma(); ridisegnaSvgPresto(); pianifica()
    return
  }
  if (presa?.tipo === 'vertice') {
    let p = daSchermo(x, y)
    const pp = presa.punti
    const vicino = pp[presa.i - 1] ?? pp[presa.i + 1]
    if (e.shiftKey && vicino) p = ortogonale(vicino, p)
    pp[presa.i] = p
    ridisegnaSvgPresto()
    return
  }
  if (dati.strumento !== 'scegli') { cursore = puntoDa(e); ridisegnaSvgPresto() }
}

function su(e: PointerEvent): void {
  if (!radice) return
  const p = presa; presa = null
  radice.classList.toggle('is-sposta', spazio)
  if (radice.hasPointerCapture(e.pointerId)) radice.releasePointerCapture(e.pointerId)
  if (p?.tipo === 'vertice') { ascolto.ritocca(p.id, p.punti); return }
  if (p?.tipo === 'sposta' && !p.mosso && dati?.strumento === 'scegli' && e.button === 0 && !spazio) ascolto.scegli(p.id, p.agg)
}

function rotella(e: WheelEvent): void {
  if (!pg) return
  e.preventDefault()
  const [x, y] = locale(e)
  // pizzico sul trackpad (arriva con ctrlKey) o Ctrl/⌘ + rotella: ingrandisce; altrimenti sposta
  if (e.ctrlKey || e.metaKey) { ingrandisci(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0025) * (e.ctrlKey && !e.metaKey ? 4 : 1)), x, y); return }
  const k = e.deltaMode === 1 ? 16 : 1
  v.ox += (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * k
  v.oy += (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * k
  vincola(); trasforma(); ridisegnaSvgPresto(); pianifica()
}

function tasto(e: KeyboardEvent): void {
  if (!dati) return
  if (e.code === 'Space') { if (!spazio) { spazio = true; radice?.classList.add('is-sposta') } e.preventDefault(); return }
  if (e.key === 'Escape') { e.preventDefault(); if (inCorso.length) { inCorso = []; disegnaSvg(); if (dati.strumento === 'taratura') ascolto.fine() } else if (dati.strumento !== 'scegli') ascolto.fine(); else ascolto.scegli(null, false); return }
  if (e.key === 'Enter') { e.preventDefault(); finisci(); return }
  if (e.key === 'Backspace' && inCorso.length) { e.preventDefault(); inCorso.pop(); disegnaSvg(); return }
  if ((e.key === 'Backspace' || e.key === 'Delete') && dati.strumento === 'scegli' && dati.sel.size) {
    e.preventDefault()
    const qui = new Set(misurePagina().map((m) => m.id))
    const ids = [...dati.sel].filter((id) => qui.has(id))
    if (ids.length) ascolto.togli(ids)
    return
  }
  if (e.key === '+' || e.key === '=') { e.preventDefault(); ingrandisci(1.25) }
  else if (e.key === '-') { e.preventDefault(); ingrandisci(0.8) }
  else if (e.key === '0') { e.preventDefault(); adatta() }
}

function finisci(): void {
  if (!dati) return
  const tipo = dati.strumento
  const p = inCorso
  inCorso = []
  if (tipo === 'taratura') {
    if (p.length === 2 && distanza(p[0]!, p[1]!) > 0) ascolto.taratura(distanza(p[0]!, p[1]!))
    else ascolto.fine()
    disegnaSvg()
    return
  }
  if (tipo === 'scegli') return
  const minimo = tipo === 'area' ? 3 : tipo === 'lunghezza' ? 2 : 1
  if (p.length >= minimo) ascolto.nuova(tipo, p)
  disegnaSvg()
}

/** Lo strumento da cui si è partiti prima della taratura. */
export const strumentoDiPrima = (): Strumento => strumentoPrima

/**
 * Mostra una misura: la vista si centra su di lei. Se la sua pagina non è
 * ancora caricata, si centra appena lo è.
 */
let daCentrare: string | null = null
export function centraSu(id: string): void {
  const m = dati?.tavola.misure.find((x) => x.id === id)
  if (!m || !pg || !radice || pg.chiave !== `${dati!.tavola.id}|${m.pagina}`) { daCentrare = id; return }
  daCentrare = null
  const { W, H } = dim()
  const [cx, cy] = centro(m.punti)
  v.ox = cx * v.z - W / 2; v.oy = cy * v.z - H / 2
  vincola(); trasforma(); disegnaSvg(); pianifica(0)
}

/** La pagina è caricata e disegnata (per i comandi che ne hanno bisogno). */
export function caricata(): boolean { return !!pg }
