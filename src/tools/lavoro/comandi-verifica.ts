/**
 * COMANDI — la stampa «Verifica interna del progetto» e il confronto fra due revisioni. Tutti e
 * due leggono e basta: il lavoro non cambia.
 */
import { esaminaLavoro, type Controllo, type Revisione } from '../../shared/lavoro'
import { type ConfrontoRevisioni, confrontaRevisioni } from '../../shared/revisore/confronto-revisioni'
import { REGISTRO_LAVORO } from '../../shared/revisore/regole-lavoro'
import { leggiScelte, opzioniStudio, scelteInChiaro } from '../../shared/revisore/taratura-studio'
import { AREE_LAVORO, TIPO_CAMBIO, cambioATesto, conSegno, confrontoHTML, nomeRevisione, nonGuardatoDalLavoro, verificaInternaHTML } from '../../shared/revisore/verifica-stampa'
import { stampaHtml } from './comandi-cantiere'
import { scaffaleControlli } from './comandi-prezzi'
import { finestra, scelta } from './finestre'
import { eur } from './schermata'
import { L, esc, oggi, rev, toast } from './stato'

/** Il prezzario del lavoro, aspettando che si legga: la verifica lo confronta, o dice che non l'ha fatto. */
async function prezzarioLetto(): Promise<Exclude<ReturnType<typeof scaffaleControlli>, 'carica'> | null> {
  for (let i = 0; i < 60; i++) {
    const s = scaffaleControlli(); if (s !== 'carica') return s
    if (!i) toast('Leggo il prezzario…')
    await new Promise((f) => setTimeout(f, 250))
  }
  return null
}

export async function lvVerificaStampa(): Promise<void> {
  const s = await prezzarioLetto(), e = esaminaLavoro(L, { ...opzioniStudio(), ...(s ? { prezzari: s } : {}) })
  const come = (c: Controllo): string => REGISTRO_LAVORO.get(c.regola)!.come
  stampaHtml('Verifica interna del progetto', verificaInternaHTML(L, {
    aperti: e.aperti.map((c) => ({ livello: c.livello, area: c.area, testo: c.testo, come: come(c) })),
    chiusi: e.chiusi.map((c) => ({ livello: c.livello, area: c.area, testo: c.testo, nota: c.nota, ...(c.data ? { data: c.data } : {}) })),
    aree: AREE_LAVORO, nonGuardato: [...scelteInChiaro(leggiScelte(), REGISTRO_LAVORO), ...nonGuardatoDalLavoro(L, !!s)],
  }, oggi()))
}

/* ── due revisioni a confronto ────────────────────────────────────────── */

const MAX = 300
export function confrontoTabella(c: ConfrontoRevisioni, prima: Revisione, dopo: Revisione): string {
  const riga = (t: string, a: number, b: number, forte = false): string => `<tr${forte ? ' class="is-ok"' : ''}><th>${t}</th><td>${eur(a)}</td><td>${eur(b)}</td><td>${conSegno(b - a)}</td></tr>`
  return `<p class="lv-nota">Dalla differenza più grande. Gli importi sono quelli del computo, prima del ribasso. Il lavoro non cambia.</p>
    <table class="lv-cfr"><thead><tr><th></th><th>${esc(nomeRevisione(prima))}</th><th>${esc(nomeRevisione(dopo))}</th><th>Differenza</th></tr></thead><tbody>
      ${riga('Lavori', c.prima.lavori, c.dopo.lavori)}${riga('Costi della sicurezza', c.prima.sicurezza, c.dopo.sicurezza)}${riga('Totale', c.prima.totale, c.dopo.totale, true)}</tbody></table>
    ${c.righe.length ? `<p class="lv-nota"><b>${c.righe.length === 1 ? 'Una voce cambiata' : `${c.righe.length} voci cambiate`}</b>, ${c.uguali} uguali:</p>
    <div class="lv-cfr-scorre" tabindex="0" role="region" aria-label="Voci cambiate"><table class="lv-cfr" id="lv-cfr-rev"><thead><tr><th>Codice</th><th>Designazione</th><th>Che cosa</th><th>Effetto</th></tr></thead><tbody>
      ${c.righe.slice(0, MAX).map((x) => { const y = (x.dopo ?? x.prima)!; return `<tr data-tipo="${x.tipo}"><td class="lv-cfr-cod">${esc(y.codice)}</td><td>${esc(y.descrizione)}</td><td><b>${TIPO_CAMBIO[x.tipo]}</b>: ${esc(cambioATesto(x))}</td><td>${conSegno(x.effetto)}</td></tr>` }).join('')}
    </tbody></table></div>${c.righe.length > MAX ? `<p class="lv-nota">E altre ${c.righe.length - MAX}: nella stampa ci sono tutte.</p>` : ''}` : `<p class="lv-nota">✓ Le ${c.uguali} voci sono uguali.</p>`}`
}

/** La tappa aperta contro un'altra revisione: prima quella più vecchia, poi quella più nuova. */
export async function lvConfrontaRevisioni(): Promise<void> {
  const r = rev(); if (!r) return
  const altre = [...L.revisioni].filter((x) => x.id !== r.id).sort((a, b) => b.ordine - a.ordine)
  if (!altre.length) { toast('Per confrontare servono due revisioni'); return }
  // quella da cui è nata, o la più vicina prima di lei
  let id = (altre.find((x) => x.id === r.da) ?? altre.find((x) => x.ordine < r.ordine) ?? altre[0]!).id
  if (altre.length > 1) {
    const v = await finestra(`Confronta ${nomeRevisione(r)}`, scelta('con', 'Con quale revisione', altre.map((x): [string, string] => [x.id, nomeRevisione(x)]), id), 'Confronta')
    if (!v?.con) return
    id = v.con
  }
  const x = altre.find((y) => y.id === id)!, [prima, dopo] = x.ordine < r.ordine ? [x, r] : [r, x]
  const c = confrontaRevisioni(L, prima.id, dopo.id)
  if (await finestra('Che cosa è cambiato', `<div class="lv-confronto">${confrontoTabella(c, prima, dopo)}</div>`, 'Stampa…')) stampaHtml('Confronto fra revisioni', confrontoHTML(L, c, oggi()))
}
