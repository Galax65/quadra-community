/**
 * L'ELENCO DEI LAVORI DELLO STUDIO, nel riquadro «Riprendi» della pagina iniziale: si cerca per parola
 * (oggetto, committente, comune, codice, tipo di opera, nome del file), con due filtri. I lavori li legge il
 * guscio (elenco-lavori.js) e li porta l'hub.
 *
 * PURO: riceve l'elenco e i filtri, restituisce HTML.
 */
import type { LavoroStudio } from '../../shared/bus'
import { DESTINAZIONI, TIPI_INTERVENTO } from '../../shared/lavoro/intervento'

export interface FiltriElenco { testo: string; stato: 'corso' | 'chiusi' | 'tutti'; natura: 'tutti' | 'pubblici' | 'privati' }
export const SENZA_FILTRI: FiltriElenco = { testo: '', stato: 'corso', natura: 'tutti' }
export interface ElencoStudio {
  lavori: LavoroStudio[]
  letto: number | null
  inLettura?: boolean; ferma?: boolean; troppi?: boolean
  filtri: FiltriElenco
}
/** Quante righe si mostrano: oltre, si cerca. */
export const MAX_RIGHE = 60

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
const q = (s: string): string => JSON.stringify(s)
const piano = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Data e ora, all'italiana: «oggi alle 10:42», «ieri…», «03/12/2026». */
export function quando(ms: number, adesso = Date.now()): string {
  const d = new Date(ms), g = (x: Date): string => x.toLocaleDateString('it-IT')
  const ora = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
  if (g(d) === g(new Date(adesso))) return `oggi alle ${ora}`
  if (g(d) === g(new Date(adesso - 864e5))) return `ieri alle ${ora}`
  return g(d)
}

/** Che opera è: l'intervento e la destinazione, come nei dati del lavoro. */
export const tipoOpera = (x: LavoroStudio): string => [
  ...TIPI_INTERVENTO.filter((t) => x.interventi?.includes(t.id)), ...DESTINAZIONI.filter((t) => x.destinazioni?.includes(t.id)),
].map((t) => t.etichetta).join(', ')

export function filtraLavori(lavori: LavoroStudio[], f: FiltriElenco): LavoroStudio[] {
  const parole = piano(f.testo).split(/\s+/).filter(Boolean)
  return lavori.filter((x) => {
    // di un file che non si legge non si sa se è chiuso, né che opera è: non si nasconde
    if (!x.nonLetto && f.stato !== 'tutti' && !!x.chiuso !== (f.stato === 'chiusi')) return false
    if (!x.nonLetto && f.natura !== 'tutti' && !!x.privato !== (f.natura === 'privati')) return false
    if (!parole.length) return true
    const dove = piano([x.codice, x.oggetto, x.committente, x.comune, x.nome, tipoOpera(x), x.privato ? 'privato' : 'pubblico'].join(' '))
    return parole.every((p) => dove.includes(p))
  })
}

function riga(x: LavoroStudio): string {
  const a = x.aperto
  const chi = a ? (a.mio ? 'aperto qui' : `aperto da ${a.chi || 'un altro'}`) : ''
  const sotto = x.nonLetto ? 'il file non si legge' : [x.committente, x.comune, x.privato ? 'privato' : 'pubblico', tipoOpera(x)].filter(Boolean).join(' · ')
  return `<li class="lv-lavori__r">
      <button class="lv-recenti__b" ${x.lontano ? 'disabled ' : ''}onclick="${esc(`lvApriLavoro(${q(x.percorso)})`)}" title="${esc(x.lontano ? `La sua cartella adesso non risponde: ${x.percorso}` : x.percorso)}">
        <span class="lv-recenti__n">${esc([x.codice, x.oggetto || x.nome].filter(Boolean).join(' · '))}</span>
        <span class="lv-recenti__d">${esc(sotto)}</span>
        <span class="lv-recenti__t">${esc(quando(x.salvato))}${chi ? `<b class="lv-lavori__a" title="${esc(`${chi}${a?.computer ? ` (${a.computer})` : ''}`)}">${esc(chi)}</b>` : ''}</span>
      </button>${x.nonLetto || x.lontano || a ? '' : `<button class="ehb-icon-btn" onclick="${esc(`lvLavoriChiuso(${q(x.percorso)},${!x.chiuso})`)}" title="${x.chiuso ? 'Rimetti in corso' : 'Segna come chiuso'}" aria-label="${x.chiuso ? 'Rimetti in corso' : 'Segna come chiuso'}: ${esc(x.oggetto || x.nome)}">${x.chiuso ? '↺' : '✓'}</button>`}
    </li>`
}

/** Le righe e la nota sotto: si ridisegnano da sole mentre si scrive. */
export function righeElenco(s: ElencoStudio): string {
  const xx = filtraLavori(s.lavori, s.filtri), n = xx.length
  const stato = s.ferma ? `La cartella dei lavori non risponde: l'elenco è fermo ${s.letto ? `a ${quando(s.letto)}` : 'all\'ultima lettura'}.`
    : s.inLettura ? `Rileggo la cartella…` : s.troppi ? 'La cartella dei lavori è molto grande: non l\'ho letta tutta.' : ''
  return `${stato ? `<p class="lv-lavori__s${s.ferma || s.troppi ? ' is-avviso' : ''}" role="status">${esc(stato)}</p>` : ''}
    ${n ? `<ul class="lv-recenti">${xx.slice(0, MAX_RIGHE).map(riga).join('')}</ul>` : '<p class="lv-lavori__s">Nessun lavoro con questi filtri.</p>'}
    ${n > MAX_RIGHE ? `<p class="lv-lavori__s">Altri ${n - MAX_RIGHE}: scrivi una parola per trovarli.</p>` : ''}`
}

export function elencoStudioHtml(s: ElencoStudio): string {
  const f = s.filtri
  const scelta = (che: string, val: string, voci: [string, string][], etichetta: string): string =>
    `<select class="ehb-select" data-k="elenco:${che}" aria-label="${etichetta}" onchange="lvLavoriCerca('${che}',this.value)">${voci.map(([v, t]) => `<option value="${v}"${v === val ? ' selected' : ''}>${t}</option>`).join('')}</select>`
  return `
          <div class="lv-lavori__f">
            <input class="ehb-input" type="search" data-k="elenco:testo" value="${esc(f.testo)}" placeholder="Cerca fra i lavori" aria-label="Cerca fra i lavori: oggetto, committente, comune, codice" oninput="lvLavoriCerca('testo',this.value)">
            ${scelta('stato', f.stato, [['corso', 'In corso'], ['chiusi', 'Chiusi'], ['tutti', 'Tutti']], 'In corso o chiusi')}
            ${scelta('natura', f.natura, [['tutti', 'Pubblici e privati'], ['pubblici', 'Pubblici'], ['privati', 'Privati']], 'Pubblici o privati')}
          </div>
          <div class="lv-lavori" id="lv-elenco">${righeElenco(s)}</div>`
}
