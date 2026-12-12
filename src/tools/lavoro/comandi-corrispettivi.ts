/**
 * I COMANDI DEI CORRISPETTIVI PROFESSIONALI (pagina in corrispettivi-pagina.ts,
 * calcolo in src/shared/corrispettivi/calcolo.ts). Ogni campo salva da solo; i
 * numeri si leggono all'italiana e un campo vuoto torna al valore della tavola
 * (G, Q) o a quello proposto (spese).
 */
import { leggiNumeroTesto } from '../../shared/campo-numero'
import { type Corrispettivi, type PrestazioneCorr, PRESTAZIONI_TIPICHE, calcolaCorrispettivi } from '../../shared/corrispettivi/calcolo'
import { computoCorrispettivi, corrispettiviDi, impostaCorrispettivi, impostaQE, importiRevisione, righeCorrispettiviQE } from '../../shared/lavoro'
import { normalizzaQE } from '../../shared/quadro-economico'
import { L, aggiorna, oggi, render, toast } from './stato'
import { stampaHtml } from './comandi-cantiere'
import { corrispettiviHTML, paginaCorrispettivi as pagina } from './corrispettivi-pagina'

const valoreComputo = (): number => { const r = computoCorrispettivi(L); return r ? importiRevisione(r).totale : 0 }

/** La pagina com'è adesso. */
export function paginaCorrispettivi(): string {
  const c = corrispettiviDi(L)
  return pagina(c, computoCorrispettivi(L), calcolaCorrispettivi(c, valoreComputo()))
}

/** Un numero scritto in un campo: null se vuoto, undefined se non è un numero (e lo dice). */
function numero(testo: string): number | null | undefined {
  const t = String(testo).trim()
  if (!t) return null
  const n = leggiNumeroTesto(t)
  if (n == null || !Number.isFinite(n) || n < 0) { toast('Numero non valido'); render(); return undefined }
  return n
}
const salva = (c: Partial<Corrispettivi>, msg?: string): void => { aggiorna((l) => impostaCorrispettivi(l, c), msg) }

export function lvCoSet(chiave: string, valore: string): void {
  if (chiave === 'appaltoIntegrato' || chiave === 'bim') { salva({ [chiave]: valore ? true : undefined }); return }
  if (['spesePct', 'scontoPct', 'cassaPct', 'ivaPct'].includes(chiave)) {
    const n = numero(valore); if (n === undefined) return
    if (n != null && n > 100) { toast('Una percentuale fino a 100'); render(); return }
    salva({ [chiave]: n })
  }
}

export function lvCoOpera(i: number, chiave: string, valore: string): void {
  const c = corrispettiviDi(L); const o = c.opere[i]; if (!o) return
  let patch: Partial<typeof o>
  if (chiave === 'idOpera') patch = { idOpera: String(valore), gManuale: null }
  else { const n = numero(valore); if (n === undefined) return; patch = chiave === 'valore' ? { valore: n } : { gManuale: n } }
  salva({ opere: c.opere.map((x, j) => (j === i ? { ...x, ...patch } : x)) })
}
export function lvCoOperaNuova(): void {
  const c = corrispettiviDi(L)
  let n = c.opere.length + 1
  while (c.opere.some((o) => o.id === `op${n}`)) n++
  // la prima opera teneva il totale del computo da sola: con due opere il valore va scritto
  const opere = c.opere.length === 1 && c.opere[0].valore == null ? [{ ...c.opere[0], valore: valoreComputo() || null }] : c.opere
  salva({ opere: [...opere, { id: `op${n}`, idOpera: 'S.03', valore: null }] }, 'Un\'opera in più: scegli l\'ID e scrivi il suo valore')
}
export function lvCoOperaTogli(i: number): void {
  const c = corrispettiviDi(L); if (c.opere.length < 2) return
  const via = c.opere[i]?.id
  salva({ opere: c.opere.filter((_, j) => j !== i), prestazioni: c.prestazioni.map((p) => (p.opere ? { ...p, opere: p.opere.filter((x) => x !== via) } : p)) })
}

export function lvCoPrest(codice: string, acceso: boolean): void {
  const c = corrispettiviDi(L)
  const prestazioni: PrestazioneCorr[] = acceso
    ? (c.prestazioni.some((p) => p.codice === codice) ? c.prestazioni : [...c.prestazioni, { codice }])
    : c.prestazioni.filter((p) => p.codice !== codice)
  salva({ prestazioni })
}
export function lvCoQ(codice: string, valore: string): void {
  const n = numero(valore); if (n === undefined) return
  const c = corrispettiviDi(L)
  salva({ prestazioni: c.prestazioni.map((p) => (p.codice === codice ? { ...p, qManuale: n } : p)) })
}
export function lvCoTipiche(gruppo: string): void {
  const codici = PRESTAZIONI_TIPICHE[gruppo]; if (!codici) return
  const c = corrispettiviDi(L)
  const nuove = codici.filter((k) => !c.prestazioni.some((p) => p.codice === k)).map((codice) => ({ codice }))
  salva({ prestazioni: [...c.prestazioni, ...nuove] }, nuove.length ? `${nuove.length} prestazioni aggiunte: togli quelle che non servono` : 'Ci sono già tutte')
}

/** Le spese tecniche nel QE dell'ultimo computo, come rimando ai corrispettivi. */
export function lvCoQE(): void {
  const r = computoCorrispettivi(L)
  if (!r) { toast('Serve un computo, con il suo quadro economico'); return }
  const qe = normalizzaQE(r.qe)
  const righe = righeCorrispettiviQE(qe, corrispettiviDi(L))
  if (!righe) { toast('Il quadro economico ha già la riga dei corrispettivi: segue da sola'); return }
  aggiorna((l) => impostaQE(l, r.id, { ...qe, righeB: righe }), 'Spese tecniche nel quadro economico, con cassa e IVA')
}

export function lvCoStampa(): void {
  const c = corrispettiviDi(L)
  if (!c.prestazioni.length) { toast('Scegli prima le prestazioni'); return }
  stampaHtml('Corrispettivi professionali', corrispettiviHTML(L, c, calcolaCorrispettivi(c, valoreComputo()), oggi()))
}
