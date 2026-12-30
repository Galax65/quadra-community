/**
 * LE MISURE DA DXF: un disegno CAD esportato in DXF si legge (shared/dxf, il
 * lettore di Open-E.Hub) e se ne ricavano, layer per layer, le quantità che un
 * computo chiede di solito:
 *  - le LUNGHEZZE: linee, archi anche ellittici, polilinee e spline aperte;
 *  - le AREE: polilinee chiuse, cerchi ed ellissi intere (stanze, solai, aiuole);
 *  - i CONTEGGI: i blocchi posati, per nome (porte, punti luce, sanitari).
 *
 * Chi computa sceglie i gruppi che gli servono; ognuno diventa una misura di una
 * tavola (Tavola con `formato: 'dxf'`) — una misura sola con tutti i pezzi
 * (`parti`), o una per pezzo — e da lì righe di misura legate, come le misure da
 * PDF: se si cambia la scala o si toglie un pezzo, le righe seguono.
 *
 * Il disegno non sta nel lavoro: restano le misure, con i loro punti. Si leggono
 * solo le entità del model space e i blocchi di primo livello (i blocchi dentro
 * altri blocchi non si contano); quote, retini e spline chiuse non si misurano.
 *
 * Modulo PURO.
 */
import { leggiDxf, type DxfEnt } from '../dxf/read'
import { arcPoly, bulgePoly } from '../dxf/scene'
import { curvaPoly } from '../dxf/curve'
import type { DxfPt } from '../dxf/types'
import type { MisuraPdf, PuntoPdf, ScalaPagina, Tavola, TipoMisuraPdf } from './tavole'

export interface GruppoDxf {
  /** layer + tipo (+ blocco): chiave stabile per scegliere. */
  chiave: string
  layer: string
  tipo: TipoMisuraPdf
  /** Per i conteggi: il nome del blocco. */
  blocco?: string
  /** I pezzi, in unità del disegno, Y verso il basso; un conteggio ha un punto per pezzo. */
  pezzi: PuntoPdf[][]
  /** Il totale in unità del disegno (lunghezza, area) o i pezzi (conteggio). */
  totale: number
}

export interface LetturaMisureDxf {
  gruppi: GruppoDxf[]
  /** Unità del disegno per metro, dal file ($INSUNITS); null se il file non lo dice. */
  unitaPerMetro: number | null
  /** L'ingombro del disegno, per la vista. */
  bbox: { minX: number; minY: number; maxX: number; maxY: number } | null
  /** Le entità che non si misurano, per tipo (HATCH, SPLINE, DIMENSION…): si dice quali. */
  saltate: Record<string, number>
}

/* ── Le unità ──────────────────────────────────────────────────────────── */

export const UNITA_DXF: { id: string; etichetta: string; perMetro: number }[] = [
  { id: 'mm', etichetta: 'millimetri', perMetro: 1000 },
  { id: 'cm', etichetta: 'centimetri', perMetro: 100 },
  { id: 'm', etichetta: 'metri', perMetro: 1 },
]

/** La scala di una tavola DXF: metri per unità del disegno. */
export function scalaDxf(unitaPerMetro: number, dichiarata: boolean): ScalaPagina {
  const u = UNITA_DXF.find((x) => x.perMetro === unitaPerMetro)
  return { mPerPt: 1 / unitaPerMetro, come: `DXF in ${u ? u.etichetta : `1/${unitaPerMetro} m`}${dichiarata ? '' : ' (scelta)'}` }
}

/**
 * Le unità quando il file non le dichiara: dall'ingombro. Un edificio in mm è
 * largo decine di migliaia di unità, in cm migliaia, in m decine. È una stima:
 * la si mostra, e si cambia.
 */
export function unitaProbabili(bbox: LetturaMisureDxf['bbox']): number {
  if (!bbox) return 1
  const lato = Math.max(bbox.maxX - bbox.minX, bbox.maxY - bbox.minY)
  return lato > 5000 ? 1000 : lato > 500 ? 100 : 1
}

/* ── La lettura ────────────────────────────────────────────────────────── */

const SI_MISURANO = new Set(['LINE', 'LWPOLYLINE', 'POLYLINE', 'ARC', 'CIRCLE', 'ELLIPSE', 'SPLINE', 'INSERT'])
const pt = (p: DxfPt): PuntoPdf => [p.x, -p.y]

function polilinea(e: DxfEnt): { punti: DxfPt[]; chiusa: boolean } | null {
  const xs = e.xs, ys = e.ys
  if (!xs || !ys) return null
  const n = Math.min(xs.length, ys.length)
  if (n < 2) return null
  const chiusa = (e.flag & 1) === 1
  const punti: DxfPt[] = [{ x: xs[0]!, y: ys[0]! }]
  for (let i = 1; i < n; i++) {
    const b = e.bulges ? (e.bulges[i - 1] || 0) : 0
    const p1 = { x: xs[i]!, y: ys[i]! }
    if (b) punti.push(...bulgePoly(punti[punti.length - 1]!, p1, b)); else punti.push(p1)
  }
  if (chiusa) {
    const b = e.bulges ? (e.bulges[n - 1] || 0) : 0
    // l'ultimo tratto curvo si disegna; il poligono si chiude da sé (areaPt)
    if (b) punti.push(...bulgePoly(punti[punti.length - 1]!, { x: xs[0]!, y: ys[0]! }, b).slice(0, -1))
  }
  // una polilinea «aperta» che torna al punto di partenza è chiusa
  const a = punti[0]!, z = punti[punti.length - 1]!
  const torna = !chiusa && punti.length > 3 && Math.hypot(a.x - z.x, a.y - z.y) < 1e-6
  return { punti: torna ? punti.slice(0, -1) : punti, chiusa: chiusa || torna }
}

const lung = (p: PuntoPdf[]): number => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1]); return s }
const area = (p: PuntoPdf[]): number => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i]!, b = p[(i + 1) % p.length]!; s += a[0] * b[1] - b[0] * a[1] } return Math.abs(s) / 2 }

/** Legge un DXF e raccoglie le misure possibili, per layer e per tipo. */
export function misureDaDxf(testo: string): LetturaMisureDxf {
  const l = leggiDxf(testo)
  const gruppi = new Map<string, GruppoDxf>()
  const saltate: Record<string, number> = { ...l.saltatePerTipo }
  let bbox: LetturaMisureDxf['bbox'] = null
  const allarga = (p: PuntoPdf): void => {
    if (!bbox) bbox = { minX: p[0], minY: p[1], maxX: p[0], maxY: p[1] }
    else { bbox.minX = Math.min(bbox.minX, p[0]); bbox.minY = Math.min(bbox.minY, p[1]); bbox.maxX = Math.max(bbox.maxX, p[0]); bbox.maxY = Math.max(bbox.maxY, p[1]) }
  }
  const metti = (layer: string, tipo: TipoMisuraPdf, pezzo: PuntoPdf[], blocco?: string): void => {
    const chiave = `${tipo}|${layer}${blocco != null ? `|${blocco}` : ''}`
    const g = gruppi.get(chiave) ?? { chiave, layer, tipo, ...(blocco != null ? { blocco } : {}), pezzi: [], totale: 0 }
    g.pezzi.push(pezzo)
    g.totale += tipo === 'lunghezza' ? lung(pezzo) : tipo === 'area' ? area(pezzo) : pezzo.length
    gruppi.set(chiave, g)
    for (const p of pezzo) allarga(p)
  }
  for (const e of l.entita) {
    if (e.ps === 1) continue // paperspace: cartigli e finestre di layout, non il disegno
    if (!SI_MISURANO.has(e.t)) { if (e.t !== 'TEXT' && e.t !== 'MTEXT' && e.t !== 'ATTRIB' && e.t !== 'VERTEX' && e.t !== 'SEQEND') saltate[e.t] = (saltate[e.t] ?? 0) + 1; continue }
    const layer = e.layer || '0'
    switch (e.t) {
      case 'LINE': metti(layer, 'lunghezza', [pt({ x: e.x, y: e.y }), pt({ x: e.x2, y: e.y2 })]); break
      case 'ARC': metti(layer, 'lunghezza', arcPoly(e.x, e.y, e.h, e.a1, e.a2).map(pt)); break
      case 'CIRCLE': if (e.h > 0) metti(layer, 'area', arcPoly(e.x, e.y, e.h, 0, 360).slice(0, -1).map(pt)); break
      case 'ELLIPSE': case 'SPLINE': {
        const { punti, chiusa } = curvaPoly(e)
        metti(layer, chiusa ? 'area' : 'lunghezza', punti.map(pt))
        break
      }
      case 'LWPOLYLINE': case 'POLYLINE': {
        const p = polilinea(e); if (!p) break
        if (p.chiusa && p.punti.length >= 3) metti(layer, 'area', p.punti.map(pt))
        else metti(layer, 'lunghezza', p.punti.map(pt))
        break
      }
      case 'INSERT': {
        // un INSERT a matrice (colonne × righe) sono più pezzi
        const col = Math.max(1, e.flag || 1), righe = Math.max(1, e.flag2 || 1)
        const punti: PuntoPdf[] = []
        for (let i = 0; i < col; i++) for (let j = 0; j < righe; j++) punti.push(pt({ x: e.x + i * (e.cspc || 0), y: e.y + j * (e.rspc || 0) }))
        metti(layer, 'conteggio', punti, e.name || '?')
        break
      }
    }
  }
  // un conteggio ha i suoi punti in un pezzo solo per blocco: si appiattiscono
  for (const g of gruppi.values()) if (g.tipo === 'conteggio') g.pezzi = [g.pezzi.flat()]
  const ordine: Record<TipoMisuraPdf, number> = { area: 0, lunghezza: 1, conteggio: 2 }
  return {
    gruppi: [...gruppi.values()].sort((a, b) => a.layer.localeCompare(b.layer, 'it') || ordine[a.tipo] - ordine[b.tipo] || (a.blocco ?? '').localeCompare(b.blocco ?? '', 'it')),
    unitaPerMetro: l.unitsPerMeter,
    bbox,
    saltate,
  }
}

/* ── Dalle scelte alle misure ──────────────────────────────────────────── */

const ARR = (n: number): number => Math.round(n * 1000) / 1000
const arrotonda = (p: PuntoPdf[]): PuntoPdf[] => p.map(([x, y]) => [ARR(x), ARR(y)])

/** Il nome di una misura dal DXF: il layer, e il blocco per i conteggi. */
export function nomeGruppo(g: Pick<GruppoDxf, 'layer' | 'tipo' | 'blocco'>): string {
  return g.tipo === 'conteggio' ? `${g.blocco} (${g.layer})` : `${g.layer} · ${g.tipo === 'area' ? 'aree' : 'lunghezze'}`
}

/**
 * Le misure dei gruppi scelti: una per gruppo (tutti i pezzi insieme), o — con
 * `perPezzo` — una per pezzo (ogni stanza la sua riga). I conteggi sono sempre
 * una misura per blocco: i pezzi sono già i punti.
 */
export function misureDaGruppi(gruppi: GruppoDxf[], perPezzo: boolean, id: () => string): MisuraPdf[] {
  const out: MisuraPdf[] = []
  for (const g of gruppi) {
    const origine = g.tipo === 'conteggio' ? `${g.layer} · ${g.blocco}` : g.layer
    if (g.tipo === 'conteggio' || !perPezzo) {
      const [primo, ...altri] = g.pezzi
      if (!primo) continue
      out.push({ id: id(), tipo: g.tipo, pagina: 1, punti: arrotonda(primo), ...(altri.length ? { parti: altri.map(arrotonda) } : {}), nome: nomeGruppo(g), origine })
    } else {
      g.pezzi.forEach((p, i) => out.push({ id: id(), tipo: g.tipo, pagina: 1, punti: arrotonda(p), nome: `${g.layer} ${g.tipo === 'area' ? 'A' : 'L'}${i + 1}`, origine }))
    }
  }
  return out
}

/** Una tavola nuova da un DXF, con le misure scelte e la scala delle sue unità. */
export function tavolaDaDxf(
  base: { id: string; nome: string; impronta: string; byte: number },
  misure: MisuraPdf[],
  unitaPerMetro: number,
  dichiarata: boolean,
): Tavola {
  return { ...base, pagine: 1, scale: { '1': scalaDxf(unitaPerMetro, dichiarata) }, misure, formato: 'dxf' }
}

/** Il riquadro di tutte le misure di una tavola DXF (per disegnarle). */
export function ingombroMisure(misure: MisuraPdf[]): { minX: number; minY: number; maxX: number; maxY: number } | null {
  let b: { minX: number; minY: number; maxX: number; maxY: number } | null = null
  for (const m of misure) for (const p of [m.punti, ...(m.parti ?? [])]) for (const [x, y] of p) {
    if (!b) b = { minX: x, minY: y, maxX: x, maxY: y }
    else { b.minX = Math.min(b.minX, x); b.minY = Math.min(b.minY, y); b.maxX = Math.max(b.maxX, x); b.maxY = Math.max(b.maxY, y) }
  }
  return b
}
