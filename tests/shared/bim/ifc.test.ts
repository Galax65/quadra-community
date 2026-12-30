/**
 * LETTURA IFC: un file piccolo, inventato (nessun dato reale), con quello che
 * serve al computo — un piano, un muro con due strati esplosi in parti, una
 * porta, una copertura come IfcSlab ROOF, un locale aggregato al piano.
 */
import { describe, it, expect } from 'vitest'
import { codificaStep, decodificaStep, leggiStep, leggiIfc, scriviAssegnazioniIfc } from '../../../src/shared/bim/ifc'
import { quantitaDi } from '../../../src/shared/bim/modello'

const G = 'AAAAAAAA-1111-2222-3333-444444444444'
const IFC = `ISO-10303-21;
HEADER;FILE_DESCRIPTION((''),'2;1');FILE_NAME('prova.ifc','',(''),(''),'','','');FILE_SCHEMA(('IFC2X3'));ENDSEC;
DATA;
#1=IFCBUILDINGSTOREY('st1',$,'Piano Terra',$,$,$,$,$,.ELEMENT.,0.);
#10=IFCWALLSTANDARDCASE('w1',$,'M001',$,$,$,$,'${G}');
#11=IFCBUILDINGELEMENTPART('p1',$,'Parte',$,$,$,$,$);
#12=IFCBUILDINGELEMENTPART('p2',$,'Parte',$,$,$,$,$);
#13=IFCMATERIAL('Laterizio');
#14=IFCMATERIAL('Intonaco \\X2\\00E8\\X0\\ calce');
#15=IFCRELASSOCIATESMATERIAL('r1',$,$,$,(#11),#13);
#16=IFCRELASSOCIATESMATERIAL('r2',$,$,$,(#12),#14);
#17=IFCRELAGGREGATES('r3',$,$,$,#10,(#11,#12));
#20=IFCQUANTITYVOLUME('NetVolume',$,$,3.5);
#21=IFCQUANTITYAREA('NetSideArea',$,$,12.5);
#22=IFCQUANTITYAREA('Area Superficie del Muro sulla Faccia Interna (Netto)',$,$,11.25);
#23=IFCQUANTITYLENGTH('Width',$,$,0.3);
#24=IFCELEMENTQUANTITY('q1',$,'BaseQuantities',$,$,(#20,#21,#23));
#25=IFCELEMENTQUANTITY('q2',$,'ArchiCADQuantities',$,$,(#22,#20));
#26=IFCRELDEFINESBYPROPERTIES('r4',$,$,$,(#10),#24);
#27=IFCRELDEFINESBYPROPERTIES('r5',$,$,$,(#10),#25);
#30=IFCQUANTITYAREA('Area Proiettata Componente (Netta)',$,$,12.5);
#31=IFCQUANTITYVOLUME('Volume Componente (Netto)',$,$,3.);
#32=IFCELEMENTQUANTITY('q3',$,'Component Quantities',$,$,(#30,#31));
#33=IFCRELDEFINESBYPROPERTIES('r6',$,$,$,(#11),#32);
#34=IFCPROPERTYSINGLEVALUE('Struttura Composta',$,IFCLABEL('Muratura 30'),$);
#35=IFCPROPERTYSET('ps1',$,'ArchiCADProperties',$,(#34));
#36=IFCRELDEFINESBYPROPERTIES('r7',$,$,$,(#10),#35);
#40=IFCDOOR('d1',$,'P001',$,$,$,$,'BBBBBBBB-1111-2222-3333-444444444444',2.1,0.9);
#50=IFCSLAB('s1',$,'C001',$,$,$,$,'x',.ROOF.);
#51=IFCQUANTITYLENGTH('Lunghezza Gronde',$,$,8.);
#52=IFCELEMENTQUANTITY('q4',$,'ArchiCADQuantities',$,$,(#51));
#53=IFCRELDEFINESBYPROPERTIES('r8',$,$,$,(#50),#52);
#60=IFCSPACE('z1',$,'1',$,$,$,$,'Soggiorno',.ELEMENT.,.INTERNAL.,$);
#61=IFCQUANTITYAREA('NetFloorArea',$,$,24.);
#65=IFCQUANTITYLENGTH('NetPerimeter',$,$,20.);
#66=IFCQUANTITYLENGTH('Sommatoria larg. porte',$,$,1.7);
#62=IFCELEMENTQUANTITY('q5',$,'BaseQuantities',$,$,(#61,#65,#66));
#63=IFCRELDEFINESBYPROPERTIES('r9',$,$,$,(#60),#62);
#64=IFCRELAGGREGATES('r10',$,$,$,#1,(#60));
#70=IFCRELCONTAINEDINSPATIALSTRUCTURE('r11',$,$,$,(#10,#40,#50),#1);
#80=IFCWALL('w2',$,'Muro senza piano',$,$,$,$,$);
#85=IFCWALLTYPE('wt1',$,'walltype',$,$,$,$,$,$,.STANDARD.);
#86=IFCRELDEFINESBYTYPE('r14',$,$,$,(#80),#85);
#90=IFCCLASSIFICATION('www.graphisoft.com','v 2.0',$,'Classificazione ARCHICAD');
#91=IFCCLASSIFICATIONREFERENCE($,'Muro',$,#90);
#92=IFCCLASSIFICATIONREFERENCE($,'Spazio','Locale',#90);
#93=IFCRELASSOCIATESCLASSIFICATION('r12',$,'Classificazione ARCHICAD v 2.0',$,(#10,#80),#91);
#94=IFCRELASSOCIATESCLASSIFICATION('r13',$,'Classificazione ARCHICAD v 2.0',$,(#60),#92);
#100=IFCSTAIR('sc1',$,'SC001',$,$,$,$,$,.STRAIGHT_RUN_STAIR.);
#101=IFCQUANTITYLENGTH('Larghezza di Default Scala',$,$,1.);
#102=IFCQUANTITYLENGTH('Altezza di Default Alzata',$,$,0.166666667);
#103=IFCQUANTITYAREA('Area di Superficie Frontale Scala',$,$,3.);
#104=IFCQUANTITYCOUNT('Numero di Alzate (totale)',$,$,18.);
#105=IFCQUANTITYCOUNT('Numero di Pedate (totale)',$,$,17.);
#106=IFCQUANTITYLENGTH('Lunghezza Linea di Passo',$,$,4.533333333);
#107=IFCQUANTITYLENGTH('Altezza',$,$,3.);
#108=IFCELEMENTQUANTITY('q6',$,'ArchiCADQuantities',$,$,(#101,#102,#103,#104,#105,#106,#107));
#109=IFCRELDEFINESBYPROPERTIES('r15',$,$,$,(#100),#108);
#110=IFCRAILING('pa1',$,'PA001',$,$,$,$,$,.BALUSTRADE.);
#111=IFCQUANTITYLENGTH('Lunghezza Orizzontale Linea di Riferimento',$,$,4.533333333);
#112=IFCQUANTITYLENGTH('Lunghezza 3D',$,$,5.512589308);
#113=IFCQUANTITYLENGTH('Altezza',$,$,1.);
#114=IFCELEMENTQUANTITY('q7',$,'ArchiCADQuantities',$,$,(#111,#112,#113));
#115=IFCRELDEFINESBYPROPERTIES('r16',$,$,$,(#110),#114);
#116=IFCRELCONTAINEDINSPATIALSTRUCTURE('r17',$,$,$,(#100,#110),#1);
ENDSEC;
END-ISO-10303-21;
`

describe('STEP', () => {
  it('decodifica le stringhe', () => {
    expect(decodificaStep('Intonaco \\X2\\00E8\\X0\\')).toBe('Intonaco è')
    expect(decodificaStep('caff\\X\\E8')).toBe('caffè')
  })
  it('legge le entità rispettando apici e parentesi', () => {
    const E = leggiStep("DATA;\n#1=IFCMATERIAL('a;b(c)');\n#2=IFCMATERIAL('d''e');\nENDSEC;")
    expect(E.get(1)?.tipo).toBe('IFCMATERIAL')
    expect(E.size).toBe(2)
  })
})

describe('leggiIfc', () => {
  const m = leggiIfc(IFC, 'prova.ifc')
  const el = (id: string) => m.elementi.find((e) => e.id === id)!

  it('elementi, categorie e piani', () => {
    expect(m.fonte).toBe('ifc')
    expect(m.elementi.map((e) => e.categoria).sort()).toEqual(['copertura', 'muro', 'muro', 'parapetto', 'porta', 'scala', 'zona'])
    expect(el('M001').piano).toBe('Piano Terra')
    expect(el('1 Soggiorno').piano).toBe('Piano Terra')
    expect(m.avvisi?.some((a) => a.includes('1 elementi senza piano'))).toBe(true)
  })
  it('le classificazioni (identificativo e nome), per le regole', () => {
    expect(el('M001').classificazione).toEqual(['Muro'])
    expect(el('Muro senza piano').classificazione).toEqual(['Muro'])
    expect(el('1 Soggiorno').classificazione).toEqual(['Spazio', 'Locale'])
    expect(el('P001').classificazione).toBeUndefined()
  })
  it('i tipi (IfcWallType…) non sono elementi', () => {
    expect(m.elementi.some((e) => e.tipo === 'IFCWALLTYPE')).toBe(false)
  })
  it('il GUID di Archicad dal Tag, il GlobalId altrimenti', () => {
    expect(el('M001').guid).toBe(G)
    expect(el('Muro senza piano').guid).toBe('w2')
  })
  it('quantità del muro: standard e italiane, Width è lo spessore', () => {
    expect(el('M001').q).toMatchObject({ volume: 3.5, superficie: 12.5, facciaInterna: 11.25, spessore: 0.3 })
    expect(el('M001').nome).toBe('Muratura 30')
  })
  it('strati dalle parti, con materiale e quantità di componente', () => {
    const s = el('M001').strati
    expect(s.map((x) => x.chiave)).toEqual(['Laterizio#1', 'Intonaco è calce#1'])
    expect(s[0]!.q).toEqual({ area: 12.5, volume: 3 })
    expect(s[1]!.q).toEqual({})
  })
  it('porta: vano da altezza × larghezza', () => {
    expect(el('P001').q).toMatchObject({ vano: 1.89, altezza: 2.1, larghezza: 0.9 })
  })
  it('IfcSlab ROOF è una copertura, con le gronde', () => {
    expect(el('C001').categoria).toBe('copertura')
    expect(el('C001').q.grondaie).toBe(8)
  })
  it('zona: pavimento dalla NetFloorArea', () => {
    expect(el('1 Soggiorno').q.pavimento).toBe(24)
  })
  it('scala: percorrenza, alzate (superficie e numero), pedate e pianerottoli, pedate e alzate', () => {
    // 18 alzate da 1/6 di metro, larghezza 1 m: le alzate sono 18 × 0,1667 × 1 = 3 m²; le pedate 4,533 × 1
    expect(el('SC001').q.percorso).toBeCloseTo(4.533, 3)
    expect(el('SC001').q).toMatchObject({ alzate: 3, numeroAlzate: 18, numeroPedate: 17, larghezza: 1, pedate: 4.533, rivestimentoScala: 7.533 })
    expect(quantitaDi(m, { guid: el('SC001').guid }, 'scala-rivestimento')).toBe(7.533)
  })
  it('parapetto: la lunghezza in pianta e lo sviluppo 3D sono due misure diverse', () => {
    expect(el('PA001').q.lunghezzaPianta).toBeCloseTo(4.533, 3)
    expect(el('PA001').q.lunghezza).toBeCloseTo(5.513, 3)
    expect(el('PA001').q.altezza).toBe(1)
    expect(quantitaDi(m, { guid: el('PA001').guid }, 'lunghezza-pianta*altezza')).toBeCloseTo(4.533, 3)
    expect(el('PA001').q.percorso).toBeUndefined()
  })
  it('zona: il perimetro meno le porte (il battiscopa), solo se il modello dà le porte', () => {
    expect(el('1 Soggiorno').q).toMatchObject({ perimetro: 20, porte: 1.7, perimetroNetto: 18.3 })
    expect(quantitaDi(m, { guid: el('1 Soggiorno').guid }, 'perimetro-netto')).toBe(18.3)
    expect(el('M001').q.perimetroNetto).toBeUndefined()
  })
})

describe('le zone come IfcSpatialZone (Archicad 30, IFC4 e IFC4x3)', () => {
  const zone = (righe: string) => leggiIfc(`ISO-10303-21;
HEADER;FILE_SCHEMA(('IFC4X3_ADD2'));ENDSEC;
DATA;
#1=IFCBUILDINGSTOREY('st1',$,'Primo',$,$,$,$,$,.ELEMENT.,3.);
#10=IFCSPATIALZONE('z1',$,'1',$,$,$,$,'Soggiorno',.OCCUPANCY.);
#11=IFCQUANTITYAREA('NetFloorArea',$,$,24.);
#12=IFCELEMENTQUANTITY('q1',$,'BaseQuantities',$,$,(#11));
#13=IFCRELDEFINESBYPROPERTIES('r1',$,$,$,(#10),#12);
${righe}
ENDSEC;
END-ISO-10303-21;
`)
  it('è un locale, col piano e il pavimento', () => {
    for (const legame of ["IFCRELAGGREGATES('r2',$,$,$,#1,(#10))", "IFCRELREFERENCEDINSPATIALSTRUCTURE('r2',$,$,$,(#10),#1)"]) {
      const m = zone(`#20=${legame};`)
      expect(m.elementi).toHaveLength(1)
      expect(m.elementi[0]).toMatchObject({ guid: 'z1', id: '1 Soggiorno', categoria: 'zona', nome: 'Soggiorno', piano: 'Primo', q: { pavimento: 24 } })
    }
  })
  it('se raggruppa altri locali non si conta: il pavimento non raddoppia', () => {
    const m = zone(`#20=IFCRELAGGREGATES('r2',$,$,$,#1,(#10));
#30=IFCSPACE('s1',$,'2',$,$,$,$,'Cucina',.ELEMENT.,.INTERNAL.,$);
#31=IFCRELDEFINESBYPROPERTIES('r3',$,$,$,(#30),#12);
#32=IFCRELREFERENCEDINSPATIALSTRUCTURE('r4',$,$,$,(#30),#10);`)
    expect(m.elementi.map((e) => [e.id, e.piano, e.q.pavimento])).toEqual([['2 Cucina', 'Primo', 24]])
  })
  it('un muro messo dentro la zona resta un elemento, col piano della zona', () => {
    const muro = "#30=IFCWALL('w1',$,'M001',$,$,$,$,$,$);\n"
    for (const legame of ["IFCRELCONTAINEDINSPATIALSTRUCTURE('r4',$,$,$,(#30),#10)", "IFCRELAGGREGATES('r4',$,$,$,#10,(#30))"]) {
      const m = zone(`${muro}#20=IFCRELAGGREGATES('r2',$,$,$,#1,(#10));\n#32=${legame};`)
      expect(m.elementi.map((e) => [e.id, e.piano]).sort()).toEqual([['1 Soggiorno', 'Primo'], ['M001', 'Primo']])
    }
  })
  it('il piano proprio di un elemento vince su quello della zona', () => {
    const m = zone(`#2=IFCBUILDINGSTOREY('st2',$,'Terra',$,$,$,$,$,.ELEMENT.,0.);
#20=IFCRELAGGREGATES('r2',$,$,$,#1,(#10));
#30=IFCWALL('w1',$,'M001',$,$,$,$,$,$);
#31=IFCRELREFERENCEDINSPATIALSTRUCTURE('r3',$,$,$,(#30),#10);
#32=IFCRELCONTAINEDINSPATIALSTRUCTURE('r4',$,$,$,(#30),#2);`)
    expect(m.elementi.find((e) => e.id === 'M001')!.piano).toBe('Terra')
  })
})

describe('le zone IfcSpatialZone senza piano e senza quantità (come le esporta Archicad 30)', () => {
  // un locale 4 × 3 m, alto 2,6, in millimetri; `corpo` cambia la forma
  const PUNTI = '((0.,0.,0.),(4000.,0.,0.),(4000.,3000.,0.),(0.,3000.,0.),(0.,0.,2600.),(4000.,0.,2600.),(4000.,3000.,2600.),(0.,3000.,2600.))'
  const FACCE = ['1,2,3,4', '5,6,7,8', '1,2,6,5', '2,3,7,6', '3,4,8,7', '4,1,5,8']
  const file = (quota: number, o: { punti?: string; facce?: string[]; asse?: string; altro?: string } = {}) => {
    const facce = o.facce ?? FACCE
    return leggiIfc(`ISO-10303-21;
HEADER;FILE_SCHEMA(('IFC4'));ENDSEC;
DATA;
#1=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);
#2=IFCUNITASSIGNMENT((#1));
#3=IFCCARTESIANPOINT((0.,0.,150.));
#4=IFCCARTESIANPOINT((0.,0.,3150.));
#5=IFCAXIS2PLACEMENT3D(#3,$,$);
#6=IFCAXIS2PLACEMENT3D(#4,$,$);
#7=IFCLOCALPLACEMENT($,#5);
#8=IFCLOCALPLACEMENT($,#6);
#9=IFCBUILDINGSTOREY('st2',$,'Primo',$,$,#8,$,$,.ELEMENT.,3150.);
#10=IFCBUILDINGSTOREY('st1',$,'Terra',$,$,#7,$,$,.ELEMENT.,150.);
#11=IFCCARTESIANPOINT((500.,900.,${quota}.));
#12=IFCDIRECTION((${o.asse ?? '0.,0.,1.'}));
#13=IFCDIRECTION((0.,-1.,0.));
#14=IFCAXIS2PLACEMENT3D(#11,#12,#13);
#15=IFCLOCALPLACEMENT($,#14);
#16=IFCCARTESIANPOINTLIST3D(${o.punti ?? PUNTI});
${facce.map((f, i) => `#${30 + i}=IFCINDEXEDPOLYGONALFACE((${f}));`).join('\n')}
#17=IFCPOLYGONALFACESET(#16,.T.,(${facce.map((_, i) => `#${30 + i}`).join(',')}),$);
#18=IFCSHAPEREPRESENTATION($,'Body','Tessellation',(#17));
#19=IFCPRODUCTDEFINITIONSHAPE($,$,(#18));
#20=IFCSPATIALZONE('z1',$,'0-04',$,$,#15,#19,'Stanza',.NOTDEFINED.);
${o.altro ?? ''}
ENDSEC;
END-ISO-10303-21;
`)
  }
  it('piano dalla quota, pavimento dal fondo del solido, in metri; e si dice da dove viene', () => {
    const m = file(150)
    expect(m.elementi[0]).toMatchObject({ id: '0-04 Stanza', piano: 'Terra', q: { pavimento: 12 } })
    expect(m.elementi[0]!.q.perimetro).toBeUndefined()
    expect(m.avvisi?.join(' ')).toMatch(/1 zona .*ricavato dalla forma/)
    expect(file(3150).elementi[0]!.piano).toBe('Primo')
  })
  it('il pavimento ribassato resta del suo piano; sotto tutti i piani non si indovina', () => {
    expect(file(3000).elementi[0]!.piano).toBe('Primo')
    expect(file(-2000).elementi[0]!.piano).toBe('')
  })
  it('un fondo a gradini o un asse inclinato: niente superficie inventata', () => {
    // metà del fondo è 40 cm più in alto
    const punti = '((0.,0.,0.),(2000.,0.,0.),(2000.,3000.,0.),(0.,3000.,0.),(2000.,0.,400.),(4000.,0.,400.),(4000.,3000.,400.),(2000.,3000.,400.),(0.,0.,2600.),(4000.,0.,2600.),(4000.,3000.,2600.),(0.,3000.,2600.))'
    const gradini = file(150, { punti, facce: ['1,2,3,4', '5,6,7,8', '2,5,8,3', '9,10,11,12', '1,2,5,6,10,9', '4,3,8,7,11,12', '1,4,12,9', '6,7,11,10'] })
    expect(gradini.elementi[0]!.q.pavimento).toBeUndefined()
    expect(gradini.elementi[0]!.piano).toBe('Terra')
    expect(file(150, { asse: '0.,1.,0.' }).elementi[0]).toMatchObject({ piano: '', q: {} })
  })
  it('se il file dà piano e superficie, valgono quelli', () => {
    const m = file(150, { altro: `#50=IFCRELAGGREGATES('r2',$,$,$,#9,(#20));
#51=IFCQUANTITYAREA('NetFloorArea',$,$,11.5);
#52=IFCELEMENTQUANTITY('q1',$,'Qto_SpatialZoneBaseQuantities',$,$,(#51));
#53=IFCRELDEFINESBYPROPERTIES('r1',$,$,$,(#20),#52);` })
    expect(m.elementi[0]).toMatchObject({ piano: 'Primo', q: { pavimento: 11.5 } })
    expect(m.avvisi).toBeUndefined()
  })
})

describe('le assegnazioni nel file IFC', () => {
  it('le stringhe STEP vanno e tornano', () => {
    for (const t of ['Intonaco è calce', "l'arco", 'a\\b', '[["A.01","strato-area","Gesso#1"]]']) {
      const E = leggiStep(`DATA;\n#1=IFCLABEL(${codificaStep(t)});\nENDSEC;`)
      expect(decodificaStep(E.get(1)!.grezzo.slice(2, -2).replace(/''/g, "'"))).toBe(t)
    }
  })
  it('si scrivono in un Pset «Quadra» e si rileggono; i Pset di prima si sostituiscono', () => {
    const dati = new Map([
      [G, { assegnazioni: [{ codice: 'A.01', metodo: 'strato-area', strato: 'Intonaco è calce#1' }, { codice: "B'02", metodo: 'faccia-interna', k: 1.15, nota: 'sfrido 15%' }], stato: 'parziale' as const }],
      ['w2', { assegnazioni: [], stato: 'da computare' as const }],
      ['non-esiste', { assegnazioni: [{ codice: 'X', metodo: 'pezzi' }], stato: 'computato' as const }],
    ])
    const uno = scriviAssegnazioniIfc(IFC, dati)
    expect(uno).toMatchObject({ elementi: 2, sostituiti: 0 })
    const m1 = leggiIfc(uno.testo)
    expect(m1.elementi.find((e) => e.id === 'M001')!.assegnazioni).toEqual(dati.get(G)!.assegnazioni)
    expect(m1.elementi.find((e) => e.id === 'Muro senza piano')!.assegnazioni).toBeUndefined()
    expect(m1.elementi.find((e) => e.id === 'M001')!.q).toEqual(leggiIfc(IFC).elementi.find((e) => e.id === 'M001')!.q)
    // una seconda volta: i Pset di prima se ne vanno
    const due = scriviAssegnazioniIfc(uno.testo, new Map([[G, { assegnazioni: [{ codice: 'C.03', metodo: 'volume' }], stato: 'computato' as const }]]))
    expect(due.sostituiti).toBe(2)
    expect((due.testo.match(/IFCPROPERTYSET\('[^']*',#?[^,]*,'Quadra'/g) ?? []).length).toBe(1)
    expect(leggiIfc(due.testo).elementi.find((e) => e.id === 'M001')!.assegnazioni).toEqual([{ codice: 'C.03', metodo: 'volume' }])
    expect(due.testo.trimEnd().endsWith('END-ISO-10303-21;')).toBe(true)
  })
})

describe('il modello dimostrativo (esempi/Modello-dimostrativo.ifc)', () => {
  it('si legge: piani, elementi, strati, zone con perimetro e altezza', async () => {
    const { readFileSync } = await import('node:fs')
    const m = leggiIfc(readFileSync('esempi/Modello-dimostrativo.ifc', 'utf8'), 'Modello-dimostrativo.ifc')
    expect(m.avvisi).toBeUndefined()
    expect(m.elementi).toHaveLength(58)
    expect([...new Set(m.elementi.map((e) => e.piano))]).toEqual(['Fondazioni', 'Piano Terra', 'Piano Primo', 'Copertura'])
    expect(m.elementi.find((e) => e.id === 'MU01')!.strati.map((s) => s.materiale)).toEqual(['Intonaco esterno', 'Isolante EPS', 'Laterizio portante', 'Intonaco interno'])
    expect(m.elementi.find((e) => e.id === '1 Soggiorno')!.q).toMatchObject({ perimetro: 22, altezza: 2.7, pavimento: 30 })
  })
})

describe('le unità del file', () => {
  /** Un muro di 5 × 3 × 0,30 m, scritto nell'unità data. */
  const file = (unita: string, l: string, sp: string, area: string, vol: string, q = '$'): string => `ISO-10303-21;
DATA;
${unita}
#4=IFCPROJECT('p',$,'Prova',$,$,$,$,(),#3);
#5=IFCBUILDINGSTOREY('st',$,'Primo',$,$,$,$,$,.ELEMENT.,${sp});
#10=IFCWALL('w1',$,'M1',$,$,$,$,'t',$);
#11=IFCQUANTITYLENGTH('Length',$,${q},${l},$);
#12=IFCQUANTITYLENGTH('Width',$,$,${sp},$);
#13=IFCQUANTITYAREA('NetSideArea',$,$,${area},$);
#14=IFCQUANTITYVOLUME('NetVolume',$,$,${vol},$);
#15=IFCELEMENTQUANTITY('q',$,'Qto_WallBaseQuantities',$,$,(#11,#12,#13,#14));
#16=IFCRELDEFINESBYPROPERTIES('r',$,$,$,(#10),#15);
#17=IFCRELCONTAINEDINSPATIALSTRUCTURE('c',$,$,$,(#10),#5);
#20=IFCMATERIAL('Laterizio');
#21=IFCMATERIALLAYER(#20,${sp},$);
#22=IFCMATERIALLAYERSET((#21),$);
#23=IFCRELASSOCIATESMATERIAL('m',$,$,$,(#10),#22);
#30=IFCDOOR('d1',$,'P1',$,$,$,$,'x',${l},${sp});
ENDSEC;`
  const SI = (lun: string, area: string, vol: string): string => `#1=IFCSIUNIT(*,.LENGTHUNIT.,${lun},.METRE.);
#2=IFCSIUNIT(*,.AREAUNIT.,${area},.SQUARE_METRE.);
#6=IFCSIUNIT(*,.VOLUMEUNIT.,${vol},.CUBIC_METRE.);
#3=IFCUNITASSIGNMENT((#1,#2,#6));`
  const atteso = { lunghezza: 5, spessore: 0.3, superficie: 15, volume: 4.5 }

  it.each([
    ['metri', SI('$', '$', '$'), '5.', '0.3', '15.', '4.5'],
    ['millimetri, aree e volumi in metri', SI('.MILLI.', '$', '$'), '5000.', '300.', '15.', '4.5'],
    ['tutto in millimetri', SI('.MILLI.', '.MILLI.', '.MILLI.'), '5000.', '300.', '15000000.', '4500000000.'],
    ['centimetri', SI('.CENTI.', '$', '$'), '500.', '30.', '15.', '4.5'],
  ])('%s: il modello è in metri', (_n, u, l, sp, a, v) => {
    const m = leggiIfc(file(u, l, sp, a, v)), muro = m.elementi.find((e) => e.id === 'M1')!
    expect(muro.q).toMatchObject(atteso)
    expect(muro.strati[0]!.q).toMatchObject({ spessore: 0.3, volume: 4.5 })
    expect(m.quotePiani).toEqual({ Primo: 0.3 })
    expect(m.elementi.find((e) => e.id === 'P1')!.q).toMatchObject({ altezza: 5, larghezza: 0.3, vano: 1.5 })
  })

  it('piedi (unità di conversione), e una quantità con la sua unità', () => {
    const piedi = `#1=IFCCONVERSIONBASEDUNIT(#7,.LENGTHUNIT.,'FOOT',#8);
#7=IFCDIMENSIONALEXPONENTS(1,0,0,0,0,0,0);
#8=IFCMEASUREWITHUNIT(IFCRATIOMEASURE(0.3048),#9);
#9=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);
#3=IFCUNITASSIGNMENT((#1));`
    expect(leggiIfc(file(piedi, '10.', '1.', '15.', '4.5')).elementi[0]!.q).toMatchObject({ lunghezza: 3.048, spessore: 0.3048, superficie: 15 })
    expect(leggiIfc(file(SI('.MILLI.', '$', '$') + '\n#9=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);', '5.', '300.', '15.', '4.5', '#9')).elementi[0]!.q).toMatchObject({ lunghezza: 5, spessore: 0.3 })
  })
})
