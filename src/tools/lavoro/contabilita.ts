/**
 * LA PAGINA DEI DATI DELLA CONTABILITÀ — sotto DATI DEL LAVORO nella sidebar:
 * il contratto come atto, i tempi (consegna, giorni utili, sospensioni,
 * proroghe, ultimazione) con il quadro che ne esce, i pagamenti.
 *
 * Modulo PURO: riceve il lavoro e la data di lettura, restituisce HTML. Ogni
 * campo salva da solo (lvCt, lvSosp, lvProroga in main.ts).
 */
import { titoloRiquadro } from '../../shared/griglia'
import { testataDati } from './dati-pagina'
import {
  contratto, datiContabilita, importiContratto, offertaModificabile, sigla, tempiLavoro,
  type Lavoro,
} from '../../shared/lavoro'
import { eur, fmt } from './schermata'
import { indiceBaseDi, indiciInTesto, meseInParole } from '../../shared/lavoro/indici-revisione'
import { TOL, fonteIndici, indiceSintetico, nomeTol } from '../../shared/lavoro/tol'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
const q = (s: string): string => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const num = (n: number | null | undefined): string => (n == null ? '' : String(n).replace('.', ','))
const giorni = (n: number): string => `${n} ${n === 1 ? 'giorno' : 'giorni'}`

/** Un campo che salva da solo: chiave del dato, etichetta, valore, attributi. */
const campo = (chiave: string, etichetta: string, valore: string, extra = ''): string =>
  `<label class="lv-f"><span>${esc(etichetta)}</span><input value="${esc(valore)}" onchange="lvCt('${chiave}',this.value)" ${extra}></label>`
const data = (chiave: string, etichetta: string, valore?: string): string =>
  campo(chiave, etichetta, valore || '', 'placeholder="gg/mm/aaaa" style="width:120px"')
const dataCF = (chiave: string, etichetta: string, valore?: string): string =>
  `<label class="lv-f"><span>${esc(etichetta)}</span><input value="${esc(valore || '')}" placeholder="gg/mm/aaaa" style="width:120px" onchange="lvCtCF('${chiave}',this.value)"></label>`

/** Una riga del prospetto della revisione prezzi (calcolata dal motore della contabilità). */
export interface RigaRevisione { numero: number; data: string; indice: number | null; daTabella?: boolean; periodo?: string; variazionePct: number | null; base: number; importo: number }

/** Le somme del QE per la revisione (art. 60 c. 5 lett. a), da `fondoRevisione()`. */
export interface FondoRevisione { accantonate: number; imprevisti: number; totale: number; fonte: string }

/** Il fondo per la revisione contro il maturato: avviso all'80% (All. II.2-bis art. 15 c. 4). */
function avvisoFondo(f: FondoRevisione | null, maturato: number): string {
  if (!f) return '<p class="lv-nota">Le somme per la revisione si leggono dal quadro economico del computo (art. 60 c. 5 lett. a): il lavoro non ne ha uno.</p>'
  const comp = `${f.accantonate ? `accantonate ${eur(f.accantonate)}` : 'nessuna riga accantonata apposta'}${f.imprevisti ? ` + metà degli imprevisti ${eur(f.imprevisti)}` : ''}`
  if (!f.totale) return `<p class="lv-nota lv-ct-avviso">Il quadro economico (${esc(f.fonte)}) non ha somme per la revisione dei prezzi: né una riga accantonata apposta né imprevisti. Si aggiunge con «＋ Righe tipiche» nel quadro economico del computo.${maturato > 0 ? ` Maturato finora: <b>${eur(maturato)}</b>.` : ''}</p>`
  const pct = maturato > 0 ? maturato / f.totale * 100 : 0
  const stato = pct > 100 ? ` <b>Le somme sono superate</b>: servono le altre fonti dell'art. 60 c. 5 (ribassi d'asta, somme di interventi ultimati) o un nuovo stanziamento.`
    : pct >= 80 ? ` <b>Raggiunto l'80%</b>: la stazione appaltante avvia il reintegro delle somme (All. II.2-bis, art. 15 c. 4).` : ''
  return `<p class="lv-nota${pct >= 80 ? ' lv-ct-avviso' : ''}">Somme per la revisione nel quadro economico (${esc(f.fonte)}): ${comp} = <b>${eur(f.totale)}</b> (art. 60 c. 5 lett. a). Maturato: <b>${eur(Math.max(0, maturato))}</b>, il ${fmt(pct, 1)}%.${stato}</p>`
}

/** Le TOL del progetto con i pesi e gli indici: da qui l'indice sintetico (tol.ts). Senza TOL, solo la scelta. */
function quadroTol(d: ReturnType<typeof datiContabilita>): string {
  const qq = d.tol ?? [], usate = new Set(qq.map((x) => x.n))
  const aggiungi = `<label class="lv-f"><span>${qq.length ? 'Aggiungi una TOL' : 'Indice dalle TOL del progetto'}</span><select style="max-width:420px" onchange="lvCtTol(Number(this.value))"><option value="">Scegli la lavorazione…</option>${TOL.map((_, i) => i + 1).filter((n) => !usate.has(n)).map((n) => `<option value="${n}">${esc(nomeTol(n))}</option>`).join('')}</select></label>`
  if (!qq.length) return `<div class="lv-righe">${aggiungi}</div>
        <p class="lv-nota">Se i documenti di gara dividono i lavori in tipologie omogenee (TOL, All. II.2-bis art. 4), scegli quelle: Quadra fa la media pesata degli indici ISTAT. Se no scrivi qui sotto l'indice già calcolato.</p>`
  const s = indiceSintetico(qq, d.indiciTol, d.meseAggiudicazione), mesi = Object.keys(s.tabella ?? {}).sort(), ultimo = mesi[mesi.length - 1]
  const totale = qq.reduce((t, x) => t + x.peso, 0)
  const righe = qq.map((x) => {
    const m = Object.keys(d.indiciTol?.[x.n] ?? {}).sort()
    return `<tr><td>${esc(nomeTol(x.n))}</td><td class="lv-ct-n"><input value="${num(x.peso)}" inputmode="decimal" aria-label="Peso della TOL.${x.n}, %" onchange="lvCtTolPeso(${x.n},this.value)"></td><td>${m.length ? `${m.length} mesi, fino a ${meseInParole(m[m.length - 1]!)}` : '<i>nessun indice</i>'}</td><td class="lv-ct-n"><button class="ehb-icon-btn" onclick="lvCtTolTogli(${x.n})" title="Togli la TOL.${x.n}" aria-label="Togli la TOL.${x.n}">✕</button></td></tr>`
  }).join('')
  return `<table class="lv-ct-tab lv-ct-tol"><thead><tr><th>Tipologia omogenea di lavorazioni</th><th class="lv-ct-n">Peso %</th><th>Indici</th><th></th></tr></thead><tbody>${righe}
          <tr><td><b>Totale</b></td><td class="lv-ct-n"><b>${fmt(totale)}</b></td><td colspan="2"></td></tr></tbody></table>
        <div class="lv-righe">${aggiungi}</div>
        <div class="lv-ct-indici">
          <label class="lv-f"><span>Incolla la tabella degli indici (i mesi in testa, una riga per TOL)</span><textarea rows="3" style="width:300px" onchange="lvCtTolIndici(this.value)"></textarea></label>
          <div><button class="ehb-btn ehb-btn--ghost ehb-btn--sm" onclick="lvCtTolFile()" title="Un CSV o un Excel con i mesi in testa e una riga per TOL, o il contrario">Da un file (CSV o Excel)…</button>
          <p class="lv-nota">Gli indici sono quelli dell'ISTAT adottati col D.D. MIT 743/2026: Quadra non li contiene.</p></div>
        </div>
        ${s.tabella ? `<p class="lv-nota">Indice sintetico: <b>100</b> nel mese di aggiudicazione${ultimo ? `, <b>${num(Math.round(s.tabella[ultimo]! * 100) / 100)}</b> a ${meseInParole(ultimo)}` : ''}.</p>` : `<p class="lv-nota lv-ct-avviso"><b>L'indice sintetico non si può calcolare</b>: ${s.manca!.startsWith('i pesi') || s.manca!.startsWith('ogni') ? '' : 'manca '}${esc(s.manca)}.</p>`}
        <p class="lv-nota">Il peso è l'importo delle lavorazioni della TOL sull'importo dei lavori. Il conferimento dei rifiuti in discarica ha una TOL sua (20). Quadra applica il metodo della Tabella B; se la gara prevede quello della Tabella C, il conto va fatto a parte.</p>`
}

export function paginaContabilita(l: Lavoro, oggi: string, revisioni: RigaRevisione[] = [], fondo: FondoRevisione | null = null, proposte = ''): string {
  const d = datiContabilita(l)
  const t = tempiLavoro(l, oggi)
  const c = contratto(l)
  const ic = c ? importiContratto(c) : null
  const base = indiceBaseDi(fonteIndici(d))
  const mesiIndici = Object.keys(d.indiciMensili || {}).sort()
  const nIndici = mesiIndici.length

  const offerta = c && ic ? `<p class="lv-nota">Contratto ${esc(sigla(c.numero))} del ${esc(c.data)}: ${ic.ribassoPct != null ? `ribasso <b>${fmt(ic.ribassoPct, 4)}%</b>` : '<b>offerta a prezzi unitari</b>'} · importo contrattuale <b>${eur(ic.contrattuale)}</b> (sicurezza ${eur(ic.sicurezza)}).
      <button class="lv-pz-link" onclick="lvApri('${c.id}')">${offertaModificabile(l) ? "Apri il contratto: l'offerta si corregge finché nessun SAL è emesso" : 'Apri il contratto'}</button></p>`
    : '<p class="lv-nota">Il contratto nasce da un computo consegnato («→ Contratto…»); qui si scrivono i suoi estremi.</p>'

  const sosp = t.sospensioni.map((s) => `<tr>
      <td><input value="${esc(s.dal)}" placeholder="gg/mm/aaaa" onchange="lvSosp(${q(s.id)},'dal',this.value)"></td>
      <td><input value="${esc(s.al || '')}" placeholder="in corso" onchange="lvSosp(${q(s.id)},'al',this.value)"></td>
      <td><input value="${esc(s.motivo || '')}" placeholder="motivo (es. condizioni meteo)" onchange="lvSosp(${q(s.id)},'motivo',this.value)"></td>
      <td class="lv-ct-n">${s.giorni == null ? '<i>in corso</i>' : giorni(s.giorni)}</td>
      <td><button class="ehb-icon-btn ehb-icon-btn--danger" title="Elimina" aria-label="Elimina" onclick="lvSospTogli(${q(s.id)})">✕</button></td>
    </tr>`).join('')
  const prg = d.proroghe.map((p) => `<tr>
      <td><input value="${esc(p.data || '')}" placeholder="gg/mm/aaaa" onchange="lvProroga(${q(p.id)},'data',this.value)"></td>
      <td><input value="${num(p.giorni)}" inputmode="numeric" onchange="lvProroga(${q(p.id)},'giorni',this.value)"></td>
      <td><input value="${esc(p.motivo || '')}" placeholder="motivo" onchange="lvProroga(${q(p.id)},'motivo',this.value)"></td>
      <td class="lv-ct-n">${giorni(Math.max(0, Math.round(p.giorni || 0)))}</td>
      <td><button class="ehb-icon-btn ehb-icon-btn--danger" title="Elimina" aria-label="Elimina" onclick="lvProrogaTogli(${q(p.id)})">✕</button></td>
    </tr>`).join('')

  const quadro = `<table class="lv-cfr lv-ct-quadro"><tbody>
      <tr><th>Consegna dei lavori</th><td>${esc(d.dataConsegna || '—')}</td></tr>
      <tr><th>Termine contrattuale${d.giorniUtili ? ` (${giorni(d.giorniUtili)})` : ''}</th><td>${esc(t.termineContrattuale || '—')}</td></tr>
      ${t.giorniSospensione ? `<tr><th>+ sospensioni</th><td>${giorni(t.giorniSospensione)}</td></tr>` : ''}
      ${t.giorniProroga ? `<tr><th>+ proroghe</th><td>${giorni(t.giorniProroga)}</td></tr>` : ''}
      ${t.giorniPerizie ? `<tr><th>+ perizie</th><td>${giorni(t.giorniPerizie)}</td></tr>` : ''}
      <tr class="is-ok"><th>Termine vigente per l'ultimazione</th><td>${t.termineVigente ? esc(t.termineVigente) : `<i>non calcolabile${t.nonCalcolabile ? `: ${esc(t.nonCalcolabile)}` : ''}</i>`}</td></tr>
      ${t.residuo != null ? `<tr class="${t.ritardo ? 'is-diff' : ''}"><th>${d.dataUltimazione ? `Ultimazione il ${esc(d.dataUltimazione)}` : `Al ${esc(oggi)}`}</th><td>${t.ritardo ? `ritardo ${giorni(t.ritardo)}` : `${d.dataUltimazione ? 'nei termini, ' : ''}${giorni(t.residuo)} al termine`}</td></tr>` : ''}
    </tbody></table>
    ${t.sospensioneAperta ? '<p class="lv-nota"><b>Lavori sospesi</b>: il termine vigente si calcola con la data di ripresa.</p>' : ''}
    ${t.ritardo && d.penalePerMille && ic ? `<p class="lv-nota">Penale: ${fmt(d.penalePerMille, 2)}‰ × ${giorni(t.ritardo)} × ${eur(ic.contrattuale)} = <b>${eur(Math.min(ic.contrattuale * d.penalePerMille / 1000 * t.ritardo, ic.contrattuale * 0.1))}</b>${ic.contrattuale * d.penalePerMille / 1000 * t.ritardo > ic.contrattuale * 0.1 ? ' (al massimo il 10% del contratto)' : ''}.</p>` : ''}`

  return `<section class="lv-page lv-dati">
    ${testataDati('§contabilita', 'contratto, tempi e pagamenti · si salvano da soli')}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo">
     ${proposte}
     <div class="lv-colonne">
      <div class="lv-colonna">
      <section class="lv-ct">
        <h2>Il contratto</h2>
        <p class="lv-nota">${d.privato ? '<b>Opera privata</b>' : '<b>Opera pubblica</b>'}: si sceglie nella scheda <a href="#" onclick="lvApri('dati');return false">Dati generali</a>, con l'anagrafica delle parti.</p>
        ${offerta}
        <div class="lv-righe">
          ${campo('numeroContratto', 'Numero / repertorio', d.numeroContratto || '', 'style="width:160px"')}
          ${data('dataStipula', 'Data di stipula', d.dataStipula)}
          ${campo('registrazione', 'Registrazione (luogo, data, numero)', d.registrazione || '')}
        </div>
        ${c && ic && ic.ribassoPct != null ? `<div class="lv-righe">
          ${campo('importoOfferta', 'Importo dei lavori offerto, come da contratto €', num(d.importoOfferta), `inputmode="decimal" placeholder="${fmt(ic.contrattuale - ic.sicurezza)}" style="width:220px"`)}
        </div>
        <p class="lv-nota">Se il contratto scrive un importo dei lavori diverso dal calcolato (${eur(ic.contrattuale - ic.sicurezza)}), di solito per un centesimo di arrotondamento, scrivilo qui: gli atti citano quello del contratto. Il ribasso dei SAL resta il ${fmt(ic.ribassoPct, 4)}%.${d.importoOfferta != null && Math.abs(d.importoOfferta - (ic.contrattuale - ic.sicurezza)) >= 0.005 ? ` <b>Differenza dal calcolato: ${((x) => (x < 0 ? '− ' : '+ ') + eur(Math.abs(x)))(Math.round((d.importoOfferta - (ic.contrattuale - ic.sicurezza)) * 100) / 100)}</b>.` : ''}</p>` : ''}
      </section>

      <section class="lv-ct">
        <h2>I tempi</h2>
        <div class="lv-righe">
          ${data('dataConsegna', 'Consegna dei lavori', d.dataConsegna)}
          ${campo('giorniUtili', 'Giorni utili', num(d.giorniUtili), 'inputmode="numeric" style="width:100px"')}
          ${data('dataUltimazione', 'Ultimazione (certificato)', d.dataUltimazione)}
        </div>
        <div class="lv-righe">
          ${data('dataInizioLavori', 'Inizio dei lavori, se non alla consegna (facoltativo)', d.dataInizioLavori)}
          ${campo('giorniCompletamento', 'Giorni per piccole lavorazioni dopo l\'ultimazione (facoltativo, max 60)', num(d.giorniCompletamento), 'inputmode="numeric" style="width:120px"')}
        </div>
        <label class="lv-f lv-f--spunta"><input type="checkbox"${d.giornoConsegnaIncluso ? ' checked' : ''} onchange="lvCt('giornoConsegnaIncluso',this.checked?'1':'')"><span>Il giorno della consegna è il primo dei giorni utili (termine = consegna + giorni − 1). Senza: il giorno iniziale non si conta (art. 2963 c.c.).</span></label>
        ${titoloRiquadro('Sospensioni', `<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvSospNuova()"${t.sospensioneAperta ? ' disabled title="Prima la ripresa della sospensione in corso"' : ''}>＋ Sospensione</button>`, 3)}
        ${sosp ? `<table class="lv-ct-tab"><thead><tr><th>Sospesi il</th><th>Ripresi il</th><th>Motivo</th><th></th><th></th></tr></thead><tbody>${sosp}</tbody></table>` : '<p class="lv-nota">Nessuna sospensione.</p>'}
        ${titoloRiquadro('Proroghe', '<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvProrogaNuova()">＋ Proroga</button>', 3)}
        ${prg ? `<table class="lv-ct-tab"><thead><tr><th>Concessa il</th><th>Giorni</th><th>Motivo</th><th></th><th></th></tr></thead><tbody>${prg}</tbody></table>` : '<p class="lv-nota">Nessuna proroga.</p>'}
        <h3>Il quadro</h3>
        ${quadro}
      </section>
      </div>
      <div class="lv-colonna">
      <section class="lv-ct">
        <h2>I pagamenti</h2>
        <div class="lv-righe">
          ${campo('ritenutaPct', 'Ritenuta di garanzia %', num(d.ritenutaPct), `inputmode="decimal" placeholder="${d.privato ? 'nessuna' : '0,50 di legge'}" style="width:150px"`)}
          ${campo('anticipazionePct', 'Anticipazione %', num(d.anticipazionePct), 'inputmode="decimal" placeholder="es. 20" style="width:110px"')}
          ${campo('penalePerMille', 'Penale ‰ al giorno', num(d.penalePerMille), 'inputmode="decimal" placeholder="0,3 – 1" style="width:120px"')}
          ${campo('ivaPct', 'IVA %', num(d.ivaPct), 'inputmode="decimal" placeholder="es. 10" style="width:90px"')}
          ${campo('importoMinimoSal', 'Importo minimo di un SAL €', num(d.importoMinimoSal), 'inputmode="decimal" style="width:160px"')}
          ${campo('arrotondamentoCertificato', 'Arrotondamento del certificato €', num(d.arrotondamentoCertificato), 'inputmode="decimal" placeholder="es. 100" style="width:180px"')}
          ${campo('articoloCapitolato', 'Articolo del capitolato', d.articoloCapitolato || '', 'placeholder="art. 27 CSA" style="width:160px"')}
        </div>
        <p class="lv-nota">${d.privato ? 'Anticipazione e penale (come da contratto)' : 'Anticipazione (art. 125 c. 1 D.Lgs. 36/2023) e penale (fra 0,3 e 1 per mille al giorno, al massimo il 10%)'} entrano nel certificato di pagamento e nel conto finale. ${d.privato ? 'La ritenuta di garanzia è quella del contratto (vuota = nessuna).' : 'La ritenuta a garanzia è quella di legge, lo 0,50% su ogni certificato (art. 11 c. 6): si svincola con il collaudo o il CRE approvato e il DURC regolare.'} L'arrotondamento è per difetto: il resto matura nel certificato dopo.</p>
      </section>

      ${d.privato ? '' : `<section class="lv-ct">
        <h2>La revisione dei prezzi (art. 60)</h2>
        <label class="lv-f lv-f--spunta"><input type="checkbox"${d.revisioneAttiva ? ' checked' : ''} onchange="lvCt('revisioneAttiva',this.checked?'1':'')"><span>Il contratto ha la clausola di revisione dei prezzi (obbligatoria negli appalti pubblici: art. 60 c. 1)</span></label>
        ${d.revisioneAttiva ? `
        <div class="lv-righe">
          ${d.tol?.length ? '' : campo('indiceBase', 'Indice del mese di aggiudicazione (ISmo)', num(d.indiceBase), `inputmode="decimal" style="width:150px"${base?.daTabella ? ` placeholder="${num(base.valore)} dalla tabella"` : ''}`)}
          ${campo('meseAggiudicazione', 'Mese di aggiudicazione', d.meseAggiudicazione || '', 'placeholder="mm/aaaa" style="width:120px"')}
          ${campo('indiceDescrizione', 'Indice usato', d.indiceDescrizione || '', 'placeholder="indice sintetico revisionale (TOL, Tab. A)" style="width:300px"')}
        </div>
        ${quadroTol(d)}
        ${d.tol?.length ? '' : `<div class="lv-ct-indici">
          <label class="lv-f"><span>Gli indici pubblicati, mese per mese (una riga per mese: «03/2026&nbsp;&nbsp;104,7»)</span><textarea rows="5" style="width:300px" placeholder="01/2026	103,9&#10;02/2026	104,2" onchange="lvCtIndici(this.value)">${esc(indiciInTesto(d.indiciMensili))}</textarea></label>
          <div><button class="ehb-btn ehb-btn--ghost ehb-btn--sm" onclick="lvCtIndiciFile()" title="Un CSV o un Excel con il mese in una colonna e l'indice in un'altra: si aggiungono a quelli scritti">Da un file (CSV o Excel)…</button>
          <p class="lv-nota">${nIndici ? `${nIndici} mesi, da ${meseInParole(mesiIndici[0])} a ${meseInParole(mesiIndici[nIndici - 1])}.` : 'Nessun indice ancora.'} Gli indici sono quelli pubblicati (MIT, sentito l'ISTAT): si scaricano e si incollano qui, o si importa il file. Da qui Quadra ricava l'ISmo del mese di aggiudicazione e l'ISpx di ogni SAL: il più aggiornato del periodo del SAL, la media se il SAL copre più mesi (All. II.2-bis, Tab. B punti 2 e 6). Un indice scritto a mano nel campo sopra o nei dati del SAL prevale.</p></div>
        </div>`}
        <p class="lv-nota">Lavori: se la variazione (ISpx − ISmo) / ISmo supera il <b>3%</b>, il SAL revisionale è <b>SALc × 0,9 × (variazione − 3%)</b>, in aumento o in diminuzione (art. 60 c. 2 lett. a; All. II.2-bis, Tab. B). SALc è l'importo maturato nel periodo del SAL ai prezzi contrattuali, compresa la sicurezza; la variazione si arrotonda alla quarta cifra decimale. L'indice di ogni SAL si scrive nei suoi dati («Dati del SAL»); il SAL revisionale entra nel SAL e nel certificato di pagamento.</p>
        ${revisioni.length ? `<table class="lv-ct-tab"><thead><tr><th>SAL</th><th>Data</th><th class="lv-ct-n">Indice ISpx</th><th class="lv-ct-n">Variazione</th><th class="lv-ct-n">Maturato nel periodo (SALc)</th><th class="lv-ct-n">SAL revisionale</th></tr></thead><tbody>
          ${revisioni.map((r) => `<tr><td>n. ${r.numero}</td><td>${esc(r.data)}</td><td class="lv-ct-n"${r.periodo ? ` title="${esc(r.periodo)}"` : ''}>${r.indice != null ? `${num(r.daTabella ? Math.round(r.indice * 100) / 100 : r.indice)}${r.daTabella ? ' <span class="lv-nota">dalla tabella</span>' : ''}` : '<i>da scrivere</i>'}</td><td class="lv-ct-n">${r.variazionePct != null ? `${fmt(r.variazionePct)}%` : '—'}</td><td class="lv-ct-n">${eur(r.base)}</td><td class="lv-ct-n">${r.importo ? `<b>${eur(r.importo)}</b>` : (r.variazionePct != null ? 'sotto soglia' : '—')}</td></tr>`).join('')}
          <tr><td colspan="5"><b>Totale revisione prezzi</b></td><td class="lv-ct-n"><b>${eur(revisioni.reduce((t, r) => t + r.importo, 0))}</b></td></tr>
        </tbody></table>` : '<p class="lv-nota">Nessun SAL ancora.</p>'}
        ${avvisoFondo(fondo, revisioni.reduce((t, r) => t + r.importo, 0))}` : ''}
      </section>`}
      </div>
     </div>

      <section class="lv-ct">
        <h2>La chiusura</h2>
        <h3>Il conto finale</h3>
        <div class="lv-righe">
          ${dataCF('dataCompilazione', 'Compilato dal DL il', d.contoFinale?.dataCompilazione)}
          ${dataCF('dataInvito', d.privato ? "Inviato all'impresa il" : "Invito del RUP all'esecutore", d.contoFinale?.dataInvito)}
          <label class="lv-f"><span>Termine per firmare (giorni, max 30)</span><input value="${num(d.contoFinale?.giorniTermine)}" inputmode="numeric" style="width:110px" onchange="lvCtCF('giorniTermine',this.value)"></label>
          ${dataCF('dataFirma', 'Firmato il (o termine scaduto)', d.contoFinale?.dataFirma)}
          ${d.privato ? '' : `<label class="lv-f"><span>Esito</span><select onchange="lvCtCF('esito',this.value)">${[['', '—'], ['firmatoConConferma', 'firmato, riserve confermate'], ['firmatoSenzaConferma', 'firmato senza confermarle (accettato)'], ['nonFirmato', 'non firmato nel termine (accettato)']].map(([v, t]) => `<option value="${v}"${(d.contoFinale?.esito || '') === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`}
        </div>
        <p class="lv-nota">Le dichiarazioni di chiusura (infortuni, danni, cessioni di credito, avvisi ai creditori) vanno nel CRE: si scrivono in <a href="#" onclick="lvDocumenti('fase:chiusura');return false">Chiusura →</a></p>
        ${d.privato ? '' : `<h3>DURC</h3>
        <div class="lv-righe">
          <label class="lv-f lv-f--spunta"><input type="checkbox"${d.durcRegolare ? ' checked' : ''} onchange="lvCt('durcRegolare',this.checked?'1':'')"><span>Regolarità contributiva verificata</span></label>
          ${data('durcData', 'DURC del', d.durcData)}
        </div>`}
        ${d.privato ? '' : `<h3>Accordo quadro (art. 59)</h3>
        <label class="lv-f lv-f--spunta"><input type="checkbox"${d.accordoQuadro ? ' checked' : ''} onchange="lvAq(this.checked)"><span>L'appalto è un accordo quadro: un importo massimo, e i contratti applicativi che lo impegnano</span></label>
        ${d.accordoQuadro ? (() => {
          const aq = d.accordoQuadro
          const impegnato = aq.applicativi.reduce((t, x) => t + (x.importo || 0), 0)
          const max = aq.importoMassimo || 0
          return `<div class="lv-righe"><label class="lv-f"><span>Importo massimo €</span><input value="${num(aq.importoMassimo)}" inputmode="decimal" style="width:160px" onchange="lvAqMax(this.value)"></label></div>
            ${titoloRiquadro('Contratti applicativi', '<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvAqNuovo()">＋ Contratto applicativo</button>', 3)}
            ${aq.applicativi.length ? `<table class="lv-ct-tab"><thead><tr><th>N.</th><th>Data</th><th>Oggetto</th><th>Importo €</th><th></th></tr></thead><tbody>
              ${aq.applicativi.map((x, i) => `<tr><td>${x.numero}</td><td><input value="${esc(x.data || '')}" placeholder="gg/mm/aaaa" class="lv-ct-data" onchange="lvAqApp(${i},'data',this.value)"></td><td><input value="${esc(x.oggetto || '')}" onchange="lvAqApp(${i},'oggetto',this.value)"></td><td><input value="${num(x.importo)}" inputmode="decimal" style="width:120px" onchange="lvAqApp(${i},'importo',this.value)"></td><td><button class="ehb-icon-btn ehb-icon-btn--danger" title="Elimina" aria-label="Elimina" onclick="lvAqTogli(${i})">✕</button></td></tr>`).join('')}
            </tbody></table>` : '<p class="lv-nota">Nessun contratto applicativo.</p>'}
            <p class="lv-nota${max && impegnato > max ? ' lv-eccede' : ''}">Impegnato ${eur(impegnato)}${max ? ` su ${eur(max)} (${fmt(impegnato / max * 100)}%) · residuo ${eur(max - impegnato)}${impegnato > max ? ' — <b>oltre l\'importo massimo</b>' : ''}` : ''}</p>`
        })() : ''}
        ${titoloRiquadro('Contabilità semplificata', d.semplificata ? '<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvFattNuova()">＋ Fattura</button>' : '', 3)}
        <label class="lv-f lv-f--spunta"><input type="checkbox"${d.semplificata ? ' checked' : ''} onchange="lvCt('semplificata',this.checked?'1':'')"><span>Lavori sotto 40.000 €: la contabilità si tiene in forma semplificata, con il visto del DL sulle fatture (art. 12 c. 11-bis All. II.14)</span></label>
        ${d.semplificata ? `
          ${(d.fatture || []).length ? `<table class="lv-ct-tab"><thead><tr><th>N.</th><th>Data</th><th>Oggetto</th><th>Importo €</th><th>Visto il</th><th>Rilievi</th><th></th></tr></thead><tbody>
            ${(d.fatture || []).map((f) => `<tr>
              <td><input value="${esc(f.numero || '')}" onchange="lvFatt(${q(f.id)},'numero',this.value)" style="width:70px"></td>
              <td><input value="${esc(f.data || '')}" placeholder="gg/mm/aaaa" class="lv-ct-data" onchange="lvFatt(${q(f.id)},'data',this.value)"></td>
              <td><input value="${esc(f.oggetto || '')}" onchange="lvFatt(${q(f.id)},'oggetto',this.value)"></td>
              <td><input value="${num(f.importo)}" inputmode="decimal" style="width:100px" onchange="lvFatt(${q(f.id)},'importo',this.value)"></td>
              <td><input value="${esc(f.vistoData || '')}" placeholder="non vistata" class="lv-ct-data" onchange="lvFatt(${q(f.id)},'vistoData',this.value)"></td>
              <td><input value="${esc(f.rilievi || '')}" onchange="lvFatt(${q(f.id)},'rilievi',this.value)"></td>
              <td><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" title="Il visto sulla fattura" aria-label="Il visto sulla fattura" onclick="lvFattStampa(${q(f.id)})">⎙</button><button class="ehb-icon-btn ehb-icon-btn--danger" title="Elimina" aria-label="Elimina" onclick="lvFattTogli(${q(f.id)})">✕</button></td>
            </tr>`).join('')}</tbody></table>` : '<p class="lv-nota">Nessuna fattura.</p>'}
          ` : ''}`}
      </section>
    </div>
  </section>`
}
