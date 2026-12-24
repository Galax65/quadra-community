/**
 * LE COLONNE NASCOSTE: chi non usa «Larg.» o vuole vedere solo gli importi toglie dallo schermo le
 * colonne che non gli servono, fase per fase. È solo un modo di guardare: i dati, i conti e le stampe
 * non cambiano. Codice, designazione e la colonna che la fase scrive restano sempre.
 *
 * Quando qualcosa è nascosto l'intestazione della designazione lo dice, con un pulsante per scegliere:
 * una misura scritta in una colonna nascosta non deve sembrare sparita.
 */
import type { IdColonna, StrutturaFase } from './fase'

const CHIAVE = 'quadra:colonne-nascoste'
interface Memoria { getItem(k: string): string | null; setItem(k: string, v: string): void }
const memoria = (): Memoria | null => { try { return globalThis.localStorage ?? null } catch { return null } }

/** Le colonne che in questa fase si possono togliere. */
export const nascondibili = (f: Pick<StrutturaFase, 'colonne' | 'scrive'>): IdColonna[] =>
  f.colonne.map((c) => c.id).filter((id) => id !== 'codice' && id !== 'designazione' && id !== f.scrive)

function tutte(m: Memoria | null): Record<string, unknown> {
  try { const x = JSON.parse(m?.getItem(CHIAVE) || '{}'); return x && typeof x === 'object' ? x : {} } catch { return {} }
}

/** Le colonne nascoste di una fase, su questo computer. */
export function nascosteDi(f: StrutturaFase, m: Memoria | null = memoria()): IdColonna[] {
  const v = tutte(m)[f.fase]
  const si = new Set(nascondibili(f))
  return Array.isArray(v) ? v.filter((x): x is IdColonna => si.has(x)) : []
}

export function salvaNascoste(f: StrutturaFase, ids: readonly IdColonna[], m: Memoria | null = memoria()): void {
  const t = tutte(m)
  const si = new Set(nascondibili(f)), v = ids.filter((x) => si.has(x))
  if (v.length) t[f.fase] = v; else delete t[f.fase]
  try { m?.setItem(CHIAVE, JSON.stringify(t)) } catch { /* resta com'era */ }
}

/** La fase senza le colonne nascoste (la stessa, se non ce ne sono). */
export function senzaNascoste<T extends StrutturaFase>(f: T, nascoste: readonly IdColonna[]): T {
  if (!nascoste.length) return f
  const via = new Set(nascoste)
  return { ...f, colonne: f.colonne.filter((c) => !via.has(c.id)) }
}
