/**
 * L'AMBITO NORMATIVO di un lavoro: quale legge sull'edilizia si applica alle
 * pratiche private, e quindi come si chiamano i titoli abilitativi, con quali
 * articoli, e quali norme citano gli elaborati della pratica e dell'agibilità.
 *
 * Si sceglie per lavoro (dati generali), perché lo stesso studio lavora in più
 * posti. Oggi gli ambiti sono tre:
 *  - FRIULI VENEZIA GIULIA: il Codice regionale dell'edilizia (L.R. 19/2009);
 *  - NAZIONALE: il Testo unico dell'edilizia (D.P.R. 380/2001), che vale dove la
 *    regione non ha una legge propria che lo sostituisce.
 *  - VENETO: il Testo unico, con le leggi regionali che lo attuano (L.R. 61/1985 per
 *    la parte in vigore, L.R. 11/2004, L.R. 27/2003 per la sismica, L.R. 19/2021);
 * In arrivo (si vedono, non si scelgono): Provincia autonoma di Trento,
 * Provincia autonoma di Bolzano (il Trentino-Alto Adige non ha una legge sola:
 * ognuna delle due Province ha la sua). Tutto il resto è in attesa.
 *
 * I titoli hanno gli STESSI id in ogni ambito (il lavoro salvato non cambia):
 * cambiano nome, articoli e note. Un titolo che un ambito non ha (il recupero in
 * autotutela è solo del FVG) lì non si offre, e il controllo del lavoro lo dice.
 *
 * Il lavoro pubblico segue il Codice dei contratti, nazionale: l'ambito lì vale
 * solo per le pratiche edilizie, che il pubblico non ha in Quadra.
 *
 * Modulo PURO.
 */
import type { Lavoro } from './modello'
import type { DescrittoreTitolo, TitoloAbilitativo } from './contabilita'

export type AmbitoNormativo = 'fvg' | 'nazionale' | 'veneto' | 'trento' | 'bolzano'

export interface DescrittoreAmbito {
  id: AmbitoNormativo
  nome: string
  /** Il nome corto, per i sottotitoli («FVG», «nazionale»). */
  breve: string
  /** La legge sull'edilizia, come si cita («L.R. FVG 19/2009»). */
  legge: string
  /** Il suo nome per esteso. */
  leggeEstesa: string
  /** 'attivo' si sceglie; 'in-arrivo' si vede, non si sceglie ancora. */
  stato: 'attivo' | 'in-arrivo'
  nota?: string
}

export const AMBITI_NORMATIVI: DescrittoreAmbito[] = [
  { id: 'fvg', nome: 'Friuli Venezia Giulia', breve: 'FVG', legge: 'L.R. FVG 19/2009', leggeEstesa: 'Codice regionale dell\'edilizia (L.R. 11 novembre 2009, n. 19)', stato: 'attivo' },
  { id: 'nazionale', nome: 'Nazionale', breve: 'nazionale', legge: 'D.P.R. 380/2001', leggeEstesa: 'Testo unico dell\'edilizia (D.P.R. 6 giugno 2001, n. 380)', stato: 'attivo', nota: 'dove la regione non ha un codice dell\'edilizia che lo sostituisce' },
  { id: 'veneto', nome: 'Veneto', breve: 'Veneto', legge: 'D.P.R. 380/2001 e leggi regionali venete', leggeEstesa: 'Testo unico dell\'edilizia (D.P.R. 6 giugno 2001, n. 380), con le leggi regionali del Veneto (L.R. 61/1985, L.R. 11/2004, L.R. 27/2003, L.R. 19/2021)', stato: 'attivo' },
  { id: 'trento', nome: 'Provincia autonoma di Trento', breve: 'Trento', legge: 'L.P. Trento 15/2015', leggeEstesa: 'Legge provinciale per il governo del territorio (L.P. 4 agosto 2015, n. 15)', stato: 'in-arrivo' },
  { id: 'bolzano', nome: 'Provincia autonoma di Bolzano', breve: 'Bolzano', legge: 'L.P. Bolzano 9/2018', leggeEstesa: 'Legge provinciale Territorio e paesaggio (L.P. 10 luglio 2018, n. 9)', stato: 'in-arrivo' },
]

export const AMBITO_PREDEFINITO: AmbitoNormativo = 'fvg'

export const ambitoValido = (x: unknown): x is AmbitoNormativo => AMBITI_NORMATIVI.some((a) => a.id === x)
export const ambitoAttivo = (x: unknown): x is AmbitoNormativo => AMBITI_NORMATIVI.some((a) => a.id === x && a.stato === 'attivo')
export const descrittoreAmbito = (a: AmbitoNormativo): DescrittoreAmbito => AMBITI_NORMATIVI.find((x) => x.id === a) ?? AMBITI_NORMATIVI[0]!

/** L'ambito del lavoro: quello scelto, o il predefinito (un ambito ancora in arrivo vale come nazionale). */
export function ambitoDi(l: Pick<Lavoro, 'contabilita'> | null | undefined): AmbitoNormativo {
  const a = (l?.contabilita as { ambitoNormativo?: unknown } | undefined)?.ambitoNormativo
  if (!ambitoValido(a)) return AMBITO_PREDEFINITO
  return ambitoAttivo(a) ? a : 'nazionale'
}

/* ── i titoli abilitativi, per ambito ────────────────────────────────────── */

const LR = 'L.R. FVG 19/2009'
const TU = 'D.P.R. 380/2001'

const TITOLI_FVG: DescrittoreTitolo[] = [
  { id: 'libera', etichetta: 'Attività edilizia libera', breve: 'Edilizia libera', norma: `${LR} art. 16`, nota: 'nessuna pratica (per alcune opere la sola comunicazione di inizio e fine lavori)' },
  { id: 'libera-asseverata', etichetta: 'Attività edilizia libera asseverata — comunicazione di inizio lavori asseverata', breve: 'Edilizia libera asseverata', norma: `${LR} art. 16 bis` },
  { id: 'scia', etichetta: 'SCIA — segnalazione certificata di inizio attività', breve: 'SCIA', norma: `${LR} artt. 17 e 26` },
  { id: 'scia-alternativa', etichetta: 'SCIA in alternativa al permesso di costruire', breve: 'SCIA in alternativa al PdC', norma: `${LR} art. 18` },
  { id: 'pdc', etichetta: 'Permesso di costruire', breve: 'Permesso di costruire', norma: `${LR} artt. 19, 21–24` },
  { id: 'pdc-sanatoria', etichetta: 'Permesso di costruire in sanatoria', breve: 'PdC in sanatoria', norma: `${LR} art. 49`, sanatoria: true, base: 'pdc', nota: 'opere senza permesso o SCIA alternativa, in difformità o con variazioni essenziali: doppia conformità (c. 1) o, per le parziali difformità, conformità urbanistica di oggi ed edilizia dell\'epoca (c. 1 bis)' },
  { id: 'scia-sanatoria', etichetta: 'SCIA in sanatoria', breve: 'SCIA in sanatoria', norma: `${LR} art. 50`, sanatoria: true, base: 'scia', nota: 'opere da SCIA fatte senza o in difformità: oblazione di 516 € con la doppia conformità (c. 3), altrimenti sanzione sul valore venale (c. 1)' },
  { id: 'libera-asseverata-tardiva', etichetta: 'Comunicazione di inizio lavori asseverata tardiva', breve: 'Comunicazione asseverata tardiva', norma: `${LR} art. 51 c. 4 bis`, sanatoria: true, base: 'libera-asseverata', nota: 'sanzione di 258 €, ridotta di due terzi se la comunicazione si fa spontaneamente a lavori in corso' },
  { id: 'autotutela', etichetta: 'Recupero di conformità in autotutela (patrimonio esistente al 19 novembre 2009)', breve: 'Recupero in autotutela', norma: `${LR} artt. 53 bis e 53 ter`, sanatoria: true, base: 'libera-asseverata', nota: 'difformità da edilizia libera, libera asseverata o SCIA: dichiarazione con rilievo, interventi per la conformità e oblazione' },
]

const TITOLI_NAZIONALI: DescrittoreTitolo[] = [
  { id: 'libera', etichetta: 'Attività edilizia libera', breve: 'Edilizia libera', norma: `${TU} art. 6`, nota: 'nessuna pratica; il glossario dell\'edilizia libera (D.M. 2 marzo 2018) dice quali opere' },
  { id: 'libera-asseverata', etichetta: 'CILA — comunicazione di inizio lavori asseverata', breve: 'CILA', norma: `${TU} art. 6 bis` },
  { id: 'scia', etichetta: 'SCIA — segnalazione certificata di inizio attività', breve: 'SCIA', norma: `${TU} artt. 22 e 23 bis` },
  { id: 'scia-alternativa', etichetta: 'SCIA in alternativa al permesso di costruire', breve: 'SCIA in alternativa al PdC', norma: `${TU} art. 23` },
  { id: 'pdc', etichetta: 'Permesso di costruire', breve: 'Permesso di costruire', norma: `${TU} artt. 10 e 20` },
  { id: 'pdc-sanatoria', etichetta: 'Permesso di costruire in sanatoria — accertamento di conformità', breve: 'PdC in sanatoria', norma: `${TU} art. 36`, sanatoria: true, base: 'pdc', nota: 'opere senza permesso o in totale difformità: doppia conformità, al tempo della realizzazione e della domanda; oblazione pari al contributo di costruzione in misura doppia' },
  { id: 'scia-sanatoria', etichetta: 'Sanatoria delle parziali difformità e delle variazioni essenziali (SCIA o permesso in sanatoria)', breve: 'Sanatoria art. 36 bis', norma: `${TU} art. 36 bis`, sanatoria: true, base: 'scia', nota: 'conformità urbanistica di oggi ed edilizia dell\'epoca di realizzazione; oblazione secondo il c. 5' },
  { id: 'libera-asseverata-tardiva', etichetta: 'CILA tardiva', breve: 'CILA tardiva', norma: `${TU} art. 6 bis c. 5`, sanatoria: true, base: 'libera-asseverata', nota: 'sanzione di 1.000 €, ridotta di due terzi se la comunicazione si fa spontaneamente a lavori in corso' },
]

/*
 * IL VENETO non ha un codice dell'edilizia: i titoli sono quelli del Testo unico, e le leggi
 * regionali ne precisano alcuni punti. Testi letti sul Bollettino ufficiale della Regione il
 * 22/12/2026: L.R. 19/2021 art. 2 (che cosa si fa con la SCIA alternativa), L.R. 11/2004 art. 42 bis
 * come riscritto dalla L.R. 6/2025 art. 22 (cambi d'uso), L.R. 61/1985 art. 79 bis come sostituito
 * dalla L.R. 29/2019 (coperture), L.R. 27/2003 art. 66 come sostituito dalla L.R. 7/2021 (sismica).
 * L'art. 92 della L.R. 61/1985 (variazioni essenziali) è citato come vigente da Corte cost. 217/2022.
 * NON si cita l'art. 93 bis della L.R. 61/1985 (stato legittimo, tolleranze): la stessa sentenza lo ha
 * dichiarato illegittimo, e valgono gli artt. 9 bis e 34 bis del Testo unico.
 */
const VE61 = 'L.R. Veneto 61/1985'
const VE11 = 'L.R. Veneto 11/2004'
const AGGIUNTE_VENETE: Partial<Record<TitoloAbilitativo, Partial<DescrittoreTitolo>>> = {
  libera: { nota: `nessuna pratica; il glossario dell'edilizia libera (D.M. 2 marzo 2018) dice quali opere. Libero anche il cambio d'uso senza opere di una singola unità nella stessa categoria funzionale, se lo strumento urbanistico non lo impedisce (${VE11} art. 42 bis c. 10)` },
  'libera-asseverata': { nota: `anche per il cambio d'uso senza opere fra categorie funzionali diverse, nella stessa unità e fino a 250 m² (${VE11} art. 42 bis c. 12 lett. c)` },
  scia: { nota: `anche per il cambio d'uso senza opere fra categorie funzionali diverse, oltre i 250 m² (${VE11} art. 42 bis c. 12 lett. b)` },
  'scia-alternativa': { norma: `${TU} art. 23; L.R. Veneto 19/2021 art. 2`, nota: 'nuova costruzione in diretta esecuzione dello strumento urbanistico, se questo fissa volume o superficie coperta, altezza o piani, distanze dai confini e dai fabbricati' },
  'scia-sanatoria': { norma: `${TU} art. 36 bis; ${VE61} art. 92`, nota: 'conformità urbanistica di oggi ed edilizia dell\'epoca di realizzazione; oblazione secondo il c. 5. Quali variazioni sono essenziali lo dice la legge regionale (art. 92)' },
}
const TITOLI_VENETI: DescrittoreTitolo[] = TITOLI_NAZIONALI.map((t) => ({ ...t, ...AGGIUNTE_VENETE[t.id] }))

/** I titoli che l'ambito ha, nell'ordine in cui si offrono. */
export function titoliPer(a: AmbitoNormativo = AMBITO_PREDEFINITO): DescrittoreTitolo[] {
  return a === 'fvg' ? TITOLI_FVG : a === 'veneto' ? TITOLI_VENETI : TITOLI_NAZIONALI
}

/** Il titolo come lo dice l'ambito; per un titolo che l'ambito non ha, quello del FVG (per leggerlo, segnalato dai controlli). */
export function titoloNellAmbito(t: TitoloAbilitativo, a: AmbitoNormativo = AMBITO_PREDEFINITO): DescrittoreTitolo {
  return titoliPer(a).find((x) => x.id === t) ?? TITOLI_FVG.find((x) => x.id === t)!
}

/** L'ambito ha questo titolo? */
export const titoloNellAmbitoEsiste = (t: TitoloAbilitativo, a: AmbitoNormativo): boolean => titoliPer(a).some((x) => x.id === t)

export const TITOLI_FVG_ELENCO = TITOLI_FVG

/* ── le norme degli elaborati della pratica e dell'agibilità ─────────────── */

/**
 * Le norme degli elaborati di pratica e agibilità nell'ambito NAZIONALE (per id della voce
 * del catalogo di Documenti). Le voci del catalogo hanno scritta la norma del FVG; dove la
 * norma non è regionale (NTC, D.Lgs. 42/2004, D.M. 37/2008…) vale per tutti e non si tocca.
 * Una voce che nell'ambito non ha una norma propria resta senza norma (stringa vuota).
 */
const NORME_NAZIONALI: Record<string, string> = {
  'pratica.modulo': `${TU} artt. 6 bis, 20, 22, 23; modulistica unificata (Accordo Stato-Regioni 4 maggio 2017)`,
  'pratica.relazione': `${TU} artt. 6 bis c. 2, 20 c. 1, 23 c. 1`,
  'pratica.assenso': `${TU} art. 11; codice civile artt. 1102 e 1108`,
  'pratica.stato-legittimo': `${TU} art. 9 bis c. 1 bis`,
  'pratica.tolleranze': `${TU} art. 34 bis`,
  'pratica.difformita': `${TU} artt. 36 e 36 bis; art. 6 bis c. 5`,
  'pratica.conformita': `${TU} art. 36 c. 1; art. 36 bis c. 2`,
  'pratica.epoca': `${TU} art. 9 bis c. 1 bis; art. 36 bis c. 4`,
  'pratica.riduzione': `${TU} art. 36 bis c. 2`,
  'pratica.oblazione': `${TU} art. 36 c. 2; art. 36 bis c. 5; art. 6 bis c. 5`,
  'pratica.paesaggio-sanatoria': `${TU} art. 36 bis c. 4; D.Lgs. 42/2004 artt. 146 e 167`,
  'pratica.grafici': `${TU} artt. 6 bis c. 2, 20 c. 1, 23 c. 1`,
  'pratica.contributo': `${TU} artt. 16 e 19`,
  'pratica.strutture': `${TU} artt. 65, 93 e 94; NTC 2018`,
  'pratica.copertura': 'D.Lgs. 81/2008; le norme regionali sulle coperture, dove ci sono',
  'esecutivo.copertura': 'D.Lgs. 81/2008; le norme regionali sulle coperture, dove ci sono',
  'pratica.inizio': `${TU} artt. 6 bis c. 2, 15, 23 c. 5; D.Lgs. 81/2008 art. 90 c. 9`,
  'pratica.acque-meteoriche': 'le norme regionali o del piano sull\'invarianza idraulica, dove ci sono',
  'agibilita.fine-lavori': `${TU} artt. 6 bis c. 5, 23 c. 7`,
  'agibilita.collaudo-finale': `${TU} art. 23 c. 7`,
  'agibilita.sca': `${TU} art. 24`,
  'agibilita.asseverazione': `${TU} art. 24 c. 5`,
}

/** Le norme regionali del VENETO, dove cambiano quelle nazionali. */
const NORME_VENETE: Record<string, string> = {
  'pratica.difformita': `${TU} artt. 36 e 36 bis; art. 6 bis c. 5; ${VE61} art. 92`,
  'pratica.contributo': `${TU} artt. 16 e 19; ${VE61} artt. 81 e seguenti e tabelle allegate`,
  'pratica.strutture': `${TU} artt. 65, 93, 94 e 94 bis; L.R. Veneto 27/2003 art. 66; NTC 2018`,
  'pratica.copertura': `${VE61} art. 79 bis; D.Lgs. 81/2008`,
  'esecutivo.copertura': `${VE61} art. 79 bis; D.Lgs. 81/2008`,
  'agibilita.copertura': `${VE61} art. 79 bis c. 3`,
}

/** Il titolo della fase «pratica» e «agibilità» nell'ambito (la norma che le dice). */
export const normaFasePratica = (a: AmbitoNormativo, fase: 'pratica' | 'agibilita'): string =>
  a === 'fvg' ? (fase === 'pratica' ? LR : `${LR} artt. 16 bis, 26, 27`) : (fase === 'pratica' ? TU : `${TU} art. 24`)

/** La norma di una voce del catalogo nell'ambito: quella scritta (FVG) o quella dell'ambito, se la voce cita la legge regionale. */
export function normaVoceNellAmbito(id: string, norma: string | undefined, a: AmbitoNormativo): string | undefined {
  if (a === 'veneto' && id in NORME_VENETE) return NORME_VENETE[id]
  if (a === 'fvg' || !norma) return norma
  if (id in NORME_NAZIONALI) return NORME_NAZIONALI[id]
  // una norma regionale del FVG che non ha un corrispondente: non si cita
  return /L\.R\. FVG|D\.P\.Reg\./.test(norma) ? '' : norma
}

/** «L.R. FVG 19/2009» o «D.P.R. 380/2001»: la legge da citare nei testi. */
export const leggeEdilizia = (l: Pick<Lavoro, 'contabilita'> | null | undefined): string => descrittoreAmbito(ambitoDi(l)).legge
