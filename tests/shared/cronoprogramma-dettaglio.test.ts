import { describe, it, expect } from 'vitest'
import {
  nuovoLavoro, nuovoComputo, aggiungiArticolo, aggiungiVoce, modificaVoce, type Lavoro,
  cronoLavoro, cronoDi, impostaCrono, modificaFase, dettagliaFase, riunisciFase, cambiaRaggruppamento,
  costoOrarioCrono, costoOrarioDa, eOperaioOrario, stimaCostoOrario,
} from '../../src/shared/lavoro'
import { SEP_CATEGORIA } from '../../src/shared/ordine-computo'

/**
 * IL CRONOPROGRAMMA SI FA DA SÉ: il costo orario della manodopera, se non è
 * scritto, è la media degli operai a ora del lavoro (analisi, elenco prezzi,
 * prezzari), così le durate si calcolano subito; e una fase si divide nelle sue
 * sottocategorie, una per una, quando serve più dettaglio. Dati di fantasia.
 */
const cat = (...p: string[]): string => p.join(SEP_CATEGORIA)

function lavoro(operai = true): Lavoro {
  let l = nuovoLavoro()
  const r = nuovoComputo(l, { fase: 'esecutivo', data: '01/01/2026' }); l = r.lavoro
  const voci: [string, string, number, number][] = [
    [cat('Opere edili', 'Scavi'), 'SC', 12000, 20],
    [cat('Opere edili', 'Murature'), 'MU', 10000, 48],
    [cat('Impianti', 'Elettrico'), 'EL', 5000, 30],
  ]
  for (const [c, codice, prezzo, inc] of voci) {
    const a = aggiungiArticolo(l, r.id, { codice, descrizione: codice, um: 'cad', prezzo, origine: 'manuale', incMdo: inc }); l = a.lavoro
    const x = aggiungiVoce(l, r.id, { articolo: a.id, quantita: 1 }); l = modificaVoce(x.lavoro, r.id, x.id, { categoria: c })
  }
  if (operai) {
    // gli operai nell'elenco prezzi (per le economie, o le analisi): 28, 31, 34 €/h → 31
    for (const [codice, d, p] of [['OP1', 'Operaio comune', 28], ['OP2', 'Operaio qualificato', 31], ['OP3', 'Operaio specializzato', 34], ['NO1', 'Nolo di escavatore con operatore', 60]] as const) {
      l = aggiungiArticolo(l, r.id, { codice, descrizione: d, um: 'h', prezzo: p, origine: 'manuale' }).lavoro
    }
  }
  return impostaCrono(l, { inizio: '20/04/2026' })
}

describe('il costo orario della manodopera', () => {
  it('riconosce un operaio a ora, non un nolo né un prezzo a misura', () => {
    expect(eOperaioOrario({ descrizione: 'Operaio specializzato', um: 'ora', prezzo: 34 })).toBe(true)
    expect(eOperaioOrario({ descrizione: 'MANODOPERA Operaio comune', um: 'h', prezzo: 28 })).toBe(true)
    expect(eOperaioOrario({ descrizione: 'Nolo di autocarro con operatore', um: 'h', prezzo: 60 })).toBe(false)
    expect(eOperaioOrario({ descrizione: 'Operaio comune', um: 'mq', prezzo: 28 })).toBe(false)
    expect(eOperaioOrario({ descrizione: 'Operaio comune', um: 'h', prezzo: 0 })).toBe(false)
    expect(costoOrarioDa([{ descrizione: 'Muratura', um: 'mc', prezzo: 300 }], 'x')).toBeNull()
  })

  it('senza costo scritto, è la media degli operai del lavoro, e le durate si calcolano', () => {
    const l = lavoro()
    const s = stimaCostoOrario(l)!
    expect(s.valore).toBe(31)
    expect(s.voci).toHaveLength(3)
    expect(s.fonte).toMatch(/elenco prezzi/)
    const e = cronoLavoro(l)!
    expect(e.righe.every((r) => r.durata != null)).toBe(true)
    expect(e.righe.some((r) => /costo orario/.test(r.avviso || ''))).toBe(false)
    // Opere edili: 2.400 + 4.800 = 7.200 € di manodopera ÷ (31 × 8 × 4 = 992) = 7,26 → 8 giorni
    expect(e.righe[0].durata).toBe(8)
  })

  it('il costo scritto vince sulla stima; svuotato, torna la stima', () => {
    const l = impostaCrono(lavoro(), { costoOrario: 40 })
    expect(costoOrarioCrono(l)).toMatchObject({ valore: 40, scritto: true })
    expect(costoOrarioCrono(impostaCrono(l, { costoOrario: null }))).toMatchObject({ valore: 31, scritto: false })
  })

  it('senza operai nel lavoro, vale quello letto dai prezzari; senza niente, va scritto', () => {
    const l = lavoro(false)
    expect(costoOrarioCrono(l).valore).toBeNull()
    expect(cronoLavoro(l)!.righe[0].avviso).toMatch(/costo orario/)
    const p = impostaCrono(l, { costoOrarioPrezzario: { valore: 30, fonte: 'dal prezzario Prova', voci: ['a', 'b'] } })
    expect(costoOrarioCrono(p).valore).toBe(30)
    expect(cronoLavoro(p)!.righe[0].durata).toBe(8) // 7.200 ÷ 960 = 7,5 → 8
  })
})

describe('le fasi più fini dove servono', () => {
  it('una categoria si divide nelle sue sottocategorie, al suo posto', () => {
    const l = lavoro()
    const prima = cronoLavoro(l)!
    expect(prima.righe.map((r) => [r.titolo, r.sotto])).toEqual([['Opere edili', 2], ['Impianti', 1]])
    const d = dettagliaFase(l, 'Opere edili')
    const e = cronoLavoro(d)!
    expect(e.righe.map((r) => r.titolo)).toEqual(['Scavi', 'Murature', 'Impianti'])
    expect(e.righe[0].padre).toBe('Opere edili')
    expect(e.importoTotale).toBe(prima.importoTotale)
    // le altre restano al primo livello
    expect(e.righe[2].padre).toBeUndefined()
  })

  it('le sottofasi ereditano impresa e squadra; chi seguiva la fase segue l\'ultima sottofase', () => {
    let l = lavoro()
    l = modificaFase(l, 'g:Opere edili', { impresa: 'Edile Prova', squadra: 6 })
    l = modificaFase(l, 'g:Impianti', { dopo: 'g:Opere edili' })
    const d = dettagliaFase(l, 'Opere edili')
    const f = cronoDi(d).fasi
    expect(f.filter((x) => x.gruppo?.startsWith('Opere edili ›')).every((x) => x.impresa === 'Edile Prova' && x.squadra === 6)).toBe(true)
    expect(f.find((x) => x.gruppo === 'Impianti')!.dopo).toBe('g:Opere edili › Murature')
  })

  it('si riunisce com\'era, e chi seguiva una sottofase segue la fase', () => {
    let l = dettagliaFase(lavoro(), 'Opere edili')
    l = modificaFase(l, 'g:Impianti', { dopo: 'g:Opere edili › Scavi' })
    const u = riunisciFase(l, 'Opere edili')
    const e = cronoLavoro(u)!
    expect(e.righe.map((r) => r.titolo)).toEqual(['Opere edili', 'Impianti'])
    expect(cronoDi(u).dettaglio).toEqual([])
    expect(cronoDi(u).fasi.find((x) => x.gruppo === 'Impianti')!.dopo).toBe('g:Opere edili')
  })

  it('un gruppo all\'ultimo livello non si divide; cambiando raggruppamento il dettaglio si azzera', () => {
    const l = dettagliaFase(lavoro(), 'Opere edili')
    expect(dettagliaFase(l, 'Opere edili › Scavi')).toBe(l)
    expect(cronoDi(cambiaRaggruppamento(l, 'categorie', 2)).dettaglio).toEqual([])
  })
})
