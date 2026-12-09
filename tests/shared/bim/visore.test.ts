/**
 * VISORE 3D, la parte pura: dalla geometria del file (entità #id) all'elemento
 * del modello, e per ogni pezzo lo stato del computo, la visibilità con i
 * filtri e la chiave che il clic spunta. File inventato, nessun dato reale.
 */
import { describe, it, expect } from 'vitest'
import { leggiIfc, type MappaGeometria } from '../../../src/shared/bim/ifc'
import { descriviPezzo, indiceElementi, pezzoVisore, type FiltriVisore } from '../../../src/shared/bim/visore'

const G = 'AAAAAAAA-1111-2222-3333-444444444444'
const IFC = `ISO-10303-21;
HEADER;FILE_DESCRIPTION((''),'2;1');FILE_NAME('prova.ifc','',(''),(''),'','','');FILE_SCHEMA(('IFC4'));ENDSEC;
DATA;
#1=IFCBUILDINGSTOREY('st1',$,'Piano Terra',$,$,$,$,$,.ELEMENT.,0.);
#2=IFCBUILDINGSTOREY('st2',$,'Piano Primo',$,$,$,$,$,.ELEMENT.,3.);
#10=IFCWALL('w1',$,'M001',$,$,$,$,'${G}');
#11=IFCBUILDINGELEMENTPART('p1',$,'Parte',$,$,$,$,$);
#12=IFCBUILDINGELEMENTPART('p2',$,'Parte',$,$,$,$,$);
#13=IFCMATERIAL('Laterizio');
#14=IFCMATERIAL('Intonaco');
#15=IFCRELASSOCIATESMATERIAL('r1',$,$,$,(#11),#13);
#16=IFCRELASSOCIATESMATERIAL('r2',$,$,$,(#12),#14);
#17=IFCRELAGGREGATES('r3',$,$,$,#10,(#11,#12));
#20=IFCSTAIR('s1',$,'SC01',$,$,$,$,$);
#21=IFCSTAIRFLIGHT('f1',$,'Rampa',$,$,$,$,$);
#22=IFCRELAGGREGATES('r4',$,$,$,#20,(#21));
#30=IFCDOOR('d1',$,'P001',$,$,$,$,'BBBBBBBB-1111-2222-3333-444444444444',2.1,0.9);
#40=IFCRELCONTAINEDINSPATIALSTRUCTURE('r5',$,$,$,(#10,#30),#1);
#41=IFCRELCONTAINEDINSPATIALSTRUCTURE('r6',$,$,$,(#20),#2);
#50=IFCSITE('site',$,'Terreno',$,$,$,$,$,.ELEMENT.,$,$,$,$,$);
ENDSEC;
END-ISO-10303-21;
`

const mappa: MappaGeometria = new Map()
const m = leggiIfc(IFC, 'prova.ifc', mappa)
const el = indiceElementi(m)
const muro = m.elementi.find((e) => e.id === 'M001')!
const porta = m.elementi.find((e) => e.id === 'P001')!
const scala = m.elementi.find((e) => e.id === 'SC01')!
const nessunFiltro: FiltriVisore = { piano: '', categoria: '', soloNonComputati: false }

describe('mappa della geometria', () => {
  it('ogni elemento porta a sé, con lo stesso GUID della lettura', () => {
    expect(mappa.get(10)).toEqual({ guid: G })
    expect(mappa.get(30)).toEqual({ guid: porta.guid })
    expect(porta.guid).toBe('BBBBBBBB-1111-2222-3333-444444444444')
  })
  it('le parti di un elemento composto portano al loro strato', () => {
    expect(muro.strati.map((s) => s.chiave)).toEqual(['Laterizio#1', 'Intonaco#1'])
    expect(mappa.get(11)).toEqual({ guid: G, strato: 'Laterizio#1' })
    expect(mappa.get(12)).toEqual({ guid: G, strato: 'Intonaco#1' })
  })
  it('i pezzi di un assieme (la rampa della scala) portano all\'assieme', () => {
    expect(mappa.get(21)).toEqual({ guid: scala.guid })
  })
  it('quello che non è da computo non c\'è', () => {
    expect(mappa.has(50)).toBe(false)
    expect(mappa.has(1)).toBe(false)
  })
  it('senza mappa la lettura è la stessa', () => {
    expect(leggiIfc(IFC, 'prova.ifc').elementi.map((e) => e.guid)).toEqual(m.elementi.map((e) => e.guid))
  })
})

describe('stato dei pezzi', () => {
  const vuoto = new Map<string, Set<string>>()
  it('niente computo, niente scelte: tutto da computare, il clic spunta l\'elemento', () => {
    const p = pezzoVisore(mappa.get(30), el, vuoto, new Set(), nessunFiltro, 'elementi')
    expect(p).toEqual({ stato: 'da computare', visibile: true, chiave: `${porta.guid}|` })
  })
  it('una parte: in «materiali» il clic spunta lo strato, in «elementi» il muro', () => {
    expect(pezzoVisore(mappa.get(11), el, vuoto, new Set(), nessunFiltro, 'materiali').chiave).toBe(`${G}|Laterizio#1`)
    expect(pezzoVisore(mappa.get(11), el, vuoto, new Set(), nessunFiltro, 'elementi').chiave).toBe(`${G}|`)
  })
  it('computato per strato: la parte misurata è computata, l\'altra no, il muro in parte', () => {
    const mis = new Map([[`${G}|Laterizio#1`, new Set(['A.01'])]])
    expect(pezzoVisore(mappa.get(11), el, mis, new Set(), nessunFiltro, 'materiali').stato).toBe('computato')
    expect(pezzoVisore(mappa.get(12), el, mis, new Set(), nessunFiltro, 'materiali').stato).toBe('da computare')
    expect(pezzoVisore(mappa.get(10), el, mis, new Set(), nessunFiltro, 'materiali').stato).toBe('parziale')
  })
  it('l\'elemento misurato intero fa computate anche le sue parti', () => {
    const mis = new Map([[`${G}|`, new Set(['A.02'])]])
    expect(pezzoVisore(mappa.get(12), el, mis, new Set(), nessunFiltro, 'materiali').stato).toBe('computato')
  })
  it('scelto vince sullo stato: l\'elemento, o lo strato', () => {
    expect(pezzoVisore(mappa.get(11), el, vuoto, new Set([`${G}|`]), nessunFiltro, 'materiali').stato).toBe('scelto')
    expect(pezzoVisore(mappa.get(11), el, vuoto, new Set([`${G}|Laterizio#1`]), nessunFiltro, 'materiali').stato).toBe('scelto')
    expect(pezzoVisore(mappa.get(12), el, vuoto, new Set([`${G}|Laterizio#1`]), nessunFiltro, 'materiali').stato).toBe('da computare')
    // l'elemento senza parti disegnate si accende se è scelto uno dei suoi strati
    expect(pezzoVisore(mappa.get(10), el, vuoto, new Set([`${G}|Intonaco#1`]), nessunFiltro, 'materiali').stato).toBe('scelto')
  })
  it('i filtri della pagina: piano, tipo, solo non computati, isola', () => {
    expect(pezzoVisore(mappa.get(21), el, vuoto, new Set(), { ...nessunFiltro, piano: 'Piano Terra' }, 'elementi').visibile).toBe(false)
    expect(pezzoVisore(mappa.get(30), el, vuoto, new Set(), { ...nessunFiltro, piano: 'Piano Terra' }, 'elementi').visibile).toBe(true)
    expect(pezzoVisore(mappa.get(30), el, vuoto, new Set(), { ...nessunFiltro, categoria: 'muro' }, 'elementi').visibile).toBe(false)
    const mis = new Map([[`${porta.guid}|`, new Set(['B.01'])]])
    expect(pezzoVisore(mappa.get(30), el, mis, new Set(), { ...nessunFiltro, soloNonComputati: true }, 'elementi').visibile).toBe(false)
    const sel = new Set([`${porta.guid}|`])
    expect(pezzoVisore(mappa.get(30), el, vuoto, sel, { ...nessunFiltro, isola: true }, 'elementi').visibile).toBe(true)
    expect(pezzoVisore(mappa.get(10), el, vuoto, sel, { ...nessunFiltro, isola: true }, 'elementi').visibile).toBe(false)
  })
  it('fuori dal modello: contesto senza filtri, nascosto con i filtri, nessun clic', () => {
    expect(pezzoVisore(undefined, el, vuoto, new Set(), nessunFiltro, 'elementi')).toEqual({ stato: 'fuori', visibile: true })
    expect(pezzoVisore({ guid: 'non-ce' }, el, vuoto, new Set(), { ...nessunFiltro, piano: 'Piano Terra' }, 'elementi').visibile).toBe(false)
  })
})

describe('cartellino', () => {
  it('che cos\'è, dove sta, lo strato e le voci', () => {
    const mis = new Map([[`${G}|Laterizio#1`, new Set(['A.01'])]])
    const d = descriviPezzo(mappa.get(11), el, mis)
    expect(d.titolo).toBe('M001')
    expect(d.righe).toContain('Piano Terra')
    expect(d.righe).toContain('strato: Laterizio')
    expect(d.righe).toContain('voci: A.01')
    expect(descriviPezzo(mappa.get(12), el, mis).righe).toContain('nessuna voce')
    expect(descriviPezzo(undefined, el, mis).titolo).toBe('Fuori dal modello')
  })
})
