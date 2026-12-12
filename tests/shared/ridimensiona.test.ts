// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { abilitaRidimensionamento, larghezzaValida } from '../../src/shared/ui/ridimensiona'

/**
 * LA BARRA LATERALE A MISURA. Stretta al minimo si deve poter riallargare: la
 * larghezza salvata resta nei limiti della maniglia, e il trascinamento non
 * perde il puntatore quando passa sopra il riquadro del tool.
 */
describe('la larghezza salvata', () => {
  it('sta nei limiti della sua maniglia', () => {
    expect(larghezzaValida(120, { min: 200, max: 520 })).toBe(200)
    expect(larghezzaValida(900, { min: 200, max: 520 })).toBe(520)
    expect(larghezzaValida(300, { min: 200, max: 520 })).toBe(300)
    expect(larghezzaValida(300, null)).toBe(300)
    expect(larghezzaValida(Number.NaN, null)).toBeNull()
  })

  it('una larghezza fuori misura si riporta nei limiti, anche nella memoria', () => {
    localStorage.setItem('quadra-larghezze', JSON.stringify({ '--sidebar-w': 60 }))
    document.body.innerHTML = '<div id="sidebar"><span class="ehb-ridim" data-ridimensiona="--sidebar-w" data-min="200" data-max="520"></span></div>'
    abilitaRidimensionamento(document)
    expect(document.documentElement.style.getPropertyValue('--sidebar-w')).toBe('200px')
    expect(JSON.parse(localStorage.getItem('quadra-larghezze')!)['--sidebar-w']).toBe(200)
  })
})

describe('il trascinamento', () => {
  it('usa la cattura del puntatore e spegne i riquadri mentre si trascina', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('src/shared/ui/ridimensiona.ts', 'utf8')
    expect(src).toMatch(/setPointerCapture/)
    expect(src).not.toMatch(/'mousemove'/)
    expect(readFileSync('src/shared/ui/components.css', 'utf8')).toMatch(/body\.is-ridimensiona iframe\s*\{\s*pointer-events:\s*none/)
  })
})
