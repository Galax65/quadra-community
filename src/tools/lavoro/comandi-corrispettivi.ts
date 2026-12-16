/**
 * I COMANDI DEI CORRISPETTIVI PROFESSIONALI: le parcelle del lavoro
 * (shared/lavoro/parcelle.ts), la pagina in corrispettivi-pagina.ts, il calcolo
 * in src/shared/corrispettivi/calcolo.ts. Ogni campo salva da solo; i numeri si
 * leggono all'italiana e un campo vuoto torna al valore della tavola (G, Q) o a
 * quello proposto (spese).
 */
import { leggiNumeroTesto } from '../../shared/campo-numero'
import { type FonteValore, type PrestazioneCorr, PRESTAZIONI_TIPICHE } from '../../shared/corrispettivi/calcolo'
import { type MotivoParcella, type Parcella, MOTIVI_PARCELLA, definisciParcella, esitoParcella, impostaParcella, impostaQE, nomeRevisione, nuovaParcella, parcelleDi, revisione, riapriParcella, righeParcellaQE, togliParcella } from '../../shared/lavoro'
import { normalizzaQE } from '../../shared/quadro-economico'
import { L, aggiorna, oggi, render, toast } from './stato'
import { stampaHtml } from './comandi-cantiere'
import { type VistaPrestazioni, corrispettiviHTML, paginaCorrispettivi as pagina } from './corrispettivi-pagina'
import { openModal } from '../../shared/ui/components/modal'

/** La parcella aperta nella pagina: quella scelta, o l'ultima. E quali gruppi di prestazioni sono aperti. */
let aperta: string | null = null
let vista: VistaPrestazioni = 'auto'
function corrente(): Parcella | null {
  const pp = parcelleDi(L)
  return pp.find((p) => p.id === aperta) ?? pp.at(-1) ?? null
}

/** La pagina com'è adesso. */
export function paginaCorrispettivi(): string {
  return pagina(L, corrente(), vista)
}

/** Un numero scritto in un campo: null se vuoto, undefined se non è un numero (e lo dice). */
function numero(testo: string): number | null | undefined {
  const t = String(testo).trim()
  if (!t) return null
  const n = leggiNumeroTesto(t)
  if (n == null || !Number.isFinite(n) || n < 0) { toast('Numero non valido'); render(); return undefined }
  return n
}
function salva(patch: Partial<Parcella>, msg?: string): void {
  const p = corrente(); if (!p) return
  if (p.definita && Object.keys(patch).some((k) => !['nome', 'motivo', 'data'].includes(k))) { toast('La parcella è definita: riaprila per cambiarla'); render(); return }
  aggiorna((l) => impostaParcella(l, p.id, patch), msg)
}

/* ── Le parcelle ──────────────────────────────────────────────────────── */

export function lvCoApri(id: string): void { aperta = id; vista = 'auto'; render() }
/** Apri tutto / chiudi tutto i gruppi di prestazioni. */
export function lvCoVista(v: string): void { vista = v === 'tutte' || v === 'nessuna' ? v : 'auto'; render() }
export function lvCoNuova(motivo: string): void {
  if (!MOTIVI_PARCELLA.some((m) => m.id === motivo)) return
  let id = ''
  aggiorna((l) => { const r = nuovaParcella(l, { motivo: motivo as MotivoParcella, data: oggi() }); id = r.id; return r.lavoro }, 'Parcella nuova: scegli le opere, da dove viene il loro valore e le prestazioni')
  if (id) { aperta = id; render() }
}
export function lvCoCopia(da: string): void {
  const src = parcelleDi(L).find((p) => p.id === da); if (!src) return
  let id = ''
  aggiorna((l) => { const r = nuovaParcella(l, { motivo: src.motivo, nome: `${src.nome} (copia)`, data: oggi(), da }); id = r.id; return r.lavoro }, 'Copia fatta: cambia il motivo, il nome e quello che serve')
  if (id) { aperta = id; render() }
}
export async function lvCoTogli(id: string): Promise<void> {
  const p = parcelleDi(L).find((x) => x.id === id); if (!p) return
  const ok = await openModal({ title: `Eliminare la parcella «${p.nome}»?`, message: 'Le righe dei quadri economici che ne venivano tengono il loro importo, senza più il legame.', actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Elimina', variant: 'accent', value: true }] })
  if (!ok) return
  aggiorna((l) => togliParcella(l, id), 'Parcella eliminata')
  if (aperta === id) aperta = null
}
export function lvCoDefinisci(): void {
  const p = corrente(); if (!p) return
  aggiorna((l) => definisciParcella(l, p.id, oggi()), 'Parcella definita: i valori delle opere restano questi')
}
export function lvCoRiapri(): void {
  const p = corrente(); if (!p) return
  aggiorna((l) => riapriParcella(l, p.id), 'Parcella riaperta: i valori tornano a seguire le loro fonti')
}

/* ── I campi della parcella aperta ────────────────────────────────────── */

export function lvCoSet(chiave: string, valore: string): void {
  if (chiave === 'nome') { const t = String(valore).trim(); if (!t) { toast('La parcella ha bisogno di un nome'); render(); return } salva({ nome: t }); return }
  if (chiave === 'data') { salva({ data: String(valore).trim() || undefined }); return }
  if (chiave === 'motivo') { if (MOTIVI_PARCELLA.some((m) => m.id === valore)) salva({ motivo: valore as MotivoParcella }); return }
  if (chiave === 'appaltoIntegrato' || chiave === 'bim') { salva({ [chiave]: valore ? true : undefined }); return }
  if (chiave === 'importoManuale') { const n = numero(valore); if (n === undefined) return; salva({ importoManuale: n }, n == null ? 'Il corrispettivo torna quello calcolato' : 'Corrispettivo scritto a mano: il calcolo resta chiuso, per confronto'); return }
  if (['spesePct', 'scontoPct', 'cassaPct', 'ivaPct'].includes(chiave)) {
    const n = numero(valore); if (n === undefined) return
    if (n != null && n > 100) { toast('Una percentuale fino a 100'); render(); return }
    salva({ [chiave]: n })
  }
}

export function lvCoOpera(i: number, chiave: string, valore: string): void {
  const c = corrente(); const o = c?.opere[i]; if (!c || !o) return
  let patch: Partial<typeof o>
  if (chiave === 'idOpera') patch = { idOpera: String(valore), gManuale: null }
  else { const n = numero(valore); if (n === undefined) return; patch = chiave === 'valore' ? { valore: n } : { gManuale: n } }
  salva({ opere: c.opere.map((x, j) => (j === i ? { ...x, ...patch } : x)) })
}
/** Da dove viene il valore: «mano», «computo:id», «differenza:id». Passando a mano, il valore di oggi resta scritto. */
export function lvCoFonte(i: number, scelta: string): void {
  const c = corrente(); const o = c?.opere[i]; if (!c || !o) return
  const [da, rev] = String(scelta).split(':')
  let fonte: FonteValore
  if (da === 'computo' && rev) fonte = { da: 'computo', rev }
  else if (da === 'differenza' && rev) fonte = { da: 'differenza', rev }
  else fonte = { da: 'mano' }
  const valore = fonte.da === 'mano' ? (o.valore ?? esitoParcella(L, c).opere[i]?.v ?? null) : o.valore
  salva({ opere: c.opere.map((x, j) => (j === i ? { ...x, fonte, valore } : x)) })
}
export function lvCoCategoria(i: number, nome: string, acceso: boolean): void {
  const c = corrente(); const o = c?.opere[i]; if (!c || !o || !o.fonte || o.fonte.da === 'mano') return
  const prima = o.fonte.categorie ?? []
  const categorie = acceso ? [...new Set([...prima, nome])] : prima.filter((x) => x !== nome)
  const fonte: FonteValore = { ...o.fonte, ...(categorie.length ? { categorie } : { categorie: undefined }) }
  salva({ opere: c.opere.map((x, j) => (j === i ? { ...x, fonte } : x)) })
}
export function lvCoOperaNuova(): void {
  const c = corrente(); if (!c) return
  let n = c.opere.length + 1
  while (c.opere.some((o) => o.id === `op${n}`)) n++
  // la nuova opera prende la stessa revisione della prima: poi si scelgono le categorie
  const f = c.opere[0]?.fonte
  const fonte: FonteValore = f && f.da !== 'mano' ? { da: f.da, rev: f.rev } as FonteValore : { da: 'mano' }
  salva({ opere: [...c.opere, { id: `op${n}`, idOpera: 'S.03', valore: null, fonte }] }, fonte.da === 'mano' ? 'Un\'opera in più: scegli l\'ID e scrivi il suo valore' : 'Un\'opera in più: scegli l\'ID e le categorie della revisione che le spettano')
}
export function lvCoOperaTogli(i: number): void {
  const c = corrente(); if (!c || c.opere.length < 2) return
  const via = c.opere[i]?.id
  salva({ opere: c.opere.filter((_, j) => j !== i), prestazioni: c.prestazioni.map((p) => (p.opere ? { ...p, opere: p.opere.filter((x) => x !== via) } : p)) })
}

export function lvCoPrest(codice: string, acceso: boolean): void {
  const c = corrente(); if (!c) return
  const prestazioni: PrestazioneCorr[] = acceso
    ? (c.prestazioni.some((p) => p.codice === codice) ? c.prestazioni : [...c.prestazioni, { codice }])
    : c.prestazioni.filter((p) => p.codice !== codice)
  salva({ prestazioni })
}
/** La casella di una prestazione per un'opera: la accende o la spegne solo lì. */
export function lvCoCella(codice: string, operaId: string, acceso: boolean): void {
  const c = corrente(); if (!c) return
  const tutte = c.opere.map((o) => o.id)
  const pr = c.prestazioni.find((p) => p.codice === codice)
  let cur = pr ? (pr.opere ?? tutte) : []
  cur = acceso ? [...new Set([...cur, operaId])] : cur.filter((x) => x !== operaId)
  cur = tutte.filter((x) => cur.includes(x))
  const opere = cur.length === tutte.length ? undefined : cur
  const prestazioni: PrestazioneCorr[] = !cur.length
    ? c.prestazioni.filter((p) => p.codice !== codice)
    : pr ? c.prestazioni.map((p) => (p.codice === codice ? { ...p, opere } : p)) : [...c.prestazioni, { codice, ...(opere ? { opere } : {}) }]
  salva({ prestazioni })
}
export function lvCoQ(codice: string, valore: string): void {
  const n = numero(valore); if (n === undefined) return
  const c = corrente(); if (!c) return
  salva({ prestazioni: c.prestazioni.map((p) => (p.codice === codice ? { ...p, qManuale: n } : p)) })
}
export function lvCoTipiche(gruppo: string): void {
  const codici = PRESTAZIONI_TIPICHE[gruppo]; if (!codici) return
  const c = corrente(); if (!c) return
  const nuove = codici.filter((k) => !c.prestazioni.some((p) => p.codice === k)).map((codice) => ({ codice }))
  vista = 'auto'
  salva({ prestazioni: [...c.prestazioni, ...nuove] }, nuove.length ? `${nuove.length} prestazioni aggiunte: togli quelle che non servono` : 'Ci sono già tutte')
}

/** Le spese tecniche nel QE della revisione scelta: l'importo copiato, con cassa e IVA. */
export function lvCoQE(revId: string): void {
  const p = corrente(); if (!p || !revId) return
  const r = revisione(L, revId)
  const qe = normalizzaQE(r.qe)
  const righe = righeParcellaQE(qe, p, esitoParcella(L, p).totale)
  if (!righe) { toast(`Il quadro economico di ${nomeRevisione(r)} ha già la riga di questa parcella`); return }
  aggiorna((l) => impostaQE(l, r.id, { ...qe, righeB: righe }), `Spese tecniche nel quadro economico di ${nomeRevisione(r)}, con cassa e IVA`)
}

export function lvCoStampa(): void {
  const c = corrente()
  if (!c || (!c.prestazioni.length && c.importoManuale == null)) { toast('Scegli prima le prestazioni, o scrivi il corrispettivo'); return }
  stampaHtml(`Corrispettivi — ${c.nome}`, corrispettiviHTML(L, c, esitoParcella(L, c), oggi()))
}
