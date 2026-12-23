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
import { type Corrispettivi, type EsitoCorr, type FonteValore, type OperaCorr, calcolaCorrispettivi } from '../corrispettivi/calcolo'
import { type QuadroEconomico, type RigaQE, inserisciRighe, normalizzaQE } from '../quadro-economico'
import { type Lavoro, type Revisione, NOME_FASE, importiRevisione, nuovoId, } from './modello'
import { categorieQE, importiVoci } from './qe-lavoro'

const r2 = (n: number): number => Math.round(n * 100) / 100

export type MotivoParcella = 'gara' | 'aggiudicata' | 'progetto' | 'perizia' | 'altro'

export const MOTIVI_PARCELLA: { id: MotivoParcella; etichetta: string; nota: string }[] = [
  { id: 'gara', etichetta: 'Incarico — a base di gara', nota: 'stimata dal RUP su un calcolo sommario dei lavori: i valori si scrivono a mano' },
  { id: 'aggiudicata', etichetta: 'Incarico — aggiudicato', nota: 'quella a base di gara con il ribasso offerto (lo sconto)' },
  { id: 'progetto', etichetta: 'Ricalcolo sul progetto', nota: 'sul computo di una fase, quando il progetto cambia sensibilmente' },
  { id: 'perizia', etichetta: 'Perizia di variante', nota: 'sulla differenza fra la perizia e il contratto (o la perizia prima)' },
  { id: 'altro', etichetta: 'Altro', nota: 'una prestazione a parte: collaudo, una relazione, un incarico aggiuntivo' },
]
export const nomeMotivo = (m: MotivoParcella): string => MOTIVI_PARCELLA.find((x) => x.id === m)?.etichetta ?? m

export interface Parcella extends Corrispettivi {
  id: string
  nome: string
  motivo: MotivoParcella
  data?: string
  /** Definita: i valori delle opere congelati (anche quelli per prestazione), e la data. Si riapre a mano. */
  definita?: { il: string; valori: Record<string, number>; valoriPer?: Record<string, Record<string, number>> }
}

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
export function valoreOpera(l: Lavoro, o: OperaCorr): { valore: number; spiega: string; avviso?: string; valoriPer?: Record<string, number> } {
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
export function corrispettiviRisolti(l: Lavoro, p: Parcella): Corrispettivi & { spiega: Record<string, string> } {
  const spiega: Record<string, string> = {}
  const opere = p.opere.map((o) => {
    if (p.definita && p.definita.valori[o.id] != null) {
      spiega[o.id] = `${o.fonte && o.fonte.da !== 'mano' ? valoreOpera(l, o).spiega : 'scritto a mano'} · definito il ${p.definita.il}`
      const vp = p.definita.valoriPer?.[o.id]
      return { ...o, valore: p.definita.valori[o.id], ...(vp ? { valoriPer: vp } : {}) }
    }
    const v = valoreOpera(l, o)
    spiega[o.id] = v.spiega
    return { ...o, valore: v.valore, ...(v.valoriPer ? { valoriPer: v.valoriPer } : {}) }
  })
  return { ...p, opere, spiega }
}

/** Il calcolo di una parcella, con gli avvisi delle fonti. */
export function esitoParcella(l: Lavoro, p: Parcella): EsitoCorr {
  const c = corrispettiviRisolti(l, p)
  const e = calcolaCorrispettivi(c)
  if (!p.definita) {
    for (const o of p.opere) {
      const a = valoreOpera(l, o).avviso
      if (a) { e.avvisi.unshift(`${o.idOpera}: ${a}`); const x = e.opere.find((y) => y.id === o.id); if (x) x.avviso = a }
    }
  }
  return e
}

/** Una parcella nuova: per il motivo, la fonte più probabile della prima opera. Oppure la copia di un'altra. */
export function nuovaParcella(l: Lavoro, o: { motivo: MotivoParcella; nome?: string; data?: string; da?: string }): { lavoro: Lavoro; id: string } {
  const id = nuovoId('parc')
  const revs = revisioniPerParcelle(l)
  const ultimaComputo = [...revs].reverse().find((r) => r.tipo === 'computo')
  const ultimaPerizia = [...revs].reverse().find((r) => r.tipo === 'perizia')
  let base: Corrispettivi
  if (o.da) {
    const src = parcella(l, o.da)
    const { id: _i, nome: _n, motivo: _m, data: _d, definita, ...resto } = src
    base = JSON.parse(JSON.stringify(resto)) as Corrispettivi
    // la copia di una parcella definita parte dai suoi valori, scritti
    if (definita) base.opere = base.opere.map((x) => (definita.valori[x.id] != null && (!x.fonte || x.fonte.da === 'mano') ? { ...x, valore: definita.valori[x.id] } : x))
  } else {
    const fonte: FonteValore = o.motivo === 'perizia' && ultimaPerizia ? { da: 'differenza', rev: ultimaPerizia.id }
      : (o.motivo === 'progetto' || o.motivo === 'altro') && ultimaComputo ? { da: 'computo', rev: ultimaComputo.id }
      : { da: 'mano' }
    base = { opere: [{ id: 'op1', idOpera: 'E.20', valore: null, fonte }], prestazioni: [], cassaPct: 4, ivaPct: 22 }
  }
  const nome = o.nome?.trim() || nomeMotivo(o.motivo)
  const p: Parcella = { ...base, id, nome, motivo: o.motivo, ...(o.data ? { data: o.data } : {}) }
  return { lavoro: { ...l, parcelle: [...parcelleDi(l), p] }, id }
}

/** Cambia una parcella. Una definita si cambia solo nel nome, nel motivo e nella data. */
export function impostaParcella(l: Lavoro, id: string, patch: Partial<Omit<Parcella, 'id' | 'definita'>>): Lavoro {
  const p = parcella(l, id)
  if (p.definita && Object.keys(patch).some((k) => !['nome', 'motivo', 'data'].includes(k))) throw new Error('La parcella è definita: riaprila per cambiarla')
  return { ...l, parcelle: parcelleDi(l).map((x) => (x.id === id ? { ...x, ...patch } : x)) }
}

/** Definisce una parcella: i valori delle opere di oggi restano quelli. */
export function definisciParcella(l: Lavoro, id: string, data: string): Lavoro {
  const p = parcella(l, id)
  const vv = p.opere.map((o) => [o.id, valoreOpera(l, o)] as const)
  const valori = Object.fromEntries(vv.map(([k, v]) => [k, v.valore]))
  const valoriPer = Object.fromEntries(vv.filter(([, v]) => v.valoriPer).map(([k, v]) => [k, v.valoriPer!]))
  return { ...l, parcelle: parcelleDi(l).map((x) => (x.id === id ? { ...x, definita: { il: data, valori, ...(Object.keys(valoriPer).length ? { valoriPer } : {}) } } : x)) }
}
export function riapriParcella(l: Lavoro, id: string): Lavoro {
  return { ...l, parcelle: parcelleDi(l).map((x) => { if (x.id !== id) return x; const { definita: _d, ...resto } = x; return resto }) }
}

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
