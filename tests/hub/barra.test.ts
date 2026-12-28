import { describe, expect, it } from 'vitest'
import { MAX_VOCI, type SezioneBarra, conAperto, eCorta, inCorso, senzaAperto, vociFisse } from '../../src/hub/engine/barra'

/** La barra corta: che cosa si vede (engine/barra.ts). */
const fase = (id: string, docs: [string, boolean?][]): SezioneBarra => ({
  id, titolo: id.toUpperCase(), riga: { etichetta: id, fatti: docs.filter((d) => d[1]).length, conta: docs.length },
  nodi: [{ apre: { cosa: 'pagina', id: `fase:${id}` }, etichetta: 'Elenco' }, ...docs.map(([d, fatto]) => ({ apre: { cosa: 'pagina', id: d }, etichetta: d, fatto }))],
})
const molti = (n: number): SezioneBarra[] => Array.from({ length: n }, (_, i) => fase(`f${i}`, [[`a${i}`], [`b${i}`]]))

describe('la barra corta', () => {
  it('una fase è una voce, qualunque sia il suo elenco; quello che sta altrove non si conta', () => {
    const s = [...molti(3), { id: 'dati', titolo: 'DATI', nodi: [{ apre: { cosa: 'pagina', id: 'x' }, etichetta: 'x' }] }, { id: 'modelli', titolo: 'M', fuoriBarra: true, nodi: [{ apre: { cosa: 'pagina', id: 'm' }, etichetta: 'm' }] }]
    expect(vociFisse(s)).toBe(4)
    expect(eCorta(s)).toBe(true)
    expect(eCorta([s[3]!])).toBe(false)
  })
  it('aperti di recente: gli ultimi aperti non finiti, non quelli tolti dall\'elenco, cinque al massimo', () => {
    const s = [fase('f', [['a'], ['b', true], ['c'], ['d'], ['e'], ['g'], ['h']])]
    expect(inCorso(s, ['h', 'b', 'tolto', 'a', 'c', 'd', 'e', 'g']).map((x) => x.id)).toEqual(['h', 'a', 'c', 'd', 'e'])
    expect(inCorso(s, ['a'])[0]!.fase).toBe('f')
  })
  it('si ferma ai posti rimasti: mai più di dodici voci in tutto', () => {
    const aperti = ['a0', 'a1', 'a2', 'a3', 'a4']
    expect(inCorso(molti(10), aperti)).toHaveLength(MAX_VOCI - 10)
    expect(inCorso(molti(14), aperti)).toEqual([])
  })
  it('un documento nuovo va in cima; uno che si vede già non si sposta', () => {
    expect(conAperto(['a', 'b', 'c'], 'd', ['a', 'b'])).toEqual(['d', 'a', 'b', 'c'])
    expect(conAperto(['a', 'b', 'c'], 'b', ['a', 'b'])).toEqual(['a', 'b', 'c'])
    expect(conAperto(['a', 'b', 'c'], 'c', ['a', 'b'])).toEqual(['c', 'a', 'b'])
    expect(conAperto(Array.from({ length: 20 }, (_, i) => `x${i}`), 'n', [])).toHaveLength(20)
  })
  it('uno tolto con la ✕ esce, e torna in cima se si riapre', () => {
    expect(senzaAperto(['a', 'b', 'c'], 'b')).toEqual(['a', 'c'])
    expect(senzaAperto(['a'], 'x')).toEqual(['a'])
    expect(conAperto(senzaAperto(['a', 'b'], 'b'), 'b', ['a'])).toEqual(['b', 'a'])
  })
})
