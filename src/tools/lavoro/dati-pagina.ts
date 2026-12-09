/**
 * I DATI DEL LAVORO A TUTTA PAGINA — oggetto, luogo, CUP e CIG, committente,
 * tecnici, impresa, prezzario di riferimento: quello che va nelle testate di
 * tutte le stampe. Era una finestra con «Salva»; ora è una pagina come
 * «Contratto, tempi e pagamenti», e ogni campo si salva da solo uscendone.
 *
 * Modulo PURO: riceve il lavoro e restituisce HTML; `lvDato` lo espone main.ts.
 */
import { testataHtml } from '../../shared/griglia'
import { CAMPI_DATI_GENERALI, normalizzaDatiGenerali } from '../../shared/dati-generali'
import { datiContabilita, type Lavoro } from '../../shared/lavoro'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

/** I campi larghi prendono la riga intera; gli altri si affiancano. */
const LARGHI = new Set(['oggetto', 'committente', 'indirizzoCommittente', 'prezzario'])
const STRETTI: Record<string, string> = { provincia: '80px', cup: '200px', cig: '160px', data: '130px' }

/** Nel lavoro privato non ci sono CUP, CIG né responsabile del procedimento. */
const SOLO_PUBBLICO = new Set(['cup', 'cig', 'rup'])

const NOTA_GRUPPO: Record<string, string> = {
  Opera: 'In testa a ogni stampa: computo, elenco prezzi, atti della contabilità.',
  Committente: 'La stazione appaltante e il responsabile del procedimento.',
  Tecnici: 'I nomi che firmano gli elaborati e gli atti.',
  Impresa: 'L\'esecutore: compare nei SAL, nei certificati e nei verbali.',
  Elaborati: 'Il prezzario dichiarato nelle stampe e la data degli elaborati (vuota = data di stampa).',
}

export function paginaDati(l: Lavoro): string {
  const dg = normalizzaDatiGenerali(l.dati)
  const dc = datiContabilita(l)
  const pub = !dc.privato
  const gruppi = [...new Set(CAMPI_DATI_GENERALI.map((c) => c.gruppo))]
  // i dati delle parti che servono agli atti (verbali, perizie, CRE): stanno qui, con l'anagrafica, scritti una volta
  const ct = (chiave: keyof typeof dc, etichetta: string, segnaposto = '', largo = false): string =>
    `<label class="lv-f"${largo ? ' style="flex:1 1 100%"' : ''}><span>${esc(etichetta)}</span><input name="${String(chiave)}" value="${esc(String(dc[chiave] ?? ''))}" placeholder="${esc(segnaposto)}" onchange="lvCt('${String(chiave)}',this.value)"></label>`
  const extra: Record<string, string> = {
    Committente: pub ? `${ct('ufficioRup', 'Ufficio del RUP (facoltativo)', 'Responsabile del Servizio Tecnico')}
      ${ct('approvazioneProgetto', 'Progetto approvato con (facoltativo)', 'delibera n. … del …')}
      ${ct('aggiudicazione', 'Aggiudicazione (facoltativo)', 'determinazione n. … del …')}` : '',
    Impresa: `${ct('impresaSede', 'Sede (facoltativo)', 'via, CAP, comune')}
      ${ct('impresaCF', 'C.F. / P. IVA (facoltativo)')}
      ${ct('rappresentante', 'Rappresentante (facoltativo)', 'nome e cognome')}
      ${ct('rappresentanteQualita', 'In qualità di', 'legale rappresentante')}
      ${pub ? ct('rappresentanteNascita', 'Nato (facoltativo, per l\'atto di sottomissione)', 'a … il gg/mm/aaaa') : ''}`,
  }
  const riquadri = gruppi.map((g) => {
    const campi = CAMPI_DATI_GENERALI.filter((c) => c.gruppo === g && (pub || !SOLO_PUBBLICO.has(c.chiave))).map((c) => {
      const stile = LARGHI.has(c.chiave) ? ' style="flex:1 1 100%"' : STRETTI[c.chiave] ? ` style="flex:0 0 ${STRETTI[c.chiave]}"` : ''
      const etichetta = !pub && c.chiave === 'committente' ? 'Committente' : c.etichetta
      return `<label class="lv-f"${stile}><span>${esc(etichetta)}</span><input name="${c.chiave}" value="${esc(dg[c.chiave])}"${c.segnaposto ? ` placeholder="${esc(!pub && c.chiave === 'committente' ? 'nome e cognome, o ragione sociale' : c.segnaposto)}"` : ''} onchange="lvDato('${c.chiave}',this.value)"></label>`
    }).join('')
    const nota = !pub && g === 'Committente' ? 'Chi commissiona i lavori: firma con il direttore dei lavori gli atti che lo riguardano.' : NOTA_GRUPPO[g]
    return `<section class="lv-ct">
        <h2>${esc(g)}</h2>
        ${nota ? `<p class="lv-nota">${esc(nota)}</p>` : ''}
        <div class="lv-righe">${campi}${extra[g] || ''}</div>
      </section>`
  }).join('')
  const scelta = `<section class="lv-ct">
      <h2>Opera pubblica o privata</h2>
      <div class="lv-righe">
        <label class="lv-f lv-f--spunta"><input type="radio" name="lv-natura"${pub ? ' checked' : ''} onchange="lvCt('privato','')"><span><b>Opera pubblica</b>: si applica il Codice dei contratti (D.Lgs. 36/2023). Progetto su due livelli, PFTE ed esecutivo; RUP, contratto, SAL e certificati, perizie con atto di sottomissione, riserve, scadenze di legge, conto finale e CRE.</span></label>
        <label class="lv-f lv-f--spunta"><input type="radio" name="lv-natura"${pub ? '' : ' checked'} onchange="lvCt('privato','1')"><span><b>Opera privata</b>: il Codice non si applica. Il computo può avere anche la fase del progetto definitivo (per i titoli abilitativi). Solo gli atti che servono fra committente, impresa e direttore dei lavori: libretto, SAL e certificato, varianti, verbali di cantiere, conto finale. Niente RUP, CUP, CIG, riserve né scadenze di legge.</span></label>
      </div>
    </section>`
  return `<section class="lv-page lv-dati">
    ${testataHtml({ titolo: 'Dati del lavoro', sottotitolo: `${pub ? 'opera pubblica' : 'opera privata'} · vanno nelle testate di tutte le stampe · si salvano da soli`, pastiglie: [{ testo: 'dati', tono: 'fase' }] })}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo">${scelta}<div class="lv-colonne">${riquadri}</div></div>
  </section>`
}
