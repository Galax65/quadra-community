/**
 * I MODELLI DELLO STUDIO: file con SEGNAPOSTI, tenuti in una cartella propria
 * (accanto ai lavori, non dentro): carta intestata, lettere, schemi di PSC,
 * fascicolo, relazioni. Quadra li compila con i dati del lavoro.
 *
 * Un segnaposto è il nome di un campo fra doppie graffe: {{oggetto}},
 * {{tecnico.nome}}, {{oggi}}. I nomi sono quelli di CAMPI_MODELLO (la pagina
 * dei modelli li elenca col valore che hanno nel lavoro aperto). Un campo che
 * il lavoro non ha, o un nome sconosciuto, resta sul foglio come spazio da
 * completare: mai un dato inventato.
 *
 * Due formati:
 *  - HTML (.html): il testo si compila, poi va in anteprima o in Word come gli
 *    altri elaborati;
 *  - Word (.docx): si compila il file stesso (document.xml, intestazioni e piè
 *    di pagina), e si salva una copia compilata. Word spezza spesso il testo in
 *    più «run» anche dentro un segnaposto: in quel caso il paragrafo si riunisce
 *    nel primo run (e ne prende la formattazione).
 *
 * PURO: niente DOM, niente file. JSZip si passa da fuori.
 */

export interface CampoModello {
  chiave: string; etichetta: string; gruppo: string
  /** Si mette solo col suo nome: nei Word di Quadra non si cerca dal valore, che potrebbe essere quello di un altro dato. */
  soloSegnaposto?: true
}

/** I campi che un modello può usare, in gruppi come la pagina dei dati. */
export const CAMPI_MODELLO: CampoModello[] = [
  { chiave: 'codice', etichetta: 'Codice progetto', gruppo: 'Lavoro' },
  { chiave: 'oggetto', etichetta: 'Oggetto dei lavori', gruppo: 'Lavoro' },
  { chiave: 'comune', etichetta: 'Comune / località', gruppo: 'Lavoro' },
  { chiave: 'provincia', etichetta: 'Provincia', gruppo: 'Lavoro' },
  { chiave: 'cup', etichetta: 'CUP', gruppo: 'Lavoro' },
  { chiave: 'cig', etichetta: 'CIG', gruppo: 'Lavoro' },
  { chiave: 'importo', etichetta: 'Importo dei lavori (contratto o ultimo computo)', gruppo: 'Lavoro' },
  // dal computo e dal cronoprogramma (il riepilogo per il PSC di Lavoro)
  { chiave: 'computo.lavori', etichetta: 'Importo dei lavori, senza la sicurezza (computo)', gruppo: 'Computo' },
  { chiave: 'computo.sicurezza', etichetta: 'Costi della sicurezza (computo)', gruppo: 'Computo' },
  { chiave: 'qe.totale', etichetta: 'Totale del quadro economico', gruppo: 'Computo' },
  { chiave: 'data.stipula', etichetta: 'Data del contratto', gruppo: 'Date' },
  { chiave: 'data.consegna', etichetta: 'Data della consegna dei lavori', gruppo: 'Date' },
  { chiave: 'durata', etichetta: 'Durata dei lavori in giorni (Lavoro, o il cronoprogramma)', gruppo: 'Computo' },
  { chiave: 'psc.uominiGiorno', etichetta: 'Entità presunta del cantiere, uomini-giorno', gruppo: 'Computo' },
  { chiave: 'psc.notifica', etichetta: 'Notifica preliminare: serve o no, e perché', gruppo: 'Computo' },
  { chiave: 'committente', etichetta: 'Committente / stazione appaltante', gruppo: 'Parti' },
  { chiave: 'intestatari', etichetta: 'Tutti gli intestatari (committente e altri titolari: «Mario Rossi e Anna Bianchi»)', gruppo: 'Parti' },
  { chiave: 'indirizzoCommittente', etichetta: 'Indirizzo del committente', gruppo: 'Parti' },
  { chiave: 'pecCommittente', etichetta: 'PEC del committente', gruppo: 'Parti' },
  { chiave: 'rup', etichetta: 'RUP', gruppo: 'Parti' },
  { chiave: 'progettista', etichetta: 'Progettista', gruppo: 'Parti' },
  { chiave: 'direttoreLavori', etichetta: 'Direttore dei lavori', gruppo: 'Parti' },
  { chiave: 'cse', etichetta: 'Coordinatore per la sicurezza in esecuzione', gruppo: 'Parti' },
  { chiave: 'impresa', etichetta: 'Impresa', gruppo: 'Parti' },
  { chiave: 'impresaSede', etichetta: 'Sede dell\'impresa', gruppo: 'Parti' },
  { chiave: 'impresaPec', etichetta: 'PEC dell\'impresa', gruppo: 'Parti' },
  { chiave: 'direttoreCantiere', etichetta: 'Direttore di cantiere', gruppo: 'Parti' },
  // solo per nome: una data o un importo non si riconoscono dal valore
  { chiave: 'committenteCF', etichetta: 'Codice fiscale della stazione appaltante', gruppo: 'Parti', soloSegnaposto: true },
  { chiave: 'ufficioRup', etichetta: 'Ufficio del RUP', gruppo: 'Parti', soloSegnaposto: true },
  { chiave: 'segretarioRogante', etichetta: 'Segretario comunale (ufficiale rogante)', gruppo: 'Parti', soloSegnaposto: true },
  { chiave: 'impresaCF', etichetta: 'Codice fiscale / P.IVA dell\'impresa', gruppo: 'Parti', soloSegnaposto: true },
  { chiave: 'rappresentante', etichetta: 'Rappresentante dell\'impresa', gruppo: 'Parti', soloSegnaposto: true },
  { chiave: 'rappresentanteQualita', etichetta: 'In qualità di (legale rappresentante…)', gruppo: 'Parti', soloSegnaposto: true },
  { chiave: 'rappresentanteNascita', etichetta: 'Luogo e data di nascita del rappresentante', gruppo: 'Parti', soloSegnaposto: true },
  { chiave: 'inps', etichetta: 'INPS', gruppo: 'Parti', soloSegnaposto: true },
  { chiave: 'inail', etichetta: 'INAIL', gruppo: 'Parti', soloSegnaposto: true },
  { chiave: 'cassaEdile', etichetta: 'Cassa edile', gruppo: 'Parti', soloSegnaposto: true },
  { chiave: 'cciaa', etichetta: 'Camera di commercio', gruppo: 'Parti', soloSegnaposto: true },
  { chiave: 'rea', etichetta: 'REA', gruppo: 'Parti', soloSegnaposto: true },
  { chiave: 'approvazioneProgetto', etichetta: 'Approvazione del progetto (atto)', gruppo: 'Contratto', soloSegnaposto: true },
  { chiave: 'aggiudicazione', etichetta: 'Aggiudicazione (atto)', gruppo: 'Contratto', soloSegnaposto: true },
  { chiave: 'contratto.numero', etichetta: 'Numero del contratto (repertorio)', gruppo: 'Contratto', soloSegnaposto: true },
  { chiave: 'contratto.registrazione', etichetta: 'Registrazione del contratto', gruppo: 'Contratto', soloSegnaposto: true },
  { chiave: 'contratto.base', etichetta: 'Lavori a base di gara', gruppo: 'Contratto', soloSegnaposto: true },
  { chiave: 'contratto.ribasso', etichetta: 'Ribasso, in %', gruppo: 'Contratto', soloSegnaposto: true },
  { chiave: 'contratto.lavori', etichetta: 'Lavori al netto del ribasso', gruppo: 'Contratto', soloSegnaposto: true },
  { chiave: 'contratto.sicurezza', etichetta: 'Costi della sicurezza di contratto', gruppo: 'Contratto', soloSegnaposto: true },
  { chiave: 'contratto.importo', etichetta: 'Importo contrattuale, sicurezza compresa', gruppo: 'Contratto', soloSegnaposto: true },
  { chiave: 'contratto.penale', etichetta: 'Penale giornaliera, in ‰', gruppo: 'Contratto', soloSegnaposto: true },
  { chiave: 'data.inizio', etichetta: 'Data di inizio dei lavori', gruppo: 'Date', soloSegnaposto: true },
  { chiave: 'data.termine', etichetta: 'Termine contrattuale', gruppo: 'Date', soloSegnaposto: true },
  { chiave: 'data.termineVigente', etichetta: 'Termine vigente, con sospensioni e proroghe', gruppo: 'Date', soloSegnaposto: true },
  { chiave: 'data.ultimazione', etichetta: 'Data di ultimazione', gruppo: 'Date', soloSegnaposto: true },
  { chiave: 'consegna.tipo', etichetta: 'Consegna: di tutti i lavori, d\'urgenza o parziale', gruppo: 'Consegna', soloSegnaposto: true },
  { chiave: 'consegna.lavorazioniUrgenti', etichetta: 'Lavorazioni da eseguire subito', gruppo: 'Consegna', soloSegnaposto: true },
  { chiave: 'consegna.areeConsegnate', etichetta: 'Aree consegnate', gruppo: 'Consegna', soloSegnaposto: true },
  { chiave: 'consegna.areeNonDisponibili', etichetta: 'Aree non ancora disponibili', gruppo: 'Consegna', soloSegnaposto: true },
  { chiave: 'consegna.pos', etichetta: 'POS verificato dal coordinatore il', gruppo: 'Consegna', soloSegnaposto: true },
  { chiave: 'sospensione.data', etichetta: 'Sospesi dal', gruppo: 'Sospensione (l\'ultima)', soloSegnaposto: true },
  { chiave: 'sospensione.causa', etichetta: 'Causa', gruppo: 'Sospensione (l\'ultima)', soloSegnaposto: true },
  { chiave: 'sospensione.statoLavori', etichetta: 'Stato dei lavori alla sospensione', gruppo: 'Sospensione (l\'ultima)', soloSegnaposto: true },
  { chiave: 'sospensione.ripresa', etichetta: 'Ripresi il', gruppo: 'Sospensione (l\'ultima)', soloSegnaposto: true },
  { chiave: 'sospensione.giorni', etichetta: 'Giorni di sospensione, in tutto', gruppo: 'Sospensione (l\'ultima)', soloSegnaposto: true },
  { chiave: 'proroga.data', etichetta: 'Concessa il', gruppo: 'Proroga (l\'ultima)', soloSegnaposto: true },
  { chiave: 'proroga.giorni', etichetta: 'Giorni concessi', gruppo: 'Proroga (l\'ultima)', soloSegnaposto: true },
  { chiave: 'proroga.motivo', etichetta: 'Motivo', gruppo: 'Proroga (l\'ultima)', soloSegnaposto: true },
  { chiave: 'proroga.atto', etichetta: 'Concessa con (atto)', gruppo: 'Proroga (l\'ultima)', soloSegnaposto: true },
  { chiave: 'proroga.istanza', etichetta: 'Istanza dell\'impresa del', gruppo: 'Proroga (l\'ultima)', soloSegnaposto: true },
  { chiave: 'proroga.giorniRichiesti', etichetta: 'Giorni richiesti', gruppo: 'Proroga (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.numero', etichetta: 'Numero della perizia', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.data', etichetta: 'Data', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.oggetto', etichetta: 'Oggetto della variante', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.motivazione', etichetta: 'Motivazione', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.caso', etichetta: 'Caso dell\'art. 120', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.approvazione', etichetta: 'Approvata con (atto)', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.giorni', etichetta: 'Giorni in più', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.lordo', etichetta: 'Lavori al lordo del ribasso', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.ribasso', etichetta: 'Importo del ribasso d\'asta', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.lavori', etichetta: 'Lavori al netto del ribasso', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.sicurezza', etichetta: 'Costi della sicurezza', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.importo', etichetta: 'Importo di perizia, sicurezza compresa', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.variazione', etichetta: 'Variazione sul contratto vigente, in €', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.variazionePct', etichetta: 'Variazione sul contratto vigente, in %', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.qeLavori', etichetta: 'Quadro di perizia: totale lavori (A)', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.qeSomme', etichetta: 'Quadro di perizia: somme a disposizione (B)', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'perizia.qeTotale', etichetta: 'Quadro di perizia: totale generale', gruppo: 'Perizia (l\'ultima)', soloSegnaposto: true },
  { chiave: 'qe.lavori', etichetta: 'Quadro economico: totale lavori (A)', gruppo: 'Computo', soloSegnaposto: true },
  { chiave: 'qe.somme', etichetta: 'Quadro economico: somme a disposizione (B)', gruppo: 'Computo', soloSegnaposto: true },
  { chiave: 'finale.data', etichetta: 'Lavori eseguiti a tutto il', gruppo: 'Conto finale', soloSegnaposto: true },
  { chiave: 'finale.importo', etichetta: 'Importo totale dei lavori eseguiti', gruppo: 'Conto finale', soloSegnaposto: true },
  { chiave: 'finale.acconti', etichetta: 'Acconti corrisposti', gruppo: 'Conto finale', soloSegnaposto: true },
  { chiave: 'finale.penale', etichetta: 'Penale per il ritardo', gruppo: 'Conto finale', soloSegnaposto: true },
  { chiave: 'finale.credito', etichetta: 'Credito dell\'impresa a saldo', gruppo: 'Conto finale', soloSegnaposto: true },
  { chiave: 'cre.data', etichetta: 'Data del CRE', gruppo: 'Conto finale', soloSegnaposto: true },
  { chiave: 'tecnico.firma', etichetta: 'Titolo e nome di chi firma', gruppo: 'Tecnico' },
  { chiave: 'tecnico.nome', etichetta: 'Nome e cognome', gruppo: 'Tecnico' },
  { chiave: 'tecnico.titolo', etichetta: 'Titolo (arch., ing., geom.)', gruppo: 'Tecnico' },
  { chiave: 'tecnico.codiceFiscale', etichetta: 'Codice fiscale', gruppo: 'Tecnico' },
  { chiave: 'tecnico.partitaIva', etichetta: 'Partita IVA', gruppo: 'Tecnico' },
  { chiave: 'tecnico.ordine', etichetta: 'Ordine o collegio', gruppo: 'Tecnico' },
  { chiave: 'tecnico.iscrizione', etichetta: 'Numero di iscrizione', gruppo: 'Tecnico' },
  { chiave: 'tecnico.telefono', etichetta: 'Telefono', gruppo: 'Tecnico' },
  { chiave: 'tecnico.email', etichetta: 'E-mail', gruppo: 'Tecnico' },
  { chiave: 'tecnico.pec', etichetta: 'PEC', gruppo: 'Tecnico' },
  { chiave: 'studio.nome', etichetta: 'Nome dello studio', gruppo: 'Studio' },
  { chiave: 'studio.indirizzo', etichetta: 'Indirizzo dello studio', gruppo: 'Studio' },
  { chiave: 'oggi', etichetta: 'Data di oggi', gruppo: 'Data' },
  // la carta intestata (Carta intestata.docx): il posto del testo e l'elaborato che ci va
  { chiave: 'contenuto', etichetta: 'Testo del documento (carta intestata)', gruppo: 'Elaborato' },
  { chiave: 'elaborato.codice', etichetta: 'Codice dell\'elaborato', gruppo: 'Elaborato' },
  { chiave: 'elaborato.titolo', etichetta: 'Titolo dell\'elaborato', gruppo: 'Elaborato' },
  { chiave: 'elaborato.data', etichetta: 'Data dell\'elaborato', gruppo: 'Elaborato' },
  { chiave: 'fase', etichetta: 'Fase (PFTE, progetto esecutivo…)', gruppo: 'Elaborato' },
]

const RE_SEGNAPOSTO = /\{\{\s*([\w.]+)\s*\}\}/g

/** I segnaposti di un testo, ognuno una volta, nell'ordine in cui compaiono. */
export function segnaposti(testo: string): string[] {
  return [...new Set([...testo.matchAll(RE_SEGNAPOSTO)].map((m) => m[1]))]
}

const CONOSCIUTI = new Set(CAMPI_MODELLO.map((c) => c.chiave))
/** I segnaposti che non sono campi di Quadra (scritti male, o di un altro programma). */
export const sconosciuti = (testo: string): string[] => segnaposti(testo).filter((k) => !CONOSCIUTI.has(k))

export const escXml = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c] as string))

export interface OpzioniCompila {
  /** Come si scrive un valore (già escapato per il formato). */
  valore: (v: string) => string
  /** Come resta sul foglio un campo vuoto o sconosciuto. */
  vuoto: (chiave: string) => string
}

/** Sostituisce i segnaposti. `valori` per chiave; vuoti e sconosciuti restano da completare. */
export function compila(testo: string, valori: Record<string, string>, o: OpzioniCompila): string {
  return testo.replace(RE_SEGNAPOSTO, (_m, k: string) => {
    const v = valori[k]
    return v != null && String(v).trim() ? o.valore(String(v).trim()) : o.vuoto(k)
  })
}

const escHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

/** Un modello HTML compilato: i vuoti come gli spazi «da completare» degli elaborati. */
export const compilaHtml = (testo: string, valori: Record<string, string>): string =>
  compila(testo, valori, { valore: escHtml, vuoto: (k) => `<span class="bt-todo">${escHtml(etichettaDi(k))}</span>` })

/** In Word un vuoto è una riga di puntini con il nome del campo, da riempire a mano. */
export const vuotoDocx = (k: string): string => `……… (${escXml(etichettaDi(k))})`

export const etichettaDi = (k: string): string => CAMPI_MODELLO.find((c) => c.chiave === k)?.etichetta.toLowerCase() ?? k

/**
 * Compila un document.xml (o header/footer) di Word. Prima segnaposto per
 * segnaposto dentro ogni run; se in un paragrafo resta un segnaposto spezzato
 * fra più run, il testo del paragrafo si riunisce nel primo.
 */
export function compilaXmlWord(xml: string, valori: Record<string, string>): string {
  // i valori in XML: il testo di <w:t> è escapato, quindi si lavora sul testo vero
  const deXml = (s: string): string => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  const compilaT = (t: string): string => compila(deXml(t), valori, { valore: (v) => v, vuoto: (k) => deXml(vuotoDocx(k)) })
  return xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (p) => {
    if (!p.includes('{{') && !p.includes('}}')) return p
    // 1. dentro ogni run
    let q = p.replace(/(<w:t\b[^>]*>)([^<]*)(<\/w:t>)/g, (_m, a: string, t: string, b: string) => `${a}${escXml(compilaT(t))}${b}`)
    const testi = [...q.matchAll(/<w:t\b[^>]*>([^<]*)<\/w:t>/g)].map((m) => deXml(m[1]))
    const tutto = testi.join('')
    if (!RE_SEGNAPOSTO.test(tutto)) { RE_SEGNAPOSTO.lastIndex = 0; return q }
    RE_SEGNAPOSTO.lastIndex = 0
    // 2. spezzato fra run: tutto nel primo, gli altri vuoti
    const pieno = escXml(compila(tutto, valori, { valore: (v) => v, vuoto: (k) => deXml(vuotoDocx(k)) }))
    let primo = true
    q = q.replace(/<w:t\b[^>]*>[^<]*<\/w:t>/g, () => {
      if (primo) { primo = false; return `<w:t xml:space="preserve">${pieno}</w:t>` }
      return '<w:t></w:t>'
    })
    return q
  })
}

/** Le parti di un .docx che hanno testo da compilare. */
const PARTI_WORD = /^word\/(document|header\d*|footer\d*)\.xml$/

interface ZipLike {
  file(nome: string): { async(t: 'string'): Promise<string> } | null
  file(nome: string, dati: string): unknown
  files: Record<string, unknown>
  generateAsync(o: { type: 'uint8array'; compression?: 'DEFLATE' | 'STORE' }): Promise<Uint8Array>
}
export interface JSZipLike { loadAsync(d: Uint8Array | ArrayBuffer): Promise<ZipLike> }

/** Un .docx compilato: i byte del file nuovo, e i segnaposti trovati (per dire cosa manca). */
export async function compilaDocx(dati: Uint8Array | ArrayBuffer, valori: Record<string, string>, JSZip: JSZipLike): Promise<{ dati: Uint8Array; trovati: string[] }> {
  const zip = await JSZip.loadAsync(dati)
  const trovati = new Set<string>()
  for (const nome of Object.keys(zip.files).filter((n) => PARTI_WORD.test(n))) {
    const xml = await zip.file(nome)!.async('string')
    // i segnaposti si contano sul testo, anche quando Word li ha spezzati
    const testo = [...xml.matchAll(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)].map((p) => [...p[0].matchAll(/<w:t\b[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('')).join('\n')
    for (const k of segnaposti(testo)) trovati.add(k)
    zip.file(nome, compilaXmlWord(xml, valori))
  }
  return { dati: await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }), trovati: [...trovati] }
}

/** Un file della cartella dei modelli, come lo elenca l'app desktop. */
export interface FileModello { nome: string; dimensione?: number; modificato?: number }
export type FormatoModello = 'html' | 'docx' | 'altro'
export const formatoDi = (nome: string): FormatoModello => /\.html?$/i.test(nome) ? 'html' : /\.docx$/i.test(nome) ? 'docx' : 'altro'
/** Il nome del modello senza estensione, per il titolo e il file compilato. */
export const titoloModello = (nome: string): string => nome.replace(/\.[^.]+$/, '')
