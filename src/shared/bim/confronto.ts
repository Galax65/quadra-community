/**
 * IL CONFRONTO FRA DUE LETTURE DEL MODELLO, per GUID.
 *
 * A ogni lettura nuova (IFC o Archicad) Quadra dice che cosa è cambiato
 * rispetto a quella prima: elementi nuovi (da computare), spariti (le loro
 * righe nel computo resteranno senza modello), cambiati (quantità, strati,
 * nome, piano, stato, classificazione). Il computo non cambia da solo: lo
 * aggiorna «Aggiorna il computo dal modello», le novità si computano con le
 * regole o a mano.
 */
import { NOME_CATEGORIA, type CategoriaBim, type ElementoBim, type ModelloBim, type QuantitaElemento, type QuantitaStrato } from './modello'

export interface ElementoSparito { guid: string; id: string; categoria: CategoriaBim; nome: string }
export interface ElementoCambiato { guid: string; id: string; cosa: string[] }

export interface ConfrontoLetture {
  /** Quando era stata fatta la lettura di prima (ISO). */
  prima: string
  /** Quando è stata fatta quella nuova (ISO). */
  dopo: string
  nuovi: string[]
  spariti: ElementoSparito[]
  cambiati: ElementoCambiato[]
  /** Elementi uguali nelle due letture. */
  uguali: number
}

/** Le quantità, con il loro nome e l'unità, per dire che cosa è cambiato. */
const NOMI_Q: Partial<Record<QuantitaElemento, [string, string]>> = {
  volume: ['volume', 'm³'], areaPianta: ['area in pianta', 'm²'], superficie: ['superficie', 'm²'],
  superficieSuperiore: ['superficie superiore', 'm²'], superficieInferiore: ['superficie inferiore', 'm²'], superficieBordi: ['bordi', 'm²'],
  facciaInterna: ['faccia interna', 'm²'], facciaEsterna: ['faccia esterna', 'm²'], lunghezza: ['lunghezza', 'm'], altezza: ['altezza', 'm'],
  larghezza: ['larghezza', 'm'], spessore: ['spessore', 'm'], perimetro: ['perimetro', 'm'], vano: ['vano', 'm²'],
  pavimento: ['pavimento', 'm²'], soffitto: ['soffitto', 'm²'], pareti: ['pareti', 'm²'], porte: ['larghezza delle porte', 'm'],
  grondaie: ['gronde', 'm'], colmi: ['colmi', 'm'], displuvi: ['displuvi', 'm'], compluvi: ['compluvi', 'm'],
  percorso: ['linea di percorrenza', 'm'], alzate: ['alzate', 'm²'], numeroAlzate: ['numero di alzate', ''], numeroPedate: ['numero di pedate', ''],
  lunghezzaPianta: ['lunghezza in pianta', 'm'],
}
const NOMI_S: Record<QuantitaStrato, [string, string]> = { area: ['superficie', 'm²'], volume: ['volume', 'm³'], spessore: ['spessore', 'm'] }

/** Uguali a meno degli arrotondamenti delle fonti: un millimetro, o un millesimo del valore. */
export function quasiUguali(a: number, b: number): boolean {
  return Math.abs(a - b) <= Math.max(0.001, 0.001 * Math.max(Math.abs(a), Math.abs(b)))
}

const num = (x: number): string => x.toLocaleString('it-IT', { maximumFractionDigits: 3 })
const val = (x: number | undefined, u: string): string => (x === undefined ? '—' : `${num(x)}${u ? ` ${u}` : ''}`)

/** Le differenze fra due quantità (le derivate, come il perimetro netto, seguono le loro: non si ripetono). */
function diffQ<K extends string>(a: Partial<Record<K, number>>, b: Partial<Record<K, number>>, nomi: Partial<Record<K, [string, string]>>, prima = ''): string[] {
  const out: string[] = []
  for (const k of Object.keys(nomi) as K[]) {
    const x = a[k], y = b[k]
    if (x === undefined && y === undefined) continue
    if (x !== undefined && y !== undefined && quasiUguali(x, y)) continue
    const [n, u] = nomi[k]!
    out.push(`${prima}${n} ${val(x, u)} → ${val(y, u)}`)
  }
  return out
}

/** Che cosa è cambiato in un elemento fra due letture; vuoto se niente. */
export function differenze(a: ElementoBim, b: ElementoBim): string[] {
  const out: string[] = []
  const testo = (n: string, x?: string, y?: string): void => { if ((x ?? '') !== (y ?? '')) out.push(`${n}: ${x || '—'} → ${y || '—'}`) }
  if (a.categoria !== b.categoria) out.push(`tipo: ${NOME_CATEGORIA[a.categoria]} → ${NOME_CATEGORIA[b.categoria]}`)
  testo('nome', a.nome, b.nome)
  testo('piano', a.piano, b.piano)
  testo('stato', a.stato, b.stato)
  testo('classificazione', (a.classificazione ?? []).join(' · '), (b.classificazione ?? []).join(' · '))
  out.push(...diffQ(a.q, b.q, NOMI_Q))
  const sa = new Map(a.strati.map((s) => [s.chiave, s])), sb = new Map(b.strati.map((s) => [s.chiave, s]))
  for (const s of a.strati) if (!sb.has(s.chiave)) out.push(`strato tolto: ${s.materiale}`)
  for (const s of b.strati) if (!sa.has(s.chiave)) out.push(`strato nuovo: ${s.materiale}`)
  for (const s of b.strati) { const p = sa.get(s.chiave); if (p) out.push(...diffQ(p.q, s.q, NOMI_S, `${s.materiale}: `)) }
  return out
}

export function confrontaLetture(prima: ModelloBim, dopo: ModelloBim): ConfrontoLetture {
  const pa = new Map(prima.elementi.map((e) => [e.guid, e]))
  const db = new Set(dopo.elementi.map((e) => e.guid))
  const out: ConfrontoLetture = { prima: prima.letto, dopo: dopo.letto, nuovi: [], spariti: [], cambiati: [], uguali: 0 }
  for (const e of dopo.elementi) {
    const p = pa.get(e.guid)
    if (!p) { out.nuovi.push(e.guid); continue }
    const d = differenze(p, e)
    if (d.length) out.cambiati.push({ guid: e.guid, id: e.id, cosa: d })
    else out.uguali++
  }
  for (const e of prima.elementi) if (!db.has(e.guid)) out.spariti.push({ guid: e.guid, id: e.id, categoria: e.categoria, nome: e.nome })
  return out
}

/** C'è qualcosa da dire? */
export const haNovita = (c: ConfrontoLetture | undefined | null): boolean => !!c && (c.nuovi.length + c.spariti.length + c.cambiati.length > 0)
