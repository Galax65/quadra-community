/** La ricerca dei comandi (⌘K): quali escono, in che ordine, e che cosa la pagina offre. */
// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cercaComandi } from '../../src/hub/engine/comandi'
import { comandiPagina, rispondiComandi } from '../../src/shared/ui/comandi-pagina'

const elenco = [
  { etichetta: 'Riserve', dove: 'Cantiere', titolo: 'si salva da sé' },
  { etichetta: 'Salva con nome…', dove: 'File' },
  { etichetta: 'Salva', dove: 'File' },
  { etichetta: 'Verifica della contabilità', dove: 'Controlli' },
  { etichetta: 'Aspetto', dove: 'Impostazioni', cerca: 'palette densità' },
]
const nomi = (t: string): string[] => cercaComandi(elenco, t).map((c) => c.etichetta)

describe('cercaComandi', () => {
  it('senza parole dà l\'elenco com\'è', () => { expect(nomi('  ')).toEqual(elenco.map((c) => c.etichetta)) })
  it('prima chi ha la parola nel nome, poi chi l\'ha altrove', () => { expect(nomi('salva')).toEqual(['Salva con nome…', 'Salva', 'Riserve']) })
  it('non bada ad accenti e maiuscole, e guarda le parole chiave', () => {
    expect(nomi('CONTABILITA')).toEqual(['Verifica della contabilità'])
    expect(nomi('densita')).toEqual(['Aspetto'])
  })
  it('tutte le parole devono esserci', () => { expect(nomi('salva palette')).toEqual([]) })
  it('non supera il massimo', () => { expect(cercaComandi(Array.from({ length: 200 }, (_, i) => ({ etichetta: `voce ${i}` })), 'voce')).toHaveLength(60) })
})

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
