/**
 * LA PAGINA DEI CORRISPETTIVI PROFESSIONALI — sezione COMPUTO della sidebar.
 * Dall'alto, a tutta larghezza, nell'ordine in cui si lavora:
 *  1. le PARCELLE del lavoro (a base di gara, aggiudicata, ricalcolata, di
 *     perizia: shared/lavoro/parcelle.ts), e quella aperta con il suo nome;
 *  2. il CORRISPETTIVO: scritto a mano (quello del RUP o di gara: allora il
 *     calcolo resta chiuso, per confronto) o calcolato; sconto, cassa, IVA;
 *  3. le OPERE, una per categoria (Tavola Z-1), con da dove viene il valore;
 *  4. le PRESTAZIONI (Tavola Z-2) in una tabella con UNA COLONNA PER OPERA,
 *     come nei programmi di parcelle: in ogni casella la spunta e l'importo;
 *  5. il RIEPILOGO del D.M. 17/06/2016.
 * Da qui il totale va nel quadro economico di una revisione scelta: copiato, con
 * la parcella ricordata nella riga.
 *
 * Il calcolo è in src/shared/corrispettivi/calcolo.ts; qui solo HTML. Ogni campo
 * salva da solo (comandi lvCo… in comandi-corrispettivi.ts). Modulo PURO.
 */
import { testataHtml } from '../../shared/griglia'
import { renderDocPage } from '../../shared/doc/doc'
import { type Corrispettivi, type EsitoCorr, NOME_FASE_CORR, operaZ1, ripartizione } from '../../shared/corrispettivi/calcolo'
import { NOME_CATEGORIA, TAVOLA_Z1, TAVOLA_Z2 } from '../../shared/corrispettivi/tavole'
import { type Lavoro, type Parcella, MOTIVI_PARCELLA, categoriePrincipali, esitoParcella, nomeMotivo, nomeRevisione, parcelleDi, revisioniPerParcelle, valoreOpera } from '../../shared/lavoro'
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
  return `<select class="ehb-input" title="${esc(operaZ1(scelto)?.descrizione || scelto)}" onchange="${esc(`lvCoOpera(${i},'idOpera',this.value)`)}">${gruppi.map((g) => `<optgroup label="${esc(NOME_CATEGORIA[g])}">${TAVOLA_Z1.filter((o) => o.categoria === g).map((o) =>
    `<option value="${esc(o.id)}"${o.id === scelto ? ' selected' : ''}>${esc(`${o.id} — ${o.descrizione.slice(0, 70)}${o.descrizione.length > 70 ? '…' : ''} (G ${num(o.g)})`)}</option>`).join('')}</optgroup>`).join('')}</select>`
}

/** Quali gruppi di prestazioni sono aperti: quelli con prestazioni scelte (auto), tutti, nessuno. */
export type VistaPrestazioni = 'auto' | 'tutte' | 'nessuna'

/** La fonte del valore come la scelta della tendina: «mano», «computo:id», «differenza:id». */
const fonteScelta = (o: Corrispettivi['opere'][number]): string => (!o.fonte || o.fonte.da === 'mano' ? 'mano' : `${o.fonte.da}:${o.fonte.rev}`)

function sceltaFonte(l: Lavoro, i: number, o: Corrispettivi['opere'][number]): string {
  const revs = revisioniPerParcelle(l)
  const perizie = revs.filter((r) => r.tipo === 'perizia')
  const sc = fonteScelta(o)
  const opt = (v: string, t: string): string => `<option value="${esc(v)}"${v === sc ? ' selected' : ''}>${esc(t)}</option>`
  return `<select class="ehb-input" title="Da dove viene il valore dell'opera" onchange="${esc(`lvCoFonte(${i},this.value)`)}">
    ${opt('mano', 'scritto a mano')}
    ${revs.length ? `<optgroup label="Totale o categorie di una revisione">${revs.map((r) => opt(`computo:${r.id}`, nomeRevisione(r))).join('')}</optgroup>` : ''}
    ${perizie.length ? `<optgroup label="Variante: perizia − la revisione prima">${perizie.map((r) => opt(`differenza:${r.id}`, `${nomeRevisione(r)} − la revisione prima`)).join('')}</optgroup>` : ''}
  </select>`
}

/** Le categorie della revisione scelta: nessuna spuntata = tutta la revisione. */
function sceltaCategorie(l: Lavoro, i: number, o: Corrispettivi['opere'][number]): string {
  if (!o.fonte || o.fonte.da === 'mano') return ''
  const rev = o.fonte.rev
  const r = l.revisioni.find((x) => x.id === rev); if (!r) return ''
  const cat = Object.keys(categoriePrincipali(r)); if (!cat.length) return ''
  const scelte = new Set(o.fonte.categorie ?? [])
  return `<details class="lv-co__cat"><summary>${scelte.size ? `solo: ${esc([...scelte].join(', '))}` : 'tutte le categorie della revisione'}</summary><div class="lv-co__cat-el">${cat.map((c) =>
    `<label class="lv-co__spunta"><input type="checkbox"${scelte.has(c) ? ' checked' : ''} onchange="${esc(`lvCoCategoria(${i},${q(c)},this.checked)`)}"><span>${esc(c)}</span></label>`).join('')}</div></details>`
}

function tabellaOpere(l: Lavoro, p: Parcella, e: EsitoCorr): string {
  const righe = p.opere.map((o, i) => {
    const x = e.opere[i]
    const mano = !o.fonte || o.fonte.da === 'mano'
    const spiega = mano ? '' : (p.definita ? `definito il ${p.definita.il}` : valoreOpera(l, o).spiega)
    const valore = mano
      ? `<input class="ehb-input lv-co__num" value="${num(o.valore)}" placeholder="valore €" inputmode="decimal" title="Il valore dell'opera, in euro" onchange="${esc(`lvCoOpera(${i},'valore',this.value)`)}">`
      : `<div class="lv-co__v">${eur(x.v)}</div>${spiega ? `<div class="lv-nota">${esc(spiega)}</div>` : ''}`
    return `<tr${x.avviso ? ' class="is-warn"' : ''}>
      <td>${sceltaOpera(i, o.idOpera)}${x.avviso ? `<div class="lv-nota lv-qe__avviso">${esc(x.avviso)}</div>` : ''}</td>
      <td>${sceltaFonte(l, i, o)}${sceltaCategorie(l, i, o)}</td>
      <td>${valore}</td>
      <td><input class="ehb-input lv-co__num lv-co__num--corto" value="${num(o.gManuale)}" placeholder="${esc(num(x.g))}" inputmode="decimal" title="Vuoto = il G della Tavola Z-1" onchange="${esc(`lvCoOpera(${i},'gManuale',this.value)`)}"></td>
      <td class="lv-ct-n">${fmt(x.p * 100, 4)}%</td>
      <td><button class="ehb-icon-btn ehb-icon-btn--danger" title="Togli l'opera" onclick="${esc(`lvCoOperaTogli(${i})`)}"${p.opere.length === 1 ? ' disabled' : ''}>✕</button></td>
    </tr>`
  }).join('')
  return `<table class="lv-ct-tab lv-co__opere"><thead><tr><th>Opera (Tavola Z-1)</th><th>Valore da</th><th>Valore V</th><th>G</th><th class="lv-ct-n">P</th><th></th></tr></thead><tbody>${righe}</tbody></table>
    <div class="lv-qe__comandi"><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoOperaNuova()" title="Un'altra categoria d'opera della stessa parcella (strutture, impianti…), con il suo valore">＋ Opera</button></div>`
}

/**
 * LE PRESTAZIONI IN COLONNE: una riga per prestazione, una colonna per opera
 * (E.20, S.03, IA.01…) con la spunta e l'importo, e il totale della riga. La
 * spunta in testa alla riga accende o spegne la prestazione per tutte le opere.
 */
function prestazioni(p: Parcella, e: EsitoCorr, vista: VistaPrestazioni): string {
  const scelte = new Map(p.prestazioni.map((x) => [x.codice, x]))
  const opere = e.opere
  const imp = new Map<string, number>()
  const vDi = new Map<string, number>()
  for (const r of e.righe) { imp.set(`${r.codice}|${r.opera}`, r.compenso); vDi.set(`${r.codice}|${r.opera}`, r.v) }
  const testa = `<tr><th></th><th>Codice</th><th>Prestazione</th><th title="Q scritto a mano: vince sulla tavola, per tutte le opere">Q a mano</th>${opere.map((o) => `<th class="lv-ct-n" title="${esc(o.descrizione)}">${esc(o.idOpera)}<div class="lv-nota">${eur(o.v)}</div></th>`).join('')}<th class="lv-ct-n">Totale</th></tr>`
  return FASI_Z2.map(([fase, titolo]) => {
    const voci = TAVOLA_Z2.filter((x) => x.fase === fase)
    const attive = voci.filter((x) => scelte.has(x.codice)).length
    const aperto = vista === 'tutte' || (vista === 'auto' && (attive > 0 || (fase === 'b.III' && !p.prestazioni.length)))
    const totGruppo = voci.reduce((s, x) => s + opere.reduce((t, o) => t + (imp.get(`${x.codice}|${o.id}`) ?? 0), 0), 0)
    const righe = voci.map((z) => {
      const s = scelte.get(z.codice)
      const integratoEscluso = !!p.appaltoIntegrato && !ripartizione(z.codice, true).length
      const manuale = !!z.scaglioni || z.codice === 'QbII.08'
      const celle = opere.map((o) => {
        const qTav = o.categoria ? z.q[o.categoria] : undefined
        const accesa = !!s && (!s.opere || s.opere.includes(o.id))
        if (qTav == null && !manuale && !(accesa && s?.qManuale != null)) return '<td class="lv-ct-n lv-co__cella"><span class="lv-nota" title="Non prevista per questa categoria d\'opera">—</span></td>'
        const k = `${z.codice}|${o.id}`
        const vProprio = accesa && vDi.has(k) && vDi.get(k) !== o.v ? ` title="${esc(`V proprio della prestazione: ${eur(vDi.get(k)!)}`)}"` : ''
        return `<td class="lv-ct-n lv-co__cella"${vProprio}><label class="lv-co__spunta lv-co__spunta--cella"><input type="checkbox"${accesa ? ' checked' : ''} onchange="${esc(`lvCoCella(${q(z.codice)},${q(o.id)},this.checked)`)}"><span>${accesa ? eur(imp.get(k) ?? 0) : (qTav != null ? `Q ${num(qTav)}` : 'Q a mano')}</span></label></td>`
      }).join('')
      const tot = opere.reduce((t, o) => t + (imp.get(`${z.codice}|${o.id}`) ?? 0), 0)
      const varianti = z.codice === 'QcI.07' ? 'V = somma dei valori assoluti in più e in meno del quadro di raffronto (scegli per l\'opera la variante di una perizia).'
        : z.codice === 'QcI.08' ? 'V = importo lordo delle opere di nuova progettazione: le voci a nuovo prezzo della perizia. Si aggiunge a QcI.07.' : ''
      return `<tr${s ? ' class="is-ok"' : ''}>
        <td><input type="checkbox"${s ? ' checked' : ''} title="Per tutte le opere" onchange="${esc(`lvCoPrest(${q(z.codice)},this.checked)`)}"></td>
        <td class="lv-ct-cod">${esc(z.codice)}</td>
        <td>${esc(z.descrizione)}${z.scaglioni ? `<details class="lv-co__scaglioni"><summary>Q a scaglioni</summary><div class="lv-nota">${esc(z.scaglioni)}</div></details>` : ''}${varianti ? `<div class="lv-nota">${varianti}</div>` : ''}${integratoEscluso ? '<div class="lv-nota">Nell\'appalto integrato non si applica (All. I.13 art. 2 c. 3 lett. b).</div>' : ''}</td>
        <td>${s ? `<input class="ehb-input lv-co__num lv-co__num--corto" value="${num(s.qManuale)}" placeholder="${manuale ? 'Q' : 'tavola'}" inputmode="decimal" onchange="${esc(`lvCoQ(${q(z.codice)},this.value)`)}">` : ''}</td>
        ${celle}
        <td class="lv-ct-n"><b>${s ? eur(tot) : ''}</b></td>
      </tr>`
    }).join('')
    return `<details class="lv-co__fase"${aperto ? ' open' : ''}><summary>${esc(titolo)}${attive ? ` <span class="lv-nota">· ${attive} scelt${attive === 1 ? 'a' : 'e'} · ${eur(totGruppo)}</span>` : ''}</summary>
      <div class="lv-co__scorri"><table class="lv-ct-tab lv-co__prest"><thead>${testa}</thead><tbody>${righe}</tbody></table></div></details>`
  }).join('')
}

/** Le righe del prospetto finale, per la pagina e per la stampa. */
export function righeRiepilogo(e: EsitoCorr, c: Corrispettivi): [string, string, boolean?][] {
  if (e.manuale != null) {
    return [
      ['Corrispettivo scritto a mano (a base di gara, stimato dal RUP o pattuito)', eur(e.manuale), true],
      ...(e.sconto ? [[`Sconto / ribasso ${pct(e.scontoPct)}`, `− ${eur(e.sconto)}`] as [string, string]] : []),
      ['Corrispettivo, al netto di cassa e IVA', eur(e.totale), true],
      ...(e.calcolato ? [['Per confronto: il calcolo delle prestazioni darebbe (E + F + G)', eur(e.calcolato)] as [string, string]] : []),
    ]
  }
  return [
    ...e.perFase.map((f) => [NOME_FASE_CORR[f.fase], eur(f.importo)] as [string, string]),
    ['E — Compenso (CP = V × G × Q × P)', eur(e.compenso), true],
    ...(c.bim ? [['F — Incremento BIM 10% (All. I.13 art. 2 c. 5)', eur(e.bim)] as [string, string]] : []),
    [`G — Spese e oneri accessori ${pct(e.spesePct)}${c.spesePct == null ? ' (proposte per l\'importo delle opere)' : ''}`, eur(e.spese)],
    ...(e.sconto ? [[`H — Sconto / ribasso ${pct(e.scontoPct)}`, `− ${eur(e.sconto)}`] as [string, string]] : []),
    ['I — Corrispettivo, al netto di cassa e IVA', eur(e.totale), true],
  ]
}

/** Le revisioni il cui quadro economico ha una riga presa dalla parcella. */
const nelQE = (l: Lavoro, id: string): string[] => revisioniPerParcelle(l).filter((r) => r.qe?.righeB?.some((x) => x.parcella === id)).map(nomeRevisione)

function elencoParcelle(l: Lavoro, aperta: string | null): string {
  const pp = parcelleDi(l)
  const righe = pp.map((p) => {
    const e = esitoParcella(l, p)
    const qe = nelQE(l, p.id)
    return `<tr${p.id === aperta ? ' class="is-ok"' : ''}>
      <td><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="${esc(`lvCoApri(${q(p.id)})`)}" title="Apri la parcella">${p.id === aperta ? '▸ ' : ''}${esc(p.nome)}</button></td>
      <td>${esc(nomeMotivo(p.motivo))}</td>
      <td>${esc(p.data || '')}</td>
      <td class="lv-ct-n">${e.manuale != null ? '<span class="lv-nota">a mano</span>' : eur(e.totaleOpere)}</td>
      <td class="lv-ct-n"><b>${eur(e.totale)}</b></td>
      <td>${p.definita ? `definita il ${esc(p.definita.il)}` : '<span class="lv-nota">in bozza</span>'}</td>
      <td>${qe.length ? esc(qe.join(', ')) : '<span class="lv-nota">—</span>'}</td>
      <td class="lv-qe__azioni"><button class="ehb-icon-btn" title="Una parcella nuova copiata da questa (per il ricalcolo o la perizia)" onclick="${esc(`lvCoCopia(${q(p.id)})`)}">⧉</button><button class="ehb-icon-btn ehb-icon-btn--danger" title="Elimina la parcella (le righe del QE tengono il loro importo)" onclick="${esc(`lvCoTogli(${q(p.id)})`)}">✕</button></td>
    </tr>`
  }).join('')
  const nuova = `<select class="ehb-input lv-co__nuova" onchange="${esc('lvCoNuova(this.value);this.selectedIndex=0')}"><option value="">＋ Parcella nuova…</option>${MOTIVI_PARCELLA.map((m) => `<option value="${esc(m.id)}" title="${esc(m.nota)}">${esc(m.etichetta)}</option>`).join('')}</select>`
  return `<section class="dg-sez">
    <h2>Parcelle del lavoro</h2>
    <p class="dg-nota">I corrispettivi si calcolano più volte lungo l'iter: a base di gara (dal calcolo sommario del RUP), aggiudicati, ricalcolati sul progetto, per una perizia di variante. Ogni quadro economico prende le sue.</p>
    ${pp.length ? `<table class="lv-ct-tab lv-co__elenco"><thead><tr><th>Parcella</th><th>Motivo</th><th>Data</th><th class="lv-ct-n">Opere</th><th class="lv-ct-n">Corrispettivo</th><th>Stato</th><th>Nel QE di</th><th></th></tr></thead><tbody>${righe}</tbody></table>` : '<p class="lv-nota">Nessuna parcella: comincia da quella dell\'incarico.</p>'}
    <div class="lv-qe__comandi">${nuova}</div>
  </section>`
}

/** 1. La parcella aperta: nome, motivo, data, stato, e da qui il quadro economico. */
function testaParcella(l: Lavoro, p: Parcella, e: EsitoCorr): string {
  const revs = revisioniPerParcelle(l)
  const motivo = `<select class="ehb-input" onchange="${esc(`lvCoSet('motivo',this.value)`)}">${MOTIVI_PARCELLA.map((m) => `<option value="${esc(m.id)}"${m.id === p.motivo ? ' selected' : ''}>${esc(m.etichetta)}</option>`).join('')}</select>`
  const qe = revs.length && (p.prestazioni.length || e.manuale != null)
    ? `<select class="ehb-input lv-co__nuova" title="Spese tecniche = il corrispettivo di questa parcella, con cassa e IVA: l'importo si copia e la riga ricorda la parcella" onchange="${esc('lvCoQE(this.value);this.selectedIndex=0')}"><option value="">→ Porta nel quadro economico di…</option>${revs.map((r) => `<option value="${esc(r.id)}">${esc(nomeRevisione(r))}</option>`).join('')}</select>`
    : ''
  return `<section class="dg-sez lv-co__testa">
    <h2>${esc(p.nome)} <span class="lv-co__totale">${eur(e.totale)}</span> <span class="lv-nota">oltre cassa e IVA</span></h2>
    <div class="dg-righe">
      ${campo('Nome', input('nome', p.nome), '280px')}
      ${campo('Motivo', motivo, '260px')}
      ${campo('Data', input('data', p.data || '', 'placeholder="gg/mm/aaaa"'), '130px')}
    </div>
    <p class="dg-nota">${esc(MOTIVI_PARCELLA.find((m) => m.id === p.motivo)?.nota || '')}.</p>
    <div class="lv-qe__comandi">
      ${p.definita
        ? `<span class="lv-nota">Definita il ${esc(p.definita.il)}: i valori restano quelli anche se il computo cambia.</span> <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoRiapri()">Riapri</button>`
        : '<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoDefinisci()" title="Congela i valori: se il computo cambia, la parcella resta com\'è">Definisci</button>'}
      ${qe}
    </div>
  </section>`
}

/** 2. Il corrispettivo: scritto a mano o calcolato, e quello che si aggiunge o si toglie. */
function sezioneImporto(p: Parcella, e: EsitoCorr): string {
  return `<section class="dg-sez">
    <h2>Corrispettivo</h2>
    <p class="dg-nota">Se l'importo è già dato (stimato dal RUP a base di gara, o pattuito), scrivilo qui: vale lui, e il calcolo delle prestazioni sotto resta chiuso, solo per confronto. Vuoto = il corrispettivo è quello calcolato.</p>
    <div class="dg-righe">
      ${campo('Corrispettivo scritto a mano €', input('importoManuale', num(p.importoManuale), `placeholder="${esc(e.manuale != null ? '' : `calcolato: ${fmt(e.calcolato ?? r2c(e.compenso + e.bim + e.spese))}`)}" inputmode="decimal" title="Al netto di cassa e IVA, prima dello sconto"`), '240px')}
      ${campo('Sconto / ribasso %', input('scontoPct', num(p.scontoPct), 'inputmode="decimal" title="Il ribasso offerto in gara, o uno sconto"'), '140px')}
      ${campo('Cassa previdenziale %', input('cassaPct', num(p.cassaPct ?? 4), 'inputmode="decimal"'), '150px')}
      ${campo('IVA %', input('ivaPct', num(p.ivaPct ?? 22), 'inputmode="decimal"'), '90px')}
    </div>
  </section>`
}
const r2c = (n: number): number => Math.round(n * 100) / 100

export function paginaCorrispettivi(l: Lavoro, p: Parcella | null, vista: VistaPrestazioni = 'auto'): string {
  const e = p ? esitoParcella(l, p) : null
  const testata = testataHtml({
    titolo: 'Corrispettivi professionali',
    sottotitolo: `All. I.13 D.Lgs. 36/2023 · D.M. 17/06/2016${p ? ` · ${p.nome}` : ''} · si salva da solo`,
    pastiglie: [{ testo: 'computo', tono: 'fase' }],
    ...(p && (p.prestazioni.length || e?.manuale != null) ? { stampa: { onclick: 'lvCoStampa()', titolo: 'Il calcolo della parcella, da stampare o allegare' } } : {}),
  })
  if (!p || !e) {
    return `<section class="lv-page lv-dati">${testata}<div class="lv-body lv-dati__corpo lv-dati__corpo--largo lv-co">${elencoParcelle(l, null)}</div></section>`
  }
  const riep = righeRiepilogo(e, p)
  const calcolo = `
      <section class="dg-sez">
        <h2>Opere</h2>
        <p class="dg-nota">Una riga per categoria d'opera (edilizia, strutture, impianti…): il valore si scrive a mano o si prende da una revisione scelta, tutta o solo alcune categorie, o dalla variante di una perizia.</p>
        ${tabellaOpere(l, p, e)}
        <div class="dg-righe lv-co__condizioni">
          ${spunta('appaltoIntegrato', !!p.appaltoIntegrato, 'Appalto integrato: QbII.05 al PFTE, QbII.08 non si applica, QbIII.03-.04-.05-.07 metà al PFTE')}
          ${spunta('bim', !!p.bim, 'Progettazione in BIM: +10% sul compenso, prima delle spese')}
          ${campo('Spese e oneri accessori %', input('spesePct', num(p.spesePct), `placeholder="${esc(fmt(e.spesePct, 2))}" inputmode="decimal" title="Vuoto = quelle proposte per l'importo delle opere: 25% fino a 1 milione, 10% da 25 milioni, interpolate in mezzo"`), '200px')}
        </div>
      </section>
      <section class="dg-sez">
        <h2>Prestazioni</h2>
        <p class="dg-nota">Una colonna per opera: la spunta nella casella accende la prestazione per quell'opera, quella in testa alla riga per tutte. Il Q è quello della Tavola Z-2 per la categoria dell'opera; le prestazioni a scaglioni lo chiedono a mano.</p>
        <div class="lv-qe__comandi">
          <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoTipiche('pfte')">＋ PFTE</button>
          <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoTipiche('esecutivo')">＋ Esecutivo</button>
          <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoTipiche('dl')">＋ Direzione lavori</button>
          <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoTipiche('cse')">＋ Coordinamento sicurezza</button>
          <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoTipiche('variante')" title="QcI.07 e QcI.08, per la parcella della perizia">＋ Variante</button>
          <span class="lv-co__spazio"></span>
          <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoVista('tutte')">Apri tutto</button>
          <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoVista('nessuna')">Chiudi tutto</button>
        </div>
        ${prestazioni(p, e, vista)}
      </section>`
  return `<section class="lv-page lv-dati">
    ${testata}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo lv-co">
      ${elencoParcelle(l, p.id)}
      ${testaParcella(l, p, e)}
      <fieldset class="lv-co__corpo"${p.definita ? ' disabled' : ''}>
        ${sezioneImporto(p, e)}
        ${e.manuale != null
          ? `<details class="lv-co__dettaglio"${vista === 'tutte' ? ' open' : ''}><summary>Calcolo dettagliato, per confronto${e.calcolato ? ` — darebbe ${eur(e.calcolato)}` : ''}</summary>${calcolo}</details>`
          : calcolo}
      </fieldset>
      <section class="dg-sez">
        <h2>Riepilogo</h2>
        ${e.avvisi.length && e.manuale == null ? `<p class="dg-nota lv-qe__avviso">${e.avvisi.map(esc).join('; ')}</p>` : ''}
        <table class="lv-cfr lv-ct-quadro"><tbody>${riep.map(([k, v, forte]) => `<tr${forte ? ' class="is-ok"' : ''}><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
        <p class="dg-nota">Le tavole Z-1 e Z-2 sono quelle del foglio di calcolo delle parcelle dello studio: per un dubbio fa fede il D.M. 17/06/2016. Le regole di ripartizione fra PFTE ed esecutivo e la maggiorazione BIM sono quelle dell'All. I.13.</p>
      </section>
    </div>
  </section>`
}

const CSS_STAMPA = '.co-fase td{background:color-mix(in srgb,var(--accent) 8%,transparent);font-weight:600}'

/** La stampa: opere, prestazioni con V, G, Q, P e compenso, e il prospetto finale. */
export function corrispettiviHTML(l: Lavoro, c: Parcella, e: EsitoCorr, oggi: string): string {
  const dg = l.dati
  const spiega = (id: string): string => { const o = c.opere.find((x) => x.id === id); return o?.fonte && o.fonte.da !== 'mano' ? valoreOpera(l, o).spiega : 'a mano' }
  const opere = e.opere.map((o) => `<tr><td class="code">${esc(o.idOpera)}</td><td>${esc(o.descrizione)}<span class="sub">valore: ${esc(spiega(o.id))}</span></td><td class="num">${eur(o.v)}</td><td class="num">${num(o.g)}</td><td class="num">${fmt(o.p * 100, 4)}%</td></tr>`).join('')
  const righe = e.righe.map((r) => `<tr><td class="code">${esc(r.codice)}</td><td>${esc(r.descrizione)}${r.avviso ? `<span class="sub">${esc(r.avviso)}</span>` : ''}</td><td class="code">${esc(r.idOpera)}</td><td class="num">${eur(r.v)}</td><td class="num">${num(r.q)}</td><td class="num">${eur(r.compenso)}</td><td>${esc(r.fasi.map((f) => NOME_FASE_CORR[f.fase]).join(' / ') || 'esclusa')}</td></tr>`).join('')
  const dettaglio = e.manuale == null || e.righe.length
  const body = `<style>${CSS_STAMPA}</style>
    ${dettaglio ? `${e.manuale != null ? '<p class="note">Il corrispettivo è scritto a mano; il calcolo delle prestazioni che segue è solo per confronto.</p>' : ''}
    <h2 class="sec-h">Opere</h2>
    <table class="dtable"><thead><tr><th>ID</th><th>Opera</th><th class="num">V</th><th class="num">G</th><th class="num">P</th></tr></thead><tbody>${opere}</tbody></table>
    <h2 class="sec-h">Prestazioni</h2>
    <table class="dtable"><thead><tr><th>Codice</th><th>Prestazione</th><th>Opera</th><th class="num">V</th><th class="num">Q</th><th class="num">Compenso</th><th>Fase</th></tr></thead><tbody>${righe}</tbody></table>` : ''}
    <h2 class="sec-h">Prospetto</h2>
    <table class="dtable"><tbody>${righeRiepilogo(e, c).map(([k, v, forte]) => `<tr${forte ? ' class="tot"' : ''}><td>${esc(k)}</td><td class="num">${esc(v)}</td></tr>`).join('')}</tbody></table>
    <p class="note">CP = V × G × Q × P, con P = 0,03 + 10 / V<sup>0,4</sup> (D.M. 17/06/2016). Ripartizione delle aliquote fra le fasi secondo l'All. I.13 art. 2 del D.Lgs. 36/2023${c.appaltoIntegrato ? ', nel caso dell\'appalto integrato' : ''}. Importi al netto del contributo previdenziale (${num(c.cassaPct ?? 4)}%) e dell'IVA (${num(c.ivaPct ?? 22)}%).</p>`
  return renderDocPage({
    tool: 'computo', brand: 'none',
    kicker: [dg.committente, dg.comune].filter(Boolean).join(' · ') || 'Corrispettivi',
    title: `Calcolo dei corrispettivi professionali — ${c.nome}`,
    sub: String(dg.oggetto || ''),
    headMeta: [{ k: 'Data', v: esc(c.data || oggi) }, { k: 'Parcella', v: esc(nomeMotivo(c.motivo)) }, { k: 'Totale opere', v: eur(e.totaleOpere) }],
    bodyHTML: body,
    footer: { fields: [{ k: 'Corrispettivo', v: eur(e.totale) }], disc: 'Calcolo dei corrispettivi per i servizi di ingegneria e architettura (All. I.13 D.Lgs. 36/2023; D.M. 17/06/2016).', page: 'Corrispettivi' },
    docTitle: `Corrispettivi — ${dg.oggetto || 'Lavori'}`,
  })
}

