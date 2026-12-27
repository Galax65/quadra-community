/**
 * LA PERIZIA DI VARIANTE come ATTO (art. 120 D.Lgs. 36/2023; art. 5 All. II.14).
 *
 * Il quadro comparativo è uno degli elaborati della perizia, non la perizia: è
 * la tabella che mette a confronto contratto e variante. L'atto è la relazione
 * che dice PERCHÉ si varia — e la motivazione non è una formalità: è ciò che
 * rende legittima la variante — che cosa cambia, di quanto, entro quale limite,
 * e con quali nuovi prezzi.
 */
import { renderDocPage, escHtml } from '../../../shared/doc/doc'
import { eur, pctEsatta } from '../../../shared/format'
import type { Appalto, Partita, Perizia } from './types'
import { enteDi, footerFieldsDi, headMetaDi, kickerDi, firmeHTML, ilDirettore, discDi, firmaCommittente } from './doc-common'
import { quadroComparativo, periziaApprovata } from './perizie'
import { quadroEconomicoPerizia, formaAtto, FORMA_LABEL } from './sottomissione'
import { datiContrattoHTML, datiContratto } from './dati-contratto'
import { importiPerizia } from './perizie'
import { round2 } from './contabilita'
import { citaCaso, limiteDelCaso } from '../../../shared/lavoro/casi-variante'
import type { QuadriPerizia } from '../../../shared/quadro-economico'
import { quadriPeriziaHTML } from './quadro-spesa'

export function periziaHTML(appalto: Appalto, partite: Partita[], pz: Perizia, quadri: QuadriPerizia = {}): string {
  const q = quadroComparativo(partite, appalto.perizie, pz)
  const qe = quadroEconomicoPerizia(appalto, partite, pz)
  const np = partite.filter((p) => p.np?.periziaN === pz.numero)
  const variate = q.righe.filter((r) => Math.abs(r.differenza) >= 0.005)
  const forma = formaAtto(partite, appalto, pz)
  const stato = periziaApprovata(pz)
    ? appalto.importiAMano ? '<p class="note">Perizia <b>approvata</b>: i nuovi importi sono contratto.</p>' : `<p class="note">Perizia <b>approvata</b>: le nuove quantità e i nuovi importi sono contratto dallo stato di avanzamento n. ${escHtml(String(pz.dalSal))} in poi. Gli avanzamenti precedenti restano sul contratto di allora.</p>`
    : `<p class="warn"><b>Perizia in bozza.</b> Finché non è approvata non cambia il contratto: le quantità che seguono sono una proposta, e i nuovi prezzi restano in conto provvisorio.</p>`
  const righeQE = qe.map((r) => `<tr${r.voce.startsWith('Totale') ? ' class="tot"' : ''}>
      <td>${escHtml(r.voce)}${r.nota ? `<span class="sub">${escHtml(r.nota)}</span>` : ''}</td>
      <td class="num">${r.prima == null ? '—' : eur(r.prima)}</td>
      <td class="num">${r.dopo == null ? '—' : eur(r.dopo)}</td>
      <td class="num">${r.prima == null || r.dopo == null ? '—' : eur(Math.round((r.dopo - r.prima) * 100) / 100)}</td>
    </tr>`).join('')
  // la relazione come la scrive il DL: progetto, appalto, contratto, che cosa cambia, nuovo importo
  const dc = datiContratto(appalto, partite)
  const pub = !appalto.privato
  const rib = dc.ribassoPct != null ? `${escHtml(String(Math.round(dc.ribassoPct * 1e6) / 1e6).replace('.', ','))}%` : ''
  const ip = importiPerizia(appalto, partite, pz)
  const sicDopo = ip.sicurezzaDopo, lordoDopo = ip.lordoDopo, nettoDopo = ip.nettoDopo
  const soppresse = q.righe.filter((r) => r.importoPrima > 0 && r.importoDopo === 0).map((r) => r.partita).filter((p) => pz.voci.some((v) => v.partitaId === p.id && (p.modalita === 'corpo' ? v.importo === 0 : v.qty === 0)))
  const elenco = (ps: Partita[]): string => `<ul class="excl">${ps.map((p) => `<li>${escHtml(p.descrizione)}</li>`).join('')}</ul>`
  // col quadro economico, lordo e ribasso si leggono lì
  // col quadro economico, l'IVA (anche di più aliquote) sta lì: la tabella con un'aliquota sola lo contraddirebbe
  const conLordo = !!quadri.perizia && quadri.periziaRibasso?.lordo != null
  const oltre = pub ? limiteDelCaso(pz.casoArt120, ip.originario, ip.prima, ip.dopo) : null
  const relazione = `
    <h2 class="sec-h">1. Progetto principale</h2>
    <p class="prose">I lavori di <b>${escHtml(appalto.oggetto || '')}</b> sono stati posti a base di gara per l'importo di ${eur(round2(dc.importoProgetto - dc.sicurezza))}, oltre a ${eur(dc.sicurezza)} di oneri della sicurezza non soggetti a ribasso${appalto.progettista ? `, su progetto esecutivo redatto da ${escHtml(appalto.progettista)}` : ''}${appalto.approvazioneProgetto ? ` e approvato con ${escHtml(appalto.approvazioneProgetto)}` : ''}.</p>
    <h2 class="sec-h">2. ${pub ? 'Appalto e contratto' : 'Contratto'}</h2>
    <p class="prose">${pub && appalto.aggiudicazione ? `I lavori sono stati aggiudicati con ${escHtml(appalto.aggiudicazione)} all'impresa` : 'I lavori sono stati affidati all\'impresa'} <b>${escHtml(appalto.impresa?.denominazione || '')}</b>${appalto.impresa?.indirizzo ? ` – ${escHtml(appalto.impresa.indirizzo)}` : ''} per l'importo contrattuale di <b>${eur(dc.importoContratto)}</b> (${eur(round2(dc.importoContratto - dc.sicurezza))} per lavori oltre a ${eur(dc.sicurezza)} per oneri della sicurezza), escluso IVA${rib ? `, al netto del ribasso del ${rib}` : ''}.${appalto.dataStipula ? ` Il contratto è stato stipulato in data ${escHtml(appalto.dataStipula)}${appalto.numeroContratto ? `, ${escHtml(appalto.numeroContratto)}` : ''}.` : ''}</p>
    <h2 class="sec-h">3. La perizia di variante</h2>
    ${pz.motivazione ? `<p class="prose">${escHtml(pz.motivazione)}</p>` : `<p class="warn"><b>Motivazione non indicata</b> (si scrive in Documenti, nella fase della perizia). ${pub ? "Una variante si ammette solo nei casi dell'art. 120 D.Lgs. 36/2023, e il provvedimento deve dirne la ragione: senza motivazione l'atto non è completo." : 'Scrivi perché si varia: è la prima cosa che il committente legge.'}</p>`}
    ${pub && pz.casoArt120 ? `<p class="prose">La variante rientra fra le modifiche del contratto ammesse senza una nuova procedura di affidamento dall'${escHtml(citaCaso(pz.casoArt120))}.</p>` : ''}
    ${oltre ? `<p class="warn"><b>Oltre il limite del caso indicato</b> (${escHtml(oltre.norma)}): ${pctEsatta(oltre.valorePct)} contro il ${oltre.limitePct}% del contratto iniziale. ${escHtml(oltre.nota.charAt(0).toUpperCase() + oltre.nota.slice(1))}.</p>` : ''}
    ${soppresse.length ? `<p class="prose">Le lavorazioni previste e da non realizzare sono le seguenti:</p>${elenco(soppresse)}` : ''}
    ${np.length ? `<p class="prose">Le nuove lavorazioni, a integrazione di quelle previste in progetto, sono le seguenti:</p>${elenco(np)}` : ''}
    ${pz.attoApprovazione ? `<p class="prose">La perizia è approvata con ${escHtml(pz.attoApprovazione)}.</p>` : ''}
    <h2 class="sec-h">4. Nuovo importo dei lavori</h2>
    <p class="prose">L'importo dei lavori della perizia di variante è di <b>${eur(ip.dopo)}</b> (${eur(nettoDopo)} per lavori oltre a ${eur(sicDopo)} per oneri della sicurezza)${rib && !appalto.prezziUnitari ? `, comprensivo del ribasso d'asta del ${rib}` : ''}${ip.prima && ip.differenza ? `, con una variazione di <b>${ip.differenza > 0 ? '+' : '−'} ${eur(Math.abs(ip.differenza))}</b> rispetto all'importo contrattuale vigente, pari al ${pctEsatta(Math.abs(round2(ip.differenza / ip.prima * 100)))}` : ''}.${conLordo ? ' Il quadro economico che segue ne dà il lordo e il ribasso.' : ''}</p>
    ${!conLordo && !appalto.prezziUnitari && rib ? `<table class="dtable"><tbody>
      <tr><td>Lavori a prezzi di elenco</td><td class="num">${eur(lordoDopo)}</td></tr>
      <tr><td>Ribasso d'asta ${rib}</td><td class="num">− ${eur(round2(lordoDopo - nettoDopo))}</td></tr>
      <tr><td>Lavori al netto del ribasso</td><td class="num">${eur(nettoDopo)}</td></tr>
      <tr><td>Oneri della sicurezza</td><td class="num">${eur(sicDopo)}</td></tr>
      <tr class="tot"><td>Totale lavori della perizia</td><td class="num">${eur(ip.dopo)}</td></tr>
    </tbody></table>` : ''}
    ${pz.giorniAggiuntivi ? `<p class="prose">Per eseguire le lavorazioni di perizia il tempo utile è aumentato di <b>${pz.giorniAggiuntivi}</b> giorni naturali e consecutivi.</p>` : ''}
    ${quadri.progetto || quadri.perizia ? `<h2 class="sec-h">5. Quadro economico di progetto e di perizia</h2>${quadriPeriziaHTML(quadri)}` : ''}
    <h2 class="sec-h">Allegati tecnici</h2>`
  const body = `
    ${stato}
    ${relazione}
    ${datiContrattoHTML(appalto, partite)}
    ${pz.oggetto ? `<p class="prose"><b>Oggetto della variante:</b> ${escHtml(pz.oggetto)}</p>` : ''}
    <h2 class="sec-h">Che cosa cambia</h2>
    ${appalto.importiAMano ? (np.length ? `<p class="prose">La perizia introduce ${np.length} nuov${np.length === 1 ? 'o prezzo' : 'i prezzi'}.</p>` : '') : `<p class="prose">La perizia interessa <b>${variate.length}</b> ${variate.length === 1 ? 'lavorazione' : 'lavorazioni'} su ${q.righe.length}, con aumenti per ${eur(q.aumenti)} e diminuzioni per ${eur(q.diminuzioni)}${np.length ? `, e introduce ${np.length} nuov${np.length === 1 ? 'o prezzo' : 'i prezzi'}` : ''}. Il dettaglio voce per voce è nel <b>quadro comparativo</b> allegato.</p>`}
    <table class="dtable"><tbody>
      <tr><td>Importo contrattuale vigente (lavori netti e sicurezza)</td><td class="num">${eur(ip.prima)}</td></tr>
      <tr><td>Importo di perizia</td><td class="num">${eur(ip.dopo)}</td></tr>
      <tr class="tot"><td>Variazione${ip.prima ? ` (${pctEsatta(round2(ip.differenza / ip.prima * 100))})` : ''}</td><td class="num">${eur(ip.differenza)}</td></tr>
    </tbody></table>
    ${ip.variazioneSuContrattoPct != null && pub ? `<p class="${ip.oltreQuinto ? 'warn' : 'note'}">Variazione sul contratto originario: <b>${pctEsatta(ip.variazioneSuContrattoPct)}</b>.${ip.oltreQuinto
      ? ` Oltre il quinto d'obbligo: l'esecutore non è tenuto a eseguirla agli stessi patti e prezzi, e occorre un <b>${escHtml(FORMA_LABEL[forma].toLowerCase())}</b> (art. 120 c. 9).`
      : " Entro il quinto d'obbligo: l'esecutore è tenuto a eseguire le modifiche agli stessi patti e prezzi (art. 5 c. 6 All. II.14)."}</p>` : ''}
    ${quadri.perizia ? '' : `<h2 class="sec-h">Importo dei lavori: contratto e perizia</h2>
    <table class="dtable">
      <thead><tr><th>Voce</th><th class="num">Contratto vigente</th><th class="num">Perizia</th><th class="num">Differenza</th></tr></thead>
      <tbody>${righeQE}</tbody>
    </table>`}
    ${np.length ? `
    <h2 class="sec-h">Nuovi prezzi introdotti</h2>
    <table class="dtable">
      <thead><tr><th>Codice</th><th>Designazione</th><th class="num">U.M.</th><th class="num">Prezzo</th></tr></thead>
      <tbody>${np.map((p) => `<tr><td class="code">${escHtml(p.codice)}</td><td>${escHtml(p.descrizione)}</td><td class="num">${escHtml(p.um || '')}</td><td class="num">${eur(p.prezzoUnitario || 0)}</td></tr>`).join('')}</tbody>
    </table>
    <p class="note">I nuovi prezzi si concordano con l'esecutore prima di contabilizzarli: il verbale di concordamento è atto a sé.</p>` : ''}
    <h2 class="sec-h">Elaborati della perizia</h2>
    <ul class="prose">
      <li>Quadro comparativo delle lavorazioni (contratto / perizia / differenza)</li>
      ${np.length ? '<li>Elenco dei nuovi prezzi, con la derivazione di ciascuno</li>' : ''}
      ${pub ? `<li>${escHtml(FORMA_LABEL[forma])}, da sottoscrivere con l'esecutore</li>` : "<li>Accettazione della variante da parte del committente e dell'impresa</li>"}
    </ul>
    ${firmeHTML([{ ruolo: ilDirettore(appalto), nome: appalto.direttoreLavori }, firmaCommittente(appalto)])}`
  return renderDocPage({
    tool: 'contabilita', brand: 'none', enteHeader: enteDi(appalto),
    kicker: kickerDi(appalto, `Perizia di variante n. ${pz.numero}`),
    title: `Perizia di Variante n. ${pz.numero}`,
    sub: appalto.importiAMano ? pz.data || undefined : `in vigore dallo stato di avanzamento n. ${pz.dalSal}${pz.data ? ` · ${pz.data}` : ''}`,
    headMeta: headMetaDi(appalto),
    bodyHTML: body,
    footer: { fields: footerFieldsDi(appalto), disc: discDi(appalto, 'Art. 120 D.Lgs. 36/2023 e art. 5 Allegato II.14. Importi al netto di IVA salvo dove indicato.'), page: `Perizia n. ${pz.numero}` },
    docTitle: `Perizia di variante n. ${pz.numero}`,
  })
}
