/**
 * GLI AVVISI CHIUSI CON UNA NOTA («va bene così, perché…»). Un avviso si chiude per i dati che
 * l'hanno fatto nascere (`impronta`): se quelli cambiano torna, e la nota di prima non vale più.
 * Lo usano i controlli del lavoro (Lavoro.revisore) e la coerenza dei documenti
 * (StatoDocumenti.chiusi), con lo stesso criterio. Modulo PURO.
 */

export interface Chiuso { impronta: string; nota: string; data?: string }
export type Chiusi = Record<string, Chiuso>
/** Quello che serve per chiudere un avviso: chi è, e da quali dati viene. */
export interface Chiudibile { chiave: string; impronta: string }

/** Un testo in breve (djb2). Non si cambia: le impronte sono scritte nei file. */
export const hash = (t: string): string => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36) }

/** La nota con cui è stato chiuso, se i dati sono ancora quelli. */
export function notaDi(chiusi: Chiusi | undefined, a: Chiudibile): Chiuso | null {
  const k = chiusi && Object.hasOwn(chiusi, a.chiave) ? chiusi[a.chiave] : undefined
  return k && k.impronta === hash(a.impronta) ? k : null
}

export function chiudiCon(chiusi: Chiusi | undefined, a: Chiudibile, nota: string, data?: string): Chiusi {
  if (!nota.trim()) throw new Error('Scrivi perché va bene così: la nota resta accanto all\'avviso')
  return { ...(chiusi ?? {}), [a.chiave]: { impronta: hash(a.impronta), nota: nota.trim(), ...(data ? { data } : {}) } }
}

/** Senza quella chiave; undefined se non ne resta nessuno (il campo si toglie dal file). */
export function riapriDa(chiusi: Chiusi | undefined, chiave: string): Chiusi | undefined {
  const { [chiave]: _, ...altri } = chiusi ?? {}
  return Object.keys(altri).length ? altri : undefined
}

/** Divide gli avvisi fra quelli aperti e quelli chiusi, nello stesso ordine. */
export function dividi<T extends Chiudibile>(avvisi: T[], chiusi: Chiusi | undefined): { aperti: T[]; chiusi: (T & { nota: string; data?: string })[] } {
  const out: { aperti: T[]; chiusi: (T & { nota: string; data?: string })[] } = { aperti: [], chiusi: [] }
  for (const a of avvisi) {
    const k = notaDi(chiusi, a)
    if (k) out.chiusi.push({ ...a, nota: k.nota, ...(k.data ? { data: k.data } : {}) }); else out.aperti.push(a)
  }
  return out
}
