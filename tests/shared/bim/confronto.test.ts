/**
 * IL CONFRONTO FRA DUE LETTURE DEL MODELLO, per GUID: nuovi, spariti,
 * cambiati (e che cosa), a meno degli arrotondamenti delle fonti. Dati inventati.
 */
import { describe, it, expect } from 'vitest'
import { confrontaLetture, differenze, haNovita, quasiUguali } from '../../../src/shared/bim/confronto'
import type { ElementoBim, ModelloBim } from '../../../src/shared/bim/modello'

const el = (x: Partial<ElementoBim> & Pick<ElementoBim, 'guid'>): ElementoBim => ({ id: x.guid, categoria: 'muro', tipo: 'Wall', nome: 'Muratura 30', piano: 'Piano Terra', q: {}, strati: [], ...x })
const mod = (letto: string, elementi: ElementoBim[]): ModelloBim => ({ fonte: 'ifc', nome: 'prova.ifc', letto, elementi })

describe('confronto fra due letture', () => {
  const prima = mod('2026-12-01T10:00:00Z', [
    el({ guid: 'A', id: 'M001', q: { volume: 3.5, facciaInterna: 11.25 }, strati: [{ chiave: 'Intonaco#1', materiale: 'Intonaco', q: { area: 11.25 } }] }),
    el({ guid: 'B', id: 'M002', q: { volume: 2 } }),
    el({ guid: 'C', id: 'P001', categoria: 'porta', tipo: 'Door', nome: 'Porta', q: { vano: 1.89 } }),
  ])
  const dopo = mod('2026-12-21T10:00:00Z', [
    // A: più lungo, con un cappotto in più; il volume cambia di meno di un millesimo: uguale
    el({ guid: 'A', id: 'M001', q: { volume: 3.5004, facciaInterna: 12.5 }, strati: [
      { chiave: 'Intonaco#1', materiale: 'Intonaco', q: { area: 12.5 } }, { chiave: 'EPS#1', materiale: 'EPS', q: { area: 12.5 } }] }),
    el({ guid: 'B', id: 'M002', q: { volume: 2 } }),
    el({ guid: 'D', id: 'M003', q: { volume: 1 } }),
  ])
  const c = confrontaLetture(prima, dopo)
  it('nuovi, spariti, cambiati e uguali', () => {
    expect(c.nuovi).toEqual(['D'])
    expect(c.spariti).toEqual([{ guid: 'C', id: 'P001', categoria: 'porta', nome: 'Porta' }])
    expect(c.cambiati.map((x) => x.guid)).toEqual(['A'])
    expect(c.uguali).toBe(1)
    expect([c.prima, c.dopo]).toEqual(['2026-12-01T10:00:00Z', '2026-12-21T10:00:00Z'])
    expect(haNovita(c)).toBe(true)
  })
  it('che cosa è cambiato, detto in italiano', () => {
    expect(c.cambiati[0]!.cosa).toEqual(['faccia interna 11,25 m² → 12,5 m²', 'strato nuovo: EPS', 'Intonaco: superficie 11,25 m² → 12,5 m²'])
  })
  it('nome, piano, stato, classificazione e tipo; una quantità che sparisce', () => {
    const a = el({ guid: 'X', stato: 'Nuovo', classificazione: ['Muro'], q: { volume: 1 } })
    const b = el({ guid: 'X', categoria: 'solaio', nome: 'Solaio 24+4', piano: 'Piano Primo', stato: 'Esistente', classificazione: ['Solaio'], q: {} })
    expect(differenze(a, b)).toEqual(['tipo: Muri → Solai', 'nome: Muratura 30 → Solaio 24+4', 'piano: Piano Terra → Piano Primo', 'stato: Nuovo → Esistente', 'classificazione: Muro → Solaio', 'volume 1 m³ → —'])
  })
  it('due letture uguali non hanno novità; la tolleranza è un millimetro o un millesimo', () => {
    expect(haNovita(confrontaLetture(dopo, dopo))).toBe(false)
    expect(quasiUguali(100, 100.09)).toBe(true)
    expect(quasiUguali(100, 100.2)).toBe(false)
    expect(quasiUguali(0.3, 0.3009)).toBe(true)
    expect(quasiUguali(0.3, 0.302)).toBe(false)
  })
})
