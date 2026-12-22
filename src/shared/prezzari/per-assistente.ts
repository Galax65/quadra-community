/**
 * I PREZZARI IMPORTATI, PER L'ASSISTENTE IA — stanno in IndexedDB (archivio.ts), che il
 * server MCP, un processo a parte, non può leggere. Con un assistente collegato l'hub ne
 * tiene una copia nella cartella dati (`ia/prezzari/`, la scrive ia.js), nello stesso
 * formato dei prezzari del programma: la aggiorna quando se ne importa, corregge o toglie
 * uno, e la svuota quando l'assistente si scollega.
 */
import type { PackedPrezzario, PriceRow } from '../../tools/computo/engine/types'
import { packPrezzario } from './pack'

/** Quello che dice se la copia è ancora buona: quando è stato salvato, e quante voci ha. */
export const firmaPrezzario = (r: { salvato?: number; n: number }): string => `${r.salvato ?? 0}|${r.n}`

const TESTI = ['codice', 'desc_short', 'declaratoria', 'um', 'liv1', 'liv2', 'liv3', 'liv4', 'materia', 'disciplina', 'sistema', 'attivita', 'settore', 'tipologia', 'keywords'] as const
const NUMERI = ['prezzo', 'importo_netto', 'ru'] as const

/** Le voci importate nel formato compatto. Una voce scritta a mano può non avere tutti i campi. */
export function impacchettaImportato(r: { filename: string; format?: string; regione?: string | null; anno?: string | null; tipo?: string }, rows: PriceRow[]): PackedPrezzario {
  const piene = rows.map((x) => {
    const y = { ...x } as unknown as Record<string, unknown>
    for (const k of TESTI) y[k] = x[k] ?? ''
    for (const k of NUMERI) y[k] = x[k] ?? 0
    return y as unknown as PriceRow
  })
  return packPrezzario({
    regione: r.regione ?? null, anno: r.anno ?? null, family: r.format || 'importato', source: r.filename, count: rows.length,
    ...(r.tipo === 'privato' ? { categoria: 'privato' as const } : {}),
  }, piene)
}

export interface PianoCopia { scrivi: { id: string; filename: string; firma: string }[]; togli: string[] }

/** Che cosa scrivere e che cosa togliere, perché la cartella dell'assistente sia uguale all'archivio. */
export function pianoCopia(archivio: { filename: string; salvato?: number; n: number }[], copiati: { id: string; firma: string }[]): PianoCopia {
  const gia = new Map(copiati.map((c) => [c.id, c.firma]))
  const qui = archivio.filter((r) => r.n > 0).map((r) => ({ id: `arc:${r.filename}`, filename: r.filename, firma: firmaPrezzario(r) }))
  const ids = new Set(qui.map((r) => r.id))
  return { scrivi: qui.filter((r) => gia.get(r.id) !== r.firma), togli: copiati.filter((c) => !ids.has(c.id)).map((c) => c.id) }
}
