/** VUOTO PER PIENO: superficie lorda, meno le sole aperture oltre la soglia. File inventato. */
import { describe, it, expect } from 'vitest'
import { leggiIfc } from '../../../src/shared/bim/ifc'
import {
  aggiornaDaModello, assegnazioniDaComputo, codificaAssegnazioni, daRiprendere, leggiAssegnazioni, propagaAiSimili, righeDaModello,
  type ModelloBim,
} from '../../../src/shared/bim/modello'

/** Un muro 10 × 3 con tre aperture: 1,5 (quantità sue), 2 (larghezza × altezza), 2,52 (dalla porta che la riempie). */
const ifc = (righe = '', senza: string[] = []): ModelloBim => leggiIfc(`DATA;
#1=IFCBUILDINGSTOREY('st',$,'Terra',$,$,$,$,$,.ELEMENT.,0.);
#10=IFCWALL('w1',$,'M1',$,$,$,$,$);
#11=IFCQUANTITYAREA('GrossSideArea',$,$,30.);
#12=IFCQUANTITYAREA('NetSideArea',$,$,23.98);
#13=IFCELEMENTQUANTITY('q1',$,'Qto_WallBaseQuantities',$,$,(#11,#12));
#14=IFCRELDEFINESBYPROPERTIES('r1',$,$,$,(#10),#13);
#15=IFCRELCONTAINEDINSPATIALSTRUCTURE('r2',$,$,$,(#10),#1);
#20=IFCOPENINGELEMENT('o1',$,'Foro 1',$,$,$,$,$);
#21=IFCOPENINGELEMENT('o2',$,'Foro 2',$,$,$,$,$);
#22=IFCOPENINGELEMENT('o3',$,'Foro 3',$,$,$,$,$);
#23=IFCRELVOIDSELEMENT('v1',$,$,$,#10,#20);
#24=IFCRELVOIDSELEMENT('v2',$,$,$,#10,#21);
#25=IFCRELVOIDSELEMENT('v3',$,$,$,#10,#22);
#30=IFCQUANTITYAREA('Area',$,$,1.5);
#31=IFCELEMENTQUANTITY('q2',$,'Qto_OpeningElementBaseQuantities',$,$,(#30));
#32=IFCRELDEFINESBYPROPERTIES('r3',$,$,$,(#20),#31);
#33=IFCQUANTITYLENGTH('Width',$,$,1.6);
#34=IFCQUANTITYLENGTH('Height',$,$,1.25);
#35=IFCELEMENTQUANTITY('q3',$,'Qto_OpeningElementBaseQuantities',$,$,(#33,#34));
#36=IFCRELDEFINESBYPROPERTIES('r4',$,$,$,(#21),#35);
#40=IFCDOOR('d1',$,'P1',$,$,$,$,$,2.1,1.2);
#41=IFCRELFILLSELEMENT('f1',$,$,$,#22,#40);
${righe}ENDSEC;`.split('\n').filter((r) => !senza.some((x) => r.startsWith(x))).join('\n'))

const qq = (m: ModelloBim, soglia?: number, k?: number) => righeDaModello(m, [{ guid: 'w1' }], 'superficie', { soglia, k })

describe('vuoto per pieno', () => {
  it('legge la lorda e le singole aperture', () => {
    const e = ifc().elementi.find((x) => x.guid === 'w1')!
    expect(e.lorda).toBe(30)
    expect(e.aperture).toEqual([{ guid: 'o1', nome: 'Foro 1', area: 1.5 }, { guid: 'o2', nome: 'Foro 2', area: 2 }, { guid: 'o3', nome: 'P1', area: 2.52 }])
  })
  it('sotto soglia e pari alla soglia non si deducono, sopra sì', () => {
    const { righe } = qq(ifc(), 2)
    expect(righe.map((r) => r.quantita)).toEqual([30, -2.52])
    expect(righe[0]!.descrizione).toContain('superficie lorda, si deducono le aperture oltre 2 m²')
    expect(righe[1]!.descrizione).toContain('a dedurre: P1')
    expect(qq(ifc(), 1.99).righe.map((r) => r.quantita)).toEqual([30, -2, -2.52])
    expect(qq(ifc(), 5).righe.map((r) => r.quantita)).toEqual([30])
  })
  it('senza soglia non cambia niente; con soglia zero torna la netta; il correttivo vale anche per le deduzioni', () => {
    expect(qq(ifc()).righe).toEqual([{ descrizione: 'M1 · Terra', n: 23.98, quantita: 23.98, bim: { guid: 'w1', metodo: 'superficie', col: ['n'] } }])
    expect(qq(ifc(), 0).righe.reduce((t, r) => t + r.quantita, 0)).toBeCloseTo(23.98)
    expect(qq(ifc(), 2, 2).righe.map((r) => r.quantita)).toEqual([60, -5.04])
  })
  it('se manca un dato lo dice e non stima', () => {
    const casi: [ModelloBim, RegExp][] = [
      [ifc('', ['#36=']), /superficie dell'apertura Foro 2/],
      [ifc('', ['#23=', '#24=', '#25=']), /non elenca le singole aperture/],
      [leggiIfc(`DATA;\n#10=IFCWALL('w1',$,'M1',$,$,$,$,$);\n#12=IFCQUANTITYAREA('NetSideArea',$,$,5.);\n#13=IFCELEMENTQUANTITY('q1',$,'BaseQuantities',$,$,(#12));\n#14=IFCRELDEFINESBYPROPERTIES('r1',$,$,$,(#10),#13);\nENDSEC;`), /non dà la superficie lorda/],
      [{ ...ifc(), fonte: 'archicad', elementi: ifc().elementi.map(({ lorda: _l, aperture: _a, ...e }) => e) }, /serve il file IFC/],
    ]
    for (const [m, motivo] of casi) {
      const x = qq(m, 2)
      expect(x.righe).toEqual([]); expect(x.senzaValore).toEqual([{ guid: 'w1' }]); expect(x.motivi[0]).toMatch(motivo)
    }
  })
  it('un muro senza aperture (lorda = netta) si misura; una nicchia non si deduce', () => {
    const pieno = ifc('', ['#23=', '#24=', '#25='])
    pieno.elementi.find((e) => e.guid === 'w1')!.q.superficie = 30
    expect(qq(pieno, 2).righe.map((r) => r.quantita)).toEqual([30])
    const m = ifc("#50=IFCOPENINGELEMENT('o4',$,'Nicchia',$,$,$,$,$,.RECESS.);\n#51=IFCRELVOIDSELEMENT('v4',$,$,$,#10,#50);\n")
    expect(qq(m, 2).righe).toHaveLength(2)
  })
  it('gli strati del materiale prendono la lorda del muro', () => {
    const m = ifc("#60=IFCMATERIAL('Intonaco');\n#61=IFCMATERIALLAYER(#60,0.02,$);\n#62=IFCMATERIALLAYERSET((#61),'s');\n#63=IFCRELASSOCIATESMATERIAL('m1',$,$,$,(#10),#62);\n")
    expect(righeDaModello(m, [{ guid: 'w1', strato: 'Intonaco#1' }], 'strato-area', { soglia: 2 }).righe.map((r) => r.quantita)).toEqual([30, -2.52])
  })
  it('solo per le superfici', () => { expect(() => righeDaModello(ifc(), [{ guid: 'w1' }], 'pezzi', { soglia: 2 })).toThrow() })
})

describe('vuoto per pieno: aggiorna, memorizza, propaga', () => {
  const voce = (m: ModelloBim) => ({ id: 'v', articolo: 'a', misure: qq(m, 2).righe })
  it('l\'aggiornamento toglie, cambia e aggiunge le deduzioni; il fattore a mano resta', () => {
    const v = voce(ifc()); v.misure.forEach((r) => { r.h = 2; r.quantita *= 2 })
    const fermo = aggiornaDaModello([v], ifc())
    expect([fermo.righe, fermo.cambiate, fermo.mancanti]).toEqual([2, 0, 0])
    expect(fermo.voci[0]!.misure).toEqual(v.misure)
    const m = ifc(); const e = m.elementi.find((x) => x.guid === 'w1')!
    e.aperture![0]!.area = 3; e.aperture![2]!.area = 1
    const es = aggiornaDaModello([v], m)
    expect(es.voci[0]!.misure.map((r) => [r.quantita, r.bim?.vano])).toEqual([[60, undefined], [-6, 'o1']])
    expect(es.cambiate).toBe(2)
  })
  it('se il modello non dà più le aperture, le righe restano com\'erano, segnate', () => {
    const es = aggiornaDaModello([voce(ifc())], ifc('', ['#36=']))
    expect(es.mancanti).toBe(2)
    expect(es.voci[0]!.misure.map((r) => r.quantita)).toEqual([30, -2.52])
    expect(es.voci[0]!.misure.every((r) => r.descrizione!.startsWith('⚠'))).toBe(true)
  })
  it('la soglia si memorizza nel modello e si riprende', () => {
    const a = assegnazioniDaComputo([voce(ifc())], () => 'A.01').get('w1')!
    expect(a).toEqual([{ codice: 'A.01', metodo: 'superficie', soglia: 2 }])
    expect(leggiAssegnazioni(codificaAssegnazioni(a))).toEqual(a)
    const m = ifc(); m.elementi.find((x) => x.guid === 'w1')!.assegnazioni = a
    expect(daRiprendere(m, new Map())[0]).toMatchObject({ codice: 'A.01', soglia: 2 })
  })
  it('ai simili va anche la soglia, con le loro aperture', () => {
    const m = ifc(); const e = m.elementi.find((x) => x.guid === 'w1')!
    m.elementi.push({ ...e, guid: 'w2', id: 'M2', lorda: 20, aperture: [{ guid: 'o9', nome: 'F9', area: 4 }] })
    const es = propagaAiSimili([voce(m)], m, ['w1|'])
    expect(es.voci[0]!.misure.map((r) => r.quantita)).toEqual([30, -2.52, 20, -4])
    expect(es.saltati).toBe(0)
  })
})
