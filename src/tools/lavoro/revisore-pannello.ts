/**
 * IL REVISORE A SCHERMO: l'indicatore nel piede, il pannello a destra (al posto dell'elenco
 * prezzi) e i segni accanto alle voci e alle righe. Qui c'è solo l'HTML; i comandi `lvRv…` sono in
 * comandi-revisore.ts, le regole in shared/revisore. Modulo PURO.
 */
import { numeriVoci, type Controllo, type ControlloChiuso, type Lavoro, type Posto, type Revisione } from '../../shared/lavoro'
import type { LivelloRegola } from '../../shared/revisore/regole'
import { REGISTRO_LAVORO } from '../../shared/revisore/regole-lavoro'
import { SEGNO, inBreve } from '../../shared/revisore/riepilogo'
import { manigliaHtml } from '../../shared/ui/ridimensiona'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
/** Una chiave dentro un attributo onclick (le chiavi hanno id e testi di chi scrive). */
const q = (s: string): string => esc(`'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`)
const euro = (x: number | null): string => (x == null ? 'prezzo non pubblicato' : `${x.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' as unknown as boolean })} €`)

export type FiltroLivello = 'tutti' | LivelloRegola | 'chiusi'
export interface VistaRevisore {
  aperto: boolean
  livello: FiltroLivello
  area: string
  /** Solo quelli di una voce (dal segno nella griglia). */
  voce: { id: string; nome: string } | null
  /** Le spiegazioni aperte («Che cosa vuol dire?»). */
  spiega: Set<string>
}
export const nuovaVistaRevisore = (): VistaRevisore => ({ aperto: false, livello: 'tutti', area: '', voce: null, spiega: new Set() })

export interface Esame { aperti: Controllo[]; chiusi: ControlloChiuso[]; /** I prezzi sono stati confrontati col prezzario. */ conPrezzario: boolean }

/** Quello che sta nel piede. Prima del primo esame dice che sta guardando. */
export function indicatoreHtml(e: Esame | null, aperto: boolean): string {
  const peggiore = e?.aperti[0]?.livello
  const testo = e ? inBreve(e.aperti) : 'controllo in corso…'
  return `<button type="button" class="ehb-btn ehb-btn--sm ehb-btn--ghost lv-rv-ind${peggiore ? ` is-${peggiore}` : ''}" onclick="lvRvAlterna()" aria-expanded="${aperto}" title="${aperto ? 'Chiudi i controlli' : 'I controlli di tutto il lavoro, a destra'}${e && !e.conPrezzario ? '. I prezzi non sono ancora confrontati col prezzario' : ''}"><span aria-hidden="true">${peggiore ? SEGNO[peggiore].icona : e ? '✓' : '…'}</span> ${esc(testo)}</button>`
}

/** Le voci di cui parla un controllo; un articolo vale per le voci che lo usano. */
export function vociDi(r: Revisione, c: Controllo): Posto[] {
  const pp = c.posti?.length ? c.posti : c.articolo ? [{ articolo: c.articolo }] : []
  return pp.flatMap((p): Posto[] => (p.voce ? [p] : r.voci.filter((v) => v.articolo === p.articolo).map((v) => ({ voce: v.id, articolo: p.articolo! }))))
}

/** Dove stanno le voci di cui parla un controllo: la sua revisione, o quella da cui legge il suo SAL. */
export function revisioneDi(l: Lavoro, c: Pick<Controllo, 'dove'>): Revisione | undefined {
  const id = l.avanzamenti.find((a) => a.id === c.dove)?.leggeDa ?? c.dove
  return l.revisioni.find((r) => r.id === id)
}

/** I segni della griglia: per voce, e per riga («voce|riga»). I promemoria restano nel pannello. `dove`: il SAL aperto, se la pagina è la sua. */
export function segni(r: Revisione, aperti: Controllo[], dove = r.id): Map<string, Controllo[]> {
  const out = new Map<string, Controllo[]>()
  for (const c of aperti) if (c.dove === dove && c.livello !== 'nota' && c.area !== 'quadro economico') {
    for (const k of new Set(vociDi(r, c).map((p) => (p.riga != null ? `${p.voce}|${p.riga}` : p.voce!)))) { const x = out.get(k); if (x) x.push(c); else out.set(k, [c]) }
  }
  return out
}
/** `corto`: sulla riga di misura c'è poco posto. */
export function segnoHtml(voce: string, cc: Controllo[], corto = false): string {
  const s = SEGNO[cc[0]!.livello], testo = cc.map((c) => c.testo).join('\n')
  return `<button type="button" class="lv-segno is-${cc[0]!.livello}" tabindex="-1" onclick="event.stopPropagation();lvRvVoce(${q(voce)})" title="${esc(testo)}" aria-label="${esc(`${s.titolo}: ${testo}`)}"><span aria-hidden="true">${s.icona}</span> ${cc.length > 1 ? `${cc.length} ` : ''}${corto ? s.breve.replace('da ', '').replace('correggere', 'correggi').replace('guardare', 'guarda') : s.breve}</button>`
}

/** Si può andare dove si corregge? */
export function siApre(l: Lavoro, c: Controllo): boolean {
  return !!c.campo || (!!c.dove && (c.area === 'analisi' || l.revisioni.some((r) => r.id === c.dove) || l.avanzamenti.some((a) => a.id === c.dove)))
}
/** La correzione si può applicare: la revisione è aperta, e in perizia il prezzo di contratto non si tocca. */
export function siCorregge(l: Lavoro, c: Controllo): boolean {
  const r = l.revisioni.find((x) => x.id === c.dove), a = r?.articoli.find((x) => x.id === c.articolo)
  if (!r || r.stato !== 'aperta') return false
  return c.richiamo ? true : !!c.correzione && !!a && (c.correzione.campo !== 'prezzo' || r.tipo !== 'perizia' || a.origine === 'np')
}
/** Una voce di prezzario al posto di un nuovo prezzo: nel computo aperto (in perizia le voci sono legate al contratto). */
const siUsa = (l: Lavoro, c: Controllo): boolean => l.revisioni.some((r) => r.id === c.dove && r.stato === 'aperta' && r.tipo === 'computo')

/** Quanti posti si elencano sotto un controllo che ne ha tanti. */
const POSTI = 8
/** Quante righe si disegnano: oltre, si filtra. */
export const MAX_RIGHE = 150

function rigaHtml(l: Lavoro, c: Controllo | ControlloChiuso, v: VistaRevisore): string {
  const g = REGISTRO_LAVORO.get(c.regola)!, k = q(c.chiave), chiuso = 'nota' in c, spiega = v.spiega.has(c.chiave)
  const b = (onclick: string, testo: string, titolo: string, stile = 'ghost'): string => `<button type="button" class="ehb-btn ehb-btn--sm ehb-btn--${stile}" data-rv-f="${esc(`${onclick.split('(')[0]}|${c.chiave}`)}" onclick="${onclick}" title="${esc(titolo)}">${testo}</button>`
  const r = revisioneDi(l, c), pp = r && c.area !== 'quadro economico' ? vociDi(r, c) : []
  const num = r ? numeriVoci(r, 'categorie') : null // gli stessi numeri del testo e delle stampe
  const testo = `<span class="lv-rv-ic" aria-hidden="true">${SEGNO[c.livello].icona}</span><span class="lv-rv-sr">${SEGNO[c.livello].titolo}: </span>${esc(c.testo)}`
  return `<li class="lv-rv-riga is-${c.livello}" data-regola="${esc(c.regola)}" data-chiave="${esc(c.chiave)}">
    ${!chiuso && siApre(l, c) ? `<button type="button" class="lv-rv-t" data-rv-f="${esc(`vai|${c.chiave}`)}" onclick="lvRvVai(${k})" title="Vai dove si corregge">${testo}</button>` : `<div class="lv-rv-t">${testo}</div>`}
    ${!chiuso && pp.length > 1 ? `<div class="lv-rv-posti">${pp.slice(0, POSTI).map((p, i) => `<button type="button" class="lv-pz-link" onclick="lvRvVai(${k},${i})">voce ${num!.get(p.voce!) ?? '?'}${p.riga != null ? `, riga ${p.riga + 1}` : ''}</button>`).join(' ')}${pp.length > POSTI ? ` e altre ${pp.length - POSTI}` : ''}</div>` : ''}
    ${!chiuso && c.candidate?.length ? `<ul class="lv-rv-cand">${c.candidate.map((x, i) => `<li><b>${esc(x.codice)}</b> ${esc(x.descrizione)}<br><small>${esc(x.um)} · ${euro(x.prezzo)} · ${esc(x.prezzario)}</small>${siUsa(l, c) ? ` ${b(`lvRvUsa(${k},${i})`, 'Usa questa…', 'Le voci passano a questo articolo del prezzario: prima si vede l\'effetto')}` : ''}</li>`).join('')}</ul>` : ''}
    ${chiuso ? `<p class="lv-rv-nota">«${esc(c.nota)}»${c.data ? ` <small>${esc(c.data)}</small>` : ''}</p>` : ''}
    ${spiega ? `<div class="lv-rv-spiega"><p><b>${esc(g.titolo)}.</b> ${esc(g.che)}</p><p>${esc(g.perche)}</p><p>${esc(g.come)}</p>${g.fonte ? `<p><small>${esc(g.fonte.norma)}, letta il ${esc(g.fonte.verificata)}</small></p>` : ''}</div>` : ''}
    <div class="lv-rv-az">
      ${!chiuso && siCorregge(l, c) ? b(`lvRvCorreggi(${k})`, 'Correggi…', 'Mostra il valore di adesso e quello nuovo, e chiede conferma', 'accent-soft') : ''}
      ${chiuso ? b(`lvRvRiapri(${k})`, 'Riapri', 'L\'avviso torna fra quelli aperti, e la nota si toglie') : g.ferma ? '' : b(`lvRvChiudiCon(${k})`, 'Va bene così…', 'Chiude l\'avviso con una nota. Se i dati cambiano, torna')}
      ${b(`lvRvSpiega(${k})`, 'Che cosa vuol dire?', 'Perché conta e come si corregge')}
    </div>
  </li>`
}

const vociDelControllo = (l: Lavoro, c: Controllo): Posto[] => { const r = revisioneDi(l, c); return r ? vociDi(r, c) : [] }
/** I controlli che passano i filtri del pannello. */
export function filtrati(l: Lavoro, e: Esame, v: VistaRevisore): (Controllo | ControlloChiuso)[] {
  const base: (Controllo | ControlloChiuso)[] = v.livello === 'chiusi' ? e.chiusi : e.aperti
  return base.filter((c) => (v.livello === 'tutti' || v.livello === 'chiusi' || c.livello === v.livello) && (!v.area || c.area === v.area)
    && (!v.voce || vociDelControllo(l, c).some((p) => p.voce === v.voce!.id)))
}

export function pannelloRevisoreHtml(l: Lavoro, e: Esame | null, v: VistaRevisore): string {
  const n = (x: LivelloRegola): number => e?.aperti.filter((c) => c.livello === x).length ?? 0
  const livelli: [FiltroLivello, string, string][] = [
    ['tutti', `Tutti ${e?.aperti.length ?? 0}`, 'Tutti i controlli aperti'],
    ...(['errore', 'avviso', 'nota'] as const).map((x): [FiltroLivello, string, string] => [x, `${SEGNO[x].icona} ${n(x)}`, SEGNO[x].titolo]),
    ['chiusi', `Chiusi ${e?.chiusi.length ?? 0}`, 'Chiusi con una nota'],
  ]
  const aree = [...new Set([...(e?.aperti ?? []), ...(e?.chiusi ?? [])].map((c) => c.area as string))]
  const cc = e ? filtrati(l, e, v) : []
  return `<aside class="lv-prezzi lv-revisore" id="lv-revisore" aria-label="Controlli del lavoro">${manigliaHtml('--pz-w', { lato: 'sinistra', min: 220, max: 720 })}
    <div class="lv-pz-hd">
      <div class="lv-pz-t">Controlli<span>${esc(e ? inBreve(e.aperti, true) : 'controllo in corso…')}</span></div>
      <button class="ehb-icon-btn" onclick="lvRvAlterna()" title="Chiudi i controlli (si riaprono dal piede)" aria-label="Chiudi i controlli">✕</button>
    </div>
    <div class="lv-pz-schede" role="group" aria-label="Livello">${livelli.map(([id, t, titolo]) => `<button type="button" class="lv-pz-scheda${v.livello === id ? ' is-on' : ''}" aria-pressed="${v.livello === id}" aria-label="${esc(id === 'tutti' || id === 'chiusi' ? t : `${titolo}: ${n(id)}`)}" data-rv-f="liv|${id}" onclick="lvRvLivello('${id}')" title="${esc(titolo)}">${esc(t)}</button>`).join('')}</div>
    <select class="lv-pz-sel lv-rv-area" data-rv-f="area" onchange="lvRvArea(this.value)" aria-label="Area"><option value="">Tutte le aree</option>${aree.map((a) => `<option value="${esc(a)}"${a === v.area ? ' selected' : ''}>${esc(a.charAt(0).toUpperCase() + a.slice(1))}</option>`).join('')}</select>
    ${v.voce ? `<div class="lv-pz-sost" role="status"><span>Solo <b>${esc(v.voce.nome)}</b></span><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvRvVoce('')">Mostra tutti</button></div>` : ''}
    <div class="lv-pz-body" id="lv-rv-body">
      ${e && !e.conPrezzario ? '<p class="lv-pz-nota">Prezzi non ancora confrontati col prezzario.</p>' : ''}
      ${cc.length ? `<ul class="lv-rv-elenco">${cc.slice(0, MAX_RIGHE).map((c) => rigaHtml(l, c, v)).join('')}</ul>${cc.length > MAX_RIGHE ? `<p class="lv-pz-nota">E altri ${cc.length - MAX_RIGHE}: scegli un livello o un'area per vederli.</p>` : ''}`
        : `<p class="lv-pz-vuoto">${!e ? 'Controllo in corso…' : v.livello === 'chiusi' ? 'Nessun avviso chiuso con una nota.' : e.aperti.length ? 'Niente con questi filtri.' : '✓ Niente da segnalare.'}</p>`}
    </div>
  </aside>`
}

/** Gli avvisi chiusi, in fondo alla scheda «Controlli». */
export const chiusiHtml = (cc: ControlloChiuso[]): string => (cc.length ? `<section class="lv-ct lv-ctl"><h2>Chiusi con una nota <small>${cc.length}</small></h2><ul>${cc.map((c) => `<li data-regola="${esc(c.regola)}"><span class="lv-ctl__area" title="${esc(REGISTRO_LAVORO.get(c.regola)?.che)}">${esc(c.area)}</span> ${esc(c.testo)} <i>«${esc(c.nota)}»</i> <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvRvRiapri(${q(c.chiave)})" title="L'avviso torna fra quelli aperti, e la nota si toglie">Riapri</button></li>`).join('')}</ul></section>` : '')
