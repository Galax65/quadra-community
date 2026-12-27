/**
 * LA PARCELLA PER UN INCARICO PRIVATO. Il compenso è quello pattuito (c.c. art. 2233): ogni riga ha il
 * suo modo — a corpo, a percentuale sui lavori, a ore, a prestazione — e si possono mescolare. Poi
 * spese, sconto, contributo alla cassa, IVA e, se il cliente è sostituto d'imposta, la ritenuta.
 *
 * Il CONFRONTO, facoltativo, con i parametri del D.M. 140/2012 (artt. 34–39): da un minimo a un massimo,
 * secondo il grado di complessità. Serve quando vale l'equo compenso (L. 49/2023): sotto i parametri il
 * patto può essere nullo. Il confronto riguarda solo le righe che il decreto considera, senza le spese.
 *
 * PURO: niente DOM.
 */
import type { EsitoCorr, FonteValore, OperaCorr } from './calcolo'
import type { Parcella, Valuta } from './parcelle'
import { eur, num } from './formati'
import { Z1_140, Z2_140 } from './tavole-140'

export type ModoRiga = 'corpo' | 'percentuale' | 'ore' | 'prestazione'
export const MODI_RIGA: { id: ModoRiga; etichetta: string; nota: string }[] = [
  { id: 'corpo', etichetta: 'A corpo', nota: 'un importo per tutta la prestazione' },
  { id: 'percentuale', etichetta: 'A percentuale', nota: 'una percentuale sull\'importo dei lavori' },
  { id: 'ore', etichetta: 'A ore', nota: 'ore per tariffa oraria' },
  { id: 'prestazione', etichetta: 'A prestazione', nota: 'quantità per prezzo: pratiche, sopralluoghi, attestati' },
]
export interface RigaPrivata {
  id: string
  descrizione: string
  modo: ModoRiga
  /** A corpo. */
  importo?: number | null
  /** A percentuale: i lavori scritti a mano, o da una revisione, e la percentuale. */
  base?: number | null
  fonte?: FonteValore
  pct?: number | null
  /** A ore e a prestazione: quante, e a quanto l'una. */
  quantita?: number | null
  prezzo?: number | null
  /** Non entra nel confronto con il D.M. 140/2012 (una pratica catastale, un accesso agli atti). */
  fuori140?: boolean
}
export interface Confronto140 {
  /** Le opere (Tavola Z-1): senza un valore scritto, la prima prende i lavori della prima riga a percentuale. */
  opere: { id: string; tipo: string; valore?: number | null }[]
  /** Le prestazioni (Tavola Z-2); `opere` assente = tutte. */
  prestazioni: { codice: string; opere?: string[] }[]
}
export interface Privata {
  righe: RigaPrivata[]
  /** Le spese come importo: se c'è vince sulla percentuale (`spesePct` della parcella). */
  speseImporto?: number | null
  /** La ritenuta d'acconto, %: assente = il cliente non è sostituto d'imposta. */
  ritenutaPct?: number | null
  /** L'equo compenso (L. 49/2023 art. 2): vale per banche, assicurazioni e imprese oltre le soglie. */
  equo?: 'si' | 'no'
  confronto?: Confronto140
}
export const nuovaPrivata = (): Privata => ({ righe: [{ id: 'r1', descrizione: '', modo: 'corpo' }] })

export interface RigaEsito { id: string; descrizione: string; modo: ModoRiga; base: number | null; importo: number | null; criterio: string; spiega?: string; avviso?: string }
export interface EsitoConfronto {
  opere: { id: string; tipo: string; nome: string; v: number; p: number; min: number; max: number; proposto: boolean }[]
  min: number; max: number
  /** Il compenso delle righe messe a confronto, tolto lo sconto. */
  compenso: number
  /** Si può dire qualcosa solo con un'opera che vale, una prestazione e un compenso. */
  esito: 'sotto' | 'dentro' | 'sopra' | null
}
export interface EsitoPrivato {
  righe: RigaEsito[]
  cassa: number; iva: number; lordo: number; ritenuta: number; netto: number
  confronto: EsitoConfronto | null
}

const r2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100
/** Una riga a percentuale vista come un'opera: la sua base si valuta allo stesso modo (a mano, da una revisione). */
export const comeOpera = (r: RigaPrivata): OperaCorr => ({ id: r.id, idOpera: '', valore: r.base ?? null, fonte: r.fonte ?? { da: 'mano' } })

function rigaEsito(r: RigaPrivata, p: Parcella, valuta: Valuta): RigaEsito {
  const nome = r.descrizione.trim() || 'Una riga senza descrizione', testa = { id: r.id, descrizione: r.descrizione.trim(), modo: r.modo }
  const senza = (che: string, base: number | null = null): RigaEsito => ({ ...testa, base, importo: null, criterio: '', avviso: `${nome}: manca ${che}` })
  if (r.modo === 'corpo') return r.importo == null ? senza('l\'importo') : { ...testa, base: null, importo: r2(r.importo), criterio: 'a corpo' }
  if (r.modo === 'percentuale') {
    const v = valuta(comeOpera(r)), fissa = p.definita?.valori[r.id], base = fissa ?? v.valore
    const daRevisione = !!r.fonte && r.fonte.da !== 'mano'
    const spiega = daRevisione ? (p.definita ? `${v.spiega} · definito il ${p.definita.il}` : v.spiega) : undefined
    if (fissa == null && v.avviso) return { ...senza(''), base, avviso: `${nome}: ${v.avviso}` }
    if (!(base > 0)) return senza('l\'importo dei lavori')
    if (r.pct == null) return { ...senza('la percentuale', base), ...(spiega ? { spiega } : {}) }
    return { ...testa, base, importo: r2(base * r.pct / 100), criterio: `${num(r.pct)}% di ${eur(base)}`, ...(spiega ? { spiega } : {}) }
  }
  if (r.quantita == null) return senza(r.modo === 'ore' ? 'il numero di ore' : 'la quantità')
  if (r.prezzo == null) return senza(r.modo === 'ore' ? 'la tariffa oraria' : 'il prezzo')
  return { ...testa, base: null, importo: r2(r.quantita * r.prezzo), criterio: r.modo === 'ore' ? `${num(r.quantita)} ore a ${eur(r.prezzo)}` : `${num(r.quantita)} × ${eur(r.prezzo)}` }
}

/** Il parametro P del D.M. 140/2012 (art. 35 c. 2): senza il tetto sotto i 25.000 €, che è del D.M. 17/06/2016. */
export const parametroP140 = (v: number): number => (v > 0 ? 0.03 + 10 / Math.pow(v, 0.4) : 0)

function confronta(p: Parcella, righe: RigaEsito[]): EsitoConfronto | null {
  const c = p.privata?.confronto; if (!c) return null
  const proposta = righe.find((x) => x.base != null && x.base > 0)?.base ?? 0
  const opere = c.opere.map((o, i) => {
    const z = Z1_140.find((x) => x.id === o.tipo), proposto = o.valore == null && i === 0, v = o.valore ?? (i === 0 ? proposta : 0), k = parametroP140(v)
    let min = 0, max = 0
    for (const pr of c.prestazioni) {
      const qq = z && (!pr.opere || pr.opere.includes(o.id)) ? Z2_140.find((x) => x.codice === pr.codice)?.q[z.categoria] : undefined
      if (z && qq) { min += r2(v * z.min * qq * k); max += r2(v * z.max * qq * k) }
    }
    return { id: o.id, tipo: o.tipo, nome: z?.nome ?? o.tipo, v, p: k, min: r2(min), max: r2(max), proposto }
  })
  const fuori = new Set(p.privata!.righe.filter((x) => x.fuori140).map((x) => x.id))
  const lordo = righe.reduce((s, x) => s + (fuori.has(x.id) ? 0 : x.importo ?? 0), 0), compenso = r2(lordo * (1 - (p.scontoPct ?? 0) / 100))
  const min = r2(opere.reduce((s, o) => s + o.min, 0)), max = r2(opere.reduce((s, o) => s + o.max, 0))
  return { opere, min, max, compenso, esito: !(max > 0) || !(compenso > 0) ? null : compenso < min ? 'sotto' : compenso > max ? 'sopra' : 'dentro' }
}

/** Il conto di una parcella privata, nella stessa forma delle altre: totale = compenso + spese − sconto, oltre cassa e IVA. */
export function esitoPrivata(p: Parcella, valuta: Valuta): EsitoCorr & { privato: EsitoPrivato } {
  const x = p.privata ?? nuovaPrivata(), righe = x.righe.map((r) => rigaEsito(r, p, valuta))
  const compenso = r2(righe.reduce((s, r) => s + (r.importo ?? 0), 0))
  const scontoPct = p.scontoPct ?? 0, sconto = r2(compenso * scontoPct / 100)
  const spese = x.speseImporto != null ? r2(x.speseImporto) : r2(compenso * (p.spesePct ?? 0) / 100)
  const totale = r2(compenso - sconto + spese)
  const cassa = r2(totale * (p.cassaPct ?? 4) / 100), iva = r2((totale + cassa) * (p.ivaPct ?? 22) / 100), lordo = r2(totale + cassa + iva)
  const ritenuta = r2(totale * (x.ritenutaPct ?? 0) / 100)
  const confronto = confronta(p, righe)
  const avvisi = righe.flatMap((r) => (r.avviso ? [r.avviso] : []))
  if (x.equo === 'si' && confronto?.esito === 'sotto') avvisi.push(`il compenso è sotto il minimo dei parametri del D.M. 140/2012 (${eur(confronto.min)}): con questo cliente il patto può essere nullo (L. 49/2023 art. 3)`)
  return {
    opere: [], righe: [], perFase: [], compenso, bim: 0, spesePct: x.speseImporto != null ? 0 : p.spesePct ?? 0, spese, scontoPct, sconto, totale, totaleOpere: 0, avvisi,
    privato: { righe, cassa, iva, lordo, ritenuta, netto: r2(lordo - ritenuta), confronto },
  }
}

const eOggetto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
/** Arrivata da fuori: ha la forma giusta? */
export const privataValida = (x: unknown): boolean => eOggetto(x) && Array.isArray(x.righe)
  && x.righe.every((r) => eOggetto(r) && typeof r.id === 'string' && typeof r.descrizione === 'string' && MODI_RIGA.some((m) => m.id === r.modo))
  && (x.confronto === undefined || (eOggetto(x.confronto) && Array.isArray(x.confronto.opere) && x.confronto.opere.every((o) => eOggetto(o) && typeof o.id === 'string' && typeof o.tipo === 'string')
    && Array.isArray(x.confronto.prestazioni) && x.confronto.prestazioni.every((o) => eOggetto(o) && typeof o.codice === 'string')))
