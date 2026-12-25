/**
 * L'INCARICO: che cosa fa lo studio in questo lavoro. Non sempre tutto il
 * lavoro: a volte solo il coordinamento della sicurezza (PSC, fascicolo, costi
 * della sicurezza, i verbali del CSE) di un'opera progettata e diretta da altri,
 * a volte solo il progetto, o solo la direzione dei lavori.
 *
 * L'incarico è un insieme di RUOLI. Ogni elaborato e atto di Documenti ha il suo
 * ruolo (shared/documenti/catalogo.ts, `ruoliVoce`): quelli del mio incarico si
 * preparano qui, quelli degli altri restano nell'elenco come «di altri», da
 * allegare se servono. Lavoro mostra il contratto, la contabilità e il cantiere
 * solo a chi dirige o collauda i lavori.
 *
 * Un lavoro che non lo dichiara è un incarico completo, come prima. «Tutte le
 * fasi» le mostra tutte senza cambiare l'incarico. Spegnere un ruolo non
 * cancella niente: i dati restano nel lavoro e tornano riaccendendolo.
 *
 * PURO.
 */
import type { Lavoro } from './modello'

export type Ruolo = 'progettista' | 'dl' | 'csp' | 'cse' | 'collaudatore'

export interface Incarico {
  ruoli: Ruolo[]
  /** Mostra tutte le fasi, anche quelle degli altri (l'incarico non cambia). */
  tutte?: boolean
}

export const RUOLI: { id: Ruolo; etichetta: string; breve: string; nota: string }[] = [
  { id: 'progettista', etichetta: 'Progettista', breve: 'progetto', nota: 'PFTE ed esecutivo: computo, quadro economico, relazioni, capitolato, elaborati grafici' },
  { id: 'dl', etichetta: 'Direttore dei lavori', breve: 'direzione lavori', nota: 'contratto, consegna, SAL, perizie, conto finale, giornale e atti di cantiere' },
  { id: 'csp', etichetta: 'Coordinatore per la progettazione (CSP)', breve: 'CSP', nota: 'deve: PSC, fascicolo dell\'opera, stima dei costi della sicurezza; può: preparare la notifica preliminare per il committente' },
  { id: 'cse', etichetta: 'Coordinatore per l\'esecuzione (CSE)', breve: 'CSE', nota: 'deve: verifica dei POS, riunioni e sopralluoghi, segnalazioni e sospensioni, PSC e fascicolo adeguati ai lavori; può: preparare la notifica preliminare per il committente' },
  { id: 'collaudatore', etichetta: 'Collaudatore', breve: 'collaudo', nota: 'certificato di regolare esecuzione o di collaudo, sulla contabilità del direttore dei lavori' },
]
const TUTTI: Ruolo[] = RUOLI.map((r) => r.id)

/** Gli incarichi più comuni, da scegliere con un clic (poi si ritoccano ruolo per ruolo). */
export const PROFILI: { id: string; titolo: string; ruoli: Ruolo[] }[] = [
  { id: 'completo', titolo: 'Tutto il lavoro: progetto, direzione lavori e sicurezza', ruoli: TUTTI },
  { id: 'progetto-dl', titolo: 'Progetto e direzione dei lavori', ruoli: ['progettista', 'dl'] },
  { id: 'progetto', titolo: 'Solo il progetto', ruoli: ['progettista'] },
  { id: 'dl', titolo: 'Solo la direzione dei lavori', ruoli: ['dl'] },
  // la sicurezza sono due incarichi distinti (D.Lgs. 81/2008 artt. 91 e 92); chi li ha tutti e due li sceglie insieme
  { id: 'csp', titolo: 'CSP: PSC, fascicolo e costi della sicurezza', ruoli: ['csp'] },
  { id: 'cse', titolo: 'CSE: verifica dei POS, riunioni, sopralluoghi e segnalazioni', ruoli: ['cse'] },
  { id: 'sicurezza', titolo: 'CSP e CSE, tutti e due gli incarichi', ruoli: ['csp', 'cse'] },
  { id: 'collaudo', titolo: 'Collaudo o certificato di regolare esecuzione', ruoli: ['collaudatore'] },
]


export function normalizzaIncarico(x: unknown): Incarico | undefined {
  if (!x || typeof x !== 'object') return undefined
  const o = x as Record<string, unknown>
  const ruoli = Array.isArray(o.ruoli) ? TUTTI.filter((r) => (o.ruoli as unknown[]).includes(r)) : []
  if (!ruoli.length) return undefined
  return { ruoli, ...(o.tutte === true ? { tutte: true } : {}) }
}

/** L'incarico dichiarato (undefined: non dichiarato, cioè tutto). */
export const incaricoDi = (l: Lavoro | null | undefined): Incarico | undefined => normalizzaIncarico(l?.contabilita?.incarico)

/**
 * I ruoli di cui mostrare il lavoro: null = tutti (incarico non dichiarato, o
 * «tutte le fasi»). Chi chiede «è mio?» con null risponde sempre sì.
 */
export function ruoliAttivi(l: Lavoro | null | undefined): Set<Ruolo> | null {
  const i = incaricoDi(l)
  return !i || i.tutte ? null : new Set(i.ruoli)
}
export const haRuolo = (ruoli: Set<Ruolo> | null, ...r: Ruolo[]): boolean => !ruoli || r.some((x) => ruoli.has(x))

/** Il profilo che corrisponde ai ruoli, se ce n'è uno. */
export function profiloDi(i: Incarico | undefined): (typeof PROFILI)[number] | undefined {
  const r = i ? [...i.ruoli].sort().join() : [...TUTTI].sort().join()
  return PROFILI.find((p) => [...p.ruoli].sort().join() === r)
}

/** Un ruolo acceso o spento; spenti tutti, l'incarico torna completo (non dichiarato). */
export function cambiaRuolo(i: Incarico | undefined, r: Ruolo, on: boolean): Incarico | undefined {
  const prima = new Set(i ? i.ruoli : TUTTI)
  if (on) prima.add(r); else prima.delete(r)
  const ruoli = TUTTI.filter((x) => prima.has(x))
  if (!ruoli.length || ruoli.length === TUTTI.length) return undefined
  return { ruoli, ...(i?.tutte ? { tutte: true } : {}) }
}

/** In una riga: «CSP e CSE», «progetto e direzione lavori». */
export function descriviIncarico(i: Incarico | undefined): string {
  if (!i) return 'incarico completo'
  const p = profiloDi(i)
  if (p && p.id === 'completo') return 'incarico completo'
  const b = RUOLI.filter((r) => i.ruoli.includes(r.id)).map((r) => r.breve)
  return b.length > 1 ? `${b.slice(0, -1).join(', ')} e ${b[b.length - 1]}` : b[0]
}
