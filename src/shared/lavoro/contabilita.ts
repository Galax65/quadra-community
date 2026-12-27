/**
 * I DATI DELLA CONTABILITÀ di un lavoro: il contratto come atto, i tempi, i
 * pagamenti. L'anagrafica (oggetto, CUP, CIG, committente, impresa, RUP,
 * direttore dei lavori) sta nei dati generali: qui non si ripete.
 *
 * I TEMPI si contano dagli atti, non si presumono: dalla consegna e dai giorni
 * utili il termine contrattuale; con le sospensioni (chiuse dalla ripresa) e le
 * proroghe il termine vigente; con l'ultimazione il ritardo. Una sospensione
 * senza ripresa resta aperta e lo si dice; un termine che non si può calcolare
 * si dichiara tale, con il dato che manca (art. 121 D.Lgs. 36/2023).
 */
import type { IndiciTol, QuotaTol } from './tol'
import { TITOLI_FVG_ELENCO, titoloNellAmbito, type AmbitoNormativo } from './normativa'
import type { Incarico } from './incarico'
import { addDaysIt, giorniTraIt } from '../date-it'
import { FASI, nuovoId, type Fase, type Lavoro } from './modello'
import type { Pratica } from './pratiche'
import type { ImportiAtti } from './importi-atti'

export interface Sospensione {
  id: string
  /** Verbale di sospensione (gg/mm/aaaa). */
  dal: string
  /** Verbale di ripresa; assente = ancora sospesi. */
  al?: string
  motivo?: string
  /** Sospensione parziale (art. 121 c. 7): solo le lavorazioni indicate. */
  parziale?: boolean
  lavorazioniSospese?: string
  /** Per il verbale (art. 8 c. 1 All. II.14): stato dei lavori al momento e cautele adottate. */
  statoLavori?: string
  cautele?: string
}

export interface Proroga {
  id: string
  data?: string
  giorni: number
  motivo?: string
  /** L'istanza dell'impresa: di quando è, e quanti giorni chiede (se ne possono concedere meno). */
  dataIstanza?: string
  giorniRichiesti?: number
  /** L'atto che la concede («nota del RUP prot. 1234»): nei verbali che seguono. */
  atto?: string
}

export interface DatiContabilita {
  /**
   * LAVORO PRIVATO: il Codice dei contratti pubblici non si applica. Gli atti
   * si riducono all'essenziale (libretto, SAL, certificato, consuntivo, conto
   * finale), senza RUP, DURC, ritenuta di legge e riferimenti normativi.
   */
  privato?: boolean
  /**
   * PFTE ED ESECUTIVO IN FASE UNICA (opera pubblica): il progetto si redige in
   * un livello solo. I contenuti sono quelli dell'esecutivo; cambia il nome della
   * fase nelle intestazioni (documenti/catalogo.ts, titoloFase).
   */
  faseUnica?: boolean
  /** L'incarico dello studio in questo lavoro (incarico.ts): assente = tutto. */
  incarico?: Incarico
  /** Ritenuta di garanzia % sul progressivo: vuota = 0,50 di legge nel pubblico, nessuna nel privato. */
  ritenutaPct?: number | null
  /** Importo dei LAVORI offerto, netto, come scritto nel contratto (es. 154.083,59): gli atti
   *  citano questo invece del calcolato, che può differire di un centesimo per arrotondamento. */
  importoOfferta?: number | null
  /** Il giorno della consegna è il primo dei giorni utili (termine = consegna + giorni − 1).
   *  Senza: il giorno iniziale non si conta (art. 2963 c.c.), termine = consegna + giorni. */
  giornoConsegnaIncluso?: boolean
  /* Le parti e gli atti a monte, per i verbali e gli atti di perizia. */
  /** Sede e codice fiscale dell'impresa. */
  impresaSede?: string
  impresaCF?: string
  /** PEC dell'impresa: gli inviti, le contestazioni e gli ordini del CSE le arrivano lì. */
  impresaPec?: string
  /** Direttore tecnico di cantiere (o preposto) dell'impresa: è presente ai sopralluoghi e alle riunioni. */
  direttoreCantiere?: string
  /** Chi rappresenta l'impresa negli atti, in che veste, luogo e data di nascita. */
  rappresentante?: string
  rappresentanteQualita?: string
  rappresentanteNascita?: string
  /** Ufficio o veste del RUP («Responsabile del Servizio Tecnico Manutentivo e OO.PP.»). */
  ufficioRup?: string
  /** PEC della stazione appaltante o del committente: le lettere del CSE e del DL la citano. */
  pecCommittente?: string
  /** I comuni dove si pubblica l'avviso ai creditori, se non è solo quello dei lavori. */
  comuniAvviso?: string
  /** Approvazione del progetto («delibera della Giunta Comunale n. 64 del 24/04/2025»). */
  approvazioneProgetto?: string
  /** Se la Regione ha prorogato il prezzario: fino a quando e con quale atto (validita-prezzario.ts). */
  prorogaPrezzario?: string
  /** Aggiudicazione («determinazione n. 909 del 10/06/2025»). */
  aggiudicazione?: string
  /** Inizio dei lavori, se non è il giorno della consegna: ha un suo verbale. */
  dataInizioLavori?: string
  /** La consegna, se non è quella di tutto il lavoro in una volta (art. 3 c. 9 All. II.14). */
  consegnaMod?: 'urgenza' | 'parziale'
  /** Il giorno in cui il coordinatore ha verificato il POS dell'impresa: lo cita il verbale di consegna. */
  posVerificatoIl?: string
  /** Consegna d'urgenza: le lavorazioni da eseguire subito, comprese le opere provvisionali. */
  lavorazioniUrgenti?: string
  /** Consegna parziale: che cosa si consegna e che cosa non è ancora disponibile. */
  areeConsegnate?: string
  areeNonDisponibili?: string
  /** Consegna parziale: l'ultimo verbale, da cui decorrono i termini. */
  dataUltimaConsegna?: string
  /** Codice fiscale della stazione appaltante, e chi roga l'atto di sottomissione in forma pubblica amministrativa. */
  committenteCF?: string
  segretarioRogante?: string
  /** Le posizioni dell'impresa, per la relazione sul conto finale («n. … , sede di …»). */
  inps?: string
  inail?: string
  cassaEdile?: string
  cciaa?: string
  rea?: string
  /** Giorni concessi con il certificato di ultimazione per lavorazioni di piccola entità. */
  giorniCompletamento?: number | null
  /* Le dichiarazioni di chiusura: fatti che la contabilità non registra. Vuote,
     CRE e relazione sul conto finale le lasciano da completare, tutte e due. */
  infortuni?: string
  occupazioniDanni?: string
  cessioniCredito?: string
  avvisiCreditori?: string
  svincoloGaranzie?: string
  /* Il contratto come atto. */
  numeroContratto?: string
  dataStipula?: string
  registrazione?: string
  /* I tempi. */
  dataConsegna?: string
  giorniUtili?: number | null
  sospensioni: Sospensione[]
  proroghe: Proroga[]
  dataUltimazione?: string
  /* I pagamenti. */
  /** Anticipazione del prezzo, % del contratto (art. 125 c. 1: di norma 20). */
  anticipazionePct?: number | null
  /** Penale per ritardo, per mille al giorno del netto contrattuale (0,3–1). */
  penalePerMille?: number | null
  ivaPct?: number | null
  /** Importo minimo di un SAL, se il capitolato lo fissa. */
  importoMinimoSal?: number | null
  /** Arrotondamento per difetto del credito del certificato (es. 100 €): il resto matura dopo. */
  arrotondamentoCertificato?: number | null
  /** Articolo del capitolato richiamato nel certificato di pagamento. */
  articoloCapitolato?: string
  /* La revisione dei prezzi (art. 60 e All. II.2-bis D.Lgs. 36/2023). */
  /** Clausola attiva: il DL associa a ogni SAL l'indice sintetico del suo periodo. */
  revisioneAttiva?: boolean
  /** ISmo: indice sintetico revisionale del mese di aggiudicazione. */
  indiceBase?: number | null
  /** Mese di aggiudicazione (mm/aaaa) e indice usato (es. «indice sintetico TOL, Tab. A»). */
  meseAggiudicazione?: string
  indiceDescrizione?: string
  /** Gli indici pubblicati, mese per mese («aaaa-mm»): ne escono l'ISmo e l'ISpx di ogni SAL (indici-revisione.ts). */
  indiciMensili?: Record<string, number>
  /** Le TOL del progetto coi loro pesi e gli indici pubblicati di ognuna: l'indice sintetico esce da qui (tol.ts). */
  tol?: QuotaTol[]
  indiciTol?: IndiciTol
  /* La chiusura. */
  /** Iter del conto finale (art. 7 c. 3 e art. 12 c. 1 lett. e) All. II.14). */
  contoFinale?: { dataCompilazione?: string; dataInvito?: string; giorniTermine?: number | null; dataFirma?: string; esito?: 'firmatoConConferma' | 'firmatoSenzaConferma' | 'nonFirmato' }
  /** DURC: lo svincolo della ritenuta è subordinato alla regolarità contributiva. */
  durcRegolare?: boolean
  durcData?: string
  /** Contabilità semplificata (lavori sotto 40.000 €, art. 12 c. 11-bis All. II.14): fatture col visto del DL. */
  semplificata?: boolean
  fatture?: Fattura[]
  /** Accordo quadro (art. 59): importo massimo e contratti applicativi. */
  accordoQuadro?: { importoMassimo: number | null; applicativi: { numero: number; data?: string; oggetto?: string; importo: number }[] }
  /** La stima scritta a mano quando il computo non c'è (stimaDi): la usano i documenti finché un computo non arriva. */
  stima?: StimaSenzaComputo
  /** Gli importi scritti a mano per conto finale, CRE e perizie, quando il contratto o i SAL non sono qui (importi-atti.ts). */
  importiAtti?: ImportiAtti
  /** La legge sull'edilizia che si applica alle pratiche (normativa.ts): assente = FVG. */
  ambitoNormativo?: AmbitoNormativo
  /** Lavoro privato, prima delle pratiche: il titolo abilitativo unico (lo legge praticheDi). */
  titoloAbilitativo?: TitoloAbilitativo
  /** Lavoro privato: le pratiche edilizie, in fila (pratiche.ts). */
  pratiche?: Pratica[]
  /**
   * Lavoro privato: il PERCORSO, in ordine — le fasi di progetto accese ('pfte' lo studio di
   * fattibilità, 'esecutivo') e le pratiche (`pratica:<id>`), come le mette chi lavora (pratiche.ts).
   * Assente: quello proposto (percorsoDi).
   */
  percorso?: string[]
  /* L'intervento (intervento.ts): decide gli articoli proposti dai modelli guidati. */
  /** Tipi di intervento (art. 3 D.P.R. 380/2001), anche più d'uno. */
  interventi?: string[]
  /** Destinazioni d'uso (art. 23-ter D.P.R. 380/2001). */
  destinazioni?: string[]
  /** Immobile vincolato (D.Lgs. 42/2004). */
  vincolato?: boolean
  /** L'edificio resta in uso durante i lavori. */
  inUso?: boolean
}

/**
 * I TITOLI ABILITATIVI di un intervento privato, come li chiama il Codice regionale
 * dell\'edilizia del Friuli Venezia Giulia (L.R. 11 novembre 2009, n. 19): non c'è la
 * CILA, c'è l'attività edilizia libera asseverata (art. 16 bis). Accanto ai titoli,
 * le SANATORIE degli interventi già fatti: il permesso di costruire in sanatoria
 * (art. 49), la SCIA in sanatoria (art. 50), la comunicazione asseverata tardiva
 * (art. 51 c. 4 bis) e il recupero di conformità in autotutela (artt. 53 bis e 53 ter).
 * Un lavoro ne ha quanti ne servono, in fila: le PRATICHE (pratiche.ts).
 */
export type TitoloAbilitativo =
  | 'libera' | 'libera-asseverata' | 'scia' | 'scia-alternativa' | 'pdc'
  | 'libera-asseverata-tardiva' | 'scia-sanatoria' | 'pdc-sanatoria' | 'autotutela'
export interface DescrittoreTitolo {
  id: TitoloAbilitativo
  etichetta: string
  /** Il nome corto, per l'albero e i titoli delle pagine. */
  breve: string
  norma: string
  /** Una sanatoria: regolarizza opere già fatte. */
  sanatoria?: boolean
  /** Il titolo ordinario di cui la sanatoria prende gli elaborati (relazione, grafici, stato legittimo…). */
  base?: TitoloAbilitativo
  /** In chiaro: quando si usa. */
  nota?: string
}
/**
 * I titoli del FVG (L.R. 19/2009): l'ambito predefinito. Per un lavoro si leggono con
 * titoliPer(ambitoDi(l)) (normativa.ts), che dà anche quelli nazionali.
 */
export const TITOLI_ABILITATIVI: DescrittoreTitolo[] = TITOLI_FVG_ELENCO
/** Il titolo come lo dice l'ambito del lavoro (predefinito: FVG). */
export const descrittoreTitolo = (t: TitoloAbilitativo, a: AmbitoNormativo = 'fvg'): DescrittoreTitolo => titoloNellAmbito(t, a)
/** Il titolo ordinario che fa da base (gli elaborati comuni), o il titolo stesso. */
export const baseTitolo = (t: TitoloAbilitativo): TitoloAbilitativo => descrittoreTitolo(t)?.base ?? t
/** Il valore letto da un file: «cila» (prima del codice regionale) è l\'edilizia libera asseverata. */
export function titoloValido(t: unknown): TitoloAbilitativo | undefined {
  if (t === 'cila') return 'libera-asseverata'
  return typeof t === 'string' && TITOLI_ABILITATIVI.some((x) => x.id === t) ? t as TitoloAbilitativo : undefined
}

/**
 * LA STIMA SENZA COMPUTO. Un capitolato, una relazione CAM, un PSC si fanno
 * anche senza computo (l'incarico è solo quello, o il computo lo fa un altro):
 * l'importo dei lavori, i costi della sicurezza e della manodopera si scrivono
 * qui, e le lavorazioni previste a parole («scavi, demolizioni, rifacimento
 * della copertura…») servono a proporre gli articoli e le schede giuste, come
 * farebbero le voci di un computo. Un computo, quando c'è, vince sempre.
 */
export interface StimaSenzaComputo {
  lavori?: number | null
  sicurezza?: number | null
  manodopera?: number | null
  /** Le lavorazioni previste, a parole. */
  lavorazioni?: string
}

/** La stima scritta a mano, se ha almeno un dato (altrimenti null). */
export function stimaDi(l: Lavoro | null | undefined): Required<Pick<StimaSenzaComputo, 'lavorazioni'>> & { lavori: number; sicurezza: number; manodopera: number | null } | null {
  const s = l ? datiContabilita(l).stima : undefined
  if (!s) return null
  const n = (x: number | null | undefined): number => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? Math.round(x * 100) / 100 : 0)
  const lavorazioni = (s.lavorazioni || '').trim()
  if (!n(s.lavori) && !n(s.sicurezza) && !n(s.manodopera) && !lavorazioni) return null
  return { lavori: n(s.lavori), sicurezza: n(s.sicurezza), manodopera: n(s.manodopera) || null, lavorazioni }
}

export interface Fattura {
  id: string
  numero?: string
  data?: string
  importo?: number | null
  oggetto?: string
  /** Data del visto del DL; assente = non ancora vistata. */
  vistoData?: string
  rilievi?: string
  /** Il visto sostituisce il certificato di regolare esecuzione. */
  sostituisceCre?: boolean
}

export const nuoviDatiContabilita = (): DatiContabilita => ({ sospensioni: [], proroghe: [] })

/** I dati della contabilità di un lavoro (vuoti, coi default, se non ancora scritti). */
export const datiContabilita = (l: Lavoro): DatiContabilita => ({ ...nuoviDatiContabilita(), ...(l.contabilita || {}) })

/**
 * Le fasi di progetto che si offrono per un computo. Nel lavoro pubblico il
 * D.Lgs. 36/2023 (art. 41) ha due livelli, PFTE ed esecutivo: il definitivo
 * non c'è più. Resta nel privato, dove può essere la fase dei titoli
 * abilitativi. Un lavoro pubblico che ha già un computo «definitivo» (un
 * progetto partito col D.Lgs. 50/2016) lo tiene: non si nasconde ciò che c'è.
 * `anche`: la fase del computo che si sta correggendo, che resta fra le scelte.
 */
export function fasiProgetto(l: Lavoro, anche?: Fase): Fase[] {
  if (datiContabilita(l).privato) return [...FASI]
  const usate = new Set(l.revisioni.filter((r) => r.tipo === 'computo').map((r) => r.fase))
  return FASI.filter((f) => f !== 'definitivo' || usate.has(f) || anche === f)
}

/** Cambia uno o più campi. */
export function impostaContabilita(l: Lavoro, patch: Partial<DatiContabilita>): Lavoro {
  return { ...l, contabilita: { ...datiContabilita(l), ...patch } }
}

export function aggiungiSospensione(l: Lavoro, s: Omit<Sospensione, 'id'>): Lavoro {
  const d = datiContabilita(l)
  if (d.sospensioni.some((x) => !x.al)) throw new Error("C'è già una sospensione senza ripresa: prima la ripresa")
  return impostaContabilita(l, { sospensioni: [...d.sospensioni, { ...s, id: nuovoId('sosp') }] })
}
export function modificaSospensione(l: Lavoro, id: string, patch: Partial<Omit<Sospensione, 'id'>>): Lavoro {
  const d = datiContabilita(l)
  return impostaContabilita(l, { sospensioni: d.sospensioni.map((x) => (x.id === id ? { ...x, ...patch } : x)) })
}
export function togliSospensione(l: Lavoro, id: string): Lavoro {
  return impostaContabilita(l, { sospensioni: datiContabilita(l).sospensioni.filter((x) => x.id !== id) })
}
export function aggiungiProroga(l: Lavoro, p: Omit<Proroga, 'id'>): Lavoro {
  return impostaContabilita(l, { proroghe: [...datiContabilita(l).proroghe, { ...p, id: nuovoId('prg') }] })
}
export function modificaProroga(l: Lavoro, id: string, patch: Partial<Omit<Proroga, 'id'>>): Lavoro {
  return impostaContabilita(l, { proroghe: datiContabilita(l).proroghe.map((x) => (x.id === id ? { ...x, ...patch } : x)) })
}
export function togliProroga(l: Lavoro, id: string): Lavoro {
  return impostaContabilita(l, { proroghe: datiContabilita(l).proroghe.filter((x) => x.id !== id) })
}

export interface TempiLavoro {
  termineContrattuale?: string
  /** Giorni di ogni sospensione (null se ancora aperta). */
  sospensioni: (Sospensione & { giorni: number | null })[]
  giorniSospensione: number
  sospensioneAperta: boolean
  giorniProroga: number
  /** Il maggior tempo delle perizie approvate. */
  giorniPerizie: number
  termineVigente?: string
  /** Giorni che restano al termine vigente, alla data di lettura o all'ultimazione (negativi = ritardo). */
  residuo: number | null
  ritardo: number
  /** Che cosa manca per calcolare il termine, quando non si può. */
  nonCalcolabile?: string
}

/** I giorni in più concessi con le perizie approvate: quelle di Lavoro, o quelle scritte a mano se non ce ne sono. */
export function giorniDellePerizie(l: Lavoro): number {
  const vere = l.revisioni.filter((r) => r.tipo === 'perizia')
  const valgono = vere.length ? vere.filter((r) => r.stato === 'chiusa') : (datiContabilita(l).importiAtti?.perizie ?? []).filter((p) => p.approvataIl || p.attoApprovazione)
  return valgono.reduce((n, p) => n + (p.giorniAggiuntivi ?? 0), 0)
}

/** Il quadro dei tempi alla data indicata (gg/mm/aaaa). */
export function tempiLavoro(l: Lavoro, oggi?: string): TempiLavoro {
  const d = datiContabilita(l)
  // consegna parziale: i termini decorrono dall'ultimo verbale (art. 3 c. 9 All. II.14)
  const parziale = d.consegnaMod === 'parziale'
  const decorrenza = parziale ? d.dataUltimaConsegna : d.dataConsegna
  const termineContrattuale = decorrenza && d.giorniUtili ? addDaysIt(decorrenza, d.giorniUtili - (d.giornoConsegnaIncluso ? 1 : 0)) || undefined : undefined
  const sospensioni = d.sospensioni
    .map((s) => ({ ...s, giorni: s.al ? giorniTraIt(s.dal, s.al) : null }))
    .map((s) => ({ ...s, giorni: s.giorni != null && s.giorni < 0 ? null : s.giorni }))
  const giorniSospensione = sospensioni.reduce((n, s) => n + (s.giorni ?? 0), 0)
  const sospensioneAperta = sospensioni.some((s) => !s.al)
  const giorniProroga = d.proroghe.reduce((n, p) => n + Math.max(0, Math.round(p.giorni || 0)), 0)
  const giorniPerizie = giorniDellePerizie(l)
  const termineVigente = termineContrattuale ? addDaysIt(termineContrattuale, giorniSospensione + giorniProroga + giorniPerizie) || undefined : undefined
  const rif = d.dataUltimazione || oggi
  const residuo = termineVigente && rif ? -(giorniTraIt(termineVigente, rif) ?? 0) : null
  return {
    termineContrattuale, sospensioni, giorniSospensione, sospensioneAperta, giorniProroga, giorniPerizie, termineVigente,
    residuo, ritardo: residuo != null && residuo < 0 ? -residuo : 0,
    nonCalcolabile: termineVigente ? undefined : !d.dataConsegna ? 'manca la data di consegna dei lavori' : !decorrenza ? "la consegna è parziale, e manca la data dell'ultimo verbale" : !d.giorniUtili ? "mancano i giorni utili per l'ultimazione" : undefined,
  }
}

/* ── Le fatture (contabilità semplificata) ───────────────────────────── */

export function aggiungiFattura(l: Lavoro, f: Omit<Fattura, 'id'>): Lavoro {
  return impostaContabilita(l, { fatture: [...(datiContabilita(l).fatture || []), { ...f, id: nuovoId('fatt') }] })
}
export function modificaFattura(l: Lavoro, id: string, patch: Partial<Omit<Fattura, 'id'>>): Lavoro {
  return impostaContabilita(l, { fatture: (datiContabilita(l).fatture || []).map((x) => (x.id === id ? { ...x, ...patch } : x)) })
}
export function togliFattura(l: Lavoro, id: string): Lavoro {
  return impostaContabilita(l, { fatture: (datiContabilita(l).fatture || []).filter((x) => x.id !== id) })
}
