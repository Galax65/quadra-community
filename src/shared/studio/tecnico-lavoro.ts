/**
 * CHI FIRMA QUESTO LAVORO. Nello studio un lavoro lo firma Tizio e un altro Caio: la scelta sta nel
 * file del lavoro (`Lavoro.tecnico`: il richiamo alla scheda e il nome), così vale su ogni computer.
 * I dati della persona (codice fiscale, iscrizione, PEC) nel file non entrano: si leggono dalle
 * schede dello studio (tecnici.ts). Senza scelta firma il tecnico di questo computer (profilo.ts).
 *
 * Se la scheda qui non c'è, resta il nome e il resto è da completare: mai i dati di un altro.
 */
import { impostaDati, type Lavoro, type TecnicoDelLavoro } from '../lavoro/modello'
import { type ProfiloTecnico, firmaDi, leggiProfilo } from './profilo'
import { type Tecnico, leggiTecnici, schedaDi } from './tecnici'

export interface ChiFirma {
  profilo: ProfiloTecnico
  /** Il tecnico è scelto nel lavoro (se no è quello di questo computer). */
  scelto: boolean
  /** La sua scheda nello studio, se c'è. */
  scheda?: Tecnico
  /** Scelto, ma la scheda su questo computer non c'è. */
  manca: boolean
}

export function chiFirma(l: Pick<Lavoro, 'tecnico'> | null | undefined, tt: Tecnico[] = leggiTecnici(), mio: ProfiloTecnico = leggiProfilo()): ChiFirma {
  const t = l?.tecnico
  if (!t || typeof t.nome !== 'string' || !t.nome) return { profilo: mio, scelto: false, manca: false }
  const nome: ProfiloTecnico = { ...(t.titolo ? { titolo: t.titolo } : {}), nome: t.nome }
  const scheda = tt.find((x) => x.id === t.id) ?? schedaDi(tt, nome)
  return scheda ? { profilo: scheda.profilo, scelto: true, scheda, manca: false } : { profilo: nome, scelto: true, manca: true }
}
export const profiloDelLavoro = (l: Pick<Lavoro, 'tecnico'> | null | undefined): ProfiloTecnico => chiFirma(l).profilo

const piano = (s: string | undefined): string => (s ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
/**
 * Sceglie chi firma (null: il tecnico di questo computer). Il progettista dei dati generali lo segue
 * se era quello di prima, o se è vuoto e il progetto è nell'incarico; un altro nome resta com'è.
 */
export function scegliTecnico(l: Lavoro, t: Tecnico | null, prima: ProfiloTecnico, mio: ProfiloTecnico, progetta: boolean): Lavoro {
  const { tecnico: _via, ...resto } = l
  const dopo = t?.profilo ?? mio
  const scelto: TecnicoDelLavoro | undefined = t ? { id: t.id, ...(t.profilo.titolo ? { titolo: t.profilo.titolo } : {}), nome: t.profilo.nome! } : undefined
  const out: Lavoro = scelto ? { ...resto, tecnico: scelto } : resto
  const pr = l.dati.progettista, eraLui = !!pr && [firmaDi(prima), prima.nome].some((x) => !!x && piano(x) === piano(pr))
  return dopo.nome && (eraLui || (!pr && !!t && progetta)) ? impostaDati(out, { progettista: firmaDi(dopo) }) : out
}
