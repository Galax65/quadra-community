/**
 * LE PROPOSTE DI CANTIERE dell'assistente (fase 6): cambiare voci che il computo
 * ha già, misurare l'eseguito in un SAL in bozza, scrivere atti di cantiere
 * (ordini di servizio, accertamenti, relazioni del RUP, sospensioni, riprese,
 * proroghe). Come tutte le proposte, niente entra finché l'utente non accetta:
 * qui si controlla che si possano applicare e si applicano, una per una, con le
 * stesse funzioni dei comandi di Lavoro (e quindi con le stesse regole: revisione
 * chiusa, SAL emesso, voce già contabilizzata, sospensione già aperta…).
 */

import { nomeConSigla } from './nome-revisione'
import { calcolaRigaMisurazione, sommaMisurazioni, type MisurazioneRiga } from '../compositore/misurazioni'
import { modificaAtto, aggiungiAtto, aggiungiGiorno, aggiungiLista, aggiungiRiserva, attiDi, modificaGiorno, modificaLista, modificaRiserva, valoreLista } from './atti'
import { aggiungiProroga, aggiungiSospensione, datiContabilita, modificaProroga, modificaSospensione } from './contabilita'
import { analisiDi, applicaAnalisi } from './analisi'
import { improntaMisure, righeLette, testoRiga } from './misure-lette'
import { cambiaArticoloVoci, descrivi, registraPrezzario, sigla, type Lavoro, type Revisione, type Voce, eliminaVoce, modificaRigaAvanzamento, modificaVoce, quantitaVoce, revisione } from './modello'
import {
  type MisuraProposta, type RigaCorretta, type MisuraTavola, type PacchettoProposte, type PropostaAtto, type PropostaMisuraSal, type PropostaModifica,
  type PropostaGiorno, type PropostaLista, type PropostaRiserva, type PropostaCompleta,
  TIPI_ATTO_PROPOSTO, articoloDaPrezzario, controllaRichiami, misureDaProposta, togliDalPacchetto,
} from './proposte'

/** Le misure proposte (scritte e dalle tavole) come righe di Quadra. */
const righe = (x: { misure?: MisuraProposta[]; tavole?: MisuraTavola[] }, l: Lavoro, r?: Revisione | null): MisurazioneRiga[] =>
  misureDaProposta({ id: '', ...(x.misure ? { misure: x.misure } : {}), ...(x.tavole ? { tavole: x.tavole } : {}) }, l, r)

/** La revisione a cui vanno le modifiche: quella del pacchetto, o l'ultima aperta. */
export function revisioneDelleModifiche(l: Lavoro, p: Pick<PacchettoProposte, 'revisione'>): Revisione | null {
  if (p.revisione) return l.revisioni.find((r) => r.id === p.revisione) ?? null
  return [...l.revisioni].reverse().find((r) => r.stato === 'aperta') ?? null
}

/** L'analisi del lavoro indicata col codice o con l'id. */
export const trovaAnalisi = (l: Lavoro, chi: string): ReturnType<typeof analisiDi>[number] | undefined => {
  const c = chi.trim().toLowerCase()
  return analisiDi(l).find((x) => x.id === chi) ?? analisiDi(l).find((x) => x.codice.trim().toLowerCase() === c)
}

/** L'articolo nuovo di una voce: dell'elenco, del prezzario trovato, o quello che l'analisi fa. La voce resta la stessa. */
function cambiaArticolo(l: Lavoro, revId: string, m: PropostaModifica): Lavoro {
  if (m.analisi) {
    const an = trovaAnalisi(l, m.analisi)
    if (!an) throw new Error(`L'analisi «${m.analisi}» non c'è nel lavoro`)
    const ap = applicaAnalisi(l, an.id, revId)
    return cambiaArticoloVoci(ap.lavoro, revId, [m.voce], ap.articolo).lavoro
  }
  const c = m.codice!.trim().toLowerCase()
  const art = revisione(l, revId).articoli.find((x) => x.codice.trim().toLowerCase() === c)
  if (art) return cambiaArticoloVoci(l, revId, [m.voce], art.id).lavoro
  if (!m.trovata) throw new Error(`Codice «${m.codice}» non trovato nell'elenco prezzi né nei prezzari`)
  return cambiaArticoloVoci(m.trovata.da ? registraPrezzario(l, m.trovata.da) : l, revId, [m.voce], articoloDaPrezzario(m.trovata, m.prezzario)).lavoro
}

/**
 * Le misure di una voce con singole righe corrette: cambia solo quel che la proposta dice, le
 * altre righe e gli altri campi restano com'erano, formule e richiami compresi.
 */
export function misureCorrette(r: Revisione, v: Voce, righe: RigaCorretta[]): MisurazioneRiga[] {
  controllaRichiami(r, righe, v.id)
  const out = [...v.misure]
  for (const c of righe) {
    const m = v.misure[c.riga - 1]
    if (!m) throw new Error(`La riga ${c.riga} non c'è: la voce ha ${v.misure.length || 'nessuna'} rig${v.misure.length === 1 ? 'a' : 'he'} di misura`)
    const x: MisurazioneRiga = { ...m }
    if (c.descrizione != null) x.descrizione = c.descrizione
    const campi = (['n', 'l1', 'l2', 'h'] as const).filter((k) => c[k] !== undefined)
    if (campi.length || c.vediVoce !== undefined) {
      if (m.pdf || m.bim) throw new Error(`La riga ${c.riga} viene da una ${m.pdf ? 'tavola' : 'misura del modello BIM'}: si corregge lì, qui solo la descrizione`)
      const f = { ...m.formule }
      for (const k of campi) { x[k] = c[k]; delete f[k]; if (c.formule?.[k]) f[k] = c.formule[k] }
      if (c.vediVoce) { x.vediVoce = c.vediVoce; x.l1 = quantitaVoce(r.voci.find((y) => y.id === c.vediVoce)!); delete f.l1 } else if (c.vediVoce === null) delete x.vediVoce
      else if (m.vediVoce && c.l1 !== undefined) throw new Error(`La lunghezza della riga ${c.riga} è un richiamo a un'altra voce: per scriverla va tolto («vediVoce»: null)`)
      if (Object.keys(f).length) x.formule = f; else delete x.formule
      x.quantita = calcolaRigaMisurazione(x)
    }
    out[c.riga - 1] = x
  }
  return out
}

/* ── Applicare ──────────────────────────────────────────────────────────── */

export function applicaModifica(l: Lavoro, revId: string, m: PropostaModifica): Lavoro {
  const r = revisione(l, revId)
  if (r.stato !== 'aperta') throw new Error(`La revisione è chiusa: per cambiarne le voci va riaperta`)
  const v = r.voci.find((x) => x.id === m.voce)
  if (!v) throw new Error(`La voce «${m.voce}» non è nella revisione`)
  // chi ha proposto non ha visto le righe di adesso: non le si sostituisce in silenzio
  if (m.impronta && (m.togli || m.misure || m.righe || m.tavole || m.quantita != null) && m.impronta !== improntaMisure(v)) throw new Error('Le misure della voce sono cambiate dopo la proposta: va rifatta')
  if (m.togli) return eliminaVoce(l, revId, m.voce)
  const mm = m.righe ? misureCorrette(r, v, m.righe) : righe(m, l, r)
  controllaRichiami(r, m.misure ?? [], v.id)
  if ((m.tavole?.length ?? 0) > 0 && mm.length < (m.misure?.length ?? 0) + 1) throw new Error('Una misura dalle tavole non si trova (o la tavola non ha la scala)')
  const x = m.codice || m.analisi ? cambiaArticolo(l, revId, m) : l
  const patch: Record<string, unknown> = {}
  if (mm.length) { patch['misure'] = mm; patch['quantita'] = undefined }
  else if (m.quantita != null) { patch['misure'] = []; patch['quantita'] = m.quantita }
  if (m.categoria) patch['categoria'] = m.categoria
  return Object.keys(patch).length ? modificaVoce(x, revId, m.voce, patch) : x
}

export function applicaMisuraSal(l: Lavoro, s: PropostaMisuraSal): Lavoro {
  const a = l.avanzamenti.find((x) => x.id === s.avanzamento)
  if (!a) throw new Error(`L'avanzamento «${s.avanzamento}» non c'è`)
  const v = revisione(l, a.leggeDa).voci.find((x) => x.id === s.voce)
  if (!v) throw new Error('La voce non è nel contratto da cui legge il SAL')
  if (v.corpo && s.quotaPct == null && !v.sottoComputo?.length) throw new Error('È una voce a corpo: si propone la quota eseguita (quotaPct)')
  const mm = righe(s, l)
  if ((s.tavole?.length ?? 0) > 0 && mm.length < (s.misure?.length ?? 0) + 1) throw new Error('Una misura dalle tavole non si trova (o la tavola non ha la scala)')
  const patch = s.quotaPct != null ? { quotaPct: s.quotaPct } : mm.length ? { misure: mm, quantita: undefined } : { misure: [], quantita: s.quantita ?? 0 }
  return modificaRigaAvanzamento(l, s.avanzamento, s.voce, patch)
}

export function applicaAtto(l: Lavoro, a: PropostaAtto): Lavoro {
  if (datiContabilita(l).privato && a.tipo !== 'ordine' && a.tipo !== 'accertamento') {
    throw new Error(`In un lavoro privato non si scrive: ${TIPI_ATTO_PROPOSTO[a.tipo].toLowerCase()} (è del Codice dei contratti)`)
  }
  switch (a.tipo) {
    case 'ordine': case 'accertamento': case 'relazioneRup':
      return aggiungiAtto(l, a.tipo, a.data, { ...(a.oggetto ? { oggetto: a.oggetto } : {}), ...(a.testo ? { testo: a.testo } : {}) }).lavoro
    case 'sospensione':
      return aggiungiSospensione(l, {
        dal: a.data, ...(a.motivo ? { motivo: a.motivo } : {}), ...(a.parziale ? { parziale: true } : {}),
        ...(a.lavorazioniSospese ? { lavorazioniSospese: a.lavorazioniSospese } : {}),
        ...(a.statoLavori ? { statoLavori: a.statoLavori } : {}), ...(a.cautele ? { cautele: a.cautele } : {}),
      })
    case 'ripresa': {
      const s = datiContabilita(l).sospensioni.find((x) => !x.al)
      if (!s) throw new Error('Non c\'è una sospensione in corso da riprendere')
      if (gg(a.data) < gg(s.dal)) throw new Error(`La ripresa (${a.data}) viene prima della sospensione (${s.dal})`)
      return modificaSospensione(l, s.id, { al: a.data })
    }
    case 'proroga':
      return aggiungiProroga(l, { data: a.data, giorni: a.giorni ?? 0, ...(a.motivo ? { motivo: a.motivo } : {}), ...(a.atto ? { atto: a.atto } : {}), ...(a.dataIstanza ? { dataIstanza: a.dataIstanza } : {}), ...(a.giorniRichiesti ? { giorniRichiesti: a.giorniRichiesti } : {}) })
  }
}

/* ── I registri di cantiere (fase 7) ────────────────────────────────────── */

const CAMPI_GIORNO = ['meteo', 'manodopera', 'mezzi', 'lavorazioni', 'note'] as const

/** Un giorno del giornale: nuovo; se c'è già, i campi proposti si aggiungono (in fondo) a quelli che ha. */
export function applicaGiorno(l: Lavoro, g: PropostaGiorno): Lavoro {
  const c = attiDi(l).giornale.find((x) => x.data === g.data)
  if (!c) {
    const r: Record<string, string> = { data: g.data }
    for (const k of CAMPI_GIORNO) if (g[k]) r[k] = g[k]!
    return aggiungiGiorno(l, r as { data: string }).lavoro
  }
  const patch: Record<string, string> = {}
  for (const k of CAMPI_GIORNO) {
    if (!g[k]) continue
    const ora = c[k]?.trim()
    if (ora && ora.includes(g[k]!.trim())) continue
    patch[k] = ora ? `${ora}\n${g[k]}` : g[k]!
  }
  if (!Object.keys(patch).length) throw new Error(`Il giorno ${g.data} dice già tutto questo`)
  return modificaGiorno(l, c.id, patch)
}

export function applicaLista(l: Lavoro, e: PropostaLista): Lavoro {
  if (e.salNumero != null && l.avanzamenti.some((a) => a.n === e.salNumero && a.stato === 'emesso' && a.tipo !== 'cre')) {
    throw new Error(`Il SAL n. ${e.salNumero} è già emesso: una lista nuova va in un SAL che si deve ancora emettere`)
  }
  const n = aggiungiLista(l, e.data, e.salNumero)
  return modificaLista(n.lavoro, n.id, {
    operai: e.operai.map((r) => ({ ...r })), mezzi: e.mezzi.map((r) => ({ ...r })), provviste: e.provviste.map((r) => ({ ...r })),
    ...(e.ordineRef ? { ordineRef: e.ordineRef } : {}), ...(e.note ? { note: e.note } : {}),
  })
}

export function applicaRiserva(l: Lavoro, r: PropostaRiserva): Lavoro {
  if (datiContabilita(l).privato) throw new Error('Le riserve sono del Codice dei contratti: in un lavoro privato non ci sono')
  const campi = {
    ...(r.data ? { data: r.data } : {}), ...(r.salNumero != null ? { salNumero: r.salNumero } : {}), ...(r.importo != null ? { importo: r.importo } : {}),
    ...(r.attoIscrizione ? { attoIscrizione: r.attoIscrizione } : {}), ...(r.dataEsplicitazione ? { dataEsplicitazione: r.dataEsplicitazione } : {}),
    ...(r.esplicitazione ? { esplicitazione: r.esplicitazione } : {}), ...(r.controdeduzioni ? { controdeduzioni: r.controdeduzioni } : {}),
  }
  if (r.numero == null) return aggiungiRiserva(l, { oggetto: r.oggetto ?? '', ...campi }).lavoro
  const c = attiDi(l).riserve.find((x) => x.numero === r.numero)
  if (!c) throw new Error(`La riserva n. ${r.numero} non c'è`)
  if (c.esito && c.esito !== 'aperta') throw new Error(`La riserva n. ${r.numero} è ${c.esito}: non si cambia`)
  return modificaRiserva(l, c.id, { ...(r.oggetto ? { oggetto: r.oggetto } : {}), ...campi })
}

/* ── Completare gli atti che ci sono (fase 9): i loro documenti escono completi ── */

const NOME_ATTO = { ordine: 'Ordine di servizio', accertamento: 'Verbale di accertamento', relazioneRup: 'Relazione al RUP' } as const

/** L'atto a cui va il completamento, con una riga per dirlo. */
function attoDi(l: Lavoro, k: PropostaCompleta): { nome: string; ora: Record<string, unknown> } {
  const d = datiContabilita(l)
  if (k.atto === 'sospensione') {
    const s = d.sospensioni.find((x) => x.dal === k.data)
    if (!s) throw new Error(`Non c'è una sospensione del ${k.data}`)
    return { nome: `Sospensione del ${s.dal}${s.al ? ` (ripresa il ${s.al})` : ''}`, ora: { ...s } }
  }
  if (k.atto === 'proroga') {
    const p = d.proroghe.find((x) => x.data === k.data)
    if (!p) throw new Error(`Non c'è una proroga del ${k.data}`)
    return { nome: `Proroga del ${k.data} (${p.giorni} giorni)`, ora: { motivo: p.motivo, concessaCon: p.atto, dataIstanza: p.dataIstanza, giorniRichiesti: p.giorniRichiesti } }
  }
  if (k.atto === 'atto') {
    const a = attiDi(l).liberi.find((x) => x.tipo === k.tipoAtto && x.numero === k.numero)
    if (!a) throw new Error(`Non c'è ${NOME_ATTO[k.tipoAtto!].toLowerCase()} n. ${k.numero}`)
    return { nome: `${NOME_ATTO[a.tipo]} n. ${a.numero} del ${a.data}`, ora: { oggetto: a.oggetto, testo: a.testo, nuovaData: a.data } }
  }
  const r = l.revisioni.find((x) => x.tipo === 'perizia' && (x.id === k.revisione || sigla(x.numero) === k.revisione?.trim().toLowerCase()))
  if (!r) throw new Error(`Non c'è una perizia «${k.revisione}»`)
  return { nome: `Perizia ${nomeConSigla(r, { prima: true, ripiego: '' })}`, ora: { motivazione: r.motivazione, attoApprovazione: r.attoApprovazione, casoArt120: r.casoArt120 } }
}

export function applicaCompleta(l: Lavoro, k: PropostaCompleta): Lavoro {
  attoDi(l, k) // c'è?
  const d = datiContabilita(l)
  const tieni = <T extends object>(x: T): Partial<T> => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as Partial<T>
  if (k.atto === 'sospensione') {
    const s = d.sospensioni.find((x) => x.dal === k.data)!
    return modificaSospensione(l, s.id, tieni({ motivo: k.motivo, parziale: k.parziale, lavorazioniSospese: k.lavorazioniSospese, statoLavori: k.statoLavori, cautele: k.cautele }))
  }
  if (k.atto === 'proroga') {
    const p = d.proroghe.find((x) => x.data === k.data)!
    return modificaProroga(l, p.id, tieni({ motivo: k.motivo, atto: k.concessaCon, dataIstanza: k.dataIstanza, giorniRichiesti: k.giorniRichiesti }))
  }
  if (k.atto === 'atto') {
    if (k.tipoAtto === 'relazioneRup' && d.privato) throw new Error('Nel lavoro privato non c\'è il RUP')
    const a = attiDi(l).liberi.find((x) => x.tipo === k.tipoAtto && x.numero === k.numero)!
    return modificaAtto(l, a.id, tieni({ data: k.nuovaData, oggetto: k.oggetto, testo: k.testo }))
  }
  const r = l.revisioni.find((x) => x.tipo === 'perizia' && (x.id === k.revisione || sigla(x.numero) === k.revisione?.trim().toLowerCase()))!
  return descrivi(l, r.id, tieni({ motivazione: k.motivazione, attoApprovazione: k.attoApprovazione, casoArt120: k.casoArt120 }))
}

const ETICHETTE_COMPLETA: Record<string, string> = {
  motivo: 'causa', parziale: 'parziale', lavorazioniSospese: 'lavorazioni sospese', statoLavori: 'stato dei lavori', cautele: 'cautele',
  concessaCon: 'concessa con', nuovaData: 'data', oggetto: 'oggetto', testo: 'testo', motivazione: 'motivazione della variante', attoApprovazione: 'approvata con',
  dataIstanza: 'istanza del', giorniRichiesti: 'giorni richiesti', casoArt120: 'caso dell\'art. 120',
}

/** L'atto e, campo per campo, com'è adesso e com'è proposto. */
export function descriviCompleta(l: Lavoro, k: PropostaCompleta): { atto: string; campi: { campo: string; ora: string; dopo: string }[] } {
  let nome = `${k.atto} ${k.data ?? k.revisione ?? `${k.tipoAtto} n. ${k.numero}`}`, ora: Record<string, unknown> = {}
  try { ({ nome, ora } = attoDi(l, k)) } catch { /* non c'è: lo dice l'errore */ }
  const testo = (v: unknown): string => (v == null || v === '' ? '' : typeof v === 'boolean' ? (v ? 'sì' : 'no') : String(v))
  const campi = Object.keys(ETICHETTE_COMPLETA).filter((c) => (k as unknown as Record<string, unknown>)[c] !== undefined)
    .map((c) => ({ campo: ETICHETTE_COMPLETA[c]!, ora: testo(ora[c]), dopo: testo((k as unknown as Record<string, unknown>)[c]) }))
  return { atto: nome, campi }
}

export const erroreCompleta = (l: Lavoro, k: PropostaCompleta): string | null => { try { applicaCompleta(l, k); return null } catch (e) { return (e as Error).message } }

export function accettaCompleta(l: Lavoro, pk: string, id: string): Lavoro {
  const k = (l.proposte ?? []).find((x) => x.id === pk)?.completa?.find((x) => x.id === id)
  if (!k) throw new Error('Proposta non trovata')
  return togliDalPacchetto(applicaCompleta(l, k), pk, { completa: id })
}

const gg = (d: string): number => { const [g, m, a] = d.split('/').map(Number); return Date.UTC(a!, m! - 1, g!) }

/* ── Controllare (prima di mandarle e prima di accettarle) ──────────────── */

const prova = (f: () => unknown): string | null => { try { f(); return null } catch (e) { return (e as Error).message } }

export const erroreModifica = (l: Lavoro, revId: string | null, m: PropostaModifica): string | null =>
  revId ? prova(() => applicaModifica(l, revId, m)) : 'Non c\'è una revisione aperta a cui applicarla'
export const erroreMisuraSal = (l: Lavoro, s: PropostaMisuraSal): string | null => prova(() => applicaMisuraSal(l, s))
export const erroreAtto = (l: Lavoro, a: PropostaAtto): string | null => prova(() => applicaAtto(l, a))
export const erroreGiorno = (l: Lavoro, g: PropostaGiorno): string | null => prova(() => applicaGiorno(l, g))
export const erroreLista = (l: Lavoro, e: PropostaLista): string | null => prova(() => applicaLista(l, e))
export const erroreRiserva = (l: Lavoro, r: PropostaRiserva): string | null => prova(() => applicaRiserva(l, r))

/** Tutte le proposte di cantiere del pacchetto che non si possono applicare, col perché. */
export function erroriCantiere(l: Lavoro, p: PacchettoProposte): string[] {
  const rev = revisioneDelleModifiche(l, p)?.id ?? null
  return [
    ...(p.modifiche ?? []).map((m, i) => [`modifica ${i + 1} (voce ${m.voce})`, erroreModifica(l, rev, m)] as const),
    ...(p.misureSal ?? []).map((s, i) => [`misura del SAL ${i + 1} (voce ${s.voce})`, erroreMisuraSal(l, s)] as const),
    ...(p.atti ?? []).map((a, i) => [`atto ${i + 1} (${TIPI_ATTO_PROPOSTO[a.tipo]})`, erroreAtto(l, a)] as const),
    ...(p.giornale ?? []).map((g, i) => [`giorno ${i + 1} (${g.data})`, erroreGiorno(l, g)] as const),
    ...(p.economie ?? []).map((e, i) => [`lista ${i + 1} (${e.data})`, erroreLista(l, e)] as const),
    ...(p.riserve ?? []).map((r, i) => [`riserva ${i + 1}${r.numero ? ` (n. ${r.numero})` : ''}`, erroreRiserva(l, r)] as const),
    ...(p.completa ?? []).map((k, i) => [`completamento ${i + 1} (${k.atto})`, erroreCompleta(l, k)] as const),
  ].filter(([, e]) => e).map(([c, e]) => `${c}: ${e}`)
}

/* ── Descrivere (per la pagina e per il server) ─────────────────────────── */

const n3 = (x: number): string => (Math.round(x * 1000) / 1000).toLocaleString('it-IT')

/** Com'è la voce adesso e come sarebbe; se cambiano le misure, anche le righe, prima e dopo. */
export function descriviModifica(l: Lavoro, revId: string | null, m: PropostaModifica): { voce: string; ora: string; dopo: string; righeOra?: string[]; righeDopo?: string[] } {
  const r = revId ? l.revisioni.find((x) => x.id === revId) : null
  const v = r?.voci.find((x) => x.id === m.voce)
  const a = v ? r!.articoli.find((x) => x.id === v.articolo) : null
  const voce = a ? `${a.codice} · ${a.descrizione.slice(0, 90)}` : m.voce
  const um = a?.um ? ` ${a.um}` : ''
  const ora = v ? `${n3(quantitaVoce(v))}${um}${v.categoria ? ` · ${v.categoria}` : ''}` : '—'
  if (m.togli) return { voce, ora, dopo: 'tolta dal computo' }
  // l'articolo nuovo: codice, descrizione, prezzo, e l'unità se cambia
  let nuovo: { codice: string; descrizione: string; um: string; prezzo: number | null } | undefined
  if (r && v && (m.codice || m.analisi)) {
    try { const x = revisione(cambiaArticolo(l, r.id, m), r.id); nuovo = x.articoli.find((y) => y.id === x.voci.find((w) => w.id === m.voce)!.articolo) } catch { /* lo dice l'errore */ }
  }
  const art = m.codice || m.analisi
    ? nuovo
      ? `articolo ${nuovo.codice} · ${nuovo.descrizione.slice(0, 90)} · ${nuovo.prezzo == null ? 'senza prezzo' : nuovo.prezzo.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })}${a && a.um !== nuovo.um ? ` · l'unità cambia da ${a.um || '—'} a ${nuovo.um || '—'}: controlla la quantità` : ''}`
      : `articolo ${m.codice ?? m.analisi}`
    : ''
  const um2 = nuovo ? (nuovo.um ? ` ${nuovo.um}` : '') : um
  let mm: MisurazioneRiga[] = []
  try { mm = m.righe && r && v ? misureCorrette(r, v, m.righe) : righe(m, l, r) } catch { /* lo dice l'errore */ }
  const q = mm.length ? sommaMisurazioni(mm) : m.quantita
  const dopo = [art, q != null ? `${n3(q)}${um2}${mm.length ? ` (${m.righe ? `corrett${m.righe.length === 1 ? 'a la riga' : 'e le righe'} ${m.righe.map((x) => x.riga).join(', ')}` : `${mm.length} rig${mm.length === 1 ? 'a' : 'he'} di misura`})` : ''}` : '', m.categoria ? `categoria ${m.categoria}` : ''].filter(Boolean).join(' · ')
  if (!mm.length && m.quantita == null) return { voce, ora, dopo }
  const testi = (rr: MisurazioneRiga[]): string[] => righeLette(l, rr, r).map(testoRiga)
  return { voce, ora, dopo, righeOra: v?.misure?.length ? testi(v.misure) : ['nessuna riga: quantità scritta'], righeDopo: mm.length ? testi(mm) : ['nessuna riga: quantità scritta'] }
}

export function descriviMisuraSal(l: Lavoro, s: PropostaMisuraSal): { voce: string; dopo: string } {
  const a = l.avanzamenti.find((x) => x.id === s.avanzamento)
  const r = a ? l.revisioni.find((x) => x.id === a.leggeDa) : null
  const v = r?.voci.find((x) => x.id === s.voce)
  const art = v ? r!.articoli.find((x) => x.id === v.articolo) : null
  const voce = art ? `${art.codice} · ${art.descrizione.slice(0, 90)}` : s.voce
  if (s.quotaPct != null) return { voce, dopo: `quota eseguita ${n3(s.quotaPct)}%` }
  const mm = righe(s, l)
  const q = mm.length ? sommaMisurazioni(mm) : (s.quantita ?? 0)
  return { voce, dopo: `${n3(q)}${art?.um ? ` ${art.um}` : ''} a tutto il SAL${mm.length ? ` (${mm.length} rig${mm.length === 1 ? 'a' : 'he'} di misura)` : ''}` }
}

export function descriviAtto(a: PropostaAtto): string {
  const pezzi = [`${TIPI_ATTO_PROPOSTO[a.tipo]} del ${a.data}`]
  if (a.tipo === 'proroga') pezzi.push(`${a.giorni} giorni`)
  if (a.parziale) pezzi.push('parziale')
  if (a.oggetto) pezzi.push(a.oggetto)
  if (a.motivo) pezzi.push(a.motivo)
  return pezzi.join(' · ')
}

export function descriviGiorno(l: Lavoro, g: PropostaGiorno): string {
  const c = attiDi(l).giornale.some((x) => x.data === g.data)
  return `${c ? 'Completa il giorno' : 'Giorno'} ${g.data}${g.meteo ? ` · ${g.meteo}` : ''}`
}
export function descriviLista(e: PropostaLista): string {
  const v = valoreLista({ id: '', numero: 0, data: e.data, operai: e.operai, mezzi: e.mezzi, provviste: e.provviste })
  const conta = (n: number, uno: string, tanti: string): string => (n ? `${n} ${n === 1 ? uno : tanti}` : '')
  const parti = [conta(e.operai.length, 'operaio', 'operai'), conta(e.mezzi.length, 'mezzo', 'mezzi'), conta(e.provviste.length, 'provvista', 'provviste')].filter(Boolean)
  return `Lista in economia del ${e.data}${e.salNumero ? ` (SAL n. ${e.salNumero})` : ''} · ${parti.join(', ')} · ${v.totale.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })}`
}
export function descriviRiserva(r: PropostaRiserva): string {
  if (r.numero == null) return `Riserva nuova${r.data ? ` del ${r.data}` : ''} · ${r.oggetto}${r.importo != null ? ` · ${r.importo.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })}` : ''}`
  const cosa = [r.esplicitazione ? 'esplicitazione' : '', r.importo != null ? 'importo' : '', r.controdeduzioni ? 'controdeduzioni del DL' : ''].filter(Boolean)
  return `Riserva n. ${r.numero}: ${cosa.join(', ')}`
}

/* ── Accettare ──────────────────────────────────────────────────────────── */

const pacchetto = (l: Lavoro, id: string): PacchettoProposte => {
  const p = (l.proposte ?? []).find((x) => x.id === id)
  if (!p) throw new Error('Proposta non trovata')
  return p
}

export function accettaModifica(l: Lavoro, pk: string, id: string): Lavoro {
  const p = pacchetto(l, pk), m = p.modifiche?.find((x) => x.id === id)
  if (!m) throw new Error('Proposta non trovata')
  const rev = revisioneDelleModifiche(l, p)
  if (!rev) throw new Error('Non c\'è una revisione aperta a cui applicarla')
  return togliDalPacchetto(applicaModifica(l, rev.id, m), pk, { modifica: id })
}
export function accettaMisuraSal(l: Lavoro, pk: string, id: string): Lavoro {
  const s = pacchetto(l, pk).misureSal?.find((x) => x.id === id)
  if (!s) throw new Error('Proposta non trovata')
  return togliDalPacchetto(applicaMisuraSal(l, s), pk, { misuraSal: id })
}
export function accettaAtto(l: Lavoro, pk: string, id: string): Lavoro {
  const a = pacchetto(l, pk).atti?.find((x) => x.id === id)
  if (!a) throw new Error('Proposta non trovata')
  return togliDalPacchetto(applicaAtto(l, a), pk, { atto: id })
}

export function accettaGiorno(l: Lavoro, pk: string, id: string): Lavoro {
  const g = pacchetto(l, pk).giornale?.find((x) => x.id === id)
  if (!g) throw new Error('Proposta non trovata')
  return togliDalPacchetto(applicaGiorno(l, g), pk, { giorno: id })
}
export function accettaLista(l: Lavoro, pk: string, id: string): Lavoro {
  const e = pacchetto(l, pk).economie?.find((x) => x.id === id)
  if (!e) throw new Error('Proposta non trovata')
  return togliDalPacchetto(applicaLista(l, e), pk, { lista: id })
}
export function accettaRiserva(l: Lavoro, pk: string, id: string): Lavoro {
  const r = pacchetto(l, pk).riserve?.find((x) => x.id === id)
  if (!r) throw new Error('Proposta non trovata')
  return togliDalPacchetto(applicaRiserva(l, r), pk, { riserva: id })
}

/**
 * Accetta tutte le proposte di cantiere del pacchetto che si possono applicare
 * (gli atti in ordine di data, così la ripresa segue la sua sospensione); le altre
 * restano, col loro errore, da correggere o scartare.
 */
export function accettaCantiere(l: Lavoro, pk: string): { lavoro: Lavoro; accettate: number; restano: number } {
  const p = pacchetto(l, pk)
  let x = l, accettate = 0, restano = 0
  const tenta = (f: (y: Lavoro) => Lavoro): void => { try { x = f(x); accettate++ } catch { restano++ } }
  for (const m of p.modifiche ?? []) tenta((y) => accettaModifica(y, pk, m.id))
  for (const s of p.misureSal ?? []) tenta((y) => accettaMisuraSal(y, pk, s.id))
  for (const a of [...(p.atti ?? [])].sort((u, v) => gg(u.data) - gg(v.data))) tenta((y) => accettaAtto(y, pk, a.id))
  for (const k of p.completa ?? []) tenta((y) => accettaCompleta(y, pk, k.id))
  for (const g of p.giornale ?? []) tenta((y) => accettaGiorno(y, pk, g.id))
  for (const e of [...(p.economie ?? [])].sort((u, v) => gg(u.data) - gg(v.data))) tenta((y) => accettaLista(y, pk, e.id))
  // prima le riserve nuove, poi quel che si aggiunge a quelle che ci sono
  for (const r of [...(p.riserve ?? [])].sort((u, v) => (u.numero == null ? 0 : 1) - (v.numero == null ? 0 : 1))) tenta((y) => accettaRiserva(y, pk, r.id))
  return { lavoro: x, accettate, restano }
}

/** Quante proposte di cantiere ha il pacchetto. */
export const contaCantiere = (p: PacchettoProposte): number => (p.modifiche?.length ?? 0) + (p.misureSal?.length ?? 0) + (p.atti?.length ?? 0) + (p.completa?.length ?? 0) + contaRegistri(p)
/** Quante proposte per i registri (giornale, economie, riserve). */
export const contaRegistri = (p: PacchettoProposte): number => (p.giornale?.length ?? 0) + (p.economie?.length ?? 0) + (p.riserve?.length ?? 0)
