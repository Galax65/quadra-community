/**
 * Contabilità — REVISIONE DEI PREZZI (art. 60 D.Lgs. 36/2023 come modificato dal
 * D.Lgs. 209/2024, Allegato II.2-bis).
 *
 * Lavori (art. 60 c. 2 lett. a; All. II.2-bis, Tab. B): se la variazione
 * (ISpx − ISmo) / ISmo dell'indice sintetico revisionale supera il 3%, il SAL
 * revisionale è SALrpx = SALcpx × 0,9 × (variazione − 3%) — e simmetricamente in
 * diminuzione. ISmo = indice del mese di aggiudicazione; ISpx = indice più
 * aggiornato del periodo di maturazione del SAL (per un SAL di più mesi, la media:
 * la inserisce il DL). SALcpx = importo maturato nel periodo ai prezzi
 * contrattuali, compresa la sicurezza (calcolato in contabilita.ts). Il SAL
 * revisionale accompagna ogni SAL (art. 5 c. 4). Servizi e forniture: 5% e 80%.
 */
import type { Appalto, RevisionePrezzi } from './types'
import { renderDocPage, escHtml } from '../../../shared/doc/doc'
import { eur } from '../../../shared/format'
import type { Partita, Sal, ListaEconomia } from './types'
import { calcolaSals } from './contabilita'
import { enteDi, footerFieldsDi, headMetaDi, kickerDi, firmeHTML, ilDirettore, DA_CONFERMARE, discDi, nomeSal } from './doc-common'


const r2 = (n: number): number => { const x = Math.abs(n) * 100; return Math.sign(n) * Math.round(Number(x.toPrecision(15))) / 100 }

export function parametriRevisione(appalto: Appalto): { sogliaPct: number; quotaPct: number } {
  const lavori = !appalto.tipologia || appalto.tipologia === 'lavori'
  const rv: RevisionePrezzi | undefined = appalto.revisione
  return {
    sogliaPct: rv?.sogliaPct ?? (lavori ? 3 : 5),
    quotaPct: rv?.quotaPct ?? (lavori ? 90 : 80),
  }
}

export interface EsitoRevisione {
  /** Variazione % dell'indice rispetto alla base (null se manca un indice). */
  variazionePct: number | null
  /** true se la variazione supera la soglia. */
  attivata: boolean
  /** Percentuale effettivamente riconosciuta sull'importo (con segno). */
  percentualeRiconosciuta: number
  /** Compensazione sull'importo indicato (con segno). */
  importo: number
}

/**
 * Compensazione per una quota di prestazioni di importo `base` eseguite quando
 * l'indice vale `indice` (base della clausola `indiceBase`).
 */
export function compensazioneRevisione(appalto: Appalto, base: number, indice: number | null | undefined): EsitoRevisione {
  const rv = appalto.revisione
  const nulla: EsitoRevisione = { variazionePct: null, attivata: false, percentualeRiconosciuta: 0, importo: 0 }
  if (!rv?.attiva || !rv.indiceBase || indice == null || !Number.isFinite(indice)) return nulla
  const { sogliaPct, quotaPct } = parametriRevisione(appalto)
  // il coefficiente (ISpx − ISmo) / ISmo si arrotonda alla QUARTA cifra decimale,
  // per eccesso dal 5 (Tab. B c. 4): in percentuale, due decimali
  const coeff = (indice - rv.indiceBase) / rv.indiceBase
  const variazionePct = Math.sign(coeff) * Math.round(Number((Math.abs(coeff) * 1e4).toPrecision(12))) / 100
  const eccedenza = Math.abs(variazionePct) - sogliaPct
  if (eccedenza <= 0) return { ...nulla, variazionePct }
  const percentualeRiconosciuta = Math.sign(variazionePct) * eccedenza * quotaPct / 100
  return { variazionePct, attivata: true, percentualeRiconosciuta, importo: r2(base * percentualeRiconosciuta / 100) }
}

// ── ACCORDO QUADRO (art. 59): importo massimo e contratti applicativi ─────────
export interface StatoAccordoQuadro {
  importoMassimo: number
  impegnato: number
  residuo: number
  /** % dell'importo massimo già impegnata dai contratti applicativi. */
  utilizzoPct: number | null
  superato: boolean
}

/* ── IL SAL REVISIONALE (All. II.2-bis, art. 5 c. 4 e Tab. B) ───────────────
   Il DL lo trasmette a integrazione di ciascun SAL: per ogni periodo l'indice,
   la variazione rispetto al mese di aggiudicazione, l'importo maturato (SALc)
   e il SAL revisionale (SALr). Gli importi vengono da calcolaSals: la stessa
   cascata del SAL e del certificato. */
export function salRevisionaleHTML(appalto: Appalto, partite: Partita[], sals: Sal[], numero: number, liste?: ListaEconomia[]): string {
  const rv = appalto.revisione
  if (!rv?.attiva) throw new Error('La clausola di revisione dei prezzi non è attiva: si attiva nei dati del contratto')
  const { sogliaPct, quotaPct } = parametriRevisione(appalto)
  const res = calcolaSals(appalto, partite, sals, liste).filter((r) => r.numero <= numero)
  const pct = (n: number | null): string => (n == null ? '—' : `${n.toFixed(2).replace('.', ',')}%`)
  const righe = res.map((r) => {
    const ind = sals.find((s) => s.numero === r.numero)?.indiceRevisione
    const v = r.variazioneIndicePct
    const ecc = v == null ? null : Math.max(0, Math.abs(v) - sogliaPct) * Math.sign(v)
    return `<tr${r.numero === numero ? ' class="tot"' : ''}>
      <td class="num">${r.numero}</td><td>${escHtml(r.data || '')}</td>
      <td class="num">${ind != null ? escHtml(String(ind).replace('.', ',')) : DA_CONFERMARE}</td>
      <td class="num">${pct(v)}</td><td class="num">${pct(ecc)}</td>
      <td class="num">${eur(r.baseRevisione)}</td><td class="num">${eur(r.revisioneSal)}</td></tr>`
  }).join('')
  const cur = res.find((r) => r.numero === numero)
  const body = `
    <p class="prose">Indice sintetico revisionale del mese di aggiudicazione${rv.descrizioneIndice ? ` (${escHtml(rv.descrizioneIndice)})` : ''}: <b>ISmo = ${rv.indiceBase != null ? escHtml(String(rv.indiceBase).replace('.', ',')) : DA_CONFERMARE}</b>.</p>
    <p class="prose">Se la variazione (ISpx − ISmo) / ISmo, arrotondata alla quarta cifra decimale, supera il ${sogliaPct}% in aumento o in diminuzione, il SAL revisionale del periodo è <b>SALr = SALc × ${(quotaPct / 100).toFixed(2).replace('.', ',')} × (variazione ∓ ${sogliaPct}%)</b>, dove SALc è l'importo maturato nel periodo ai prezzi contrattuali, compresi gli oneri della sicurezza e al lordo di recuperi e trattenute.</p>
    <table class="dtable">
      <thead><tr><th class="num">SAL</th><th>Data</th><th class="num">Indice ISpx</th><th class="num">Variazione</th><th class="num">Eccedenza sulla soglia</th><th class="num">SALc (maturato nel periodo)</th><th class="num">SALr (revisionale)</th></tr></thead>
      <tbody>${righe}
        <tr class="tot"><td colspan="6">Compensazione per revisione dei prezzi a tutto il ${escHtml(nomeSal(numero, sals))}</td><td class="num">${eur(cur?.revisioneProgressiva ?? 0)}</td></tr>
      </tbody>
    </table>
    <p class="note">La compensazione si applica alle prestazioni eseguite dopo l'attivazione della clausola ed è regolata al pagamento di ciascun SAL; gli importi non regolati si compensano sulla rata di saldo (All. II.2-bis, art. 5 cc. 6-7). Il SAL revisionale integra lo stato di avanzamento n. ${numero} e il relativo certificato di pagamento.</p>
    ${firmeHTML([{ ruolo: ilDirettore(appalto), nome: appalto.direttoreLavori }])}`
  return renderDocPage({
    tool: 'contabilita', brand: 'none', enteHeader: enteDi(appalto),
    kicker: kickerDi(appalto, `SAL revisionale ${numero}`),
    title: `SAL revisionale n. ${numero}`,
    sub: 'revisione dei prezzi — art. 60 D.Lgs. 36/2023',
    headMeta: headMetaDi(appalto),
    bodyHTML: body,
    footer: { fields: footerFieldsDi(appalto), disc: discDi(appalto, 'Art. 60 D.Lgs. 36/2023; Allegato II.2-bis, art. 5 e Tabella B. Importi al netto di IVA.'), page: `SAL revisionale ${numero}` },
    docTitle: `SAL revisionale n. ${numero}`,
  })
}
