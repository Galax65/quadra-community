/**
 * LA PAGINA DEI CORRISPETTIVI PROFESSIONALI — sezione COMPUTO della sidebar,
 * dopo il riepilogo per il PSC. Le opere (ID della Tavola Z-1, valore, G), le
 * prestazioni per fase (Tavola Z-2, con il Q di ogni categoria), e il riepilogo
 * del D.M. 17/06/2016: compenso, BIM, spese, sconto, corrispettivo. Da qui le
 * spese tecniche vanno nel quadro economico come rimando (base «CORR»): cambiano
 * da sole quando cambia il calcolo.
 *
 * Il calcolo è in src/shared/corrispettivi/calcolo.ts; qui solo HTML. Ogni campo
 * salva da solo (comandi lvCo… in comandi-corrispettivi.ts). Modulo PURO.
 */
import { testataHtml } from '../../shared/griglia'
import { renderDocPage } from '../../shared/doc/doc'
import { type Corrispettivi, type EsitoCorr, NOME_FASE_CORR, ripartizione } from '../../shared/corrispettivi/calcolo'
import { NOME_CATEGORIA, TAVOLA_Z1, TAVOLA_Z2, type CategoriaZ } from '../../shared/corrispettivi/tavole'
import { type Lavoro, type Revisione, NOME_FASE, importiRevisione, sigla } from '../../shared/lavoro'
import { eur, fmt } from './schermata'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
/** Solo la codifica JS: l'attributo intero passa poi da esc() una volta sola. */
const q = (s: string): string => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const num = (n: number | null | undefined): string => (n == null ? '' : String(n).replace('.', ','))
const pct = (n: number): string => `${fmt(n, n % 1 ? 2 : 0)}%`

/** I gruppi della Tavola Z-2 che servono a un lavoro: progetto, esecuzione, verifiche. */
const FASI_Z2: [string, string][] = [
  ['b.I', 'b.I — Progetto preliminare (va al PFTE)'], ['b.II', 'b.II — Progetto definitivo (va al PFTE, salvo QbII.05)'], ['b.III', 'b.III — Progetto esecutivo'],
  ['c.I', 'c.I — Esecuzione dei lavori (DL, contabilità, CSE)'], ['d.I', 'd.I — Verifiche e collaudi'], ['e.I', 'e.I — Monitoraggi'],
  ['a.I', 'a.I — Studi di fattibilità'], ['a.II', 'a.II — Stime e valutazioni'], ['a.III', 'a.III — Rilievi, studi e analisi'], ['a.IV', 'a.IV — Piani'],
]

const campo = (etichetta: string, controllo: string, stretto?: string): string =>
  `<label class="dg-f"${stretto ? ` style="flex:0 0 ${stretto}"` : ''}><span>${esc(etichetta)}</span>${controllo}</label>`
const input = (chiave: string, valore: string, extra = ''): string =>
  `<input class="ehb-input" data-k="co:${chiave}" value="${esc(valore)}" onchange="${esc(`lvCoSet(${q(chiave)},this.value)`)}" ${extra}>`
const spunta = (chiave: string, acceso: boolean, testo: string): string =>
  `<label class="dg-f dg-f--spunta"><input type="checkbox"${acceso ? ' checked' : ''} onchange="${esc(`lvCoSet(${q(chiave)},this.checked?'1':'')`)}"><span>${testo}</span></label>`

/** La scelta dell'ID opera: per categoria, con il G accanto. */
function sceltaOpera(i: number, scelto: string): string {
  const gruppi = [...new Set(TAVOLA_Z1.map((o) => o.categoria))]
  return `<select class="ehb-input" onchange="${esc(`lvCoOpera(${i},'idOpera',this.value)`)}">${gruppi.map((g) => `<optgroup label="${esc(NOME_CATEGORIA[g])}">${TAVOLA_Z1.filter((o) => o.categoria === g).map((o) =>
    `<option value="${esc(o.id)}"${o.id === scelto ? ' selected' : ''}>${esc(`${o.id} — ${o.descrizione.slice(0, 70)}${o.descrizione.length > 70 ? '…' : ''} (G ${num(o.g)})`)}</option>`).join('')}</optgroup>`).join('')}</select>`
}

function tabellaOpere(c: Corrispettivi, e: EsitoCorr, valoreComputo: number): string {
  const righe = c.opere.map((o, i) => {
    const x = e.opere[i]
    // il segnaposto corto (sta nella casella), la spiegazione nel suggerimento
    const segnaposto = c.opere.length === 1 ? fmt(valoreComputo) : 'valore €'
    const spiega = c.opere.length === 1 ? `Vuoto = il totale del computo, € ${fmt(valoreComputo)}` : "Il valore dell'opera, in euro"
    return `<tr${x.avviso ? ' class="is-warn"' : ''}>
      <td class="lv-co__opera">${sceltaOpera(i, o.idOpera)}${x.avviso ? `<div class="lv-nota lv-qe__avviso">${esc(x.avviso)}</div>` : ''}</td>
      <td><input class="ehb-input" value="${num(o.valore)}" placeholder="${esc(segnaposto)}" inputmode="decimal" title="${esc(spiega)}" onchange="${esc(`lvCoOpera(${i},'valore',this.value)`)}" style="width:130px"></td>
      <td><input class="ehb-input" value="${num(o.gManuale)}" placeholder="${esc(num(x.g))}" inputmode="decimal" title="Vuoto = il G della Tavola Z-1" onchange="${esc(`lvCoOpera(${i},'gManuale',this.value)`)}" style="width:70px"></td>
      <td class="lv-ct-n">${fmt(x.p * 100, 4)}%</td>
      <td><button class="ehb-icon-btn ehb-icon-btn--danger" title="Togli l'opera" onclick="${esc(`lvCoOperaTogli(${i})`)}"${c.opere.length === 1 ? ' disabled' : ''}>✕</button></td>
    </tr>`
  }).join('')
  return `<table class="lv-ct-tab"><thead><tr><th>Opera (Tavola Z-1)</th><th title="Vuoto = il totale del computo">Valore V €</th><th>G</th><th>P</th><th></th></tr></thead><tbody>${righe}</tbody></table>
    <div class="lv-qe__comandi"><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoOperaNuova()" title="Un'altra categoria d'opera dello stesso incarico (strutture, impianti…), con il suo valore">＋ Opera</button></div>`
}

function prestazioni(c: Corrispettivi, e: EsitoCorr): string {
  const scelte = new Map(c.prestazioni.map((p) => [p.codice, p]))
  const categorie = [...new Set(e.opere.map((o) => o.categoria).filter(Boolean))] as CategoriaZ[]
  const perCodice = new Map<string, number>()
  for (const r of e.righe) perCodice.set(r.codice, (perCodice.get(r.codice) ?? 0) + r.compenso)
  return FASI_Z2.map(([fase, titolo]) => {
    const voci = TAVOLA_Z2.filter((p) => p.fase === fase)
    const attive = voci.filter((p) => scelte.has(p.codice)).length
    const righe = voci.map((p) => {
      const s = scelte.get(p.codice)
      const qTav = categorie.map((k) => (p.q[k] != null ? `${k} ${num(p.q[k])}` : null)).filter(Boolean).join(' · ')
      const niente = !p.scaglioni && categorie.length && categorie.every((k) => p.q[k] == null) && p.codice !== 'QbII.08'
      const integratoEscluso = !!c.appaltoIntegrato && !ripartizione(p.codice, true).length
      return `<tr${s ? ' class="is-ok"' : ''}${niente ? ' style="opacity:.55"' : ''}>
        <td><input type="checkbox"${s ? ' checked' : ''} onchange="${esc(`lvCoPrest(${q(p.codice)},this.checked)`)}"></td>
        <td class="lv-ct-cod">${esc(p.codice)}</td>
        <td>${esc(p.descrizione)}${p.scaglioni ? `<div class="lv-nota">Q a scaglioni: ${esc(p.scaglioni)}</div>` : ''}${integratoEscluso ? '<div class="lv-nota">Nell\'appalto integrato non si applica (All. I.13 art. 2 c. 3 lett. b).</div>' : ''}</td>
        <td>${qTav ? esc(qTav) : (p.scaglioni || p.codice === 'QbII.08' ? '<span class="lv-nota">a mano</span>' : '—')}</td>
        <td>${s ? `<input class="ehb-input" value="${num(s.qManuale)}" placeholder="${p.scaglioni || p.codice === 'QbII.08' ? 'Q' : 'tavola'}" inputmode="decimal" title="Q scritto a mano: vince sulla tavola" onchange="${esc(`lvCoQ(${q(p.codice)},this.value)`)}" style="width:70px">` : ''}</td>
        <td class="lv-ct-n">${s ? eur(perCodice.get(p.codice) ?? 0) : ''}</td>
      </tr>`
    }).join('')
    return `<details class="lv-co__fase"${attive || fase === 'b.III' ? ' open' : ''}><summary>${esc(titolo)}${attive ? ` <span class="lv-nota">· ${attive} scelt${attive === 1 ? 'a' : 'e'}</span>` : ''}</summary>
      <table class="lv-ct-tab"><thead><tr><th></th><th>Codice</th><th>Prestazione</th><th>Q in tavola</th><th>Q a mano</th><th>Compenso</th></tr></thead><tbody>${righe}</tbody></table></details>`
  }).join('')
}

/** Le righe del prospetto finale, per la pagina e per la stampa. */
export function righeRiepilogo(e: EsitoCorr, c: Corrispettivi): [string, string, boolean?][] {
  return [
    ...e.perFase.map((f) => [NOME_FASE_CORR[f.fase], eur(f.importo)] as [string, string]),
    ['E — Compenso (CP = V × G × Q × P)', eur(e.compenso), true],
    ...(c.bim ? [['F — Incremento BIM 10% (All. I.13 art. 2 c. 5)', eur(e.bim)] as [string, string]] : []),
    [`G — Spese e oneri accessori ${pct(e.spesePct)}${c.spesePct == null ? ' (proposte per l\'importo delle opere)' : ''}`, eur(e.spese)],
    ...(e.sconto ? [[`H — Sconto ${pct(e.scontoPct)}`, `− ${eur(e.sconto)}`] as [string, string]] : []),
    ['I — Corrispettivo, al netto di cassa e IVA', eur(e.totale), true],
  ]
}

export function paginaCorrispettivi(c: Corrispettivi, r: Revisione | null, e: EsitoCorr): string {
  const valoreComputo = r ? importiRevisione(r).totale : 0
  const testata = testataHtml({
    titolo: 'Corrispettivi professionali',
    sottotitolo: `All. I.13 D.Lgs. 36/2023 · D.M. 17/06/2016${r ? ` · valore dal computo ${r.nome || NOME_FASE[r.fase || 'PFTE']} ${sigla(r.numero)}` : ''} · si salva da solo`,
    pastiglie: [{ testo: 'computo', tono: 'fase' }],
    ...(c.prestazioni.length ? { stampa: { onclick: 'lvCoStampa()', titolo: 'Il calcolo dei corrispettivi, da stampare o allegare' } } : {}),
  })
  const riep = righeRiepilogo(e, c)
  return `<section class="lv-page lv-dati">
    ${testata}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo">
      <div class="dg-colonne">
        <section class="dg-sez">
          <h2>Opere</h2>
          <p class="dg-nota">Ogni categoria d'opera dell'incarico, con il suo valore: con un'opera sola il valore, se vuoto, è il totale del computo.</p>
          ${tabellaOpere(c, e, valoreComputo)}
        </section>
        <section class="dg-sez">
          <h2>Condizioni</h2>
          <div class="dg-righe">
            ${spunta('appaltoIntegrato', !!c.appaltoIntegrato, 'Appalto integrato: QbII.05 al PFTE, QbII.08 non si applica, QbIII.03-.04-.05-.07 metà al PFTE')}
            ${spunta('bim', !!c.bim, 'Progettazione in BIM: +10% sul compenso, prima delle spese')}
            ${campo('Spese e oneri accessori %', input('spesePct', num(c.spesePct), `placeholder="${esc(fmt(e.spesePct, 2))}" inputmode="decimal" title="Vuoto = quelle proposte per l'importo delle opere: 25% fino a 1 milione, 10% da 25 milioni, interpolate in mezzo"`), '170px')}
            ${campo('Sconto %', input('scontoPct', num(c.scontoPct), 'inputmode="decimal"'), '110px')}
            ${campo('Cassa previdenziale %', input('cassaPct', num(c.cassaPct ?? 4), 'inputmode="decimal"'), '150px')}
            ${campo('IVA %', input('ivaPct', num(c.ivaPct ?? 22), 'inputmode="decimal"'), '90px')}
          </div>
        </section>
      </div>
      <section class="dg-sez">
        <h2>Prestazioni</h2>
        <p class="dg-nota">Si spuntano le prestazioni dell'incarico; il Q è quello della Tavola Z-2 per la categoria di ogni opera. Le prestazioni a scaglioni chiedono il Q a mano. Per partire:</p>
        <div class="lv-qe__comandi">
          <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoTipiche('pfte')">＋ PFTE</button>
          <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoTipiche('esecutivo')">＋ Esecutivo</button>
          <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoTipiche('dl')">＋ Direzione lavori</button>
          <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoTipiche('cse')">＋ Coordinamento sicurezza</button>
        </div>
        ${prestazioni(c, e)}
      </section>
      <section class="dg-sez">
        <h2>Riepilogo</h2>
        ${e.avvisi.length ? `<p class="dg-nota lv-qe__avviso">${e.avvisi.map(esc).join('; ')}</p>` : ''}
        <table class="lv-cfr lv-ct-quadro"><tbody>${riep.map(([k, v, forte]) => `<tr${forte ? ' class="is-ok"' : ''}><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
        ${c.prestazioni.length ? `<div class="lv-qe__comandi"><button class="ehb-btn ehb-btn--sm" onclick="lvCoQE()" title="Nel quadro economico del computo: spese tecniche = questi corrispettivi (base CORR), più cassa e IVA">→ Porta nel quadro economico</button></div>` : ''}
        <p class="dg-nota">Le tavole Z-1 e Z-2 sono quelle del foglio di calcolo delle parcelle dello studio: per un dubbio fa fede il D.M. 17/06/2016. Le regole di ripartizione fra PFTE ed esecutivo e la maggiorazione BIM sono quelle dell'All. I.13.</p>
      </section>
    </div>
  </section>`
}

const CSS_STAMPA = '.co-fase td{background:color-mix(in srgb,var(--accent) 8%,transparent);font-weight:600}'

/** La stampa: opere, prestazioni con V, G, Q, P e compenso, e il prospetto finale. */
export function corrispettiviHTML(l: Lavoro, c: Corrispettivi, e: EsitoCorr, oggi: string): string {
  const dg = l.dati
  const opere = e.opere.map((o) => `<tr><td class="code">${esc(o.idOpera)}</td><td>${esc(o.descrizione)}</td><td class="num">${eur(o.v)}</td><td class="num">${num(o.g)}</td><td class="num">${fmt(o.p * 100, 4)}%</td></tr>`).join('')
  const righe = e.righe.map((r) => `<tr><td class="code">${esc(r.codice)}</td><td>${esc(r.descrizione)}${r.avviso ? `<span class="sub">${esc(r.avviso)}</span>` : ''}</td><td class="code">${esc(r.idOpera)}</td><td class="num">${num(r.q)}</td><td class="num">${eur(r.compenso)}</td><td>${esc(r.fasi.map((f) => NOME_FASE_CORR[f.fase]).join(' / ') || 'esclusa')}</td></tr>`).join('')
  const body = `<style>${CSS_STAMPA}</style>
    <h2 class="sec-h">Opere</h2>
    <table class="dtable"><thead><tr><th>ID</th><th>Opera</th><th class="num">V</th><th class="num">G</th><th class="num">P</th></tr></thead><tbody>${opere}</tbody></table>
    <h2 class="sec-h">Prestazioni</h2>
    <table class="dtable"><thead><tr><th>Codice</th><th>Prestazione</th><th>Opera</th><th class="num">Q</th><th class="num">Compenso</th><th>Fase</th></tr></thead><tbody>${righe}</tbody></table>
    <h2 class="sec-h">Prospetto</h2>
    <table class="dtable"><tbody>${righeRiepilogo(e, c).map(([k, v, forte]) => `<tr${forte ? ' class="tot"' : ''}><td>${esc(k)}</td><td class="num">${esc(v)}</td></tr>`).join('')}</tbody></table>
    <p class="note">CP = V × G × Q × P, con P = 0,03 + 10 / V<sup>0,4</sup> (D.M. 17/06/2016). Ripartizione delle aliquote fra le fasi secondo l'All. I.13 art. 2 del D.Lgs. 36/2023${c.appaltoIntegrato ? ', nel caso dell\'appalto integrato' : ''}. Importi al netto del contributo previdenziale (${num(c.cassaPct ?? 4)}%) e dell'IVA (${num(c.ivaPct ?? 22)}%).</p>`
  return renderDocPage({
    tool: 'computo', brand: 'none',
    kicker: [dg.committente, dg.comune].filter(Boolean).join(' · ') || 'Corrispettivi',
    title: 'Calcolo dei corrispettivi professionali',
    sub: String(dg.oggetto || ''),
    headMeta: [{ k: 'Data', v: esc(oggi) }, { k: 'Totale opere', v: eur(e.totaleOpere) }],
    bodyHTML: body,
    footer: { fields: [{ k: 'Corrispettivo', v: eur(e.totale) }], disc: 'Calcolo dei corrispettivi per i servizi di ingegneria e architettura (All. I.13 D.Lgs. 36/2023; D.M. 17/06/2016).', page: 'Corrispettivi' },
    docTitle: `Corrispettivi — ${dg.oggetto || 'Lavori'}`,
  })
}

