/**
 * GLI IMPORTI SCRITTI A MANO PER GLI ATTI. Un conto finale, un CRE, una perizia si fanno anche
 * quando il contratto e i SAL non sono in Quadra (li tiene un altro, o il lavoro è cominciato
 * altrove): qui stanno i pochi importi che l'atto cita. Quello che il lavoro ha già — il contratto,
 * i certificati, il SAL finale, le perizie — vince sempre: questi dati riempiono solo i vuoti
 * (tools/documenti/motore-a-mano.ts), e restano nel file se poi il lavoro si completa.
 *
 * L'importo dei lavori offerto (netto) NON è qui: c'è già, `DatiContabilita.importoOfferta`.
 *
 * PURO.
 */
import { type DatiContabilita, datiContabilita, impostaContabilita } from './contabilita'
import { leggiData } from './campi-lavoro'
import { type Lavoro, nuovoId } from './modello'
import { type CasoVariante, eCasoVariante } from './casi-variante'
import { type QuadroEconomico, normalizzaQE } from '../quadro-economico'

export interface CertificatoAMano { id: string; numero?: number | null; data?: string; importo?: number | null }
export interface PrezzoAMano { id: string; codice?: string; descrizione?: string; um?: string; prezzo?: number | null }
/** Una categoria dei lavori («Area esterna»), al lordo del ribasso e senza la sicurezza. */
export interface CategoriaAMano { id: string; nome?: string; importo?: number | null }
export interface PeriziaAMano {
  id: string
  data?: string
  oggetto?: string
  motivazione?: string
  attoApprovazione?: string
  /** Il giorno dell'approvazione: finché manca (come l'atto) la perizia è una bozza. */
  approvataIl?: string
  /** I giorni in più per le lavorazioni di perizia. */
  giorniAggiuntivi?: number
  casoArt120?: CasoVariante
  /** Il nuovo importo dei lavori: netto del ribasso, o lordo (se ne scrive uno, l'altro si calcola), e quello della sicurezza. */
  lavori?: number | null
  lordo?: number | null
  /** Solo le categorie che cambiano (stesso id di quelle di progetto) e quelle nuove, al lordo del ribasso. */
  categorie?: CategoriaAMano[]
  sicurezza?: number | null
  prezzi?: PrezzoAMano[]
  /** Il quadro economico della perizia; finché non si tocca è quello di progetto (qe-lavoro.ts). */
  qe?: QuadroEconomico
}
export interface ImportiAtti {
  /** Lavori a base di gara (o di preventivo), senza la sicurezza. */
  base?: number | null
  ribassoPct?: number | null
  /** I lavori di progetto per categoria, se si vogliono dividere: senza `base`, la base è la loro somma. */
  categorie?: CategoriaAMano[]
  /** Costi della sicurezza di contratto, non ribassati. */
  sicurezza?: number | null
  certificati?: CertificatoAMano[]
  perizie?: PeriziaAMano[]
  /** Le somme a disposizione del quadro economico di progetto, quando nessun computo ha il suo. I lavori sono quelli del computo, del contratto o della stima. */
  qe?: QuadroEconomico
  /** Lo stato finale: lavori eseguiti al netto del ribasso, sicurezza, detrazioni; e la data del CRE. */
  finale?: { data?: string; lavori?: number | null; sicurezza?: number | null; detrazioni?: number | null; dataCre?: string; note?: string }
}

export const importiAtti = (l: Lavoro | null | undefined): ImportiAtti => (l ? datiContabilita(l).importiAtti : undefined) ?? {}

/* ── Le modifiche, campo per campo ────────────────────────────────────── */

type Tipo = 'importo' | 'pct' | 'intero' | 'data' | 'testo' | 'si-no' | 'caso-variante'
/** I campi che si scrivono, col loro tipo. */
export const CAMPI_IMPORTI = {
  contratto: { base: 'importo', ribassoPct: 'pct', netto: 'importo', sicurezza: 'importo' },
  certificato: { numero: 'intero', data: 'data', importo: 'importo' },
  perizia: { data: 'data', oggetto: 'testo', motivazione: 'testo', attoApprovazione: 'testo', approvataIl: 'data', giorniAggiuntivi: 'intero', casoArt120: 'caso-variante', lavori: 'importo', lordo: 'importo', sicurezza: 'importo' },
  categoria: { nome: 'testo', importo: 'importo' },
  'categoria-perizia': { nome: 'testo', importo: 'importo' },
  prezzo: { codice: 'testo', descrizione: 'testo', um: 'testo', prezzo: 'importo' },
  finale: { data: 'data', lavori: 'importo', sicurezza: 'importo', detrazioni: 'importo', dataCre: 'data', note: 'testo' },
  chiusura: { dataInvito: 'data', giorniTermine: 'intero', giorniCompletamento: 'intero', durcData: 'data', durcRegolare: 'si-no', dataUltimaConsegna: 'data', posVerificatoIl: 'data' },
} as const satisfies Record<string, Record<string, Tipo>>
export type DoveImporti = keyof typeof CAMPI_IMPORTI
export const CON_RIGHE = ['certificato', 'perizia', 'prezzo', 'categoria', 'categoria-perizia'] as const
export type RigaImporti = (typeof CON_RIGHE)[number]
export const campoImportiValido = (dove: unknown, campo: unknown): dove is DoveImporti =>
  typeof dove === 'string' && typeof campo === 'string' && Object.hasOwn(CAMPI_IMPORTI, dove) && Object.hasOwn(CAMPI_IMPORTI[dove as DoveImporti], campo)

function valoreDi(tipo: Tipo, testo: string): string | number | boolean | undefined {
  const t = testo.trim()
  if (!t) return undefined
  if (tipo === 'testo') return t
  if (tipo === 'si-no') return t === '1'
  if (tipo === 'caso-variante') { if (!eCasoVariante(t)) throw new Error(`Caso dell'art. 120 sconosciuto: «${t}»`); return t }
  if (tipo === 'data') {
    if (!leggiData(t)) throw new Error(`Data non valida: «${t}» (gg/mm/aaaa)`)
    return t.split('/').map((x) => x.padStart(2, '0')).join('/')
  }
  const s = t.replace(/[€%\s]/g, '')
  const n = Number(/,/.test(s) ? s.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(s) && tipo !== 'pct' ? s.replace(/\./g, '') : s)
  if (!Number.isFinite(n) || n < 0) throw new Error(`Non è un numero: «${t}»`)
  if (tipo === 'intero' && (!Number.isInteger(n) || n < 1)) throw new Error(`Serve un numero intero: «${t}»`)
  if (tipo === 'pct' && n >= 100) throw new Error('Il ribasso sta fra 0 e 100')
  return tipo === 'importo' ? Math.round(n * 100) / 100 : n
}

const con = (l: Lavoro, f: (x: ImportiAtti) => ImportiAtti): Lavoro => impostaContabilita(l, { importiAtti: f(importiAtti(l)) })
/** Mette un campo; vuoto, lo toglie (il file non si riempie di chiavi vuote). */
function metti<T extends object>(o: T, campo: string, v: unknown): T {
  const { [campo as keyof T]: _, ...resto } = o
  return (v === undefined ? resto : { ...resto, [campo]: v }) as T
}
const righe = <T extends { id: string }>(x: T[] | undefined, id: string, f: (r: T) => T): T[] => {
  if (!x?.some((r) => r.id === id)) throw new Error('Riga non trovata')
  return x.map((r) => (r.id === id ? f(r) : r))
}

/** «perizia|categoria»: la categoria di una perizia. */
const diPerizia = (id: string | undefined): [string, string] => { const k = (id ?? '').indexOf('|'); if (k < 1 || !id![k + 1]) throw new Error('Riga non trovata'); return [id!.slice(0, k), id!.slice(k + 1)] }

export function impostaImporto(l: Lavoro, dove: DoveImporti, campo: string, testo: string, id?: string): Lavoro {
  if (!campoImportiValido(dove, campo)) throw new Error(`Campo sconosciuto: ${dove}.${campo}`)
  const v = valoreDi((CAMPI_IMPORTI[dove] as Record<string, Tipo>)[campo]!, testo)
  switch (dove) {
    case 'contratto': return campo === 'netto' ? impostaContabilita(l, { importoOfferta: (v as number | undefined) ?? null }) : con(l, (x) => metti(x, campo, v))
    case 'finale': return con(l, (x) => ({ ...x, finale: metti(x.finale ?? {}, campo, v) }))
    case 'certificato': return con(l, (x) => ({ ...x, certificati: righe(x.certificati, id ?? '', (r) => metti(r, campo, v)) }))
    case 'perizia': return con(l, (x) => ({ ...x, perizie: righe(x.perizie, id ?? '', (r) => {
      // lordo o netto: scritto uno, l'altro lo dà il ribasso
      const altro = campo === 'lordo' ? 'lavori' : campo === 'lavori' ? 'lordo' : null
      return metti(altro && v !== undefined ? metti(r, altro, undefined) : r, campo, v)
    }) }))
    case 'categoria': return con(l, (x) => ({ ...x, categorie: righe(x.categorie, id ?? '', (r) => metti(r, campo, v)) }))
    case 'categoria-perizia': {
      const [pz, cat] = diPerizia(id)
      return con(l, (x) => ({ ...x, perizie: righe(x.perizie, pz, (p) => {
        const c = p.categorie ?? []
        if (c.some((r) => r.id === cat)) return { ...p, categorie: c.map((r) => (r.id === cat ? metti(r, campo, v) : r)) }
        // la prima volta che cambia una categoria di progetto; quelle del computo hanno per id il nome
        return v === undefined ? p : { ...p, categorie: [...c, { id: cat, ...(x.categorie?.some((r) => r.id === cat) ? {} : { nome: cat.split(' / ').at(-1)! }), [campo]: v }] }
      }) }))
    }
    case 'prezzo': return con(l, (x) => {
      if (!x.perizie?.some((p) => p.prezzi?.some((r) => r.id === id))) throw new Error('Riga non trovata')
      return { ...x, perizie: x.perizie.map((p) => ({ ...p, ...(p.prezzi ? { prezzi: p.prezzi.map((r) => (r.id === id ? metti(r, campo, v) : r)) } : {}) })) }
    })
    case 'chiusura': return campo === 'dataInvito' || campo === 'giorniTermine'
      ? impostaContabilita(l, { contoFinale: metti(datiContabilita(l).contoFinale ?? {}, campo, v) })
      : impostaContabilita(l, { [campo]: v } as Partial<DatiContabilita>)
  }
}

/** Una riga nuova (un certificato, una perizia, un nuovo prezzo nella perizia `id`). */
export function aggiungiRigaImporti(l: Lavoro, dove: RigaImporti, id?: string): Lavoro {
  return con(l, (x) => {
    if (dove === 'certificato') return { ...x, certificati: [...(x.certificati ?? []), { id: nuovoId('cert'), numero: Math.max(0, ...(x.certificati ?? []).map((c) => c.numero ?? 0)) + 1 }] }
    if (dove === 'perizia') return { ...x, perizie: [...(x.perizie ?? []), { id: nuovoId('pzm') }] }
    if (dove === 'categoria') return { ...x, categorie: [...(x.categorie ?? []), { id: nuovoId('cat') }] }
    if (dove === 'categoria-perizia') return { ...x, perizie: righe(x.perizie, id ?? '', (p) => ({ ...p, categorie: [...(p.categorie ?? []), { id: nuovoId('cat') }] })) }
    return { ...x, perizie: righe(x.perizie, id ?? '', (p) => ({ ...p, prezzi: [...(p.prezzi ?? []), { id: nuovoId('npm') }] })) }
  })
}
export function togliRigaImporti(l: Lavoro, dove: RigaImporti, id: string): Lavoro {
  const via = <T extends { id: string }>(r: T[] | undefined, quale = id): T[] => (r ?? []).filter((y) => y.id !== quale)
  // vuoto, l'elenco se ne va dal file
  const senza = <T extends { categorie?: CategoriaAMano[] }>(o: T, cat: string): T => { const c = via(o.categorie, cat); return c.length === (o.categorie ?? []).length ? o : metti(o, 'categorie', c.length ? c : undefined) }
  // tolta dal progetto, una categoria se ne va anche dalle perizie: se no vi resterebbe come nuova
  if (dove === 'categoria') return con(l, (x) => ({ ...senza(x, id), ...(x.perizie ? { perizie: x.perizie.map((p) => senza(p, id)) } : {}) }))
  if (dove === 'categoria-perizia') { const [pz, cat] = diPerizia(id); return con(l, (x) => ({ ...x, perizie: righe(x.perizie, pz, (p) => senza(p, cat)) })) }
  return con(l, (x) => (dove === 'certificato' ? { ...x, certificati: via(x.certificati) }
    : dove === 'perizia' ? { ...x, perizie: via(x.perizie) }
      : { ...x, perizie: (x.perizie ?? []).map((p) => ({ ...p, ...(p.prezzi ? { prezzi: via(p.prezzi) } : {}) })) }))
}
/** Scrive il quadro economico a mano: quello di progetto, o quello della perizia `id`. Senza righe né totale fisso, si toglie. */
export function impostaQuadroAMano(l: Lavoro, qe: QuadroEconomico, id?: string): Lavoro {
  const q = normalizzaQE(qe)
  // in perizia un quadro svuotato resta vuoto: togliendolo tornerebbe quello di progetto
  if (id) return con(l, (x) => ({ ...x, perizie: righe(x.perizie, id, (p) => ({ ...p, qe: q })) }))
  return con(l, (x) => metti(x, 'qe', q.righeB.length || q.totaleFisso ? q : undefined))
}
/** Il quadro della perizia torna quello di progetto. */
export const quadroPeriziaDaProgetto = (l: Lavoro, id: string): Lavoro => con(l, (x) => ({ ...x, perizie: righe(x.perizie, id, (p) => metti(p, 'qe', undefined)) }))
