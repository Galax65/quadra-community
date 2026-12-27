/**
 * I COMANDI DELLA PAGINA DELLE PARCELLE (pagina.ts), per Lavoro e per lo strumento Corrispettivi: chi
 * tiene le parcelle dà una «casa» (dove si leggono, come si cambiano, come si stampa) e riceve i
 * comandi lvCo… da esporre alla pagina. Ogni campo salva da solo; i numeri si leggono all'italiana e un
 * campo vuoto torna al valore della tavola (G, Q) o a quello proposto (spese).
 */
import { leggiNumeroTesto } from '../campo-numero'
import { type EsitoCorr, type FonteValore, type PrestazioneCorr, PRESTAZIONI_TIPICHE } from './calcolo'
import type { VistaPrestazioni } from './pagina'
import { type Ctu, type RigaCtu, type SpesaCtu, POSIZIONI, TERMINE_MAX, VACAZIONI, materiaDi, piuGiorni } from './ctu'
import { TABELLE_CTU } from './tavole-ctu'
import { type Confronto140, type Privata, type RigaPrivata, MODI_RIGA } from './privata'
import { TIPICHE_140, Z1_140, Z2_140 } from './tavole-140'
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
  /** Da dove prende i lavori una riga nuova a percentuale: di solito l'ultimo computo. */
  fonteLavori?: () => FonteValore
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
    if (motivo !== 'privato' && motivo !== 'ctu' && !MOTIVI_PARCELLA.some((m) => m.id === motivo)) return
    const id = casa.nuova({ motivo: motivo as MotivoParcella, data: casa.oggi() }, motivo === 'ctu' ? 'Parcella nuova: scegli la materia dell\'accertamento, o le vacazioni' : motivo === 'privato' ? 'Parcella nuova: scrivi le prestazioni, e come si paga ognuna' : `Parcella nuova: scegli le opere, ${casa.conRevisioni() ? 'da dove viene il loro valore' : 'il loro valore'} e le prestazioni`)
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
    if (setPrivata(chiave, valore) || setCtu(chiave, valore)) return
    if (chiave === 'motivo') { if (MOTIVI_PARCELLA.some((m) => m.id === valore)) salva({ motivo: valore as MotivoParcella }); return }
    if (chiave === 'appaltoIntegrato' || chiave === 'bim' || chiave === 'contabilita143') { salva({ [chiave]: valore ? true : undefined }); return }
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
  // ── L'incarico privato (privata.ts) ──────────────────────────────────────────
  const salvaPrivata = (patch: Partial<Privata>, altro: Partial<Parcella> = {}): void => { const c = corrente(); if (c?.privata) salva({ ...altro, privata: { ...c.privata, ...patch } }) }
  /** I campi di sola parcella privata; true se `chiave` era una di quelle. */
  function setPrivata(chiave: string, valore: string): boolean {
    const x = corrente()?.privata; if (!x) return false
    if (chiave === 'motivo') return true
    // le spese sono una percentuale o un importo: chi scrive l'una toglie l'altro
    if (chiave === 'speseImporto') { const n = numero(valore); if (n !== undefined) salvaPrivata({ speseImporto: n }, n == null ? {} : { spesePct: null }); return true }
    if (chiave === 'spesePct' && valore.trim() && x.speseImporto != null) { const n = numero(valore); if (n != null) { if (n > 100) { casa.toast('Una percentuale fino a 100'); casa.render() } else salvaPrivata({ speseImporto: null }, { spesePct: n }) } return true }
    if (chiave === 'ritenuta') { salvaPrivata({ ritenutaPct: valore ? 20 : null }); return true }
    if (chiave === 'ritenutaPct') { const n = numero(valore); if (n === undefined) return true; if (n != null && n > 100) { casa.toast('Una percentuale fino a 100'); casa.render() } else salvaPrivata({ ritenutaPct: n }); return true }
    if (chiave === 'equo') { salvaPrivata({ equo: valore === 'si' || valore === 'no' ? valore : undefined }); return true }
    if (chiave === 'confronto') { salvaPrivata({ confronto: valore ? { opere: [{ id: 'o1', tipo: 'E3' }], prestazioni: [] } : undefined }); return true }
    return false
  }
  const primoLibero = (pre: string, ids: string[]): string => { let n = 1; while (ids.includes(`${pre}${n}`)) n++; return `${pre}${n}` }
  const lavoriDi = (rr: RigaPrivata[]): Partial<RigaPrivata> => { const r = rr.find((x) => x.modo === 'percentuale'); return r ? { fonte: r.fonte, base: r.base } : { fonte: casa.fonteLavori?.() ?? { da: 'mano' } } }
  function lvCoRigaNuova(modo: string): void {
    const x = corrente()?.privata, m = MODI_RIGA.find((y) => y.id === modo)?.id; if (!x || !m) return
    salvaPrivata({ righe: [...x.righe, { id: primoLibero('r', x.righe.map((r) => r.id)), descrizione: '', modo: m, ...(m === 'percentuale' ? lavoriDi(x.righe) : {}) }] })
  }
  function lvCoRiga(i: number, chiave: string, valore: string): void {
    const x = corrente()?.privata, r = x?.righe[i]; if (!x || !r) return
    let patch: Partial<RigaPrivata>
    if (chiave === 'descrizione') patch = { descrizione: String(valore).trim() }
    else if (chiave === 'fuori140') patch = { fuori140: valore ? true : undefined }
    else if (chiave === 'modo') { const m = MODI_RIGA.find((y) => y.id === valore)?.id; if (!m) return; patch = { modo: m, ...(m === 'percentuale' && r.base == null && !r.fonte ? lavoriDi(x.righe) : {}) } }
    else if (chiave === 'importo' || chiave === 'base' || chiave === 'pct' || chiave === 'quantita' || chiave === 'prezzo') { const n = numero(valore); if (n === undefined) return; if (chiave === 'pct' && n != null && n > 100) { casa.toast('Una percentuale fino a 100'); casa.render(); return } patch = { [chiave]: n } }
    else return
    salvaPrivata({ righe: x.righe.map((y, j) => (j === i ? { ...y, ...patch } : y)) })
  }
  function lvCoRigaTogli(i: number): void { const x = corrente()?.privata; if (x && x.righe.length > 1) salvaPrivata({ righe: x.righe.filter((_, j) => j !== i) }) }
  const salva140 = (patch: Partial<Confronto140>): void => { const c = corrente()?.privata?.confronto; if (c) salvaPrivata({ confronto: { ...c, ...patch } }) }
  /** Le opere del confronto: «tipo», «valore», «nuova», «togli». */
  function lvCo140Opera(i: number, che: string, valore: string): void {
    const c = corrente()?.privata?.confronto; if (!c) return
    if (che === 'nuova') { salva140({ opere: [...c.opere, { id: primoLibero('o', c.opere.map((o) => o.id)), tipo: 'S2' }] }); return }
    const o = c.opere[i]; if (!o) return
    if (che === 'togli') {
      if (c.opere.length < 2) return
      const opere = c.opere.filter((_, j) => j !== i)
      salva140({ opere, prestazioni: c.prestazioni.flatMap((p) => { if (!p.opere) return [p]; const su = p.opere.filter((x) => x !== o.id); return su.length ? [{ ...p, opere: su }] : [] }) })
      return
    }
    let patch: Partial<typeof o>
    if (che === 'tipo') { if (!Z1_140.some((z) => z.id === valore)) return; patch = { tipo: valore } }
    else { const n = numero(valore); if (n === undefined) return; patch = { valore: n } }
    salva140({ opere: c.opere.map((x, j) => (j === i ? { ...x, ...patch } : x)) })
  }
  /** Una prestazione del confronto, per tutte le opere o per una sola. */
  function lvCo140Prest(codice: string, acceso: boolean, opera?: string): void {
    const c = corrente()?.privata?.confronto; if (!c || !Z2_140.some((z) => z.codice === codice)) return
    const c0 = c.prestazioni.find((p) => p.codice === codice), tutte = c.opere.map((o) => o.id)
    if (!opera) { salva140({ prestazioni: acceso ? (c0 ? c.prestazioni : [...c.prestazioni, { codice }]) : c.prestazioni.filter((p) => p.codice !== codice) }); return }
    if (!c0) return
    const su = tutte.filter((x) => (x === opera ? acceso : (c0.opere ?? tutte).includes(x)))
    salva140({ prestazioni: su.length ? c.prestazioni.map((p) => (p === c0 ? (su.length === tutte.length ? { codice } : { codice, opere: su }) : p)) : c.prestazioni.filter((p) => p !== c0) })
  }
  function lvCo140Tipiche(gruppo: string): void {
    const c = corrente()?.privata?.confronto, g = TIPICHE_140[gruppo]; if (!c || !g) return
    salva140({ prestazioni: [...c.prestazioni, ...g.codici.filter((k) => !c.prestazioni.some((p) => p.codice === k)).map((codice) => ({ codice }))] })
  }

  // ── La consulenza d'ufficio (ctu.ts) ─────────────────────────────────────────
  const salvaCtu = (patch: Partial<Ctu>): void => { const c = corrente(); if (c?.ctu) salva({ ctu: { ...c.ctu, ...patch } }) }
  const no = (msg: string): void => { casa.toast(msg); casa.render() }
  /** Una data gg/mm/aaaa che esiste, o vuota: undefined se non va (e lo dice). */
  function data(v: string): string | null | undefined { const t = v.trim(); if (!t) return null; const d = piuGiorni(t, 0); if (!d) { no('Una data come 31/12/2026'); return undefined } return d }
  /** I campi di sola parcella CTU; true se `chiave` era una di quelle. */
  function setCtu(chiave: string, valore: string): boolean {
    const x = corrente()?.ctu; if (!x) return false
    if (['motivo', 'spesePct', 'scontoPct'].includes(chiave)) return true
    if (chiave === 'ritardo') { salvaCtu({ ritardo: valore ? true : undefined }); return true }
    if (chiave === 'ritenuta') { salvaCtu({ ritenutaPct: valore ? 20 : null }); return true }
    if (chiave === 'fine') { const d = data(valore); if (d !== undefined) salvaCtu({ fine: d ?? undefined }); return true }
    // il termine breve propone l'aumento più alto che la legge ammette
    if (chiave === 'termine') { salvaCtu(valore === '5' || valore === '15' ? { termine: valore, terminePct: TERMINE_MAX[valore] } : { termine: undefined, terminePct: null }); return true }
    const tetti: Partial<Record<string, number>> = { urgenzaPct: 20, terminePct: TERMINE_MAX[x.termine ?? '5'], eccezionalePct: 100, quotaPct: 100, ritenutaPct: 100, componenti: 20, acconti: Infinity }
    const tetto = tetti[chiave]; if (tetto === undefined) return false
    const n = numero(valore); if (n === undefined) return true
    if (n != null && n > tetto) { no(`Al massimo ${tetto}`); return true }
    if (chiave === 'componenti' && n != null && (n < 1 || n % 1)) { no('Quante persone, te compreso: 2, 3…'); return true }
    salvaCtu({ [chiave]: n, ...(chiave === 'componenti' && (n ?? 1) < 2 ? { quotaPct: null } : {}) }); return true
  }
  const materiaNota = (x: Ctu, id: string): boolean => id === VACAZIONI || !!materiaDi(TABELLE_CTU.find((t) => t.id === x.tabella) ?? null, id)
  function lvCoCtuRigaNuova(materia: string): void {
    const x = corrente()?.ctu; if (!x || !materiaNota(x, materia)) return
    salvaCtu({ righe: [...x.righe, { id: primoLibero('r', x.righe.map((r) => r.id)), descrizione: '', materia }] })
  }
  function lvCoCtuRiga(i: number, chiave: string, valore: string): void {
    const x = corrente()?.ctu; if (!x?.righe[i]) return
    let patch: Partial<RigaCtu>
    if (chiave === 'descrizione') patch = { descrizione: String(valore).trim() }
    else if (chiave === 'materia') { if (!materiaNota(x, valore)) return; patch = { materia: valore } }
    else if (chiave === 'stima') patch = { stima: valore === 'sommaria' || valore === 'giudizio' ? valore : undefined }
    else if (chiave === 'posizione') { const y = POSIZIONI.find((z) => z.id === valore)?.id; if (!y) return; patch = { posizione: y } }
    else if (['valore', 'importo', 'ore', 'giorni', 'oreUdienza'].includes(chiave)) { const n = numero(valore); if (n === undefined) return; if (chiave === 'giorni' && n != null && n % 1) { no('I giorni sono un numero intero'); return } patch = { [chiave]: n } }
    else return
    salvaCtu({ righe: x.righe.map((y, j) => (j === i ? { ...y, ...patch } : y)) })
  }
  function lvCoCtuRigaTogli(i: number): void { const x = corrente()?.ctu; if (x && x.righe.length > 1) salvaCtu({ righe: x.righe.filter((_, j) => j !== i) }) }
  function lvCoCtuSpesaNuova(): void { const x = corrente()?.ctu; if (x) salvaCtu({ spese: [...x.spese, { id: primoLibero('s', x.spese.map((s) => s.id)), descrizione: '' }] }) }
  function lvCoCtuSpesa(i: number, chiave: string, valore: string): void {
    const x = corrente()?.ctu; if (!x?.spese[i]) return
    let patch: Partial<SpesaCtu>
    if (chiave === 'descrizione') patch = { descrizione: String(valore).trim() }
    else if (chiave === 'data') { const d = data(valore); if (d === undefined) return; patch = { data: d ?? undefined } }
    else if (chiave === 'importo') { const n = numero(valore); if (n === undefined) return; patch = { importo: n } }
    else if (chiave === 'viaggio' || chiave === 'esclusa') patch = { [chiave]: valore ? true : undefined }
    else return
    salvaCtu({ spese: x.spese.map((y, j) => (j === i ? { ...y, ...patch } : y)) })
  }
  function lvCoCtuSpesaTogli(i: number): void { const x = corrente()?.ctu; if (x) salvaCtu({ spese: x.spese.filter((_, j) => j !== i) }) }

  function lvCoStampa(): void {
    const c = corrente()
    if (c?.privata || c?.ctu) {
      const e = esitoDi(c, casa.valuta)
      if (!e.totale) casa.toast(c.ctu ? 'Scrivi prima almeno un accertamento con il suo onorario' : 'Scrivi prima almeno una prestazione con il suo compenso')
      else casa.stampa(`Compenso — ${c.nome}`, c, e)
      return
    }
    if (!c || (!c.prestazioni.length && c.importoManuale == null)) { casa.toast('Scegli prima le prestazioni, o scrivi il corrispettivo'); return }
    casa.stampa(`Corrispettivi — ${c.nome}`, c, esitoDi(c, casa.valuta))
  }

  return {
    corrente, salva, vista: (): VistaPrestazioni => vista,
    comandi: { lvCoApri, lvCoVista, lvCoNuova, lvCoCopia, lvCoDefinisci, lvCoRiapri, lvCoSet, lvCoOpera, lvCoOperaNuova, lvCoOperaTogli, lvCoPrest, lvCoCella, lvCoQ, lvCoTipiche, lvCoStampa, lvCoRigaNuova, lvCoRiga, lvCoRigaTogli, lvCo140Opera, lvCo140Prest, lvCo140Tipiche, lvCoCtuRiga, lvCoCtuRigaNuova, lvCoCtuRigaTogli, lvCoCtuSpesa, lvCoCtuSpesaNuova, lvCoCtuSpesaTogli },
  }
}
