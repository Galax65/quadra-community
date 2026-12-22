/**
 * IL QUADRO ECONOMICO DENTRO IL LAVORO: quello che il quadro (quadro-economico.ts,
 * puro e senza lavoro) non sa da sé e il lavoro sì.
 *  - gli importi delle CATEGORIE del computo, per le righe «% di cat:…» (l'IVA
 *    che cambia da categoria a categoria);
 *  - le PARCELLE del lavoro (parcelle.ts): nome e totale di oggi, per dire se
 *    una riga presa da una parcella è rimasta indietro.
 *
 * PURO: niente DOM.
 */
import { importoQta } from '../importo'
import { titoliGruppo } from '../ordine-computo'
import { type ContestoQE, type RisultatoQE, calcolaQE, normalizzaQE } from '../quadro-economico'
import { type Lavoro, type Revisione, diSicurezza, importiRevisione, prezzoVoce, quantitaVoce, strutturaDi } from './modello'
import { totaliParcelle } from './parcelle'

const r2 = (n: number): number => Math.round(n * 100) / 100

/**
 * L'importo di ogni categoria del computo, lavori e sicurezza, al primo livello
 * («Opere edili») e, se c'è, al secondo («Opere edili / Murature»). Le voci
 * senza categoria non hanno una riga: l'IVA su di loro si prende da A.
 */
export function categorieQE(r: Revisione, livelli: 1 | 2 = 2): Record<string, number> {
  const st = strutturaDi(r)
  const art = new Map(r.articoli.map((a) => [a.id, a]))
  const out = new Map<string, number>()
  for (const v of r.voci) {
    const a = art.get(v.articolo); if (!a || !v.categoria) continue
    const percorso = titoliGruppo('categorie', v.categoria, v.wbs, st.wbsNodi)
    if (!percorso.length) continue
    const imp = importoQta(quantitaVoce(v), prezzoVoce(r, v, a), a.um)
    const chiavi = [percorso[0], ...(percorso.length > 1 && livelli > 1 ? [percorso.slice(0, 2).join(' / ')] : [])]
    for (const k of chiavi) out.set(k, (out.get(k) ?? 0) + imp)
  }
  return Object.fromEntries([...out].map(([k, v]) => [k, r2(v)]))
}

/**
 * Le righe della tabella «le opere per categoria» delle relazioni: il primo livello, o quello sotto
 * finché una categoria sola non dice niente (tutto il progetto, 100%). I costi della sicurezza hanno
 * la loro riga e non contano per scendere; le voci senza categoria pure: la somma è il totale del
 * computo. Vuoto se anche in fondo la riga è una.
 */
export function righeCategorie(r: Revisione): [string, number][] {
  const st = strutturaDi(r), art = new Map(r.articoli.map((a) => [a.id, a]))
  let sicurezza = 0, senza = 0
  const voci: { percorso: string[]; imp: number }[] = []
  for (const v of r.voci) {
    const a = art.get(v.articolo); if (!a) continue
    const imp = importoQta(quantitaVoce(v), prezzoVoce(r, v, a), a.um)
    const percorso = v.categoria ? titoliGruppo('categorie', v.categoria, v.wbs, st.wbsNodi) : []
    if (diSicurezza(v, a)) sicurezza += imp; else if (!percorso.length) senza += imp; else voci.push({ percorso, imp })
  }
  const gruppi = (livello: number): Map<string, number> => {
    const m = new Map<string, number>()
    for (const v of voci) { const k = v.percorso.slice(0, livello).join('\u0000'); m.set(k, (m.get(k) ?? 0) + v.imp) }
    return m
  }
  const fondo = Math.max(1, ...voci.map((v) => v.percorso.length))
  let livello = 1
  while (livello < fondo && gruppi(livello).size === 1) livello++
  const out: [string, number][] = [...gruppi(livello)].map(([k, v]) => [k.split('\u0000').pop()!, r2(v)])
  if (senza) out.push(['Senza categoria', r2(senza)])
  if (sicurezza) out.push(['Costi della sicurezza', r2(sicurezza)])
  return out.length > 1 ? out : []
}

/** Le voci di una revisione con codice dell'articolo, categoria principale, importo, e se il prezzo è nuovo (NP). */
export function importiVoci(r: Revisione): { codice: string; categoria: string | null; importo: number; np: boolean }[] {
  const st = strutturaDi(r)
  const art = new Map(r.articoli.map((a) => [a.id, a]))
  const out: { codice: string; categoria: string | null; importo: number; np: boolean }[] = []
  for (const v of r.voci) {
    const a = art.get(v.articolo); if (!a) continue
    const percorso = v.categoria ? titoliGruppo('categorie', v.categoria, v.wbs, st.wbsNodi) : []
    out.push({ codice: a.codice, categoria: percorso[0] ?? null, importo: importoQta(quantitaVoce(v), prezzoVoce(r, v, a), a.um), np: a.origine === 'np' })
  }
  return out
}

/* ── Il quadro di una revisione ───────────────────────────────────────── */

/** I dati del lavoro a cui le righe del QE di questa revisione possono rimandare. */
export function contestoQE(l: Lavoro | null, r: Revisione, fattore = 1): ContestoQE {
  const cat = categorieQE(r)
  const parcelle = l?.parcelle?.length ? totaliParcelle(l) : null
  return {
    categorie: fattore === 1 ? cat : Object.fromEntries(Object.entries(cat).map(([k, v]) => [k, r2(v * fattore)])),
    ...(parcelle ? { parcelle } : {}),
  }
}

/** Il quadro economico di una revisione di computo, con i rimandi al lavoro risolti. */
export function qeRevisione(l: Lavoro | null, r: Revisione): RisultatoQE {
  const imp = importiRevisione(r)
  return calcolaQE(normalizzaQE(r.qe), imp.totale, imp.sicurezza, contestoQE(l, r))
}
