import { describe, expect, it } from 'vitest'
import { esaminaLavoro, impostaContabilita, nonCominciato, nuovaParcella, nuovoComputo, nuovoLavoro, type Lavoro } from '../../src/shared/lavoro'
import { paginaRiepilogo, termini } from '../../src/tools/lavoro/riepilogo-pagina'
import { parseHubMessage, type RiepilogoDocumenti } from '../../src/shared/bus'

/** Il Riepilogo: che cosa stavi facendo, che cosa manca, che cosa scade. */
const OGGI = '2026-12-27'
const DOC: RiepilogoDocumenti = {
  fasi: [{ pagina: 'fase:pfte', etichetta: 'Studio di fattibilità', fatti: 2, conta: 2 }, { pagina: 'fase:esecutivo', etichetta: 'Progetto esecutivo', fatti: 8, conta: 18 }],
  aperti: [{ pagina: 'doc:esecutivo.capitolato', titolo: "Capitolato dell'opera", fase: 'Progetto esecutivo' }],
}
const p = (l: Lavoro, documenti: RiepilogoDocumenti | null = null, conDocumenti = true): string => paginaRiepilogo(l, { controlli: esaminaLavoro(l).aperti, motore: null, documenti, oggi: OGGI, conDocumenti })

describe('il Riepilogo del lavoro', () => {
  it('che cosa stavi facendo: la tappa aperta e gli ultimi documenti, ognuno al suo posto', () => {
    const { lavoro, id } = nuovoComputo(nuovoLavoro({ oggetto: 'Scuola di Prova' }), { fase: 'esecutivo', data: '01/12/2026' })
    const h = p(lavoro, DOC)
    expect(h).toContain('Scuola di Prova')
    expect(h).toContain(`lvApri(&#39;${id}&#39;)`)
    expect(h).toContain('lvDocumenti(&#39;doc:esecutivo.capitolato&#39;)'); expect(h).toContain('Capitolato dell&#39;opera')
    expect(h).toContain('8 pronti su 18'); expect(h).toContain('lvDocumenti(&#39;fase:esecutivo&#39;)')
  })
  it('che cosa manca: i controlli che ci sono già, con la loro pagina; oltre sei, il conto e il rimando', () => {
    const l = nuovoLavoro({ oggetto: 'Scuola di Prova' }), cc = esaminaLavoro(l).aperti.filter((c) => c.livello !== 'nota')
    expect(cc.length).toBeGreaterThan(0)
    expect(p(l)).toContain('lvRvVai(')
    const tanti = Array.from({ length: 9 }, (_, i) => ({ ...cc[0]!, chiave: `k${i}` }))
    const h = paginaRiepilogo(l, { controlli: tanti, motore: null, documenti: null, oggi: OGGI, conDocumenti: false })
    expect(h.match(/lvRvVai\(/g)).toHaveLength(6); expect(h).toContain('Tutti i controlli (9)')
  })
  it('che cosa scade: le domande di una consulenza d\'ufficio, la più vicina per prima; passata o vicina si vede', () => {
    let l = nuovaParcella(nuovoLavoro(), { motivo: 'ctu', data: '01/10/2026' }).lavoro
    l = { ...l, parcelle: l.parcelle!.map((x) => ({ ...x, ctu: { ...x.ctu!, fine: '25/09/2026', spese: [{ id: 's', descrizione: 'treno', importo: 10, data: '01/09/2026', viaggio: true }] } })) } as Lavoro
    const t = termini(l, null, OGGI)
    expect(t.map((x) => x.nota)).toEqual(['entro il 03/01/2027', 'entro il 20/03/2027'])
    expect(t.map((x) => !!x.urgente)).toEqual([true, false])
  })
  it('senza computo dice che si può aggiungere; senza Documenti nessun rimando a Documenti', () => {
    const l = impostaContabilita(nuovoLavoro({ oggetto: 'Casa Rossi' }), { privato: true, percorso: [] })
    expect(p(l, DOC)).toContain('lvSoloComputo()'); expect(p(l, DOC)).toContain('lvDocumenti(&#39;percorso&#39;)')
    expect(p(l, null, false)).not.toMatch(/lvDocumenti|lvUnDocumento/)
  })
  it('un file nuovo non è cominciato: basta un oggetto, un percorso, un computo o una parcella', () => {
    expect(nonCominciato(nuovoLavoro())).toBe(true)
    expect(nonCominciato(nuovoLavoro({ oggetto: 'x' }))).toBe(false)
    expect(nonCominciato(impostaContabilita(nuovoLavoro(), { percorso: [] }))).toBe(false)
    expect(nonCominciato(nuovaParcella(nuovoLavoro(), { motivo: 'gara', data: '01/12/2026' }).lavoro)).toBe(false)
  })
  it('il messaggio dell\'hub: solo se ha fasi e documenti aperti', () => {
    expect(parseHubMessage({ type: 'hub:riepilogo', documenti: DOC })).not.toBeNull()
    expect(parseHubMessage({ type: 'hub:riepilogo', documenti: {} })).toBeNull()
    expect(parseHubMessage({ type: 'hub:riepilogo' })).toBeNull()
  })
})
