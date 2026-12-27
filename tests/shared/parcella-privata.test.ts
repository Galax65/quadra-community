/** La parcella di un incarico privato: i quattro modi, i conti, il confronto col D.M. 140/2012, i comandi. */
import { describe, expect, it } from 'vitest'
import { comandiParcelle } from '../../src/shared/corrispettivi/comandi'
import { type Parcella, copiaParcella, creaParcella, definisciIn, esitoDi, parcellaValida } from '../../src/shared/corrispettivi/parcelle'
import { paginaParcelle, stampaParcella } from '../../src/shared/corrispettivi/pagina'
import { type Privata, parametroP140 } from '../../src/shared/corrispettivi/privata'
import { FASI_140, TIPICHE_140, Z1_140, Z2_140 } from '../../src/shared/corrispettivi/tavole-140'
import { aggiungiParcelleCopiate, esitoParcella, impostaParcella, nuovaParcella, nuovoComputo, nuovoLavoro, parcelleDelFile, righeParcellaQE, totaliParcelle, type Lavoro } from '../../src/shared/lavoro'
import { paginaCorrispettivi } from '../../src/shared/lavoro/parcelle-pagina'
import { normalizzaQE } from '../../src/shared/quadro-economico'

const mano = (o: { valore?: number | null }) => ({ valore: o.valore ?? 0, spiega: 'scritto a mano' })
const con = (privata: Partial<Privata>, x: Partial<Parcella> = {}): Parcella => ({ ...creaParcella('p', { motivo: 'privato' }), ...x, privata: { righe: [], ...privata } })
const QUATTRO: Privata['righe'] = [
  { id: 'r1', descrizione: 'Progetto', modo: 'corpo', importo: 5000 }, { id: 'r2', descrizione: 'Direzione lavori', modo: 'percentuale', base: 100000, pct: 4.5 },
  { id: 'r3', descrizione: 'Assistenza', modo: 'ore', quantita: 12.5, prezzo: 60 }, { id: 'r4', descrizione: 'Sopralluoghi', modo: 'prestazione', quantita: 3, prezzo: 150 }]
const a = (p: Parcella) => ({ parcelle: [p], dati: { oggetto: 'Casa di prova', committente: 'Anna Verdi' }, valuta: mano })

describe('i conti', () => {
  it('i quattro modi si sommano, e i conti arrivano al netto', () => {
    const e = esitoDi(con({ righe: QUATTRO, ritenutaPct: 20 }, { spesePct: 10, scontoPct: 5 }), mano)
    expect(e.privato!.righe.map((r) => r.importo)).toEqual([5000, 4500, 750, 450])
    expect([e.compenso, e.sconto, e.spese, e.totale]).toEqual([10700, 535, 1070, 11235])
    // cassa 4%, IVA 22% su compenso e cassa, ritenuta sul solo compenso con le spese
    expect([e.privato!.cassa, e.privato!.iva, e.privato!.lordo, e.privato!.ritenuta, e.privato!.netto]).toEqual([449.4, 2570.57, 14254.97, 2247, 12007.97])
    expect(e.avvisi).toEqual([])
  })
  it('le spese in euro vincono sulla percentuale; senza ritenuta il netto è il totale', () => {
    const e = esitoDi(con({ righe: QUATTRO, speseImporto: 200 }, { spesePct: 10, ivaPct: 0 }), mano)
    expect([e.spese, e.totale, e.privato!.iva]).toEqual([200, 10900, 0]); expect(e.privato!.netto).toBe(e.privato!.lordo)
  })
  it('una riga incompleta non vale zero in silenzio: lo dice', () => {
    const e = esitoDi(con({ righe: [{ id: 'r1', descrizione: 'DL', modo: 'percentuale', pct: 4 }, { id: 'r2', descrizione: '', modo: 'ore', quantita: 3 }] }), mano)
    expect(e.privato!.righe.map((r) => r.importo)).toEqual([null, null])
    expect(e.avvisi).toEqual(['DL: manca l\'importo dei lavori', 'Una riga senza descrizione: manca la tariffa oraria'])
  })
})

describe('la percentuale su una revisione', () => {
  const r = nuovoComputo(nuovoLavoro(), { fase: 'esecutivo', data: '01/01/2026' })
  const base = (id: string, valore = 80000): Lavoro => { const n = nuovaParcella(r.lavoro, { motivo: 'privato' }); return impostaParcella(n.lavoro, n.id, { privata: { righe: [{ id: 'r1', descrizione: 'DL', modo: 'percentuale', pct: 5, base: valore, fonte: id ? { da: 'computo', rev: id } : { da: 'mano' } }] } }) }
  const valuta = (v: number) => () => ({ valore: v, spiega: 'Computo' })
  it('definita, tiene i lavori di quel giorno; la copia parte da lì', () => {
    const p = base(r.id).parcelle![0]!, d = definisciIn([p], p.id, '26/12/2026', valuta(200000))[0]!
    expect(esitoDi(p, valuta(300000)).totale).toBe(15000); expect(esitoDi(d, valuta(300000)).totale).toBe(10000)
    const m = base('').parcelle![0]!, dm = definisciIn([m], m.id, '26/12/2026', mano)[0]!
    expect(copiaParcella('c', dm, { motivo: 'privato' })).toMatchObject({ motivo: 'privato', privata: { righe: [{ base: 80000 }] } })
  })
  it('una revisione tolta si dice, e non dà zero di nascosto', () => {
    const l = base('sparita'); expect(esitoParcella(l, l.parcelle![0]!).avvisi.join()).toMatch(/revisione .* non c'è più/)
    expect(paginaCorrispettivi(l, l.parcelle![0]!)).toContain('lvCoFonte(0,this.value)')
  })
  it('portata in un altro file i lavori restano scritti', () => {
    const [x] = parcelleDelFile({ tools: { lavoro: base('') } } as never), q = aggiungiParcelleCopiate(nuovoLavoro(), [x!.parcella]).lavoro
    expect(esitoParcella(q, q.parcelle![0]!).totale).toBe(4000); expect(x!.parcella.privata!.righe[0]!.fonte).toEqual({ da: 'mano' })
  })
  it('nel quadro economico va l\'imponibile, con la sua cassa e la sua IVA', () => {
    const l = base(''), p = { ...l.parcelle![0]!, cassaPct: 5 }, tot = Object.values(totaliParcelle(l))[0]!.totale
    expect(righeParcellaQE(normalizzaQE(undefined), p, tot)!.filter((x) => /Spese tecniche —|previdenziale/.test(x.descrizione)).map((x) => x.valore)).toEqual([4000, 5])
  })
})

describe('il D.M. 140/2012', () => {
  it('le tavole sono intere: 35 tipi di opere, 102 prestazioni, codici e fasi che tornano', () => {
    expect(Z1_140).toHaveLength(35); expect(Z2_140).toHaveLength(102); expect(new Set(Z2_140.map((x) => x.codice)).size).toBe(102)
    for (const z of Z1_140) expect(z.min, z.nome).toBeLessThan(z.max)
    for (const z of Z2_140) { expect(FASI_140.map(([f]) => f)).toContain(z.fase); expect(Object.keys(z.q).length, z.codice).toBeGreaterThan(0) }
    for (const c of Object.values(TIPICHE_140).flatMap((x) => x.codici)) expect(Z2_140.some((z) => z.codice === c), c).toBe(true)
    const q = (c: string) => Z2_140.find((z) => z.codice === c)!.q
    expect(q('QbII.01')).toEqual({ E: 0.23, S: 0.18, IA: 0.2, V: 0.22, D: 0.2, T: 0.25, P: 0.22 }); expect(q('QcI.01').S).toBe(0.38); expect(q('QdI.04')).toEqual({ S: 0.22 }); expect(q('QaII.02').U).toBe(0.009)
  })
  const righe: Privata['righe'] = [{ id: 'r1', descrizione: 'DL', modo: 'percentuale', base: 100000, pct: 2.9 }, { id: 'r2', descrizione: 'Catasto', modo: 'corpo', importo: 5000, fuori140: true }]
  const confronto = { opere: [{ id: 'o1', tipo: 'E3' }], prestazioni: [{ codice: 'QcI.01' }] }
  it('minimo e massimo dal grado di complessità, sui lavori della riga a percentuale', () => {
    const k = esitoDi(con({ righe, confronto }), mano).privato!.confronto!, P = 0.03 + 10 / 100000 ** 0.4
    expect(k.opere[0]).toMatchObject({ v: 100000, proposto: true }); expect(k.min).toBeCloseTo(100000 * 0.7 * 0.32 * P, 2); expect(k.max).toBeCloseTo(100000 * 1.3 * 0.32 * P, 2)
    // il catasto è fuori dal confronto
    expect(k).toMatchObject({ compenso: 2900, esito: 'sotto' })
  })
  it('sotto i 25.000 € il parametro P continua a salire: il tetto è del decreto del 2016', () => {
    expect(parametroP140(10000)).toBeCloseTo(0.03 + 10 / 10000 ** 0.4, 10); expect(parametroP140(10000)).toBeGreaterThan(parametroP140(25000)); expect(parametroP140(0)).toBe(0)
  })
  it('l\'avviso dell\'equo compenso c\'è solo se il cliente ci rientra e il compenso è sotto', () => {
    const av = (x: Partial<Privata>) => esitoDi(con({ righe, confronto, ...x }), mano).avvisi.join()
    expect(av({ equo: 'si' })).toMatch(/sotto il minimo .*L\. 49\/2023/); expect(av({ equo: 'no' })).toBe(''); expect(av({})).toBe('')
    expect(av({ equo: 'si', righe: [{ ...righe[0]!, pct: 9 }] })).toBe('')
  })
  it('una prestazione non prevista per la categoria non conta; senza prestazioni non c\'è un esito', () => {
    const k = (c: Privata['confronto']) => esitoDi(con({ righe, confronto: c }), mano).privato!.confronto!
    expect(k({ ...confronto, prestazioni: [{ codice: 'QdI.04' }] })).toMatchObject({ max: 0, esito: null }); expect(k({ ...confronto, prestazioni: [] }).esito).toBeNull()
  })
})

describe('pagina, stampa e forma', () => {
  const p = con({ righe: [...QUATTRO, { id: 'r5', descrizione: '<b>x</b>', modo: 'corpo' }], equo: 'si', ritenutaPct: 20, confronto: { opere: [{ id: 'o1', tipo: 'E3', valore: 100000 }], prestazioni: [{ codice: 'QbII.01' }] } })
  it('la stampa ha righe e conti, e non porta il confronto', () => {
    const h = stampaParcella(a(p), p, esitoDi(p, mano), '26/12/2026')
    for (const t of ['Compenso professionale', '4,5% di € 100.000,00', '12,5 ore a € 60,00', 'Netto da pagare', 'da completare', '&lt;b&gt;x']) expect(h).toContain(t)
    expect(h).not.toMatch(/140\/2012|49\/2023|D\.Lgs\. 36\/2023/)
  })
  it('la pagina ha i suoi comandi, e niente del calcolo pubblico', () => {
    const h = paginaParcelle(a(p), p); expect(h).toContain('lvCoRigaNuova(\'ore\')'); expect(h).toContain('lvCo140Opera(0'); expect(h).toContain('60 giorni'); expect(h).not.toMatch(/lvCoOperaNuova|lvCoTipiche|Tavola Z-1\)/)
  })
  it('una parcella di un altro strumento si riconosce, rotta no', () => {
    expect(parcellaValida(JSON.parse(JSON.stringify(p)))).toBe(true)
    expect(parcellaValida({ ...p, privata: undefined })).toBe(false); expect(parcellaValida({ ...p, motivo: 'gara' })).toBe(false); expect(parcellaValida({ ...p, privata: { righe: [{ id: 'r1', descrizione: '', modo: 'boh' }] } })).toBe(false)
  })
})

describe('i comandi', () => {
  const casa = () => {
    let pp: Parcella[] = []; const detti: string[] = []
    const k = comandiParcelle({ parcelle: () => pp, cambia: (f) => { pp = f(pp) }, nuova: (o) => { pp = [...pp, creaParcella('n', o)]; return 'n' }, valuta: mano, conRevisioni: () => false, stampa: (t) => { detti.push(t) }, render: () => undefined, toast: (m) => { detti.push(m) }, oggi: () => '26/12/2026' })
    k.comandi.lvCoNuova('privato')
    return { ...k.comandi, detti, x: () => pp[0]!, e: () => esitoDi(pp[0]!, mano) }
  }
  it('si compila riga per riga; il modo si cambia senza perdere quello che c\'era', () => {
    const c = casa(); c.lvCoStampa(); expect(c.detti.pop()).toMatch(/almeno una prestazione/)
    c.lvCoRiga(0, 'descrizione', ' Progetto '); c.lvCoRiga(0, 'importo', '1.500,50'); c.lvCoRigaNuova('percentuale'); c.lvCoRiga(1, 'base', '100000'); c.lvCoRiga(1, 'pct', '3'); c.lvCoRigaNuova('percentuale')
    expect(c.x().privata!.righe[2]).toMatchObject({ id: 'r3', base: 100000 }); c.lvCoRigaTogli(2); expect(c.e().compenso).toBe(4500.5)
    c.lvCoRiga(0, 'modo', 'ore'); c.lvCoRiga(0, 'modo', 'corpo'); expect(c.e().compenso).toBe(4500.5)
    c.lvCoRiga(1, 'pct', '300'); expect(c.x().privata!.righe[1]!.pct).toBe(3); c.lvCoStampa(); expect(c.detti.pop()).toMatch(/^Compenso — /)
  })
  it('spese in percentuale e in euro si escludono; la ritenuta propone il 20', () => {
    const c = casa(); c.lvCoSet('spesePct', '10'); c.lvCoSet('speseImporto', '250'); expect(c.x()).toMatchObject({ spesePct: null, privata: { speseImporto: 250 } })
    c.lvCoSet('spesePct', '5'); expect(c.x()).toMatchObject({ spesePct: 5, privata: { speseImporto: null } })
    c.lvCoSet('ritenuta', '1'); expect(c.x().privata!.ritenutaPct).toBe(20); c.lvCoSet('ritenuta', ''); expect(c.x().privata!.ritenutaPct).toBeNull()
    c.lvCoSet('motivo', 'gara'); expect(c.x().motivo).toBe('privato')
  })
  it('il confronto: opere, prestazioni, e una prestazione per una sola opera', () => {
    const c = casa(), k = () => c.x().privata!.confronto!; c.lvCoSet('confronto', '1'); c.lvCo140Opera(0, 'valore', '100000'); c.lvCo140Opera(-1, 'nuova', ''); c.lvCo140Opera(1, 'valore', '50000'); c.lvCo140Tipiche('dl')
    expect(k().prestazioni).toEqual([{ codice: 'QcI.01' }, { codice: 'QcI.02' }]); c.lvCo140Prest('QcI.02', false, 'o1'); expect(k().prestazioni[1]).toEqual({ codice: 'QcI.02', opere: ['o2'] })
    c.lvCo140Opera(1, 'togli', ''); expect(k()).toMatchObject({ opere: [{ id: 'o1' }], prestazioni: [{ codice: 'QcI.01' }] }); c.lvCoSet('confronto', ''); expect(c.x().privata!.confronto).toBeUndefined()
  })
})
