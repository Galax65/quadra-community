/**
 * LE PROPOSTE DELL'ASSISTENTE IA — voci suggerite, che entrano nel computo solo
 * quando chi lavora le accetta (issue #2 della community, fase 2).
 *
 * L'assistente (collegato col server MCP, scripts/mcp) non scrive nel lavoro: manda
 * un PACCHETTO di proposte, che Quadra tiene nel lavoro finché non le si rivede.
 * Ogni proposta dice un codice (di un prezzario o dell'elenco prezzi del lavoro),
 * una quantità o le misure, una categoria e il perché. Al momento di accettarla
 * descrizione, unità e prezzo si prendono dal prezzario o dall'elenco, MAI da quel
 * che ha scritto l'assistente: una lavorazione che non si trova diventa un nuovo
 * prezzo senza prezzo, da completare. Quadra funziona uguale senza: un lavoro senza
 * proposte non ha nemmeno il campo.
 *
 * Fase 3: un pacchetto è INTEGRATO. Per una lavorazione che nei prezzari non c'è
 * l'assistente propone l'ANALISI (righe dal prezzario, più i prezzi letti da una
 * scheda tecnica, segnati da verificare), la VOCE che la usa, le MISURE prese dalle
 * tavole del lavoro e i TESTI per capitolato, PSC, fascicolo e piano di manutenzione.
 * Si rivedono insieme e si accettano o si scartano insieme.
 *
 * PURO: niente DOM, niente bus. Un pacchetto non valido lancia, col perché.
 */
import { CASI_VARIANTE, type CasoVariante, eCasoVariante } from './casi-variante'
import type { MisurazioneRiga } from '../compositore/misurazioni'
import { calcolaRigaMisurazione } from '../compositore/misurazioni'
import { valutaFormula } from '../xpwe/xpwe'
import { richiamoCircolare } from './richiami'
import { calcolaAnalisi, testoPreventivo, type AnalisiPrezzi, type AnalisiRiga, type PreventivoMateriale } from '../compositore/analisi-prezzi'
import { type RifBim, metodo, righeDaModello } from '../bim/modello'
import { nomeBreve, righeDaMisure, valoreMisura, type MisuraPdf, type Tavola } from '../tavole/tavole'
import { aggiungiRigaAnalisi, analisiDi, applicaAnalisi, modificaAnalisi, nuovaAnalisi, tipoDaVoce } from './analisi'
import { type Articolo, type Lavoro, type Prezzario, type Revisione, quantitaVoce, aggiungiVoce, impostaQE, modificaVoce, registraPrezzario, revisione, voceDaArticolo } from './modello'
import { accodaRighe, normalizzaQE, type RigaQE } from '../quadro-economico'
import { segnaEsiti } from './esito-proposte'
import { campoLavoro, impostaCampo, valoreValido } from './campi-lavoro'
import { type DocumentoSpecifica, aggiungiSpecifica, eDocumentoSpecifica } from './specifiche'

/** Una riga di misura proposta: i fattori presenti si moltiplicano (assenti = 1). */
export interface MisuraProposta {
  descrizione?: string; n?: number; l1?: number; l2?: number; h?: number
  /** I fattori arrivati come formula («7.6+11+9.5»): il numero qui sopra è il loro valore. */
  formule?: MisurazioneRiga['formule']
  /** «Vedi voce»: l'id di un'altra voce della revisione; la sua quantità è la lunghezza della riga. */
  vediVoce?: string
}

/** Una riga di misura che c'è, corretta: il suo numero (da 1) e solo quel che cambia. `null` vuota il campo. */
export interface RigaCorretta {
  riga: number
  descrizione?: string
  n?: number | null; l1?: number | null; l2?: number | null; h?: number | null
  formule?: MisurazioneRiga['formule']
  vediVoce?: string | null
}

/**
 * Una misura già disegnata su una TAVOLA del lavoro (Misure da PDF e DXF): la riga
 * resta legata alla misura, e si rilegge se la misura o la scala cambiano. È il modo
 * VERIFICABILE di misurare: la si vede sulla tavola. `k` è il correttivo in H/PESO
 * (l'altezza di un muro misurato in pianta, lo spessore di un massetto).
 */
export interface MisuraTavola { tavola: string; misura: string; k?: number; nota?: string }

/**
 * Le quantità di elementi (o strati) del MODELLO BIM del lavoro: una riga per riferimento, legata al
 * modello come quelle della pagina «Modello BIM» («Aggiorna dal modello» la rilegge). La proposta dice
 * quali elementi e con che metodo; i valori li legge Quadra, mai l'assistente.
 */
export interface MisuraModello { metodo: string; rifs: RifBim[]; k?: number; nota?: string }

export interface PropostaVoce {
  id: string
  /** Il codice: di un prezzario o dell'elenco prezzi del lavoro. Vuoto = una lavorazione da prezzare (NP). */
  codice?: string
  /** Il prezzario da cui viene il codice (id di Quadra: «pkg:veneto-2026»), se l'assistente lo sa. */
  prezzario?: string
  /** L'analisi prezzi proposta nello stesso pacchetto che fa il prezzo di questa voce (il suo id). */
  analisi?: string
  /** Solo per una lavorazione senza codice: come la descrive l'assistente. */
  descrizione?: string
  /** Solo per una lavorazione senza codice. */
  um?: string
  /** La quantità, se non ci sono misure. */
  quantita?: number
  misure?: MisuraProposta[]
  /** Le misure dalle tavole del lavoro: vengono prima di quelle scritte. */
  tavole?: MisuraTavola[]
  /** Le misure dal modello BIM del lavoro. */
  modello?: MisuraModello
  /** Il percorso di categoria («Super · Categoria · Sub»). */
  categoria?: string
  /** Il codice WBS. */
  wbs?: string
  /** Oneri della sicurezza (non soggetti a ribasso); assente, vale quello che dice l'articolo. */
  sicurezza?: boolean
  /** Perché la propone: si legge accanto alla proposta, prima di accettarla. */
  nota?: string
  /**
   * La voce di prezzario trovata da Quadra per il codice, all'arrivo (null = cercata,
   * non trovata). La mette Lavoro, mai l'assistente: leggiPacchetto non la legge.
   */
  trovata?: RigaPerProposta | null
  /** Che cosa ha corretto l'utente prima di decidere: lo si dice nell'esito (esito-proposte.ts). */
  corretta?: ('codice' | 'quantità')[]
}
const conCorrezione = (v: PropostaVoce, k: 'codice' | 'quantità'): { corretta: ('codice' | 'quantità')[] } => ({ corretta: [...new Set([...(v.corretta ?? []), k])] })

/**
 * Una riga di un'analisi proposta. Con un codice (prezzario o elenco del lavoro) il
 * prezzo lo prende Quadra; senza, è il prezzo che l'assistente ha letto da una fonte
 * (la scheda tecnica, un listino del fornitore): si dice quale, e resta DA VERIFICARE.
 */
export interface PropostaRigaAnalisi {
  tipo?: AnalisiRiga['tipo']
  codice?: string
  prezzario?: string
  descrizione?: string
  um?: string
  quantita: number
  prezzo?: number
  /** L'incidenza della manodopera nel prezzo della riga, % (con un codice la dà il prezzario). */
  incMdo?: number
  /** Da dove viene il prezzo di una riga senza codice («scheda tecnica X, listino 2026»). */
  fonte?: string
  /**
   * I preventivi del materiale, letti dall'assistente dai documenti che l'utente gli ha dato:
   * senza `prezzo`, la riga prende quello del preventivo più basso.
   */
  preventivi?: PreventivoMateriale[]
  /** Messa da Lavoro all'arrivo, come per le voci. */
  trovata?: RigaPerProposta | null
}

/** Un'analisi prezzi proposta: per una lavorazione che nei prezzari non c'è. */
export interface PropostaAnalisi {
  id: string
  codice?: string
  descrizione: string
  estesa?: string
  um: string
  /** La quantità a cui si riferisce l'analisi (es. 10 m²): default 1. */
  quantitaRiferimento?: number
  speseGeneraliPct?: number
  utileImpresaPct?: number
  righe: PropostaRigaAnalisi[]
  nota?: string
  /** L'analisi già creata nel lavoro da una voce accettata prima (la mette Lavoro): le altre voci la riusano. */
  creata?: string
}

/** Un testo per un documento del progetto (specifiche.ts): entra con la voce a cui è legato. */
export interface PropostaTesto {
  id: string
  documento: DocumentoSpecifica
  titolo: string
  testo: string
  /** L'id della sezione del documento dopo cui va. */
  dopo?: string
  /** La voce proposta nello stesso pacchetto a cui si riferisce (il suo id). */
  voce?: string
  nota?: string
}

/** La proposta che rimedia a un controllo dice quale: la regola del registro, e l'avviso (la sua chiave). */
export interface DaControllo { regola?: string; avviso?: string }

/** Un valore per un campo del lavoro (campi-lavoro.ts): «dati.cup», «contabilita.dataConsegna». */
export interface PropostaCampo extends DaControllo {
  id: string
  campo: string
  valore: string | number | boolean
  /** Da dove viene il valore («dal contratto rep. 12/2026», «dalla determina di aggiudicazione»). */
  nota?: string
}

/** Una somma a disposizione per il quadro economico della revisione (quadro-economico.ts). */
export interface PropostaRigaQE {
  id: string
  /** Un codice provvisorio («P1»), solo per rimandarci da un'altra riga proposta («base»). */
  codice?: string
  descrizione: string
  tipo: RigaQE['tipo']
  valore: number
  /** Per una percentuale: su che cosa («A», «A1», «B2+P1», «cat:Opere edili»). */
  base?: string
  nota?: string
}

export interface PacchettoProposte {
  id: string
  /** Quando è arrivato (ms). */
  ts: number
  /** Chi lo manda (il nome dell'assistente, se lo dice). */
  da: string
  /** La revisione a cui è destinato (id o sigla); assente = quella aperta in Quadra. */
  revisione?: string
  /** Una riga che dice di che si tratta («Demolizioni del piano terra»). */
  titolo?: string
  /** Da che cosa nasce la proposta: la scheda tecnica, la foto, la pianta che l'utente ha dato all'assistente. */
  fonti?: string
  /** Il pacchetto dello stesso assistente, ancora in attesa, di cui prende il posto: sparisce quando arriva questo. */
  sostituisce?: string
  /** Quante cose proponeva quando è stato mandato: quelle che mancano sono già state accettate o scartate. */
  quante?: number
  voci: PropostaVoce[]
  analisi?: PropostaAnalisi[]
  testi?: PropostaTesto[]
  campi?: PropostaCampo[]
  /** Somme a disposizione per il quadro economico della revisione. */
  qe?: PropostaRigaQE[]
  /**
   * Per DOCUMENTI (solo nell'edizione completa): elaborati da mettere o togliere dall'elenco,
   * il loro stato, le risposte e le sezioni dei documenti composti (PSC, fascicolo, piano di
   * manutenzione, relazione CAM, relazioni), i testi riscritti. L'hub li consegna a Documenti,
   * che li mostra da accettare (tools/documenti/proposte.ts); il resto va a Lavoro.
   */
  documenti?: PropostaDocumento[]
  /** Modifiche alle voci che il computo ha già (quantità, misure, categoria, togliere): proposte-cantiere.ts. */
  modifiche?: PropostaModifica[]
  /** Misure dell'eseguito per un SAL in bozza (a tutto il SAL), dal libretto o dalle tavole: proposte-cantiere.ts. */
  misureSal?: PropostaMisuraSal[]
  /** Atti di cantiere: ordini di servizio, accertamenti, relazioni del RUP, sospensioni, riprese, proroghe. */
  atti?: PropostaAtto[]
  /** I registri di cantiere (fase 7): giorni del giornale dei lavori, liste in economia, riserve. */
  giornale?: PropostaGiorno[]
  economie?: PropostaLista[]
  riserve?: PropostaRiserva[]
  /** Correzioni ad articoli che l'elenco prezzi ha già (fase 8): proposte-progetto.ts. */
  articoli?: PropostaArticolo[]
  /** Modifiche ad analisi che il lavoro ha già: proposte-progetto.ts. */
  analisiModifiche?: PropostaModificaAnalisi[]
  /** Il cronoprogramma: impostazioni e fasi (durate, squadre, precedenze, fasi nuove). */
  crono?: PropostaCrono[]
  /** I dati degli atti che ci sono già, per i loro documenti (fase 9): proposte-cantiere.ts. */
  completa?: PropostaCompleta[]
  /** Lavoro privato: le pratiche edilizie, nuove o completate (fase 9): proposte-progetto.ts. */
  pratiche?: PropostaPratica[]
}

/**
 * Quello che manca a un atto che c'è già, perché il suo documento esca completo:
 * una sospensione (la causa, parziale e le lavorazioni sospese, lo stato dei lavori, le
 * cautele), una proroga (l'atto che la concede, il motivo), un ordine di servizio, un
 * accertamento o una relazione al RUP (data, oggetto, testo), una perizia (la motivazione
 * della variante, l'atto di approvazione).
 */
export interface PropostaCompleta {
  id: string
  atto: 'sospensione' | 'proroga' | 'atto' | 'perizia'
  /** Sospensione: la data del verbale («dal»); proroga: la sua data. */
  data?: string
  /** Atto: il tipo (ordine, accertamento, relazioneRup) e il numero. */
  tipoAtto?: 'ordine' | 'accertamento' | 'relazioneRup'
  numero?: number
  /** Perizia: la sigla della revisione («rev.02») o il suo id. */
  revisione?: string
  motivo?: string
  parziale?: boolean
  lavorazioniSospese?: string
  statoLavori?: string
  cautele?: string
  concessaCon?: string
  dataIstanza?: string
  giorniRichiesti?: number
  nuovaData?: string
  oggetto?: string
  testo?: string
  motivazione?: string
  attoApprovazione?: string
  casoArt120?: CasoVariante
  nota?: string
}

/** Una pratica edilizia del privato: nuova (col tipo), o una che c'è (l'id) con i dati che le mancano. */
export interface PropostaPratica {
  id: string
  pratica?: string
  tipo?: string
  nome?: string
  data?: string
  estremi?: string
  /** La revisione di computo da cui la pratica prende gli importi (sigla o id). */
  computo?: string
  nota?: string
}

/** Un articolo dell'elenco prezzi che c'è già, corretto. «analisi» è il codice di un'analisi del lavoro. */
export interface PropostaArticolo extends DaControllo {
  id: string
  /** Il codice dell'articolo nella revisione (o il suo id). */
  articolo: string
  descrizione?: string
  estesa?: string
  um?: string
  prezzo?: number
  sicurezza?: boolean
  soggettoRibasso?: boolean
  analisi?: string
  incMdo?: number
  /** Riportare il prezzo o la descrizione breve a quelli del prezzario da cui l'articolo viene: il valore lo legge Quadra lì. */
  riporta?: 'prezzo' | 'descrizione'
  prezzario?: string
  /** Messa da chi legge i prezzari (Lavoro all'arrivo, il server per i conti), mai letta dal pacchetto. */
  trovata?: RigaPerProposta | null
  /** Togliere l'articolo dall'elenco: solo se nessuna voce lo usa. */
  togli?: boolean
  nota?: string
}

/**
 * Il cronoprogramma. «impostazioni»: inizio dei lavori, sabato, ore al giorno, squadra tipo,
 * giorni sfavorevoli, chiusure. «fase»: una che c'è (l'id da leggi_crono) cambiata, o una
 * nuova (senza «fase», col titolo: allestimento, pulizie, collaudi). «dopo» dice la fase che
 * precede: il suo id, il suo titolo, o l'id di una fase nuova dello stesso pacchetto; '' = dall'inizio.
 */
export interface PropostaCrono {
  id: string
  tipo: 'impostazioni' | 'fase'
  inizio?: string
  sabato?: boolean
  oreGiorno?: number
  squadraTipo?: number
  giorniSfavorevoli?: number
  chiusure?: { data: string; descrizione?: string }[]
  fase?: string
  titolo?: string
  impresa?: string
  squadra?: number
  incidenza?: number
  durata?: number
  dopo?: string
  sfasamento?: number
  nota?: string
}

/** Un giorno del giornale dei lavori: nuovo, o (se il giorno c'è già) i campi proposti lo completano. */
export interface PropostaGiorno { id: string; data: string; meteo?: string; manodopera?: string; mezzi?: string; lavorazioni?: string; note?: string; nota?: string }

/** Una lista settimanale in economia, da un rapportino o dalle bolle. */
export interface PropostaLista {
  id: string
  data: string
  salNumero?: number
  ordineRef?: string
  operai: { qualifica?: string; nominativo?: string; ore?: number; tariffaOraria?: number; lavorazione?: string }[]
  mezzi: { descrizione: string; ore?: number; tariffaOraria?: number }[]
  provviste: { descrizione: string; um?: string; quantita?: number; prezzoUnitario?: number }[]
  note?: string
  nota?: string
}

/**
 * Una riserva: senza «numero», l'iscrizione di una riserva nuova dell'esecutore (dal registro
 * firmato con riserva); con «numero», quello che si aggiunge a una che c'è (l'esplicitazione
 * dell'esecutore, le controdeduzioni del direttore dei lavori).
 */
export interface PropostaRiserva {
  id: string
  numero?: number
  oggetto?: string
  data?: string
  salNumero?: number
  importo?: number
  attoIscrizione?: string
  dataEsplicitazione?: string
  esplicitazione?: string
  controdeduzioni?: string
  nota?: string
}

/** Una voce che c'è già, cambiata: la quantità, le misure (scritte o dalle tavole), la categoria; o tolta. */
export interface PropostaModifica extends DaControllo {
  id: string
  /** L'id della voce nella revisione (voci_computo lo dà). */
  voce: string
  quantita?: number
  misure?: MisuraProposta[]
  tavole?: MisuraTavola[]
  /** Singole righe da correggere: le altre restano com'erano, formule comprese. */
  righe?: RigaCorretta[]
  categoria?: string
  /** L'articolo nuovo della voce: un codice dell'elenco prezzi o di un prezzario. Posto, misure e categoria restano. */
  codice?: string
  prezzario?: string
  /** Oppure un'analisi che il lavoro ha già (il codice o l'id): si applica alla revisione e la voce la usa. */
  analisi?: string
  togli?: boolean
  nota?: string
  /** Le misure com'erano quando è stata proposta (misure-lette.ts, improntaMisure). */
  impronta?: string
  /** Messa da Lavoro all'arrivo, come per le voci nuove. */
  trovata?: RigaPerProposta | null
}

/** Una riga di un'analisi modificata: nuova, o («riga», da 1) quella che c'è, com'è o con quel che cambia. */
export interface PropostaRigaModificata extends Omit<PropostaRigaAnalisi, 'quantita'> { quantita?: number; riga?: number }

/** Un'analisi che il lavoro ha già, cambiata. «righe» è l'elenco completo nuovo (assente = restano quelle). */
export interface PropostaModificaAnalisi {
  id: string
  /** Il codice dell'analisi (o il suo id). */
  analisi: string
  descrizione?: string
  estesa?: string
  um?: string
  quantitaRiferimento?: number
  oneriAccessoriPct?: number
  speseGeneraliPct?: number
  utileImpresaPct?: number
  righe?: PropostaRigaModificata[]
  nota?: string
  /** Le righe com'erano quando è stata proposta: se nel frattempo sono cambiate, «riga 2» non è più quella. */
  impronta?: string
}

/** L'eseguito di una voce in un SAL in bozza, A TUTTO IL SAL (non solo l'ultimo periodo). */
export interface PropostaMisuraSal {
  id: string
  /** L'id dell'avanzamento in bozza (parte_lavoro «avanzamenti» lo dà). */
  avanzamento: string
  voce: string
  quantita?: number
  misure?: MisuraProposta[]
  tavole?: MisuraTavola[]
  /** Per un lavoro a corpo: la quota eseguita, in %. */
  quotaPct?: number
  nota?: string
}

export type TipoAttoProposto = 'ordine' | 'accertamento' | 'relazioneRup' | 'sospensione' | 'ripresa' | 'proroga'
export const TIPI_ATTO_PROPOSTO: Record<TipoAttoProposto, string> = {
  ordine: 'Ordine di servizio', accertamento: 'Verbale di accertamento', relazioneRup: 'Relazione del RUP',
  sospensione: 'Sospensione dei lavori', ripresa: 'Ripresa dei lavori', proroga: 'Proroga',
}
export interface PropostaAtto {
  id: string
  tipo: TipoAttoProposto
  data: string
  oggetto?: string
  testo?: string
  /** Sospensione e proroga: il perché. */
  motivo?: string
  /** Proroga: i giorni concessi; e l'atto che la concede. */
  giorni?: number
  atto?: string
  /** Proroga: l'istanza dell'impresa. */
  dataIstanza?: string
  giorniRichiesti?: number
  /** Sospensione: parziale, le lavorazioni sospese, lo stato dei lavori e le cautele (per il verbale). */
  parziale?: boolean
  lavorazioniSospese?: string
  statoLavori?: string
  cautele?: string
  nota?: string
}

/**
 * Una proposta per un elaborato di Documenti. `elaborato` è l'id della riga dell'elenco
 * («esecutivo.psc», «pratica:<id>.relazione»), come la legge l'assistente.
 *  - incluso: valore sì/no, l'elaborato nell'elenco o fuori;
 *  - stato: 'da-fare' | 'pronto' | 'consegnato';
 *  - risposta: a una domanda del documento composto (`domanda`): l'id della scelta, le scelte, o il testo;
 *  - sezione: una sezione accesa o spenta (`sezione`, valore sì/no);
 *  - testo: il testo riscritto di una sezione (`sezione`), testo semplice;
 *  - sostituisci: un testo cercato (`cerca`, com'è scritto) e quello al suo posto (`valore`), in una
 *    sezione o nell'elaborato intero: il resto non si tocca. Con «sezioni» diventa una proposta per sezione;
 *  - documento: il testo di un elaborato che Documenti scrive da sé (relazione generale, lettera
 *    di trasmissione, asseverazioni…), al posto di quello automatico: come «Modifica».
 *  - allegato: un file per un elaborato fatto altrove (`valore`: il nome), lasciato dal server in
 *    ia/allegati (`copia`): se accettata, Quadra lo copia in «Allegati» e lo collega. Per un elenco
 *    di tavole o relazioni una riga nuova (`titolo`, `codice`); per il disegno in coda a un documento `disegno`.
 */
export type TipoPropostaDocumento = 'incluso' | 'stato' | 'risposta' | 'sezione' | 'testo' | 'documento' | 'sostituisci' | 'allegato'
export interface PropostaDocumento {
  id: string
  elaborato: string
  tipo: TipoPropostaDocumento
  domanda?: string
  sezione?: string
  cerca?: string
  valore: string | string[] | boolean
  nota?: string
  copia?: string
  byte?: number
  codice?: string
  titolo?: string
  disegno?: string
}
const TIPI_DOCUMENTO: TipoPropostaDocumento[] = ['incluso', 'stato', 'risposta', 'sezione', 'testo', 'documento', 'sostituisci', 'allegato']

/** La forma di una proposta per Documenti (che la domanda o la sezione esistano lo controlla chi la manda, e Documenti). */
export function leggiPropostaDocumento(p: Record<string, unknown>, i: number, pacchetto: string): PropostaDocumento {
  const elaborato = str(p['elaborato'], 200, 'elaborato'), tipo = p['tipo'] as TipoPropostaDocumento
  const dove = `Proposta per i documenti ${i + 1}`
  if (!elaborato) throw new Error(`${dove}: manca l'elaborato (il suo id, da documenti_lavoro)`)
  if (!TIPI_DOCUMENTO.includes(tipo)) throw new Error(`${dove}: tipo «${String(tipo)}» sconosciuto (${TIPI_DOCUMENTO.join(', ')})`)
  const out: PropostaDocumento = { id: str(p['id'], 100, 'id') ?? `${pacchetto}-d${i + 1}`, elaborato, tipo, valore: '' }
  const v = p['valore']
  const siNo = (x: unknown): boolean | undefined => (typeof x === 'boolean' ? x : x === 'sì' || x === 'si' || x === 'true' ? true : x === 'no' || x === 'false' ? false : undefined)
  if (tipo === 'incluso' || tipo === 'sezione') {
    const b = siNo(v); if (b == null) throw new Error(`${dove}: il valore è sì o no (true/false)`)
    out.valore = b
  } else if (tipo === 'stato') {
    if (!['da-fare', 'pronto', 'consegnato'].includes(String(v))) throw new Error(`${dove}: lo stato è da-fare, pronto o consegnato`)
    out.valore = String(v)
  } else if (tipo === 'sostituisci') {
    // com'è scritto, spazi compresi: «1,98 m» non è «1,98 m »
    const cerca = p['cerca'], con = p['con'] ?? v
    if (typeof cerca !== 'string' || !cerca.trim()) throw new Error(`${dove}: manca il testo da cercare («cerca»), com'è scritto nel documento`)
    if (typeof con !== 'string') throw new Error(`${dove}: manca il testo da mettere al suo posto («con»; vuoto per toglierlo)`)
    if (cerca.length > 4000 || con.length > 4000) throw new Error(`${dove}: un passo così lungo si propone riscrivendo la sezione`)
    if (cerca === con) throw new Error(`${dove}: il testo da mettere è uguale a quello cercato`)
    out.cerca = cerca; out.valore = con
  } else if (tipo === 'allegato') {
    const nome = str(v, 200, 'nome del file'), copia = str(p['copia'], 300, 'copia')
    if (!nome || /[\\/]/.test(nome) || !copia || !/^[\w-][\w.-]{0,99}\/[^\\/]{1,200}$/.test(copia) || copia.endsWith('/..')) throw new Error(`${dove}: il file dell'allegato non è valido`)
    out.valore = nome; out.copia = copia
    const b = num(p['byte']); if (b != null) out.byte = b
    for (const k of ['codice', 'titolo', 'disegno'] as const) { const x = str(p[k], 300, k); if (x) out[k] = x }
  } else if (tipo === 'risposta' && Array.isArray(v)) {
    out.valore = v.map((x) => str(x, 200, 'risposta')).filter((x): x is string => !!x)
  } else {
    const t = str(v, LIMITI_DOCUMENTI[tipo === 'testo' || tipo === 'documento' ? tipo : 'risposta'], tipo); if (!t) throw new Error(`${dove}: manca il valore`)
    out.valore = t
  }
  if (tipo === 'risposta') { const d = str(p['domanda'], 200, 'domanda'); if (!d) throw new Error(`${dove}: manca la domanda (il suo id, da documento_composto)`); out.domanda = d }
  if (tipo === 'sezione' || tipo === 'testo') { const x = str(p['sezione'], 200, 'sezione'); if (!x) throw new Error(`${dove}: manca la sezione (il suo id, da documento_composto)`); out.sezione = x }
  if (tipo === 'sostituisci') { const x = str(p['sezione'], 200, 'sezione'); if (x) out.sezione = x }
  const nota = str(p['nota'], 1000, 'nota'); if (nota) out.nota = nota
  return out
}

/** «sostituisci» con un elenco di sezioni: una proposta per sezione, da accettare una per una. */
const perSezione = (p: Record<string, unknown>): Record<string, unknown>[] => {
  const { sezioni, ...resto } = p
  if (p['tipo'] !== 'sostituisci' || !Array.isArray(sezioni) || !sezioni.length) return [p]
  return [...new Set(sezioni.filter((x): x is string => typeof x === 'string' && !!x.trim()))].map((sezione, i) => ({ ...resto, sezione, ...(p['id'] ? { id: `${String(p['id'])}-${i + 1}` } : {}) }))
}

const MAX_VOCI = 500
/** Quanto può essere lungo il testo di una proposta per Documenti (detto anche nelle descrizioni degli strumenti). */
export const LIMITI_DOCUMENTI = { risposta: 20000, testo: 20000, documento: 60000 } as const
/** Quel che accompagna la proposta e non finisce in un documento: troppo lungo si taglia, e si dice. Tutto il resto si rifiuta. */
const SECONDARI = new Set(['nota', 'fonte', 'fonti', 'titolo del pacchetto'])
let tagliInCorso: string[] = []
const tagli = new WeakMap<object, string[]>()
/** Che cosa è stato accorciato leggendo il pacchetto (solo note, fonti, titolo): lo ripete la risposta dello strumento. */
export const tagliDi = (p: PacchettoProposte): string[] => tagli.get(p) ?? []
const migliaia = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, '.')
function str(v: unknown, max: number, campo: string): string | undefined {
  if (typeof v !== 'string' || !v.trim()) return undefined
  const t = v.trim(); if (t.length <= max) return t
  const quanto = `«${campo}» è di ${migliaia(t.length)} caratteri, il massimo è ${migliaia(max)}`
  if (!SECONDARI.has(campo)) throw new Error(`Testo troppo lungo: ${quanto} (comincia con «${t.slice(0, 40)}…»). Accorcialo o dividilo: Quadra non lo taglia`)
  tagliInCorso.push(`${quanto}: il resto è stato tolto`)
  return t.slice(0, max)
}
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v.replace(',', '.'))) ? Number(v.replace(',', '.')) : undefined)
function lista(v: unknown, max: number, campo: string): Record<string, unknown>[] {
  const xx = Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : []
  if (xx.length > max) throw new Error(`Troppe righe in «${campo}»: ${xx.length}, al massimo ${max}. Dividi la proposta in più pacchetti`)
  return xx
}
const TIPI_RIGA: AnalisiRiga['tipo'][] = ['manodopera', 'materiale', 'nolo', 'varie']

const FATTORI = ['n', 'l1', 'l2', 'h'] as const
/**
 * Un fattore di misura arrivato da fuori: un numero, o una formula in testo, col punto o la
 * virgola per i decimali e senza separatore delle migliaia. Una formula che non si calcola lancia.
 */
function leggiFattore(v: unknown, formula?: unknown): { valore: number; formula?: string } | null {
  const t = typeof formula === 'string' && formula.trim() ? formula : v
  if (typeof t !== 'string') return typeof t === 'number' && Number.isFinite(t) ? { valore: t } : null
  if (!t.trim()) return null
  if (t.length > 500) throw new Error(`Formula di misura troppo lunga: «${t.slice(0, 40)}…»`)
  const f = t.trim().replace(/^=/, '').replace(/\s+/g, '').replace(/,/g, '.').replace(/[x×]/gi, '*').replace(/:/g, '/')
  const x = valutaFormula(f, true)
  if (x == null || !Number.isFinite(x)) throw new Error(`La formula «${t.trim()}» non si calcola: numeri (punto o virgola per i decimali, niente separatore delle migliaia), + - * / e parentesi`)
  const valore = Number(x.toFixed(9))
  return /^[+-]?\d+(\.\d+)?$/.test(f) ? { valore } : { valore, formula: f }
}
/** I fattori di una riga, con le loro formule; con `vuoti` un null resta (la riga corretta svuota il campo). */
function leggiFattori(r: Record<string, unknown>, vuoti = false): Pick<RigaCorretta, 'n' | 'l1' | 'l2' | 'h' | 'formule'> {
  const out: Pick<RigaCorretta, 'n' | 'l1' | 'l2' | 'h' | 'formule'> = {}
  const ff = (r['formule'] && typeof r['formule'] === 'object' ? r['formule'] : {}) as Record<string, unknown>
  for (const k of FATTORI) {
    const x = leggiFattore(r[k], ff[k])
    if (x) { out[k] = x.valore; if (x.formula) out.formule = { ...out.formule, [k]: x.formula } } else if (vuoti && (r[k] === null || r[k] === '')) out[k] = null
  }
  return out
}

/** Le righe di misura che ci sono, da correggere una per una. */
function leggiRigheCorrette(v: unknown, dove: string): RigaCorretta[] {
  const out = lista(v, 200, 'righe').map((r): RigaCorretta => {
    const riga = num(r['riga'])
    if (riga == null || riga < 1 || !Number.isInteger(riga)) throw new Error(`${dove}: «riga» è il numero della riga di misura di adesso, da 1 (voci_computo le elenca)`)
    const x: RigaCorretta = { riga, ...leggiFattori(r, true) }
    if (typeof r['descrizione'] === 'string') x.descrizione = str(r['descrizione'], 300, 'descrizione') ?? ''
    const vv = str(r['vediVoce'], 100, 'vediVoce')
    if (vv) x.vediVoce = vv; else if (r['vediVoce'] === null || r['vediVoce'] === '') x.vediVoce = null
    if (vv && x.l1 != null) throw new Error(`${dove}, riga ${riga}: con «vediVoce» la lunghezza (l1) è la quantità della voce richiamata, non si scrive`)
    if (Object.keys(x).length === 1) throw new Error(`${dove}, riga ${riga}: non cambia niente`)
    return x
  })
  const doppia = out.find((x, i) => out.findIndex((y) => y.riga === x.riga) !== i)
  if (doppia) throw new Error(`${dove}: la riga ${doppia.riga} è corretta due volte`)
  return out
}

/** Valida e normalizza le misure di una proposta. */
function leggiMisure(p: Record<string, unknown>): { misure?: MisuraProposta[]; tavole?: MisuraTavola[] } {
  const misure = lista(p['misure'], 200, 'misure').map((r) => {
    const out: MisuraProposta = leggiFattori(r) as MisuraProposta
    const d = str(r['descrizione'], 300, 'descrizione'); if (d) out.descrizione = d
    const vv = str(r['vediVoce'], 100, 'vediVoce')
    if (vv) { if (out.l1 != null) throw new Error('Misure: con «vediVoce» la lunghezza (l1) è la quantità della voce richiamata, non si scrive'); out.vediVoce = vv }
    return out
  }).filter((m) => m.n != null || m.l1 != null || m.l2 != null || m.h != null || !!m.vediVoce)
  const tavole = lista(p['tavole'], 200, 'tavole').map((r): MisuraTavola | null => {
    const tavola = str(r['tavola'], 300, 'tavola'), misura = str(r['misura'], 200, 'misura')
    if (!tavola || !misura) return null
    const out: MisuraTavola = { tavola, misura }
    const k = num(r['k']); if (k != null && k !== 0) out.k = k
    const nota = str(r['nota'], 200, 'nota'); if (nota) out.nota = nota
    return out
  }).filter((m): m is MisuraTavola => !!m)
  return { ...(misure.length ? { misure } : {}), ...(tavole.length ? { tavole } : {}) }
}

const MAX_RIFERIMENTI = 5000
function leggiModello(v: unknown, dove: string): MisuraModello | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Record<string, unknown>, me = str(o['metodo'], 100, 'metodo')
  if (!me || !metodo(me)) throw new Error(`${dove}: metodo di misura del modello sconosciuto: «${me ?? ''}»`)
  const rifs = lista(o['rifs'], MAX_RIFERIMENTI, 'elementi del modello').flatMap((r): RifBim[] => {
    const guid = str(r['guid'], 100, 'guid'), strato = str(r['strato'], 300, 'strato')
    return guid ? [{ guid, ...(strato ? { strato } : {}) }] : []
  })
  if (!rifs.length) throw new Error(`${dove}: nessun elemento del modello`)
  const k = num(o['k']), nota = str(o['nota'], 200, 'nota')
  return { metodo: me, rifs, ...(k != null && k !== 0 && k !== 1 ? { k } : {}), ...(nota ? { nota } : {}) }
}
const daControllo = (p: Record<string, unknown>): DaControllo => {
  const regola = str(p['regola'], 100, 'regola'), avviso = str(p['avviso'], 500, 'avviso')
  return { ...(regola ? { regola } : {}), ...(avviso ? { avviso } : {}) }
}

/** Una riga d'analisi, nuova o (con «riga») una di quelle che ci sono. */
function leggiRigaAnalisi(r: Record<string, unknown>, dove: string): PropostaRigaModificata {
  const riga = num(r['riga']), quantita = num(r['quantita'])
  const codice = str(r['codice'], 100, 'codice'), descr = str(r['descrizione'], 500, 'descrizione')
  if (riga != null && (riga < 1 || !Number.isInteger(riga))) throw new Error(`${dove}: «riga» è il numero della riga di adesso, da 1`)
  if (riga == null && quantita == null) throw new Error(`${dove}: manca la quantità`)
  if (riga == null && !codice && !descr) throw new Error(`${dove}: serve un codice o una descrizione`)
  const out: PropostaRigaModificata = {}
  if (riga != null) out.riga = riga
  if (quantita != null) out.quantita = quantita
  const tipo = r['tipo']; if (TIPI_RIGA.includes(tipo as AnalisiRiga['tipo'])) out.tipo = tipo as AnalisiRiga['tipo']
  if (codice) out.codice = codice
  const prezzario = str(r['prezzario'], 200, 'prezzario'); if (prezzario) out.prezzario = prezzario
  if (descr) out.descrizione = descr
  const u = str(r['um'], 20, 'um'); if (u) out.um = u
  const prezzo = num(r['prezzo']); if (prezzo != null && prezzo >= 0) out.prezzo = prezzo
  const fonte = str(r['fonte'], 300, 'fonte'); if (fonte) out.fonte = fonte
  const inc = num(r['incMdo']); if (inc != null) { if (inc < 0 || inc > 100) throw new Error(`${dove}: l'incidenza della manodopera va da 0 a 100`); out.incMdo = inc }
  const prev = lista(r['preventivi'], 10, 'preventivi').map((x, k): PreventivoMateriale => {
    const ditta = str(x['ditta'], 200, 'ditta'), prezzo = num(x['prezzo'])
    if (!ditta || prezzo == null || prezzo < 0) throw new Error(`${dove}, preventivo ${k + 1}: servono la ditta e il prezzo`)
    const pv: PreventivoMateriale = { ditta, prezzo }
    const numero = str(x['numero'], 50, 'numero'); if (numero) pv.numero = numero
    const data = str(x['data'], 30, 'data'); if (data) pv.data = data
    const file = str(x['file'], 300, 'file'); if (file) pv.file = file
    return pv
  })
  if (prev.length) out.preventivi = prev
  return out
}

/** Le proposte di cantiere: la forma (che la voce, il SAL, la sospensione ci siano lo dice proposte-cantiere.ts). */
function leggiCantiere(o: Record<string, unknown>, id: string): Pick<PacchettoProposte, 'modifiche' | 'misureSal' | 'atti' | 'giornale' | 'economie' | 'riserve' | 'articoli' | 'analisiModifiche' | 'crono' | 'completa' | 'pratiche'> {
  const modifiche = lista(o['modifiche'], 300, 'modifiche').map((p, i): PropostaModifica => {
    const voce = str(p['voce'], 100, 'voce')
    if (!voce) throw new Error(`Modifica ${i + 1}: manca la voce (il suo id, da voci_computo)`)
    const out: PropostaModifica = { id: str(p['id'], 100, 'id') ?? `${id}-m${i + 1}`, voce, ...leggiMisure(p) }
    const q = num(p['quantita']); if (q != null) out.quantita = q
    for (const k of ['categoria', 'codice', 'prezzario', 'analisi'] as const) { const c = str(p[k], 300, k); if (c) out[k] = c }
    if (p['togli'] === true) out.togli = true
    const righe = leggiRigheCorrette(p['righe'], `Modifica ${i + 1}`); if (righe.length) out.righe = righe
    if (out.righe && (out.quantita != null || out.misure || out.tavole)) throw new Error(`Modifica ${i + 1}: o si correggono singole righe («righe»), o si sostituiscono tutte le misure`)
    if (out.codice && out.analisi) throw new Error(`Modifica ${i + 1}: l'articolo nuovo è un codice o un'analisi, non tutti e due`)
    if (out.togli && (out.quantita != null || out.misure || out.righe || out.tavole || out.categoria || out.codice || out.analisi)) throw new Error(`Modifica ${i + 1}: una voce da togliere non si cambia anche`)
    if (!out.togli && out.quantita == null && !out.misure && !out.righe && !out.tavole && !out.categoria && !out.codice && !out.analisi) throw new Error(`Modifica ${i + 1}: non cambia niente (codice, analisi, quantità, misure, righe, tavole, categoria o togli)`)
    const nota = str(p['nota'], 1000, 'nota'); if (nota) out.nota = nota
    const impronta = str(p['impronta'], 40, 'impronta'); if (impronta) out.impronta = impronta
    return Object.assign(out, daControllo(p))
  })
  const misureSal = lista(o['misureSal'], 500, 'misureSal').map((p, i): PropostaMisuraSal => {
    const avanzamento = str(p['avanzamento'], 100, 'avanzamento'), voce = str(p['voce'], 100, 'voce')
    if (!avanzamento || !voce) throw new Error(`Misura del SAL ${i + 1}: servono l'avanzamento e la voce`)
    const out: PropostaMisuraSal = { id: str(p['id'], 100, 'id') ?? `${id}-s${i + 1}`, avanzamento, voce, ...leggiMisure(p) }
    const q = num(p['quantita']); if (q != null) out.quantita = q
    if (out.misure?.some((m) => m.vediVoce)) throw new Error(`Misura del SAL ${i + 1}: nel libretto non si richiama un'altra voce, si scrive la misura`)
    const qp = num(p['quotaPct']); if (qp != null) { if (qp < 0 || qp > 100) throw new Error(`Misura del SAL ${i + 1}: la quota va da 0 a 100%`); out.quotaPct = qp }
    if (out.quantita == null && !out.misure && !out.tavole && out.quotaPct == null) throw new Error(`Misura del SAL ${i + 1}: serve la quantità, le misure o la quota`)
    const nota = str(p['nota'], 1000, 'nota'); if (nota) out.nota = nota
    return out
  })
  const data = (v: unknown, cosa: string): string => {
    const d = str(v, 20, 'data')?.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1')
    if (!d || !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(d)) throw new Error(`${cosa}: serve la data, gg/mm/aaaa`)
    return d
  }
  const istanza = (p: Record<string, unknown>, dove: string): { dataIstanza?: string; giorniRichiesti?: number } => {
    const g = num(p['giorniRichiesti'])
    if (g != null && !(g > 0)) throw new Error(`${dove}: i giorni richiesti sono un numero intero`)
    return { ...(p['dataIstanza'] != null ? { dataIstanza: data(p['dataIstanza'], `${dove}, istanza`) } : {}), ...(g != null ? { giorniRichiesti: Math.round(g) } : {}) }
  }
  const atti = lista(o['atti'], 100, 'atti').map((p, i): PropostaAtto => {
    const tipo = p['tipo'] as TipoAttoProposto, data = str(p['data'], 20, 'data')
    if (!(tipo in TIPI_ATTO_PROPOSTO)) throw new Error(`Atto ${i + 1}: tipo «${String(tipo)}» sconosciuto (${Object.keys(TIPI_ATTO_PROPOSTO).join(', ')})`)
    const d = data?.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1')
    if (!d || !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(d)) throw new Error(`Atto ${i + 1}: serve la data, gg/mm/aaaa`)
    const out: PropostaAtto = { id: str(p['id'], 100, 'id') ?? `${id}-t${i + 1}`, tipo, data: d }
    for (const k of ['oggetto', 'motivo', 'atto', 'lavorazioniSospese', 'statoLavori', 'cautele', 'nota'] as const) { const v = str(p[k], 2000, k); if (v) out[k] = v }
    const t = str(p['testo'], 20000, 'testo'); if (t) out.testo = t
    const g = num(p['giorni']); if (g != null) out.giorni = Math.round(g)
    if (p['parziale'] === true) out.parziale = true
    if (tipo === 'proroga') Object.assign(out, istanza(p, `Atto ${i + 1}`))
    if (tipo === 'proroga' && !(out.giorni && out.giorni > 0)) throw new Error(`Atto ${i + 1}: la proroga vuole i giorni`)
    if ((tipo === 'ordine' || tipo === 'accertamento' || tipo === 'relazioneRup') && !out.oggetto && !out.testo) throw new Error(`Atto ${i + 1}: servono l'oggetto o il testo`)
    return out
  })
  const giornale = lista(o['giornale'], 400, 'giornale').map((p, i): PropostaGiorno => {
    const out: PropostaGiorno = { id: str(p['id'], 100, 'id') ?? `${id}-g${i + 1}`, data: data(p['data'], `Giorno ${i + 1}`) }
    for (const k of ['meteo', 'manodopera', 'mezzi', 'lavorazioni', 'note', 'nota'] as const) { const v = str(p[k], 4000, k); if (v) out[k] = v }
    if (!out.meteo && !out.manodopera && !out.mezzi && !out.lavorazioni && !out.note) throw new Error(`Giorno ${i + 1}: non dice niente (meteo, manodopera, mezzi, lavorazioni, note)`)
    return out
  })
  const pos = (v: unknown): number | undefined => { const n = num(v); return n != null && n >= 0 ? n : undefined }
  const pulito = <T extends object>(x: T): T => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined && v !== '')) as T
  const economie = lista(o['economie'], 100, 'economie').map((p, i): PropostaLista => {
    const out: PropostaLista = {
      id: str(p['id'], 100, 'id') ?? `${id}-e${i + 1}`, data: data(p['data'], `Lista ${i + 1}`),
      operai: lista(p['operai'], 200, 'operai').map((r) => pulito({ qualifica: str(r['qualifica'], 200, 'qualifica'), nominativo: str(r['nominativo'], 200, 'nominativo'), ore: pos(r['ore']), tariffaOraria: pos(r['tariffaOraria']), lavorazione: str(r['lavorazione'], 300, 'lavorazione') })),
      mezzi: lista(p['mezzi'], 200, 'mezzi').map((r) => pulito({ descrizione: str(r['descrizione'], 300, 'descrizione') ?? '', ore: pos(r['ore']), tariffaOraria: pos(r['tariffaOraria']) })).filter((r) => r.descrizione),
      provviste: lista(p['provviste'], 200, 'provviste').map((r) => pulito({ descrizione: str(r['descrizione'], 300, 'descrizione') ?? '', um: str(r['um'], 30, 'um'), quantita: pos(r['quantita']), prezzoUnitario: pos(r['prezzoUnitario']) })).filter((r) => r.descrizione),
    }
    const sal = num(p['salNumero']); if (sal != null && sal > 0) out.salNumero = Math.round(sal)
    for (const k of ['ordineRef', 'note', 'nota'] as const) { const v = str(p[k], 1000, k); if (v) out[k] = v }
    if (!out.operai.length && !out.mezzi.length && !out.provviste.length) throw new Error(`Lista ${i + 1}: vuota (operai, mezzi o provviste)`)
    return out
  })
  const riserve = lista(o['riserve'], 100, 'riserve').map((p, i): PropostaRiserva => {
    const out: PropostaRiserva = { id: str(p['id'], 100, 'id') ?? `${id}-r${i + 1}` }
    const n = num(p['numero']); if (n != null && n > 0) out.numero = Math.round(n)
    for (const k of ['oggetto', 'attoIscrizione', 'esplicitazione', 'controdeduzioni', 'nota'] as const) { const v = str(p[k], 8000, k); if (v) out[k] = v }
    if (p['data'] != null) out.data = data(p['data'], `Riserva ${i + 1}`)
    if (p['dataEsplicitazione'] != null) out.dataEsplicitazione = data(p['dataEsplicitazione'], `Riserva ${i + 1}, esplicitazione`)
    const imp = pos(p['importo']); if (imp != null) out.importo = imp
    const sal = num(p['salNumero']); if (sal != null && sal > 0) out.salNumero = Math.round(sal)
    if (out.numero == null && !out.oggetto) throw new Error(`Riserva ${i + 1}: una riserva nuova vuole l'oggetto (o il numero di quella che c'è)`)
    if (out.numero != null && !out.esplicitazione && !out.controdeduzioni && out.importo == null && !out.dataEsplicitazione) throw new Error(`Riserva ${i + 1}: alla riserva n. ${out.numero} non aggiunge niente (esplicitazione, importo, controdeduzioni)`)
    return out
  })
  const articoli = lista(o['articoli'], 300, 'articoli').map((p, i): PropostaArticolo => {
    const articolo = str(p['articolo'], 100, 'articolo')
    if (!articolo) throw new Error(`Articolo ${i + 1}: serve il codice dell'articolo (o il suo id)`)
    const out: PropostaArticolo = { id: str(p['id'], 100, 'id') ?? `${id}-a${i + 1}`, articolo }
    for (const k of ['descrizione', 'um', 'analisi', 'nota'] as const) { const v = str(p[k], 1000, k); if (v) out[k] = v }
    const e = str(p['estesa'], 8000, 'estesa'); if (e) out.estesa = e
    const pr = pos(p['prezzo']); if (pr != null) out.prezzo = Math.round(pr * 100) / 100
    const im = pos(p['incMdo']); if (im != null) { if (im > 100) throw new Error(`Articolo ${i + 1}: l'incidenza della manodopera va da 0 a 100`); out.incMdo = im }
    for (const k of ['sicurezza', 'soggettoRibasso'] as const) if (typeof p[k] === 'boolean') out[k] = p[k] as boolean
    if (p['riporta'] === 'prezzo' || p['riporta'] === 'descrizione') {
      out.riporta = p['riporta']
      const da = str(p['prezzario'], 200, 'prezzario'); if (da) out.prezzario = da
      if (out.prezzo != null || out.analisi || out.descrizione) throw new Error(`Articolo ${i + 1}: riportato al prezzario, prezzo e descrizione li legge Quadra`)
    }
    if (p['togli'] === true) {
      if (Object.keys(out).length > 2 + (out.nota ? 1 : 0)) throw new Error(`Articolo ${i + 1}: un articolo da togliere non si cambia anche`)
      out.togli = true
    }
    if (out.prezzo != null && out.analisi) throw new Error(`Articolo ${i + 1}: il prezzo o lo dà l'analisi o si scrive, non tutti e due`)
    if (Object.keys(out).length <= 2 + (out.nota ? 1 : 0)) throw new Error(`Articolo ${i + 1}: non cambia niente`)
    return Object.assign(out, daControllo(p))
  })
  const analisiModifiche = lista(o['analisiModifiche'], 100, 'analisiModifiche').map((p, i): PropostaModificaAnalisi => {
    const dove = `Modifica dell'analisi ${i + 1}`
    const analisi = str(p['analisi'], 100, 'analisi')
    if (!analisi) throw new Error(`${dove}: serve il codice dell'analisi (o il suo id)`)
    const out: PropostaModificaAnalisi = { id: str(p['id'], 100, 'id') ?? `${id}-an${i + 1}`, analisi }
    const d = str(p['descrizione'], 500, 'descrizione'); if (d) out.descrizione = d
    const e = str(p['estesa'], 8000, 'estesa'); if (e) out.estesa = e
    const u = str(p['um'], 20, 'um'); if (u) out.um = u
    const q = num(p['quantitaRiferimento']); if (q != null) { if (q <= 0) throw new Error(`${dove}: la quantità di riferimento è maggiore di zero`); out.quantitaRiferimento = q }
    for (const k of ['oneriAccessoriPct', 'speseGeneraliPct', 'utileImpresaPct'] as const) {
      const v = num(p[k]); if (v == null) continue
      if (v < 0 || v >= 100) throw new Error(`${dove}: le percentuali vanno da 0 a meno di 100`)
      out[k] = v
    }
    if (Array.isArray(p['righe'])) {
      const righe = lista(p['righe'], 100, 'righe').map((x, j) => leggiRigaAnalisi(x, `${dove}, riga ${j + 1}`))
      if (!righe.length) throw new Error(`${dove}: un'analisi senza righe non fa un prezzo`)
      out.righe = righe
    }
    if (Object.keys(out).length <= 2) throw new Error(`${dove}: non cambia niente`)
    const nota = str(p['nota'], 1000, 'nota'); if (nota) out.nota = nota
    const im = str(p['impronta'], 100, 'impronta'); if (im) out.impronta = im
    return out
  })
  const crono = lista(o['crono'], 200, 'crono').map((p, i): PropostaCrono => {
    const tipo = p['tipo'] === 'impostazioni' ? 'impostazioni' : p['tipo'] === 'fase' ? 'fase' : null
    if (!tipo) throw new Error(`Cronoprogramma ${i + 1}: il tipo è «impostazioni» o «fase»`)
    const out: PropostaCrono = { id: str(p['id'], 100, 'id') ?? `${id}-c${i + 1}`, tipo }
    const intero = (k: 'oreGiorno' | 'squadraTipo' | 'giorniSfavorevoli' | 'squadra' | 'durata', max: number): void => {
      const n = num(p[k]); if (n == null) return
      if (n < 0 || n > max) throw new Error(`Cronoprogramma ${i + 1}: ${k} fuori misura (0–${max})`)
      out[k] = Math.round(n)
    }
    if (tipo === 'impostazioni') {
      if (p['inizio'] != null) out.inizio = data(p['inizio'], `Cronoprogramma ${i + 1}, inizio`)
      if (typeof p['sabato'] === 'boolean') out.sabato = p['sabato']
      intero('oreGiorno', 12); intero('squadraTipo', 50); intero('giorniSfavorevoli', 200)
      const ch = lista(p['chiusure'], 100, 'chiusure').map((c) => ({ data: data(c['data'], `Cronoprogramma ${i + 1}, chiusura`), ...(str(c['descrizione'], 200, 'descrizione') ? { descrizione: str(c['descrizione'], 200, 'descrizione')! } : {}) }))
      if (ch.length) out.chiusure = ch
      if (Object.keys(out).length <= 2) throw new Error(`Cronoprogramma ${i + 1}: le impostazioni non cambiano niente`)
    } else {
      for (const k of ['fase', 'titolo', 'impresa'] as const) { const v = str(p[k], 300, k); if (v) out[k] = v }
      if (typeof p['dopo'] === 'string') out.dopo = str(p['dopo'], 300, 'dopo') ?? ''
      intero('squadra', 50); intero('durata', 2000)
      const inc = num(p['incidenza']); if (inc != null) { if (inc < 0 || inc > 100) throw new Error(`Cronoprogramma ${i + 1}: l'incidenza va da 0 a 100`); out.incidenza = inc }
      const sf = num(p['sfasamento']); if (sf != null) out.sfasamento = Math.round(sf)
      if (!out.fase && !out.titolo) throw new Error(`Cronoprogramma ${i + 1}: una fase nuova vuole il titolo (o «fase», l'id di una che c'è)`)
      if (!out.fase && !out.durata) throw new Error(`Cronoprogramma ${i + 1}: una fase nuova vuole la durata (giorni lavorativi)`)
    }
    const nota = str(p['nota'], 1000, 'nota'); if (nota) out.nota = nota
    return out
  })
  const completa = lista(o['completa'], 200, 'completa').map((p, i): PropostaCompleta => {
    const atto = p['atto'] as PropostaCompleta['atto']
    if (!['sospensione', 'proroga', 'atto', 'perizia'].includes(atto)) throw new Error(`Completamento ${i + 1}: «atto» è sospensione, proroga, atto o perizia`)
    const out: PropostaCompleta = { id: str(p['id'], 100, 'id') ?? `${id}-k${i + 1}`, atto }
    if (p['data'] != null) out.data = data(p['data'], `Completamento ${i + 1}`)
    if (p['nuovaData'] != null) out.nuovaData = data(p['nuovaData'], `Completamento ${i + 1}, nuova data`)
    const ta = p['tipoAtto']; if (ta === 'ordine' || ta === 'accertamento' || ta === 'relazioneRup') out.tipoAtto = ta
    const n = num(p['numero']); if (n != null && n > 0) out.numero = Math.round(n)
    for (const k of ['revisione', 'motivo', 'lavorazioniSospese', 'statoLavori', 'cautele', 'concessaCon', 'oggetto', 'attoApprovazione', 'nota'] as const) { const v = str(p[k], 2000, k); if (v) out[k] = v }
    for (const k of ['testo', 'motivazione'] as const) { const v = str(p[k], 20000, k); if (v) out[k] = v }
    if (typeof p['parziale'] === 'boolean') out.parziale = p['parziale']
    if (atto === 'proroga') Object.assign(out, istanza(p, `Completamento ${i + 1}`))
    if (atto === 'perizia' && p['casoArt120'] != null) {
      if (!eCasoVariante(p['casoArt120'])) throw new Error(`Completamento ${i + 1}: casoArt120 è uno fra ${CASI_VARIANTE.map((c) => c.id).join(', ')}`)
      out.casoArt120 = p['casoArt120']
    }
    const chi = { sospensione: out.data, proroga: out.data, atto: out.tipoAtto && out.numero, perizia: out.revisione }[atto]
    if (!chi) throw new Error(`Completamento ${i + 1}: quale ${atto}? ${{ sospensione: 'la data del verbale di sospensione («data»)', proroga: 'la data della proroga («data»)', atto: '«tipoAtto» e «numero»', perizia: 'la «revisione»' }[atto]}`)
    const campi = Object.keys(out).filter((k) => !['id', 'atto', 'data', 'tipoAtto', 'numero', 'revisione', 'nota'].includes(k))
    if (!campi.length) throw new Error(`Completamento ${i + 1}: non aggiunge niente`)
    return out
  })
  const pratiche = lista(o['pratiche'], 50, 'pratiche').map((p, i): PropostaPratica => {
    const out: PropostaPratica = { id: str(p['id'], 100, 'id') ?? `${id}-p${i + 1}` }
    for (const k of ['pratica', 'tipo', 'nome', 'estremi', 'computo', 'nota'] as const) { const v = str(p[k], 500, k); if (v) out[k] = v }
    if (p['data'] != null) out.data = data(p['data'], `Pratica ${i + 1}`)
    if (!out.pratica && !out.tipo) throw new Error(`Pratica ${i + 1}: una pratica nuova vuole il tipo (il titolo abilitativo), una che c'è il suo id`)
    if (out.pratica && !out.tipo && !out.nome && !out.data && !out.estremi && !out.computo) throw new Error(`Pratica ${i + 1}: non aggiunge niente`)
    return out
  })
  return {
    ...(modifiche.length ? { modifiche } : {}), ...(misureSal.length ? { misureSal } : {}), ...(atti.length ? { atti } : {}),
    ...(giornale.length ? { giornale } : {}), ...(economie.length ? { economie } : {}), ...(riserve.length ? { riserve } : {}),
    ...(articoli.length ? { articoli } : {}), ...(analisiModifiche.length ? { analisiModifiche } : {}), ...(crono.length ? { crono } : {}),
    ...(completa.length ? { completa } : {}), ...(pratiche.length ? { pratiche } : {}),
  }
}

export function leggiPacchetto(x: unknown): PacchettoProposte {
  if (!x || typeof x !== 'object') throw new Error('Pacchetto di proposte non valido')
  const o = x as Record<string, unknown>
  tagliInCorso = []
  const id = str(o['id'], 100, 'id')
  if (!id) throw new Error('Pacchetto di proposte senza id')
  const vociIn = Array.isArray(o['voci']) ? o['voci'] as unknown[] : []
  if (vociIn.length > MAX_VOCI) throw new Error(`Troppe voci in un pacchetto (al massimo ${MAX_VOCI})`)

  const analisi = lista(o['analisi'], 100, 'analisi').map((p, i): PropostaAnalisi => {
    const descrizione = str(p['descrizione'], 500, 'descrizione'), um = str(p['um'], 20, 'um')
    if (!descrizione || !um) throw new Error(`Analisi ${i + 1}: servono una descrizione e un'unità di misura`)
    const righe = lista(p['righe'], 100, 'righe').map((r, j): PropostaRigaAnalisi => {
      const dove = `Analisi ${i + 1}, riga ${j + 1}`
      const { riga: _riga, quantita, ...resto } = leggiRigaAnalisi({ ...r, riga: undefined }, dove)
      return { quantita: quantita!, ...resto }
    })
    if (!righe.length) throw new Error(`Analisi ${i + 1}: nessuna riga`)
    const out: PropostaAnalisi = { id: str(p['id'], 100, 'id') ?? `${id}-a${i + 1}`, descrizione, um, righe }
    const codice = str(p['codice'], 100, 'codice'); if (codice) out.codice = codice
    const estesa = str(p['estesa'], 4000, 'estesa'); if (estesa) out.estesa = estesa
    const q = num(p['quantitaRiferimento']); if (q != null && q > 0) out.quantitaRiferimento = q
    for (const k of ['speseGeneraliPct', 'utileImpresaPct'] as const) { const v = num(p[k]); if (v != null && v >= 0 && v < 100) out[k] = v }
    const nota = str(p['nota'], 1000, 'nota'); if (nota) out.nota = nota
    return out
  })
  const idAnalisi = new Set(analisi.map((a) => a.id))

  const voci = vociIn.map((v, i): PropostaVoce => {
    if (!v || typeof v !== 'object') throw new Error(`Proposta ${i + 1} non valida`)
    const p = v as Record<string, unknown>
    const codice = str(p['codice'], 100, 'codice'), descrizione = str(p['descrizione'], 2000, 'descrizione'), an = str(p['analisi'], 100, 'analisi')
    if (an && !idAnalisi.has(an)) throw new Error(`Proposta ${i + 1}: l'analisi «${an}» non è nel pacchetto`)
    if (!codice && !descrizione && !an) throw new Error(`Proposta ${i + 1}: serve un codice, un'analisi o, per un nuovo prezzo, una descrizione`)
    const { misure, tavole } = leggiMisure(p)
    const quantita = num(p['quantita'])
    const out: PropostaVoce = { id: str(p['id'], 100, 'id') ?? `${id}-${i + 1}` }
    if (codice) out.codice = codice
    const prezzario = str(p['prezzario'], 200, 'prezzario'); if (prezzario) out.prezzario = prezzario
    if (an) out.analisi = an
    if (descrizione) out.descrizione = descrizione
    const um = str(p['um'], 20, 'um'); if (um) out.um = um
    if (tavole) out.tavole = tavole
    if (misure) out.misure = misure
    const modello = leggiModello(p['modello'], `Proposta ${i + 1}`); if (modello) out.modello = modello
    if (!misure && quantita != null && !tavole && !modello) out.quantita = quantita
    const categoria = str(p['categoria'], 300, 'categoria'); if (categoria) out.categoria = categoria
    const wbs = str(p['wbs'], 100, 'wbs'); if (wbs) out.wbs = wbs
    if (typeof p['sicurezza'] === 'boolean') out.sicurezza = p['sicurezza']
    const nota = str(p['nota'], 1000, 'nota'); if (nota) out.nota = nota
    return out
  })
  const idVoci = new Set(voci.map((v) => v.id))

  const testi = lista(o['testi'], 100, 'testi').map((p, i): PropostaTesto => {
    const documento = p['documento'], titolo = str(p['titolo'], 300, 'titolo'), testo = str(p['testo'], 20000, 'testo'), voce = str(p['voce'], 100, 'voce')
    if (!eDocumentoSpecifica(documento)) throw new Error(`Testo ${i + 1}: documento sconosciuto (capitolato, psc, fascicolo, manutenzione)`)
    if (!titolo || !testo) throw new Error(`Testo ${i + 1}: servono un titolo e un testo`)
    if (voce && !idVoci.has(voce)) throw new Error(`Testo ${i + 1}: la voce «${voce}» non è nel pacchetto`)
    const out: PropostaTesto = { id: str(p['id'], 100, 'id') ?? `${id}-t${i + 1}`, documento, titolo, testo }
    const dopo = str(p['dopo'], 200, 'dopo'); if (dopo) out.dopo = dopo
    if (voce) out.voce = voce
    const nota = str(p['nota'], 1000, 'nota'); if (nota) out.nota = nota
    return out
  })

  const campi = lista(o['campi'], 200, 'campi').map((p, i): PropostaCampo => {
    const campo = str(p['campo'], 100, 'campo') ?? ''
    const c = campoLavoro(campo)
    if (!c) throw new Error(`Campo ${i + 1}: «${campo}» non è un campo del lavoro (campi_lavoro li elenca)`)
    const valore = valoreValido(c, p['valore'])
    if (valore == null) throw new Error(`Campo ${i + 1} (${c.etichetta}): manca il valore`)
    const out: PropostaCampo = { id: str(p['id'], 100, 'id') ?? `${id}-c${i + 1}`, campo, valore, ...daControllo(p) }
    const nota = str(p['nota'], 1000, 'nota'); if (nota) out.nota = nota
    return out
  })
  const doppi = campi.map((c) => c.campo).filter((c, i, a) => a.indexOf(c) !== i)
  if (doppi.length) throw new Error(`Lo stesso campo proposto due volte: ${doppi[0]}`)

  const qe = lista(o['qe'], 50, 'qe').map((p, i): PropostaRigaQE => {
    const descrizione = str(p['descrizione'], 300, 'descrizione'), valore = num(p['valore'])
    const tipo = (p['tipo'] ?? 'importo') as RigaQE['tipo']
    if (!descrizione) throw new Error(`Riga ${i + 1} del quadro economico: serve una descrizione`)
    if (!['importo', 'percentuale', 'differenza'].includes(tipo)) throw new Error(`Riga ${i + 1} del quadro economico: tipo «${String(tipo)}» sconosciuto (importo, percentuale, differenza)`)
    if (tipo !== 'differenza' && (valore == null || valore < 0)) throw new Error(`Riga ${i + 1} del quadro economico: serve un valore`)
    const out: PropostaRigaQE = { id: str(p['id'], 100, 'id') ?? `${id}-q${i + 1}`, descrizione, tipo, valore: valore ?? 0 }
    const codice = str(p['codice'], 20, 'codice'); if (codice) out.codice = codice
    const base = str(p['base'], 200, 'base'); if (base && tipo === 'percentuale') out.base = base
    const nota = str(p['nota'], 1000, 'nota'); if (nota) out.nota = nota
    return out
  })

  const documenti = lista(o['documenti'], 300, 'documenti').flatMap(perSezione).map((p, i) => leggiPropostaDocumento(p, i, id))
  const cantiere = leggiCantiere(o, id)

  if (!voci.length && !analisi.length && !testi.length && !campi.length && !qe.length && !documenti.length && !Object.keys(cantiere).length) throw new Error('Il pacchetto non propone niente')
  const ts = num(o['ts'])
  const out: PacchettoProposte = {
    id, ts: ts ?? Date.now(), da: str(o['da'], 100, 'da') ?? 'Assistente IA', voci,
    ...(analisi.length ? { analisi } : {}), ...(testi.length ? { testi } : {}),
    ...(campi.length ? { campi } : {}), ...(qe.length ? { qe } : {}), ...(documenti.length ? { documenti } : {}), ...cantiere,
    ...(str(o['revisione'], 100, 'revisione') ? { revisione: str(o['revisione'], 100, 'revisione') } : {}),
    ...(str(o['sostituisce'], 100, 'sostituisce') ? { sostituisce: str(o['sostituisce'], 100, 'sostituisce') } : {}), ...((num(o['quante']) ?? 0) > 0 ? { quante: num(o['quante'])! } : {}),
    ...(str(o['titolo'], 300, 'titolo del pacchetto') ? { titolo: str(o['titolo'], 300, 'titolo del pacchetto') } : {}),
    ...(str(o['fonti'], 1000, 'fonti') ? { fonti: str(o['fonti'], 1000, 'fonti') } : {}),
  }
  if (tagliInCorso.length) tagli.set(out, [...new Set(tagliInCorso)])
  return out
}

/** Le analisi usate da qualche voce del pacchetto, e i testi legati a una voce: si accettano e si scartano con lei. */
const analisiLegate = (p: PacchettoProposte): Set<string> => new Set(p.voci.map((v) => v.analisi).filter((x): x is string => !!x))
/** Le analisi e i testi che stanno da soli (non legati a nessuna voce del pacchetto). */
export const analisiSole = (p: PacchettoProposte): PropostaAnalisi[] => { const l = analisiLegate(p); return (p.analisi ?? []).filter((a) => !l.has(a.id)) }
export const testiSoli = (p: PacchettoProposte): PropostaTesto[] => (p.testi ?? []).filter((t) => !t.voce)
export const testiDi = (p: PacchettoProposte, voceId: string): PropostaTesto[] => (p.testi ?? []).filter((t) => t.voce === voceId)
export const analisiDiProposta = (p: PacchettoProposte, v: PropostaVoce): PropostaAnalisi | undefined => (v.analisi ? (p.analisi ?? []).find((a) => a.id === v.analisi) : undefined)

/** Le proposte ancora da rivedere, in tutto: le voci, e analisi e testi che stanno da soli. */
export const contaProposte = (l: Lavoro): number => (l.proposte ?? []).reduce((n, p) => n + contaLavoro(p), 0)
const contaLavoro = (p: PacchettoProposte): number => p.voci.length + analisiSole(p).length + testiSoli(p).length + (p.campi?.length ?? 0) + (p.qe?.length ?? 0) + (p.modifiche?.length ?? 0) + (p.misureSal?.length ?? 0) + (p.atti?.length ?? 0) + (p.giornale?.length ?? 0) + (p.economie?.length ?? 0) + (p.riserve?.length ?? 0) + (p.articoli?.length ?? 0) + (p.analisiModifiche?.length ?? 0) + (p.crono?.length ?? 0) + (p.completa?.length ?? 0) + (p.pratiche?.length ?? 0)
/** Tutte le cose proposte da un pacchetto, quelle per Documenti comprese. */
export const contaPacchetto = (p: PacchettoProposte): number => contaLavoro(p) + (p.documenti?.length ?? 0)

/** Un pacchetto arrivato entra nel lavoro (una volta sola: lo stesso id non si ripete). */
export function aggiungiPacchetto(l: Lavoro, p: PacchettoProposte): Lavoro {
  if ((l.proposte ?? []).some((x) => x.id === p.id)) return l
  return segnaEsiti(l, { ...l, proposte: [...(l.proposte ?? []).filter((x) => !(p.sostituisce && x.id === p.sostituisce && x.da === p.da)), p] }, 'ritirata', { sostituitaDa: p.id })
}

const vuoto = (p: PacchettoProposte): boolean => !p.voci.length && !(p.analisi ?? []).length && !(p.testi ?? []).length && !(p.campi ?? []).length && !(p.qe ?? []).length && !(p.modifiche ?? []).length && !(p.misureSal ?? []).length && !(p.atti ?? []).length && !(p.giornale ?? []).length && !(p.economie ?? []).length && !(p.riserve ?? []).length && !(p.articoli ?? []).length && !(p.analisiModifiche ?? []).length && !(p.crono ?? []).length && !(p.completa ?? []).length && !(p.pratiche ?? []).length

/** Toglie quello che una mano ha preso: una voce (con la sua analisi, se nessun'altra la usa, e i suoi testi), un'analisi, un testo. */
function senza(p: PacchettoProposte, cosa: { voce?: string; analisi?: string; testo?: string; campo?: string; qe?: string; modifica?: string; misuraSal?: string; atto?: string; giorno?: string; lista?: string; riserva?: string; articolo?: string; analisiModifica?: string; crono?: string; completa?: string; pratica?: string }): PacchettoProposte {
  let voci = p.voci, analisi = p.analisi ?? [], testi = p.testi ?? []
  const campi = (p.campi ?? []).filter((c) => c.id !== cosa.campo), qe = (p.qe ?? []).filter((r) => r.id !== cosa.qe)
  const modifiche = (p.modifiche ?? []).filter((x) => x.id !== cosa.modifica), misureSal = (p.misureSal ?? []).filter((x) => x.id !== cosa.misuraSal), atti = (p.atti ?? []).filter((x) => x.id !== cosa.atto)
  const giornale = (p.giornale ?? []).filter((x) => x.id !== cosa.giorno), economie = (p.economie ?? []).filter((x) => x.id !== cosa.lista), riserve = (p.riserve ?? []).filter((x) => x.id !== cosa.riserva)
  const articoli = (p.articoli ?? []).filter((x) => x.id !== cosa.articolo), crono = (p.crono ?? []).filter((x) => x.id !== cosa.crono)
  const analisiModifiche = (p.analisiModifiche ?? []).filter((x) => x.id !== cosa.analisiModifica)
  const completa = (p.completa ?? []).filter((x) => x.id !== cosa.completa), pratiche = (p.pratiche ?? []).filter((x) => x.id !== cosa.pratica)
  if (cosa.voce) {
    const v = voci.find((x) => x.id === cosa.voce)
    voci = voci.filter((x) => x.id !== cosa.voce)
    testi = testi.filter((t) => t.voce !== cosa.voce)
    if (v?.analisi && !voci.some((x) => x.analisi === v.analisi)) analisi = analisi.filter((a) => a.id !== v.analisi)
  }
  if (cosa.analisi) analisi = analisi.filter((a) => a.id !== cosa.analisi)
  if (cosa.testo) testi = testi.filter((t) => t.id !== cosa.testo)
  const { analisi: _a, testi: _t, campi: _c, qe: _q, modifiche: _m, misureSal: _s, atti: _at, giornale: _g, economie: _e, riserve: _r, articoli: _ar, analisiModifiche: _am, crono: _cr, completa: _co, pratiche: _pr, ...resto } = p
  return {
    ...resto, voci, ...(analisi.length ? { analisi } : {}), ...(testi.length ? { testi } : {}), ...(campi.length ? { campi } : {}), ...(qe.length ? { qe } : {}),
    ...(modifiche.length ? { modifiche } : {}), ...(misureSal.length ? { misureSal } : {}), ...(atti.length ? { atti } : {}),
    ...(giornale.length ? { giornale } : {}), ...(economie.length ? { economie } : {}), ...(riserve.length ? { riserve } : {}),
    ...(articoli.length ? { articoli } : {}), ...(analisiModifiche.length ? { analisiModifiche } : {}), ...(crono.length ? { crono } : {}),
    ...(completa.length ? { completa } : {}), ...(pratiche.length ? { pratiche } : {}),
  }
}

function conPacchetti(l: Lavoro, f: (p: PacchettoProposte) => PacchettoProposte | null): Lavoro {
  const proposte = (l.proposte ?? []).map(f).filter((p): p is PacchettoProposte => !!p && !vuoto(p))
  const { proposte: _vecchie, ...resto } = l
  return proposte.length ? { ...resto, proposte } : resto
}

/**
 * Toglie una proposta (scartata o accettata); un pacchetto rimasto vuoto sparisce.
 * Senza voceId, tutto il pacchetto. Una voce porta via i suoi testi e la sua analisi.
 */
export function togliProposta(l: Lavoro, pacchetto: string, voceId?: string): Lavoro {
  return conPacchetti(l, (p) => (p.id !== pacchetto ? p : voceId ? senza(p, { voce: voceId }) : null))
}
export const togliAnalisiProposta = (l: Lavoro, pacchetto: string, id: string): Lavoro => conPacchetti(l, (p) => (p.id !== pacchetto ? p : senza(p, { analisi: id })))
export const togliTestoProposta = (l: Lavoro, pacchetto: string, id: string): Lavoro => conPacchetti(l, (p) => (p.id !== pacchetto ? p : senza(p, { testo: id })))
export const togliCampoProposta = (l: Lavoro, pacchetto: string, id: string): Lavoro => conPacchetti(l, (p) => (p.id !== pacchetto ? p : senza(p, { campo: id })))
export const togliRigaQEProposta = (l: Lavoro, pacchetto: string, id: string): Lavoro => conPacchetti(l, (p) => (p.id !== pacchetto ? p : senza(p, { qe: id })))
/** Toglie una proposta di cantiere (proposte-cantiere.ts). */
export const togliDalPacchetto = (l: Lavoro, pacchetto: string, cosa: { modifica?: string; misuraSal?: string; atto?: string; giorno?: string; lista?: string; riserva?: string; articolo?: string; analisiModifica?: string; crono?: string; completa?: string; pratica?: string }): Lavoro => conPacchetti(l, (p) => (p.id !== pacchetto ? p : senza(p, cosa)))

/** Una riga di prezzario quanto basta per farne un articolo. */
export interface RigaPerProposta {
  codice: string; desc_short: string; declaratoria?: string; um: string
  /** null: la voce c'è, ma il prezzario non ne pubblica il prezzo. */
  prezzo: number | null; ru?: number
  /** Il prezzario in cui Quadra l'ha trovata: accettando la proposta il lavoro lo registra fra i suoi. */
  da?: Prezzario
}

/**
 * Da dove verrà l'articolo di una proposta: l'elenco del lavoro, un prezzario, o un nuovo prezzo
 * da completare (solo una lavorazione SENZA codice). Un codice che non si trova da nessuna parte
 * non diventa un nuovo prezzo: è «mancante», e la proposta non si accetta finché non lo si corregge.
 */
export type FonteProposta =
  | { tipo: 'elenco'; articolo: Articolo }
  | { tipo: 'prezzario'; riga: RigaPerProposta; prezzario?: string }
  | { tipo: 'np' }
  | { tipo: 'mancante'; codice: string }

/**
 * Dove si trova il codice proposto: prima nell'elenco prezzi della revisione (così
 * un articolo già usato si riusa, col suo prezzo), poi nella riga di prezzario che
 * il chiamante ha trovato; se no, il codice manca. Senza codice è un nuovo prezzo.
 */
export function fonteProposta(l: Lavoro, revId: string, v: PropostaVoce, riga: RigaPerProposta | null = v.trovata ?? null): FonteProposta {
  const c = v.codice?.trim().toLowerCase()
  if (c) {
    const a = revisione(l, revId).articoli.find((x) => x.codice.trim().toLowerCase() === c)
    if (a) return { tipo: 'elenco', articolo: a }
    if (riga) return { tipo: 'prezzario', riga, ...(v.prezzario ? { prezzario: v.prezzario } : {}) }
    return { tipo: 'mancante', codice: v.codice!.trim() }
  }
  return { tipo: 'np' }
}

/** L'articolo dell'elenco prezzi da una riga di prezzario trovata per una proposta. */
export function articoloDaPrezzario(rg: RigaPerProposta, prezzario?: string): Omit<Articolo, 'id'> {
  return {
    codice: rg.codice, descrizione: rg.desc_short, um: rg.um, prezzo: rg.prezzo, origine: 'prezzario', ...(rg.prezzo != null ? { prezzoListino: rg.prezzo } : {}),
    ...(rg.declaratoria && rg.declaratoria !== rg.desc_short ? { estesa: rg.declaratoria } : {}),
    ...(rg.ru ? { incMdo: rg.ru } : {}), ...(prezzario ? { prezzario } : {}),
  }
}

/** Il numero del prossimo nuovo prezzo proposto («NP.IA.03»), unico nella revisione. */
function codiceNp(l: Lavoro, revId: string): string {
  const usati = new Set(revisione(l, revId).articoli.map((a) => a.codice))
  let n = 1
  while (usati.has(`NP.IA.${String(n).padStart(2, '0')}`)) n++
  return `NP.IA.${String(n).padStart(2, '0')}`
}

/** Le proposte per una revisione: i pacchetti indirizzati a lei (o a nessuna in particolare). */
export function proposteDi(l: Lavoro, revId: string): PacchettoProposte[] {
  return (l.proposte ?? []).filter((p) => !p.revisione || p.revisione === revId)
}

/** Corregge la quantità di una proposta prima di accettarla: vince sulle misure proposte (scritte e dalle tavole). */
export function correggiProposta(l: Lavoro, pacchetto: string, voceId: string, quantita: number | null): Lavoro {
  return {
    ...l,
    proposte: (l.proposte ?? []).map((p) => (p.id !== pacchetto ? p : {
      ...p, voci: p.voci.map((v) => {
        if (v.id !== voceId) return v
        const { misure: _m, quantita: _q, tavole: _t, modello: _b, ...resto } = v
        return { ...resto, ...conCorrezione(v, 'quantità'), ...(quantita == null ? {} : { quantita }) }
      }),
    })),
  }
}

/**
 * Corregge il codice di una proposta (non trovato, o sbagliato): `trovata` è la riga del prezzario
 * che chi chiama ha cercato (null = non c'è). Senza codice resta una lavorazione da prezzare.
 */
export function correggiCodiceProposta(l: Lavoro, pacchetto: string, voceId: string, codice: string, trovata: RigaPerProposta | null, prezzario?: string): Lavoro {
  const c = codice.trim()
  return {
    ...l,
    proposte: (l.proposte ?? []).map((p) => (p.id !== pacchetto ? p : {
      ...p, voci: p.voci.map((v) => {
        if (v.id !== voceId) return v
        const { codice: _c, prezzario: _p, trovata: _t, ...resto } = v
        Object.assign(resto, conCorrezione(v, 'codice'))
        if (!c) return { ...resto, descrizione: v.descrizione || v.codice || 'Lavorazione da descrivere' }
        return { ...resto, codice: c, trovata, ...(prezzario ? { prezzario } : {}) }
      }),
    })),
  }
}

/* ── Le misure dalle tavole ─────────────────────────────────────────────── */

const uguali = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()

/** La tavola e la misura indicate (per id o per nome; la tavola anche senza estensione). */
export function trovaMisuraTavola(l: Lavoro, m: MisuraTavola): { tavola: Tavola; misura: MisuraPdf } | null {
  const t = (l.tavole ?? []).find((x) => x.id === m.tavola || uguali(x.nome, m.tavola) || uguali(nomeBreve(x), m.tavola))
  const mm = t?.misure.find((x) => x.id === m.misura || uguali(x.nome, m.misura))
  return t && mm ? { tavola: t, misura: mm } : null
}

/** Le misure dalle tavole che non si trovano (o senza scala): la proposta lo dice prima di accettarla. */
export function misureTavolaMancanti(l: Lavoro, v: PropostaVoce): MisuraTavola[] {
  return (v.tavole ?? []).filter((m) => { const t = trovaMisuraTavola(l, m); return !t || valoreMisura(t.tavola, t.misura) == null })
}

/** Gli elementi del modello che una proposta misura e che adesso non si leggono (spariti, o senza quella quantità). */
export function elementiMancanti(l: Lavoro, v: Pick<PropostaVoce, 'modello'>): RifBim[] {
  const m = v.modello; if (!m) return []
  return l.bim ? righeDaModello(l.bim, m.rifs, m.metodo).senzaValore : m.rifs
}

/** La quantità della voce che una proposta richiama: nella revisione data, o nell'ultima che ce l'ha. */
export function quantitaRichiamata(l: Lavoro, voce: string, r?: Revisione | null): number | null {
  for (const x of r ? [r] : [...l.revisioni].reverse()) { const v = x.voci.find((y) => y.id === voce); if (v) return quantitaVoce(v) }
  return null
}

/** I richiami di righe nuove devono trovare la loro voce nella revisione, e non chiudere un cerchio. */
export function controllaRichiami(r: Revisione, righe: { vediVoce?: string | null }[], voce?: string): void {
  for (const m of righe) if (m.vediVoce) {
    if (!r.voci.some((v) => v.id === m.vediVoce)) throw new Error(`La voce «${m.vediVoce}» da richiamare non è nella revisione`)
    if (voce && richiamoCircolare(r, voce, m.vediVoce)) throw new Error('Il richiamo sarebbe circolare: la voce finirebbe per misurare sé stessa')
  }
}

/** Le righe di misura di Quadra dalle misure proposte: prima quelle dalle tavole (legate), poi quelle scritte. */
export function misureDaProposta(v: PropostaVoce, l?: Lavoro, r?: Revisione | null): MisurazioneRiga[] {
  const out: MisurazioneRiga[] = []
  if (l) {
    for (const m of v.tavole ?? []) {
      const t = trovaMisuraTavola(l, m)
      if (t) out.push(...righeDaMisure(t.tavola, [t.misura], { k: m.k, nota: m.nota }).righe)
    }
  }
  if (l?.bim && v.modello) out.push(...righeDaModello(l.bim, v.modello.rifs, v.modello.metodo, { k: v.modello.k, nota: v.modello.nota }).righe)
  for (const m of v.misure ?? []) {
    const r1: MisurazioneRiga = { quantita: 0, ...(m.descrizione ? { descrizione: m.descrizione } : {}), n: m.n ?? null, l1: m.l1 ?? null, l2: m.l2 ?? null, h: m.h ?? null, ...(m.formule ? { formule: { ...m.formule } } : {}) }
    if (m.vediVoce) { r1.vediVoce = m.vediVoce; r1.l1 = l ? quantitaRichiamata(l, m.vediVoce, r) : null }
    out.push({ ...r1, quantita: m.vediVoce && r1.l1 == null ? 0 : calcolaRigaMisurazione(r1) })
  }
  return out
}

/** La quantità di una proposta: dalle misure (dalle tavole e scritte), se ci sono. */
export function quantitaProposta(v: PropostaVoce, l?: Lavoro): number {
  const m = misureDaProposta(v, l)
  return m.length ? Math.round(m.reduce((s, r) => s + r.quantita, 0) * 1000) / 1000 : (v.quantita ?? 0)
}

/* ── Le analisi ─────────────────────────────────────────────────────────── */

/** Da dove viene il prezzo di una riga d'analisi proposta. */
export type FonteRiga = { tipo: 'prezzario'; riga: RigaPerProposta & { prezzo: number }; prezzario?: string } | { tipo: 'elenco'; articolo: Articolo } | { tipo: 'fonte'; testo?: string }

export function fonteRiga(l: Lavoro, revId: string | null, r: PropostaRigaAnalisi): FonteRiga {
  const c = r.codice?.trim().toLowerCase()
  if (c && revId) {
    const a = revisione(l, revId).articoli.find((x) => x.codice.trim().toLowerCase() === c && x.prezzo != null)
    if (a) return { tipo: 'elenco', articolo: a }
  }
  // una voce senza prezzo pubblicato non fa il prezzo: vale quello letto dalla fonte, se c'è
  if (c && r.trovata?.prezzo != null) return { tipo: 'prezzario', riga: { ...r.trovata, prezzo: r.trovata.prezzo }, ...(r.prezzario ? { prezzario: r.prezzario } : {}) }
  return { tipo: 'fonte', ...(r.fonte ? { testo: r.fonte } : {}) }
}

/** L'etichetta di un prezzario per la tracciabilità della riga («pkg:veneto-2026» → regione e anno). */
function etichettaPrezzario(id: string | undefined, da?: Prezzario): { regione: string; anno: string } {
  if (da) return { regione: da.regione || da.nome, anno: da.anno || '' }
  const slug = (id ?? '').replace(/^[a-z]+:/, '')
  const m = /^(.*?)[-_](\d{4})$/.exec(slug)
  return m ? { regione: m[1]!, anno: m[2]! } : { regione: slug || 'prezzario', anno: '' }
}

/**
 * L'ANALISI come la scriverebbe Quadra, dalla proposta: righe con codice al prezzo del
 * prezzario (o dell'elenco del lavoro), le altre al prezzo che l'assistente ha letto
 * dalla sua fonte. Quelle si elencano in `daVerificare` e finiscono nelle note.
 */
export function analisiDaProposta(l: Lavoro, revId: string | null, a: PropostaAnalisi): { righe: AnalisiRiga[]; daVerificare: string[]; prezzo: number } {
  const daVerificare: string[] = []
  const righe = a.righe.map((r, i): AnalisiRiga => {
    const f = fonteRiga(l, revId, r)
    if (f.tipo === 'prezzario') {
      const x = f.riga
      return { tipo: r.tipo ?? tipoDaVoce({ um: x.um, descrizione: x.desc_short }), descrizione: x.desc_short, um: x.um, quantita: r.quantita, prezzoUnitario: x.prezzo, ...(x.ru ? { incMdo: x.ru } : {}), fonte: { codice: x.codice, ...etichettaPrezzario(f.prezzario, x.da) } }
    }
    if (f.tipo === 'elenco') {
      const x = f.articolo
      return { tipo: r.tipo ?? tipoDaVoce(x), descrizione: x.descrizione, um: x.um, quantita: r.quantita, prezzoUnitario: x.prezzo ?? 0, ...(x.incMdo ? { incMdo: x.incMdo } : {}), fonte: { codice: x.codice, regione: 'elenco prezzi del lavoro', anno: '' } }
    }
    const t = r.trovata
    const descr = r.descrizione || t?.desc_short || r.codice || `Riga ${i + 1}`
    const prev = r.preventivi ?? []
    const prezzo = r.prezzo ?? (prev.length ? Math.min(...prev.map((p) => p.prezzo)) : undefined)
    const usato = prezzo != null ? prev.find((p) => Math.abs(p.prezzo - prezzo) < 0.005) : undefined
    const nonTrovato = t && prezzo == null ? `il prezzario non pubblica il prezzo di «${t.codice}»: da completare` : r.codice && prezzo == null ? `il codice «${r.codice}» non si trova nei prezzari: da correggere` : ''
    const perche = nonTrovato ? nonTrovato : usato
      ? `prezzo trascritto dall'assistente dal preventivo ${testoPreventivo(usato)}${prev.length > 1 ? ` (il più basso di ${prev.length})` : ''}: confrontalo col documento`
      : prezzo == null ? 'senza prezzo: da completare' : `prezzo letto dall'assistente${r.fonte ? ` (${r.fonte})` : ', senza fonte'}`
    daVerificare.push(`${descr}: ${prezzo != null ? `€ ${prezzo.toLocaleString('it-IT', { minimumFractionDigits: 2 })}` : 'senza prezzo'} — ${perche}`)
    return {
      tipo: r.tipo ?? tipoDaVoce({ um: r.um, descrizione: r.descrizione }), descrizione: descr, um: r.um || t?.um || '', quantita: r.quantita, prezzoUnitario: prezzo ?? 0,
      ...(r.incMdo ? { incMdo: r.incMdo } : {}), ...(prev.length ? { preventivi: prev } : {}), daVerificare: perche,
    }
  })
  const prova: AnalisiPrezzi = {
    id: 'prova', codice: '', descrizioneBreve: a.descrizione, um: a.um, righe,
    speseGeneraliPct: a.speseGeneraliPct ?? 15, utileImpresaPct: a.utileImpresaPct ?? 10, quantitaRiferimento: a.quantitaRiferimento ?? 1,
  }
  return { righe, daVerificare, prezzo: calcolaAnalisi(prova).prezzoUnitario }
}

/** L'analisi proposta entra fra le analisi del lavoro (non ancora applicata a nessuna revisione). */
export function creaAnalisiProposta(l: Lavoro, revId: string | null, a: PropostaAnalisi, da: string): { lavoro: Lavoro; id: string } {
  const libero = a.codice && !analisiDi(l).some((x) => uguali(x.codice, a.codice!))
  const n = nuovaAnalisi(l, { ...(libero ? { codice: a.codice } : {}), descrizioneBreve: a.descrizione, um: a.um })
  const { righe, daVerificare } = analisiDaProposta(l, revId, a)
  // i prezzi da verificare stanno sulle loro righe (AnalisiRiga.daVerificare), segnati nella pagina
  void daVerificare
  const note = [`Proposta da ${da}.`, a.nota].filter(Boolean).join(' ')
  let x = modificaAnalisi(n.lavoro, n.id, {
    ...(a.estesa ? { descrizioneEstesa: a.estesa } : {}),
    ...(a.speseGeneraliPct != null ? { speseGeneraliPct: a.speseGeneraliPct } : {}),
    ...(a.utileImpresaPct != null ? { utileImpresaPct: a.utileImpresaPct } : {}),
    ...(a.quantitaRiferimento != null ? { quantitaRiferimento: a.quantitaRiferimento } : {}),
    note,
  })
  for (const r of righe) x = aggiungiRigaAnalisi(x, n.id, r)
  return { lavoro: x, id: n.id }
}

/** Il testo proposto entra fra le specifiche del lavoro, legato al codice dell'articolo (se c'è). */
function creaSpecifica(l: Lavoro, t: PropostaTesto, da: string, articolo?: string): Lavoro {
  return aggiungiSpecifica(l, { documento: t.documento, titolo: t.titolo, testo: t.testo, ...(t.dopo ? { dopo: t.dopo } : {}), ...(articolo ? { articolo } : {}), da }).lavoro
}

/* ── Accettare ──────────────────────────────────────────────────────────── */

/**
 * ACCETTA una proposta: la voce entra in fondo alla revisione (aperta), con
 * l'articolo che dice `fonte` e le misure o la quantità proposte; la proposta
 * esce dall'elenco. `quantita` corregge quella proposta (senza misure).
 *
 * Con un'ANALISI: l'analisi entra fra quelle del lavoro e si applica alla revisione
 * (l'articolo con origine «analisi», al prezzo che risulta), poi la voce. I TESTI
 * legati alla voce entrano con lei fra le specifiche del lavoro.
 */
export function accettaProposta(l: Lavoro, revId: string, pacchetto: string, v: PropostaVoce, fonte: FonteProposta, o: { quantita?: number } = {}): { lavoro: Lavoro; voce: string } {
  const r = revisione(l, revId)
  if (r.stato !== 'aperta') throw new Error('La revisione è chiusa: le proposte entrano in una revisione aperta')
  const pk = (l.proposte ?? []).find((p) => p.id === pacchetto)
  const da = pk?.da ?? 'Assistente IA'
  const an = pk ? analisiDiProposta(pk, v) : undefined
  let lavoro: Lavoro, voce: string, codice: string
  if (an) {
    // la stessa analisi per più voci: si crea una volta, e l'articolo si riusa
    let x = l, idAn = an.creata && analisiDi(l).some((y) => y.id === an.creata) ? an.creata : undefined
    if (!idAn) {
      const c = creaAnalisiProposta(l, revId, an, da)
      idAn = c.id
      const creata = idAn
      x = conPacchetti(c.lavoro, (p) => (p.id !== pacchetto ? p : { ...p, analisi: (p.analisi ?? []).map((y) => (y.id === an.id ? { ...y, creata } : y)) }))
    }
    const ap = applicaAnalisi(x, idAn, revId)
    const n = aggiungiVoce(ap.lavoro, revId, { articolo: ap.articolo, ...(v.categoria ? { categoria: v.categoria } : {}) })
    lavoro = n.lavoro; voce = n.id
    codice = revisione(lavoro, revId).articoli.find((y) => y.id === ap.articolo)!.codice
  } else {
    let art: Omit<Articolo, 'id'>, x = l
    if (fonte.tipo === 'mancante') throw new Error(`Il codice «${fonte.codice}» non si trova nell'elenco prezzi né nei prezzari: correggilo prima di accettare`)
    if (fonte.tipo === 'elenco') { const { id: _id, ...resto } = fonte.articolo; art = resto }
    else if (fonte.tipo === 'prezzario') {
      art = articoloDaPrezzario(fonte.riga, fonte.prezzario)
      if (fonte.riga.da) x = registraPrezzario(x, fonte.riga.da)
    } else {
      art = {
        codice: codiceNp(l, revId), descrizione: v.descrizione || 'Lavorazione proposta dall\'assistente',
        um: v.um || 'cad', prezzo: null, origine: 'np',
      }
    }
    const n = voceDaArticolo(x, revId, art, v.categoria ? { categoria: v.categoria } : {})
    lavoro = n.lavoro; voce = n.id; codice = art.codice
  }
  // il modello riletto dopo la proposta: una voce con meno elementi di quelli detti non entra in silenzio
  const persi = o.quantita == null ? elementiMancanti(l, v).length : 0
  if (persi) throw new Error(l.bim ? `Il modello è cambiato dopo la proposta: ${persi === 1 ? 'un elemento non si misura' : `${persi} elementi non si misurano`} più` : 'Il lavoro non ha più il modello BIM da cui misurare')
  const misure = misureDaProposta(v, l, r)
  controllaRichiami(r, v.misure ?? [])
  const q = o.quantita ?? v.quantita
  const patch = {
    ...(misure.length && o.quantita == null ? { misure } : q != null ? { quantita: q } : {}),
    ...(v.wbs ? { wbs: v.wbs } : {}), ...(v.sicurezza != null ? { sicurezza: v.sicurezza } : {}),
  }
  if (Object.keys(patch).length) lavoro = modificaVoce(lavoro, revId, voce, patch)
  if (pk) for (const t of testiDi(pk, v.id)) lavoro = creaSpecifica(lavoro, t, da, codice)
  return { lavoro: togliProposta(lavoro, pacchetto, v.id), voce }
}

/** Accetta un'analisi che sta da sola: entra fra le analisi del lavoro, da applicare dove serve. */
export function accettaAnalisiProposta(l: Lavoro, revId: string | null, pacchetto: string, id: string): { lavoro: Lavoro; analisi: string } {
  const pk = (l.proposte ?? []).find((p) => p.id === pacchetto)
  const a = pk?.analisi?.find((x) => x.id === id)
  if (!pk || !a) throw new Error('Proposta non trovata')
  const c = creaAnalisiProposta(l, revId, a, pk.da)
  return { lavoro: togliAnalisiProposta(c.lavoro, pacchetto, id), analisi: c.id }
}

/** Accetta un testo che sta da solo: entra fra le specifiche del lavoro. */
export function accettaTestoProposta(l: Lavoro, pacchetto: string, id: string): Lavoro {
  const pk = (l.proposte ?? []).find((p) => p.id === pacchetto)
  const t = pk?.testi?.find((x) => x.id === id)
  if (!pk || !t) throw new Error('Proposta non trovata')
  return togliTestoProposta(creaSpecifica(l, t, pk.da), pacchetto, id)
}

/** Accetta un valore per un campo del lavoro: scrive il campo (anche se aveva già un valore). */
export function accettaCampoProposta(l: Lavoro, pacchetto: string, id: string): Lavoro {
  const pk = (l.proposte ?? []).find((p) => p.id === pacchetto)
  const c = pk?.campi?.find((x) => x.id === id)
  if (!pk || !c) throw new Error('Proposta non trovata')
  return togliCampoProposta(impostaCampo(l, c.campo, c.valore), pacchetto, id)
}

/** Le righe proposte come righe del quadro: i codici provvisori restano, accodaRighe li rinumera e ne segue i rimandi. */
const righeQE = (rr: PropostaRigaQE[]): RigaQE[] =>
  rr.map((r, i) => ({ codice: r.codice ?? `P${i + 1}`, descrizione: r.descrizione, tipo: r.tipo, valore: r.valore, ...(r.base ? { base: r.base } : {}) }))

/** Accetta righe del quadro economico (una, o quelle date insieme, così i rimandi fra loro tengono). */
export function accettaRigheQEProposta(l: Lavoro, revId: string, pacchetto: string, ids: string[]): Lavoro {
  const pk = (l.proposte ?? []).find((p) => p.id === pacchetto)
  const rr = (pk?.qe ?? []).filter((x) => ids.includes(x.id))
  if (!pk || !rr.length) throw new Error('Proposta non trovata')
  const r = revisione(l, revId)
  const q = normalizzaQE(r.qe)
  if (rr.some((x) => x.tipo === 'differenza') && q.righeB.some((x) => x.tipo === 'differenza')) throw new Error('Il quadro ha già una riga per differenza: ce ne può essere una sola')
  let x = impostaQE(l, revId, { ...q, righeB: accodaRighe(q.righeB, righeQE(rr)) })
  for (const id of ids) x = togliRigaQEProposta(x, pacchetto, id)
  return x
}

export type { DocumentoSpecifica }
export { eDocumentoSpecifica }

/** Accetta tutto il pacchetto: le voci (con analisi e testi), poi le analisi e i testi che stanno da soli. Le voci col codice non trovato restano da correggere. */
export function accettaPacchetto(l: Lavoro, revId: string, pacchetto: string): { lavoro: Lavoro; voci: number; analisi: number; testi: number; campi: number; qe: number; restano: number } {
  const p = (l.proposte ?? []).find((x) => x.id === pacchetto)
  if (!p) throw new Error('Proposta non trovata')
  const sole = analisiSole(p), soli = testiSoli(p)
  let x = l
  const prese: PropostaVoce[] = []
  for (const v of p.voci) {
    const f = fonteProposta(x, revId, v)
    if (f.tipo === 'mancante' && !analisiDiProposta(p, v)) continue
    x = accettaProposta(x, revId, pacchetto, v, f).lavoro
    prese.push(v)
  }
  for (const a of sole) x = accettaAnalisiProposta(x, revId, pacchetto, a.id).lavoro
  for (const t of soli) x = accettaTestoProposta(x, pacchetto, t.id)
  for (const c of p.campi ?? []) x = accettaCampoProposta(x, pacchetto, c.id)
  if (p.qe?.length) x = accettaRigheQEProposta(x, revId, pacchetto, p.qe.map((r) => r.id))
  return { lavoro: x, restano: p.voci.length - prese.length, voci: prese.length, analisi: sole.length, testi: soli.length + prese.reduce((n, v) => n + testiDi(p, v.id).length, 0), campi: p.campi?.length ?? 0, qe: p.qe?.length ?? 0 }
}
