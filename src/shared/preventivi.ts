/**
 * I PREVENTIVI DELLE IMPRESE, DA FILE. Nei lavori privati si chiedono offerte a
 * tre-cinque ditte e arrivano preventivi con il prezzo di ogni lavorazione:
 * un foglio Excel o CSV (spesso la nostra lista delle lavorazioni compilata,
 * a volte un elenco loro). Qui:
 *  - `leggiPreventivo`: dalle righe del foglio alle righe del preventivo,
 *    riconoscendo le colonne dalle intestazioni (codice, descrizione, U.M.,
 *    quantità, prezzo unitario, importo);
 *  - `abbinaPreventivo`: ogni voce del computo trova la sua riga, prima per
 *    CODICE, poi per SOMIGLIANZA della descrizione (da controllare: si dice
 *    quanto è simile). Le righe che restano sono lavorazioni in più dell'impresa,
 *    le voci senza riga sono prezzi mancanti.
 * Il confronto si fa sempre sulle quantità del computo, uguali per tutti:
 * l'importo che l'impresa ha scritto si conserva e si confronta, non si usa.
 * Modulo puro: niente DOM.
 */
import type { VoceComputo } from './xpwe/xpwe'

export interface RigaPreventivo {
  codice?: string
  descrizione: string
  um?: string
  quantita?: number
  /** Prezzo unitario (se il foglio ha solo l'importo, importo / quantità). */
  prezzo?: number
  importo?: number
  /** Riga del foglio (1 = prima), per ritrovarla. */
  riga: number
}

export interface Abbinamento {
  codice: string
  descrizioneVoce: string
  riga: RigaPreventivo
  modo: 'codice' | 'descrizione'
  /** 0…1: quanto si somigliano le descrizioni (1 con il codice). */
  somiglianza: number
}

export interface EsitoAbbinamento {
  /** Codice d'articolo → prezzo unitario offerto. */
  prezzi: Record<string, number>
  abbinate: Abbinamento[]
  /** Codici delle voci (soggette a ribasso) senza riga nel preventivo. */
  mancanti: string[]
  /** Righe del preventivo non abbinate: lavorazioni in più proposte dall'impresa. */
  extra: RigaPreventivo[]
  /** Somma degli importi scritti nel preventivo (se ci sono). */
  importoDichiarato: number | null
}

const norm = (s: unknown): string => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')
const normCodice = (s: unknown): string => String(s ?? '').toUpperCase().replace(/[\s._\-/]+/g, '')

/** Numero all'italiana o all'inglese: «1.234,56», «1234.56», «€ 12,5». */
export function numeroCella(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined
  const s = String(v ?? '').replace(/[€\s]/g, '')
  if (!s || !/\d/.test(s)) return undefined
  const t = /,\d{1,}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  const n = Number(t)
  return Number.isFinite(n) ? n : undefined
}

const ALIAS: Record<keyof Omit<RigaPreventivo, 'riga'>, string[]> = {
  codice: ['codice', 'cod', 'codicevoce', 'codicearticolo', 'tariffa', 'art', 'articolo', 'nart', 'voce', 'rif'],
  descrizione: ['descrizione', 'designazione', 'designazionedeilavori', 'lavorazione', 'lavorazioni', 'descrizionelavori', 'oggetto', 'denominazione', 'descrizionebreve'],
  um: ['um', 'udm', 'unitadimisura', 'unitamisura', 'umisura', 'unita'],
  quantita: ['quantita', 'qta', 'qt', 'quant', 'quantitaa', 'q'],
  prezzo: ['prezzounitario', 'prezzo', 'pu', 'prezzounit', 'prezzounitarioofferto', 'prezzoofferto', 'prezzounitarioeuro', 'euroun', 'unitario'],
  importo: ['importo', 'totale', 'importototale', 'importoeuro', 'totaleeuro', 'prezzototale'],
}

/** Trova la riga d'intestazione e le colonne: almeno una descrizione e un prezzo (o importo). */
function intestazione(griglia: unknown[][]): { riga: number; col: Partial<Record<keyof typeof ALIAS, number>> } | null {
  for (let r = 0; r < Math.min(griglia.length, 40); r++) {
    const celle = (griglia[r] || []).map(norm)
    const col: Partial<Record<keyof typeof ALIAS, number>> = {}
    for (const campo of Object.keys(ALIAS) as (keyof typeof ALIAS)[]) {
      // prima l'alias esatto, poi quello contenuto (es. «prezzo unitario €» → prezzounitarioeuro)
      let i = celle.findIndex((c) => ALIAS[campo].includes(c))
      if (i < 0) i = celle.findIndex((c, j) => c.length > 1 && !Object.values(col).includes(j) && ALIAS[campo].some((a) => a.length > 2 && c.startsWith(a)))
      if (i >= 0 && !Object.values(col).includes(i)) col[campo] = i
    }
    if (col.descrizione != null && (col.prezzo != null || col.importo != null)) return { riga: r, col }
  }
  return null
}

/** Le righe del preventivo, dal foglio (righe × celle, come le dà XLSX `sheet_to_json` con header:1). */
export function leggiPreventivo(griglia: unknown[][]): RigaPreventivo[] {
  const h = intestazione(griglia)
  if (!h) throw new Error('Nel foglio non trovo le colonne: servono almeno «Descrizione» e «Prezzo» (o «Importo»)')
  const out: RigaPreventivo[] = []
  for (let r = h.riga + 1; r < griglia.length; r++) {
    const c = griglia[r] || []
    const cella = (k: keyof typeof ALIAS): unknown => (h.col[k] != null ? c[h.col[k]!] : undefined)
    const descrizione = String(cella('descrizione') ?? '').replace(/\s+/g, ' ').trim()
    const quantita = numeroCella(cella('quantita'))
    let prezzo = numeroCella(cella('prezzo'))
    const importo = numeroCella(cella('importo'))
    if (prezzo == null && importo != null && quantita) prezzo = Math.round((importo / quantita) * 100) / 100
    const codice = String(cella('codice') ?? '').trim()
    // righe di titolo, subtotali e vuote: senza prezzo non sono lavorazioni
    if (!descrizione && !codice) continue
    if (prezzo == null) continue
    if (/^(totale|subtotale|sommano|importo|iva|totale generale)\b/i.test(descrizione) && !codice) continue
    out.push({
      ...(codice ? { codice } : {}), descrizione: descrizione || codice,
      ...(cella('um') != null && String(cella('um')).trim() ? { um: String(cella('um')).trim() } : {}),
      ...(quantita != null ? { quantita } : {}), prezzo, ...(importo != null ? { importo } : {}), riga: r + 1,
    })
  }
  if (!out.length) throw new Error('Il foglio non ha righe con un prezzo')
  return out
}

const PAROLE_VUOTE = new Set(['di', 'del', 'della', 'dei', 'delle', 'in', 'con', 'per', 'e', 'a', 'da', 'il', 'la', 'lo', 'le', 'gli', 'un', 'una', 'su', 'al', 'alla', 'compreso', 'compresi', 'ogni', 'onere'])
const parole = (s: string): Set<string> => new Set(
  String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !PAROLE_VUOTE.has(w)).map((w) => w.slice(0, 7)),
)
/** Somiglianza di Dice tra le parole (radici di 7 lettere) di due descrizioni. */
export function somiglianza(a: string, b: string): number {
  const A = parole(a), B = parole(b)
  if (!A.size || !B.size) return 0
  let comuni = 0
  for (const w of A) if (B.has(w)) comuni++
  return (2 * comuni) / (A.size + B.size)
}
/** L'unità di misura nella forma canonica: mc = m³ = m3, mq = m² = m2, ml = m, cad = n. = nr = pz… */
export function umCanonica(u?: string): string {
  const x = String(u ?? '').toLowerCase().replace(/³/g, '3').replace(/²/g, '2').replace(/[\s.]/g, '')
  const MAPPA: Record<string, string> = {
    mc: 'm3', m3: 'm3', metricubi: 'm3', mq: 'm2', m2: 'm2', metriquadri: 'm2', ml: 'm', m: 'm', mlin: 'm', metri: 'm',
    cad: 'n', cadauno: 'n', n: 'n', nr: 'n', num: 'n', pz: 'n', pezzi: 'n', corpo: 'corpo', acorpo: 'corpo', ac: 'corpo',
    kg: 'kg', q: 'q', ql: 'q', t: 't', ton: 't', h: 'h', ora: 'h', ore: 'h', l: 'l', lt: 'l', litri: 'l',
  }
  return MAPPA[x] ?? x
}
const umUguale = (a?: string, b?: string): boolean => !a || !b || umCanonica(a) === umCanonica(b)

/** Soglia sotto la quale una descrizione non si abbina: meglio un prezzo mancante che uno sbagliato. */
export const SOGLIA_SOMIGLIANZA = 0.45

/** Abbina le righe del preventivo alle voci soggette a ribasso del computo (una riga per codice d'articolo). */
export function abbinaPreventivo(righe: RigaPreventivo[], voci: VoceComputo[]): EsitoAbbinamento {
  // un articolo compare in più voci: si abbina una volta, per codice
  const articoli = new Map<string, VoceComputo>()
  for (const v of voci) if (!v.sicurezza && !articoli.has(v.codice)) articoli.set(v.codice, v)
  const libere = new Set(righe)
  const prezzi: Record<string, number> = {}
  const abbinate: Abbinamento[] = []
  // 1) per codice
  const perCodice = new Map<string, RigaPreventivo>()
  for (const r of righe) if (r.codice && !perCodice.has(normCodice(r.codice))) perCodice.set(normCodice(r.codice), r)
  for (const [codice, v] of articoli) {
    const r = perCodice.get(normCodice(codice))
    if (r && libere.has(r) && r.prezzo != null) {
      libere.delete(r); prezzi[codice] = r.prezzo
      abbinate.push({ codice, descrizioneVoce: v.desc_short || v.declaratoria || codice, riga: r, modo: 'codice', somiglianza: 1 })
    }
  }
  // 2) per descrizione: le coppie più simili per prime, ognuna usata una volta
  const coppie: { codice: string; v: VoceComputo; r: RigaPreventivo; s: number }[] = []
  for (const [codice, v] of articoli) {
    if (codice in prezzi) continue
    const testo = `${v.desc_short || ''} ${v.declaratoria || ''}`
    for (const r of libere) {
      if (!umUguale(v.um, r.um)) continue
      const s = Math.max(somiglianza(v.desc_short || '', r.descrizione), somiglianza(testo, r.descrizione))
      if (s >= SOGLIA_SOMIGLIANZA) coppie.push({ codice, v, r, s })
    }
  }
  coppie.sort((a, b) => b.s - a.s)
  for (const c of coppie) {
    if (c.codice in prezzi || !libere.has(c.r) || c.r.prezzo == null) continue
    libere.delete(c.r); prezzi[c.codice] = c.r.prezzo
    abbinate.push({ codice: c.codice, descrizioneVoce: c.v.desc_short || c.v.declaratoria || c.codice, riga: c.r, modo: 'descrizione', somiglianza: Math.round(c.s * 100) / 100 })
  }
  const conImporto = righe.filter((r) => r.importo != null)
  return {
    prezzi,
    abbinate,
    mancanti: [...articoli.keys()].filter((c) => !(c in prezzi)),
    extra: righe.filter((r) => libere.has(r)),
    importoDichiarato: conImporto.length ? Math.round(conImporto.reduce((s, r) => s + (r.importo || 0), 0) * 100) / 100 : null,
  }
}

/** Il nome dell'impresa dal nome del file: «Preventivo_Rossi_Costruzioni.xlsx» → «Rossi Costruzioni». */
export function nomeDaFile(nome: string): string {
  return nome.replace(/\.[^.]+$/, '').replace(/[-_.]+/g, ' ').replace(/\b(preventivo|offerta|computo|lista|lavorazioni|rev\s*\d*)\b/gi, '').replace(/\s+/g, ' ').trim() || 'Preventivo'
}

/* ── La lista da compilare, in Excel ─────────────────────────────────────── */

export interface IntestazioneLista { oggetto?: string; committente?: string; comune?: string; data?: string }

/** Una cella con una formula (SheetJS la scrive come formula, Excel la calcola). */
type Cella = string | number | null | { t: 'n'; f: string; z?: string }

/**
 * LA LISTA DELLE LAVORAZIONI DA COMPILARE, in Excel: quello che si manda alle
 * imprese perché scrivano i loro prezzi. Una riga per ARTICOLO (codice), con la
 * quantità complessiva del computo, il prezzo unitario vuoto, l'importo e il
 * totale già in formula. La sicurezza sta sotto, a importo fisso: non si offre.
 * Le intestazioni sono quelle che `leggiPreventivo` riconosce: il file compilato
 * rientra in Quadra e si abbina per codice, senza incertezze.
 */
export function listaDaCompilareAOA(voci: VoceComputo[], t: IntestazioneLista = {}): { aoa: Cella[][]; colonne: number[]; rigaIntestazione: number } {
  const perCodice = new Map<string, { v: VoceComputo; qta: number }>()
  const qtaDi = (v: VoceComputo): number => v.misurazioni?.length ? v.misurazioni.reduce((s, m) => s + (m.quantita || 0), 0) : (v.qty ?? 0)
  for (const v of voci) {
    if (v.sicurezza) continue
    const x = perCodice.get(v.codice)
    if (x) x.qta += qtaDi(v); else perCodice.set(v.codice, { v, qta: qtaDi(v) })
  }
  const aoa: Cella[][] = [
    ['LISTA DELLE LAVORAZIONI — PREVENTIVO'],
    [`Lavori: ${t.oggetto || ''}`],
    [`Committente: ${t.committente || ''}${t.comune ? ` — ${t.comune}` : ''}`],
    ['Impresa offerente:', '', '', 'Data:', ''],
    ['Compilare SOLO la colonna «Prezzo unitario» (euro, IVA esclusa). Non modificare codici, quantità e righe: il file si rilegge così com\'è.'],
    [],
    ['N.', 'Codice', 'Descrizione', 'U.M.', 'Quantità', 'Prezzo unitario', 'Importo'],
  ]
  const rigaIntestazione = aoa.length - 1
  const prima = aoa.length + 1 // riga Excel (1-based) della prima lavorazione
  let n = 0
  for (const [codice, { v, qta }] of perCodice) {
    n++
    const r = aoa.length + 1
    aoa.push([n, codice, (v.declaratoria || v.desc_short || codice).replace(/\s+/g, ' ').trim(), v.um || '', Math.round(qta * 100) / 100, null, { t: 'n', f: `IF(F${r}="","",E${r}*F${r})`, z: '#,##0.00' }])
  }
  const ultima = aoa.length
  aoa.push([])
  aoa.push(['', '', 'TOTALE LAVORI OFFERTO (IVA esclusa)', '', '', '', { t: 'n', f: `SUM(G${prima}:G${ultima})`, z: '#,##0.00' }])
  const sic = voci.filter((v) => v.sicurezza)
  if (sic.length) {
    const imp = Math.round(sic.reduce((s, v) => s + qtaDi(v) * (v.prezzo ?? 0), 0) * 100) / 100
    aoa.push(['', '', `Oneri della sicurezza, non soggetti a offerta: euro ${imp.toFixed(2).replace('.', ',')}`])
  }
  aoa.push([])
  aoa.push(['', '', `Data ${t.data || '____________'}          Timbro e firma dell'impresa ______________________________`])
  return { aoa, colonne: [5, 14, 70, 7, 11, 15, 15], rigaIntestazione }
}

/** L'impresa scritta nel foglio («Impresa offerente: Rossi srl»), se c'è. */
export function offerenteDalFoglio(griglia: unknown[][]): string | null {
  for (const riga of griglia.slice(0, 15)) {
    const celle = (riga || []).map((c) => String(c ?? '').trim())
    const i = celle.findIndex((c) => /^(impresa|ditta)(\s+offerente)?\s*:?/i.test(c))
    if (i < 0) continue
    const dopo = celle[i].replace(/^(impresa|ditta)(\s+offerente)?\s*:?\s*/i, '').trim() || celle.slice(i + 1).find((c) => c && !/^data\s*:?$/i.test(c))
    if (dopo) return dopo
  }
  return null
}
