/** Le parcelle copiate da un altro file: stessi importi, nessun rimando a computi che qui non ci sono. */
import { describe, expect, it } from 'vitest'
import { creaParcella } from '../../src/shared/corrispettivi/parcelle'
import { aggiungiParcelleCopiate, esitoParcella, nuovoComputo, nuovoLavoro, parcelleDelFile, parcelleDi, type Lavoro, type Parcella } from '../../src/shared/lavoro'

const file = (lavoro: unknown) => ({ tools: { lavoro } }) as never
const base = (id: string): Parcella => { const p = creaParcella(id, { nome: 'Prova', motivo: 'altro' }); return { ...p, prestazioni: p.prestazioni.length ? p.prestazioni : [{ codice: 'QbII.01' } as never], opere: p.opere.map((o) => ({ ...o, valore: 850000 })) } }

describe('le parcelle da un altro file', () => {
  it('i valori presi da un computo restano scritti, con lo stesso totale', () => {
    const r = nuovoComputo(nuovoLavoro(), { fase: 'esecutivo', data: '01/01/2026' })
    const rev = r.id
    const p = base('a'), l: Lavoro = { ...r.lavoro, parcelle: [{ ...p, opere: p.opere.map((o) => ({ ...o, valore: null, fonte: { da: 'computo', rev } })) } as never] }
    const [x] = parcelleDelFile(file(l))
    expect(x!.parcella.opere.every((o) => o.fonte?.da === 'mano')).toBe(true)
    const qui = aggiungiParcelleCopiate(nuovoLavoro(), [x!.parcella]).lavoro
    expect(esitoParcella(qui, parcelleDi(qui)[0]!).totale).toBe(esitoParcella(l, parcelleDi(l)[0]!).totale)
  })
  it('l\'identificativo è nuovo, e l\'originale non si tocca', () => {
    const l = { ...nuovoLavoro(), parcelle: [base('a')] }
    const [x] = parcelleDelFile(file(l)), r = aggiungiParcelleCopiate(l, [x!.parcella])
    expect(parcelleDi(r.lavoro)).toHaveLength(2); expect(r.ids[0]).not.toBe('a'); expect(l.parcelle).toHaveLength(1)
    expect(x!.totale).toBe(esitoParcella(r.lavoro, parcelleDi(r.lavoro)[1]!).totale)
  })
  it('un file senza un lavoro non dà parcelle', () => { expect(parcelleDelFile(file(undefined))).toEqual([]); expect(parcelleDelFile(file({ versione: 9 }))).toEqual([]) })
})
