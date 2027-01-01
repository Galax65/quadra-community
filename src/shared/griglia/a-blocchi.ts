/**
 * SOLO LE RIGHE A SCHERMO. Un computo da migliaia di voci è una tabella con più di
 * centomila elementi: il browser ci mette secondi a disporla. Oltre `SOGLIA_BLOCCHI`
 * voci la griglia esce divisa in blocchi, ognuno un <tbody>: pieni quelli a schermo e
 * poco oltre, vuoti e alti uguale gli altri. Scorrendo si riempiono e si svuotano.
 *
 * Chi cerca una riga nel documento passa da qui: `rigaVoce(id)` riempie il blocco della
 * voce, se serve; `ordineVoci()` dà le voci della griglia, anche quelle fuori schermo.
 * Con una griglia piccola non cambia niente: le righe ci sono tutte.
 */
/** Un blocco: le sue righe si compongono solo quando servono. */
export interface BloccoRighe { html: () => string; voci: string[]; righe: number }

/** Un blocco riempito resta finché è entro tanto dallo schermo (px): passarci sopra non lo rifà di continuo. */
const MARGINE = 900, TIENI = 2600

interface Stato { tab: HTMLTableElement; corpo: HTMLElement; blocchi: BloccoRighe[]; alt: number[]; pieni: Set<number>; dopo: () => void }
let pronti: BloccoRighe[] | null = null
let st: Stato | null = null
/** Le altezze già misurate (prima voce + numero di righe → px): un ridisegno non sposta la pagina. */
const misurate = new Map<string, number>()
let mediaRiga = 30

/** La griglia appena composta consegna qui i suoi blocchi; `montaBlocchi` li aggancia alla pagina. */
export function consegnaBlocchi(b: BloccoRighe[]): void { pronti = b }

const chiave = (b: BloccoRighe): string => `${b.voci[0] ?? ''}|${b.righe}`
const altezza = (s: Stato, i: number): number => s.alt[i] || (s.alt[i] = misurate.get(chiave(s.blocchi[i]!)) ?? Math.round(s.blocchi[i]!.righe * mediaRiga))

function vuoto(s: Stato, i: number): void {
  const t = s.tab.tBodies[i]!
  t.innerHTML = `<tr class="ehb-gr-fuori" aria-hidden="true"><td colspan="${s.tab.tHead?.rows[0]?.cells.length ?? 1}" style="height:${altezza(s, i)}px"></td></tr>`
  s.pieni.delete(i)
}
function pieno(s: Stato, i: number): boolean {
  if (s.pieni.has(i)) return false
  s.tab.tBodies[i]!.innerHTML = s.blocchi[i]!.html()
  s.pieni.add(i)
  return true
}
/** Dopo averli riempiti si misurano: l'altezza vera prende il posto della stima. Torna quanto è cresciuto ciò che sta sopra `cima`. */
function misura(s: Stato, nuovi: number[], cima: number): number {
  let sopra = 0
  for (const i of nuovi) {
    const t = s.tab.tBodies[i]!, h = t.offsetHeight
    if (!h) continue
    if (t.offsetTop + altezza(s, i) <= cima) sopra += h - altezza(s, i)
    s.alt[i] = h
    misurate.set(chiave(s.blocchi[i]!), h)
    mediaRiga = mediaRiga * 0.9 + (h / s.blocchi[i]!.righe) * 0.1
  }
  return sopra
}
/** Il blocco col fuoco, o con la voce che si trascina, non si svuota: la riga deve restare la stessa. */
const inUso = (s: Stato, i: number): boolean => { const t = s.tab.tBodies[i]!; return t.contains(document.activeElement) || !!t.querySelector('.is-trascinata') }

/** Riempie i blocchi a schermo (e poco oltre), svuota quelli lontani. */
function aggiorna(s: Stato): void {
  // riempiendo, le altezze vere spostano gli altri: si ripete finché quel che si vede è pieno
  let riempiti = false
  for (let giro = 0; giro < 4; giro++) {
    const da = s.corpo.scrollTop, a = da + s.corpo.clientHeight
    const nuovi: number[] = []
    let y = s.tab.offsetTop + (s.tab.tHead?.offsetHeight ?? 0)
    for (let i = 0; i < s.blocchi.length; i++) {
      const fine = y + altezza(s, i)
      if (fine > da - MARGINE && y < a + MARGINE) { if (pieno(s, i)) nuovi.push(i) }
      else if (s.pieni.has(i) && (fine < da - TIENI || y > a + TIENI) && !inUso(s, i)) vuoto(s, i)
      y = fine
    }
    if (!nuovi.length) break
    riempiti = true
    const d = misura(s, nuovi, da)
    if (Math.abs(d) >= 1) s.corpo.scrollTop = da + d
  }
  if (riempiti) s.dopo()
}

export interface Ancora { voce: string; dy: number }
/**
 * La voce in cima allo schermo e quanto dista dal bordo, da leggere PRIMA di ridisegnare: le
 * altezze dei blocchi vuoti sono stime, e togliendo o aggiungendo voci lo scorrimento in
 * pixel non basta più a ritrovarsi nello stesso punto.
 */
export function ancoraVoce(): Ancora | null {
  if (!st?.tab.isConnected || !st.corpo.scrollTop) return null
  const cima = st.corpo.getBoundingClientRect().top + (st.tab.tHead?.offsetHeight ?? 0)
  for (const tr of st.tab.querySelectorAll<HTMLElement>('tr.ehb-gr-voce[data-voce]')) {
    const y = tr.getBoundingClientRect().top
    if (y >= cima) return { voce: tr.dataset.voce!, dy: y }
  }
  return null
}

/**
 * Aggancia i blocchi della griglia appena disegnata al contenitore che scorre, e riporta
 * lo scorrimento a `scroll`. `dopo` si chiama quando compaiono righe nuove scorrendo.
 */
export function montaBlocchi(corpo: HTMLElement | null, scroll: number, dopo: () => void, ancora: Ancora | null = null): void {
  const tab = corpo?.querySelector<HTMLTableElement>('table.ehb-gr[data-blocchi]') ?? null
  const b = pronti
  pronti = null; st = null
  if (!corpo || !tab || !b) return
  const s: Stato = { tab, corpo, blocchi: b, alt: [], pieni: new Set(), dopo: () => undefined }
  st = s
  corpo.style.overflowAnchor = 'none' // lo scorrimento lo corregge `aggiorna`
  for (let i = 0; i < b.length; i++) vuoto(s, i)
  corpo.scrollTop = scroll
  const qui = ancora && b.some((x) => x.voci.includes(ancora.voce)) ? ancora : null
  for (let giro = 0; qui && giro < 3; giro++) {
    const d = rigaVoce(qui.voce)!.getBoundingClientRect().top - qui.dy
    if (Math.abs(d) < 1) break
    corpo.scrollTop += d
    aggiorna(s)
  }
  aggiorna(s)
  s.dopo = dopo
  corpo.addEventListener('scroll', () => { if (st === s) aggiorna(s) }, { passive: true })
}

/**
 * Da richiamare quando il resto della pagina è al suo posto: se il piede è cresciuto dopo `montaBlocchi`
 * (il conteggio dei controlli arriva per ultimo), in fondo al computo lo scorrimento era stato
 * accorciato e la riga che si scrive si spostava.
 */
export function tieniPunto(corpo: HTMLElement | null, scroll: number, ancora: Ancora | null): void {
  if (!corpo || !scroll) return
  const s = st
  if (!s?.tab.isConnected) { if (corpo.scrollTop !== scroll) corpo.scrollTop = scroll; return }
  if (!ancora || !s.blocchi.some((x) => x.voci.includes(ancora.voce))) return
  const d = rigaVoce(ancora.voce)!.getBoundingClientRect().top - ancora.dy
  if (Math.abs(d) >= 1) { corpo.scrollTop += d; aggiorna(s) }
}

/** Le voci della griglia, nell'ordine a schermo, anche quelle dei blocchi vuoti. */
export function ordineVoci(): string[] {
  if (st?.tab.isConnected) return st.blocchi.flatMap((b) => b.voci)
  return [...document.querySelectorAll('#lv-app tr.ehb-gr-voce[data-voce]')].map((x) => x.getAttribute('data-voce')!)
}

/** La prima riga di una voce; se il suo blocco è vuoto lo riempie. */
export function rigaVoce(id: string): HTMLElement | null {
  const s = st
  if (s?.tab.isConnected) {
    const i = s.blocchi.findIndex((b) => b.voci.includes(id))
    if (i >= 0 && pieno(s, i)) {
      const cima = s.corpo.scrollTop, d = misura(s, [i], cima)
      if (Math.abs(d) >= 1) s.corpo.scrollTop = cima + d
      s.dopo()
    }
  }
  return document.querySelector<HTMLElement>(`#lv-app [data-voce="${CSS.escape(id)}"]`)
}

/** Porta una voce al centro dello schermo. */
export function vaiAllaRiga(id: string): void {
  const tr = rigaVoce(id); if (!tr) return
  tr.scrollIntoView({ block: 'center' })
  // riempiendo i blocchi intorno, le altezze vere possono averla spostata
  if (st?.tab.isConnected) { aggiorna(st); rigaVoce(id)?.scrollIntoView({ block: 'center' }) }
}
