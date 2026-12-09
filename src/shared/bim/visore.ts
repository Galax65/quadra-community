/**
 * IL VISORE 3D — la parte PURA: per ogni pezzo di geometria del file IFC
 * (l'entità #id, vedi MappaGeometria in ifc.ts) dice se si vede, di che stato
 * del computo è, se è fra le cose scelte e che chiave si spunta col clic.
 * Le stesse regole della pagina del modello: filtri per piano, tipo, stato di
 * ristrutturazione, struttura, materiale e «solo non computati», chiavi «guid|» (elemento) e «guid|strato».
 *
 * Il disegno (three.js, web-ifc) è in tools/lavoro/visore-bim.ts.
 */
import { NOME_CATEGORIA, SENZA_PIANO, passaFiltro, statoElemento, type CategoriaBim, type ElementoBim, type FiltroBim, type ModelloBim } from './modello'

/** Come si colora un pezzo: lo stato del computo, o «scelto», o «fuori» (non è nel modello letto: terreno, annotazioni…). */
export type StatoVisore = 'scelto' | 'computato' | 'parziale' | 'da computare' | 'fuori'

export interface FiltriVisore extends FiltroBim {
  /** '' = tutti i piani. */
  piano: string
  categoria: CategoriaBim | ''
  soloNonComputati: boolean
  /** «Isola»: si vedono solo le cose scelte. */
  isola?: boolean
}

export interface RifGeometria { guid: string; strato?: string }

export interface PezzoVisore {
  stato: StatoVisore
  visibile: boolean
  /** La chiave che il clic spunta o toglie; assente per i pezzi fuori dal modello. */
  chiave?: string
}

/** L'indice degli elementi per GUID: si fa una volta per modello. */
export const indiceElementi = (m: ModelloBim): Map<string, ElementoBim> => new Map(m.elementi.map((e) => [e.guid, e]))

/** È scelto: l'elemento intero, o lo strato, o (per l'elemento) almeno uno dei suoi strati. */
function scelto(e: ElementoBim, strato: string | undefined, sel: Set<string>): boolean {
  if (sel.has(`${e.guid}|`)) return true
  if (strato !== undefined) return sel.has(`${e.guid}|${strato}`)
  return e.strati.some((s) => sel.has(`${e.guid}|${s.chiave}`))
}

/**
 * Lo stato di un pezzo di geometria.
 * @param modo 'materiali': il clic su una parte spunta lo strato; 'elementi': l'elemento intero.
 */
export function pezzoVisore(
  rif: RifGeometria | undefined, el: Map<string, ElementoBim>, mis: Map<string, Set<string>>,
  sel: Set<string>, f: FiltriVisore, modo: 'materiali' | 'elementi',
): PezzoVisore {
  const e = rif ? el.get(rif.guid) : undefined
  // fuori dal modello: si vede solo senza filtri (fa da contesto), mai nell'isola
  if (!e) return { stato: 'fuori', visibile: !f.piano && !f.categoria && !f.stato && !f.nome && !f.materiale && !f.soloNonComputati && !f.isola }
  const strato = rif!.strato !== undefined && e.strati.some((s) => s.chiave === rif!.strato) ? rif!.strato : undefined
  // un pezzo senza strato è «fatto» solo se tutto l'elemento è misurato (non basta uno strato)
  const fatto = strato !== undefined ? mis.has(`${e.guid}|${strato}`) || mis.has(`${e.guid}|`) : statoElemento(e, mis) === 'computato'
  const stato: StatoVisore = scelto(e, strato, sel) ? 'scelto'
    : strato !== undefined ? (fatto ? 'computato' : 'da computare')
    : statoElemento(e, mis)
  // con un materiale scelto, di un elemento a strati si vedono solo gli strati di quel materiale
  const dello = strato === undefined || !f.materiale || e.strati.find((s) => s.chiave === strato)?.materiale === f.materiale
  const visibile = passaFiltro(e, f) && dello
    && (!f.soloNonComputati || !fatto)
    && (!f.isola || stato === 'scelto')
  const chiave = modo === 'materiali' && strato !== undefined ? `${e.guid}|${strato}` : `${e.guid}|`
  return { stato, visibile, chiave }
}

/** Il testo del cartellino sul pezzo sotto il mouse: che cos'è, dove sta, che voci lo misurano. */
export function descriviPezzo(rif: RifGeometria | undefined, el: Map<string, ElementoBim>, mis: Map<string, Set<string>>): { titolo: string; righe: string[] } {
  const e = rif ? el.get(rif.guid) : undefined
  if (!e) return { titolo: 'Fuori dal modello', righe: ['Non è fra gli elementi da computo letti dal file'] }
  const s = rif!.strato !== undefined ? e.strati.find((x) => x.chiave === rif!.strato) : undefined
  const voci = new Set([...(mis.get(`${e.guid}|`) ?? []), ...(s ? mis.get(`${e.guid}|${s.chiave}`) ?? [] : e.strati.flatMap((x) => [...(mis.get(`${e.guid}|${x.chiave}`) ?? [])]))])
  const righe = [
    `${NOME_CATEGORIA[e.categoria]} · ${e.nome}`,
    [e.piano || SENZA_PIANO, e.stato].filter(Boolean).join(' · '),
    ...(s ? [`strato: ${s.materiale}`] : []),
    voci.size ? `voci: ${[...voci].join(', ')}` : 'nessuna voce',
  ]
  return { titolo: e.id || e.nome, righe }
}
