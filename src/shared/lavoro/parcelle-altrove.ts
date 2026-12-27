/**
 * LE PARCELLE DA UN ALTRO FILE. Entrano come copie con i valori SCRITTI: le revisioni da cui un valore
 * veniva stanno nell'altro file, e un rimando a una revisione che qui non c'è darebbe zero. L'importo
 * resta lo stesso al centesimo. E quando un lavoro è fatto di sole parcelle (soloParcelle).
 *
 * PURO: niente DOM.
 */
import { type Parcella, type Valuta, risolvi } from '../corrispettivi/parcelle'
import type { ProgettoQuadra } from '../progetto-quadra'
import { type Lavoro, nuovoId } from './modello'
import { esitoParcella, parcelleDi, valoreOpera } from './parcelle'

/** La stessa parcella con i valori delle opere scritti, senza rimandi a una revisione. */
export function conValoriScritti(p: Parcella, valuta: Valuta): Parcella {
  const r = risolvi(p, valuta), mano = { da: 'mano' as const }, opere = r.opere.map((o) => ({ ...o, fonte: mano }))
  const privata = r.privata && { ...r.privata, righe: r.privata.righe.map((x) => (x.modo === 'percentuale' ? { ...x, fonte: mano } : x)) }
  return { ...(JSON.parse(JSON.stringify({ ...p, opere, ...(privata ? { privata } : {}) })) as Parcella) }
}

export interface ParcellaAltrove { parcella: Parcella; totale: number }

/** Le parcelle di un file .quadra, già pronte da copiare. */
export function parcelleDelFile(f: ProgettoQuadra): ParcellaAltrove[] {
  const l = f.tools.lavoro as Lavoro | undefined
  if (l?.versione !== 1 || !Array.isArray(l.revisioni)) return []
  return parcelleDi(l).map((p) => ({ parcella: conValoriScritti(p, (o) => valoreOpera(l, o)), totale: esitoParcella(l, p).totale }))
}

/** Aggiunge al lavoro le parcelle scelte, con un identificativo nuovo. */
export function aggiungiParcelleCopiate(l: Lavoro, pp: Parcella[]): { lavoro: Lavoro; ids: string[] } {
  const copie = pp.map((p) => ({ ...(JSON.parse(JSON.stringify(p)) as Parcella), id: nuovoId('parc') }))
  return { lavoro: { ...l, parcelle: [...parcelleDi(l), ...copie] }, ids: copie.map((p) => p.id) }
}

/** Il lavoro è fatto di sole parcelle (e di chi sono): non vuole le cartelle delle fasi. */
export function soloParcelle(l: Lavoro | null | undefined): boolean {
  const pieno = (x: unknown): boolean => (Array.isArray(x) ? x.length > 0 : x && typeof x === 'object' ? Object.values(x).some(pieno) : x != null && x !== '' && x !== false)
  return !!l && parcelleDi(l).length > 0 && Object.entries(l).every(([k, v]) => ['versione', 'prossimoOrdine', 'dati', 'parcelle', 'parti', 'documento'].includes(k) || !pieno(v))
}
