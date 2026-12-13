/**
 * I DATI DEL LAVORO — la configurazione generale, una pagina a tre schede:
 * dati generali (con le parti e gli atti a monte), tecnico (chi firma, su questo
 * dispositivo), contratto tempi e pagamenti (contabilita.ts). È l'unico posto
 * dove si scrivono: la voce fissa in cima alla sidebar la apre da Lavoro come da
 * Documenti, e Documenti li legge dalla fotografia del lavoro.
 *
 * Modulo PURO: riceve il lavoro (e il profilo) e restituisce HTML.
 */
import { testataHtml } from '../../shared/griglia'
import { corpoDatiGenerali, corpoTecnico, sottotitoloDatiGenerali } from '../../shared/dati-generali-pagina'
import type { ProfiloTecnico } from '../../shared/studio/profilo'
import type { Lavoro } from '../../shared/lavoro'
import { CON_DOCUMENTI } from './ponte-documenti'

/** Le schede, nell'ordine: la chiave è quella di `apri` (lvApri). */
export const SCHEDE_DATI = [
  { apre: 'dati', pagina: '§dati', etichetta: 'Dati generali' },
  { apre: 'pagina:tecnico', pagina: '§tecnico', etichetta: 'Tecnico' },
  { apre: 'contabilita', pagina: '§contabilita', etichetta: 'Contratto, tempi e pagamenti' },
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
export const testataDati = (attiva: PaginaDati, sottotitolo: string): string =>
  testataHtml({ titolo: 'Dati del lavoro', sottotitolo, pastiglie: [{ testo: 'dati', tono: 'fase' }], azioni: schedeDati(attiva) })

export function paginaDati(l: Lavoro): string {
  const corpo = corpoDatiGenerali(l, {
    dato: (k) => `lvDato('${k}',this.value)`,
    parte: (k) => `lvCt('${k}',this.value)`,
    natura: (privato) => `lvCt('privato','${privato ? '1' : ''}')`,
    titolo: "lvCt('titoloAbilitativo',this.value)",
    // la fase unica la scrivono le copertine e le intestazioni di Documenti: senza Documenti non c'è
    ...(CON_DOCUMENTI ? { faseUnica: "lvCt('faseUnica',this.checked?'1':'')" } : {}),
    incarico: { ruolo: (r) => `lvIncaricoRuolo('${r}',this.checked)`, profilo: 'lvIncaricoProfilo(this.value)', tutte: 'lvIncaricoTutte(this.checked)' },
    // l'intervento serve ai documenti composti (il capitolato): senza Documenti non c'è
    ...(CON_DOCUMENTI ? { intervento: { voce: (campo, id) => `lvIntervento('${campo}','${id}',this.checked)`, spunta: (campo) => `lvCt('${campo}',this.checked?'1':'')` } } : {}),
  })
  return `<section class="lv-page lv-dati">
    ${testataDati('§dati', sottotitoloDatiGenerali(l))}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo">${corpo}</div>
  </section>`
}

export function paginaTecnico(p: ProfiloTecnico): string {
  return `<section class="lv-page lv-dati">
    ${testataDati('§tecnico', 'tecnico · su questo computer, per tutti i lavori · si salvano da soli')}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo">${corpoTecnico(p, (k) => `lvTecnico('${k}',this.value)`)}
      <section class="lv-dati__carta">
        <h3>Carta intestata</h3>
        <p class="lv-nota">Se nella cartella dei modelli dello studio c'è <b>Carta intestata.docx</b>, con <code>{{contenuto}}</code> dove va il testo, le stampe escono su quella carta, in PDF e in Word: intestazione, piè di pagina, logo e margini sono quelli del modello. La prima volta l'app ci mette un modello di partenza da sostituire con il proprio, con lo stesso nome.</p>
        <button class="ehb-btn ehb-btn--sm" onclick="lvCartellaModelli()" title="La cartella dei modelli dello studio (app desktop): Documenti/Modelli di Quadra, o quella scelta">Apri la cartella dei modelli…</button>
      </section>
    </div>
  </section>`
}
