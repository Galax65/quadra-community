/**
 * LE TABELLE DEI COMPENSI DEI CONSULENTI D'UFFICIO (D.M. 30/05/2002, in attuazione della L. 319/1980 e
 * poi del D.P.R. 115/2002 art. 50), solo per le materie tecniche. Trascritte dal testo del Ministero
 * della Giustizia (Gazzetta Ufficiale n. 182 del 05/08/2002), rilette il 26/12/2026.
 *
 * Ogni TABELLA ha la sua data. Il D.P.R. 115/2002 (art. 54) vuole un adeguamento ogni tre anni, mai
 * fatto; il TAR Lazio (n. 14327/2026) lo ha ordinato. Quando esce il decreto si AGGIUNGE una tabella
 * in fondo: una parcella ricorda la sua, e quelle già fatte non cambiano.
 *
 * La vacazione è una sola: la riduzione a 8,15 € per quelle dopo la prima è caduta con la Corte
 * costituzionale n. 16/2025.
 *
 * PURO.
 */
/** Uno scaglione: fino a quale valore, e le percentuali minima e massima. */
export type Scaglione = readonly [fino: number, min: number, max: number]
export interface MateriaCtu {
  id: string
  art: string
  nome: string
  /** A percentuale, sul valore della controversia o sull'importo stimato. */
  scaglioni?: readonly Scaglione[]
  /** «In ogni caso dovuto». */
  minimo?: number
  /** Fra un minimo e un massimo, in euro. */
  da?: number
  a?: number
  /** L'estimo ha la stima sommaria (metà) e il semplice giudizio di stima (due terzi in meno). */
  stima?: true
}
export interface TabellaCtu { id: string; nome: string; vacazione: number; materie: readonly MateriaCtu[] }

export const TABELLE_CTU: readonly TabellaCtu[] = [{
  id: '2002', nome: 'D.M. 30/05/2002', vacazione: 14.68,
  materie: [
    { id: 'costruzioni', art: 'art. 11', nome: 'Costruzioni edilizie, impianti, strade, opere idrauliche e strutture', minimo: 145.12, scaglioni: [
      [5164.57, 6.5686, 13.1531], [10329.14, 4.6896, 9.3951], [25822.84, 3.7580, 7.5160], [51645.69, 2.8106, 5.6370], [103291.38, 1.8790, 3.7580], [258228.45, 0.9316, 1.8790], [516456.90, 0.2353, 0.4705]] },
    { id: 'estimo', art: 'art. 13', nome: 'Estimo', minimo: 145.12, stima: true, scaglioni: [
      [5164.57, 1.0264, 2.0685], [10329.14, 0.9316, 1.8790], [25822.84, 0.8369, 1.6895], [51645.69, 0.5684, 1.1211], [103291.38, 0.3790, 0.7579], [258228.45, 0.2842, 0.5684], [516456.90, 0.0474, 0.0947]] },
    { id: 'verifiche', art: 'art. 12 c. 1', nome: 'Rispondenza a progetto, contratto e norme, collaudo, misura e contabilità, revisione dei prezzi', da: 145.12, a: 970.42 },
    { id: 'rilievi', art: 'art. 12 c. 2', nome: 'Rilievi topografici, planimetrici e altimetrici, di strade, fabbricati e aree', da: 145.12, a: 970.42 },
    { id: 'gestioni', art: 'art. 16', nome: 'Tabelle millesimali e spese condominiali, affitti, danni da incendio e grandine', da: 145.12, a: 970.42 },
    { id: 'geologia', art: 'art. 19', nome: 'Geologia applicata, idrogeologia, stabilità dei pendii', da: 241.70, a: 4852.11 },
    { id: 'acustica', art: 'art. 28 c. 3', nome: 'Inquinamento acustico', da: 48.03, a: 484.95 },
  ],
}]
export const TABELLA_CTU_VIGENTE = TABELLE_CTU.at(-1)!.id
