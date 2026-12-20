import { describe, it, expect } from 'vitest'
import {
  aggiungiPratica, computoPratica, datiContabilita, impostaContabilita, modificaPratica, nomePratica, nomeFase, nuovoComputo, nuovoLavoro,
  praticheDi, spostaPratica, titoloAbilitativoDi, titoloValido, togliPratica, TITOLI_ABILITATIVI, type Lavoro,
} from '../../src/shared/lavoro'
import { elencoNomi, intestatari } from '../../src/shared/dati-generali'

/**
 * LE PRATICHE EDILIZIE DEL LAVORO PRIVATO, in fila (L.R. FVG 19/2009): prima una
 * sanatoria, poi la pratica dell'intervento, poi le varianti; il computo è
 * facoltativo. E gli intestatari, più d'uno. Dati di fantasia.
 */
const privato = (): Lavoro => impostaContabilita(nuovoLavoro({ codice: 'PRV2', oggetto: 'Casa di prova', committente: 'Mario Prova', comune: 'Prova' }), { privato: true })

describe('le pratiche edilizie', () => {
  it('i titoli sono quelli della legge regionale FVG, con le sanatorie', () => {
    const ids = TITOLI_ABILITATIVI.map((t) => t.id)
    expect(ids).toEqual(expect.arrayContaining(['libera', 'libera-asseverata', 'scia', 'scia-alternativa', 'pdc', 'pdc-sanatoria', 'scia-sanatoria', 'libera-asseverata-tardiva', 'autotutela']))
    expect(ids).not.toContain('cila')
    for (const t of TITOLI_ABILITATIVI) expect(t.norma, t.id).toMatch(/L\.R\. FVG 19\/2009/)
    expect(TITOLI_ABILITATIVI.find((t) => t.id === 'pdc-sanatoria')!.norma).toMatch(/art\. 49/)
    // la CILA di un lavoro di prima è la comunicazione asseverata dell'art. 16 bis
    expect(titoloValido('cila')).toBe('libera-asseverata')
  })

  it('senza pratiche è edilizia libera; nel pubblico non ci sono', () => {
    expect(praticheDi(privato())).toEqual([])
    expect(titoloAbilitativoDi(privato())).toBe('libera')
    const pub = nuovoLavoro({ codice: 'PUB', oggetto: 'x' })
    expect(praticheDi(pub)).toEqual([])
    expect(titoloAbilitativoDi(pub)).toBeUndefined()
  })

  it('in fila: sanatoria, poi permesso di costruire; il titolo del lavoro è l\'ultimo', () => {
    let l = privato()
    const a = aggiungiPratica(l, 'pdc-sanatoria', { nome: 'Sanatoria della tettoia' }); l = a.lavoro
    const b = aggiungiPratica(l, 'pdc'); l = b.lavoro
    expect(praticheDi(l).map((p) => p.tipo)).toEqual(['pdc-sanatoria', 'pdc'])
    expect(titoloAbilitativoDi(l)).toBe('pdc')
    expect(nomePratica(l, praticheDi(l)[0])).toBe('Sanatoria della tettoia')
    l = spostaPratica(l, b.id, -1)
    expect(praticheDi(l).map((p) => p.id)).toEqual([b.id, a.id])
    l = modificaPratica(l, a.id, { estremi: 'prot. n. 1 del 01/01/2027', nome: '' })
    expect(praticheDi(l).find((p) => p.id === a.id)).toEqual({ id: a.id, tipo: 'pdc-sanatoria', estremi: 'prot. n. 1 del 01/01/2027' })
    l = togliPratica(l, b.id)
    expect(praticheDi(l).map((p) => p.id)).toEqual([a.id])
    // il vecchio titolo unico non resta accanto alle pratiche
    expect(datiContabilita(l).titoloAbilitativo).toBeUndefined()
  })

  it('due pratiche dello stesso tipo senza nome si numerano', () => {
    let l = privato()
    l = aggiungiPratica(l, 'scia').lavoro
    l = aggiungiPratica(l, 'scia').lavoro
    expect(praticheDi(l).map((p) => nomePratica(l, p))).toEqual(['SCIA 1', 'SCIA 2'])
  })

  it('l\'edilizia libera non è una pratica', () => {
    expect(() => aggiungiPratica(privato(), 'libera')).toThrow()
  })

  it('un lavoro con il titolo unico di prima si legge come una pratica', () => {
    const l = impostaContabilita(privato(), { titoloAbilitativo: 'scia' })
    expect(praticheDi(l)).toEqual([{ id: 'pratica1', tipo: 'scia' }])
  })

  it('il computo è facoltativo: se c\'è, è una revisione del lavoro', () => {
    let l = privato()
    const { lavoro, id } = aggiungiPratica(l, 'scia'); l = lavoro
    expect(computoPratica(l, praticheDi(l)[0])).toBeNull()
    const c = nuovoComputo(l, { fase: 'PFTE', data: '01/01/2027' }); l = c.lavoro
    l = modificaPratica(l, id, { computo: c.id })
    expect(computoPratica(l, praticheDi(l)[0])?.id).toBe(c.id)
  })

  it('nel privato il primo livello del computo è lo studio di fattibilità', () => {
    expect(nomeFase('PFTE', true)).toBe('Fattibilità')
    expect(nomeFase('PFTE', false)).toBe('PFTE')
    expect(nomeFase('esecutivo', true)).toBe('Esecutivo')
  })
})

describe('più intestatari', () => {
  it('il committente, poi gli altri, senza doppioni', () => {
    expect(intestatari({ committente: 'Mario Prova', altriIntestatari: 'Anna Prova; Luca Prova\nMario Prova' })).toEqual(['Mario Prova', 'Anna Prova', 'Luca Prova'])
    expect(elencoNomi(['Mario Prova'])).toBe('Mario Prova')
    expect(elencoNomi(['Mario Prova', 'Anna Prova'])).toBe('Mario Prova e Anna Prova')
    expect(elencoNomi(['A', 'B', 'C'])).toBe('A, B e C')
  })
})
