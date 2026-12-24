/** LA RICERCA DEI COMANDI, la parte pura: quali comandi rispondono alle parole scritte, e in che ordine. */

export interface ComandoRicerca {
  etichetta: string
  /** Dove sta: «File», «Questa pagina», la sezione dell'albero. */
  dove?: string
  /** Altre parole con cui lo si cerca. */
  cerca?: string
  titolo?: string
}

const piana = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/**
 * Tutte le parole scritte devono comparire (senza badare ad accenti e maiuscole). Prima chi ha tutte
 * le parole nel nome, e fra questi chi comincia così; poi chi le ha altrove. A pari merito resta
 * l'ordine dell'elenco. Senza parole, l'elenco com'è.
 */
export function cercaComandi<T extends ComandoRicerca>(elenco: readonly T[], testo: string, massimo = 60): T[] {
  const parole = piana(testo).split(/\s+/).filter(Boolean)
  if (!parole.length) return elenco.slice(0, massimo)
  const inizio = (nome: string, p: string): boolean => nome.split(/[^a-z0-9]+/).some((x) => x.startsWith(p))
  return elenco.map((c, i) => {
    const nome = piana(c.etichetta), tutto = `${nome} ${piana(c.dove || '')} ${piana(c.cerca || '')} ${piana(c.titolo || '')}`
    if (!parole.every((p) => tutto.includes(p))) return null
    const punti = parole.every((p) => inizio(nome, p)) ? 0 : parole.every((p) => nome.includes(p)) ? 1 : parole.some((p) => nome.includes(p)) ? 2 : 3
    return { c, i, punti }
  }).filter((x): x is { c: T; i: number; punti: number } => !!x)
    .sort((a, b) => a.punti - b.punti || a.i - b.i).slice(0, massimo).map((x) => x.c)
}
