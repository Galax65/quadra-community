/**
 * IL QUADRO ECONOMICO DI SPESA sulla carta (A lavori, B somme a disposizione): da solo, dentro una
 * relazione, e nel raffronto fra progetto e perizia. I conti li fa shared/quadro-economico.ts.
 */
import { renderDocPage, escHtml } from '../../../shared/doc/doc'
import { eur, pctEsatta } from '../../../shared/format'
import { type QuadriPerizia, type RisultatoQE, raffrontoSomme, riferimentiBase } from '../../../shared/quadro-economico'
import type { Appalto } from './types'
import { discDi, enteDi, firmeHTML, footerFieldsDi } from './doc-common'

const DA_COMPLETARE = '<span class="bt-todo">da completare</span>'
const r = (k: string, v: string, cls = ''): string => `<tr${cls ? ` class="${cls}"` : ''}><td>${k}</td><td class="num">${v}</td></tr>`
const diff = (n: number): string => (n > 0 ? `+ ${eur(n)}` : n < 0 ? `− ${eur(-n)}` : eur(0))
const nota = (t: string): string => `<span class="sub">${t}</span>`
/** «10% di A»: come si calcola una riga in percentuale. */
const conto = (x: RisultatoQE['righeB'][number]): string => (x.tipo === 'percentuale'
  ? nota(`${pctEsatta(x.valore)} di ${escHtml(riferimentiBase(x.base).map((t) => (/^cat:/i.test(t) ? `categoria ${t.slice(4).trim()}` : t)).join(' + '))}`) : '')
/** Un rimando che non torna: sulla carta la riga non può sembrare a posto. */
const avvisi = (q: RisultatoQE, di = ''): string => q.avvisi.filter((a) => !a.consiglio).map((a) => `<p class="warn">Quadro economico${di}, riga ${escHtml(a.codice)}: ${escHtml(a.testo)}.</p>`).join('')

/** Una categoria dei lavori, sotto la riga A.1 di cui fa parte. */
const categoria = (nome: string): string => `<span style="padding-left:5mm">${escHtml(nome)}</span>`

/** La tabella di un quadro, con il suo titolo; `categorie`: di che cosa sono fatti i lavori, al lordo del ribasso. */
export function quadroSpesaHTML(q: RisultatoQE, titolo: string, ribasso?: QuadriPerizia['periziaRibasso'], categorie: [string, number][] = []): string {
  const div = categorie.map(([n, v]) => r(categoria(n), eur(v))).join('')
  const a1 = ribasso?.lordo != null
    ? r('A.1 Lavori, al lordo del ribasso', eur(ribasso.lordo)) + div + r(`Ribasso d'asta ${pctEsatta(ribasso.pct)}`, '− ' + eur(Math.round((ribasso.lordo - q.a1) * 100) / 100)) + r('Lavori al netto del ribasso', eur(q.a1))
    : r('A.1 Lavori', eur(q.a1)) + div
  return `${titolo ? `<p class="prose" style="margin-top:4mm"><b>${escHtml(titolo)}</b></p>` : ''}
    <table class="dtable"><tbody>
      ${a1}
      ${r('A.2 Oneri della sicurezza (non soggetti a ribasso)', eur(q.a2))}
      ${r('Totale lavori (A)', eur(q.a), 'tot')}
      ${q.righeB.map((x) => r(`${escHtml(x.codice)} ${x.descrizione ? escHtml(x.descrizione) : DA_COMPLETARE}${conto(x)}`, eur(x.importo))).join('')}
      ${r('Totale somme a disposizione (B)', eur(q.b), 'tot')}
      ${r('TOTALE GENERALE', eur(q.totale), 'tot')}
    </tbody></table>${avvisi(q)}`
}

/** I due quadri in una tabella sola: progetto, perizia e differenza, somme a disposizione comprese. Se ce n'è uno solo, quello. */
export function quadriPeriziaHTML(q: QuadriPerizia): string {
  const { progetto: p, perizia: z, periziaRibasso: rib, categorie = [] } = q
  if (!p || !z) return z ? quadroSpesaHTML(z, 'Quadro economico di perizia', rib, categorie.flatMap((c): [string, number][] => (c.perizia == null ? [] : [[c.nome, c.perizia]]))) : p ? quadroSpesaHTML(p, 'Quadro economico di progetto') : ''
  const riga = (k: string, a: number | null, b: number | null, cls = ''): string => `<tr${cls ? ` class="${cls}"` : ''}><td>${k}</td><td class="num">${a == null ? '—' : eur(a)}</td><td class="num">${b == null ? '—' : eur(b)}</td><td class="num">${diff(Math.round(((b ?? 0) - (a ?? 0)) * 100) / 100)}</td></tr>`
  const div = categorie.map((c) => riga(`${categoria(c.nome)}${c.progetto == null ? nota('nuova in perizia') : c.perizia == null ? nota('nel progetto; tolta in perizia') : ''}`, c.progetto, c.perizia)).join('')
  // la forma degli uffici: i lavori al lordo, il ribasso come riga sua, i lavori al netto
  const ribasso = rib?.lordo != null ? Math.round((z.a1 - rib.lordo) * 100) / 100 : 0
  const a1 = rib?.lordo != null ? riga('A.1 Lavori, al lordo del ribasso', p.a1, rib.lordo) + div + `<tr><td>Ribasso d'asta ${pctEsatta(rib.pct)}</td><td class="num">—</td><td class="num">${diff(ribasso)}</td><td class="num">${diff(ribasso)}</td></tr>`
      + `<tr><td>Lavori al netto del ribasso</td><td class="num">—</td><td class="num">${eur(z.a1)}</td><td class="num"></td></tr>`
    : riga(`A.1 Lavori${rib ? nota(`in progetto a base di gara; in perizia al netto del ribasso del ${pctEsatta(rib.pct)}`) : ''}`, p.a1, z.a1) + div
  return `<table class="dtable">
      <thead><tr><th>Voce</th><th class="num">Progetto</th><th class="num">Perizia</th><th class="num">Differenza</th></tr></thead>
      <tbody>
      ${a1}
      ${riga('A.2 Oneri della sicurezza (non soggetti a ribasso)', p.a2, z.a2)}
      ${riga('Totale lavori (A)', p.a, z.a, 'tot')}
      ${raffrontoSomme(p, z).map((x) => riga(`${escHtml(x.codice)} ${x.descrizione ? escHtml(x.descrizione) : DA_COMPLETARE}${x.codiceProgetto ? nota(`${escHtml(x.codiceProgetto)} nel progetto`) : x.progetto == null ? nota('nuova in perizia') : x.perizia == null ? nota('nel progetto; tolta in perizia') : ''}`, x.progetto, x.perizia)).join('')}
      ${riga('Totale somme a disposizione (B)', p.b, z.b, 'tot')}
      ${riga('TOTALE GENERALE', p.totale, z.totale, 'tot')}
      </tbody></table>${avvisi(p, ' di progetto')}${avvisi(z, ' di perizia')}`
}

/** Il quadro economico come elaborato, quando i lavori non vengono da un computo di Quadra. */
export function quadroEconomicoHTML(appalto: Omit<Appalto, 'modalita'>, q: RisultatoQE, o: { progettista?: string; data?: string; categorie?: [string, number][] } = {}): string {
  const a = appalto as Appalto
  return renderDocPage({
    tool: 'contabilita', brand: 'none', enteHeader: enteDi(a), kicker: escHtml(a.oggetto || ''), title: 'Quadro economico',
    ...(o.data ? { sub: o.data } : {}), headMeta: [],
    bodyHTML: `${quadroSpesaHTML(q, '', undefined, o.categorie)}${firmeHTML([{ ruolo: 'Il progettista', ...(o.progettista ? { nome: o.progettista } : {}) }])}`,
    footer: { fields: footerFieldsDi(a).filter((f) => f.k !== 'Impresa'), disc: discDi(a, a.privato ? 'Lavori e somme a disposizione del committente.' : 'Allegato I.7 al D.Lgs. 36/2023, art. 5.'), page: 'Quadro economico' },
    docTitle: 'Quadro economico',
  })
}
