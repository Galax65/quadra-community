/**
 * COMANDI — quadro economico, offerte, preventivi da file e lista da compilare.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { leggiNumeroTesto } from '../../shared/campo-numero'
import { aggiornaRigaParcella, categorieQE, esitoParcella, impostaOfferte, impostaQE, nomeRevisione, parcelleDi, promuoviAContratto, revisione, righeParcellaQE, sigla } from '../../shared/lavoro'
import { type Offerta, leggiColonnaPrezzi } from '../../shared/offerte'
import { abbinaPreventivo, leggiPreventivo, listaDaCompilareAOA, nomeDaFile, offerenteDalFoglio } from '../../shared/preventivi'
import { type RigaQE, inserisciRighe, integraRighe, normalizzaQE, riferimentiBase, righeBTipiche, righeDifferenza, righeIvaPerCategoria, togliRiga } from '../../shared/quadro-economico'
import { openModal } from '../../shared/ui/components/modal'
import { salvaFile } from '../../shared/ui/scarica'
import { loadXLSX } from '../../shared/vendor'
import { stampaDocumento, vociPerStampa } from './comandi-stampe'
import { campo, finestra } from './finestre'
import { apri } from './main'
import { fmt } from './schermata'
import { L, aggiorna, corrente, esc, impostaCorrente, oggi, render, rev, toast } from './stato'

/* ── Quadro economico e offerte ────────────────────────────────────────── */

export function qeDi(revId: string): ReturnType<typeof normalizzaQE> { return normalizzaQE(revisione(L, revId).qe) }
export function lvQE(revId: string, i: number, k: string, testo: string): void {
  const qe = qeDi(revId); const r = qe.righeB[i]; if (!r) return
  const t = String(testo).trim()
  if (k === 'valore') { const n = leggiNumeroTesto(t || '0'); if (n == null || !Number.isFinite(n)) { toast('Numero non valido'); render(); return } r.valore = n }
  else if (k === 'tipo') {
    r.tipo = t === 'percentuale' || t === 'differenza' ? t : 'importo'
    if (r.tipo === 'percentuale' && !r.base) r.base = 'A'
    if (r.tipo !== 'percentuale') r.base = undefined
    if (r.tipo !== 'importo') r.parcella = undefined
    if (r.tipo === 'differenza') {
      // una riga sola per differenza: le altre tornano importi
      for (const x of qe.righeB) if (x !== r && x.tipo === 'differenza') { x.tipo = 'importo'; x.valore = 0 }
      r.valore = 0; if (!qe.totaleFisso) toast('Per differenza: scrivi il totale fisso dell\'intervento')
    }
  }
  else if (k === 'descrizione' || k === 'base') r[k] = t
  aggiorna((l) => impostaQE(l, revId, qe))
}
export function lvQESic(revId: string, testo: string): void {
  const n = leggiNumeroTesto(String(testo).trim() || '0'); if (n == null || !Number.isFinite(n)) { toast('Numero non valido'); render(); return }
  aggiorna((l) => impostaQE(l, revId, { ...qeDi(revId), sicurezzaExtra: n }))
}
/** Il totale dell'intervento fisso (vuoto = nessuno): le righe per differenza lo fanno tornare. */
export function lvQEFisso(revId: string, testo: string): void {
  const t = String(testo).trim()
  const n = t ? leggiNumeroTesto(t) : null
  if (t && (n == null || !Number.isFinite(n) || n <= 0)) { toast('Numero non valido'); render(); return }
  const qe = qeDi(revId)
  const senzaDiff = n != null && !qe.righeB.some((r) => r.tipo === 'differenza')
  aggiorna((l) => impostaQE(l, revId, { ...qe, totaleFisso: n }), senzaDiff ? 'Totale fisso: aggiungi una riga per differenza (imprevisti, arrotondamento) per farlo tornare' : undefined)
}
/** Imprevisti e arrotondamenti per differenza, in fondo: una riga che c'era già si rifà. */
export function lvQEDifferenza(revId: string): void {
  const qe = qeDi(revId)
  // le righe di imprevisti o arrotondamenti scritte prima: la riga per differenza le prende tutte
  const prima = qe.righeB.filter((r) => /imprevist|arrotondament/i.test(r.descrizione) && r.tipo !== 'differenza' && !qe.righeB.some((x) => riferimentiBase(x.base).some((t) => t.toUpperCase() === r.codice.toUpperCase()) && x.tipo === 'percentuale'))
  const restano = qe.righeB.filter((r) => !prima.includes(r))
  aggiorna((l) => impostaQE(l, revId, { ...qe, righeB: integraRighe(restano, righeDifferenza()) }),
    `${prima.length ? `Tolte ${prima.map((r) => `«${r.descrizione}»`).join(', ')}: ` : ''}${qe.totaleFisso ? 'imprevisti e arrotondamenti prendono quello che manca al totale fisso' : 'scrivi il totale fisso dell\'intervento'}`)
}
export function lvQENuova(revId: string): void {
  const qe = qeDi(revId)
  const riga: RigaQE = { codice: 'N1', descrizione: '', tipo: 'importo', valore: 0 }
  // una riga libera nuova va prima delle righe per differenza, che chiudono il quadro
  aggiorna((l) => impostaQE(l, revId, { ...qe, righeB: inserisciRighe(qe.righeB, [riga]) }))
}
/** Toglie una riga e i rimandi a lei (e le righe che vivevano solo di lei, lo dice). */
export function lvQETogli(revId: string, i: number): void {
  const qe = qeDi(revId)
  const { righe, tolte } = togliRiga(qe.righeB, i)
  aggiorna((l) => impostaQE(l, revId, { ...qe, righeB: righe }), tolte.length > 1 ? `Tolte anche le righe che si calcolavano solo su di lei: ${tolte.slice(1).map((x) => `«${x}»`).join(', ')}` : undefined)
}
/** Sposta una riga su (−1) o giù (+1): una base che rimanda a una riga dopo lo segnala la pagina. */
export function lvQESposta(revId: string, i: number, d: number): void {
  const qe = qeDi(revId); const j = i + d
  if (j < 0 || j >= qe.righeB.length) return
  const righe = [...qe.righeB]; [righe[i], righe[j]] = [righe[j], righe[i]]
  aggiorna((l) => impostaQE(l, revId, { ...qe, righeB: righe }))
}
/** Le righe tipiche: quelle che ci sono già (stessa descrizione) si rifanno al loro posto, le altre si aggiungono. */
export function lvQETipiche(revId: string): void {
  const qe = qeDi(revId)
  const ivaGia = qe.righeB.some((r) => /^iva sui lavori\b/i.test(r.descrizione.trim()))
  const diffGia = qe.righeB.some((r) => r.tipo === 'differenza')
  // le spese tecniche prese da una parcella ci sono già, con cassa e IVA: le generiche no
  const speseGia = qe.righeB.some((r) => r.parcella)
  const tipiche = righeBTipiche().filter((r) => !(ivaGia && /^iva sui lavori\b/i.test(r.descrizione)) && !(diffGia && r.tipo === 'differenza')
    && !(speseGia && /spese tecniche/i.test(r.descrizione)))
  aggiorna((l) => impostaQE(l, revId, { ...qe, righeB: integraRighe(qe.righeB, tipiche) }), 'Righe tipiche: quelle che c\'erano già sono rifatte al loro posto, le altre aggiunte')
}
/** Una riga di IVA per ogni categoria del computo, al 10%: l'aliquota si cambia riga per riga. */
export function lvQEIvaCat(revId: string): void {
  const qe = qeDi(revId)
  const cat = categorieQE(revisione(L, revId), 1)
  if (!Object.keys(cat).length) { toast('Le voci del computo non hanno categorie'); return }
  // le IVA sui lavori di prima (su A o sulle categorie) lasciano il posto a quelle nuove: niente doppioni
  const vecchie = qe.righeB.filter((r) => /^iva sui lavori\b/i.test(r.descrizione.trim()) && r.tipo === 'percentuale' && riferimentiBase(r.base).every((t) => /^(a|a1|a2)$/i.test(t) || /^cat:/i.test(t)))
  const restano = qe.righeB.filter((r) => !vecchie.includes(r))
  const dove = qe.righeB.findIndex((r) => vecchie.includes(r))
  // al posto della prima IVA tolta, con codici provvisori unici: il salvataggio rinumera e i rimandi seguono
  const righe = dove < 0 ? integraRighe(qe.righeB, righeIvaPerCategoria(cat), { sostituisci: false })
    : [...restano.slice(0, dove), ...righeIvaPerCategoria(cat).map((r, i) => ({ ...r, codice: `IVACAT${i + 1}` })), ...restano.slice(dove)]
  aggiorna((l) => impostaQE(l, revId, { ...qe, righeB: righe }), 'Una riga di IVA per categoria, al 10%: cambia l\'aliquota dove serve')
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
