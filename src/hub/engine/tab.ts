/**
 * LE TAB PER AREA (puro): in che momento del lavoro si è. Prendono le voci dai due alberi,
 * quello di Lavoro e quello di Documenti, e ognuna sa quale strumento la apre: chi usa Quadra
 * vede «Progetto» o «Cantiere», non due programmi. Una tab c'è solo se ha qualcosa dentro.
 */
import type { NodoBarra, SezioneBarra } from './barra'

export const TAB = { riepilogo: 'Riepilogo', pratiche: 'Pratiche', progetto: 'Progetto', contratto: 'Contratto', cantiere: 'Cantiere', chiusura: 'Chiusura' } as const
export type IdTab = keyof typeof TAB
export type Strumento = 'lavoro' | 'documenti'

export interface NodoTab extends NodoBarra { sigla?: string; stato?: string; fase?: string }
export interface SezioneTab extends SezioneBarra { nodi: NodoTab[] }
export interface AzioneTab { sezione: string; etichetta: string; comando: string; titolo?: string; soloMenu?: boolean; trascina?: boolean }
/** `sotto`: la voce sta sotto la riga della sua fase (i computi). */
export type Voce =
  | { tipo: 'fase'; tool: Strumento; sezione: SezioneTab }
  | { tipo: 'nodo'; tool: Strumento; sez: string; nodo: NodoTab; sotto?: boolean }
  /** Più voci dietro una riga: si apre con un clic. */
  | { tipo: 'gruppo'; tool: Strumento; sez: string; id: string; etichetta: string; nodi: NodoTab[]; sotto?: boolean }
export interface Tab { id: IdTab; titolo: string; voci: Voce[]; azioni: (AzioneTab & { tool: Strumento })[] }
export interface Albero { sezioni: SezioneTab[] | null; azioni?: AzioneTab[] }

const FASI: Record<string, IdTab> = { pfte: 'progetto', esecutivo: 'progetto', affidamento: 'contratto', esecuzione: 'cantiere', sicurezza: 'cantiere', sal: 'cantiere', perizia: 'cantiere', chiusura: 'chiusura', agibilita: 'chiusura', consulenza: 'riepilogo' }
const tabDellaFase = (id: string): IdTab => (id.startsWith('pratica') ? 'pratiche' : FASI[id] ?? 'riepilogo')

const PAGINE: Record<string, IdTab> = { riepilogo: 'riepilogo', controlli: 'riepilogo', dati: 'riepilogo', tecnico: 'riepilogo', contabilita: 'riepilogo', corrispettivi: 'riepilogo', scadenze: 'riepilogo', 'registro-atti': 'riepilogo', offerte: 'contratto', giornale: 'cantiere', riserve: 'cantiere', economie: 'cantiere', percorso: 'pratiche', pratiche: 'pratiche', dichiarazioni: 'chiusura' }
const SEZIONI: Record<string, IdTab> = { contratto: 'contratto', contabilita: 'cantiere', cantiere: 'cantiere', corrispettivi: 'riepilogo', percorso: 'riepilogo', incarico: 'riepilogo', proposte: 'riepilogo' }
const chiave = (n: NodoBarra): string => (n.apre.cosa === 'pagina' ? (n.apre.id ?? '').split(':')[0]! : '')
const finale = (n: NodoTab): boolean => n.etichetta === 'SAL finale' || n.etichetta === 'CRE'
function tabDelNodo(sez: string, n: NodoTab): IdTab {
  if (sez === 'contabilita' && finale(n)) return 'chiusura'
  return PAGINE[chiave(n)] ?? SEZIONI[sez] ?? 'progetto'
}

/** Le ultime restano in vista (e quelle in bozza); le altre vanno dietro una riga. */
function piega(voci: Voce[], sez: string, quante: number, id: string, etichetta: string): Voce[] {
  const tappe = voci.filter((v) => v.tipo === 'nodo' && v.sez === sez && v.nodo.apre.cosa === 'tappa') as Extract<Voce, { tipo: 'nodo' }>[]
  const vecchie = tappe.slice(0, -quante).filter((v) => v.nodo.stato !== 'aperta')
  if (vecchie.length < 2) return voci
  const prima = voci.indexOf(vecchie[0]!), resto = voci.filter((v) => !vecchie.includes(v as never))
  resto.splice(prima, 0, { tipo: 'gruppo', tool: 'lavoro', sez, id, etichetta, nodi: vecchie.map((v) => v.nodo) })
  return resto
}
/** Ogni computo sotto la riga della sua fase; dove la riga non c'è (niente Documenti, un definitivo) resta in fila. */
function sottoLeFasi(voci: Voce[]): Voce[] {
  const fasi = new Set(voci.flatMap((v) => (v.tipo === 'fase' ? [v.sezione.id] : [])))
  const di = (v: Voce): string | undefined => (v.tipo === 'nodo' && v.sez === 'computo' && v.nodo.fase && fasi.has(v.nodo.fase) ? v.nodo.fase : undefined)
  const resto = piega(voci.filter((v) => !di(v)), 'computo', 1, 'computi', 'Computi precedenti')
  return resto.flatMap((v): Voce[] => (v.tipo !== 'fase' ? [v]
    : [v, ...piega(voci.filter((x) => di(x) === v.sezione.id), 'computo', 1, `computi:${v.sezione.id}`, 'Computi precedenti').map((x) => (x.tipo === 'fase' ? x : { ...x, sotto: true }))]))
}
/** Le voci che si aprono di rado, insieme dietro una riga. */
function raccogli(voci: Voce[], quali: (v: Extract<Voce, { tipo: 'nodo' }>) => boolean, sez: string, id: string, etichetta: string): Voce[] {
  const mie = voci.filter((v) => v.tipo === 'nodo' && quali(v)) as Extract<Voce, { tipo: 'nodo' }>[]
  return mie.length < 2 ? voci : [...voci.filter((v) => !mie.includes(v as never)), { tipo: 'gruppo', tool: 'lavoro', sez, id, etichetta, nodi: mie.map((v) => v.nodo) }]
}

/** Le tab con le loro voci. Un documento solo, o un'area sola: nessuna tab (`tab` ha un elemento). */
export function componiTab(lavoro: Albero, documenti: Albero): { conTab: boolean; tab: Tab[] } {
  const docs = documenti.sezioni ?? [], solo = docs.length > 0 && !docs.some((s) => s.riga)
  const per = new Map<IdTab, Tab>((Object.keys(TAB) as IdTab[]).map((id) => [id, { id, titolo: TAB[id], voci: [], azioni: [] }]))
  const dove = (id: IdTab): Tab => per.get(solo ? 'riepilogo' : id)!
  for (const s of docs) {
    if (s.fuoriBarra) continue
    if (s.riga) dove(tabDellaFase(s.id)).voci.push({ tipo: 'fase', tool: 'documenti', sezione: s })
    else for (const nodo of s.nodi) dove(tabDelNodo(s.id, nodo)).voci.push({ tipo: 'nodo', tool: 'documenti', sez: s.id, nodo })
  }
  for (const s of lavoro.sezioni ?? []) for (const nodo of s.nodi) dove(tabDelNodo(s.id, nodo)).voci.push({ tipo: 'nodo', tool: 'lavoro', sez: s.id, nodo })
  for (const [tool, x] of [['lavoro', lavoro], ['documenti', documenti]] as const) for (const a of x.azioni ?? []) {
    // gli elaborati si aggiungono dalla pagina della fase e dal suo menu
    if (a.soloMenu || a.trascina || a.comando.startsWith('aggiungi:')) continue
    // in un documento solo si aggiungono documenti: il resto è in «Aggiungi a questo file»
    if (solo && tool === 'lavoro') continue
    dove(SEZIONI[a.sezione] ?? 'progetto').azioni.push({ ...a, tool })
  }
  const pr = per.get('progetto')!, ca = per.get('cantiere')!
  pr.voci = sottoLeFasi(pr.voci)
  pr.voci = raccogli(pr.voci, (v) => v.sez === 'prezzi' || v.sez === 'analisi', 'prezzi', 'prezzi', 'Prezzi e analisi')
  pr.voci = raccogli(pr.voci, (v) => ['struttura', 'modello', 'tavole'].includes(chiave(v.nodo)), 'computo', 'misure', 'Misure, categorie e modello BIM')
  ca.voci = piega(ca.voci, 'contabilita', 2, 'sal', 'SAL e perizie precedenti')
  const tab = [...per.values()].filter((t) => t.voci.length || t.id === 'riepilogo') // lì ci sono sempre i dati del lavoro
  const conTab = !solo && tab.length > 1
  if (conTab) tab[0]!.voci.unshift({ tipo: 'nodo', tool: 'lavoro', sez: 'riepilogo', nodo: { apre: { cosa: 'pagina', id: 'riepilogo' }, etichetta: 'Che cosa manca e che cosa scade' } })
  return { conTab, tab }
}

export const nodiDi = (v: Voce): NodoTab[] => (v.tipo === 'fase' ? v.sezione.nodi : v.tipo === 'gruppo' ? v.nodi : [v.nodo])

/** Un nodo è la pagina `corrente` pubblicata dal suo strumento («§qe:r1», l'id di una tappa). */
export const eNodo = (n: NodoBarra, corrente: string | null | undefined): boolean => !!corrente && (n.apre.id === corrente
  || (n.apre.cosa === 'pagina' && `§${n.apre.id}` === corrente)
  || (n.apre.cosa === 'prezzario' && `§prezzario:${n.apre.id}` === corrente)
  || (['dati', 'contabilita'].includes(n.apre.cosa) && `§${n.apre.cosa}` === corrente))

/** L'area della pagina aperta; null se non è di nessuna (si resta dove si era). */
export function tabDi(tab: readonly Tab[], tool: string, corrente: string | null | undefined): IdTab | null {
  if (!corrente) return null
  for (const t of tab) if (t.voci.some((v) => v.tool === tool && nodiDi(v).some((n) => eNodo(n, corrente)))) return t.id
  const k = corrente.replace(/^§/, '').split(':')[0]!
  // la stessa pagina di un'altra revisione (il quadro economico di un computo precedente)
  const id = PAGINE[k] ?? (tool === 'lavoro' && ['qe', 'elenco', 'struttura', 'analisi', 'prezzario'].includes(k) ? 'progetto' : null)
  return id && tab.some((t) => t.id === id) ? id : null
}
