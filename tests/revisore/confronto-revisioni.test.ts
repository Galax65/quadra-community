/** Due revisioni a confronto: gli effetti sommano alla differenza dei totali, al centesimo. Dati di fantasia ed esempi del repo. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { aggiungiArticolo, aggiungiVoce, chiudi, eliminaVoce, modificaArticolo, importiRevisione, modificaVoce, nuovoComputo, nuovoLavoro, revisione, type Lavoro } from '../../src/shared/lavoro'
import { confrontaRevisioni } from '../../src/shared/revisore/confronto-revisioni'
import { confrontoHTML } from '../../src/shared/revisore/verifica-stampa'
import { parseXpwe } from '../../src/shared/xpwe/xpwe'
import { computoDaXpwe } from '../../src/tools/lavoro/xpwe'
import { computoPulito, D } from './_lavori'

const somma = (c: ReturnType<typeof confrontaRevisioni>): number => Math.round(c.righe.reduce((s, r) => s + r.effetto, 0) * 100) / 100
function due(): { l: Lavoro; a: string; b: string; art: string; voce: string } {
  const p = computoPulito(), c = nuovoComputo(chiudi(p.l, p.rev, D), { da: p.rev, fase: 'esecutivo', data: D })
  return { l: c.lavoro, a: p.rev, b: c.id, art: p.art, voce: p.voce }
}

describe('il confronto', () => {
  it('una revisione appena copiata è uguale', () => {
    const { l, a, b } = due()
    expect(confrontaRevisioni(l, a, b)).toMatchObject({ righe: [], uguali: 1, differenza: 0 })
  })
  it('nuova, tolta e cambiata, dalla differenza più grande', () => {
    const k = due(); let l = modificaVoce(k.l, k.b, k.voce, { quantita: 7 }) // +20
    const n = aggiungiArticolo(l, k.b, { codice: 'N.01', descrizione: 'Nuova', um: 'm', prezzo: 33.33, origine: 'np' })
    l = aggiungiVoce(n.lavoro, k.b, { articolo: n.id, quantita: 3, categoria: 'Edile' }).lavoro // +99,99
    const c = confrontaRevisioni(l, k.a, k.b)
    expect(c.righe.map((r) => [r.tipo, r.effetto])).toEqual([['nuova', 99.99], ['cambiata', 20]])
    expect(c.righe[1]!.che).toEqual(['quantità'])
    expect([c.differenza, somma(c)]).toEqual([119.99, 119.99])
    const via = confrontaRevisioni(eliminaVoce(k.l, k.b, k.voce), k.a, k.b)
    expect(via.righe).toEqual([expect.objectContaining({ tipo: 'tolta', effetto: -50 })])
    // al rovescio cambia il segno
    expect(confrontaRevisioni(l, k.b, k.a).differenza).toBe(-119.99)
  })
  it('il prezzo e la sola descrizione: l\'effetto è zero, ma si dice', () => {
    const k = due()
    expect(confrontaRevisioni(modificaArticolo(k.l, k.b, k.art, { prezzo: 12 }), k.a, k.b).righe[0]).toMatchObject({ che: ['prezzo'], effetto: 10 })
    expect(confrontaRevisioni(modificaArticolo(k.l, k.b, k.art, { descrizione: 'Scavo a mano' }), k.a, k.b).righe[0]).toMatchObject({ che: ['descrizione'], effetto: 0 })
  })
  it('una revisione rifatta da capo si abbina per codice e unità, non per id', () => {
    const p = computoPulito(), c = nuovoComputo(chiudi(p.l, p.rev, D), { fase: 'esecutivo', data: D })
    const a = aggiungiArticolo(c.lavoro, c.id, { codice: 'E.01', descrizione: 'Scavo', um: 'm³', prezzo: 10, origine: 'np' })
    const l = aggiungiVoce(a.lavoro, c.id, { articolo: a.id, quantita: 6, categoria: 'Edile' }).lavoro
    expect(confrontaRevisioni(l, p.rev, c.id).righe).toEqual([expect.objectContaining({ tipo: 'cambiata', che: ['quantità'], effetto: 10 })])
    const altra = { ...l, revisioni: l.revisioni.map((r) => (r.id === c.id ? { ...r, articoli: r.articoli.map((x) => ({ ...x, um: 'm²' })) } : r)) }
    expect(confrontaRevisioni(altra, p.rev, c.id).righe.map((r) => r.tipo).sort()).toEqual(['nuova', 'tolta'])
  })
  it('nel computo dimostrativo, cambiando ogni voce, la somma degli effetti è la differenza dei totali', () => {
    const p = nuovoComputo(nuovoLavoro({ oggetto: 'Esempio' }), { fase: 'esecutivo', data: D })
    const base = computoDaXpwe(p.lavoro, p.id, parseXpwe(readFileSync('esempi/Computo-dimostrativo.xpwe', 'utf8'))).lavoro
    const c = nuovoComputo(chiudi(base, p.id, D), { da: p.id, fase: 'esecutivo', data: D })
    let l = c.lavoro
    revisione(l, c.id).voci.forEach((v, i) => { l = i % 3 === 2 ? eliminaVoce(l, c.id, v.id) : modificaVoce(l, c.id, v.id, { misure: [], quantita: 1.337 * (i + 1) }) })
    const x = confrontaRevisioni(l, p.id, c.id)
    expect(x.righe).toHaveLength(revisione(base, p.id).voci.length)
    expect(somma(x)).toBe(x.differenza)
    expect(x.differenza).toBe(Math.round((importiRevisione(revisione(l, c.id)).totale - 54326.42) * 100) / 100)
    const eff = x.righe.map((r) => Math.abs(r.effetto)); expect(eff).toEqual([...eff].sort((a, b) => b - a))
  })
  it('la stampa ha le voci, gli importi e niente codice dentro i testi', () => {
    const k = due(), l = modificaVoce(modificaArticolo(k.l, k.b, k.art, { descrizione: '<b>Scavo</b>' }), k.b, k.voce, { quantita: 7 })
    const h = confrontoHTML(l, confrontaRevisioni(l, k.a, k.b), D)
    expect(h).toContain('&lt;b&gt;Scavo&lt;/b&gt;'); expect(h).toMatch(/\+ € 20,00/); expect(h).toContain('Voci cambiate (1)')
  })
})
