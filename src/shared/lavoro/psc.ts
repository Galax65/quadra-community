/**
 * IL RIEPILOGO PER IL PSC — le sezioni 12 (entità presunta del cantiere) e 13
 * (costi della sicurezza) del piano di sicurezza e coordinamento, dal lavoro.
 *
 * I COSTI DELLA SICUREZZA non si stimano qui: sono voci del computo, quelle
 * segnate come oneri della sicurezza (non soggette a ribasso). Qui si
 * raggruppano per voce dell'Allegato XV, punto 4.1.1 del D.Lgs. 81/2008 (a–g):
 * la lettera la propone una regola sulle parole della descrizione, e si cambia a
 * mano voce per voce (la scelta resta col lavoro, per codice dell'articolo).
 *
 * GLI UOMINI-GIORNO si stimano in tre modi, come nel foglio usato per il PSC:
 *  A. dagli importi per tipologia di opere, con le incidenze tabellari della
 *     manodopera;
 *  B. dagli importi delle fasi del cronoprogramma × la loro incidenza;
 *  C. dalle durate × gli addetti delle fasi.
 * L'entità adottata è la maggiore fra B e C (fra A e C, se le fasi non hanno
 * manodopera): a favore di sicurezza. Ne vengono la designazione dei
 * coordinatori (art. 90 c. 3) e la notifica preliminare (art. 99).
 *
 * PURO: riceve il lavoro, restituisce numeri e righe.
 */
import { importoQta } from '../importo'
import { costoOrarioCrono, cronoDellaFase, cronoDi, cronoLavoro, revisioneCosti, revisioneCrono, senzaTempi, type EsitoCrono } from './cronoprogramma'
import { diSicurezza, prezzoVoce, quantitaVoce, type Lavoro, type Revisione } from './modello'

/* ── Le voci dell'Allegato XV, punto 4.1.1 ────────────────────────────── */

export type LetteraXV = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g'

export const VOCI_XV: { lettera: LetteraXV; titolo: string }[] = [
  { lettera: 'a', titolo: 'Apprestamenti previsti nel PSC' },
  { lettera: 'b', titolo: 'Misure preventive e protettive e dispositivi di protezione individuale previsti nel PSC per lavorazioni interferenti' },
  { lettera: 'c', titolo: 'Impianti di terra e di protezione contro le scariche atmosferiche, impianti antincendio, impianti di evacuazione fumi' },
  { lettera: 'd', titolo: 'Mezzi e servizi di protezione collettiva' },
  { lettera: 'e', titolo: 'Procedure contenute nel PSC e previste per specifici motivi di sicurezza' },
  { lettera: 'f', titolo: 'Interventi per lo sfasamento spaziale o temporale delle lavorazioni interferenti' },
  { lettera: 'g', titolo: 'Misure di coordinamento per l\'uso comune di apprestamenti, attrezzature, infrastrutture, mezzi e servizi di protezione collettiva' },
]

/**
 * La lettera proposta per una voce, dalle parole della descrizione. Le regole
 * vanno in quest'ordine (la prima che riconosce vince): le procedure e i DPI
 * prima degli oggetti, perché «verifica del ponteggio» è una procedura e non
 * un ponteggio. Le definizioni sono quelle dell'All. XV, punto 1 e All. XV.1.
 */
const REGOLE: [LetteraXV, RegExp][] = [
  // apprestamenti che a leggerli sembrerebbero altro (una «linea di ancoraggio» non è un DPI)
  ['a', /linea di ancoraggio|linea vita|rete di sicurezza|pedana isolante|confinament|decontaminazion|estrattore d'aria|filtro assoluto|prefiltro per estrattore|rivestimento .*scav|box di cantiere uso (spogliatoio|servizi|mensa|ufficio|deposito)/],
  ['f', /sfasament|lavorazioni interferenti/],
  ['e', /redazione|piano operativo|\bp\.?o\.?s\.?\b|programma delle demolizioni|documentazione|dichiarazione|\bverific|rapporto di valutazione|registro|sorveglianza sanitaria|accertament|\bvisita|medico|nulla osta|analisi per|esame a vista|formazione|informazione|riunioni? di coordinamento|sovrapprezzo al ponteggio|sanificazion|disinfezion|preposto|temperatura corporea|idroalcolic|pimus|piano di montaggio|piano di emergenza|procedur/],
  ['b', /\bd\.?p\.?i\b|protezione individuale|guant|scarpe|stival|casco|elmett|occhial|visier|cuffi|auricolar|otoprotett|mascher|\bfacciale|imbracatur|cintur|tuta|giacc|grembiul|ghette|manicott|indument|gilet|anticaduta|sistema di ancoraggio|dissipator|cordino|alta visibilit|cappott|cappell|gambal|tronchetti|salvagente|bretell|pantalon/],
  ['d', /segnal|cartell|medicazion|pronto soccorso|primo soccorso|estintor|lampeggiat|illuminazione|illuminanti|semafor|delineator|new jersey|barriera stradale|avvisator|emergenza/],
  ['c', /impianto di terra|di terra\b|a terra\b|corda nuda|dispersor|scariche atmosferiche|parafulmin|equipotenzial|antincendio|evacuazione fumi|interrat/],
  ['g', /quadro elettric|\bcav[oi]\b|trasformator|torre faro|fossa|acqua potabile|rete di scarico|impianti di cantiere|lavaruote|infiammabil|antideflagrant|uso comune|impianto elettrico|allacciament|collegamento di tubazioni|gruppo elettrogeno/],
  ['a', /cantiere|recinzion|accesso|transenn|delimitazion|passerell|pedonal|barriera|rete di plastica|palett|\bconi\b|fonoassorbent|specchio|sottofondazion|\bbox\b|baracc|spogliatoi|igienic|bagno chimico|\bwc\b|mensa|refettori|ufficio|puntell|mantovan|tettoi|parapett|ponteggi|trabattell|\bscal[ae]\b|sbadacchiat|sbatacchiat|ponte a sbalzo|andatoi|protezion|tavolato|copertura di posti|tappeto|armatura|impalcat/],
]

/**
 * Prima il titolo della voce, che dice che cos'è; la descrizione estesa solo se
 * il titolo non basta: è piena di parole generiche («rispondente alla norma»,
 * «compresa la verifica») che trarrebbero in inganno.
 */
export function classificaXV(titolo: string, estesa = ''): LetteraXV | null {
  for (const testo of [titolo, estesa]) {
    const t = String(testo || '').toLowerCase()
    if (!t) continue
    for (const [l, re] of REGOLE) if (re.test(t)) return l
  }
  return null
}

/* ── I costi della sicurezza, dal computo ─────────────────────────────── */

export interface VoceSicurezza {
  codice: string
  descrizione: string
  um: string
  quantita: number
  prezzo: number
  importo: number
  /** La lettera adottata (scelta a mano, o proposta); null = da classificare. */
  lettera: LetteraXV | null
  proposta: LetteraXV | null
  aMano: boolean
}

export interface CostiSicurezza {
  voci: VoceSicurezza[]
  perLettera: { lettera: LetteraXV | null; titolo: string; importo: number; n: number }[]
  totale: number
  /** Voci in una categoria «sicurezza» ma non segnate come oneri: da controllare. */
  nonSegnate: number
}

const r2 = (n: number): number => Math.round(n * 100) / 100

/** Le voci di sicurezza di una revisione, una riga per articolo (le quantità si sommano). */
export function costiSicurezza(r: Revisione, classi: Record<string, string> = {}): CostiSicurezza {
  const art = new Map(r.articoli.map((a) => [a.id, a]))
  const per = new Map<string, VoceSicurezza>()
  let nonSegnate = 0
  for (const v of r.voci) {
    const a = art.get(v.articolo); if (!a) continue
    if (!diSicurezza(v, a)) { if (/sicurezza/i.test(v.categoria || '')) nonSegnate++; continue }
    const q = quantitaVoce(v), prezzo = prezzoVoce(r, v, a)
    const x = per.get(a.id)
    if (x) { x.quantita += q; x.importo += importoQta(q, prezzo, a.um); continue }
    const proposta = classificaXV(a.descrizione, a.estesa)
    const scelta = classi[a.codice]
    const valida = VOCI_XV.find((y) => y.lettera === scelta)?.lettera
    per.set(a.id, { codice: a.codice, descrizione: a.descrizione, um: a.um, quantita: q, prezzo, importo: importoQta(q, prezzo, a.um), lettera: valida ?? proposta, proposta, aMano: !!valida })
  }
  const voci = [...per.values()].map((x) => ({ ...x, importo: r2(x.importo) }))
  const righe: { lettera: LetteraXV | null; titolo: string }[] = [...VOCI_XV, { lettera: null, titolo: 'Voci non classificate' }]
  const perLettera = righe
    .map((y) => { const di = voci.filter((x) => x.lettera === y.lettera); return { ...y, importo: r2(di.reduce((s, x) => s + x.importo, 0)), n: di.length } })
    .filter((y) => y.lettera !== null || y.n > 0)
  return { voci, perLettera, totale: r2(voci.reduce((s, x) => s + x.importo, 0)), nonSegnate }
}

/* ── Gli uomini-giorno ────────────────────────────────────────────────── */

/**
 * Le incidenze tabellari della manodopera per tipologia di opere (metodo A):
 * quelle del foglio usato per il PSC. Servono quando le fasi non hanno la
 * manodopera dal computo; altrimenti valgono B e C.
 */
export const TIPOLOGIE_OPERE: { id: string; gruppo: string; nome: string; incidenza: number }[] = [
  { id: 'nuova', gruppo: 'Opere edilizie', nome: 'Nuova costruzione', incidenza: 40 },
  { id: 'ristrutturazione', gruppo: 'Opere edilizie', nome: 'Ristrutturazione', incidenza: 30 },
  { id: 'restauro', gruppo: 'Opere edilizie', nome: 'Restauro e manutenzione', incidenza: 55 },
  { id: 'ca', gruppo: 'Opere edilizie', nome: 'Opere in cemento armato', incidenza: 32 },
  { id: 'prefabbricati', gruppo: 'Opere edilizie', nome: 'Montaggio di strutture prefabbricate in c.a.', incidenza: 15 },
  { id: 'argini', gruppo: 'Opere idrauliche', nome: 'Argini e canalizzazioni', incidenza: 20 },
  { id: 'traverse', gruppo: 'Opere idrauliche', nome: 'Traverse, difese e sistemazioni varie', incidenza: 38 },
  { id: 'acquedotti-tub', gruppo: 'Opere igieniche', nome: 'Acquedotti (con tubazioni)', incidenza: 30 },
  { id: 'acquedotti', gruppo: 'Opere igieniche', nome: 'Acquedotti (senza tubazioni)', incidenza: 46 },
  { id: 'fognature', gruppo: 'Opere igieniche', nome: 'Fognature', incidenza: 38 },
  { id: 'strade', gruppo: 'Opere stradali', nome: 'Strade e pavimentazioni', incidenza: 30 },
  { id: 'sanitari', gruppo: 'Impianti tecnici', nome: 'Impianti igienico-sanitari', incidenza: 43 },
  { id: 'elettrici', gruppo: 'Impianti tecnici', nome: 'Impianti elettrici interni', incidenza: 45 },
  { id: 'riscaldamento', gruppo: 'Impianti tecnici', nome: 'Impianti di riscaldamento', incidenza: 40 },
  { id: 'condizionamento', gruppo: 'Impianti tecnici', nome: 'Impianti di condizionamento', incidenza: 30 },
  { id: 'ascensori', gruppo: 'Impianti tecnici', nome: 'Impianti ascensore e montacarichi', incidenza: 55 },
]

export interface UominiGiorno {
  costoGiorno: number | null
  /** Metodo A: per tipologia di opere (null se non ci sono importi per tipologia). */
  a: number | null
  importoTipologie: number
  /** Metodo B: importi delle fasi × incidenza. */
  b: number | null
  /** Metodo C: durate × addetti. */
  c: number
  adottata: number
  /** Come si è scelta l'entità adottata. */
  criterio: string
  /** Scostamento di C rispetto a B (0,12 = +12%). */
  scostamento: number | null
  imprese: number
  coordinatori: { obbligatori: boolean; perche: string }
  notifica: { serve: boolean; perche: string }
}

export function uominiGiorno(l: Lavoro, e: EsitoCrono): UominiGiorno {
  const c = cronoDi(l)
  const costo = costoOrarioCrono(l, c).valore
  const costoGiorno = costo && costo > 0 ? costo * (c.oreGiorno || 8) : null
  const tip = c.tipologie || {}
  const importoTipologie = r2(TIPOLOGIE_OPERE.reduce((s, t) => s + (tip[t.id] || 0), 0))
  const mdoA = TIPOLOGIE_OPERE.reduce((s, t) => s + (tip[t.id] || 0) * t.incidenza / 100, 0)
  const a = costoGiorno && importoTipologie > 0 ? Math.ceil(mdoA / costoGiorno) : null
  const b = e.uominiGiornoComputo && e.uominiGiornoComputo > 0 ? e.uominiGiornoComputo : null
  const cc = e.uominiGiorno
  const adottata = b != null ? Math.max(b, cc) : Math.max(a ?? 0, cc)
  const criterio = b != null ? 'la maggiore fra B (importi delle fasi) e C (durate × addetti)' : a != null ? 'la maggiore fra A (tipologie di opere) e C (durate × addetti): le fasi non hanno la manodopera' : 'C (durate × addetti)'
  const imprese = Math.max(c.imprese || 0, e.imprese.length, 1)
  const coordinatori = imprese > 1
    ? { obbligatori: true, perche: `più imprese esecutrici, anche non contemporanee (${imprese}): art. 90 c. 3` }
    : { obbligatori: false, perche: 'un\'impresa sola: da rivedere se ne entrano altre' }
  const notifica = imprese > 1
    ? { serve: true, perche: `più imprese esecutrici (${imprese}): art. 99 c. 1 lett. a` }
    : adottata >= 200
      ? { serve: true, perche: `un'impresa sola ma ${adottata} uomini-giorno, non meno di 200: art. 99 c. 1 lett. c` }
      : { serve: false, perche: `un'impresa sola e ${adottata} uomini-giorno, sotto i 200: da rivedere in caso di varianti (art. 99 c. 1 lett. b)` }
  return { costoGiorno, a, importoTipologie, b, c: cc, adottata, criterio, scostamento: b ? Math.round((cc / b - 1) * 1000) / 1000 : null, imprese, coordinatori, notifica }
}

/* ── Il riepilogo ─────────────────────────────────────────────────────── */

export interface RiepilogoPsc {
  /** Il computo delle lavorazioni: fasi, importi, uomini-giorno. */
  revisione: Revisione
  /** Il computo dei costi della sicurezza: può essere lo stesso o un altro (revisioneCosti). */
  revisioneCosti: Revisione
  crono: EsitoCrono
  ug: UominiGiorno
  costi: CostiSicurezza
  /** Importo dei lavori, esclusi i costi della sicurezza. */
  importoLavori: number
  /** Il cronoprogramma è di un'altra fase: durate, date, addetti e uomini-giorno qui non ci sono (vedi cronoDellaFase). */
  altraFase?: boolean
}

/** Il riepilogo del lavoro com'è (la pagina di Lavoro) o, con `riferimento`, quello di una fase: solo i suoi computi. */
export function riepilogoPsc(l: Lavoro, riferimento?: Revisione | null): RiepilogoPsc | null {
  if (riferimento) {
    const f = cronoDellaFase(l, riferimento), p = riepilogoPsc(f.l)
    return p && f.altraFase ? { ...p, altraFase: true, crono: senzaTempi(p.crono), ug: { ...p.ug, a: null, b: null, c: 0, adottata: 0 } } : p
  }
  const c = cronoDi(l)
  const r = revisioneCrono(l, c)
  const crono = cronoLavoro(l)
  if (!r || !crono) return null
  const rc = revisioneCosti(l, c) ?? r
  const costi = costiSicurezza(rc, c.classiXV)
  return { revisione: r, revisioneCosti: rc, crono, ug: uominiGiorno(l, crono), costi, importoLavori: crono.importoTotale }
}
