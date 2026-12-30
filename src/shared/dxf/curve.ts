import type { DxfEnt } from './read'
import { DXF_MAX_PUNTI_POLILINEE, type DxfPt } from './types'

const GIRO = 2 * Math.PI
// Alcuni DXF arrotondano il giro completo per difetto o per eccesso.
const giroIntero = (delta: number): boolean => Math.abs(delta - GIRO) <= 1e-5 // radianti
const TOLLERANZA_Z = 1e-9 // unità del disegno
const passiPerTratto = (grado: number): number => grado === 1 ? 1 : 2 * grado

/** Dati extra solo per le SPLINE. Si conservano i controlli, non i punti campionati. */
export interface DatiSpline {
  nodi: number[]
  pesi: number[]
  nNodi?: number
  nControlli?: number
  zMin?: number
  zMax?: number
  nZ?: number
}

/** Per le curve non si sostituisce un dato illeggibile con uno zero misurabile. */
export function campoCurva(e: DxfEnt, codice: number, valore: string): void {
  const v = valore === '' ? NaN : Number(valore)
  // Si misura nel piano XY. Il 210/220/230 è la normale, non un punto.
  if (codice === 210 || codice === 220) { if (v !== 0) e.inclinata = true; return }
  if (codice === 230) { e.ez = v; return }
  const s = e.spline
  if (s) {
    switch (codice) {
      case 10: e.xs!.push(v); break
      case 20: e.ys!.push(v); break
      case 30:
        s.zMin = Math.min(s.zMin ?? v, v)
        s.zMax = Math.max(s.zMax ?? v, v)
        s.nZ = (s.nZ ?? 0) + 1
        break
      case 40: s.nodi.push(v); break
      case 41: s.pesi.push(v); break
      // Il 42 è una tolleranza, non il bulge delle polilinee. Gli 11/21
      // sono punti di interpolazione, non fanno parte dei controlli.
      case 70: e.flag = v; break
      case 71: e.flag2 = v; break
      case 72: s.nNodi = v; break
      case 73: s.nControlli = v; break
    }
  } else {
    switch (codice) {
      case 10: e.x = v; break
      case 20: e.y = v; break
      case 11: e.x2 = v; break
      case 21: e.y2 = v; break
      case 31: if (v !== 0) e.inclinata = true; break
      case 40: e.h = v; break
      case 41: e.a1 = v; break // radianti, a differenza di ARC
      case 42: e.a2 = v; break
    }
  }
}

/** Si scartano per intero le curve incomplete: niente corde fra tratti discontinui. */
export function curvaValida(e: DxfEnt): boolean {
  if (e.inclinata || Math.abs(e.ez) !== 1) return false
  const s = e.spline
  if (!s) {
    const arco = e.a2 - e.a1
    return [e.x, e.y, e.x2, e.y2, e.a1, e.a2].every(Number.isFinite) &&
      Math.hypot(e.x2, e.y2) > 0 && e.h > 0 && e.h <= 1 &&
      arco !== 0 && arco > -GIRO && (arco < GIRO || giroIntero(arco))
  }
  const p = e.flag2, xs = e.xs!, ys = e.ys!, n = xs.length
  const { nodi, pesi } = s
  if (!Number.isInteger(e.flag) || e.flag < 0 || (e.flag & 3) !== 0) return false // chiusa o periodica
  if (!Number.isInteger(p) || p < 1 || p > 10 || n <= p || n !== ys.length) return false
  if (s.nNodi != null && s.nNodi !== nodi.length) return false
  if (s.nControlli != null && s.nControlli !== n) return false
  if (s.nZ != null) {
    // Il confronto fra quote consecutive lascerebbe passare una deriva graduale.
    const dislivello = s.zMax! - s.zMin!
    if (s.nZ !== n || !Number.isFinite(dislivello) || dislivello > TOLLERANZA_Z) return false
  }
  if (!xs.every(Number.isFinite) || !ys.every(Number.isFinite)) return false
  if (xs.every(x => x === xs[0]) && ys.every(y => y === ys[0])) return false
  if (pesi.length && (pesi.length !== n || !pesi.every(w => Number.isFinite(w) && w > 0))) return false
  if (nodi.length !== n + p + 1 || !nodi.every(Number.isFinite) || nodi[p]! >= nodi[n]!) return false
  for (let i = 1; i < nodi.length; i++) {
    if (nodi[i]! < nodi[i - 1]!) return false
    if (i > p && i <= n && nodi[i] === nodi[i - p]) return false
  }
  return 1 + (n - p) * passiPerTratto(p) <= DXF_MAX_PUNTI_POLILINEE
}

/** De Boor in coordinate omogenee: i pesi non unitari contano anche per le lunghezze. */
function spline(e: DxfEnt, { nodi, pesi }: DatiSpline): DxfPt[] {
  const p = e.flag2, xs = e.xs!, ys = e.ys!
  const x: number[] = [], y: number[] = [], w: number[] = []
  const punti: DxfPt[] = []
  function punto(k: number, u: number): DxfPt {
    for (let j = 0; j <= p; j++) {
      const q = k - p + j
      w[j] = pesi[q] ?? 1
      x[j] = xs[q]! * w[j]!
      y[j] = ys[q]! * w[j]!
    }
    for (let r = 1; r <= p; r++) {
      for (let j = p; j >= r; j--) {
        const q = k - p + j
        const t = (u - nodi[q]!) / (nodi[q + p + 1 - r]! - nodi[q]!)
        x[j] = (1 - t) * x[j - 1]! + t * x[j]!
        y[j] = (1 - t) * y[j - 1]! + t * y[j]!
        w[j] = (1 - t) * w[j - 1]! + t * w[j]!
      }
    }
    return { x: x[p]! / w[p]!, y: y[p]! / w[p]! }
  }

  // Un passo uniforme nei nodi può perdere una curva intera se i pesi
  // differiscono molto. Si dimezza l’intervallo dove la corda è corta
  // rispetto ai due tratti, riservando sempre spazio per arrivare in fondo.
  const passi = passiPerTratto(p)
  let extra = DXF_MAX_PUNTI_POLILINEE - 1 - (xs.length - p) * passi
  const dist = (a: DxfPt, b: DxfPt): number => Math.hypot(a.x - b.x, a.y - b.y)
  function aggiungi(k: number, a: number, b: number, fine: DxfPt, livello: number): void {
    if (p > 1 && extra > 0 && livello < 16) {
      const inizio = punti[punti.length - 1]!
      const m = (a + b) / 2, centro = punto(k, m)
      const sx = dist(inizio, centro), dx = dist(centro, fine)
      const curva = sx + dx > dist(inizio, fine) * 1.0002
      const sbilanciata = Math.max(sx, dx) > 4 * Math.min(sx, dx)
      if (m > a && m < b && (curva || sbilanciata)) {
        extra--
        aggiungi(k, a, m, centro, livello + 1)
        aggiungi(k, m, b, fine, livello + 1)
        return
      }
    }
    punti.push(fine)
  }
  for (let k = p; k < xs.length; k++) {
    const a = nodi[k]!, b = nodi[k + 1]!
    if (a === b) continue
    if (!punti.length) punti.push(punto(k, a))
    let u = a
    for (let i = 1; i <= passi; i++) {
      const v = i === passi ? b : a + (b - a) * i / passi
      aggiungi(k, u, v, punto(k, v), 0)
      u = v
    }
  }
  return punti
}

/** Punti in coordinate DXF, prima della matrice di blocco e del ribaltamento della Y. */
export function curvaPoly(e: DxfEnt): { punti: DxfPt[]; chiusa: boolean } {
  // Per le spline conta il flag DXF: anche un percorso aperto può tornare all’inizio.
  if (e.spline) return { punti: spline(e, e.spline), chiusa: false }

  // Il vettore 11/21 è relativo al centro. Il semiasse minore è la sua
  // perpendicolare, orientata dalla normale e scalata dal rapporto 40.
  const delta = e.a2 - e.a1
  const chiusa = giroIntero(delta)
  const arco = chiusa ? GIRO : delta < 0 ? delta + GIRO : delta
  const n = Math.max(2, Math.ceil(144 * arco / GIRO))
  const punti: DxfPt[] = []
  for (let i = 0; i < (chiusa ? n : n + 1); i++) {
    const t = e.a1 + arco * i / n
    const c = Math.cos(t), s = Math.sin(t) * e.h * e.ez
    punti.push({ x: e.x + e.x2 * c - e.y2 * s, y: e.y + e.y2 * c + e.x2 * s })
  }
  return { punti, chiusa }
}
