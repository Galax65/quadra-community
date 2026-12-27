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
import { type Lavoro, type Ruolo, DESTINAZIONI, DESTINAZIONI_EDIFICI, PROFILI, RUOLI, TIPI_INTERVENTO, nomeFase, AMBITI_NORMATIVI, ambitoDi, descrittoreAmbito, titoliPer, datiContabilita, descriviIncarico, incaricoDi, interventoDi, nomePratica, nomeTappa, idPraticaDi, percorsoDi, praticaDi, profiloDi, FASI_PROGETTO_PRIVATO, NOME_FASE_PRIVATO } from './lavoro'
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
  /**
   * Lavoro privato: le pratiche edilizie in fila (shared/lavoro/pratiche.ts). Assente: la sezione non c'è.
   * `aggiungi` riceve il tipo (o la fase di progetto) in `this.value`; `sposta` e `togli` una tappa del percorso; `campo` scrive tipo, nome, data, estremi o computo (`this.value`).
   */
  pratiche?: { aggiungi: string; campo: (id: string, campo: 'tipo' | 'nome' | 'data' | 'estremi' | 'computo') => string; sposta: (tappa: string, d: -1 | 1) => string; togli: (tappa: string) => string }
  /** Lavoro privato: l'ambito normativo (`this.value`, normativa.ts). Assente: la scelta non c'è. */
  ambito?: string
  /** Opera pubblica: PFTE ed esecutivo in fase unica (`this.checked`). Assente: la scelta non c'è. */
  faseUnica?: string
  /** L'incarico: un ruolo acceso o spento, un profilo, tutte le fasi (assente: la sezione non c'è). */
  incarico?: { ruolo: (r: Ruolo) => string; profilo: string; tutte: string }
  /** La riga della rubrica in un riquadro, «Committente» o «Impresa» (assente: la rubrica non c'è). */
  rubrica?: (gruppo: 'Committente' | 'Impresa') => string
  /** Il lavoro chiuso o in corso, per l'elenco dei lavori (`this.checked`). Assente: la scelta non c'è. */
  chiuso?: string
  /** L'intervento: un tipo o una destinazione accesi o spenti (`this.checked`), vincolato, in uso (assente: la sezione non c'è). */
  intervento?: { voce: (campo: 'interventi' | 'destinazioni', id: string) => string; spunta: (campo: 'vincolato' | 'inUso') => string }
}

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

/** Nel lavoro privato non ci sono CUP, CIG né responsabile del procedimento. */
const SOLO_PUBBLICO = new Set<string>(['cup', 'cig', 'rup'])
const LARGHI = new Set<string>(['oggetto', 'committente', 'altriIntestatari', 'indirizzoCommittente', 'prezzario'])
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
    { chiave: 'committenteCF', etichetta: 'Codice fiscale', segnaposto: '', soloPubblico: true },
    { chiave: 'segretarioRogante', etichetta: 'Segretario che roga l\'atto di sottomissione', segnaposto: 'vuoto = atto senza ufficiale rogante', largo: true, soloPubblico: true },
    { chiave: 'pecCommittente', etichetta: 'PEC', segnaposto: 'protocollo@pec…' },
    { chiave: 'comuniAvviso', etichetta: 'Comuni per l\'avviso ai creditori', segnaposto: 'vuoto = il comune dei lavori', largo: true, soloPubblico: true },
    { chiave: 'approvazioneProgetto', etichetta: 'Progetto approvato con', segnaposto: 'delibera della Giunta n. … del gg/mm/aaaa', largo: true, soloPubblico: true },
    { chiave: 'prorogaPrezzario', etichetta: 'Prezzario prorogato fino al (solo se la Regione l\'ha prorogato)', segnaposto: 'decreto n. …, fino al gg/mm/aaaa', largo: true, soloPubblico: true },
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
    { chiave: 'inps', etichetta: 'INPS', segnaposto: 'matricola …, sede di …', soloPubblico: true },
    { chiave: 'inail', etichetta: 'INAIL', segnaposto: 'codice ditta …, sede di …', soloPubblico: true },
    { chiave: 'cassaEdile', etichetta: 'Cassa edile', segnaposto: 'codice …, sede di …', soloPubblico: true },
    { chiave: 'cciaa', etichetta: 'Camera di commercio', segnaposto: 'iscrizione n. …, sede di …', soloPubblico: true },
    { chiave: 'rea', etichetta: 'REA', segnaposto: 'n. …, sede di …', soloPubblico: true },
  ],
}

const campo = (etichetta: string, valore: unknown, onchange: string, o: { segnaposto?: string; largo?: boolean; stretto?: string; chiave: string }): string => {
  const stile = o.largo ? ' dg-f--largo' : ''
  const larghezza = o.stretto ? ` style="flex:0 0 ${o.stretto}"` : ''
  return `<label class="dg-f${stile}"${larghezza}><span>${esc(etichetta)}</span><input class="ehb-input" data-k="${esc(o.chiave)}" value="${esc(valore)}"${o.segnaposto ? ` placeholder="${esc(o.segnaposto)}"` : ''} onchange="${esc(onchange)}"></label>`
}

/**
 * Le pratiche edilizie del lavoro privato, in fila: una sanatoria, poi la pratica
 * dell'intervento, le varianti… Ognuna col suo titolo (della legge dell'ambito: normativa.ts), i suoi
 * estremi e, se c'è, il computo da cui prende gli importi (la legge non lo chiede).
 */
function sezionePratiche(l: Lavoro, c: NonNullable<ComandiDatiGenerali['pratiche']>): string {
  const tappe = percorsoDi(l)
  const computi = l.revisioni.filter((r) => r.tipo === 'computo')
  const ambito = descrittoreAmbito(ambitoDi(l))
  const titoli = titoliPer(ambito.id).filter((t) => t.id !== 'libera')
  const opzioni = (scelto: string): string => [['Pratiche', titoli.filter((t) => !t.sanatoria)], ['Sanatorie e recupero di conformità', titoli.filter((t) => t.sanatoria)]]
    .map(([g, v]) => `<optgroup label="${esc(g)}">${(v as typeof titoli).map((t) => `<option value="${t.id}"${scelto === t.id ? ' selected' : ''}>${esc(t.etichetta)} — ${esc(t.norma)}</option>`).join('')}</optgroup>`).join('')
  const azioni = (t: string, i: number): string => `<span class="dg-pratica__azioni">
          <button class="ehb-icon-btn" title="Prima" aria-label="Sposta prima"${i ? '' : ' disabled'} onclick="${esc(c.sposta(t, -1))}">↑</button>
          <button class="ehb-icon-btn" title="Dopo" aria-label="Sposta dopo"${i < tappe.length - 1 ? '' : ' disabled'} onclick="${esc(c.sposta(t, 1))}">↓</button>
          <button class="ehb-icon-btn" title="Togli dal percorso (i suoi elaborati restano, nascosti)" aria-label="Togli dal percorso" onclick="${esc(c.togli(t))}">✕</button>
        </span>`
  const righe = tappe.map((t, i) => {
    const pid = idPraticaDi(t)
    const p = pid ? praticaDi(l, pid) : undefined
    // una fase di progetto: il nome, e si sposta o si spegne
    if (!p) return `<div class="dg-pratica dg-pratica--fase"><div class="dg-righe"><span class="dg-pratica__fase"><b>${i + 1}. ${esc(nomeTappa(l, t))}</b> <span class="dg-nota">${t === 'pfte' ? 'per il committente, con o senza computo' : 'gli elaborati per il cantiere'}</span></span>${azioni(t, i)}</div></div>`
    return `<div class="dg-pratica">
      <div class="dg-righe">
        <label class="dg-f dg-f--largo"><span>${i + 1}. ${esc(nomePratica(l, p))}</span><select class="ehb-select" data-k="pratica:${esc(p.id)}:tipo" onchange="${esc(c.campo(p.id, 'tipo'))}">${opzioni(p.tipo)}</select></label>
        ${azioni(t, i)}
      </div>
      <div class="dg-righe">
        ${campo('Nome (vuoto = il titolo)', p.nome, c.campo(p.id, 'nome'), { segnaposto: 'Sanatoria della tettoia, Variante 1…', chiave: `pratica:${p.id}:nome` })}
        ${campo('Presentata il', p.data, c.campo(p.id, 'data'), { segnaposto: 'gg/mm/aaaa', stretto: '130px', chiave: `pratica:${p.id}:data` })}
        ${campo('Estremi', p.estremi, c.campo(p.id, 'estremi'), { segnaposto: 'prot. n. … del …, pratica SUE n. …', largo: true, chiave: `pratica:${p.id}:estremi` })}
        <label class="dg-f"><span>Computo</span><select class="ehb-select" data-k="pratica:${esc(p.id)}:computo" onchange="${esc(c.campo(p.id, 'computo'))}"><option value=""${p.computo ? '' : ' selected'}>nessuno: senza importi</option>${computi.map((r) => `<option value="${esc(r.id)}"${p.computo === r.id ? ' selected' : ''}>${esc(r.nome || nomeFase(r.fase, true))}${r.data ? ` (${esc(r.data)})` : ''}</option>`).join('')}</select></label>
      </div>
    </div>`
  }).join('')
  const manca = FASI_PROGETTO_PRIVATO.filter((f) => !tappe.includes(f))
  return `<h3>Il percorso: progetto e pratiche edilizie (${esc(ambito.legge)})</h3>
      <p class="dg-nota">In fila, nell'ordine in cui le fai: per esempio prima una sanatoria di quello che c'è già, poi lo studio di fattibilità, poi la pratica dell'intervento, poi il progetto esecutivo e le varianti. Ognuna ha il suo elenco di elaborati e le sue emissioni, e lì le sezioni seguono quest'ordine. Il computo è facoltativo: la legge sull'edilizia non lo chiede, e senza computo i documenti escono senza importi. Senza pratiche il lavoro è in edilizia libera (${esc(titoliPer(ambito.id).find((t) => t.id === 'libera')!.norma)}).</p>
      ${righe || '<p class="dg-nota"><i>Il percorso è vuoto: edilizia libera, nessuna fase di progetto.</i></p>'}
      <div class="dg-righe"><label class="dg-f dg-f--largo"><span>＋ Aggiungi una tappa</span><select class="ehb-select" data-k="pratica:nuova" onchange="${esc(c.aggiungi)}"><option value="" selected>— scegli —</option>${manca.length ? `<optgroup label="Progetto">${manca.map((f) => `<option value="${f}">${esc(NOME_FASE_PRIVATO[f])}</option>`).join('')}</optgroup>` : ''}${opzioni('')}</select></label></div>`
}

/** Il corpo della pagina (la testata la mette lo strumento, con il suo stile di pagina). */
export function corpoDatiGenerali(l: Lavoro, cmd: ComandiDatiGenerali): string {
  const dg = normalizzaDatiGenerali(l.dati)
  const dc = datiContabilita(l) as unknown as Record<string, unknown>
  const pub = !datiContabilita(l).privato
  const gruppi = [...new Set(CAMPI_DATI_GENERALI.map((c) => c.gruppo))]
  const natura = `<section class="dg-sez dg-sez--natura">
      <h2>Opera pubblica o privata</h2>
      <div class="dg-righe">
        <label class="dg-f dg-f--spunta"><input type="radio" name="dg-natura"${pub ? ' checked' : ''} onchange="${esc(cmd.natura(false))}"><span><b>Opera pubblica</b>: si applica il Codice dei contratti (D.Lgs. 36/2023). Progetto su due livelli, PFTE ed esecutivo; RUP, CUP e CIG; gli atti e le scadenze di legge.</span></label>
        <label class="dg-f dg-f--spunta"><input type="radio" name="dg-natura"${pub ? '' : ' checked'} onchange="${esc(cmd.natura(true))}"><span><b>Opera privata</b>: il Codice non si applica. Il computo può avere anche la fase del progetto definitivo; gli atti sono quelli essenziali fra committente e impresa; lo studio di fattibilità e il computo sono facoltativi; le pratiche edilizie, anche più d'una in fila, decidono i documenti per il Comune e l'agibilità.</span></label>
      </div>
      ${!pub && cmd.ambito ? `<div class="dg-righe"><label class="dg-f dg-f--largo"><span>Normativa edilizia</span><select class="ehb-select" data-k="ambitoNormativo" onchange="${esc(cmd.ambito)}">${AMBITI_NORMATIVI.map((a) => `<option value="${a.id}"${a.id === ambitoDi(l) ? ' selected' : ''}${a.stato === 'attivo' ? '' : ' disabled'}>${esc(a.nome)} — ${esc(a.stato === 'attivo' ? a.leggeEstesa : 'in arrivo')}</option>`).join('')}</select></label></div>
      <p class="dg-nota">Decide i titoli abilitativi, i loro articoli e le norme citate negli elaborati della pratica e dell'agibilità. Trento e Bolzano sono in arrivo.</p>` : ''}
      ${pub && cmd.faseUnica ? `<div class="dg-righe">
        <label class="dg-f dg-f--spunta"><input type="checkbox"${datiContabilita(l).faseUnica ? ' checked' : ''} onchange="${esc(cmd.faseUnica)}"><span><b>PFTE ed esecutivo in fase unica</b>: il progetto si redige in un livello solo. I contenuti sono quelli dell'esecutivo; le copertine, le intestazioni e la lettera di trasmissione dicono «progetto di fattibilità tecnica ed economica ed esecutivo in fase unica».</span></label>
      </div>` : ''}
      ${!pub && cmd.pratiche ? sezionePratiche(l, cmd.pratiche) : ''}
    </section>`
  const inc = incaricoDi(l)
  const mie = new Set(inc ? inc.ruoli : RUOLI.map((r) => r.id))
  const prof = profiloDi(inc)
  const incarico = cmd.incarico ? `<section class="dg-sez dg-sez--natura">
      <h2>Il mio incarico</h2>
      <p class="dg-nota">Che cosa fa lo studio in questo lavoro. Quadra prepara gli elaborati e gli atti dei tuoi ruoli; quelli degli altri restano nell'elenco, da allegare se servono. Contratto, contabilità e cantiere compaiono solo a chi dirige o collauda. Cambiare l'incarico non cancella niente.</p>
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
    const campi = CAMPI_DATI_GENERALI.filter((c) => c.gruppo === g && (pub ? c.chiave !== 'altriIntestatari' : !SOLO_PUBBLICO.has(c.chiave))).map((c) => {
      const etichetta = !pub && c.chiave === 'committente' ? 'Committente' : c.etichetta
      const segnaposto = !pub && c.chiave === 'committente' ? 'nome e cognome, o ragione sociale' : c.segnaposto
      return campo(etichetta, dg[c.chiave], cmd.dato(c.chiave), { segnaposto, largo: LARGHI.has(c.chiave), stretto: STRETTI[c.chiave], chiave: `dato:${c.chiave}` })
    }).join('')
    const parti = (PARTI[g] || []).filter((p) => pub || !p.soloPubblico)
    const altri = parti.length ? `<h3>${g === 'Impresa' ? 'Per gli atti' : 'Atti a monte'}</h3><div class="dg-righe">${parti.map((p) =>
      campo(p.etichetta, dc[p.chiave], cmd.parte(p.chiave), { segnaposto: p.segnaposto, largo: p.largo, chiave: `ct:${p.chiave}` })).join('')}</div>` : ''
    const nota = !pub && g === 'Committente' ? 'Chi commissiona i lavori: firma con il direttore dei lavori gli atti che lo riguardano. Se gli intestatari sono più d\'uno (comproprietari, titolari della pratica), gli altri vanno in «Altri intestatari», separati da «;»: compaiono nei frontespizi, nelle lettere e negli atti, e firmano tutti.' : NOTA_GRUPPO[g]
    return `<section class="dg-sez">
        <h2>${esc(g)}</h2>
        ${nota ? `<p class="dg-nota">${esc(nota)}</p>` : ''}
        ${cmd.rubrica && (g === 'Committente' || g === 'Impresa') ? cmd.rubrica(g) : ''}
        <div class="dg-righe">${campi}</div>${altri}${g === 'Opera' && cmd.chiuso ? `<label class="dg-f dg-f--spunta"><input type="checkbox"${l.chiuso ? ' checked' : ''} onchange="${esc(cmd.chiuso)}"><span><b>Lavoro chiuso</b>: nell'elenco della pagina iniziale sta fra i chiusi. Si può sempre modificare.</span></label>` : ''}
      </section>`
  }).join('')
  return `<p class="dg-nota dg-nota--testa">Scritti una volta, valgono per tutto il lavoro: il computo, la contabilità, le stampe e ogni documento. Ogni campo si salva da solo uscendone.</p>
    ${natura}${incarico}${intervento}<div class="dg-colonne">${riquadri}</div>`
}

/** Il sottotitolo della scheda dei dati generali. */
export const sottotitoloDatiGenerali = (l: Lavoro): string =>
  `${normalizzaDatiGenerali(l.dati).codice ? `${normalizzaDatiGenerali(l.dati).codice} · ` : ''}dati generali · ${datiContabilita(l).privato ? 'opera privata' : 'opera pubblica'} · ${descriviIncarico(incaricoDi(l))} · si salvano da soli`

/**
 * La scheda di un tecnico: di questo computer (studio/profilo.ts) o dello studio
 * (studio/tecnici.ts). Nel file del lavoro non entra. `prefisso` distingue i campi
 * quando nella pagina le schede sono due.
 */
export function corpoTecnico(p: ProfiloTecnico, comando: (chiave: CampoProfilo) => string, prefisso = 'tec'): string {
  const gruppi = [...new Set(CAMPI_PROFILO.map((c) => c.gruppo))]
  return `<div class="dg-colonne">${gruppi.map((g) => `<section class="dg-sez"><h2>${esc(g)}</h2><div class="dg-righe">${CAMPI_PROFILO.filter((c) => c.gruppo === g).map((c) =>
      campo(c.etichetta, p[c.chiave] || '', comando(c.chiave), { segnaposto: c.segnaposto, largo: c.largo, chiave: `${prefisso}:${c.chiave}` })).join('')}</div></section>`).join('')}</div>`
}
