import { describe, expect, it } from 'vitest'
import { type Albero, type NodoTab, type SezioneTab, componiTab, tabDi } from '../../src/hub/engine/tab'
import { alberoLavoro, descrivi, impostaParti, nuovoComputo, nuovoLavoro } from '../../src/shared/lavoro'

/** Le tab per area (engine/tab.ts): da due alberi, una sola barra. */
const pag = (id: string, etichetta = id): NodoTab => ({ apre: { cosa: 'pagina', id }, etichetta })
const tappa = (id: string, etichetta: string, stato = 'chiusa'): NodoTab => ({ apre: { cosa: 'tappa', id }, etichetta, stato })
const fase = (id: string, ...docs: string[]): SezioneTab => ({ id, titolo: id, riga: { etichetta: id, fatti: 0, conta: docs.length }, nodi: [pag(`fase:${id}`), ...docs.map((d) => pag(`doc:${d}`))] })
const LAV: Albero = { sezioni: [
  { id: 'prezzi', titolo: '', nodi: [pag('elenco:r1'), { apre: { cosa: 'prezzario', id: 'p1' }, etichetta: 'Prezzario' }] },
  { id: 'computo', titolo: '', nodi: [tappa('r0', 'PFTE'), tappa('r1', 'Esecutivo'), tappa('r2', 'Esecutivo', 'aperta'), pag('struttura:r2'), pag('qe:r2'), pag('corrispettivi'), pag('modello'), pag('tavole')] },
  { id: 'contratto', titolo: '', nodi: [tappa('c', 'Contratto')] },
  { id: 'contabilita', titolo: '', nodi: [tappa('s1', 'SAL 1'), tappa('s2', 'SAL 2'), tappa('v', 'Perizia'), tappa('s3', 'SAL 3'), tappa('f', 'SAL finale')] },
  { id: 'cantiere', titolo: '', nodi: [pag('giornale'), pag('scadenze'), pag('registro-atti')] },
], azioni: [{ sezione: 'contabilita', etichetta: '＋ CRE…', comando: 'cre' }, { sezione: 'computo', etichetta: '＋ Nuovo computo…', comando: 'nuovo-computo' }] }
const DOC: Albero = { sezioni: [{ id: 'percorso', titolo: '', nodi: [pag('dati-documenti')] }, fase('esecutivo', 'esecutivo.psc'), fase('affidamento', 'a'), fase('esecuzione', 'e'), fase('chiusura', 'x')], azioni: [{ sezione: 'esecutivo', etichetta: '＋ Elaborati…', comando: 'aggiungi:esecutivo' }] }
const voci = (x: ReturnType<typeof componiTab>, id: string): string[] => x.tab.find((t) => t.id === id)!.voci.map((v) => (v.tipo === 'fase' ? v.sezione.id : v.tipo === 'gruppo' ? `[${v.nodi.length}] ${v.etichetta}` : v.nodo.etichetta))

describe('le tab', () => {
  const x = componiTab(LAV, DOC)
  it('nell\'ordine del lavoro, solo quelle con qualcosa dentro', () => {
    expect(x.conTab).toBe(true)
    expect(x.tab.map((t) => t.titolo)).toEqual(['Riepilogo', 'Progetto', 'Contratto', 'Cantiere', 'Chiusura'])
    expect(componiTab(LAV, { sezioni: [...DOC.sezioni!, fase('pratica:p1', 'p')] }).tab.map((t) => t.id)).toContain('pratiche')
  })
  it('una fase e il suo computo stanno nella stessa tab', () => {
    expect(voci(x, 'progetto')).toEqual(['esecutivo', '[2] Computi precedenti', 'Esecutivo', 'qe:r2', '[2] Prezzi e analisi', '[3] Misure, categorie e modello BIM'])
    expect(voci(x, 'contratto')).toEqual(['affidamento', 'Contratto'])
    expect(voci(x, 'riepilogo')).toEqual(['Che cosa manca e che cosa scade', 'dati-documenti', 'corrispettivi', 'scadenze', 'registro-atti'])
  })
  it('ogni computo sta sotto la riga della sua fase, anche chiuso; cambiata la fase, cambia posto', () => {
    const c = (id: string, f: string, stato?: string): NodoTab => ({ ...tappa(id, id, stato), fase: f })
    const barra = (...nodi: NodoTab[]) => componiTab({ sezioni: [{ id: 'computo', titolo: '', nodi: [...nodi, pag('qe:x')] }] }, { sezioni: [fase('pfte', 'p'), fase('esecutivo', 'e')] })
    expect(voci(barra(c('a', 'pfte'), c('b', 'esecutivo', 'aperta')), 'progetto')).toEqual(['pfte', 'a', 'esecutivo', 'b', 'qe:x'])
    expect(voci(barra(c('a', 'esecutivo'), c('b', 'esecutivo', 'aperta')), 'progetto')).toEqual(['pfte', 'esecutivo', 'a', 'b', 'qe:x'])
    expect(voci(barra(c('a', 'pfte'), c('b', 'pfte'), c('d', 'pfte'), c('e', 'definitivo')), 'progetto')).toEqual(['pfte', '[2] Computi precedenti', 'd', 'esecutivo', 'e', 'qe:x'])
  })
  it('l\'albero dice la fase di ogni computo, e la segue quando si cambia a computo chiuso', () => {
    const { lavoro, id } = nuovoComputo(nuovoLavoro(), { fase: 'esecutivo', data: '01/12/2026' })
    const f = (l: typeof lavoro) => alberoLavoro(l).find((s) => s.id === 'computo')!.nodi[0]!.fase
    expect(f(lavoro)).toBe('esecutivo')
    expect(f(descrivi({ ...lavoro, revisioni: lavoro.revisioni.map((r) => ({ ...r, stato: 'chiusa' as const })) }, id, { fase: 'PFTE' }))).toBe('pfte')
  })
  it('in Cantiere gli ultimi SAL e perizie, gli altri dietro una riga; lo stato finale in Chiusura', () => {
    expect(voci(x, 'cantiere')).toEqual(['esecuzione', '[2] SAL e perizie precedenti', 'Perizia', 'SAL 3', 'giornale'])
    expect(voci(x, 'chiusura')).toEqual(['chiusura', 'SAL finale'])
  })
  it('nessun nodo si perde', () => {
    const tutti = [...LAV.sezioni!, ...DOC.sezioni!].reduce((n, s) => n + s.nodi.length, 0)
    expect(x.tab.flatMap((t) => t.voci).reduce((n, v) => n + (v.tipo === 'fase' ? v.sezione.nodi.length : v.tipo === 'gruppo' ? v.nodi.length : 1), 0)).toBe(tutti + 1) // e il Riepilogo
  })
  it('le azioni seguono la loro area; gli elaborati si aggiungono dalla fase', () => {
    expect(x.tab.find((t) => t.id === 'cantiere')!.azioni.map((a) => a.comando)).toEqual(['cre'])
    expect(x.tab.flatMap((t) => t.azioni).map((a) => a.comando)).not.toContain('aggiungi:esecutivo')
  })
  it('la pagina aperta dice l\'area, anche dentro una fase, un gruppo o un\'altra revisione', () => {
    expect(tabDi(x.tab, 'documenti', '§doc:e')).toBe('cantiere')
    expect(tabDi(x.tab, 'lavoro', 's1')).toBe('cantiere')
    expect(tabDi(x.tab, 'lavoro', '§qe:r0')).toBe('progetto')
    expect(tabDi(x.tab, 'lavoro', '§offerte:c')).toBe('contratto')
    expect(tabDi(x.tab, 'lavoro', '§dati')).toBe('riepilogo')
    expect(tabDi(x.tab, 'documenti', '§sconosciuta')).toBeNull()
    expect(tabDi(x.tab, 'lavoro', null)).toBeNull()
  })
  it('un documento solo o una parcella sola: nessuna tab', () => {
    const solo = componiTab({ sezioni: [] }, { sezioni: [{ id: 'esecutivo', titolo: '', nodi: [pag('doc:esecutivo.psc'), pag('fase:esecutivo')] }] })
    expect(solo.conTab).toBe(false)
    expect(solo.tab[0]!.voci).toHaveLength(2)
    expect(componiTab({ sezioni: alberoLavoro(impostaParti(nuovoLavoro(), ['corrispettivi'])) as SezioneTab[] }, { sezioni: null }).conTab).toBe(false)
  })
  it('un lavoro con un computo, senza Documenti: riepilogo e progetto', () => {
    const l = nuovoComputo(nuovoLavoro(), { fase: 'esecutivo', data: '01/12/2026' }).lavoro
    expect(componiTab({ sezioni: alberoLavoro(l) as SezioneTab[] }, { sezioni: null }).tab.map((t) => t.id)).toEqual(['riepilogo', 'progetto'])
  })
})
