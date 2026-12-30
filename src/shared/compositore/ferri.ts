/**
 * I FERRI DELLE ARMATURE: il diametro letto dalla riga di misura («Ø 16 staffe»), il peso al metro,
 * i totali per diametro. Il libretto dei ferri è il dettaglio del libretto delle misure: usa le
 * stesse righe e somma le stesse quantità, quindi i due totali sono sempre uguali.
 *
 * Il peso è quello teorico: il diametro nominale è quello della barra tonda liscia dello stesso
 * peso, con l'acciaio a 7,85 kg/dm³ (NTC 2018, § 11.3.2.4). Modulo PURO.
 */
import { calcolaRigaMisurazione, type MisurazioneRiga } from './misurazioni'

/** I diametri delle barre e dei fili per cemento armato, in mm (NTC 2018, § 11.3.2.4: B450A 5–10, B450C 6–40). */
export const DIAMETRO_MIN = 5, DIAMETRO_MAX = 40
export const diametroAmmesso = (d: number): boolean => d >= DIAMETRO_MIN && d <= DIAMETRO_MAX

/** Il peso teorico di una barra, in kg/m a tre decimali: Ø 16 → 1,578. */
export const pesoFerro = (d: number): number => Math.round(((Math.PI * d * d) / 4) * 0.00785 * 1000) / 1000

// «Ø 16», «Ø8/20», «fi 12», «diam. 14», «diametro 20 mm»; il simbolo si scrive in molti modi (fi greca e cirillica comprese)
const DIAMETRO = /(?:[Øø⌀∅\u03A6\u03C6\u03D5\u0424\u0444]|(?<![\p{L}\d])(?:fi|diam(?:etro)?)(?![\p{L}])\.?)\s*(\d{1,3}(?:[.,]\d+)?)(?![.,]?\d)(?!\s*cm\b)/giu
// la Ø sulla tastiera non c'è: «#16», «d16», «fi 16» si scrivono al suo posto. «# 15x15» è la maglia di una rete
const SCORCIATOIA = /(?:#\s*|(?<![\p{L}\d])(?:d[.=]?|[Ff][Ii]\.?\s*))(\d{1,2}(?:[.,]\d+)?)(?![.,]?\d)(?!\s*(?:cm\b|[x×*]))/gu
/** Reti, profilati e tubi hanno un diametro o uno spessore, ma il loro peso non è quello della barra. */
const NON_BARRA = /\b(?:ret[ei]|elettrosaldat\w*|profil\w*|tub[oi]|tubolar\w*|scatolar\w*|trav[ei]\s+(?:ipe|he[abm]?|upn)|ipe|he[abm])\b/i

/** Il diametro scritto in una descrizione, in mm; null se non c'è, se ce n'è più d'uno, o se non è una barra. */
export function diametroNelTesto(testo: string | undefined | null): number | null {
  if (!testo || NON_BARRA.test(testo)) return null
  // le scorciatoie valgono solo se la riga non ha già un diametro scritto per esteso
  const scritti = [...testo.matchAll(DIAMETRO)]
  const dd = new Set((scritti.length ? scritti : [...testo.matchAll(SCORCIATOIA)]).map((x) => Number(x[1]!.replace(',', '.'))))
  return dd.size === 1 ? [...dd][0]! : null
}

/** La scorciatoia diventa «Ø 16», come si legge nelle stampe; il resto della descrizione non cambia. */
export function scriviDiametro(testo: string): string {
  if (diametroNelTesto(testo) == null || /[Øø]/.test(testo)) return testo
  return testo.replace(SCORCIATOIA, (_x, d: string) => `Ø ${d}`)
}

/** Il diametro di ogni riga: una riga senza descrizione continua quella sopra. */
export function diametri(misure: readonly Pick<MisurazioneRiga, 'descrizione'>[]): (number | null)[] {
  let ultimo: number | null = null
  return misure.map((m) => (ultimo = m.descrizione?.trim() ? diametroNelTesto(m.descrizione) : ultimo))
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
 * quello automatico di prima (`diametroPrima`): un peso scritto a mano o una formula restano.
 */
export function pesoAutomatico(misure: MisurazioneRiga[], i: number, diametroPrima: number | null = null): MisurazioneRiga[] {
  const m = misure[i], d = diametri(misure)[i]
  if (!m || d == null || !diametroAmmesso(d) || m.formule?.h) return misure
  if (m.h != null && !(diametroPrima != null && diametroPrima !== d && m.h === pesoFerro(diametroPrima))) return misure
  return misure.map((x, j) => (j === i ? conPeso(x, pesoFerro(d)) : x))
}

/** Il peso alle righe incollate che non l'hanno. Con tre numeri il terzo è già il peso (finisce in larg.): non si aggiunge. */
export function pesoIncollate(misure: MisurazioneRiga[], da: number, quante: number): MisurazioneRiga[] {
  let out = misure.map((m, i) => (i >= da && i < da + quante && m.descrizione ? { ...m, descrizione: scriviDiametro(m.descrizione) } : m))
  for (let i = da; i < da + quante; i++) if (out[i] && out[i]!.l2 == null && !senzaMisure(out[i]!)) out = pesoAutomatico(out, i)
  return out
}

/** Il peso al metro usato in una riga: H/peso, o la larghezza quando il peso è stato scritto lì. */
export function pesoDellaRiga(m: MisurazioneRiga, d: number | null): { peso: number | null; inLarghezza: boolean } {
  if (m.h != null) return { peso: m.h, inLarghezza: false }
  return d != null && m.l2 != null && vicino(m.l2, pesoFerro(d)) ? { peso: m.l2, inLarghezza: true } : { peso: null, inLarghezza: false }
}

const c2 = (n: number): number => { const x = Math.abs(n) * 100; return (Math.sign(n) * Math.round(Number(x.toPrecision(15)))) / 100 }

/** Quanti metri di barra misura una riga (parti uguali × lunghezza). */
export function sviluppoFerro(m: MisurazioneRiga, d: number | null): number {
  if (senzaMisure(m)) return 0
  return c2((m.n ?? 1) * (m.l1 ?? 1) * (pesoDellaRiga(m, d).inLarghezza ? 1 : m.l2 ?? 1))
}

export interface TotaleFerro {
  /** In mm; null: le righe senza un diametro (reti, profilati, quantità a mano), sotto «vari». */
  diametro: number | null
  lunghezza: number
  /** Kg. */
  peso: number
}
/** I totali per diametro, dal più piccolo, coi «vari» in fondo: la somma dei pesi è quella delle righe. */
export function totaliFerri(misure: readonly MisurazioneRiga[]): TotaleFerro[] {
  const per = new Map<number | null, TotaleFerro>(), dd = diametri(misure)
  misure.forEach((m, i) => {
    if (!m.quantita) return
    const d = dd[i]!, t = per.get(d) ?? { diametro: d, lunghezza: 0, peso: 0 }
    t.peso = c2(t.peso + m.quantita)
    if (d != null) t.lunghezza = c2(t.lunghezza + sviluppoFerro(m, d))
    per.set(d, t)
  })
  return ordina([...per.values()])
}
const ordina = (tt: TotaleFerro[]): TotaleFerro[] => tt.sort((a, b) => (a.diametro ?? Infinity) - (b.diametro ?? Infinity))
/** Più totali in uno: il riepilogo di tutte le voci del ferro. */
export function sommaTotali(elenco: readonly TotaleFerro[][]): TotaleFerro[] {
  const per = new Map<number | null, TotaleFerro>()
  for (const t of elenco.flat()) {
    const x = per.get(t.diametro)
    per.set(t.diametro, x ? { ...x, lunghezza: c2(x.lunghezza + t.lunghezza), peso: c2(x.peso + t.peso) } : { ...t })
  }
  return ordina([...per.values()])
}

/** Che cosa non torna nelle righe di una voce del ferro. */
export interface DifettiFerri { fuoriMisura: { riga: number; diametro: number }[]; senzaPeso: { riga: number; diametro: number }[]; pesoDiverso: { riga: number; diametro: number; peso: number }[] }
/** `scartoPct`: quanto il peso può scostarsi da quello teorico, oltre all'arrotondamento a due decimali. */
export function difettiFerri(misure: readonly MisurazioneRiga[], scartoPct = 1): DifettiFerri {
  const out: DifettiFerri = { fuoriMisura: [], senzaPeso: [], pesoDiverso: [] }, dd = diametri(misure)
  misure.forEach((m, riga) => {
    const diametro = dd[riga]
    if (diametro == null || senzaMisure(m)) return
    if (!diametroAmmesso(diametro)) { out.fuoriMisura.push({ riga, diametro }); return }
    const { peso } = pesoDellaRiga(m, diametro), teorico = pesoFerro(diametro)
    if (peso == null) out.senzaPeso.push({ riga, diametro })
    else if (!vicino(peso, teorico) && Math.abs(peso - teorico) > (teorico * scartoPct) / 100) out.pesoDiverso.push({ riga, diametro, peso })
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
/** L'articolo può essere una voce del ferro: si paga a kg, o lo si è già segnato. */
export const puoEssereFerro = (a: { um?: string; ferro?: boolean }): boolean => !!a.ferro || inKg(a.um)
