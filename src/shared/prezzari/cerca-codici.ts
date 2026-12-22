/**
 * CERCA I CODICI NEI PREZZARI: per riprendere le voci memorizzate nel modello
 * BIM (che portano solo il codice) quando l'elenco prezzi del lavoro non ha
 * l'articolo. Si cerca il codice esatto (senza badare a maiuscole e spazi ai
 * lati) nei prezzari dello scaffale, prima in quelli già usati nel lavoro, poi
 * nell'ultimo aperto, poi negli altri; ci si ferma appena sono trovati tutti.
 * Un codice che non è in nessun prezzario resta fuori: niente prezzi inventati.
 */
import type { PriceRow } from '../../tools/computo/engine/types'
import type { Articolo } from '../lavoro'
import type { PrezzarioDisponibile } from './archivio'

/** L'articolo dell'elenco prezzi da una riga di prezzario (come il ＋ del pannello prezzi). */
export function articoloDaRiga(x: PriceRow, prezzarioId?: string): Omit<Articolo, 'id'> {
  return {
    codice: x.codice || '', descrizione: (x.desc_short || x.declaratoria || '').trim(),
    ...(x.declaratoria && x.declaratoria !== x.desc_short ? { estesa: x.declaratoria } : {}),
    um: x.um || '', prezzo: x.senzaPrezzo || !Number.isFinite(x.prezzo) ? null : x.prezzo, origine: 'prezzario', ...(prezzarioId ? { prezzario: prezzarioId } : {}),
    ...(x.ru ? { incMdo: x.ru } : {}),
  }
}

/** L'ordine in cui si cerca: i prezzari del lavoro (l'ultimo usato per primo), l'ultimo aperto, gli altri. */
export function ordinePrezzari(tutti: PrezzarioDisponibile[], usati: string[], ultimo?: string | null): PrezzarioDisponibile[] {
  const peso = (p: PrezzarioDisponibile): number => {
    const i = usati.lastIndexOf(p.id)
    return i >= 0 ? -1000 + (usati.length - i) : p.id === ultimo ? 0 : 1
  }
  return tutti.map((p, i) => ({ p, i })).sort((a, b) => peso(a.p) - peso(b.p) || a.i - b.i).map((x) => x.p)
}

export interface CodiceTrovato { riga: PriceRow; prezzario: PrezzarioDisponibile }

const chiave = (c: string): string => c.trim().toUpperCase()

/**
 * Dove sta ogni codice. `carica` legge le righe di un prezzario (si passa
 * caricaPrezzario; nei test una finta). Un prezzario che non si carica si salta.
 */
export async function cercaCodici(
  codici: string[], prezzari: PrezzarioDisponibile[], carica: (id: string) => Promise<PriceRow[]>,
): Promise<Map<string, CodiceTrovato>> {
  const cercati = new Map(codici.map((c) => [chiave(c), c]))
  const out = new Map<string, CodiceTrovato>()
  for (const p of prezzari) {
    if (out.size === cercati.size) break
    let righe: PriceRow[]
    try { righe = await carica(p.id) } catch { continue }
    for (const r of righe) {
      const c = cercati.get(chiave(r.codice || ''))
      if (c && !out.has(c)) out.set(c, { riga: r, prezzario: p })
    }
  }
  return out
}
