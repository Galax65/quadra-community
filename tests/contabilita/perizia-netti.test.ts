/**
 * GLI ATTI DELLA PERIZIA citano gli importi CONTRATTUALI — lavori al netto del
 * ribasso più la sicurezza — come il contratto: relazione, atto di sottomissione,
 * IVA del quadro economico e quinto d'obbligo. Il quadro comparativo resta a
 * prezzi di elenco (ed è dichiarato). Errore trovato confrontando Quadra con gli
 * atti di un lavoro reale (dati qui inventati).
 */
import { describe, it, expect } from 'vitest'
import { attoSottomissioneHTML, importiPerizia, quadroComparativo } from '../../src/tools/contabilita/engine'
import { periziaHTML } from '../../src/tools/contabilita/engine/perizia-atto'
import type { Appalto, Partita, Perizia } from '../../src/tools/contabilita/engine/types'
import { eur } from '../../src/shared/format'

const P: Partita[] = [
  { id: 'a', modalita: 'misura', codice: 'A.1', descrizione: 'Scavo', um: 'mc', prezzoUnitario: 100, qtyProgetto: 1000 },
  { id: 'b', modalita: 'misura', codice: 'A.2', descrizione: 'Lavabo sospeso', um: 'cad', prezzoUnitario: 500, qtyProgetto: 2 },
  { id: 's', modalita: 'misura', codice: 'S.1', descrizione: 'Ponteggio', um: 'mq', prezzoUnitario: 10, qtyProgetto: 500, sicurezza: true },
  { id: 'n', modalita: 'misura', codice: 'NP.01', descrizione: 'Lavabo per disabili', um: 'cad', prezzoUnitario: 800, qtyProgetto: null, introdottaSal: 2, np: { numero: 1, stato: 'concordato', periziaN: 1, origine: 'analisi' } as Partita['np'] },
]
const pz: Perizia = { numero: 1, dalSal: 2, motivazione: 'Adattamenti di cantiere.', voci: [{ partitaId: 'a', qty: 1100 }, { partitaId: 'b', qty: 0 }, { partitaId: 'n', qty: 2 }] }
const A: Appalto = { oggetto: 'Lavori', ente: { denominazione: 'Comune' }, impresa: { denominazione: 'Impresa' }, modalita: 'misura', ribassoPct: 10, perizie: [pz] }
const testo = (h: string): string => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('gli importi degli atti di perizia', () => {
  // contratto: (100.000 + 1.000) × 0,9 + 5.000 = 95.900 · perizia: (110.000 + 1.600) × 0,9 + 5.000 = 105.440
  const ip = importiPerizia(A, P, pz)
  it('netti del ribasso, sicurezza compresa', () => {
    expect(ip.prima).toBe(95900)
    expect(ip.dopo).toBe(105440)
    expect(ip.lordoDopo).toBe(111600)
    expect(ip.nettoDopo).toBe(100440)
    expect(ip.sicurezzaDopo).toBe(5000)
    expect(ip.variazioneSuContrattoPct).toBe(9.95)
  })
  it('il quadro comparativo resta a prezzi di elenco', () => {
    expect(quadroComparativo(P, A.perizie, pz).totaleDopo).toBe(116600)
  })
  it('relazione e sottomissione citano il netto, e la relazione elenca tolte e nuove', () => {
    const rel = testo(periziaHTML(A, P, pz))
    expect(rel).toContain(`L'importo dei lavori della perizia di variante è di ${eur(105440)}`)
    expect(rel).toMatch(/da non realizzare sono le seguenti: Lavabo sospeso/)
    expect(rel).toMatch(/a integrazione di quelle previste in progetto, sono le seguenti: Lavabo per disabili/)
    const sot = testo(attoSottomissioneHTML(A, P, pz))
    expect(sot).toContain(`risulta un importo dei lavori di ${eur(105440)}`)
    expect(sot).toContain(`in luogo di ${eur(95900)}`)
  })
})
