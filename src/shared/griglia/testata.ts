/**
 * LA TESTATA DI FASE — dove sono, a che prezzi lavoro, a che punto è.
 *
 * Le stesse tre informazioni in ogni schermata, nello stesso posto, in Computo
 * e in Contabilità: il nome della fase con la sua revisione, che cosa è (con la
 * data), e le pastiglie dello stato («progetto · prezzi rev.00 · in bozza»).
 *
 * A destra i comandi, SEMPRE in quest'ordine (Docs/06-Interfaccia-unica.md §3):
 *
 *   che cosa si guarda · comandi · passo avanti · ⎙ stampa · ⋯ Altro · ?
 *
 * Gli slot non si scambiano mai, e «⋯ Altro» e «?» ci sono sempre («Altro» spento
 * se la pagina non ha comandi rari): così la stampa sta allo stesso posto in tutte
 * le finestre.
 * Il passo avanti (Emetti, Consegna, ＋ SAL) è l'unico pulsante pieno.
 * «⋯ Altro» raccoglie i comandi rari; il «?» apre la spiegazione della pagina,
 * che così non sta in mezzo ai comandi.
 */
import { apriMenuContestuale } from '../ui/components/menu'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

export interface Pastiglia {
  testo: string
  /** 'fase' = il capitolo del lavoro (colore della fase); 'bozza' = non ancora valido. */
  tono?: 'fase' | 'bozza'
  titolo?: string
}

export interface TestataFase {
  /** Il nome della schermata: «Computo metrico», «Libretto delle misure»… */
  titolo: string
  /** La sigla della revisione (rev.03). */
  revisione?: string
  /** Che cosa è, in chiaro: «SAL n. 2 · 01/10/2026», «12 voci». */
  sottotitolo?: string
  /** id del sottotitolo, per aggiornarlo senza ridisegnare la testata. */
  idSottotitolo?: string
  pastiglie?: Pastiglia[]
}

/** Il comando di stampa della schermata: uno, sempre qui. */
export interface StampaTestata {
  onclick: string
  titolo?: string
  /** «⎙ Stampa…» se non si dice altro: Documenti apre direttamente l'anteprima. */
  etichetta?: string
}

export interface AzioneTestata {
  etichetta: string
  onclick: string
  titolo?: string
  disabilitata?: boolean
  /** Un interruttore (la colonna dei prezzi): aria-pressed. */
  attiva?: boolean
  pericolo?: boolean
}

export interface ComandiTestata {
  /** Che cosa si guarda: la revisione, la vista, le schede. HTML già pronto. */
  scelta?: string
  /** I comandi della pagina: quelli che si usano spesso. */
  azioni?: (AzioneTestata | null | false | undefined | '')[]
  /** Il passo avanti del lavoro (Emetti, Consegna, ＋ SAL): uno, pieno. */
  avanti?: AzioneTestata | null
  stampa?: StampaTestata
  /** I comandi rari: un elenco, o il JS di chi ha già il suo menu. */
  altro?: (AzioneTestata | 'sep' | null | false | undefined | '')[] | { onclick: string; titolo?: string }
  /** La spiegazione della pagina (HTML), dietro il «?». Senza, il «?» apre la guida. */
  aiuto?: string
}

/** La parte sinistra: nome, revisione, sottotitolo, pastiglie. */
export function testataTitoloHtml(t: TestataFase): string {
  const pastiglie = (t.pastiglie || []).filter((p) => p.testo)
    .map((p) => `<span class="ehb-pastiglia${p.tono ? ' is-' + p.tono : ''}"${p.titolo ? ` title="${esc(p.titolo)}"` : ''}>${esc(p.testo)}</span>`).join('')
  return `<span class="ehb-testata__t">${esc(t.titolo)}</span>`
    + (t.revisione ? `<span class="ehb-testata__n">${esc(t.revisione)}</span>` : '')
    + (t.sottotitolo ? `<span class="ehb-testata__s"${t.idSottotitolo ? ` id="${esc(t.idSottotitolo)}"` : ''}>${esc(t.sottotitolo)}</span>` : '')
    + pastiglie
}

/** Il JS in un attributo fra doppi apici: gli apici semplici restano leggibili. */
const js = (s: string): string => esc(s).replace(/&#39;/g, "'")
const bottone = (a: AzioneTestata, stile = ''): string =>
  `<button type="button" class="ehb-btn ehb-btn--sm${stile}" onclick="${js(a.onclick)}"${a.titolo ? ` title="${esc(a.titolo)}"` : ''}${a.attiva != null ? ` aria-pressed="${a.attiva}"` : ''}${a.disabilitata ? ' disabled' : ''}>${esc(a.etichetta)}</button>`

/** La parte destra, nell'ordine fisso. */
export function testataAzioniHtml(o: ComandiTestata): string {
  const azioni = (o.azioni || []).filter((a): a is AzioneTestata => !!a).map((a) => bottone(a)).join('')
  const stampa = o.stampa
    ? bottone({ etichetta: o.stampa.etichetta || '⎙ Stampa…', onclick: o.stampa.onclick, titolo: o.stampa.titolo || 'Stampa: che cosa, come e in che formato — una domanda sola, sempre la stessa' }, ' ehb-btn--accent-soft ehb-testata__stampa')
    : ''
  let altro = bottone({ etichetta: '⋯ Altro', onclick: '', titolo: 'Questa pagina non ha altri comandi', disabilitata: true }, ' ehb-testata__altro')
  if (o.altro && !Array.isArray(o.altro)) {
    altro = bottone({ etichetta: '⋯ Altro', onclick: o.altro.onclick, titolo: o.altro.titolo || 'Tutte le azioni di questa pagina (anche col tasto destro)' }, ' ehb-testata__altro')
  } else if (o.altro) {
    // le voci stanno nella pagina, nascoste: il menu le legge e, scelta una, la preme
    const voci = o.altro.filter((a): a is AzioneTestata | 'sep' => !!a)
    if (voci.some((a) => a !== 'sep')) {
      altro = bottone({ etichetta: '⋯ Altro', onclick: 'ehbAltro(this)', titolo: 'Gli altri comandi di questa pagina' }, ' ehb-testata__altro')
        + `<span class="ehb-testata__voci" hidden>${voci.map((a) => (a === 'sep' ? '<hr>' : bottone(a, a.pericolo ? ' is-pericolo' : ''))).join('')}</span>`
    }
  }
  const aiuto = `<button type="button" class="ehb-icon-btn ehb-testata__aiuto" onclick="ehbAiuto(this)" aria-label="Aiuto" title="${o.aiuto ? 'Come funziona questa pagina' : 'La guida (F1)'}"${o.aiuto ? ' aria-expanded="false"' : ''}>?</button>`
  return (o.scelta || '') + azioni + (o.avanti ? bottone(o.avanti, ' ehb-btn--accent ehb-testata__avanti') : '') + stampa + altro + aiuto
}

/** La testata intera, con sotto la spiegazione (chiusa finché non si preme «?»). */
export function testataHtml(t: TestataFase & ComandiTestata & { id?: string }): string {
  const aperta = !!t.aiuto && aiutiAperti.has(t.titolo)
  const comandi = testataAzioniHtml(t)
  return `<div class="ehb-testata"${t.id ? ` id="${esc(t.id)}"` : ''} data-pagina="${esc(t.titolo)}"><div class="ehb-testata__tit">${testataTitoloHtml(t)}</div><div class="ehb-testata__act">${aperta ? comandi.replace('aria-expanded="false"', 'aria-expanded="true"') : comandi}</div></div>`
    + (t.aiuto ? `<div class="ehb-spiega" role="note"${aperta ? '' : ' hidden'}>${t.aiuto}<button type="button" class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="ehbGuida()">Apri la guida (F1)</button></div>` : '')
}

/** Il titolo di un riquadro o di un elenco, con a destra i comandi che lo riguardano («＋ …»). */
export const titoloRiquadro = (titolo: string, comandi = '', livello: 2 | 3 = 2): string =>
  comandi ? `<div class="ehb-riq-t"><h${livello}>${esc(titolo)}</h${livello}><span class="ehb-riq-t__az">${comandi}</span></div>` : `<h${livello}>${esc(titolo)}</h${livello}>`

/* ── Il comportamento, uguale in tutti gli strumenti ──────────────────── */

/** Le spiegazioni aperte: restano aperte quando la pagina si ridisegna. */
const aiutiAperti = new Set<string>()
let apriGuida: () => void = () => {}
/** Ogni strumento dice come si apre la sua guida. */
export function impostaGuida(fn: () => void): void { apriGuida = fn }

if (typeof window !== 'undefined') {
  Object.assign(window, {
    ehbGuida: () => apriGuida(),
    ehbAiuto: (b: HTMLElement) => {
      const testata = b.closest<HTMLElement>('.ehb-testata')
      const riquadro = testata?.nextElementSibling as HTMLElement | null
      if (!testata || !riquadro?.classList.contains('ehb-spiega')) { apriGuida(); return }
      riquadro.hidden = !riquadro.hidden
      b.setAttribute('aria-expanded', String(!riquadro.hidden))
      if (riquadro.hidden) aiutiAperti.delete(testata.dataset.pagina || ''); else aiutiAperti.add(testata.dataset.pagina || '')
    },
    ehbAltro: (b: HTMLElement) => {
      const voci = b.nextElementSibling
      if (!voci) return
      const r = b.getBoundingClientRect()
      apriMenuContestuale(r.right, r.bottom + 4, [...voci.children].map((v) => (v instanceof HTMLButtonElement
        ? { etichetta: v.textContent || '', titolo: v.title || undefined, pericolo: v.classList.contains('is-pericolo'), disabilitato: v.disabled, azione: () => v.click() }
        : 'sep' as const)))
    },
  })
}
