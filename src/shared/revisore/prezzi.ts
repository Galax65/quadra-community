/**
 * LE REGOLE SUI PREZZI di un computo aperto: lo stesso codice con due prezzi, prezzari di anni
 * diversi, un nuovo prezzo per una lavorazione che il prezzario ha già, una descrizione cambiata.
 * Le ultime due leggono il prezzario del lavoro, se c'è (ScaffaleControlli). «Prima il
 * prezzario»: un nuovo prezzo si giustifica solo se la voce manca. Modulo PURO.
 */
import type { Candidata, Trovato } from '../lavoro/controlli'
import { type RigaRiferimento, type ScaffaleControlli, anno4, eVerificato, nelloScaffale, prezzariDiRiferimento, unita } from '../lavoro/controllo-prezzario'
import { sigla, type Articolo, type Lavoro, type Prezzario, type Revisione } from '../lavoro/modello'
import { conTutteNelTitolo } from '../prezzari/cerca-simile'
import type { PriceRow } from '../../tools/computo/engine/types'
import { type Taratura, accesa } from './regole'
import { REGISTRO_LAVORO } from './regole-lavoro'
import { DUE, nonIn, testoDi } from './testo'

const euro = (x: number | null): string => (x == null ? 'senza prezzo' : `${DUE.format(x)} €`)
const chiave = (c: string): string => c.trim().toUpperCase()
const base = (r: Revisione, regola: string): Pick<Trovato, 'regola' | 'livello' | 'area' | 'dove'> => ({ regola, livello: REGISTRO_LAVORO.get(regola)!.livello, area: 'computo', dove: r.id })
const usati = (r: Revisione): Articolo[] => { const u = new Set(r.voci.map((v) => v.articolo)); return r.articoli.filter((a) => u.has(a.id)) }

function stessoCodice(r: Revisione): Trovato[] {
  const per = new Map<string, Articolo[]>()
  for (const a of usati(r)) { const k = chiave(a.codice); if (k) per.set(k, [...(per.get(k) ?? []), a]) }
  return [...per.values()].filter((aa) => new Set(aa.map((a) => a.prezzo)).size > 1).map((aa) => ({
    ...base(r, 'prezzi.stesso-codice-prezzi-diversi'), posti: aa.map((a) => ({ articolo: a.id })), che: chiave(aa[0]!.codice), dati: aa.map((a) => a.prezzo).join(' '),
    testo: `${sigla(r.numero)}, ${aa[0]!.codice}: lo stesso codice ha ${aa.length} prezzi (${aa.map((a) => euro(a.prezzo)).join(', ')}).`,
  }))
}

/** L'anno scritto nel codice, come nei prezzari che lo mettono in testa («TOS25_01.A03»): la sigla e l'anno. */
const ANNO_NEL_CODICE = /^([A-Z]{2,5})(\d{2})(?=[_.\-/])/
function annualita(l: Lavoro, r: Revisione): Trovato[] {
  const pz = new Map(l.prezzari.map((p) => [p.id, p])), per = new Map<string, Articolo[]>(), sigle = new Map<string, Set<string>>()
  for (const a of usati(r)) if (a.origine === 'prezzario') {
    const c = ANNO_NEL_CODICE.exec(a.codice.trim().toUpperCase()), p = a.prezzario ? pz.get(a.prezzario) : undefined
    if (c) sigle.set(c[1]!, (sigle.get(c[1]!) ?? new Set()).add(c[2]!))
    const anno = (p && anno4(p.anno)) || (c ? `20${c[2]}` : '')
    if (anno) per.set(anno, [...(per.get(anno) ?? []), a])
  }
  // dal codice solo se la stessa sigla compare con due anni: «ABC12.» può non essere un anno
  const certi = [...per].filter(([anno, aa]) => aa.some((a) => a.prezzario && anno4(pz.get(a.prezzario)?.anno) === anno) || [...sigle.values()].some((s) => s.size > 1 && s.has(anno.slice(2))))
  if (certi.length < 2) return []
  const anni = certi.sort((a, b) => b[1].length - a[1].length || b[0].localeCompare(a[0])), altri = anni.slice(1).flatMap(([, aa]) => aa)
  return [{ ...base(r, 'prezzi.annualita-diverse'), posti: altri.map((a) => ({ articolo: a.id })), dati: anni.map(([k, aa]) => `${k} ${aa.length}`).join(' '),
    testo: `${sigla(r.numero)}: i prezzi vengono da prezzari di anni diversi (${anni.map(([k, aa]) => `${k}: ${aa.length === 1 ? 'un articolo' : `${aa.length} articoli`}`).join(', ')}). Dell'anno meno usato: ${altri.slice(0, 5).map((a) => a.codice).join(', ')}${altri.length > 5 ? '…' : '.'}` }]
}

/* ── contro il prezzario ─────────────────────────────────────────────── */

/** Le voci simili di un articolo in un prezzario: si cercano una volta (l'articolo cambiato è un oggetto nuovo). */
const trovate = new WeakMap<readonly RigaRiferimento[], WeakMap<Articolo, RigaRiferimento[]>>()
function equivalenti(a: Articolo, righe: readonly RigaRiferimento[]): RigaRiferimento[] {
  const per = trovate.get(righe) ?? new WeakMap<Articolo, RigaRiferimento[]>(); trovate.set(righe, per)
  let x = per.get(a)
  if (!x) {
    // con una parola sola («Pozzetto») si trova di tutto; oltre l'unità, il titolo deve avere tutte le parole
    const rr = righe as readonly PriceRow[], um = unita(a.um)
    x = testoDi(a).parole.length < 2 ? [] : conTutteNelTitolo(rr as PriceRow[], a.descrizione).filter((p) => !um || !p.um || unita(p.um) === um).slice(0, MAX_CANDIDATE)
    per.set(a, x)
  }
  return x
}
const MAX_CANDIDATE = 3
const candidata = (x: RigaRiferimento, p: Prezzario): Candidata => ({ codice: x.codice, descrizione: x.desc_short ?? '', um: x.um, prezzo: x.senzaPrezzo ? null : x.prezzo, prezzario: p.nome })

function controIlPrezzario(l: Lavoro, r: Revisione, s: ScaffaleControlli, t?: Taratura): Trovato[] {
  const letti = prezzariDiRiferimento(l, s.disponibili).trovati.flatMap((p) => { const righe = s.righe(p.id); return righe ? [{ p, righe }] : [] })
  if (!letti.length) return []
  const out: Trovato[] = [], np = accesa(REGISTRO_LAVORO.get('prezzi.np-gia-nel-prezzario')!, t), descr = accesa(REGISTRO_LAVORO.get('prezzi.descrizione-cambiata')!, t)
  const aa = usati(r), codici = new Set(aa.map((a) => chiave(a.codice))), per = new Map<string, { x: RigaRiferimento; p: Prezzario }[]>()
  for (const { p, righe } of letti) for (const x of righe) { const k = chiave(x.codice || ''); if (codici.has(k)) per.set(k, [...(per.get(k) ?? []), { x, p }]) }
  for (const a of aa) {
    if (a.sicurezza || eVerificato(a)) continue
    const suoi = per.get(chiave(a.codice)) ?? []
    if (np && a.origine !== 'prezzario') {
      const cc = [...suoi.map(({ x, p }) => candidata(x, p)), ...letti.flatMap(({ p, righe }) => equivalenti(a, righe).map((x) => candidata(x, p)))]
      const uniche = cc.filter((x, i) => cc.findIndex((y) => y.codice === x.codice && y.prezzario === x.prezzario) === i).slice(0, MAX_CANDIDATE)
      if (uniche.length) out.push({ ...base(r, 'prezzi.np-gia-nel-prezzario'), articolo: a.id, candidate: uniche, dati: `${a.descrizione}|${a.um}|${uniche.map((x) => `${x.prezzario} ${x.codice}`).join('|')}`,
        testo: `${sigla(r.numero)}, ${a.codice} «${a.descrizione}» (${euro(a.prezzo)}) non è di prezzario, ma il prezzario ha ${uniche.length === 1 ? 'una voce che le somiglia' : 'voci che le somigliano'}: ${uniche.map((x) => `${x.codice} «${x.descrizione}», ${x.um}, ${euro(x.prezzo)}`).join('; ')}.` })
    }
    if (descr && a.origine === 'prezzario') {
      const suo = a.prezzario ? nelloScaffale(l.prezzari.find((p) => p.id === a.prezzario) ?? { id: a.prezzario, nome: a.prezzario }, letti.map((x) => x.p)) : null
      const rr = suoi.filter((x) => (x.x.desc_short || x.x.declaratoria) && (!suo || x.p.id === suo.id)); if (!rr.length) continue
      // si guardano le parole in più: una descrizione accorciata non dice niente di diverso
      const diversi = rr.map(({ x, p }) => ({ x, p, nuove: nonIn(a.descrizione, `${x.codice} ${x.desc_short ?? ''} ${x.declaratoria ?? ''}`) }))
      if (diversi.some((x) => !x.nuove.length)) continue
      const { x, p, nuove } = diversi[0]!
      out.push({ ...base(r, 'prezzi.descrizione-cambiata'), articolo: a.id, dati: `${a.descrizione}|${x.desc_short ?? ''}`,
        testo: `${sigla(r.numero)}, ${a.codice}: la descrizione dice «${nuove.slice(0, 4).join(', ')}${nuove.length > 4 ? '…' : ''}», che in ${p.nome} non c'è («${x.desc_short || x.declaratoria}»).`,
        ...(rr.length === 1 && x.desc_short ? { correzione: { campo: 'descrizione' as const, adesso: a.descrizione, nuovo: x.desc_short } } : {}) })
    }
  }
  return out
}

/** Le regole sui prezzi di una revisione aperta. */
export function controlliPrezzi(l: Lavoro, r: Revisione, s?: ScaffaleControlli, t?: Taratura): Trovato[] {
  return [...stessoCodice(r), ...annualita(l, r), ...(s ? controIlPrezzario(l, r, s, t) : [])]
}
