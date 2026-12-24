/**
 * IL CONTROLLO ALL'APERTURA di un .quadra: è intero, e questa versione di Quadra lo capisce? Guarda
 * la struttura (formato, richiami fra le parti), non il contenuto: quello è dei controlli del lavoro.
 * E il riassunto di un file per lo storico dei salvataggi: revisione, importo, SAL. Modulo PURO.
 */
import type { AppDelFile, ProgettoQuadra } from '../progetto-quadra'
import { QUADRA_PROJECT_VERSION } from '../progetto-quadra'
import { importiRevisione, sigla, type Lavoro, type Revisione } from './modello'

/** `blocca`: aprirlo perderebbe dei dati, non si apre. `avvisi`: si apre, ma prima lo si dice. */
export interface EsitoFile { blocca?: string; avvisi: string[] }

/** Confronta «3.9.0» e «3.11.0» numero per numero; quello che non è un numero vale zero. */
export function confrontaVersioni(a: string, b: string): number {
  const n = (s: string): number[] => s.split(/[.-]/).map((x) => Number.parseInt(x, 10) || 0), x = n(a), y = n(b)
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return Math.sign(d) }
  return 0
}

const elenco = (x: unknown): x is Record<string, unknown>[] => Array.isArray(x) && x.every((y) => !!y && typeof y === 'object')
const doppi = (xx: string[]): number => xx.length - new Set(xx).size

export function controllaFile(p: ProgettoQuadra, app?: AppDelFile): EsitoFile {
  const avvisi: string[] = [], nuovo = 'È stato salvato con una versione di Quadra più recente, in un formato che questa non conosce. Aggiorna Quadra, poi riaprilo.'
  const formato = (x: unknown): number => { const v = (x as { versione?: unknown } | null | undefined)?.versione; return typeof v === 'number' ? v : 1 }
  if (p.v > QUADRA_PROJECT_VERSION || Object.values(p.tools).some((s) => formato(s) > 1)) return { blocca: nuovo, avvisi }
  if (p.app && app && p.app.edizione === app.edizione && confrontaVersioni(p.app.versione, app.versione) > 0) {
    avvisi.push(`È stato salvato con Quadra ${p.app.versione}, qui c'è la ${app.versione}: quello che questa versione non conosce non si vede, e salvando si può perdere. Meglio aggiornare Quadra.`)
  }
  const l = p.tools.lavoro as Partial<Lavoro> | undefined
  if (!l) return { avvisi }
  if (![l.revisioni, l.avanzamenti].every((x) => x === undefined || elenco(x)) || (l.revisioni ?? []).some((r) => !elenco(r.voci) || !elenco(r.articoli)) || (l.avanzamenti ?? []).some((a) => !elenco(a.righe))) {
    return { blocca: 'Il file si legge, ma il lavoro dentro è rovinato: mancano le voci o l\'elenco prezzi di una revisione.', avvisi }
  }
  const rr = l.revisioni ?? [], aa = l.avanzamenti ?? [], ids = new Set(rr.map((r) => r.id))
  if (doppi([...rr, ...aa].map((x) => x.id))) avvisi.push('Due parti del lavoro (revisioni o SAL) hanno lo stesso identificativo: aprendone una può comparire l\'altra.')
  for (const r of rr) {
    const d = doppi(r.voci.map((v) => v.id)), art = new Set(r.articoli.map((a) => a.id)), senza = r.voci.filter((v) => !art.has(v.articolo)).length
    if (d) avvisi.push(`${sigla(r.numero)}: ${d === 1 ? 'una voce ripete' : `${d} voci ripetono`} l'identificativo di un'altra.`)
    if (senza) avvisi.push(`${sigla(r.numero)}: ${senza === 1 ? 'una voce rimanda' : `${senza} voci rimandano`} a un articolo che nell'elenco prezzi non c'è, e nel totale non ${senza === 1 ? 'conta' : 'contano'}.`)
  }
  for (const a of aa) if (!ids.has(a.leggeDa)) avvisi.push(`Il SAL n. ${a.n} prende i prezzi da una revisione che nel file non c'è.`)
  return { avvisi }
}

/** Che cosa c'è in un file, in una riga: per riconoscere una versione nell'elenco. */
export interface RiassuntoFile { revisione: string; voci: number; importo: number | null; sal: number }
export function riassuntoFile(p: ProgettoQuadra): RiassuntoFile {
  const l = p.tools.lavoro as Lavoro | undefined, vuoto = { revisione: 'senza computo', voci: 0, importo: null, sal: 0 }
  const r = [...(l?.revisioni ?? [])].sort((a, b) => a.ordine - b.ordine).at(-1)
  if (!l || !r) return vuoto
  const che = (x: Revisione): string => (x.tipo === 'computo' ? x.fase ?? 'computo' : x.tipo)
  return { revisione: `${sigla(r.numero)} · ${che(r)}`, voci: r.voci.length, importo: importiRevisione(r).totale, sal: (l.avanzamenti ?? []).length }
}
