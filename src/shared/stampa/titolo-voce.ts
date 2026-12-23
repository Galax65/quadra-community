/**
 * IL TITOLO IN GRASSETTO di una voce («Titolo breve in grassetto»), uguale in tutte le
 * stampe: ogni voce ha il suo, così numero e tariffa sono sempre in grassetto. Se
 * l'estesa comincia già col titolo, sotto si stampa solo il seguito: niente si ripete
 * e niente si perde.
 */
const LUNGO = 200

/** Un testo unico e lungo: in grassetto va la prima frase, non tutto. */
function primaFrase(t: string): string {
  const frase = /^[\s\S]{20,160}?[.;:](?=\s)/.exec(t)?.[0]
  if (frase) return frase
  const spazio = t.lastIndexOf(' ', 120)
  return t.slice(0, spazio > 0 ? spazio : 120)
}

/**
 * I prezzari regionali compongono la breve col CAPO dell'estesa più la sottovoce che la
 * chiude («RIMOZIONE DI CORDONATE In calcestruzzo»): il capo sta già nel titolo, sotto si
 * comincia da dove l'estesa prosegue. Solo se la sottovoce è davvero in fondo all'estesa
 * e il seguito è una frase nuova (maiuscola): altrimenti il testo resta intero.
 */
function senzaCapo(titolo: string, testo: string): string {
  const parole = titolo.split(/\s+/), del = [...testo.matchAll(/\S+/g)]
  let n = 0
  while (n < parole.length && del[n] && del[n]![0].toLowerCase() === parole[n]!.toLowerCase()) n++
  if (n < 2 || !del[n]) return testo
  const piatto = (t: string): string => t.replace(/\s+/g, ' ').toLowerCase()
  const seguito = testo.slice(del[n]!.index)
  return /^\p{Lu}/u.test(seguito) && piatto(seguito).endsWith(piatto(parole.slice(n).join(' '))) ? seguito : testo
}

export function titoloETesto(breve: string | undefined, esteso: string | undefined): { titolo: string; testo: string } {
  const testo = (esteso || breve || '').trim()
  let titolo = (breve || '').trim() || testo
  if (titolo === testo && testo.length > LUNGO) titolo = primaFrase(testo)
  if (!testo.toLowerCase().startsWith(titolo.toLowerCase())) return { titolo, testo: senzaCapo(titolo, testo) }
  const seguito = testo.slice(titolo.length)
  // una breve troncata a metà parola: il testo si stampa intero
  if (/[\p{L}\p{N}]$/u.test(titolo) && /^[\p{L}\p{N}]/u.test(seguito)) return { titolo, testo }
  return { titolo, testo: seguito.replace(/^[\s.,;:–—-]+/, '') }
}
