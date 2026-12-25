/**
 * I COMANDI DELLA PAGINA DELLE PARCELLE (pagina.ts), per Lavoro e per lo strumento Corrispettivi: chi
 * tiene le parcelle dà una «casa» (dove si leggono, come si cambiano, come si stampa) e riceve i
 * comandi lvCo… da esporre alla pagina. Ogni campo salva da solo; i numeri si leggono all'italiana e un
 * campo vuoto torna al valore della tavola (G, Q) o a quello proposto (spese).
 */
import { leggiNumeroTesto } from '../campo-numero'
import { type EsitoCorr, type FonteValore, type PrestazioneCorr, PRESTAZIONI_TIPICHE } from './calcolo'
import type { VistaPrestazioni } from './pagina'
import { type MotivoParcella, type NuovaParcella, type Parcella, type Valuta, MOTIVI_PARCELLA, definisciIn, esitoDi, impostaIn, riapriIn } from './parcelle'

export interface CasaParcelle {
  parcelle: () => Parcella[]
  /** Cambia le parcelle, ridisegna, e dice il messaggio. */
  cambia: (f: (pp: Parcella[]) => Parcella[], messaggio?: string) => void
  /** Una parcella nuova, o la copia di `da`: il suo id, o '' se non è riuscita. */
  nuova: (o: NuovaParcella & { da?: string }, messaggio: string) => string
  valuta: Valuta
  /** Dentro un lavoro i valori possono venire da una revisione. */
  conRevisioni: () => boolean
  stampa: (titolo: string, p: Parcella, e: EsitoCorr) => void
  render: () => void
  toast: (messaggio: string) => void
  oggi: () => string
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- il tipo è l'elenco dei comandi, qui sotto
export function comandiParcelle(casa: CasaParcelle) {
  /** La parcella aperta nella pagina: quella scelta, o l'ultima. E quali gruppi di prestazioni sono aperti. */
  let aperta: string | null = null
  let vista: VistaPrestazioni = 'auto'
  function corrente(): Parcella | null {
    const pp = casa.parcelle()
    return pp.find((p) => p.id === aperta) ?? pp.at(-1) ?? null
  }
  /** Un numero scritto in un campo: null se vuoto, undefined se non è un numero (e lo dice). */
  function numero(testo: string): number | null | undefined {
    const t = String(testo).trim()
    if (!t) return null
    const n = leggiNumeroTesto(t)
    if (n == null || !Number.isFinite(n) || n < 0) { casa.toast('Numero non valido'); casa.render(); return undefined }
    return n
  }
  function salva(patch: Partial<Parcella>, msg?: string): void {
    const p = corrente(); if (!p) return
    if (p.definita && Object.keys(patch).some((k) => !['nome', 'motivo', 'data'].includes(k))) { casa.toast('La parcella è definita: riaprila per cambiarla'); casa.render(); return }
    casa.cambia((pp) => impostaIn(pp, p.id, patch), msg)
  }

  function lvCoApri(id: string): void { aperta = id; vista = 'auto'; casa.render() }
  /** Apri tutto / chiudi tutto i gruppi di prestazioni. */
  function lvCoVista(v: string): void { vista = v === 'tutte' || v === 'nessuna' ? v : 'auto'; casa.render() }
  function lvCoNuova(motivo: string): void {
    if (!MOTIVI_PARCELLA.some((m) => m.id === motivo)) return
    const id = casa.nuova({ motivo: motivo as MotivoParcella, data: casa.oggi() }, `Parcella nuova: scegli le opere, ${casa.conRevisioni() ? 'da dove viene il loro valore' : 'il loro valore'} e le prestazioni`)
    if (id) { aperta = id; casa.render() }
  }
  function lvCoCopia(da: string): void {
    const src = casa.parcelle().find((p) => p.id === da); if (!src) return
    const id = casa.nuova({ motivo: src.motivo, nome: `${src.nome} (copia)`, data: casa.oggi(), da }, 'Copia fatta: cambia il motivo, il nome e quello che serve')
    if (id) { aperta = id; casa.render() }
  }
  function lvCoDefinisci(): void {
    const p = corrente(); if (!p) return
    casa.cambia((pp) => definisciIn(pp, p.id, casa.oggi(), casa.valuta), 'Parcella definita: i valori delle opere restano questi')
  }
  function lvCoRiapri(): void {
    const p = corrente(); if (!p) return
    casa.cambia((pp) => riapriIn(pp, p.id), casa.conRevisioni() ? 'Parcella riaperta: i valori tornano a seguire le loro fonti' : 'Parcella riaperta: si può cambiare')
  }
  function lvCoSet(chiave: string, valore: string): void {
    if (chiave === 'nome') { const t = String(valore).trim(); if (!t) { casa.toast('La parcella ha bisogno di un nome'); casa.render(); return } salva({ nome: t }); return }
    if (chiave === 'data') { salva({ data: String(valore).trim() || undefined }); return }
    if (chiave === 'motivo') { if (MOTIVI_PARCELLA.some((m) => m.id === valore)) salva({ motivo: valore as MotivoParcella }); return }
    if (chiave === 'appaltoIntegrato' || chiave === 'bim') { salva({ [chiave]: valore ? true : undefined }); return }
    if (chiave === 'importoManuale') { const n = numero(valore); if (n === undefined) return; salva({ importoManuale: n }, n == null ? 'Il corrispettivo torna quello calcolato' : 'Corrispettivo scritto a mano: il calcolo resta chiuso, per confronto'); return }
    if (['spesePct', 'scontoPct', 'cassaPct', 'ivaPct'].includes(chiave)) {
      const n = numero(valore); if (n === undefined) return
      if (n != null && n > 100) { casa.toast('Una percentuale fino a 100'); casa.render(); return }
      salva({ [chiave]: n })
    }
  }
  function lvCoOpera(i: number, chiave: string, valore: string): void {
    const c = corrente(); const o = c?.opere[i]; if (!c || !o) return
    let patch: Partial<typeof o>
    if (chiave === 'idOpera') patch = { idOpera: String(valore), gManuale: null }
    else { const n = numero(valore); if (n === undefined) return; patch = chiave === 'valore' ? { valore: n, valoriPer: undefined } : { gManuale: n } }
    salva({ opere: c.opere.map((x, j) => (j === i ? { ...x, ...patch } : x)) })
  }
  function lvCoOperaNuova(): void {
    const c = corrente(); if (!c) return
    let n = c.opere.length + 1
    while (c.opere.some((o) => o.id === `op${n}`)) n++
    // la nuova opera prende la stessa revisione della prima: poi si scelgono le categorie
    const f = c.opere[0]?.fonte
    const fonte: FonteValore = f && f.da !== 'mano' ? { da: f.da, rev: f.rev } as FonteValore : { da: 'mano' }
    salva({ opere: [...c.opere, { id: `op${n}`, idOpera: 'S.03', valore: null, fonte }] }, fonte.da === 'mano' ? 'Un\'opera in più: scegli l\'ID e scrivi il suo valore' : 'Un\'opera in più: scegli l\'ID e le categorie della revisione che le spettano')
  }
  function lvCoOperaTogli(i: number): void {
    const c = corrente(); if (!c || c.opere.length < 2) return
    const via = c.opere[i]?.id
    salva({ opere: c.opere.filter((_, j) => j !== i), prestazioni: c.prestazioni.map((p) => (p.opere ? { ...p, opere: p.opere.filter((x) => x !== via) } : p)) })
  }
  function lvCoPrest(codice: string, acceso: boolean): void {
    const c = corrente(); if (!c) return
    const prestazioni: PrestazioneCorr[] = acceso
      ? (c.prestazioni.some((p) => p.codice === codice) ? c.prestazioni : [...c.prestazioni, { codice }])
      : c.prestazioni.filter((p) => p.codice !== codice)
    salva({ prestazioni })
  }
  /** La casella di una prestazione per un'opera: la accende o la spegne solo lì. */
  function lvCoCella(codice: string, operaId: string, acceso: boolean): void {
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
  function lvCoQ(codice: string, valore: string): void {
    const n = numero(valore); if (n === undefined) return
    const c = corrente(); if (!c) return
    salva({ prestazioni: c.prestazioni.map((p) => (p.codice === codice ? { ...p, qManuale: n } : p)) })
  }
  function lvCoTipiche(gruppo: string): void {
    const codici = PRESTAZIONI_TIPICHE[gruppo]; if (!codici) return
    const c = corrente(); if (!c) return
    const nuove = codici.filter((k) => !c.prestazioni.some((p) => p.codice === k)).map((codice) => ({ codice }))
    vista = 'auto'
    salva({ prestazioni: [...c.prestazioni, ...nuove] }, nuove.length ? `${nuove.length} prestazioni aggiunte: togli quelle che non servono` : 'Ci sono già tutte')
  }
  function lvCoStampa(): void {
    const c = corrente()
    if (!c || (!c.prestazioni.length && c.importoManuale == null)) { casa.toast('Scegli prima le prestazioni, o scrivi il corrispettivo'); return }
    casa.stampa(`Corrispettivi — ${c.nome}`, c, esitoDi(c, casa.valuta))
  }

  return {
    corrente, salva, vista: (): VistaPrestazioni => vista,
    comandi: { lvCoApri, lvCoVista, lvCoNuova, lvCoCopia, lvCoDefinisci, lvCoRiapri, lvCoSet, lvCoOpera, lvCoOperaNuova, lvCoOperaTogli, lvCoPrest, lvCoCella, lvCoQ, lvCoTipiche, lvCoStampa },
  }
}
