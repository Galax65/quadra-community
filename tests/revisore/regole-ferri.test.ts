/** LE REGOLE DEL FERRO: per ognuna scatta, non scatta, caso limite. Dati di fantasia. */
import { describe, expect, it } from 'vitest'
import { aggiungiArticolo, aggiungiVoce, esaminaLavoro, modificaVoce, nuovoComputo, nuovoLavoro, segnaFerro, type Lavoro, type OpzioniEsame } from '../../src/shared/lavoro'
import { calcolaRigaMisurazione, type MisurazioneRiga } from '../../src/shared/compositore/misurazioni'

type M = Partial<MisurazioneRiga>
function lavoro(mm: M[], ferro: boolean | null = true): Lavoro {
  const c = nuovoComputo(nuovoLavoro({ oggetto: 'Prova' }), { fase: 'esecutivo', data: '01/12/2026' })
  const a = aggiungiArticolo(c.lavoro, c.id, { codice: 'F.1', descrizione: 'Acciaio B450C', um: 'kg', prezzo: 2, origine: 'manuale', ...(ferro == null ? {} : { ferro }) })
  const v = aggiungiVoce(a.lavoro, c.id, { articolo: a.id })
  return modificaVoce(v.lavoro, c.id, v.id, { misure: mm.map((m) => ({ ...m, quantita: calcolaRigaMisurazione(m) })) })
}
const trova = (l: Lavoro, regola: string, o: OpzioniEsame = {}) => esaminaLavoro(l, o).aperti.filter((c) => c.regola === regola)

describe('computo.ferro-diametro', () => {
  const R = 'computo.ferro-diametro'
  it('scatta su un diametro che non esiste', () => {
    const x = trova(lavoro([{ descrizione: 'Ø 16', l1: 2, h: 1.578 }, { descrizione: 'Ø 160', l1: 2, h: 1.578 }]), R)
    expect(x).toHaveLength(1)
    expect(x[0]!.testo).toBe('rev.00, F.1: riga 2, Ø 160. Le barre per cemento armato vanno da 5 a 40 mm.')
    expect(x[0]!.posti).toEqual([{ voce: expect.any(String), riga: 1 }])
  })
  it('non scatta coi diametri buoni, né sulle voci non segnate', () => {
    expect(trova(lavoro([{ descrizione: 'Ø 12', l1: 2, h: 0.888 }]), R)).toEqual([])
    for (const f of [false, null]) expect(trova(lavoro([{ descrizione: 'Ø 160', l1: 2 }], f), R)).toEqual([])
  })
  it('limite: 5 e 40 vanno bene, 4 e 41 no; un titolo senza misure non conta', () => {
    expect(trova(lavoro([{ descrizione: 'Ø 5', l1: 2, h: 0.154 }, { descrizione: 'Ø 40', l1: 2, h: 9.865 }, { descrizione: 'Tubazioni Ø 160' }]), R)).toEqual([])
    expect(trova(lavoro([{ descrizione: 'Ø 4', l1: 2 }, { descrizione: 'Ø 41', l1: 2 }]), R)[0]!.posti).toHaveLength(2)
  })
})

describe('computo.ferro-senza-peso', () => {
  const R = 'computo.ferro-senza-peso'
  it('scatta, anche sulla riga che continua quella di sopra', () => {
    expect(trova(lavoro([{ descrizione: 'Ø 16', n: 4, l1: 3 }, { n: 2, l1: 3 }]), R)[0]!.testo).toBe('rev.00, F.1: righe 1, 2 senza il peso al metro. I metri contano come chili.')
  })
  it('non scatta col peso, né senza un diametro', () => {
    expect(trova(lavoro([{ descrizione: 'Ø 16', l1: 3, h: 1.578 }, { descrizione: 'ferro vario', l1: 120 }]), R)).toEqual([])
  })
  it('limite: il peso scritto nella larghezza vale', () => { expect(trova(lavoro([{ descrizione: 'Ø 16', l1: 3, l2: 1.58 }]), R)).toEqual([]) })
})

describe('computo.ferro-peso', () => {
  const R = 'computo.ferro-peso'
  it('scatta e dice quale sarebbe', () => {
    expect(trova(lavoro([{ descrizione: 'Ø 16', l1: 3, h: 2.466 }]), R)[0]!.testo).toBe('rev.00, F.1: riga 1, Ø 16 a 2,466 kg/m invece di 1,578.')
  })
  it('non scatta col peso giusto o arrotondato a due decimali', () => {
    expect(trova(lavoro([{ descrizione: 'Ø 8', l1: 3, h: 0.4 }, { descrizione: 'Ø 16', l1: 3, h: 1.58 }, { descrizione: 'Ø 16', l1: 3, h: 1.578 }]), R)).toEqual([])
  })
  it('limite: lo scarto si tara', () => {
    const l = lavoro([{ descrizione: 'Ø 16', l1: 3, h: 1.62 }])
    expect(trova(l, R)).toHaveLength(1)
    expect(trova(l, R, { taratura: { parametri: { [R]: { scarto: 5 } } } })).toEqual([])
  })
})

it('una rete si controlla sul suo peso al m², e i fili arrivano a 16 mm', () => {
  const l = lavoro([{ descrizione: 'Rete Ø 8 20x20', l1: 5, l2: 2, h: 3.95 }, { descrizione: 'Rete Ø 8 20x20', l1: 5, l2: 2, h: 0.395 }, { descrizione: 'Rete Ø 8 20x20', l1: 5, l2: 2 }, { descrizione: 'Rete Ø 20 20x20', l1: 5, l2: 2 }])
  expect(trova(l, 'computo.ferro-peso')[0]!.testo).toBe('rev.00, F.1: riga 2, rete Ø 8 20x20 a 0,395 kg/m² invece di 3,95.')
  expect(trova(l, 'computo.ferro-senza-peso')[0]!.testo).toBe('rev.00, F.1: riga 3 senza il peso al m². I m² contano come chili.')
  expect(trova(l, 'computo.ferro-diametro')[0]!.testo).toBe('rev.00, F.1: riga 4, rete Ø 20 20x20. I fili delle reti vanno da 5 a 16 mm.')
  expect(trova(lavoro([{ descrizione: 'Rete Ø 8 20x20', l1: 5, l2: 2, h: 3.95 }]), 'computo.misura-diversa-dalla-descrizione')).toEqual([])
})

it('pesi lontani fra loro non sono «fuori scala»', () => {
  expect(trova(lavoro([20, 20, 20, 20, 6].map((d) => ({ descrizione: `Ø ${d}`, n: 2, l1: 3, h: d === 20 ? 2.466 : 0.222 }))), 'computo.valore-fuori-scala')).toEqual([])
})

it('segnare la voce del ferro si può anche a revisione chiusa, e vale dove c\'è lo stesso articolo', () => {
  const l = lavoro([], null), chiuso: Lavoro = { ...l, revisioni: l.revisioni.map((r) => ({ ...r, stato: 'chiusa' as const })) }
  const id = l.revisioni[0]!.articoli[0]!.id, due: Lavoro = { ...chiuso, revisioni: [...chiuso.revisioni, { ...chiuso.revisioni[0]!, id: 'altra' }] }
  expect(segnaFerro(due, id, true).revisioni.map((r) => r.articoli[0]!.ferro)).toEqual([true, true])
  expect(() => segnaFerro(l, 'boh', true)).toThrow()
})
