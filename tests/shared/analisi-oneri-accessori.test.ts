import { describe, it, expect } from 'vitest'
import { calcolaAnalisi, type AnalisiPrezzi } from '../../src/shared/compositore/analisi-prezzi'
import { buildXpwe, parseXpwe, xpweToVoci } from '../../src/shared/xpwe/xpwe'

/**
 * GLI ONERI ACCESSORI delle analisi, come in PriMus: una percentuale sul costo diretto prima
 * delle spese generali. Senza, un'analisi importata da PriMus dava un prezzo più basso di
 * quello dell'elenco. Numeri inventati.
 */
const analisi = (o: Partial<AnalisiPrezzi> = {}): AnalisiPrezzi => ({
  id: 'ap-1', codice: 'NP.01', descrizioneBreve: 'Parapetto di prova', um: 'm',
  righe: [{ tipo: 'materiale', descrizione: 'Acciaio', um: 'kg', quantita: 100, prezzoUnitario: 2 }, { tipo: 'manodopera', descrizione: 'Operaio', um: 'h', quantita: 10, prezzoUnitario: 30 }],
  speseGeneraliPct: 15, utileImpresaPct: 10, quantitaRiferimento: 10, ...o,
})

describe('gli oneri accessori delle analisi', () => {
  it('si applicano al costo diretto, prima delle spese generali', () => {
    const t = calcolaAnalisi(analisi({ oneriAccessoriPct: 3 }))
    expect([t.costoDiretto, t.oneriAccessori, t.speseGenerali, t.subtotale, t.utileImpresa, t.totaleAnalisi]).toEqual([500, 15, 77.25, 592.25, 59.23, 651.48])
    expect(t.prezzoUnitario).toBe(65.15)
    expect(calcolaAnalisi(analisi({ oneriAccessoriPct: 3, arrotondamento: 1 })).prezzoUnitario).toBe(65)
    // senza, come prima
    expect(calcolaAnalisi(analisi()).oneriAccessori).toBe(0)
    expect(calcolaAnalisi(analisi()).totaleAnalisi).toBe(632.5)
  })
  it('passano per l\'XPWE, andata e ritorno', () => {
    const xml = buildXpwe([{ codice: 'NP.01', desc_short: 'Parapetto di prova', um: 'm', prezzo: 65, qty: 1, analisiPrezzi: true,
      analisi: { righe: [{ descrizione: 'Acciaio', um: 'kg', quantita: 100, prezzo: 2, tipo: 'materiale' }], oneriAccessoriPct: 3, speseGeneraliPct: 15, utileImpresaPct: 10, quantitaRiferimento: 10 } }])
    expect(xml).toContain('<OneriAccessoriSc>3')
    const v = xpweToVoci(parseXpwe(xml)).find((x) => x.codice === 'NP.01')!
    expect(v.analisi?.oneriAccessoriPct).toBe(3)
  })
})
