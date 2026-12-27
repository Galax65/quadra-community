/**
 * Lettura dei numeri scritti nell'interfaccia: SEMPRE all'italiana (virgola decimale, punto delle
 * migliaia), qualunque sia la lingua del computer. È così che Quadra li mostra e li stampa: fino
 * alla 3.15.0 decideva la lingua di sistema, e con un sistema in inglese «100.000» valeva cento.
 *
 * Perché serve: un `<input type="number">` restituisce il valore in forma
 * canonica — punto decimale, mai separatori delle migliaia — qualunque lingua
 * usi chi digita. Chi scrive «5,086» su un computer italiano ottiene la stringa
 * «5.086»: letta con le regole italiane diventa cinquemilaottantasei, e un
 * ribasso del 5,086% si trasforma in un ribasso del 5086%, con un certificato
 * di pagamento da milioni di euro di segno sbagliato. È successo davvero, ed è
 * il motivo per cui campi numerici e campi di testo hanno due letture distinte.
 */

const pulisci = (v: string | null | undefined): string => String(v ?? '').trim().replace(/[\s  ]/g, '')

/** Valore di un `<input type="number">`: arriva sempre col punto decimale («33,333» è «33.333»). */
export function leggiNumeroCampo(v: string | null | undefined): number | null {
  const s = pulisci(v)
  if (!s) return null
  const n = Number(s.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/**
 * Valore di un campo di TESTO in cui si scrive un numero: qui valgono i
 * separatori italiani, perché è così che il programma i numeri li mostra.
 */
export function leggiNumeroTesto(v: string | null | undefined): number | null {
  const s = pulisci(v)
  if (!s) return null
  const sep = s.match(/[.,]/g) || []
  let s2 = s
  if (sep.length) {
    const ultimo = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','))
    const dopo = s.length - ultimo - 1
    const car = s[ultimo]
    // Un separatore delle migliaia è SEMPRE seguito da tre cifre: se ne seguono
    // una o due, quello è il decimale, in qualunque lingua. Con tre cifre resta
    // l'ambiguità («5.086»): vale la regola italiana, il punto separa le migliaia.
    // Uno zero davanti non apre mai le migliaia: «0.125» è un decimale.
    const decimaleQui = dopo !== 3 ? true : (sep.length === 1 && (car === ',' || /^[-+]?0?$/.test(s.slice(0, ultimo))))
    s2 = decimaleQui
      ? s.slice(0, ultimo).replace(/[.,]/g, '') + '.' + s.slice(ultimo + 1)
      : s.replace(/[.,]/g, '')
  }
  const n = Number(s2)
  return Number.isFinite(n) ? n : null
}
