// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { anteprimaPdf, anteprimaHTML, chiudiAnteprimaPdf, usciteEditabili, vociEsporta } from '../../src/shared/ui/anteprima-pdf'
import { chiudiMenuContestuale } from '../../src/shared/ui/components/menu'

/**
 * UN SOLO INGRESSO, UN SOLO MENU. L'anteprima è l'unico modo di arrivare alle
 * uscite di un documento, e in alto ha un solo menu, «Esporta», con tutte:
 * stampa, PDF e le uscite proprie del documento (Word, OpenDocument…). Fuori
 * dall'anteprima non si ripetono. (Il riquadro di Documenti: tests/documenti/barra-documento.test.ts.)
 */
if (typeof localStorage === 'undefined' || !localStorage.setItem) {
  const store = new Map<string, string>()
  ;(globalThis as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k), clear: () => store.clear(), key: () => null, get length() { return store.size },
  }
}
URL.createObjectURL = vi.fn(() => 'blob:prova')
URL.revokeObjectURL = vi.fn()
const PDF = new TextEncoder().encode('%PDF-1.7')

beforeEach(() => { chiudiMenuContestuale(); chiudiAnteprimaPdf() })

const comandi = () => [...document.querySelectorAll('.ehb-anteprima__hd [data-az]')].map((b) => b.getAttribute('data-az'))
const apriEsporta = () => (document.querySelector('[data-az="esporta"]') as HTMLElement).click()
const vociMenu = () => [...document.querySelectorAll('#ehb-menu .ehb-menu__v')].map((b) => b.textContent)

describe("la testata dell'anteprima", () => {
  it('ha lo zoom, Aspetto, il solo menu Esporta e Esc: niente Stampa e Salva a parte', () => {
    anteprimaPdf(PDF, { titolo: 'Computo', nomeFile: 'computo', rifai: async () => PDF })
    expect(comandi()).toEqual(['zoom-meno', 'zoom-adatta', 'zoom-piu', 'aspetto', 'esporta', 'chiudi'])
    for (const b of document.querySelectorAll('.ehb-anteprima__hd button')) expect(b.className).toMatch(/\behb-(icon-)?btn\b/)
  })

  it('il menu Esporta ha stampa e PDF, poi le uscite del documento', () => {
    const fatto: string[] = []
    anteprimaPdf(PDF, { titolo: 'Atto', nomeFile: 'atto', esporta: usciteEditabili((f) => { fatto.push(f) }) })
    apriEsporta()
    expect(vociMenu()).toEqual(['⎙ Stampa…', 'PDF (.pdf)', 'Word (.docx)', 'OpenDocument (.odt)'])
    ;([...document.querySelectorAll('#ehb-menu .ehb-menu__v')][2] as HTMLElement).click()
    return Promise.resolve().then(() => expect(fatto).toEqual(['docx']))
  })

  it('senza PDF (nel browser, senza carta) il file è la pagina HTML', () => {
    anteprimaHTML('<html><head></head><body>x</body></html>', { titolo: 'Atto', nomeFile: 'atto', estensione: 'html' })
    apriEsporta()
    expect(vociMenu()).toEqual(['⎙ Stampa…', 'Pagina (.html)'])
  })

  it("Esc chiude prima il menu, poi l'anteprima", () => {
    anteprimaPdf(PDF, { titolo: 'A', nomeFile: 'a' })
    apriEsporta()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(document.getElementById('ehb-menu')).toBeNull()
    expect(document.getElementById('ehb-anteprima')).not.toBeNull()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(document.getElementById('ehb-anteprima')).toBeNull()
  })

  it("l'ordine delle voci è sempre lo stesso", () => {
    expect(vociEsporta('pdf').map((v) => v.az)).toEqual(['stampa', 'salva'])
    expect(vociEsporta('pdf', usciteEditabili(() => {})).map((v) => v.az)).toEqual(['stampa', 'salva', 'esporta:0', 'esporta:1'])
  })
})

describe('un documento con spazi da completare', () => {
  const INCOMPLETO = '<html><head></head><body><p><span class="bt-todo">da completare</span> e <span class="bt-todo">cup</span>; <i class="nd">Da scrivere: la premessa</i></p></body></html>'
  const aspetta = () => new Promise((r) => setTimeout(r, 0))

  it('lo dice in testa, contato dal documento stesso', async () => {
    const { daCompletare } = await import('../../src/shared/studio/da-completare')
    expect(daCompletare(INCOMPLETO)).toBe('2 spazi da completare e 1 parte da scrivere')
    expect(daCompletare('<p>tutto scritto</p>')).toBeNull()
    anteprimaHTML(INCOMPLETO, { titolo: 'Atto', nomeFile: 'atto', estensione: 'html' })
    expect(document.querySelector('.ehb-anteprima__todo')?.textContent).toBe('⚠ 2 spazi da completare e 1 parte da scrivere')
    anteprimaHTML('<html><head></head><body>x</body></html>', { titolo: 'Atto', nomeFile: 'atto', estensione: 'html' })
    expect(document.querySelector('.ehb-anteprima__todo')).toBeNull()
  })

  it('prima di esportare chiede; con «Annulla» non esporta, con «Esporta lo stesso» sì, e non chiede più', async () => {
    const fatto: string[] = []
    anteprimaHTML(INCOMPLETO, { titolo: 'Atto', nomeFile: 'atto', estensione: 'html', esporta: usciteEditabili((f) => { fatto.push(f) }) })
    const word = () => { apriEsporta(); ([...document.querySelectorAll('#ehb-menu .ehb-menu__v')].find((b) => b.textContent === 'Word (.docx)') as HTMLElement).click() }
    const bottone = (t: string) => [...document.querySelectorAll('.ehb-modal button')].find((b) => b.textContent === t) as HTMLElement

    word(); await aspetta()
    expect(document.querySelector('.ehb-modal')?.textContent).toContain('2 spazi da completare')
    bottone('Annulla').click(); await aspetta()
    expect(fatto).toEqual([])

    word(); await aspetta()
    bottone('Esporta lo stesso').click(); await aspetta()
    expect(fatto).toEqual(['docx'])

    word(); await aspetta()
    expect(document.querySelector('.ehb-modal')).toBeNull()
    expect(fatto).toEqual(['docx', 'docx'])
  })

  it('Esc con la domanda aperta chiude la domanda, non l\'anteprima', async () => {
    anteprimaHTML(INCOMPLETO, { titolo: 'Atto', nomeFile: 'atto', estensione: 'html', esporta: usciteEditabili(() => {}) })
    apriEsporta(); ([...document.querySelectorAll('#ehb-menu .ehb-menu__v')][1] as HTMLElement).click(); await aspetta()
    expect(document.querySelector('.ehb-modal')).not.toBeNull()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(document.querySelector('.ehb-modal')).toBeNull()
    expect(document.getElementById('ehb-anteprima')).not.toBeNull()
  })

  it('daCompletare: null spegne il controllo', () => {
    anteprimaHTML(INCOMPLETO, { titolo: 'Atto', nomeFile: 'atto', estensione: 'html', daCompletare: null })
    expect(document.querySelector('.ehb-anteprima__todo')).toBeNull()
  })
})
