/**
 * LA BARRA CORTA (puro): le fasi in una riga ciascuna, col conteggio, e «Aperti di recente»,
 * gli ultimi documenti aperti e non finiti. L'albero intero resta sotto: lo leggono
 * «Trova» e i menu; qui si decide solo che cosa si vede.
 */
export interface NodoBarra { apre: { cosa: string; id?: string }; etichetta: string; nota?: string; fatto?: boolean }
export interface SezioneBarra { id: string; titolo: string; nodi: NodoBarra[]; riga?: { etichetta: string; fatti: number; conta: number }; fuoriBarra?: boolean }

/** Le voci che la barra mostra al massimo: di più non stanno in una schermata. */
export const MAX_VOCI = 12
const MAX_IN_CORSO = 5, RICORDATI = 20

/** La barra è corta quando chi la pubblica ha fasi da riassumere. */
export const eCorta = (sezioni: readonly SezioneBarra[]): boolean => sezioni.some((s) => s.riga)
export const inBarra = <S extends SezioneBarra>(sezioni: readonly S[]): S[] => sezioni.filter((s) => !s.fuoriBarra)
/** Le voci fisse: una per fase, e quelle delle altre sezioni. */
export const vociFisse = (sezioni: readonly SezioneBarra[]): number => inBarra(sezioni).reduce((n, s) => n + (s.riga ? 1 : s.nodi.length), 0)

/** I documenti aperti e non finiti che stanno nei posti rimasti (cinque al massimo); `occupate`: le voci già in vista. */
export function inCorso(sezioni: readonly SezioneBarra[], aperti: readonly string[], occupate = vociFisse(sezioni)): { id: string; nodo: NodoBarra; fase: string }[] {
  if (!eCorta(sezioni)) return []
  const nodi = new Map(sezioni.flatMap((s) => s.nodi.map((nodo) => [nodo.apre.id ?? '', { nodo, fase: s.riga?.etichetta ?? s.titolo }] as const)))
  return aperti.flatMap((id) => { const x = nodi.get(id); return x && !x.nodo.fatto ? [{ id, ...x }] : [] })
    .slice(0, Math.max(0, Math.min(MAX_IN_CORSO, MAX_VOCI - occupate)))
}

/** Tolto con la ✕: esce dall'elenco, e ci torna se si riapre. Il documento non cambia. */
export const senzaAperto = (aperti: readonly string[], id: string): string[] => aperti.filter((x) => x !== id)

/** Un documento aperto va in cima; se si vede già resta dov'è, perché la voce non scappi da sotto il puntatore. */
export function conAperto(aperti: readonly string[], id: string, visti: readonly string[]): string[] {
  return visti.includes(id) ? [...aperti] : [id, ...aperti.filter((x) => x !== id)].slice(0, RICORDATI)
}
