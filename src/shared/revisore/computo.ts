/**
 * LE REGOLE SULLE VOCI E SULLE MISURE di un computo (o di una perizia) aperto. Guardano solo:
 * niente si corregge da sé. Ogni regola preferisce tacere quando il dato può essere giusto
 * (un'area scritta in un fattore solo, una misura presa dal modello o dalla tavola): un avviso
 * falso fa perdere fiducia in quelli veri. Le spiegazioni sono in regole-lavoro.ts. Modulo PURO.
 */
import type { MisurazioneRiga } from '../compositore/misurazioni'
import { importoQta } from '../importo'
import type { Posto, Trovato } from '../lavoro/controlli'
import { unita } from '../lavoro/controllo-prezzario'
import { numeriVoci } from '../lavoro/numero-voci'
import { diSicurezza, prezzoVoce, quantitaVoce, sigla, type Articolo, type Revisione, type Voce } from '../lavoro/modello'
import { distanza } from '../prezzari/cerca-simile'
import { controlliFerri } from './ferri'
import { type Taratura, accesa, parametro } from './regole'
import { REGISTRO_LAVORO } from './regole-lavoro'
import { DUE, TRE, contiene, frase, testoDi } from './testo'

const n2 = (x: number): string => TRE.format(x)
const pct = (x: number): string => `${x.toLocaleString('it-IT', { maximumFractionDigits: 1 })}%`
const FATTORI = ['l1', 'l2', 'h'] as const
const NOME = { l1: 'la lunghezza', l2: 'la larghezza', h: 'l\'altezza', n: 'le parti uguali' } as const
const pieno = (x: number | null | undefined): x is number => x != null && Number.isFinite(x)

export interface ContestoComputo {
  r: Revisione
  articoli: Map<string, Articolo>
  t?: Taratura
  /** «rev.00, D.01.010»; se l'articolo ha più voci, anche il numero della voce nelle stampe. */
  chi: (v: Voce) => string
}
export function contestoComputo(r: Revisione, t?: Taratura): ContestoComputo {
  const articoli = new Map(r.articoli.map((a) => [a.id, a])), quante = new Map<string, number>()
  for (const v of r.voci) quante.set(v.articolo, (quante.get(v.articolo) ?? 0) + 1)
  let numeri: Map<string, number> | null = null
  return { r, articoli, ...(t ? { t } : {}), chi: (v) => {
    const cod = articoli.get(v.articolo)?.codice || 'voce senza codice'
    if ((quante.get(v.articolo) ?? 0) < 2) return `${sigla(r.numero)}, ${cod}`
    numeri ??= numeriVoci(r, 'categorie')
    return `${sigla(r.numero)}, ${cod} (voce ${numeri.get(v.id)})`
  } }
}
const base = (c: ContestoComputo, regola: string): Pick<Trovato, 'regola' | 'livello' | 'area' | 'dove'> =>
  ({ regola, livello: REGISTRO_LAVORO.get(regola)!.livello, area: 'computo', dove: c.r.id })
/** I fattori di una riga, per l'impronta: cambiano loro, torna l'avviso. */
const fattori = (m: MisurazioneRiga): string => [m.n, m.l1, m.l2, m.h].map((x) => x ?? '').join('×')
const righe = (ii: number[]): string => `${ii.length === 1 ? 'riga' : 'righe'} ${ii.slice(0, 5).map((i) => i + 1).join(', ')}${ii.length > 5 ? '…' : ''}`

/* ── unità e dimensioni ─────────────────────────────────────────────── */

const DIMENSIONI: Record<string, number> = { m3: 3, m2: 2, m: 1 }
/** Un fattore che è già un'area o un volume: una somma, un richiamo, una misura letta altrove, o la riga lo dice. */
const calcolate = new WeakMap<MisurazioneRiga, boolean>()
/** Il testo di una riga si legge una volta sola: una riga cambiata è un oggetto nuovo. */
function giaCalcolato(m: MisurazioneRiga): boolean {
  let x = calcolate.get(m)
  if (x === undefined) { x = calcolata(m); calcolate.set(m, x) }
  return x
}
const calcolata = (m: MisurazioneRiga): boolean => !!(m.vediVoce || m.bim || m.pdf) || Object.values(m.formule ?? {}).some((f) => /[+*/x×·(-]/i.test((f ?? '').replace(/^-/, '')))
  || contiene(frase(m.descrizione ?? ''), ['superfici', 'area', 'aree', 'sezion', 'mq', 'm2', 'mc', 'm3', 'volum', 'sviluppo', 'perimetr', 'vedi voce'])

function dimensioni(c: ContestoComputo, v: Voce, a: Articolo, out: Trovato[]): void {
  const um = unita(a.um), corpo = !!v.corpo || um === 'corpo', d = DIMENSIONI[um]
  if (corpo) {
    const ii = v.misure.flatMap((m, i) => (FATTORI.some((k) => pieno(m[k]) && m[k] !== 1) ? [i] : []))
    if (ii.length) out.push({ ...base(c, 'computo.corpo-con-misure'), posti: ii.map((riga) => ({ voce: v.id, riga })), che: v.id, dati: ii.map((i) => fattori(v.misure[i]!)).join(' '),
      testo: `${c.chi(v)}: è a corpo, ma ${righe(ii)} ${ii.length === 1 ? 'ha' : 'hanno'} lunghezze, larghezze o altezze.` })
    return
  }
  if (!d) return
  const pochi: number[] = [], troppi: number[] = []
  v.misure.forEach((m, i) => {
    const g = FATTORI.filter((k) => pieno(m[k]))
    if (g.filter((k) => m[k] !== 1).length > d) troppi.push(i)
    // un fattore solo è una quantità già calcolata; coi m³, due (senza parti uguali) sono una dimensione che manca
    else if (d === 3 && g.length + (pieno(m.n) ? 1 : 0) === 2 && g.length > 0 && !giaCalcolato(m)) pochi.push(i)
  })
  const ii = [...pochi, ...troppi].sort((x, y) => x - y)
  if (!ii.length) return
  const detto = [
    ...(pochi.length ? [`${righe(pochi)} ${pochi.length === 1 ? 'ha' : 'hanno'} solo due fattori`] : []),
    ...(troppi.length ? [`${righe(troppi)} ${troppi.length === 1 ? 'ha' : 'hanno'} più di ${d === 1 ? 'una dimensione' : `${d === 2 ? 'due' : 'tre'} dimensioni`}`] : []),
  ].join('; ')
  out.push({ ...base(c, 'computo.um-incompatibile'), posti: ii.map((riga) => ({ voce: v.id, riga })), che: v.id, dati: `${um} ${ii.map((i) => fattori(v.misure[i]!)).join(' ')}`, testo: `${c.chi(v)}: l'unità è ${a.um}, ma ${detto}.` })
}

/* ── valori fuori scala, detrazioni ──────────────────────────────────── */

function fuoriScala(c: ContestoComputo, v: Voce, ferro: boolean, out: Trovato[]): void {
  if (v.misure.length < 4) return
  const min = parametro(REGISTRO_LAVORO.get('computo.valore-fuori-scala')!, 'volte', c.t)
  for (const k of [...FATTORI, 'n'] as const) {
    // il peso di un Ø 6 e quello di un Ø 20 sono lontani, e giusti: lo guardano le regole del ferro
    if (ferro && k === 'h') continue
    const xx = v.misure.flatMap((m, i) => (pieno(m[k]) && m[k]! > 0 && m.quantita > 0 && !(k === 'l1' && giaCalcolato(m)) ? [{ i, x: m[k]! }] : []))
    if (xx.length < 4) continue
    const ord = [...xx].sort((p, q) => p.x - q.x)
    // uno solo fuori, e gli altri fra loro simili: altrimenti sono misure varie, non un errore
    for (const [sospetto, altri] of [[ord.at(-1)!, ord.slice(0, -1)], [ord[0]!, ord.slice(1)]] as const) {
      const lo = altri[0]!.x, hi = altri.at(-1)!.x
      if (hi > lo * 3 || (sospetto.x < hi * min && sospetto.x > lo / min)) continue
      const virgola = [10, 100, 1000, 0.1, 0.01, 0.001].map((q) => Math.round((sospetto.x / q) * 1e6) / 1e6).find((x) => x >= lo * 0.8 && x <= hi * 1.25)
      out.push({ ...base(c, 'computo.valore-fuori-scala'), posti: [{ voce: v.id, riga: sospetto.i, cella: k }], che: `${v.id} ${sospetto.i} ${k}`, dati: `${sospetto.x} ${lo} ${hi}`,
        testo: `${c.chi(v)}, riga ${sospetto.i + 1}: ${NOME[k]} è ${n2(sospetto.x)}, nelle altre righe ${lo === hi ? `è ${n2(lo)}` : `va da ${n2(lo)} a ${n2(hi)}`}${virgola ? `. Con la virgola spostata sarebbe ${n2(virgola)}` : ''}.` })
      break
    }
  }
}

/** Le deduzioni superano quello da cui si deducono. */
export function detrazioneMaggiore(v: Voce): { piu: number; meno: number } | null {
  let piu = 0, meno = 0
  for (const m of v.misure) if (m.quantita < 0) meno -= m.quantita; else piu += m.quantita || 0
  return meno > piu + 0.005 && piu > 0 ? { piu, meno } : null
}

/* ── la misura scritta nella descrizione ─────────────────────────────── */

const MISURA = /(?<![\p{L}\d])(spessore|spess\.?|sp\.?|altezza|h\.?|larghezza|largh\.?|lunghezza|lungh\.?)\s*(?:finito\s*)?(?:di\s+|=\s*|:\s*)?(?:(cm|mm|m|mt)\.?\s*)?(\d+(?:[.,]\d+)?)(?!\s*(?:[-–÷/x×]|a\s+)\s*\d)\s*(cm|mm|mt|ml|m)?(?![\p{L}\d²³])/giu
/** «Spessore minimo 10 cm», «fino a», «da 10 a 20»: non è la misura della voce. */
const LIMITE = /\b(minim|massim|max|min|medi|fino|inferior|superior|oltre|almeno|circa|variabil|da)\w*\.?\s*(?:a\s*)?$/i
type Dimensione = 'l1' | 'l2' | 'h'
/** Le dimensioni che un testo dice con un numero solo e un'unità, in metri. */
export function misureNelTesto(t: string): { quale: Dimensione; nome: string; metri: number }[] {
  const out = new Map<string, { quale: Dimensione; nome: string; metri: number } | null>()
  for (const m of t.matchAll(MISURA)) {
    const u = (m[4] ?? m[2])?.toLowerCase(); if (!u || LIMITE.test(t.slice(Math.max(0, m.index - 22), m.index))) continue
    const s = m[1]!.toLowerCase(), nome = s.startsWith('sp') ? 'spessore' : s.startsWith('la') ? 'larghezza' : s.startsWith('lu') ? 'lunghezza' : 'altezza'
    const metri = Number(m[3]!.replace(',', '.')) / (u === 'cm' ? 100 : u === 'mm' ? 1000 : 1)
    const gia = out.get(nome)
    // due valori diversi: non si sa quale vale per la voce
    out.set(nome, gia === undefined || (gia && Math.abs(gia.metri - metri) < 1e-9) ? { quale: nome === 'larghezza' ? 'l2' : nome === 'lunghezza' ? 'l1' : 'h', nome, metri } : null)
  }
  return [...out.values()].filter((x) => !!x)
}
const misureLette = new WeakMap<Articolo, ReturnType<typeof misureNelTesto>>()
function misureArticolo(a: Articolo): ReturnType<typeof misureNelTesto> {
  let x = misureLette.get(a)
  if (!x) { x = misureNelTesto(`${a.descrizione}. ${a.estesa ?? ''}`).filter((y) => y.nome === 'spessore'); misureLette.set(a, x) }
  return x
}

const NIENTE: ReturnType<typeof misureNelTesto> = []
const misureDetteDa = new WeakMap<MisurazioneRiga, ReturnType<typeof misureNelTesto>>()
function misureRiga(m: MisurazioneRiga): ReturnType<typeof misureNelTesto> {
  if (!m.descrizione || !/\d/.test(m.descrizione)) return NIENTE
  let x = misureDetteDa.get(m)
  if (!x) { x = misureNelTesto(m.descrizione); misureDetteDa.set(m, x) }
  return x
}

function misuraDiversa(c: ContestoComputo, v: Voce, a: Articolo, out: Trovato[]): void {
  // lo spessore dell'articolo entra nelle misure solo se si paga a volume
  const suoi = unita(a.um) === 'm3' && v.misure.some((m) => pieno(m.h)) ? misureArticolo(a) : []
  v.misure.forEach((m, riga) => {
    if (!suoi.length && !misureRiga(m).length) return
    if (!FATTORI.some((k) => pieno(m[k]))) return
    const dette = misureRiga(m)
    for (const [x, doveScritto] of [...dette.map((y) => [y, 'la riga dice'] as const), ...suoi.filter((y) => !dette.some((z) => z.nome === y.nome)).map((y) => [y, 'la descrizione dice'] as const)]) {
      const val = m[x.quale]
      if (!pieno(val) || [m.l1, m.l2, m.h, m.n].some((f) => pieno(f) && Math.abs(f - x.metri) <= x.metri * 0.005 + 1e-9)) continue
      out.push({ ...base(c, 'computo.misura-diversa-dalla-descrizione'), posti: [{ voce: v.id, riga, cella: x.quale }], che: `${v.id} ${riga} ${x.nome}`, dati: `${x.metri} ${fattori(m)}`,
        testo: `${c.chi(v)}, riga ${riga + 1}: ${doveScritto} ${x.nome} ${n2(x.metri)} m, ma nella misura c'è ${n2(val)}.` })
    }
  })
}

/* ── voci e articoli doppi ───────────────────────────────────────────── */

/** Le righe di una voce, senza le descrizioni: due voci con la stessa firma misurano la stessa cosa. */
const firma = (v: Voce): string => `${v.articolo}|${v.categoria ?? ''}|${v.wbs ?? ''}|${v.misure.length ? v.misure.map((m) => `${fattori(m)}=${m.quantita}${m.vediVoce ?? ''}${m.bim ? m.bim.guid + (m.bim.strato ?? '') : ''}${m.pdf ? JSON.stringify(m.pdf) : ''}`).join(' ') : v.quantita ?? 0}`
const detteUguali = (a: Voce, b: Voce): boolean => a.misure.every((m, i) => { const x = frase(m.descrizione ?? '').trim(), y = frase(b.misure[i]!.descrizione ?? '').trim(); return !x || !y || x === y })

function vociDoppie(c: ContestoComputo): Trovato[] {
  const per = new Map<string, Voce[]>()
  for (const v of c.r.voci) if (c.articoli.has(v.articolo) && quantitaVoce(v) !== 0) { const k = firma(v), x = per.get(k); if (x) x.push(v); else per.set(k, [v]) }
  const out: Trovato[] = []
  for (const vv of per.values()) {
    if (vv.length < 2) continue
    // stesse misure ma righe con nomi diversi («piano terra», «piano primo»): sono due posti
    const uguali = [vv[0]!, ...vv.slice(1).filter((v) => detteUguali(vv[0]!, v))]
    if (uguali.length < 2) continue
    const v = uguali[1]!
    out.push({ ...base(c, 'computo.voci-doppie'), posti: uguali.map((x) => ({ voce: x.id })), che: uguali[0]!.id, dati: firma(v),
      testo: `${sigla(c.r.numero)}, ${c.articoli.get(v.articolo)!.codice}: ${uguali.length === 2 ? 'due voci hanno' : `${uguali.length} voci hanno`} lo stesso articolo e le stesse misure (${n2(quantitaVoce(v))} ${c.articoli.get(v.articolo)!.um}), nella stessa categoria.` })
  }
  return out
}

/** Descrizioni uguali parola per parola, o con una parola sola scritta diversa per una lettera. */
function quasiUguali(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  const x = a.filter((w) => !b.includes(w)), y = b.filter((w) => !a.includes(w))
  return !x.length && !y.length ? true : x.length === 1 && y.length === 1 && x[0]!.length >= 5 && distanza(x[0]!, y[0]!, 1) <= 1
}
function descrizioniSimili(c: ContestoComputo): Trovato[] {
  const usati = new Set(c.r.voci.map((v) => v.articolo)), per = new Map<string, Articolo[]>(), out: Trovato[] = [], viste = new Set<string>()
  for (const a of c.r.articoli) {
    const t = testoDi(a); if (!usati.has(a.id) || t.parole.length < 2) continue
    // ogni descrizione senza una delle sue parole: due quasi uguali hanno almeno una di queste in comune
    for (let i = 0; i < t.parole.length; i++) {
      const k = `${unita(a.um)}|${t.numeri}|${t.parole.filter((_, j) => j !== i).join(' ')}`, altri = per.get(k) ?? []
      for (const b of altri) {
        const coppia = `${b.id} ${a.id}`
        if (b.id === a.id || viste.has(coppia) || b.codice.trim() === a.codice.trim() || !quasiUguali(testoDi(b).parole, t.parole)) continue
        viste.add(coppia)
        // la breve è uguale ma la declaratoria no: sono due voci di prezzario vere
        if (a.estesa && b.estesa && frase(a.estesa) !== frase(b.estesa)) continue
        out.push({ ...base(c, 'computo.articoli-quasi-uguali'), posti: [{ articolo: b.id }, { articolo: a.id }], che: coppia, dati: `${b.descrizione}|${a.descrizione}|${b.prezzo}|${a.prezzo}`,
          testo: `${sigla(c.r.numero)}: ${b.codice} e ${a.codice} hanno descrizioni quasi uguali («${a.descrizione}»)${a.prezzo !== b.prezzo ? `, ma prezzi diversi (${euro(b.prezzo)} e ${euro(a.prezzo)})` : ''}.` })
      }
      altri.push(a); per.set(k, altri)
    }
  }
  return out
}
const euro = (x: number | null): string => (x == null ? 'vuoto' : `${DUE.format(x)} €`)

/* ── manodopera, sicurezza ───────────────────────────────────────────── */

/** Il nome della voce o della categoria è quello dei costi della sicurezza (non una porta o una luce «di sicurezza»). */
const NOME_SICUREZZA = /\b(?:oneri|costi|apprestamenti)\s+(?:speciali\s+)?(?:(?:della|per la|di|per)\s+)?sicurezza\b/i
const CATEGORIA_SICUREZZA = /^(?:(?:oneri|costi)\s+(?:(?:della|per la|di)\s+)?)?sicurezza(?:\s+(?:del|di|nel)\s+cantiere)?$/i
const eSicurezza = (v: Voce, a: Articolo): boolean => NOME_SICUREZZA.test(a.descrizione.replace(/\b(?:esclus|compres)\w*.*$/i, '')) || (v.categoria ?? '').split(' · ').some((x) => CATEGORIA_SICUREZZA.test(x.trim()))

function manodoperaESicurezza(c: ContestoComputo, privato: boolean): Trovato[] {
  const out: Trovato[] = [], s = sigla(c.r.numero), senza = new Set<Articolo>(), fra: Voce[] = []
  let lavori = 0, sicurezza = 0
  const usati = new Set<Articolo>()
  for (const v of c.r.voci) {
    const a = c.articoli.get(v.articolo); if (!a) continue
    if (diSicurezza(v, a)) { sicurezza++; continue }
    lavori++; usati.add(a)
    if (a.incMdo == null) senza.add(a)
    if (eSicurezza(v, a)) fra.push(v)
  }
  if (senza.size && !privato) out.push({ ...base(c, 'computo.manodopera-mancante'), posti: [...senza].map((a) => ({ articolo: a.id })),
    testo: `${s}: ${senza.size === usati.size ? (senza.size === 1 ? 'l\'articolo usato non ha' : `nessuno dei ${senza.size} articoli usati ha`) : senza.size === 1 ? 'un articolo usato non ha' : `${senza.size} articoli usati su ${usati.size} non hanno`} l'incidenza della manodopera: ${[...senza].slice(0, 5).map((a) => a.codice).join(', ')}${senza.size > 5 ? '…' : '.'}` })
  if (fra.length) out.push({ ...base(c, 'computo.sicurezza-fra-i-lavori'), posti: fra.map((v): Posto => ({ voce: v.id })),
    testo: `${s}: ${fra.length === 1 ? 'una voce sembra un costo' : `${fra.length} voci sembrano costi`} della sicurezza, ma ${fra.length === 1 ? 'è' : 'sono'} fra i lavori: ${fra.slice(0, 5).map((v) => c.articoli.get(v.articolo)!.codice).join(', ')}${fra.length > 5 ? '…' : '.'}` })
  if (lavori && !sicurezza && !fra.length) out.push({ ...base(c, 'computo.sicurezza-assente'), testo: `${s}: nessuna voce è segnata come costo della sicurezza.` })
  return out
}

/* ── pesi ────────────────────────────────────────────────────────────── */

export interface PesiComputo {
  totale: number
  /** Le categorie di primo livello, dalla più pesante. */
  categorie: { nome: string; importo: number; peso: number; voci: number }[]
  /** Le voci dei lavori che da sole superano la soglia, dalla più pesante. */
  voci: { voce: string; importo: number; peso: number }[]
}
/** Quanto pesa ogni categoria sul totale, e le voci che da sole superano `soglia` (%). */
export function pesiComputo(r: Revisione, soglia = 25): PesiComputo {
  const art = new Map(r.articoli.map((a) => [a.id, a])), per = new Map<string, { importo: number; voci: number }>(), vv: { voce: string; importo: number; sic: boolean }[] = []
  let totale = 0
  for (const v of r.voci) {
    const a = art.get(v.articolo); if (!a) continue
    const importo = importoQta(quantitaVoce(v), prezzoVoce(r, v, a), a.um), k = (v.categoria ?? '').split(' · ')[0]!, x = per.get(k) ?? { importo: 0, voci: 0 }
    x.importo += importo; x.voci++; per.set(k, x); totale += importo; vv.push({ voce: v.id, importo, sic: diSicurezza(v, a) })
  }
  const r2 = (n: number): number => Math.round(n * 100) / 100, peso = (n: number): number => (totale > 0 ? (n / totale) * 100 : 0)
  return {
    totale: r2(totale), categorie: [...per].map(([nome, x]) => ({ nome, importo: r2(x.importo), peso: peso(x.importo), voci: x.voci })).sort((a, b) => b.importo - a.importo),
    voci: vv.filter((v) => !v.sic && peso(v.importo) > soglia).map((v) => ({ voce: v.voce, importo: v.importo, peso: peso(v.importo) })).sort((a, b) => b.importo - a.importo),
  }
}
/** Con poche voci è normale che una pesi molto. */
const POCHE_VOCI = 10
function vociPesanti(c: ContestoComputo): Trovato[] {
  if (c.r.voci.length < POCHE_VOCI) return []
  const p = pesiComputo(c.r, parametro(REGISTRO_LAVORO.get('computo.voce-prevalente')!, 'soglia', c.t)), per = new Map(c.r.voci.map((v) => [v.id, v]))
  return p.voci.map((x) => ({ ...base(c, 'computo.voce-prevalente'), posti: [{ voce: x.voce }], che: x.voce, dati: `${x.importo}`,
    testo: `${c.chi(per.get(x.voce)!)}: da sola vale ${euro(x.importo)}, il ${pct(x.peso)} del computo.` }))
}

/* ── tutto insieme ───────────────────────────────────────────────────── */

/** Le regole sulle voci di una revisione aperta. */
export function controlliVoci(c: ContestoComputo, privato: boolean): Trovato[] {
  const out: Trovato[] = [], si = (id: string): boolean => accesa(REGISTRO_LAVORO.get(id)!, c.t)
  const dim = si('computo.um-incompatibile') || si('computo.corpo-con-misure'), scala = si('computo.valore-fuori-scala'), detr = si('computo.detrazione-maggiore'), diversa = si('computo.misura-diversa-dalla-descrizione')
  for (const v of c.r.voci) {
    const a = c.articoli.get(v.articolo); if (!a || !v.misure.length) continue
    if (dim) dimensioni(c, v, a, out)
    if (scala) fuoriScala(c, v, !!a.ferro, out)
    if (a.ferro && !v.corpo) out.push(...controlliFerri(v.id, c.chi(v), v.misure, { dove: c.r.id, area: 'computo' }, c.t))
    const d = detr ? detrazioneMaggiore(v) : null
    if (d) out.push({ ...base(c, 'computo.detrazione-maggiore'), posti: v.misure.flatMap((m, riga) => (m.quantita < 0 ? [{ voce: v.id, riga }] : [])), che: v.id, dati: `${d.piu} ${d.meno}`,
      testo: `${c.chi(v)}: le detrazioni (${n2(d.meno)} ${a.um}) superano quello da cui si detraggono (${n2(d.piu)} ${a.um}).` })
    if (diversa) misuraDiversa(c, v, a, out)
  }
  if (si('computo.voci-doppie')) out.push(...vociDoppie(c))
  if (si('computo.articoli-quasi-uguali')) out.push(...descrizioniSimili(c))
  out.push(...manodoperaESicurezza(c, privato))
  if (si('computo.voce-prevalente')) out.push(...vociPesanti(c))
  return out
}
