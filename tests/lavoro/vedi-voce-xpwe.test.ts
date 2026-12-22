/** «Vedi voce» da XPWE (Quadra_3.3.0_da_fare, punto 4): un richiamo vero, non una scritta. Dati di fantasia. */
import { describe, expect, it } from 'vitest'
import { type Lavoro, controlliRichiami, importaPerizia, chiudi, importiRevisione, modificaArticolo, modificaVoce, nuovaPerizia, nuovoComputo, nuovoLavoro, promuoviAContratto, quantitaVoce, revisione, scrittaInRichiamo } from '../../src/shared/lavoro'
import { buildXpwe, parseXpwe, xpweToVoci } from '../../src/shared/xpwe/xpwe'
import { computoDaXpwe, versoXpwe } from '../../src/tools/lavoro/xpwe'
import { misurePerStampa } from '../../src/shared/lavoro/richiami'
import { paginaControlli } from '../../src/tools/lavoro/dati-pagina'

const D = '01/12/2026'
const rg = (o: { vv?: string; d?: string; pu?: string; lu?: string; la?: string; h?: string; q: string; fl?: string }): string =>
  `<RGItem ID="1"><IDVV>${o.vv ?? '-2'}</IDVV><Descrizione>${o.d ?? ''}</Descrizione><PartiUguali>${o.pu ?? ''}</PartiUguali><Lunghezza>${o.lu ?? ''}</Lunghezza><Larghezza>${o.la ?? ''}</Larghezza><HPeso>${o.h ?? ''}</HPeso><Quantita>${o.q}</Quantita><Flags>${o.fl ?? (o.vv ? '32768' : '0')}</Flags></RGItem>`
const file = (voci: [string, string[]][]): string => `<?xml version="1.0"?><PweDocumento><TipoDocumento>1</TipoDocumento><PweMisurazioni><PweElencoPrezzi>
  ${['A.1', 'B.1', 'C.1'].map((c, i) => `<EPItem ID="${i + 1}"><Tariffa>${c}</Tariffa><DesRidotta>Lavorazione ${c}</DesRidotta><UnMisura>m2</UnMisura><Prezzo1>${10 * (i + 1)}</Prezzo1></EPItem>`).join('')}
  </PweElencoPrezzi><PweVociComputo>${voci.map(([ep, righe], i) => `<VCItem ID="${i + 1}"><IDEP>${ep}</IDEP><PweVCMisure>${righe.join('')}</PweVCMisure></VCItem>`).join('')}</PweVociComputo></PweMisurazioni></PweDocumento>`

// la voce 2 richiama la 1 (che viene prima) con i suoi fattori e in detrazione; la 1 non richiama nulla; la 3 richiama la 2
const XML = file([
  ['1', [rg({ d: 'pareti', lu: '20', h: '2.5', q: '50' })]],
  ['2', [rg({ d: 'fondo', lu: '30', la: '4', q: '120' }), rg({ vv: '1', d: 'meno intonaco', q: '-50', fl: '32769' }), rg({ vv: '1', d: 'due mani', pu: '1+1', la: '0.5', q: '50' })]],
  ['3', [rg({ vv: '2', q: '120' })]],
])
function importa(xml: string): { l: Lavoro; r: string; avvisi: string[] } {
  const c = nuovoComputo(nuovoLavoro({ oggetto: 'Prova' }), { fase: 'esecutivo', data: D }), doc = parseXpwe(xml)
  return { l: computoDaXpwe(c.lavoro, c.id, doc).lavoro, r: c.id, avvisi: doc.avvisi }
}

describe('l\'IDVV diventa un richiamo', () => {
  it('coi fattori della riga, le formule e il segno; il codice non entra nella descrizione', () => {
    const { l, r, avvisi } = importa(XML), [a, b, c] = revisione(l, r).voci
    expect(avvisi).toEqual([])
    expect([a, b, c].map((v) => quantitaVoce(v!))).toEqual([50, 120, 120])
    expect(b!.misure[1]).toMatchObject({ descrizione: 'meno intonaco', vediVoce: a!.id, n: -1, l1: 50, quantita: -50 })
    expect(b!.misure[2]).toMatchObject({ descrizione: 'due mani', vediVoce: a!.id, n: 2, l1: 50, l2: 0.5, formule: { n: '1+1' } })
    expect(c!.misure[0]).toMatchObject({ vediVoce: b!.id }); expect(c!.misure[0]!.descrizione).toBeFalsy()
  })
  it('cambiano l\'articolo e la quantità della voce richiamata: codice e quantità seguono', () => {
    const { l, r } = importa(XML), [a, b, c] = revisione(l, r).voci
    let x = modificaArticolo(l, r, a!.articolo, { codice: 'A.9' })
    x = modificaVoce(x, r, a!.id, { misure: [{ descrizione: 'pareti', l1: 40, h: 2.5, quantita: 100 }] })
    const rr = revisione(x, r), b2 = rr.voci.find((v) => v.id === b!.id)!
    expect(b2.misure.map((m) => m.quantita)).toEqual([120, -100, 100]); expect(quantitaVoce(rr.voci.find((v) => v.id === c!.id)!)).toBe(120)
    expect(misurePerStampa(rr, b2.misure).map((m) => m.descrizione)).toEqual(['fondo', 'meno intonaco (vedi voce A.9)', 'due mani (vedi voce A.9)'])
  })
  it('andata e ritorno: stesso totale, IDVV nel file, detrazioni comprese', () => {
    const { l, r } = importa(XML), out = buildXpwe(versoXpwe(l, revisione(l, r)))
    expect(out).toMatch(/<IDVV>1<\/IDVV><Descrizione>meno intonaco<\/Descrizione><PartiUguali>1<\/PartiUguali><Lunghezza><\/Lunghezza>.*?<Flags>32769<\/Flags>/)
    const due = importa(out)
    expect(importiRevisione(revisione(due.l, due.r))).toEqual(importiRevisione(revisione(l, r)))
    expect(revisione(due.l, due.r).voci.map((v) => v.misure.map(({ vediVoce, ...m }) => ({ ...m, vv: !!vediVoce })))).toEqual(revisione(l, r).voci.map((v) => v.misure.map(({ vediVoce, ...m }) => ({ ...m, vv: !!vediVoce }))))
  })
  it('la riga con anche la lunghezza: il fattore trova un altro posto, la quantità è quella', () => {
    const { l, r } = importa(file([['1', [rg({ lu: '10', q: '10' })]], ['2', [rg({ vv: '1', pu: '2', lu: '1+2', la: '4', h: '0.5', q: '120' }), rg({ vv: '1', lu: '3', q: '30' })]]]))
    const b = revisione(l, r).voci[1]!
    expect(b.misure.map((m) => m.quantita)).toEqual([120, 30])
    expect(b.misure[0]).toMatchObject({ n: 6, l1: 10, l2: 4, h: 0.5, formule: { n: '(2)*(1+2)' } }); expect(b.misure[1]).toMatchObject({ l1: 10, l2: 3 })
  })
  it('circolare, o verso una voce che non c\'è: resta il numero del file, con un avviso', () => {
    const { l, r, avvisi } = importa(file([['1', [rg({ vv: '2', q: '7' })]], ['2', [rg({ vv: '1', q: '8' })]], ['3', [rg({ vv: '99', pu: '2', q: '6' })]]]))
    const vv = revisione(l, r).voci
    expect(vv.map((v) => quantitaVoce(v))).toEqual([7, 8, 6]); expect(vv.some((v) => v.misure.some((m) => m.vediVoce))).toBe(false)
    expect(avvisi).toHaveLength(3); expect(avvisi[0]).toMatch(/A\.1.*B\.1 è circolare.*7/); expect(avvisi[2]).toMatch(/nel file non c'è.*6/)
  })
  it('anche nella perizia; nelle misure di una contabilità resta il numero con la scritta', () => {
    const c = importa(XML), k = promuoviAContratto(chiudi(c.l, c.r, D), c.r, { data: D, ribassoPct: 0 }), p = nuovaPerizia(chiudi(k.lavoro, k.id, D), { data: D })
    const e = importaPerizia(p.lavoro, p.id, xpweToVoci(parseXpwe(XML), { richiami: true }).map((v) => ({ chiave: v.chiave!, articolo: { codice: v.codice, descrizione: '', um: v.um!, prezzo: v.prezzo!, origine: 'prezzario' as const }, voce: { misure: v.misurazioni! } })))
    const vv = revisione(e.lavoro, p.id).voci
    expect(vv[1]!.misure[1]!.vediVoce).toBe(vv[0]!.id); expect(vv.map((v) => quantitaVoce(v))).toEqual([50, 120, 120])
    expect(xpweToVoci(parseXpwe(XML))[1]!.misurazioni![1]).toEqual({ descrizione: 'meno intonaco (vedi voce A.1)', n: -1, l1: 50, l2: null, h: null, quantita: -50 })
  })
})

describe('le scritte dei lavori già importati', () => {
  /** Come entrava fino alla 3.3.0: il numero e la scritta. */
  function vecchio(): { l: Lavoro; r: string } {
    const { l, r } = importa(XML), rr = revisione(l, r), b = rr.voci[1]!
    return { l: modificaVoce(l, r, b.id, { misure: b.misure.map(({ vediVoce, ...m }) => (vediVoce ? { ...m, descrizione: `${m.descrizione} (vedi voce A.1)` } : m)) }), r }
  }
  it('il codice c\'è una volta e la quantità torna: si propone il richiamo, e lo fa solo l\'utente', () => {
    const { l, r } = vecchio(), b = revisione(l, r).voci[1]!, cc = controlliRichiami(l)
    expect(cc.map((c) => [c.livello, c.richiamo])).toEqual([['nota', { voce: b.id, riga: 1 }], ['nota', { voce: b.id, riga: 2 }]])
    expect(paginaControlli(l)).toContain(`lvScrittaInRichiamo('${r}','${b.id}',1)`)
    const x = scrittaInRichiamo(l, r, b.id, 1), m = revisione(x, r).voci[1]!.misure[1]!
    expect(m).toMatchObject({ descrizione: 'meno intonaco', vediVoce: revisione(x, r).voci[0]!.id, n: -1, quantita: -50 })
    expect(importiRevisione(revisione(x, r))).toEqual(importiRevisione(revisione(l, r))); expect(controlliRichiami(x)).toHaveLength(1)
  })
  it('il codice non c\'è più: avviso; la quantità non torna: nessuna proposta; revisione chiusa: niente', () => {
    const { l, r } = vecchio(), a = revisione(l, r).voci[0]!
    const x = modificaArticolo(l, r, a.articolo, { codice: 'A.9' }), cc = controlliRichiami(x)
    expect(cc.map((c) => c.livello)).toEqual(['avviso', 'avviso']); expect(cc[0]!.testo).toMatch(/B\.1, riga 2.*«vedi voce A\.1».*nessuna voce/)
    const y = modificaVoce(l, r, a.id, { misure: [{ l1: 99, quantita: 99 }] })
    expect(controlliRichiami(y)).toEqual([]); expect(() => scrittaInRichiamo(y, r, revisione(y, r).voci[1]!.id, 1)).toThrow(/cambiati/)
    expect(controlliRichiami(chiudi(x, r, D))).toEqual([])
  })
})
