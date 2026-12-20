/**
 * LE PROPOSTE DI PROGETTO dell'assistente (fase 8): correggere articoli che
 * l'elenco prezzi ha già (prezzo di un NP, descrizione, unità, sicurezza, ribasso,
 * l'analisi che fa il prezzo) e il cronoprogramma (impostazioni, durate,
 * squadre, precedenze, fasi nuove). Come tutte le proposte, entrano solo quando
 * l'utente accetta, con le stesse funzioni (e le stesse regole) dei comandi di
 * Lavoro: revisione aperta, in perizia il prezzo di contratto non cambia, e così via.
 */

import { calcolaAnalisi, incidenzaManodopera } from '../compositore/analisi-prezzi'
import { analisiDi } from './analisi'
import { type Cronoprogramma, type FaseCrono, aggiungiFaseLibera, cronoDi, cronoLavoro, fasiCompletate, gruppiCrono, impostaCrono, modificaFase, revisioneCrono } from './cronoprogramma'
import { type Articolo, type Lavoro, type Revisione, modificaArticolo, revisione } from './modello'
import { type PacchettoProposte, type PropostaArticolo, type PropostaCrono, type PropostaPratica, togliDalPacchetto } from './proposte'
import { datiContabilita, titoloValido } from './contabilita'
import { ambitoDi, descrittoreAmbito, titoloNellAmbito, titoloNellAmbitoEsiste } from './normativa'
import { aggiungiPratica, modificaPratica, nomePratica, praticheDi, type Pratica } from './pratiche'
import { sigla } from './modello'
import { revisioneDelleModifiche } from './proposte-cantiere'

/* ── Gli articoli ───────────────────────────────────────────────────────── */

export function trovaArticolo(r: Revisione, chi: string): Articolo | undefined {
  const c = chi.trim().toLowerCase()
  return r.articoli.find((a) => a.id === chi) ?? r.articoli.find((a) => a.codice.trim().toLowerCase() === c)
}

export function applicaArticolo(l: Lavoro, revId: string, p: PropostaArticolo): Lavoro {
  const r = revisione(l, revId)
  if (r.stato !== 'aperta') throw new Error('La revisione è chiusa: per cambiarne l\'elenco prezzi va riaperta')
  const a = trovaArticolo(r, p.articolo)
  if (!a) throw new Error(`L'articolo «${p.articolo}» non è nell'elenco prezzi della revisione`)
  const patch: Partial<Omit<Articolo, 'id'>> = {}
  if (p.descrizione) patch.descrizione = p.descrizione
  if (p.estesa) patch.estesa = p.estesa
  if (p.um) patch.um = p.um
  if (p.sicurezza != null) patch.sicurezza = p.sicurezza
  if (p.soggettoRibasso != null) patch.soggettoRibasso = p.soggettoRibasso
  if (p.incMdo != null) patch.incMdo = p.incMdo
  if (p.prezzo != null) {
    if (a.origine === 'prezzario' && r.tipo !== 'perizia') throw new Error(`${a.codice} viene dal prezzario: un prezzo diverso si fa con un nuovo prezzo o un'analisi`)
    patch.prezzo = p.prezzo
  }
  if (p.analisi) {
    const an = analisiDi(l).find((x) => x.codice.trim().toLowerCase() === p.analisi!.trim().toLowerCase() || x.id === p.analisi)
    if (!an) throw new Error(`L'analisi «${p.analisi}» non c'è nel lavoro`)
    const t = calcolaAnalisi(an)
    Object.assign(patch, { analisi: an.id, prezzo: t.prezzoUnitario, incMdo: incidenzaManodopera(t), origine: a.origine === 'np' ? 'np' : 'analisi' })
  }
  return modificaArticolo(l, revId, a.id, patch, p.nota)
}

/* ── Il cronoprogramma ──────────────────────────────────────────────────── */

/** Le fasi come si vedono (salvate, più i gruppi del computo che non ne hanno ancora una). */
function fasiOra(l: Lavoro, c: Cronoprogramma = cronoDi(l)): FaseCrono[] {
  const r = revisioneCrono(l, c)
  return fasiCompletate(c, r ? gruppiCrono(r, c) : [])
}

/** L'id della fase creata da una proposta: così un'altra proposta dello stesso pacchetto la può citare in «dopo». */
export const idFaseProposta = (propostaId: string): string => `fia-${propostaId}`

/** Una fase indicata per id, per id di proposta, per titolo o per gruppo del computo. */
function trovaFase(l: Lavoro, chi: string): FaseCrono | undefined {
  const fasi = fasiOra(l), c = chi.trim().toLowerCase()
  const e = cronoLavoro(l)
  const titolo = (f: FaseCrono): string => (e?.righe.find((r) => r.fase.id === f.id)?.titolo ?? f.titolo ?? f.gruppo ?? '').trim().toLowerCase()
  return fasi.find((f) => f.id === chi) ?? fasi.find((f) => f.id === idFaseProposta(chi)) ?? fasi.find((f) => titolo(f) === c) ?? fasi.find((f) => (f.gruppo ?? '').toLowerCase() === c)
}

export function applicaCrono(l: Lavoro, p: PropostaCrono): Lavoro {
  const c0 = cronoDi(l)
  if (!revisioneCrono(l, c0)) throw new Error('Il cronoprogramma si fa dal computo: nel lavoro non c\'è ancora un computo')
  if (p.tipo === 'impostazioni') {
    const c: Partial<Cronoprogramma> = {}
    if (p.inizio) c.inizio = p.inizio
    if (p.sabato != null) c.sabato = p.sabato
    if (p.oreGiorno) c.oreGiorno = p.oreGiorno
    if (p.squadraTipo) c.squadraTipo = p.squadraTipo
    if (p.giorniSfavorevoli != null) c.giorniSfavorevoli = p.giorniSfavorevoli
    if (p.chiusure?.length) {
      const gia = new Set(c0.chiusure.map((x) => x.data))
      c.chiusure = [...c0.chiusure, ...p.chiusure.filter((x) => !gia.has(x.data))]
    }
    return impostaCrono(l, c)
  }
  let x = l, id = p.fase ? trovaFase(l, p.fase)?.id : undefined
  if (p.fase && !id) throw new Error(`La fase «${p.fase}» non c'è (leggi_crono le elenca)`)
  if (!id) {
    id = idFaseProposta(p.id)
    if (fasiOra(l).some((f) => f.id === id)) throw new Error('La fase è già stata aggiunta')
    x = aggiungiFaseLibera(x, id, p.titolo)
  }
  const campi: Partial<FaseCrono> = {}
  if (p.titolo && p.fase) campi.titolo = p.titolo
  if (p.impresa) campi.impresa = p.impresa
  if (p.squadra) campi.squadra = p.squadra
  if (p.incidenza != null) campi.incidenza = p.incidenza
  if (p.durata) campi.durataImposta = p.durata
  if (p.sfasamento != null) campi.sfasamento = p.sfasamento
  if (p.dopo != null) {
    if (p.dopo === '') campi.dopo = ''
    else {
      const prima = trovaFase(x, p.dopo)
      if (!prima) throw new Error(`La fase «${p.dopo}» da cui dovrebbe partire non c'è`)
      if (prima.id === id) throw new Error('Una fase non può seguire sé stessa')
      campi.dopo = prima.id
    }
  }
  return modificaFase(x, id, campi)
}

const prova = (f: () => unknown): string | null => { try { f(); return null } catch (e) { return (e as Error).message } }
const pacchetto = (l: Lavoro, id: string): PacchettoProposte => {
  const p = (l.proposte ?? []).find((x) => x.id === id)
  if (!p) throw new Error('Proposta non trovata')
  return p
}

/* ── Le pratiche edilizie del privato (fase 9) ──────────────────────────── */

function praticaDaProposta(l: Lavoro, chi: string): Pratica | undefined {
  const c = chi.trim().toLowerCase()
  return praticheDi(l).find((p) => p.id === chi) ?? praticheDi(l).find((p) => nomePratica(l, p).trim().toLowerCase() === c)
}

export function applicaPratica(l: Lavoro, p: PropostaPratica): Lavoro {
  if (!datiContabilita(l).privato) throw new Error('Le pratiche edilizie sono dei lavori privati')
  const amb = ambitoDi(l)
  const patch: Partial<Omit<Pratica, 'id'>> = {}
  if (p.tipo) {
    const t = titoloValido(p.tipo)
    if (!t || t === 'libera') throw new Error(`«${p.tipo}» non è un titolo abilitativo con una pratica`)
    if (!titoloNellAmbitoEsiste(t, amb)) throw new Error(`«${titoloNellAmbito(t).etichetta}» non c'è nella normativa del lavoro (${descrittoreAmbito(amb).legge})`)
    patch.tipo = t
  }
  if (p.nome) patch.nome = p.nome
  if (p.data) patch.data = p.data
  if (p.estremi) patch.estremi = p.estremi
  if (p.computo) {
    const r = l.revisioni.find((x) => x.tipo === 'computo' && (x.id === p.computo || sigla(x.numero) === p.computo!.trim().toLowerCase()))
    if (!r) throw new Error(`Non c'è un computo «${p.computo}»`)
    patch.computo = r.id
  }
  if (!p.pratica) return aggiungiPratica(l, patch.tipo!, patch).lavoro
  const q = praticaDaProposta(l, p.pratica)
  if (!q) throw new Error(`Non c'è una pratica «${p.pratica}»`)
  return modificaPratica(l, q.id, patch)
}

export function descriviPratica(l: Lavoro, p: PropostaPratica): string {
  const q = p.pratica ? praticaDaProposta(l, p.pratica) : undefined
  const t = p.tipo ? titoloValido(p.tipo) : undefined
  const nomeTipo = t ? titoloNellAmbito(t, ambitoDi(l)).etichetta : p.tipo
  const testa = p.pratica ? `Pratica «${q ? nomePratica(l, q) : p.pratica}»` : `Pratica nuova: ${p.nome ?? nomeTipo}`
  return [testa, p.pratica && nomeTipo ? `tipo ${nomeTipo}` : '', p.pratica && p.nome ? `nome «${p.nome}»` : '', p.data ? `presentata il ${p.data}` : '', p.estremi ? `estremi ${p.estremi}` : '', p.computo ? `computo ${p.computo}` : ''].filter(Boolean).join(' · ')
}

export const errorePratica = (l: Lavoro, p: PropostaPratica): string | null => prova(() => applicaPratica(l, p))

export function accettaPratica(l: Lavoro, pk: string, id: string): Lavoro {
  const p = pacchetto(l, pk).pratiche?.find((x) => x.id === id)
  if (!p) throw new Error('Proposta non trovata')
  return togliDalPacchetto(applicaPratica(l, p), pk, { pratica: id })
}

/* ── Controllare, descrivere, accettare ─────────────────────────────────── */

export const erroreArticolo = (l: Lavoro, revId: string | null, p: PropostaArticolo): string | null =>
  revId ? prova(() => applicaArticolo(l, revId, p)) : 'Non c\'è una revisione aperta a cui applicarla'
export const erroreCrono = (l: Lavoro, p: PropostaCrono): string | null => prova(() => applicaCrono(l, p))

/** Le proposte di progetto che non si possono applicare, col perché (le fasi in ordine: una può seguire la nuova di prima). */
export function erroriProgetto(l: Lavoro, p: PacchettoProposte): string[] {
  const rev = revisioneDelleModifiche(l, p)?.id ?? null
  const out = (p.articoli ?? []).map((a) => [`articolo ${a.articolo}`, erroreArticolo(l, rev, a)] as const).filter(([, e]) => e).map(([c, e]) => `${c}: ${e}`)
  let x = l
  for (const [i, q] of (p.pratiche ?? []).entries()) { const e = errorePratica(l, q); if (e) out.push(`pratica ${i + 1}: ${e}`) }
  for (const [i, c] of (p.crono ?? []).entries()) {
    const e = erroreCrono(x, c)
    if (e) out.push(`cronoprogramma ${i + 1}${c.titolo ? ` (${c.titolo})` : ''}: ${e}`); else x = applicaCrono(x, c)
  }
  return out
}

const eur = (n: number | null | undefined): string => (n == null ? 'senza prezzo' : n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' }))

/** L'articolo com'è e i cambiamenti proposti. */
export function descriviArticolo(l: Lavoro, revId: string | null, p: PropostaArticolo): { articolo: string; cambia: string[] } {
  const r = revId ? l.revisioni.find((x) => x.id === revId) : null
  const a = r ? trovaArticolo(r, p.articolo) : undefined
  const cambia: string[] = []
  if (p.prezzo != null) cambia.push(`prezzo ${eur(a?.prezzo)} → ${eur(p.prezzo)}`)
  if (p.analisi) {
    const an = analisiDi(l).find((x) => x.codice.trim().toLowerCase() === p.analisi!.trim().toLowerCase() || x.id === p.analisi)
    cambia.push(`prezzo dall'analisi ${p.analisi}${an ? ` (${eur(calcolaAnalisi(an).prezzoUnitario)})` : ''}`)
  }
  if (p.descrizione) cambia.push(`descrizione «${p.descrizione.slice(0, 80)}»`)
  if (p.estesa) cambia.push('descrizione estesa')
  if (p.um) cambia.push(`unità ${a?.um || '—'} → ${p.um}`)
  if (p.sicurezza != null) cambia.push(p.sicurezza ? 'oneri della sicurezza' : 'non di sicurezza')
  if (p.soggettoRibasso != null) cambia.push(p.soggettoRibasso ? 'soggetto a ribasso' : 'non soggetto a ribasso')
  if (p.incMdo != null) cambia.push(`manodopera ${p.incMdo}%`)
  return { articolo: a ? `${a.codice} · ${a.descrizione.slice(0, 90)}` : p.articolo, cambia }
}

/** «altre»: le proposte dello stesso pacchetto, per dire il titolo di una fase nuova che questa segue. */
export function descriviCrono(l: Lavoro, p: PropostaCrono, altre: PropostaCrono[] = []): string {
  if (p.tipo === 'impostazioni') {
    return ['Impostazioni', p.inizio ? `inizio ${p.inizio}` : '', p.sabato != null ? (p.sabato ? 'anche il sabato' : 'sabato no') : '', p.oreGiorno ? `${p.oreGiorno} h al giorno` : '',
      p.squadraTipo ? `squadra tipo ${p.squadraTipo}` : '', p.giorniSfavorevoli != null ? `${p.giorniSfavorevoli} giorni sfavorevoli` : '', p.chiusure?.length ? `${p.chiusure.length} chiusur${p.chiusure.length === 1 ? 'a' : 'e'}` : ''].filter(Boolean).join(' · ')
  }
  const f = p.fase ? trovaFase(l, p.fase) : undefined
  const riga = f ? cronoLavoro(l)?.righe.find((r) => r.fase.id === f.id) : undefined
  const nome = p.fase ? `Fase «${riga?.titolo ?? f?.titolo ?? p.fase}»` : `Fase nuova «${p.titolo}»`
  return [nome, p.titolo && p.fase ? `titolo «${p.titolo}»` : '', p.durata ? `${p.durata} giorni${riga?.durata != null ? ` (ora ${riga.durata})` : ''}` : '', p.squadra ? `squadra ${p.squadra}` : '',
    p.incidenza != null ? `manodopera ${p.incidenza}%` : '', p.dopo != null ? (p.dopo === '' ? 'dall\'inizio' : `dopo «${altre.find((x) => x.id === p.dopo && x.titolo)?.titolo ?? (trovaFase(l, p.dopo) ? (cronoLavoro(l)?.righe.find((r) => r.fase.id === trovaFase(l, p.dopo!)!.id)?.titolo ?? p.dopo) : p.dopo)}»`) : '', p.sfasamento ? `sfasamento ${p.sfasamento} g` : '', p.impresa ? `impresa ${p.impresa}` : ''].filter(Boolean).join(' · ')
}

export function accettaArticolo(l: Lavoro, pk: string, id: string): Lavoro {
  const p = pacchetto(l, pk), a = p.articoli?.find((x) => x.id === id)
  if (!a) throw new Error('Proposta non trovata')
  const rev = revisioneDelleModifiche(l, p)
  if (!rev) throw new Error('Non c\'è una revisione aperta a cui applicarla')
  return togliDalPacchetto(applicaArticolo(l, rev.id, a), pk, { articolo: id })
}
export function accettaCrono(l: Lavoro, pk: string, id: string): Lavoro {
  const c = pacchetto(l, pk).crono?.find((x) => x.id === id)
  if (!c) throw new Error('Proposta non trovata')
  return togliDalPacchetto(applicaCrono(l, c), pk, { crono: id })
}

/** Tutte quelle del cronoprogramma, nell'ordine in cui sono (una fase può seguire la nuova di prima). */
export function accettaTuttoCrono(l: Lavoro, pk: string): { lavoro: Lavoro; accettate: number; restano: number } {
  let x = l, accettate = 0, restano = 0
  for (const c of pacchetto(l, pk).crono ?? []) { try { x = accettaCrono(x, pk, c.id); accettate++ } catch { restano++ } }
  return { lavoro: x, accettate, restano }
}

export const contaProgetto = (p: PacchettoProposte): number => (p.articoli?.length ?? 0) + (p.crono?.length ?? 0) + (p.pratiche?.length ?? 0)
