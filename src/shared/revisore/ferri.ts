/**
 * LE REGOLE DEL FERRO: diametri che non esistono, righe senza peso, pesi che non sono quelli del
 * diametro. Valgono per le voci segnate «voce del ferro», nel computo e nell'ultimo SAL. Modulo PURO.
 */
import { difettiFerri, nomeFerro, pesoDi, type Ferro } from '../compositore/ferri'
import type { MisurazioneRiga } from '../compositore/misurazioni'
import type { Trovato } from '../lavoro/controlli'
import { type Taratura, accesa, parametro } from './regole'
import { REGISTRO_LAVORO } from './regole-lavoro'

const num = (n: number, d = 3): string => n.toLocaleString('it-IT', { maximumFractionDigits: d })
const um = (f: Ferro): string => (f.maglia ? 'kg/m²' : 'kg/m')
const righe = (ii: number[]): string => `${ii.length === 1 ? 'riga' : 'righe'} ${ii.slice(0, 5).map((i) => i + 1).join(', ')}${ii.length > 5 ? '…' : ''}`
const elenco = (xx: string[]): string => `${xx.slice(0, 4).join('; ')}${xx.length > 4 ? `; e altre ${xx.length - 4}` : ''}`

/** `chi`: come si chiama la voce nel testo («rev.00, D.01», «SAL n. 1: D.01»). */
export function controlliFerri(voce: string, chi: string, misure: MisurazioneRiga[], dove: Pick<Trovato, 'dove' | 'area'>, t?: Taratura): Trovato[] {
  const regola = (id: string) => REGISTRO_LAVORO.get(id)!
  const x = difettiFerri(misure, parametro(regola('computo.ferro-peso'), 'scarto', t))
  const trovato = (id: string, rr: { riga: number }[], cella: 'h' | undefined, dati: string, testo: string): Trovato[] => (!rr.length || !accesa(regola(id), t) ? [] : [{
    regola: id, livello: regola(id).livello, ...dove, che: voce, dati, testo: `${chi}: ${testo}`, posti: rr.map((y) => ({ voce, riga: y.riga, ...(cella ? { cella } : {}) })),
  }])
  return [
    ...trovato('computo.ferro-diametro', x.fuoriMisura, undefined, x.fuoriMisura.map((y) => `${y.riga} ${y.diametro}`).join('|'),
      `${elenco(x.fuoriMisura.map((y) => `riga ${y.riga + 1}, ${nomeFerro(y.ferro)}`))}. ${[...(x.fuoriMisura.some((y) => !y.ferro.maglia) ? ['Le barre per cemento armato vanno da 5 a 40 mm.'] : []), ...(x.fuoriMisura.some((y) => y.ferro.maglia) ? ['I fili delle reti vanno da 5 a 16 mm.'] : [])].join(' ')}`),
    ...trovato('computo.ferro-senza-peso', x.senzaPeso, 'h', x.senzaPeso.map((y) => `${y.riga} ${y.diametro}`).join('|'),
      `${righe(x.senzaPeso.map((y) => y.riga))} senza il peso ${x.senzaPeso.every((y) => y.ferro.maglia) ? 'al m². I m²' : 'al metro. I metri'} contano come chili.`),
    ...trovato('computo.ferro-peso', x.pesoDiverso, 'h', x.pesoDiverso.map((y) => `${y.riga} ${y.diametro} ${y.peso}`).join('|'),
      `${elenco(x.pesoDiverso.map((y) => `riga ${y.riga + 1}, ${nomeFerro(y.ferro)} a ${num(y.peso)} ${um(y.ferro)} invece di ${num(pesoDi(y.ferro))}`))}.`),
  ]
}
