/** Il prossimo passo segue lo stato vero del lavoro, dal computo vuoto al certificato. */
import { describe, expect, it } from 'vitest'
import { prossimoPasso } from '../../src/shared/aiuto/prossimo-passo'
import { aggiungiArticolo, aggiungiVoce, chiudi, controllaLavoro, emetti, modificaRigaAvanzamento, nuovoComputo, nuovoLavoro, nuovoSal, promuoviAContratto, type Controllo, type Lavoro } from '../../src/shared/lavoro'
import { computoPulito, D, DATI } from '../revisore/_lavori'

const rev = (l: Lavoro, id: string) => l.revisioni.find((r) => r.id === id)!
const av = (l: Lavoro, id: string) => l.avanzamenti.find((a) => a.id === id)!
const cosa = (l: Lavoro, id: string, c: Controllo[] | null = []) => prossimoPasso(l, { r: rev(l, id) }, c)?.fai.cosa

describe('prossimo passo', () => {
  it('computo vuoto → partenza guidata', () => {
    const c = nuovoComputo(nuovoLavoro(DATI), { fase: 'esecutivo', data: D })
    expect(cosa(c.lavoro, c.id)).toBe('partenza')
  })
  it('prima il titolo solo, poi il prezzo, poi la quantità; e porta alla voce giusta', () => {
    const p = computoPulito()
    const con = (o: object, q?: number) => { const a = aggiungiArticolo(p.l, p.rev, { codice: 'N.1', descrizione: 'Nuova', um: 'm', prezzo: 5, origine: 'manuale', ...o }); return aggiungiVoce(a.lavoro, p.rev, { articolo: a.id, ...(q ? { quantita: q } : {}) }) }
    for (const [o, q, per] of [[{ codice: '', prezzo: null }, 1, 'articolo'], [{ prezzo: null }, 1, 'prezzo'], [{}, undefined, 'quantita']] as const) {
      const v = con(o, q)
      expect(prossimoPasso(v.lavoro, { r: rev(v.lavoro, p.rev) }, [])!.fai).toEqual({ cosa: 'voce', id: v.id, per })
    }
  })
  it('gli errori vengono prima degli avvisi; quelli di un\'altra revisione non contano', () => {
    const p = computoPulito(), k = (livello: string, dove?: string) => ({ livello, dove, testo: 'x', regola: 'x', area: 'computo' }) as unknown as Controllo
    expect(prossimoPasso(p.l, { r: rev(p.l, p.rev) }, [k('avviso', p.rev), k('errore', p.rev)])!.testo).toContain('errore')
    expect(prossimoPasso(p.l, { r: rev(p.l, p.rev) }, [k('avviso', p.rev)])!.testo).toContain('avviso')
    expect(cosa(p.l, p.rev, [k('errore', 'altra')])).toBe('qe')
  })
  it('finché i controlli non sono fatti non dice che è tutto a posto', () => {
    const p = computoPulito()
    expect(prossimoPasso(p.l, { r: rev(p.l, p.rev) }, null)).toBeNull()
  })
  it('dal computo consegnato al SAL emesso', () => {
    const p = computoPulito()
    let l = chiudi(p.l, p.rev, D)
    expect(cosa(l, p.rev)).toBe('promuovi')
    const c = promuoviAContratto(l, p.rev, { ribasso: 10, data: D } as never); l = c.lavoro
    if (rev(l, c.id).stato === 'aperta') l = chiudi(l, c.id, D)
    expect(cosa(l, c.id)).toBe('sal')
    const s = nuovoSal(l, D); l = s.lavoro
    expect(prossimoPasso(l, { a: av(l, s.id) }, null)!.fai.cosa).toBe('mostra-contratto')
    l = modificaRigaAvanzamento(l, s.id, rev(l, c.id).voci[0]!.id, { quantita: 2 })
    expect(prossimoPasso(l, { a: av(l, s.id) }, null)!.fai.cosa).toBe('emetti')
    l = emetti(l, s.id, D)
    expect(prossimoPasso(l, { a: av(l, s.id) }, null)).toMatchObject({ comando: 'SAL n. 2…' })
  })
  it('con i controlli veri, un computo a posto non ha errori da sistemare', () => {
    const p = computoPulito()
    expect(cosa(p.l, p.rev, controllaLavoro(p.l))).not.toBe('dati')
  })
})
