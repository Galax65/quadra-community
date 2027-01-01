/**
 * LO STATO DI LAVORO: il lavoro, la tappa aperta, la vista e il pannello prezzi,
 * e le funzioni di base che tutti i comandi usano (aggiorna, toast, rev, av). Gli
 * altri moduli LEGGONO queste variabili direttamente (import vivi) e le CAMBIANO solo
 * da qui: impostaL, impostaCorrente, impostaFuocoDopo. render e pubblica sono quelli
 * di main.ts, collegati all'avvio (collegaDisegno).
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { accendiCioCheNasce, type Avanzamento, type Lavoro, type Revisione, nuovoLavoro, revisione } from '../../shared/lavoro'
import { nuovoPannello } from './prezzi'
import { type Vista } from './schermata'

/* ── Stato ────────────────────────────────────────────────────────────── */

export let L: Lavoro = nuovoLavoro()
/** La tappa aperta (id di una revisione o di un avanzamento), o null. */
export let corrente: string | null = null
export const vista: Vista = { q: '', ordine: 'manuale', aperte: new Set(), chiuse: new Set() }
/** Mette a vista le misure di una voce, nel foglio e con «solo voci». */
export function apriMisure(id: string): void { vista.aperte.add(id); vista.chiuse?.delete(id) }
/** Il pannello prezzi a destra: anche lui stato della vista, non del lavoro. */
export const pz = nuovoPannello()

export const $ = (id: string): HTMLElement | null => document.getElementById(id)
export const oggi = (): string => new Date().toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' })
export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

export let _toastT: number | undefined
export function toast(msg: string, ms = 3200): void {
  const el = $('lv-toast'); if (!el) return
  el.textContent = msg; el.hidden = false
  const voce = $('lv-annuncio'); if (voce) voce.textContent = msg // lo stesso messaggio, per un lettore di schermo
  clearTimeout(_toastT); _toastT = window.setTimeout(() => { el.hidden = true }, ms)
}

/** La revisione aperta adesso (null se è aperto un avanzamento, o niente). */
export function rev(): Revisione | null {
  return corrente ? L.revisioni.find((r) => r.id === corrente) ?? null : null
}

/** L'avanzamento aperto adesso (SAL, SAL finale, CRE), o null. */
export function av(): Avanzamento | null {
  return corrente ? L.avanzamenti.find((a) => a.id === corrente) ?? null : null
}
/** La revisione da cui legge l'avanzamento aperto (il contratto, o la perizia). */
export function revDiAv(a: Avanzamento): Revisione { return revisione(L, a.leggeDa) }

/** Ogni modifica passa di qui: o riesce e si ridisegna, o si dice perché no. */
export function aggiorna(f: (l: Lavoro) => Lavoro, messaggio?: string): boolean {
  try {
    const prima = L
    L = accendiCioCheNasce(prima, f(prima))
    if (L !== prima) { _cambiato = true; _indietro.push(prima); if (_indietro.length > PASSI_ANNULLA) _indietro.shift(); _avanti.length = 0 }
    // si è lasciato un campo (Tab, clic altrove): si ridisegna DOPO che il fuoco
    // è arrivato dove va, così si ritrova quel campo e si continua a scrivere
    if (window.event?.type === 'change' && !_fuocoDopo) { _ridisegnoInAttesa = true; setTimeout(() => { if (_ridisegnoInAttesa) { _ridisegnoInAttesa = false; render() } }, 0); pubblica() }
    else { render(); pubblica() }
    if (messaggio) toast(messaggio)
    return true
  } catch (e) {
    toast((e as Error).message || String(e))
    return false
  }
}


/** Il campo da rimettere a fuoco dopo il ridisegno (le misure si scrivono di fila). */
export let _fuocoDopo: string | null = null
export let _ridisegnoInAttesa = false
export function impostaFuocoDopo(k: string | null): void { _fuocoDopo = k }
/** Prende (e azzera) il campo da rimettere a fuoco. */
export function prendiFuocoDopo(): string | null { const k = _fuocoDopo; _fuocoDopo = null; return k }
export function annullaRidisegno(): void { _ridisegnoInAttesa = false }
/** Sostituisce il lavoro; `nuovo` (un altro file aperto) azzera anche l'annulla. */
export function impostaL(x: Lavoro, nuovo = false): void { _cambiato = !nuovo && (_cambiato || x !== L); L = x; if (nuovo) { _indietro.length = 0; _avanti.length = 0 } }

/* ── Annulla e ripeti (⌘Z, ⇧⌘Z): il lavoro com'era prima di ogni modifica ── */
const PASSI_ANNULLA = 100
const _indietro: Lavoro[] = []
const _avanti: Lavoro[] = []
/** Un passo indietro (o avanti, con `avanti`): false se non ce n'è. */
export function annullaPasso(avanti = false): boolean {
  const da = avanti ? _avanti : _indietro
  const a = avanti ? _indietro : _avanti
  const x = da.pop(); if (!x) return false
  a.push(L); L = x; _cambiato = true
  // la tappa aperta può non esserci più (tolta o appena creata)
  if (corrente && !L.revisioni.some((r) => r.id === corrente) && !L.avanzamenti.some((y) => y.id === corrente)) corrente = L.revisioni.at(-1)?.id ?? null
  render(); pubblica()
  return true
}
export function impostaCorrente(x: string | null): void { corrente = x }

/* render e pubblica stanno in main.ts (dipendono da tutte le pagine): li si collega all'avvio. */
let _disegna: () => void = () => undefined
let _pubblica: () => void = () => undefined
export function collegaDisegno(disegna: () => void, pubblicaAlbero: () => void): void { _disegna = disegna; _pubblica = pubblicaAlbero }
export function render(): void { _disegna() }
export function pubblica(): void { _pubblica() }

/** Il lavoro è cambiato dall'ultima pubblicazione? Lo dice all'hub, che segna «da salvare» (app:project-update). */
let _cambiato = false
export function prendiCambiato(): boolean { const c = _cambiato; _cambiato = false; return c }
