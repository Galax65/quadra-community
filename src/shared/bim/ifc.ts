/**
 * LETTURA DI UN FILE IFC (IFC2x3, IFC4 e IFC4x3, formato testo STEP) → ModelloBim.
 *
 * Universale: non dipende dal programma che ha esportato il file. Legge
 *  - gli elementi costruttivi (muri, solai, travi, porte, zone…), con il piano;
 *  - le QUANTITÀ: gli insiemi Qto/BaseQuantities dello standard, e in più le
 *    quantità con nome italiano che Archicad aggiunge (facce dei muri, gronde…);
 *  - gli STRATI: le parti dell'elemento (IfcBuildingElementPart, o elementi
 *    dello stesso tipo aggregati, come esporta Archicad con «esplodi») con le
 *    loro quantità; altrimenti gli strati del materiale (IfcMaterialLayerSet),
 *    con area dell'elemento × spessore.
 * Niente geometria: per le quantità bastano gli insiemi di quantità del file. Una sola
 * eccezione: le zone IfcSpatialZone, che Archicad 30 esporta senza piano e senza
 * quantità (vedi zonaDaGeometria).
 * Niente quantità inventate: se il file non le ha, l'elemento resta senza.
 * Le UNITÀ sono quelle dichiarate dal file (millimetri, piedi…): il modello è
 * sempre in metri, metri quadrati e metri cubi.
 *
 * Modulo PURO: riceve il testo del file, restituisce il modello.
 */
import {
  PROPRIETA_QUADRA, chiaviStrati, codificaAssegnazioni, leggiAssegnazioni, perimetroNettoZona, quantitaDerivate,
  type AssegnazioneBim, type StatoComputo, type CategoriaBim, type ElementoBim, type ModelloBim, type QuantitaElemento, type StratoBim, type AperturaBim,
} from './modello'

/* ── STEP: entità e argomenti ───────────────────────────────────────────── */

type Val = string | number | null | Val[] | { r: number } | { e: string } | { t: string; v: Val }

interface Entita { tipo: string; grezzo: string; args?: Val[]; /** Dove sta nel testo: da «#» al «;» compreso. */ da: number; a: number }

/** Decodifica le stringhe STEP: \X2\…\X0\ (UTF-16), \X\hh (latin-1), \S\ e gli apici doppi. */
export function decodificaStep(s: string): string {
  return s
    .replace(/\\X2\\((?:[0-9A-F]{4})+)\\X0\\/g, (_, h: string) => String.fromCharCode(...(h.match(/.{4}/g) ?? []).map((x) => parseInt(x, 16))))
    .replace(/\\X4\\((?:[0-9A-F]{8})+)\\X0\\/g, (_, h: string) => (h.match(/.{8}/g) ?? []).map((x) => { const c = parseInt(x, 16); return c <= 0x10ffff ? String.fromCodePoint(c) : '' }).join(''))
    .replace(/\\P[A-I]\\/g, '') // la tabella dei caratteri per \S\: si legge come latin-1
    .replace(/\\X\\([0-9A-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\S\\(.)/g, (_, c: string) => String.fromCharCode(c.charCodeAt(0) + 128))
    .replace(/\\\\/g, '\\')
}

/** Il contrario: una stringa STEP fra apici (apici doppi, barre rovesciate raddoppiate, i caratteri non ASCII in \\X2\\…\\X0\\). */
export function codificaStep(s: string): string {
  const corpo = s.replace(/\\/g, '\\\\').replace(/'/g, "''")
    .replace(/[^\x20-\x7e]+/g, (t) => `\\X2\\${t.split('').map((c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')).join('')}\\X0\\`)
  return `'${corpo}'`
}

function leggiArgomenti(s: string): Val[] {
  let i = 0
  const n = s.length
  const salta = (): void => { while (i < n && /\s/.test(s[i]!)) i++ }
  function valore(): Val {
    salta()
    const c = s[i]
    if (c === "'") {
      let out = ''; i++
      for (;;) {
        if (i >= n) break
        if (s[i] === "'") { if (s[i + 1] === "'") { out += "'"; i += 2; continue } i++; break }
        out += s[i++]
      }
      return decodificaStep(out)
    }
    if (c === '(') {
      i++; const l: Val[] = []
      salta()
      while (i < n && s[i] !== ')') { l.push(valore()); salta(); if (s[i] === ',') i++; salta() }
      i++; return l
    }
    if (c === '#') { const m = /^#(\d+)/.exec(s.slice(i, i + 20))!; i += m[0].length; return { r: Number(m[1]) } }
    if (c === '$' || c === '*') { i++; return null }
    if (c === '.') { const j = s.indexOf('.', i + 1); const e = s.slice(i + 1, j); i = j + 1; return { e } }
    const tipo = /^[A-Z][A-Z0-9_]*(?=\s*\()/.exec(s.slice(i, i + 80))
    if (tipo) { i += tipo[0].length; salta(); const v = valore(); return { t: tipo[0], v: Array.isArray(v) && v.length === 1 ? v[0]! : v } }
    const num = /^[-+]?[0-9.]+(?:[Ee][-+]?\d+)?/.exec(s.slice(i, i + 40))
    if (num) { i += num[0].length; return Number(num[0]) }
    // valore non riconosciuto: si salta fino alla virgola
    while (i < n && s[i] !== ',' && s[i] !== ')') i++
    return null
  }
  const out = valore()
  return Array.isArray(out) ? out : []
}

/** Le entità della sezione DATA: #id → tipo e argomenti (letti quando servono). */
export function leggiStep(testo: string): Map<number, Entita> {
  const ent = new Map<number, Entita>()
  const inizio = testo.indexOf('DATA;')
  if (inizio < 0) throw new Error('Non è un file IFC (manca la sezione DATA)')
  const n = testo.length
  let i = inizio + 5
  while (i < n) {
    const h = testo.indexOf('#', i)
    if (h < 0) break
    // #123 = TIPO( … );   — gli apici possono contenere ; e )
    const m = /^#(\d+)\s*=\s*([A-Z0-9_]+)\s*\(/.exec(testo.slice(h, h + 120))
    if (!m) { i = h + 1; continue }
    let j = h + m[0].length - 1 // sulla parentesi aperta
    let prof = 0, apice = false
    for (; j < n; j++) {
      const c = testo[j]
      if (apice) { if (c === "'") apice = false; continue }
      if (c === "'") apice = true
      else if (c === '(') prof++
      else if (c === ')') { prof--; if (prof === 0) break }
    }
    const pv = testo.indexOf(';', j)
    ent.set(Number(m[1]), { tipo: m[2]!, grezzo: testo.slice(h + m[0].length - 1, j + 1), da: h, a: pv < 0 ? j + 1 : pv + 1 })
    i = j + 1
  }
  return ent
}

/* ── Dal file al modello ────────────────────────────────────────────────── */

const CATEGORIA: [RegExp, CategoriaBim][] = [
  // le varianti «StandardCase» ed «ElementedCase» dell'IFC4 sono lo stesso elemento
  [/^IFCWALL/, 'muro'], [/^IFCSLAB(STANDARDCASE|ELEMENTEDCASE)?$/, 'solaio'], [/^IFCROOF$/, 'copertura'], [/^IFCBEAM/, 'trave'],
  [/^IFCCOLUMN/, 'pilastro'], [/^IFC(FOOTING|PILE)$/, 'fondazione'], [/^IFCDOOR(STANDARDCASE)?$/, 'porta'],
  [/^IFCWINDOW(STANDARDCASE)?$/, 'finestra'], [/^IFC(STAIR|STAIRFLIGHT|RAMP|RAMPFLIGHT)$/, 'scala'], [/^IFCRAILING$/, 'parapetto'],
  [/^IFCCURTAINWALL$/, 'facciata'], [/^IFC(SPACE|SPATIALZONE)$/, 'zona'], [/^IFC(FURNISHINGELEMENT|FURNITURE|SYSTEMFURNITUREELEMENT|BUILDINGELEMENTPROXY|TRANSPORTELEMENT)$/, 'oggetto'],
  // l'IFC4 dà a ogni pezzo d'impianto la sua classe (IfcPipeSegment, IfcSanitaryTerminal…)
  [/^IFC(FLOW|DISTRIBUTION(ELEMENT|FLOWELEMENT|CONTROLELEMENT|CHAMBERELEMENT)|ENERGYCONVERSION)/, 'impianto'],
  [/^IFC((PIPE|DUCT|CABLE|CABLECARRIER)(SEGMENT|FITTING)|DUCTSILENCER|VALVE|DAMPER|PUMP|FAN|COMPRESSOR|TANK|FILTER|INTERCEPTOR|BOILER|BURNER|CHILLER|COIL|CONDENSER|COOLEDBEAM|COOLINGTOWER|EVAPORATOR|EVAPORATIVECOOLER|ENGINE|HEATEXCHANGER|HUMIDIFIER|TUBEBUNDLE|UNITARYEQUIPMENT|AIRTOAIRHEATRECOVERY|AIRTERMINAL|AIRTERMINALBOX|SANITARYTERMINAL|STACKTERMINAL|WASTETERMINAL|FIRESUPPRESSIONTERMINAL|MEDICALDEVICE|SPACEHEATER|LAMP|LIGHTFIXTURE|OUTLET|JUNCTIONBOX|SWITCHINGDEVICE|ELECTRICAPPLIANCE|ELECTRICDISTRIBUTIONBOARD|ELECTRICFLOWSTORAGEDEVICE|ELECTRICGENERATOR|ELECTRICMOTOR|ELECTRICTIMECONTROL|MOTORCONNECTION|PROTECTIVEDEVICE|PROTECTIVEDEVICETRIPPINGUNIT|SOLARDEVICE|TRANSFORMER|COMMUNICATIONSAPPLIANCE|AUDIOVISUALAPPLIANCE|ACTUATOR|ALARM|CONTROLLER|FLOWINSTRUMENT|FLOWMETER|SENSOR|UNITARYCONTROLELEMENT)$/, 'impianto'],
  [/^IFC((PLATE|MEMBER)(STANDARDCASE)?|COVERING|CHIMNEY|SHADINGDEVICE)$/, 'altro'],
]
/** La categoria di una classe IFC; i TIPI (IfcWallType, IfcFlowTerminalType…) non sono elementi da computo. */
const categoriaDi = (tipo: string): CategoriaBim | null => (/TYPE$/.test(tipo) ? null : CATEGORIA.find(([re]) => re.test(tipo))?.[1] ?? null)

/** Un locale: IfcSpace, o IfcSpatialZone (Archicad 30 può esportare così le zone). Il nome esteso è lo stesso argomento, e il Tag non c'è. */
const eZona = (tipo: string): boolean => tipo === 'IFCSPACE' || tipo === 'IFCSPATIALZONE'

/** Le quantità IFC (e quelle italiane di Archicad) → le quantità di Quadra, in ordine di preferenza. */
const QUANTITA: [QuantitaElemento, string[]][] = [
  ['volume', ['NetVolume', 'Volume (Netto)']],
  ['facciaInterna', ['Area Superficie del Muro sulla Faccia Interna (Netto)']],
  ['facciaEsterna', ['Area Superficie del Muro sulla Faccia Esterna (Netto)']],
  ['superficie', ['NetSideArea', 'NetArea', 'NetSurfaceArea', 'TotalSurfaceArea', 'Area Superficie']],
  ['superficieSuperiore', ['Area Superficie Superiore (Netto)']],
  ['superficieInferiore', ['Area Superficie Inferiore (Netto)', 'Area di Superficie Inferiore Falda (Netto)']],
  ['superficieBordi', ['Area Superficie Bordo (Netto)']],
  ['areaPianta', ['NetFootprintArea', 'NetFloorArea', 'Area']], // «Area» di Archicad è l'area in pianta (General_Area)
  ['lunghezza', ['Length', 'Lunghezza 3D', 'Lunghezza']],
  ['altezza', ['Height', 'Altezza']],
  ['perimetro', ['NetPerimeter', 'Perimeter', 'GrossPerimeter', 'Perimetro di Pianta']],
  ['pavimento', ['NetFloorArea']],
  ['soffitto', ['NetCeilingArea']],
  ['pareti', ['NetWallArea']],
  ['porte', ['Sommatoria larg. porte']],
  ['percorso', ['Lunghezza Linea di Passo']],
  ['alzate', ['Area di Superficie Frontale Scala']],
  ['numeroAlzate', ['Numero di Alzate (totale)']],
  ['numeroPedate', ['Numero di Pedate (totale)']],
  ['lunghezzaPianta', ['Lunghezza Orizzontale Linea di Riferimento']],
  ['grondaie', ['Lunghezza Gronde']],
  ['colmi', ['Lunghezza Colmi']],
  ['displuvi', ['Lunghezza Displuvi']],
  ['compluvi', ['Lunghezza Compluvi']],
]

/** Lo stato di ristrutturazione, in italiano come dal collegamento con Archicad. */
const STATO: Record<string, string> = { new: 'Nuovo', existing: 'Esistente', 'to be demolished': 'Da demolire', demolished: 'Da demolire', demolish: 'Da demolire' }

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '')

const GUID_ARCHICAD = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/i

/**
 * Per il visore 3D: l'entità del file che porta la geometria (#id) → l'elemento
 * del modello (guid) e, per le parti di un elemento composto, lo strato.
 * Le entità figlie che non sono strati (pezzi di un assieme, rampe di una
 * scala…) portano all'elemento che le contiene.
 */
export type MappaGeometria = Map<number, { guid: string; strato?: string }>

/**
 * @param geometria se c'è, si riempie con la mappa per il visore 3D (stesse
 *   regole della lettura: stesso GUID, stesse chiavi degli strati).
 */
export function leggiIfc(testo: string, nomeFile = 'modello.ifc', geometria?: MappaGeometria): ModelloBim {
  const E = leggiStep(testo)
  const args = (id: number): Val[] => {
    const e = E.get(id); if (!e) return []
    return (e.args ??= leggiArgomenti(e.grezzo))
  }
  const ref = (v: Val | undefined): number | null => (v && typeof v === 'object' && 'r' in v ? v.r : null)
  const refs = (v: Val | undefined): number[] => (Array.isArray(v) ? v.map(ref).filter((x): x is number => x !== null) : [])
  const testoDi = (v: Val | undefined): string => (typeof v === 'string' ? v : v && typeof v === 'object' && 't' in v ? testoDi(v.v) : '')
  const numeroDi = (v: Val | undefined): number | null => {
    if (typeof v === 'number') return v
    if (v && typeof v === 'object' && 't' in v) return numeroDi(v.v)
    return null
  }
  const perTipo = new Map<string, number[]>()
  for (const [id, e] of E) { const l = perTipo.get(e.tipo) ?? []; l.push(id); perTipo.set(e.tipo, l) }
  const di = (tipo: string): number[] => perTipo.get(tipo) ?? []

  // le unità del file → metri, m², m³ (senza dichiarazione: già in metri)
  const PREFISSO: Record<string, number> = { KILO: 1e3, HECTO: 1e2, DECA: 10, DECI: 1e-1, CENTI: 1e-2, MILLI: 1e-3, MICRO: 1e-6 }
  const sigla = (v: Val | undefined): string => (v && typeof v === 'object' && 'e' in v ? v.e : '')
  /** Quanti metri (m², m³) vale un'unità del file; null se non è una lunghezza, un'area o un volume. */
  function fattoreUnita(id: number | null, giri = 0): number | null {
    const e = id === null ? undefined : E.get(id)
    if (!e || giri > 5) return null
    const a = args(id!)
    if (e.tipo === 'IFCSIUNIT') {
      const esp = ({ METRE: 1, SQUARE_METRE: 2, CUBIC_METRE: 3 } as Record<string, number>)[sigla(a[3])]
      return esp ? (PREFISSO[sigla(a[2])] ?? 1) ** esp : null
    }
    if (e.tipo.startsWith('IFCCONVERSIONBASEDUNIT')) { // piedi, pollici: tanti di un'altra unità
      const m = args(ref(a[3]) ?? -1); const v = numeroDi(m[0]); const base = fattoreUnita(ref(m[1]), giri + 1)
      return v && base ? v * base : null
    }
    return null
  }
  const unita = { LENGTHUNIT: 1, AREAUNIT: 1, VOLUMEUNIT: 1 }
  for (const u of refs(args(ref(args(di('IFCPROJECT')[0] ?? -1)[8]) ?? di('IFCUNITASSIGNMENT')[0] ?? -1)[0])) {
    const k = sigla(args(u)[1]) as keyof typeof unita; const f = fattoreUnita(u)
    if (f && k in unita) unita[k] = f
  }
  const metri = (v: number | null): number | null => (v === null ? null : v * unita.LENGTHUNIT)
  const UNITA_DI: Record<string, keyof typeof unita> = { IFCQUANTITYLENGTH: 'LENGTHUNIT', IFCQUANTITYAREA: 'AREAUNIT', IFCQUANTITYVOLUME: 'VOLUMEUNIT' }

  // piani: contenimento e aggregazione
  const piano = new Map<number, string>()
  const genitore = new Map<number, number>()
  const nomePiano = (id: number): string => (E.get(id)?.tipo === 'IFCBUILDINGSTOREY' ? testoDi(args(id)[2]) || testoDi(args(id)[7]) : '')
  const contenuti: [number, number[]][] = [] // in un locale, non in un piano: il piano è quello del locale
  for (const r of di('IFCRELCONTAINEDINSPATIALSTRUCTURE')) {
    const a = args(r); const g = ref(a[5]) ?? -1, p = nomePiano(g)
    if (p) for (const x of refs(a[4])) piano.set(x, p)
    else if (E.get(g)?.tipo === 'IFCSPACE') contenuti.push([g, refs(a[4])])
  }
  for (const r of di('IFCRELAGGREGATES')) {
    const a = args(r); const g = ref(a[4]); if (g === null) continue
    const p = nomePiano(g)
    for (const x of refs(a[5])) { genitore.set(x, g); if (p) piano.set(x, p) } // le zone stanno nel piano per aggregazione
  }
  for (const [g, l] of contenuti) {
    let s: number | undefined = g, passi = 0
    while (s !== undefined && !piano.has(s) && passi++ < 20) s = genitore.get(s) // un locale dentro un altro
    const p = s === undefined ? undefined : piano.get(s)
    if (p) for (const x of l) if (!piano.has(x)) piano.set(x, p)
  }
  // IfcSpatialZone: che cosa contiene (aggregato, contenuto o solo richiamato), e il piano che passa a chi non ne ha uno
  const dentro = new Map<number, number[]>()
  if (di('IFCSPATIALZONE').length) {
    const legami: [number, number[]][] = [
      ...di('IFCRELAGGREGATES').map((r): [number, number[]] => [ref(args(r)[4]) ?? -1, refs(args(r)[5])]),
      ...['IFCRELCONTAINEDINSPATIALSTRUCTURE', 'IFCRELREFERENCEDINSPATIALSTRUCTURE'].flatMap(di).map((r): [number, number[]] => [ref(args(r)[5]) ?? -1, refs(args(r)[4])]),
    ]
    for (const [g, l] of legami) {
      const p = nomePiano(g)
      if (p) for (const x of l) if (E.get(x)?.tipo === 'IFCSPATIALZONE' && !piano.has(x)) piano.set(x, p)
      if (E.get(g)?.tipo === 'IFCSPATIALZONE') dentro.set(g, [...(dentro.get(g) ?? []), ...l])
    }
    const scendi = (z: number, visti: Set<number>): void => {
      if (visti.has(z)) return
      visti.add(z)
      const p = piano.get(z)
      for (const x of dentro.get(z) ?? []) { if (p && !piano.has(x)) piano.set(x, p); if (dentro.has(x)) scendi(x, visti) }
    }
    for (const z of dentro.keys()) if (piano.has(z)) scendi(z, new Set())
  }
  // le quote dei piani (Elevation), per metterli in ordine dal basso
  const quotePiani: Record<string, number> = {}
  for (const id of di('IFCBUILDINGSTOREY')) {
    const n = nomePiano(id); const z = metri(numeroDi(args(id)[9]))
    if (n && z !== null && !(n in quotePiani)) quotePiani[n] = z
  }
  // proprietà, quantità, tipo, materiale
  const definizioni = new Map<number, number[]>()
  for (const r of di('IFCRELDEFINESBYPROPERTIES')) {
    const a = args(r); const v = a[5]
    // l'IFC4 ammette più insiemi in una relazione sola: IFCPROPERTYSETDEFINITIONSET((#1,#2))
    const dd = v && typeof v === 'object' && 't' in v ? (ref(v.v) !== null ? [ref(v.v)!] : refs(v.v)) : ref(v) !== null ? [ref(v)!] : []
    for (const x of refs(a[4])) { const l = definizioni.get(x) ?? []; l.push(...dd); definizioni.set(x, l) }
  }
  const tipoOggetto = new Map<number, string>(), tipoDi = new Map<number, number>()
  for (const r of di('IFCRELDEFINESBYTYPE')) {
    const a = args(r); const t = ref(a[5]); if (t === null) continue
    const nome = testoDi(args(t)[2])
    for (const x of refs(a[4])) { tipoDi.set(x, t); if (nome) tipoOggetto.set(x, nome) }
  }
  // le classificazioni (IfcClassificationReference: identificativo e nome), per le regole
  const classi = new Map<number, string[]>()
  for (const r of di('IFCRELASSOCIATESCLASSIFICATION')) {
    const a = args(r); const c = ref(a[5]); if (c === null || E.get(c)?.tipo !== 'IFCCLASSIFICATIONREFERENCE') continue
    const v = [testoDi(args(c)[1]), testoDi(args(c)[2])].map((x) => x.trim()).filter(Boolean)
    if (!v.length) continue
    for (const x of refs(a[4])) classi.set(x, [...new Set([...(classi.get(x) ?? []), ...v])])
  }
  const materiale = new Map<number, number>()
  for (const r of di('IFCRELASSOCIATESMATERIAL')) {
    const a = args(r); const m = ref(a[5]); if (m === null) continue
    for (const x of refs(a[4])) materiale.set(x, m)
  }

  /** Il materiale di un elemento o, se non ne ha uno suo, del suo tipo: molti programmi lo scrivono solo lì. */
  const materialeDi = (id: number): number | undefined => materiale.get(id) ?? materiale.get(tipoDi.get(id) ?? -1)
  const classiDi = (id: number): string[] => classi.get(id) ?? classi.get(tipoDi.get(id) ?? -1) ?? []

  /** Le quantità di un oggetto: nome → valore (le BaseQuantities/Qto_ vincono sulle altre). */
  function quantita(id: number): Map<string, number> {
    const out = new Map<string, number>()
    const insiemi = (definizioni.get(id) ?? []).filter((d) => E.get(d)?.tipo === 'IFCELEMENTQUANTITY')
    insiemi.sort((x, y) => Number(/^(BaseQuantities|Qto_)/.test(testoDi(args(y)[2]))) - Number(/^(BaseQuantities|Qto_)/.test(testoDi(args(x)[2]))))
    for (const d of insiemi) {
      for (const q of refs(args(d)[5])) {
        const e = E.get(q); if (!e || !/^IFCQUANTITY/.test(e.tipo)) continue
        const a = args(q); const nome = testoDi(a[0]); const v = numeroDi(a[3])
        const k = UNITA_DI[e.tipo] // la quantità può avere un'unità sua; se no, quella del progetto
        if (nome && v !== null && !out.has(nome)) out.set(nome, k ? v * (fattoreUnita(ref(a[2])) ?? unita[k]) : v)
      }
    }
    return out
  }
  // le aperture: IfcRelVoidsElement (elemento → apertura), IfcRelFillsElement (apertura → serramento)
  const vuoti = new Map<number, number[]>(), riempie = new Map<number, number>()
  for (const r of di('IFCRELVOIDSELEMENT')) { const a = args(r); const x = ref(a[4]), o = ref(a[5]); if (x !== null && o !== null) vuoti.set(x, [...(vuoti.get(x) ?? []), o]) }
  for (const r of di('IFCRELFILLSELEMENT')) { const a = args(r); const o = ref(a[4]), x = ref(a[5]); if (x !== null && o !== null) riempie.set(o, x) }
  /**
   * Un'apertura con la sua superficie, com'è nel file: le quantità dell'apertura
   * (superficie, o larghezza × altezza), o quelle del serramento che la riempie.
   * Se il file non ne dà nessuna, l'apertura resta senza.
   */
  function apertura(o: number): AperturaBim {
    const a = args(o), s = riempie.get(o), as = s === undefined ? [] : args(s)
    const q = quantita(o), qs = s === undefined ? new Map<string, number>() : quantita(s)
    const prod = (x?: number | null, y?: number | null): number | undefined => (x && y ? x * y : undefined)
    const area = [q.get('Area'), q.get('GrossArea'), prod(q.get('Width'), q.get('Height')), qs.get('Area'), qs.get('GrossArea'), prod(metri(numeroDi(as[8])), metri(numeroDi(as[9])))].find((x) => x !== undefined && x > 0)
    return { guid: testoDi(a[0]), nome: testoDi(as[2]) || testoDi(a[2]) || 'apertura', ...(area !== undefined ? { area: Math.round(area * 1e6) / 1e6 } : {}) }
  }
  /** Una nicchia non attraversa il muro: non è un'apertura da dedurre. */
  const nicchia = (o: number): boolean => { const a = args(o), p = a[8]; return (!!p && typeof p === 'object' && 'e' in p && p.e === 'RECESS') || /^(recess|nicchia)$/i.test(testoDi(a[4])) }

  /** Le proprietà di un oggetto: «Insieme.Nome» e «Nome» → testo. */
  function proprieta(id: number): Map<string, string> {
    const out = new Map<string, string>()
    // prima le proprietà dell'elemento, poi quelle del suo tipo (HasPropertySets)
    for (const d of [...(definizioni.get(id) ?? []), ...refs(args(tipoDi.get(id) ?? -1)[5])]) {
      if (E.get(d)?.tipo !== 'IFCPROPERTYSET') continue
      const insieme = testoDi(args(d)[2])
      for (const p of refs(args(d)[4])) {
        const tp = E.get(p)?.tipo
        if (tp !== 'IFCPROPERTYSINGLEVALUE' && tp !== 'IFCPROPERTYENUMERATEDVALUE') continue
        const a = args(p); const nome = testoDi(a[0]); const v = Array.isArray(a[2]) ? a[2][0] : a[2]
        const t = testoDi(v) || (numeroDi(v) !== null ? String(numeroDi(v)) : '')
        if (!nome || !t) continue
        if (!out.has(`${insieme}.${nome}`)) out.set(`${insieme}.${nome}`, t)
        if (!out.has(nome)) out.set(nome, t)
      }
    }
    return out
  }
  function nomeMateriale(m: number | undefined): string {
    if (m === undefined) return ''
    const e = E.get(m); if (!e) return ''
    const a = args(m)
    if (e.tipo === 'IFCMATERIAL') return testoDi(a[0])
    if (e.tipo === 'IFCMATERIALLIST') return refs(a[0]).map((x) => nomeMateriale(x)).filter(Boolean).join(' + ')
    if (e.tipo === 'IFCMATERIALLAYERSETUSAGE') return testoDi(args(ref(a[0]) ?? -1)[1]) || ''
    if (e.tipo === 'IFCMATERIALLAYER') return nomeMateriale(ref(a[0]) ?? undefined)
    // IFC4: più materiali senza spessori (Constituent), o i profili di travi e pilastri
    if (e.tipo === 'IFCMATERIALPROFILESETUSAGE') return nomeMateriale(ref(a[0]) ?? undefined)
    if (e.tipo === 'IFCMATERIALCONSTITUENTSET' || e.tipo === 'IFCMATERIALPROFILESET') return [...new Set(refs(a[2]).map((x) => nomeMateriale(ref(args(x)[2]) ?? undefined)).filter(Boolean))].join(' + ') || testoDi(a[0])
    return testoDi(a[0])
  }
  /** Gli strati del materiale (IfcMaterialLayerSet): materiale e spessore. */
  function stratiMateriale(m: number | undefined): { materiale: string; spessore: number }[] {
    if (m === undefined) return []
    let id = m
    if (E.get(id)?.tipo === 'IFCMATERIALLAYERSETUSAGE') id = ref(args(id)[0]) ?? -1
    if (E.get(id)?.tipo !== 'IFCMATERIALLAYERSET') return []
    return refs(args(id)[0]).map((l) => ({ materiale: nomeMateriale(ref(args(l)[0]) ?? undefined) || testoDi(args(l)[3]) || 'Strato', spessore: metri(numeroDi(args(l)[1])) ?? 0 }))
  }

  const punto = (v: Val | undefined): number[] | null => (Array.isArray(v) && v.length >= 3 && v.every((x) => typeof x === 'number') ? v as number[] : null)
  /** La quota (metri) di un IfcLocalPlacement, sommando i genitori; null se un asse non è verticale. */
  function quotaDi(pl: number | null, giri = 0): number | null {
    if (pl === null) return 0
    if (E.get(pl)?.tipo !== 'IFCLOCALPLACEMENT' || giri > 20) return null
    const a = args(pl); const asse = ref(a[1])
    if (asse === null || E.get(asse)?.tipo !== 'IFCAXIS2PLACEMENT3D') return null
    const x = args(asse); const o = punto(args(ref(x[0]) ?? -1)[0]); const su = ref(x[1])
    const z = su === null ? [0, 0, 1] : punto(args(su)[0])
    if (!o || !z || Math.abs(z[0]!) > 1e-6 || Math.abs(z[1]!) > 1e-6 || z[2]! <= 0) return null
    const sopra = quotaDi(ref(a[0]), giri + 1)
    return sopra === null ? null : sopra + o[2]! * unita.LENGTHUNIT
  }
  /** Le facce del solido (ogni faccia: il contorno e gli eventuali fori), in metri; null se la forma non è fra queste. */
  function facce(forma: number): number[][][][] | null {
    const e = E.get(forma); if (!e) return null
    const a = args(forma); const m = (p: number[]): number[] => p.map((x) => x * unita.LENGTHUNIT)
    if (e.tipo === 'IFCPOLYGONALFACESET' || e.tipo === 'IFCTRIANGULATEDFACESET') {
      const l = args(ref(a[0]) ?? -1)[0]; if (!Array.isArray(l)) return null
      const p = l.map(punto); const rimando = a[e.tipo === 'IFCPOLYGONALFACESET' ? 3 : 4]
      const anello = (v: Val | undefined): number[][] | null => {
        if (!Array.isArray(v)) return null
        const q = v.map((i) => p[(Array.isArray(rimando) ? Number(rimando[Number(i) - 1]) : Number(i)) - 1])
        return q.length > 2 && q.every((x): x is number[] => !!x) ? q.map(m) : null
      }
      const out = e.tipo === 'IFCTRIANGULATEDFACESET' ? (Array.isArray(a[3]) ? a[3].map((t) => [anello(t)]) : [])
        : refs(a[2]).map((f) => { const x = args(f); return [anello(x[0]), ...(Array.isArray(x[1]) ? x[1].map(anello) : [])] })
      return out.length && out.every((f) => f.every(Boolean)) ? out as number[][][][] : null
    }
    if (e.tipo === 'IFCFACETEDBREP') {
      const out = refs(args(ref(a[0]) ?? -1)[0]).map((f) => {
        const bordi = refs(args(f)[0]); bordi.sort((x, y) => Number(E.get(y)?.tipo === 'IFCFACEOUTERBOUND') - Number(E.get(x)?.tipo === 'IFCFACEOUTERBOUND'))
        return bordi.map((b) => refs(args(ref(args(b)[0]) ?? -1)[0]).map((c) => punto(args(c)[0])))
      })
      return out.length && out.every((f) => f.length && f.every((r) => r.length > 2 && r.every(Boolean))) ? out.map((f) => f.map((r) => (r as number[][]).map(m))) : null
    }
    return null
  }
  /** L'area in pianta di una faccia: il contorno meno i fori. */
  const inPianta = (f: number[][][]): number => {
    const area = (r: number[][]): number => Math.abs(r.reduce((t, p, i) => { const q = r[(i + 1) % r.length]!; return t + p[0]! * q[1]! - q[0]! * p[1]! }, 0)) / 2
    return f.slice(1).reduce((t, r) => t - area(r), area(f[0]!))
  }
  const quotaPiani = di('IFCBUILDINGSTOREY').flatMap((s) => {
    const z = quotaDi(ref(args(s)[5])); const n = nomePiano(s)
    return z !== null && n && ref(args(s)[5]) !== null ? [{ n, z }] : []
  }).sort((x, y) => x.z - y.z)
  /**
   * IL PIANO E IL PAVIMENTO DI UNA ZONA DALLA SUA FORMA, quando il file non li dice. Il
   * piano è il più alto che sta sotto la base (con mezzo metro di margine, per i pavimenti
   * ribassati). Il pavimento è il fondo del solido, solo se è tutto alla stessa quota e la
   * parte di sopra ha la stessa pianta: con un fondo a gradini o parti a sbalzo non si
   * ricava niente, e la zona resta senza.
   */
  function zonaDaGeometria(a: Val[]): { piano?: string; pavimento?: number } {
    const corpo = refs(args(ref(a[6]) ?? -1)[2]).filter((r) => testoDi(args(r)[1]) === 'Body').flatMap((r) => refs(args(r)[3]))
    const f = corpo.length === 1 ? facce(corpo[0]!) : null
    if (!f) return {}
    const zmin = Math.min(...f.flat(2).map((p) => p[2]!))
    const base = ref(a[5]) === null ? null : quotaDi(ref(a[5]))
    if (base === null) return {} // senza posto, o girata: né la quota né la pianta sono sicure
    const p = quotaPiani.filter((x) => x.z <= base + zmin + 0.5).at(-1)?.n
    const fondo = f.filter((x) => x.flat().every((q) => q[2]! - zmin < 1e-3)).reduce((t, x) => t + inPianta(x), 0)
    const meta = f.reduce((t, x) => t + inPianta(x), 0) / 2
    return { ...(p ? { piano: p } : {}), ...(fondo > 0 && Math.abs(meta - fondo) <= fondo * 0.002 ? { pavimento: fondo } : {}) }
  }

  const arrotonda = (x: number): number => Math.round(x * 1e6) / 1e6
  const candidati = [...perTipo.keys()].filter((t) => categoriaDi(t))
  // una IfcSpatialZone che raggruppa altri locali, o altri elementi senza quantità sue, non è un locale: contarla raddoppierebbe
  const raggruppa = (id: number): boolean => {
    const l = E.get(id)?.tipo === 'IFCSPATIALZONE' ? dentro.get(id) ?? [] : []
    return l.some((x) => eZona(E.get(x)?.tipo ?? '')) || (l.length > 0 && !quantita(id).size)
  }
  const ids = candidati.flatMap((t) => di(t)).filter((id) => !raggruppa(id))
  // chi sta in una IfcSpatialZone resta un elemento a sé: la zona non è un assieme
  const insiemeIds = new Set(ids.filter((id) => E.get(id)?.tipo !== 'IFCSPATIALZONE'))
  // figli di un elemento: le parti (strati) e i pezzi di un assieme, che non si contano a parte
  const figli = new Map<number, number[]>()
  for (const [x, g] of genitore) if (insiemeIds.has(g)) { const l = figli.get(g) ?? []; l.push(x); figli.set(g, l) }

  const elementi: ElementoBim[] = []
  let senzaPiano = 0, daForma = 0, soloLorde = 0
  for (const id of ids) {
    const g = genitore.get(id)
    if (g !== undefined && insiemeIds.has(g)) continue // pezzo di un elemento: lo rappresenta il genitore
    const e = E.get(id)!
    const a = args(id)
    const categoria0 = categoriaDi(e.tipo)!
    const predef = a.at(-1)
    const categoria: CategoriaBim = categoria0 === 'solaio' && predef && typeof predef === 'object' && 'e' in predef && predef.e === 'ROOF' ? 'copertura' : categoria0
    const globalId = testoDi(a[0])
    const nomeIfc = testoDi(a[2])
    const tag = eZona(e.tipo) ? '' : testoDi(a[7])
    const guidElemento = GUID_ARCHICAD.test(tag) ? tag.toUpperCase() : globalId
    geometria?.set(id, { guid: guidElemento })
    const pr = proprieta(id)
    const qs = quantita(id)
    if ((qs.has('GrossVolume') && !qs.has('NetVolume') && !qs.has('Volume (Netto)')) || (qs.has('GrossSideArea') && !qs.has('NetSideArea'))) soloLorde++
    const q: ElementoBim['q'] = {}
    for (const [k, nomi] of QUANTITA) {
      for (const n of nomi) { const v = qs.get(n); if (v !== undefined) { q[k] = arrotonda(v); break } }
    }
    // spessore e larghezza: Width è lo spessore di muri e solai, la larghezza degli altri
    const w = qs.get('Width') ?? qs.get('Larghezza') ?? qs.get('Spessore')
    if (w !== undefined) { if (['muro', 'solaio', 'copertura'].includes(categoria)) q.spessore = arrotonda(w); else q.larghezza = arrotonda(w) }
    // serramenti: la superficie del vano (Area della Qto, o larghezza × altezza dell'elemento)
    if (categoria === 'porta' || categoria === 'finestra') {
      const area = qs.get('Area') ?? qs.get('GrossArea')
      const h = metri(numeroDi(a[8])); const l = metri(numeroDi(a[9]))
      if (area !== undefined) q.vano = arrotonda(area)
      else if (h && l) q.vano = arrotonda(h * l)
      if (h && q.altezza === undefined) q.altezza = arrotonda(h)
      if (l && q.larghezza === undefined) q.larghezza = arrotonda(l)
      delete q.superficie
    }
    if (categoria === 'zona') {
      if (q.pavimento === undefined && q.areaPianta !== undefined) q.pavimento = q.areaPianta
      delete q.areaPianta
      if (e.tipo === 'IFCSPATIALZONE' && (q.pavimento === undefined || !piano.has(id))) {
        const z = zonaDaGeometria(a)
        if (z.piano && !piano.has(id)) piano.set(id, z.piano)
        if (z.pavimento && q.pavimento === undefined) { q.pavimento = arrotonda(z.pavimento); daForma++ }
      }
      const pn = perimetroNettoZona(q); if (pn !== undefined) q.perimetroNetto = pn
    } else { delete q.pavimento; delete q.porte }
    if (categoria !== 'muro') { delete q.facciaInterna; delete q.facciaEsterna }
    // scale: la larghezza è quella della rampa; poi le quantità ricavate (pedate, pedate e alzate)
    if (categoria === 'scala') { const lr = qs.get('Larghezza di Default Scala'); if (lr !== undefined) q.larghezza = arrotonda(lr) }
    quantitaDerivate(categoria, q, qs.get('Altezza di Default Alzata'))

    // per il vuoto per pieno: la superficie lorda e le singole aperture (anche quelle forate nelle parti)
    const forabile = categoria === 'muro' || categoria === 'solaio' || categoria === 'copertura'
    const lorda = categoria === 'muro' ? qs.get('GrossSideArea') : forabile ? qs.get('GrossArea') : undefined
    const aperture = forabile && vuoti.size ? [...new Set([id, ...(figli.get(id) ?? [])].flatMap((x) => vuoti.get(x) ?? []))].filter((o) => !nicchia(o)).map(apertura) : undefined

    // strati: le parti dell'elemento, o gli strati del materiale
    let strati: StratoBim[] = []
    const parti = (figli.get(id) ?? []).filter((x) => E.get(x)?.tipo === 'IFCBUILDINGELEMENTPART' || E.get(x)?.tipo === e.tipo)
    if (parti.length) {
      const mats = parti.map((x) => nomeMateriale(materialeDi(x)) || testoDi(args(x)[2]) || 'Strato')
      const chiavi = chiaviStrati(mats)
      strati = parti.map((x, i) => {
        const qp = quantita(x); const sq: StratoBim['q'] = {}
        const area = qp.get('Area Proiettata Componente (Netta)') ?? qp.get('NetArea') ?? qp.get('NetSideArea')
        const vol = qp.get('Volume Componente (Netto)') ?? qp.get('NetVolume')
        const sp = qp.get('Spessore Componente') ?? qp.get('Width')
        if (area !== undefined) sq.area = arrotonda(area)
        if (vol !== undefined) sq.volume = arrotonda(vol)
        if (sp !== undefined) sq.spessore = arrotonda(sp)
        geometria?.set(x, { guid: guidElemento, strato: chiavi[i]! })
        const ls = qp.get('GrossArea') ?? qp.get('GrossSideArea')
        return { chiave: chiavi[i]!, materiale: mats[i]!, q: sq, ...(forabile && ls !== undefined ? { lorda: arrotonda(ls) } : {}) }
      })
    } else {
      const ls = stratiMateriale(materialeDi(id))
      if (ls.length) {
        const chiavi = chiaviStrati(ls.map((l) => l.materiale))
        const area = categoria === 'muro' ? q.superficie : q.superficie ?? q.areaPianta
        strati = ls.map((l, i) => ({
          chiave: chiavi[i]!, materiale: l.materiale,
          q: { spessore: arrotonda(l.spessore), ...(area !== undefined ? { area, volume: arrotonda(area * l.spessore) } : {}) },
          ...(lorda !== undefined ? { lorda: arrotonda(lorda) } : {}),
        }))
      }
    }

    const nome = pr.get('Struttura Composta') || pr.get('Profilo') || tipoOggetto.get(id) || testoDi(a[4]) || (eZona(e.tipo) ? testoDi(a[7]) : '') || nomeMateriale(materialeDi(id)) || e.tipo.replace(/^IFC/, '').toLowerCase()
    const p = piano.get(id) ?? (g !== undefined ? piano.get(g) : undefined) ?? ''
    if (!p) senzaPiano++
    // le voci assegnate, se il file le porta (Pset «Quadra»: da Archicad, o salvato da Quadra)
    const assegnazioni = leggiAssegnazioni([...pr].find(([k]) => k.includes('.') && norm(k) === norm(`${PROPRIETA_QUADRA.gruppo}${PROPRIETA_QUADRA.assegnazioni}`))?.[1])
    const stato0 = pr.get('Renovation Status') || pr.get('Stato Ristrutturazione') || pr.get('Status') || ''
    const stato = STATO[stato0.toLowerCase()] ?? (stato0 || undefined)
    elementi.push({
      guid: guidElemento,
      id: eZona(e.tipo) ? [nomeIfc, testoDi(a[7])].filter(Boolean).join(' ') : nomeIfc || globalId,
      categoria, tipo: e.tipo, nome, piano: p, ...(stato ? { stato } : {}), ...(classiDi(id).length ? { classificazione: classiDi(id) } : {}), q, strati, ...(lorda !== undefined ? { lorda: arrotonda(lorda) } : {}), ...(aperture ? { aperture } : {}), ...(assegnazioni.length ? { assegnazioni } : {}),
    })
  }
  if (geometria) {
    // le entità figlie (anche di più livelli) che non sono strati: all'elemento che le contiene
    for (const x of genitore.keys()) {
      if (geometria.has(x)) continue
      let g = genitore.get(x); let passi = 0
      while (g !== undefined && !geometria.has(g) && passi++ < 20) g = genitore.get(g)
      const d = g !== undefined ? geometria.get(g) : undefined
      if (d) geometria.set(x, { guid: d.guid })
    }
  }
  const avvisi: string[] = []
  if (daForma) avvisi.push(`Il file non dà la superficie di ${daForma === 1 ? '1 zona' : `${daForma} zone`} (IfcSpatialZone): il pavimento è ricavato dalla forma, il perimetro e le pareti mancano. «⟳ Archicad» li legge tutti`)
  if (senzaPiano) avvisi.push(`${senzaPiano} elementi senza piano`)
  const senzaQuantita = elementi.filter((x) => !Object.keys(x.q).length && !x.strati.length).length
  if (senzaQuantita) avvisi.push(`${senzaQuantita} elementi senza quantità nel file (esportare con le quantità IFC attive)`)
  if (soloLorde) avvisi.push(`${soloLorde === 1 ? '1 elemento ha' : `${soloLorde} elementi hanno`} superfici o volumi solo lordi: Quadra legge i netti, e non prende gli uni per gli altri (esportare anche le quantità nette)`)
  // quello che sta in un piano o in un locale e Quadra non legge: si dice, non si salta in silenzio
  const nonLetti = new Map<string, number>()
  for (const r of di('IFCRELCONTAINEDINSPATIALSTRUCTURE')) for (const x of refs(args(r)[4])) {
    const t = E.get(x)?.tipo
    if (t && !categoriaDi(t) && !/^IFC(ANNOTATION|GRID|VIRTUALELEMENT|OPENINGELEMENT|OPENINGSTANDARDCASE|BUILDINGELEMENTPART|DISTRIBUTIONPORT|PORT)$/.test(t)) nonLetti.set(t, (nonLetti.get(t) ?? 0) + 1)
  }
  if (nonLetti.size) avvisi.push(`Tipi del file che Quadra non legge: ${[...nonLetti].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t, n]) => `${t} (${n})`).join(', ')}`)
  return { fonte: 'ifc', nome: nomeFile, letto: new Date().toISOString(), elementi, ...(avvisi.length ? { avvisi } : {}), ...(Object.keys(quotePiani).length ? { quotePiani } : {}) }
}

/* ── Le assegnazioni dentro il file IFC ─────────────────────────────────── */

const B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$'
/** Un GlobalId IFC nuovo (22 caratteri, 128 bit casuali). */
function nuovoGlobalId(): string {
  const b = new Uint8Array(16)
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(b); else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256)
  let n = 0n
  for (const x of b) n = (n << 8n) | BigInt(x)
  let out = ''
  for (let i = 0; i < 22; i++) { out = B64[Number(n & 63n)]! + out; n >>= 6n }
  return out
}

export interface DatiIfcElemento { assegnazioni: AssegnazioneBim[]; stato: StatoComputo }
export interface EsitoIfc { testo: string; elementi: number; sostituiti: number }

/**
 * IL FILE IFC CON LE VOCI: una copia del file in cui ogni elemento dato porta
 * un Pset «Quadra» (Assegnazioni, Voci EP, Stato computo), come lo esporta
 * Archicad dal gruppo di proprietà con lo stesso nome. I Pset «Quadra» che il
 * file aveva già si tolgono (con le loro relazioni): restano solo quelli nuovi.
 * Il resto del file non si tocca. Riaprendo la copia, le assegnazioni si
 * rileggono (leggiIfc) e il lavoro si riprende.
 */
export function scriviAssegnazioniIfc(testo: string, dati: Map<string, DatiIfcElemento>): EsitoIfc {
  const E = leggiStep(testo)
  const args = (id: number): Val[] => { const e = E.get(id)!; return (e.args ??= leggiArgomenti(e.grezzo)) }
  const testoDi = (v: Val | undefined): string => (typeof v === 'string' ? v : '')
  // gli elementi del file, con lo stesso GUID che dà leggiIfc
  const idDi = new Map<string, number>()
  for (const [id, e] of E) {
    if (!categoriaDi(e.tipo)) continue
    const a = args(id)
    const tag = eZona(e.tipo) ? '' : testoDi(a[7])
    idDi.set(GUID_ARCHICAD.test(tag) ? tag.toUpperCase() : testoDi(a[0]), id)
  }
  // i Pset «Quadra» di prima, con le loro proprietà e relazioni: via
  const vecchi = new Set([...E].filter(([, e]) => e.tipo === 'IFCPROPERTYSET').map(([id]) => id).filter((id) => norm(testoDi(args(id)[2])) === norm(PROPRIETA_QUADRA.gruppo)))
  const via: Entita[] = []
  for (const id of vecchi) {
    via.push(E.get(id)!)
    for (const p of args(id)[4] as Val[] ?? []) { const r = p && typeof p === 'object' && 'r' in p ? E.get(p.r) : undefined; if (r) via.push(r) }
  }
  for (const [id, e] of E) {
    if (e.tipo !== 'IFCRELDEFINESBYPROPERTIES') continue
    const d = args(id)[5]
    if (d && typeof d === 'object' && 'r' in d && vecchi.has(d.r)) via.push(e)
  }
  let out = testo
  for (const e of via.sort((x, y) => y.da - x.da)) {
    const fine = out[e.a] === '\r' ? e.a + 2 : out[e.a] === '\n' ? e.a + 1 : e.a
    out = out.slice(0, e.da) + out.slice(fine)
  }
  // le righe nuove, in fondo alla sezione DATA
  const storia = [...E].find(([, e]) => e.tipo === 'IFCOWNERHISTORY')?.[0]
  const oh = storia !== undefined ? `#${storia}` : '$'
  let n = Math.max(0, ...E.keys()) + 1
  const righe: string[] = []
  let elementi = 0
  for (const [guid, d] of dati) {
    const el = idDi.get(guid); if (el === undefined) continue
    elementi++
    const valori: [string, string][] = [
      [PROPRIETA_QUADRA.assegnazioni, codificaAssegnazioni(d.assegnazioni)],
      [PROPRIETA_QUADRA.voci, [...new Set(d.assegnazioni.map((a) => a.codice))].join('; ')],
      [PROPRIETA_QUADRA.stato, d.stato],
    ]
    const ids = valori.map(([nome, v]) => { const id = n++; righe.push(`#${id}=IFCPROPERTYSINGLEVALUE(${codificaStep(nome)},$,IFCTEXT(${codificaStep(v)}),$);`); return id })
    const ps = n++
    righe.push(`#${ps}=IFCPROPERTYSET('${nuovoGlobalId()}',${oh},${codificaStep(PROPRIETA_QUADRA.gruppo)},$,(${ids.map((x) => `#${x}`).join(',')}));`)
    righe.push(`#${n++}=IFCRELDEFINESBYPROPERTIES('${nuovoGlobalId()}',${oh},$,$,(#${el}),#${ps});`)
  }
  const fineDati = out.lastIndexOf('ENDSEC;')
  if (fineDati < 0) throw new Error('Il file IFC non ha la fine della sezione DATA')
  out = out.slice(0, fineDati) + (righe.length ? righe.join('\n') + '\n' : '') + out.slice(fineDati)
  return { testo: out, elementi, sostituiti: vecchi.size }
}
