/**
 * COMANDI — le MISURE DA PDF: aprire una tavola, darle la scala, disegnare e
 * ritoccare le misure, assegnarle alle voci. La pagina è tavole-pagina.ts, il
 * visore visore-pdf.ts, i conti shared/tavole/tavole.ts.
 *
 * Il PDF non sta nel lavoro: si conserva su questo computer (IndexedDB,
 * «quadra-tavole», per impronta), così riaprendo il lavoro la tavola c'è già.
 * Su un altro computer si riapre lo stesso file, e si riconosce dall'impronta.
 *
 * Ogni cambio di una misura o di una scala riallinea subito le righe legate
 * nel computo in lavorazione (aggiornaDaTavole): le righe seguono le misure.
 */
import {
  aggiornaDaTavole, completa, improntaFile, nomeNuovo, righeDaMisure, scalaDaRapporto, scalaDaTaratura, vociPerMisura, DIM, fmtNum,
  type MisuraPdf, type PuntoPdf, type ScalaPagina, type Tavola, type TipoMisuraPdf,
} from '../../shared/tavole/tavole'
import { dimensioneUm } from '../../shared/bim/modello'
import { UNITA_DXF, misureDaDxf, misureDaGruppi, nomeGruppo, scalaDxf, tavolaDaDxf, unitaProbabili, type GruppoDxf } from '../../shared/tavole/dxf'
import {
  type Articolo, type Lavoro, type Revisione, aggiungiVoce, eliminaVoce, modificaVoce, nuovoId, registraPrezzario, revisione, sigla, voceDaArticolo,
} from '../../shared/lavoro'
import { openModal } from '../../shared/ui/components/modal'
import { campo, finestra, scelta, spunta } from './finestre'
import { apri, revAperta } from './main'
import { L, aggiorna, corrente, pz, render, toast } from './stato'
import { nuovaVistaTavole, paginaTavole, type DatiPaginaTavole } from './tavole-pagina'
import * as visore from './visore-pdf'

export const vistaTav = nuovaVistaTavole()

/* ── Il PDF su questo computer ──────────────────────────────────────────── */

const DB = 'quadra-tavole'
const STORE = 'pdf'

function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') { rej(new Error('IndexedDB non disponibile')); return }
    const rq = indexedDB.open(DB, 1)
    rq.onupgradeneeded = () => { rq.result.createObjectStore(STORE, { keyPath: 'impronta' }) }
    rq.onsuccess = () => res(rq.result)
    rq.onerror = () => rej(rq.error)
  })
}
async function conserva(impronta: string, nome: string, dati: ArrayBuffer): Promise<void> {
  const d = await db()
  await new Promise<void>((res, rej) => {
    const tx = d.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put({ impronta, nome, dati: new Blob([dati], { type: 'application/pdf' }), salvato: Date.now() })
    tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error)
  })
  d.close()
}
async function ritrova(impronta: string): Promise<ArrayBuffer | null> {
  const d = await db()
  const r = await new Promise<{ dati?: Blob } | undefined>((res, rej) => {
    const rq = d.transaction(STORE, 'readonly').objectStore(STORE).get(impronta)
    rq.onsuccess = () => res(rq.result as { dati?: Blob } | undefined); rq.onerror = () => rej(rq.error)
  })
  d.close()
  return r?.dati ? await r.dati.arrayBuffer() : null
}

/** I documenti aperti in questa sessione, per impronta. */
const documenti = new Map<string, visore.PdfDoc>()
/** Le impronte che si stanno leggendo, o già cercate sul computer senza trovarle. */
const inLettura = new Set<string>()
const cercate = new Set<string>()

interface PdfJs { getDocument(o: { data: Uint8Array; isEvalSupported: false }): { promise: Promise<visore.PdfDoc> } }
async function leggiPdf(dati: ArrayBuffer): Promise<visore.PdfDoc> {
  const { loadPdfJs } = await import('../../shared/vendor')
  await loadPdfJs()
  const lib = (globalThis as unknown as { pdfjsLib?: PdfJs }).pdfjsLib
  if (!lib) throw new Error('Il lettore PDF (pdf.js) non si è caricato')
  // pdf.js si prende il buffer (lo passa al worker): gli si dà una copia. La tavola arriva da fuori:
  // isEvalSupported spento, o un PDF ostile eseguirebbe codice (CVE-2024-4367)
  return lib.getDocument({ data: new Uint8Array(dati.slice(0)), isEvalSupported: false }).promise
}

/** La tavola mostrata non è aperta: la si cerca su questo computer, una volta. */
async function cercaSulComputer(t: Tavola): Promise<void> {
  if (documenti.has(t.impronta) || inLettura.has(t.impronta) || cercate.has(t.impronta)) return
  inLettura.add(t.impronta)
  try {
    const dati = await ritrova(t.impronta).catch(() => null)
    if (dati) documenti.set(t.impronta, await leggiPdf(dati))
  } catch { /* file rovinato o pdf.js assente: si riapre a mano */ } finally {
    inLettura.delete(t.impronta); cercate.add(t.impronta)
    if (corrente === '§tavole') render()
  }
}

/* ── La pagina ──────────────────────────────────────────────────────────── */

const tavole = (): Tavola[] => L.tavole ?? []
/** La tavola mostrata: quella scelta, o la prima. */
function tavolaVista(): Tavola | null {
  const t = tavole().find((x) => x.id === vistaTav.tavola) ?? tavole()[0] ?? null
  if (t && vistaTav.tavola !== t.id) { vistaTav.tavola = t.id; vistaTav.pagina = 1; vistaTav.sel.clear() }
  if (t) vistaTav.pagina = Math.min(Math.max(1, vistaTav.pagina), Math.max(1, t.pagine))
  return t
}

const codiceArt = (r: Revisione, id: string): string => { const a = r.articoli.find((x) => x.id === id); return a ? a.codice || a.descrizione.slice(0, 24) : '?' }
function vociDelleMisure(): Map<string, string[]> {
  const r = revAperta()
  return r ? vociPerMisura(r.voci, (id) => codiceArt(r, id)) : new Map()
}

const destinazione = (r: Revisione | null): string | null => (r ? `${r.tipo === 'perizia' ? 'perizia' : 'computo'} ${sigla(r.numero)}` : null)

export function paginaPdf(): string {
  const t = tavolaVista()
  if (t && t.formato !== 'dxf' && !documenti.has(t.impronta)) void cercaSulComputer(t)
  const d: DatiPaginaTavole = {
    vista: vistaTav,
    caricata: !!t && documenti.has(t.impronta),
    inLettura: !!t && inLettura.has(t.impronta),
    voci: vociDelleMisure(),
    destinazione: destinazione(revAperta()),
  }
  return paginaTavole(L, d)
}

/** Dopo ogni ridisegno: il visore torna al suo posto, con la tavola e le misure di adesso. */
export function dopoRenderTavole(): void {
  if (corrente !== '§tavole') return
  const posto = document.getElementById('lv-tav-posto')
  const t = tavolaVista()
  if (!posto || !t || t.formato === 'dxf') return
  visore.impostaDoc(documenti.get(t.impronta) ?? null)
  const voci = vociDelleMisure()
  visore.monta(posto, { tavola: t, pagina: vistaTav.pagina, strumento: vistaTav.strumento, sel: vistaTav.sel, conVoce: new Set(voci.keys()) })
}

/* ── Cambi alle tavole: le righe del computo seguono ───────────────────── */

/**
 * Cambia le tavole e riallinea le righe legate nel computo in lavorazione.
 * Le revisioni chiuse non si toccano: quello che dicono è quello che è stato.
 */
function cambiaTavole(f: (t: Tavola[]) => Tavola[], messaggio?: string): boolean {
  let nuoveRighe = 0
  const ok = aggiorna((l): Lavoro => {
    const tav = f(l.tavole ?? [])
    const r = revAperta()
    const x: Lavoro = { ...l, tavole: tav }
    if (!r) return x
    const es = aggiornaDaTavole(revisione(x, r.id).voci, tav)
    nuoveRighe = es.cambiate
    return es.cambiate || es.mancanti ? { ...x, revisioni: x.revisioni.map((y) => (y.id === r.id ? { ...y, voci: es.voci } : y)) } : x
  })
  if (ok && (messaggio || nuoveRighe)) toast([messaggio, nuoveRighe ? `${nuoveRighe} ${nuoveRighe === 1 ? 'riga' : 'righe'} del computo ${nuoveRighe === 1 ? 'aggiornata' : 'aggiornate'}` : ''].filter(Boolean).join(' · '))
  return ok
}
const cambiaTavola = (id: string, f: (t: Tavola) => Tavola, messaggio?: string): boolean =>
  cambiaTavole((ts) => ts.map((t) => (t.id === id ? f(t) : t)), messaggio)

/* ── Il visore parla ai comandi ─────────────────────────────────────────── */

visore.ascolta({
  nuova(tipo: TipoMisuraPdf, punti: PuntoPdf[]) {
    const t = tavolaVista(); if (!t) return
    const m: MisuraPdf = { id: nuovoId('mis'), tipo, pagina: vistaTav.pagina, punti: punti.map((p) => [r3(p[0]), r3(p[1])]), nome: nomeNuovo(t, tipo) }
    if (!completa(m)) return
    // la misura nuova si aggiunge alla scelta: si assegna subito, o se ne disegnano altre e si assegnano
    // insieme; una misura di un altro tipo comincia una scelta nuova (una voce va a misure dello stesso tipo)
    if (t.misure.some((x) => vistaTav.sel.has(x.id) && x.tipo !== tipo)) vistaTav.sel.clear()
    vistaTav.sel.add(m.id)
    cambiaTavola(t.id, (x) => ({ ...x, misure: [...x.misure, m] }))
  },
  ritocca(id, punti) {
    const t = tavolaVista(); if (!t) return
    cambiaTavola(t.id, (x) => ({ ...x, misure: x.misure.map((m) => (m.id === id ? { ...m, punti: punti.map((p) => [r3(p[0]), r3(p[1])] as PuntoPdf) } : m)) }))
  },
  scegli(id, aggiungi) {
    if (!aggiungi) vistaTav.sel.clear()
    if (id) { if (aggiungi && vistaTav.sel.has(id)) vistaTav.sel.delete(id); else vistaTav.sel.add(id) }
    render()
  },
  togli(ids) { void togliMisure(ids) },
  taratura(pt) { void tara(pt) },
  fine() { vistaTav.strumento = visore.strumentoDiPrima(); render() },
})

const r3 = (n: number): number => Math.round(n * 1000) / 1000

/* ── Aprire una tavola ─────────────────────────────────────────────────── */

/** Apre un PDF (o un DXF): una tavola nuova, o — con `id` — il file di una tavola già nel lavoro. */
export function lvTavApri(id?: string): void {
  const inp = document.createElement('input')
  inp.type = 'file'; inp.accept = id ? '.pdf,application/pdf' : '.pdf,application/pdf,.dxf'
  inp.onchange = async (): Promise<void> => {
    const f = inp.files?.[0]; if (!f) return
    if (/\.dxf$/i.test(f.name)) { await apriDxf(f); return }
    toast(`Lettura di ${f.name}…`, 60_000)
    try {
      const dati = await f.arrayBuffer()
      if (new TextDecoder().decode(new Uint8Array(dati, 0, Math.min(1024, dati.byteLength))).indexOf('%PDF') < 0) throw new Error('Non è un file PDF')
      const impronta = await improntaFile(dati)
      const doc = documenti.get(impronta) ?? await leggiPdf(dati)
      documenti.set(impronta, doc)
      void conserva(impronta, f.name, dati).catch(() => toast('Il PDF non si è potuto conservare su questo computer: al prossimo avvio si riapre a mano', 6000))
      const attesa = id ? tavole().find((x) => x.id === id) : undefined
      if (attesa && attesa.impronta !== impronta) {
        const ok = await openModal({
          title: 'È un altro file',
          message: `«${f.name}» non è il file su cui si è misurato («${attesa.nome}»): forse una revisione della tavola. Le misure restano dove sono, in punti della pagina: se il disegno si è spostato, vanno ritoccate.`,
          actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Usalo per questa tavola', variant: 'accent', value: true }],
        })
        if (!ok) { toast('Nessun cambio'); return }
        cambiaTavola(attesa.id, (t) => ({ ...t, nome: f.name, impronta, byte: dati.byteLength, pagine: doc.numPages }), `${f.name}: ${doc.numPages} ${doc.numPages === 1 ? 'pagina' : 'pagine'}`)
        return
      }
      if (attesa) { vistaTav.tavola = attesa.id; toast(`${attesa.nome}: riaperta`); render(); return }
      const gia = tavole().find((x) => x.impronta === impronta)
      if (gia) { vistaTav.tavola = gia.id; vistaTav.pagina = 1; vistaTav.sel.clear(); toast(`${gia.nome} è già nel lavoro`); render(); return }
      const t: Tavola = { id: nuovoId('tav'), nome: f.name, impronta, byte: dati.byteLength, pagine: doc.numPages, scale: {}, misure: [] }
      vistaTav.tavola = t.id; vistaTav.pagina = 1; vistaTav.sel.clear(); vistaTav.strumento = 'scegli'
      aggiorna((l) => ({ ...l, tavole: [...(l.tavole ?? []), t] }), `${f.name}: ${doc.numPages} ${doc.numPages === 1 ? 'pagina' : 'pagine'}. Dai la scala alla pagina (1:100… o «Taratura»), poi misura`)
    } catch (e) { toast((e as Error).message || String(e), 6000) }
  }
  inp.click()
}

/* ── Aprire un DXF: si scelgono i layer, le misure nascono già fatte ───── */

/** Un DXF da scegliere col file picker (il bottone «DXF…»). */
export function lvTavApriDxf(): void {
  const inp = document.createElement('input')
  inp.type = 'file'; inp.accept = '.dxf'
  inp.onchange = (): void => { const f = inp.files?.[0]; if (f) void apriDxf(f) }
  inp.click()
}

const fmtTot = (g: GruppoDxf, upm: number): string =>
  g.tipo === 'conteggio' ? `${g.totale} pz` : g.tipo === 'area' ? `${fmtNum(g.totale / upm / upm)} m² · ${g.pezzi.length} ${g.pezzi.length === 1 ? 'figura' : 'figure'}` : `${fmtNum(g.totale / upm)} m · ${g.pezzi.length} ${g.pezzi.length === 1 ? 'tratto' : 'tratti'}`

async function apriDxf(f: File): Promise<void> {
  toast(`Lettura di ${f.name}…`, 60_000)
  try {
    const dati = await f.arrayBuffer()
    const testo = new TextDecoder('utf-8').decode(dati)
    if (!/\bSECTION\b/.test(testo.slice(0, 4096))) throw new Error('Non è un file DXF in formato testo (il DXF binario non si legge: esportalo come DXF ASCII)')
    const impronta = await improntaFile(dati)
    const lett = misureDaDxf(testo)
    const saltate = Object.entries(lett.saltate).filter(([, n]) => n > 0).map(([t, n]) => `${t} ${n}`).join(', ')
    if (!lett.gruppi.length) throw new Error(`Nessuna figura misurabile nel model space del DXF.${saltate ? ` Entità non misurate: ${saltate}.` : ''}`)
    const gia = tavole().find((x) => x.impronta === impronta && x.formato === 'dxf')
    const presenti = new Set((gia?.misure ?? []).map((m) => m.origine))
    const upm0 = gia ? Math.round(1 / (gia.scale['1']?.mPerPt || 1)) : lett.unitaPerMetro ?? unitaProbabili(lett.bbox)
    const righe = lett.gruppi.map((g, i) => {
      const origine = g.tipo === 'conteggio' ? `${g.layer} · ${g.blocco}` : g.layer
      const fatta = presenti.has(origine) && gia!.misure.some((m) => m.origine === origine && m.tipo === g.tipo)
      return `<label class="lv-f lv-f--spunta"><input type="checkbox" name="g${i}"${fatta ? ' disabled' : ''}><span><b>${esc(nomeGruppo(g))}</b> — ${esc(fmtTot(g, upm0))}${fatta ? ' · già misurato' : ''}</span></label>`
    }).join('')
    const v = await finestra(`Misure da ${f.name}`, `
      <p class="lv-nota">Si sceglie che cosa misurare, layer per layer: le <b>aree</b> sono le polilinee chiuse, i cerchi e le ellissi intere, le <b>lunghezze</b> le linee, gli archi anche ellittici, le polilinee e le spline aperte, i <b>conteggi</b> i blocchi posati, per nome. Le curve sono approssimate con segmenti. I totali qui sotto sono calcolati con le unità scelte.</p>
      ${scelta('unita', `Unità del disegno${lett.unitaPerMetro ? ' (dichiarate nel file)' : ' (il file non le dice: stimate dall\'ingombro)'}`, UNITA_DXF.map((u) => [String(u.perMetro), u.etichetta]), String(upm0))}
      ${spunta('pezzo', 'Una misura per ogni figura o tratto (ogni stanza la sua riga), invece di una per layer', false)}
      <div class="lv-dxf-gruppi">${righe}</div>
      ${saltate ? `<p class="lv-nota">Entità non misurate: ${esc(saltate)}.</p>` : ''}
      <p class="lv-nota">Il DXF non sta nel lavoro: restano le misure, con i loro punti. Si leggono il model space e i blocchi posati direttamente sul disegno.</p>`, 'Crea le misure')
    if (!v) { toast('Nessuna misura'); return }
    const scelti = lett.gruppi.filter((_, i) => v[`g${i}`] === '1')
    if (!scelti.length) { toast('Nessun layer scelto'); return }
    const upm = Number(v.unita) || upm0
    const misure = misureDaGruppi(scelti, v.pezzo === '1', () => nuovoId('mis'))
    // si scelgono già, se sono di un tipo solo (una voce va a misure dello stesso tipo)
    vistaTav.sel = new Set(new Set(misure.map((m) => m.tipo)).size === 1 ? misure.map((m) => m.id) : []); vistaTav.strumento = 'scegli'; vistaTav.pagina = 1; vistaTav.tutte = false
    const dichiarata = lett.unitaPerMetro === upm
    if (gia) {
      vistaTav.tavola = gia.id
      cambiaTavola(gia.id, (t) => ({ ...t, scale: { '1': scalaDxf(upm, dichiarata) }, misure: [...t.misure, ...misure] }), `${misure.length} ${misure.length === 1 ? 'misura' : 'misure'} da ${f.name}`)
      return
    }
    const t = tavolaDaDxf({ id: nuovoId('tav'), nome: f.name, impronta, byte: dati.byteLength }, misure, upm, dichiarata)
    vistaTav.tavola = t.id
    aggiorna((l) => ({ ...l, tavole: [...(l.tavole ?? []), t] }), `${f.name}: ${misure.length} ${misure.length === 1 ? 'misura' : 'misure'}${vistaTav.sel.size ? ', già scelte' : ''}. Si spuntano (dello stesso tipo) e «Assegna una voce» le porta nel computo`)
  } catch (e) { toast((e as Error).message || String(e), 7000) }
}

/** Cambia le unità di una tavola DXF: le misure restano, i valori (e le righe legate) si ricalcolano. */
export function lvTavUnitaDxf(val: string): void {
  const t = tavolaVista(); const upm = Number(val)
  if (!t || t.formato !== 'dxf' || !(upm > 0)) return
  cambiaTavola(t.id, (x) => ({ ...x, scale: { '1': scalaDxf(upm, false) } }), `Unità: ${UNITA_DXF.find((u) => u.perMetro === upm)?.etichetta ?? val}`)
}

export function lvTavScegliTavola(id: string): void {
  vistaTav.tavola = id; vistaTav.pagina = 1; vistaTav.sel.clear(); vistaTav.strumento = 'scegli'; render()
}

export async function lvTavTogliTavola(id: string): Promise<void> {
  const t = tavole().find((x) => x.id === id); if (!t) return
  const usate = vociDelleMisure()
  const n = t.misure.filter((m) => usate.has(m.id)).length
  const ok = await openModal({
    title: `Togli ${t.nome}`,
    message: `La tavola esce dal lavoro con le sue ${t.misure.length} misure.${n ? ` ${n} sono usate nel computo: le righe restano, coi numeri che hanno, segnate «⚠».` : ''}`,
    actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Togli la tavola', variant: 'accent', value: true }],
  })
  if (!ok) return
  vistaTav.tavola = null; vistaTav.sel.clear()
  cambiaTavole((ts) => ts.filter((x) => x.id !== id), `${t.nome} tolta`)
}

export function lvTavPagina(n: number): void {
  const t = tavolaVista(); if (!t) return
  const p = Math.min(Math.max(1, n), Math.max(1, t.pagine))
  if (p === vistaTav.pagina) return
  vistaTav.pagina = p
  render()
}

/* ── La scala ───────────────────────────────────────────────────────────── */

async function impostaScala(s: ScalaPagina): Promise<void> {
  const t = tavolaVista(); if (!t) return
  const senza = Array.from({ length: t.pagine }, (_, i) => i + 1).filter((p) => p !== vistaTav.pagina && !t.scale[String(p)])
  let tutte = false
  if (senza.length) {
    const v = await finestra(`Scala ${s.come}`, `<p class="lv-nota">Pagina ${vistaTav.pagina} di ${esc(t.nome)}.</p>${spunta('tutte', `Anche alle altre ${senza.length} pagine che non hanno ancora la scala`, false)}`, 'Dai la scala')
    if (!v) { render(); return }
    tutte = v.tutte === '1'
  }
  const pagine = [vistaTav.pagina, ...(tutte ? senza : [])]
  cambiaTavola(t.id, (x) => ({ ...x, scale: { ...x.scale, ...Object.fromEntries(pagine.map((p) => [String(p), s])) } }),
    `Scala ${s.come} ${pagine.length === 1 ? `alla pagina ${vistaTav.pagina}` : `a ${pagine.length} pagine`}`)
}
const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

export function lvTavScala(val: string): void {
  if (!val || val === 'tarata') { render(); return }
  void impostaScala(scalaDaRapporto(Number(val)))
}

const numero = (t: string): number => { const x = t.trim().replace(/\s/g, ''); return Number(x.includes(',') ? x.replace(/\./g, '').replace(',', '.') : x) }

async function tara(pt: number): Promise<void> {
  vistaTav.strumento = visore.strumentoDiPrima()
  const v = await finestra('Taratura', `<p class="lv-nota">Il tratto segnato è lungo ${fmtNum(pt, 1)} punti sulla pagina. Quanto misura davvero?</p>
    ${campo('m', 'Lunghezza vera, in metri', '', 'inputmode="decimal" autofocus placeholder="es. 5,40"')}`, 'Tara la pagina')
  const s = v ? scalaDaTaratura(pt, numero(v.m ?? '')) : null
  if (!v) { render(); return }
  if (!s) { toast('Serve una lunghezza in metri, maggiore di zero (es. 5,40)', 6000); render(); return }
  await impostaScala(s)
}

/* ── Strumenti e vista ─────────────────────────────────────────────────── */

export function lvTavStrumento(s: string): void {
  if (!tavolaVista()) return
  vistaTav.strumento = (vistaTav.strumento === s && s !== 'scegli' ? 'scegli' : s) as visore.Strumento
  render()
  document.querySelector<HTMLElement>('.lv-tav-vista')?.focus({ preventScroll: true })
}
export function lvTavZoom(f: number): void { if (f) visore.ingrandisci(f); else visore.adatta() }

/* ── Le misure nell'elenco ─────────────────────────────────────────────── */

export function lvTavSpunta(id: string, on: boolean): void { if (on) vistaTav.sel.add(id); else vistaTav.sel.delete(id); render() }
export function lvTavSpuntaTutte(on: boolean): void {
  const t = tavolaVista(); if (!t) return
  for (const m of t.misure) if (vistaTav.tutte || m.pagina === vistaTav.pagina) { if (on) vistaTav.sel.add(m.id); else vistaTav.sel.delete(m.id) }
  render()
}
export function lvTavNessuna(): void { vistaTav.sel.clear(); pz.assegnaPdf = undefined; render() }
export function lvTavTutte(on: boolean): void { vistaTav.tutte = on; render() }
export function lvTavTogliDopo(on: boolean): void { vistaTav.togliDopo = on; render() }

/** Mostra la misura sulla tavola (cambiando pagina, se serve) e la sceglie. */
export function lvTavMostra(id: string): void {
  const m = tavolaVista()?.misure.find((x) => x.id === id); if (!m) return
  vistaTav.pagina = m.pagina
  vistaTav.sel.clear(); vistaTav.sel.add(id); vistaTav.strumento = 'scegli'
  render()
  visore.centraSu(id)
}

export async function lvTavRinomina(id: string): Promise<void> {
  const t = tavolaVista(); const m = t?.misure.find((x) => x.id === id); if (!t || !m) return
  const v = await finestra('Nome della misura', campo('nome', 'Nome (si legge nella riga di misura)', m.nome, 'autofocus placeholder="es. soggiorno, muro nord"'), 'Rinomina')
  const nome = v?.nome?.trim()
  if (!nome || nome === m.nome) return
  cambiaTavola(t.id, (x) => ({ ...x, misure: x.misure.map((y) => (y.id === id ? { ...y, nome } : y)) }))
}

export function lvTavDetrai(id: string): void {
  const t = tavolaVista(); const m = t?.misure.find((x) => x.id === id); if (!t || !m) return
  cambiaTavola(t.id, (x) => ({ ...x, misure: x.misure.map((y) => (y.id === id ? (y.detrai ? (({ detrai: _, ...r }) => r)(y) : { ...y, detrai: true }) : y)) }),
    `${m.nome}: ${m.detrai ? 'si somma' : 'si toglie (detrazione)'}`)
}

export function lvTavTogli(id: string): void { void togliMisure([id]) }

/** Toglie misure; se il computo le usa, si sceglie se togliere anche le righe. */
async function togliMisure(ids: string[]): Promise<void> {
  const t = tavolaVista(); if (!t) return
  const via = new Set(ids)
  const r = revAperta()
  const righe = r ? r.voci.reduce((s, v) => s + v.misure.filter((x) => x.pdf && via.has(x.pdf.misura)).length, 0) : 0
  let anche = false
  if (righe) {
    const scelta = await openModal({
      title: ids.length === 1 ? 'Togli la misura' : `Togli ${ids.length} misure`,
      message: `${righe} ${righe === 1 ? 'riga' : 'righe'} del computo ${righe === 1 ? 'nasce' : 'nascono'} da qui. Si tolgono anche quelle, o restano coi numeri che hanno (segnate «⚠»)?`,
      actions: [{ label: 'Annulla', variant: 'ghost', value: '' }, { label: 'Lascia le righe', variant: 'ghost', value: 'lascia' }, { label: 'Togli anche le righe', variant: 'accent', value: 'togli' }],
    })
    if (!scelta) return
    anche = scelta === 'togli'
  }
  for (const id of ids) vistaTav.sel.delete(id)
  if (anche && r) {
    aggiorna((l) => {
      let x = l
      for (const v of revisione(l, r.id).voci) {
        if (!v.misure.some((y) => y.pdf && via.has(y.pdf.misura))) continue
        const resto = v.misure.filter((y) => !(y.pdf && via.has(y.pdf.misura)))
        x = resto.length ? modificaVoce(x, r.id, v.id, { misure: resto }) : eliminaVoce(x, r.id, v.id)
      }
      return { ...x, tavole: (x.tavole ?? []).map((y) => (y.id === t.id ? { ...y, misure: y.misure.filter((m) => !via.has(m.id)) } : y)) }
    }, `${ids.length === 1 ? 'Misura tolta' : `${ids.length} misure tolte`}, con ${righe} ${righe === 1 ? 'riga' : 'righe'} del computo`)
    return
  }
  cambiaTavola(t.id, (x) => ({ ...x, misure: x.misure.filter((m) => !via.has(m.id)) }), ids.length === 1 ? 'Misura tolta' : `${ids.length} misure tolte`)
}

/** Un codice nella colonna Voci: si va alla voce, o si toglie la misura da quella voce. */
export async function lvTavVoce(codice: string, misura: string): Promise<void> {
  const r = revAperta(); if (!r) return
  const tocchi = r.voci.filter((v) => codiceArt(r, v.articolo) === codice && v.misure.some((x) => x.pdf?.misura === misura))
  if (!tocchi.length) return
  const scelta = await openModal({
    title: `${codice} — dalla tavola`,
    message: `${tocchi.length === 1 ? 'Una voce usa' : `${tocchi.length} voci usano`} questa misura in ${sigla(r.numero)}.`,
    actions: [{ label: 'Annulla', variant: 'ghost', value: '' }, { label: 'Togli dalla voce', variant: 'ghost', value: 'togli' }, { label: 'Vai alla voce', variant: 'accent', value: 'vai' }],
  })
  if (scelta === 'vai') {
    const id = tocchi[0]!.id
    apri(r.id)
    requestAnimationFrame(() => document.querySelector(`[data-voce="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' }))
  } else if (scelta === 'togli') {
    aggiorna((l) => tocchi.reduce((x, v) => {
      const resto = v.misure.filter((y) => y.pdf?.misura !== misura)
      return resto.length ? modificaVoce(x, r.id, v.id, { misure: resto }) : eliminaVoce(x, r.id, v.id)
    }, l), `${codice}: la misura non c'è più nella voce`)
  }
}

/* ── Assegnare le voci ─────────────────────────────────────────────────── */

const misureScelte = (): { t: Tavola; misure: MisuraPdf[] } | null => {
  const t = tavolaVista(); if (!t) return null
  return { t, misure: t.misure.filter((m) => vistaTav.sel.has(m.id)) }
}

/** «Assegna una voce»: si apre l'elenco prezzi; ＋ sull'articolo crea la voce con le misure scelte. */
export function lvTavAssegna(): void {
  if (!revAperta()) { toast('Per assegnare le voci serve un computo in lavorazione (o una perizia in bozza)'); return }
  if (!misureScelte()?.misure.length) { toast('Spunta prima le misure'); return }
  pz.assegnaPdf = true; pz.aperto = true; vistaTav.strumento = 'scegli'
  render()
}
export function lvTavAssegnaFine(): void { pz.assegnaPdf = undefined; pz.aperto = false; render() }

/** Il ＋ dell'elenco prezzi crea la voce dalle misure: sulla pagina, con l'elenco aperto e qualcosa di scelto. */
export function inAssegnazionePdf(): boolean {
  if (corrente !== '§tavole' || !pz.aperto || !misureScelte()?.misure.length || !revAperta()) { pz.assegnaPdf = undefined; return false }
  pz.assegnaPdf = true
  return true
}
export const quanteScelte = (): number => misureScelte()?.misure.length ?? 0

/** Il ＋ sulla pagina senza niente da assegnare: si dice che cosa manca (vero = gestito qui). */
export function pdfSenzaScelta(): boolean {
  if (corrente !== '§tavole') return false
  toast(!tavole().length ? 'Prima apri una tavola PDF'
    : !revAperta() ? 'Per assegnare le voci serve un computo in lavorazione (o una perizia in bozza)'
    : 'Spunta prima le misure: la voce nasce con una riga per misura', 6000)
  return true
}

const NOME_TIPO: Record<TipoMisuraPdf, string> = { lunghezza: 'lunghezze', area: 'aree', conteggio: 'conteggi' }

/**
 * L'articolo scelto diventa una voce della revisione aperta, con una riga di
 * misura per ogni misura scelta. Il correttivo (l'altezza di un muro misurato
 * in pianta, lo spessore di un massetto) va in H/PESO, con la sua nota.
 */
export async function assegnaArticoloPdf(a: string | Omit<Articolo, 'id'>, prezzario?: { id: string; nome: string; regione?: string; anno?: string }): Promise<void> {
  const r = revAperta(); const sc = misureScelte()
  if (!r || !sc?.misure.length) return
  const art = typeof a === 'string' ? r.articoli.find((x) => x.id === a) : a
  if (!art) return
  const tipi = [...new Set(sc.misure.map((m) => m.tipo))]
  if (tipi.length > 1) { toast(`Le misure scelte sono di tipi diversi (${tipi.map((x) => NOME_TIPO[x]).join(', ')}): una voce si dà a misure dello stesso tipo`, 7000); return }
  const tipo = tipi[0]!
  const dim = DIM[tipo]
  const dimArt = dimensioneUm(art.um)
  let val = { k: '1', nota: '' }
  for (;;) {
    const altro = !!dimArt && dimArt !== dim
    const v = await finestra(`${art.codice || 'Voce'} — dalla tavola`, `
      <p class="lv-nota">${sc.misure.length} ${sc.misure.length === 1 ? 'misura' : 'misure'} (${NOME_TIPO[tipo]}, in ${dim}) · unità dell'articolo: <b>${esc(art.um || '—')}</b>. Ogni misura diventa una riga: ${tipo === 'lunghezza' ? 'la lunghezza in LUNG.' : tipo === 'area' ? 'l\'area in PAR.UG.' : 'i pezzi in PAR.UG.'}, il correttivo in H/PESO.</p>
      ${campo('k', altro ? `Correttivo: da ${dim} a ${art.um} (${dim === 'm' && dimArt === 'm²' ? 'l\'altezza' : dim === 'm²' && dimArt === 'm³' ? 'lo spessore' : 'il fattore'})` : 'Correttivo (moltiplica; facoltativo)', val.k, 'inputmode="decimal" autofocus')}
      ${campo('nota', 'Nota del correttivo (facoltativa)', val.nota, `placeholder="${dim === 'm' && dimArt === 'm²' ? 'es. altezza 2,70' : 'es. spessore 0,05'}"`)}
      <p class="lv-nota">Le righe restano legate alle misure: se una misura si ritocca o la scala cambia, la riga si aggiorna. Il correttivo resta.</p>`, 'Crea la voce')
    if (!v) return
    val = { k: v.k ?? '1', nota: (v.nota ?? '').trim() }
    const k = val.k.trim() === '' ? 1 : numero(val.k)
    if (!Number.isFinite(k) || k === 0) { toast('Il correttivo è un numero diverso da zero (es. 2,70 o 0,05)', 6000); continue }
    if (altro && k === 1) { toast(`L'articolo è in ${art.um}, le misure in ${dim}: serve un correttivo che passi dall'una all'altra`, 7000); continue }
    const { righe, senzaScala } = righeDaMisure(sc.t, sc.misure, { k, nota: val.nota })
    if (!righe.length) { toast('Le misure scelte sono su pagine senza scala: dai prima la scala', 6000); return }
    const tot = righe.reduce((s, x) => s + x.quantita, 0)
    const ok = aggiorna((l) => {
      let x = prezzario ? registraPrezzario(l, prezzario) : l
      let voceId: string
      if (typeof a === 'string') { const n = aggiungiVoce(x, r.id, { articolo: a }); x = n.lavoro; voceId = n.id }
      else {
        // in perizia un articolo che il contratto non ha è un nuovo prezzo
        const n = voceDaArticolo(x, r.id, r.tipo === 'perizia' ? { ...a, origine: 'np', codiceOrig: a.codiceOrig || a.codice } : a)
        x = n.lavoro; voceId = n.id
      }
      return modificaVoce(x, r.id, voceId, { misure: righe })
    }, `${art.codice || 'Voce'} in ${sigla(r.numero)}: ${righe.length} ${righe.length === 1 ? 'riga' : 'righe'}, ${fmtNum(tot)} ${art.um || ''}${senzaScala.length ? ` · ${senzaScala.length} su pagine senza scala, non misurate` : ''}`)
    if (ok && vistaTav.togliDopo) { vistaTav.sel.clear(); render() }
    return
  }
}
