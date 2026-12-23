/**
 * LA PAGINA DEL MODELLO BIM (sezione COMPUTO): il modello letto da un file
 * IFC o da Archicad aperto, per MATERIALI (gli strati di tutte le strutture)
 * o per ELEMENTI (muri, solai, porte… raggruppati per tipo). Si spuntano
 * elementi, strati o materiali interi; «Assegna una voce» apre l'elenco
 * prezzi e la voce scelta nasce nel computo con una riga di misura per ogni
 * elemento, la quantità letta dal modello. Accanto a ogni cosa, le voci che
 * già la misurano: si vede che cosa è computato e che cosa no.
 *
 * Modulo PURO: riceve lo stato, restituisce HTML (comandi lvBim… in comandi-bim.ts).
 */
import { type ComandiTestata, testataHtml } from '../../shared/griglia'
import { nomeConSigla, type Lavoro, type Revisione } from '../../shared/lavoro'
import {
  NOME_CATEGORIA, PROPRIETA_QUADRA, SENZA_PIANO, computato, statoElemento, categorieDiModello, type CategoriaBim, type DaRiprendere, gruppiElementi, gruppiMateriali, passaFiltro, pianiDi,
  valoriFiltro, type ElementoBim, type FiltroBim, type QuantitaElemento, type StratoBim,
} from '../../shared/bim/modello'
import { NOME_AMBITO, applicabile, etichettaMetodo, type AmbitoRegola, type RegolaBim } from '../../shared/bim/regole'
import { leggiRegoleStudio, regoleInUso } from '../../shared/bim/libreria-regole'

export interface VistaBim {
  modo: 'materiali' | 'elementi'
  /** '' = tutti i piani. */
  piano: string
  /** '' = tutti i tipi di elemento. */
  categoria: CategoriaBim | ''
  /** Stato di ristrutturazione, struttura (struttura composta, profilo, oggetto), materiale: '' = tutti. */
  stato: string
  nome: string
  materiale: string
  soloNonComputati: boolean
  q: string
  /** Le chiavi scelte: «guid|» per un elemento, «guid|strato» per uno strato. */
  sel: Set<string>
  /** I gruppi e gli elementi aperti (per vederne le righe o gli strati). */
  aperti: Set<string>
  /** Dopo ogni voce assegnata le spunte si tolgono: niente voci date per sbaglio a cose scelte prima e non più in vista. */
  togliDopo: boolean
  /** Il pannello «Voci nel modello» (proprietà di Archicad, scrivere, salvare) aperto. */
  memoria: boolean
  /** Il pannello «Regole» (la matrice delle regole: importare, vedere, applicare) aperto. */
  regole: boolean
  /**
   * La vista 3D: aperta, fissata in alto (resta visibile mentre scorre la tabella), colori (per stato
   * del computo o quelli del file), isola le cose scelte, taglio orizzontale 0–100.
   */
  d3: {
    aperta: boolean; fissa: boolean; colori: 'stato' | 'originali'; isola: boolean; taglio: number
    /** Dove sta: nella pagina (sopra la tabella), a destra della tabella, in un riquadro mobile sopra la pagina. */
    posto: PostoVista3d
    /** A destra: la larghezza della vista, in % della pagina. */
    larghezza: number
    /** Il riquadro mobile: posizione e misure in px (null = quelle di partenza). */
    riquadro: Riquadro3d | null
    /** Il riquadro mobile ridotto alla sola barra. */
    ridotto: boolean
  }
}

export type PostoVista3d = 'pagina' | 'destra' | 'riquadro'
export interface Riquadro3d { x: number; y: number; w: number; h: number }
export const POSTI_VISTA3D: [PostoVista3d, string][] = [['pagina', 'nella pagina'], ['destra', 'a destra'], ['riquadro', 'riquadro mobile']]
/** Il riquadro mobile di partenza: in basso a destra. */
export const RIQUADRO_INIZIALE = (larg: number, alto: number): Riquadro3d => {
  const w = Math.min(560, Math.max(320, Math.round(larg * 0.4))), h = Math.min(420, Math.max(260, Math.round(alto * 0.45)))
  return { x: Math.max(8, larg - w - 24), y: Math.max(8, alto - h - 24), w, h }
}
/** Il riquadro resta dentro la finestra (almeno la barra, per poterlo riprendere). */
export function riquadroDentro(r: Riquadro3d, larg: number, alto: number): Riquadro3d {
  const w = Math.max(280, Math.min(r.w, larg - 16)), h = Math.max(180, Math.min(r.h, alto - 16))
  return { w, h, x: Math.max(0, Math.min(r.x, larg - 120)), y: Math.max(0, Math.min(r.y, alto - 40)) }
}

export const nuovaVistaBim = (): VistaBim => ({
  modo: 'materiali', piano: '', categoria: '', stato: '', nome: '', materiale: '', soloNonComputati: false, q: '', sel: new Set(), aperti: new Set(), togliDopo: true, memoria: false, regole: false,
  d3: { aperta: false, fissa: true, colori: 'stato', isola: false, taglio: 100, posto: 'pagina', larghezza: 45, riquadro: null, ridotto: false },
})

/** I filtri della vista, per il modello (shared/bim). */
export const filtroVista = (v: VistaBim): FiltroBim => ({ piano: v.piano, categoria: v.categoria, stato: v.stato, nome: v.nome, materiale: v.materiale })
/** C'è almeno un filtro attivo (la ricerca e «solo non computati» a parte). */
export const filtriAttivi = (v: VistaBim): boolean => !!(v.piano || v.categoria || v.stato || v.nome || v.materiale)

/** Com'è la geometria della vista 3D (visore-bim.ts). */
export interface StatoVisorePagina {
  /** La geometria è disegnata. */
  pronto: boolean
  inCorso: boolean
  /** Il file IFC della geometria. */
  nome?: string
  /** Pezzi disegnati, e quanti di essi sono elementi del modello letto. */
  pezzi: number
  collegati: number
  errore?: string
}

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
const q = (s: string): string => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`
const n2 = (x: number | undefined): string => (x == null ? '' : x.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
const bottone = (etichetta: string, onclick: string, titolo = '', stile = 'ghost'): string =>
  `<button class="ehb-btn ehb-btn--sm ehb-btn--${stile}" onclick="${esc(onclick)}"${titolo ? ` title="${esc(titolo)}"` : ''}>${esc(etichetta)}</button>`

/** Le quantità da mostrare per categoria (le altre ci sono, si scelgono all'assegnazione). */
const MOSTRA: Partial<Record<string, [QuantitaElemento, string, string][]>> = {
  muro: [['facciaInterna', 'f. int.', 'm²'], ['facciaEsterna', 'f. est.', 'm²'], ['volume', 'V', 'm³']],
  solaio: [['superficieSuperiore', 'sup.', 'm²'], ['areaPianta', 'pianta', 'm²'], ['volume', 'V', 'm³']],
  copertura: [['superficieSuperiore', 'sup.', 'm²'], ['grondaie', 'gronde', 'm'], ['volume', 'V', 'm³']],
  porta: [['vano', 'vano', 'm²']], finestra: [['vano', 'vano', 'm²']], lucernario: [['vano', 'vano', 'm²']],
  zona: [['pavimento', 'pav.', 'm²'], ['perimetro', 'perim.', 'm'], ['pareti', 'pareti', 'm²']],
  trave: [['lunghezza', 'L', 'm'], ['volume', 'V', 'm³']], pilastro: [['altezza', 'H', 'm'], ['volume', 'V', 'm³']],
  parapetto: [['lunghezzaPianta', 'L pianta', 'm'], ['lunghezza', 'L 3D', 'm'], ['altezza', 'H', 'm']],
  scala: [['percorso', 'percorso', 'm'], ['numeroAlzate', 'alzate', 'n.'], ['rivestimentoScala', 'ped.+alz.', 'm²']],
}
const DEFAULT: [QuantitaElemento, string, string][] = [['volume', 'V', 'm³'], ['superficie', 'sup.', 'm²'], ['lunghezza', 'L', 'm']]
function quantitaBrevi(e: ElementoBim): string {
  const l = (MOSTRA[e.categoria] ?? DEFAULT).filter(([k]) => e.q[k] != null).map(([k, t, u]) => (u === 'n.' ? `${e.q[k]} ${t}` : `${t} ${n2(e.q[k])} ${u}`))
  return l.join(' · ') || '<span class="lv-bim-nulla">nessuna quantità</span>'
}

/** Le voci che misurano una cosa: i codici, piccoli; un clic apre la voce per queste cose (chiavi «guid|strato»). */
function voci(codici: Set<string> | undefined, chiavi: string[]): string {
  return codici?.size ? [...codici].map((c) => `<button type="button" class="lv-bim-voce" onclick="lvBimVoce(${q(c)},${q(chiavi.join('\n'))})" title="${esc(c)}: vai alla voce, cambia la misura, sostituisci l'articolo, togli">${esc(c)}</button>`).join('') : ''
}

const spunta = (on: boolean | 'misto', onclick: string, titolo: string): string =>
  `<input type="checkbox" class="lv-bim-sel"${on === true ? ' checked' : ''}${on === 'misto' ? ' data-misto="1"' : ''} onclick="${esc(onclick)}" title="${esc(titolo)}" aria-label="${esc(titolo)}">`
const statoSel = (chiavi: string[], sel: Set<string>): boolean | 'misto' => {
  const n = chiavi.filter((k) => sel.has(k)).length
  return n === 0 ? false : n === chiavi.length ? true : 'misto'
}
const freccia = (aperto: boolean, onclick: string): string =>
  `<button class="ehb-icon-btn lv-bim-apri" onclick="${esc(onclick)}" aria-expanded="${aperto}" title="${aperto ? 'Chiudi' : 'Apri'}">${aperto ? '▾' : '▸'}</button>`

export interface DatiPaginaBim {
  vista: VistaBim
  /** «guid|strato» → codici delle voci che lo misurano (nella revisione di destinazione). */
  mis: Map<string, Set<string>>
  /** La revisione dove nascono le voci (computo in lavorazione o perizia in bozza). */
  destinazione: Revisione | null
  /** C'è il collegamento con Archicad (app desktop). */
  archicad: boolean
  /** Le cose in attesa della voce («Assegna»): quante. */
  inAssegnazione: number
  /** Le voci memorizzate nel modello che il computo non ha (da riprendere). */
  daRiprendere: DaRiprendere[]
  /** La geometria della vista 3D (assente nei test che non la guardano). */
  visore?: StatoVisorePagina
}

/** La tabella sotto i filtri: la ricerca ridisegna solo questa, non la pagina. */
export function corpoModello(l: Lavoro, d: DatiPaginaBim): string {
  return d.vista.modo === 'materiali' ? tabellaMateriali(l, d) : tabellaElementi(l, d)
}

export function paginaModello(l: Lavoro, d: DatiPaginaBim): string {
  const m = l.bim
  const v = d.vista
  const interruttore = (on: boolean, etichetta: string, onclick: string, titolo: string): string =>
    `<button class="ehb-btn ehb-btn--sm ehb-btn--ghost${on ? ' is-on' : ''}" aria-pressed="${on}" onclick="${esc(onclick)}" title="${esc(titolo)}">${esc(etichetta)}</button>`
  const nRip = d.daRiprendere.reduce((t, g) => t + g.rifs.length, 0)
  const conVociMod = m ? m.elementi.filter((e) => e.assegnazioni?.length).length : 0
  const mancantiProp = m?.fonte === 'archicad' ? m.proprietaMancanti ?? [] : []
  const memoriaAperta = v.memoria || mancantiProp.length > 0
  const comandi: ComandiTestata = {
    azioni: [
      m && { etichetta: '⟳ Aggiorna computo', onclick: 'lvBimAggiorna()', titolo: 'Aggiorna il computo dal modello: le righe di misura nate dal modello rileggono le quantità (quelle scritte a mano non si toccano)' },
      d.archicad && { etichetta: '⟳ Archicad', onclick: 'lvBimArchicad()', titolo: 'Leggi da Archicad: dal progetto aperto, senza esportare: elementi, strati, quantità e piano («Quadra / Piano Ospite»)' },
      { etichetta: '⇩ IFC…', onclick: 'lvBimIfc()', titolo: 'Apri un file IFC: un modello esportato (2x3 o 4) da qualunque programma BIM, con le quantità' },
    ],
    avanti: nRip ? { etichetta: `⟳ Riprendi (${nRip})`, onclick: 'lvBimRiprendi()', titolo: 'Riprendi le voci dal modello: le voci memorizzate nel modello che il computo non ha diventano righe di misura (gli articoli mancanti si cercano nei prezzari)' } : null,
    aiuto: `<p>Dal modello si scelgono elementi o materiali e si assegnano le voci di elenco prezzi: le quantità si leggono dal modello e diventano le righe di misura del computo, ciascuna legata al suo elemento. Quando il modello cambia, «Aggiorna computo» rilegge le quantità.</p>
      <p><b>⇩ IFC…</b>: da qualunque programma BIM, esportato con le quantità (in Archicad: traduttore con «Quantità IFC» e le parti degli elementi composti esplose). ${d.archicad ? '<b>⟳ Archicad</b>: legge dal progetto aperto; il piano viene dalla proprietà espressione «Quadra / Piano Ospite», con il numero e il nome del piano.' : 'Il collegamento diretto con Archicad c\'è nell\'app desktop.'}</p>`,
  }
  const fonti = `<div class="lv-bim-fonti lv-bim-fonti--barra">
    ${m && d.archicad ? bottone('⊙ Selezione', 'lvBimSelezioneArchicad()', 'Selezione di Archicad: spunta qui gli elementi selezionati adesso in Archicad') : ''}
    ${m ? interruttore(v.d3.aperta, '◫ 3D', 'lvBim3d()', 'Vista 3D: il modello colorato secondo il computo; un clic su un elemento lo spunta') : ''}
    ${m ? `<span class="lv-bim-spazio"></span>${interruttore(memoriaAperta, `◧ Voci nel modello${conVociMod ? ` · ${conVociMod}` : ''}`, 'lvBimMemoria()', `Le voci memorizzate nel modello: ${conVociMod ? `${conVociMod} elementi le portano` : 'nessun elemento le porta'}. Le proprietà di Archicad, scrivere le voci, salvare un IFC con le voci`)}` : ''}
    ${m ? interruttore(v.regole, `⚙ Regole${regoleInUso(l.regoleBim).regole.length ? ` · ${regoleInUso(l.regoleBim).regole.length}` : ''}`, 'lvBimRegole()', 'Le regole del modello: parole chiave, classificazione e stato → voce e misura. Si importa la matrice delle regole di Dedalo (Excel) e si applica al modello, con l\'anteprima') : ''}
    ${mancantiProp.length ? `<span class="lv-bim-avvisi" title="${esc(mancantiProp.join(', '))}">⚠ mancano ${mancantiProp.length} proprietà in Archicad</span>` : ''}
  </div>`
  if (!m) {
    return pagina('Modello BIM', 'nessun modello letto', `<section class="lv-ct">
      <p class="lv-nota">Nessun modello: in alto, ${d.archicad ? '«⟳ Archicad» legge il progetto aperto, ' : ''}«⇩ IFC…» apre un file esportato da qualunque programma BIM. Gli elementi e le loro quantità arrivano qui, e si assegnano le voci. Il «?» spiega come.</p></section>`, comandi)
  }
  const piani = pianiDi(m)
  // i tipi del piano scelto (per materiali, solo quelli con strati); quello scelto resta in elenco anche se qui non c'è
  const f = filtroVista(v)
  const tipi = categorieDiModello(m, f, v.modo === 'materiali')
  if (v.categoria && !tipi.includes(v.categoria)) tipi.push(v.categoria)
  const stati = valoriFiltro(m, f, 'stato'), nomi = valoriFiltro(m, f, 'nome'), materiali = valoriFiltro(m, f, 'materiale')
  // lo stato si offre se il modello lo dà (non solo «non indicato»)
  const conStato = m.elementi.some((e) => e.stato)
  // il nome del filtro sta dentro la tendina («Piano: tutti»); quella attiva si vede (bordo dell'accento)
  const tendina = (et: string, fn: string, l: [string, string][], val: string, titolo = ''): string => {
    const scelta = l.find(([x]) => x === val)?.[1]
    return `<select class="lv-bim-filtro${val ? ' is-on' : ''}" onchange="${fn}(this.value)" aria-label="${esc(et)}" title="${esc(`${et}${scelta ? `: ${scelta}` : ''}${titolo ? ` — ${titolo}` : ''}`)}"><option value="">${esc(et)}: tutti</option>${l.map(([x, t]) => `<option value="${esc(x)}"${x === val ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`
  }
  const destinazione = d.destinazione
    ? `<span class="lv-bim-dest" title="Le voci nascono in ${esc(destinazione_(d.destinazione))}">→ ${esc(destinazione_(d.destinazione))}</span>`
    : '<span class="lv-bim-nulla">per assegnare serve un computo in lavorazione (o una perizia in bozza)</span>'
  const strumenti = `<div class="lv-bim-strumenti">
    <div class="lv-bim-modo" role="tablist">
      <button role="tab" class="lv-pz-scheda${v.modo === 'materiali' ? ' is-on' : ''}" aria-selected="${v.modo === 'materiali'}" onclick="lvBimModo('materiali')">Materiali</button>
      <button role="tab" class="lv-pz-scheda${v.modo === 'elementi' ? ' is-on' : ''}" aria-selected="${v.modo === 'elementi'}" onclick="lvBimModo('elementi')">Elementi</button>
    </div>
    ${tendina('Piano', 'lvBimPiano', piani.map((p) => [p, p]), v.piano, 'dal più basso al più alto')}
    ${tendina('Tipo', 'lvBimCategoria', tipi.map((c) => [c, NOME_CATEGORIA[c]]), v.categoria, 'I filtri si combinano: per esempio il calcestruzzo dei pilastri nuovi dell\'interrato')}
    ${conStato ? tendina('Stato', 'lvBimStato', stati.map((x) => [x, x]), v.stato, 'Lo stato di ristrutturazione: nuovo, esistente, da demolire') : ''}
    ${tendina('Struttura', 'lvBimNome', nomi.map((x) => [x, x]), v.nome, 'Struttura composta, profilo, oggetto di libreria: ciò che descrive l\'elemento')}
    ${materiali.length ? tendina('Materiale', 'lvBimMateriale', materiali.map((x) => [x, x]), v.materiale, 'Gli elementi che hanno almeno uno strato di questo materiale (per materiali: solo quel materiale)') : ''}
    <input type="search" class="lv-bim-q" value="${esc(v.q)}" placeholder="⌕ ID, tipo, materiale" oninput="lvBimCerca(this.value)" autocomplete="off">
    <label class="lv-bim-campo" title="Solo quelli da computare o computati in parte"><input type="checkbox"${v.soloNonComputati ? ' checked' : ''} onchange="lvBimSoloNon(this.checked)"> non computati</label>
    ${filtriAttivi(v) ? bottone('✕', 'lvBimFiltriVia()', 'Toglie tutti i filtri (piano, tipo, stato, struttura, materiale)') : ''}
  </div>`
  const nSel = v.sel.size
  // le cose scelte che i filtri di adesso nascondono: si dice, perché la voce andrebbe anche a loro
  const perGuid = new Map(m.elementi.map((e) => [e.guid, e]))
  const nascoste = [...v.sel].filter((k) => {
    const e = perGuid.get(k.split('|')[0]!)
    return !e || !passaFiltro(e, f)
  }).length
  // fra le cose scelte, quelle con voci: da lì le voci si danno ai simili
  const conVoci = [...v.sel].some((k) => { const e = perGuid.get(k.split('|')[0]!); return d.mis.has(k) || (!!e && k.endsWith('|') && computato(e, d.mis)) })
  const scelti = nSel
    ? `<label class="lv-bim-campo lv-bim-tutti" title="Toglie tutte le spunte"><input type="checkbox" checked onchange="lvBimNessuno()"> <b>${nSel}</b>&nbsp;${nSel === 1 ? 'scelto' : 'scelti'}</label>${nascoste ? ` <span class="lv-bim-avvisi" title="Sono spuntati ma i filtri li nascondono: la voce andrebbe anche a loro">⚠ ${nascoste} non in vista</span>` : ''}`
    : '<span class="lv-bim-nulla">spunta elementi, strati o materiali</span>'
  const azioni = `<div class="lv-bim-azioni${nSel ? ' is-on' : ''}">
    <span class="lv-bim-azioni-testo">${scelti} ${destinazione}</span>
    ${nSel ? bottone(d.inAssegnazione ? '≡ ＋ sull\'articolo' : '＋ Assegna una voce…', 'lvBimAssegna()', d.inAssegnazione ? 'L\'elenco prezzi è aperto: ＋ sull\'articolo crea la voce, con una riga di misura per ogni elemento scelto' : 'Si apre l\'elenco prezzi: ＋ sull\'articolo crea la voce, con una riga di misura per ogni elemento scelto', 'accent') : ''}
    ${conVoci ? bottone('⇉ Simili…', 'lvBimPropaga()', 'Voci ai simili: le voci già assegnate alle cose scelte si danno agli elementi simili (stesso tipo e stessa struttura), con lo stesso metodo di misura e lo stesso correttivo') : ''}
    ${nSel && d.archicad && m.fonte === 'archicad' ? bottone('⊙ In Archicad', 'lvBimMostraInArchicad()', 'Mostra in Archicad: scrive «sì» in «Quadra / In assegnazione» sugli elementi scelti (e lo toglie agli altri): con una sostituzione grafica su quella proprietà si vedono subito') : ''}
    <label class="lv-bim-campo" title="Dopo ogni voce assegnata si tolgono le spunte. Spento: la stessa scelta resta per più voci di fila (per esempio calcestruzzo e ferro)"><input type="checkbox"${v.togliDopo ? ' checked' : ''} onchange="lvBimTogliDopo(this.checked)"> togli spunte dopo la voce</label>
  </div>`
  const memoria = (memoriaAperta ? sezioneMemoria(l, d) : '') + (v.regole ? sezioneRegole(regoleInUso(l.regoleBim), leggiRegoleStudio().length, !!d.destinazione) : '')
  const corpo = `<div id="lv-bim-corpo">${corpoModello(l, d)}</div>`
  const tre = v.d3.aperta ? vista3d(m.fonte, d) : ''
  const avvisi = (m.avvisi?.length ? `<p class="lv-nota lv-bim-avvisi">⚠ ${m.avvisi.map(esc).join(' · ')}</p>` : '') + rigaNovita(l)
  const letto = new Date(m.letto)
  return pagina('Modello BIM', `${m.fonte === 'archicad' ? 'Archicad' : 'IFC'} · ${esc(m.nome)} · ${m.elementi.length} elementi · letto il ${letto.toLocaleDateString('it-IT')} alle ${letto.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`, `
    <section class="lv-ct lv-bim-pagina">${dispostaPagina(v, { testa: fonti + avvisi + memoria + strumenti, tre, azioni, corpo })}</section>`, comandi)
}

/**
 * Dove va la vista 3D. Nella pagina: sopra la tabella (fissata in alto, se si vuole).
 * A destra: tabella e vista affiancate, con un divisore da trascinare; la vista resta
 * ferma mentre la tabella scorre. Riquadro: sopra la pagina, da spostare e
 * ridimensionare.
 */
function dispostaPagina(v: VistaBim, p: { testa: string; tre: string; azioni: string; corpo: string }): string {
  const t = v.d3
  if (!p.tre) return p.testa + p.azioni + p.corpo
  if (t.posto === 'destra') {
    return `<div class="lv-bim-affianca" style="--lv-bim-dx:${Math.max(25, Math.min(75, t.larghezza))}%">
      <div class="lv-bim-sx">${p.testa}${p.azioni}${p.corpo}</div>
      <div class="lv-bim-divisore" role="separator" aria-orientation="vertical" title="Trascina per allargare o stringere la vista 3D" onpointerdown="lvBim3dDivisore(event)"></div>
      <div class="lv-bim-dx">${p.tre}</div>
    </div>`
  }
  if (t.posto === 'riquadro') {
    const r = t.riquadro
    const st = r ? ` style="left:${r.x}px;top:${r.y}px;width:${r.w}px${t.ridotto ? '' : `;height:${r.h}px`}"` : ''
    return `${p.testa}${p.azioni}${p.corpo}<div class="lv-bim-riquadro${t.ridotto ? ' is-ridotto' : ''}" id="lv-bim-riquadro"${st}>${p.tre}</div>`
  }
  return p.testa + (t.fissa ? `<div class="lv-bim-fisso">${p.tre}${p.azioni}</div>` : p.tre + p.azioni) + p.corpo
}

/* ── La vista 3D ──────────────────────────────────────────────────────── */

/**
 * La barra e il posto della vista 3D. La tela (three.js) non è in questo HTML:
 * visore-bim.ts la rimette in #lv-bim-3d-posto dopo ogni ridisegno.
 */
function vista3d(fonte: 'ifc' | 'archicad', d: DatiPaginaBim): string {
  const s = d.visore ?? { pronto: false, inCorso: false, pezzi: 0, collegati: 0 }
  const t = d.vista.d3
  // a destra e nel riquadro lo spazio è poco: i pulsanti col solo segno (il nome resta nel suggerimento)
  const et = (lungo: string, corto: string): string => (t.posto === 'pagina' ? lungo : corto)
  const apri = bottone(s.pronto ? et('⇩ Un altro file IFC…', '⇩ IFC…') : '⇩ Apri il file IFC per la vista 3D…', 'lvBim3dApri()',
    'Solo per la geometria: il modello del computo non cambia. Gli elementi si riconoscono dal GUID (con Archicad, dall\'ID IFC che porta il GUID di Archicad)', s.pronto ? 'ghost' : 'accent')
  if (s.inCorso) return `<div class="lv-bim-3d"><p class="lv-nota">Lettura della geometria${s.nome ? ` di ${esc(s.nome)}` : ''}…</p></div>`
  if (!s.pronto) {
    const perche = fonte === 'archicad'
      ? 'Il modello viene da Archicad: per la vista 3D si apre un IFC esportato dallo stesso progetto.'
      : 'Il lavoro salvato conserva elementi e quantità, non la geometria: per la vista 3D si riapre il file IFC.'
    // se un file è appena stato aperto e non va, si dice il perché (non la spiegazione generica)
    const nota = s.errore ? `<span class="lv-bim-avvisi">⚠ ${esc(s.errore)}</span>` : perche
    return `<div class="lv-bim-3d"><p class="lv-nota">${nota}</p><div class="lv-bim-fonti">${apri}</div></div>`
  }
  const nSel = d.vista.sel.size
  const leggenda = (['computato', 'parziale', 'da computare', 'scelto'] as const)
    .map((k) => `<span class="lv-bim-3d-leg"><i class="lv-bim-3d-col lv-bim-3d-col--${k.replace(' ', '-')}"></i>${k === 'parziale' ? 'in parte' : k}</span>`).join('')
  const pocoCollegati = s.pezzi && s.collegati < s.pezzi / 2
    ? ` <span class="lv-bim-avvisi" title="Gli elementi del file si riconoscono dal GUID: è lo stesso modello letto per il computo?">⚠ solo ${s.collegati} di ${s.pezzi} pezzi sono elementi del modello letto</span>` : ''
  return `<div class="lv-bim-3d">
    <div class="lv-bim-3d-barra">
      ${t.posto === 'riquadro' ? `<span class="lv-bim-maniglia" title="Trascina per spostare il riquadro" onpointerdown="lvBim3dSposta(event)">⠿</span>${bottone(t.ridotto ? '▢' : '–', 'lvBim3dRiduci()', t.ridotto ? 'Riapri il riquadro' : 'Riduci il riquadro alla sola barra')}` : ''}
      <label class="lv-bim-campo" title="Dove sta la vista 3D: sopra la tabella, a destra della tabella, o in un riquadro da spostare e ridimensionare">Posto <select class="lv-bim-filtro" onchange="lvBim3dPosto(this.value)">${POSTI_VISTA3D.map(([k, n]) => `<option value="${k}"${t.posto === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      ${t.posto === 'pagina' ? `<button class="ehb-btn ehb-btn--sm ehb-btn--ghost${t.fissa ? ' is-on' : ''}" aria-pressed="${t.fissa}" onclick="lvBim3dFissa()" title="${t.fissa ? 'La vista resta in alto mentre scorri la tabella: clic per lasciarla scorrere con la pagina' : 'Tieni la vista in alto, sempre visibile mentre scorri la tabella'}">⤒ Fissa in alto</button>` : ''}
      ${bottone(et('⌂ Tutto', '⌂'), 'lvBim3dInquadra(false)', 'Tutto: inquadra tutto quello che si vede (doppio clic su un elemento: inquadra quello)')}
      ${bottone(et('◎ Scelti', '◎'), 'lvBim3dInquadra(true)', 'Scelti: inquadra le cose spuntate')}
      ${bottone(et('⬒ Pianta', '⬒'), "lvBim3dVista('alto')", 'Pianta: vista dall\'alto')}
      ${bottone(et('◇ Assonometria', '◇'), "lvBim3dVista('assonometria')", 'Assonometria: vista assonometrica')}
      <label class="lv-bim-campo" title="Si vedono solo le cose spuntate"><input type="checkbox"${t.isola ? ' checked' : ''}${nSel ? '' : ' disabled'} onchange="lvBim3dIsola(this.checked)"> ${et('solo i scelti', 'solo scelti')}</label>
      <label class="lv-bim-campo">Colori <select onchange="lvBim3dColori(this.value)"><option value="stato"${t.colori === 'stato' ? ' selected' : ''}>del computo</option><option value="originali"${t.colori === 'originali' ? ' selected' : ''}>del modello</option></select></label>
      <label class="lv-bim-campo" title="Un piano orizzontale che taglia il modello: a destra niente taglio">Taglio <input type="range" min="0" max="100" step="1" value="${t.taglio}" oninput="lvBim3dTaglio(this.value)" aria-label="Altezza del piano di taglio"></label>
      ${bottone(et('⇩ Immagine', '⇩ PNG'), 'lvBim3dImmagine()', 'Immagine: salva la vista com\'è adesso (PNG)')}
      ${apri}
    </div>
    <div class="lv-bim-3d-info">${t.colori === 'stato' ? leggenda : ''}<span class="lv-bim-nulla"${t.posto === 'pagina' ? '' : ` title="${esc(s.nome ?? '')} · clic: spunta e porta alla riga · doppio clic: inquadra"`}>${t.posto === 'pagina' ? `${esc(s.nome ?? '')} · ${s.collegati} di ${s.pezzi} pezzi collegati al modello · clic: spunta e porta alla riga · doppio clic: inquadra` : `${s.collegati}/${s.pezzi} pezzi`}</span>${pocoCollegati}</div>
    <div id="lv-bim-3d-posto" class="lv-bim-3d-posto"${t.posto === 'pagina' ? '' : ' data-libero="1"'}></div>
  </div>`
}

const destinazione_ = (r: Revisione): string => nomeConSigla(r, { ripiego: r.tipo === 'perizia' ? 'Perizia' : 'Computo' })

function pagina(titolo: string, sottotitolo: string, corpo: string, comandi: ComandiTestata = {}): string {
  return `<section class="lv-page lv-dati">
    ${testataHtml({ titolo, sottotitolo, pastiglie: [{ testo: 'computo', tono: 'fase' }], ...comandi })}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo">${corpo}</div>
  </section>`
}

const corrisponde = (testo: string, qq: string): boolean => !qq || testo.toLowerCase().includes(qq.toLowerCase())

/* ── Per materiali ────────────────────────────────────────────────────── */

function tabellaMateriali(l: Lavoro, d: DatiPaginaBim): string {
  const m = l.bim!; const v = d.vista
  const el = new Map(m.elementi.map((e) => [e.guid, e]))
  const righe: string[] = []
  for (const g of gruppiMateriali(m, filtroVista(v))) {
    const rifs = g.rifs.filter((r) => !v.soloNonComputati || !d.mis.has(`${r.guid}|${r.strato}`))
      .filter((r) => { const e = el.get(r.guid); return corrisponde(`${g.materiale} ${e?.id} ${e?.nome} ${e ? NOME_CATEGORIA[e.categoria] : ''}`, v.q) })
    if (!rifs.length) continue
    const chiavi = rifs.map((r) => `${r.guid}|${r.strato}`)
    const codici = new Set(g.rifs.flatMap((r) => [...(d.mis.get(`${r.guid}|${r.strato}`) ?? [])]))
    const fatti = g.rifs.filter((r) => d.mis.has(`${r.guid}|${r.strato}`)).length
    const strati = rifs.map((r) => ({ e: el.get(r.guid)!, s: el.get(r.guid)!.strati.find((x) => x.chiave === r.strato)! }))
    // un totale c'è solo se almeno uno strato dà quella quantità: gli strati dei profili complessi non danno la superficie
    const somma = (k: 'area' | 'volume'): number | undefined => (strati.some((x) => x.s.q[k] != null) ? strati.reduce((t, x) => t + (x.s.q[k] ?? 0), 0) : undefined)
    const area = somma('area'), vol = somma('volume')
    const ka = `mat|${g.materiale}`
    const aperto = v.aperti.has(ka)
    righe.push(`<tr class="lv-bim-gruppo">
      <td>${spunta(statoSel(chiavi, v.sel), `lvBimSpunta(${q(chiavi.join('\n'))},this.checked)`, `Tutti gli strati di ${g.materiale}`)}</td>
      <td>${freccia(aperto, `lvBimApri(${q(ka)})`)} <b>${esc(g.materiale)}</b><div class="lv-bim-dove">${esc(categorieDi(strati.map((x) => x.e)))}</div></td>
      <td class="lv-ct-n">${rifs.length}</td><td class="lv-ct-n"${area == null ? ' title="Il modello non dà la superficie di questi strati (es. i componenti dei profili complessi: solo sezione e volume)"' : ''}>${area == null ? '—' : n2(area)}</td><td class="lv-ct-n">${vol == null ? '—' : n2(vol)}</td>
      <td class="lv-bim-stato">${statoComputo(fatti, g.rifs.length)}</td><td>${voci(codici, g.rifs.map((r) => `${r.guid}|${r.strato}`))}</td>
      <td class="lv-bim-piani" title="${esc(g.piani.filter(Boolean).join(', '))}"><span>${esc(g.piani.filter(Boolean).join(', '))}</span></td>
    </tr>`)
    if (aperto) for (const { e, s } of strati) righe.push(rigaStrato(e, s, d))
  }
  if (!righe.length) return '<p class="lv-nota">Nessuno strato con questi filtri. Gli strati vengono dalle strutture composte (muri, solai, coperture a strati).</p>'
  return `<table class="lv-ct-tab lv-bim-tab"><thead><tr><th></th><th>Materiale</th><th class="lv-ct-n">Strati</th><th class="lv-ct-n">Area m²</th><th class="lv-ct-n">Volume m³</th><th>Computo</th><th>Voci</th><th>Piani</th></tr></thead><tbody>${righe.join('')}</tbody></table>`
}

function rigaStrato(e: ElementoBim, s: StratoBim, d: DatiPaginaBim): string {
  const k = `${e.guid}|${s.chiave}`
  return `<tr class="lv-bim-riga${d.mis.has(k) ? ' is-fatto' : ''}" data-chiave="${esc(k)}">
    <td>${spunta(d.vista.sel.has(k), `lvBimSpunta(${q(k)},this.checked)`, `${e.id} · ${s.materiale}`)}</td>
    <td class="lv-bim-rientro"><span class="lv-bim-cat">${esc(singolare(e))}</span> <b>${esc(e.id)}</b> <span class="lv-bim-nulla">${esc(e.nome)}</span></td>
    <td class="lv-ct-n">${s.q.spessore != null ? `${n2(s.q.spessore * 100)} cm` : ''}</td><td class="lv-ct-n">${n2(s.q.area)}</td><td class="lv-ct-n">${n2(s.q.volume)}</td>
    <td></td><td>${voci(d.mis.get(k), [k])}</td><td class="lv-bim-piani" title="${esc(e.piano)}"><span>${esc(e.piano)}</span></td>
  </tr>`
}

/** Il pulsantino «⇉ simili»: le voci delle cose date (chiavi «guid|» o «guid|strato») agli elementi simili. */
const propaga = (chiavi: string[], titolo: string): string =>
  `<button type="button" class="lv-bim-voce lv-bim-propaga" onclick="${esc(`lvBimPropaga(${q(chiavi.join('\n'))})`)}" title="${esc(titolo)}">⇉ simili</button>`

const singolare = (e: ElementoBim): string => e.categoria.charAt(0).toUpperCase() + e.categoria.slice(1)
/** Di che elementi sono gli strati di un materiale: «2 solai, 1 muro (S001, S002, M004)». */
function categorieDi(els: ElementoBim[]): string {
  const uni = [...new Map(els.map((e) => [e.guid, e])).values()]
  const per = new Map<string, number>()
  for (const e of uni) per.set(NOME_CATEGORIA[e.categoria], (per.get(NOME_CATEGORIA[e.categoria]) ?? 0) + 1)
  const ids = uni.map((e) => e.id).filter(Boolean)
  return `${[...per].map(([c, n]) => `${c} ×${n}`).join(', ')}${ids.length ? ` · ${ids.slice(0, 8).join(', ')}${ids.length > 8 ? ` e altri ${ids.length - 8}` : ''}` : ''}`
}

/** Lo stato di un gruppo: quanti computati del tutto, e quanti solo in parte (alcuni strati senza voce). */
function statoComputo(fatti: number, tutti: number, inParte = 0): string {
  const parte = inParte ? ` <span class="lv-bim-parte" title="Elementi con voci solo su alcuni strati">· ${inParte} in parte</span>` : ''
  return fatti === 0 && !inParte ? '<span class="lv-bim-non">da computare</span>'
    : fatti === tutti ? '<span class="lv-bim-ok">✓ computato</span>'
    : `<span class="lv-bim-parte">${fatti} di ${tutti}</span>${parte}`
}

/* ── Per elementi ─────────────────────────────────────────────────────── */

function tabellaElementi(l: Lavoro, d: DatiPaginaBim): string {
  const m = l.bim!; const v = d.vista
  const righe: string[] = []
  for (const g of gruppiElementi(m, filtroVista(v))) {
    // computato vuol dire tutto misurato: una voce sull'elemento intero, o una voce su ogni strato
    const stato = new Map(g.elementi.map((e) => [e.guid, statoElemento(e, d.mis)]))
    const els = g.elementi.filter((e) => !v.soloNonComputati || stato.get(e.guid) !== 'computato').filter((e) => corrisponde(`${e.id} ${e.nome} ${e.tipo} ${NOME_CATEGORIA[e.categoria]}`, v.q))
    if (!els.length) continue
    const chiavi = els.map((e) => `${e.guid}|`)
    const fatti = g.elementi.filter((e) => stato.get(e.guid) === 'computato').length
    const inParte = g.elementi.filter((e) => stato.get(e.guid) === 'parziale').length
    const codici = new Set(g.elementi.flatMap((e) => [...(d.mis.get(`${e.guid}|`) ?? [])]))
    const kg = `el|${g.categoria}|${g.nome}`
    const aperto = v.aperti.has(kg)
    // in parte computato: le voci dei computati si possono dare agli altri del gruppo (sono simili)
    // «⇉ simili» solo se c'è qualcosa da dare: un elemento ha una voce (su sé o su uno strato) che un altro del gruppo non ha
    const firma = new Map(g.elementi.map((e) => [e.guid, new Set(['', ...e.strati.map((x) => x.chiave)].flatMap((st) => [...(d.mis.get(`${e.guid}|${st}`) ?? [])].map((c) => `${st}|${c}`)))]))
    const daDare = (e: ElementoBim): boolean => { const f = firma.get(e.guid)!; return f.size > 0 && g.elementi.some((x) => x !== e && [...f].some((k) => !firma.get(x.guid)!.has(k))) }
    const conVoci = g.elementi.filter(daDare)
    const daGruppo = conVoci.length > 0
      ? ` ${propaga(conVoci.map((e) => `${e.guid}|`), `Le voci di ${conVoci.length === 1 ? conVoci[0]!.id : `questi ${conVoci.length}`} agli altri di questo gruppo che non le hanno`)}` : ''
    righe.push(`<tr class="lv-bim-gruppo">
      <td>${spunta(statoSel(chiavi, v.sel), `lvBimSpunta(${q(chiavi.join('\n'))},this.checked)`, `Tutti: ${g.nome}`)}</td>
      <td colspan="3">${freccia(aperto, `lvBimApri(${q(kg)})`)} <span class="lv-bim-cat">${esc(NOME_CATEGORIA[g.categoria])}</span> <b>${esc(g.nome)}</b></td>
      <td class="lv-ct-n">${els.length}</td><td>${voci(codici, g.elementi.map((e) => `${e.guid}|`))}</td><td class="lv-bim-stato">${statoComputo(fatti, g.elementi.length, inParte)}${daGruppo}</td>
    </tr>`)
    if (!aperto) continue
    for (const e of els) {
      const k = `${e.guid}|`
      const ae = v.aperti.has(`e|${e.guid}`)
      const codE = new Set([...(d.mis.get(k) ?? []), ...e.strati.flatMap((s) => [...(d.mis.get(`${e.guid}|${s.chiave}`) ?? [])])])
      const st = stato.get(e.guid)
      const conStrato = e.strati.filter((s) => d.mis.has(`${e.guid}|${s.chiave}`)).length
      righe.push(`<tr class="lv-bim-riga${st === 'computato' ? ' is-fatto' : st === 'parziale' ? ' is-parziale' : ''}" data-chiave="${esc(k)}">
        <td>${spunta(v.sel.has(k), `lvBimSpunta(${q(k)},this.checked)`, e.id)}</td>
        <td class="lv-bim-rientro">${e.strati.length ? freccia(ae, `lvBimApri(${q(`e|${e.guid}`)})`) : ''} ${esc(e.id)}${e.stato && e.stato !== 'Nuovo' ? ` <span class="lv-bim-cat">${esc(e.stato)}</span>` : ''}</td>
        <td>${esc(e.piano || SENZA_PIANO)}</td><td>${quantitaBrevi(e)}</td>
        <td class="lv-ct-n">${!e.strati.length ? '' : st === 'parziale' ? `<span class="lv-bim-parte" title="Strati con una voce: gli altri sono da computare">${conStrato} di ${e.strati.length} strati</span>` : `${e.strati.length} strati`}</td><td>${voci(codE, [k, ...e.strati.map((s) => `${e.guid}|${s.chiave}`)])}</td><td>${daDare(e) ? propaga([k], `Le voci di ${e.id} agli elementi simili`) : ''}</td>
      </tr>`)
      if (ae) {
        for (const s of e.strati) {
          const ks = `${e.guid}|${s.chiave}`
          righe.push(`<tr class="lv-bim-riga lv-bim-strato${d.mis.has(ks) ? ' is-fatto' : ''}" data-chiave="${esc(ks)}">
            <td>${spunta(v.sel.has(ks), `lvBimSpunta(${q(ks)},this.checked)`, `${e.id} · ${s.materiale}`)}</td>
            <td class="lv-bim-rientro2">${esc(s.materiale)}</td><td></td>
            <td>${[s.q.spessore != null ? `${n2(s.q.spessore * 100)} cm` : '', s.q.area != null ? `${n2(s.q.area)} m²` : '', s.q.volume != null ? `${n2(s.q.volume)} m³` : ''].filter(Boolean).join(' · ')}</td>
            <td></td><td>${voci(d.mis.get(ks), [ks])}</td><td></td>
          </tr>`)
        }
      }
    }
  }
  if (!righe.length) return '<p class="lv-nota">Nessun elemento con questi filtri.</p>'
  return `<table class="lv-ct-tab lv-bim-tab"><thead><tr><th></th><th>Elemento</th><th>Piano</th><th>Quantità</th><th class="lv-ct-n"></th><th>Voci</th><th>Computo</th></tr></thead><tbody>${righe.join('')}</tbody></table>`
}

/* ── Le voci memorizzate nel modello ──────────────────────────────────── */

/** Le proprietà che servono in Archicad, e che cosa fa ciascuna. */
export const PROPRIETA_ARCHICAD: { gruppo: string; nome: string; tipo: string; valore: string; serve: string }[] = [
  { gruppo: PROPRIETA_QUADRA.gruppo, nome: 'Piano Ospite', tipo: 'Stringa, espressione', valore: 'CONCAT ( STR ( Numero Piano Ospite; 0 ); " "; Nome Piano Ospite )', serve: 'il numero e il nome del piano di ogni elemento («-1 Parcheggio»): il numero mette i piani in ordine dal più basso. L\'interfaccia di Archicad non dà il piano nativo' },
  { gruppo: PROPRIETA_QUADRA.gruppo, nome: PROPRIETA_QUADRA.assegnazioni, tipo: 'Testo', valore: 'vuoto (la scrive Quadra)', serve: 'le voci con il metodo di misura e lo strato: da qui Quadra riprende il lavoro' },
  { gruppo: PROPRIETA_QUADRA.gruppo, nome: PROPRIETA_QUADRA.voci, tipo: 'Testo', valore: 'vuoto (la scrive Quadra)', serve: 'i codici delle voci, da leggere: etichette, abachi, Trova e seleziona' },
  { gruppo: PROPRIETA_QUADRA.gruppo, nome: PROPRIETA_QUADRA.stato, tipo: 'Testo', valore: 'vuoto (la scrive Quadra)', serve: '«computato», «parziale», «da computare»: con una sostituzione grafica si vede che cosa manca' },
  { gruppo: PROPRIETA_QUADRA.gruppo, nome: PROPRIETA_QUADRA.inAssegnazione, tipo: 'Testo', valore: 'vuoto (la scrive Quadra) · facoltativa', serve: '«sì» sugli elementi scelti in Quadra («⊙ Mostra in Archicad», e ad ogni «Assegna una voce»): con una sostituzione grafica si vedono subito' },
]

function sezioneMemoria(l: Lavoro, d: DatiPaginaBim): string {
  const m = l.bim!
  const mancanti = m.fonte === 'archicad' ? m.proprietaMancanti ?? [] : []
  const conVoci = m.elementi.filter((e) => e.assegnazioni?.length).length
  const statoProp = m.fonte !== 'archicad' ? ''
    : mancanti.length ? `<p class="lv-nota lv-bim-avvisi">⚠ Nel progetto Archicad mancano: ${mancanti.map((x) => `«${esc(x)}»`).join(', ')}. Vanno create una volta (anche nel modello di partenza dello studio): poi «⟳ Archicad».</p>`
    : '<p class="lv-nota">✓ Il progetto Archicad ha le proprietà di Quadra.</p>'
  const tabella = `<table class="lv-ct-tab lv-bim-prop"><thead><tr><th>Gruppo</th><th>Proprietà</th><th>Tipo di dati</th><th>Valore</th><th>A che cosa serve</th></tr></thead><tbody>${
    PROPRIETA_ARCHICAD.map((p) => `<tr><td>${esc(p.gruppo)}</td><td><b>${esc(p.nome)}</b></td><td>${esc(p.tipo)}</td><td>${esc(p.valore)}</td><td>${esc(p.serve)}</td></tr>`).join('')}</tbody></table>`
  return `<div class="lv-bim-memoria">
    <p class="lv-nota"><b>Le voci nel modello</b> · ${conVoci ? `${conVoci} ${conVoci === 1 ? 'elemento porta' : 'elementi portano'} voci memorizzate` : 'il modello non porta voci memorizzate'}. Le voci assegnate si memorizzano nel modello, così il lavoro si riprende in un altro momento, o da un altro computo: in Archicad in tre proprietà (più una facoltativa) del gruppo «${esc(PROPRIETA_QUADRA.gruppo)}», nel file IFC in un Pset con lo stesso nome. Nello stesso gruppo sta «Piano Ospite», l'espressione che dà il piano. Per crearle: Opzioni › Gestione proprietà › Nuovo gruppo «${esc(PROPRIETA_QUADRA.gruppo)}», poi una proprietà per riga, tutte di tipo <b>Stringa</b> e disponibili per <b>tutte le classificazioni</b>. Il traduttore IFC di Archicad esporta il gruppo come Pset «${esc(PROPRIETA_QUADRA.gruppo)}».</p>
    ${tabella}
    ${statoProp}
    <div class="lv-bim-fonti">
      ${d.archicad ? bottone('⇧ Scrivi le voci in Archicad', 'lvBimScriviArchicad()', 'Per ogni elemento del modello: Assegnazioni, Voci EP e Stato computo, dal computo di adesso (gli elementi senza voci si svuotano)') : ''}
      ${m.fonte === 'ifc' ? bottone('⇩ Salva un IFC con le voci…', 'lvBimSalvaIfc()', 'Si sceglie il file IFC letto: se ne salva una copia con il Pset «Quadra» su ogni elemento') : ''}
    </div>
  </div>`
}

/* ── Le regole del modello ─────────────────────────────────────────────── */

const ORDINE_AMBITI: AmbitoRegola[] = ['materiale', 'struttura', 'elemento', 'zona']

/**
 * IL PANNELLO DELLE REGOLE: quante sono per ambito, quelle da sistemare, la
 * tabella (si modifica o si toglie una regola), importare ed esportare la
 * matrice (il formato di Dedalo), applicarle al modello.
 */
/** Le novità dell'ultima lettura (rispetto a quella prima), finché non si segnano viste. */
function rigaNovita(l: Lavoro): string {
  const c = l.bimNovita; if (!c) return ''
  const pl = (n: number, uno: string, piu: string): string => (n ? `${n} ${n === 1 ? uno : piu}` : '')
  const parti = [pl(c.nuovi.length, 'nuovo', 'nuovi'), pl(c.spariti.length, 'sparito', 'spariti'), pl(c.cambiati.length, 'cambiato', 'cambiati')].filter(Boolean)
  const prima = new Date(c.prima)
  return `<div class="lv-bim-novita-riga"><span><b>Novità del modello</b> rispetto alla lettura del ${esc(prima.toLocaleDateString('it-IT'))}: ${esc(parti.join(' · '))}</span>
    ${bottone('Resoconto…', 'lvBimNovita()', 'Nuovi, spariti e cambiati, e che cosa vuol dire per il computo')}
    ${bottone('✓ Viste', 'lvBimNovitaViste()', 'Toglie questo riquadro; alla prossima lettura si confronta di nuovo')}</div>`
}

export function sezioneRegole(uso: { regole: RegolaBim[]; daLibreria: boolean }, inLibreria: number, conComputo: boolean): string {
  const { regole, daLibreria } = uso
  const daSistemare = regole.filter((r) => !applicabile(r)).length
  const conta = ORDINE_AMBITI.map((a) => [a, regole.filter((r) => r.ambito === a).length] as const).filter(([, n]) => n)
  const testa = regole.length
    ? `<b>${regole.length} regole</b> · ${conta.map(([a, n]) => `${esc(NOME_AMBITO[a])} ${n}`).join(' · ')}${daSistemare ? ` · <span class="lv-bim-avvisi">⚠ ${daSistemare} da sistemare (non si applicano)</span>` : ''}`
    : `Nessuna regola in questo lavoro.${inLibreria ? ` La libreria dello studio ne ha ${inLibreria}: «Dalla libreria».` : ''}`
  const origine = daLibreria && regole.length
    ? '<p class="lv-nota">Sono le regole della <b>libreria dello studio</b>: valgono per ogni lavoro che non ne ha di sue. Modificandole qui, o applicandole, diventano di questo lavoro (la libreria non cambia).</p>'
    : regole.length ? '<p class="lv-nota">Sono le regole di <b>questo lavoro</b>: «★ Nella libreria» le dà a tutti i lavori che non ne hanno di loro.</p>' : ''
  const riga = (r: RegolaBim): string => `<tr${applicabile(r) ? '' : ' class="lv-bim-regola-no"'}>
      <td>${esc(NOME_AMBITO[r.ambito])}</td><td>${esc(r.classificazione ?? '')}</td><td>${esc(r.parole)}</td><td>${esc(r.stato || 'tutti')}</td>
      <td title="${esc(r.descrizione ?? '')}"><b>${esc(r.codice)}</b>${r.codice.trim().toUpperCase() === 'NC' ? ' <span class="lv-bim-non">escluso</span>' : ''}</td>
      <td>${r.codice.trim().toUpperCase() === 'NC' ? '' : esc(etichettaMetodo(r.metodo))}${r.problema ? `<br><span class="lv-bim-avvisi">⚠ ${esc(r.problema)}</span>` : ''}</td>
      <td class="num">${r.k && r.k !== 1 ? esc(r.k.toLocaleString('it-IT')) : ''}</td>
      <td class="lv-bim-regola-az"><button class="ehb-icon-btn" onclick="${esc(`lvBimRegolaModifica(${q(r.id)})`)}" title="Modifica la regola">✎</button><button class="ehb-icon-btn" onclick="${esc(`lvBimRegolaTogli(${q(r.id)})`)}" title="Togli la regola">✕</button></td></tr>`
  const ordinate = [...regole].sort((a, b) => ORDINE_AMBITI.indexOf(a.ambito) - ORDINE_AMBITI.indexOf(b.ambito))
  return `<div class="lv-bim-memoria lv-bim-regole">
    <p class="lv-nota"><b>Le regole del modello</b> · Una regola dà una voce, con la sua misura, agli strati di un materiale o agli elementi di un tipo: vale se ci sono tutte le sue parole chiave (parole intere; «|» separa più frasi), la classificazione e lo stato di ristrutturazione. Vince la regola più precisa; a pari merito valgono tutte (il calcestruzzo e il suo ferro). Il codice <b>NC</b> esclude dal computo. È il criterio della matrice delle regole di Dedalo, che si importa così com'è.</p>
    <p class="lv-nota">${testa}</p>
    ${origine}
    <div class="lv-bim-fonti">
      ${bottone('⇩ Importa la matrice…', 'lvBimRegoleImporta()', 'Il file Excel della matrice delle regole (il foglio «Matrice_Regole» di Dedalo, o una matrice esportata da Quadra)')}
      ${regole.length ? bottone('⇧ Esporta la matrice…', 'lvBimRegoleEsporta()', 'Le regole in Excel, nel formato di Dedalo: per un altro lavoro, o da correggere nel foglio') : ''}
      ${regole.length && !daLibreria ? bottone('★ Nella libreria…', 'lvBimRegoleInLibreria()', 'Queste regole nella libreria dello studio, per ogni lavoro che non ne ha di sue (e per i colleghi, con la memoria dello studio)') : ''}
      ${inLibreria && !daLibreria ? bottone('Dalla libreria…', 'lvBimRegoleDallaLibreria()', `Le ${inLibreria} regole della libreria dello studio in questo lavoro`) : ''}
      ${regole.length ? bottone('Togli tutte', 'lvBimRegoleVia()', daLibreria ? 'Questo lavoro non usa le regole della libreria (la libreria non cambia)' : 'Toglie tutte le regole da questo lavoro (il computo non cambia)') : ''}
      ${bottone('◌ Senza voce…', 'lvBimSenzaVoce()', 'Le EP mancanti: ciò che il computo non misura e le regole non prendono, in gruppi, con la regola da completare (anche in Excel, come la matrice «da Archicad» di Dedalo)')}
      ${regole.length ? bottone('▶ Applica al modello…', 'lvBimApplicaRegole()', conComputo ? 'Le regole sul modello letto: prima si vede che cosa nasce, poi si conferma' : 'Per applicarle serve un computo in lavorazione (o una perizia in bozza)', 'accent') : ''}
    </div>
    ${regole.length ? `<div class="lv-bim-regole-tab"><table class="lv-ct-tab lv-bim-prop"><thead><tr><th>Ambito</th><th>Classificazione</th><th>Parole chiave</th><th>Stato</th><th>Voce</th><th>Misura</th><th class="num">Corr.</th><th></th></tr></thead><tbody>${ordinate.map(riga).join('')}</tbody></table></div>` : ''}
  </div>`
}
