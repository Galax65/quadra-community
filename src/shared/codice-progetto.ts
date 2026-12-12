/**
 * IL CODICE DEL PROGETTO (es. «FSC4», «BDA13», «FR12»): si scrive nei dati del
 * lavoro e marca tutto quello che esce dal programma.
 *
 * Dopo il codice va il numero dell'EMISSIONE a cui il documento appartiene, a
 * due cifre: «FSC4_00» la prima, «FR12_01», «BDA13_03» (shared/documenti/emissioni.ts).
 * Solo i documenti emessi lo portano; una copia di lavoro ha il codice da solo.
 *
 * - Nei file salvati: «<codice>_<NN> <AAMMGG> <nome del documento>.<ext>», per
 *   esempio «FSC4_01 260918 A Relazione generale.pdf». La data è quella del
 *   salvataggio: in una cartella i file si mettono in fila da soli.
 * - Nelle stampe: nell'intestazione, nel piè di ogni pagina (PDF) e nel
 *   cartiglio degli atti.
 *
 * Chi ha il lavoro (Lavoro, Documenti) dice da dove leggere il codice
 * (`fonteCodiceProgetto`) e, mentre emette, il numero dell'emissione
 * (`fonteEmissioneProgetto`); chi salva o stampa li legge da qui.
 */

let _fonte: () => string | null | undefined = () => ''
let _emissione: () => number | null | undefined = () => null

/** Da dove si legge il codice del lavoro aperto (una funzione: il lavoro cambia). */
export function fonteCodiceProgetto(f: (() => string | null | undefined) | null): void { _fonte = f ?? (() => '') }

/** Il numero dell'emissione che si sta facendo, o null (copia di lavoro). */
export function fonteEmissioneProgetto(f: (() => number | null | undefined) | null): void { _emissione = f ?? (() => null) }

/** Il numero dell'emissione che si sta facendo, o null. */
export function emissioneProgetto(): number | null {
  const n = _emissione()
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : null
}

/** Il codice con l'emissione: «FSC4» e 1 → «FSC4_01»; senza emissione resta il codice; senza codice ''. */
export function codiceConEmissione(codice: string, emissione: number | null | undefined): string {
  const c = pulisciCodice(codice)
  if (!c) return ''
  return emissione == null || !Number.isFinite(emissione) || emissione < 0 ? c : `${c}_${String(Math.floor(emissione)).padStart(2, '0')}`
}

/** Il codice del lavoro aperto con l'emissione che si sta facendo ('' senza codice). */
export function siglaProgetto(): string { return codiceConEmissione(codiceProgetto(), emissioneProgetto()) }

/** Il codice del lavoro aperto, ripulito ('' se non c'è). */
export function codiceProgetto(): string { return pulisciCodice(_fonte()) }

/** Un codice scritto a mano: senza spazi ai lati né caratteri che un nome di file non può avere. */
export function pulisciCodice(c: unknown): string {
  return String(c ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim()
}

const due = (n: number): string => String(n).padStart(2, '0')

/** La data come AAMMGG (18 settembre 2026 → «260918»). */
export function aammgg(d: Date = new Date()): string {
  return `${due(d.getFullYear() % 100)}${due(d.getMonth() + 1)}${due(d.getDate())}`
}

/**
 * IL NOME DI UN FILE ESPORTATO: «<codice>_<NN> <AAMMGG> <nome>.<ext>». NN è
 * l'emissione data (null = nessuna) o, se non è data, quella che si sta
 * facendo; una copia di lavoro ha il codice da solo. Senza codice resta la
 * data davanti. Toglie i caratteri che un nome di file non può avere; un nome
 * che porta già il prefisso non lo prende due volte.
 */
export function nomeFileProgetto(nome: string, o: { codice?: string; data?: Date; emissione?: number | null } = {}): string {
  const codice = pulisciCodice(o.codice ?? codiceProgetto())
  const emissione = o.emissione === undefined ? emissioneProgetto() : o.emissione
  const m = /^(.*?)(\.[A-Za-z0-9]{1,5})?$/.exec(String(nome ?? '').trim()) as RegExpExecArray
  const ext = (m[2] || '').toLowerCase()
  const base = m[1].replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim() || 'documento'
  const gia = new RegExp(`^${codice ? `${codice.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(_\\d{2})? ` : ''}\\d{6} `)
  if (gia.test(base)) return `${base}${ext}`
  const prefisso = [codiceConEmissione(codice, emissione), aammgg(o.data)].filter(Boolean).join(' ')
  return `${prefisso} ${base}${ext}`
}
