/**
 * RICERCA PER SOMIGLIANZA nel prezzario: si cerca con le proprie parole e si
 * trovano le voci scritte con quelle del prezzario. «cordolo in cls» trova
 * «cordonata in calcestruzzo vibrocompresso»; «tinteggiatura pareti» trova
 * «pittura per interni»; «calcestruzo» (refuso) trova «calcestruzzo».
 *
 * Ogni parola della ricerca si confronta con le parole delle voci, dal legame
 * più forte al più debole:
 *  1. uguale, o inizio di parola («pavim» → «pavimentazione»);        1,00
 *  2. abbreviazione o sinonimo del gergo edile (cls → calcestruzzo);    0,90
 *  3. stessa radice: almeno 5 lettere iniziali in comune, e almeno il
 *     60% della più corta (cordolo ↔ cordonata, pavimento ↔ pavimentare); 0,70
 *  4. refuso: una lettera di differenza (due per parole lunghe).         0,60
 * Le parole vuote (di, in, per…) non contano. Le parole con cifre (misure,
 * sigle, codici: «c25/30», «20», «13.1.EQ4») si cercano alla lettera.
 *
 * Il punteggio di una voce somma, per ogni parola, il legame migliore pesato
 * per campo: descrizione breve 3, parole chiave e tipologia 2, declaratoria 1.
 * Si chiede che ci siano TUTTE le parole; se nessuna voce le ha tutte, si
 * accettano quelle a cui ne manca una (mai zero risultati per una parola in
 * più). Un codice scritto per intero vince su tutto.
 *
 * VELOCITÀ: un prezzario regionale ha ~40.000 voci e ~30.000 parole diverse.
 * Il dizionario (parola → voci in cui compare, per campo) si costruisce una
 * volta per prezzario; a ogni ricerca si confrontano le parole della ricerca
 * col dizionario, non con le voci. Modulo puro: niente DOM.
 */
import type { PriceRow } from '../../tools/computo/engine/types'

const senzaAccenti = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Le parole di un testo: minuscole, senza accenti; i numeri decimali restano interi (12,5 · 0.40). */
export function parole(testo: string): string[] {
  return senzaAccenti(testo).replace(/(\d)[.,](\d)/g, '$1§$2').split(/[^a-z0-9§/]+/).map((w) => w.replace(/§/g, ',')).filter(Boolean)
}

const VUOTE = new Set([
  'a', 'ad', 'al', 'allo', 'alla', 'ai', 'agli', 'alle', 'con', 'col', 'coi', 'da', 'dal', 'dallo', 'dalla', 'dai', 'dagli', 'dalle',
  'di', 'del', 'dello', 'della', 'dei', 'degli', 'delle', 'e', 'ed', 'o', 'od', 'in', 'nel', 'nello', 'nella', 'nei', 'negli', 'nelle',
  'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', 'per', 'su', 'sul', 'sullo', 'sulla', 'sui', 'sugli', 'sulle', 'tra', 'fra', 'tipo', 'tipi',
])

/**
 * ABBREVIAZIONI E SINONIMI del gergo dei computi. Ogni riga è un gruppo di
 * forme equivalenti; una forma può essere di più parole («cemento armato»).
 * Solo equivalenze vere: niente «iperonimi» (un massetto non è un sottofondo
 * qualunque, una rimozione non è una demolizione).
 */
const GRUPPI: string[][] = [
  ['cls', 'calcestruzzo', 'conglomerato cementizio'],
  ['ca', 'c/a', 'cemento armato', 'calcestruzzo armato'],
  ['cap', 'precompresso'],
  ['acc', 'acciaio'],
  ['pvc', 'polivinilcloruro', 'cloruro di polivinile'],
  ['pe', 'pead', 'polietilene'],
  ['pp', 'polipropilene'],
  ['eps', 'polistirene espanso', 'polistirolo'],
  ['xps', 'polistirene estruso'],
  ['lana roccia', 'lana di roccia'],
  ['cartongesso', 'gesso rivestito', 'lastre di gesso'],
  ['mq', 'm2', 'metro quadrato', 'metri quadrati'],
  ['mc', 'm3', 'metro cubo', 'metri cubi'],
  ['ml', 'metro lineare', 'metri lineari'],
  ['tinteggiatura', 'pittura', 'imbiancatura', 'verniciatura'],
  ['infisso', 'serramento'],
  ['finestra', 'serramento'],
  ['porta', 'portoncino'],
  ['wc', 'vaso', 'water'],
  ['lavandino', 'lavabo'],
  ['termosifone', 'radiatore'],
  ['caldaia', 'generatore di calore'],
  ['grondaia', 'canale di gronda', 'canala'],
  ['pluviale', 'discendente'],
  ['guaina', 'membrana'],
  ['coibentazione', 'isolamento'],
  ['cappotto', 'isolamento termico a cappotto'],
  ['impalcatura', 'ponteggio'],
  ['piastrella', 'piastrelle', 'mattonella', 'mattonelle'],
  ['gres', 'grès'],
  ['tramezzo', 'tramezzatura', 'divisorio'],
  ['controsoffitto', 'controsoffittatura'],
  ['scavo', 'scavi'],
  ['sbancamento', 'scavo di sbancamento'],
  ['macerie', 'materiale di risulta', 'rifiuti da demolizione'],
  ['discarica', 'smaltimento', 'conferimento'],
  ['tubo', 'tubazione', 'condotta'],
  ['pozzetto', 'chiusino'],
  ['ferro', 'tondino', 'barre ad aderenza migliorata'],
  ['rete elettrosaldata', 'rete eletrosaldata', 'rete saldata'],
  ['cordolo', 'cordonata', 'cordonatura'],
  ['marciapiede', 'marciapiedi'],
  ['asfalto', 'conglomerato bituminoso', 'bitumato', 'tappeto d\'usura', 'binder'],
  ['massetto', 'caldana'],
  ['zoccolino', 'battiscopa'],
  ['soglia', 'davanzale'],
  ['ringhiera', 'parapetto'],
  ['vibrocompresso', 'vibro compresso', 'prefabbricato'],
]

/** Forme equivalenti di una parola (escluso la parola stessa): ciascuna come elenco di parole. */
const EQUIV: Map<string, string[][]> = (() => {
  const m = new Map<string, string[][]>()
  for (const g of GRUPPI) {
    const forme = g.map((f) => parole(f).filter((w) => !VUOTE.has(w))).filter((f) => f.length)
    for (const f of forme) {
      if (f.length !== 1) continue // la chiave è sempre una parola sola
      const k = f[0]!
      const altre = forme.filter((x) => x.join(' ') !== k)
      m.set(k, [...(m.get(k) || []), ...altre])
    }
  }
  return m
})()

/* ── Il dizionario del prezzario ───────────────────────────────────────── */

const PESO = { breve: 3, chiavi: 2, corpo: 1 } as const
type Campo = keyof typeof PESO

interface Dizionario {
  /** parola → per campo, gli indici delle voci (ordinati, senza doppioni). */
  voci: Map<string, Partial<Record<Campo, number[]>>>
  /** Parole per lettera iniziale: il confronto per radice o refuso parte da qui. */
  perIniziale: Map<string, string[]>
  /** Testo intero per voce (codice compreso): i termini con cifre si cercano qui alla lettera. */
  testi: string[]
  codici: string[]
}

const DIZIONARI = new WeakMap<PriceRow[], Dizionario>()

function dizionario(righe: PriceRow[]): Dizionario {
  const c = DIZIONARI.get(righe)
  if (c) return c
  const voci = new Map<string, Partial<Record<Campo, number[]>>>()
  const testi: string[] = [], codici: string[] = []
  const aggiungi = (w: string, campo: Campo, i: number): void => {
    let e = voci.get(w)
    if (!e) { e = {}; voci.set(w, e) }
    const l = e[campo] || (e[campo] = [])
    if (l[l.length - 1] !== i) l.push(i)
  }
  righe.forEach((r, i) => {
    for (const w of parole(r.desc_short || '')) aggiungi(w, 'breve', i)
    for (const w of parole(`${r.keywords || ''} ${r.tipologia || ''}`)) aggiungi(w, 'chiavi', i)
    for (const w of parole(r.declaratoria || '')) aggiungi(w, 'corpo', i)
    codici.push(senzaAccenti(r.codice || ''))
    testi.push(senzaAccenti(`${r.codice || ''} ${r.desc_short || ''} ${r.keywords || ''} ${r.declaratoria || ''} ${r.um || ''}`))
  })
  const perIniziale = new Map<string, string[]>()
  for (const w of voci.keys()) {
    if (/\d/.test(w)) continue
    const k = w[0]!
    const l = perIniziale.get(k)
    if (l) l.push(w); else perIniziale.set(k, [w])
  }
  const d = { voci, perIniziale, testi, codici }
  DIZIONARI.set(righe, d)
  return d
}

/* ── Il legame fra due parole ──────────────────────────────────────────── */

const prefissoComune = (a: string, b: string): number => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i }

/** Distanza di modifica con trasposizione (Damerau ristretta), interrotta oltre `max`. */
export function distanza(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0]![j] = j
  for (let i = 1; i <= a.length; i++) {
    let minRiga = Infinity
    for (let j = 1; j <= b.length; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + costo)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1)
      d[i]![j] = v
      if (v < minRiga) minRiga = v
    }
    if (minRiga > max) return max + 1
  }
  return d[a.length]![b.length]!
}

/** Quanto la parola `w` del prezzario corrisponde alla parola `t` della ricerca (0 = per niente). */
export function legame(t: string, w: string): number {
  if (w === t || (t.length >= 3 && w.startsWith(t))) return 1
  if (t.length < 4 || w.length < 4) return 0
  const p = prefissoComune(t, w)
  // la parola del prezzario che è solo l'INIZIO di quella cercata è un'altra parola
  // («calce» non è «calcestruzzo»), salvo una desinenza (pavimenti / pavimento)
  const inizioDiT = p === w.length && t.length - w.length > 2
  if (!inizioDiT && p >= 5 && p >= 0.6 * Math.min(t.length, w.length)) return 0.7
  if (t.length >= 5 && w[0] === t[0]) {
    const max = t.length >= 8 ? 2 : 1
    if (distanza(t, w, max) <= max) return 0.6
  }
  return 0
}

/* ── La ricerca ───────────────────────────────────────────────────────── */

/** Una parola della ricerca, con le sue forme: [parole della forma, peso]. */
interface Termine { testo: string; forme: { parole: string[]; peso: number }[]; letterale: boolean }

function termini(query: string): Termine[] {
  const out: Termine[] = []
  for (const pezzo of senzaAccenti(query).split(/\s+/).filter(Boolean)) {
    // codici, misure e sigle (con cifre) restano interi e si cercano alla lettera: 13.1.eq4.01, 12x25, c25/30
    if (/\d/.test(pezzo)) { out.push({ testo: pezzo.replace(/[,;:]+$/, ''), forme: [], letterale: true }); continue }
    for (const t of parole(pezzo)) {
      if (VUOTE.has(t)) continue
      const forme = [{ parole: [t], peso: 1 }, ...(EQUIV.get(t) || []).map((f) => ({ parole: f, peso: 0.9 }))]
      out.push({ testo: t, forme, letterale: false })
    }
  }
  return out
}

/** Per una parola sola, le parole del dizionario che le somigliano, col loro legame. */
function simili(d: Dizionario, t: string, cache: Map<string, Map<string, number>>): Map<string, number> {
  const c = cache.get(t)
  if (c) return c
  const out = new Map<string, number>()
  if (d.voci.has(t)) out.set(t, 1)
  for (const w of d.perIniziale.get(t[0]!) || []) {
    const l = legame(t, w)
    if (l > (out.get(w) || 0)) out.set(w, l)
  }
  cache.set(t, out)
  return out
}

/**
 * Punteggio di ogni voce per UN termine: il legame migliore fra le sue forme,
 * pesato per campo. Una forma di più parole («cemento armato») vale se le voci
 * hanno TUTTE le sue parole (il minimo dei loro legami).
 */
function punteggiTermine(d: Dizionario, n: number, term: Termine, cache: Map<string, Map<string, number>>): Float32Array {
  const pt = new Float32Array(n)
  if (term.letterale) {
    for (let i = 0; i < n; i++) {
      if (d.codici[i]!.includes(term.testo)) pt[i] = PESO.breve + 1
      else if (d.testi[i]!.includes(term.testo)) pt[i] = PESO.corpo
    }
    return pt
  }
  for (const forma of term.forme) {
    // per ogni parola della forma, il punteggio per voce; poi il minimo fra le parole
    let acc: Float32Array | null = null
    for (const p of forma.parole) {
      const s = new Float32Array(n)
      for (const [w, l] of simili(d, p, cache)) {
        const e = d.voci.get(w)!
        for (const campo of ['breve', 'chiavi', 'corpo'] as Campo[]) {
          const val = l * forma.peso * PESO[campo]
          for (const i of e[campo] || []) if (val > s[i]!) s[i] = val
        }
      }
      if (!acc) acc = s
      else for (let i = 0; i < n; i++) acc[i] = Math.min(acc[i]!, s[i]!)
    }
    if (acc) for (let i = 0; i < n; i++) if (acc[i]! > pt[i]!) pt[i] = acc[i]!
  }
  return pt
}

export interface Trovata { indice: number; punti: number }

/**
 * Le voci che somigliano alla ricerca, dalla più pertinente. `max` limita il
 * risultato (0 = tutte). Una ricerca vuota non trova niente: chi sfoglia non cerca.
 */
export function cercaSimili(righe: PriceRow[], query: string, max = 0): Trovata[] {
  const ts = termini(query)
  if (!ts.length) return []
  const d = dizionario(righe)
  const n = righe.length
  const cache = new Map<string, Map<string, number>>()
  const per = ts.map((t) => punteggiTermine(d, n, t, cache))
  const q = senzaAccenti(query.trim())
  const conta = (mancanti: number): Trovata[] => {
    const out: Trovata[] = []
    for (let i = 0; i < n; i++) {
      let somma = 0, presenti = 0
      for (const p of per) { const v = p[i]!; if (v > 0) { somma += v; presenti++ } }
      if (presenti < ts.length - mancanti || presenti === 0) continue
      // un codice scritto per intero vince su tutto; poi le voci brevi a pari punti (più specifiche)
      if (q && d.codici[i] === q) somma += 100
      else if (ts.length === 1 && q.length >= 3 && d.codici[i]!.startsWith(q)) somma += 20
      somma -= (righe[i]!.desc_short || '').length / 2000
      out.push({ indice: i, punti: somma })
    }
    return out
  }
  let out = conta(0)
  if (!out.length && ts.length >= 2) out = conta(1)
  out.sort((a, b) => b.punti - a.punti || a.indice - b.indice)
  return max ? out.slice(0, max) : out
}

/* ── Trovate nel titolo, o altrove ─────────────────────────────────────── */

/** Le forme di una ricerca da riconoscere a colpo d'occhio: le parole e i loro sinonimi di una parola. */
export function formeRicerca(query: string): string[][] {
  return termini(query).map((t) => (t.letterale ? [t.testo] : t.forme.filter((f) => f.parole.length === 1).map((f) => f.parole[0]!)))
}

/**
 * TROVATA NEL TITOLO: ogni parola della ricerca (o un suo sinonimo) è
 * l'inizio di una parola della descrizione breve o del codice. Le altre voci
 * trovate lo sono per la descrizione estesa, le parole chiave o una parola
 * simile: si mostrano dopo, separate.
 */
export function nelTitolo(r: PriceRow, query: string): boolean {
  const forme = formeRicerca(query)
  if (!forme.length) return false
  const testo = senzaAccenti(`${r.codice} ${r.desc_short || ''}`)
  const ww = parole(testo)
  return forme.every((ff) => ff.some((f) => (/\d/.test(f) ? testo.includes(f) : ww.some((w) => w.startsWith(f)))))
}

/**
 * Le voci che hanno nel titolo TUTTE le parole di una descrizione (come `nelTitolo`), dalla più
 * breve. Parte dal dizionario e interseca, senza dare punteggi: serve a chi confronta molte
 * descrizioni con lo stesso prezzario (il Revisore).
 */
export function conTutteNelTitolo(righe: PriceRow[], testo: string, max = 0): PriceRow[] {
  const forme = formeRicerca(testo).filter((ff) => ff.length)
  const aParole = forme.filter((ff) => ff.some((f) => !/\d/.test(f)))
  if (!aParole.length) return []
  const d = dizionario(righe)
  let restano: Set<number> | null = null
  for (const ff of aParole) {
    const qui = new Set<number>()
    for (const f of ff) for (const w of d.perIniziale.get(f[0]!) ?? []) if (w.startsWith(f)) for (const i of d.voci.get(w)!.breve ?? []) if (!restano || restano.has(i)) qui.add(i)
    restano = qui
    if (!qui.size) return []
  }
  const out = [...restano!].map((i) => righe[i]!).filter((r) => nelTitolo(r, testo)).sort((a, b) => (a.desc_short || '').length - (b.desc_short || '').length)
  return max ? out.slice(0, max) : out
}

/** Le voci trovate in due gruppi: prima quelle col termine nel titolo, in ordine di codice; poi le altre, per pertinenza. */
export function ordinaTrovate(trovate: PriceRow[], query: string): { titolo: PriceRow[]; altre: PriceRow[] } {
  const titolo: PriceRow[] = [], altre: PriceRow[] = []
  for (const r of trovate) (nelTitolo(r, query) ? titolo : altre).push(r)
  titolo.sort((a, b) => a.codice.localeCompare(b.codice, 'it', { numeric: true }))
  return { titolo, altre }
}

/** Le parole di un testo che iniziano con una forma della ricerca, come intervalli [inizio, fine). */
export function intervalliEvidenza(testo: string, query: string): [number, number][] {
  const forme = formeRicerca(query).flat().filter((f) => f.length >= 2)
  if (!forme.length) return []
  const out: [number, number][] = []
  const re = /[\p{L}\p{N}]+/gu
  let m: RegExpExecArray | null
  while ((m = re.exec(testo))) {
    const w = senzaAccenti(m[0])
    const f = forme.find((x) => w.startsWith(x))
    if (f) out.push([m.index, m.index + Math.min(m[0].length, f.length)])
  }
  return out
}
