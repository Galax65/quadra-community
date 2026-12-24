/**
 * COMANDI — il pannello prezzi a destra e il prezzario a tutta pagina.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { leggiNumeroTesto } from '../../shared/campo-numero'
import { leggiCampo } from '../../shared/compositore/misure-edit'
import { nomeConSigla, segnaVerificato, type AppuntiVoci, type Articolo, type Lavoro, cambiaArticoloVoci, copiaVoci, aggiungiRigaAnalisi, aggiungiVoce, contratto, modificaArticolo, modificaRigaAvanzamento, modificaVoce, registraPrezzario, rigaDi, sigla, spostaVoce, tipoDaVoce, voceDaArticolo } from '../../shared/lavoro'
import { leggiPredefiniti } from '../../shared/studio/predefiniti'
import { aggiornaRighePrezzario, fileArchivio, ricordaUltimo, salvaPrezzario, togliPrezzario, ultimoPrezzario } from '../../shared/prezzari/archivio'
import { sendToHub } from '../../shared/bus'
import { caricaPrezzario, cercaNelPrezzario, dimenticaPrezzario, prezzariDisponibili } from '../../shared/prezzari/carica'
import { articoloDaRiga } from '../../shared/prezzari/cerca-codici'
import { ordinaTrovate } from '../../shared/prezzari/cerca-simile'
import { type LibXlsx, leggiPrezzarioFile, riepilogoLettura } from '../../shared/prezzari/leggi-file'
import { parseProgettoQuadra } from '../../shared/progetto-quadra'
import { openModal } from '../../shared/ui/components/modal'
import { loadXLSX } from '../../shared/vendor'
import { type PriceRow } from '../computo/engine/types'
import { cercaStudio, chiediStudio, lvPerVoce } from './comandi-aiuto'
import { assegnaArticoloBim, bimSenzaScelta, inAssegnazioneBim } from './comandi-bim'
import { assegnaArticoloPdf, inAssegnazionePdf, pdfSenzaScelta } from './comandi-tavole'
import { copiaAppunti, incollaAppunti, selezionate } from './comandi-selezione'
import { finestraVoce, lvCambiaArticolo, misuraNelSalLibero } from './comandi-voci'
import { lvElAnalisi } from './comandi-elenco-analisi'
import { dimenticaScaffale, lvPrezziDaPrezzario } from './comandi-prezzi'
import { campo, finestra, scelta } from './finestre'
import { apAperta, revAperta } from './main'
import { BLOCCO, nuovoStatoPrezzario } from './prezzario-pagina'
import { type SchedaPrezzi, chiaveEstesa, filtraPrezzario } from './prezzi'
import { fmt } from './schermata'
import { $, L, aggiorna, apriMisure, av, corrente, esc, oggi, impostaCorrente, impostaFuocoDopo, pubblica, pz, render, rev, revDiAv, toast, vista } from './stato'

/* ── Il pannello prezzi ───────────────────────────────────────────────── */

/** «≡ Prezzi» nella barra: apre e chiude la colonna dei prezzi. */
export function lvPzAlterna(): void { pz.aperto = !pz.aperto; if (!pz.aperto) { pz.sostituisci = undefined; pz.assegnaBim = undefined } render() }
export function lvPzApri(scheda?: SchedaPrezzi): void { pz.aperto = true; if (scheda && scheda !== pz.scheda) { pz.scheda = scheda; pz.q = ''; trova(); if (scheda === 'altro' && !pz.altro) chiediStudio() } render() }
export function lvPzChiudi(): void { pz.aperto = false; pz.sostituisci = undefined; pz.assegnaBim = undefined; render() }
export function lvPzScheda(s: SchedaPrezzi): void { pz.scheda = s; pz.q = ''; pz.soloNp = false; if (s === 'prezzario' && !pz.prezzario) void scegliIniziale(); if (s === 'voce') { lvPerVoce(); return } if (s === 'altro' && !pz.altro) { chiediStudio(); cercaStudio() } render() }
export function lvPzSoloNp(on: boolean): void { pz.soloNp = on; render() }
export let _pzT: number | undefined
export function lvPzCerca(testo: string): void {
  pz.q = testo
  if (pz.scheda !== 'prezzario' && (pz.scheda !== 'altro' || pz.altro)) { render(); return }
  clearTimeout(_pzT)
  _pzT = window.setTimeout(() => { if (pz.scheda === 'altro') cercaStudio(); else trova(); render() }, 160)
}
export const MAX_SFOGLIA = 200
export function trova(): void {
  const base = filtraPrezzario(pz.righe, pz.filtri)
  if (!pz.q.trim()) { pz.trovate = base.slice(0, MAX_SFOGLIA); pz.nelTitolo = undefined; return }
  // prima le voci con le parole nel titolo, in ordine di codice; poi le altre (descrizione estesa, parole simili)
  const { titolo, altre } = ordinaTrovate(cercaNelPrezzario(base, pz.q, 80), pz.q)
  pz.trovate = [...titolo, ...altre]
  pz.nelTitolo = titolo.length
}
/** Un filtro del prezzario (vuoto = tolti tutti); scegliendo più in alto si azzera quello sotto. */
export function lvPzFiltro(campo: string, valore: string): void {
  if (!campo) pz.filtri = {}
  else {
    const f = { ...(pz.filtri || {}), [campo]: valore || undefined }
    if (campo === 'disciplina') { delete f.sistema; delete f.settore }
    if (campo === 'sistema') delete f.settore
    pz.filtri = f
  }
  trova(); render()
}

export async function aggiornaPrezzari(): Promise<void> {
  try { pz.prezzari = await prezzariDisponibili() } catch { pz.prezzari = [] }
}
/** Il prezzario da cui si parte: l'ultimo usato in questo lavoro, quello dello studio, o l'ultimo nel programma. */
export async function scegliIniziale(): Promise<void> {
  if (!pz.prezzari.length) await aggiornaPrezzari()
  const ult = L.prezzari.at(-1)?.id
  const ricordato = ultimoPrezzario()
  const id = [ult, leggiPredefiniti().prezzario, ricordato ? `arc:${ricordato}` : null].find((x) => x && pz.prezzari.some((p) => p.id === x)) || pz.prezzari[0]?.id
  if (id) await lvPzScegli(id)
}
export async function lvPzScegli(id: string): Promise<void> {
  if (!id) return
  if (!pz.prezzari.length) await aggiornaPrezzari()
  pz.prezzario = id; pz.righe = []; pz.trovate = []; pz.filtri = {}; pz.stato = 'Carico il prezzario…'
  render()
  try {
    const righe = await caricaPrezzario(id)
    if (pz.prezzario !== id) return
    pz.righe = righe
    pz.stato = `${righe.length.toLocaleString('it-IT')} voci${pz.q ? '' : ' · le prime in ordine di codice, oppure cerca'}`
    trova()
  } catch (e) { pz.stato = 'Prezzario non caricabile: ' + ((e as Error).message || e) }
  render()
}

/* ── Cambia articolo: il ＋ della colonna aggancia l'articolo alle voci scelte ── */

/** Le voci in attesa dell'articolo nuovo, se la modalità è accesa e il computo è ancora aperto. */
function vociDaSostituire(): string[] {
  const r = rev()
  if (!pz.sostituisci?.length || !r || av() || r.tipo !== 'computo' || r.stato !== 'aperta') { pz.sostituisci = undefined; return [] }
  return pz.sostituisci.filter((id) => r.voci.some((v) => v.id === id))
}
export function lvPzSostAnnulla(): void { pz.sostituisci = undefined; render() }
/** Aggancia l'articolo (dell'elenco, o da fuori) alle voci in attesa; avvisa se cambia l'unità di misura. */
async function sostituisciCon(a: string | Omit<Articolo, 'id'>, prezzario?: { id: string; nome: string; regione?: string; anno?: string }): Promise<void> {
  const r = rev(); const ids = vociDaSostituire(); if (!r || !ids.length) return
  const nuovo = typeof a === 'string' ? r.articoli.find((x) => x.id === a) : a
  if (!nuovo) return
  const vecchie = new Set(ids.map((id) => r.articoli.find((x) => x.id === r.voci.find((v) => v.id === id)?.articolo)?.um ?? ''))
  const diverse = [...vecchie].filter((u) => u !== nuovo.um)
  if (diverse.length) {
    const ok = await openModal({
      title: 'L\'unità di misura cambia',
      message: `Da ${diverse.map((u) => `«${u || '—'}»`).join(', ')} a «${nuovo.um || '—'}». Le misure restano quelle che ci sono: controlla che la quantità abbia ancora senso.`,
      actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Cambia lo stesso', variant: 'accent', value: true }],
    })
    if (!ok) return
  }
  const ok = aggiorna((l) => cambiaArticoloVoci(prezzario ? registraPrezzario(l, prezzario) : l, r.id, ids, a).lavoro,
    `${ids.length === 1 ? 'La voce ora è' : `${ids.length} voci ora sono`} ${nuovo.codice || nuovo.descrizione.slice(0, 40)}`)
  if (ok) { pz.sostituisci = undefined; render() }
}

/** Una voce nuova nella revisione aperta, da un articolo che viene da fuori. */
/** primaDi (trascinando dal pannello): la voce nasce prima di quella, o in fondo con null. */
export function prendi(a: Omit<Articolo, 'id'>, prezzario?: { id: string; nome: string; regione?: string; anno?: string }, primaDi?: string | null): void {
  if (inAssegnazioneBim()) { void assegnaArticoloBim(a, prezzario); return }
  if (bimSenzaScelta()) return
  if (inAssegnazionePdf()) { void assegnaArticoloPdf(a, prezzario); return }
  if (pdfSenzaScelta()) return
  if (vociDaSostituire().length) { void sostituisciCon(a, prezzario); return }
  // su una pagina di analisi, la voce diventa una riga dell'analisi
  if (av() && contratto(L)?.contratto?.libero) {
    if (prezzario) aggiorna((l) => registraPrezzario(l, prezzario))
    misuraNelSalLibero(a)
    return
  }
  const ap = apAperta()
  if (ap) {
    const tipo = tipoDaVoce({ um: a.um, descrizione: a.descrizione })
    aggiorna((l) => aggiungiRigaAnalisi(l, ap.id, {
      tipo, descrizione: a.descrizione, um: a.um, quantita: 1, prezzoUnitario: a.prezzo ?? 0, ...(a.incMdo ? { incMdo: a.incMdo } : {}),
      ...(a.codice ? { fonte: { codice: a.codice, regione: prezzario?.regione || prezzario?.nome || '', anno: prezzario?.anno || '' } } : {}),
    }), `${a.codice || 'Voce'} nell'analisi (${tipo}): scrivi la quantità`)
    return
  }
  const r = rev()
  if (!r) { toast('Apri prima una revisione (o creane una dalla sidebar)'); return }
  let voceId = '', art = ''
  const ok = aggiorna((l) => {
    let x = prezzario ? registraPrezzario(l, prezzario) : l
    // in perizia un articolo che il contratto non ha è un nuovo prezzo
    const v = voceDaArticolo(x, r.id, r.tipo === 'perizia' ? { ...a, origine: 'np', codiceOrig: a.codiceOrig || a.codice } : a)
    voceId = v.id; art = v.articolo
    // la voce nasce con una riga di misura vuota, aperta: si misura subito
    x = modificaVoce(v.lavoro, r.id, v.id, { misure: [{ descrizione: '', quantita: 0 }] })
    return primaDi === undefined ? x : spostaVoce(x, r.id, v.id, primaDi)
  })
  if (ok) {
    apriMisure(voceId); impostaFuocoDopo(`mis|${voceId}|0:descrizione`); render()
    toast(`${a.codice || 'Voce'} ${r.tipo === 'perizia' ? 'nella perizia' : 'nel computo'}: scrivi le misure`)
    requestAnimationFrame(() => document.querySelector(`[data-voce="${CSS.escape(voceId)}"]`)?.scrollIntoView({ block: 'center' }))
    if (a.prezzo == null && a.origine === 'prezzario') void lvSenzaPrezzo(r.id, art)
  }
}
/**
 * Una voce di cui il prezzario non pubblica il prezzo: resta senza prezzo, e si propone di
 * scriverne uno con la sua fonte, di farne un'analisi, o di scegliere un'altra voce.
 */
export async function lvSenzaPrezzo(revId: string, artId: string): Promise<void> {
  const r = L.revisioni.find((x) => x.id === revId), a = r?.articoli.find((x) => x.id === artId)
  if (!r || !a || r.stato !== 'aperta') return
  const body = document.createElement('div'); body.className = 'lv-form'
  body.innerHTML = `<p>${esc(a.codice)} — ${esc(a.descrizione)}</p>
    <p class="lv-nota">Il prezzario ha questa voce ma non ne pubblica il prezzo: nel computo resta senza prezzo, e non conta nel totale. Scrivi un prezzo dicendo da dove viene, fanne un'analisi, o scegli un'altra voce. Si può fare anche dopo, da «prezzo non pubblicato» sulla voce.</p>
    <div class="lv-righe">${campo('prezzo', `Prezzo €${a.um ? ` al ${a.um}` : ''}`, '', 'inputmode="decimal" style="width:130px"')}${campo('fonte', 'Fonte del prezzo', '', 'placeholder="listino della discarica, preventivo del 12/01…"')}</div>`
  const voci = r.voci.filter((v) => v.articolo === artId).map((v) => v.id)
  const esito = await openModal({ title: 'Prezzo non pubblicato', body, actions: [
    { label: 'Dopo', variant: 'ghost', value: false }, ...(r.tipo === 'computo' && voci.length ? [{ label: 'Un\'altra voce…', variant: 'ghost' as const, value: 'altra' }] : []),
    { label: 'Fai un\'analisi', variant: 'ghost', value: 'analisi' }, { label: 'Scrivi il prezzo', variant: 'accent', value: 'prezzo' }] })
  if (esito === 'analisi') { lvElAnalisi(revId, artId); return }
  if (esito === 'altra') { lvCambiaArticolo(voci); return }
  if (esito !== 'prezzo') return
  const val = (n: string): string => body.querySelector<HTMLInputElement>(`[name="${n}"]`)?.value.trim() ?? ''
  const prezzo = val('prezzo') ? leggiNumeroTesto(val('prezzo')) : null
  if (prezzo == null || !Number.isFinite(prezzo) || prezzo <= 0) { toast('Scrivi un prezzo valido'); void lvSenzaPrezzo(revId, artId); return }
  if (!val('fonte')) { toast('Scrivi anche da dove viene il prezzo'); void lvSenzaPrezzo(revId, artId); return }
  // la fonte resta nello storico, e l'articolo è già verificato: i controlli non la richiedono di nuovo
  const nota = `prezzo non pubblicato dal prezzario; fonte: ${val('fonte')}`
  aggiorna((l) => segnaVerificato(modificaArticolo(l, revId, artId, { prezzo }, nota), revId, artId, nota, oggi()), `${a.codice}: € ${fmt(prezzo)}, con la fonte nello storico del prezzo`)
}
/** ▸ su una riga del pannello: la descrizione per intero, o di nuovo su due righe. */
export function lvPzEstesa(b: HTMLElement): void {
  const riga = b.closest<HTMLElement>('.lv-pz-riga'); if (!riga) return
  const k = chiaveEstesa(riga.dataset.codice || '', riga.dataset.descrizione || '')
  pz.estese ??= new Set()
  if (!pz.estese.delete(k)) pz.estese.add(k)
  render()
}
export function lvPzVoceDaArticolo(artId: string, primaDi?: string | null): void {
  if (inAssegnazioneBim()) { void assegnaArticoloBim(artId); return }
  if (bimSenzaScelta()) return
  if (inAssegnazionePdf()) { void assegnaArticoloPdf(artId); return }
  if (pdfSenzaScelta()) return
  const a = av()
  if (a) {
    // nel SAL l'articolo di contratto c'è già: si porta la sua voce nel libretto, con le misure aperte
    const v = revDiAv(a).voci.find((x) => x.articolo === artId); if (!v) return
    apriMisure(v.id)
    const riga = rigaDi(a, v.id)
    if (a.stato === 'bozza' && !riga.misure.length && !v.corpo) { impostaFuocoDopo(`mis|${v.id}|0:descrizione`); aggiorna((l) => modificaRigaAvanzamento(l, a.id, v.id, { misure: [{ descrizione: '', quantita: 0 }] })) }
    else render()
    requestAnimationFrame(() => document.querySelector(`[data-voce="${CSS.escape(v.id)}"]`)?.scrollIntoView({ block: 'center' }))
    return
  }
  if (vociDaSostituire().length) { void sostituisciCon(artId); return }
  const r = rev(); if (!r) return
  let voceId = ''
  const ok = aggiorna((l) => {
    const v = aggiungiVoce(l, r.id, { articolo: artId }); voceId = v.id
    const x = modificaVoce(v.lavoro, r.id, v.id, { misure: [{ descrizione: '', quantita: 0 }] })
    return primaDi === undefined ? x : spostaVoce(x, r.id, v.id, primaDi)
  })
  if (ok) { apriMisure(voceId); impostaFuocoDopo(`mis|${voceId}|0:descrizione`); render() }
}
export async function lvPzModificaArticolo(artId: string): Promise<void> {
  const r = rev(); if (!r) return
  const a = r.articoli.find((x) => x.id === artId); if (!a) return
  const x = await finestraVoce(r, a, {}, `${a.codice || 'Articolo'} — modifica`, true)
  if (x) aggiorna((l) => modificaArticolo(l, r.id, artId, x.art))
}
export function lvPzDaPrezzario(i: number, primaDi?: string | null): void {
  const x = articoloPrezzario(i); if (x) prendi(x.articolo, x.prezzario, primaDi)
}
/** Una riga trovata nel prezzario, come articolo (e il prezzario da cui viene). */
export function articoloPrezzario(i: number): { articolo: Omit<Articolo, 'id'>; prezzario?: { id: string; nome: string; regione?: string; anno?: string } } | null {
  const x = pz.trovate[i]; if (!x) return null
  const p = pz.prezzari.find((y) => y.id === pz.prezzario)
  return { articolo: articoloDaRiga(x, pz.prezzario || undefined), ...(p ? { prezzario: { id: p.id, nome: p.nome, ...(p.regione ? { regione: p.regione } : {}), ...(p.anno ? { anno: p.anno } : {}) } } : {}) }
}

/* Un altro lavoro, aperto da file: se ne prendono gli articoli. */
export function lvPzApriAltro(): void { ($('lv-file-ehub') as HTMLInputElement | null)?.click() }
/** Una revisione appena creata che parte dal computo di un altro file: il prossimo file aperto la riempie. */
let _computoDaFile: { rev: string; prezzi: string | null } | null = null
export function computoDaFile(revId: string, prezzi: string | null): void { _computoDaFile = { rev: revId, prezzi } }
export async function fileAltro(input: HTMLInputElement): Promise<void> {
  const f = input.files?.[0]; input.value = ''
  const nuovo = _computoDaFile; _computoDaFile = null
  if (!f) return
  try {
    const b = parseProgettoQuadra(await f.text())
    const altro = (b.tools as Record<string, unknown>).lavoro as Lavoro | undefined
    if (!altro || altro.versione !== 1) { toast('Il file non contiene un lavoro di questo programma'); return }
    const nome = b.name || f.name.replace(/\.[^.]+$/, '')
    if (nuovo) { await riempiDaAltro(nuovo.rev, altro, nome, nuovo.prezzi); return }
    pz.altro = { nome: b.name || f.name.replace(/\.[^.]+$/, ''), lavoro: altro, rev: altro.revisioni.at(-1)?.id || '', vedi: pz.altro?.vedi ?? 'voci' }
    pz.scheda = 'altro'; pz.q = ''; pz.aperto = true; render()
  } catch (e) { toast('File non leggibile: ' + ((e as Error).message || e)) }
}
/** Tutte le voci di una revisione dell'altro lavoro (scelta, se ce n'è più d'una) nella revisione nuova. */
async function riempiDaAltro(revId: string, altro: Lavoro, nome: string, prezzi: string | null): Promise<void> {
  const conVoci = altro.revisioni.filter((x) => x.voci.length).sort((a, b) => a.ordine - b.ordine)
  if (!conVoci.length) { toast(`«${nome}» non ha voci da copiare`); return }
  let src = conVoci[conVoci.length - 1]
  if (conVoci.length > 1) {
    const v = await finestra(`Da «${nome}»`, `<p class="lv-nota">Quale revisione copiare? Vengono tutte le voci, con misure, categorie e WBS.</p>
      ${scelta('rev', 'Revisione', conVoci.map((x): [string, string] => [x.id, `${nomeConSigla(x, { prima: true, ripiego: x.fase || x.tipo })} (${x.voci.length} voci)`]), src.id)}`, 'Copia')
    if (!v) return
    src = conVoci.find((x) => x.id === v.rev) ?? src
  }
  const r = L.revisioni.find((x) => x.id === revId); if (!r) return
  incollaAppunti(r, copiaVoci(altro, src.id, src.voci.map((x) => x.id), `${nome} · ${sigla(src.numero)}`, { struttura: true }))
  vista.sel?.clear()
  render()
  if (prezzi) await lvPrezziDaPrezzario(prezzi, revId)
}
export function lvPzRevAltro(id: string): void { if (pz.altro) { pz.altro.rev = id; render() } }
/** Le altre revisioni di questo lavoro: per una perizia, il computo esecutivo da cui riprendere voci. */
export function lvPzQuestoLavoro(): void {
  const r = rev()
  const altre = L.revisioni.filter((x) => x.id !== r?.id)
  if (!altre.length) { toast('Questo lavoro non ha altre revisioni'); return }
  const preferita = [...altre].reverse().find((x) => x.tipo === 'computo' && x.fase === 'esecutivo') ?? altre[altre.length - 1]
  pz.altro = { nome: 'Questo lavoro', lavoro: L, rev: preferita.id, stesso: true, vedi: 'voci' }
  pz.scheda = 'altro'; pz.q = ''; pz.aperto = true; render()
}
export function lvPzAltroVedi(v: 'articoli' | 'voci'): void { if (pz.altro) { pz.altro.vedi = v; render() } }
/** Il lavoro da cui si prende: quello aperto da file, o questo (com'è adesso). */
const lavoroAltro = (): Lavoro | null => (pz.altro ? (pz.altro.stesso ? L : pz.altro.lavoro) : null)
/** Una voce dell'altro lavoro, con le sue misure, nella revisione aperta. */
export function lvPzVoceDaAltro(voceId: string, primaDi?: string | null): void { incollaDaAltro([voceId], primaDi) }
/** Tutte le voci elencate (o quelle della ricerca): nella revisione aperta, o negli appunti. */
export function lvPzVociDaAltro(soloCopia = false): void {
  const src = lavoroAltro()?.revisioni.find((x) => x.id === pz.altro?.rev); if (!src) return
  const s = pz.q.trim().toLowerCase()
  const art = new Map(src.articoli.map((a) => [a.id, a]))
  const ids = src.voci.filter((v) => { const a = art.get(v.articolo); return a && (!s || `${a.codice} ${a.descrizione} ${v.categoria || ''} ${v.wbs || ''}`.toLowerCase().includes(s)) }).map((v) => v.id)
  if (soloCopia) { copiaAppunti(lavoroAltro()!, src, ids, pz.altro?.stesso ? undefined : pz.altro?.nome); return }
  incollaDaAltro(ids)
}
function incollaDaAltro(ids: string[], primaDi?: string | null): void {
  const l = lavoroAltro(); const src = l?.revisioni.find((x) => x.id === pz.altro?.rev)
  const r = rev()
  if (!l || !src || !ids.length) return
  if (!r || r.stato !== 'aperta' || r.tipo === 'contratto') { toast('Apri un computo in lavorazione o una perizia in bozza: le voci entrano lì'); return }
  if (src.id === r.id && pz.altro?.stesso) { toast('È la revisione aperta: per ripetere una voce, «⧉ Ripeti la voce» col tasto destro'); return }
  incollaAppunti(r, copiaVoci(l, src.id, ids, `${pz.altro?.stesso ? '' : pz.altro!.nome + ' · '}${sigla(src.numero)}`), selezionate(r).at(-1) ?? null, primaDi)
}
/** Le voci dell'altro lavoro, come appunti: per trascinarle in un'altra finestra. */
export function appuntiDaAltro(ids: string[]): AppuntiVoci | null {
  const l = lavoroAltro(); const src = l?.revisioni.find((x) => x.id === pz.altro?.rev)
  return l && src ? copiaVoci(l, src.id, ids, `${pz.altro?.stesso ? '' : pz.altro!.nome + ' · '}${sigla(src.numero)}`) : null
}
/** Un articolo dell'altro lavoro (senza id). */
export function articoloDaAltro(artId: string): Omit<Articolo, 'id'> | null {
  const a = lavoroAltro()?.revisioni.find((x) => x.id === pz.altro?.rev)?.articoli.find((x) => x.id === artId); if (!a) return null
  const { id: _id, ...copia } = a
  void _id
  return copia
}
export function lvPzDaAltro(artId: string, primaDi?: string | null): void {
  const a = articoloDaAltro(artId); if (a) prendi(a, undefined, primaDi)
}

/* Un prezzario in XPWE (elenco prezzi): entra nell'archivio del programma. */
export function lvPzImportaXpwe(): void { ($('lv-file-pz') as HTMLInputElement | null)?.click() }
export async function filePrezzario(input: HTMLInputElement): Promise<void> {
  const f = input.files?.[0]; input.value = ''
  if (!f) return
  toast(`Leggo ${f.name}…`)
  try {
    // XML (prezzari regionali), XPWE, Excel (FVG, listini, prezzari editoriali), CSV (Cratere): gli stessi lettori della pipeline
    const p = await leggiPrezzarioFile(f, async () => { await loadXLSX(); return (window as unknown as { XLSX: LibXlsx }).XLSX })
    await salvaPrezzario({ filename: f.name, format: p.formato, regione: p.regione, anno: p.anno, tipo: p.tipo, rows: p.rows, salvato: Date.now() })
    sendToHub({ type: 'app:prezzari' })
    dimenticaPrezzario(`arc:${f.name}`); dimenticaScaffale()
    ricordaUltimo(f.name)
    await aggiornaPrezzari()
    if (corrente?.startsWith('§prezzario')) await lvPpScegli(`arc:${f.name}`)
    else { pz.scheda = 'prezzario'; pz.aperto = true; await lvPzScegli(`arc:${f.name}`) }
    const x = riepilogoLettura(p), n = (k: number): string => k.toLocaleString('it-IT')
    if (!x.senzaPrezzo.length && !x.scartate) { toast(`${f.name}: ${n(x.voci)} voci (${p.regione}${p.anno ? ' ' + p.anno : ''}), nell'archivio del programma`); return }
    const body = document.createElement('div'); body.className = 'lv-form'
    body.innerHTML = `<p>${esc(p.regione)}${p.anno ? ' ' + esc(p.anno) : ''}, nell'archivio del programma.</p><ul>
      <li><b>${n(x.voci)}</b> voci lette</li>
      <li><b>${n(x.senzaPrezzo.length)}</b> senza prezzo pubblicato${x.senzaPrezzo.length ? `: si trovano nella ricerca, segnate${x.senzaPrezzo.length <= 30 ? ` (${esc(x.senzaPrezzo.join(', '))})` : ''}` : ''}</li>
      <li><b>${n(x.scartate)}</b> righe scartate${x.scartate ? ': hanno un codice ma non il prezzo né l\'unità di misura' : ''}</li></ul>`
    await openModal({ title: `${f.name} importato`, body, actions: [{ label: 'Va bene', variant: 'accent', value: true }] })
  } catch (e) { toast('Prezzario non leggibile: ' + ((e as Error).message || e)) }
}

/* ── Il prezzario a tutta pagina (prezzario-pagina.ts) ──────────────────
   Le voci sono le stesse in memoria del pannello (caricaPrezzario le tiene
   in cache): una correzione qui si vede anche là. Quelle dell'archivio si
   riscrivono in IndexedDB poco dopo l'ultima modifica. */
export let _pp = nuovoStatoPrezzario()

/** Dove porta «＋»: la revisione aperta (computo o perizia), detta in chiaro. */
export function destinazionePrezzario(): string | null {
  const r = revAperta()
  return r ? `${r.tipo === 'perizia' ? 'perizia' : 'computo'} ${sigla(r.numero)}` : null
}
/** Apre la pagina sul prezzario dell'ultima volta (o il primo del programma). */
export async function lvPpApri(): Promise<void> {
  if (!pz.prezzari.length) await aggiornaPrezzari()
  const ult = L.prezzari.at(-1)?.id, ricordato = ultimoPrezzario()
  const id = _pp.id || [ult, ricordato ? `arc:${ricordato}` : null].find((x) => x && pz.prezzari.some((p) => p.id === x)) || pz.prezzari[0]?.id
  if (id) await lvPpScegli(id)
  else { impostaCorrente('§prezzario'); pz.aperto = false; render(); pubblica() }
}
export async function lvPpScegli(id: string): Promise<void> {
  if (!id) return
  if (!pz.prezzari.length) await aggiornaPrezzari()
  _pp = { ...nuovoStatoPrezzario(), id, stato: 'Carico il prezzario…' }
  impostaCorrente(`§prezzario:${id}`); pz.aperto = false
  render(); pubblica()
  try {
    const righe = await caricaPrezzario(id)
    if (_pp.id !== id) return
    _pp = { ..._pp, righe, stato: '' }
  } catch (e) { _pp = { ..._pp, stato: 'Prezzario non caricabile: ' + ((e as Error).message || e) } }
  if (corrente === `§prezzario:${id}`) render()
}
export let _ppT: number | undefined
export function lvPpCerca(testo: string): void {
  clearTimeout(_ppT)
  _ppT = window.setTimeout(() => { _pp = { ..._pp, q: testo, mostra: BLOCCO }; render() }, 200)
}
export function lvPpFiltro(campo: string, valore: string): void {
  let f = { ..._pp.filtri }
  if (!campo) f = {}
  else {
    f = { ...f, [campo]: valore || undefined }
    if (campo === 'disciplina') { delete f.sistema; delete f.settore }
    if (campo === 'sistema') delete f.settore
  }
  _pp = { ..._pp, filtri: f, mostra: BLOCCO }; render()
}
export function lvPpAltre(): void { _pp = { ..._pp, mostra: _pp.mostra + BLOCCO }; render() }

/** Il prezzario aperto si scrive solo se è dell'archivio. */
export function ppArchivio(): string | null {
  const f = _pp.id ? fileArchivio(_pp.id) : null
  if (!f) { toast('Il prezzario installato si consulta: «✎ Copia modificabile» per cambiarlo'); return null }
  return f
}
export let _ppSalva: number | undefined
export function ppSalva(): void {
  const f = _pp.id ? fileArchivio(_pp.id) : null; if (!f) return
  const righe = _pp.righe
  clearTimeout(_ppSalva)
  _ppSalva = window.setTimeout(() => {
    aggiornaRighePrezzario(f, righe).then(() => sendToHub({ type: 'app:prezzari' })).catch((e) => toast('Prezzario non salvato: ' + ((e as Error).message || e)))
  }, 500)
}
export const numeroPp = (t: string): number | null => {
  const x = String(t).trim(); if (!x) return 0
  const n = /[+*/x:()]/i.test(x) ? leggiCampo(x).valore ?? NaN : leggiNumeroTesto(x)
  return n != null && Number.isFinite(n) ? n : null
}
export function lvPpSet(i: number, campo: string, valore: string): void {
  if (!ppArchivio()) return
  const r = _pp.righe[i]; if (!r) return
  if (campo === 'prezzo' || campo === 'ru') {
    const n = numeroPp(valore)
    if (n == null) { toast('Numero non valido'); render(); return }
    r[campo] = n
    if (campo === 'prezzo' && n) delete r.senzaPrezzo // il prezzo ora c'è, l'ha scritto lo studio
  } else if (campo === 'codice' || campo === 'um') r[campo] = String(valore).trim()
  else if (campo === 'desc_short') {
    const v = String(valore).trim()
    if (!r.declaratoria || r.declaratoria === r.desc_short) r.declaratoria = v
    r.desc_short = v
  } else return
  ppSalva()
}
/** Una riga vuota del prezzario, con tutti i campi (si scrivono poi nella tabella). */
export function rigaVuota(): PriceRow {
  return { codice: '', declaratoria: '', desc_short: '', um: '', prezzo: 0, importo_netto: 0, ru: 0, liv1: '', liv2: '', liv3: '', liv4: '', materia: '', disciplina: '', sistema: '', attivita: '', settore: '', keywords: '', tipologia: '', regione: '', anno: '' } as PriceRow
}
export function lvPpNuova(): void {
  if (!ppArchivio()) return
  _pp.righe.push(rigaVuota())
  const i = _pp.righe.length - 1
  _pp = { ..._pp, q: '', filtri: {}, mostra: Math.max(_pp.mostra, _pp.righe.length) }
  ppSalva(); render()
  requestAnimationFrame(() => {
    const inp = document.querySelector<HTMLInputElement>(`#pp-${i}-codice input`)
    inp?.scrollIntoView({ block: 'center' }); inp?.focus()
  })
}
export function lvPpTogli(i: number): void {
  if (!ppArchivio()) return
  const r = _pp.righe[i]; if (!r) return
  _pp.righe.splice(i, 1)
  ppSalva(); render()
  toast(`${r.codice || 'Voce'} tolta dal prezzario`)
}
export async function lvPpVoce(i: number): Promise<void> {
  const r = _pp.righe[i]; if (!r) return
  const scrive = !!(_pp.id && fileArchivio(_pp.id))
  if (!scrive) {
    await finestra(r.codice || 'Voce', `<p><b>${esc(r.desc_short || '')}</b></p>${r.declaratoria && r.declaratoria !== r.desc_short ? `<p class="lv-nota">${esc(r.declaratoria)}</p>` : ''}
      <p class="lv-nota">${esc(r.um)} · ${r.senzaPrezzo ? 'prezzo non pubblicato' : `€ ${fmt(r.prezzo)}`}${r.ru ? ` · manodopera ${fmt(r.ru, 2)}%` : ''}</p>
      ${[r.disciplina, r.sistema, r.settore].filter(Boolean).length ? `<p class="lv-nota">${esc([r.disciplina, r.sistema, r.settore].filter(Boolean).join(' › '))}</p>` : ''}`, 'Chiudi')
    return
  }
  const x = await finestra(`${r.codice || 'Voce'} — modifica`, `
    <div class="lv-righe">
      ${campo('codice', 'Codice', r.codice || '', 'style="width:160px"')}
      ${campo('um', 'U.M.', r.um || '', 'style="width:70px"')}
      ${campo('prezzo', 'Prezzo €', r.senzaPrezzo ? '' : fmt(r.prezzo), 'inputmode="decimal" style="width:110px"')}
      ${campo('ru', 'Manodopera %', r.ru ? fmt(r.ru, 2) : '', 'inputmode="decimal" style="width:110px"')}
    </div>
    ${campo('desc_short', 'Descrizione', r.desc_short || '')}
    <label class="lv-f"><span>Descrizione estesa (declaratoria)</span><textarea name="declaratoria" rows="6">${esc(r.declaratoria || '')}</textarea></label>`, 'Salva')
  if (!x) return
  const prezzo = numeroPp(x.prezzo), ru = numeroPp(x.ru)
  if (prezzo == null || ru == null) { toast('Numero non valido'); return }
  if (prezzo) delete r.senzaPrezzo
  Object.assign(r, { codice: x.codice.trim(), um: x.um.trim(), prezzo, ru, desc_short: x.desc_short.trim(), declaratoria: x.declaratoria.trim() || x.desc_short.trim() })
  ppSalva(); render()
}
/** «＋»: la voce entra nella revisione aperta (computo o perizia), e si resta sul prezzario. */
export function lvPpPrendi(i: number): void {
  const x = _pp.righe[i]; if (!x) return
  const r = revAperta(); if (!r) { toast('Nessun computo o perizia aperti in cui portare la voce'); return }
  const p = pz.prezzari.find((y) => y.id === _pp.id)
  const a = articoloDaRiga(x, _pp.id || undefined)
  let art = ''
  const ok = aggiorna((l) => {
    const y = p ? registraPrezzario(l, { id: p.id, nome: p.nome, ...(p.regione ? { regione: p.regione } : {}), ...(p.anno ? { anno: p.anno } : {}) }) : l
    const v = voceDaArticolo(y, r.id, r.tipo === 'perizia' ? { ...a, origine: 'np', codiceOrig: a.codice } : a); art = v.articolo
    return v.lavoro
  }, `${a.codice || 'Voce'} nel ${r.tipo === 'perizia' ? 'la perizia' : 'computo'} ${sigla(r.numero)}`)
  if (ok && a.prezzo == null) void lvSenzaPrezzo(r.id, art)
}
/** Copia di un prezzario installato nell'archivio: lì si può modificare. */
export async function lvPpCopia(): Promise<void> {
  const p = pz.prezzari.find((y) => y.id === _pp.id); if (!p || !_pp.righe.length) return
  const x = await finestra('Copia modificabile', `<p class="lv-nota">Il prezzario installato resta com'è: la copia va nell'archivio del programma su questo computer, e si modifica quella. Le voci sono ${_pp.righe.length.toLocaleString('it-IT')}.</p>
    ${campo('nome', 'Nome della copia', `${p.nome} (studio)`)}`, 'Crea la copia')
  if (!x) return
  const base = x.nome.trim() || `${p.nome} (copia)`
  const esistenti = new Set(pz.prezzari.filter((y) => y.origine === 'archivio').map((y) => y.filename))
  let nome = base, k = 2
  while (esistenti.has(nome)) nome = `${base} ${k++}`
  try {
    await salvaPrezzario({ filename: nome, format: 'copia', regione: p.regione ?? x.nome, anno: p.anno, tipo: p.categoria, rows: _pp.righe.map((r) => ({ ...r })), salvato: Date.now() })
    sendToHub({ type: 'app:prezzari' })
    await aggiornaPrezzari()
    await lvPpScegli(`arc:${nome}`)
    toast(`«${nome}»: copia nell'archivio, ora si modifica`)
  } catch (e) { toast('Copia non riuscita: ' + ((e as Error).message || e)) }
}
export async function lvPpTogliPrezzario(): Promise<void> {
  const f = ppArchivio(); if (!f) return
  const ok = await openModal({ title: 'Eliminare il prezzario dall\'archivio?', message: `«${f}» non sarà più tra i prezzari del programma su questo computer. Le voci già portate nei lavori restano, con il loro prezzo.`, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Elimina', variant: 'accent', value: true }] })
  if (ok !== true) return
  await togliPrezzario(f)
  sendToHub({ type: 'app:prezzari' })
  if (pz.prezzario === _pp.id) { pz.prezzario = null; pz.righe = []; pz.trovate = [] }
  _pp = nuovoStatoPrezzario()
  await aggiornaPrezzari()
  await lvPpApri()
}
