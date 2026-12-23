/** I comandi in testata: sempre gli stessi posti, in tutte le pagine (Docs/06 §3). */
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { STRUMENTI } from '../edizione'
import { testataHtml } from '../../src/shared/griglia'

const radice = resolve(__dirname, '../..')
const posti = (html: string, cerca: string[]): number[] => cerca.map((c) => html.indexOf(c))

describe('la testata', () => {
  it('scelta, comandi, passo avanti, stampa, Altro, ?: in quest\'ordine comunque si passino', () => {
    const html = testataHtml({
      aiuto: '<p>Spiegazione</p>', altro: [{ etichetta: 'Elimina', onclick: 'x()', pericolo: true }],
      stampa: { onclick: 's()' }, avanti: { etichetta: 'Emetti', onclick: 'e()' },
      azioni: [{ etichetta: 'Importa', onclick: 'i()' }], scelta: '<select id="quale"></select>', titolo: 'Pagina',
    })
    const p = posti(html, ['id="quale"', '>Importa<', '>Emetti<', '⎙ Stampa…', '⋯ Altro', 'ehbAiuto('])
    expect(p.every((x) => x >= 0)).toBe(true)
    expect([...p].sort((a, b) => a - b)).toEqual(p)
    expect(html.match(/ehb-btn--accent /g)).toHaveLength(1)
  })
  it('«⋯ Altro» e «?» ci sono anche nelle pagine senza comandi, così la stampa non si sposta', () => {
    const html = testataHtml({ titolo: 'Pagina' })
    expect(html).toMatch(/<button[^>]*disabled[^>]*>⋯ Altro</)
    expect(html).toMatch(/>\?</)
  })
  it('le pagine non scrivono pulsanti a mano nella testata', () => {
    for (const t of STRUMENTI) {
      const d = resolve(radice, 'src/tools', t)
      for (const f of readdirSync(d).filter((x) => x.endsWith('.ts'))) {
        expect(readFileSync(resolve(d, f), 'utf8'), f).not.toMatch(/class="ehb-testata(__act|__tit)?"/)
      }
    }
  })
})
