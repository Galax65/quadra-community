/**
 * IFC DI ALTRI PROGRAMMI: i modi previsti dallo standard che Archicad non usa. Estratti
 * minimi scritti a mano: non sono esportazioni vere. Un file vero che non torna diventa
 * qui un estratto in più (issue 23 della community).
 */
import { describe, it, expect } from 'vitest'
import { decodificaStep, leggiIfc } from '../../../src/shared/bim/ifc'

const PIANO = "#1=IFCBUILDINGSTOREY('st',$,'Terra',$,$,$,$,$,.ELEMENT.,0.);\n"
const leggi = (righe: string) => leggiIfc(`DATA;\n${PIANO}${righe}\nENDSEC;`)
const el = (righe: string, guid: string) => leggi(righe).elementi.find((e) => e.guid === guid)!

describe('IFC di altri programmi', () => {
  it('materiale, classificazione e proprietà scritti sul tipo, non sull\'elemento', () => {
    const e = el(`#10=IFCWALL('w',$,'Muro',$,$,$,$,'345',$);
#11=IFCWALLTYPE('wt',$,'Muro 30',$,$,(#20),$,$,$,.STANDARD.);
#12=IFCRELDEFINESBYTYPE('r1',$,$,$,(#10),#11);
#13=IFCMATERIAL('Laterizio',$,$);
#14=IFCMATERIALLAYER(#13,0.3,$,$,$,$,$);
#15=IFCMATERIALLAYERSET((#14),'Muro 30',$);
#16=IFCRELASSOCIATESMATERIAL('r2',$,$,$,(#11),#15);
#17=IFCCLASSIFICATIONREFERENCE($,'EF_25','Muri',$,$,$);
#18=IFCRELASSOCIATESCLASSIFICATION('r3',$,$,$,(#11),#17);
#19=IFCPROPERTYENUMERATEDVALUE('Status',$,(IFCLABEL('EXISTING')),$);
#20=IFCPROPERTYSET('p',$,'Pset_WallCommon',$,(#19));`, 'w')
    expect(e.strati.map((s) => [s.materiale, s.q.spessore])).toEqual([['Laterizio', 0.3]])
    expect(e.classificazione).toEqual(['EF_25', 'Muri'])
    expect(e.stato).toBe('Esistente')
    expect(e.nome).toBe('Muro 30')
  })
  it('il materiale e la proprietà dell\'elemento vincono su quelli del tipo', () => {
    const e = el(`#10=IFCBEAM('b',$,'Trave',$,$,$,$,$,$);
#11=IFCBEAMTYPE('bt',$,$,$,$,(#21),$,$,$,.BEAM.);
#12=IFCRELDEFINESBYTYPE('r1',$,$,$,(#10),#11);
#13=IFCMATERIAL('Acciaio');
#14=IFCMATERIAL('Legno');
#15=IFCRELASSOCIATESMATERIAL('r2',$,$,$,(#11),#13);
#16=IFCRELASSOCIATESMATERIAL('r3',$,$,$,(#10),#14);
#20=IFCPROPERTYSINGLEVALUE('Status',$,IFCLABEL('New'),$);
#21=IFCPROPERTYSET('p1',$,'Pset_BeamCommon',$,(#22));
#22=IFCPROPERTYSINGLEVALUE('Status',$,IFCLABEL('Existing'),$);
#23=IFCPROPERTYSET('p2',$,'Pset_BeamCommon',$,(#20));
#24=IFCRELDEFINESBYPROPERTIES('r4',$,$,$,(#10),#23);`, 'b')
    expect([e.nome, e.stato]).toEqual(['Legno', 'Nuovo'])
  })
  it('più insiemi di quantità in una relazione sola (IFC4)', () => {
    expect(el(`#10=IFCCOLUMN('c',$,'P1',$,$,$,$,$,$);
#11=IFCQUANTITYVOLUME('NetVolume',$,$,0.27,$);
#12=IFCELEMENTQUANTITY('q1',$,'Qto_ColumnBaseQuantities',$,$,(#11));
#13=IFCQUANTITYLENGTH('Length',$,$,3.,$);
#14=IFCELEMENTQUANTITY('q2',$,'Altro',$,$,(#13));
#15=IFCRELDEFINESBYPROPERTIES('r',$,$,$,(#10),IFCPROPERTYSETDEFINITIONSET((#12,#14)));`, 'c').q).toMatchObject({ volume: 0.27, lunghezza: 3 })
  })
  it('un elemento contenuto in un locale prende il piano del locale', () => {
    expect(el(`#10=IFCSPACE('z',$,'1',$,$,$,$,'Bagno',.ELEMENT.,$,$);
#11=IFCRELAGGREGATES('r1',$,$,$,#1,(#10));
#12=IFCSANITARYTERMINAL('s',$,'Lavabo',$,$,$,$,$,.WASHHANDBASIN.);
#13=IFCRELCONTAINEDINSPATIALSTRUCTURE('r2',$,$,$,(#12),#10);`, 's')).toMatchObject({ piano: 'Terra', categoria: 'impianto' })
  })
  it('le classi dell\'IFC4: StandardCase, arredi, impianti', () => {
    const m = leggi(`#10=IFCSLABSTANDARDCASE('a',$,'S',$,$,$,$,$,.FLOOR.);
#11=IFCDOORSTANDARDCASE('b',$,'P',$,$,$,$,$,2.1,0.9,$,$,$);
#12=IFCWINDOWSTANDARDCASE('c',$,'F',$,$,$,$,$,1.2,1.,$,$,$);
#13=IFCFURNITURE('d',$,'T',$,$,$,$,$,$);
#14=IFCPIPESEGMENT('e',$,'T',$,$,$,$,$,$);
#15=IFCMEMBERSTANDARDCASE('f',$,'M',$,$,$,$,$,$);
#16=IFCCOVERING('g',$,'C',$,$,$,$,$,$);`)
    expect(m.elementi.map((e) => [e.guid, e.categoria]).sort()).toEqual([['a', 'solaio'], ['b', 'porta'], ['c', 'finestra'], ['d', 'oggetto'], ['e', 'impianto'], ['f', 'altro'], ['g', 'altro']])
    expect(m.elementi.find((e) => e.guid === 'b')!.q.vano).toBe(1.89)
  })
  it('materiali senza spessori (Constituent) e profili', () => {
    const coda = (set: string) => `#10=IFCBEAM('b',$,'T',$,$,$,$,$,$);\n#11=IFCMATERIAL('Acciaio',$,$);\n#12=IFCMATERIAL('Cls',$,$);\n${set}`
    expect(el(coda(`#13=IFCMATERIALCONSTITUENT('x',$,#11,$,$);\n#14=IFCMATERIALCONSTITUENT('y',$,#12,$,$);\n#15=IFCMATERIALCONSTITUENTSET($,$,(#13,#14));\n#16=IFCRELASSOCIATESMATERIAL('r',$,$,$,(#10),#15);`), 'b').nome).toBe('Acciaio + Cls')
    expect(el(coda(`#13=IFCMATERIALPROFILE($,$,#11,$,$,$);\n#15=IFCMATERIALPROFILESET($,$,(#13),$);\n#14=IFCMATERIALPROFILESETUSAGE(#15,5,$);\n#16=IFCRELASSOCIATESMATERIAL('r',$,$,$,(#10),#14);`), 'b').nome).toBe('Acciaio')
  })
  it('dice che cosa non legge: tipi sconosciuti e quantità solo lorde', () => {
    const m = leggi(`#10=IFCREINFORCINGBAR('a',$,'Ø16',$,$,$,$,$,$,0.016,$,$,$,$);
#11=IFCWALL('w',$,'M',$,$,$,$,$,$);
#12=IFCRELCONTAINEDINSPATIALSTRUCTURE('r',$,$,$,(#10,#11),#1);
#13=IFCQUANTITYVOLUME('GrossVolume',$,$,5.,$);
#14=IFCELEMENTQUANTITY('q',$,'Qto_WallBaseQuantities',$,$,(#13));
#15=IFCRELDEFINESBYPROPERTIES('r2',$,$,$,(#11),#14);`)
    expect(m.elementi[0]!.q.volume).toBeUndefined()
    expect(m.avvisi!.join('\n')).toContain('IFCREINFORCINGBAR (1)')
    expect(m.avvisi!.join('\n')).toContain('1 elemento ha superfici o volumi solo lordi')
  })
  it('caratteri a 32 bit e tabelle', () => {
    expect(decodificaStep('\\X4\\000000E8\\X0\\ \\PA\\caff\\S\\h')).toBe('è caffè')
  })
})
