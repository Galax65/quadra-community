/**
 * LA CHIUSURA DI UN LAVORO — casi trovati confrontando Quadra con gli atti di un
 * lavoro reale (dati qui inventati):
 *  - lo stato finale NON si arrotonda come le rate: è il saldo;
 *  - la ritenuta dello 0,50% è progressiva: CRE e conto finale prendono quella
 *    dell'ultimo SAL, non la somma dei SAL;
 *  - il saldo del CRE e del conto finale comprende le ritenute (si svincolano lì);
 *  - una proroga senza data conta anche negli atti;
 *  - l'importo offerto «come da contratto» prevale sul calcolato.
 */
import { describe, it, expect } from 'vitest'
import { calcolaSals, creHTML, contoFinaleHTML, relazioneFinaleHTML, totaleContrattuale } from '../../src/tools/contabilita/engine'
import { eur } from '../../src/shared/format'
import { tempi } from '../../src/tools/contabilita/engine/tempi'
import type { Appalto, Partita, Sal, Verbale } from '../../src/tools/contabilita/engine/types'
import { nuovoLavoro, impostaContabilita, tempiLavoro, aggiungiProroga, aggiungiSospensione } from '../../src/shared/lavoro'

const A = (x: Partial<Appalto> = {}): Appalto => ({
  oggetto: 'Lavori', ente: { denominazione: 'Comune' }, impresa: { denominazione: 'Impresa' }, direttoreLavori: 'DL', rup: 'RUP',
  modalita: 'misura', ivaPct: 10, ribassoPct: 5, arrotondamentoCertificato: 100, ...x,
})
const P: Partita[] = [{ id: 'a', modalita: 'misura', codice: 'A.1', descrizione: 'Scavo', um: 'mc', prezzoUnitario: 100, qtyProgetto: 1000, introdottaSal: 1 }]
const S = (q: number[], finale = false): Sal[] => q.map((x, i) => ({ numero: i + 1, data: `0${i + 1}/05/2026`, righe: [{ partitaId: 'a', quantitaProgressiva: x }], ...(finale && i === q.length - 1 ? { finale: true } : {}) }))
const testo = (h: string): string => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('stato finale e saldo', () => {
  // SAL 1: 600 mc → 57.000 netto; SAL 2 = stato finale: 633,3 mc → 60.163,50 netto
  const sals = S([600, 633.3], true)
  const r = calcolaSals(A(), P, sals)
  it('le rate si arrotondano, lo stato finale no', () => {
    expect(r[0]!.importoSal % 100).toBe(0)
    const atteso = Math.round((r[1]!.totaleContabilizzato - r[1]!.ritenuta - r[0]!.importoSal) * 100) / 100
    expect(r[1]!.importoSal).toBe(atteso)
    expect(r[1]!.importoSal % 100).not.toBe(0)
  })
  it('la ritenuta è progressiva: quella dell\'ultimo SAL', () => {
    expect(r[1]!.ritenuta).toBe(Math.round(r[1]!.totaleContabilizzato * 0.005 * 100) / 100)
  })
  it('CRE e conto finale: saldo = contabilizzato − acconti, ritenute comprese', () => {
    const saldo = Math.round((r[1]!.totaleContabilizzato - r[0]!.importoSal) * 100) / 100
    const v: Verbale[] = [{ id: 'u', tipo: 'ultimazione', data: '02/05/2026' }]
    const fmt = (n: number) => eur(n).replace(/^€\s*/, '')
    const cre = testo(creHTML(A(), P, sals, v, undefined, { data: '10/06/2026' }))
    const cf = testo(contoFinaleHTML(A(), P, sals, v, undefined, undefined, '10/06/2026'))
    expect(cre).toContain(`IMPORTO A SALDO da pagare all'esecutore (netto IVA) € ${fmt(saldo)}`)
    expect(cf).toContain(`CREDITO RESIDUO dell'impresa a saldo (netto IVA) € ${fmt(saldo)}`)
    // la ritenuta indicata è quella progressiva, non la somma dei SAL
    expect(cre).toContain(fmt(r[1]!.ritenuta))
    expect(cre).not.toContain(fmt(r[0]!.ritenuta + r[1]!.ritenuta))
  })
})

describe('tempi', () => {
  it('una proroga senza data conta anche negli atti', () => {
    const v: Verbale[] = [{ id: 'c', tipo: 'consegna', data: '17/11/2025' }, { id: 'p', tipo: 'proroga', giorniProroga: 55 } as Verbale]
    const t = tempi(A({ giorniUtili: 100 }), v)
    expect(t.giorniProroga).toBe(55)
  })
  it('il giorno della consegna: escluso per il codice civile, incluso se lo si sceglie', () => {
    let l = impostaContabilita(nuovoLavoro(), { dataConsegna: '17/11/2025', giorniUtili: 100 })
    expect(tempiLavoro(l).termineContrattuale).toBe('25/02/2026')
    l = impostaContabilita(l, { giornoConsegnaIncluso: true })
    expect(tempiLavoro(l).termineContrattuale).toBe('24/02/2026')
    l = aggiungiProroga(l, { giorni: 55 } as never)
    l = aggiungiSospensione(l, { dal: '16/04/2026', al: '24/04/2026' } as never)
    expect(tempiLavoro(l).termineVigente).toBe('28/04/2026')
  })
})

describe('importo contrattuale', () => {
  it('l\'importo offerto come da contratto prevale sul calcolato', () => {
    const P2: Partita[] = [{ ...P[0]!, prezzoUnitario: 162.34022, qtyProgetto: 1000 }]
    expect(totaleContrattuale(A({ ribassoPct: 5.086 }), P2)).toBe(154083.6)
    expect(totaleContrattuale(A({ ribassoPct: 5.086, importoOfferta: 154083.59 }), P2)).toBe(154083.59)
  })
})

describe('gli atti di chiusura dicono quello che dicono gli atti veri', () => {
  const sals = S([600, 633.3], true).map((s) => (s.finale ? s : { ...s, dataCertificato: '05/05/2026' }))
  const r = calcolaSals(A(), P, sals)
  const v: Verbale[] = [{ id: 'c', tipo: 'consegna', data: '01/04/2026' }, { id: 'u', tipo: 'ultimazione', data: '02/05/2026' }]
  const fmt = (n: number) => eur(n).replace(/^€\s*/, '')
  it('CRE: stato finale in lavori + sicurezza, certificati detratti uno per uno, firma dell\'impresa', () => {
    const cre = testo(creHTML(A(), P, sals, v, undefined, { data: '10/06/2026' }))
    expect(cre).toContain(`dallo stato finale di € ${fmt(r[1]!.lavoriNetti)}`)
    expect(cre).toContain(`certificato n. 1 in data 05/05/2026 di € ${fmt(r[0]!.importoSal)}`)
    expect(cre).toContain('contenuto entro il limite delle somme autorizzate')
    expect(cre).toContain("L'Impresa, per accettazione")
  })
  it('relazione sul conto finale: somma autorizzata, tempi, stato finale e credito netto', () => {
    const rel = testo(relazioneFinaleHTML(A({ giorniUtili: 60 }), P, sals, [], '', v, undefined, '10/06/2026'))
    expect(rel).toContain("la somma autorizzata è l'importo contrattuale") // senza perizie: la somma autorizzata è il contratto
    expect(rel).not.toContain('b) con')
    expect(rel).toContain('i lavori sono stati consegnati con verbale in data 01/04/2026')
    expect(rel).toContain('a dedurre: certificato n. 1 in data 05/05/2026')
    const saldo = Math.round((r[1]!.totaleContabilizzato - r[0]!.importoSal) * 100) / 100
    expect(rel).toContain(`RESTA IL CREDITO NETTO DELL'IMPRESA a saldo € ${fmt(saldo)}`)
    expect(rel).toContain('Infortuni in corso di lavoro: da completare')
  })
})
