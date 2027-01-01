/**
 * I FERRI DELLE ARMATURE: il diametro letto dalla riga di misura («Ø 16 staffe»), il peso al metro
 * (al m² per le reti elettrosaldate: «rete Ø 8 20x20»),
 * i totali per diametro. Il libretto dei ferri è il dettaglio del libretto delle misure: usa le
 * stesse righe e somma le stesse quantità, quindi i due totali sono sempre uguali.
 *
 * Il peso è quello teorico: il diametro nominale è quello della barra tonda liscia dello stesso
 * peso, con l'acciaio a 7,85 kg/dm³ (NTC 2018, § 11.3.2.4). Modulo PURO.
 */
import { calcolaRigaMisurazione, type MisurazioneRiga } from './misurazioni'

/** I diametri delle barre e dei fili per cemento armato, in mm (NTC 2018, § 11.3.2.4: B450A 5–10, B450C 6–40). */
export const DIAMETRO_MIN = 5, DIAMETRO_MAX = 40

/** Il peso teorico di una barra, in kg/m a tre decimali: Ø 16 → 1,578. */
export const pesoFerro = (d: number): number => Math.round(((Math.PI * d * d) / 4) * 0.00785 * 1000) / 1000

// «Ø 16», «Ø8/20», «fi 12», «diam. 14», «diametro 20 mm»; il simbolo si scrive in molti modi (fi greca e cirillica comprese)
const DIAMETRO = /(?:[Øø⌀∅\u03A6\u03C6\u03D5\u0424\u0444]|(?<![\p{L}\d])(?:fi|diam(?:etro)?)(?![\p{L}])\.?)\s*(\d{1,3}(?:[.,]\d+)?)(?![.,]?\d)(?!\s*cm\b)/giu
// la Ø sulla tastiera non c'è: «#16», «d16», «fi 16» si scrivono al suo posto. «# 15x15» è la maglia di una rete
const SCORCIATOIA = /(?:#\s*|(?<![\p{L}\d])(?:d[.=]?|[Ff][Ii]\.?\s*))(\d{1,2}(?:[.,]\d+)?)(?![.,]?\d)(?!\s*(?:cm\b|[x×*]))/gu
/** Reti, profilati e tubi hanno un diametro o uno spessore, ma il loro peso non è quello della barra. */
const NON_BARRA = /\b(?:ret[ei]|elettrosaldat\w*|profil\w*|tub[oi]|tubolar\w*|scatolar\w*|trav[ei]\s+(?:ipe|he[abm]?|upn)|ipe|he[abm])\b/i

/* ── le reti elettrosaldate ──────────────────────────────────────────── */

/** Un ferro letto da una riga: una barra, o una rete coi due passi della maglia in cm. */
export interface Ferro { d: number; maglia?: readonly [number, number] }

/** Le reti più usate (diametro in mm, maglia quadrata in cm), per la tendina: il peso lo dà `pesoRete`. */
export const RETI: readonly (readonly [number, number])[] = [[5, 10], [5, 15], [5, 20], [6, 10], [6, 15], [6, 20], [8, 10], [8, 15], [8, 20], [10, 10], [10, 15], [10, 20], [12, 15], [12, 20]]
/** I fili delle reti vanno da 5 a 16 mm (NTC 2018, § 11.3.2.5: B450A 5–10, B450C 6–16). */
export const DIAMETRO_MAX_RETE = 16

/** Il peso teorico di una rete, in kg/m² a tre decimali: i metri di filo in un m², nei due versi. Ø 8 20x20 → 3,95. */
export const pesoRete = (d: number, [a, b]: readonly [number, number]): number => Math.round((pesoFerro(d) * (100 / a + 100 / b)) * 1000) / 1000
/** Kg/m di una barra, kg/m² di una rete. */
export const pesoDi = (f: Ferro): number => (f.maglia ? pesoRete(f.d, f.maglia) : pesoFerro(f.d))
export const ferroAmmesso = (f: Ferro): boolean => f.d >= DIAMETRO_MIN && f.d <= (f.maglia ? DIAMETRO_MAX_RETE : DIAMETRO_MAX)
const it = (n: number): string => String(n).replace('.', ',')
/** «Ø 16», «rete Ø 8 20x20». */
export const nomeFerro = (f: Ferro): string => (f.maglia ? `rete Ø ${it(f.d)} ${it(f.maglia[0])}x${it(f.maglia[1])}` : `Ø ${it(f.d)}`)

const RETE = /\b(?:ret[ei]|elettrosaldat\w*)\b/i
const MAGLIA = /(?<![\d.,])(\d{1,3}(?:[.,]\d)?)\s*[x×*]\s*(\d{1,3}(?:[.,]\d)?)(?![.,]?\d)/gi
// il codice breve della rete, «#8/20x20» (o «d8/20x20», «fi 8/20x20»): vale anche senza la parola «rete»
const CODICE_RETE = /(?:#\s*|(?<![\p{L}\d])(?:d[.=]?|[Ff][Ii]\.?\s*))(\d{1,2})\s*\/\s*(\d{1,3}(?:[.,]\d)?\s*[x×*]\s*\d{1,3}(?:[.,]\d)?)(?![.,]?\d)/u
/** «staffe d8/20x20» sono staffe. */
const STAFFE = /\b(?:staff|spill|legatur)/i
const num = (s: string): number => Number(s.replace(',', '.'))
/** Un passo in cm (da 5 a 40); da 50 in su è scritto in mm. */
const passo = (s: string): number | null => { const n = num(s), cm = n >= 50 ? n / 10 : n; return cm >= 5 && cm <= 40 ? cm : null }

/** La rete scritta in una descrizione («rete Ø 8 20x20», «rete d8/20», «#8/20x20»); null se manca qualcosa o non è chiara. */
export function reteNelTesto(testo: string | undefined | null): Ferro | null {
  if (!testo) return null
  if (!RETE.test(testo) && (STAFFE.test(testo) || !CODICE_RETE.test(testo))) return null
  const maglie = new Map<string, readonly [number, number]>()
  const resto = testo.replace(MAGLIA, (x, a: string, b: string) => {
    const pa = passo(a), pb = passo(b)
    if (pa == null || pb == null) return x   // «pannelli 2x3» non è una maglia
    maglie.set(`${pa}x${pb}`, [pa, pb])
    return '|'
  })
  const scritti = [...resto.matchAll(DIAMETRO)]
  let dd = (scritti.length ? scritti : [...resto.matchAll(SCORCIATOIA)]).map((x) => num(x[1]!))
  if (!maglie.size) {
    // «rete Ø 8/20»: un passo solo, maglia quadrata
    const p = /(\d{1,2})\s*\/\s*(\d{1,3})(?![.,]?\d)/.exec(resto), cm = p && passo(p[2]!)
    if (p && cm && (!dd.length || dd.includes(num(p[1]!)))) { maglie.set('', [cm, cm]); if (!dd.length) dd = [num(p[1]!)] }
  } else if (!dd.length) {
    const p = /(?<![\d.,])(\d{1,2})\s*\/\s*\|/.exec(resto)   // «rete 8/20x20»
    if (p) dd = [num(p[1]!)]
  }
  return maglie.size === 1 && new Set(dd).size === 1 ? { d: dd[0]!, maglia: [...maglie.values()][0]! } : null
}

/** Il ferro scritto in una descrizione: una rete, una barra, o null. */
export function ferroNelTesto(testo: string | undefined | null): Ferro | null {
  const rete = reteNelTesto(testo)
  if (rete) return rete
  const d = diametroNelTesto(testo)
  return d == null ? null : { d }
}

/** Il diametro scritto in una descrizione, in mm; null se non c'è, se ce n'è più d'uno, o se non è una barra. */
export function diametroNelTesto(testo: string | undefined | null): number | null {
  if (!testo || NON_BARRA.test(testo) || reteNelTesto(testo)) return null
  // le scorciatoie valgono solo se la riga non ha già un diametro scritto per esteso
  const scritti = [...testo.matchAll(DIAMETRO)]
  const dd = new Set((scritti.length ? scritti : [...testo.matchAll(SCORCIATOIA)]).map((x) => Number(x[1]!.replace(',', '.'))))
  return dd.size === 1 ? [...dd][0]! : null
}

/** La scorciatoia diventa «Ø 16», come si legge nelle stampe; il resto della descrizione non cambia. */
export function scriviDiametro(testo: string): string {
  if (/[Øø]/.test(testo) || !ferroNelTesto(testo)) return testo
  // «#8/20x20 platea» → «Rete Ø 8 20x20 platea»: nelle stampe la parola ci vuole
  if (reteNelTesto(testo) && !RETE.test(testo)) return testo.replace(CODICE_RETE, (_x, d: string, m: string, dove: number) => `${testo.slice(0, dove).trim() ? 'rete' : 'Rete'} Ø ${d} ${m.replace(/\s+/g, '')}`)
  return testo.replace(SCORCIATOIA, (_x, d: string) => `Ø ${d}`)
}

/** Il ferro di ogni riga: una riga senza descrizione continua quella sopra. */
export function ferriDelleRighe(misure: readonly Pick<MisurazioneRiga, 'descrizione'>[]): (Ferro | null)[] {
  let ultimo: Ferro | null = null
  return misure.map((m) => (ultimo = m.descrizione?.trim() ? ferroNelTesto(m.descrizione) : ultimo))
}

const vicino = (x: number, y: number): boolean => Math.abs(x - y) < 0.0055
const senzaMisure = (m: MisurazioneRiga): boolean => m.n == null && m.l1 == null && m.l2 == null

/** Una riga con il suo peso; il peso da solo non è una quantità: finché mancano le lunghezze vale zero. */
function conPeso(m: MisurazioneRiga, h: number): MisurazioneRiga {
  const x = { ...m, h }
  return { ...x, quantita: senzaMisure(x) ? 0 : calcolaRigaMisurazione(x) }
}

/**
 * Il peso automatico dopo che si è scritto nella riga `i`. Entra solo dove non c'è, o al posto di
 * quello automatico di prima (`prima`, il ferro che la riga diceva): un peso scritto a mano o una formula restano.
 */
export function pesoAutomatico(misure: MisurazioneRiga[], i: number, prima: Ferro | null = null): MisurazioneRiga[] {
  const m = misure[i], f = ferriDelleRighe(misure)[i]
  if (!m || !f || !ferroAmmesso(f) || m.formule?.h) return misure
  const peso = pesoDi(f)
  if (m.h != null && !(prima && m.h !== peso && m.h === pesoDi(prima))) return misure
  return misure.map((x, j) => (j === i ? conPeso(x, peso) : x))
}

/** Il peso alle righe incollate che non l'hanno. Con tre numeri il terzo è già il peso (finisce in larg.): non si aggiunge. */
export function pesoIncollate(misure: MisurazioneRiga[], da: number, quante: number): MisurazioneRiga[] {
  let out = misure.map((m, i) => (i >= da && i < da + quante && m.descrizione ? { ...m, descrizione: scriviDiametro(m.descrizione) } : m))
  const ff = ferriDelleRighe(out)
  for (let i = da; i < da + quante; i++) {
    const m = out[i], f = ff[i]
    if (!m || !f || senzaMisure(m)) continue
    // di una rete la larghezza è una misura vera, salvo che sia proprio il suo peso
    if (m.l2 == null || (f.maglia && !vicino(m.l2, pesoDi(f)))) out = pesoAutomatico(out, i)
  }
  return out
}

/** Il peso (al metro, o al m² per una rete) usato in una riga: H/peso, o la larghezza quando il peso è stato scritto lì. */
export function pesoDellaRiga(m: MisurazioneRiga, f: Ferro | null): { peso: number | null; inLarghezza: boolean } {
  if (m.h != null) return { peso: m.h, inLarghezza: false }
  return f && m.l2 != null && vicino(m.l2, pesoDi(f)) ? { peso: m.l2, inLarghezza: true } : { peso: null, inLarghezza: false }
}

const c2 = (n: number): number => { const x = Math.abs(n) * 100; return (Math.sign(n) * Math.round(Number(x.toPrecision(15)))) / 100 }

/** Quanti metri di barra misura una riga (parti uguali × lunghezza), o quanti m² di rete. */
export function sviluppoFerro(m: MisurazioneRiga, f: Ferro | null): number {
  if (senzaMisure(m)) return 0
  return c2((m.n ?? 1) * (m.l1 ?? 1) * (pesoDellaRiga(m, f).inLarghezza ? 1 : m.l2 ?? 1))
}

export interface TotaleFerro {
  /** In mm; null: le righe senza un diametro (profilati, reti senza maglia, quantità a mano), sotto «vari». */
  diametro: number | null
  /** Solo per le reti: la maglia, in cm. */
  maglia?: readonly [number, number]
  /** Metri di barra; m² di rete. */
  lunghezza: number
  /** Kg. */
  peso: number
}
/** I totali per diametro, dal più piccolo, poi le reti, coi «vari» in fondo: la somma dei pesi è quella delle righe. */
export function totaliFerri(misure: readonly MisurazioneRiga[]): TotaleFerro[] {
  const per = new Map<string, TotaleFerro>(), ff = ferriDelleRighe(misure)
  misure.forEach((m, i) => {
    if (!m.quantita) return
    const f = ff[i] ?? null, k = f ? nomeFerro(f) : '', t = per.get(k) ?? { diametro: f?.d ?? null, ...(f?.maglia ? { maglia: f.maglia } : {}), lunghezza: 0, peso: 0 }
    t.peso = c2(t.peso + m.quantita)
    if (f) t.lunghezza = c2(t.lunghezza + sviluppoFerro(m, f))
    per.set(k, t)
  })
  return ordina([...per.values()])
}
const posto = (t: TotaleFerro): number => (t.diametro == null ? Infinity : (t.maglia ? 1e6 + t.maglia[0] + t.maglia[1] / 1000 : 0) + t.diametro * 1000)
const ordina = (tt: TotaleFerro[]): TotaleFerro[] => tt.sort((a, b) => { const x = posto(a), y = posto(b); return x === y ? 0 : x - y })
/** Più totali in uno: il riepilogo di tutte le voci del ferro. */
export function sommaTotali(elenco: readonly TotaleFerro[][]): TotaleFerro[] {
  const per = new Map<string, TotaleFerro>()
  for (const t of elenco.flat()) {
    const k = t.diametro == null ? '' : nomeFerro({ d: t.diametro, ...(t.maglia ? { maglia: t.maglia } : {}) }), x = per.get(k)
    per.set(k, x ? { ...x, lunghezza: c2(x.lunghezza + t.lunghezza), peso: c2(x.peso + t.peso) } : { ...t })
  }
  return ordina([...per.values()])
}

/** Che cosa non torna nelle righe di una voce del ferro. */
export interface DifettoFerro { riga: number; diametro: number; ferro: Ferro }
export interface DifettiFerri { fuoriMisura: DifettoFerro[]; senzaPeso: DifettoFerro[]; pesoDiverso: (DifettoFerro & { peso: number })[] }
/** `scartoPct`: quanto il peso può scostarsi da quello teorico, oltre all'arrotondamento a due decimali. */
export function difettiFerri(misure: readonly MisurazioneRiga[], scartoPct = 1): DifettiFerri {
  const out: DifettiFerri = { fuoriMisura: [], senzaPeso: [], pesoDiverso: [] }, ff = ferriDelleRighe(misure)
  misure.forEach((m, riga) => {
    const ferro = ff[riga]
    if (!ferro || senzaMisure(m)) return
    const x = { riga, diametro: ferro.d, ferro }
    if (!ferroAmmesso(ferro)) { out.fuoriMisura.push(x); return }
    const { peso } = pesoDellaRiga(m, ferro), teorico = pesoDi(ferro)
    if (peso == null) out.senzaPeso.push(x)
    else if (!vicino(peso, teorico) && Math.abs(peso - teorico) > (teorico * scartoPct) / 100) out.pesoDiverso.push({ ...x, peso })
  })
  return out
}

/* ── la voce del ferro ───────────────────────────────────────────────── */

const inKg = (um: string | undefined): boolean => /^(?:kg|kilogramm[oi]|chilogramm[oi])\.?$/i.test((um ?? '').trim())
/** Una voce a peso: il fattore H/peso si stampa con tre decimali (0,395, non 0,40). */
export const decimaliPeso = (um: string | undefined): number => (inKg(um) || /^(?:t|ton|tonn|q|q\.?li)\.?$/i.test((um ?? '').trim()) ? 3 : 2)

/** Sembra acciaio per armature, pagato a kg: Quadra lo propone, chi computa conferma. */
export function sembraFerro(a: { um?: string; descrizione?: string; estesa?: string }): boolean {
  if (!inKg(a.um)) return false
  const t = `${a.descrizione ?? ''} ${a.estesa ?? ''}`
  if (/\bB\s?450\s?[AC]\b|\bfe\s?b\s?\d\d\s?k\b|\btondin[oi]\b|\bbarre ad aderenza|\bret[ei] elettrosaldat/i.test(t)) return true
  return /\b(?:acciaio|ferro)\b/i.test(t) && /\barmatur[ae]\b|\bcement\w* armat\w*/i.test(t) && !/\bcarpenteria\b|\bprofilat|\bS\s?(?:235|275|355)\b/i.test(t)
}
/**
 * Si è scritto un ferro («d16», «rete #8 20x20») in un articolo di cui non si è ancora detto se è una
 * voce del ferro. 'si': è acciaio per armature, si segna da solo; 'chiedi': si paga a kg ma non è
 * chiaro (bulloni, ringhiere), decide chi computa; null: niente da fare, o si è già detto di no.
 */
export function ferroDaScritto(a: { um?: string; descrizione?: string; estesa?: string; ferro?: boolean }, testi: readonly (string | undefined)[]): 'si' | 'chiedi' | null {
  if (a.ferro != null || !inKg(a.um) || !testi.some((t) => ferroNelTesto(t))) return null
  return sembraFerro(a) ? 'si' : 'chiedi'
}
/** L'articolo può essere una voce del ferro: si paga a kg, o lo si è già segnato. */
export const puoEssereFerro = (a: { um?: string; ferro?: boolean }): boolean => !!a.ferro || inKg(a.um)
