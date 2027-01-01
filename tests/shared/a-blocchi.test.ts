// @vitest-environment jsdom
/** LA GRIGLIA A BLOCCHI: oltre la soglia solo le righe a schermo; nessuna voce persa. */
import { afterEach, describe, expect, it } from 'vitest'
import { FASE_PROGETTO, SOGLIA_BLOCCHI, ancoraVoce, consegnaBlocchi, grigliaHtml, montaBlocchi, ordineVoci, rigaVoce, tieniPunto, type BloccoRighe, type RigaGriglia } from '../../src/shared/griglia'

const voce = (i: number, composte?: number[]): RigaGriglia => ({
  id: `v${i}`, attributi: `data-voce="v${i}"`, celle: { codice: { tipo: 'codice', codice: `A.${i}` }, importo: { tipo: 'numero', testo: i === 7 ? '1.234.567,89' : '1,00', id: `i${i}` } },
  nDopo: 1, dopo: () => { composte?.push(i); return `<tr class="ehb-gr-mis" data-voce="v${i}"><td></td></tr>` },
})
const voci = (n: number, c?: number[]): RigaGriglia[] => Array.from({ length: n }, (_, i) => voce(i, c))
const monta = (righe: RigaGriglia[], dopo = (): void => undefined): HTMLElement => {
  document.body.innerHTML = `<div id="lv-app"><div class="lv-body">${grigliaHtml({ fase: FASE_PROGETTO, righe, selezione: {}, idCorpo: 'lv-corpo', blocchi: consegnaBlocchi })}</div></div>`
  const corpo = document.querySelector<HTMLElement>('.lv-body')!
  montaBlocchi(corpo, 0, dopo)
  return corpo
}
afterEach(() => { document.body.innerHTML = '' })

describe('griglia a blocchi', () => {
  it('fino alla soglia le righe ci sono tutte, come sempre', () => {
    monta(voci(SOGLIA_BLOCCHI))
    expect(document.querySelectorAll('tbody#lv-corpo tr.ehb-gr-voce')).toHaveLength(SOGLIA_BLOCCHI)
    expect(document.querySelector('[data-blocchi]')).toBeNull()
  })
  it('oltre, compone solo quelle vicine allo schermo, e conosce tutte le voci', () => {
    const composte: number[] = []
    monta(voci(1000, composte))
    expect(document.querySelector('table')!.dataset.blocchi).toBe('1000')
    expect(composte.length).toBeGreaterThan(0)
    expect(composte.length).toBeLessThan(150)
    expect(document.querySelectorAll('#lv-corpo tr.ehb-gr-voce')).toHaveLength(composte.length)
    expect(ordineVoci()).toEqual(Array.from({ length: 1000 }, (_, i) => `v${i}`))
    expect(ancoraVoce()).toBeNull()
  })
  it('una voce fuori schermo si ritrova, con le sue misure', () => {
    let chiamate = 0
    monta(voci(1000), () => { chiamate++ })
    expect(document.querySelector('[data-voce="v900"]')).toBeNull()
    expect(rigaVoce('v900')?.className).toContain('ehb-gr-voce')
    expect(document.querySelectorAll('[data-voce="v900"]')).toHaveLength(2)
    expect(chiamate).toBe(1)
    expect(rigaVoce('nessuna')).toBeNull()
  })
  it('un titolo di gruppo non resta separato dalla sua prima voce', () => {
    let blocchi: BloccoRighe[] = []
    const righe = voci(300).flatMap((v, i): RigaGriglia[] => (i % 10 === 0 ? [{ tipo: 'gruppo', titolo: `G${i}` }, v] : [v]))
    grigliaHtml({ fase: FASE_PROGETTO, righe, blocchi: (b) => { blocchi = b } })
    expect(blocchi.flatMap((b) => b.voci)).toHaveLength(300)
    for (const b of blocchi) expect(b.html().trimEnd()).not.toMatch(/ehb-gr-gruppo[^>]*>(?:(?!<tr).)*$/)
  })
  it('la riga invisibile tiene il numero più lungo, senza doppioni di id', () => {
    monta(voci(300))
    expect(document.querySelector('.ehb-gr-ampie')!.textContent).toContain('1.234.567,89')
    expect(document.querySelectorAll('#i7')).toHaveLength(1)
  })
  it('se la pagina si accorcia dopo il disegno, la voce torna dov\'era (il piede che cresce)', () => {
    const corpo = monta(voci(1000)), tr = rigaVoce('v990')!
    corpo.scrollTop = 500
    tr.getBoundingClientRect = () => ({ top: 306 - (corpo.scrollTop - 500) }) as DOMRect
    tieniPunto(corpo, 500, { voce: 'v990', dy: 296 })
    expect(corpo.scrollTop).toBe(510)
    tieniPunto(corpo, 510, { voce: 'tolta', dy: 0 })
    expect(corpo.scrollTop).toBe(510)
  })
  it('con una griglia piccola si rimette lo scorrimento di prima, e da cima pagina non si tocca niente', () => {
    const corpo = monta(voci(10))
    corpo.scrollTop = 80; tieniPunto(corpo, 91, null)
    expect(corpo.scrollTop).toBe(91)
    tieniPunto(corpo, 0, null)
    expect(corpo.scrollTop).toBe(91)
  })
})
