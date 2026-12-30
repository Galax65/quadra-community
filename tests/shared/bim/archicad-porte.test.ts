/**
 * Quale Archicad: se ne sono aperti più d'uno Quadra non sceglie da sé, e se quello
 * collegato si chiude non passa a un altro (scriverebbe nel progetto sbagliato). Si prova il
 * pezzo di main.js com'è, con un Archicad finto per porta.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const main = readFileSync(resolve(__dirname, '../../../main.js'), 'utf-8')
const pezzo = main.slice(main.indexOf('const ARCHICAD_COMANDI'), main.indexOf('/* LA CARTELLA DEI MODELLI DELLO STUDIO'))

type Risposta = { result?: unknown; error?: string; porta?: number; scegli?: boolean; persa?: boolean; assente?: boolean }
function avvia(aperti: Map<number, string[]>) {
  const scritti: number[] = []
  const fetch = async (url: string, o: { body: string }) => {
    const porta = Number(new URL(url).port), el = aperti.get(porta)
    if (!el) throw new Error('ECONNREFUSED')
    const { command } = JSON.parse(o.body) as { command: string }
    if (command === 'API.SetPropertyValuesOfElements') scritti.push(porta)
    const result = ({ 'API.IsAlive': { isAlive: true }, 'API.GetProductInfo': { version: 30 }, 'API.GetAllElements': { elements: el.map((guid) => ({ elementId: { guid } })) },
      'API.GetSelectedElements': { elements: [] } } as Record<string, unknown>)[command] ?? {}
    return { json: async () => ({ succeeded: true, result }) }
  }
  let gestore: (e: null, a: unknown) => Promise<Risposta> = async () => ({})
  new Function('comando', 'fetch', pezzo)((_n: string, f: typeof gestore) => { gestore = f }, fetch)
  return { scritti, chiama: (comando: string, porta?: number, parametri?: unknown) => gestore(null, { comando, parametri, porta }) }
}
const SCRIVI = 'API.SetPropertyValuesOfElements'

describe('quale Archicad', () => {
  it('uno solo: è quello, e la risposta dice la porta', async () => {
    expect(await avvia(new Map([[19725, ['A']]])).chiama('API.GetAllElements')).toMatchObject({ porta: 19725 })
    expect(await avvia(new Map()).chiama('API.GetAllElements')).toMatchObject({ assente: true })
  })
  it('più d\'uno: non si legge e non si scrive finché non si sceglie', async () => {
    const a = avvia(new Map([[19723, ['A']], [19724, ['A', 'B']]]))
    expect(await a.chiama(SCRIVI)).toMatchObject({ scegli: true })
    expect(a.scritti).toEqual([])
    expect(await a.chiama(SCRIVI, 19724)).toMatchObject({ porta: 19724 })
    expect(a.scritti).toEqual([19724])
  })
  it('l\'elenco di quelli aperti dice quanti elementi del modello letto ci sono', async () => {
    const r = await avvia(new Map([[19723, ['A']], [19724, ['A', 'B']]])).chiama('aperti', undefined, { guid: ['a', 'b'] })
    expect(r.result).toMatchObject([{ porta: 19723, versione: 30, elementi: 1, comuni: 1 }, { porta: 19724, elementi: 2, comuni: 2 }])
  })
  it('quello scelto si chiude: si dice, e non si scrive nell\'altro', async () => {
    const aperti = new Map([[19723, ['A']], [19724, ['A']]]); const a = avvia(aperti)
    aperti.delete(19724)
    expect(await a.chiama(SCRIVI, 19724)).toMatchObject({ persa: true })
    expect(a.scritti).toEqual([])
  })
})
