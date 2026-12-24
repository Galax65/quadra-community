/** I rimedi dei controlli: quando c'è una correzione da proporre, che pacchetto ne esce, quando non c'è. */
import { describe, expect, it } from 'vitest'
import type { Lavoro } from '../../src/shared/lavoro'
import { type Controllo, esaminaLavoro } from '../../src/shared/lavoro/controlli'
import { aggiungiArticolo, aggiungiVoce, chiudi } from '../../src/shared/lavoro/modello'
import { accettaSopra } from '../../src/shared/lavoro/effetto-proposte'
import { aggiungiPacchetto, leggiPacchetto } from '../../src/shared/lavoro/proposte'
import { pacchettoDaRimedi, rimedioDi } from '../../src/shared/revisore/rimedi'
import { computoPulito, lavoriConDifetti, scaffaleDiProva } from './_lavori'

const aperti = (l: Lavoro): Controllo[] => esaminaLavoro(l, { prezzari: scaffaleDiProva }).aperti
const senzaId = (): undefined => undefined

describe('i rimedi dei controlli', () => {
  it('ogni rimedio si compone in un pacchetto che si legge', () => {
    for (const [nome, l] of Object.entries(lavoriConDifetti())) for (const c of aperti(l)) {
      const r = rimedioDi(l, c); if (!r) continue
      const k = pacchettoDaRimedi(l, [c], [{ avviso: c.chiave, ...(r.serve === 'valore' ? { valore: '01/12/2026' } : {}), ...(c.candidate ? { candidata: c.candidate[0]!.codice } : {}) }], senzaId)
      expect(k.senza, `${nome}: ${c.regola}`).toEqual([])
      expect(k.articoli.length + k.modifiche.length + k.campi.length, c.regola).toBeGreaterThan(0)
      if (r.tipo !== 'campo') expect(() => leggiPacchetto({ id: 'x', voci: [], ...k }), c.regola).not.toThrow()
    }
  })
  it('un\'analisi cambiata: il prezzo torna quello che l\'analisi dà', () => {
    const l = lavoriConDifetti().computo!, c = aperti(l).find((x) => x.regola === 'analisi.da-riapplicare')!
    const k = pacchettoDaRimedi(l, [c], [{ avviso: c.chiave }], senzaId)
    expect(k.articoli[0]).toMatchObject({ analisi: 'AN.03', regola: 'analisi.da-riapplicare' })
    const p = leggiPacchetto({ id: 'x', revisione: k.revisione, voci: [], articoli: k.articoli })
    const dopo = accettaSopra(aggiungiPacchetto(l, p), k.revisione!, 'x').lavoro
    expect(aperti(dopo).some((x) => x.chiave === c.chiave)).toBe(false)
  })
  it('una candidata va scelta; tutte le voci dell\'articolo cambiano codice, e le misure restano', () => {
    const p = computoPulito(), a = aggiungiArticolo(p.l, p.rev, { codice: 'NP.01', descrizione: 'Cordolo', um: 'm', prezzo: 9, origine: 'np' })
    let l = aggiungiVoce(a.lavoro, p.rev, { articolo: a.id, quantita: 1 }).lavoro; l = aggiungiVoce(l, p.rev, { articolo: a.id, quantita: 2 }).lavoro
    const c = { regola: 'prezzi.np-gia-nel-prezzario', chiave: 'k', impronta: '', livello: 'avviso', area: 'computo', testo: 'c\'è già', dove: p.rev, articolo: a.id, candidate: ['E.02', 'E.05'].map((codice) => ({ codice, descrizione: 'Cordolo', um: 'm', prezzo: 20, prezzario: 'Fantasia 2026' })) } as unknown as Controllo
    expect(pacchettoDaRimedi(l, [c], [{ avviso: 'k' }], senzaId).senza[0]!.perche).toMatch(/E\.02, E\.05/)
    const k = pacchettoDaRimedi(l, [c], [{ avviso: 'k', candidata: 'e.02' }], () => 'fantasia-2026')
    expect(k.modifiche).toHaveLength(2)
    for (const m of k.modifiche) { expect(m).toMatchObject({ codice: 'E.02', prezzario: 'fantasia-2026' }); expect(m.righe).toBeUndefined() }
  })
  it('niente rimedio dove decide chi computa, né su una revisione chiusa', () => {
    const l = lavoriConDifetti().computo!, zero = aperti(l).find((x) => x.regola === 'prezzi.diverso-dal-prezzario')!
    expect(rimedioDi(l, zero)).toMatchObject({ tipo: 'riporta' })
    expect(rimedioDi({ ...l, revisioni: l.revisioni.map((r) => ({ ...r, stato: 'chiusa' as const })) }, zero)).toBeNull()
    const p = computoPulito(), pulito = chiudi(p.l, p.rev, '02/12/2026')
    for (const c of aperti(pulito)) if (!c.campo) expect(rimedioDi(pulito, c)).toBeNull()
  })
})
