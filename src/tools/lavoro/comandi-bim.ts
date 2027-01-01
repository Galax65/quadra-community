/**
 * COMANDI — il MODELLO BIM: lettura (file IFC, Archicad aperto), scelta di
 * elementi e strati, assegnazione delle voci di elenco prezzi, aggiornamento
 * delle misure. La pagina è bim-pagina.ts; il modello e le regole sono in
 * shared/bim (uguali per le due fonti).
 */
import { leggiIfc, scriviAssegnazioniIfc, type DatiIfcElemento } from '../../shared/bim/ifc'
import { leggiArchicad, leggiAssegnazioniArchicad, scriviArchicad, type EsitoScrittura } from '../../shared/bim/archicad'
import {
  METODI, NOME_CATEGORIA, aggiornaDaModello, assegnazioniDaComputo, conAperture, correttivoRiga, daRiprendere, dimensioneUm, metodiFattore, metodiPer, metodo, misuratoDa, parteVuotoPerPieno, propagaAiSimili, righeDaModello, sogliaValida, statoElemento, vociSoloNelModello,
  type AssegnazioneBim, type DaRiprendere, type MetodoMisura, type ModelloBim, type OpzioniSimili, type RifBim,
} from '../../shared/bim/modello'
import {
  type Articolo, type Lavoro, type Revisione, aggiungiArticolo, aggiungiVoce, eliminaVoce, revisione, conRevisioneAperta, modificaVoce, registraPrezzario, risolviRichiami, sigla, voceDaArticolo,
} from '../../shared/lavoro'
import { POSTI_VISTA3D, RIQUADRO_INIZIALE, corpoModello, filtriAttivi, filtroVista, nuovaVistaBim, paginaModello, riquadroDentro, type DatiPaginaBim, type PostoVista3d, type VistaBim } from './bim-pagina'
import * as visore from './visore-bim'
import {
  ESCLUSO, NOME_AMBITO, SUPERFICIE_ELEMENTO, applicaRegole, applicabile, daCompletare, etichettaMetodo, matriceDaRegole, regoleDaMatrice, statoRegola,
  type AmbitoRegola, type DaCompletare, type MotivoScoperto, type RegolaBim,
} from '../../shared/bim/regole'
import { chiaveRegola, leggiRegoleStudio, regoleInUso, scriviRegoleStudio, unisciRegole } from '../../shared/bim/libreria-regole'
import { confrontaLetture, haNovita } from '../../shared/bim/confronto'
import { lvNuovoComputo } from './comandi-revisioni'
import { loadXLSX } from '../../shared/vendor'
import { salvaFile } from '../../shared/ui/scarica'
import { caricaPrezzario, prezzariDisponibili } from '../../shared/prezzari/carica'
import { articoloDaRiga, cercaCodici, ordinePrezzari, type CodiceTrovato } from '../../shared/prezzari/cerca-codici'
import { ultimoPrezzario } from '../../shared/prezzari/archivio'
import type { MisurazioneRiga } from '../../shared/compositore/misurazioni'
import { openModal } from '../../shared/ui/components/modal'
import { campo, finestra, scelta as sceltaHtml } from './finestre'
import { apri, revAperta } from './main'
import { L, aggiorna, corrente, esc, pz, render, toast } from './stato'
import { vaiAllaRiga } from '../../shared/griglia'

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

interface RispostaPonte { result?: unknown; error?: string; porta?: number; scegli?: boolean; persa?: boolean }
type Ponte = (comando: string, parametri?: unknown, porta?: number) => Promise<RispostaPonte>
function ponteArchicad(): Ponte | null {
  const w = window as unknown as { ehubNative?: { archicad?: Ponte }; top?: { ehubNative?: { archicad?: Ponte } } | null }
  try { return w.ehubNative?.archicad ?? w.top?.ehubNative?.archicad ?? null } catch { return w.ehubNative?.archicad ?? null }
}
/**
 * QUALE ARCHICAD: ogni lettura del modello (il suo istante, `letto`) ricorda la porta da
 * cui viene, finché l'app è aperta. Non si passa mai da sé a un altro: potrebbe essere un
 * altro progetto, o una copia con gli stessi elementi. `null`: quello letto si è chiuso, e
 * per scrivere bisogna rileggere.
 */
const portaDi = new Map<string, number | null>()
const lettura = (): string => (L.bim?.fonte === 'archicad' ? L.bim.letto : '')

interface ArchicadAperto { porta: number; versione: number | null; nome: string; elementi: number | null; selezionati: number | null; comuni: number | null }
let _scelta: Promise<number | null> | null = null
/** La porta dell'Archicad da usare: l'unico aperto, o quello che si sceglie. null: annullato. */
function scegliArchicad(): Promise<number | null> {
  _scelta ??= chiediArchicad().finally(() => { _scelta = null })
  return _scelta
}
async function chiediArchicad(): Promise<number | null> {
  const p = ponteArchicad(); if (!p) throw new Error('Il collegamento con Archicad c\'è nell\'app desktop')
  const m = L.bim?.fonte === 'archicad' ? L.bim : null, prima = portaDi.get(lettura())
  const r = await p('aperti', { guid: m?.elementi.map((e) => e.guid) ?? [] })
  if (r.error) throw new Error(r.error)
  const aperti = (r.result ?? []) as ArchicadAperto[]
  if (!aperti.length) throw new Error('Archicad non risponde: aprilo con il progetto, poi riprova.')
  if (aperti.length === 1) return aperti[0]!.porta
  const nome = (a: ArchicadAperto): string => [`Archicad${a.versione ? ` ${a.versione}` : ''}`, a.nome && `«${a.nome}»`,
    ...(a.elementi === null ? ['ha una finestra di dialogo aperta'] : [a.elementi === 1 ? '1 elemento' : `${a.elementi} elementi`,
      a.selezionati ? (a.selezionati === 1 ? '1 selezionato' : `${a.selezionati} selezionati`) : 'niente di selezionato',
      m && a.comuni ? `ha ${a.comuni} dei ${m.elementi.length} del modello letto` : '']), `porta ${a.porta}`].filter(Boolean).join(' · ')
  const v = await finestra('Quale Archicad?', `<p class="lv-nota">Sono aperti ${aperti.length} Archicad. Quadra legge e scrive solo in quello che scegli.</p>
    ${sceltaHtml('porta', 'Archicad', aperti.map((a) => [String(a.porta), nome(a)]), String(aperti.some((a) => a.porta === prima) ? prima : aperti[0]!.porta))}
    <p class="lv-nota">Archicad non dice il nome del file. Se non li distingui, annulla, seleziona qualche elemento nel progetto giusto e riprova: qui si vede quanti ne hai selezionati.</p>`, 'Usa questo')
  return v ? Number(v.porta) : null
}
async function chiamaCon(comando: string, parametri: unknown, zitto: boolean): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const p = ponteArchicad(); if (!p) throw new Error('Il collegamento con Archicad c\'è nell\'app desktop')
  const k = lettura(), porta = portaDi.get(k)
  if (porta === null) throw new Error('L\'Archicad letto si è chiuso: rileggi con «⟳ Archicad»')
  let r = await p(comando, parametri, porta)
  if (r.scegli && !zitto) {
    const scelta = await scegliArchicad()
    if (scelta === null) throw new Error('Nessun Archicad scelto')
    portaDi.set(k, scelta)
    r = await p(comando, parametri, scelta)
  }
  if (r.persa) portaDi.set(k, null)
  if (r.error) throw new Error(r.error)
  if (r.porta) portaDi.set(k, r.porta)
  return r.result
}
const chiama = (comando: string, parametri?: unknown): Promise<any> => chiamaCon(comando, parametri, false) // eslint-disable-line @typescript-eslint/no-explicit-any
/** Per quel che si scrive da sé mentre si spunta: se non si sa quale Archicad non chiede niente. */
const chiamaZitto = (comando: string, parametri?: unknown): Promise<any> => chiamaCon(comando, parametri, true) // eslint-disable-line @typescript-eslint/no-explicit-any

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
  ricordaVoci(mis)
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
  // il confronto con la lettura di prima (per GUID): le novità restano finché non si segnano viste.
  // Solo fra letture della stessa fonte: IFC e Archicad dal vivo misurano in modo diverso (superfici, strati, tipi)
  const altraFonte = !!L.bim && L.bim.fonte !== m.fonte
  const conf = L.bim && !altraFonte ? confrontaLetture(L.bim, m) : null
  const novita = haNovita(conf)
  aggiorna((l): Lavoro => {
    const { bimNovita: _n, ...resto } = l // eslint-disable-line @typescript-eslint/no-unused-vars
    return { ...resto, bim: m, ...(novita ? { bimNovita: conf! } : {}) }
  }, `${m.elementi.length} elementi letti in ${(durata / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} s${novita ? '' : conf ? ' · nessuna differenza dalla lettura di prima' : altraFonte ? ` · ${m.fonte === 'ifc' ? 'prima era letto da Archicad' : 'prima era un IFC'}: le due fonti misurano in modo diverso, niente confronto${diverse}` : diverse}`)
  if (novita) void lvBimNovita()
}

/* ── Il confronto fra due letture ─────────────────────────────────────── */

const quando = (iso: string): string => { const d = new Date(iso); return `${d.toLocaleDateString('it-IT')} alle ${d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}` }
const elenco = <T>(xs: T[], f: (x: T) => string, max = 12): string =>
  `<ul class="lv-bim-novita-l">${xs.slice(0, max).map((x) => `<li>${f(x)}</li>`).join('')}${xs.length > max ? `<li class="lv-bim-nulla">e altri ${xs.length - max}</li>` : ''}</ul>`

/**
 * IL RESOCONTO DELL'ULTIMA LETTURA: nuovi, spariti e cambiati rispetto a
 * quella prima, e che cosa vuol dire per il computo. In una revisione in
 * lavorazione le righe si aggiornano; in una consegnata serve una revisione
 * nuova (come per «Aggiorna prezzi»).
 */
export async function lvBimNovita(): Promise<void> {
  const c = L.bimNovita; const m = L.bim
  if (!c || !m) return
  const el = new Map(m.elementi.map((e) => [e.guid, e]))
  const r = revAperta(); const rif = revisioneDiRiferimento()
  const mis = misurati()
  const misurato = (guid: string): boolean => [...mis.keys()].some((k) => k.startsWith(`${guid}|`))
  const nuoviSenza = c.nuovi.filter((g) => !misurato(g))
  const sparitiG = new Set(c.spariti.map((x) => x.guid))
  const righeSparite = (rif?.voci ?? []).reduce((t, v) => t + v.misure.filter((x) => x.bim && sparitiG.has(x.bim.guid)).length, 0)
  const prova = rif ? aggiornaDaModello(rif.voci, m) : null
  const daAggiornare = prova ? prova.cambiate + prova.mancanti : 0
  const nome = (guid: string): string => { const e = el.get(guid); return e ? `<b>${esc(e.id)}</b> · ${esc(e.nome || NOME_CATEGORIA[e.categoria])}` : esc(guid) }
  const pl = (n: number, uno: string, piu: string): string => `${n} ${n === 1 ? uno : piu}`
  const parti = [c.nuovi.length ? pl(c.nuovi.length, 'nuovo', 'nuovi') : '', c.spariti.length ? pl(c.spariti.length, 'sparito', 'spariti') : '', c.cambiati.length ? pl(c.cambiati.length, 'cambiato', 'cambiati') : '', pl(c.uguali, 'uguale', 'uguali')].filter(Boolean)
  const cambiano = prova?.cambiate ?? 0
  const body = document.createElement('div')
  body.className = 'lv-form lv-bim-novita'
  body.innerHTML = `<p class="lv-nota">${esc(m.nome)}, letto il ${quando(c.dopo)}, rispetto alla lettura del ${quando(c.prima)} (per GUID): <b>${parti.join(' · ')}</b>.</p>
    ${c.nuovi.length ? `<h4>Nuovi</h4>${elenco(c.nuovi, nome)}<p class="lv-nota">${nuoviSenza.length ? `${nuoviSenza.length === c.nuovi.length ? (c.nuovi.length === 1 ? 'Non ha voci' : 'Non hanno voci') : pl(nuoviSenza.length, 'non ha voci', 'non hanno voci')}: ${nuoviSenza.length === 1 ? 'si computa' : 'si computano'} con le regole («Applica le regole ai nuovi») o a mano (${nuoviSenza.length === 1 ? 'spuntato' : 'spuntati'} nella vista).` : 'Hanno già voci nel computo.'}</p>` : ''}
    ${c.cambiati.length ? `<h4>Cambiati</h4>${elenco(c.cambiati, (x) => `${nome(x.guid)}: ${x.cosa.map(esc).join('; ')}`)}` : ''}
    ${c.spariti.length ? `<h4>Spariti</h4>${elenco(c.spariti, (x) => `<b>${esc(x.id)}</b> · ${esc(x.nome || NOME_CATEGORIA[x.categoria])}`)}${righeSparite ? `<p class="lv-bim-avvisi">⚠ ${pl(righeSparite, `riga del computo ${c.spariti.length === 1 ? 'lo' : 'li'} misura`, `righe del computo ${c.spariti.length === 1 ? 'lo' : 'li'} misurano`)}: con «Aggiorna il computo» restano con la quantità di prima, segnate ⚠, da togliere o correggere.</p>` : ''}` : ''}
    <p class="lv-nota">${daAggiornare
      ? r ? (cambiano ? `<b>${pl(cambiano, 'riga', 'righe')} di ${esc(sigla(r.numero))}</b> nate dal modello ${cambiano === 1 ? 'cambia' : 'cambiano'} quantità: «⟳ Aggiorna il computo».` : 'Le quantità delle righe nate dal modello non cambiano.')
        : `${rif ? esc(sigla(rif.numero)) : 'Il computo'} è chiuso: ${pl(daAggiornare, 'riga nata dal modello cambierebbe', 'righe nate dal modello cambierebbero')}. Per aggiornarle serve una revisione nuova, come per i prezzi.`
      : 'Le righe del computo nate dal modello non cambiano.'}</p>`
  const azioni: { label: string; variant: 'ghost' | 'accent'; value: string }[] = [{ label: 'Chiudi', variant: 'ghost', value: '' }, { label: '✓ Viste', variant: 'ghost', value: 'viste' }]
  if (nuoviSenza.length) azioni.push({ label: 'Spunta i nuovi', variant: 'ghost', value: 'spunta' })
  if (nuoviSenza.length && r && regole().some(applicabile)) azioni.push({ label: 'Applica le regole ai nuovi…', variant: 'ghost', value: 'regole' })
  if (daAggiornare && r) azioni.push({ label: '⟳ Aggiorna il computo', variant: 'accent', value: 'aggiorna' })
  if (daAggiornare && !r && rif) azioni.push({ label: 'Nuova revisione…', variant: 'accent', value: 'revisione' })
  const v = await openModal({ title: 'Novità del modello', body, largo: true, actions: azioni })
  if (v === 'viste') { lvBimNovitaViste(); return }
  if (v === 'spunta') {
    vistaBim.sel.clear()
    for (const g of nuoviSenza) { const e = el.get(g); if (!e) continue; vistaBim.sel.add(`${g}|`); vistaBim.aperti.add(`el|${e.categoria}|${e.nome}`) }
    vistaBim.modo = 'elementi'
    toast(`${nuoviSenza.length} nuovi spuntati: «＋ Assegna una voce…»`); render(); return
  }
  if (v === 'regole') { await lvBimApplicaRegole(nuoviSenza); return }
  if (v === 'aggiorna') { lvBimAggiorna(); return }
  if (v === 'revisione' && rif) {
    const id = await lvNuovoComputo(rif.id)
    if (id && revAperta()?.id === id) lvBimAggiorna()
  }
}

/** Le novità dell'ultima lettura sono state viste: il riquadro sparisce (alla prossima lettura si confronta di nuovo). */
export function lvBimNovitaViste(): void {
  if (!L.bimNovita) return
  aggiorna((l): Lavoro => { const { bimNovita: _n, ...resto } = l; return resto }, 'Novità del modello segnate come viste') // eslint-disable-line @typescript-eslint/no-unused-vars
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
  try {
    const porta = await scegliArchicad()
    if (porta === null) return
    const leggi = async (c: string, p?: unknown): Promise<any> => { // eslint-disable-line @typescript-eslint/no-explicit-any
      const r = await ponteArchicad()!(c, p, porta)
      if (r.error) throw new Error(r.error)
      return r.result
    }
    toast('Lettura da Archicad…', 120_000)
    const t = performance.now()
    const info = await leggi('API.GetProductInfo').catch(() => null) as { version?: number } | null
    const m = await leggiArchicad(leggi, `Archicad${info?.version ? ' ' + info.version : ''}`)
    if (!m.elementi.length) throw new Error('Nel progetto aperto non ci sono elementi da computo')
    portaDi.set(m.letto, porta)
    impostaModello(m, performance.now() - t)
  } catch (e) { toast((e as Error).message || String(e), 6000) }
}

/** Spunta gli elementi selezionati adesso in Archicad (e mostra la vista per elementi). */
export async function lvBimSelezioneArchicad(): Promise<void> {
  const m = L.bim; if (!m) return
  try {
    // Archicad risponde { elements: [...] } (la documentazione dice selectedElements: si accettano tutte e due)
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
 * (l'interfaccia di Archicad, 29 e 30, non sa selezionarli né evidenziarli).
 */
export async function lvBimMostraInArchicad(silenzioso = false, nessuno = false): Promise<void> {
  const m = L.bim; if (!m) return
  const scelti = nessuno ? new Set<string>() : new Set([...vistaBim.sel].map((k) => k.split('|')[0]!))
  clearTimeout(_inAssT); _inAss = firmaScelti(scelti)
  try {
    const es = await scriviArchicad(silenzioso ? chiamaZitto : chiama, m.elementi.map((e) => ({ guid: e.guid, inAssegnazione: scelti.has(e.guid) })))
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
    if (document.querySelector('.ehb-modal')) { scriviDopo(); return } // prima si finisce la finestra aperta
    void scriviVoci().then((x) => {
      if (!x) return
      const { es, dati } = x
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
  const { righe, senzaValore, motivi } = righeDaModello(m, rifs, me.id, { k, ...(val.nota ? { nota: val.nota } : {}), ...(sc.soglia !== undefined ? { soglia: sc.soglia } : {}) })
  if (!righe.length) { toast(motivi.length ? `Vuoto per pieno non calcolabile. ${perche(motivi)}` : 'Nessuna quantità da leggere per la scelta', 9000); return }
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
  }, `${art.codice || 'Voce'} in ${sigla(r.numero)}: ${righe.length} righe, ${tot.toLocaleString('it-IT', { maximumFractionDigits: 2 })} ${k === 1 ? me.dim : art.um || ''}${senzaValore.length ? ` · ${senzaValore.length} senza quantità nel modello, non misurati${motivi.length ? ` (${perche(motivi)})` : ''}` : ''}`)
  // le spunte si tolgono (se l'opzione è attiva): la voce dopo si dà a una scelta nuova, non a quella di prima
  if (ok && vistaBim.togliDopo) { vistaBim.sel.clear(); vistaBim.d3.isola = false; render() }
  scriviDopo()
}

/** I motivi per cui il vuoto per pieno non si è potuto fare: i primi tre, e quanti altri. */
const perche = (motivi: string[]): string => motivi.slice(0, 3).join('; ') + (motivi.length > 3 ? `; e altri ${motivi.length - 3}` : '')

export interface SceltaMisura { metodo: string; k: number; nota: string; soglia?: number }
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
  let val = { m1: p1 || (stessa[0] ?? tutti[0])!.id, m2: p2, m3: p3, k: prima && prima.k !== 1 ? String(prima.k).replace('.', ',') : '1', nota: prima?.nota ?? '', soglia: prima?.soglia === undefined ? '' : String(prima.soglia).replace('.', ',') }
  const vpp = conAperture(m, rifs)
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
      ${vpp ? `${campo('soglia', 'Vuoto per pieno: deduci solo le aperture oltre (m²)', val.soglia, 'inputmode="decimal" placeholder="vuoto = superficie netta"')}
      <p class="lv-nota">Con una soglia la superficie è quella lorda, e ogni apertura più grande della soglia ha la sua riga «a dedurre»; una pari alla soglia non si deduce.</p>` : ''}
      <p class="lv-nota">«Aggiorna dal modello» rilegge le quantità del modello; il correttivo resta, nella riga e nel modello.</p>`, conferma)
    if (!v) return null
    val = { m1: v.m1 ?? val.m1, m2: v.m2 ?? '', m3: v.m3 ?? '', k: v.k ?? '1', nota: (v.nota ?? '').trim(), soglia: (v.soglia ?? '').trim() }
    const id = [val.m1, val.m2, val.m3].filter(Boolean).join('*')
    const me = metodo(id)
    if (!me) { toast('Questa moltiplicazione non si può fare: il numero di pezzi va da solo, una quantità non si ripete, e il prodotto arriva al più ai m³', 7000); continue }
    const numero = (x: string): number => { const t = x.replace(/\s/g, ''); return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t) }
    const k = val.k.trim() === '' ? 1 : numero(val.k)
    if (!Number.isFinite(k) || k === 0) { toast('Il correttivo è un numero diverso da zero (es. 100 o 0,85)', 6000); continue }
    if (dimArt && me.dim !== dimArt && k === 1) {
      toast(`L'articolo è in ${art.um}, la misura scelta in ${me.dim}: serve un correttivo che passi dall'una all'altra`, 7000); continue
    }
    const soglia = val.soglia ? sogliaValida(numero(val.soglia)) : undefined
    if (val.soglia && soglia === undefined) { toast('La soglia è un numero di m², da zero in su (es. 2 o 2,5)', 6000); continue }
    if (soglia !== undefined && parteVuotoPerPieno(me.id) < 0) { toast('Il vuoto per pieno vale per «Superficie» e «Superficie dello strato»: scegli una di queste, o togli la soglia', 8000); continue }
    return { metodo: me.id, k, nota: val.nota, ...(soglia !== undefined ? { soglia } : {}) }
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
    requestAnimationFrame(() => vaiAllaRiga(id))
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
      const prima: SceltaMisura = { metodo: metodi[0]!, k: k.length === 1 ? k[0]! : 1, nota: righe.find((x) => x.bim?.nota)?.bim?.nota ?? '', ...(righe[0]!.bim!.soglia !== undefined ? { soglia: righe[0]!.bim!.soglia } : {}) }
      const sc = await chiediMisura(m, rifsDi(righe), art, `${codice} — cambia la misura`, 'Rifai le righe', prima)
      if (!sc) return
      // le righe nuove si preparano prima: il messaggio dice quante sono
      const piano = tocchi.map((t) => ({ t, nuove: righeDaModello(m, rifsDi(t.righe), sc.metodo, { k: sc.k, ...(sc.nota ? { nota: sc.nota } : {}), ...(sc.soglia !== undefined ? { soglia: sc.soglia } : {}) }) }))
      const motivi = piano.flatMap((p) => p.nuove.motivi)
      if (motivi.length && !piano.some((p) => p.nuove.righe.length)) { toast(`Vuoto per pieno non calcolabile, le righe restano com'erano. ${perche(motivi)}`, 9000); return }
      const n = piano.reduce((x, p) => x + p.nuove.righe.length, 0), senza = piano.reduce((x, p) => x + p.nuove.senzaValore.length, 0)
      aggiorna((l) => piano.reduce((x, { t, nuove }) => {
        const v = revisione(x, r.id).voci.find((y) => y.id === t.v.id)!
        const i = v.misure.findIndex((y) => y.bim && ks.has(chiaveRiga(y)))
        const resto = v.misure.filter((y) => !(y.bim && ks.has(chiaveRiga(y))))
        return modificaVoce(x, r.id, v.id, { misure: [...resto.slice(0, i), ...nuove.righe, ...resto.slice(i)] })
      }, l), `${codice}: ${n} righe rifatte${senza ? ` · ${senza} senza quantità nel modello, tolte${motivi.length ? ` (${perche(motivi)})` : ''}` : ''}`)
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

/* Le voci che questo computo ha, o ha avuto da quando è aperto: toglierne una la toglie anche dal modello. */
const chiaveComputo = (): string => `${lettura()}|${revisioneDiRiferimento()?.id ?? ''}`
const vociNote = new Set<string>()
let _noteDi = ''
function ricordaVoci(mis: Map<string, Set<string>>): void {
  const k = chiaveComputo()
  if (k !== _noteDi) { vociNote.clear(); _noteDi = k }
  for (const [g, codici] of mis) for (const c of codici) vociNote.add(`${g}|${c}`)
}
/** Che fare delle voci che stanno solo nel modello: si chiede una volta per computo e per lettura. */
const deciseVoci = new Map<string, 'conserva' | 'togli'>()

async function chiediVociNelModello(altre: Map<string, AssegnazioneBim[]>): Promise<'riprendi' | 'conserva' | 'togli' | null> {
  const codici = [...new Set([...altre.values()].flat().map((a) => a.codice))].sort((a, b) => a.localeCompare(b, 'it', { numeric: true }))
  const r = revisioneDiRiferimento()
  const v = await openModal({
    title: 'Il modello ha già delle voci',
    body: Object.assign(document.createElement('div'), { className: 'lv-form', innerHTML: `
      <p>In Archicad <b>${altre.size} ${altre.size === 1 ? 'elemento porta' : 'elementi portano'}</b> voci che ${esc(r ? sigla(r.numero) : 'il computo')} non ha: ${esc(codici.slice(0, 8).join(', '))}${codici.length > 8 ? ` e altre ${codici.length - 8}` : ''}.</p>
      <ul class="lv-bim-lista">
        ${revAperta() ? '<li><b>Riprendile</b>: entrano nel computo, con le quantità lette adesso.</li>' : ''}
        <li><b>Lasciale</b>: restano nel modello, accanto a quelle di questo computo.</li>
        <li><b>Toglile</b>: nel modello resta solo quello che c'è in questo computo. Da Quadra non si torna indietro.</li>
      </ul>` }),
    actions: [
      { label: 'Non scrivere', variant: 'ghost', value: '' },
      { label: 'Toglile', variant: 'ghost', value: 'togli' },
      { label: 'Lasciale', variant: revAperta() ? 'ghost' : 'accent', value: 'conserva' },
      ...(revAperta() ? [{ label: 'Riprendile…', variant: 'accent' as const, value: 'riprendi' }] : []),
    ],
  })
  return v === 'riprendi' || v === 'conserva' || v === 'togli' ? v : null
}

/**
 * SCRIVE LE VOCI IN ARCHICAD, senza cancellarne di nascosto: prima rilegge quelle che ci
 * sono, e se il computo non le ha mai avute chiede che cosa farne. null: non si è scritto.
 */
let _scrivendo = false
async function scriviVoci(): Promise<{ es: EsitoScrittura; dati: Map<string, DatiIfcElemento>; conservati: number } | null> {
  const m = L.bim; if (!m) return null
  if (_scrivendo) { scriviDopo(); return null }
  _scrivendo = true
  try {
    const k = chiaveComputo()
    const nel = await leggiAssegnazioniArchicad(chiama, m.elementi.map((e) => e.guid))
    if (k !== chiaveComputo()) return null
    ricordaVoci(misurati())
    const altre = vociSoloNelModello(m.elementi, nel, misurati(), vociNote)
    let che = altre.size ? deciseVoci.get(k) : 'togli'
    if (!che) {
      const v = await chiediVociNelModello(altre)
      if (k !== chiaveComputo()) return null
      if (!v) { toast('In Archicad non è stato scritto niente: si richiede al prossimo cambio', 6000); return null }
      che = v === 'togli' ? 'togli' : 'conserva' // quel che non si riprende (codici che nessun prezzario ha) resta nel modello
      deciseVoci.set(k, che)
      if (v === 'riprendi') {
        aggiorna((l) => (l.bim ? { ...l, bim: { ...l.bim, elementi: l.bim.elementi.map((e) => {
          const { assegnazioni: _a, ...resto } = e // eslint-disable-line @typescript-eslint/no-unused-vars
          return nel.has(e.guid) ? { ...resto, assegnazioni: nel.get(e.guid)! } : resto
        }) } } : l))
        await lvBimRiprendi()
        scriviDopo()
        return null
      }
    }
    const dati = datiPerElemento()
    if (che === 'conserva') {
      for (const [g, l] of altre) {
        const suo = dati.get(g)
        // un elemento che il computo non misura resta com'è, stato compreso
        if (suo?.assegnazioni.length) dati.set(g, { ...suo, assegnazioni: [...suo.assegnazioni, ...l] }); else dati.delete(g)
      }
    }
    const es = await scriviArchicad(chiama, [...dati].map(([guid, d]) => ({ guid, ...d })))
    return { es, dati, conservati: che === 'conserva' ? altre.size : 0 }
  } finally { _scrivendo = false }
}

/** Scrive in Archicad, per tutti gli elementi del modello, le voci assegnate e lo stato. */
export async function lvBimScriviArchicad(): Promise<void> {
  const m = L.bim; if (!m) return
  toast('Scrittura in Archicad…', 120_000)
  try {
    const x = await scriviVoci()
    if (!x) return
    const { es, dati, conservati } = x
    const conVoci = [...dati.values()].filter((d) => d.assegnazioni.length).length
    const fatto = `In Archicad: ${es.scritti} elementi aggiornati, ${conVoci} con voci${conservati ? ` · su ${conservati} restano anche le voci di prima` : ''}`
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
  await portaNelComputo(gruppi, 'Riprendi le voci dal modello', `Il modello porta voci assegnate che ${sigla(r.numero)} non ha: le righe di misura si aggiungono, con le quantità lette adesso.`, 'Riprendi')
}

/**
 * I GRUPPI DI RIGHE (codice, misura, correttivo, elementi) DIVENTANO VOCI del
 * computo aperto, dopo un'anteprima: per «Riprendi le voci dal modello» e per
 * le regole. Ogni articolo si cerca per codice nell'elenco della revisione; i
 * codici che l'elenco non ha si cercano nei PREZZARI di Quadra (prima quelli
 * già usati nel lavoro) e, confermando, entrano nell'elenco con il prezzo del
 * prezzario. Le righe si aggiungono alla voce di quell'articolo già misurata
 * dal modello con lo stesso metodo, o a una voce nuova. I codici che non sono
 * in nessun prezzario si elencano e restano fuori (niente prezzi inventati).
 * `prima` va in testa all'anteprima (HTML già pronto).
 */
async function portaNelComputo(gruppi: DaRiprendere[], titolo: string, intro: string, conferma: string, prima = ''): Promise<boolean> {
  const m = L.bim; const r = revAperta()
  if (!m || !r) return false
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
  const riga = (g: DaRiprendere): string => `<li><b>${esc(g.codice)}</b> · ${esc(metodo(g.metodo)?.etichetta ?? g.metodo)}${g.k ? ` × ${g.k.toLocaleString('it-IT')}` : ''}${g.nota ? ` (${esc(g.nota)})` : ''}${g.soglia !== undefined ? ` · vuoto per pieno, aperture oltre ${g.soglia.toLocaleString('it-IT')} m²` : ''} · ${g.rifs.length} ${g.rifs.every((x) => x.strato) ? (g.rifs.length === 1 ? 'strato' : 'strati') : g.rifs.length === 1 ? 'elemento' : 'elementi'}</li>`
  const portati = [...new Set(daPrezzario.map((g) => g.codice))].map((c) => ({ c, t: trovati.get(c)! }))
  const prezzo = (x: number | null | undefined): string => (x == null || !Number.isFinite(x) ? '—' : `€ ${x.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
  const ok = await openModal({
    title: titolo, largo: true,
    body: Object.assign(document.createElement('div'), { className: 'lv-form', innerHTML: `
      <p class="lv-nota">${esc(intro)}</p>${prima}
      ${si.length ? `<p class="lv-nota">Già nell'elenco prezzi:</p><ul class="lv-bim-lista">${si.map(riga).join('')}</ul>` : ''}
      ${portati.length ? `<p class="lv-nota">Non sono nell'elenco prezzi, ma sono nei prezzari: entrano nell'elenco con il prezzo del prezzario.</p>
        <ul class="lv-bim-lista">${portati.map(({ c, t }) => `<li><b>${esc(c)}</b> · ${esc(t.prezzario.nome)} · ${esc(t.riga.um || '—')} · ${prezzo(t.riga.prezzo)} · ${esc((t.riga.desc_short || t.riga.declaratoria || '').trim().slice(0, 80))}</li>`).join('')}</ul>
        <ul class="lv-bim-lista">${daPrezzario.map(riga).join('')}</ul>` : ''}
      ${no.length ? `<p class="lv-nota">Non sono né nell'elenco prezzi di ${esc(sigla(r.numero))} né nei prezzari di Quadra (prezzi personali?): restano fuori finché non li porti nell'elenco.</p><ul class="lv-bim-lista">${no.map(riga).join('')}</ul>` : ''}` }),
    actions: [{ label: 'Annulla', variant: 'ghost', value: false },
      ...(si.length || portati.length ? [{ label: portati.length ? `Porta ${portati.length === 1 ? 'l\'articolo' : `i ${portati.length} articoli`} e ${conferma.toLowerCase()}` : conferma, variant: 'accent' as const, value: true }] : [])],
  })
  if (ok !== true) return false
  const daFare = [...si, ...daPrezzario]
  // le righe si preparano prima: il messaggio dice quante sono
  const piano = daFare.map((g) => ({ codice: g.codice, metodo: g.metodo, k: g.k ?? 1, soglia: g.soglia, rr: righeDaModello(m, g.rifs, g.metodo, { ...(g.k ? { k: g.k } : {}), ...(g.nota ? { nota: g.nota } : {}), ...(g.soglia !== undefined ? { soglia: g.soglia } : {}) }).righe })).filter((x) => x.rr.length)
  const righe = piano.reduce((t, x) => t + x.rr.length, 0)
  // le voci nuove: per articolo, metodo e correttivo che il computo non misura ancora così
  const nuove = new Set(piano.filter((p) => {
    const a = r.articoli.find((y) => y.codice.trim() === p.codice.trim())
    return !a || !r.voci.some((y) => y.articolo === a.id && y.misure.some((z) => z.bim?.metodo === p.metodo && correttivoRiga(z) === p.k && z.bim.soglia === p.soglia))
  }).map((p) => `${p.codice}|${p.metodo}|${p.k}|${p.soglia ?? ''}`)).size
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
      const v = rv.voci.find((y) => y.articolo === a.id && y.misure.some((z) => z.bim?.metodo === p.metodo && correttivoRiga(z) === p.k && z.bim.soglia === p.soglia))
      if (v) x = modificaVoce(x, r.id, v.id, { misure: [...v.misure, ...p.rr] })
      else { const n = aggiungiVoce(x, r.id, { articolo: a.id }); x = modificaVoce(n.lavoro, r.id, n.id, { misure: p.rr }) }
    }
    return x
  }, `${righe === 1 ? '1 riga' : `${righe} righe`} di misura dal modello${nuove ? `, ${nuove === 1 ? '1 voce nuova' : `${nuove} voci nuove`}` : ''}${portati.length ? ` · ${portati.length === 1 ? '1 articolo portato' : `${portati.length} articoli portati`} dai prezzari nell'elenco` : ''}${no.length ? ` · ${no.length === 1 ? '1 codice non trovato' : `${no.length} codici non trovati`}` : ''}`)
  scriviDopo()
  return true
}


/* ── Le regole del modello ─────────────────────────────────────────────── */

export function lvBimRegole(): void { vistaBim.regole = !vistaBim.regole; render() }

type LibXlsx = {
  read: (d: Uint8Array, o: Record<string, unknown>) => { SheetNames: string[]; Sheets: Record<string, unknown> }
  write: (wb: unknown, o: Record<string, unknown>) => ArrayBuffer
  utils: { sheet_to_json: (ws: unknown, o: Record<string, unknown>) => unknown[][]; aoa_to_sheet: (a: unknown[][]) => unknown; book_new: () => unknown; book_append_sheet: (wb: unknown, ws: unknown, n: string) => void }
}
async function xlsx(): Promise<LibXlsx> { await loadXLSX(); return (window as unknown as { XLSX: LibXlsx }).XLSX }

/** Le regole in uso: quelle del lavoro o, se non ne ha mai avute, quelle della libreria dello studio. */
const regole = (): RegolaBim[] => regoleInUso(L.regoleBim).regole
const conRegole = (rr: RegolaBim[], msg: string): void => { aggiorna((l): Lavoro => ({ ...l, regoleBim: rr }), msg) }

/**
 * IMPORTA LA MATRICE: il file Excel delle regole (il foglio «Matrice_Regole» di
 * Dedalo, o il primo che ha le colonne giuste). Se il lavoro ha già regole si
 * sceglie se sostituirle o aggiungere; le regole uguali non si ripetono.
 */
export function lvBimRegoleImporta(): void {
  const inp = document.createElement('input')
  inp.type = 'file'; inp.accept = '.xlsx,.xls,.ods'
  inp.onchange = async (): Promise<void> => {
    const f = inp.files?.[0]; if (!f) return
    try {
      const X = await xlsx()
      const wb = X.read(new Uint8Array(await f.arrayBuffer()), { type: 'array' })
      const fogli = [...wb.SheetNames].sort((a, b) => Number(b === 'Matrice_Regole') - Number(a === 'Matrice_Regole'))
      let es: ReturnType<typeof regoleDaMatrice> | null = null; let errore = ''
      for (const n of fogli) {
        try { es = regoleDaMatrice(X.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: true })); break } catch (e) { errore ||= (e as Error).message }
      }
      if (!es) throw new Error(errore || 'Nel file non c\'è una matrice delle regole')
      if (!es.regole.length) { toast('Nella matrice non ci sono regole con un codice', 6000); return }
      const prima = regole()
      let modo: unknown = 'sostituisci'
      if (prima.length) {
        modo = await openModal({
          title: 'Importa la matrice delle regole',
          message: `Il lavoro ha già ${prima.length} regole. ${f.name}: ${es.regole.length} regole.`,
          actions: [{ label: 'Annulla', variant: 'ghost', value: undefined }, { label: 'Aggiungi', variant: 'ghost', value: 'aggiungi' }, { label: 'Sostituisci', variant: 'accent', value: 'sostituisci' }],
        })
        if (!modo) return
      }
      const giaQui = new Set(modo === 'aggiungi' ? prima.map(chiaveRegola) : [])
      const nuove = es.regole.filter((r) => !giaQui.has(chiaveRegola(r)))
      const tutte = modo === 'aggiungi' ? unisciRegole(prima, nuove).regole : nuove
      const daSistemare = nuove.filter((r) => !applicabile(r)).length
      vistaBim.regole = true
      conRegole(tutte, `${f.name}: ${nuove.length} regole${modo === 'aggiungi' ? ' aggiunte' : ''}${es.senzaCodice ? ` · ${es.senzaCodice} righe senza codice saltate` : ''}${es.doppie + (es.regole.length - nuove.length) ? ` · ${es.doppie + es.regole.length - nuove.length} doppie` : ''}${es.scartate.length ? ` · ${es.scartate.length} righe non capite (${es.scartate.slice(0, 3).map((x) => `riga ${x.riga}: ${x.motivo}`).join('; ')})` : ''}${daSistemare ? ` · ⚠ ${daSistemare} da sistemare` : ''}`)
    } catch (e) { toast((e as Error).message || String(e), 8000) }
  }
  inp.click()
}

/** ESPORTA LA MATRICE: le regole in Excel, nel formato di Dedalo (si rileggono qui e in Dedalo). */
export async function lvBimRegoleEsporta(): Promise<void> {
  const rr = regole(); if (!rr.length) return
  await esportaMatrice(rr, 'Matrice_Regole')
}
async function esportaMatrice(rr: RegolaBim[], prefisso: string): Promise<void> {
  try {
    const X = await xlsx()
    const wb = X.utils.book_new()
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(matriceDaRegole(rr)), 'Matrice_Regole')
    salvaFile(`${prefisso} - ${(L.dati?.oggetto || L.bim?.nome || 'lavoro').toString().slice(0, 60).replace(/[\\/:*?"<>|]/g, '-')}.xlsx`, new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' })), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  } catch (e) { toast((e as Error).message || String(e), 8000) }
}

/* ── Le EP mancanti ─────────────────────────────────────────────────────── */

const MOTIVO: Record<MotivoScoperto, string> = { regola: 'nessuna regola', valore: 'la regola non trova la sua quantità', conflitto: 'regole in conflitto' }
/** Che cosa c'è in un gruppo, detto in breve: «Muri ×8 · Piano Terra, Piano Primo». */
const cosaGruppo = (g: DaCompletare): string =>
  `${g.categorie.map((c) => NOME_CATEGORIA[c]).join(', ')} ×${g.elementi}${g.regola.ambito === 'materiale' ? ` (${g.rifs.length} strati)` : ''} · ${g.piani.join(', ')}`

/**
 * SENZA VOCE (le «EP mancanti» di Dedalo): gli strati e gli elementi che il
 * computo non misura e che le regole non computano né escludono, in gruppi,
 * ognuno con la regola che li prenderebbe (senza codice). Si spuntano nella
 * vista per assegnarli a mano, si aggiungono alle regole da completare, o si
 * esporta la matrice con le righe da completare in Excel (come «da AC» di Dedalo).
 */
export async function lvBimSenzaVoce(): Promise<void> {
  const m = L.bim; if (!m) return
  const rr = regole()
  const es = applicaRegole(m, rr, misurati(), { soloSenzaVoci: true })
  const gg = daCompletare(m, es.scoperti)
  if (!gg.length) {
    toast(es.assegnati ? `Tutto è computato o preso dalle regole: ${es.assegnati} strati ed elementi aspettano «▶ Applica al modello…»` : 'Niente senza voce: il computo misura (o le regole escludono) tutto il modello', 6000)
    return
  }
  const n = es.scoperti.length
  const body = document.createElement('div')
  body.className = 'lv-form'
  body.innerHTML = `<p class="lv-nota"><b>${n} ${n === 1 ? 'strato o elemento' : 'strati ed elementi'}</b> che il computo non misura e che le regole non computano né escludono, in ${gg.length} gruppi. Per ogni gruppo c'è la regola che li prende tutti: manca il codice dell'articolo.${es.assegnati ? ` Altri ${es.assegnati} li computano già le regole: «▶ Applica al modello…».` : ''}</p>
    <div class="lv-bim-regole-tab"><table class="lv-ct-tab lv-bim-prop"><thead><tr><th><input type="checkbox" data-tutti aria-label="Tutti"></th><th>Ambito</th><th>Classificazione</th><th>Parole chiave</th><th>Stato</th><th>Che cosa</th><th>Perché</th></tr></thead><tbody>
    ${gg.map((g, i) => `<tr><td><input type="checkbox" data-i="${i}" aria-label="Scegli"></td><td>${esc(NOME_AMBITO[g.regola.ambito])}</td><td>${esc(g.regola.classificazione ?? '')}</td><td>${esc(g.regola.parole)}</td><td>${esc(g.regola.stato || 'tutti')}</td><td>${esc(cosaGruppo(g))}</td><td>${esc(MOTIVO[g.motivo])}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="lv-nota">Con quelli scelti: <b>Spunta</b> li sceglie nella vista, per una voce a mano; <b>Alle regole</b> le aggiunge alle regole, da completare con ✎ (il codice e la misura). <b>Matrice da completare</b> esporta in Excel le regole e, sotto, una riga per gruppo senza codice: si completa nel foglio e si reimporta con «Aggiungi».</p>`
  const scelti = new Set<number>()
  body.addEventListener('change', (ev) => {
    const t = ev.target as HTMLInputElement
    if (t.dataset.tutti !== undefined) { body.querySelectorAll<HTMLInputElement>('input[data-i]').forEach((x) => { x.checked = t.checked; if (t.checked) scelti.add(Number(x.dataset.i)); else scelti.delete(Number(x.dataset.i)) }); return }
    const i = Number(t.dataset.i); if (t.checked) scelti.add(i); else scelti.delete(i)
  })
  const v = await openModal({ title: 'Senza voce', body, largo: true, actions: [
    { label: 'Chiudi', variant: 'ghost', value: '' },
    { label: '⇧ Matrice da completare…', variant: 'ghost', value: 'matrice' },
    { label: 'Spunta', variant: 'ghost', value: 'spunta' },
    { label: '＋ Alle regole', variant: 'accent', value: 'regole' },
  ] })
  const sc = [...scelti].sort((a, b) => a - b).map((i) => gg[i]!)
  const conNota = (g: DaCompletare): RegolaBim => ({ ...g.regola, note: `da completare: ${cosaGruppo(g)}` })
  if (v === 'matrice') { await esportaMatrice([...rr, ...gg.map(conNota)], 'Matrice_Regole da completare'); return }
  if ((v === 'spunta' || v === 'regole') && !sc.length) { toast('Scegli almeno un gruppo (la casella a sinistra)'); return }
  if (v === 'spunta') {
    vistaBim.sel.clear()
    for (const g of sc) for (const r of g.rifs) vistaBim.sel.add(`${r.guid}|${r.strato ?? ''}`)
    vistaBim.modo = sc.every((g) => g.regola.ambito === 'materiale') ? 'materiali' : 'elementi'
    toast(`${vistaBim.sel.size} spuntati: «＋ Assegna una voce…»`); render(); return
  }
  if (v === 'regole') {
    const u = unisciRegole(rr, sc.map(conNota))
    vistaBim.regole = true
    conRegole(u.regole, `${u.aggiunte} regole da completare aggiunte: ✎ per il codice e la misura`)
  }
}

/**
 * NELLA LIBRERIA: le regole di questo lavoro diventano quelle dello studio, per
 * ogni lavoro che non ne ha di sue. Se la libreria ne ha già, si sceglie se
 * aggiungere (le uguali non si ripetono) o sostituire.
 */
export async function lvBimRegoleInLibreria(): Promise<void> {
  const rr = regole(); if (!rr.length) return
  const studio = leggiRegoleStudio()
  let modo: unknown = 'sostituisci'
  if (studio.length) {
    modo = await openModal({
      title: 'Regole nella libreria dello studio',
      message: `La libreria ha già ${studio.length} regole; questo lavoro ne ha ${rr.length}. Aggiungendo, le regole uguali non si ripetono; sostituendo, la libreria diventa uguale a questo lavoro. I lavori che hanno regole loro non cambiano.`,
      actions: [{ label: 'Annulla', variant: 'ghost', value: undefined }, { label: 'Aggiungi', variant: 'ghost', value: 'aggiungi' }, { label: 'Sostituisci', variant: 'accent', value: 'sostituisci' }],
    })
    if (!modo) return
  }
  const u = modo === 'aggiungi' ? unisciRegole(studio, rr) : { regole: rr, aggiunte: rr.length }
  if (!scriviRegoleStudio(u.regole)) { toast('Non riesco a salvare la libreria su questo dispositivo', 6000); return }
  toast(modo === 'aggiungi' ? `Libreria dello studio: ${u.aggiunte} regole aggiunte (${u.regole.length} in tutto)` : `Libreria dello studio: ${u.regole.length} regole. Valgono per ogni lavoro che non ha regole sue`, 6000)
  render()
}

/** DALLA LIBRERIA: le regole dello studio entrano nel lavoro (aggiunte o al posto delle sue). */
export async function lvBimRegoleDallaLibreria(): Promise<void> {
  const studio = leggiRegoleStudio()
  if (!studio.length) { toast('La libreria non ha regole: importa una matrice e «★ Nella libreria»'); return }
  const prima = L.regoleBim ?? []
  let modo: unknown = 'sostituisci'
  if (prima.length) {
    modo = await openModal({
      title: 'Regole dalla libreria dello studio',
      message: `Il lavoro ha ${prima.length} regole sue; la libreria ne ha ${studio.length}.`,
      actions: [{ label: 'Annulla', variant: 'ghost', value: undefined }, { label: 'Aggiungi', variant: 'ghost', value: 'aggiungi' }, { label: 'Sostituisci', variant: 'accent', value: 'sostituisci' }],
    })
    if (!modo) return
  }
  const u = modo === 'aggiungi' ? unisciRegole(prima, studio) : { regole: studio, aggiunte: studio.length }
  vistaBim.regole = true
  conRegole(u.regole, `Dalla libreria: ${u.aggiunte} regole${modo === 'aggiungi' ? ' aggiunte' : ''}`)
}

export async function lvBimRegoleVia(): Promise<void> {
  const n = regole().length; if (!n) return
  const ok = await openModal({ title: 'Togli tutte le regole', message: L.regoleBim === undefined ? `Questo lavoro non userà le ${n} regole della libreria dello studio (la libreria non cambia, e il computo neppure). Si riprendono con «Dalla libreria».` : `Le ${n} regole escono da questo lavoro (il computo non cambia). Se servono ancora, esportale prima o mettile nella libreria.`, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Togli', variant: 'accent', value: true }] })
  if (ok === true) conRegole([], `${n} regole tolte`)
}

export function lvBimRegolaTogli(id: string): void {
  const r = regole().find((x) => x.id === id); if (!r) return
  conRegole(regole().filter((x) => x.id !== id), `Regola tolta: ${r.codice} · ${r.parole || r.classificazione || ''}`)
}

/** Le misure che una regola può usare: SUPERFICIE_ELEMENTO e quelle di Quadra adatte all'ambito (più quella che ha già). */
function misureRegola(ambito: AmbitoRegola, attuale: string): [string, string][] {
  const l: [string, string][] = ambito === 'materiale'
    ? METODI.filter((x) => x.ambito === 'strato').map((x) => [x.id, `${x.etichetta} (${x.dim})`])
    : [[SUPERFICIE_ELEMENTO, etichettaMetodo(SUPERFICIE_ELEMENTO)], ...METODI.filter((x) => x.ambito === 'elemento' || ambito === 'struttura').map((x): [string, string] => [x.id, `${x.etichetta} (${x.dim})`])]
  if (attuale && !l.some(([x]) => x === attuale)) l.unshift([attuale, etichettaMetodo(attuale)])
  return [['', '— da scegliere'], ...l]
}

/** MODIFICA UNA REGOLA: ambito, parole, classificazione, stato, codice, misura, correttivo. Sistemata la misura, il problema sparisce. */
export async function lvBimRegolaModifica(id: string): Promise<void> {
  const r = regole().find((x) => x.id === id); if (!r) return
  const amb = Object.entries(NOME_AMBITO) as [AmbitoRegola, string][]
  const v = await finestra(`Regola · ${r.codice}`, `
    ${r.problema ? `<p class="lv-nota lv-bim-avvisi">⚠ ${esc(r.problema)}</p>` : ''}
    ${sceltaHtml('ambito', 'Ambito', amb, r.ambito)}
    ${campo('parole', 'Parole chiave (parole intere; «|» fra più frasi, tutte richieste)', r.parole)}
    ${campo('classificazione', 'Classificazione (vuota = qualsiasi)', r.classificazione ?? '')}
    ${sceltaHtml('stato', 'Stato di ristrutturazione', [['', 'tutti'], ['Nuovo', 'Nuovo'], ['Esistente', 'Esistente'], ['Da demolire', 'Da demolire']], r.stato ?? '')}
    ${campo('codice', `Codice dell'articolo («${ESCLUSO}» = escluso dal computo)`, r.codice)}
    ${sceltaHtml('metodo', 'Misura', misureRegola(r.ambito, r.metodo), r.metodo)}
    ${campo('k', 'Correttivo (moltiplica)', r.k && r.k !== 1 ? String(r.k).replace('.', ',') : '1', 'inputmode="decimal"')}
    <p class="lv-nota">Cambiando l'ambito, controlla la misura: gli strati si misurano con le misure di strato.</p>`, 'Salva')
  if (!v) return
  const t = (v.k ?? '1').trim().replace(/\s/g, '')
  const k = t === '' ? 1 : Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
  if (!Number.isFinite(k) || k === 0) { toast('Il correttivo è un numero diverso da zero (es. 100 o 0,85)', 6000); return }
  const codice = (v.codice ?? '').trim()
  if (!codice) { toast('Serve il codice dell\'articolo (o NC per escludere)', 6000); return }
  if (!(v.parole ?? '').trim() && !(v.classificazione ?? '').trim()) { toast('Servono parole chiave o una classificazione', 6000); return }
  const ambito = (v.ambito as AmbitoRegola) || r.ambito
  const met = v.metodo ?? ''
  const strato = !!met && METODI.find((x) => x.id === met)?.ambito === 'strato'
  if (met && ambito === 'materiale' && !strato) { toast('Una regola degli strati misura lo strato (superficie, volume o spessore)', 6000); return }
  const { problema: _p, origine: _o, k: _k, stato: _s, classificazione: _c, ...resto } = r // eslint-disable-line @typescript-eslint/no-unused-vars
  const nuova: RegolaBim = {
    ...resto, ambito, parole: (v.parole ?? '').trim(), codice, metodo: met,
    ...((v.classificazione ?? '').trim() ? { classificazione: v.classificazione!.trim() } : {}),
    ...(statoRegola(v.stato) ? { stato: statoRegola(v.stato) } : {}),
    ...(k !== 1 ? { k } : {}),
    ...(!met && codice.toUpperCase() !== ESCLUSO ? { problema: 'manca la misura' } : {}),
  }
  conRegole(regole().map((x) => (x.id === id ? nuova : x)), `Regola ${codice} salvata`)
}

/**
 * APPLICA LE REGOLE AL MODELLO: prima l'anteprima (che cosa nasce, che cosa
 * è escluso, i conflitti, che cosa resta senza regola), con le opzioni; poi i
 * gruppi diventano voci come per «Riprendi» (articoli dall'elenco o dai
 * prezzari, mai prezzi inventati).
 */
/** `soloGuid`: solo questi elementi (per esempio i nuovi dell'ultima lettura). */
export async function lvBimApplicaRegole(soloGuid?: string[]): Promise<void> {
  const m = L.bim; const r = revAperta()
  if (!m) { toast('Prima leggi il modello: un file IFC o Archicad'); return }
  if (!r) { toast('Per applicare le regole serve un computo in lavorazione (o una perizia in bozza)'); return }
  const rr = regole(); if (!rr.length) return
  const filtri = filtriAttivi(vistaBim)
  const o = { soloSenzaVoci: true, inVista: false }
  const corpo = document.createElement('div')
  corpo.className = 'lv-form'
  const nAtt = rr.filter(applicabile).length
  corpo.innerHTML = `<p class="lv-nota">${nAtt} ${nAtt === 1 ? 'regola' : 'regole'} sul modello letto (${esc(m.nome)})${soloGuid ? (soloGuid.length === 1 ? ', solo sull\'elemento nuovo dell\'ultima lettura' : `, solo sui ${soloGuid.length} elementi nuovi dell'ultima lettura`) : ''}: nulla cambia finché non confermi.</p>
    <label class="lv-f lv-f--spunta"><input type="checkbox" name="soloSenzaVoci" checked><span>solo ciò che il computo non misura ancora (con nessuna voce)</span></label>
    <label class="lv-f lv-f--spunta"><input type="checkbox" name="inVista"${filtri ? '' : ' disabled'}><span>${filtri ? 'solo gli elementi in vista con i filtri di adesso' : 'solo gli elementi in vista (nessun filtro attivo)'}</span></label>
    <div class="lv-bim-anteprima"></div>`
  const prova = () => applicaRegole(m, rr, misurati(), { soloSenzaVoci: o.soloSenzaVoci, ...(o.inVista ? { filtro: filtroVista(vistaBim) } : {}), ...(soloGuid ? { soloGuid: new Set(soloGuid) } : {}) })
  const sintesi = (es: ReturnType<typeof prova>): string => {
    const righe = es.gruppi.reduce((t, g) => t + g.rifs.length, 0)
    const voci = new Set(es.gruppi.map((g) => g.codice)).size
    const parti = [
      es.esclusi ? `${es.esclusi} esclusi dal computo (NC)` : '',
      es.giaMisurati ? `${es.giaMisurati} già misurati, saltati` : '',
      es.senzaValore ? `${es.senzaValore} senza la quantità della regola nel modello` : '',
      es.senzaRegola ? `${es.senzaRegola} strati o elementi senza regola` : '',
    ].filter(Boolean)
    const conflitti = es.conflitti.length
      ? `<p class="lv-bim-avvisi">⚠ ${es.conflitti.length} ${es.conflitti.length === 1 ? 'conflitto' : 'conflitti'}, non assegnati (stessa voce e misura a pari merito, correttivi diversi): ${es.conflitti.slice(0, 4).map((c) => `${esc(c.cosa)} → ${esc(c.codice)}`).join('; ')}${es.conflitti.length > 4 ? '…' : ''}</p>` : ''
    return `${righe ? `<p><b>${righe} ${righe === 1 ? 'riga' : 'righe'} di misura</b> in ${voci} ${voci === 1 ? 'voce' : 'voci'}, per ${es.assegnati} ${es.assegnati === 1 ? 'strato o elemento' : 'strati ed elementi'}.</p>` : '<p class="lv-bim-avvisi">⚠ Nessuna riga da creare con queste opzioni.</p>'}
      ${parti.length ? `<p class="lv-nota">${parti.join(' · ')}</p>` : ''}${conflitti}`
  }
  const mostra = (): void => { corpo.querySelector('.lv-bim-anteprima')!.innerHTML = sintesi(prova()) }
  corpo.addEventListener('change', (ev) => { const t = ev.target as HTMLInputElement; (o as Record<string, boolean>)[t.name] = t.checked; mostra() })
  mostra()
  const ok = await openModal({ title: 'Applica le regole al modello', body: corpo, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Avanti…', variant: 'accent', value: true }] })
  if (ok !== true) return
  const es = prova()
  if (!es.gruppi.length) { toast('Nessuna riga da creare'); return }
  const fatto = await portaNelComputo(es.gruppi, 'Applica le regole al modello', `Le voci date dalle regole: le righe di misura nascono in ${sigla(r.numero)}, con le quantità lette dal modello.`, 'Crea le righe', sintesi(es))
  // il lavoro ricorda con che regole è stato computato, anche se poi la libreria cambia
  if (fatto && L.regoleBim === undefined) aggiorna((l): Lavoro => ({ ...l, regoleBim: rr }))
}
