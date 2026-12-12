/**
 * GLI INDICI DELLA REVISIONE DEI PREZZI, MESE PER MESE (art. 60 e All. II.2-bis
 * D.Lgs. 36/2023, Tab. B).
 *
 * Il DL scrive una volta la tabella degli indici sintetici revisionali (quelli
 * pubblicati, mese per mese), e Quadra ne ricava:
 *  - ISmo: l'indice del mese di aggiudicazione (punto 2 lett. e);
 *  - ISpx di ogni SAL: «il valore più aggiornato dell'indice rispetto al periodo
 *    di maturazione del SAL» (punto 2 lett. c); per un SAL di più mesi, la media
 *    degli indici più aggiornati dei mesi del periodo (punto 6 lett. b).
 * Per un mese il cui indice non è ancora uscito vale il più recente prima di
 * quello. Niente indici inventati: senza tabella, l'indice si scrive a mano.
 *
 * PURO.
 */

/** Gli indici per mese: chiave «aaaa-mm». */
export type IndiciMensili = Record<string, number>

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']
const due = (n: number): string => String(n).padStart(2, '0')

/** Il mese «aaaa-mm» di una data gg/mm/aaaa o di un mese mm/aaaa; null se non si legge. */
export function meseDi(t: string | undefined | null): string | null {
  const s = String(t ?? '').trim()
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s)
  if (m) return Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${m[3]}-${due(Number(m[2]))}` : null
  m = /^(\d{1,2})[/.-](\d{4})$/.exec(s)
  if (m) return Number(m[1]) >= 1 && Number(m[1]) <= 12 ? `${m[2]}-${due(Number(m[1]))}` : null
  m = /^(\d{4})-(\d{1,2})$/.exec(s)
  if (m) return Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${m[1]}-${due(Number(m[2]))}` : null
  m = /^([a-zà]+)\s+(\d{4})$/i.exec(s)
  if (m) { const i = MESI.findIndex((x) => x.startsWith(m![1].toLowerCase().slice(0, 3))); return i >= 0 ? `${m[2]}-${due(i + 1)}` : null }
  return null
}

/** Il mese in parole: «marzo 2026». */
export const meseInParole = (k: string): string => { const [a, m] = k.split('-'); return `${MESI[Number(m) - 1] ?? m} ${a}` }

/** Il giorno dopo di una data gg/mm/aaaa (il periodo di un SAL comincia il giorno dopo quello di prima). */
function giornoDopo(t: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t.trim()); if (!m) return null
  const d = new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]) + 1))
  return `${due(d.getUTCDate())}/${due(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`
}

/** I mesi da `da` ad `a` compresi (chiavi «aaaa-mm»). */
export function mesiFra(da: string, a: string): string[] {
  const out: string[] = []
  let [y, m] = da.split('-').map(Number)
  const [ya, ma] = a.split('-').map(Number)
  while ((y < ya || (y === ya && m <= ma)) && out.length < 240) { out.push(`${y}-${due(m)}`); m++; if (m > 12) { m = 1; y++ } }
  return out
}

/** L'indice di un mese: il suo, o il più recente prima (non ancora pubblicato). */
export function indiceDelMese(t: IndiciMensili, mese: string): { mese: string; valore: number } | null {
  if (t[mese] != null && Number.isFinite(t[mese])) return { mese, valore: t[mese] }
  const prima = Object.keys(t).filter((k) => k < mese && Number.isFinite(t[k])).sort()
  const k = prima[prima.length - 1]
  return k ? { mese: k, valore: t[k] } : null
}

export interface IndicePeriodo {
  /** L'ISpx: l'indice del mese, o la media dei mesi del periodo (4 decimali). */
  valore: number
  /** Mese per mese: quello del periodo, quello di cui si è preso l'indice, il valore. */
  mesi: { mese: string; usato: string; valore: number }[]
}

/**
 * L'ISpx di un SAL dalla tabella: il periodo va dal giorno dopo il SAL di prima
 * (per il primo, dalla consegna dei lavori) alla data del SAL. Senza un inizio
 * noto, vale il mese del SAL. null se la tabella non ha indici fino a lì.
 */
export function indicePeriodo(t: IndiciMensili | undefined, dataSal: string, inizio?: string | null): IndicePeriodo | null {
  if (!t || !Object.keys(t).length) return null
  const fine = meseDi(dataSal); if (!fine) return null
  const da = (inizio && meseDi(giornoDopo(inizio) ?? inizio)) || fine
  const mesi: IndicePeriodo['mesi'] = []
  for (const k of mesiFra(da <= fine ? da : fine, fine)) {
    const x = indiceDelMese(t, k)
    if (!x) return null
    mesi.push({ mese: k, usato: x.mese, valore: x.valore })
  }
  if (!mesi.length) return null
  const media = mesi.reduce((s, x) => s + x.valore, 0) / mesi.length
  return { valore: Math.round(media * 1e4) / 1e4, mesi }
}

/**
 * Gli indici da un testo (incollato, o un CSV/Excel salvato come testo): una
 * riga per mese, col mese («03/2026», «2026-03», «marzo 2026») e il valore
 * («104,7»). Le righe che non si leggono si contano, non si inventano.
 */
export function leggiIndici(testo: string): { indici: IndiciMensili; scartate: number } {
  const indici: IndiciMensili = {}
  let scartate = 0
  for (const riga of String(testo).split(/\r?\n/)) {
    const r = riga.trim(); if (!r) continue
    let celle = r.split(/\t|;/).map((x) => x.trim()).filter(Boolean)
    if (celle.length === 1) {
      // «2026-03,104.7» (CSV all'inglese) o «03/2026 104,7» (spazi): il valore è l'ultimo pezzo
      const m = /^(.+?)\s+([\d.,]+)$/.exec(r) || /^(.+?),(\d+(?:\.\d+)?)$/.exec(r)
      if (m) celle = [m[1].trim(), m[2]]
    }
    // il mese: la prima cella che si legge come mese; il valore: l'ultima cella numerica
    const mese = celle.map(meseDi).find(Boolean)
    const num = [...celle].reverse().map((x) => x.replace(/\s/g, '')).find((x) => /^\d+(,\d+)?$|^\d{1,3}(\.\d{3})+,\d+$|^\d+(\.\d+)?$/.test(x) && !meseDi(x))
    const valore = num == null ? NaN : Number(num.includes(',') ? num.replace(/\./g, '').replace(',', '.') : num)
    if (mese && Number.isFinite(valore) && valore > 0) indici[mese] = valore
    else scartate++
  }
  return { indici, scartate }
}

/** Gli indici in testo, per scriverli e correggerli: «03/2026  104,7», in ordine. */
export const indiciInTesto = (t: IndiciMensili | undefined): string =>
  Object.keys(t || {}).sort().map((k) => { const [a, m] = k.split('-'); return `${m}/${a}\t${String(t![k]).replace('.', ',')}` }).join('\n')

/** Un avanzamento, per quel che serve qui. */
interface AvanzamentoIndice { id: string; tipo: string; ordine: number; data: string; indiceRevisione?: number }

/**
 * L'ISpx di ogni SAL: quello scritto nei dati del SAL, se c'è (prevale: il DL
 * può correggere); se no dalla tabella, sul periodo dal SAL di prima (o dalla
 * consegna dei lavori) alla data del SAL. Per avanzamento.
 */
export function indiciDeiSal(avanzamenti: AvanzamentoIndice[], tabella: IndiciMensili | undefined, dataConsegna?: string): Record<string, { valore: number; daTabella: boolean; periodo?: IndicePeriodo } | null> {
  const out: Record<string, { valore: number; daTabella: boolean; periodo?: IndicePeriodo } | null> = {}
  let prima: string | undefined = dataConsegna
  for (const a of [...avanzamenti].filter((x) => x.tipo !== 'cre').sort((x, y) => x.ordine - y.ordine)) {
    const p = indicePeriodo(tabella, a.data, prima)
    out[a.id] = a.indiceRevisione != null ? { valore: a.indiceRevisione, daTabella: false, ...(p ? { periodo: p } : {}) }
      : p ? { valore: p.valore, daTabella: true, periodo: p } : null
    prima = a.data || prima
  }
  return out
}

/** L'ISmo: quello scritto, se c'è; se no l'indice della tabella del mese di aggiudicazione. */
export function indiceBaseDi(d: { indiceBase?: number | null; meseAggiudicazione?: string; indiciMensili?: IndiciMensili }): { valore: number; daTabella: boolean } | null {
  if (d.indiceBase != null && Number.isFinite(d.indiceBase)) return { valore: d.indiceBase, daTabella: false }
  const m = meseDi(d.meseAggiudicazione)
  const v = m ? d.indiciMensili?.[m] : undefined
  return v != null && Number.isFinite(v) ? { valore: v, daTabella: true } : null
}
