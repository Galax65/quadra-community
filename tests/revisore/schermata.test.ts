// @vitest-environment jsdom
/** IL REVISORE NELLA PAGINA VERA di Lavoro, con un prezzario di fantasia: «Correggi…» e «Usa questa…». */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { aggiungiArticolo, aggiungiVoce, modificaVoce, nuovoComputo, nuovoLavoro, registraPrezzario, type Lavoro } from '../../src/shared/lavoro'

const riga = (codice: string, desc: string, um: string, prezzo: number): object => ({ codice, desc_short: desc, desc_full: desc, um, prezzo })
vi.mock('../../src/shared/prezzari/carica', async (vero) => ({
  ...(await vero<object>()),
  prezzariDisponibili: async () => [{ id: 'arc:fantasia', nome: 'Fantasia 2026', anno: '2026' }],
  caricaPrezzario: async () => [riga('F.01', 'Scavo di sbancamento con mezzi meccanici', 'm³', 12), riga('F.02', 'Cordolo prefabbricato in calcestruzzo diritto', 'm', 30)],
}))

type W = Window & Record<string, (...a: unknown[]) => unknown>
const w = window as unknown as W
const attesa = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms) })
const finche = async (f: () => unknown): Promise<void> => { for (let i = 0; i < 100 && !f(); i++) await attesa(50); expect(f()).toBeTruthy() }
const lavoro = (): Lavoro => (w.lvStato!() as { lavoro: Lavoro }).lavoro
const premi = (testo: RegExp, dove = '.ehb-modal'): void => { const b = [...document.querySelectorAll<HTMLElement>(`${dove} button`)].find((x) => testo.test(x.textContent!)); expect(b, String(testo)).toBeTruthy(); b!.click() }
const rigaDi = (regola: string): string => `#lv-revisore .lv-rv-riga[data-regola="${regola}"]`

function prova(): Lavoro {
  let l = registraPrezzario(nuovoLavoro({ oggetto: 'Prova', committente: 'Comune' }), { id: 'arc:fantasia', nome: 'Fantasia 2026', anno: '2026' })
  const c = nuovoComputo(l, { fase: 'esecutivo', data: '01/12/2026' }); l = c.lavoro
  for (const [a, l1] of [
    [{ codice: 'F.01', descrizione: 'Scavo di sbancamento con mezzi meccanici', um: 'm³', prezzo: 10, origine: 'prezzario', prezzario: 'arc:fantasia' }, 5],
    [{ codice: 'NP.01', descrizione: 'Cordolo prefabbricato in calcestruzzo diritto', um: 'm', prezzo: 40, origine: 'np' }, 10],
  ] as const) {
    const x = aggiungiArticolo(l, c.id, a), v = aggiungiVoce(x.lavoro, c.id, { articolo: x.id }); l = modificaVoce(v.lavoro, c.id, v.id, { misure: [{ l1, quantita: l1 }] })
  }
  return l
}

describe('il revisore in Lavoro', () => {
  beforeAll(async () => {
    Element.prototype.scrollIntoView = () => undefined
    document.body.innerHTML = '<div id="lv-app"></div>'
    await import('../../src/tools/lavoro/main')
    // gli onclick girano nella finestra di jsdom, che non è il globale di Vitest
    const vera = (globalThis as unknown as { jsdom: { window: Record<string, unknown> } }).jsdom.window
    for (const k of Object.keys(w)) if (/^lv[A-Z]/.test(k)) vera[k] = w[k]
    await attesa(50)
    window.postMessage({ type: 'hub:restore-state', appId: 'lavoro', state: prova() }, '*')
    await finche(() => lavoro().revisioni.length === 1)
    w.lvApri!(lavoro().revisioni[0]!.id)
    await finche(() => /da guardare|da correggere/.test(document.getElementById('lv-rv-ind')?.textContent ?? ''))
  })

  it('aperto il pannello si legge il prezzario; «Correggi…» mostra prima e dopo, e cambia solo con la conferma', async () => {
    document.querySelector<HTMLElement>('#lv-rv-ind button')!.click()
    await finche(() => document.querySelector(`${rigaDi('prezzi.np-gia-nel-prezzario')}`))
    const r = [...document.querySelectorAll<HTMLElement>('#lv-revisore .lv-rv-riga')].find((x) => /Correggi…/.test(x.textContent!))!
    const apri = (): void => [...r.querySelectorAll('button')].find((b) => /Correggi…/.test(b.textContent!))!.click()
    apri(); await finche(() => document.querySelector('.ehb-modal'))
    const t = document.querySelector('.ehb-modal')!.textContent!
    expect(t).toMatch(/Adesso:.*10,00/); expect(t).toMatch(/Nel prezzario:.*12,00/); expect(t).toMatch(/450,00.*460,00/)
    premi(/^Annulla$/); await finche(() => !document.querySelector('.ehb-modal'))
    expect(lavoro().revisioni[0]!.articoli[0]!.prezzo).toBe(10)
    premi(/Correggi…/, '#lv-revisore'); await finche(() => document.querySelector('.ehb-modal'))
    premi(/^Correggi$/); await finche(() => lavoro().revisioni[0]!.articoli[0]!.prezzo === 12)
    await finche(() => !/Correggi…/.test(document.getElementById('lv-revisore')!.textContent!))
  })

  it('«Usa questa…» porta la voce all\'articolo del prezzario e lascia le misure', async () => {
    premi(/Usa questa…/, rigaDi('prezzi.np-gia-nel-prezzario')); await finche(() => document.querySelector('.ehb-modal'))
    expect(document.querySelector('.ehb-modal')!.textContent).toMatch(/NP\.01.*F\.02.*30,00.*Cambia una voce/s)
    premi(/^Correggi$/)
    const voce = (): string | undefined => { const r = lavoro().revisioni[0]!; return r.articoli.find((a) => a.id === r.voci[1]!.articolo)?.codice }
    await finche(() => voce() === 'F.02')
    expect(lavoro().revisioni[0]!.voci[1]!.misure!.map((m) => m.l1)).toEqual([10])
    await finche(() => !document.querySelector(rigaDi('prezzi.np-gia-nel-prezzario')))
  })
})
