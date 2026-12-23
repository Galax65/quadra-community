/**
 * LA PAGINA DEL RIEPILOGO PER IL PSC — sezione COMPUTO della sidebar, dopo il
 * cronoprogramma. Le sezioni 12 (entità presunta del cantiere) e 13 (costi della
 * sicurezza per voce dell'All. XV, punto 4.1.1) del PSC, e le tre stime degli
 * uomini-giorno. I costi sono le voci di sicurezza del computo: qui si
 * classificano, non si stimano. Il calcolo è in src/shared/lavoro/psc.ts; qui
 * solo HTML. Modulo PURO.
 */
import { testataHtml } from '../../shared/griglia'
import { renderDocPage } from '../../shared/doc/doc'
import { nomeConSigla, CRONO_DI_ALTRA_FASE, TIPOLOGIE_OPERE, VOCI_XV, contenutoRevisione, cronoDi, type Cronoprogramma, sigla, type Lavoro, type Revisione, type RiepilogoPsc } from '../../shared/lavoro'
import { eur, fmt } from './schermata'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
/** Un argomento stringa per un comando JS; l'attributo intero passa poi da esc() una volta sola. */
const q = (s: string): string => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const num = (n: number | null | undefined): string => (n == null ? '' : String(n).replace('.', ','))
const pct = (n: number): string => `${n > 0 ? '+' : ''}${(n * 100).toFixed(1).replace('.', ',')}%`

const nomeRev = (r: Revisione): string =>
  (r.tipo === 'contratto' ? `Contratto ${sigla(r.numero)}` : nomeConSigla(r))

/** Sezione 12: le righe, uguali a video e in stampa. */
export function righeSezione12(p: RiepilogoPsc): [string, string][] {
  const e = p.crono, u = p.ug
  return [
    ['Data presunta di inizio dei lavori', e.inizio || 'da scrivere nel cronoprogramma'],
    ['Data presunta di fine dei lavori', e.fine || '—'],
    ['Durata presunta (giorni naturali e consecutivi)', e.giorniNaturali != null ? String(e.giorniNaturali) : '—'],
    ['Numero massimo presunto di lavoratori contemporanei', e.maxAddetti ? String(e.maxAddetti) : '—'],
    ['Entità presunta del cantiere (uomini-giorno)', u.adottata ? String(u.adottata) : '—'],
    ['Imprese esecutrici previste', String(u.imprese)],
    ['Designazione dei coordinatori (art. 90 c. 3)', `${u.coordinatori.obbligatori ? 'obbligatoria' : 'non obbligatoria'}: ${u.coordinatori.perche}`],
    ['Notifica preliminare (art. 99)', `${u.notifica.serve ? 'obbligatoria' : 'non obbligatoria'}: ${u.notifica.perche}`],
  ]
}

/** Le tre stime degli uomini-giorno. */
export function righeUominiGiorno(p: RiepilogoPsc): [string, string, string][] {
  const u = p.ug
  const giorno = u.costoGiorno ? `${eur(u.costoGiorno)} al giorno` : 'manca il costo orario (nel cronoprogramma)'
  return [
    ['A · tipologie di opere', u.a != null ? String(u.a) : '—', u.importoTipologie ? `manodopera tabellare su ${eur(u.importoTipologie)} ÷ ${giorno}` : 'scrivi gli importi per tipologia qui sotto'],
    ['B · importi delle fasi', u.b != null ? String(u.b) : '—', u.b != null ? `${eur(p.crono.mdoTotale)} di manodopera ÷ ${giorno}` : 'le fasi non hanno manodopera, o manca il costo orario'],
    ['C · durate × addetti', String(u.c || '—'), `somma delle fasi del cronoprogramma${p.crono.coefficiente > 1 ? `, con la maggiorazione stagionale (× ${p.crono.coefficiente.toFixed(3).replace('.', ',')})` : ''}`],
    ['Entità adottata', String(u.adottata || '—'), `${u.criterio}${u.scostamento != null ? ` · C rispetto a B: ${pct(u.scostamento)}` : ''}`],
  ]
}

function tipologie(l: Lavoro, p: RiepilogoPsc): string {
  const tip = cronoDi(l).tipologie || {}
  const righe = TIPOLOGIE_OPERE.map((t) => `<tr>
      <td>${esc(t.gruppo)}</td><td>${esc(t.nome)}</td>
      <td class="lv-ct-n"><input value="${num(tip[t.id])}" inputmode="decimal" onchange="${esc(`lvPscTip(${q(t.id)},this.value)`)}"></td>
      <td class="lv-ct-n">${num(t.incidenza)}%</td>
      <td class="lv-ct-n">${tip[t.id] ? fmt(tip[t.id] * t.incidenza / 100) : ''}</td>
    </tr>`).join('')
  const diff = Math.round((p.ug.importoTipologie - p.importoLavori) * 100) / 100
  const scegli = `<select class="ehb-input" onchange="${esc('lvPscTutto(this.value)')}"><option value="">Tutto l'importo dei lavori in…</option>${TIPOLOGIE_OPERE.map((t) => `<option value="${esc(t.id)}">${esc(t.nome)}</option>`).join('')}</select>`
  return `<details class="lv-psc__tip"${p.ug.importoTipologie ? ' open' : ''}>
    <summary>Metodo A: importi per tipologia di opere</summary>
    <p class="dg-nota">Serve quando le fasi non hanno la manodopera dal computo. Le incidenze sono quelle tabellari; il totale dovrebbe essere l'importo dei lavori, ${eur(p.importoLavori)}${p.ug.importoTipologie ? diff ? ` (ora ${diff > 0 ? 'più' : 'meno'} ${eur(Math.abs(diff))})` : ' (coincide)' : ''}.</p>
    <div class="dg-righe">${scegli}</div>
    <table class="lv-ct-tab lv-psc__tab"><thead><tr><th>Opere</th><th>Tipologia</th><th class="lv-ct-n">Importo €</th><th class="lv-ct-n">Manod.</th><th class="lv-ct-n">Manodopera €</th></tr></thead><tbody>${righe}</tbody></table>
  </details>`
}

function costi(p: RiepilogoPsc): string {
  const c = p.costi
  if (!c.voci.length) {
    return `<p class="dg-nota">Nel computo ${esc(nomeRev(p.revisioneCosti))} non ci sono voci segnate come <b>oneri della sicurezza</b>: i costi della sicurezza si scrivono nel computo, con la sicurezza attivata sull'articolo; qui si raggruppano per voce dell'All. XV.${c.nonSegnate ? ` Ci sono ${c.nonSegnate} voci in una categoria «sicurezza» ma senza il segno: controllale.` : ''}</p>`
  }
  const sintesi = c.perLettera.map((y) => `<tr class="${y.lettera ? '' : 'is-avviso'}"><th>${y.lettera ? `${y.lettera})` : ''} ${esc(y.titolo)}</th><td class="lv-ct-n">${y.n || ''}</td><td class="lv-ct-n">${y.importo ? fmt(y.importo) : '—'}</td></tr>`).join('')
  const opzioni = (scelta: string | null): string => `<option value=""${scelta ? '' : ' selected'}>da classificare</option>${VOCI_XV.map((y) => `<option value="${y.lettera}"${scelta === y.lettera ? ' selected' : ''}>${y.lettera}) ${esc(y.titolo.slice(0, 48))}${y.titolo.length > 48 ? '…' : ''}</option>`).join('')}`
  const voci = [...c.voci].sort((a, b) => (a.lettera || 'z').localeCompare(b.lettera || 'z')).map((v) => `<tr>
      <td>${esc(v.codice)}</td><td>${esc(v.descrizione)}</td><td>${esc(v.um)}</td>
      <td class="lv-ct-n">${fmt(v.quantita)}</td><td class="lv-ct-n">${fmt(v.importo)}</td>
      <td><select onchange="${esc(`lvPscClasse(${q(v.codice)},this.value)`)}">${opzioni(v.lettera)}</select>${v.aMano && v.proposta !== v.lettera ? `<span class="lv-crono__avviso">scelta a mano (proposta: ${v.proposta ? `${v.proposta})` : 'nessuna'})</span>` : ''}</td>
    </tr>`).join('')
  return `<table class="lv-ct-tab lv-psc__sintesi"><tbody>${sintesi}<tr class="lv-psc__tot"><th>Totale dei costi della sicurezza (non soggetti a ribasso)</th><td></td><td class="lv-ct-n">${fmt(c.totale)}</td></tr></tbody></table>
    ${c.nonSegnate ? `<p class="dg-nota"><b>${c.nonSegnate} voci</b> sono in una categoria «sicurezza» ma non hanno il segno di oneri della sicurezza: non contano qui né nel quadro economico come sicurezza.</p>` : ''}
    <details class="lv-psc__voci"${c.voci.some((v) => !v.lettera) ? ' open' : ''}>
      <summary>Le ${c.voci.length} voci di sicurezza del computo, con la loro lettera</summary>
      <p class="dg-nota">La lettera è proposta dalla descrizione della voce; se non è giusta, si sceglie qui e resta per quell'articolo.</p>
      <table class="lv-ct-tab lv-psc__tab"><thead><tr><th>Codice</th><th>Descrizione</th><th>U.M.</th><th class="lv-ct-n">Quantità</th><th class="lv-ct-n">Importo €</th><th>Voce 4.1.1</th></tr></thead><tbody>${voci}</tbody></table>
    </details>`
}

/**
 * DA QUALI COMPUTI: le lavorazioni (fasi del cronoprogramma, uomini-giorno,
 * lavorazioni proposte nel PSC) e i costi della sicurezza. Il coordinatore ne ha
 * spesso due: il computo dei lavori del progettista (anche da XPWE) e il suo dei
 * soli costi della sicurezza. Da soli si scelgono bene; qui si cambiano.
 */
function computi(l: Lavoro, c: Cronoprogramma, p: RiepilogoPsc): string {
  const revs = [...l.revisioni].sort((a, b) => a.ordine - b.ordine)
  const opzioni = (scelta: string | undefined, auto: Revisione, chiave: string): string =>
    `<select class="ehb-input" onchange="lvCrSet('${chiave}',this.value)"><option value=""${scelta ? '' : ' selected'}>Automatico: ${esc(nomeRev(auto))}</option>${revs.map((x) => { const k = contenutoRevisione(x); return `<option value="${esc(x.id)}"${x.id === scelta ? ' selected' : ''}>${esc(nomeRev(x))} — ${k.lavorazioni} lavorazioni, ${k.sicurezza} di sicurezza</option>` }).join('')}</select>`
  const due = p.revisioneCosti.id !== p.revisione.id
  return `<section class="dg-sez">
    <h2>Da quali computi</h2>
    <p class="dg-nota">Le <b>lavorazioni</b> fanno le fasi del cronoprogramma, gli uomini-giorno e le schede proposte nel PSC; i <b>costi della sicurezza</b> la sezione 13. Possono venire dallo stesso computo o da due: per esempio il computo dei lavori del progettista importato da XPWE, e il tuo dei soli costi della sicurezza.${due ? ' <b>Ora sono due computi distinti.</b>' : ''}</p>
    <div class="dg-righe">
      <label class="dg-f" style="flex:1 1 320px"><span>Lavorazioni</span>${opzioni(c.revisione, p.revisione, 'revisione')}</label>
      <label class="dg-f" style="flex:1 1 320px"><span>Costi della sicurezza</span>${opzioni(c.revisioneCosti, p.revisioneCosti, 'revisioneCosti')}</label>
    </div>
  </section>`
}

export function paginaPsc(l: Lavoro, p: RiepilogoPsc | null): string {
  const testata = testataHtml({
    titolo: 'Riepilogo per il PSC',
    sottotitolo: p ? `${p.revisioneCosti.id === p.revisione.id ? `dal computo ${nomeRev(p.revisione)}` : `lavorazioni da ${nomeRev(p.revisione)}, costi da ${nomeRev(p.revisioneCosti)}`} e dal cronoprogramma · sezioni 12 e 13` : 'serve un computo',
    pastiglie: [{ testo: 'sicurezza', tono: 'fase' }],
    azioni: [p && { etichetta: 'Cronoprogramma →', onclick: "lvApri('pagina:cronoprogramma')", titolo: 'Da lì vengono date, durata e addetti' }],
    ...(p ? { stampa: { onclick: 'lvPscStampa()', titolo: 'Le tabelle delle sezioni 12 e 13 del PSC, con le voci dei costi della sicurezza' } } : {}),
  })
  if (!p) return `<section class="lv-page lv-dati">${testata}<div class="lv-body lv-dati__corpo"><p class="lv-nota">Il riepilogo per il PSC si fa dal computo e dal cronoprogramma: prima crea o importa un computo.</p></div></section>`
  const tab = (righe: [string, string][]): string => `<table class="lv-ct-tab lv-crono__riep"><tbody>${righe.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`
  const c = cronoDi(l)
  return `<section class="lv-page lv-dati">
    ${testata}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo">
      ${computi(l, c, p)}
      <section class="dg-sez">
        <h2>Sezione 12 · Entità presunta del cantiere</h2>
        <p class="dg-nota">Date, durata e addetti vengono dal cronoprogramma; le imprese dalle fasi o dal numero scritto qui.</p>
        ${tab(righeSezione12(p))}
        <div class="dg-righe">
          <label class="dg-f" style="flex:0 0 220px"><span>Imprese esecutrici previste (anche non contemporanee)</span><input class="ehb-input" data-k="cr:imprese" value="${num(c.imprese)}" placeholder="${p.crono.imprese.length || 1}" inputmode="numeric" onchange="lvCrSet('imprese',this.value)"></label>
        </div>
      </section>
      <section class="dg-sez">
        <h2>Uomini-giorno · tre stime a confronto</h2>
        <table class="lv-ct-tab lv-psc__ug"><thead><tr><th>Metodo</th><th class="lv-ct-n">U-g</th><th>Come</th></tr></thead><tbody>${righeUominiGiorno(p).map(([a, b, n], i, t) => `<tr${i === t.length - 1 ? ' class="lv-psc__tot"' : ''}><th>${esc(a)}</th><td class="lv-ct-n">${esc(b)}</td><td>${esc(n)}</td></tr>`).join('')}</tbody></table>
        ${tipologie(l, p)}
      </section>
      <section class="dg-sez">
        <h2>Sezione 13 · Costi della sicurezza per voce dell'All. XV, punto 4.1.1</h2>
        ${costi(p)}
      </section>
    </div>
  </section>`
}

/* ── La stampa ────────────────────────────────────────────────────────── */

const DA_COMPLETARE_TEMPI = `<p class="prose"><span class="bt-todo">da completare</span>: ${CRONO_DI_ALTRA_FASE}.</p>`

export function pscHTML(l: Lavoro, p: RiepilogoPsc, oggi: string): string {
  const dg = l.dati
  // i valori sono anche frasi (coordinatori, notifica): testo che va a capo, non .num che non va a capo
  // e si prenderebbe tutta la riga, lasciando la prima colonna larga una lettera
  const tab = (righe: [string, string][]): string => `<table class="dtable"><colgroup><col style="width:46%"><col></colgroup><tbody>${righe.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`
  const c = p.costi
  const dettaglio = c.perLettera.filter((y) => y.n).map((y) => {
    const voci = c.voci.filter((v) => v.lettera === y.lettera)
    return `<tr><td colspan="5"><b>${y.lettera ? `${y.lettera}) ` : ''}${esc(y.titolo)}</b></td></tr>${voci.map((v) => `<tr><td class="code">${esc(v.codice)}</td><td>${esc(v.descrizione)}</td><td>${esc(v.um)}</td><td class="num">${fmt(v.quantita)}</td><td class="num">${fmt(v.importo)}</td></tr>`).join('')}<tr><td></td><td><i>Totale ${y.lettera ? `voce ${y.lettera})` : 'non classificate'}</i></td><td></td><td></td><td class="num"><b>${fmt(y.importo)}</b></td></tr>`
  }).join('')
  const body = `
    <h2>Sezione 12 · Entità presunta del cantiere</h2>
    ${p.altraFase ? DA_COMPLETARE_TEMPI : `${tab(righeSezione12(p))}
    <h2>Uomini-giorno</h2>
    <table class="dtable"><colgroup><col style="width:28%"><col style="width:10%"><col></colgroup><thead><tr><th>Metodo</th><th class="num">U-g</th><th>Come</th></tr></thead><tbody>${righeUominiGiorno(p).map(([a, b, n]) => `<tr><td>${esc(a)}</td><td class="num">${esc(b)}</td><td>${esc(n)}</td></tr>`).join('')}</tbody></table>`}
    <h2>Sezione 13 · Stima dei costi della sicurezza (All. XV, punto 4)</h2>
    ${c.voci.length ? `<table class="dtable"><thead><tr><th>Voce dell'All. XV, punto 4.1.1</th><th class="num">Importo €</th></tr></thead><tbody>${c.perLettera.map((y) => `<tr><td>${y.lettera ? `${y.lettera}) ` : ''}${esc(y.titolo)}</td><td class="num">${y.importo ? fmt(y.importo) : '—'}</td></tr>`).join('')}<tr><td><b>Totale dei costi della sicurezza, non soggetti a ribasso</b></td><td class="num"><b>${fmt(c.totale)}</b></td></tr></tbody></table>
    <h2>Le voci, per voce dell'All. XV</h2>
    <table class="dtable"><thead><tr><th>Codice</th><th>Descrizione</th><th>U.M.</th><th class="num">Quantità</th><th class="num">Importo €</th></tr></thead><tbody>${dettaglio}</tbody></table>` : '<p class="note">Il computo non ha voci segnate come oneri della sicurezza.</p>'}
    <p class="note">Costi stimati in modo analitico per voci singole, dai prezzi del computo (All. XV, punto 4.1.3). Uomini-giorno: A dalle incidenze tabellari della manodopera per tipologia di opere, B dagli importi delle fasi per la loro incidenza, C dalle durate per gli addetti; si adotta la stima maggiore, a favore di sicurezza.</p>`
  return renderDocPage({
    tool: 'computo', brand: 'none',
    kicker: [dg.committente, dg.comune].filter(Boolean).join(' · ') || 'Piano di sicurezza e coordinamento',
    title: 'Riepilogo per il piano di sicurezza e coordinamento',
    sub: String(dg.oggetto || ''),
    headMeta: [...(p.revisioneCosti.id === p.revisione.id ? [{ k: 'Computo', v: nomeRev(p.revisione) }] : [{ k: 'Lavorazioni', v: nomeRev(p.revisione) }, { k: 'Costi della sicurezza', v: nomeRev(p.revisioneCosti) }]), ...(dg.cup ? [{ k: 'CUP', v: String(dg.cup) }] : []), { k: 'Data', v: String(dg.data || oggi) }],
    bodyHTML: body,
    footer: { fields: [{ k: 'Progettista', v: String(dg.progettista || '') }], disc: 'Valori delle sezioni 12 e 13 del PSC.', page: 'Riepilogo PSC' },
    docTitle: `Riepilogo PSC — ${dg.oggetto || 'Lavori'}`,
  })
}
