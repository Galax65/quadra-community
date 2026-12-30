/**
 * IL PONTE VERSO DOCUMENTI, edizione community: Documenti non c'è.
 * Sostituisce `ponte-documenti.ts` nell'edizione con solo computo e contabilità
 * (scripts/edizione-community.mjs); esporta gli stessi nomi, che non fanno nulla.
 */

/** Documenti non c'è: la pagina iniziale non ne mostra le strade né i rimandi. */
export const CON_DOCUMENTI = false

/** Senza Documenti non si apre nulla. */
export const lvDocumenti = (_pagina?: string): void => undefined

/** «Un documento solo» è di Documenti: qui non c'è. */
export async function lvUnDocumento(): Promise<void> { /* niente Documenti */ }

/** I documenti scelti in «Trova»: qui non ce ne sono. */
export async function lvAggiungiDocumenti(_chiavi: string[]): Promise<void> { /* niente Documenti */ }

/** L'istanza di liquidazione è di Documenti: qui non c'è. */
export const lvCoIstanza = (): void => undefined

/** I documenti della fase da emettere: qui non ci sono. */
export async function proponiEmissione(_fase: string | undefined, _rev: string): Promise<void> { /* niente Documenti */ }
