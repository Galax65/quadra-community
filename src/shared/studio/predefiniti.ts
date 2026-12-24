/**
 * I PREDEFINITI DELLO STUDIO: da che cosa comincia un lavoro nuovo — il prezzario, la normativa
 * edilizia, l'incarico, il codice della commessa, i nomi delle cartelle. Si propongono e si possono
 * cambiare: un lavoro che c'è già non li guarda. Senza predefiniti tutto è come sempre.
 * Stanno fra i dati dello studio (memoria-studio): chi condivide la cartella ha gli stessi.
 */
import { AMBITI_NORMATIVI, type AmbitoNormativo, ambitoAttivo } from '../lavoro/normativa'
import { PROFILI } from '../lavoro/incarico'
import { pulisciCodice } from '../codice-progetto'

export const CHIAVE_PREDEFINITI = 'quadra:predefiniti'
/** I nomi delle cartelle delle fasi (shared/documenti/cartelle-fasi.ts), nell'ordine dello studio. */
export interface SchemaCartelle { fasi: { fase: string; nome: string }[]; conCodice?: boolean }
export interface Predefiniti {
  /** Il file di un prezzario importato, o l'id di uno installato, com'è nel pannello dei prezzi. */
  prezzario?: string
  ambito?: AmbitoNormativo
  /** Un profilo d'incarico (PROFILI). */
  incarico?: string
  /** Lo schema del codice della commessa: {aaaa} o {aa} l'anno, {n} {nn} {nnn} il numero. */
  commessa?: string
  /** L'ultimo numero usato, e di che anno: a gennaio si riparte da 1. */
  ultimaCommessa?: { anno: number; n: number }
  cartelle?: SchemaCartelle
  /** Al primo «Salva» di un lavoro nuovo nascono le cartelle delle sue fasi. */
  creaCartelle?: boolean
}
type Memoria = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const memoria = (): Memoria | null => { try { return globalThis.localStorage ?? null } catch { return null } }
const testo = (x: unknown): string | undefined => (typeof x === 'string' && x.trim() ? x.trim() : undefined)

export function normalizzaSchemaCartelle(x: unknown): SchemaCartelle | undefined {
  const o = x as { fasi?: unknown; conCodice?: unknown } | null
  if (!o || !Array.isArray(o.fasi)) return undefined
  const fasi = (o.fasi as { fase?: unknown; nome?: unknown }[]).flatMap((f) => (f && testo(f.fase) && testo(f.nome) ? [{ fase: testo(f.fase)!, nome: testo(f.nome)! }] : []))
  return fasi.length ? { fasi, ...(o.conCodice === true ? { conCodice: true } : {}) } : undefined
}
export function normalizzaPredefiniti(x: unknown): Predefiniti {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>, out: Predefiniti = {}
  if (testo(o.prezzario)) out.prezzario = testo(o.prezzario)
  if (testo(o.ambito) && AMBITI_NORMATIVI.some((a) => a.id === o.ambito) && ambitoAttivo(o.ambito as string)) out.ambito = o.ambito as AmbitoNormativo
  if (PROFILI.some((p) => p.id === o.incarico)) out.incarico = o.incarico as string
  if (testo(o.commessa) && !schemaCommessaNo(testo(o.commessa)!)) out.commessa = testo(o.commessa)
  const u = o.ultimaCommessa as { anno?: unknown; n?: unknown } | undefined
  if (u && Number.isInteger(u.anno) && Number.isInteger(u.n) && (u.n as number) >= 0) out.ultimaCommessa = { anno: u.anno as number, n: u.n as number }
  const c = normalizzaSchemaCartelle(o.cartelle); if (c) out.cartelle = c
  if (o.creaCartelle === true) out.creaCartelle = true
  return out
}
export function leggiPredefiniti(m: Memoria | null = memoria()): Predefiniti {
  try { return normalizzaPredefiniti(JSON.parse(m?.getItem(CHIAVE_PREDEFINITI) || '{}')) } catch { return {} }
}
/** → false se non si riesce a scrivere (memoria piena). */
export function scriviPredefiniti(p: Predefiniti, m: Memoria | null = memoria()): boolean {
  const n = normalizzaPredefiniti(p)
  try { if (Object.keys(n).length) m?.setItem(CHIAVE_PREDEFINITI, JSON.stringify(n)); else m?.removeItem(CHIAVE_PREDEFINITI); return !!m } catch { return false }
}

/* ── Il codice della commessa ──────────────────────────────────────────── */

/** Che cosa non va in uno schema; null se va bene. */
export function schemaCommessaNo(s: string): string | null {
  if (!/\{n+\}/.test(s)) return 'Serve il numero: {n}, {nn} o {nnn}'
  if (/[{}]/.test(s.replace(/\{(aaaa|aa|n+)\}/g, ''))) return 'Fra graffe ci vanno solo {aaaa}, {aa}, {n}, {nn}, {nnn}'
  if (pulisciCodice(s) !== s.trim()) return 'Non può contenere \\ / : * ? " < > |'
  return null
}
export const scriviCommessa = (schema: string, anno: number, n: number): string =>
  schema.replace(/\{aaaa\}/g, String(anno)).replace(/\{aa\}/g, String(anno % 100).padStart(2, '0')).replace(/\{(n+)\}/g, (_x, k: string) => String(n).padStart(k.length, '0'))
const prossima = (p: Predefiniti, oggi: Date): number => (p.ultimaCommessa?.anno === oggi.getFullYear() ? p.ultimaCommessa.n + 1 : 1)
/** Il codice da proporre a un lavoro nuovo; '' senza schema. */
export const proponiCommessa = (p: Predefiniti, oggi = new Date()): string => (p.commessa ? scriviCommessa(p.commessa, oggi.getFullYear(), prossima(p, oggi)) : '')
/** Dopo averlo usato: se è quello proposto il numero va avanti, se l'utente ne ha scritto un altro no. */
export function commessaUsata(p: Predefiniti, codice: string, oggi = new Date()): Predefiniti {
  return p.commessa && codice.trim() === proponiCommessa(p, oggi) ? { ...p, ultimaCommessa: { anno: oggi.getFullYear(), n: prossima(p, oggi) } } : p
}
