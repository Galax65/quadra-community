/**
 * LE SCELTE DELLO STUDIO, lato server: regole dei controlli spente o tarate, tabella delle lavorazioni
 * collegate, libreria delle regole del modello. Nell'app stanno nella memoria del computer; con
 * l'assistente collegato Quadra le scrive in ia/studio.json (ia.js, scriviScelteStudio).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { RegolaBim } from '../../src/shared/bim/regole'
import { CHIAVE_REGOLE_STUDIO, leggiRegoleStudio } from '../../src/shared/bim/libreria-regole'
import { CHIAVE_REGOLE, type ScelteStudio, leggiScelte, usaMemoria } from '../../src/shared/revisore/taratura-studio'
import { cartellaIa } from './scambio'
import type { ConfigMcp } from './tipi'

export const SCELTE_IGNOTE = 'non leggibili da qui: Quadra non è collegato o non le ha ancora scritte. I controlli sono con le regole di fabbrica: lo studio può averne spente o tarate alcune'
export interface ScelteLette { lette: boolean; controlli: ScelteStudio; regoleBim: RegolaBim[] }

/** Le legge e le mette dove i controlli le cercano: valgono per la chiamata in corso. */
export function scelteStudio(cfg: ConfigMcp): ScelteLette {
  type File = { controlli?: unknown; regoleBim?: unknown }
  const leggi = (): File | null => { try { return cfg.dati ? JSON.parse(readFileSync(join(cartellaIa(cfg.dati), 'studio.json'), 'utf8')) as File : null } catch { return null } }
  const o = leggi()
  const valori: Record<string, string> = { [CHIAVE_REGOLE]: JSON.stringify(o?.controlli ?? {}), [CHIAVE_REGOLE_STUDIO]: JSON.stringify(o?.regoleBim ?? []) }
  const m = { getItem: (k: string) => valori[k] ?? null, setItem: () => { /* sola lettura */ }, removeItem: () => { /* sola lettura */ } }
  usaMemoria(m)
  return { lette: !!o, controlli: leggiScelte(m), regoleBim: leggiRegoleStudio(m) }
}
