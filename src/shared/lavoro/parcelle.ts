/**
 * LE PARCELLE DEL LAVORO: i corrispettivi professionali (All. I.13 D.Lgs.
 * 36/2023, calcolo in shared/corrispettivi/calcolo.ts) calcolati più volte
 * lungo l'iter.
 *  - all'incarico, A BASE DI GARA: il RUP li stima su un calcolo sommario dei
 *    lavori, che col primo computo non coincide quasi mai (valore scritto a mano);
 *  - AGGIUDICATI, con il ribasso offerto (lo sconto);
 *  - RICALCOLATI quando il progetto cambia molto fra PFTE ed esecutivo;
 *  - per la PERIZIA DI VARIANTE, sulla differenza fra perizia e contratto.
 *
 * Ogni opera della parcella (una per categoria: edilizia, strutture, impianti…)
 * ha la sua FONTE: scritta a mano, il totale o alcune categorie di una revisione
 * SCELTA, la differenza di una perizia. Mai «l'ultimo computo»: un QE approvato
 * non deve cambiare perché ne è nato un altro.
 *
 * Una parcella DEFINITA congela i valori delle opere: se il computo cambia, lei
 * resta com'è. Il QE non segue nessuna parcella da solo: ne copia il totale nella
 * riga (che ricorda da dove viene) e dice quando la parcella dà un altro importo
 * (quadro-economico.ts, parcellaOra).
 *
 * PURO: niente DOM.
 */
import { nomeConSigla } from './nome-revisione'
import type { Corrispettivi, EsitoCorr, FonteValore, OperaCorr } from '../corrispettivi/calcolo'
import { type NuovaParcella, type Parcella, type ValoreOpera, copiaParcella, creaParcella, definisciIn, esitoDi, impostaIn, riapriIn, risolvi } from '../corrispettivi/parcelle'
import { type QuadroEconomico, type RigaQE, inserisciRighe, normalizzaQE } from '../quadro-economico'
import { type Lavoro, type Revisione, NOME_FASE, importiRevisione, impostaQE, nuovoId, revisione } from './modello'
import { categorieQE, importiVoci } from './qe-lavoro'

const r2 = (n: number): number => Math.round(n * 100) / 100

export { MOTIVI_PARCELLA, nomeMotivo, type MotivoParcella, type Parcella } from '../corrispettivi/parcelle'

/** Le parcelle del lavoro, nell'ordine in cui sono state fatte. */
export const parcelleDi = (l: Lavoro): Parcella[] => l.parcelle ?? []
export function parcella(l: Lavoro, id: string): Parcella {
  const p = parcelleDi(l).find((x) => x.id === id)
  if (!p) throw new Error(`Parcella inesistente: ${id}`)
  return p
}

/** Il nome di una revisione, per chi sceglie da dove prendere un valore. */
export function nomeRevisione(r: Revisione): string {
  const tipo = r.tipo === 'computo' ? `Computo ${NOME_FASE[r.fase || 'PFTE']}` : r.tipo === 'contratto' ? 'Contratto' : 'Perizia'
  return nomeConSigla(r, { ripiego: tipo })
}

/** Le revisioni da cui una parcella può prendere un valore: tutte, nell'ordine della catena. */
export const revisioniPerParcelle = (l: Lavoro): Revisione[] => [...l.revisioni].sort((a, b) => a.ordine - b.ordine)

/** La revisione da cui si sottrae, per la differenza di una perizia: quella scelta, o il contratto o la perizia prima. */
export function baseDifferenza(l: Lavoro, rev: Revisione, base?: string): Revisione | null {
  if (base) return l.revisioni.find((x) => x.id === base) ?? null
  const prima = revisioniPerParcelle(l).filter((x) => x.ordine < rev.ordine)
  return [...prima].reverse().find((x) => x.tipo === 'contratto' || x.tipo === 'perizia') ?? prima.at(-1) ?? null
}

/** Le categorie principali di una revisione (il primo livello), con il loro importo. */
export function categoriePrincipali(r: Revisione): Record<string, number> {
  return categorieQE(r, 1)
}

function importoDa(r: Revisione, categorie?: string[]): { importo: number; mancanti: string[] } {
  if (!categorie?.length) return { importo: importiRevisione(r).totale, mancanti: [] }
  const cat = categoriePrincipali(r)
  const mancanti = categorie.filter((c) => cat[c] == null)
  return { importo: r2(categorie.reduce((s, c) => s + (cat[c] ?? 0), 0)), mancanti }
}

/**
 * IL RAFFRONTO DELLA VARIANTE, per le prestazioni della perizia (Tavola Z-2):
 *  - QcI.07, variante delle quantità: la somma dei valori ASSOLUTI delle differenze
 *    in più e in meno, articolo per articolo (e categoria), del quadro di raffronto;
 *  - QcI.08, variante del progetto: l'importo lordo delle opere di nuova
 *    progettazione, cioè delle voci a nuovo prezzo che prima non c'erano.
 * Sulle sole categorie scelte, se ce ne sono.
 */
export function raffrontoVariante(rev: Revisione, base: Revisione, categorie?: string[]): { differenza: number; raffronto: number; nuoviPrezzi: number } {
  const dentro = (c: string | null): boolean => !categorie?.length || (c != null && categorie.includes(c))
  const per = (r: Revisione): Map<string, number> => {
    const m = new Map<string, number>()
    // articolo per articolo e categoria per categoria, come nel quadro di raffronto: lo stesso
    // articolo in più categorie non compensa il più dell'una con il meno dell'altra
    for (const v of importiVoci(r)) if (dentro(v.categoria)) { const k = `${v.codice}|${v.categoria ?? ''}`; m.set(k, (m.get(k) ?? 0) + v.importo) }
    return m
  }
  const a = per(rev), b = per(base)
  let raffronto = 0, differenza = 0
  for (const k of new Set([...a.keys(), ...b.keys()])) { const d = (a.get(k) ?? 0) - (b.get(k) ?? 0); raffronto += Math.abs(d); differenza += d }
  const prima = new Set(base.articoli.map((x) => x.codice))
  const nuoviPrezzi = importiVoci(rev).filter((v) => v.np && !prima.has(v.codice) && dentro(v.categoria)).reduce((s, v) => s + v.importo, 0)
  return { differenza: r2(differenza), raffronto: r2(raffronto), nuoviPrezzi: r2(nuoviPrezzi) }
}

/** Il valore di un'opera dalla sua fonte, con la spiegazione per chi lo legge. */
export function valoreOpera(l: Lavoro, o: OperaCorr): ValoreOpera {
  const f: FonteValore = o.fonte ?? { da: 'mano' }
  if (f.da === 'mano') return { valore: o.valore ?? 0, spiega: 'scritto a mano' }
  const r = l.revisioni.find((x) => x.id === f.rev)
  if (!r) return { valore: 0, spiega: 'revisione eliminata', avviso: 'la revisione da cui prendeva il valore non c\'è più: scegline un\'altra o scrivilo' }
  const di = f.categorie?.length ? ` (${f.categorie.join(', ')})` : ''
  if (f.da === 'computo') {
    const x = importoDa(r, f.categorie)
    return { valore: x.importo, spiega: `${nomeRevisione(r)}${di}`, ...(x.mancanti.length ? { avviso: `categorie non più nella revisione: ${x.mancanti.join(', ')}` } : {}) }
  }
  const b = baseDifferenza(l, r, f.base)
  if (!b) return { valore: 0, spiega: nomeRevisione(r), avviso: 'non c\'è una revisione prima da cui sottrarre' }
  const x = importoDa(r, f.categorie), y = importoDa(b, f.categorie)
  const d = r2(x.importo - y.importo)
  const rf = raffrontoVariante(r, b, f.categorie)
  const valoriPer = { 'QcI.07': rf.raffronto, 'QcI.08': rf.nuoviPrezzi }
  const spiega = `${nomeRevisione(r)} − ${nomeRevisione(b)}${di}`
  if (d <= 0) return { valore: 0, spiega, valoriPer, avviso: 'la variante non aumenta l\'importo: per le prestazioni diverse da QcI.07 e QcI.08 scrivi il valore a mano' }
  return { valore: d, spiega, valoriPer, ...(x.mancanti.length ? { avviso: `categorie non più nella revisione: ${x.mancanti.join(', ')}` } : {}) }
}

/** I corrispettivi della parcella con il valore di ogni opera risolto (congelato, se è definita). */
export const corrispettiviRisolti = (l: Lavoro, p: Parcella): Corrispettivi & { spiega: Record<string, string> } => risolvi(p, (o) => valoreOpera(l, o))

/** Il calcolo di una parcella, con gli avvisi delle fonti. */
export const esitoParcella = (l: Lavoro, p: Parcella): EsitoCorr => esitoDi(p, (o) => valoreOpera(l, o))

/** Una parcella nuova: per il motivo, la fonte più probabile della prima opera. Oppure la copia di un'altra. */
export function nuovaParcella(l: Lavoro, o: NuovaParcella & { da?: string }): { lavoro: Lavoro; id: string } {
  const id = nuovoId('parc')
  const revs = revisioniPerParcelle(l)
  const ultimaComputo = [...revs].reverse().find((r) => r.tipo === 'computo')
  const ultimaPerizia = [...revs].reverse().find((r) => r.tipo === 'perizia')
  const fonte: FonteValore = o.motivo === 'perizia' && ultimaPerizia ? { da: 'differenza', rev: ultimaPerizia.id }
    : (o.motivo === 'progetto' || o.motivo === 'altro') && ultimaComputo ? { da: 'computo', rev: ultimaComputo.id }
    : { da: 'mano' }
  const p = o.da ? copiaParcella(id, parcella(l, o.da), o) : creaParcella(id, o, fonte)
  return { lavoro: { ...l, parcelle: [...parcelleDi(l), p] }, id }
}

/** Cambia una parcella. Una definita si cambia solo nel nome, nel motivo e nella data. */
export const impostaParcella = (l: Lavoro, id: string, patch: Partial<Omit<Parcella, 'id' | 'definita'>>): Lavoro => ({ ...l, parcelle: impostaIn(parcelleDi(l), id, patch) })
/** Definisce una parcella: i valori delle opere di oggi restano quelli. */
export const definisciParcella = (l: Lavoro, id: string, data: string): Lavoro => ({ ...l, parcelle: definisciIn(parcelleDi(l), id, data, (o) => valoreOpera(l, o)) })
export const riapriParcella = (l: Lavoro, id: string): Lavoro => ({ ...l, parcelle: riapriIn(parcelleDi(l), id) })

/** Toglie una parcella: le righe del QE che ne venivano tengono il loro importo, senza più il legame. */
export function togliParcella(l: Lavoro, id: string): Lavoro {
  return {
    ...l,
    parcelle: parcelleDi(l).filter((x) => x.id !== id),
    revisioni: l.revisioni.map((r) => (r.qe?.righeB.some((x) => x.parcella === id)
      ? { ...r, qe: { ...r.qe, righeB: r.qe.righeB.map((x) => { if (x.parcella !== id) return x; const { parcella: _p, ...resto } = x; return resto }) } }
      : r)),
  }
}

/** Il nome e il totale di oggi di ogni parcella, per il contesto del QE. */
export function totaliParcelle(l: Lavoro): Record<string, { nome: string; totale: number }> {
  return Object.fromEntries(parcelleDi(l).map((p) => [p.id, { nome: p.nome, totale: esitoParcella(l, p).totale }]))
}

/**
 * Le righe che una parcella porta nel QE: le spese tecniche (l'importo copiato,
 * che ricorda la parcella), la cassa, l'IVA. Vanno prima delle righe per
 * differenza. null se il quadro ha già una riga presa da questa parcella.
 */
export function righeParcellaQE(qe: QuadroEconomico, p: Parcella, totale: number): RigaQE[] | null {
  if (qe.righeB.some((x) => x.parcella === p.id)) return null
  const nuove: RigaQE[] = [
    { codice: 'X1', descrizione: `Spese tecniche — ${p.nome}`, tipo: 'importo', valore: totale, parcella: p.id },
    { codice: 'X2', descrizione: `Contributo previdenziale sulle spese tecniche — ${p.nome}`, tipo: 'percentuale', valore: p.cassaPct ?? 4, base: 'X1' },
    { codice: 'X3', descrizione: `IVA sulle spese tecniche e contributi — ${p.nome}`, tipo: 'percentuale', valore: p.ivaPct ?? 22, base: 'X1+X2' },
  ]
  return inserisciRighe(qe.righeB, nuove)
}

/** Le spese tecniche della parcella nel quadro economico di una revisione; lo stesso lavoro se c'erano già. */
export function portaParcellaNelQE(l: Lavoro, id: string, revId: string): Lavoro {
  const qe = normalizzaQE(revisione(l, revId).qe)
  const righeB = righeParcellaQE(qe, parcella(l, id), esitoParcella(l, parcella(l, id)).totale)
  return righeB ? impostaQE(l, revId, { ...qe, righeB }) : l
}

/** Una parcella arrivata da un altro strumento (richieste.ts): prende il posto della sua, o si aggiunge. */
export function mettiParcella(l: Lavoro, p: Parcella): Lavoro {
  const pp = parcelleDi(l)
  return { ...l, parcelle: pp.some((x) => x.id === p.id) ? pp.map((x) => (x.id === p.id ? p : x)) : [...pp, p] }
}

/** La riga presa da una parcella, riportata all'importo che la parcella dà oggi. */
export function aggiornaRigaParcella(l: Lavoro, qe: QuadroEconomico, i: number): QuadroEconomico {
  const r = qe.righeB[i]
  if (!r?.parcella) return qe
  const p = parcelleDi(l).find((x) => x.id === r.parcella)
  if (!p) return qe
  const totale = esitoParcella(l, p).totale
  return { ...qe, righeB: qe.righeB.map((x, j) => (j === i ? { ...x, valore: totale } : x)) }
}

/**
 * I LAVORI DI PRIMA (un solo calcolo nel lavoro, legato all'ultimo computo, e
 * nel QE la base «CORR» che lo seguiva da sola): il calcolo diventa la prima
 * parcella, con il valore preso dal computo di allora; le righe «100% di CORR»
 * diventano importi presi da quella parcella. Idempotente.
 */
export function convertiCorrispettivi(l: Lavoro): Lavoro {
  const vecchio = (l as Lavoro & { corrispettivi?: Corrispettivi }).corrispettivi
  if (!vecchio) return l
  const { corrispettivi: _c, ...resto } = l as Lavoro & { corrispettivi?: Corrispettivi }
  let out = resto as Lavoro
  if (parcelleDi(out).length) return out
  const computo = [...l.revisioni].filter((r) => r.tipo === 'computo').sort((a, b) => a.ordine - b.ordine).pop()
  const opere = vecchio.opere.map((o): OperaCorr => (o.valore == null && vecchio.opere.length === 1 && computo
    ? { ...o, fonte: { da: 'computo', rev: computo.id } }
    : { ...o, fonte: { da: 'mano' } }))
  const p: Parcella = { ...vecchio, opere, id: 'parc-1', nome: 'Incarico', motivo: 'progetto' }
  out = { ...out, parcelle: [p] }
  const totale = esitoParcella(out, p).totale
  out = {
    ...out,
    revisioni: out.revisioni.map((r) => {
      if (!r.qe?.righeB?.some((x) => /(^|\+)\s*CORR\s*($|\+)/i.test(x.base || ''))) return r
      const qe = normalizzaQE(r.qe)
      return { ...r, qe: { ...qe, righeB: qe.righeB.map((x) => (x.tipo === 'percentuale' && (x.base || '').trim().toUpperCase() === 'CORR'
        ? { codice: x.codice, descrizione: x.descrizione, tipo: 'importo' as const, valore: r2(totale * x.valore / 100), parcella: p.id }
        : x)) } }
    }),
  }
  return out
}
