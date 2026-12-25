/**
 * LE PARTI DI UN FILE: che cosa si usa in QUESTO file. Un `.quadra` può essere solo il calcolo di
 * un corrispettivo per una gara, solo un computo privato, o un lavoro intero: la barra, la pagina
 * iniziale e le cartelle mostrano le parti scelte. Non dice che opera è (pubblica o privata) né che
 * cosa fa lo studio (l'incarico, incarico.ts): quelli restano nei dati del lavoro.
 *
 * Un file che non lo dice le ha TUTTE, come prima. Spegnere una parte la nasconde e basta: i dati
 * restano, e tornano riaccendendola. La contabilità misura il computo, quindi lo porta con sé; i
 * corrispettivi sono una pagina del computo, e da soli contano quando il computo non c'è.
 *
 * PURO.
 */
import { attiDi } from './atti'
import type { Lavoro } from './modello'
import { parcelleDi } from './parcelle'

export type Parte = 'computo' | 'contabilita' | 'documenti' | 'corrispettivi'

export const PARTI: { id: Parte; nome: string; nota: string }[] = [
  { id: 'computo', nome: 'Computo', nota: 'computo, prezzi, analisi, quadro economico, cronoprogramma, misure da tavole e modello, corrispettivi' },
  { id: 'contabilita', nome: 'Contabilità', nota: 'contratto, SAL, perizie, cantiere (porta con sé il computo)' },
  { id: 'documenti', nome: 'Documenti', nota: 'elaborati, pratiche e atti, fase per fase' },
  { id: 'corrispettivi', nome: 'Corrispettivi', nota: 'le parcelle, anche senza computo' },
]
const TUTTE: Parte[] = PARTI.map((p) => p.id)
export const nomeParte = (p: Parte): string => PARTI.find((x) => x.id === p)!.nome

/** Le scelte della pagina iniziale. */
export const SCELTE_FILE: { id: string; titolo: string; nota: string; parti: Parte[] }[] = [
  { id: 'corrispettivi', titolo: 'Solo corrispettivi', nota: 'una parcella, senza computo né altri dati', parti: ['corrispettivi'] },
  { id: 'computo', titolo: 'Solo computo', nota: 'computo, prezzi, analisi, quadro economico', parti: ['computo'] },
  { id: 'contabilita', titolo: 'Computo e contabilità', nota: 'anche contratto, SAL, perizie, cantiere', parti: ['computo', 'contabilita'] },
  { id: 'documenti', titolo: 'Documenti senza computo', nota: 'gli elaborati e le pratiche, fase per fase', parti: ['documenti'] },
  { id: 'completo', titolo: 'Lavoro completo', nota: 'tutto, dal progetto al collaudo', parti: TUTTE },
]

/**
 * Com'è scritta nel file: solo parti note, una volta, nell'ordine di PARTI; undefined = tutte.
 * `corrispettivi` da soli contano senza computo: col computo ci sono già.
 */
export function normalizzaParti(x: unknown): Parte[] | undefined {
  if (!Array.isArray(x)) return undefined
  const s = new Set(TUTTE.filter((p) => x.includes(p)))
  if (s.has('contabilita')) s.add('computo')
  if (s.has('computo')) s.add('corrispettivi')
  return !s.size || s.size === TUTTE.length ? undefined : TUTTE.filter((p) => s.has(p))
}

/** Le parti scelte; null = tutte (file che non lo dice). */
export function partiDi(l: Lavoro | null | undefined): Set<Parte> | null {
  const p = normalizzaParti(l?.parti)
  return p ? new Set(p) : null
}
export const haParte = (l: Lavoro | null | undefined, p: Parte): boolean => partiDi(l)?.has(p) ?? true

export function impostaParti(l: Lavoro, parti: readonly Parte[] | undefined): Lavoro {
  const p = normalizzaParti(parti)
  const { parti: prima, documento, ...resto } = l
  // una parte che questa versione non conosce (scritta da una più recente) resta nel file
  const ignote = Array.isArray(prima) ? prima.filter((x) => !TUTTE.includes(x)) : []
  // un documento da solo (l.documento) resta tale finché non si aggiunge altro
  return p ? { ...resto, parti: [...p, ...ignote], ...(documento && p.join() === 'documenti' ? { documento } : {}) } : resto
}

/** Il file fatto per un documento solo: la sua voce, o null. */
export const documentoSolo = (l: Lavoro | null | undefined): string | null => (l?.documento && normalizzaParti(l.parti)?.join() === 'documenti' ? l.documento : null)

const n = (q: number, uno: string, molti: string): string | null => (q ? `${q} ${q === 1 ? uno : molti}` : null)

/** Che cosa c'è dentro una parte, in parole («1 contratto, 3 SAL»); '' se è vuota. Documenti ha il suo stato: qui non si vede. */
export function contenutoParte(l: Lavoro, p: Parte): string {
  const di = (...x: (string | null)[]): string => x.filter(Boolean).join(', ')
  if (p === 'computo') return di(
    n(l.revisioni.filter((r) => r.tipo === 'computo').length, 'computo', 'computi'), n(l.analisi.length, 'analisi', 'analisi'),
    n(l.tavole?.length ?? 0, 'tavola misurata', 'tavole misurate'), l.bim ? 'il modello BIM' : null)
  if (p === 'contabilita') {
    const a = attiDi(l)
    return di(
      n(l.revisioni.filter((r) => r.tipo === 'contratto').length, 'contratto', 'contratti'), n(l.revisioni.filter((r) => r.tipo === 'perizia').length, 'perizia', 'perizie'),
      n(l.avanzamenti.length, 'avanzamento', 'avanzamenti'), n(a.giornale.length + a.liberi.length + a.riserve.length + a.economie.length, 'atto di cantiere', 'atti di cantiere'))
  }
  return p === 'corrispettivi' ? di(n(parcelleDi(l).length, 'parcella', 'parcelle')) : ''
}

/** Le parti spente che contengono dati: la barra le nomina, perché niente sembri sparito. */
export const partiNascoste = (l: Lavoro): Parte[] => TUTTE.filter((p) => !haParte(l, p) && !!contenutoParte(l, p))

/**
 * Dopo una modifica: una parte spenta che prima era vuota e adesso ha dei dati si accende (un
 * computo promosso a contratto, una proposta accettata). Quello che si è appena fatto si vede.
 */
export function accendiCioCheNasce(prima: Lavoro, dopo: Lavoro): Lavoro {
  const accese = partiDi(dopo)
  if (!accese || prima === dopo) return dopo
  const nate = TUTTE.filter((p) => !accese.has(p) && !contenutoParte(prima, p) && !!contenutoParte(dopo, p))
  return nate.length ? impostaParti(dopo, [...accese, ...nate]) : dopo
}

/** Da dove si comincia aprendo il file: l'ultima tappa che si vede, i corrispettivi da soli, o la pagina iniziale (null). */
export function apreCon(l: Lavoro): string | null {
  if (!haParte(l, 'computo')) return haParte(l, 'corrispettivi') && !haParte(l, 'documenti') ? 'pagina:corrispettivi' : null
  const viste = haParte(l, 'contabilita') ? l.revisioni : l.revisioni.filter((r) => r.tipo === 'computo')
  return viste.at(-1)?.id ?? null
}
