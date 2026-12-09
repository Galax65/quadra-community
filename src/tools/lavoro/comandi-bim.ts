/**
 * COMANDI — il MODELLO BIM: lettura (file IFC, Archicad aperto), scelta di
 * elementi e strati, assegnazione delle voci di elenco prezzi, aggiornamento
 * delle misure. La pagina è bim-pagina.ts; il modello e le regole sono in
 * shared/bim (uguali per le due fonti).
 */
import { leggiIfc, scriviAssegnazioniIfc, type DatiIfcElemento } from '../../shared/bim/ifc'
import { leggiArchicad, scriviArchicad } from '../../shared/bim/archicad'
import {
  aggiornaDaModello, assegnazioniDaComputo, correttivoRiga, daRiprendere, dimensioneUm, metodiFattore, metodiPer, metodo, misuratoDa, propagaAiSimili, righeDaModello, statoElemento,
  type DaRiprendere, type MetodoMisura, type ModelloBim, type OpzioniSimili, type RifBim,
} from '../../shared/bim/modello'
import {
  type Articolo, type Lavoro, type Revisione, aggiungiArticolo, aggiungiVoce, eliminaVoce, revisione, conRevisioneAperta, modificaVoce, registraPrezzario, risolviRichiami, sigla, voceDaArticolo,
} from '../../shared/lavoro'
import { POSTI_VISTA3D, RIQUADRO_INIZIALE, corpoModello, filtriAttivi, filtroVista, nuovaVistaBim, paginaModello, riquadroDentro, type DatiPaginaBim, type PostoVista3d, type VistaBim } from './bim-pagina'
import * as visore from './visore-bim'
import { salvaFile } from '../../shared/ui/scarica'
import { caricaPrezzario, prezzariDisponibili } from '../../shared/prezzari/carica'
import { articoloDaRiga, cercaCodici, ordinePrezzari, type CodiceTrovato } from '../../shared/prezzari/cerca-codici'
import { ultimoPrezzario } from '../../shared/prezzari/archivio'
import type { MisurazioneRiga } from '../../shared/compositore/misurazioni'
import { openModal } from '../../shared/ui/components/modal'
import { campo, finestra, scelta as sceltaHtml } from './finestre'
import { apri, revAperta } from './main'
import { L, aggiorna, corrente, esc, pz, render, toast } from './stato'

export const vistaBim = nuovaVistaBim()

/* Dove sta la vista 3D si ricorda su questo computer (non nel lavoro): è un'abitudine di chi usa il programma. */
const CHIAVE_POSTO3D = 'quadra.lavoro.bim3d'
try {
  const x = JSON.parse(localStorage.getItem(CHIAVE_POSTO3D) || 'null') as Partial<VistaBim['d3']> | null
  if (x && POSTI_VISTA3D.some(([k]) => k === x.posto)) vistaBim.d3.posto = x.posto!
  if (x && typeof x.larghezza === 'number') vistaBim.d3.larghezza = x.larghezza
  if (x?.riquadro && [x.riquadro.x, x.riquadro.y, x.riquadro.w, x.riquadro.h].every(Number.isFinite)) vistaBim.d3.riquadro = x.riquadro
} catch { /* niente: si parte dalla pagina */ }
function ricordaPosto3d(): void {
  const { posto, larghezza, riquadro } = vistaBim.d3
  try { localStorage.setItem(CHIAVE_POSTO3D, JSON.stringify({ posto, larghezza, riquadro })) } catch { /* resta per questa sessione */ }
}

/* ── Il ponte con Archicad (app desktop) ─────────────────────────────── */

type Ponte = (comando: string, parametri?: unknown) => Promise<{ result?: unknown; error?: string }>
function ponteArchicad(): Ponte | null {
  const w = window as unknown as { ehubNative?: { archicad?: Ponte }; top?: { ehubNative?: { archicad?: Ponte } } | null }
  try { return w.ehubNative?.archicad ?? w.top?.ehubNative?.archicad ?? null } catch { return w.ehubNative?.archicad ?? null }
}
async function chiama(comando: string, parametri?: unknown): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const p = ponteArchicad(); if (!p) throw new Error('Il collegamento con Archicad c\'è nell\'app desktop')
  const r = await p(comando, parametri)
  if (r.error) throw new Error(r.error)
  return r.result
}

/* ── La pagina ────────────────────────────────────────────────────────── */

/** La revisione che si guarda per «computato / non computato»: quella aperta, o l'ultima. */
function revisioneDiRiferimento(): Revisione | null {
  return revAperta() ?? [...L.revisioni].sort((a, b) => a.ordine - b.ordine).pop() ?? null
}
function misurati(): Map<string, Set<string>> {
  const r = revisioneDiRiferimento()
  if (!r) return new Map()
  const cod = new Map(r.articoli.map((a) => [a.id, a.codice || a.descrizione.slice(0, 24)]))
  return misuratoDa(r.voci, (id) => cod.get(id) ?? '?')
}

function datiBim(): DatiPaginaBim {
  const mis = misurati()
  return {
    vista: vistaBim, mis, destinazione: revAperta(), archicad: !!ponteArchicad(), inAssegnazione: inAssegnazioneBim() ? vistaBim.sel.size : 0,
    daRiprendere: L.bim ? daRiprendere(L.bim, mis) : [],
    visore: { pronto: visore.caricamento.pezzi > 0 && !visore.caricamento.inCorso, ...visore.caricamento },
  }
}
export function paginaBim(): string { return paginaModello(L, datiBim()) }

export function lvBimModo(m: 'materiali' | 'elementi'): void { vistaBim.modo = m; render() }
export function lvBimPiano(p: string): void { vistaBim.piano = p; render() }
export function lvBimCategoria(c: string): void { vistaBim.categoria = c as VistaBim['categoria']; render() }
export function lvBimStato(x: string): void { vistaBim.stato = x; render() }
export function lvBimNome(x: string): void { vistaBim.nome = x; render() }
export function lvBimMateriale(x: string): void { vistaBim.materiale = x; render() }
export function lvBimMemoria(): void { vistaBim.memoria = !vistaBim.memoria; render() }
export function lvBimFiltriVia(): void { Object.assign(vistaBim, { piano: '', categoria: '', stato: '', nome: '', materiale: '' }); render() }
export function lvBimSoloNon(on: boolean): void { vistaBim.soloNonComputati = on; render() }
let _cercaT: number | undefined
/** Si scrive senza ridisegnare: quando ci si ferma, si rifà solo la tabella (la pagina intera, con un modello grande, rallenta ogni tasto). */
export function lvBimCerca(q: string): void {
  vistaBim.q = q
  clearTimeout(_cercaT)
  _cercaT = window.setTimeout(() => {
    const c = document.getElementById('lv-bim-corpo')
    if (c && L.bim) c.innerHTML = corpoModello(L, datiBim()); else render()
  }, 220)
}
export function lvBimApri(k: string): void { if (vistaBim.aperti.has(k)) vistaBim.aperti.delete(k); else vistaBim.aperti.add(k); render() }
/** Spunta o toglie una o più chiavi («guid|strato», separate da a capo). */
export function lvBimSpunta(chiavi: string, on: boolean): void {
  for (const k of chiavi.split('\n')) { if (on) vistaBim.sel.add(k); else vistaBim.sel.delete(k) }
  if (!vistaBim.sel.size) pz.assegnaBim = undefined
  render()
}
export function lvBimTogliDopo(on: boolean): void { vistaBim.togliDopo = on; render() }
export function lvBimNessuno(): void { vistaBim.sel.clear(); pz.assegnaBim = undefined; render() }

/* ── La vista 3D ──────────────────────────────────────────────────────── */

function datiVisore(): visore.DatiVisore | null {
  if (!L.bim) return null
  const v = vistaBim
  return {
    modello: L.bim, mis: misurati(), sel: v.sel, modo: v.modo, colori: v.d3.colori, taglio: v.d3.taglio,
    filtri: { ...filtroVista(v), piano: v.piano, categoria: v.categoria, soloNonComputati: v.soloNonComputati, isola: v.d3.isola && v.sel.size > 0 },
  }
}
/** Dopo ogni ridisegno della pagina del modello (main.ts): la tela torna al suo posto, con i colori di adesso. */
export function dopoDisegnoBim(): void {
  seguiInAssegnazione()
  aggiornaVista3d()
  const k = daMostrare; daMostrare = null
  // main.ts rimette la posizione di lettura dopo questo aggancio: lo scorrimento alla riga va al fotogramma dopo
  if (k) requestAnimationFrame(() => mostraRiga(k))
}

/** La riga cliccata nel 3D: si porta al centro della parte di tabella visibile (sotto la vista fissata) e lampeggia. */
let daMostrare: string | null = null
function mostraRiga(k: string): void {
  const riga = document.querySelector<HTMLElement>(`#lv-bim-corpo tr[data-chiave="${CSS.escape(k)}"]`)
  if (!riga) {
    if (vistaBim.modo === 'materiali' && k.endsWith('|')) toast('Questo elemento non ha strati: nella tabella lo trovi in «Elementi»')
    return
  }
  const corpo = riga.closest<HTMLElement>('.lv-body'); if (!corpo) return
  const fisso = document.querySelector<HTMLElement>('.lv-bim-fisso')
  const b = corpo.getBoundingClientRect()
  const sopra = b.top + (fisso?.offsetHeight ?? 0) // quando la vista è fissata, copre la parte alta
  const r = riga.getBoundingClientRect()
  corpo.scrollTop += r.top - sopra - Math.max(0, (b.bottom - sopra - r.height) / 2)
  riga.classList.remove('is-lampo'); void riga.offsetWidth; riga.classList.add('is-lampo')
}

// il clic su un elemento nel 3D: si spunta (o si toglie) come nella tabella, e il suo gruppo si apre
visore.impostaClic((k) => {
  const on = !vistaBim.sel.has(k)
  if (on) vistaBim.sel.add(k); else vistaBim.sel.delete(k)
  const e = L.bim?.elementi.find((x) => `${x.guid}|` === k || k.startsWith(`${x.guid}|`))
  if (e && on) {
    if (vistaBim.modo === 'elementi') vistaBim.aperti.add(`el|${e.categoria}|${e.nome}`)
    else { const s = e.strati.find((x) => k === `${e.guid}|${x.chiave}`); if (s) vistaBim.aperti.add(`mat|${s.materiale}`) }
  }
  if (!vistaBim.sel.size) { pz.assegnaBim = undefined; vistaBim.d3.isola = false }
  if (on) daMostrare = k
  render()
})

async function apriGeometria(caricare?: () => Promise<unknown>): Promise<void> {
  const t = performance.now()
  const lavoro = caricare ?? (() => visore.caricaInAttesa(L.bim ?? null))
  render() // «Lettura della geometria…»
  try {
    await lavoro()
    const c = visore.caricamento
    toast(`Vista 3D: ${c.pezzi} pezzi in ${((performance.now() - t) / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} s${c.collegati < c.pezzi ? ` · ${c.pezzi - c.collegati} non sono elementi del modello letto (in grigio chiaro)` : ''}`)
  } catch (e) { toast(`Vista 3D: ${(e as Error).message || String(e)}`, 8000) }
  render()
}

/** La tela 3D al suo posto, con i colori di adesso. */
function aggiornaVista3d(): void {
  const d = vistaBim.d3.aperta ? datiVisore() : null
  if (!d) return
  visore.dopoDisegno(d)
  if (vistaBim.d3.posto === 'riquadro') osservaRiquadro()
}

/* ── Il posto della vista 3D ──────────────────────────────────────────── */

/** Cambia il posto della vista 3D (la tendina «Posto» della sua barra). */
export function lvBim3dPosto(p: string): void {
  const nuovo = (POSTI_VISTA3D.find(([k]) => k === p)?.[0] ?? 'pagina') as PostoVista3d
  vistaBim.d3.posto = nuovo
  vistaBim.d3.ridotto = false
  ricordaPosto3d()
  render()
}

/** A destra: si trascina il divisore fra tabella e vista. */
export function lvBim3dDivisore(ev: PointerEvent): void {
  const div = ev.currentTarget as HTMLElement
  const box = div.parentElement; if (!box) return
  ev.preventDefault()
  div.setPointerCapture(ev.pointerId)
  const muovi = (e: PointerEvent): void => {
    const r = box.getBoundingClientRect()
    const per = Math.max(25, Math.min(75, ((r.right - e.clientX) / r.width) * 100))
    vistaBim.d3.larghezza = Math.round(per * 10) / 10
    box.style.setProperty('--lv-bim-dx', `${vistaBim.d3.larghezza}%`)
  }
  const fine = (): void => { div.removeEventListener('pointermove', muovi); ricordaPosto3d(); visore.adatta() }
  div.addEventListener('pointermove', muovi)
  div.addEventListener('pointerup', fine, { once: true })
  div.addEventListener('pointercancel', fine, { once: true })
}

/** Il riquadro mobile: si sposta trascinando la maniglia ⠿ della sua barra. */
export function lvBim3dSposta(ev: PointerEvent): void {
  const q = document.getElementById('lv-bim-riquadro'); if (!q) return
  const man = ev.currentTarget as HTMLElement
  ev.preventDefault()
  man.setPointerCapture(ev.pointerId)
  const r0 = q.getBoundingClientRect(), dx = ev.clientX - r0.left, dy = ev.clientY - r0.top
  const muovi = (e: PointerEvent): void => {
    const r = riquadroDentro({ x: e.clientX - dx, y: e.clientY - dy, w: r0.width, h: r0.height }, window.innerWidth, window.innerHeight)
    q.style.left = `${r.x}px`; q.style.top = `${r.y}px`
    vistaBim.d3.riquadro = r
  }
  const fine = (): void => { man.removeEventListener('pointermove', muovi); ricordaPosto3d() }
  man.addEventListener('pointermove', muovi)
  man.addEventListener('pointerup', fine, { once: true })
  man.addEventListener('pointercancel', fine, { once: true })
}
export function lvBim3dRiduci(): void { vistaBim.d3.ridotto = !vistaBim.d3.ridotto; render() }

/** Il riquadro mobile si ridimensiona dall'angolo: la misura si ricorda, la tela si adatta. */
let osservato: HTMLElement | null = null
const osservatore = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
  const q = osservato; if (!q?.isConnected || vistaBim.d3.ridotto) return
  const r = q.getBoundingClientRect()
  if (!r.width || !r.height) return
  vistaBim.d3.riquadro = { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }
  ricordaPosto3d()
})
function osservaRiquadro(): void {
  const q = document.getElementById('lv-bim-riquadro'); if (!q || !osservatore) return
  if (!vistaBim.d3.riquadro) vistaBim.d3.riquadro = RIQUADRO_INIZIALE(window.innerWidth, window.innerHeight)
  const r = riquadroDentro(vistaBim.d3.riquadro, window.innerWidth, window.innerHeight)
  Object.assign(q.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, ...(vistaBim.d3.ridotto ? { height: '' } : { height: `${r.h}px` }) })
  if (osservato !== q) { if (osservato) osservatore.unobserve(osservato); osservato = q; osservatore.observe(q) }
}

/** Dopo ogni ridisegno di Lavoro: sulla pagina del modello la tela torna al suo posto. */
export function dopoRenderBim(): void { if (corrente === '§modello') dopoDisegnoBim() }

/** Apre o chiude la vista 3D; all'apertura, se il file IFC di questa sessione c'è, la geometria si legge subito. */
export function lvBim3d(): void {
  vistaBim.d3.aperta = !vistaBim.d3.aperta
  if (vistaBim.d3.aperta && !visore.caricamento.pezzi && visore.haFileIfc() && !visore.caricamento.inCorso) { void apriGeometria(); return }
  render()
}
/** Un file IFC solo per la geometria (anche per un modello letto da Archicad). */
export function lvBim3dApri(): void {
  const inp = document.createElement('input')
  inp.type = 'file'; inp.accept = '.ifc'
  inp.onchange = async (): Promise<void> => {
    const f = inp.files?.[0]; if (!f) return
    const testo = await f.text()
    if (!/^\s*ISO-10303-21/.test(testo.slice(0, 200))) { toast('Non è un file IFC in formato testo (STEP)', 6000); return }
    vistaBim.d3.aperta = true
    visore.caricamento.nome = f.name
    await apriGeometria(() => visore.caricaFile(f.name, testo, L.bim ?? null))
  }
  inp.click()
}
export function lvBim3dFissa(): void { vistaBim.d3.fissa = !vistaBim.d3.fissa; render() }
export function lvBim3dInquadra(scelti: boolean): void { if (scelti) visore.inquadraScelti(); else visore.inquadra() }
export function lvBim3dVista(dove: 'alto' | 'assonometria'): void { visore.vista(dove) }
export function lvBim3dIsola(on: boolean): void { vistaBim.d3.isola = on; render(); visore.inquadra() }
export function lvBim3dColori(c: string): void { vistaBim.d3.colori = c === 'originali' ? 'originali' : 'stato'; render() }
/** Il taglio si muove col cursore: niente ridisegno della pagina, solo della tela. */
export function lvBim3dTaglio(v: string): void { vistaBim.d3.taglio = Math.max(0, Math.min(100, Number(v) || 0)); dopoDisegnoBim() }
export function lvBim3dImmagine(): void {
  const url = visore.immagine(); if (!url) return
  const bin = Uint8Array.from(atob(url.split(',')[1] ?? ''), (c) => c.charCodeAt(0))
  salvaFile(`${(L.bim?.nome ?? 'modello').replace(/\.ifc$/i, '')} - vista 3D.png`, bin, 'image/png')
}

/* ── Lettura ──────────────────────────────────────────────────────────── */

/** Il modello nuovo entra nel lavoro; le scelte che non esistono più si tolgono. */
function impostaModello(m: ModelloBim, durata: number): void {
  const chiavi = new Set(m.elementi.flatMap((e) => [`${e.guid}|`, ...e.strati.map((s) => `${e.guid}|${s.chiave}`)]))
  for (const k of [...vistaBim.sel]) if (!chiavi.has(k)) vistaBim.sel.delete(k)
  // i filtri che non trovano più niente nel modello nuovo si tolgono
  if (vistaBim.piano && !m.elementi.some((e) => (e.piano || '(senza piano)') === vistaBim.piano)) vistaBim.piano = ''
  if (vistaBim.stato && !m.elementi.some((e) => (e.stato || '(non indicato)') === vistaBim.stato)) vistaBim.stato = ''
  if (vistaBim.nome && !m.elementi.some((e) => (e.nome || '(senza nome)') === vistaBim.nome)) vistaBim.nome = ''
  if (vistaBim.materiale && !m.elementi.some((e) => e.strati.some((s) => s.materiale === vistaBim.materiale))) vistaBim.materiale = ''
  const r = revAperta()
  const prova = r && L.bim ? aggiornaDaModello(r.voci, m) : null
  const diverse = prova && (prova.cambiate || prova.mancanti)
    ? ` · ${prova.cambiate + prova.mancanti} righe del computo da aggiornare: «⟳ Aggiorna il computo dal modello»` : ''
  aggiorna((l): Lavoro => ({ ...l, bim: m }), `${m.elementi.length} elementi letti in ${(durata / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} s${diverse}`)
}

export function lvBimIfc(): void {
  const inp = document.createElement('input')
  inp.type = 'file'; inp.accept = '.ifc'
  inp.onchange = async (): Promise<void> => {
    const f = inp.files?.[0]; if (!f) return
    toast(`Lettura di ${f.name}…`, 60_000)
    try {
      const t = performance.now()
      const testo = await f.text()
      if (!/^\s*ISO-10303-21/.test(testo.slice(0, 200))) throw new Error('Non è un file IFC in formato testo (STEP)')
      const m = leggiIfc(testo, f.name)
      if (!m.elementi.length) throw new Error('Nel file non ci sono elementi costruttivi')
      visore.ricordaFileIfc(f.name, testo) // la vista 3D si apre senza sceglierlo di nuovo
      impostaModello(m, performance.now() - t)
      if (vistaBim.d3.aperta) void apriGeometria()
    } catch (e) { toast((e as Error).message || String(e), 6000) }
  }
  inp.click()
}

export async function lvBimArchicad(): Promise<void> {
  toast('Lettura da Archicad…', 120_000)
  try {
    const t = performance.now()
    const info = await chiama('API.GetProductInfo').catch(() => null) as { version?: number } | null
    const m = await leggiArchicad(chiama, `Archicad${info?.version ? ' ' + info.version : ''}`)
    if (!m.elementi.length) throw new Error('Nel progetto aperto non ci sono elementi da computo')
    impostaModello(m, performance.now() - t)
  } catch (e) { toast((e as Error).message || String(e), 6000) }
}

/** Spunta gli elementi selezionati adesso in Archicad (e mostra la vista per elementi). */
export async function lvBimSelezioneArchicad(): Promise<void> {
  const m = L.bim; if (!m) return
  try {
    // Archicad 29 risponde { elements: [...] } (la documentazione dice selectedElements: si accettano tutte e due)
    const r = await chiama('API.GetSelectedElements') as { elements?: { elementId: { guid: string } }[]; selectedElements?: { elementId: { guid: string } }[] }
    const guid = new Set((r?.elements ?? r?.selectedElements ?? []).map((x) => x.elementId.guid.toUpperCase()))
    const trovati = m.elementi.filter((e) => guid.has(e.guid))
    if (!guid.size) { toast('In Archicad non c\'è niente di selezionato'); return }
    vistaBim.sel.clear()
    for (const e of trovati) { vistaBim.sel.add(`${e.guid}|`); vistaBim.aperti.add(`el|${e.categoria}|${e.nome}`) }
    vistaBim.modo = 'elementi'
    render()
    toast(`${trovati.length} elementi spuntati${guid.size > trovati.length ? ` · ${guid.size - trovati.length} selezionati non sono nel modello letto (rileggi, o non sono da computo)` : ''}`)
  } catch (e) { toast((e as Error).message || String(e), 6000) }
}

/* ── Assegnazione delle voci ──────────────────────────────────────────── */

const rifsScelti = (): RifBim[] => [...vistaBim.sel].map((k) => { const [guid, strato] = k.split('|'); return strato ? { guid: guid!, strato } : { guid: guid! } })

/** «Assegna una voce»: si apre l'elenco prezzi; ＋ sull'articolo crea la voce con le misure dal modello. */
export function lvBimAssegna(): void {
  if (!revAperta()) { toast('Per assegnare le voci serve un computo in lavorazione (o una perizia in bozza)'); return }
  if (!vistaBim.sel.size) return
  pz.assegnaBim = true; pz.aperto = true
  render()
  if (collegatoArchicad()) void lvBimMostraInArchicad(true) // in Archicad si vede a che cosa si assegna
}
/** «Fine»: le assegnazioni sono finite, l'elenco prezzi si chiude (si riapre con «Assegna una voce…»). */
export function lvBimAssegnaFine(): void {
  pz.assegnaBim = undefined; pz.aperto = false; render()
  if (collegatoArchicad()) void lvBimMostraInArchicad(true, true)
}

/* ── Archicad al passo con Quadra ─────────────────────────────────────── */

/** Il modello viene da Archicad, il collegamento c'è, e le proprietà di Quadra anche. */
function collegatoArchicad(): boolean {
  const m = L.bim
  return !!m && m.fonte === 'archicad' && !!ponteArchicad() && !m.proprietaMancanti?.length
}

/**
 * «IN ASSEGNAZIONE»: «sì» sugli elementi scelti, vuoto sugli altri. Con una
 * sostituzione grafica su «Quadra / In assegnazione» li si vede in Archicad
 * (l'interfaccia di Archicad 29 non sa selezionarli né evidenziarli).
 */
export async function lvBimMostraInArchicad(silenzioso = false, nessuno = false): Promise<void> {
  const m = L.bim; if (!m) return
  const scelti = nessuno ? new Set<string>() : new Set([...vistaBim.sel].map((k) => k.split('|')[0]!))
  clearTimeout(_inAssT); _inAss = firmaScelti(scelti)
  try {
    const es = await scriviArchicad(chiama, m.elementi.map((e) => ({ guid: e.guid, inAssegnazione: scelti.has(e.guid) })))
    if (silenzioso) return
    if (es.senzaInAssegnazione) {
      toast('Per vederli in Archicad serve la proprietà «Quadra / In assegnazione» (Testo, per tutte le classificazioni, in Gestione proprietà), e una sostituzione grafica «In assegnazione è sì»', 9000)
      return
    }
    toast(`In Archicad: ${scelti.size} ${scelti.size === 1 ? 'elemento' : 'elementi'} «In assegnazione»${es.falliti.length ? ` · ${es.falliti.length} non scrivibili (layer bloccato, modulo collegato o Teamwork)` : ''}. Con la sostituzione grafica si vedono subito.`, 6000)
  } catch (e) { if (!silenzioso) toast((e as Error).message || String(e), 8000) }
}

/** La scelta scritta per ultima in «In assegnazione» (i GUID, in ordine): si riscrive solo se cambia. */
let _inAss = ''
let _inAssT: ReturnType<typeof setTimeout> | undefined
const firmaScelti = (guid: Set<string>): string => [...guid].sort().join(',')
/**
 * «IN ASSEGNAZIONE» SEGUE LE SPUNTE: mentre l'elenco prezzi è aperto sulla
 * pagina del modello, ogni cambio delle spunte (tabella, 3D, selezione di
 * Archicad, spunte tolte dopo una voce) si riporta in Archicad, con un attimo
 * di ritardo per non scrivere a ogni clic. «Fine» la svuota.
 */
function seguiInAssegnazione(): void {
  if (!collegatoArchicad() || corrente !== '§modello' || !pz.aperto) return
  const firma = firmaScelti(new Set([...vistaBim.sel].map((k) => k.split('|')[0]!)))
  if (firma === _inAss) return
  clearTimeout(_inAssT)
  _inAssT = setTimeout(() => { void lvBimMostraInArchicad(true, !firma) }, 600)
}

let _scrittura: ReturnType<typeof setTimeout> | undefined
/**
 * DOPO OGNI CAMBIO delle voci dal modello (assegnare, cambiare, togliere,
 * riprendere, aggiornare): se il modello viene da Archicad ed è collegato,
 * Quadra riscrive da sé voci e stato di ogni elemento, così le sostituzioni
 * grafiche si aggiornano subito. Se non riesce (una finestra aperta in
 * Archicad…) lo dice: si riscrive al prossimo cambio, o con «Scrivi le voci».
 */
function scriviDopo(): void {
  if (!collegatoArchicad()) return
  clearTimeout(_scrittura)
  _scrittura = setTimeout(() => {
    const dati = datiPerElemento()
    void scriviArchicad(chiama, [...dati].map(([guid, d]) => ({ guid, ...d }))).then((es) => {
      const conVoci = es.falliti.filter((g) => dati.get(g)?.assegnazioni.length).length
      if (conVoci) toast(`In Archicad ${conVoci} elementi con voci non si possono scrivere (layer bloccato, modulo collegato o Teamwork)`, 6000)
    }).catch((e: unknown) => toast(`Archicad non aggiornato: ${(e as Error).message || e}. Si riscrive al prossimo cambio, o con «Scrivi le voci in Archicad».`, 7000))
  }, 400)
}

/** In attesa dell'articolo, sulla pagina del modello. */
/**
 * Il ＋ dell'elenco prezzi assegna la voce alle cose scelte nel modello. Basta essere
 * sulla pagina del modello, con l'elenco aperto, qualcosa di spuntato e un computo in
 * lavorazione: anche dopo la prima voce, quando si spunta altro senza ripremere
 * «Assegna una voce…» (prima il ＋ finiva nel percorso del computo e diceva
 * «Apri prima una revisione»).
 */
export function inAssegnazioneBim(): boolean {
  if (corrente !== '§modello' || !pz.aperto || !vistaBim.sel.size || !L.bim || !revAperta()) { pz.assegnaBim = undefined; return false }
  pz.assegnaBim = true
  return true
}
/** Il ＋ sulla pagina del modello senza niente da assegnare: si dice che cosa manca (vero = gestito qui). */
export function bimSenzaScelta(): boolean {
  if (corrente !== '§modello') return false
  toast(!L.bim ? 'Prima leggi il modello: un file IFC o Archicad'
    : !revAperta() ? 'Per assegnare le voci serve un computo in lavorazione (o una perizia in bozza)'
    : 'Spunta prima elementi, strati o materiali: la voce nasce con le loro misure', 6000)
  return true
}

/**
 * L'articolo scelto diventa una voce della revisione aperta: una riga di
 * misura per ogni elemento (o strato) scelto, con il metodo di misura adatto
 * alla sua unità. Se il modello sa misurarlo in più modi, si sceglie.
 */
export async function assegnaArticoloBim(a: string | Omit<Articolo, 'id'>, prezzario?: { id: string; nome: string; regione?: string; anno?: string }): Promise<void> {
  const r = revAperta(); const m = L.bim
  if (!r || !m) return
  const art = typeof a === 'string' ? r.articoli.find((x) => x.id === a) : a
  if (!art) return
  const rifs = rifsScelti()
  const sc = await chiediMisura(m, rifs, art, `${art.codice || 'Voce'} — come si misura`, 'Crea la voce')
  if (!sc) return
  const me = metodo(sc.metodo)!; const k = sc.k
  const val = { nota: sc.nota }
  const { righe, senzaValore } = righeDaModello(m, rifs, me.id, { k, ...(val.nota ? { nota: val.nota } : {}) })
  if (!righe.length) { toast('Nessuna quantità da leggere per la scelta', 6000); return }
  const tot = righe.reduce((s, x) => s + x.quantita, 0)
  const ok = aggiorna((l) => {
    let x = prezzario ? registraPrezzario(l, prezzario) : l
    let voceId: string
    if (typeof a === 'string') { const v = aggiungiVoce(x, r.id, { articolo: a }); x = v.lavoro; voceId = v.id }
    else {
      // in perizia un articolo che il contratto non ha è un nuovo prezzo
      const v = voceDaArticolo(x, r.id, r.tipo === 'perizia' ? { ...a, origine: 'np', codiceOrig: a.codiceOrig || a.codice } : a)
      x = v.lavoro; voceId = v.id
    }
    return modificaVoce(x, r.id, voceId, { misure: righe })
  }, `${art.codice || 'Voce'} in ${sigla(r.numero)}: ${righe.length} righe, ${tot.toLocaleString('it-IT', { maximumFractionDigits: 2 })} ${k === 1 ? me.dim : art.um || ''}${senzaValore.length ? ` · ${senzaValore.length} senza quantità nel modello, non misurati` : ''}`)
  // le spunte si tolgono (se l'opzione è attiva): la voce dopo si dà a una scelta nuova, non a quella di prima
  if (ok && vistaBim.togliDopo) { vistaBim.sel.clear(); vistaBim.d3.isola = false; render() }
  scriviDopo()
}

export interface SceltaMisura { metodo: string; k: number; nota: string }
/**
 * COME SI MISURA: la quantità del modello (o il prodotto di due o tre,
 * «perimetro × altezza»), il correttivo e la sua nota. Prima le quantità
 * nell'unità dell'articolo, poi le altre, che con un correttivo diventano la
 * sua unità (kg di ferro = m³ di calcestruzzo × 100 kg/m³).
 */
export async function chiediMisura(m: ModelloBim, rifs: RifBim[], art: { um: string }, titolo: string, conferma: string, prima?: SceltaMisura): Promise<SceltaMisura | null> {
  const dimArt = dimensioneUm(art.um)
  const tutti = metodiPer(m, rifs)
  const cosa = rifs.some((x) => x.strato) ? 'gli strati scelti' : 'gli elementi scelti'
  if (!tutti.length) { toast(`Il modello non dà quantità per ${cosa}`, 6000); return null }
  const fattori = metodiFattore(m, rifs)
  const stessa = dimArt ? tutti.filter((x) => x.dim === dimArt) : []
  const altre = tutti.filter((x) => !stessa.includes(x))
  const opz = (l: MetodoMisura[], sel: string): string => l.map((x) => `<option value="${esc(x.id)}"${x.id === sel ? ' selected' : ''}>${esc(x.etichetta)} (${x.dim})</option>`).join('')
  const [p1, p2 = '', p3 = ''] = (prima?.metodo ?? '').split('*')
  let val = { m1: p1 || (stessa[0] ?? tutti[0])!.id, m2: p2, m3: p3, k: prima && prima.k !== 1 ? String(prima.k).replace('.', ',') : '1', nota: prima?.nota ?? '' }
  for (;;) {
    const per = (nome: string, et: string, sel: string): string => `<label class="lv-f"><span>${et}</span><select name="${nome}"><option value="">—</option>${opz(fattori, sel)}</select></label>`
    const v = await finestra(titolo,
      `<p class="lv-nota">${rifs.length} ${rifs.length === 1 ? 'scelto' : 'scelti'} · unità dell'articolo: <b>${esc(art.um || '—')}</b>. Ogni elemento diventa una riga di misura, con ogni quantità nella sua colonna: lunghezze in LUNG., larghezze e spessori in LARG., altezze in H/PESO, superfici, volumi e pezzi in PAR.UG.</p>
      <label class="lv-f"><span>Quantità dal modello</span><select name="m1">${
        stessa.length && altre.length
          ? `<optgroup label="In ${esc(art.um)}">${opz(stessa, val.m1)}</optgroup><optgroup label="Altre quantità (serve un correttivo)">${opz(altre, val.m1)}</optgroup>`
          : opz(tutti, val.m1)}</select></label>
      ${per('m2', '× per (facoltativo)', val.m2)}${per('m3', '× per (facoltativo)', val.m3)}
      ${campo('k', 'Correttivo (moltiplica; va nella colonna libera)', val.k, 'inputmode="decimal"')}
      ${campo('nota', 'Nota del correttivo (facoltativa)', val.nota, 'placeholder="es. 100 kg di ferro per m³"')}
      <p class="lv-nota">«Aggiorna dal modello» rilegge le quantità del modello; il correttivo resta, nella riga e nel modello.</p>`, conferma)
    if (!v) return null
    val = { m1: v.m1 ?? val.m1, m2: v.m2 ?? '', m3: v.m3 ?? '', k: v.k ?? '1', nota: (v.nota ?? '').trim() }
    const id = [val.m1, val.m2, val.m3].filter(Boolean).join('*')
    const me = metodo(id)
    if (!me) { toast('Questa moltiplicazione non si può fare: il numero di pezzi va da solo, una quantità non si ripete, e il prodotto arriva al più ai m³', 7000); continue }
    const t = val.k.trim().replace(/\s/g, '')
    const k = t === '' ? 1 : Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
    if (!Number.isFinite(k) || k === 0) { toast('Il correttivo è un numero diverso da zero (es. 100 o 0,85)', 6000); continue }
    if (dimArt && me.dim !== dimArt && k === 1) {
      toast(`L'articolo è in ${art.um}, la misura scelta in ${me.dim}: serve un correttivo che passi dall'una all'altra`, 7000); continue
    }
    return { metodo: me.id, k, nota: val.nota }
  }
}

/* ── Modificare una voce assegnata ─────────────────────────────────────── */

const codiceArt = (a: Articolo): string => a.codice || a.descrizione.slice(0, 24)
const chiaveRiga = (x: { bim?: { guid: string; strato?: string } }): string => (x.bim ? `${x.bim.guid}|${x.bim.strato ?? ''}` : '')

/**
 * UNA VOCE ASSEGNATA, DALLA PAGINA DEL MODELLO: il codice nella colonna Voci.
 * Vale per le righe di misura di quel codice nate dalle cose di quella riga
 * della pagina (un materiale, un gruppo, un elemento, uno strato): si va alla
 * voce, si cambia la misura (quantità, moltiplicazione, correttivo), si
 * sostituisce l'articolo, o si toglie l'assegnazione.
 */
export async function lvBimVoce(codice: string, chiavi: string): Promise<void> {
  const m = L.bim; const r = revAperta()
  if (!m) return
  if (!r) { toast('Le voci si modificano nel computo in lavorazione (o nella perizia in bozza)'); return }
  const ks = new Set(chiavi.split('\n'))
  const tocchi = r.voci.map((v) => ({ v, a: r.articoli.find((x) => x.id === v.articolo) }))
    .filter((t): t is { v: Revisione['voci'][number]; a: Articolo } => !!t.a && codiceArt(t.a) === codice)
    .map((t) => ({ ...t, righe: t.v.misure.filter((x) => x.bim && ks.has(chiaveRiga(x))) }))
    .filter((t) => t.righe.length)
  if (!tocchi.length) { toast(`Nel computo aperto non ci sono righe di ${codice} per queste cose del modello`); return }
  const righe = tocchi.flatMap((t) => t.righe)
  const metodi = [...new Set(righe.map((x) => x.bim!.metodo))]
  const k = [...new Set(righe.map((x) => correttivoRiga(x)))]
  const art = tocchi[0]!.a
  const descr = metodi.map((x) => metodo(x)?.etichetta ?? x).join(', ') + (k.length === 1 && k[0] !== 1 ? ` × ${k[0]!.toLocaleString('it-IT')}` : k.length > 1 ? ' · correttivi diversi' : '')
  const scelta = await openModal({
    title: `${codice} — dal modello`,
    body: Object.assign(document.createElement('div'), { className: 'lv-form', innerHTML: `
      <p><b>${esc(art.descrizione.slice(0, 140))}</b> · ${esc(art.um)}</p>
      <p class="lv-nota">${righe.length} ${righe.length === 1 ? 'riga' : 'righe'} di misura in ${tocchi.length === 1 ? '1 voce' : `${tocchi.length} voci`} di ${esc(sigla(r.numero))}, per le cose di questa riga della pagina · ${esc(descr)}</p>` }),
    actions: [
      { label: 'Annulla', variant: 'ghost', value: '' },
      { label: 'Togli', variant: 'ghost', value: 'togli' },
      { label: 'Sostituisci l\'articolo…', variant: 'ghost', value: 'sostituisci' },
      { label: 'Cambia la misura…', variant: 'ghost', value: 'misura' },
      { label: 'Vai alla voce', variant: 'accent', value: 'vai' },
    ],
  })
  if (scelta === 'vai') {
    const id = tocchi[0]!.v.id
    apri(r.id)
    requestAnimationFrame(() => document.querySelector(`[data-voce="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' }))
    return
  }
  // le righe di una voce, tolte quelle toccate (e la voce, se resta vuota)
  const togli = (l: Lavoro, voceId: string): Lavoro => {
    const v = revisione(l, r.id).voci.find((x) => x.id === voceId)!
    const resto = v.misure.filter((x) => !(x.bim && ks.has(chiaveRiga(x))))
    return resto.length ? modificaVoce(l, r.id, voceId, { misure: resto }) : eliminaVoce(l, r.id, voceId)
  }
  const rifsDi = (rr: MisurazioneRiga[]): RifBim[] => rr.map((x) => ({ guid: x.bim!.guid, ...(x.bim!.strato ? { strato: x.bim!.strato } : {}) }))
  try {
    if (scelta === 'togli') {
      aggiorna((l) => tocchi.reduce((x, t) => togli(x, t.v.id), l), `${codice}: tolte ${righe.length} righe dal modello${tocchi.some((t) => t.righe.length === t.v.misure.length) ? ' (e le voci rimaste vuote)' : ''}`)
    } else if (scelta === 'misura') {
      const prima: SceltaMisura = { metodo: metodi[0]!, k: k.length === 1 ? k[0]! : 1, nota: righe.find((x) => x.bim?.nota)?.bim?.nota ?? '' }
      const sc = await chiediMisura(m, rifsDi(righe), art, `${codice} — cambia la misura`, 'Rifai le righe', prima)
      if (!sc) return
      // le righe nuove si preparano prima: il messaggio dice quante sono
      const piano = tocchi.map((t) => ({ t, nuove: righeDaModello(m, rifsDi(t.righe), sc.metodo, { k: sc.k, ...(sc.nota ? { nota: sc.nota } : {}) }) }))
      const n = piano.reduce((x, p) => x + p.nuove.righe.length, 0), senza = piano.reduce((x, p) => x + p.nuove.senzaValore.length, 0)
      aggiorna((l) => piano.reduce((x, { t, nuove }) => {
        const v = revisione(x, r.id).voci.find((y) => y.id === t.v.id)!
        const i = v.misure.findIndex((y) => y.bim && ks.has(chiaveRiga(y)))
        const resto = v.misure.filter((y) => !(y.bim && ks.has(chiaveRiga(y))))
        return modificaVoce(x, r.id, v.id, { misure: [...resto.slice(0, i), ...nuove.righe, ...resto.slice(i)] })
      }, l), `${codice}: ${n} righe rifatte${senza ? ` · ${senza} senza quantità nel modello, tolte` : ''}`)
    } else if (scelta === 'sostituisci') {
      const arts = [...r.articoli].filter((a) => a.id !== art.id).sort((a, b) => a.codice.localeCompare(b.codice, 'it', { numeric: true }))
      if (!arts.length) { toast('L\'elenco prezzi non ha altri articoli: portali prima dal prezzario'); return }
      const v = await finestra(`${codice} — sostituisci l'articolo`, `<p class="lv-nota">Le ${righe.length} righe passano all'articolo scelto, con le stesse misure (se l'unità cambia, controlla il correttivo). Gli articoli che l'elenco prezzi non ha si portano prima dal prezzario.</p>
        ${sceltaHtml('art', 'Articolo', arts.map((a) => [a.id, `${a.codice} · ${a.um} · ${a.descrizione.slice(0, 70)}`]), arts[0]!.id)}`, 'Sostituisci')
      const nuovo = v && arts.find((a) => a.id === v.art)
      if (!nuovo) return
      aggiorna((l) => {
        let x = tocchi.reduce((y, t) => togli(y, t.v.id), l)
        // si aggiungono a una voce del nuovo articolo già misurata dal modello, o a una voce nuova
        const dest = revisione(x, r.id).voci.find((y) => y.articolo === nuovo.id && y.misure.some((z) => z.bim))
        if (dest) return modificaVoce(x, r.id, dest.id, { misure: [...dest.misure, ...righe] })
        const n = aggiungiVoce(x, r.id, { articolo: nuovo.id }); x = n.lavoro
        return modificaVoce(x, r.id, n.id, { misure: righe })
      }, `${righe.length} righe da ${codice} a ${nuovo.codice}`)
    }
    scriviDopo()
  } catch (e) { toast((e as Error).message || String(e), 8000) }
}

/* ── Le voci agli elementi simili ───────────────────────────────────────── */

/**
 * VOCI AI SIMILI: le voci già assegnate alle cose date (o a quelle scelte) si
 * danno agli elementi simili — stesso tipo e stessa struttura composta,
 * profilo od oggetto — con lo stesso metodo, strato e correttivo. Le righe si
 * aggiungono alla stessa voce. Prima di confermare si vede che cosa succede,
 * e si scelgono i limiti: stesso stato di ristrutturazione, stesso piano, solo
 * gli elementi in vista, solo quelli non ancora computati.
 */
export async function lvBimPropaga(chiavi?: string): Promise<void> {
  const m = L.bim; const r = revAperta()
  if (!m) return
  if (!r) { toast('Le voci si danno ai simili nel computo in lavorazione (o nella perizia in bozza)'); return }
  const sorgenti = chiavi ? chiavi.split('\n') : [...vistaBim.sel]
  if (!sorgenti.length) return
  const cod = new Map(r.articoli.map((a) => [a.id, codiceArt(a)]))
  const filtri = filtriAttivi(vistaBim)
  const o: OpzioniSimili = { stessoStato: true, stessoPiano: false, soloNonComputati: false }
  let inVista = filtri
  const corpo = document.createElement('div')
  corpo.className = 'lv-form'
  const opzione = (nome: keyof OpzioniSimili | 'inVista', testo: string, on: boolean, attiva = true): string =>
    `<label class="lv-f lv-f--spunta"><input type="checkbox" name="${nome}"${on ? ' checked' : ''}${attiva ? '' : ' disabled'}><span>${esc(testo)}</span></label>`
  corpo.innerHTML = `<p class="lv-nota">Simili: stesso tipo e stessa struttura (struttura composta, profilo, oggetto). Ognuno prende le stesse voci, con le quantità lette dal suo modello; le righe si aggiungono alle stesse voci di ${esc(sigla(r.numero))}.</p>
    ${opzione('stessoStato', 'solo con lo stesso stato di ristrutturazione (nuovo, esistente, da demolire)', true)}
    ${opzione('stessoPiano', 'solo sullo stesso piano', false)}
    ${opzione('inVista', filtri ? 'solo gli elementi in vista con i filtri di adesso' : 'solo gli elementi in vista (nessun filtro attivo)', filtri, filtri)}
    ${opzione('soloNonComputati', 'salta gli elementi che hanno già qualche voce', false)}
    <div class="lv-bim-anteprima"></div>`
  const prova = () => propagaAiSimili(r.voci, m, sorgenti, { ...o, ...(inVista ? { filtro: filtroVista(vistaBim) } : {}) })
  const mostra = (): void => {
    const es = prova()
    const righe = es.perVoce.map((x) => `<li><b>${esc(cod.get(r.voci.find((v) => v.id === x.voce)?.articolo ?? '') ?? '?')}</b> · ${esc(metodo(x.metodo)?.etichetta ?? x.metodo)}${x.k !== 1 ? ` × ${x.k.toLocaleString('it-IT')}` : ''} · ${x.righe} ${x.righe === 1 ? 'riga' : 'righe'}</li>`).join('')
    corpo.querySelector('.lv-bim-anteprima')!.innerHTML = es.righe
      ? `<p><b>${es.righe} righe di misura</b> a ${es.elementi} ${es.elementi === 1 ? 'elemento' : 'elementi'}:</p><ul class="lv-bim-lista">${righe}</ul>`
        + (es.saltati || es.senzaValore ? `<p class="lv-nota">${[es.saltati ? `${es.saltati} già misurati, saltati` : '', es.senzaValore ? `${es.senzaValore} senza quella quantità (o quello strato) nel modello, non misurati` : ''].filter(Boolean).join(' · ')}</p>` : '')
      : `<p class="lv-bim-avvisi">⚠ Nessuna riga da aggiungere${es.saltati ? `: ${es.saltati} simili sono già misurati` : ': nessun elemento simile con questi limiti'}${es.senzaValore ? ` · ${es.senzaValore} senza quantità nel modello` : ''}.</p>`
  }
  corpo.addEventListener('change', (ev) => {
    const t = ev.target as HTMLInputElement
    if (t.name === 'inVista') inVista = t.checked; else (o as Record<string, boolean>)[t.name] = t.checked
    mostra()
  })
  mostra()
  if (!prova().righe && !sorgenti.some((k) => r.voci.some((v) => v.misure.some((x) => x.bim && (k === `${x.bim.guid}|` || k === chiaveRiga(x)))))) {
    toast('Le cose scelte non hanno ancora voci: prima assegna una voce, poi dalla a quelle simili'); return
  }
  const ok = await openModal({ title: 'Voci agli elementi simili', body: corpo, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Aggiungi le righe', variant: 'accent', value: true }] })
  if (ok !== true) return
  const es = prova()
  if (!es.righe) { toast('Nessuna riga da aggiungere'); return }
  aggiorna((l) => conRevisioneAperta(l, r.id, (rr) => risolviRichiami({ ...rr, voci: es.voci })),
    `${es.righe} righe di misura a ${es.elementi} elementi simili, in ${es.perVoce.length} ${es.perVoce.length === 1 ? 'voce' : 'voci'}${es.senzaValore ? ` · ${es.senzaValore} senza quantità nel modello` : ''}`)
  scriviDopo()
}

/* ── Aggiorna dal modello ─────────────────────────────────────────────── */

export function lvBimAggiorna(): void {
  const r = revAperta(); const m = L.bim
  if (!m) return
  if (!r) { toast('Le misure si aggiornano nel computo in lavorazione (o nella perizia in bozza)'); return }
  const es = aggiornaDaModello(r.voci, m)
  if (!es.righe) { toast(`In ${sigla(r.numero)} non ci sono righe di misura nate dal modello`); return }
  if (!es.cambiate && !es.mancanti) { toast(`Le ${es.righe} righe dal modello sono già allineate`); return }
  aggiorna((l) => conRevisioneAperta(l, r.id, (rr) => risolviRichiami({ ...rr, voci: es.voci })),
    `${es.righe} righe dal modello · ${es.cambiate} aggiornate${es.mancanti ? ` · ${es.mancanti} con elementi non più nel modello (segnate ⚠, quantità lasciata com'era)` : ''}`)
}

/* ── Le voci memorizzate nel modello: scrivere, riprendere ───────────────── */

/** Per ogni elemento del modello: le voci che il computo gli assegna e il suo stato. */
function datiPerElemento(): Map<string, DatiIfcElemento> {
  const m = L.bim; const r = revisioneDiRiferimento()
  const out = new Map<string, DatiIfcElemento>()
  if (!m) return out
  const cod = new Map((r?.articoli ?? []).map((a) => [a.id, a.codice || a.descrizione.slice(0, 24)]))
  const ass = r ? assegnazioniDaComputo(r.voci, (id) => cod.get(id) ?? '?') : new Map()
  const mis = misurati()
  for (const e of m.elementi) out.set(e.guid, { assegnazioni: ass.get(e.guid) ?? [], stato: statoElemento(e, mis) })
  return out
}

/** Scrive in Archicad, per tutti gli elementi del modello, le voci assegnate e lo stato. */
export async function lvBimScriviArchicad(): Promise<void> {
  const m = L.bim; if (!m) return
  const dati = datiPerElemento()
  const conVoci = [...dati.values()].filter((d) => d.assegnazioni.length).length
  toast('Scrittura in Archicad…', 120_000)
  try {
    const es = await scriviArchicad(chiama, [...dati].map(([guid, d]) => ({ guid, ...d })))
    const fatto = `In Archicad: ${es.scritti} elementi aggiornati, ${conVoci} con voci`
    if (es.falliti.length) {
      // di solito oggetti su layer bloccati (anche quelli dei componenti aggiuntivi), moduli collegati, elementi non riservati in Teamwork
      const id = new Map(m.elementi.map((e) => [e.guid, e.id]))
      const quali = [...new Set(es.falliti.map((g) => id.get(g) ?? g.slice(0, 8)))]
      const conVociFalliti = es.falliti.filter((g) => dati.get(g)?.assegnazioni.length).length
      toast(`${fatto} · ${es.falliti.length} non scrivibili, saltati: ${quali.slice(0, 6).join(', ')}${quali.length > 6 ? '…' : ''} (layer bloccato, modulo collegato o Teamwork)${conVociFalliti ? ` · ⚠ ${conVociFalliti} di questi hanno voci: sbloccali e riscrivi` : ''}`, 9000)
    } else toast(`${fatto} (Quadra / Assegnazioni, Voci EP, Stato computo)`, 5000)
    if (m.proprietaMancanti?.length) aggiorna((l) => (l.bim ? { ...l, bim: { ...l.bim, proprietaMancanti: [] } } : l))
  } catch (e) { toast((e as Error).message || String(e), 9000) }
}

/** Una copia del file IFC con il Pset «Quadra» su ogni elemento: si sceglie il file di partenza. */
export function lvBimSalvaIfc(): void {
  const m = L.bim; if (!m) return
  const inp = document.createElement('input')
  inp.type = 'file'; inp.accept = '.ifc'
  inp.onchange = async (): Promise<void> => {
    const f = inp.files?.[0]; if (!f) return
    try {
      const testo = await f.text()
      const es = scriviAssegnazioniIfc(testo, datiPerElemento())
      if (!es.elementi) throw new Error(`Nessun elemento di questo file è nel modello letto: è lo stesso IFC (${m.nome})?`)
      const nome = f.name.replace(/(\.quadra)?\.ifc$/i, '') + '.quadra.ifc'
      salvaFile(nome, es.testo, 'application/x-step')
      toast(`${nome}: ${es.elementi} elementi con il Pset «Quadra»${es.sostituiti ? ` (sostituiti ${es.sostituiti} di prima)` : ''}. Il file di partenza resta com'era.`, 6000)
    } catch (e) { toast((e as Error).message || String(e), 8000) }
  }
  inp.click()
}

/**
 * RIPRENDI IL LAVORO: le voci memorizzate nel modello che il computo aperto
 * non ha. Ogni articolo si cerca per codice nell'elenco della revisione; i
 * codici che l'elenco non ha si cercano nei PREZZARI di Quadra (prima quelli
 * già usati nel lavoro) e, confermando, entrano nell'elenco con il prezzo del
 * prezzario. Le righe si aggiungono alla voce di quell'articolo già misurata
 * dal modello con lo stesso metodo, o a una voce nuova. I codici che non sono
 * in nessun prezzario si elencano e restano fuori (niente prezzi inventati).
 */
export async function lvBimRiprendi(): Promise<void> {
  const m = L.bim; const r = revAperta()
  if (!m) return
  if (!r) { toast('Per riprendere le voci serve un computo in lavorazione (o una perizia in bozza)'); return }
  const gruppi = daRiprendere(m, misurati())
  if (!gruppi.length) { toast('Il computo ha già tutte le voci memorizzate nel modello'); return }
  const inElenco = (c: string) => r.articoli.find((a) => a.codice.trim() === c.trim())
  const mancanti = [...new Set(gruppi.filter((g) => !inElenco(g.codice)).map((g) => g.codice))]
  // i codici che l'elenco non ha: nei prezzari
  let trovati = new Map<string, CodiceTrovato>()
  if (mancanti.length) {
    toast(`Cerco ${mancanti.length === 1 ? 'il codice' : `${mancanti.length} codici`} nei prezzari…`, 60_000)
    try {
      const tutti = await prezzariDisponibili()
      trovati = await cercaCodici(mancanti, ordinePrezzari(tutti, L.prezzari.map((p) => p.id), ultimoPrezzario() ? `arc:${ultimoPrezzario()}` : null), caricaPrezzario)
    } catch { /* senza prezzari si va avanti con l'elenco */ }
    toast(trovati.size ? `${trovati.size} di ${mancanti.length} codici trovati nei prezzari` : 'Nessuno dei codici mancanti è nei prezzari di Quadra', 3000)
  }
  const si = gruppi.filter((g) => inElenco(g.codice)), daPrezzario = gruppi.filter((g) => !inElenco(g.codice) && trovati.has(g.codice))
  const no = gruppi.filter((g) => !inElenco(g.codice) && !trovati.has(g.codice))
  const riga = (g: DaRiprendere): string => `<li><b>${esc(g.codice)}</b> · ${esc(metodo(g.metodo)?.etichetta ?? g.metodo)}${g.k ? ` × ${g.k.toLocaleString('it-IT')}` : ''}${g.nota ? ` (${esc(g.nota)})` : ''} · ${g.rifs.length} ${g.rifs.length === 1 ? 'elemento' : 'elementi'}</li>`
  const portati = [...new Set(daPrezzario.map((g) => g.codice))].map((c) => ({ c, t: trovati.get(c)! }))
  const prezzo = (x: number | null | undefined): string => (x == null || !Number.isFinite(x) ? '—' : `€ ${x.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
  const ok = await openModal({
    title: 'Riprendi le voci dal modello',
    body: Object.assign(document.createElement('div'), { className: 'lv-form', innerHTML: `
      <p class="lv-nota">Il modello porta voci assegnate che ${esc(sigla(r.numero))} non ha: le righe di misura si aggiungono, con le quantità lette adesso.</p>
      ${si.length ? `<p class="lv-nota">Già nell'elenco prezzi:</p><ul class="lv-bim-lista">${si.map(riga).join('')}</ul>` : ''}
      ${portati.length ? `<p class="lv-nota">Non sono nell'elenco prezzi, ma sono nei prezzari: entrano nell'elenco con il prezzo del prezzario.</p>
        <ul class="lv-bim-lista">${portati.map(({ c, t }) => `<li><b>${esc(c)}</b> · ${esc(t.prezzario.nome)} · ${esc(t.riga.um || '—')} · ${prezzo(t.riga.prezzo)} · ${esc((t.riga.desc_short || t.riga.declaratoria || '').trim().slice(0, 80))}</li>`).join('')}</ul>
        <ul class="lv-bim-lista">${daPrezzario.map(riga).join('')}</ul>` : ''}
      ${no.length ? `<p class="lv-nota">Non sono né nell'elenco prezzi di ${esc(sigla(r.numero))} né nei prezzari di Quadra (prezzi personali?): restano fuori finché non li porti nell'elenco.</p><ul class="lv-bim-lista">${no.map(riga).join('')}</ul>` : ''}` }),
    actions: [{ label: 'Annulla', variant: 'ghost', value: false },
      ...(si.length || portati.length ? [{ label: portati.length ? `Porta ${portati.length === 1 ? 'l\'articolo' : `i ${portati.length} articoli`} e riprendi` : 'Riprendi', variant: 'accent' as const, value: true }] : [])],
  })
  if (ok !== true) return
  const daFare = [...si, ...daPrezzario]
  // le righe si preparano prima: il messaggio dice quante sono
  const piano = daFare.map((g) => ({ codice: g.codice, metodo: g.metodo, k: g.k ?? 1, rr: righeDaModello(m, g.rifs, g.metodo, { ...(g.k ? { k: g.k } : {}), ...(g.nota ? { nota: g.nota } : {}) }).righe })).filter((x) => x.rr.length)
  const righe = piano.reduce((t, x) => t + x.rr.length, 0)
  // le voci nuove: per articolo, metodo e correttivo che il computo non misura ancora così
  const nuove = new Set(piano.filter((p) => {
    const a = r.articoli.find((y) => y.codice.trim() === p.codice.trim())
    return !a || !r.voci.some((y) => y.articolo === a.id && y.misure.some((z) => z.bim?.metodo === p.metodo && correttivoRiga(z) === p.k))
  }).map((p) => `${p.codice}|${p.metodo}|${p.k}`)).size
  aggiorna((l) => {
    let x = l
    // gli articoli dai prezzari entrano nell'elenco (e il prezzario fra quelli del lavoro)
    for (const { c, t } of portati) {
      const p = t.prezzario
      x = registraPrezzario(x, { id: p.id, nome: p.nome, ...(p.regione ? { regione: p.regione } : {}), ...(p.anno ? { anno: p.anno } : {}) })
      x = aggiungiArticolo(x, r.id, { ...articoloDaRiga(t.riga, p.id), codice: t.riga.codice || c }).lavoro
    }
    for (const p of piano) {
      const rv = x.revisioni.find((y) => y.id === r.id)!
      const a = rv.articoli.find((y) => y.codice.trim() === p.codice.trim())
      if (!a) continue
      const v = rv.voci.find((y) => y.articolo === a.id && y.misure.some((z) => z.bim?.metodo === p.metodo && correttivoRiga(z) === p.k))
      if (v) x = modificaVoce(x, r.id, v.id, { misure: [...v.misure, ...p.rr] })
      else { const n = aggiungiVoce(x, r.id, { articolo: a.id }); x = modificaVoce(n.lavoro, r.id, n.id, { misure: p.rr }) }
    }
    return x
  }, `${righe === 1 ? 'Ripresa 1 riga' : `Riprese ${righe} righe`} di misura${nuove ? `, ${nuove === 1 ? '1 voce nuova' : `${nuove} voci nuove`}` : ''}${portati.length ? ` · ${portati.length === 1 ? '1 articolo portato' : `${portati.length} articoli portati`} dai prezzari nell'elenco` : ''}${no.length ? ` · ${no.length === 1 ? '1 codice non trovato' : `${no.length} codici non trovati`}` : ''}`)
  scriviDopo()
}

