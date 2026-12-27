/**
 * LA PARCELLA DEL CONSULENTE D'UFFICIO, da mostrare (il calcolo è in ctu.ts): gli accertamenti con il
 * minimo e il massimo della tabella, gli aumenti e le riduzioni di legge, le spese, i conti; e la
 * stampa. La testa e l'elenco delle parcelle restano quelli di pagina.ts.
 *
 * PURO: niente DOM.
 */
import { renderDocPage } from '../doc/doc'
import { titoloRiquadro } from '../griglia'
import type { EsitoCorr } from './calcolo'
import { type Ctu, type EsitoCtu, type RigaCtu, type SpesaCtu, POSIZIONI, VACAZIONI, contiCtu, materiaDi, scadenzeCtu } from './ctu'
import { campo, esc, eur, num, q } from './formati'
import type { AmbienteParcelle } from './pagina'
import type { Parcella } from './parcelle'

const cella = (i: number, id: string, chiave: keyof RigaCtu, v: number | null | undefined, segnaposto: string, titolo: string, corto = false): string =>
  `<input class="ehb-input lv-co__num${corto ? ' lv-co__num--corto' : ''}" data-k="co:${esc(id)}:${chiave}" value="${num(v)}" placeholder="${esc(segnaposto)}" inputmode="decimal" title="${esc(titolo)}" aria-label="${esc(titolo)}" onchange="${esc(`lvCoCtuRiga(${i},${q(chiave)},this.value)`)}">`
const scelta = (i: number, chiave: string, titolo: string, voci: [string, string][], v: string): string =>
  `<select class="ehb-input" aria-label="${esc(titolo)}" title="${esc(titolo)}" onchange="${esc(`lvCoCtuRiga(${i},${q(chiave)},this.value)`)}">${voci.map(([k, t]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`

/** Quello che serve alla materia della riga, e basta. */
function comeSiCalcola(r: RigaCtu, i: number, e: EsitoCtu): string {
  if (r.materia === VACAZIONI) {
    return `${cella(i, r.id, 'ore', r.ore, 'ore', 'Le ore strettamente necessarie, in tutto', true)}<span>ore in</span>${cella(i, r.id, 'giorni', r.giorni, 'giorni', 'I giorni in cui si sono svolte: si contano al più quattro vacazioni al giorno', true)}<span>giorni, più</span>${cella(i, r.id, 'oreUdienza', r.oreUdienza, 'ore', 'Le ore alla presenza del giudice, dal verbale: senza il limite al giorno', true)}<span>davanti al giudice</span>`
  }
  const m = materiaDi(e.tabella, r.materia), x = e.righe[i]!, pos = r.posizione ?? 'medio'
  return `${m?.scaglioni ? cella(i, r.id, 'valore', r.valore, m.stima ? 'stimato €' : 'valore €', m.stima ? 'L\'importo stimato, in euro' : 'Il valore della controversia, in euro (per una perizia, quello del bene)') : ''}${m?.stima ? scelta(i, 'stima', 'Il tipo di stima', [['', 'Stima analitica'], ['sommaria', 'Stima sommaria'], ['giudizio', 'Giudizio di stima']], r.stima ?? '') : ''}${scelta(i, 'posizione', 'Dove stare fra il minimo e il massimo', POSIZIONI.map((y) => [y.id, y.nome]), pos)}${pos === 'scritto' ? cella(i, r.id, 'importo', r.importo, 'importo €', 'L\'importo scelto, fra il minimo e il massimo') : ''}${x.min != null ? `<div class="lv-nota lv-co__riga">da ${eur(x.min)} a ${eur(x.max!)}</div>` : ''}`
}

function sezioneRighe(p: Parcella, e: EsitoCtu): string {
  const x = p.ctu!, materie = e.tabella?.materie ?? []
  const voci: [string, string][] = [...materie.map((m): [string, string] => [m.id, `${m.nome} (${m.art})`]), [VACAZIONI, 'A vacazioni, se nessuna materia si applica (L. 319/1980 art. 4)']]
  const nuova = `<select class="ehb-input lv-co__nuova" aria-label="Aggiungi un accertamento" onchange="${esc('lvCoCtuRigaNuova(this.value);this.selectedIndex=0')}"><option value="">＋ Accertamento…</option>${voci.map(([k, t]) => `<option value="${esc(k)}">${esc(t)}</option>`).join('')}</select>`
  return `<section class="dg-sez">
    ${titoloRiquadro('Accertamenti e onorari', nuova)}
    <p class="dg-nota">Le tabelle sono quelle del ${esc(e.tabella?.nome ?? x.tabella)}. L'onorario comprende la relazione, le udienze e ogni altra attività sui quesiti (art. 29): una riga in più serve per un accertamento a sé, e decide il giudice. Fra il minimo e il massimo contano la difficoltà, la completezza e il pregio del lavoro.</p>
    <div class="lv-co__scorri"><table class="lv-ct-tab lv-co__righe lv-co__righe--ctu"><thead><tr><th>Accertamento</th><th>Come si calcola</th><th class="lv-ct-n">Onorario</th><th></th></tr></thead><tbody>${x.righe.map((r, i) => {
      const y = e.righe[i]!, nota = voci.some(([k]) => k === r.materia) ? voci : [[r.materia, r.materia] as [string, string], ...voci]
      return `<tr${y.avviso ? ' class="is-warn"' : ''}>
        <td><input class="ehb-input" data-k="co:${esc(r.id)}:descrizione" value="${esc(r.descrizione)}" placeholder="vizi dell'edificio, stima dell'immobile…" aria-label="L'accertamento" onchange="${esc(`lvCoCtuRiga(${i},'descrizione',this.value)`)}">${scelta(i, 'materia', 'La materia, nelle tabelle', nota, r.materia)}</td>
        <td><div class="lv-co__come">${comeSiCalcola(r, i, e)}</div></td>
        <td class="lv-ct-n"><b>${y.importo == null ? '—' : eur(y.importo)}</b>${y.vacazioni != null ? `<div class="lv-nota">${esc(y.criterio)}</div>` : ''}</td>
        <td><button class="ehb-icon-btn ehb-icon-btn--danger" title="Togli la riga" onclick="lvCoCtuRigaTogli(${i})"${x.righe.length === 1 ? ' disabled' : ''}>✕</button></td>
      </tr>`
    }).join('')}</tbody></table></div>
  </section>`
}

const imposta = (chiave: string, valore: string, extra = ''): string => `<input class="ehb-input" data-k="co:${chiave}" value="${esc(valore)}" onchange="${esc(`lvCoSet(${q(chiave)},this.value)`)}" inputmode="decimal" ${extra}>`

function sezioneAumenti(x: Ctu): string {
  const tabella = x.righe.some((r) => r.materia !== VACAZIONI), tempo = x.righe.some((r) => r.materia === VACAZIONI), collegio = (x.componenti ?? 1) > 1
  return `<section class="dg-sez">
    <h2>Aumenti e riduzioni <span class="lv-nota">li decide il giudice: qui si chiedono</span></h2>
    <div class="dg-righe">
      ${tabella ? campo('Urgenza % (fino a 20)', imposta('urgenzaPct', num(x.urgenzaPct), 'title="Se il giudice l\'ha dichiarata con decreto motivato (D.P.R. 115/2002 art. 51 c. 2)"'), '160px') : ''}
      ${tempo ? campo('Termine per le vacazioni', `<select class="ehb-input" onchange="${esc('lvCoSet(\'termine\',this.value)')}">${[['', 'oltre 15 giorni'], ['15', 'entro 15 giorni'], ['5', 'entro 5 giorni']].map(([k, t]) => `<option value="${k}"${(x.termine ?? '') === k ? ' selected' : ''}>${t}</option>`).join('')}</select>`, '190px') : ''}
      ${tempo && x.termine ? campo(`Aumento % (fino a ${x.termine === '5' ? 100 : 50})`, imposta('terminePct', num(x.terminePct), 'title="L. 319/1980 art. 4"'), '160px') : ''}
      ${campo('Eccezionale difficoltà % (fino a 100)', imposta('eccezionalePct', num(x.eccezionalePct), 'title="Prestazioni di eccezionale importanza, complessità e difficoltà: fino al doppio (art. 52 c. 1)"'), '250px')}
      ${campo('Componenti del collegio', imposta('componenti', num(x.componenti), 'placeholder="1" title="Quanti siete, te compreso: 40% in più per ognuno degli altri (art. 53)"'), '180px')}
      ${collegio ? campo('La tua parte %', imposta('quotaPct', num(x.quotaPct), 'placeholder="tutto il collegio" title="Vuoto = il compenso di tutto il collegio"'), '150px') : ''}
      <label class="dg-f dg-f--spunta"><input type="checkbox"${x.ritardo ? ' checked' : ''} onchange="${esc('lvCoSet(\'ritardo\',this.checked?\'1\':\'\')')}"><span>Relazione consegnata oltre il termine</span></label>
    </div>
    ${x.ritardo ? `<p class="dg-nota">Gli onorari a tabella si riducono di un terzo (art. 52 c. 2).${tempo ? ' Per le vacazioni togli le ore dopo la scadenza: non si contano.' : ''}</p>` : ''}
  </section>`
}

function sezioneSpese(x: Ctu): string {
  const c = (i: number, s: SpesaCtu, k: keyof SpesaCtu, v: string, extra: string): string => `<input class="ehb-input" data-k="co:${esc(s.id)}:${k}" value="${esc(v)}" onchange="${esc(`lvCoCtuSpesa(${i},${q(k)},this.value)`)}" ${extra}>`
  const spunta = (i: number, s: SpesaCtu, k: 'viaggio' | 'esclusa', titolo: string): string => `<label class="lv-co__spunta"><input type="checkbox"${s[k] ? ' checked' : ''} title="${esc(titolo)}" onchange="${esc(`lvCoCtuSpesa(${i},${q(k)},this.checked?'1':'')`)}"><span>sì</span></label>`
  return `<section class="dg-sez">
    ${titoloRiquadro('Spese', '<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoCtuSpesaNuova()">＋ Spesa</button>')}
    <p class="dg-nota">La nota specifica delle spese si presenta con i documenti, e il giudice toglie quelle non necessarie (art. 56). Per il viaggio valgono le tariffe di prima classe dei servizi di linea, anche senza documenti; l'aereo e i mezzi straordinari solo se autorizzati prima (art. 55).</p>
    ${x.spese.length ? `<div class="lv-co__scorri"><table class="lv-ct-tab lv-co__righe lv-co__righe--spese"><thead><tr><th>Spesa</th><th>Data</th><th class="lv-ct-n">Importo</th><th>Viaggio o soggiorno</th><th>Fuori dall'IVA</th><th></th></tr></thead><tbody>${x.spese.map((s, i) => `<tr${s.importo == null ? ' class="is-warn"' : ''}>
        <td>${c(i, s, 'descrizione', s.descrizione, 'placeholder="prove di laboratorio, treno, copie…" aria-label="La spesa"')}</td>
        <td>${c(i, s, 'data', s.data ?? '', 'placeholder="gg/mm/aaaa" aria-label="La data della spesa"')}</td>
        <td>${c(i, s, 'importo', num(s.importo), 'placeholder="€" inputmode="decimal" aria-label="L\'importo della spesa"')}</td>
        <td>${spunta(i, s, 'viaggio', 'Viaggio o soggiorno: si chiede entro 200 giorni dalla trasferta')}</td>
        <td>${spunta(i, s, 'esclusa', 'Solo le somme anticipate in nome e per conto della parte, con i documenti')}</td>
        <td><button class="ehb-icon-btn ehb-icon-btn--danger" title="Togli la spesa" onclick="lvCoCtuSpesaTogli(${i})">✕</button></td></tr>`).join('')}</tbody></table></div>` : ''}
  </section>`
}

function sezioneConti(p: Parcella): string {
  const x = p.ctu!, rit = x.ritenutaPct != null, sc = scadenzeCtu(x)
  return `<section class="dg-sez">
    <h2>Scadenza, acconti e imposte</h2>
    <div class="dg-righe">
      ${campo('Fine delle operazioni', imposta('fine', x.fine ?? '', 'placeholder="gg/mm/aaaa" title="Il compimento delle operazioni, di solito il deposito della relazione"'), '180px')}
      ${campo('Acconti ricevuti €', imposta('acconti', num(x.acconti), 'title="Quello che hai già incassato, tutto compreso"'), '150px')}
      ${campo('Cassa previdenziale %', imposta('cassaPct', num(p.cassaPct ?? 4), 'title="Il contributo integrativo della tua cassa"'), '150px')}
      ${campo('IVA %', imposta('ivaPct', num(p.ivaPct ?? 22), 'title="0 se il tuo regime fiscale non la prevede"'), '90px')}
      <label class="dg-f dg-f--spunta"><input type="checkbox"${rit ? ' checked' : ''} onchange="${esc('lvCoSet(\'ritenuta\',this.checked?\'1\':\'\')')}"><span>Chi paga trattiene la ritenuta d'acconto</span></label>
      ${rit ? campo('Ritenuta %', imposta('ritenutaPct', num(x.ritenutaPct)), '110px') : ''}
    </div>
    ${sc.compenso || sc.viaggi ? `<p class="dg-nota">${sc.compenso ? `Il compenso e le spese si chiedono entro il <b>${esc(sc.compenso)}</b>, 100 giorni dalla fine delle operazioni.` : ''}${sc.viaggi ? ` Viaggi e soggiorni entro 200 giorni da ogni trasferta: il primo termine è il <b>${esc(sc.viaggi)}</b>.` : ''} Dopo, il diritto si perde (art. 71 c. 2).</p>` : '<p class="dg-nota">Il compenso si chiede entro 100 giorni dalla fine delle operazioni, i viaggi entro 200 giorni dalla trasferta: dopo, il diritto si perde (art. 71 c. 2). Con la data, Quadra calcola il termine.</p>'}
    <p class="dg-nota">Se paga una parte, la fattura va comunque all'Amministrazione della Giustizia, scrivendo che il pagamento è della parte. La ritenuta c'è solo se chi paga è sostituto d'imposta: un'impresa o un condominio sì, un privato no (Agenzia delle Entrate, risposta 211/2019).</p>
  </section>`
}

const tabellaConti = (e: EsitoCtu, p: Parcella): string => contiCtu(e, p).map(([k, v, forte]) => `<tr${forte ? ' class="is-ok"' : ''}><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')

/** Tutto quello che sta sotto la testa di una parcella CTU. */
export function corpoCtu(p: Parcella, e: EsitoCorr): string {
  const x = e.ctu!
  return `<fieldset class="lv-co__corpo"${p.definita ? ' disabled' : ''}>
        ${sezioneRighe(p, x)}
        ${sezioneAumenti(p.ctu!)}
        ${sezioneSpese(p.ctu!)}
        ${sezioneConti(p)}
      </fieldset>
      <section class="dg-sez">
        <h2>Riepilogo</h2>
        ${e.avvisi.length ? `<p class="dg-nota lv-qe__avviso">${e.avvisi.map(esc).join('; ')}</p>` : ''}
        <table class="lv-cfr lv-ct-quadro"><tbody>${tabellaConti(x, p)}</tbody></table>
        <p class="dg-nota">Il compenso lo liquida il giudice con decreto motivato (art. 168): questi sono gli importi che gli si chiedono.</p>
      </section>`
}

/** La stampa: gli onorari con il criterio, le spese, i conti. */
export function stampaCtu(a: AmbienteParcelle, p: Parcella, e: EsitoCorr, oggi: string): string {
  const dg = a.dati, x = e.ctu!, c = p.ctu!, conti = contiCtu(x, p), manca = 'da completare'
  const righe = x.righe.map((r) => `<tr><td>${esc(r.descrizione || r.materia)}<span class="sub">${r.descrizione ? `${esc(r.materia)}, ` : ''}${esc(r.art)}</span></td><td>${esc(r.criterio || manca).replace(/€ /g, '€&nbsp;')}</td><td class="num">${r.importo == null ? manca : eur(r.importo)}</td></tr>`).join('')
  const spese = c.spese.map((s) => `<tr><td>${esc(s.descrizione || 'Spesa da descrivere')}${s.esclusa ? '<span class="sub">anticipata in nome e per conto della parte</span>' : ''}</td><td>${esc(s.data || '—')}</td><td class="num">${s.importo == null ? manca : eur(s.importo)}</td></tr>`).join('')
  return renderDocPage({
    tool: 'computo', brand: 'none',
    kicker: 'Consulenza tecnica d\'ufficio',
    title: `Compenso del consulente d'ufficio — ${p.nome}`,
    sub: String(dg.oggetto || ''),
    headMeta: [{ k: 'Data', v: esc(p.data || oggi) }, { k: 'Tabelle', v: esc(x.tabella?.nome ?? c.tabella) }],
    bodyHTML: `<h2 class="sec-h">Onorari</h2>
    <table class="dtable"><thead><tr><th>Accertamento</th><th>Criterio</th><th class="num">Onorario</th></tr></thead><tbody>${righe}<tr class="tot"><td colspan="2">Onorari</td><td class="num">${eur(x.onorari)}</td></tr></tbody></table>
    ${spese ? `<h2 class="sec-h">Spese</h2><table class="dtable"><thead><tr><th>Spesa</th><th>Data</th><th class="num">Importo</th></tr></thead><tbody>${spese}<tr class="tot"><td colspan="2">Spese</td><td class="num">${eur(e.spese)}</td></tr></tbody></table>` : ''}
    <h2 class="sec-h">Conti</h2>
    <table class="dtable intera"><tbody>${conti.map(([k, v, forte]) => `<tr${forte ? ' class="tot"' : ''}><td>${esc(k)}</td><td class="num">${esc(v)}</td></tr>`).join('')}</tbody></table>`,
    footer: { fields: [{ k: conti.at(-1)![0], v: conti.at(-1)![1] }], disc: `Onorari secondo il ${x.tabella?.nome ?? c.tabella} e il D.P.R. 115/2002, da liquidare dal giudice.`, page: 'Compenso CTU' },
    docTitle: `Compenso CTU — ${dg.oggetto || p.nome}`,
  })
}
