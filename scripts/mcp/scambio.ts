/**
 * LO SCAMBIO CON L'APP APERTA, lato server: legge la fotografia del lavoro aperto
 * in Quadra e scrive i pacchetti di proposte. Gli stessi file di ia.js (lato app,
 * CommonJS): tests/mcp/scambio.test.ts tiene d'accordo i due lati.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Lavoro } from '../../src/shared/lavoro/modello'
import type { PacchettoProposte } from '../../src/shared/lavoro/proposte'
import type { ConfigMcp } from './tipi'
import type { StatoProfilo } from '../../src/shared/studio/profilo'

/**
 * `documenti`: lo stato di Documenti (StatoDocumenti), nell'edizione completa e se c'è;
 * `profilo`: quali campi del profilo del tecnico sono compilati (i valori non escono dall'app);
 * `guidati`: i modelli Word dello studio in uso, per genere ({ file, modificato, modello }).
 */
export interface LavoroAperto { ts: number; posto: number; percorso: string | null; nome: string; lavoro: Lavoro; documenti?: unknown; guidati?: Record<string, unknown>; profilo?: StatoProfilo; daSalvare?: boolean }
export interface Destinazione { posto?: number; percorso?: string | null }

export const cartellaIa = (dati: string): string => join(dati, 'ia')
export const cartellaProposte = (dati: string): string => join(cartellaIa(dati), 'proposte')

export const cartellaPrezzariImportati = (dati: string): string => join(cartellaIa(dati), 'prezzari')

/** I prezzari importati dall'utente, copiati dall'app (ia.js): lo slug del file e l'id che hanno in Quadra (`arc:<file>`). */
export function prezzariImportati(dati: string | undefined): { slug: string; id: string }[] {
  if (!dati) return []
  try {
    const o = JSON.parse(readFileSync(join(cartellaPrezzariImportati(dati), 'indice.json'), 'utf8')) as unknown
    return Array.isArray(o) ? o.filter((x): x is { slug: string; id: string } => !!x && typeof x.id === 'string' && typeof x.slug === 'string' && /^[\w.-]+$/.test(x.slug)) : []
  } catch { return [] }
}

/** I lavori recenti di Quadra (ia.js li scrive solo con l'assistente collegato): i percorsi dei file che ci sono ancora. */
export function lavoriRecenti(dati: string | undefined): string[] {
  if (!dati) return []
  try {
    const o = JSON.parse(readFileSync(join(cartellaIa(dati), 'recenti.json'), 'utf8')) as unknown
    return Array.isArray(o) ? o.filter((p): p is string => typeof p === 'string' && existsSync(p)) : []
  } catch { return [] }
}

/** La versione di Quadra che ha scritto la cartella dati (ia.js, scriviApp); assente: un'app che non la diceva. */
export function versioneApp(dati: string | undefined): string | undefined {
  try { const v = (JSON.parse(readFileSync(join(cartellaIa(dati!), 'app.json'), 'utf8')) as { versione?: unknown }).versione; return typeof v === 'string' && v ? v : undefined } catch { return undefined }
}
/** Questo server si fa vedere dall'app: chi è l'assistente e di che versione è il server. Se non riesce, si lavora lo stesso. */
const fileServer = (dati: string): string => join(cartellaIa(dati), `server-${process.pid}.json`)
export function segnalaServer(cfg: ConfigMcp): void {
  if (!cfg.dati) return
  try { mkdirSync(cartellaIa(cfg.dati), { recursive: true }); writeFileSync(fileServer(cfg.dati), JSON.stringify({ pid: process.pid, versione: cfg.versione ?? '', cliente: cfg.cliente ?? '' }), 'utf8') } catch { /* sola lettura */ }
}
export function togliServer(cfg: ConfigMcp): void { if (cfg.dati) try { unlinkSync(fileServer(cfg.dati)) } catch { /* non c'era */ } }

/** I lavori aperti nelle finestre di Quadra, dal più recente. */
export function lavoriAperti(dati: string): LavoroAperto[] {
  let nomi: string[] = []
  try { nomi = readdirSync(cartellaIa(dati)) } catch { return [] }
  const out: LavoroAperto[] = []
  for (const n of nomi) {
    if (!/^aperto-\d+\.json$/.test(n)) continue
    try {
      const o = JSON.parse(readFileSync(join(cartellaIa(dati), n), 'utf8')) as LavoroAperto
      if (o && typeof o === 'object' && o.lavoro && typeof o.lavoro === 'object') out.push(o)
    } catch { /* a metà scrittura: si salta */ }
  }
  return out.sort((a, b) => (b.ts || 0) - (a.ts || 0))
}

/** Mette un pacchetto dove l'app lo vede arrivare. */
export function scriviProposte(dati: string, destinazione: Destinazione, pacchetto: PacchettoProposte): string {
  const file = join(cartellaProposte(dati), `${pacchetto.id}.json`)
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify({ destinazione, pacchetto }), 'utf8')
  renameSync(tmp, file)
  return file
}

/* I pacchetti ritirati prima che Quadra li prendesse: nel lavoro non ne resta traccia, la tiene il server. */
interface Ritirata { id: string; da: string; ts: number; titolo?: string; quando: number; percorso?: string | null; posto?: number }
const fileRitirate = (dati: string): string => join(cartellaIa(dati), 'ritirate.json')
export function ritirate(dati: string, d: Destinazione): Ritirata[] {
  try {
    const o = JSON.parse(readFileSync(fileRitirate(dati), 'utf8')) as Ritirata[]
    return o.filter((x) => x && typeof x.id === 'string' && (x.percorso ? x.percorso === d.percorso : !d.percorso && x.posto === d.posto))
  } catch { return [] }
}
export function segnaRitirata(dati: string, d: Destinazione, p: Pick<PacchettoProposte, 'id' | 'da' | 'ts' | 'titolo'>): void {
  let tutte: Ritirata[] = []
  try { const o = JSON.parse(readFileSync(fileRitirate(dati), 'utf8')) as unknown; if (Array.isArray(o)) tutte = o as Ritirata[] } catch { /* la prima */ }
  try { writeFileSync(fileRitirate(dati), JSON.stringify([...tutte, { id: p.id, da: p.da, ts: p.ts, ...(p.titolo ? { titolo: p.titolo } : {}), quando: Date.now(), percorso: d.percorso ?? null, posto: d.posto }].slice(-100)), 'utf8') } catch { /* sola lettura */ }
}

/**
 * Ritira un pacchetto: se Quadra non l'ha ancora preso si toglie il file; se è già nel lavoro
 * (`presente`) si lascia una richiesta, che la finestra applica se è ancora da rivedere.
 * Solo i pacchetti dello stesso assistente (`da`).
 */
export function ritiraProposte(dati: string, destinazione: Destinazione, id: string, da: string, presente: { lavoro: boolean; documenti: boolean }): 'prima-di-arrivare' | 'chiesto' {
  const file = join(cartellaProposte(dati), `${id}.json`)
  if (existsSync(file)) {
    const p = (JSON.parse(readFileSync(file, 'utf8')) as { pacchetto?: { da?: string } }).pacchetto
    if (p?.da !== da) throw new Error('La proposta è di un altro assistente: non la puoi ritirare')
    unlinkSync(file)
    segnaRitirata(dati, destinazione, p as PacchettoProposte)
    return 'prima-di-arrivare'
  }
  if (!presente.lavoro && !presente.documenti) throw new Error('Non c\'è una proposta in attesa con questo id: è già stata accettata o scartata, o l\'id è sbagliato (parte_lavoro «proposte» le elenca)')
  const rid = `ritiro-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  scriviProposte(dati, destinazione, { id: rid, ts: Date.now(), da, voci: [], ritira: id, ...(presente.documenti ? { documenti: [] } : {}) } as PacchettoProposte)
  return 'chiesto'
}
