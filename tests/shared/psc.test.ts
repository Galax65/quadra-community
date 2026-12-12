import { describe, it, expect } from 'vitest'
import {
  nuovoLavoro, nuovoComputo, aggiungiArticolo, aggiungiVoce, modificaVoce, type Lavoro,
  impostaCrono, cronoLavoro, cronoDi, modificaFase, revisioneCrono,
  classificaXV, costiSicurezza, riepilogoPsc, uominiGiorno, coefficienteStagionale, giorniLavorativiAnno,
} from '../../src/shared/lavoro'
import { paginaPsc, pscHTML } from '../../src/tools/lavoro/psc-pagina'
import { paginaCrono } from '../../src/tools/lavoro/cronoprogramma-pagina'

/**
 * IL RIEPILOGO PER IL PSC: i costi della sicurezza sono voci del computo (con la
 * sicurezza attivata), raggruppate per voce dell'All. XV 4.1.1; gli uomini-giorno
 * in tre stime; le sezioni 12 e 13. Dati di fantasia.
 */
function lavoro(): Lavoro {
  let l = nuovoLavoro({ oggetto: 'Scuola di prova' })
  const r = nuovoComputo(l, { fase: 'esecutivo', data: '01/01/2026' }); l = r.lavoro
  const righe: [string, string, number, number, number | undefined, boolean][] = [
    // categoria, descrizione, prezzo, quantità, % manodopera, sicurezza
    ['Scavi', 'Scavo di sbancamento', 1000, 12, 20, false],
    ['Murature', 'Muratura in blocchi', 1000, 10, 48, false],
    ['Sicurezza', 'RECINZIONE DI CANTIERE CON RETE METALLICA', 10, 100, undefined, true],
    ['Sicurezza', 'ESTINTORE PORTATILE A POLVERE', 50, 2, undefined, true],
    ['Sicurezza', 'REDAZIONE DEL PIANO OPERATIVO DI SICUREZZA', 300, 1, undefined, true],
    ['Sicurezza', 'Cosa misteriosa', 40, 1, undefined, true],
    ['Sicurezza', 'Nastro bianco e rosso', 5, 10, undefined, false], // in categoria sicurezza ma senza il segno
  ]
  for (const [cat, descr, prezzo, q, inc, sic] of righe) {
    const a = aggiungiArticolo(l, r.id, { codice: descr.slice(0, 6).toUpperCase(), descrizione: descr, um: 'cad', prezzo, origine: 'manuale', ...(inc != null ? { incMdo: inc } : {}), ...(sic ? { sicurezza: true } : {}) }); l = a.lavoro
    const x = aggiungiVoce(l, r.id, { articolo: a.id, quantita: q }); l = modificaVoce(x.lavoro, r.id, x.id, { categoria: cat })
  }
  return impostaCrono(l, { costoOrario: 30, inizio: '20/04/2026' })
}

describe('la voce dell\'All. XV 4.1.1, dalla descrizione', () => {
  it('propone la lettera; prima il titolo, poi la descrizione estesa', () => {
    expect(classificaXV('PONTEGGIO A TELAI PREFABBRICATI')).toBe('a')
    expect(classificaXV('BOX DI CANTIERE USO SPOGLIATOIO')).toBe('a')
    expect(classificaXV('GUANTI PER LAVORI DI SALDATURA')).toBe('b')
    expect(classificaXV('DISPERSORE DI TERRA IN ACCIAIO ZINCATO')).toBe('c')
    expect(classificaXV('CARTELLO CON SEGNALE DI SICUREZZA BIFACCIALE')).toBe('d')
    expect(classificaXV('CASSETTA DI PRONTO SOCCORSO')).toBe('d')
    expect(classificaXV('SOVRAPPREZZO AL PONTEGGIO PER VERIFICA PERIODICA')).toBe('e')
    expect(classificaXV('Analisi: misure per lo sfasamento delle lavorazioni')).toBe('f')
    expect(classificaXV('QUADRO ELETTRICO DI DISTRIBUZIONE DA CANTIERE')).toBe('g')
    expect(classificaXV('LINEA DI ANCORAGGIO SU STRUTTURE PIANE')).toBe('a')
    // il titolo dice che cos'è: la descrizione estesa («compresa la verifica») non lo cambia
    expect(classificaXV('PARAPETTO PROVVISORIO', 'compresa la verifica e la dichiarazione')).toBe('a')
    expect(classificaXV('Voce 12', 'fornitura di estintore portatile')).toBe('d')
    expect(classificaXV('Cosa misteriosa')).toBeNull()
  })
})

describe('i costi della sicurezza, dal computo', () => {
  it('solo le voci con la sicurezza attivata, per lettera; le altre in «non classificate»', () => {
    const l = lavoro()
    const c = costiSicurezza(revisioneCrono(l)!)
    expect(c.voci.map((v) => v.lettera)).toEqual(['a', 'd', 'e', null])
    expect(c.totale).toBe(1000 + 100 + 300 + 40)
    const per = Object.fromEntries(c.perLettera.map((y) => [y.lettera ?? '-', y.importo]))
    expect(per).toMatchObject({ a: 1000, b: 0, d: 100, e: 300, '-': 40 })
    expect(c.nonSegnate).toBe(1)
  })

  it('la lettera scelta a mano vince sulla proposta', () => {
    const l = lavoro()
    const cod = costiSicurezza(revisioneCrono(l)!).voci[3].codice
    const c = costiSicurezza(revisioneCrono(l)!, { [cod]: 'g' })
    expect(c.voci[3]).toMatchObject({ lettera: 'g', proposta: null, aMano: true })
    expect(c.perLettera.some((y) => y.lettera === null)).toBe(false)
  })

  it('il cronoprogramma non ha la sicurezza fra le fasi', () => {
    const e = cronoLavoro(lavoro())!
    // resta solo il nastro, che il segno di sicurezza non ce l'ha: è una lavorazione (e la pagina del PSC lo segnala)
    expect(e.righe.map((r) => [r.titolo, r.importo])).toEqual([['Scavi', 12000], ['Murature', 10000], ['Sicurezza', 50]])
  })
})

describe('gli uomini-giorno e la sezione 12', () => {
  it('B dal costo della manodopera, C da durate × addetti, adottata la maggiore', () => {
    const l = lavoro()
    const u = uominiGiorno(l, cronoLavoro(l)!)
    expect(u.b).toBe(30) // 7.200 € / 240 €
    expect(u.c).toBe(32) // 3×4 + 5×4
    expect(u.adottata).toBe(32)
    expect(u.a).toBeNull()
    expect(u.notifica.serve).toBe(false)
  })

  it('A dalle tipologie di opere, quando le fasi non hanno manodopera', () => {
    let l = lavoro()
    for (const r of cronoLavoro(l)!.righe) l = modificaFase(l, r.fase.id, { incidenza: 0, durataImposta: 2 })
    l = impostaCrono(l, { tipologie: { nuova: 24000 } }) // 40% → 9.600 € / 240 € = 40
    const u = uominiGiorno(l, cronoLavoro(l)!)
    expect(u.b).toBeNull()
    expect(u.a).toBe(40)
    expect(u.adottata).toBe(40)
    expect(u.criterio).toMatch(/A \(tipologie/)
  })

  it('più imprese: coordinatori e notifica obbligatori', () => {
    const l = impostaCrono(lavoro(), { imprese: 3 })
    const u = uominiGiorno(l, cronoLavoro(l)!)
    expect(u.coordinatori.obbligatori).toBe(true)
    expect(u.notifica.perche).toMatch(/lett\. a/)
    expect(cronoLavoro(l)!.notifica.serve).toBe(true)
  })

  it('la maggiorazione stagionale allunga le durate calcolate', () => {
    // 261 giorni feriali, meno 7 feste che nel 2026 cadono in settimana
    expect(giorniLavorativiAnno(2026, { chiusure: [] })).toBe(254)
    const l = impostaCrono(lavoro(), { giorniSfavorevoli: 25 })
    expect(coefficienteStagionale(cronoDi(l))).toBeCloseTo(1 + 25 / 254, 6)
    const e = cronoLavoro(l)!
    expect(e.righe[1].durata).toBe(6) // 5 × 1,0984 → 5,5 → 6
  })
})

describe('le pagine e la stampa', () => {
  const deco = (x: string): string => x.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  const comandiValidi = (h: string): void => {
    const comandi = [...h.matchAll(/on(?:change|click)="([^"]*)"/g)].map((m) => deco(m[1]))
    expect(comandi.length).toBeGreaterThan(3)
    for (const c of comandi) expect(() => new Function(c), c).not.toThrow()
  }

  it('il riepilogo: sezioni 12 e 13, le tre stime, i comandi validi', () => {
    const l = lavoro()
    const h = paginaPsc(l, riepilogoPsc(l))
    for (const t of ['Sezione 12', 'Sezione 13', 'tre stime', 'Notifica preliminare', 'Voci non classificate', 'non hanno il segno']) expect(h).toContain(t)
    expect(h).not.toContain('undefined')
    comandiValidi(h)
  })

  it('senza voci di sicurezza lo dice, e dice dove si scrivono', () => {
    let l = nuovoLavoro()
    const r = nuovoComputo(l, { fase: 'esecutivo', data: '01/01/2026' }); l = r.lavoro
    const a = aggiungiArticolo(l, r.id, { codice: 'A', descrizione: 'Scavo', um: 'm3', prezzo: 10, origine: 'manuale' }); l = a.lavoro
    l = aggiungiVoce(l, r.id, { articolo: a.id, quantita: 5 }).lavoro
    expect(paginaPsc(l, riepilogoPsc(l))).toContain('oneri della sicurezza')
  })

  it('la pagina del cronoprogramma: i campi nuovi e i comandi validi', () => {
    const l = lavoro()
    const h = paginaCrono(l, cronoDi(l), revisioneCrono(l), cronoLavoro(l)!)
    expect(h).toContain("lvCrSet('giorniSfavorevoli'")
    expect(h).toContain("lvApri('pagina:psc')")
    comandiValidi(h)
  })

  it('la stampa: le tabelle delle sezioni 12 e 13 e le voci per lettera', () => {
    const l = lavoro()
    const h = pscHTML(l, riepilogoPsc(l)!, '01/04/2026')
    expect(h).toContain('Riepilogo per il piano di sicurezza e coordinamento')
    expect(h).toContain('Totale dei costi della sicurezza, non soggetti a ribasso')
    expect(h).toContain('RECINZIONE DI CANTIERE')
    expect(h).toContain('Totale voce a)')
    // le frasi (coordinatori, notifica) non stanno in una colonna .num, che non va a capo:
    // schiaccerebbe la prima colonna a una lettera per riga
    expect(h).not.toMatch(/<td class="num">[^<]*[a-zà-ù]{4}[^<]*[a-zà-ù]{4}/)
    expect(h).toContain('<col style="width:46%">')
  })
})
