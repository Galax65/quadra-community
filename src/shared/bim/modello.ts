/**
 * IL MODELLO BIM DI QUADRA — uno solo, qualunque sia la fonte.
 *
 * Due fonti lo riempiono:
 *  - un file IFC, da qualunque programma BIM (ifc.ts);
 *  - Archicad aperto, con l'interfaccia JSON (archicad.ts).
 * Da qui in poi non conta più da dove arriva: elementi, strati e quantità hanno
 * gli stessi nomi, e le regole di misura (METODI) sono le stesse.
 *
 * Il percorso nel computo:
 *   si scelgono elementi o materiali → si assegna una voce di elenco prezzi →
 *   ogni elemento (o strato) diventa una RIGA DI MISURA che ricorda da dove
 *   viene (`bim`) → «Aggiorna dal modello» rilegge le quantità.
 *
 * Principio: niente quantità sostitutive. Se il modello non dà un valore, la
 * riga non nasce (o resta segnalata), non si stima.
 *
 * Modulo PURO (nessun DOM, nessuna rete).
 */
import { calcolaRigaMisurazione, type MisurazioneRiga } from '../compositore/misurazioni'

export type FonteBim = 'ifc' | 'archicad'

/** Che cos'è un elemento, in parole da computo (non la classe IFC né il tipo Archicad). */
export type CategoriaBim =
  | 'muro' | 'solaio' | 'copertura' | 'trave' | 'pilastro' | 'fondazione'
  | 'porta' | 'finestra' | 'lucernario' | 'scala' | 'parapetto' | 'facciata'
  | 'zona' | 'oggetto' | 'impianto' | 'altro'

export const NOME_CATEGORIA: Record<CategoriaBim, string> = {
  muro: 'Muri', solaio: 'Solai', copertura: 'Coperture', trave: 'Travi', pilastro: 'Pilastri',
  fondazione: 'Fondazioni', porta: 'Porte', finestra: 'Finestre', lucernario: 'Lucernari',
  scala: 'Scale', parapetto: 'Parapetti', facciata: 'Facciate continue', zona: 'Zone e locali',
  oggetto: 'Oggetti', impianto: 'Impianti', altro: 'Altro',
}

/** Le quantità di un elemento, con nomi indipendenti dalla fonte. Unità SI. */
export type QuantitaElemento =
  | 'volume' | 'areaPianta' | 'superficie' | 'superficieSuperiore' | 'superficieInferiore' | 'superficieBordi'
  | 'facciaInterna' | 'facciaEsterna' | 'lunghezza' | 'altezza' | 'larghezza' | 'spessore' | 'perimetro'
  | 'vano' | 'pavimento' | 'soffitto' | 'pareti' | 'porte' | 'perimetroNetto' | 'grondaie' | 'colmi' | 'displuvi' | 'compluvi'
  | 'percorso' | 'alzate' | 'pedate' | 'rivestimentoScala' | 'numeroAlzate' | 'numeroPedate' | 'lunghezzaPianta'

export type QuantitaStrato = 'area' | 'volume' | 'spessore'

export interface StratoBim {
  /** Stabile tra le letture e tra le fonti: materiale + ricorrenza nell'elemento («Gesso#2»). */
  chiave: string
  materiale: string
  q: Partial<Record<QuantitaStrato, number>>
  /** La superficie lorda dello strato (senza togliere le aperture), se la fonte la dà. */
  lorda?: number
}

/** Un'apertura in un muro o in un solaio. Senza `area` la fonte non dice quanto è grande. */
export interface AperturaBim { guid: string; nome: string; area?: number }

export interface ElementoBim {
  /**
   * Identificativo stabile: il GUID di Archicad quando c'è (anche dentro l'IFC
   * esportato da Archicad, nell'attributo Tag), altrimenti il GlobalId IFC.
   * Così le righe nate da un IFC si aggiornano anche dal collegamento diretto.
   */
  guid: string
  /** L'ID leggibile dell'elemento (M003, P004…), o il nome. */
  id: string
  categoria: CategoriaBim
  /** Il tipo come lo chiama la fonte (IfcWall, Wall…): per i filtri e i messaggi. */
  tipo: string
  /** Struttura composta, profilo, oggetto di libreria, tipo IFC: ciò che lo descrive. */
  nome: string
  piano: string
  /** Stato di ristrutturazione, se la fonte lo dà (nuovo, esistente, da demolire). */
  stato?: string
  /** Le voci di classificazione dell'elemento (in Archicad «Muro», «Spazio»…; nell'IFC le IfcClassificationReference): per le regole. */
  classificazione?: string[]
  q: Partial<Record<QuantitaElemento, number>>
  strati: StratoBim[]
  /** La superficie lorda (muri, solai, coperture), se la fonte la dà: per il vuoto per pieno. */
  lorda?: number
  /** Le singole aperture; assente se la fonte non le elenca (diverso da nessuna apertura: []). */
  aperture?: AperturaBim[]
  /**
   * Le voci assegnate, come le ha memorizzate il MODELLO (la proprietà
   * «Quadra / Assegnazioni» in Archicad, o il Pset «Quadra» dell'IFC): così il
   * lavoro si riprende anche da un computo che non le ha (vedi daRiprendere).
   */
  assegnazioni?: AssegnazioneBim[]
}

/**
 * Una voce assegnata a un elemento (o a un suo strato), con il metodo di misura
 * e l'eventuale CORRETTIVO: il coefficiente che porta la quantità del modello
 * all'unità della voce (100 kg di ferro per m³ di calcestruzzo), con la sua nota.
 */
export interface AssegnazioneBim { codice: string; metodo: string; strato?: string; k?: number; nota?: string; soglia?: number }

/**
 * Il correttivo di un'assegnazione: un numero finito e diverso da zero; 1 = nessuno.
 * `soglia` è il VUOTO PER PIENO: superficie lorda, meno le sole aperture più grandi
 * di tanti m² (una pari alla soglia non si deduce). Senza soglia, superficie netta.
 */
export interface Correttivo { k?: number; nota?: string; soglia?: number }

export interface ModelloBim {
  fonte: FonteBim
  /** Il nome del file IFC o del progetto Archicad. */
  nome: string
  /** Quando è stato letto (ISO). */
  letto: string
  elementi: ElementoBim[]
  /** Ciò che la lettura non ha potuto fare (proprietà mancanti, elementi senza piano…). */
  avvisi?: string[]
  /** Solo da Archicad: le proprietà di Quadra che il progetto non ha ancora («Quadra / Voci EP»…). */
  proprietaMancanti?: string[]
  /**
   * La quota di ogni piano (nome → quota, nell'unità della fonte), per metterli
   * in ordine dal basso: dall'IFC l'Elevation dei piani, da Archicad la quota
   * dell'elemento sullo zero di progetto meno quella sul suo piano.
   */
  quotePiani?: Record<string, number>
}

/** Il legame di una riga di misura con il modello. */
export interface LegameBim {
  guid: string
  /** La chiave dello strato, se la riga misura uno strato. */
  strato?: string
  /** Il metodo di misura (METODI), o una misura composta «perimetro*altezza». */
  metodo: string
  /**
   * Le colonne della riga che vengono dal modello, una per fattore del metodo
   * (vedi colonneMetodo). Le altre colonne sono di chi computa: il correttivo
   * e i fattori scritti a mano, che «Aggiorna dal modello» non tocca.
   * Assente nelle righe della 1.1: il fattore stava in L1 (N per i pezzi).
   */
  col?: Colonna[]
  /** La nota del correttivo («100 kg/m³»). */
  nota?: string
  /** Vuoto per pieno: la soglia in m² oltre cui un'apertura si deduce. */
  soglia?: number
  /** La riga deduce questa apertura (GUID); senza, è la riga della superficie. */
  vano?: string
}

/** Le colonne di una riga di misura: PAR.UG. (n), LUNG. (l1), LARG. (l2), H/PESO (h). */
export type Colonna = 'n' | 'l1' | 'l2' | 'h'

/** Un riferimento scelto nella pagina: un elemento intero o un suo strato. */
export interface RifBim { guid: string; strato?: string }

/* ── Metodi di misura ───────────────────────────────────────────────────── */

export type Dimensione = 'cad' | 'm' | 'm²' | 'm³'

export interface MetodoMisura {
  id: string
  etichetta: string
  dim: Dimensione
  ambito: 'elemento' | 'strato'
  /** La quantità letta; per «pezzi» non serve. */
  q?: QuantitaElemento | QuantitaStrato
}

/** Il catalogo: ogni metodo è una quantità del modello, così com'è. */
export const METODI: readonly MetodoMisura[] = [
  { id: 'strato-area', etichetta: 'Superficie dello strato', dim: 'm²', ambito: 'strato', q: 'area' },
  { id: 'strato-volume', etichetta: 'Volume dello strato', dim: 'm³', ambito: 'strato', q: 'volume' },
  { id: 'strato-spessore', etichetta: 'Spessore dello strato', dim: 'm', ambito: 'strato', q: 'spessore' },
  { id: 'pezzi', etichetta: 'Numero (uno per elemento)', dim: 'cad', ambito: 'elemento' },
  { id: 'volume', etichetta: 'Volume netto', dim: 'm³', ambito: 'elemento', q: 'volume' },
  { id: 'faccia-interna', etichetta: 'Muro: faccia interna, netta', dim: 'm²', ambito: 'elemento', q: 'facciaInterna' },
  { id: 'faccia-esterna', etichetta: 'Muro: faccia esterna, netta', dim: 'm²', ambito: 'elemento', q: 'facciaEsterna' },
  { id: 'superficie', etichetta: 'Superficie', dim: 'm²', ambito: 'elemento', q: 'superficie' },
  { id: 'superiore', etichetta: 'Superficie superiore, netta', dim: 'm²', ambito: 'elemento', q: 'superficieSuperiore' },
  { id: 'inferiore', etichetta: 'Superficie inferiore, netta', dim: 'm²', ambito: 'elemento', q: 'superficieInferiore' },
  { id: 'bordi', etichetta: 'Superficie dei bordi, netta', dim: 'm²', ambito: 'elemento', q: 'superficieBordi' },
  { id: 'pianta', etichetta: 'Area in pianta', dim: 'm²', ambito: 'elemento', q: 'areaPianta' },
  { id: 'vano', etichetta: 'Serramento: superficie del vano', dim: 'm²', ambito: 'elemento', q: 'vano' },
  { id: 'pavimento', etichetta: 'Zona: pavimento, netto', dim: 'm²', ambito: 'elemento', q: 'pavimento' },
  { id: 'soffitto', etichetta: 'Zona: soffitto', dim: 'm²', ambito: 'elemento', q: 'soffitto' },
  { id: 'pareti', etichetta: 'Zona: superficie delle pareti', dim: 'm²', ambito: 'elemento', q: 'pareti' },
  { id: 'perimetro-netto', etichetta: 'Zona: perimetro meno le porte (battiscopa)', dim: 'm', ambito: 'elemento', q: 'perimetroNetto' },
  { id: 'porte', etichetta: 'Zona: larghezza delle porte', dim: 'm', ambito: 'elemento', q: 'porte' },
  { id: 'lunghezza', etichetta: 'Lunghezza', dim: 'm', ambito: 'elemento', q: 'lunghezza' },
  { id: 'perimetro', etichetta: 'Perimetro', dim: 'm', ambito: 'elemento', q: 'perimetro' },
  { id: 'altezza', etichetta: 'Altezza', dim: 'm', ambito: 'elemento', q: 'altezza' },
  { id: 'larghezza', etichetta: 'Larghezza', dim: 'm', ambito: 'elemento', q: 'larghezza' },
  { id: 'spessore', etichetta: 'Spessore', dim: 'm', ambito: 'elemento', q: 'spessore' },
  { id: 'grondaie', etichetta: 'Copertura: gronde', dim: 'm', ambito: 'elemento', q: 'grondaie' },
  { id: 'scala-percorso', etichetta: 'Scala: linea di percorrenza', dim: 'm', ambito: 'elemento', q: 'percorso' },
  { id: 'scala-alzate', etichetta: 'Scala: superficie delle alzate', dim: 'm²', ambito: 'elemento', q: 'alzate' },
  { id: 'scala-pedate', etichetta: 'Scala: pedate e pianerottoli (percorrenza × larghezza)', dim: 'm²', ambito: 'elemento', q: 'pedate' },
  { id: 'scala-rivestimento', etichetta: 'Scala: pedate e alzate', dim: 'm²', ambito: 'elemento', q: 'rivestimentoScala' },
  { id: 'scala-n-alzate', etichetta: 'Scala: numero di alzate', dim: 'cad', ambito: 'elemento', q: 'numeroAlzate' },
  { id: 'scala-n-pedate', etichetta: 'Scala: numero di pedate', dim: 'cad', ambito: 'elemento', q: 'numeroPedate' },
  { id: 'lunghezza-pianta', etichetta: 'Parapetto: lunghezza in pianta', dim: 'm', ambito: 'elemento', q: 'lunghezzaPianta' },
  { id: 'colmi', etichetta: 'Copertura: colmi', dim: 'm', ambito: 'elemento', q: 'colmi' },
  { id: 'displuvi', etichetta: 'Copertura: displuvi', dim: 'm', ambito: 'elemento', q: 'displuvi' },
  { id: 'compluvi', etichetta: 'Copertura: compluvi', dim: 'm', ambito: 'elemento', q: 'compluvi' },
]

/**
 * Un metodo di misura per id. Una MISURA COMPOSTA è il prodotto di due o tre
 * quantità dello stesso elemento, scritto «perimetro*altezza»: la sua
 * dimensione è il prodotto delle dimensioni (m × m = m²), le sue parti sono i
 * fattori della riga, ognuno nella sua colonna.
 */
export function metodo(id: string): MetodoComposto | undefined {
  const ids = String(id ?? '').split('*')
  const parti = ids.map((x) => METODI.find((m) => m.id === x))
  if (!parti.length || parti.length > 3 || parti.some((x) => !x)) return undefined
  const pp = parti as MetodoMisura[]
  if (pp.length === 1) return { ...pp[0]!, parti: pp }
  if (pp.some((x) => x.id === 'pezzi') || new Set(ids).size !== ids.length) return undefined
  const esp = pp.reduce((t, x) => t + ESPONENTE[x.dim], 0)
  const dim = (Object.keys(ESPONENTE) as Dimensione[]).find((d) => ESPONENTE[d] === esp)
  if (!dim) return undefined
  return { id: ids.join('*'), etichetta: pp.map((x) => x.etichetta).join(' × '), dim, ambito: pp.some((x) => x.ambito === 'strato') ? 'strato' : 'elemento', parti: pp }
}
export interface MetodoComposto extends MetodoMisura { parti: MetodoMisura[] }
const ESPONENTE: Record<Dimensione, number> = { cad: 0, m: 1, 'm²': 2, 'm³': 3 }

/**
 * LE COLONNE DI UNA RIGA DAL MODELLO, come una misura scritta a mano:
 *  - lunghezze, perimetri, gronde, colmi → LUNG.;
 *  - larghezze e spessori → LARG.;
 *  - altezze → H/PESO;
 *  - superfici, volumi, pezzi (non sono una dimensione) → PAR.UG.;
 * se la colonna è già presa, la prima libera. Il correttivo va nella prima
 * libera tra H/PESO, PAR.UG., LARG., LUNG. (con tre fattori al più, c'è sempre).
 */
export function colonneMetodo(id: string): { parti: Colonna[]; correttivo: Colonna } | null {
  const me = metodo(id)
  if (!me) return null
  const prese: Colonna[] = []
  const libera = (pref: Colonna[]): Colonna => pref.find((c) => !prese.includes(c)) ?? (['l1', 'l2', 'h', 'n'] as Colonna[]).find((c) => !prese.includes(c))!
  for (const x of me.parti) {
    const c = libera(x.dim !== 'm' ? ['n'] : x.q === 'altezza' ? ['h'] : x.q === 'larghezza' || x.q === 'spessore' ? ['l2'] : ['l1'])
    prese.push(c)
  }
  const parti = [...prese]
  return { parti, correttivo: libera(['h', 'n', 'l2', 'l1']) }
}

/** La dimensione di un'unità di misura dell'elenco prezzi («m2», «mq», «m³», «cad», «nr»…), o null. */
export function dimensioneUm(um: string | undefined | null): Dimensione | null {
  const u = String(um ?? '').trim().toLowerCase().replace(/\s+/g, '').replace(/\.$/, '')
  if (!u) return null
  if (/^(m2|mq|m²|mquadri|metriquadri)$/.test(u)) return 'm²'
  if (/^(m3|mc|m³|mcubi|metricubi)$/.test(u)) return 'm³'
  if (/^(m|ml|mt|metri|metrolineare|metrilineari)$/.test(u)) return 'm'
  if (/^(cad|cadauno|n|nr|num|numero|pz|pezzi|cd)$/.test(u)) return 'cad'
  return null
}

/* ── Lettura del modello ────────────────────────────────────────────────── */

/**
 * Il perimetro di una zona meno la larghezza delle sue porte (il battiscopa,
 * come in Dedalo). Solo con entrambi i dati letti dal modello: senza la
 * larghezza delle porte non c'è, e la misura resta «senza valore».
 */
export function perimetroNettoZona(q: ElementoBim['q']): number | undefined {
  if (q.perimetro === undefined || q.porte === undefined) return undefined
  return Math.max(0, Math.round((q.perimetro - q.porte) * 1000) / 1000)
}

/** Le quantità che valgono solo per una categoria (le altre fonti le danno a tutti, o a nessuno). */
const SOLO_DI: [CategoriaBim, QuantitaElemento[]][] = [
  ['scala', ['percorso', 'alzate', 'pedate', 'rivestimentoScala', 'numeroAlzate', 'numeroPedate']],
  ['parapetto', ['lunghezzaPianta']],
]

/**
 * LE QUANTITÀ DI SCALE E PARAPETTI, uguali da Archicad e dall'IFC. Ogni
 * derivata nasce solo se ci sono tutti i suoi dati, mai da un ripiego:
 *  - numero di alzate: quello del modello (IFC), o l'altezza della scala
 *    diviso l'altezza dell'alzata (le alzate di una scala di Archicad sono
 *    uguali; dal vivo Archicad 29 non dà il numero);
 *  - pedate e pianerottoli: la linea di percorrenza per la larghezza della
 *    rampa (esatta sulle rampe dritte, la convenzione sulle altre);
 *  - pedate e alzate: la somma delle due superfici.
 */
export function quantitaDerivate(categoria: CategoriaBim, q: ElementoBim['q'], altezzaAlzata?: number): void {
  for (const [c, kk] of SOLO_DI) if (c !== categoria) for (const k of kk) delete q[k]
  if (categoria !== 'scala') return
  const r3 = (x: number): number => Math.round(x * 1000) / 1000
  if (q.numeroAlzate === undefined && q.altezza && altezzaAlzata && altezzaAlzata > 0) q.numeroAlzate = Math.round(q.altezza / altezzaAlzata)
  if (q.pedate === undefined && q.percorso !== undefined && q.larghezza !== undefined) q.pedate = r3(q.percorso * q.larghezza)
  if (q.rivestimentoScala === undefined && q.pedate !== undefined && q.alzate !== undefined) q.rivestimentoScala = r3(q.pedate + q.alzate)
}

export function elementoDi(m: ModelloBim, guid: string): ElementoBim | undefined {
  return m.elementi.find((e) => e.guid === guid)
}

/** La quantità di un riferimento con un metodo (il prodotto dei fattori, se composto); null se il modello non la dà. */
export function quantitaDi(m: ModelloBim, rif: RifBim, metodoId: string): number | null {
  const f = fattoriDi(m, rif, metodoId)
  return f ? f.reduce((p, x) => p * x, 1) : null
}
/** I fattori di un riferimento con un metodo, uno per parte; null se ne manca anche uno. */
export function fattoriDi(m: ModelloBim, rif: RifBim, metodoId: string): number[] | null {
  const me = metodo(metodoId); const e = elementoDi(m, rif.guid)
  if (!me || !e) return null
  const out: number[] = []
  for (const x of me.parti) {
    const v = quantitaSemplice(e, rif, x, me.parti.length > 1)
    if (v === null) return null
    out.push(v)
  }
  return out
}
function quantitaSemplice(e: ElementoBim, rif: RifBim, me: MetodoMisura, composto: boolean): number | null {
  if (me.id === 'pezzi') return 1
  if (me.ambito === 'strato') {
    const s = rif.strato ? e.strati.find((x) => x.chiave === rif.strato) : undefined
    const v = s?.q[me.q as QuantitaStrato]
    return typeof v === 'number' && Number.isFinite(v) ? v : null
  }
  // un metodo d'elemento non misura uno strato, salvo come fattore di una misura composta (strato × altezza del muro)
  if (rif.strato && !composto) return null
  const v = e.q[me.q as QuantitaElemento]
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

/** I metodi che possono fare da fattore di una misura composta, con almeno un valore per la scelta (niente pezzi). */
export function metodiFattore(m: ModelloBim, rifs: RifBim[]): MetodoMisura[] {
  const strati = rifs.some((r) => r.strato)
  return METODI.filter((me) => me.id !== 'pezzi' && (me.ambito === 'elemento' || strati))
    .filter((me) => rifs.some((r) => { const e = elementoDi(m, r.guid); return !!e && quantitaSemplice(e, r, me, true) !== null }))
}

/** I metodi utili per una scelta: dell'ambito giusto, della dimensione dell'articolo, con almeno un valore. */
export function metodiPer(m: ModelloBim, rifs: RifBim[], um?: string | null): MetodoMisura[] {
  const dim = dimensioneUm(um)
  const strati = rifs.some((r) => r.strato)
  return METODI.filter((me) => (me.ambito === 'strato') === strati || (me.id === 'pezzi'))
    .filter((me) => !dim || me.dim === dim)
    .filter((me) => rifs.some((r) => quantitaDi(m, me.id === 'pezzi' ? { guid: r.guid } : r, me.id) !== null))
}

export const SENZA_PIANO = '(senza piano)'
export const SENZA_STATO = '(non indicato)'

/** I piani a parole, per i modelli senza quote e senza numero nel nome («Piano terra», «Primo piano»…). */
const PAROLE_PIANO: [RegExp, number][] = [
  [/fondazion/, -9], [/seminterrat/, -0.5], [/interrat|cantin|sotterran/, -1], [/rialzat/, 0.5], [/terra(?!zz)|terreno/, 0],
  [/primo/, 1], [/secondo/, 2], [/terzo/, 3], [/quarto/, 4], [/quinto/, 5],
  [/sesto/, 6], [/settimo/, 7], [/ottavo/, 8], [/sottotett|mansard|soffitt/, 90], [/copertur|tetto|terrazz/, 99],
]
/** Il numero all'inizio del nome («-1 Parcheggio», «2. Copertura»), o il piano detto a parole. */
function livelloDalNome(p: string): number | undefined {
  const n = /^\s*([-+−]?\d+(?:[.,]\d+)?)(?!\d)/.exec(p)
  if (n) return Number(n[1]!.replace('−', '-').replace(',', '.'))
  const t = p.toLowerCase()
  return PAROLE_PIANO.find(([r]) => r.test(t))?.[1]
}
/**
 * I PIANI IN ORDINE, DAL BASSO: -2, -1, 0, 1, 2… Con il numero all'inizio del
 * nome se ce l'hanno tutti (in Archicad la proprietà «Piano Ospite» con
 * numero e nome, «-1 Parcheggio»); se no le quote dei piani, o il piano a parole.
 * Quelli che non si sanno mettere in ordine vengono dopo, come compaiono;
 * «(senza piano)» per ultimo.
 */
export function ordinaPiani(piani: string[], quote?: Record<string, number>): string[] {
  const nomi = piani.filter((p) => p && p !== SENZA_PIANO)
  const daQuota = (p: string): number | undefined => (quote && Number.isFinite(quote[p]) ? quote[p] : undefined)
  const livello = [livelloDalNome, daQuota].find((f) => nomi.length && nomi.every((p) => f(p) !== undefined))
    ?? ((p: string) => daQuota(p) ?? livelloDalNome(p))
  const chiave = (p: string, i: number): [number, number] => [!p || p === SENZA_PIANO ? 2 : livello(p) === undefined ? 1 : 0, livello(p) ?? i]
  return piani.map((p, i) => ({ p, k: chiave(p, i), i }))
    .sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.i - b.i).map((x) => x.p)
}

/** I piani del modello, dal più basso al più alto. */
export function pianiDi(m: ModelloBim): string[] {
  return ordinaPiani([...new Set(m.elementi.map((e) => e.piano || SENZA_PIANO))], m.quotePiani)
}

/* ── I filtri ───────────────────────────────────────────────────────────── */

/**
 * I FILTRI della pagina (e della vista 3D): ogni campo vuoto vale «tutti».
 * Si combinano: per esempio il calcestruzzo dei pilastri nuovi dell'interrato.
 */
export interface FiltroBim {
  piano?: string
  categoria?: CategoriaBim | ''
  /** Lo stato di ristrutturazione (Nuovo, Esistente, Da demolire; SENZA_STATO se la fonte non lo dà). */
  stato?: string
  /** Ciò che descrive l'elemento: struttura composta, profilo, oggetto di libreria. */
  nome?: string
  /** Un materiale: gli elementi che hanno almeno uno strato di quel materiale. */
  materiale?: string
}
const filtroDi = (f?: string | FiltroBim, categoria?: CategoriaBim): FiltroBim =>
  typeof f === 'object' ? f : { ...(f ? { piano: f } : {}), ...(categoria ? { categoria } : {}) }

/** L'elemento passa i filtri (un campo vuoto non filtra). `senza` toglie un filtro: per le scelte che quel filtro offre. */
export function passaFiltro(e: ElementoBim, f: FiltroBim, senza?: keyof FiltroBim): boolean {
  const usa = (k: keyof FiltroBim): string => (k === senza ? '' : f[k] ?? '')
  return (!usa('piano') || (e.piano || SENZA_PIANO) === usa('piano'))
    && (!usa('categoria') || e.categoria === usa('categoria'))
    && (!usa('stato') || (e.stato || SENZA_STATO) === usa('stato'))
    && (!usa('nome') || (e.nome || '(senza nome)') === usa('nome'))
    && (!usa('materiale') || e.strati.some((s) => s.materiale === usa('materiale')))
}

/** Le scelte di un filtro tra gli elementi che passano gli ALTRI filtri (quella attiva resta in elenco anche se qui non c'è). */
export function valoriFiltro(m: ModelloBim, f: FiltroBim, k: 'stato' | 'nome' | 'materiale'): string[] {
  const out = new Set<string>()
  for (const e of m.elementi) {
    if (!passaFiltro(e, f, k)) continue
    if (k === 'stato') out.add(e.stato || SENZA_STATO)
    else if (k === 'nome') out.add(e.nome || '(senza nome)')
    else for (const s of e.strati) out.add(s.materiale)
  }
  if (f[k]) out.add(f[k]!)
  const ordine = ['Nuovo', 'Esistente', 'Da demolire']
  return [...out].sort((a, b) => k === 'stato'
    ? (ordine.indexOf(a) + 1 || 9) - (ordine.indexOf(b) + 1 || 9) || a.localeCompare(b, 'it')
    : a.localeCompare(b, 'it', { numeric: true }))
}

/** I tipi di elemento del modello (con i filtri dati, o su un piano), nell'ordine di NOME_CATEGORIA; `conStrati` solo quelli che hanno strati. */
export function categorieDiModello(m: ModelloBim, filtro?: string | FiltroBim, conStrati = false): CategoriaBim[] {
  const f = filtroDi(filtro)
  const ci = new Set(m.elementi.filter((e) => passaFiltro(e, f, 'categoria') && (!conStrati || e.strati.length)).map((e) => e.categoria))
  return (Object.keys(NOME_CATEGORIA) as CategoriaBim[]).filter((c) => ci.has(c))
}

const arrotonda = (x: number): number => Math.round(x * 1e6) / 1e6
/** Le misure del computo hanno due decimali, come quelle scritte a mano (e la quantità della riga è il loro prodotto). */
const misura = (x: number): number => Math.round(Number((x * 100).toPrecision(15))) / 100

export interface GruppoMateriale { materiale: string; rifs: RifBim[]; area: number; volume: number; piani: string[] }
/** Gli strati di tutto il modello, raggruppati per materiale (per assegnare una voce «a un materiale»). */
/** Gli strati raggruppati per materiale; con `piano` e `categoria` solo quelli degli elementi di quel piano e di quel tipo. */
export function gruppiMateriali(m: ModelloBim, filtro?: string | FiltroBim, categoria?: CategoriaBim): GruppoMateriale[] {
  const f = filtroDi(filtro, categoria)
  const g = new Map<string, GruppoMateriale>()
  for (const e of m.elementi) {
    if (!passaFiltro(e, f)) continue
    for (const s of e.strati) {
      if (f.materiale && s.materiale !== f.materiale) continue
      const x = g.get(s.materiale) ?? { materiale: s.materiale, rifs: [], area: 0, volume: 0, piani: [] }
      x.rifs.push({ guid: e.guid, strato: s.chiave })
      x.area = arrotonda(x.area + (s.q.area ?? 0))
      x.volume = arrotonda(x.volume + (s.q.volume ?? 0))
      if (!x.piani.includes(e.piano)) x.piani.push(e.piano)
      g.set(s.materiale, x)
    }
  }
  for (const x of g.values()) x.piani = ordinaPiani(x.piani, m.quotePiani)
  return [...g.values()].sort((a, b) => a.materiale.localeCompare(b.materiale, 'it'))
}

export interface GruppoElementi { categoria: CategoriaBim; nome: string; elementi: ElementoBim[] }
/** Gli elementi raggruppati per categoria e per ciò che li descrive (struttura composta, oggetto…). */
export function gruppiElementi(m: ModelloBim, filtro?: string | FiltroBim, categoria?: CategoriaBim): GruppoElementi[] {
  const f = filtroDi(filtro, categoria)
  const g = new Map<string, GruppoElementi>()
  for (const e of m.elementi) {
    if (!passaFiltro(e, f)) continue
    const k = `${e.categoria}\u0000${e.nome}`
    const x = g.get(k) ?? { categoria: e.categoria, nome: e.nome || '(senza nome)', elementi: [] }
    x.elementi.push(e); g.set(k, x)
  }
  const ordine = Object.keys(NOME_CATEGORIA)
  return [...g.values()].sort((a, b) => ordine.indexOf(a.categoria) - ordine.indexOf(b.categoria) || a.nome.localeCompare(b.nome, 'it'))
}

/* ── Vuoto per pieno ────────────────────────────────────────────────────── */

/** La soglia valida: un numero finito, da zero in su; se no, nessuna soglia. */
export const sogliaValida = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : undefined)

/** La posizione, fra i fattori di un metodo, della superficie che si può misurare vuoto per pieno; -1 se non c'è. */
export function parteVuotoPerPieno(metodoId: string): number {
  return metodo(metodoId)?.parti.findIndex((x) => x.id === 'superficie' || x.id === 'strato-area') ?? -1
}
const CON_APERTURE: CategoriaBim[] = ['muro', 'solaio', 'copertura']
/** Per queste cose il vuoto per pieno ha senso (muri, solai, coperture e i loro strati). */
export const conAperture = (m: ModelloBim, rifs: RifBim[]): boolean => rifs.some((r) => CON_APERTURE.includes(elementoDi(m, r.guid)?.categoria ?? 'altro'))

/**
 * LA SUPERFICIE LORDA E LE APERTURE DA DEDURRE, oltre la soglia. Solo con dati
 * letti dal modello: se manca la lorda, o la superficie anche di una sola
 * apertura, non si stima: torna il motivo.
 */
export function vuotoPerPieno(m: ModelloBim, rif: RifBim, soglia: number): { lorda: number; dedotte: AperturaBim[]; sotto: number } | { motivo: string } {
  const e = elementoDi(m, rif.guid)
  if (!e) return { motivo: 'non è più nel modello' }
  if (!CON_APERTURE.includes(e.categoria)) return { motivo: 'non è un muro, un solaio o una copertura' }
  const s = rif.strato ? e.strati.find((x) => x.chiave === rif.strato) : undefined
  const lorda = rif.strato ? s?.lorda : e.lorda
  const netta = rif.strato ? s?.q.area : e.q.superficie
  if (lorda === undefined) return { motivo: m.fonte === 'archicad' ? 'il collegamento con Archicad non dà la superficie lorda e le singole aperture: serve il file IFC' : 'il file non dà la superficie lorda' }
  const senzaVuoti = netta !== undefined && Math.abs(lorda - netta) <= Math.max(0.01, lorda * 0.001)
  const ap = e.aperture ?? []
  if (!ap.length && !senzaVuoti && (netta !== undefined || !e.aperture)) return { motivo: 'il file non elenca le singole aperture' }
  const senza = ap.filter((x) => x.area === undefined)
  if (senza.length) return { motivo: `il file non dà la superficie ${senza.length === 1 ? `dell'apertura ${senza[0]!.nome}` : `di ${senza.length} aperture`}` }
  const dedotte = ap.filter((x) => x.area! > soglia + 1e-6)
  return { lorda, dedotte, sotto: ap.length - dedotte.length }
}

const m2 = (x: number): string => `${x.toLocaleString('it-IT', { maximumFractionDigits: 2 })} m²`

/* ── Dal modello alle righe di misura ───────────────────────────────────── */

function descrizioneRiga(e: ElementoBim, s?: StratoBim): string {
  return [e.id || e.nome, e.piano, s?.materiale].filter(Boolean).join(' · ')
}

/**
 * Le righe di misura per i riferimenti scelti, con un metodo. Un riferimento
 * senza quantità non diventa una riga (niente stime): torna in `senzaValore`.
 * Per «pezzi» uno strato conta come il suo elemento, una volta sola.
 */
export function righeDaModello(m: ModelloBim, rifs: RifBim[], metodoId: string, c: Correttivo = {}): { righe: MisurazioneRiga[]; senzaValore: RifBim[]; motivi: string[] } {
  const me = metodo(metodoId)
  const cc = colonneMetodo(metodoId)
  if (!me || !cc) throw new Error('Metodo di misura sconosciuto: ' + metodoId)
  const k = correttivo(c.k)
  const nota = c.nota?.trim() || undefined
  const soglia = sogliaValida(c.soglia), pv = soglia === undefined ? -1 : parteVuotoPerPieno(metodoId)
  if (soglia !== undefined && pv < 0) throw new Error('Il vuoto per pieno vale solo per le superfici')
  const righe: MisurazioneRiga[] = []; const senzaValore: RifBim[] = []; const motivi: string[] = []
  const visti = new Set<string>()
  for (const r0 of rifs) {
    const r = me.ambito === 'elemento' ? { guid: r0.guid } : r0
    const chiave = `${r.guid}|${r.strato ?? ''}`
    if (visti.has(chiave)) continue
    visti.add(chiave)
    const f = fattoriDi(m, r, me.id)
    const e = elementoDi(m, r.guid)
    const vp = soglia === undefined ? null : vuotoPerPieno(m, r, soglia)
    if (vp && 'motivo' in vp) { senzaValore.push(r); motivi.push(`${e?.id || e?.nome || r.guid}: ${vp.motivo}`); continue }
    if (!f || !e) { senzaValore.push(r); continue }
    const s = r.strato ? e.strati.find((x) => x.chiave === r.strato) : undefined
    const bim: LegameBim = { guid: r.guid, metodo: me.id, ...(r.strato ? { strato: r.strato } : {}), col: cc.parti, ...(nota ? { nota } : {}) }
    const aggiungi = (fattori: number[], descrizione: string, legame: LegameBim): void => {
      const riga: Pick<MisurazioneRiga, Colonna> = {}
      cc.parti.forEach((col, i) => { riga[col] = me.parti[i]!.id === 'pezzi' ? 1 : misura(fattori[i]!) })
      if (k !== 1) riga[cc.correttivo] = k
      righe.push({ descrizione, ...riga, quantita: calcolaRigaMisurazione(riga), bim: legame })
    }
    const base = descrizioneRiga(e, s)
    if (!vp) { aggiungi(f, [base, nota].filter(Boolean).join(' · '), bim); continue }
    // vuoto per pieno: la superficie lorda, poi una riga in meno per ogni apertura oltre la soglia
    const con = (x: number): number[] => f.map((y, i) => (i === pv ? x : y))
    aggiungi(con(vp.lorda), [base, `superficie lorda, si deducono le aperture oltre ${m2(soglia!)}`, nota].filter(Boolean).join(' · '), { ...bim, soglia: soglia! })
    for (const a of vp.dedotte) aggiungi(con(-a.area!), `a dedurre: ${[a.nome, base].filter(Boolean).join(' · ')}`, { ...bim, soglia: soglia!, vano: a.guid })
  }
  return { righe, senzaValore, motivi }
}

/** Le colonne che vengono dal modello in una riga legata (le righe della 1.1 non le dicono: L1, o N per i pezzi). */
export function colonneModello(b: LegameBim): Colonna[] {
  return b.col?.length ? b.col : b.metodo === 'pezzi' ? ['n'] : ['l1']
}

/** Il correttivo valido: un numero finito diverso da zero, altrimenti 1. */
export function correttivo(k: unknown): number {
  return typeof k === 'number' && Number.isFinite(k) && k !== 0 ? k : 1
}
/** Il correttivo di una riga legata al modello: il prodotto dei fattori che non vengono dal modello. */
export function correttivoRiga(r: MisurazioneRiga): number {
  if (!r.bim) return 1
  const dal = colonneModello(r.bim)
  const f = (['n', 'l1', 'l2', 'h'] as Colonna[]).filter((c) => !dal.includes(c)).map((c) => r[c]).filter((x): x is number => x != null && Number.isFinite(x))
  return Number(f.reduce((p, x) => p * x, 1).toPrecision(12))
}

export interface EsitoAggiornamento<T> { voci: T[]; righe: number; cambiate: number; mancanti: number }

/**
 * AGGIORNA DAL MODELLO: le righe legate al modello rileggono la quantità
 * (L1, o N per i pezzi); i correttivi (gli altri fattori) restano.
 * Le righe senza legame non si toccano. Un elemento che non c'è più (o una
 * quantità che non si legge più) non cancella la riga: resta com'era, segnata
 * con «⚠» nella descrizione, e si conta in `mancanti`.
 * Vuoto per pieno: le righe «a dedurre» seguono le aperture di adesso (quelle
 * sparite, o scese sotto la soglia, si tolgono; quelle nuove si aggiungono).
 */
export function aggiornaDaModello<T extends { misure: MisurazioneRiga[] }>(voci: T[], m: ModelloBim): EsitoAggiornamento<T> {
  let righe = 0, cambiate = 0, mancanti = 0
  const SEGNO = '⚠ non più nel modello · '
  const nuove = voci.map((v) => {
    if (!v.misure.some((r) => r.bim)) return v
    const fattiVpp = new Set<string>()
    const misure = v.misure.flatMap((r): MisurazioneRiga | MisurazioneRiga[] => {
      if (!r.bim) return r
      if (r.bim.soglia !== undefined) {
        const chiave = (x: MisurazioneRiga): string => (x.bim?.soglia === undefined ? '' : [x.bim.guid, x.bim.strato ?? '', x.bim.metodo, x.bim.soglia, correttivoRiga(x)].join('|'))
        const k = chiave(r)
        if (fattiVpp.has(k)) return [] // già rifatta con il suo gruppo
        fattiVpp.add(k)
        const gruppo = v.misure.filter((x) => chiave(x) === k)
        righe += gruppo.length
        const lette = righeDaModello(m, [{ guid: r.bim.guid, ...(r.bim.strato ? { strato: r.bim.strato } : {}) }], r.bim.metodo, { soglia: r.bim.soglia, k: correttivoRiga(r), ...(r.bim.nota ? { nota: r.bim.nota } : {}) }).righe
        if (!lette.length) {
          mancanti += gruppo.length
          return gruppo.map((x) => ({ ...x, descrizione: SEGNO + (x.descrizione ?? '').replace(SEGNO, '') }))
        }
        const cols = colonneModello(r.bim)
        const nuove = lette.map((n) => {
          const p = gruppo.find((x) => x.bim!.vano === n.bim!.vano)
          if (!p) { // un'apertura nuova: con i fattori scritti a mano del suo gruppo
            const nr: MisurazioneRiga = { ...n }
            for (const c of ['n', 'l1', 'l2', 'h'] as Colonna[]) if (!cols.includes(c)) { if (r[c] == null) delete nr[c]; else nr[c] = r[c]! }
            nr.quantita = calcolaRigaMisurazione(nr); cambiate++
            return nr
          }
          const nr: MisurazioneRiga = { ...p, descrizione: (p.descrizione ?? '').replace(SEGNO, '') }
          for (const c of cols) nr[c] = n[c]!
          const formule = Object.fromEntries(Object.entries(p.formule ?? {}).filter(([x]) => !cols.includes(x as Colonna)))
          if (Object.keys(formule).length) nr.formule = formule; else delete nr.formule
          nr.quantita = calcolaRigaMisurazione(nr)
          if (Math.abs(nr.quantita - p.quantita) > 1e-9 || nr.descrizione !== p.descrizione) cambiate++
          return nr
        })
        cambiate += gruppo.filter((x) => !lette.some((n) => n.bim!.vano === x.bim!.vano)).length
        return nuove
      }
      righe++
      const f = fattoriDi(m, { guid: r.bim.guid, ...(r.bim.strato ? { strato: r.bim.strato } : {}) }, r.bim.metodo)
      const descr = (r.descrizione ?? '').replace(SEGNO, '')
      if (f === null) {
        mancanti++
        return { ...r, descrizione: SEGNO + descr }
      }
      // si rileggono solo le colonne del modello: il correttivo e i fattori scritti a mano restano
      const me = metodo(r.bim.metodo)!
      if (!r.bim.col?.length) {
        // una riga della 1.1 (il modello in LUNG., il correttivo dopo): si rifà nelle colonne giuste, a pari correttivo
        const cc = colonneMetodo(r.bim.metodo)!
        const k = correttivoRiga(r)
        const nuova: MisurazioneRiga = { descrizione: descr, quantita: 0, bim: { ...r.bim, col: cc.parti } }
        if (r.nuovaPartita) nuova.nuovaPartita = true
        if (r.sal != null) nuova.sal = r.sal
        cc.parti.forEach((col, i) => { nuova[col] = me.parti[i]?.id === 'pezzi' ? 1 : misura(f[i]!) })
        if (k !== 1) nuova[cc.correttivo] = k
        nuova.quantita = calcolaRigaMisurazione(nuova)
        cambiate++
        return nuova
      }
      const cols = colonneModello(r.bim)
      const nr: MisurazioneRiga = { ...r, descrizione: descr }
      cols.forEach((col, i) => { nr[col] = me.parti[i]?.id === 'pezzi' ? 1 : misura(f[i]!) })
      const formule = r.formule ? Object.fromEntries(Object.entries(r.formule).filter(([x]) => !cols.includes(x as Colonna))) : undefined
      if (formule && Object.keys(formule).length) nr.formule = formule; else delete nr.formule
      nr.quantita = calcolaRigaMisurazione(nr)
      if (Math.abs(nr.quantita - r.quantita) > 1e-9 || descr !== r.descrizione) cambiate++
      return nr
    })
    return { ...v, misure }
  })
  return { voci: nuove, righe, cambiate, mancanti }
}

/** Che cosa misura già il computo: «guid|strato» → codici degli articoli che lo misurano. */
export function misuratoDa(voci: { articolo: string; misure: MisurazioneRiga[] }[], codice: (articolo: string) => string): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  for (const v of voci) {
    for (const r of v.misure) {
      if (!r.bim) continue
      const k = `${r.bim.guid}|${r.bim.strato ?? ''}`
      const s = out.get(k) ?? new Set<string>()
      s.add(codice(v.articolo)); out.set(k, s)
    }
  }
  return out
}

/** Un elemento è computato se lui, o almeno uno dei suoi strati, è misurato da una voce. */
export function computato(e: ElementoBim, mis: Map<string, Set<string>>): boolean {
  return mis.has(`${e.guid}|`) || e.strati.some((s) => mis.has(`${e.guid}|${s.chiave}`))
}

/** Le chiavi degli strati di un elemento: materiale + ricorrenza («Gesso#1», «Gesso#2»). */
export function chiaviStrati(materiali: string[]): string[] {
  const visti = new Map<string, number>()
  return materiali.map((m) => { const n = (visti.get(m) ?? 0) + 1; visti.set(m, n); return `${m}#${n}` })
}

/* ── Le assegnazioni memorizzate nel modello ────────────────────────────── */

/**
 * LE PROPRIETÀ DI QUADRA nel modello: un gruppo «Quadra» con tre proprietà di
 * testo, disponibili per tutte le classificazioni. Quadra le scrive, Archicad
 * le conserva nel progetto (e le esporta nell'IFC come Pset «Quadra»).
 *  - Assegnazioni: le voci con il metodo di misura e lo strato, per Quadra;
 *  - Voci EP: i codici, da leggere (etichette, abachi, filtri);
 *  - Stato computo: «computato», «parziale», «da computare» (per le
 *    sostituzioni grafiche: si vede nel modello che cosa manca).
 */
export const PROPRIETA_QUADRA = {
  gruppo: 'Quadra',
  assegnazioni: 'Assegnazioni',
  voci: 'Voci EP',
  stato: 'Stato computo',
  /** Facoltativa: «sì» sugli elementi scelti in Quadra, per vederli in Archicad con una sostituzione grafica. */
  inAssegnazione: 'In assegnazione',
} as const

export type StatoComputo = 'computato' | 'parziale' | 'da computare'

/**
 * Il testo della proprietà «Assegnazioni»: JSON compatto,
 * [[codice, metodo, strato?, correttivo?, nota?, soglia?], …] — lo strato vuoto ('') se
 * c'è un correttivo ma non uno strato; i campi in coda solo se servono.
 */
export function codificaAssegnazioni(a: AssegnazioneBim[]): string {
  return a.length ? JSON.stringify(a.map((x) => {
    const k = correttivo(x.k)
    const v: (string | number)[] = [x.codice, x.metodo, x.strato ?? '']
    if (k !== 1 || x.nota || x.soglia !== undefined) v.push(k)
    if (x.nota || x.soglia !== undefined) v.push(x.nota ?? '')
    if (x.soglia !== undefined) v.push(x.soglia)
    while (v.length > 2 && v.at(-1) === '') v.pop()
    return v
  })) : ''
}
/** Dal testo della proprietà alle assegnazioni; un testo che non si capisce non dà niente. */
export function leggiAssegnazioni(s: unknown): AssegnazioneBim[] {
  if (typeof s !== 'string' || !s.trim()) return []
  try {
    const j = JSON.parse(s) as unknown
    if (!Array.isArray(j)) return []
    return j.filter((x): x is string[] => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string' && !!metodo(x[1]))
      .map((x) => {
        const a: AssegnazioneBim = { codice: x[0]!, metodo: x[1]! }
        if (typeof x[2] === 'string' && x[2]) a.strato = x[2]
        const k = correttivo(x[3] as unknown)
        if (k !== 1) a.k = k
        if (typeof x[4] === 'string' && x[4].trim()) a.nota = x[4].trim()
        const so = sogliaValida(x[5] as unknown)
        if (so !== undefined && parteVuotoPerPieno(a.metodo) >= 0) a.soglia = so
        return a
      })
  } catch { return [] }
}

/** Le assegnazioni di ogni elemento secondo il computo (le righe di misura legate al modello). */
export function assegnazioniDaComputo(voci: { articolo: string; misure: MisurazioneRiga[] }[], codice: (articolo: string) => string): Map<string, AssegnazioneBim[]> {
  const out = new Map<string, AssegnazioneBim[]>()
  const visti = new Set<string>()
  for (const v of voci) {
    for (const r of v.misure) {
      if (!r.bim) continue
      const c = codice(v.articolo)
      if (r.bim.vano) continue // la deduzione segue la riga della sua superficie
      const kr = correttivoRiga(r)
      const k = `${r.bim.guid}|${c}|${r.bim.metodo}|${r.bim.strato ?? ''}|${kr}|${r.bim.soglia ?? ''}`
      if (visti.has(k)) continue
      visti.add(k)
      const l = out.get(r.bim.guid) ?? []
      l.push({ codice: c, metodo: r.bim.metodo, ...(r.bim.strato ? { strato: r.bim.strato } : {}),
        ...(kr !== 1 ? { k: kr } : {}), ...(r.bim.nota ? { nota: r.bim.nota } : {}), ...(r.bim.soglia !== undefined ? { soglia: r.bim.soglia } : {}) })
      out.set(r.bim.guid, l)
    }
  }
  return out
}

/** Computato se misurato lui, o tutti i suoi strati; parziale se solo alcuni strati. */
export function statoElemento(e: ElementoBim, mis: Map<string, Set<string>>): StatoComputo {
  if (mis.has(`${e.guid}|`)) return 'computato'
  const n = e.strati.filter((s) => mis.has(`${e.guid}|${s.chiave}`)).length
  return n === 0 ? 'da computare' : n === e.strati.length ? 'computato' : 'parziale'
}

export interface DaRiprendere { codice: string; metodo: string; k?: number; nota?: string; soglia?: number; rifs: RifBim[] }
/**
 * RIPRENDERE IL LAVORO: le assegnazioni memorizzate nel modello che il computo
 * non ha ancora (per quell'elemento o strato, nessuna voce con quel codice).
 * Raggruppate per codice, metodo e correttivo: ogni gruppo diventa (o allunga) una voce.
 */
export function daRiprendere(m: ModelloBim, mis: Map<string, Set<string>>): DaRiprendere[] {
  const g = new Map<string, DaRiprendere>()
  for (const e of m.elementi) {
    for (const a of e.assegnazioni ?? []) {
      if (a.strato && !e.strati.some((s) => s.chiave === a.strato)) continue // lo strato non c'è più
      if (mis.get(`${e.guid}|${a.strato ?? ''}`)?.has(a.codice)) continue
      const k = [a.codice, a.metodo, a.k ?? 1, a.nota ?? '', a.soglia ?? ''].join('\u0000')
      const x = g.get(k) ?? { codice: a.codice, metodo: a.metodo, ...(a.k ? { k: a.k } : {}), ...(a.nota ? { nota: a.nota } : {}), ...(a.soglia !== undefined ? { soglia: a.soglia } : {}), rifs: [] }
      x.rifs.push({ guid: e.guid, ...(a.strato ? { strato: a.strato } : {}) })
      g.set(k, x)
    }
  }
  return [...g.values()]
}

/**
 * LE VOCI CHE STANNO SOLO NEL MODELLO (GUID → voci): memorizzate su un elemento, e che
 * il computo non ha né ha avuto (`noti`: «guid|strato|codice» già visti nel computo).
 * Scrivere il computo sul modello le cancellerebbe. Quelle note, invece, le ha tolte
 * chi computa: dal modello devono sparire. Gli strati che non ci sono più non contano.
 */
export function vociSoloNelModello(elementi: ElementoBim[], nelModello: Map<string, AssegnazioneBim[]>, mis: Map<string, Set<string>>, noti: Set<string>): Map<string, AssegnazioneBim[]> {
  const out = new Map<string, AssegnazioneBim[]>()
  for (const e of elementi) {
    const l = (nelModello.get(e.guid) ?? []).filter((a) => {
      const k = `${e.guid}|${a.strato ?? ''}`
      return (!a.strato || e.strati.some((s) => s.chiave === a.strato)) && !mis.get(k)?.has(a.codice) && !noti.has(`${k}|${a.codice}`)
    })
    if (l.length) out.set(e.guid, l)
  }
  return out
}

/* ── Le voci agli elementi simili ───────────────────────────────────────── */

/** Che cosa vuol dire «simile», oltre a stesso tipo e stessa descrizione (struttura composta, profilo, oggetto). */
export interface OpzioniSimili {
  /** Solo sullo stesso piano. */
  stessoPiano?: boolean
  /** Solo con lo stesso stato di ristrutturazione: un muro da demolire non prende le voci di uno nuovo. */
  stessoStato?: boolean
  /** Solo gli elementi che passano questi filtri (quelli in vista nella pagina). */
  filtro?: FiltroBim
  /** Salta gli elementi che hanno già qualche voce. */
  soloNonComputati?: boolean
}

/** Gli elementi simili a `e` (lui escluso): stessa categoria, stessa descrizione, e le opzioni. */
export function simili(m: ModelloBim, e: ElementoBim, o: OpzioniSimili = {}): ElementoBim[] {
  return m.elementi.filter((x) => x.guid !== e.guid && x.categoria === e.categoria && x.nome === e.nome
    && (!o.stessoPiano || x.piano === e.piano)
    && (!o.stessoStato || (x.stato || SENZA_STATO) === (e.stato || SENZA_STATO))
    && (!o.filtro || passaFiltro(x, o.filtro)))
}

export interface EsitoPropagazione<T> {
  voci: T[]
  /** Le righe di misura aggiunte, e a quanti elementi. */
  righe: number
  elementi: number
  /** Per voce toccata: quante righe nuove. */
  perVoce: { voce: string; metodo: string; k: number; righe: number }[]
  /** Già misurati da quella voce, o (con soloNonComputati) già computati: saltati. */
  saltati: number
  /** Simili senza quella quantità (o senza quello strato) nel modello: niente riga, niente stime. */
  senzaValore: number
}

/**
 * PROPAGA AI SIMILI: le voci assegnate alle `sorgenti` (chiavi «guid|» per
 * tutto l'elemento, «guid|strato» per un solo strato; le righe di misura
 * legate al modello) si danno agli elementi simili, con lo stesso
 * metodo di misura, lo stesso strato e lo stesso correttivo. Le righe nuove si
 * aggiungono alla STESSA voce, con le quantità lette da ciascun simile.
 * Un simile già misurato da quella voce (per quello strato) non si tocca.
 */
export function propagaAiSimili<T extends { id: string; misure: MisurazioneRiga[] }>(voci: T[], m: ModelloBim, sorgenti: string[], o: OpzioniSimili = {}): EsitoPropagazione<T> {
  const src = new Set(sorgenti)
  const guidSrc = new Set(sorgenti.map((k) => k.split('|')[0]!))
  const mis = misuratoDa(voci as unknown as { articolo: string; misure: MisurazioneRiga[] }[], () => '·')
  const toccati = new Set<string>()
  const perVoce: EsitoPropagazione<T>['perVoce'] = []
  let righe = 0, saltati = 0, senzaValore = 0
  const nuove = voci.map((v) => {
    const fatte = new Set(v.misure.filter((r) => r.bim).map((r) => `${r.bim!.guid}|${r.bim!.strato ?? ''}`))
    const aggiunte: MisurazioneRiga[] = []
    const conta = new Map<string, EsitoPropagazione<T>['perVoce'][number]>()
    for (const r of v.misure) {
      if (!r.bim || r.bim.vano || !(src.has(`${r.bim.guid}|`) || src.has(`${r.bim.guid}|${r.bim.strato ?? ''}`))) continue
      const e = elementoDi(m, r.bim.guid); if (!e) continue
      const k = correttivoRiga(r)
      for (const t of simili(m, e, o)) {
        if (guidSrc.has(t.guid)) continue // le sorgenti hanno già le loro voci
        const chiave = `${t.guid}|${r.bim.strato ?? ''}`
        if (fatte.has(chiave)) { saltati++; continue }
        if (o.soloNonComputati && computato(t, mis)) { saltati++; continue }
        if (r.bim.strato && !t.strati.some((s) => s.chiave === r.bim!.strato)) { senzaValore++; continue }
        const nr = righeDaModello(m, [{ guid: t.guid, ...(r.bim.strato ? { strato: r.bim.strato } : {}) }], r.bim.metodo, { k, ...(r.bim.nota ? { nota: r.bim.nota } : {}), ...(r.bim.soglia !== undefined ? { soglia: r.bim.soglia } : {}) })
        if (!nr.righe.length) { senzaValore++; continue }
        fatte.add(chiave); toccati.add(t.guid)
        aggiunte.push(...nr.righe)
        const kc = `${r.bim.metodo}|${k}`
        const c = conta.get(kc) ?? { voce: v.id, metodo: r.bim.metodo, k, righe: 0 }
        c.righe += nr.righe.length; conta.set(kc, c)
      }
    }
    if (!aggiunte.length) return v
    righe += aggiunte.length
    perVoce.push(...conta.values())
    return { ...v, misure: [...v.misure, ...aggiunte] }
  })
  return { voci: nuove, righe, elementi: toccati.size, perVoce, saltati, senzaValore }
}
