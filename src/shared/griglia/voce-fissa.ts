/**
 * LA VOCE IN CORSO, SEMPRE A VISTA. Con venti righe di misura la testa della voce esce dallo schermo e
 * non si sa più che cosa si sta misurando: finché si è fra le sue righe, sotto l'intestazione resta una
 * riga col codice e la designazione (un clic riporta alla voce). E quando la griglia scorre di lato, la
 * colonna del codice resta ferma (`is-scorsa`).
 */
import { vaiAllaRiga } from './a-blocchi'

const TESTA = 'tr.ehb-gr-voce', SUE = 'tr.ehb-gr-mis, tr.ehb-gr-sommano, tr.ehb-gr-dett'

function aggiorna(corpo: HTMLElement): void {
  const tab = corpo.querySelector<HTMLTableElement>('table.ehb-gr')
  const th = tab?.tHead?.rows[0]?.cells[0]
  if (!tab || !th) return
  tab.classList.toggle('is-scorsa', corpo.scrollLeft > 0)
  let riga = th.querySelector<HTMLElement>('.ehb-gr-fissa')
  const testa = th.getBoundingClientRect(), t = tab.getBoundingClientRect()
  // la riga che sta subito sotto l'intestazione: se è una misura, la sua voce è fuori vista
  let voce: Element | null = null
  if (testa.height) {
    const y = testa.bottom + 2
    const righe = tab.rows // la prima è l'intestazione; a blocchi i <tbody> sono tanti (a-blocchi.ts)
    let a = 1, b = righe.length - 1
    while (a < b) { const m = (a + b) >> 1; if (righe[m]!.getBoundingClientRect().bottom > y) b = m; else a = m + 1 }
    let r: Element | null = righe[a] ?? null
    if (r?.matches(SUE) && r.getBoundingClientRect().top < y) {
      while (r && r.matches(SUE)) r = r.previousElementSibling
      if (r?.matches(TESTA)) voce = r
    }
  }
  if (!voce) { riga?.remove(); return }
  if (!riga) {
    riga = document.createElement('div')
    riga.className = 'ehb-gr-fissa'
    riga.setAttribute('aria-hidden', 'true') // un richiamo per l'occhio: chi legge con la voce ha la voce nella tabella
    riga.addEventListener('click', () => { vaiAllaRiga(riga!.dataset.di || '') })
    th.append(riga)
  }
  const id = voce.getAttribute('data-voce') || ''
  // in rapporto alla cella che la ospita: così lo zoom dell'interfaccia non c'entra
  riga.style.width = `${(t.width / testa.width) * 100}%`
  if (riga.dataset.di === id) return
  riga.dataset.di = id
  const cod = document.createElement('b'), des = document.createElement('span')
  cod.textContent = voce.querySelector('.ehb-gr-cod')?.textContent || ''
  des.textContent = voce.querySelector('.ehb-gr-des')?.textContent || ''
  riga.title = 'Torna alla testa della voce'
  riga.replaceChildren(cod, des)
}

/** Da chiamare dopo ogni disegno, col contenitore che scorre. */
export function seguiVoce(corpo: HTMLElement | null): void {
  if (!corpo || !corpo.querySelector('table.ehb-gr')) return
  let inAttesa = false
  if (!corpo.dataset.segue) {
    corpo.dataset.segue = '1'
    corpo.addEventListener('scroll', () => {
      if (inAttesa) return
      inAttesa = true
      requestAnimationFrame(() => { inAttesa = false; aggiorna(corpo) })
    }, { passive: true })
  }
  aggiorna(corpo)
}
