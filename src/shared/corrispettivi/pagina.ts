/**
 * LA PAGINA DEI CORRISPETTIVI PROFESSIONALI, una per due posti: Lavoro (sezione COMPUTO della
 * sidebar) e lo strumento Corrispettivi. Dall'alto, nell'ordine in cui si lavora:
 *  1. le PARCELLE (a base di gara, aggiudicata, ricalcolata, di perizia), e quella aperta;
 *  2. il CORRISPETTIVO: scritto a mano (quello del RUP o di gara: allora il
 *     calcolo resta chiuso, per confronto) o calcolato; sconto, cassa, IVA;
 *  3. le OPERE, una per categoria (Tavola Z-1), con il loro valore;
 *  4. le PRESTAZIONI (Tavola Z-2) in una tabella con UNA COLONNA PER OPERA,
 *     come nei programmi di parcelle: in ogni casella la spunta e l'importo;
 *  5. il RIEPILOGO del D.M. 17/06/2016.
 *
 * Quello che c'è solo con un computo (da quale revisione viene un valore, il quadro economico) arriva in
 * `AmbienteParcelle.lavoro`: senza, quelle colonne non ci sono. Il calcolo è in calcolo.ts; qui solo
 * HTML. Ogni campo salva da solo (comandi lvCo… in comandi.ts). Modulo PURO.
 */
import { type Pastiglia, testataHtml, titoloRiquadro } from '../griglia'
import { renderDocPage } from '../doc/doc'
import { type Corrispettivi, type EsitoCorr, type FaseCodice, NOME_FASE_CORR, contabilitaDaScegliere, operaZ1, perOpera, qContabilita, ripartizione } from './calcolo'
import { campo, esc, eur, fmt, num, pct, q } from './formati'
import { corpoCtu, stampaCtu } from './ctu-pagina'
import { corpoPrivata, stampaPrivata } from './privata-pagina'
import { NOME_CATEGORIA, TAVOLA_Z1, TAVOLA_Z2 } from './tavole'
import { type Parcella, type Valuta, MOTIVI_PARCELLA, esitoDi, nomeMotivo } from './parcelle'

export { eur, fmt } from './formati'

/** Chi tiene le parcelle, e che cosa sa: i dati per la stampa, da dove viene un valore. */
export interface AmbienteParcelle {
  /** C'è Documenti: da una parcella CTU si va all'istanza di liquidazione. */
  istanza?: boolean
  parcelle: Parcella[]
  dati: { oggetto?: unknown; committente?: unknown; comune?: unknown }
  valuta: Valuta
  /** Solo dentro un lavoro: le revisioni da cui prendere i valori, e il quadro economico (HTML già pronto). */
  lavoro?: {
    /** La scelta della fonte di un'opera, con le sue categorie. */
    fonte: (i: number, o: Corrispettivi['opere'][number]) => string
    /** I quadri economici che hanno una riga presa dalla parcella. */
    nelQE: (id: string) => string[]
    /** «Porta nel quadro economico di…», o niente se non c'è una revisione. */
    portaNelQE: () => string
  }
  pastiglie?: Pastiglia[]
  /** Un riquadro in cima alla pagina (una parcella da sola: per chi è). */
  prima?: string
}

/** Il Q, anche medio: al più cinque decimali. */
const numQ = (n: number): string => num(Math.round(n * 1e5) / 1e5)
/** «0,06 fino a € 500.000,00 e 0,012 su € 734.567,89», quando gli scaglioni sono due. */
const dettaScaglioni = (s: EsitoCorr['righe'][number]['scaglioni']): string => (s && s.length > 1 ? `Q medio: ${num(s[0]!.q)} fino a ${eur(s[0]!.v)}, ${num(s[1]!.q)} sull'eccedenza di ${eur(s[1]!.v)}` : '')

/** I gruppi della Tavola Z-2 che servono a un lavoro: progetto, esecuzione, verifiche. */
const FASI_Z2: [string, string][] = [
  ['b.I', 'b.I — Progetto preliminare (va al PFTE)'], ['b.II', 'b.II — Progetto definitivo (va al PFTE, salvo QbII.05)'], ['b.III', 'b.III — Progetto esecutivo'],
  ['c.I', 'c.I — Esecuzione dei lavori (DL, contabilità, CSE)'], ['d.I', 'd.I — Verifiche e collaudi'], ['e.I', 'e.I — Monitoraggi'],
  ['a.I', 'a.I — Studi di fattibilità'], ['a.II', 'a.II — Stime e valutazioni'], ['a.III', 'a.III — Rilievi, studi e analisi'], ['a.IV', 'a.IV — Piani'],
]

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

function tabellaOpere(a: AmbienteParcelle, p: Parcella, e: EsitoCorr): string {
  const righe = p.opere.map((o, i) => {
    const x = e.opere[i]
    const mano = !a.lavoro || !o.fonte || o.fonte.da === 'mano'
    const spiega = mano ? '' : (p.definita ? `definito il ${p.definita.il}` : a.valuta(o).spiega)
    const valore = mano
      ? `<input class="ehb-input lv-co__num" value="${num(o.valore)}" placeholder="valore €" inputmode="decimal" title="Il valore dell'opera, in euro" onchange="${esc(`lvCoOpera(${i},'valore',this.value)`)}">`
      : `<div class="lv-co__v">${eur(x.v)}</div>${spiega ? `<div class="lv-nota">${esc(spiega)}</div>` : ''}`
    return `<tr${x.avviso ? ' class="is-warn"' : ''}>
      <td>${sceltaOpera(i, o.idOpera)}${x.avviso ? `<div class="lv-nota lv-qe__avviso">${esc(x.avviso)}</div>` : ''}</td>
      ${a.lavoro ? `<td>${a.lavoro.fonte(i, o)}</td>
      ` : ''}<td>${valore}</td>
      <td><input class="ehb-input lv-co__num lv-co__num--corto" value="${num(o.gManuale)}" placeholder="${esc(num(x.g))}" inputmode="decimal" title="Vuoto = il G della Tavola Z-1" onchange="${esc(`lvCoOpera(${i},'gManuale',this.value)`)}"></td>
      <td class="lv-ct-n">${fmt(x.p * 100, 4)}%</td>
      <td><button class="ehb-icon-btn ehb-icon-btn--danger" title="Togli l'opera" onclick="${esc(`lvCoOperaTogli(${i})`)}"${p.opere.length === 1 ? ' disabled' : ''}>✕</button></td>
    </tr>`
  }).join('')
  return `<table class="lv-ct-tab lv-co__opere${a.lavoro ? '' : ' lv-co__opere--sole'}"><thead><tr><th>Opera (Tavola Z-1)</th>${a.lavoro ? '<th>Valore da</th>' : ''}<th>Valore V</th><th>G</th><th class="lv-ct-n">P</th><th></th></tr></thead><tbody>${righe}</tbody></table>
    <div class="lv-qe__comandi"><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoOperaNuova()" title="Un'altra categoria d'opera della stessa parcella (strutture, impianti…), con il suo valore">＋ Opera</button></div>`
}

/**
 * LE PRESTAZIONI IN COLONNE: una riga per prestazione, una colonna per opera
 * (E.20, S.03, IA.01…) con la spunta e l'importo, e il totale della riga. La
 * spunta in testa alla riga accende o spegne la prestazione per tutte le opere.
 */
function prestazioni(p: Parcella, e: EsitoCorr, vista: VistaPrestazioni, daRevisioni: boolean): string {
  const scelte = new Map(p.prestazioni.map((x) => [x.codice, x]))
  const opere = e.opere
  const imp = new Map<string, number>()
  const vDi = new Map<string, number>()
  const scagl = new Map(e.righe.map((r) => [`${r.codice}|${r.opera}`, dettaScaglioni(r.scaglioni)]))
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
      const contabilita = z.codice === 'QcI.09' || z.codice === 'QcI.10'
      const manuale = (!!z.scaglioni && !contabilita) || z.codice === 'QbII.08'
      const celle = opere.map((o) => {
        const qTav = (o.categoria ? z.q[o.categoria] : undefined) ?? qContabilita(z.codice, o.categoria, o.v, p.contabilita143)?.q
        const accesa = !!s && (!s.opere || s.opere.includes(o.id))
        if (qTav == null && !manuale && !(accesa && s?.qManuale != null)) return '<td class="lv-ct-n lv-co__cella"><span class="lv-nota" title="Non prevista per questa categoria d\'opera">—</span></td>'
        const k = `${z.codice}|${o.id}`
        const vProprio = accesa && vDi.has(k) && vDi.get(k) !== o.v ? ` title="${esc(`V proprio della prestazione: ${eur(vDi.get(k)!)}`)}"` : accesa && scagl.get(k) ? ` title="${esc(scagl.get(k))}"` : ''
        return `<td class="lv-ct-n lv-co__cella"${vProprio}><label class="lv-co__spunta lv-co__spunta--cella"><input type="checkbox"${accesa ? ' checked' : ''} onchange="${esc(`lvCoCella(${q(z.codice)},${q(o.id)},this.checked)`)}"><span>${accesa ? eur(imp.get(k) ?? 0) : (qTav != null ? `Q ${numQ(qTav)}` : 'Q a mano')}</span></label></td>`
      }).join('')
      const tot = opere.reduce((t, o) => t + (imp.get(`${z.codice}|${o.id}`) ?? 0), 0)
      const varianti = z.codice === 'QcI.07' ? `V = somma dei valori assoluti in più e in meno del quadro di raffronto (${daRevisioni ? 'scegli per l\'opera la variante di una perizia' : 'scrivila come valore dell\'opera'}).`
        : contabilita ? 'Il Q si calcola da solo, scaglione per scaglione, sul valore di ogni opera. A misura o a corpo: scegli quella del contratto.'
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

function elencoParcelle(a: AmbienteParcelle, aperta: string | null): string {
  const pp = a.parcelle
  const righe = pp.map((p) => {
    const e = esitoDi(p, a.valuta)
    const qe = a.lavoro?.nelQE(p.id) ?? []
    return `<tr${p.id === aperta ? ' class="is-ok"' : ''}>
      <td><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="${esc(`lvCoApri(${q(p.id)})`)}" title="Apri la parcella">${p.id === aperta ? '▸ ' : ''}${esc(p.nome)}</button></td>
      <td>${esc(nomeMotivo(p.motivo))}</td>
      <td>${esc(p.data || '')}</td>
      <td class="lv-ct-n">${p.privata || p.ctu ? '<span class="lv-nota">—</span>' : e.manuale != null ? '<span class="lv-nota">a mano</span>' : eur(e.totaleOpere)}</td>
      <td class="lv-ct-n"><b>${eur(e.totale)}</b></td>
      <td>${p.definita ? `definita il ${esc(p.definita.il)}` : '<span class="lv-nota">in bozza</span>'}</td>
${a.lavoro ? `      <td>${qe.length ? esc(qe.join(', ')) : '<span class="lv-nota">—</span>'}</td>
` : ''}      <td class="lv-qe__azioni"><button class="ehb-icon-btn" title="Una parcella nuova copiata da questa (per il ricalcolo o la perizia)" onclick="${esc(`lvCoCopia(${q(p.id)})`)}">⧉</button><button class="ehb-icon-btn ehb-icon-btn--danger" title="Elimina la parcella${a.lavoro ? ' (le righe del QE tengono il loro importo)' : ''}" onclick="${esc(`lvCoTogli(${q(p.id)})`)}">✕</button></td>
    </tr>`
  }).join('')
  const nuova = `<select class="ehb-input lv-co__nuova" onchange="${esc('lvCoNuova(this.value);this.selectedIndex=0')}"><option value="">＋ Parcella nuova…</option>${MOTIVI_PARCELLA.map((m) => `<option value="${esc(m.id)}" title="${esc(m.nota)}">${esc(m.etichetta)}</option>`).join('')}<option value="privato" title="il compenso concordato con il cliente: a corpo, a percentuale, a ore, a prestazione">Incarico privato</option><option value="ctu" title="il compenso liquidato dal giudice, dalle tabelle del D.M. 30/05/2002 o a vacazioni">Consulenza d\'ufficio (CTU)</option></select><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoDaFile()" title="Copia le parcelle di un altro file .quadra, con gli stessi importi">⇩ Parcella da un file…</button>`
  return `<section class="dg-sez">
    ${titoloRiquadro(a.lavoro ? 'Parcelle del lavoro' : 'Parcelle', nuova)}
    <p class="dg-nota">I corrispettivi si calcolano più volte lungo l'iter: a base di gara (dal calcolo sommario del RUP), aggiudicati, ricalcolati sul progetto, per una perizia di variante.${a.lavoro ? ' Ogni quadro economico prende le sue.' : ''}</p>
    ${pp.length ? `<table class="lv-ct-tab lv-co__elenco"><thead><tr><th>Parcella</th><th>Motivo</th><th>Data</th><th class="lv-ct-n">Opere</th><th class="lv-ct-n">Corrispettivo</th><th>Stato</th>${a.lavoro ? '<th>Nel QE di</th>' : ''}<th></th></tr></thead><tbody>${righe}</tbody></table>` : '<p class="lv-nota">Nessuna parcella: comincia da quella dell\'incarico.</p>'}
  </section>`
}

/** 1. La parcella aperta: nome, motivo, data, stato, e da qui il quadro economico. */
function testaParcella(a: AmbienteParcelle, p: Parcella, e: EsitoCorr): string {
  const motivo = `<select class="ehb-input" onchange="${esc(`lvCoSet('motivo',this.value)`)}">${MOTIVI_PARCELLA.map((m) => `<option value="${esc(m.id)}"${m.id === p.motivo ? ' selected' : ''}>${esc(m.etichetta)}</option>`).join('')}</select>`
  const qe = p.ctu ? (a.istanza ? `<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoIstanza()" title="La domanda al giudice, con questi importi e la nota delle spese">→ Istanza di liquidazione</button>` : '') : a.lavoro && pronta(p, e) ? a.lavoro.portaNelQE() : ''
  return `<section class="dg-sez lv-co__testa">
    <h2>${esc(p.nome)} <span class="lv-co__totale">${eur(e.totale)}</span> <span class="lv-nota">oltre cassa e IVA</span></h2>
    <div class="dg-righe">
      ${campo('Nome', input('nome', p.nome), '280px')}
      ${p.privata || p.ctu ? '' : campo('Motivo', motivo, '260px')}
      ${campo('Data', input('data', p.data || '', 'placeholder="gg/mm/aaaa"'), '130px')}
    </div>
    <p class="dg-nota">${esc(p.ctu ? 'Una consulenza per il giudice: il compenso lo liquida lui, con le tabelle o a vacazioni' : p.privata ? 'Un incarico privato: il compenso è quello concordato con il cliente' : MOTIVI_PARCELLA.find((m) => m.id === p.motivo)?.nota || '')}.</p>
    <div class="lv-qe__comandi">
      ${p.definita
        ? `<span class="lv-nota">Definita il ${esc(p.definita.il)}: i valori restano quelli${a.lavoro ? ' anche se il computo cambia' : ', finché non la riapri'}.</span> <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoRiapri()">Riapri</button>`
        : `<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoDefinisci()" title="Congela i valori: ${a.lavoro ? 'se il computo cambia, la parcella resta com\'è' : 'per cambiarli bisogna riaprirla'}">Definisci</button>`}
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
/** C'è qualcosa da stampare e da portare nel quadro economico? */
const pronta = (p: Parcella, e: EsitoCorr | null): boolean => (p.privata || p.ctu ? !!e?.totale : !!p.prestazioni.length || e?.manuale != null)
const r2c = (n: number): number => Math.round(n * 100) / 100

export function paginaParcelle(a: AmbienteParcelle, p: Parcella | null, vista: VistaPrestazioni = 'auto'): string {
  const e = p ? esitoDi(p, a.valuta) : null
  const testata = testataHtml({
    titolo: 'Corrispettivi professionali',
    sottotitolo: `${p?.ctu ? 'Consulenza d\'ufficio · D.P.R. 115/2002' : p?.privata ? 'Incarico privato' : 'All. I.13 D.Lgs. 36/2023 · D.M. 17/06/2016'}${p && p.nome !== nomeMotivo('privato') && p.nome !== nomeMotivo('ctu') ? ` · ${p.nome}` : ''} · si salva da solo`,
    ...(a.pastiglie ? { pastiglie: a.pastiglie } : {}),
    ...(p && pronta(p, e) ? { stampa: { onclick: 'lvCoStampa()', titolo: 'Il calcolo della parcella, da stampare o allegare' } } : {}),
  })
  if (!p || !e) {
    return `<section class="lv-page lv-dati">${testata}<div class="lv-body lv-dati__corpo lv-dati__corpo--largo lv-co">${a.prima ?? ''}${elencoParcelle(a, null)}</div></section>`
  }
  if (p.privata || p.ctu) {
    return `<section class="lv-page lv-dati">${testata}<div class="lv-body lv-dati__corpo lv-dati__corpo--largo lv-co">
      ${a.prima ?? ''}${elencoParcelle(a, p.id)}
      ${testaParcella(a, p, e)}
      ${p.ctu ? corpoCtu(p, e) : corpoPrivata(a, p, e)}
    </div></section>`
  }
  const riep = righeRiepilogo(e, p)
  const calcolo = `
      <section class="dg-sez">
        <h2>Opere</h2>
        <p class="dg-nota">Una riga per categoria d'opera (edilizia, strutture, impianti…): ${a.lavoro ? 'il valore si scrive a mano o si prende da una revisione scelta, tutta o solo alcune categorie, o dalla variante di una perizia' : 'accanto, il suo valore in euro'}.</p>
        ${tabellaOpere(a, p, e)}
        <div class="dg-righe lv-co__condizioni">
          ${spunta('appaltoIntegrato', !!p.appaltoIntegrato, 'Appalto integrato: QbII.05 al PFTE, QbII.08 non si applica, QbIII.03-.04-.05-.07 metà al PFTE')}
          ${spunta('bim', !!p.bim, 'Progettazione in BIM: +10% sul compenso, prima delle spese')}
          ${p.contabilita143 || contabilitaDaScegliere(p, e) ? spunta('contabilita143', !!p.contabilita143, 'Contabilità a misura oltre 500.000 €, edilizia e strutture: Q 0,12 come nel D.M. 143/2013. Il D.M. 17/06/2016 dice 0,012, per il Consiglio Nazionale degli Ingegneri un refuso (circolare 893/2022)') : ''}
          ${campo('Spese e oneri accessori %', input('spesePct', num(p.spesePct), `placeholder="${esc(fmt(e.spesePct, 2))}" inputmode="decimal" title="Vuoto = quelle proposte per l'importo delle opere: 25% fino a 1 milione, 10% da 25 milioni, interpolate in mezzo"`), '200px')}
        </div>
      </section>
      <section class="dg-sez">
        ${titoloRiquadro('Prestazioni', '<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoTipiche(\'pfte\')">＋ PFTE</button><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoTipiche(\'esecutivo\')">＋ Esecutivo</button><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoTipiche(\'dl\')">＋ Direzione lavori</button><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoTipiche(\'cse\')">＋ Coordinamento sicurezza</button><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoTipiche(\'variante\')" title="QcI.07 e QcI.08, per la parcella della perizia">＋ Variante</button><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoVista(\'tutte\')">Apri tutto</button><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvCoVista(\'nessuna\')">Chiudi tutto</button>')}
        <p class="dg-nota">Una colonna per opera: la spunta nella casella accende la prestazione per quell'opera, quella in testa alla riga per tutte. Il Q è quello della Tavola Z-2 per la categoria dell'opera; la contabilità dei lavori lo calcola a scaglioni; le altre prestazioni a scaglioni lo chiedono a mano.</p>
        ${prestazioni(p, e, vista, !!a.lavoro)}
      </section>`
  return `<section class="lv-page lv-dati">
    ${testata}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo lv-co">
      ${a.prima ?? ''}${elencoParcelle(a, p.id)}
      ${testaParcella(a, p, e)}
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

const CSS_STAMPA = `.co-fase td{background:color-mix(in srgb,var(--accent) 8%,transparent);font-weight:600}
  .co-cat{margin-bottom:6mm} .dtable.co-cat thead tr.co-cat__t th{font:600 3.2mm/1.3 var(--sans);letter-spacing:0;text-transform:none;color:var(--ink);border-bottom:none;padding-bottom:.5mm}
  .co-cat__t span{font-weight:400;color:var(--ink-soft)} .co-cat tr.tot{break-before:avoid;page-break-before:avoid}
  .dtable.co-pro th,.dtable.co-pro td{padding-left:1.5mm;padding-right:1.5mm} .dtable.co-pro thead th{letter-spacing:.02em}`

/** I nomi corti delle fasi, per le colonne del prospetto. */
const FASE_CORTA: Record<FaseCodice, string> = {
  pianificazione: 'Pianif.', propedeutiche: 'Propedeut.', pfte: 'PFTE', esecutivo: 'Esecutivo', esecuzione: 'Esecuzione', verifiche: 'Verifiche', monitoraggi: 'Monitoraggi',
}

/** L'elenco delle prestazioni, una tabella per categoria d'opera: prima tutta una, poi le altre. */
function prestazioniPerOpera(e: EsitoCorr): string {
  return perOpera(e).map(({ opera: o, righe, compenso }) => `<table class="dtable co-cat"><thead>
      <tr class="co-cat__t"><th colspan="5">${esc(o.idOpera)}${o.categoria ? ` — ${esc(NOME_CATEGORIA[o.categoria])}` : ''} <span>· V ${eur(o.v)} · G ${num(o.g)} · P ${fmt(o.p * 100, 4)}%</span></th></tr>
      <tr><th>Codice</th><th>Prestazione</th><th>Fase</th><th class="num">Q</th><th class="num">Compenso</th></tr></thead><tbody>${righe.map((r) => {
    const note = [r.v !== o.v ? `V proprio della prestazione: ${eur(r.v)} (P ${fmt(r.p * 100, 4)}%)` : '', dettaScaglioni(r.scaglioni), r.avviso ?? ''].filter(Boolean)
    return `<tr><td class="code">${esc(r.codice)}</td><td>${esc(r.descrizione)}${note.map((n) => `<span class="sub">${esc(n)}</span>`).join('')}</td><td>${esc(r.fasi.map((f) => NOME_FASE_CORR[f.fase]).join(' / ') || 'esclusa')}</td><td class="num">${numQ(r.q)}</td><td class="num">${eur(r.compenso)}</td></tr>`
  }).join('')}<tr class="tot"><td colspan="4">Compenso ${esc(o.idOpera)}</td><td class="num">${eur(compenso)}</td></tr></tbody></table>`).join('')
}

/** Il prospetto per categoria: il compenso fase per fase, poi fino al corrispettivo. Con una categoria sola non serve. */
function prospettoPerOpera(e: EsitoCorr): string {
  const quote = perOpera(e)
  if (quote.length < 2) return ''
  const cat = (x: (typeof quote)[number]): string => `<td><b>${esc(x.opera.idOpera)}</b>${x.opera.categoria ? ` ${esc(NOME_CATEGORIA[x.opera.categoria])}` : ''}</td>`
  const euro = (n: number): string => (n < 0 ? `− ${eur(-n)}` : eur(n))
  const tabella = (colonne: string[], righe: number[][], totali: number[]): string => `<table class="dtable intera co-pro"><thead><tr><th>Categoria</th>${colonne.map((c) => `<th class="num">${esc(c)}</th>`).join('')}</tr></thead><tbody>${quote.map((x, i) =>
    `<tr>${cat(x)}${righe[i]!.map((n) => `<td class="num">${euro(n)}</td>`).join('')}</tr>`).join('')}<tr class="tot"><td>Totale</td>${totali.map((n) => `<td class="num">${euro(n)}</td>`).join('')}</tr></tbody></table>`
  const fasi = e.perFase.map((f) => f.fase)
  const perFasi = tabella([...fasi.map((f) => FASE_CORTA[f]), 'Compenso'], quote.map((x) => [...fasi.map((f) => x.perFase[f] ?? 0), x.compenso]), [...e.perFase.map((f) => f.importo), e.compenso])
  // il corrispettivo scritto a mano non si divide: resta il compenso del calcolo, per confronto
  if (e.manuale != null) return `<h2 class="sec-h">Compenso per categoria</h2>${perFasi}`
  const voci: [string, 'compenso' | 'bim' | 'spese' | 'sconto' | 'totale'][] = [['Compenso', 'compenso'], ...(e.bim ? [['BIM', 'bim'] as [string, 'bim']] : []), [`Spese ${pct(e.spesePct)}`, 'spese'], ...(e.sconto ? [[`Sconto ${pct(e.scontoPct)}`, 'sconto'] as [string, 'sconto']] : []), ['Corrispettivo', 'totale']]
  const segno = (k: string, n: number): number => (k === 'sconto' ? -n : n)
  return `<h2 class="sec-h">Compenso per categoria e fase</h2>${perFasi}
    <h2 class="sec-h">Corrispettivo per categoria</h2>${tabella(voci.map(([t]) => t), quote.map((x) => voci.map(([, k]) => segno(k, x[k]))), voci.map(([, k]) => segno(k, e[k])))}`
}

/** La stampa: opere, prestazioni categoria per categoria, prospetto per categoria e generale. */
export function stampaParcella(a: AmbienteParcelle, c: Parcella, e: EsitoCorr, oggi: string): string {
  if (c.privata) return stampaPrivata(a, c, e, oggi)
  if (c.ctu) return stampaCtu(a, c, e, oggi)
  const dg = a.dati
  const spiega = (id: string): string => { const o = c.opere.find((x) => x.id === id); return o?.fonte && o.fonte.da !== 'mano' ? a.valuta(o).spiega : 'a mano' }
  const opere = e.opere.map((o) => `<tr><td class="code">${esc(o.idOpera)}</td><td>${esc(o.descrizione)}<span class="sub">valore: ${esc(spiega(o.id))}</span></td><td class="num">${eur(o.v)}</td><td class="num">${num(o.g)}</td><td class="num">${fmt(o.p * 100, 4)}%</td></tr>`).join('')
  const dettaglio = e.manuale == null || e.righe.length
  const body = `<style>${CSS_STAMPA}</style>
    ${dettaglio ? `${e.manuale != null ? '<p class="note">Il corrispettivo è scritto a mano; il calcolo delle prestazioni che segue è solo per confronto.</p>' : ''}
    <h2 class="sec-h">Opere</h2>
    <table class="dtable"><thead><tr><th>ID</th><th>Opera</th><th class="num">V</th><th class="num">G</th><th class="num">P</th></tr></thead><tbody>${opere}</tbody></table>
    <h2 class="sec-h">Prestazioni</h2>
    ${prestazioniPerOpera(e)}
    ${prospettoPerOpera(e)}` : ''}
    <h2 class="sec-h">Prospetto${perOpera(e).length > 1 ? ' generale' : ''}</h2>
    <table class="dtable intera"><tbody>${righeRiepilogo(e, c).map(([k, v, forte]) => `<tr${forte ? ' class="tot"' : ''}><td>${esc(k)}</td><td class="num">${esc(v)}</td></tr>`).join('')}</tbody></table>
    <p class="note">CP = V × G × Q × P, con P = 0,03 + 10 / V<sup>0,4</sup> (D.M. 17/06/2016). Ripartizione delle aliquote fra le fasi secondo l'All. I.13 art. 2 del D.Lgs. 36/2023${c.appaltoIntegrato ? ', nel caso dell\'appalto integrato' : ''}. Importi al netto del contributo previdenziale (${num(c.cassaPct ?? 4)}%) e dell'IVA (${num(c.ivaPct ?? 22)}%).${c.contabilita143 && contabilitaDaScegliere(c, e) ? ' Contabilità dei lavori a misura (QcI.09), edilizia e strutture oltre € 500.000,00: Q 0,12 del D.M. 143/2013, in luogo dello 0,012 riportato nel D.M. 17/06/2016 (circolare CNI 893/2022).' : ''}</p>`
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

