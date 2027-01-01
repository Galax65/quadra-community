/**
 * TROVA E SOSTITUISCI nelle descrizioni del computo: quelle delle misure, che stanno nella
 * voce, e, se lo si chiede, quelle degli articoli, che stanno nell'elenco prezzi e valgono per
 * tutte le voci che li usano. Cambiano solo testi: quantità, prezzi e importi restano quelli.
 * Non si toccano: gli articoli presi da un prezzario (il testo è quello ufficiale), in perizia
 * quelli di contratto, e le righe del ferro dove cambierebbe il diametro o la rete, perché il peso
 * al metro resterebbe quello di prima.
 */
import { diametroNelTesto, reteNelTesto } from '../compositore/ferri'
import { conRevisioneAperta, type Articolo, type Lavoro, type Revisione } from './modello'

export interface CercaSostituisci {
  cerca: string
  con: string
  /** Distingue maiuscole e minuscole. Se no, «Piano terra» diventa «Piano rialzato»: l'iniziale resta com'era. */
  maiuscole?: boolean
  /** Solo parole intere: «piano» non trova «pianoforte». */
  intere?: boolean
  /** Solo queste voci; assente = tutte. */
  voci?: readonly string[]
  /** Anche le descrizioni degli articoli scritti a mano, dei nuovi prezzi e delle analisi. */
  articoli?: boolean
}

export interface CambioTesto {
  dove: 'misura' | 'articolo' | 'estesa'
  /** La voce (per una misura) o l'articolo. */
  id: string
  /** La riga di misura, dalla prima = 0. */
  riga?: number
  codice: string
  prima: string
  dopo: string
  /** La riga viene da una tavola o dal modello: aggiornandola da lì, il testo torna quello di là. */
  legata?: boolean
  /** Per un articolo: quante voci FUORI da quelle scelte lo usano, e cambiano anche loro. */
  altreVoci?: number
}

export interface EsitoSostituzione {
  cambi: CambioTesto[]
  /** Articoli che hanno il testo cercato ma vengono da un prezzario (o dal contratto): restano com'erano. */
  ufficiali: number
  /** Righe del ferro lasciate stare: cambierebbe il diametro ma non il peso. */
  ferri: number
}

const LETTERA = '[\\p{L}\\p{N}]'

/** Il testo con le sostituzioni fatte. Il testo nuovo si prende alla lettera («$1» è «$1»). */
export function sostituisciTesto(testo: string, o: Pick<CercaSostituisci, 'cerca' | 'con' | 'maiuscole' | 'intere'>): string {
  if (!o.cerca) return testo
  const c = o.cerca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(o.intere ? `(?<!${LETTERA})${c}(?!${LETTERA})` : c, o.maiuscole ? 'gu' : 'giu')
  return testo.replace(re, (x) => {
    const maiuscola = !o.maiuscole && /^\p{Lu}/u.test(x) && /^\p{Ll}/u.test(o.cerca)
    return maiuscola ? o.con.charAt(0).toUpperCase() + o.con.slice(1) : o.con
  })
}

const fissa = (r: Revisione, a: Articolo): boolean => a.origine === 'prezzario' || (r.tipo === 'perizia' && a.origine !== 'np')
const cambiaFerro = (a: string, b: string): boolean =>
  diametroNelTesto(a) !== diametroNelTesto(b) || JSON.stringify(reteNelTesto(a)) !== JSON.stringify(reteNelTesto(b))

/** Che cosa cambierebbe: da far vedere prima. */
export function trovaSostituzioni(r: Revisione, o: CercaSostituisci): EsitoSostituzione {
  const out: EsitoSostituzione = { cambi: [], ufficiali: 0, ferri: 0 }
  if (!o.cerca) return out
  const scelte = o.voci ? new Set(o.voci) : null
  const voci = scelte ? r.voci.filter((v) => scelte.has(v.id)) : r.voci
  const art = new Map(r.articoli.map((a) => [a.id, a]))
  for (const v of voci) {
    const a = art.get(v.articolo)
    v.misure.forEach((m, riga) => {
      const prima = m.descrizione ?? '', dopo = sostituisciTesto(prima, o)
      if (dopo === prima) return
      if (a?.ferro && cambiaFerro(prima, dopo)) { out.ferri++; return }
      out.cambi.push({ dove: 'misura', id: v.id, riga, codice: a?.codice ?? '', prima, dopo, ...(m.pdf || m.bim ? { legata: true } : {}) })
    })
  }
  if (!o.articoli) return out
  const usati = new Set(voci.map((v) => v.articolo))
  for (const a of r.articoli) {
    if (scelte && !usati.has(a.id)) continue
    const nuovi = (['descrizione', 'estesa'] as const)
      .map((k) => ({ k, prima: a[k] ?? '', dopo: sostituisciTesto(a[k] ?? '', o) })).filter((x) => x.prima !== x.dopo)
    if (!nuovi.length) continue
    if (fissa(r, a)) { out.ufficiali++; continue }
    const altreVoci = scelte ? r.voci.filter((v) => v.articolo === a.id && !scelte.has(v.id)).length : 0
    for (const x of nuovi) out.cambi.push({ dove: x.k === 'estesa' ? 'estesa' : 'articolo', id: a.id, codice: a.codice, prima: x.prima, dopo: x.dopo, ...(altreVoci ? { altreVoci } : {}) })
  }
  return out
}

/** Fa le sostituzioni, tutte in un passo. Su una revisione chiusa si ferma con un errore. */
export function sostituisciDescrizioni(l: Lavoro, revId: string, o: CercaSostituisci): Lavoro {
  return conRevisioneAperta(l, revId, (r) => {
    const { cambi } = trovaSostituzioni(r, o)
    if (!cambi.length) return r
    const di = new Map(cambi.map((c) => [`${c.dove}|${c.id}|${c.riga ?? ''}`, c.dopo]))
    const toccati = new Set(cambi.map((c) => c.id))
    return {
      ...r,
      voci: r.voci.map((v) => (toccati.has(v.id) ? { ...v, misure: v.misure.map((m, i) => {
        const d = di.get(`misura|${v.id}|${i}`)
        return d === undefined ? m : { ...m, descrizione: d }
      }) } : v)),
      articoli: r.articoli.map((a) => {
        if (!toccati.has(a.id)) return a
        const d = di.get(`articolo|${a.id}|`), e = di.get(`estesa|${a.id}|`)
        return { ...a, ...(d !== undefined ? { descrizione: d } : {}), ...(e !== undefined ? { estesa: e } : {}) }
      }),
    }
  })
}
