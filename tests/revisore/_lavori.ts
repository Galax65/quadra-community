/** Lavori di fantasia con dentro, apposta, i difetti che i controlli della 3.11.0 sanno dire. */
import {
  aggiungiArticolo, aggiungiRigaAnalisi, aggiungiVoce, applicaAnalisi, chiudi, emetti, impostaCampo, impostaQE, modificaRigaAnalisi,
  nuovaAnalisi, nuovoComputo, nuovoLavoro, nuovoSal, promuoviAContratto, registraPrezzario, type Lavoro, type ScaffaleControlli, type Specifica,
} from '../../src/shared/lavoro'
import { normalizzaQE } from '../../src/shared/quadro-economico'

export const D = '01/12/2026'
const P = { id: 'arc:fantasia-2026.xlsx', nome: 'Fantasia 2026', regione: 'Fantasia', anno: '2026' }
export const scaffaleDiProva: ScaffaleControlli = {
  disponibili: [P],
  righe: (id) => (id === P.id ? [{ codice: 'E.01', um: 'm³', prezzo: 10 }, { codice: 'E.02', um: 'm', prezzo: 20 }] : null),
}
export const DATI = { oggetto: 'Scuola di Fantasia', committente: 'Comune di Fantasia', comune: 'Fantasia', progettista: 'Ing. Prova', cup: 'X', rup: 'Geom. Prova' }

/** Un computo a posto: dati, categorie, prezzi del prezzario. */
export function computoPulito(): { l: Lavoro; rev: string; art: string; voce: string } {
  const c = nuovoComputo(registraPrezzario(nuovoLavoro(DATI), P), { fase: 'esecutivo', data: D })
  const a = aggiungiArticolo(c.lavoro, c.id, { codice: 'E.01', descrizione: 'Scavo', um: 'm³', prezzo: 10, origine: 'prezzario', prezzario: P.id })
  const v = aggiungiVoce(a.lavoro, c.id, { articolo: a.id, quantita: 5, categoria: 'Edile' })
  return { l: v.lavoro, rev: c.id, art: a.id, voce: v.id }
}

function computoDifettoso(): Lavoro {
  const p = computoPulito()
  let l = p.l
  const art = (codice: string, o: object): string => { const a = aggiungiArticolo(l, p.rev, { codice, descrizione: codice, um: 'm', prezzo: 1, origine: 'manuale', ...o }); l = a.lavoro; return a.id }
  const voce = (articolo: string, o: object = {}): string => { const v = aggiungiVoce(l, p.rev, { articolo, quantita: 1, categoria: 'Edile', ...o }); l = v.lavoro; return v.id }
  voce(art('E.02', { prezzo: 18.3, origine: 'prezzario', prezzario: P.id }))
  voce(art('E.03', { origine: 'prezzario', prezzario: P.id }))
  voce(art('E.04', { origine: 'prezzario', prezzario: 'arc:altrove-2025.xlsx' }))
  voce(art('M.01', { prezzo: null }))
  voce(art('M.02', {}), { quantita: 0 })
  voce(art('M.03', {}), { categoria: undefined })
  const perso = voce(art('M.04', {}))
  const tav = voce(art('M.05', {}))
  const vv = voce(art('M.06', {}))
  art('M.99', {})
  l = { ...l, revisioni: l.revisioni.map((r) => ({ ...r, voci: r.voci.map((v) =>
    v.id === perso ? { ...v, articolo: 'sparito' }
      : v.id === tav ? { ...v, quantita: undefined, misure: [{ descrizione: '⚠ misura persa', quantita: 3, l1: 3, pdf: { tavola: 't', misura: 'm' } as never }] }
        : v.id === vv ? { ...v, quantita: undefined, misure: [{ descrizione: 'come (vedi voce E.01)', quantita: 5, l1: 5 }, { descrizione: '(vedi voce Z.99)', quantita: 2, l1: 2 }] } : v) })) }
  // analisi: vuota; con righe a zero, da verificare e senza manodopera; applicata e poi cambiata
  l = nuovaAnalisi(l, { codice: 'AN.01', descrizioneBreve: 'Vuota', um: 'm' }).lavoro
  const b = nuovaAnalisi(l, { codice: 'AN.02', descrizioneBreve: 'Da finire', um: 'm' })
  l = aggiungiRigaAnalisi(b.lavoro, b.id, { tipo: 'materiale', descrizione: 'Parapetto', quantita: 1, prezzoUnitario: 0, daVerificare: 'dal preventivo' })
  const k = nuovaAnalisi(l, { codice: 'AN.03', descrizioneBreve: 'Cambiata', um: 'm' })
  l = aggiungiRigaAnalisi(k.lavoro, k.id, { tipo: 'manodopera', descrizione: 'Operaio', um: 'h', quantita: 1, prezzoUnitario: 30 })
  l = applicaAnalisi(l, k.id, p.rev).lavoro
  l = modificaRigaAnalisi(l, k.id, 0, { quantita: 2 })
  l = impostaQE(l, p.rev, normalizzaQE({ totaleFisso: 1 } as never))
  l = { ...l, specifiche: [{ id: 'sp', documento: 'capitolato', titolo: 'Infissi', articolo: 'Q.77', testo: 'x' } as unknown as Specifica] }
  return impostaCampo(l, 'dati.comune', '')
}

function contabilitaDifettosa(): Lavoro {
  const p = computoPulito()
  const c = promuoviAContratto(chiudi(p.l, p.rev, D), p.rev, { data: D, ribassoPct: 10 })
  let l = chiudi(c.lavoro, c.id, D)
  const s = nuovoSal(l, '05/12/2026'); l = emetti(s.lavoro, s.id, '05/12/2026')
  return { ...l, contabilita: { sospensioni: [], proroghe: [], ...l.contabilita, dataStipula: '20/12/2026', dataConsegna: '10/12/2026', dataUltimazione: '09/12/2026', dataInizioLavori: 'domani' } }
}

function privato(): Lavoro {
  const l = computoPulito().l
  return { ...l, contabilita: { sospensioni: [], proroghe: [], privato: true, ambitoNormativo: 'nazionale', pratiche: [{ id: 'p1', tipo: 'autotutela' as never }] } }
}

export const lavoriConDifetti = (): Record<string, Lavoro> => ({
  vuoto: nuovoLavoro(), pulito: computoPulito().l, computo: computoDifettoso(), contabilita: contabilitaDifettosa(), privato: privato(),
})
