/**
 * LA PAGINA DELLE MISURE DA PDF (sezione COMPUTO): la tavola aperta col
 * visore (visore-pdf.ts, rimesso in #lv-tav-posto a ogni ridisegno), la barra
 * con tavola, pagina, scala e strumenti, e accanto l'elenco delle misure, con
 * le voci che già le usano. Si spuntano le misure e «Assegna una voce» apre
 * l'elenco prezzi: la voce scelta nasce con una riga di misura per misura.
 *
 * Modulo PURO: riceve lo stato, restituisce HTML (comandi lvTav… in comandi-tavole.ts).
 */
import { testataHtml } from '../../shared/griglia'
import type { Lavoro } from '../../shared/lavoro'
import { DIM, RAPPORTI, fmtNum, perimetroMisura, rapportoDi, scalaDi, testoValore, type MisuraPdf, type Tavola } from '../../shared/tavole/tavole'
import type { Strumento } from './visore-pdf'
import { UNITA_DXF, ingombroMisure } from '../../shared/tavole/dxf'

export interface VistaTavole {
  /** La tavola mostrata (id). */
  tavola: string | null
  pagina: number
  strumento: Strumento
  /** Le misure scelte (id). */
  sel: Set<string>
  /** L'elenco mostra le misure di tutte le pagine, non solo di quella aperta. */
  tutte: boolean
  /** Dopo ogni voce assegnata le spunte si tolgono. */
  togliDopo: boolean
}

export function nuovaVistaTavole(): VistaTavole {
  return { tavola: null, pagina: 1, strumento: 'scegli', sel: new Set(), tutte: false, togliDopo: true }
}

export interface DatiPaginaTavole {
  vista: VistaTavole
  /** Il PDF della tavola mostrata è aperto (su questo computer). */
  caricata: boolean
  /** Il PDF si sta leggendo. */
  inLettura: boolean
  /** id misura → codici delle voci della revisione aperta che la usano. */
  voci: Map<string, string[]>
  /** Dove nascono le voci («computo C2 · esecutivo»), o null se non c'è dove. */
  destinazione: string | null
}

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
const q = (s: string): string => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const bottone = (etichetta: string, onclick: string, titolo = '', stile = 'ghost', extra = ''): string =>
  `<button class="ehb-btn ehb-btn--sm ehb-btn--${stile}" onclick="${esc(onclick)}"${titolo ? ` title="${esc(titolo)}"` : ''}${extra}>${esc(etichetta)}</button>`

function pagina(sottotitolo: string, corpo: string): string {
  return `<section class="lv-page lv-dati">
    ${testataHtml({ titolo: 'Misure da PDF e DXF', sottotitolo, pastiglie: [{ testo: 'computo', tono: 'fase' }] })}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo lv-tav">${corpo}</div>
  </section>`
}

const ICONA: Record<MisuraPdf['tipo'], string> = { lunghezza: '⟋', area: '▱', conteggio: '•' }
const STRUMENTI: [Strumento, string, string][] = [
  ['scegli', '↖ Scegli', 'Scegli le misure col clic (Maiusc o ⌘ per aggiungerne), trascina i vertici per ritoccarle, Canc per toglierle'],
  ['lunghezza', '⟋ Lunghezza', 'Una spezzata: clic sui punti, doppio clic (o Invio) per finire. Maiusc: orizzontale o verticale'],
  ['area', '▱ Area', 'Un poligono: clic sui vertici, clic sul primo (o doppio clic, o Invio) per chiudere'],
  ['conteggio', '• Conteggio', 'Clic su ogni pezzo da contare (porte, pilastri, punti luce…), Invio per finire'],
]

const sottotitoloDi = (l: Lavoro): string => {
  const t = l.tavole ?? []
  const n = t.reduce((s, x) => s + x.misure.length, 0)
  return t.length ? `${t.length} ${t.length === 1 ? 'tavola' : 'tavole'} · ${n} ${n === 1 ? 'misura' : 'misure'}` : 'nessuna tavola aperta'
}

export function paginaTavole(l: Lavoro, d: DatiPaginaTavole): string {
  const tavole = l.tavole ?? []
  const v = d.vista
  const t = tavole.find((x) => x.id === v.tavola) ?? tavole[0]
  if (!t) {
    return pagina(sottotitoloDi(l), `<section class="lv-ct">
      <p class="lv-nota">Si apre una tavola di progetto in PDF, si dà la scala a ogni pagina — il rapporto (1:100) se il PDF è stampato in scala, o la <b>taratura</b> su una quota nota — e ci si disegnano sopra lunghezze, aree e conteggi. Le misure scelte diventano le righe di misura di una voce, ciascuna legata alla sua misura: se la misura si ritocca o la scala cambia, la riga si aggiorna da sola.</p>
      <p class="lv-nota">Il PDF resta su questo computer: il lavoro conserva le misure, il nome e l'impronta del file. Su un altro computer si riapre lo stesso file.</p>
      <p class="lv-nota">Da un <b>DXF</b> le misure si leggono dal disegno: si scelgono i layer, e le polilinee chiuse diventano aree, le linee lunghezze, i blocchi conteggi — con le unità del file, senza scala da dare.</p>
      <div class="lv-bim-fonti">${bottone('⇩ Apri una tavola PDF…', 'lvTavApri()', 'Una tavola di progetto in PDF (meglio vettoriale, esportata dal CAD)', 'accent')}${bottone('⇩ Apri un DXF…', 'lvTavApriDxf()', 'Un disegno CAD esportato in DXF (ASCII): aree, lunghezze e blocchi per layer')}</div>
    </section>`)
  }
  if (t.formato === 'dxf') return paginaDxf(l, t, tavole, d)
  const s = scalaDi(t, v.pagina)
  const pagine = Math.max(1, t.pagine)
  const scelte = [...v.sel].filter((id) => t.misure.some((m) => m.id === id))
  const rapportoScelto = s && RAPPORTI.some((n) => `1:${n}` === s.come) ? s.come : s ? 'tarata' : ''
  const barra = `<div class="lv-tav-barra">
    <select class="lv-bim-filtro" onchange="lvTavScegliTavola(this.value)" aria-label="Tavola" title="La tavola mostrata">
      ${tavole.map((x) => `<option value="${esc(x.id)}"${x.id === t.id ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}
    </select>
    ${bottone('⇩ PDF…', 'lvTavApri()', 'Apri un\'altra tavola PDF')}${bottone('⇩ DXF…', 'lvTavApriDxf()', 'Apri un disegno DXF: le misure si leggono dai layer')}
    ${bottone('✕', `lvTavTogliTavola(${q(t.id)})`, 'Togli questa tavola dal lavoro, con le sue misure')}
    <span class="lv-tav-sep"></span>
    ${bottone('‹', `lvTavPagina(${v.pagina - 1})`, 'Pagina precedente', 'ghost', v.pagina <= 1 ? ' disabled' : '')}
    <span class="lv-tav-pag">pag. ${v.pagina} / ${pagine}</span>
    ${bottone('›', `lvTavPagina(${v.pagina + 1})`, 'Pagina successiva', 'ghost', v.pagina >= pagine ? ' disabled' : '')}
    <span class="lv-tav-sep"></span>
    <select class="lv-bim-filtro${s ? '' : ' is-manca'}" onchange="lvTavScala(this.value)" aria-label="Scala della pagina" title="La scala di questa pagina: il rapporto se il PDF è in scala, o la taratura su una quota nota">
      <option value=""${s ? '' : ' selected'}>Scala: da dare</option>
      ${RAPPORTI.map((n) => `<option value="${n}"${rapportoScelto === `1:${n}` ? ' selected' : ''}>Scala 1:${n}</option>`).join('')}
      ${rapportoScelto === 'tarata' ? `<option value="tarata" selected>Scala ${esc(s!.come)} (≈ 1:${rapportoDi(s!)})</option>` : ''}
    </select>
    ${bottone('⟷ Taratura', 'lvTavStrumento(\'taratura\')', 'Taratura: clic sui due capi di una quota nota, poi se ne scrive la lunghezza vera', v.strumento === 'taratura' ? 'accent-soft' : 'ghost')}
    <span class="lv-bim-spazio"></span>
    <div class="lv-tav-strumenti" role="toolbar" aria-label="Strumenti">
      ${STRUMENTI.map(([id, et, ti]) => `<button class="ehb-btn ehb-btn--sm ehb-btn--ghost${v.strumento === id ? ' is-on' : ''}" aria-pressed="${v.strumento === id}" onclick="lvTavStrumento('${id}')" title="${esc(ti)}">${esc(et)}</button>`).join('')}
    </div>
    <span class="lv-tav-sep"></span>
    ${bottone('−', 'lvTavZoom(0.8)', 'Rimpicciolisci (−)')}${bottone('+', 'lvTavZoom(1.25)', 'Ingrandisci (+)')}${bottone('⤢', 'lvTavZoom(0)', 'Tutta la pagina (0)')}
  </div>`
  const vista = d.caricata
    ? '<div class="lv-tav-posto" id="lv-tav-posto"></div>'
    : `<div class="lv-tav-posto lv-tav-posto--vuoto"><div>
        <p><b>${esc(t.nome)}</b></p>
        <p class="lv-nota">${d.inLettura ? 'Lettura del PDF…' : 'Il PDF non è su questo computer (o non si è ancora aperto): riapri lo stesso file. Le misure ci sono già, e le righe del computo anche.'}</p>
        ${d.inLettura ? '' : bottone('⇩ Riapri il PDF…', `lvTavApri(${q(t.id)})`, 'Scegli lo stesso file: si riconosce dall\'impronta', 'accent')}
      </div></div>`
  return pagina(sottotitoloDi(l), `${barra}
    <div class="lv-tav-corpo">
      ${vista}
      ${elencoMisure(t, d, scelte)}
    </div>
    <p class="lv-nota lv-tav-aiuto">Clic per i punti · doppio clic, Invio o tasto destro per finire · Maiusc: in orizzontale o in verticale · i punti si agganciano ai vertici vicini (Alt: senza) · Esc annulla · ⌫ toglie l'ultimo punto · rotella o due dita: sposta · pizzico o ⌘ + rotella: ingrandisce · spazio + trascina: sposta.</p>`)
}

/* ── La tavola DXF: le misure lette dal disegno, disegnate in SVG ────────── */

function paginaDxf(l: Lavoro, t: Tavola, tavole: Tavola[], d: DatiPaginaTavole): string {
  const v = d.vista
  const upm = Math.round(1 / (t.scale['1']?.mPerPt || 1))
  const scelte = [...v.sel].filter((id) => t.misure.some((m) => m.id === id))
  const barra = `<div class="lv-tav-barra">
    <select class="lv-bim-filtro" onchange="lvTavScegliTavola(this.value)" aria-label="Tavola" title="La tavola mostrata">
      ${tavole.map((x) => `<option value="${esc(x.id)}"${x.id === t.id ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}
    </select>
    ${bottone('⇩ PDF…', 'lvTavApri()', 'Apri una tavola PDF')}${bottone('⇩ DXF…', 'lvTavApriDxf()', 'Apri un altro DXF, o lo stesso per misurare altri layer')}
    ${bottone('✕', `lvTavTogliTavola(${q(t.id)})`, 'Togli questa tavola dal lavoro, con le sue misure')}
    <span class="lv-tav-sep"></span>
    <select class="lv-bim-filtro" onchange="lvTavUnitaDxf(this.value)" aria-label="Unità del disegno" title="Le unità del DXF: cambiandole, le misure e le righe legate si ricalcolano">
      ${UNITA_DXF.map((u) => `<option value="${u.perMetro}"${u.perMetro === upm ? ' selected' : ''}>Disegno in ${esc(u.etichetta)}</option>`).join('')}
    </select>
    <span class="lv-tav-pag">${esc(t.scale['1']?.come ?? '')}</span>
  </div>`
  return pagina(sottotitoloDi(l), `${barra}
    <div class="lv-tav-corpo">
      <div class="lv-tav-posto lv-tav-dxf">${svgDxf(t, v.sel)}</div>
      ${elencoMisure(t, d, scelte)}
    </div>
    <p class="lv-nota lv-tav-aiuto">Le misure vengono dai layer del DXF: si scelgono nell'elenco e «Assegna una voce» le porta nel computo. Per misurare altri layer si riapre lo stesso DXF. In grigio le misure non scelte, in colore quelle scelte.</p>`)
}

/** Le misure della tavola DXF, in un SVG che si adatta al riquadro. */
function svgDxf(t: Tavola, sel: Set<string>): string {
  const b = ingombroMisure(t.misure)
  if (!b) return '<p class="lv-nota">Nessuna misura.</p>'
  const w = Math.max(b.maxX - b.minX, 1), h = Math.max(b.maxY - b.minY, 1)
  const m = Math.max(w, h) * 0.03
  const tratto = Math.max(w, h) / 600
  const pt = (p: [number, number][]): string => p.map(([x, y]) => `${+x.toFixed(2)},${+y.toFixed(2)}`).join(' ')
  const figure = [...t.misure].sort((a, c) => Number(sel.has(a.id)) - Number(sel.has(c.id))).map((x) => {
    const cls = `lv-dxf-${x.tipo}${sel.has(x.id) ? ' is-sel' : ''}`
    const pezzi = [x.punti, ...(x.parti ?? [])]
    const corpo = x.tipo === 'conteggio'
      ? x.punti.map(([px, py]) => `<circle cx="${+px.toFixed(2)}" cy="${+py.toFixed(2)}" r="${tratto * 4}"/>`).join('')
      : pezzi.map((p) => x.tipo === 'area' ? `<polygon points="${pt(p)}"/>` : `<polyline points="${pt(p)}"/>`).join('')
    return `<g class="${cls}" onclick="lvTavSpunta(${q(x.id)},${!sel.has(x.id)})"><title>${esc(x.nome)}</title>${corpo}</g>`
  }).join('')
  return `<svg class="lv-dxf-svg" viewBox="${b.minX - m} ${b.minY - m} ${w + 2 * m} ${h + 2 * m}" preserveAspectRatio="xMidYMid meet" style="--tratto:${tratto}" role="img" aria-label="Le misure del DXF">${figure}</svg>`
}

function elencoMisure(t: Tavola, d: DatiPaginaTavole, scelte: string[]): string {
  const v = d.vista
  const misure = (v.tutte || t.formato === 'dxf' ? [...t.misure].sort((a, b) => a.pagina - b.pagina) : t.misure.filter((m) => m.pagina === v.pagina))
  const righe = misure.map((m) => {
    const voci = d.voci.get(m.id) ?? []
    const per = perimetroMisura(t, m)
    const titolo = `${m.tipo}${per != null ? ` · perimetro ${fmtNum(per)} m` : ''}`
    return `<tr class="${v.sel.has(m.id) ? 'is-sel' : ''}${voci.length ? ' is-voce' : ''}">
      <td><input type="checkbox"${v.sel.has(m.id) ? ' checked' : ''} onchange="lvTavSpunta(${q(m.id)},this.checked)" aria-label="Scegli ${esc(m.nome)}"></td>
      <td class="lv-tav-ic" title="${esc(titolo)}">${ICONA[m.tipo]}</td>
      <td><button type="button" class="lv-tav-nome" onclick="${t.formato === 'dxf' ? `lvTavSpunta(${q(m.id)},${!v.sel.has(m.id)})` : `lvTavMostra(${q(m.id)})`}" ondblclick="lvTavRinomina(${q(m.id)})" title="${t.formato === 'dxf' ? 'Clic: sceglila' : 'Clic: mostrala sulla tavola'} · doppio clic: cambia il nome">${esc(m.nome)}</button>${t.formato !== 'dxf' && (v.tutte || m.pagina !== v.pagina) ? ` <small>p.${m.pagina}</small>` : ''}${m.parti?.length ? ` <small>${m.parti.length + 1} pezzi</small>` : ''}</td>
      <td class="lv-ct-n" title="${esc(titolo)}">${esc(testoValore(t, m))}</td>
      <td>${voci.map((c) => `<button type="button" class="lv-bim-voce" onclick="lvTavVoce(${q(c)},${q(m.id)})" title="${esc(c)}: vai alla voce o togli la misura dalla voce">${esc(c)}</button>`).join('')}</td>
      <td class="lv-tav-az">
        ${m.tipo !== 'conteggio' ? `<button class="ehb-icon-btn${m.detrai ? ' is-on' : ''}" onclick="lvTavDetrai(${q(m.id)})" title="${m.detrai ? 'Si toglie (detrazione): clic per sommarla' : 'Da togliere (vani, cavedi): la riga va col segno meno'}" aria-pressed="${!!m.detrai}">−</button>` : ''}
        <button class="ehb-icon-btn ehb-icon-btn--danger" onclick="lvTavTogli(${q(m.id)})" title="Togli la misura">✕</button>
      </td>
    </tr>`
  }).join('')
  const totali = (['lunghezza', 'area', 'conteggio'] as const).map((tipo) => {
    const scelti = misure.filter((m) => m.tipo === tipo && v.sel.has(m.id))
    if (!scelti.length) return ''
    const uno = scelti.length === 1
    return `${scelti.length} ${tipo === 'conteggio' ? (uno ? 'conteggio' : 'conteggi') : tipo === 'area' ? (uno ? 'area' : 'aree') : (uno ? 'lunghezza' : 'lunghezze')}`
  }).filter(Boolean).join(' · ')
  return `<aside class="lv-tav-elenco">
    <div class="lv-tav-elenco__t">
      <b>Misure</b>
      ${t.formato === 'dxf' ? '' : `<label class="lv-f--spunta lv-tav-tutte"><input type="checkbox"${v.tutte ? ' checked' : ''} onchange="lvTavTutte(this.checked)"> tutte le pagine</label>`}
    </div>
    ${misure.length ? `<div class="lv-tav-scorre"><table class="lv-ct-tab lv-tav-tab">
      <thead><tr><th><input type="checkbox"${misure.length && misure.every((m) => v.sel.has(m.id)) ? ' checked' : ''} onchange="lvTavSpuntaTutte(this.checked)" aria-label="Scegli tutte"></th><th></th><th>Nome</th><th class="lv-ct-n">Valore</th><th>Voci</th><th></th></tr></thead>
      <tbody>${righe}</tbody>
    </table></div>` : `<p class="lv-nota">${v.tutte ? 'Nessuna misura sulla tavola.' : 'Nessuna misura su questa pagina.'} Scegli uno strumento (Lunghezza, Area, Conteggio) e clicca sulla tavola.</p>`}
    <div class="lv-tav-assegna">
      ${scelte.length ? `<span class="lv-tav-scelte">${scelte.length} ${scelte.length === 1 ? 'scelta' : 'scelte'}${totali ? ` (${totali})` : ''}</span>` : ''}
      ${bottone('＋ Assegna una voce…', 'lvTavAssegna()', d.destinazione ? `Si apre l'elenco prezzi: ＋ sull'articolo crea la voce in ${d.destinazione}, una riga di misura per misura` : 'Serve un computo in lavorazione (o una perizia in bozza)', 'accent-soft', scelte.length && d.destinazione ? '' : ' disabled')}
      ${scelte.length ? bottone('Nessuna', 'lvTavNessuna()', 'Togli le spunte') : ''}
      <label class="lv-f--spunta lv-tav-tutte" title="Dopo ogni voce le spunte si tolgono: la voce dopo si dà a una scelta nuova"><input type="checkbox"${v.togliDopo ? ' checked' : ''} onchange="lvTavTogliDopo(this.checked)"> togli le spunte dopo la voce</label>
    </div>
    ${d.destinazione ? `<p class="lv-nota">Le voci nascono in <b>${esc(d.destinazione)}</b>.</p>` : '<p class="lv-nota">Per assegnare le voci serve un computo in lavorazione (o una perizia in bozza).</p>'}
    <p class="lv-nota">Unità: lunghezze in ${DIM.lunghezza}, aree in ${DIM.area}, conteggi in ${DIM.conteggio}. Un muro misurato in pianta diventa m² con l'altezza come correttivo.</p>
  </aside>`
}
