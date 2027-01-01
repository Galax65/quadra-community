/* Modal condiviso Quadra — dialog su backdrop. Usa `.ehb-modal-backdrop` /
   `.ehb-modal` di components.css. Nessuna dipendenza. */

export interface ModalAction {
  label: string
  variant?: 'accent' | 'ghost' | ''
  /** Valore risolto dalla promise quando si clicca questa azione. */
  value?: unknown
}

export interface ModalOptions {
  title?: string
  /** Testo semplice del corpo (alternativo a `body`). */
  message?: string
  /** Nodo DOM custom da inserire nel corpo (ha precedenza su `message`). */
  body?: Node
  actions?: ModalAction[]
  /** Chiudibile con click sul backdrop / Esc (default true). */
  dismissible?: boolean
  /** Finestra larga (testi lunghi da scrivere): fino a 880 px, sempre dentro lo schermo. */
  largo?: boolean
}

/** Apre un modal. Risolve col `value` dell'azione cliccata (o undefined se chiuso). */
export function openModal(opts: ModalOptions = {}): Promise<unknown> {
  const { title, message, body, actions = [], dismissible = true, largo = false } = opts
  return new Promise((resolve) => {
    const backdrop = document.createElement('div')
    backdrop.className = 'ehb-modal-backdrop'
    const prima = document.activeElement

    const modal = document.createElement('div')
    modal.className = largo ? 'ehb-modal ehb-modal--largo' : 'ehb-modal'
    modal.setAttribute('role', 'dialog')
    modal.setAttribute('aria-modal', 'true')
    if (title) modal.setAttribute('aria-label', title)

    if (title) {
      const h = document.createElement('h2')
      h.className = 'ehb-h2'
      h.textContent = title
      modal.appendChild(h)
    }
    if (body) {
      const wrap = document.createElement('div')
      wrap.style.margin = 'var(--sp-3) 0 var(--sp-5)'
      wrap.appendChild(body)
      modal.appendChild(wrap)
    } else if (message) {
      const p = document.createElement('p')
      p.className = 'ehb-muted'
      p.style.margin = 'var(--sp-3) 0 var(--sp-5)'
      p.textContent = message
      modal.appendChild(p)
    }

    let settled = false
    const close = (value: unknown) => {
      if (settled) return
      settled = true
      document.removeEventListener('keydown', onKey)
      backdrop.remove()
      // il fuoco torna a dov'era: chi usa la tastiera non riparte dalla cima della pagina
      if (prima instanceof HTMLElement && prima.isConnected && (!document.activeElement || document.activeElement === document.body)) prima.focus({ preventScroll: true })
      resolve(value)
    }
    // l'azione principale (l'ultima in evidenza): Invio in un campo la sceglie
    const principale = [...actions].reverse().find((a) => a.variant === 'accent')
    const onKey = (e: KeyboardEvent) => {
      if (dismissible && e.key === 'Escape') { e.preventDefault(); close(undefined); return }
      // Tab resta dentro la finestra: dall'ultimo comando si torna al primo campo
      if (e.key === 'Tab') {
        const fuochi = [...modal.querySelectorAll<HTMLElement>('input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')]
        if (!fuochi.length) return
        const primo = fuochi[0], ultimo = fuochi[fuochi.length - 1]
        if (!modal.contains(document.activeElement)) { e.preventDefault(); primo.focus() }
        else if (e.shiftKey && document.activeElement === primo) { e.preventDefault(); ultimo.focus() }
        else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primo.focus() }
        return
      }
      const t = e.target as HTMLElement | null
      if (e.key === 'Enter' && principale && !e.defaultPrevented && !e.isComposing && !e.shiftKey && t && modal.contains(t)
        && (t instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'file'].includes(t.type) || t instanceof HTMLSelectElement)) {
        e.preventDefault(); close(principale.value)
      }
    }

    if (actions.length) {
      const bar = document.createElement('div')
      bar.style.cssText = 'display:flex;gap:var(--sp-3);justify-content:flex-end'
      // sempre nello stesso posto: «Annulla» per primo, l'azione principale ultima, in fondo a destra
      const posto = (a: ModalAction): number => (a.variant === 'accent' ? 2 : /^(Annulla|Chiudi|No)\b/.test(a.label) ? 0 : 1)
      for (const a of [...actions].sort((x, y) => posto(x) - posto(y))) {
        const btn = document.createElement('button')
        btn.className = 'ehb-btn' + (a.variant ? ' ehb-btn--' + a.variant : '')
        btn.textContent = a.label
        btn.onclick = () => close(a.value)
        bar.appendChild(btn)
      }
      modal.appendChild(bar)
    }

    backdrop.appendChild(modal)
    if (dismissible) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) close(undefined)
      })
    }
    document.addEventListener('keydown', onKey)
    document.body.appendChild(backdrop)
    // il cursore subito nel primo campo (una supercategoria nuova: si scrive il nome e basta);
    // senza campi, sull'azione principale, così Invio conferma
    const campo = modal.querySelector<HTMLElement>('[autofocus], input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([disabled]):not([readonly]), textarea:not([disabled]), select:not([disabled])')
    const bottone = principale ? [...modal.querySelectorAll<HTMLButtonElement>('button.ehb-btn--accent')].pop() : null
    const fuoco = campo ?? bottone
    if (fuoco) {
      fuoco.focus({ preventScroll: true })
      if (fuoco instanceof HTMLInputElement) { try { fuoco.select() } catch { /* tipo senza selezione */ } }
    }
  })
}

/** Conferma sì/no. Risolve true se confermato, false altrimenti. */
export interface CampoModal {
  /** Chiave con cui il valore torna indietro. */
  nome: string
  etichetta: string
  valore?: string
  segnaposto?: string
  /** `text` (default) o `number`. */
  tipo?: 'text' | 'number'
  /** Nota sotto al campo. */
  nota?: string
}

