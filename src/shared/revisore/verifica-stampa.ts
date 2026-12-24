/**
 * LE STAMPE DEL REVISORE: «Verifica interna del progetto» (esiti, note e data, per gli atti dello
 * studio) e il confronto fra due revisioni. La verifica dice sempre di essere un controllo interno,
 * che non sostituisce quella prevista dal Codice, e che cosa non ha guardato. La usano Lavoro e
 * Documenti, che ci aggiunge i suoi esiti. Modulo PURO.
 */
import { renderDocPage } from '../doc/doc'
import { eur, num } from '../format'
import type { AreaControllo } from '../lavoro/controlli'
import { sigla, type Lavoro, type Revisione } from '../lavoro/modello'
import type { ConfrontoRevisioni, LatoVoce, VoceConfrontata } from './confronto-revisioni'
import type { LivelloRegola } from './regole'
import { inBreve, SEGNO } from './riepilogo'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
const maiuscola = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

export const CHE_COSA_E = 'È un controllo interno dello studio, fatto dal programma sui dati del lavoro. Non è la verifica della progettazione prevista dal Codice dei contratti pubblici e non la sostituisce. Un esito senza rilievi non garantisce che il progetto sia corretto.'

/** Un esito da stampare: viene dai controlli del lavoro o dalla verifica dei documenti. */
export interface EsitoStampa { livello: LivelloRegola; area: string; testo: string; come?: string; nota?: string; data?: string }
export interface DatiVerifica {
  aperti: EsitoStampa[]
  chiusi: EsitoStampa[]
  /** Che cosa non si è controllato, una frase per cosa. */
  nonGuardato: string[]
  /** Le aree guardate, anche quelle senza rilievi. */
  aree: readonly string[]
  /** «Esecutivo», se la verifica è di una fase. */
  fase?: string
}
export const AREE_LAVORO: readonly AreaControllo[] = ['dati', 'contratto', 'computo', 'tavole', 'analisi', 'quadro economico', 'cronoprogramma', 'contabilità', 'documenti', 'proposte']

/** Che cosa i controlli di Lavoro non guardano, detto in chiaro. */
export function nonGuardatoDalLavoro(l: Lavoro, conPrezzario: boolean): string[] {
  const chiuse = l.revisioni.filter((r) => r.stato === 'chiusa').length, aperte = l.revisioni.length - chiuse
  return [
    ...(conPrezzario ? [] : ['I prezzi non sono stati confrontati col prezzario del lavoro: non è su questo computer, o il lavoro non dice quale usa.']),
    ...(aperte && chiuse ? ['Le voci delle revisioni consegnate: si guardano quelle della revisione aperta.'] : []),
    'Il contenuto dei disegni, i calcoli, la rispondenza alle norme e la scelta delle soluzioni: restano al tecnico.',
  ]
}

const tabella = (larghezze: number[], teste: string[], righe: string, numeriche: number[] = []): string =>
  `<table class="dtable"><colgroup>${larghezze.map((w) => `<col style="width:${w}%">`).join('')}</colgroup><thead><tr>${teste.map((t, i) => `<th${numeriche.includes(i) ? ' class="num"' : ''}>${t}</th>`).join('')}</tr></thead><tbody>${righe}</tbody></table>`

export function verificaInternaHTML(l: Lavoro, d: DatiVerifica, oggi: string): string {
  const dg = l.dati, n = (xx: EsitoStampa[], area: string, liv?: LivelloRegola): number => xx.filter((x) => x.area === area && (!liv || x.livello === liv)).length
  const cella = (x: number): string => `<td class="num">${x || '–'}</td>`
  const gruppo = (liv: LivelloRegola): string => {
    const xx = d.aperti.filter((x) => x.livello === liv); if (!xx.length) return ''
    return `<h2>${SEGNO[liv].titolo} (${xx.length})</h2>${tabella([18, 48, 34], ['Area', 'Che cosa', 'Come si corregge'], xx.map((x) => `<tr><td>${esc(maiuscola(x.area))}</td><td>${esc(x.testo)}</td><td>${esc(x.come ?? '')}</td></tr>`).join(''))}`
  }
  const body = `
    <p class="prose"><b>${CHE_COSA_E}</b></p>
    <h2>Esito</h2>
    <p class="prose">${d.aperti.length ? `Punti aperti: ${esc(inBreve(d.aperti, true))}.` : 'Nessun punto aperto.'}${d.chiusi.length ? ` Chiusi con una nota: ${d.chiusi.length}.` : ''}</p>
    ${tabella([32, 17, 17, 17, 17], ['Area', 'Da correggere', 'Da guardare', 'Promemoria', 'Chiusi con nota'], d.aree.map((a) => `<tr><td>${esc(maiuscola(a))}</td>${cella(n(d.aperti, a, 'errore'))}${cella(n(d.aperti, a, 'avviso'))}${cella(n(d.aperti, a, 'nota'))}${cella(n(d.chiusi, a))}</tr>`).join(''), [1, 2, 3, 4])}
    ${gruppo('errore')}${gruppo('avviso')}${gruppo('nota')}
    ${d.chiusi.length ? `<h2>Chiusi con una nota (${d.chiusi.length})</h2>${tabella([16, 40, 30, 14], ['Area', 'Che cosa', 'Nota del tecnico', 'Data'], d.chiusi.map((x) => `<tr><td>${esc(maiuscola(x.area))}</td><td>${esc(x.testo)}</td><td>${esc(x.nota)}</td><td>${esc(x.data ?? '')}</td></tr>`).join(''))}` : ''}
    ${d.nonGuardato.length ? `<h2>Che cosa non è stato controllato</h2><ul class="excl">${d.nonGuardato.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`
  return renderDocPage({
    tool: 'computo', brand: 'none',
    kicker: esc([dg.committente, dg.comune].filter(Boolean).join(' · ') || 'Atti dello studio'),
    title: 'Verifica interna del progetto', sub: esc(dg.oggetto),
    headMeta: [...(d.fase ? [{ k: 'Fase', v: esc(d.fase) }] : []), { k: 'Data', v: esc(oggi) }],
    bodyHTML: body,
    footer: { fields: [{ k: 'Data', v: esc(oggi) }, { k: 'Il tecnico', v: esc(dg.progettista) }], disc: 'Controllo interno dello studio: non sostituisce la verifica prevista dal Codice.', page: 'Verifica interna' },
    docTitle: `Verifica interna del progetto — ${esc(dg.oggetto || 'Lavori')}`,
  })
}

/* ── il confronto fra due revisioni ──────────────────────────────────────── */

export const TIPO_CAMBIO: Record<VoceConfrontata['tipo'], string> = { nuova: 'Nuova', tolta: 'Tolta', cambiata: 'Cambiata' }
const segno = (n: number): string => (n > 0 ? '+' : n < 0 ? '−' : '')
export const conSegno = (n: number): string => (Math.abs(n) < 0.005 ? eur(0) : `${segno(n)} ${eur(Math.abs(n))}`)
export const nomeRevisione = (r: Revisione): string => `${sigla(r.numero)} · ${r.tipo === 'computo' ? r.fase ?? 'computo' : r.tipo}${r.nome ? ` · ${r.nome}` : ''}`

/** «quantità 10,00 → 12,00 m³; prezzo € 5,00 → € 6,00». */
export function cambioATesto(x: VoceConfrontata): string {
  const euro = (n: number): string => eur(n).replace(' ', '\u00a0') // il simbolo resta col numero
  const quanto = (y: LatoVoce): string => `${num(y.quantita)} ${y.um} a ${euro(y.prezzo)}`
  if (!x.prima || !x.dopo) return quanto((x.dopo ?? x.prima)!)
  const a = x.prima, b = x.dopo
  return x.che.map((c) => (c === 'quantità' ? `quantità ${num(a.quantita)} → ${num(b.quantita)} ${b.um}` : c === 'prezzo' ? `prezzo ${euro(a.prezzo)} → ${euro(b.prezzo)}`
    : c === 'articolo' ? `articolo ${a.codice || 'senza codice'} → ${b.codice || 'senza codice'}` : c === 'unità' ? `unità ${a.um} → ${b.um}`
      : c === 'categoria' ? `categoria ${a.categoria || 'nessuna'} → ${b.categoria || 'nessuna'}` : `${c} cambiat${c === 'descrizione' ? 'a' : 'o'}`)).join('; ')
}

export function confrontoHTML(l: Lavoro, c: ConfrontoRevisioni, oggi: string): string {
  const dg = l.dati, nome = (id: string): string => nomeRevisione(l.revisioni.find((r) => r.id === id)!)
  const riga = (t: string, a: number, b: number): string => `<tr><td>${t}</td><td class="num">${eur(a)}</td><td class="num">${eur(b)}</td><td class="num">${conSegno(b - a)}</td></tr>`
  const body = `
    <p class="prose">Le voci cambiate, dalla differenza più grande. Gli importi sono quelli del computo, prima del ribasso.</p>
    ${tabella([31, 23, 23, 23], ['', esc(nome(c.prima.id)), esc(nome(c.dopo.id)), 'Differenza'], riga('Lavori', c.prima.lavori, c.dopo.lavori) + riga('Costi della sicurezza', c.prima.sicurezza, c.dopo.sicurezza) + riga('<b>Totale</b>', c.prima.totale, c.dopo.totale), [1, 2, 3])}
    <h2>Voci cambiate (${c.righe.length})</h2>
    ${c.righe.length ? tabella([12, 16, 26, 28, 18], ['Che cosa', 'Codice', 'Descrizione', 'Come', 'Effetto'], c.righe.map((x) => { const y = (x.dopo ?? x.prima)!; return `<tr><td>${TIPO_CAMBIO[x.tipo]}</td><td class="code">${esc(y.codice)}</td><td>${esc(y.descrizione)}</td><td>${esc(cambioATesto(x))}</td><td class="num">${conSegno(x.effetto)}</td></tr>` }).join(''), [4]) : '<p class="prose">Nessuna voce è cambiata.</p>'}
    <p class="note">Voci uguali: ${c.uguali}.</p>`
  return renderDocPage({
    tool: 'computo', brand: 'none', kicker: esc([dg.committente, dg.comune].filter(Boolean).join(' · ') || 'Computo metrico'),
    title: 'Confronto fra revisioni', sub: esc(dg.oggetto), headMeta: [{ k: 'Data', v: esc(oggi) }], bodyHTML: body,
    footer: { fields: [{ k: 'Progettista', v: esc(dg.progettista) }], disc: 'Importi del computo, prima del ribasso.', page: 'Confronto fra revisioni' }, docTitle: `Confronto fra revisioni — ${esc(dg.oggetto || 'Lavori')}`,
  })
}
