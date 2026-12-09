/**
 * LETTURA IFC: un file piccolo, inventato (nessun dato reale), con quello che
 * serve al computo — un piano, un muro con due strati esplosi in parti, una
 * porta, una copertura come IfcSlab ROOF, un locale aggregato al piano.
 */
import { describe, it, expect } from 'vitest'
import { codificaStep, decodificaStep, leggiStep, leggiIfc, scriviAssegnazioniIfc } from '../../../src/shared/bim/ifc'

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
#62=IFCELEMENTQUANTITY('q5',$,'BaseQuantities',$,$,(#61));
#63=IFCRELDEFINESBYPROPERTIES('r9',$,$,$,(#60),#62);
#64=IFCRELAGGREGATES('r10',$,$,$,#1,(#60));
#70=IFCRELCONTAINEDINSPATIALSTRUCTURE('r11',$,$,$,(#10,#40,#50),#1);
#80=IFCWALL('w2',$,'Muro senza piano',$,$,$,$,$);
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
    expect(m.elementi.map((e) => e.categoria).sort()).toEqual(['copertura', 'muro', 'muro', 'porta', 'zona'])
    expect(el('M001').piano).toBe('Piano Terra')
    expect(el('1 Soggiorno').piano).toBe('Piano Terra')
    expect(m.avvisi?.some((a) => a.includes('1 elementi senza piano'))).toBe(true)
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
