/**
 * LE LAVORAZIONI COLLEGATE: chi scava di solito porta via la terra, chi getta mette i casseri.
 * Sono DOMANDE, mai errori: la risposta può essere «è compreso» o «qui non serve», e si chiude
 * con una nota. La tabella è un file di dati (lavorazioni-collegate.json); lo studio può averne
 * una sua (`leggiCollegate`), nello stesso formato. Modulo PURO.
 *
 * Una riga: `se` una voce ha nel titolo una di queste parole (dal loro inizio: «scav»), nessuna di
 * `non`, e una di queste unità (`um`, vuoto = tutte), allora nel computo ci si aspetta una voce che
 * parli di una delle parole di `cerca`, anche solo nella descrizione estesa della voce stessa.
 */
import type { Trovato } from '../lavoro/controlli'
import { unita } from '../lavoro/controllo-prezzario'
import { sigla, type Voce } from '../lavoro/modello'
import { frase, contiene, testoDi } from './testo'
import type { ContestoComputo } from './computo'
import TABELLA from './lavorazioni-collegate.json'

export interface Collegata { id: string; se: string[]; non: string[]; um: string[]; cerca: string[]; domanda: string }

/** Legge una tabella, dicendo quale riga non va: niente si scarta in silenzio. */
export function leggiCollegate(x: unknown): Collegata[] {
  if (!Array.isArray(x)) throw new Error('La tabella delle lavorazioni collegate è un elenco di righe')
  const visti = new Set<string>()
  return x.map((r: unknown, i) => {
    const o = (r ?? {}) as Record<string, unknown>, dove = `Lavorazioni collegate, riga ${i + 1}`
    const testo = (k: string): string => { const v = o[k]; if (typeof v !== 'string' || !v.trim()) throw new Error(`${dove}: manca «${k}»`); return v.trim() }
    // le parole si confrontano come quelle delle voci: minuscole e senza accenti
    const elenco = (k: string, serve: boolean): string[] => {
      const v = o[k] ?? []
      if (!Array.isArray(v) || v.some((y) => typeof y !== 'string')) throw new Error(`${dove}: «${k}» è un elenco di parole`)
      const pp = (v as string[]).map((y) => (k === 'um' ? unita(y) : frase(y).trim())).filter(Boolean)
      if (serve && !pp.length) throw new Error(`${dove}: «${k}» è vuoto`)
      return pp
    }
    const id = testo('id'); if (visti.has(id)) throw new Error(`${dove}: «${id}» c'è già`)
    visti.add(id)
    return { id, se: elenco('se', true), non: elenco('non', false), um: elenco('um', false), cerca: elenco('cerca', true), domanda: testo('domanda') }
  })
}
export const COLLEGATE: readonly Collegata[] = leggiCollegate(TABELLA)

export function controlliCollegate(c: ContestoComputo, tabella: readonly Collegata[] = COLLEGATE): Trovato[] {
  const vv = c.r.voci.flatMap((v): { v: Voce; um: string; titolo: string; tutto: string }[] => { const a = c.articoli.get(v.articolo); if (!a) return []; const t = testoDi(a); return [{ v, um: unita(a.um), titolo: t.titolo, tutto: t.tutto }] })
  // un articolo si guarda una volta, anche se ha cento voci
  const diversi = [...new Map(vv.map((x) => [x.v.articolo, x])).values()], out: Trovato[] = []
  for (const k of tabella) {
    const chi = new Set(diversi.filter((x) => (!k.um.length || k.um.includes(x.um)) && contiene(x.titolo, k.se) && !contiene(x.titolo, k.non)).map((x) => x.v.articolo))
    if (!chi.size || diversi.some((x) => contiene(x.tutto, k.cerca))) continue
    const sue = vv.filter((x) => chi.has(x.v.articolo)), codici = [...new Set(sue.map((x) => c.articoli.get(x.v.articolo)!.codice))]
    out.push({ regola: 'computo.lavorazione-collegata', livello: 'nota', area: 'computo', dove: c.r.id, che: k.id, dati: codici.join(' '), posti: sue.map((x) => ({ voce: x.v.id })),
      testo: `${sigla(c.r.numero)}, ${codici.slice(0, 3).join(', ')}${codici.length > 3 ? '…' : ''}: ${k.domanda.charAt(0).toLowerCase()}${k.domanda.slice(1)}` })
  }
  return out
}
