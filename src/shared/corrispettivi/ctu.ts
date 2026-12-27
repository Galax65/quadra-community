/**
 * LA PARCELLA DEL CONSULENTE D'UFFICIO. Il compenso lo liquida il giudice (D.P.R. 115/2002 artt. 49–56,
 * 168): qui si prepara la richiesta. Ogni riga è un accertamento, con il criterio della sua materia —
 * a percentuale per scaglioni, fra un minimo e un massimo, a vacazioni — e dove stare fra i due estremi
 * lo sceglie chi compila (art. 51: difficoltà, completezza, pregio).
 *
 * L'ordine dei conti: l'onorario; gli aumenti per l'urgenza e l'eccezionale difficoltà, ognuno
 * sull'onorario e non l'uno sull'altro (la legge non lo dice, è la lettura prudente); il ritardo; il
 * collegio. Le spese anticipate in nome e per conto di altri, documentate, restano fuori da IVA, cassa
 * e ritenuta.
 *
 * PURO: niente DOM.
 */
import type { EsitoCorr } from './calcolo'
import { eur, fmt, num } from './formati'
import type { Parcella } from './parcelle'
import { type MateriaCtu, type Scaglione, type TabellaCtu, TABELLA_CTU_VIGENTE, TABELLE_CTU } from './tavole-ctu'

/** Dove si sta fra il minimo e il massimo; «scritto» = un importo a mano. */
export type Posizione = 'minimo' | 'medio' | 'massimo' | 'scritto'
export const POSIZIONI: { id: Posizione; nome: string }[] = [{ id: 'minimo', nome: 'Minimo' }, { id: 'medio', nome: 'Medio' }, { id: 'massimo', nome: 'Massimo' }, { id: 'scritto', nome: 'Importo scritto' }]
export type Stima = 'sommaria' | 'giudizio'
/** Le righe a vacazioni hanno `materia: 'vacazioni'`. */
export const VACAZIONI = 'vacazioni'
export interface RigaCtu {
  id: string
  descrizione: string
  materia: string
  /** A percentuale: il valore della controversia, o l'importo stimato. */
  valore?: number | null
  stima?: Stima
  posizione?: Posizione
  importo?: number | null
  /** A vacazioni: le ore, i giorni in cui si sono svolte, e quelle davanti al giudice (senza limite al giorno). */
  ore?: number | null
  giorni?: number | null
  oreUdienza?: number | null
}
export interface SpesaCtu {
  id: string
  descrizione: string
  importo?: number | null
  data?: string
  /** Viaggio e soggiorno: si chiedono entro 200 giorni dalla trasferta, il resto entro 100 dalla fine. */
  viaggio?: boolean
  /** Anticipata in nome e per conto della parte, e documentata: fuori dalla base imponibile. */
  esclusa?: boolean
}
export interface Ctu {
  /** La tabella dei compensi (tavole-ctu.ts): quella in vigore quando la parcella è nata. */
  tabella: string
  righe: RigaCtu[]
  spese: SpesaCtu[]
  /** Urgenza dichiarata dal giudice (art. 51 c. 2): fino al 20%, sugli onorari a tabella. */
  urgenzaPct?: number | null
  /** Vacazioni con un termine breve (L. 319/1980 art. 4): fino al 100% entro 5 giorni, al 50% entro 15. */
  termine?: '5' | '15'
  terminePct?: number | null
  /** Eccezionale importanza, complessità e difficoltà (art. 52 c. 1): fino al 100%, il doppio. */
  eccezionalePct?: number | null
  /** Quanti sono nel collegio, compreso chi compila (art. 53): 40% in più per ognuno degli altri. */
  componenti?: number | null
  /** La parte di chi compila nel compenso del collegio, %; assente = tutto il compenso. */
  quotaPct?: number | null
  /** Consegna oltre il termine (art. 52 c. 2): un terzo in meno; le vacazioni dopo la scadenza non si contano. */
  ritardo?: boolean
  /** Il compimento delle operazioni: da qui i 100 giorni per chiedere il compenso (art. 71). */
  fine?: string
  /** Gli acconti già incassati, tutto compreso. */
  acconti?: number | null
  ritenutaPct?: number | null
}
/** L'aumento più alto per il termine breve delle vacazioni, %. */
export const TERMINE_MAX = { 5: 100, 15: 50 } as const
export const nuovaCtu = (): Ctu => ({ tabella: TABELLA_CTU_VIGENTE, righe: [{ id: 'r1', descrizione: '', materia: 'costruzioni' }], spese: [] })

export interface RigaCtuEsito {
  id: string; descrizione: string; materia: string; art: string
  min: number | null; max: number | null; importo: number | null
  criterio: string; vacazioni?: number; avviso?: string
}
export interface EsitoCtu {
  tabella: TabellaCtu | null
  righe: RigaCtuEsito[]
  /** Gli onorari, e quello che si aggiunge o si toglie, nell'ordine. */
  onorari: number
  variazioni: { nome: string; importo: number }[]
  /** Il compenso chiesto: di tutto il collegio, o la parte di chi compila. */
  compenso: number
  speseSoggette: number; speseEscluse: number
  cassa: number; iva: number; lordo: number; ritenuta: number; acconti: number; netto: number
}

const r2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100
/** Gli scaglioni si sommano; oltre l'ultimo il valore non conta più. */
export function aScaglioni(v: number, ss: readonly Scaglione[]): { min: number; max: number } {
  let prima = 0, min = 0, max = 0
  for (const [fino, a, b] of ss) { const q = Math.max(0, Math.min(v, fino) - prima); min += q * a / 100; max += q * b / 100; prima = fino }
  return { min: r2(min), max: r2(max) }
}
/**
 * Le vacazioni di un po' di ore: due ore l'una; l'ultima, cominciata, vale metà fino a un'ora e un
 * quarto e poi intera (L. 319/1980 art. 4).
 */
export function vacazioniDi(ore: number): number {
  const intere = Math.floor(ore / 2 + 1e-9), resto = ore - intere * 2
  return intere + (resto <= 1e-9 ? 0 : resto < 1.25 - 1e-9 ? 0.5 : 1)
}
export const MAX_VACAZIONI_GIORNO = 4

const STIME: Record<Stima, { nome: string; k: number }> = { sommaria: { nome: 'stima sommaria, metà', k: 1 / 2 }, giudizio: { nome: 'giudizio di stima, due terzi in meno', k: 1 / 3 } }
export const materiaDi = (t: TabellaCtu | null, id: string): MateriaCtu | undefined => t?.materie.find((m) => m.id === id)

function rigaEsito(r: RigaCtu, t: TabellaCtu | null): RigaCtuEsito {
  const m = materiaDi(t, r.materia), tempo = r.materia === VACAZIONI, descrizione = r.descrizione.trim()
  const chi = descrizione || (tempo ? 'Le vacazioni' : m?.nome) || 'Una riga'
  const testa = { id: r.id, descrizione, materia: tempo ? 'Onorario a vacazioni' : m?.nome ?? r.materia, art: tempo ? 'L. 319/1980 art. 4' : m?.art ?? '' }
  const senza = (che: string): RigaCtuEsito => ({ ...testa, min: null, max: null, importo: null, criterio: '', avviso: `${chi}: ${che}` })
  if (!t || (!tempo && !m)) return senza('la tabella dei compensi non è in questa versione di Quadra')
  if (tempo) {
    if (r.ore == null && r.oreUdienza == null) return senza('mancano le ore')
    if ((r.ore ?? 0) > 0 && !r.giorni) return senza('mancano i giorni in cui si sono svolte le ore')
    const chieste = vacazioniDi(r.ore ?? 0), tetto = (r.giorni ?? 0) * MAX_VACAZIONI_GIORNO, contate = Math.min(chieste, tetto), n = contate + vacazioniDi(r.oreUdienza ?? 0)
    return {
      ...testa, min: null, max: null, vacazioni: n, importo: r2(n * t.vacazione), criterio: `${num(n)} ${n === 1 ? 'vacazione' : 'vacazioni'} a ${eur(t.vacazione)}`,
      ...(chieste > tetto ? { avviso: `${chi}: ${num(chieste)} vacazioni in ${num(r.giorni)} giorni superano le ${MAX_VACAZIONI_GIORNO} al giorno, se ne contano ${num(tetto)}` } : {}),
    }
  }
  let min = m!.da ?? 0, max = m!.a ?? 0, base = `fra ${eur(min)} e ${eur(max)}`
  if (m!.scaglioni) {
    if (!(r.valore! > 0)) return senza(m!.stima ? 'manca l\'importo stimato' : 'manca il valore della controversia')
    const s = aScaglioni(r.valore!, m!.scaglioni), st = m!.stima && r.stima ? STIME[r.stima] : null, k = st?.k ?? 1
    // il minimo dovuto «in ogni caso» vale dopo le riduzioni della stima
    min = Math.max(r2(s.min * k), m!.minimo ?? 0); max = Math.max(r2(s.max * k), m!.minimo ?? 0)
    base = `a scaglioni su ${eur(r.valore!)}${st ? ` (${st.nome})` : ''}, fra ${eur(min)} e ${eur(max)}`
  }
  const pos = r.posizione ?? 'medio'
  if (pos === 'scritto') {
    if (r.importo == null) return { ...senza('manca l\'importo scelto'), min, max }
    const fuori = r.importo < min - 0.004 ? `è sotto il minimo (${eur(min)})` : r.importo > max + 0.004 ? `supera il massimo (${eur(max)})` : ''
    return { ...testa, min, max, importo: r2(r.importo), criterio: base, ...(fuori ? { avviso: `${chi}: l'importo scritto ${fuori}` } : {}) }
  }
  return { ...testa, min, max, importo: pos === 'minimo' ? min : pos === 'massimo' ? max : r2((min + max) / 2), criterio: `${base}: ${pos}` }
}

/** Il conto, nella stessa forma delle altre parcelle: totale = compenso e spese, oltre cassa e IVA. */
export function esitoCtuDi(p: Parcella): EsitoCorr & { ctu: EsitoCtu } {
  const x = p.ctu ?? nuovaCtu(), t = TABELLE_CTU.find((y) => y.id === x.tabella) ?? null
  const righe = x.righe.map((r) => rigaEsito(r, t)), avvisi = [...new Set(righe.flatMap((r) => (r.avviso ? [r.avviso] : [])))]
  const somma = (tempo: boolean): number => r2(righe.reduce((s, r, i) => s + ((x.righe[i]!.materia === VACAZIONI) === tempo ? r.importo ?? 0 : 0), 0))
  const tabella = somma(false), tempo = somma(true), onorari = r2(tabella + tempo)
  const variazioni: EsitoCtu['variazioni'] = [], piu = (nome: string, importo: number): void => { if (importo) variazioni.push({ nome, importo }) }
  const urg = r2(tabella * (x.urgenzaPct ?? 0) / 100), breve = x.termine ? r2(tempo * (x.terminePct ?? 0) / 100) : 0
  const eccT = r2(tabella * (x.eccezionalePct ?? 0) / 100), eccV = r2(tempo * (x.eccezionalePct ?? 0) / 100)
  piu(`Urgenza, ${num(x.urgenzaPct)}% (art. 51 c. 2)`, urg)
  piu(`Vacazioni con termine entro ${x.termine} giorni, ${num(x.terminePct)}% (L. 319/1980 art. 4)`, breve)
  piu(`Eccezionale importanza, complessità e difficoltà, ${num(x.eccezionalePct)}% (art. 52 c. 1)`, r2(eccT + eccV))
  // il ritardo toglie un terzo agli onorari a tabella, non a quelli a tempo
  const ritardo = x.ritardo ? r2((tabella + urg + eccT) / 3) : 0
  piu('Consegna oltre il termine, un terzo in meno (art. 52 c. 2)', -ritardo)
  let compenso = r2(onorari + urg + breve + eccT + eccV - ritardo)
  const altri = Math.max(0, Math.floor(x.componenti ?? 1) - 1)
  if (altri) {
    const agg = r2(compenso * 0.4 * altri); piu(`Collegio di ${altri + 1}: 40% per ${altri === 1 ? 'l\'altro componente' : `ognuno degli altri ${altri}`} (art. 53)`, agg); compenso = r2(compenso + agg)
    if (x.quotaPct != null) { const mia = r2(compenso * x.quotaPct / 100); piu(`Parte degli altri componenti (al consulente il ${num(x.quotaPct)}%)`, r2(mia - compenso)); compenso = mia }
  }
  for (const s of x.spese) if (s.importo == null) avvisi.push(`${s.descrizione.trim() || 'Una spesa senza descrizione'}: manca l'importo`)
  const spesa = (esclusa: boolean): number => r2(x.spese.reduce((n, s) => n + (!!s.esclusa === esclusa ? s.importo ?? 0 : 0), 0))
  const speseSoggette = spesa(false), speseEscluse = spesa(true), base = r2(compenso + speseSoggette), totale = r2(base + speseEscluse)
  const cassa = r2(base * (p.cassaPct ?? 4) / 100), iva = r2((base + cassa) * (p.ivaPct ?? 22) / 100), lordo = r2(totale + cassa + iva)
  const ritenuta = r2(base * (x.ritenutaPct ?? 0) / 100), acconti = r2(x.acconti ?? 0), netto = r2(lordo - ritenuta - acconti)
  if (netto < 0) avvisi.push('gli acconti superano quello che resta da ricevere')
  return {
    opere: [], righe: [], perFase: [], compenso, bim: 0, spesePct: 0, spese: r2(speseSoggette + speseEscluse), scontoPct: 0, sconto: 0, totale, totaleOpere: 0, avvisi,
    ctu: { tabella: t, righe, onorari, variazioni, compenso, speseSoggette, speseEscluse, cassa, iva, lordo, ritenuta, acconti, netto },
  }
}

/** I conti dal compenso al netto, per la pagina, la stampa e l'istanza (al giudice la ritenuta non interessa). */
export function contiCtu(e: EsitoCtu, p: Parcella, conRitenuta = true): [string, string, boolean?][] {
  const cassa = p.cassaPct ?? 4, iva = p.ivaPct ?? 22, segno = (n: number): string => (n < 0 ? `− ${eur(-n)}` : eur(n)), pc = (n: number): string => `${fmt(n, n % 1 ? 2 : 0)}%`
  const se = (c: unknown, ...r: [string, string, boolean?][]): [string, string, boolean?][] => (c ? r : [])
  return [
    ...se(e.variazioni.length, ['Onorari', eur(e.onorari)], ...e.variazioni.map((v): [string, string] => [v.nome, segno(v.importo)])),
    ['Compenso', eur(e.compenso), true],
    ...se(e.speseSoggette, ['Spese', eur(e.speseSoggette)]),
    ...se(cassa, [`Contributo alla cassa previdenziale ${pc(cassa)}`, eur(e.cassa)]),
    iva ? [`IVA ${pc(iva)}`, eur(e.iva)] : ['IVA', 'non applicata, per il regime fiscale del professionista'],
    ...se(e.speseEscluse, ['Spese anticipate in nome e per conto della parte, escluse dall\'IVA', eur(e.speseEscluse)]),
    ['Totale', eur(e.lordo), true],
    ...se(conRitenuta && e.ritenuta, [`Ritenuta d'acconto ${pc(p.ctu!.ritenutaPct!)}, versata da chi paga`, `− ${eur(e.ritenuta)}`]),
    ...se(e.acconti, ['Acconti ricevuti', `− ${eur(e.acconti)}`]),
    ...se((conRitenuta && e.ritenuta) || e.acconti, ['Resta da ricevere', segno(conRitenuta ? e.netto : r2(e.lordo - e.acconti)), true]),
  ]
}

/** Un giorno gg/mm/aaaa più `n` giorni; null se la data non c'è o non esiste. */
export function piuGiorni(data: string | undefined, n: number): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((data ?? '').trim()); if (!m) return null
  const d = new Date(Date.UTC(+m[3]!, +m[2]! - 1, +m[1]!)); if (d.getUTCMonth() !== +m[2]! - 1 || d.getUTCDate() !== +m[1]!) return null
  d.setUTCDate(d.getUTCDate() + n)
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`
}
const ordine = (d: string): string => d.split('/').reverse().map((y) => y.padStart(2, '0')).join('')
/** Le scadenze della domanda (D.P.R. 115/2002 art. 71 c. 2): 100 giorni dalla fine, 200 dalla prima trasferta. */
export function scadenzeCtu(x: Ctu): { compenso: string | null; viaggi: string | null } {
  const viaggi = x.spese.filter((s) => s.viaggio).flatMap((s) => piuGiorni(s.data, 200) ?? []).sort((a, b) => ordine(a).localeCompare(ordine(b)))
  return { compenso: piuGiorni(x.fine, 100), viaggi: viaggi[0] ?? null }
}
/** `a` viene prima di `b` (gg/mm/aaaa). */
export const primaDi = (a: string, b: string): boolean => ordine(a) < ordine(b)

const eOggetto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
/** Arrivata da fuori: ha la forma giusta? Una materia o una tabella sconosciute passano: il conto lo dice. */
export const ctuValida = (x: unknown): boolean => eOggetto(x) && typeof x.tabella === 'string'
  && Array.isArray(x.righe) && x.righe.every((r) => eOggetto(r) && typeof r.id === 'string' && typeof r.descrizione === 'string' && typeof r.materia === 'string')
  && Array.isArray(x.spese) && x.spese.every((s) => eOggetto(s) && typeof s.id === 'string' && typeof s.descrizione === 'string')
