/**
 * I DATI DEL LAVORO — la configurazione generale, una pagina a tre schede:
 * dati generali (con le parti e gli atti a monte), tecnico (chi firma, su questo
 * dispositivo), contratto tempi e pagamenti (contabilita.ts). È l'unico posto
 * dove si scrivono: la voce fissa in cima alla sidebar la apre da Lavoro come da
 * Documenti, e Documenti li legge dalla fotografia del lavoro.
 *
 * Modulo PURO: riceve il lavoro (e il profilo) e restituisce HTML.
 */
import type { ScaffaleControlli } from '../../shared/lavoro/controllo-prezzario'
import { type ComandiTestata, testataHtml, titoloRiquadro } from '../../shared/griglia'
import { corpoDatiGenerali, corpoTecnico, sottotitoloDatiGenerali } from '../../shared/dati-generali-pagina'
import type { ProfiloTecnico } from '../../shared/studio/profilo'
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

export function paginaDati(l: Lavoro, sopra = ''): string {
  const corpo = corpoDatiGenerali(l, {
    dato: (k) => `lvDato('${k}',this.value)`,
    parte: (k) => `lvCt('${k}',this.value)`,
    natura: (privato) => `lvCt('privato','${privato ? '1' : ''}')`,
    ambito: "lvCt('ambitoNormativo',this.value)",
    // le pratiche edilizie del privato: ognuna ha in Documenti il suo elenco di elaborati; senza Documenti non ci sono
    ...(CON_DOCUMENTI ? { pratiche: { aggiungi: 'lvPraticaNuova(this.value)', campo: (id, k) => `lvPratica('${id}','${k}',this.value)`, sposta: (id, d) => `lvPraticaSposta('${id}',${d})`, togli: (id) => `lvPraticaTogli('${id}')` } as const } : {}),
    // la fase unica la scrivono le copertine e le intestazioni di Documenti: senza Documenti non c'è
    ...(CON_DOCUMENTI ? { faseUnica: "lvCt('faseUnica',this.checked?'1':'')" } : {}),
    incarico: { ruolo: (r) => `lvIncaricoRuolo('${r}',this.checked)`, profilo: 'lvIncaricoProfilo(this.value)', tutte: 'lvIncaricoTutte(this.checked)' },
    // l'intervento serve ai documenti composti (il capitolato): senza Documenti non c'è
    ...(CON_DOCUMENTI ? { intervento: { voce: (campo, id) => `lvIntervento('${campo}','${id}',this.checked)`, spunta: (campo) => `lvCt('${campo}',this.checked?'1':'')` } } : {}),
  })
  return `<section class="lv-page lv-dati">
    ${testataDati('§dati', sottotitoloDatiGenerali(l))}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo">${sopra}${corpo}</div>
  </section>`
}

export function paginaTecnico(p: ProfiloTecnico): string {
  return `<section class="lv-page lv-dati">
    ${testataDati('§tecnico', 'tecnico · su questo computer, per tutti i lavori · si salvano da soli')}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo">${corpoTecnico(p, (k) => `lvTecnico('${k}',this.value)`)}
      <section class="lv-dati__carta">
        ${titoloRiquadro('Carta intestata', '<button class="ehb-btn ehb-btn--sm" onclick="lvCartellaModelli()" title="La cartella dei modelli dello studio (app desktop): Documenti/Modelli di Quadra, o quella scelta">Apri la cartella dei modelli…</button>', 3)}
        <p class="lv-nota">Se nella cartella dei modelli dello studio c'è <b>Carta intestata.docx</b>, con <code>{{contenuto}}</code> dove va il testo, le stampe escono su quella carta, in PDF e in Word: intestazione, piè di pagina, logo e margini sono quelli del modello. La prima volta l'app ci mette un modello di partenza da sostituire con il proprio, con lo stesso nome.</p>
      </section>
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
