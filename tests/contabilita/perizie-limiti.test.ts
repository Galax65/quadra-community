import { describe, it, expect } from 'vitest'
import { controlliArt120, primoSuperato } from '../../src/shared/lavoro/limiti-modifiche'
import { limitiArt120HTML } from '../../src/tools/contabilita/engine/perizie'

/** I limiti delle modifiche del contratto (art. 120 D.Lgs. 36/2023): quinto, 15%, 50%. */
describe('i limiti dell\'art. 120', () => {
  it('entro tutti: niente superato', () => {
    const c = controlliArt120(100_000, 100_000, 110_000)
    expect(c.map((x) => [x.id, x.valorePct, x.superato])).toEqual([['quinto', 10, false], ['quindici', 10, false], ['cinquanta', 10, false]])
    expect(primoSuperato(c)).toBeNull()
  })
  it('oltre il 15% ma entro il quinto', () => {
    const c = controlliArt120(100_000, 100_000, 118_000)
    expect(c.filter((x) => x.superato).map((x) => x.id)).toEqual(['quindici'])
    expect(primoSuperato(c)?.id).toBe('quindici')
  })
  it('cumulata sul contratto originario; il 50% guarda solo questa modifica', () => {
    // seconda perizia: da 140.000 a 160.000 su un originario di 100.000
    const c = controlliArt120(100_000, 140_000, 160_000)
    expect(c.find((x) => x.id === 'quinto')).toMatchObject({ valorePct: 60, superato: true })
    expect(c.find((x) => x.id === 'cinquanta')).toMatchObject({ valorePct: 20, superato: false })
    expect(primoSuperato(c)?.id).toBe('quinto')
  })
  it('anche in diminuzione conta il quinto; esattamente il 20% è entro', () => {
    expect(controlliArt120(100_000, 100_000, 75_000).find((x) => x.id === 'quinto')?.superato).toBe(true)
    expect(controlliArt120(100_000, 100_000, 120_000).find((x) => x.id === 'quinto')?.superato).toBe(false)
    expect(controlliArt120(0, 0, 10)).toEqual([])
  })
  it('nella stampa: una riga per limite, con norma ed esito', () => {
    const h = limitiArt120HTML(controlliArt120(100_000, 100_000, 160_000))
    expect(h).toContain('art. 120 c. 9')
    expect(h).toContain('<b>superato</b>')
    expect(h).toContain('soglia europea')
    expect(limitiArt120HTML([])).toBe('')
  })
})
