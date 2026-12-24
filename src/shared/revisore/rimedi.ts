/**
 * I RIMEDI DEI CONTROLLI: che cosa si può proporre per chiudere un avviso, e il pacchetto che ne
 * esce. Serve all'assistente (proponi_correzioni): sceglie gli avvisi, il pacchetto lo compone
 * Quadra coi dati del controllo. Niente si applica qui: si accetta in Lavoro, come ogni proposta.
 * Dove il rimedio è una scelta di chi computa (una quantità strana, un doppione) non se ne inventa
 * uno: si dice che cosa guardare. Modulo PURO.
 */
import { campoLavoro } from '../lavoro/campi-lavoro'
import type { Controllo } from '../lavoro/controlli'
import { type Articolo, type Lavoro, type Revisione, sigla } from '../lavoro/modello'
import type { PropostaArticolo, PropostaCampo, PropostaModifica } from '../lavoro/proposte'
import { SCRITTA, scritteVediVoce } from '../lavoro/richiami'
import { REGISTRO_LAVORO } from './regole-lavoro'

export type TipoRimedio = 'riporta' | 'candidata' | 'richiamo' | 'togli-articoli' | 'riapplica-analisi' | 'campo'
export interface Rimedio {
  tipo: TipoRimedio
  /** Che cosa farebbe, a parole. */
  testo: string
  /** Quello che deve dire chi lo propone, se serve: quale voce di prezzario, che valore. */
  serve?: 'candidata' | 'valore'
}
export interface SceltaRimedio { avviso: string; candidata?: string; valore?: unknown; nota?: string }

const revAperta = (l: Lavoro, id?: string): Revisione | undefined => l.revisioni.find((r) => r.id === id && r.stato === 'aperta')
const conAnalisi = (l: Lavoro, c: Controllo): { r: Revisione; a: Articolo; codice: string } | null => {
  const an = (l.analisi ?? []).find((x) => x.id === c.dove), r = revAperta(l, c.che), a = r?.articoli.find((x) => x.analisi === an?.id)
  return an && r && a ? { r, a, codice: an.codice } : null
}
const articoliDi = (r: Revisione, c: Controllo): Articolo[] => (c.posti ?? []).flatMap((p) => r.articoli.filter((a) => a.id === p.articolo))

/** Il rimedio che si può proporre, o null: lo decide chi computa. */
export function rimedioDi(l: Lavoro, c: Controllo): Rimedio | null {
  const r = revAperta(l, c.dove)
  if (r && c.correzione && c.articolo) return { tipo: 'riporta', testo: c.correzione.campo === 'prezzo' ? 'riportare il prezzo a quello del prezzario' : 'riportare la descrizione breve a quella del prezzario' }
  if (r && c.candidate?.length && c.articolo) return { tipo: 'candidata', serve: 'candidata', testo: 'usare la voce di prezzario al posto del nuovo prezzo: le misure restano' }
  if (r && c.richiamo) return { tipo: 'richiamo', testo: 'trasformare la scritta in un richiamo alla voce' }
  if (r && c.regola === 'computo.articoli-non-usati') return { tipo: 'togli-articoli', testo: 'togliere dall\'elenco gli articoli che nessuna voce usa' }
  if (c.regola === 'analisi.da-riapplicare' && conAnalisi(l, c)) return { tipo: 'riapplica-analisi', testo: 'riportare in elenco il prezzo che l\'analisi dà adesso' }
  if (c.campo && campoLavoro(c.campo) && c.livello !== 'nota') return { tipo: 'campo', serve: 'valore', testo: `scrivere «${campoLavoro(c.campo)!.etichetta}»: il valore lo dà l'utente o un suo documento` }
  return null
}

export interface PacchettoRimedi {
  revisione?: string
  articoli: Omit<PropostaArticolo, 'id'>[]
  modifiche: Omit<PropostaModifica, 'id'>[]
  campi: Omit<PropostaCampo, 'id'>[]
  /** Gli avvisi scelti che non hanno dato niente, e perché. */
  senza: { avviso: string; perche: string }[]
}

/** Il pacchetto per gli avvisi scelti. `idPrezzario`: dal nome che dà il controllo all'id del prezzario. */
export function pacchettoDaRimedi(l: Lavoro, aperti: Controllo[], scelte: SceltaRimedio[], idPrezzario: (nome: string) => string | undefined): PacchettoRimedi {
  const out: PacchettoRimedi = { articoli: [], modifiche: [], campi: [], senza: [] }, visti = new Set<string>()
  const per = new Map(aperti.map((c) => [c.chiave, c])), no = (avviso: string, perche: string): void => { out.senza.push({ avviso, perche }) }
  for (const s of scelte) {
    if (visti.has(s.avviso)) continue
    visti.add(s.avviso)
    const c = per.get(s.avviso)
    if (!c) { no(s.avviso, 'non è fra gli avvisi aperti: rileggi controlla_lavoro (può essere già corretto, o chiuso con una nota)'); continue }
    const rim = rimedioDi(l, c)
    if (!rim) { no(s.avviso, `non ha un rimedio da proporre così: ${REGISTRO_LAVORO.get(c.regola)!.come}`); continue }
    const an = rim.tipo === 'riapplica-analisi' ? conAnalisi(l, c)! : null, r = an?.r ?? revAperta(l, c.dove)
    if (r && rim.tipo !== 'campo' && out.revisione && out.revisione !== r.id) { no(s.avviso, `è di ${sigla(r.numero)}: un pacchetto corregge una revisione sola, mandane un altro`); continue }
    const base = { regola: c.regola, avviso: c.chiave, nota: s.nota?.trim() || c.testo }
    const prima = out.articoli.length + out.modifiche.length
    if (rim.tipo === 'campo') {
      if (s.valore == null || s.valore === '') { no(s.avviso, 'serve «valore»: chiedilo all\'utente o leggilo in un suo documento, non inventarlo'); continue }
      if (out.campi.some((x) => x.campo === c.campo)) { no(s.avviso, `«${campoLavoro(c.campo!)!.etichetta}» è già nel pacchetto`); continue }
      out.campi.push({ ...base, campo: c.campo!, valore: s.valore as string })
      continue
    }
    if (an) out.articoli.push({ ...base, articolo: an.a.id, analisi: an.codice })
    else if (rim.tipo === 'riporta') {
      const a = r!.articoli.find((x) => x.id === c.articolo)!
      out.articoli.push({ ...base, articolo: a.id, riporta: c.correzione!.campo, ...(a.prezzario ? { prezzario: a.prezzario } : {}) })
    } else if (rim.tipo === 'togli-articoli') for (const a of articoliDi(r!, c)) out.articoli.push({ ...base, articolo: a.id, togli: true })
    else if (rim.tipo === 'candidata') {
      const cc = c.candidate!, x = s.candidata ? cc.find((y) => y.codice.trim().toLowerCase() === s.candidata!.trim().toLowerCase()) : cc.length === 1 ? cc[0] : undefined
      if (!x) { no(s.avviso, `serve «candidata», una fra: ${cc.map((y) => y.codice).join(', ')}`); continue }
      const da = idPrezzario(x.prezzario)
      for (const v of r!.voci.filter((y) => y.articolo === c.articolo)) out.modifiche.push({ ...base, voce: v.id, codice: x.codice, ...(da ? { prezzario: da } : {}) })
    } else {
      const { voce, riga } = c.richiamo!, m = r!.voci.find((v) => v.id === voce)?.misure[riga], a = scritteVediVoce(r!).find((x) => x.voce === voce && x.riga === riga)?.a
      if (!m || !a) { no(s.avviso, 'la riga è cambiata: rileggi controlla_lavoro'); continue }
      const corretta = { riga: riga + 1, vediVoce: a, descrizione: (m.descrizione ?? '').replace(SCRITTA, '').trim() }
      // le righe di una voce vanno insieme: accettata la prima, le altre non varrebbero più
      const gia = out.modifiche.find((x) => x.voce === voce && x.righe)
      if (gia) { gia.righe!.push(corretta); continue }
      out.modifiche.push({ ...base, voce, righe: [corretta] })
    }
    if (r && out.articoli.length + out.modifiche.length > prima) out.revisione = r.id
  }
  return out
}
