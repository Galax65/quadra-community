/**
 * LE SPECIFICHE DI UN MATERIALE O DI UNA LAVORAZIONE, per i documenti del progetto:
 * l'articolo del capitolato che lo prescrive, la scheda del PSC con rischi e misure,
 * il paragrafo del fascicolo o del piano di manutenzione.
 *
 * Sono del LAVORO, accanto alle voci che le riguardano (`articolo`: il codice): così
 * una lavorazione nuova porta con sé i suoi testi, e Documenti li mette al loro posto
 * nel documento (dopo la sezione `dopo`, o in fondo), come sezioni che si spengono o
 * si riscrivono come le altre. Nascono da una proposta dell'assistente IA accettata
 * (proposte.ts), ma sono testi del lavoro come gli altri.
 *
 * Il testo è TESTO, non HTML: paragrafi separati da una riga vuota, righe che
 * cominciano con «- » per gli elenchi. Documenti lo scrive sul foglio con gli escape.
 *
 * PURO. Lavoro tiene i dati e basta: chi li impagina è Documenti (edizione completa).
 */
import { type Lavoro, nuovoId } from './modello'

export type DocumentoSpecifica = 'capitolato' | 'psc' | 'fascicolo' | 'manutenzione'
export const DOCUMENTI_SPECIFICA: Record<DocumentoSpecifica, string> = {
  capitolato: 'Capitolato speciale',
  psc: 'Piano di sicurezza (PSC)',
  fascicolo: 'Fascicolo dell\'opera',
  manutenzione: 'Piano di manutenzione',
}
export const eDocumentoSpecifica = (x: unknown): x is DocumentoSpecifica => typeof x === 'string' && x in DOCUMENTI_SPECIFICA

export interface Specifica {
  id: string
  documento: DocumentoSpecifica
  titolo: string
  /** Paragrafi separati da una riga vuota; «- » in testa a una riga fa un elenco. */
  testo: string
  /** L'id della sezione del documento dopo cui va (assente o non trovata: in fondo). */
  dopo?: string
  /** Il codice dell'articolo a cui si riferisce. */
  articolo?: string
  /** Chi l'ha proposta (il nome dell'assistente), se viene da una proposta. */
  da?: string
  /** Quando è entrata (ISO). */
  quando: string
}

export const specificheDi = (l: Lavoro | null | undefined, documento?: DocumentoSpecifica): Specifica[] =>
  (Array.isArray(l?.specifiche) ? l!.specifiche : []).filter((s) => !documento || s.documento === documento)

export function aggiungiSpecifica(l: Lavoro, s: Omit<Specifica, 'id' | 'quando'> & { quando?: string }): { lavoro: Lavoro; id: string } {
  if (!eDocumentoSpecifica(s.documento)) throw new Error('Documento sconosciuto')
  if (!s.titolo.trim() || !s.testo.trim()) throw new Error('Una specifica ha un titolo e un testo')
  const id = nuovoId('sp')
  const nuova: Specifica = { ...s, id, titolo: s.titolo.trim(), testo: s.testo.trim(), quando: s.quando ?? new Date().toISOString() }
  return { lavoro: { ...l, specifiche: [...specificheDi(l), nuova] }, id }
}

export function togliSpecifica(l: Lavoro, id: string): Lavoro {
  const resto = specificheDi(l).filter((s) => s.id !== id)
  const { specifiche: _s, ...senza } = l
  return resto.length ? { ...senza, specifiche: resto } : senza
}

/**
 * Le sezioni di un documento con le specifiche al loro posto: ognuna dopo la
 * sezione `dopo` (dopo le specifiche già messe lì), le altre in fondo. Generico:
 * lo usano il capitolato (blocchi) e i documenti composti (sezioni).
 */
export function conSpecifiche<T>(sezioni: T[], specifiche: Specifica[], id: (s: T) => string, crea: (sp: Specifica, prima: T | undefined) => T): T[] {
  if (!specifiche.length) return sezioni
  const ids = new Set(sezioni.map(id))
  const dopo = new Map<string, Specifica[]>()
  const fondo: Specifica[] = []
  for (const sp of specifiche) {
    if (sp.dopo && ids.has(sp.dopo)) dopo.set(sp.dopo, [...(dopo.get(sp.dopo) ?? []), sp])
    else fondo.push(sp)
  }
  const out: T[] = []
  for (const s of sezioni) {
    out.push(s)
    for (const sp of dopo.get(id(s)) ?? []) out.push(crea(sp, s))
  }
  for (const sp of fondo) out.push(crea(sp, sezioni[sezioni.length - 1]))
  return out
}
