/**
 * L'INDICE DI QUADRA, la parte che cerca (CHIAREZZA, «Trova»): una casella sola per
 * documenti, pratiche, pagine e comandi. Ogni cosa che si può trovare è una SCHEDA:
 * il titolo, le altre parole con cui la si chiama, la norma. Le schede dei documenti le
 * fa shared/documenti/indice.ts, quelle delle pagine di Lavoro indice/pagine.ts.
 *
 * PURO: niente DOM, niente rete, niente Documenti.
 */

export type GenereScheda = 'documento' | 'pratica' | 'pagina' | 'comando' | 'guida'

/** Che cosa si può fare di una scheda in questo lavoro. */
export interface AzioneIndice {
  /** «apri» una pagina; «aggiungi» un documento al lavoro; «tipo»: vedere i documenti di una pratica; «comando»: un comando di Lavoro. */
  cosa: 'apri' | 'aggiungi' | 'tipo' | 'comando'
  id: string
  testo: string
}

export interface SchedaIndice {
  id: string
  genere: GenereScheda
  titolo: string
  /** Altre parole con cui la si cerca. */
  parole?: string
  /** Le norme, separate da «;». */
  norma?: string
  /** Le sigle che portano prima di tutto qui (PSC, CRE). */
  sigle?: string[]
  /** Dove sta in Quadra. */
  dove?: string
  /** Solo in uno dei due: assente = in tutti e due. */
  ambito?: 'pubblico' | 'privato'
  /** C'è già in questo lavoro: a pari merito viene prima. */
  presente?: boolean
  azioni?: AzioneIndice[]
  /** Perché qui non è previsto, in chiaro. */
  no?: string
}

/** Senza accenti, maiuscole e segni; «C.R.E.» e «CRE» sono la stessa parola. */
export const piana = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\b([a-z])\.(?=[a-z]\b)/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim()

const VUOTE = new Set('di del della dei delle dello degli da la il lo le gli i un una per con e ed a al alla in sul sui l d'.split(' '))

/** Le due parole differiscono per una lettera: una in più, una in meno, una diversa o due scambiate. */
export function vicine(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0, j = 0, e = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue }
    if (e++) return false
    if (a.length === b.length && a[i] === b[j + 1] && a[i + 1] === b[j]) { i += 2; j += 2 }
    else if (a.length > b.length) i++
    else if (b.length > a.length) j++
    else { i++; j++ }
  }
  return e + (a.length - i) + (b.length - j) <= 1
}

const ARTICOLO = /\bart(?:t|icolo|icoli)?\.?\s*(\d+)/gi
/** La norma cita quell'articolo? «D.Lgs. 81/2008 artt. 90–101» sì per il 90, no per l'81; anche dentro un intervallo. */
export function citaArticolo(norma: string, n: number): boolean {
  return norma.split(';').some((pezzo) => [...pezzo.matchAll(/\bartt?\.\s*([^A-Z]*)/g)].some((m) => {
    const numeri = m[1].replace(/\b(?:cc?|commi?|lett|punt[oi])\.?\s*\d+(?:\s*[–-]\s*\d+)?/g, ' ')
    return [...numeri.matchAll(/(\d+)(?:\s*[–-]\s*(\d+))?(?!\/|\d)/g)].some((x) => (x[2] ? n >= Number(x[1]) && n <= Number(x[2]) : n === Number(x[1])))
  }))
}

/** Quanto una parola cercata risponde alla scheda; 0 = non c'è. */
function punti(w: string, titolo: string[], altre: string[], norma: string[]): number {
  if (titolo.includes(w)) return 10
  if (altre.includes(w)) return 8
  if (!/^\d+$/.test(w)) {
    if (w.length > 1 && titolo.some((z) => z.startsWith(w))) return 6
    if (w.length > 1 && altre.some((z) => z.startsWith(w))) return 5
    if (norma.includes(w)) return 2
    if (w.length > 3 && [...titolo, ...altre].some((z) => vicine(w, z) || (z.length > w.length && vicine(w, z.slice(0, w.length))))) return 3
  }
  return norma.includes(w) ? 2 : 0
}

/**
 * Le schede che rispondono alle parole scritte, le più vicine prima. Tutte le parole devono
 * esserci, nel titolo, fra le altre parole o nella norma; «art. 120» cerca l'articolo; una
 * lettera sbagliata si perdona. A pari merito vince quello che è già nel lavoro, poi l'ordine
 * dell'elenco. Senza parole, niente.
 */
export function cercaSchede<T extends SchedaIndice>(elenco: readonly T[], testo: string, massimo = 60): T[] {
  const articoli = [...testo.matchAll(ARTICOLO)].map((m) => Number(m[1]))
  const intera = piana(testo.replace(ARTICOLO, ' '))
  const parole = intera.split(' ').filter((w) => w && !VUOTE.has(w))
  if (!parole.length && !articoli.length) return []
  return elenco.map((s, i) => {
    if (!articoli.every((n) => citaArticolo(s.norma ?? '', n))) return null
    const t = piana(s.titolo).split(' '), altre = piana(s.parole ?? '').split(' '), norma = piana(s.norma ?? '').split(' ')
    let p = articoli.length * 5
    for (const w of parole) { const x = punti(w, t, altre, norma); if (!x) return null; p += x }
    if (s.sigle?.includes(intera)) p += 50
    if (piana(s.titolo) === intera) p += 5
    if (s.presente) p += 0.5
    // a parità di parole, il titolo più corto è quello che ci somiglia di più
    return { s, i, p: p + 1 / (t.length + 1) }
  }).filter((x): x is { s: T; i: number; p: number } => !!x)
    .sort((a, b) => b.p - a.p || a.i - b.i).slice(0, massimo).map((x) => x.s)
}

/** Lo stesso nome in Lavoro e in Documenti («Quadro economico») è una riga sola: la pagina, con le azioni di tutti e due. */
export function unisci<T extends SchedaIndice>(pagine: readonly T[], documenti: readonly T[]): T[] {
  const resto = [...documenti]
  const viste = new Set<string>()
  const prime = pagine.map((p) => {
    const k = piana(p.titolo), i = resto.findIndex((d) => piana(d.titolo) === k)
    if (i < 0 || viste.has(k)) return p
    viste.add(k)
    const [d] = resto.splice(i, 1)
    const az = p.azioni ?? []
    return {
      ...p, parole: [p.parole, d!.parole].filter(Boolean).join(' '), norma: d!.norma ?? p.norma, sigle: [...(p.sigle ?? []), ...(d!.sigle ?? [])],
      dove: [p.dove, d!.dove].filter(Boolean).join(' · '),
      azioni: [...az, ...(d!.azioni ?? []).map((a) => (a.cosa === 'apri' && az.length && a.testo === 'Apri' ? { ...a, testo: 'Apri il documento' } : a))],
      ...(az.length || d!.azioni?.length ? { no: undefined } : {}),
    }
  })
  return [...prime, ...resto]
}

/** Dalla A alla Z. */
export const dallaAallaZ = <T extends SchedaIndice>(elenco: readonly T[]): T[] =>
  [...elenco].sort((a, b) => piana(a.titolo).localeCompare(piana(b.titolo), 'it'))
/** La lettera sotto cui sta una scheda. */
export const lettera = (s: SchedaIndice): string => { const c = piana(s.titolo)[0] ?? ''; return /[a-z]/.test(c) ? c.toUpperCase() : '0–9' }
