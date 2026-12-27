/**
 * I documenti nell'indice dell'hub, edizione community: non ce ne sono.
 * Sostituisce `indice-documenti.ts` (scripts/edizione-community.mjs), con gli stessi nomi.
 */
import type { SezioneTab } from './engine/tab'
import type { SchedaIndice } from '../shared/indice'
import type { Lavoro } from '../shared/lavoro'

export const schedeDi = (_l: Lavoro, _stato: unknown): SchedaIndice[] => []
export const alberoDi = (_l: Lavoro | null, _stato: unknown): SezioneTab[] | null => null
export const tipiDi = (_l: Lavoro): { id: string; titolo: string; nota: string; genere: string }[] => []
export const documentiDi = (_tipo: string, _l: Lavoro, _stato: unknown): { id: string; titolo: string; norma?: string; serve: boolean; presente: boolean; no?: string }[] => []
export const nodoGiaNelleSchede = (_pagina: string): boolean => false
export const praticheAmmesse = (_l: Lavoro): boolean => false
