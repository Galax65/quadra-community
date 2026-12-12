// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import * as lib from 'pdf-lib'
import { anteprimaHTML, cambiaPreferenza, chiudiAnteprimaPdf, pannelloContenutoHTML, zoomSuccessivo } from '../../src/shared/ui/anteprima-pdf'
import { DESCRIZIONE_DI_STAMPA, PREFERENZE_STAMPA_DEFAULT, descrizioneDi, leggiPreferenzeStampa, salvaPreferenzeStampa } from '../../src/shared/stampe/preferenze'
import { elencoPrezziPdf, stimaLavoriPdf } from '../../src/shared/stampa/progetto-pdf'
import { frecceFraCaselle } from '../../src/shared/ui/frecce-caselle'
import { openModal } from '../../src/shared/ui/components/modal'
import type { VoceComputo } from '../../src/shared/xpwe/xpwe'

/**
 * RICHIESTE DELL'11/12/2026 sull'interfaccia:
 *  - l'anteprima si ingrandisce come un PDF (pulsanti, ⌘+ ⌘− ⌘0);
 *  - frecce fra le caselle delle tabelle; il cursore subito nel campo di una finestra, Invio conferma;
 *  - elenco prezzi, stima e le altre stampe hanno la loro descrizione (estesa, inizio e fine, breve).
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
beforeEach(() => { chiudiAnteprimaPdf(); salvaPreferenzeStampa({ ...PREFERENZE_STAMPA_DEFAULT }); document.body.innerHTML = '' })

const tasto = (el: Element, key: string, o: KeyboardEventInit = {}): KeyboardEvent => {
  const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...o })
  el.dispatchEvent(ev)
  return ev
}

describe('lo zoom dell\'anteprima', () => {
  it('i passi salgono e scendono, con i limiti', () => {
    expect(zoomSuccessivo(1, 1)).toBe(1.1)
    expect(zoomSuccessivo(1, -1)).toBe(0.9)
    expect(zoomSuccessivo(5, 1)).toBe(5)
    expect(zoomSuccessivo(0.25, -1)).toBe(0.25)
    expect(zoomSuccessivo(1.3, 1)).toBe(1.5)
  })
  it('pulsanti e ⌘+ ⌘− ⌘0 cambiano l\'ingrandimento, e la percentuale lo dice', () => {
    anteprimaHTML('<html><body><p>atto</p></body></html>', { titolo: 'Atto', nomeFile: 'atto' })
    const wrap = document.getElementById('ehb-anteprima')!
    const pct = wrap.querySelector('[data-az="zoom-adatta"]')!
    ;(wrap.querySelector('[data-az="zoom-piu"]') as HTMLElement).click()
    expect(wrap.dataset.zoom).toBe('1.1')
    expect(pct.textContent).toBe('110%')
    tasto(document.body, '+', { metaKey: true }); tasto(document.body, '+', { metaKey: true })
    expect(wrap.dataset.zoom).toBe('1.5')
    tasto(document.body, '-', { ctrlKey: true })
    expect(wrap.dataset.zoom).toBe('1.25')
    tasto(document.body, '0', { metaKey: true })
    expect(wrap.dataset.zoom).toBe('1')
    expect(pct.textContent).toBe('100%')
    // il menu Vista dell'app desktop chiede qui: con l'anteprima aperta, risponde sì
    const z = (globalThis as unknown as { __quadraZoomAnteprima: (v: string) => boolean }).__quadraZoomAnteprima
    expect(z('meno')).toBe(true)
    expect(wrap.dataset.zoom).toBe('0.9')
    chiudiAnteprimaPdf()
    expect(z('piu')).toBe(false)
  })
})

describe('le frecce fra le caselle', () => {
  const tabella = (): HTMLTableElement => {
    document.body.innerHTML = `<table>
      <tr><td><input id="a1" value="uno"></td><td><input id="b1" value="due"></td><td><select id="c1"><option>x</option></select></td></tr>
      <tr><td colspan="2">titolo senza caselle</td><td></td></tr>
      <tr><td><input id="a3" value="tre"></td><td><input id="b3" value="quattro" type="number"></td><td><textarea id="c3"></textarea></td></tr>
    </table>`
    return document.querySelector('table')!
  }
  it('↑ ↓ la stessa colonna, saltando le righe senza caselle', () => {
    tabella()
    const a1 = document.getElementById('a1') as HTMLInputElement
    a1.focus()
    document.addEventListener('keydown', frecceFraCaselle)
    tasto(a1, 'ArrowDown')
    expect(document.activeElement?.id).toBe('a3')
    tasto(document.activeElement!, 'ArrowUp')
    expect(document.activeElement?.id).toBe('a1')
    document.removeEventListener('keydown', frecceFraCaselle)
  })
  it('← → solo dal bordo del testo; un numero, una tendina, una frase che si scrive non si toccano', () => {
    tabella()
    document.addEventListener('keydown', frecceFraCaselle)
    const a1 = document.getElementById('a1') as HTMLInputElement
    a1.focus(); a1.setSelectionRange(1, 1)
    tasto(a1, 'ArrowRight')
    expect(document.activeElement?.id).toBe('a1')
    a1.setSelectionRange(3, 3)
    tasto(a1, 'ArrowRight')
    expect(document.activeElement?.id).toBe('b1')
    tasto(document.activeElement!, 'ArrowRight')
    expect(document.activeElement?.id).toBe('c1')
    // nella tendina ↓ sceglie la voce
    expect(tasto(document.activeElement!, 'ArrowDown').defaultPrevented).toBe(false)
    const b3 = document.getElementById('b3') as HTMLInputElement
    b3.focus()
    expect(tasto(b3, 'ArrowUp').defaultPrevented).toBe(false)
    document.removeEventListener('keydown', frecceFraCaselle)
  })
})

describe('le finestre: il cursore nel campo, Invio conferma', () => {
  it('una supercategoria nuova: si scrive subito il nome, Invio la aggiunge', async () => {
    const body = document.createElement('div')
    body.innerHTML = '<label><span>Nome</span><input name="nome" value=""></label>'
    const p = openModal({ title: 'Una supercategoria', body, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Aggiungi', variant: 'accent', value: true }] })
    const campo = body.querySelector('input')!
    expect(document.activeElement).toBe(campo)
    tasto(campo, 'Enter')
    expect(await p).toBe(true)
  })
  it('senza campi il fuoco va sull\'azione principale; Invio in un\'area di testo va a capo', async () => {
    const p = openModal({ title: 'Conferma', message: 'Sicuro?', actions: [{ label: 'No', variant: 'ghost', value: false }, { label: 'Sì', variant: 'accent', value: 'si' }] })
    expect((document.activeElement as HTMLElement).textContent).toBe('Sì')
    ;(document.activeElement as HTMLButtonElement).click()
    expect(await p).toBe('si')
    const body = document.createElement('div')
    body.innerHTML = '<textarea name="t"></textarea>'
    let chiusa = false
    const q = openModal({ title: 'Nota', body, actions: [{ label: 'Salva', variant: 'accent', value: true }] }).then(() => { chiusa = true })
    tasto(body.querySelector('textarea')!, 'Enter')
    await Promise.resolve()
    expect(chiusa).toBe(false)
    tasto(document.body, 'Escape')
    await q
  })
})

describe('la descrizione propria di ogni stampa di progetto', () => {
  it('l\'elenco prezzi nasce con la descrizione intera, la stima con la breve; il computo resta sulla comune', () => {
    const p = leggiPreferenzeStampa()
    expect(descrizioneDi(p, 'elenco-prezzi').descrizione).toBe('estesa')
    expect(descrizioneDi(p, 'stima-lavori').descrizione).toBe('ridotta')
    expect(descrizioneDi(p, 'computo-metrico').descrizione).toBe(p.descrizione)
    expect(Object.keys(DESCRIZIONE_DI_STAMPA)).toContain('lista-lavorazioni')
  })
  it('cambiarla nel pannello vale solo per quella stampa', () => {
    cambiaPreferenza('descrizione', 'compatta', 'elenco-prezzi')
    cambiaPreferenza('righeMax', '4', 'elenco-prezzi')
    const p = leggiPreferenzeStampa()
    expect(descrizioneDi(p, 'elenco-prezzi')).toMatchObject({ descrizione: 'compatta', righeMax: 4 })
    expect(descrizioneDi(p, 'stima-lavori').descrizione).toBe('ridotta')
    expect(p.descrizione).toBe(PREFERENZE_STAMPA_DEFAULT.descrizione)
    expect(p.righeMax).toBe(PREFERENZE_STAMPA_DEFAULT.righeMax)
    const h = pannelloContenutoHTML(p, 'elaborato', 'elenco-prezzi')
    expect(h).toMatch(/data-pref="descrizione"/)
    expect(h).toMatch(/value="compatta" selected/)
    expect(h).toMatch(/Titolo breve in grassetto/)
    // il quadro economico non ha voci: niente descrizione
    expect(pannelloContenutoHTML(p, 'elaborato', 'quadro-economico')).not.toMatch(/data-pref="descrizione"/)
  })
  it('le stampe la seguono: con «inizio e fine» l\'elenco prezzi si accorcia', async () => {
    const lunga = Array.from({ length: 60 }, (_, i) => `riga ${i} della declaratoria molto lunga che va a capo più volte nella colonna della designazione dei lavori`).join(' ')
    const voci = Array.from({ length: 30 }, (_, i) => ({ codice: `A.${i}`, desc_short: `Voce ${i}`, declaratoria: lunga, um: 'm2', prezzo: 10, qty: 1 })) as unknown as VoceComputo[]
    const intero = await elencoPrezziPdf(lib, voci, {}, { descrizione: 'estesa' })
    const corto = await elencoPrezziPdf(lib, voci, {}, { descrizione: 'compatta', righeMax: 2, righeFinali: 1 })
    expect(corto.pagine).toBeLessThan(intero.pagine)
    const stimaBreve = await stimaLavoriPdf(lib, voci, {}, { descrizione: 'ridotta', conRidotta: true })
    const stimaEstesa = await stimaLavoriPdf(lib, voci, {}, { descrizione: 'estesa', conRidotta: true })
    expect(stimaBreve.pagine).toBeLessThan(stimaEstesa.pagine)
  })
})
