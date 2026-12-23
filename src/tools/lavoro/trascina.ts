/**
 * TRASCINARE le voci, come in PriMus con due finestre affiancate:
 *  - dentro il computo, nell'ordine manuale: la voce (o le voci selezionate) cambia posto;
 *  - da una finestra di Quadra all'altra (File → Nuova finestra): le voci arrivano
 *    intere, con articolo e misure, dove si lasciano;
 *  - dal pannello prezzi (elenco del progetto, prezzario, altro progetto) nel computo:
 *    la voce nasce dove si lascia, come con «＋», con una riga di misura aperta.
 * Fra due finestre passa un AppuntiVoci in un tipo proprio del trascinamento: lo
 * stesso formato del copia e incolla, quindi le stesse regole (un articolo già in
 * elenco vale col suo prezzo; in perizia un articolo nuovo è un NP).
 * Gli eventi si ascoltano sul documento: le righe portano solo draggable e i dati.
 */
import { nomeConSigla, type AppuntiVoci, type Revisione, type RigaDiArrivo, type VociTrascinate, appuntiDaArticolo, copiaVoci, posizioneDiArrivo, sigla, sonoAppuntiVoci, spostaVoci } from '../../shared/lavoro'
import { appuntiDaAltro, articoloDaAltro, articoloPrezzario, lvPzDaAltro, lvPzDaPrezzario, lvPzVoceDaAltro, lvPzVoceDaArticolo } from './comandi-pannello'
import { incollaAppunti, selezionate } from './comandi-selezione'
import { L, aggiorna, apriMisure, impostaFuocoDopo, render, rev, toast, vista } from './stato'

/** Il tipo del trascinamento fra finestre di Quadra (minuscolo: Chromium li abbassa). */
export const TIPO_VOCI = 'application/x-quadra-voci'

/** Che cosa si trascina da QUESTA finestra (in un'altra resta null: lì parla il DataTransfer). */
let daQui: { tipo: 'voci'; ids: string[] } | { tipo: 'pannello'; chiave: string } | null = null

/* ── Il DOM ──────────────────────────────────────────────────────────── */

/** La revisione che riceve: un computo in lavorazione o una perizia in bozza, a schermo. */
function destinazione(): Revisione | null {
  const r = rev()
  return r && r.stato === 'aperta' && r.tipo !== 'contratto' ? r : null
}
const griglia = (t: EventTarget | null): HTMLElement | null => (t instanceof Element ? t.closest<HTMLElement>('#lv-body.lv-body--griglia') : null)

function rigaSotto(ev: DragEvent): { el: HTMLElement | null; dati: RigaDiArrivo | null } {
  const t = ev.target instanceof Element ? ev.target : null
  const tr = t?.closest<HTMLElement>('tr[data-voce], tr[data-gruppo]') ?? null
  if (!tr) return { el: null, dati: null }
  if (tr.dataset.gruppo != null) {
    // la testata di un ramo: prima della sua prima voce
    let x = tr.nextElementSibling
    while (x && !(x instanceof HTMLElement && x.classList.contains('lv-voce'))) x = x.nextElementSibling
    return { el: tr, dati: { testa: true, metaAlta: true, primaDelRamo: (x as HTMLElement | null)?.dataset.voce } }
  }
  const box = tr.getBoundingClientRect()
  return { el: tr, dati: { voce: tr.dataset.voce, testa: tr.classList.contains('lv-voce'), metaAlta: ev.clientY < box.top + box.height / 2 } }
}

function pulisci(): void {
  document.querySelectorAll('.lv-cade-prima, .lv-cade-dopo, .lv-cade-fondo, .is-trascinata').forEach((e) => e.classList.remove('lv-cade-prima', 'lv-cade-dopo', 'lv-cade-fondo', 'is-trascinata'))
}

/** Le voci trascinate di una riga del pannello, per chiave («prog:id», «pzr:i», «alta:id», «altv:id»). */
function dalPannello(chiave: string): VociTrascinate | null {
  const [k, id] = [chiave.slice(0, chiave.indexOf(':')), chiave.slice(chiave.indexOf(':') + 1)]
  const nome = L.dati?.oggetto || 'Elenco prezzi'
  if (k === 'prog') {
    const r = rev(); const a = r?.articoli.find((x) => x.id === id); if (!r || !a) return null
    const { id: _i, ...art } = a
    void _i
    return appuntiDaArticolo(art, `${nome} · ${sigla(r.numero)}`, L.prezzari.find((p) => p.id === a.prezzario))
  }
  if (k === 'pzr') { const x = articoloPrezzario(Number(id)); return x ? appuntiDaArticolo(x.articolo, x.prezzario?.nome || 'prezzario', x.prezzario) : null }
  if (k === 'alta') { const a = articoloDaAltro(id); return a ? appuntiDaArticolo(a, 'altro progetto') : null }
  if (k === 'altv') return appuntiDaAltro([id])
  return null
}
function prendiDalPannello(chiave: string, primaDi: string | null): void {
  const [k, id] = [chiave.slice(0, chiave.indexOf(':')), chiave.slice(chiave.indexOf(':') + 1)]
  if (k === 'prog') lvPzVoceDaArticolo(id, primaDi)
  else if (k === 'pzr') lvPzDaPrezzario(Number(id), primaDi)
  else if (k === 'alta') lvPzDaAltro(id, primaDi)
  else if (k === 'altv') lvPzVoceDaAltro(id, primaDi)
}

/** Il testo che si porta fuori da Quadra (un foglio, una mail): codice, descrizione, unità. */
const testoDi = (a: AppuntiVoci): string => a.voci.map((x) => [x.articolo.codice, x.articolo.descrizione, x.articolo.um].join('\t')).join('\n')

function inizia(ev: DragEvent): void {
  const t = ev.target instanceof Element ? ev.target : null
  const dt = ev.dataTransfer; if (!t || !dt) return
  const pzRiga = t.closest<HTMLElement>('[data-pz-trascina]')
  if (pzRiga) {
    const a = dalPannello(pzRiga.dataset.pzTrascina!); if (!a) return
    dt.setData(TIPO_VOCI, JSON.stringify(a)); dt.setData('text/plain', testoDi(a)); dt.effectAllowed = 'copy'
    daQui = { tipo: 'pannello', chiave: pzRiga.dataset.pzTrascina! }
    return
  }
  const tr = t.closest<HTMLElement>('tr.lv-voce[data-voce]')
  const r = rev()
  if (!tr || !r || !griglia(tr)) return
  const id = tr.dataset.voce!
  const ids = vista.sel?.has(id) ? selezionate(r) : [id]
  const a = copiaVoci(L, r.id, ids, `${L.dati?.oggetto ? L.dati.oggetto + ' · ' : ''}${nomeConSigla(r, { prima: true, ripiego: '' })}`)
  dt.setData(TIPO_VOCI, JSON.stringify(a)); dt.setData('text/plain', testoDi(a)); dt.effectAllowed = 'copyMove'
  daQui = { tipo: 'voci', ids }
  for (const k of ids) document.querySelector(`tr.lv-voce[data-voce="${CSS.escape(k)}"]`)?.classList.add('is-trascinata')
}

/** Si può lasciare qui? Le voci di questa finestra solo per cambiare ordine (ordine manuale). */
function accetta(ev: DragEvent): Revisione | null {
  if (!griglia(ev.target) || !ev.dataTransfer?.types.includes(TIPO_VOCI)) return null
  const r = destinazione(); if (!r) return null
  if (daQui?.tipo === 'voci' && vista.ordine !== 'manuale') return null
  return r
}

function sopra(ev: DragEvent): void {
  const r = accetta(ev)
  if (!r) return
  ev.preventDefault()
  ev.dataTransfer!.dropEffect = daQui?.tipo === 'voci' ? 'move' : 'copy'
  pulisci()
  if (daQui?.tipo === 'voci') for (const k of daQui.ids) document.querySelector(`tr.lv-voce[data-voce="${CSS.escape(k)}"]`)?.classList.add('is-trascinata')
  const { el, dati } = rigaSotto(ev)
  if (!el || !dati) griglia(ev.target)?.classList.add('lv-cade-fondo')
  else el.classList.add(dati.testa && dati.metaAlta ? 'lv-cade-prima' : 'lv-cade-dopo')
}

function lascia(ev: DragEvent): void {
  const r = accetta(ev)
  if (!r) return
  ev.preventDefault()
  pulisci()
  const qui = daQui; daQui = null
  const { dati } = rigaSotto(ev)
  if (qui?.tipo === 'voci') {
    const primaDi = posizioneDiArrivo(r, dati)
    aggiorna((l) => spostaVoci(l, r.id, qui.ids, primaDi))
    return
  }
  const primaDi = posizioneDiArrivo(r, dati)
  if (qui?.tipo === 'pannello') { prendiDalPannello(qui.chiave, primaDi); return }
  // da un'altra finestra
  let a: unknown = null
  try { a = JSON.parse(ev.dataTransfer!.getData(TIPO_VOCI) || 'null') } catch { a = null }
  if (!sonoAppuntiVoci(a) || !a.voci.length) { toast('Non riesco a leggere le voci trascinate'); return }
  const ids = incollaAppunti(r, a, null, primaDi)
  if ((a as VociTrascinate).nuova && ids[0]) { apriMisure(ids[0]); impostaFuocoDopo(`mis|${ids[0]}|0:descrizione`); render() }
}

function fine(): void { daQui = null; pulisci() }

/** Una volta, all'avvio. */
export function attivaTrascinamento(): void {
  document.addEventListener('dragstart', inizia)
  document.addEventListener('dragover', sopra)
  document.addEventListener('drop', lascia)
  document.addEventListener('dragend', fine)
  // uscendo dalla griglia, il segno di dove cadrebbe si toglie
  document.addEventListener('dragleave', (ev) => { if (!griglia(ev.relatedTarget)) pulisci() })
}
