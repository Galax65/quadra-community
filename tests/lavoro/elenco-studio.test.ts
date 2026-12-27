/** L'elenco dei lavori nella pagina iniziale (elenco-studio.ts): cercare, filtrare, disegnare. */
import { describe, expect, it } from 'vitest'
import type { LavoroStudio } from '../../src/shared/bus'
import { MAX_RIGHE, SENZA_FILTRI, elencoStudioHtml, filtraLavori, righeElenco } from '../../src/tools/lavoro/elenco-studio'
import { paginaVuota } from '../../src/tools/lavoro/schermata'
import { impostaChiuso, nuovoLavoro } from '../../src/shared/lavoro'

const x = (nome: string, o: Partial<LavoroStudio> = {}): LavoroStudio => ({ percorso: `/n/${nome}.quadra`, nome, cartella: '/n', salvato: 1_700_000_000_000, oggetto: nome, ...o })
const lavori = [
  x('Piazza', { committente: 'Comune di Prova', comune: 'Città Alta', codice: 'P1', destinazioni: ['stradale'] }),
  x('Villa', { committente: 'Mario Rossi', privato: true, interventi: ['restauro'] }),
  x('Scuola', { chiuso: true }), x('Rotto', { oggetto: undefined, nonLetto: true }),
]
const nomi = (f: object): string[] => filtraLavori(lavori, { ...SENZA_FILTRI, ...f }).map((l) => l.nome)

describe('l\'elenco dei lavori dello studio', () => {
  it('di partenza quelli in corso; un file che non si legge non si nasconde', () => {
    expect(nomi({})).toEqual(['Piazza', 'Villa', 'Rotto']); expect(nomi({ stato: 'chiusi' })).toEqual(['Scuola', 'Rotto'])
    expect(nomi({ natura: 'privati' })).toEqual(['Villa', 'Rotto'])
  })
  it('si cerca senza accenti, in tutti i campi e nel tipo di opera', () => {
    expect(nomi({ testo: 'citta prova' })).toEqual(['Piazza']); expect(nomi({ testo: 'RESTAURO' })).toEqual(['Villa']); expect(nomi({ testo: 'p1' })).toEqual(['Piazza']); expect(nomi({ testo: 'prova rossi' })).toEqual([])
  })
  it('dice chi lo ha aperto; se la cartella non risponde lo dice e non si apre', () => {
    const s = { lavori: [x('Piazza', { aperto: { chi: 'Anna', computer: 'MAC-1', da: '' } }), x('Via', { lontano: true })], letto: 1_700_000_000_000, ferma: true, filtri: SENZA_FILTRI }
    const h = righeElenco(s); expect(h).toContain('aperto da Anna (MAC-1)'); expect(h).toContain('non risponde'); expect(h).toContain('14/11/2023'); expect(h).toMatch(/lv-recenti__b" disabled/)
  })
  it('un nome con virgolette e tag non esce dalla riga', () => {
    const h = righeElenco({ lavori: [x('a"b', { oggetto: '<img src=x>' })], letto: 1, filtri: SENZA_FILTRI }); expect(h).not.toContain('<img'); expect(h).toContain('\\&quot;b')
  })
  it('oltre un tanto si cerca', () => { expect(righeElenco({ lavori: Array.from({ length: MAX_RIGHE + 5 }, (_, i) => x(`L${i}`)), letto: 1, filtri: SENZA_FILTRI })).toContain('Altri 5') })
  it('prende il posto dei recenti solo se c\'è, e solo nella completa', () => {
    const rec = [{ percorso: '/n/r.quadra', nome: 'Recente', cartella: '/n', modificato: 1 }], s = { lavori, letto: 1, filtri: SENZA_FILTRI }
    expect(paginaVuota(rec, true, s)).toContain('Cerca fra i lavori'); expect(paginaVuota(rec, true, null)).toContain('Lavori recenti')
    expect(paginaVuota(rec, false, s)).toContain('Lavori recenti'); expect(elencoStudioHtml(s)).toContain('Villa')
  })
  it('chiuso è facoltativo nel lavoro', () => { const l = nuovoLavoro(); expect(impostaChiuso(l, true).chiuso).toBe(true); expect('chiuso' in impostaChiuso(impostaChiuso(l, true), false)).toBe(false); expect(impostaChiuso(l, false)).toBe(l) })
})
