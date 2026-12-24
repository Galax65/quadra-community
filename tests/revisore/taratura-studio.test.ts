/** LE SCELTE DELLO STUDIO: regole spente, soglie, tabella delle lavorazioni collegate. */
import { describe, expect, it } from 'vitest'
import { aggiungiArticolo, aggiungiVoce, esaminaLavoro, nuovoComputo, nuovoLavoro } from '../../src/shared/lavoro'
import { COLLEGATE } from '../../src/shared/revisore/collegate'
import { registro } from '../../src/shared/revisore/regole'
import { REGISTRO_LAVORO } from '../../src/shared/revisore/regole-lavoro'
import { CHIAVE_REGOLE, conParametro, conRegola, leggiScelte, opzioniStudio, scelteInChiaro, scriviScelte } from '../../src/shared/revisore/taratura-studio'

const mem = (): { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void } => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) } }
const conSoglia = [...REGISTRO_LAVORO.values()].find((r) => r.parametri)!, P = conSoglia.parametri![0]!
function scavo(): ReturnType<typeof nuovoLavoro> {
  const c = nuovoComputo(nuovoLavoro({}), { fase: 'esecutivo', data: '01/12/2026' }), a = aggiungiArticolo(c.lavoro, c.id, { codice: 'S.1', descrizione: 'Scavo di sbancamento', um: 'm³', prezzo: 10, origine: 'manuale' })
  return aggiungiVoce(a.lavoro, c.id, { articolo: a.id, quantita: 5 }).lavoro
}
const COLL = 'computo.lavorazione-collegata', ha = (o = {}): boolean => esaminaLavoro(scavo(), o).aperti.some((x) => x.regola === COLL)

describe('regole accese e spente', () => {
  it('spenta non segnala; riaccesa sì, e non resta niente in memoria', () => {
    const m = mem(); expect(ha(opzioniStudio(m))).toBe(true)
    scriviScelte(conRegola(leggiScelte(m), REGISTRO_LAVORO, COLL, false), m); expect(ha(opzioniStudio(m))).toBe(false)
    scriviScelte(conRegola(leggiScelte(m), REGISTRO_LAVORO, COLL, true), m); expect(ha(opzioniStudio(m))).toBe(true)
    expect(m.getItem(CHIAVE_REGOLE)).toBeNull()
  })
  it('una regola che ferma l\'emissione non si spegne', () => {
    const r = { ...conSoglia, id: 'x.y', ferma: true as const }
    expect(conRegola({}, registro([r]), 'x.y', false)).toEqual({})
  })
  it('una regola sconosciuta non entra', () => { expect(conRegola({}, REGISTRO_LAVORO, 'non.esiste', false)).toEqual({}) })
})
describe('le soglie', () => {
  it('cambia, torna di fabbrica, e fuori dai limiti dice quali sono', () => {
    const s = conParametro({}, REGISTRO_LAVORO, conSoglia.id, P.id, P.min!)
    expect(s.parametri).toEqual({ [conSoglia.id]: { [P.id]: P.min } })
    expect(conParametro(s, REGISTRO_LAVORO, conSoglia.id, P.id, null)).toEqual({}); expect(conParametro(s, REGISTRO_LAVORO, conSoglia.id, P.id, P.valore)).toEqual({})
    expect(() => conParametro({}, REGISTRO_LAVORO, conSoglia.id, P.id, P.max! + 1)).toThrow(`fra ${P.min} e ${P.max}`)
  })
})
describe('la tabella dello studio', () => {
  it('si usa al posto di quella di Quadra', () => {
    const m = mem(); scriviScelte({ collegate: COLLEGATE.filter((x) => !x.se.includes('scav')) as unknown[] }, m)
    expect(ha(opzioniStudio(m))).toBe(false)
  })
  it('rovinata in memoria: vale quella di Quadra', () => {
    const m = mem(); m.setItem(CHIAVE_REGOLE, JSON.stringify({ collegate: [{ id: 'x' }] })); expect(opzioniStudio(m)).toEqual({ oggi: expect.any(Date) })
    m.setItem(CHIAVE_REGOLE, '{rotto'); expect(leggiScelte(m)).toEqual({})
  })
})
it('la verifica stampata dice che cosa è spento e che cosa è cambiato', () => {
  expect(scelteInChiaro({}, REGISTRO_LAVORO)).toEqual([])
  const s = conParametro(conRegola({}, REGISTRO_LAVORO, COLL, false), REGISTRO_LAVORO, conSoglia.id, P.id, P.min!)
  expect(scelteInChiaro(s, REGISTRO_LAVORO).join(' ')).toMatch(new RegExp(`${REGISTRO_LAVORO.get(COLL)!.titolo}.*invece di ${P.valore}`))
})
