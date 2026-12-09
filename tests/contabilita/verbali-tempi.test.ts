/**
 * I VERBALI DEI TEMPI si scrivono da soli, come li scrive il direttore dei lavori:
 * le premesse ripercorrono la cronologia fino al giorno dell'atto, e i termini si
 * contano con lo stesso calcolo dei tempi del lavoro. Casi presi da un lavoro reale
 * (dati qui inventati): proroga, sospensione con i giorni residui, ripresa con il
 * nuovo termine, ultimazione in tempo utile. Nel lavoro privato niente RUP né Codice.
 */
import { describe, it, expect } from 'vitest'
import { verbaleHTML, titoloVerbale } from '../../src/tools/contabilita/engine'
import type { Appalto, Verbale } from '../../src/tools/contabilita/engine/types'

const A = (x: Partial<Appalto> = {}): Appalto => ({
  oggetto: 'Lavori di prova', ente: { denominazione: 'Comune di Borgofranco' }, comune: 'Borgofranco',
  impresa: { denominazione: 'Edile Prova srl', indirizzo: 'Via Roma 1 – Borgofranco', rappresentante: 'Mario Rossi' },
  direttoreLavori: 'arch. Anna Bianchi', rup: 'ing. Carlo Verdi', modalita: 'misura',
  dataConsegna: '17/11/2025', giorniUtili: 100, dataUltimazionePrevista: '24/02/2026', ...x,
})
const V: Verbale[] = [
  { id: 'c', tipo: 'consegna', data: '17/11/2025', numero: 1 },
  { id: 'p', tipo: 'proroga', data: '24/02/2026', numero: 1, giorniProroga: 55, atto: 'nota del RUP' },
  { id: 's', tipo: 'sospensione', data: '16/04/2026', numero: 1, motivo: 'in attesa della perizia di variante' },
  { id: 'r', tipo: 'ripresa', data: '24/04/2026', numero: 1 },
  { id: 'u', tipo: 'ultimazione', data: '28/04/2026', numero: 1 },
]
const testo = (h: string): string => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const atto = (id: string, a = A()): string => testo(verbaleHTML(a, V.find((v) => v.id === id)!, [], V))

describe('i verbali dei tempi', () => {
  it('consegna ed inizio nello stesso giorno: un verbale solo, con il termine', () => {
    expect(titoloVerbale(A(), V[0], V)).toBe('Verbale di consegna ed inizio dei lavori')
    expect(atto('c')).toContain("l'ultimazione dovrà avvenire entro il 24 febbraio 2026")
    expect(atto('c')).toContain('Mario Rossi, quale legale rappresentante')
  })
  it('la proroga porta il termine al nuovo giorno', () => {
    expect(atto('p')).toContain('che passa dal 24 febbraio 2026 al 20 aprile 2026')
  })
  it('la sospensione ripercorre la proroga e dice i giorni residui', () => {
    const s = atto('s')
    expect(s).toContain('con nota del RUP in data 24 febbraio 2026 è stata concessa una proroga di 55 giorni')
    expect(s).toContain('portando così il termine per l\'ultimazione dei lavori al 20 aprile 2026')
    expect(s).toMatch(/Giorni residui al termine\s+5 giorni/)
  })
  it('la ripresa fissa il nuovo termine, differito della durata della sospensione', () => {
    const r = atto('r')
    expect(r).toContain('residuavano 5 giorni')
    expect(r).toContain('ultimati entro il giorno 28 aprile 2026')
    expect(r).toContain('differito di 8 giorni')
  })
  it("l'ultimazione ripercorre tutto e dice se in tempo utile", () => {
    const u = atto('u')
    expect(u).toContain('ripresi, con termine per l\'ultimazione fissato al 28 aprile 2026')
    expect(u).toContain('ultimati il giorno 28 aprile 2026 e quindi in tempo utile')
    const tardi = testo(verbaleHTML(A(), { ...V[4], data: '02/05/2026' }, [], [...V.slice(0, 4), { ...V[4], data: '02/05/2026' }]))
    expect(tardi).toContain('con 4 giorni di ritardo')
  })
  it('più sospensioni: la seconda conta anche la prima', () => {
    const due: Verbale[] = [...V.slice(0, 4), { id: 's2', tipo: 'sospensione', data: '26/04/2026', numero: 2, motivo: 'per pioggia' }, { id: 'r2', tipo: 'ripresa', data: '29/04/2026', numero: 2 }]
    const r2 = testo(verbaleHTML(A(), due[5], [], due))
    expect(r2).toContain('ultimati entro il giorno 1 maggio 2026')
  })
  it('lavoro privato: niente RUP, niente visto, niente Codice', () => {
    const p = A({ privato: true })
    const s = atto('s', p)
    expect(s).not.toContain('Responsabile unico')
    expect(s).not.toContain('Visto')
    expect(s).toContain('in accordo con il committente')
    expect(atto('p', p)).toContain('Il committente, Comune di Borgofranco')
    expect(atto('p', p)).not.toContain('D.Lgs.')
  })
  it('i campi facoltativi vuoti non riempiono l\'atto di segnaposto', () => {
    expect(atto('s')).not.toContain('Stato di avanzamento dei lavori')
    expect(atto('c')).not.toContain('vista l\'aggiudicazione disposta')
  })
})
