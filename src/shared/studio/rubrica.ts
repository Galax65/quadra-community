/**
 * LA RUBRICA DELLO STUDIO: committenti, enti e imprese con recapiti e codici, in comune fra i computer
 * (memoria-studio, un file nella cartella dello studio). In «Dati del lavoro» se ne sceglie uno e i suoi
 * valori si COPIANO nel lavoro: il .quadra resta completo da solo, e correggere la rubrica non cambia
 * i lavori già fatti. Un nome entra nella rubrica solo se lo si aggiunge: sono dati personali.
 */
import { impostaDati, type Lavoro } from '../lavoro/modello'
import { datiContabilita, impostaContabilita, type DatiContabilita } from '../lavoro/contabilita'
import type { CampoDatiGenerali } from '../dati-generali'

export const CHIAVE_RUBRICA = 'quadra:rubrica'
export type Genere = 'ente' | 'committente' | 'impresa'
/** Che cosa si compila in un lavoro. */
export type RuoloRubrica = 'committente' | 'impresa'
export const GENERI: { id: Genere; nome: string }[] = [
  { id: 'ente', nome: 'Ente o stazione appaltante' }, { id: 'committente', nome: 'Committente privato' }, { id: 'impresa', nome: 'Impresa' },
]
export type CampoContatto = 'nome' | 'indirizzo' | 'cf' | 'pec' | 'rappresentante' | 'qualita' | 'nascita' | 'inps' | 'inail' | 'cassaEdile' | 'cciaa' | 'rea'
export type Contatto = { id: string; genere: Genere } & Partial<Record<CampoContatto, string>>

type Dove = { dato: CampoDatiGenerali } | { ct: keyof DatiContabilita; soloPubblico?: boolean }
/** Ogni campo della scheda e il posto che ha nel lavoro. */
const POSTI: Record<RuoloRubrica, { campo: CampoContatto; etichetta: string; dove: Dove }[]> = {
  committente: [
    { campo: 'nome', etichetta: 'Nome', dove: { dato: 'committente' } },
    { campo: 'indirizzo', etichetta: 'Indirizzo', dove: { dato: 'indirizzoCommittente' } },
    { campo: 'cf', etichetta: 'Codice fiscale', dove: { ct: 'committenteCF', soloPubblico: true } },
    { campo: 'pec', etichetta: 'PEC', dove: { ct: 'pecCommittente' } },
  ],
  impresa: [
    { campo: 'nome', etichetta: 'Nome', dove: { dato: 'impresa' } },
    { campo: 'indirizzo', etichetta: 'Sede', dove: { ct: 'impresaSede' } },
    { campo: 'cf', etichetta: 'C.F. / P. IVA', dove: { ct: 'impresaCF' } },
    { campo: 'pec', etichetta: 'PEC', dove: { ct: 'impresaPec' } },
    { campo: 'rappresentante', etichetta: 'Rappresentante', dove: { ct: 'rappresentante' } },
    { campo: 'qualita', etichetta: 'In qualità di', dove: { ct: 'rappresentanteQualita' } },
    { campo: 'nascita', etichetta: 'Nato', dove: { ct: 'rappresentanteNascita', soloPubblico: true } },
    { campo: 'inps', etichetta: 'INPS', dove: { ct: 'inps', soloPubblico: true } },
    { campo: 'inail', etichetta: 'INAIL', dove: { ct: 'inail', soloPubblico: true } },
    { campo: 'cassaEdile', etichetta: 'Cassa edile', dove: { ct: 'cassaEdile', soloPubblico: true } },
    { campo: 'cciaa', etichetta: 'Camera di commercio', dove: { ct: 'cciaa', soloPubblico: true } },
    { campo: 'rea', etichetta: 'REA', dove: { ct: 'rea', soloPubblico: true } },
  ],
}
export const ruoloDi = (g: Genere): RuoloRubrica => (g === 'impresa' ? 'impresa' : 'committente')
/** I campi della scheda di un contatto. */
export const campiDi = (g: Genere): { campo: CampoContatto; etichetta: string }[] => POSTI[ruoloDi(g)]
/** I posti che questo lavoro ha: nel privato alcuni non ci sono. */
const postiIn = (l: Lavoro, r: RuoloRubrica) => POSTI[r].filter((p) => !('soloPubblico' in p.dove && p.dove.soloPubblico && datiContabilita(l).privato))

/* ── La memoria ────────────────────────────────────────────────────────── */

type Memoria = Pick<Storage, 'getItem' | 'setItem'>
const memoria = (): Memoria | null => { try { return globalThis.localStorage ?? null } catch { return null } }
const piano = (s: string | undefined): string => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

export function normalizzaRubrica(x: unknown): Contatto[] {
  const visti = new Set<string>()
  return (Array.isArray(x) ? x as Record<string, unknown>[] : []).flatMap((c) => {
    if (!c || typeof c.id !== 'string' || !c.id || visti.has(c.id) || !GENERI.some((g) => g.id === c.genere)) return []
    const genere = c.genere as Genere, out: Contatto = { id: c.id, genere }
    for (const { campo } of campiDi(genere)) if (typeof c[campo] === 'string' && (c[campo] as string).trim()) out[campo] = (c[campo] as string).trim()
    if (!out.nome) return []
    visti.add(c.id); return [out]
  })
}
export function leggiRubrica(m: Memoria | null = memoria()): Contatto[] { try { return normalizzaRubrica(JSON.parse(m?.getItem(CHIAVE_RUBRICA) || '[]')) } catch { return [] } }
export function scriviRubrica(cc: Contatto[], m: Memoria | null = memoria()): boolean { try { m?.setItem(CHIAVE_RUBRICA, JSON.stringify(normalizzaRubrica(cc))); return !!m } catch { return false } }

/** Tutte le parole scritte, dovunque nella scheda; in ordine di nome. */
export function cercaContatti(cc: Contatto[], testo: string, ruolo?: RuoloRubrica): Contatto[] {
  const parole = piano(testo).split(' ').filter(Boolean)
  return cc.filter((c) => (!ruolo || ruoloDi(c.genere) === ruolo) && parole.every((p) => piano(campiDi(c.genere).map(({ campo }) => c[campo] ?? '').join(' ')).includes(p)))
    .sort((a, b) => a.nome!.localeCompare(b.nome!, 'it'))
}

/* ── Il lavoro e la rubrica ────────────────────────────────────────────── */

type Valori = Partial<Record<CampoContatto, string>>
export function valoriNelLavoro(l: Lavoro, r: RuoloRubrica): Valori {
  const dc = datiContabilita(l) as unknown as Record<string, unknown>, out: Valori = {}
  for (const p of postiIn(l, r)) out[p.campo] = String(('dato' in p.dove ? l.dati[p.dove.dato] : dc[p.dove.ct as string]) ?? '').trim()
  return out
}
export interface Cambio { etichetta: string; prima: string; dopo: string }
/** Che cosa cambia nel lavoro copiandoci questo contatto. */
export function cambiCopiando(l: Lavoro, r: RuoloRubrica, c: Contatto): Cambio[] {
  const ora = valoriNelLavoro(l, r)
  return postiIn(l, r).map((p) => ({ etichetta: p.etichetta, prima: ora[p.campo]!, dopo: c[p.campo] ?? '' })).filter((x) => x.prima !== x.dopo)
}
/** Copia il contatto nel lavoro. Quello che la scheda non ha si svuota: se no resterebbe il dato di un altro. */
export function copiaNelLavoro(l: Lavoro, r: RuoloRubrica, c: Contatto): Lavoro {
  const dati: Record<string, string> = {}, ct: Record<string, string | undefined> = {}
  for (const p of postiIn(l, r)) { if ('dato' in p.dove) dati[p.dove.dato] = c[p.campo] ?? ''; else ct[p.dove.ct as string] = c[p.campo] || undefined }
  return impostaContabilita(impostaDati(l, dati), ct as Partial<DatiContabilita>)
}

/**
 * Il committente (o l'impresa) del lavoro è nella rubrica? `nuovi`: quello che il lavoro ha e la scheda no,
 * o ha diverso; `mancano`: quello che ha solo la scheda. Di due omonimi vale quello che somiglia di più.
 */
export interface Confronto { nome: string; contatto: Contatto | null; nuovi: string[]; mancano: string[] }
export function confronta(l: Lavoro, r: RuoloRubrica, cc: Contatto[]): Confronto {
  const v = valoriNelLavoro(l, r), nome = v.nome ?? ''
  const prove = (nome ? cc : []).filter((c) => ruoloDi(c.genere) === r && piano(c.nome) === piano(nome)).map((c): Confronto => {
    const cambi = cambiCopiando(l, r, c)
    return { nome, contatto: c, nuovi: cambi.filter((x) => x.prima).map((x) => x.etichetta), mancano: cambi.filter((x) => !x.prima).map((x) => x.etichetta) }
  }).sort((a, b) => a.nuovi.length - b.nuovi.length || a.mancano.length - b.mancano.length)
  return prove[0] ?? { nome, contatto: null, nuovi: [], mancano: [] }
}
/** Il committente (o l'impresa) del lavoro nella rubrica: nuovo, o la sua scheda aggiornata. Quello che il lavoro non ha resta nella scheda. */
export function conContattoDelLavoro(cc: Contatto[], l: Lavoro, r: RuoloRubrica, id: string): Contatto[] {
  const { nome, contatto } = confronta(l, r, cc); if (!nome) return cc
  const v = Object.fromEntries(Object.entries(valoriNelLavoro(l, r)).filter(([, x]) => x))
  if (contatto) return cc.map((c) => (c === contatto ? { ...c, ...v } : c))
  return [...cc, { id, genere: r === 'impresa' ? 'impresa' : datiContabilita(l).privato ? 'committente' : 'ente', ...v }]
}
