/**
 * L'INDICE SINTETICO DALLE TOL (All. II.2-bis D.Lgs. 36/2023). Il progettista scompone l'importo dei
 * lavori nelle tipologie omogenee di lavorazioni e dà a ognuna il suo peso (art. 4 c. 3); l'indice
 * sintetico è la media pesata dei loro indici, ognuno portato a 100 nel mese di aggiudicazione
 * (Tab. B punto 3). Ne esce una tabella mensile come quella che si scrive a mano: da lì in poi il
 * conto è lo stesso di sempre (indici-revisione.ts, engine/revisione.ts).
 *
 * Gli indici sono quelli pubblicati dall'ISTAT: si incollano o si importano, Quadra non ne contiene.
 * È il metodo della Tabella B; quello della Tabella C (un indice per ogni SAL) non c'è. PURO.
 */
import { type IndiciMensili, meseDi } from './indici-revisione'

/** Tab. A.1: le venti TOL. */
export const TOL: readonly string[] = [
  'Opere edili su edifici e manufatti non soggetti a tutela dei beni culturali',
  'Opere edili su edifici e manufatti soggetti a tutela dei beni culturali',
  'Scavi archeologici, restauri specialistici di beni del patrimonio culturale e di interesse storico',
  'Lavori di movimento terra, demolizioni, opere di protezione ambientale, ingegneria naturalistica e opere a verde',
  'Pavimentazioni in conglomerato bituminoso',
  'Strutture, opere di ingegneria e manufatti in acciaio',
  'Strutture, opere di ingegneria e manufatti in calcestruzzo armato, anche prefabbricato',
  'Strutture, opere di ingegneria e manufatti in legno',
  'Gallerie e opere d\'arte nel sottosuolo realizzate con metodo tradizionale',
  'Gallerie e opere d\'arte nel sottosuolo realizzate con metodo meccanizzato',
  'Acquedotti, gasdotti, opere di irrigazione e fognature',
  'Opere marittime e lavori di dragaggio, opere fluviali e di difesa del suolo',
  'Impianti per la produzione, trasformazione e distribuzione di energia elettrica in alta e media tensione, per la trazione elettrica e l\'illuminazione pubblica',
  'Impianti elettrici, tecnologici, radiotelefonici e antintrusione',
  'Impianti meccanici, termici, di condizionamento, idrico sanitari e trasportatori',
  'Impianti di potabilizzazione e depurazione',
  'Impianti di segnalamento, sicurezza del traffico e telecomunicazioni',
  'Armamento ferroviario',
  'Opere di fondazione speciale, indagini geologiche e geotecniche',
  'Conferimento rifiuti a impianto di smaltimento o recupero',
]
export const nomeTol = (n: number): string => `TOL.${n} ${TOL[n - 1] ?? ''}`.trim()

/** Come si scrive nel SAL revisionale: «indice sintetico: TOL.1 60%, TOL.14 40%». */
export const descrizioneTol = (quote: readonly QuotaTol[]): string => `indice sintetico: ${quote.map((q) => `TOL.${q.n} ${q.peso.toLocaleString('it-IT', { maximumFractionDigits: 2 })}%`).join(', ')}`

export interface QuotaTol { n: number; /** Peso sull'importo dei lavori, %. */ peso: number }
/** Gli indici mensili di ogni TOL, per numero. */
export type IndiciTol = Record<string, IndiciMensili>

const buono = (x: number | undefined): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0

export type Sintetico = { tabella: IndiciMensili; manca?: undefined } | { tabella?: undefined; manca: string }
/** La tabella dell'indice sintetico, 100 nel mese di aggiudicazione; o che cosa manca per farla. */
export function indiceSintetico(quote: readonly QuotaTol[], indici: IndiciTol | undefined, meseAggiudicazione?: string): Sintetico {
  if (!quote.length) return { manca: 'nessuna TOL' }
  if (quote.some((q) => !(q.peso > 0)) || new Set(quote.map((q) => q.n)).size !== quote.length) return { manca: 'ogni TOL va scritta una volta sola, con il suo peso' }
  const totale = quote.reduce((t, q) => t + q.peso, 0)
  if (Math.abs(totale - 100) > 0.011) return { manca: `i pesi fanno ${totale.toLocaleString('it-IT', { maximumFractionDigits: 2 })}%, devono fare 100%` }
  const base = meseDi(meseAggiudicazione)
  if (!base) return { manca: 'il mese di aggiudicazione' }
  const senza = quote.filter((q) => !buono(indici?.[q.n]?.[base]))
  if (senza.length) return { manca: `l'indice del mese di aggiudicazione per ${senza.map((q) => `TOL.${q.n}`).join(', ')}` }
  const tabella: IndiciMensili = {}
  // un mese c'è solo se c'è per tutte: una media a metà non è l'indice
  for (const mese of Object.keys(indici![quote[0]!.n]!)) {
    if (!quote.every((q) => buono(indici![q.n]![mese]))) continue
    tabella[mese] = Math.round(quote.reduce((t, q) => t + q.peso * indici![q.n]![mese]! / indici![q.n]![base]!, 0) / totale * 1e8) / 1e6
  }
  return { tabella }
}

interface DatiIndice { indiceBase?: number | null; meseAggiudicazione?: string; indiciMensili?: IndiciMensili; tol?: QuotaTol[]; indiciTol?: IndiciTol }
/** Da dove si leggono gli indici del lavoro: dalle TOL, se ci sono; se no quelli scritti, come sempre. */
export function fonteIndici<T extends DatiIndice>(d: T): Pick<DatiIndice, 'indiceBase' | 'meseAggiudicazione' | 'indiciMensili'> {
  if (!d.tol?.length) return d
  return { indiceBase: null, meseAggiudicazione: d.meseAggiudicazione, indiciMensili: indiceSintetico(d.tol, d.indiciTol, d.meseAggiudicazione).tabella }
}

/* ── gli indici pubblicati, da un testo o da un foglio ───────────────── */

const MESE_BREVE = /^([a-z]{3})[a-z]*[-\s./]+(\d{2})$/i
/** Un mese come lo scrivono le tabelle: «gen-22», «2022-M01», oltre alle forme di sempre. */
const mese = (t: string): string | null => {
  const s = t.trim(), b = MESE_BREVE.exec(s), m = /^(\d{4})-?M(\d{1,2})$/i.exec(s)
  return meseDi(b ? `${b[1]} 20${b[2]}` : m ? `${m[1]}-${m[2]}` : s)
}
const tolDi = (t: string): number | null => { const m = /^\s*TOL[\s._-]*0?(\d{1,2})(?!\d)/i.exec(t); const n = m ? Number(m[1]) : 0; return n >= 1 && n <= 20 ? n : null }
const numero = (t: string | undefined): number => { const s = (t ?? '').replace(/\s/g, ''); return /^\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : NaN }

/**
 * La tabella degli indici, coi mesi in testa e una riga per TOL (com'è pubblicata) o con le TOL in
 * testa e una riga per mese. Celle separate da tabulazioni o punti e virgola. Quello che non si
 * legge si conta.
 */
export function leggiIndiciTol(testo: string): { indici: IndiciTol; scartate: number; /** Mesi in testa non in ordine: la tabella ha un errore e non si prende. */ disordine?: string } {
  const righe = testo.split(/\r?\n/).map((r) => r.split(/\t|;/).map((c) => c.trim())).filter((r) => r.some(Boolean))
  const indici: IndiciTol = {}
  let testa: { mesi: (string | null)[] } | { tol: (number | null)[] } | null = null, scartate = 0
  const metti = (n: number, m: string, x: number): void => { (indici[n] ??= {})[m] = x }
  for (const r of righe) {
    const mesi = r.map(mese), tol = r.map(tolDi)
    const inTesta = mesi.filter((m): m is string => !!m)
    if (inTesta.length >= 2) {
      const i = inTesta.findIndex((m, k) => k > 0 && m <= inTesta[k - 1]!)
      if (i > 0) return { indici: {}, scartate, disordine: `${r[mesi.indexOf(inTesta[i]!)]} dopo ${r[mesi.indexOf(inTesta[i - 1]!)]}` }
      testa = { mesi }; continue
    }
    if (tol.some(Boolean) && !inTesta.length && !r.some((c) => numero(c) > 0)) { testa = { tol }; continue }
    let letti = 0
    if (testa && 'mesi' in testa) {
      const n = tol.find(Boolean)
      if (n) testa.mesi.forEach((m, i) => { const x = numero(r[i]); if (m && x > 0) { metti(n, m, x); letti++ } })
    } else if (testa) {
      const m = mesi.find(Boolean)
      if (m) testa.tol.forEach((n, i) => { const x = numero(r[i]); if (n && x > 0) { metti(n, m, x); letti++ } })
    }
    if (!letti) scartate++
  }
  return { indici, scartate }
}
