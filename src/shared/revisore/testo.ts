/** Le parole di una descrizione, per i confronti del Revisore. Modulo PURO. */
import type { Articolo } from '../lavoro/modello'
import { parole } from '../prezzari/cerca-simile'

const VUOTE = new Set('a ad al allo alla ai agli alle con col da dal dallo dalla dai dagli dalle di del dello della dei degli delle d e ed o od in nel nello nella nei negli nelle il lo la i gli le l un uno una per su sul sulla sui sugli sulle tra fra'.split(' '))

/** I numeri come si scrivono in Italia. Pronti una volta: `toLocaleString` li rifà ogni volta, e su migliaia di avvisi si sente. */
export const DUE = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' as unknown as boolean })
export const TRE = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 3, useGrouping: 'always' as unknown as boolean })

/** Una frase come « scavo di sbancamento »: ` ${inizio}` ci trova una parola, o più parole, dal loro inizio. */
export const frase = (t: string): string => ` ${parole(t).join(' ')} `
/** C'è una di queste forme? Ognuna è l'inizio di una parola («scav»), o più parole («rete elettrosaldat»). */
export const contiene = (f: string, forme: readonly string[]): boolean => forme.some((x) => f.includes(` ${x}`))

/** Senza quello che la descrizione esclude: «escluso il trasporto» non è un trasporto. Finisce al punto o a «compreso». */
const senzaEsclusi = (t: string): string => t.replace(/\b(?:esclus[oaie]|eccettuat[oaie]|ad esclusione|ad eccezione)\b(?:(?!\bcompres)[^.;])*/gi, ' ')

export interface TestoArticolo {
  /** La descrizione breve, come frase. */
  titolo: string
  /** Breve ed estesa, senza quello che escludono. */
  tutto: string
  /** Le parole piene della breve, ordinate, e i suoi numeri. */
  parole: string[]
  numeri: string
}
const letti = new WeakMap<Articolo, TestoArticolo>()
/** I testi di un articolo: si preparano una volta (un articolo cambiato è un oggetto nuovo). */
export function testoDi(a: Articolo): TestoArticolo {
  let t = letti.get(a)
  if (!t) {
    const pp = parole(a.descrizione).filter((w) => !VUOTE.has(w))
    t = { titolo: frase(a.descrizione), tutto: frase(senzaEsclusi(`${a.descrizione}. ${a.estesa ?? ''}`)), parole: pp.filter((w) => !/\d/.test(w)).sort(), numeri: pp.filter((w) => /\d/.test(w)).sort().join(' ') }
    letti.set(a, t)
  }
  return t
}
/** I numeri e le parole di un testo che un altro non ha. */
export function nonIn(testo: string, altro: string): string[] {
  const c = new Set(parole(altro))
  return [...new Set(parole(testo))].filter((w) => !VUOTE.has(w) && !c.has(w))
}
