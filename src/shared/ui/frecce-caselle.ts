/**
 * LE FRECCE FRA LE CASELLE DI UNA TABELLA, come in un foglio di calcolo:
 *  - ↑ ↓: la casella della stessa colonna nella riga sopra o sotto;
 *  - ← →: la casella prima o dopo nella riga, quando il cursore è già
 *    all'inizio o alla fine del testo (dentro il testo le frecce lo muovono).
 * Tab e ⇧Tab restano quelli del sistema. Non si tocca:
 *  - un elenco a tendina, dove ↑ ↓ scelgono la voce;
 *  - un campo numerico o con suggerimenti, dove ↑ ↓ cambiano il valore;
 *  - un'area di testo, che va a capo;
 *  - un tasto già usato da chi sta più vicino al campo (le righe di misura del
 *    computo hanno le loro frecce).
 *
 * Modulo con il solo DOM: si prova in jsdom.
 */

const CASELLA = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=button]):not([disabled]), select:not([disabled])'

/** La prima casella in una cella, o null. */
function casellaIn(td: Element | null | undefined): HTMLInputElement | HTMLSelectElement | null {
  return (td?.querySelector(CASELLA) as HTMLInputElement | HTMLSelectElement | null) ?? null
}

/** La colonna di una cella, contando le celle unite. */
function colonnaDi(td: HTMLTableCellElement): number {
  let c = 0
  for (const x of [...(td.parentElement as HTMLTableRowElement).cells]) {
    if (x === td) return c
    c += x.colSpan || 1
  }
  return c
}
/** La cella di una riga alla colonna data (contando le celle unite). */
function cellaAlla(tr: HTMLTableRowElement, col: number): HTMLTableCellElement | null {
  let c = 0
  for (const x of [...tr.cells]) {
    const n = x.colSpan || 1
    if (col >= c && col < c + n) return x
    c += n
  }
  return null
}

function vai(dest: HTMLInputElement | HTMLSelectElement, ev: KeyboardEvent): true {
  ev.preventDefault()
  dest.focus()
  if (dest instanceof HTMLInputElement) { try { dest.select() } catch { /* tipo senza selezione */ } }
  return true
}

/** Gestisce le frecce fra le caselle: true se ha spostato il fuoco. */
export function frecceFraCaselle(ev: KeyboardEvent): boolean {
  if (ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return false
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.key)) return false
  const el = ev.target
  if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement) || !el.matches(CASELLA)) return false
  const td = el.closest('td,th') as HTMLTableCellElement | null
  const tr = td?.parentElement as HTMLTableRowElement | null
  const tabella = tr?.closest('table')
  if (!td || !tr || !tabella) return false
  const verticale = ev.key === 'ArrowUp' || ev.key === 'ArrowDown'
  if (verticale) {
    if (el instanceof HTMLSelectElement || el.type === 'number' || el.hasAttribute('list')) return false
    const righe = [...tabella.rows].filter((r) => r.closest('table') === tabella)
    const col = colonnaDi(td)
    const passo = ev.key === 'ArrowUp' ? -1 : 1
    for (let i = righe.indexOf(tr) + passo; i >= 0 && i < righe.length; i += passo) {
      const dest = casellaIn(cellaAlla(righe[i], col))
      if (dest) return vai(dest, ev)
    }
    return false
  }
  // ← →: solo dal bordo del testo, senza testo scelto
  if (el instanceof HTMLInputElement) {
    let inizio: number | null = null, fine: number | null = null
    try { inizio = el.selectionStart; fine = el.selectionEnd } catch { /* tipo senza cursore */ }
    if (inizio != null && fine != null) {
      if (inizio !== fine && !(inizio === 0 && fine === el.value.length)) return false
      if (ev.key === 'ArrowLeft' && inizio !== 0) return false
      if (ev.key === 'ArrowRight' && fine !== el.value.length) return false
    }
  }
  const caselle = [...tr.querySelectorAll<HTMLInputElement | HTMLSelectElement>(CASELLA)].filter((x) => x.closest('tr') === tr)
  const dest = caselle[caselle.indexOf(el) + (ev.key === 'ArrowLeft' ? -1 : 1)]
  return dest ? vai(dest, ev) : false
}
