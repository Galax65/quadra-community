/**
 * COMANDI — la struttura: categorie, WBS, modelli.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { type Revisione, cambiaStruttura, strutturaDi } from '../../shared/lavoro'
import { CHIAVE_MODELLI, type ModelloStruttura, alberoCategorie, applicaModello, eliminaCategoria, eliminaWbs, fissaOrdineLivelli, modelloDaProgetto, normalizzaModelli, prossimoCodiceWbs, ricodificaWbs, rinominaCategoria, spostaNelLivello } from '../../shared/struttura-computo'
import { openModal } from '../../shared/ui/components/modal'
import { campo, finestra } from './finestre'
import { revDaPagina } from './main'
import { aggiorna, render, toast } from './stato'

/* ── La struttura: categorie, WBS, modelli ────────────────────────────── */

export function modelliStruttura(): ModelloStruttura[] {
  try { return normalizzaModelli(JSON.parse(localStorage.getItem(CHIAVE_MODELLI) || '[]')) } catch { return [] }
}
export const percorso = (j: string): string[] => { try { return JSON.parse(j) as string[] } catch { return [] } }
export function strRev(): Revisione | null { return revDaPagina() }
export function lvStrRinomina(p: string, nuovo: string): void {
  const r = strRev(); if (!r) return
  const t = String(nuovo).trim(); if (!t) { toast('Il nome non resta vuoto: per togliere il ramo c\'è ✕'); render(); return }
  aggiorna((l) => cambiaStruttura(l, r.id, (x) => {
    const per = percorso(p), liv = per.length - 1
    const ol = fissaOrdineLivelli(x.categoria, x.ordine, x.s.dichiarate, x.s.ordineLivelli)
    rinominaCategoria(x.categoria, x.s.dichiarate, per, t)
    // il ramo rinominato resta al suo posto (se il nome c'era già, i due si fondono)
    const nome = t.replace(/·/g, '-').trim()
    ol[liv] = ol[liv].includes(nome) ? ol[liv].filter((n) => n !== per[liv]) : ol[liv].map((n) => (n === per[liv] ? nome : n))
    x.s.ordineLivelli = ol
  }))
}
export async function lvStrElimina(p: string): Promise<void> {
  const r = strRev(); if (!r) return
  const ok = await openModal({ title: 'Eliminare il ramo?', message: 'Le voci del ramo restano nel computo, senza questa categoria.', actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Elimina', variant: 'accent', value: true }] })
  if (ok === true) aggiorna((l) => cambiaStruttura(l, r.id, (x) => { eliminaCategoria(x.categoria, x.s.dichiarate, percorso(p)) }))
}
export function lvStrSposta(p: string, delta: number): void {
  const r = strRev(); if (!r) return
  const per = percorso(p); const liv = per.length - 1
  aggiorna((l) => cambiaStruttura(l, r.id, (x) => {
    const ol = fissaOrdineLivelli(x.categoria, x.ordine, x.s.dichiarate, x.s.ordineLivelli)
    // i fratelli nell'ordine a schermo
    let nodi = alberoCategorie(x.categoria, x.ordine, {}, x.s.dichiarate, ol)
    for (const nome of per.slice(0, -1)) nodi = nodi.find((n) => n.nome === nome)?.figli || []
    ol[liv] = spostaNelLivello(ol[liv] || [], nodi.map((n) => n.nome), per[liv], delta < 0 ? -1 : 1)
    x.s.ordineLivelli = ol
  }))
}
export async function lvStrNuova(p: string): Promise<void> {
  const r = strRev(); if (!r) return
  const padre = percorso(p)
  const v = await finestra(padre.length ? `Un ramo dentro «${padre[padre.length - 1]}»` : 'Una supercategoria', campo('nome', 'Nome', ''), 'Aggiungi')
  if (!v || !v.nome.trim()) return
  const nome = v.nome.trim().replace(/·/g, '-')
  aggiorna((l) => cambiaStruttura(l, r.id, (x) => {
    // l'ordine attuale si fissa, e il ramo nuovo va in fondo ai suoi fratelli
    const ol = fissaOrdineLivelli(x.categoria, x.ordine, x.s.dichiarate, x.s.ordineLivelli)
    x.s.dichiarate.push([...padre, nome].join(' · '))
    if (!ol[padre.length].includes(nome)) ol[padre.length].push(nome)
    x.s.ordineLivelli = ol
  }))
}
export function lvWbsCodice(da: string, a: string): void {
  const r = strRev(); if (!r) return
  let err = ''
  aggiorna((l) => cambiaStruttura(l, r.id, (x) => { const e = ricodificaWbs(x.wbs, x.s.wbsNodi, da, a); if (e.errore) err = e.errore }))
  if (err) { toast(err); render() }
}
export function lvWbsDescr(c: string, testo: string): void {
  const r = strRev(); if (!r) return
  aggiorna((l) => cambiaStruttura(l, r.id, (x) => { x.s.wbsNodi[c] = String(testo).trim() }))
}
export function lvWbsNuovo(padre: string): void {
  const r = strRev(); if (!r) return
  aggiorna((l) => cambiaStruttura(l, r.id, (x) => { x.s.wbsNodi[prossimoCodiceWbs(x.s.wbsNodi, x.wbs, padre)] = '' }))
}
export function lvWbsElimina(c: string): void {
  const r = strRev(); if (!r) return
  aggiorna((l) => cambiaStruttura(l, r.id, (x) => { eliminaWbs(x.wbs, x.s.wbsNodi, c) }))
}
export async function lvModSalva(): Promise<void> {
  const r = strRev(); if (!r) return
  const v = await finestra('Salva come modello', campo('nome', 'Nome del modello', ''), 'Salva')
  if (!v) return
  const st = strutturaDi(r)
  const m = modelloDaProgetto(v.nome, Object.fromEntries(r.voci.map((x) => [x.id, x.categoria])), r.voci.map((x) => x.id), st.dichiarate, Object.fromEntries(r.voci.map((x) => [x.id, x.wbs])), st.wbsNodi, Date.now(), st.ordineLivelli)
  try { localStorage.setItem(CHIAVE_MODELLI, JSON.stringify([...modelliStruttura(), m])); toast(`Modello «${m.nome}» salvato`) } catch { toast('Non riesco a salvare il modello su questo dispositivo') }
  render()
}
export function lvModApplica(id: string): void {
  const r = strRev(); if (!r) return
  const m = modelliStruttura().find((x) => x.id === id); if (!m) return
  let esito = { categorie: 0, wbs: 0 }
  aggiorna((l) => cambiaStruttura(l, r.id, (x) => {
    const ol = fissaOrdineLivelli(x.categoria, x.ordine, x.s.dichiarate, x.s.ordineLivelli)
    esito = applicaModello(m, x.s.dichiarate, x.s.wbsNodi)
    // i rami del modello seguono, nel loro ordine
    x.s.ordineLivelli = fissaOrdineLivelli(x.categoria, x.ordine, x.s.dichiarate, ol)
  }))
  toast(`Modello «${m.nome}»: ${esito.categorie} rami e ${esito.wbs} nodi WBS aggiunti`)
}
