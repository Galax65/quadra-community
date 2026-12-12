import { describe, it, expect } from 'vitest'
import {
  nuovoLavoro, nuovoComputo, aggiungiArticolo, aggiungiVoce, modificaVoce, type Lavoro,
  cronoLavoro, impostaCrono, modificaFase, aggiungiFaseLibera, togliFase, spostaFase, cambiaRaggruppamento,
  pasquaISO, festeNazionali, calendarioLavorativo, cronoDi,
} from '../../src/shared/lavoro'

/**
 * IL CRONOPROGRAMMA DAL COMPUTO: le fasi sono i gruppi del computo, la durata
 * viene dal costo della manodopera, le date saltano sabati, domeniche e feste.
 * Dati di fantasia.
 */
function lavoro(): Lavoro {
  let l = nuovoLavoro()
  const r = nuovoComputo(l, { fase: 'esecutivo', data: '01/01/2026' }); l = r.lavoro
  const voci: [string, number, number, number | undefined][] = [
    ['Scavi', 1000, 12, 20], // 12.000 €, manodopera 2.400 €
    ['Murature', 1000, 10, 48], // 10.000 €, manodopera 4.800 €
    ['Impianti', 1000, 5, undefined], // senza % di manodopera
  ]
  for (const [cat, prezzo, q, inc] of voci) {
    const a = aggiungiArticolo(l, r.id, { codice: cat.slice(0, 3), descrizione: cat, um: 'cad', prezzo, origine: 'manuale', ...(inc != null ? { incMdo: inc } : {}) }); l = a.lavoro
    const x = aggiungiVoce(l, r.id, { articolo: a.id, quantita: q }); l = modificaVoce(x.lavoro, r.id, x.id, { categoria: cat })
  }
  // 30 €/h × 8 h × 4 addetti = 960 € al giorno di squadra
  return impostaCrono(l, { costoOrario: 30, inizio: '20/04/2026' })
}

describe('il calendario', () => {
  it('Pasqua e le feste nazionali', () => {
    expect(pasquaISO(2026)).toBe('2026-04-05')
    expect(pasquaISO(2024)).toBe('2024-03-31')
    const f = festeNazionali(2026).map((x) => x.data)
    expect(f).toContain('2026-04-06') // lunedì dell'Angelo
    expect(f).toContain('2026-10-04') // San Francesco, festa dal 2026
    expect(festeNazionali(2025).map((x) => x.data)).not.toContain('2025-10-04')
  })

  it('i giorni lavorativi saltano fine settimana, feste e chiusure', () => {
    const g = calendarioLavorativo('2026-04-03', { chiusure: [{ data: '08/04/2026' }] })
    // ven 3, (Pasquetta lun 6), mar 7, (chiuso mer 8), gio 9
    expect([0, 1, 2].map(g)).toEqual(['2026-04-03', '2026-04-07', '2026-04-09'])
    const s = calendarioLavorativo('2026-04-03', { chiusure: [], sabato: true })
    expect(s(1)).toBe('2026-04-04')
  })
})

describe('le fasi dal computo', () => {
  it('una fase per categoria, la durata dalla manodopera', () => {
    const e = cronoLavoro(lavoro())!
    expect(e.righe.map((r) => r.titolo)).toEqual(['Scavi', 'Murature', 'Impianti'])
    const [scavi, mur, imp] = e.righe
    expect(scavi.incidenza).toBe(20)
    expect(scavi.durata).toBe(3) // 2.400 / 960 = 2,5 → 3
    expect(mur.durata).toBe(5) // 4.800 / 960
    expect(imp.durata).toBeNull()
    expect(imp.avviso).toMatch(/manodopera/)
  })

  it('le date: una dopo l\'altra, nei giorni lavorativi', () => {
    const e = cronoLavoro(lavoro())!
    const [scavi, mur] = e.righe
    expect([scavi.inizio, scavi.fine]).toEqual(['20/04/2026', '22/04/2026'])
    // gio 23, ven 24, (sab 25 e dom 26), lun 27, mar 28, mer 29
    expect([mur.inizio, mur.fine]).toEqual(['23/04/2026', '29/04/2026'])
    expect(e.date?.slice(0, 6)).toEqual(['20/04/2026', '21/04/2026', '22/04/2026', '23/04/2026', '24/04/2026', '27/04/2026'])
  })

  it('la durata imposta vince; senza costo orario si scrive a mano', () => {
    let l = lavoro()
    const id = cronoLavoro(l)!.righe[2].fase.id
    l = modificaFase(l, id, { durataImposta: 4 })
    const e = cronoLavoro(l)!
    expect(e.righe[2].durata).toBe(4)
    expect(e.righe[2].fine).toBe('06/05/2026') // gio 30, (ven 1 maggio, sab, dom), lun 4, mar 5, mer 6
    expect(e.fine).toBe('06/05/2026')
    expect(e.giorniNaturali).toBe(17)
    const senza = cronoLavoro(impostaCrono(l, { costoOrario: null }))!
    expect(senza.righe[0].durata).toBeNull()
    expect(senza.righe[0].avviso).toMatch(/costo orario/)
  })

  it('l\'incidenza scritta a mano sostituisce quella del computo', () => {
    let l = lavoro()
    const id = cronoLavoro(l)!.righe[2].fase.id
    l = modificaFase(l, id, { incidenza: 19.2 }) // 5.000 × 19,2% = 960 → un giorno
    expect(cronoLavoro(l)!.righe[2].durata).toBe(1)
  })
})

describe('precedenze, squadre e sovrapposizioni', () => {
  it('lo sfasamento negativo sovrappone le fasi: sale il massimo di addetti', () => {
    let l = lavoro()
    const [, mur] = cronoLavoro(l)!.righe
    l = modificaFase(l, mur.fase.id, { sfasamento: -1 })
    const e = cronoLavoro(l)!
    expect(e.righe[1].inizio).toBe('22/04/2026')
    expect(e.maxAddetti).toBe(8)
  })

  it('«dall\'inizio» e la fase scelta come precedente', () => {
    let l = lavoro()
    const [scavi, mur, imp] = cronoLavoro(l)!.righe
    l = modificaFase(l, imp.fase.id, { durataImposta: 2, dopo: scavi.fase.id })
    l = modificaFase(l, mur.fase.id, { dopo: '' })
    const e = cronoLavoro(l)!
    expect(e.righe[1].inizio).toBe('20/04/2026')
    expect(e.righe[2].inizio).toBe('23/04/2026')
    expect(e.righe[2].dopoN).toBe(1)
  })

  it('un giro di precedenze non blocca il calcolo', () => {
    let l = lavoro()
    const [scavi, mur] = cronoLavoro(l)!.righe
    l = modificaFase(l, scavi.fase.id, { dopo: mur.fase.id })
    const e = cronoLavoro(l)!
    expect(e.righe.some((r) => r.da == null)).toBe(true)
  })

  it('uomini-giorno e notifica preliminare', () => {
    let l = lavoro()
    let e = cronoLavoro(l)!
    expect(e.uominiGiorno).toBe(3 * 4 + 5 * 4)
    expect(e.uominiGiornoComputo).toBe(30) // 7.200 € / 240 €
    expect(e.notifica.serve).toBe(false)
    const [scavi, , imp] = e.righe
    l = modificaFase(l, scavi.fase.id, { impresa: 'Affidataria' })
    l = modificaFase(l, imp.fase.id, { impresa: 'Impiantista', durataImposta: 2 })
    e = cronoLavoro(l)!
    expect(e.notifica.serve).toBe(true)
    expect(e.notifica.perche).toMatch(/più imprese/)
  })
})

describe('l\'elenco delle fasi', () => {
  it('modificare una fase salva l\'elenco com\'è; una fase libera va in fondo', () => {
    let l = lavoro()
    const [, mur] = cronoLavoro(l)!.righe
    l = modificaFase(l, mur.fase.id, { squadra: 2 })
    expect(cronoDi(l).fasi.map((f) => f.gruppo)).toEqual(['Scavi', 'Murature', 'Impianti'])
    expect(cronoLavoro(l)!.righe[1].durata).toBe(10)
    l = aggiungiFaseLibera(l, 'f1', 'Allestimento del cantiere')
    l = spostaFase(l, 'f1', -1); l = spostaFase(l, 'f1', -1); l = spostaFase(l, 'f1', -1)
    expect(cronoLavoro(l)!.righe.map((r) => r.titolo)[0]).toBe('Allestimento del cantiere')
    l = togliFase(l, 'f1')
    expect(cronoLavoro(l)!.righe.map((r) => r.titolo)).toEqual(['Scavi', 'Murature', 'Impianti'])
  })

  it('un gruppo nuovo nel computo compare in coda; uno sparito resta segnato', () => {
    let l = lavoro()
    const [scavi] = cronoLavoro(l)!.righe
    l = modificaFase(l, scavi.fase.id, { squadra: 3 })
    l = impostaCrono(l, { fasi: [...cronoDi(l).fasi, { id: 'vecchia', gruppo: 'Coperture' }] })
    const e = cronoLavoro(l)!
    const orfana = e.righe.find((r) => r.fase.id === 'vecchia')!
    expect(orfana.orfana).toBe(true)
    expect(orfana.avviso).toMatch(/non è più nel computo/)
  })

  it('cambiare raggruppamento rifà le fasi del computo e tiene quelle libere', () => {
    let l = aggiungiFaseLibera(lavoro(), 'f1', 'Pulizie finali')
    l = cambiaRaggruppamento(l, 'wbs', 1)
    const e = cronoLavoro(l)!
    expect(e.righe.map((r) => r.titolo)).toEqual(['Pulizie finali', '(senza WBS)'])
  })
})

describe('la pagina e la stampa', async () => {
  const { paginaCrono, cronoHTML, ganttHtml } = await import('../../src/tools/lavoro/cronoprogramma-pagina')
  const { revisioneCrono, alberoLavoro, leggiChiusure } = await import('../../src/shared/lavoro')

  it('fasi, Gantt e riepilogo; i nomi con l\'apostrofo non rompono i comandi', () => {
    const l = lavoro()
    const e = cronoLavoro(l)!
    const h = paginaCrono(l, cronoDi(l), revisioneCrono(l), e)
    expect(h).toContain('lvCrFase(')
    expect(h).toContain('lv-gantt__barra')
    expect(h).toContain('Notifica preliminare')
    expect(h).not.toContain('undefined')
    const conApice = modificaFase(l, e.righe[0].fase.id, { titolo: "Opere d'arte" })
    expect(paginaCrono(conApice, cronoDi(conApice), revisioneCrono(conApice), cronoLavoro(conApice)!)).toContain('Opere d&#39;arte')
  })

  it('ogni comando della pagina, letto dal browser, è JavaScript valido (anche con gli apostrofi)', () => {
    let l = lavoro()
    l = modificaFase(l, cronoLavoro(l)!.righe[0].fase.id, { titolo: "Opere d'arte" })
    l = impostaCrono(l, { fasi: cronoDi(l).fasi.map((f, i) => (i === 1 ? { ...f, gruppo: "Muri d'argine" } : f)) })
    const h = paginaCrono(l, cronoDi(l), revisioneCrono(l), cronoLavoro(l)!)
    const deco = (x: string): string => x.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    const comandi = [...h.matchAll(/on(?:change|click)="([^"]*)"/g)].map((m) => deco(m[1]))
    expect(comandi.length).toBeGreaterThan(10)
    for (const c of comandi) expect(() => new Function('lvCrFase', 'lvCrSet', 'lvCrSposta', 'lvCrTogli', 'lvCrNuova', 'lvCrRaggruppa', 'lvCrRiportaGiorni', 'lvCrStampa', c), c).not.toThrow()
    expect(comandi.some((c) => c.includes("lvCrFase('g:Scavi','squadra'"))).toBe(true)
  })

  it('senza computo la pagina lo dice', () => {
    expect(paginaCrono(nuovoLavoro(), cronoDi(nuovoLavoro()), null, null)).toContain('prima crea o importa un computo')
  })

  it('la stampa è un documento con il Gantt in orizzontale', () => {
    const l = lavoro()
    const h = cronoHTML(l, cronoLavoro(l)!, revisioneCrono(l), '01/04/2026')
    expect(h).toContain('Cronoprogramma dei lavori')
    expect(h).toContain('cr-gantt__barra')
    expect(h).toContain('A4 landscape')
    expect(ganttHtml({ ...cronoLavoro(l)!, righe: [] })).toBe('')
  })

  it('la stampa sta in due pagine: le fasi con gli importi, poi il Gantt e il riepilogo; con tante fasi le righe si stringono', async () => {
    const { misureStampaCrono } = await import('../../src/tools/lavoro/cronoprogramma-pagina')
    const l = lavoro()
    const h = cronoHTML(l, cronoLavoro(l)!, revisioneCrono(l), '01/04/2026')
    expect(h.indexOf('class="cr-p1"')).toBeLessThan(h.indexOf('class="cr-p2"'))
    expect(h).toMatch(/\.cr-p2 \{ break-before: page/)
    const poche = misureStampaCrono(5), tante = misureStampaCrono(40)
    expect(poche.r1).toBe(8)
    expect(tante.r1).toBeLessThan(poche.r1)
    expect(tante.rg).toBeLessThan(poche.rg)
    expect(tante.compatta).toBe(true)
    // le righe stanno nello spazio della pagina finché non scendono sotto il minimo leggibile
    expect(misureStampaCrono(30).r1 * 30).toBeLessThanOrEqual(115.01)
    expect(misureStampaCrono(30).rg * 31).toBeLessThanOrEqual(85.01)
  })

  it('nella sidebar, sotto COMPUTO, con la fine presunta', () => {
    const sez = alberoLavoro(lavoro()).find((s) => s.id === 'computo')!
    const n = sez.nodi.find((x) => x.etichetta === 'Cronoprogramma')!
    expect(n.apre).toEqual({ cosa: 'pagina', id: 'cronoprogramma' })
    expect(n.nota).toMatch(/^fine \d\d\/\d\d\/2026$/)
  })

  it('le chiusure si scrivono una per riga', () => {
    expect(leggiChiusure('14/08/2026 ferie\nboh\n24/12/2026')).toEqual({ chiusure: [{ data: '14/08/2026', descrizione: 'ferie' }, { data: '24/12/2026' }], scartate: 1 })
  })
})
