/**
 * PREFERENZE DI STAMPA — una sola per tutto il programma.
 *
 * Erano tre: le opzioni del computo (descrizione estesa/ridotta/accorciata con
 * le prime e le ultime righe), quelle degli atti contabili e lo stile del
 * foglio. Risultato: le prime 3 e le ultime 2 righe impostate nel computo non
 * valevano nel libretto, che ne stampava 4 e 3 per conto suo. Qui stanno
 * insieme, si salvano insieme e valgono per ogni stampa, di progetto o di
 * contabilità.
 *
 * Sono preferenze di chi stampa, non dati del lavoro: vivono nel programma e
 * non entrano nel file di progetto.
 *
 * Fa eccezione la DESCRIZIONE delle stampe di progetto diverse dal computo
 * (elenco prezzi, stima, incidenze, lista delle lavorazioni…): ognuna ha la
 * sua, perché l'elenco prezzi è un documento del contratto e va per intero,
 * mentre la stima si legge con la sola descrizione breve. Si sceglie nel
 * pannello «Opzioni» della sua anteprima, come quella del computo.
 */
import { STILE_STAMPA_DEFAULT, type StileStampa } from '../doc/stile-stampa'

export interface PreferenzeStampa {
  /** Quanto testo della voce: tutto, la sola descrizione breve, o inizio e fine. */
  descrizione: 'estesa' | 'ridotta' | 'compatta'
  /** Con 'compatta': righe stampate all'inizio e alla fine della declaratoria. */
  righeMax: number
  righeFinali: number
  /** Descrizione breve in grassetto sopra l'estesa. */
  conRidotta: boolean
  /** Computo senza prezzi (computo metrico non estimativo). */
  senzaPrezzi: boolean
  /** Riga WBS sotto ogni voce. */
  rigaWbs: boolean
  riepilogo: 'entrambi' | 'categorie' | 'wbs' | 'nessuno'
  /** Date dei rilevamenti accanto alla tariffa (libretto delle misure). */
  date: boolean
  /** Come si raggruppano e ordinano le voci in stampa: per categorie (l'ordine della struttura), per WBS, o nell'ordine manuale. */
  raggruppa: 'categorie' | 'wbs' | 'manuale'
  /** Righe di misura sotto ogni voce del computo: senza, la voce porta la sola quantità (stampa sintetica). */
  misure: boolean
  /** Luogo, data e firme in calce agli elaborati di progetto. */
  firme: boolean
  /** Luogo della firma («Udine»): vuoto = il comune dei lavori. */
  luogo: string
  /** Copertina (frontespizio) in testa agli elaborati di progetto. */
  copertina: boolean
  /** Foglio, margini, carattere, testata e cartiglio. */
  stile: StileStampa
  /** La descrizione delle altre stampe di progetto, una per stampa (chiave: il tipo, es. 'elenco-prezzi'). */
  perStampa?: Record<string, Partial<DescrizioneStampa>>
}

/** Quanto testo della voce: le scelte di descrizione di una stampa. */
export type DescrizioneStampa = Pick<PreferenzeStampa, 'descrizione' | 'righeMax' | 'righeFinali' | 'conRidotta'>

/** Come nasce la descrizione di ogni stampa di progetto, finché non la si cambia. */
export const DESCRIZIONE_DI_STAMPA: Record<string, DescrizioneStampa> = {
  'elenco-prezzi': { descrizione: 'estesa', righeMax: 3, righeFinali: 2, conRidotta: false },
  'elenco-np': { descrizione: 'estesa', righeMax: 3, righeFinali: 2, conRidotta: false },
  'verbale-np-computo': { descrizione: 'estesa', righeMax: 3, righeFinali: 2, conRidotta: false },
  'lista-lavorazioni': { descrizione: 'estesa', righeMax: 3, righeFinali: 2, conRidotta: false },
  'stima-lavori': { descrizione: 'ridotta', righeMax: 3, righeFinali: 2, conRidotta: false },
  'incidenza-manodopera': { descrizione: 'ridotta', righeMax: 2, righeFinali: 0, conRidotta: false },
  'incidenza-sicurezza': { descrizione: 'ridotta', righeMax: 3, righeFinali: 0, conRidotta: false },
}

/** La descrizione di una stampa: la sua, se ne ha una propria; altrimenti quella comune (computo e atti). */
export function descrizioneDi(p: PreferenzeStampa, stampa?: string): DescrizioneStampa {
  const comune: DescrizioneStampa = { descrizione: p.descrizione, righeMax: p.righeMax, righeFinali: p.righeFinali, conRidotta: p.conRidotta }
  const base = stampa ? DESCRIZIONE_DI_STAMPA[stampa] : undefined
  return base ? { ...base, ...(p.perStampa?.[stampa!] || {}) } : comune
}
/** Una stampa ha una descrizione sua (non quella comune)? */
export const haDescrizionePropria = (stampa?: string): boolean => !!stampa && stampa in DESCRIZIONE_DI_STAMPA

export const PREFERENZE_STAMPA_DEFAULT: PreferenzeStampa = {
  descrizione: 'compatta', righeMax: 3, righeFinali: 2, conRidotta: true,
  senzaPrezzi: false, rigaWbs: true, riepilogo: 'entrambi', date: true,
  raggruppa: 'categorie', misure: true, firme: true, luogo: '', copertina: false,
  stile: { ...STILE_STAMPA_DEFAULT },
}

export const CHIAVE_PREFERENZE_STAMPA = 'quadra:stampe'

export function leggiPreferenzeStampa(): PreferenzeStampa {
  try {
    const salvate = JSON.parse(localStorage.getItem(CHIAVE_PREFERENZE_STAMPA) || '{}') as Partial<PreferenzeStampa>
    return { ...PREFERENZE_STAMPA_DEFAULT, ...salvate, stile: { ...STILE_STAMPA_DEFAULT, ...(salvate.stile || {}) } }
  } catch {
    return { ...PREFERENZE_STAMPA_DEFAULT }
  }
}

export function salvaPreferenzeStampa(p: PreferenzeStampa): void {
  try { localStorage.setItem(CHIAVE_PREFERENZE_STAMPA, JSON.stringify(p)) } catch { /* preferenza non salvata: pazienza */ }
}

/** Righe da stampare di una declaratoria, o undefined se va stampata intera. */
export function limiteRighe(p: PreferenzeStampa): { maxRighe?: number; righeFinali?: number } {
  if (p.descrizione !== 'compatta') return {}
  return { maxRighe: Math.max(1, p.righeMax), righeFinali: Math.max(0, p.righeFinali) }
}
