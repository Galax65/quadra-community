/**
 * LE REGOLE DEL MODELLO NELLA LIBRERIA DELLO STUDIO.
 *
 * Le regole (la matrice di Dedalo) valgono per lo studio, non per un lavoro
 * solo: stanno nella libreria personale, su questo dispositivo, e passano ai
 * colleghi con la memoria dello studio (parte «regole-bim»). Un lavoro che
 * non ha regole sue usa quelle della libreria; quando le cambia o le applica
 * gli diventano proprie, così il lavoro ricorda con che regole è stato fatto
 * anche se la libreria cambia dopo.
 */
import type { RegolaBim } from './regole'

export const CHIAVE_REGOLE_STUDIO = 'quadra:regole-bim'

type Leggi = Pick<Storage, 'getItem'>
type Scrivi = Pick<Storage, 'setItem'>
const archivio = (): Storage | undefined => (typeof localStorage === 'undefined' ? undefined : localStorage)

/** Le regole della libreria (vuota se non ci sono o il dato è rotto). */
export function leggiRegoleStudio(store: Leggi | undefined = archivio()): RegolaBim[] {
  try {
    const x = JSON.parse(store?.getItem(CHIAVE_REGOLE_STUDIO) || '[]')
    return Array.isArray(x) ? x.filter((r) => r && typeof r === 'object' && typeof r.codice === 'string' && typeof r.ambito === 'string') : []
  } catch { return [] }
}

export function scriviRegoleStudio(rr: RegolaBim[], store: Scrivi | undefined = archivio()): boolean {
  try { if (!store) return false; store.setItem(CHIAVE_REGOLE_STUDIO, JSON.stringify(rr)); return true } catch { return false }
}

/** Le regole che valgono per un lavoro: le sue, o (se non ne ha mai avute) quelle della libreria. */
export function regoleInUso(proprie: RegolaBim[] | undefined, studio: () => RegolaBim[] = leggiRegoleStudio): { regole: RegolaBim[]; daLibreria: boolean } {
  return proprie !== undefined ? { regole: proprie, daLibreria: false } : { regole: studio(), daLibreria: true }
}

/** Ciò che rende due regole la stessa regola (l'id no: cambia a ogni importazione). */
export function chiaveRegola(r: RegolaBim): string {
  return JSON.stringify([r.ambito, r.parole, r.classificazione ?? '', r.stato ?? '', r.codice, r.metodo, r.k ?? 1])
}

/** Aggiunge alle regole quelle nuove che non ci sono già; ridà anche quante ne sono entrate. */
export function unisciRegole(prima: RegolaBim[], nuove: RegolaBim[]): { regole: RegolaBim[]; aggiunte: number } {
  const gia = new Set(prima.map(chiaveRegola))
  const ids = new Set(prima.map((r) => r.id))
  const entrano: RegolaBim[] = []
  for (const r of nuove) {
    const k = chiaveRegola(r); if (gia.has(k)) continue
    gia.add(k)
    let id = r.id; let i = 2
    while (ids.has(id)) id = `${r.id}-${i++}`
    ids.add(id); entrano.push(id === r.id ? r : { ...r, id })
  }
  return { regole: [...prima, ...entrano], aggiunte: entrano.length }
}
