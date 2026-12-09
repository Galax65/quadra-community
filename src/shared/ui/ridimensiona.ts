/**
 * LARGHEZZE A MISURA: barra laterale, elenco prezzi a destra, colonne della
 * griglia si stringono e si allargano trascinandone il bordo.
 *
 * Una maniglia è un elemento con `data-ridimensiona="--variabile"`: trascinandola
 * si cambia quella variabile CSS sul documento, che le regole di stile usano come
 * larghezza (con il loro valore di partenza come ripiego). La larghezza si ricorda
 * fra una sessione e l'altra; il DOPPIO CLIC sulla maniglia torna a quella di partenza.
 *
 * Attributi della maniglia:
 *   data-ridimensiona  la variabile CSS (es. «--pz-w»)
 *   data-lato          «destra» (default: la maniglia sta sul bordo destro, trascinare
 *                      a destra allarga) o «sinistra» (bordo sinistro: trascinare a
 *                      sinistra allarga, come per un pannello a destra)
 *   data-min, data-max i limiti in px
 *
 * La larghezza di partenza del trascinamento è quella dell'elemento che contiene la maniglia.
 * La delega degli eventi sta sul documento: le maniglie possono nascere e sparire a ogni
 * ridisegno senza perdere niente.
 */

const CHIAVE = 'quadra-larghezze'

function salvate(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(CHIAVE) || '{}') as Record<string, number> } catch { return {} }
}
function salva(v: string, px: number | null): void {
  try {
    const s = salvate()
    if (px == null) delete s[v]; else s[v] = Math.round(px)
    localStorage.setItem(CHIAVE, JSON.stringify(s))
  } catch { /* senza memoria locale la larghezza vale solo per questa sessione */ }
}

let attivo = false

/** Riprende le larghezze salvate e rende vive le maniglie del documento (una volta sola). */
export function abilitaRidimensionamento(doc: Document = document): void {
  const root = doc.documentElement
  for (const [v, px] of Object.entries(salvate())) if (v.startsWith('--')) root.style.setProperty(v, `${px}px`)
  if (attivo) return
  attivo = true

  doc.addEventListener('mousedown', (ev) => {
    const m = (ev.target as HTMLElement | null)?.closest?.('[data-ridimensiona]') as HTMLElement | null
    if (!m || ev.button !== 0) return
    ev.preventDefault(); ev.stopPropagation()
    const v = m.dataset.ridimensiona!
    const sinistra = m.dataset.lato === 'sinistra'
    const min = Number(m.dataset.min) || 40
    const max = Number(m.dataset.max) || 1200
    const bersaglio = m.parentElement as HTMLElement
    const x0 = ev.clientX
    // la larghezza da cui si parte è quella che la regola CSS misura: senza il margine interno se il box è «content-box» (le celle)
    const cs = getComputedStyle(bersaglio)
    const w0 = cs.boxSizing === 'border-box' ? bersaglio.getBoundingClientRect().width : (parseFloat(cs.width) || bersaglio.getBoundingClientRect().width)
    let w = w0
    doc.body.classList.add('is-ridimensiona')
    const muovi = (e: MouseEvent): void => {
      const d = (e.clientX - x0) * (sinistra ? -1 : 1)
      w = Math.max(min, Math.min(max, w0 + d))
      root.style.setProperty(v, `${Math.round(w)}px`)
    }
    const fine = (): void => {
      doc.removeEventListener('mousemove', muovi)
      doc.removeEventListener('mouseup', fine)
      doc.body.classList.remove('is-ridimensiona')
      salva(v, w)
    }
    doc.addEventListener('mousemove', muovi)
    doc.addEventListener('mouseup', fine)
  }, true)

  // doppio clic: la larghezza di partenza
  doc.addEventListener('dblclick', (ev) => {
    const m = (ev.target as HTMLElement | null)?.closest?.('[data-ridimensiona]') as HTMLElement | null
    if (!m) return
    ev.preventDefault(); ev.stopPropagation()
    root.style.removeProperty(m.dataset.ridimensiona!)
    salva(m.dataset.ridimensiona!, null)
  }, true)

  // un clic sulla maniglia non deve arrivare a chi sta sotto (un'intestazione che ordina, una riga)
  doc.addEventListener('click', (ev) => {
    if ((ev.target as HTMLElement | null)?.closest?.('[data-ridimensiona]')) { ev.preventDefault(); ev.stopPropagation() }
  }, true)
}

/** L'HTML di una maniglia. */
export function manigliaHtml(variabile: string, o: { lato?: 'destra' | 'sinistra'; min?: number; max?: number; titolo?: string } = {}): string {
  const t = o.titolo || 'Trascina per stringere o allargare · doppio clic: larghezza di partenza'
  return `<span class="ehb-ridim ehb-ridim--${o.lato || 'destra'}" data-ridimensiona="${variabile}" data-lato="${o.lato || 'destra'}"${o.min ? ` data-min="${o.min}"` : ''}${o.max ? ` data-max="${o.max}"` : ''} title="${t}" aria-hidden="true"></span>`
}
