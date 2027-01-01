/**
 * L'AGGANCIO ALLE LINEE DEL DISEGNO. In un PDF vettoriale, esportato dal CAD, le
 * linee ci sono: qui si leggono i loro estremi dall'elenco di istruzioni di pdf.js
 * (`getOperatorList()`), e si trova il più vicino al mouse. Una scansione è una
 * sola immagine: non dà punti, e il visore lavora come senza aggancio.
 *
 * Si tengono solo i tracciati che si vedono: disegnati o riempiti (non i ritagli), sui
 * livelli accesi, dentro la pagina. Di una curva valgono gli estremi.
 *
 * I punti sono quelli di tavole.ts: punti PDF della pagina come si vede, cioè il
 * viewport di pdf.js a scala 1. Gli estremi stanno in una griglia di caselle, così con
 * decine di migliaia di linee si guardano solo quelli attorno al mouse.
 *
 * Modulo PURO: la tabella dei codici (`pdfjsLib.OPS`) la passa chi chiama.
 */
import type { PuntoPdf } from './tavole'

export type Matrice = readonly number[]
export interface Istruzioni { fnArray: ArrayLike<number>; argsArray: ArrayLike<unknown> }
export type Codici = Readonly<Record<string, number>>

/** Oltre, la pagina non è un disegno da misurare ma un retino esploso: ci si ferma qui. */
export const MASSIMO_ESTREMI = 1_500_000

const per = (a: Matrice, b: Matrice): number[] => [
  a[0]! * b[0]! + a[2]! * b[1]!, a[1]! * b[0]! + a[3]! * b[1]!,
  a[0]! * b[2]! + a[2]! * b[3]!, a[1]! * b[2]! + a[3]! * b[3]!,
  a[0]! * b[4]! + a[2]! * b[5]! + a[4]!, a[1]! * b[4]! + a[3]! * b[5]! + a[5]!,
]
const sei = (x: unknown): x is ArrayLike<number> => !!x && typeof x === 'object' && (x as ArrayLike<number>).length === 6

/**
 * Gli estremi delle linee di una pagina, come x, y, x, y…
 * `base` è la matrice del viewport a scala 1; `visibile` dice se un livello è acceso.
 */
export function estremiDellaPagina(ist: Istruzioni, OPS: Codici, base: Matrice, pagina: { w: number; h: number }, visibile: (gruppo: unknown) => boolean = () => true): number[] {
  const DISEGNA = new Set(['stroke', 'closeStroke', 'fill', 'eoFill', 'fillStroke', 'eoFillStroke', 'closeFillStroke', 'closeEOFillStroke'].map((k) => OPS[k]))
  const out: number[] = []
  let m: number[] = [...base].map(Number)
  const pila: number[][] = []
  const livelli: boolean[] = []
  let spenti = 0, note = 0
  let attesa: number[] = []
  const metti = (x: number, y: number): void => {
    const X = m[0]! * x + m[2]! * y + m[4]!, Y = m[1]! * x + m[3]! * y + m[5]!
    if (X >= -1 && Y >= -1 && X <= pagina.w + 1 && Y <= pagina.h + 1) attesa.push(X, Y)
  }
  const tracciato = (ops: ArrayLike<number>, c: ArrayLike<number>): void => {
    let k = 0
    for (let i = 0; i < ops.length; i++) {
      const o = ops[i]
      if (o === OPS.moveTo || o === OPS.lineTo) { metti(c[k]!, c[k + 1]!); k += 2 }
      else if (o === OPS.curveTo) { metti(c[k + 4]!, c[k + 5]!); k += 6 }
      else if (o === OPS.curveTo2 || o === OPS.curveTo3) { metti(c[k + 2]!, c[k + 3]!); k += 4 }
      else if (o === OPS.rectangle) {
        const x = c[k]!, y = c[k + 1]!, w = c[k + 2]!, h = c[k + 3]!; k += 4
        metti(x, y); metti(x + w, y); metti(x + w, y + h); metti(x, y + h)
      }
    }
  }
  for (let i = 0; i < ist.fnArray.length; i++) {
    const f = ist.fnArray[i]!, a = ist.argsArray[i] as unknown[] | null
    // le note aggiunte sul PDF (timbri, commenti) non sono il disegno
    if (f === OPS.beginAnnotation) { note++; continue }
    if (f === OPS.endAnnotation) { note = Math.max(0, note - 1); continue }
    if (note) continue
    if (f === OPS.save || f === OPS.beginGroup) pila.push(m)
    else if (f === OPS.restore || f === OPS.endGroup || f === OPS.paintFormXObjectEnd) m = pila.pop() ?? m
    else if (f === OPS.transform) { if (sei(a)) m = per(m, a as unknown as number[]) }
    else if (f === OPS.paintFormXObjectBegin) { pila.push(m); if (sei(a?.[0])) m = per(m, a![0] as number[]) }
    else if (f === OPS.beginMarkedContent || f === OPS.beginMarkedContentProps) {
      const acceso = f !== OPS.beginMarkedContentProps || a?.[0] !== 'OC' || visibile(a[1])
      livelli.push(acceso); if (!acceso) spenti++
    } else if (f === OPS.endMarkedContent) { if (livelli.pop() === false) spenti-- }
    else if (f === OPS.constructPath) { if (a) tracciato(a[0] as number[], a[1] as number[]) }
    else if (DISEGNA.has(f)) {
      if (!spenti) for (const x of attesa) out.push(x)
      attesa = []
      if (out.length >= MASSIMO_ESTREMI * 2) break
    } else if (f === OPS.endPath) attesa = []
  }
  return out
}

/** Gli estremi ordinati per casella: `inizio[c]`…`inizio[c + 1]` sono quelli della casella c. */
export interface IndicePunti { x: Float32Array; y: Float32Array; inizio: Uint32Array; passo: number; colonne: number; righe: number; n: number }

export function indicePunti(xy: ArrayLike<number>, pagina: { w: number; h: number }): IndicePunti | null {
  const n = xy.length >> 1
  if (!n) return null
  // una manciata di punti per casella, quale che sia il disegno
  const passo = Math.max(1, Math.sqrt((Math.max(1, pagina.w) * Math.max(1, pagina.h) * 4) / n))
  const colonne = Math.max(1, Math.ceil(pagina.w / passo)), righe = Math.max(1, Math.ceil(pagina.h / passo))
  const casella = (i: number): number => fra(Math.floor(xy[i * 2]! / passo), colonne) + fra(Math.floor(xy[i * 2 + 1]! / passo), righe) * colonne
  const inizio = new Uint32Array(colonne * righe + 1)
  for (let i = 0; i < n; i++) inizio[casella(i) + 1]!++
  for (let c = 0; c < colonne * righe; c++) inizio[c + 1]! += inizio[c]!
  const posto = inizio.slice(), x = new Float32Array(n), y = new Float32Array(n)
  for (let i = 0; i < n; i++) { const k = posto[casella(i)]!++; x[k] = xy[i * 2]!; y[k] = xy[i * 2 + 1]! }
  return { x, y, inizio, passo, colonne, righe, n }
}
const fra = (v: number, n: number): number => Math.max(0, Math.min(n - 1, v))

/** L'estremo più vicino a un punto, entro `tol`; null se non ce n'è. */
export function estremoVicino(ix: IndicePunti | null, p: PuntoPdf, tol: number): PuntoPdf | null {
  if (!ix || !(tol > 0)) return null
  const col = (v: number): number => fra(Math.floor(v / ix.passo), ix.colonne), rig = (v: number): number => fra(Math.floor(v / ix.passo), ix.righe)
  let meglio = tol * tol, k = -1
  for (let r = rig(p[1] - tol); r <= rig(p[1] + tol); r++) {
    for (let i = ix.inizio[r * ix.colonne + col(p[0] - tol)]!, fine = ix.inizio[r * ix.colonne + col(p[0] + tol) + 1]!; i < fine; i++) {
      const dx = ix.x[i]! - p[0], dy = ix.y[i]! - p[1], d = dx * dx + dy * dy
      if (d < meglio) { meglio = d; k = i }
    }
  }
  return k < 0 ? null : [ix.x[k]!, ix.y[k]!]
}
