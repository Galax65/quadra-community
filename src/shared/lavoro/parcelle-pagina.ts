/**
 * LE PARCELLE DI UN LAVORO, da mostrare: la pagina e la stampa comuni (shared/corrispettivi/pagina.ts)
 * con quello che solo un lavoro sa — da quale revisione viene il valore di un'opera, con quali
 * categorie, e il quadro economico in cui il totale va copiato (la riga ricorda la parcella).
 * Modulo PURO.
 */
import type { Corrispettivi, EsitoCorr } from '../corrispettivi/calcolo'
import { type AmbienteParcelle, type VistaPrestazioni, paginaParcelle, stampaParcella } from '../corrispettivi/pagina'
import type { Lavoro } from './modello'
import { haParte } from './parti'
import { type Parcella, categoriePrincipali, nomeRevisione, parcelleDi, revisioniPerParcelle, valoreOpera } from './parcelle'

export { righeRiepilogo, type VistaPrestazioni } from '../corrispettivi/pagina'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
/** Solo la codifica JS: l'attributo intero passa poi da esc() una volta sola. */
const q = (s: string): string => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`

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

/** Le revisioni il cui quadro economico ha una riga presa dalla parcella. */
const nelQE = (l: Lavoro, id: string): string[] => revisioniPerParcelle(l).filter((r) => r.qe?.righeB?.some((x) => x.parcella === id)).map(nomeRevisione)

function portaNelQE(l: Lavoro): string {
  const revs = revisioniPerParcelle(l)
  return revs.length
    ? `<select class="ehb-input lv-co__nuova" title="Spese tecniche = il corrispettivo di questa parcella, con cassa e IVA: l'importo si copia e la riga ricorda la parcella" onchange="${esc('lvCoQE(this.value);this.selectedIndex=0')}"><option value="">→ Porta nel quadro economico di…</option>${revs.map((r) => `<option value="${esc(r.id)}">${esc(nomeRevisione(r))}</option>`).join('')}</select>`
    : ''
}

/** Una parcella da sola: per chi è, si scrive nei dati del lavoro. */
const PER_CHI = '<p class="dg-nota">Oggetto, committente e comune, in testa alla stampa, sono nei <button type="button" class="ehb-btn ehb-btn--ghost ehb-btn--sm" onclick="lvApriDati()">Dati del lavoro →</button></p>'

/** Il lavoro, come lo vede la pagina delle parcelle. */
export const ambienteLavoro = (l: Lavoro, istanza = false): AmbienteParcelle => ({
  ...(istanza ? { istanza } : {}),
  parcelle: parcelleDi(l), dati: l.dati, valuta: (o) => valoreOpera(l, o), ...(haParte(l, 'computo') ? { pastiglie: [{ testo: 'computo', tono: 'fase' }] } : { prima: PER_CHI }),
  // un file di soli corrispettivi (parti.ts), senza revisioni: le colonne del computo non servono
  ...(haParte(l, 'computo') || l.revisioni.length || parcelleDi(l).some((p) => [...p.opere, ...(p.privata?.righe ?? [])].some((o) => o.fonte && o.fonte.da !== 'mano')) ? { lavoro: { fonte: (i, o) => sceltaFonte(l, i, o) + sceltaCategorie(l, i, o), nelQE: (id) => nelQE(l, id), portaNelQE: () => portaNelQE(l) } } : {}),
})
export const paginaCorrispettivi = (l: Lavoro, p: Parcella | null, vista: VistaPrestazioni = 'auto', istanza = false): string => paginaParcelle(ambienteLavoro(l, istanza), p, vista)
export const corrispettiviHTML = (l: Lavoro, p: Parcella, e: EsitoCorr, oggi: string): string => stampaParcella(ambienteLavoro(l), p, e, oggi)
