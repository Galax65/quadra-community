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
const legge = (d: string, n: number): string => nir(`stato:legge:${d};${n}`)
const dl = (d: string, n: number): string => nir(`stato:decreto.legge:${d};${n}`)
const v = (cita: string, che: string, fonte: string, altro: Partial<Norma> = {}): Norma => ({ cita, che, fonte, vigente: OGGI, ...altro })
const daVedere = (cita: string, che: string, altro: Partial<Norma> = {}): Norma => ({ cita, che, ...altro })
const letto = (art: string, che: string, il = OGGI): ArticoloLetto => ({ art, che, il })

export const NORME: readonly Norma[] = [
  v('D.Lgs. 36/2023', 'Codice dei contratti pubblici', dlgs('2023-03-31', 36), { letti: [
    letto('art. 41 cc. 13 e 14', 'prezzari, costi della manodopera e ribasso'),
    letto('art. 41 cc. 5 e 5-bis', 'PFTE semplificato per le manutenzioni', '26/12/2026'),
    letto('art. 60', 'revisione dei prezzi'),
    letto('art. 120', 'modifiche del contratto e varianti', '26/12/2026'),
    letto('art. 121 c. 8', 'proroga: istanza dell\'esecutore, decisione del RUP entro trenta giorni', '26/12/2026'),
    letto('All. I.7 artt. 6 e 6-bis', 'elaborati del PFTE; studio di fattibilità per la finanza di progetto'),
    letto('All. I.7 art. 6 c. 8-bis', 'elaborati del PFTE semplificato', '26/12/2026'),
    letto('All. I.14 artt. 1–6', 'prezzari regionali: validità, analisi, spese generali'),
    letto('All. II.2-bis', 'revisione dei prezzi: TOL, indice sintetico, SAL revisionale'),
    letto('art. 116', 'collaudo: termini, collaudatori e incompatibilità, carattere provvisorio per due anni; certificato di regolare esecuzione', '26/12/2026'),
    letto('All. II.14 artt. 3, 5 e 13–28', 'consegna dei lavori, varianti, collaudo, saldo, certificato di regolare esecuzione', '26/12/2026'),
    letto('All. II.14 art. 4', 'accettazione e rifiuto dei materiali', '26/12/2026'),
    letto('All. II.18 artt. 3 e 12–25', 'lavori su beni culturali: elaborati, scheda tecnica, varianti, collaudo, perizia di spesa, consuntivo scientifico', '26/12/2026'),
    letto('All. I.12', 'opere di urbanizzazione a scomputo', '26/12/2026'),
    letto('art. 119', 'subappalto: autorizzazione della stazione appaltante', '26/12/2026'),
  ] }),
  v('D.Lgs. 209/2024', 'Correttivo del Codice dei contratti', dlgs('2024-12-31', 209)),
  daVedere('D.D. MIT 743/2026', 'Adotta i venti indici di costo delle TOL', { letti: [letto('artt. 1 e 2', 'indici ISTAT; vale per le procedure avviate da quando il decreto è efficace')], nota: 'atto del Ministero, letto nella copia pubblicata dall\'ANCE; efficace dal 27/04/2026' }),
  v('D.Lgs. 81/2008', 'Salute e sicurezza sul lavoro', dlgs('2008-04-09', 81), { letti: [
    letto('art. 90', 'obblighi del committente, coordinatori'),
    letto('art. 99', 'notifica preliminare: anche alla cassa edile (c. 1.1)'),
    letto('All. XV punto 4.1', 'stima dei costi della sicurezza'),
  ] }),
  daVedere('D.Lgs. 267/2000', 'Testo unico degli enti locali', { fonte: dlgs('2000-08-18', 267), nota: 'art. 97 c. 4 lett. c: il segretario comunale roga i contratti dell\'ente' }),
  v('D.P.R. 380/2001', 'Testo unico dell\'edilizia', dpr('2001-06-06', 380), { letti: [
    letto('art. 16 cc. 2 e 2-bis', 'opere di urbanizzazione a scomputo', '26/12/2026'),
    letto('artt. 59 e 65', 'laboratori; relazione a struttura ultimata', '26/12/2026'),
  ] }),
  v('D.Lgs. 42/2004', 'Codice dei beni culturali e del paesaggio', dlgs('2004-01-22', 42), { letti: [letto('artt. 21 e 22', 'interventi su beni culturali: autorizzazione, 120 giorni', '26/12/2026')] }),
  { cita: 'D.Lgs. 50/2016', che: 'Il Codice dei contratti di prima', fonte: dlgs('2016-04-18', 50), abrogata: true, nota: 'abrogato: vale solo per i lavori partiti con le sue regole' },
  v('D.M. 37/2008', 'Impianti negli edifici', nir('ministero.sviluppo.economico:decreto:2008-01-22;37')),
  daVedere('D.M. 49/2018', 'Linee guida sul direttore dei lavori', { fonte: nir('ministero.infrastrutture.e.trasporti:decreto:2018-03-07;49'), nota: 'nato con il Codice di prima: da verificare se le citazioni negli atti vanno portate all\'All. II.14' }),
  v('D.L. 1/2012', 'Incarichi professionali: preventivo scritto', dl('2012-01-24', 1), { letti: [letto('art. 9 c. 4', 'complessità, costi, polizza, compenso per ogni prestazione', '26/12/2026')] }),
  v('L. 49/2023', 'Equo compenso delle prestazioni professionali', legge('2023-04-21', 49), { vigente: '26/12/2026', letti: [letto('artt. 1, 2, 3 e 5', 'quando vale, patti nulli, dovere di avvertire il cliente', '26/12/2026')] }),
  daVedere('D.M. 140/2012', 'Parametri dei compensi dei professionisti', { anche: ['20/07/2012'], letti: [letto('artt. 1 e 33–39, tavole Z-1 e Z-2', 'compenso, parametri V, G, Q e P, nella Gazzetta Ufficiale n. 195 del 22/08/2012', '26/12/2026')], nota: 'non è vincolante per i patti fra le parti; aggiornamenti successivi da verificare' }),
  v('D.P.R. 600/1973', 'Ritenuta d\'acconto sui compensi', dpr('1973-09-29', 600), { vigente: '26/12/2026', letti: [letto('art. 25', 'ritenuta del 20% sui compensi di lavoro autonomo', '26/12/2026')], nota: 'dal 1° gennaio 2027 la regola passa al testo unico dei versamenti e della riscossione (D.Lgs. 33/2025): testo ancora da leggere' }),
  v('D.P.R. 115/2002', 'Spese di giustizia: compensi dei consulenti d\'ufficio', dpr('2002-05-30', 115), { vigente: '26/12/2026', letti: [letto('artt. 49–56, 71, 168 e 170', 'onorari, aumenti e riduzioni, viaggi, spese, termini della domanda, decreto di pagamento', '26/12/2026')] }),
  v('L. 319/1980', 'Vacazioni dei consulenti d\'ufficio', legge('1980-07-08', 319), { vigente: '26/12/2026', letti: [letto('art. 4', 'durata, limite al giorno, termini brevi; il resto della legge è abrogato', '26/12/2026')], nota: 'la riduzione per le vacazioni successive alla prima è illegittima: Corte costituzionale n. 16/2025' }),
  daVedere('D.M. 30/05/2002', 'Tabelle dei compensi dei consulenti d\'ufficio', { fonte: 'https://www.giustizia.it/giustizia/page/it/provvedimento_ministeriale_selezionato?contentId=SDC50868', letti: [letto('artt. 1, 11–13, 16, 19, 28 e 29', 'onorari delle materie tecniche', '26/12/2026')], nota: 'il TAR Lazio (n. 14327/2026) ha ordinato di aggiornarle: al 26/12/2026 il decreto nuovo non risulta pubblicato' }),
  daVedere('D.M. 17/06/2016', 'Corrispettivi a base di gara', { letti: [letto('Tavola Z-2, QcI.09 e QcI.10', 'scaglioni della contabilità dei lavori, nella Gazzetta Ufficiale n. 174 del 27/07/2016', '26/12/2026')], nota: 'QcI.09, eccedenza oltre 500.000 € per edilizia e strutture: 0,012; per il Consiglio Nazionale degli Ingegneri un refuso per 0,12 (circolare 893/2022)' }),
  daVedere('D.M. 143/2013', 'Corrispettivi a base di gara, prima del decreto del 2016', { nota: 'citato solo per lo 0,12 della contabilità a misura, che si applica a richiesta' }),
  daVedere('D.M. 05/11/2001', 'Costruzione delle strade', { anche: ['6792/2001'] }),
  daVedere('D.M. 22/04/2004', 'Modifica le norme per la costruzione delle strade'),
  daVedere('D.M. 02/03/2018', 'Glossario dell\'edilizia libera'),
  daVedere('L.R. FVG 19/2009', 'Codice regionale dell\'edilizia', { anche: ['11/11/2009'], letti: [letto('artt. 21, 27 e 40 ter', 'chi può presentare la pratica, agibilità, stato legittimo; regolamento 018/Pres. del 2012, art. 4 e Scheda 9', '26/12/2026')] }),
  daVedere('L.R. Veneto 61/1985', 'Assetto e uso del territorio', { letti: [letto('art. 79 bis', 'accesso alle coperture', '22/12/2026')] }),
  daVedere('L.R. Veneto 11/2004', 'Governo del territorio', { letti: [letto('art. 42 bis', 'cambi di destinazione d\'uso', '22/12/2026')] }),
  daVedere('L.R. Veneto 27/2003', 'Lavori pubblici e costruzioni in zona sismica', { letti: [letto('art. 66', 'sismica', '22/12/2026')] }),
  daVedere('L.R. Veneto 19/2021', 'Veneto cantiere veloce', { letti: [letto('art. 2', 'SCIA alternativa al permesso', '22/12/2026')] }),
  daVedere('L.R. Veneto 29/2019', 'Modifica la L.R. 61/1985 (coperture)'),
  daVedere('L.R. Veneto 7/2021', 'Modifica la L.R. 27/2003 (sismica)'),
  daVedere('L.R. Veneto 6/2025', 'Modifica la L.R. 11/2004 (cambi d\'uso)'),
  daVedere('L.P. Trento 15/2015', 'Governo del territorio', { nota: 'normativa in arrivo: non si può ancora scegliere' }),
  daVedere('L.P. Bolzano 9/2018', 'Territorio e paesaggio', { nota: 'normativa in arrivo: non si può ancora scegliere' }),
  daVedere('D.M. 17/01/2018', 'Norme tecniche per le costruzioni', { letti: [letto('§ 11.3.2.4', 'diametri delle barre per cemento armato e loro area equivalente', '28/12/2026'), letto('§§ 11.2.2–11.2.7, 11.3.2.12 e 11.3.4.11.3', 'prelievi, prove e controlli di accettazione di calcestruzzo e acciaio', '26/12/2026')], nota: 'letto nel testo della Gazzetta del 20/02/2018: da verificare se è stato modificato' }),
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
