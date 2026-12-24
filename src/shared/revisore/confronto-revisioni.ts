/**
 * DUE REVISIONI A CONFRONTO: che cosa è cambiato e quanto vale, dalla differenza più grande. Le
 * voci si riconoscono dal loro id (una revisione nuova è una copia, e lo tiene); quelle rifatte o
 * importate dallo stesso codice, nell'ordine in cui stanno. Gli importi sono quelli del computo,
 * prima del ribasso: la somma degli effetti è la differenza fra i due totali, al centesimo.
 * Modulo PURO.
 */
import { importoQta } from '../importo'
import { diSicurezza, importiRevisione, prezzoVoce, quantitaVoce, type Articolo, type Lavoro, type Revisione, type Voce, revisione } from '../lavoro/modello'

export interface LatoVoce { voce: string; codice: string; descrizione: string; um: string; quantita: number; prezzo: number; importo: number; categoria: string; sicurezza: boolean }
export interface VoceConfrontata {
  tipo: 'nuova' | 'tolta' | 'cambiata'
  prima: LatoVoce | null
  dopo: LatoVoce | null
  /** L'importo dopo meno quello prima. */
  effetto: number
  /** Che cosa è cambiato, a parole. */
  che: string[]
}
export interface ConfrontoRevisioni {
  prima: { id: string; lavori: number; sicurezza: number; totale: number }
  dopo: { id: string; lavori: number; sicurezza: number; totale: number }
  differenza: number
  righe: VoceConfrontata[]
  uguali: number
}

const r2 = (n: number): number => Math.round(n * 100) / 100

function lati(r: Revisione): LatoVoce[] {
  const art = new Map<string, Articolo>(r.articoli.map((a) => [a.id, a]))
  return r.voci.map((v: Voce) => {
    const a = art.get(v.articolo), q = quantitaVoce(v), prezzo = a ? prezzoVoce(r, v, a) : 0
    return { voce: v.id, codice: a?.codice ?? '', descrizione: a?.descrizione ?? 'voce senza articolo', um: a?.um ?? '', quantita: q, prezzo, importo: a ? importoQta(q, prezzo, a.um) : 0, categoria: v.categoria ?? '', sicurezza: a ? diSicurezza(v, a) : false }
  })
}

function cambi(a: LatoVoce, b: LatoVoce): string[] {
  const out: string[] = []
  if (a.codice !== b.codice) out.push('articolo')
  if (Math.abs(a.quantita - b.quantita) > 1e-6) out.push('quantità')
  if (Math.abs(a.prezzo - b.prezzo) > 1e-6) out.push('prezzo')
  if (a.um !== b.um) out.push('unità')
  if (a.codice === b.codice && a.descrizione !== b.descrizione) out.push('descrizione')
  if (a.categoria !== b.categoria) out.push('categoria')
  if (a.sicurezza !== b.sicurezza) out.push('costo della sicurezza')
  return out
}

export function confrontaRevisioni(l: Lavoro, primaId: string, dopoId: string): ConfrontoRevisioni {
  const ra = revisione(l, primaId), rb = revisione(l, dopoId), aa = lati(ra), bb = lati(rb)
  const perId = new Map(aa.map((x) => [x.voce, x])), coppie: [LatoVoce | null, LatoVoce | null][] = [], presi = new Set<string>(), resto: LatoVoce[] = []
  for (const b of bb) { const a = perId.get(b.voce); if (a) { presi.add(a.voce); coppie.push([a, b]) } else resto.push(b) }
  // quelle senza un id in comune: lo stesso codice, prima nella stessa categoria
  const liberi = new Map<string, LatoVoce[]>()
  for (const a of aa) if (!presi.has(a.voce) && a.codice) { const k = `${a.codice}|${a.um}`, x = liberi.get(k); if (x) x.push(a); else liberi.set(k, [a]) }
  const prende = (b: LatoVoce, stessa: boolean): boolean => {
    const xx = liberi.get(`${b.codice}|${b.um}`) ?? [], i = xx.findIndex((a) => !stessa || a.categoria === b.categoria)
    if (i < 0) return false
    const a = xx.splice(i, 1)[0]!; presi.add(a.voce); coppie.push([a, b]); return true
  }
  const ancora = resto.filter((b) => !prende(b, true)).filter((b) => !prende(b, false))
  for (const b of ancora) coppie.push([null, b])
  for (const a of aa) if (!presi.has(a.voce)) coppie.push([a, null])

  const righe: VoceConfrontata[] = []
  let uguali = 0
  for (const [a, b] of coppie) {
    const che = a && b ? cambi(a, b) : []
    if (a && b && !che.length) { uguali++; continue }
    righe.push({ tipo: !a ? 'nuova' : !b ? 'tolta' : 'cambiata', prima: a, dopo: b, effetto: r2((b?.importo ?? 0) - (a?.importo ?? 0)), che })
  }
  // a parità di effetto l'ordine del computo (sort è stabile)
  righe.sort((x, y) => Math.abs(y.effetto) - Math.abs(x.effetto))
  const prima = { id: ra.id, ...importiRevisione(ra) }, dopo = { id: rb.id, ...importiRevisione(rb) }
  return { prima, dopo, differenza: r2(dopo.totale - prima.totale), righe, uguali }
}
