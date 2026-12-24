/**
 * LA PARTENZA GUIDATA: dal tipo di intervento, le categorie di un computo e le lavorazioni che di
 * solito ci stanno. È una lista di cose a cui pensare, da spuntare: nel computo entrano solo le
 * categorie e, per ogni lavorazione scelta, una voce col titolo e basta. Niente quantità, unità,
 * codici o prezzi: quelli vengono dal prezzario e dalle misure. Modulo PURO.
 */
import type { Destinazione, Intervento, TipoIntervento } from '../lavoro/intervento'
import { aggiungiArticolo, aggiungiVoce, cambiaStruttura, modificaVoce, revisione, type Lavoro } from '../lavoro/modello'
import { stesso } from './lavori-studio'

export interface GruppoPartenza { categoria: string; lavorazioni: string[] }
export interface Partenza {
  id: string
  nome: string
  /** Quando la si propone, dai dati dell'intervento. */
  tipi: TipoIntervento[]
  destinazioni?: Destinazione[]
  gruppi: GruppoPartenza[]
}

const g = (categoria: string, ...lavorazioni: string[]): GruppoPartenza => ({ categoria, lavorazioni })
const CANTIERE = g('Allestimento del cantiere', 'Recinzione di cantiere', 'Ponteggi', 'Cartello di cantiere')
const SICUREZZA = g('Costi della sicurezza', 'Apprestamenti previsti dal PSC', 'Dispositivi e segnaletica di sicurezza', 'Riunioni di coordinamento')
const ELETTRICO = g('Impianto elettrico', 'Quadro elettrico', 'Punti luce', 'Punti presa', 'Impianto di terra', 'Assistenze murarie agli impianti')
const IDRICO = g('Impianto idrico-sanitario', 'Tubazioni di adduzione', 'Scarichi', 'Apparecchi sanitari e rubinetteria')
const TERMICO = g('Impianto di climatizzazione', 'Generatore di calore o pompa di calore', 'Distribuzione', 'Terminali di emissione', 'Regolazione')
const FINITURE = g('Finiture', 'Massetti', 'Pavimenti', 'Rivestimenti', 'Battiscopa', 'Intonaci interni', 'Tinteggiature interne')
const SERRAMENTI = g('Serramenti', 'Serramenti esterni', 'Porte interne', 'Davanzali e soglie')
const STRUTTURE = g('Strutture', 'Magrone di fondazione', 'Calcestruzzo per fondazioni', 'Calcestruzzo per elevazioni', 'Casseri', 'Acciaio per cemento armato', 'Solai')
const COPERTURA = g('Copertura', 'Struttura del tetto', 'Isolamento della copertura', 'Impermeabilizzazione', 'Manto di copertura', 'Lattonerie', 'Linea vita')
const SCAVI = g('Scavi e movimenti di terra', 'Scavo di sbancamento', 'Scavo a sezione obbligata', 'Rinterri', 'Trasporto e conferimento del terreno')

export const PARTENZE: readonly Partenza[] = [
  { id: 'nuovo-edificio', nome: 'Nuovo edificio', tipi: ['nuova-costruzione'], gruppi: [
    CANTIERE, SCAVI, STRUTTURE, g('Murature e tamponamenti', 'Murature perimetrali', 'Tramezzi', 'Isolamento delle pareti', 'Intonaci esterni', 'Tinteggiature esterne'),
    COPERTURA, FINITURE, SERRAMENTI, IDRICO, TERMICO, ELETTRICO, g('Sistemazioni esterne', 'Allacciamenti alle reti', 'Pavimentazioni esterne', 'Recinzioni e cancelli', 'Stesa di terreno vegetale'), SICUREZZA] },
  { id: 'demolizione-ricostruzione', nome: 'Demolizione e ricostruzione', tipi: ['demolizione-ricostruzione'], gruppi: [
    CANTIERE, g('Demolizioni', 'Bonifica dei materiali pericolosi', 'Demolizione del fabbricato', 'Trasporto e conferimento delle macerie'), SCAVI, STRUTTURE,
    g('Murature e tamponamenti', 'Murature perimetrali', 'Tramezzi', 'Isolamento delle pareti', 'Intonaci esterni', 'Tinteggiature esterne'), COPERTURA, FINITURE, SERRAMENTI, IDRICO, TERMICO, ELETTRICO, SICUREZZA] },
  { id: 'ristrutturazione', nome: 'Ristrutturazione interna', tipi: ['ristrutturazione', 'manutenzione-straordinaria'], gruppi: [
    g('Demolizioni e rimozioni', 'Demolizione di tramezzi', 'Rimozione di pavimenti e rivestimenti', 'Rimozione di sanitari e impianti', 'Rimozione di serramenti', 'Trasporto e conferimento delle macerie'),
    g('Opere murarie', 'Tramezzi', 'Cerchiature e architravi', 'Contropareti', 'Controsoffitti', 'Assistenze murarie agli impianti'), FINITURE, SERRAMENTI, IDRICO, TERMICO,
    g('Impianto elettrico', 'Quadro elettrico', 'Punti luce', 'Punti presa', 'Impianto di terra'), SICUREZZA] },
  { id: 'facciate-copertura', nome: 'Facciate e copertura', tipi: ['manutenzione-ordinaria', 'manutenzione-straordinaria'], gruppi: [
    CANTIERE, g('Facciate', 'Rimozione dell\'intonaco ammalorato', 'Ripristino del calcestruzzo', 'Intonaci esterni', 'Isolamento a cappotto', 'Tinteggiature esterne', 'Davanzali e soglie'),
    g('Copertura', 'Rimozione del manto di copertura', 'Isolamento della copertura', 'Impermeabilizzazione', 'Manto di copertura', 'Lattonerie', 'Linea vita'),
    g('Trasporti e smaltimenti', 'Trasporto e conferimento delle macerie'), SICUREZZA] },
  { id: 'energia', nome: 'Efficientamento energetico', tipi: ['ristrutturazione', 'manutenzione-straordinaria'], gruppi: [
    CANTIERE, g('Involucro', 'Isolamento a cappotto', 'Isolamento della copertura', 'Isolamento del solaio verso locali non riscaldati', 'Tinteggiature esterne', 'Lattonerie', 'Davanzali e soglie'),
    g('Serramenti', 'Rimozione di serramenti', 'Serramenti esterni', 'Schermature solari'), TERMICO, g('Fonti rinnovabili', 'Impianto fotovoltaico', 'Accumulo'), g('Trasporti e smaltimenti', 'Trasporto e conferimento delle macerie'), SICUREZZA] },
  { id: 'restauro', nome: 'Restauro e risanamento', tipi: ['restauro'], gruppi: [
    CANTIERE, g('Indagini e rimozioni', 'Saggi e indagini preliminari', 'Rimozione di superfetazioni', 'Trasporto e conferimento delle macerie'),
    g('Consolidamenti', 'Consolidamento delle murature', 'Consolidamento dei solai in legno', 'Catene e tiranti'),
    g('Superfici', 'Pulitura delle superfici in pietra', 'Risanamento dall\'umidità', 'Intonaci a base di calce', 'Tinteggiature a calce'),
    g('Copertura', 'Revisione dell\'orditura in legno', 'Manto di copertura con recupero dei coppi', 'Lattonerie'), FINITURE, g('Serramenti', 'Restauro di serramenti in legno', 'Serramenti nuovi in legno'), SICUREZZA] },
  { id: 'strada', nome: 'Strada, marciapiede o percorso ciclabile', tipi: ['adeguamento', 'urbanizzazione', 'manutenzione-straordinaria', 'manutenzione-ordinaria', 'nuova-costruzione'], destinazioni: ['stradale'], gruppi: [
    g('Demolizioni e scavi', 'Taglio della pavimentazione', 'Fresatura', 'Scavo di sbancamento', 'Trasporto e conferimento dei materiali'),
    g('Sovrastruttura', 'Fondazione stradale', 'Strato di base', 'Strato di collegamento (binder)', 'Strato di usura', 'Cordoli', 'Pavimentazione del marciapiede'),
    g('Acque meteoriche', 'Tubazioni di scarico', 'Caditoie', 'Pozzetti', 'Messa in quota dei chiusini'), g('Illuminazione', 'Cavidotti', 'Plinti', 'Pali e apparecchi illuminanti'),
    g('Segnaletica e arredo', 'Segnaletica orizzontale', 'Segnaletica verticale', 'Barriere e parapetti'), g('Costi della sicurezza', 'Segnaletica temporanea e deviazioni del traffico', 'Recinzione di cantiere', 'Apprestamenti previsti dal PSC')] },
  { id: 'reti', nome: 'Acquedotto, fognatura e altre reti', tipi: ['adeguamento', 'urbanizzazione', 'manutenzione-straordinaria', 'nuova-costruzione'], destinazioni: ['idraulica-reti'], gruppi: [
    g('Scavi', 'Taglio della pavimentazione', 'Scavo a sezione obbligata', 'Armatura degli scavi', 'Aggottamento delle acque', 'Rinterri', 'Trasporto e conferimento del terreno'),
    g('Condotte', 'Letto di posa e rinfianco', 'Tubazioni', 'Pezzi speciali e valvole', 'Nastro di segnalazione', 'Prove di tenuta'), g('Manufatti', 'Pozzetti di ispezione', 'Chiusini', 'Allacciamenti alle utenze'),
    g('Ripristini', 'Fondazione stradale', 'Strato di collegamento (binder)', 'Strato di usura', 'Segnaletica orizzontale'), SICUREZZA] },
  { id: 'verde', nome: 'Parco, giardino o spazio pubblico', tipi: ['urbanizzazione', 'manutenzione-straordinaria', 'nuova-costruzione'], destinazioni: ['verde-pubblico'], gruppi: [
    g('Preparazione', 'Scavo di sbancamento', 'Demolizione di manufatti esistenti', 'Trasporto e conferimento dei materiali'), g('Percorsi', 'Fondazione dei percorsi', 'Pavimentazione dei percorsi', 'Cordoli'),
    g('Verde', 'Stesa di terreno vegetale', 'Alberi', 'Arbusti e siepi', 'Semina di prato', 'Impianto di irrigazione', 'Manutenzione fino all\'attecchimento'),
    g('Arredo', 'Panchine e cestini', 'Giochi e pavimentazione antitrauma', 'Recinzioni e cancelli'), g('Illuminazione', 'Cavidotti', 'Plinti', 'Pali e apparecchi illuminanti'), SICUREZZA] },
  { id: 'impianti', nome: 'Solo impianti', tipi: ['adeguamento', 'manutenzione-straordinaria', 'manutenzione-ordinaria'], gruppi: [
    g('Rimozioni', 'Rimozione di impianti esistenti', 'Trasporto e conferimento dei materiali'), IDRICO, TERMICO, ELETTRICO, g('Ripristini', 'Chiusura di tracce', 'Tinteggiature interne'), SICUREZZA] },
]

/** Le partenze, prima quelle che corrispondono all'intervento scritto nei dati del lavoro. */
export function partenzePer(i: Pick<Intervento, 'tipi' | 'destinazioni'>): { partenza: Partenza; propria: boolean }[] {
  const punti = (p: Partenza): number => {
    const opera = p.destinazioni ? (p.destinazioni.some((d) => i.destinazioni.includes(d)) ? 4 : i.destinazioni.length ? -4 : -1) : i.destinazioni.length && i.destinazioni.every((d) => ['stradale', 'idraulica-reti', 'verde-pubblico'].includes(d)) ? -4 : 0
    return opera + (p.tipi.some((t) => i.tipi.includes(t)) ? 2 : 0)
  }
  return PARTENZE.map((partenza, n) => ({ partenza, n, k: punti(partenza) })).sort((a, b) => b.k - a.k || a.n - b.n).map((x) => ({ partenza: x.partenza, propria: x.k >= 2 }))
}

export interface SceltaPartenza { categoria: string; lavorazioni: string[] }
/**
 * Le categorie scelte entrano nella struttura, e ogni lavorazione diventa una voce col solo titolo,
 * nella sua categoria. Quello che il computo ha già non si ripete. `wbs`: un nodo WBS per categoria.
 */
export function applicaPartenza(l: Lavoro, revId: string, scelte: readonly SceltaPartenza[], o: { wbs?: boolean } = {}): { lavoro: Lavoro; voci: string[]; categorie: number } {
  const prese = scelte.filter((s) => s.categoria.trim()), voci: string[] = []
  let categorie = 0
  const nodo = new Map<string, string>()
  let x = cambiaStruttura(l, revId, (k) => {
    const usate = new Set([...k.s.dichiarate, ...Object.values(k.categoria)])
    for (const s of prese) if (!usate.has(s.categoria)) { k.s.dichiarate.push(s.categoria); categorie++ }
    if (o.wbs) for (const s of prese) {
      let c = Object.entries(k.s.wbsNodi).find(([, d]) => d === s.categoria)?.[0]
      if (!c) { let n = 1; do { c = String(n++).padStart(2, '0') } while (c in k.s.wbsNodi || Object.values(k.wbs).includes(c)); k.s.wbsNodi[c] = s.categoria }
      nodo.set(s.categoria, c)
    }
  })
  for (const s of prese) for (const nome of s.lavorazioni) {
    const r = revisione(x, revId), gia = r.articoli.find((a) => stesso(a, { codice: '', descrizione: nome }))
    if (gia && r.voci.some((v) => v.articolo === gia.id && v.categoria === s.categoria)) continue
    // la stessa lavorazione in due categorie è un articolo solo, con due voci
    const a = gia ? { lavoro: x, id: gia.id } : aggiungiArticolo(x, revId, { codice: '', descrizione: nome, um: '', prezzo: null, origine: 'manuale' })
    const v = aggiungiVoce(a.lavoro, revId, { articolo: a.id, categoria: s.categoria })
    x = nodo.has(s.categoria) ? modificaVoce(v.lavoro, revId, v.id, { wbs: nodo.get(s.categoria) }) : v.lavoro
    voci.push(v.id)
  }
  return { lavoro: x, voci, categorie }
}
