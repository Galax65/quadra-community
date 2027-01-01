/**
 * COMANDI — i dati del lavoro, l'import XPWE di computi, perizie e contabilità.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { startTour } from '../../shared/ui/components/tour'
import { PASSI_CANTIERE, PASSI_ESEMPIO } from './passi-esempio'
import { CAMPI_DATI_GENERALI, normalizzaDatiGenerali } from '../../shared/dati-generali'
import { type MisuraDatata, confrontaConXpwe, contratto, giornoDi, importaAnalisi, importaMisureSal, importaPerizia, impostaDati, modificabile, nuovoComputo, nuovoSal, numeroProposto, proponiGruppi, salDaXpwe, sigla, statoFinaleDaXpwe, vigente, chiudi, modificaRigaAvanzamento, promuoviAContratto, revisione } from '../../shared/lavoro'
import { sendToHub } from '../../shared/bus'
// il computo d'esempio della pagina iniziale: incorporato nel programma (anche nel browser)
import ESEMPIO_XPWE from '../../../esempi/Computo-dimostrativo.xpwe?raw'
import { openModal } from '../../shared/ui/components/modal'
import { type VoceComputo, parseXpwe, xpweToVoci } from '../../shared/xpwe/xpwe'
import { lvNuovoComputo } from './comandi-revisioni'
import { lvNuovaPerizia } from './comandi-sal'
import { campo, finestra, scelta } from './finestre'
import { apri } from './main'
import { fmt, titoloAvanzamento } from './schermata'
import { $, L, aggiorna, av, esc, oggi, render, rev, toast, vista } from './stato'
import { analisiDelleVoci, computoDaVoci, computoDaXpwe, daXpwe } from './xpwe'
import { vociDaExcel } from '../../shared/xpwe/excel-computo'
import { loadXLSX } from '../../shared/vendor'
import type { LibXlsx } from '../../shared/prezzari/leggi-file'

/* ── I dati del lavoro ────────────────────────────────────────────────── */

/** I dati del lavoro: una pagina, come «Contratto, tempi e pagamenti» (non più una finestra). */
export function lvApriDati(): void { apri('dati') }
/** Un dato del lavoro scritto nella sua pagina: si salva uscendo dal campo. */
export function lvDato(chiave: string, valore: string): void {
  if (!CAMPI_DATI_GENERALI.some((c) => c.chiave === chiave)) return
  aggiorna((l) => impostaDati(l, { [chiave]: String(valore).trim() }))
}

/* ── Import XPWE ──────────────────────────────────────────────────────── */

export async function lvImportaXpwe(): Promise<void> {
  let r = rev()
  // nella perizia si importa la variante preparata con un altro programma
  if (r?.tipo === 'perizia') {
    if (r.stato !== 'aperta') { toast('La perizia è approvata: per importare, riaprila o fanne una nuova'); return }
    _xpwePerizia = true
    ;($('lv-file') as HTMLInputElement | null)?.click()
    return
  }
  if (contratto(L)) { toast('Il contratto c\'è già: un computo nuovo è una perizia. Importa nella perizia (sidebar, CONTABILITÀ)'); return }
  // nessun computo ancora: la finestra «Nuova revisione» con «Parti da: un computo XPWE»
  // già scelto; con «Crea» apre lei il selettore del file
  if (!r || r.tipo !== 'computo') { await lvNuovoComputo(undefined, { perXpwe: true }); return }
  if (!r || !modificabile(L, r.id)) { toast('La revisione è chiusa: per importare, fanne una nuova'); return }
  ;($('lv-file') as HTMLInputElement | null)?.click()
}
/* ── Una contabilità XPWE nei SAL (un lavoro avviato con un altro programma) ── */

export let _xpweNeiSal = false
export let _xpwePerizia = false
export let _xpweConfronto: string | null = null

/** Confronta un avanzamento con una contabilità XPWE (nello stato finale in bozza, anche sostituisce). */
export function lvConfrontaXpwe(): void {
  const a = av(); if (!a) return
  _xpweConfronto = a.id
  ;($('lv-file') as HTMLInputElement | null)?.click()
}

export async function confrontaFile(avId: string, nome: string, misure: MisuraDatata[]): Promise<void> {
  const a = L.avanzamenti.find((x) => x.id === avId); if (!a) return
  if (!misure.length) { toast('Il file non contiene misure'); return }
  if (a.tipo === 'salFinale' && a.stato === 'bozza') {
    const v = await finestra(`Stato finale e ${nome}`, `
      <p class="lv-nota">${misure.length} misure nel file, di tutte le date. Si abbinano alle voci del contratto con lo stesso codice e prezzo.</p>
      ${scelta('azione', 'Che cosa fare', [['confronta', 'Confronta i totali, senza cambiare niente'], ['sostituisci', 'Lo stato finale prende le misure del file (quelle di adesso si perdono)']], 'confronta')}`, 'Continua')
    if (!v) return
    if (v.azione === 'sostituisci') {
      let esito: ReturnType<typeof statoFinaleDaXpwe> | null = null
      const ok = aggiorna((l) => { esito = statoFinaleDaXpwe(l, avId, misure); return esito.lavoro })
      if (!ok || !esito) return
      const e = esito as ReturnType<typeof statoFinaleDaXpwe>
      vista.mostra = 'misurate'; render()
      toast(`Stato finale dal file: ${e.voci} ${e.voci === 1 ? 'voce misurata' : 'voci misurate'}${e.scartate.length ? ` · ${e.scartate.length} misure lasciate fuori` : ''}`)
      if (e.scartate.length) await mostraConfronto(nome, null, e.scartate)
      return
    }
  }
  const c = confrontaConXpwe(L, avId, misure)
  await mostraConfronto(nome, c, c.scartate, titoloAvanzamento(a))
}

export async function mostraConfronto(nome: string, c: ReturnType<typeof confrontaConXpwe> | null, scartate: { codice: string; descrizione: string; motivo: string }[], titolo = ''): Promise<void> {
  const body = document.createElement('div')
  body.className = 'lv-form lv-confronto'
  const diff = c ? Math.round((c.lordoFile - c.lordoQuadra) * 100) / 100 : 0
  body.innerHTML = (c ? `
    <p class="lv-nota">Importi lordi ai prezzi ${esc(titolo ? `del ${titolo}` : '')}, prima del ribasso; i lavori a corpo non si confrontano (nel file non c'è la quota).</p>
    <table class="lv-cfr"><tbody>
      <tr><th>Quadra</th><td>€ ${fmt(c.lordoQuadra)}</td></tr>
      <tr><th>${esc(nome)}</th><td>€ ${fmt(c.lordoFile)}</td></tr>
      <tr class="${diff ? 'is-diff' : 'is-ok'}"><th>Differenza</th><td>${diff ? `${diff > 0 ? '+' : '−'} € ${fmt(Math.abs(diff))}` : '✓ nessuna'}</td></tr>
    </tbody></table>
    ${c.diverse.length ? `<p class="lv-nota"><b>${c.diverse.length} voc${c.diverse.length === 1 ? 'e diversa' : 'i diverse'}</b> su ${c.righe.length}:</p>
    <div class="lv-cfr-scorre"><table class="lv-cfr"><thead><tr><th>Codice</th><th>Designazione</th><th>Quadra</th><th>File</th><th>Differenza</th></tr></thead><tbody>
      ${c.diverse.map((x) => `<tr><td class="lv-cfr-cod">${esc(x.codice)}</td><td>${esc(x.descrizione)}</td><td>${fmt(x.quadra)} ${esc(x.um)}</td><td>${fmt(x.file)} ${esc(x.um)}</td><td>${x.file - x.quadra > 0 ? '+' : '−'} € ${fmt(Math.abs(x.importoFile - x.importoQuadra))}</td></tr>`).join('')}
    </tbody></table></div>` : `<p class="lv-nota">Le ${c.righe.length} voci misurate coincidono.</p>`}` : '')
    + (scartate.length ? `<p class="lv-nota"><b>Nel file ma non confrontate</b>:</p><ul class="lv-nota">${scartate.map((x) => `<li><b>${esc(x.codice || '—')}</b>${x.descrizione ? ` ${esc(x.descrizione)}` : ''} — ${esc(x.motivo)}</li>`).join('')}</ul>` : '')
  await openModal({ title: c ? `Confronto con ${nome}` : 'Misure lasciate fuori', body, actions: [{ label: 'Chiudi', variant: 'accent', value: true }] })
}

/** Dalla sidebar: la perizia in bozza, o una nuova, e poi il file. */
export async function lvImportaXpwePerizia(): Promise<void> {
  let p = L.revisioni.find((r) => r.tipo === 'perizia' && r.stato === 'aperta')
  if (!p) {
    await lvNuovaPerizia()
    p = L.revisioni.find((r) => r.tipo === 'perizia' && r.stato === 'aperta')
    if (!p) return
  } else apri(p.id)
  _xpwePerizia = true
  ;($('lv-file') as HTMLInputElement | null)?.click()
}

export async function importaFilePerizia(nome: string, voci: VoceComputo[]): Promise<void> {
  const p = rev()
  if (!p || p.tipo !== 'perizia' || p.stato !== 'aperta') { toast('Apri la perizia in bozza'); return }
  if (!voci.length) { toast('Il file non contiene voci'); return }
  const v = await finestra(`Perizia da ${nome}`, `
    <p class="lv-nota">${voci.length} voci. Ogni voce si abbina all'articolo del contratto con lo stesso codice e prezzo; quello che il contratto non ha entra come <b>nuovo prezzo (NP)</b>, e anche un codice di contratto a un prezzo diverso, perché in perizia i prezzi di contratto non cambiano.</p>
    ${scelta('modo', 'Le voci del file', [['sostituisci', 'sono la perizia intera: prendono il posto delle voci attuali'], ['aggiungi', 'si aggiungono alle voci attuali']], 'sostituisci')}
    <p class="lv-nota">Le voci abbinate restano le stesse (i SAL le ritrovano). Una voce già contabilizzata in un SAL emesso non si toglie, anche se il file non la ha.</p>`, 'Importa')
  if (!v) return
  let esito: ReturnType<typeof importaPerizia> | null = null
  // i nuovi prezzi con la loro analisi: l'analisi entra nel lavoro, collegata, e il NP resta NP
  const ok = aggiorna((l) => { esito = importaPerizia(l, p.id, voci.map(daXpwe), v.modo === 'aggiungi' ? 'aggiungi' : 'sostituisci'); return importaAnalisi(esito.lavoro, p.id, analisiDelleVoci(voci)).lavoro })
  if (!ok || !esito) return
  const e = esito as ReturnType<typeof importaPerizia>
  vista.mostra = 'variate'; render()
  const msg = `${e.aggiornate} voci aggiornate, ${e.nuove} nuove${e.tolte ? `, ${e.tolte} tolte` : ''}`
  if (!e.np.length && !e.tenute.length) { toast(msg); return }
  const body = document.createElement('div')
  body.className = 'lv-form'
  body.innerHTML = `<p class="lv-nota">${esc(msg)}.</p>
    ${e.np.length ? `<p class="lv-nota"><b>Nuovi prezzi</b> (da concordare col verbale):</p><ul class="lv-nota">${e.np.map((x) => `<li><b>${esc(x.codice || '—')}</b> ${esc(x.descrizione)}${x.prezzoDiverso != null ? ` — nel contratto a € ${fmt(x.prezzoDiverso)}: controlla che sia davvero un prezzo nuovo` : ''}</li>`).join('')}</ul>` : ''}
    ${e.tenute.length ? `<p class="lv-nota"><b>Tenute</b> perché già contabilizzate (il file non le ha):</p><ul class="lv-nota">${e.tenute.map((x) => `<li><b>${esc(x.codice)}</b> ${esc(x.descrizione)} — nel SAL n. ${x.sal}</li>`).join('')}</ul>` : ''}`
  await openModal({ title: 'Perizia importata', body, actions: [{ label: 'Ho capito', variant: 'accent', value: true }] })
}

/** Si può importare: contratto stipulato, niente SAL finale, nessun SAL in bozza che non sia l'ultimo. */
export function importSalPossibile(): boolean {
  return !!vigente(L) && !L.avanzamenti.some((a) => a.tipo !== 'sal')
}

export function lvImportaXpweSal(): void {
  if (!vigente(L)) { toast('Prima si stipula il contratto: le misure si abbinano alle sue voci'); return }
  if (!importSalPossibile()) { toast('Dopo il SAL finale non si importano altri SAL'); return }
  _xpweNeiSal = true
  ;($('lv-file') as HTMLInputElement | null)?.click()
}

/** La data più recente fra le misure del file (gg/mm/aaaa), per proporla come data del SAL. */
function ultimaData(misure: MisuraDatata[]): string {
  let best = '', bg = -Infinity
  for (const m of misure) { const g = giornoDi(m.dataMis); if (g != null && g > bg) { bg = g; best = m.dataMis || '' } }
  return best
}

export async function importaContabilita(nome: string, misure: MisuraDatata[]): Promise<void> {
  if (!misure.length) { toast('Il file non contiene misure'); return }
  const emessi = L.avanzamenti.filter((a) => a.stato === 'emesso').sort((a, b) => a.ordine - b.ordine)
  const ultimoEmesso = emessi[emessi.length - 1]
  // PRIMA DOMANDA: il file è la contabilità a tutto un SAL, o misure da dividere per data?
  // Se ci sono misure datate prima del contratto, le date non dicono il SAL: si propone «a tutto il SAL».
  const vig = vigente(L)
  const dataContratto = vig ? giornoDi(vig.data) : null
  const anteriori = dataContratto == null ? 0 : misure.filter((m) => { const g = giornoDi(m.dataMis); return g != null && g < dataContratto }).length
  const bozza0 = L.avanzamenti.find((a) => a.stato === 'bozza' && a.tipo !== 'cre')
  const nSal = bozza0 ? bozza0.n : (ultimoEmesso?.n ?? 0) + 1
  const m0 = await finestra(`Contabilità da ${nome}`, `
    <p class="lv-nota">${misure.length} misure. Il file è:</p>
    ${scelta('modo', 'Il file è', [
      ['tutto', `la contabilità a tutto il SAL n. ${nSal}${bozza0 ? ' (sostituisce le misure del SAL in bozza)' : ' (un SAL nuovo)'}`],
      ['date', 'misure da dividere nei SAL secondo la loro data'],
    ], anteriori ? 'tutto' : 'date')}
    ${bozza0 ? '' : campo('dataSal', 'Data del SAL', ultimaData(misure) || oggi(), 'placeholder="gg/mm/aaaa" style="width:130px"')}
    ${anteriori ? `<p class="lv-nota"><b>${anteriori} misure hanno una data anteriore al contratto</b> (${esc(vig!.data)}): le date non dicono a quale SAL appartengono, e dividerle per data le metterebbe nei SAL sbagliati. Per questo si propone «a tutto il SAL».</p>` : ''}
    <p class="lv-nota">«A tutto il SAL»: le misure del file DIVENTANO quelle del SAL, voce per voce (sono progressive, come negli atti); ogni voce di contabilità del file resta una partita del libretto. Per il SAL successivo si importa il file successivo, che contiene anche queste.</p>`, 'Avanti')
  if (!m0) return
  if (m0.modo === 'tutto') {
    let avId = bozza0?.id || ''
    let esito: ReturnType<typeof salDaXpwe> | null = null
    const ok = aggiorna((l) => {
      let x = l
      if (!avId) { const s = nuovoSal(x, (m0.dataSal || '').trim() || oggi()); x = s.lavoro; avId = s.id }
      esito = salDaXpwe(x, avId, misure); return esito.lavoro
    })
    if (!ok || !esito) return
    const e = esito as ReturnType<typeof salDaXpwe>
    vista.mostra = 'misurate'; apri(avId)
    const msg = `SAL n. ${nSal}: ${e.voci} ${e.voci === 1 ? 'voce misurata' : 'voci misurate'} dal file`
    if (!e.scartate.length) { toast(msg); return }
    const body = document.createElement('div')
    body.className = 'lv-form'
    body.innerHTML = `<p class="lv-nota">${esc(msg)}. Queste misure non sono entrate: il contratto non ha la voce (serve una perizia, con i suoi nuovi prezzi) o è a corpo (si scrive la quota %).</p>
      <ul class="lv-nota">${e.scartate.map((x) => `<li><b>${esc(x.codice)}</b>${x.descrizione ? ` ${esc(x.descrizione)}` : ''} — ${esc(x.motivo)}</li>`).join('')}</ul>`
    await openModal({ title: 'Importate, con qualche misura lasciata fuori', body, actions: [{ label: 'Ho capito', variant: 'accent', value: true }] })
    return
  }
  let giorni = 30
  let dal = ''
  // la proposta si rivede finché il raggruppamento non va bene
  for (;;) {
    const gruppi = proponiGruppi(misure, giorni)
    const bozza = L.avanzamenti.find((a) => a.stato === 'bozza')
    const primoN = bozza ? bozza.n : (ultimoEmesso?.n ?? 0) + 1
    const righe = gruppi.map((g, i) => `<li><b>SAL n. ${primoN + i}</b>${i === gruppi.length - 1 ? ' (resta in bozza)' : ' (emesso)'} — ${g.date.length ? `${esc(g.date[0])}${g.date.length > 1 ? ` → ${esc(g.date[g.date.length - 1])}` : ''}` : 'senza data'} · ${g.misure} misur${g.misure === 1 ? 'a' : 'e'}</li>`).join('')
    const v = await finestra(`Contabilità da ${nome}`, `
      <p class="lv-nota">${misure.length} misure datate. Le date vicine vanno nello stesso SAL; ogni misura si abbina alla voce del contratto vigente con lo stesso codice e prezzo e si aggiunge alle sue misure, che restano progressive. Quello che il contratto non ha si elenca, non si importa.</p>
      <ul class="lv-nota">${righe}</ul>
      <div class="lv-righe">
        ${campo('giorni', 'SAL nuovo dopo giorni', giorni, 'inputmode="numeric" style="width:110px"')}
        ${campo('dal', 'Solo le misure dal', dal, `placeholder="gg/mm/aaaa" style="width:130px"`)}
      </div>
      ${ultimoEmesso ? `<p class="lv-nota">C'è già il SAL n. ${ultimoEmesso.n} emesso (${esc(ultimoEmesso.data)}): se il file contiene anche quelle misure, scrivi da che data importare, o si conterebbero due volte.</p>` : ''}
      ${bozza ? `<p class="lv-nota">Il primo gruppo va nel SAL n. ${bozza.n}, in bozza.</p>` : ''}`, 'Importa')
    if (!v) return
    const g = Math.max(0, Math.round(Number(v.giorni) || 0))
    const d = (v.dal || '').trim()
    // cambiati i giorni o la data: si rifà la proposta e la si mostra di nuovo
    if (g === giorni && d === dal) break
    giorni = g; dal = d
  }
  let esito: ReturnType<typeof importaMisureSal> | null = null
  const ok = aggiorna((l) => { esito = importaMisureSal(l, misure, { giorni, ...(dal ? { dal } : {}) }); return esito.lavoro })
  if (!ok || !esito) return
  const e = esito as ReturnType<typeof importaMisureSal>
  const ultimo = e.sal[e.sal.length - 1]
  if (ultimo) { vista.mostra = 'misurate'; apri(ultimo) }
  const msg = `${e.abbinate} misure in ${e.sal.length} SAL${e.saltate ? ` · ${e.saltate} saltate (prima del ${dal})` : ''}`
  if (!e.scartate.length) { toast(msg); return }
  const body = document.createElement('div')
  body.className = 'lv-form'
  body.innerHTML = `<p class="lv-nota">${esc(msg)}. Queste misure non sono entrate: il contratto non ha la voce (serve una perizia, con i suoi nuovi prezzi) o è a corpo (si scrive la quota %).</p>
    <ul class="lv-nota">${e.scartate.map((x) => `<li><b>${esc(x.codice)}</b>${x.descrizione ? ` ${esc(x.descrizione)}` : ''} — ${esc(x.motivo)}</li>`).join('')}</ul>`
  await openModal({ title: 'Importate, con qualche misura lasciata fuori', body, actions: [{ label: 'Ho capito', variant: 'accent', value: true }] })
}

/** È un foglio di calcolo (il computo da Excel)? */
const eFoglio = (nome: string): boolean => /\.(xlsx|xls|ods|csv)$/i.test(nome)

/** Le voci di un computo da un foglio di calcolo (Excel, ODS, CSV col punto e virgola). */
async function vociDaFoglio(f: File): Promise<{ voci: VoceComputo[]; formato: string }> {
  await loadXLSX()
  const X = (window as unknown as { XLSX: LibXlsx }).XLSX
  const wb = /\.csv$/i.test(f.name) ? X.read(await f.text(), { type: 'string', FS: ';' }) : X.read(new Uint8Array(await f.arrayBuffer()), { type: 'array' })
  // il primo foglio con delle voci (un export ha spesso una copertina o un riepilogo davanti)
  for (const nome of wb.SheetNames) {
    const g = X.utils.sheet_to_json(wb.Sheets[nome], { header: 1, defval: '', raw: true })
    const { voci, struttura } = vociDaExcel(g)
    if (voci.length) return { voci, formato: struttura.formato === 'tabella' ? 'una riga per voce' : `export a stampa (${struttura.formato === 'B' ? 'con' : 'senza'} colonna U.M.)` }
  }
  return { voci: [], formato: '' }
}

export async function fileXpwe(input: HTMLInputElement): Promise<void> {
  const f = input.files?.[0]; input.value = ''
  if (f && eFoglio(f.name)) {
    if (_xpweConfronto || _xpweNeiSal) {
      _xpweConfronto = null; _xpweNeiSal = false
      toast('La contabilità e i confronti si importano da un XPWE: da Excel si importa solo un computo (o una perizia)', 6000)
      return
    }
    try {
      const { voci, formato } = await vociDaFoglio(f)
      if (!voci.length) { _xpwePerizia = false; toast(`${f.name}: non trovo le voci di un computo (servono le colonne codice o tariffa, descrizione, quantità e prezzo)`, 7000); return }
      if (_xpwePerizia) { _xpwePerizia = false; await importaFilePerizia(f.name, voci); return }
      const r = rev(); if (!r) return
      aggiorna((l) => computoDaVoci(l, r.id, voci), `${voci.length} voci da ${f.name} in ${sigla(r.numero)} (${formato}): le quantità senza le righe di misura`)
    } catch (e) { _xpwePerizia = false; toast(`${f.name} non leggibile: ${(e as Error).message || e}`, 6000) }
    return
  }
  if (_xpweConfronto) {
    const id = _xpweConfronto; _xpweConfronto = null
    if (!f) return
    try { await confrontaFile(id, f.name, xpweToVoci(parseXpwe(await f.text()))) }
    catch (e) { toast('File XPWE non leggibile: ' + ((e as Error).message || e)) }
    return
  }
  if (_xpwePerizia) {
    _xpwePerizia = false
    if (!f) return
    try { const doc = parseXpwe(await f.text()); await importaFilePerizia(f.name, xpweToVoci(doc, { richiami: true })); await mostraAvvisi(f.name, doc.avvisi) }
    catch (e) { toast('File XPWE non leggibile: ' + ((e as Error).message || e)) }
    return
  }
  if (_xpweNeiSal) {
    _xpweNeiSal = false
    if (!f) return
    try { await importaContabilita(f.name, xpweToVoci(parseXpwe(await f.text()))) }
    catch (e) { toast('File XPWE non leggibile: ' + ((e as Error).message || e)) }
    return
  }
  if (!f) return
  importaComputoXpwe(f.name, await f.text())
}

/** Quello che del file non è entrato com'era: righe con una formula che non si calcola, richiami che non si risolvono. */
async function mostraAvvisi(nome: string, avvisi: string[]): Promise<void> {
  const xs = [...new Set(avvisi)]; if (!xs.length) return
  const body = document.createElement('div')
  body.className = 'lv-form'
  body.innerHTML = `<p class="lv-nota">Il file è entrato, ma ${xs.length === 1 ? 'una cosa va guardata' : `${xs.length} cose vanno guardate`}:</p><ul class="lv-nota">${xs.slice(0, 40).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${xs.length > 40 ? `<p class="lv-nota">…e altre ${xs.length - 40}.</p>` : ''}`
  await openModal({ title: `Importato: ${nome}`, body, actions: [{ label: 'Ho capito', variant: 'accent', value: true }] })
}

/** Un computo XPWE (il testo del file) nella revisione aperta, con i dati generali se il lavoro non li ha. */
export function importaComputoXpwe(nome: string, testo: string): void {
  const r = rev(); if (!r) return
  try {
    const doc = parseXpwe(testo)
    const voci = xpweToVoci(doc)
    if (!voci.length) { toast('Il file non contiene voci di computo'); return }
    let nAnalisi = 0
    aggiorna((l) => {
      const x = computoDaXpwe(l, r.id, doc)
      nAnalisi = x.analisi
      const dg = (doc as { datiGenerali?: unknown }).datiGenerali
      return dg && !l.dati.oggetto ? impostaDati(x.lavoro, normalizzaDatiGenerali(dg)) : x.lavoro
    }, `${voci.length} voci importate da ${nome} in ${sigla(r.numero)}`)
    if (nAnalisi) toast(`${voci.length} voci importate · ${nAnalisi} con la loro analisi prezzi`)
    void mostraAvvisi(nome, doc.avvisi)
  } catch (e) { toast('File XPWE non leggibile: ' + ((e as Error).message || e)) }
}

/* ── La pagina iniziale: aprire un lavoro, un recente, l'esempio ─────────── */

/** «Apri un lavoro…» o un lavoro recente: lo apre l'hub (il file è dell'intero programma). */
export function lvApriLavoro(percorso?: string): void {
  sendToHub(percorso ? { type: 'app:apri-progetto', percorso } : { type: 'app:apri-progetto' })
}

/** Il computo d'esempio, in questo lavoro ancora vuoto: per provare il programma senza rischi. */
/** Il computo dimostrativo. `guida`: dal pulsante, coi cinque passi (si saltano quando si vuole). */
export function lvApriEsempio(guida = false): void {
  if (L.revisioni.length || L.avanzamenti.length) { toast('L\'esempio si apre in un lavoro vuoto: «Nuovo» in alto a sinistra'); return }
  let id = ''
  aggiorna((l) => { const r = nuovoComputo(l, { fase: 'esecutivo', numero: numeroProposto(l), data: oggi(), nome: 'Esempio' }); id = r.id; return r.lavoro })
  if (!id) return
  apri(id)
  importaComputoXpwe('Computo dimostrativo', ESEMPIO_XPWE)
  if (guida) window.setTimeout(() => startTour(PASSI_ESEMPIO), 400)
}

/** L'esempio fino al SAL n. 1, in un lavoro ancora vuoto: contratto al 10% di ribasso, metà delle voci eseguite. Poi i sei passi. */
export function lvEsempioCantiere(): void {
  if (L.revisioni.length || L.avanzamenti.length) { toast('L\'esempio si apre in un lavoro vuoto: «Nuovo» in alto a sinistra'); return }
  lvApriEsempio()
  const computo = L.revisioni[0]
  if (!computo?.voci.length) return
  let contr = '', sal = ''
  const fatto = aggiorna((l) => {
    const c = promuoviAContratto(chiudi(l, computo.id, oggi()), computo.id, { data: oggi(), ribassoPct: 10 })
    const s = nuovoSal(c.lavoro, oggi())
    contr = c.id; sal = s.id
    const voci = revisione(s.lavoro, c.id).voci.filter((v) => v.misure.length)
    return voci.slice(0, Math.ceil(voci.length / 2)).reduce((x, v) => modificaRigaAvanzamento(x, s.id, v.id, { misure: v.misure.map((m) => ({ ...m })) }), s.lavoro)
  })
  if (!fatto) return
  vista.mostra = 'tutte'
  apri(sal)
  const pagine: Record<string, string> = { computo: computo.id, contratto: contr, sal }
  window.setTimeout(() => startTour(PASSI_CANTIERE, { vai: (p) => { const id = pagine[p]; if (id) apri(id) } }), 400)
}
