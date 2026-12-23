/**
 * LE VOCI IN GRUPPO — quello che si fa su più voci insieme, come nei programmi
 * di computo: selezionate col clic (⇧ per un tratto, ⌘/Ctrl una per una), a
 * quelle si assegna una categoria o un nodo WBS, si spostano in blocco, si
 * tolgono, si copiano e si incollano CON LE MISURE (in un'altra revisione, in
 * un altro lavoro: una perizia che riprende voci intere dal computo esecutivo).
 *
 * E l'aggiornamento al prezzario nuovo: un comune chiede di riportare il
 * computo al prezzario regionale dell'anno dopo; gli articoli si abbinano per
 * codice e i prezzi cambiati entrano nello storico di ciascuno.
 *
 * Modulo PURO, come modello.ts: riceve il lavoro e ne restituisce uno nuovo.
 */
import { type MisurazioneRiga } from '../compositore/misurazioni'
import {
  type Articolo, type Lavoro, type Prezzario, type Revisione, type StrutturaRevisione, type Voce,
  conRevisioneAperta, misurata, modificaArticolo, nuovoId, registraPrezzario, revisione, risolviRichiami, strutturaDi,
} from './modello'

const copia = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
/** Il codice come si confronta: senza spazi, maiuscole e minuscole uguali. */
export const chiaveCodice = (c: string | undefined): string => String(c ?? '').replace(/\s+/g, '').toUpperCase()

/* ── Categoria, WBS, posizione: su tante voci in un gesto ───────────────── */

/**
 * Categoria e/o WBS a più voci. `undefined` lascia com'è, `null` o '' toglie.
 * La categoria è il percorso «Super · Categoria · Sub» (CAT_SEP), la WBS il codice del nodo.
 */
export function assegnaStruttura(l: Lavoro, revId: string, ids: string[], patch: { categoria?: string | null; wbs?: string | null }): Lavoro {
  const sel = new Set(ids)
  return conRevisioneAperta(l, revId, (r) => ({
    ...r,
    voci: r.voci.map((v) => {
      if (!sel.has(v.id)) return v
      const { categoria: c0, wbs: w0, ...resto } = v
      const c = patch.categoria === undefined ? c0 : patch.categoria || undefined
      const w = patch.wbs === undefined ? w0 : patch.wbs || undefined
      return { ...resto, ...(c ? { categoria: c } : {}), ...(w ? { wbs: w } : {}) }
    }),
  }))
}

/** Sposta le voci scelte, in blocco e nel loro ordine, prima di una voce (null = in fondo). */
export function spostaVoci(l: Lavoro, revId: string, ids: string[], primaDi: string | null): Lavoro {
  const sel = new Set(ids)
  return conRevisioneAperta(l, revId, (r) => {
    const blocco = r.voci.filter((v) => sel.has(v.id))
    if (!blocco.length) return r
    // se la voce di arrivo è fra quelle spostate, si va alla prima dopo che non lo è
    let dest = primaDi
    if (dest && sel.has(dest)) {
      const i = r.voci.findIndex((v) => v.id === dest)
      dest = r.voci.slice(i).find((v) => !sel.has(v.id))?.id ?? null
    }
    const resto = r.voci.filter((v) => !sel.has(v.id))
    const i = dest ? resto.findIndex((v) => v.id === dest) : -1
    return { ...r, voci: i < 0 ? [...resto, ...blocco] : [...resto.slice(0, i), ...blocco, ...resto.slice(i)] }
  })
}

/** Su (−1) o giù (+1) di un posto: ogni voce scelta scavalca la vicina non scelta, come nei fogli di calcolo. */
export function spostaVociDi(l: Lavoro, revId: string, ids: string[], delta: -1 | 1): Lavoro {
  const sel = new Set(ids)
  return conRevisioneAperta(l, revId, (r) => {
    const v = [...r.voci]
    if (delta < 0) { for (let i = 1; i < v.length; i++) if (sel.has(v[i].id) && !sel.has(v[i - 1].id)) [v[i - 1], v[i]] = [v[i], v[i - 1]] }
    else { for (let i = v.length - 2; i >= 0; i--) if (sel.has(v[i].id) && !sel.has(v[i + 1].id)) [v[i], v[i + 1]] = [v[i + 1], v[i]] }
    return { ...r, voci: v }
  })
}

/** Toglie più voci; gli articoli restano nell'elenco prezzi. Stesse regole di eliminaVoce. */
export function eliminaVoci(l: Lavoro, revId: string, ids: string[]): Lavoro {
  const sel = new Set(ids)
  const r0 = revisione(l, revId)
  const chiamanti = r0.voci.filter((v) => !sel.has(v.id) && v.misure.some((m) => m.vediVoce && sel.has(m.vediVoce)))
  if (chiamanti.length) throw new Error(`${chiamanti.length === 1 ? 'Una voce rimasta richiama' : `${chiamanti.length} voci rimaste richiamano`} («vedi voce») quelle da togliere: prima si tolgono i richiami`)
  if (r0.tipo === 'perizia') {
    const sal = l.avanzamenti.find((a) => a.stato === 'emesso' && a.righe.some((x) => sel.has(x.voce) && misurata(x)))
    if (sal) throw new Error(`Fra le voci scelte ce n'è di già contabilizzate nel SAL n. ${sal.n}: in perizia se ne cambia la quantità, non si tolgono`)
  }
  return conRevisioneAperta(l, revId, (r) => ({ ...r, voci: r.voci.filter((v) => !sel.has(v.id)) }))
}

/* ── Copia e incolla di voci intere, con le misure ──────────────────────── */

export interface VoceCopiata {
  /** L'id della voce di partenza: serve a riallacciare i «vedi voce» fra voci copiate insieme. */
  idOrig: string
  articolo: Omit<Articolo, 'id'>
  voce: Omit<Voce, 'id' | 'articolo'>
}

/** Gli appunti delle voci: si tengono fuori dal lavoro, così si incollano anche in un altro. */
export interface AppuntiVoci {
  tipo: 'quadra/voci'
  v: 1
  /** Da dove vengono, in chiaro («rev.02 Esecutivo»). */
  da: string
  voci: VoceCopiata[]
  /** Le descrizioni dei nodi WBS usati. */
  wbsNodi?: Record<string, string>
  /** I prezzari da cui vengono gli articoli (per l'elenco del lavoro che li riceve). */
  prezzari?: Prezzario[]
  /** Copiando un computo INTERO: anche i rami vuoti e l'ordine delle categorie. */
  struttura?: Pick<StrutturaRevisione, 'dichiarate' | 'ordineLivelli'>
}

export const sonoAppuntiVoci = (x: unknown): x is AppuntiVoci =>
  !!x && typeof x === 'object' && (x as AppuntiVoci).tipo === 'quadra/voci' && Array.isArray((x as AppuntiVoci).voci)

/** Copia le voci scelte (nell'ordine del computo) con articolo, misure, categoria e WBS. Anche da una revisione chiusa. */
export function copiaVoci(l: Lavoro, revId: string, ids: string[], da = '', o: { struttura?: boolean } = {}): AppuntiVoci {
  const r = revisione(l, revId)
  const sel = new Set(ids)
  const art = new Map(r.articoli.map((a) => [a.id, a]))
  const voci: VoceCopiata[] = []
  for (const v of r.voci) {
    if (!sel.has(v.id)) continue
    const a = art.get(v.articolo); if (!a) continue
    const { id: _a, ...articolo } = a
    const { id: _v, articolo: _x, ...voce } = v
    voci.push({ idOrig: v.id, articolo: copia(articolo), voce: copia(voce) })
  }
  const nodi = strutturaDi(r).wbsNodi
  const wbsNodi: Record<string, string> = {}
  for (const x of voci) {
    // il nodo e i suoi padri (01 › 01.02 › 01.02.03): la descrizione di ognuno
    const parti = (x.voce.wbs || '').split('.')
    parti.forEach((_, i) => { const k = parti.slice(0, i + 1).join('.'); if (k && nodi[k]) wbsNodi[k] = nodi[k] })
  }
  const usati = new Set(voci.map((x) => x.articolo.prezzario).filter(Boolean))
  const prezzari = l.prezzari.filter((p) => usati.has(p.id))
  const st = strutturaDi(r)
  const struttura = o.struttura && (st.dichiarate.length || st.ordineLivelli?.length) ? { dichiarate: st.dichiarate, ...(st.ordineLivelli ? { ordineLivelli: st.ordineLivelli } : {}) } : null
  return { tipo: 'quadra/voci', v: 1, da, voci, ...(Object.keys(wbsNodi).length ? { wbsNodi } : {}), ...(prezzari.length ? { prezzari: copia(prezzari) } : {}), ...(struttura ? { struttura: copia(struttura) } : {}) }
}

/** Voci trascinate (trascina.ts di Lavoro); nuova: è un articolo, la voce nasce con una riga di misura vuota. */
export interface VociTrascinate extends AppuntiVoci { nuova?: boolean }

/** Un articolo (del pannello prezzi) come voce da trascinare: nasce con una riga di misura vuota. */
export function appuntiDaArticolo(a: Omit<Articolo, 'id'>, da: string, prezzario?: Prezzario): VociTrascinate {
  return {
    tipo: 'quadra/voci', v: 1, da, nuova: true,
    voci: [{ idOrig: 'nuova', articolo: copia(a), voce: { misure: [{ descrizione: '', quantita: 0 }] } }],
    ...(prezzario ? { prezzari: [copia(prezzario)] } : {}),
  }
}

/** La riga su cui si lascia una voce trascinata: una voce (la sua testa o una sua misura), o la testata di un ramo. */
export interface RigaDiArrivo { voce?: string; testa: boolean; metaAlta: boolean; primaDelRamo?: string }

/**
 * Dove cade una voce trascinata, come «prima di» (null: in fondo): prima della voce
 * sotto il puntatore (metà alta della sua riga), dopo (metà bassa, o una sua riga di
 * misura), prima della prima voce di un ramo (sulla sua testata), in fondo (fuori dalle righe).
 */
export function posizioneDiArrivo(r: Revisione, riga: RigaDiArrivo | null): string | null {
  if (!riga) return null
  if (riga.primaDelRamo) return riga.primaDelRamo
  if (!riga.voce) return null
  if (riga.testa && riga.metaAlta) return riga.voce
  const i = r.voci.findIndex((v) => v.id === riga.voce)
  return i < 0 ? null : r.voci[i + 1]?.id ?? null
}

/**
 * Incolla voci copiate in una revisione aperta (computo o perizia), dopo una
 * voce data o in fondo. Gli articoli si abbinano all'elenco che c'è, per codice
 * e unità: se c'è già, la voce usa QUELLO (il suo prezzo: un elenco prezzi ha un
 * prezzo per codice); se non c'è, entra. In perizia un articolo che il contratto
 * non ha è un nuovo prezzo (NP), con il codice da cui nasce. Le misure arrivano
 * come sono; un «vedi voce» resta legato solo se è stata copiata anche la voce
 * richiamata (altrimenti la misura tiene il suo numero, senza il richiamo).
 */
export function incollaVoci(l: Lavoro, revId: string, app: AppuntiVoci, o: { dopo?: string | null; primaDi?: string | null } = {}): { lavoro: Lavoro; ids: string[]; articoliNuovi: number; articoliRiusati: number } {
  const ids: string[] = []
  let articoliNuovi = 0, articoliRiusati = 0
  const analisi = new Set((l.analisi || []).map((a) => a.id))
  let lavoro = conRevisioneAperta(l, revId, (r) => {
    const perizia = r.tipo === 'perizia'
    const articoli = [...r.articoli]
    const perChiave = new Map<string, string>()
    for (const a of articoli) if (chiaveCodice(a.codice)) perChiave.set(`${chiaveCodice(a.codice)}|${a.um}`, a.id)
    // le voci senza codice (voci libere) si riconoscono fra loro, nella stessa incollatura
    const libere = new Map<string, string>()
    const nuoveId = new Map(app.voci.map((x) => [x.idOrig, nuovoId('voce')]))
    const nuove: Voce[] = []
    for (const x of app.voci) {
      const cod = chiaveCodice(x.articolo.codice)
      const k = cod ? `${cod}|${x.articolo.um}` : `|${x.articolo.descrizione}|${x.articolo.um}|${x.articolo.prezzo ?? ''}`
      let artId = cod ? perChiave.get(k) : libere.get(k)
      if (artId) articoliRiusati++
      else {
        artId = nuovoId('art')
        const { analisi: an, ...a } = copia(x.articolo)
        const np = perizia && a.origine !== 'np' ? { origine: 'np' as const, ...(a.codice ? { codiceOrig: a.codiceOrig || a.codice } : {}) } : {}
        articoli.push({ ...a, ...(an && analisi.has(an) ? { analisi: an } : {}), ...np, id: artId })
        if (cod) perChiave.set(k, artId); else libere.set(k, artId)
        articoliNuovi++
      }
      const id = nuoveId.get(x.idOrig)!
      const misure: MisurazioneRiga[] = copia(x.voce.misure || []).map((m) => {
        // le partite e il SAL sono del libretto, non del computo
        const { sal: _s, nuovaPartita: _p, vediVoce, ...resto } = m
        const vv = vediVoce ? nuoveId.get(vediVoce) : undefined
        return { ...resto, ...(vv ? { vediVoce: vv } : {}) }
      })
      nuove.push({ ...copia(x.voce), id, articolo: artId, misure })
      ids.push(id)
    }
    // dopo una voce data, o prima (trascinando: dove si lascia), o in fondo
    const p = o.primaDi ? r.voci.findIndex((v) => v.id === o.primaDi) : -1
    const i = p >= 0 ? p - 1 : o.dopo ? r.voci.findIndex((v) => v.id === o.dopo) : -1
    const voci = p < 0 && i < 0 ? [...r.voci, ...nuove] : [...r.voci.slice(0, i + 1), ...nuove, ...r.voci.slice(i + 1)]
    // le descrizioni dei nodi WBS che qui mancano
    const st = strutturaDi(r)
    const mancanti = Object.entries(app.wbsNodi || {}).filter(([k]) => !st.wbsNodi[k])
    const rami = app.struttura?.dichiarate.filter((d) => !st.dichiarate.includes(d)) ?? []
    const struttura = mancanti.length || rami.length || (app.struttura?.ordineLivelli && !st.ordineLivelli)
      ? {
          ...st, wbsNodi: { ...st.wbsNodi, ...Object.fromEntries(mancanti) }, dichiarate: [...st.dichiarate, ...rami],
          ...(st.ordineLivelli ? {} : app.struttura?.ordineLivelli ? { ordineLivelli: copia(app.struttura.ordineLivelli) } : {}),
        }
      : r.struttura
    return risolviRichiami({ ...r, articoli, voci, ...(struttura ? { struttura } : {}) })
  })
  for (const p of app.prezzari || []) lavoro = registraPrezzario(lavoro, p)
  return { lavoro, ids, articoliNuovi, articoliRiusati }
}

/* ── I prezzi al prezzario nuovo ─────────────────────────────────────────── */

/** Una riga di prezzario, nei campi che servono al confronto (PriceRow li ha tutti). */
export interface RigaListino { codice?: string; prezzo?: number; um?: string; desc_short?: string; declaratoria?: string; ru?: number; anno?: string | number }

export interface PrezzoAggiornato {
  articolo: string
  codice: string
  descrizione: string
  um: string
  attuale: number | null
  nuovo: number
  diffPct: number | null
  /** L'unità di misura nel prezzario nuovo, quando è diversa: le quantità vanno ricontrollate. */
  umNuova?: string
  /** La descrizione breve del prezzario nuovo, quando è cambiata. */
  descrizioneNuova?: string
  /** Quella estesa, quando è cambiata (anche da sola: la regione ritocca spesso solo lei). */
  estesaNuova?: string
  /** Prezzo e unità sono quelli di adesso: cambia solo il testo. */
  soloTesto?: true
  /** Incidenza della manodopera nel prezzario nuovo, %. */
  incMdo?: number
  /** Quante voci della revisione lo usano. */
  usi: number
}

export interface ConfrontoListino {
  /** Gli articoli il cui prezzo cambia (o l'unità, o la descrizione). */
  cambiati: PrezzoAggiornato[]
  /** Gli articoli con un codice che il prezzario nuovo non ha: si guardano a mano. */
  mancanti: { articolo: string; codice: string; descrizione: string; usi: number }[]
  /** Quanti hanno già il prezzo del prezzario nuovo. */
  uguali: number
  /** Quali sono, per collegarli al prezzario nuovo; vuoto in perizia, dove restano quelli del contratto. */
  allineati: { articolo: string; incMdo?: number }[]
  /** Quanti non si confrontano: senza codice, NP, analisi, sicurezza scritta a mano. */
  esclusi: number
}

/** Il testo senza le differenze di soli spazi e a capo: non sono una descrizione cambiata. */
const piatto = (t?: string): string => (t || '').replace(/\s+/g, ' ').trim()

/**
 * Confronta l'elenco prezzi di una revisione con un prezzario, per codice. Si
 * confrontano gli articoli presi da un prezzario (o scritti a mano con un
 * codice); restano fuori nuovi prezzi e analisi, che un listino non ha. In una
 * perizia i prezzi di contratto non cambiano: si guardano solo i nuovi prezzi.
 */
export function confrontaListino(r: Revisione, righe: RigaListino[]): ConfrontoListino {
  const per = new Map<string, RigaListino & { prezzo: number }>()
  for (const x of righe) {
    const c = chiaveCodice(x.codice); if (!c || !(Number(x.prezzo) > 0)) continue
    const p = per.get(c)
    if (!p || Number(x.anno ?? 0) > Number(p.anno ?? 0)) per.set(c, { ...x, prezzo: Number(x.prezzo) })
  }
  const usi = new Map<string, number>()
  for (const v of r.voci) usi.set(v.articolo, (usi.get(v.articolo) || 0) + 1)
  const out: ConfrontoListino = { cambiati: [], mancanti: [], uguali: 0, allineati: [], esclusi: 0 }
  for (const a of r.articoli) {
    const conta = usi.get(a.id) || 0
    const confrontabile = !!chiaveCodice(a.codice) && a.origine !== 'np' && a.origine !== 'analisi' && r.tipo !== 'contratto'
    if (!confrontabile) { out.esclusi++; continue }
    const n = per.get(chiaveCodice(a.codice))
    if (!n) { out.mancanti.push({ articolo: a.id, codice: a.codice, descrizione: a.descrizione, usi: conta }); continue }
    const breve = (n.desc_short || n.declaratoria || '').trim()
    const estesa = (n.declaratoria || '').trim()
    const umN = (n.um || '').trim()
    const cambiaPrezzo = a.prezzo == null || Math.abs(a.prezzo - n.prezzo) >= 0.005
    const cambiaUm = !!umN && umN.toLowerCase() !== (a.um || '').trim().toLowerCase()
    const cambiaDescr = !!breve && piatto(breve) !== piatto(a.descrizione)
    // se il prezzario non dà l'estesa, quella di adesso resta, salvo che cambi la breve: sarebbe il testo di prima
    const estesaN = estesa || breve
    const cambiaEstesa = (!!estesa || cambiaDescr) && piatto(estesaN) !== piatto(a.estesa || a.descrizione)
    if (!cambiaPrezzo && !cambiaUm && !cambiaDescr && !cambiaEstesa) {
      out.uguali++
      if (r.tipo !== 'perizia') out.allineati.push({ articolo: a.id, ...(n.ru ? { incMdo: n.ru } : {}) })
      continue
    }
    out.cambiati.push({
      articolo: a.id, codice: a.codice, descrizione: a.descrizione, um: a.um, attuale: a.prezzo, nuovo: n.prezzo,
      diffPct: a.prezzo ? Math.round((n.prezzo / a.prezzo - 1) * 10000) / 100 : null, usi: conta,
      ...(cambiaUm ? { umNuova: umN } : {}),
      ...(cambiaDescr ? { descrizioneNuova: breve } : {}),
      ...(cambiaEstesa ? { estesaNuova: estesaN } : {}),
      ...(!cambiaPrezzo && !cambiaUm ? { soloTesto: true as const } : {}),
      ...(n.ru ? { incMdo: n.ru } : {}),
    })
  }
  return out
}

/**
 * Porta gli articoli scelti al prezzario nuovo: il prezzo (nello storico, con la
 * nota), l'incidenza della manodopera, il prezzario di provenienza, l'unità di
 * misura dove è cambiata; con `descrizioni` anche il testo, breve ed esteso.
 * Gli `allineati` (confrontaListino) hanno già quel prezzo: si collegano solo al
 * prezzario nuovo, così il lavoro non resta metà a un anno e metà all'altro.
 */
export function aggiornaAlListino(l: Lavoro, revId: string, scelte: PrezzoAggiornato[], o: { nota: string; prezzario?: Prezzario; descrizioni?: boolean; allineati?: ConfrontoListino['allineati'] }): Lavoro {
  let x = o.prezzario ? registraPrezzario(l, o.prezzario) : l
  for (const c of scelte) {
    x = modificaArticolo(x, revId, c.articolo, {
      prezzo: c.nuovo,
      ...(c.incMdo ? { incMdo: c.incMdo } : {}),
      ...(o.prezzario ? { prezzario: o.prezzario.id, origine: 'prezzario' as const } : {}),
      ...(c.umNuova ? { um: c.umNuova } : {}),
      ...(o.descrizioni && c.descrizioneNuova ? { descrizione: c.descrizioneNuova } : {}),
      ...(o.descrizioni && c.estesaNuova ? { estesa: c.estesaNuova } : {}),
    }, o.nota)
  }
  if (o.prezzario) for (const c of o.allineati ?? []) {
    x = modificaArticolo(x, revId, c.articolo, { prezzario: o.prezzario.id, origine: 'prezzario', ...(c.incMdo ? { incMdo: c.incMdo } : {}) })
  }
  return x
}
