/**
 * COMANDI — l'elenco prezzi a tutta pagina e le analisi prezzi.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { leggiNumeroTesto } from '../../shared/campo-numero'
import { aggiornaRigheDaListino } from '../../shared/compositore/analisi-prezzi'
import { leggiCampo } from '../../shared/compositore/misure-edit'
import { type AnalisiPrezzi, type AnalisiRiga, type Articolo, aggiungiArticolo, aggiungiRigaAnalisi, analisiDaArticolo, analisiDi, applicaAnalisi, duplicaAnalisi, modificaAnalisi, modificaArticolo, modificaRigaAnalisi, nuovaAnalisi, rendiNuovoPrezzo, sigla, togliAnalisi, togliArticolo, togliRigaAnalisi } from '../../shared/lavoro'
import { apriMenuContestuale } from '../../shared/ui/components/menu'
import { openModal } from '../../shared/ui/components/modal'
import { analisiPrezziHTML, fascicoloAnalisiHTML } from '../computo/engine/analisi-prezzi-report'
import { stampaHtml } from './comandi-cantiere'
import { lvPzApri } from './comandi-pannello'
import { lvLibSalvaAnalisi } from './comandi-prezzi'
import { finestraVoce, lvFerro, menuNativo } from './comandi-voci'
import { type FiltroElenco, corrispondeRicerca, nuovoStatoElenco } from './elenco-prezzi-pagina'
import { finestra } from './finestre'
import { apri, revAperta } from './main'
import { fmt } from './schermata'
import { $, L, aggiorna, esc, impostaCorrente, pubblica, pz, render, toast } from './stato'

/* ── L'elenco prezzi a tutta pagina ─────────────────────────────────────
   Ricerca e filtro sono della vista, non del lavoro: restano finché si
   passa da una revisione all'altra. */
export let _el = nuovoStatoElenco()

export function lvElRev(revId: string): void { apri(`pagina:elenco:${revId}`) }
export function lvElFiltro(f: string): void { _el = { ..._el, filtro: f as FiltroElenco }; render() }
/** La ricerca si fa sulle righe già disegnate: si scrive senza ridisegnare la pagina. */
export function lvElCerca(testo: string): void {
  _el = { ..._el, q: testo }
  let n = 0, tot = 0
  document.querySelectorAll<HTMLTableRowElement>('.lv-el-tab tbody tr[data-cerca]').forEach((tr) => {
    const si = corrispondeRicerca(tr.dataset.cerca || '', testo)
    tr.hidden = !si; tot++; if (si) n++
  })
  const c = $('lv-el-conta'); if (c) c.textContent = testo.trim() ? `${n} su ${tot}` : ''
}
/** Un campo dell'articolo scritto sul posto: codice, descrizione, unità, prezzo, sicurezza. */
export function lvElSet(revId: string, artId: string, campo: string, valore: string | boolean): void {
  if (campo === 'ferro') { lvFerro(artId, valore === true); return }
  let patch: Partial<Articolo>
  if (campo === 'prezzo') {
    const t = String(valore).trim()
    const n = !t ? null : /[+*/x:()]/i.test(t) ? leggiCampo(t).valore ?? NaN : leggiNumeroTesto(t)
    if (n != null && !Number.isFinite(n)) { toast('Prezzo non valido'); render(); return }
    patch = { prezzo: n }
  } else if (campo === 'sicurezza') patch = { sicurezza: valore === true || undefined }
  else if (campo === 'codice' || campo === 'descrizione' || campo === 'um') patch = { [campo]: String(valore).trim() }
  else return
  if (!aggiorna((l) => modificaArticolo(l, revId, artId, patch))) render()
}
/** Doppio clic sulla riga dell'articolo, fuori dai campi (lì il doppio clic seleziona una parola): la finestra di ✎. */
export function lvElDoppioClic(ev: MouseEvent, revId: string, artId: string): void {
  if ((ev.target as HTMLElement | null)?.closest('input,textarea,select,button,a,label,[contenteditable="true"]')) return
  window.getSelection()?.removeAllRanges()
  void lvElModifica(revId, artId)
}
export async function lvElModifica(revId: string, artId: string): Promise<void> {
  const r = L.revisioni.find((x) => x.id === revId); if (!r) return
  const a = r.articoli.find((x) => x.id === artId); if (!a) return
  if (r.stato !== 'aperta') {
    await finestra(`${a.codice || 'Articolo'}`, `<p><b>${esc(a.descrizione)}</b></p>${a.estesa ? `<p class="lv-nota">${esc(a.estesa)}</p>` : ''}
      <p class="lv-nota">${esc(a.um)} · ${a.prezzo != null ? '€ ' + fmt(a.prezzo) : 'senza prezzo'}${a.sicurezza ? ' · oneri della sicurezza' : ''}</p>
      ${a.storico?.length ? `<p class="lv-nota"><b>Storico del prezzo</b>${a.prezzoListino != null ? ` — listino € ${fmt(a.prezzoListino)}` : ''}</p><ul class="lv-nota">${a.storico.map((x) => `<li>${esc(x.data)}: ${x.da != null ? '€ ' + fmt(x.da) : '—'} → ${x.a != null ? '€ ' + fmt(x.a) : '—'}${x.nota ? ` (${esc(x.nota)})` : ''}</li>`).join('')}</ul>` : ''}`, 'Chiudi')
    return
  }
  const x = await finestraVoce(r, a, {}, `${a.codice || 'Articolo'} — modifica`, true)
  if (x) aggiorna((l) => modificaArticolo(l, revId, artId, x.art))
}
export function lvElNP(revId: string, artId: string): void {
  let codice = ''
  aggiorna((l) => { const x = rendiNuovoPrezzo(l, revId, artId); codice = x.codice; return x.lavoro })
  if (codice) toast(`Ora è il nuovo prezzo ${codice}: il prezzo si può concordare`)
}
export function lvElTogli(revId: string, artId: string): void {
  const a = L.revisioni.find((x) => x.id === revId)?.articoli.find((x) => x.id === artId); if (!a) return
  aggiorna((l) => togliArticolo(l, revId, artId), `${a.codice || 'Articolo'} tolto dall'elenco`)
}
export async function lvElNuovo(revId: string): Promise<void> {
  const r = L.revisioni.find((x) => x.id === revId); if (!r) return
  const np = r.tipo === 'perizia'
  const x = await finestraVoce(r, { origine: np ? 'np' : 'manuale' }, {}, np ? 'Nuovo prezzo' : 'Articolo nuovo', true)
  if (!x) return
  aggiorna((l) => aggiungiArticolo(l, revId, { codice: '', descrizione: '', um: '', prezzo: null, ...x.art, origine: np ? 'np' : 'manuale' }).lavoro, 'Articolo aggiunto in fondo all\'elenco')
  requestAnimationFrame(() => { const b = $('lv-body'); if (b) b.scrollTop = b.scrollHeight })
}
/** Il prezzario si pesca dalla revisione: la si apre col pannello a destra. */
export function lvElPannello(revId: string): void { apri(revId); lvPzApri('prezzario') }

/* ── Le analisi prezzi ─────────────────────────────────────────────────── */

/**
 * Una nuova analisi: si crea subito, con il codice proposto, e si apre la sua
 * pagina con il cursore sulla descrizione. Niente finestra prima: codice,
 * descrizione e unità si scrivono nella pagina, insieme a tutto il resto.
 */
/** Σ su un articolo senza analisi: l'analisi nasce da lui (codice, descrizione, unità) e si apre. */
export function lvElAnalisi(revId: string, artId: string): void {
  let id = ''
  aggiorna((l) => { const x = analisiDaArticolo(l, revId, artId); id = x.id; return x.lavoro }, 'Analisi creata dall\'articolo: il prezzo in elenco resta quello scritto finché non lo porti dall\'analisi')
  if (!id) return
  apri(`pagina:analisi:${id}`); lvPzApri('prezzario')
}

export function lvApNuova(): void {
  let id = ''
  aggiorna((l) => { const a = nuovaAnalisi(l, { descrizioneBreve: '' }); id = a.id; return a.lavoro })
  if (!id) return
  apri(`pagina:analisi:${id}`); lvPzApri('prezzario')
  requestAnimationFrame(() => {
    const d = document.querySelector<HTMLInputElement>('input[name="descrizioneBreve"]')
    if (d) { d.focus(); d.select() }
  })
}
export function lvAp(id: string, k: string, testo: string): void {
  const t = String(testo).trim()
  const numerici = ['quantitaRiferimento', 'arrotondamento', 'oneriAccessoriPct', 'speseGeneraliPct', 'utileImpresaPct']
  let v: unknown = t
  if (numerici.includes(k)) { const n = leggiNumeroTesto(t || '0'); if (n == null || !Number.isFinite(n)) { toast('Numero non valido'); render(); return } v = n }
  if (k === 'descrizioneEstesa') v = t || undefined
  if ((k === 'codice' || k === 'descrizioneBreve') && !t) { toast('Codice e descrizione non restano vuoti'); render(); return }
  aggiorna((l) => modificaAnalisi(l, id, { [k]: v } as Partial<AnalisiPrezzi>))
}
export function lvApRigaNuova(id: string, tipo: string): void {
  aggiorna((l) => aggiungiRigaAnalisi(l, id, { tipo: tipo as AnalisiRiga['tipo'], um: tipo === 'manodopera' || tipo === 'nolo' ? 'h' : '' }))
  requestAnimationFrame(() => { const r = document.querySelectorAll<HTMLInputElement>('.lv-ct-tab tbody tr:last-child input'); r[0]?.focus() })
}
export function lvApRiga(id: string, i: number, k: string, testo: string): void {
  const t = String(testo).trim()
  let v: unknown = t
  if (k === 'quantita' || k === 'prezzoUnitario') {
    const n = !t ? 0 : /[+*/x:()]/i.test(t) ? leggiCampo(t).valore ?? NaN : leggiNumeroTesto(t)
    if (n == null || !Number.isFinite(n)) { toast('Numero non valido'); render(); return }
    v = n
  }
  if (k === 'incMdo') {
    const n = t ? leggiNumeroTesto(t) : 0
    if (n == null || !(n >= 0 && n <= 100)) { toast('L\'incidenza della manodopera va da 0 a 100'); render(); return }
    v = n || undefined
  }
  aggiorna((l) => modificaRigaAnalisi(l, id, i, { [k]: v } as Partial<AnalisiRiga>))
}
export function lvApRigaTogli(id: string, i: number): void { aggiorna((l) => togliRigaAnalisi(l, id, i)) }
/** Il prezzo della riga dal preventivo k (l'indagine di mercato della riga). */
export function lvApPreventivo(id: string, i: number, k: number): void {
  aggiorna((l) => {
    const p = l.analisi.find((a) => a.id === id)?.righe[i]?.preventivi?.[k]
    if (!p) throw new Error('Preventivo non trovato')
    return modificaRigaAnalisi(l, id, i, { prezzoUnitario: p.prezzo })
  }, 'Prezzo della riga dal preventivo scelto')
}
/** Il prezzo è stato confrontato col documento: il segno «da verificare» si toglie. */
export function lvApVerificato(id: string, i: number): void {
  aggiorna((l) => modificaRigaAnalisi(l, id, i, { daVerificare: undefined }), 'Prezzo verificato')
}
export function lvApApplica(id: string): void {
  const r = revAperta(); if (!r) return
  let nuovo = false
  aggiorna((l) => { const x = applicaAnalisi(l, id, r.id); nuovo = x.nuovo; return x.lavoro })
  toast(nuovo ? `Nell'elenco prezzi di ${sigla(r.numero)}: «＋» a destra per metterlo nel computo` : `Prezzo aggiornato nell'elenco di ${sigla(r.numero)}`)
}
export function lvApDuplica(id: string): void { let n = ''; aggiorna((l) => { const d = duplicaAnalisi(l, id); n = d.id; return d.lavoro }); if (n) apri(`pagina:analisi:${n}`) }
export async function lvApTogli(id: string): Promise<void> {
  const ok = await openModal({ title: "Eliminare l'analisi?", message: "Gli articoli che ne hanno preso il prezzo lo tengono; l'analisi non si potrà più stampare né riapplicare.", actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Elimina', variant: 'accent', value: true }] })
  if (ok !== true) return
  aggiorna((l) => togliAnalisi(l, id))
  impostaCorrente(null); render(); pubblica()
}
export function lvApAggiorna(id: string): void {
  if (!pz.righe.length) { toast('Scegli prima un prezzario a destra: da lì si riprendono i prezzi elementari'); lvPzApri('prezzario'); return }
  const a: AnalisiPrezzi = JSON.parse(JSON.stringify(analisiDi(L).find((x) => x.id === id)))
  const p = pz.prezzari.find((y) => y.id === pz.prezzario)
  const cambiate = aggiornaRigheDaListino(a, pz.righe.map((x) => ({ codice: x.codice, prezzo: x.prezzo, ru: x.ru, regione: p?.regione || x.regione, anno: p?.anno || x.anno })))
  if (!cambiate.length) { toast('Nessun prezzo elementare cambiato rispetto al prezzario scelto'); return }
  aggiorna((l) => modificaAnalisi(l, id, { righe: a.righe }), `${cambiate.length} prezz${cambiate.length === 1 ? 'o' : 'i'} elementar${cambiate.length === 1 ? 'e' : 'i'} aggiornat${cambiate.length === 1 ? 'o' : 'i'}`)
}
export function lvApStampa(id: string): void {
  const a = analisiDi(L).find((x) => x.id === id); if (!a) return
  stampaHtml(`Analisi prezzi ${a.codice}`, analisiPrezziHTML(a))
}
export function lvApFascicolo(): void {
  const tutte = analisiDi(L)
  if (!tutte.length) { toast('Nessuna analisi da stampare'); return }
  stampaHtml('Fascicolo delle analisi prezzi', fascicoloAnalisiHTML(tutte))
}
export function lvMenuAnalisi(ev: MouseEvent, id: string): void {
  if (menuNativo(ev)) return
  ev.preventDefault()
  apriMenuContestuale(ev.clientX, ev.clientY, [
    { etichetta: '⎙ Stampa l\'analisi…', azione: () => lvApStampa(id) },
    { etichetta: '⎙ Fascicolo di tutte le analisi…', azione: lvApFascicolo },
    'sep',
    ...(revAperta() ? [{ etichetta: `→ Nell'elenco prezzi di ${sigla(revAperta()!.numero)}`, azione: () => lvApApplica(id) }] : []),
    { etichetta: '≡ Righe dal prezzario', azione: () => lvPzApri('prezzario') },
    { etichetta: '⧉ Duplica', azione: () => lvApDuplica(id) },
    { etichetta: '★ Salva nella libreria', azione: () => lvLibSalvaAnalisi(id) },
    'sep',
    { etichetta: '✕ Elimina', pericolo: true, azione: () => void lvApTogli(id) },
  ], { titolo: analisiDi(L).find((x) => x.id === id)?.codice })
}
