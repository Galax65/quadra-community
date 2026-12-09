/**
 * OPERA PUBBLICA O PRIVATA: una scelta sola, in testa ai Dati del lavoro, che
 * decide tutto il resto. Nel privato non compaiono CUP, CIG, RUP, riserve,
 * scadenze di legge, revisione dei prezzi, DURC, accordo quadro né atto di
 * sottomissione; chi firma per il committente è il committente. E un fatto si
 * scrive una volta: le dichiarazioni di chiusura valgono per il CRE e per la
 * relazione sul conto finale, che non possono dire cose diverse.
 */
import { describe, it, expect } from 'vitest'
import { nuovoLavoro, nuovoComputo, aggiungiArticolo, aggiungiVoce, chiudi, promuoviAContratto, impostaContabilita, type Lavoro } from '../../src/shared/lavoro'
import { alberoLavoro } from '../../src/shared/lavoro/albero'
import { paginaDati } from '../../src/tools/lavoro/dati-pagina'
import { paginaContabilita } from '../../src/tools/lavoro/contabilita'
import { creHTML, relazioneFinaleHTML, salHTML, verbaleHTML } from '../../src/tools/contabilita/engine'
import type { Appalto, Partita, Sal, Verbale } from '../../src/tools/contabilita/engine/types'

function inVigore(privato: boolean): Lavoro {
  let l = nuovoLavoro({ oggetto: 'Prova', committente: 'Comune di Borgofranco', rup: 'ing. Verdi' })
  const c = nuovoComputo(l, { fase: 'esecutivo', data: '01/02/2026' }); l = c.lavoro
  const a = aggiungiArticolo(l, c.id, { codice: 'A.1', descrizione: 'Scavo', um: 'mc', prezzo: 10, origine: 'prezzario' }); l = a.lavoro
  l = aggiungiVoce(l, c.id, { articolo: a.id, quantita: 100 }).lavoro
  l = chiudi(l, c.id, '01/02/2026')
  l = promuoviAContratto(l, c.id, { data: '01/03/2026', ribassoPct: 10 }).lavoro
  return impostaContabilita(l, { privato: privato || undefined })
}
const testo = (h: string): string => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('la scelta pubblico / privato', () => {
  it('sta in testa ai Dati del lavoro, e nel privato toglie CUP, CIG e RUP', () => {
    const pub = paginaDati(inVigore(false)), priv = paginaDati(inVigore(true))
    expect(pub).toContain('Opera pubblica o privata')
    expect(pub).toContain('name="cup"')
    expect(pub).toContain('name="ufficioRup"')
    expect(priv).not.toContain('name="cup"')
    expect(priv).not.toContain('name="rup"')
    expect(priv).not.toContain('name="aggiudicazione"')
    expect(priv).toContain('name="rappresentante"')
  })
  it('la pagina del contratto non ha più la spunta, e nel privato niente parti del Codice', () => {
    const priv = paginaContabilita(inVigore(true), '01/06/2026')
    expect(priv).not.toContain("lvCt('privato'")
    expect(priv).not.toContain('revisione dei prezzi (art. 60)')
    expect(priv).not.toContain('Accordo quadro')
    expect(priv).not.toContain('DURC')
    expect(priv).toContain('Dichiarazioni di chiusura')
    expect(paginaContabilita(inVigore(false), '01/06/2026')).toContain('Accordo quadro')
  })
  it('nel privato il cantiere non ha riserve né scadenziario di legge', () => {
    const et = (l: Lavoro): string[] => alberoLavoro(l).find((x) => x.id === 'cantiere')!.nodi.map((n) => n.etichetta)
    expect(et(inVigore(false))).toContain('Riserve')
    expect(et(inVigore(true))).not.toContain('Riserve')
    expect(et(inVigore(true))).not.toContain('Scadenziario')
    expect(et(inVigore(true))).toContain('Documenti del lavoro')
  })
})

describe('gli atti nel privato e le dichiarazioni di chiusura', () => {
  const A = (x: Partial<Appalto> = {}): Appalto => ({ oggetto: 'Lavori', ente: { denominazione: 'Sig. Bianchi' }, impresa: { denominazione: 'Impresa' }, direttoreLavori: 'DL', rup: 'RUP', modalita: 'misura', ribassoPct: 0, ...x })
  const P: Partita[] = [{ id: 'a', modalita: 'misura', codice: 'A.1', descrizione: 'Scavo', um: 'mc', prezzoUnitario: 100, qtyProgetto: 100 }]
  const S: Sal[] = [{ numero: 1, data: '01/05/2026', righe: [{ partitaId: 'a', quantitaProgressiva: 50 }], dataCertificato: '05/05/2026' }, { numero: 2, data: '01/06/2026', finale: true, righe: [{ partitaId: 'a', quantitaProgressiva: 100 }] }]
  const V: Verbale[] = [{ id: 'u', tipo: 'ultimazione', data: '30/05/2026' }]
  it('firma il committente, non il RUP', () => {
    const p = A({ privato: true })
    expect(testo(salHTML(p, P, S, 1))).toContain('Il committente')
    expect(testo(salHTML(p, P, S, 1))).not.toContain('Il RUP')
    const cre = testo(creHTML(p, P, S, V, undefined, { data: '10/06/2026' }))
    expect(cre).not.toContain('Responsabile unico')
    expect(cre).toContain("Il committente, per presa d'atto")
    expect(cre).not.toContain('art. 28')
    expect(cre).not.toContain('cessioni di credito')
    expect(testo(verbaleHTML(p, V[0], P, V))).not.toContain('Visto')
  })
  it('CRE e relazione dicono la stessa cosa: quello che è scritto, o «da completare» in entrambi', () => {
    const vuoto = A()
    expect(testo(creHTML(vuoto, P, S, V))).toContain('quanto agli infortuni in corso di lavoro: da completare')
    expect(testo(relazioneFinaleHTML(vuoto, P, S, [], '', V))).toContain('Infortuni in corso di lavoro: da completare')
    const scritto = A({ dichiarazioni: { infortuni: 'nessuno' } })
    expect(testo(creHTML(scritto, P, S, V))).toContain('quanto agli infortuni in corso di lavoro: nessuno;')
    expect(testo(relazioneFinaleHTML(scritto, P, S, [], '', V))).toContain('Infortuni in corso di lavoro: nessuno.')
    // il CRE non dichiara più da solo fatti che nessuno ha scritto
    expect(testo(creHTML(vuoto, P, S, V))).not.toContain('non si sono verificati infortuni')
  })
})
