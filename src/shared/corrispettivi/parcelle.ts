/**
 * LE PARCELLE, da sole: che cosa sono e che cosa ci si fa, senza sapere niente di computi e
 * revisioni. Da dove viene il valore di un'opera lo dice chi le tiene, con una funzione (`Valuta`):
 * con un computo il valore può venire da una revisione, se no è scritto (shared/lavoro/parcelle.ts).
 *
 * PURO: niente DOM.
 */
import { type Corrispettivi, type EsitoCorr, type FonteValore, type OperaCorr, calcolaCorrispettivi } from './calcolo'
import { type Ctu, ctuValida, esitoCtuDi, nuovaCtu } from './ctu'
import { type Privata, comeOpera, esitoPrivata, nuovaPrivata, privataValida } from './privata'

export type MotivoParcella = 'gara' | 'aggiudicata' | 'progetto' | 'perizia' | 'altro' | 'privato' | 'ctu'

export const MOTIVI_PARCELLA: { id: MotivoParcella; etichetta: string; nota: string }[] = [
  { id: 'gara', etichetta: 'Incarico — a base di gara', nota: 'stimata dal RUP su un calcolo sommario dei lavori: i valori si scrivono a mano' },
  { id: 'aggiudicata', etichetta: 'Incarico — aggiudicato', nota: 'quella a base di gara con il ribasso offerto (lo sconto)' },
  { id: 'progetto', etichetta: 'Ricalcolo sul progetto', nota: 'sul computo di una fase, quando il progetto cambia sensibilmente' },
  { id: 'perizia', etichetta: 'Perizia di variante', nota: 'sulla differenza fra la perizia e il contratto (o la perizia prima)' },
  { id: 'altro', etichetta: 'Altro', nota: 'una prestazione a parte: collaudo, una relazione, un incarico aggiuntivo' },
]
export const nomeMotivo = (m: MotivoParcella): string => (m === 'privato' ? 'Incarico privato' : m === 'ctu' ? 'Consulenza d\'ufficio (CTU)' : MOTIVI_PARCELLA.find((x) => x.id === m)?.etichetta ?? m)

export interface Parcella extends Corrispettivi {
  id: string
  nome: string
  motivo: MotivoParcella
  data?: string
  /** Un incarico privato: il compenso è quello pattuito, riga per riga, e le opere di sopra non contano. */
  privata?: Privata
  /** Una consulenza d'ufficio: il compenso è quello delle tabelle del giudice, e le opere non contano. */
  ctu?: Ctu
  /** Definita: i valori delle opere congelati (anche quelli per prestazione), e la data. Si riapre a mano. */
  definita?: { il: string; valori: Record<string, number>; valoriPer?: Record<string, Record<string, number>> }
}

/** Il valore di un'opera, con la spiegazione per chi lo legge. */
export interface ValoreOpera { valore: number; spiega: string; avviso?: string; valoriPer?: Record<string, number> }
export type Valuta = (o: OperaCorr) => ValoreOpera

/** I corrispettivi della parcella con il valore di ogni opera risolto (congelato, se è definita). */
export function risolvi(p: Parcella, valuta: Valuta): Corrispettivi & Pick<Parcella, 'privata'> & { spiega: Record<string, string> } {
  const spiega: Record<string, string> = {}
  const opere = p.opere.map((o) => {
    if (p.definita && p.definita.valori[o.id] != null) {
      spiega[o.id] = `${o.fonte && o.fonte.da !== 'mano' ? valuta(o).spiega : 'scritto a mano'} · definito il ${p.definita.il}`
      const vp = p.definita.valoriPer?.[o.id]
      return { ...o, valore: p.definita.valori[o.id], ...(vp ? { valoriPer: vp } : {}) }
    }
    const v = valuta(o)
    spiega[o.id] = v.spiega
    return { ...o, valore: v.valore, ...(v.valoriPer ? { valoriPer: v.valoriPer } : {}) }
  })
  const privata = p.privata && { ...p.privata, righe: p.privata.righe.map((r) => (r.modo === 'percentuale' ? { ...r, base: p.definita?.valori[r.id] ?? valuta(comeOpera(r)).valore } : r)) }
  return { ...p, opere, spiega, ...(privata ? { privata } : {}) }
}

/** Il calcolo di una parcella, con gli avvisi delle fonti. */
export function esitoDi(p: Parcella, valuta: Valuta): EsitoCorr {
  if (p.privata) return esitoPrivata(p, valuta)
  if (p.ctu) return esitoCtuDi(p)
  const e = calcolaCorrispettivi(risolvi(p, valuta))
  if (!p.definita) {
    for (const o of p.opere) {
      const a = valuta(o).avviso
      if (a) { e.avvisi.unshift(`${o.idOpera}: ${a}`); const x = e.opere.find((y) => y.id === o.id); if (x) x.avviso = a }
    }
  }
  return e
}

export interface NuovaParcella { motivo: MotivoParcella; nome?: string; data?: string }

/** Una parcella nuova, con una prima opera il cui valore viene da `fonte`. */
export function creaParcella(id: string, o: NuovaParcella, fonte: FonteValore = { da: 'mano' }): Parcella {
  return { opere: [{ id: 'op1', idOpera: 'E.20', valore: null, fonte }], prestazioni: [], cassaPct: 4, ivaPct: 22, ...(o.motivo === 'privato' ? { privata: nuovaPrivata() } : o.motivo === 'ctu' ? { ctu: nuovaCtu() } : {}), ...testa(id, o) }
}
/** La copia di una parcella; quella di una definita parte dai suoi valori, scritti. */
export function copiaParcella(id: string, src: Parcella, o: NuovaParcella): Parcella {
  const { id: _i, nome: _n, motivo: _m, data: _d, definita, ...resto } = src
  const base = JSON.parse(JSON.stringify(resto)) as Corrispettivi
  if (definita) base.opere = base.opere.map((x) => (definita.valori[x.id] != null && (!x.fonte || x.fonte.da === 'mano') ? { ...x, valore: definita.valori[x.id] } : x))
  const pr = (base as Parcella).privata
  if (definita && pr) pr.righe = pr.righe.map((x) => (definita.valori[x.id] != null && (!x.fonte || x.fonte.da === 'mano') ? { ...x, base: definita.valori[x.id] } : x))
  return { ...base, ...testa(id, o) }
}
const testa = (id: string, o: NuovaParcella): Pick<Parcella, 'id' | 'nome' | 'motivo' | 'data'> =>
  ({ id, nome: o.nome?.trim() || nomeMotivo(o.motivo), motivo: o.motivo, ...(o.data ? { data: o.data } : {}) })

function trova(pp: Parcella[], id: string): Parcella {
  const p = pp.find((x) => x.id === id)
  if (!p) throw new Error(`Parcella inesistente: ${id}`)
  return p
}
/** Cambia una parcella. Una definita si cambia solo nel nome, nel motivo e nella data. */
export function impostaIn(pp: Parcella[], id: string, patch: Partial<Omit<Parcella, 'id' | 'definita'>>): Parcella[] {
  if (trova(pp, id).definita && Object.keys(patch).some((k) => !['nome', 'motivo', 'data'].includes(k))) throw new Error('La parcella è definita: riaprila per cambiarla')
  return pp.map((x) => (x.id === id ? { ...x, ...patch } : x))
}
/** Definisce una parcella: i valori delle opere di oggi restano quelli. */
export function definisciIn(pp: Parcella[], id: string, data: string, valuta: Valuta): Parcella[] {
  const p = trova(pp, id)
  const vv = (p.ctu ? [] : p.privata ? p.privata.righe.filter((r) => r.modo === 'percentuale').map(comeOpera) : p.opere).map((o) => [o.id, valuta(o)] as const)
  const valori = Object.fromEntries(vv.map(([k, v]) => [k, v.valore]))
  const valoriPer = Object.fromEntries(vv.filter(([, v]) => v.valoriPer).map(([k, v]) => [k, v.valoriPer!]))
  return pp.map((x) => (x.id === id ? { ...x, definita: { il: data, valori, ...(Object.keys(valoriPer).length ? { valoriPer } : {}) } } : x))
}
export const riapriIn = (pp: Parcella[], id: string): Parcella[] => pp.map((x) => { if (x.id !== id) return x; const { definita: _d, ...resto } = x; return resto })

const eOggetto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
/** Un oggetto arrivato da fuori (il bus) ha la forma di una parcella? */
export const parcellaValida = (p: unknown): p is Parcella => eOggetto(p) && typeof p.id === 'string' && !!p.id && typeof p.nome === 'string'
  && (p.motivo === 'privato' ? privataValida(p.privata) && p.ctu === undefined : p.motivo === 'ctu' ? ctuValida(p.ctu) && p.privata === undefined : p.privata === undefined && p.ctu === undefined && MOTIVI_PARCELLA.some((m) => m.id === p.motivo)) && Array.isArray(p.prestazioni) && p.prestazioni.every((x) => eOggetto(x) && typeof x.codice === 'string')
  && Array.isArray(p.opere) && p.opere.length > 0 && p.opere.every((o) => eOggetto(o) && typeof o.id === 'string' && typeof o.idOpera === 'string')
