/**
 * I CAMPI DEL LAVORO che si compilano a mano: i dati generali e quelli del
 * contratto e della contabilità (le parti, gli atti a monte, i tempi, i
 * pagamenti). Un elenco solo, con etichetta, gruppo e tipo, da cui:
 *  - l'assistente IA legge che cosa è compilato e che cosa manca (campi_lavoro);
 *  - propone un valore, che entra solo se l'utente lo accetta (proposte.ts);
 *  - i controlli dicono che cosa manca per la fase del lavoro (controlli.ts).
 * Modulo PURO: niente DOM.
 */
import { CAMPI_DATI_GENERALI, type CampoDatiGenerali } from '../dati-generali'
import type { Lavoro } from './modello'
import type { DatiContabilita } from './contabilita'
import { AMBITI_NORMATIVI } from './normativa'

export type TipoCampo = 'testo' | 'data' | 'numero' | 'si-no' | 'scelta'

export interface CampoLavoro {
  /** «dati.cup», «contabilita.dataConsegna». */
  id: string
  etichetta: string
  gruppo: string
  tipo: TipoCampo
  /** Vale solo per un lavoro pubblico, o solo per uno privato. */
  solo?: 'pubblico' | 'privato'
  /** Unità o forma, per chi propone («gg/mm/aaaa», «giorni», «%»). */
  forma?: string
  /** Per una scelta: i valori ammessi, con il loro nome. */
  opzioni?: [string, string][]
}

type ChiaveContabilita = keyof DatiContabilita
const CONTABILITA: [ChiaveContabilita, string, string, TipoCampo, ('pubblico' | 'privato')?, string?][] = [
  ['impresaSede', 'Sede dell\'impresa', 'Impresa', 'testo'],
  ['impresaCF', 'Codice fiscale / P.IVA dell\'impresa', 'Impresa', 'testo'],
  ['impresaPec', 'PEC dell\'impresa', 'Impresa', 'testo'],
  ['direttoreCantiere', 'Direttore tecnico di cantiere', 'Impresa', 'testo'],
  ['rappresentante', 'Rappresentante dell\'impresa', 'Impresa', 'testo'],
  ['rappresentanteQualita', 'In qualità di', 'Impresa', 'testo'],
  ['inps', 'INPS (matricola e sede)', 'Impresa', 'testo', 'pubblico'],
  ['inail', 'INAIL (codice ditta e sede)', 'Impresa', 'testo', 'pubblico'],
  ['cassaEdile', 'Cassa edile (codice e sede)', 'Impresa', 'testo', 'pubblico'],
  ['cciaa', 'Camera di commercio (iscrizione e sede)', 'Impresa', 'testo', 'pubblico'],
  ['rea', 'REA (numero e sede)', 'Impresa', 'testo', 'pubblico'],
  ['committenteCF', 'Codice fiscale della stazione appaltante', 'Committente', 'testo', 'pubblico'],
  ['segretarioRogante', 'Segretario comunale (ufficiale rogante)', 'Committente', 'testo', 'pubblico'],
  ['ufficioRup', 'Ufficio del RUP', 'Committente', 'testo', 'pubblico'],
  ['pecCommittente', 'PEC del committente', 'Committente', 'testo'],
  ['approvazioneProgetto', 'Approvazione del progetto (atto)', 'Atti a monte', 'testo', 'pubblico'],
  ['prorogaPrezzario', 'Proroga del prezzario (fino a quando, atto)', 'Atti a monte', 'testo', 'pubblico'],
  ['aggiudicazione', 'Aggiudicazione (atto)', 'Atti a monte', 'testo', 'pubblico'],
  ['numeroContratto', 'Numero del contratto (repertorio)', 'Contratto', 'testo'],
  ['dataStipula', 'Data di stipula', 'Contratto', 'data', undefined, 'gg/mm/aaaa'],
  ['registrazione', 'Registrazione del contratto', 'Contratto', 'testo', 'pubblico'],
  ['importoOfferta', 'Importo dei lavori offerto (netto)', 'Contratto', 'numero', undefined, '€'],
  ['dataConsegna', 'Data di consegna dei lavori', 'Tempi', 'data', undefined, 'gg/mm/aaaa'],
  ['giorniUtili', 'Tempo utile', 'Tempi', 'numero', undefined, 'giorni'],
  ['dataInizioLavori', 'Data di inizio dei lavori', 'Tempi', 'data', undefined, 'gg/mm/aaaa'],
  ['dataUltimazione', 'Data di ultimazione', 'Tempi', 'data', undefined, 'gg/mm/aaaa'],
  ['penalePerMille', 'Penale giornaliera', 'Pagamenti', 'numero', undefined, '‰'],
  ['anticipazionePct', 'Anticipazione', 'Pagamenti', 'numero', undefined, '%'],
  ['ritenutaPct', 'Ritenuta di garanzia', 'Pagamenti', 'numero', undefined, '%'],
  ['ivaPct', 'Aliquota IVA', 'Pagamenti', 'numero', undefined, '%'],
  ['importoMinimoSal', 'Importo minimo del SAL', 'Pagamenti', 'numero', undefined, '€'],
  ['articoloCapitolato', 'Articolo del capitolato sui pagamenti', 'Pagamenti', 'testo'],
  ['durcData', 'Data del DURC', 'Pagamenti', 'data', 'pubblico', 'gg/mm/aaaa'],
]

const SOLO_PUBBLICO: CampoDatiGenerali[] = ['cup', 'cig', 'rup']
const SOLO_PRIVATO: CampoDatiGenerali[] = ['altriIntestatari']

export const CAMPI_LAVORO: CampoLavoro[] = [
  ...CAMPI_DATI_GENERALI.map((c): CampoLavoro => ({
    id: `dati.${c.chiave}`, etichetta: c.etichetta, gruppo: c.gruppo, tipo: c.chiave === 'data' ? 'data' : 'testo',
    ...(SOLO_PUBBLICO.includes(c.chiave) ? { solo: 'pubblico' as const } : SOLO_PRIVATO.includes(c.chiave) ? { solo: 'privato' as const } : {}),
    ...(c.chiave === 'data' ? { forma: 'gg/mm/aaaa' } : {}),
  })),
  ...CONTABILITA.map(([k, etichetta, gruppo, tipo, solo, forma]): CampoLavoro => ({
    id: `contabilita.${String(k)}`, etichetta, gruppo, tipo, ...(solo ? { solo } : {}), ...(forma ? { forma } : {}),
  })),
]

CAMPI_LAVORO.push({
  id: 'contabilita.ambitoNormativo', etichetta: 'Normativa edilizia', gruppo: 'Opera', tipo: 'scelta', solo: 'privato',
  opzioni: AMBITI_NORMATIVI.filter((a) => a.stato === 'attivo').map((a) => [a.id, `${a.nome} (${a.legge})`]),
})

export const campoLavoro = (id: string): CampoLavoro | undefined => CAMPI_LAVORO.find((c) => c.id === id)

export const ePrivato = (l: Lavoro): boolean => !!l.contabilita?.privato

/** I campi che valgono per questo lavoro (pubblico o privato). */
export const campiPer = (l: Lavoro): CampoLavoro[] => CAMPI_LAVORO.filter((c) => !c.solo || c.solo === (ePrivato(l) ? 'privato' : 'pubblico'))

export type ValoreCampo = string | number | boolean | null

/** Il valore di un campo (null = vuoto). */
export function valoreCampo(l: Lavoro, id: string): ValoreCampo {
  const c = campoLavoro(id); if (!c) throw new Error(`Campo sconosciuto: ${id}`)
  const [parte, k] = id.split('.') as [string, string]
  const sorgente = (parte === 'dati' ? l.dati : l.contabilita) as Record<string, unknown> | undefined
  const v = sorgente?.[k]
  if (v == null || v === '') return null
  return v as ValoreCampo
}

const DATA = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/

/** «gg/mm/aaaa» → Date (null se non è una data vera). */
export function leggiData(s: unknown): Date | null {
  const m = DATA.exec(String(s ?? '').trim()); if (!m) return null
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]))
  return d.getDate() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 ? d : null
}

/**
 * Il valore ripulito per il tipo del campo, o un errore che dice che cosa non va:
 * una data in gg/mm/aaaa, un numero (anche «1.234,5»), sì/no.
 */
export function valoreValido(c: CampoLavoro, v: unknown): ValoreCampo {
  if (v == null || v === '') return null
  if (c.tipo === 'testo') { const s = String(v).trim(); if (s.length > 2000) throw new Error(`${c.etichetta}: testo troppo lungo`); return s || null }
  if (c.tipo === 'data') {
    const d = String(v).trim().replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1')
    if (!leggiData(d)) throw new Error(`${c.etichetta}: serve una data gg/mm/aaaa (non «${String(v)}»)`)
    const [g, m, a] = d.split('/'); return `${g!.padStart(2, '0')}/${m!.padStart(2, '0')}/${a}`
  }
  if (c.tipo === 'scelta') {
    const k = String(v).trim()
    if (!c.opzioni?.some(([x]) => x === k)) throw new Error(`${c.etichetta}: si sceglie fra ${c.opzioni?.map(([x]) => x).join(', ')} (non «${k}»)`)
    return k
  }
  if (c.tipo === 'numero') {
    const n = typeof v === 'number' ? v : Number(String(v).replace(/[€%‰\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'))
    if (!Number.isFinite(n) || n < 0) throw new Error(`${c.etichetta}: serve un numero (non «${String(v)}»)`)
    return n
  }
  if (typeof v === 'boolean') return v
  if (/^(s[iì]|true|1)$/i.test(String(v))) return true
  if (/^(no|false|0)$/i.test(String(v))) return false
  throw new Error(`${c.etichetta}: serve sì o no`)
}

/** Scrive un campo (valore già controllato da valoreValido). */
export function impostaCampo(l: Lavoro, id: string, v: unknown): Lavoro {
  const c = campoLavoro(id); if (!c) throw new Error(`Campo sconosciuto: ${id}`)
  const valore = valoreValido(c, v)
  const [parte, k] = id.split('.') as [string, string]
  if (parte === 'dati') return { ...l, dati: { ...l.dati, [k]: valore == null ? '' : valore } }
  const cont = { sospensioni: [], proroghe: [], ...(l.contabilita ?? {}) } as DatiContabilita & Record<string, unknown>
  if (valore == null) delete cont[k]; else cont[k] = valore
  return { ...l, contabilita: cont }
}

/** Un valore da mostrare: «12/03/2027», «30 giorni», «sì». */
export function testoValoreCampo(c: CampoLavoro, v: ValoreCampo): string {
  if (v == null) return '—'
  if (typeof v === 'boolean') return v ? 'sì' : 'no'
  if (c.tipo === 'scelta') return c.opzioni?.find(([x]) => x === v)?.[1] ?? String(v)
  if (typeof v === 'number') return `${v.toLocaleString('it-IT', { maximumFractionDigits: 4 })}${c.forma && c.forma !== 'gg/mm/aaaa' ? ` ${c.forma === 'giorni' ? 'giorni' : c.forma}` : ''}`
  return v
}

/** Tutti i campi del lavoro, col valore: per leggere che cosa c'è e che cosa manca. */
export function campiLavoro(l: Lavoro): (CampoLavoro & { valore: ValoreCampo })[] {
  return campiPer(l).map((c) => ({ ...c, valore: valoreCampo(l, c.id) }))
}
