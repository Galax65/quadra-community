/**
 * LE REGOLE NUOVE DEL COMPUTO (Revisore, fase 1b): per ognuna scatta, non scatta, caso limite.
 * Dati di fantasia, prezzario compreso.
 */
import { describe, expect, it } from 'vitest'
import {
  aggiungiArticolo, aggiungiVoce, chiudi, chiudiControllo, controllaLavoro, esaminaLavoro, nuovoComputo, nuovoLavoro, registraPrezzario, segnaVerificato,
  type Articolo, type Lavoro, type OpzioniEsame, type ScaffaleControlli, type Voce,
} from '../../src/shared/lavoro'
import { calcolaRigaMisurazione, type MisurazioneRiga } from '../../src/shared/compositore/misurazioni'
import { COLLEGATE, leggiCollegate } from '../../src/shared/revisore/collegate'
import { misureNelTesto, pesiComputo } from '../../src/shared/revisore/computo'

const D = '01/12/2026', P26 = { id: 'arc:f-2026', nome: 'Fantasia 2026', regione: 'Fantasia', anno: '2026' }, P25 = { id: 'arc:f-2025', nome: 'Fantasia 2025', regione: 'Fantasia', anno: '2025' }
type A = Partial<Omit<Articolo, 'id'>>
type V = Partial<Omit<Voce, 'id' | 'articolo'>> & { a: A | number }
type M = Partial<MisurazioneRiga>
const riga = (m: M): MisurazioneRiga => ({ ...m, quantita: m.quantita ?? calcolaRigaMisurazione(m) })
/** Un computo con queste voci; `a` numero: lo stesso articolo della voce con quell'indice. */
function computo(vv: V[], dati: object = {}): Lavoro {
  const c = nuovoComputo(registraPrezzario(registraPrezzario(nuovoLavoro({ oggetto: 'Prova', ...dati }), P25), P26), { fase: 'esecutivo', data: D })
  let l = c.lavoro
  const ids: string[] = []
  vv.forEach(({ a, ...v }, i) => {
    if (typeof a === 'number') ids.push(ids[a]!)
    else { const x = aggiungiArticolo(l, c.id, { codice: `F.${i + 1}`, descrizione: `Lavorazione ${i + 1}`, um: 'cad', prezzo: 10, origine: 'prezzario', prezzario: P26.id, incMdo: 20, ...a }); l = x.lavoro; ids.push(x.id) }
    const n = aggiungiVoce(l, c.id, { articolo: ids[i]!, quantita: 1 })
    l = { ...n.lavoro, revisioni: n.lavoro.revisioni.map((r) => ({ ...r, voci: r.voci.map((y) => (y.id === n.id ? { ...y, ...v, ...(v.misure ? { quantita: undefined } : {}) } : y)) })) }
  })
  return l
}
const trova = (l: Lavoro, regola: string, o: OpzioniEsame = {}) => esaminaLavoro(l, o).aperti.filter((c) => c.regola === regola)
const una = (um: string, ...mm: M[]): Lavoro => computo([{ a: { um }, misure: mm.map(riga) }])

describe('computo.um-incompatibile', () => {
  const R = 'computo.um-incompatibile'
  it('scatta: m³ con due fattori, m² con tre, metri con due; e dice le righe', () => {
    const x = trova(una('m³', { l1: 4, l2: 3, h: 0.4 }, { l1: 5, l2: 2 }), R)
    expect(x).toHaveLength(1)
    expect(x[0]!.testo).toBe('rev.00, F.1: l\'unità è m³, ma riga 2 ha solo due fattori.')
    expect(x[0]!.posti).toEqual([{ voce: expect.any(String), riga: 1 }])
    expect(trova(una('mq', { l1: 4, l2: 3, h: 0.4 }), R)[0]!.testo).toMatch(/riga 1 ha più di due dimensioni/)
    expect(trova(una('m', { l1: 4, l2: 3 }), R)).toHaveLength(1)
  })
  it('non scatta: dimensioni giuste, parti uguali, pezzi e chili', () => {
    for (const l of [una('mc', { l1: 4, l2: 3, h: 1 }), una('m²', { n: 3, l1: 4, l2: 3 }), una('m', { n: 2, l1: 5 }), una('cad', { l1: 2, l2: 3, h: 4 }), una('kg', { n: 4, l1: 2, h: 0.6 })]) expect(trova(l, R)).toEqual([])
  })
  it('limite: una quantità già calcolata, un\'area per un\'altezza, un fattore 1, un richiamo', () => {
    for (const l of [una('m³', { l1: 450 }), una('m³', { l1: 330, h: 0.2, formule: { l1: '180+150' } }), una('m³', { descrizione: 'superficie della platea', l1: 90, h: 0.3 }), una('m²', { l1: 3, l2: 2, h: 1 }), una('m³', { l1: 20, h: 0.3, vediVoce: 'altra' }), una('m³', { n: 3, l1: 4, l2: 0.4 })]) expect(trova(l, R)).toEqual([])
    // un numero negativo non è una formula
    expect(trova(una('m³', { l1: -4, l2: 3, formule: { l1: '-4' } }), R)).toHaveLength(1)
  })
})

describe('computo.corpo-con-misure', () => {
  const R = 'computo.corpo-con-misure'
  it('scatta con l\'unità «a corpo» e con la voce a corpo', () => {
    expect(trova(una('a corpo', { n: 1, l1: 12, l2: 3 }), R)).toHaveLength(1)
    expect(trova(computo([{ a: { um: 'm²' }, corpo: true, misure: [riga({ l1: 12, l2: 3 })] }]), R)).toHaveLength(1)
  })
  it('non scatta: una voce a corpo contata', () => expect(trova(una('a corpo', { n: 1 }), R)).toEqual([]))
  it('limite: l\'uno scritto nella lunghezza', () => expect(trova(una('corpo', { l1: 1 }), R)).toEqual([]))
})

describe('computo.valore-fuori-scala', () => {
  const R = 'computo.valore-fuori-scala', h = (...hh: number[]): Lavoro => una('m²', ...hh.map((x, i) => ({ l1: 4 + i, h: x })))
  it('scatta: la virgola sbagliata, e dice quale numero sarebbe', () => {
    expect(trova(h(2.7, 2.7, 2.8, 27), R)[0]!.testo).toBe('rev.00, F.1, riga 4: l\'altezza è 27, nelle altre righe va da 2,7 a 2,8. Con la virgola spostata sarebbe 2,7.')
    expect(trova(h(0.27, 2.7, 2.8, 2.7), R)[0]!.posti).toEqual([{ voce: expect.any(String), riga: 0, cella: 'h' }])
  })
  it('non scatta: misure simili, o tutte diverse fra loro', () => { for (const l of [h(2.7, 3, 4, 5), h(0.5, 4, 40, 400)]) expect(trova(l, R)).toEqual([]) })
  it('limite: con tre righe non si sa quale è strana; una detrazione piccola è normale; la soglia si tara', () => {
    expect(trova(h(2.7, 2.7, 27), R)).toEqual([])
    expect(trova(una('m²', { l1: 5, h: 2.7 }, { l1: 5, h: 2.7 }, { l1: 5, h: 2.7 }, { l1: 5, h: 2.7 }, { n: -1, l1: 0.2, h: 0.2 }), R)).toEqual([])
    expect(trova(h(2.7, 2.7, 2.7, 15), R)).toEqual([])
    expect(trova(h(2.7, 2.7, 2.7, 15), R, { taratura: { parametri: { [R]: { volte: 5 } } } })).toHaveLength(1)
  })
})

describe('computo.detrazione-maggiore', () => {
  const R = 'computo.detrazione-maggiore'
  it('scatta, e la voce non si segnala due volte', () => {
    const l = una('m²', { l1: 3, l2: 1 }, { n: -2, l1: 2, l2: 2.1 })
    expect(trova(l, R)[0]!.testo).toBe('rev.00, F.1: le detrazioni (8,4 m²) superano quello da cui si detraggono (3 m²).')
    expect(trova(l, 'computo.quantita-zero')).toEqual([])
    // spenta questa, la quantità negativa la dice l'altra
    expect(trova(l, 'computo.quantita-zero', { taratura: { spente: [R] } })).toHaveLength(1)
  })
  it('non scatta: una detrazione normale', () => expect(trova(una('m²', { l1: 5, l2: 3 }, { n: -1, l1: 0.8, l2: 2.1 }), R)).toEqual([]))
  it('limite: uguali fa zero; tutte negative è una voce in detrazione', () => {
    const zero = una('m²', { l1: 2, l2: 1 }, { n: -1, l1: 2, l2: 1 })
    expect([trova(zero, R), trova(zero, 'computo.quantita-zero')]).toEqual([[], [expect.anything()]])
    expect(trova(una('m²', { n: -1, l1: 2, l2: 1 }), R)).toEqual([])
  })
})

describe('computo.misura-diversa-dalla-descrizione', () => {
  const R = 'computo.misura-diversa-dalla-descrizione'
  const con = (descrizione: string, m: M, estesa?: string): Lavoro => computo([{ a: { um: 'm³', descrizione, ...(estesa ? { estesa } : {}) }, misure: [riga(m)] }])
  it('scatta: spessore 10 cm e 0,20 nella misura; e la misura detta dalla riga', () => {
    expect(trova(con('Massetto spessore 10 cm', { l1: 5, l2: 4, h: 0.2 }), R)[0]!.testo).toBe('rev.00, F.1, riga 1: la descrizione dice spessore 0,1 m, ma nella misura c\'è 0,2.')
    expect(trova(una('m²', { descrizione: 'muro nord, altezza 3,00 m', l1: 5, h: 2.7 }), R)[0]!.testo).toMatch(/la riga dice altezza 3 m, ma nella misura c'è 2,7/)
  })
  it('non scatta: la misura torna, anche se è in un\'altra colonna', () => {
    for (const l of [con('Massetto sp. 10 cm', { l1: 5, l2: 4, h: 0.1 }), con('Massetto sp. cm 10', { l1: 5, l2: 0.1, h: 4 }), una('m²', { descrizione: 'h 270 cm', l1: 5, h: 2.7 })]) expect(trova(l, R)).toEqual([])
  })
  it('limite: minimo, massimo, da-a, due spessori, superfici: non dicono la misura della voce', () => {
    for (const t of ['Strati di spessore fino a 30 cm', 'Spessore minimo 10 cm', 'Spessore da 10 a 15 cm', 'Spessore 10-15 cm', 'Spessore 10 cm e poi spessore 15 cm', 'Spessore 10']) expect(trova(con(t, { l1: 5, l2: 4, h: 0.4 }), R), t).toEqual([])
    expect(trova(computo([{ a: { um: 'm²', descrizione: 'Intonaco spessore 2 cm' }, misure: [riga({ l1: 5, h: 2.7 })] }]), R)).toEqual([])
    expect(misureNelTesto('tubo spessore 8 mm, lunghezza 3 m')).toEqual([{ quale: 'h', nome: 'spessore', metri: 0.008 }, { quale: 'l1', nome: 'lunghezza', metri: 3 }])
  })
})

describe('computo.voci-doppie', () => {
  const R = 'computo.voci-doppie', m = (descrizione?: string) => [riga({ l1: 5, l2: 4, ...(descrizione ? { descrizione } : {}) })]
  it('scatta: stesso articolo, stesse misure, stessa categoria', () => {
    const x = trova(computo([{ a: { um: 'm²' }, misure: m('sala') }, { a: 0, misure: m('Sala') }]), R)
    expect(x).toHaveLength(1); expect(x[0]!.posti).toHaveLength(2); expect(x[0]!.testo).toMatch(/due voci hanno lo stesso articolo e le stesse misure \(20 m²\)/)
  })
  it('non scatta: misure diverse, articoli diversi, categorie diverse', () => {
    for (const l of [computo([{ a: { um: 'm²' }, misure: m() }, { a: 0, misure: [riga({ l1: 5, l2: 3 })] }]), computo([{ a: { um: 'm²' }, misure: m() }, { a: { um: 'm²' }, misure: m() }]), computo([{ a: { um: 'm²' }, categoria: 'A', misure: m() }, { a: 0, categoria: 'B', misure: m() }])]) expect(trova(l, R)).toEqual([])
  })
  it('limite: stesse misure in due posti con un nome; tre uguali sono un avviso solo; a zero non conta', () => {
    expect(trova(computo([{ a: { um: 'm²' }, misure: m('piano terra') }, { a: 0, misure: m('piano primo') }]), R)).toEqual([])
    expect(trova(computo([{ a: {} }, { a: 0 }, { a: 0 }]), R)[0]!.testo).toMatch(/3 voci hanno/)
    expect(trova(computo([{ a: {}, quantita: 0 }, { a: 0, quantita: 0 }]), R)).toEqual([])
  })
})

describe('computo.articoli-quasi-uguali', () => {
  const R = 'computo.articoli-quasi-uguali', due = (x: A, y: A) => trova(computo([{ a: x }, { a: y }]), R)
  it('scatta: le stesse parole, o una lettera di differenza', () => {
    expect(due({ descrizione: 'Scavo a sezione obbligata' }, { descrizione: 'Scavo di sezione obligata', prezzo: 12 })[0]!.testo).toBe('rev.00: F.1 e F.2 hanno descrizioni quasi uguali («Scavo di sezione obligata»), ma prezzi diversi (10,00 € e 12,00 €).')
  })
  it('non scatta: un\'altra lavorazione, un\'altra misura, un\'altra unità', () => {
    for (const [x, y] of [['Intonaco interno civile', 'Intonaco esterno civile'], ['Tubo in PVC DN 100', 'Tubo in PVC DN 125'], ['Porta interna in legno', 'Porta interna in legno laccato']]) expect(due({ descrizione: x }, { descrizione: y }), y).toEqual([])
    expect(due({ descrizione: 'Scavo a mano', um: 'm³' }, { descrizione: 'Scavo a mano', um: 'm' })).toEqual([])
  })
  it('limite: breve uguale ma declaratorie diverse; un articolo non usato; una parola sola', () => {
    expect(due({ descrizione: 'Pozzetto prefabbricato', estesa: 'Pozzetto 40x40' }, { descrizione: 'Pozzetto prefabbricato', estesa: 'Pozzetto 60x60' })).toEqual([])
    expect(due({ descrizione: 'Pozzetto' }, { descrizione: 'Pozzetto' })).toEqual([])
    const l = computo([{ a: { descrizione: 'Scavo a mano' } }]), r = l.revisioni[0]!
    expect(trova(aggiungiArticolo(l, r.id, { codice: 'Z', descrizione: 'Scavo a mano', um: 'cad', prezzo: 1, origine: 'np' }).lavoro, R)).toEqual([])
  })
})

describe('manodopera e sicurezza', () => {
  it('computo.manodopera-mancante: scatta, non scatta, limite', () => {
    const R = 'computo.manodopera-mancante'
    expect(trova(computo([{ a: {} }, { a: { incMdo: undefined } }]), R)[0]!.testo).toBe('rev.00: un articolo usato non ha l\'incidenza della manodopera: F.2.')
    expect(trova(computo([{ a: {} }]), R)).toEqual([])
    // zero è una risposta (sola fornitura); la sicurezza non conta; nel privato non si chiede
    expect(trova(computo([{ a: { incMdo: 0 } }, { a: { incMdo: undefined, sicurezza: true } }]), R)).toEqual([])
    const l = computo([{ a: { incMdo: undefined } }])
    expect(trova({ ...l, contabilita: { privato: true, sospensioni: [], proroghe: [] } }, R)).toEqual([])
  })
  it('computo.sicurezza-assente: scatta, non scatta, limite', () => {
    const R = 'computo.sicurezza-assente'
    expect(trova(computo([{ a: {} }]), R)).toHaveLength(1)
    expect(trova(computo([{ a: {} }, { a: { sicurezza: true } }]), R)).toEqual([])
    // segnata sulla voce e non sull'articolo; un computo vuoto
    expect(trova(computo([{ a: {} }, { a: {}, sicurezza: true }]), R)).toEqual([])
    expect(trova(computo([]), R)).toEqual([])
  })
  it('computo.sicurezza-fra-i-lavori: scatta, non scatta, limite', () => {
    const R = 'computo.sicurezza-fra-i-lavori'
    expect(trova(computo([{ a: { descrizione: 'Oneri per la sicurezza' } }, { a: {}, categoria: 'OPERE · Costi della sicurezza' }]), R)[0]!.posti).toHaveLength(2)
    expect(trova(computo([{ a: { descrizione: 'Oneri della sicurezza', sicurezza: true } }]), R)).toEqual([])
    for (const x of [{ descrizione: 'Porta di sicurezza' }, { descrizione: 'Scavo, esclusi gli oneri della sicurezza' }]) expect(trova(computo([{ a: x, categoria: 'Impianti di sicurezza' }]), R)).toEqual([])
  })
})

describe('computo.lavorazione-collegata', () => {
  const R = 'computo.lavorazione-collegata', con = (...dd: ([string, string] | [string, string, string])[]) => trova(computo(dd.map(([descrizione, um, estesa]) => ({ a: { descrizione, um, ...(estesa ? { estesa } : {}) } }))), R).map((c) => c.che)
  it('scatta: ognuna delle domande della tabella, e sempre come nota', () => {
    expect(con(['Scavo di sbancamento', 'm³'])).toEqual(['scavo-trasporto'])
    expect(con(['Calcestruzzo per fondazioni C25/30', 'm³'])).toEqual(['calcestruzzo-casseri', 'calcestruzzo-armatura'])
    expect(con(['Demolizione di muratura', 'm³'])).toEqual(['demolizione-smaltimento'])
    expect(con(['Intonaco civile per interni', 'm²'])).toEqual(['intonaco-tinteggiatura'])
    expect(con(['Isolamento a cappotto in EPS', 'm²'])).toEqual(['facciata-ponteggio'])
    expect(trova(computo([{ a: { descrizione: 'Scavo a mano', um: 'm³' } }]), R)[0]).toMatchObject({ livello: 'nota', testo: expect.stringMatching(/F\.1: c'è uno scavo.*\?$/) })
  })
  it('non scatta: la voce collegata c\'è, o è compresa nella descrizione', () => {
    expect(con(['Scavo di sbancamento', 'm³'], ['Conferimento a discarica autorizzata', 't'])).toEqual([])
    expect(con(['Scavo di sbancamento', 'm³', 'compreso il carico e il trasporto a rifiuto'])).toEqual([])
    expect(con(['Calcestruzzo per travi', 'm³'], ['Casseri per travi', 'm²'], ['Acciaio per cemento armato B450C', 'kg'])).toEqual([])
    expect(con(['Intonaco civile', 'm²'], ['Tinteggiatura con idropittura', 'm²'])).toEqual([])
  })
  it('limite: «escluso il trasporto» non è un trasporto; magrone e demolizione di intonaco non chiedono altro', () => {
    expect(con(['Scavo di sbancamento', 'm³', 'Scavo con mezzi meccanici, escluso il trasporto a rifiuto.'])).toEqual(['scavo-trasporto'])
    expect(con(['Scavo di sbancamento', 'm³', 'Escluso lo scavo in roccia, compreso il trasporto a rifiuto.'])).toEqual([])
    expect(con(['Calcestruzzo magro di sottofondo', 'm³'], ['Demolizione di intonaco, trasporto compreso', 'm²'])).toEqual([])
  })
  it('la tabella è un dato: lo studio può averne una sua, e gli errori si dicono con la riga', () => {
    const sua = leggiCollegate([{ id: 'porte', se: ['Porta'], cerca: ['Maniglia'], domanda: 'Le maniglie sono comprese?' }])
    const l = computo([{ a: { descrizione: 'Porta interna in legno' } }])
    expect([trova(l, R).length, trova(l, R, { collegate: sua }).length]).toEqual([0, 1])
    expect(COLLEGATE.length).toBeGreaterThanOrEqual(5)
    for (const x of [{}, [{ id: 'a', se: [], cerca: ['b'], domanda: 'c' }], [{ id: 'a', se: ['b'], cerca: ['b'] }], [...sua, ...sua], [{ ...sua[0], se: 'porta' }]]) expect(() => leggiCollegate(x)).toThrow(/avorazioni collegate/)
  })
})

describe('computo.voce-prevalente, e i pesi', () => {
  const R = 'computo.voce-prevalente', dieci = (q: number, n = 9): Lavoro => computo([{ a: {}, quantita: q, categoria: 'A · uno' }, ...Array.from({ length: n }, (): V => ({ a: {}, quantita: 10, categoria: 'B' }))])
  it('scatta oltre la soglia, e dice quanto pesa', () => expect(trova(dieci(90), R)[0]!.testo).toBe('rev.00, F.1: da sola vale 900,00 €, il 50% del computo.'))
  it('non scatta sotto', () => expect(trova(dieci(20), R)).toEqual([]))
  it('limite: giusto alla soglia; poche voci; la sicurezza; la soglia dello studio', () => {
    expect(trova(dieci(30), R)).toEqual([]) // 30 su 120: il 25% esatto
    expect(trova(dieci(90, 4), R)).toEqual([])
    expect(trova(dieci(20), R, { taratura: { parametri: { [R]: { soglia: 15 } } } })).toHaveLength(1)
  })
  it('i pesi delle categorie fanno cento, e l\'importo è quello del computo', () => {
    const p = pesiComputo(dieci(90).revisioni[0]!)
    expect(p.categorie.map((c) => [c.nome, c.importo, c.voci])).toEqual([['A', 900, 1], ['B', 900, 9]])
    expect(p.categorie.reduce((s, c) => s + c.peso, 0)).toBeCloseTo(100); expect(p.totale).toBe(1800)
    expect(pesiComputo(computo([]).revisioni[0]!)).toEqual({ totale: 0, categorie: [], voci: [] })
  })
})

describe('i prezzi', () => {
  it('prezzi.stesso-codice-prezzi-diversi: scatta, non scatta, limite', () => {
    const R = 'prezzi.stesso-codice-prezzi-diversi', due = (y: A) => trova(computo([{ a: { codice: 'X.1' } }, { a: { codice: 'x.1 ', ...y } }]), R)
    expect(due({ prezzo: 12 })[0]!.testo).toBe('rev.00, X.1: lo stesso codice ha 2 prezzi (10,00 €, 12,00 €).')
    expect(due({})).toEqual([])
    expect(trova(computo([{ a: { codice: '' } }, { a: { codice: '', prezzo: 3 } }]), R)).toEqual([])
  })
  it('prezzi.annualita-diverse: scatta, non scatta, limite', () => {
    const R = 'prezzi.annualita-diverse', a25 = { prezzario: P25.id }, senza = { prezzario: undefined }
    expect(trova(computo([{ a: {} }, { a: {} }, { a: a25 }]), R)[0]!.testo).toBe('rev.00: i prezzi vengono da prezzari di anni diversi (2026: 2 articoli, 2025: un articolo). Dell\'anno meno usato: F.3.')
    expect(trova(computo([{ a: {} }, { a: {} }]), R)).toEqual([])
    expect(trova(computo([{ a: {} }, { a: { ...a25, origine: 'np' } }]), R)).toEqual([])
    // l'anno nel codice: solo se la stessa sigla ne ha due
    expect(trova(computo([{ a: { ...senza, codice: 'FAN25_01.A' } }, { a: { ...senza, codice: 'FAN26_01.B' } }]), R)).toHaveLength(1)
    expect(trova(computo([{ a: { ...senza, codice: 'AB12.1' } }, { a: { ...senza, codice: 'CD13.1' } }]), R)).toEqual([])
  })

  const righe = [
    { codice: 'K.1', um: 'm', prezzo: 25, desc_short: 'Cordolo in calcestruzzo vibrocompresso', declaratoria: 'Fornitura e posa di cordolo 12x25, compreso letto di posa' },
    { codice: 'K.2', um: 'm²', prezzo: 14, desc_short: 'Pavimentazione in masselli', declaratoria: '' },
    { codice: 'K.3', um: 'cad', prezzo: 0, senzaPrezzo: true, desc_short: 'Pozzetto in ghisa sferoidale', declaratoria: '' },
  ]
  const prezzari: ScaffaleControlli = { disponibili: [P26], righe: (id) => (id === P26.id ? righe : null) }
  it('prezzi.np-gia-nel-prezzario: scatta con le candidate, non scatta, limite', () => {
    const R = 'prezzi.np-gia-nel-prezzario', np = (x: A) => computo([{ a: { codice: 'NP.1', origine: 'np', prezzario: undefined, prezzo: 40, ...x } }]), cerca = (x: A) => trova(np(x), R, { prezzari })
    const c = cerca({ descrizione: 'Cordolo in cls', um: 'ml' })[0]!
    expect(c.candidate).toEqual([{ codice: 'K.1', descrizione: 'Cordolo in calcestruzzo vibrocompresso', um: 'm', prezzo: 25, prezzario: 'Fantasia 2026' }])
    expect(c.testo).toMatch(/K\.1 «Cordolo in calcestruzzo vibrocompresso», m, 25,00 €/)
    expect(cerca({ descrizione: 'Panchina in legno', um: 'cad' })).toEqual([])
    // un'altra unità; una parola sola; senza prezzo non se ne inventa uno; senza prezzario si tace; un articolo già verificato
    expect(cerca({ descrizione: 'Cordolo in cls', um: 'cad' })).toEqual([])
    expect(cerca({ descrizione: 'Cordolo', um: 'm' })).toEqual([])
    expect(cerca({ descrizione: 'Pozzetto in ghisa', um: 'cad' })[0]!.candidate![0]!.prezzo).toBeNull()
    const l = np({ descrizione: 'Cordolo in cls', um: 'm' }), r = l.revisioni[0]!
    expect(trova(l, R)).toEqual([])
    expect(trova(segnaVerificato(l, r.id, r.articoli[0]!.id, 'sezione speciale', D), R, { prezzari })).toEqual([])
  })
  it('prezzi.descrizione-cambiata: scatta con la correzione, non scatta, limite', () => {
    const R = 'prezzi.descrizione-cambiata', cerca = (x: A) => trova(computo([{ a: { codice: 'K.1', um: 'm', prezzo: 25, ...x } }]), R, { prezzari })
    expect(cerca({ descrizione: 'Cordolo in granito vibrocompresso' })[0]).toMatchObject({ testo: expect.stringMatching(/dice «granito», che in Fantasia 2026 non c'è/), correzione: { campo: 'descrizione', adesso: 'Cordolo in granito vibrocompresso', nuovo: 'Cordolo in calcestruzzo vibrocompresso' } })
    expect(cerca({ descrizione: 'Cordolo in calcestruzzo vibrocompresso' })).toEqual([])
    // accorciata, o presa dalla declaratoria; un codice che non c'è lo dice un'altra regola
    for (const descrizione of ['Cordolo vibrocompresso', 'Cordolo 12x25']) expect(cerca({ descrizione })).toEqual([])
    expect(cerca({ codice: 'K.99', descrizione: 'Altro' })).toEqual([])
  })
  it('il prezzo diverso dal prezzario porta la sua correzione, solo se è una', () => {
    const x = (o: A) => trova(computo([{ a: { codice: 'K.1', um: 'm', prezzo: 25, ...o } }]), 'prezzi.diverso-dal-prezzario', { prezzari })
    expect(x({ prezzo: 30 })[0]!.correzione).toEqual({ campo: 'prezzo', adesso: 30, nuovo: 25 })
    expect(x({ prezzo: 30, um: 'm²' })[0]!.correzione).toBeUndefined()
  })
})

describe('per tutte', () => {
  it('una revisione consegnata non si guarda più; una nota resta anche se le voci si spostano', () => {
    const l = una('m³', { l1: 5, l2: 2 }), r = l.revisioni[0]!, R = 'computo.um-incompatibile'
    expect(trova(chiudi(l, r.id, D), R)).toEqual([])
    const due = computo([{ a: { um: 'm³' }, misure: [riga({ l1: 5, l2: 2 })] }, { a: 0, misure: [riga({ l1: 5, l2: 2, h: 1 })] }]), chiuso = chiudiControllo(due, trova(due, R)[0]!, 'altezza unitaria')
    const inverti = (x: Lavoro): Lavoro => ({ ...x, revisioni: x.revisioni.map((y) => ({ ...y, voci: [...y.voci].reverse() })) })
    expect([trova(chiuso, R), trova(inverti(chiuso), R)]).toEqual([[], []])
  })
  it('guardare non cambia niente', () => { const l = una('m³', { l1: 5, l2: 2 }), prima = JSON.stringify(l); controllaLavoro(l); expect(JSON.stringify(l)).toBe(prima) })
})
