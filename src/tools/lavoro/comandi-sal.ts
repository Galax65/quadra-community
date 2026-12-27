/**
 * COMANDI — contratto e SAL.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { leggiNumeroCampo, leggiNumeroTesto } from '../../shared/campo-numero'
import { leggiCampo } from '../../shared/compositore/misure-edit'
import { nomeConSigla, contoFinale, datiAvanzamento, datiContabilita, emetti, eseguitoSotto, firmaAvanzamento, impostaPrezziUnitari, impostaPrezzoOfferto, impostaRibasso, impostaRibassoNp, impostaSottoComputo, modificaRigaAvanzamento, numeroProposto, nuovaPerizia, nuovoCre, nuovoSal, nuovoSalFinale, promuoviAContratto, revisione, sigla, vigente, vociEccedenti } from '../../shared/lavoro'

import { openModal } from '../../shared/ui/components/modal'
import { improntaSal } from '../contabilita/engine'
import { regolaRibasso } from './comandi-voci'
import { indiceBaseDi, indicePeriodo, indiciDeiSal } from '../../shared/lavoro/indici-revisione'
import { fonteIndici } from '../../shared/lavoro/tol'
import { periodoInParole } from './comandi-contabilita'
import { riepilogoPrima } from './comandi-revisore'
import { campo, finestra, scelta, spunta } from './finestre'
import { apri } from './main'
import { contabilitaMotore } from './motore-contabilita'
import { fmt, titoloAvanzamento } from './schermata'
import { L, aggiorna, av, esc, oggi, render, rev, toast, vista } from './stato'

/* ── Contratto e SAL ──────────────────────────────────────────────────── */

export async function lvPromuovi(): Promise<void> {
  const consegnati = L.revisioni.filter((r) => r.tipo === 'computo' && r.stato === 'chiusa').sort((a, b) => a.ordine - b.ordine)
  if (!consegnati.length) { toast('Prima si consegna un computo: diventa contratto un computo consegnato'); return }
  const cur = rev()
  const src = cur && cur.tipo === 'computo' && cur.stato === 'chiusa' ? cur : consegnati[consegnati.length - 1]
  const v = await finestra('Il computo diventa contratto', `
    <p class="lv-nota">Voci e prezzi del computo scelto diventano quelli del <b>contratto</b>, che prende una revisione nuova ed è subito in vigore: si passa al SAL. Ribasso o prezzi offerti si correggono finché nessun SAL è emesso.</p>
    ${scelta('da', 'Computo', consegnati.slice().reverse().map((r): [string, string] => [r.id, `${nomeConSigla(r, { prima: true, privato: !!datiContabilita(L).privato })} (${r.voci.length} voci)`]), src.id)}
    ${scelta('offerta', 'Offerta', [['ribasso', "A ribasso: un ribasso % sul totale dei lavori (mai sulla sicurezza)"], ['unitari', 'A prezzi unitari: il prezzo offerto di ogni articolo']], 'ribasso')}
    <div class="lv-righe">
      ${campo('ribasso', "Ribasso d'asta %", '', 'inputmode="decimal" placeholder="es. 12,35" style="width:120px"')}
      ${campo('numero', 'Revisione n.', numeroProposto(L), 'inputmode="numeric" style="width:80px"')}
      ${campo('data', 'Data del contratto', oggi())}
    </div>
    ${spunta('sal', 'Apri subito il SAL n. 1 (con il ribasso)', true)}
  `, 'Crea il contratto')
  if (!v) return
  const unitari = v.offerta === 'unitari'
  const rib = v.ribasso.trim() ? leggiNumeroTesto(v.ribasso) : 0
  if (!unitari && (rib == null || !Number.isFinite(rib))) { toast('Ribasso non valido'); return }
  let id = '', sal = ''
  aggiorna((l) => {
    const c = promuoviAContratto(l, v.da, { data: v.data || oggi(), numero: Number(v.numero), ...(unitari ? { prezziOfferti: {} } : { ribassoPct: rib ?? 0 }) })
    id = c.id
    if (unitari || !v.sal) return c.lavoro
    const s = nuovoSal(c.lavoro, v.data || oggi()); sal = s.id
    return s.lavoro
  }, unitari ? 'Contratto in vigore: scrivi i prezzi offerti, poi «＋ SAL n. 1…»' : undefined)
  if (sal) { vista.mostra = 'tutte'; apri(sal); toast(`Contratto ${sigla(revisione(L, id).numero)} in vigore: SAL n. 1 aperto`) }
  else if (id) { apri(id); if (!unitari) toast('Contratto in vigore') }
}

export async function lvPrezziUnitari(): Promise<void> {
  const r = rev(); if (!r || r.tipo !== 'contratto') return
  const ok = await openModal({ title: 'Offerta a prezzi unitari', message: "Si scrive il prezzo offerto di ogni articolo, nella colonna del prezzo; dove manca vale quello di progetto. Il ribasso non si applica più.", actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Passa ai prezzi unitari', variant: 'accent', value: true }] })
  if (ok === true) aggiorna((l) => impostaPrezziUnitari(l, r.id), 'Scrivi i prezzi offerti nella colonna del prezzo')
}

export function lvSetOfferto(artId: string, testo: string): void {
  const r = rev(); if (!r || r.tipo !== 'contratto') return
  const t = String(testo).trim()
  const n = t ? leggiNumeroTesto(t) : null
  if (n != null && !Number.isFinite(n)) { toast('Prezzo non valido'); render(); return }
  aggiorna((l) => impostaPrezzoOfferto(l, r.id, artId, n))
}

export async function lvRibasso(): Promise<void> {
  const r = rev(); if (!r || r.tipo !== 'contratto') return
  if (r.contratto?.prezziOfferti) {
    const ok = await openModal({ title: "Tornare all'offerta a ribasso?", message: 'I prezzi offerti scritti finora si perdono: vale il ribasso % sul totale dei lavori.', actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Passa al ribasso', variant: 'accent', value: true }] })
    if (ok !== true) return
  }
  const v = await finestra("Ribasso d'asta", `${campo('ribasso', 'Ribasso %', r.contratto?.ribassoPct != null ? String(r.contratto.ribassoPct).replace('.', ',') : '', 'inputmode="decimal" style="width:140px"')}
    <p class="lv-nota">Si deduce sul totale dei lavori di ogni SAL; gli oneri della sicurezza non lo subiscono.</p>`, 'Salva')
  if (!v) return
  const n = leggiNumeroTesto(v.ribasso || '0')
  if (n == null || !Number.isFinite(n)) { toast('Ribasso non valido'); return }
  aggiorna((l) => impostaRibasso(l, r.id, n))
}

export async function lvNuovoSal(): Promise<void> {
  const v = await finestra('Nuovo stato di avanzamento', `
    <p class="lv-nota">Si misura l'<b>eseguito a tutto il SAL</b>, voce per voce del contratto, nella stessa griglia del computo. Un SAL dopo il primo riparte dalle misure del precedente.</p>
    ${campo('data', 'Data del SAL', oggi())}`, 'Apri il SAL')
  if (!v) return
  let id = ''
  aggiorna((l) => { const s = nuovoSal(l, v.data || oggi()); id = s.id; return s.lavoro })
  if (id) { vista.mostra = L.avanzamenti.length > 1 ? 'misurate' : 'tutte'; apri(id) }
}

export async function lvEmetti(): Promise<void> {
  const a = av(); if (!a) return
  const cre = a.tipo === 'cre'
  const cf = cre ? contoFinale(L) : null
  const testo = cre
    ? `Il certificato si <b>approva</b>: il lavoro è chiuso. Conto finale € ${fmt(cf?.netto ?? 0)}, credito residuo dell'impresa € ${fmt(cf?.credito ?? 0)}.`
    : a.tipo === 'salFinale'
      ? 'Lo stato finale si <b>chiude</b>: da qui è in sola lettura, e viene il certificato di regolare esecuzione.'
      : 'Il SAL si <b>chiude</b>: da qui è in sola lettura, e si può aprire il successivo, che riparte dalle sue misure.'
  // le voci oltre il contratto si contabilizzano, ma lo si dice prima di emettere
  const ecc = cre ? [] : vociEccedenti(L, a)
  const avviso = ecc.length ? `<p class="lv-nota lv-eccede"><b>${ecc.length} voc${ecc.length === 1 ? 'e supera' : 'i superano'} la quantità di contratto</b>: si possono contabilizzare, ma la quantità si ridetermina solo con una perizia di variante.</p>
    <ul class="lv-nota">${ecc.slice(0, 12).map((e) => `<li class="lv-eccede"><b>${esc(e.codice)}</b> ${esc(e.descrizione)} — eseguito ${fmt(e.eseguito)} su ${fmt(e.contratto)} ${esc(e.um)}</li>`).join('')}${ecc.length > 12 ? `<li>… e altre ${ecc.length - 12}</li>` : ''}</ul>` : ''
  // la revisione dei prezzi: senza l'ISpx il SAL revisionale non si calcola (All. II.2-bis art. 5 c. 4: va con ogni SAL)
  const dc = datiContabilita(L)
  let revAvviso = ''
  let fissaIspx: number | null = null
  if (!cre && dc.revisioneAttiva && !dc.privato) {
    const ispx = indiciDeiSal(L.avanzamenti, fonteIndici(dc).indiciMensili, dc.dataConsegna)[a.id]
    const ismo = indiceBaseDi(fonteIndici(dc))
    const manca = [...(!ismo ? ["l'indice del mese di aggiudicazione (ISmo), nei dati del contratto"] : []), ...(!ispx ? ["l'indice del periodo di questo SAL (ISpx), nei «Dati del SAL» o nella tabella degli indici"] : [])]
    if (ispx?.daTabella) fissaIspx = ispx.valore
    revAvviso = manca.length
      ? `<p class="lv-nota lv-eccede"><b>Revisione dei prezzi: manca ${manca.join(' e ')}.</b> Emesso così, il SAL esce senza SAL revisionale; il conguaglio andrà nel SAL dopo o nel saldo (All. II.2-bis art. 5 c. 7).</p>`
      : `<p class="lv-nota">Revisione dei prezzi: ISpx ${String(ispx!.valore).replace('.', ',')}${ispx!.daTabella ? ' dalla tabella degli indici' : ''}, ISmo ${String(ismo!.valore).replace('.', ',')}. Il SAL revisionale entra nel fascicolo del SAL.</p>`
  }
  const rp = riepilogoPrima(a.id, cre ? 'Puoi approvare lo stesso.' : 'Puoi emettere lo stesso.')
  const v = await finestra(cre ? 'Approvazione del certificato di regolare esecuzione' : `Emissione del ${titoloAvanzamento(a)}`, `
    <p class="lv-nota">${testo}</p>${avviso}${revAvviso}${rp.html}
    ${campo('data', cre ? 'Data di approvazione' : 'Data di emissione', oggi())}`, cre ? 'Approva' : 'Emetti', rp.guarda)
  if (!v) return
  // l'ISpx preso dalla tabella si fissa nel SAL: correggere dopo la tabella non cambia un SAL emesso
  const fissa = (l: typeof L): typeof L => (fissaIspx != null ? datiAvanzamento(l, a.id, { indiceRevisione: fissaIspx }) : l)
  if (!aggiorna((l) => emetti(fissa(l), a.id, v.data || oggi()), cre ? 'CRE approvato: il lavoro è chiuso' : `${titoloAvanzamento(a)} emesso`)) return
  // la firma: l'impronta degli atti come sono stati emessi (se poi si riapre e si cambia, il registro degli atti lo dice)
  const m = contabilitaMotore(L)
  if (m && !cre) {
    const h = await improntaSal(m.appalto, m.partite, m.sals, a.n, m.liste)
    if (h) aggiorna((l) => firmaAvanzamento(l, a.id, h))
  }
}

/** Tutti i nuovi prezzi della perizia aperta: soggetti, non soggetti, come da contratto. */
export async function lvRibassoNp(): Promise<void> {
  const r = rev(); if (!r || r.stato !== 'aperta') return
  const n = r.articoli.filter((a) => a.origine === 'np' || a.origine === 'analisi').length
  if (!n) { toast('Nessun nuovo prezzo in questa revisione'); return }
  const v = await finestra('Ribasso sui nuovi prezzi', `
    <p class="lv-nota">${n} nuov${n === 1 ? 'o prezzo' : 'i prezzi'} in ${esc(sigla(r.numero))}. Col vecchio regolamento i NP, valutati al lordo, erano soggetti a ribasso (DPR 207/2010, art. 163); col D.Lgs. 36/2023 i NP determinati per analisi non lo sono automaticamente (parere MIT 3545/2025). Vale quello che dice il contratto. La scelta si cambia anche voce per voce, con ✎.</p>
    ${scelta('ribasso', 'Tutti i nuovi prezzi', [['', `come da contratto: ${regolaRibasso()}`], ['si', 'soggetti a ribasso'], ['no', 'non soggetti a ribasso']], '')}`, 'Applica')
  if (!v) return
  aggiorna((l) => impostaRibassoNp(l, r.id, v.ribasso === 'si' ? true : v.ribasso === 'no' ? false : undefined), 'Ribasso sui nuovi prezzi aggiornato')
}

export async function lvNuovaPerizia(): Promise<void> {
  const v0 = vigente(L)
  if (!v0) { toast('Una perizia cambia un contratto: prima si stipula il contratto'); return }
  const v = await finestra('Perizia di variante', `
    <p class="lv-nota">Una revisione nuova, copiata dal contratto vigente (${sigla(v0.numero)}): si cambiano le quantità e si aggiungono i nuovi prezzi. Approvata, i SAL successivi ne portano prezzi e numero; quelli già emessi restano com'erano.</p>
    <div class="lv-righe">
      ${campo('numero', 'Revisione n.', numeroProposto(L), 'inputmode="numeric" style="width:80px"')}
      ${campo('data', 'Data', oggi())}
    </div>
    ${campo('nome', 'Nome', '', 'placeholder="es. Perizia di variante n. 1"')}`, 'Crea la perizia')
  if (!v) return
  let id = ''
  aggiorna((l) => { const p = nuovaPerizia(l, { data: v.data || oggi(), numero: Number(v.numero), nome: v.nome.trim() || undefined }); id = p.id; return p.lavoro })
  if (id) { vista.mostra = 'tutte'; apri(id) }
}

export async function lvSalFinale(): Promise<void> {
  const v = await finestra('Stato finale dei lavori', `
    <p class="lv-nota">L'ultimo avanzamento: si misura tutto l'eseguito, ripartendo dalle misure dell'ultimo SAL. Dopo non si aprono altri SAL; viene il certificato di regolare esecuzione.</p>
    ${campo('data', 'Data', oggi())}`, 'Apri lo stato finale')
  if (!v) return
  let id = ''
  aggiorna((l) => { const f = nuovoSalFinale(l, v.data || oggi()); id = f.id; return f.lavoro })
  if (id) { vista.mostra = 'tutte'; apri(id) }
}

export async function lvCre(): Promise<void> {
  const v = await finestra('Certificato di regolare esecuzione', `
    <p class="lv-nota">Certifica lo stato finale: le misure si leggono, il conto finale dice il credito residuo dell'impresa.</p>
    ${campo('data', 'Data', oggi())}`, 'Crea il CRE')
  if (!v) return
  let id = ''
  aggiorna((l) => { const c = nuovoCre(l, v.data || oggi()); id = c.id; return c.lavoro })
  if (id) { vista.mostra = 'tutte'; apri(id) }
}

export function lvSalQta(voceId: string, testo: string): void {
  const a = av(); if (!a) return
  const t = String(testo).trim()
  const n = !t ? undefined : /[+*/x:()]/i.test(t) ? leggiCampo(t).valore ?? NaN : leggiNumeroTesto(t)
  if (n != null && !Number.isFinite(n)) { toast('Quantità non valida'); render(); return }
  aggiorna((l) => modificaRigaAvanzamento(l, a.id, voceId, { quantita: n ?? undefined }))
}
export function lvSalQuota(voceId: string, testo: string): void {
  const a = av(); if (!a) return
  // la casella è un campo numerico: il valore arriva col punto decimale, non all'italiana
  const n = String(testo).trim() ? leggiNumeroCampo(testo) : undefined
  if (n === null) { toast('Quota non valida'); render(); return }
  aggiorna((l) => modificaRigaAvanzamento(l, a.id, voceId, { quotaPct: n ?? undefined }))
}
/* Il sotto-computo dei lavori a corpo */
export function lvScNuova(voceId: string): void {
  const r = rev(); if (!r) return
  const v = r.voci.find((x) => x.id === voceId); if (!v) return
  aggiorna((l) => impostaSottoComputo(l, r.id, voceId, [...(v.sottoComputo || []), { id: `sc-${Date.now().toString(36)}`, descrizione: '', qty: 1, prezzo: 0 }]))
}
export function lvSc(voceId: string, i: number, k: string, testo: string): void {
  const r = rev(); if (!r) return
  const v = r.voci.find((x) => x.id === voceId); if (!v?.sottoComputo?.[i]) return
  const t = String(testo).trim()
  let val: unknown = t
  if (k === 'qty' || k === 'prezzo') { const n = t ? leggiNumeroTesto(t) : null; if (n != null && !Number.isFinite(n)) { toast('Numero non valido'); render(); return } val = n }
  aggiorna((l) => impostaSottoComputo(l, r.id, voceId, v.sottoComputo!.map((x, j) => (j === i ? { ...x, [k]: val } : x))))
}
export function lvScTogli(voceId: string, i: number): void {
  const r = rev(); if (!r) return
  const v = r.voci.find((x) => x.id === voceId); if (!v) return
  aggiorna((l) => impostaSottoComputo(l, r.id, voceId, (v.sottoComputo || []).filter((_, j) => j !== i)))
}
export function lvScEseg(voceId: string, sottoId: string, testo: string): void {
  const a = av(); if (!a) return
  const t = String(testo).trim()
  const n = t ? leggiNumeroTesto(t) : null
  if (n != null && !Number.isFinite(n)) { toast('Numero non valido'); render(); return }
  aggiorna((l) => eseguitoSotto(l, a.id, voceId, sottoId, n))
}

export async function lvDatiSal(): Promise<void> {
  const a = av(); if (!a || a.stato !== 'bozza') return
  if (a.tipo === 'cre') {
    // nel CRE la nota è la relazione sul conto finale del direttore dei lavori
    const v = await finestra('Relazione sul conto finale', `<label class="lv-f"><span>Il testo della relazione (va nella stampa)</span><textarea name="note" rows="10">${esc(a.note || '')}</textarea></label>`, 'Salva')
    if (v) aggiorna((l) => datiAvanzamento(l, a.id, { note: v.note.trim() || undefined }))
    return
  }
  const dc = datiContabilita(L)
  // l'ISpx che darebbe la tabella degli indici (vale se il campo resta vuoto)
  const dallaTabella = dc.revisioneAttiva ? indicePeriodo(fonteIndici(dc).indiciMensili, a.data, [...L.avanzamenti].filter((x) => x.tipo !== 'cre' && x.ordine < a.ordine).sort((x, y) => y.ordine - x.ordine)[0]?.data ?? dc.dataConsegna) : null
  const v = await finestra(`Dati del ${titoloAvanzamento(a)}`, `
    ${campo('detrazioni', 'Detrazioni a tutto il SAL €', a.detrazioni ? fmt(a.detrazioni) : '', 'inputmode="decimal" style="width:160px"')}
    <p class="lv-nota">Lavorazioni non conformi o in contestazione: l'importo si toglie dal contabilizzato del certificato (progressivo: vale a tutto il SAL).</p>
    ${dc.revisioneAttiva ? `${campo('indice', 'Indice sintetico revisionale del periodo (ISpx)', a.indiceRevisione != null ? String(a.indiceRevisione).replace('.', ',') : '', `inputmode="decimal" style="width:160px"${dallaTabella ? ` placeholder="${String(dallaTabella.valore).replace('.', ',')}"` : ''}`)}
    ${dallaTabella ? `<p class="lv-nota">Dalla tabella degli indici: <b>${String(dallaTabella.valore).replace('.', ',')}</b> (${esc(periodoInParole(dallaTabella.mesi))}). Vale se il campo resta vuoto; un valore scritto prevale.</p>` : ''}
    <p class="lv-nota">Revisione dei prezzi (art. 60): l'indice più aggiornato del periodo di maturazione del SAL; per un SAL di più mesi, la media degli indici del periodo (All. II.2-bis, Tab. B c. 6). Base: ${indiceBaseDi(fonteIndici(dc)) ? `ISmo = ${String(indiceBaseDi(fonteIndici(dc))!.valore).replace('.', ',')}` : '<b>indice del mese di aggiudicazione da scrivere nei dati del contratto</b>'}. ${dallaTabella ? '' : 'Vuoto = nessuna revisione su questo SAL (o scrivi gli indici mese per mese nella pagina del contratto).'}</p>` : ''}
    <label class="lv-f"><span>Note</span><textarea name="note" rows="3">${esc(a.note || '')}</textarea></label>`, 'Salva')
  if (!v) return
  const n = v.detrazioni.trim() ? leggiNumeroTesto(v.detrazioni) : 0
  if (n == null || !Number.isFinite(n)) { toast('Importo non valido'); return }
  const ind = v.indice?.trim() ? leggiNumeroTesto(v.indice) : null
  if (ind != null && !(Number.isFinite(ind) && ind > 0)) { toast('Indice non valido'); return }
  aggiorna((l) => datiAvanzamento(l, a.id, { detrazioni: n || undefined, note: v.note.trim() || undefined, ...(dc.revisioneAttiva ? { indiceRevisione: ind ?? undefined } : {}) }))
}
export function lvMostra(m: string): void { vista.mostra = m === 'tutte' ? 'tutte' : m === 'variate' ? 'variate' : m === 'eccedenti' ? 'eccedenti' : 'misurate'; render() }
