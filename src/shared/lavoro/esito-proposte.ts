/**
 * CHE FINE HANNO FATTO LE PROPOSTE dell'assistente: accettate, scartate, ritirate, cosa per cosa.
 *
 * Si scrive nel momento della decisione, nello stesso stato che tiene le proposte (il lavoro, e
 * Documenti per le sue): così resta nel file `.quadra`, e «Annulla» annulla anche l'esito. Quello
 * che è deciso si ricava dal confronto: le cose che erano in attesa e non lo sono più.
 * L'assistente lo legge con `esito_proposte` (scripts/mcp/strumenti.ts).
 *
 * PURO (la data la passa chi chiama, o è adesso).
 */
import type { Lavoro } from './modello'
import { type PacchettoProposte, quantitaProposta } from './proposte'
import { descriviAtto, descriviCompleta, descriviGiorno, descriviLista, descriviMisuraSal, descriviModifica, descriviRiserva, revisioneDelleModifiche } from './proposte-cantiere'
import { descriviArticolo, descriviCrono, descriviPratica } from './proposte-progetto'

export type Decisione = 'accettata' | 'scartata' | 'ritirata'
export interface EsitoRiga {
  tipo: string; id: string; cosa: string; stato: Decisione
  /** Quando si è deciso (ms). */
  quando: number
  /** Corretta dall'utente prima di accettarla: il valore con cui è entrata. */
  finale?: string
}
export interface EsitoPacchetto { id: string; da: string; ts: number; titolo?: string; righe: EsitoRiga[]; /** Ritirata perché un'altra ne ha preso il posto. */ sostituitaDa?: string }

/** Quanti pacchetti decisi si ricordano: i più vecchi escono, il file non cresce senza fine. */
const RICORDATI = 100
const corto = (t: string, n = 200): string => (t.length > n ? `${t.slice(0, n)}…` : t)

export interface Cosa { id: string; cosa: string; finale?: string }
/** Le cose di un pacchetto per Lavoro, per tipo, ognuna detta in una riga. */
export function coseDelPacchetto(l: Lavoro, p: PacchettoProposte): Record<string, Cosa[]> {
  const rev = revisioneDelleModifiche(l, p)?.id ?? null
  const q = (n?: number): string => (n == null ? '' : ` × ${n.toLocaleString('it-IT')}`)
  const m = <T extends { id: string }>(xx: T[] | undefined, f: (x: T) => string): Cosa[] => (xx ?? []).map((x) => ({ id: x.id, cosa: f(x) }))
  return {
    voci: (p.voci ?? []).map((v) => ({
      id: v.id, cosa: `${v.codice ?? (v.analisi ? `analisi ${v.analisi}` : v.descrizione ?? '')}${q(v.quantita)}`,
      ...(v.corretta?.length ? { finale: v.corretta.map((k) => (k === 'codice' ? `codice ${v.codice ?? 'nessuno (nuovo prezzo)'}` : `quantità ${(quantitaProposta(v, l) ?? 0).toLocaleString('it-IT')}`)).join(', ') } : {}),
    })),
    analisi: m(p.analisi, (a) => `${a.codice ? `${a.codice} · ` : ''}${a.descrizione}`),
    testi: m(p.testi, (t) => `${t.documento}: ${t.titolo}`),
    campi: m(p.campi, (c) => `${c.campo} = ${String(c.valore)}`),
    qe: m(p.qe, (r) => r.descrizione),
    modifiche: m(p.modifiche, (x) => { const d = descriviModifica(l, rev, x); return `${d.voce}: ora ${d.ora} → ${d.dopo}` }),
    articoli: m(p.articoli, (x) => { const d = descriviArticolo(l, rev, x); return `${d.articolo}: ${d.cambia.join(', ')}` }),
    modificheAnalisi: m(p.analisiModifiche, (x) => `${x.analisi}${x.righe ? `: ${x.righe.length} righe` : ''}${x.nota ? ` (${x.nota})` : ''}`),
    crono: m(p.crono, (x) => descriviCrono(l, x, p.crono)),
    misureSal: m(p.misureSal, (x) => { const d = descriviMisuraSal(l, x); return `${d.voce}: ${d.dopo}` }),
    atti: m(p.atti, descriviAtto),
    completa: m(p.completa, (x) => { const d = descriviCompleta(l, x); return `${d.atto}: ${d.campi.map((c) => c.campo).join(', ')}` }),
    giornale: m(p.giornale, (x) => descriviGiorno(l, x)),
    economie: m(p.economie, descriviLista),
    riserve: m(p.riserve, descriviRiserva),
    pratiche: m(p.pratiche, (x) => descriviPratica(l, x)),
  }
}

interface ConProposte<P> { proposte?: P[]; esitiProposte?: EsitoPacchetto[] }
type Pk = { id: string; da: string; ts: number; titolo?: string }
/**
 * Scrive in `dopo` l'esito di quello che in `prima` era in attesa e adesso no. `cose` dice che cosa
 * c'è in un pacchetto, `finali` i valori cambiati nell'accettarlo.
 */
export function segnaEsitiDi<P extends Pk, S extends ConProposte<P>>(prima: S, dopo: S, stato: Decisione, cose: (p: P) => Record<string, Cosa[]>, o: { quando?: number; sostituitaDa?: string; finali?: Record<string, string> } = {}): S {
  if (prima.proposte === dopo.proposte) return dopo
  const quando = o.quando ?? Date.now()
  let esiti = dopo.esitiProposte ?? []
  for (const p of prima.proposte ?? []) {
    const ora = dopo.proposte?.find((x) => x.id === p.id)
    if (ora === p) continue
    const restano = new Set(ora ? Object.entries(cose(ora)).flatMap(([t, xx]) => xx.map((x) => `${t}|${x.id}`)) : [])
    const righe = Object.entries(cose(p)).flatMap(([tipo, xx]) => xx.filter((x) => !restano.has(`${tipo}|${x.id}`)).map((x): EsitoRiga => {
      const finale = stato === 'accettata' ? o.finali?.[x.id] ?? x.finale : undefined
      return { tipo, id: x.id, cosa: corto(x.cosa), stato, quando, ...(finale ? { finale: corto(finale) } : {}) }
    }))
    if (!righe.length) continue
    const c = esiti.find((x) => x.id === p.id)
    const nuovo: EsitoPacchetto = { id: p.id, da: p.da, ts: p.ts, ...(p.titolo ? { titolo: p.titolo } : {}), ...(c?.sostituitaDa ? { sostituitaDa: c.sostituitaDa } : o.sostituitaDa ? { sostituitaDa: o.sostituitaDa } : {}), righe: [...(c?.righe ?? []), ...righe] }
    esiti = [...esiti.filter((x) => x.id !== p.id), nuovo]
  }
  return esiti === dopo.esitiProposte || !esiti.length ? dopo : { ...dopo, esitiProposte: esiti.slice(-RICORDATI) }
}
/** Per il lavoro: `segnaEsiti(l, accetta…(l, …), 'accettata')`. */
export const segnaEsiti = (prima: Lavoro, dopo: Lavoro, stato: Decisione, o: { quando?: number; sostituitaDa?: string } = {}): Lavoro =>
  segnaEsitiDi<PacchettoProposte, Lavoro>(prima, dopo, stato, (p) => coseDelPacchetto(prima, p), o)

/** Gli esiti letti da un file: quello che non è un esito si salta. */
export function normalizzaEsiti(x: unknown): EsitoPacchetto[] {
  const S = (v: unknown): string => (typeof v === 'string' ? v : ''), N = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  return (Array.isArray(x) ? x : []).flatMap((p: Record<string, unknown> | null): EsitoPacchetto[] => {
    if (!p || !S(p.id) || !Array.isArray(p.righe)) return []
    const righe = p.righe.flatMap((r: Record<string, unknown> | null): EsitoRiga[] => (r && S(r.id) && ['accettata', 'scartata', 'ritirata'].includes(S(r.stato))
      ? [{ tipo: S(r.tipo), id: S(r.id), cosa: S(r.cosa), stato: r.stato as Decisione, quando: N(r.quando), ...(S(r.finale) ? { finale: S(r.finale) } : {}) }] : []))
    return righe.length ? [{ id: S(p.id), da: S(p.da), ts: N(p.ts), ...(S(p.titolo) ? { titolo: S(p.titolo) } : {}), ...(S(p.sostituitaDa) ? { sostituitaDa: S(p.sostituitaDa) } : {}), righe }] : []
  })
}

export type StatoPacchetto = 'in attesa' | 'accettata' | 'accettata in parte' | 'scartata' | 'ritirata'
/** Lo stato di un pacchetto intero: `attesa` = quante cose aspettano ancora. */
export function statoPacchetto(righe: Pick<EsitoRiga, 'stato'>[], attesa: number): StatoPacchetto {
  const n = (s: Decisione): number => righe.filter((r) => r.stato === s).length
  if (n('accettata')) return n('accettata') === righe.length && !attesa ? 'accettata' : 'accettata in parte'
  if (attesa || !righe.length) return 'in attesa'
  return n('ritirata') ? 'ritirata' : 'scartata'
}
