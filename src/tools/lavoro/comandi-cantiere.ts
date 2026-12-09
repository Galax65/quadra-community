/**
 * COMANDI — gli atti del cantiere: giornale, verbali, riserve, economie, scadenze.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { leggiNumeroTesto } from '../../shared/campo-numero'
import { oggiISO } from '../../shared/date-it'
import { applicaStileStampa } from '../../shared/doc/stile-stampa'
import { type EsitoRiserva, type ListaEconomia, type TipoAttoLibero, aggiungiAtto, aggiungiGiorno, aggiungiLista, aggiungiRiserva, attiDi, modificaAtto, modificaGiorno, modificaLista, modificaRiserva, togliAtto, togliGiorno, togliLista, togliRiserva, verbaliDi } from '../../shared/lavoro'
import { leggiPreferenzeStampa } from '../../shared/stampe/preferenze'
import { anteprimaHTML } from '../../shared/ui/anteprima-pdf'
import { giornaleHTML, listaEconomiaHTML, scadenze, scadenziarioHTML, verbaleHTML } from '../contabilita/engine'
import { prospettoRiserveHTML } from './cantiere'
import { lvRegistroAttiStampa } from './comandi-contabilita'
import { lvApStampa } from './comandi-elenco-analisi'

import { contabilitaMotore } from './motore-contabilita'
import { L, aggiorna, oggi, render, toast } from './stato'

/* ── Gli atti del cantiere ─────────────────────────────────────────────── */

export const dataOk = (t: string): boolean => /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(t)

/** Il giorno dopo l'ultimo del giornale (o oggi), per la riga nuova. */
export function prossimoGiorno(): string {
  const g = attiDi(L).giornale
  const u = g[g.length - 1]?.data
  const m = u && /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(u)
  if (!m) return oggi()
  const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1] + 1))
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`
}
export function lvGioNuovo(): void { aggiorna((l) => aggiungiGiorno(l, { data: attiDi(l).giornale.some((x) => x.data === oggi()) ? prossimoGiorno() : oggi() }).lavoro) }
export function lvGio(id: string, campo: string, testo: string): void { aggiorna((l) => modificaGiorno(l, id, { [campo]: String(testo).trim() || (campo === 'data' ? undefined : '') })) }
export function lvGioTogli(id: string): void { aggiorna((l) => togliGiorno(l, id)) }

export function lvAttoNuovo(tipo: string): void {
  let id = ''
  aggiorna((l) => { const a = aggiungiAtto(l, tipo as TipoAttoLibero, oggi()); id = a.id; return a.lavoro })
  if (id) requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.lv-atto:last-child input:not(.lv-ct-data)')?.focus())
}
export function lvAtto(id: string, campo: string, testo: string): void {
  const t = String(testo).trim()
  if (campo === 'data' && !dataOk(t)) { toast('Data non valida: gg/mm/aaaa'); render(); return }
  aggiorna((l) => modificaAtto(l, id, { [campo]: t || undefined }))
}
export function lvAttoTogli(id: string): void { aggiorna((l) => togliAtto(l, id)) }

export function lvRisNuova(): void { aggiorna((l) => aggiungiRiserva(l, { oggetto: 'Riserva', data: oggi() }).lavoro) }
export function lvRis(id: string, campo: string, testo: string): void {
  const t = String(testo).trim()
  let v: unknown = t || undefined
  if ((campo === 'data' || campo === 'dataEsplicitazione') && t && !dataOk(t)) { toast('Data non valida: gg/mm/aaaa'); render(); return }
  if (campo === 'importo') { const n = t ? leggiNumeroTesto(t) : null; if (n != null && !Number.isFinite(n)) { toast('Importo non valido'); render(); return } v = n ?? undefined }
  if (campo === 'salNumero') v = t ? Number(t) : undefined
  if (campo === 'confermataContoFinale') v = !!t || undefined
  if (campo === 'esito') v = (t || 'aperta') as EsitoRiserva
  if (campo === 'oggetto' && !t) { toast("La riserva ha un oggetto"); render(); return }
  aggiorna((l) => modificaRiserva(l, id, { [campo]: v }))
}
export function lvRisTogli(id: string): void { aggiorna((l) => togliRiserva(l, id)) }

export function lvEcoNuova(): void {
  const aperto = L.avanzamenti.find((a) => a.stato === 'bozza' && a.tipo !== 'cre')
  aggiorna((l) => aggiungiLista(l, oggi(), aperto?.n).lavoro)
}
export function lvEco(id: string, campo: string, testo: string): void {
  const t = String(testo).trim()
  if (campo === 'data' && !dataOk(t)) { toast('Data non valida: gg/mm/aaaa'); render(); return }
  aggiorna((l) => modificaLista(l, id, { [campo]: campo === 'salNumero' ? (t ? Number(t) : undefined) : (t || undefined) }))
}
export function lvEcoTogli(id: string): void { aggiorna((l) => togliLista(l, id)) }
export type GruppoEco = 'operai' | 'mezzi' | 'provviste'
export function lvEcoRigaNuova(id: string, gruppo: GruppoEco): void {
  const x = attiDi(L).economie.find((e) => e.id === id); if (!x) return
  const nuova = gruppo === 'operai' ? { qualifica: '', ore: null, tariffaOraria: null } : gruppo === 'mezzi' ? { descrizione: '', ore: null, tariffaOraria: null } : { descrizione: '', um: '', quantita: null, prezzoUnitario: null }
  aggiorna((l) => modificaLista(l, id, { [gruppo]: [...x[gruppo], nuova] } as Partial<ListaEconomia>))
}
export function lvEcoRiga(id: string, gruppo: GruppoEco, i: number, campo: string, testo: string): void {
  const x = attiDi(L).economie.find((e) => e.id === id); if (!x) return
  const t = String(testo).trim()
  const numerici = ['ore', 'tariffaOraria', 'quantita', 'prezzoUnitario']
  let v: unknown = t
  if (numerici.includes(campo)) { const n = t ? leggiNumeroTesto(t) : null; if (n != null && !Number.isFinite(n)) { toast('Numero non valido'); render(); return } v = n }
  const righe = (x[gruppo] as unknown as Record<string, unknown>[]).map((r, j) => (j === i ? { ...r, [campo]: v } : r))
  aggiorna((l) => modificaLista(l, id, { [gruppo]: righe } as Partial<ListaEconomia>))
}
export function lvEcoRigaTogli(id: string, gruppo: GruppoEco, i: number): void {
  const x = attiDi(L).economie.find((e) => e.id === id); if (!x) return
  aggiorna((l) => modificaLista(l, id, { [gruppo]: (x[gruppo] as unknown[]).filter((_, j) => j !== i) } as Partial<ListaEconomia>))
}

/** Le stampe del cantiere: le fa il motore, come gli atti contabili. */
export function stampaHtml(titolo: string, html: string): void {
  const nomeFile = titolo.replace(/[^\w.àèéìòù-]+/gi, '-')
  anteprimaHTML(applicaStileStampa(html, leggiPreferenzeStampa().stile), { titolo, nomeFile, estensione: 'html', rifai: async () => applicaStileStampa(html, leggiPreferenzeStampa().stile) })
}
export function motoreOAvviso(): ReturnType<typeof contabilitaMotore> {
  const m = contabilitaMotore(L)
  if (!m) toast('Gli atti del cantiere si stampano dal contratto in poi')
  return m
}
export async function stampaPagina(p: string): Promise<void> {
  if (p.startsWith('analisi:')) { lvApStampa(p.slice(8)); return }
  const m = motoreOAvviso(); if (!m) return
  if (p === 'giornale') stampaHtml('Giornale dei lavori', giornaleHTML(m.appalto, m.giornale, m.sals, m.verbali, m.riserve))
  else if (p === 'riserve') stampaHtml('Prospetto delle riserve', prospettoRiserveHTML(m, oggiISO(), oggi()))
  else if (p === 'registro-atti') lvRegistroAttiStampa()
  else if (p === 'scadenze') stampaHtml('Scadenziario', scadenziarioHTML(m.appalto, scadenze({ appalto: m.appalto, sals: m.sals, riserve: m.riserve, verbali: m.verbali }, oggiISO()), oggi()))
}
export function lvGioStampa(): void { void stampaPagina('giornale') }
export function lvRisStampa(): void { void stampaPagina('riserve') }
export function lvScadStampa(): void { void stampaPagina('scadenze') }
export function lvAttoStampa(id: string): void {
  const m = motoreOAvviso(); if (!m) return
  const v = m.verbali.find((x) => x.id === id); if (!v) return
  const titolo = verbaliDi(L).find((x) => x.id === id)
  stampaHtml(`${titolo?.tipo === 'ordine' ? 'Ordine di servizio' : 'Verbale'} ${v.numero ?? ''} ${v.data ?? ''}`.trim(), verbaleHTML(m.appalto, v, m.partite, m.verbali))
}
export function lvEcoStampa(id: string): void {
  const m = motoreOAvviso(); if (!m) return
  const x = m.liste.find((e) => e.id === id); if (!x) return
  stampaHtml(`Lista in economia n. ${x.numero}`, listaEconomiaHTML(m.appalto, x))
}
