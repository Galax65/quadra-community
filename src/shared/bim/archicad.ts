/**
 * LETTURA DA ARCHICAD APERTO → ModelloBim, con l'interfaccia JSON ufficiale
 * (comandi «API.*», senza Tapir). Chi chiama passa `chiama`: nell'app è il
 * ponte di Electron (main.js, «ehub:archicad»), nei test una finta.
 *
 * Provato su Archicad 29 e 30: elementi e tipi, quantità native, strati
 * (componenti) con materiale e quantità, il piano da una proprietà
 * espressione «Quadra / Piano Ospite», numero e nome del piano (l'interfaccia
 * non dà quello nativo).
 *
 * Modulo PURO: nessuna rete qui dentro.
 */
import {
  PROPRIETA_QUADRA, chiaviStrati, codificaAssegnazioni, leggiAssegnazioni, perimetroNettoZona, quantitaDerivate,
  type AssegnazioneBim, type CategoriaBim, type ElementoBim, type ModelloBim, type QuantitaElemento, type StatoComputo, type StratoBim,
} from './modello'

export type ChiamaArchicad = (comando: string, parametri?: unknown) => Promise<any> // eslint-disable-line @typescript-eslint/no-explicit-any

interface NomeProprieta { type: string; nonLocalizedName?: string; localizedName?: string[] }

const CATEGORIA: Record<string, CategoriaBim> = {
  Wall: 'muro', Slab: 'solaio', Roof: 'copertura', Shell: 'copertura', Beam: 'trave', Column: 'pilastro',
  Window: 'finestra', Door: 'porta', Skylight: 'lucernario', Stair: 'scala', Railing: 'parapetto',
  CurtainWall: 'facciata', Zone: 'zona', Object: 'oggetto', Lamp: 'oggetto', Morph: 'altro', Mesh: 'altro',
}
/** Tipi di Archicad che non sono elementi da computo (annotazioni, quote, testi, disegni…). */
const DA_COMPUTO = new Set(Object.keys(CATEGORIA))
const CON_STRATI = new Set(['Wall', 'Slab', 'Roof', 'Shell', 'Beam', 'Column', 'Morph'])

/** Proprietà native → quantità di Quadra (la prima con un valore vince). */
const QUANTITA: [QuantitaElemento, string[]][] = [
  ['volume', ['General_NetVolume']],
  ['facciaInterna', ['Wall_NetInsideSurfaceArea']],
  ['facciaEsterna', ['Wall_NetOutsideSurfaceArea']],
  ['superficie', ['CurtainWall_BoundarySurfaceArea', 'General_SurfaceArea']],
  ['superficieSuperiore', ['General_NetTopSurfaceArea']],
  ['superficieInferiore', ['General_NetBottomSurfaceArea']],
  ['superficieBordi', ['General_NetEdgeSurfaceArea']],
  ['areaPianta', ['General_Area']],
  ['lunghezza', ['CurtainWall_Length', 'General_3DLength']],
  ['altezza', ['General_Height']],
  ['larghezza', ['General_Width', 'Stair_FlightWidth']],
  ['spessore', ['General_Thickness']],
  ['perimetro', ['Zone_NetPerimeter', 'General_FloorPlanPerimeter', 'General_3DPerimeter']],
  ['vano', ['WindowDoor_GrossSurfaceArea', 'Skylight_OpeningArea']],
  ['pavimento', ['Zone_NetArea']],
  ['soffitto', ['General_NetTopSurfaceArea']],
  ['pareti', ['Zone_WallsSurfaceArea']],
  ['porte', ['Zone_DoorsWidth']],
  ['percorso', ['Stair_WalkingLineLength']],
  ['alzate', ['Stair_FrontSurfaceArea']],
  ['lunghezzaPianta', ['Railing_ReferenceLine2DLength']],
  ['grondaie', ['Roof_EavesLength']],
  ['colmi', ['Roof_RidgesLength']],
  ['displuvi', ['Roof_HipsLength']],
  ['compluvi', ['Roof_ValleysLength']],
]
/** Dati che non sono quantità ma servono a ricavarne (l'altezza dell'alzata → il numero di alzate). */
const AUSILIARIE = ['Stair_DefaultRiserHeight']
const DESCRITTIVE = ['General_ElementID', 'Construction_CompositeName', 'Construction_ProfileName', 'General_LibraryPartName', 'Category_RenovationStatus', 'Zone_ZoneName', 'Zone_ZoneNumber']
/** Le quote dell'elemento: sullo zero di progetto e sul suo piano. La differenza è la quota del piano (per l'ordine dei piani). */
const QUOTE = ['General_BottomElevationToProjectZero', 'General_BottomElevationToHomeStory']
const DI_STRATO = ['SurfaceAndMaterials_ComponentBuildingMaterialName', 'Component_NetProjectedArea', 'Component_NetVolume', 'Component_Thickness']

/** La proprietà espressione del piano («Piano Ospite», «BIM_PianoOspite»…), in qualunque gruppo. */
const NOMI_PIANO = new Set(['pianoospite', 'bimpianoospite', 'pianoospitenome', 'pianodiappartenenza', 'homestory', 'homestoryname'])
export function proprietaPiano(nomi: NomeProprieta[]): NomeProprieta | null {
  const norm = (s: string | undefined): string => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
  return nomi.find((p) => p.type !== 'BuiltIn' && NOMI_PIANO.has(norm((p.localizedName ?? []).at(-1)))) ?? null
}

const norm = (s: string | undefined): string => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
export type ChiaveQuadra = 'assegnazioni' | 'voci' | 'stato' | 'inAssegnazione'
/** Le proprietà di Quadra trovate nel progetto (gruppo «Quadra», nomi senza badare a maiuscole e spazi). */
export function proprietaQuadra(nomi: NomeProprieta[]): Partial<Record<ChiaveQuadra, NomeProprieta>> {
  const out: Partial<Record<ChiaveQuadra, NomeProprieta>> = {}
  for (const k of ['assegnazioni', 'voci', 'stato', 'inAssegnazione'] as const) {
    const p = nomi.find((n) => n.type !== 'BuiltIn' && (n.localizedName?.length ?? 0) >= 2
      && norm(n.localizedName!.at(-2)) === norm(PROPRIETA_QUADRA.gruppo) && norm(n.localizedName!.at(-1)) === norm(PROPRIETA_QUADRA[k]))
    if (p) out[k] = p
  }
  return out
}
/** Che cosa manca per memorizzare le assegnazioni in Archicad (nomi da creare in Gestione proprietà). */
export function proprietaMancanti(trovate: Partial<Record<ChiaveQuadra, unknown>>): string[] {
  return (['assegnazioni', 'voci', 'stato'] as const).filter((k) => !trovate[k]).map((k) => `${PROPRIETA_QUADRA.gruppo} / ${PROPRIETA_QUADRA[k]}`)
}

/** Il valore leggibile di una proprietà come la restituisce Archicad, o null. */
function valore(pv: any): string | number | boolean | null { // eslint-disable-line @typescript-eslint/no-explicit-any
  const v = pv?.propertyValue
  if (!v || v.status !== 'normal') return null
  const x = v.value
  if (x && typeof x === 'object' && !Array.isArray(x)) return x.displayValue ?? x.nonLocalizedValue ?? null
  if (Array.isArray(x)) return x.map((y) => (y && typeof y === 'object' ? y.displayValue ?? y.nonLocalizedValue : y)).join('; ')
  return x ?? null
}

const blocchi = <T>(l: T[], n: number): T[][] => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n))
const arrotonda = (x: number): number => Math.round(x * 1e6) / 1e6
const STATO: Record<string, string> = { New: 'Nuovo', Existing: 'Esistente', ToBeDemolished: 'Da demolire', Demolished: 'Da demolire' }

/**
 * LE CLASSIFICAZIONI degli elementi (GUID maiuscolo → voci): per ogni sistema
 * del progetto, l'identificativo e il nome della voce («Muro», «Spazio»…), come
 * li mostra Archicad. Servono alle regole (regole.ts).
 */
async function classificazioni(chiama: ChiamaArchicad, elementi: { elementId: { guid: string } }[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>()
  const sistemi: { classificationSystemId: { guid: string } }[] = (await chiama('API.GetAllClassificationSystems'))?.classificationSystems ?? []
  if (!sistemi.length || !elementi.length) return out
  // i nomi delle voci, da tutti gli alberi dei sistemi
  const nomi = new Map<string, string[]>()
  const visita = (l: any[]): void => { // eslint-disable-line @typescript-eslint/no-explicit-any
    for (const x of l ?? []) {
      const it = x?.classificationItem; if (!it) continue
      const g = String(it.classificationItemId?.guid ?? '').toUpperCase()
      if (g) nomi.set(g, [...new Set([it.id, it.name].map((s: unknown) => String(s ?? '').trim()).filter(Boolean))])
      visita(it.children)
    }
  }
  for (const s of sistemi) visita((await chiama('API.GetAllClassificationsInSystem', { classificationSystemId: s.classificationSystemId }))?.classificationItems)
  const ids = sistemi.map((s) => ({ classificationSystemId: s.classificationSystemId }))
  for (const b of blocchi(elementi, 500)) {
    const r = await chiama('API.GetClassificationsOfElements', { elements: b, classificationSystemIds: ids })
    ;(r?.elementClassifications ?? []).forEach((ec: any, i: number) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      const v = (ec?.classificationIds ?? []).flatMap((c: any) => nomi.get(String(c?.classificationId?.classificationItemId?.guid ?? '').toUpperCase()) ?? []) // eslint-disable-line @typescript-eslint/no-explicit-any
      if (v.length) out.set(b[i]!.elementId.guid.toUpperCase(), [...new Set<string>(v)])
    })
  }
  return out
}

export async function leggiArchicad(chiama: ChiamaArchicad, nome = 'Archicad'): Promise<ModelloBim> {
  const avvisi: string[] = []
  const tutti: { elementId: { guid: string } }[] = (await chiama('API.GetAllElements'))?.elements ?? []
  const tipi: string[] = []
  for (const b of blocchi(tutti, 1000)) {
    const r = await chiama('API.GetTypesOfElements', { elements: b })
    for (const t of r?.typesOfElements ?? []) tipi.push(t?.typeOfElement?.elementType ?? '')
  }
  const els = tutti.map((e, i) => ({ e, tipo: tipi[i] ?? '' })).filter((x) => DA_COMPUTO.has(x.tipo))

  // identificativi delle proprietà
  const nomi: NomeProprieta[] = (await chiama('API.GetAllPropertyNames'))?.properties ?? []
  const native = new Set(nomi.filter((n) => n.type === 'BuiltIn').map((n) => n.nonLocalizedName))
  const voluti = [...new Set([...DESCRITTIVE, ...QUOTE, ...QUANTITA.flatMap(([, n]) => n), ...AUSILIARIE, ...DI_STRATO])].filter((n) => native.has(n))
  const defPiano = proprietaPiano(nomi)
  if (!defPiano) avvisi.push('Piano: manca in Archicad la proprietà «Quadra / Piano Ospite» (Stringa, espressione: CONCAT ( STR ( Numero Piano Ospite; 0 ); " "; Nome Piano Ospite )), disponibile per tutte le classificazioni')
  const quadra = proprietaQuadra(nomi)
  const mancanti = proprietaMancanti(quadra)
  const richiesta = [...voluti.map((n) => ({ type: 'BuiltIn', nonLocalizedName: n })), ...(defPiano ? [defPiano] : []), ...(quadra.assegnazioni ? [quadra.assegnazioni] : [])]
  const risolte = (await chiama('API.GetPropertyIds', { properties: richiesta }))?.properties ?? []
  const id = new Map<string, { guid: string }>()
  richiesta.forEach((r, i) => { const p = risolte[i]?.propertyId; if (p) id.set(r.type === 'BuiltIn' ? r.nonLocalizedName! : r === quadra.assegnazioni ? '§assegnazioni' : '§piano', p) })

  async function valori(elementi: { elementId: { guid: string } }[], chiavi: string[]): Promise<Record<string, string | number | boolean>[]> {
    const usate = chiavi.filter((k) => id.has(k))
    const out = elementi.map(() => ({} as Record<string, string | number | boolean>))
    let k = 0
    for (const b of blocchi(elementi, 200)) {
      for (const pb of blocchi(usate, 150)) {
        const r = await chiama('API.GetPropertyValuesOfElements', { elements: b, properties: pb.map((n) => ({ propertyId: id.get(n) })) })
        ;(r?.propertyValuesForElements ?? []).forEach((pe: any, i: number) => { // eslint-disable-line @typescript-eslint/no-explicit-any
          ;(pe?.propertyValues ?? []).forEach((pv: unknown, j: number) => { const v = valore(pv); if (v !== null && v !== '') out[k + i]![pb[j]!] = v })
        })
      }
      k += b.length
    }
    return out
  }
  const chiaviElemento = [...DESCRITTIVE, ...QUOTE, ...QUANTITA.flatMap(([, n]) => n), ...AUSILIARIE, '§piano', '§assegnazioni']
  const vals = await valori(els.map((x) => x.e), chiaviElemento)
  const classi = await classificazioni(chiama, els.map((x) => x.e)).catch(() => {
    avvisi.push('Classificazioni: Archicad non le ha date (le regole useranno il tipo di elemento)')
    return new Map<string, string[]>()
  })

  // strati
  const strati = new Map<string, StratoBim[]>()
  const conStrati = els.filter((x) => CON_STRATI.has(x.tipo)).map((x) => x.e)
  for (const b of blocchi(conStrati, 200)) {
    const cr = await chiama('API.GetComponentsOfElements', { elements: b })
    const perEl: any[] = cr?.componentsOfElements ?? [] // eslint-disable-line @typescript-eslint/no-explicit-any
    const comps: { guid: string; c: unknown }[] = []
    perEl.forEach((x, i) => { for (const c of x?.elementComponents ?? []) comps.push({ guid: b[i]!.elementId.guid, c }) })
    if (!comps.length) continue
    const usate = DI_STRATO.filter((k) => id.has(k))
    const vr = await chiama('API.GetPropertyValuesOfElementComponents', { elementComponents: comps.map((x) => x.c), properties: usate.map((n) => ({ propertyId: id.get(n) })) })
    const lista: any[] = vr?.propertyValuesForElementComponents ?? [] // eslint-disable-line @typescript-eslint/no-explicit-any
    const perGuid = new Map<string, { materiale: string; q: StratoBim['q'] }[]>()
    lista.forEach((pe, i) => {
      const v: Record<string, unknown> = {}
      ;(pe?.propertyValues ?? []).forEach((pv: unknown, j: number) => { const x = valore(pv); if (x !== null && x !== '') v[usate[j]!] = x })
      const q: StratoBim['q'] = {}
      const num = (k: string): number | undefined => (typeof v[k] === 'number' ? arrotonda(v[k] as number) : undefined)
      const area = num('Component_NetProjectedArea'), vol = num('Component_NetVolume'), sp = num('Component_Thickness')
      if (area !== undefined) q.area = area
      if (vol !== undefined) q.volume = vol
      if (sp !== undefined) q.spessore = sp
      const g = comps[i]!.guid
      const l = perGuid.get(g) ?? []
      l.push({ materiale: String(v.SurfaceAndMaterials_ComponentBuildingMaterialName ?? 'Strato'), q }); perGuid.set(g, l)
    })
    for (const [g, l] of perGuid) {
      const chiavi = chiaviStrati(l.map((x) => x.materiale))
      strati.set(g, l.map((x, i) => ({ chiave: chiavi[i]!, materiale: x.materiale, q: x.q })))
    }
  }

  let senzaPiano = 0
  // la quota di ogni piano: la più frequente fra quelle dei suoi elementi (quota sullo zero − quota sul piano)
  const conteggi = new Map<string, Map<number, number>>()
  vals.forEach((v) => {
    const p = String(v['§piano'] ?? ''); const z = v[QUOTE[0]!], h = v[QUOTE[1]!]
    if (!p || typeof z !== 'number' || typeof h !== 'number') return
    const c = conteggi.get(p) ?? new Map<number, number>(); const q = Math.round((z - h) * 1000) / 1000
    c.set(q, (c.get(q) ?? 0) + 1); conteggi.set(p, c)
  })
  const quotePiani = Object.fromEntries([...conteggi].map(([p, c]) => [p, [...c].sort((a, b) => b[1] - a[1])[0]![0]]))
  const elementi: ElementoBim[] = els.map(({ e, tipo }, i) => {
    const v = vals[i]!
    const q: ElementoBim['q'] = {}
    for (const [k, nomiQ] of QUANTITA) {
      for (const n of nomiQ) { const x = v[n]; if (typeof x === 'number') { q[k] = arrotonda(x); break } }
    }
    const categoria = CATEGORIA[tipo] ?? 'altro'
    if (categoria !== 'zona') { delete q.pavimento; delete q.soffitto; delete q.pareti; delete q.porte }
    else { const pn = perimetroNettoZona(q); if (pn !== undefined) q.perimetroNetto = pn }
    if (categoria !== 'muro') { delete q.facciaInterna; delete q.facciaEsterna }
    if (categoria !== 'copertura') { delete q.grondaie; delete q.colmi; delete q.displuvi; delete q.compluvi }
    if (categoria !== 'porta' && categoria !== 'finestra' && categoria !== 'lucernario') delete q.vano
    const hAlzata = v.Stair_DefaultRiserHeight
    quantitaDerivate(categoria, q, typeof hAlzata === 'number' ? hAlzata : undefined)
    const piano = String(v['§piano'] ?? '')
    if (!piano) senzaPiano++
    const zona = categoria === 'zona' ? [v.Zone_ZoneNumber, v.Zone_ZoneName].filter(Boolean).join(' ') : ''
    const assegnazioni = leggiAssegnazioni(v['§assegnazioni'])
    const stato = v.Category_RenovationStatus ? STATO[String(v.Category_RenovationStatus)] ?? String(v.Category_RenovationStatus) : undefined
    return {
      guid: e.elementId.guid.toUpperCase(),
      id: String(v.General_ElementID || zona || e.elementId.guid.slice(0, 8)),
      categoria, tipo,
      nome: String(v.Construction_CompositeName || v.Construction_ProfileName || v.General_LibraryPartName || zona || tipo),
      piano, ...(stato ? { stato } : {}), ...(classi.get(e.elementId.guid.toUpperCase())?.length ? { classificazione: classi.get(e.elementId.guid.toUpperCase())! } : {}), q, strati: strati.get(e.elementId.guid) ?? [], ...(assegnazioni.length ? { assegnazioni } : {}),
    }
  })
  if (senzaPiano && defPiano) avvisi.push(`${senzaPiano} elementi senza piano`)
  return { fonte: 'archicad', nome, letto: new Date().toISOString(), elementi, proprietaMancanti: mancanti, ...(avvisi.length ? { avvisi } : {}), ...(Object.keys(quotePiani).length ? { quotePiani } : {}) }
}

/* ── Scrittura: le assegnazioni nel progetto Archicad ───────────────────── */

export interface ScritturaElemento {
  guid: string
  /** Le voci e lo stato; assenti = non si toccano (si scrive solo «In assegnazione»). */
  assegnazioni?: AssegnazioneBim[]
  stato?: StatoComputo
  /** «In assegnazione»: sì / no; assente = non si tocca. */
  inAssegnazione?: boolean
}
export interface EsitoScrittura {
  elementi: number; scritti: number; errori: string[]
  /** I GUID degli elementi non scritti (bloccati, in un modulo collegato, non riservati in Teamwork…). */
  falliti: string[]
  /** «In assegnazione» richiesta, ma il progetto non ha la proprietà. */
  senzaInAssegnazione?: boolean
}

/** Le voci memorizzate adesso in Archicad, per GUID (maiuscolo): si guardano prima di riscriverle. */
export async function leggiAssegnazioniArchicad(chiama: ChiamaArchicad, guid: string[]): Promise<Map<string, AssegnazioneBim[]>> {
  const out = new Map<string, AssegnazioneBim[]>()
  const prop = proprietaQuadra((await chiama('API.GetAllPropertyNames'))?.properties ?? []).assegnazioni
  if (!prop) return out
  const propertyId = (await chiama('API.GetPropertyIds', { properties: [prop] }))?.properties?.[0]?.propertyId
  if (!propertyId) throw new Error('Archicad non ha dato gli identificativi delle proprietà di Quadra')
  for (const b of blocchi(guid, 500)) {
    const r = await chiama('API.GetPropertyValuesOfElements', { elements: b.map((g) => ({ elementId: { guid: g } })), properties: [{ propertyId }] })
    ;(r?.propertyValuesForElements ?? []).forEach((pe: { propertyValues?: unknown[] }, i: number) => {
      const v = valore(pe?.propertyValues?.[0])
      const l = typeof v === 'string' ? leggiAssegnazioni(v) : []
      if (l.length) out.set(b[i]!.toUpperCase(), l)
    })
  }
  return out
}

/**
 * Scrive in Archicad, per ogni elemento dato, le tre proprietà di Quadra:
 * Assegnazioni, Voci EP e Stato computo. Un elemento senza voci si scrive
 * comunque (vuoto, «da computare»): così una voce tolta in Quadra sparisce
 * anche dal modello. Le proprietà devono esistere (Gestione proprietà).
 */
export async function scriviArchicad(chiama: ChiamaArchicad, elementi: ScritturaElemento[]): Promise<EsitoScrittura> {
  const nomi: NomeProprieta[] = (await chiama('API.GetAllPropertyNames'))?.properties ?? []
  const quadra = proprietaQuadra(nomi)
  const mancanti = proprietaMancanti(quadra)
  if (mancanti.length) throw new Error(`In Archicad mancano le proprietà ${mancanti.map((x) => `«${x}»`).join(', ')}: vanno create una volta in Gestione proprietà (tipo Testo, disponibili per tutte le classificazioni)`)
  const chiavi = (['assegnazioni', 'voci', 'stato', 'inAssegnazione'] as const).filter((k) => quadra[k])
  const ids = (await chiama('API.GetPropertyIds', { properties: chiavi.map((k) => quadra[k]) }))?.properties ?? []
  const pid = Object.fromEntries(chiavi.map((k, i) => [k, ids[i]?.propertyId])) as Partial<Record<ChiaveQuadra, { guid: string }>>
  if ((['assegnazioni', 'voci', 'stato'] as const).some((k) => !pid[k])) throw new Error('Archicad non ha dato gli identificativi delle proprietà di Quadra')
  const testo = (value: string) => ({ type: 'string', status: 'normal', value })
  const righe = elementi.flatMap((e) => {
    const elementId = { guid: e.guid }
    return [
      ...(e.assegnazioni ? [
        { elementId, propertyId: pid.assegnazioni, propertyValue: testo(codificaAssegnazioni(e.assegnazioni)) },
        { elementId, propertyId: pid.voci, propertyValue: testo([...new Set(e.assegnazioni.map((a) => a.codice))].join('; ')) },
      ] : []),
      ...(e.stato ? [{ elementId, propertyId: pid.stato, propertyValue: testo(e.stato) }] : []),
      ...(e.inAssegnazione !== undefined && pid.inAssegnazione ? [{ elementId, propertyId: pid.inAssegnazione, propertyValue: testo(e.inAssegnazione ? 'sì' : '') }] : []),
    ]
  })
  const errori: string[] = []
  const falliti = new Set<string>()
  for (const b of blocchi(righe, 600)) {
    const r = await chiama('API.SetPropertyValuesOfElements', { elementPropertyValues: b })
    ;(r?.executionResults ?? []).forEach((x: { success?: boolean; error?: { message?: string } }, i: number) => {
      if (x?.success === false) { falliti.add(b[i]!.elementId.guid); if (errori.length < 5) errori.push(x.error?.message || 'errore') }
    })
  }
  const senzaInAssegnazione = !pid.inAssegnazione && elementi.some((e) => e.inAssegnazione !== undefined)
  return { elementi: elementi.length, scritti: elementi.length - falliti.size, errori, falliti: [...falliti], ...(senzaInAssegnazione ? { senzaInAssegnazione } : {}) }
}
