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
import { CAMPI_DATI_GENERALI, type CampoDatiGenerali } from '../dati-generali'
import { type Lavoro, descrivi, impostaDati, riapri } from './modello'
import { type DatiContabilita, datiContabilita, impostaContabilita, modificaProroga, modificaSospensione } from './contabilita'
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
 * I tempi e i pagamenti restano a Lavoro, che li conta.
 */
export const CAMPI_CONTABILITA_DOCUMENTI = [
  'impresaSede', 'impresaCF', 'impresaPec', 'direttoreCantiere', 'rappresentante', 'rappresentanteQualita', 'rappresentanteNascita',
  'ufficioRup', 'pecCommittente', 'comuniAvviso', 'approvazioneProgetto', 'prorogaPrezzario', 'aggiudicazione',
  'infortuni', 'occupazioniDanni', 'cessioniCredito', 'avvisiCreditori',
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

/** I campi di una sospensione che servono al verbale (art. 8 All. II.14), non al conto dei tempi. */
export const CAMPI_SOSPENSIONE_DOCUMENTI = ['parziale', 'lavorazioniSospese', 'statoLavori', 'cautele'] as const
/** L'atto che concede una proroga: lo citano i verbali che seguono. */
export const CAMPI_PROROGA_DOCUMENTI = ['atto'] as const
/** Motivazione e approvazione di una perizia: si scrivono anche a perizia approvata. */
export const CAMPI_PERIZIA_DOCUMENTI = ['motivazione', 'attoApprovazione'] as const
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
  | { cosa: 'perizia'; id: string; campo: (typeof CAMPI_PERIZIA_DOCUMENTI)[number]; valore: string }
  | { cosa: 'atto-nuovo'; tipo: TipoAttoLibero; data: string }
  | { cosa: 'atto'; id: string; campo: (typeof CAMPI_ATTO_DOCUMENTI)[number]; valore: string }
  | { cosa: 'atto-togli'; id: string }
  /** Un'emissione riaperta in Documenti, col computo da cui viene. */
  | { cosa: 'riapri-computo'; id: string }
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
    case 'contabilita': return ha(CAMPI_CONTABILITA_DOCUMENTI, r.campo) ? { cosa: 'contabilita', campo: r.campo, valore: v } : null
    case 'clausola': return ha(CAMPI_CLAUSOLE, r.campo) && (r.valore === null || (typeof r.valore === 'number' && Number.isFinite(r.valore) && r.valore >= 0))
      ? { cosa: 'clausola', campo: r.campo, valore: r.valore as number | null } : null
    case 'stima': return ha(CAMPI_STIMA, r.campo) ? { cosa: 'stima', campo: r.campo, valore: v } : null
    case 'sospensione': return id && ha(CAMPI_SOSPENSIONE_DOCUMENTI, r.campo) ? { cosa: 'sospensione', id, campo: r.campo, valore: v } : null
    case 'proroga': return id && ha(CAMPI_PROROGA_DOCUMENTI, r.campo) ? { cosa: 'proroga', id, campo: r.campo, valore: v } : null
    case 'perizia': return id && ha(CAMPI_PERIZIA_DOCUMENTI, r.campo) ? { cosa: 'perizia', id, campo: r.campo, valore: v } : null
    case 'atto-nuovo': return ha(TIPI_ATTO_LIBERO, r.tipo) && dataValida(testo(r.data)) ? { cosa: 'atto-nuovo', tipo: r.tipo, data: testo(r.data) } : null
    case 'atto': return id && ha(CAMPI_ATTO_DOCUMENTI, r.campo) ? { cosa: 'atto', id, campo: r.campo, valore: v } : null
    case 'atto-togli': return id ? { cosa: 'atto-togli', id } : null
    case 'parcella': return parcellaValida(r.parcella) ? { cosa: 'parcella', parcella: r.parcella } : null
    case 'parcella-togli': return id ? { cosa: 'parcella-togli', id } : null
    case 'parcella-qe': return id && testo(r.revisione) ? { cosa: 'parcella-qe', id, revisione: testo(r.revisione) } : null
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
      // la sospensione parziale è una spunta: vale vero o niente
      return modificaSospensione(l, r.id, { [r.campo]: r.campo === 'parziale' ? (r.valore ? true : undefined) : r.valore || undefined })
    }
    case 'proroga': {
      if (!datiContabilita(l).proroghe.some((p) => p.id === r.id)) throw new Error('Proroga non trovata')
      return modificaProroga(l, r.id, { [r.campo]: r.valore || undefined })
    }
    case 'perizia': {
      if (!l.revisioni.some((x) => x.id === r.id && x.tipo === 'perizia')) throw new Error('Perizia non trovata')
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
