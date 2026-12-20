/**
 * LE PRATICHE EDILIZIE di un lavoro privato, in fila: una sanatoria di quello che
 * c'è già, poi la pratica dell'intervento, poi le sue varianti… Ognuna ha il suo
 * titolo abilitativo (contabilita.ts, TITOLI_ABILITATIVI: Codice regionale
 * dell'edilizia FVG o Testo unico nazionale: normativa.ts), le sue date e i suoi estremi, e in Documenti il
 * suo elenco di elaborati, le sue emissioni, la sua cartella.
 *
 * Il computo è facoltativo: la legge regionale non lo chiede mai. Se la pratica ne
 * ha uno (una revisione di Lavoro), i documenti ne prendono gli importi; se no
 * restano senza importi, o con la stima scritta a mano.
 *
 * Un lavoro scritto prima delle pratiche aveva un titolo solo (titoloAbilitativo):
 * si legge come una pratica, finché non se ne cambia una.
 *
 * PURO: niente DOM.
 */
import { datiContabilita, impostaContabilita, titoloValido, descrittoreTitolo, type TitoloAbilitativo } from './contabilita'
import { nuovoId, type Lavoro } from './modello'
import { ambitoDi } from './normativa'

export interface Pratica {
  id: string
  tipo: TitoloAbilitativo
  /** Un nome proprio («Sanatoria della tettoia», «Variante 1»); vuoto = il tipo. */
  nome?: string
  /** Data di presentazione (gg/mm/aaaa). */
  data?: string
  /** Protocollo, numero di pratica del SUE, data del rilascio: come lo citano gli altri atti. */
  estremi?: string
  /** La revisione di computo da cui la pratica prende gli importi; assente = nessun computo. */
  computo?: string
}

/** L'id della pratica che viene da un lavoro con un titolo solo. */
const ID_UNICA = 'pratica1'

const pulita = (x: unknown): Pratica | null => {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>
  const tipo = titoloValido(o.tipo)
  if (typeof o.id !== 'string' || !o.id || !tipo || tipo === 'libera') return null
  const p: Pratica = { id: o.id, tipo }
  for (const k of ['nome', 'data', 'estremi', 'computo'] as const) if (typeof o[k] === 'string' && (o[k] as string).trim()) p[k] = (o[k] as string).trim()
  return p
}

/** Le pratiche come sono scritte (l'ordine del percorso lo dà percorsoDi). */
function praticheScritte(l: Lavoro | null | undefined): Pratica[] {
  if (!l) return []
  const d = datiContabilita(l)
  if (!d.privato) return []
  if (Array.isArray(d.pratiche)) return d.pratiche.map(pulita).filter((p): p is Pratica => !!p)
  const t = titoloValido(d.titoloAbilitativo)
  return t && t !== 'libera' ? [{ id: ID_UNICA, tipo: t }] : []
}

/* ── Il percorso: fasi di progetto e pratiche, nell'ordine di chi lavora ── */

/** Le fasi di progetto del privato che si accendono e si spostano fra le pratiche. */
export type FaseProgettoPrivato = 'pfte' | 'esecutivo'
export const FASI_PROGETTO_PRIVATO: readonly FaseProgettoPrivato[] = ['pfte', 'esecutivo']
export const NOME_FASE_PRIVATO: Record<FaseProgettoPrivato, string> = { pfte: 'Studio di fattibilità', esecutivo: 'Progetto esecutivo' }
/** Una tappa del percorso: una fase di progetto, o una pratica (`pratica:<id>`). */
export type TappaPercorso = FaseProgettoPrivato | `pratica:${string}`
export const tappaPratica = (id: string): TappaPercorso => `pratica:${id}`
export const idPraticaDi = (t: string): string | null => (t.startsWith('pratica:') ? t.slice(8) : null)

/**
 * IL PERCORSO DEL LAVORO PRIVATO, in ordine: le fasi di progetto accese e le
 * pratiche, come le ha messe chi lavora (una sanatoria prima dello studio di
 * fattibilità, o dopo). Una fase di progetto che non c'è non si propone: si
 * accende quando serve. Finché nessuno l'ha toccato, il percorso proposto è lo
 * studio di fattibilità se c'è un suo computo, poi le pratiche, poi l'esecutivo.
 * Nel pubblico non c'è: le fasi sono quelle del Codice.
 */
export function percorsoDi(l: Lavoro | null | undefined): TappaPercorso[] {
  if (!l || !datiContabilita(l).privato) return []
  const pr = praticheScritte(l)
  const ids = new Set(pr.map((p) => p.id))
  const scritto = datiContabilita(l).percorso
  const valida = (t: unknown): t is TappaPercorso => typeof t === 'string' && ((FASI_PROGETTO_PRIVATO as readonly string[]).includes(t) || ids.has(idPraticaDi(t) ?? ''))
  const base: TappaPercorso[] = Array.isArray(scritto)
    ? scritto.filter(valida)
    : [...(l.revisioni.some((r) => r.tipo === 'computo' && (r.fase ?? 'PFTE') === 'PFTE') ? ['pfte' as const] : []), ...pr.map((p) => tappaPratica(p.id)), 'esecutivo']
  const out = [...new Set(base)]
  // una pratica che il percorso scritto non ha ancora (aggiunta altrove): in fondo
  for (const p of pr) if (!out.includes(tappaPratica(p.id))) out.push(tappaPratica(p.id))
  return out
}

/** Le pratiche del lavoro, nell'ordine del percorso. Nel lavoro pubblico nessuna. */
export function praticheDi(l: Lavoro | null | undefined): Pratica[] {
  const pr = praticheScritte(l)
  if (pr.length < 2) return pr
  const pos = new Map(percorsoDi(l).map((t, i) => [t, i]))
  return [...pr].sort((a, b) => (pos.get(tappaPratica(a.id)) ?? 0) - (pos.get(tappaPratica(b.id)) ?? 0))
}

const scriviPercorso = (l: Lavoro, percorso: TappaPercorso[]): Lavoro => impostaContabilita(l, { percorso })

/** Il nome di una tappa: «Studio di fattibilità», o quello della pratica. */
export function nomeTappa(l: Lavoro | null | undefined, t: TappaPercorso): string {
  const pid = idPraticaDi(t)
  if (!pid) return NOME_FASE_PRIVATO[t as FaseProgettoPrivato]
  const p = praticheScritte(l).find((x) => x.id === pid)
  return p ? nomePratica(l, p) : 'Pratica'
}

/** Sposta una tappa di un posto (d = -1 prima, +1 dopo). */
export function spostaTappa(l: Lavoro, t: TappaPercorso, d: -1 | 1): Lavoro {
  const v = percorsoDi(l)
  const i = v.indexOf(t), j = i + d
  if (i < 0 || j < 0 || j >= v.length) return l
  ;[v[i], v[j]] = [v[j], v[i]]
  return scriviPercorso(l, v)
}

/** Mette una tappa al posto di un'altra (trascinata nell'albero): le altre scorrono. */
export function mettiTappa(l: Lavoro, t: TappaPercorso, al: TappaPercorso): Lavoro {
  const v = percorsoDi(l)
  const i = v.indexOf(t), j = v.indexOf(al)
  if (i < 0 || j < 0 || i === j) return l
  v.splice(i, 1)
  v.splice(j, 0, t)
  return scriviPercorso(l, v)
}

/** Accende una fase di progetto: in fondo al percorso (poi si sposta). */
export function aggiungiFaseProgetto(l: Lavoro, f: FaseProgettoPrivato): Lavoro {
  const v = percorsoDi(l)
  return v.includes(f) ? l : scriviPercorso(l, [...v, f])
}

/** Toglie una tappa dal percorso: una fase di progetto si spegne, una pratica esce dal lavoro. */
export function togliTappa(l: Lavoro, t: TappaPercorso): Lavoro {
  const pid = idPraticaDi(t)
  const v = percorsoDi(l).filter((x) => x !== t)
  return scriviPercorso(pid ? scrivi(l, praticheScritte(l).filter((p) => p.id !== pid)) : l, v)
}
export const praticaDi = (l: Lavoro | null | undefined, id: string): Pratica | undefined => praticheDi(l).find((p) => p.id === id)

/**
 * IL TITOLO DEL LAVORO, per quello che viene dopo le pratiche (la fine dei lavori,
 * l'agibilità): quello dell'ultima pratica. Un lavoro privato senza pratiche è in
 * edilizia libera; nel pubblico non c'è.
 */
export function titoloAbilitativoDi(l: Lavoro | null | undefined): TitoloAbilitativo | undefined {
  if (!l || !datiContabilita(l).privato) return undefined
  const pr = praticheDi(l)
  return pr.length ? pr[pr.length - 1].tipo : 'libera'
}

/** Il nome della pratica: il suo, o quello del tipo; con il numero se ce n'è più d'una dello stesso tipo. */
export function nomePratica(l: Lavoro | null | undefined, p: Pratica): string {
  if (p.nome) return p.nome
  const breve = descrittoreTitolo(p.tipo, ambitoDi(l))?.breve ?? 'Pratica'
  const stesse = praticheDi(l).filter((x) => x.tipo === p.tipo && !x.nome)
  return stesse.length > 1 ? `${breve} ${stesse.findIndex((x) => x.id === p.id) + 1}` : breve
}

const scrivi = (l: Lavoro, pratiche: Pratica[]): Lavoro => {
  const { titoloAbilitativo: _, ...resto } = datiContabilita(l)
  return { ...l, contabilita: { ...resto, pratiche } }
}

export function aggiungiPratica(l: Lavoro, tipo: TitoloAbilitativo, patch: Partial<Omit<Pratica, 'id' | 'tipo'>> = {}): { lavoro: Lavoro; id: string } {
  if (tipo === 'libera') throw new Error('L\'edilizia libera non ha una pratica')
  const id = nuovoId('pratica')
  const x = scrivi(l, [...praticheScritte(l), { ...patch, id, tipo }])
  // un percorso già scelto: la pratica nuova in fondo. Se no resta quello proposto (le pratiche prima dell'esecutivo)
  return { lavoro: Array.isArray(datiContabilita(l).percorso) ? scriviPercorso(x, [...percorsoDi(l), tappaPratica(id)]) : x, id }
}

export function modificaPratica(l: Lavoro, id: string, patch: Partial<Omit<Pratica, 'id'>>): Lavoro {
  return scrivi(l, praticheScritte(l).map((p) => {
    if (p.id !== id) return p
    const q: Pratica = { ...p, ...patch }
    if (q.tipo === 'libera') q.tipo = p.tipo
    for (const k of ['nome', 'data', 'estremi', 'computo'] as const) if (!q[k]?.trim()) delete q[k]
    return q
  }))
}

export const togliPratica = (l: Lavoro, id: string): Lavoro => togliTappa(l, tappaPratica(id))

/** Sposta una pratica di un posto nel percorso (d = -1 prima, +1 dopo). */
export const spostaPratica = (l: Lavoro, id: string, d: -1 | 1): Lavoro => spostaTappa(l, tappaPratica(id), d)

/** Il computo di una pratica, se c'è ancora fra le revisioni del lavoro. */
export function computoPratica(l: Lavoro | null | undefined, p: Pratica): Lavoro['revisioni'][number] | null {
  if (!l || !p.computo) return null
  return l.revisioni.find((r) => r.id === p.computo && r.tipo === 'computo') ?? null
}

/** Per i test e per le scelte: ogni pratica nasce con i dati scritti a parte. */
export const conPratiche = (l: Lavoro, pratiche: Pratica[]): Lavoro => impostaContabilita(l, { pratiche })
