/**
 * IL RIEPILOGO DEL LAVORO: che cosa stavi facendo, che cosa manca, che cosa scade. Ogni riga porta
 * dove si lavora. Non calcola niente di nuovo: i controlli sono quelli del Revisore, i termini quelli
 * dello scadenziario e delle consulenze, i conteggi dei documenti quelli della barra (li manda l'hub).
 *
 * PURO: riceve il lavoro e quello che gli serve, restituisce HTML.
 */
import type { RiepilogoDocumenti } from '../../shared/bus'
import { testataHtml } from '../../shared/griglia'
import { datiContabilita, haParte, nomeSolo, parcelleDi, sigla, type Controllo, type Lavoro } from '../../shared/lavoro'
import { scadenzeCtu } from '../../shared/corrispettivi/ctu'
import { SEGNO, inBreve } from '../../shared/revisore/riepilogo'
import { SCADENZA_LABEL, scadenze } from '../contabilita/engine'
import type { ContabilitaMotore } from './motore-contabilita'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
const q = (s: string): string => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`

/** Quante righe per riquadro: il resto è nella sua pagina, a un clic. */
const RIGHE = 6
interface Riga { testo: string; nota?: string; onclick: string; segno?: string; urgente?: boolean }

const righe = (xs: Riga[]): string => `<ul class="lv-rie__r">${xs.map((x) => `<li${x.urgente ? ' class="is-urgente"' : ''}><button type="button" class="lv-rie__b" onclick="${esc(x.onclick)}">
    ${x.segno ? `<span class="lv-rie__s" aria-hidden="true">${x.segno}</span>` : ''}<span class="lv-rie__t">${esc(x.testo)}</span>${x.nota ? `<span class="lv-rie__n">${esc(x.nota)}</span>` : ''}</button></li>`).join('')}</ul>`
const riquadro = (id: string, titolo: string, corpo: string, piede = ''): string => `
      <section class="lv-rie__q" data-riquadro="${id}"><h2>${titolo}</h2>${corpo}${piede}</section>`
const link = (testo: string, onclick: string): string => `<button type="button" class="ehb-btn ehb-btn--ghost ehb-btn--sm" onclick="${esc(onclick)}">${testo}</button>`

/** Le tappe su cui si scrive ancora, dall'ultima; poi gli ultimi documenti aperti e non finiti. */
function inCorso(l: Lavoro, doc: RiepilogoDocumenti | null): Riga[] {
  const privato = !!datiContabilita(l).privato
  const tappe = [
    ...l.revisioni.filter((r) => r.stato === 'aperta').map((r) => ({ ordine: r.ordine, id: r.id, testo: `${r.tipo === 'computo' ? 'Computo' : r.tipo === 'perizia' ? 'Perizia' : 'Contratto'}: ${nomeSolo(r, { privato })} ${sigla(r.numero)}`, nota: 'aperto' })),
    ...l.avanzamenti.filter((a) => a.stato === 'bozza').map((a) => ({ ordine: a.ordine, id: a.id, testo: a.tipo === 'sal' ? `SAL n. ${a.n}` : a.tipo === 'salFinale' ? 'SAL finale' : 'Certificato di regolare esecuzione', nota: 'in bozza' })),
  ].sort((a, b) => b.ordine - a.ordine)
  return [
    ...tappe.map((t) => ({ testo: t.testo, nota: t.nota, onclick: `lvApri(${q(t.id)})` })),
    ...(doc?.aperti ?? []).map((d) => ({ testo: d.titolo, nota: d.fase, onclick: `lvDocumenti(${q(d.pagina)})` })),
  ].slice(0, RIGHE)
}

/** I termini ancora aperti, il più vicino per primo: quelli in ritardo e in scadenza si vedono. */
export function termini(l: Lavoro, m: ContabilitaMotore | null, oggiIso: string): Riga[] {
  const legge = m && !datiContabilita(l).privato
    ? scadenze({ appalto: m.appalto, sals: m.sals, riserve: m.riserve, verbali: m.verbali }, oggiIso).filter((s) => s.entro && s.giorni != null && s.stato !== 'fatto')
      .map((s) => ({ giorni: s.giorni!, testo: s.cosa, nota: `entro il ${s.entro} · ${SCADENZA_LABEL[s.stato]}`, onclick: "lvApri('pagina:scadenze')", urgente: s.stato !== 'aperta' }))
    : []
  const ctu = !haParte(l, 'corrispettivi') ? [] : parcelleDi(l).flatMap((p) => (p.ctu ? [p.ctu] : [])).flatMap((c) => {
    const s = scadenzeCtu(c)
    return ([['Domanda di liquidazione del compenso (consulenza)', s.compenso], ['Domanda per le spese di viaggio (consulenza)', s.viaggi]] as const).flatMap(([testo, d]) => {
      if (!d) return []
      const giorni = Math.round((Date.parse(d.split('/').reverse().join('-')) - Date.parse(oggiIso)) / 864e5)
      return [{ giorni, testo, nota: `entro il ${d}`, onclick: "lvApri('pagina:corrispettivi')", urgente: giorni <= 15 }]
    })
  })
  return [...legge, ...ctu].sort((a, b) => a.giorni - b.giorni)
}

export function paginaRiepilogo(l: Lavoro, x: { controlli: Controllo[]; motore: ContabilitaMotore | null; documenti: RiepilogoDocumenti | null; oggi: string; conDocumenti: boolean }): string {
  const privato = !!datiContabilita(l).privato
  const stavi = inCorso(l, x.documenti), scade = termini(l, x.motore, x.oggi)
  const daVedere = x.controlli.filter((c) => c.livello !== 'nota')
  const fasi = x.conDocumenti ? x.documenti?.fasi ?? [] : []
  const senzaComputo = !l.revisioni.length
  const sotto = [privato ? 'Lavoro privato' : 'Opera pubblica', l.dati.committente, l.dati.comune].filter(Boolean).join(' · ')
  const titolo = [l.dati.codice, String(l.dati.oggetto || 'Lavoro senza oggetto')].filter(Boolean).join(' · ')
  return `<section class="lv-page lv-dati">
    ${testataHtml({ titolo, sottotitolo: sotto, aiuto: '<p>Che cosa stavi facendo, che cosa manca, che cosa scade: ogni riga apre la pagina dove si lavora. I controlli sono quelli della scheda «Controlli», i termini quelli dello scadenziario; il conteggio delle fasi dice quanti documenti sono pronti sul totale.</p>' })}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo"><div class="lv-rie">
      ${stavi.length ? riquadro('corso', 'Che cosa stavi facendo', righe(stavi)) : ''}
      ${riquadro('manca', 'Che cosa manca', daVedere.length
    ? `<p class="lv-nota">${esc(inBreve(daVedere))}</p>${righe(daVedere.slice(0, RIGHE).map((c) => ({ testo: c.testo, segno: SEGNO[c.livello].icona, onclick: c.campo || c.dove ? `lvRvVai(${q(c.chiave)})` : "lvApri('pagina:controlli')" })))}`
    : '<p class="lv-nota">✓ I controlli non hanno trovato niente da correggere né da guardare.</p>', link(daVedere.length > RIGHE ? `Tutti i controlli (${daVedere.length}) →` : 'I controlli →', "lvApri('pagina:controlli')"))}
      ${scade.length ? riquadro('scade', 'Che cosa scade', righe(scade.slice(0, RIGHE)), scade.length > RIGHE ? link(`Tutti i termini (${scade.length}) →`, "lvApri('pagina:scadenze')") : '') : ''}
      ${fasi.length ? riquadro('fasi', 'I documenti, fase per fase', righe(fasi.map((f) => ({ testo: f.etichetta, nota: f.conta ? `${f.fatti} pronti su ${f.conta}` : 'nessun documento', segno: f.conta && f.fatti === f.conta ? '✓' : '', onclick: `lvDocumenti(${q(f.pagina)})` }))), privato ? link('Il percorso: sposta, aggiungi →', `lvDocumenti('percorso')`) : '') : ''}
      ${senzaComputo ? riquadro('aggiungi', 'Aggiungi al lavoro', `<p class="lv-nota">Non c'è ancora un computo: ${privato ? 'è facoltativo' : 'si aggiunge quando la fase lo chiede'}.</p>`,
    `${link('＋ Computo, contabilità, parcella…', 'lvSoloComputo()')}${x.conDocumenti ? link('＋ Un documento…', 'lvUnDocumento()') : ''}`) : ''}
    </div></div>
  </section>`
}
