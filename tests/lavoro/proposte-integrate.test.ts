/**
 * Il PACCHETTO INTEGRATO dell'assistente IA (src/shared/lavoro/proposte.ts, fase 3):
 * analisi prezzi per una lavorazione che nei prezzari non c'è, la voce che la usa con
 * le misure prese da una tavola, i testi per i documenti. Si accetta o si scarta tutto
 * insieme. Dati di fantasia.
 */
import { describe, expect, it } from 'vitest'
import {
  accettaPacchetto, accettaProposta, aggiungiArticolo, aggiungiPacchetto, analisiDaProposta, contaProposte, fonteProposta,
  leggiPacchetto, misureTavolaMancanti, nuovoComputo, nuovoLavoro, quantitaProposta, quantitaVoce, revisione, specificheDi,
  togliProposta, type Lavoro, type PacchettoProposte,
} from '../../src/shared/lavoro'
import { calcolaAnalisi, fonteDellaRiga, preventivoUsato } from '../../src/shared/compositore/analisi-prezzi'
import { scalaDaRapporto, valoreMisura, type Tavola } from '../../src/shared/tavole/tavole'

const TAVOLA: Tavola = {
  id: 't1', nome: 'A01 - Pianta piano terra.pdf', impronta: 'x', byte: 1, pagine: 2,
  scale: { 1: scalaDaRapporto(100) },
  misure: [
    { id: 'm1', tipo: 'area', pagina: 1, nome: 'A1', punti: [[0, 0], [100, 0], [100, 50], [0, 50]] },
    { id: 'm2', tipo: 'area', pagina: 2, nome: 'A2', punti: [[0, 0], [10, 0], [10, 10]] },
  ],
}

function base(): { l: Lavoro; rev: string } {
  let l: Lavoro = { ...nuovoLavoro({ oggetto: 'Biblioteca di Fantasia' }), tavole: [TAVOLA] }
  const c = nuovoComputo(l, { fase: 'esecutivo', data: '01/12/2026' }); l = c.lavoro
  l = aggiungiArticolo(l, c.id, { codice: 'A.01', descrizione: 'Massetto di sottofondo', um: 'm²', prezzo: 20, origine: 'prezzario' }).lavoro
  return { l, rev: c.id }
}

/** Un pavimento in gres letto da una scheda tecnica: analisi, due voci che la usano, i testi. */
function pacchetto(rev: string): PacchettoProposte {
  const p = leggiPacchetto({
    id: 'ia-3', da: 'Claude', revisione: rev, titolo: 'Pavimento in gres', fonti: 'scheda-gres.pdf; foto del campione',
    analisi: [{
      id: 'a1', descrizione: 'Pavimento in gres porcellanato 60×60 rettificato', estesa: 'Fornitura e posa di piastrelle in gres porcellanato…', um: 'm²',
      righe: [
        { codice: 'RU.01', prezzario: 'pkg:fantasia-2026', quantita: 0.5 },
        { tipo: 'materiale', descrizione: 'Piastrella gres 60×60', um: 'm²', quantita: 1.05, prezzo: 28, fonte: 'scheda tecnica, listino 2026' },
        { codice: 'a.01', quantita: 0.01 },
      ],
      nota: 'resa di posa 2 m²/h',
    }],
    voci: [
      { id: 'v1', analisi: 'a1', tavole: [{ tavola: 'A01 - Pianta piano terra', misura: 'A1' }], categoria: 'Edile · Pavimenti', nota: 'sala lettura' },
      { id: 'v2', analisi: 'a1', quantita: 12, nota: 'ingresso' },
    ],
    testi: [
      { documento: 'capitolato', titolo: 'Pavimenti in gres porcellanato', testo: 'Le piastrelle sono di prima scelta.\n\n- assorbimento ≤ 0,5%\n- classe R10', voce: 'v1' },
      { documento: 'psc', titolo: 'Posa dei pavimenti', testo: 'Rischi: tagli, polveri.', voce: 'v1' },
      { documento: 'manutenzione', titolo: 'Pulizia dei pavimenti in gres', testo: 'Detergenti neutri.' },
    ],
  })
  // il codice del prezzario lo trova Lavoro all'arrivo (comandi-proposte.ts)
  p.analisi![0]!.righe[0]!.trovata = { codice: 'RU.01', desc_short: 'Operaio specializzato', um: 'h', prezzo: 36 }
  return p
}

describe('il pacchetto integrato', () => {
  it('si legge e si controlla: i legami fra voci, analisi e testi devono esistere', () => {
    const p = pacchetto('r')
    expect(p.fonti).toBe('scheda-gres.pdf; foto del campione')
    expect(p.voci[0]!.tavole).toEqual([{ tavola: 'A01 - Pianta piano terra', misura: 'A1' }])
    expect(() => leggiPacchetto({ id: 'x', voci: [{ analisi: 'zz' }] })).toThrow(/non è nel pacchetto/)
    expect(() => leggiPacchetto({ id: 'x', voci: [{ id: 'v', codice: 'A' }], testi: [{ documento: 'psc', titolo: 't', testo: 'x', voce: 'w' }] })).toThrow(/non è nel pacchetto/)
    expect(() => leggiPacchetto({ id: 'x', testi: [{ documento: 'relazione', titolo: 't', testo: 'x' }] })).toThrow(/documento sconosciuto/)
    expect(() => leggiPacchetto({ id: 'x', analisi: [{ descrizione: 'd', um: 'm²', righe: [{ descrizione: 'r' }] }] })).toThrow(/manca la quantità/)
    // un pacchetto di soli testi va bene
    expect(leggiPacchetto({ id: 'x', testi: [{ documento: 'fascicolo', titolo: 't', testo: 'x' }] }).voci).toEqual([])
  })

  it('il prezzo dell\'analisi: righe dal prezzario e dall\'elenco ai loro prezzi, quella dalla scheda tecnica da verificare', () => {
    const { l, rev } = base()
    const p = pacchetto(rev)
    const a = analisiDaProposta(l, rev, p.analisi![0]!)
    expect(a.righe.map((r) => [r.tipo, r.descrizione, r.prezzoUnitario])).toEqual([
      ['manodopera', 'Operaio specializzato', 36], ['materiale', 'Piastrella gres 60×60', 28], ['materiale', 'Massetto di sottofondo', 20],
    ])
    expect(a.righe[0]!.fonte).toEqual({ codice: 'RU.01', regione: 'fantasia', anno: '2026' })
    expect(a.daVerificare).toEqual(['Piastrella gres 60×60: € 28,00 — prezzo letto dall\'assistente (scheda tecnica, listino 2026)'])
    expect(a.righe[1]!.daVerificare).toMatch(/letto dall'assistente/)
    expect(a.righe[0]!.daVerificare).toBeUndefined()
    // (18 + 29,40 + 0,20) × 1,15 × 1,10
    expect(a.prezzo).toBe(60.21)
  })

  it('le misure dalla tavola: la riga resta legata al disegno; una misura senza scala si segnala', () => {
    const { l, rev } = base()
    const p = pacchetto(rev)
    const area = valoreMisura(TAVOLA, TAVOLA.misure[0]!)!
    expect(quantitaProposta(p.voci[0]!, l)).toBeCloseTo(area, 2)
    expect(misureTavolaMancanti(l, p.voci[0]!)).toEqual([])
    const senzaScala = { id: 'v', tavole: [{ tavola: 't1', misura: 'A2' }, { tavola: 'B02', misura: 'A1' }] }
    expect(misureTavolaMancanti(l, senzaScala).map((m) => m.misura)).toEqual(['A2', 'A1'])
  })

  it('accettare una voce: l\'analisi entra e si applica, la voce prende le misure della tavola, i suoi testi vanno fra le specifiche', () => {
    const { l: l0, rev } = base()
    const p = pacchetto(rev)
    let l = aggiungiPacchetto(l0, p)
    expect(contaProposte(l)).toBe(3) // due voci e un testo da solo
    const v1 = p.voci[0]!
    l = accettaProposta(l, rev, p.id, v1, fonteProposta(l, rev, v1)).lavoro

    expect(l.analisi).toHaveLength(1)
    const an = l.analisi[0]!
    expect(an).toMatchObject({ codice: 'AP.01', descrizioneBreve: 'Pavimento in gres porcellanato 60×60 rettificato', um: 'm²' })
    expect(an.note).toBe('Proposta da Claude. resa di posa 2 m²/h')
    expect(an.righe.filter((r) => r.daVerificare)).toHaveLength(1)
    expect(calcolaAnalisi(an).prezzoUnitario).toBe(60.21)

    const r = revisione(l, rev)
    const art = r.articoli.find((x) => x.analisi === an.id)!
    expect(art).toMatchObject({ codice: 'AP.01', origine: 'analisi', prezzo: 60.21 })
    const voce = r.voci.find((x) => x.articolo === art.id)!
    expect(voce.categoria).toBe('Edile · Pavimenti')
    expect(voce.misure[0]!.pdf).toMatchObject({ tavola: 't1', misura: 'm1' })
    expect(quantitaVoce(voce)).toBeCloseTo(valoreMisura(TAVOLA, TAVOLA.misure[0]!)!, 2)

    expect(specificheDi(l).map((s) => [s.documento, s.titolo, s.articolo, s.da])).toEqual([
      ['capitolato', 'Pavimenti in gres porcellanato', 'AP.01', 'Claude'], ['psc', 'Posa dei pavimenti', 'AP.01', 'Claude'],
    ])
    // restano la seconda voce (con l'analisi, già creata) e il testo da solo
    expect(contaProposte(l)).toBe(2)
    expect(l.proposte![0]!.analisi![0]!.creata).toBe(an.id)

    // la seconda voce riusa la stessa analisi e lo stesso articolo
    const v2 = l.proposte![0]!.voci[0]!
    l = accettaProposta(l, rev, p.id, v2, fonteProposta(l, rev, v2)).lavoro
    expect(l.analisi).toHaveLength(1)
    expect(revisione(l, rev).articoli.filter((x) => x.analisi === an.id)).toHaveLength(1)
    expect(revisione(l, rev).voci.map((x) => quantitaVoce(x)).at(-1)).toBe(12)
  })

  it('«Accetta tutto» prende voci, analisi e testi; scartare una voce porta via la sua analisi e i suoi testi', () => {
    const { l: l0, rev } = base()
    const tutto = accettaPacchetto(aggiungiPacchetto(l0, pacchetto(rev)), rev, 'ia-3')
    expect([tutto.voci, tutto.analisi, tutto.testi]).toEqual([2, 0, 3])
    expect(tutto.lavoro.proposte).toBeUndefined()
    expect(specificheDi(tutto.lavoro, 'manutenzione')).toHaveLength(1)
    expect(revisione(tutto.lavoro, rev).voci).toHaveLength(2)

    let l = aggiungiPacchetto(l0, pacchetto(rev))
    l = togliProposta(l, 'ia-3', 'v1')
    const resto = l.proposte![0]!
    expect(resto.voci.map((v) => v.id)).toEqual(['v2'])
    expect(resto.analisi).toHaveLength(1) // la usa ancora v2
    expect(resto.testi!.map((t) => t.titolo)).toEqual(['Pulizia dei pavimenti in gres'])
    l = togliProposta(l, 'ia-3', 'v2')
    expect(l.proposte![0]!.analisi).toBeUndefined()
    expect(contaProposte(l)).toBe(1)
  })

  it('in una revisione chiusa non entra niente', () => {
    const { l: l0, rev } = base()
    const p = pacchetto(rev)
    const l = aggiungiPacchetto(l0, p)
    const chiusa: Lavoro = { ...l, revisioni: l.revisioni.map((r) => ({ ...r, stato: 'chiusa' as const })) }
    expect(() => accettaProposta(chiusa, rev, p.id, p.voci[0]!, fonteProposta(chiusa, rev, p.voci[0]!))).toThrow(/chiusa/)
  })
})

describe('i preventivi di un materiale nell\'analisi', () => {
  it('senza prezzo la riga prende il preventivo più basso; i preventivi restano sulla riga, da verificare', () => {
    const { l, rev } = base()
    const p = leggiPacchetto({
      id: 'ia-prev', da: 'Claude', revisione: rev, fonti: 'preventivi di due ditte',
      analisi: [{
        id: 'a1', descrizione: 'Pavimento in resina', um: 'm²',
        righe: [{
          tipo: 'materiale', descrizione: 'Resina epossidica autolivellante', um: 'm²', quantita: 1,
          preventivi: [
            { ditta: 'Resine di Fantasia srl', numero: '12', data: '01/12/2026', prezzo: 31.5, file: 'prev-12.pdf' },
            { ditta: 'Colori Immaginari spa', prezzo: 29.8 },
          ],
        }],
      }],
      voci: [{ id: 'v1', analisi: 'a1', quantita: 10 }],
    })
    const a = analisiDaProposta(l, rev, p.analisi![0]!)
    expect(a.righe[0]!.prezzoUnitario).toBe(29.8)
    expect(a.righe[0]!.preventivi).toHaveLength(2)
    expect(a.righe[0]!.daVerificare).toMatch(/Colori Immaginari spa \(il più basso di 2\)/)
    expect(fonteDellaRiga(a.righe[0]!)).toBe('preventivo Colori Immaginari spa (il più basso di 2)')

    const l2 = aggiungiPacchetto(l, p)
    const x = accettaProposta(l2, rev, p.id, p.voci[0]!, fonteProposta(l2, rev, p.voci[0]!)).lavoro
    const an = x.analisi.at(-1)!
    expect(an.righe[0]!.preventivi!.map((v) => v.ditta)).toEqual(['Resine di Fantasia srl', 'Colori Immaginari spa'])
    // scegliere l'altro preventivo: il prezzo cambia, la fonte lo dice
    const r = { ...an.righe[0]!, prezzoUnitario: 31.5 }
    expect(preventivoUsato(r)?.ditta).toBe('Resine di Fantasia srl')
    expect(fonteDellaRiga(r)).toBe('preventivo Resine di Fantasia srl, n. 12 del 01/12/2026 (scelto di 2)')
    expect(fonteDellaRiga({ ...r, prezzoUnitario: 30 })).toBe('2 preventivi, prezzo scritto a mano')
  })

  it('un preventivo senza ditta o prezzo si rifiuta', () => {
    const { rev } = base()
    expect(() => leggiPacchetto({ id: 'x', revisione: rev, analisi: [{ id: 'a', descrizione: 'x', um: 'm²', righe: [{ descrizione: 'r', quantita: 1, preventivi: [{ ditta: 'D' }] }] }] }))
      .toThrow(/servono la ditta e il prezzo/)
  })
})
