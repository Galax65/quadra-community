/**
 * Contabilità — CONTO FINALE + RELAZIONE FINALE (art. 12 c. 1 lett. e) e c. 5 All. II.14). Compilati dal
 * Direttore dei Lavori dopo l'ultimazione: importi finali complessivi, credito
 * residuo dell'impresa; la relazione descrive le vicende dell'esecuzione e il
 * giudizio motivato sulle domande (riserve) non transatte.
 */
import { renderDocPage, escHtml } from '../../../shared/doc/doc'
import { eur } from '../../../shared/format'
import type { Appalto, Partita, Sal, Riserva, Verbale, ListaEconomia } from './types'
import { calcolaSals, totaleContrattuale, round2 } from './contabilita'
import { importoInLettere, elencoCertificatiHTML } from './certificato'
import { datiContratto } from './dati-contratto'
import { enteDi, footerFieldsDi, headMetaDi, kickerDi, firmeHTML, orTodo, ilDirettore, discDi, etichettaRitenuta, luogoDataHTML, firmaCommittente, dichiarazioniChiusura, perizieDi } from './doc-common'
import { VERBALE_LABEL } from './verbali'
import { statoRiserva, RISERVA_LABEL, riserveAperte, importoRiserveAperte, GIORNI_FIRMA_CONTO_FINALE } from './riserve'
import { addDaysIt } from '../../../shared/date-it'
import { notaSemplificata } from './semplificata'
import { tempi, tempiHTML } from './tempi'
import { penale, penaleDovuta, penaleHTML } from './penali'
import { statoSvincolo, svincoloHTML } from './svincolo'

/** Gli importi che chiudono il conto finale: contabilizzato, acconti, penale e saldo; null senza stato finale. */
export function importiFinali(appalto: Appalto, partite: Partita[], sals: Sal[], verbali?: Verbale[], liste?: ListaEconomia[]): { totale: number; acconti: number; penale: number; saldo: number; data?: string } | null {
  const u = calcolaSals(appalto, partite, sals, liste).at(-1)
  if (!u || !sals.at(-1)?.finale) return null
  const p = penale(appalto, partite, tempi(appalto, verbali)), dovuta = penaleDovuta(p) ? p.importo : 0
  return { totale: u.totaleContabilizzato, acconti: u.salPrecedenti, penale: dovuta, saldo: round2(u.importoSal + u.ritenuta - dovuta), ...(u.data ? { data: u.data } : {}) }
}

export function contoFinaleHTML(appalto: Appalto, partite: Partita[], sals: Sal[], verbali?: Verbale[], liste?: ListaEconomia[], riserve?: Riserva[], oggi?: string): string {
  const results = calcolaSals(appalto, partite, sals, liste)
  const ultimo = results[results.length - 1]
  const totContab = ultimo ? ultimo.totaleContabilizzato : 0
  const ritenuta = ultimo ? ultimo.ritenuta : 0
  const giaPagato = ultimo ? ultimo.salPrecedenti : 0
  const creditoResiduo = ultimo ? ultimo.importoSal : 0
  /* IL SALDO: il contabilizzato meno gli acconti pagati (e la penale). Comprende le
     ritenute trattenute sui certificati, che si pagano con la liquidazione finale:
     è il «credito netto dell'impresa a saldo» degli atti, e il CRE lo liquida. */
  const pen0 = penale(appalto, partite, tempi(appalto, verbali, oggi))
  const saldo = round2(creditoResiduo + ritenuta - (penaleDovuta(pen0) ? pen0.importo : 0))
  const contrattuale = totaleContrattuale(appalto, partite)
  const dc = datiContratto(appalto, partite)
  // Gate SOFT: il conto finale presuppone il certificato di ultimazione (da cui
  // decorrono i termini). Se manca, si avvisa ma il documento resta producibile.
  const haUltimazione = (verbali || []).some((v) => v.tipo === 'ultimazione')
  // Il conto finale è il luogo in cui il ritardo si trattiene e la ritenuta si
  // svincola: entrambi dipendono da atti (ultimazione, collaudo, DURC), non da
  // una scelta fatta qui.
  const t = tempi(appalto, verbali, oggi)
  const pen = penale(appalto, partite, t)
  // la ritenuta è PROGRESSIVA (0,50% del contabilizzato a tutto il SAL): quella maturata è dell'ultimo, non la somma
  const ritenutaMaturata = ultimo ? ultimo.ritenuta : 0
  const sv = statoSvincolo(appalto, Math.round(ritenutaMaturata * 100) / 100)
  const avviso = haUltimazione ? '' : `<p class="note" style="border-left-color:#b02a7a">Avviso: non risulta redatto il <b>certificato di ultimazione dei lavori</b>, dal quale decorrono i termini per il conto finale. Redigerlo dalla timeline prima di trasmettere il conto finale.</p>`
  const body = `
    ${avviso}
    ${notaSemplificata(appalto, partite)}
    <p class="note">Conto finale dei lavori — compilato dopo l'ultimazione e sottoscritto dall'impresa esecutrice. Importi al netto di IVA.</p>
    <h2 class="sec-h">Riepilogo finale</h2>
    <table class="dtable"><tbody>
      <tr><td>Importo contrattuale dell'appalto</td><td class="num">${eur(contrattuale)}</td></tr>
      ${dc.importoConPerizie != null ? `<tr><td>Importo aggiornato ${perizieDi((appalto.perizie || []).filter((p) => p.approvata !== false).length, 'con')} (approvat${(appalto.perizie || []).filter((p) => p.approvata !== false).length === 1 ? 'a' : 'e'}: ${(appalto.perizie || []).filter((p) => p.approvata !== false).map((p) => 'n. ' + p.numero + (p.dataApprovazione || p.data ? ' del ' + escHtml(p.dataApprovazione || p.data || '') : '')).join(', ')})</td><td class="num">${eur(dc.importoConPerizie)}</td></tr>` : ''}
    </tbody></table>
    <h2 class="sec-h">Stato finale dei lavori${ultimo?.data ? ` eseguiti a tutto il ${escHtml(ultimo.data)}` : ''}</h2>
    <table class="dtable"><tbody>
      ${ultimo ? `<tr><td>Lavori eseguiti${appalto.importiAMano ? ', al netto del ribasso' : ultimo.lavoriCorpo ? ' (a misura e a corpo)' : ''}</td><td class="num">${eur(round2(ultimo.lavoriEseguiti))}</td></tr>
      ${ultimo.ribassoImporto ? `<tr><td>a dedurre: ribasso contrattuale del ${escHtml(String(ultimo.ribassoPct).replace('.', ','))}%</td><td class="num">− ${eur(ultimo.ribassoImporto)}</td></tr><tr><td>Lavori al netto del ribasso</td><td class="num">${eur(ultimo.lavoriNetti)}</td></tr>` : ''}
      ${ultimo.oneriSicurezzaEseguiti ? `<tr><td>Costi della sicurezza (non soggetti a ribasso)</td><td class="num">${eur(ultimo.oneriSicurezzaEseguiti)}</td></tr>` : ''}
      ${ultimo.revisioneProgressiva ? `<tr><td>Compensazione per revisione dei prezzi (art. 60)</td><td class="num">${eur(ultimo.revisioneProgressiva)}</td></tr>` : ''}
      ${ultimo.detrazioni ? `<tr><td>a dedurre: detrazioni</td><td class="num">− ${eur(ultimo.detrazioni)}</td></tr>` : ''}` : ''}
      <tr class="tot"><td>IMPORTO TOTALE DEI LAVORI</td><td class="num">${eur(totContab)}</td></tr>
      ${ultimo?.anticipazione ? `<tr><td>a dedurre: anticipazione recuperata</td><td class="num">− ${eur(ultimo.recuperoAnticipazione)}</td></tr>` : ''}
      <tr><td>a dedurre: acconti corrisposti con i certificati di pagamento</td><td class="num">− ${eur(giaPagato)}</td></tr>
      ${penaleDovuta(pen) ? `<tr><td>a dedurre: penale per il ritardo (${pen.giorni} ${pen.giorni === 1 ? 'giorno' : 'giorni'} × ${eur(pen.giornaliera)})</td><td class="num">− ${eur(pen.importo)}</td></tr>` : ''}
      <tr class="tot"><td>CREDITO RESIDUO dell'impresa a saldo (netto IVA)</td><td class="num">${eur(saldo)}</td></tr>
      ${ritenuta ? `<tr><td>di cui ${escHtml(etichettaRitenuta(appalto))} trattenuta sui certificati, da svincolare con la liquidazione finale</td><td class="num">${eur(ritenuta)}</td></tr>` : ''}
    </tbody></table>
    <p class="prose"><i>Diconsi euro ${escHtml(importoInLettere(saldo))} oltre IVA.</i></p>
    ${elencoCertificatiHTML(appalto, partite, sals, liste, () => true, 'Acconti corrisposti', 'Totale degli acconti corrisposti')}
    ${tempiHTML(t)}
    ${penaleHTML(pen, t)}
    ${appalto.privato
      ? `${ritenuta ? `<p class="prose">La ritenuta di garanzia si restituisce all'impresa nei modi e nei tempi del contratto.</p>` : ''}
         <p class="prose">L'impresa sottoscrive il presente conto finale per accettazione; eventuali contestazioni vanno indicate all'atto della firma.</p>`
      : `${svincoloHTML(sv)}
    ${sottoscrizioneHTML(appalto, riserve, oggi)}`}
    ${luogoDataHTML(appalto, oggi || ultimo?.data)}
    ${firmeHTML([{ ruolo: ilDirettore(appalto), nome: appalto.direttoreLavori }, { ruolo: "L'impresa esecutrice", nome: appalto.impresa?.rappresentante || appalto.impresa?.denominazione }, firmaCommittente(appalto)])}
  `
  return renderDocPage({
    tool: 'contabilita', brand: 'none', enteHeader: enteDi(appalto),
    kicker: kickerDi(appalto, 'Conto finale'),
    title: 'Conto Finale dei Lavori',
    headMeta: headMetaDi(appalto),
    bodyHTML: body,
    footer: { fields: footerFieldsDi(appalto), disc: discDi(appalto, 'Art. 12 c. 1 lett. e) Allegato II.14 D.Lgs. 36/2023. La ritenuta di garanzia (art. 11 c. 6) si svincola in sede di liquidazione finale, dopo il collaudo o il CRE, previo DURC regolare.'), page: 'Conto finale' },
    docTitle: `Conto Finale — ${appalto.oggetto || 'Lavori'}`,
  })
}

/**
 * SOTTOSCRIZIONE DEL CONTO FINALE E CONFERMA DELLE RISERVE (art. 7 c. 3).
 *
 * È il passaggio in cui le pretese dell'impresa vivono o muoiono, e va scritto
 * sull'atto, non lasciato alla memoria di chi lo firma: il termine assegnato,
 * l'elenco delle riserve da confermare una per una, e la conseguenza della
 * mancata conferma. Le riserve già definite in via conciliativa non vanno
 * riconfermate e si elencano a parte.
 */
function sottoscrizioneHTML(appalto: Appalto, riserve?: Riserva[], oggi?: string): string {
  const it = appalto.contoFinale || {}
  const gg = Math.min(GIORNI_FIRMA_CONTO_FINALE, Math.max(1, it.giorniTermine || GIORNI_FIRMA_CONTO_FINALE))
  const scadenza = addDaysIt(it.dataInvito, gg)
  const aperte = riserveAperte(riserve)
  const definite = (riserve || []).filter((r) => r.esito === 'definita' || r.esito === 'rinunciata')
  const elenco = aperte.length
    ? `<ul class="excl">${aperte.map((r) => {
        const st = statoRiserva(r, oggi)
        return `<li>Riserva n. ${escHtml(String(r.numero))} — ${escHtml(r.oggetto || '—')}${r.importo != null ? ` · pretesa ${eur(r.importo)}` : ' · non quantificata'}${r.data ? ` · iscritta il ${escHtml(r.data)}` : ''} <i>(${escHtml(RISERVA_LABEL[st.stato])})</i>${r.confermataContoFinale ? ' — <b>confermata</b>' : ''}</li>`
      }).join('')}</ul>
       <p class="prose">Totale delle pretese quantificate da confermare: <b>${eur(importoRiserveAperte(riserve))}</b>.</p>`
    : '<p class="prose">Non risultano riserve da confermare: alla data del presente conto finale non ve ne sono di iscritte e non definite.</p>'
  const stato = it.esito === 'firmatoConConferma'
    ? `<p class="prose">Il conto finale è stato sottoscritto dall'esecutore${it.dataFirma ? ` in data ${escHtml(it.dataFirma)}` : ''}, con conferma delle riserve sopra elencate.</p>`
    : it.esito === 'firmatoSenzaConferma'
      ? `<p class="prose">Il conto finale è stato sottoscritto dall'esecutore${it.dataFirma ? ` in data ${escHtml(it.dataFirma)}` : ''} <b>senza confermare</b> le domande già formulate nel registro di contabilità: il conto finale si ha come da lui definitivamente accettato.</p>`
      : it.esito === 'nonFirmato'
        ? `<p class="prose">L'esecutore <b>non ha sottoscritto</b> il conto finale nel termine assegnato${scadenza ? ` (scaduto il ${escHtml(scadenza)})` : ''}: il conto finale si ha come da lui definitivamente accettato.</p>`
        : `<p class="prose">L'esecutore è invitato a prendere cognizione del conto finale e a sottoscriverlo${it.dataInvito ? `, essendo stato invitato in data ${escHtml(it.dataInvito)},` : ''} entro il termine di ${escHtml(String(gg))} giorni${scadenza ? `, cioè entro il <b>${escHtml(scadenza)}</b>` : ''}.</p>`
  return `<h2 class="sec-h">Sottoscrizione del conto finale e conferma delle riserve</h2>
    ${stato}
    <p class="prose">All'atto della firma l'esecutore non può iscrivere domande diverse, per oggetto o per importo, da quelle formulate nel registro di contabilità, e deve <b>confermare</b>, a pena di decadenza, quelle per le quali non siano intervenute procedure conciliative. Se non firma nel termine assegnato, o se sottoscrive senza confermare le domande, <b>il conto finale si ha come da lui definitivamente accettato</b> (art. 7 c. 3 All. II.14 D.Lgs. 36/2023).</p>
    ${elenco}
    ${definite.length ? `<p class="prose">Riserve già definite in corso d'opera, che non richiedono conferma: ${definite.map((r) => `n. ${escHtml(String(r.numero))}${r.notaEsito ? ` (${escHtml(r.notaEsito)})` : ''}`).join(', ')}.</p>` : ''}`
}

/** Quello che la relazione dice e che non sta nella contabilità. */
export interface OpzioniRelazione {
  /** Il totale dell'ultimo quadro economico approvato, e quale. */
  spesaAutorizzata?: { importo: number; quale: string }
  /** Gli atti di altri acquisiti (strutture ultimate, collaudo statico…), con gli estremi. */
  allegati?: { titolo: string; estremi?: string; data?: string }[]
}

const POSIZIONI = [['inps', 'INPS'], ['inail', 'INAIL'], ['cassaEdile', 'Cassa edile'], ['cciaa', 'Camera di commercio'], ['rea', 'REA']] as const

export function relazioneFinaleHTML(appalto: Appalto, partite: Partita[], sals: Sal[], riserve?: Riserva[], testo?: string, verbali?: Verbale[], liste?: ListaEconomia[], oggi?: string, o: OpzioniRelazione = {}): string {
  const results = calcolaSals(appalto, partite, sals, liste)
  // Allegati obbligatori: i verbali/comunicazioni prodotti in corso d'opera, in ordine di data.
  const atti = [...(verbali || [])].sort((x, y) => (x.data || '').split('/').reverse().join('').localeCompare((y.data || '').split('/').reverse().join('')))
  const allegatiTxt = atti.length
    ? `<ul class="excl">${atti.map((v) => `<li>${escHtml(VERBALE_LABEL[v.tipo])}${v.numero != null ? ` n. ${escHtml(String(v.numero))}` : ''}${v.data ? ` del ${escHtml(v.data)}` : ''}${v.oggetto ? ` — ${escHtml(v.oggetto)}` : ''}</li>`).join('')}</ul>`
    : '<p class="prose">Nessun verbale o comunicazione registrato in corso d\'opera.</p>'
  const nonTransatte = riserveAperte(riserve)
  const riserveTxt = (riserve && riserve.length)
    ? `<ul class="excl">${riserve.map((r) => {
        const st = statoRiserva(r, oggi)
        return `<li>Riserva n. ${escHtml(String(r.numero))}${r.importo != null ? ` (${eur(r.importo)})` : ' (non quantificata)'}: ${escHtml(r.oggetto)}
          <br><i>${escHtml(RISERVA_LABEL[st.stato])}${r.data ? ` · iscritta il ${escHtml(r.data)}` : ''}${r.dataEsplicitazione ? ` · esplicitata il ${escHtml(r.dataEsplicitazione)}` : ''}${r.confermataContoFinale ? ' · confermata al conto finale' : ''}</i>
          <br>${r.controdeduzioni ? escHtml(r.controdeduzioni) : 'giudizio motivato del DL da formulare'}</li>`
      }).join('')}</ul>
      <p class="prose">Riserve non transatte alla data della presente relazione: <b>${escHtml(String(nonTransatte.length))}</b>, per complessivi <b>${eur(importoRiserveAperte(riserve))}</b> di pretese quantificate. Su di esse il direttore dei lavori esprime il giudizio motivato che precede; quelle iscritte nel registro e confermate nel conto finale sono esaminate in sede di collaudo.</p>`
    : '<p class="prose">Alla data della presente relazione non risultano riserve non transatte.</p>'
  const ultimo = results[results.length - 1]
  const totContab = ultimo ? ultimo.totaleContabilizzato : 0
  const dc = datiContratto(appalto, partite)
  const contrattuale = totaleContrattuale(appalto, partite)
  const t = tempi(appalto, verbali, oggi)
  const pen = penale(appalto, partite, t)
  const penaleImp = penaleDovuta(pen) ? pen.importo : 0
  const saldo = round2((ultimo ? ultimo.importoSal + ultimo.ritenuta : 0) - penaleImp)
  const rib = dc.ribassoPct != null ? `${escHtml(String(Math.round(dc.ribassoPct * 1e6) / 1e6).replace('.', ','))}%` : ''
  const perizie = (appalto.perizie || []).filter((p) => p.approvata !== false)
  const finali = new Set(sals.filter((s) => s.finale).map((s) => s.numero))
  const acconti = results.filter((r) => !finali.has(r.numero) && r.importoSal > 0)
  const sez = (n: number, titolo: string): string => `<h2 class="sec-h">${n}. ${escHtml(titolo)}</h2>`
  const voce = (k: string, v: string): string => `<p class="prose"><b>${escHtml(k)}:</b> ${v}</p>`
  const daCompletare = '<i class="nd">da completare a cura del direttore dei lavori</i>'
  const reg = appalto.registrazione
  const estremiContratto = [
    appalto.dataStipula ? `stipulato in data ${escHtml(appalto.dataStipula)}` : 'stipulato in data ' + orTodo(''),
    appalto.numeroContratto ? escHtml(appalto.numeroContratto) : '',
    reg && (reg.numero || reg.data) ? `registrato${reg.luogo ? ` a ${escHtml(reg.luogo)}` : ''}${reg.data ? ` il ${escHtml(reg.data)}` : ''}${reg.numero ? ` al n. ${escHtml(reg.numero)}` : ''}` : '',
  ].filter(Boolean).join(', ')
  // le partite introdotte con una perizia sono i nuovi prezzi; quelle portate a zero, le lavorazioni soppresse
  const nuove = partite.filter((p) => (p.introdottaSal ?? 1) > 1)
  const soppresse = partite.filter((p) => (p.introdottaSal ?? 1) <= 1 && perizie.some((pz) => pz.voci.some((v) => v.partitaId === p.id && (p.modalita === 'corpo' ? v.importo === 0 : v.qty === 0))))
  const elenco = (ps: Partita[]): string => `<ul class="excl">${ps.map((p) => `<li>${escHtml(p.descrizione)}</li>`).join('')}</ul>`
  const consegna = (verbali || []).find((v) => v.tipo === 'consegna' && v.data)?.data || appalto.dataConsegna
  // Vicende dell'esecuzione: testo del DL (paragrafi separati da a-capo) o una riga di sintesi.
  const vicende = (testo && testo.trim())
    ? testo.trim().split(/\n{2,}|\n/).filter(Boolean).map((p) => `<p class="prose">${escHtml(p)}</p>`).join('')
    : `<p class="prose">I lavori si sono svolti in conformità alle norme contrattuali e alle disposizioni date dalla direzione dei lavori.${perizie.length ? ` Le variazioni apportate sono giustificate ${perizieDi(perizie.length, 'da')} sopra citat${perizie.length === 1 ? 'a' : 'e'}.` : ''}</p>`
  const effetti = [t.proroghe.length ? 'delle proroghe' : '', t.sospensioni.length ? 'delle sospensioni' : '', t.perizie.length ? 'delle perizie' : ''].filter(Boolean)
  const posizioni = POSIZIONI.flatMap(([k, nome]) => (appalto.posizioni?.[k] ? [`${nome}: ${escHtml(appalto.posizioni[k])}`] : []))
  let n = 0
  const body = `
    ${sez(++n, 'Progetto')}
    <p class="prose">Lavori di <b>${orTodo(appalto.oggetto)}</b>${appalto.cup ? ` — CUP ${escHtml(appalto.cup)}` : ''}${appalto.cig ? ` — CIG ${escHtml(appalto.cig)}` : ''}${appalto.progettista ? `, su progetto redatto da ${escHtml(appalto.progettista)}` : ''}: importo dei lavori a base di gara ${eur(round2(dc.importoProgetto - dc.sicurezza))}, oltre a ${eur(dc.sicurezza)} per costi della sicurezza non soggetti a ribasso, per complessivi ${eur(dc.importoProgetto)}.${appalto.approvazioneProgetto ? ` Il progetto è stato approvato con ${escHtml(appalto.approvazioneProgetto)}.` : ''}</p>
    ${sez(++n, 'Appalto e contratto')}
    <p class="prose">I lavori sono stati ${!appalto.privato && appalto.aggiudicazione ? `aggiudicati con ${escHtml(appalto.aggiudicazione)}` : 'affidati'} all'impresa <b>${orTodo(appalto.impresa?.denominazione)}</b>${appalto.impresa?.indirizzo ? ` — ${escHtml(appalto.impresa.indirizzo)}` : ''} per l'importo contrattuale di <b>${eur(contrattuale)}</b> (${eur(round2(contrattuale - dc.sicurezza))} per lavori${rib ? `, al netto del ribasso del ${rib}` : ''}, oltre a ${eur(dc.sicurezza)} per costi della sicurezza), oltre IVA.</p>
    <p class="prose">Il contratto è stato ${estremiContratto}.</p>
    ${sez(++n, 'Atti di variante e somma autorizzata')}
    ${perizie.length ? `${perizie.map((pz) => `<p class="prose">Perizia di variante n. ${escHtml(String(pz.numero))}${pz.data ? ` del ${escHtml(pz.data)}` : ''}${pz.dataApprovazione ? `, approvata il ${escHtml(pz.dataApprovazione)}` : ''}${pz.oggetto ? ` — ${escHtml(pz.oggetto)}` : ''}.${pz.motivazione ? ` ${escHtml(pz.motivazione)}` : ''}</p>`).join('')}
    ${soppresse.length ? `<p class="prose">Lavorazioni previste e non realizzate:</p>${elenco(soppresse)}` : ''}
    ${nuove.length ? `<p class="prose">Nuove lavorazioni, a integrazione di quelle di progetto:</p>${elenco(nuove)}` : ''}
    <p class="prose">La somma complessiva netta autorizzata per i lavori risulta dal seguente prospetto:</p>
    <table class="dtable"><tbody>
      <tr><td>a) per il contratto principale</td><td class="num">${eur(contrattuale)}</td></tr>
      ${dc.importoConPerizie != null ? `<tr><td>b) ${perizieDi(perizie.length, 'con')}</td><td class="num">${eur(dc.importoConPerizie)}</td></tr>` : ''}
    </tbody></table>` : '<p class="prose">Nel corso dei lavori non sono state approvate perizie di variante: la somma autorizzata è l\'importo contrattuale di ' + eur(contrattuale) + '.</p>'}
    ${o.spesaAutorizzata ? `<p class="prose">La spesa complessiva autorizzata, secondo il quadro economico ${escHtml(o.spesaAutorizzata.quale)}, è di <b>${eur(o.spesaAutorizzata.importo)}</b>.</p>` : ''}
    ${sez(++n, 'Tempi di esecuzione')}
    ${voce('Consegna dei lavori', consegna ? `i lavori sono stati consegnati${appalto.consegnaParziale ? ' in parte' : ''} con verbale in data ${escHtml(consegna)}${appalto.consegnaParziale?.ultima ? `, e per la parte rimasta con verbale in data ${escHtml(appalto.consegnaParziale.ultima)}, da cui decorrono i termini` : ''}.` : orTodo(''))}
    ${voce('Tempo stabilito per l\'esecuzione', t.giorniUtili != null ? `${escHtml(String(t.giorniUtili))} giorni naturali e consecutivi dalla consegna; il termine utile scadeva il ${orTodo(t.termineContrattuale)}.` : orTodo(''))}
    ${voce('Proroghe', t.proroghe.length ? t.proroghe.map((p) => `proroga di ${escHtml(String(p.giorni))} giorni${p.data ? ` concessa in data ${escHtml(p.data)}` : ''}${p.oggetto ? ` (${escHtml(p.oggetto)})` : ''}`).join('; ') + '.' : 'nessuna.')}
    ${voce('Sospensioni e riprese', t.sospensioni.length ? t.sospensioni.map((sp, i) => `sospensione n. ${i + 1} dal ${escHtml(sp.dal)}${sp.motivo ? ` (${escHtml(sp.motivo)})` : ''}${sp.al ? `, ripresa il ${escHtml(sp.al)}` : ', non ancora ripresa'}`).join('; ') + '.' : 'nessuna.')}
    ${t.perizie.length ? voce('Maggior tempo per le perizie', t.perizie.map((p) => `${p.giorni} giorni con la perizia di variante n. ${p.numero}`).join('; ') + '.') : ''}
    ${voce('Scadenza definitiva del tempo utile', effetti.length ? `per effetto ${effetti.length > 1 ? `${effetti.slice(0, -1).join(', ')} e ${effetti.at(-1)}` : effetti[0]} il tempo utile è stato protratto a tutto il ${orTodo(t.termineVigente)}.` : `${orTodo(t.termineVigente)}.`)}
    ${voce('Ultimazione dei lavori', t.ultimazione ? `i lavori sono stati ultimati il ${escHtml(t.ultimazione)}, come accertato con il certificato di ultimazione, ${t.ritardo > 0 ? `<b>con ${escHtml(String(t.ritardo))} giorni di ritardo</b> sul termine vigente` : 'e quindi in tempo utile'}.` : orTodo(''))}
    ${sez(++n, 'Contabilità')}
    ${voce('Lavori in economia', ultimo?.lavoriEconomia ? `sono stati eseguiti lavori in economia per ${eur(ultimo.lavoriEconomia)}.` : 'nel corso dei lavori non sono stati eseguiti lavori in economia.')}
    ${voce('Certificati di acconto', acconti.length ? `durante il corso dei lavori sono stati emessi complessivamente n. ${acconti.length} certificati di pagamento, per un importo totale di ${eur(ultimo ? ultimo.salPrecedenti : 0)}.` : 'nessun certificato di acconto emesso.')}
    <p class="prose"><b>Stato finale:</b> lo stato finale dei lavori eseguiti${ultimo?.data ? ` a tutto il ${escHtml(ultimo.data)}` : ''} importa complessivamente nette <b>${eur(totContab)}</b>, così distinte:</p>
    <table class="dtable"><tbody>
      ${ultimo ? `<tr><td>Importo dei lavori eseguiti${appalto.importiAMano ? ', al netto del ribasso' : ''}</td><td class="num">${eur(round2(ultimo.lavoriEseguiti))}</td></tr>
      ${ultimo.ribassoImporto ? `<tr><td>a dedurre: ribasso contrattuale del ${escHtml(String(ultimo.ribassoPct).replace('.', ','))}%</td><td class="num">− ${eur(ultimo.ribassoImporto)}</td></tr><tr><td>Lavori al netto del ribasso</td><td class="num">${eur(ultimo.lavoriNetti)}</td></tr>` : ''}
      ${ultimo.oneriSicurezzaEseguiti ? `<tr><td>Costi della sicurezza</td><td class="num">${eur(ultimo.oneriSicurezzaEseguiti)}</td></tr>` : ''}
      ${ultimo.revisioneProgressiva ? `<tr><td>Compensazione per revisione dei prezzi (art. 60)</td><td class="num">${eur(ultimo.revisioneProgressiva)}</td></tr>` : ''}
      ${ultimo.detrazioni ? `<tr><td>a dedurre: detrazioni</td><td class="num">− ${eur(ultimo.detrazioni)}</td></tr>` : ''}` : ''}
      <tr class="tot"><td>IMPORTO TOTALE DEI LAVORI</td><td class="num">${eur(totContab)}</td></tr>
      ${acconti.map((r) => { const s = sals.find((x) => x.numero === r.numero); return `<tr><td>a dedurre: certificato n. ${escHtml(String(s?.numeroCertificato ?? r.numero))}${s?.dataCertificato ? ` in data ${escHtml(s.dataCertificato)}` : ''}</td><td class="num">− ${eur(r.importoSal)}</td></tr>` }).join('')}
      ${penaleImp ? `<tr><td>a dedurre: penale per il ritardo</td><td class="num">− ${eur(penaleImp)}</td></tr>` : ''}
      <tr class="tot"><td>RESTA IL CREDITO NETTO DELL'IMPRESA a saldo</td><td class="num">${eur(saldo)}</td></tr>
    </tbody></table>
    ${sez(++n, 'Andamento dei lavori')}
    ${vicende}
    ${sez(++n, 'Riserve dell\'esecutore')}
    ${riserveTxt}
    ${sez(++n, 'Dichiarazioni')}
    <p class="note">Fatti che la contabilità non registra: si scrivono in Documenti, fase «Conto finale e CRE» → Dichiarazioni di chiusura, e valgono anche per il certificato di regolare esecuzione.</p>
    ${dichiarazioniChiusura(appalto).map((x) => voce(x.etichetta, x.testo ? `${escHtml(x.testo)}${/[.;]$/.test(x.testo) ? '' : '.'}` : daCompletare)).join('')}
    ${appalto.privato ? '' : voce('Assicurazione degli operai', appalto.durc?.data ? `l'impresa risulta in regola con gli obblighi assicurativi e previdenziali (DURC ${appalto.durc.regolare === false ? '<b>non regolare</b>' : 'regolare'} del ${escHtml(appalto.durc.data)}).` : daCompletare)}
    ${posizioni.length ? voce('Posizioni dell\'impresa', `${posizioni.join('; ')}.`) : ''}
    ${(o.allegati ?? []).map((x) => voce(x.titolo, `${[x.estremi ? escHtml(x.estremi) : '', x.data ? `del ${escHtml(x.data)}` : ''].filter(Boolean).join(' ')}.`)).join('')}
    ${voce('Direzione dei lavori', `i lavori sono stati diretti da ${orTodo(appalto.direttoreLavori)}.`)}
    ${sez(++n, 'Allegati al conto finale')}
    ${allegatiTxt}
    ${luogoDataHTML(appalto, oggi || ultimo?.data)}
    ${firmeHTML([{ ruolo: ilDirettore(appalto), nome: appalto.direttoreLavori }])}
  `
  return renderDocPage({
    tool: 'contabilita', brand: 'none', enteHeader: enteDi(appalto),
    kicker: kickerDi(appalto, 'Relazione finale'),
    title: 'Relazione sul Conto Finale',
    headMeta: headMetaDi(appalto),
    bodyHTML: body,
    footer: { fields: footerFieldsDi(appalto), disc: discDi(appalto, 'Art. 12 c. 1 lett. e) e c. 5 Allegato II.14 D.Lgs. 36/2023 — allegata al conto finale.'), page: 'Relazione finale' },
    docTitle: `Relazione Finale — ${appalto.oggetto || 'Lavori'}`,
  })
}
