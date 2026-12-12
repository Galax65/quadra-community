import { describe, it, expect } from 'vitest'
import { misureDaDxf, misureDaGruppi, tavolaDaDxf, unitaProbabili } from '../../src/shared/tavole/dxf'
import { perimetroMisura, righeDaMisure, valoreMisura, descrizioneRiga } from '../../src/shared/tavole/tavole'

/**
 * LE MISURE DA DXF: un disegno di fantasia, scritto qui, in millimetri: due
 * stanze chiuse, i muri in asse come linee e una polilinea aperta, tre porte.
 */
const coppie = (...c: (string | number)[]): string => c.map(String).join('\n')
const linea = (layer: string, x1: number, y1: number, x2: number, y2: number): string => coppie(0, 'LINE', 8, layer, 10, x1, 20, y1, 11, x2, 21, y2)
const poli = (layer: string, chiusa: boolean, pts: [number, number][], bulges: number[] = []): string =>
  coppie(0, 'LWPOLYLINE', 8, layer, 90, pts.length, 70, chiusa ? 1 : 0, ...pts.flatMap(([x, y], i) => [10, x, 20, y, ...(bulges[i] ? [42, bulges[i]!] : [])]))
const blocco = (layer: string, nome: string, x: number, y: number): string => coppie(0, 'INSERT', 8, layer, 2, nome, 10, x, 20, y)
const dxf = (unita: number | null, ...ent: string[]): string => coppie(
  0, 'SECTION', 2, 'HEADER', ...(unita ? [9, '$INSUNITS', 70, unita] : []), 0, 'ENDSEC',
  0, 'SECTION', 2, 'ENTITIES', ...ent, 0, 'ENDSEC', 0, 'EOF',
)

const PROVA = dxf(4,
  poli('STANZE', true, [[0, 0], [4000, 0], [4000, 5000], [0, 5000]]),
  poli('STANZE', true, [[5000, 0], [8000, 0], [8000, 3000], [5000, 3000]]),
  linea('MURI', 0, 0, 8000, 0),
  linea('MURI', 0, 5000, 4000, 5000),
  poli('MURI', false, [[8000, 0], [8000, 3000], [5000, 3000]]),
  blocco('PORTE', 'PORTA 80', 100, 100),
  blocco('PORTE', 'PORTA 80', 200, 100),
  blocco('PORTE', 'PORTA 90', 300, 100),
)

describe('le misure da un DXF', () => {
  it('per layer: aree delle polilinee chiuse, lunghezze di linee e polilinee aperte, blocchi per nome', () => {
    const l = misureDaDxf(PROVA)
    expect(l.unitaPerMetro).toBe(1000)
    const g = Object.fromEntries(l.gruppi.map((x) => [x.chiave, x]))
    expect(g['area|STANZE']!.pezzi).toHaveLength(2)
    expect(g['area|STANZE']!.totale).toBeCloseTo(4000 * 5000 + 3000 * 3000)
    expect(g['lunghezza|MURI']!.totale).toBeCloseTo(8000 + 4000 + 3000 + 3000)
    expect(g['conteggio|PORTE|PORTA 80']!.totale).toBe(2)
    expect(g['conteggio|PORTE|PORTA 90']!.totale).toBe(1)
  })

  it('una misura per gruppo: metri e metri quadri dalla scala delle unità', () => {
    const l = misureDaDxf(PROVA)
    let n = 0
    const misure = misureDaGruppi(l.gruppi, false, () => `m${++n}`)
    const t = tavolaDaDxf({ id: 't1', nome: 'Pianta di prova.dxf', impronta: 'x', byte: 1 }, misure, l.unitaPerMetro!, true)
    const per = (nome: string) => misure.find((m) => m.nome === nome)!
    expect(valoreMisura(t, per('STANZE · aree'))).toBe(29)
    expect(perimetroMisura(t, per('STANZE · aree'))).toBe(18 + 12)
    expect(valoreMisura(t, per('MURI · lunghezze'))).toBe(18)
    expect(valoreMisura(t, per('PORTA 80 (PORTE)'))).toBe(2)
    expect(descrizioneRiga(t, per('STANZE · aree'))).toBe('Pianta di prova · STANZE · aree')
    const { righe } = righeDaMisure(t, [per('STANZE · aree')], { k: 1 })
    expect(righe[0]!.quantita).toBe(29)
  })

  it('una misura per pezzo: ogni stanza la sua riga', () => {
    const l = misureDaDxf(PROVA)
    let n = 0
    const misure = misureDaGruppi(l.gruppi.filter((g) => g.chiave === 'area|STANZE'), true, () => `m${++n}`)
    const t = tavolaDaDxf({ id: 't1', nome: 'p.dxf', impronta: 'x', byte: 1 }, misure, 1000, true)
    expect(misure.map((m) => m.nome)).toEqual(['STANZE A1', 'STANZE A2'])
    expect(misure.map((m) => valoreMisura(t, m))).toEqual([20, 9])
  })

  it('gli archi delle polilinee (bulge) si misurano come archi, non come corde', () => {
    // mezza circonferenza di raggio 1000 mm: bulge 1 fra (0,0) e (2000,0)
    const l = misureDaDxf(dxf(4, poli('TUBI', false, [[0, 0], [2000, 0]], [1])))
    const g = l.gruppi[0]!
    expect(g.totale / 1000).toBeCloseTo(Math.PI, 1)
  })

  it('senza unità nel file si stimano dall\'ingombro; quote e retini si dicono saltati', () => {
    const l = misureDaDxf(dxf(null, linea('A', 0, 0, 12000, 0), coppie(0, 'HATCH', 8, 'R')))
    expect(l.unitaPerMetro).toBeNull()
    expect(unitaProbabili(l.bbox)).toBe(1000)
    expect(unitaProbabili({ minX: 0, minY: 0, maxX: 15, maxY: 10 })).toBe(1)
    expect(l.saltate.HATCH).toBe(1)
  })
})
