import { describe, expect, it } from 'vitest'

describe('XPWE: l\'oggetto senza la riga della revisione', () => {
  it('toglie «Revisione 02» e unisce le righe', async () => {
    const { oggettoDaXpwe } = await import('../../src/shared/xpwe/xpwe')
    expect(oggettoDaXpwe('MESSA IN SICUREZZA DEL SOTTOPASSO\nRevisione 02')).toBe('MESSA IN SICUREZZA DEL SOTTOPASSO')
    expect(oggettoDaXpwe('Lavori di restauro\r\ndella scuola\nRev. 3')).toBe('Lavori di restauro della scuola')
    expect(oggettoDaXpwe('Revisione della copertura')).toBe('Revisione della copertura')
  })
})
