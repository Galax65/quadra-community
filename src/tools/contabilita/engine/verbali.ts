/**
 * Contabilità — VERBALI E COMUNICAZIONI del Direttore dei Lavori. Atti che vivono IN
 * PARALLELO alla contabilità e con cui il DL dialoga con l'esecutore, il RUP e la
 * stazione appaltante (D.Lgs. 36/2023 artt. 120-121 e All. II.14). Sono atti
 * pubblici datati: si collocano sulla cronologia di cantiere e sono allegati
 * obbligatori del conto finale.
 *
 * I verbali dei TEMPI (consegna, inizio, sospensione, ripresa, proroga,
 * ultimazione) si scrivono da soli, come li scrive il direttore dei lavori: le
 * premesse ripercorrono la cronologia fino al giorno dell'atto — consegna,
 * termine contrattuale, proroghe, sospensioni e riprese precedenti, ciascuna col
 * termine che ne risulta — e il dispositivo dice che cosa si ordina e fino a
 * quando. I termini si contano con lo stesso calcolo dei tempi del lavoro
 * (tempi.ts): nessuna data si riscrive a mano, e un atto non contraddice l'altro.
 *
 * Tutti gli atti sono HTML stampabili resi in MODALITÀ ISTITUZIONALE (testata
 * dell'ente, niente brand Quadra), come gli altri documenti di Contabilità.
 */
import { renderDocPage, escHtml } from '../../../shared/doc/doc'
import { eur } from '../../../shared/format'
import { giorniTraIt } from '../../../shared/date-it'
import type { Partita, Appalto, Verbale, VerbaleTipo } from './types'
import { enteDi, footerFieldsDi, headMetaDi, kickerDi, firmeHTML, orTodo, ilDirettore, discDi } from './doc-common'
import { tabellaNuoviPrezziHTML } from './elenco-np'
import { tempi } from './tempi'
import { datiContratto } from './dati-contratto'
import { round2 } from './contabilita'

/** Etichetta leggibile dell'atto (timeline, editor, storico). */
export const VERBALE_LABEL: Record<VerbaleTipo, string> = {
  consegna: 'Verbale di consegna dei lavori',
  inizio: 'Verbale di inizio dei lavori',
  ordine: 'Ordine di servizio',
  sospensione: 'Verbale di sospensione dei lavori',
  ripresa: 'Verbale di ripresa dei lavori',
  proroga: 'Concessione di proroga',
  nuoviprezzi: 'Verbale di concordamento nuovi prezzi',
  accertamento: 'Processo verbale di accertamento',
  ultimazione: 'Certificato di ultimazione dei lavori',
  relazioneRup: 'Relazione al RUP',
}

/** Riferimento normativo sintetico (badge della timeline). */
export const VERBALE_ART: Record<VerbaleTipo, string> = {
  consegna: 'All. II.14 art. 3',
  inizio: 'All. II.14 art. 3 c. 8',
  ordine: 'D.M. 49/2018',
  sospensione: 'art. 121 Codice; art. 8 All. II.14',
  proroga: 'D.Lgs. 36/2023 art. 121 c. 1',
  ripresa: 'art. 121 Codice; art. 8 c. 3 All. II.14',
  nuoviprezzi: 'art. 120 Codice',
  accertamento: 'D.M. 49/2018',
  ultimazione: 'All. II.14',
  relazioneRup: 'D.M. 49/2018',
}


/* ── Le date come si scrivono negli atti ─────────────────────────────── */

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']
const parti = (it?: string): [number, number, number] | null => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(it || '').trim())
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}
/** «17 novembre 2025» (o la data com'è, se non si legge). */
export function dataLunga(it?: string): string {
  const p = parti(it)
  return p ? `${p[0]} ${MESI[p[1] - 1]} ${p[2]}` : escHtml(it || '')
}
const dl = (it?: string): string => (it ? `<b>${dataLunga(it)}</b>` : orTodo(''))

/* ── Le firme ───────────────────────────────────────────────────────── */

/** Firme in calce, secondo l'atto (chi sottoscrive in contraddittorio). */
function firmeDi(tipo: VerbaleTipo, a: Appalto): string {
  const dlx = { ruolo: ilDirettore(a), nome: a.direttoreLavori }
  const esec = { ruolo: "L'esecutore", nome: a.impresa?.rappresentante || a.impresa?.denominazione }
  const esecPv = { ruolo: "L'esecutore (per presa visione)", nome: a.impresa?.rappresentante || a.impresa?.denominazione }
  // nel lavoro privato non c'è RUP: il committente firma la proroga, e i verbali non hanno visto
  const visto = a.privato ? '' : `<p class="prose" style="margin-top:6mm;text-align:center">Visto</p>${firmeHTML([{ ruolo: 'Il Responsabile unico del progetto', nome: a.rup }])}`
  const concedente = a.privato ? { ruolo: 'Il committente', nome: a.ente?.denominazione } : { ruolo: 'Il Responsabile unico del progetto', nome: a.rup }
  switch (tipo) {
    case 'consegna': case 'inizio': case 'sospensione': case 'ripresa': case 'ultimazione':
      return firmeHTML([dlx, esec]) + visto
    case 'proroga': return firmeHTML([concedente, dlx])
    case 'nuoviprezzi': return firmeHTML([dlx, esec]) + visto
    case 'ordine': return firmeHTML([dlx, esecPv])
    case 'accertamento': return firmeHTML([dlx])
    case 'relazioneRup': return firmeHTML([dlx])
  }
}

/* ── La cronologia fino al giorno dell'atto ──────────────────────────── */

/** a viene prima di b (o nello stesso giorno, se `ancheStesso`). Una data mancante sta in testa. */
const primaDi = (a: string | undefined, b: string | undefined, ancheStesso: boolean): boolean => {
  if (!a) return true
  if (!b) return true
  const g = giorniTraIt(a, b)
  return g == null ? true : ancheStesso ? g >= 0 : g > 0
}

/** I tempi come stavano a una data: solo gli atti fino a quel giorno. */
function tempiAl(appalto: Appalto, verbali: Verbale[], data: string | undefined, ancheStesso: boolean, escludi?: string) {
  const sub = verbali.filter((v) => v.id !== escludi && v.tipo !== 'ultimazione' && primaDi(v.data, data, ancheStesso))
  const { nuovaDataUltimazione: _n, ...senzaForzatura } = appalto as Appalto & { nuovaDataUltimazione?: string }
  // il maggior tempo di una perizia vale da quando è approvata
  const perizie = (senzaForzatura as Appalto).perizie?.filter((p) => primaDi(p.dataApprovazione || p.data, data, ancheStesso))
  return tempi({ ...(senzaForzatura as Appalto), ...(perizie ? { perizie } : {}) }, sub)
}

/** Le premesse: consegna, tempo utile, e ogni proroga, sospensione e ripresa prima dell'atto. */
function premesseTempi(appalto: Appalto, verbali: Verbale[], v: Verbale): string {
  const consegna = verbali.find((x) => x.tipo === 'consegna')?.data || appalto.dataConsegna
  const inizio = verbali.find((x) => x.tipo === 'inizio')?.data || appalto.dataInizio
  const t0 = tempiAl(appalto, [], undefined, true)
  const voci: string[] = []
  voci.push(`che con verbale in data ${dl(consegna)} sono stati consegnati i lavori in oggetto, che hanno avuto inizio ${inizio && inizio !== consegna ? `il ${dl(inizio)}` : 'il giorno medesimo'};`)
  if (appalto.consegnaParziale) voci.push(`che la consegna è stata parziale${appalto.consegnaParziale.ultima ? `, e si è completata con il verbale in data ${dl(appalto.consegnaParziale.ultima)}, da cui decorrono i termini` : ''};`)
  voci.push(`che i lavori dovevano essere ultimati entro ${t0.giorniUtili != null ? `<b>${escHtml(String(t0.giorniUtili))}</b>` : orTodo('')} giorni naturali e consecutivi, e cioè non oltre il ${dl(t0.termineContrattuale)};`)
  const precedenti = verbali
    .filter((x) => x.id !== v.id && (x.tipo === 'proroga' || x.tipo === 'sospensione' || x.tipo === 'ripresa') && primaDi(x.data, v.data, false))
    // la ripresa dello stesso numero dell'atto (ripresa n. k) non è un precedente della ripresa n. k
    .filter((x) => !(v.tipo === 'ripresa' && x.tipo === 'sospensione' && x.numero === v.numero))
    .sort((a, b) => (giorniTraIt(b.data, a.data) ?? 0))
  const perizie = tempiAl(appalto, [], v.data, false).perizie
  const diPerizia = (p: (typeof perizie)[number]): string => `che con l'approvazione della perizia di variante n. ${p.numero}${p.data ? ` in data ${dl(p.data)}` : ''} il tempo utile è stato aumentato di <b>${p.giorni}</b> giorni, portando il termine per l'ultimazione dei lavori al ${dl(tempiAl(appalto, verbali, p.data, true).termineVigente)};`
  for (const x of precedenti) {
    while (perizie.length && primaDi(perizie[0]!.data, x.data, false)) voci.push(diPerizia(perizie.shift()!))
    const t = tempiAl(appalto, verbali, x.data, true)
    if (x.tipo === 'proroga') {
      voci.push(`che ${x.atto ? `con ${escHtml(x.atto)}` : 'con atto del Responsabile unico del progetto'}${x.data ? ` in data ${dl(x.data)}` : ''} è stata concessa una proroga di <b>${escHtml(String(x.giorniProroga ?? 0))}</b> giorni${x.oggetto ? ` (${escHtml(x.oggetto)})` : ''}, portando così il termine per l'ultimazione dei lavori al ${dl(t.termineVigente)};`)
    } else if (x.tipo === 'sospensione') {
      voci.push(`che con verbale di sospensione${x.parziale ? ' parziale' : ''} dei lavori n. ${escHtml(String(x.numero ?? ''))} del ${dl(x.data)} i lavori ${x.parziale ? 'indicati' : ''} sono stati sospesi${x.motivo ? ` ${escHtml(x.motivo)}` : ''};`.replace(' i lavori  sono', ' i lavori sono'))
    } else {
      voci.push(`che con verbale di ripresa dei lavori n. ${escHtml(String(x.numero ?? ''))} del ${dl(x.data)} i lavori sono stati ripresi, con termine per l'ultimazione fissato al ${dl(t.termineVigente)};`)
    }
  }
  voci.push(...perizie.map(diPerizia))
  return `<p class="prose"><b>Premesso:</b></p><ul class="excl">${voci.map((x) => `<li>${x}</li>`).join('')}</ul>`
}

/** Testata dell'atto: lavori, impresa, affidamento (come in ogni verbale di cantiere). */
function testataAtto(appalto: Appalto): string {
  const imp = appalto.impresa
  const contratto = [appalto.dataStipula ? `Contratto in data ${dataLunga(appalto.dataStipula)}` : '', appalto.numeroContratto ? escHtml(appalto.numeroContratto) : ''].filter(Boolean).join(', ')
  return `<table class="dtable"><tbody>
      <tr><td>Lavori</td><td><b>${orTodo(appalto.oggetto)}</b></td></tr>
      <tr><td>Impresa</td><td><b>${orTodo(imp?.denominazione)}</b>${imp?.indirizzo ? ` – ${escHtml(imp.indirizzo)}` : ''}</td></tr>
      <tr><td>Affidamento</td><td>${contratto || orTodo('')}</td></tr>
    </tbody></table>`
}

const nomeImpresa = (a: Appalto): string => `<b>${orTodo(a.impresa?.denominazione)}</b>${a.impresa?.indirizzo ? ` – ${escHtml(a.impresa.indirizzo)}` : ''}`

/** Importo contrattuale come lo citano gli atti: totale, lavori e sicurezza, ribasso. */
function importoContrattoTesto(appalto: Appalto, partite?: Partita[]): string {
  if (!partite || !partite.length) return ''
  const d = datiContratto(appalto, partite)
  const rib = d.ribassoPct != null ? `, al netto del ribasso del ${escHtml(String(Math.round(d.ribassoPct * 1e6) / 1e6).replace('.', ','))}%` : ''
  return `per l'importo contrattuale di <b>${eur(d.importoContratto)}</b> (${eur(round2(d.importoContratto - d.sicurezza))} per lavori oltre a ${eur(d.sicurezza)} per oneri della sicurezza), escluso IVA${rib}`
}

/* ── Il corpo di ciascun atto ──────────────────────────────────────── */

/** Riga (etichetta/valore) della tabella di testa dell'atto. */
const metaRow = (k: string, v: string): string => `<tr><td>${escHtml(k)}</td><td>${v}</td></tr>`

function corpoDi(appalto: Appalto, v: Verbale, verbali: Verbale[], partite?: Partita[]): string {
  const impresa = nomeImpresa(appalto)
  const rapp = appalto.impresa?.rappresentante
  const pub = !appalto.privato
  const riserve = !pub ? '' : `<p class="prose">L'esecutore, se non concorda, può iscrivere le proprie riserve sul presente verbale e confermarle nel registro di contabilità, a pena di decadenza.</p>`
  switch (v.tipo) {
    case 'consegna': {
      const p = parti(v.data)
      const inizioDiverso = verbali.some((x) => x.tipo === 'inizio' && x.data && x.data !== v.data) || (appalto.dataInizio && appalto.dataInizio !== v.data)
      const t = tempiAl(appalto, [], undefined, true)
      const urgenza = v.consegnaMod === 'urgenza', parziale = v.consegnaMod === 'parziale', aperta = parziale && !v.ultimaConsegna
      const mod = v.consegnaMod === 'parziale' ? ' in via parziale' : urgenza ? " in via d'urgenza" : ''
      return `
        <p class="prose">L'anno <b>${p ? p[2] : '____'}</b>, il giorno <b>${p ? p[0] : '___'}</b> del mese di <b>${p ? MESI[p[1] - 1] : '__________'}</b>, in ${orTodo(appalto.comune)}, si sono trovati sul posto:</p>
        <ol class="prose">
          <li>${orTodo(appalto.direttoreLavori)}, ${ilDirettore(appalto).replace(/^Il /, 'quale ').toLowerCase()};</li>
          <li>${orTodo(rapp)}, quale ${escHtml(appalto.impresa?.qualitaRappresentante || 'legale rappresentante')} dell'impresa esecutrice ${impresa};</li>
          ${pub ? `<li>${orTodo(appalto.rup)}, quale Responsabile unico del progetto${appalto.ufficioRup ? ` (${escHtml(appalto.ufficioRup)})` : ''};</li>` : appalto.ente?.denominazione ? `<li>${escHtml(appalto.ente.denominazione)}, committente;</li>` : ''}
        </ol>
        <p class="prose">per procedere alle operazioni di consegna dei lavori medesimi.</p>
        <p class="prose">I suddetti:</p>
        <ul class="excl">
          ${appalto.approvazioneProgetto ? `<li>visto il progetto esecutivo, approvato con ${escHtml(appalto.approvazioneProgetto)}${appalto.progettista ? `, redatto da ${escHtml(appalto.progettista)}` : ''};</li>` : ''}
          ${!pub ? '' : `<li>vista l'aggiudicazione${appalto.aggiudicazione ? ` disposta con ${escHtml(appalto.aggiudicazione)}` : ''} all'impresa ${impresa}${partite?.length ? ` ${importoContrattoTesto(appalto, partite)}` : ''};</li>`}
          ${appalto.dataStipula ? `<li>visto il contratto stipulato in data ${dl(appalto.dataStipula)}${appalto.numeroContratto ? `, ${escHtml(appalto.numeroContratto)}` : ''};</li>` : ''}
          ${appalto.cse && !v.ultimaConsegna ? `<li>visto il piano operativo di sicurezza dell'impresa, verificato dal coordinatore per la sicurezza in fase di esecuzione, ${escHtml(appalto.cse)}, in data ${dl(v.posVerificatoIl)} (art. 92 c. 1 lett. b D.Lgs. 81/2008);</li>` : ''}
          ${urgenza ? (pub ? "<li>considerato che il Responsabile unico del progetto ha autorizzato l'esecuzione dei lavori in via d'urgenza prima della stipula del contratto, ricorrendone i presupposti (art. 17 c. 8 e 9 D.Lgs. 36/2023);</li>" : '<li>considerato che il committente ha chiesto di eseguire subito i lavori urgenti;</li>') : ''}
          ${aperta ? `<li>considerato che le aree e gli immobili non sono ancora tutti disponibili, e che si procede quindi alla consegna parziale${pub ? ' (art. 3 c. 9 All. II.14)' : ''};</li>` : ''}
          ${v.ultimaConsegna ? `<li>visto il precedente verbale di consegna parziale in data ${dl(verbali.find((x) => x.tipo === 'consegna' && !x.ultimaConsegna)?.data)}, e considerato che le aree allora non disponibili lo sono ora;</li>` : ''}
        </ul>
        <p class="prose">rilevato che le parti risultano presenti e che si può quindi procedere alla consegna,</p>
        <p class="prose" style="text-align:center"><b>IL DIRETTORE DEI LAVORI</b></p>
        <p class="prose">alla continua presenza delle parti, procede${mod} alla consegna dei lavori all'impresa affidataria, attenendosi alle prescrizioni ${pub ? "del capitolato speciale d'appalto e del D.Lgs. 36/2023" : 'del contratto'}. Riscontra le misure, i tracciamenti e le altre circostanze di fatto relative ai lavori, e fornisce le spiegazioni richieste e quelle ritenute opportune.</p>
        <p class="prose">Indica all'esecutore i capisaldi e i tracciamenti di riferimento, e le aree, i locali, le cave e le discariche a sua disposizione per l'esecuzione dei lavori: ${orTodo('')}.</p>
        ${urgenza ? `<p class="prose"><b>Consegna in via d'urgenza.</b> L'esecutore deve eseguire immediatamente le seguenti lavorazioni, comprese le opere provvisionali: ${orTodo(v.lavorazioniUrgenti)}.${pub ? " Se il contratto non viene stipulato, l'esecutore ha diritto al rimborso delle spese sostenute per i lavori ordinati dal direttore dei lavori: di quanto predisposto e somministrato si tiene conto a questo fine (art. 50 c. 6 D.Lgs. 36/2023)." : ''}</p>` : ''}
        ${aperta ? `<p class="prose"><b>Consegna parziale.</b> Si consegnano le seguenti aree o parti: ${orTodo(v.areeConsegnate)}. Non sono ancora disponibili: ${orTodo(v.areeNonDisponibili)}.</p>
        ${pub ? '<p class="prose">L\'esecutore presenta un programma di esecuzione che realizza per prime le lavorazioni sulle aree disponibili, a pena di decadenza dalla possibilità di iscrivere riserve per ritardi. Se, eseguiti quei lavori, le aree non sono ancora disponibili, si applica la disciplina della sospensione.</p>' : ''}` : ''}
        ${v.ultimaConsegna ? `<p class="prose"><b>Completamento della consegna.</b> Si consegnano le aree o parti rimaste: ${orTodo(v.areeConsegnate)}. Con il presente verbale la consegna dei lavori è completa.</p>` : ''}
        <p class="prose">Con la sottoscrizione del presente verbale le parti dichiarano che l'area ${aperta ? 'consegnata' : 'su cui devono eseguirsi i lavori'} è libera da persone e cose e che lo stato dei luoghi è tale da non impedire l'avvio e la prosecuzione dei lavori.</p>
        <p class="prose">L'esecutore dichiara di essere pienamente edotto delle circostanze di fatto e di luogo che possono influire sull'esecuzione dei lavori e degli obblighi assunti ${pub ? 'con la partecipazione alla gara' : 'con il contratto'}, e accetta la consegna come sopra effettuata${urgenza || parziale ? '' : ', senza avanzare riserve o eccezioni'}.</p>
        ${inizioDiverso || v.ultimaConsegna ? '' : "<p class=\"prose\">L'esecutore dà inizio ai lavori in data odierna.</p>"}
        ${aperta ? `<p class="prose">Il tempo utile per dare compiuti i lavori è di ${appalto.giorniUtili ? `<b>${escHtml(String(appalto.giorniUtili))}</b>` : orTodo('')} giorni naturali e consecutivi. La data di consegna, a tutti gli effetti di legge, è quella dell'ultimo verbale di consegna parziale: da quella data decorre il termine.</p>` : `<p class="prose">Dalla data del presente verbale decorre il tempo utile per dare compiuti i lavori, stabilito in ${t.giorniUtili != null ? `<b>${escHtml(String(t.giorniUtili))}</b>` : orTodo('')} giorni naturali e consecutivi, cosicché l'ultimazione dovrà avvenire entro il ${dl(t.termineContrattuale)}.</p>`}
        <p class="prose">Letto, approvato e sottoscritto.</p>`
    }
    case 'inizio': {
      const consegna = verbali.find((x) => x.tipo === 'consegna')?.data || appalto.dataConsegna
      return `
        <p class="prose">Il giorno ${dl(v.data)}, il sottoscritto direttore dei lavori, premesso che con verbale in data ${dl(consegna)} i lavori in oggetto sono stati consegnati all'impresa ${impresa},</p>
        <p class="prose" style="text-align:center"><b>DÀ ATTO</b></p>
        <p class="prose">che in data odierna l'impresa ha dato effettivo inizio ai lavori, alla presenza di ${orTodo(rapp)}, ${escHtml(appalto.impresa?.qualitaRappresentante || 'legale rappresentante')} dell'impresa.</p>
        <p class="prose">Il tempo utile per l'ultimazione continua a decorrere dalla data della consegna.</p>`
    }
    case 'sospensione': {
      const t = tempiAl(appalto, verbali, v.data, false, v.id)
      return `
        ${premesseTempi(appalto, verbali, v)}
        <p class="prose">Oggi ${dl(v.data)} il sottoscritto direttore dei lavori,</p>
        <ul class="excl"><li>considerato che i lavori non possono proseguire a regola d'arte ${v.motivo ? escHtml(v.motivo.replace(/[;.]\s*$/, '')) : orTodo('')};</li></ul>
        <p class="prose">in accordo con ${pub ? 'il Responsabile unico del progetto' : 'il committente'},</p>
        <p class="prose" style="text-align:center"><b>ORDINA</b></p>
        <p class="prose">all'impresa ${impresa} la <b>sospensione${v.parziale ? ' parziale' : ''} dei lavori</b>${v.parziale ? `, limitatamente alle seguenti lavorazioni: ${orTodo(v.lavorazioniSospese)},` : ' in oggetto'} <b>dal giorno ${dataLunga(v.data)}</b>.</p>
        ${v.parziale ? `<p class="prose">Le altre lavorazioni proseguono: il termine per l'ultimazione si differisce in proporzione all'importo dei lavori non eseguiti per effetto della sospensione parziale${pub ? ' (art. 121 c. 7 D.Lgs. 36/2023)' : ''}.</p>` : ''}
        <table class="dtable"><tbody>
          ${metaRow('Termine per l\'ultimazione alla data della sospensione', dl(t.termineVigente))}
          ${t.termineVigente && v.data ? metaRow('Giorni residui al termine', `${escHtml(String((giorniTraIt(v.data, t.termineVigente) ?? 0) + 1))} giorni`) : ''}
          ${v.statoLavori ? metaRow('Stato di avanzamento dei lavori', escHtml(v.statoLavori)) : ''}
          ${v.cautele ? metaRow('Cautele adottate per la ripresa senza oneri', escHtml(v.cautele)) : ''}
          ${metaRow('Personale e mezzi d\'opera presenti in cantiere', orTodo(''))}
        </tbody></table>
        <p class="prose">Con successivo verbale il direttore dei lavori comunicherà all'impresa il giorno della ripresa dei lavori, non appena cessate le cause della sospensione.</p>
        ${pub ? '<p class="prose">Il presente verbale è trasmesso al Responsabile unico del progetto entro cinque giorni dalla sua redazione (art. 121 D.Lgs. 36/2023).</p>' : ''}
        ${riserve}
        <p class="prose">Fatto in duplice esemplare, letto, approvato e sottoscritto dalle parti.</p>`
    }
    case 'ripresa': {
      const sosp = verbali.find((x) => x.tipo === 'sospensione' && x.numero === v.numero)
      const prima = tempiAl(appalto, verbali, sosp?.data, false, sosp?.id)
      const dopo = tempiAl(appalto, verbali, v.data, true)
      const residui = prima.termineVigente && sosp?.data ? (giorniTraIt(sosp.data, prima.termineVigente) ?? 0) + 1 : null
      const durata = sosp?.data && v.data ? giorniTraIt(sosp.data, v.data) : null
      return `
        ${premesseTempi(appalto, verbali, v)}
        <ul class="excl">
          <li>che con verbale di sospensione${sosp?.parziale ? ' parziale' : ''} dei lavori n. ${escHtml(String(v.numero ?? ''))} del ${dl(sosp?.data)} i lavori sono stati sospesi${sosp?.motivo ? ` ${escHtml(sosp.motivo)}` : ''};</li>
          ${residui != null ? `<li>che alla data della sospensione residuavano <b>${escHtml(String(residui))}</b> giorni al termine utile per l'ultimazione dei lavori;</li>` : ''}
        </ul>
        <p class="prose">Oggi ${dl(v.data)} il sottoscritto direttore dei lavori, considerato che sono cessate le cause che hanno determinato la sospensione dei lavori,</p>
        <p class="prose" style="text-align:center"><b>ORDINA</b></p>
        <p class="prose">all'impresa ${impresa} che i lavori sopra specificati siano <b>ripresi dal giorno ${dataLunga(v.data)}</b> e <b>ultimati entro il giorno ${dopo.termineVigente ? dataLunga(dopo.termineVigente) : orTodo('')}</b>${durata != null ? `, termine differito di ${escHtml(String(durata))} giorni quanti è durata la sospensione` : ''}.</p>
        ${riserve}
        <p class="prose">Fatto in duplice esemplare, letto, approvato e sottoscritto dalle parti.</p>`
    }
    case 'proroga': {
      const prima = tempiAl(appalto, verbali, v.data, false, v.id)
      const dopo = tempiAl(appalto, verbali, v.data, true)
      return `
        ${premesseTempi(appalto, verbali, v)}
        <p class="prose">${pub ? `Il Responsabile unico del progetto${appalto.ufficioRup ? `, ${escHtml(appalto.ufficioRup)}` : ''}` : `Il committente${appalto.ente?.denominazione ? `, ${escHtml(appalto.ente.denominazione)}` : ''}`}, vista l'istanza motivata dell'esecutore${v.dataIstanza ? ` in data ${dl(v.dataIstanza)}` : ''}${v.giorniRichiesti ? `, con la quale è stata chiesta una proroga di <b>${v.giorniRichiesti}</b> giorni` : ''}${v.oggetto ? ` (${escHtml(v.oggetto)})` : ''}, sentito il direttore dei lavori e ritenuto che il ritardo non sia imputabile all'esecutore,</p>
        <p class="prose" style="text-align:center"><b>CONCEDE</b></p>
        <p class="prose">all'impresa ${impresa} una proroga di <b>${escHtml(String(v.giorniProroga ?? 0))} giorni</b> sul termine per l'ultimazione dei lavori, che passa dal ${dl(prima.termineVigente)} al <b>${dopo.termineVigente ? dataLunga(dopo.termineVigente) : orTodo('')}</b>${pub ? ' (art. 121 c. 8 D.Lgs. 36/2023)' : ''}.${v.giorniRichiesti && v.giorniProroga && v.giorniProroga < v.giorniRichiesti ? ` L'istanza è accolta per ${v.giorniProroga} dei ${v.giorniRichiesti} giorni richiesti.` : ''}</p>
        <p class="prose">La proroga non comporta oneri a carico ${pub ? 'della stazione appaltante' : 'del committente'} e lascia impregiudicata ogni valutazione sulle penali per l'eventuale ritardo oltre il nuovo termine.</p>`
    }
    case 'ultimazione': {
      const t = tempiAl(appalto, verbali, v.data, true)
      const ritardo = t.termineVigente && v.data ? Math.max(0, giorniTraIt(t.termineVigente, v.data) ?? 0) : 0
      const g = appalto.giorniCompletamento
      return `
        <p class="prose">Il giorno ${dl(v.data)}${appalto.comune ? ` in ${escHtml(appalto.comune)}` : ''}, il sottoscritto ${orTodo(appalto.direttoreLavori)}, direttore dei lavori in oggetto,</p>
        ${premesseTempi(appalto, verbali, v)}
        <ul class="excl"><li>visti gli atti della contabilità dei lavori;</li></ul>
        <p class="prose">ha proceduto, nel giorno suindicato, in contraddittorio con l'impresa, alla verifica dei lavori eseguiti. In seguito ai riscontri eseguiti</p>
        <p class="prose" style="text-align:center"><b>CERTIFICA</b></p>
        <p class="prose">che i lavori di <b>${orTodo(appalto.oggetto)}</b>${appalto.comune ? ` in ${escHtml(appalto.comune)}` : ''} sono stati <b>ultimati il giorno ${dataLunga(v.data)}</b> e quindi ${t.termineVigente ? (ritardo > 0 ? `<b>con ${escHtml(String(ritardo))} giorni di ritardo</b> sul termine utile del ${dataLunga(t.termineVigente)}` : 'in tempo utile') : orTodo('')}.</p>
        ${g ? `<p class="prose"><i>Vengono assegnati ulteriori <b>${escHtml(String(g))}</b> giorni per il completamento di lavorazioni di piccola entità, del tutto marginali e non incidenti sull'uso e sulla funzionalità dei lavori: il mancato completamento nel termine rende inefficace il presente certificato e richiede un nuovo accertamento.</i></p>${g > 60 ? '<p class="warn">Il termine per le lavorazioni di piccola entità non può superare sessanta giorni.</p>' : ''}` : ''}
        <p class="prose">Dalla data del presente certificato decorrono i termini per la redazione del conto finale${pub ? ' e per il certificato di regolare esecuzione o il collaudo' : ''}.</p>`
    }
    case 'nuoviprezzi':
      return `
        <p class="prose">Il sottoscritto direttore dei lavori:</p>
        <ul class="excl">
          <li>visti il contratto e il capitolato speciale d'appalto;</li>
          <li>considerato che si è resa necessaria l'esecuzione di lavorazioni non previste nel progetto principale e non comprese nell'elenco dei prezzi contrattuali;</li>
          <li>ritenuto pertanto necessario determinare i nuovi prezzi, in contraddittorio con l'esecutore, ricavandoli per assimilazione dai prezzi contrattuali o, in mancanza, da nuove analisi${pub ? ' (art. 120 D.Lgs. 36/2023 e art. 5 c. 7 All. II.14)' : ''};</li>
        </ul>
        <p class="prose" style="text-align:center"><b>HA CONCORDATO</b></p>
        <p class="prose">con l'impresa ${impresa}, esecutrice dei lavori, i seguenti nuovi prezzi, assoggettati al medesimo ribasso contrattuale e soggetti all'approvazione ${pub ? 'della stazione appaltante' : 'del committente'}:</p>
        ${partite ? tabellaNuoviPrezziHTML(partite) : ''}`
    case 'accertamento':
      return `<p class="prose">Il Direttore dei Lavori dà atto dei fatti, delle prove e delle verifiche di seguito descritte, redigendone processo verbale ai fini della documentazione dell'andamento dei lavori.</p>`
    case 'relazioneRup':
      return `<p class="prose">Il Direttore dei Lavori riferisce al Responsabile Unico del Progetto in ordine all'andamento dei lavori e alle circostanze rilevanti ai fini dell'esecuzione dell'appalto.</p>`
    default:
      return ''
  }
}

/** Titolo dell'atto come lo scrive il DL («Verbale di consegna ed inizio dei lavori»). */
export function titoloVerbale(appalto: Appalto, v: Verbale, verbali: Verbale[] = []): string {
  if (v.tipo === 'consegna') {
    const inizioDiverso = verbali.some((x) => x.tipo === 'inizio' && x.data && x.data !== v.data) || (appalto.dataInizio && appalto.dataInizio !== v.data)
    if (v.ultimaConsegna) return 'Ultimo verbale di consegna parziale dei lavori'
    if (v.consegnaMod) return `Verbale di consegna ${v.consegnaMod === 'parziale' ? 'parziale dei lavori' : "dei lavori in via d'urgenza"}`
    return inizioDiverso ? VERBALE_LABEL.consegna : "Verbale di consegna ed inizio dei lavori"
  }
  if (v.tipo === 'sospensione' && v.parziale) return `Verbale di sospensione parziale dei lavori${v.numero != null ? ` n. ${v.numero}` : ''}`
  const label = VERBALE_LABEL[v.tipo]
  return v.numero != null && v.tipo !== 'ultimazione' && v.tipo !== 'inizio' ? `${label} n. ${v.numero}` : label
}

/**
 * Rende un verbale/comunicazione come atto istituzionale stampabile. Con
 * `verbali` (tutti gli atti del lavoro) le premesse ripercorrono la cronologia
 * fino al giorno dell'atto e i termini si calcolano a quella data.
 */
export function verbaleHTML(appalto: Appalto, v: Verbale, partite?: Partita[], verbali: Verbale[] = [v]): string {
  const label = VERBALE_LABEL[v.tipo]
  const tutti = verbali.some((x) => x.id === v.id) ? verbali : [...verbali, v]
  const titolo = titoloVerbale(appalto, v, tutti)
  const testo = (v.testo && v.testo.trim())
    ? v.testo.trim().split(/\n{2,}|\n/).filter(Boolean).map((p) => `<p class="prose">${escHtml(p)}</p>`).join('')
    : ''
  const libero = v.tipo === 'ordine' || v.tipo === 'accertamento' || v.tipo === 'relazioneRup'
  const body = `
    ${testataAtto(appalto)}
    ${libero ? `<table class="dtable"><tbody>${metaRow('Data', orTodo(v.data))}${v.oggetto ? metaRow('Oggetto', escHtml(v.oggetto)) : ''}</tbody></table>` : ''}
    ${libero && (v.oggetto || testo) ? `<h2 class="sec-h">Oggetto e contenuto</h2>` : ''}
    ${libero && v.oggetto ? `<p class="prose"><b>${escHtml(v.oggetto)}</b></p>` : ''}
    ${libero ? testo : ''}
    ${!libero && v.oggetto && v.tipo !== 'proroga' ? `<p class="prose"><b>Oggetto:</b> ${escHtml(v.oggetto)}</p>` : ''}
    ${corpoDi(appalto, v, tutti, partite)}
    ${!libero ? testo : ''}
    <p class="prose" style="margin-top:6mm">${escHtml(appalto.comune || 'Lì')}, ${v.data ? dataLunga(v.data) : '______________'}</p>
    ${firmeDi(v.tipo, appalto)}
  `
  return renderDocPage({
    tool: 'contabilita', brand: 'none', enteHeader: enteDi(appalto),
    kicker: kickerDi(appalto, label),
    title: titolo,
    sub: appalto.privato ? undefined : VERBALE_ART[v.tipo],
    headMeta: headMetaDi(appalto),
    bodyHTML: body,
    footer: { fields: footerFieldsDi(appalto), disc: discDi(appalto, `${VERBALE_ART[v.tipo]} — atto della direzione dei lavori, allegato al conto finale.`), page: label },
    docTitle: `${titolo} — ${appalto.oggetto || 'Lavori'}`,
  })
}
