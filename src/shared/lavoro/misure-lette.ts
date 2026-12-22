/**
 * LE RIGHE DI MISURA DI UNA VOCE COME SI LEGGONO: descrizione, parti uguali, lunghezza,
 * larghezza, H/peso, quantità, e la misura della tavola a cui la riga è legata. Le usa
 * l'assistente (voci_computo) e il confronto prima/dopo di una proposta, in Quadra e nella
 * risposta del server: gli stessi numeri nei due posti.
 *
 * PURO: niente DOM.
 */
import type { MisurazioneRiga } from '../compositore/misurazioni'
import type { Lavoro, Revisione, Voce } from './modello'
import { codiceRichiamato } from './richiami'

export interface RigaLetta {
  descrizione?: string
  /** Parti uguali. */
  n?: number
  l1?: number
  l2?: number
  /** Altezza o peso. */
  h?: number
  quantita: number
  /** La misura disegnata su una tavola, da cui viene la riga. */
  tavola?: { id: string; nome: string; misura: string }
  /** «Vedi voce»: la quantità di un'altra voce. */
  vediVoce?: string
  /** Il codice, di adesso, della voce richiamata. */
  voceRichiamata?: string
  /** I fattori scritti come formula (il punto per i decimali): n, l1, l2, h ne danno il valore. */
  formule?: MisurazioneRiga['formule']
}

const r3 = (x: number): number => Math.round(x * 1000) / 1000

export function righeLette(l: Lavoro, misure: MisurazioneRiga[], r?: Revisione | null): RigaLetta[] {
  return misure.map((m) => {
    const out: RigaLetta = { quantita: r3(m.quantita) }
    if (m.descrizione) out.descrizione = m.descrizione
    for (const k of ['n', 'l1', 'l2', 'h'] as const) if (m[k] != null) out[k] = m[k]!
    if (m.vediVoce) { out.vediVoce = m.vediVoce; const c = r ? codiceRichiamato(r, m) : ''; if (c) out.voceRichiamata = c }
    if (m.formule && Object.values(m.formule).some(Boolean)) out.formule = { ...m.formule }
    if (m.pdf) {
      const t = (l.tavole ?? []).find((x) => x.id === m.pdf!.tavola)
      out.tavola = { id: m.pdf.tavola, nome: t?.nome ?? '(tavola tolta dal lavoro)', misura: t?.misure.find((x) => x.id === m.pdf!.misura)?.nome ?? m.pdf.misura }
    }
    return out
  })
}

const it = (x: number): string => r3(x).toLocaleString('it-IT')

/** Una riga in una riga: «piazza: 2 × 5 × 4 = 40 (tavola Pianta · A3)». */
export function testoRiga(r: RigaLetta): string {
  const ff = (['n', 'l1', 'l2', 'h'] as const).filter((k) => r[k] != null)
  const fattori = ff.map((k) => { const f = r.formule?.[k]?.replace(/\./g, ','); return f ? (ff.length > 1 ? `(${f})` : f) : it(r[k]!) })
  const descrizione = [r.descrizione, r.vediVoce ? `(vedi voce ${r.voceRichiamata ?? r.vediVoce})` : ''].filter(Boolean).join(' ')
  return `${descrizione ? `${descrizione}: ` : ''}${fattori.length > 1 || (ff.length && r.formule?.[ff[0]!]) ? `${fattori.join(' × ')} = ` : ''}${it(r.quantita)}${r.tavola ? ` (tavola ${r.tavola.nome.replace(/\.(pdf|dxf)$/i, '')} · ${r.tavola.misura})` : ''}`
}

/**
 * L'impronta di quello che misura una voce: se cambia dopo la proposta, le righe nuove
 * sostituirebbero righe che l'assistente non ha visto.
 */
export function improntaMisure(v: Pick<Voce, 'misure' | 'quantita'>): string {
  let h = 5381
  const x = v.misure?.length
    ? v.misure.map((m) => [m.descrizione ?? '', m.n ?? null, m.vediVoce ?? m.l1 ?? null, m.l2 ?? null, m.h ?? null, m.vediVoce ? null : r3(m.quantita)])
    : r3(v.quantita ?? 0)
  for (const c of JSON.stringify(x)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0
  return h.toString(36)
}
