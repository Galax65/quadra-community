// Dal lettore DXF di Open-E.Hub (https://github.com/bbossolo/Open-E.Hub, src/shared/dxf-import/),
// Copyright (c) 2026 Davide Bottura and contributors, licenza MIT (vendor/licenses/MIT-Open-E.Hub.txt).
// In Quadra: arcPoly e bulgePoly esportati (scene.ts) per le misure da DXF; un commento senza il nome di un tool di Open-E.Hub (types.ts); il resto è com'era.

/**
 * Lettore DXF condiviso, a passaggio singolo e layer-aware.
 *
 * Un import solo, invece di più tokenizzazioni dello stesso file: la geometria esce
 * già divisa per layer, coi testi e gli INSERT al loro posto.
 */
export { CodificatoreCp1252, leggiStreamConFallback } from './codifica'
export type { CodificaDxf } from './codifica'
export { leggiDxf, LettoreDxf } from './read'
export type { DxfEnt, DxfBlockDef, DxfLettura } from './read'
export { dxfToScene, scenaDaLettura } from './scene'
export { DXF_LAYER_PESANTE, DXF_MAX_DEPTH, DXF_MAX_SEGMENTI } from './types'
export type {
  DxfLayerGeom,
  DxfParseOptions,
  DxfPt,
  DxfScene,
  DxfSceneInsert,
  DxfSceneStats,
  DxfSceneText,
} from './types'
