/** Il registro delle regole, gli avvisi chiusi con una nota, le posizioni (Revisore, fase 1a). Dati di fantasia. */
import { describe, expect, it } from 'vitest'
import { chiudiControllo, controllaLavoro, esaminaLavoro, impostaDati, modificaVoce, riapriControllo, type Lavoro } from '../../src/shared/lavoro'
import { hash } from '../../src/shared/revisore/chiusi'
import { accesa, parametro, registro, type Regola } from '../../src/shared/revisore/regole'
import { REGISTRO_LAVORO, REGOLE_LAVORO } from '../../src/shared/revisore/regole-lavoro'
import { controlliDelLavoro } from '../../scripts/mcp/lettura'
import { paginaControlli } from '../../src/tools/lavoro/dati-pagina'
import { computoPulito, lavoriConDifetti, scaffaleDiProva } from './_lavori'

const trova = (l: Lavoro, regola: string) => controllaLavoro(l, scaffaleDiProva).filter((c) => c.regola === regola)

describe('il registro', () => {
  it('ogni regola ha un id che si legge, e dice che cosa, perché e come', () => {
    for (const r of REGOLE_LAVORO) {
      expect(r.id, r.id).toMatch(/^[a-z]+\.[a-z][a-z-]*$/)
      for (const t of [r.titolo, r.che, r.perche, r.come]) expect(t.trim().length, r.id).toBeGreaterThan(5)
    }
  })
  it('due regole con lo stesso id non si possono avere', () => {
    expect(() => registro([REGOLE_LAVORO[0]!], [REGOLE_LAVORO[0]!])).toThrow(/stesso id/)
  })
  it('ogni esito viene da una regola del registro, col suo livello, e ha una chiave sua', () => {
    for (const [nome, l] of Object.entries(lavoriConDifetti())) {
      const cc = controllaLavoro(l, scaffaleDiProva)
      for (const c of cc) expect(REGISTRO_LAVORO.get(c.regola)?.livello, `${nome}: ${c.regola}`).toBe(c.livello)
      expect(new Set(cc.map((c) => c.chiave)).size, nome).toBe(cc.length)
    }
  })
  it('una regola si spegne e si tara; quella che ferma l\'emissione no', () => {
    const l = lavoriConDifetti().computo!
    expect(trova(l, 'computo.quantita-zero')).toHaveLength(1)
    const senza = esaminaLavoro(l, { taratura: { spente: ['computo.quantita-zero'] } }).aperti
    expect(senza.some((c) => c.regola === 'computo.quantita-zero')).toBe(false)
    expect(senza).toHaveLength(esaminaLavoro(l).aperti.length - 1)
    const ferma: Regola = { ...REGOLE_LAVORO[0]!, ferma: true, parametri: [{ id: 'scarto', etichetta: 'Scarto', valore: 5, min: 0, max: 50 }] }
    expect(accesa(ferma, { spente: [ferma.id] })).toBe(true)
    const con = (scarto: number) => parametro(ferma, 'scarto', { parametri: { [ferma.id]: { scarto } } })
    expect([con(10), con(-1), con(NaN), parametro(ferma, 'scarto')]).toEqual([10, 5, 5, 5])
  })
})

describe('le posizioni', () => {
  it('le voci e le righe, tutte e non solo le prime', () => {
    const l = lavoriConDifetti().computo!, r = l.revisioni[0]!
    const codici = (regola: string) => trova(l, regola)[0]!.posti!.map((p) => r.articoli.find((a) => a.id === (p.articolo ?? r.voci.find((v) => v.id === p.voce)?.articolo))?.codice)
    expect(codici('computo.quantita-zero')).toEqual(['M.02'])
    expect(codici('computo.articolo-senza-prezzo')).toEqual(['M.01'])
    expect(codici('computo.senza-categoria')).toEqual(['M.03'])
    expect(trova(l, 'computo.misura-della-tavola-persa')[0]!.posti).toEqual([{ voce: r.voci.find((v) => v.misure[0]?.pdf)!.id, riga: 0 }])
  })
})

describe('«va bene così, perché…»', () => {
  const zero = (): { l: Lavoro; rev: string; voce: string } => { const p = computoPulito(); return { l: modificaVoce(p.l, p.rev, p.voce, { quantita: 0 }), rev: p.rev, voce: p.voce } }
  it('chiede una nota; chiude; resta nel file; si riapre senza lasciare tracce', () => {
    const { l } = zero(), c = trova(l, 'computo.quantita-zero')[0]!
    expect(() => chiudiControllo(l, c, '  ')).toThrow(/perché/)
    const x = JSON.parse(JSON.stringify(chiudiControllo(l, c, 'si misura in cantiere', '24/12/2026'))) as Lavoro
    expect(trova(x, 'computo.quantita-zero')).toEqual([])
    expect(esaminaLavoro(x).chiusi).toEqual([expect.objectContaining({ regola: 'computo.quantita-zero', nota: 'si misura in cantiere', data: '24/12/2026' })])
    // cambia solo la nota: computo, prezzi e atti restano quelli
    expect({ ...x, revisore: undefined }).toEqual({ ...JSON.parse(JSON.stringify(l)), revisore: undefined })
    expect(riapriControllo(x, c.chiave)).toEqual(JSON.parse(JSON.stringify(l)))
  })
  it('torna se cambiano i suoi dati, non se cambia altro', () => {
    const { l, rev } = zero(), x = chiudiControllo(l, trova(l, 'computo.quantita-zero')[0]!, 'si misura in cantiere')
    expect(trova(impostaDati(x, { comune: 'Altrove' }), 'computo.quantita-zero')).toEqual([])
    const v = x.revisioni[0]!.voci[0]!
    const due = { ...x, revisioni: x.revisioni.map((r) => (r.id === rev ? { ...r, voci: [...r.voci, { ...v, id: 'nuova' }] } : r)) }
    expect(trova(due, 'computo.quantita-zero')).toHaveLength(1)
  })
  it('l\'impronta è quella che sta già nei file', () => expect([hash(''), hash('Scavo 10 m³')]).toEqual(['45h', '6593le']))
})

describe('chi legge i controlli', () => {
  it('l\'assistente riceve la regola, il perché, il come e le voci; e gli avvisi chiusi', () => {
    const l = lavoriConDifetti().computo!, d = controlliDelLavoro(l, { prezzari: scaffaleDiProva })
    const z = d.controlli.find((c) => c.regola === 'computo.quantita-zero')!
    expect(z).toMatchObject({ livello: 'avviso', perche: expect.any(String), come: expect.any(String), voci: [{ id: expect.any(String), numero: expect.any(Number), articolo: 'M.02' }] })
    expect(d).not.toHaveProperty('chiusiDallUtente')
    const c = trova(l, 'computo.quantita-zero')[0]!
    expect(controlliDelLavoro(chiudiControllo(l, c, 'va bene')).chiusiDallUtente).toEqual([{ regola: c.regola, testo: c.testo, nota: 'va bene' }])
  })
  it('la pagina dei controlli dice gli stessi testi, con la regola di ognuno', () => {
    const l = lavoriConDifetti().contabilita!, html = paginaControlli(l)
    for (const c of controllaLavoro(l)) expect(html).toContain(`data-regola="${c.regola}"`)
  })
})
