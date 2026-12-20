/**
 * FASE 4 dell'assistente IA, e quello che vale anche senza: i CAMPI del lavoro
 * (campi-lavoro.ts), il CONTROLLO di mancanze e coerenza (controlli.ts) e le
 * proposte di dati e di righe del quadro economico (proposte.ts). Dati di fantasia.
 */
import { describe, expect, it } from 'vitest'
import {
  accettaCampoProposta, accettaPacchetto, accettaRigheQEProposta, aggiungiArticolo, aggiungiPacchetto, aggiungiRigaAnalisi,
  aggiungiVoce, applicaAnalisi, campiLavoro, campiPer, campoLavoro, chiudi, contaProposte, controllaLavoro, impostaCampo, impostaQE,
  leggiPacchetto, modificaRigaAnalisi, nuovaAnalisi, nuovoComputo, nuovoLavoro, nuovoSal, promuoviAContratto, revisione, riassuntoControlli,
  togliCampoProposta, valoreCampo, valoreValido, type Lavoro,
} from '../../src/shared/lavoro'

function computo(): { l: Lavoro; rev: string; art: string } {
  let l = nuovoLavoro({ oggetto: 'Scuola di Fantasia', committente: 'Comune di Fantasia', comune: 'Fantasia', progettista: 'Ing. Prova', cup: 'X', rup: 'Geom. Prova' })
  const c = nuovoComputo(l, { fase: 'esecutivo', data: '01/12/2026' }); l = c.lavoro
  const a = aggiungiArticolo(l, c.id, { codice: 'E.01', descrizione: 'Scavo', um: 'm³', prezzo: 10, origine: 'prezzario' }); l = a.lavoro
  l = aggiungiVoce(l, c.id, { articolo: a.id, quantita: 5, categoria: 'Edile' }).lavoro
  return { l, rev: c.id, art: a.id }
}

describe('i campi del lavoro', () => {
  it('il catalogo: dati generali e contratto; pubblico e privato vedono i loro', () => {
    expect(campoLavoro('dati.cup')).toMatchObject({ etichetta: 'CUP', solo: 'pubblico' })
    expect(campoLavoro('contabilita.dataConsegna')).toMatchObject({ tipo: 'data', gruppo: 'Tempi' })
    const l = nuovoLavoro()
    expect(campiPer(l).some((c) => c.id === 'dati.cup')).toBe(true)
    const privato: Lavoro = { ...l, contabilita: { privato: true, sospensioni: [], proroghe: [] } }
    expect(campiPer(privato).some((c) => c.id === 'dati.cup')).toBe(false)
    expect(campiPer(privato).some((c) => c.id === 'dati.altriIntestatari')).toBe(true)
  })

  it('i valori si controllano per tipo: date gg/mm/aaaa (anche ISO), numeri all\'italiana, sì/no', () => {
    const data = campoLavoro('contabilita.dataConsegna')!, giorni = campoLavoro('contabilita.giorniUtili')!
    expect(valoreValido(data, '2027-03-01')).toBe('01/03/2027')
    expect(valoreValido(data, '1/3/2027')).toBe('01/03/2027')
    expect(() => valoreValido(data, '31/02/2027')).toThrow(/gg\/mm\/aaaa/)
    expect(valoreValido(giorni, '180')).toBe(180)
    expect(valoreValido(campoLavoro('contabilita.importoOfferta')!, '154.083,59 €')).toBe(154083.59)
    expect(() => valoreValido(giorni, 'tanti')).toThrow(/numero/)
  })

  it('scrivere e leggere un campo; vuoto lo toglie', () => {
    let l = nuovoLavoro()
    l = impostaCampo(l, 'dati.cup', ' J12B34000000001 ')
    l = impostaCampo(l, 'contabilita.giorniUtili', 120)
    expect(valoreCampo(l, 'dati.cup')).toBe('J12B34000000001')
    expect(valoreCampo(l, 'contabilita.giorniUtili')).toBe(120)
    expect(l.contabilita?.sospensioni).toEqual([])
    l = impostaCampo(l, 'contabilita.giorniUtili', '')
    expect(valoreCampo(l, 'contabilita.giorniUtili')).toBeNull()
    expect(campiLavoro(l).find((c) => c.id === 'dati.oggetto')?.valore).toBeNull()
    expect(() => impostaCampo(l, 'dati.inventato', 'x')).toThrow(/sconosciuto/)
  })
})

describe('il controllo del lavoro', () => {
  it('un lavoro vuoto: mancano oggetto e committente', () => {
    const c = controllaLavoro(nuovoLavoro())
    expect(c.filter((x) => x.livello === 'errore').map((x) => x.campo)).toEqual(['dati.oggetto', 'dati.committente'])
  })

  it('un computo in ordine non ha errori né avvisi', () => {
    const { l } = computo()
    expect(riassuntoControlli(controllaLavoro(l))).toMatchObject({ errore: 0, avviso: 0 })
  })

  it('voci senza prezzo, a quantità zero, senza categoria', () => {
    let { l, rev } = computo()
    const a = aggiungiArticolo(l, rev, { codice: 'NP.01', descrizione: 'Nuovo', um: 'cad', prezzo: null, origine: 'np' }); l = a.lavoro
    l = aggiungiVoce(l, rev, { articolo: a.id, quantita: 0 }).lavoro
    const t = controllaLavoro(l).map((x) => `${x.livello}: ${x.testo}`)
    expect(t).toContain('errore: rev.00: un articolo usato è senza prezzo: NP.01.')
    expect(t).toContain('avviso: rev.00: una voce ha quantità zero o negativa: NP.01.')
    expect(t).toContain('nota: rev.00: 1 voce senza categoria, mentre le altre ce l\'hanno.')
  })

  it('contratto e SAL chiedono impresa, DL, consegna e tempo utile; le date devono essere in ordine', () => {
    let { l, rev } = computo()
    l = chiudi(l, rev, '05/12/2026')
    l = promuoviAContratto(l, rev, { data: '10/01/2027', ribassoPct: 10 }).lavoro
    l = nuovoSal(l, '01/02/2027').lavoro
    let c = controllaLavoro(l)
    expect(c.filter((x) => x.livello === 'errore').map((x) => x.campo)).toEqual(expect.arrayContaining(['dati.impresa', 'dati.direttoreLavori', 'contabilita.dataConsegna', 'contabilita.giorniUtili']))
    l = impostaCampo(l, 'contabilita.dataStipula', '20/01/2027')
    l = impostaCampo(l, 'contabilita.dataConsegna', '15/01/2027')
    l = impostaCampo(l, 'contabilita.dataUltimazione', '10/01/2027')
    c = controllaLavoro(l)
    expect(c.some((x) => /consegna dei lavori viene prima della stipula/.test(x.testo))).toBe(true)
    expect(c.some((x) => /ultimazione viene prima della consegna/.test(x.testo))).toBe(true)
  })

  it('un\'analisi da riapplicare, o con prezzi da verificare', () => {
    let { l, rev } = computo()
    const n = nuovaAnalisi(l, { codice: 'AP.01', descrizioneBreve: 'Parapetto', um: 'm' }); l = n.lavoro
    l = aggiungiRigaAnalisi(l, n.id, { tipo: 'materiale', descrizione: 'Parapetto in acciaio', um: 'm', quantita: 1, prezzoUnitario: 180, daVerificare: 'dal preventivo' })
    l = aggiungiRigaAnalisi(l, n.id, { tipo: 'manodopera', descrizione: 'Operaio', um: 'h', quantita: 1, prezzoUnitario: 36 })
    l = applicaAnalisi(l, n.id, rev).lavoro
    expect(controllaLavoro(l).some((x) => x.area === 'analisi' && /prezzo da verificare/.test(x.testo))).toBe(true)
    l = modificaRigaAnalisi(l, n.id, 0, { prezzoUnitario: 200 })
    expect(controllaLavoro(l).some((x) => x.area === 'analisi' && /va riapplicata/.test(x.testo))).toBe(true)
  })

  it('il quadro economico che non torna col totale fisso', () => {
    let { l, rev } = computo()
    l = impostaQE(l, rev, { righeB: [{ codice: 'B1', descrizione: 'Spese tecniche', tipo: 'importo', valore: 10 }], totaleFisso: 100 })
    expect(controllaLavoro(l).some((x) => x.area === 'quadro economico' && /non torna/.test(x.testo))).toBe(true)
  })
})

describe('proposte di dati e di righe del quadro economico', () => {
  it('un campo sconosciuto o un valore sbagliato si rifiutano', () => {
    expect(() => leggiPacchetto({ id: 'x', campi: [{ campo: 'dati.nonce', valore: 'a' }] })).toThrow(/non è un campo del lavoro/)
    expect(() => leggiPacchetto({ id: 'x', campi: [{ campo: 'contabilita.dataConsegna', valore: 'domani' }] })).toThrow(/gg\/mm\/aaaa/)
    expect(() => leggiPacchetto({ id: 'x', campi: [{ campo: 'dati.cup', valore: 'A' }, { campo: 'dati.cup', valore: 'B' }] })).toThrow(/due volte/)
    expect(() => leggiPacchetto({ id: 'x', qe: [{ descrizione: 'IVA', tipo: 'boh', valore: 10 }] })).toThrow(/tipo/)
  })

  it('accettare un dato lo scrive; scartarlo no; un pacchetto di soli dati conta', () => {
    const { l: l0 } = computo()
    const p = leggiPacchetto({ id: 'ia-d', da: 'Claude', campi: [
      { campo: 'dati.impresa', valore: 'Costruzioni di Fantasia srl', nota: 'dal contratto' },
      { campo: 'contabilita.giorniUtili', valore: '180' },
    ] })
    let l = aggiungiPacchetto(l0, p)
    expect(contaProposte(l)).toBe(2)
    l = accettaCampoProposta(l, 'ia-d', p.campi![0]!.id)
    expect(l.dati.impresa).toBe('Costruzioni di Fantasia srl')
    l = togliCampoProposta(l, 'ia-d', p.campi![1]!.id)
    expect(valoreCampo(l, 'contabilita.giorniUtili')).toBeNull()
    expect(l.proposte).toBeUndefined()
  })

  it('le righe del QE entrano in coda, rinumerate, coi rimandi fra loro', () => {
    let { l, rev } = computo()
    l = impostaQE(l, rev, { righeB: [{ codice: 'B1', descrizione: 'Spese tecniche', tipo: 'importo', valore: 1000 }] })
    const p = leggiPacchetto({ id: 'ia-q', revisione: rev, qe: [
      { codice: 'P1', descrizione: 'Allacciamenti', tipo: 'importo', valore: 500 },
      { descrizione: 'IVA sugli allacciamenti', tipo: 'percentuale', valore: 22, base: 'P1' },
    ] })
    l = aggiungiPacchetto(l, p)
    l = accettaRigheQEProposta(l, rev, 'ia-q', p.qe!.map((r) => r.id))
    expect(revisione(l, rev).qe!.righeB.map((r) => [r.codice, r.descrizione, r.base])).toEqual([
      ['B1', 'Spese tecniche', undefined], ['B2', 'Allacciamenti', undefined], ['B3', 'IVA sugli allacciamenti', 'B2'],
    ])
    expect(l.proposte).toBeUndefined()
  })

  it('«Accetta tutto» prende anche dati e righe del QE', () => {
    const { l: l0, rev } = computo()
    const p = leggiPacchetto({ id: 'ia-t', revisione: rev, campi: [{ campo: 'dati.cig', valore: 'B123' }], qe: [{ descrizione: 'Imprevisti', tipo: 'differenza' }] })
    const e = accettaPacchetto(aggiungiPacchetto(l0, p), rev, 'ia-t')
    expect(e).toMatchObject({ campi: 1, qe: 1 })
    expect(e.lavoro.dati.cig).toBe('B123')
    expect(revisione(e.lavoro, rev).qe!.righeB[0]).toMatchObject({ descrizione: 'Imprevisti', tipo: 'differenza' })
  })
})
