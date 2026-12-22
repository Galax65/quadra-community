/**
 * ANALISI PREZZI — scomposizione di un prezzo unitario in manodopera, materiale,
 * noli e varie, con Spese Generali % e Utile d'Impresa % (schema standard dei
 * capitolati di lavori pubblici: costo diretto → +SG% → subtotale → +UI% →
 * prezzo unitario). Le righe si pescano dalla STESSA ricerca prezzario del
 * resto di Computo (ogni prezzario regionale ha già un capitolo di tariffe orarie
 * manodopera, es. Veneto "RU" — nessuna fonte dati nuova) oppure sono custom.
 *
 * Modulo PURO (nessun DOM), condiviso accanto a `cart-item.ts`/`libreria.ts`.
 */

export type AnalisiRigaTipo = 'manodopera' | 'materiale' | 'nolo' | 'varie'

export interface AnalisiRiga {
  tipo: AnalisiRigaTipo
  descrizione: string
  um: string
  quantita: number
  prezzoUnitario: number
  /**
   * L'incidenza della manodopera compresa nel prezzo della riga, % (di un'opera compiuta:
   * la dà il prezzario). Una riga di manodopera è manodopera per intero, e non ne ha bisogno.
   */
  incMdo?: number
  /** presente solo se la riga è stata pescata da un prezzario reale (tracciabilità). */
  fonte?: { codice: string; regione: string; anno: string }
  /**
   * I PREVENTIVI del materiale (o del nolo, della lavorazione) che il prezzario non ha:
   * l'indagine di mercato da cui viene il prezzo. Il prezzo della riga resta
   * `prezzoUnitario`: di solito quello del preventivo più basso.
   */
  preventivi?: PreventivoMateriale[]
  /**
   * Il prezzo è da verificare, e perché (es. trascritto dall'assistente IA da un
   * preventivo o da una scheda tecnica): si toglie quando lo si è confrontato col documento.
   */
  daVerificare?: string
}

/** Un preventivo per un prezzo elementare: la ditta, il documento, il prezzo unitario. */
export interface PreventivoMateriale {
  ditta: string
  numero?: string
  /** gg/mm/aaaa */
  data?: string
  prezzo: number
  /** Il file del preventivo (nome), se è nella cartella del lavoro. */
  file?: string
}

/** Il preventivo da cui viene il prezzo della riga (quello con lo stesso prezzo), se c'è. */
export function preventivoUsato(r: Pick<AnalisiRiga, 'preventivi' | 'prezzoUnitario'>): PreventivoMateriale | undefined {
  return r.preventivi?.find((p) => Math.abs(p.prezzo - r.prezzoUnitario) < 0.005)
}

/** Un preventivo in una riga: «Edil Fantasia srl, n. 12 del 01/12/2026». */
export const testoPreventivo = (p: PreventivoMateriale): string =>
  `${p.ditta}${p.numero ? `, n. ${p.numero}` : ''}${p.data ? ` del ${p.data}` : ''}`

/**
 * Da dove viene il prezzo di una riga, in una riga: il codice del prezzario, o il
 * preventivo (con quanti ce n'erano). Vuoto se il prezzo è scritto a mano.
 */
export function fonteDellaRiga(r: Pick<AnalisiRiga, 'fonte' | 'preventivi' | 'prezzoUnitario'>): string {
  if (r.fonte) return `${r.fonte.codice} · ${r.fonte.regione} ${r.fonte.anno}`.trim()
  const n = r.preventivi?.length ?? 0
  if (!n) return ''
  const u = preventivoUsato(r)
  const piuBasso = Math.min(...r.preventivi!.map((p) => p.prezzo))
  return u
    ? `preventivo ${testoPreventivo(u)}${n > 1 ? ` (${Math.abs(u.prezzo - piuBasso) < 0.005 ? 'il più basso' : 'scelto'} di ${n})` : ''}`
    : `${n} preventiv${n === 1 ? 'o' : 'i'}, prezzo scritto a mano`
}

export interface AnalisiPrezzi {
  /** id stabile (kebab), come VocePronta.id */
  id: string
  /** codice utente, es. "AP01" */
  codice: string
  descrizioneBreve: string
  descrizioneEstesa?: string
  /** unità di misura del prezzo unitario finale (es. "mq", "cad") */
  um: string
  /** opzionale: FK a FRASARIO, per ricalcolare la descrizione col motore componi.ts */
  famigliaId?: string
  righe: AnalisiRiga[]
  /**
   * Oneri accessori % sul costo diretto, prima delle spese generali (come in PriMus:
   * «Oneri Accessori 3%»). Facoltativi: senza, 0.
   */
  oneriAccessoriPct?: number
  /** Spese Generali %, default 15 — editabile per singola analisi. */
  speseGeneraliPct: number
  /** Utile d'Impresa %, default 10 — editabile per singola analisi. */
  utileImpresaPct: number
  /**
   * Quantità a cui si riferisce l'analisi (default 1): si analizzano per esempio 10 m² o
   * 100 m e il prezzo unitario è il totale diviso per questa quantità.
   */
  quantitaRiferimento?: number
  /** Arrotondamento del prezzo unitario (default 0,01 €; es. 0,05 o 1). */
  arrotondamento?: number
  note?: string
}

export interface AnalisiTotali {
  totManodopera: number
  /** La manodopera compresa nel prezzo delle altre righe (opere compiute, noli con operatore). */
  manodoperaCompresa: number
  totMateriali: number
  totNoli: number
  totVarie: number
  costoDiretto: number
  /** Oneri accessori sul costo diretto (0 se l'analisi non li ha). */
  oneriAccessori: number
  speseGenerali: number
  subtotale: number
  utileImpresa: number
  /** Importo complessivo dell'analisi (per la quantità di riferimento). */
  totaleAnalisi: number
  /** Quantità di riferimento usata (≥ 0,0001; default 1). */
  quantitaRiferimento: number
  /** Totale ÷ quantità di riferimento, arrotondato (default al centesimo). */
  prezzoUnitario: number
}

export const DEFAULT_SPESE_GENERALI_PCT = 15
export const DEFAULT_UTILE_IMPRESA_PCT = 10

const round2 = (n: number): number => { const x = Math.abs(n) * 100; return Math.sign(n) * Math.round(Number(x.toPrecision(15))) / 100 }

const importoRiga = (r: AnalisiRiga): number => (r.quantita || 0) * (r.prezzoUnitario || 0)

const sommaTipo = (righe: AnalisiRiga[], tipo: AnalisiRigaTipo): number =>
  righe.filter((r) => r.tipo === tipo).reduce((s, r) => s + importoRiga(r), 0)

/**
 * Calcolo puro: costo diretto = Σ(quantità×prezzoUnitario) di tutte le righe;
 * eventuali oneri accessori % sul costo diretto; Spese Generali % sul costo diretto
 * più gli oneri accessori; Utile d'Impresa % sul subtotale
 * (costo diretto + SG) — schema standard dei capitolati di lavori pubblici.
 */
export function calcolaAnalisi(a: AnalisiPrezzi): AnalisiTotali {
  const righe = a.righe || []
  const totManodopera = sommaTipo(righe, 'manodopera')
  const manodoperaCompresa = righe.filter((r) => r.tipo !== 'manodopera').reduce((s, r) => s + importoRiga(r) * (r.incMdo || 0) / 100, 0)
  const totMateriali = sommaTipo(righe, 'materiale')
  const totNoli = sommaTipo(righe, 'nolo')
  const totVarie = sommaTipo(righe, 'varie')
  const costoDiretto = totManodopera + totMateriali + totNoli + totVarie
  const oneriAccessori = costoDiretto * ((a.oneriAccessoriPct || 0) / 100)
  const speseGenerali = (costoDiretto + oneriAccessori) * ((a.speseGeneraliPct || 0) / 100)
  const subtotale = costoDiretto + oneriAccessori + speseGenerali
  const utileImpresa = subtotale * ((a.utileImpresaPct || 0) / 100)
  const totaleAnalisi = round2(subtotale + utileImpresa)
  const qRif = a.quantitaRiferimento && a.quantitaRiferimento > 0 ? a.quantitaRiferimento : 1
  const passo = a.arrotondamento && a.arrotondamento > 0 ? a.arrotondamento : 0.01
  const prezzoUnitario = round2(Math.round((subtotale + utileImpresa) / qRif / passo + 1e-9) * passo)
  return {
    totManodopera: round2(totManodopera),
    manodoperaCompresa: round2(manodoperaCompresa),
    totMateriali: round2(totMateriali),
    totNoli: round2(totNoli),
    totVarie: round2(totVarie),
    costoDiretto: round2(costoDiretto),
    oneriAccessori: round2(oneriAccessori),
    speseGenerali: round2(speseGenerali),
    subtotale: round2(subtotale),
    utileImpresa: round2(utileImpresa),
    totaleAnalisi,
    quantitaRiferimento: qRif,
    prezzoUnitario,
  }
}

/** Incidenza % della manodopera sul prezzo unitario finale (le righe di manodopera e la quota compresa nelle altre) — dato richiesto nei nuovi prezzi. */
export const incidenzaManodopera = (t: AnalisiTotali): number => {
  const tot = t.totaleAnalisi ?? t.prezzoUnitario
  return tot > 0 ? round2(((t.totManodopera + (t.manodoperaCompresa || 0)) / tot) * 100) : 0
}

/**
 * Aggiorna i prezzi elementari delle righe con fonte (codice di prezzario) dalle righe dei
 * prezzari caricati, preferendo l'anno più recente. Ritorna le righe cambiate.
 */
export function aggiornaRigheDaListino(a: AnalisiPrezzi, righe: { codice?: string; prezzo?: number; ru?: number; regione?: string; anno?: string | number }[]): { indice: number; da: number; a: number }[] {
  const perCodice = new Map<string, { prezzo: number; ru?: number; regione?: string; anno?: string | number }>()
  for (const r of righe) {
    const c = String(r.codice ?? '').trim(); if (!c || !(r.prezzo! > 0)) continue
    const p = perCodice.get(c)
    if (!p || Number(r.anno ?? 0) > Number(p.anno ?? 0)) perCodice.set(c, { prezzo: r.prezzo!, ru: r.ru, regione: r.regione, anno: r.anno })
  }
  const out: { indice: number; da: number; a: number }[] = []
  ;(a.righe || []).forEach((r, i) => {
    const n = r.fonte?.codice ? perCodice.get(r.fonte.codice.trim()) : undefined
    if (!n || Math.abs(n.prezzo - (r.prezzoUnitario || 0)) < 0.0005) return
    out.push({ indice: i, da: r.prezzoUnitario || 0, a: n.prezzo })
    r.prezzoUnitario = n.prezzo
    if (n.ru) r.incMdo = n.ru
    r.fonte = { codice: r.fonte!.codice, regione: n.regione ?? r.fonte!.regione, anno: String(n.anno ?? r.fonte!.anno) }
  })
  return out
}
