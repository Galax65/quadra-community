import { describe, expect, it } from 'vitest'
import { accendiCioCheNasce, aggiungiArticolo, aggiungiVoce, alberoLavoro, apreCon, chiudi, contratto, haParte, impostaParti, normalizzaParti, nuovoComputo, nuovoLavoro, partiNascoste, promuoviAContratto, soloParcelle, controllaLavoro, type Lavoro } from '../../src/shared/lavoro'
import { azioniTappa } from '../../src/tools/lavoro/azioni'
import { paginaVuota } from '../../src/tools/lavoro/schermata'
import { cartelleDaCreare } from '../../src/hub/studio-cartelle'
import { prossimoPasso } from '../../src/shared/aiuto/prossimo-passo'
import { CON_DOCUMENTI } from '../edizione'

/** Le parti usate in un file (shared/lavoro/parti.ts). Dati di fantasia. */
const sezioni = (l: Lavoro): string[] => alberoLavoro(l).map((s) => s.id)
const conComputo = (l = nuovoLavoro({ oggetto: 'Prova', committente: 'Mario Prova', comune: 'Prova' })): Lavoro => {
  const x = nuovoComputo(l, { fase: 'esecutivo', data: '01/01/2026' })
  const a = aggiungiArticolo(x.lavoro, x.id, { codice: 'A.1', breve: 'Scavo', descrizione: 'Scavo', um: 'mc', prezzo: 10 } as never)
  return chiudi(aggiungiVoce(a.lavoro, x.id, { articolo: a.id, quantita: 5 } as never).lavoro, x.id, '01/01/2026')
}

describe('le parti', () => {
  it('un file che non lo dice le ha tutte, e il file non cambia', () => {
    const l = nuovoLavoro()
    expect('parti' in l).toBe(false)
    expect(haParte(l, 'contabilita') && haParte(l, 'documenti')).toBe(true)
    expect(sezioni(l)).toEqual(['analisi', 'prezzi', 'computo', 'contratto', 'contabilita'])
  })
  it('si leggono solo quelle note; la contabilità porta il computo; tutte = assente', () => {
    expect(normalizzaParti(['contabilita', 'boh'])).toEqual(['computo', 'contabilita', 'corrispettivi'])
    expect(normalizzaParti(['corrispettivi'])).toEqual(['corrispettivi'])
    expect(normalizzaParti(['documenti', 'contabilita'])).toBeUndefined()
    for (const x of [[], 'computo', null, ['boh']]) expect(normalizzaParti(x)).toBeUndefined()
  })
  it('una parte di una versione futura resta nel file', () => {
    const l = { ...nuovoLavoro(), parti: ['computo', 'gestionale'] } as unknown as Lavoro
    expect(impostaParti(l, ['corrispettivi']).parti).toEqual(['corrispettivi', 'gestionale'])
  })
})

describe('la barra', () => {
  it('mostra le sezioni delle parti scelte', () => {
    const l = conComputo()
    expect(sezioni(impostaParti(l, ['computo']))).toEqual(['analisi', 'prezzi', 'computo'])
    expect(sezioni(impostaParti(l, ['corrispettivi']))).toEqual(['corrispettivi'])
    expect(sezioni(impostaParti(l, ['documenti']))).toEqual([])
  })
  it('«→ Contratto…» solo se si usa la contabilità', () => {
    const l = conComputo(), id = l.revisioni[0]!.id
    const ha = (x: Lavoro): boolean => JSON.stringify(azioniTappa(x, id)).includes('promuovi')
    expect(ha(l)).toBe(true)
    expect(ha(impostaParti(l, ['computo']))).toBe(false)
    expect(prossimoPasso(l, { r: l.revisioni[0] }, [])?.fai.cosa).toBe('promuovi')
    expect(prossimoPasso(impostaParti(l, ['computo']), { r: l.revisioni[0] }, [])).toBeNull()
  })
})

describe('spegnere e riaccendere', () => {
  const base = conComputo()
  const pieno = promuoviAContratto(base, base.revisioni[0]!.id, { data: '01/01/2026', numero: 1, ribassoPct: 10 } as never).lavoro
  it('i dati restano, si dice che ci sono, e riaccendendo il lavoro è quello di prima', () => {
    const s = impostaParti(pieno, ['computo'])
    expect(partiNascoste(s)).toEqual(['contabilita'])
    expect(contratto(s)).toBe(contratto(pieno))
    expect(apreCon(s)).toBe(base.revisioni[0]!.id)
    expect(impostaParti(s, undefined)).toEqual(pieno)
  })
  it('un contratto nato con la contabilità spenta la accende; quello già nascosto no', () => {
    const prima = impostaParti(base, ['computo'])
    expect(haParte(accendiCioCheNasce(prima, { ...pieno, parti: prima.parti }), 'contabilita')).toBe(true)
    const s = impostaParti(pieno, ['computo'])
    expect(haParte(accendiCioCheNasce(s, { ...s, dati: { oggetto: 'altro' } }), 'contabilita')).toBe(false)
  })
  it('contabilità spenta: gli errori del contratto si vedono, i dati facoltativi non si chiedono', () => {
    const campi = (l: Lavoro): string[] => controllaLavoro(l).map((c) => c.campo ?? '')
    expect(campi(pieno)).toContain('dati.cig')
    const s = campi(impostaParti(pieno, ['computo']))
    expect(s).toContain('dati.impresa')
    expect(s).not.toContain('dati.cig')
  })
})

describe('aprire e salvare', () => {
  it('un file di soli corrispettivi si apre lì', () => {
    const l = impostaParti({ ...nuovoLavoro(), parcelle: [{ id: 'p', opere: [], prestazioni: [] }] } as unknown as Lavoro, ['corrispettivi'])
    expect(apreCon(l)).toBe('pagina:corrispettivi')
    expect(soloParcelle(l)).toBe(true)
    expect(apreCon(nuovoLavoro())).toBeNull()
  })
  it.skipIf(!CON_DOCUMENTI)('le cartelle dei documenti solo se si usano', () => {
    const c = (l: Lavoro): number => cartelleDaCreare(JSON.stringify({ tools: { lavoro: l } }), { creaCartelle: true }).length
    expect(c(conComputo())).toBeGreaterThan(1)
    expect(c(impostaParti(conComputo(), ['computo']))).toBe(0)
  })
})

describe('la pagina iniziale', () => {
  it('offre solo quello che serve alla scelta', () => {
    const p = (parti?: Parameters<typeof impostaParti>[1], doc = true): string => paginaVuota(impostaParti(nuovoLavoro(), parti), [], doc)
    expect(p()).toMatch(/is-on" aria-pressed="true" onclick="lvScegliParti\('completo'\)/)
    expect(p()).toContain('lvContabilitaLibera')
    expect(p(['computo'])).toContain('lvNuovoComputo()')
    expect(p(['computo'])).not.toContain('lvContabilitaLibera')
    expect(p(['documenti'])).not.toContain('lvNuovoComputo(')
    expect(p()).toContain('lvUnDocumento()')
    // community: niente Documenti fra le scelte, e «completo» resta la scelta di partenza
    expect(p(undefined, false)).not.toMatch(/lvUnDocumento|'documenti'/)
  })
})
