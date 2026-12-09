/**
 * PARTITE DEL LIBRETTO: l'importo di una voce è la somma degli importi delle sue
 * partite, ognuno arrotondato al centesimo — come negli atti, dove il registro
 * riporta gli importi delle partite del libretto e il SAL somma quelli del
 * registro. Il caso nasce da una verifica su un lavoro reale (dati qui inventati):
 * due partite della stessa voce, 33,28 e 10,08 m² a 2,09 €, fanno 69,56 + 21,07
 * = 90,63; riunite in una sola, 43,36 × 2,09 = 90,62.
 */
import { describe, it, expect } from 'vitest'
import { importoMisure, partiteDelLibretto, type MisurazioneRiga } from '../../src/shared/compositore/misurazioni'
import { eseguitoPartita } from '../../src/tools/contabilita/engine/contabilita'
import {
  nuovoLavoro, nuovoComputo, caricaVoci, chiudi, promuoviAContratto, emetti, nuovoSal, modificaRigaAvanzamento, vigente, importoEseguito,
} from '../../src/shared/lavoro'
import { importaMisureSal, salDaXpwe } from '../../src/shared/lavoro/import-sal'
import type { Partita } from '../../src/tools/contabilita/engine/types'

const m = (quantita: number, extra: Partial<MisurazioneRiga> = {}): MisurazioneRiga => ({ quantita, ...extra })

describe('importo per partite', () => {
  it('una partita sola: quantità × prezzo, come sempre', () => {
    expect(importoMisure([m(33.28), m(10.08)], 2.09, 'm2')).toBe(90.62)
  })
  it('due partite: ciascuna arrotondata, poi sommate', () => {
    expect(importoMisure([m(33.28, { nuovaPartita: true }), m(10.08, { nuovaPartita: true })], 2.09, 'm2')).toBe(90.63)
  })
  it('una partita nuova comincia anche dove cambia il SAL di iscrizione', () => {
    const righe = [m(33.28, { sal: 1 }), m(1, { sal: 1 }), m(10.08)]
    expect(partiteDelLibretto(righe).map((p) => p.length)).toEqual([2, 1])
    expect(importoMisure(righe, 2.09, 'm2')).toBe(Math.round(34.28 * 2.09 * 100) / 100 + Math.round(10.08 * 2.09 * 100) / 100)
  })
  it('le voci in % restano in %', () => {
    expect(importoMisure([m(50, { nuovaPartita: true }), m(30, { nuovaPartita: true })], 1000, '%')).toBe(800)
  })
})

describe('il motore della contabilità usa le partite', () => {
  const p: Partita = { id: 'a', modalita: 'misura', codice: 'X.1', descrizione: 'Sovrapprezzo lastra', um: 'm2', prezzoUnitario: 2.09, qtyProgetto: 50, introdottaSal: 1 }
  it('con le righe del libretto', () => {
    expect(eseguitoPartita(p, { partitaId: 'a', misurazioni: [m(33.28, { nuovaPartita: true }), m(10.08, { nuovaPartita: true })] })).toBe(90.63)
  })
  it('con la sola quantità scritta: quantità × prezzo', () => {
    expect(eseguitoPartita(p, { partitaId: 'a', quantitaProgressiva: 43.36 })).toBe(90.62)
  })
})

describe('Lavoro: import XPWE e SAL successivi', () => {
  const base = () => {
    let l = nuovoLavoro()
    const c = nuovoComputo(l, { fase: 'esecutivo' as never, data: '01/01/2026' }); l = c.lavoro
    l = caricaVoci(l, c.id, [{ articolo: { codice: 'X.1', descrizione: 'Sovrapprezzo lastra', um: 'm2', prezzo: 2.09 }, voce: { misure: [m(50)] } } as never])
    l = chiudi(l, c.id, '01/01/2026')
    return promuoviAContratto(l, c.id, { data: '01/02/2026', ribassoPct: 0 }).lavoro
  }
  it('due partite del file con lo stesso codice restano due partite: 90,63', () => {
    const file = [
      { codice: 'X.1', prezzo: 2.09, um: 'm2', dataMis: '01/03/2026', misurazioni: [m(18.72), m(14.56)] },
      { codice: 'X.1', prezzo: 2.09, um: 'm2', dataMis: '01/03/2026', misurazioni: [m(6.48), m(3.6)] },
    ]
    const e = importaMisureSal(base(), file as never, { giorni: 1e6 })
    const sal = e.lavoro.avanzamenti[0]!
    const riga = sal.righe[0]!
    expect(partiteDelLibretto(riga.misure).length).toBe(2)
    expect(importoEseguito(riga, 2.09, 'm2')).toBe(90.63)
  })
  it('le misure aggiunte nel SAL successivo sono una partita nuova', () => {
    let l = base()
    const s1 = nuovoSal(l, '01/03/2026'); l = s1.lavoro
    const v = vigente(l)!.voci[0]!
    l = modificaRigaAvanzamento(l, s1.id, v.id, { misure: [m(33.28)] })
    l = emetti(l, s1.id, '01/03/2026')
    const s2 = nuovoSal(l, '01/04/2026'); l = s2.lavoro
    const ereditate = l.avanzamenti.find((a) => a.id === s2.id)!.righe[0]!.misure
    l = modificaRigaAvanzamento(l, s2.id, v.id, { misure: [...ereditate, m(10.08)] })
    const riga = l.avanzamenti.find((a) => a.id === s2.id)!.righe[0]!
    expect(importoEseguito(riga, 2.09, 'm2')).toBe(90.63)
  })
})

describe('contabilità a tutto il SAL, da un file', () => {
  const base = () => {
    let l = nuovoLavoro()
    const c = nuovoComputo(l, { fase: 'esecutivo' as never, data: '01/01/2026' }); l = c.lavoro
    l = caricaVoci(l, c.id, [{ articolo: { codice: 'X.1', descrizione: 'Sovrapprezzo lastra', um: 'm2', prezzo: 2.09 }, voce: { misure: [m(50)] } } as never])
    l = chiudi(l, c.id, '01/01/2026')
    return promuoviAContratto(l, c.id, { data: '01/02/2026', ribassoPct: 0 }).lavoro
  }
  // date anteriori al contratto: il raggruppamento per data sbaglierebbe, «a tutto il SAL» no
  const sal1 = [{ codice: 'X.1', prezzo: 2.09, um: 'm2', dataMis: '03/12/2020', misurazioni: [m(33.28)] }]
  const sal2 = [...sal1, { codice: 'X.1', prezzo: 2.09, um: 'm2', dataMis: '19/08/2020', misurazioni: [m(10.08)] }]
  it('le misure del file DIVENTANO quelle del SAL (progressive), con le loro partite', () => {
    let l = base()
    const s1 = nuovoSal(l, '01/03/2026'); l = s1.lavoro
    l = salDaXpwe(l, s1.id, sal1 as never).lavoro
    l = emetti(l, s1.id, '01/03/2026')
    const s2 = nuovoSal(l, '01/04/2026'); l = s2.lavoro
    l = salDaXpwe(l, s2.id, sal2 as never).lavoro
    const riga = l.avanzamenti.find((a) => a.id === s2.id)!.righe[0]!
    expect(riga.misure.map((x) => x.quantita)).toEqual([33.28, 10.08]) // non 33,28 due volte
    expect(importoEseguito(riga, 2.09, 'm2')).toBe(90.63)
  })
  it('un SAL emesso non si sostituisce', () => {
    let l = base()
    const s1 = nuovoSal(l, '01/03/2026'); l = emetti(s1.lavoro, s1.id, '01/03/2026')
    expect(() => salDaXpwe(l, s1.id, sal1 as never)).toThrow(/emesso/)
  })
})

describe('la contabilità in XPWE: andata e ritorno', () => {
  it('una voce per partita, con la data del suo SAL; rilette, stessi importi', async () => {
    const { contabilitaXpwe } = await import('../../src/shared/lavoro/import-sal')
    const { buildXpwe, parseXpwe, xpweToVoci } = await import('../../src/shared/xpwe/xpwe')
    let l = nuovoLavoro()
    const c = nuovoComputo(l, { fase: 'esecutivo' as never, data: '01/01/2026' }); l = c.lavoro
    l = caricaVoci(l, c.id, [{ articolo: { codice: 'X.1', descrizione: 'Sovrapprezzo lastra', um: 'm2', prezzo: 2.09 }, voce: { misure: [m(50)] } } as never])
    l = chiudi(l, c.id, '01/01/2026')
    l = promuoviAContratto(l, c.id, { data: '01/02/2026', ribassoPct: 0 }).lavoro
    const s1 = nuovoSal(l, '01/03/2026'); l = s1.lavoro
    const v = vigente(l)!.voci[0]!
    l = modificaRigaAvanzamento(l, s1.id, v.id, { misure: [m(33.28)] })
    l = emetti(l, s1.id, '01/03/2026')
    const s2 = nuovoSal(l, '01/04/2026'); l = s2.lavoro
    l = modificaRigaAvanzamento(l, s2.id, v.id, { misure: [...l.avanzamenti.find((a) => a.id === s2.id)!.righe[0]!.misure, m(10.08)] })
    const { voci } = contabilitaXpwe(l, s2.id)
    expect(voci.map((x) => [x.qty, x.dataMis])).toEqual([[33.28, '01/03/2026'], [10.08, '01/04/2026']])
    const riletti = xpweToVoci(parseXpwe(buildXpwe(voci)))
    expect(riletti.map((x) => x.dataMis)).toEqual(['01/03/2026', '01/04/2026'])
    const s3 = nuovoSal(emetti(l, s2.id, '01/04/2026'), '01/05/2026')
    const l3 = salDaXpwe(s3.lavoro, s3.id, riletti as never).lavoro
    expect(importoEseguito(l3.avanzamenti.find((a) => a.id === s3.id)!.righe[0]!, 2.09, 'm2')).toBe(90.63)
  })
})
