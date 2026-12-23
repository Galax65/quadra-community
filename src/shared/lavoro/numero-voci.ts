/**
 * Il NUMERO D'ORDINE delle voci di una revisione, secondo come sono ordinate: a mano,
 * per categorie (l'ordine della struttura) o per WBS. È quello della griglia e della
 * stampa raggruppata allo stesso modo; lo usano anche le proposte e il server MCP,
 * perché una tariffa sola non dice di quale voce si parla quando torna più volte.
 */
import { ordinaVoci, type ModoOrdine } from '../ordine-computo'
import { strutturaDi, type Revisione } from './modello'

export function numeriVoci(r: Revisione, ordine: ModoOrdine): Map<string, number> {
  const ids = r.voci.map((v) => v.id)
  const ordinati = ordinaVoci(ids, ordine, {
    ordine: ids,
    categoria: Object.fromEntries(r.voci.map((v) => [v.id, v.categoria || ''])),
    wbs: Object.fromEntries(r.voci.map((v) => [v.id, v.wbs || ''])),
    ordineLivelli: strutturaDi(r).ordineLivelli,
  })
  return new Map(ordinati.map((k, i) => [k, i + 1]))
}
