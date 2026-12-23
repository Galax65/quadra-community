/**
 * LA PAGINA DEL CRONOPROGRAMMA — sezione COMPUTO della sidebar, dopo «Categorie
 * e WBS». In alto i parametri (da quale revisione, come si raggruppa, inizio,
 * costo orario, calendario), poi le fasi in tabella e il diagramma di Gantt, in
 * fondo il riepilogo che serve al PSC e al contratto. Il calcolo è in
 * src/shared/lavoro/cronoprogramma.ts; qui solo HTML. Ogni campo salva da solo
 * (comandi lvCr… in comandi-crono.ts). Modulo PURO.
 */
import { testataHtml, titoloRiquadro } from '../../shared/griglia'
import { renderDocPage } from '../../shared/doc/doc'
import { nomeConSigla, CRONO_DI_ALTRA_FASE, costoOrarioCrono, datiContabilita, sigla, uominiGiorno, type Cronoprogramma, type EsitoCrono, type Lavoro, type Revisione, type RigaCrono } from '../../shared/lavoro'

type CostoOrario = ReturnType<typeof costoOrarioCrono>
import { eur, fmt } from './schermata'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
/**
 * Un argomento stringa per un comando JS (i nomi delle categorie hanno apostrofi).
 * Solo la codifica JS: l'attributo intero passa poi da esc() una volta sola —
 * codificarlo due volte lasciava «&#39;» nel codice, e i campi non salvavano.
 */
const q = (s: string): string => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const num = (n: number | null | undefined): string => (n == null ? '' : String(n).replace('.', ','))

const nomeRev = (r: Revisione): string =>
  (r.tipo === 'contratto' ? `Contratto ${sigla(r.numero)}` : nomeConSigla(r))

const campo = (etichetta: string, controllo: string, stretto?: string): string =>
  `<label class="dg-f"${stretto ? ` style="flex:0 0 ${stretto}"` : ''}><span>${esc(etichetta)}</span>${controllo}</label>`
const input = (chiave: string, valore: string, extra = ''): string =>
  `<input class="ehb-input" data-k="cr:${chiave}" value="${esc(valore)}" onchange="lvCrSet('${chiave}',this.value)" ${extra}>`

/** I parametri del calcolo: si scrivono una volta. */
function parametri(l: Lavoro, c: Cronoprogramma, r: Revisione | null, costo: CostoOrario): string {
  const revs = [...l.revisioni].sort((a, b) => a.ordine - b.ordine)
  const scelte = revs.map((x) => `<option value="${esc(x.id)}"${x.id === r?.id ? ' selected' : ''}>${esc(nomeRev(x))}</option>`).join('')
  const raggr = `<select class="ehb-input" onchange="lvCrRaggruppa(this.value)">${[['categorie', 1, 'Categorie, primo livello'], ['categorie', 2, 'Categorie, secondo livello'], ['categorie', 3, 'Categorie, terzo livello'], ['wbs', 1, 'WBS, primo livello'], ['wbs', 2, 'WBS, secondo livello'], ['wbs', 3, 'WBS, terzo livello']]
    .map(([m, n, t]) => `<option value="${m}:${n}"${c.raggruppa === m && c.livello === n ? ' selected' : ''}>${t}</option>`).join('')}</select>`
  const chiusure = c.chiusure.map((x) => `${x.data}${x.descrizione ? ` ${x.descrizione}` : ''}`).join('\n')
  return `<div class="dg-colonne">
    <section class="dg-sez">
      <h2>Fasi dal computo</h2>
      <p class="dg-nota">Ogni gruppo del computo è una fase: importo e incidenza della manodopera vengono dalle voci. Una fase si divide nelle sue sottocategorie con ⊞, e si riunisce con ⊟. Le voci di sicurezza non sono una lavorazione: stanno nel riepilogo per il PSC. Le fasi scritte a mano (allestimento, pulizie, collaudi) si aggiungono in fondo.</p>
      <div class="dg-righe">
        ${campo('Computo delle lavorazioni', `<select class="ehb-input" onchange="lvCrSet('revisione',this.value)" title="Il computo dei soli costi della sicurezza non fa fasi: quelli si scelgono nel riepilogo per il PSC">${scelte}</select>`)}
        ${campo('Fasi per', raggr)}
      </div>
    </section>
    <section class="dg-sez">
      <h2>Squadre e manodopera</h2>
      <p class="dg-nota">Durata = importo × incidenza della manodopera ÷ (costo orario × ore × addetti), per eccesso. ${notaCosto(costo)}</p>
      <div class="dg-righe">
        ${campo('Costo orario (€/h)', input('costoOrario', num(c.costoOrario), `inputmode="decimal" placeholder="${costo.stima ? num(costo.stima.valore) : 'da scrivere'}"${costo.stima ? ` title="${esc(`Media di: ${costo.stima.voci.join(' · ')}`)}"` : ''}`), '140px')}
        ${campo('Ore al giorno', input('oreGiorno', num(c.oreGiorno), 'inputmode="numeric"'), '110px')}
        ${campo('Addetti per squadra', input('squadraTipo', num(c.squadraTipo), 'inputmode="numeric"'), '140px')}
        ${campo('Giorni sfavorevoli all\'anno', input('giorniSfavorevoli', num(c.giorniSfavorevoli), 'inputmode="numeric" placeholder="0" title="Andamento stagionale sfavorevole: allunga le durate calcolate di 1 + giorni ÷ giorni lavorativi dell\'anno"'), '160px')}
        ${campo('Imprese esecutrici previste', input('imprese', num(c.imprese), 'inputmode="numeric" placeholder="dalle fasi"'), '170px')}
      </div>
    </section>
    <section class="dg-sez">
      <h2>Calendario</h2>
      <p class="dg-nota">Si salta la domenica, il sabato se non si lavora, le feste nazionali (lunedì dell'Angelo compreso) e i giorni di chiusura scritti qui.</p>
      <div class="dg-righe">
        ${campo('Inizio presunto dei lavori', input('inizio', c.inizio || '', 'placeholder="gg/mm/aaaa"'), '170px')}
        <label class="dg-f dg-f--spunta" style="flex:0 1 auto"><input type="checkbox"${c.sabato ? ' checked' : ''} onchange="lvCrSet('sabato',this.checked?'1':'')"><span>Si lavora anche il sabato</span></label>
        <label class="dg-f dg-f--largo"><span>Chiusure del cantiere (una per riga: gg/mm/aaaa e il motivo)</span><textarea class="ehb-input" rows="2" onchange="lvCrSet('chiusure',this.value)" placeholder="14/08/2026 ferie">${esc(chiusure)}</textarea></label>
      </div>
    </section>
  </div>`
}

/** Da dove viene il costo orario: scritto, stimato (e da cosa), o da scrivere. */
function notaCosto(costo: CostoOrario): string {
  if (costo.scritto) return `Il costo orario è quello scritto${costo.stima ? ` (la media degli operai ${esc(costo.stima.fonte)} sarebbe ${num(costo.stima.valore)} €/h: svuota la casella per usarla)` : ''}.`
  if (costo.stima) return `Il costo orario è la media di ${costo.stima.voci.length} operai a ora ${esc(costo.stima.fonte)}: <b>${num(costo.stima.valore)} €/h</b>. Scrivine un altro per cambiarlo.`
  return 'Il costo orario è la media degli operai a ora delle analisi, dell\'elenco prezzi o dei prezzari del lavoro: qui non ce ne sono, va scritto.'
}

/** Le fasi: una riga ciascuna, i campi che si possono cambiare scritti in riga. */
function tabella(e: EsitoCrono, c: Cronoprogramma): string {
  const righe = e.righe.map((x, i) => {
    const id = x.fase.id
    const set = (k: string): string => `lvCrFase(${q(id)},'${k}',this.value)`
    const dopo = `<select onchange="${esc(set('dopo'))}">
        <option value="~"${x.fase.dopo === undefined ? ' selected' : ''}>${i ? 'la precedente' : '—'}</option>
        <option value=""${x.fase.dopo === '' ? ' selected' : ''}>dall'inizio</option>
        ${e.righe.filter((y) => y.fase.id !== id).map((y) => `<option value="${esc(y.fase.id)}"${x.fase.dopo === y.fase.id ? ' selected' : ''}>${y.n}. ${esc(y.titolo)}</option>`).join('')}
      </select>`
    const libera = !x.fase.gruppo
    const divisa = x.padre ? ` lv-crono__sotto lv-crono__sotto--${Math.min(3, x.livello - c.livello)}` : ''
    return `<tr class="${x.avviso ? 'is-avviso' : ''}${divisa}">
      <td class="lv-ct-n">${x.n}</td>
      <td><input value="${esc(x.titolo)}" onchange="${esc(set('titolo'))}" title="${esc(x.fase.gruppo ? `dal computo: ${x.fase.gruppo}` : 'fase scritta a mano')}">${x.avviso ? `<span class="lv-crono__avviso">${esc(x.avviso)}</span>` : ''}</td>
      <td><input value="${esc(x.fase.impresa || '')}" onchange="${esc(set('impresa'))}" placeholder="affidataria"></td>
      <td class="lv-ct-n">${libera ? '' : fmt(x.importo)}</td>
      <td class="lv-ct-n"><input class="${x.fase.incidenza == null && x.incidenza != null ? 'lv-crono__dal-computo' : ''}" title="${x.fase.incidenza == null && x.incidenza != null ? 'Dalle voci del computo: scrivine un\'altra per cambiarla' : ''}" value="${num(x.fase.incidenza)}" onchange="${esc(set('incidenza'))}" placeholder="${x.incidenza != null && x.fase.incidenza == null ? num(x.incidenza) : (libera ? '' : '—')}" inputmode="decimal"></td>
      <td class="lv-ct-n"><input value="${num(x.fase.squadra)}" onchange="${esc(set('squadra'))}" placeholder="${c.squadraTipo}" inputmode="numeric"></td>
      <td class="lv-ct-n">${x.durataCalcolata ?? '—'}</td>
      <td class="lv-ct-n"><input value="${num(x.fase.durataImposta)}" onchange="${esc(set('durataImposta'))}" inputmode="numeric"></td>
      <td>${dopo}</td>
      <td class="lv-ct-n"><input value="${num(x.fase.sfasamento)}" onchange="${esc(set('sfasamento'))}" placeholder="0" inputmode="numeric"></td>
      <td>${esc(x.inizio || (x.da != null ? `g. ${x.da + 1}` : '—'))}</td>
      <td>${esc(x.fine || (x.a != null ? `g. ${x.a + 1}` : '—'))}</td>
      <td class="lv-ct-n">${x.uominiGiorno || ''}</td>
      <td class="lv-crono__az">
        <button class="ehb-icon-btn" title="Su" onclick="${esc(`lvCrSposta(${q(id)},-1)`)}"${i ? '' : ' disabled'}>↑</button>
        <button class="ehb-icon-btn" title="Giù" onclick="${esc(`lvCrSposta(${q(id)},1)`)}"${i < e.righe.length - 1 ? '' : ' disabled'}>↓</button>
        ${x.sotto && !x.orfana ? `<button class="ehb-icon-btn" title="${esc(`Dividi nelle sue ${x.sotto} sottocategorie: una fase ciascuna`)}" onclick="${esc(`lvCrDettaglia(${q(x.fase.gruppo!)})`)}">⊞</button>` : ''}
        ${x.padre && !x.orfana ? `<button class="ehb-icon-btn" title="${esc(`Riunisci in una fase sola: ${x.padre}`)}" onclick="${esc(`lvCrRiunisci(${q(x.padre)})`)}">⊟</button>` : ''}
        ${libera || x.orfana ? `<button class="ehb-icon-btn ehb-icon-btn--danger" title="Togli la fase" onclick="${esc(`lvCrTogli(${q(id)})`)}">✕</button>` : ''}
      </td>
    </tr>`
  }).join('')
  return `<div class="lv-crono__scorre"><table class="lv-ct-tab lv-crono__tab">
    <thead><tr><th class="lv-ct-n">N.</th><th>Fase</th><th>Impresa</th><th class="lv-ct-n">Importo €</th><th class="lv-ct-n">Manod. %</th><th class="lv-ct-n">Addetti</th><th class="lv-ct-n">Giorni calc.</th><th class="lv-ct-n">Giorni imposti</th><th>Dopo</th><th class="lv-ct-n">Sfas.</th><th>Inizio</th><th>Fine</th><th class="lv-ct-n">U-g</th><th></th></tr></thead>
    <tbody>${righe}</tbody>
  </table></div>`
}

/**
 * Il diagramma di Gantt: una barra per fase, in giorni lavorativi dal primo
 * all'ultimo. Le stesse proporzioni a video e in stampa: cambia solo lo stile.
 */
export function ganttHtml(e: EsitoCrono, classe = 'lv-gantt'): string {
  const fatte = e.righe.filter((r) => r.da != null && r.a != null)
  if (!fatte.length) return ''
  const primo = Math.min(...fatte.map((r) => r.da!)), ultimo = Math.max(...fatte.map((r) => r.a!))
  const span = ultimo - primo + 1
  const pc = (n: number): string => `${((n / span) * 100).toFixed(3)}%`
  // una tacca ogni settimana lavorativa circa, non più di 20
  const passo = Math.max(5, Math.ceil(span / 20 / 5) * 5)
  const tacche: string[] = []
  for (let g = 0; g < span; g += passo) {
    const d = e.date?.[g]
    const etichetta = d ? d.slice(0, 5) : `g. ${g + 1}`
    tacche.push(`<span class="${classe}__tacca" style="left:${pc(g)}">${esc(etichetta)}</span>`)
  }
  const barra = (r: RigaCrono): string => r.da == null || r.a == null
    ? `<div class="${classe}__riga"><span class="${classe}__nome">${r.n}. ${esc(r.titolo)}</span><span class="${classe}__pista"></span></div>`
    : `<div class="${classe}__riga"><span class="${classe}__nome" title="${esc(r.titolo)}">${r.n}. ${esc(r.titolo)}</span><span class="${classe}__pista"><span class="${classe}__barra" style="left:${pc(r.da - primo)};width:${pc(r.a - r.da + 1)}" title="${esc(`${r.inizio || `g. ${r.da + 1}`} → ${r.fine || `g. ${r.a + 1}`} · ${r.durata} gg · ${r.squadra} addetti`)}">${r.durata}</span></span></div>`
  return `<div class="${classe}">
    <div class="${classe}__riga ${classe}__testa"><span class="${classe}__nome">giorni lavorativi</span><span class="${classe}__pista">${tacche.join('')}</span></div>
    ${e.righe.map(barra).join('')}
  </div>`
}

/** Le righe del riepilogo: le stesse a video e in stampa. */
export function riepilogoCrono(l: Lavoro, e: EsitoCrono): [string, string][] {
  const utili = datiContabilita(l).giorniUtili
  const ug = uominiGiorno(l, e)
  return [
    ['Importo dei lavori nelle fasi (senza la sicurezza)', eur(e.importoTotale)],
    ['Costo della manodopera', eur(e.mdoTotale)],
    ['Inizio presunto', e.inizio || 'da scrivere nei parametri'],
    ['Fine presunta', e.fine || (e.giorniLavorativi ? `dopo ${e.giorniLavorativi} giorni lavorativi` : '—')],
    ['Giorni lavorativi', String(e.giorniLavorativi || '—')],
    ['Durata in giorni naturali e consecutivi', e.giorniNaturali != null ? String(e.giorniNaturali) : '—'],
    ...(utili ? [['Giorni utili scritti nel contratto', String(utili)] as [string, string]] : []),
    ...(e.coefficiente > 1 ? [['Maggiorazione stagionale delle durate calcolate', `× ${e.coefficiente.toFixed(3).replace('.', ',')}`] as [string, string]] : []),
    ['Entità presunta del cantiere (uomini-giorno)', `${ug.adottata} · durate × addetti ${e.uominiGiorno}${e.uominiGiornoComputo != null ? `, dal costo della manodopera ${e.uominiGiornoComputo}` : ''}`],
    ['Numero massimo presunto di addetti contemporanei', String(e.maxAddetti || '—')],
    ['Notifica preliminare (art. 99 D.Lgs. 81/2008)', `${ug.notifica.serve ? 'necessaria' : 'non necessaria'}: ${ug.notifica.perche}`],
  ]
}

export function paginaCrono(l: Lavoro, c: Cronoprogramma, r: Revisione | null, e: EsitoCrono | null, costo: CostoOrario = costoOrarioCrono(l, c), proposte = ''): string {
  const testata = testataHtml({
    titolo: 'Cronoprogramma',
    sottotitolo: r ? `dal computo ${nomeRev(r)} · si salva da solo` : 'serve un computo',
    pastiglie: [{ testo: 'computo', tono: 'fase' }],
    azioni: [r && e && { etichetta: 'Riepilogo per il PSC →', onclick: "lvApri('pagina:psc')", titolo: 'Sezioni 12 e 13 del PSC: entità del cantiere, uomini-giorno, costi della sicurezza per voce dell\'All. XV' }],
    ...(e ? { stampa: { onclick: 'lvCrStampa()', titolo: 'Il cronoprogramma con il diagramma di Gantt e il riepilogo per il PSC' } } : {}),
  })
  if (!r || !e) {
    return `<section class="lv-page lv-dati">${testata}<div class="lv-body lv-dati__corpo"><p class="lv-nota">Il cronoprogramma si fa dal computo: prima crea o importa un computo, poi le fasi vengono da sole dalle sue categorie.</p></div></section>`
  }
  const utili = datiContabilita(l).giorniUtili
  const riporta = e.giorniNaturali && e.giorniNaturali !== utili
    ? `<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCrRiportaGiorni()" title="Scrive ${e.giorniNaturali} nei giorni utili di «Contratto, tempi e pagamenti»">→ Usa ${e.giorniNaturali} come giorni utili</button>` : ''
  return `<section class="lv-page lv-dati">
    ${testata}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo">${proposte}
      ${parametri(l, c, r, costo)}
      <section class="dg-sez">
        ${titoloRiquadro('Fasi', '<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCrNuova()" title="Una fase che non viene dal computo: allestimento del cantiere, pulizie, collaudi">＋ Fase a mano</button>')}
        ${costo.valore == null ? '<p class="dg-nota"><b>Scrivi il costo orario della manodopera</b> (in «Squadre e manodopera»): nelle analisi, nell\'elenco prezzi e nei prezzari del lavoro non c\'è un operaio a ora da cui ricavarlo, e senza le durate delle fasi del computo non si calcolano (si possono sempre imporre a mano).</p>' : ''}
        ${tabella(e, c)}
      </section>
      <section class="dg-sez">
        <h2>Diagramma di Gantt</h2>
        ${ganttHtml(e) || '<p class="dg-nota">Le barre compaiono quando le fasi hanno una durata.</p>'}
      </section>
      <section class="dg-sez">
        ${titoloRiquadro('Riepilogo per il PSC e il contratto', riporta)}
        <table class="lv-ct-tab lv-crono__riep"><tbody>${riepilogoCrono(l, e).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
      </section>
    </div>
  </section>`
}

/* ── La stampa ────────────────────────────────────────────────────────── */

/**
 * Lo stile del cronoprogramma sul foglio: due pagine A4 orizzontali. Nella prima
 * la tabella delle fasi con gli importi; nella seconda il Gantt, il riepilogo e
 * la nota. Con tante fasi le righe si stringono (--f1 e --p1 la tabella, --rg e --fg il Gantt)
 * perché ciascuna parte resti sulla sua pagina.
 */
const CSS_STAMPA = `
  @page { size: A4 landscape; }
  .cr-p1 .dtable { font-size: var(--f1); line-height: 1.2; }
  .cr-p1 .dtable tbody td { padding-top: var(--p1); padding-bottom: var(--p1); }
  .cr-p1 .dtable .sub { font-size: .85em; }
  .cr-p2 { break-before: page; page-break-before: always; }
  .cr-p2 h2 { font: 600 3.2mm/1.2 var(--sans); margin: 0 0 2mm; }
  .cr-gantt { margin: 0 0 4mm; font: 400 var(--fg)/1.15 var(--sans); }
  .cr-gantt__riga { display: flex; align-items: center; border-bottom: .2mm solid var(--line); min-height: var(--rg); break-inside: avoid; }
  .cr-gantt__testa { border-bottom: .4mm solid var(--accent); color: var(--ink-faint); min-height: 5mm; }
  .cr-gantt__nome { flex: 0 0 62mm; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-right: 2mm; }
  .cr-gantt__pista { position: relative; flex: 1; height: var(--rg); }
  .cr-gantt__barra { position: absolute; top: calc(var(--rg) * .17); height: calc(var(--rg) * .66); background: var(--accent); color: var(--on-accent); font-size: calc(var(--rg) * .48); line-height: calc(var(--rg) * .66); text-align: center; overflow: hidden; border-radius: .6mm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .cr-gantt__testa .cr-gantt__pista { height: 5mm; }
  .cr-gantt__tacca { position: absolute; top: 1mm; font-size: 2.2mm; border-left: .2mm solid var(--line-strong); padding-left: .6mm; }
  .dtable.cr-riep { font-size: 2.6mm; line-height: 1.2; }
  .dtable.cr-riep th, .dtable.cr-riep td { padding: .9mm 2mm; border-bottom: .2mm solid var(--line); vertical-align: top; }
  .dtable.cr-riep th { width: 24%; text-align: left; font-weight: 400; color: var(--ink-soft); }
  .dtable.cr-riep td { width: 26%; }
  .cr-p2 .note { margin-top: 2mm; font-size: 2.4mm; }
`

const mm = (x: number): string => `${x.toFixed(2)}mm`

/**
 * Le misure delle righe, dal numero di fasi. Spazio utile di un A4 orizzontale
 * (210 mm, meno margini, carta intestata e cartiglio), detto con prudenza: nella
 * prima pagina ~115 mm per le righe sotto la testata; nella seconda ~85 mm per
 * il Gantt, dopo il riepilogo su due colonne e la nota.
 */
export function misureStampaCrono(n: number): { r1: number; f1: number; p1: number; rg: number; fg: number; compatta: boolean } {
  const k = Math.max(1, n)
  const r1 = Math.min(8, Math.max(3.4, 115 / k))
  const f1 = Math.min(3, Math.max(2.2, r1 * 0.45))
  const p1 = Math.max(0.3, Math.min(2, (r1 - f1 * 1.2) / 2))
  const rg = Math.min(4.6, Math.max(2.6, 85 / (k + 1)))
  const fg = Math.min(2.6, Math.max(1.9, rg * 0.6))
  return { r1, f1, p1, rg, fg, compatta: r1 < 6 }
}

/** Il riepilogo su due colonne (chiave, valore, chiave, valore): i valori lunghi a tutta riga. */
function riepilogoADueColonne(righe: [string, string][]): string {
  const out: string[] = []
  let attesa: [string, string] | null = null
  const cella = ([k, v]: [string, string]): string => `<th>${esc(k)}</th><td>${esc(v)}</td>`
  const svuota = (): void => { if (attesa) { out.push(`<tr><th>${esc(attesa[0])}</th><td colspan="3">${esc(attesa[1])}</td></tr>`); attesa = null } }
  for (const r of righe) {
    if (r[1].length > 40) { svuota(); out.push(`<tr><th>${esc(r[0])}</th><td colspan="3">${esc(r[1])}</td></tr>`); continue }
    if (attesa) { out.push(`<tr>${cella(attesa)}${cella(r)}</tr>`); attesa = null } else attesa = r
  }
  svuota()
  return `<table class="dtable cr-riep"><tbody>${out.join('')}</tbody></table>`
}

/** Il cronoprogramma da stampare: in prima pagina le fasi con gli importi; in seconda il Gantt e il riepilogo. */
export function cronoHTML(l: Lavoro, e: EsitoCrono, r: Revisione | null, oggi: string, altraFase = false): string {
  const dg = l.dati
  const m = misureStampaCrono(e.righe.length)
  const righe = e.righe.map((x) => `<tr>
      <td class="num">${x.n}</td><td>${esc(x.titolo)}${x.fase.impresa ? (m.compatta ? ` <span class="sub" style="display:inline">· ${esc(x.fase.impresa)}</span>` : `<span class="sub">${esc(x.fase.impresa)}</span>`) : ''}</td>
      <td class="num">${x.fase.gruppo ? fmt(x.importo) : ''}</td><td class="num">${x.incidenza != null ? num(x.incidenza) : ''}</td>
      <td class="num">${x.squadra}</td><td class="num">${x.durata ?? '—'}</td>
      <td class="num">${x.dopoN ?? '—'}${x.fase.sfasamento ? ` (${x.fase.sfasamento > 0 ? '+' : ''}${x.fase.sfasamento})` : ''}</td>
      <td style="white-space:nowrap">${esc(x.inizio || (x.da != null ? `g. ${x.da + 1}` : '—'))}</td><td style="white-space:nowrap">${esc(x.fine || (x.a != null ? `g. ${x.a + 1}` : '—'))}</td>
      <td class="num">${x.uominiGiorno || ''}</td>
    </tr>`).join('')
  const c = l.cronoprogramma
  const costo = costoOrarioCrono(l).valore
  const body = `<style>${CSS_STAMPA}</style>${altraFase ? `<p class="prose"><span class="bt-todo">da completare</span>: ${CRONO_DI_ALTRA_FASE}.</p>` : ''}
    <div class="cr-p1" style="--f1:${mm(m.f1)};--p1:${mm(m.p1)}">
      <table class="dtable">
        <thead><tr><th class="num">N.</th><th>Fase di lavoro</th><th class="num">Importo €</th><th class="num">Manod. %</th><th class="num">Addetti</th><th class="num">Giorni lav.</th><th class="num">Dopo</th><th>Inizio</th><th>Fine</th><th class="num">U-g</th></tr></thead>
        <tbody>${righe}</tbody>
      </table>
    </div>${altraFase ? '' : `
    <div class="cr-p2" style="--rg:${mm(m.rg)};--fg:${mm(m.fg)}">
      <h2>Diagramma di Gantt</h2>
      ${ganttHtml(e, 'cr-gantt')}
      ${riepilogoADueColonne(riepilogoCrono(l, e))}
      <p class="note">Durate in giorni lavorativi: importo della fase × incidenza della manodopera ÷ (costo orario${costo ? ` di ${num(costo)} €` : ''} × ${c?.oreGiorno ?? 8} ore × addetti), arrotondate per eccesso, salvo quelle imposte. Sono esclusi le domeniche${c?.sabato ? '' : ', i sabati'}, le feste nazionali${c?.chiusure.length ? ' e i giorni di chiusura del cantiere' : ''}.</p>
    </div>`}`
  return renderDocPage({
    tool: 'computo', brand: 'none',
    kicker: [dg.committente, dg.comune].filter(Boolean).join(' · ') || 'Cronoprogramma',
    title: 'Cronoprogramma dei lavori',
    sub: String(dg.oggetto || ''),
    headMeta: [
      ...(r ? [{ k: 'Computo', v: nomeRev(r) }] : []),
      ...(dg.cup ? [{ k: 'CUP', v: String(dg.cup) }] : []),
      { k: 'Data', v: String(dg.data || oggi) },
    ],
    bodyHTML: body,
    footer: { fields: [{ k: 'Progettista', v: String(dg.progettista || '') }], disc: '', page: 'Cronoprogramma' },
    docTitle: `Cronoprogramma — ${dg.oggetto || 'Lavori'}`,
  })
}
