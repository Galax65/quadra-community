/*
  L'ANTEPRIMA, SEMPRE PRIMA DELLA STAMPA.
  Una stampa si guarda prima di produrla: vale per gli atti della contabilità
  (HTML in pagina) e per le stampe del computo (PDF). Qui sta la metà PDF, così
  il percorso è lo stesso ovunque — si sceglie la stampa, si vede l'anteprima,
  e TUTTE le uscite stanno in un solo menu, «Esporta»: stampa, PDF e, dove il
  documento le ha, Word, OpenDocument e le altre (`esporta`). Fuori
  dall'anteprima non si ripetono: l'anteprima è l'unico ingresso.

  L'ASPETTO SI DECIDE GUARDANDO (tappa 9 di Docs/06-Interfaccia-unica.md).
  Foglio, margini, carattere, corpo, testata e cartiglio si cambiano qui, dal
  pannello «Aa Aspetto», e il documento si rifà sotto gli occhi: chi apre
  l'anteprima passa `rifai`, cioè come rigenerare quel documento. Le scelte
  sono le preferenze di stampa del programma (stampe/preferenze.ts): valgono
  per ogni stampa, di progetto e di contabilità. «↺ Standard» torna
  all'impianto standard (doc/stile-stampa.ts).
*/
import { nomeFileProgetto } from '../codice-progetto'
import { daCompletare } from '../studio/da-completare'
import { IMPIANTO_STANDARD, eImpiantoStandard, type StileStampa } from '../doc/stile-stampa'
import { descrizioneDi, haDescrizionePropria, leggiPreferenzeStampa, salvaPreferenzeStampa, type DescrizioneStampa, type PreferenzeStampa } from '../stampe/preferenze'
import { conNomeUguale, conSchema, leggiSchemi, schemaInUso, scriviSchemi } from '../stampe/schemi'
import { apriMenuContestuale, type RigaMenu } from './components/menu'
import { openModal } from './components/modal'

/** Un'uscita in più del documento, nel menu «Esporta» dell'anteprima (Word, OpenDocument, Excel…). */
export interface UscitaAnteprima {
  etichetta: string
  /** Spiegazione al passaggio del mouse. */
  titolo?: string
  fai: () => void | Promise<void>
}

export interface AnteprimaPdfOpts {
  /** Titolo mostrato in testa all'anteprima. */
  titolo: string
  /** Nome del file proposto al salvataggio (senza estensione). */
  nomeFile: string
  /** Riga sotto il titolo: pagine, voci, totale… */
  nota?: string
  /** Estensione proposta al salvataggio (pdf se non detto). */
  estensione?: string
  /**
   * Come rifare il documento con le impostazioni di stampa nuove: byte del PDF,
   * oppure il testo HTML. Senza, il pannello «Aspetto» non c'è.
   */
  rifai?: () => Promise<Uint8Array | ArrayBuffer | Blob | string>
  /**
   * Quali scelte di CONTENUTO offre il pannello, oltre al foglio: 'computo'
   * (descrizione, misure, WBS, riepiloghi, prezzi, più copertina e firme),
   * 'elaborato' (copertina e firme). Senza, solo l'aspetto del foglio.
   */
  contenuto?: 'computo' | 'elaborato' | 'atto'
  /**
   * La stampa di progetto (es. 'elenco-prezzi'): con 'elaborato', il pannello
   * offre anche la descrizione delle voci, propria di questa stampa.
   */
  stampa?: string
  /** Le altre uscite, nel menu «Esporta» dopo stampa e PDF. */
  esporta?: UscitaAnteprima[]
  /**
   * Quello che il documento lascia da completare («3 spazi da completare»): si
   * vede in testa, e prima di stampare o esportare si chiede se farlo lo stesso.
   * Per un documento HTML, se non detto, lo si conta dal documento stesso
   * (da-completare.ts); null: niente controllo.
   */
  daCompletare?: string | null
}

/** Word e OpenDocument, da ritoccare: le uscite di ogni documento che nasce in HTML. */
export function usciteEditabili(salva: (formato: 'docx' | 'odt') => void | Promise<void>): UscitaAnteprima[] {
  return [
    { etichetta: 'Word (.docx)', titolo: 'In Word, da ritoccare (sulla carta intestata dello studio, se c\'è)', fai: () => salva('docx') },
    { etichetta: 'OpenDocument (.odt)', titolo: 'In OpenDocument, da ritoccare (LibreOffice, Pages…)', fai: () => salva('odt') },
  ]
}

/**
 * LE VOCI DEL MENU «ESPORTA», sempre nello stesso ordine: stampa, il file del
 * documento com'è in anteprima (PDF, o la pagina HTML se non c'è PDF), poi le
 * uscite proprie del documento.
 */
export function vociEsporta(tipo: 'pdf' | 'html', esporta: UscitaAnteprima[] = []): { az: string; etichetta: string; titolo: string }[] {
  return [
    { az: 'stampa', etichetta: '⎙ Stampa…', titolo: 'Alla stampante (⌘P): nell\'app desktop si apre il visore del sistema, con tutte le opzioni della stampante' },
    tipo === 'pdf'
      ? { az: 'salva', etichetta: 'PDF (.pdf)', titolo: 'Il PDF com\'è in anteprima' }
      : { az: 'salva', etichetta: 'Pagina (.html)', titolo: 'La pagina com\'è in anteprima, da aprire nel browser' },
    ...esporta.map((u, i) => ({ az: `esporta:${i}`, etichetta: u.etichetta, titolo: u.titolo || '' })),
  ]
}

/** Il PDF si dichiara PDF/A nei suoi metadati XMP, che non sono compressi: basta leggerli. */
export function ePdfA(bytes: Uint8Array | ArrayBuffer): boolean {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let s = ''
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192))
  return /<pdfaid:part>2<\/pdfaid:part>/.test(s) && /<pdfaid:conformance>B<\/pdfaid:conformance>/.test(s)
}

/** Il pannello resta aperto da un documento all'altro: chi lo apre sta sistemando il foglio. */
let _aspettoAperto = false

const ID = 'ehb-anteprima'

/* ── L'ingrandimento, come in un visore PDF ────────────────────────────────
   «−», la percentuale (un clic: torna larga quanto lo spazio) e «+» in testata;
   ⌘+ ⌘− ⌘0 (nell'app desktop arrivano dal menu Vista, che con un'anteprima
   aperta ingrandisce il documento e non la finestra); il pizzico del trackpad
   o ⌘/Ctrl con la rotella, attorno al punto dove sta il puntatore. */
const PASSI_ZOOM = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5]
const ZOOM_MIN = 0.25, ZOOM_MAX = 5
const ZOOM_PDF = new WeakMap<HTMLElement, () => void>()
/** Il passo di ingrandimento dopo (verso 1) o prima (verso -1) di quello attuale. */
export function zoomSuccessivo(z: number, verso: 1 | -1): number {
  return verso > 0 ? PASSI_ZOOM.find((p) => p > z + 0.001) ?? ZOOM_MAX : [...PASSI_ZOOM].reverse().find((p) => p < z - 0.001) ?? ZOOM_MIN
}
function zoomFrame(wrap: HTMLElement): void {
  const f = wrap.querySelector('iframe.ehb-anteprima__v') as HTMLIFrameElement | null
  const z = Number(wrap.dataset.zoom) || 1
  try { const d = f?.contentDocument?.documentElement; if (d) d.style.setProperty('zoom', z === 1 ? '' : String(z)) } catch { /* documento d'altra origine */ }
}
function impostaZoom(wrap: HTMLElement, z0: number, punto?: { x: number; y: number }): void {
  const z = Math.round(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z0)) * 100) / 100
  const et = wrap.querySelector('[data-az="zoom-adatta"]')
  if (et) et.textContent = `${Math.round(z * 100)}%`
  const col = wrap.querySelector('.ehb-anteprima__pagine') as HTMLElement | null
  if (!col) { wrap.dataset.zoom = String(z); zoomFrame(wrap); return }
  // il punto sotto il puntatore (o al centro) resta dov'è
  const r = col.getBoundingClientRect()
  const px = punto ? punto.x - r.left : col.clientWidth / 2, py = punto ? punto.y - r.top : col.clientHeight / 2
  const fx = (col.scrollLeft + px) / Math.max(1, col.scrollWidth), fy = (col.scrollTop + py) / Math.max(1, col.scrollHeight)
  wrap.dataset.zoom = String(z)
  ZOOM_PDF.get(wrap)?.()
  col.scrollLeft = fx * col.scrollWidth - px
  col.scrollTop = fy * col.scrollHeight - py
}
/** Un comando di ingrandimento sull'anteprima aperta: false se non ce n'è una. */
function zoomAnteprima(verso: 'piu' | 'meno' | 'adatta'): boolean {
  const wrap = document.getElementById(ID)
  if (!wrap) return false
  const z = Number(wrap.dataset.zoom) || 1
  impostaZoom(wrap, verso === 'adatta' ? 1 : zoomSuccessivo(z, verso === 'piu' ? 1 : -1))
  return true
}
// il menu Vista dell'app desktop chiede qui, in ogni riquadro, prima di ingrandire la finestra
;(globalThis as unknown as { __quadraZoomAnteprima?: typeof zoomAnteprima }).__quadraZoomAnteprima = zoomAnteprima
/** ⌘+ ⌘− ⌘0 (anche ⌘=, sulle tastiere dove il + sta sopra l'=): il comando, o null. */
function tastoZoom(ev: KeyboardEvent): 'piu' | 'meno' | 'adatta' | null {
  if (!(ev.metaKey || ev.ctrlKey) || ev.altKey) return null
  return ev.key === '+' || ev.key === '=' ? 'piu' : ev.key === '-' ? 'meno' : ev.key === '0' ? 'adatta' : null
}
/** Il pizzico del trackpad (o ⌘/Ctrl con la rotella): ingrandisce attorno al puntatore. */
function rotellaZoom(wrap: HTMLElement, ev: WheelEvent, dx = 0, dy = 0): void {
  if (!ev.ctrlKey && !ev.metaKey) return
  ev.preventDefault()
  const z = Number(wrap.dataset.zoom) || 1
  impostaZoom(wrap, z * Math.exp(-ev.deltaY * 0.01), { x: ev.clientX + dx, y: ev.clientY + dy })
}

/** Chiude l'anteprima aperta, se c'è. */
export function chiudiAnteprimaPdf(): void {
  const el = document.getElementById(ID)
  if (!el) return
  const url = el.dataset.url
  if (url) setTimeout(() => URL.revokeObjectURL(url), 1000)
  el.remove()
}

/** Mostra un documento HTML a tutta pagina, con gli stessi comandi del PDF.
 *  Serve perché una finestra separata non sempre si apre (popup bloccati, o il
 *  guscio desktop che la rifiuta) e l'anteprima restava muta. */
/**
 * Un documento in anteprima non mostra la sua barra «Chiudi / Stampa»: dentro
 * l'anteprima non chiude niente (non è una finestra a sé), e la stampa è già
 * nel menu «Esporta», in alto.
 */
export const senzaBarra = (html: string): string => html.includes('class="doc-bar"')
  ? html.replace('</head>', '<style>.doc-bar{display:none!important}</style></head>')
  : html

/* La carta intestata dello studio (shared/studio/carta-studio.ts): con la
   carta, un atto in HTML si mostra già come PDF sulla carta, lo stesso che si
   stampa e si salva. Senza (o nel browser) resta l'HTML. */
let _suCarta: ((html: string, titolo: string) => Promise<Uint8Array | null>) | null = null
export function impostaCartaAnteprima(f: typeof _suCarta): void { _suCarta = f }
async function inPdfSuCarta(html: string, titolo: string): Promise<Uint8Array | null> {
  if (!_suCarta) return null
  try { return await _suCarta(html, titolo) } catch { return null }
}

export function anteprimaHTML(html: string, o0: AnteprimaPdfOpts): void {
  const o: AnteprimaPdfOpts = o0.daCompletare === undefined ? { ...o0, daCompletare: daCompletare(html) } : o0
  if (_suCarta) {
    void inPdfSuCarta(html, o.titolo).then((pdf) => (pdf ? anteprimaPdf(pdf, o) : anteprimaSoloHTML(html, o)))
    return
  }
  anteprimaSoloHTML(html, o)
}
function anteprimaSoloHTML(html: string, o: AnteprimaPdfOpts): void {
  chiudiAnteprimaPdf()
  const blob = new Blob([senzaBarra(html)], { type: 'text/html' })
  const url = URL.createObjectURL(blob)
  montaAnteprima(url, o, (frame, wrap) => { wrap.dataset.tipo = 'html'; frame.src = url }, false)
}

/** Mostra il PDF a tutta pagina, con il menu «Esporta» (stampa, PDF e le altre uscite). */
export function anteprimaPdf(bytes: Uint8Array | ArrayBuffer | Blob, o: AnteprimaPdfOpts): void {
  chiudiAnteprimaPdf()
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes as BlobPart], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const pdfa = !(bytes instanceof Blob) && ePdfA(bytes as Uint8Array)
  montaAnteprima(url, o, (frame, wrap) => { wrap.dataset.tipo = 'pdf'; void mostraPdf(wrap, frame, blob) }, pdfa)
}

/* ── Le pagine del PDF, disegnate da noi ───────────────────────────────────
   Il visore PDF del browser è un plugin, e nell'app desktop su Mac lasciava il
   riquadro BIANCO (con o senza `plugins: true`, prima e dopo Electron 45): il
   documento c'era, l'anteprima no. Le pagine si disegnano quindi con pdf.js
   (vendor/pdf.min.js) in una colonna di <canvas>, uguale in ogni guscio: app
   desktop, browser, iPad. Solo se pdf.js non si carica si torna al visore. */

interface PdfJsPagina { getViewport(o: { scale: number }): { width: number; height: number }; render(o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }): { promise: Promise<void> } }
interface PdfJsDoc { numPages: number; getPage(n: number): Promise<PdfJsPagina>; destroy(): Promise<void> }
interface PdfJs { getDocument(o: { data: Uint8Array; isEvalSupported: false }): { promise: Promise<PdfJsDoc> } }

async function mostraPdf(wrap: HTMLElement, frame: HTMLIFrameElement, blob: Blob): Promise<void> {
  const vecchia = wrap.querySelector('.ehb-anteprima__pagine')
  try {
    const { loadPdfJs } = await import('../vendor')
    await loadPdfJs()
    const lib = (globalThis as unknown as { pdfjsLib?: PdfJs }).pdfjsLib
    if (!lib) throw new Error('pdf.js assente')
    const doc = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise
    if (!wrap.isConnected) { void doc.destroy(); return }
    // la nota in testata dice le pagine del documento com'è ORA (cambia col foglio e col contenuto)
    const nota = wrap.querySelector('.ehb-anteprima__t small')
    if (nota) nota.textContent = (nota.textContent || '').replace(/^\d+ pagin[ae]/, `${doc.numPages} pagin${doc.numPages === 1 ? 'a' : 'e'}`)
    const col = document.createElement('div')
    col.className = 'ehb-anteprima__v ehb-anteprima__pagine'
    col.tabIndex = 0
    const largo = Math.max(320, (frame.isConnected ? frame : (vecchia as HTMLElement | null) ?? wrap).clientWidth - 48)
    const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1))
    // l'ingrandimento: 1 = la pagina larga quanto lo spazio (sempre leggibile all'apertura)
    const zoom = (): number => Number(wrap.dataset.zoom) || 1
    col.classList.toggle('is-zoom', zoom() > 1)
    const pagine: { canvas: HTMLCanvasElement; n: number; scala: number; largo: number; fatta: boolean; z: number }[] = []
    for (let n = 1; n <= doc.numPages; n++) {
      const pg = await doc.getPage(n)
      const v1 = pg.getViewport({ scale: 1 })
      const scala = Math.min(largo / v1.width, 2)
      const canvas = document.createElement('canvas')
      canvas.className = 'ehb-anteprima__pagina'
      // larghezza piena, ma mai oltre lo spazio: col pannello «Opzioni» aperto la pagina si stringe, non si taglia
      canvas.style.width = `${Math.round(v1.width * scala * zoom())}px`
      canvas.style.aspectRatio = `${v1.width} / ${v1.height}`
      canvas.setAttribute('aria-label', `Pagina ${n} di ${doc.numPages}`)
      col.appendChild(canvas)
      pagine.push({ canvas, n, scala, largo: v1.width * scala, fatta: false, z: 0 })
    }
    const disegna = async (p: typeof pagine[number]): Promise<void> => {
      if (p.fatta) return
      p.fatta = true
      const z = zoom()
      p.z = z
      const pg = await doc.getPage(p.n)
      // oltre il 300% la risoluzione non cresce più: la memoria di un canvas ha un limite
      const vp = pg.getViewport({ scale: p.scala * Math.min(z, 3) * dpr })
      p.canvas.width = Math.round(vp.width); p.canvas.height = Math.round(vp.height)
      const ctx = p.canvas.getContext('2d')
      if (ctx) await pg.render({ canvasContext: ctx, viewport: vp }).promise
    }
    // un nuovo ingrandimento: le misure subito (la pagina si allarga sfocata), il disegno nitido appena ci si ferma
    let attesa = 0
    ZOOM_PDF.set(wrap, () => {
      const z = zoom()
      col.classList.toggle('is-zoom', z > 1)
      for (const p of pagine) p.canvas.style.width = `${Math.round(p.largo * z)}px`
      clearTimeout(attesa)
      attesa = window.setTimeout(() => {
        const r = col.getBoundingClientRect()
        for (const p of pagine) {
          if (p.z === zoom()) continue
          p.fatta = false
          const b = p.canvas.getBoundingClientRect()
          if (b.bottom > r.top - 600 && b.top < r.bottom + 600) void disegna(p)
        }
      }, 140)
    })
    // si disegnano le pagine che si vedono (e le vicine): un computo di 200 pagine non blocca nulla
    const io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((voci) => { for (const e of voci) if (e.isIntersecting) { const p = pagine.find((x) => x.canvas === e.target); if (p) void disegna(p) } }, { root: col, rootMargin: '600px 0px' })
      : null
    if (io) pagine.forEach((p) => io.observe(p.canvas)); else for (const p of pagine) await disegna(p)
    // al posto del riquadro (o delle pagine di prima, se si è cambiato l'aspetto)
    const scroll = vecchia ? (vecchia as HTMLElement).scrollTop : 0
    if (vecchia) vecchia.replaceWith(col); else frame.replaceWith(col)
    col.scrollTop = scroll
    if (pagine[0]) void disegna(pagine[0])
  } catch {
    // pdf.js non disponibile: si prova col visore del browser
    if (vecchia) vecchia.replaceWith(frame)
    frame.src = wrap.dataset.url || ''
  }
}

/** L'API del guscio desktop, se c'è (lo strumento vive in un riquadro dell'hub). */
function nativo(): { openPdf?: (dati: Uint8Array, nome: string) => Promise<{ path?: string; error?: string }> } | null {
  const w = window as unknown as { ehubNative?: unknown; top?: { ehubNative?: unknown } | null }
  try { return (w.ehubNative || w.top?.ehubNative || null) as ReturnType<typeof nativo> } catch { return (w.ehubNative || null) as ReturnType<typeof nativo> }
}

/** Stampa un PDF: nell'app desktop lo apre nel visore del sistema (Anteprima su Mac),
 *  con tutte le opzioni della stampante; nel browser lo stampa da un riquadro nascosto. */
async function stampaPdf(url: string, nome: string, salva: () => void): Promise<void> {
  const n = nativo()
  if (n?.openPdf) {
    const dati = new Uint8Array(await (await fetch(url)).arrayBuffer())
    const r = await n.openPdf(dati, nome)
    if (!r?.error) return
  }
  try {
    const f = document.createElement('iframe')
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0'
    f.src = url
    f.onload = () => {
      try { f.contentWindow?.focus(); f.contentWindow?.print() } catch { salva() }
      setTimeout(() => f.remove(), 60000)
    }
    document.body.appendChild(f)
  } catch { salva() }
}

/** Il guscio dell'anteprima: testata con i comandi, documento sotto. */
function montaAnteprima(url: string, o: AnteprimaPdfOpts, riempi: (frame: HTMLIFrameElement, wrap: HTMLElement) => void, pdfa: boolean): void {
  const wrap = document.createElement('div')
  wrap.id = ID
  wrap.dataset.url = url
  wrap.dataset.titolo = o.titolo
  wrap.className = 'ehb-anteprima'
  wrap.innerHTML = `
    <div class="ehb-anteprima__hd">
      <div class="ehb-anteprima__t"><b></b><small></small></div>
      ${o.daCompletare ? '<span class="ehb-pastiglia is-bozza ehb-anteprima__todo" title="Sul foglio sono evidenziati: si completano nei dati del lavoro o con «Modifica». Si può esportare lo stesso, dopo averlo confermato."></span>' : ''}
      ${pdfa ? '<span class="ehb-pastiglia ehb-anteprima__pdfa" title="Il PDF è PDF/A-2b: caratteri incorporati, profilo colore e metadati dentro il file. È il formato da conservazione.">PDF/A-2b</span>' : ''}
      <span class="ehb-anteprima__sp"></span>
      <div class="ehb-anteprima__zoom" role="group" aria-label="Ingrandimento">
        <button class="ehb-icon-btn" data-az="zoom-meno" title="Riduci (⌘−)" aria-label="Riduci">−</button>
        <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" data-az="zoom-adatta" title="Larga quanto la finestra (⌘0)" aria-label="Larga quanto la finestra">100%</button>
        <button class="ehb-icon-btn" data-az="zoom-piu" title="Ingrandisci (⌘+)" aria-label="Ingrandisci">+</button>
      </div>
      ${o.rifai ? `<button class="ehb-btn ehb-btn--sm ehb-btn--ghost${_aspettoAperto ? ' is-on' : ''}" data-az="aspetto" title="Foglio, margini, carattere e corpo: si cambiano qui e il documento si rifà" aria-expanded="${_aspettoAperto}">${o.contenuto ? 'Aa Opzioni' : 'Aa Aspetto'}</button>` : ''}
      <button class="ehb-btn ehb-btn--sm ehb-btn--accent-soft" data-az="esporta" aria-haspopup="menu" title="Stampa, PDF${o.esporta?.length ? `, ${o.esporta.map((u) => u.etichetta.replace(/\s*\(.*\)$/, '')).join(', ')}` : ''}">⇩ Esporta ▾</button>
      <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" data-az="chiudi">Esc ✕</button>
    </div>
    <div class="ehb-anteprima__corpo">
      <iframe class="ehb-anteprima__v" title="Anteprima di stampa"></iframe>
      ${o.rifai ? `<aside class="ehb-anteprima__aspetto"${_aspettoAperto ? '' : ' hidden'}>${pannelloAspettoHTML(leggiPreferenzeStampa().stile)}${o.contenuto ? `<div class="ehb-aspetto__contenuto">${pannelloContenutoHTML(leggiPreferenzeStampa(), o.contenuto, o.stampa)}</div>` : ''}</aside>` : ''}
    </div>`
  const t = wrap.querySelector('.ehb-anteprima__t') as HTMLElement
  ;(t.querySelector('b') as HTMLElement).textContent = o.titolo
  ;(t.querySelector('small') as HTMLElement).textContent = o.nota || ''
  const todo = wrap.querySelector('.ehb-anteprima__todo') as HTMLElement | null
  if (todo) todo.textContent = `⚠ ${o.daCompletare}`
  /** Prima di stampare o esportare un documento incompleto si chiede, una volta per anteprima. */
  let confermato = !o.daCompletare
  const seCompleto = async (fai: () => void): Promise<void> => {
    if (!confermato) {
      const ok = await openModal({
        title: 'Il documento non è completo',
        message: `Ha ${o.daCompletare}: sul foglio restano come spazi evidenziati. Si completano nei dati del lavoro o con «Modifica». Esportarlo lo stesso?`,
        actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Esporta lo stesso', variant: 'accent', value: true }],
      })
      if (ok !== true || !wrap.isConnected) return
      confermato = true
    }
    fai()
  }
  const frame = wrap.querySelector('iframe') as HTMLIFrameElement
  const salva = (): void => {
    const a = document.createElement('a')
    a.href = wrap.dataset.url || url; a.download = nomeFileProgetto(`${o.nomeFile}.${wrap.dataset.tipo === 'pdf' ? 'pdf' : o.estensione || 'pdf'}`)
    document.body.appendChild(a); a.click(); a.remove()
  }
  if (o.rifai) {
    const rifai = o.rifai
    wrap.addEventListener('change', (ev) => {
      const el = ev.target as HTMLInputElement | HTMLSelectElement
      const pref = el.getAttribute('data-pref')
      if (pref) { cambiaPreferenza(pref, el.value, o.stampa); void rigenera(wrap, frame, rifai, o.contenuto, o.stampa); return }
      if (el.hasAttribute('data-schema')) {
        const x = leggiSchemi().find((y) => y.id === el.value)
        if (x) { salvaPreferenzeStampa(x.preferenze); void rigenera(wrap, frame, rifai, o.contenuto, o.stampa) }
        return
      }
      const campo = el.getAttribute('data-stile')
      if (!campo) return
      cambiaStile(campo, el.value)
      void rigenera(wrap, frame, rifai, o.contenuto, o.stampa)
    })
  }
  const stampa = (): void => {
    const corrente = wrap.dataset.url || url
    // il PDF si stampa dal visore; l'HTML (atti in pagina) dal suo riquadro
    if (wrap.dataset.tipo === 'pdf') { void stampaPdf(corrente, nomeFileProgetto(`${o.nomeFile}.pdf`), salva); return }
    try {
      if (frame.isConnected && frame.contentWindow) { frame.contentWindow.focus(); frame.contentWindow.print() }
      else salva()
    } catch { salva() }
  }
  const esegui = (az: string): void => { void seCompleto(() => eseguiOra(az)) }
  const eseguiOra = (az: string): void => {
    if (az === 'salva') salva()
    else if (az === 'stampa') stampa()
    else if (az.startsWith('esporta:')) {
      const u = o.esporta?.[Number(az.slice(8))]
      if (u) void Promise.resolve().then(u.fai).catch(() => { /* chi esporta avvisa da sé */ })
    }
  }
  wrap.addEventListener('click', (ev) => {
    const bottone = (ev.target as HTMLElement).closest('[data-az]') as HTMLElement | null
    const az = bottone?.getAttribute('data-az')
    if (az === 'esporta' && bottone) {
      // il menu sotto il pulsante, allineato al suo bordo destro
      const r = bottone.getBoundingClientRect()
      const voci = vociEsporta(wrap.dataset.tipo === 'pdf' ? 'pdf' : 'html', o.esporta)
      const righe: RigaMenu[] = voci.flatMap((v, i) => [...(i === 2 ? ['sep' as const] : []), { etichetta: v.etichetta, titolo: v.titolo, azione: () => esegui(v.az) }])
      apriMenuContestuale(r.right, r.bottom + 4, righe, { titolo: 'Esporta' })
      const m = document.getElementById('ehb-menu')
      if (m) m.style.left = `${Math.max(4, r.right - m.getBoundingClientRect().width)}px`
      return
    }
    if (az === 'zoom-piu' || az === 'zoom-meno' || az === 'zoom-adatta') { zoomAnteprima(az === 'zoom-piu' ? 'piu' : az === 'zoom-meno' ? 'meno' : 'adatta'); return }
    if (az === 'aspetto') {
      _aspettoAperto = !_aspettoAperto
      const pan = wrap.querySelector('.ehb-anteprima__aspetto') as HTMLElement | null
      if (pan) pan.hidden = !_aspettoAperto
      const b = wrap.querySelector('[data-az="aspetto"]')
      b?.classList.toggle('is-on', _aspettoAperto); b?.setAttribute('aria-expanded', String(_aspettoAperto))
      return
    }
    if (az === 'salva-schema' && o.rifai) { const rifai = o.rifai; void salvaSchema().then((ok) => (ok ? rigenera(wrap, frame, rifai, o.contenuto, o.stampa) : undefined)); return }
    if (az === 'standard' && o.rifai) {
      const p = leggiPreferenzeStampa()
      salvaPreferenzeStampa({ ...p, stile: { ...IMPIANTO_STANDARD, margini: { ...IMPIANTO_STANDARD.margini } } })
      void rigenera(wrap, frame, o.rifai, o.contenuto, o.stampa)
      return
    }
    if (az === 'chiudi') chiudiAnteprimaPdf()
  })
  document.addEventListener('keydown', function tasti(ev: KeyboardEvent) {
    if (!wrap.isConnected) { document.removeEventListener('keydown', tasti); return }
    // ⌘P / Ctrl+P: la stampa del documento in anteprima, non della pagina che c'è sotto
    if ((ev.metaKey || ev.ctrlKey) && !ev.altKey && ev.key.toLowerCase() === 'p') { ev.preventDefault(); void seCompleto(stampa); return }
    const zk = tastoZoom(ev)
    if (zk) { ev.preventDefault(); zoomAnteprima(zk); return }
    // con la domanda «non è completo» aperta, Esc chiude la domanda, non l'anteprima
    if (document.querySelector('.ehb-modal-backdrop')) return
    // Esc chiude il menu «Esporta», se è aperto (lui lo segna), e solo dopo l'anteprima
    if (ev.key !== 'Escape' || ev.defaultPrevented) return
    document.removeEventListener('keydown', tasti)
    ev.preventDefault()
    chiudiAnteprimaPdf()
  })
  // Esc anche col fuoco dentro il documento in anteprima (l'HTML degli atti)
  frame.addEventListener('load', () => {
    try {
      frame.contentDocument?.addEventListener('keydown', (ev) => {
        const zk = tastoZoom(ev)
        if (ev.key === 'Escape') { ev.preventDefault(); chiudiAnteprimaPdf() }
        else if ((ev.metaKey || ev.ctrlKey) && !ev.altKey && ev.key.toLowerCase() === 'p') { ev.preventDefault(); void seCompleto(stampa) }
        else if (zk) { ev.preventDefault(); zoomAnteprima(zk) }
      })
      // l'ingrandimento scelto vale anche per il documento rifatto, e il pizzico funziona anche sopra il documento
      zoomFrame(wrap)
      frame.contentDocument?.addEventListener('wheel', (ev) => { const r = frame.getBoundingClientRect(); rotellaZoom(wrap, ev, r.left, r.top) }, { passive: false })
    } catch { /* documento d'altra origine: Esc resta all'esterno */ }
  })
  wrap.addEventListener('wheel', (ev) => rotellaZoom(wrap, ev), { passive: false })
  document.body.appendChild(wrap)
  riempi(frame, wrap)
  // il fuoco nell'anteprima: Esc arriva qui e non alla sidebar dell'hub
  wrap.tabIndex = -1
  try { window.focus(); wrap.focus({ preventScroll: true }) } catch { /* niente */ }
}

/* ── Il pannello «Aspetto» ─────────────────────────────────────────────── */

const escA = (s: unknown): string => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))

/** Il pannello: le stesse voci delle impostazioni di stampa, una per riga. */
export function pannelloAspettoHTML(st: StileStampa): string {
  const d = IMPIANTO_STANDARD
  const m = { ...d.margini, ...(st.margini || {}) }
  const sel = (campo: string, val: string, voci: [string, string][]): string =>
    `<select data-stile="${campo}">${voci.map(([v, et]) => `<option value="${v}"${v === val ? ' selected' : ''}>${escA(et)}</option>`).join('')}</select>`
  const num = (campo: string, val: number, min: number, max: number, passo = 1): string =>
    `<input type="number" data-stile="${campo}" value="${val}" min="${min}" max="${max}" step="${passo}">`
  const std = eImpiantoStandard(st)
  return `${pannelloSchemiHTML()}
    <div class="ehb-aspetto__h">Aspetto della stampa${std ? '<span class="ehb-pastiglia">standard</span>' : ''}</div>
    <p class="ehb-aspetto__nota">Vale per tutte le stampe, di progetto e di contabilità. Non cambia gli importi né il contenuto degli atti.</p>
    <label class="ehb-aspetto__f"><span>Foglio</span>${sel('formato', st.formato || d.formato, [['A4', 'A4'], ['A3', 'A3'], ['Letter', 'Letter'], ['Legal', 'Legal']])}</label>
    <label class="ehb-aspetto__f"><span>Orientamento</span>${sel('orientamento', st.orientamento || d.orientamento, [['verticale', 'verticale'], ['orizzontale', 'orizzontale']])}</label>
    <div class="ehb-aspetto__m">
      <label class="ehb-aspetto__f"><span>Sopra</span>${num('margine.sopra', m.sopra, 5, 60)}</label>
      <label class="ehb-aspetto__f"><span>Sotto</span>${num('margine.sotto', m.sotto, 5, 60)}</label>
      <label class="ehb-aspetto__f"><span>Sinistra</span>${num('margine.sinistra', m.sinistra, 5, 60)}</label>
      <label class="ehb-aspetto__f"><span>Destra</span>${num('margine.destra', m.destra, 5, 60)}</label>
    </div>
    <p class="ehb-aspetto__nota">Margini in millimetri. A sinistra si rilega: lo standard ne lascia 20.</p>
    <label class="ehb-aspetto__f"><span>Carattere</span>${sel('carattere', st.carattere || d.carattere, [['sans', 'lineare (Arimo)'], ['serif', 'graziato'], ['mono', 'monospazio']])}</label>
    <label class="ehb-aspetto__f"><span>Corpo (pt)</span>${num('corpo', st.corpo ?? d.corpo, 6, 16, 0.5)}</label>
    <label class="ehb-aspetto__f"><span>Testata</span>${sel('intestazione', st.intestazione === false ? 'no' : 'si', [['si', 'sì'], ['no', 'no (carta intestata)']])}</label>
    <label class="ehb-aspetto__f"><span>Piè di pagina</span>${sel('piede', st.piede === false ? 'no' : 'si', [['si', 'sì'], ['no', 'no']])}</label>
    <p class="ehb-aspetto__nota">Nei PDF il carattere è sempre il lineare incorporato: è quello che rende il file PDF/A e uguale su ogni computer. Graziato e monospazio valgono per gli atti in pagina.</p>
    <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" data-az="standard"${std ? ' disabled' : ''} title="A4 verticale, margini 15 mm e 20 a sinistra, lineare 10 pt, testata e piè">↺ Impianto standard</button>`
}

/** Gli schemi dello studio (stampe/schemi.ts): tutte le scelte del pannello, con un nome. */
function pannelloSchemiHTML(): string {
  const ss = leggiSchemi(), uso = schemaInUso(ss, leggiPreferenzeStampa())
  return `<div class="ehb-aspetto__h">Schema</div>
    ${ss.length ? `<label class="ehb-aspetto__f"><span>Dello studio</span><select data-schema><option value="">${uso ? '—' : 'nessuno'}</option>${ss.map((x) => `<option value="${escA(x.id)}"${x === uso ? ' selected' : ''}>${escA(x.nome)}</option>`).join('')}</select></label>` : ''}
    <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" data-az="salva-schema" title="Foglio, testata e contenuto con un nome, per esempio quello del committente: si ritrovano qui, su tutti i computer dello studio">Salva come schema…</button>`
}
async function salvaSchema(): Promise<boolean> {
  const p = leggiPreferenzeStampa(), body = document.createElement('div')
  body.innerHTML = `<p>Le scelte di questo pannello, con un nome: per esempio quello del committente.</p><input class="ehb-input" aria-label="Nome dello schema" maxlength="60" value="${escA(schemaInUso(leggiSchemi(), p)?.nome ?? '')}">`
  const nome = (): string => (body.querySelector('input') as HTMLInputElement).value.trim()
  const ok = await openModal({ title: 'Salva lo schema di stampa', body, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Salva', variant: 'accent', value: true }] })
  if (ok !== true || !nome()) return false
  const c = conNomeUguale(leggiSchemi(), nome())
  if (c && (await openModal({ title: 'C\'è già', message: `Lo schema «${c.nome}» c'è già: lo sostituisco con le scelte di adesso?`, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Sostituisci', variant: 'accent', value: true }] })) !== true) return false
  return scriviSchemi(conSchema(leggiSchemi(), nome(), p, `s${Date.now().toString(36)}`))
}

/**
 * IL CONTENUTO, come nelle opzioni di stampa dei programmi di computo: quanto
 * della voce si stampa, le misure o solo le quantità, i riepiloghi, i prezzi;
 * per ogni elaborato copertina e firme in calce. Non cambia gli importi.
 */
export function pannelloContenutoHTML(p: PreferenzeStampa, quale: 'computo' | 'elaborato' | 'atto', stampa?: string): string {
  const d = descrizioneDi(p, quale === 'elaborato' ? stampa : undefined)
  const sel = (campo: string, val: string, voci: [string, string][]): string =>
    `<select data-pref="${campo}">${voci.map(([v, et]) => `<option value="${v}"${v === val ? ' selected' : ''}>${escA(et)}</option>`).join('')}</select>`
  const sn = (campo: string, v: boolean, si = 'sì', no = 'no'): string => sel(campo, v ? 'si' : 'no', [['si', si], ['no', no]])
  const num = (campo: string, val: number): string => `<input type="number" data-pref="${campo}" value="${val}" min="0" max="20" step="1">`
  const descr = `
    <label class="ehb-aspetto__f"><span>Descrizione</span>${sel('descrizione', d.descrizione, [['estesa', 'estesa (intera)'], ['compatta', 'inizio e fine'], ['ridotta', 'solo la breve']])}</label>
    ${d.descrizione === 'compatta' ? `<div class="ehb-aspetto__m">
      <label class="ehb-aspetto__f"><span>Righe all'inizio</span>${num('righeMax', d.righeMax)}</label>
      <label class="ehb-aspetto__f"><span>alla fine</span>${num('righeFinali', d.righeFinali)}</label>
    </div>` : ''}`
  // elenco prezzi, stima, incidenze, liste: la descrizione loro, e copertina e firme
  const voci = quale === 'elaborato' && haDescrizionePropria(stampa) ? `${descr}
    <label class="ehb-aspetto__f"><span>Titolo breve in grassetto</span>${sn('conRidotta', d.conRidotta)}</label>
    <p class="ehb-aspetto__nota">Vale solo per questa stampa: il computo ha la sua.</p>` : ''
  if (quale === 'atto') return `
    <div class="ehb-aspetto__h">Contenuto</div>
    <p class="ehb-aspetto__nota">Quanto testo delle voci entra negli atti. Importi, quantità e firme non cambiano.</p>
    ${descr}
    <label class="ehb-aspetto__f"><span>Date dei rilevamenti</span>${sn('date', p.date)}</label>`
  const computo = quale === 'computo' ? `
    <label class="ehb-aspetto__f"><span>Raggruppa per</span>${sel('raggruppa', p.raggruppa, [['categorie', 'categorie'], ['wbs', 'WBS'], ['manuale', 'nessuno (ordine manuale)']])}</label>
    ${descr}
    <label class="ehb-aspetto__f"><span>Titolo breve in grassetto</span>${sn('conRidotta', p.conRidotta)}</label>
    <label class="ehb-aspetto__f"><span>Misure</span>${sn('misure', p.misure, 'righe di misura', 'solo quantità')}</label>
    <label class="ehb-aspetto__f"><span>Riga WBS</span>${sn('rigaWbs', p.rigaWbs)}</label>
    <label class="ehb-aspetto__f"><span>Riepiloghi</span>${sel('riepilogo', p.riepilogo, [['entrambi', 'categorie e WBS'], ['categorie', 'categorie'], ['wbs', 'WBS'], ['nessuno', 'nessuno']])}</label>
    <label class="ehb-aspetto__f"><span>Prezzi</span>${sn('senzaPrezzi', !p.senzaPrezzi, 'estimativo', 'solo quantità')}</label>` : ''
  return `
    <div class="ehb-aspetto__h">Contenuto</div>
    <p class="ehb-aspetto__nota">Che cosa entra nella stampa. Gli importi non cambiano.</p>
    ${computo}${voci}
    <label class="ehb-aspetto__f"><span>Copertina</span>${sn('copertina', p.copertina)}</label>
    <label class="ehb-aspetto__f"><span>Luogo, data e firme</span>${sn('firme', p.firme)}</label>
    ${p.firme ? `<label class="ehb-aspetto__f"><span>Luogo della firma</span><input data-pref="luogo" value="${escA(p.luogo)}" placeholder="il comune dei lavori"></label>` : ''}`
}

/** Una scelta di contenuto cambiata: si scrive nelle preferenze di stampa. */
export function cambiaPreferenza(campo: string, v: string, stampa?: string): PreferenzeStampa {
  const p = leggiPreferenzeStampa()
  let n: PreferenzeStampa = p
  // la descrizione di una stampa che ne ha una propria si scrive solo per lei
  if (haDescrizionePropria(stampa) && ['descrizione', 'righeMax', 'righeFinali', 'conRidotta'].includes(campo)) {
    const d = descrizioneDi(p, stampa)
    const nd: DescrizioneStampa = campo === 'descrizione' ? (['estesa', 'compatta', 'ridotta'].includes(v) ? { ...d, descrizione: v as DescrizioneStampa['descrizione'] } : d)
      : campo === 'conRidotta' ? { ...d, conRidotta: v === 'si' }
      : { ...d, [campo]: Math.max(campo === 'righeMax' ? 1 : 0, Math.min(20, Math.round(Number(v) || 0))) }
    n = { ...p, perStampa: { ...(p.perStampa || {}), [stampa!]: nd } }
    salvaPreferenzeStampa(n)
    return n
  }
  if (campo === 'righeMax' || campo === 'righeFinali') n = { ...p, [campo]: Math.max(campo === 'righeMax' ? 1 : 0, Math.min(20, Math.round(Number(v) || 0))) }
  else if (campo === 'senzaPrezzi') n = { ...p, senzaPrezzi: v === 'no' }
  else if (campo === 'conRidotta' || campo === 'misure' || campo === 'rigaWbs' || campo === 'firme' || campo === 'copertina' || campo === 'date') n = { ...p, [campo]: v === 'si' }
  else if (campo === 'luogo') n = { ...p, luogo: String(v).trim().slice(0, 60) }
  else if (campo === 'descrizione' && ['estesa', 'compatta', 'ridotta'].includes(v)) n = { ...p, descrizione: v as PreferenzeStampa['descrizione'] }
  else if (campo === 'raggruppa' && ['categorie', 'wbs', 'manuale'].includes(v)) n = { ...p, raggruppa: v as PreferenzeStampa['raggruppa'] }
  else if (campo === 'riepilogo' && ['entrambi', 'categorie', 'wbs', 'nessuno'].includes(v)) n = { ...p, riepilogo: v as PreferenzeStampa['riepilogo'] }
  salvaPreferenzeStampa(n)
  return n
}

/** Una voce del pannello cambiata: si scrive nelle preferenze di stampa. */
export function cambiaStile(campo: string, v: string): StileStampa {
  const p = leggiPreferenzeStampa()
  let st: StileStampa = { ...p.stile }
  if (campo.startsWith('margine.')) {
    const lato = campo.slice(8) as 'sopra' | 'sotto' | 'sinistra' | 'destra'
    st = { ...st, margini: { ...(st.margini || {}), [lato]: Math.max(5, Math.min(60, Number(v) || 0)) } }
  } else if (campo === 'corpo') st = { ...st, corpo: Math.max(6, Math.min(16, Number(v) || 10)) }
  else if (campo === 'intestazione' || campo === 'piede') st = { ...st, [campo]: v === 'si' }
  else st = { ...st, [campo]: v } as StileStampa
  salvaPreferenzeStampa({ ...p, stile: st })
  return st
}

/** Rifà il documento con le impostazioni nuove e lo rimette nell'anteprima. */
async function rigenera(wrap: HTMLElement, frame: HTMLIFrameElement, rifai: NonNullable<AnteprimaPdfOpts['rifai']>, contenuto?: AnteprimaPdfOpts['contenuto'], stampa?: string): Promise<void> {
  wrap.classList.add('is-rifa')
  try {
    let r = await rifai()
    if (typeof r === 'string') r = (await inPdfSuCarta(r, wrap.dataset.titolo || '')) ?? r
    const blob = typeof r === 'string' ? new Blob([senzaBarra(r)], { type: 'text/html' })
      : r instanceof Blob ? r : new Blob([r as BlobPart], { type: 'application/pdf' })
    const vecchio = wrap.dataset.url
    const url = URL.createObjectURL(blob)
    wrap.dataset.url = url
    wrap.dataset.tipo = typeof r === 'string' ? 'html' : 'pdf'
    // il pannello si aggiorna subito: non aspetta che le pagine siano disegnate
    const pan = wrap.querySelector('.ehb-anteprima__aspetto')
    if (pan) pan.innerHTML = pannelloAspettoHTML(leggiPreferenzeStampa().stile) + (contenuto ? `<div class="ehb-aspetto__contenuto">${pannelloContenutoHTML(leggiPreferenzeStampa(), contenuto, stampa)}</div>` : '')
    if (vecchio) setTimeout(() => URL.revokeObjectURL(vecchio), 1000)
    if (typeof r === 'string') frame.src = url
    else await mostraPdf(wrap, frame, blob)
  } finally { wrap.classList.remove('is-rifa') }
}
