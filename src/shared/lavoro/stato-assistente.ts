/**
 * LO STATO DEL COLLEGAMENTO con l'assistente IA, nelle stesse parole per l'assistente (lo
 * strumento `stato_quadra`) e per chi usa Quadra (Impostazioni › Assistente IA): le versioni
 * dell'app e del server, le proposte in attesa per tipo, che cosa da lì non si vede.
 *
 * Dopo un aggiornamento un assistente rimasto aperto parla ancora col server di prima, con gli
 * strumenti di prima: se le versioni non coincidono si dice di riaprirlo.
 *
 * PURO.
 */

/** Che cosa dire se app e server non sono della stessa versione (null: va bene). `app` assente: non si sa. */
export function avvisoVersioni(app: string | undefined, server: string, chi = 'l\'assistente'): string | null {
  if (!app || app === server) return null
  return `Il server che usa ${chi} è della versione ${server}, Quadra della ${app}: gli strumenti possono mancare o essere vecchi. Chiudi e riapri ${chi}`
}

const TIPI: [string, string, string][] = [
  ['voci', 'voce', 'voci'], ['analisi', 'analisi prezzi', 'analisi prezzi'], ['testi', 'testo per i documenti', 'testi per i documenti'], ['campi', 'dato del lavoro', 'dati del lavoro'],
  ['qe', 'riga del quadro economico', 'righe del quadro economico'], ['modifiche', 'modifica a una voce', 'modifiche a voci'], ['misureSal', 'misura del SAL', 'misure del SAL'], ['atti', 'atto', 'atti'],
  ['completa', 'atto da completare', 'atti da completare'], ['giornale', 'giorno del giornale', 'giorni del giornale'], ['economie', 'lista in economia', 'liste in economia'], ['riserve', 'riserva', 'riserve'],
  ['articoli', 'articolo', 'articoli'], ['analisiModifiche', 'modifica a un\'analisi', 'modifiche ad analisi'], ['crono', 'modifica al cronoprogramma', 'modifiche al cronoprogramma'], ['pratiche', 'pratica edilizia', 'pratiche edilizie'],
  ['documenti', 'modifica ai documenti', 'modifiche ai documenti'],
]
/** Quante cose aspettano, per tipo («3 voci», «1 atto»); vuoto se niente. Si contano i pacchetti di Lavoro, di Documenti, e quelli non ancora presi. */
export function proposteInAttesa(pacchetti: unknown[]): string[] {
  return TIPI.flatMap(([k, uno, tanti]) => {
    const n = pacchetti.reduce<number>((s, p) => { const x = (p as Record<string, unknown> | null)?.[k]; return s + (Array.isArray(x) ? x.length : x && typeof x === 'object' ? 1 : 0) }, 0)
    return n ? [`${n} ${n === 1 ? uno : tanti}`] : []
  })
}

/** Il lavoro è salvato? `percorso` null: mai; `daSalvare` assente: un'app che non lo diceva. */
export const salvataggio = (percorso: string | null | undefined, daSalvare?: boolean): string =>
  (!percorso ? 'mai salvato' : daSalvare === undefined ? 'salvato su disco; se ci sono modifiche in sospeso non è leggibile da qui' : daSalvare ? 'ci sono modifiche non ancora salvate' : 'salvato')

/** Una data e ora col fuso di questo computer: 2026-12-22T17:05:09+01:00. */
export function oraColFuso(d: Date): string {
  const f = -d.getTimezoneOffset(), z = (n: number): string => String(Math.trunc(Math.abs(n))).padStart(2, '0')
  return `${new Date(d.getTime() + f * 60000).toISOString().slice(0, 19)}${f < 0 ? '-' : '+'}${z(f / 60)}:${z(f % 60)}`
}

/** Quello che l'assistente non può vedere: si dichiara, non si chiede né si dà per mancante. */
export const NON_LEGGIBILE_DA_QUI = [
  'le generalità del tecnico (nascita, codice fiscale, ordine, iscrizione): si sa solo quali sono compilate',
  'i disegni delle tavole e le foto: si leggono le misure già disegnate e il testo, non le immagini',
  'i file fuori dalla cartella del lavoro',
  'i lavori chiusi che non sono fra i recenti, se non se ne indica il file',
]
