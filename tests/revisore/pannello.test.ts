/** IL REVISORE A SCHERMO: indicatore, pannello, segni, riepilogo. Dati di fantasia. */
import { describe, expect, it } from 'vitest'
import { aggiungiArticolo, aggiungiVoce, chiudi, chiudiControllo, esaminaLavoro, nuovoComputo, nuovoLavoro, type Articolo, type Lavoro, type Voce } from '../../src/shared/lavoro'
import { controlliPer, inBreve, riepilogoHtml } from '../../src/shared/revisore/riepilogo'
import { chiusiHtml, filtrati, indicatoreHtml, MAX_RIGHE, nuovaVistaRevisore, pannelloRevisoreHtml, segni, segnoHtml, siCorregge, type Esame } from '../../src/tools/lavoro/revisore-pannello'
import { paginaControlli } from '../../src/tools/lavoro/dati-pagina'

const esame = (l: Lavoro): Esame => ({ ...esaminaLavoro(l), conPrezzario: false })
function lavoro(misure: Voce['misure'], a: Partial<Articolo> = {}): { l: Lavoro; rev: string; voce: string } {
  const c = nuovoComputo(nuovoLavoro({ oggetto: 'Prova', committente: 'Comune', comune: 'Fantasia', progettista: 'P', cup: 'X', rup: 'R' }), { fase: 'esecutivo', data: '01/12/2026' })
  const x = aggiungiArticolo(c.lavoro, c.id, { codice: 'F.1', descrizione: 'Getto <b>di prova</b>', um: 'm³', prezzo: 10, origine: 'manuale', incMdo: 20, ...a }), v = aggiungiVoce(x.lavoro, c.id, { articolo: x.id })
  return { l: { ...v.lavoro, revisioni: v.lavoro.revisioni.map((r) => ({ ...r, voci: r.voci.map((y) => ({ ...y, misure, quantita: undefined })) })) }, rev: c.id, voce: v.id }
}
const due = lavoro([{ l1: 5, l2: 2, h: 1, quantita: 10 }, { l1: 5, l2: 2, quantita: 10 }])
const R = 'computo.um-incompatibile'

describe('indicatore', () => {
  it('dice quanti, con il segno del più grave, e che cosa manca', () => {
    expect(inBreve([{ livello: 'errore' }, { livello: 'errore' }, { livello: 'avviso' }, { livello: 'nota' }])).toBe('2 da correggere · 1 da guardare')
    expect([inBreve([{ livello: 'nota' }]), inBreve([])]).toEqual(['1 promemoria', 'niente da segnalare'])
    expect(indicatoreHtml(esame(due.l), false)).toMatch(/is-avviso.*aria-expanded="false".*non sono ancora confrontati.*⚠/)
    expect(indicatoreHtml(null, false)).toContain('controllo in corso')
  })
})

describe('segni', () => {
  it('sulla riga giusta, con forma e testo, e senza HTML scritto da altri', () => {
    const s = segni(due.l.revisioni[0]!, esame(due.l).aperti)
    expect([...s.keys()]).toEqual([`${due.voce}|1`])
    expect(segnoHtml(due.voce, s.get(`${due.voce}|1`)!)).toMatch(/⚠<\/span> da guardare/)
  })
  it('un articolo segna le voci che lo usano; i promemoria no', () => {
    const x = lavoro([{ l1: 5, quantita: 5 }], { prezzo: null, incMdo: undefined }), e = esame(x.l), s = segni(x.l.revisioni[0]!, e.aperti)
    expect(e.aperti.some((c) => c.livello === 'nota')).toBe(true)
    expect(s.get(x.voce)!.map((c) => c.livello)).toEqual(['errore'])
  })
})

describe('pannello', () => {
  it('filtra per livello, area e voce', () => {
    const e = esame(due.l), v = nuovaVistaRevisore(), regole = (x: Partial<typeof v>) => filtrati(due.l, e, { ...v, ...x }).map((c) => c.regola)
    expect(regole({ livello: 'avviso' })).toEqual([R]); expect(regole({ livello: 'errore' })).toEqual([])
    expect(regole({ area: 'dati' })).toEqual([]); expect(regole({ voce: { id: due.voce, nome: '' } })).toContain(R)
    expect(regole({ voce: { id: 'altra', nome: '' } })).toEqual([])
  })
  it('ogni riga porta alla cella, si chiude con una nota, si spiega; chiusa, si riapre', () => {
    const e = esame(due.l), c = e.aperti.find((x) => x.regola === R)!, v = { ...nuovaVistaRevisore(), aperto: true, spiega: new Set([c.chiave]) }, h = pannelloRevisoreHtml(due.l, e, v)
    expect(h).toMatch(/lvRvVai\(/); expect(h).toMatch(/Va bene così…/); expect(h).toContain('Unità e dimensioni che non tornano')
    expect(h).not.toContain('Correggi…') // niente correzione sicura: non si propone
    const l = chiudiControllo(due.l, c, 'altezza <1>', '02/12/2026'), k = pannelloRevisoreHtml(l, esame(l), { ...v, livello: 'chiusi' })
    expect(k).toMatch(/«altezza &lt;1&gt;».*02\/12\/2026/); expect(k).toMatch(/lvRvRiapri/); expect(k).not.toMatch(/lvRvVai/)
    expect(paginaControlli(l)).toMatch(/Chiusi con una nota/); expect(chiusiHtml([])).toBe('')
  })
  it('«Correggi» solo dove si può: revisione aperta, e in perizia non il prezzo di contratto', () => {
    const r = due.l.revisioni[0]!, c = { regola: R, livello: 'avviso', area: 'computo', testo: '', chiave: 'k', impronta: '', dove: r.id, articolo: r.articoli[0]!.id, correzione: { campo: 'prezzo', adesso: 10, nuovo: 12 } } as const
    const perizia = (origine: 'np' | 'manuale'): Lavoro => ({ ...due.l, revisioni: [{ ...r, tipo: 'perizia', articoli: r.articoli.map((a) => ({ ...a, origine })) }] })
    expect([due.l, chiudi(due.l, r.id, '02/12/2026'), perizia('manuale'), perizia('np')].map((l) => siCorregge(l, c))).toEqual([true, false, false, true])
  })
  it('le candidate con unità e prezzo; tante righe non si disegnano tutte', () => {
    const r = due.l.revisioni[0]!, c = { regola: 'prezzi.np-gia-nel-prezzario', livello: 'avviso', area: 'computo', testo: 't', chiave: "k'1", impronta: '', dove: r.id, articolo: r.articoli[0]!.id, candidate: [{ codice: 'K.1', descrizione: 'Cordolo', um: 'm', prezzo: null, prezzario: 'Fantasia' }] } as const
    const h = pannelloRevisoreHtml(due.l, { aperti: [c as never], chiusi: [], conPrezzario: true }, nuovaVistaRevisore())
    expect(h).toMatch(/K\.1.*Cordolo.*m · prezzo non pubblicato · Fantasia.*Usa questa…/s)
    const tanti = Array.from({ length: MAX_RIGHE + 5 }, (_, i) => ({ ...c, chiave: String(i) })) as never[]
    expect(pannelloRevisoreHtml(due.l, { aperti: tanti, chiusi: [], conPrezzario: true }, nuovaVistaRevisore())).toMatch(/E altri 5:/)
  })
})

describe('il riepilogo prima di consegnare', () => {
  it('solo quello che riguarda la tappa, senza i promemoria', () => {
    const c2 = nuovoComputo(due.l, { fase: 'esecutivo', data: '03/12/2026' }), cc = esame(c2.lavoro).aperti
    expect(controlliPer(c2.lavoro, c2.id, cc).some((c) => c.dove === due.rev)).toBe(false)
    expect(controlliPer(c2.lavoro, due.rev, cc).some((c) => c.regola === R)).toBe(true)
    const h = riepilogoHtml(cc, 'Puoi consegnare lo stesso.', true)
    expect(h).toMatch(/Controlli aperti: .* da guardare/); expect(h).toContain('non sono ancora stati confrontati'); expect(h).not.toContain('ℹ')
    expect(riepilogoHtml([], 'x')).toContain('✓')
  })
})
