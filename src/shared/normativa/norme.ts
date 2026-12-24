/**
 * IL REGISTRO DELLE NORME che Quadra cita: l'atto, che cosa regola, dove si legge, e quando è stato
 * controllato. Due controlli diversi, che non si confondono:
 *  - `vigente`: il giorno in cui si è visto sulla fonte ufficiale che l'atto è in vigore;
 *  - `letti`: gli articoli letti sul testo vigente, con il giorno.
 * Un atto senza `vigente` è «da verificare»: Quadra lo cita, ma nessuno l'ha ricontrollato qui.
 *
 * Un atto nuovo citato nel codice va aggiunto qui: tests/shared/norme.test.ts legge i sorgenti e
 * dice quali mancano. Note legali mostra l'elenco. Modulo PURO.
 */

export interface ArticoloLetto { art: string; che: string; il: string }
export interface Norma {
  /** Come si cita: «D.Lgs. 36/2023». */
  cita: string
  /** Altri modi in cui i testi lo scrivono: il numero o la data («24/11/2025»). */
  anche?: string[]
  che: string
  /** La fonte ufficiale, se ha un indirizzo stabile. */
  fonte?: string
  vigente?: string
  letti?: ArticoloLetto[]
  nota?: string
  abrogata?: true
}

const OGGI = '24/12/2026'
const nir = (urn: string): string => `https://www.normattiva.it/uri-res/N2Ls?urn:nir:${urn}`
const dlgs = (d: string, n: number): string => nir(`stato:decreto.legislativo:${d};${n}`)
const dpr = (d: string, n: number): string => nir(`stato:decreto.del.presidente.della.repubblica:${d};${n}`)
const v = (cita: string, che: string, fonte: string, altro: Partial<Norma> = {}): Norma => ({ cita, che, fonte, vigente: OGGI, ...altro })
const daVedere = (cita: string, che: string, altro: Partial<Norma> = {}): Norma => ({ cita, che, ...altro })
const letto = (art: string, che: string, il = OGGI): ArticoloLetto => ({ art, che, il })

export const NORME: readonly Norma[] = [
  v('D.Lgs. 36/2023', 'Codice dei contratti pubblici', dlgs('2023-03-31', 36), { letti: [
    letto('art. 41 cc. 13 e 14', 'prezzari, costi della manodopera e ribasso'),
    letto('art. 60', 'revisione dei prezzi'),
    letto('art. 120', 'modifiche del contratto e varianti'),
    letto('All. I.7 artt. 6 e 6-bis', 'elaborati del PFTE; studio di fattibilità per la finanza di progetto'),
    letto('All. I.14 artt. 1–6', 'prezzari regionali: validità, analisi, spese generali'),
    letto('All. II.2-bis', 'revisione dei prezzi: TOL, indice sintetico, SAL revisionale'),
  ] }),
  v('D.Lgs. 209/2024', 'Correttivo del Codice dei contratti', dlgs('2024-12-31', 209)),
  daVedere('D.D. MIT 743/2026', 'Adotta i venti indici di costo delle TOL', { letti: [letto('artt. 1 e 2', 'indici ISTAT; vale per le procedure avviate da quando il decreto è efficace')], nota: 'atto del Ministero, letto nella copia pubblicata dall\'ANCE; efficace dal 27/04/2026' }),
  v('D.Lgs. 81/2008', 'Salute e sicurezza sul lavoro', dlgs('2008-04-09', 81), { letti: [
    letto('art. 90', 'obblighi del committente, coordinatori'),
    letto('art. 99', 'notifica preliminare: anche alla cassa edile (c. 1.1)'),
    letto('All. XV punto 4.1', 'stima dei costi della sicurezza'),
  ] }),
  v('D.P.R. 380/2001', 'Testo unico dell\'edilizia', dpr('2001-06-06', 380)),
  v('D.Lgs. 42/2004', 'Codice dei beni culturali e del paesaggio', dlgs('2004-01-22', 42)),
  { cita: 'D.Lgs. 50/2016', che: 'Il Codice dei contratti di prima', fonte: dlgs('2016-04-18', 50), abrogata: true, nota: 'abrogato: vale solo per i lavori partiti con le sue regole' },
  v('D.M. 37/2008', 'Impianti negli edifici', nir('ministero.sviluppo.economico:decreto:2008-01-22;37')),
  daVedere('D.M. 49/2018', 'Linee guida sul direttore dei lavori', { fonte: nir('ministero.infrastrutture.e.trasporti:decreto:2018-03-07;49'), nota: 'nato con il Codice di prima: da verificare se le citazioni negli atti vanno portate all\'All. II.14' }),
  daVedere('D.M. 17/06/2016', 'Corrispettivi a base di gara'),
  daVedere('D.M. 05/11/2001', 'Costruzione delle strade', { anche: ['6792/2001'] }),
  daVedere('D.M. 22/04/2004', 'Modifica le norme per la costruzione delle strade'),
  daVedere('D.M. 02/03/2018', 'Glossario dell\'edilizia libera'),
  daVedere('L.R. FVG 19/2009', 'Codice regionale dell\'edilizia', { anche: ['11/11/2009'] }),
  daVedere('L.R. Veneto 61/1985', 'Assetto e uso del territorio', { letti: [letto('art. 79 bis', 'accesso alle coperture', '22/12/2026')] }),
  daVedere('L.R. Veneto 11/2004', 'Governo del territorio', { letti: [letto('art. 42 bis', 'cambi di destinazione d\'uso', '22/12/2026')] }),
  daVedere('L.R. Veneto 27/2003', 'Lavori pubblici e costruzioni in zona sismica', { letti: [letto('art. 66', 'sismica', '22/12/2026')] }),
  daVedere('L.R. Veneto 19/2021', 'Veneto cantiere veloce', { letti: [letto('art. 2', 'SCIA alternativa al permesso', '22/12/2026')] }),
  daVedere('L.R. Veneto 29/2019', 'Modifica la L.R. 61/1985 (coperture)'),
  daVedere('L.R. Veneto 7/2021', 'Modifica la L.R. 27/2003 (sismica)'),
  daVedere('L.R. Veneto 6/2025', 'Modifica la L.R. 11/2004 (cambi d\'uso)'),
  daVedere('L.P. Trento 15/2015', 'Governo del territorio', { nota: 'normativa in arrivo: non si può ancora scegliere' }),
  daVedere('L.P. Bolzano 9/2018', 'Territorio e paesaggio', { nota: 'normativa in arrivo: non si può ancora scegliere' }),
]

const per = new Map(NORME.map((n) => [n.cita, n]))
/** La citazione di un articolo, dal registro: «art. 60 D.Lgs. 36/2023». Un atto che non c'è è un errore. */
export function cita(atto: string, art: string): string {
  if (!per.has(atto)) throw new Error(`Norma fuori dal registro: ${atto}`)
  return `${art} ${atto}`
}
/** Il giorno in cui si sono letti quegli articoli sul testo vigente. */
export function lettaIl(atto: string, art: string): string {
  const x = per.get(atto)?.letti?.find((l) => l.art === art)
  if (!x) throw new Error(`Articolo non letto: ${art} ${atto}`)
  return x.il
}
