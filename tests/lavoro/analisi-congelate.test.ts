import { describe, it, expect } from 'vitest'
import {
  nuovoLavoro, nuovoComputo, chiudi, riapri, aggiungiVoce, promuoviAContratto, revisione, analisiDi, nuovaAnalisi, aggiungiRigaAnalisi,
  modificaRigaAnalisi, togliAnalisi, applicaAnalisi, usiAnalisi, analisiDaStampare, analisiDellaRevisione, congelaAnalisi, composizioniPerse, controllaLavoro, modificaAnalisi, type Lavoro,
} from '../../src/shared/lavoro'
import { calcolaAnalisi } from '../../src/shared/compositore/analisi-prezzi'
import { fascicoloAnalisiHTML } from '../../src/tools/computo/engine/analisi-prezzi-report'
import { versoXpwe } from '../../src/tools/lavoro/xpwe'
import { parteLavoro } from '../../scripts/mcp/lettura'

/** La composizione di un prezzo consegnato resta quella: la revisione chiusa tiene la sua copia delle analisi. */
const D = '01/01/2026'
const prezzo = (a: Parameters<typeof calcolaAnalisi>[0]): number => calcolaAnalisi(a).prezzoUnitario

/** rev.02 chiusa con un'analisi a 260 €/m, rev.03 aperta copiata da lei. */
function consegnato(): { l: Lavoro; an: string; r2: string; r3: string } {
  let l = nuovoLavoro()
  const a = nuovaAnalisi(l, { descrizioneBreve: 'Parapetto', um: 'm' }); l = a.lavoro
  l = modificaAnalisi(l, a.id, { speseGeneraliPct: 0, utileImpresaPct: 0 })
  l = aggiungiRigaAnalisi(l, a.id, { tipo: 'manodopera', descrizione: 'Posa originale', um: 'h', quantita: 2, prezzoUnitario: 30 })
  l = aggiungiRigaAnalisi(l, a.id, { tipo: 'materiale', descrizione: 'Parapetto in acciaio', um: 'm', quantita: 1, prezzoUnitario: 200 })
  const r = nuovoComputo(l, { fase: 'PFTE', data: D, numero: 2 }); l = r.lavoro
  const ap = applicaAnalisi(l, a.id, r.id); l = ap.lavoro
  l = aggiungiVoce(l, r.id, { articolo: ap.articolo, quantita: 10 }).lavoro
  l = chiudi(l, r.id, D)
  const n = nuovoComputo(l, { fase: 'esecutivo', data: D, da: r.id }); l = n.lavoro
  return { l, an: a.id, r2: r.id, r3: n.id }
}

describe('le analisi si congelano con la revisione chiusa', () => {
  it('modificata a 224 nella rev.03, la rev.02 dà ancora 260 con le righe originali', () => {
    let { l, an, r2, r3 } = consegnato()
    l = modificaRigaAnalisi(l, an, 1, { prezzoUnitario: 164, descrizione: 'Parapetto alleggerito' })
    l = applicaAnalisi(l, an, r3).lavoro
    expect(analisiDaStampare(l, revisione(l, r2)).map(prezzo)).toEqual([260])
    expect(analisiDaStampare(l, revisione(l, r3)).map(prezzo)).toEqual([224])
    const html = fascicoloAnalisiHTML(analisiDaStampare(l, revisione(l, r2)))
    expect(html).toContain('Parapetto in acciaio'); expect(html).not.toContain('alleggerito')
    expect(versoXpwe(l, revisione(l, r2))[0].analisi!.righe[1].prezzo).toBe(200)
    expect(versoXpwe(l, revisione(l, r3))[0].analisi!.righe[1].prezzo).toBe(164)
    expect((parteLavoro(l, 'analisi', 'rev.02') as { prezzoUnitario: number }[])[0].prezzoUnitario).toBe(260)
    expect((parteLavoro(l, 'analisi', null) as { prezzoUnitario: number }[])[0].prezzoUnitario).toBe(224)
    expect(usiAnalisi(l, an).map((u) => [u.numero, u.congelata])).toEqual([[2, true], [3, false]])
    expect(composizioniPerse(l, revisione(l, r2))).toEqual([])
    // andata e ritorno del file
    const riletto = JSON.parse(JSON.stringify(l)) as Lavoro
    expect(analisiDaStampare(riletto, revisione(riletto, r2)).map(prezzo)).toEqual([260])
  })

  it('eliminata dal lavoro, la revisione chiusa la stampa ancora', () => {
    const { l, an, r2 } = consegnato()
    const x = togliAnalisi(l, an)
    expect(analisiDi(x)).toEqual([])
    expect(analisiDellaRevisione(x, revisione(x, r2)).map(prezzo)).toEqual([260])
  })

  it('il contratto ha la sua copia; riaperta e richiusa, la revisione tiene la composizione del suo prezzo', () => {
    let { l, an, r2 } = consegnato()
    const c = promuoviAContratto(l, r2, { data: D, ribassoPct: 10 })
    const x = modificaRigaAnalisi(c.lavoro, an, 1, { prezzoUnitario: 164 })
    expect(analisiDaStampare(x, revisione(x, c.id)).map(prezzo)).toEqual([260])
    l = modificaRigaAnalisi(l, an, 1, { prezzoUnitario: 164 })
    l = chiudi(riapri(l, r2), r2, D)
    expect(analisiDaStampare(l, revisione(l, r2)).map(prezzo)).toEqual([260])
    // riaperta e riapplicata: vale quella nuova
    l = chiudi(applicaAnalisi(riapri(l, r2), an, r2).lavoro, r2, D)
    expect(analisiDaStampare(l, revisione(l, r2)).map(prezzo)).toEqual([224])
  })

  it('un lavoro di prima: la copia si prende finché l\'analisi compone il prezzo; se no si dice che è persa', () => {
    const { l, an, r2 } = consegnato()
    const vecchio: Lavoro = { ...l, revisioni: l.revisioni.map(({ analisi: _a, ...r }) => r) }
    expect(revisione(congelaAnalisi(vecchio), r2).analisi).toHaveLength(1)
    // la prima modifica congela da sé
    const m = modificaRigaAnalisi(vecchio, an, 1, { prezzoUnitario: 164 })
    expect(analisiDaStampare(m, revisione(m, r2)).map(prezzo)).toEqual([260])
    // già cambiata prima: niente copia inventata, e i Controlli lo dicono
    const perso: Lavoro = { ...m, revisioni: m.revisioni.map(({ analisi: _a, ...r }) => r) }
    const k = congelaAnalisi(perso)
    expect(k).toBe(perso)
    expect(composizioniPerse(k, revisione(k, r2))).toHaveLength(1)
    expect(controllaLavoro(k).some((c) => c.area === 'analisi' && /non è più nel lavoro/.test(c.testo))).toBe(true)
  })
})
