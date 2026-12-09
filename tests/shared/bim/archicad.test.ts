/**
 * LETTURA DA ARCHICAD: con un Archicad finto che risponde ai comandi «API.*»
 * come quello vero (forme provate su Archicad 29). Dati inventati.
 */
import { describe, it, expect } from 'vitest'
import { leggiArchicad, proprietaPiano, scriviArchicad } from '../../../src/shared/bim/archicad'

const el = (guid: string) => ({ elementId: { guid } })
const ELEMENTI = { a: 'aaaaaaaa-0000-0000-0000-000000000001', b: 'bbbbbbbb-0000-0000-0000-000000000002', c: 'cccccccc-0000-0000-0000-000000000003' }
const TIPI: Record<string, string> = { [ELEMENTI.a]: 'Wall', [ELEMENTI.b]: 'Door', [ELEMENTI.c]: 'Dimension' }
const NATIVE = ['General_ElementID', 'Construction_CompositeName', 'General_NetVolume', 'Wall_NetInsideSurfaceArea', 'WindowDoor_GrossSurfaceArea',
  'SurfaceAndMaterials_ComponentBuildingMaterialName', 'Component_NetProjectedArea', 'Component_NetVolume', 'Category_RenovationStatus']
const VALORI: Record<string, Record<string, unknown>> = {
  [ELEMENTI.a]: { General_ElementID: 'M001', Construction_CompositeName: 'Muratura 30', General_NetVolume: 3.5, Wall_NetInsideSurfaceArea: 11.25,
    Category_RenovationStatus: { type: 'enum', value: { displayValue: 'New' } }, piano: 'Piano Terra', assegnazioni: '[["A.01","strato-area","Intonaco#1"],["B.02","faccia-interna"]]' },
  [ELEMENTI.b]: { General_ElementID: 'P001', WindowDoor_GrossSurfaceArea: 1.89, piano: 'Piano Terra' },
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
    expect(m.elementi.map((e) => e.id)).toEqual(['M001', 'P001']) // la quota non è da computo
    const [muro, porta] = m.elementi
    expect(muro).toMatchObject({ guid: ELEMENTI.a.toUpperCase(), categoria: 'muro', nome: 'Muratura 30', piano: 'Piano Terra', stato: 'Nuovo', q: { volume: 3.5, facciaInterna: 11.25 } })
    expect(muro!.strati.map((s) => [s.chiave, s.q])).toEqual([
      ['Intonaco#1', { area: 11.25 }], ['Laterizio#1', { area: 12, volume: 3 }], ['Intonaco#2', { area: 12.5 }],
    ])
    expect(porta).toMatchObject({ categoria: 'porta', q: { vano: 1.89 }, strati: [] })
    expect(chiamate).not.toContain('API.SetPropertyValuesOfElements') // solo lettura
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
    expect(m.elementi).toHaveLength(2)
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
