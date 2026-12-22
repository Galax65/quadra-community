import { describe, it, expect } from 'vitest'
import {
  nuovoLavoro, nuovoComputo, aggiungiArticolo, aggiungiVoce, chiudi, revisione, impostaQE, impostaOfferte, promuoviAContratto, contratto, importiContratto, type Lavoro,
} from '../../src/shared/lavoro'
import { alberoLavoro } from '../../src/shared/lavoro/albero'
import { azioniTappa } from '../../src/tools/lavoro/azioni'
import { paginaQE, paginaOfferte } from '../../src/tools/lavoro/progetto-pagine'
import { normalizzaQE } from '../../src/shared/quadro-economico'
import type { VoceComputo } from '../../src/shared/xpwe/xpwe'

/**
 * QUADRO ECONOMICO e OFFERTE di una revisione di computo (portati dal vecchio
 * Computo): i calcoli condivisi, le pagine, e il contratto dall'offerta.
 */
const D = '01/01/2026'
function computo(): { l: Lavoro; id: string; voci: VoceComputo[] } {
  let l = nuovoLavoro()
  const r = nuovoComputo(l, { fase: 'esecutivo', data: D }); l = r.lavoro
  const a = aggiungiArticolo(l, r.id, { codice: 'A.01', descrizione: 'Scavo', um: 'm3', prezzo: 20, origine: 'prezzario' }); l = a.lavoro
  const s = aggiungiArticolo(l, r.id, { codice: 'S.01', descrizione: 'Recinzione', um: 'm', prezzo: 5, origine: 'prezzario', sicurezza: true }); l = s.lavoro
  l = aggiungiVoce(l, r.id, { articolo: a.id, quantita: 100 }).lavoro
  l = aggiungiVoce(l, r.id, { articolo: s.id, quantita: 20 }).lavoro
  const voci: VoceComputo[] = [{ codice: 'A.01', um: 'm3', prezzo: 20, qty: 100 }, { codice: 'S.01', um: 'm', prezzo: 5, qty: 20, sicurezza: true }]
  return { l, id: r.id, voci }
}

describe('il quadro economico', () => {
  it('A dal computo; nessuna somma a disposizione fissa; il totale', () => {
    const { l, id } = computo()
    const h = paginaQE(l, revisione(l, id))
    expect(h).toContain('€ 2.000,00')   // A1
    expect(h).toContain('€ 100,00')     // A2
    expect(h).toContain('Nessuna riga')
    expect(h).toContain('＋ Righe tipiche')
    const l2 = impostaQE(l, id, { ...normalizzaQE(undefined), righeB: [{ codice: 'B1', descrizione: 'IVA', tipo: 'percentuale', valore: 10, base: 'A' }] })
    expect(paginaQE(l2, revisione(l2, id))).toContain('€ 2.310,00')   // 2100 + 210
  })

  it('IVA per categoria: la base «cat:…», e il rimando che non torna è segnato', () => {
    let { l, id } = computo()
    l = { ...l, revisioni: l.revisioni.map((x) => x.id === id ? { ...x, voci: x.voci.map((v, i) => ({ ...v, categoria: i === 0 ? 'Opere edili' : 'Sicurezza' })) } : x) }
    const l2 = impostaQE(l, id, { ...normalizzaQE(undefined), righeB: [
      { codice: 'B1', descrizione: 'IVA edile', tipo: 'percentuale', valore: 10, base: 'cat:Opere edili' },
      { codice: 'B2', descrizione: 'IVA sicurezza', tipo: 'percentuale', valore: 22, base: 'cat:Sicurezza' },
      { codice: 'B3', descrizione: 'Rotta', tipo: 'percentuale', valore: 5, base: 'B9' },
    ] })
    const h = paginaQE(l2, revisione(l2, id))
    expect(h).toContain('€ 200,00')   // 10% di 2.000
    expect(h).toContain('€ 22,00')    // 22% di 100
    expect(h).toContain('non è un dato del quadro')
    expect(h).toContain('＋ IVA per categoria')
    expect(h).toContain('value="cat:Opere edili"')
  })

  it('dalla sidebar: la voce apre il quadro dell\'ultimo computo, gli altri si scelgono dalla pagina', () => {
    const { l, id } = computo()
    const nodi = (x: Lavoro) => alberoLavoro(x).find((s) => s.id === 'computo')!.nodi.filter((n) => n.etichetta === 'Quadro economico')
    expect(nodi(nuovoLavoro())).toEqual([])
    expect(nodi(l)).toEqual([{ apre: { cosa: 'pagina', id: `qe:${id}` }, etichetta: 'Quadro economico', sigla: 'rev.00', nota: '€ 2.100,00' }])
    expect(paginaQE(l, revisione(l, id))).not.toContain('aria-label="Revisione"')
    expect(azioniTappa(l, `pagina:qe:${id}`).map((a) => a !== 'sep' && a.comando)).toEqual([`t:apri:pagina:qe:${id}`, `t:stampa:pagina:qe:${id}`])
    const due = nuovoComputo(chiudi(l, id, D), { fase: 'esecutivo', data: D, da: id })
    expect(nodi(due.lavoro).map((n) => n.apre.id)).toEqual([`qe:${due.id}`])
    expect(paginaQE(due.lavoro, revisione(due.lavoro, id))).toContain(`<option value="${id}" selected>`)
    // dopo il contratto resta quello del computo
    const c = promuoviAContratto(chiudi(due.lavoro, due.id, D), due.id, { data: D })
    expect(nodi(c.lavoro).map((n) => n.apre.id)).toEqual([`qe:${due.id}`])
  })
})

describe('le offerte e il contratto dall\'offerta', () => {
  it('graduatoria al minor prezzo; i prezzi mancanti si dicono', () => {
    const { l, id, voci } = computo()
    const l2 = impostaOfferte(l, id, [
      { id: 'o1', nome: 'Rossi Srl', ribassoPct: 10 },
      { id: 'o2', nome: 'Bianchi Spa', ribassoPct: 15 },
      { id: 'o3', nome: 'Verdi', prezzi: {} },
    ])
    const h = paginaOfferte(l2, revisione(l2, id), voci)
    expect(h).toContain('migliore')
    expect(h).toContain('1 prezzo mancante')
    expect(h).toContain('ribasso 15,0000%')
  })

  it('a computo consegnato, l\'offerta migliore fa il contratto (prezzi per articolo)', () => {
    const { l: l0, id, voci } = computo()
    let l = chiudi(l0, id, D)
    l = impostaOfferte(l, id, [{ id: 'o1', nome: 'Rossi Srl', prezzi: { 'A.01': 18 } }])
    expect(paginaOfferte(l, revisione(l, id), voci)).toContain('lvOffContratto(')
    // quello che fa «→ Contratto»: i prezzi dell'offerta, per articolo
    const r = revisione(l, id)
    const prezziOfferti = Object.fromEntries(r.articoli.filter((a) => !a.sicurezza).map((a) => [a.id, 18]))
    l = promuoviAContratto(l, id, { data: D, offerente: 'Rossi Srl', prezziOfferti }).lavoro
    expect(importiContratto(contratto(l)!)).toMatchObject({ baseAsta: 2000, contrattuale: 1900, ribassoRisultante: 10 })
  })
})
