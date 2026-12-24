/**
 * I TECNICI DELLO STUDIO: le schede di chi firma, in comune fra i computer. Su ognuno si sceglie chi
 * ci lavora, e la sua scheda diventa il profilo del tecnico (profilo.ts), che resta di quel computer.
 * Una scheda entra nell'elenco solo se la si aggiunge: sono dati personali.
 */
import { type ProfiloTecnico, CAMPI_PROFILO, CHIAVE_PROFILO, normalizzaProfilo } from './profilo'

export const CHIAVE_TECNICI = 'quadra:tecnici'
export interface Tecnico { id: string; profilo: ProfiloTecnico }
type Memoria = Pick<Storage, 'getItem' | 'setItem'>
const memoria = (): Memoria | null => { try { return globalThis.localStorage ?? null } catch { return null } }

export function normalizzaTecnici(x: unknown): Tecnico[] {
  const visti = new Set<string>()
  return (Array.isArray(x) ? x as { id?: unknown; profilo?: unknown }[] : []).flatMap((t) => {
    const profilo = normalizzaProfilo(t?.profilo)
    if (typeof t?.id !== 'string' || !t.id || visti.has(t.id) || !profilo.nome) return []
    visti.add(t.id); return [{ id: t.id, profilo }]
  })
}
export function leggiTecnici(m: Memoria | null = memoria()): Tecnico[] { try { return normalizzaTecnici(JSON.parse(m?.getItem(CHIAVE_TECNICI) || '[]')) } catch { return [] } }
export function scriviTecnici(tt: Tecnico[], m: Memoria | null = memoria()): boolean { try { m?.setItem(CHIAVE_TECNICI, JSON.stringify(normalizzaTecnici(tt))); return !!m } catch { return false } }

const piano = (s: string | undefined): string => (s ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
/** La scheda dell'elenco che è di questo profilo: stesso codice fiscale, o se manca lo stesso nome. */
export const schedaDi = (tt: Tecnico[], p: ProfiloTecnico): Tecnico | undefined =>
  tt.find((t) => !!p.codiceFiscale && piano(t.profilo.codiceFiscale) === piano(p.codiceFiscale)) ?? tt.find((t) => !!p.nome && piano(t.profilo.nome) === piano(p.nome) && (!p.codiceFiscale || !t.profilo.codiceFiscale))
/** Il profilo nell'elenco: nuovo, o al posto della sua scheda. */
export function conTecnico(tt: Tecnico[], p: ProfiloTecnico, id: string): Tecnico[] {
  const sua = schedaDi(tt, p)
  return sua ? tt.map((t) => (t === sua ? { ...t, profilo: normalizzaProfilo(p) } : t)) : [...tt, { id, profilo: normalizzaProfilo(p) }]
}
/** Il profilo di questo computer è uguale alla scheda dell'elenco? */
export const aggiornato = (t: Tecnico, p: ProfiloTecnico): boolean => CAMPI_PROFILO.every(({ chiave }) => (t.profilo[chiave] ?? '') === (p[chiave] ?? ''))
/** Questo computer è di questo tecnico: la sua scheda diventa il profilo. */
export function usaTecnico(t: Tecnico, m: Memoria | null = memoria()): boolean { try { m?.setItem(CHIAVE_PROFILO, JSON.stringify(t.profilo)); return !!m } catch { return false } }
