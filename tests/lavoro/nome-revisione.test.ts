import { describe, expect, it } from 'vitest'
import { alberoLavoro, nomeConSigla, nomeRevisione, nomeSenzaSigla, nuovoComputo, nuovoLavoro, type Revisione } from '../../src/shared/lavoro'

const rev = (nome: string | undefined, numero: number, fase: 'PFTE' | 'esecutivo' = 'PFTE'): Revisione =>
  ({ ...nuovoComputo(nuovoLavoro(), { fase, data: '01/03/2026' }).lavoro.revisioni[0]!, nome, numero })

describe('la sigla della revisione si scrive una volta', () => {
  it.each([
    ['Progetto FTE rev.02', 2, 'Progetto FTE rev.02'],
    ['Progetto Esecutivo', 3, 'Progetto Esecutivo rev.03'],
    ['Aggiornamento della rev.01', 2, 'Aggiornamento della rev.01 rev.02'],
    ['rev.02', 2, 'PFTE rev.02'],
    ['Progetto FTE rev. 02', 2, 'Progetto FTE rev.02'],
    ['Progetto FTE – Rev 2', 2, 'Progetto FTE rev.02'],
    ['Progetto FTE - REV.02', 2, 'Progetto FTE rev.02'],
    ['Progetto FTE · rev.02', 2, 'Progetto FTE rev.02'],
    ['Progetto FTE (rev.02)', 2, 'Progetto FTE rev.02'],
    ['REV.02 – Progetto FTE', 2, 'Progetto FTE rev.02'],
    ['Progetto rev.02 corretto', 2, 'Progetto corretto rev.02'],
    ['Progetto FTE rev.20', 2, 'Progetto FTE rev.20 rev.02'],
    [undefined, 1, 'PFTE rev.01'],
  ])('%s, n. %i', (nome, n, atteso) => {
    expect(nomeConSigla(rev(nome, n))).toBe(atteso)
  })
  it('prima del nome, e dove la sigla è accanto', () => {
    expect(nomeConSigla(rev('Progetto FTE rev.02', 2), { prima: true })).toBe('rev.02 Progetto FTE')
    expect(nomeSenzaSigla('Progetto FTE rev.02', 2)).toBe('Progetto FTE')
    expect(nomeRevisione(rev('Progetto FTE rev.02', 2))).toBe('Progetto FTE rev.02')
  })
  it('nell\'albero il nome non ripete la sigla, e quello salvato non cambia', () => {
    const r = rev('Progetto FTE rev.02', 2), l = { ...nuovoLavoro(), revisioni: [r] }
    expect(JSON.stringify(alberoLavoro(l))).toContain('"etichetta":"Progetto FTE"')
    expect(l.revisioni[0]!.nome).toBe('Progetto FTE rev.02')
  })
})
