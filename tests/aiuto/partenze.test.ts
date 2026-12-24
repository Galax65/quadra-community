/** La partenza guidata: titoli e categorie, mai quantità o prezzi. */
import { describe, expect, it } from 'vitest'
import { applicaPartenza, PARTENZE, partenzePer } from '../../src/shared/aiuto/partenze'
import { DESTINAZIONI, TIPI_INTERVENTO } from '../../src/shared/lavoro/intervento'
import { nuovoComputo, nuovoLavoro } from '../../src/shared/lavoro'

const nuovo = () => nuovoComputo(nuovoLavoro({ oggetto: 'Prova' }), { fase: 'esecutivo', data: '01/12/2026' })
const scelte = [{ categoria: 'Scavi', lavorazioni: ['Scavo di sbancamento', 'Rinterri'] }, { categoria: 'Finiture', lavorazioni: ['Massetti'] }]

describe('partenza guidata', () => {
  it('le voci nascono col solo titolo: niente codice, unità, prezzo o quantità', () => {
    const c = nuovo(), x = applicaPartenza(c.lavoro, c.id, scelte), r = x.lavoro.revisioni[0]!
    expect(x.voci).toHaveLength(3); expect(x.categorie).toBe(2)
    expect(r.articoli.every((a) => a.codice === '' && a.um === '' && a.prezzo === null)).toBe(true)
    expect(r.voci.every((v) => !v.misure.length && !v.quantita)).toBe(true)
    expect(r.voci.map((v) => v.categoria)).toEqual(['Scavi', 'Scavi', 'Finiture'])
  })
  it('una seconda volta non ripete niente', () => {
    const c = nuovo(), a = applicaPartenza(c.lavoro, c.id, scelte, { wbs: true }), b = applicaPartenza(a.lavoro, c.id, scelte, { wbs: true })
    expect(b.voci).toEqual([]); expect(b.categorie).toBe(0)
    expect(b.lavoro.revisioni[0]!.struttura).toEqual(a.lavoro.revisioni[0]!.struttura)
  })
  it('con la WBS, un nodo per categoria e le voci dentro', () => {
    const c = nuovo(), r = applicaPartenza(c.lavoro, c.id, scelte, { wbs: true }).lavoro.revisioni[0]!
    expect(r.voci.map((v) => v.wbs)).toEqual(['01', '01', '02'])
  })
  it('la stessa lavorazione in due categorie è un articolo solo', () => {
    const c = nuovo(), r = applicaPartenza(c.lavoro, c.id, [{ categoria: 'A', lavorazioni: ['Plinti'] }, { categoria: 'B', lavorazioni: ['Plinti'] }]).lavoro.revisioni[0]!
    expect([r.articoli.length, r.voci.length]).toEqual([1, 2])
  })
  it('propone per prima quella dell\'intervento scritto nei dati', () => {
    expect(partenzePer({ tipi: ['nuova-costruzione'], destinazioni: [] })[0]!.partenza.id).toBe('nuovo-edificio')
    expect(partenzePer({ tipi: ['nuova-costruzione'], destinazioni: ['stradale'] })[0]!.partenza.id).toBe('strada')
    expect(partenzePer({ tipi: [], destinazioni: [] }).some((x) => x.propria)).toBe(false)
  })
  it('i dati sono in ordine: tipi noti, niente doppioni, niente numeri', () => {
    const tipi = new Set(Object.keys(TIPI_INTERVENTO).concat((TIPI_INTERVENTO as unknown as [string][]).map?.((x) => x[0]) ?? [])), dest = JSON.stringify(DESTINAZIONI)
    expect(new Set(PARTENZE.map((p) => p.id)).size).toBe(PARTENZE.length)
    for (const p of PARTENZE) {
      for (const t of p.tipi) expect(tipi.has(t) || JSON.stringify(TIPI_INTERVENTO).includes(`"${t}"`), t).toBe(true)
      for (const d of p.destinazioni ?? []) expect(dest).toContain(d)
      expect(new Set(p.gruppi.map((g) => g.categoria)).size, p.id).toBe(p.gruppi.length)
      for (const g of p.gruppi) { expect(new Set(g.lavorazioni).size).toBe(g.lavorazioni.length); expect(g.lavorazioni.join()).not.toMatch(/\d|€/) }
    }
  })
})
