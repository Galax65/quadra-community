import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * «Salva» con modifiche: un punto e la scritta «Da salvare», mai il rosso. Prima il pulsante diventava
 * rosso pieno, lo stesso colore degli errori: chi lo vedeva pensava a un guasto.
 */
const leggi = (p: string): string => readFileSync(resolve(__dirname, '../../src/hub', p), 'utf8')
const css = leggi('styles/hub.css')
const regole = [...css.matchAll(/([^{}]*js-save-project[^{}]*)\{([^{}]*)\}/g)]

describe('il lavoro da salvare si vede senza rosso', () => {
  it('nessun colore rosso su «Salva»', () => {
    expect(regole.length).toBeGreaterThan(0)
    for (const [, sel, corpo] of regole) expect(`${sel}{${corpo}}`).not.toMatch(/--bad|--red|--hub-red|#e5484d/)
    expect(css).not.toContain('--hub-red')
  })
  it('con modifiche compare il punto, senza no', () => {
    expect(css).toMatch(/\.side-proj-punto\{display:none/)
    expect(css).toMatch(/\.js-save-project\.dirty \.side-proj-punto\{display:block/)
  })
  it('sotto i pulsanti c\'è lo stato del file', () => {
    expect(leggi('index.html')).toContain('id="stato-file"')
    expect(leggi('ui/progetto.js')).toContain("'Da salvare'")
  })
})
