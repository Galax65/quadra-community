/** La validità dei prezzari regionali (All. I.14 art. 4): scatta, non scatta, limite. Dati di fantasia. */
import { describe, expect, it } from 'vitest'
import { aggiungiArticolo, aggiungiVoce, chiudi, promuoviAContratto, esaminaLavoro, impostaContabilita, nuovoComputo, nuovoLavoro, registraPrezzario, type DatiContabilita, type Lavoro } from '../../src/shared/lavoro'
import { dataNelTesto, validitaPrezzario } from '../../src/shared/lavoro/validita-prezzario'

function lavoro(anno: string, dc: Partial<DatiContabilita> = {}, pz: object = {}, a: object = {}): Lavoro {
  const P = { id: 'arc:f', nome: `Fantasia ${anno}`, regione: 'Fantasia', anno, ...pz }
  const c = nuovoComputo(registraPrezzario(nuovoLavoro({ oggetto: 'Prova' }), P), { fase: 'esecutivo', data: '01/12/2026' })
  const x = aggiungiArticolo(c.lavoro, c.id, { codice: 'F.1', descrizione: 'Muro', um: 'm²', prezzo: 10, origine: 'prezzario', prezzario: P.id, ...a })
  return impostaContabilita(aggiungiVoce(x.lavoro, c.id, { articolo: x.id, quantita: 1 }).lavoro, dc)
}
const g = (s: string): Date => { const [a, b, c] = s.split('/').map(Number); return new Date(c!, b! - 1, a!) }
const avvisi = (l: Lavoro, oggi?: string) => esaminaLavoro(l, oggi ? { oggi: g(oggi) } : {}).aperti.filter((c) => /^prezzi\.prezzario-(scaduto|in-scadenza)$/.test(c.regola))
const atto = (d: string) => ({ approvazioneProgetto: `delibera n. 12 del ${d}` })

describe('la validità di un prezzario', () => {
  it('fino al 31 dicembre, poi transitorio fino al 30 giugno; la proroga allunga', () => {
    expect(['31/12/2025', '01/01/2026', '30/06/2026', '01/07/2026'].map((d) => validitaPrezzario(2025, g(d)))).toEqual(['valido', 'transitorio', 'transitorio', 'scaduto'])
    expect(validitaPrezzario(2024, g('24/12/2026'), g('31/12/2026'))).toBe('valido')
    expect(validitaPrezzario(2025, g('01/03/2026'), g('30/06/2024'))).toBe('transitorio')
  })
  it('la data si legge dal testo dell\'atto', () => {
    expect(dataNelTesto('delibera n. 12 del 3/7/2026')).toEqual(g('03/07/2026'))
    expect(dataNelTesto('delibera n. 12/2026')).toBeNull()
    expect(dataNelTesto('del 31/02/2026')).toBeNull()
  })
})

describe('prezzi.prezzario-scaduto', () => {
  it('scatta: approvato dopo il 30 giugno, o non approvato e già fuori termine', () => {
    const x = avvisi(lavoro('2025', atto('01/07/2026')))
    expect(x.map((c) => [c.regola, c.livello, c.testo])).toEqual([['prezzi.prezzario-scaduto', 'avviso', 'rev.00: il prezzario 2025 non è più utilizzabile: il progetto è approvato il 01/07/2026, dopo il 30/06/2026.']])
    expect(avvisi(lavoro('2025'), '24/12/2026')[0]!.testo).toMatch(/il termine per approvare il progetto era il 30\/06\/2026/)
  })
  it('non scatta: prezzario dell\'anno, approvato in tempo, proroga, opera privata, senza date', () => {
    expect(avvisi(lavoro('2026'), '24/12/2026')).toEqual([])
    expect(avvisi(lavoro('2025', atto('15/05/2026')), '24/12/2026')).toEqual([])
    expect(avvisi(lavoro('2024', { prorogaPrezzario: 'decreto n. 3 del 06/03/2026, fino al 31/12/2026' }), '24/12/2026')).toEqual([])
    expect(avvisi(lavoro('2020', { privato: true }), '24/12/2026')).toEqual([])
    expect(avvisi(lavoro('2020'))).toEqual([])
  })
  it('limite: il 30 giugno vale ancora; i listini non regionali, i nuovi prezzi e il contratto non si guardano', () => {
    expect(avvisi(lavoro('2025', atto('30/06/2026')))).toEqual([])
    expect(avvisi(lavoro('2020', {}, { regione: 'RFI' }), '24/12/2026')).toEqual([])
    expect(avvisi(lavoro('2020', {}, { regione: undefined, nome: 'Listino del fornitore' }), '24/12/2026')).toEqual([])
    expect(avvisi(lavoro('2020', {}, {}, { origine: 'np' }), '24/12/2026')).toEqual([])
    const l = lavoro('2020'), r = l.revisioni[0]!.id
    expect(avvisi(chiudi(l, r, '02/12/2026'), '24/12/2026')).toEqual([])
    expect(avvisi(promuoviAContratto(chiudi(l, r, '02/12/2026'), r, { data: '02/12/2026', ribassoPct: 5 }).lavoro, '24/12/2026')).toEqual([])
  })
})

describe('prezzi.prezzario-in-scadenza', () => {
  it('scatta da gennaio a giugno, senza approvazione', () => expect(avvisi(lavoro('2025'), '10/02/2026').map((c) => [c.regola, c.livello])).toEqual([['prezzi.prezzario-in-scadenza', 'nota']]))
  it('non scatta col progetto approvato', () => expect(avvisi(lavoro('2025', atto('10/02/2026')), '11/02/2026')).toEqual([]))
  it('limite: il 31 dicembre è ancora valido', () => expect(avvisi(lavoro('2025'), '31/12/2025')).toEqual([]))
})
