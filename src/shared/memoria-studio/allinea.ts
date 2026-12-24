/**
 * LA CARTELLA DELLO STUDIO: i dati dello studio (memoria.ts) in file leggibili, uno per parte, anche
 * su un NAS. Gli strumenti leggono sempre la copia di questo computer (localStorage), così tutto
 * funziona anche se la cartella non risponde; l'hub le tiene uguali.
 *
 * Si confronta ELEMENTO PER ELEMENTO (una voce della libreria, un modello, un campo dello studio) con
 * com'era all'ultimo allineamento (`base`, solo impronte). Così si distingue chi ha aggiunto da chi ha tolto:
 *  - cambiato da una parte sola: vale quella; tolto da una parte e non toccato dall'altra: si toglie;
 *  - tolto da una parte ma cambiato dall'altra: resta;
 *  - cambiato da tutte e due: vale quello della cartella, e il nostro si mette DA PARTE. Chi perde è
 *    chi sta davanti allo schermo, e glielo si dice.
 *
 * PURO: i file li scrive il guscio (cartella-studio.js).
 */
import { type ParteMemoria } from './memoria'

/** L'elemento e la sua impronta, all'ultimo allineamento. */
export type Base = Record<string, string>
export interface Conflitto { chiave: string; mio: unknown; suo: unknown }
export interface Esito { valore: unknown; base: Base; cambiatoMio: boolean; cambiatoSuo: boolean; daParte: Conflitto[] }

/** JSON con le chiavi in ordine: due elementi uguali hanno lo stesso testo comunque siano stati scritti. */
export function canonico(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(canonico).join(',')}]`
  if (x && typeof x === 'object') return `{${Object.entries(x).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${JSON.stringify(k)}:${canonico(v)}`).join(',')}}`
  return JSON.stringify(x) ?? 'null'
}
/** cyrb53: qui basta sapere se un elemento è cambiato. */
export function improntaElemento(x: unknown): string {
  const t = canonico(x); let h1 = 0xdeadbeef, h2 = 0x41c6ce57
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677) }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

const SEP = '\u0001'
/** Un oggetto fatto di elenchi (il vocabolario delle categorie): si confronta nome per nome. */
const aRami = (p: ParteMemoria): boolean => p.id === 'categorie'
function smonta(p: ParteMemoria, v: unknown): Map<string, unknown> {
  const out = new Map<string, unknown>()
  if (p.fusione === 'lista-unica') {
    for (const x of Array.isArray(v) ? v : []) {
      const o = x as { id?: unknown; key?: unknown } | null
      out.set(String((o && typeof o === 'object' ? o.id ?? o.key : null) ?? canonico(x)), x)
    }
  } else if (v && typeof v === 'object' && !Array.isArray(v)) {
    for (const [k, x] of Object.entries(v)) {
      if (aRami(p) && Array.isArray(x)) for (const y of x) out.set(k + SEP + canonico(y), y)
      else if (x !== undefined) out.set(k, x)
    }
  }
  return out
}
function monta(p: ParteMemoria, m: Map<string, unknown>, rami: string[]): unknown {
  if (p.fusione === 'lista-unica') return [...m.values()]
  const out: Record<string, unknown> = aRami(p) ? Object.fromEntries(rami.map((r) => [r, []])) : {}
  for (const [k, x] of m) {
    const i = aRami(p) ? k.indexOf(SEP) : -1
    if (i < 0) out[k] = x
    else { const r = k.slice(0, i); if (!Array.isArray(out[r])) out[r] = []; (out[r] as unknown[]).push(x) }
  }
  return out
}
const elenchi = (v: unknown): string[] => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v).filter(([, x]) => Array.isArray(x)).map(([k]) => k) : [])

/**
 * Mette insieme la copia di questo computer (`mio`) e quella della cartella (`suo`; undefined: il file
 * non c'è, e un file sparito non è una cancellazione). `base` null: è il primo allineamento, non si toglie niente.
 */
export function allinea(p: ParteMemoria, mio: unknown, suo: unknown, base: Base | null): Esito {
  const m = smonta(p, mio), s = suo === undefined ? null : smonta(p, suo)
  // senza prototipo: un id può chiamarsi «constructor»
  const h = (x: Map<string, unknown>): Base => { const o = Object.create(null) as Base; for (const [k, v] of x) o[k] = improntaElemento(v); return o }
  const hm = h(m), hs = h(s ?? new Map()), b = s ? base ?? {} : {}
  const out = new Map<string, unknown>(), daParte: Conflitto[] = []
  for (const k of new Set([...m.keys(), ...(s?.keys() ?? [])])) {
    const im = hm[k], is = hs[k], ib = Object.hasOwn(b, k) ? b[k] : undefined
    if (im === is) out.set(k, m.get(k))
    else if (is === undefined) { if (ib === undefined || im !== ib) out.set(k, m.get(k)) }
    else if (im === undefined) { if (ib === undefined || is !== ib) out.set(k, s!.get(k)) }
    else if (is === ib) out.set(k, m.get(k))
    else { out.set(k, s!.get(k)); if (im !== ib) daParte.push({ chiave: k.split(SEP)[0]!, mio: m.get(k), suo: s!.get(k) }) }
  }
  const nuova = h(out)
  const diverse = (a: Base, c: Base): boolean => Object.keys(a).length !== Object.keys(c).length || Object.keys(a).some((k) => a[k] !== c[k])
  return {
    valore: monta(p, out, [...new Set([...elenchi(mio), ...elenchi(suo)])]), base: nuova,
    cambiatoMio: diverse(nuova, hm), cambiatoSuo: s ? diverse(nuova, hs) : out.size > 0, daParte,
  }
}
