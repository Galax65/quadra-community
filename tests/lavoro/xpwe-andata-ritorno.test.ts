/**
 * IL GIRO COMPLETO XPWE: un computo esportato e riletto è lo stesso computo.
 * Voci nell'ordine, misure con formule e detrazioni, categorie su tre livelli
 * con l'ordine dei rami, WBS con i nomi, rami senza voci, lavori a corpo con il
 * sotto-computo, sicurezza, nuovi prezzi (con il codice d'origine e il ribasso),
 * prezzi con più di due decimali, analisi con righe, tipi, spese, utile, quantità
 * di riferimento e arrotondamento. E il file resta leggibile dagli altri
 * programmi: le analisi stanno nel tracciato, l'estensione aggiunge soltanto.
 * Dati inventati.
 */
import { describe, it, expect } from 'vitest'
import {
  nuovoLavoro, nuovoComputo, aggiungiArticolo, aggiungiVoce, modificaVoce, cambiaStruttura, analisiDaArticolo, modificaAnalisi, aggiungiRigaAnalisi, applicaAnalisi,
  analisiDi, revisione, importiRevisione, strutturaDi, type Lavoro,
} from '../../src/shared/lavoro'
import { calcolaAnalisi } from '../../src/shared/compositore/analisi-prezzi'
import { buildXpwe, parseXpwe } from '../../src/shared/xpwe/xpwe'
import { computoDaXpwe, opzioniXpwe, versoXpwe } from '../../src/tools/lavoro/xpwe'

const CAT = ' · '
function lavoroRicco(): { l: Lavoro; rev: string } {
  let l = nuovoLavoro({ oggetto: 'Prova' })
  const c = nuovoComputo(l, { fase: 'esecutivo', data: '01/02/2026' }); l = c.lavoro
  const art = (o: Parameters<typeof aggiungiArticolo>[2]): string => { const a = aggiungiArticolo(l, c.id, o); l = a.lavoro; return a.id }
  const scavo = art({ codice: 'A.01', descrizione: 'Scavo', estesa: 'Scavo a sezione obbligata in terreno di qualsiasi natura', um: 'm3', prezzo: 12.345678, origine: 'prezzario', incMdo: 35 })
  const ponteggio = art({ codice: 'S.01', descrizione: 'Ponteggio', um: 'm2', prezzo: 8.5, origine: 'prezzario', sicurezza: true })
  const corpo = art({ codice: 'C.01', descrizione: 'Impianto elettrico', um: 'a corpo', prezzo: 15000, origine: 'manuale' })
  const np = art({ codice: 'NP.01', descrizione: 'Scavo in roccia', um: 'm3', prezzo: 48.2, origine: 'np', codiceOrig: 'A.01', soggettoRibasso: false })
  const parete = art({ codice: 'X.01', descrizione: 'Parete attrezzata', um: 'm2', prezzo: 100, origine: 'manuale' })
  const voce = (articolo: string, categoria: string, quantita?: number): string => { const v = aggiungiVoce(l, c.id, { articolo, categoria, ...(quantita != null ? { quantita } : {}) }); l = v.lavoro; return v.id }
  const v1 = voce(scavo, `Opere edili${CAT}Scavi${CAT}A sezione`)
  l = modificaVoce(l, c.id, v1, { wbs: '01.02', misure: [
    { descrizione: 'fondazioni', n: 2, l1: 7, l2: 0.8, h: 1.2, quantita: 13.44, formule: { l1: '3,5x2' } },
    { descrizione: 'a dedurre', n: -1, l1: 2, l2: 0.8, h: 1.2, quantita: -1.92 },
  ] })
  voce(ponteggio, `Sicurezza`, 250)
  const v3 = voce(corpo, `Impianti${CAT}Elettrico`, 1)
  l = modificaVoce(l, c.id, v3, { corpo: true, wbs: '02', sottoComputo: [{ id: 's1', codice: 'E.1', descrizione: 'Quadro', um: 'cad', qty: 1, prezzo: 4000 }, { id: 's2', descrizione: 'Linee', um: 'm', qty: 220, prezzo: 50 }] })
  voce(np, `Opere edili${CAT}Scavi${CAT}In roccia`, 3.5)
  voce(parete, `Opere edili${CAT}Finiture`, 42.75)
  // l'analisi della parete: per 10 m², arrotondata a 5 centesimi, con spese e utile suoi
  const an = analisiDaArticolo(l, c.id, parete); l = an.lavoro
  l = modificaAnalisi(l, an.id, { quantitaRiferimento: 10, arrotondamento: 0.05, speseGeneraliPct: 13, utileImpresaPct: 11 })
  l = aggiungiRigaAnalisi(l, an.id, { tipo: 'materiale', descrizione: 'Pannelli', um: 'm2', quantita: 10.5, prezzoUnitario: 62.4 })
  l = aggiungiRigaAnalisi(l, an.id, { tipo: 'manodopera', descrizione: 'Operaio specializzato', um: 'ora', quantita: 6, prezzoUnitario: 33.17 })
  l = aggiungiRigaAnalisi(l, an.id, { tipo: 'nolo', descrizione: 'Trabattello', um: 'giorno', quantita: 0.5, prezzoUnitario: 40 })
  l = applicaAnalisi(l, an.id, c.id).lavoro
  // la struttura: rami in un ordine scelto, nomi delle WBS, un ramo ancora vuoto
  l = cambiaStruttura(l, c.id, ({ s }) => {
    s.ordineLivelli = [['Sicurezza', 'Impianti', 'Opere edili'], ['Elettrico', 'Finiture', 'Scavi'], ['In roccia', 'A sezione']]
    s.wbsNodi = { '01': 'Edificio A', '01.02': 'Fondazioni', '02': 'Impianti' }
    s.dichiarate = [`Opere esterne${CAT}Recinzioni`]
  })
  return { l, rev: c.id }
}

describe('XPWE andata e ritorno, senza perdite', () => {
  const { l, rev } = lavoroRicco()
  const r = revisione(l, rev)
  const xml = buildXpwe(versoXpwe(l, r), { datiGenerali: { oggetto: 'Prova' } as never, sorgente: 'Quadra', ...opzioniXpwe(r) })
  let l2 = nuovoLavoro()
  const c2 = nuovoComputo(l2, { fase: 'esecutivo', data: '01/03/2026' }); l2 = c2.lavoro
  const esito = computoDaXpwe(l2, c2.id, parseXpwe(xml)); l2 = esito.lavoro
  const r2 = revisione(l2, c2.id)
  const senzaId = <T extends { id?: string }>(x: T): Omit<T, 'id'> => { const { id: _id, ...y } = x; return y }

  it('gli articoli: descrizioni, unità, prezzi con tutti i decimali, origine, sicurezza, NP', () => {
    const per = (rr: typeof r, cod: string) => rr.articoli.find((a) => a.codice === cod)!
    for (const cod of ['A.01', 'S.01', 'C.01', 'NP.01', 'X.01']) {
      const a = per(r, cod), b = per(r2, cod)
      expect(b, cod).toBeTruthy()
      expect({ d: b.descrizione, e: b.estesa, um: b.um, p: b.prezzo, s: !!b.sicurezza, o: b.codiceOrig, sr: b.soggettoRibasso }, cod)
        .toEqual({ d: a.descrizione, e: a.estesa, um: a.um, p: a.prezzo, s: !!a.sicurezza, o: a.codiceOrig, sr: a.soggettoRibasso })
    }
    expect(per(r2, 'A.01').prezzo).toBe(12.345678)
    expect(per(r2, 'A.01').incMdo).toBe(35)
    expect(per(r2, 'NP.01').origine).toBe('np')
    expect(per(r2, 'X.01').origine).toBe('analisi')
  })
  it('le voci: stesso ordine, misure con formule e detrazioni, categorie, WBS, corpo e sotto-computo', () => {
    const voci = (rr: typeof r) => rr.voci.map((v) => ({
      codice: rr.articoli.find((a) => a.id === v.articolo)!.codice, categoria: v.categoria, wbs: v.wbs, corpo: !!v.corpo,
      quantita: v.misure.length ? undefined : v.quantita,
      misure: v.misure.map((m) => ({ descrizione: m.descrizione, n: m.n, l1: m.l1, l2: m.l2, h: m.h, quantita: m.quantita, formule: m.formule })),
      sotto: (v.sottoComputo || []).map(senzaId),
    }))
    expect(voci(r2)).toEqual(voci(r))
  })
  it('le analisi: righe e tipi, spese, utile, quantità di riferimento, arrotondamento, stesso prezzo', () => {
    const a = analisiDi(l)[0], b = analisiDi(l2)[0]
    expect(esito.analisi).toBe(1)
    expect(b.righe.map((x) => ({ ...x }))).toEqual(a.righe.map((x) => ({ ...x })))
    expect({ sg: b.speseGeneraliPct, ut: b.utileImpresaPct, q: b.quantitaRiferimento, arr: b.arrotondamento }).toEqual({ sg: 13, ut: 11, q: 10, arr: 0.05 })
    expect(calcolaAnalisi(b).prezzoUnitario).toBe(calcolaAnalisi(a).prezzoUnitario)
    expect(r2.articoli.find((x) => x.codice === 'X.01')!.analisi).toBe(b.id)
  })
  it('la struttura: ordine dei rami, nomi delle WBS, rami senza voci', () => {
    const s = strutturaDi(r), s2 = strutturaDi(r2)
    expect(s2.wbsNodi).toEqual(s.wbsNodi)
    expect(s2.dichiarate).toEqual(s.dichiarate)
    for (let k = 0; k < 3; k++) expect(s2.ordineLivelli![k], `livello ${k}`).toEqual(s.ordineLivelli![k].filter((n) => s2.ordineLivelli![k].includes(n)))
    expect(s2.ordineLivelli![0].slice(0, 3)).toEqual(['Sicurezza', 'Impianti', 'Opere edili'])
  })
  it('gli importi sono gli stessi', () => {
    expect(importiRevisione(r2)).toEqual(importiRevisione(r))
  })
  it('per gli altri programmi l\'analisi sta nel tracciato, con le quantità per una unità', () => {
    // 10,5 m² di pannelli per 10 m² → 1,05 per m²; spese e utile nei dati generali del documento
    expect(xml).toMatch(/<PweEPAnalisi><ClcIncSulNetto>0<\/ClcIncSulNetto><PweEPAR><EPARItem ID="1"><Tipo>0<\/Tipo><IDEP>-2<\/IDEP><Descrizione>Pannelli<\/Descrizione><Misura>m2<\/Misura><Qt>1\.05<\/Qt>/)
    expect(xml).toContain('<PweDGModuli><PweDGAnalisi><SpeseUtili>-1</SpeseUtili><SpeseGenerali>13</SpeseGenerali><UtiliImpresa>11</UtiliImpresa>')
    expect(xml).toContain('<Prezzo1>12.345678</Prezzo1>')
  })
})

describe('i dettagli delle misure', () => {
  it('un fattore con sei decimali torna intero, una formula senza residui di virgola mobile', () => {
    const xml = buildXpwe([{ codice: 'A', desc_short: 'A', um: 'm', prezzo: 1, misurazioni: [
      { n: 2, l1: 0.123456, quantita: 0.246912 },
      { n: 3, l1: 0.884, quantita: 2.652, formule: { n: '1+2' } },
    ] }])
    const r = parseXpwe(xml).voci[0].righe
    expect(r[0].lunghezza).toBe(0.123456)
    expect(r[1].partiUguali).toBe(3)
  })
  it('una riga «vedi voce» senza descrizione non comincia con uno spazio', () => {
    const XML = `<?xml version="1.0"?><PweDocumento><TipoDocumento>1</TipoDocumento><PweMisurazioni><PweElencoPrezzi>
      <EPItem ID="1"><Tariffa>A</Tariffa><DesRidotta>A</DesRidotta><UnMisura>m2</UnMisura><Prezzo1>1</Prezzo1></EPItem>
      <EPItem ID="2"><Tariffa>B</Tariffa><DesRidotta>B</DesRidotta><UnMisura>m2</UnMisura><Prezzo1>1</Prezzo1></EPItem></PweElencoPrezzi>
      <PweVociComputo><VCItem ID="1"><IDEP>1</IDEP><PweVCMisure><RGItem ID="1"><IDVV>-2</IDVV><Lunghezza>10</Lunghezza><Larghezza>2</Larghezza><Quantita>20</Quantita></RGItem></PweVCMisure></VCItem>
      <VCItem ID="2"><IDEP>2</IDEP><PweVCMisure><RGItem ID="2"><IDVV>1</IDVV><Descrizione/><Quantita>20</Quantita><Flags>32768</Flags></RGItem></PweVCMisure></VCItem></PweVociComputo></PweMisurazioni></PweDocumento>`
    const r = parseXpwe(XML).voci[1].righe[0]
    expect(r.descrizione).toBe('(vedi voce A)')
    expect(r.quantita).toBe(20)
  })
})

describe("i capitoli dell'elenco prezzi", () => {
  const conCapitoli = (capitolo: string[]): string[] | undefined => {
    let l = nuovoLavoro({ oggetto: 'Prova' }); const c = nuovoComputo(l, { fase: 'esecutivo', data: '01/02/2026' }); l = c.lavoro
    const a = aggiungiArticolo(l, c.id, { codice: 'A.01', descrizione: 'Scavo', um: 'm3', prezzo: 10, origine: 'prezzario', capitolo }); l = a.lavoro
    l = aggiungiVoce(l, c.id, { articolo: a.id, categoria: 'Edili', quantita: 2 }).lavoro
    const doc = parseXpwe(buildXpwe(versoXpwe(l, revisione(l, c.id))))
    let n = nuovoLavoro({ oggetto: 'Ritorno' }); const d = nuovoComputo(n, { fase: 'esecutivo', data: '01/02/2026' }); n = d.lavoro
    const r = revisione(computoDaXpwe(n, d.id, doc).lavoro, d.id)
    expect(r.voci[0]!.categoria).toBe('Edili') // le categorie del computo sono un'altra cosa
    return r.articoli[0]!.capitolo
  }
  it('tornano tutti e tre, e un livello che manca resta al suo posto', () => {
    expect(conCapitoli(['Opere', 'Scavi & rinterri', 'A mano'])).toEqual(['Opere', 'Scavi & rinterri', 'A mano'])
    expect(conCapitoli(['', 'Scavi'])).toEqual(['', 'Scavi'])
  })
  it('senza capitoli non se ne inventano', () => { expect(conCapitoli([])).toBeUndefined() })
})
