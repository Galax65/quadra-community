/**
 * LO SCAMBIO CON L'APP APERTA, lato server: legge la fotografia del lavoro aperto
 * in Quadra e scrive i pacchetti di proposte. Gli stessi file di ia.js (lato app,
 * CommonJS): tests/mcp/scambio.test.ts tiene d'accordo i due lati.
 */
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Lavoro } from '../../src/shared/lavoro/modello'
import type { PacchettoProposte } from '../../src/shared/lavoro/proposte'

/**
 * `documenti`: lo stato di Documenti (StatoDocumenti), nell'edizione completa e se c'è;
 * `guidati`: i modelli Word dello studio in uso, per genere ({ file, modificato, modello }).
 */
export interface LavoroAperto { ts: number; posto: number; percorso: string | null; nome: string; lavoro: Lavoro; documenti?: unknown; guidati?: Record<string, unknown> }
export interface Destinazione { posto?: number; percorso?: string | null }

export const cartellaIa = (dati: string): string => join(dati, 'ia')
export const cartellaProposte = (dati: string): string => join(cartellaIa(dati), 'proposte')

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
