/**
 * QUELLO CHE UN DOCUMENTO LASCIA DA COMPLETARE: gli spazi vuoti (un dato che il
 * lavoro non ha, `class="bt-todo"`) e le parti da scrivere (in corsivo,
 * `<i class="nd">Da scrivere…`). Li conta la verifica dell'emissione, e
 * l'anteprima li dice prima di esportare un documento da solo.
 *
 * PURO e leggero: lo usa l'anteprima di ogni strumento.
 */

/** Gli spazi «da completare» rimasti in un documento. */
export const spaziDaCompletare = (html: string): number => (html.match(/class="bt-todo"/g) || []).length

/** Le parti «da scrivere» lasciate dai generatori (in corsivo, class="nd"). */
export const partiDaScrivere = (html: string): number => (html.match(/<i class="nd">Da scrivere/g) || []).length

/** Detto in breve («3 spazi da completare e 1 parte da scrivere»), o null se il documento è completo. */
export function daCompletare(html: string): string | null {
  const s = spaziDaCompletare(html), p = partiDaScrivere(html)
  const pezzi = [
    ...(s ? [`${s} ${s === 1 ? 'spazio' : 'spazi'} da completare`] : []),
    ...(p ? [`${p} ${p === 1 ? 'parte' : 'parti'} da scrivere`] : []),
  ]
  return pezzi.length ? pezzi.join(' e ') : null
}
