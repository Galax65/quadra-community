/**
 * COMANDI — le voci selezionate: clic sul numero (⇧ un tratto, ⌘/Ctrl una per
 * una, anche cliccando la riga), poi categoria e WBS, su e giù, sposta, copia,
 * incolla, togli. Gli appunti delle voci stanno fuori dal lavoro (localStorage):
 * si copia in un computo, si apre un altro file, si incolla lì.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { nomeConSigla,
  type AppuntiVoci, type Revisione, assegnaStruttura, copiaVoci, eliminaVoci, incollaVoci, diSicurezza, modificaVoce, sonoAppuntiVoci, spostaVoci, spostaVociDi,
} from '../../shared/lavoro'
import { openModal } from '../../shared/ui/components/modal'
import { articoloDi, opzioniStruttura } from './comandi-voci'
import { campo, finestra, scelta } from './finestre'
import { vociVisibili } from './schermata'
import { L, aggiorna, esc, render, rev, toast, vista } from './stato'
import { scelteStruttura } from './struttura-pagina'
import { vaiAllaRiga } from '../../shared/griglia'

const CHIAVE_APPUNTI = 'quadra:appunti-voci'

/** Le voci selezionate, nell'ordine del computo (solo quelle che ci sono ancora). */
export function selezionate(r: Revisione | null = rev()): string[] {
  if (!r || !vista.sel?.size) return []
  return r.voci.filter((v) => vista.sel!.has(v.id)).map((v) => v.id)
}
export function lvSelNessuna(): void { if (vista.sel?.size) { vista.sel.clear(); vista.ancora = undefined; render() } }

/**
 * Clic sul numero della voce: la sceglie (o la toglie, se era la sola). ⇧ prende il
 * tratto dall'ultima scelta, ⌘/Ctrl aggiunge o toglie una voce alla volta. Sulla
 * riga il clic semplice resta del contenuto (campi, pulsanti): solo coi tasti seleziona.
 */
export function lvSeleziona(ev: MouseEvent, voceId: string, dalNumero = false): void {
  const r = rev(); if (!r) return
  const t = ev.target as HTMLElement | null
  if (!dalNumero && (!(ev.shiftKey || ev.metaKey || ev.ctrlKey) || t?.closest('input,textarea,select,button,a,[contenteditable="true"]'))) return
  ev.preventDefault(); ev.stopPropagation()
  window.getSelection()?.removeAllRanges()
  const sel = vista.sel ?? (vista.sel = new Set())
  if (ev.shiftKey && vista.ancora) {
    const ordine = vociVisibili(r, vista).map((x) => x.voce.id)
    const a = ordine.indexOf(vista.ancora), b = ordine.indexOf(voceId)
    if (a >= 0 && b >= 0) { if (!(ev.metaKey || ev.ctrlKey)) sel.clear(); for (const k of ordine.slice(Math.min(a, b), Math.max(a, b) + 1)) sel.add(k) }
  } else if (ev.metaKey || ev.ctrlKey) {
    if (sel.has(voceId)) sel.delete(voceId); else sel.add(voceId)
    vista.ancora = voceId
  } else {
    const sola = sel.size === 1 && sel.has(voceId)
    sel.clear()
    if (!sola) sel.add(voceId)
    vista.ancora = voceId
  }
  render()
}
/** La casella in testa alla griglia: vuota, un clic seleziona tutte le voci a schermo; spuntata (c'è qualcosa di selezionato), un clic deseleziona tutto. */
export function lvSelTutte(on: boolean): void {
  const r = rev(); if (!r) return
  vista.sel = new Set(on ? vociVisibili(r, vista).map((x) => x.voce.id) : [])
  if (!on) vista.ancora = undefined
  render()
}

/** Categoria e WBS alle voci scelte, in un gesto. */
export async function lvSelStruttura(): Promise<void> {
  const r = rev(); const ids = selezionate(r); if (!r || !ids.length || r.stato !== 'aperta') return
  const sc = scelteStruttura(r)
  const LASCIA = '§'
  const v = await finestra(`Categoria e WBS di ${ids.length} voc${ids.length === 1 ? 'e' : 'i'}`, `
    <p class="lv-nota">Quello che si sceglie vale per tutte le voci selezionate; «lascia com'è» non tocca quello che hanno già.</p>
    ${scelta('categoria', 'Categoria', [[LASCIA, '— lascia com\'è —'], ...opzioniStruttura(sc.categorie, undefined, 'nessuna categoria')], LASCIA)}
    ${campo('nuova', 'oppure una categoria nuova', '', 'placeholder="es. Edificio A · Strutture · Fondazioni (fino a 3 livelli, separati da « · »)"')}
    ${scelta('wbs', 'WBS', [[LASCIA, '— lascia com\'è —'], ...opzioniStruttura(sc.wbs, undefined, 'nessuna WBS')], LASCIA)}
    <p class="lv-nota">I nodi WBS si creano nella pagina «Categorie e WBS» (nella barra laterale, sotto COMPUTO).</p>`, 'Assegna')
  if (!v) return
  const nuova = v.nuova.split(/\s*[·>›|/]\s*/).map((x) => x.trim()).filter(Boolean).slice(0, 3).join(' · ')
  const patch = {
    ...(nuova ? { categoria: nuova } : v.categoria !== LASCIA ? { categoria: v.categoria || null } : {}),
    ...(v.wbs !== LASCIA ? { wbs: v.wbs || null } : {}),
  }
  if (!('categoria' in patch) && !('wbs' in patch)) return
  aggiorna((l) => assegnaStruttura(l, r.id, ids, patch), `${ids.length} voc${ids.length === 1 ? 'e aggiornata' : 'i aggiornate'}`)
}

/**
 * Oneri della sicurezza sì o no, per le voci scelte: la sicurezza è dell'ARTICOLO,
 * quindi cambia anche per le altre voci che usano gli stessi articoli (lo si dice).
 */
export function lvSelSicurezza(on: boolean): void {
  const r = rev(); const ids = selezionate(r); if (!r || !ids.length || r.stato !== 'aperta') return
  // la sicurezza è della voce: le altre voci con lo stesso articolo restano come sono
  const sel = new Set(ids)
  const art = new Map(r.articoli.map((a) => [a.id, a]))
  const da = r.voci.filter((v) => sel.has(v.id) && art.has(v.articolo) && diSicurezza(v, art.get(v.articolo)!) !== on)
  if (!da.length) { toast(on ? 'Sono già tutte della sicurezza' : 'Nessuna è della sicurezza'); return }
  aggiorna((l) => da.reduce((x, v) => modificaVoce(x, r.id, v.id, { sicurezza: on === !!art.get(v.articolo)!.sicurezza ? undefined : on }), l),
    `${da.length} vo${da.length === 1 ? 'ce' : 'ci'} ${on ? 'negli oneri della sicurezza (non soggetti a ribasso)' : 'tolte dalla sicurezza'}`)
}

/** Su o giù di un posto, nell'ordine del computo. */
export function lvSelSu(): void { const r = rev(); const ids = selezionate(r); if (r && ids.length) aggiorna((l) => spostaVociDi(l, r.id, ids, -1)) }
export function lvSelGiu(): void { const r = rev(); const ids = selezionate(r); if (r && ids.length) aggiorna((l) => spostaVociDi(l, r.id, ids, 1)) }

/** Sposta le voci scelte, in blocco, prima di una voce o in fondo. */
export async function lvSelSposta(): Promise<void> {
  const r = rev(); const ids = selezionate(r); if (!r || !ids.length || r.stato !== 'aperta') return
  const sel = new Set(ids)
  const opz: [string, string][] = [
    ['§inizio', 'in cima al computo'],
    ...r.voci.map((v, i): [string, string] => [v.id, `${sel.has(v.id) ? '· ' : ''}prima della n. ${i + 1} — ${articoloDi(r, v).codice || ''} ${articoloDi(r, v).descrizione.slice(0, 60)}`]),
    ['§fondo', 'in fondo al computo'],
  ]
  const v = await finestra(`Sposta ${ids.length} voc${ids.length === 1 ? 'e' : 'i'}`, `
    <p class="lv-nota">Le voci scelte si spostano insieme, nel loro ordine. È l'ordine del computo («Manuale»): le viste per categorie e WBS seguono la struttura.</p>
    ${scelta('dove', 'Dove', opz, '§fondo')}`, 'Sposta')
  if (!v) return
  const primaDi = v.dove === '§fondo' ? null : v.dove === '§inizio' ? r.voci[0]?.id ?? null : v.dove
  aggiorna((l) => spostaVoci(l, r.id, ids, primaDi), `${ids.length} voc${ids.length === 1 ? 'e spostata' : 'i spostate'}`)
}

/** Toglie le voci scelte (gli articoli restano nell'elenco prezzi). */
export async function lvSelTogli(): Promise<void> {
  const r = rev(); const ids = selezionate(r); if (!r || !ids.length || r.stato !== 'aperta') return
  const ok = await openModal({ title: `Eliminare ${ids.length} voc${ids.length === 1 ? 'e' : 'i'}?`, message: `Le voci escono dal${r.tipo === 'perizia' ? 'la perizia' : ' computo'} con le loro misure; gli articoli restano nell'elenco prezzi.`, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Elimina', variant: 'accent', value: true }] })
  if (ok !== true) return
  if (aggiorna((l) => eliminaVoci(l, r.id, ids), `${ids.length} voc${ids.length === 1 ? 'e tolta' : 'i tolte'}`)) vista.sel?.clear()
}

/* ── Gli appunti delle voci ──────────────────────────────────────────── */

export function leggiAppunti(): AppuntiVoci | null {
  try { const x = JSON.parse(localStorage.getItem(CHIAVE_APPUNTI) || 'null'); return sonoAppuntiVoci(x) && x.voci.length ? x : null } catch { return null }
}
function scriviAppunti(a: AppuntiVoci): boolean {
  try { localStorage.setItem(CHIAVE_APPUNTI, JSON.stringify(a)); return true } catch { return false }
}

/** Copia le voci scelte (o quella data) con articolo e misure: anche da una revisione chiusa. */
export function lvSelCopia(voceId?: string): void {
  const r = rev(); if (!r) return
  const ids = voceId && !vista.sel?.has(voceId) ? [voceId] : selezionate(r)
  if (!ids.length) { toast('Seleziona prima le voci: clic sul numero, ⇧ per un tratto, ⌘/Ctrl una per una'); return }
  copiaAppunti(L, r, ids)
}
export function copiaAppunti(l: typeof L, r: Revisione, ids: string[], nome?: string): void {
  const da = `${nome ? nome + ' · ' : ''}${nomeConSigla(r, { prima: true, ripiego: '' })}`
  const a = copiaVoci(l, r.id, ids, da)
  toast(scriviAppunti(a)
    ? `${a.voci.length} voc${a.voci.length === 1 ? 'e copiata' : 'i copiate'} con le misure: «⎘ Incolla» (⌘/Ctrl+V) in un computo o in una perizia aperti, anche di un altro lavoro`
    : 'Non riesco a tenere gli appunti su questo dispositivo')
}

/** Incolla le voci copiate nella revisione aperta: dopo l'ultima selezionata, o in fondo. */
export function lvIncolla(dopo?: string): void {
  const r = rev()
  if (!r || r.stato !== 'aperta' || r.tipo === 'contratto') { toast('Le voci si incollano in un computo in lavorazione o in una perizia in bozza'); return }
  const a = leggiAppunti(); if (!a) { toast('Non ci sono voci copiate: selezionale e «⧉ Copia» (⌘/Ctrl+C)'); return }
  incollaAppunti(r, a, dopo ?? selezionate(r).at(-1) ?? null)
}
export function incollaAppunti(r: Revisione, a: AppuntiVoci, dopo: string | null = null, primaDi?: string | null): string[] {
  let esito: ReturnType<typeof incollaVoci> | null = null
  const ok = aggiorna((l) => { esito = incollaVoci(l, r.id, a, { dopo, primaDi }); return esito.lavoro })
  if (!ok || !esito) return []
  const e = esito as ReturnType<typeof incollaVoci>
  vista.sel = new Set(e.ids); vista.ancora = e.ids.at(-1)
  render()
  toast(`${e.ids.length} voc${e.ids.length === 1 ? 'e incollata' : 'i incollate'} da ${a.da}${e.articoliRiusati ? ` · ${e.articoliRiusati} con un articolo già in elenco (vale il suo prezzo)` : ''}${r.tipo === 'perizia' && e.articoliNuovi ? ` · ${e.articoliNuovi} articol${e.articoliNuovi === 1 ? 'o nuovo è un NP' : 'i nuovi sono NP'}` : ''}`, 6000)
  requestAnimationFrame(() => vaiAllaRiga(e.ids[0] || ''))
  return e.ids
}

/** La striscia delle voci selezionate, sopra la griglia. */
export function barraSelezioneHtml(r: Revisione): string {
  const ids = selezionate(r)
  if (!ids.length) return ''
  const scrive = r.stato === 'aperta'
  const manuale = vista.ordine === 'manuale'
  const b = (etichetta: string, onclick: string, titolo: string, extra = ''): string => `<button class="ehb-btn ehb-btn--sm${extra}" onclick="${esc(onclick)}" title="${esc(titolo)}">${etichetta}</button>`
  return `<div class="lv-selbar" role="toolbar" aria-label="Voci selezionate">
    <b>${ids.length} voc${ids.length === 1 ? 'e selezionata' : 'i selezionate'}</b>
    ${scrive ? b('⌸ Categoria e WBS…', 'lvSelStruttura()', 'Assegna categoria e WBS a tutte le voci selezionate') : ''}
    ${scrive ? b('⛑ Sicurezza', 'lvSelSicurezza(true)', 'Le voci selezionate sono oneri della sicurezza, non soggetti a ribasso') + b('Non sicurezza', 'lvSelSicurezza(false)', 'Le voci selezionate tornano lavori soggetti a ribasso', ' ehb-btn--ghost') : ''}
    ${scrive && manuale ? b('↑', 'lvSelSu()', 'Su di un posto (Alt+↑)') + b('↓', 'lvSelGiu()', 'Giù di un posto (Alt+↓)') + b('⇅ Sposta…', 'lvSelSposta()', 'Sposta le voci selezionate prima di un\'altra voce, in cima o in fondo') : ''}
    ${scrive ? b('⇄ Sostituisci…', 'lvSostituisci()', 'Trova e sostituisci nelle descrizioni delle voci selezionate') : ''}
    ${b('⧉ Copia', 'lvSelCopia()', 'Copia le voci con le loro misure (⌘/Ctrl+C): si incollano qui, in un\'altra revisione o in un altro lavoro')}
    ${scrive && leggiAppunti() ? b('⎘ Incolla qui sotto', 'lvIncolla()', 'Incolla le voci copiate dopo l\'ultima selezionata (⌘/Ctrl+V)') : ''}
    ${scrive ? b('✕ Elimina', 'lvSelTogli()', 'Elimina le voci selezionate (Canc)', ' ehb-btn--ghost') : ''}
    <span class="ehb-hdr__spacer"></span>
    ${b('Deseleziona', 'lvSelNessuna()', 'Esc', ' ehb-btn--ghost')}
  </div>`
}

/* ── I tasti, fuori dai campi ─────────────────────────────────────────── */

document.addEventListener('keydown', (ev) => {
  const t = ev.target as HTMLElement | null
  if (t?.closest('input,textarea,select,[contenteditable="true"]') || document.querySelector('.ehb-modal, [role="dialog"][open]')) return
  const r = rev(); if (!r) return
  const mod = ev.metaKey || ev.ctrlKey
  const ids = selezionate(r)
  if (ev.key === 'Escape' && ids.length) { ev.preventDefault(); lvSelNessuna(); return }
  if (mod && ev.key.toLowerCase() === 'a' && !ev.shiftKey) { ev.preventDefault(); lvSelTutte(true); return }
  if (mod && ev.key.toLowerCase() === 'c' && ids.length && !window.getSelection()?.toString()) { ev.preventDefault(); lvSelCopia(); return }
  if (mod && ev.key.toLowerCase() === 'v' && leggiAppunti() && r.stato === 'aperta') { ev.preventDefault(); lvIncolla(); return }
  if (!ids.length || r.stato !== 'aperta') return
  if ((ev.key === 'Delete' || ev.key === 'Backspace') && !mod) { ev.preventDefault(); void lvSelTogli(); return }
  if (ev.altKey && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && vista.ordine === 'manuale') { ev.preventDefault(); if (ev.key === 'ArrowUp') lvSelSu(); else lvSelGiu() }
})
