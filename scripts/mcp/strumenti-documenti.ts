/**
 * PONTE, edizione community: Documenti non c'è, quindi nessuno strumento MCP
 * suo, e i testi per i documenti non si propongono. Prende il posto di
 * `strumenti-documenti.ts` (scripts/edizione-community.mjs).
 */
import type { ConfigMcp, StrumentoMcp } from './tipi'

export const DOCUMENTI_DISPONIBILI = false
export const STRUMENTI_DOCUMENTI: StrumentoMcp[] = []
/** Le tavole allegate agli elaborati: nella community non ce ne sono. */
export const tavoleDegliElaborati = async (_a: Record<string, unknown>, _cfg: ConfigMcp): Promise<{ file: string }[]> => []
