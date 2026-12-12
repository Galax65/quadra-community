import { describe, expect, it } from 'vitest'
import {
  type Lavoro, PROFILI, cambiaRuolo, descriviIncarico, impostaContabilita, incaricoDi, normalizzaIncarico, nuovoLavoro, profiloDi, ruoliAttivi,
} from '../../src/shared/lavoro'
import { alberoLavoro } from '../../src/shared/lavoro/albero'
import { corpoDatiGenerali } from '../../src/shared/dati-generali-pagina'

/**
 * L'INCARICO: lo studio fa solo una parte del lavoro (il coordinamento della
 * sicurezza di un'opera privata, solo il progetto, solo la direzione dei
 * lavori). Documenti e Lavoro mostrano le fasi di quei ruoli; quelle degli altri
 * restano disponibili, mai cancellate. Dati di fantasia.
 * Il catalogo e la sidebar di Documenti: tests/documenti/incarico-documenti.test.ts.
 */
const lavoro = (o: { privato?: boolean; ruoli?: Parameters<typeof cambiaRuolo>[1][]; tutte?: boolean } = {}): Lavoro =>
  impostaContabilita(nuovoLavoro({ oggetto: 'Casa di prova', committente: 'Mario Prova' }), {
    privato: o.privato || undefined,
    incarico: o.ruoli ? { ruoli: o.ruoli, ...(o.tutte ? { tutte: true } : {}) } : undefined,
  })

describe('il modello', () => {
  it('non dichiarato = tutto; normalizza scarta i ruoli che non esistono', () => {
    expect(ruoliAttivi(lavoro())).toBeNull()
    expect(normalizzaIncarico({ ruoli: ['csp', 'pittore'] })).toEqual({ ruoli: ['csp'] })
    expect(normalizzaIncarico({ ruoli: [] })).toBeUndefined()
    expect([...ruoliAttivi(lavoro({ ruoli: ['csp'] }))!]).toEqual(['csp'])
    // «tutte le fasi»: si vede tutto, l'incarico resta
    expect(ruoliAttivi(lavoro({ ruoli: ['csp'], tutte: true }))).toBeNull()
    expect(incaricoDi(lavoro({ ruoli: ['csp'], tutte: true }))?.ruoli).toEqual(['csp'])
  })
  it('accendere e spegnere i ruoli; tutti accesi torna completo', () => {
    let i = cambiaRuolo(undefined, 'dl', false)
    expect(i?.ruoli).toEqual(['progettista', 'csp', 'cse', 'collaudatore'])
    i = cambiaRuolo(i, 'dl', true)
    expect(i).toBeUndefined()
    expect(cambiaRuolo({ ruoli: ['csp'] }, 'csp', false)).toBeUndefined()
    expect(profiloDi({ ruoli: ['cse', 'csp'] })?.id).toBe('sicurezza')
    expect(descriviIncarico({ ruoli: ['csp', 'cse'] })).toBe('CSP e CSE')
    expect(descriviIncarico(undefined)).toBe('incarico completo')
    for (const p of PROFILI) expect(p.ruoli.length).toBeGreaterThan(0)
  })
})

describe('Lavoro', () => {
  it('contratto, contabilità e cantiere solo a chi dirige o collauda', () => {
    const base = lavoro()
    const ids = (l: Lavoro): string[] => alberoLavoro(l).map((x) => x.id)
    expect(ids(base)).toContain('contabilita')
    expect(ids(impostaContabilita(base, { incarico: { ruoli: ['csp', 'cse'] } }))).toEqual(['analisi', 'prezzi', 'computo'])
    expect(ids(impostaContabilita(base, { incarico: { ruoli: ['collaudatore'] } }))).toContain('contabilita')
  })
  it('i dati del lavoro: la scelta dell\'incarico, se lo strumento la offre', () => {
    const cmd = { dato: () => '', parte: () => '', natura: () => '' }
    expect(corpoDatiGenerali(lavoro(), cmd)).not.toContain('Il mio incarico')
    const h = corpoDatiGenerali(lavoro({ ruoli: ['csp'] }), { ...cmd, incarico: { ruolo: (r) => `r('${r}')`, profilo: 'p()', tutte: 't()' } })
    expect(h).toContain('Il mio incarico')
    expect(h).toContain('value="csp" selected')
    expect(h).toContain('Mostra anche le fasi degli altri')
  })
})
