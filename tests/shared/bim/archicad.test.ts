/**
 * LETTURA DA ARCHICAD: con un Archicad finto che risponde ai comandi «API.*»
 * come quello vero (forme provate su Archicad 29). Dati inventati.
 */
import { describe, it, expect } from 'vitest'
import { leggiArchicad, leggiAssegnazioniArchicad, proprietaPiano, scriviArchicad } from '../../../src/shared/bim/archicad'
import { misuratoDa, vociSoloNelModello } from '../../../src/shared/bim/modello'

const el = (guid: string) => ({ elementId: { guid } })
const ELEMENTI = { a: 'aaaaaaaa-0000-0000-0000-000000000001', b: 'bbbbbbbb-0000-0000-0000-000000000002', c: 'cccccccc-0000-0000-0000-000000000003', d: 'dddddddd-0000-0000-0000-000000000004', e: 'eeeeeeee-0000-0000-0000-000000000005' }
const TIPI: Record<string, string> = { [ELEMENTI.a]: 'Wall', [ELEMENTI.b]: 'Door', [ELEMENTI.c]: 'Dimension', [ELEMENTI.d]: 'Zone', [ELEMENTI.e]: 'Stair' }
const NATIVE = ['General_ElementID', 'Construction_CompositeName', 'General_NetVolume', 'Wall_NetInsideSurfaceArea', 'WindowDoor_GrossSurfaceArea',
  'SurfaceAndMaterials_ComponentBuildingMaterialName', 'Component_NetProjectedArea', 'Component_NetVolume', 'Category_RenovationStatus', 'Zone_ZoneNumber', 'Zone_ZoneName', 'Zone_NetPerimeter', 'Zone_DoorsWidth',
  'General_Height', 'Stair_WalkingLineLength', 'Stair_FrontSurfaceArea', 'Stair_FlightWidth', 'Stair_DefaultRiserHeight']
const VALORI: Record<string, Record<string, unknown>> = {
  [ELEMENTI.a]: { General_ElementID: 'M001', Construction_CompositeName: 'Muratura 30', General_NetVolume: 3.5, Wall_NetInsideSurfaceArea: 11.25,
    Category_RenovationStatus: { type: 'enum', value: { displayValue: 'New' } }, piano: 'Piano Terra', assegnazioni: '[["A.01","strato-area","Intonaco#1"],["B.02","faccia-interna"]]' },
  [ELEMENTI.b]: { General_ElementID: 'P001', WindowDoor_GrossSurfaceArea: 1.89, piano: 'Piano Terra' },
  [ELEMENTI.e]: { General_ElementID: 'SC001', General_Height: 3, Stair_WalkingLineLength: 4.533333, Stair_FrontSurfaceArea: 3, Stair_FlightWidth: 1, Stair_DefaultRiserHeight: 0.166666667, piano: 'Piano Terra' },
  [ELEMENTI.d]: { Zone_ZoneNumber: '1', Zone_ZoneName: 'Soggiorno', Zone_NetPerimeter: 20, Zone_DoorsWidth: 1.7, piano: 'Piano Terra' },
}
const pv = (v: unknown) => (v === undefined ? { propertyValue: { status: 'notAvailable' } }
  : typeof v === 'object' ? { propertyValue: { status: 'normal', ...(v as object) } } : { propertyValue: { status: 'normal', value: v } })

function finto(conPiano = true, conQuadra = true, conIn = false) {
  const chiamate: string[] = []
  const scritte: any[] = [] // eslint-disable-line @typescript-eslint/no-explicit-any
  const chiama = async (comando: string, p?: any): Promise<any> => { // eslint-disable-line @typescript-eslint/no-explicit-any
    chiamate.push(comando)
    switch (comando) {
      case 'API.GetAllElements': return { elements: Object.values(ELEMENTI).map(el) }
      case 'API.GetTypesOfElements': return { typesOfElements: p.elements.map((e: any) => ({ typeOfElement: { elementType: TIPI[e.elementId.guid] } })) } // eslint-disable-line @typescript-eslint/no-explicit-any
      case 'API.GetAllPropertyNames': return { properties: [...NATIVE.map((n) => ({ type: 'BuiltIn', nonLocalizedName: n })), ...(conPiano ? [{ type: 'UserDefined', localizedName: ['00_COMPUTO', 'Piano Ospite'] }] : []),
        ...(conQuadra ? ['Assegnazioni', 'Voci EP', 'Stato computo', ...(conIn ? ['In assegnazione'] : [])].map((n) => ({ type: 'UserDefined', localizedName: ['QUADRA', n] })) : [])] }
      case 'API.GetPropertyIds': return { properties: p.properties.map((x: any) => ({ propertyId: { guid: x.type === 'BuiltIn' ? x.nonLocalizedName : x.localizedName.at(-1) === 'Piano Ospite' ? 'piano' : x.localizedName.at(-1).toLowerCase() } })) } // eslint-disable-line @typescript-eslint/no-explicit-any
      case 'API.GetPropertyValuesOfElements': return {
        propertyValuesForElements: p.elements.map((e: any) => ({ propertyValues: p.properties.map((x: any) => pv(VALORI[e.elementId.guid]?.[x.propertyId.guid])) })), // eslint-disable-line @typescript-eslint/no-explicit-any
      }
      case 'API.GetComponentsOfElements': return {
        componentsOfElements: p.elements.map((e: any) => ({ elementComponents: e.elementId.guid === ELEMENTI.a // eslint-disable-line @typescript-eslint/no-explicit-any
          ? ['k1', 'k2', 'k3'].map((k) => ({ elementComponentId: { elementId: e.elementId, componentId: { guid: k } } })) : [] })),
      }
      case 'API.GetPropertyValuesOfElementComponents': {
        const S: Record<string, Record<string, unknown>> = {
          k1: { SurfaceAndMaterials_ComponentBuildingMaterialName: 'Intonaco', Component_NetProjectedArea: 11.25 },
          k2: { SurfaceAndMaterials_ComponentBuildingMaterialName: 'Laterizio', Component_NetProjectedArea: 12, Component_NetVolume: 3 },
          k3: { SurfaceAndMaterials_ComponentBuildingMaterialName: 'Intonaco', Component_NetProjectedArea: 12.5 },
        }
        return { propertyValuesForElementComponents: p.elementComponents.map((c: any) => ({ propertyValues: p.properties.map((x: any) => pv(S[c.elementComponentId.componentId.guid]![x.propertyId.guid])) })) } // eslint-disable-line @typescript-eslint/no-explicit-any
      }
      // le classificazioni, nella forma di Archicad 29: un sistema, un albero di voci, le voci di ogni elemento
      case 'API.GetAllClassificationSystems': return { classificationSystems: [{ classificationSystemId: { guid: 'S1' }, name: 'Classificazione ARCHICAD', version: 'v 2.0' }] }
      case 'API.GetAllClassificationsInSystem': return { classificationItems: [{ classificationItem: { classificationItemId: { guid: 'c-edil' }, id: 'Edilizia', name: '', children: [
        { classificationItem: { classificationItemId: { guid: 'c-muro' }, id: 'Muro', name: 'Muro' } },
        { classificationItem: { classificationItemId: { guid: 'c-porta' }, id: 'Porta', name: 'Porta interna' } }] } }] }
      case 'API.GetClassificationsOfElements': return { elementClassifications: p.elements.map((e: any) => ({ classificationIds: [ELEMENTI.c, ELEMENTI.d, ELEMENTI.e].includes(e.elementId.guid) ? [] // eslint-disable-line @typescript-eslint/no-explicit-any
        : [{ classificationId: { classificationSystemId: { guid: 'S1' }, classificationItemId: { guid: e.elementId.guid === ELEMENTI.a ? 'c-muro' : 'c-porta' } } }] })) }
      case 'API.SetPropertyValuesOfElements': scritte.push(...p.elementPropertyValues); return { executionResults: p.elementPropertyValues.map(() => ({ success: true })) }
    }
    throw new Error('comando inatteso ' + comando)
  }
  return { chiama, chiamate, scritte }
}

describe('leggiArchicad', () => {
  it('elementi da computo, quantità native, piano da «Piano Ospite», strati', async () => {
    const { chiama, chiamate } = finto()
    const m = await leggiArchicad(chiama, 'Progetto')
    expect(m.fonte).toBe('archicad')
    expect(m.avvisi).toBeUndefined()
    expect(m.elementi.map((e) => e.classificazione)).toEqual([['Muro'], ['Porta', 'Porta interna'], undefined, undefined]) // per le regole: identificativo e nome
    expect(m.elementi.map((e) => e.id)).toEqual(['M001', 'P001', '1 Soggiorno', 'SC001']) // la quota non è da computo
    const [muro, porta, zona, scala] = m.elementi
    expect(muro).toMatchObject({ guid: ELEMENTI.a.toUpperCase(), categoria: 'muro', nome: 'Muratura 30', piano: 'Piano Terra', stato: 'Nuovo', q: { volume: 3.5, facciaInterna: 11.25 } })
    expect(muro!.strati.map((s) => [s.chiave, s.q])).toEqual([
      ['Intonaco#1', { area: 11.25 }], ['Laterizio#1', { area: 12, volume: 3 }], ['Intonaco#2', { area: 12.5 }],
    ])
    expect(porta).toMatchObject({ categoria: 'porta', q: { vano: 1.89 }, strati: [] })
    expect(zona).toMatchObject({ categoria: 'zona', q: { perimetro: 20, porte: 1.7, perimetroNetto: 18.3 } }) // il battiscopa: perimetro meno porte
    // la scala: il numero di alzate dall'altezza (Archicad 29 non lo dà), le pedate dalla percorrenza × larghezza della rampa
    expect(scala).toMatchObject({ categoria: 'scala', q: { alzate: 3, numeroAlzate: 18, larghezza: 1, pedate: 4.533, rivestimentoScala: 7.533 } })
    expect(chiamate).not.toContain('API.SetPropertyValuesOfElements') // solo lettura
  })
  it('se Archicad non dà le classificazioni lo dice, e la lettura va avanti', async () => {
    const { chiama } = finto()
    const m = await leggiArchicad(async (c, p) => { if (/Classification/.test(c)) throw new Error('2002'); return chiama(c, p) }, 'Progetto')
    expect(m.elementi).toHaveLength(4)
    expect(m.elementi[0]!.classificazione).toBeUndefined()
    expect(m.avvisi).toEqual(['Classificazioni: Archicad non le ha date (le regole useranno il tipo di elemento)'])
  })
  it('senza la proprietà del piano lo dice, non inventa', async () => {
    const m = await leggiArchicad(finto(false).chiama)
    expect(m.elementi.every((e) => e.piano === '')).toBe(true)
    expect(m.avvisi?.[0]).toMatch(/Piano Ospite/)
  })
  it('trova la proprietà del piano per nome, in qualunque gruppo', () => {
    expect(proprietaPiano([{ type: 'UserDefined', localizedName: ['X', 'BIM_Piano Ospite'] }])).not.toBeNull()
    expect(proprietaPiano([{ type: 'BuiltIn', localizedName: ['Piano Ospite'] }])).toBeNull()
  })
})

describe('le assegnazioni nel progetto Archicad', () => {
  it('si leggono dalla proprietà «Quadra / Assegnazioni»', async () => {
    const m = await leggiArchicad(finto().chiama)
    expect(m.elementi[0]!.assegnazioni).toEqual([{ codice: 'A.01', metodo: 'strato-area', strato: 'Intonaco#1' }, { codice: 'B.02', metodo: 'faccia-interna' }])
    expect(m.elementi[1]!.assegnazioni).toBeUndefined()
  })
  it('senza le proprietà di Quadra lo dice, e la lettura va avanti', async () => {
    const m = await leggiArchicad(finto(true, false).chiama)
    expect(m.elementi).toHaveLength(4)
    expect(m.proprietaMancanti).toEqual(['Quadra / Assegnazioni', 'Quadra / Voci EP', 'Quadra / Stato computo'])
  })
  it('si scrivono: assegnazioni, codici leggibili, stato; anche il vuoto', async () => {
    const f = finto()
    const es = await scriviArchicad(f.chiama, [
      { guid: 'G1', assegnazioni: [{ codice: 'A.01', metodo: 'pezzi' }, { codice: 'A.01', metodo: 'strato-area', strato: 'X#1' }], stato: 'computato' },
      { guid: 'G2', assegnazioni: [], stato: 'da computare' },
    ])
    expect(es).toEqual({ elementi: 2, scritti: 2, errori: [], falliti: [] })
    const v = (g: string, p: string) => f.scritte.find((x) => x.elementId.guid === g && x.propertyId.guid === p).propertyValue
    expect(v('G1', 'assegnazioni')).toEqual({ type: 'string', status: 'normal', value: '[["A.01","pezzi"],["A.01","strato-area","X#1"]]' })
    expect(v('G1', 'voci ep').value).toBe('A.01')
    expect(v('G2', 'stato computo').value).toBe('da computare')
    expect(v('G2', 'assegnazioni').value).toBe('')
  })
  it('senza le proprietà non scrive, e dice quali creare', async () => {
    await expect(scriviArchicad(finto(true, false).chiama, [])).rejects.toThrow(/Quadra \/ Voci EP/)
  })
  it('«In assegnazione»: solo quella, sì o vuoto; facoltativa (senza, lo dice e non scrive altro)', async () => {
    const f = finto(true, true, true)
    const es = await scriviArchicad(f.chiama, [{ guid: 'G1', inAssegnazione: true }, { guid: 'G2', inAssegnazione: false }])
    expect(es.senzaInAssegnazione).toBeUndefined()
    expect(f.scritte.map((x) => [x.elementId.guid, x.propertyId.guid, x.propertyValue.value])).toEqual([['G1', 'in assegnazione', 'sì'], ['G2', 'in assegnazione', '']])
    const g = finto()
    expect((await scriviArchicad(g.chiama, [{ guid: 'G1', inAssegnazione: true }])).senzaInAssegnazione).toBe(true)
    expect(g.scritte).toEqual([])
  })
})

describe('le voci che stanno solo nel modello', () => {
  const G = ELEMENTI.a.toUpperCase()
  const muro = { guid: G, strati: [{ chiave: 'Intonaco#1' }] } as never
  const nel = new Map([[G, [{ codice: 'A.01', metodo: 'strato-area', strato: 'Intonaco#1' }, { codice: 'B.02', metodo: 'faccia-interna' }, { codice: 'C.03', metodo: 'strato-area', strato: 'Sparito#1' }]]])
  const mis = misuratoDa([{ articolo: 'x', misure: [{ bim: { guid: G, strato: 'Intonaco#1', metodo: 'strato-area' } } as never] }], () => 'A.01')
  it('si rileggono da Archicad prima di riscriverle', async () => {
    const m = await leggiAssegnazioniArchicad(finto().chiama, Object.values(ELEMENTI))
    expect([...m]).toEqual([[G, [{ codice: 'A.01', metodo: 'strato-area', strato: 'Intonaco#1' }, { codice: 'B.02', metodo: 'faccia-interna' }]]])
    expect((await leggiAssegnazioniArchicad(finto(true, false).chiama, Object.values(ELEMENTI))).size).toBe(0)
  })
  it('un computo nuovo non ne ha nessuna: si contano tutte, meno quelle di strati spariti', () => {
    expect(vociSoloNelModello([muro], nel, new Map(), new Set()).get(G)!.map((a) => a.codice)).toEqual(['A.01', 'B.02'])
  })
  it('quelle che il computo ha non contano', () => {
    expect(vociSoloNelModello([muro], nel, mis, new Set()).get(G)!.map((a) => a.codice)).toEqual(['B.02'])
  })
  it('quelle che il computo aveva, e che si sono tolte, si possono cancellare senza chiedere', () => {
    expect(vociSoloNelModello([muro], nel, mis, new Set([`${G}||B.02`])).size).toBe(0)
  })
})
