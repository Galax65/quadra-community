/**
 * LE PAGINE DEL PROGETTO di una revisione di computo: il QUADRO ECONOMICO
 * (A lavori e sicurezza dal computo, B somme a disposizione) e le OFFERTE di
 * gara con il quadro comparativo e la graduatoria; dall'offerta migliore nasce
 * il contratto. Modulo PURO; i calcoli sono quelli condivisi
 * (quadro-economico.ts, offerte.ts).
 */
import { type ComandiTestata, testataHtml, titoloRiquadro } from '../../shared/griglia'
import { basiDisponibili } from '../../shared/quadro-economico'
import { valutaOfferte, prezzoOfferto, type Offerta } from '../../shared/offerte'
import { nomeSolo, contratto, contestoQE, importiAtti, parcelleDi, qeRevisione, quadroScritto, sigla, type Lavoro, type Revisione } from '../../shared/lavoro'
import type { VoceComputo } from '../../shared/xpwe/xpwe'
import { eur, fmt } from './schermata'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
const q = (s: string): string => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const num = (n: number | null | undefined): string => (n == null ? '' : String(n).replace('.', ','))

function pagina(titolo: string, sottotitolo: string, corpo: string, comandi: ComandiTestata): string {
  return `<section class="lv-page lv-dati">
    ${testataHtml({ titolo, sottotitolo, pastiglie: [{ testo: 'progetto', tono: 'fase' }], ...comandi })}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo">${corpo}</div>
  </section>`
}

/* ── Il quadro economico ──────────────────────────────────────────────── */

/**
 * Le somme a disposizione sono righe libere: nessuna fissa. Ognuna è un importo,
 * una % di una base che rimanda ad altri dati del quadro (A, le righe prima, le
 * categorie del computo: si sceglie dall'elenco o si scrive, «B2+B3»), oppure
 * PER DIFFERENZA dal totale fisso dell'intervento (imprevisti, arrotondamento).
 * Una riga presa da una parcella lo dice, e dice se la parcella ora dà altro.
 * Un rimando che non torna è segnato sulla riga.
 */
export function paginaQE(l: Lavoro | null, r: Revisione, privato = false): string {
  const perizia = r.tipo === 'perizia', qe = quadroScritto(l, r)
  const ctx = contestoQE(l, r)
  const t = qeRevisione(l, r)
  const id = r.id
  const n = t.righeB.length
  const righe = t.righeB.map((x, i) => {
    const basi = basiDisponibili(qe, i, ctx)
    const lista = `lv-qe-basi-${i}`
    const daParcella = x.parcellaNome
      ? `<div class="lv-nota">dalla parcella «${esc(x.parcellaNome)}»${x.parcellaOra != null ? ` — <span class="lv-qe__avviso">ora dà ${eur(x.parcellaOra)}</span> · <a href="#" onclick="lvQEAggiornaParcella(${q(id)},${i});return false" title="Riporta l'importo a quello che la parcella dà oggi">aggiorna</a>` : ''} · <a href="#" onclick="lvQEScollega(${q(id)},${i});return false" title="L'importo resta scritto, senza più il legame con la parcella">scollega</a></div>`
      : ''
    const opt = (v: string, t: string): string => `<option value="${v}"${x.tipo === v ? ' selected' : ''}>${t}</option>`
    const valore = x.tipo === 'differenza'
      ? '<span class="lv-nota">—</span>'
      : `<input value="${num(x.valore)}" inputmode="decimal" title="${x.tipo === 'percentuale' ? 'La percentuale' : 'L\'importo, in euro'}" onchange="lvQE(${q(id)},${i},'valore',this.value)">`
    return `<tr${x.avviso || x.parcellaOra != null ? ' class="is-warn"' : ''}>
      <td title="I codici si rinumerano da soli, nell'ordine delle righe">${esc(x.codice)}</td>
      <td><input value="${esc(x.descrizione)}" placeholder="descrizione libera (relazione geologica, collaudo, rilievi, allacciamenti…)" title="${esc(x.descrizione)}" onchange="lvQE(${q(id)},${i},'descrizione',this.value)">${x.avviso ? `<div class="lv-nota lv-qe__avviso">${esc(x.avviso)}</div>` : ''}${daParcella}</td>
      <td><select onchange="lvQE(${q(id)},${i},'tipo',this.value)">${opt('importo', 'importo €')}${opt('percentuale', '% di')}${opt('differenza', 'per differenza')}</select></td>
      <td>${valore}</td>
      <td>${x.tipo === 'percentuale' ? `<input list="${lista}" value="${esc(x.base || 'A')}" onchange="lvQE(${q(id)},${i},'base',this.value)" title="A, A1, A2, una riga B prima di questa, una categoria (cat:…); più basi con «+»"><datalist id="${lista}">${basi.map((b) => `<option value="${esc(b.valore)}">${esc(b.etichetta)}</option>`).join('')}</datalist>` : x.tipo === 'differenza' ? '<span class="lv-nota">dal totale fisso</span>' : ''}</td>
      <td class="lv-ct-n">${eur(x.importo)}</td>
      <td class="lv-qe__azioni"><button class="ehb-icon-btn" title="Sposta su" aria-label="Sposta su" onclick="lvQESposta(${q(id)},${i},-1)"${i === 0 ? ' disabled' : ''}>↑</button><button class="ehb-icon-btn" title="Sposta giù" aria-label="Sposta giù" onclick="lvQESposta(${q(id)},${i},1)"${i === n - 1 ? ' disabled' : ''}>↓</button><button class="ehb-icon-btn ehb-icon-btn--danger" title="Elimina la riga" aria-label="Elimina la riga" onclick="lvQETogli(${q(id)},${i})">✕</button></td>
    </tr>`
  }).join('')
  const categorie = Object.keys(ctx.categorie || {})
  const parcelle = l ? parcelleDi(l).filter((p) => !p.ctu) : [] // il compenso di un CTU non è una spesa dell'opera
  const fisso = qe.totaleFisso ?? null
  const diff = qe.righeB.some((x) => x.tipo === 'differenza')
  // la voce della sidebar porta all'ultimo computo: gli altri si scelgono da qui
  const computi = (l?.revisioni ?? []).filter((x) => x.tipo === 'computo' || x.tipo === 'perizia').sort((x, y) => x.ordine - y.ordine)
  const sceltaRev = computi.length > 1
    ? `<select class="lv-el-rev" onchange="lvApri('pagina:qe:'+this.value)" aria-label="Revisione" title="Il quadro economico di un'altra revisione">${computi.map((x) => `<option value="${esc(x.id)}"${x.id === id ? ' selected' : ''}>${esc(sigla(x.numero))} · ${esc(nomeSolo(x, { privato }))}</option>`).join('')}</select>`
    : ''
  const aggiungi = `<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvQENuova(${q(id)})" title="Una riga libera: descrizione e importo come vuoi (va prima delle righe per differenza)">＋ Riga</button>
        ${categorie.length ? `<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvQEIvaCat(${q(id)})" title="Una riga di IVA per ogni categoria del computo: l'aliquota si cambia riga per riga">＋ IVA per categoria</button>` : ''}
        ${parcelle.length ? `<select class="ehb-input" style="max-width:300px" title="Spese tecniche = il corrispettivo di una parcella, con cassa e IVA: l'importo si copia e la riga ricorda la parcella" onchange="${esc(`lvQEParcella(${q(id)},this.value);this.selectedIndex=0`)}"><option value="">＋ Spese tecniche da una parcella…</option>${parcelle.map((p) => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('')}</select>` : ''}
        ${diff ? '' : `<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvQEDifferenza(${q(id)})" title="Una riga sola, per differenza dal totale fisso: quello che resta, senza arrotondare. Le righe di imprevisti o arrotondamenti scritte prima le lasciano il posto">＋ Imprevisti e arrotondamenti per differenza</button>`}
        <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvQETipiche(${q(id)})" title="IVA, spese tecniche, cassa, incentivi, ANAC, revisione prezzi, imprevisti e arrotondamenti: quelle che ci sono già si rifanno al loro posto, le altre si aggiungono">＋ Righe tipiche</button>`
  const aMano = !perizia && !r.qe && l ? importiAtti(l).qe : undefined
  return pagina(`Quadro economico ${perizia ? 'della perizia ' : ''}— ${sigla(r.numero)}`, `totale dell'intervento ${eur(t.totale)}`, `
    ${perizia && !r.qe ? '<p class="lv-nota">Per ora sono le righe del quadro di progetto, sui lavori della perizia: cambia quello che varia. La relazione di perizia mette i due quadri accanto, con la differenza.</p>' : ''}
    ${aMano ? `<p class="lv-nota">C'è un quadro economico scritto a mano, che vale finché non compili questo. <button class="ehb-btn ehb-btn--sm ehb-btn--accent-soft" onclick="lvQEDaMano(${q(id)})">Porta qui le sue righe</button></p>` : ''}
    <section class="lv-ct">
      <h2>A) Lavori</h2>
      <table class="lv-cfr lv-ct-quadro"><tbody>
        <tr><th>A1 Lavori (${perizia ? 'della perizia, al netto del ribasso' : 'dal computo'}, senza la sicurezza)</th><td>${eur(t.a1)}</td></tr>
        <tr><th>A2 Oneri della sicurezza non soggetti a ribasso</th><td>${eur(t.a2)}</td></tr>
        <tr class="is-ok"><th>A) Totale lavori</th><td>${eur(t.a)}</td></tr>
      </tbody></table>
      <label class="lv-f" style="max-width:340px"><span>Sicurezza da PSC non computata a voci €</span><input value="${num(qe.sicurezzaExtra)}" inputmode="decimal" onchange="lvQESic(${q(id)},this.value)"></label>
    </section>
    <section class="lv-ct">
      ${titoloRiquadro(`B) Somme a disposizione ${privato ? 'del committente' : 'della stazione appaltante'}`, aggiungi)}
      ${n ? `<table class="lv-ct-tab lv-qe-tab"><thead><tr><th>Codice</th><th>Descrizione</th><th>Tipo</th><th>Valore</th><th>Base</th><th>Importo</th><th></th></tr></thead><tbody>${righe}</tbody></table>` : '<p class="lv-nota">Nessuna riga: le somme a disposizione si scrivono qui, una per riga. Si possono anche aggiungere le righe tipiche e poi cambiarle o toglierle.</p>'}
      <label class="lv-f" style="max-width:340px"><span>Totale dell'intervento fisso €</span><input value="${num(fisso)}" placeholder="nessuno" inputmode="decimal" title="Il totale dato (finanziamento): le righe per differenza prendono quello che manca. Vuoto = il totale è A + B." onchange="lvQEFisso(${q(id)},this.value)"></label>
      <table class="lv-cfr lv-ct-quadro"><tbody>
        <tr><th>B) Totale somme a disposizione</th><td>${eur(t.b)}</td></tr>
        <tr class="is-ok"><th>Totale dell'intervento (A + B)</th><td>${eur(t.totale)}</td></tr>
        ${t.totaleFisso != null && t.scarto ? `<tr class="is-warn"><th>Scarto dal totale fisso ${eur(t.totaleFisso)}${diff ? '' : ' — aggiungi una riga per differenza'}</th><td>${eur(t.scarto)}</td></tr>` : ''}
      </tbody></table>
      ${t.controlliIva?.length ? `<ul class="lv-nota lv-qe__avviso lv-qe__controlli">${t.controlliIva.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    </section>`, {
    scelta: sceltaRev,
    stampa: { onclick: `lvStampaRev(${q(id)},'quadro-economico')`, titolo: 'Il quadro economico, da stampare' },
    aiuto: `<p>Le righe sono libere: si aggiungono, si descrivono e si spostano come servono, e ogni importo entra nel totale; i codici B si rinumerano da soli. Una percentuale si calcola su una base: A, A1, A2; una riga B che viene prima (anche più righe: «B2+B3»); una categoria del computo («cat:Opere edili», per l'IVA diversa da una categoria all'altra).${categorie.length ? '' : ' Le categorie si assegnano alle voci del computo.'} Con il totale fisso, la riga «per differenza» (imprevisti e arrotondamenti) prende quello che manca.</p>`,
  })
}

/* ── Le offerte di gara ───────────────────────────────────────────────── */

/**
 * IL CONFRONTO VOCE PER VOCE: per ogni articolo la quantità del computo, il
 * prezzo di progetto e quello di ogni offerente; il più basso è evidenziato, i
 * prezzi abbinati per descrizione portano «≈» (da controllare), quelli
 * mancanti «—». In fondo l'importo di ciascuno sulle stesse quantità.
 */
function confrontoVoci(offerte: Offerta[], voci: VoceComputo[], esiti: ReturnType<typeof valutaOfferte>): string {
  const articoli = new Map<string, { v: VoceComputo; qta: number }>()
  const qtaDi = (v: VoceComputo): number => v.misurazioni?.length ? v.misurazioni.reduce((s, m) => s + (m.quantita || 0), 0) : (v.qty ?? 0)
  for (const v of voci) {
    if (v.sicurezza) continue
    const x = articoli.get(v.codice)
    if (x) x.qta += qtaDi(v); else articoli.set(v.codice, { v, qta: qtaDi(v) })
  }
  const righe = [...articoli].map(([codice, { v, qta }]) => {
    const prezzi = offerte.map((o) => prezzoOfferto(o, v))
    const validi = prezzi.filter((p): p is number => p != null)
    const min = validi.length > 1 ? Math.min(...validi) : null
    const celle = prezzi.map((p, i) => {
      if (p == null) return '<td class="lv-ct-n lv-off-manca" title="Prezzo mancante">—</td>'
      const dc = offerte[i].daControllare?.[codice]
      return `<td class="lv-ct-n${min != null && p === min ? ' lv-off-min' : ''}"${dc ? ` title="Abbinato per descrizione (${Math.round(dc.somiglianza * 100)}%): «${esc(dc.descrizione)}»"` : ''}>${dc ? '≈ ' : ''}${fmt(p)}</td>`
    }).join('')
    return `<tr><td>${esc(codice)}</td><td>${esc(v.desc_short || v.declaratoria || '')}</td><td>${esc(v.um || '')}</td><td class="lv-ct-n">${fmt(Math.round(qta * 100) / 100)}</td><td class="lv-ct-n">${fmt(v.prezzo ?? 0)}</td>${celle}</tr>`
  }).join('')
  const minImp = Math.min(...esiti.filter((e) => !e.mancanti.length).map((e) => e.importo))
  return `<section class="lv-ct">
    <h2>Confronto voce per voce</h2>
    <div class="lv-off-scorre"><table class="lv-ct-tab lv-off-cfr">
      <thead><tr><th>Codice</th><th>Descrizione</th><th>U.M.</th><th class="lv-ct-n">Quantità</th><th class="lv-ct-n">Progetto</th>${offerte.map((o) => `<th class="lv-ct-n">${esc(o.nome)}</th>`).join('')}</tr></thead>
      <tbody>${righe}</tbody>
      <tfoot>
        <tr><td colspan="4"><b>Importo</b> (voci soggette a ribasso)</td><td class="lv-ct-n">${eur(esiti[0]?.base ?? 0)}</td>${esiti.map((e) => `<td class="lv-ct-n${!e.mancanti.length && e.importo === minImp ? ' lv-off-min' : ''}">${e.mancanti.length ? 'incompleta' : `<b>${eur(e.importo)}</b>`}</td>`).join('')}</tr>
        <tr><td colspan="5">Ribasso risultante</td>${esiti.map((e) => `<td class="lv-ct-n">${e.ribasso != null ? `${fmt(e.ribasso, 2)}%` : '—'}</td>`).join('')}</tr>
        <tr><td colspan="5">Graduatoria</td>${esiti.map((e) => `<td class="lv-ct-n">${e.posizione ? `${e.posizione}ª` : '—'}</td>`).join('')}</tr>
      </tfoot>
    </table></div>
  </section>`
}

export function paginaOfferte(l: Lavoro, r: Revisione, voci: VoceComputo[]): string {
  const offerte = r.offerte || []
  const esiti = valutaOfferte(offerte, voci)
  const id = r.id
  const puoContratto = r.tipo === 'computo' && r.stato === 'chiusa' && !contratto(l)
  const scheda = (i: number): string => {
    const o = offerte[i], e = esiti[i]
    const conPrezzi = Object.keys(o.prezzi || {}).length
    return `<div class="lv-atto">
      <div class="lv-atto__t"><b>${esc(o.nome || `Offerta ${i + 1}`)}</b>
        ${e.posizione ? `<span class="lv-chip${e.posizione === 1 ? ' is-var' : ''}">${e.posizione === 1 ? 'migliore' : `${e.posizione}ª`}</span>` : ''}
        ${e.mancanti.length ? `<span class="lv-chip is-oltre" title="${esc(e.mancanti.join(', '))}">${e.mancanti.length} prezz${e.mancanti.length === 1 ? 'o' : 'i'} mancant${e.mancanti.length === 1 ? 'e' : 'i'}</span>` : ''}
        <span class="lv-atto__az">${puoContratto && !e.mancanti.length ? `<button class="ehb-btn ehb-btn--sm ehb-btn--accent-soft" onclick="lvOffContratto(${q(id)},${i})" title="Il contratto nasce da questa offerta: con il suo ribasso o i suoi prezzi">→ Contratto</button>` : ''}<button class="ehb-icon-btn ehb-icon-btn--danger" title="Elimina l'offerta" aria-label="Elimina l'offerta" onclick="lvOffTogli(${q(id)},${i})">✕</button></span></div>
      <div class="lv-righe">
        <label class="lv-f"><span>Offerente</span><input value="${esc(o.nome)}" onchange="lvOff(${q(id)},${i},'nome',this.value)"></label>
        <label class="lv-f"><span>Data</span><input value="${esc(o.data || '')}" placeholder="gg/mm/aaaa" class="lv-ct-data" onchange="lvOff(${q(id)},${i},'data',this.value)"></label>
        <label class="lv-f"><span>Ribasso unico %</span><input value="${num(o.ribassoPct)}" inputmode="decimal" style="width:110px" onchange="lvOff(${q(id)},${i},'ribassoPct',this.value)"></label>
      </div>
      <label class="lv-f"><span>Prezzi unitari offerti (incolla una colonna da Excel, una riga per voce nell'ordine del computo)${conPrezzi ? ` — ${conPrezzi} prezzi` : ''}</span><textarea rows="2" placeholder="12,50&#10;85,00&#10;…" onchange="lvOffPrezzi(${q(id)},${i},this.value)"></textarea></label>
      <p class="lv-nota">Importo offerto ${eur(e.importo)} su ${eur(e.base)}${e.ribasso != null ? ` · ribasso ${fmt(e.ribasso, 4)}%` : ''}${o.note ? ` · ${esc(o.note)}` : ''}</p>
      ${o.fonte ? `<p class="lv-nota">Dal file <b>${esc(o.fonte)}</b>${o.importoDichiarato != null ? ` · totale scritto dall'impresa ${eur(o.importoDichiarato)} (sulle sue quantità)` : ''}${Object.keys(o.daControllare || {}).length ? ` · <b>${Object.keys(o.daControllare!).length} abbinate per descrizione, da controllare</b> (segnate ≈ nel confronto)` : ''}</p>` : ''}
      ${o.extra?.length ? `<details class="lv-nota"><summary>${o.extra.length} lavorazion${o.extra.length === 1 ? 'e' : 'i'} in più proposte dall'impresa</summary><ul>${o.extra.map((x) => `<li>${esc(x.descrizione)}${x.um ? ` (${esc(x.um)})` : ''}${x.prezzo != null ? ` — € ${fmt(x.prezzo)}` : ''}${x.importo != null ? ` · importo ${eur(x.importo)}` : ''}</li>`).join('')}</ul></details>` : ''}
    </div>`
  }
  return pagina(`Offerte — ${sigla(r.numero)}`, `${offerte.length} offert${offerte.length === 1 ? 'a' : 'e'}`, `
    <section class="lv-ct">
      ${!puoContratto && r.tipo === 'computo' && r.stato !== 'chiusa' ? '<p class="lv-nota">Per fare di un\'offerta il contratto, prima si consegna il computo.</p>' : ''}
      ${offerte.map((_, i) => scheda(i)).join('') || '<p class="lv-nota">Nessuna offerta. Per un lavoro privato: si manda alle ditte la <b>lista da compilare</b>, e i preventivi tornano con «Preventivo da file».</p>'}
    </section>
    ${offerte.length ? confrontoVoci(offerte, voci, esiti) : ''}`, {
    azioni: [
      { etichetta: '⭳ Lista da compilare', onclick: `lvListaDaCompilare(${q(id)})`, titolo: 'La lista delle lavorazioni senza prezzi, in Excel: le imprese scrivono i loro prezzi, e il file compilato rientra con «Preventivo da file»' },
      { etichetta: '⇩ Preventivo da file…', onclick: `lvOffDaFile(${q(id)})`, titolo: 'Il preventivo dell\'impresa in Excel o CSV: le righe si abbinano alle voci per codice, poi per descrizione' },
      { etichetta: '＋ Offerta', onclick: `lvOffNuova(${q(id)})` },
    ],
    stampa: { onclick: `lvStampaRev(${q(id)},'quadro-offerte')`, titolo: 'Il quadro comparativo delle offerte' },
    aiuto: '<p>Le offerte o i preventivi ricevuti su questo computo: a ribasso unico, o a prezzi unitari (dal file del preventivo, o incollati da Excel). La graduatoria è al minor prezzo, tra le offerte complete; la sicurezza non si offre. Dall\'offerta scelta, a computo consegnato, nasce il contratto con «→ Contratto».</p><p>Prezzi in verde: il più basso. «≈» = abbinato per descrizione, da controllare; «—» = prezzo mancante. Gli importi sono calcolati sulle quantità del computo, uguali per tutti.</p>',
  })
}
