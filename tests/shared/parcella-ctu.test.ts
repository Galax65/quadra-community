/** La parcella del consulente d'ufficio: tabelle del 2002, vacazioni, aumenti e riduzioni, conti, scadenze, comandi. */
import { describe, expect, it } from 'vitest'
import { comandiParcelle } from '../../src/shared/corrispettivi/comandi'
import { type Ctu, aScaglioni, contiCtu, piuGiorni, scadenzeCtu, vacazioniDi } from '../../src/shared/corrispettivi/ctu'
import { paginaParcelle, stampaParcella } from '../../src/shared/corrispettivi/pagina'
import { type Parcella, copiaParcella, creaParcella, definisciIn, esitoDi, parcellaValida } from '../../src/shared/corrispettivi/parcelle'
import { TABELLE_CTU } from '../../src/shared/corrispettivi/tavole-ctu'

const mano = () => ({ valore: 0, spiega: '' })
const con = (ctu: Partial<Ctu>, x: Partial<Parcella> = {}): Parcella => ({ ...creaParcella('p', { motivo: 'ctu' }), ...x, ctu: { tabella: '2002', righe: [], spese: [], ...ctu } })
const esito = (ctu: Partial<Ctu>, x: Partial<Parcella> = {}) => esitoDi(con(ctu, x), mano)
const uno = (r: Partial<Ctu['righe'][number]>, ctu: Partial<Ctu> = {}) => esito({ righe: [{ id: 'r1', descrizione: '', materia: 'verifiche', ...r }], ...ctu })
const materia = (id: string) => TABELLE_CTU[0]!.materie.find((m) => m.id === id)!
const a = (p: Parcella) => ({ parcelle: [p], dati: { oggetto: 'Causa di prova' }, valuta: mano })

describe('le tabelle', () => {
  it('gli scaglioni crescono, le percentuali calano, e il massimo sta sopra il minimo', () => {
    for (const m of TABELLE_CTU[0]!.materie) {
      if (!m.scaglioni) { expect(m.a!, m.id).toBeGreaterThan(m.da!); continue }
      expect(m.scaglioni).toHaveLength(7)
      m.scaglioni.forEach(([v, x, y], i) => { expect(y).toBeGreaterThan(x); if (i) { expect(v).toBeGreaterThan(m.scaglioni![i - 1]![0]); expect(x).toBeLessThan(m.scaglioni![i - 1]![1]) } })
    }
  })
  it('costruzioni su 100.000 €: gli scaglioni si sommano; oltre 516.456,90 € il valore non conta', () => {
    // 339,24 + 242,20 + 582,25 + 725,78 + 908,58
    expect(aScaglioni(100000, materia('costruzioni').scaglioni!)).toEqual({ min: 2798.05, max: 5601.81 })
    const pieno = aScaglioni(516456.9, materia('costruzioni').scaglioni!); expect(aScaglioni(5e6, materia('costruzioni').scaglioni!)).toEqual(pieno)
    expect(aScaglioni(5164.57, materia('estimo').scaglioni!)).toEqual({ min: 53.01, max: 106.83 })
  })
  it('il minimo di 145,12 € vale anche dopo la riduzione della stima', () => {
    const r = uno({ materia: 'estimo', valore: 5000 }).ctu!.righe[0]!; expect([r.min, r.max]).toEqual([145.12, 145.12])
    const v = (stima?: 'sommaria' | 'giudizio') => uno({ materia: 'estimo', valore: 400000, stima, posizione: 'massimo' }).compenso
    const intera = v(); expect(v('sommaria')).toBeCloseTo(intera / 2, 1); expect(v('giudizio')).toBeCloseTo(intera / 3, 1)
  })
  it('minimo, medio, massimo e importo scritto; fuori dai limiti lo dice e non corregge', () => {
    expect((['minimo', 'medio', 'massimo'] as const).map((posizione) => uno({ posizione }).compenso)).toEqual([145.12, 557.77, 970.42])
    const e = uno({ posizione: 'scritto', importo: 1200 }); expect(e.compenso).toBe(1200); expect(e.avvisi.join()).toMatch(/supera il massimo/)
    expect(uno({ posizione: 'scritto' }).avvisi.join()).toMatch(/manca l'importo scelto/); expect(uno({ materia: 'costruzioni' }).avvisi.join()).toMatch(/manca il valore della controversia/)
  })
  it('una tabella che questa versione non conosce non dà zero in silenzio', () => {
    expect(esito({ tabella: '2027', righe: [{ id: 'r1', descrizione: 'Vizi', materia: 'costruzioni', valore: 1000 }] }).avvisi).toEqual(['Vizi: la tabella dei compensi non è in questa versione di Quadra'])
  })
})

describe('le vacazioni', () => {
  it('due ore l\'una; l\'ultima è metà fino a un\'ora e un quarto, poi intera', () => {
    expect([0, 1, 1.24, 1.25, 2, 3, 3.25, 40].map(vacazioniDi)).toEqual([0, 0.5, 0.5, 1, 1, 1.5, 2, 20])
  })
  it('tutte allo stesso onorario, al più quattro al giorno; davanti al giudice senza limite', () => {
    const e = uno({ materia: 'vacazioni', ore: 40, giorni: 5 }); expect(e.compenso).toBe(293.6); expect(e.avvisi).toEqual([])
    const f = uno({ materia: 'vacazioni', ore: 40, giorni: 4, oreUdienza: 12 }); expect(f.ctu!.righe[0]!.vacazioni).toBe(22); expect(f.avvisi.join()).toMatch(/superano le 4 al giorno, se ne contano 16/)
    expect(uno({ materia: 'vacazioni', ore: 40 }).avvisi.join()).toMatch(/mancano i giorni/)
  })
})

describe('aumenti e riduzioni', () => {
  const righe: Ctu['righe'] = [{ id: 'r1', descrizione: '', materia: 'verifiche', posizione: 'scritto', importo: 600 }, { id: 'r2', descrizione: '', materia: 'vacazioni', ore: 20, giorni: 5 }]
  it('l\'urgenza vale per le tabelle, il termine breve per le vacazioni, la difficoltà per tutti', () => {
    const e = esito({ righe, urgenzaPct: 20, termine: '15', terminePct: 50, eccezionalePct: 100 })
    expect(e.ctu!.onorari).toBe(746.8); expect(e.ctu!.variazioni.map((v) => v.importo)).toEqual([120, 73.4, 746.8]); expect(e.compenso).toBe(1687)
  })
  it('il ritardo toglie un terzo agli onorari a tabella, non alle vacazioni', () => { expect(esito({ righe, ritardo: true }).compenso).toBe(546.8) })
  it('il collegio: 40% per ognuno degli altri, e la propria parte', () => {
    expect(esito({ righe, componenti: 3 }).compenso).toBe(1344.24); expect(esito({ righe, componenti: 3, quotaPct: 50 }).compenso).toBe(672.12); expect(esito({ righe, componenti: 1, quotaPct: 50 }).compenso).toBe(746.8)
  })
})

describe('i conti', () => {
  const p = con({ righe: [{ id: 'r1', descrizione: '', materia: 'verifiche', posizione: 'scritto', importo: 900 }], spese: [{ id: 's1', descrizione: 'Treno', importo: 100, viaggio: true, data: '10/09/2026' }, { id: 's2', descrizione: 'Diritti', importo: 50, esclusa: true }], ritenutaPct: 20, acconti: 300 })
  it('le spese anticipate per conto della parte restano fuori da cassa, IVA e ritenuta', () => {
    const e = esitoDi(p, mano), x = e.ctu!
    expect([e.totale, x.cassa, x.iva, x.lordo, x.ritenuta, x.netto]).toEqual([1050, 40, 228.8, 1318.8, 200, 818.8])
    // al giudice la ritenuta non interessa, gli acconti sì
    expect(contiCtu(x, p, false).map(([k]) => k).join()).not.toContain('Ritenuta'); expect(contiCtu(x, p, false).at(-1)).toEqual(['Resta da ricevere', '€ 1.018,80', true])
  })
  it('una spesa senza importo e degli acconti troppo alti si dicono', () => {
    expect(esito({ righe: p.ctu!.righe, spese: [{ id: 's1', descrizione: '' }], acconti: 9999 }).avvisi).toEqual(['Una spesa senza descrizione: manca l\'importo', 'gli acconti superano quello che resta da ricevere'])
  })
  it('100 giorni dalla fine delle operazioni, 200 dalla prima trasferta', () => {
    expect(piuGiorni('31/02/2026', 1)).toBeNull(); expect(piuGiorni('20/12/2026', 100)).toBe('30/03/2027')
    expect(scadenzeCtu({ ...p.ctu!, fine: '20/12/2026' })).toEqual({ compenso: '30/03/2027', viaggi: '29/03/2027' }); expect(scadenzeCtu(con({}).ctu!)).toEqual({ compenso: null, viaggi: null })
  })
})

describe('la parcella, la pagina e i comandi', () => {
  it('valida, copiata e definita come le altre', () => {
    const p = creaParcella('p', { motivo: 'ctu' }); expect(p.nome).toBe('Consulenza d\'ufficio (CTU)'); expect(parcellaValida(p)).toBe(true)
    expect(parcellaValida({ ...p, ctu: undefined })).toBe(false); expect(parcellaValida({ ...p, motivo: 'gara' })).toBe(false); expect(parcellaValida({ ...p, motivo: 'privato' })).toBe(false)
    expect(copiaParcella('q', definisciIn([p], 'p', '26/12/2026', mano)[0]!, { motivo: 'ctu' })).toMatchObject({ id: 'q', ctu: p.ctu })
  })
  it('la pagina ha i campi della materia; l\'istanza solo dove c\'è Documenti; la stampa ha i conti', () => {
    const p = con({ righe: [{ id: 'r1', descrizione: 'Vizi <del tetto>', materia: 'costruzioni', valore: 100000 }] }), h = paginaParcelle(a(p), p)
    expect(h).toContain('da € 2.798,05 a € 5.601,81'); expect(h).toContain('Vizi &lt;del tetto&gt;'); expect(h).not.toContain('lvCoIstanza'); expect(paginaParcelle({ ...a(p), istanza: true }, p)).toContain('lvCoIstanza')
    const s = stampaParcella(a(p), p, esitoDi(p, mano), '26/12/2026'); expect(s).toContain('a scaglioni su €&nbsp;100.000,00'); expect(s).toContain('D.M. 30/05/2002'); expect(s).toContain('€ 4.199,93')
  })
  it('i comandi: righe, spese, tetti di legge e date', () => {
    let pp: Parcella[] = []; const detti: string[] = []
    const { comandi: c, corrente } = comandiParcelle({ parcelle: () => pp, cambia: (f) => { pp = f(pp) }, nuova: (o) => { pp = [...pp, creaParcella('n', o)]; return 'n' }, valuta: mano, conRevisioni: () => false, stampa: (t) => { detti.push(t) }, render: () => undefined, toast: (m) => { detti.push(m) }, oggi: () => '26/12/2026' })
    c.lvCoNuova('ctu'); const x = (): Ctu => corrente()!.ctu!
    c.lvCoStampa(); expect(detti.at(-1)).toMatch(/accertamento/)
    c.lvCoCtuRiga(0, 'valore', '100.000,00'); c.lvCoCtuRigaNuova('vacazioni'); c.lvCoCtuRigaNuova('inventata'); c.lvCoCtuRiga(1, 'ore', '8'); c.lvCoCtuRiga(1, 'giorni', '1,5'); expect(detti.at(-1)).toMatch(/intero/); c.lvCoCtuRiga(1, 'giorni', '1')
    expect(x().righe).toEqual([{ id: 'r1', descrizione: '', materia: 'costruzioni', valore: 100000 }, { id: 'r2', descrizione: '', materia: 'vacazioni', ore: 8, giorni: 1 }])
    c.lvCoSet('urgenzaPct', '25'); expect(x().urgenzaPct).toBeUndefined(); expect(detti.at(-1)).toBe('Al massimo 20')
    c.lvCoSet('termine', '15'); expect(x().terminePct).toBe(50); c.lvCoSet('terminePct', '60'); expect(x().terminePct).toBe(50); c.lvCoSet('termine', ''); expect(x().terminePct).toBeNull()
    c.lvCoSet('componenti', '2,5'); expect(x().componenti).toBeUndefined(); c.lvCoSet('componenti', '2'); c.lvCoSet('quotaPct', '50'); c.lvCoSet('componenti', '1'); expect(x().quotaPct).toBeNull()
    c.lvCoSet('fine', '31/02/2026'); expect(x().fine).toBeUndefined(); c.lvCoSet('fine', '1/12/2026'); expect(x().fine).toBe('01/12/2026')
    c.lvCoCtuSpesaNuova(); c.lvCoCtuSpesa(0, 'importo', '12,50'); c.lvCoCtuSpesa(0, 'esclusa', '1'); expect(x().spese).toEqual([{ id: 's1', descrizione: '', importo: 12.5, esclusa: true }]); c.lvCoCtuSpesaTogli(0); expect(x().spese).toEqual([])
    c.lvCoSet('cassaPct', '5'); expect(corrente()!.cassaPct).toBe(5); c.lvCoSet('scontoPct', '10'); expect(corrente()!.scontoPct).toBeUndefined(); c.lvCoSet('ritenuta', '1'); expect(x().ritenutaPct).toBe(20)
    c.lvCoRigaNuova('ore'); expect(corrente()!.privata).toBeUndefined(); c.lvCoStampa(); expect(detti.at(-1)).toMatch(/^Compenso/)
  })
})
