/**
 * LE ANALISI DEI PREZZI arrivano con il computo XPWE: il file non le segna con un
 * attributo ma con le righe dentro l'articolo (PweEPAnalisi), libere o riprese da
 * un altro articolo (la manodopera), e con spese generali e utile nei dati
 * generali. Prima arrivavano come «prezzario»; ora diventano analisi del lavoro,
 * collegate, con lo stesso prezzo. E una voce scritta a mano si compone con
 * un'analisi senza che il suo prezzo cambi da solo. Dati inventati.
 */
import { describe, it, expect } from 'vitest'
import { parseXpwe, xpweToVoci } from '../../src/shared/xpwe/xpwe'
import { nuovoLavoro, nuovoComputo, caricaVoci, importaAnalisi, analisiDi, analisiDaArticolo, aggiungiArticolo, applicaAnalisi, aggiungiRigaAnalisi, revisione, type AnalisiImportata } from '../../src/shared/lavoro'
import { calcolaAnalisi } from '../../src/shared/compositore/analisi-prezzi'
import { daXpwe } from '../../src/tools/lavoro/xpwe'
import { origineArticolo } from '../../src/tools/lavoro/elenco-prezzi-pagina'

const EP = (id: number, tariffa: string, um: string, prezzo: number, extra = '', mdo = 0): string =>
  `<EPItem ID="${id}"><TipoEP>0</TipoEP><Tariffa>${tariffa}</Tariffa><DesRidotta>Voce ${tariffa}</DesRidotta><UnMisura>${um}</UnMisura><Prezzo1>${prezzo}</Prezzo1><IncMDO>${mdo}</IncMDO><PweEPAnalisi>${extra}</PweEPAnalisi></EPItem>`
const RIGA = (tipo: number, idep: number, des: string, um: string, qt: string, prezzo: string): string =>
  `<EPARItem ID="1"><Tipo>${tipo}</Tipo><IDEP>${idep}</IDEP>${des ? `<Descrizione>${des}</Descrizione>` : '<Descrizione/>'}<Misura>${um}</Misura><Qt>${qt}</Qt><Prezzo>${prezzo}</Prezzo><FieldCTL>0</FieldCTL></EPARItem>`
// 50 + 2 × 30 = 110 di costo; +15% spese generali, +10% utile = 139,15
const ANALISI = `<ClcIncSulNetto>0</ClcIncSulNetto><PweEPAR>${RIGA(0, -2, 'Pannello', 'm2', '1.000', '50.00')}${RIGA(1, 9, '', 'ora', '2.000', '30.00')}</PweEPAR>`
const XML = `<?xml version="1.0"?><PweDocumento><TipoDocumento>1</TipoDocumento><PweDatiGenerali><PweDGModuli><PweDGAnalisi><SpeseUtili>-1</SpeseUtili><SpeseGenerali>15</SpeseGenerali><UtiliImpresa>10</UtiliImpresa></PweDGAnalisi></PweDGModuli></PweDatiGenerali>
<PweMisurazioni><PweElencoPrezzi>${EP(1, 'P.01', 'm2', 139.15, ANALISI)}${EP(2, 'M.02', 'm2', 20)}${EP(9, 'OP.01', 'ora', 30, '', 100)}</PweElencoPrezzi>
<PweVociComputo><VCItem ID="1"><IDEP>1</IDEP><Quantita>10</Quantita></VCItem><VCItem ID="2"><IDEP>2</IDEP><Quantita>5</Quantita></VCItem></PweVociComputo></PweMisurazioni></PweDocumento>`

describe('le analisi che arrivano con un computo XPWE', () => {
  const voci = xpweToVoci(parseXpwe(XML))
  it('si leggono righe, articolo ripreso, spese generali e utile', () => {
    const p = voci.find((v) => v.codice === 'P.01')!
    expect(p.analisiPrezzi).toBe(true)
    expect(p.analisi!.speseGeneraliPct).toBe(15)
    expect(p.analisi!.utileImpresaPct).toBe(10)
    expect(p.analisi!.righe[1]).toMatchObject({ codice: 'OP.01', um: 'ora', quantita: 2, prezzo: 30, incMdo: 100 })
    expect(voci.find((v) => v.codice === 'M.02')!.analisi).toBeUndefined()
  })
  it('diventano analisi del lavoro collegate all\'articolo, con lo stesso prezzo del file', () => {
    let l = nuovoLavoro()
    const c = nuovoComputo(l, { fase: 'esecutivo', data: '01/02/2026' }); l = c.lavoro
    l = caricaVoci(l, c.id, voci.map(daXpwe))
    const p = voci.find((v) => v.codice === 'P.01')!
    const dati: AnalisiImportata = { codice: 'P.01', descrizione: 'Voce P.01', um: 'm2', ...p.analisi! }
    l = importaAnalisi(l, c.id, [dati]).lavoro
    const an = analisiDi(l)
    expect(an).toHaveLength(1)
    expect(an[0].righe[1].tipo).toBe('manodopera')
    expect(calcolaAnalisi(an[0]).prezzoUnitario).toBe(139.15)
    const art = revisione(l, c.id).articoli.find((a) => a.codice === 'P.01')!
    expect(art.analisi).toBe(an[0].id)
    expect(origineArticolo(art).testo).toBe('analisi')
    // l'altro articolo arriva dal file senza analisi: «importato», non «prezzario»
    expect(origineArticolo(revisione(l, c.id).articoli.find((a) => a.codice === 'M.02')!).testo).toBe('importato')
  })
})

describe('da una voce scritta a mano alla sua analisi', () => {
  it('l\'analisi nasce dall\'articolo e il prezzo cambia solo quando lo si porta dall\'analisi', () => {
    let l = nuovoLavoro()
    const c = nuovoComputo(l, { fase: 'esecutivo', data: '01/02/2026' }); l = c.lavoro
    const a = aggiungiArticolo(l, c.id, { codice: 'X.01', descrizione: 'Parete attrezzata', um: 'm2', prezzo: 100, origine: 'manuale' }); l = a.lavoro
    expect(origineArticolo(revisione(l, c.id).articoli[0]).testo).toBe('scritto a mano')
    const x = analisiDaArticolo(l, c.id, a.id); l = x.lavoro
    expect(analisiDi(l)[0]).toMatchObject({ codice: 'X.01', descrizioneBreve: 'Parete attrezzata', um: 'm2' })
    expect(revisione(l, c.id).articoli[0]).toMatchObject({ analisi: x.id, prezzo: 100 })
    l = aggiungiRigaAnalisi(l, x.id, { tipo: 'materiale', descrizione: 'Pannelli', um: 'm2', quantita: 1, prezzoUnitario: 80 })
    expect(revisione(l, c.id).articoli[0].prezzo).toBe(100) // non cambia da solo
    l = applicaAnalisi(l, x.id, c.id).lavoro
    const art = revisione(l, c.id).articoli[0]
    expect(art.prezzo).toBe(calcolaAnalisi(analisiDi(l)[0]).prezzoUnitario)
    expect(art.origine).toBe('analisi')
    // una seconda volta riapre la stessa analisi, non ne crea un'altra
    expect(analisiDaArticolo(l, c.id, a.id)).toMatchObject({ id: x.id, nuova: false })
  })
})
