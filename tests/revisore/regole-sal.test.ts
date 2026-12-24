/** Gli avanzamenti contro il contratto e contro il SAL prima. Ogni regola scatta, non scatta, e il caso limite. Dati di fantasia. */
import { describe, expect, it } from 'vitest'
import { aggiungiVoce, chiudi, emetti, esaminaLavoro, modificaRigaAvanzamento, modificaVoce, nuovaPerizia, nuovoCre, nuovoSal, nuovoSalFinale, promuoviAContratto, type Avanzamento, type Lavoro } from '../../src/shared/lavoro'
import { controlliDelLavoro } from '../../scripts/mcp/lettura'
import { computoPulito, D } from './_lavori'

const trova = (l: Lavoro, regola: string) => esaminaLavoro(l).aperti.filter((c) => c.regola === regola)
/** Contratto: 100 m³ di scavo e un'altra voce di 20, a 10 €, senza ribasso. */
function contratto(): { l: Lavoro; c: string; v: string; w: string } {
  const p = computoPulito(), b = aggiungiVoce(modificaVoce(p.l, p.rev, p.voce, { quantita: 100 }), p.rev, { articolo: p.art, quantita: 20, categoria: 'Edile' })
  const c = promuoviAContratto(chiudi(b.lavoro, p.rev, D), p.rev, { data: D, ribassoPct: 0 })
  return { l: chiudi(c.lavoro, c.id, D), c: c.id, v: p.voce, w: b.id }
}
/** I SAL con la quantità di ogni voce, emessi tutti meno l'ultimo. */
function sal(k: ReturnType<typeof contratto>, qq: [string, number, number?][]): { l: Lavoro; ids: string[] } {
  let l = k.l; const ids: string[] = []
  qq.forEach(([data, q, w], i) => {
    if (i) l = emetti(l, ids[i - 1]!, qq[i - 1]![0])
    const s = nuovoSal(l, data); ids.push(s.id)
    l = modificaRigaAvanzamento(s.lavoro, s.id, k.v, { quantita: q, misure: [] }); if (w != null) l = modificaRigaAvanzamento(l, s.id, k.w, { quantita: w, misure: [] })
  })
  return { l, ids }
}
const tocca = (l: Lavoro, id: string, x: Partial<Avanzamento>): Lavoro => ({ ...l, avanzamenti: l.avanzamenti.map((a) => (a.id === id ? { ...a, ...x } : a)) })
const G1 = '10/01/2027', G2 = '10/02/2027'

describe('quantità', () => {
  it('oltre il contratto: solo l\'ultimo SAL; la quantità giusta di contratto non scatta', () => {
    const k = contratto(), { l, ids } = sal(k, [[G1, 110], [G2, 120]])
    expect(trova(l, 'sal.oltre-il-contratto')).toEqual([expect.objectContaining({ dove: ids[1], livello: 'avviso', posti: [{ voce: k.v }], testo: expect.stringMatching(/^SAL n\. 2: .*E\.01 120 su 100 m³/) })])
    expect(trova(sal(k, [[G1, 100]]).l, 'sal.oltre-il-contratto')).toEqual([])
    expect(trova(sal(k, [[G1, 100.01]]).l, 'sal.oltre-il-contratto')).toHaveLength(1)
  })
  it('una quantità che diminuisce; uguale no; una voce che sparisce sì', () => {
    const k = contratto()
    expect(trova(sal(k, [[G1, 50], [G2, 40]]).l, 'sal.quantita-diminuita')).toEqual([expect.objectContaining({ posti: [{ voce: k.v }], testo: expect.stringMatching(/SAL n\. 2: .*SAL n\. 1: E\.01 da 50 a 40 m³/) })])
    expect(trova(sal(k, [[G1, 50], [G2, 50]]).l, 'sal.quantita-diminuita')).toEqual([])
    const { l, ids } = sal(k, [[G1, 50, 5], [G2, 60, 5]])
    expect(trova(tocca(l, ids[1]!, { righe: l.avanzamenti[1]!.righe.filter((r) => r.voce !== k.w) }), 'sal.quantita-diminuita')).toEqual([expect.objectContaining({ posti: [{ voce: k.w }] })])
  })
  it('una voce che il contratto non ha: un errore; vuota non conta; quelle del contratto no', () => {
    const { l, ids } = sal(contratto(), [[G1, 50]]), a = l.avanzamenti[0]!
    const con = (quantita: number): Lavoro => tocca(l, ids[0]!, { righe: [...a.righe, { voce: 'estranea', misure: [], quantita }] })
    expect(trova(con(3), 'sal.voce-non-prevista')).toEqual([expect.objectContaining({ livello: 'errore', dove: ids[0] })])
    expect(trova(con(0), 'sal.voce-non-prevista')).toEqual([])
    expect(trova(l, 'sal.voce-non-prevista')).toEqual([])
  })
  it('un certificato negativo; a zero no; positivo no', () => {
    const k = contratto()
    expect(trova(sal(k, [[G1, 50], [G2, 40]]).l, 'sal.certificato-negativo')).toHaveLength(1)
    expect(trova(sal(k, [[G1, 50], [G2, 50]]).l, 'sal.certificato-negativo')).toEqual([])
    expect(trova(sal(k, [[G1, 50], [G2, 60]]).l, 'sal.certificato-negativo')).toEqual([])
  })
})

describe('date', () => {
  it('un SAL con la data prima di quello prima; lo stesso giorno va bene', () => {
    const { l, ids } = sal(contratto(), [[G1, 50], [G2, 60]])
    expect(trova(l, 'sal.date-fuori-sequenza')).toEqual([])
    expect(trova(tocca(l, ids[1]!, { data: '09/01/2027' }), 'sal.date-fuori-sequenza')).toEqual([expect.objectContaining({ livello: 'errore', dove: ids[1] })])
    expect(trova(tocca(l, ids[1]!, { data: G1 }), 'sal.date-fuori-sequenza')).toEqual([])
  })
  it('emesso prima di quello prima: si dice una volta sola', () => {
    const { l, ids } = sal(contratto(), [[G1, 50], [G2, 60]])
    const x = tocca(tocca(l, ids[0]!, { emessoIl: '20/02/2027' }), ids[1]!, { emessoIl: '15/02/2027' })
    expect(trova(x, 'sal.date-fuori-sequenza')).toEqual([expect.objectContaining({ testo: expect.stringContaining('risulta emesso il 15/02/2027') })])
    expect(trova(tocca(x, ids[1]!, { data: '01/01/2027' }), 'sal.date-fuori-sequenza')).toHaveLength(1)
  })
  it('un SAL che legge da una perizia approvata dopo', () => {
    const k = contratto(), p = nuovaPerizia(k.l, { data: G1 })
    const l = chiudi(p.lavoro, p.id, G1), s = nuovoSal(l, G2)
    expect(s.lavoro.avanzamenti[0]!.leggeDa).toBe(p.id)
    expect(trova(s.lavoro, 'sal.date-fuori-sequenza')).toEqual([])
    expect(trova(tocca(s.lavoro, s.id, { data: '09/01/2027' }), 'sal.date-fuori-sequenza')).toEqual([expect.objectContaining({ testo: expect.stringContaining('la perizia da cui legge è approvata il 10/01/2027') })])
    expect(trova(tocca(s.lavoro, s.id, { data: G1 }), 'sal.date-fuori-sequenza')).toEqual([])
  })
  it('emesso prima della sua data; lo stesso giorno no; una bozza no', () => {
    const { l, ids } = sal(contratto(), [[G1, 50], [G2, 60]])
    expect(trova(l, 'sal.emesso-prima-della-data')).toEqual([])
    expect(trova(tocca(l, ids[0]!, { emessoIl: '09/01/2027' }), 'sal.emesso-prima-della-data')).toEqual([expect.objectContaining({ livello: 'errore', testo: expect.stringContaining('certificato di pagamento') })])
    expect(trova(tocca(l, ids[1]!, { data: 'domani' }), 'sal.emesso-prima-della-data')).toEqual([])
  })
})

describe('il certificato finale', () => {
  function finito(): { l: Lavoro; cre: string; v: string } {
    const k = contratto(), s = sal(k, [[G1, 50]]); let l = emetti(s.l, s.ids[0]!, G1)
    const f = nuovoSalFinale(l, G2); l = emetti(modificaRigaAvanzamento(f.lavoro, f.id, k.v, { quantita: 100, misure: [] }), f.id, G2)
    const c = nuovoCre(l, '10/03/2027'); return { l: c.lavoro, cre: c.id, v: k.v }
  }
  it('uguale allo stato finale va bene; diverso è un errore; un centesimo conta', () => {
    const { l, cre, v } = finito()
    expect(trova(l, 'sal.certificato-diverso')).toEqual([])
    const con = (quantita: number): Lavoro => tocca(l, cre, { righe: l.avanzamenti.at(-1)!.righe.map((r) => (r.voce === v ? { ...r, quantita, misure: [] } : r)) })
    expect(trova(con(90), 'sal.certificato-diverso')).toEqual([expect.objectContaining({ livello: 'errore', testo: expect.stringMatching(/900,00 €.*1\.000,00 €/) })])
    expect(trova(con(100.001), 'sal.certificato-diverso')).toHaveLength(1)
  })
  it('una contabilità in ordine non dice niente dei SAL', () => {
    expect(esaminaLavoro(finito().l).aperti.filter((c) => c.regola.startsWith('sal.'))).toEqual([])
  })
})

it('l\'assistente riceve le voci del SAL, col numero del computo', () => {
  const d = controlliDelLavoro(sal(contratto(), [[G1, 110]]).l)
  expect(d.controlli.find((c) => c.regola === 'sal.oltre-il-contratto')).toMatchObject({ area: 'contabilità', voci: [{ articolo: 'E.01', numero: 1 }] })
})
