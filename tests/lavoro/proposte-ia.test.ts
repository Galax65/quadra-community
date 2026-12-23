/** Le proposte dell'assistente IA nel lavoro (src/shared/lavoro/proposte.ts). Dati di fantasia. */
import { describe, expect, it } from 'vitest'
import {
  accettaProposta, aggiungiPacchetto, aggiungiArticolo, applicaRichiesta, contaProposte, fonteProposta, importiRevisione,
  leggiPacchetto, leggiRichiesta, postoProposta, diSicurezza, nuovoComputo, nuovoLavoro, quantitaVoce, revisione, togliProposta, type Lavoro,
} from '../../src/shared/lavoro'

function base(): { l: Lavoro; rev: string } {
  let l = nuovoLavoro({ oggetto: 'Palestra di Fantasia' })
  const c = nuovoComputo(l, { fase: 'esecutivo', data: '01/12/2026' }); l = c.lavoro
  l = aggiungiArticolo(l, c.id, { codice: 'A.01', descrizione: 'Scavo a sezione', um: 'm³', prezzo: 20, origine: 'prezzario' }).lavoro
  return { l, rev: c.id }
}
const pacchetto = (rev: string) => leggiPacchetto({ id: 'ia-1', da: 'Claude', revisione: rev, voci: [
  { id: 'v1', codice: 'a.01', quantita: 4, nota: 'scavo per la fondazione' },
  { id: 'v2', codice: 'B.07', prezzario: 'pkg:fantasia-2026', misure: [{ descrizione: 'parete', l1: 3, h: 2.5 }, { n: 2, l1: 1, h: 1 }], categoria: 'Edile · Murature' },
  { id: 'v3', descrizione: 'Rimozione del vecchio canestro', um: 'cad', quantita: 2 },
] })

describe('leggiPacchetto', () => {
  it('normalizza e rifiuta i pacchetti senza senso', () => {
    const p = pacchetto('r')
    expect(p.voci[1]!.misure).toEqual([{ descrizione: 'parete', l1: 3, h: 2.5 }, { n: 2, l1: 1, h: 1 }])
    expect(p.voci[0]!.quantita).toBe(4)
    expect(leggiPacchetto({ id: 'x', voci: [{ codice: 'A', quantita: '2,5' }] }).voci[0]!.quantita).toBe(2.5)
    expect(() => leggiPacchetto({ id: 'x', voci: [] })).toThrow(/non propone niente/)
    expect(() => leggiPacchetto({ voci: [{ codice: 'A' }] })).toThrow(/id/)
    expect(() => leggiPacchetto({ id: 'x', voci: [{ quantita: 3 }] })).toThrow(/serve un codice/)
  })
})

describe('dove va a finire la voce', () => {
  const voci = [
    { id: 'v1', codice: 'A.01', quantita: 1, categoria: 'Edile · Scavi', wbs: '01.02', sicurezza: true },
    { id: 'v2', codice: 'A.01', quantita: 1, categoria: 'Edile' },
    { id: 'v3', codice: 'A.01', quantita: 1 },
    { id: 'v4', codice: 'A.01', quantita: 1, categoria: 'Impianti', wbs: '09' },
  ]
  it('categoria, WBS e sicurezza si dicono prima; quello che manca o è nuovo si segnala', () => {
    const { l, rev } = base()
    const r = { ...revisione(l, rev), struttura: { dichiarate: ['Edile · Scavi'], wbsNodi: { '01.02': 'Sottopasso' } } }
    const p = leggiPacchetto({ id: 'x', revisione: rev, voci })
    expect(p.voci.map((v) => postoProposta(r, v))).toEqual([
      { categoria: 'Edile · Scavi', wbs: '01.02', wbsNome: 'Sottopasso', sicurezza: true, manca: [] },
      { categoria: 'Edile', sicurezza: false, manca: ['WBS'] },
      { sicurezza: false, manca: ['categoria', 'WBS'] },
      { categoria: 'Impianti', categoriaNuova: true, wbs: '09', wbsNuova: true, sicurezza: false, manca: [] },
    ])
    // un computo senza categorie né WBS: non c'è niente da segnalare
    expect(postoProposta(revisione(l, rev), p.voci[2]!)).toEqual({ sicurezza: false, manca: [] })
  })
  it('accettata, la voce finisce proprio lì, senza toccare l\'articolo', () => {
    const { l: l0, rev } = base()
    const p = leggiPacchetto({ id: 'x', revisione: rev, voci })
    const l = aggiungiPacchetto(l0, p), v = p.voci[0]!
    const r = revisione(accettaProposta(l, rev, 'x', v, fonteProposta(l, rev, v)).lavoro, rev)
    expect(r.voci[0]).toMatchObject({ categoria: 'Edile · Scavi', wbs: '01.02', sicurezza: true, quantita: 1 })
    expect(diSicurezza(r.voci[0]!, r.articoli[0]!)).toBe(true)
    expect(r.articoli[0]!.sicurezza).toBeFalsy()
  })
})

describe('nel lavoro', () => {
  it('arrivano via richiesta, una volta sola, e si contano', () => {
    const { l, rev } = base()
    const r = leggiRichiesta({ cosa: 'proposte', pacchetto: pacchetto(rev) })
    expect(r?.cosa).toBe('proposte')
    let x = applicaRichiesta(l, r!)
    x = applicaRichiesta(x, r!)
    expect(x.proposte).toHaveLength(1)
    expect(contaProposte(x)).toBe(3)
    expect(leggiRichiesta({ cosa: 'proposte', pacchetto: { id: 'z' } })).toBeNull()
    // le voci del computo non cambiano finché non si accetta
    expect(revisione(x, rev).voci).toHaveLength(0)
  })

  it('accettare: dall\'elenco si riusa l\'articolo; dal prezzario si prendono descrizione e prezzo UFFICIALI; senza codice è un NP senza prezzo', () => {
    const { l: l0, rev } = base()
    const p = pacchetto(rev)
    let l = aggiungiPacchetto(l0, p)
    const [v1, v2, v3] = p.voci as [typeof p.voci[0], typeof p.voci[0], typeof p.voci[0]]

    const f1 = fonteProposta(l, rev, v1, null)
    expect(f1.tipo).toBe('elenco')
    l = accettaProposta(l, rev, p.id, v1, f1).lavoro

    const riga = { codice: 'B.07', desc_short: 'Muratura in blocchi', declaratoria: 'Muratura in blocchi di laterizio, compresa malta', um: 'm²', prezzo: 45, ru: 40 }
    const f2 = fonteProposta(l, rev, v2, riga)
    expect(f2).toEqual({ tipo: 'prezzario', riga, prezzario: 'pkg:fantasia-2026' })
    l = accettaProposta(l, rev, p.id, v2, f2).lavoro

    const f3 = fonteProposta(l, rev, v3, null)
    expect(f3.tipo).toBe('np')
    l = accettaProposta(l, rev, p.id, v3, f3, { quantita: 3 }).lavoro

    const r = revisione(l, rev)
    expect(r.articoli.map((a) => a.codice)).toEqual(['A.01', 'B.07', 'NP.IA.01'])
    const b07 = r.articoli[1]!
    expect(b07).toMatchObject({ descrizione: 'Muratura in blocchi', estesa: 'Muratura in blocchi di laterizio, compresa malta', prezzo: 45, origine: 'prezzario', prezzario: 'pkg:fantasia-2026', incMdo: 40 })
    expect(r.articoli[2]).toMatchObject({ descrizione: 'Rimozione del vecchio canestro', um: 'cad', prezzo: null, origine: 'np' })
    expect(r.voci.map((v) => quantitaVoce(v))).toEqual([4, 9.5, 3])
    expect(r.voci[1]!.categoria).toBe('Edile · Murature')
    expect(importiRevisione(r).totale).toBe(80 + 427.5)
    // tutte accettate: il campo sparisce
    expect(l.proposte).toBeUndefined()
  })

  it('scartare toglie una proposta, o il pacchetto intero', () => {
    const { l: l0, rev } = base()
    const l = aggiungiPacchetto(l0, pacchetto(rev))
    expect(contaProposte(togliProposta(l, 'ia-1', 'v2'))).toBe(2)
    expect(togliProposta(l, 'ia-1').proposte).toBeUndefined()
  })
})
