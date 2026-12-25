/**
 * LE PARCELLE FISSATE: importi, stampa e pagina di sei parcelle di fantasia, com'erano prima di
 * portare i corrispettivi fuori da Lavoro. Spostare il codice non deve cambiare un centesimo né una
 * riga: se un valore qui cambia, si capisce perché prima di aggiornarlo.
 */
import { describe, expect, it } from 'vitest'
import { PRESTAZIONI_TIPICHE, type Corrispettivi } from '../../src/shared/corrispettivi/calcolo'
import { type Lavoro, type Parcella, esitoParcella, nuovoLavoro } from '../../src/shared/lavoro'
import { corrispettiviHTML, paginaCorrispettivi } from '../../src/shared/lavoro/parcelle-pagina'

const pr = (...gruppi: string[]): Corrispettivi['prestazioni'] => gruppi.flatMap((g) => PRESTAZIONI_TIPICHE[g]).map((codice) => ({ codice }))
const parcella = (id: string, x: Partial<Parcella>): Parcella => ({
  id, nome: `Parcella ${id}`, motivo: 'gara', data: '2026-12-24', cassaPct: 4, ivaPct: 22,
  opere: [{ id: 'op1', idOpera: 'E.20', valore: 850000, fonte: { da: 'mano' } }], prestazioni: pr('pfte', 'esecutivo'), ...x,
})
const PARCELLE: Parcella[] = [
  parcella('semplice', {}),
  parcella('piu-opere', {
    opere: [{ id: 'op1', idOpera: 'E.20', valore: 1234567.89 }, { id: 'op2', idOpera: 'S.03', valore: 456789.01 }, { id: 'op3', idOpera: 'IA.02', valore: 98765.43, gManuale: 0.9 }],
    prestazioni: [...pr('pfte', 'esecutivo', 'dl'), { codice: 'QcI.12', opere: ['op1', 'op2'] }], scontoPct: 17.35,
  }),
  parcella('integrato-bim', { appaltoIntegrato: true, bim: true, prestazioni: [...pr('pfte', 'esecutivo'), { codice: 'QbII.08' }] }),
  parcella('piccola', { opere: [{ id: 'op1', idOpera: 'E.05', valore: 12000 }], prestazioni: [...pr('dl'), { codice: 'QcI.09', qManuale: 0.06 }], spesePct: 12.5 }),
  parcella('a-mano', { importoManuale: 42000.55, scontoPct: 10, cassaPct: 5 }),
  parcella('definita', { definita: { il: '2026-12-01', valori: { op1: 777777.77 } } }),
]
/** Senza gli stili e senza le tendine della Tavola Z-1 (lunghe, sempre uguali): resta quello che si legge. */
const snella = (h: string): string => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<optgroup[\s\S]*?<\/optgroup>/g, (g) => (/selected/.test(g) ? `[${/value="([^"]*)" selected/.exec(g)?.[1]}]` : ''))
const lavoro = (): Lavoro => ({ ...nuovoLavoro(), dati: { oggetto: 'Scuola di prova', committente: 'Comune di Prova', comune: 'Prova' }, parcelle: JSON.parse(JSON.stringify(PARCELLE)) as Parcella[] })

describe('le parcelle fissate non cambiano', () => {
  it.each([
    // id, opere, compenso, bim, spese, sconto, totale
    ['semplice', 850000, 50922.31, 0, 12730.58, 0, 63652.89],
    ['piu-opere', 1790122.33, 187500.43, 0, 45949.18, 40503.51, 192946.1],
    ['integrato-bim', 850000, 50922.33, 5092.23, 14003.64, 0, 70018.2],
    ['piccola', 12000, 716.42, 0, 89.55, 0, 805.97],
    ['a-mano', 850000, 50922.31, 0, 12730.58, 4200.06, 37800.49],
    ['definita', 777777.77, 47583.02, 0, 11895.76, 0, 59478.78],
  ] as [string, number, number, number, number, number, number][])('%s: importi al centesimo', (id, ...attesi) => {
    const l = lavoro(), e = esitoParcella(l, l.parcelle!.find((p) => p.id === id)!)
    expect([e.totaleOpere, e.compenso, e.bim, e.spese, e.sconto, e.totale]).toEqual(attesi)
  })
  it('stampa e pagina restano uguali, riga per riga', async () => {
    const l = lavoro()
    for (const p of l.parcelle!) {
      await expect(snella(corrispettiviHTML(l, p, esitoParcella(l, p), '2026-12-24'))).toMatchFileSnapshot(`./attesi/parcella-${p.id}.stampa.html`)
      await expect(snella(paginaCorrispettivi(l, p))).toMatchFileSnapshot(`./attesi/parcella-${p.id}.pagina.html`)
    }
  })
  it('il JSON di una parcella torna identico', () => {
    expect(JSON.parse(JSON.stringify(lavoro())).parcelle).toEqual(PARCELLE)
  })
})
