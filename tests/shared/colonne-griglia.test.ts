/** Le colonne nascoste, la designazione larga e la voce che resta a vista. */
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { FASE_PERIZIA, FASE_PROGETTO, FASE_SAL, grigliaHtml, nascondibili, nascosteDi, righeFoglioHtml, rigaTotaleHtml, rigaVoceHtml, salvaNascoste, senzaNascoste, seguiVoce, type RigaVoce } from '../../src/shared/griglia'

const memoria = (): { getItem(k: string): string | null; setItem(k: string, v: string): void } => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v) } } }
const larghezza = (riga: string): number => { const t = document.createElement('table'); t.innerHTML = `<tbody>${riga}</tbody>`; return [...t.rows[0]!.cells].reduce((s, c) => s + c.colSpan, 0) }
const num = (testo: string) => ({ tipo: 'numero' as const, testo })

describe('le colonne nascoste', () => {
  it('codice, designazione e la colonna che si scrive restano sempre', () => {
    for (const f of [FASE_PROGETTO, FASE_SAL, FASE_PERIZIA]) for (const id of ['codice', 'designazione', f.scrive]) expect(nascondibili(f)).not.toContain(id)
    expect(nascondibili(FASE_PROGETTO)).toEqual(['parti', 'lung', 'larg', 'alt', 'prezzo', 'importo'])
  })
  it('si ricordano fase per fase, e quelle sconosciute non contano', () => {
    const m = memoria()
    salvaNascoste(FASE_PROGETTO, ['larg', 'alt', 'codice'], m)
    expect(nascosteDi(FASE_PROGETTO, m)).toEqual(['larg', 'alt'])
    expect(nascosteDi(FASE_SAL, m)).toEqual([])
    salvaNascoste(FASE_PROGETTO, [], m)
    expect(nascosteDi(FASE_PROGETTO, m)).toEqual([])
  })
  it('una memoria rovinata vale come vuota', () => {
    expect(nascosteDi(FASE_PROGETTO, { getItem: () => '{rotto', setItem: () => {} })).toEqual([])
    expect(nascosteDi(FASE_PROGETTO, { getItem: () => 'null', setItem: () => {} })).toEqual([])
  })
  it('senza nascoste la fase è la stessa; con, le righe restano larghe quanto l\'intestazione', () => {
    expect(senzaNascoste(FASE_PROGETTO, [])).toBe(FASE_PROGETTO)
    for (const via of [[], ['larg', 'alt'], ['parti', 'lung', 'larg', 'alt', 'prezzo', 'importo']] as const) {
      const f = senzaNascoste(FASE_PROGETTO, via), n = f.colonne.length + 1
      const celle: RigaVoce['celle'] = { codice: 'C', designazione: 'D', quantita: num('1'), prezzo: num('2'), importo: num('3') }
      expect(larghezza(rigaVoceHtml(f, { celle }, true))).toBe(n)
      expect(larghezza(rigaVoceHtml(f, { celle: { codice: 'C', designazione: 'D' } }, true))).toBe(n)
      expect(larghezza(rigaTotaleHtml(f, { titolo: 'T', valore: '9' }, true))).toBe(n)
      expect(larghezza(righeFoglioHtml(f, { righe: [], fmt: String, azioni: {} as never, soloLettura: true, conSelezione: true, sommano: { quantita: num('1'), prezzo: num('2'), importo: num('3') } }))).toBe(n)
    }
  })
  it('l\'intestazione dice quante sono, e solo quando ce ne sono', () => {
    const g = (nascoste: number): string => grigliaHtml({ fase: FASE_PROGETTO, righe: [], colonne: { nascoste, onclick: 'x(event)' } })
    expect(g(2)).toContain('2 colonne nascoste')
    expect(g(1)).toContain('1 colonna nascosta')
    expect(g(0)).not.toContain('ehb-gr-nascoste')
  })
})

describe('la designazione usa lo spazio delle colonne vuote', () => {
  it('sulla testa della voce copre le misure, non i numeri che ci sono', () => {
    const h = rigaVoceHtml(FASE_PROGETTO, { celle: { codice: 'C', designazione: 'D', quantita: num('1'), prezzo: num('2'), importo: num('3') } })
    expect(h).toMatch(/colspan="5" class="[^"]*designazione/)
    expect(h).toContain('ehb-gr-c--importo')
  })
  it('nel libretto si ferma alla colonna di confronto, se è piena', () => {
    const h = rigaVoceHtml(FASE_PERIZIA, { celle: { codice: 'C', designazione: 'D', confronto: num('1') } })
    expect(h).not.toMatch(/colspan="\d+" class="[^"]*designazione/)
  })
})

describe('la voce in corso resta a vista', () => {
  const monta = (altezze: number[]): HTMLElement => {
    document.body.innerHTML = `<div id="c"><table class="ehb-gr"><thead><tr><th>#</th></tr></thead><tbody>
      <tr class="ehb-gr-voce" data-voce="v1"><td><span class="ehb-gr-cod">A.01</span><div class="ehb-gr-des">Scavo</div></td></tr>
      <tr class="ehb-gr-mis"><td></td></tr><tr class="ehb-gr-sommano"><td></td></tr>
      <tr class="ehb-gr-voce" data-voce="v2"><td><span class="ehb-gr-cod">B.02</span><div class="ehb-gr-des">Posa</div></td></tr></tbody></table></div>`
    const rett = (e: Element, top: number, h: number): void => { e.getBoundingClientRect = () => ({ top, bottom: top + h, left: 0, right: 100, width: 100, height: h }) as DOMRect }
    rett(document.querySelector('th')!, 0, 20); rett(document.querySelector('table')!, 0, 400)
    document.querySelectorAll('tbody tr').forEach((r, i) => rett(r, altezze[i]!, 30))
    return document.getElementById('c')!
  }
  it('fra le misure mostra codice e designazione della loro voce', () => {
    seguiVoce(monta([-40, -5, 25, 55]))
    expect(document.querySelector('.ehb-gr-fissa')?.textContent).toBe('A.01Scavo')
  })
  it('con la testa della voce a vista non c\'è', () => {
    seguiVoce(monta([20, 50, 80, 110]))
    expect(document.querySelector('.ehb-gr-fissa')).toBeNull()
  })
  it('sulla voce dopo se ne va', () => {
    seguiVoce(monta([-100, -70, -40, -5]))
    expect(document.querySelector('.ehb-gr-fissa')).toBeNull()
  })
})
