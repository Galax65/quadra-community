/**
 * I DATI DEL LAVORO — la configurazione generale, una pagina a tre schede:
 * dati generali (con le parti e gli atti a monte), tecnico (chi firma questo
 * lavoro), contratto tempi e pagamenti (contabilita.ts). È l'unico posto
 * dove si scrivono: la voce fissa in cima alla sidebar la apre da Lavoro come da
 * Documenti, e Documenti li legge dalla fotografia del lavoro.
 *
 * Modulo PURO: riceve il lavoro (e il profilo) e restituisce HTML.
 */
import type { ScaffaleControlli } from '../../shared/lavoro/controllo-prezzario'
import { type ComandiTestata, testataHtml, titoloRiquadro } from '../../shared/griglia'
import { corpoDatiGenerali, corpoTecnico, sottotitoloDatiGenerali } from '../../shared/dati-generali-pagina'
import { type ProfiloTecnico, eIlProgettista, firmaDi } from '../../shared/studio/profilo'
import type { Tecnico } from '../../shared/studio/tecnici'
import type { ChiFirma } from '../../shared/studio/tecnico-lavoro'
import { nomeCartaDi } from '../../shared/studio/carta-intestata'
import { REGISTRO_LAVORO } from '../../shared/revisore/regole-lavoro'
import { leggiScelte, opzioniStudio, scelteInChiaro } from '../../shared/revisore/taratura-studio'
import { campoLavoro, esaminaLavoro, riassuntoControlli, type Controllo, type Lavoro } from '../../shared/lavoro'
import { chiusiHtml } from './revisore-pannello'
import { CON_DOCUMENTI } from './ponte-documenti'

/** Le schede, nell'ordine: la chiave è quella di `apri` (lvApri). */
export const SCHEDE_DATI = [
  { apre: 'dati', pagina: '§dati', etichetta: 'Dati generali' },
  { apre: 'pagina:tecnico', pagina: '§tecnico', etichetta: 'Tecnico' },
  { apre: 'contabilita', pagina: '§contabilita', etichetta: 'Contratto, tempi e pagamenti' },
  { apre: 'pagina:controlli', pagina: '§controlli', etichetta: 'Controlli' },
] as const
export type PaginaDati = (typeof SCHEDE_DATI)[number]['pagina']
export const PAGINE_DATI: readonly string[] = SCHEDE_DATI.map((s) => s.pagina)

/**
 * La barra delle schede, in testa a ognuna delle tre pagine. Le schede sono UNA
 * fermata del Tab (la scheda aperta: tabindex «roving»), le frecce passano
 * dall'una all'altra: così il Tab va dalle schede al primo campo e poi di campo
 * in campo, senza ripassare per tre pulsanti.
 */
export function schedeDati(attiva: PaginaDati): string {
  return `<span class="ehb-seg lv-schede-dati" role="tablist" aria-label="Dati del lavoro">${SCHEDE_DATI.map((s) => {
    const on = s.pagina === attiva
    return `<button type="button" role="tab" class="ehb-seg__b${on ? ' is-on' : ''}" aria-selected="${on}" tabindex="${on ? 0 : -1}" onclick="lvApri('${s.apre}')">${s.etichetta}</button>`
  }).join('')}</span>`
}

/**
 * Le frecce (e Inizio/Fine) su una scheda: il fuoco va alla scheda accanto;
 * Invio o Spazio la aprono, come un pulsante. Vale per ogni `[role=tablist]`
 * della pagina. Restituisce se il tasto è stato usato.
 */
export function spostaFraSchede(ev: KeyboardEvent): boolean {
  const tab = (ev.target as HTMLElement | null)?.closest?.('[role="tab"]') as HTMLElement | null
  const lista = tab?.closest('[role="tablist"]')
  if (!tab || !lista) return false
  const schede = [...lista.querySelectorAll<HTMLElement>('[role="tab"]')]
  const i = schede.indexOf(tab)
  const j = ev.key === 'ArrowRight' || ev.key === 'ArrowDown' ? (i + 1) % schede.length
    : ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? (i - 1 + schede.length) % schede.length
    : ev.key === 'Home' ? 0 : ev.key === 'End' ? schede.length - 1 : -1
  if (j < 0) return false
  ev.preventDefault()
  schede.forEach((s, n) => s.setAttribute('tabindex', n === j ? '0' : '-1'))
  schede[j].focus()
  return true
}

/** La testata comune: stesso titolo, la scheda dice dove si è. */
export const testataDati = (attiva: PaginaDati, sottotitolo: string, aiuto?: string, azioni?: ComandiTestata['azioni']): string =>
  testataHtml({ titolo: 'Dati del lavoro', sottotitolo, pastiglie: [{ testo: 'dati', tono: 'fase' }], scelta: schedeDati(attiva), aiuto, ...(azioni ? { azioni } : {}) })

export function paginaDati(l: Lavoro, sopra = '', rubrica?: (r: 'committente' | 'impresa') => string): string {
  const corpo = corpoDatiGenerali(l, {
    dato: (k) => `lvDato('${k}',this.value)`,
    parte: (k) => `lvCt('${k}',this.value)`,
    natura: (privato) => `lvCt('privato','${privato ? '1' : ''}')`,
    ambito: "lvCt('ambitoNormativo',this.value)",
    // le pratiche edilizie del privato: ognuna ha in Documenti il suo elenco di elaborati; senza Documenti non ci sono
    ...(CON_DOCUMENTI ? { pratiche: { aggiungi: 'lvPraticaNuova(this.value)', campo: (id, k) => `lvPratica('${id}','${k}',this.value)`, sposta: (id, d) => `lvPraticaSposta('${id}',${d})`, togli: (id) => `lvPraticaTogli('${id}')` } as const } : {}),
    // la fase unica la scrivono le copertine e le intestazioni di Documenti: senza Documenti non c'è
    ...(CON_DOCUMENTI ? { faseUnica: "lvCt('faseUnica',this.checked?'1':'')" } : {}),
    // l'elenco dei lavori e la rubrica sono dell'edizione completa
    ...(CON_DOCUMENTI ? { chiuso: 'lvChiuso(this.checked)' } : {}),
    ...(CON_DOCUMENTI && rubrica ? { rubrica: (g: 'Committente' | 'Impresa') => rubrica(g === 'Impresa' ? 'impresa' : 'committente') } : {}),
    incarico: { ruolo: (r) => `lvIncaricoRuolo('${r}',this.checked)`, profilo: 'lvIncaricoProfilo(this.value)', tutte: 'lvIncaricoTutte(this.checked)' },
    // l'intervento serve ai documenti composti (il capitolato): senza Documenti non c'è
    ...(CON_DOCUMENTI ? { intervento: { voce: (campo, id) => `lvIntervento('${campo}','${id}',this.checked)`, spunta: (campo) => `lvCt('${campo}',this.checked?'1':'')` } } : {}),
  })
  return `<section class="lv-page lv-dati">
    ${testataDati('§dati', sottotitoloDatiGenerali(l))}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo">${sopra}${corpo}</div>
  </section>`
}

/** Quello che la scheda «Tecnico» mostra: chi firma, chi lavora qui, l'elenco dello studio, la carta trovata. */
export interface VistaTecnico {
  firma: ChiFirma
  /** Il tecnico di questo computer, e la sua scheda nell'elenco. */
  mio: ProfiloTecnico
  mia?: Tecnico
  tecnici: Tecnico[]
  carta?: { nome: string; sua: boolean } | null
}

export function paginaTecnico(l: Lavoro, v: VistaTecnico): string {
  const { firma: f, mio } = v, qui = firmaDi(mio), chi = firmaDi(f.profilo), pr = l.dati.progettista
  const op = (val: string, testo: string, si: boolean): string => `<option value="${escH(val)}"${si ? ' selected' : ''}>${escH(testo)}</option>`
  // un tecnico scelto che non è quello di questo computer: le schede in pagina sono due
  const altro = f.scelto && (!f.scheda || f.scheda.id !== v.mia?.id)
  const scelta = `<select class="ehb-select" data-k="tec:chi" onchange="lvChiFirma(this.value)">
          ${op('', `Il tecnico del computer${qui ? ` (qui ${qui})` : ''}`, !f.scelto)}
          ${v.tecnici.map((t) => op(t.id, firmaDi(t.profilo), f.scheda?.id === t.id)).join('')}
          ${f.manca ? op('?', `${chi}: scheda non trovata`, true) : ''}
          ${mio.nome && !v.mia ? op('io', `${qui}: aggiungi ai tecnici dello studio`, false) : ''}
          ${op('+', '＋ Un altro tecnico…', false)}
        </select>`
  const detto = f.manca ? `La scheda di ${chi} su questo computer non c'è: nei documenti esce il nome, il resto è da completare. Arriva con la cartella dello studio (Impostazioni → Il mio studio).`
    : f.scelto ? `La scelta è nel file del lavoro e vale su ogni computer. I dati della scheda no: stanno nell'elenco dei tecnici dello studio.`
    : 'Senza una scelta, i documenti prendono i dati di chi lavora sul computer da cui escono. Se il lavoro lo firma sempre la stessa persona, sceglila qui.'
  const diverso = pr && chi && !eIlProgettista(f.profilo, pr) ? `<p class="dg-nota">Nei dati generali il progettista è <b>${escH(pr)}</b>: gli elaborati di progetto li firma quel nome.</p>` : ''
  const c = v.carta, carta = !c ? `<p class="lv-nota">Metti nella cartella dei modelli <b>Carta intestata.docx</b>, con <code>{{contenuto}}</code> dove va il testo: stampe e documenti escono su quella carta, in PDF e in Word, con la sua intestazione, il piè di pagina, il logo e i margini. La cartella si legge nell'app desktop.</p>`
    : c.sua ? `<p class="lv-nota">Questo lavoro esce su <b>${escH(c.nome)}</b>, la carta di ${escH(chi)}.</p>`
    : `<p class="lv-nota">Questo lavoro esce su <b>${escH(c.nome)}</b>, la carta dello studio.${chi ? ` ${escH(chi)} può avere la sua, che vale per i lavori che firma: nella stessa cartella, col nome <b>${escH(nomeCartaDi(f.profilo))}</b>.` : ''}</p>`
  const b = (cmd: string, testo: string, titolo: string): string => `<button class="ehb-btn ehb-btn--sm" onclick="${cmd}()" title="${titolo}">${testo}</button>`
  return `<section class="lv-page lv-dati">
    ${testataDati('§tecnico', 'tecnico · chi firma questo lavoro · si salva da solo')}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo">
      <section class="dg-sez"><h2>Chi firma questo lavoro</h2>
        <div class="dg-righe"><label class="dg-f dg-f--largo"><span>Tecnico</span>${scelta}</label></div>
        <p class="dg-nota${f.manca ? ' is-warn' : ''}"${f.manca ? ' role="status"' : ''}>${escH(detto)}</p>${diverso}
      </section>
      ${f.manca ? '' : `<p class="dg-nota dg-nota--testa">${f.scelto ? `La scheda di <b>${escH(chi)}</b>, nell'elenco dello studio: cambiarla vale per tutti i lavori che firma.` : 'La scheda di chi lavora su questo computer.'} Va nelle asseverazioni, nelle lettere, nelle intestazioni e negli atti; nel file del lavoro non entra.</p>
      ${corpoTecnico(f.profilo, (k) => `${f.scelto ? 'lvTecnicoScheda' : 'lvTecnico'}('${k}',this.value)`)}`}
      <section class="lv-dati__carta">
        ${titoloRiquadro('Carta intestata', `${c && !c.sua && chi ? b('lvCartaNuova', 'Prepara la sua carta…', 'Copia la carta dello studio col nome di chi firma, e la apre in Word') : ''}${b('lvCartellaModelli', 'Apri la cartella dei modelli…', 'La cartella dei modelli dello studio (app desktop): Documenti/Modelli di Quadra, o quella scelta')}`, 3)}
        ${carta}
      </section>
      ${altro ? `<section class="lv-dati__carta"><h3>Chi lavora su questo computer</h3>
        <p class="lv-nota">È il nome che vedono i colleghi quando il lavoro è aperto qui, e firma i lavori senza una scelta.</p></section>
      ${corpoTecnico(mio, (k) => `lvTecnico('${k}',this.value)`, 'mio')}` : ''}
    </div>
  </section>`
}

const ICONA: Record<Controllo['livello'], string> = { errore: '✕', avviso: '⚠', nota: 'ℹ' }
const TITOLO: Record<Controllo['livello'], string> = { errore: 'Da correggere', avviso: 'Da guardare', nota: 'Promemoria' }
const escH = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

/** Dove si corregge un controllo: la scheda del campo, la revisione, l'analisi, il QE. */
function vaiA(l: Lavoro, c: Controllo): { apre: string; etichetta: string } | null {
  if (c.campo) return c.campo.startsWith('dati.') ? { apre: 'dati', etichetta: 'Dati generali' } : { apre: 'contabilita', etichetta: 'Contratto, tempi e pagamenti' }
  if (!c.dove) return null
  if (c.articolo) return { apre: c.dove, etichetta: 'Apri l\'articolo' }
  if (c.area === 'quadro economico') return { apre: `pagina:qe:${c.dove}`, etichetta: 'Quadro economico' }
  if (c.area === 'cronoprogramma') return { apre: 'pagina:cronoprogramma', etichetta: 'Cronoprogramma' }
  if (c.area === 'analisi') return { apre: `pagina:analisi:${c.dove}`, etichetta: 'Analisi' }
  if (l.revisioni.some((r) => r.id === c.dove) || l.avanzamenti.some((a) => a.id === c.dove)) return { apre: c.dove, etichetta: 'Apri' }
  return null
}

/**
 * LA SCHEDA DEI CONTROLLI: che cosa manca e che cosa non torna nel lavoro
 * (shared/lavoro/controlli.ts), con il posto dove si corregge. Le stesse regole che
 * legge l'assistente IA, quando è collegato: qui valgono anche senza.
 */
export function paginaControlli(l: Lavoro, prezzari?: ScaffaleControlli | 'carica'): string {
  const e = esaminaLavoro(l, { ...opzioniStudio(), ...(prezzari && prezzari !== 'carica' ? { prezzari } : {}) }), cc = e.aperti
  const n = riassuntoControlli(cc)
  const gruppi = (['errore', 'avviso', 'nota'] as const).map((liv) => {
    const xs = cc.filter((c) => c.livello === liv)
    if (!xs.length) return ''
    return `<section class="lv-ct lv-ctl lv-ctl--${liv}"><h2>${ICONA[liv]} ${TITOLO[liv]} <small>${xs.length}</small></h2><ul>${xs.map((c) => {
      const v = vaiA(l, c)
      const g = REGISTRO_LAVORO.get(c.regola)!
      return `<li data-regola="${escH(c.regola)}"><span class="lv-ctl__area" title="${escH(`${g.che} ${g.perche} ${g.come}`)}">${escH(c.area)}</span> ${escH(c.testo)}${c.campo ? ` <small class="lv-nota">(${escH(campoLavoro(c.campo)?.gruppo ?? '')})</small>` : ''}${v ? ` <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="${c.articolo ? `lvElModifica('${escH(c.dove)}','${escH(c.articolo)}')` : `lvApri('${escH(v.apre)}')`}">${escH(v.etichetta)} →</button>` : ''}${c.articolo && c.dove ? ` <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvVerificato('${escH(c.dove)}','${escH(c.articolo)}')" title="Lo hai controllato: con una nota (per esempio la fonte del prezzo) l'avviso non torna finché prezzo e codice restano questi">Verificato…</button>` : ''}${c.richiamo && c.dove ? ` <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvScrittaInRichiamo('${escH(c.dove)}','${escH(c.richiamo.voce)}',${c.richiamo.riga})" title="La riga richiama la voce: codice e quantità la seguono quando cambia">Trasforma in richiamo</button>` : ''}</li>`
    }).join('')}</ul></section>`
  }).join('')
  const sotto = cc.length ? [n.errore ? `${n.errore} da correggere` : '', n.avviso ? `${n.avviso} da guardare` : '', n.nota ? `${n.nota} promemoria` : ''].filter(Boolean).join(' · ') : 'niente da segnalare'
  return `<section class="lv-page lv-dati">
    ${testataDati('§controlli', `controlli · ${sotto}`, '<p>Che cosa manca e che cosa non torna: dati del lavoro, contratto e tempi, computo, analisi, quadro economico, cronoprogramma, SAL, testi per i documenti. Si ricalcola a ogni modifica. Un assistente IA collegato legge gli stessi controlli e può proporre i valori che mancano.</p>', [{ etichetta: '⎙ Stampa la verifica…', onclick: 'lvVerificaStampa()', titolo: '«Verifica interna del progetto»: esiti, note e data, per gli atti dello studio' }])}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo">
      ${prezzari === 'carica' ? '<p class="lv-nota"><b>Sto leggendo il prezzario, per controllare gli articoli…</b></p>' : ''}
      ${gruppi || '<p class="lv-nota">✓ Nessuna mancanza e nessuna incoerenza trovata.</p>'}
      ${chiusiHtml(e.chiusi)}
      ${scelteInChiaro(leggiScelte(), REGISTRO_LAVORO).map((x) => `<p class="lv-nota lv-ctl-scelte">${escH(x)}</p>`).join('')}
    </div>
  </section>`
}
