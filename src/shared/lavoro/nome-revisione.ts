/**
 * IL NOME DI UNA REVISIONE, con la sua sigla scritta una volta sola.
 *
 * Molti scrivono la sigla già nel nome («Progetto FTE rev.02»), e Quadra la aggiunge
 * accanto: ne usciva «Progetto FTE rev.02 rev.02». Chi mostra una revisione passa da
 * qui: dal nome si toglie la sigla DELLA STESSA revisione. Se il nome ne cita un'altra
 * («Aggiornamento della rev.01») il testo resta intero. Il nome salvato non cambia.
 *
 * PURO.
 */
import { type Revisione, nomeFase, sigla } from './modello'

const CITATA = /\brev(?:isione)?\b\.?\s*0*(\d{1,3})(?![\d]|[.,]\d)/gi

/** Il nome senza la sigla della sua revisione; vuoto se non resta altro. */
export function nomeSenzaSigla(nome: string | undefined, numero: number): string {
  const t = (nome || '').trim()
  const citate = [...t.matchAll(CITATA)].map((m) => Number(m[1]))
  if (!citate.length || citate.some((n) => n !== numero)) return t
  return t.replace(CITATA, '\u0000').replace(/[([]\s*\u0000\s*[)\]]/g, '\u0000')
    // con la sigla se ne va il segno che la univa al resto
    .replace(/\s*[-–—·,:]?\s*\u0000\s*$/, '').replace(/^\s*\u0000\s*[-–—·,:]?\s*/, '').replace(/\s*[-–—·]?\s*\u0000\s*/g, ' ').trim()
}

/** «Perizia», «Contratto», il nome della fase: quello che si dice di una revisione senza nome. */
const ripiegoDi = (r: Revisione, privato: boolean): string =>
  (r.tipo === 'computo' ? nomeFase(r.fase, privato) : r.tipo === 'contratto' ? 'Contratto' : 'Perizia')

/** Il nome da solo, dove la sigla è già scritta accanto. */
export const nomeSolo = (r: Revisione, o: { privato?: boolean; ripiego?: string } = {}): string =>
  nomeSenzaSigla(r.nome, r.numero) || (o.ripiego ?? ripiegoDi(r, !!o.privato))

/** «Progetto esecutivo rev.03»; con `prima`, «rev.03 Progetto esecutivo». */
export const nomeConSigla = (r: Revisione, o: { privato?: boolean; ripiego?: string; prima?: boolean } = {}): string =>
  (o.prima ? [sigla(r.numero), nomeSolo(r, o)] : [nomeSolo(r, o), sigla(r.numero)]).filter(Boolean).join(' ')
