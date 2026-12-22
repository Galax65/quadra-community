/** Formule, richiami e righe singole nelle misure proposte (Quadra_3.3.0_da_fare, punto 5). Dati di fantasia. */
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { STRUMENTI } from '../../scripts/mcp/strumenti'
import type { ConfigMcp } from '../../scripts/mcp/tipi'
import { aggiungiArticolo, aggiungiVoce, modificaVoce, nuovoComputo, nuovoLavoro, quantitaVoce, revisione, type Lavoro, type Voce } from '../../src/shared/lavoro'
import { accettaPacchetto, aggiungiPacchetto, leggiPacchetto } from '../../src/shared/lavoro/proposte'
import { accettaModifica, applicaModifica, descriviModifica } from '../../src/shared/lavoro/proposte-cantiere'

const ia = createRequire(import.meta.url)('../../ia.js')
let dir: string, cfg: ConfigMcp
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'quadra-mis-')); cfg = { prezzari: join(dir, 'nessuno'), lavori: [], dati: dir, cliente: 'Assistente di prova' } })
afterEach(() => rmSync(dir, { recursive: true, force: true }))
const usa = async (nome: string, a: Record<string, unknown>, l: Lavoro): Promise<any> => { ia.scriviAperto(dir, 1, { percorso: null, nome: 'P', lavoro: l }); return STRUMENTI.find((s) => s.nome === nome)!.run(a, cfg) }
/** Quello che Quadra prende dalla coda e l'utente accetta. */
function arriva(l: Lavoro): { l: Lavoro; pk: ReturnType<typeof leggiPacchetto> } {
  const [x] = ia.proposteInAttesa(dir), pk = leggiPacchetto(JSON.parse(JSON.stringify(x.pacchetto)))
  return { l: aggiungiPacchetto(l, pk), pk }
}

function lavoro(): { l: Lavoro; r: string; a: string; b: string } {
  const c = nuovoComputo(nuovoLavoro({ oggetto: 'Prova' }), { fase: 'esecutivo', data: '01/12/2026' })
  const x = aggiungiArticolo(c.lavoro, c.id, { codice: 'F.01', descrizione: 'Cordonata', um: 'm', prezzo: 10, origine: 'manuale' })
  const y = aggiungiArticolo(x.lavoro, c.id, { codice: 'F.02', descrizione: 'Scavo', um: 'm³', prezzo: 5, origine: 'manuale' })
  const v = aggiungiVoce(y.lavoro, c.id, { articolo: x.id }), w = aggiungiVoce(v.lavoro, c.id, { articolo: y.id })
  let l = modificaVoce(w.lavoro, c.id, v.id, { misure: [
    { descrizione: 'lato nord', n: null, l1: 32.2, l2: null, h: null, quantita: 32.2, formule: { l1: '3.2+3.2+15.5+10.3' } },
    { descrizione: 'lato sdu', n: 2, l1: 4.5, l2: null, h: null, quantita: 9, formule: { l1: '(4+5)/2' } },
    { descrizione: 'aggiunta', quantita: 3 },
  ] })
  l = modificaVoce(l, c.id, w.id, { misure: [{ descrizione: 'sotto la cordonata', vediVoce: v.id, l2: 0.4, h: 0.5, quantita: 0 }] })
  return { l, r: c.id, a: v.id, b: w.id }
}
const voce = (l: Lavoro, r: string, id: string): Voce => revisione(l, r).voci.find((v) => v.id === id)!

describe('le misure proposte', () => {
  it('voci_computo dà formule e richiami, col codice di adesso', async () => {
    const { l, a, b } = lavoro()
    const [x] = (await usa('voci_computo', { voce: a }, l)).voci, [y] = (await usa('voci_computo', { voce: b }, l)).voci
    expect(x.misure[0]).toMatchObject({ l1: 32.2, formule: { l1: '3.2+3.2+15.5+10.3' } }); expect(x.misure[2].formule).toBeUndefined()
    expect(y.misure[0]).toMatchObject({ vediVoce: a, voceRichiamata: 'F.01', l1: 44.2 })
  })
  it('si corregge la descrizione della seconda riga: tutto il resto è identico', async () => {
    const { l, r, a, b } = lavoro()
    await usa('proponi_cantiere', { modifiche: [{ voce: a, righe: [{ riga: 2, descrizione: 'lato sud' }] }] }, l)
    const p = arriva(l), d = descriviModifica(p.l, r, p.pk.modifiche![0]!)
    expect(d.righeOra![1]).toBe('lato sdu: 2 × ((4+5)/2) = 9'); expect(d.righeDopo![1]).toBe('lato sud: 2 × ((4+5)/2) = 9')
    const x = accettaModifica(p.l, p.pk.id, p.pk.modifiche![0]!.id)
    const prima = voce(l, r, a)
    expect(voce(x, r, a)).toEqual({ ...prima, misure: prima.misure.map((m, i) => (i === 1 ? { ...m, descrizione: 'lato sud' } : m)) })
    expect(voce(x, r, b)).toEqual(voce(l, r, b))
  })
  it('un fattore corretto: cambia la quantità, e chi richiama la voce la segue; null svuota', async () => {
    const { l, r, a, b } = lavoro()
    await usa('proponi_cantiere', { modifiche: [{ voce: a, righe: [{ riga: 2, l1: '5,5+0.5', n: null }] }] }, l)
    const p = arriva(l), x = accettaModifica(p.l, p.pk.id, p.pk.modifiche![0]!.id)
    expect(voce(x, r, a).misure[1]).toMatchObject({ descrizione: 'lato sdu', n: null, l1: 6, formule: { l1: '5.5+0.5' }, quantita: 6 })
    expect(quantitaVoce(voce(x, r, a))).toBe(41.2); expect(quantitaVoce(voce(x, r, b))).toBe(8.24)
  })
  it('«7.6+11+9.5» entra come formula e vale 28,1; il richiamo segue la voce', async () => {
    const { l, r, a } = lavoro()
    const e = await usa('proponi_voci', { voci: [{ codice: 'F.02', misure: [{ descrizione: 'tratto', l1: '7.6+11+9.5' }, { descrizione: 'metà', n: '0.5', vediVoce: a }] }] }, l)
    expect(e.voci[0].quantita).toBe(50.2)
    const p = arriva(l), x = accettaPacchetto(p.l, r, p.pk.id).lavoro
    const m = revisione(x, r).voci.at(-1)!.misure
    expect(m[0]).toMatchObject({ l1: 28.1, formule: { l1: '7.6+11+9.5' }, quantita: 28.1 }); expect(m[1]).toMatchObject({ vediVoce: a, n: 0.5, l1: 44.2, quantita: 22.1 }); expect(m[1]!.formule).toBeUndefined()
  })
  it('quel che non si calcola, non si trova o gira in tondo è rifiutato, col perché', async () => {
    const { l, a, b } = lavoro()
    const no = (m: Record<string, unknown>, e: RegExp) => expect((async () => usa('proponi_cantiere', { modifiche: [m] }, l))()).rejects.toThrow(e)
    await no({ voce: a, misure: [{ l1: '3+circa 4' }] }, /«3\+circa 4» non si calcola/)
    await no({ voce: a, misure: [{ l1: '1/0' }] }, /non si calcola/)
    await no({ voce: a, misure: [{ l1: '1.234,5' }] }, /separatore delle migliaia/)
    await no({ voce: a, misure: [{ vediVoce: 'nessuna' }] }, /non è nella revisione/)
    await no({ voce: a, misure: [{ vediVoce: b }] }, /circolare/)
    await no({ voce: a, misure: [{ vediVoce: b, l1: 3 }] }, /non si scrive/)
    await no({ voce: a, righe: [{ riga: 9, l1: 3 }] }, /riga 9 non c'è/)
    await no({ voce: a, righe: [{ riga: 1 }] }, /non cambia niente/)
    await no({ voce: a, righe: [{ riga: 1, l1: 3 }], quantita: 4 }, /o si correggono/)
    await no({ voce: b, righe: [{ riga: 1, l1: 3 }] }, /è un richiamo/)
    await expect((async () => usa('proponi_voci', { voci: [{ codice: 'F.02', misure: [{ vediVoce: 'nessuna' }] }] }, l))()).rejects.toThrow(/non è nella revisione/)
    expect(() => leggiPacchetto({ id: 'x', voci: [], misureSal: [{ avanzamento: 's', voce: a, misure: [{ vediVoce: b }] }] })).toThrow(/libretto/)
  })
  it('se le misure sono cambiate dopo la proposta, la riga non è più quella: va rifatta', async () => {
    const { l, r, a } = lavoro()
    await usa('proponi_cantiere', { modifiche: [{ voce: a, righe: [{ riga: 2, descrizione: 'lato sud' }] }] }, l)
    const m = arriva(l).pk.modifiche![0]!
    expect(() => applicaModifica(modificaVoce(l, r, a, { misure: voce(l, r, a).misure.slice(1) }), r, m)).toThrow(/cambiate dopo/)
  })
})
