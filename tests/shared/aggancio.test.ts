import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { estremiDellaPagina, estremoVicino, indicePunti, type Codici, type Istruzioni } from '../../src/shared/tavole/aggancio'

/** L'AGGANCIO ALLE LINEE DI UN PDF (issue 18 della community): le istruzioni sono quelle del pdf.js che Quadra usa davvero. */
const require = createRequire(import.meta.url)
const pdfjs = require(resolve(__dirname, '../../vendor/pdf.min.js')) as { OPS: Codici }
const O = pdfjs.OPS as Record<string, number>
const PAG = { w: 200, h: 100 }
/** Il viewport a scala 1 di una pagina alta 100: la y del PDF va in su, quella a schermo in giù. */
const BASE = [1, 0, 0, -1, 0, 100]
const ist = (...righe: [number, unknown?][]): Istruzioni => ({ fnArray: righe.map((r) => r[0]), argsArray: righe.map((r) => r[1] ?? null) })
const linea = (x1: number, y1: number, x2: number, y2: number): [number, unknown] => [O.constructPath!, [[O.moveTo, O.lineTo], [x1, y1, x2, y2], []]]
const leggi = (i: Istruzioni, vis?: (g: unknown) => boolean): number[] => estremiDellaPagina(i, pdfjs.OPS, BASE, PAG, vis)

describe('gli estremi delle linee', () => {
  it('una linea disegnata dà i suoi due capi, nelle coordinate della pagina come si vede', () => {
    expect(leggi(ist(linea(10, 20, 50, 20), [O.stroke!]))).toEqual([10, 80, 50, 80])
  })
  it('seguono trasformazioni, salvataggi e blocchi (form XObject)', () => {
    const i = ist([O.save!], [O.transform!, [2, 0, 0, 2, 10, 0]], linea(0, 0, 5, 5), [O.stroke!], [O.restore!],
      [O.paintFormXObjectBegin!, [[1, 0, 0, 1, 100, 0], null]], linea(0, 0, 1, 0), [O.stroke!], [O.paintFormXObjectEnd!], linea(0, 0, 1, 0), [O.stroke!])
    expect(leggi(i)).toEqual([10, 100, 20, 90, 100, 100, 101, 100, 0, 100, 1, 100])
  })
  it('rettangoli: quattro vertici; curve: solo gli estremi', () => {
    expect(leggi(ist([O.constructPath!, [[O.rectangle], [10, 10, 20, 30], []]], [O.fill!]))).toHaveLength(8)
    expect(leggi(ist([O.constructPath!, [[O.moveTo, O.curveTo, O.curveTo2, O.curveTo3], [0, 0, 1, 1, 2, 2, 30, 0, 4, 4, 60, 0, 5, 5, 90, 0], []]], [O.stroke!]))).toEqual([0, 100, 30, 100, 60, 100, 90, 100])
  })
  it('non contano ritagli, livelli spenti, note e quel che sta fuori dalla pagina', () => {
    const i = ist(linea(0, 0, 9, 9), [O.clip!], [O.endPath!],
      [O.beginMarkedContentProps!, ['OC', { id: 'spento' }]], linea(1, 1, 2, 2), [O.stroke!], [O.endMarkedContent!],
      [O.beginAnnotation!, []], linea(3, 3, 4, 4), [O.stroke!], [O.endAnnotation!],
      linea(5, 50, 900, 50), [O.stroke!])
    expect(leggi(i, (g) => (g as { id: string }).id !== 'spento')).toEqual([5, 50])
  })
  it('una scansione non dà punti, e l\'aggancio non fa niente', () => {
    const p = leggi(ist([O.save!], [O.transform!, [200, 0, 0, 100, 0, 0]], [O.paintImageXObject!, ['img', 1, 1]], [O.restore!]))
    expect(p).toEqual([])
    expect(indicePunti(p, PAG)).toBeNull()
    expect(estremoVicino(null, [1, 1], 7)).toBeNull()
  })
})

describe('il punto vicino', () => {
  const ix = indicePunti([10, 10, 14, 10, 199.9, 99.9, 0, 0], PAG)
  it('è il più vicino entro la distanza, o nessuno', () => {
    expect(estremoVicino(ix, [11, 10], 7)).toEqual([10, 10])
    expect(estremoVicino(ix, [13, 10], 7)).toEqual([14, 10])
    expect(estremoVicino(ix, [60, 60], 7)).toBeNull()
    expect(estremoVicino(ix, [-3, -3], 7)).toEqual([0, 0])
  })
  it('dà lo stesso punto di una ricerca fatta su tutti, con 60.000 linee, e resta svelto', () => {
    let s = 7
    const caso = (): number => (s = (s * 16807) % 2147483647) / 2147483647
    const w = 3370, h = 2384, xy = Array.from({ length: 240_000 }, (_, i) => Math.fround(caso() * (i % 2 ? h : w)))
    const grande = indicePunti(xy, { w, h })!
    for (let k = 0; k < 40; k++) {
      const p: [number, number] = [caso() * w, caso() * h]
      let d = 7, atteso: [number, number] | null = null
      for (let i = 0; i < xy.length; i += 2) { const q = Math.hypot(xy[i]! - p[0], xy[i + 1]! - p[1]); if (q < d) { d = q; atteso = [xy[i]!, xy[i + 1]!] } }
      expect(estremoVicino(grande, p, 7)).toEqual(atteso)
    }
    const t0 = performance.now()
    for (let k = 0; k < 1000; k++) estremoVicino(grande, [caso() * w, caso() * h], 30)
    expect(performance.now() - t0).toBeLessThan(500) // mille movimenti del mouse
  })
})
