/**
 * COMANDI — quadro economico, offerte, preventivi da file e lista da compilare.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { leggiNumeroTesto } from '../../shared/campo-numero'
import { aggiornaRigaParcella, categorieQE, esitoParcella, importiAtti, impostaOfferte, impostaQE, nomeRevisione, parcelleDi, promuoviAContratto, quadroScritto, revisione, righeParcellaQE, sigla } from '../../shared/lavoro'
import { type Offerta, leggiColonnaPrezzi } from '../../shared/offerte'
import { abbinaPreventivo, leggiPreventivo, listaDaCompilareAOA, nomeDaFile, offerenteDalFoglio } from '../../shared/preventivi'
import { type ModificaQuadro, ivaPerCategoria, modificaQuadro } from '../../shared/quadro-comandi'
import type { QuadroEconomico } from '../../shared/quadro-economico'
import { openModal } from '../../shared/ui/components/modal'
import { salvaFile } from '../../shared/ui/scarica'
import { loadXLSX } from '../../shared/vendor'
import { stampaDocumento, vociPerStampa } from './comandi-stampe'
import { campo, finestra } from './finestre'
import { apri } from './main'
import { fmt } from './schermata'
import { L, aggiorna, corrente, esc, impostaCorrente, oggi, render, rev, toast } from './stato'

/* ── Quadro economico e offerte ────────────────────────────────────────── */

/** Il quadro di una revisione, come si modifica: quello di una perizia parte da quello di progetto. */
export function qeDi(revId: string): QuadroEconomico { return quadroScritto(L, revisione(L, revId)) }
function cambia(revId: string, m: ModificaQuadro): void {
  try { const { qe, avviso } = modificaQuadro(qeDi(revId), m); aggiorna((l) => impostaQE(l, revId, qe), avviso) } catch (e) { toast((e as Error).message); render() }
}
export const lvQE = (revId: string, i: number, campo: string, valore: string): void => cambia(revId, { azione: 'riga', i, campo, valore })
export function lvQESic(revId: string, testo: string): void {
  const n = leggiNumeroTesto(String(testo).trim() || '0'); if (n == null || !Number.isFinite(n)) { toast('Numero non valido'); render(); return }
  aggiorna((l) => impostaQE(l, revId, { ...qeDi(revId), sicurezzaExtra: n }))
}
/** Il totale dell'intervento fisso (vuoto = nessuno): le righe per differenza lo fanno tornare. */
export const lvQEFisso = (revId: string, valore: string): void => cambia(revId, { azione: 'fisso', valore })
export const lvQEDifferenza = (revId: string): void => cambia(revId, { azione: 'differenza' })
export const lvQENuova = (revId: string): void => cambia(revId, { azione: 'nuova' })
export const lvQETogli = (revId: string, i: number): void => cambia(revId, { azione: 'togli', i })
export const lvQESposta = (revId: string, i: number, d: number): void => cambia(revId, { azione: 'sposta', i, valore: String(d) })
export const lvQETipiche = (revId: string): void => cambia(revId, { azione: 'tipiche' })
/** Il quadro scritto a mano quando il computo non c'era («Dati per i documenti»): le sue righe passano a questa revisione. */
export function lvQEDaMano(revId: string): void {
  const m = importiAtti(L).qe; if (!m) return
  aggiorna((l) => impostaQE(l, revId, m), 'Le somme a disposizione scritte a mano ora sono qui, sui lavori del computo')
}
/** Una riga di IVA per ogni categoria del computo, al 10%: l'aliquota si cambia riga per riga. */
export function lvQEIvaCat(revId: string): void {
  const qe = qeDi(revId)
  const cat = categorieQE(revisione(L, revId), 1)
  if (!Object.keys(cat).length) { toast('Le voci del computo non hanno categorie'); return }
  const x = ivaPerCategoria(qe, Object.keys(cat))
  aggiorna((l) => impostaQE(l, revId, x.qe), x.avviso!)
}
/** Le spese tecniche da una parcella: l'importo copiato (la riga ricorda la parcella), con cassa e IVA. */
export function lvQEParcella(revId: string, parcId: string): void {
  const p = parcelleDi(L).find((x) => x.id === parcId); if (!p) return
  const qe = qeDi(revId)
  const righe = righeParcellaQE(qe, p, esitoParcella(L, p).totale)
  if (!righe) { toast(`Il quadro ha già la riga della parcella «${p.nome}»`); return }
  aggiorna((l) => impostaQE(l, revId, { ...qe, righeB: righe }), `Spese tecniche dalla parcella «${p.nome}», con cassa e IVA`)
}
/** La riga presa da una parcella, riportata a quello che la parcella dà oggi. */
export function lvQEAggiornaParcella(revId: string, i: number): void {
  const qe = qeDi(revId)
  aggiorna((l) => impostaQE(l, revId, aggiornaRigaParcella(l, qe, i)), `Importo aggiornato dalla parcella (${nomeRevisione(revisione(L, revId))})`)
}
/** La riga non ricorda più la parcella: l'importo resta, scritto. */
export function lvQEScollega(revId: string, i: number): void {
  const qe = qeDi(revId); const r = qe.righeB[i]; if (!r) return
  r.parcella = undefined
  aggiorna((l) => impostaQE(l, revId, qe), 'La riga non segue più la parcella: l\'importo resta scritto')
}

export const offerteDi = (revId: string): Offerta[] => JSON.parse(JSON.stringify(revisione(L, revId).offerte || []))
export function lvOffNuova(revId: string): void {
  const o = offerteDi(revId)
  aggiorna((l) => impostaOfferte(l, revId, [...o, { id: `off-${Date.now().toString(36)}`, nome: `Offerta ${o.length + 1}`, data: oggi() }]))
}
export function lvOff(revId: string, i: number, k: string, testo: string): void {
  const o = offerteDi(revId); const x = o[i]; if (!x) return
  const t = String(testo).trim()
  if (k === 'ribassoPct') { const n = t ? leggiNumeroTesto(t) : null; if (n != null && !(n >= 0 && n < 100)) { toast('Ribasso non valido'); render(); return } x.ribassoPct = n }
  else (x as unknown as Record<string, string>)[k] = t
  aggiorna((l) => impostaOfferte(l, revId, o))
}
export function lvOffPrezzi(revId: string, i: number, testo: string): void {
  const o = offerteDi(revId); const x = o[i]; if (!x) return
  const voci = vociPerStampa(revisione(L, revId)).filter((v) => !v.sicurezza)
  const col = leggiColonnaPrezzi(testo)
  const prezzi: Record<string, number> = { ...(x.prezzi || {}) }
  voci.forEach((v, j) => { const p = col[j]; if (p != null) prezzi[v.codice] = p })
  x.prezzi = prezzi
  aggiorna((l) => impostaOfferte(l, revId, o), `${col.filter((p) => p != null).length} prezzi letti`)
}
export function lvOffTogli(revId: string, i: number): void { aggiorna((l) => impostaOfferte(l, revId, offerteDi(revId).filter((_, j) => j !== i))) }
/** Dall'offerta scelta nasce il contratto: il suo ribasso, o i suoi prezzi (per articolo). */
/* ── I preventivi da file e la lista da compilare ─────────────────────── */

export type LibXlsxLettura = {
  read: (d: ArrayBuffer, o: Record<string, unknown>) => { SheetNames: string[]; Sheets: Record<string, unknown> }
  utils: { sheet_to_json: (ws: unknown, o: Record<string, unknown>) => unknown[][]; book_new: () => unknown; aoa_to_sheet: (a: unknown[][]) => Record<string, unknown>; book_append_sheet: (wb: unknown, ws: unknown, n: string) => void }
  write: (wb: unknown, o: Record<string, unknown>) => ArrayBuffer
}
export async function libXlsx(): Promise<LibXlsxLettura> { await loadXLSX(); return (window as unknown as { XLSX: LibXlsxLettura }).XLSX }

/** Sceglie un file dal disco (un input creato al volo: nessun campo fisso nella pagina). */
export function scegliFile(accept: string): Promise<File | null> {
  return new Promise((ok) => {
    const inp = document.createElement('input')
    inp.type = 'file'; inp.accept = accept; inp.style.display = 'none'
    inp.addEventListener('change', () => { ok(inp.files?.[0] ?? null); inp.remove() })
    document.body.appendChild(inp); inp.click()
  })
}

/**
 * IL PREVENTIVO DI UN'IMPRESA, DA FILE (Excel, CSV): si leggono le righe, si
 * abbinano alle voci (per codice, poi per descrizione) e prima di salvare si
 * mostra che cosa è successo — gli abbinamenti per descrizione da controllare,
 * i prezzi mancanti, le lavorazioni in più. `i` = l'offerta da aggiornare, o
 * nessuna per un'offerta nuova.
 */
export async function lvOffDaFile(revId: string, i?: number): Promise<void> {
  const f = await scegliFile('.xlsx,.xls,.ods,.csv')
  if (!f) return
  const r = revisione(L, revId)
  let griglia: unknown[][]
  try {
    const X = await libXlsx()
    const wb = X.read(await f.arrayBuffer(), { type: 'array' })
    griglia = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' })
  } catch (e) { toast('Non riesco a leggere il file: ' + ((e as Error).message || e)); return }
  let righe
  try { righe = leggiPreventivo(griglia) } catch (e) { toast((e as Error).message); return }
  const voci = vociPerStampa(r)
  const e = abbinaPreventivo(righe, voci)
  const o = offerteDi(revId)
  const nome = (i != null ? o[i]?.nome : null) || offerenteDalFoglio(griglia) || nomeDaFile(f.name)
  const perDescr = e.abbinate.filter((a) => a.modo === 'descrizione')
  const lista = (x: string[]): string => `<ul class="lv-nota">${x.slice(0, 12).map((t) => `<li>${t}</li>`).join('')}${x.length > 12 ? `<li>… e altre ${x.length - 12}</li>` : ''}</ul>`
  const v = await finestra(`Preventivo da ${esc(f.name)}`, `
    ${campo('nome', 'Offerente', nome)}
    <p class="lv-nota"><b>${righe.length}</b> righe con un prezzo · <b>${e.abbinate.length - perDescr.length}</b> voci abbinate per codice · <b>${perDescr.length}</b> per descrizione · <b>${e.mancanti.length}</b> voci senza prezzo · <b>${e.extra.length}</b> lavorazioni in più.</p>
    ${perDescr.length ? `<p class="lv-nota"><b>Da controllare</b> — abbinate per somiglianza della descrizione:</p>${lista(perDescr.map((a) => `${esc(a.codice)} ${esc(a.descrizioneVoce)} ← «${esc(a.riga.descrizione.slice(0, 80))}» (${Math.round(a.somiglianza * 100)}%) € ${fmt(a.riga.prezzo ?? 0)}`))}` : ''}
    ${e.mancanti.length ? `<p class="lv-nota"><b>Senza prezzo</b> — l'offerta resta incompleta finché non si scrivono (o si dà un ribasso unico):</p>${lista(e.mancanti.map((c) => esc(c)))}` : ''}
    ${e.extra.length ? `<p class="lv-nota"><b>Lavorazioni in più</b> dell'impresa, che il computo non ha: si conservano da leggere, non entrano nel confronto.</p>${lista(e.extra.map((x) => `${esc(x.descrizione.slice(0, 80))}${x.prezzo != null ? ` — € ${fmt(x.prezzo)}` : ''}`))}` : ''}
    <p class="lv-nota">Il confronto si fa sulle quantità del computo, uguali per tutti.${e.importoDichiarato != null ? ` L'impresa ha scritto un totale di € ${fmt(e.importoDichiarato)} sulle sue quantità: si conserva per confronto.` : ''}</p>`, i != null ? 'Aggiorna i prezzi' : 'Aggiungi l\'offerta')
  if (!v) return
  const daControllare = Object.fromEntries(perDescr.map((a) => [a.codice, { descrizione: a.riga.descrizione, somiglianza: a.somiglianza }]))
  const dati: Partial<Offerta> = {
    nome: v.nome.trim() || nome, prezzi: e.prezzi, fonte: f.name, importoDichiarato: e.importoDichiarato,
    extra: e.extra.map((x) => ({ descrizione: x.descrizione, ...(x.um ? { um: x.um } : {}), ...(x.quantita != null ? { quantita: x.quantita } : {}), ...(x.prezzo != null ? { prezzo: x.prezzo } : {}), ...(x.importo != null ? { importo: x.importo } : {}) })),
    daControllare,
  }
  const nuove = i != null && o[i] ? o.map((x, j) => (j === i ? { ...x, ...dati } : x)) : [...o, { id: `off-${Date.now().toString(36)}`, data: oggi(), ...dati } as Offerta]
  aggiorna((l) => impostaOfferte(l, revId, nuove), `${dati.nome}: ${Object.keys(e.prezzi).length} prezzi dal preventivo`)
}

/** La lista delle lavorazioni da compilare, in Excel: si manda alle imprese, torna con i prezzi. */
export async function lvListaDaCompilare(revId?: string): Promise<void> {
  const r = revId ? revisione(L, revId) : rev(); if (!r) return
  const dg = L.dati as Record<string, string | undefined>
  const { aoa, colonne } = listaDaCompilareAOA(vociPerStampa(r), { oggetto: dg.oggetto, committente: dg.committente, comune: dg.comune })
  const X = await libXlsx()
  const wb = X.utils.book_new()
  const ws = X.utils.aoa_to_sheet(aoa as unknown[][])
  ws['!cols'] = colonne.map((wch) => ({ wch }))
  X.utils.book_append_sheet(wb, ws, 'Preventivo')
  salvaFile(`Lista delle lavorazioni e forniture ${sigla(r.numero)}.xlsx`, X.write(wb, { type: 'array', bookType: 'xlsx' }))
  toast('Lista da compilare salvata: si manda alle imprese, e il file compilato si rilegge con «⇩ Preventivo da file»')
}

export async function lvOffContratto(revId: string, i: number): Promise<void> {
  const r = revisione(L, revId); const o = (r.offerte || [])[i]; if (!o) return
  const conPrezzi = Object.keys(o.prezzi || {}).length > 0
  const ok = await openModal({ title: `Contratto con ${o.nome}`, message: conPrezzi ? 'Il contratto nasce a prezzi unitari: i prezzi offerti diventano quelli di contratto.' : `Il contratto nasce con il ribasso del ${fmt(o.ribassoPct ?? 0, 4)}%.`, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Crea il contratto', variant: 'accent', value: true }] })
  if (ok !== true) return
  const prezziOfferti: Record<string, number> = {}
  if (conPrezzi) for (const a of r.articoli) { if (a.sicurezza) continue; const p = o.prezzi![a.codice] ?? (o.ribassoPct != null && a.prezzo != null ? Math.round(a.prezzo * (1 - o.ribassoPct / 100) * 100) / 100 : undefined); if (p != null) prezziOfferti[a.id] = p }
  let id = ''
  aggiorna((l) => { const c = promuoviAContratto(l, revId, { data: o.data || oggi(), offerente: o.nome, ...(conPrezzi ? { prezziOfferti } : { ribassoPct: o.ribassoPct ?? 0 }) }); id = c.id; return c.lavoro }, `Contratto con ${o.nome}: in vigore`)
  if (id) apri(id)
}
/** La stampa di una revisione da una sua pagina (quadro economico, offerte): la pagina resta dov'è. */
export async function lvStampaRev(revId: string, tipo: string): Promise<void> {
  const prima = corrente
  impostaCorrente(revId)
  try { await stampaDocumento(tipo) } finally { impostaCorrente(prima) }
}
