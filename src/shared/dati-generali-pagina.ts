/**
 * I DATI DEL LAVORO — la configurazione generale, una schermata sola.
 *
 * Erano pagine sparse in due strumenti: «Dati del lavoro» e «Contratto, tempi e
 * pagamenti» in Lavoro, «Dati generali», «Parti e atti a monte» e «Profilo del
 * tecnico» in Documenti. Ora è una pagina sola, in Lavoro (che tiene i dati e
 * salva direttamente), a tre schede — dati generali, tecnico, contratto tempi e
 * pagamenti — e si apre dalla voce fissa in cima alla sidebar, da qualunque
 * strumento. Questo modulo fa le prime due schede; la terza è
 * src/tools/lavoro/contabilita.ts. I dati restano dove stavano: `l.dati`, i
 * campi delle parti in `datiContabilita`, il profilo su questo dispositivo.
 *
 * PURO: riceve il lavoro (o il profilo) e i comandi, restituisce HTML. Lo stile
 * è in src/shared/ui/components.css (`.dg-*`).
 */
import { CAMPI_DATI_GENERALI, normalizzaDatiGenerali, type CampoDatiGenerali } from './dati-generali'
import { type Lavoro, type Ruolo, DESTINAZIONI, DESTINAZIONI_EDIFICI, PROFILI, RUOLI, TIPI_INTERVENTO, TITOLI_ABILITATIVI, datiContabilita, descriviIncarico, incaricoDi, interventoDi, profiloDi, titoloAbilitativoDi } from './lavoro'
import type { CampoContabilitaDocumenti } from './lavoro/richieste'
import { CAMPI_PROFILO, type CampoProfilo, type ProfiloTecnico } from './studio/profilo'

/** Come salva la pagina: le espressioni da mettere negli onchange. */
export interface ComandiDatiGenerali {
  /** Un dato generale: `lvDato('oggetto',this.value)` / `dcDato(…)`. */
  dato: (chiave: CampoDatiGenerali) => string
  /** Un dato delle parti e degli atti a monte. */
  parte: (chiave: CampoContabilitaDocumenti) => string
  /** Opera pubblica (false) o privata (true). */
  natura: (privato: boolean) => string
  /** Lavoro privato: il titolo abilitativo (`this.value`). Assente: la scelta non c'è. */
  titolo?: string
  /** Opera pubblica: PFTE ed esecutivo in fase unica (`this.checked`). Assente: la scelta non c'è. */
  faseUnica?: string
  /** L'incarico: un ruolo acceso o spento, un profilo, tutte le fasi (assente: la sezione non c'è). */
  incarico?: { ruolo: (r: Ruolo) => string; profilo: string; tutte: string }
  /** L'intervento: un tipo o una destinazione accesi o spenti (`this.checked`), vincolato, in uso (assente: la sezione non c'è). */
  intervento?: { voce: (campo: 'interventi' | 'destinazioni', id: string) => string; spunta: (campo: 'vincolato' | 'inUso') => string }
}

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

/** Nel lavoro privato non ci sono CUP, CIG né responsabile del procedimento. */
const SOLO_PUBBLICO = new Set<string>(['cup', 'cig', 'rup'])
const LARGHI = new Set<string>(['oggetto', 'committente', 'indirizzoCommittente', 'prezzario'])
const STRETTI: Record<string, string> = { codice: '140px', provincia: '80px', cup: '200px', cig: '160px', data: '130px' }

const NOTA_GRUPPO: Record<string, string> = {
  Opera: 'In testa a ogni stampa e a ogni documento: computo, elenco prezzi, atti, elaborati.',
  Committente: 'La stazione appaltante, il responsabile del procedimento e gli atti con cui il progetto è arrivato al contratto: li citano i verbali, le perizie, il CRE.',
  Tecnici: 'I nomi che firmano gli elaborati e gli atti.',
  Impresa: 'L\'esecutore: compare nei SAL, nei certificati e nei verbali; sede e rappresentante servono agli atti che firma.',
  Elaborati: 'Il prezzario dichiarato nelle stampe e la data degli elaborati (vuota = data di stampa).',
}

/** Le parti e gli atti a monte, nel gruppo a cui appartengono. */
const PARTI: Record<string, { chiave: CampoContabilitaDocumenti; etichetta: string; segnaposto: string; largo?: boolean; soloPubblico?: boolean }[]> = {
  Committente: [
    { chiave: 'ufficioRup', etichetta: 'Ufficio del RUP', segnaposto: 'Responsabile del Servizio Tecnico', largo: true, soloPubblico: true },
    { chiave: 'pecCommittente', etichetta: 'PEC', segnaposto: 'protocollo@pec…' },
    { chiave: 'comuniAvviso', etichetta: 'Comuni per l\'avviso ai creditori', segnaposto: 'vuoto = il comune dei lavori', largo: true, soloPubblico: true },
    { chiave: 'approvazioneProgetto', etichetta: 'Progetto approvato con', segnaposto: 'delibera della Giunta n. … del …', largo: true, soloPubblico: true },
    { chiave: 'aggiudicazione', etichetta: 'Aggiudicazione', segnaposto: 'determinazione n. … del …', largo: true, soloPubblico: true },
  ],
  Impresa: [
    { chiave: 'impresaSede', etichetta: 'Sede', segnaposto: 'via, CAP, comune', largo: true },
    { chiave: 'impresaCF', etichetta: 'C.F. / P. IVA', segnaposto: '' },
    { chiave: 'impresaPec', etichetta: 'PEC', segnaposto: 'impresa@pec…' },
    { chiave: 'direttoreCantiere', etichetta: 'Direttore di cantiere', segnaposto: 'nome e cognome' },
    { chiave: 'rappresentante', etichetta: 'Rappresentante', segnaposto: 'nome e cognome' },
    { chiave: 'rappresentanteQualita', etichetta: 'In qualità di', segnaposto: 'legale rappresentante' },
    { chiave: 'rappresentanteNascita', etichetta: 'Nato (per l\'atto di sottomissione)', segnaposto: 'a … il gg/mm/aaaa', largo: true, soloPubblico: true },
  ],
}

const campo = (etichetta: string, valore: unknown, onchange: string, o: { segnaposto?: string; largo?: boolean; stretto?: string; chiave: string }): string => {
  const stile = o.largo ? ' dg-f--largo' : ''
  const larghezza = o.stretto ? ` style="flex:0 0 ${o.stretto}"` : ''
  return `<label class="dg-f${stile}"${larghezza}><span>${esc(etichetta)}</span><input class="ehb-input" data-k="${esc(o.chiave)}" value="${esc(valore)}"${o.segnaposto ? ` placeholder="${esc(o.segnaposto)}"` : ''} onchange="${esc(onchange)}"></label>`
}

/** Il corpo della pagina (la testata la mette lo strumento, con il suo stile di pagina). */
export function corpoDatiGenerali(l: Lavoro, cmd: ComandiDatiGenerali): string {
  const dg = normalizzaDatiGenerali(l.dati)
  const dc = datiContabilita(l) as unknown as Record<string, unknown>
  const pub = !datiContabilita(l).privato
  const titolo = titoloAbilitativoDi(l)
  const gruppi = [...new Set(CAMPI_DATI_GENERALI.map((c) => c.gruppo))]
  const natura = `<section class="dg-sez dg-sez--natura">
      <h2>Opera pubblica o privata</h2>
      <div class="dg-righe">
        <label class="dg-f dg-f--spunta"><input type="radio" name="dg-natura"${pub ? ' checked' : ''} onchange="${esc(cmd.natura(false))}"><span><b>Opera pubblica</b>: si applica il Codice dei contratti (D.Lgs. 36/2023). Progetto su due livelli, PFTE ed esecutivo; RUP, CUP e CIG; gli atti e le scadenze di legge.</span></label>
        <label class="dg-f dg-f--spunta"><input type="radio" name="dg-natura"${pub ? '' : ' checked'} onchange="${esc(cmd.natura(true))}"><span><b>Opera privata</b>: il Codice non si applica. Il computo può avere anche la fase del progetto definitivo; gli atti sono quelli essenziali fra committente e impresa; la pratica edilizia e l'agibilità seguono il titolo abilitativo.</span></label>
      </div>
      ${pub && cmd.faseUnica ? `<div class="dg-righe">
        <label class="dg-f dg-f--spunta"><input type="checkbox"${datiContabilita(l).faseUnica ? ' checked' : ''} onchange="${esc(cmd.faseUnica)}"><span><b>PFTE ed esecutivo in fase unica</b>: il progetto si redige in un livello solo. I contenuti sono quelli dell'esecutivo; le copertine, le intestazioni e la lettera di trasmissione dicono «progetto di fattibilità tecnica ed economica ed esecutivo in fase unica».</span></label>
      </div>` : ''}
      ${!pub && cmd.titolo ? `<div class="dg-righe">
        <label class="dg-f dg-f--largo"><span>Titolo abilitativo</span><select class="ehb-select" onchange="${esc(cmd.titolo)}"><option value=""${titolo ? '' : ' selected'}>— da scegliere: Documenti propone tutto —</option>${TITOLI_ABILITATIVI.map((t) => `<option value="${t.id}"${titolo === t.id ? ' selected' : ''}>${esc(t.etichetta)} (${esc(t.norma)})</option>`).join('')}</select></label>
      </div>
      <p class="dg-nota">Il titolo decide i documenti proposti in Documenti: gli allegati della pratica edilizia, la comunicazione di inizio e di fine lavori, il collaudo finale della SCIA, la segnalazione per l'agibilità. Quelli che non servono restano nell'elenco, spenti, e si accendono con la spunta.</p>` : ''}
    </section>`
  const inc = incaricoDi(l)
  const mie = new Set(inc ? inc.ruoli : RUOLI.map((r) => r.id))
  const prof = profiloDi(inc)
  const incarico = cmd.incarico ? `<section class="dg-sez dg-sez--natura">
      <h2>Il mio incarico</h2>
      <p class="dg-nota">Che cosa fa lo studio in questo lavoro. Documenti prepara gli elaborati e gli atti dei tuoi ruoli; quelli degli altri restano nell'elenco, da allegare se servono. Lavoro mostra contratto, contabilità e cantiere solo a chi dirige o collauda. Cambiare l'incarico non cancella niente.</p>
      <div class="dg-righe">
        <label class="dg-f dg-f--largo"><span>Incarico</span><select class="ehb-select" onchange="${esc(cmd.incarico.profilo)}">${PROFILI.map((p) => `<option value="${p.id}"${prof?.id === p.id ? ' selected' : ''}>${esc(p.titolo)}</option>`).join('')}${prof ? '' : '<option value="" selected>su misura (i ruoli spuntati qui sotto)</option>'}</select></label>
      </div>
      <div class="dg-righe">${RUOLI.map((r) => `<label class="dg-f dg-f--spunta"><input type="checkbox"${mie.has(r.id) ? ' checked' : ''} onchange="${esc(cmd.incarico!.ruolo(r.id))}"><span><b>${esc(r.etichetta)}</b>: ${esc(r.nota)}</span></label>`).join('')}</div>
      ${inc ? `<div class="dg-righe"><label class="dg-f dg-f--spunta"><input type="checkbox"${inc.tutte ? ' checked' : ''} onchange="${esc(cmd.incarico.tutte)}"><span>Mostra anche le fasi degli altri (l'incarico resta questo)</span></label></div>` : ''}
    </section>` : ''
  const iv = interventoDi(l)
  const scelta = (on: boolean, cmdx: string, testo: string): string => `<label class="dg-scelta"><input type="checkbox"${on ? ' checked' : ''} onchange="${esc(cmdx)}"><span>${testo}</span></label>`
  const intervento = cmd.intervento ? `<section class="dg-sez dg-sez--natura">
      <h2>L'intervento</h2>
      <p class="dg-nota">Che lavoro è e per che cosa: il capitolato speciale propone gli articoli che valgono per questo intervento (quelli degli altri restano, spenti). Senza risposta li propone tutti.</p>
      <h3>Tipo di intervento (art. 3 D.P.R. 380/2001; per strade e reti le stesse voci, più l'adeguamento)</h3>
      <div class="dg-scelte">${TIPI_INTERVENTO.map((t) => scelta(iv.tipi.includes(t.id), cmd.intervento!.voce('interventi', t.id), esc(t.etichetta))).join('')}</div>
      <h3>Destinazione d'uso dell'edificio (art. 23-ter D.P.R. 380/2001)</h3>
      <div class="dg-scelte">${DESTINAZIONI.filter((t) => DESTINAZIONI_EDIFICI.includes(t.id)).map((t) => scelta(iv.destinazioni.includes(t.id), cmd.intervento!.voce('destinazioni', t.id), esc(t.etichetta))).join('')}</div>
      <h3>Oppure l'opera, se non è un edificio</h3>
      <div class="dg-scelte">${DESTINAZIONI.filter((t) => !DESTINAZIONI_EDIFICI.includes(t.id)).map((t) => scelta(iv.destinazioni.includes(t.id), cmd.intervento!.voce('destinazioni', t.id), esc(t.etichetta))).join('')}</div>
      <div class="dg-scelte">
        ${scelta(iv.vincolato, cmd.intervento.spunta('vincolato'), '<b>Immobile vincolato</b> (D.Lgs. 42/2004)')}
        ${scelta(iv.inUso, cmd.intervento.spunta('inUso'), '<b>Opera in uso</b> durante i lavori (edificio aperto, strada aperta al traffico)')}
      </div>
    </section>` : ''
  const riquadri = gruppi.map((g) => {
    const campi = CAMPI_DATI_GENERALI.filter((c) => c.gruppo === g && (pub || !SOLO_PUBBLICO.has(c.chiave))).map((c) => {
      const etichetta = !pub && c.chiave === 'committente' ? 'Committente' : c.etichetta
      const segnaposto = !pub && c.chiave === 'committente' ? 'nome e cognome, o ragione sociale' : c.segnaposto
      return campo(etichetta, dg[c.chiave], cmd.dato(c.chiave), { segnaposto, largo: LARGHI.has(c.chiave), stretto: STRETTI[c.chiave], chiave: `dato:${c.chiave}` })
    }).join('')
    const parti = (PARTI[g] || []).filter((p) => pub || !p.soloPubblico)
    const altri = parti.length ? `<h3>${g === 'Impresa' ? 'Per gli atti' : 'Atti a monte'}</h3><div class="dg-righe">${parti.map((p) =>
      campo(p.etichetta, dc[p.chiave], cmd.parte(p.chiave), { segnaposto: p.segnaposto, largo: p.largo, chiave: `ct:${p.chiave}` })).join('')}</div>` : ''
    const nota = !pub && g === 'Committente' ? 'Chi commissiona i lavori: firma con il direttore dei lavori gli atti che lo riguardano.' : NOTA_GRUPPO[g]
    return `<section class="dg-sez">
        <h2>${esc(g)}</h2>
        ${nota ? `<p class="dg-nota">${esc(nota)}</p>` : ''}
        <div class="dg-righe">${campi}</div>${altri}
      </section>`
  }).join('')
  return `<p class="dg-nota dg-nota--testa">Scritti una volta, valgono per tutto il lavoro: il computo, la contabilità, le stampe e ogni documento. Ogni campo si salva da solo uscendone.</p>
    ${natura}${incarico}${intervento}<div class="dg-colonne">${riquadri}</div>`
}

/** Il sottotitolo della scheda dei dati generali. */
export const sottotitoloDatiGenerali = (l: Lavoro): string =>
  `${normalizzaDatiGenerali(l.dati).codice ? `${normalizzaDatiGenerali(l.dati).codice} · ` : ''}dati generali · ${datiContabilita(l).privato ? 'opera privata' : 'opera pubblica'} · ${descriviIncarico(incaricoDi(l))} · si salvano da soli`

/**
 * La scheda del tecnico: chi firma. Sta su questo dispositivo e vale per tutti i
 * lavori (src/shared/studio/profilo.ts): nel file del lavoro non entra.
 */
export function corpoTecnico(p: ProfiloTecnico, comando: (chiave: CampoProfilo) => string): string {
  const gruppi = [...new Set(CAMPI_PROFILO.map((c) => c.gruppo))]
  return `<p class="dg-nota dg-nota--testa">I dati di chi firma: vanno nelle asseverazioni, nelle lettere di trasmissione, nelle intestazioni e negli atti. Restano su questo computer e valgono per tutti i lavori; nel file del lavoro non entrano.</p>
    <div class="dg-colonne">${gruppi.map((g) => `<section class="dg-sez"><h2>${esc(g)}</h2><div class="dg-righe">${CAMPI_PROFILO.filter((c) => c.gruppo === g).map((c) =>
      campo(c.etichetta, p[c.chiave] || '', comando(c.chiave), { segnaposto: c.segnaposto, largo: c.largo, chiave: `tec:${c.chiave}` })).join('')}</div></section>`).join('')}</div>`
}
