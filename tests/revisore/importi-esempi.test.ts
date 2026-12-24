/**
 * GLI IMPORTI DEGLI ESEMPI, FISSATI AL CENTESIMO. Il lavoro sul Revisore non deve cambiare
 * nessun conto: questi numeri vengono dalla 3.11.0 e devono restare identici.
 * Se un test qui non passa, è il conto che è cambiato: non si corregge il numero.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  chiudi, importaMisureSal, importiAvanzamento, importiContratto, importiRevisione, importoEseguito, nuovoComputo, nuovoLavoro, prezzoVoce,
  promuoviAContratto, quantitaVoce, revisione, type Lavoro, type MisuraDatata,
} from '../../src/shared/lavoro'
import { importoQta } from '../../src/shared/importo'
import { leggiIfc } from '../../src/shared/bim/ifc'
import { buildXpwe, parseXpwe, xpweToVoci } from '../../src/shared/xpwe/xpwe'
import { calcolaSal } from '../../src/tools/contabilita/engine'
import { contabilitaMotore } from '../../src/tools/lavoro/motore-contabilita'
import { computoDaXpwe, opzioniXpwe, versoXpwe } from '../../src/tools/lavoro/xpwe'

const D = '01/12/2026'
const file = (n: string): string => readFileSync(`esempi/${n}`, 'utf8')

function computo(xml = file('Computo-dimostrativo.xpwe')): { l: Lavoro; id: string } {
  const c = nuovoComputo(nuovoLavoro({ oggetto: 'Esempio' }), { fase: 'esecutivo', data: D })
  return { l: computoDaXpwe(c.lavoro, c.id, parseXpwe(xml)).lavoro, id: c.id }
}
function contabilita(): { l: Lavoro; contratto: string } {
  const c = computo()
  const k = promuoviAContratto(chiudi(c.l, c.id, D), c.id, { data: D, ribassoPct: 12.35 })
  const e = importaMisureSal(chiudi(k.lavoro, k.id, D), xpweToVoci(parseXpwe(file('Contabilita-dimostrativa.xpwe'))) as MisuraDatata[])
  expect(e.scartate).toEqual([])
  return { l: e.lavoro, contratto: k.id }
}

describe('Computo-dimostrativo.xpwe', () => {
  it('i totali del computo', () => {
    const { l, id } = computo()
    expect(importiRevisione(revisione(l, id))).toEqual({ lavori: 51926.42, sicurezza: 2400, totale: 54326.42 })
  })
  it('voce per voce: quantità e importo', () => {
    const { l, id } = computo(), r = revisione(l, id)
    expect(r.voci.map((v) => {
      const a = r.articoli.find((x) => x.id === v.articolo)!, p = prezzoVoce(r, v, a)
      return [a.codice, Math.round(quantitaVoce(v) * 100) / 100, v.misure.length ? importoEseguito(v, p, a.um) : importoQta(quantitaVoce(v), p, a.um)]
    })).toMatchInlineSnapshot(`
      [
        [
          "D.01.010",
          219.9,
          2155.02,
        ],
        [
          "D.01.020",
          137.44,
          4466.8,
        ],
        [
          "D.01.030",
          548.31,
          7786,
        ],
        [
          "D.01.040",
          441,
          17022.6,
        ],
        [
          "D.02.010",
          54,
          1296,
        ],
        [
          "D.02.020",
          450,
          1530,
        ],
        [
          "D.02.030",
          12,
          2220,
        ],
        [
          "D.03.010",
          6,
          3840,
        ],
        [
          "NP.001",
          9,
          11610,
        ],
        [
          "S.01",
          1,
          2400,
        ],
      ]
    `)
  })
  it('esportato e riletto, gli stessi importi', () => {
    const { l, id } = computo(), r = revisione(l, id)
    const b = computo(buildXpwe(versoXpwe(l, r), opzioniXpwe(r)))
    expect(importiRevisione(revisione(b.l, b.id))).toEqual(importiRevisione(r))
  })
})

describe('Contabilita-dimostrativa.xpwe, col ribasso del 12,35%', () => {
  it('il contratto', () => {
    const { l, contratto } = contabilita()
    expect(importiContratto(revisione(l, contratto))).toMatchObject({ baseAsta: 51926.42, sicurezza: 2400, contrattuale: 47913.51 })
  })
  it('i due SAL: lordo, netto, in questo SAL', () => {
    const { l } = contabilita()
    expect(l.avanzamenti.map((a) => { const { lordo, netto, questo, sicurezza } = importiAvanzamento(l, a.id); return { n: a.n, data: a.data, lordo, netto, questo, sicurezza } })).toEqual([
      { n: 1, data: '15/04/2026', lordo: 19447.46, netto: 17193.9, questo: 17193.9, sicurezza: 1200 },
      { n: 2, data: '25/05/2026', lordo: 36866.42, netto: 32550.54, questo: 15356.64, sicurezza: 1920 },
    ])
  })
  it('il motore delle stampe dice gli stessi numeri', () => {
    const { l } = contabilita(), m = contabilitaMotore(l)!
    expect([1, 2].map((n) => calcolaSal(m.appalto, m.partite, m.sals, n, undefined, m.perizie)!.totaleEseguito)).toEqual([17193.9, 32550.54])
  })
})

describe('Modello-dimostrativo.ifc', () => {
  it('le quantità lette, per categoria', () => {
    const m = leggiIfc(file('Modello-dimostrativo.ifc'), 'Modello-dimostrativo.ifc')
    const per: Record<string, { n: number; volume: number }> = {}
    for (const e of m.elementi) { const x = (per[e.categoria] ??= { n: 0, volume: 0 }); x.n++; x.volume = Math.round((x.volume + (e.q.volume ?? 0)) * 1000) / 1000 }
    expect(per).toMatchInlineSnapshot(`
      {
        "copertura": {
          "n": 1,
          "volume": 25.92,
        },
        "finestra": {
          "n": 8,
          "volume": 0,
        },
        "fondazione": {
          "n": 4,
          "volume": 10.8,
        },
        "muro": {
          "n": 13,
          "volume": 89.533,
        },
        "pilastro": {
          "n": 8,
          "volume": 2.16,
        },
        "porta": {
          "n": 6,
          "volume": 0,
        },
        "solaio": {
          "n": 2,
          "volume": 57.6,
        },
        "trave": {
          "n": 8,
          "volume": 10.8,
        },
        "zona": {
          "n": 8,
          "volume": 0,
        },
      }
    `)
  })
})
