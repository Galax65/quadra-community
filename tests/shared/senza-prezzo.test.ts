/** Le voci di prezzario senza prezzo: restano, segnate; i titoli stanno fuori. Dati di fantasia. */
import { describe, expect, it } from 'vitest'
import { codiciMadre } from '../../src/tools/computo/engine/parsers/senza-prezzo'
import { parseVda } from '../../src/tools/computo/engine/parsers/vda'
import { parseDei } from '../../src/tools/computo/engine/parsers/dei'
import { leggiPrezzarioGriglia, riepilogoLettura } from '../../src/shared/prezzari/leggi-file'
import { cercaNelPrezzario } from '../../src/shared/prezzari/carica'
import { articoloDaRiga } from '../../src/shared/prezzari/cerca-codici'
import { impacchettaImportato } from '../../src/shared/prezzari/per-assistente'
import { packPrezzario, unpackPrezzario } from '../../src/shared/prezzari/pack'
import { analisiDaProposta, articoloDaPrezzario, confrontaListino, nuovoComputo, nuovoLavoro, voceDaArticolo, revisione } from '../../src/shared/lavoro'
import { nuovoPannello, pannelloPrezziHtml } from '../../src/tools/lavoro/prezzi'
import { voceDiPrezzario } from '../../scripts/mcp/lettura'

const FVG: unknown[][] = [
  ['Prezzario regionale dei lavori pubblici Friuli Venezia Giulia 2026/1'],
  ['Codice', 'Breve', 'Estesa', 'Voce', 'Cod. U.M.', 'Des. U.M.', 'Prezzo', 'Pz. Man.', '% Man.'],
  ['90', 'OPERE DI PROVA', '', '', '', '', '', '', ''],
  ['90.1', 'CONFERIMENTI', '', '', '', '', '', '', ''],
  ['90.1.ZZ1', 'CONFERIMENTO DI PROVA', '', '', '', '', '', '', ''],
  ['90.1.ZZ1.01', 'CONFERIMENTO IN IMPIANTO', 'Conferimento di materiale inventato in impianto.', 'x', 'M3', 'm³', '', '', ''],
  ['90.1.ZZ1.01.A', 'Materiale pulito', '', '', 'M3', 'm³', '12.5', '', ''],
  ['90.1.ZZ1.01.B', 'Sovrapprezzo materiale misto', '', '', '', '', '', '', ''],
  ['90.2', 'CAPITOLO VUOTO', '', '', '', '', '', '', ''],
]

describe('le voci senza prezzo', () => {
  const p = leggiPrezzarioGriglia('fvg-2026.xlsx', FVG)
  it('la madre fuori, la voce con prezzo e quella senza dentro (l\'unità è della madre)', () => {
    expect(p.rows.map((r) => [r.codice, r.um, r.prezzo, r.senzaPrezzo])).toEqual([['90.1.ZZ1.01.A', 'm³', 12.5, undefined], ['90.1.ZZ1.01.B', 'm³', 0, true]])
    expect(riepilogoLettura(p)).toEqual({ voci: 2, senzaPrezzo: ['90.1.ZZ1.01.B'], scartate: 1 })
  })
  it('la ricerca le trova tutte e due, e il pannello segna la seconda', () => {
    const trovate = cercaNelPrezzario(p.rows, 'conferimento materiale')
    expect(trovate.map((r) => r.codice).sort()).toEqual(['90.1.ZZ1.01.A', '90.1.ZZ1.01.B'])
    const h = pannelloPrezziHtml(null, { ...nuovoPannello(), scheda: 'prezzario', prezzari: [{ id: 'arc:x', nome: 'Prova', regione: null, anno: null, n: 2, origine: 'archivio' }], prezzario: 'arc:x', righe: p.rows, trovate: p.rows })
    expect(h.match(/>prezzo non pubblicato</g)).toHaveLength(1); expect(h).toContain('€ 12,50'); expect(h).not.toContain('€ 0,00')
  })
  it('il segno resta impacchettando, e l\'assistente lo legge', () => {
    for (const pk of [packPrezzario({ regione: 'X', anno: '2026', family: 'fvg', source: 'x', count: 2 }, p.rows), impacchettaImportato({ filename: 'x' }, p.rows)]) {
      const r = unpackPrezzario(JSON.parse(JSON.stringify(pk))).rows
      expect(r.map((x) => x.senzaPrezzo)).toEqual([undefined, true])
      expect(voceDiPrezzario(r[1]!)).toMatchObject({ codice: '90.1.ZZ1.01.B', prezzo: null, senzaPrezzo: true })
      expect(voceDiPrezzario(r[0]!)).not.toHaveProperty('senzaPrezzo')
    }
  })
  it('nel computo entra senza prezzo, e un confronto coi prezzari non la porta a zero', () => {
    const c = nuovoComputo(nuovoLavoro(), { fase: 'esecutivo', data: '01/12/2026' })
    const v = voceDaArticolo(c.lavoro, c.id, articoloDaRiga(p.rows[1]!, 'arc:x'))
    const r = revisione(v.lavoro, c.id)
    expect(r.articoli[0]).toMatchObject({ prezzo: null, origine: 'prezzario' })
    expect(confrontaListino({ ...r, articoli: [{ ...r.articoli[0]!, prezzo: 9 }] }, p.rows).cambiati).toEqual([])
    expect(articoloDaPrezzario({ codice: 'X', desc_short: 'x', um: 'm', prezzo: null })).toMatchObject({ prezzo: null })
  })
  it('in un\'analisi proposta la riga resta da completare, col suo motivo', () => {
    const l = nuovoLavoro(), base = { id: 'a', descrizione: 'Prova', um: 'm³' }
    const riga = { codice: 'X.1', quantita: 2, trovata: { codice: 'X.1', desc_short: 'Conferimento', um: 't', prezzo: null } }
    const a = analisiDaProposta(l, null, { ...base, righe: [riga] })
    expect(a.righe[0]).toMatchObject({ descrizione: 'Conferimento', um: 't', prezzoUnitario: 0 }); expect(a.daVerificare[0]).toMatch(/non pubblica il prezzo/)
    expect(analisiDaProposta(l, null, { ...base, righe: [{ ...riga, prezzo: 7, fonte: 'listino' }] }).righe[0]!.prezzoUnitario).toBe(7)
  })
  it('gli altri lettori: Valle d\'Aosta ed editoriale', () => {
    expect(parseVda([['S01', 'SCAVI', '', '', ''], ['S01.A01', 'Scavo di prova', 'm³', '5,00', ''], ['S01.A02', 'Scavo senza prezzo', 'm³', '', '']]).rows.map((r) => !!r.senzaPrezzo)).toEqual([false, true])
    expect(parseDei([['Codice', 'Descrizione', 'UM', 'Prezzo'], ['0CAP1', 'IMPIANTI'], ['M01001', 'Quadro di prova:'], ['M01001a', 'tipo A', 'cad', '€ 10'], ['M01001b', 'tipo B', 'cad', '']]).rows.map((r) => [r.codice, !!r.senzaPrezzo])).toEqual([['M01001a', false], ['M01001b', true]])
    expect([...codiciMadre(['1.2.A'])]).toEqual(['1.2', '1'])
  })
})
