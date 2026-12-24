/** IL CONTROLLO ALL'APERTURA e il riassunto di un file (shared/lavoro/controllo-file.ts). */
import { describe, expect, it } from 'vitest'
import { aggiungiArticolo, aggiungiVoce, nuovoComputo, nuovoLavoro, type Lavoro } from '../../src/shared/lavoro'
import { confrontaVersioni, controllaFile, riassuntoFile } from '../../src/shared/lavoro/controllo-file'
import { bundleProgettoQuadra, parseProgettoQuadra, type AppDelFile } from '../../src/shared/progetto-quadra'

const app = (versione: string, edizione: AppDelFile['edizione'] = 'completa'): AppDelFile => ({ edizione, versione })
function lavoro(): Lavoro {
  const c = nuovoComputo(nuovoLavoro({ oggetto: 'Fantasia' }), { fase: 'esecutivo', data: '01/12/2026' })
  const a = aggiungiArticolo(c.lavoro, c.id, { codice: 'A.1', descrizione: 'Scavo', um: 'm³', prezzo: 10, origine: 'manuale' })
  return aggiungiVoce(a.lavoro, c.id, { articolo: a.id, quantita: 3 }).lavoro
}
const file = (l: unknown, a?: AppDelFile, v = 1): ReturnType<typeof parseProgettoQuadra> => parseProgettoQuadra(JSON.stringify({ ...bundleProgettoQuadra({ lavoro: l }, a ? { app: a } : {}), v }))

describe('controllaFile', () => {
  it('un file sano passa in silenzio, anche se non dice chi l\'ha scritto (fino alla 3.11.0)', () => {
    expect(controllaFile(file(lavoro()), app('3.12.0'))).toEqual({ avvisi: [] })
    expect(controllaFile(file(lavoro(), app('3.9.0')), app('3.11.0'))).toEqual({ avvisi: [] })
    expect(controllaFile(file(lavoro(), app('3.11.0')), app('3.11.0'))).toEqual({ avvisi: [] })
  })
  it('salvato da una versione più recente: lo dice coi due numeri', () => {
    expect(controllaFile(file(lavoro(), app('3.12.0')), app('3.9.0')).avvisi[0]).toMatch(/Quadra 3\.12\.0, qui c'è la 3\.9\.0/)
  })
  it('le due edizioni hanno numeri propri: non si confrontano', () => {
    expect(controllaFile(file(lavoro(), app('3.12.0')), app('2.5.0', 'community'))).toEqual({ avvisi: [] })
  })
  it('un formato che non conosce non si apre: prima si ignorava in silenzio', () => {
    expect(controllaFile(file({ ...lavoro(), versione: 2 })).blocca).toMatch(/più recente/)
    expect(controllaFile(file(lavoro(), undefined, 2)).blocca).toMatch(/più recente/)
  })
  it('un lavoro senza l\'elenco delle voci è rovinato', () => {
    const l = lavoro(), r = { ...l.revisioni[0]! } as Record<string, unknown>; delete r.voci
    expect(controllaFile(file({ ...l, revisioni: [r] })).blocca).toMatch(/rovinato/)
  })
  it('richiami persi e identificativi doppi si dicono, e il file si apre', () => {
    const l = lavoro(), r = l.revisioni[0]!, v = r.voci[0]!
    const e = controllaFile(file({ ...l, revisioni: [{ ...r, voci: [v, v, { ...v, id: 'x', articolo: 'manca' }] }], avanzamenti: [{ id: 's', tipo: 'sal', n: 1, data: '', stato: 'bozza', ordine: 9, leggeDa: 'manca', righe: [] }] }))
    expect(e.blocca).toBeUndefined(); expect(e.avvisi).toHaveLength(3)
    expect(e.avvisi.join(' ')).toMatch(/ripete.*rimanda a un articolo.*SAL n\. 1/)
  })
})
it('le versioni si confrontano come numeri', () => {
  expect([confrontaVersioni('3.9.0', '3.11.0'), confrontaVersioni('3.11', '3.11.0'), confrontaVersioni('4.0.0', '3.99.9')]).toEqual([-1, 0, 1])
})
it('chi ha scritto il file resta nel file; un campo strano si ignora', () => {
  expect(file(lavoro(), app('3.12.0')).app).toEqual(app('3.12.0'))
  expect(parseProgettoQuadra({ tools: {}, app: 'x' }).app).toBeUndefined()
})
it('il riassunto: revisione, voci, importo; un lavoro vuoto non ha importo', () => {
  expect(riassuntoFile(file(lavoro()))).toEqual({ revisione: 'rev.00 · esecutivo', voci: 1, importo: 30, sal: 0 })
  expect(riassuntoFile(file(nuovoLavoro()))).toMatchObject({ importo: null, voci: 0 })
})
