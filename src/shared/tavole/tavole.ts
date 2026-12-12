/**
 * LE MISURE DA PDF: si apre una tavola (un PDF di progetto), si dà la scala a
 * ogni pagina — dal rapporto (1:100) o tarandola su una quota nota — e ci si
 * disegnano sopra lunghezze, aree e conteggi. Le misure scelte diventano righe
 * di misura di una voce, ciascuna legata alla sua misura (`MisurazioneRiga.pdf`):
 * se la misura si ritocca o la scala cambia, la riga si rilegge da qui.
 *
 * Il PDF NON sta nel lavoro: pesa troppo (una tavola A0 sono decine di MB). Il
 * lavoro tiene il nome, l'impronta del file e le misure; il file sta su questo
 * computer (comandi-tavole.ts) e, altrove, si riapre. Come il modello BIM, che
 * conserva elementi e quantità e non la geometria.
 *
 * I punti sono in punti PDF (1/72 di pollice) della pagina come si vede, con la
 * rotazione della pagina già applicata: il viewport di pdf.js a scala 1.
 *
 * Modulo PURO.
 */
import { calcolaRigaMisurazione, type MisurazioneRiga } from '../compositore/misurazioni'

export type TipoMisuraPdf = 'lunghezza' | 'area' | 'conteggio'
export type Colonna = 'n' | 'l1' | 'l2' | 'h'
export type PuntoPdf = [number, number]

export interface MisuraPdf {
  id: string
  tipo: TipoMisuraPdf
  /** Pagina della tavola, da 1. */
  pagina: number
  punti: PuntoPdf[]
  /** Il nome che si legge nella riga di misura («L3», «soggiorno»…). */
  nome: string
  /** Da togliere (un vano, un cavedio): la riga va col segno meno. */
  detrai?: boolean
  /**
   * Gli altri tratti della stessa misura, quando è fatta di più pezzi: dal DXF,
   * tutte le linee di un layer sono una lunghezza, tutte le stanze chiuse un'area.
   * Il valore è la somma (lunghezze, aree; i conteggi stanno già in `punti`).
   */
  parti?: PuntoPdf[][]
  /** Dal DXF: il layer (e il blocco, per i conteggi) da cui viene. */
  origine?: string
}

export interface ScalaPagina {
  /** Metri reali per punto PDF. */
  mPerPt: number
  /** Come la si è data: «1:100», o «tarata su 5,00 m». */
  come: string
}

export interface Tavola {
  id: string
  /** Il nome del file («A01 - Pianta piano terra.pdf»). */
  nome: string
  /** SHA-256 del file: si riconosce quando lo si riapre. */
  impronta: string
  byte: number
  pagine: number
  /** La scala di ogni pagina, per numero di pagina. */
  scale: Record<string, ScalaPagina>
  misure: MisuraPdf[]
  /** 'dxf': un disegno CAD, una pagina sola, scala dalle unità del file; le misure si leggono dal disegno. */
  formato?: 'dxf'
}

/** Il legame di una riga di misura con la sua misura su una tavola. */
export interface LegamePdf {
  tavola: string
  misura: string
  /** Le colonne che vengono dalla misura: le altre (il correttivo) sono di chi computa. */
  col: Colonna[]
  /** La nota del correttivo («altezza 2,70»). */
  nota?: string
}

/** Un punto PDF è 1/72 di pollice: alla scala 1:N un punto è N × 0,0254 / 72 metri. */
export const M_PER_PT_1 = 0.0254 / 72
export const RAPPORTI = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000] as const

export function scalaDaRapporto(n: number): ScalaPagina {
  return { mPerPt: n * M_PER_PT_1, come: `1:${n}` }
}

/** Taratura: un tratto lungo `pt` punti sulla tavola misura `metri` nella realtà. */
export function scalaDaTaratura(pt: number, metri: number): ScalaPagina | null {
  if (!(pt > 0) || !(metri > 0) || !Number.isFinite(metri)) return null
  return { mPerPt: metri / pt, come: `tarata su ${fmtNum(metri)} m` }
}

/** Il rapporto equivalente di una scala (anche tarata), arrotondato: per dire «≈ 1:98». */
export function rapportoDi(s: ScalaPagina): number { return Math.round(s.mPerPt / M_PER_PT_1) }

export const scalaDi = (t: Tavola, pagina: number): ScalaPagina | null => t.scale[String(pagina)] ?? null

/* ── Geometria ──────────────────────────────────────────────────────────── */

export function distanza(a: PuntoPdf, b: PuntoPdf): number { return Math.hypot(b[0] - a[0], b[1] - a[1]) }

/** Lunghezza di una spezzata, in punti. */
export function lunghezzaPt(p: PuntoPdf[]): number {
  let s = 0
  for (let i = 1; i < p.length; i++) s += distanza(p[i - 1]!, p[i]!)
  return s
}

/** Area di un poligono (chiuso da sé), in punti², sempre positiva. */
export function areaPt(p: PuntoPdf[]): number {
  if (p.length < 3) return 0
  let s = 0
  for (let i = 0; i < p.length; i++) { const a = p[i]!, b = p[(i + 1) % p.length]!; s += a[0] * b[1] - b[0] * a[1] }
  return Math.abs(s) / 2
}

/** Perimetro di un poligono chiuso, in punti. */
export function perimetroPt(p: PuntoPdf[]): number { return p.length < 2 ? 0 : lunghezzaPt([...p, p[0]!]) }

export const DIM: Record<TipoMisuraPdf, 'm' | 'm²' | 'cad'> = { lunghezza: 'm', area: 'm²', conteggio: 'cad' }

/** Misura completa? Una lunghezza ha almeno 2 punti, un'area 3, un conteggio 1. */
export function completa(m: Pick<MisuraPdf, 'tipo' | 'punti'>): boolean {
  return m.punti.length >= (m.tipo === 'area' ? 3 : m.tipo === 'lunghezza' ? 2 : 1)
}

const r4 = (n: number): number => Number(n.toFixed(4))
const r2 = (n: number): number => Math.round(n * 100) / 100

/**
 * IL VALORE di una misura nella realtà: metri, metri quadri o pezzi (senza
 * segno). Null se la pagina non ha ancora una scala (il conteggio non ne ha bisogno).
 * Lunghezze e aree si arrotondano al centimetro (e al cm²), come le scrive chi misura.
 */
export function valoreMisura(t: Tavola, m: MisuraPdf): number | null {
  if (m.tipo === 'conteggio') return m.punti.length
  const s = scalaDi(t, m.pagina)
  if (!s) return null
  const pezzi = [m.punti, ...(m.parti ?? [])]
  return m.tipo === 'lunghezza'
    ? r2(pezzi.reduce((a, p) => a + lunghezzaPt(p), 0) * s.mPerPt)
    : r4(pezzi.reduce((a, p) => a + areaPt(p), 0) * s.mPerPt * s.mPerPt)
}

/** Un'area dice anche il suo perimetro (per battiscopa, zoccolini, intonaci…). */
export function perimetroMisura(t: Tavola, m: MisuraPdf): number | null {
  const s = scalaDi(t, m.pagina)
  return m.tipo === 'area' && s ? r2([m.punti, ...(m.parti ?? [])].reduce((a, p) => a + perimetroPt(p), 0) * s.mPerPt) : null
}

/* ── Nomi e numeri ─────────────────────────────────────────────────────── */

const PREFISSO: Record<TipoMisuraPdf, string> = { lunghezza: 'L', area: 'A', conteggio: 'N' }

/** Il nome della misura nuova: L1, L2… per tavola (il primo numero libero dopo il più alto). */
export function nomeNuovo(t: Tavola, tipo: TipoMisuraPdf): string {
  const p = PREFISSO[tipo]
  let max = 0
  for (const m of t.misure) { const x = new RegExp(`^${p}(\\d+)$`).exec(m.nome); if (x) max = Math.max(max, Number(x[1])) }
  return `${p}${max + 1}`
}

export function fmtNum(n: number, dec = 2): string {
  return n.toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: dec })
}

/** «12,34 m», «25,6 m²», «7 cad», o «—» senza scala. */
export function testoValore(t: Tavola, m: MisuraPdf): string {
  const v = valoreMisura(t, m)
  if (v == null) return '— (manca la scala)'
  return `${m.detrai ? '− ' : ''}${fmtNum(v)} ${DIM[m.tipo]}`
}

/** Il nome della tavola senza estensione, per le righe di misura. */
export const nomeBreve = (t: Pick<Tavola, 'nome'>): string => t.nome.replace(/\.(pdf|dxf)$/i, '')

/* ── Le righe di misura ─────────────────────────────────────────────────── */

/**
 * Le colonne: la lunghezza in LUNG. (l1), l'area e i pezzi in PAR.UG. (n), come
 * le misure dal modello BIM. Il correttivo — l'altezza di un muro misurato in
 * pianta, lo spessore di un massetto — va in H/PESO. Una detrazione ha il
 * segno in PAR.UG.: −1 per una lunghezza, l'area o i pezzi in negativo.
 */
function riempi(riga: Pick<MisurazioneRiga, Colonna>, m: MisuraPdf, v: number): Colonna[] {
  if (m.tipo === 'lunghezza') {
    riga.l1 = v
    if (m.detrai) { riga.n = -1; return ['l1', 'n'] }
    return ['l1']
  }
  riga.n = m.detrai ? -v : v
  return ['n']
}

export const descrizioneRiga = (t: Tavola, m: MisuraPdf, nota?: string): string =>
  [`${nomeBreve(t)}${t.formato === 'dxf' ? '' : ` p.${m.pagina}`} · ${m.nome}`, nota].filter(Boolean).join(' · ')

export interface Correttivo { k?: number; nota?: string }

/** Una riga di misura per ogni misura data, nell'ordine; quelle senza scala restano fuori. */
export function righeDaMisure(t: Tavola, misure: MisuraPdf[], c: Correttivo = {}): { righe: MisurazioneRiga[]; senzaScala: MisuraPdf[] } {
  const k = typeof c.k === 'number' && Number.isFinite(c.k) && c.k !== 0 ? c.k : 1
  const nota = c.nota?.trim() || undefined
  const righe: MisurazioneRiga[] = [], senzaScala: MisuraPdf[] = []
  for (const m of misure) {
    const v = valoreMisura(t, m)
    if (v == null) { senzaScala.push(m); continue }
    const riga: Pick<MisurazioneRiga, Colonna> = {}
    const col = riempi(riga, m, v)
    if (k !== 1) riga.h = k
    const pdf: LegamePdf = { tavola: t.id, misura: m.id, col, ...(nota ? { nota } : {}) }
    righe.push({ descrizione: descrizioneRiga(t, m, nota), ...riga, quantita: calcolaRigaMisurazione(riga), pdf })
  }
  return { righe, senzaScala }
}

const SEGNO = '⚠ misura non più sulla tavola · '

/**
 * LE RIGHE SEGUONO LE MISURE: ogni riga legata a una misura rilegge il valore
 * (dopo un ritocco della misura, un cambio di scala, un nome nuovo). Le
 * colonne del correttivo restano. Una misura che non c'è più (o una pagina
 * rimasta senza scala) non cancella la riga: resta com'era, segnata con «⚠».
 */
export function aggiornaDaTavole<T extends { misure: MisurazioneRiga[] }>(voci: T[], tavole: Tavola[]): { voci: T[]; cambiate: number; mancanti: number } {
  let cambiate = 0, mancanti = 0
  const tav = new Map(tavole.map((t) => [t.id, t]))
  const nuove = voci.map((v) => {
    if (!v.misure.some((r) => r.pdf)) return v
    let tocca = false
    const misure = v.misure.map((r) => {
      if (!r.pdf) return r
      const t = tav.get(r.pdf.tavola)
      const m = t?.misure.find((x) => x.id === r.pdf!.misura)
      const val = t && m ? valoreMisura(t, m) : null
      if (!t || !m || val == null) {
        mancanti++
        if ((r.descrizione ?? '').startsWith(SEGNO)) return r
        tocca = true
        return { ...r, descrizione: SEGNO + (r.descrizione ?? '') }
      }
      const nuova: MisurazioneRiga = { ...r, descrizione: descrizioneRiga(t, m, r.pdf.nota) }
      for (const c of r.pdf.col) delete nuova[c]
      const col = riempi(nuova, m, val)
      nuova.pdf = { ...r.pdf, col }
      nuova.quantita = calcolaRigaMisurazione(nuova)
      const uguale = nuova.descrizione === r.descrizione && nuova.quantita === r.quantita && (['n', 'l1', 'l2', 'h'] as Colonna[]).every((c) => nuova[c] === r[c])
      if (uguale) return r
      cambiate++; tocca = true
      return nuova
    })
    return tocca ? { ...v, misure } : v
  })
  return { voci: nuove, cambiate, mancanti }
}

/** I codici delle voci che misurano ogni misura (id misura → codici), per la colonna «Voci». */
export function vociPerMisura(voci: { articolo: string; misure: MisurazioneRiga[] }[], codice: (articolo: string) => string): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const v of voci) {
    for (const r of v.misure) {
      if (!r.pdf) continue
      const l = out.get(r.pdf.misura) ?? []
      const c = codice(v.articolo)
      if (!l.includes(c)) l.push(c)
      out.set(r.pdf.misura, l)
    }
  }
  return out
}

/* ── Impronta ───────────────────────────────────────────────────────────── */

/** SHA-256 esadecimale dei byte del file. */
export async function improntaFile(dati: ArrayBuffer | Uint8Array): Promise<string> {
  const buf = dati instanceof Uint8Array ? dati : new Uint8Array(dati)
  const h = await crypto.subtle.digest('SHA-256', buf as BufferSource)
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/* ── Agganci al disegno ─────────────────────────────────────────────────── */

/** Il punto spostato in orizzontale o in verticale rispetto al precedente (Maiusc). */
export function ortogonale(prima: PuntoPdf, p: PuntoPdf): PuntoPdf {
  return Math.abs(p[0] - prima[0]) >= Math.abs(p[1] - prima[1]) ? [p[0], prima[1]] : [prima[0], p[1]]
}

/** Distanza di un punto da un segmento (per scegliere una lunghezza col clic). */
export function distanzaSegmento(p: PuntoPdf, a: PuntoPdf, b: PuntoPdf): number {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const l2 = dx * dx + dy * dy
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
}

/** Il punto è dentro il poligono? */
export function dentro(p: PuntoPdf, poli: PuntoPdf[]): boolean {
  let ok = false
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const [xi, yi] = poli[i]!, [xj, yj] = poli[j]!
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) ok = !ok
  }
  return ok
}

/** La misura sotto il punto (tolleranza in punti PDF): l'ultima disegnata vince. */
export function misuraSotto(misure: MisuraPdf[], p: PuntoPdf, tol: number): MisuraPdf | null {
  for (let i = misure.length - 1; i >= 0; i--) {
    const m = misure[i]!
    const pp = m.punti
    if (m.tipo === 'conteggio') { if (pp.some((q) => distanza(q, p) <= tol * 1.5)) return m; continue }
    const lati = m.tipo === 'area' ? [...pp, pp[0]!] : pp
    for (let j = 1; j < lati.length; j++) if (distanzaSegmento(p, lati[j - 1]!, lati[j]!) <= tol) return m
    if (m.tipo === 'area' && dentro(p, pp)) return m
  }
  return null
}

/** Il baricentro dei punti: dove si scrive l'etichetta. */
export function centro(p: PuntoPdf[]): PuntoPdf {
  if (!p.length) return [0, 0]
  return [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]
}
