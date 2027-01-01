/**
 * IL FUOCO ATTRAVERSO IL RIDISEGNO. Lavoro (e Documenti) ridisegnano la pagina dopo ogni
 * modifica (innerHTML): il campo che aveva il fuoco sparisce e ne nasce uno
 * uguale. Prima del ridisegno se ne prende una chiave, dopo lo si ritrova.
 *
 * Il caso che conta è il TAB: si scrive in un campo, Tab, e il fuoco è già sul
 * campo dopo quando la pagina si ridisegna (stato.ts: il ridisegno di un
 * «change» aspetta il giro dopo). Se quel campo non si ritrova, il fuoco
 * torna al documento e il Tab seguente riparte dalla cima della pagina — nelle
 * pagine di dati, dalle schede in alto, invece che dal campo dopo.
 *
 * Le chiavi, dalla più precisa:
 *   id|…   i campi di ricerca con un id fisso (prezzario, elenco, pannello prezzi)
 *   mis|…  una misura di una voce (riga e colonna)
 *   voce|… il numero di una voce
 *   td|…   una cella con id della griglia
 *   k|…    un campo dei dati con la sua chiave (data-k)
 *   pos|…  qualunque altro campo della pagina, per posizione fra i campi
 *
 * Modulo con il solo DOM: si prova in jsdom.
 */

/** I campi che si compilano: quelli che il Tab percorre e che si ritrovano per posizione. */
const CAMPI = 'input:not([type=hidden]), select, textarea'

function campiDi(host: ParentNode): HTMLElement[] {
  return [...host.querySelectorAll<HTMLElement>(CAMPI)].filter((x) => !x.closest('[data-ridimensiona], [data-voce], [inert]'))
}

/** I campi di una voce, nelle sue righe. */
const campiVoce = (voce: string, host: ParentNode): HTMLElement[] =>
  [...host.querySelectorAll<HTMLElement>(`[data-voce="${CSS.escape(voce)}"]`)].flatMap((tr) => [...tr.querySelectorAll<HTMLElement>(CAMPI)])

/** La chiave del campo col fuoco (null se il fuoco non è su un campo della pagina). */
export function chiaveFuoco(el: Element | null, host: ParentNode): string | null {
  if (!el || !(el instanceof HTMLElement)) return null
  if (el.id === 'lv-pz-q') return 'id|lv-pz-q'
  if (el.id === 'lv-el-q') return 'id|lv-el-q'
  if (el.id === 'lv-pp-q') return 'id|lv-pp-q'
  const mis = el.getAttribute('data-mis-input')
  const voce = el.closest('[data-voce]')?.getAttribute('data-voce')
  if (mis && voce) return `mis|${voce}|${mis}`
  if (voce && el.matches('.lv-n')) return `voce|${voce}`
  const td = el.closest('td[id]')
  if (td) return `td|${td.id}`
  if (!el.matches(CAMPI) || !(host as Node).contains(el)) return null
  const k = el.getAttribute('data-k')
  if (k) return `k|${k}`
  // un campo dentro una voce (il sotto-computo): si conta nella voce, non nella pagina, che può avere solo le righe a schermo
  if (voce) return `in|${voce}|${campiVoce(voce, host).indexOf(el)}`
  const i = campiDi(host).indexOf(el)
  return i >= 0 ? `pos|${i}` : null
}

/** Si sceglie il testo solo dove c'è testo da scegliere (non in una casella di spunta, né in un numero). */
const conTesto = (el: Element): el is HTMLInputElement | HTMLTextAreaElement =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && /^(text|search|email|tel|url|)$/.test(el.type))

/**
 * Il testo scelto nel campo col fuoco (inizio e fine), da rimettere com'era:
 * arrivati col Tab è tutto il testo, mentre si scrive è il cursore. Così un
 * ridisegno che arriva mentre si scrive non sposta il cursore e non sceglie
 * niente da scriverci sopra.
 */
export function selezioneDi(el: Element | null): [number, number] | null {
  if (!el || !conTesto(el)) return null
  try { return el.selectionStart == null || el.selectionEnd == null ? null : [el.selectionStart, el.selectionEnd] } catch { return null }
}

/**
 * La misura non c'è più (tolta la riga): la più vicina sopra, nella stessa colonna;
 * senza altre righe, il numero della voce. Mai la cima della pagina.
 */
function misuraOVicina(voce: string, casella: string, host: ParentNode): Element | null {
  const [i, campo] = casella.split(':'), v = `[data-voce="${CSS.escape(voce)}"]`
  for (let j = Number(i); j >= 0; j--) { const el = host.querySelector(`${v} [data-mis-input="${j}:${campo}"]`); if (el) return el }
  return host.querySelector(`${v} .lv-n`)
}

/** Rimette il fuoco sul campo della chiave, nella pagina appena ridisegnata (con il testo scelto di prima, se c'è). */
export function ritrovaFuoco(k: string | null, host: ParentNode, sel: [number, number] | null = null): void {
  if (!k) return
  const [tipo, a, b] = k.split('|')
  const el = tipo === 'id' ? host.querySelector(`#${CSS.escape(a)}`)
    : tipo === 'mis' ? misuraOVicina(a, b, host)
    : tipo === 'voce' ? host.querySelector(`[data-voce="${CSS.escape(a)}"] .lv-n`)
    : tipo === 'td' ? host.querySelector(`#${CSS.escape(a)} input`)
    : tipo === 'k' ? host.querySelector(`[data-k="${CSS.escape(a)}"]`)
    : tipo === 'in' ? campiVoce(a, host)[Number(b)] ?? null
    : tipo === 'pos' ? campiDi(host)[Number(a)] ?? null
    : null
  if (!(el instanceof HTMLElement)) return
  el.focus()
  if (!conTesto(el)) return
  const n = el.value.length
  if (sel) el.setSelectionRange(Math.min(sel[0], n), Math.min(sel[1], n))
  // senza: i campi di ricerca col cursore in fondo, gli altri tutti scelti (come arrivandoci col Tab)
  else if (tipo === 'id') el.setSelectionRange(n, n)
  else el.select()
}
