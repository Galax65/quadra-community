import { describe, it, expect } from 'vitest'
import {
  nuovoLavoro, nuovoComputo, aggiungiArticolo, aggiungiVoce, modificaVoce, revisione, chiudi, cambiaStruttura,
  assegnaStruttura, spostaVoci, spostaVociDi, eliminaVoci, copiaVoci, incollaVoci, appuntiDaArticolo, posizioneDiArrivo, confrontaListino, aggiornaAlListino,
  type Lavoro,
} from '../../src/shared/lavoro'

/**
 * LE VOCI IN GRUPPO: categoria e WBS a più voci, spostamenti in blocco, copia e
 * incolla con le misure (anche in un altro lavoro), aggiornamento al prezzario nuovo.
 */
const D = '01/01/2026'
function computo(): { l: Lavoro; rev: string; v: string[]; a: string[] } {
  let l = nuovoLavoro()
  const r = nuovoComputo(l, { fase: 'esecutivo', data: D }); l = r.lavoro
  const a: string[] = [], v: string[] = []
  for (const [c, p] of [['A.01', 20], ['B.01', 50], ['C.01', 7]] as const) {
    const x = aggiungiArticolo(l, r.id, { codice: c, descrizione: `desc ${c}`, um: 'm', prezzo: p, origine: 'prezzario' }); l = x.lavoro; a.push(x.id)
    const y = aggiungiVoce(l, r.id, { articolo: x.id }); l = y.lavoro; v.push(y.id)
    l = modificaVoce(l, r.id, y.id, { misure: [{ descrizione: `misura ${c}`, l1: 2, l2: 3, quantita: 6 }] })
  }
  return { l, rev: r.id, v, a }
}
const ordine = (l: Lavoro, rev: string, v: string[]): number[] => revisione(l, rev).voci.map((x) => v.indexOf(x.id))

describe('voci in gruppo — struttura e posizione', () => {
  it('categoria e WBS a più voci; undefined lascia com\'è, null toglie', () => {
    const { l, rev, v } = computo()
    let x = assegnaStruttura(l, rev, [v[0], v[2]], { categoria: 'Edificio · Strutture', wbs: '01.02' })
    expect(revisione(x, rev).voci.map((y) => [y.categoria, y.wbs])).toEqual([['Edificio · Strutture', '01.02'], [undefined, undefined], ['Edificio · Strutture', '01.02']])
    x = assegnaStruttura(x, rev, [v[0]], { wbs: null })
    expect(revisione(x, rev).voci[0]).toMatchObject({ categoria: 'Edificio · Strutture' })
    expect(revisione(x, rev).voci[0].wbs).toBeUndefined()
  })

  it('sposta in blocco prima di una voce, o in fondo', () => {
    const { l, rev, v } = computo()
    expect(ordine(spostaVoci(l, rev, [v[1], v[2]], v[0]), rev, v)).toEqual([1, 2, 0])
    expect(ordine(spostaVoci(l, rev, [v[0]], null), rev, v)).toEqual([1, 2, 0])
  })

  it('su e giù di un posto: le scelte scavalcano la vicina', () => {
    const { l, rev, v } = computo()
    expect(ordine(spostaVociDi(l, rev, [v[1], v[2]], -1), rev, v)).toEqual([1, 2, 0])
    expect(ordine(spostaVociDi(l, rev, [v[0]], 1), rev, v)).toEqual([1, 0, 2])
    // già in cima: non si muove
    expect(ordine(spostaVociDi(l, rev, [v[0]], -1), rev, v)).toEqual([0, 1, 2])
  })

  it('toglie più voci, ma non quelle richiamate da una voce che resta', () => {
    const { l, rev, v } = computo()
    expect(revisione(eliminaVoci(l, rev, [v[0], v[1]]), rev).voci).toHaveLength(1)
    const x = modificaVoce(l, rev, v[2], { misure: [{ vediVoce: v[0], quantita: 0 }] })
    expect(() => eliminaVoci(x, rev, [v[0]])).toThrow(/vedi voce/)
    expect(revisione(eliminaVoci(x, rev, [v[0], v[2]]), rev).voci).toHaveLength(1)
  })

  it('in una revisione consegnata non si cambia niente', () => {
    const { l, rev, v } = computo()
    const c = chiudi(l, rev, D)
    expect(() => assegnaStruttura(c, rev, [v[0]], { wbs: '01' })).toThrow(/consegnata/)
  })
})

describe('voci in gruppo — copia e incolla con le misure', () => {
  it('in un altro lavoro: articoli, misure, categoria e descrizioni WBS', () => {
    let { l, rev, v } = computo()
    l = assegnaStruttura(l, rev, [v[0]], { categoria: 'Opere', wbs: '01.02' })
    l = cambiaStruttura(l, rev, (x) => { x.s.wbsNodi = { '01': 'Edificio', '01.02': 'Strutture' } })
    // si copia anche da una revisione consegnata
    l = chiudi(l, rev, D)
    const app = copiaVoci(l, rev, [v[0], v[1]], 'rev.00')
    expect(app.voci.map((x) => x.articolo.codice)).toEqual(['A.01', 'B.01'])

    let altro = nuovoLavoro()
    const r2 = nuovoComputo(altro, { fase: 'esecutivo', data: D }); altro = r2.lavoro
    const out = incollaVoci(altro, r2.id, app)
    const r = revisione(out.lavoro, r2.id)
    expect(out.articoliNuovi).toBe(2)
    expect(r.voci).toHaveLength(2)
    expect(r.voci[0]).toMatchObject({ categoria: 'Opere', wbs: '01.02', misure: [{ descrizione: 'misura A.01', quantita: 6 }] })
    expect(r.struttura?.wbsNodi).toEqual({ '01': 'Edificio', '01.02': 'Strutture' })
    expect(r.voci[0].id).not.toBe(v[0])
  })

  it('lo stesso codice già in elenco: la voce usa quell\'articolo (e il suo prezzo)', () => {
    const { l, rev, v } = computo()
    const app = copiaVoci(l, rev, [v[0]])
    app.voci[0].articolo.prezzo = 99
    const out = incollaVoci(l, rev, app, { dopo: v[0] })
    const r = revisione(out.lavoro, rev)
    expect(out.articoliRiusati).toBe(1)
    expect(r.articoli).toHaveLength(3)
    expect(r.voci[1].articolo).toBe(r.voci[0].articolo)
    expect(r.voci.map((x) => x.id).slice(0, 1)).toEqual([v[0]])
  })

  it('trascinando: le voci entrano prima di quella dove si lasciano, anche in cima', () => {
    const { l, rev, v } = computo()
    const out = incollaVoci(l, rev, copiaVoci(l, rev, [v[2]]), { primaDi: v[0] })
    const r = revisione(out.lavoro, rev)
    expect(r.voci.map((x) => x.id)).toEqual([out.ids[0], v[0], v[1], v[2]])
    const mezzo = revisione(incollaVoci(l, rev, copiaVoci(l, rev, [v[0]]), { primaDi: v[2] }).lavoro, rev)
    expect(mezzo.voci.map((x) => x.id).filter((id) => !v.includes(id))).toHaveLength(1)
    expect(mezzo.voci[2].misure[0]).toMatchObject({ descrizione: 'misura A.01' })
    expect(mezzo.voci[3].id).toBe(v[2])
  })

  it('dove cade una voce trascinata: prima, dopo, sulla testata di un ramo, in fondo', () => {
    const { l, rev, v } = computo()
    const r = revisione(l, rev)
    expect(posizioneDiArrivo(r, { voce: v[1], testa: true, metaAlta: true })).toBe(v[1])
    expect(posizioneDiArrivo(r, { voce: v[1], testa: true, metaAlta: false })).toBe(v[2])
    // su una riga di misura: dopo la sua voce
    expect(posizioneDiArrivo(r, { voce: v[0], testa: false, metaAlta: true })).toBe(v[1])
    expect(posizioneDiArrivo(r, { voce: v[2], testa: true, metaAlta: false })).toBeNull()
    expect(posizioneDiArrivo(r, { testa: true, metaAlta: true, primaDelRamo: v[1] })).toBe(v[1])
    expect(posizioneDiArrivo(r, null)).toBeNull()
  })

  it('un articolo trascinato dal pannello: una voce con una riga di misura vuota; se il codice c\'è già, vale quello', () => {
    const { l, rev, a } = computo()
    const gia = revisione(l, rev).articoli.find((x) => x.id === a[1])!
    const { id: _id, ...art } = gia
    void _id
    const out = incollaVoci(l, rev, appuntiDaArticolo({ ...art, prezzo: 1 }, 'prezzario'), { primaDi: null })
    const r = revisione(out.lavoro, rev)
    expect(out.articoliRiusati).toBe(1)
    expect(r.voci.at(-1)).toMatchObject({ articolo: a[1], misure: [{ descrizione: '', quantita: 0 }] })
    const nuovo = incollaVoci(l, rev, appuntiDaArticolo({ codice: 'Z.09', descrizione: 'Nuovo', um: 'm2', prezzo: 3, origine: 'prezzario' }, 'prezzario', { id: 'pz1', nome: 'Friuli 2026' }))
    expect(revisione(nuovo.lavoro, rev).articoli.find((x) => x.codice === 'Z.09')).toMatchObject({ prezzo: 3 })
    expect(nuovo.lavoro.prezzari.map((p) => p.nome)).toContain('Friuli 2026')
  })

  it('un «vedi voce» resta legato se la voce richiamata viene con lei, altrimenti si scioglie', () => {
    const { l, rev, v } = computo()
    const x = modificaVoce(l, rev, v[1], { misure: [{ vediVoce: v[0], l1: 6, quantita: 6 }] })
    const insieme = incollaVoci(x, rev, copiaVoci(x, rev, [v[0], v[1]]))
    const r = revisione(insieme.lavoro, rev)
    expect(r.voci[4].misure[0].vediVoce).toBe(insieme.ids[0])
    const sola = incollaVoci(x, rev, copiaVoci(x, rev, [v[1]]))
    const m = revisione(sola.lavoro, rev).voci[3].misure[0]
    expect(m.vediVoce).toBeUndefined()
    expect(m.quantita).toBe(6)
  })
})

describe('i prezzi al prezzario nuovo', () => {
  it('per codice (anche con spazi e minuscole): cambiati, mancanti, uguali', () => {
    const { l, rev } = computo()
    const cfr = confrontaListino(revisione(l, rev), [
      { codice: 'a.01 ', prezzo: 21, um: 'm', desc_short: 'desc A.01', ru: 30 },
      { codice: 'B.01', prezzo: 50, um: 'm', desc_short: 'desc B.01' },
    ])
    expect(cfr.cambiati.map((c) => [c.codice, c.attuale, c.nuovo, c.diffPct, c.incMdo])).toEqual([['A.01', 20, 21, 5, 30]])
    expect(cfr.uguali).toBe(1)
    expect(cfr.mancanti.map((m) => m.codice)).toEqual(['C.01'])
  })

  it('applicati: prezzo nello storico, prezzario di provenienza; l\'unità cambiata si segnala', () => {
    const { l, rev } = computo()
    const cfr = confrontaListino(revisione(l, rev), [{ codice: 'A.01', prezzo: 21, um: 'mq', desc_short: 'nuova', declaratoria: 'nuova estesa' }])
    expect(cfr.cambiati[0]).toMatchObject({ umNuova: 'mq', descrizioneNuova: 'nuova', estesaNuova: 'nuova estesa' })
    const x = aggiornaAlListino(l, rev, cfr.cambiati, { nota: 'prezzario 2027', prezzario: { id: 'pkg:r-2027', nome: 'Regione 2027' }, descrizioni: true })
    const a = revisione(x, rev).articoli[0]
    expect(a).toMatchObject({ prezzo: 21, um: 'mq', descrizione: 'nuova', estesa: 'nuova estesa', prezzario: 'pkg:r-2027', prezzoListino: 20 })
    expect(a.storico![0]).toMatchObject({ da: 20, a: 21, nota: 'prezzario 2027' })
    expect(x.prezzari.map((p) => p.id)).toContain('pkg:r-2027')
  })

  it('cambia solo la descrizione estesa: si riconosce, e con «descrizioni» si aggiorna; gli spazi non contano', () => {
    const { l, rev } = computo()
    const righe = [{ codice: 'A.01', prezzo: 20, um: 'm', desc_short: 'desc  A.01', declaratoria: 'testo del 2027' }]
    const cfr = confrontaListino(revisione(l, rev), righe)
    expect(cfr.cambiati[0]).toMatchObject({ estesaNuova: 'testo del 2027', soloTesto: true })
    expect(cfr.cambiati[0]!.descrizioneNuova).toBeUndefined()
    const prezzario = { id: 'pkg:r-2027', nome: 'Regione 2027' }
    const senza = revisione(aggiornaAlListino(l, rev, cfr.cambiati, { nota: 'n', prezzario }), rev).articoli[0]!
    expect(senza.estesa).toBeUndefined()
    const x = aggiornaAlListino(l, rev, cfr.cambiati, { nota: 'n', prezzario, descrizioni: true })
    expect(revisione(x, rev).articoli[0]).toMatchObject({ descrizione: 'desc A.01', estesa: 'testo del 2027' })
    // rifatto il confronto, è allineato
    expect(confrontaListino(revisione(x, rev), righe)).toMatchObject({ cambiati: [], uguali: 1 })
  })

  it('i già allineati si collegano al prezzario nuovo, senza storico; in perizia no', () => {
    const { l, rev } = computo()
    const righe = [{ codice: 'A.01', prezzo: 20, um: 'm', desc_short: 'desc A.01', ru: 25 }]
    const cfr = confrontaListino(revisione(l, rev), righe)
    expect(cfr.allineati).toHaveLength(1)
    const a = revisione(aggiornaAlListino(l, rev, [], { nota: 'n', prezzario: { id: 'pkg:r-2027', nome: 'Regione 2027' }, allineati: cfr.allineati }), rev).articoli[0]!
    expect(a).toMatchObject({ prezzo: 20, prezzario: 'pkg:r-2027', origine: 'prezzario', incMdo: 25 })
    expect(a.storico ?? []).toEqual([])
    expect(confrontaListino({ ...revisione(l, rev), tipo: 'perizia' }, righe).allineati).toEqual([])
  })
})
