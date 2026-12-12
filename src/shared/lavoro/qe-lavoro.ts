/**
 * IL QUADRO ECONOMICO DENTRO IL LAVORO: quello che il quadro (quadro-economico.ts,
 * puro e senza lavoro) non sa da sé e il lavoro sì.
 *  - gli importi delle CATEGORIE del computo, per le righe «% di cat:…» (l'IVA
 *    che cambia da categoria a categoria);
 *  - i CORRISPETTIVI professionali calcolati nel lavoro (base «CORR»).
 * E i corrispettivi stessi: il loro posto nel lavoro e le righe che portano nel QE.
 *
 * PURO: niente DOM.
 */
import { importoQta } from '../importo'
import { titoliGruppo } from '../ordine-computo'
import { type ContestoQE, type QuadroEconomico, type RigaQE, type RisultatoQE, accodaRighe, calcolaQE, normalizzaQE } from '../quadro-economico'
import { type Corrispettivi, type EsitoCorr, calcolaCorrispettivi, nuoviCorrispettivi } from '../corrispettivi/calcolo'
import { type Lavoro, type Revisione, importiRevisione, prezzoIn, quantitaVoce, strutturaDi } from './modello'

const r2 = (n: number): number => Math.round(n * 100) / 100

/**
 * L'importo di ogni categoria del computo, lavori e sicurezza, al primo livello
 * («Opere edili») e, se c'è, al secondo («Opere edili / Murature»). Le voci
 * senza categoria non hanno una riga: l'IVA su di loro si prende da A.
 */
export function categorieQE(r: Revisione): Record<string, number> {
  const st = strutturaDi(r)
  const art = new Map(r.articoli.map((a) => [a.id, a]))
  const out = new Map<string, number>()
  for (const v of r.voci) {
    const a = art.get(v.articolo); if (!a || !v.categoria) continue
    const percorso = titoliGruppo('categorie', v.categoria, v.wbs, st.wbsNodi)
    if (!percorso.length) continue
    const imp = importoQta(quantitaVoce(v), prezzoIn(r, a), a.um)
    const chiavi = [percorso[0], ...(percorso.length > 1 ? [percorso.slice(0, 2).join(' / ')] : [])]
    for (const k of chiavi) out.set(k, (out.get(k) ?? 0) + imp)
  }
  return Object.fromEntries([...out].map(([k, v]) => [k, r2(v)]))
}

/* ── I corrispettivi professionali ────────────────────────────────────── */

/** Il computo da cui i corrispettivi prendono il valore dell'opera: l'ultimo di progetto. */
export function computoCorrispettivi(l: Lavoro): Revisione | null {
  return [...l.revisioni].filter((r) => r.tipo === 'computo').sort((a, b) => a.ordine - b.ordine).pop() ?? null
}
export const corrispettiviDi = (l: Lavoro): Corrispettivi => l.corrispettivi ?? nuoviCorrispettivi()
export function impostaCorrispettivi(l: Lavoro, c: Partial<Corrispettivi>): Lavoro {
  return { ...l, corrispettivi: { ...corrispettiviDi(l), ...c } }
}
/** Il calcolo dei corrispettivi del lavoro, o null se non ne ha (o non hanno prestazioni). */
export function corrispettiviLavoro(l: Lavoro): EsitoCorr | null {
  if (!l.corrispettivi?.prestazioni.length) return null
  const r = computoCorrispettivi(l)
  return calcolaCorrispettivi(l.corrispettivi, r ? importiRevisione(r).totale : 0)
}

/* ── Il quadro di una revisione ───────────────────────────────────────── */

/** I dati del lavoro a cui le righe del QE di questa revisione possono rimandare. */
export function contestoQE(l: Lavoro | null, r: Revisione, fattore = 1): ContestoQE {
  const cat = categorieQE(r)
  const corr = l ? corrispettiviLavoro(l) : null
  return {
    categorie: fattore === 1 ? cat : Object.fromEntries(Object.entries(cat).map(([k, v]) => [k, r2(v * fattore)])),
    ...(corr ? { valori: { CORR: corr.totale } } : {}),
  }
}

/** Il quadro economico di una revisione di computo, con i rimandi al lavoro risolti. */
export function qeRevisione(l: Lavoro | null, r: Revisione): RisultatoQE {
  const imp = importiRevisione(r)
  return calcolaQE(normalizzaQE(r.qe), imp.totale, imp.sicurezza, contestoQE(l, r))
}

/**
 * Le righe che i corrispettivi portano nel QE: le spese tecniche (100% di CORR),
 * la cassa sulle spese, l'IVA su spese e cassa. Se il QE ha già la riga «di CORR»
 * non si aggiunge niente: il valore lo segue da solo.
 */
export function righeCorrispettiviQE(qe: QuadroEconomico, c: Corrispettivi): RigaQE[] | null {
  if (qe.righeB.some((x) => (x.base || '').toUpperCase().split('+').map((t) => t.trim()).includes('CORR'))) return null
  const nuove: RigaQE[] = [
    { codice: 'X1', descrizione: 'Spese tecniche (corrispettivi professionali, All. I.13)', tipo: 'percentuale', valore: 100, base: 'CORR' },
    { codice: 'X2', descrizione: 'Contributo previdenziale sulle spese tecniche', tipo: 'percentuale', valore: c.cassaPct ?? 4, base: 'X1' },
    { codice: 'X3', descrizione: 'IVA sulle spese tecniche e contributi', tipo: 'percentuale', valore: c.ivaPct ?? 22, base: 'X1+X2' },
  ]
  return accodaRighe(qe.righeB, nuove)
}
