/**
 * INTESTAZIONE E PIÈ DI UN WORD, IN HTML: la carta intestata dello studio
 * stampata su ogni pagina dei PDF di Quadra (carta-intestata.ts).
 *
 * Una carta vera non è fatta di paragrafi in fila: ha caselle di testo e
 * immagini messe in un punto preciso (il logo sopra due righe, la fascia
 * colorata col nome dietro), colonne fatte con le tabulazioni (a sinistra, a
 * destra, al centro), sottolineature che corrono fino alla tabulazione, il
 * carattere e i colori degli stili. Qui si rifà tutto questo in HTML con
 * posizioni assolute, in millimetri, a partire dal margine sinistro del
 * testo. Il risultato va in printToPDF (headerTemplate/footerTemplate).
 *
 * Il file si legge con un piccolo lettore XML (le caselle di testo hanno
 * paragrafi dentro altri paragrafi: le espressioni regolari li spezzano).
 *
 * PURO: niente DOM, niente file.
 */

/* ── Il lettore XML ────────────────────────────────────────────────────── */

export interface Nodo { n: string; a: Record<string, string>; c: (Nodo | string)[] }

/** L'albero di un XML di Word. Il testo resta com'è nel file (già con &amp; e simili, buono per l'HTML). */
export function albero(xml: string): Nodo {
  const radice: Nodo = { n: '#', a: {}, c: [] }
  const pila: Nodo[] = [radice]
  const re = /<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(xml))) {
    const cima = pila[pila.length - 1]
    if (m[6] != null) { cima.c.push(m[6]); continue }
    if (m[1] != null) { cima.c.push(m[1].replace(/&/g, '&amp;').replace(/</g, '&lt;')); continue }
    if (!m[3]) continue
    if (m[2] === '/') { if (pila.length > 1) pila.pop(); continue }
    const a: Record<string, string> = {}
    for (const at of (m[4] || '').matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) a[at[1]] = at[2] ?? at[3] ?? ''
    const nodo: Nodo = { n: m[3], a, c: [] }
    cima.c.push(nodo)
    if (m[5] !== '/') pila.push(nodo)
  }
  return radice
}
const nodi = (n: Nodo | undefined): Nodo[] => (n ? n.c.filter((x): x is Nodo => typeof x !== 'string') : [])
const figlio = (n: Nodo | undefined, nome: string): Nodo | undefined => nodi(n).find((x) => x.n === nome)
/** Il primo discendente con quel nome (in profondità, nell'ordine del file). */
function cerca(n: Nodo | undefined, nome: string): Nodo | undefined {
  for (const x of nodi(n)) { if (x.n === nome) return x; const y = cerca(x, nome); if (y) return y }
  return undefined
}
const testo = (n: Nodo): string => n.c.map((x) => (typeof x === 'string' ? x : testo(x))).join('')
const num = (v: string | undefined, d = 0): number => { const x = Number(v); return Number.isFinite(x) ? x : d }
const vero = (n: Nodo | undefined): boolean => !!n && !['0', 'false', 'off', 'none'].includes((n.a['w:val'] ?? 'true').toLowerCase())

const TW_MM = 1 / 56.6929
const EMU_MM = 1 / 36000
const PT_MM = 0.3528

/* ── Gli stili ─────────────────────────────────────────────────────────── */

interface Car { font?: string; pt?: number; b?: boolean; i?: boolean; u?: boolean; colore?: string; maiuscolo?: boolean; fondo?: string }
interface Tab { tipo: 'left' | 'right' | 'center' | 'decimal'; pos: number }
interface Par { jc?: string; sx?: number; primaRiga?: number; prima?: number; dopo?: number; riga?: number; tabs?: Tab[]; tolti?: number[]; fondo?: string }
interface Stile { base?: string; car: Car; par: Par }
export interface StiliWord { car: Car; par: Par; perId: Map<string, Stile>; tabDefault: number; temi: { minor?: string; major?: string }; paragrafoDefault?: string }

function carDa(rPr: Nodo | undefined, temi: StiliWord['temi']): Car {
  const c: Car = {}
  if (!rPr) return c
  const f = figlio(rPr, 'w:rFonts')
  if (f) {
    const tema = f.a['w:asciiTheme'] || f.a['w:hAnsiTheme']
    c.font = f.a['w:ascii'] || f.a['w:hAnsi'] || (tema ? (/major/i.test(tema) ? temi.major : temi.minor) : undefined)
  }
  const sz = figlio(rPr, 'w:sz'); if (sz) c.pt = num(sz.a['w:val'], 20) / 2
  const b = figlio(rPr, 'w:b'); if (b) c.b = vero(b)
  const i = figlio(rPr, 'w:i'); if (i) c.i = vero(i)
  const u = figlio(rPr, 'w:u'); if (u) c.u = vero(u)
  const col = figlio(rPr, 'w:color')?.a['w:val']; if (col && /^[0-9A-Fa-f]{6}$/.test(col)) c.colore = col
  const caps = figlio(rPr, 'w:caps'); if (caps) c.maiuscolo = vero(caps)
  const shd = figlio(rPr, 'w:shd')?.a['w:fill']; if (shd && /^[0-9A-Fa-f]{6}$/.test(shd)) c.fondo = shd
  const hl = figlio(rPr, 'w:highlight')?.a['w:val']; if (hl && hl !== 'none') c.fondo = c.fondo ?? ({ yellow: 'FFFF00', green: '00FF00', cyan: '00FFFF', lightGray: 'D3D3D3', darkGray: 'A9A9A9' } as Record<string, string>)[hl]
  return c
}
function parDa(pPr: Nodo | undefined): Par {
  const p: Par = {}
  if (!pPr) return p
  const jc = figlio(pPr, 'w:jc')?.a['w:val']; if (jc) p.jc = jc
  const ind = figlio(pPr, 'w:ind')
  if (ind) {
    const sx = ind.a['w:left'] ?? ind.a['w:start']; if (sx != null) p.sx = num(sx)
    if (ind.a['w:firstLine'] != null) p.primaRiga = num(ind.a['w:firstLine'])
    if (ind.a['w:hanging'] != null) p.primaRiga = -num(ind.a['w:hanging'])
  }
  const sp = figlio(pPr, 'w:spacing')
  if (sp) {
    if (sp.a['w:before'] != null) p.prima = num(sp.a['w:before'])
    if (sp.a['w:after'] != null) p.dopo = num(sp.a['w:after'])
    if (sp.a['w:line'] != null && (sp.a['w:lineRule'] ?? 'auto') === 'auto') p.riga = num(sp.a['w:line'], 240) / 240
  }
  const tabs = figlio(pPr, 'w:tabs')
  if (tabs) {
    p.tabs = []; p.tolti = []
    for (const t of nodi(tabs).filter((x) => x.n === 'w:tab')) {
      const v = t.a['w:val'], pos = num(t.a['w:pos'])
      if (v === 'clear') p.tolti.push(pos)
      else p.tabs.push({ tipo: v === 'right' || v === 'end' ? 'right' : v === 'center' ? 'center' : v === 'decimal' ? 'decimal' : 'left', pos })
    }
  }
  const shd = figlio(pPr, 'w:shd')?.a['w:fill']; if (shd && /^[0-9A-Fa-f]{6}$/.test(shd)) p.fondo = shd
  return p
}

/** Gli stili di un Word (styles.xml), con i caratteri del tema e la tabulazione di base. */
export function stiliWord(stylesXml = '', themeXml = '', settingsXml = ''): StiliWord {
  const temi = {
    major: /<a:majorFont>[\s\S]*?<a:latin typeface="([^"]*)"/.exec(themeXml)?.[1],
    minor: /<a:minorFont>[\s\S]*?<a:latin typeface="([^"]*)"/.exec(themeXml)?.[1],
  }
  const s = albero(stylesXml)
  const stili = cerca(s, 'w:styles')
  const def = figlio(stili, 'w:docDefaults')
  const perId = new Map<string, Stile>()
  let paragrafoDefault: string | undefined
  for (const st of nodi(stili).filter((x) => x.n === 'w:style')) {
    const id = st.a['w:styleId']; if (!id) continue
    if (st.a['w:type'] === 'paragraph' && vero({ n: '', a: { 'w:val': st.a['w:default'] ?? '0' }, c: [] })) paragrafoDefault = id
    perId.set(id, { base: figlio(st, 'w:basedOn')?.a['w:val'], car: carDa(figlio(st, 'w:rPr'), temi), par: parDa(figlio(st, 'w:pPr')) })
  }
  const tab = /<w:defaultTabStop w:val="(\d+)"/.exec(settingsXml)?.[1]
  return {
    car: { pt: 10, ...carDa(cerca(figlio(def, 'w:rPrDefault'), 'w:rPr'), temi) },
    par: parDa(cerca(figlio(def, 'w:pPrDefault'), 'w:pPr')),
    perId, tabDefault: num(tab, 709), temi, paragrafoDefault,
  }
}
function catena(st: StiliWord, id: string | undefined): Stile[] {
  const out: Stile[] = []
  const visti = new Set<string>()
  let x = id
  while (x && !visti.has(x)) { visti.add(x); const s = st.perId.get(x); if (!s) break; out.unshift(s); x = s.base }
  return out
}
function unisciPar(a: Par, b: Par): Par {
  const tolti = new Set([...(b.tolti ?? [])])
  const tabs = b.tabs || b.tolti ? [...(a.tabs ?? []).filter((t) => !tolti.has(t.pos) && !(b.tabs ?? []).some((x) => x.pos === t.pos)), ...(b.tabs ?? [])] : a.tabs
  return { ...a, ...Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)), tabs }
}

/* ── Il disegno ────────────────────────────────────────────────────────── */

export interface Contesto {
  stili: StiliWord
  /** Le immagini del pezzo (r:embed → data URL). */
  immagine: (rid: string) => string | null
  /** Larghezza del testo (mm) e margine sinistro della pagina (mm): per le posizioni «dalla pagina». */
  larghezza: number
  sx: number
  /** Dove comincia il pezzo, in mm dal bordo alto della pagina (per le posizioni verticali «dalla pagina»), se si sa. */
  alto?: number
}

const esc = (s: string): string => s.replace(/&(?![a-zA-Z]+;|#\d+;|#x[0-9a-fA-F]+;)/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
/** Il carattere come CSS (fra apici: va dentro style="…"): quello del modello, poi uno che gli somiglia, poi Arial. */
export function famiglia(font?: string): string {
  const f = (font || 'Arial').replace(/["']/g, '')
  // quelli che stanno dentro Office e non nel sistema: al loro posto uno che c'è (il Century Gothic diventa Arial)
  const simili: Record<string, string> = {
    'calibri': "'Carlito','Helvetica Neue'", 'calibri light': "'Helvetica Neue'", 'cambria': "'Caladea','Georgia'",
    'times new roman': "'Times'", 'garamond': "'EB Garamond','Georgia'", 'book antiqua': "'Palatino'",
    'tahoma': "'Verdana'", 'segoe ui': "'Helvetica Neue'",
  }
  const serif = /times|garamond|georgia|cambria|antiqua|palatino|bookman|serif/i.test(f)
  return `'${f}',${simili[f.toLowerCase()] ? simili[f.toLowerCase()] + ',' : ''}${serif ? 'Times,serif' : 'Arial,Helvetica,sans-serif'}`
}
const larghezzaStimata = (t: string, c: Car): number => {
  const plain = t.replace(/&[a-z]+;|&#\d+;/g, 'x')
  // larghezza media di un carattere in em (più larga per i geometrici e in grassetto)
  const k = (/century gothic|avenir|futura|verdana|tahoma/i.test(c.font ?? '') ? 0.58 : 0.5) * (c.b ? 1.06 : 1) * (c.maiuscolo ? 1.25 : 1)
  return plain.length * (c.pt ?? 10) * k * 20 // twip
}
function stileSpan(c: Car, sottolinea = true): string {
  return [`font-family:${famiglia(c.font)}`, `font-size:${c.pt ?? 10}pt`, c.b ? 'font-weight:700' : '', c.i ? 'font-style:italic' : '',
    c.u && sottolinea ? 'text-decoration:underline' : '', c.colore ? `color:#${c.colore}` : '', c.maiuscolo ? 'text-transform:uppercase' : '',
    c.fondo ? `background:#${c.fondo};-webkit-print-color-adjust:exact;print-color-adjust:exact` : ''].filter(Boolean).join(';')
}

type Pezzo = { tipo: 'testo'; t: string; c: Car } | { tipo: 'tab'; c: Car } | { tipo: 'br' } | { tipo: 'disegno'; d: Nodo; c: Car }

/** I pezzi di un paragrafo, in ordine: testo, tabulazioni, a capo, disegni. */
function pezziDi(p: Nodo, st: StiliWord, carPar: Car): Pezzo[] {
  const out: Pezzo[] = []
  const corsa = (r: Nodo): void => {
    const rp = figlio(r, 'w:rPr')
    const rs = figlio(rp, 'w:rStyle')?.a['w:val']
    const c: Car = { ...carPar, ...catena(st, rs).reduce((a, s) => ({ ...a, ...s.car }), {} as Car), ...carDa(rp, st.temi) }
    const dentro = (n: Nodo): void => {
      for (const x of nodi(n)) {
        if (x.n === 'w:t') out.push({ tipo: 'testo', t: testo(x), c })
        else if (x.n === 'w:tab' || x.n === 'w:ptab') out.push({ tipo: 'tab', c })
        else if (x.n === 'w:br' || x.n === 'w:cr') { if (x.a['w:type'] !== 'page') out.push({ tipo: 'br' }) }
        else if (x.n === 'w:noBreakHyphen') out.push({ tipo: 'testo', t: '-', c })
        else if (x.n === 'w:sym') out.push({ tipo: 'testo', t: x.a['w:char'] ? `&#x${x.a['w:char'].replace(/^F0/i, '')};` : '', c })
        else if (x.n === 'w:drawing') out.push({ tipo: 'disegno', d: x, c })
        else if (x.n === 'mc:AlternateContent') { const ch = figlio(x, 'mc:Choice'); if (ch) dentro(ch) }
      }
    }
    dentro(r)
  }
  const giro = (n: Nodo): void => {
    for (const x of nodi(n)) {
      if (x.n === 'w:r') corsa(x)
      else if (['w:hyperlink', 'w:smartTag', 'w:ins', 'w:sdt', 'w:sdtContent', 'w:customXml', 'w:fldSimple', 'w:bdo', 'w:dir'].includes(x.n)) giro(x)
    }
  }
  giro(p)
  return out
}

/** Un disegno ancorato (immagine o forma con o senza testo) in posizione assoluta, rispetto al paragrafo. */
function disegnoAncorato(d: Nodo, ctx: Contesto, yPar: number): string {
  const an = figlio(d, 'wp:anchor'); if (!an) return ''
  const ext = figlio(an, 'wp:extent')
  const w = num(ext?.a.cx) * EMU_MM, h = num(ext?.a.cy) * EMU_MM
  const ph = figlio(an, 'wp:positionH'), pv = figlio(an, 'wp:positionV')
  const offH = num(figlio(ph, 'wp:posOffset') ? testo(figlio(ph, 'wp:posOffset')!) : '0') * EMU_MM
  const offV = num(figlio(pv, 'wp:posOffset') ? testo(figlio(pv, 'wp:posOffset')!) : '0') * EMU_MM
  const alH = figlio(ph, 'wp:align') ? testo(figlio(ph, 'wp:align')!) : ''
  const daH = ph?.a.relativeFrom ?? 'column', daV = pv?.a.relativeFrom ?? 'paragraph'
  let x = daH === 'page' ? offH - ctx.sx : offH
  if (alH) x = alH === 'center' ? (ctx.larghezza - w) / 2 : alH === 'right' || alH === 'outside' ? ctx.larghezza - w : 0
  let y = offV
  if ((daV === 'page' || daV === 'margin' || daV === 'topMargin') && ctx.alto != null) y = offV - ctx.alto - yPar
  // l'ordine fra gli oggetti è quello di Word (relativeHeight); il testo sta fra quelli dietro e quelli davanti
  const dietro = an.a.behindDoc === '1' || an.a.behindDoc === 'true'
  const box = `position:absolute;left:${x.toFixed(2)}mm;top:${y.toFixed(2)}mm;width:${w.toFixed(2)}mm;height:${h.toFixed(2)}mm;z-index:${(dietro ? 0 : 600000) + (num(an.a.relativeHeight) % 500000)}`
  const blip = cerca(an, 'a:blip')
  if (blip && cerca(an, 'pic:pic')) {
    const src = ctx.immagine(blip.a['r:embed'] ?? '')
    return src ? `<img src="${src}" style="${box}">` : ''
  }
  const wsp = cerca(an, 'wps:wsp'); if (!wsp) return ''
  const spPr = figlio(wsp, 'wps:spPr')
  const colore = figlio(figlio(spPr, 'a:solidFill'), 'a:srgbClr')?.a.val
  const ln = figlio(spPr, 'a:ln')
  const bordo = ln && !figlio(ln, 'a:noFill') ? figlio(figlio(ln, 'a:solidFill'), 'a:srgbClr')?.a.val : undefined
  const bp = figlio(wsp, 'wps:bodyPr')
  const ins = (k: string, d0: number): number => (bp?.a[k] != null ? num(bp.a[k]) : d0) * EMU_MM
  const [l, t, r, b] = [ins('lIns', 91440), ins('tIns', 45720), ins('rIns', 91440), ins('bIns', 45720)]
  const txbx = cerca(wsp, 'w:txbxContent')
  const dentro = txbx ? corpoHtml(txbx, { ...ctx, larghezza: Math.max(1, w - l - r), alto: undefined }).html : ''
  const centro = bp?.a.anchor === 'ctr' ? 'display:flex;flex-direction:column;justify-content:center;' : ''
  return `<div style="${box};box-sizing:border-box;padding:${t.toFixed(2)}mm ${r.toFixed(2)}mm ${b.toFixed(2)}mm ${l.toFixed(2)}mm;${centro}${colore ? `background:#${colore};-webkit-print-color-adjust:exact;print-color-adjust:exact;` : ''}${bordo ? `border:0.5pt solid #${bordo};` : ''}overflow:visible">${dentro}</div>`
}

/** Un paragrafo: righe a tabulazioni in posizione assoluta, disegni ancorati, altezza in mm. */
function paragrafo(p: Nodo, ctx: Contesto, yPar: number): { html: string; mm: number } {
  const st = ctx.stili
  const pPr = figlio(p, 'w:pPr')
  const sid = figlio(pPr, 'w:pStyle')?.a['w:val'] ?? st.paragrafoDefault
  const cat = catena(st, sid)
  const par = [st.par, ...cat.map((s) => s.par), parDa(pPr)].reduce(unisciPar, {} as Par)
  const carPar: Car = cat.reduce((a, s) => ({ ...a, ...s.car }), { ...st.car })
  const pezzi = pezziDi(p, st, carPar)
  const marca = carDa(figlio(pPr, 'w:rPr'), st.temi)
  const tabs = (par.tabs ?? []).filter((t) => !(par.tolti ?? []).includes(t.pos)).sort((a, b) => a.pos - b.pos)
  const sx = par.sx ?? 0
  const interl = par.riga ?? 1

  // le righe (separate dagli a capo), ciascuna fatta di blocchi fra una tabulazione e l'altra
  interface Blocco { x: number; fine?: number; tipo: Tab['tipo'] | 'inizio'; html: string[]; sotto?: Car; sottoDa?: number }
  const righe: { blocchi: Blocco[]; pt: number; img: number }[] = []
  const ancorati: string[] = []
  let riga = { blocchi: [] as Blocco[], pt: 0, img: 0 }
  let pos = sx + (par.primaRiga ?? 0)
  let blocco: Blocco = { x: pos, tipo: 'inizio', html: [] }
  riga.blocchi.push(blocco)
  const nuovaRiga = (): void => { righe.push(riga); riga = { blocchi: [], pt: 0, img: 0 }; pos = sx; blocco = { x: pos, tipo: 'inizio', html: [] }; riga.blocchi.push(blocco) }
  for (const z of pezzi) {
    if (z.tipo === 'br') { nuovaRiga(); continue }
    if (z.tipo === 'tab') {
      const dopo = tabs.find((t) => t.pos > pos + 1)
      const t: Tab = dopo ?? { tipo: 'left', pos: (Math.floor(pos / st.tabDefault) + 1) * st.tabDefault }
      // una tabulazione sottolineata: la riga corre dall'inizio del blocco di prima fino alla tabulazione
      const prima = blocco
      blocco = t.tipo === 'right' || t.tipo === 'decimal'
        ? { x: pos, fine: t.pos, tipo: 'right', html: [], ...(z.c.u ? { sotto: z.c, sottoDa: prima.tipo === 'right' ? prima.fine ?? prima.x : prima.x } : {}) }
        : { x: t.pos, tipo: t.tipo, html: [] }
      riga.blocchi.push(blocco)
      pos = t.pos
      riga.pt = Math.max(riga.pt, z.c.pt ?? 10)
      continue
    }
    if (z.tipo === 'disegno') {
      const inl = figlio(z.d, 'wp:inline')
      if (inl) {
        const ext = figlio(inl, 'wp:extent')
        const w = num(ext?.a.cx) * EMU_MM, h = num(ext?.a.cy) * EMU_MM
        const blip = cerca(inl, 'a:blip'); const src = blip ? ctx.immagine(blip.a['r:embed'] ?? '') : null
        if (src) { blocco.html.push(`<img src="${src}" style="width:${w.toFixed(2)}mm;height:${h.toFixed(2)}mm;vertical-align:bottom">`); riga.img = Math.max(riga.img, h); pos += w / TW_MM }
      } else ancorati.push(disegnoAncorato(z.d, ctx, yPar))
      continue
    }
    if (!z.t) continue
    blocco.html.push(`<span style="${stileSpan(z.c)}">${esc(z.t)}</span>`)
    riga.pt = Math.max(riga.pt, z.c.pt ?? 10)
    if (blocco.tipo !== 'right') pos += larghezzaStimata(z.t, z.c)
  }
  righe.push(riga)

  // altezze: la riga di Word è circa 1,17 volte il corpo (per l'interlinea scelta), o l'immagine se più alta
  const ptVuoto = marca.pt ?? carPar.pt ?? 10
  const alt = righe.map((r) => Math.max((r.pt || ptVuoto) * PT_MM * 1.17 * interl, r.img))
  const prima = (par.prima ?? 0) * TW_MM, dopo = (par.dopo ?? 0) * TW_MM
  const mm = alt.reduce((a, b) => a + b, 0) + prima + dopo
  const soloTesto = righe.every((r) => r.blocchi.length === 1)
  const allinea = par.jc === 'center' ? 'center' : par.jc === 'right' || par.jc === 'end' ? 'right' : par.jc === 'both' || par.jc === 'distribute' ? 'justify' : 'left'
  let y = prima
  const html = righe.map((r, i) => {
    const h = alt[i]
    const top = y; y += h
    if (soloTesto) {
      const b = r.blocchi[0]
      const rientro = (b.x * TW_MM).toFixed(2)
      return `<div style="position:absolute;top:${top.toFixed(2)}mm;left:${allinea === 'left' ? rientro : (sx * TW_MM).toFixed(2)}mm;right:0;height:${h.toFixed(2)}mm;line-height:${h.toFixed(2)}mm;text-align:${allinea};white-space:nowrap;z-index:500000">${b.html.join('')}</div>`
    }
    return r.blocchi.map((b) => {
      if (!b.html.length && !b.sotto) return ''
      const base = `position:absolute;top:${top.toFixed(2)}mm;height:${h.toFixed(2)}mm;line-height:${h.toFixed(2)}mm;white-space:nowrap;z-index:500000`
      if (b.tipo === 'right') {
        const a = (b.fine ?? b.x) * TW_MM
        if (b.sotto && b.sottoDa != null) {
          // tabulazione sottolineata: uno spazio sottolineato riempie il tratto fino al testo, sulla stessa linea di base
          const da = b.sottoDa * TW_MM
          const riempi = `<span style="${stileSpan({ ...b.sotto, u: true })};flex:1 1 auto;min-width:0;overflow:hidden">${'&#160;'.repeat(400)}</span>`
          return `<div style="${base};left:${da.toFixed(2)}mm;width:${Math.max(0, a - da).toFixed(2)}mm;display:flex;align-items:baseline">${riempi}<span style="flex:0 0 auto;text-decoration:underline;text-decoration-color:#${b.sotto.colore ?? '000000'}">${b.html.join('')}</span></div>`
        }
        return `<div style="${base};right:${(ctx.larghezza - a).toFixed(2)}mm;text-align:right">${b.html.join('')}</div>`
      }
      if (b.tipo === 'center') return `<div style="${base};left:${(b.x * TW_MM).toFixed(2)}mm;transform:translateX(-50%)">${b.html.join('')}</div>`
      return `<div style="${base};left:${(b.x * TW_MM).toFixed(2)}mm">${b.html.join('')}</div>`
    }).join('')
  }).join('')
  const fondo = par.fondo ? `background:#${par.fondo};-webkit-print-color-adjust:exact;print-color-adjust:exact;` : ''
  return { html: `<div style="position:relative;height:${mm.toFixed(2)}mm;${fondo}">${html}${ancorati.join('')}</div>`, mm }
}

/** Una tabella: colonne dalla griglia, sfondi e bordi delle celle. */
function tabella(t: Nodo, ctx: Contesto, y0: number): { html: string; mm: number } {
  const griglia = nodi(figlio(t, 'w:tblGrid')).filter((x) => x.n === 'w:gridCol').map((g) => num(g.a['w:w']) * TW_MM)
  const tblPr = figlio(t, 'w:tblPr')
  const bordiT = figlio(tblPr, 'w:tblBorders')
  const haBordi = (n: Nodo | undefined): boolean => !!n && nodi(n).some((b) => !['nil', 'none'].includes(b.a['w:val'] ?? 'nil'))
  const rientro = num(figlio(tblPr, 'w:tblInd')?.a['w:w']) * TW_MM
  let mm = 0
  const righe = nodi(t).filter((x) => x.n === 'w:tr').map((tr) => {
    let col = 0, hRiga = 0
    const celle = nodi(tr).filter((x) => x.n === 'w:tc').map((tc) => {
      const tcPr = figlio(tc, 'w:tcPr')
      const span = num(figlio(tcPr, 'w:gridSpan')?.a['w:val'], 1)
      const w = griglia.slice(col, col + span).reduce((a, b) => a + b, 0) || num(figlio(tcPr, 'w:tcW')?.a['w:w']) * TW_MM
      col += span
      const fondo = figlio(tcPr, 'w:shd')?.a['w:fill']
      const c = corpoHtml(tc, { ...ctx, larghezza: Math.max(1, w - 2.5), alto: undefined }, y0 + mm)
      hRiga = Math.max(hRiga, c.mm)
      const bordo = haBordi(figlio(tcPr, 'w:tcBorders')) || haBordi(bordiT) ? 'border:0.5pt solid #000;' : ''
      return `<td style="width:${w.toFixed(2)}mm;padding:0 1.25mm;vertical-align:top;${bordo}${fondo && /^[0-9A-Fa-f]{6}$/.test(fondo) ? `background:#${fondo};-webkit-print-color-adjust:exact;print-color-adjust:exact;` : ''}">${c.html}</td>`
    })
    const hMin = num(figlio(figlio(tr, 'w:trPr'), 'w:trHeight')?.a['w:val']) * TW_MM
    hRiga = Math.max(hRiga, hMin)
    mm += hRiga
    return `<tr style="height:${hRiga.toFixed(2)}mm">${celle.join('')}</tr>`
  })
  return { html: `<table style="border-collapse:collapse;table-layout:fixed;margin-left:${(rientro - 1.25).toFixed(2)}mm">${righe.join('')}</table>`, mm }
}

/** I paragrafi e le tabelle di un pezzo (intestazione, piè, casella di testo, cella), uno sotto l'altro. */
export function corpoHtml(n: Nodo, ctx: Contesto, y0 = 0): { html: string; mm: number } {
  const out: string[] = []
  let mm = 0
  for (const x of nodi(n)) {
    if (x.n === 'w:p') { const p = paragrafo(x, ctx, y0 + mm); out.push(p.html); mm += p.mm }
    else if (x.n === 'w:tbl') { const t = tabella(x, ctx, y0 + mm); out.push(t.html); mm += t.mm }
    else if (x.n === 'w:sdt') { const c = corpoHtml(figlio(x, 'w:sdtContent') ?? x, ctx, y0 + mm); out.push(c.html); mm += c.mm }
  }
  return { html: out.join(''), mm }
}

/** Un'intestazione o un piè di Word (header*.xml, footer*.xml) in HTML, con la sua altezza in mm. */
export function intestazioneHtml(xml: string, ctx: Contesto): { html: string; mm: number } {
  const radice = cerca(albero(xml), 'w:hdr') ?? cerca(albero(xml), 'w:ftr')
  if (!radice) return { html: '', mm: 0 }
  const c = corpoHtml(radice, ctx)
  const vuoto = !/<span|<img|background:#/.test(c.html)
  return vuoto ? { html: '', mm: 0 } : { html: `<div style="position:relative;height:${c.mm.toFixed(2)}mm">${c.html}</div>`, mm: c.mm }
}
