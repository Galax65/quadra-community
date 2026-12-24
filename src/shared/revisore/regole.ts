/**
 * IL REGISTRO DELLE REGOLE. Ogni controllo di Quadra è una regola con un id che non cambia
 * (`computo.quantita-zero`), un'area, un livello e una spiegazione: che cosa dice, perché conta,
 * come si corregge. Le regole del lavoro sono in regole-lavoro.ts (tutte e due le edizioni), quelle
 * dei documenti in tools/documenti/regole.ts. Qui c'è solo quello che hanno in comune.
 *
 * Una regola si può spegnere o tarare (`Taratura`, dello studio), tranne quelle che fermano
 * l'emissione (`ferma`). Modulo PURO, senza import: lo usano tutti.
 */

export type LivelloRegola = 'errore' | 'avviso' | 'nota'

/** Un numero che lo studio può cambiare (uno scarto ammesso, una soglia). */
export interface Parametro { id: string; etichetta: string; valore: number; min?: number; max?: number; um?: string }

export interface Regola {
  /** Stabile per sempre: lo ricordano i file (gli avvisi chiusi) e le impostazioni dello studio. */
  id: string
  area: string
  livello: LivelloRegola
  titolo: string
  /** Che cosa vuol dire, perché conta, come si corregge. */
  che: string
  perche: string
  come: string
  /** La norma da cui viene, letta sul testo vigente; `verificata` è la data della lettura. Se manca, non viene da una norma. */
  fonte?: { norma: string; verificata: string }
  /** Ferma l'emissione: non si spegne e non si chiude con una nota. */
  ferma?: true
  parametri?: Parametro[]
}

/** Le scelte dello studio: regole spente e numeri cambiati. Assente = tutto come di fabbrica. */
export interface Taratura { spente?: string[]; parametri?: Record<string, Record<string, number>> }

export type Registro = ReadonlyMap<string, Regola>

export function registro(...elenchi: readonly (readonly Regola[])[]): Registro {
  const m = new Map<string, Regola>()
  for (const r of elenchi.flat()) {
    if (m.has(r.id)) throw new Error(`Due regole con lo stesso id: ${r.id}`)
    m.set(r.id, r)
  }
  return m
}

/** Una regola è accesa se nessuno l'ha spenta; quelle che fermano l'emissione lo sono sempre. */
export const accesa = (r: Regola, t?: Taratura): boolean => !!r.ferma || !t?.spente?.includes(r.id)

/** Il valore di un parametro: quello dello studio, se sta nei limiti; altrimenti quello di fabbrica. */
export function parametro(r: Regola, id: string, t?: Taratura): number {
  const p = r.parametri?.find((x) => x.id === id)
  if (!p) throw new Error(`La regola ${r.id} non ha il parametro ${id}`)
  const v = t?.parametri?.[r.id]?.[id]
  return typeof v === 'number' && Number.isFinite(v) && v >= (p.min ?? -Infinity) && v <= (p.max ?? Infinity) ? v : p.valore
}
