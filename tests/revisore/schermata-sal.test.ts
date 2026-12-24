// @vitest-environment jsdom
/** Il SAL, il confronto fra revisioni e la verifica interna NELLA PAGINA VERA di Lavoro. Dati di fantasia. */
import { beforeAll, describe, expect, it } from 'vitest'
import { chiudi, modificaRigaAvanzamento, modificaVoce, nuovoComputo, nuovoSal, promuoviAContratto, type Lavoro } from '../../src/shared/lavoro'
import { computoPulito, D } from './_lavori'

type W = Window & Record<string, (...a: unknown[]) => unknown>
const w = window as unknown as W
const attesa = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms) })
const finche = async (f: () => unknown): Promise<void> => { for (let i = 0; i < 100 && !f(); i++) await attesa(50); expect(f()).toBeTruthy() }
const modale = (): HTMLElement | null => document.querySelector('.ehb-modal')
const premi = (testo: RegExp): void => { const b = [...document.querySelectorAll<HTMLElement>('.ehb-modal button')].find((x) => testo.test(x.textContent!)); expect(b, String(testo)).toBeTruthy(); b!.click() }

/** Due revisioni (100 → 120 m³), il contratto dalla seconda, e un SAL che va oltre. */
function prova(): { l: Lavoro; due: string; sal: string; voce: string } {
  const p = computoPulito()
  const c = nuovoComputo(chiudi(modificaVoce(p.l, p.rev, p.voce, { quantita: 100 }), p.rev, D), { da: p.rev, fase: 'esecutivo', data: D })
  const k = promuoviAContratto(chiudi(modificaVoce(c.lavoro, c.id, p.voce, { quantita: 120 }), c.id, D), c.id, { data: D, ribassoPct: 10 })
  const s = nuovoSal(chiudi(k.lavoro, k.id, D), '10/01/2027')
  return { l: modificaRigaAvanzamento(s.lavoro, s.id, p.voce, { quantita: 130, misure: [] }), due: c.id, sal: s.id, voce: p.voce }
}
const x = prova()

describe('SAL, confronto, verifica', () => {
  beforeAll(async () => {
    Element.prototype.scrollIntoView = () => undefined
    document.body.innerHTML = '<div id="lv-app"></div>'
    await import('../../src/tools/lavoro/main')
    const vera = (globalThis as unknown as { jsdom: { window: Record<string, unknown> } }).jsdom.window
    for (const k of Object.keys(w)) if (/^lv[A-Z]/.test(k)) vera[k] = w[k]
    await attesa(50)
    window.postMessage({ type: 'hub:restore-state', appId: 'lavoro', state: x.l }, '*')
    await finche(() => (w.lvStato!() as { lavoro: Lavoro }).lavoro.avanzamenti.length === 1)
  })

  it('la voce oltre il contratto ha il segno nel SAL; da lì si apre il suo controllo, e dal controllo si torna alla riga', async () => {
    w.lvApri!(x.sal)
    await finche(() => document.querySelector(`#lv-corpo tr[data-voce="${x.voce}"] .lv-segno`))
    document.querySelector<HTMLElement>('#lv-corpo .lv-segno')!.click()
    await finche(() => document.querySelector('#lv-revisore .lv-rv-riga'))
    const righe = [...document.querySelectorAll<HTMLElement>('#lv-revisore .lv-rv-riga')]
    expect(righe.map((r) => r.dataset.regola)).toEqual(['sal.oltre-il-contratto'])
    w.lvApri!(x.due); await attesa(30)
    w.lvRvVai!(righe[0]!.dataset.chiave)
    await finche(() => document.querySelector(`#lv-corpo tr[data-voce="${x.voce}"].is-qui`))
    expect((w.lvStato!() as { corrente?: string }).corrente ?? x.sal).toBe(x.sal)
    w.lvRvAlterna!()
  })

  it('il confronto propone la revisione da cui è nata, dice l\'effetto e non cambia il lavoro', async () => {
    w.lvApri!(x.due)
    const prima = JSON.stringify((w.lvStato!() as { lavoro: Lavoro }).lavoro)
    void w.lvConfrontaRevisioni!()
    await finche(modale); premi(/^Confronta$/)
    await finche(() => document.getElementById('lv-cfr-rev'))
    expect(document.getElementById('lv-cfr-rev')!.textContent).toMatch(/E\.01.*Cambiata.*quantità 100,00 → 120,00 m³.*\+ € 200,00/)
    premi(/^Annulla$/); await finche(() => !modale())
    expect(JSON.stringify((w.lvStato!() as { lavoro: Lavoro }).lavoro)).toBe(prima)
  })

  it('la verifica interna sta fra le stampe della revisione e nella scheda Controlli', async () => {
    void w.lvStampa!(); await finche(modale)
    expect([...document.querySelectorAll('.ehb-modal select[name=tipo] option')].map((o) => o.getAttribute('value'))).toContain('verifica-interna')
    premi(/^Annulla$/); await finche(() => !modale())
    w.lvApri!('pagina:controlli')
    await finche(() => document.querySelector('[onclick="lvVerificaStampa()"]'))
  })
})
