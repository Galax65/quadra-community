/**
 * COMANDI — il Revisore nella pagina. L'esame gira nelle PAUSE: ogni modifica lo rimanda, e quando
 * finisce si aggiornano solo l'indicatore, il pannello e i segni, senza ridisegnare la griglia (chi
 * sta scrivendo non perde il campo). Il prezzario del lavoro si legge da solo dopo qualche secondo
 * di quiete, o subito se si aprono i controlli. Niente si corregge senza conferma.
 */
import { cambiaArticoloVoci, chiudiControllo, esaminaLavoro, importiRevisione, modificaArticolo, registraPrezzario, riapriControllo, type Controllo, type Lavoro, type Posto } from '../../shared/lavoro'
import type { ScaffaleControlli } from '../../shared/lavoro/controllo-prezzario'
import { articoloDaRiga } from '../../shared/prezzari/cerca-codici'
import { controlliPer, riepilogoHtml } from '../../shared/revisore/riepilogo'
import type { PriceRow } from '../computo/engine/types'
import { quandoLettoScaffale, scaffaleControlli, versioneScaffale } from './comandi-prezzi'
import { lvScrittaInRichiamo } from './comandi-voci'
import { campo, finestra } from './finestre'
import { apri } from './main'
import { CHIAVE_REGOLE, opzioniStudio } from '../../shared/revisore/taratura-studio'
import { type Esame, indicatoreHtml, nuovaVistaRevisore, pannelloRevisoreHtml, revisioneDi, segni, segnoHtml, vociDi } from './revisore-pannello'
import { eur, percorsoGruppo } from './schermata'
import { $, L, aggiorna, apriMisure, av, corrente, revDiAv, esc, impostaFuocoDopo, oggi, pz, render, rev, toast, vista } from './stato'
import { vaiAllaRiga } from '../../shared/griglia'

const rv = nuovaVistaRevisore()
/** L'elenco prezzi era aperto quando si sono aperti i controlli: chiudendoli torna. */
let pzPrima = false

/* ── L'esame, nelle pause ─────────────────────────────────────────────── */

const PAUSA = 400, QUIETE = 3000
let esame: (Esame & { l: Lavoro; versione: number }) | null = null
let colPrezzario = false
let _t: number | undefined, _tq: number | undefined

const fresco = (): boolean => !!esame && esame.l === L && esame.versione === versioneScaffale() && (!colPrezzario || esame.conPrezzario)
function esamina(): Esame {
  const s: ScaffaleControlli | 'carica' | null = colPrezzario ? scaffaleControlli() : null, letto = s && s !== 'carica' ? s : null
  esame = { ...esaminaLavoro(L, { ...opzioniStudio(), ...(letto ? { prezzari: letto } : {}) }), conPrezzario: !!letto, l: L, versione: versioneScaffale() }
  _esaminato()
  return esame
}
/** Chi si aggiorna a esame finito (il prossimo passo), e gli avvisi aperti dell'ultimo, se è fresco. */
let _esaminato: () => void = () => undefined
export function quandoEsaminato(f: () => void): void { _esaminato = f }
export const controlliAperti = (): Controllo[] | null => (fresco() ? esame!.aperti : null)
function programma(): void {
  clearTimeout(_t)
  _t = window.setTimeout(() => { _t = undefined; if (!inPagina() || fresco()) return; esamina(); aggiornaRevisore() }, PAUSA)
}
/** Il prezzario si legge quando non si scrive da un po': la prima volta prende un momento. */
function programmaPrezzario(): void {
  if (colPrezzario) return
  clearTimeout(_tq)
  _tq = window.setTimeout(() => { if (inPagina()) { colPrezzario = true; programma() } }, QUIETE)
}
const inPagina = (): boolean => !!$('lv-rv-ind')
document.addEventListener('keydown', () => { if (_t != null) programma(); if (_tq != null) programmaPrezzario() }, true)
// le regole cambiate nelle impostazioni dello studio (hub): quello che si vede si rifà
window.addEventListener('storage', (e) => { if (e.key !== CHIAVE_REGOLE) return; esame = null; render() })
quandoLettoScaffale(() => { if (inPagina()) programma() })

/** Un altro lavoro aperto: niente resta di quello di prima. */
export function azzeraRevisore(): void { esame = null; colPrezzario = false; rv.voce = null; rv.spiega.clear(); rv.livello = 'tutti'; rv.area = '' }

/** Il pannello, se è aperto; l'elenco prezzi, se qualcuno l'ha chiesto, prende il suo posto. */
export function pannelloRevisore(): string {
  if (pz.aperto) rv.aperto = false
  return rv.aperto ? pannelloRevisoreHtml(L, esame, rv) : ''
}

/** Dopo ogni ridisegno: indicatore e segni dell'ultimo esame, e uno nuovo se qualcosa è cambiato. */
export function dopoRenderRevisore(): void {
  if (!inPagina()) return
  indicatoreESegni()
  if (!fresco()) programma()
  programmaPrezzario()
}

function indicatoreESegni(): void {
  const ind = $('lv-rv-ind'); if (ind) ind.innerHTML = indicatoreHtml(esame, rv.aperto)
  const corpo = $('lv-corpo'), a = av(), r = a ? revDiAv(a) : rev()
  if (!corpo || !r) return
  corpo.querySelectorAll('.lv-segno').forEach((x) => x.remove())
  const ss = esame ? segni(r, esame.aperti, a?.id) : null
  if (!ss?.size) return
  const riga = new Map<string, number>()
  corpo.querySelectorAll<HTMLElement>('tr.lv-voce, tr.ehb-gr-mis').forEach((tr) => {
    const id = tr.dataset.voce; if (!id) return
    if (tr.classList.contains('ehb-gr-mis')) {
      const i = riga.get(id) ?? 0; riga.set(id, i + 1)
      const cc = ss.get(`${id}|${i}`); if (cc) tr.querySelector('.ehb-gr-c--designazione')?.insertAdjacentHTML('afterbegin', segnoHtml(id, cc, true))
      return
    }
    // con le misure chiuse il segno delle righe sta sulla voce
    const aperta = tr.classList.contains('is-foglio')
    const cc = [...new Set([...(ss.get(id) ?? []), ...(aperta ? [] : (r.voci.find((v) => v.id === id)?.misure ?? []).flatMap((_, i) => ss.get(`${id}|${i}`) ?? []))])]
    if (!cc.length) return
    const cella = tr.querySelector('.ehb-gr-c--designazione'), meta = cella?.querySelector('.ehb-gr-meta')
    if (meta) meta.insertAdjacentHTML('afterbegin', segnoHtml(id, cc)); else cella?.insertAdjacentHTML('beforeend', segnoHtml(id, cc))
  })
}
/** I segni sulle righe comparse scorrendo (griglia/a-blocchi.ts). */
export const segnaRighe = (): void => indicatoreESegni()
/** Aggiorna quello che dipende dall'esame, sul posto: la griglia e il campo che si scrive restano quelli. */
function aggiornaRevisore(): void {
  indicatoreESegni()
  const p = $('lv-revisore'); if (!p || !rv.aperto) return
  const alto = $('lv-rv-body')?.scrollTop ?? 0, attivo = document.activeElement, f = attivo && p.contains(attivo) ? attivo.getAttribute('data-rv-f') : null
  p.outerHTML = pannelloRevisoreHtml(L, esame, rv)
  const b = $('lv-rv-body'); if (b) b.scrollTop = alto
  if (f) [...document.querySelectorAll<HTMLElement>('#lv-revisore [data-rv-f]')].find((x) => x.getAttribute('data-rv-f') === f)?.focus()
}

/* ── Il pannello ──────────────────────────────────────────────────────── */

function apriPannello(): void {
  if (!rv.aperto) { pzPrima = pz.aperto; rv.aperto = true; pz.aperto = false }
  colPrezzario = true
  if (!fresco()) esamina()
  render()
}
export function lvRvAlterna(): void {
  if (!rv.aperto) { rv.voce = null; apriPannello(); return }
  rv.aperto = false; rv.voce = null; pz.aperto = pzPrima; render()
}
export function lvRvLivello(x: typeof rv.livello): void { rv.livello = x; aggiornaRevisore() }
export function lvRvArea(x: string): void { rv.area = x; aggiornaRevisore() }
export function lvRvSpiega(k: string): void { if (!rv.spiega.delete(k)) rv.spiega.add(k); aggiornaRevisore() }
/** Il segno accanto a una voce: il pannello coi suoi controlli. Vuoto: di nuovo tutti. */
export function lvRvVoce(id: string): void {
  if (!id) { rv.voce = null; aggiornaRevisore(); return }
  const a = av(), r = a ? revDiAv(a) : rev(), i = r?.voci.findIndex((v) => v.id === id) ?? -1; if (!r || i < 0) return
  rv.voce = { id, nome: r.articoli.find((a) => a.id === r.voci[i]!.articolo)?.codice || 'la voce senza codice' }
  rv.livello = 'tutti'; rv.area = ''
  apriPannello()
}

/** Il controllo com'è adesso: se nel frattempo i dati sono cambiati può non esserci più. */
function trova(k: string): Controllo | null {
  if (!fresco()) { esamina(); aggiornaRevisore() }
  const c = esame!.aperti.find((x) => x.chiave === k)
  if (!c) toast('Questo avviso non c\'è più: i dati sono cambiati')
  return c ?? null
}

/** Porta alla cella: apre la tappa, le misure e i rami chiusi, e mette il cursore dove si corregge. */
export function lvRvVai(k: string, i = 0): void {
  const c = trova(k); if (!c) return
  if (c.campo) {
    apri(c.campo.startsWith('dati.') ? 'dati' : 'contabilita')
    const x = CSS.escape(c.campo.split('.').at(-1)!)
    const el = document.querySelector<HTMLElement>(`#lv-app [data-k="${x}"], #lv-app [onchange*="'${x}'"]`)
    el?.scrollIntoView({ block: 'center' }); el?.focus()
    return
  }
  if (!c.dove) return
  if (c.area === 'quadro economico') { apri(`pagina:qe:${c.dove}`); return }
  if (c.area === 'cronoprogramma') { apri('pagina:cronoprogramma'); return }
  const r = revisioneDi(L, c)
  if (!r) { apri(c.area === 'analisi' ? `pagina:analisi:${c.dove}` : c.dove); return }
  const p = vociDi(r, c)[i]
  if (!p && (c.articolo || c.posti?.some((x) => x.articolo))) { apri(`pagina:elenco:${r.id}`); return }
  if (corrente !== c.dove) apri(c.dove)
  if (p) vaiAllaVoce(p, r.id, c.correzione?.campo === 'prezzo' || c.regola === 'computo.articolo-senza-prezzo')
}
function vaiAllaVoce(p: Posto, revId: string, prezzo: boolean): void {
  const r = L.revisioni.find((x) => x.id === revId), v = r?.voci.find((x) => x.id === p.voce); if (!r || !v) return
  vista.q = ''
  if (vista.mostra === 'variate') vista.mostra = 'tutte'
  if (vista.ordine !== 'manuale') for (const g of percorsoGruppo(r, v, vista.ordine)) vista.gruppiChiusi?.delete(g.chiave)
  if (p.riga != null) { apriMisure(v.id); impostaFuocoDopo(`mis|${v.id}|${p.riga}:${p.cella ?? 'l1'}`) } else impostaFuocoDopo(`td|lv-${prezzo ? 'p' : 'q'}-${v.id}`)
  render()
  vaiAllaRiga(v.id)
  const righe = [...document.querySelectorAll<HTMLElement>(`#lv-corpo tr[data-voce="${CSS.escape(v.id)}"]`)]
  const tr = p.riga != null ? righe.filter((x) => x.classList.contains('ehb-gr-mis'))[p.riga] : righe[0]
  if (!tr) { toast('Questa voce non si vede nel computo: il suo articolo non è più nell\'elenco prezzi', 5000); return }
  tr.scrollIntoView({ block: 'center' }); tr.classList.add('is-qui'); setTimeout(() => tr.classList.remove('is-qui'), 1800)
}

/** «Va bene così…»: la nota chiude l'avviso finché i dati restano questi. */
export async function lvRvChiudiCon(k: string): Promise<void> {
  const c = trova(k); if (!c) return
  const v = await finestra('Va bene così', `<p>${esc(c.testo)}</p>
    <p class="lv-nota">Scrivi perché: la nota resta nel lavoro. Se i dati di questo avviso cambiano, l'avviso torna.</p>
    ${campo('nota', 'Nota', '', 'placeholder="es. altezza già compresa nella superficie"')}`, 'Chiudi l\'avviso')
  if (!v) return
  aggiorna((l) => chiudiControllo(l, c, v.nota ?? '', oggi()), 'Avviso chiuso con la tua nota')
}
export function lvRvRiapri(k: string): void { aggiorna((l) => riapriControllo(l, k), 'Avviso riaperto') }

/** Quanto cambia il totale della revisione, detto prima di confermare. */
function effetto(dopo: Lavoro, revId: string): string {
  const t = (l: Lavoro): number => importiRevisione(l.revisioni.find((r) => r.id === revId)!).totale, a = t(L), b = t(dopo)
  return Math.abs(a - b) < 0.005 ? '<p class="lv-nota">Il totale non cambia.</p>' : `<p class="lv-nota">Il totale passa da ${eur(a)} a <b>${eur(b)}</b>.</p>`
}
/** Prova la modifica e ne mostra l'effetto; si applica solo con la conferma. */
async function proponi(titolo: string, corpo: string, revId: string, f: (l: Lavoro) => Lavoro, fatto: string): Promise<void> {
  let dopo: Lavoro
  try { dopo = f(L) } catch (e) { toast((e as Error).message); return }
  if (await finestra(titolo, corpo + effetto(dopo, revId), 'Correggi')) aggiorna(f, fatto)
}
export async function lvRvCorreggi(k: string): Promise<void> {
  const c = trova(k); if (!c?.dove) return
  if (c.richiamo) { lvScrittaInRichiamo(c.dove, c.richiamo.voce, c.richiamo.riga); return }
  const x = c.correzione, a = L.revisioni.find((r) => r.id === c.dove)?.articoli.find((y) => y.id === c.articolo); if (!x || !a) return
  const val = (y: string | number | null): string => (typeof y === 'number' ? eur(y) : esc(y ?? 'vuoto')), dove = c.dove
  await proponi(`${a.codice}: ${x.campo === 'prezzo' ? 'il prezzo' : 'la descrizione'}`, `<p>Adesso: ${val(x.adesso)}</p><p>Nel prezzario: <b>${val(x.nuovo)}</b></p>`, dove,
    (l) => modificaArticolo(l, dove, a.id, { [x.campo]: x.nuovo }, 'dal prezzario, coi controlli'), `${a.codice}: ${x.campo} del prezzario`)
}
/** Una voce di prezzario al posto del nuovo prezzo: le voci passano a quell'articolo, le misure restano. */
export async function lvRvUsa(k: string, i: number): Promise<void> {
  const c = trova(k), x = c?.candidate?.[i], r = L.revisioni.find((y) => y.id === c?.dove), a = r?.articoli.find((y) => y.id === c?.articolo); if (!x || !r || !a) return
  const s = scaffaleControlli(), p = s === 'carica' ? undefined : s.disponibili.find((y) => y.nome === x.prezzario && s.righe(y.id)?.some((z) => z.codice === x.codice))
  const riga = p && s !== 'carica' ? s.righe(p.id)!.find((z) => z.codice === x.codice) : undefined
  if (!p || !riga) { toast('Il prezzario non è ancora letto: riprova fra un momento'); return }
  const ids = r.voci.filter((v) => v.articolo === a.id).map((v) => v.id), prezzo = (y: number | null): string => (y == null ? 'prezzo non pubblicato' : eur(y))
  await proponi(`${x.codice} al posto di ${a.codice}`, `<p>Adesso: ${esc(a.codice)} «${esc(a.descrizione)}», ${esc(a.um)}, ${prezzo(a.prezzo)}</p><p>Nel prezzario: <b>${esc(x.codice)}</b> «${esc(x.descrizione)}», ${esc(x.um)}, <b>${prezzo(x.prezzo)}</b></p>
    <p class="lv-nota">${ids.length === 1 ? 'Cambia una voce' : `Cambiano ${ids.length} voci`}; le misure restano. ${esc(a.codice)} resta nell'elenco prezzi, senza voci.</p>`, r.id,
    (l) => cambiaArticoloVoci(registraPrezzario(l, p), r.id, ids, articoloDaRiga(riga as PriceRow, p.id)).lavoro, `${x.codice} del prezzario al posto di ${a.codice}`)
}

/* ── Prima di chiudere o di emettere ──────────────────────────────────── */

/** Il riepilogo per la finestra di una tappa, e che cosa fa «Guarda i controlli». */
export function riepilogoPrima(id: string, azione: string): { html: string; guarda?: () => void } {
  colPrezzario = true
  const e = esamina(), cc = controlliPer(L, id, e.aperti)
  return { html: riepilogoHtml(cc, azione, !e.conPrezzario), ...(cc.some((c) => c.livello !== 'nota') ? { guarda: () => { rv.voce = null; rv.livello = 'tutti'; rv.area = ''; apriPannello() } } : {}) }
}

/** Per i test e la console: l'ultimo esame. */
export const statoRevisore = (): { esame: Esame | null; aperto: boolean } => ({ esame, aperto: rv.aperto })
