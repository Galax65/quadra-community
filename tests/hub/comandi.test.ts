/** I comandi che la pagina aperta offre a «Trova» (la ricerca: tests/indice/cerca.test.ts). */
// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { comandiPagina, rispondiComandi } from '../../src/shared/ui/comandi-pagina'

describe('i comandi della pagina', () => {
  beforeEach(() => {
    document.body.innerHTML = `<div class="ehb-testata"><button title="Chiude la revisione">Consegna</button>
      <button disabled>Spento</button><button class="ehb-testata__altro">⋯ Altro</button><span hidden><button>Togli il lavoro</button></span>
      <button class="ehb-testata__aiuto">?</button></div><div class="ehb-barra"><button>＋ Voce libera</button><button>Consegna</button><button>⊞</button></div>`
  })
  it('sono i pulsanti attivi, con quelli di «Altro», senza doppioni né segni soli', () => {
    expect(comandiPagina().map((c) => c.etichetta)).toEqual(['Consegna', 'Togli il lavoro', '＋ Voce libera'])
  })
  it('sceglierne uno preme quel pulsante', () => {
    const premuto = vi.fn()
    document.querySelector('.ehb-barra button')!.addEventListener('click', premuto)
    const c = comandiPagina().find((x) => x.etichetta === '＋ Voce libera')!
    rispondiComandi({ type: 'hub:esegui-comando', id: c.id }, 'lavoro')
    expect(premuto).toHaveBeenCalledOnce()
  })
  it('un comando che non c\'è più non fa niente', () => {
    comandiPagina()
    expect(() => rispondiComandi({ type: 'hub:esegui-comando', id: 'c99' }, 'lavoro')).not.toThrow()
  })
  it('lo strumento aggiunge i suoi', () => {
    const fai = vi.fn()
    const c = comandiPagina([{ etichetta: 'Quadro economico', fai }]).at(-1)!
    rispondiComandi({ type: 'hub:esegui-comando', id: c.id }, 'lavoro')
    expect(fai).toHaveBeenCalledOnce()
  })
})
