/**
 * Lo schema delle cartelle dei documenti, edizione community: non c'è.
 * Sostituisce `studio-cartelle.ts` (scripts/edizione-community.mjs).
 */
import type { Predefiniti } from '../shared/studio/predefiniti'

export const cartelleHtml = (_p: Predefiniti): string => ''
export const cambiaCartelle = (p: Predefiniti, _che: string, _v: string | boolean): Predefiniti => p
export const cartelleDaCreare = (_testo: string, _p?: Predefiniti): string[] => []
