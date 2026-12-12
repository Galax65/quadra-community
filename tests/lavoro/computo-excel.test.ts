import { describe, it, expect } from 'vitest'
import { numeroExcel, strutturaExcel, umDaSommano, vociDaExcel } from '../../src/shared/xpwe/excel-computo'
import { computoDaVoci } from '../../src/tools/lavoro/xpwe'
import { nuovoComputo, nuovoLavoro, revisione, importiRevisione } from '../../src/shared/lavoro'

/** IL COMPUTO DA EXCEL di un altro programma: griglie di fantasia, come le dà SheetJS. */

// formato A: l'export «a stampa», l'unità sulla riga SOMMANO
const A: unknown[][] = [
  ['', 'COMPUTO METRICO ESTIMATIVO'],
  ['', 'Nr.', 'TARIFFA', 'DESIGNAZIONE DEI LAVORI', 'par.ug.', 'Quantità', 'unitario', 'TOTALE'],
  ['', '', '', 'LAVORI A MISURA'],
  ['', '1', 'E.01.010', 'Scavo a sezione obbligata'],
  ['', '', '', '001 - Opere di scavo'],
  ['', '', '', 'Scavo a sezione obbligata, eseguito con mezzi meccanici, compreso il carico sui mezzi di trasporto'],
  ['', '', '', 'MISURAZIONI:'],
  ['', '', '', 'Plinti', '4', '', ''],
  ['', '', '', 'SOMMANO m³', '', '12,50', '18,40', '230,00'],
  ['', '2', 'E.02.020', 'Calcestruzzo per fondazioni'],
  ['', '', '', '002 - Strutture'],
  ['', '', '', 'SOMMANO m³', '', '1.250,00', '145,00', '181.250,00'],
]

// formato B: la colonna U.M. sulla riga della voce, numeri col punto decimale
const B: unknown[][] = [
  ['Nr.', 'Tariffa', 'Designazione dei lavori', 'U.M.', 'Par.ug.', 'Quantità', 'Prezzo unitario', 'Importo'],
  ['1', 'P.01', 'Pavimento in gres', 'm²', '', '', '', ''],
  ['', '', 'SOMMANO', '', '', '35.20', '42.50', '1496.00'],
]

// la tabella fatta a mano: una riga per voce, i titoli fanno da categoria
const T: unknown[][] = [
  ['Codice', 'Descrizione', 'U.M.', 'Quantità', 'Prezzo', 'Importo'],
  ['', 'DEMOLIZIONI', '', '', '', ''],
  ['D.1', 'Demolizione di tramezzi', 'm²', 24, 15.5, 372],
  ['D.2', 'Rimozione di pavimento', 'm²', '40,00', '12,00', '480,00'],
  ['', 'IMPIANTI', '', '', '', ''],
  ['I.1', 'Punto luce', 'cad', 12, 35, 420],
  ['', 'TOTALE', '', '', '', 1272],
]

describe('il computo da Excel', () => {
  it('formato A: voce dal numero e dalla tariffa, quantità e prezzo su SOMMANO, categoria dal percorso', () => {
    const { voci, struttura } = vociDaExcel(A)
    expect(struttura.formato).toBe('A')
    expect(voci).toHaveLength(2)
    expect(voci[0]).toMatchObject({ codice: 'E.01.010', desc_short: 'Scavo a sezione obbligata', um: 'm³', qty: 12.5, prezzo: 18.4, categoria: 'Opere di scavo' })
    expect(voci[0]!.declaratoria).toMatch(/mezzi meccanici/)
    expect(voci[1]).toMatchObject({ codice: 'E.02.020', qty: 1250, prezzo: 145, categoria: 'Strutture' })
  })
  it('formato B: l\'unità sulla riga della voce, il punto decimale riconosciuto', () => {
    const { voci, struttura } = vociDaExcel(B)
    expect(struttura.formato).toBe('B')
    expect(struttura.decimale).toBe('.')
    expect(voci[0]).toMatchObject({ codice: 'P.01', um: 'm²', qty: 35.2, prezzo: 42.5 })
  })
  it('la tabella: una riga per voce, numeri come numeri o come testo, i titoli sono le categorie, i totali no', () => {
    const { voci, struttura } = vociDaExcel(T)
    expect(struttura.formato).toBe('tabella')
    expect(voci.map((v) => [v.codice, v.qty, v.prezzo, v.categoria])).toEqual([
      ['D.1', 24, 15.5, 'DEMOLIZIONI'], ['D.2', 40, 12, 'DEMOLIZIONI'], ['I.1', 12, 35, 'IMPIANTI'],
    ])
  })
  it('i numeri e l\'unità di SOMMANO', () => {
    expect(numeroExcel('1.234,56')).toBe(1234.56)
    expect(numeroExcel('1,234.56', '.')).toBe(1234.56)
    expect(numeroExcel(7.5)).toBe(7.5)
    expect(numeroExcel('')).toBe(0)
    expect(umDaSommano('SOMMANO 1 cad')).toBe('cad')
    expect(strutturaExcel([['niente']]).testata).toBe(-1)
  })
  it('le voci entrano nella revisione con la quantità, e l\'importo torna', () => {
    const c = nuovoComputo(nuovoLavoro({ codice: 'XL1', oggetto: 'Prova' }), { fase: 'esecutivo' as never, numero: 1, data: '01/01/2026' })
    const l = computoDaVoci(c.lavoro, c.id, vociDaExcel(T).voci)
    const r = revisione(l, c.id)
    expect(r.voci).toHaveLength(3)
    expect(importiRevisione(r).lavori + importiRevisione(r).sicurezza).toBeCloseTo(1272)
  })
})
