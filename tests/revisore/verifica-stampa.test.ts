/** «Verifica interna del progetto»: dice che cos'è, che cosa ha trovato e che cosa non ha guardato. Dati di fantasia. */
import { describe, expect, it } from 'vitest'
import { AREE_LAVORO, nonGuardatoDalLavoro, verificaInternaHTML, type EsitoStampa } from '../../src/shared/revisore/verifica-stampa'
import { REGOLE_LAVORO } from '../../src/shared/revisore/regole-lavoro'
import { controllaLavoro } from '../../src/shared/lavoro'
import { computoPulito, D, lavoriConDifetti } from './_lavori'

const { l } = computoPulito()
const x = (livello: EsitoStampa['livello'], testo: string, altro: Partial<EsitoStampa> = {}): EsitoStampa => ({ livello, area: 'computo', testo, ...altro })
const stampa = (aperti: EsitoStampa[], chiusi: EsitoStampa[] = []) => verificaInternaHTML(l, { aperti, chiusi, aree: AREE_LAVORO, nonGuardato: nonGuardatoDalLavoro(l, false) }, D)

describe('la verifica interna', () => {
  it('dice sempre che è un controllo interno e che non sostituisce la verifica del Codice, con la data', () => {
    for (const h of [stampa([]), stampa([x('errore', 'Quantità zero')])]) {
      expect(h).toMatch(/controllo interno/); expect(h).toMatch(/Non è la verifica della progettazione prevista dal Codice/); expect(h).toMatch(/non sostituisce/); expect(h).toContain(D)
    }
    expect(stampa([])).toContain('Nessun punto aperto.')
  })
  it('esiti per livello, note con la data, testi protetti', () => {
    const h = stampa([x('errore', 'A <script>'), x('avviso', 'B', { come: 'Correggi B' })], [x('avviso', 'C', { nota: 'va bene', data: '02/12/2026' })])
    expect(h).toContain('A &lt;script&gt;'); expect(h).toContain('Correggi B'); expect(h).toContain('Da correggere (1)'); expect(h).toContain('Da guardare (1)')
    expect(h).toMatch(/Chiusi con una nota \(1\)[\s\S]*va bene[\s\S]*02\/12\/2026/)
  })
  it('dice che i prezzi non sono confrontati, solo se è vero', () => {
    expect(nonGuardatoDalLavoro(l, false).join()).toMatch(/non sono stati confrontati/)
    expect(nonGuardatoDalLavoro(l, true).join()).not.toMatch(/prezzario/)
  })
  it('ogni area che i controlli usano è nella tabella delle aree', () => {
    for (const y of Object.values(lavoriConDifetti())) for (const c of controllaLavoro(y)) expect(AREE_LAVORO).toContain(c.area)
    expect(REGOLE_LAVORO.length).toBeGreaterThan(40)
  })
})
