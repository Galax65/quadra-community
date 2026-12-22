/**
 * L'EFFETTO DELLE PROPOSTE SUGLI IMPORTI: quanto fa il computo se si accettano, e quanto si
 * scosta dalla revisione consegnata prima. Il conto non è una stima: si accetta davvero, su una
 * copia del lavoro, con la stessa funzione del pulsante «Accetta tutto» (accettaSopra); così la
 * cifra prevista è quella che si ottiene, al centesimo.
 *
 * Contano anche gli altri pacchetti in attesa per la stessa revisione, e si dice: due proposte
 * mandate una dopo l'altra non mostrano ognuna un totale che non ci sarà mai.
 *
 * PURO: niente DOM.
 */
import { importoQta } from '../importo'
import { type Lavoro, type Revisione, importiRevisione, prezzoVoce, quantitaVoce, sigla } from './modello'
import { qeRevisione } from './qe-lavoro'
import {
  type PacchettoProposte, accettaPacchetto, accettaProposta,
  aggiungiPacchetto, fonteProposta,
} from './proposte'
import { accettaModifica, revisioneDelleModifiche } from './proposte-cantiere'
import { accettaArticolo, accettaModificaAnalisi } from './proposte-progetto'

/**
 * Accetta quello che si rivede sopra il computo: voci, analisi, testi, dati, quadro economico,
 * poi le modifiche alle voci, le analisi cambiate e gli articoli (che possono prenderne il
 * prezzo). Quello che non si può applicare resta nel pacchetto, col suo errore.
 */
export function accettaSopra(l: Lavoro, revId: string, pacchetto: string): ReturnType<typeof accettaPacchetto> & { modifiche: number; restanoModifiche: number } {
  const p = l.proposte?.find((x) => x.id === pacchetto)
  const e = accettaPacchetto(l, revId, pacchetto)
  let x = e.lavoro, modifiche = 0, restanoModifiche = 0
  const tenta = (f: (y: Lavoro) => Lavoro): void => { try { x = f(x); modifiche++ } catch { restanoModifiche++ } }
  for (const m of p?.modifiche ?? []) tenta((y) => accettaModifica(y, pacchetto, m.id))
  for (const a of p?.analisiModifiche ?? []) tenta((y) => accettaModificaAnalisi(y, pacchetto, a.id))
  for (const a of p?.articoli ?? []) tenta((y) => accettaArticolo(y, pacchetto, a.id))
  return { ...e, lavoro: x, modifiche, restanoModifiche }
}

/** Il pacchetto tocca gli importi della revisione? */
const contaImporti = (p: PacchettoProposte): boolean => !!(p.voci.length || p.modifiche?.length || p.articoli?.length || p.analisiModifiche?.length || p.qe?.length || p.campi?.length)
const r2 = (n: number): number => Math.round(n * 100) / 100

/** Una differenza che si legge: di quanto cambia. */
export interface Scarto { prima: number; dopo: number; differenza: number }
const scarto = (prima: number, dopo: number): Scarto => ({ prima, dopo, differenza: r2(dopo - prima) })

export interface EffettoProposte {
  /** La sigla della revisione («rev.02»). */
  revisione: string
  /** Il totale (lavori e sicurezza): com'è, e con questo pacchetto e gli altri in attesa. */
  totale: Scarto
  /** Il totale con questo pacchetto soltanto, se ce ne sono altri in attesa. */
  soloQuesto?: number
  /** Quanti altri pacchetti in attesa sono contati. */
  altri: number
  /** Le cose che non si possono applicare (codici da correggere, voci cambiate): non sono nel conto. */
  nonContate: number
  /** L'ultima revisione chiusa prima di questa: il suo totale, e di quanto se ne scosta quello previsto. */
  precedente?: { revisione: string; totale: number; differenza: number; quadroEconomico?: { totale: number; differenza: number } }
  /** Il totale del quadro economico della revisione. */
  quadroEconomico?: Scarto
}

const precedenteChiusa = (l: Lavoro, r: Revisione): Revisione | undefined =>
  l.revisioni.filter((x) => x.stato === 'chiusa' && x.ordine < r.ordine).sort((a, b) => b.ordine - a.ordine)[0]

/** Le proposte accettate una dopo l'altra su una copia: il lavoro che ne esce e quante cose restano fuori. */
function accettati(l: Lavoro, revId: string, pp: PacchettoProposte[]): { lavoro: Lavoro; nonContate: number } {
  let x = l, nonContate = 0
  for (const p of pp) {
    try { const e = accettaSopra(x, revId, p.id); x = e.lavoro; nonContate += e.restano + e.restanoModifiche } catch { nonContate += 1 }
  }
  return { lavoro: x, nonContate }
}

/**
 * Quanto fa la revisione accettando il pacchetto `p` e gli altri in attesa. Null se il pacchetto
 * non tocca importi, o se la revisione è chiusa. `p` può non essere ancora nel lavoro.
 */
export function effettoProposte(l0: Lavoro, p: PacchettoProposte): EffettoProposte | null {
  if (!contaImporti(p)) return null
  const l = aggiungiPacchetto(l0, p)
  const r = revisioneDelleModifiche(l, p)
  if (!r || r.stato !== 'aperta') return null
  const insieme = (l.proposte ?? []).filter((x) => contaImporti(x) && revisioneDelleModifiche(l, x)?.id === r.id)
  const altri = insieme.length - 1
  const tutti = accettati(l, r.id, insieme)
  const dopo = tutti.lavoro.revisioni.find((x) => x.id === r.id)!
  const prima = importiRevisione(r).totale, poi = importiRevisione(dopo).totale
  const out: EffettoProposte = { revisione: sigla(r.numero), totale: scarto(prima, poi), altri, nonContate: tutti.nonContate }
  if (altri) out.soloQuesto = importiRevisione(accettati(l, r.id, [p]).lavoro.revisioni.find((x) => x.id === r.id)!).totale
  const qeDopo = dopo.qe ? r2(qeRevisione(tutti.lavoro, dopo).totale) : null
  if (qeDopo != null) out.quadroEconomico = scarto(r2(qeRevisione(l, r).totale), qeDopo)
  const pr = precedenteChiusa(l, r)
  if (pr) {
    const t = importiRevisione(pr).totale
    out.precedente = { revisione: sigla(pr.numero), totale: t, differenza: r2(poi - t) }
    if (pr.qe && qeDopo != null) { const q = r2(qeRevisione(l, pr).totale); out.precedente.quadroEconomico = { totale: q, differenza: r2(qeDopo - q) } }
  }
  return out
}

/** L'importo delle voci che una modifica tocca (tutte quelle dell'articolo, se cambia l'elenco prezzi), prima e dopo. */
function importiCambiati(prima: Lavoro, dopo: Lavoro, revId: string, tocca: (v: { id: string; articolo: string }) => boolean): Scarto {
  const somma = (l: Lavoro): Map<string, number> => {
    const r = l.revisioni.find((x) => x.id === revId)!, art = new Map(r.articoli.map((a) => [a.id, a]))
    return new Map(r.voci.map((v) => { const a = art.get(v.articolo); return [v.id, a ? importoQta(quantitaVoce(v), prezzoVoce(r, v, a), a.um) : 0] }))
  }
  const a = somma(prima), b = somma(dopo)
  const toccate = new Set(prima.revisioni.find((x) => x.id === revId)!.voci.filter(tocca).map((v) => v.id))
  for (const id of b.keys()) if (!a.has(id)) toccate.add(id)
  let x = 0, y = 0
  for (const id of toccate) { x += a.get(id) ?? 0; y += b.get(id) ?? 0 }
  return scarto(r2(x), r2(y))
}

/**
 * L'importo di ogni cosa proposta sul computo, prima e dopo, per id: la voce nuova, la voce
 * cambiata, l'articolo corretto (tutte le voci che lo usano). Quelle che non si possono
 * applicare adesso non ci sono.
 */
export function importiProposte(l0: Lavoro, p: PacchettoProposte): Map<string, Scarto> {
  const out = new Map<string, Scarto>()
  const l = aggiungiPacchetto(l0, p), r = revisioneDelleModifiche(l, p)
  if (!r || r.stato !== 'aperta') return out
  const prova = (id: string, f: () => Lavoro, tocca: (v: { id: string; articolo: string }) => boolean): void => {
    try { out.set(id, importiCambiati(l, f(), r.id, tocca)) } catch { /* non si può applicare: lo dice la sua riga */ }
  }
  for (const v of p.voci) prova(v.id, () => accettaProposta(l, r.id, p.id, v, fonteProposta(l, r.id, v)).lavoro, () => false)
  for (const m of p.modifiche ?? []) prova(m.id, () => accettaModifica(l, p.id, m.id), (v) => v.id === m.voce)
  for (const a of p.articoli ?? []) {
    prova(a.id, () => accettaArticolo(l, p.id, a.id), (v) => {
      const c = r.articoli.find((x) => x.id === v.articolo)
      return !!c && (c.id === a.articolo || c.codice.trim().toLowerCase() === a.articolo.trim().toLowerCase())
    })
  }
  return out
}

/* ── due pacchetti sulla stessa cosa ─────────────────────────────────────── */

/** Quello che un pacchetto tocca nel lavoro: la chiave, e come si dice. */
function tocca(l: Lavoro, p: PacchettoProposte): Map<string, string> {
  const m = new Map<string, string>()
  const r = revisioneDelleModifiche(l, p)
  const voce = (id: string): string => {
    const v = r?.voci.find((x) => x.id === id), a = v && r!.articoli.find((x) => x.id === v.articolo)
    return a ? `la voce ${a.codice}` : 'la stessa voce'
  }
  for (const x of p.modifiche ?? []) m.set(`v:${x.voce}`, voce(x.voce))
  for (const x of p.articoli ?? []) m.set(`a:${x.articolo.trim().toLowerCase()}`, `l'articolo ${r?.articoli.find((a) => a.id === x.articolo)?.codice ?? x.articolo}`)
  for (const x of p.analisiModifiche ?? []) m.set(`n:${x.analisi.trim().toLowerCase()}`, `l'analisi ${x.analisi}`)
  for (const x of p.campi ?? []) m.set(`c:${x.campo}`, `il dato «${x.campo}»`)
  for (const x of p.misureSal ?? []) m.set(`s:${x.avanzamento}:${x.voce}`, 'la stessa voce del SAL')
  for (const x of p.crono ?? []) if (x.fase) m.set(`f:${x.fase}`, 'la stessa fase del cronoprogramma')
  return m
}

/** Gli altri pacchetti in attesa che toccano le stesse cose di `p`: chi, e che cosa. */
export function pacchettiInConflitto(l: Lavoro, p: PacchettoProposte): { id: string; da: string; titolo?: string; cose: string[] }[] {
  const mie = tocca(l, p)
  if (!mie.size) return []
  return (l.proposte ?? []).filter((x) => x.id !== p.id).flatMap((x) => {
    const cose = [...new Set([...tocca(l, x)].filter(([k]) => mie.has(k)).map(([, c]) => c))]
    return cose.length ? [{ id: x.id, da: x.da, ...(x.titolo ? { titolo: x.titolo } : {}), cose }] : []
  })
}
