/**
 * I LAVORI DELLO STUDIO come memoria: di ogni lavoro (.quadra) si tiene una scheda leggera, con gli
 * articoli dell'ultimo computo, con chi stanno e come sono misurati, e le analisi. Da qui:
 *  - si cerca una voce o un'analisi già fatta, e si copia dicendo da quale lavoro, di che data e di
 *    che anno è il prezzo;
 *  - mentre si scrive una voce si vede con quali altre è stata usata, e come è stata misurata.
 *
 * Le schede le prepara l'hub dai file sul computer, quando servono: non si salvano e non escono da
 * qui. Un prezzo vecchio resta vecchio: si dice sempre di quando è. Modulo PURO.
 */
import type { MisurazioneRiga } from '../compositore/misurazioni'
import type { AnalisiPrezzi } from '../compositore/analisi-prezzi'
import { type Articolo, type Lavoro, type Revisione, sigla } from '../lavoro/modello'
import { cercaSimili, parole } from '../prezzari/cerca-simile'
import type { PriceRow } from '../../tools/computo/engine/types'

export interface ArticoloStudio {
  codice: string
  descrizione: string
  estesa?: string
  um: string
  prezzo: number | null
  origine: Articolo['origine']
  sicurezza?: true
  incMdo?: number
  /** Il prezzario del prezzo e il suo anno, se si sanno. */
  prezzario?: string
  anno?: string
  /** I posti nel computo: la categoria (vuota se non c'è) e il numero d'ordine. */
  posti: { cat: string; n: number }[]
  /** Le misure di una sua voce, le prime righe: come si è misurata quella volta. */
  misure?: MisurazioneRiga[]
}
export interface SchedaLavoro {
  percorso: string
  nome: string
  /** La data della revisione da cui vengono le voci (gg/mm/aaaa). */
  data: string
  revisione: string
  articoli: ArticoloStudio[]
  analisi: AnalisiPrezzi[]
}

const MAX_MISURE = 12
/** Il computo più recente del lavoro: di un articolo di contratto vale il computo da cui viene. */
function ultimoComputo(l: Lavoro): Revisione | null {
  const con = l.revisioni.filter((r) => r.voci.length).sort((a, b) => a.ordine - b.ordine)
  return con.filter((r) => r.tipo === 'computo').pop() ?? con.pop() ?? null
}

/** La scheda di un lavoro; null se non ha né voci né analisi. */
export function schedaLavoro(l: Lavoro, percorso: string, nome: string): SchedaLavoro | null {
  const r = ultimoComputo(l), analisi = l.analisi ?? []
  if (!r && !analisi.length) return null
  const pp = new Map((l.prezzari ?? []).map((p) => [p.id, p])), usi = new Map<string, ArticoloStudio>()
  const art = new Map((r?.articoli ?? []).map((a) => [a.id, a]))
  r?.voci.forEach((v, n) => {
    const a = art.get(v.articolo); if (!a || !(a.codice.trim() || a.descrizione.trim())) return
    let x = usi.get(a.id)
    if (!x) {
      const p = a.prezzario ? pp.get(a.prezzario) : undefined
      x = {
        codice: a.codice, descrizione: a.descrizione, um: a.um, prezzo: a.prezzo, origine: a.origine, posti: [],
        ...(a.estesa ? { estesa: a.estesa } : {}), ...(a.sicurezza ? { sicurezza: true as const } : {}), ...(a.incMdo ? { incMdo: a.incMdo } : {}),
        ...(p ? { prezzario: p.nome, ...(p.anno ? { anno: String(p.anno) } : {}) } : {}),
      }
      usi.set(a.id, x)
    }
    x.posti.push({ cat: v.categoria ?? '', n })
    // un «vedi voce» rimanda a una voce di quel lavoro: altrove non vuol dire niente
    const righe = v.misure.filter((m) => !m.vediVoce && (m.n != null || m.l1 != null || m.l2 != null || m.h != null))
    if (righe.length && !x.misure) x.misure = righe.slice(0, MAX_MISURE).map((m) => ({ ...m }))
  })
  return { percorso, nome, data: r?.data ?? '', revisione: r ? sigla(r.numero) : '', articoli: [...usi.values()], analisi }
}

/** Di quando è un prezzo, in chiaro: l'anno del prezzario, o la data del lavoro. */
export function quandoPrezzo(a: Pick<ArticoloStudio, 'prezzario' | 'anno' | 'origine'>, s: Pick<SchedaLavoro, 'data'>): string {
  if (a.prezzario) return a.prezzario.includes(a.anno ?? '\u0000') || !a.anno ? a.prezzario : `${a.prezzario} ${a.anno}`
  const come = a.origine === 'analisi' ? 'da analisi' : a.origine === 'np' ? 'nuovo prezzo' : a.origine === 'manuale' ? 'scritto a mano' : 'da un prezzario che il file non dice'
  return s.data ? `${come}, ${s.data}` : come
}

/* ── la stessa lavorazione ─────────────────────────────────────────────── */

const cod = (c: string): string => c.trim().toUpperCase()
const titolo = (d: string): string => parole(d).join(' ')
type Chi = Pick<Articolo, 'codice' | 'descrizione'>
/** Lo stesso articolo: stesso codice, o (se uno non ha codice, o i prezzari sono diversi) lo stesso titolo. */
export const stesso = (a: Chi, b: Chi): boolean => (!!cod(a.codice) && cod(a.codice) === cod(b.codice)) || (!!titolo(a.descrizione) && titolo(a.descrizione) === titolo(b.descrizione))
/** La lavorazione della voce di adesso, in una scheda. */
function trovaIn(s: SchedaLavoro, a: Chi): ArticoloStudio | undefined { return s.articoli.find((x) => stesso(x, a)) }

export interface Insieme { articolo: ArticoloStudio; da: SchedaLavoro; /** In quanti lavori stanno insieme. */ lavori: number }
/** Senza categorie, «insieme» sono le voci vicine. */
const VICINO = 4

/**
 * Le voci che negli altri lavori stanno con questa (stessa categoria, o vicine se le categorie non
 * ci sono), dalla più frequente. Quelle che il computo ha già non si ripetono.
 */
export function usateInsieme(schede: readonly SchedaLavoro[], a: Chi, presenti: readonly Chi[], max = 6): { conQuesta: number; voci: Insieme[] } {
  const out: (Insieme & { d: number })[] = []
  let conQuesta = 0
  const ha = new Set(presenti.flatMap((p) => [cod(p.codice) && `c:${cod(p.codice)}`, titolo(p.descrizione) && `t:${titolo(p.descrizione)}`]).filter(Boolean))
  for (const s of schede) {
    const suo = trovaIn(s, a); if (!suo) continue
    conQuesta++
    for (const x of s.articoli) {
      if (x === suo || ha.has(`c:${cod(x.codice)}`) || ha.has(`t:${titolo(x.descrizione)}`)) continue
      let d = Infinity
      for (const p of x.posti) for (const q of suo.posti) if (p.cat || q.cat ? p.cat === q.cat : Math.abs(p.n - q.n) <= VICINO) d = Math.min(d, Math.abs(p.n - q.n))
      if (d === Infinity) continue
      const gia = out.find((y) => stesso(y.articolo, x))
      if (gia) { gia.lavori++; gia.d = Math.min(gia.d, d) } else out.push({ articolo: x, da: s, lavori: 1, d })
    }
  }
  out.sort((x, y) => y.lavori - x.lavori || x.d - y.d)
  return { conQuesta, voci: out.slice(0, max).map(({ d: _d, ...x }) => (void _d, x)) }
}

export interface MisureUsate { misure: MisurazioneRiga[]; um: string; da: string }
/** Come è stata misurata la stessa lavorazione: prima nel lavoro di adesso (l'ultima voce), poi negli altri. */
export function misureUsate(schede: readonly SchedaLavoro[], a: Chi & { um: string }, qui: { r: Revisione; tranne: string } | null, max = 3): MisureUsate[] {
  const out: MisureUsate[] = []
  if (qui) {
    const art = new Map(qui.r.articoli.map((x) => [x.id, x]))
    qui.r.voci.forEach((v, i) => {
      const x = art.get(v.articolo); if (v.id === qui.tranne || !x || !stesso(x, a) || x.um !== a.um) return
      const righe = v.misure.filter((m) => !m.vediVoce && m.quantita)
      if (righe.length) out.unshift({ misure: righe.slice(0, MAX_MISURE), um: x.um, da: `qui, voce ${i + 1}` })
    })
  }
  for (const s of schede) { const x = trovaIn(s, a); if (x?.misure?.length && x.um === a.um) out.push({ misure: x.misure, um: x.um, da: `${s.nome}${s.data ? `, ${s.data}` : ''}` }) }
  return out.slice(0, max)
}

/* ── cercare nei lavori ─────────────────────────────────────────────────── */

export type TrovatoStudio = { tipo: 'voce'; articolo: ArticoloStudio; da: SchedaLavoro } | { tipo: 'analisi'; analisi: AnalisiPrezzi; da: SchedaLavoro }
const indici = new WeakMap<readonly SchedaLavoro[], { righe: PriceRow[]; dove: TrovatoStudio[] }>()
function indice(schede: readonly SchedaLavoro[]): { righe: PriceRow[]; dove: TrovatoStudio[] } {
  let x = indici.get(schede)
  if (!x) {
    const righe: PriceRow[] = [], dove: TrovatoStudio[] = []
    const riga = (codice: string, breve: string, estesa: string, um: string): PriceRow => ({
      codice, desc_short: breve, declaratoria: estesa, um, prezzo: 0, importo_netto: 0, ru: 0, liv1: '', liv2: '', liv3: '', liv4: '',
      materia: '', disciplina: '', sistema: '', attivita: '', settore: '', keywords: '', tipologia: '', regione: '', anno: '' })
    for (const s of schede) {
      for (const a of s.articoli) { righe.push(riga(a.codice, a.descrizione, a.estesa ?? a.descrizione, a.um)); dove.push({ tipo: 'voce', articolo: a, da: s }) }
      for (const a of s.analisi) { righe.push(riga(a.codice, a.descrizioneBreve, a.descrizioneEstesa || a.descrizioneBreve, a.um)); dove.push({ tipo: 'analisi', analisi: a, da: s }) }
    }
    indici.set(schede, x = { righe, dove })
  }
  return x
}
/** Voci e analisi che somigliano a quello che si cerca, dalla più pertinente. */
export function cercaNeiLavori(schede: readonly SchedaLavoro[], testo: string, max = 40): TrovatoStudio[] {
  if (!testo.trim()) return []
  const { righe, dove } = indice(schede)
  return cercaSimili(righe, testo, max).map((t) => dove[t.indice]!)
}
