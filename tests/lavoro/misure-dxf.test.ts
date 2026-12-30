import { describe, it, expect } from 'vitest'
import { dxfToScene } from '../../src/shared/dxf/scene'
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
  it('un’ellisse ruotata dà l’area, con errore relativo sotto lo 0,05%', () => {
    // (0,4) è il semiasse relativo al centro, non un estremo in coordinate assolute.
    const testo = dxf(6, coppie(0, 'ELLIPSE', 8, 'PRATO', 10, 10, 20, 20, 11, 0, 21, 4, 40, 0.5, 41, 0, 42, 2 * Math.PI))
    const l = misureDaDxf(testo)
    expect(l.gruppi).toHaveLength(1)
    const g = l.gruppi[0]!
    expect(g.tipo).toBe('area')
    expect(Math.abs(g.totale / (8 * Math.PI) - 1)).toBeLessThan(0.0005)
    expect(g.pezzi[0]![0]).toEqual([10, -24])
    expect(l.bbox).toEqual({ minX: 8, maxX: 12, minY: -24, maxY: -16 })
    const scena = dxfToScene(testo)
    expect(scena.bbox).toEqual(l.bbox)
    expect(scena.stats.segmenti).toBe(g.pezzi[0]!.length)
    expect(l.saltate).toEqual({})
  })

  it.each([[0, 6.2831853], [0, 6.283185], [0, 6.283186], [-3.141593, 3.141593]])(
    'un giro arrotondato da %s a %s resta un’area anche in anteprima', (inizio, fine) => {
      const testo = dxf(6, coppie(0, 'ELLIPSE', 10, 0, 20, 0, 11, 4, 21, 0, 40, 0.5, 41, inizio, 42, fine))
      const l = misureDaDxf(testo)
      expect(l.saltate).toEqual({})
      const g = l.gruppi[0]!
      expect(g.tipo).toBe('area')
      expect(Math.abs(g.totale / (8 * Math.PI) - 1)).toBeLessThan(0.0005)
      expect(g.pezzi[0]).toHaveLength(144)
      expect(dxfToScene(testo).stats.segmenti).toBe(144)
    })

  it('fuori tolleranza il giro incompleto resta un arco e quello in eccesso si scarta', () => {
    const ellisse = (fine: number) => coppie(0, 'ELLIPSE', 10, 0, 20, 0, 11, 4, 21, 0, 40, 0.5, 41, 0, 42, fine)
    const l = misureDaDxf(dxf(6, ellisse(2 * Math.PI - 2e-5), ellisse(2 * Math.PI + 2e-5)))
    expect(l.gruppi).toHaveLength(1)
    expect(l.gruppi[0]!.tipo).toBe('lunghezza')
    expect(l.saltate).toEqual({ ELLIPSE: 1 })
  })

  it('un arco d’ellisse attraversa lo zero e rispetta la normale anche se il parametro finale è 0', () => {
    // Un quarto dell’ellisse di semiassi 4 e 2, integrale della velocità, tolleranza 0,1%.
    const l = misureDaDxf(dxf(6, coppie(0, 'ELLIPSE', 8, 'VIA', 10, 0, 20, 0, 11, 4, 21, 0,
      40, 0.5, 41, 1.5 * Math.PI, 42, 0, 230, -1)))
    const g = l.gruppi[0]!
    expect(g.tipo).toBe('lunghezza')
    expect(Math.abs(g.totale / 4.84422411027 - 1)).toBeLessThan(0.001)
    expect(g.pezzi[0]![0]![1]).toBeCloseTo(-2, 8)
    expect(g.pezzi[0]!.at(-1)![0]).toBeCloseTo(4, 8)
  })

  it('una spline razionale descrive un quarto di circonferenza entro lo 0,1%, non il poligono di controllo', () => {
    const testo = dxf(6, coppie(0, 'SPLINE', 8, 'CORDOLO', 70, 12, 71, 2, 72, 6, 73, 3, 74, 0,
      42, 1e-7, 40, 0, 40, 0, 40, 0, 40, 1, 40, 1, 40, 1,
      41, 1, 10, 4, 20, 0, 30, 3, 41, Math.SQRT1_2, 10, 4, 20, 4, 30, 3, 41, 1, 10, 0, 20, 4, 30, 3))
    const l = misureDaDxf(testo)
    const g = l.gruppi[0]!
    expect(g.tipo).toBe('lunghezza')
    expect(Math.abs(g.totale / (2 * Math.PI) - 1)).toBeLessThan(0.001)
    expect(g.pezzi[0]![0]![0]).toBe(4)
    expect(g.pezzi[0]!.at(-1)).toEqual([0, -4])
    const scena = dxfToScene(testo)
    expect(scena.stats.segmenti).toBe(g.pezzi[0]!.length - 1)
    expect(scena.bbox).toEqual(l.bbox)
  })

  it('non perde il tratto più curvo se i pesi cambiano la parametrizzazione', () => {
    // Stesso quarto di cerchio: pesi moltiplicati per 1, 100, 100².
    // Circa metà dell’arco è nel primo centesimo dell’intervallo dei nodi.
    const l = misureDaDxf(dxf(6, coppie(0, 'SPLINE', 8, 'CORDOLO', 70, 12, 71, 2, 72, 6, 73, 3,
      40, 0, 40, 0, 40, 0, 40, 1, 40, 1, 40, 1,
      41, 1, 10, 4, 20, 0, 41, 100 * Math.SQRT1_2, 10, 4, 20, 4, 41, 10000, 10, 0, 20, 4)))
    expect(Math.abs(l.gruppi[0]!.totale / (2 * Math.PI) - 1)).toBeLessThan(0.001)
  })

  it('i nodi interni ripetuti raccordano tratti distinti senza collegare discontinuità', () => {
    const punti = [10, 0, 20, 0, 10, 1, 20, 0, 10, 3, 20, 0, 10, 3, 20, 1, 10, 3, 20, 4]
    const sp = coppie(0, 'SPLINE', 70, 8, 71, 2, 40, 0, 40, 0, 40, 0, 40, 1, 40, 1, 40, 2, 40, 2, 40, 2, ...punti)
    const divisa = coppie(0, 'SPLINE', 70, 8, 71, 2, 40, 0, 40, 0, 40, 0, 40, 1, 40, 1, 40, 1, 40, 2, 40, 2, 40, 2,
      ...punti, 10, 3, 20, 7)
    const l = misureDaDxf(dxf(6, sp, divisa))
    expect(l.gruppi[0]!.totale).toBeCloseTo(7, 6)
    expect(l.saltate).toEqual({ SPLINE: 1 })
  })

  it('una spline lineare misura ogni tratto e ignora i punti di interpolazione e il layout', () => {
    const spezzata = coppie(0, 'SPLINE', 8, 'VIA', 70, 8, 71, 1, 72, 5, 73, 3, 74, 1,
      40, 2, 40, 2, 40, 3, 40, 7, 40, 7, 10, 0, 20, 0, 10, 3, 20, 0, 10, 3, 20, 4, 11, 99, 21, 99)
    const l = misureDaDxf(dxf(4, spezzata, coppie(spezzata, 67, 1), blocco('PORTE', 'P', 0, 0)))
    expect(l.gruppi.find(g => g.layer === 'VIA')?.totale).toBe(7)
    expect(l.gruppi.find(g => g.layer === 'PORTE')?.totale).toBe(1)
    expect(l.saltate).toEqual({})
  })

  it('dal DXF in millimetri al computo in metri e metri quadri, sullo stesso layer', () => {
    const l = misureDaDxf(dxf(4,
      coppie(0, 'ELLIPSE', 8, 'AIUOLE', 10, 0, 20, 0, 11, 3000, 21, 4000, 40, 0.4, 41, 0, 42, 2 * Math.PI),
      coppie(0, 'SPLINE', 8, 'AIUOLE', 70, 8, 71, 1, 40, 0, 40, 0, 40, 1, 40, 1, 10, 0, 20, 0, 10, 3000, 20, 4000)))
    let n = 0
    const misure = misureDaGruppi(l.gruppi, false, () => `m${++n}`)
    const t = tavolaDaDxf({ id: 't', nome: 'Aiuole.dxf', impronta: 'x', byte: 1 }, misure, l.unitaPerMetro!, true)
    const { righe } = righeDaMisure(t, misure, { k: 1 })
    expect(righe).toHaveLength(2)
    expect(Math.abs(righe[0]!.quantita / (10 * Math.PI) - 1)).toBeLessThan(0.001)
    expect(righe[1]!.quantita).toBe(5)
  })

  it('tollera il rumore in Z sui controlli della spline, ma non una deriva o una quota illeggibile', () => {
    const sp = (z: number | string) => coppie(0, 'SPLINE', 71, 1, 40, 0, 40, 0, 40, 1, 40, 2, 40, 2,
      10, 0, 20, 0, 30, 0, 10, 3, 20, 0, 30, 6e-10, 10, 3, 20, 4, 30, z)
    const l = misureDaDxf(dxf(6, sp(1e-12), sp(1.2e-9), sp('x')))
    expect(l.saltate).toEqual({ SPLINE: 2 })
    expect(l.gruppi[0]!.totale).toBe(7)
  })

  it('una spline aperta che torna all’inizio misura la lunghezza del percorso', () => {
    const l = misureDaDxf(dxf(6, coppie(0, 'SPLINE', 70, 8, 71, 1, 40, 0, 40, 0, 40, 1, 40, 2, 40, 3, 40, 3,
      10, 0, 20, 0, 10, 3, 20, 0, 10, 3, 20, 4, 10, 0, 20, 0)))
    expect(l.gruppi[0]!.tipo).toBe('lunghezza')
    expect(l.gruppi[0]!.totale).toBe(12)
  })

  it('le curve non misurabili si contano fra le saltate senza inventare tratti', () => {
    const linea = coppie(0, 'SPLINE', 71, 1, 72, 4, 73, 2, 40, 0, 40, 0, 40, 1, 40, 1, 10, 1, 20, 1, 10, 4, 20, 5)
    const ellisse = coppie(0, 'ELLIPSE', 10, 2, 20, 3, 11, 4, 21, 0, 41, 0, 42, 2 * Math.PI)
    const testo = dxf(6,
      coppie(linea, 70, 1), coppie(linea, 70, 2), coppie(linea, 41, 1, 41, -2), coppie(linea, 30, 0, 30, 1),
      coppie(0, 'SPLINE', 71, 3, 11, 0, 21, 0, 11, 3, 21, 4),
      coppie(0, 'SPLINE', 71, 1, 40, 0, 40, 1, 40, 0, 40, 1, 10, 1, 20, 1, 10, 4, 20, 5),
      coppie(linea, 30, 1), coppie(linea, 41, 2), coppie(linea, 73, 3), coppie(linea, 72, 5),
      coppie(ellisse, 40, 0), coppie(ellisse, 40, 1.1), coppie(ellisse, 40, 0.5, 31, 1))
    const l = misureDaDxf(testo)
    expect(l.gruppi).toEqual([])
    expect(l.saltate).toEqual({ ELLIPSE: 3, SPLINE: 10 })
    expect(dxfToScene(testo).stats.saltatePerTipo).toEqual(l.saltate)
  })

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
