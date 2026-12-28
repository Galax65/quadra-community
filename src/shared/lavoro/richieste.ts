/**
 * LE RICHIESTE DI DOCUMENTI A LAVORO (Docs/09-Documenti.md).
 *
 * Il lavoro vive in un posto solo: Lavoro. Documenti lo legge dalla fotografia che
 * Lavoro condivide (hub:condiviso) e, quando l'utente scrive un dato che è del
 * lavoro — un dato generale, la sede dell'impresa, la causa di una sospensione,
 * la motivazione di una perizia, un ordine di servizio — non lo tiene per sé:
 * lo CHIEDE a Lavoro (app:richiesta → hub:richiesta). Lavoro applica qui, con le
 * stesse funzioni pure che usava la sua pagina, e ripubblica: la fotografia nuova
 * torna a tutti. Così la data della sospensione resta scritta una volta sola, e
 * il giornale, lo scadenziario e il verbale la leggono tutti da lì.
 *
 * PURO: niente DOM, niente bus. Una richiesta non valida lancia, col perché.
 */
import { type CasoVariante, eCasoVariante } from './casi-variante'
import { CAMPI_DATI_GENERALI, type CampoDatiGenerali } from '../dati-generali'
import { type Lavoro, chiudi, descrivi, impostaDati, riapri } from './modello'
import { type DatiContabilita, aggiungiProroga, aggiungiSospensione, datiContabilita, impostaContabilita, modificaProroga, modificaSospensione, togliProroga, togliSospensione } from './contabilita'
import { campoLavoro, impostaCampo, leggiData } from './campi-lavoro'
import { CON_RIGHE, type DoveImporti, type RigaImporti, aggiungiRigaImporti, campoImportiValido, importiAtti, impostaImporto, impostaQuadroAMano, quadroPeriziaDaProgetto, togliRigaImporti } from './importi-atti'
import { nomiCategorieQuadro, portaNelQuadro, quadroPeriziaScritto } from './qe-lavoro'
import { AZIONI_QUADRO, type AzioneQuadro, CAMPI_RIGA_QE, type ModificaQuadro, modificaQuadro } from '../quadro-comandi'
import { normalizzaQE } from '../quadro-economico'
import { type TipoAttoLibero, aggiungiAtto, modificaAtto, registraConsegna, togliAtto } from './atti'
import { type TitoloAbilitativo, titoloValido } from './contabilita'
import { type FaseProgettoPrivato, type TappaPercorso, FASI_PROGETTO_PRIVATO, aggiungiFaseProgetto, aggiungiPratica, mettiTappa, spostaTappa, togliTappa } from './pratiche'
import { segnaEsiti } from './esito-proposte'
import { type Parcella, parcellaValida } from '../corrispettivi/parcelle'
import { mettiParcella, portaParcellaNelQE, togliParcella } from './parcelle'
import { type PacchettoProposte, aggiungiPacchetto, leggiPacchetto, togliProposta } from './proposte'

/**
 * I campi dei dati della contabilità che appartengono agli ATTI, e che quindi si
 * scrivono da Documenti: le parti, gli atti a monte, le dichiarazioni di chiusura.
 * I tempi e gli estremi del contratto si scrivono anche da «Dati per i documenti», campo per campo
 * (richiesta 'campo'); i conti li fa sempre Lavoro.
 */
export const CAMPI_CONTABILITA_DOCUMENTI = [
  'impresaSede', 'impresaCF', 'impresaPec', 'direttoreCantiere', 'rappresentante', 'rappresentanteQualita', 'rappresentanteNascita',
  'ufficioRup', 'pecCommittente', 'comuniAvviso', 'approvazioneProgetto', 'prorogaPrezzario', 'aggiudicazione',
  'consegnaMod', 'lavorazioniUrgenti', 'areeConsegnate', 'areeNonDisponibili',
  'committenteCF', 'segretarioRogante', 'inps', 'inail', 'cassaEdile', 'cciaa', 'rea',
  'infortuni', 'occupazioniDanni', 'cessioniCredito', 'avvisiCreditori', 'svincoloGaranzie',
] as const satisfies readonly (keyof DatiContabilita)[]
export type CampoContabilitaDocumenti = (typeof CAMPI_CONTABILITA_DOCUMENTI)[number]

/**
 * Le CLAUSOLE DI PAGAMENTO che il capitolato e lo schema di contratto scrivono e
 * la contabilità applica: penale, anticipazione, rata di SAL. Sono un dato solo,
 * in Lavoro; il modulo del capitolato le scrive lì.
 */
export const CAMPI_CLAUSOLE = ['penalePerMille', 'anticipazionePct', 'importoMinimoSal'] as const satisfies readonly (keyof DatiContabilita)[]
export type CampoClausola = (typeof CAMPI_CLAUSOLE)[number]

/** La stima senza computo (StimaSenzaComputo), più i giorni utili: si scrive da Documenti quando il computo non c'è. */
export const CAMPI_STIMA = ['lavori', 'sicurezza', 'manodopera', 'lavorazioni', 'giorni'] as const
export type CampoStima = (typeof CAMPI_STIMA)[number]

/** I campi di una sospensione: le date e la causa, e quelli che servono solo al verbale (art. 8 All. II.14). */
export const CAMPI_SOSPENSIONE_DOCUMENTI = ['dal', 'al', 'motivo', 'parziale', 'lavorazioniSospese', 'statoLavori', 'cautele'] as const
/** Una proroga: data, giorni, motivo e l'atto che la concede (lo citano i verbali che seguono). */
export const CAMPI_PROROGA_DOCUMENTI = ['data', 'giorni', 'motivo', 'atto', 'dataIstanza', 'giorniRichiesti'] as const
/** Motivazione e approvazione di una perizia: si scrivono anche a perizia approvata. */
export const CAMPI_PERIZIA_DOCUMENTI = ['motivazione', 'attoApprovazione', 'giorniAggiuntivi', 'casoArt120'] as const
/** I campi di un atto scritto a mano (ordine di servizio, accertamento, relazione al RUP). */
export const CAMPI_ATTO_DOCUMENTI = ['data', 'oggetto', 'testo'] as const
export const TIPI_ATTO_LIBERO: readonly TipoAttoLibero[] = ['ordine', 'accertamento', 'relazioneRup']

export type RichiestaLavoro =
  | { cosa: 'dati'; campo: CampoDatiGenerali; valore: string }
  | { cosa: 'contabilita'; campo: CampoContabilitaDocumenti; valore: string }
  /** Un numero, o null per toglierlo. */
  | { cosa: 'clausola'; campo: CampoClausola; valore: number | null }
  /** Un dato della stima senza computo: un importo («12.500,00»), i giorni, o le lavorazioni a parole. */
  | { cosa: 'stima'; campo: CampoStima; valore: string }
  | { cosa: 'sospensione'; id: string; campo: (typeof CAMPI_SOSPENSIONE_DOCUMENTI)[number]; valore: string }
  | { cosa: 'proroga'; id: string; campo: (typeof CAMPI_PROROGA_DOCUMENTI)[number]; valore: string }
  /** Una sospensione o una proroga nuova, da completare; una da togliere. */
  | { cosa: 'tempi-nuovo'; tipo: 'sospensione' | 'proroga'; data: string }
  | { cosa: 'tempi-togli'; tipo: 'sospensione' | 'proroga'; id: string }
  /** Un campo del lavoro (campi-lavoro.ts: «contabilita.dataConsegna», «dati.oggetto»), col suo controllo. */
  | { cosa: 'campo'; id: string; valore: string }
  /** Gli importi degli atti scritti a mano (importi-atti.ts): un campo, una riga nuova, una da togliere. */
  | { cosa: 'importi'; dove: DoveImporti; campo: string; valore: string; id?: string }
  | { cosa: 'importi-nuovo'; dove: RigaImporti; id?: string }
  | { cosa: 'importi-togli'; dove: RigaImporti; id: string }
  /** Il quadro economico scritto a mano: di progetto, o della perizia `id` («da-progetto»: le sue modifiche si tolgono). */
  | ({ cosa: 'quadro'; id?: string } & Omit<ModificaQuadro, 'azione'> & { azione: AzioneQuadro | 'da-progetto' })
  /** Una somma a disposizione calcolata in un documento (le interferenze): nel quadro di quel computo, o in quello a mano. */
  | { cosa: 'somma-quadro'; descrizione: string; importo: number; revisione?: string }
  | { cosa: 'perizia'; id: string; campo: (typeof CAMPI_PERIZIA_DOCUMENTI)[number]; valore: string }
  | { cosa: 'atto-nuovo'; tipo: TipoAttoLibero; data: string }
  | { cosa: 'atto'; id: string; campo: (typeof CAMPI_ATTO_DOCUMENTI)[number]; valore: string }
  | { cosa: 'atto-togli'; id: string }
  /** Un'emissione riaperta in Documenti, col computo da cui viene. */
  | { cosa: 'riapri-computo'; id: string }
  /** Un'emissione fatta in Documenti: si chiude il computo da cui viene, così resta quello emesso. */
  | { cosa: 'chiudi-computo'; id: string; data: string }
  /** Un atto stampato da una tappa chiusa: entra nel registro degli atti, con la sua impronta. */
  | { cosa: 'consegna'; tipo: string; label: string; data: string; salNumero?: number; impronta?: string }
  /**
   * Il percorso del lavoro privato (pratiche.ts): sposta una tappa (d), la mette al posto di un'altra
   * (al, trascinata nell'albero), la toglie; aggiunge una fase di progetto o una pratica (tipo).
   */
  | { cosa: 'percorso'; azione: 'sposta'; tappa: TappaPercorso; d: -1 | 1 }
  | { cosa: 'percorso'; azione: 'metti'; tappa: TappaPercorso; al: TappaPercorso }
  | { cosa: 'percorso'; azione: 'togli'; tappa: TappaPercorso }
  | { cosa: 'percorso'; azione: 'aggiungi'; tipo: FaseProgettoPrivato | TitoloAbilitativo }
  /** Le parcelle, da Corrispettivi: una nuova o cambiata (per intero), una tolta, una portata in un quadro economico. */
  | { cosa: 'parcella'; parcella: Parcella }
  | { cosa: 'parcella-togli'; id: string }
  | { cosa: 'parcella-qe'; id: string; revisione: string }
  /** Non cambia il lavoro: chiede a Lavoro di aprire una tappa (e, se c'è, una sua stampa). */
  | { cosa: 'apri'; fase: string; tipo?: string }
  /**
   * Non cambia il lavoro: il PDF di una stampa di progetto di una revisione, per
   * un'emissione di Documenti. Lavoro risponde con app:risposta (stesso `id`):
   * { pdf } i byte, o { html } per le stampe in pagina (cronoprogramma).
   * `emissione` è il numero che segue il codice; `titolo` va in copertina.
   */
  | { cosa: 'stampa'; id: string; revisione?: string; avanzamento?: string; tipo: string; emissione?: number; titolo: string; bozza?: boolean; elaborato?: { codice: string; titolo: string } }
  /** Un file di Lavoro (Excel, XPWE) di una revisione o di un avanzamento: per l'esportazione di tutti i documenti. */
  | { cosa: 'file'; id: string; revisione?: string; avanzamento?: string; tipo: string }
  /**
   * Le proposte dell'assistente IA (proposte.ts), consegnate dall'hub: entrano nel
   * lavoro come proposte da rivedere, non come voci. Le accetta chi lavora.
   */
  | { cosa: 'proposte'; pacchetto: PacchettoProposte }
  /** L'assistente ritira un suo pacchetto ancora da rivedere (`da` è chi l'aveva mandato). */
  | { cosa: 'ritira-proposte'; id: string; da: string }

/** «12.500,50», «12500.5», «€ 1.000» → numero; vuoto → null; altro → null (e chi chiama lo dice). */
export function numeroIt(x: string): number | null {
  const t = x.replace(/[€\s]/g, '')
  if (!t) return null
  const norm = /,/.test(t) ? t.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t
  const n = Number(norm)
  return Number.isFinite(n) && n >= 0 ? n : null
}

const dataValida = (d: string): boolean => /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(d)
const testo = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v)).trim()
const ha = <T extends string>(elenco: readonly T[], x: unknown): x is T => typeof x === 'string' && (elenco as readonly string[]).includes(x)

/**
 * Da un oggetto qualunque (arrivato dal bus) a una richiesta valida, o null.
 * Il mittente non è fidato per costruzione: si accetta solo quello che il
 * contratto prevede, campo per campo.
 */
export function leggiRichiesta(x: unknown): RichiestaLavoro | null {
  if (!x || typeof x !== 'object') return null
  const r = x as Record<string, unknown>
  const id = typeof r.id === 'string' && r.id ? r.id : null
  const v = testo(r.valore)
  switch (r.cosa) {
    case 'dati': return CAMPI_DATI_GENERALI.some((c) => c.chiave === r.campo) ? { cosa: 'dati', campo: r.campo as CampoDatiGenerali, valore: v } : null
    case 'contabilita': return ha(CAMPI_CONTABILITA_DOCUMENTI, r.campo) && (r.campo !== 'consegnaMod' || ['', 'urgenza', 'parziale'].includes(v)) ? { cosa: 'contabilita', campo: r.campo, valore: v } : null
    case 'clausola': return ha(CAMPI_CLAUSOLE, r.campo) && (r.valore === null || (typeof r.valore === 'number' && Number.isFinite(r.valore) && r.valore >= 0))
      ? { cosa: 'clausola', campo: r.campo, valore: r.valore as number | null } : null
    case 'stima': return ha(CAMPI_STIMA, r.campo) ? { cosa: 'stima', campo: r.campo, valore: v } : null
    case 'sospensione': return id && ha(CAMPI_SOSPENSIONE_DOCUMENTI, r.campo) ? { cosa: 'sospensione', id, campo: r.campo, valore: v } : null
    case 'proroga': return id && ha(CAMPI_PROROGA_DOCUMENTI, r.campo) ? { cosa: 'proroga', id, campo: r.campo, valore: v } : null
    case 'tempi-nuovo': return (r.tipo === 'sospensione' || r.tipo === 'proroga') && dataValida(testo(r.data)) ? { cosa: 'tempi-nuovo', tipo: r.tipo, data: testo(r.data) } : null
    case 'tempi-togli': return id && (r.tipo === 'sospensione' || r.tipo === 'proroga') ? { cosa: 'tempi-togli', tipo: r.tipo, id } : null
    case 'campo': return id && campoLavoro(id) ? { cosa: 'campo', id, valore: v } : null
    case 'importi': return campoImportiValido(r.dove, r.campo) ? { cosa: 'importi', dove: r.dove, campo: r.campo as string, valore: v, ...(id ? { id } : {}) } : null
    case 'importi-nuovo': return ha(CON_RIGHE, r.dove) && ((r.dove !== 'prezzo' && r.dove !== 'categoria-perizia') || id) ? { cosa: 'importi-nuovo', dove: r.dove, ...(id ? { id } : {}) } : null
    case 'importi-togli': return id && ha(CON_RIGHE, r.dove) ? { cosa: 'importi-togli', dove: r.dove, id } : null
    case 'somma-quadro': {
      const descrizione = testo(r.descrizione), importo = Number(r.importo), revisione = testo(r.revisione)
      return descrizione && Number.isFinite(importo) && importo >= 0 ? { cosa: 'somma-quadro', descrizione, importo, ...(revisione ? { revisione } : {}) } : null
    }
    case 'quadro': {
      if (r.azione === 'da-progetto') return id ? { cosa: 'quadro', id, azione: r.azione } : null
      if (!ha(AZIONI_QUADRO, r.azione) || (r.azione === 'riga' && !ha(CAMPI_RIGA_QE, r.campo))) return null
      const i = Number(r.i)
      if (['riga', 'togli', 'sposta'].includes(r.azione) && !(Number.isInteger(i) && i >= 0)) return null
      // «130.000» è centotrentamila in ogni lingua del computer, come negli altri importi della pagina
      const valore = (r.azione === 'fisso' || r.campo === 'valore') && /^\d{1,3}(\.\d{3})+$/.test(v) ? v.replace(/\./g, '') : v
      return { cosa: 'quadro', azione: r.azione, valore, ...(Number.isInteger(i) && i >= 0 ? { i } : {}), ...(typeof r.campo === 'string' ? { campo: r.campo } : {}), ...(id ? { id } : {}) }
    }
    case 'perizia': return id && ha(CAMPI_PERIZIA_DOCUMENTI, r.campo) ? { cosa: 'perizia', id, campo: r.campo, valore: v } : null
    case 'atto-nuovo': return ha(TIPI_ATTO_LIBERO, r.tipo) && dataValida(testo(r.data)) ? { cosa: 'atto-nuovo', tipo: r.tipo, data: testo(r.data) } : null
    case 'atto': return id && ha(CAMPI_ATTO_DOCUMENTI, r.campo) ? { cosa: 'atto', id, campo: r.campo, valore: v } : null
    case 'atto-togli': return id ? { cosa: 'atto-togli', id } : null
    case 'parcella': return parcellaValida(r.parcella) ? { cosa: 'parcella', parcella: r.parcella } : null
    case 'parcella-togli': return id ? { cosa: 'parcella-togli', id } : null
    case 'parcella-qe': return id && testo(r.revisione) ? { cosa: 'parcella-qe', id, revisione: testo(r.revisione) } : null
    case 'chiudi-computo': return id && dataValida(testo(r.data)) ? { cosa: 'chiudi-computo', id, data: testo(r.data) } : null
    case 'riapri-computo': return id ? { cosa: 'riapri-computo', id } : null
    case 'consegna': return typeof r.tipo === 'string' && r.tipo && typeof r.label === 'string' && r.label && dataValida(testo(r.data))
      ? { cosa: 'consegna', tipo: r.tipo, label: r.label, data: testo(r.data), ...(typeof r.salNumero === 'number' ? { salNumero: r.salNumero } : {}), ...(typeof r.impronta === 'string' && r.impronta ? { impronta: r.impronta } : {}) }
      : null
    case 'file': {
      const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined)
      const rv = str(r.revisione), av = str(r.avanzamento)
      if (!str(r.id) || !str(r.tipo) || (!rv === !av)) return null
      return { cosa: 'file', id: r.id as string, tipo: r.tipo as string, ...(rv ? { revisione: rv } : { avanzamento: av }) }
    }
    case 'stampa': {
      // una stampa di una revisione (computo, QE…), di un avanzamento (stato finale, conto finale) o di una pagina (cronoprogramma, PSC)
      const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined)
      const em = typeof r.emissione === 'number' && Number.isInteger(r.emissione) && r.emissione >= 0 ? r.emissione : undefined
      if (r.emissione !== undefined && em === undefined) return null
      if (!str(r.id) || !str(r.tipo) || typeof r.titolo !== 'string') return null
      const rv = str(r.revisione), av = str(r.avanzamento)
      // l'elaborato di cui la stampa fa parte: codice e titolo per la carta intestata
      const el = r.elaborato && typeof r.elaborato === 'object' ? r.elaborato as Record<string, unknown> : null
      const elaborato = el && typeof el.titolo === 'string' ? { codice: typeof el.codice === 'string' ? el.codice : '', titolo: el.titolo } : null
      return { cosa: 'stampa', id: r.id as string, tipo: r.tipo as string, titolo: r.titolo, ...(rv ? { revisione: rv } : {}), ...(av ? { avanzamento: av } : {}), ...(em !== undefined ? { emissione: em } : {}), ...(r.bozza === true ? { bozza: true } : {}), ...(elaborato ? { elaborato } : {}) }
    }
    case 'proposte': try { return { cosa: 'proposte', pacchetto: leggiPacchetto(r.pacchetto) } } catch { return null }
    case 'ritira-proposte': return id && testo(r.da) ? { cosa: 'ritira-proposte', id, da: testo(r.da) } : null
    case 'apri': return typeof r.fase === 'string' && r.fase ? { cosa: 'apri', fase: r.fase, ...(typeof r.tipo === 'string' && r.tipo ? { tipo: r.tipo } : {}) } : null
    case 'percorso': {
      const tappa = (t: unknown): t is TappaPercorso => typeof t === 'string' && ((FASI_PROGETTO_PRIVATO as readonly string[]).includes(t) || /^pratica:./.test(t))
      if (r.azione === 'sposta') return tappa(r.tappa) && (r.d === -1 || r.d === 1) ? { cosa: 'percorso', azione: 'sposta', tappa: r.tappa, d: r.d } : null
      if (r.azione === 'metti') return tappa(r.tappa) && tappa(r.al) ? { cosa: 'percorso', azione: 'metti', tappa: r.tappa, al: r.al } : null
      if (r.azione === 'togli') return tappa(r.tappa) ? { cosa: 'percorso', azione: 'togli', tappa: r.tappa } : null
      if (r.azione === 'aggiungi') {
        if ((FASI_PROGETTO_PRIVATO as readonly string[]).includes(r.tipo as string)) return { cosa: 'percorso', azione: 'aggiungi', tipo: r.tipo as FaseProgettoPrivato }
        const t = titoloValido(r.tipo)
        return t && t !== 'libera' && t === r.tipo ? { cosa: 'percorso', azione: 'aggiungi', tipo: t } : null
      }
      return null
    }
    default: return null
  }
}

/**
 * Applica una richiesta al lavoro: il lavoro nuovo, come l'avrebbe lasciato la
 * vecchia pagina di Lavoro. «apri» non cambia niente (la gestisce chi riceve).
 */
export function applicaRichiesta(l: Lavoro, r: RichiestaLavoro): Lavoro {
  switch (r.cosa) {
    case 'dati': return impostaDati(l, { [r.campo]: r.valore })
    case 'contabilita': return impostaContabilita(l, { [r.campo]: r.valore || undefined } as Partial<DatiContabilita>)
    case 'clausola': {
      if (r.campo === 'penalePerMille' && r.valore != null && (r.valore < 0.3 || r.valore > 1)) throw new Error('La penale va dallo 0,3 all\'1 per mille al giorno')
      if (r.campo === 'anticipazionePct' && r.valore != null && r.valore > 30) throw new Error('L\'anticipazione arriva al 30%')
      return impostaContabilita(l, { [r.campo]: r.valore })
    }
    case 'stima': {
      if (r.campo === 'lavorazioni') return impostaContabilita(l, { stima: { ...datiContabilita(l).stima, lavorazioni: r.valore || undefined } })
      const n = numeroIt(r.valore)
      if (r.valore && n == null) throw new Error(`Non è un numero: «${r.valore}»`)
      if (r.campo === 'giorni') {
        if (n != null && (!Number.isInteger(n) || n <= 0)) throw new Error('I giorni utili sono un numero intero')
        return impostaContabilita(l, { giorniUtili: n })
      }
      return impostaContabilita(l, { stima: { ...datiContabilita(l).stima, [r.campo]: n } })
    }
    case 'sospensione': {
      if (!datiContabilita(l).sospensioni.some((s) => s.id === r.id)) throw new Error('Sospensione non trovata')
      if (r.campo === 'dal' || r.campo === 'al') {
        if (r.campo === 'dal' ? !leggiData(r.valore) : r.valore && !leggiData(r.valore)) throw new Error(r.campo === 'dal' ? 'La sospensione ha una data: gg/mm/aaaa' : 'Data non valida: gg/mm/aaaa')
        // due sospensioni aperte insieme non si possono avere: la stessa regola di aggiungiSospensione
        if (r.campo === 'al' && !r.valore && datiContabilita(l).sospensioni.some((s) => s.id !== r.id && !s.al)) throw new Error('C\'è già un\'altra sospensione senza ripresa')
      }
      // la sospensione parziale è una spunta: vale vero o niente
      return modificaSospensione(l, r.id, { [r.campo]: r.campo === 'parziale' ? (r.valore ? true : undefined) : r.valore || undefined })
    }
    case 'proroga': {
      if (!datiContabilita(l).proroghe.some((p) => p.id === r.id)) throw new Error('Proroga non trovata')
      if ((r.campo === 'data' || r.campo === 'dataIstanza') && r.valore && !leggiData(r.valore)) throw new Error('Data non valida: gg/mm/aaaa')
      if (r.campo === 'giorniRichiesti') {
        const g = r.valore.trim() ? Number(r.valore) : undefined
        if (g !== undefined && !(Number.isInteger(g) && g > 0)) throw new Error('I giorni richiesti sono un numero intero')
        return modificaProroga(l, r.id, { giorniRichiesti: g })
      }
      if (r.campo === 'giorni') {
        const g = Number(r.valore || 0)
        if (!Number.isInteger(g) || g < 0) throw new Error('I giorni di proroga sono un numero intero')
        return modificaProroga(l, r.id, { giorni: g })
      }
      return modificaProroga(l, r.id, { [r.campo]: r.valore || undefined })
    }
    case 'tempi-nuovo': return r.tipo === 'sospensione' ? aggiungiSospensione(l, { dal: r.data }) : aggiungiProroga(l, { data: r.data, giorni: 0 })
    case 'tempi-togli': return r.tipo === 'sospensione' ? togliSospensione(l, r.id) : togliProroga(l, r.id)
    case 'campo': return impostaCampo(l, r.id, r.valore)
    case 'importi': return impostaImporto(l, r.dove, r.campo, r.valore, r.id)
    case 'importi-nuovo': return aggiungiRigaImporti(l, r.dove, r.id)
    case 'importi-togli': return togliRigaImporti(l, r.dove, r.id)
    case 'somma-quadro': return portaNelQuadro(l, r.descrizione, r.importo, r.revisione)
    case 'quadro': {
      const p = r.id ? importiAtti(l).perizie?.find((x) => x.id === r.id) : undefined
      if (r.id && !p) throw new Error('Perizia non trovata')
      if (r.azione === 'da-progetto') return quadroPeriziaDaProgetto(l, r.id!)
      return impostaQuadroAMano(l, modificaQuadro(p ? quadroPeriziaScritto(l, p) : normalizzaQE(importiAtti(l).qe), { ...r, azione: r.azione, ...(r.azione === 'iva-categorie' ? { categorie: nomiCategorieQuadro(l, r.id) } : {}) }).qe, r.id)
    }
    case 'perizia': {
      if (!l.revisioni.some((x) => x.id === r.id && x.tipo === 'perizia')) throw new Error('Perizia non trovata')
      if (r.campo === 'giorniAggiuntivi') {
        const n = r.valore.trim() ? Number(r.valore) : undefined
        if (n !== undefined && !(Number.isInteger(n) && n > 0)) throw new Error('I giorni in più sono un numero intero')
        return descrivi(l, r.id, { giorniAggiuntivi: n })
      }
      if (r.campo === 'casoArt120') {
        if (r.valore && !eCasoVariante(r.valore)) throw new Error('Caso dell\'art. 120 sconosciuto')
        return descrivi(l, r.id, { casoArt120: r.valore ? r.valore as CasoVariante : undefined })
      }
      return descrivi(l, r.id, { [r.campo]: r.valore || undefined })
    }
    case 'atto-nuovo': return aggiungiAtto(l, r.tipo, r.data).lavoro
    case 'atto': {
      if (r.campo === 'data' && !dataValida(r.valore)) throw new Error('Data non valida: gg/mm/aaaa')
      return modificaAtto(l, r.id, { [r.campo]: r.valore || undefined })
    }
    case 'atto-togli': return togliAtto(l, r.id)
    case 'parcella': return mettiParcella(l, r.parcella)
    case 'parcella-togli': return togliParcella(l, r.id)
    case 'parcella-qe': return portaParcellaNelQE(l, r.id, r.revisione)
    case 'chiudi-computo': {
      if (!l.revisioni.some((x) => x.id === r.id && x.tipo === 'computo')) throw new Error('Computo non trovato')
      return chiudi(l, r.id, r.data)
    }
    case 'riapri-computo': {
      if (!l.revisioni.some((x) => x.id === r.id && x.tipo === 'computo')) throw new Error('Computo non trovato')
      return riapri(l, r.id)
    }
    case 'consegna': return registraConsegna(l, { tipo: r.tipo, label: r.label, data: r.data, ...(r.salNumero != null ? { salNumero: r.salNumero } : {}), ...(r.impronta ? { impronta: r.impronta } : {}) })
    case 'percorso': {
      if (!datiContabilita(l).privato) throw new Error('Il percorso con le pratiche è del lavoro privato')
      if (r.azione === 'sposta') return spostaTappa(l, r.tappa, r.d)
      if (r.azione === 'metti') return mettiTappa(l, r.tappa, r.al)
      if (r.azione === 'togli') return togliTappa(l, r.tappa)
      return r.tipo === 'pfte' || r.tipo === 'esecutivo' ? aggiungiFaseProgetto(l, r.tipo) : aggiungiPratica(l, r.tipo).lavoro
    }
    case 'proposte': return aggiungiPacchetto(l, r.pacchetto)
    // solo chi l'aveva mandato; quello già accettato resta
    case 'ritira-proposte': return (l.proposte ?? []).some((p) => p.id === r.id && p.da === r.da) ? segnaEsiti(l, togliProposta(l, r.id), 'ritirata') : l
    case 'apri': case 'stampa': case 'file': return l
  }
}
