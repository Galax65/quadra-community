/**
 * LE REGOLE DEL MODELLO: dalla parola alla voce, senza assegnare a mano.
 *
 * Una regola dice: «gli strati di LANA DI ROCCIA S100, negli elementi nuovi →
 * voce 46.2.KM1.04.A, superficie dello strato». Le regole vengono dalla
 * MATRICE DELLE REGOLE di Dedalo (il programma Python dello studio che
 * computava da Archicad): un foglio Excel con una regola per riga, che qui si
 * importa così com'è e si riesporta nello stesso formato.
 *
 * Come si sceglie (lo stesso criterio di Dedalo):
 *  - ogni regola ha un AMBITO: gli strati (per materiale), le strutture (muri,
 *    solai, coperture, travi, pilastri, fondazioni: per struttura composta), gli
 *    altri elementi (porte, finestre, oggetti, scale…), le zone;
 *  - vale se ci sono TUTTE le sue parole chiave (parole intere: «WC» non trova
 *    «WC1»), se la classificazione dell'elemento è quella chiesta e se lo stato
 *    di ristrutturazione è quello chiesto (o «tutti»);
 *  - fra le regole che valgono vincono le più precise: prima la classificazione
 *    (uguale più di contenuta), poi le parole chiave più lunghe, poi uno stato
 *    preciso più di «tutti»;
 *  - le vincitrici a pari merito con codici diversi sono lavorazioni distinte
 *    volute (il calcestruzzo e il suo ferro): si assegnano tutte. Stesso codice e
 *    stessa misura ma correttivo diverso è un CONFLITTO: non si assegna, si dice;
 *  - nelle zone ogni misura (pavimento, soffitto, pareti…) ha la sua scelta;
 *  - il codice «NC» vuol dire «escluso dal computo»: niente voce, ma l'elemento
 *    non è dimenticato.
 *
 * Niente quantità sostitutive: se il modello non dà la quantità della regola,
 * la riga non nasce e si conta. Le regole non toccano il computo da sole:
 * danno i GRUPPI (codice, misura, correttivo, elementi) che la pagina mostra
 * in anteprima prima di crearli.
 *
 * Modulo PURO (nessun DOM, nessuna rete).
 */
import {
  SENZA_PIANO, metodo, passaFiltro, pianiDi, quantitaDi,
  type CategoriaBim, type DaRiprendere, type ElementoBim, type FiltroBim, type ModelloBim, type RifBim,
} from './modello'

export type AmbitoRegola = 'materiale' | 'struttura' | 'elemento' | 'zona'

export const NOME_AMBITO: Record<AmbitoRegola, string> = {
  materiale: 'Strati (materiale)', struttura: 'Strutture', elemento: 'Elementi', zona: 'Zone',
}

/** Il codice che esclude dal computo. */
export const ESCLUSO = 'NC'

/**
 * La misura «superficie dell'elemento», come in Dedalo: dipende dal tipo (il
 * vano dei serramenti, il pavimento delle zone, la faccia del muro…). Si
 * sceglie, per ogni elemento, la prima che il modello dà (vedi metodoPerElemento).
 */
export const SUPERFICIE_ELEMENTO = 'superficie-elemento'

export interface RegolaBim {
  id: string
  ambito: AmbitoRegola
  /** Le parole chiave; con «|» più frasi, tutte richieste. */
  parole: string
  /** La classificazione richiesta (vuota = qualsiasi). */
  classificazione?: string
  /** Lo stato di ristrutturazione: «Nuovo», «Esistente», «Da demolire»; vuoto = tutti. */
  stato?: string
  /** Il codice dell'articolo; «NC» = escluso dal computo. */
  codice: string
  /** Il metodo di misura di Quadra (METODI, o una misura composta), o SUPERFICIE_ELEMENTO; vuoto = da scegliere. */
  metodo: string
  /** Il correttivo (fattore della matrice); 1 se manca. */
  k?: number
  /** La descrizione sintetica dell'articolo, come la porta la matrice. */
  descrizione?: string
  /** La WBS della matrice (si conserva per riesportarla). */
  wbs?: string
  /** Le note della matrice. */
  note?: string
  /** La categoria della matrice («MURI E PARETI»): un gruppo, per leggerle. */
  gruppo?: string
  /** Come la matrice scriveva metodo e fattore, quando qui non si sono potuti usare: si riesportano così. */
  origine?: { metodo?: string; fattore?: string }
  /** Perché la regola non si può applicare così com'è (metodo di Dedalo senza equivalente, fattore che non è un numero…). */
  problema?: string
}

/* ── Il testo da confrontare ─────────────────────────────────────────────── */

/** Il testo in parole minuscole separate da uno spazio (come Dedalo: lettere, cifre, trattino basso). */
export function normalizza(s: unknown): string {
  return (String(s ?? '').toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []).join(' ')
}
/** La frase c'è, a parole intere. */
const contiene = (testo: string, frase: string): boolean => !!frase && ` ${testo} `.includes(` ${frase} `)

/** Le parole con cui un tipo di elemento si fa riconoscere, in italiano e in inglese (come in Archicad). */
const PAROLE_CATEGORIA: Record<CategoriaBim, string> = {
  muro: 'muro muri parete pareti wall', solaio: 'solaio solai slab', copertura: 'copertura falda falde tetto roof shell guscio',
  trave: 'trave travi beam', pilastro: 'pilastro pilastri colonna column', fondazione: 'fondazione fondazioni footing',
  porta: 'porta porte door serramento serramenti', finestra: 'finestra finestre window serramento serramenti',
  lucernario: 'lucernario lucernari skylight', scala: 'scala scale stair', parapetto: 'parapetto parapetti ringhiera railing',
  facciata: 'facciata facciate curtain wall curtainwall', zona: 'zona zone spazio locale', oggetto: 'oggetto oggetti object',
  impianto: 'impianto impianti', altro: '',
}
/** I tipi di Archicad (e le classi IFC) con il loro nome italiano: Dedalo li cercava così. */
const TIPO_ITALIANO: Record<string, string> = {
  wall: 'muro', slab: 'solaio', roof: 'falda', shell: 'guscio', beam: 'trave', column: 'pilastro', window: 'finestra', door: 'porta',
  skylight: 'lucernario', stair: 'scala', railing: 'parapetto', curtainwall: 'curtain wall facciata', zone: 'zona', object: 'oggetto',
  lamp: 'lampada', morph: 'forma morph', mesh: 'mesh rete', space: 'zona', covering: 'rivestimento', footing: 'fondazione',
}
function parolaTipo(tipo: string): string {
  const t = tipo.toLowerCase().replace(/^ifc/, '').replace(/standardcase$|elementedcase$/, '')
  return TIPO_ITALIANO[t] ?? ''
}

const STRUTTURE = new Set<CategoriaBim>(['muro', 'solaio', 'copertura', 'trave', 'pilastro', 'fondazione'])
/** L'ambito delle regole che valgono per l'elemento intero. */
export function ambitoElemento(e: ElementoBim): Exclude<AmbitoRegola, 'materiale'> {
  return e.categoria === 'zona' ? 'zona' : STRUTTURE.has(e.categoria) ? 'struttura' : 'elemento'
}

/** Il testo in cui si cercano le parole chiave delle regole d'elemento. */
function testoElemento(e: ElementoBim): string {
  const cl = (e.classificazione ?? []).join(' ')
  if (ambitoElemento(e) === 'struttura') return normalizza(`${e.nome} ${e.tipo} ${parolaTipo(e.tipo)} ${cl}`)
  return normalizza(`${cl} ${e.nome} ${e.tipo} ${parolaTipo(e.tipo)} ${PAROLE_CATEGORIA[e.categoria]} ${e.id}`)
}

/* ── Il punteggio ────────────────────────────────────────────────────────── */

const ALIAS_STATO: Record<string, string[]> = {
  nuovo: ['nuovo', 'nuova', 'nuovi', 'nuove', 'new'],
  'da demolire': ['da demolire', 'demolished', 'demolizione', 'tobedemolished'],
  esistente: ['esistente', 'existing'],
}
/** Lo stato chiesto dalla regola, come Quadra lo scrive: «Nuovo», «Esistente», «Da demolire»; '' = tutti. */
export function statoRegola(s: unknown): string {
  const x = normalizza(s)
  if (!x || x === 'tutti' || x === 'tutte' || x === 'qualsiasi') return ''
  for (const [k, al] of Object.entries(ALIAS_STATO)) if (al.some((a) => contiene(x, a))) return k[0]!.toUpperCase() + k.slice(1)
  return String(s ?? '').trim()
}
function statoValido(regola: string | undefined, elemento: string | undefined): boolean {
  const r = normalizza(regola)
  if (!r) return true
  const e = normalizza(elemento)
  return (ALIAS_STATO[r] ?? [r]).some((a) => contiene(e, a))
}

/** Il punteggio di una regola per un testo, o null se non vale: [classificazione, lunghezza delle parole, stato preciso]. */
export type Punteggio = [number, number, number]
export function punteggio(r: Pick<RegolaBim, 'parole' | 'classificazione' | 'stato'>, testo: string, e: Pick<ElementoBim, 'stato' | 'classificazione' | 'categoria'>): Punteggio | null {
  if (!statoValido(r.stato, e.stato)) return null
  const classe = normalizza(r.classificazione)
  let pc = 0
  if (classe) {
    const cls = (e.classificazione ?? []).map(normalizza).filter(Boolean)
    if (cls.includes(classe)) pc = 2
    else if (cls.some((c) => contiene(c, classe))) pc = 1
    // senza classificazione nel modello (un IFC che non la porta): vale il tipo di elemento
    else if (!cls.length && contiene(normalizza(PAROLE_CATEGORIA[e.categoria]), classe)) pc = 1
    else return null
  }
  const parole = String(r.parole ?? '').split('|').map(normalizza).filter(Boolean)
  if (parole.some((p) => !contiene(testo, p))) return null
  if (!parole.length && !classe) return null
  return [pc, parole.reduce((t, p) => t + p.length, 0), normalizza(r.stato) ? 1 : 0]
}
const confronta = (a: Punteggio, b: Punteggio): number => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

/** Le regole vincitrici (pari merito, il punteggio più alto) fra quelle date, per un testo. */
export function vincitrici(regole: RegolaBim[], testo: string, e: Pick<ElementoBim, 'stato' | 'classificazione' | 'categoria'>): RegolaBim[] {
  let meglio: Punteggio | null = null
  let out: RegolaBim[] = []
  for (const r of regole) {
    const p = punteggio(r, testo, e)
    if (!p) continue
    const c = meglio ? confronta(p, meglio) : 1
    if (c > 0) { meglio = p; out = [r] } else if (c === 0) out.push(r)
  }
  return out
}

/* ── La misura di una regola su un elemento ─────────────────────────────── */

/** Le misure fra cui sceglie SUPERFICIE_ELEMENTO, per tipo: la prima che il modello dà. */
const SUPERFICI: Partial<Record<CategoriaBim, string[]>> = {
  porta: ['vano', 'superficie'], finestra: ['vano', 'superficie'], lucernario: ['vano', 'superficie'],
  zona: ['pavimento'], muro: ['faccia-esterna', 'faccia-interna', 'superficie'],
  solaio: ['superiore', 'superficie', 'pianta'], copertura: ['superiore', 'superficie', 'pianta'], fondazione: ['superiore', 'superficie', 'pianta'],
  scala: ['pianta', 'superficie'],
}
/**
 * Il metodo con cui la regola misura un riferimento. SUPERFICIE_ELEMENTO
 * diventa la superficie che il tipo di elemento ha; un metodo di strato in una
 * regola d'elemento diventa quello dell'elemento intero (superficie, volume).
 * null se il modello non dà la quantità.
 */
export function metodoPerElemento(m: ModelloBim, r: RegolaBim, rif: RifBim): string | null {
  const e = m.elementi.find((x) => x.guid === rif.guid)
  if (!e || !r.metodo) return null
  let candidati: string[]
  if (r.metodo === SUPERFICIE_ELEMENTO || (!rif.strato && r.metodo === 'strato-area')) candidati = SUPERFICI[e.categoria] ?? ['superficie', 'pianta', 'superiore']
  else if (!rif.strato && r.metodo === 'strato-volume') candidati = ['volume']
  else candidati = [r.metodo]
  return candidati.find((x) => metodo(x) && quantitaDi(m, rif, x) !== null) ?? null
}

/* ── Applicare le regole al modello ──────────────────────────────────────── */

export interface OpzioniRegole {
  /** Solo gli elementi che passano questi filtri (quelli in vista nella pagina). */
  filtro?: FiltroBim
  /** Salta ciò che il computo misura già con qualunque voce (non solo con quella della regola). Di base sì. */
  soloSenzaVoci?: boolean
  /** Solo questi elementi (GUID): per esempio i nuovi dell'ultima lettura. */
  soloGuid?: Set<string>
}

/** Perché uno strato o un elemento che il computo non misura resta senza voce. */
export type MotivoScoperto = 'regola' | 'valore' | 'conflitto'
export interface Scoperto { rif: RifBim; motivo: MotivoScoperto }

export interface ConflittoRegole { cosa: string; codice: string; regole: string[] }

export interface EsitoRegole {
  /** Le righe da creare, per codice, misura e correttivo: come le voci da riprendere. */
  gruppi: DaRiprendere[]
  /** Quanti riferimenti (elementi o strati) hanno avuto almeno una voce. */
  assegnati: number
  /** Riferimenti esclusi dal computo da una regola «NC». */
  esclusi: number
  /** Già misurati (da quella voce, o da qualunque voce con soloSenzaVoci): saltati. */
  giaMisurati: number
  /** Una regola vale ma il modello non dà la sua quantità: niente riga. */
  senzaValore: number
  /** Strati ed elementi che nessuna regola prende. */
  senzaRegola: number
  /** Stesso codice e stessa misura a pari merito, ma correttivi diversi: non assegnati. */
  conflitti: ConflittoRegole[]
  /** Le regole che hanno dato almeno una riga (o un'esclusione). */
  usate: Set<string>
  /**
   * LE EP MANCANTI: ciò che il computo non misura con nessuna voce e che le
   * regole non computano né escludono (nessuna regola, la sua quantità manca
   * nel modello, un conflitto). Si raggruppano con `daCompletare`.
   */
  scoperti: Scoperto[]
}

/** Le regole che si possono applicare: con un codice, e senza problemi. */
export const applicabile = (r: RegolaBim): boolean => !!r.codice.trim() && (r.codice.trim().toUpperCase() === ESCLUSO || (!!r.metodo && !r.problema))

/**
 * APPLICA LE REGOLE: per ogni strato e ogni elemento del modello, le regole
 * vincitrici del suo ambito. `mis` è ciò che il computo misura già
 * («guid|strato» → codici). Il risultato non tocca il computo: sono i gruppi
 * di righe da creare, da mostrare prima.
 */
export function applicaRegole(m: ModelloBim, regole: RegolaBim[], mis: Map<string, Set<string>>, o: OpzioniRegole = {}): EsitoRegole {
  const soloSenza = o.soloSenzaVoci ?? true
  const attive = regole.filter(applicabile)
  const perAmbito = (a: AmbitoRegola): RegolaBim[] => attive.filter((r) => r.ambito === a)
  const R = { materiale: perAmbito('materiale'), struttura: perAmbito('struttura'), elemento: perAmbito('elemento'), zona: perAmbito('zona') }
  const gruppi = new Map<string, DaRiprendere>()
  const es: EsitoRegole = { gruppi: [], assegnati: 0, esclusi: 0, giaMisurati: 0, senzaValore: 0, senzaRegola: 0, conflitti: [], usate: new Set(), scoperti: [] }

  /** Le vincitrici date a un riferimento: righe, esclusioni, conflitti. */
  const dai = (rif: RifBim, cosa: string, vinte: RegolaBim[]): void => {
    const chiave = `${rif.guid}|${rif.strato ?? ''}`
    const gia = mis.get(chiave)
    const scoperto = (motivo: MotivoScoperto): void => { if (!gia?.size) es.scoperti.push({ rif, motivo }) }
    if (!vinte.length) { es.senzaRegola++; scoperto('regola'); return }
    if (soloSenza && gia?.size) { es.giaMisurati++; return }
    let dato = false, escluso = false, manca: MotivoScoperto | null = null
    // per codice e misura: un correttivo solo, se no è un conflitto
    const perVoce = new Map<string, RegolaBim[]>()
    for (const r of vinte) {
      const c = r.codice.trim()
      if (c.toUpperCase() === ESCLUSO) { escluso = true; es.usate.add(r.id); continue }
      const k = `${c}\u0000${r.metodo}`
      perVoce.set(k, [...(perVoce.get(k) ?? []), r])
    }
    for (const rr of perVoce.values()) {
      const r = rr[0]!
      if (new Set(rr.map((x) => x.k ?? 1)).size > 1) { es.conflitti.push({ cosa, codice: r.codice.trim(), regole: rr.map((x) => x.id) }); manca = 'conflitto'; continue }
      if (gia?.has(r.codice.trim())) { es.giaMisurati++; continue }
      const me = metodoPerElemento(m, r, rif)
      if (!me) { es.senzaValore++; manca ??= 'valore'; continue }
      const k = r.k ?? 1
      const g0 = `${r.codice.trim()}\u0000${me}\u0000${k}`
      const g = gruppi.get(g0) ?? { codice: r.codice.trim(), metodo: me, ...(k !== 1 ? { k } : {}), rifs: [] }
      g.rifs.push(rif); gruppi.set(g0, g)
      es.usate.add(r.id)
      dato = true
    }
    if (dato) es.assegnati++
    else if (escluso) es.esclusi++
    else if (manca) scoperto(manca)
  }

  for (const e of m.elementi) {
    if (o.filtro && !passaFiltro(e, o.filtro)) continue
    if (o.soloGuid && !o.soloGuid.has(e.guid)) continue
    for (const s of e.strati) {
      if (o.filtro?.materiale && s.materiale !== o.filtro.materiale) continue
      dai({ guid: e.guid, strato: s.chiave }, `${e.id} · ${s.materiale}`, vincitrici(R.materiale, normalizza(s.materiale), e))
    }
    const amb = ambitoElemento(e)
    const testo = testoElemento(e)
    if (amb === 'zona') {
      // ogni misura della zona ha la sua scelta: pavimento, soffitto e pareti non si escludono
      const perMisura = new Map<string, RegolaBim[]>()
      for (const r of R.zona) perMisura.set(r.metodo, [...(perMisura.get(r.metodo) ?? []), r])
      const vinte = [...perMisura.values()].flatMap((rr) => vincitrici(rr, testo, e))
      dai({ guid: e.guid }, e.id, vinte)
    } else {
      // gli elementi con strati e nessuna regola d'elemento non sono «senza regola»: li misurano gli strati
      const vinte = vincitrici(R[amb], testo, e)
      if (vinte.length || !e.strati.length) dai({ guid: e.guid }, e.id, vinte)
    }
  }
  es.gruppi = [...gruppi.values()].sort((a, b) => a.codice.localeCompare(b.codice, 'it', { numeric: true }))
  return es
}

/* ── Le EP mancanti ─────────────────────────────────────────────────────── */

/** Un gruppo di strati o elementi senza voce, con la regola che li prenderebbe (senza codice: da completare). */
export interface DaCompletare {
  /** La regola proposta: ambito, parole, classificazione e stato che li trovano; il codice è da scegliere. */
  regola: RegolaBim
  rifs: RifBim[]
  /** Quanti elementi diversi (gli strati di uno stesso muro contano uno). */
  elementi: number
  categorie: CategoriaBim[]
  piani: string[]
  /** Il motivo più frequente: nessuna regola, la quantità della regola manca, un conflitto. */
  motivo: MotivoScoperto
}

export const MANCA_CODICE = 'manca il codice dell\'articolo'

/** La misura proposta per un gruppo nuovo: solo un punto di partenza, si cambia nella regola. */
function misuraProposta(e: ElementoBim, amb: AmbitoRegola): string {
  if (amb === 'materiale') return 'strato-area'
  if (amb === 'zona') return 'pavimento'
  if (amb === 'struttura') return e.categoria === 'trave' || e.categoria === 'pilastro' ? 'volume' : SUPERFICIE_ELEMENTO
  return e.categoria === 'parapetto' ? 'lunghezza-pianta' : e.categoria === 'scala' ? 'pianta' : 'pezzi'
}

/**
 * LE EP MANCANTI IN GRUPPI, come la matrice «da Archicad» di Dedalo: gli
 * strati per materiale, gli elementi per tipo (struttura composta o oggetto),
 * classificazione e stato, le zone per classificazione. Per ogni gruppo la
 * regola che li trova tutti, da completare con il codice.
 */
export function daCompletare(m: ModelloBim, scoperti: Scoperto[], nuovoId: (i: number) => string = (i) => `rc${Date.now().toString(36)}${i}`): DaCompletare[] {
  const el = new Map(m.elementi.map((e) => [e.guid, e]))
  const gruppi = new Map<string, DaCompletare & { motivi: Map<MotivoScoperto, number>; guid: Set<string> }>()
  for (const sc of scoperti) {
    const e = el.get(sc.rif.guid); if (!e) continue
    const strato = sc.rif.strato ? e.strati.find((s) => s.chiave === sc.rif.strato) : undefined
    const amb: AmbitoRegola = strato ? 'materiale' : ambitoElemento(e)
    const cl = strato || amb === 'struttura' ? '' : e.classificazione?.[0] ?? ''
    const ripiego = PAROLE_CATEGORIA[e.categoria].split(' ')[0] ?? ''
    let parole = strato ? strato.materiale : amb === 'zona' ? (cl ? '' : ripiego) : (e.nome || parolaTipo(e.tipo) || ripiego)
    parole = parole.replace(/\|/g, ' ').trim()
    const base: RegolaBim = { id: '', ambito: amb, parole, codice: '', metodo: misuraProposta(e, amb), problema: MANCA_CODICE,
      ...(cl ? { classificazione: cl } : {}), ...(statoRegola(e.stato) ? { stato: statoRegola(e.stato) } : {}) }
    // la regola proposta deve trovare l'elemento: se il nome non basta (caratteri strani), il tipo
    if (!strato && !vincitrici([{ ...base, codice: 'X' }], testoElemento(e), e).length) base.parole = parolaTipo(e.tipo) || ripiego
    const k = JSON.stringify([base.ambito, normalizza(base.parole), base.classificazione ?? '', base.stato ?? ''])
    const g = gruppi.get(k) ?? { regola: base, rifs: [] as RifBim[], elementi: 0, categorie: [] as CategoriaBim[], piani: [] as string[], motivo: sc.motivo, motivi: new Map<MotivoScoperto, number>(), guid: new Set<string>() }
    g.rifs.push(sc.rif)
    g.guid.add(e.guid)
    if (!g.categorie.includes(e.categoria)) g.categorie.push(e.categoria)
    const piano = e.piano || SENZA_PIANO
    if (!g.piani.includes(piano)) g.piani.push(piano)
    g.motivi.set(sc.motivo, (g.motivi.get(sc.motivo) ?? 0) + 1)
    gruppi.set(k, g)
  }
  const ordine = [...pianiDi(m), SENZA_PIANO]
  const AMB: AmbitoRegola[] = ['materiale', 'struttura', 'elemento', 'zona']
  return [...gruppi.values()]
    .sort((a, b) => AMB.indexOf(a.regola.ambito) - AMB.indexOf(b.regola.ambito) || b.rifs.length - a.rifs.length || a.regola.parole.localeCompare(b.regola.parole, 'it'))
    .map(({ motivi, guid, ...g }, i) => ({
      ...g, regola: { ...g.regola, id: nuovoId(i) }, elementi: guid.size,
      piani: g.piani.sort((a, b) => ordine.indexOf(a) - ordine.indexOf(b)),
      motivo: [...motivi].sort((a, b) => b[1] - a[1])[0]![0],
    }))
}

/* ── La matrice di Dedalo ───────────────────────────────────────────────── */

/**
 * I metodi di misura di Dedalo → Quadra, con il fattore in più (lo sfrido).
 * Quelli senza equivalente (le misure «nette delle porte», le alzate…)
 * restano nella regola come problema, da scegliere a mano: niente stime.
 */
const METODI_DEDALO: Record<string, { metodo: string; per?: number } | string> = {
  Strato_Area_mq: { metodo: 'strato-area' }, Strato_Volume_mc: { metodo: 'strato-volume' },
  Elem_Lunghezza_m: { metodo: 'lunghezza' }, Elem_Altezza_m: { metodo: 'altezza' },
  Elem_Superficie_Esterna_mq: { metodo: SUPERFICIE_ELEMENTO }, Elem_Volume_Netto_mc: { metodo: 'volume' },
  Zone_Superficie_Calpestabile_mq: { metodo: 'pavimento' }, Zone_Superficie_Soffitto_mq: { metodo: 'soffitto' },
  Zone_Superficie_Pareti_mq: { metodo: 'pareti' }, Zone_Volume_mc: { metodo: 'volume' }, Zone_Altezza_m: { metodo: 'altezza' },
  Pezzo_nr: { metodo: 'pezzi' }, Roof_Perimetro_m: { metodo: 'perimetro' },
  Scavo_Trincea_mc: { metodo: 'lunghezza' }, Scavo_Splateamento_mc: { metodo: 'pianta' }, Scavo_Sfrido_mc: { metodo: 'volume', per: 1.2 },
  STAIR_AREA: { metodo: 'pianta' }, Scala_Pianta_mq: { metodo: 'pianta' }, Scala_Struttura_mc: { metodo: 'volume' }, Scala_Volume_Totale_mc: { metodo: 'volume' },
  Scala_Volume_Materiale_mc: { metodo: 'strato-volume' }, Parapetto_Volume_Materiale_mc: { metodo: 'strato-volume' },
  Parapetto_Lunghezza_Pianta_m: { metodo: 'lunghezza-pianta' }, Parapetto_Altezza_m: { metodo: 'altezza' },
  Parapetto_Superficie_Convenzionale_mq: { metodo: 'lunghezza-pianta*altezza' }, Parapetto_Peso_kg: { metodo: 'lunghezza' }, // il peso: lo sviluppo (3D) × i kg/m del fattore
  Scala_Lunghezza_Percorso_m: { metodo: 'scala-percorso' }, Scala_Alzate_mq: { metodo: 'scala-alzate' },
  Scala_Pedate_mq: { metodo: 'scala-pedate' }, Scala_Pedate_Alzate_mq: { metodo: 'scala-rivestimento' },
  Zone_Perimetro_Lordo_m: { metodo: 'perimetro' }, Zones_Perimetro_Netto_Porte_m: { metodo: 'perimetro-netto' }, Zone_Perimetro_Netto_Porte_m: { metodo: 'perimetro-netto' }, Zone_Pareti_Lorde_mq: { metodo: 'perimetro*altezza' },
  Zone_Rivestimento_Fascia_Lordo_mq: { metodo: 'perimetro' }, Zone_Volume_Strato_mc: { metodo: 'pavimento' }, Zone_Numero_Locali_nr: { metodo: 'pezzi' },
  Elem_Lunghezza_Netta_Porte_m: 'lunghezza netta delle porte',
  Zone_Superficie_Pareti_Netta_mq: 'pareti nette senza rivestimenti',
  Zone_Superficie_Pareti_Vuoto_Pieno_mq: 'pareti vuoto per pieno', Roof_Colmi_Compluvi_m: 'colmi più compluvi', CW_Montanti_Traversi_m: 'montanti e traversi della facciata',
  // erano proprietà espressione del modello di Dedalo (BIM_Scala_SuperficieRivestimento, BIM_Parapetto_Superficie): si sceglie la misura
  Scala_Rivestimento_mq: 'rivestimento della scala (scegli «Scala: pedate e alzate»)', Parapetto_Superficie_mq: 'superficie del parapetto (scegli «lunghezza in pianta × altezza»)',
  Zone_Area_Porte_mq: 'area delle porte della zona', Zone_Area_Finestre_mq: 'area delle finestre della zona',
  Zone_Pareti_Nette_Aperture_mq: 'pareti meno aperture', Zone_Rivestimento_Fascia_Netto_mq: 'fascia netta', Zone_Pareti_Sopra_Rivestimento_mq: 'pareti sopra il rivestimento',
}
/** Dal metodo di Quadra a quello di Dedalo, per riesportare (il primo che corrisponde, senza fattori in più). */
const DEDALO_DA_QUADRA = new Map<string, string>()
for (const [d, q] of Object.entries(METODI_DEDALO)) if (typeof q === 'object' && !q.per && !DEDALO_DA_QUADRA.has(q.metodo)) DEDALO_DA_QUADRA.set(q.metodo, d)

/** Le etichette delle misure delle zone di Dedalo (erano pseudo-strati): come parole chiave non dicono niente in Quadra. */
const PSEUDO_ZONA = new Set(['pavimentazione calpestabile', 'intradosso soffitto controsoffitto', 'tinteggiatura pareti totale grezza',
  'tinteggiatura pareti netta senza piastrelle', 'battiscopa perimetro netto', 'volume ambiente', 'altezza ambiente', 'voce di elemento struttura', 'voci zona', 'zona'])

/** Un numero scritto nella matrice («1.0», «1,0», «-2,0», «80»), o null. */
export function numeroMatrice(x: unknown): number | null {
  if (typeof x === 'number') return Number.isFinite(x) ? x : null
  const t = String(x ?? '').trim().replace(/\s/g, '')
  if (!t) return null
  if (!/^[-+]?\d+([.,]\d+)?$/.test(t)) return null
  return Number(t.replace(',', '.'))
}

const AMBITI_DEDALO: Record<string, AmbitoRegola> = { materiale: 'materiale', strato: 'materiale', struttura: 'struttura', elemento: 'elemento', zona: 'zona' }

/** Le colonne della matrice: intestazione di Dedalo → campo. */
const COLONNE: [keyof RigaMatrice, RegExp][] = [
  ['categoria', /^categoria/], ['classificazione', /^classificazione/], ['parole', /^keyword|^parol/], ['stato', /^stato/],
  ['codice', /^codice ?ep|^codice$/], ['wbs', /^wbs/], ['descrizioneWbs', /^descrizione wbs/], ['descrizione', /^descrizione sintetica|^descrizione ep|^descrizione$/],
  ['metodo', /^metodo/], ['fattore', /^fattore|^correttivo|^modificatore/], ['ambito', /^ambito/], ['note', /^note/],
]
interface RigaMatrice { categoria: string; classificazione: string; parole: string; stato: string; codice: string; wbs: string; descrizioneWbs: string; descrizione: string; metodo: string; fattore: unknown; ambito: string; note: string }

export interface EsitoMatrice {
  regole: RegolaBim[]
  /** Righe senza codice (segnaposti di Dedalo): non sono regole. */
  senzaCodice: number
  /** Righe uguali a una già letta. */
  doppie: number
  /** Righe che non si capiscono (ambito sconosciuto, né parole né classificazione). */
  scartate: { riga: number; motivo: string }[]
}

const chiaveRegola = (r: RegolaBim): string => [r.ambito, normalizza(r.parole), normalizza(r.classificazione), normalizza(r.stato), r.codice.trim().toUpperCase(), r.metodo, r.k ?? 1].join('\u0000')

/**
 * LA MATRICE DELLE REGOLE (foglio «Matrice_Regole» di Dedalo, o lo stesso
 * formato riesportato da Quadra) → regole. La prima riga sono le intestazioni.
 * `nuovoId` dà gli identificativi (nei test, prevedibili).
 */
export function regoleDaMatrice(righe: unknown[][], nuovoId: (i: number) => string = (i) => `rg${Date.now().toString(36)}${i}`): EsitoMatrice {
  const es: EsitoMatrice = { regole: [], senzaCodice: 0, doppie: 0, scartate: [] }
  const intest = (righe[0] ?? []).map((x) => normalizza(x))
  const pos = new Map<keyof RigaMatrice, number>()
  for (const [campo, re] of COLONNE) { const i = intest.findIndex((h) => re.test(h)); if (i >= 0 && ![...pos.values()].includes(i)) pos.set(campo, i) }
  if (!pos.has('codice') || !pos.has('metodo') || !(pos.has('parole') || pos.has('classificazione'))) {
    throw new Error('Non è una matrice delle regole: servono almeno le colonne «Codice EP», «Metodo Misura» e «Keyword» (o «Classificazione»)')
  }
  const visti = new Set<string>()
  righe.slice(1).forEach((x, i) => {
    const v = (c: keyof RigaMatrice): string => { const p = pos.get(c); return p === undefined ? '' : String(x?.[p] ?? '').trim() }
    const riga = i + 2
    if (!x || x.every((c) => String(c ?? '').trim() === '')) return
    const codice = v('codice')
    if (!codice) { es.senzaCodice++; return }
    const ambito = AMBITI_DEDALO[normalizza(v('ambito'))] ?? (normalizza(v('categoria')) === 'materiali' ? 'materiale' : null)
    if (!ambito) { es.scartate.push({ riga, motivo: `ambito «${v('ambito')}» sconosciuto` }); return }
    let parole = v('parole').split('|').map((p) => p.trim()).filter(Boolean)
    // le misure delle zone di Dedalo erano pseudo-strati: come parole chiave non servono più
    if (ambito === 'zona') parole = parole.filter((p) => !PSEUDO_ZONA.has(normalizza(p)))
    const classificazione = v('classificazione')
    if (!parole.length && !classificazione) { es.scartate.push({ riga, motivo: 'né parole chiave né classificazione' }); return }
    const md = v('metodo')
    const conv = METODI_DEDALO[md]
    let met = '', per = 1, problema: string | undefined
    if (typeof conv === 'object') { met = conv.metodo; per = conv.per ?? 1 }
    else if (typeof conv === 'string') problema = `misura di Dedalo senza equivalente in Quadra: ${conv} (${md})`
    else if (md === SUPERFICIE_ELEMENTO || metodo(md)) met = md
    else problema = md ? `metodo di misura sconosciuto: ${md}` : 'manca il metodo di misura'
    const f0 = v('fattore')
    const f = f0 === '' ? 1 : numeroMatrice(pos.has('fattore') ? x[pos.get('fattore')!] : 1)
    if (f === null || f === 0) problema ??= `il fattore «${f0}» non è un numero diverso da zero`
    const k = Number(((f ?? 1) * per).toPrecision(12))
    const orig = { ...(problema && md && !met ? { metodo: md } : {}), ...(f === null ? { fattore: f0 } : {}) }
    const r: RegolaBim = {
      id: nuovoId(es.regole.length), ambito, parole: parole.join(' | '), codice, metodo: met,
      ...(v('categoria') ? { gruppo: v('categoria') } : {}),
      ...(classificazione ? { classificazione } : {}), ...(statoRegola(v('stato')) ? { stato: statoRegola(v('stato')) } : {}),
      ...(k !== 1 && Number.isFinite(k) && k !== 0 ? { k } : {}),
      ...(v('descrizione') ? { descrizione: v('descrizione') } : {}), ...(v('wbs') ? { wbs: v('wbs') } : {}), ...(v('note') ? { note: v('note') } : {}),
      ...(problema ? { problema } : {}), ...(Object.keys(orig).length ? { origine: orig } : {}),
    }
    const kk = chiaveRegola(r)
    if (visti.has(kk)) { es.doppie++; return }
    visti.add(kk)
    es.regole.push(r)
  })
  return es
}

export const INTESTAZIONI_MATRICE = ['Categoria', 'Classificazione', 'Keyword Materiale / Elemento', 'Stato Ristrutturazione', 'Codice EP', 'WBS FVG', 'Descrizione WBS FVG', 'Descrizione sintetica EP', 'Metodo Misura', 'Fattore / H', 'Ambito', 'Note & Descrizione', 'Pacchetto']
const AMBITO_DEDALO: Record<AmbitoRegola, string> = { materiale: 'MATERIALE', struttura: 'STRUTTURA', elemento: 'ELEMENTO', zona: 'ZONA' }

/**
 * Le regole → le righe della matrice, nel formato di Dedalo (si rilegge qui
 * e in Dedalo). Un metodo di Quadra che Dedalo non ha si scrive col suo nome.
 */
export function matriceDaRegole(regole: RegolaBim[]): (string | number)[][] {
  return [INTESTAZIONI_MATRICE, ...regole.map((r) => [
    r.gruppo ?? (r.ambito === 'materiale' ? 'MATERIALI' : ''), r.classificazione ?? '', r.parole, (r.stato || 'TUTTI').toUpperCase(), r.codice, r.wbs ?? '', '',
    r.descrizione ?? '', r.metodo ? DEDALO_DA_QUADRA.get(r.metodo) ?? r.metodo : r.origine?.metodo ?? '',
    r.origine?.fattore ?? r.k ?? 1, AMBITO_DEDALO[r.ambito], r.note ?? '', '',
  ])]
}

/** L'etichetta del metodo di una regola. */
export function etichettaMetodo(id: string): string {
  if (!id) return '— da scegliere'
  if (id === SUPERFICIE_ELEMENTO) return "Superficie dell'elemento (secondo il tipo)"
  return metodo(id)?.etichetta ?? id
}
