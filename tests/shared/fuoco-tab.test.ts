// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { chiaveFuoco, ritrovaFuoco, selezioneDi } from '../../src/shared/ui/fuoco'
import { SCHEDE_DATI, schedeDati, spostaFraSchede } from '../../src/tools/lavoro/dati-pagina'

/**
 * IL TAB NEI DATI DEL LAVORO. Si scrive in un campo, Tab: il fuoco va al campo
 * dopo, e la pagina si ridisegna. Prima il campo dopo non si ritrovava, il
 * fuoco tornava al documento e il Tab seguente ripartiva dalle tre schede in
 * alto. Ora il campo si ritrova; e le schede sono una sola fermata del Tab.
 */
if (!(globalThis as { CSS?: unknown }).CSS) (globalThis as { CSS: unknown }).CSS = { escape: (s: string) => s.replace(/["\\]/g, '\\$&') }

const pagina = (valori: string[]) => `<section class="lv-page">
  <header>${schedeDati('§dati')}</header>
  <div class="lv-body">
    <label><input class="ehb-input" data-k="oggetto" value="${valori[0]}"></label>
    <label><input class="ehb-input" data-k="comune" value="${valori[1]}"></label>
    <label><input value="${valori[2]}"></label>
    <label><select><option>a</option><option>b</option></select></label>
    <label><input value="${valori[3]}"></label>
  </div></section>`

/** Le fermate del Tab, nell'ordine del documento (nessun tabindex positivo). */
const fermate = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>('button, input, select, textarea')]
  .filter((x) => x.getAttribute('tabindex') !== '-1')

describe('le schede dei dati', () => {
  it('sono una sola fermata del Tab, prima dei campi, senza tabindex positivi', () => {
    const host = document.createElement('div'); host.innerHTML = pagina(['a', 'b', 'c', 'd']); document.body.replaceChildren(host)
    const f = fermate(host)
    expect(f[0].getAttribute('role')).toBe('tab')
    expect(f[0].getAttribute('aria-selected')).toBe('true')
    expect(f.slice(1).every((x) => x.getAttribute('role') !== 'tab')).toBe(true)
    expect(host.querySelectorAll('[role="tab"]')).toHaveLength(SCHEDE_DATI.length)
    expect([...host.querySelectorAll('[tabindex]')].every((x) => Number(x.getAttribute('tabindex')) <= 0)).toBe(true)
  })

  it('con le frecce si passa da una scheda all\'altra', () => {
    const host = document.createElement('div'); host.innerHTML = pagina(['a', 'b', 'c', 'd']); document.body.replaceChildren(host)
    const schede = [...host.querySelectorAll<HTMLElement>('[role="tab"]')]
    schede[0].focus()
    const ev = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
    Object.defineProperty(ev, 'target', { value: schede[0] })
    expect(spostaFraSchede(ev)).toBe(true)
    expect(document.activeElement).toBe(schede[1])
    expect(schede.map((s) => s.getAttribute('tabindex'))).toEqual(SCHEDE_DATI.map((_, i) => (i === 1 ? '0' : '-1')))
  })
})

describe('il fuoco attraverso il ridisegno', () => {
  for (const [i, chiave] of [[1, 'k|comune'], [2, 'pos|2'], [3, 'pos|3'], [4, 'pos|4']] as const) {
    it(`il Tab arrivato al campo ${i + 1} resta lì dopo il ridisegno (${chiave})`, () => {
      const host = document.createElement('div'); host.innerHTML = pagina(['a', 'b', 'c', 'd']); document.body.replaceChildren(host)
      const campi = [...host.querySelectorAll<HTMLElement>('.lv-body input, .lv-body select')]
      campi[i].focus()
      const k = chiaveFuoco(document.activeElement, host)
      expect(k).toBe(chiave)
      host.innerHTML = pagina(['a2', 'b', 'c', 'd']) // il ridisegno dopo il «change» del campo prima
      expect(document.activeElement).toBe(document.body)
      ritrovaFuoco(k, host)
      expect(document.activeElement).toBe([...host.querySelectorAll('.lv-body input, .lv-body select')][i])
    })
  }

  it('mentre si scrive il cursore resta dov\'era (niente testo scelto da scriverci sopra)', () => {
    const host = document.createElement('div'); host.innerHTML = pagina(['abcdef', 'b', 'c', 'd']); document.body.replaceChildren(host)
    const inp = host.querySelector<HTMLInputElement>('[data-k="oggetto"]')!
    inp.focus(); inp.setSelectionRange(3, 3)
    const k = chiaveFuoco(document.activeElement, host), sel = selezioneDi(document.activeElement)
    host.innerHTML = pagina(['abcdef', 'b', 'c', 'd'])
    ritrovaFuoco(k, host, sel)
    const dopo = document.activeElement as HTMLInputElement
    expect(dopo.getAttribute('data-k')).toBe('oggetto')
    expect([dopo.selectionStart, dopo.selectionEnd]).toEqual([3, 3])
  })

  it('il fuoco fuori dalla pagina non si insegue', () => {
    const host = document.createElement('div'); host.innerHTML = pagina(['a', 'b', 'c', 'd'])
    const fuori = document.createElement('input'); document.body.replaceChildren(host, fuori); fuori.focus()
    expect(chiaveFuoco(document.activeElement, host)).toBeNull()
  })
})
