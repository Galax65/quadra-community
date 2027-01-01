/**
 * LA GRIGLIA DELLE VOCI — una sola tabella per computo, libretto e perizia.
 *
 * Il descrittore di fase (fase.ts) decide le colonne, il loro ordine, quale si
 * scrive e quale si confronta; la griglia le dispone sempre allo stesso modo.
 * Lo strumento riempie le celle (i suoi campi, i suoi chip, i suoi comandi) e
 * non tocca la struttura: così le due schermate non possono più divergere
 * nell'ordine delle colonne, nelle intestazioni, nei titoli di gruppo o nella
 * riga di dettaglio delle misure.
 *
 * Il modulo è PURO (niente DOM, niente stato): riceve righe e restituisce HTML,
 * come la tabella delle misure (shared/compositore/misure-tabella.ts) che la
 * griglia ospita nella riga di dettaglio.
 *
 * Convenzioni di aggancio:
 *  - `table.ehb-gr[data-fase]`         la griglia, con la fase che la governa
 *  - `td.ehb-gr-c--<colonna>`          ogni cella, per colonna
 *  - `td.ehb-gr-c--scrive`             la colonna che in questa fase si scrive
 *  - `td.ehb-gr-c--confronto`          la colonna con cui si confronta
 *  - `tr.ehb-gr-gruppo` / `-sezione` / `-totale` / `-dett`   righe di servizio
 */
import { manigliaHtml } from '../ui/ridimensiona'
import { COLONNE_MISURA, COLONNE_NUMERICHE, type IdColonna, type StrutturaFase } from './fase'
import { campoMisuraHtml, TASTI_MISURE, type AzioniMisure } from '../compositore/misure-tabella'
import { sommaMisurazioni, type MisurazioneRiga } from '../compositore/misurazioni'
import { cellaVoceHtml, classiCella, type CellaVoce } from './celle'
import type { BloccoRighe } from './a-blocchi'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

/**
 * Una cella: DESCRITTA (celle.ts — codice, designazione, campo, misurata,
 * numero, comandi), che è la forma normale; oppure HTML già pronto, per i
 * contenuti che la griglia non conosce ancora.
 */
export type Cella = CellaVoce | string | { html: string; id?: string; attributi?: string; titolo?: string }

export interface RigaVoce {
  tipo?: 'voce'
  celle: Partial<Record<IdColonna, Cella>>
  /** Classi in più sul <tr> (selezione, storno…). */
  classe?: string
  /** Voce piegata su una riga: designazione troncata, dati nascosti. */
  compatta?: boolean
  /** Attributi in più sul <tr> (data-key, gestori di eventi…): HTML già pronto. */
  attributi?: string
  /** Contenuto della cella di selezione (casella, apri/chiudi misure). */
  sel?: string
  /** Righe che seguono la voce (dettaglio delle misure, sotto-computo): HTML già pronto. */
  dopo?: string | (() => string)
  /** Quante righe sono (se più della testa): per stimarne l'altezza senza comporle. */
  nDopo?: number
  /** L'identità della voce (data-voce), per ritrovarla quando la griglia disegna solo le righe a schermo. */
  id?: string
  /** I numeri che la voce mostra più sotto (riga SOMMANO): contano per la larghezza delle colonne. */
  numeri?: Partial<Record<IdColonna, Cella>>
}

export interface RigaGruppo {
  tipo: 'gruppo'
  titolo: string
  /** 0 = Supercategoria, 1 = Categoria, 2 = Subcategoria. */
  livello?: number
  /** Coda in tono minore (es. «· 4 voci»). */
  nota?: string
  /** HTML prima del titolo (maniglia di trascinamento). */
  prima?: string
  classe?: string
  attributi?: string
}

export interface RigaSezione {
  tipo: 'sezione'
  titolo: string
  /** Lavori a corpo o oneri della sicurezza: le sezioni che vanno in fondo. */
  tono?: 'corpo' | 'sicurezza'
  classe?: string
}

export interface RigaTotale {
  tipo: 'totale'
  titolo: string
  /** Il valore, sotto la colonna dell'importo (o della differenza). */
  valore: string
}

/** Una riga già composta (per i casi che la griglia non conosce ancora). */
export interface RigaLibera { tipo: 'html'; html: string }

export type RigaGriglia = RigaVoce | RigaGruppo | RigaSezione | RigaTotale | RigaLibera

export interface OpzioniGriglia {
  fase: StrutturaFase
  righe: RigaGriglia[]
  /** Colonna di selezione in testa; `tutte` = onchange della casella «tutte»; `piena` = qualcosa è selezionato (la casella è spuntata e un clic deseleziona tutto). */
  selezione?: { tutte?: string; piena?: boolean }
  /** Messaggio quando non c'è nessuna riga. */
  vuoto?: string
  /** Il nome della tabella, per un lettore di schermo («Computo · PFTE»). */
  nome?: string
  /** id del <tbody> (per gli aggiornamenti mirati del tool). */
  idCorpo?: string
  /** Classi in più sulla tabella. */
  classe?: string
  /** Le colonne nascoste (colonne.ts): quante sono e il JS che apre la scelta (anche col tasto destro sull'intestazione). */
  colonne?: { nascoste: number; onclick: string }
  /** Con molte voci riceve le righe divise in blocchi (a-blocchi.ts), e la tabella esce vuota: la riempie chi la monta. */
  blocchi?: (b: BloccoRighe[]) => void
}

/** Oltre tante voci la griglia disegna solo le righe a schermo. */
export const SOGLIA_BLOCCHI = 150
/** Le voci di un blocco. */
const VOCI_BLOCCO = 10

type Fase = StrutturaFase

/** Quante colonne ha la griglia di una fase (serve alle righe che le occupano tutte). */
export function colonneGriglia(fase: Fase, conSelezione = false): number {
  return fase.colonne.length + (conSelezione ? 1 : 0)
}

function cellaHtml(fase: Fase, id: IdColonna, c: Cella | undefined, span = 1): string {
  if (span > 1) return cellaHtml(fase, id, c).replace('<td ', `<td colspan="${span}" `)
  if (c && typeof c === 'object' && 'tipo' in c) return cellaVoceHtml(fase, id, c)
  const o = typeof c === 'string' || c == null ? { html: c ?? '' } : c
  return `<td class="${classiCella(fase, id)}"${o.id ? ` id="${esc(o.id)}"` : ''}${o.titolo ? ` title="${esc(o.titolo)}"` : ''}${o.attributi ? ' ' + o.attributi : ''}>${o.html}</td>`
}

/**
 * La riga di una voce: le celle nell'ordine della fase, quelle mancanti vuote. Le colonne vuote subito
 * dopo la designazione (sulla testa di una voce quelle delle misure, e nel foglio anche i numeri, che
 * stanno su SOMMANO) le lasciano il posto: la descrizione usa tutta la larghezza che c'è.
 */
export function rigaVoceHtml(fase: Fase, r: RigaVoce, conSelezione = false): string {
  const sel = conSelezione ? `<td class="ehb-gr-c ehb-gr-c--sel">${r.sel || ''}</td>` : ''
  const ids = fase.colonne.map((c) => c.id)
  const iDes = ids.indexOf('designazione')
  let span = 1
  if (iDes >= 0 && r.celle.designazione !== undefined) while (iDes + span < ids.length && r.celle[ids[iDes + span]!] === undefined) span++
  const celle = ids.map((id, k) => (k > iDes && k < iDes + span ? '' : cellaHtml(fase, id, r.celle[id], k === iDes ? span : 1))).join('')
  return `<tr class="ehb-gr-voce${r.compatta ? ' is-compatta' : ''}${r.classe ? ' ' + r.classe : ''}"${r.attributi ? ' ' + r.attributi : ''}>${sel}${celle}</tr>${(typeof r.dopo === 'function' ? r.dopo() : r.dopo) || ''}`
}

/** Titolo di un gruppo (categoria, WBS, capitolo): occupa tutta la riga. */
export function rigaGruppoHtml(fase: Fase, g: Omit<RigaGruppo, 'tipo'>, conSelezione = false): string {
  const lv = g.livello ?? 0
  return `<tr class="ehb-gr-gruppo ehb-gr-gruppo--lv${lv}${g.classe ? ' ' + g.classe : ''}"${g.attributi ? ' ' + g.attributi : ''}><td colspan="${colonneGriglia(fase, conSelezione)}">${g.prima || ''}${esc(g.titolo)}${g.nota ? `<span class="ehb-gr-nota">${esc(g.nota)}</span>` : ''}</td></tr>`
}

/** Sezione a sé (lavori a corpo, oneri della sicurezza): in fondo, come in stampa. */
export function rigaSezioneHtml(fase: Fase, s: Omit<RigaSezione, 'tipo'>, conSelezione = false): string {
  return `<tr class="ehb-gr-sezione${s.tono ? ' ehb-gr-sezione--' + s.tono : ''}${s.classe ? ' ' + s.classe : ''}"><td colspan="${colonneGriglia(fase, conSelezione)}">${esc(s.titolo)}</td></tr>`
}

/** Totale di un gruppo, allineato sotto la colonna dell'importo (o della differenza). */
export function rigaTotaleHtml(fase: Fase, t: Omit<RigaTotale, 'tipo'>, conSelezione = false): string {
  const ids = fase.colonne.map((c) => c.id)
  let i = ids.indexOf('importo')
  if (i < 0) i = ids.indexOf('differenza')
  // la colonna dell'importo è nascosta: il valore sta accanto al titolo, non sotto una quantità
  if (i < 0) return `<tr class="ehb-gr-totale"><td colspan="${colonneGriglia(fase, conSelezione)}" class="ehb-gr-num">${esc(t.titolo)} ${esc(t.valore)}</td></tr>`
  const prima = i + (conSelezione ? 1 : 0)
  const dopo = ids.length - i - 1
  return `<tr class="ehb-gr-totale"><td colspan="${prima}" class="ehb-gr-num">${esc(t.titolo)}</td><td class="ehb-gr-c ehb-gr-num">${esc(t.valore)}</td>${dopo ? `<td colspan="${dopo}"></td>` : ''}</tr>`
}

/* ── Il foglio: le misure nella griglia, come nei programmi di computo ──── */

/**
 * Le misure di una voce DENTRO la griglia, una riga ciascuna, nelle stesse
 * colonne della voce: la descrizione sotto la designazione, par.ug. × lung. ×
 * larg. × H/peso nelle loro colonne, la quantità parziale sotto la quantità.
 * Sotto, la riga SOMMANO porta il totale, il prezzo e l'importo. È il foglio
 * di computo dei programmi di contabilità (PriMus): si scrive come in una
 * tabella di calcolo, senza aprire finestre o pannelli.
 */
export interface OpzioniFoglio {
  righe: MisurazioneRiga[]
  um?: string
  fmt: (n: number) => string
  soloLettura?: boolean
  azioni: AzioniMisure
  /** Etichetta del richiamo «vedi voce» di una riga. */
  etichettaVediVoce?: (chiave: string) => string
  /** Di che voce sono le righe («voce 3, A.01.002»), per un lettore di schermo. */
  nomeVoce?: string
  /** Attributi su ogni <tr> (data-voce…), per ritrovare le righe della voce. */
  attributi?: string
  conSelezione?: boolean
  /** Le celle della riga SOMMANO: quantità, prezzo, importo (o confronto/differenza). */
  sommano: Partial<Record<IdColonna, Cella>>
  /** Etichetta della riga SOMMANO (default «SOMMANO <um>»). */
  etichetta?: string
  /** Comandi in più, a sinistra nella riga SOMMANO (HTML già pronto). */
  comandi?: string
}

function rigaMisuraFoglio(f: Fase, o: OpzioniFoglio, i: number): string {
  const m = o.righe[i]
  const a = o.azioni
  const neg = (m.quantita || 0) < 0
  const tr = a.trascina
  const unita = colCodice(f)
  const cella = (id: IdColonna): string => {
    if (unita && id === 'codice') return ''
    const c = classiCella(f, id) + ' ehb-gr-mis-c'
    if (id === 'designazione') {
      const vv = m.vediVoce && o.etichettaVediVoce ? `<span class="ehb-mis-vv" title="La quantità di quella voce entra come Lung.">↪ ${esc(o.etichettaVediVoce(m.vediVoce))}</span>` : ''
      // i comandi della riga stanno sulla designazione, e compaiono passandoci sopra
      // fuori dal giro del Tab: col Tab si passa di cella in cella, come in un foglio
      const cmd = o.soloLettura ? '' : `<span class="ehb-gr-mis-cmd">${a.vediVoce ? `<button class="ehb-icon-btn" tabindex="-1" onclick="${esc(a.vediVoce(i))}" title="Vedi voce: la quantità di un'altra voce entra come lunghezza" aria-label="Vedi voce">↪</button>` : ''}<button class="ehb-icon-btn" tabindex="-1" onclick="${esc(a.duplica(i))}" title="Duplica la riga (Ctrl+D)" aria-label="Duplica la riga">⧉</button><button class="ehb-icon-btn is-pericolo" tabindex="-1" onclick="${esc(a.elimina(i))}" title="Elimina la riga (Ctrl+Canc)" aria-label="Elimina la riga">✕</button></span>`
      return `<td class="${c}${unita ? ' is-larga' : ''}"${unita ? ' colspan="2"' : ''}>${vv}${campoMisuraHtml(o, i, 'descrizione')}${cmd}</td>`
    }
    const mis = COLONNE_MISURA.find((x) => x.id === id)
    if (mis) return `<td class="${c}${o.soloLettura || (mis.campo === 'l1' && m.vediVoce) ? '' : ' is-scrivi'}">${campoMisuraHtml(o, i, mis.campo)}</td>`
    if (id === 'quantita') return `<td class="${c} ehb-gr-mis-qt" data-mis-qt>${esc(o.fmt(m.quantita || 0))}</td>`
    return `<td class="${c}"></td>`
  }
  const sel = o.conSelezione
    ? `<td class="ehb-gr-c ehb-gr-c--sel ehb-gr-mis-c">${tr && !o.soloLettura ? `<span class="ehb-gr-mis-drag" draggable="true" ondragstart="${esc(tr.inizio(i))}" ondragend="${esc(tr.fine)}" title="Trascina la riga">⠿</span>` : ''}</td>`
    : ''
  return `<tr class="ehb-gr-mis${neg ? ' is-neg' : ''}"${o.attributi ? ' ' + o.attributi : ''}${a.menu && !o.soloLettura ? ` oncontextmenu="${esc(a.menu(i))}"` : ''}${tr ? ` ondragover="${esc(tr.sopra)}" ondragleave="${esc(tr.esce)}" ondrop="${esc(tr.rilascia(i))}"` : ''}>${sel}${f.colonne.map((c) => cella(c.id)).join('')}</tr>`
}

/** Sotto la testa della voce il codice non c'è: la designazione ne prende il posto, se le sta accanto. */
const colCodice = (f: Fase): boolean => f.colonne.findIndex((c) => c.id === 'designazione') === f.colonne.findIndex((c) => c.id === 'codice') + 1 && f.colonne.some((c) => c.id === 'codice')

/** Le righe di misura e la riga SOMMANO di una voce: HTML di <tr> da mettere dopo la voce. */
export function righeFoglioHtml(f: Fase, o: OpzioniFoglio): string {
  const righe = o.righe.map((_, i) => rigaMisuraFoglio(f, o, i)).join('')
  const ids = f.colonne.map((c) => c.id)
  const iDes = ids.indexOf('designazione')
  // la designazione si allarga sulle colonne delle misure: lì stanno i comandi e «SOMMANO»
  let span = 1
  while (iDes + span < ids.length && COLONNE_MISURA.some((x) => x.id === ids[iDes + span])) span++
  const a = o.azioni
  const tot = sommaMisurazioni(o.righe)
  const comandi = o.soloLettura ? '' : `<span class="ehb-gr-som-az">
      <button class="ehb-gr-som-b" onclick="${esc(a.aggiungi)}" title="Una riga di misura in fondo (Invio sull'ultima riga fa lo stesso)">＋ misura</button>
      ${a.detrazione ? `<button class="ehb-gr-som-b" onclick="${esc(a.detrazione)}" title="Una riga in detrazione (parti uguali negative)">− detrazione</button>` : ''}
      ${o.comandi || ''}
      <span class="ehb-gr-som-tasti" aria-hidden="true" title="${esc(TASTI_MISURE)}">⌨</span>
    </span>`
  const etichetta = o.etichetta ?? `SOMMANO${o.um ? ' ' + o.um : ''}`
  const unita = colCodice(f)
  const celle = ids.map((id, k) => {
    if (unita && id === 'codice') return ''
    if (k === iDes) return `<td class="${classiCella(f, id)} ehb-gr-som-des${unita ? ' is-larga' : ''}" colspan="${span + (unita ? 1 : 0)}">${comandi}<span class="ehb-gr-som-lab">${esc(etichetta)}${o.righe.length > 1 ? `<span class="ehb-gr-som-n"> · ${o.righe.length} righe</span>` : ''}</span></td>`
    if (k > iDes && k < iDes + span) return ''
    const c = o.sommano[id]
    if (id === 'quantita' && c === undefined) return `<td class="${classiCella(f, id)}" data-mis-tot>${esc(o.fmt(tot))}</td>`
    return cellaHtml(f, id, c)
  }).join('')
  const sel = o.conSelezione ? '<td class="ehb-gr-c ehb-gr-c--sel"></td>' : ''
  return `${righe}<tr class="ehb-gr-sommano"${o.attributi ? ' ' + o.attributi : ''}>${sel}${celle}</tr>`
}

/**
 * La riga di dettaglio sotto una voce: a tutta larghezza, ospita la tabella
 * delle misure o il sotto-computo. Il tool sceglie il contenuto, non la forma.
 */
export function rigaDettaglioHtml(fase: Fase, o: { contenuto: string; classe?: string; attributi?: string; conSelezione?: boolean }): string {
  return `<tr class="ehb-gr-dett${o.classe ? ' ' + o.classe : ''}"${o.attributi ? ' ' + o.attributi : ''}><td colspan="${colonneGriglia(fase, o.conSelezione)}">${o.contenuto}</td></tr>`
}

function rigaHtml(o: OpzioniGriglia, r: RigaGriglia): string {
  const s = !!o.selezione
  switch (r.tipo) {
    case 'gruppo': return rigaGruppoHtml(o.fase, r, s)
    case 'sezione': return rigaSezioneHtml(o.fase, r, s)
    case 'totale': return rigaTotaleHtml(o.fase, r, s)
    case 'html': return r.html
    default: return rigaVoceHtml(o.fase, r, s)
  }
}

/** Quanto è largo un codice, in px a 13 px di corpo in grassetto: stima per eccesso, buona anche per un carattere a passo fisso. */
export function larghezzaCodice(codice: string): number {
  let em = 0
  for (const c of codice) em += /[.,:;|il/ -]/.test(c) ? 0.32 : /[MW]/.test(c) ? 0.98 : /[A-Z]/.test(c) ? 0.76 : 0.66
  return Math.ceil(13 * Math.max(em, codice.length * 0.6)) + 2
}

/** Il codice più lungo fra le righe: la sua colonna si fa larga abbastanza, e il codice non ruba una riga andando a capo. */
function larghezzaCodici(righe: readonly RigaGriglia[]): number {
  let w = 0
  for (const r of righe) {
    const c = (r.tipo ?? 'voce') === 'voce' ? (r as RigaVoce).celle.codice : undefined
    if (c && typeof c === 'object' && 'tipo' in c && c.tipo === 'codice') w = Math.max(w, larghezzaCodice(c.codice || c.senza || ''))
  }
  return w
}

/** Le righe divise in blocchi: un titolo di gruppo resta con la sua prima voce. */
function dividi(o: OpzioniGriglia): BloccoRighe[] {
  const out: BloccoRighe[] = []
  const nuovo = (): BloccoRighe & { righeDati: RigaGriglia[] } => { const righeDati: RigaGriglia[] = []; return { righeDati, html: () => righeDati.map((r) => rigaHtml(o, r)).join(''), voci: [], righe: 0 } }
  let b = nuovo(), sciolto = true
  for (const r of o.righe) {
    if (b.voci.length >= VOCI_BLOCCO && sciolto) { out.push(b); b = nuovo() }
    b.righeDati.push(r)
    const voce = (r.tipo ?? 'voce') === 'voce'
    b.righe += 1 + (voce ? (r as RigaVoce).nDopo ?? 0 : 0)
    if (voce) b.voci.push((r as RigaVoce).id ?? '')
    sciolto = voce
  }
  out.push(b)
  return out
}

/** Quanto è lungo il testo di una cella numerica. */
function testoCella(c: Cella | undefined): string {
  if (!c || typeof c !== 'object' || !('tipo' in c)) return ''
  return c.tipo === 'numero' ? c.testo : c.tipo === 'misurata' ? `${c.valore} ${c.um ?? ''}` : c.tipo === 'campo' ? `${c.valore} ${c.um ?? ''}` : ''
}
/**
 * Con le righe fuori schermo assenti, le colonne cambierebbero larghezza scorrendo: una riga
 * invisibile tiene in ogni colonna il numero più lungo di tutta la griglia.
 */
function rigaLarghezze(o: OpzioniGriglia): string {
  const max: Partial<Record<IdColonna, Cella>> = {}
  for (const r of o.righe) {
    if ((r.tipo ?? 'voce') !== 'voce') continue
    for (const celle of [(r as RigaVoce).celle, (r as RigaVoce).numeri ?? {}]) for (const id of Object.keys(celle) as IdColonna[]) {
      if (COLONNE_NUMERICHE.has(id) && testoCella(celle[id]).length > testoCella(max[id]).length) max[id] = celle[id]
    }
  }
  const celle = o.fase.colonne.map(({ id }) => { const c = max[id]; return cellaHtml(o.fase, id, c && typeof c === 'object' && 'tipo' in c ? { ...c, id: undefined } : '') }).join('')
  return `<tbody class="ehb-gr-ampie" aria-hidden="true" inert><tr>${o.selezione ? '<td class="ehb-gr-c ehb-gr-c--sel"></td>' : ''}${celle}</tr></tbody>`
}

/** La griglia intera: intestazione dalla fase, righe dal tool. */
export function grigliaHtml(o: OpzioniGriglia): string {
  const f = o.fase
  const s = !!o.selezione
  const n = o.colonne?.nascoste ?? 0
  const nascoste = n ? ` <button type="button" class="ehb-gr-nascoste" onclick="${esc(o.colonne!.onclick)}" title="Scegli quali colonne vedere: i dati e i conti ci sono tutti">${n === 1 ? '1 colonna nascosta' : `${n} colonne nascoste`}</button>` : ''
  // ogni colonna si allarga trascinandone il bordo destro, tranne la designazione, che prende il resto
  const th = (id: IdColonna, titolo: string, aiuto?: string): string =>
    `<th scope="col" class="ehb-gr-h ehb-gr-h--${id}${COLONNE_NUMERICHE.has(id) ? ' ehb-gr-num' : ''}${f.scrive === id ? ' ehb-gr-h--scrive' : ''}"${aiuto ? ` title="${esc(aiuto)}"` : ''}>${esc(titolo)}${id === 'designazione' ? nascoste : manigliaHtml(`--gr-w-${id}`, { min: 40, max: 360 })}</th>`
  const testa = (s ? `<th scope="col" class="ehb-gr-h ehb-gr-h--sel">${o.selezione?.tutte ? `<input type="checkbox" class="ehb-gr-selbox"${o.selezione.piena ? ' checked' : ''} onchange="${esc(o.selezione.tutte)}" title="${o.selezione.piena ? 'Deseleziona tutte le voci' : 'Seleziona tutte le voci a schermo'}" aria-label="Seleziona tutte le voci">` : ''}</th>` : '')
    + f.colonne.map((c) => th(c.id, c.titolo, c.aiuto)).join('')
  const nVoci = o.blocchi ? o.righe.reduce((t, r) => t + ((r.tipo ?? 'voce') === 'voce' ? 1 : 0), 0) : 0
  const blocchi = nVoci > SOGLIA_BLOCCHI ? dividi(o) : null
  if (blocchi) o.blocchi!(blocchi)
  const id = o.idCorpo ? ` id="${esc(o.idCorpo)}"` : ''
  const corpo = blocchi ? '' : o.righe.length
    ? o.righe.map((r) => rigaHtml(o, r)).join('')
    : `<tr class="ehb-gr-vuoto"><td colspan="${colonneGriglia(f, s)}">${esc(o.vuoto || 'Nessuna voce.')}</td></tr>`
  const wCod = larghezzaCodici(o.righe)
  // a blocchi i <tbody> sono tanti: l'id del corpo sta sulla tabella, e chi cerca «#corpo tr» trova lo stesso
  return `<table${blocchi ? `${id} data-blocchi="${nVoci}"` : ''} class="ehb-gr${o.classe ? ' ' + o.classe : ''}" data-fase="${esc(f.fase)}" role="table"${o.nome ? ` aria-label="${esc(o.nome)}"` : ''}${wCod ? ` style="--gr-cod:${wCod}px"` : ''}><thead><tr${o.colonne ? ` oncontextmenu="${esc(o.colonne.onclick)}"` : ''}>${testa}</tr></thead>${blocchi ? '<tbody></tbody>'.repeat(blocchi.length) + rigaLarghezze(o) : `<tbody${id}>${corpo}</tbody>`}</table>`
}
