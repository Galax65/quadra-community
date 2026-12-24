/**
 * LA PROVA DEL REVISORE: lo stesso computo, prima in ordine e poi con venti errori messi apposta,
 * uno alla volta e tutti insieme. In ordine: nessun avviso. Con gli errori: ognuno al suo posto.
 * Dati di fantasia, prezzario compreso.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { aggiungiArticolo, aggiungiVoce, esaminaLavoro, nuovoComputo, nuovoLavoro, registraPrezzario, type Articolo, type Lavoro, type ScaffaleControlli, type Voce } from '../../src/shared/lavoro'
import { calcolaRigaMisurazione, type MisurazioneRiga } from '../../src/shared/compositore/misurazioni'
import { parseXpwe } from '../../src/shared/xpwe/xpwe'
import { computoDaXpwe } from '../../src/tools/lavoro/xpwe'

const P = { id: 'arc:f-2026', nome: 'Fantasia 2026', regione: 'Fantasia', anno: '2026' }, VECCHIO = { id: 'arc:f-2025', nome: 'Fantasia 2025', regione: 'Fantasia', anno: '2025' }
/** codice, unità, prezzo, breve, estesa, categoria, righe [descrizione, n, l1, l2, h] */
const VOCI: [string, string, number, string, string, string, [string, number | null, number | null, number | null, number | null][]][] = [
  ['A.01', 'm³', 9.5, 'Scavo di sbancamento con mezzi meccanici', 'Scavo in terreno di qualsiasi natura, esclusa la roccia, escluso il trasporto a rifiuto.', 'Scavi', [['platea', null, 20, 10, 0.6], ['rampa', null, 8, 3, 0.4]]],
  ['A.02', 'm³', 14, 'Trasporto e conferimento a discarica del terreno', '', 'Scavi', [['volume di scavo', null, 129.6, null, null]]],
  ['A.03', 'm³', 45, 'Demolizione di muratura in mattoni', 'Compreso l\'abbassamento al piano di carico.', 'Scavi', [['muretto', null, 12, 0.3, 1.1]]],
  ['B.01', 'm³', 110, 'Calcestruzzo magro per sottofondi, spessore 10 cm', '', 'Strutture', [['platea', null, 20, 10, 0.1]]],
  ['B.02', 'm³', 165, 'Calcestruzzo per fondazioni C25/30 XC2', '', 'Strutture', [['platea', null, 20, 10, 0.4], ['superficie dei plinti × altezza', null, 6.5, null, 0.5]]],
  ['B.03', 'm²', 32, 'Casseri per fondazioni', '', 'Strutture', [['bordo lungo', 2, 20, null, 0.4], ['bordo corto', 2, 10, null, 0.4]]],
  ['B.04', 'kg', 1.9, 'Acciaio per cemento armato B450C', '', 'Strutture', [['da calcolo', null, 6400, null, null]]],
  ['C.01', 'm²', 48, 'Muratura in blocchi di laterizio, spessore 30 cm', '', 'Finiture', [['nord', null, 20, null, 2.7], ['sud', null, 20, null, 2.7], ['est', null, 10, null, 2.7], ['ovest', null, 10, null, 2.7], ['a dedurre porte', -3, 0.9, null, 2.1]]],
  ['C.02', 'm²', 19, 'Intonaco civile per interni', '', 'Finiture', [['piano terra', null, 60, null, 2.7]]],
  ['C.02', 'm²', 19, 'Intonaco civile per interni', '', 'Finiture', [['piano primo', null, 60, null, 2.7]]],
  ['C.03', 'm²', 7, 'Tinteggiatura con idropittura per interni', '', 'Finiture', [['come intonaco', 2, 60, null, 2.7]]],
  ['C.04', 'm²', 62, 'Isolamento a cappotto in lana di roccia', '', 'Finiture', [['facciate', null, 48, null, 5.4]]],
  ['C.05', 'm²', 11, 'Ponteggio metallico di facciata', '', 'Finiture', [['facciate', null, 62, null, 6]]],
  ['C.06', 'm', 26, 'Cordolo in calcestruzzo vibrocompresso', '', 'Esterni', [['vialetto', 2, 15, null, null]]],
  ['C.07', 'cad', 140, 'Pozzetto prefabbricato 40x40', '', 'Esterni', [['cortile', 4, null, null, null]]],
  ['C.08', 'cad', 190, 'Pozzetto prefabbricato 60x60', '', 'Esterni', [['cortile', 2, null, null, null]]],
  ['S.01', 'a corpo', 1800, 'Costi della sicurezza da PSC', '', 'Sicurezza', [['come da PSC', 1, null, null, null]]],
]
const righe = VOCI.map(([codice, um, prezzo, desc_short, declaratoria]) => ({ codice, um, prezzo, desc_short, declaratoria }))
const prezzari: ScaffaleControlli = { disponibili: [P], righe: (id) => (id === P.id ? righe : null) }

interface Bozza { articoli: Partial<Articolo>[]; voci: { a: number; v: Partial<Voce> }[] }
const riga = ([descrizione, n, l1, l2, h]: (typeof VOCI)[number][6][number]): MisurazioneRiga => ({ descrizione, n, l1, l2, h, quantita: calcolaRigaMisurazione({ n, l1, l2, h }) })
function inOrdine(): Bozza {
  const articoli: Partial<Articolo>[] = [], voci: Bozza['voci'] = []
  for (const [codice, um, prezzo, descrizione, estesa, categoria, mm] of VOCI) {
    let a = articoli.findIndex((x) => x.codice === codice)
    if (a < 0) a = articoli.push({ codice, um, prezzo, descrizione, ...(estesa ? { estesa } : {}), origine: 'prezzario', prezzario: P.id, incMdo: 30, ...(codice === 'S.01' ? { sicurezza: true } : {}) }) - 1
    voci.push({ a, v: { categoria, misure: mm.map(riga) } })
  }
  return { articoli, voci }
}
function lavoro(b: Bozza): Lavoro {
  const c = nuovoComputo(registraPrezzario(registraPrezzario(nuovoLavoro({ oggetto: 'Scuola di Fantasia', committente: 'Comune di Fantasia', comune: 'Fantasia', progettista: 'Ing. Prova', cup: 'X', rup: 'Geom. Prova' }), VECCHIO), P), { fase: 'esecutivo', data: '01/12/2026' })
  let l = c.lavoro
  const ids = b.articoli.map((a) => { const x = aggiungiArticolo(l, c.id, a as Omit<Articolo, 'id'>); l = x.lavoro; return x.id })
  for (const { a, v } of b.voci) {
    const n = aggiungiVoce(l, c.id, { articolo: ids[a] ?? ids[0]!, ...(v.categoria ? { categoria: v.categoria } : {}) })
    l = { ...n.lavoro, revisioni: n.lavoro.revisioni.map((r) => ({ ...r, voci: r.voci.map((y) => (y.id === n.id ? { ...y, ...v, ...(ids[a] ? {} : { articolo: 'sparito' }) } : y)) })) }
  }
  return l
}
const esiti = (l: Lavoro) => esaminaLavoro(l, { prezzari }).aperti
const A = (b: Bozza, codice: string): Partial<Articolo> => b.articoli.find((a) => a.codice === codice)!
const V = (b: Bozza, codice: string): Partial<Voce> => b.voci.find((v) => b.articoli[v.a]?.codice === codice)!.v
const R = (b: Bozza, codice: string, i: number, x: Partial<MisurazioneRiga>): void => { const v = V(b, codice); v.misure = v.misure!.map((m, j) => { const y = { ...m, ...x }; return i === j ? { ...y, quantita: calcolaRigaMisurazione(y) } : m }) }
const togli = (b: Bozza, codice: string): void => { b.voci = b.voci.filter((v) => b.articoli[v.a]?.codice !== codice) }
const altra = (b: Bozza, a: Partial<Articolo>, ...mm: Parameters<typeof riga>[0][]): void => { b.voci.push({ a: b.articoli.push({ origine: 'prezzario', prezzario: P.id, incMdo: 30, ...a }) - 1, v: { categoria: 'Esterni', misure: mm.map(riga) } }) }

/** L'errore, la regola che lo deve dire, e di che cosa deve parlare. */
const ERRORI: [string, string, RegExp, (b: Bozza) => void][] = [
  ['un volume con due fattori', 'computo.um-incompatibile', /A\.01.*riga 2/, (b) => R(b, 'A.01', 1, { h: null })],
  ['una superficie con tre dimensioni', 'computo.um-incompatibile', /C\.02.*riga 1/, (b) => R(b, 'C.02', 0, { l2: 0.3 })],
  ['una voce a corpo misurata', 'computo.corpo-con-misure', /S\.01/, (b) => R(b, 'S.01', 0, { l1: 12, l2: 4 })],
  ['la virgola sbagliata', 'computo.valore-fuori-scala', /C\.01, riga 3.*27.*2,7/, (b) => R(b, 'C.01', 2, { h: 27 })],
  ['una detrazione troppo grande', 'computo.detrazione-maggiore', /C\.06/, (b) => { V(b, 'C.06').misure!.push(riga(['a dedurre', -1, 150, null, null])) }],
  ['lo spessore diverso dalla descrizione', 'computo.misura-diversa-dalla-descrizione', /B\.01.*0,1 m.*0,2/, (b) => R(b, 'B.01', 0, { h: 0.2 })],
  ['una voce ripetuta', 'computo.voci-doppie', /C\.05/, (b) => { b.voci.push({ a: b.articoli.indexOf(A(b, 'C.05')), v: structuredClone(V(b, 'C.05')) }) }],
  ['due articoli per la stessa lavorazione', 'computo.articoli-quasi-uguali', /C\.03.*M\.1/, (b) => altra(b, { codice: 'M.1', um: 'mq', prezzo: 9, descrizione: 'Tinteggiatura con idropitura per interni', origine: 'manuale', prezzario: undefined }, ['scala', null, 9, null, 3])],
  ['un nuovo prezzo che il prezzario ha', 'prezzi.np-gia-nel-prezzario', /NP\.1.*C\.06/, (b) => altra(b, { codice: 'NP.1', um: 'ml', prezzo: 41, descrizione: 'Cordolo in cls', origine: 'np', prezzario: undefined }, ['aiuola', null, 9, null, null])],
  ['lo stesso codice con due prezzi', 'prezzi.stesso-codice-prezzi-diversi', /C\.07/, (b) => altra(b, { ...A(b, 'C.07'), prezzo: 155 }, ['strada', 1, null, null, null])],
  ['un prezzo di un\'altra annualità', 'prezzi.annualita-diverse', /2025.*C\.08/, (b) => { A(b, 'C.08').prezzario = VECCHIO.id }],
  ['una descrizione cambiata', 'prezzi.descrizione-cambiata', /C\.04.*sughero/, (b) => { A(b, 'C.04').descrizione = 'Isolamento a cappotto in sughero' }],
  ['un prezzo cambiato a mano', 'prezzi.diverso-dal-prezzario', /B\.04.*2,90.*1,90/, (b) => { A(b, 'B.04').prezzo = 2.9 }],
  ['un codice inventato', 'prezzi.codice-non-nel-prezzario', /Z\.99/, (b) => altra(b, { codice: 'Z.99', um: 'cad', prezzo: 5, descrizione: 'Targa' }, ['ingresso', 1, null, null, null])],
  ['la manodopera che manca', 'computo.manodopera-mancante', /B\.02/, (b) => { A(b, 'B.02').incMdo = undefined }],
  ['un costo della sicurezza fra i lavori', 'computo.sicurezza-fra-i-lavori', /M\.2/, (b) => altra(b, { codice: 'M.2', um: 'cad', prezzo: 300, descrizione: 'Oneri della sicurezza per interferenze', origine: 'manuale', prezzario: undefined }, ['', 1, null, null, null])],
  ['lo scavo senza trasporto e la demolizione senza smaltimento', 'computo.lavorazione-collegata', /A\.01.*trasporto/, (b) => togli(b, 'A.02')],
  ['il getto senza casseri', 'computo.lavorazione-collegata', /B\.02.*casseri/, (b) => togli(b, 'B.03')],
  ['un articolo senza prezzo', 'computo.articolo-senza-prezzo', /M\.3/, (b) => altra(b, { codice: 'M.3', um: 'cad', prezzo: null, descrizione: 'Fontanella', origine: 'manuale', prezzario: undefined }, ['cortile', 1, null, null, null])],
  ['una voce senza articolo', 'computo.voce-senza-articolo', /1 voce/, (b) => { b.voci.push({ a: 999, v: { categoria: 'Esterni', quantita: 1 } }) }],
]

describe('venti errori', () => {
  it('sono venti', () => expect(ERRORI).toHaveLength(20))
  it('il computo in ordine non ha nessun avviso, nemmeno una nota', () => { expect(esiti(lavoro(inOrdine())).map((c) => c.testo)).toEqual([]) })
  it.each(ERRORI)('%s → %s', (_n, regola, parla, rompi) => {
    const b = inOrdine(); rompi(b)
    expect(esiti(lavoro(b)).filter((c) => c.regola === regola && parla.test(c.testo)).length).toBeGreaterThan(0)
  })
  it('tutti insieme si vedono tutti, e gli avvisi sulle voci dicono dove', () => {
    const b = inOrdine(); for (const [, , , rompi] of ERRORI) rompi(b)
    const cc = esiti(lavoro(b))
    for (const [nome, regola, parla] of ERRORI) expect(cc.some((c) => c.regola === regola && parla.test(c.testo)), nome).toBe(true)
    for (const c of cc) expect(!!c.posti?.length || !!c.articolo || c.regola === 'prezzi.prezzario-non-letto', `${c.regola}: ${c.testo}`).toBe(true)
    expect(new Set(cc.map((c) => c.chiave)).size).toBe(cc.length)
  })
})

describe('il computo dimostrativo', () => {
  it('che cosa dice il Revisore', () => {
    const c = nuovoComputo(nuovoLavoro({ oggetto: 'Esempio' }), { fase: 'esecutivo', data: '01/12/2026' })
    const l = computoDaXpwe(c.lavoro, c.id, parseXpwe(readFileSync('esempi/Computo-dimostrativo.xpwe', 'utf8'))).lavoro
    expect(esaminaLavoro(l).aperti.filter((x) => x.area !== 'dati').map((x) => `${x.livello} · ${x.testo}`)).toMatchInlineSnapshot(`
      [
        "nota · rev.00: nessuno dei 9 articoli usati ha l'incidenza della manodopera: D.01.010, D.01.020, D.01.030, D.01.040, D.02.010…",
        "nota · rev.00, D.01.040: da sola vale 17.022,60 €, il 31,3% del computo.",
      ]
    `)
  })
})
