/**
 * IL COMPUTO DA EXCEL: un computo metrico esportato in Excel da un altro
 * programma (o fatto a mano in un foglio) diventa voci, come un XPWE
 * (`VoceComputo`), con le categorie del computo.
 *
 * Tre strutture, riconosciute dall'intestazione:
 *  - A — l'export «a stampa» senza colonna U.M.: Nr., Tariffa, DESIGNAZIONE DEI
 *    LAVORI; la voce comincia dove Nr. è un numero e la Tariffa c'è, e si chiude
 *    sulla riga «SOMMANO <u.m.>» con quantità e prezzo;
 *  - B — come A, con la colonna U.M. sulla riga della voce;
 *  - tabella — una riga per voce: codice, descrizione, u.m., quantità, prezzo
 *    (e, se ci sono, categoria e importo). Il foglio fatto a mano.
 * Nelle strutture A e B le categorie vengono dalle righe «003 - Esterni» del
 * percorso, o dalle intestazioni indentate fuori dalle voci.
 *
 * Le misure non si leggono (negli export a stampa sono testo impaginato): la
 * voce entra con la sua quantità. Il decimale (virgola o punto) si deduce dai dati.
 *
 * Il riconoscimento delle strutture A e B viene da Open-E.Hub
 * (src/shared/xls-computo-import.ts, licenza MIT, Copyright (c) 2026 Davide
 * Bottura and contributors — vendor/licenses/MIT-Open-E.Hub.txt), adattato alle
 * voci di Quadra. Modulo PURO: riceve la griglia (righe × celle), la lettura del
 * file la fa la UI con SheetJS.
 */
import type { VoceComputo } from './xpwe'

const cella = (riga: unknown[] | undefined, i: number): string => (i < 0 ? '' : String(riga?.[i] ?? '').trim())
const grezza = (riga: unknown[] | undefined, i: number): string => (i < 0 ? '' : String(riga?.[i] ?? ''))

export type FormatoExcel = 'A' | 'B' | 'tabella'

export interface StrutturaExcel {
  formato: FormatoExcel
  /** La riga dell'intestazione (−1: non trovata, colonne di ripiego). */
  testata: number
  nr: number; cod: number; desc: number; um: number; qty: number; prezzo: number
  /** Solo nella tabella: categoria e importo, se ci sono. */
  cat: number; importo: number
  decimale: ',' | '.'
}

const RE = {
  tariffa: /tariff|codice\s*art|^art(icolo)?\.?$/i,
  codice: /^cod(ice)?\.?$|^cod\.?\s*art|^tariffa|^articolo$/i,
  designazione: /designaz/i,
  descrizione: /^descriz|designaz|^lavorazion/i,
  quantita: /quantit|^q\.?t[àa]\.?$/i,
  um: /^u\.?\s?m\.?$|unit[àa]\s*di\s*mis|^u\.?\s?d\.?\s?m\.?$/i,
  nr: /^n(r|um)?\.?(\s*ord\.?)?$/i,
  prezzo: /prezzo|unitari|^p\.?\s?u\.?$|euro\s*unit/i,
  importo: /^importo|^totale$|^tot\.?\s*euro/i,
  categoria: /categor|^capitolo|^wbs|^lavori$/i,
}

/** Riconosce la struttura dalle prime righe del foglio. */
export function strutturaExcel(griglia: unknown[][]): StrutturaExcel {
  for (let i = 0; i < Math.min(griglia.length, 25); i++) {
    const riga = (griglia[i] || []).map((c) => String(c ?? '').trim())
    const trova = (re: RegExp, da = 0): number => riga.findIndex((c, k) => k >= da && re.test(c))
    const des = trova(RE.designazione)
    const tar = trova(RE.tariffa)
    // A/B: l'export a stampa ha «Tariffa» e «DESIGNAZIONE»
    if (tar >= 0 && des >= 0) {
      const um = trova(RE.um), nr = trova(RE.nr), q = trova(RE.quantita)
      const qty = q >= 0 ? q : 5
      // il prezzo unitario è la colonna dopo la quantità (l'importo quella dopo ancora)
      const prezzo = qty + 1
      return { formato: um >= 0 ? 'B' : 'A', testata: i, nr: nr >= 0 ? nr : Math.max(0, tar - 1), cod: tar, desc: des, um, qty, prezzo, cat: -1, importo: -1, decimale: decimaleDi(griglia, qty, prezzo) }
    }
    // tabella: codice, descrizione, quantità e prezzo, una riga per voce
    const cod = trova(RE.codice), desc = trova(RE.descrizione), qty = trova(RE.quantita), prezzo = trova(RE.prezzo)
    if (desc >= 0 && qty >= 0 && prezzo >= 0) {
      return { formato: 'tabella', testata: i, nr: -1, cod, desc, um: trova(RE.um), qty, prezzo, cat: trova(RE.categoria), importo: trova(RE.importo), decimale: decimaleDi(griglia, qty, prezzo) }
    }
  }
  return { formato: 'A', testata: -1, nr: 1, cod: 2, desc: 3, um: -1, qty: 5, prezzo: 6, cat: -1, importo: -1, decimale: decimaleDi(griglia, 5, 6) }
}

/**
 * Un numero dal foglio: le celle numeriche restano numeri; il testo si legge
 * con il decimale del file (',' all'italiana: «1.234,56»; '.': «1,234.56»).
 */
export function numeroExcel(s: unknown, sep: ',' | '.' = ','): number {
  if (typeof s === 'number') return Number.isFinite(s) ? s : 0
  let t = String(s ?? '').replace(/[^\d,.-]/g, '')
  if (!t) return 0
  t = sep === '.' ? t.replace(/,/g, '') : t.replace(/\./g, '').replace(',', '.')
  const n = parseFloat(t)
  return Number.isFinite(n) ? n : 0
}

function decimaleDi(griglia: unknown[][], ...colonne: number[]): ',' | '.' {
  let virgola = 0, punto = 0
  for (const riga of griglia) for (const c of colonne) {
    const v = riga?.[c]
    if (typeof v === 'number' || v == null) continue
    const s = String(v).trim()
    if (!/\d/.test(s)) continue
    if (s.includes(',')) virgola++
    else if (/\.\d{1,2}(\D|$)/.test(s) && !/\.\d{3}(\D|$)/.test(s)) punto++
  }
  return punto > virgola ? '.' : ','
}

/** L'unità di misura da «SOMMANO m²» (o «SOMMANO 1 cad»). */
export function umDaSommano(d: string): string {
  const m = d.match(/SOMMANO\s+(.+)$/i)
  return m ? m[1]!.trim().replace(/^\d+([.,]\d+)?\s+/, '').trim() : ''
}

const RE_SOMMANO = /^\s*SOMMANO\b/i
const RE_PERCORSO = /^\d{2,3}\s*-\s*(.+)$/
const RE_SALTA = /^(LAVORI A MISURA|LAVORI IN ECONOMIA|LAVORI A CORPO|M\s*I\s*S\s*U\s*R\s*A\s*Z\s*I\s*O\s*N\s*I|RIPORTO|A RIPORTARE|TOTALE|IMPORTO)/i
const RADICE = /^(lavori a misura|lavori in economia|lavori a corpo|opere edili)$/i
const eNumero = (s: string): boolean => /^\d+$/.test(s.trim())
const rientro = (s: string): number => s.match(/^\s*/)?.[0].length ?? 0
const spazi = (s: string): string => s.replace(/\s+/g, ' ').trim()

/** Le voci del computo dal foglio, con la struttura riconosciuta. */
export function vociDaExcel(griglia: unknown[][]): { voci: VoceComputo[]; struttura: StrutturaExcel } {
  const S = strutturaExcel(griglia)
  return { voci: S.formato === 'tabella' ? daTabella(griglia, S) : daStampa(griglia, S), struttura: S }
}

function daTabella(g: unknown[][], S: StrutturaExcel): VoceComputo[] {
  const out: VoceComputo[] = []
  let categoria = ''
  for (let i = S.testata + 1; i < g.length; i++) {
    const r = g[i]
    const desc = spazi(cella(r, S.desc))
    const qtyC = r?.[S.qty], przC = r?.[S.prezzo]
    const haNumeri = String(qtyC ?? '').trim() !== '' || String(przC ?? '').trim() !== ''
    if (!desc) continue
    // una riga con la sola descrizione (senza quantità né prezzo) è un titolo: la categoria delle voci che seguono
    if (!haNumeri && !cella(r, S.cod)) { if (!RE_SALTA.test(desc)) categoria = desc; continue }
    if (RE_SALTA.test(desc)) continue
    const qty = numeroExcel(qtyC, S.decimale), prezzo = numeroExcel(przC, S.decimale)
    const cat = cella(r, S.cat) || categoria
    out.push({ codice: cella(r, S.cod), desc_short: desc, declaratoria: desc, um: cella(r, S.um), qty, prezzo, ...(cat ? { categoria: cat } : {}) })
  }
  return out
}

function daStampa(g: unknown[][], S: StrutturaExcel): VoceComputo[] {
  const out: VoceComputo[] = []
  const pila: { rientro: number; titolo: string }[] = []
  const percorsoPila = (): string => pila.map((x) => x.titolo).filter((t) => !RADICE.test(t)).join(' · ')
  let i = Math.max(0, S.testata + 1)
  while (i < g.length) {
    const r = g[i]
    const nr = cella(r, S.nr), cod = cella(r, S.cod)
    if (!eNumero(nr) && !cod) {
      const raw = grezza(r, S.desc), d = raw.trim()
      if (d && !RE_SOMMANO.test(d) && !RE_SALTA.test(d) && !RE_PERCORSO.test(d)) {
        const k = rientro(raw)
        while (pila.length && pila[pila.length - 1]!.rientro >= k) pila.pop()
        pila.push({ rientro: k, titolo: d })
      }
    }
    if (!(eNumero(nr) && cod)) { i++; continue }
    const breve = spazi(cella(r, S.desc))
    const umVoce = cella(r, S.um)
    let estesa = '', um = '', qty = 0, prezzo = 0
    const percorso: string[] = []
    i++
    while (i < g.length) {
      const x = g[i]
      const d = cella(x, S.desc)
      if (RE_SOMMANO.test(d)) { um = umVoce || umDaSommano(d); qty = numeroExcel(x?.[S.qty], S.decimale); prezzo = numeroExcel(x?.[S.prezzo], S.decimale); i++; break }
      if (eNumero(cella(x, S.nr)) && cella(x, S.cod)) break
      const p = d.match(RE_PERCORSO)
      if (p) { const t = p[1]!.trim(); if (!RADICE.test(t)) percorso.push(t) }
      else if (d && !RE_SALTA.test(d) && d.length > estesa.length) estesa = spazi(d)
      i++
    }
    if (!um && umVoce) um = umVoce
    const categoria = [...new Set(percorso)].join(' · ') || percorsoPila()
    const declaratoria = estesa && estesa !== breve ? estesa : breve
    out.push({ codice: cod, desc_short: breve, declaratoria, um, qty, prezzo, ...(categoria ? { categoria } : {}) })
  }
  return out
}
