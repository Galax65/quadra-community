import { afterEach, describe, expect, it } from 'vitest'
import { aammgg, codiceConEmissione, codiceProgetto, fonteCodiceProgetto, fonteEmissioneProgetto, nomeFileProgetto, pulisciCodice, siglaProgetto } from '../../src/shared/codice-progetto'
import { CAMPI_DATI_GENERALI, intestazioneStampa, normalizzaDatiGenerali } from '../../src/shared/dati-generali'
import { renderDocPage } from '../../src/shared/doc/doc'

const data = new Date(2026, 8, 18) // 18 settembre 2026

describe('il codice del progetto', () => {
  afterEach(() => { fonteCodiceProgetto(null); fonteEmissioneProgetto(null) })

  it('la data è AAMMGG', () => {
    expect(aammgg(data)).toBe('260918')
    expect(aammgg(new Date(2030, 0, 5))).toBe('300105')
  })

  it('il nome del file: <codice> <AAMMGG> <nome>.<ext>', () => {
    expect(nomeFileProgetto('Verbale consegna lavori.doc', { codice: 'FSC4', data })).toBe('FSC4 260918 Verbale consegna lavori.doc')
    expect(nomeFileProgetto('Computo rev.01.xlsx', { codice: 'BDA13', data })).toBe('BDA13 260918 Computo rev.01.xlsx')
  })

  it('dopo il codice l\'emissione a due cifre: FSC4_00, FR12_01, BDA13_03', () => {
    expect(codiceConEmissione('FSC4', 0)).toBe('FSC4_00')
    expect(codiceConEmissione('FR12', 1)).toBe('FR12_01')
    expect(codiceConEmissione('BDA13', 3)).toBe('BDA13_03')
    expect(codiceConEmissione('BDA13', null)).toBe('BDA13')
    expect(codiceConEmissione('', 3)).toBe('')
    expect(nomeFileProgetto('Verbale consegna lavori.doc', { codice: 'FSC4', emissione: 0, data })).toBe('FSC4_00 260918 Verbale consegna lavori.doc')
    expect(nomeFileProgetto('Computo.xlsx', { codice: 'BDA13', emissione: 3, data })).toBe('BDA13_03 260918 Computo.xlsx')
  })

  it('l\'emissione, se non è data, è quella che si sta facendo', () => {
    fonteCodiceProgetto(() => 'FR12'); fonteEmissioneProgetto(() => 1)
    expect(siglaProgetto()).toBe('FR12_01')
    expect(nomeFileProgetto('Quadro economico.pdf', { data })).toBe('FR12_01 260918 Quadro economico.pdf')
    expect(nomeFileProgetto('Computo.xpwe', { emissione: 4, data })).toBe('FR12_04 260918 Computo.xpwe')
    const una = nomeFileProgetto('Verbale.docx', { data })
    expect(nomeFileProgetto(una, { data })).toBe(una)
    // senza codice resta la data davanti
    fonteCodiceProgetto(null)
    expect(nomeFileProgetto('Computo.xlsx', { data })).toBe('260918 Computo.xlsx')
    expect(intestazioneStampa(normalizzaDatiGenerali({ codice: 'FR12' }), '18/09/2026')[0]).toBe('CODICE PROGETTO: FR12_01')
  })

  it('senza codice resta la data davanti', () => {
    expect(nomeFileProgetto('Computo rev.01.xlsx', { codice: '', data })).toBe('260918 Computo rev.01.xlsx')
  })

  it('toglie i caratteri che un nome di file non può avere, e non mette il prefisso due volte', () => {
    expect(nomeFileProgetto('SAL 2 / Libretto: misure?.pdf', { codice: 'FR12', data })).toBe('FR12 260918 SAL 2 Libretto misure.pdf')
    const una = nomeFileProgetto('Verbale.docx', { codice: 'FR12', data })
    expect(nomeFileProgetto(una, { codice: 'FR12', data })).toBe(una)
    expect(pulisciCodice('  FSC/4 ')).toBe('FSC 4')
  })

  it('si legge dal lavoro aperto', () => {
    let codice = 'FSC4'
    fonteCodiceProgetto(() => codice)
    expect(codiceProgetto()).toBe('FSC4')
    codice = 'BDA13'
    expect(nomeFileProgetto('Quadro economico.pdf', { data })).toBe('BDA13 260918 Quadro economico.pdf')
  })

  it('è un campo dei dati del lavoro, e apre l\'intestazione delle stampe', () => {
    expect(CAMPI_DATI_GENERALI[0].chiave).toBe('codice')
    const dg = normalizzaDatiGenerali({ codice: ' FSC4 ', oggetto: 'Lavori di prova' })
    expect(dg.codice).toBe('FSC4')
    expect(intestazioneStampa(dg, '18/09/2026')[0]).toBe('CODICE PROGETTO: FSC4')
    expect(intestazioneStampa(normalizzaDatiGenerali({ oggetto: 'X' }), '18/09/2026').some((r) => r.startsWith('CODICE'))).toBe(false)
  })

  it('negli atti sta in testa e nel cartiglio', () => {
    const pagina = (): string => renderDocPage({ tool: 'lavoro', kicker: 'Atti', title: 'Verbale', bodyHTML: '<p>x</p>', footer: { fields: [], disc: '' } } as never)
    expect(pagina()).not.toContain('FSC4')
    fonteCodiceProgetto(() => 'FSC4')
    const html = pagina()
    expect(html.match(/FSC4/g)?.length).toBe(2)
  })
})
