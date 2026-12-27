/**
 * LETTURA DEL LAVORO per il server MCP — funzioni pure, solo lettura.
 *
 * Dal lavoro salvato (lo stato `lavoro` di un file .quadra) ricavano quello che
 * un assistente IA può consultare: i dati generali, la catena delle revisioni e
 * degli avanzamenti, il riepilogo di un computo per categoria, le sue voci e la
 * ricerca nel suo elenco prezzi. Gli importi li calcola il modello di Lavoro
 * (importiRevisione, quantitaVoce, prezzoVoce): qui non si rifà nessun conto.
 *
 * Niente scrive: le modifiche, quando ci saranno, arriveranno come proposte da
 * accettare in Quadra (vedi la issue #2 della community).
 */
import { cercaSimili } from '../../src/shared/prezzari/cerca-simile'
import type { PriceRow } from '../../src/tools/computo/engine/types'
import { diSicurezza, importiRevisione, prezzoVoce, quantitaVoce, sigla, strutturaDi, vigente, type Lavoro, type Revisione } from '../../src/shared/lavoro/modello'
import { numeriVoci } from '../../src/shared/lavoro/numero-voci'
import { importoQta } from '../../src/shared/importo'
import type { ProgettoQuadra } from '../../src/shared/progetto-quadra'
import { calcolaAnalisi, incidenzaManodopera } from '../../src/shared/compositore/analisi-prezzi'
import type { PacchettoProposte } from '../../src/shared/lavoro/proposte'
import { coseDelPacchetto } from '../../src/shared/lavoro/esito-proposte'
import { righeLette, type RigaLetta } from '../../src/shared/lavoro/misure-lette'
import { DIM, perimetroMisura, rapportoDi, valoreMisura } from '../../src/shared/tavole/tavole'
import { DOCUMENTI_SPECIFICA, specificheDi } from '../../src/shared/lavoro/specifiche'
import { importiAvanzamento, quantitaEseguita, type Avanzamento } from '../../src/shared/lavoro/modello'
import { datiContabilita } from '../../src/shared/lavoro/contabilita'
import { attiDi, valoreLista } from '../../src/shared/lavoro/atti'
import { costoOrarioCrono, cronoDi, cronoLavoro } from '../../src/shared/lavoro/cronoprogramma'
import { analisiDi, usiAnalisi } from '../../src/shared/lavoro/analisi'
import { analisiDaStampare, analisiDellArticolo } from '../../src/shared/lavoro/analisi-congelate'
import { campiLavoro, ePrivato } from '../../src/shared/lavoro/campi-lavoro'
import type { ScaffaleControlli } from '../../src/shared/lavoro/controllo-prezzario'
import { type Controllo, esaminaLavoro, riassuntoControlli } from '../../src/shared/lavoro/controlli'
import { opzioniStudio, scelteInChiaro } from '../../src/shared/revisore/taratura-studio'
import { rimedioDi } from '../../src/shared/revisore/rimedi'
import { forse, fra, pagina } from './parametri'
import { SCELTE_IGNOTE, type ScelteLette } from './scelte'
import { REGISTRO_LAVORO } from '../../src/shared/revisore/regole-lavoro'
import { quadriPeriziaDi, quadroDi } from '../../src/shared/lavoro/qe-lavoro'
import { fonteDellaRiga } from '../../src/shared/compositore/analisi-prezzi'
import { AMBITI_NORMATIVI, ambitoDi, descrittoreAmbito, titoliPer } from '../../src/shared/lavoro/normativa'
import { descrittoreTitolo } from '../../src/shared/lavoro/contabilita'
import { nomePratica, praticheDi } from '../../src/shared/lavoro/pratiche'

const r2 = (n: number): number => Math.round(n * 100) / 100

/** Il lavoro dentro un progetto, o un errore che dice che cosa c'è. */
export function lavoroDelProgetto(p: ProgettoQuadra): Lavoro {
  const l = p.tools['lavoro'] as Lavoro | undefined
  if (!l || typeof l !== 'object' || !Array.isArray(l.revisioni)) {
    const presenti = Object.keys(p.tools)
    throw new Error(`Il file non contiene un lavoro di Quadra${presenti.length ? ` (contiene: ${presenti.join(', ')})` : ''}`)
  }
  return { ...l, avanzamenti: Array.isArray(l.avanzamenti) ? l.avanzamenti : [], prezzari: Array.isArray(l.prezzari) ? l.prezzari : [] }
}

const ordinate = (l: Lavoro): Revisione[] => [...l.revisioni].sort((a, b) => a.ordine - b.ordine)

/**
 * La revisione chiesta: per id, per sigla («rev.02») o per numero («2»).
 * Senza indicazione, quella vigente (contratto o perizia approvata) o, se non
 * c'è, l'ultima della catena.
 */
export function scegliRevisione(l: Lavoro, quale?: string | number | null): Revisione {
  const revs = ordinate(l)
  if (!revs.length) throw new Error('Il lavoro non ha ancora un computo')
  if (quale == null || String(quale).trim() === '') return vigente(l) ?? revs.at(-1)!
  const q = String(quale).trim().toLowerCase()
  const r = revs.find((x) => x.id.toLowerCase() === q)
    ?? revs.find((x) => sigla(x.numero) === q)
    ?? revs.find((x) => String(x.numero) === q.replace(/^rev\.?\s*0*/, '') || String(x.numero) === q)
  if (!r) throw new Error(`Revisione «${quale}» non trovata. Revisioni: ${revs.map((x) => `${sigla(x.numero)} (${x.id})`).join(', ')}`)
  return r
}

const nomeTipo = (r: Revisione): string => (r.tipo === 'computo' ? `computo${r.fase ? ` ${r.fase}` : ''}` : r.tipo)

/** Una riga della catena, per l'elenco delle revisioni. */
function rigaRevisione(r: Revisione) {
  return {
    id: r.id, sigla: sigla(r.numero), tipo: nomeTipo(r), nome: r.nome || undefined, data: r.data,
    stato: r.stato, voci: r.voci.length, articoli: r.articoli.length, importi: importiRevisione(r),
    ...(r.contratto?.ribassoPct != null ? { ribassoPct: r.contratto.ribassoPct } : {}),
  }
}

/** Il lavoro in breve: dati generali, prezzari di riferimento, revisioni e avanzamenti. */
export function sintesiLavoro(l: Lavoro) {
  const d = l.dati || {}
  const v = vigente(l)
  return {
    dati: {
      codice: d.codice || undefined, oggetto: d.oggetto || undefined, comune: d.comune || undefined,
      provincia: d.provincia || undefined, committente: d.committente || undefined, cup: d.cup || undefined,
      cig: d.cig || undefined, rup: d.rup || undefined, progettista: d.progettista || undefined,
      direttoreLavori: d.direttoreLavori || undefined, impresa: d.impresa || undefined, prezzario: d.prezzario || undefined,
    },
    normativa: normativaDelLavoro(l),
    prezzari: l.prezzari.map((p) => ({ nome: p.nome, regione: p.regione, anno: p.anno })),
    revisioneVigente: v ? sigla(v.numero) : null,
    revisioni: ordinate(l).map(rigaRevisione),
    avanzamenti: [...l.avanzamenti].sort((a, b) => a.ordine - b.ordine).map((a) => ({
      tipo: a.tipo, n: a.n, data: a.data, stato: a.stato, voci: a.righe.length,
    })),
    analisi: (l.analisi ?? []).map((a) => ({ codice: a.codice, descrizione: a.descrizioneBreve, um: a.um, prezzo: calcolaAnalisi(a).prezzoUnitario, righe: a.righe.length })),
    tavole: (l.tavole ?? []).map((t) => ({ nome: t.nome, misure: t.misure.length })),
    specifiche: specificheDi(l).map((s) => ({ documento: DOCUMENTI_SPECIFICA[s.documento], titolo: s.titolo, articolo: s.articolo })),
  }
}

/**
 * La NORMATIVA che si applica: opera pubblica (Codice dei contratti) o privata, e nel
 * privato l'ambito della legge sull'edilizia (FVG, Veneto o nazionale), con le pratiche e i
 * titoli come li dice quell'ambito. Le norme da citare si prendono da qui, non a memoria.
 */
export function normativaDelLavoro(l: Lavoro) {
  if (!ePrivato(l)) return { opera: 'pubblica', codice: 'D.Lgs. 36/2023 (Codice dei contratti pubblici)' }
  const a = descrittoreAmbito(ambitoDi(l))
  return {
    opera: 'privata', ambito: a.id, nome: a.nome, legge: a.leggeEstesa,
    titoliPossibili: titoliPer(a.id).map((t) => ({ id: t.id, titolo: t.etichetta, norma: t.norma, ...(t.sanatoria ? { sanatoria: true } : {}), ...(t.nota ? { nota: t.nota } : {}) })),
    pratiche: praticheDi(l).map((p) => ({ id: p.id, nome: nomePratica(l, p), titolo: p.tipo, norma: descrittoreTitolo(p.tipo, a.id).norma, ...(p.data ? { presentata: p.data } : {}), ...(p.estremi ? { estremi: p.estremi } : {}) })),
    ambitiInArrivo: AMBITI_NORMATIVI.filter((x) => x.stato !== 'attivo').map((x) => x.nome),
  }
}

/**
 * Le TAVOLE del lavoro (Misure da PDF e DXF) con le misure disegnate: il valore reale
 * (con la scala della pagina), il perimetro delle aree, e le voci che già le usano.
 * Una voce proposta può prendere la quantità da qui: la misura resta verificabile.
 */
export function tavoleLavoro(l: Lavoro) {
  const usi = new Map<string, string[]>()
  for (const r of l.revisioni) {
    const art = new Map(r.articoli.map((a) => [a.id, a.codice]))
    for (const v of r.voci) for (const m of v.misure) if (m.pdf) {
      const k = `${m.pdf.tavola}|${m.pdf.misura}`
      const c = art.get(v.articolo)
      if (c && !(usi.get(k) ?? []).includes(c)) usi.set(k, [...(usi.get(k) ?? []), c])
    }
  }
  return (l.tavole ?? []).map((t) => ({
    id: t.id, nome: t.nome, formato: t.formato === 'dxf' ? 'DXF' : 'PDF', pagine: t.pagine,
    scale: Object.fromEntries(Object.entries(t.scale).map(([p, s]) => [p, `${s.come}${s.come.startsWith('1:') ? '' : ` (≈ 1:${rapportoDi(s)})`}`])),
    misure: t.misure.map((m) => {
      const v = valoreMisura(t, m), per = perimetroMisura(t, m)
      return {
        id: m.id, nome: m.nome, tipo: m.tipo, pagina: m.pagina, ...(m.origine ? { origine: m.origine } : {}),
        valore: v, um: DIM[m.tipo], ...(m.detrai ? { detrai: true } : {}), ...(per != null ? { perimetro: per } : {}),
        ...(v == null ? { avviso: `la pagina ${m.pagina} non ha ancora la scala` } : {}),
        usataDa: usi.get(`${t.id}|${m.id}`) ?? [],
      }
    }),
  }))
}

/** Una voce di computo letta: articolo, quantità, prezzo e importo della revisione. */
export interface VoceLetta {
  id: string
  /** Il numero d'ordine per categorie: quello della vista «Categorie» e delle stampe. */
  numero: number
  /** Nell'ordine manuale, se è un altro. */
  numeroManuale?: number
  codice: string
  descrizione: string
  um: string
  quantita: number
  prezzo: number
  importo: number
  categoria?: string
  /** Il codice WBS (i nodi col nome: riepilogo_computo). */
  wbs?: string
  sicurezza?: true
  origine: string
  misure?: RigaLetta[]
}

export function vociRevisione(r: Revisione, conMisure?: Lavoro): VoceLetta[] {
  const art = new Map(r.articoli.map((a) => [a.id, a]))
  const out: VoceLetta[] = []
  const perCategorie = numeriVoci(r, 'categorie'), aMano = numeriVoci(r, 'manuale')
  for (const v of r.voci) {
    const a = art.get(v.articolo); if (!a) continue
    const q = quantitaVoce(v), p = prezzoVoce(r, v, a)
    out.push({
      id: v.id, numero: perCategorie.get(v.id)!, ...(aMano.get(v.id) !== perCategorie.get(v.id) ? { numeroManuale: aMano.get(v.id)! } : {}),
      codice: a.codice, descrizione: a.descrizione, um: a.um, quantita: Math.round(q * 1000) / 1000,
      prezzo: p, importo: importoQta(q, p, a.um), ...(v.categoria ? { categoria: v.categoria } : {}), ...(v.wbs ? { wbs: v.wbs } : {}),
      ...(diSicurezza(v, a) ? { sicurezza: true as const } : {}), origine: a.origine,
      ...(conMisure ? { misure: righeLette(conMisure, v.misure ?? [], r) } : {}),
    })
  }
  return out
}

/** Riepilogo di una revisione: importi e totali per categoria, nell'ordine in cui compaiono. */
export function riepilogoRevisione(r: Revisione) {
  const voci = vociRevisione(r)
  const perCat = new Map<string, { voci: number; importo: number }>()
  for (const v of voci) {
    const k = v.categoria || '(senza categoria)'
    const c = perCat.get(k) ?? { voci: 0, importo: 0 }
    c.voci++; c.importo = r2(c.importo + v.importo)
    perCat.set(k, c)
  }
  const np = r.articoli.filter((a) => a.origine === 'np')
  const nodi = strutturaDi(r).wbsNodi
  return {
    ...(Object.keys(nodi).length ? { wbs: nodi } : {}),
    revisione: rigaRevisione(r),
    categorie: [...perCat].map(([categoria, c]) => ({ categoria, ...c })),
    nuoviPrezzi: np.length,
    senzaPrezzo: r.articoli.filter((a) => a.prezzo == null).map((a) => a.codice),
  }
}

const piano = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/**
 * Le voci di una revisione, filtrate per categoria (inizio del percorso) o per testo (codice,
 * descrizione, righe di misura) e a pagine; una sola con `voce`. Le righe di misura si danno
 * con `misure` e, sempre, per la voce sola (serve il lavoro, per i nomi delle tavole).
 */
export function paginaVoci(r: Revisione, o: { lavoro?: Lavoro; categoria?: string; voce?: string; testo?: string; misure?: boolean; da?: number; limite?: number } = {}) {
  if (o.voce) {
    const v = vociRevisione(r, o.lavoro).find((x) => x.id === o.voce)
    if (!v) throw new Error(`Nella revisione ${sigla(r.numero)} non c'è la voce «${o.voce}» (voci_computo le elenca, col loro id)`)
    const a = r.articoli.find((x) => x.id === r.voci.find((y) => y.id === o.voce)!.articolo)
    return { revisione: sigla(r.numero), totale: 1, da: 0, voci: [{ ...v, ...(a?.estesa && a.estesa !== a.descrizione ? { estesa: a.estesa } : {}) }] }
  }
  let voci = vociRevisione(r, o.misure ? o.lavoro : undefined)
  if (o.testo) {
    const parole = piano(o.testo).split(/\s+/).filter(Boolean)
    const grezze = new Map(r.voci.map((v) => [v.id, v])), art = new Map(r.articoli.map((a) => [a.id, a]))
    voci = voci.filter((v) => {
      const g = grezze.get(v.id)!
      const dove = piano([v.codice, v.descrizione, art.get(g.articolo)?.estesa ?? '', ...(g.misure ?? []).map((m) => m.descrizione ?? '')].join(' '))
      return parole.every((p) => dove.includes(p))
    })
  }
  if (o.categoria) {
    const c = o.categoria.trim().toLowerCase()
    voci = voci.filter((v) => (v.categoria || '').toLowerCase().startsWith(c))
  }
  const da = Math.max(0, Math.floor(o.da ?? 0)), limite = Math.min(500, Math.max(1, Math.floor(o.limite ?? 100)))
  return { revisione: sigla(r.numero), totale: voci.length, da, voci: voci.slice(da, da + limite) }
}

const revisioneDi = (l: Lavoro, id: string): number => l.revisioni.find((r) => r.id === id)?.numero ?? 0

/**
 * Il LIBRETTO di un avanzamento (quello indicato, o il SAL in bozza): per ogni voce del
 * contratto da cui legge, la quantità di contratto, l'eseguito a tutto il SAL precedente e
 * quello a tutto questo SAL. Le misure si propongono A TUTTO IL SAL (proponi_cantiere).
 */
export function librettoSal(l: Lavoro, avId?: string) {
  const ordinati = [...l.avanzamenti].sort((a, b) => a.ordine - b.ordine)
  const a: Avanzamento | undefined = avId ? ordinati.find((x) => x.id === avId || `${x.tipo === 'sal' ? 'SAL' : x.tipo} ${x.n}` === avId || String(x.n) === avId) : ordinati.find((x) => x.stato === 'bozza')
  if (!a) throw new Error(avId ? `Avanzamento «${avId}» non trovato (parte_lavoro «avanzamenti» li elenca)` : 'Non c\'è un SAL in bozza: lo apre l\'utente in Lavoro (Nuovo SAL)')
  const prima = ordinati.slice(0, ordinati.indexOf(a)).reverse().find((x) => x.tipo !== 'cre')
  const r = l.revisioni.find((x) => x.id === a.leggeDa)
  if (!r) throw new Error('Il SAL non ha il contratto da cui legge')
  const art = new Map(r.articoli.map((x) => [x.id, x]))
  const arr = (x: number): number => Math.round(x * 1000) / 1000
  const d = datiContabilita(l)
  return {
    avanzamento: { id: a.id, tipo: a.tipo, n: a.n, data: a.data, stato: a.stato, modificabile: a.stato === 'bozza' && a.tipo !== 'cre', leggeDa: sigla(r.numero) },
    tempi: { consegna: d.dataConsegna ?? null, sospensioni: d.sospensioni.map((s) => ({ dal: s.dal, al: s.al ?? null, motivo: s.motivo ?? '' })), proroghe: d.proroghe.map((p) => ({ data: p.data ?? '', giorni: p.giorni })) },
    voci: r.voci.map((v) => {
      const at = art.get(v.articolo)
      const qui = a.righe.find((x) => x.voce === v.id), pr = prima?.righe.find((x) => x.voce === v.id)
      return {
        voce: v.id, codice: at?.codice ?? '', descrizione: (at?.descrizione ?? '').slice(0, 160), um: at?.um ?? '', contratto: arr(quantitaVoce(v)),
        ...(v.corpo ? { corpo: true, quotaPct: qui?.quotaPct ?? 0, quotaPrecedentePct: pr?.quotaPct ?? 0 } : { eseguitoPrecedente: pr ? arr(quantitaEseguita(pr)) : 0, eseguito: qui ? arr(quantitaEseguita(qui)) : 0, righeDiMisura: qui?.misure.length ?? 0 }),
        ...(v.categoria ? { categoria: v.categoria } : {}),
      }
    }),
  }
}

/**
 * I REGISTRI DI CANTIERE: il giornale dei lavori (gli ultimi giorni, o quelli fra due date),
 * le liste in economia col loro valore e il SAL, le riserve con quel che manca a ognuna.
 */
export function registriLavoro(l: Lavoro, o: { dal?: string; al?: string; giorni?: number } = {}) {
  const a = attiDi(l)
  const g = (d?: string): number => { if (!d) return NaN; const [x, m, y] = d.split('/').map(Number); return Date.UTC(y!, m! - 1, x!) }
  let giornale = a.giornale
  if (o.dal || o.al) giornale = giornale.filter((x) => (!o.dal || g(x.data) >= g(o.dal)) && (!o.al || g(x.data) <= g(o.al)))
  else giornale = giornale.slice(-Math.max(1, Math.min(365, o.giorni ?? 30)))
  const privato = !!datiContabilita(l).privato
  return {
    giornale: { giorni: a.giornale.length, ultimo: a.giornale.at(-1)?.data ?? null, righe: giornale.map(({ id: _i, ...r }) => r) },
    economie: a.economie.map((x) => ({ numero: x.numero, data: x.data, salNumero: x.salNumero ?? null, ...valoreLista(x), operai: x.operai.length, mezzi: x.mezzi.length, provviste: x.provviste.length, ...(x.ordineRef ? { ordineRef: x.ordineRef } : {}) })),
    riserve: privato ? { messaggio: 'Lavoro privato: niente riserve (sono del Codice dei contratti)' } : a.riserve.map((x) => ({
      numero: x.numero, data: x.data ?? null, oggetto: x.oggetto, importo: x.importo ?? null, esito: x.esito ?? 'aperta',
      esplicitata: !!x.esplicitazione, controdedotta: !!x.controdeduzioni,
      ...(x.esplicitazione ? { esplicitazione: x.esplicitazione.slice(0, 1500) } : {}), ...(x.controdeduzioni ? { controdeduzioni: x.controdeduzioni.slice(0, 1500) } : {}),
    })),
  }
}

/**
 * Il CRONOPROGRAMMA calcolato: impostazioni e, fase per fase, id (per proponi_progetto),
 * titolo, importo, manodopera, squadra, durata (calcolata e adottata), date, chi la precede.
 */
export function cronoDelLavoro(l: Lavoro) {
  const c = cronoDi(l)
  const e = cronoLavoro(l)
  if (!e) return { messaggio: 'Il cronoprogramma si fa dal computo: nel lavoro non c\'è ancora un computo' }
  const arr = (x: number | null): number | null => (x == null ? null : Math.round(x * 100) / 100)
  return {
    impostazioni: { inizio: c.inizio ?? null, sabato: !!c.sabato, oreGiorno: c.oreGiorno, squadraTipo: c.squadraTipo, giorniSfavorevoli: c.giorniSfavorevoli ?? 0, chiusure: c.chiusure, raggruppa: c.raggruppa, livello: c.livello, costoOrario: costoOrarioCrono(l, c).valore },
    totale: { importo: arr(e.importoTotale), giorniLavorativi: e.giorniLavorativi, giorniNaturali: e.giorniNaturali, inizio: e.inizio ?? null, fine: e.fine ?? null, uominiGiorno: arr(e.uominiGiorno), maxAddetti: e.maxAddetti, notifica: e.notifica },
    fasi: e.righe.map((r) => ({
      fase: r.fase.id, n: r.n, titolo: r.titolo, libera: !r.fase.gruppo, importo: arr(r.importo), incidenzaManodopera: r.incidenza, squadra: r.squadra,
      durataCalcolata: r.durataCalcolata, durata: r.durata, imposta: r.fase.durataImposta ?? null, inizio: r.inizio ?? null, fine: r.fine ?? null,
      dopo: r.dopoN, uominiGiorno: arr(r.uominiGiorno), ...(r.fase.impresa ? { impresa: r.fase.impresa } : {}), ...(r.avviso ? { avviso: r.avviso } : {}),
    })),
  }
}

/** Cerca nell'elenco prezzi della revisione come nei prezzari: per somiglianza. */
export function cercaInElenco(r: Revisione, testo: string, limite = 10) {
  const righe = r.articoli.map((a) => ({
    codice: a.codice, desc_short: a.descrizione, declaratoria: a.estesa || a.descrizione, um: a.um,
    prezzo: a.prezzo ?? 0, importo_netto: 0, ru: a.incMdo ?? 0, liv1: '', liv2: '', liv3: '', liv4: '',
    materia: '', disciplina: '', sistema: '', attivita: '', settore: '', keywords: '', tipologia: '', regione: '', anno: '',
    _a: a,
  }) as PriceRow & { _a: Revisione['articoli'][number] })
  const usi = new Map<string, number>()
  for (const v of r.voci) usi.set(v.articolo, (usi.get(v.articolo) ?? 0) + 1)
  return cercaSimili(righe, testo, Math.max(1, limite))
    .map((t) => righe[t.indice]!._a)
    .map((a) => ({ codice: a.codice, descrizione: a.descrizione, um: a.um, prezzo: a.prezzo, origine: a.origine, usi: usi.get(a.id) ?? 0 }))
}

export const PREZZO_NON_PUBBLICATO = 'ma il prezzario non ne pubblica il prezzo: nel computo entra senza prezzo, poi servono un prezzo con la sua fonte, un\'analisi o un\'altra voce'

/** Una voce di prezzario nella forma che si dà all'assistente (senza i campi interni del motore). */
export function voceDiPrezzario(r: PriceRow, completa = false) {
  return {
    codice: r.codice, descrizione: r.desc_short, um: r.um, ...(r.senzaPrezzo ? { prezzo: null, senzaPrezzo: true, nota: 'prezzo non pubblicato dal prezzario' } : { prezzo: r.prezzo }),
    ...(r.ru ? { manodoperaPct: r.ru } : {}),
    ...(completa ? { estesa: r.declaratoria, capitolo: [r.liv1, r.liv2, r.liv3, r.liv4].filter(Boolean).join(' › ') || undefined } : {}),
  }
}

/* ── fase 4: tutto il lavoro ─────────────────────────────────────────────── */

/** I campi compilabili del lavoro, col valore e se mancano (campi-lavoro.ts): per guidare la compilazione. */
export function campiDelLavoro(l: Lavoro, o: { soloVuoti?: boolean; gruppo?: string } = {}) {
  const cc = campiLavoro(l).filter((c) => (!o.soloVuoti || c.valore == null) && (!o.gruppo || c.gruppo.toLowerCase() === o.gruppo.toLowerCase()))
  return {
    lavoro: ePrivato(l) ? 'privato' : 'pubblico',
    vuoti: campiLavoro(l).filter((c) => c.valore == null).length,
    campi: cc.map((c) => ({ campo: c.id, etichetta: c.etichetta, gruppo: c.gruppo, tipo: c.tipo, ...(c.forma ? { forma: c.forma } : {}), ...(c.opzioni ? { opzioni: c.opzioni.map(([valore, nome]) => ({ valore, nome })) } : {}), valore: c.valore })),
  }
}

export const SEZIONI_LAVORO = ['contabilita', 'quadro_economico', 'avanzamenti', 'elenco_prezzi', 'analisi', 'atti', 'cronoprogramma', 'parcelle', 'specifiche', 'proposte'] as const
export type SezioneLavoro = (typeof SEZIONI_LAVORO)[number]

/** Una parte del lavoro, per intero: quello che il riassunto di leggi_lavoro non dice. */
export function parteLavoro(l: Lavoro, sezione: string, revisione?: string | null): unknown {
  switch (sezione as SezioneLavoro) {
    case 'contabilita': return l.contabilita ?? { messaggio: 'Contratto, tempi e pagamenti non ancora compilati' }
    case 'quadro_economico': {
      const r = l.revisioni.length ? scegliRevisione(l, revisione) : null
      // senza un quadro nel computo vale quello scritto a mano; quello di una perizia parte dal progetto
      const q = r?.tipo === 'perizia' ? quadriPeriziaDi(l, r).perizia : quadroDi(l, r)
      if (!q) return { ...(r ? { revisione: sigla(r.numero) } : {}), messaggio: r ? 'La revisione non ha un quadro economico' : 'Nel lavoro non c\'è un quadro economico: senza computo si scrive in Documenti, «Dati per i documenti» (servono anche gli importi dei lavori)' }
      return {
        ...(r ? { revisione: sigla(r.numero) } : {}), ...(r?.qe ? {} : r?.tipo === 'perizia' ? { nota: 'La perizia non ha ancora un quadro suo: sono le righe di progetto sui lavori della perizia' } : { nota: 'Quadro scritto a mano in «Dati per i documenti»' }), lavori: r2(q.a1), sicurezza: r2(q.a2), totaleA: r2(q.a),
        sommeADisposizione: q.righeB.map((x) => ({ codice: x.codice, descrizione: x.descrizione, tipo: x.tipo, valore: x.valore, ...(x.base ? { base: x.base } : {}), importo: r2(x.importo), ...(x.avviso ? { avviso: x.avviso } : {}) })),
        totaleB: r2(q.b), totale: r2(q.totale), ...(q.totaleFisso != null ? { totaleFisso: q.totaleFisso, scarto: q.scarto } : {}),
        ...(q.controlliIva?.length ? { controlliIva: q.controlliIva } : {}), ...(q.avvisi.length ? { avvisi: q.avvisi } : {}),
      }
    }
    case 'avanzamenti': return [...l.avanzamenti].sort((a, b) => a.ordine - b.ordine).map((a) => {
      let importi: unknown = null
      try { importi = importiAvanzamento(l, a.id) } catch { /* senza contratto: niente importi */ }
      return { id: a.id, tipo: a.tipo, n: a.n, data: a.data, stato: a.stato, leggeDa: sigla(revisioneDi(l, a.leggeDa)), righe: a.righe.length, ...(a.note ? { note: a.note } : {}), importi }
    })
    case 'elenco_prezzi': {
      const r = scegliRevisione(l, revisione)
      const usi = new Map<string, number>(); for (const v of r.voci) usi.set(v.articolo, (usi.get(v.articolo) ?? 0) + 1)
      return { revisione: sigla(r.numero), articoli: r.articoli.map((a) => ({ codice: a.codice, descrizione: a.descrizione, um: a.um, prezzo: a.prezzo, origine: a.origine, ...(a.analisi ? { analisi: analisiDellArticolo(l, r, a)?.codice } : {}), ...(a.sicurezza ? { sicurezza: true } : {}), voci: usi.get(a.id) ?? 0 })) }
    }
    // con la revisione: di una chiusa, le analisi com'erano alla chiusura; senza, quelle del lavoro
    case 'analisi': return (revisione ? analisiDaStampare(l, scegliRevisione(l, revisione)) : analisiDi(l)).map((a) => {
      const t = calcolaAnalisi(a)
      return {
        codice: a.codice, descrizione: a.descrizioneBreve, ...(a.descrizioneEstesa ? { estesa: a.descrizioneEstesa } : {}), um: a.um,
        ...(a.oneriAccessoriPct ? { oneriAccessoriPct: a.oneriAccessoriPct } : {}), ...((a.quantitaRiferimento ?? 1) !== 1 ? { quantitaRiferimento: a.quantitaRiferimento } : {}),
        speseGeneraliPct: a.speseGeneraliPct, utileImpresaPct: a.utileImpresaPct, prezzoUnitario: t.prezzoUnitario, incidenzaManodoperaPct: incidenzaManodopera(t),
        righe: a.righe.map((r, i) => ({ riga: i + 1, tipo: r.tipo, descrizione: r.descrizione, um: r.um, quantita: r.quantita, prezzo: r.prezzoUnitario, ...(r.incMdo ? { incMdo: r.incMdo } : {}), ...(fonteDellaRiga(r) ? { fonte: fonteDellaRiga(r) } : {}), ...(r.daVerificare ? { daVerificare: r.daVerificare } : {}) })),
        applicata: analisiDi(l).some((x) => x.id === a.id) ? usiAnalisi(l, a.id).map((u) => ({ revisione: sigla(u.numero), prezzo: u.prezzo, aggiornato: u.aggiornato, ...(u.aperta ? {} : { chiusa: true, copiaCongelata: u.congelata }) })) : [],
        ...(a.note ? { note: a.note } : {}),
      }
    })
    case 'atti': return l.atti ?? { messaggio: 'Nessun atto (giornale, verbali, ordini, riserve, liste in economia)' }
    case 'cronoprogramma': return l.cronoprogramma ?? { messaggio: 'Nessun cronoprogramma' }
    case 'parcelle': return l.parcelle ?? []
    case 'specifiche': return specificheDi(l).map((s) => ({ documento: DOCUMENTI_SPECIFICA[s.documento], titolo: s.titolo, testo: s.testo, ...(s.articolo ? { articolo: s.articolo } : {}), ...(s.dopo ? { dopo: s.dopo } : {}) }))
    case 'proposte': return (l.proposte ?? []).map((p) => ({ siAccettaIn: 'Lavoro', ...propostaInBreve(l, p) }))
    default: throw new Error(`Sezione sconosciuta: «${sezione}». Sono: ${SEZIONI_LAVORO.join(', ')}`)
  }
}

/** Un pacchetto ancora da rivedere: quante cose per tipo (solo quelle che ha) e che cosa dice, una riga l'una. */
export const propostaInBreve = (l: Lavoro, p: PacchettoProposte) => pacchettoInBreve(p, Object.fromEntries(Object.entries(coseDelPacchetto(l, p)).map(([k, xx]) => [k, xx.map((x) => x.cosa)])))
export function pacchettoInBreve(p: { id?: string; da?: string; titolo?: string }, parti: Record<string, string[]>) {
  const piene = Object.entries(parti).filter(([, v]) => v.length)
  return {
    id: p.id, da: p.da, titolo: p.titolo, inAttesa: piene.reduce((n, [, v]) => n + v.length, 0),
    ...Object.fromEntries(piene.map(([k, v]) => [k, v.length])),
    contenuto: Object.fromEntries(piene.map(([k, v]) => [k, [...v.slice(0, 20).map((t) => (t.length > 200 ? `${t.slice(0, 200)}…` : t)), ...(v.length > 20 ? [`… e altre ${v.length - 20}`] : [])]])),
  }
}

/** Che cosa c'è sui dati dello studio, in frasi; o che da qui non si vedono. */
const scelteDette = (s?: ScelteLette): string | string[] => (!s?.lette ? SCELTE_IGNOTE : scelteInChiaro(s.controlli, REGISTRO_LAVORO).length ? scelteInChiaro(s.controlli, REGISTRO_LAVORO) : 'nessuna: le regole sono quelle di fabbrica')

/** I controlli del lavoro (controlli.ts), come li vede Quadra: regola, posizione, fonte, rimedio. A pagine, dagli errori alle note. */
export function controlliDelLavoro(l: Lavoro, con: { prezzari?: ScaffaleControlli; scelte?: ScelteLette } = {}, a: Record<string, unknown> = {}) {
  const numeri = new Map<string, Map<string, number>>()
  const { aperti: tutti, chiusi } = esaminaLavoro(l, { ...opzioniStudio(), ...(con.prezzari ? { prezzari: con.prezzari } : {}) })
  const livello = fra(a['livello'], 'livello', ['errore', 'avviso', 'nota'] as const), area = fra(a['area'], 'area', [...new Set(tutti.map((c) => c.area))]), regola = forse(a['regola'])
  if (regola && ![...REGISTRO_LAVORO.keys()].some((k) => k === regola || k.startsWith(`${regola}.`))) throw new Error(`Regola «${regola}» sconosciuta. Le famiglie sono: ${[...new Set([...REGISTRO_LAVORO.keys()].map((k) => k.split('.')[0]))].join(', ')}`)
  const p = pagina(tutti.filter((c) => (!livello || c.livello === livello) && (!area || c.area === area) && (!regola || c.regola === regola || c.regola.startsWith(`${regola}.`))), a, 50, 200)
  const rev = (c: Controllo) => { const id = l.avanzamenti.find((x) => x.id === c.dove)?.leggeDa ?? c.dove; return l.revisioni.find((r) => r.id === id) }
  const codice = (c: Controllo): string | undefined => rev(c)?.articoli.find((x) => x.id === c.articolo)?.codice
  /** Le voci di cui si parla: l'id (quello di voci_computo), il numero delle stampe, il codice; `riga`: la riga di misura. */
  const voci = (c: Controllo): { id: string; numero?: number; articolo?: string; riga?: number }[] => {
    const r = rev(c); if (!r || !c.posti?.length) return []
    const n = numeri.get(r.id) ?? numeriVoci(r, 'categorie'); numeri.set(r.id, n)
    return c.posti.filter((x) => x.voce).slice(0, MAX_POSTI).flatMap((x) => {
      const v = r.voci.find((y) => y.id === x.voce); if (!v) return []
      const cod = r.articoli.find((y) => y.id === v.articolo)?.codice
      return [{ id: v.id, ...(n.has(v.id) ? { numero: n.get(v.id)! } : {}), ...(cod ? { articolo: cod } : {}), ...(x.riga != null ? { riga: x.riga + 1 } : {}) }]
    })
  }
  /** Gli articoli senza voce di cui si parla (quelli che nessuno usa, quelli di un altro anno). */
  const articoli = (c: Controllo): string[] => { const r = rev(c); return (c.posti ?? []).filter((x) => !x.voce && x.articolo).slice(0, MAX_POSTI).flatMap((x) => r?.articoli.find((y) => y.id === x.articolo)?.codice ?? []) }
  return {
    riassunto: riassuntoControlli(tutti), scelteDelloStudio: scelteDette(con.scelte), totale: p.totale, da: p.da, ...(p.prossima != null ? { prossima: p.prossima } : {}),
    controlli: p.righe.map((c) => {
      const g = REGISTRO_LAVORO.get(c.regola)!, vv = voci(c), aa = articoli(c), r = rev(c), quanti = (c.posti ?? []).length, rim = rimedioDi(l, c)
      return {
        avviso: c.chiave, livello: c.livello, area: c.area, testo: c.testo, regola: c.regola, perche: g.perche, come: g.come, ...(g.fonte ? { fonte: g.fonte.norma } : {}), ...(r ? { revisione: sigla(r.numero) } : {}),
        ...(c.campo ? { campo: c.campo } : {}), ...(c.articolo ? { articolo: codice(c) } : {}), ...(vv.length ? { voci: vv } : {}), ...(aa.length ? { articoli: aa } : {}), ...(quanti > MAX_POSTI ? { altrePosizioni: quanti - MAX_POSTI } : {}),
        ...(c.candidate ? { candidate: c.candidate } : {}), ...(c.correzione ? { correzione: c.correzione } : {}), ...(rim ? { rimedio: `${rim.testo}${rim.serve ? ` (serve «${rim.serve}»)` : ''}` } : {}),
      }
    }),
    ...(chiusi.length ? { chiusiDallUtente: chiusi.slice(0, 100).map((c) => ({ regola: c.regola, testo: c.testo, nota: c.nota })) } : {}),
  }
}
/** Quante voci si elencano per ogni controllo: le altre si contano. */
const MAX_POSTI = 20

/**
 * GLI ATTI DEL LAVORO che hanno un documento in Documenti (verbali dei tempi, ordini di
 * servizio, accertamenti, relazioni al RUP, perizie), ognuno con quel che gli manca
 * perché il documento esca completo: si completa con proponi_cantiere «completa».
 */
export function attiDelLavoro(l: Lavoro) {
  const d = datiContabilita(l)
  const manca = (o: Record<string, unknown>): string[] => Object.entries(o).filter(([, v]) => v === undefined || v === '').map(([k]) => k)
  const corto = (t?: string): string => (t ? (t.length > 300 ? `${t.slice(0, 300)}…` : t) : '')
  return {
    privato: d.privato,
    consegna: d.dataConsegna ?? null,
    sospensioni: d.sospensioni.map((s) => ({
      data: s.dal, ripresa: s.al ?? null, motivo: s.motivo ?? '', parziale: !!s.parziale, lavorazioniSospese: s.lavorazioniSospese ?? '', statoLavori: corto(s.statoLavori), cautele: corto(s.cautele),
      manca: manca({ motivo: s.motivo, statoLavori: s.statoLavori, cautele: s.cautele, ...(s.parziale ? { lavorazioniSospese: s.lavorazioniSospese } : {}) }),
    })),
    proroghe: d.proroghe.map((p) => ({ data: p.data ?? '', giorni: p.giorni, motivo: p.motivo ?? '', concessaCon: p.atto ?? '', dataIstanza: p.dataIstanza ?? '', giorniRichiesti: p.giorniRichiesti ?? null, manca: manca({ motivo: p.motivo, concessaCon: p.atto }) })),
    atti: attiDi(l).liberi.map((a) => ({ tipoAtto: a.tipo, numero: a.numero, data: a.data, oggetto: a.oggetto ?? '', testo: corto(a.testo), manca: manca({ oggetto: a.oggetto, testo: a.testo }) })),
    perizie: l.revisioni.filter((r) => r.tipo === 'perizia').map((r) => ({ revisione: sigla(r.numero), nome: r.nome ?? '', stato: r.stato, motivazione: corto(r.motivazione), attoApprovazione: r.attoApprovazione ?? '', casoArt120: r.casoArt120 ?? '', manca: manca({ motivazione: r.motivazione, ...(d.privato ? {} : { casoArt120: r.casoArt120 }), ...(r.stato === 'chiusa' ? { attoApprovazione: r.attoApprovazione } : {}) }) })),
  }
}
