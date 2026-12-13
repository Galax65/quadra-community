/**
 * L'INTERVENTO: che tipo di lavoro è (le definizioni dell'art. 3 del D.P.R.
 * 380/2001), a che cosa è destinato l'edificio (le categorie dell'art. 23-ter),
 * se l'immobile è vincolato (D.Lgs. 42/2004) e se resta in uso durante i lavori.
 *
 * Decide gli articoli proposti dai modelli guidati: il capitolato speciale «a
 * biblioteca» ha note come «Vale per: ristrutturazione edilizia» o
 * «Destinazione: commerciale», e accende gli articoli che valgono per questo
 * intervento. Senza risposta, nessun articolo si spegne per questo motivo.
 */
import { type DatiContabilita, datiContabilita } from './contabilita'
import type { Lavoro } from './modello'

export type TipoIntervento = 'manutenzione-straordinaria' | 'restauro' | 'ristrutturazione' | 'demolizione-ricostruzione' | 'nuova-costruzione' | 'urbanizzazione'
export type Destinazione = 'residenziale' | 'turistico-ricettiva' | 'produttiva-direzionale' | 'commerciale' | 'rurale'

/** `nota`: le parole che lo riconoscono in una nota del Word («Vale per: …»). */
export const TIPI_INTERVENTO: { id: TipoIntervento; etichetta: string; nota: RegExp }[] = [
  { id: 'manutenzione-straordinaria', etichetta: 'Manutenzione straordinaria', nota: /manutenzione straordinaria/i },
  { id: 'restauro', etichetta: 'Restauro e risanamento conservativo', nota: /restauro|risanamento conservativo/i },
  { id: 'ristrutturazione', etichetta: 'Ristrutturazione edilizia', nota: /ristrutturazion/i },
  { id: 'demolizione-ricostruzione', etichetta: 'Demolizione e ricostruzione', nota: /demolizione e ricostruzione/i },
  { id: 'nuova-costruzione', etichetta: 'Nuova costruzione', nota: /nuov[ae] costruzion/i },
  { id: 'urbanizzazione', etichetta: 'Opere di urbanizzazione e sistemazioni esterne', nota: /urbanizzazion|sistemazioni esterne/i },
]
export const DESTINAZIONI: { id: Destinazione; etichetta: string; nota: RegExp }[] = [
  { id: 'residenziale', etichetta: 'Residenziale', nota: /residenzial/i },
  { id: 'turistico-ricettiva', etichetta: 'Turistico-ricettiva', nota: /turistic|ricettiv/i },
  { id: 'produttiva-direzionale', etichetta: 'Produttiva e direzionale', nota: /produttiv|direzional/i },
  { id: 'commerciale', etichetta: 'Commerciale', nota: /commercial/i },
  { id: 'rurale', etichetta: 'Rurale', nota: /rural/i },
]

export interface Intervento {
  tipi: TipoIntervento[]
  destinazioni: Destinazione[]
  vincolato: boolean
  inUso: boolean
}

export function interventoDi(l: Lavoro | null | undefined): Intervento {
  const d: Partial<DatiContabilita> = l ? datiContabilita(l) : {}
  return {
    tipi: (d.interventi ?? []).filter((x): x is TipoIntervento => TIPI_INTERVENTO.some((t) => t.id === x)),
    destinazioni: (d.destinazioni ?? []).filter((x): x is Destinazione => DESTINAZIONI.some((t) => t.id === x)),
    vincolato: !!d.vincolato,
    inUso: !!d.inUso,
  }
}

/**
 * Una nota «Vale per: …» o «Destinazione: …» vale per questo intervento?
 * Senza risposta nei dati, sì. Con risposta: se nomina almeno una delle scelte.
 */
export function valePerIntervento(nota: string, scelte: readonly string[], elenco: readonly { id: string; nota: RegExp }[]): boolean {
  if (!scelte.length) return true
  const nominate = elenco.filter((t) => t.nota.test(nota))
  if (!nominate.length) return true
  return nominate.some((t) => scelte.includes(t.id))
}
