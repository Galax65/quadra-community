/**
 * I RICHIAMI «VEDI VOCE»: una riga di misura che prende la quantità di un'altra voce
 * (`vediVoce`, l'id della voce). Il codice che si legge accanto si ricava ogni volta dalla
 * voce richiamata: non sta nella descrizione, così segue l'articolo quando cambia.
 *
 * I lavori importati prima (fino alla 3.3.0) hanno invece la scritta «(vedi voce CODICE)»
 * nella descrizione e un numero fermo: qui la si trova, si dice se il codice non c'è più, e
 * si trasforma in un richiamo vero, solo se l'utente lo chiede. Modulo PURO.
 */
import type { MisurazioneRiga } from '../compositore/misurazioni'
import type { Trovato } from './controlli'
import { modificaVoce, quantitaVoce, revisione, sigla, type Lavoro, type Revisione, type Voce } from './modello'

const codiceDi = (r: Revisione, v: Voce): string => r.articoli.find((a) => a.id === v.articolo)?.codice.trim() ?? ''

/** Il codice, di adesso, della voce richiamata da una riga; '' se la riga non richiama nulla. */
export function codiceRichiamato(r: Revisione, m: Pick<MisurazioneRiga, 'vediVoce'>): string {
  const v = m.vediVoce ? r.voci.find((x) => x.id === m.vediVoce) : undefined
  return v ? codiceDi(r, v) || 'senza codice' : ''
}

/** Le misure per una stampa: la descrizione dei richiami col codice di adesso. */
export function misurePerStampa(r: Revisione, misure: MisurazioneRiga[]): MisurazioneRiga[] {
  if (!misure.some((m) => m.vediVoce)) return misure
  return misure.map((m) => { const c = codiceRichiamato(r, m); return c ? { ...m, descrizione: [m.descrizione, `(vedi voce ${c})`].filter(Boolean).join(' ') } : m })
}

/** Vero se richiamare `a` da `da` chiuderebbe un cerchio (la voce finirebbe per misurare sé stessa). */
export function richiamoCircolare(r: Revisione, da: string, a: string): boolean {
  const viste = new Set<string>(), coda = [a]
  while (coda.length) {
    const id = coda.pop()!
    if (id === da) return true
    if (viste.has(id)) continue
    viste.add(id)
    for (const m of r.voci.find((v) => v.id === id)?.misure ?? []) if (m.vediVoce) coda.push(m.vediVoce)
  }
  return false
}

/** «(vedi voce CODICE)» scritto a mano nella descrizione di una riga. */
export const SCRITTA = /\s*\(vedi voce (.+?)\)(?=\s|$)/i

export interface ScrittaVediVoce {
  voce: string
  /** L'indice della riga di misura. */
  riga: number
  codice: string
  /** Quante altre voci della revisione hanno quel codice. */
  presenti: number
  /** La voce da richiamare: il codice c'è una volta sola, la quantità torna, non è un cerchio. */
  a?: string
}

/** Le scritte «(vedi voce CODICE)» di una revisione che non sono un richiamo. */
export function scritteVediVoce(r: Revisione): ScrittaVediVoce[] {
  const out: ScrittaVediVoce[] = []
  for (const v of r.voci) v.misure.forEach((m, riga) => {
    const codice = m.vediVoce ? '' : SCRITTA.exec(m.descrizione ?? '')?.[1]?.trim() ?? ''
    if (!codice) return
    const chi = r.voci.filter((x) => x.id !== v.id && codiceDi(r, x).toUpperCase() === codice.toUpperCase())
    const torna = chi.length === 1 && m.l1 != null && Math.abs(m.l1 - quantitaVoce(chi[0]!)) < 0.005 && !richiamoCircolare(r, v.id, chi[0]!.id)
    out.push({ voce: v.id, riga, codice, presenti: chi.length, ...(torna ? { a: chi[0]!.id } : {}) })
  })
  return out
}

/** Una scritta diventa un richiamo vero: il codice esce dalla descrizione, L1 segue la voce. */
export function scrittaInRichiamo(l: Lavoro, revId: string, voceId: string, riga: number): Lavoro {
  const r = revisione(l, revId), s = scritteVediVoce(r).find((x) => x.voce === voceId && x.riga === riga)
  if (!s?.a) throw new Error('La riga non si può più trasformare: il codice o la quantità sono cambiati')
  const v = r.voci.find((x) => x.id === voceId)!
  return modificaVoce(l, revId, voceId, {
    misure: v.misure.map((m, i) => {
      if (i !== riga) return m
      const { l1: _l, ...f } = m.formule ?? {}, { formule: _f, ...resto } = m
      return { ...resto, descrizione: (m.descrizione ?? '').replace(SCRITTA, '').trim(), vediVoce: s.a!, ...(Object.keys(f).length ? { formule: f } : {}) }
    }),
  })
}

/** I controlli sulle scritte rimaste, nelle revisioni aperte. */
export function controlliRichiami(l: Lavoro): Trovato[] {
  const out: Trovato[] = []
  for (const r of l.revisioni) if (r.stato === 'aperta') for (const s of scritteVediVoce(r)) {
    const dove = `${sigla(r.numero)}, ${codiceDi(r, r.voci.find((v) => v.id === s.voce)!) || 'voce senza codice'}, riga ${s.riga + 1}`
    if (!s.presenti) out.push({ regola: 'computo.vedi-voce-perso', livello: 'avviso', area: 'computo', dove: r.id, posti: [{ voce: s.voce, riga: s.riga }], che: `${s.voce} ${s.riga}`, testo: `${dove}: è scritto «vedi voce ${s.codice}», ma nessuna voce ha più quel codice.` })
    else if (s.a) out.push({ regola: 'computo.vedi-voce-scritto', livello: 'nota', area: 'computo', dove: r.id, posti: [{ voce: s.voce, riga: s.riga }], richiamo: { voce: s.voce, riga: s.riga }, testo: `${dove}: «vedi voce ${s.codice}» è solo una scritta, con un numero fermo. Trasformata in richiamo, codice e quantità seguono quella voce.` })
  }
  return out
}
