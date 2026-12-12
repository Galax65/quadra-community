/**
 * Quale edizione si sta provando: completa (con Documenti) o community (solo
 * computo e contabilità, scripts/edizione-community.mjs). I test che parlano di
 * Documenti lo chiedono qui, così passano tutti e due.
 */
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

export const CON_DOCUMENTI = existsSync(resolve(__dirname, '../src/tools/documenti'))

/** Gli strumenti con un albero nella sidebar, in questa edizione. */
export const STRUMENTI = CON_DOCUMENTI ? ['lavoro', 'documenti'] : ['lavoro']
