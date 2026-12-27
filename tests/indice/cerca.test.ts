/** L'indice di Quadra, la parte che cerca (shared/indice/cerca.ts) e le pagine di Lavoro (pagine.ts). */
import { describe, expect, it } from 'vitest'
import { type SchedaIndice, cercaSchede, citaArticolo, dallaAallaZ, lettera, pagineMancanti, chiavePagina, piana, unisci, vicine } from '../../src/shared/indice'
import { impostaContabilita, impostaParti, nuovoLavoro } from '../../src/shared/lavoro'

const S = (titolo: string, x: Partial<SchedaIndice> = {}): SchedaIndice => ({ id: titolo, genere: 'documento', titolo, ...x })
const elenco = [
  S('Fascicolo dell\'opera', { parole: 'sicurezza psc' }),
  S('Piano di sicurezza e coordinamento', { parole: 'psc', sigle: ['psc'], norma: 'All. I.7 art. 22; D.Lgs. 81/2008 art. 100' }),
  S('Certificato di ultimazione dei lavori', { parole: 'fine lavori' }),
  S('Relazione di perizia', { norma: 'art. 120 Codice' }),
  S('Coordinamento', { norma: 'D.Lgs. 81/2008 artt. 90–101' }),
]
const nomi = (t: string): string[] => cercaSchede(elenco, t).map((x) => x.titolo)

describe('cercaSchede', () => {
  it('senza parole non dà niente, nemmeno con le sole parole vuote', () => { expect(nomi('  ')).toEqual([]); expect(nomi('di la')).toEqual([]) })
  it('la sigla porta prima di tutto al suo documento, anche coi punti', () => {
    expect(nomi('PSC')[0]).toBe('Piano di sicurezza e coordinamento')
    expect(nomi('P.S.C.')[0]).toBe('Piano di sicurezza e coordinamento')
  })
  it('trova le altre parole, senza accenti né articoli', () => { expect(nomi('fine dei lavori')).toEqual(['Certificato di ultimazione dei lavori']) })
  it('perdona una lettera, non due', () => {
    expect(nomi('ultimazoine')).toEqual(['Certificato di ultimazione dei lavori'])
    expect(nomi('ultmazine')).toEqual([])
  })
  it('tutte le parole devono esserci', () => { expect(nomi('perizia sicurezza')).toEqual([]) })
  it('cerca l\'articolo, non il numero della legge; anche dentro un intervallo', () => {
    expect(nomi('art. 120')).toEqual(['Relazione di perizia'])
    expect(nomi('art 81')).toEqual([])
    expect(nomi('art. 92')).toEqual(['Coordinamento'])
    expect(citaArticolo('All. I.7 art. 6 c. 7 lett. a', 7)).toBe(false)
    expect(citaArticolo('All. II.14 artt. 3 e 8', 8)).toBe(true)
  })
  it('a pari merito viene prima quello che è già nel lavoro', () => {
    expect(cercaSchede([S('Verbale a'), S('Verbale b', { presente: true })], 'verbale')[0].titolo).toBe('Verbale b')
  })
  it('una lettera: in più, in meno, diversa, scambiata', () => {
    for (const x of ['capitolat', 'capitolatoo', 'capitolito', 'capitoalto']) expect(vicine(x, 'capitolato'), x).toBe(true)
    expect(vicine('capitol', 'capitolato')).toBe(false)
  })
  it('dalla A alla Z, senza badare agli accenti', () => {
    expect(dallaAallaZ([S('Èvento'), S('Zona'), S('Atto')]).map((x) => lettera(x))).toEqual(['A', 'E', 'Z'])
    expect(piana('C.R.E. — Città')).toBe('cre citta')
  })
})

describe('unisci', () => {
  it('lo stesso nome in Lavoro e in Documenti è una riga sola, con le azioni di tutti e due', () => {
    const x = unisci([S('Quadro economico', { genere: 'pagina', no: 'nasce col primo computo' })], [S('Quadro economico', { norma: 'art. 17', azioni: [{ cosa: 'aggiungi', id: 'esecutivo.qe', testo: 'Aggiungi' }] }), S('Altro')])
    expect(x.map((r) => r.titolo)).toEqual(['Quadro economico', 'Altro'])
    expect(x[0]).toMatchObject({ genere: 'pagina', norma: 'art. 17', no: undefined })
    expect(x[0].azioni).toHaveLength(1)
  })
  it('due tappe con lo stesso nome restano due', () => {
    expect(unisci([S('Computo', { id: '1' }), S('Computo', { id: '2' })], [S('Computo', { id: '3' })])).toHaveLength(2)
  })
})

describe('le pagine di Lavoro che non ci sono ancora', () => {
  const di = (l: ReturnType<typeof nuovoLavoro>, k: string) => pagineMancanti(l, new Set()).find((p) => p.id === `pagina:${k}`)!
  it('dicono sempre che cosa si può fare, o perché no', () => {
    for (const l of [nuovoLavoro(), impostaContabilita(nuovoLavoro(), { privato: true }), impostaParti(nuovoLavoro(), ['documenti'])]) {
      for (const p of pagineMancanti(l, new Set())) expect(p.no || p.azioni?.length, p.id).toBeTruthy()
    }
  })
  it('il SAL nasce col contratto, le riserve solo nel pubblico, le parti spente si accendono', () => {
    expect(di(nuovoLavoro(), 'sal').no).toBe('nasce col contratto')
    expect(di(impostaContabilita(nuovoLavoro(), { privato: true }), 'riserve').no).toMatch(/opera pubblica/)
    expect(di(impostaParti(nuovoLavoro(), ['computo']), 'sal').azioni?.[0].id).toBe('parti')
  })
  it('quelle dell\'albero non si ripetono', () => {
    expect(pagineMancanti(nuovoLavoro(), new Set(['qe'])).some((p) => p.id === 'pagina:qe')).toBe(false)
    expect(chiavePagina(null, 'pagina:qe:r1')).toBe('qe')
  })
})
