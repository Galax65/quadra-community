/** Gli articoli contro il prezzario (Quadra_3.3.0_da_fare, punto 3). Dati di fantasia. */
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { type Lavoro, type ScaffaleControlli, aggiungiArticolo, aggiungiVoce, chiudi, controlliPrezzario, eVerificato, modificaArticolo, nuovoComputo, nuovoLavoro, registraPrezzario, revisione, segnaVerificato } from '../../src/shared/lavoro'
import { controlliDelLavoro } from '../../scripts/mcp/lettura'
import { STRUMENTI } from '../../scripts/mcp/strumenti'
import { impacchettaImportato, pianoCopia } from '../../src/shared/prezzari/per-assistente'
import { paginaControlli } from '../../src/tools/lavoro/dati-pagina'
import type { PriceRow } from '../../src/tools/computo/engine/types'

const D = '01/12/2026', P = { id: 'arc:fantasia-2026.xlsx', nome: 'Fantasia 2026', regione: 'Fantasia', anno: '2026' }
const righe = [
  { codice: 'X.1', um: 'm²', prezzo: 10, desc_short: 'giusto' }, { codice: 'X.2', um: 'm', prezzo: 20, desc_short: 'cambiato' },
  { codice: 'X.4', um: 'm³', prezzo: 0, senzaPrezzo: true, desc_short: 'senza prezzo' }, { codice: 'X.5', um: 'm²', prezzo: 5, desc_short: 'unità' },
]
const scaffale: ScaffaleControlli = { disponibili: [P], righe: (id) => (id === P.id ? righe : null) }
const nessuno: ScaffaleControlli = { disponibili: [], righe: () => null }

function lavoro(o: { registra?: boolean } = {}): { l: Lavoro; r: string; art: Record<string, string> } {
  const c = nuovoComputo(nuovoLavoro({ oggetto: 'Prova' }), { fase: 'esecutivo', data: D })
  let l = o.registra === false ? c.lavoro : registraPrezzario(c.lavoro, P)
  const art: Record<string, string> = {}
  for (const [codice, um, prezzo] of [['X.1', 'mq', 10], ['X.2', 'm', 18.3], ['X.3', 'm', 7], ['X.4', 'm³', 18.3]] as const) {
    const a = aggiungiArticolo(l, c.id, { codice, descrizione: codice, um, prezzo, origine: 'prezzario' })
    l = aggiungiVoce(a.lavoro, c.id, { articolo: a.id, quantita: 1 }).lavoro; art[codice] = a.id
  }
  // non usato, e uno scritto a mano: non si guardano
  l = aggiungiArticolo(l, c.id, { codice: 'X.9', descrizione: 'mai usato', um: 'm', prezzo: 1, origine: 'prezzario' }).lavoro
  const m = aggiungiArticolo(l, c.id, { codice: 'X.8', descrizione: 'a mano', um: 'm', prezzo: 1, origine: 'manuale' })
  return { l: aggiungiVoce(m.lavoro, c.id, { articolo: m.id, quantita: 1 }).lavoro, r: c.id, art }
}
const testi = (l: Lavoro, s = scaffale): string[] => controlliPrezzario(l, s).map((c) => c.testo)

describe('gli articoli contro il prezzario', () => {
  it('giusto, prezzo cambiato, codice inventato, senza prezzo: tre avvisi, ognuno col suo motivo', () => {
    const { l, r, art } = lavoro(), cc = controlliPrezzario(l, scaffale)
    expect(cc.map((c) => [c.livello, c.dove, c.articolo])).toEqual([['avviso', r, art['X.2']], ['avviso', r, art['X.3']], ['avviso', r, art['X.4']]])
    expect(cc[0]!.testo).toMatch(/X\.2.*18,30 €.*20,00 €/); expect(cc[1]!.testo).toMatch(/X\.3.*non c'è in Fantasia 2026/); expect(cc[2]!.testo).toMatch(/X\.4.*il prezzo a computo non ha una fonte/)
  })
  it('l\'unità diversa si dice; «mq» e «m²» sono la stessa', () => {
    let { l, r } = lavoro()
    const a = aggiungiArticolo(l, r, { codice: 'X.5', descrizione: 'unità', um: 'm', prezzo: 5, origine: 'prezzario' })
    l = aggiungiVoce(a.lavoro, r, { articolo: a.id, quantita: 1 }).lavoro
    expect(testi(l).filter((t) => t.includes('unità'))).toEqual([expect.stringMatching(/X\.5.*«m».*«m²»/)])
  })
  it('verificato con una nota: non torna, finché prezzo o codice non cambiano; resta nel file', () => {
    const { l, r, art } = lavoro()
    expect(() => segnaVerificato(l, r, art['X.4']!, ' ', D)).toThrow(/nota/)
    const v = JSON.parse(JSON.stringify(segnaVerificato(l, r, art['X.4']!, 'listino dell\'impianto', D))) as Lavoro
    expect(revisione(v, r).articoli.find((a) => a.id === art['X.4'])!.verificato).toMatchObject({ nota: 'listino dell\'impianto', prezzo: 18.3 })
    expect(testi(v).some((t) => t.includes('X.4'))).toBe(false)
    expect(testi(modificaArticolo(v, r, art['X.4']!, { descrizione: 'altro testo' })).some((t) => t.includes('X.4'))).toBe(false)
    const cambiato = modificaArticolo(v, r, art['X.4']!, { prezzo: 19 })
    expect(testi(cambiato).some((t) => t.includes('X.4'))).toBe(true); expect(eVerificato(revisione(cambiato, r).articoli.find((a) => a.id === art['X.4'])!)).toBe(false)
  })
  it('prezzario non installato: una nota sola; lo stesso prezzario con un altro nome si riconosce; anche dai dati generali', () => {
    const { l } = lavoro()
    expect(controlliPrezzario(l, nessuno)).toEqual([expect.objectContaining({ livello: 'nota', testo: expect.stringMatching(/controllo non eseguito.*Fantasia 2026/) })])
    const altroNome: ScaffaleControlli = { disponibili: [{ ...P, id: 'pkg:fantasia-2026' }], righe: () => righe }
    expect(testi(l, altroNome)).toHaveLength(3)
    const senza = lavoro({ registra: false }).l
    expect(testi(senza)).toEqual([expect.stringMatching(/controllo non eseguito/)])
    expect(testi({ ...senza, dati: { ...senza.dati, prezzario: 'Prezzario regionale di Fantasia 2026' } })).toHaveLength(3)
  })
  it('le revisioni chiuse non si toccano', () => { const { l, r } = lavoro(); expect(testi(chiudi(l, r, D))).toEqual([]) })
  it('la pagina dei controlli: si apre l\'articolo e si segna verificato', () => {
    const { l, r, art } = lavoro(), h = paginaControlli(l, scaffale)
    expect(h).toContain(`lvElModifica('${r}','${art['X.3']}')`); expect(h).toContain(`lvVerificato('${r}','${art['X.3']}')`)
    expect(paginaControlli(l, 'carica')).toMatch(/Sto leggendo il prezzario/)
  })
  it('controlla_lavoro dà lo stesso esito, dai prezzari di questo computer', async () => {
    const { l } = lavoro(), dir = mkdtempSync(join(tmpdir(), 'quadra-ctl-'))
    try {
      const ia = createRequire(import.meta.url)('../../ia.js')
      const filename = 'fantasia-2026.xlsx', [w] = pianoCopia([{ filename, salvato: 1, n: righe.length }], []).scrivi
      ia.scriviPrezzario(dir, { id: w!.id, firma: w!.firma, pacchetto: JSON.stringify(impacchettaImportato({ filename, regione: 'Fantasia', anno: '2026' }, righe as unknown as PriceRow[])) })
      ia.scriviAperto(dir, 1, { percorso: null, nome: 'P', lavoro: l })
      const r = await STRUMENTI.find((s) => s.nome === 'controlla_lavoro')!.run({}, { prezzari: join(dir, 'nessuno'), lavori: [], dati: dir, cliente: 'prova' }) as ReturnType<typeof controlliDelLavoro>
      const suoi = (x: typeof r) => x.controlli.filter((c) => 'articolo' in c)
      expect(suoi(r).map((c) => c.articolo)).toEqual(['X.2', 'X.3', 'X.4'])
      expect(suoi(r)).toEqual(suoi(controlliDelLavoro(l, { prezzari: scaffale })))
      expect(STRUMENTI.find((s) => s.nome === 'controlla_lavoro')!.descrizione).toMatch(/un'altra unità/)
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })
})
