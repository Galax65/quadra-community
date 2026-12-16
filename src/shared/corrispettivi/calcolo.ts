/**
 * I CORRISPETTIVI DEI SERVIZI DI INGEGNERIA E ARCHITETTURA (D.Lgs. 36/2023,
 * All. I.13, che richiama il D.M. 17 giugno 2016).
 *
 * Per ogni opera (ID della Tavola Z-1) e ogni prestazione scelta (Tavola Z-2):
 *
 *        CP = V × G × Q × P,     P = 0,03 + 10 / V^0,4
 *
 * con V il valore dell'opera, G il grado di complessità, Q il parametro della
 * prestazione per la categoria dell'opera. Sotto 25.000 € P resta quello di
 * 25.000 €, come nel foglio di calcolo dello studio da cui vengono le tavole.
 *
 * Poi, sul totale E:
 *  - F: +10% se il progetto è in BIM (All. I.13 art. 2 c. 5);
 *  - G: spese e oneri accessori, % su E+F: 25% fino a 1 milione, 10% da 25
 *    milioni, interpolati in mezzo (come nel foglio dello studio), oppure scritti;
 *  - H: lo sconto, % su E+F+G;
 *  - I: il corrispettivo, E+F+G−H, al netto di cassa e IVA.
 *
 * Le aliquote si assegnano alle fasi del Codice con le regole dell'All. I.13
 * art. 2 (verificate sul testo): preliminare e definitivo → PFTE, tranne QbII.05
 * (all'esecutivo, salvo appalto integrato) e QbII.08 (non si applica
 * nell'appalto integrato); esecutivo → esecutivo, ma QbIII.03, .04, .05 e .07
 * metà al PFTE e metà all'esecutivo nell'appalto integrato.
 *
 * PURO: niente DOM.
 */
import { type CategoriaZ, type OperaZ1, type PrestazioneZ2, TAVOLA_Z1, TAVOLA_Z2 } from './tavole'

/**
 * Da dove viene il valore di un'opera:
 *  - «mano»: scritto (la stima sommaria del RUP, un valore che col computo non c'entra);
 *  - «computo»: il totale di una revisione scelta, o solo di alcune sue categorie
 *    (le strutture prendono le strutture, gli impianti gli impianti);
 *  - «differenza»: una perizia meno la revisione che la precede (o quella scelta),
 *    per la parcella della variante.
 * La revisione è sempre una scelta: mai «l'ultima», che cambierebbe da sola.
 */
export type FonteValore =
  | { da: 'mano' }
  | { da: 'computo'; rev: string; categorie?: string[] }
  | { da: 'differenza'; rev: string; base?: string; categorie?: string[] }

export interface OperaCorr {
  id: string
  /** ID della Tavola Z-1 (E.20, S.03, IA.02…). */
  idOpera: string
  /** Valore dell'opera scritto a mano (con la fonte «mano», o senza fonte). */
  valore?: number | null
  /** Da dove viene il valore (parcelle.ts lo risolve): assente = scritto a mano. */
  fonte?: FonteValore
  /**
   * Un V diverso per alcune prestazioni (risolto da parcelle.ts, non si scrive):
   * nella variante QcI.07 va sulla somma dei valori assoluti del raffronto,
   * QcI.08 sull'importo delle opere di nuova progettazione (Tavola Z-2, note 10 e 11).
   */
  valoriPer?: Record<string, number>
  /** G scritto a mano, se diverso dalla tavola. */
  gManuale?: number | null
}

export interface PrestazioneCorr {
  codice: string
  /** Q scritto a mano: obbligatorio per le prestazioni a scaglioni, facoltativo per le altre. */
  qManuale?: number | null
  /** Le opere a cui si applica (id): assente = a tutte. */
  opere?: string[]
}

export interface Corrispettivi {
  opere: OperaCorr[]
  prestazioni: PrestazioneCorr[]
  appaltoIntegrato?: boolean
  bim?: boolean
  /** Spese e oneri accessori, %: null = quelle proposte per l'importo delle opere. */
  spesePct?: number | null
  /** Sconto sul corrispettivo, %. */
  scontoPct?: number | null
  /**
   * Il corrispettivo SCRITTO A MANO, al netto di cassa e IVA e prima dello sconto:
   * quello a base di gara stimato dal RUP, o quello pattuito. Se c'è vale lui, e il
   * calcolo delle prestazioni resta solo per confronto.
   */
  importoManuale?: number | null
  /** Per il quadro economico: cassa previdenziale e IVA, %. */
  cassaPct?: number | null
  ivaPct?: number | null
}

export type FaseCodice = 'pianificazione' | 'propedeutiche' | 'pfte' | 'esecutivo' | 'esecuzione' | 'verifiche' | 'monitoraggi'

export const NOME_FASE_CORR: Record<FaseCodice, string> = {
  pianificazione: 'Pianificazione e programmazione', propedeutiche: 'Attività propedeutiche alla progettazione',
  pfte: 'Progetto di fattibilità tecnico-economica', esecutivo: 'Progetto esecutivo',
  esecuzione: 'Esecuzione dei lavori', verifiche: 'Verifiche e collaudi', monitoraggi: 'Monitoraggi',
}

const r2 = (n: number): number => Math.round(n * 100) / 100

export const operaZ1 = (id: string): OperaZ1 | undefined => TAVOLA_Z1.find((o) => o.id === id)
export const prestazioneZ2 = (codice: string): PrestazioneZ2 | undefined => TAVOLA_Z2.find((p) => p.codice === codice)

/** Il parametro P, per il valore dell'opera. */
export function parametroP(v: number): number {
  if (!(v > 0)) return 0
  return 0.03 + 10 / Math.pow(Math.max(v, 25000), 0.4)
}

/** Le spese e gli oneri accessori proposti, in %, per il valore complessivo delle opere. */
export function spesePropostePct(totaleOpere: number): number {
  if (totaleOpere <= 1_000_000) return 25
  if (totaleOpere >= 25_000_000) return 10
  return 25 - (totaleOpere - 1_000_000) * 15 / 24_000_000
}

/** Le fasi del Codice a cui va un'aliquota, con la quota (All. I.13 art. 2). */
export function ripartizione(codice: string, appaltoIntegrato: boolean): { fase: FaseCodice; quota: number }[] {
  const p = prestazioneZ2(codice)
  const f = p?.fase || ''
  if (f.startsWith('a.0')) return [{ fase: 'pianificazione', quota: 1 }]
  if (f.startsWith('a.')) return [{ fase: 'propedeutiche', quota: 1 }]
  if (f === 'b.I') return [{ fase: 'pfte', quota: 1 }]
  if (f === 'b.II') {
    if (codice === 'QbII.05') return [{ fase: appaltoIntegrato ? 'pfte' : 'esecutivo', quota: 1 }]
    if (codice === 'QbII.08' && appaltoIntegrato) return []
    return [{ fase: 'pfte', quota: 1 }]
  }
  if (f === 'b.III') {
    if (appaltoIntegrato && ['QbIII.03', 'QbIII.04', 'QbIII.05', 'QbIII.07'].includes(codice)) return [{ fase: 'pfte', quota: 0.5 }, { fase: 'esecutivo', quota: 0.5 }]
    return [{ fase: 'esecutivo', quota: 1 }]
  }
  if (f.startsWith('c.')) return [{ fase: 'esecuzione', quota: 1 }]
  if (f.startsWith('d.')) return [{ fase: 'verifiche', quota: 1 }]
  if (f.startsWith('e.')) return [{ fase: 'monitoraggi', quota: 1 }]
  return []
}

export interface RigaCorr {
  codice: string
  descrizione: string
  opera: string
  idOpera: string
  v: number; g: number; q: number; p: number
  compenso: number
  fasi: { fase: FaseCodice; importo: number }[]
  avviso?: string
}

export interface EsitoCorr {
  opere: { id: string; idOpera: string; categoria: CategoriaZ | null; descrizione: string; v: number; g: number; p: number; avviso?: string }[]
  righe: RigaCorr[]
  perFase: { fase: FaseCodice; importo: number }[]
  /** E, F, G, H, I come nel prospetto del D.M. */
  compenso: number; bim: number; spesePct: number; spese: number; scontoPct: number; sconto: number; totale: number
  /** Il corrispettivo scritto a mano, se c'è (allora totale = manuale − sconto), e quello che darebbe il calcolo. */
  manuale?: number
  calcolato?: number
  totaleOpere: number
  avvisi: string[]
}

export function nuoviCorrispettivi(valore?: number | null): Corrispettivi {
  return { opere: [{ id: 'op1', idOpera: 'E.20', valore: valore ?? null }], prestazioni: [], cassaPct: 4, ivaPct: 22 }
}

/** Il calcolo. `valoreComputo` = il totale dei lavori del computo, per l'opera senza valore scritto. */
export function calcolaCorrispettivi(c: Corrispettivi, valoreComputo = 0): EsitoCorr {
  const avvisi: string[] = []
  const opere = c.opere.map((o, i) => {
    const z = operaZ1(o.idOpera)
    const v = o.valore != null ? o.valore : (i === 0 && c.opere.length === 1 ? valoreComputo : 0)
    const g = o.gManuale ?? z?.g ?? 0
    const avviso = !z ? `l'opera «${o.idOpera}» non è nella Tavola Z-1` : !(v > 0) && c.importoManuale == null ? `l'opera ${o.idOpera} non ha un valore` : undefined
    if (avviso) avvisi.push(avviso)
    return { id: o.id, idOpera: o.idOpera, categoria: z?.categoria ?? null, descrizione: z?.descrizione ?? '', v, g, p: parametroP(v), ...(avviso ? { avviso } : {}) }
  })
  const righe: RigaCorr[] = []
  for (const pr of c.prestazioni) {
    const z = prestazioneZ2(pr.codice)
    if (!z) { avvisi.push(`la prestazione «${pr.codice}» non è nella Tavola Z-2`); continue }
    const rip = ripartizione(pr.codice, !!c.appaltoIntegrato)
    for (const o of opere.filter((x) => !pr.opere || pr.opere.includes(x.id))) {
      const qTav = o.categoria ? z.q[o.categoria] : undefined
      const q = pr.qManuale ?? qTav ?? 0
      let avviso: string | undefined
      if (pr.qManuale == null && qTav == null) avviso = z.scaglioni ? 'Q a scaglioni: scrivilo a mano' : `non prevista per la categoria dell'opera ${o.idOpera}`
      // il V della prestazione, se ne ha uno suo (le varianti QcI.07 e QcI.08), e il suo P
      const vPer = c.opere.find((x) => x.id === o.id)?.valoriPer?.[z.codice]
      const v = vPer ?? o.v
      const p = vPer != null ? parametroP(vPer) : o.p
      const compenso = r2(v * o.g * q * p)
      righe.push({ codice: z.codice, descrizione: z.descrizione, opera: o.id, idOpera: o.idOpera, v, g: o.g, q, p, compenso, fasi: rip.map((x) => ({ fase: x.fase, importo: r2(compenso * x.quota) })), ...(avviso ? { avviso } : {}) })
    }
  }
  const perFaseMap = new Map<FaseCodice, number>()
  for (const r of righe) for (const f of r.fasi) perFaseMap.set(f.fase, r2((perFaseMap.get(f.fase) ?? 0) + f.importo))
  const ordine = Object.keys(NOME_FASE_CORR) as FaseCodice[]
  const perFase = ordine.filter((f) => perFaseMap.has(f)).map((f) => ({ fase: f, importo: perFaseMap.get(f)! }))
  // E: le aliquote che l'appalto integrato esclude (QbII.08) non entrano
  const compenso = r2(perFase.reduce((s, f) => s + f.importo, 0))
  const bim = c.bim ? r2(compenso * 0.1) : 0
  const totaleOpere = r2(opere.reduce((s, o) => s + o.v, 0))
  const spesePct = c.spesePct ?? spesePropostePct(totaleOpere)
  const spese = r2((compenso + bim) * spesePct / 100)
  const scontoPct = c.scontoPct ?? 0
  const calcolato = r2(compenso + bim + spese)
  if (c.importoManuale != null && c.importoManuale >= 0) {
    const manuale = r2(c.importoManuale)
    const sconto = r2(manuale * scontoPct / 100)
    return { opere, righe, perFase, compenso, bim, spesePct, spese, scontoPct, sconto, totale: r2(manuale - sconto), totaleOpere, avvisi, manuale, calcolato }
  }
  const sconto = r2(calcolato * scontoPct / 100)
  return { opere, righe, perFase, compenso, bim, spesePct, spese, scontoPct, sconto, totale: r2(calcolato - sconto), totaleOpere, avvisi }
}

/** Le prestazioni proposte per un incarico tipico di progettazione, direzione lavori e sicurezza. */
export const PRESTAZIONI_TIPICHE: Record<string, string[]> = {
  pfte: ['QbI.01', 'QbI.02', 'QbI.05', 'QbI.16', 'QbII.01', 'QbII.05', 'QbII.23'],
  esecutivo: ['QbIII.01', 'QbIII.02', 'QbIII.03', 'QbIII.04', 'QbIII.05', 'QbIII.07'],
  dl: ['QcI.01', 'QcI.02', 'QcI.11'],
  cse: ['QcI.12'],
  variante: ['QcI.07', 'QcI.08'],
}
