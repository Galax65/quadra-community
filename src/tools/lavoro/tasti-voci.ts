/**
 * IL COMPUTO DA TASTIERA. Il Tab passa di casella in casella come in un foglio di
 * calcolo, e i pulsanti di una riga non si mettono in mezzo: i comandi si raggiungono
 * con Alt+Invio, che apre il menu del tasto destro lì dove si sta scrivendo.
 *  - su una misura: il menu della riga, e da lì quello della voce;
 *  - sul numero di una voce (o sul suo prezzo): il menu della voce;
 *  - sul numero, ↑ e ↓ passano alla voce sopra e sotto.
 * Chiuso il menu, il fuoco torna alla casella; tolta una riga, va alla più vicina (ui/fuoco.ts).
 */
import { chiaveFuoco } from '../../shared/ui/fuoco'
import { impostaFuocoDopo } from './stato'
import { lvMenuVoce, lvMisMenu, type PuntoMenu } from './comandi-voci'
import { ordineVoci, rigaVoce } from '../../shared/griglia'

/** I numeri delle voci a schermo, nell'ordine in cui si vedono. */

/** Quel che si sta scrivendo si salva prima di aprire il menu, o il menu agirebbe sulla riga di prima. */
function salvaCasella(el: HTMLElement): HTMLElement | null {
  if (!(el instanceof HTMLInputElement) || el.value === el.defaultValue) return el
  const host = document.getElementById('lv-app'); if (!host) return el
  impostaFuocoDopo(chiaveFuoco(el, host))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return document.activeElement as HTMLElement | null
}

/** Gestisce i tasti di una voce: true se ha fatto qualcosa. */
export function tastiVoce(ev: KeyboardEvent): boolean {
  if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.shiftKey) return false
  const el = ev.target as HTMLElement | null
  const voce = el?.closest?.('#lv-app tr[data-voce]')?.getAttribute('data-voce')
  if (!el || !voce) return false
  const numero = el.matches('.lv-n')
  if (numero && !ev.altKey && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) {
    const tutte = ordineVoci(), dest = tutte[tutte.indexOf(voce) + (ev.key === 'ArrowUp' ? -1 : 1)]
    ev.preventDefault(); if (dest) rigaVoce(dest)?.querySelector<HTMLElement>('.lv-n')?.focus()
    return true
  }
  // nel SAL il numero non seleziona: è il pulsante del menu
  const pulsante = numero && el.getAttribute('role') === 'button' && (ev.key === 'Enter' || ev.key === ' ')
  if (!(ev.altKey && ev.key === 'Enter') && !pulsante) return false
  ev.preventDefault()
  const qui = salvaCasella(el); if (!qui) return true
  const b = qui.getBoundingClientRect()
  const punto: PuntoMenu = { target: null, clientX: b.left, clientY: b.bottom + 2, daTastiera: true, preventDefault: () => undefined, stopPropagation: () => undefined }
  const mis = qui.getAttribute('data-mis-input')
  if (mis) lvMisMenu(punto, voce, Number(mis.split(':')[0]))
  else lvMenuVoce(punto, voce)
  return true
}
