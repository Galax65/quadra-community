/**
 * LA PARCELLA PRIVATA, da mostrare (il calcolo è in privata.ts): le righe con il loro modo, i conti fino
 * al netto da pagare, il confronto facoltativo con il D.M. 140/2012 e l'equo compenso; e la stampa, che
 * il confronto non lo porta. La testa e l'elenco delle parcelle restano quelli di pagina.ts.
 *
 * PURO: niente DOM.
 */
import { renderDocPage } from '../doc/doc'
import { titoloRiquadro } from '../griglia'
import type { EsitoCorr } from './calcolo'
import { campo, esc, eur, fmt, num, pct, q } from './formati'
import type { AmbienteParcelle } from './pagina'
import type { Parcella } from './parcelle'
import { type EsitoPrivato, type RigaPrivata, MODI_RIGA, comeOpera } from './privata'
import { NOME_CATEGORIA } from './tavole'
import { FASI_140, TIPICHE_140, Z1_140, Z2_140 } from './tavole-140'

const cella = (i: number, id: string, chiave: keyof RigaPrivata, v: number | null | undefined, segnaposto: string, titolo: string, corto = false): string =>
  `<input class="ehb-input lv-co__num${corto ? ' lv-co__num--corto' : ''}" data-k="co:${esc(id)}:${chiave}" value="${num(v)}" placeholder="${esc(segnaposto)}" inputmode="decimal" title="${esc(titolo)}" aria-label="${esc(titolo)}" onchange="${esc(`lvCoRiga(${i},${q(chiave)},this.value)`)}">`

/** Quello che serve al modo della riga, e basta. */
function comeSiCalcola(a: AmbienteParcelle, p: Parcella, r: RigaPrivata, i: number, x: EsitoPrivato['righe'][number]): string {
  if (r.modo === 'corpo') return cella(i, r.id, 'importo', r.importo, 'importo €', 'L\'importo pattuito, in euro')
  if (r.modo === 'ore') return `${cella(i, r.id, 'quantita', r.quantita, 'ore', 'Quante ore', true)}<span>ore a</span>${cella(i, r.id, 'prezzo', r.prezzo, '€/ora', 'La tariffa oraria, in euro', true)}`
  if (r.modo === 'prestazione') return `${cella(i, r.id, 'quantita', r.quantita, 'quante', 'Quante prestazioni', true)}<span>×</span>${cella(i, r.id, 'prezzo', r.prezzo, 'prezzo €', 'Il prezzo di una, in euro')}`
  const mano = !a.lavoro || !r.fonte || r.fonte.da === 'mano'
  return `${cella(i, r.id, 'pct', r.pct, '%', 'La percentuale sui lavori', true)}<span>% di</span>${mano
    ? cella(i, r.id, 'base', r.base, 'lavori €', 'L\'importo dei lavori, in euro')
    : `<span class="lv-co__v">${eur(x.base ?? 0)}</span>`}${a.lavoro ? `<div class="lv-co__fonte">${a.lavoro.fonte(i, comeOpera(r))}</div>` : ''}${!mano && p.definita ? `<span class="lv-nota">definito il ${esc(p.definita.il)}</span>` : ''}`
}

function sezioneRighe(a: AmbienteParcelle, p: Parcella, e: EsitoPrivato): string {
  const righe = p.privata!.righe, conf = !!p.privata!.confronto
  const comandi = MODI_RIGA.map((m) => `<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoRigaNuova('${m.id}')" title="Una riga: ${esc(m.nota)}">＋ ${esc(m.etichetta)}</button>`).join('')
  return `<section class="dg-sez">
    ${titoloRiquadro('Prestazioni e compenso', comandi)}
    <p class="dg-nota">Una riga per prestazione, ognuna pagata a suo modo. Con il cliente il compenso si concorda per iscritto, prestazione per prestazione (D.L. 1/2012 art. 9 c. 4).</p>
    <div class="lv-co__scorri"><table class="lv-ct-tab lv-co__righe"><thead><tr><th>Prestazione</th><th>Modo</th><th>Come si calcola</th><th class="lv-ct-n">Importo</th>${conf ? '<th>Nel confronto</th>' : ''}<th></th></tr></thead><tbody>${righe.map((r, i) => {
      const x = e.righe[i]!
      return `<tr${x.avviso ? ' class="is-warn"' : ''}>
        <td><input class="ehb-input" data-k="co:${esc(r.id)}:descrizione" value="${esc(r.descrizione)}" placeholder="progetto architettonico, direzione lavori, pratica…" aria-label="La prestazione" onchange="${esc(`lvCoRiga(${i},'descrizione',this.value)`)}"></td>
        <td><select class="ehb-input" aria-label="Come si paga" onchange="${esc(`lvCoRiga(${i},'modo',this.value)`)}">${MODI_RIGA.map((m) => `<option value="${m.id}"${m.id === r.modo ? ' selected' : ''}>${esc(m.etichetta)}</option>`).join('')}</select></td>
        <td><div class="lv-co__come">${comeSiCalcola(a, p, r, i, x)}</div></td>
        <td class="lv-ct-n"><b>${x.importo == null ? '—' : eur(x.importo)}</b></td>
        ${conf ? `<td><label class="lv-co__spunta"><input type="checkbox"${r.fuori140 ? '' : ' checked'} title="Tolta la spunta, la riga non si confronta con il D.M. 140/2012" onchange="${esc(`lvCoRiga(${i},'fuori140',this.checked?'':'1')`)}"><span>sì</span></label></td>` : ''}
        <td><button class="ehb-icon-btn ehb-icon-btn--danger" title="Togli la riga" onclick="lvCoRigaTogli(${i})"${righe.length === 1 ? ' disabled' : ''}>✕</button></td>
      </tr>`
    }).join('')}</tbody></table></div>
  </section>`
}

const imposta = (chiave: string, valore: string, extra: string): string => `<input class="ehb-input" data-k="co:${chiave}" value="${esc(valore)}" onchange="${esc(`lvCoSet(${q(chiave)},this.value)`)}" inputmode="decimal" ${extra}>`

function sezioneConti(p: Parcella): string {
  const x = p.privata!, rit = x.ritenutaPct != null
  return `<section class="dg-sez">
    <h2>Spese, sconto e imposte</h2>
    <div class="dg-righe">
      ${campo('Spese %', imposta('spesePct', x.speseImporto != null ? '' : num(p.spesePct), 'placeholder="0" title="In percentuale sul compenso"'), '100px')}
      ${campo('o spese €', imposta('speseImporto', num(x.speseImporto), 'title="Un importo: vale al posto della percentuale"'), '130px')}
      ${campo('Sconto %', imposta('scontoPct', num(p.scontoPct), 'title="Sul compenso, non sulle spese"'), '100px')}
      ${campo('Cassa previdenziale %', imposta('cassaPct', num(p.cassaPct ?? 4), 'title="Il contributo integrativo della tua cassa"'), '150px')}
      ${campo('IVA %', imposta('ivaPct', num(p.ivaPct ?? 22), 'title="0 se il tuo regime fiscale non la prevede"'), '90px')}
      <label class="dg-f dg-f--spunta"><input type="checkbox"${rit ? ' checked' : ''} onchange="${esc('lvCoSet(\'ritenuta\',this.checked?\'1\':\'\')')}"><span>Il cliente trattiene la ritenuta d'acconto</span></label>
      ${rit ? campo('Ritenuta %', imposta('ritenutaPct', num(x.ritenutaPct), ''), '110px') : ''}
    </div>
    ${rit ? '<p class="dg-nota">La trattiene chi è sostituto d\'imposta (imprese, professionisti, condomìni, enti), non un privato. Si calcola su compenso e spese, senza cassa e IVA. La percentuale proposta è quella del D.P.R. 600/1973 art. 25: dal 2027 la regola passa a un testo unico, e chi è in regime forfettario non la subisce. Per un dubbio, chiedi al commercialista.</p>' : ''}
  </section>`
}

function opere140(p: Parcella, k: NonNullable<EsitoPrivato['confronto']>): string {
  const gruppi = [...new Set(Z1_140.map((z) => z.categoria))], c = p.privata!.confronto!
  return `<table class="lv-ct-tab lv-co__righe"><thead><tr><th>Opera (tavola Z-1 del 2012)</th><th>Valore</th><th class="lv-ct-n">G</th><th class="lv-ct-n">P</th><th class="lv-ct-n">Minimo</th><th class="lv-ct-n">Massimo</th><th></th></tr></thead><tbody>${c.opere.map((o, i) => {
    const x = k.opere[i]!, z = Z1_140.find((y) => y.id === o.tipo)
    return `<tr><td><select class="ehb-input" aria-label="Il tipo di opera" onchange="${esc(`lvCo140Opera(${i},'tipo',this.value)`)}">${gruppi.map((g) => `<optgroup label="${esc(NOME_CATEGORIA[g])}">${Z1_140.filter((y) => y.categoria === g).map((y) => `<option value="${y.id}"${y.id === o.tipo ? ' selected' : ''}>${esc(y.nome)}</option>`).join('')}</optgroup>`).join('')}</select></td>
      <td><input class="ehb-input lv-co__num" data-k="co:140:${esc(o.id)}" value="${num(o.valore)}" placeholder="${x.proposto && x.v ? esc(fmt(x.v)) : 'lavori €'}" inputmode="decimal" title="Il valore dell'opera${x.proposto ? ': vuoto, vale quello della prima riga a percentuale' : ''}" onchange="${esc(`lvCo140Opera(${i},'valore',this.value)`)}"></td>
      <td class="lv-ct-n">${z ? `${num(z.min)}–${num(z.max)}` : '—'}</td><td class="lv-ct-n">${fmt(x.p * 100, 4)}%</td><td class="lv-ct-n">${eur(x.min)}</td><td class="lv-ct-n">${eur(x.max)}</td>
      <td><button class="ehb-icon-btn ehb-icon-btn--danger" title="Togli l'opera" onclick="lvCo140Opera(${i},'togli','')"${c.opere.length === 1 ? ' disabled' : ''}>✕</button></td></tr>`
  }).join('')}</tbody></table>`
}

function prestazioni140(p: Parcella): string {
  const c = p.privata!.confronto!, categorie = c.opere.map((o) => ({ id: o.id, z: Z1_140.find((y) => y.id === o.tipo) }))
  const scelte = new Set(c.prestazioni.map((x) => x.codice)), serve = (x: (typeof Z2_140)[number]): boolean => !scelte.has(x.codice) && categorie.some((y) => y.z && x.q[y.z.categoria])
  const piu = c.opere.length > 1
  const altra = `<select class="ehb-input lv-co__nuova" aria-label="Aggiungi una prestazione" onchange="${esc('lvCo140Prest(this.value,true)')}"><option value="">＋ Prestazione…</option>${FASI_140.map(([f, nome]) => { const y = Z2_140.filter((x) => x.fase === f && serve(x)); return y.length ? `<optgroup label="${esc(nome)}">${y.map((x) => `<option value="${x.codice}">${esc(`${x.codice} — ${x.descrizione}`)}</option>`).join('')}</optgroup>` : '' }).join('')}</select>`
  const righe = c.prestazioni.map((s) => {
    const z = Z2_140.find((x) => x.codice === s.codice)
    return `<tr><td class="lv-ct-cod">${esc(s.codice)}</td><td>${esc(z?.descrizione ?? s.codice)}${z?.nota ? `<div class="lv-nota">${esc(z.nota)}</div>` : ''}</td>${categorie.map((o) => {
      const v = o.z && z ? z.q[o.z.categoria] : undefined
      if (!v) return '<td class="lv-ct-n"><span class="lv-nota" title="Non prevista per questa categoria d\'opera">—</span></td>'
      const su = !s.opere || s.opere.includes(o.id)
      return `<td class="lv-ct-n">${piu ? `<label class="lv-co__spunta lv-co__spunta--cella"><input type="checkbox"${su ? ' checked' : ''} onchange="${esc(`lvCo140Prest(${q(s.codice)},this.checked,${q(o.id)})`)}"><span>${num(v)}</span></label>` : num(v)}</td>`
    }).join('')}<td><button class="ehb-icon-btn ehb-icon-btn--danger" title="Togli la prestazione" onclick="${esc(`lvCo140Prest(${q(s.codice)},false)`)}">✕</button></td></tr>`
  }).join('')
  return `<div class="lv-qe__comandi">${Object.entries(TIPICHE_140).map(([id, t]) => `<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCo140Tipiche('${id}')">＋ ${esc(t.nome)}</button>`).join('')}${altra}</div>
    ${righe ? `<div class="lv-co__scorri"><table class="lv-ct-tab lv-co__righe lv-co__righe--140"><thead><tr><th>Codice</th><th>Prestazione (tavola Z-2 del 2012)</th>${categorie.map((_, i) => `<th class="lv-ct-n">Q${piu ? ` opera ${i + 1}` : ''}</th>`).join('')}<th></th></tr></thead><tbody>${righe}</tbody></table></div>` : ''}`
}

const ESITI: Record<'sotto' | 'dentro' | 'sopra', string> = { sotto: 'sotto il minimo', dentro: 'fra il minimo e il massimo', sopra: 'sopra il massimo' }
function sezioneConfronto(p: Parcella, e: EsitoPrivato): string {
  const x = p.privata!, k = e.confronto
  const opt = (v: string, t: string): string => `<option value="${v}"${(x.equo ?? '') === v ? ' selected' : ''}>${esc(t)}</option>`
  return `<section class="dg-sez">
    <h2>Confronto con i parametri <span class="lv-nota">facoltativo, non va in stampa</span></h2>
    <div class="dg-righe">
      ${campo('Il cliente rientra nell\'equo compenso?', `<select class="ehb-input" onchange="${esc('lvCoSet(\'equo\',this.value)')}">${opt('', '— da indicare —')}${opt('no', 'No: privato, condominio, piccola impresa')}${opt('si', 'Sì: banca, assicurazione, grande impresa, ente pubblico')}</select>`, '460px')}
      <label class="dg-f dg-f--spunta"><input type="checkbox"${x.confronto ? ' checked' : ''} onchange="${esc('lvCoSet(\'confronto\',this.checked?\'1\':\'\')')}"><span>Confronta il compenso con il D.M. 140/2012</span></label>
    </div>
    ${x.equo === 'si' ? `<p class="dg-nota">La L. 49/2023 vale per le convenzioni con banche, assicurazioni, le loro controllate e mandatarie, le imprese che l'anno prima avevano più di 50 dipendenti o più di 10 milioni di ricavi, la pubblica amministrazione e le società a partecipazione pubblica (art. 2). Il compenso si misura sui parametri del decreto. Sono nulli anche i patti che vietano gli acconti, fanno anticipare le spese o portano il pagamento oltre 60 giorni (art. 3).${x.confronto ? '' : ' Accendi il confronto, per vedere se il compenso ci sta.'}</p>` : ''}
    ${k ? `${opere140(p, k)}
    <div class="lv-qe__comandi"><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCo140Opera(-1,'nuova','')">＋ Opera</button></div>
    ${prestazioni140(p)}
    <table class="lv-cfr lv-ct-quadro"><tbody>
      <tr><th>Parametri del D.M. 140/2012: minimo e massimo</th><td>${k.max ? `${eur(k.min)} – ${eur(k.max)}` : '—'}</td></tr>
      <tr${k.esito === 'sotto' ? '' : ' class="is-ok"'}><th>Il tuo compenso, senza spese e tolto lo sconto</th><td>${eur(k.compenso)}${k.esito ? ` · <b${k.esito === 'sotto' ? ' class="lv-qe__avviso"' : ''}>${ESITI[k.esito]}</b>` : ''}</td></tr>
    </tbody></table>
    <p class="dg-nota">${k.esito ? '' : 'Servono il valore dell\'opera, almeno una prestazione e un compenso. '}CP = V × G × Q × P: il minimo e il massimo vengono dal grado di complessità G. Il giudice può aumentare o ridurre il compenso fino al 60% (art. 36), e per i patti fra le parti il decreto non è vincolante. Le pratiche che il decreto non considera si tolgono dal confronto riga per riga. Il decreto del 2012 parla ancora di progetto preliminare e definitivo.</p>` : ''}
  </section>`
}

/** I conti dal compenso al netto, per la pagina e per la stampa. */
export function contiPrivata(e: EsitoCorr, p: Parcella): [string, string, boolean?][] {
  const x = e.privato!, iva = p.ivaPct ?? 22, cassa = p.cassaPct ?? 4
  return [
    ['Compenso', eur(e.compenso)],
    ...(e.sconto ? [[`Sconto ${pct(e.scontoPct)}`, `− ${eur(e.sconto)}`] as [string, string]] : []),
    ...(e.spese ? [[`Spese${e.spesePct ? ` ${pct(e.spesePct)}` : ''}`, eur(e.spese)] as [string, string]] : []),
    ['Imponibile', eur(e.totale), true],
    ...(cassa ? [[`Contributo alla cassa previdenziale ${pct(cassa)}`, eur(x.cassa)] as [string, string]] : []),
    iva ? [`IVA ${pct(iva)}`, eur(x.iva)] : ['IVA', 'non applicata, per il regime fiscale del professionista'],
    ['Totale', eur(x.lordo), true],
    ...(x.ritenuta ? [[`Ritenuta d'acconto ${pct(p.privata!.ritenutaPct!)}, versata dal cliente`, `− ${eur(x.ritenuta)}`], ['Netto da pagare', eur(x.netto), true]] as [string, string, boolean?][] : []),
  ]
}
const tabellaConti = (e: EsitoCorr, p: Parcella): string => contiPrivata(e, p).map(([k, v, forte]) => `<tr${forte ? ' class="is-ok"' : ''}><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')

/** Tutto quello che sta sotto la testa di una parcella privata. */
export function corpoPrivata(a: AmbienteParcelle, p: Parcella, e: EsitoCorr): string {
  const x = e.privato!
  return `<fieldset class="lv-co__corpo"${p.definita ? ' disabled' : ''}>
        ${sezioneRighe(a, p, x)}
        ${sezioneConti(p)}
      </fieldset>
      <section class="dg-sez">
        <h2>Riepilogo</h2>
        ${e.avvisi.length ? `<p class="dg-nota lv-qe__avviso">${e.avvisi.map(esc).join('; ')}</p>` : ''}
        <table class="lv-cfr lv-ct-quadro"><tbody>${tabellaConti(e, p)}</tbody></table>
      </section>
      <fieldset class="lv-co__corpo"${p.definita ? ' disabled' : ''}>${sezioneConfronto(p, x)}</fieldset>`
}

/** La stampa: le prestazioni con il criterio e l'importo, e i conti. Il confronto resta allo studio. */
export function stampaPrivata(a: AmbienteParcelle, p: Parcella, e: EsitoCorr, oggi: string): string {
  const dg = a.dati, x = e.privato!
  const righe = x.righe.map((r) => `<tr><td>${esc(r.descrizione || 'Prestazione da descrivere')}${r.spiega ? `<span class="sub">lavori: ${esc(r.spiega)}</span>` : ''}</td><td>${esc(r.criterio || 'da completare')}</td><td class="num">${r.importo == null ? 'da completare' : eur(r.importo)}</td></tr>`).join('')
  const conti = contiPrivata(e, p)
  return renderDocPage({
    tool: 'computo', brand: 'none',
    kicker: [dg.committente, dg.comune].filter(Boolean).join(' · ') || 'Compenso professionale',
    title: `Compenso professionale — ${p.nome}`,
    sub: String(dg.oggetto || ''),
    headMeta: [{ k: 'Data', v: esc(p.data || oggi) }, ...(dg.committente ? [{ k: 'Cliente', v: esc(dg.committente) }] : [])],
    bodyHTML: `<h2 class="sec-h">Prestazioni</h2>
    <table class="dtable"><thead><tr><th>Prestazione</th><th>Criterio</th><th class="num">Importo</th></tr></thead><tbody>${righe}<tr class="tot"><td colspan="2">Compenso</td><td class="num">${eur(e.compenso)}</td></tr></tbody></table>
    <h2 class="sec-h">Conti</h2>
    <table class="dtable intera"><tbody>${conti.slice(1).map(([k, v, forte]) => `<tr${forte ? ' class="tot"' : ''}><td>${esc(k)}</td><td class="num">${esc(v)}</td></tr>`).join('')}</tbody></table>`,
    footer: { fields: [{ k: x.ritenuta ? 'Netto da pagare' : 'Totale', v: eur(x.netto) }], disc: 'Compenso pattuito fra le parti (art. 2233 del codice civile).', page: 'Compenso' },
    docTitle: `Compenso professionale — ${dg.oggetto || p.nome}`,
  })
}
