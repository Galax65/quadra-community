/**
 * LE ANALISI CONGELATE — le analisi sono del lavoro e continuano a cambiare; una
 * revisione chiusa (consegnata, stipulata, approvata) no. Alla chiusura la revisione
 * tiene una COPIA delle analisi dei suoi articoli (`Revisione.analisi`), con lo stesso
 * id: le stampe e le letture della revisione chiusa usano quella, e modificare o
 * eliminare l'analisi nel lavoro non cambia più la composizione di un prezzo consegnato.
 *
 * PURO, senza dipendenze dal modello (lo usa chiudi, in modello.ts).
 */
import { calcolaAnalisi, type AnalisiPrezzi } from '../compositore/analisi-prezzi'
import type { Articolo, Lavoro, Revisione } from './modello'

const copia = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const vive = (l: Lavoro): AnalisiPrezzi[] => (Array.isArray(l.analisi) ? l.analisi : [])

/** L'analisi compone proprio il prezzo che l'articolo ha in elenco. */
const compone = (a: AnalisiPrezzi, art: Articolo): boolean => art.prezzo != null && Math.abs(calcolaAnalisi(a).prezzoUnitario - art.prezzo) < 0.005

/** Le copie dell'analisi nella revisione e in quelle da cui discende, dalla più vicina. */
function copieDi(l: Lavoro, r: Revisione, id: string): AnalisiPrezzi[] {
  const out: AnalisiPrezzi[] = [], visti = new Set<string>()
  for (let x: Revisione | undefined = r; x && !visti.has(x.id); x = l.revisioni.find((y) => y.id === x!.da)) {
    visti.add(x.id)
    const c = x.analisi?.find((a) => a.id === id)
    if (c) out.push(c)
  }
  return out
}

/**
 * L'analisi che compone il prezzo di un articolo di una revisione. In una chiusa è la
 * sua copia; in una aperta è quella del lavoro, salvo che l'articolo abbia ancora il
 * prezzo di una copia congelata prima (il prezzo di contratto in una perizia).
 */
export function analisiDellArticolo(l: Lavoro, r: Revisione, art: Articolo): AnalisiPrezzi | undefined {
  if (!art.analisi) return undefined
  const copie = copieDi(l, r, art.analisi)
  if (r.stato === 'chiusa' && r.analisi) { const mia = r.analisi.find((a) => a.id === art.analisi); if (mia) return mia }
  const viva = vive(l).find((a) => a.id === art.analisi)
  if (viva && compone(viva, art)) return viva
  return copie.find((a) => compone(a, art)) ?? viva ?? copie[0]
}

/** Le analisi applicate in una revisione, una volta ciascuna, nell'ordine dell'elenco del lavoro. */
export function analisiDellaRevisione(l: Lavoro, r: Revisione): AnalisiPrezzi[] {
  const per = new Map<string, AnalisiPrezzi>()
  for (const art of r.articoli) {
    const a = analisiDellArticolo(l, r, art)
    if (a && !per.has(a.id)) per.set(a.id, a)
  }
  const posto = new Map(vive(l).map((a, i) => [a.id, i]))
  return [...per.values()].sort((a, b) => (posto.get(a.id) ?? 1e9) - (posto.get(b.id) ?? 1e9))
}

/** La revisione coi soli articoli che qualche voce usa. */
const soloUsati = (r: Revisione): Revisione => { const usati = new Set(r.voci.map((v) => v.articolo)); return { ...r, articoli: r.articoli.filter((a) => usati.has(a.id)) } }

/** Le analisi da stampare o esportare: di una revisione, quelle dei prezzi che le sue voci usano; senza revisione, tutte quelle del lavoro. */
export const analisiDaStampare = (l: Lavoro, r: Revisione | null | undefined): AnalisiPrezzi[] => (r ? analisiDellaRevisione(l, soloUsati(r)) : vive(l))

/** Da dove vengono i prezzi che una revisione usa: qualcuno da un'analisi o nuovo, tutti dal prezzario, o anche scritti a mano. */
export function fontePrezzi(r: Revisione): 'analisi' | 'prezzario' | 'altri' | null {
  const aa = soloUsati(r).articoli
  if (!aa.length) return null
  if (aa.some((a) => a.analisi || a.origine === 'np' || a.origine === 'analisi')) return 'analisi'
  return aa.every((a) => a.origine === 'prezzario') ? 'prezzario' : 'altri'
}

/** La copia da tenere nella revisione che si chiude (vuota se non usa analisi). */
export const copiaAnalisi = (l: Lavoro, r: Revisione): AnalisiPrezzi[] => copia(analisiDellaRevisione(l, { ...r, stato: 'aperta' }))

/**
 * I lavori fatti prima di questa regola: a ogni revisione chiusa senza copia si dà
 * quella delle analisi che compongono ANCORA il suo prezzo. Dove l'analisi è già stata
 * cambiata la composizione consegnata non c'è più: non la si inventa (composizioniPerse).
 */
export function congelaAnalisi(l: Lavoro): Lavoro {
  let cambiato = false
  const revisioni = l.revisioni.map((r) => {
    if (r.stato !== 'chiusa' || !r.articoli.some((a) => a.analisi)) return r
    const mancano = r.articoli.filter((a) => a.analisi && !r.analisi?.some((x) => x.id === a.analisi))
    const nuove = new Map<string, AnalisiPrezzi>()
    for (const art of mancano) { const a = analisiDellArticolo(l, r, art); if (a && compone(a, art)) nuove.set(a.id, a) }
    if (!nuove.size) return r
    cambiato = true
    return { ...r, analisi: [...(r.analisi ?? []), ...copia([...nuove.values()])] }
  })
  return cambiato ? { ...l, revisioni } : l
}

/** Gli articoli di una revisione chiusa il cui prezzo non è più quello di nessuna analisi rimasta. */
export const composizioniPerse = (l: Lavoro, r: Revisione): Articolo[] =>
  r.stato !== 'chiusa' ? [] : r.articoli.filter((art) => { const a = analisiDellArticolo(l, r, art); return !!art.analisi && (!a || !compone(a, art)) })
