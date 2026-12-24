/**
 * GLI SCHEMI DI STAMPA: le preferenze di stampa (preferenze.ts) salvate con un nome, per esempio
 * quello di un committente che vuole la sua testata, o il computo senza prezzi. Sono dati dello studio
 * (memoria-studio); usarne uno riscrive le preferenze di questo computer. Un lavoro non li ricorda.
 */
import { STILE_STAMPA_DEFAULT } from '../doc/stile-stampa'
import { PREFERENZE_STAMPA_DEFAULT, type PreferenzeStampa } from './preferenze'

export const CHIAVE_SCHEMI = 'quadra:schemi-stampa'
export interface SchemaStampa { id: string; nome: string; preferenze: PreferenzeStampa }
type Memoria = Pick<Storage, 'getItem' | 'setItem'>
const memoria = (): Memoria | null => { try { return globalThis.localStorage ?? null } catch { return null } }

export function leggiSchemi(m: Memoria | null = memoria()): SchemaStampa[] {
  try {
    const x = JSON.parse(m?.getItem(CHIAVE_SCHEMI) || '[]') as Partial<SchemaStampa>[]
    return (Array.isArray(x) ? x : []).flatMap((s) => (s && typeof s.id === 'string' && typeof s.nome === 'string' && s.nome.trim() && s.preferenze && typeof s.preferenze === 'object'
      ? [{ id: s.id, nome: s.nome.trim(), preferenze: { ...PREFERENZE_STAMPA_DEFAULT, ...s.preferenze, stile: { ...STILE_STAMPA_DEFAULT, ...(s.preferenze.stile || {}) } } }] : []))
  } catch { return [] }
}
export function scriviSchemi(ss: SchemaStampa[], m: Memoria | null = memoria()): boolean { try { m?.setItem(CHIAVE_SCHEMI, JSON.stringify(ss)); return !!m } catch { return false } }
const piano = (s: string): string => s.trim().toLowerCase()
/** Salva le preferenze col nome: lo stesso nome si riscrive (chi chiama lo ha chiesto). */
export function conSchema(ss: SchemaStampa[], nome: string, preferenze: PreferenzeStampa, id: string): SchemaStampa[] {
  const n = nome.trim().slice(0, 60); if (!n) return ss
  const c = ss.find((s) => piano(s.nome) === piano(n))
  return c ? ss.map((s) => (s === c ? { ...s, nome: n, preferenze } : s)) : [...ss, { id, nome: n, preferenze }]
}
export const conNomeUguale = (ss: SchemaStampa[], nome: string): SchemaStampa | undefined => ss.find((s) => piano(s.nome) === piano(nome))
/** Lo schema che corrisponde alle preferenze di adesso, se ce n'è uno. */
export const schemaInUso = (ss: SchemaStampa[], p: PreferenzeStampa): SchemaStampa | undefined => { const t = JSON.stringify(ordinato(p)); return ss.find((s) => JSON.stringify(ordinato(s.preferenze)) === t) }
function ordinato(x: unknown): unknown {
  return x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, ordinato(v)])) : x
}
