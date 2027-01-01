/**
 * COMANDI — l'aiuto alla compilazione: la scheda «Per la voce», i lavori dello studio, la partenza
 * guidata e il prossimo passo. Tutto si calcola qui, senza rete; niente entra nel lavoro senza un
 * clic, e prima di tutto si guarda il prezzario del lavoro.
 */
import { applicaPartenza, PARTENZE, partenzePer } from '../../shared/aiuto/partenze'
import { cercaNeiLavori, misureUsate, quandoPrezzo, usateInsieme, type ArticoloStudio, type SchedaLavoro } from '../../shared/aiuto/lavori-studio'
import { prossimoPasso } from '../../shared/aiuto/prossimo-passo'
import { sendToHub } from '../../shared/bus'
import { analisiDi, interventoDi, modificabile, modificaVoce, nuovaAnalisi, type Articolo, type Revisione } from '../../shared/lavoro'
import { caricaPrezzario } from '../../shared/prezzari/carica'
import { articoloDaRiga } from '../../shared/prezzari/cerca-codici'
import { cercaSimili } from '../../shared/prezzari/cerca-simile'
import { testoDi } from '../../shared/revisore/testo'
import { openModal } from '../../shared/ui/components/modal'
import type { PriceRow } from '../computo/engine/types'
import { aggiornaPrezzari, prendi } from './comandi-pannello'
import { lvConsegna } from './comandi-revisioni'
import { controlliAperti, lvRvAlterna, quandoEsaminato } from './comandi-revisore'
import { lvCre, lvEmetti, lvMostra, lvNuovoSal, lvPromuovi } from './comandi-sal'
import { articoloDi, lvModificaVoce } from './comandi-voci'
import { apri } from './main'
import { pannelloPrezziHtml } from './prezzi'
import type { LavoriStudio } from './prezzi-studio'
import { $, L, aggiorna, apriMisure, av, esc, impostaFuocoDopo, oggi, pz, render, rev, toast, vista } from './stato'
import { vaiAllaRiga } from '../../shared/griglia'

/* ── Il prezzario del lavoro ──────────────────────────────────────────── */

type Prezzario = { id: string; nome: string; regione?: string; anno?: string }
/** L'ultimo usato nel lavoro; se non ne ha, quello aperto nel pannello. */
function prezzarioDelLavoro(): Prezzario | null {
  const id = L.prezzari.at(-1)?.id ?? pz.prezzario
  const p = pz.prezzari.find((x) => x.id === id)
  return p ? { id: p.id, nome: p.nome, ...(p.regione ? { regione: p.regione } : {}), ...(p.anno ? { anno: String(p.anno) } : {}) } : null
}
async function righePrezzario(): Promise<{ p: Prezzario; righe: PriceRow[] } | null> {
  if (!pz.prezzari.length) await aggiornaPrezzari()
  const p = prezzarioDelLavoro(); if (!p) return null
  try { return { p, righe: await caricaPrezzario(p.id) } } catch { return null }
}
/** Gli articoli che somigliano a una descrizione: con le prime parole, sempre meno finché qualcosa si trova. */
export function similiA(righe: PriceRow[], a: Pick<Articolo, 'codice' | 'descrizione'>, max = 6): PriceRow[] {
  const piene = new Set(testoDi({ codice: '', descrizione: a.descrizione } as Articolo).parole)
  const pp = a.descrizione.split(/[^\p{L}\p{N}]+/u).filter((w) => piene.has(w.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''))).slice(0, 5)
  for (let n = pp.length; n >= 1; n--) {
    const out = cercaSimili(righe, pp.slice(0, n).join(' '), max + 1).map((t) => righe[t.indice]!).filter((r) => !a.codice || r.codice !== a.codice)
    if (out.length >= 2 || (n === 1 && out.length)) return out.slice(0, max)
  }
  return []
}

/* ── La voce su cui si è ──────────────────────────────────────────────── */

let voceAttiva: string | null = null
const visibile = (): boolean => pz.aperto && pz.scheda === 'voce'
/** Ridisegna solo il pannello: chi sta scrivendo una misura non perde il campo. */
function aggiornaPannello(): void {
  const el = $('lv-pz-body'); if (!el || !pz.aperto || !rev()) return
  const t = document.createElement('template'); t.innerHTML = pannelloPrezziHtml(rev(), pz)
  const nuovo = t.content.querySelector('#lv-pz-body'); if (nuovo) el.innerHTML = nuovo.innerHTML
}
/** Che cosa si sa della voce attiva; il prezzario e gli altri lavori arrivano dopo, se non ci sono ancora. */
let _corsa = 0
export function calcolaPerVoce(): void {
  const r = rev(), v = r?.voci.find((x) => x.id === voceAttiva)
  if (!r || !v || av()) { pz.perVoce = undefined; return }
  const a = articoloDi(r, v); if (!a) { pz.perVoce = undefined; return }
  const prima = pz.perVoce, stessa = prima?.voce === v.id && prima.codice === a.codice && prima.descrizione === a.descrizione
  const schede = schedeStudio()
  pz.perVoce = {
    voce: v.id, codice: a.codice, descrizione: a.descrizione, daScegliere: !a.codice.trim() && a.prezzo == null,
    prezzario: stessa ? prima!.prezzario : prezzarioDelLavoro()?.nome, simili: stessa ? prima!.simili : null,
    insieme: schede ? usateInsieme(schede, a, r.articoli) : null, misure: misureUsate(schede ?? [], a, { r, tranne: v.id }),
  }
  chiediStudio()
  if (stessa && prima!.simili) return
  const mia = ++_corsa
  void righePrezzario().then((x) => {
    if (mia !== _corsa || !pz.perVoce) return
    pz.perVoce.prezzario = x?.p.nome; pz.perVoce.simili = x ? similiA(x.righe, a) : []
    if (visibile()) aggiornaPannello()
  })
}
let _tv: number | undefined
document.addEventListener('focusin', (ev) => segui(ev.target as HTMLElement | null))
document.addEventListener('click', (ev) => segui(ev.target as HTMLElement | null))
function segui(el: HTMLElement | null): void {
  const id = el?.closest<HTMLElement>('#lv-corpo [data-voce]')?.dataset.voce
  if (!id || id === voceAttiva) return
  voceAttiva = id
  if (!visibile()) return
  clearTimeout(_tv); _tv = window.setTimeout(() => { calcolaPerVoce(); aggiornaPannello() }, 120)
}
/** «Per la voce», aperta su una voce precisa. */
export function lvPerVoce(id?: string): void {
  if (id) voceAttiva = id
  else if (!rev()?.voci.some((v) => v.id === voceAttiva)) voceAttiva = [...(vista.sel ?? [])][0] ?? null
  pz.aperto = true; pz.scheda = 'voce'; pz.q = ''; calcolaPerVoce(); render()
}

/** L'articolo scelto fra i simili: diventa quello della voce col solo titolo, o una voce nuova. */
export function lvVcSimile(i: number): void {
  const x = pz.perVoce?.simili?.[i], p = prezzarioDelLavoro(); if (!x || !pz.perVoce) return
  if (pz.perVoce.daScegliere) pz.sostituisci = [pz.perVoce.voce]
  prendi(articoloDaRiga(x, p?.id), p ?? undefined)
}
export function lvVcInsieme(i: number): void { const x = pz.perVoce?.insieme?.voci[i]; if (x) void prendiDaStudio(x.articolo, x.da) }
/** Le righe di misura di un'altra volta, in coda a quelle della voce. */
export function lvVcMisure(i: number): void {
  const m = pz.perVoce?.misure[i], r = rev(), v = r?.voci.find((x) => x.id === pz.perVoce?.voce); if (!m || !r || !v) return
  const proprie = v.misure.filter((x) => x.descrizione || x.quantita || x.vediVoce)
  apriMisure(v.id); impostaFuocoDopo(`mis|${v.id}|${proprie.length}:descrizione`)
  aggiorna((l) => modificaVoce(l, r.id, v.id, { misure: [...proprie, ...m.misure.map(({ nuovaPartita: _n, ...x }) => (void _n, { ...x }))] }), `${m.misure.length === 1 ? 'Una riga copiata' : `${m.misure.length} righe copiate`} (${m.da}): le dimensioni sono di allora, correggile`)
}

/* ── I lavori dello studio ────────────────────────────────────────────── */

const schedeStudio = (): SchedaLavoro[] | null => (pz.studio && pz.studio !== 'chiesto' ? pz.studio.schede : null)
let lettiAlle = 0
/** Si leggono la prima volta che servono, e di nuovo dopo qualche minuto. */
export function chiediStudio(): void {
  if (pz.studio === 'chiesto' || (pz.studio && Date.now() - lettiAlle < 5 * 60_000)) return
  if (!pz.studio) pz.studio = 'chiesto'
  lettiAlle = Date.now()
  sendToHub({ type: 'app:lavori-studio' })
}
export function arrivaStudio(m: LavoriStudio): void {
  pz.studio = { schede: m.schede, nonLetti: m.nonLetti, disponibile: m.disponibile, ...(m.errore ? { errore: m.errore } : {}) }
  cercaStudio()
  if (visibile()) { calcolaPerVoce(); aggiornaPannello() } else if (pz.scheda === 'altro' && !pz.altro) aggiornaPannello()
}
export function cercaStudio(): void {
  const s = schedeStudio()
  pz.studioTrovati = s && pz.scheda === 'altro' && !pz.altro ? cercaNeiLavori(s, pz.q) : undefined
}
/** Prima il prezzario del lavoro: se il codice c'è, la voce è quella, col prezzo di oggi. Se no si copia, dicendo da dove. */
async function prendiDaStudio(a: ArticoloStudio, da: SchedaLavoro): Promise<void> {
  const x = a.codice.trim() ? await righePrezzario() : null
  const riga = x?.righe.find((y) => y.codice.trim().toUpperCase() === a.codice.trim().toUpperCase() && y.um === a.um)
  if (riga && x) { prendi(articoloDaRiga(riga, x.p.id), x.p); toast(`${a.codice}: dal prezzario del lavoro (${x.p.nome}), non dal prezzo di «${da.nome}»`, 5000); return }
  const fonte = `copiato da «${da.nome}»${da.data ? `, ${da.data}` : ''}: ${quandoPrezzo(a, da)}`
  prendi({
    codice: a.codice, descrizione: a.descrizione, um: a.um, prezzo: a.prezzo, origine: 'manuale', ...(a.estesa ? { estesa: a.estesa } : {}), ...(a.sicurezza ? { sicurezza: true } : {}), ...(a.incMdo ? { incMdo: a.incMdo } : {}),
    storico: [{ data: oggi(), da: null, a: a.prezzo, nota: fonte }],
  })
  toast(`Prezzo ${fonte}. Controlla che valga ancora`, 6000)
}
export function lvStPrendi(i: number): void {
  const t = pz.studioTrovati?.[i]; if (!t) return
  if (t.tipo === 'voce') { void prendiDaStudio(t.articolo, t.da); return }
  let codice = ''
  aggiorna((l) => {
    const n = nuovaAnalisi(l, {}); codice = analisiDi(n.lavoro).find((a) => a.id === n.id)!.codice
    return { ...n.lavoro, analisi: analisiDi(n.lavoro).map((a) => (a.id === n.id ? { ...structuredClone(t.analisi), id: n.id, codice } : a)) }
  }, undefined)
  toast(`${codice}: analisi copiata da «${t.da.nome}»${t.da.data ? `, ${t.da.data}` : ''}. I prezzi delle righe sono di allora`, 6000)
}

/* ── Nella finestra della voce: «nel prezzario c'è già» ───────────────── */

let _fv: { righe: PriceRow[]; p: Prezzario; trovate: PriceRow[] } | null = null
let _fvScelta: { x: PriceRow; p: Prezzario } | null = null
let _tf: number | undefined
/** Mentre si scrive la descrizione di una voce senza codice. */
export function lvFvCerca(el: HTMLInputElement): void {
  clearTimeout(_tf)
  _tf = window.setTimeout(async () => {
    const box = el.closest('.lv-form')?.querySelector<HTMLElement>('[data-fv]'), codice = el.closest('.lv-form')?.querySelector<HTMLInputElement>('[name="codice"]')
    if (!box || !codice) return
    if (el.value.trim().length < 4 || (codice.value.trim() && codice.value !== _fvScelta?.x.codice)) { box.innerHTML = ''; return }
    const x = await righePrezzario(); if (!x || !box.isConnected) return
    _fv = { righe: x.righe, p: x.p, trovate: similiA(x.righe, { codice: '', descrizione: el.value }, 4) }
    box.innerHTML = _fv.trovate.length ? `<p class="lv-nota">Nel prezzario del lavoro (${esc(x.p.nome)}) c'è già:</p>${_fv.trovate.map((r, i) => `<div class="lv-fv"><span class="lv-pz-cod">${esc(r.codice)}</span><span class="lv-fv__d" title="${esc(r.declaratoria)}">${esc(r.desc_short || r.declaratoria)}</span><span class="lv-pz-um">${esc(r.um)}</span><button type="button" class="ehb-btn ehb-btn--sm" onclick="lvFvUsa(this,${i})" title="Codice, descrizione, unità e prezzo del prezzario">Usa questa</button></div>`).join('')}` : ''
  }, 250)
}
export function lvFvUsa(b: HTMLElement, i: number): void {
  const x = _fv?.trovate[i], f = b.closest('.lv-form'); if (!x || !f || !_fv) return
  const a = articoloDaRiga(x, _fv.p.id); _fvScelta = { x, p: _fv.p }
  const metti = (n: string, v: string): void => { const e = f.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${n}"]`); if (e) e.value = v }
  metti('codice', a.codice); metti('um', a.um); metti('descrizione', a.descrizione); metti('estesa', a.estesa ?? ''); metti('prezzo', a.prezzo != null ? String(a.prezzo).replace('.', ',') : '')
  b.closest('[data-fv]')!.innerHTML = `<p class="lv-nota">Presa da ${esc(_fv.p.nome)}: ${esc(a.codice)}.</p>`
}
/** L'articolo scelto nella finestra, se codice e prezzo sono rimasti quelli: vale come dal prezzario. */
export function sceltaFinestra(art: Partial<Articolo>): { articolo: Partial<Articolo>; prezzario: Prezzario } | null {
  const s = _fvScelta; _fvScelta = null
  if (!s) return null
  const a = articoloDaRiga(s.x, s.p.id)
  return a.codice === art.codice && a.prezzo === (art.prezzo ?? null) && a.um === art.um ? { articolo: { origine: 'prezzario', prezzario: s.p.id, ...(a.incMdo ? { incMdo: a.incMdo } : {}) }, prezzario: s.p } : null
}

/* ── La partenza guidata ──────────────────────────────────────────────── */

export async function lvPartenza(): Promise<void> {
  const r = rev(); if (!r || r.tipo !== 'computo' || !modificabile(L, r.id)) { toast('La partenza guidata serve a un computo in lavorazione'); return }
  const ordine = partenzePer(interventoDi(L)), propria = ordine[0]!.propria
  const body = document.createElement('div'); body.className = 'lv-form lv-partenza'
  body.innerHTML = `<p class="lv-nota">Un elenco di cose a cui pensare: spunta quelle che ci sono. Entrano le categorie, e una voce col solo titolo per ogni lavorazione. Quantità, codici e prezzi li metti tu, dal prezzario.</p>
    <label class="lv-f"><span>Tipo di intervento${propria ? ' (dai dati del lavoro)' : ''}</span><select data-tipo>${ordine.map((x) => `<option value="${x.partenza.id}">${esc(x.partenza.nome)}</option>`).join('')}</select></label>
    <div class="lv-partenza__g" data-gruppi></div>
    <label class="lv-f lv-f--spunta"><input type="checkbox" data-wbs><span>Anche la WBS: un nodo per ogni categoria</span></label>`
  const sel = body.querySelector<HTMLSelectElement>('[data-tipo]')!, gruppi = body.querySelector<HTMLElement>('[data-gruppi]')!
  const mostra = (): void => {
    gruppi.innerHTML = PARTENZE.find((p) => p.id === sel.value)!.gruppi.map((g) => `<fieldset><legend><label><input type="checkbox" data-cat="${esc(g.categoria)}"> ${esc(g.categoria)}</label></legend>${g.lavorazioni.map((x) => `<label><input type="checkbox" data-lav="${esc(x)}"> ${esc(x)}</label>`).join('')}</fieldset>`).join('')
  }
  // spuntando la categoria si prendono tutte le sue lavorazioni, e si toglie quello che non serve; una lavorazione porta la sua categoria
  gruppi.addEventListener('change', (ev) => {
    const i = ev.target as HTMLInputElement, f = i.closest('fieldset')!, cat = f.querySelector<HTMLInputElement>('[data-cat]')!
    if (i === cat) f.querySelectorAll<HTMLInputElement>('[data-lav]').forEach((x) => { x.checked = cat.checked })
    else if (i.checked) cat.checked = true
  })
  sel.addEventListener('change', mostra); mostra()
  const ok = await openModal({ title: 'Partenza guidata', body, largo: true, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Metti nel computo', variant: 'accent', value: true }] })
  if (ok !== true) return
  const scelte = [...gruppi.querySelectorAll('fieldset')].filter((f) => f.querySelector<HTMLInputElement>('[data-cat]')!.checked)
    .map((f) => ({ categoria: f.querySelector<HTMLElement>('[data-cat]')!.dataset.cat!, lavorazioni: [...f.querySelectorAll<HTMLInputElement>('[data-lav]:checked')].map((x) => x.dataset.lav!) }))
  if (!scelte.length) { toast('Niente spuntato: il computo resta com\'era'); return }
  let voci: string[] = [], categorie = 0
  if (!aggiorna((l) => { const x = applicaPartenza(l, r.id, scelte, { wbs: body.querySelector<HTMLInputElement>('[data-wbs]')!.checked }); voci = x.voci; categorie = x.categorie; return x.lavoro })) return
  if (vista.ordine === 'manuale' && voci.length) vista.ordine = 'categorie'
  toast(`${categorie} categorie e ${voci.length} voci col solo titolo: per ognuna scegli l'articolo dal prezzario`, 5000)
  if (voci.length) lvPerVoce(voci[0]); else render()
}

/* ── Il prossimo passo ────────────────────────────────────────────────── */

const CHIAVE_PASSO = 'quadra:lavoro:prossimo-passo'
export const passoNascosto = (): boolean => { try { return localStorage.getItem(CHIAVE_PASSO) === 'no' } catch { return false } }
export function lvPassoMostra(si: boolean): void {
  try { if (si) localStorage.removeItem(CHIAVE_PASSO); else localStorage.setItem(CHIAVE_PASSO, 'no') } catch { /* vale per adesso */ }
  render(); if (!si) toast('Nascosto. Si rimette da «⋯ Altro»', 4000)
}
const passo = (): ReturnType<typeof prossimoPasso> => (passoNascosto() ? null : prossimoPasso(L, { r: rev(), a: av() }, controlliAperti()))
/** Quello che sta dentro la riga; vuota, la riga non si vede. */
export function passoHtml(): string {
  const p = passo(); if (!p) return ''
  return `<b>Adesso</b><span class="lv-passo__t">${esc(p.testo)}</span><button class="ehb-btn ehb-btn--sm ehb-btn--accent-soft" onclick="lvPassoVai()">${esc(p.comando)}</button><button class="ehb-icon-btn" onclick="lvPassoMostra(false)" aria-label="Nascondi il prossimo passo" title="Nascondi: si rimette da «⋯ Altro»">✕</button>`
}
// finito un esame, la riga si aggiorna da sola
quandoEsaminato(() => {
  const el = $('lv-passo'); if (!el) return
  const prima = el.offsetHeight
  el.innerHTML = passoHtml()
  // se la riga compare o sparisce, quello che si stava leggendo nella griglia non si sposta
  const d = el.offsetHeight - prima, corpo = document.querySelector<HTMLElement>('#lv-app .lv-body')
  if (d && corpo?.scrollTop) corpo.scrollTop += d
})
/** Appena dopo una modifica i controlli si rifanno: intanto resta la riga di prima, che se no sparirebbe e tornerebbe ogni volta. */
export const passoInAttesa = (): string => (!passoNascosto() && !controlliAperti() ? $('lv-passo')?.innerHTML ?? '' : '')
export function lvPassoVai(): void {
  const f = passo()?.fai; if (!f) return
  switch (f.cosa) {
    case 'dati': apri('dati'); return
    case 'partenza': void lvPartenza(); return
    case 'controlli': if (!$('lv-revisore')) lvRvAlterna(); return
    case 'consegna': void lvConsegna(); return
    case 'promuovi': void lvPromuovi(); return
    case 'sal': void lvNuovoSal(); return
    case 'emetti': void lvEmetti(); return
    case 'cre': void lvCre(); return
    case 'mostra-contratto': lvMostra('tutte'); return
    case 'qe': apri(`pagina:qe:${rev()?.id}`); return
    case 'apri': apri(f.id); return
    case 'voce': vaiAllaVoce(rev(), f.id, f.per)
  }
}
function vaiAllaVoce(r: Revisione | null, id: string, per: 'articolo' | 'prezzo' | 'quantita'): void {
  if (!r) return
  vista.q = ''; vista.gruppiChiusi?.clear()
  if (per === 'articolo') lvPerVoce(id)
  else { if (per === 'quantita') { apriMisure(id); impostaFuocoDopo(`mis|${id}|0:descrizione`) } render() }
  requestAnimationFrame(() => {
    vaiAllaRiga(id)
    if (per === 'quantita' && !document.activeElement?.closest('[data-voce]')) document.querySelector<HTMLElement>(`#lv-q-${CSS.escape(id)} input`)?.focus()
  })
  if (per === 'prezzo') void lvModificaVoce(id)
}
