/**
 * IL QUADRO ECONOMICO DENTRO IL LAVORO: quello che il quadro (quadro-economico.ts,
 * puro e senza lavoro) non sa da sé e il lavoro sì.
 *  - gli importi delle CATEGORIE del computo, per le righe «% di cat:…» (l'IVA
 *    che cambia da categoria a categoria);
 *  - le PARCELLE del lavoro (parcelle.ts): nome e totale di oggi, per dire se
 *    una riga presa da una parcella è rimasta indietro.
 *  - il quadro SCRITTO A MANO, quando nessun computo ha il suo; e i due quadri di
 *    una perizia, di progetto e di perizia, col raffronto.
 *
 * PURO: niente DOM.
 */
import { importoQta } from '../importo'
import { titoliGruppo } from '../ordine-computo'
import { type ContestoQE, type QuadriPerizia, type QuadroEconomico, type RisultatoQE, calcolaQE, inserisciRighe, normalizzaQE } from '../quadro-economico'
import { stimaDi } from './contabilita'
import { type PeriziaAMano, importiAtti, impostaQuadroAMano } from './importi-atti'
import { type Lavoro, type Revisione, diSicurezza, importiRevisione, impostaQE, prezzoVoce, quantitaVoce, strutturaDi } from './modello'
import { totaliParcelle } from './parcelle'

const r2 = (n: number): number => Math.round(n * 100) / 100

/**
 * L'importo di ogni categoria del computo, lavori e sicurezza, al primo livello
 * («Opere edili») e, se c'è, al secondo («Opere edili / Murature»). Le voci
 * senza categoria non hanno una riga: l'IVA su di loro si prende da A.
 * `ribassoPct`: al netto del ribasso, che la sicurezza non ha (una perizia).
 */
export function categorieQE(r: Revisione, livelli: 1 | 2 = 2, ribassoPct = 0): Record<string, number> {
  const st = strutturaDi(r)
  const art = new Map(r.articoli.map((a) => [a.id, a]))
  const out = new Map<string, number>()
  for (const v of r.voci) {
    const a = art.get(v.articolo); if (!a || !v.categoria) continue
    const percorso = titoliGruppo('categorie', v.categoria, v.wbs, st.wbsNodi)
    if (!percorso.length) continue
    const imp = importoQta(quantitaVoce(v), prezzoVoce(r, v, a), a.um) * (diSicurezza(v, a) ? 1 : 1 - ribassoPct / 100)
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
  const { voci, senza, sicurezza } = vociPerCategoria(r)
  const out: [string, number][] = perLivello(voci, livelloUtile(voci)).map((c) => [c.percorso.at(-1)!, c.importo])
  if (senza) out.push(['Senza categoria', r2(senza)])
  if (sicurezza) out.push(['Costi della sicurezza', r2(sicurezza)])
  return out.length > 1 ? out : []
}
interface VoceCategoria { percorso: string[]; imp: number }
function vociPerCategoria(r: Revisione): { voci: VoceCategoria[]; senza: number; sicurezza: number } {
  const st = strutturaDi(r), art = new Map(r.articoli.map((a) => [a.id, a]))
  let sicurezza = 0, senza = 0
  const voci: VoceCategoria[] = []
  for (const v of r.voci) {
    const a = art.get(v.articolo); if (!a) continue
    const imp = importoQta(quantitaVoce(v), prezzoVoce(r, v, a), a.um)
    const percorso = v.categoria ? titoliGruppo('categorie', v.categoria, v.wbs, st.wbsNodi) : []
    if (diSicurezza(v, a)) sicurezza += imp; else if (!percorso.length) senza += imp; else voci.push({ percorso, imp })
  }
  return { voci, senza, sicurezza }
}
function perLivello(voci: VoceCategoria[], livello: number): { percorso: string[]; importo: number }[] {
  const m = new Map<string, { percorso: string[]; importo: number }>()
  for (const v of voci) {
    const percorso = v.percorso.slice(0, livello), k = percorso.join('\u0000'), x = m.get(k)
    if (x) x.importo += v.imp; else m.set(k, { percorso, importo: v.imp })
  }
  return [...m.values()].map((x) => ({ ...x, importo: r2(x.importo) }))
}
/** Il primo livello che divide davvero: una categoria sola non dice niente. */
function livelloUtile(voci: VoceCategoria[]): number {
  const fondo = voci.reduce((n, v) => Math.max(n, v.percorso.length), 1)
  let livello = 1
  while (livello < fondo && perLivello(voci, livello).length === 1) livello++
  return livello
}

/** Una categoria dei lavori, senza la sicurezza e al lordo del ribasso. */
export interface CategoriaLavori { id: string; percorso: string[]; importo: number }
/** I lavori di una o più revisioni per categoria, tutte allo stesso livello, così si confrontano. */
function categorieLavori(...rr: Revisione[]): CategoriaLavori[][] {
  const vv = rr.map(vociPerCategoria), livello = livelloUtile(vv.flatMap((x) => x.voci))
  return vv.map((x) => [...perLivello(x.voci, livello), ...(x.senza ? [{ percorso: ['Senza categoria'], importo: r2(x.senza) }] : [])].map((c) => ({ id: c.percorso.join(' / '), ...c })))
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
export function contestoQE(l: Lavoro | null, r: Revisione): ContestoQE {
  const { ribasso } = importiPerQuadro(l, r)
  const parcelle = l?.parcelle?.length ? totaliParcelle(l) : null
  return {
    // in perizia le categorie sono al netto del ribasso, come A1; la sicurezza non ne ha
    categorie: categorieQE(r, 2, ribasso?.pct ?? 0),
    ...(ribasso ? { lavoriLordi: ribasso.lordo } : {}),
    ...(parcelle ? { parcelle } : {}),
  }
}

/** Una perizia entra nel quadro coi lavori al netto del ribasso, come nel suo atto. */
function importiPerQuadro(l: Lavoro | null, r: Revisione): { lavori: number; sicurezza: number; ribasso?: { pct: number; lordo: number } } {
  const imp = importiRevisione(r)
  if (r.tipo !== 'perizia') return { lavori: imp.lavori, sicurezza: imp.sicurezza }
  const pct = r.contratto?.prezziOfferti ? 0 : (r.contratto?.ribassoPct ?? l?.revisioni.find((x) => x.tipo === 'contratto')?.contratto?.ribassoPct ?? 0)
  const netto = r2(imp.lavori * (1 - pct / 100))
  return { lavori: netto, sicurezza: imp.sicurezza, ...(pct ? { ribasso: { pct, lordo: imp.lavori } } : {}) }
}
const conta = (l: Lavoro | null, r: Revisione, qe: QuadroEconomico): RisultatoQE => {
  const i = importiPerQuadro(l, r)
  return calcolaQE(qe, i.lavori + i.sicurezza, i.sicurezza, contestoQE(l, r))
}

/** Il quadro economico di una revisione, con i rimandi al lavoro risolti. */
export const qeRevisione = (l: Lavoro | null, r: Revisione): RisultatoQE => conta(l, r, quadroScritto(l, r))

/** Le righe del quadro di una revisione; una perizia che non ha ancora le sue parte da quelle di progetto. */
export function quadroScritto(l: Lavoro | null, r: Revisione): QuadroEconomico {
  if (r.qe || r.tipo !== 'perizia' || !l) return normalizzaQE(r.qe)
  return normalizzaQE(revisioneDelQuadro(l, r.ordine)?.qe ?? importiAtti(l).qe)
}

/* ── Il quadro di progetto: del computo, o scritto a mano ─────────────── */

/** La revisione che porta il quadro di progetto: l'ultima, perizie escluse, che ne ha uno (prima di `ordine`). */
export const revisioneDelQuadro = (l: Lavoro, ordine = Infinity): Revisione | undefined =>
  l.revisioni.filter((x) => x.tipo !== 'perizia' && x.qe && x.ordine < ordine).sort((a, b) => b.ordine - a.ordine)[0]

/** I lavori del quadro scritto a mano: del computo, o della base di gara, o della stima. */
export type OrigineLavori = 'computo' | 'contratto' | 'categorie' | 'stima'
export function lavoriDiProgetto(l: Lavoro, r?: Revisione | null): { lavori: number; sicurezza: number; da: OrigineLavori; revisione?: Revisione } | null {
  const rev = r ?? l.revisioni.filter((x) => x.tipo === 'computo' && x.voci.length).sort((a, b) => b.ordine - a.ordine)[0]
  if (rev) { const i = importiRevisione(rev); return { lavori: i.lavori, sicurezza: i.sicurezza, da: 'computo', revisione: rev } }
  const x = importiAtti(l), st = stimaDi(l), cat = sommaCategorie(l), lavori = x.base ?? cat ?? st?.lavori
  return lavori ? { lavori, sicurezza: x.sicurezza ?? st?.sicurezza ?? 0, da: x.base != null ? 'contratto' : cat ? 'categorie' : 'stima' } : null
}
/**
 * Il quadro scritto a mano, calcolato: null se non c'è, se mancano i lavori, o se un computo ha già
 * il suo (che vince). `r`: i lavori di quella revisione, che un quadro suo non ce l'ha.
 */
export function quadroAMano(l: Lavoro | null, r?: Revisione | null): RisultatoQE | null {
  const qe = l && !revisioneDelQuadro(l) ? importiAtti(l).qe : undefined
  if (!l || !qe) return null
  const p = lavoriDiProgetto(l, r)
  if (!p) return null
  return p.revisione ? conta(l, p.revisione, normalizzaQE(qe)) : calcolaQE(normalizzaQE(qe), p.lavori + p.sicurezza, p.sicurezza, contestoSenzaComputo(l, categorieProgetto(l).righe))
}
/** Il contesto di un quadro a mano: le parcelle, e le categorie dei lavori (e il loro primo livello) al netto del ribasso. */
export function contestoSenzaComputo(l: Lavoro, righe: Pick<CategoriaLavori, 'percorso' | 'importo'>[] = [], ribassoPct = 0): ContestoQE {
  const cat: Record<string, number> = {}
  for (const x of righe) {
    const netto = x.importo * (1 - ribassoPct / 100)
    for (const k of new Set([x.percorso[0]!, x.percorso.slice(0, 2).join(' / ')])) cat[k] = (cat[k] ?? 0) + netto
  }
  return { ...(l.parcelle?.length ? { parcelle: totaliParcelle(l) } : {}), ...(righe.length ? { categorie: Object.fromEntries(Object.entries(cat).map(([k, v]) => [k, r2(v)])) } : {}) }
}

/* ── I lavori per categoria, scritti a mano ───────────────────────────── */

const sommaCategorie = (l: Lavoro): number | null => r2((importiAtti(l).categorie ?? []).reduce((n, c) => n + (c.importo ?? 0), 0)) || null
/**
 * Le categorie dei lavori di progetto: del computo, o scritte a mano. `torna`: la loro somma è
 * l'importo dei lavori; se non torna la divisione non si usa.
 */
export function categorieProgetto(l: Lavoro): { righe: CategoriaLavori[]; somma: number; torna: boolean; da: 'computo' | 'mano' } {
  const p = lavoriDiProgetto(l)
  if (p?.revisione) { const righe = categorieLavori(p.revisione)[0]!; return { righe: righe.length > 1 ? righe : [], somma: p.lavori, torna: true, da: 'computo' } }
  const righe = (importiAtti(l).categorie ?? []).flatMap((c, i) => (c.importo ? [{ id: c.id, percorso: [c.nome || `Categoria ${i + 1}`], importo: c.importo }] : []))
  const somma = sommaCategorie(l) ?? 0
  return { righe, somma, torna: !!p && Math.abs(somma - p.lavori) < 0.01, da: 'mano' }
}
/** Una categoria in una perizia: `prima` è quello che vale se non la si tocca, `progetto` l'importo di progetto. */
export interface CategoriaPerizia { id: string; percorso: string[]; progetto: number | null; prima: number | null; importo: number; cambiata: boolean }
export interface LavoriPerizia {
  lordo: number | null
  netto: number | null
  categorie: CategoriaPerizia[]
  /** Almeno una categoria è cambiata: i lavori sono la loro somma, e i totali scritti non si usano. */
  daCategorie: boolean
}
/**
 * I lavori di una perizia scritta a mano. Si scrive una cosa sola: le categorie che cambiano (le altre
 * restano com'erano), o il lordo, o il netto. Il resto lo dà il ribasso di contratto.
 */
export function lavoriPeriziaAMano(l: Lavoro, p: PeriziaAMano, ribassoPct: number | null | undefined): LavoriPerizia {
  const prog = categorieProgetto(l), tutte = importiAtti(l).perizie ?? [], i = tutte.findIndex((x) => x.id === p.id)
  let base: Omit<CategoriaPerizia, 'importo' | 'cambiata'>[] = prog.torna ? prog.righe.map((c) => ({ id: c.id, percorso: c.percorso, progetto: c.importo, prima: c.importo })) : []
  // una perizia parte da quella approvata prima di lei
  const prec = i > 0 ? tutte.slice(0, i).reverse().find((x) => x.approvataIl || x.attoApprovazione) : undefined
  const di = base.length && prec ? lavoriPeriziaAMano(l, prec, ribassoPct) : null
  if (di?.daCategorie) base = di.categorie.map((c) => ({ id: c.id, percorso: c.percorso, progetto: c.progetto, prima: c.importo }))
  const scritte = base.length ? (p.categorie ?? []).filter((c) => c.importo != null) : []
  const categorie = [
    ...base.map((c): CategoriaPerizia => { const s = scritte.find((x) => x.id === c.id); return { ...c, importo: s?.importo ?? c.prima ?? 0, cambiata: !!s } }),
    ...scritte.filter((s) => !base.some((c) => c.id === s.id)).map((s): CategoriaPerizia => ({ id: s.id, percorso: [s.nome || 'Nuova categoria'], progetto: null, prima: null, importo: s.importo!, cambiata: true })),
  ]
  const ribassa = (x: number): number | null => (ribassoPct == null ? null : r2(x * (1 - ribassoPct / 100)))
  if (scritte.length) { const lordo = r2(categorie.reduce((n, c) => n + c.importo, 0)); return { lordo, netto: ribassa(lordo), categorie, daCategorie: true } }
  if (p.lavori != null) return { lordo: ribassoPct == null ? null : r2(p.lavori / (1 - ribassoPct / 100)), netto: p.lavori, categorie, daCategorie: false }
  return { lordo: p.lordo ?? null, netto: p.lordo == null ? null : ribassa(p.lordo), categorie, daCategorie: false }
}
/** I nomi delle categorie con cui una riga del quadro a mano può calcolarsi («cat:…»): di progetto, o della perizia `id`. */
export function nomiCategorieQuadro(l: Lavoro, id?: string): string[] {
  const p = id ? importiAtti(l).perizie?.find((x) => x.id === id) : undefined, prog = categorieProgetto(l)
  const righe = p ? lavoriPeriziaAMano(l, p, 0).categorie : prog.torna ? prog.righe : []
  return [...new Set(righe.map((c) => c.percorso.slice(0, 2).join(' / ')))]
}
/** Il quadro di una perizia scritta a mano, coi conti fatti. */
export function quadroPeriziaAMano(l: Lavoro, p: PeriziaAMano, v: LavoriPerizia, sicurezza: number, ribassoPct?: number | null): RisultatoQE {
  const ctx = contestoPerizia(l, v, ribassoPct)
  return calcolaQE(quadroPeriziaScritto(l, p), (v.netto ?? 0) + sicurezza, sicurezza, ctx)
}
export const contestoPerizia = (l: Lavoro, v: LavoriPerizia, ribassoPct?: number | null): ContestoQE =>
  ({ ...contestoSenzaComputo(l, v.daCategorie ? v.categorie : [], ribassoPct ?? 0), ...(v.lordo != null ? { lavoriLordi: v.lordo } : {}) })

/** Il quadro che un documento cita: quello della revisione, o quello scritto a mano; null se non ce n'è uno. */
export const quadroDi = (l: Lavoro | null, r?: Revisione | null): RisultatoQE | null => (r?.qe ? qeRevisione(l, r) : quadroAMano(l, r))

/* ── In perizia: progetto e perizia ───────────────────────────────────── */

/** I due quadri di una perizia di Lavoro. */
export function quadriPeriziaDi(l: Lavoro, r: Revisione): QuadriPerizia {
  const prog = revisioneDelQuadro(l, r.ordine), progetto = prog ? qeRevisione(l, prog) : quadroAMano(l)
  if (!progetto && !r.qe) return {}
  const { ribasso } = importiPerQuadro(l, r), da = prog ?? lavoriDiProgetto(l)?.revisione
  const [a, b] = progetto && da ? categorieLavori(da, r) : [[], []]
  const categorie = [...a!.map((c) => ({ nome: c.percorso.at(-1)!, progetto: c.importo, perizia: b!.find((y) => y.id === c.id)?.importo ?? null })),
    ...b!.filter((c) => !a!.some((y) => y.id === c.id)).map((c) => ({ nome: c.percorso.at(-1)!, progetto: null, perizia: c.importo }))]
  return { ...(progetto ? { progetto } : {}), perizia: qeRevisione(l, r), ...(ribasso ? { periziaRibasso: ribasso } : {}), ...(categorie.length > 1 ? { categorie } : {}) }
}
/** I due quadri di una perizia scritta a mano, coi suoi lavori al netto del ribasso. */
export function quadriPeriziaAMano(l: Lavoro, p: PeriziaAMano, sicurezza: number, ribassoPct?: number | null): QuadriPerizia {
  const prog = revisioneDelQuadro(l), progetto = prog ? qeRevisione(l, prog) : quadroAMano(l)
  const v = lavoriPeriziaAMano(l, p, ribassoPct)
  if ((!progetto && !p.qe) || v.netto == null) return {}
  return { ...(progetto ? { progetto } : {}), perizia: quadroPeriziaAMano(l, p, v, sicurezza, ribassoPct), ...(ribassoPct ? { periziaRibasso: { pct: ribassoPct, ...(v.lordo != null ? { lordo: v.lordo } : {}) } } : {}),
    ...(v.daCategorie ? { categorie: v.categorie.map((c) => ({ nome: c.percorso.at(-1)!, progetto: c.progetto, perizia: c.importo })) } : {}) }
}
/** La spesa complessiva dell'ultimo quadro economico approvato: quello dell'ultima perizia approvata che ne ha uno, o quello di progetto. */
export function spesaAutorizzata(l: Lavoro, ribassoPct?: number | null): { importo: number; quale: string } | null {
  const vere = l.revisioni.filter((r) => r.tipo === 'perizia').sort((a, b) => a.ordine - b.ordine)
  for (let i = vere.length - 1; i >= 0; i--) if (vere[i]!.stato === 'chiusa' && vere[i]!.qe) return { importo: qeRevisione(l, vere[i]!).totale, quale: `della perizia di variante n. ${i + 1}` }
  const x = importiAtti(l), mano = vere.length ? [] : x.perizie ?? []
  for (let i = mano.length - 1; i >= 0; i--) {
    const p = mano[i]!
    if (!(p.approvataIl || p.attoApprovazione) || !p.qe) continue
    const v = lavoriPeriziaAMano(l, p, ribassoPct); if (v.netto == null) continue
    const sic = p.sicurezza ?? x.sicurezza ?? 0
    return { importo: quadroPeriziaAMano(l, p, v, sic, ribassoPct).totale, quale: `della perizia di variante n. ${i + 1}` }
  }
  const prog = revisioneDelQuadro(l), q = prog ? qeRevisione(l, prog) : quadroAMano(l)
  return q ? { importo: q.totale, quale: 'di progetto' } : null
}
/** Le righe del quadro di una perizia scritta a mano: le sue, o ancora quelle di progetto. */
export const quadroPeriziaScritto = (l: Lavoro, p: PeriziaAMano): QuadroEconomico => normalizzaQE(p.qe ?? revisioneDelQuadro(l)?.qe ?? importiAtti(l).qe)

/* ── Una somma che viene da un documento ──────────────────────────────── */

const stessaRiga = (a: string, b: string): boolean => a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ')
/** Il quadro in cui va: quello del computo della fase, o quello a mano. Un quadro solo per lavoro si riempie; non se ne apre un secondo di nascosto. */
function quadroPerSomma(l: Lavoro, revId?: string): { rev?: Revisione; qe: QuadroEconomico } {
  const r = revId ? l.revisioni.find((x) => x.id === revId) : undefined, altro = revisioneDelQuadro(l), mano = importiAtti(l).qe
  if (r?.qe) return { rev: r, qe: normalizzaQE(r.qe) }
  if (r && altro) throw new Error('Il computo di questa fase non ha ancora il suo quadro economico: comincialo in Lavoro, poi porta qui la somma')
  if (r && !mano) return { rev: r, qe: normalizzaQE(null) }
  return altro ? { rev: altro, qe: normalizzaQE(altro.qe) } : { qe: normalizzaQE(mano) }
}
/** L'importo che il quadro ha già per questa somma: null se la riga non c'è. */
export function sommaNelQuadro(l: Lavoro, descrizione: string, revId?: string): number | null {
  try { const x = quadroPerSomma(l, revId).qe.righeB.find((y) => stessaRiga(y.descrizione, descrizione)); return x ? x.valore : null } catch { return null }
}
/** Porta una somma a disposizione nel quadro economico: la riga con quella descrizione si aggiorna, o si aggiunge prima degli imprevisti per differenza. */
export function portaNelQuadro(l: Lavoro, descrizione: string, importo: number, revId?: string): Lavoro {
  const { rev, qe } = quadroPerSomma(l, revId)
  const i = qe.righeB.findIndex((x) => stessaRiga(x.descrizione, descrizione))
  const righeB = i >= 0 ? qe.righeB.map((x, k) => (k === i ? { codice: x.codice, descrizione: x.descrizione, tipo: 'importo' as const, valore: r2(importo) } : x))
    : inserisciRighe(qe.righeB, [{ codice: 'N1', descrizione, tipo: 'importo', valore: r2(importo) }])
  return rev ? impostaQE(l, rev.id, { ...qe, righeB }) : impostaQuadroAMano(l, { ...qe, righeB })
}
