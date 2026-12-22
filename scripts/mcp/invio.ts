/**
 * MANDARE UN PACCHETTO A QUADRA: lo stesso giro per tutti gli strumenti che propongono.
 * Con «sostituisce» il pacchetto prende il posto di uno mandato prima dallo stesso assistente
 * e ancora in attesa: Quadra toglie il vecchio quando arriva il nuovo, così l'utente non trova
 * mai tutti e due, né può accettare quello superato.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { type PacchettoProposte, contaPacchetto, leggiPacchetto, tagliDi } from '../../src/shared/lavoro/proposte'
import { type Destinazione, type LavoroAperto, cartellaProposte, ritiraProposte, scriviProposte } from './scambio'
import { togliAllegatiDi } from './allegati'
import type { ConfigMcp } from './tipi'

export const P_SOSTITUISCE = { type: 'string', description: 'L\'id di un tuo pacchetto ancora in attesa che questo sostituisce: Quadra toglie il vecchio quando arriva il nuovo. Mandalo intero, non solo quel che cambia' }

type InDocumenti = { id?: string; da?: string; ts?: number; titolo?: string; quante?: number; documenti?: unknown[] }
export const pacchettiDocumenti = (ap: LavoroAperto): InDocumenti[] => {
  const p = (ap.documenti as { proposte?: unknown } | undefined)?.proposte
  return Array.isArray(p) ? p.filter((x): x is InDocumenti => !!x && typeof x === 'object') : []
}

/** I pacchetti già mandati per questo lavoro che Quadra non ha ancora preso. */
export function pacchettiInArrivo(dati: string | undefined, d: Destinazione): PacchettoProposte[] {
  if (!dati) return []
  let nomi: string[] = []
  try { nomi = readdirSync(cartellaProposte(dati)) } catch { return [] }
  return nomi.filter((n) => n.endsWith('.json')).flatMap((n) => {
    try {
      const o = JSON.parse(readFileSync(join(cartellaProposte(dati), n), 'utf8')) as { destinazione?: Destinazione; pacchetto?: unknown }
      const suo = o.destinazione?.percorso ? o.destinazione.percorso === d.percorso : !d.percorso && o.destinazione?.posto === d.posto
      return suo ? [leggiPacchetto(o.pacchetto)] : []
    } catch { return [] } // un ritiro, o un file a metà
  }).sort((a, b) => a.ts - b.ts)
}

/** L'id del pacchetto da sostituire, controllato: di un altro assistente non si tocca. */
export function daSostituire(a: Record<string, unknown>, cfg: ConfigMcp, ap: LavoroAperto): string | null {
  const id = typeof a['sostituisce'] === 'string' ? a['sostituisce'].trim() : ''
  if (!id) return null
  if (!/^[\w.-]{1,100}$/.test(id)) throw new Error('«sostituisce»: id non valido')
  const da = cfg.cliente || 'Assistente IA'
  const chi = (ap.lavoro.proposte ?? []).find((p) => p.id === id) ?? pacchettiDocumenti(ap).find((p) => p.id === id) ?? pacchettiInArrivo(cfg.dati, ap).find((p) => p.id === id)
  if (chi && chi.da !== da) throw new Error('«sostituisce»: la proposta è di un altro assistente, non la puoi sostituire')
  return id
}

/** Manda il pacchetto; restituisce che ne è stato di quello sostituito, da dire nella risposta. */
export function invia(cfg: ConfigMcp, ap: LavoroAperto, p: PacchettoProposte, sostituisce: string | null = null): Risposta {
  const t = tagliDi(p), testiAccorciati = t.length ? { testiAccorciati: t } : {}
  return { ...manda(cfg, ap, p, sostituisce), ...testiAccorciati }
}
type Risposta = { sostituita?: string; avvisoSostituzione?: string; testiAccorciati?: string[] }
function manda(cfg: ConfigMcp, ap: LavoroAperto, p: PacchettoProposte, sostituisce: string | null): Risposta {
  if (!cfg.dati) throw new Error('Quadra non è collegato (manca QUADRA_DATI)')
  const dest = { posto: ap.posto, percorso: ap.percorso }
  p.quante = contaPacchetto(p)
  if (!sostituisce) { scriviProposte(cfg.dati, dest, p); return {} }
  p.sostituisce = sostituisce
  const inLavoro = (ap.lavoro.proposte ?? []).find((x) => x.id === sostituisce)
  const inDocumenti = pacchettiDocumenti(ap).find((x) => x.id === sostituisce)
  const maiPreso = existsSync(join(cartellaProposte(cfg.dati), `${sostituisce}.json`))
  // prima il nuovo, poi via il vecchio: se qualcosa va storto a metà, l'utente ne trova uno di troppo e non uno di meno
  scriviProposte(cfg.dati, dest, p)
  if (!maiPreso && !inLavoro && !inDocumenti) {
    return { avvisoSostituzione: `Il pacchetto ${sostituisce} non è più in attesa: l'utente l'ha già accettato o scartato. Questo entra come una proposta nuova: controlla che non ripeta quello che nel lavoro c'è già.` }
  }
  // non ancora arrivato, o dall'altra parte (Lavoro invece di Documenti): lo toglie una richiesta
  const versoDocumenti = !!p.documenti?.length, versoLavoro = contaPacchetto(p) > (p.documenti?.length ?? 0)
  if (maiPreso) togliAllegatiDi(cfg.dati, sostituisce)
  if (maiPreso || (inLavoro && !versoLavoro) || (inDocumenti && !versoDocumenti)) ritiraProposte(cfg.dati, dest, sostituisce, p.da, { lavoro: !!inLavoro, documenti: !!inDocumenti })
  const restano = inLavoro ? contaPacchetto(inLavoro) : inDocumenti?.documenti?.length ?? 0
  const erano = inLavoro?.quante ?? inDocumenti?.quante
  const decise = maiPreso || erano == null ? 0 : erano - restano
  return {
    sostituita: sostituisce,
    ...(decise > 0 ? { avvisoSostituzione: `${decise} di ${erano} cose del pacchetto ${sostituisce} erano già state accettate o scartate: quelle accettate restano nel lavoro, si sostituisce solo il resto.` } : {}),
  }
}
