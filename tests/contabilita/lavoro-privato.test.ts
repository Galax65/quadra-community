/**
 * LAVORO PRIVATO: il Codice non si applica. Niente ritenuta di legge, certificato
 * firmato dal direttore dei lavori (non dal RUP, senza DURC), nessun riferimento
 * normativo a piè degli atti. Il pubblico resta com'era.
 */
import { describe, it, expect } from 'vitest'
import { calcolaSals, certificatoHTML, salHTML } from '../../src/tools/contabilita/engine'
import type { Appalto, Partita, Sal } from '../../src/tools/contabilita/engine/types'

const A = (x: Partial<Appalto> = {}): Appalto => ({
  oggetto: 'Ristrutturazione casa Rossi', ente: { denominazione: 'Mario Rossi' }, impresa: { denominazione: 'Edil Bianchi srl' },
  direttoreLavori: 'Arch. Verdi', rup: 'Ing. Neri', modalita: 'misura', ivaPct: 10, ...x,
})
const P: Partita[] = [{ id: 'a', modalita: 'misura', codice: 'A.1', descrizione: 'Intonaco', um: 'mq', prezzoUnitario: 20, qtyProgetto: 1000, introdottaSal: 1 }]
const S: Sal[] = [{ numero: 1, data: '01/07/2026', righe: [{ partitaId: 'a', quantitaProgressiva: 100 }] }]

describe('lavoro privato', () => {
  it('nessuna ritenuta di legge: il certificato paga tutto il contabilizzato', () => {
    const r = calcolaSals(A({ privato: true }), P, S)[0]
    expect(r.ritenuta).toBe(0)
    expect(r.importoSal).toBe(2000)
  })
  it('la ritenuta del contratto, se c\'è', () => {
    expect(calcolaSals(A({ privato: true, ritenutaPct: 5 }), P, S)[0].ritenuta).toBe(100)
  })
  it('il certificato lo firma il direttore dei lavori, senza RUP né DURC né Codice', () => {
    const h = certificatoHTML(A({ privato: true }), P, S, 1)
    expect(h).toContain('Il Direttore dei Lavori <b>CERTIFICA</b>')
    expect(h).not.toContain('DURC')
    expect(h).not.toContain('Responsabile Unico')
    expect(h).not.toContain('D.Lgs. 36/2023')
    expect(h).toContain('Contabilità lavori ·')
    expect(h).toContain('Lavoro privato')
  })
  it('il SAL dice la ritenuta del contratto', () => {
    expect(salHTML(A({ privato: true, ritenutaPct: 5 }), P, S, 1)).toContain('ritenuta di garanzia 5,00% (da contratto)')
  })
})

describe('lavoro pubblico: invariato', () => {
  it('ritenuta 0,50% di legge, certificato del RUP con DURC', () => {
    expect(calcolaSals(A(), P, S)[0].ritenuta).toBe(10)
    const h = certificatoHTML(A(), P, S, 1)
    expect(h).toContain('DURC')
    expect(h).toContain('Responsabile Unico')
    expect(h).toContain('art. 11 c. 6')
    expect(h).toContain('Contabilità lavori pubblici')
  })
})
