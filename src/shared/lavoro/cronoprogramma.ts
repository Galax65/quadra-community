/**
 * IL CRONOPROGRAMMA DAL COMPUTO — le fasi del lavoro, quanto durano, quando
 * cominciano e finiscono, e quanta gente c'è in cantiere.
 *
 * Il calcolo è quello del foglio «Cronoprogramma, uomini-giorno e costi» che si
 * usava per il PSC, con gli importi che arrivano dal computo invece che a mano:
 *  - le FASI sono i gruppi del computo (categorie o WBS, al livello scelto; un
 *    gruppo si può dividere nei suoi sottogruppi, uno per uno: `dettaglio`), più
 *    le fasi libere scritte a mano (allestimento, collaudi…);
 *  - la DURATA in giorni lavorativi è il costo della manodopera della fase diviso
 *    il costo di una giornata della squadra:
 *        importo × incidenza manodopera ÷ (costo orario × ore al giorno × addetti)
 *    arrotondata per eccesso, almeno un giorno; si può sempre imporre a mano.
 *    L'incidenza viene dalle voci del computo; il costo orario, se non è scritto,
 *    è la media degli operai delle analisi, dell'elenco prezzi o dei prezzari del
 *    lavoro (stimaCostoOrario);
 *  - ogni fase comincia il giorno lavorativo dopo la fine di quella che la
 *    precede (la precedente nell'elenco, se non è detto altro), più uno
 *    sfasamento in giorni lavorativi (anche negativo: le fasi si sovrappongono);
 *  - i giorni lavorativi saltano le domeniche, i sabati (se non si lavora), le
 *    feste nazionali e le chiusure del cantiere scritte a mano.
 * Ne escono la fine dei lavori, la durata in giorni naturali e consecutivi (il
 * tempo utile del contratto), gli uomini-giorno, il massimo di addetti presenti
 * insieme e se serve la notifica preliminare (art. 99 D.Lgs. 81/2008).
 *
 * PURO: niente DOM, niente finestra. Le date si scrivono gg/mm/aaaa (come negli
 * atti) e si calcolano in ISO (date-it.ts).
 */
import { addDaysISO, isoToIt, itToISO, giorniTra } from '../date-it'
import { importoQta } from '../importo'
import { ordinaVoci, titoliGruppo } from '../ordine-computo'
import { diSicurezza, prezzoVoce, quantitaVoce, strutturaDi, type Lavoro, type Revisione } from './modello'
import { analisiDi } from './analisi'

/* ── Il modello ───────────────────────────────────────────────────────── */

export interface FaseCrono {
  id: string
  /** Il gruppo del computo da cui la fase prende importo e manodopera; assente = fase libera. */
  gruppo?: string
  /** Il nome: per le fasi libere; per quelle del computo, se si vuole diverso dal gruppo. */
  titolo?: string
  /** Chi la esegue (affidataria, impiantista…): conta per la notifica preliminare. */
  impresa?: string
  /** Addetti della squadra. */
  squadra?: number | null
  /** Incidenza della manodopera in %, se si vuole diversa da quella del computo. */
  incidenza?: number | null
  /** Giorni lavorativi imposti: vincono sul calcolo. Obbligatori per una fase libera. */
  durataImposta?: number | null
  /** Dopo quale fase comincia: assente = la precedente nell'elenco; '' = dall'inizio dei lavori. */
  dopo?: string
  /** Giorni lavorativi di sfasamento rispetto alla fine della fase precedente (anche negativi). */
  sfasamento?: number | null
}

export interface ChiusuraCantiere { data: string; descrizione?: string }

export interface Cronoprogramma {
  /** Da quale revisione si leggono le LAVORAZIONI (fasi, importi, uomini-giorno); assente = revisioneCrono. */
  revisione?: string
  /**
   * Da quale revisione si leggono i COSTI DELLA SICUREZZA del PSC; assente =
   * revisioneCosti. Il coordinatore ha spesso due computi: quello dei lavori del
   * progettista (anche da XPWE) e il suo dei soli costi della sicurezza.
   */
  revisioneCosti?: string
  /** Le fasi dalle categorie o dalla WBS del computo. */
  raggruppa: 'categorie' | 'wbs'
  /** A quale livello: 1 = il primo (supercategorie, o i nodi WBS di primo livello). */
  livello: number
  /** I gruppi divisi nei loro sottogruppi (le chiavi «A › B»): fasi più fini dove servono. */
  dettaglio?: string[]
  /** Data presunta di inizio dei lavori, gg/mm/aaaa; vuota = si conta in giorni dall'inizio. */
  inizio?: string
  oreGiorno: number
  /** Costo orario medio della manodopera (€/h) scritto a mano: vince sulla stima. */
  costoOrario?: number | null
  /** La stima dai prezzari del lavoro (si leggono a parte, non sono nel file): costoOrarioCrono. */
  costoOrarioPrezzario?: StimaCostoOrario | null
  /** Si lavora anche il sabato. */
  sabato?: boolean
  /** Giorni di chiusura del cantiere oltre alle feste nazionali (patrono, ferie…). */
  chiusure: ChiusuraCantiere[]
  /** Addetti di una squadra, quando la fase non lo dice. */
  squadraTipo: number
  /**
   * Giorni di andamento stagionale sfavorevole all'anno: allungano le durate
   * calcolate del rapporto con i giorni lavorativi dell'anno (1 + sfavorevoli ÷ lavorativi).
   */
  giorniSfavorevoli?: number | null
  /** Imprese esecutrici previste, anche non contemporanee, se più di quelle scritte nelle fasi. */
  imprese?: number | null
  /** Metodo A degli uomini-giorno: importo dei lavori per tipologia di opere (psc.ts). */
  tipologie?: Record<string, number>
  /** La voce dell'All. XV 4.1.1 scelta a mano, per codice dell'articolo di sicurezza (psc.ts). */
  classiXV?: Record<string, string>
  fasi: FaseCrono[]
}

export const nuovoCronoprogramma = (): Cronoprogramma =>
  ({ raggruppa: 'categorie', livello: 1, oreGiorno: 8, chiusure: [], squadraTipo: 4, fasi: [] })

/** Il cronoprogramma del lavoro, con i valori di base dove mancano. */
export function cronoDi(l: Lavoro): Cronoprogramma {
  const c = l.cronoprogramma
  return { ...nuovoCronoprogramma(), ...(c ? JSON.parse(JSON.stringify(c)) as Cronoprogramma : {}) }
}

/** Un lavoro con il cronoprogramma cambiato (nuovo oggetto: il resto resta com'è). */
export function impostaCrono(l: Lavoro, c: Partial<Cronoprogramma>): Lavoro {
  return { ...l, cronoprogramma: { ...cronoDi(l), ...c } }
}

/** Quante voci di lavorazioni e quante di sicurezza ha una revisione. */
export function contenutoRevisione(r: Revisione): { lavorazioni: number; sicurezza: number } {
  const art = new Map(r.articoli.map((a) => [a.id, a]))
  let s = 0
  for (const v of r.voci) { const a = art.get(v.articolo); if (a && diSicurezza(v, a)) s++ }
  return { lavorazioni: r.voci.length - s, sicurezza: s }
}

/**
 * La revisione da cui il cronoprogramma legge le lavorazioni: quella scelta, o
 * l'ultima fuori dal contratto che ha lavorazioni (un computo dei soli costi
 * della sicurezza non fa fasi), o in mancanza l'ultima.
 */
export function revisioneCrono(l: Lavoro, c: Cronoprogramma = cronoDi(l)): Revisione | null {
  const scelta = c.revisione ? l.revisioni.find((r) => r.id === c.revisione) : undefined
  if (scelta) return scelta
  const ord = [...l.revisioni].sort((a, b) => a.ordine - b.ordine)
  const fuori = ord.filter((r) => r.tipo !== 'contratto')
  return [...fuori].reverse().find((r) => contenutoRevisione(r).lavorazioni > 0) ?? fuori.at(-1) ?? ord.at(-1) ?? null
}

/**
 * La revisione da cui il PSC legge i costi della sicurezza: quella scelta; o
 * un computo dei SOLI costi della sicurezza più recente delle lavorazioni (il
 * computo del coordinatore); o le lavorazioni stesse, se hanno voci di
 * sicurezza; o l'ultima che ne ha.
 */
export function revisioneCosti(l: Lavoro, c: Cronoprogramma = cronoDi(l)): Revisione | null {
  const scelta = c.revisioneCosti ? l.revisioni.find((r) => r.id === c.revisioneCosti) : undefined
  if (scelta) return scelta
  const lav = revisioneCrono(l, c)
  const fuori = [...l.revisioni].sort((a, b) => a.ordine - b.ordine).filter((r) => r.tipo !== 'contratto')
  const soloSicurezza = [...fuori].reverse().find((r) => { const x = contenutoRevisione(r); return x.sicurezza > 0 && x.lavorazioni === 0 })
  if (soloSicurezza && (!lav || soloSicurezza.ordine > lav.ordine || contenutoRevisione(lav).sicurezza === 0)) return soloSicurezza
  if (lav && contenutoRevisione(lav).sicurezza > 0) return lav
  return [...fuori].reverse().find((r) => contenutoRevisione(r).sicurezza > 0) ?? lav
}

/**
 * IL LAVORO COME LO VEDE UNA FASE di progetto, per il cronoprogramma e il PSC: solo i
 * computi del livello di `riferimento` (il computo della fase). I due computi del
 * coordinatore (lavorazioni e soli costi) si scelgono fra quelli.
 *
 * Il cronoprogramma nel lavoro è uno solo: se legge le lavorazioni di un'altra fase le sue
 * date non sono di questa, e non si stampano come se lo fossero (`altraFase`): le fasi
 * restano con l'importo, senza durata.
 */
export function cronoDellaFase(l: Lavoro, riferimento: Revisione): { l: Lavoro; altraFase: boolean } {
  const c = cronoDi(l)
  const revisioni = l.revisioni.filter((r) => r.tipo === riferimento.tipo && r.fase === riferimento.fase)
  const sua = (id?: string): string | undefined => (id && revisioni.some((r) => r.id === id) ? id : undefined)
  const legge = revisioneCrono(l, c)
  const altraFase = !!legge && !revisioni.some((r) => r.id === legge.id)
  const { revisione: _r, revisioneCosti: _c, ...resto } = c
  const lavori = contenutoRevisione(riferimento).lavorazioni > 0 ? riferimento.id : sua(c.revisione)
  const costi = sua(c.revisioneCosti)
  const suo: Cronoprogramma = { ...resto, ...(lavori ? { revisione: lavori } : {}), ...(costi ? { revisioneCosti: costi } : {}) }
  if (altraFase) {
    suo.fasi = []
    for (const k of ['inizio', 'costoOrario', 'costoOrarioPrezzario', 'imprese', 'tipologie'] as const) delete suo[k]
  }
  return { l: { ...l, revisioni, cronoprogramma: suo }, altraFase }
}

/** Lo stesso cronoprogramma senza i tempi: le fasi e gli importi restano, durate, date e addetti no. */
export const senzaTempi = (e: EsitoCrono): EsitoCrono => ({
  righe: e.righe.map(({ inizio: _i, fine: _f, avviso: _a, ...r }) => ({ ...r, durata: null, durataCalcolata: null, da: null, a: null, uominiGiorno: 0 })),
  gruppi: e.gruppi, importoTotale: e.importoTotale, mdoTotale: e.mdoTotale,
  giorniLavorativi: 0, inizio: undefined, fine: undefined, giorniNaturali: null,
  uominiGiorno: 0, uominiGiornoComputo: null, maxAddetti: 0, imprese: [], notifica: { serve: false, perche: '' }, coefficiente: 1,
})
export const CRONO_DI_ALTRA_FASE = 'il cronoprogramma del lavoro è collegato al computo di un\'altra fase: date, durate e uomini-giorno non sono di questa'

/* ── I gruppi del computo ─────────────────────────────────────────────── */

export interface GruppoComputo {
  /** «Opere edili › Murature»: il percorso fino al livello scelto (o più giù, se il gruppo è diviso). */
  chiave: string
  titolo: string
  /** Il livello del gruppo (1 = il primo). */
  livello: number
  /** In quanti sottogruppi si può dividere (0 = è già l'ultimo livello). */
  sotto: number
  /** Il gruppo da cui viene, se è nato dividendone uno. */
  padre?: string
  importo: number
  /** Costo della manodopera delle voci che la dichiarano. */
  mdo: number
  /** Importo delle sole voci con la % di manodopera: la base dell'incidenza. */
  importoConMdo: number
}

export const SEP_GRUPPO = ' › '
const r2 = (n: number): number => Math.round(n * 100) / 100

/**
 * Importi e manodopera per gruppo, nell'ordine del computo; senza le voci di
 * sicurezza. I gruppi in `dettaglio` si dividono nei loro sottogruppi.
 */
export function gruppiComputo(r: Revisione, raggruppa: Cronoprogramma['raggruppa'], livello: number, dettaglio: readonly string[] = []): GruppoComputo[] {
  const divisi = new Set(dettaglio)
  const figli = new Map<string, Set<string>>()
  const st = strutturaDi(r)
  const art = new Map(r.articoli.map((a) => [a.id, a]))
  const per = new Map(r.voci.map((v) => [v.id, v]))
  const ordinate = ordinaVoci(r.voci.map((v) => v.id), raggruppa, {
    ordine: r.voci.map((v) => v.id),
    categoria: Object.fromEntries(r.voci.map((v) => [v.id, v.categoria || ''])),
    wbs: Object.fromEntries(r.voci.map((v) => [v.id, v.wbs || ''])),
    ordineLivelli: st.ordineLivelli,
  })
  const mappa = new Map<string, GruppoComputo>()
  for (const id of ordinate) {
    const v = per.get(id)!; const a = art.get(v.articolo)
    // i costi della sicurezza non sono una lavorazione: vanno nel riepilogo per il PSC (psc.ts)
    if (!a || diSicurezza(v, a)) continue
    const tutto = titoliGruppo(raggruppa, v.categoria, v.wbs, st.wbsNodi)
    // si scende di un livello finché il gruppo è fra quelli divisi
    let d = Math.max(1, livello)
    while (d < tutto.length && divisi.has(tutto.slice(0, d).join(SEP_GRUPPO))) d++
    const percorso = tutto.slice(0, d)
    const chiave = percorso.length ? percorso.join(SEP_GRUPPO) : (raggruppa === 'wbs' ? '(senza WBS)' : '(senza categoria)')
    if (tutto.length > percorso.length && percorso.length) {
      const f = figli.get(chiave) ?? new Set<string>(); f.add(tutto[percorso.length]); figli.set(chiave, f)
    }
    const importo = importoQta(quantitaVoce(v), prezzoVoce(r, v, a), a.um)
    const g = mappa.get(chiave) ?? { chiave, titolo: percorso.at(-1) ?? chiave, livello: Math.max(1, percorso.length), sotto: 0, ...(percorso.length > Math.max(1, livello) ? { padre: percorso.slice(0, -1).join(SEP_GRUPPO) } : {}), importo: 0, mdo: 0, importoConMdo: 0 }
    g.importo += importo
    // voce per voce al centesimo, come il quadro dell'incidenza della manodopera: la somma delle fasi è il suo totale
    if (a.incMdo != null && a.incMdo > 0) { g.mdo += r2(importo * a.incMdo / 100); g.importoConMdo += importo }
    mappa.set(chiave, g)
  }
  return [...mappa.values()].map((g) => ({ ...g, sotto: figli.get(g.chiave)?.size ?? 0, importo: r2(g.importo), mdo: r2(g.mdo), importoConMdo: r2(g.importoConMdo) }))
}

/** I gruppi del cronoprogramma: come dice il cronoprogramma, dalla sua revisione. */
export const gruppiCrono = (r: Revisione, c: Cronoprogramma): GruppoComputo[] => gruppiComputo(r, c.raggruppa, c.livello, c.dettaglio)

/* ── Il costo orario della manodopera ─────────────────────────────────── */

/** Il costo orario stimato: il valore, da dove viene, e gli operai mediati. */
export interface StimaCostoOrario { valore: number; fonte: string; voci: string[] }
/** Una riga di prezzo qualunque: articolo, riga di analisi, riga di prezzario. */
export interface RigaPrezzoOrario { codice?: string; descrizione: string; um: string; prezzo: number | null | undefined }

/**
 * Un operaio a ora: unità di misura oraria, «operaio» (o manodopera) nella
 * descrizione, e non un nolo «con operatore». Il prezzo deve essere plausibile
 * per un'ora di lavoro (fra 10 e 150 €).
 */
export function eOperaioOrario(x: RigaPrezzoOrario): boolean {
  const um = (x.um || '').toLowerCase().replace(/[\s.]/g, '')
  const d = (x.descrizione || '').toLowerCase()
  return /^(h|ora|ore|or)$/.test(um) && /operai[oa]|manodopera|mano d['’]opera/.test(d)
    && !/nolo|noleggio|autist|mezzo|macchin|escavat|autocarr|autogru|\bgru\b|pala|rullo/.test(d)
    && x.prezzo != null && x.prezzo >= 10 && x.prezzo <= 150
}

/** La media degli operai fra le righe (una volta ciascuno), o null se non ce n'è. */
export function costoOrarioDa(righe: readonly RigaPrezzoOrario[], fonte: string): StimaCostoOrario | null {
  const visti = new Map<string, RigaPrezzoOrario>()
  for (const x of righe) if (eOperaioOrario(x)) visti.set(x.codice || `${x.descrizione}|${x.prezzo}`, x)
  const ok = [...visti.values()]
  if (!ok.length) return null
  return { valore: r2(ok.reduce((s, x) => s + (x.prezzo as number), 0) / ok.length), fonte, voci: ok.map((x) => [x.codice, x.descrizione].filter(Boolean).join(' ')) }
}

/**
 * Il costo orario dal lavoro stesso, senza leggere i prezzari: la manodopera
 * delle analisi prezzi, poi gli operai dell'elenco prezzi delle revisioni.
 */
export function stimaCostoOrario(l: Lavoro): StimaCostoOrario | null {
  const analisi = analisiDi(l).flatMap((a) => (a.righe || []).filter((x) => x.tipo === 'manodopera')
    .map((x) => ({ descrizione: /operai|manodopera/i.test(x.descrizione) ? x.descrizione : `operaio ${x.descrizione}`, um: x.um || 'h', prezzo: x.prezzoUnitario, ...(x.fonte?.codice ? { codice: x.fonte.codice } : {}) })))
  return costoOrarioDa(analisi, 'dalle analisi prezzi del lavoro')
    ?? costoOrarioDa(l.revisioni.flatMap((r) => r.articoli.map((a) => ({ codice: a.codice, descrizione: a.descrizione, um: a.um, prezzo: a.prezzo }))), 'dall\'elenco prezzi del lavoro')
}

/** Il costo orario che il calcolo usa: quello scritto, se no la stima (dal lavoro, poi dai prezzari). */
export function costoOrarioCrono(l: Lavoro, c: Cronoprogramma = cronoDi(l)): { valore: number | null; scritto: boolean; stima: StimaCostoOrario | null } {
  const stima = stimaCostoOrario(l) ?? c.costoOrarioPrezzario ?? null
  if (c.costoOrario && c.costoOrario > 0) return { valore: c.costoOrario, scritto: true, stima }
  return { valore: stima?.valore ?? null, scritto: false, stima }
}

/* ── Il calendario ────────────────────────────────────────────────────── */

/** Pasqua (gregoriana), in ISO: serve il lunedì dell'Angelo. */
export function pasquaISO(anno: number): string {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mese = Math.floor((h + l - 7 * m + 114) / 31), giorno = ((h + l - 7 * m + 114) % 31) + 1
  return `${anno}-${String(mese).padStart(2, '0')}-${String(giorno).padStart(2, '0')}`
}

/** Le feste nazionali di un anno, in ISO, con il nome. San Francesco (4 ottobre) è festa dal 2026. */
export function festeNazionali(anno: number): { data: string; nome: string }[] {
  const d = (mm: number, gg: number): string => `${anno}-${String(mm).padStart(2, '0')}-${String(gg).padStart(2, '0')}`
  return [
    { data: d(1, 1), nome: 'Capodanno' }, { data: d(1, 6), nome: 'Epifania' },
    { data: addDaysISO(pasquaISO(anno), 1), nome: 'Lunedì dell\'Angelo' },
    { data: d(4, 25), nome: 'Festa della Liberazione' }, { data: d(5, 1), nome: 'Festa del lavoro' },
    { data: d(6, 2), nome: 'Festa della Repubblica' }, { data: d(8, 15), nome: 'Assunzione' },
    ...(anno >= 2026 ? [{ data: d(10, 4), nome: 'San Francesco d\'Assisi' }] : []),
    { data: d(11, 1), nome: 'Ognissanti' }, { data: d(12, 8), nome: 'Immacolata Concezione' },
    { data: d(12, 25), nome: 'Natale' }, { data: d(12, 26), nome: 'Santo Stefano' },
  ]
}

/** Il giorno della settimana di una data ISO: 0 domenica … 6 sabato. */
const giornoSett = (iso: string): number => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay() }

/**
 * I giorni lavorativi a partire da una data: il primo è la data stessa se è
 * lavorativa, altrimenti il primo lavorativo dopo. Restituisce una funzione
 * indice → data ISO, che allunga il calendario quando serve.
 */
export function calendarioLavorativo(inizioISO: string, c: Pick<Cronoprogramma, 'sabato' | 'chiusure'>): (indice: number) => string {
  const chiuse = new Set(c.chiusure.map((x) => itToISO(x.data)).filter((x): x is string => !!x))
  const feste = new Map<number, Set<string>>()
  const festa = (iso: string): boolean => {
    const anno = Number(iso.slice(0, 4))
    if (!feste.has(anno)) feste.set(anno, new Set(festeNazionali(anno).map((f) => f.data)))
    return feste.get(anno)!.has(iso)
  }
  const lavora = (iso: string): boolean => {
    const g = giornoSett(iso)
    return g !== 0 && (g !== 6 || !!c.sabato) && !festa(iso) && !chiuse.has(iso)
  }
  const giorni: string[] = []
  let cur = inizioISO
  return (indice: number): string => {
    const i = Math.max(0, indice)
    while (giorni.length <= i) {
      while (!lavora(cur)) cur = addDaysISO(cur, 1)
      giorni.push(cur); cur = addDaysISO(cur, 1)
    }
    return giorni[i]
  }
}

/** «14/08/2026 ferie» per riga → le chiusure; le righe senza una data valida si scartano (e lo dice). */
export function leggiChiusure(testo: string): { chiusure: ChiusuraCantiere[]; scartate: number } {
  const chiusure: ChiusuraCantiere[] = []
  let scartate = 0
  for (const riga of String(testo).split('\n').map((s) => s.trim()).filter(Boolean)) {
    const m = /^(\d{1,2}\/\d{1,2}\/\d{4})\s*[-–:]?\s*(.*)$/.exec(riga)
    if (m && itToISO(m[1])) chiusure.push({ data: m[1], ...(m[2] ? { descrizione: m[2] } : {}) })
    else scartate++
  }
  return { chiusure, scartate }
}

/** I giorni lavorativi di un anno, con il calendario del cantiere. */
export function giorniLavorativiAnno(anno: number, c: Pick<Cronoprogramma, 'sabato' | 'chiusure'>): number {
  const g = calendarioLavorativo(`${anno}-01-01`, c)
  let n = 0
  while (g(n).startsWith(String(anno))) n++
  return n
}

/**
 * 1 + giorni sfavorevoli ÷ giorni lavorativi dell'anno d'inizio (dell'anno in
 * corso, se l'inizio non c'è ancora: cambia di un giorno o due, non di più).
 */
export function coefficienteStagionale(c: Cronoprogramma, annoCorrente = new Date().getFullYear()): number {
  const sf = c.giorniSfavorevoli && c.giorniSfavorevoli > 0 ? c.giorniSfavorevoli : 0
  if (!sf) return 1
  const iso = itToISO(c.inizio)
  const lav = giorniLavorativiAnno(iso ? Number(iso.slice(0, 4)) : annoCorrente, c)
  return lav ? 1 + sf / lav : 1
}

/* ── Il calcolo ───────────────────────────────────────────────────────── */

export interface RigaCrono {
  fase: FaseCrono
  n: number
  titolo: string
  /** La fase legge un gruppo che nel computo non c'è più. */
  orfana: boolean
  /** Il gruppo del computo: livello, sottogruppi in cui si divide, gruppo da cui viene. */
  livello: number
  sotto: number
  padre?: string
  importo: number
  /** Incidenza della manodopera usata, in %; null se non c'è. */
  incidenza: number | null
  mdo: number
  squadra: number
  /** Giorni lavorativi dal calcolo (null se manca il costo orario o la manodopera). */
  durataCalcolata: number | null
  /** Giorni lavorativi adottati: imposti, o calcolati. */
  durata: number | null
  /** Indici dei giorni lavorativi (0 = primo giorno dei lavori). */
  da: number | null
  a: number | null
  /** Le date, se c'è l'inizio dei lavori (gg/mm/aaaa). */
  inizio?: string
  fine?: string
  uominiGiorno: number
  /** Il numero (n) della fase che la precede, o null. */
  dopoN: number | null
  avviso?: string
}

export interface EsitoCrono {
  righe: RigaCrono[]
  /** I gruppi del computo (per scegliere quale fase aggiungere). */
  gruppi: GruppoComputo[]
  importoTotale: number
  mdoTotale: number
  /** Giorni lavorativi dal primo all'ultimo. */
  giorniLavorativi: number
  inizio?: string
  fine?: string
  /** Durata in giorni naturali e consecutivi (dall'inizio alla fine, compresi). */
  giorniNaturali: number | null
  /** Somma di durata × squadra. */
  uominiGiorno: number
  /** Dal costo della manodopera del computo: mdo ÷ (costo orario × ore). */
  uominiGiornoComputo: number | null
  /** Il massimo di addetti presenti nello stesso giorno. */
  maxAddetti: number
  /** La maggiorazione stagionale applicata alle durate calcolate (1 = nessuna). */
  coefficiente: number
  /** Le date dei giorni lavorativi, dal primo all'ultimo (gg/mm/aaaa), se c'è l'inizio: le tacche del Gantt. */
  date?: string[]
  imprese: string[]
  /** Notifica preliminare (art. 99 c. 1 D.Lgs. 81/2008), con il perché. */
  notifica: { serve: boolean; perche: string }
}

/**
 * Le fasi da mostrare: quelle salvate, più i gruppi del computo che non hanno
 * ancora una fase (in coda, nell'ordine del computo). Non modifica niente: la
 * prima volta che si tocca una fase nuova, la pagina la salva.
 */
export function fasiCompletate(c: Cronoprogramma, gruppi: GruppoComputo[]): FaseCrono[] {
  const usati = new Set(c.fasi.map((f) => f.gruppo).filter(Boolean))
  return [...c.fasi, ...gruppi.filter((g) => !usati.has(g.chiave)).map((g): FaseCrono => ({ id: `g:${g.chiave}`, gruppo: g.chiave }))]
}

export function calcolaCrono(c: Cronoprogramma, gruppi: GruppoComputo[]): EsitoCrono {
  const fasi = fasiCompletate(c, gruppi)
  const perChiave = new Map(gruppi.map((g) => [g.chiave, g]))
  const costoGiorno = c.costoOrario && c.costoOrario > 0 ? c.costoOrario * (c.oreGiorno || 8) : null
  const coeff = coefficienteStagionale(c)
  const indice = new Map(fasi.map((f, i) => [f.id, i]))

  const base = fasi.map((f, i) => {
    const g = f.gruppo ? perChiave.get(f.gruppo) : undefined
    const orfana = !!f.gruppo && !g
    const importo = g?.importo ?? 0
    // l'incidenza del computo è sull'importo del gruppo: la manodopera della fase è quella delle
    // sue voci, la stessa del quadro di incidenza e degli atti (una voce senza % non ne aggiunge)
    const incComputo = g && g.importoConMdo > 0 && g.importo > 0 ? (g.mdo / g.importo) * 100 : null
    const incidenza = f.incidenza != null && f.incidenza >= 0 ? f.incidenza : incComputo
    const mdo = incidenza == null ? 0 : f.incidenza == null && g ? g.mdo : r2(importo * incidenza / 100)
    const squadra = Math.max(1, Math.round(f.squadra ?? c.squadraTipo ?? 4))
    const durataCalcolata = costoGiorno && mdo > 0 ? Math.max(1, Math.ceil(mdo / (costoGiorno * squadra) * coeff - 1e-9)) : null
    const durata = f.durataImposta != null && f.durataImposta > 0 ? Math.round(f.durataImposta) : durataCalcolata
    let avviso: string | undefined
    if (orfana) avviso = 'il gruppo non è più nel computo'
    else if (durata == null) avviso = !f.gruppo ? 'scrivi la durata' : !costoGiorno ? 'manca il costo orario della manodopera' : 'manca la % di manodopera: scrivi l\'incidenza o la durata'
    return { fase: f, n: i + 1, titolo: f.titolo || g?.titolo || (f.gruppo ?? 'Fase'), orfana, livello: g?.livello ?? 0, sotto: g?.sotto ?? 0, ...(g?.padre ? { padre: g.padre } : {}), importo, incidenza: incidenza != null ? r2(incidenza) : null, mdo, squadra, durataCalcolata, durata, avviso }
  })

  // le date: ogni fase dopo la sua precedente (ricorsivo, con la guardia contro i giri)
  const da: (number | null)[] = new Array(base.length).fill(undefined)
  const dopoN: (number | null)[] = new Array(base.length).fill(null)
  const inCorso = new Set<number>()
  const fineDi = (i: number): number | null => { const s = inizioDi(i); const d = base[i].durata; return s == null || d == null ? null : s + d - 1 }
  function inizioDi(i: number): number | null {
    if (da[i] !== undefined) return da[i]
    if (inCorso.has(i)) { da[i] = null; return null }
    inCorso.add(i)
    const f = base[i].fase
    const sf = Math.round(f.sfasamento ?? 0)
    let p: number | null = null
    if (f.dopo === undefined) p = i > 0 ? i - 1 : null
    else if (f.dopo !== '') p = indice.get(f.dopo) ?? null
    let s: number | null
    if (p == null || p === i) s = Math.max(0, sf)
    else { dopoN[i] = p + 1; const fp = fineDi(p); s = fp == null ? null : Math.max(0, fp + 1 + sf) }
    inCorso.delete(i)
    da[i] = s
    return s
  }
  base.forEach((_, i) => inizioDi(i))

  const iniISO = itToISO(c.inizio)
  const giorno = iniISO ? calendarioLavorativo(iniISO, c) : null
  const righe: RigaCrono[] = base.map((b, i) => {
    const s = da[i] ?? null, e = s != null && b.durata != null ? s + b.durata - 1 : null
    return {
      ...b, da: s, a: e, dopoN: dopoN[i],
      ...(giorno && s != null && e != null ? { inizio: isoToIt(giorno(s)), fine: isoToIt(giorno(e)) } : {}),
      uominiGiorno: b.durata != null ? b.durata * b.squadra : 0,
      ...(b.avviso ? {} : s == null ? { avviso: 'la fase che la precede non ha durata' } : {}),
    }
  })

  const fatte = righe.filter((r) => r.da != null && r.a != null)
  const ultimo = fatte.length ? Math.max(...fatte.map((r) => r.a!)) : -1
  const primo = fatte.length ? Math.min(...fatte.map((r) => r.da!)) : 0
  let maxAddetti = 0
  for (let g = primo; g <= ultimo; g++) maxAddetti = Math.max(maxAddetti, fatte.reduce((s, r) => s + (r.da! <= g && g <= r.a! ? r.squadra : 0), 0))
  const uominiGiorno = righe.reduce((s, r) => s + r.uominiGiorno, 0)
  const mdoTotale = r2(righe.reduce((s, r) => s + r.mdo, 0))
  const uominiGiornoComputo = costoGiorno ? Math.ceil(mdoTotale / costoGiorno) : null
  const imprese = [...new Set(righe.map((r) => (r.fase.impresa || '').trim()).filter(Boolean))]
  const nImprese = Math.max(imprese.length, c.imprese || 0)
  const entita = Math.max(uominiGiorno, uominiGiornoComputo ?? 0)
  const notifica = nImprese > 1
    ? { serve: true, perche: `più imprese esecutrici (${nImprese}): art. 99 c. 1 lett. a` }
    : entita >= 200
      ? { serve: true, perche: `entità presunta di ${entita} uomini-giorno, non inferiore a 200: art. 99 c. 1 lett. c` }
      : { serve: false, perche: `un'impresa sola ed entità presunta di ${entita} uomini-giorno, sotto i 200` }
  const inizio = giorno && fatte.length ? isoToIt(giorno(primo)) : undefined
  const fine = giorno && fatte.length ? isoToIt(giorno(ultimo)) : undefined
  const gn = inizio && fine ? giorniTra(itToISO(inizio), itToISO(fine)) : null
  return {
    righe, gruppi,
    importoTotale: r2(righe.reduce((s, r) => s + r.importo, 0)), mdoTotale,
    giorniLavorativi: fatte.length ? ultimo - primo + 1 : 0,
    inizio, fine, giorniNaturali: gn != null ? gn + 1 : null,
    uominiGiorno, uominiGiornoComputo, maxAddetti, imprese, notifica, coefficiente: coeff,
    ...(giorno && fatte.length ? { date: Array.from({ length: ultimo - primo + 1 }, (_, k) => isoToIt(giorno(primo + k))) } : {}),
  }
}

/** Il cronoprogramma calcolato di un lavoro (null se non c'è un computo). */
export function cronoLavoro(l: Lavoro): EsitoCrono | null {
  const c = cronoDi(l)
  const r = revisioneCrono(l, c)
  return r ? calcolaCrono({ ...c, costoOrario: costoOrarioCrono(l, c).valore }, gruppiCrono(r, c)) : null
}

/* ── Le modifiche (pure: un lavoro nuovo) ─────────────────────────────── */

/**
 * Salva una modifica di una fase. Le fasi del computo non ancora salvate
 * entrano nell'elenco al loro posto, così l'ordine resta quello che si vede.
 */
export function modificaFase(l: Lavoro, id: string, campi: Partial<FaseCrono>): Lavoro {
  const c = cronoDi(l)
  const r = revisioneCrono(l, c)
  const tutte = fasiCompletate(c, r ? gruppiCrono(r, c) : [])
  const i = tutte.findIndex((f) => f.id === id)
  if (i < 0) return l
  // l'elenco salvato diventa quello che si vede: le fasi del computo entrano al loro posto
  const fasi = tutte.map((f) => ({ ...f }))
  const k = fasi.findIndex((f) => f.id === id)
  const nuova: FaseCrono = { ...fasi[k] }
  for (const [chiave, valore] of Object.entries(campi)) {
    if (valore === undefined || valore === null || valore === '') {
      // '' su «dopo» vuol dire «dall'inizio»: non si toglie
      if (chiave === 'dopo' && valore === '') (nuova as unknown as Record<string, unknown>).dopo = ''
      else delete (nuova as unknown as Record<string, unknown>)[chiave]
    } else (nuova as unknown as Record<string, unknown>)[chiave] = valore
  }
  fasi[k] = nuova
  return impostaCrono(l, { fasi })
}

/** Una fase libera in fondo (allestimento del cantiere, pulizie, collaudi…). */
export function aggiungiFaseLibera(l: Lavoro, id: string, titolo = 'Nuova fase'): Lavoro {
  const c = cronoDi(l)
  const r = revisioneCrono(l, c)
  const tutte = fasiCompletate(c, r ? gruppiCrono(r, c) : [])
  return impostaCrono(l, { fasi: [...tutte, { id, titolo, durataImposta: 5 }] })
}

/**
 * Toglie una fase libera, o una del computo il cui gruppo non c'è più. Chi la
 * seguiva torna a seguire la precedente nell'elenco.
 */
export function togliFase(l: Lavoro, id: string): Lavoro {
  const c = cronoDi(l)
  const fasi = c.fasi.filter((f) => f.id !== id).map((f) => {
    if (f.dopo !== id) return f
    const { dopo: _, ...resto } = f
    return resto
  })
  return impostaCrono(l, { fasi })
}

/** Sposta una fase su o giù nell'elenco (cambia anche chi la precede, se è «la precedente»). */
export function spostaFase(l: Lavoro, id: string, verso: -1 | 1): Lavoro {
  const c = cronoDi(l)
  const r = revisioneCrono(l, c)
  const tutte = fasiCompletate(c, r ? gruppiCrono(r, c) : [])
  const i = tutte.findIndex((f) => f.id === id), j = i + verso
  if (i < 0 || j < 0 || j >= tutte.length) return l
  const fasi = [...tutte];[fasi[i], fasi[j]] = [fasi[j], fasi[i]]
  return impostaCrono(l, { fasi })
}

/** Cambia come si raggruppa: le fasi del computo si rifanno, quelle libere restano. */
export function cambiaRaggruppamento(l: Lavoro, raggruppa: Cronoprogramma['raggruppa'], livello: number): Lavoro {
  const c = cronoDi(l)
  return impostaCrono(l, { raggruppa, livello: Math.max(1, Math.min(3, Math.round(livello) || 1)), dettaglio: [], fasi: c.fasi.filter((f) => !f.gruppo) })
}

/**
 * DIVIDE una fase del computo nei suoi sottogruppi (la categoria nelle sue
 * sottocategorie), al suo posto nell'elenco. Le sottofasi prendono impresa e
 * squadra della fase; la prima ne prende anche precedenza e sfasamento, e chi
 * seguiva la fase segue l'ultima. La durata imposta non si divide: si perde.
 */
export function dettagliaFase(l: Lavoro, chiave: string): Lavoro {
  const c = cronoDi(l)
  const r = revisioneCrono(l, c); if (!r) return l
  const prima = gruppiCrono(r, c)
  const g = prima.find((x) => x.chiave === chiave)
  if (!g || !g.sotto) return l
  const dettaglio = [...new Set([...(c.dettaglio || []), chiave])]
  const figli = gruppiComputo(r, c.raggruppa, c.livello, dettaglio).filter((x) => x.chiave.startsWith(chiave + SEP_GRUPPO))
  const tutte = fasiCompletate(c, prima)
  const i = tutte.findIndex((f) => f.gruppo === chiave)
  if (i < 0 || !figli.length) return l
  const f = tutte[i]
  const comuni = { ...(f.impresa ? { impresa: f.impresa } : {}), ...(f.squadra != null ? { squadra: f.squadra } : {}) }
  const nuove: FaseCrono[] = figli.map((x, k) => ({
    id: `g:${x.chiave}`, gruppo: x.chiave, ...comuni,
    ...(k === 0 && f.dopo !== undefined ? { dopo: f.dopo } : {}), ...(k === 0 && f.sfasamento != null ? { sfasamento: f.sfasamento } : {}),
  }))
  const ultima = nuove[nuove.length - 1].id
  const fasi = [...tutte.slice(0, i), ...nuove, ...tutte.slice(i + 1)].map((x) => (x.dopo === f.id ? { ...x, dopo: ultima } : x))
  return impostaCrono(l, { dettaglio, fasi })
}

/**
 * RIUNISCE in una fase sola i sottogruppi di un gruppo diviso (anche quelli
 * divisi a loro volta), al posto della prima sottofase, con la sua impresa,
 * squadra, precedenza e sfasamento. Chi seguiva una sottofase segue la fase.
 */
export function riunisciFase(l: Lavoro, padre: string): Lavoro {
  const c = cronoDi(l)
  const r = revisioneCrono(l, c); if (!r) return l
  const dentro = (k?: string): boolean => !!k && k.startsWith(padre + SEP_GRUPPO)
  const tutte = fasiCompletate(c, gruppiCrono(r, c))
  const i = tutte.findIndex((f) => dentro(f.gruppo))
  if (i < 0) return l
  const prima = tutte[i]
  const id = `g:${padre}`
  const ids = new Set(tutte.filter((f) => dentro(f.gruppo)).map((f) => f.id))
  const fase: FaseCrono = {
    id, gruppo: padre,
    ...(prima.impresa ? { impresa: prima.impresa } : {}), ...(prima.squadra != null ? { squadra: prima.squadra } : {}),
    ...(prima.dopo !== undefined && !ids.has(prima.dopo) ? { dopo: prima.dopo } : {}), ...(prima.sfasamento != null ? { sfasamento: prima.sfasamento } : {}),
  }
  const fasi = [...tutte.slice(0, i).filter((f) => !ids.has(f.id)), fase, ...tutte.slice(i + 1).filter((f) => !ids.has(f.id))]
    .map((x) => (x.dopo && ids.has(x.dopo) ? { ...x, dopo: id } : x))
  return impostaCrono(l, { dettaglio: (c.dettaglio || []).filter((k) => k !== padre && !dentro(k)), fasi })
}
