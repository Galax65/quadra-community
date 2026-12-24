/**
 * GLI ARTICOLI CONTRO IL PREZZARIO: un articolo segnato «prezzario» deve avere, nel prezzario
 * che dichiara, quel codice, quel prezzo e quell'unità di misura. Per ogni revisione APERTA e
 * ogni articolo usato si dice che cosa non torna; quello che l'utente ha «verificato», con una
 * nota, non torna finché prezzo e codice restano gli stessi. Un prezzario che non è installato
 * non si può leggere: una nota sola, «controllo non eseguito». Modulo PURO: le righe dei
 * prezzari le porta chi chiama (la pagina dei controlli, il server dell'assistente).
 */
import type { Trovato } from './controlli'
import { conRevisioneAperta, sigla, type Articolo, type Lavoro, type Prezzario, type Revisione } from './modello'

/** Una riga di prezzario, nei campi che servono (PriceRow li ha tutti). */
export interface RigaRiferimento { codice: string; um: string; prezzo: number; senzaPrezzo?: boolean; desc_short?: string; declaratoria?: string }

export interface ScaffaleControlli {
  /** I prezzari che ci sono qui. */
  disponibili: Prezzario[]
  /** Le voci di uno di quelli; null se non si riesce a leggerlo. */
  righe: (id: string) => readonly RigaRiferimento[] | null
}

const parole = (s: string): string[] => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
export const anno4 = (s?: string): string => /20\d{2}/.exec(s ?? '')?.[0] ?? ''

/** Il prezzario dello scaffale che è lo stesso: per id, o per regione e anno (importato con un altro nome). */
export function nelloScaffale(p: Prezzario, qui: Prezzario[]): Prezzario | null {
  const suo = qui.find((x) => x.id === p.id)
  if (suo) return suo
  const r = parole(p.regione ?? '').join(' '), a = anno4(p.anno)
  return r && a ? qui.find((x) => parole(x.regione ?? '').join(' ') === r && anno4(x.anno) === a) ?? null : null
}

/** I prezzari nominati nei dati generali («Prezzario regionale FVG 2026»): la regione e l'anno sono nel testo. */
function dalTesto(testo: string, qui: Prezzario[]): Prezzario[] {
  const t = parole(testo), a = anno4(testo)
  if (!a) return []
  const sigle = (r: string[]): boolean => r[0] === 'friuli' && t.includes('fvg')
  return qui.filter((p) => {
    const r = parole(p.regione ?? '').filter((w) => w.length >= 4)
    return anno4(p.anno) === a && r.length > 0 && (r.every((w) => t.includes(w)) || sigle(r))
  })
}

/** I prezzari con cui si controlla un lavoro: quelli da cui ha preso le voci, o quello scritto nei dati generali. */
export function prezzariDiRiferimento(l: Lavoro, qui: Prezzario[]): { trovati: Prezzario[]; assenti: Prezzario[] } {
  const citati = new Map(l.prezzari.map((p) => [p.id, p]))
  for (const r of l.revisioni) if (r.stato === 'aperta') for (const a of r.articoli) if (a.prezzario && !citati.has(a.prezzario)) citati.set(a.prezzario, { id: a.prezzario, nome: a.prezzario.replace(/^(pkg|arc):/, '') })
  const trovati = new Map<string, Prezzario>(), assenti: Prezzario[] = []
  for (const p of citati.values()) { const x = nelloScaffale(p, qui); if (x) trovati.set(x.id, x); else assenti.push(p) }
  if (!citati.size) for (const x of dalTesto(l.dati.prezzario ?? '', qui)) trovati.set(x.id, x)
  return { trovati: [...trovati.values()], assenti }
}

const chiave = (c: string): string => c.trim().toUpperCase()
/** L'unità scritta in modi diversi: «m²», «mq», «m2» sono la stessa. */
export const unita = (u: string): string => {
  const x = u.toLowerCase().replace(/²/g, '2').replace(/³/g, '3').replace(/[\s.]/g, '')
  return ({ mq: 'm2', mc: 'm3', ml: 'm', cadauno: 'cad', cadauna: 'cad', n: 'cad', nr: 'cad', acorpo: 'corpo', ore: 'h', ora: 'h' } as Record<string, string>)[x] ?? x
}
const euro = (n: number): string => `${n.toLocaleString('it-IT', { minimumFractionDigits: 2 })} €`

/** L'utente l'ha guardato, e da allora codice e prezzo non sono cambiati. */
export const eVerificato = (a: Articolo): boolean => !!a.verificato && chiave(a.verificato.codice) === chiave(a.codice) && (a.verificato.prezzo ?? null) === (a.prezzo ?? null)

/** Segna un articolo come verificato, con la nota di chi l'ha guardato (per esempio la fonte del prezzo). */
export function segnaVerificato(l: Lavoro, revId: string, artId: string, nota: string, data: string): Lavoro {
  if (!nota.trim()) throw new Error('Scrivi una nota: per esempio da dove viene il prezzo')
  return conRevisioneAperta(l, revId, (r) => ({
    ...r, articoli: r.articoli.map((a) => (a.id === artId ? { ...a, verificato: { codice: a.codice, prezzo: a.prezzo, nota: nota.trim(), data } } : a)),
  }))
}

const daControllare = (r: Revisione): Articolo[] => {
  const usati = new Set(r.voci.map((v) => v.articolo))
  return r.articoli.filter((a) => usati.has(a.id) && a.origine === 'prezzario' && !!a.codice.trim() && !eVerificato(a))
}

/** Che cosa non torna di un articolo, fra le righe col suo codice; null se una riga lo conferma. `prezzo`: quello del prezzario, se il rimedio è uno solo. */
function motivo(a: Articolo, rr: { riga: RigaRiferimento; p: Prezzario }[]): { testo: string; prezzo?: number } | null {
  const umDiversa = (x: RigaRiferimento): boolean => !!x.um && !!a.um && unita(x.um) !== unita(a.um)
  const prezzoDiverso = (x: RigaRiferimento): boolean => a.prezzo != null && (!!x.senzaPrezzo || Math.abs(a.prezzo - x.prezzo) >= 0.005)
  if (rr.some(({ riga }) => !umDiversa(riga) && !prezzoDiverso(riga))) return null
  const { riga, p } = rr.find(({ riga: x }) => !prezzoDiverso(x)) ?? rr.find(({ riga: x }) => !x.senzaPrezzo) ?? rr[0]!
  const out: string[] = []
  if (prezzoDiverso(riga)) out.push(riga.senzaPrezzo
    ? `in ${p.nome} questa voce non ha un prezzo: il prezzo a computo non ha una fonte (${euro(a.prezzo!)})`
    : `il prezzo a computo è ${euro(a.prezzo!)}, in ${p.nome} è ${euro(riga.prezzo)}`)
  if (umDiversa(riga)) out.push(`l'unità di misura a computo è «${a.um}», in ${p.nome} è «${riga.um}»`)
  const sicuro = rr.length === 1 && prezzoDiverso(riga) && !riga.senzaPrezzo && !umDiversa(riga)
  return { testo: out.join('; '), ...(sicuro ? { prezzo: riga.prezzo } : {}) }
}

/** Il controllo delle revisioni aperte contro i prezzari dello scaffale. */
export function controlliPrezzario(l: Lavoro, s: ScaffaleControlli): Trovato[] {
  const rev = l.revisioni.filter((r) => r.stato === 'aperta').map((r) => ({ r, aa: daControllare(r) })).filter((x) => x.aa.length)
  if (!rev.length) return []
  const { trovati, assenti } = prezzariDiRiferimento(l, s.disponibili)
  const codici = new Set(rev.flatMap((x) => x.aa.map((a) => chiave(a.codice))))
  const per = new Map<string, { riga: RigaRiferimento; p: Prezzario }[]>(), letti: Prezzario[] = []
  for (const p of trovati) {
    const righe = s.righe(p.id)
    if (!righe) { assenti.push(p); continue }
    letti.push(p)
    for (const riga of righe) { const c = chiave(riga.codice || ''); if (codici.has(c)) per.set(c, [...(per.get(c) ?? []), { riga, p }]) }
  }
  const out: Trovato[] = []
  let saltati = 0
  for (const { r, aa } of rev) for (const a of aa) {
    // l'articolo dice da quale prezzario viene: si guarda quello, se è qui
    const suo = a.prezzario ? nelloScaffale(l.prezzari.find((p) => p.id === a.prezzario) ?? { id: a.prezzario, nome: a.prezzario }, letti) : null
    if (!letti.length || (a.prezzario && !suo)) { saltati++; continue }
    const rr = (per.get(chiave(a.codice)) ?? []).filter((x) => !suo || x.p.id === suo.id)
    if (!rr.length && !suo && assenti.length) { saltati++; continue } // potrebbe essere in quello che manca
    const m = rr.length ? motivo(a, rr) : { testo: `il codice non c'è in ${(suo ? [suo] : letti).map((p) => p.nome).join(', né in ')}` }
    if (m) out.push({ regola: rr.length ? 'prezzi.diverso-dal-prezzario' : 'prezzi.codice-non-nel-prezzario', livello: 'avviso', area: 'computo', dove: r.id, articolo: a.id, testo: `${sigla(r.numero)}, ${a.codice}: ${m.testo}.`,
      ...(m.prezzo != null ? { correzione: { campo: 'prezzo' as const, adesso: a.prezzo, nuovo: m.prezzo } } : {}) })
  }
  if (saltati) out.push({
    regola: 'prezzi.prezzario-non-letto', livello: 'nota', area: 'computo',
    testo: `Prezzi e prezzario: controllo non eseguito${letti.length ? ` per ${saltati === 1 ? 'un articolo' : `${saltati} articoli`}` : ''}. ${assenti.length ? `Su questo computer non c'è ${assenti.map((p) => p.nome).join(', ')}` : 'Il lavoro non dice quale prezzario usa, o qui non è installato'}.`,
  })
  return out
}
