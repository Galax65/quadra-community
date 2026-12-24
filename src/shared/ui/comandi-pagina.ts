/**
 * I COMANDI DELLA PAGINA per la ricerca dell'hub (⌘K), e le scorciatoie che valgono ovunque.
 *
 * L'elenco non si scrive a mano: sono i pulsanti che la pagina ha adesso nella testata e nella barra
 * (con quelli dietro «⋯ Altro»), con lo stesso nome. Sceglierne uno è premere quel pulsante. Uno
 * strumento aggiunge i comandi che tiene in un menu suo (`altri`).
 */
import { type HubToTool, type ScorciatoiaQuadra, sendToHub } from '../bus'

export interface ComandoExtra { etichetta: string; titolo?: string; fai: () => void }

const DOVE = '.ehb-testata button, .ehb-barra button, .ehb-riq-t__az button'
/** «?» e «⋯ Altro» aprono altro: nella ricerca ci sono già le cose che aprono. */
const saltato = (b: HTMLButtonElement): boolean => b.disabled || b.matches('.ehb-testata__aiuto, .ehb-testata__altro') || !/[a-zà-ù]{2}/i.test(b.textContent || '')

let ultimi = new Map<string, () => void>()

/** I comandi che la pagina offre adesso, senza doppioni. */
export function comandiPagina(altri: ComandoExtra[] = []): { id: string; etichetta: string; titolo?: string }[] {
  ultimi = new Map()
  const visti = new Set<string>()
  const out: { id: string; etichetta: string; titolo?: string }[] = []
  const aggiungi = (etichetta: string, titolo: string | undefined, fai: () => void): void => {
    const e = etichetta.replace(/\s+/g, ' ').trim()
    if (!e || visti.has(e)) return
    visti.add(e)
    const id = `c${out.length}`
    ultimi.set(id, fai)
    out.push({ id, etichetta: e, ...(titolo ? { titolo } : {}) })
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>(DOVE)) if (!saltato(b)) aggiungi(b.textContent || '', b.title || undefined, () => b.click())
  for (const a of altri) aggiungi(a.etichetta, a.titolo, a.fai)
  return out
}

/** Le risposte all'hub: da chiamare per ogni messaggio che arriva. */
export function rispondiComandi(m: HubToTool, appId: string, altri: () => ComandoExtra[] = () => []): void {
  if (m.type === 'hub:elenca-comandi') sendToHub({ type: 'app:comandi', appId, elenco: comandiPagina(altri()) })
  else if (m.type === 'hub:esegui-comando') ultimi.get(m.id)?.()
}

/** ⌘K, ⌘S, ⇧⌘S e ⌘O dentro uno strumento: i tasti non risalgono all'hub, si mandano. */
export function legaScorciatoie(): void {
  document.addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || window.parent === window) return
    const c = ({ k: 'cerca', s: e.shiftKey ? 'salva-nome' : 'salva', o: 'apri' } as Record<string, ScorciatoiaQuadra>)[e.key.toLowerCase()]
    if (!c) return
    e.preventDefault()
    sendToHub({ type: 'app:scorciatoia', comando: c })
  })
}
