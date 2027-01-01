// @vitest-environment jsdom
/** Il tour che passa da una pagina all'altra, e i passi dal computo al primo SAL. */
import { describe, it, expect, beforeEach } from 'vitest'
import { startTour, type Tour } from '../../src/shared/ui/components/tour'
import { PASSI_CANTIERE } from '../../src/tools/lavoro/passi-esempio'

const PAGINE: Record<string, string> = { a: '<p class="uno"></p><p class="due"></p>', b: '<p class="tre"></p>' }
const T: Tour = { id: 't', steps: [
  { pagina: 'a', selector: '.uno', title: 'Uno', text: '' }, { pagina: 'a', selector: '.due', title: 'Due', text: '' },
  { pagina: 'b', selector: '.manca', title: 'Manca', text: '' }, { pagina: 'b', selector: '.tre', title: 'Tre', text: '' }] }
const premi = (t: string): void => [...document.querySelectorAll<HTMLButtonElement>('.ehb-tour-card button')].find((b) => b.textContent === t)!.click()
const titolo = (): string | undefined => document.querySelector('.ehb-tour-card__title')?.textContent ?? undefined

describe('tour su più pagine', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="p"></div>'
    Element.prototype.getBoundingClientRect = () => ({ width: 10, height: 10, top: 0, left: 0, right: 10, bottom: 10 }) as DOMRect
  })
  it('apre la pagina del passo, salta l\'elemento che non c\'è, torna indietro e finisce', () => {
    const viste: string[] = []
    startTour(T, { vai: (p) => { viste.push(p); document.getElementById('p')!.innerHTML = PAGINE[p]! } })
    expect(titolo()).toBe('Uno')
    premi('Avanti'); expect(titolo()).toBe('Due')
    premi('Avanti'); expect(titolo()).toBe('Tre')
    premi('Indietro'); expect(titolo()).toBe('Due')
    premi('Avanti'); premi('Fine')
    expect(titolo()).toBeUndefined()
    expect(viste).toEqual(['a', 'b', 'a', 'b'])
  })
  it('si salta in qualunque momento', () => {
    startTour(T, { vai: (p) => { document.getElementById('p')!.innerHTML = PAGINE[p]! } })
    premi('Salta'); expect(titolo()).toBeUndefined()
  })
  it('dal computo al primo SAL: sei passi, testi brevi, nell\'ordine del lavoro', () => {
    expect(PASSI_CANTIERE.steps.map((s) => s.pagina)).toEqual(['computo', 'contratto', 'contratto', 'sal', 'sal', 'sal'])
    for (const s of PASSI_CANTIERE.steps) expect(s.text.length).toBeLessThan(200)
  })
})
