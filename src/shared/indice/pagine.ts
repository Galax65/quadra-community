/**
 * LE PAGINE DI LAVORO per l'indice di Quadra: le altre parole con cui si cerca una pagina
 * (l'albero dice solo il suo nome), e quelle che in questo lavoro non ci sono ancora, col
 * perché e con quello che si può fare. PURO.
 */
import { type Lavoro, datiContabilita, haParte, haRuolo, ruoliAttivi } from '../lavoro'
import type { AzioneIndice, SchedaIndice } from './cerca'

interface Pagina {
  /** L'inizio della chiave nell'albero («qe:», «pagina:giornale»); vedi chiavePagina. */
  chiave: string
  titolo: string
  parole: string
  /** Da quando c'è: col primo computo, col contratto. */
  nasce?: 'computo' | 'contratto'
  /** Solo nell'opera pubblica. */
  pubblica?: true
  sigle?: string[]
}

export const PAGINE_LAVORO: Pagina[] = [
  { chiave: 'computo', titolo: 'Computo metrico', parole: 'cme voci misure lavorazioni stima estimativo', nasce: 'computo', sigle: ['cme'] },
  { chiave: 'qe', titolo: 'Quadro economico', parole: 'qe somme a disposizione iva spesa', nasce: 'computo', sigle: ['qe'] },
  { chiave: 'elenco', titolo: 'Elenco prezzi del lavoro', parole: 'listino prezzario articoli tariffa unitari', nasce: 'computo' },
  { chiave: 'struttura', titolo: 'Categorie e WBS', parole: 'capitoli gruppi struttura ordine', nasce: 'computo' },
  { chiave: 'cronoprogramma', titolo: 'Cronoprogramma', parole: 'gantt durate tempi programma', nasce: 'computo' },
  { chiave: 'psc', titolo: 'Riepilogo per il PSC', parole: 'uomini giorno costi sicurezza', nasce: 'computo' },
  { chiave: 'corrispettivi', titolo: 'Corrispettivi professionali', parole: 'parcella onorario compenso notula preventivo privata gara ctu incarico' },
  { chiave: 'modello', titolo: 'Modello BIM', parole: 'ifc archicad 3d' },
  { chiave: 'tavole', titolo: 'Misure da PDF e DXF', parole: 'tavola cad disegno misurare aree lunghezze' },
  { chiave: 'contratto', titolo: 'Contratto', parole: 'ribasso appalto impresa computo di contratto', nasce: 'contratto' },
  { chiave: 'sal', titolo: 'SAL', parole: 'stato avanzamento lavori libretto registro certificato pagamento contabilità acconto', nasce: 'contratto', sigle: ['sal'] },
  { chiave: 'salFinale', titolo: 'SAL finale', parole: 'stato finale conto finale svincolo', nasce: 'contratto' },
  { chiave: 'perizia', titolo: 'Perizia di variante', parole: 'quadro comparativo nuovi prezzi quinto', nasce: 'contratto' },
  { chiave: 'giornale', titolo: 'Giornale dei lavori', parole: 'diario cantiere operai mezzi', nasce: 'contratto' },
  { chiave: 'riserve', titolo: 'Riserve', parole: 'esecutore impresa controdeduzioni', nasce: 'contratto', pubblica: true },
  { chiave: 'economie', titolo: 'Liste in economia', parole: 'operai noli rapportini', nasce: 'contratto' },
  { chiave: 'scadenze', titolo: 'Scadenziario', parole: 'scadenze termini date', nasce: 'contratto', pubblica: true },
  { chiave: 'registro-atti', titolo: 'Registro degli atti', parole: 'protocollo elenco atti prodotti', nasce: 'contratto' },
]

/** Di che pagina è un nodo dell'albero di Lavoro: «pagina:qe:r1» → qe, l'id di una revisione → computo, contratto o perizia. */
export function chiavePagina(l: Lavoro | null, fase: string): string {
  if (fase.startsWith('pagina:')) return fase.slice(7).split(':')[0]
  return l?.revisioni.find((r) => r.id === fase)?.tipo ?? l?.avanzamenti.find((a) => a.id === fase)?.tipo ?? fase.split(':')[0]
}

const ALTRE: Record<string, string> = { analisi: 'analisi prezzo nuovo prezzo np manodopera noli', prezzario: 'prezzario listino regionale', cre: 'certificato regolare esecuzione svincolo ritenuta penale' }
/** Le altre parole di una pagina di Lavoro, per la sua chiave. */
export const parolePagina = (chiave: string): string => PAGINE_LAVORO.find((p) => p.chiave === chiave)?.parole ?? ALTRE[chiave] ?? ''
export const siglePagina = (chiave: string): string[] => PAGINE_LAVORO.find((p) => p.chiave === chiave)?.sigle ?? []

/** Le pagine che l'albero di questo lavoro non ha (`presenti`: le chiavi di quelle che ha), e perché. */
export function pagineMancanti(l: Lavoro, presenti: ReadonlySet<string>): SchedaIndice[] {
  const privato = !!datiContabilita(l).privato
  const parti: AzioneIndice = { cosa: 'comando', id: 'parti', testo: 'Parti del file…' }
  return PAGINE_LAVORO.filter((p) => !presenti.has(p.chiave)).map((p) => {
    const parte = p.nasce === 'contratto' ? 'contabilita' : p.chiave === 'corrispettivi' ? 'corrispettivi' : 'computo'
    const base: SchedaIndice = { id: `pagina:${p.chiave}`, genere: 'pagina', titolo: p.titolo, parole: p.parole, dove: 'Pagine', ...(p.pubblica ? { ambito: 'pubblico' as const } : {}), ...(p.sigle ? { sigle: p.sigle } : {}) }
    if (p.pubblica && privato) return { ...base, no: 'solo in un\'opera pubblica' }
    if (!haParte(l, parte)) return { ...base, no: 'parte non usata in questo file', azioni: [parti] }
    if (p.nasce === 'contratto' && !haRuolo(ruoliAttivi(l), 'dl', 'collaudatore')) return { ...base, no: 'fuori dal tuo incarico' }
    if (p.nasce === 'computo') return { ...base, no: 'nasce col primo computo', azioni: [{ cosa: 'comando', id: 'nuovo-computo', testo: 'Nuovo computo…' }] }
    if (l.revisioni.some((r) => r.tipo === 'contratto')) return { ...base, no: 'non ce n\'è ancora', azioni: p.chiave === 'sal' ? [{ cosa: 'comando', id: 'nuovo-sal', testo: 'Nuovo SAL…' }] : p.chiave === 'perizia' ? [{ cosa: 'comando', id: 'perizia', testo: 'Nuova perizia…' }] : [] }
    return { ...base, no: 'nasce col contratto' }
  })
}
