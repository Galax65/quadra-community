/**
 * LE MODIFICHE AL QUADRO ECONOMICO, una alla volta: le stesse per il quadro di un computo o di una
 * perizia (Lavoro) e per quello scritto a mano (Documenti, «Dati per i documenti»). Ognuna rende il
 * quadro nuovo e, se serve, che cosa dire. Un valore che non si legge è un errore, a parole.
 *
 * PURO.
 */
import { leggiNumeroTesto } from './campo-numero'
import { type QuadroEconomico, integraRighe, inserisciRighe, riferimentiBase, righeBTipiche, righeDifferenza, righeIvaPerCategoria, togliRiga } from './quadro-economico'

export const AZIONI_QUADRO = ['riga', 'nuova', 'togli', 'sposta', 'tipiche', 'differenza', 'fisso', 'iva-categorie'] as const
export type AzioneQuadro = (typeof AZIONI_QUADRO)[number]
export const CAMPI_RIGA_QE = ['descrizione', 'tipo', 'valore', 'base'] as const
export interface ModificaQuadro { azione: AzioneQuadro; /** La riga (riga, togli, sposta). */ i?: number; /** Il campo della riga. */ campo?: string; /** Il testo; per «sposta» −1 o 1. */ valore?: string; /** Le categorie dei lavori («iva-categorie»). */ categorie?: string[] }
export interface EsitoQuadro { qe: QuadroEconomico; avviso?: string }

const numero = (t: string): number => { const n = leggiNumeroTesto(t || '0'); if (n == null || !Number.isFinite(n)) throw new Error('Numero non valido'); return n }

function cambiaRiga(q: QuadroEconomico, i: number, campo: string, testo: string): EsitoQuadro {
  const righeB = q.righeB.map((x) => ({ ...x })), r = righeB[i]
  if (!r) throw new Error('Riga non trovata')
  let avviso: string | undefined
  if (campo === 'valore') r.valore = numero(testo)
  else if (campo === 'tipo') {
    r.tipo = testo === 'percentuale' || testo === 'differenza' ? testo : 'importo'
    if (r.tipo === 'percentuale' && !r.base) r.base = 'A'
    if (r.tipo !== 'percentuale') r.base = undefined
    if (r.tipo !== 'importo') r.parcella = undefined
    if (r.tipo === 'differenza') {
      // una riga sola per differenza: le altre tornano importi
      for (const x of righeB) if (x !== r && x.tipo === 'differenza') { x.tipo = 'importo'; x.valore = 0 }
      r.valore = 0
      if (!q.totaleFisso) avviso = 'Per differenza: scrivi il totale fisso dell\'intervento'
    }
  } else if (campo === 'descrizione' || campo === 'base') r[campo] = testo
  else throw new Error(`Campo sconosciuto: ${campo}`)
  return { qe: { ...q, righeB }, ...(avviso ? { avviso } : {}) }
}

/** Una riga su (−1) o giù (+1): una base che rimanda a una riga dopo la segnala il quadro. */
function sposta(q: QuadroEconomico, i: number, d: number): EsitoQuadro {
  const j = i + d
  if (!q.righeB[i] || !q.righeB[j] || Math.abs(d) !== 1) return { qe: q }
  const righeB = [...q.righeB]; [righeB[i], righeB[j]] = [righeB[j]!, righeB[i]!]
  return { qe: { ...q, righeB } }
}

/** Le righe tipiche: quelle che ci sono già (stessa descrizione) si rifanno al loro posto, le altre si aggiungono. */
function tipiche(q: QuadroEconomico): EsitoQuadro {
  const ivaGia = q.righeB.some((r) => /^iva sui lavori\b/i.test(r.descrizione.trim())), diffGia = q.righeB.some((r) => r.tipo === 'differenza')
  // le spese tecniche prese da una parcella ci sono già, con cassa e IVA: le generiche no
  const speseGia = q.righeB.some((r) => r.parcella)
  const nuove = righeBTipiche().filter((r) => !(ivaGia && /^iva sui lavori\b/i.test(r.descrizione)) && !(diffGia && r.tipo === 'differenza') && !(speseGia && /spese tecniche/i.test(r.descrizione)))
  return { qe: { ...q, righeB: integraRighe(q.righeB, nuove) }, avviso: 'Righe tipiche: quelle che c\'erano già sono rifatte al loro posto, le altre aggiunte' }
}

/** Imprevisti e arrotondamenti per differenza, in fondo: le righe di imprevisti scritte prima le lasciano il posto. */
function differenza(q: QuadroEconomico): EsitoQuadro {
  const prima = q.righeB.filter((r) => /imprevist|arrotondament/i.test(r.descrizione) && r.tipo !== 'differenza' && !q.righeB.some((x) => riferimentiBase(x.base).some((t) => t.toUpperCase() === r.codice.toUpperCase()) && x.tipo === 'percentuale'))
  return {
    qe: { ...q, righeB: integraRighe(q.righeB.filter((r) => !prima.includes(r)), righeDifferenza()) },
    avviso: `${prima.length ? `Tolte ${prima.map((r) => `«${r.descrizione}»`).join(', ')}: ` : ''}${q.totaleFisso ? 'imprevisti e arrotondamenti prendono quello che manca al totale fisso' : 'scrivi il totale fisso dell\'intervento'}`,
  }
}

function fisso(q: QuadroEconomico, testo: string): EsitoQuadro {
  const n = testo ? numero(testo) : null
  if (n != null && n <= 0) throw new Error('Numero non valido')
  return { qe: { ...q, totaleFisso: n }, ...(n != null && !q.righeB.some((r) => r.tipo === 'differenza') ? { avviso: 'Totale fisso: aggiungi una riga per differenza (imprevisti, arrotondamento) per farlo tornare' } : {}) }
}

/** Una riga di IVA per ogni categoria, al 10%, al posto delle IVA sui lavori di prima (su A o sulle categorie): niente doppioni. */
export function ivaPerCategoria(q: QuadroEconomico, categorie: string[]): EsitoQuadro {
  const nuove = righeIvaPerCategoria(Object.fromEntries(categorie.map((c) => [c, 0])))
  const vecchie = q.righeB.filter((r) => /^iva sui lavori\b/i.test(r.descrizione.trim()) && r.tipo === 'percentuale' && riferimentiBase(r.base).every((t) => /^(a|a1|a2)$/i.test(t) || /^cat:/i.test(t)))
  const restano = q.righeB.filter((r) => !vecchie.includes(r)), dove = q.righeB.findIndex((r) => vecchie.includes(r))
  // al posto della prima IVA tolta, con codici provvisori unici: il salvataggio rinumera e i rimandi seguono
  const righeB = dove < 0 ? integraRighe(q.righeB, nuove, { sostituisci: false }) : [...restano.slice(0, dove), ...nuove.map((r, i) => ({ ...r, codice: `IVACAT${i + 1}` })), ...restano.slice(dove)]
  return { qe: { ...q, righeB }, avviso: 'Una riga di IVA per categoria, al 10%: cambia l\'aliquota dove serve' }
}

export function modificaQuadro(q: QuadroEconomico, m: ModificaQuadro): EsitoQuadro {
  const t = String(m.valore ?? '').trim(), i = m.i ?? -1
  switch (m.azione) {
    case 'riga': return cambiaRiga(q, i, m.campo ?? '', t)
    // una riga libera nuova va prima delle righe per differenza, che chiudono il quadro
    case 'nuova': return { qe: { ...q, righeB: inserisciRighe(q.righeB, [{ codice: 'N1', descrizione: '', tipo: 'importo', valore: 0 }]) } }
    case 'togli': {
      const { righe, tolte } = togliRiga(q.righeB, i)
      return { qe: { ...q, righeB: righe }, ...(tolte.length > 1 ? { avviso: `Tolte anche le righe che si calcolavano solo su di lei: ${tolte.slice(1).map((x) => `«${x}»`).join(', ')}` } : {}) }
    }
    case 'sposta': return sposta(q, i, Number(t))
    case 'tipiche': return tipiche(q)
    case 'differenza': return differenza(q)
    case 'fisso': return fisso(q, t)
    case 'iva-categorie':
      if (!m.categorie?.length) throw new Error('I lavori non sono divisi per categoria')
      return ivaPerCategoria(q, m.categorie)
  }
}
