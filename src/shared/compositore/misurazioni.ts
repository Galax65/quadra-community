/**
 * COMPUTO METRICO — misurazioni multi-riga per una voce di carrello, stile
 * Ogni riga è un prodotto di fino a 4 fattori liberi (L1×L2×H×n,
 * tipico lunghezza×larghezza×altezza×numero-di-elementi) con una descrizione
 * libera (es. "piano terra", "corridoio nord"); più righe si sommano per la
 * quantità totale della voce. Un fattore `n` negativo è la detrazione tipica
 * (es. vani porta da sottrarre da una superficie muraria).
 *
 * Modulo PURO (nessun DOM), condiviso accanto a `cart-item.ts`/`analisi-prezzi.ts`.
 */
import { importoQta } from '../importo'
import type { LegamePdf } from '../tavole/tavole'

export interface MisurazioneRiga {
  descrizione?: string
  l1?: number | null
  l2?: number | null
  h?: number | null
  n?: number | null
  /** Prodotto dei fattori presenti (assenti = 1, non 0); negativo = detrazione. */
  quantita: number
  /**
   * Formule originali dei fattori quando non sono un numero semplice (es. par.ug.
   * «12+250+65»): si stampano accanto alla misura e si riscrivono nell'XPWE.
   */
  formule?: Partial<Record<'n' | 'l1' | 'l2' | 'h', string>>
  /** «Vedi voce»: chiave della voce di computo la cui quantità diventa il fattore L1. */
  vediVoce?: string
  /**
   * PARTITE DEL LIBRETTO. Le righe di misura di una voce possono essere più
   * iscrizioni distinte del libretto («partite»): ognuna ha il suo importo,
   * arrotondato al centesimo, e l'importo della voce è la loro somma — come
   * negli atti, dove il registro riporta gli importi delle partite del
   * libretto e il SAL somma quelli del registro. Una partita nuova comincia:
   *  - con una riga segnata `nuovaPartita` (l'import XPWE segna ogni partita
   *    del file);
   *  - dove cambia il SAL di iscrizione (`sal`): le misure aggiunte in un SAL
   *    nuovo sono un'iscrizione nuova, non un pezzo di quelle già emesse.
   * Senza segni né SAL diversi la voce è una partita sola: l'importo è
   * quantità × prezzo, come sempre.
   */
  nuovaPartita?: boolean
  /** SAL in cui la riga è stata iscritta (lo segna il SAL successivo quando la eredita). */
  sal?: number
  /**
   * La riga viene dal MODELLO BIM (shared/bim/modello.ts): l'elemento (GUID),
   * lo strato se misura uno strato, il metodo di misura. «Aggiorna dal
   * modello» rilegge da qui la quantità.
   */
  bim?: { guid: string; strato?: string; metodo: string; col?: ('n' | 'l1' | 'l2' | 'h')[]; nota?: string; soglia?: number; vano?: string }
  /**
   * La riga viene da una MISURA SU UNA TAVOLA PDF (shared/tavole/tavole.ts): si
   * rilegge da sola quando la misura si ritocca o la scala della pagina cambia.
   */
  pdf?: LegamePdf
}

/** Le partite del libretto di una voce: gruppi di righe consecutive (vedi `nuovaPartita`). */
export function partiteDelLibretto<T extends Pick<MisurazioneRiga, 'nuovaPartita' | 'sal'>>(misure: T[]): T[][] {
  const out: T[][] = []
  misure.forEach((m, i) => {
    const prima = misure[i - 1]
    if (!out.length || m.nuovaPartita || (prima && (prima.sal ?? 0) !== (m.sal ?? 0))) out.push([])
    out[out.length - 1]!.push(m)
  })
  return out
}

/**
 * IMPORTO DELLE MISURE di una voce: la somma degli importi delle sue partite,
 * ognuno arrotondato al centesimo (quantità della partita × prezzo). Con una
 * partita sola è quantità × prezzo. È il solo modo in cui Quadra ricava un
 * importo dalle righe di misura: griglia, SAL, registro e certificato
 * dicono lo stesso numero.
 */
export function importoMisure(misure: MisurazioneRiga[], prezzo: number | null | undefined, um?: string | null): number {
  let tot = 0
  for (const p of partiteDelLibretto(misure)) tot += importoQta(sommaMisurazioni(p), prezzo, um)
  return round2(tot)
}

const round2 = (n: number): number => { const x = Math.abs(n) * 100; return Math.sign(n) * Math.round(Number(x.toPrecision(15))) / 100 }

/**
 * Prodotto dei fattori presenti: un fattore assente/null NON azzera il
 * risultato (altrimenti valorizzare solo L1 darebbe sempre 0) — si comporta
 * come 1, esattamente come le colonne vuote in `PRODUCT(E:H)`.
 */
export function calcolaRigaMisurazione(r: Pick<MisurazioneRiga, 'l1' | 'l2' | 'h' | 'n'>): number {
  const fattori = [r.l1, r.l2, r.h, r.n].filter((f): f is number => f != null && Number.isFinite(f))
  if (!fattori.length) return 0
  return round2(fattori.reduce((p, f) => p * f, 1))
}

/** Somma algebrica delle `quantita` delle righe (le detrazioni sottraggono naturalmente). */
export function sommaMisurazioni(righe: MisurazioneRiga[] | undefined | null): number {
  if (!righe || !righe.length) return 0
  return round2(righe.reduce((s, r) => s + (r.quantita || 0), 0))
}
