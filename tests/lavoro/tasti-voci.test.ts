// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import '../../src/tools/lavoro/main' // per primo: i comandi si importano a vicenda passando da qui
import { aggiungiArticolo, aggiungiVoce, modificaVoce, nuovoComputo, nuovoLavoro } from '../../src/shared/lavoro'
import { chiaveFuoco, ritrovaFuoco } from '../../src/shared/ui/fuoco'
import { chiudiMenuContestuale } from '../../src/shared/ui/components/menu'
import { paginaRevisione } from '../../src/tools/lavoro/schermata'
import { L, collegaDisegno, impostaCorrente, impostaL, prendiFuocoDopo, rev, vista } from '../../src/tools/lavoro/stato'
import { lvMisSet, lvMisTasti } from '../../src/tools/lavoro/comandi-voci'
import { tastiVoce } from '../../src/tools/lavoro/tasti-voci'

/** IL COMPUTO DA TASTIERA (issue 17 della community): aggiungere, correggere e togliere una misura senza mouse. */
if (!(globalThis as { CSS?: unknown }).CSS) (globalThis as { CSS: unknown }).CSS = { escape: (s: string) => s.replace(/["\\]/g, '\\$&') }

const ids: string[] = []
beforeEach(() => {
  chiudiMenuContestuale()
  document.body.innerHTML = '<div id="lv-app"></div><div id="lv-toast" hidden></div><div id="lv-annuncio"></div>'
  Object.assign((globalThis as unknown as { jsdom: { window: object } }).jsdom.window, { lvMisSet, lvMisTasti }) // i gestori scritti nell'HTML girano nella finestra di jsdom
  const r = nuovoComputo(nuovoLavoro(), { fase: 'PFTE', data: '2027-01-01' })
  let l = r.lavoro
  ids.length = 0
  for (const c of ['A.01', 'B.02']) {
    const a = aggiungiArticolo(l, r.id, { codice: c, descrizione: `Voce ${c}`, um: 'm2', prezzo: 10, origine: 'manuale' } as never)
    const v = aggiungiVoce(a.lavoro, r.id, { articolo: a.id })
    l = modificaVoce(v.lavoro, r.id, v.id, { misure: [{ descrizione: 'uno', l1: 2, quantita: 2 }, { descrizione: 'due', l1: 3, quantita: 3 }] })
    ids.push(v.id)
  }
  impostaL(l, true); impostaCorrente(r.id); vista.sel = new Set()
  collegaDisegno(() => {
    const host = document.getElementById('lv-app')!
    const k = prendiFuocoDopo() ?? chiaveFuoco(document.activeElement, host)
    host.innerHTML = paginaRevisione(L, rev()!, vista)
    ritrovaFuoco(k, host)
  }, () => undefined)
  document.getElementById('lv-app')!.innerHTML = paginaRevisione(L, rev()!, vista)
})
const casella = (v: number, c: string): HTMLInputElement => document.querySelector(`[data-voce="${ids[v]}"] [data-mis-input="${c}"]`)!
const numero = (v: number): HTMLElement => document.querySelector(`[data-voce="${ids[v]}"] .lv-n`)!
const premi = (el: HTMLElement, key: string, x: KeyboardEventInit = {}): boolean => {
  const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...x })
  Object.defineProperty(ev, 'target', { value: el })
  return tastiVoce(ev)
}
const scegli = (t: string): void => { [...document.querySelectorAll<HTMLButtonElement>('#ehb-menu [role=menuitem]')].find((b) => b.textContent!.includes(t))!.click() }
const misure = (v: number): (string | undefined)[] => rev()!.voci.find((x) => x.id === ids[v])!.misure.map((m) => m.descrizione)

describe('Alt+Invio', () => {
  it('da una misura apre il menu della riga, e Esc torna alla casella', () => {
    casella(0, '1:l1').focus()
    expect(premi(casella(0, '1:l1'), 'Enter', { altKey: true })).toBe(true)
    expect(document.querySelector('#ehb-menu')!.getAttribute('aria-label')).toBe('due')
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(document.querySelector('#ehb-menu')).toBeNull()
    expect(document.activeElement).toBe(casella(0, '1:l1'))
  })
  it('quello che si stava scrivendo si salva prima', () => {
    const c = casella(0, '0:l1'); c.focus(); c.value = '7'
    premi(c, 'Enter', { altKey: true })
    expect(rev()!.voci[0].misure[0].l1).toBe(7)
    expect(document.querySelector('#ehb-menu')).not.toBeNull()
  })
  it('«Elimina la riga» porta alla riga vicina, e tolta l\'ultima al numero della voce', () => {
    casella(0, '1:l1').focus(); premi(casella(0, '1:l1'), 'Enter', { altKey: true }); scegli('Elimina la riga')
    expect(misure(0)).toEqual(['uno'])
    expect(document.activeElement).toBe(casella(0, '0:l1'))
    premi(casella(0, '0:l1'), 'Enter', { altKey: true }); scegli('Elimina la riga')
    expect(misure(0)).toEqual([])
    expect(document.activeElement).toBe(numero(0))
  })
  it('dalla riga si passa al menu della voce; aggiunta una misura ci si scrive subito', () => {
    casella(1, '0:n').focus(); premi(casella(1, '0:n'), 'Enter', { altKey: true }); scegli('Menu della voce')
    scegli('＋ Riga di misura')
    expect(misure(1)).toHaveLength(3)
    expect(document.activeElement).toBe(casella(1, '2:descrizione'))
  })
  it('tolta una voce, il fuoco va alla voce accanto', () => {
    numero(0).focus(); premi(numero(0), 'Enter', { altKey: true }); scegli('Elimina dal computo')
    expect(rev()!.voci).toHaveLength(1)
    expect(document.activeElement).toBe(numero(1))
  })
  it('da solo Invio resta alla griglia, e lontano dalle voci non si tocca niente', () => {
    expect(premi(casella(0, '0:l1'), 'Enter')).toBe(false)
    expect(premi(document.body, 'Enter', { altKey: true })).toBe(false)
  })
})

describe('il numero della voce', () => {
  it('con ↑ e ↓ si passa da una voce all\'altra', () => {
    numero(0).focus(); premi(numero(0), 'ArrowDown')
    expect(document.activeElement).toBe(numero(1))
    premi(numero(1), 'ArrowUp')
    expect(document.activeElement).toBe(numero(0))
  })
  it('chi ascolta sente voce, colonna e riga di ogni casella', () => {
    expect(casella(1, '0:l1').getAttribute('aria-label')).toBe('Lunghezza, misura 1, voce 2, B.02')
    expect(numero(1).getAttribute('aria-label')).toContain('voce 2, B.02')
  })
})
