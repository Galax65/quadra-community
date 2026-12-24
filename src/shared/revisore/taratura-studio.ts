/**
 * LE SCELTE DELLO STUDIO SUI CONTROLLI: regole spente, numeri cambiati, e la tabella delle
 * lavorazioni collegate, se lo studio ne ha una sua. Stanno su questo computer (localStorage), come
 * i dati dello studio, e viaggiano col «Backup dati»; nel .quadra non entrano. Senza scelte tutto è
 * come di fabbrica. I moduli dei controlli restano puri: chi li chiama passa `opzioniStudio()`.
 */
import { type Collegata, leggiCollegate } from './collegate'
import { type Registro, type Taratura, accesa } from './regole'

export const CHIAVE_REGOLE = 'quadra:regole-controlli'
export interface ScelteStudio extends Taratura { collegate?: unknown[] }
interface Memoria { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
let altrove: Memoria | null = null
/** Fuori dall'app (il server dell'assistente) le scelte non stanno nel localStorage: qui si dice dove leggerle. */
export const usaMemoria = (m: Memoria | null): void => { altrove = m }
const memoria = (): Memoria | null => { if (altrove) return altrove; try { return globalThis.localStorage ?? null } catch { return null } }

/** Solo quello che si capisce; una tabella che non va non si usa (la riscrive chi la importa). */
export function normalizzaScelte(x: unknown): ScelteStudio {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>, out: ScelteStudio = {}
  const spente = Array.isArray(o.spente) ? [...new Set(o.spente.filter((y): y is string => typeof y === 'string'))].sort() : []
  if (spente.length) out.spente = spente
  const pp: Record<string, Record<string, number>> = {}
  for (const [regola, vv] of Object.entries((o.parametri && typeof o.parametri === 'object' ? o.parametri : {}) as Record<string, unknown>)) {
    const buoni = Object.entries((vv && typeof vv === 'object' ? vv : {}) as Record<string, unknown>).filter((y): y is [string, number] => typeof y[1] === 'number' && Number.isFinite(y[1]))
    if (buoni.length) pp[regola] = Object.fromEntries(buoni)
  }
  if (Object.keys(pp).length) out.parametri = pp
  if (Array.isArray(o.collegate)) { try { leggiCollegate(o.collegate); out.collegate = o.collegate } catch { /* resta quella di Quadra */ } }
  return out
}
export function leggiScelte(m: Memoria | null = memoria()): ScelteStudio {
  try { return normalizzaScelte(JSON.parse(m?.getItem(CHIAVE_REGOLE) || '{}')) } catch { return {} }
}
/** Le scrive, e dice se ci è riuscito: con la memoria piena le scelte di prima restano. */
export function scriviScelte(s: ScelteStudio, m: Memoria | null = memoria()): boolean {
  const n = normalizzaScelte(s)
  try { if (Object.keys(n).length) m?.setItem(CHIAVE_REGOLE, JSON.stringify(n)); else m?.removeItem(CHIAVE_REGOLE); return !!m } catch { return false }
}

/** Accende o spegne una regola. Quelle che fermano l'emissione restano accese. */
export function conRegola(s: ScelteStudio, reg: Registro, id: string, attiva: boolean): ScelteStudio {
  if (!reg.get(id) || reg.get(id)!.ferma) return s
  const altre = (s.spente ?? []).filter((x) => x !== id)
  return normalizzaScelte({ ...s, spente: attiva ? altre : [...altre, id] })
}
/** Cambia un numero; null, o quello di fabbrica: torna di fabbrica. Fuori dai limiti lancia, dicendoli. */
export function conParametro(s: ScelteStudio, reg: Registro, id: string, che: string, valore: number | null): ScelteStudio {
  const p = reg.get(id)?.parametri?.find((x) => x.id === che); if (!p) throw new Error(`La regola ${id} non ha il parametro ${che}`)
  if (valore != null && (!Number.isFinite(valore) || valore < (p.min ?? -Infinity) || valore > (p.max ?? Infinity))) throw new Error(`Scrivi un numero fra ${p.min} e ${p.max}`)
  const { [che]: _via, ...altri } = s.parametri?.[id] ?? {}
  return normalizzaScelte({ ...s, parametri: { ...s.parametri, [id]: valore == null || valore === p.valore ? altri : { ...altri, [che]: valore } } })
}

/** Per `esaminaLavoro`: quello che lo studio ha scelto. */
export function opzioniStudio(m: Memoria | null = memoria()): { taratura?: Taratura; collegate?: readonly Collegata[]; oggi?: Date } {
  const { collegate, ...taratura } = leggiScelte(m)
  return { oggi: new Date(), ...(Object.keys(taratura).length ? { taratura } : {}), ...(collegate ? { collegate: leggiCollegate(collegate) } : {}) }
}
/** Quello che lo studio ha cambiato, in frasi: la verifica stampata lo deve dire. */
export function scelteInChiaro(s: ScelteStudio, reg: Registro): string[] {
  const spente = [...reg.values()].filter((r) => !accesa(r, s)).map((r) => r.titolo)
  const numeri = [...reg.values()].flatMap((r) => (r.parametri ?? []).flatMap((p) => {
    const v = s.parametri?.[r.id]?.[p.id]
    return v == null || v === p.valore || v < (p.min ?? -Infinity) || v > (p.max ?? Infinity) ? [] : [`${r.titolo}: ${v.toLocaleString('it-IT')}${p.um ? ` ${p.um}` : ''} invece di ${p.valore.toLocaleString('it-IT')}`]
  }))
  return [
    ...(spente.length ? [`Le regole che lo studio ha spento: ${spente.join('; ')}.`] : []),
    ...(numeri.length ? [`Con soglie scelte dallo studio: ${numeri.join('; ')}.`] : []),
    ...(s.collegate ? ['Le lavorazioni collegate sono state cercate con la tabella dello studio.'] : []),
  ]
}
