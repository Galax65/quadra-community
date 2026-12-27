/**
 * Contabilità — helper comuni ai documenti contabili. Tutti gli atti sono HTML
 * stampabili resi dal sistema documentale condiviso (`renderDocPage`) in
 * MODALITÀ ISTITUZIONALE: testata dell'ente (stazione appaltante) e NIENTE
 * brand Quadra (`brand:'none'`). Numeri/valuta dal modulo condiviso `shared/format`.
 */
import { escHtml, type DocEnte, type DocField } from '../../../shared/doc/doc'
import type { Appalto, Partita } from './types'

/** Testata istituzionale dell'ente dal contratto (logo + denominazione + C.F./indirizzo). */
export function enteDi(appalto: Appalto): DocEnte {
  const e = appalto.ente || { denominazione: '' }
  const sub: string[] = []
  if (e.indirizzo) sub.push(e.indirizzo)
  const cf = [e.codiceFiscale ? `C.F. ${e.codiceFiscale}` : '', e.partitaIva ? `P.IVA ${e.partitaIva}` : ''].filter(Boolean).join(' · ')
  if (cf) sub.push(cf)
  return {
    name: e.denominazione || 'Stazione appaltante',
    ...(e.logo ? { logoHtml: `<img src="${escHtml(e.logo)}" alt="">` } : {}),
    sub,
  }
}

/** Campi di cartiglio comuni (oggetto, CUP, CIG, impresa) — piè di pagina di ogni atto. */
export function footerFieldsDi(appalto: Appalto): DocField[] {
  const f: DocField[] = []
  if (appalto.cup) f.push({ k: 'CUP', v: escHtml(appalto.cup) })
  if (appalto.cig) f.push({ k: 'CIG', v: escHtml(appalto.cig) })
  if (appalto.impresa?.denominazione) f.push({ k: 'Impresa', v: escHtml(appalto.impresa.denominazione) })
  return f
}

/** Meta della testata (in alto a destra): impresa, RUP, DL. */
export function headMetaDi(appalto: Appalto): DocField[] {
  const m: DocField[] = []
  if (appalto.rup && !appalto.privato) m.push({ k: 'RUP', v: escHtml(appalto.rup) })
  if (appalto.privato && appalto.ente?.denominazione) m.push({ k: 'Committente', v: escHtml(appalto.ente.denominazione) })
  if (appalto.direttoreLavori) m.push({ k: 'Dir. Lavori', v: escHtml(appalto.direttoreLavori) })
  return m
}

/** Kicker comune: «Contabilità · <oggetto abbreviato>». */
export function kickerDi(appalto: Appalto, coda: string): string {
  // L'oggetto dei lavori si taglia semmai su una parola, mai a metà: un atto che
  // dice «SERVIZI COMPLEMENTARI DELL'AUTOSTAZI» non nomina nessun lavoro.
  const ogg = accorciaFinale(appalto.oggetto || 'Lavori', 110)
  return `Contabilità lavori${appalto.privato ? '' : ' pubblici'} · ${coda}${ogg ? ' · ' + ogg : ''}`
}

/** Taglia un testo alla parola intera, con i puntini, solo se è più lungo del limite. */
export function accorciaFinale(testo: string, max: number): string {
  const t = String(testo || '').replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const taglio = t.lastIndexOf(' ', max)
  return t.slice(0, taglio > max * 0.6 ? taglio : max).replace(/[,;:·.\-]$/, '') + '…'
}

/** Riquadro firme in calce a un atto (DL / esecutore / RUP secondo l'atto). */
export function firmeHTML(ruoli: Array<{ ruolo: string; nome?: string }>): string {
  const cols = ruoli.map((r) => `
    <div class="bt-firma">
      <div class="bt-firma__line"></div>
      <div class="bt-firma__ruolo">${escHtml(r.ruolo)}</div>
      ${r.nome ? `<div class="bt-firma__nome">${escHtml(r.nome)}</div>` : ''}
    </div>`).join('')
  return `<div class="bt-firme">${cols}</div>`
}

/** Placeholder esplicito «da confermare» per i dati non disponibili (regola di fedeltà del dato). */
export const DA_CONFERMARE = '<span class="bt-todo">da confermare</span>'

/** Valore o placeholder «da confermare» se vuoto. */
export function orTodo(v: string | number | null | undefined): string {
  const s = v == null ? '' : String(v).trim()
  return s ? escHtml(s) : DA_CONFERMARE
}

/**
 * Chi firma per il committente: il RUP nell'opera pubblica, il committente
 * nell'opera privata (dove il RUP non esiste).
 */
export function firmaCommittente(appalto: Appalto): { ruolo: string; nome?: string } {
  return appalto.privato ? { ruolo: 'Il committente', nome: appalto.ente?.denominazione || undefined } : { ruolo: 'Il RUP', nome: appalto.rup }
}

/**
 * Le dichiarazioni di chiusura, le stesse per CRE e relazione sul conto finale:
 * quello che il DL ha scritto, o «da completare». Nel privato cessioni di credito
 * e avvisi ai creditori non si chiedono.
 */
export function dichiarazioniChiusura(appalto: Appalto): { chiave: string; etichetta: string; quantoA: string; testo?: string }[] {
  const d = appalto.dichiarazioni || {}
  return [
    { chiave: 'infortuni', etichetta: 'Infortuni in corso di lavoro', quantoA: 'quanto agli infortuni in corso di lavoro', testo: d.infortuni },
    { chiave: 'occupazioniDanni', etichetta: 'Occupazioni permanenti e danni', quantoA: 'quanto alle occupazioni permanenti e ai danni', testo: d.occupazioniDanni },
    ...(appalto.privato ? [] : [
      { chiave: 'cessioniCredito', etichetta: 'Cessioni di credito', quantoA: 'quanto alle cessioni di credito', testo: d.cessioniCredito },
      { chiave: 'avvisiCreditori', etichetta: 'Avvisi ai creditori', quantoA: 'quanto agli avvisi ai creditori', testo: d.avvisiCreditori },
      // solo se scritto: non tutti gli appalti hanno garanzie da svincolare in anticipo
      ...(d.svincoloGaranzie ? [{ chiave: 'svincoloGaranzie', etichetta: 'Svincolo delle garanzie', quantoA: 'quanto allo svincolo anticipato delle garanzie', testo: d.svincoloGaranzie }] : []),
    ]),
  ]
}

/**
 * Il nome di un SAL negli atti: «SAL n. 3», e per l'ultimo, quello che chiude i
 * lavori, «SAL n. 3 (stato finale)» — come lo chiama la schermata.
 */
export function nomeSal(numero: number, sals?: { numero: number; finale?: boolean }[]): string {
  return `SAL n. ${numero}${sals?.find((s) => s.numero === numero)?.finale ? ' (stato finale)' : ''}`
}

/** «la perizia di variante» o «le perizie di variante», con la preposizione articolata giusta. */
export function perizieDi(n: number, prep: '' | 'a' | 'da' | 'con' | 'di' = ''): string {
  const uno = n === 1
  const art = { '': uno ? 'la' : 'le', a: uno ? 'alla' : 'alle', da: uno ? 'dalla' : 'dalle', con: uno ? 'con la' : 'con le', di: uno ? 'della' : 'delle' }[prep]
  return `${art} ${uno ? 'perizia di variante' : 'perizie di variante'}`
}

/**
 * Il numero di un atto come lo citano gli atti: «n. 12», o il numero com'è se
 * porta già la sua sigla («rep. n. 4711», «prot. 45»). Mai «n. rep. n.».
 */
export function numeroAtto(numero: string, sigla = 'n.'): string {
  const t = String(numero).trim()
  return /^(n\.|n°|nr\.?|rep|prot|reg)/i.test(t) ? t : `${sigla} ${t}`
}

/** Chi firma come direttore: DL per i lavori, DEC per servizi e forniture. */
export function ilDirettore(appalto: Appalto): string {
  return appalto.tipologia && appalto.tipologia !== 'lavori' ? "Il Direttore dell'esecuzione" : 'Il Direttore dei Lavori'
}
/** Come si chiamano le prestazioni del contratto («lavori», «servizi», «forniture»). */
export function prestazioniDi(appalto: Appalto): string {
  return appalto.tipologia === 'servizi' ? 'servizi' : appalto.tipologia === 'forniture' ? 'forniture' : 'lavori'
}

/**
 * Sezioni degli atti contabili, nell'ordine d'uso: i lavori (a misura, a corpo)
 * e i costi della sicurezza, che non sono lavori e non subiscono il ribasso.
 * Una sola definizione per registro, sommario, SAL e quadri comparativi.
 */
export type Sezione = 'misura' | 'corpo' | 'sicurezza'
export const TITOLO_SEZIONE: Record<Sezione, string> = { misura: 'LAVORI A MISURA', corpo: 'LAVORI A CORPO', sicurezza: 'COSTI DELLA SICUREZZA (non soggetti a ribasso)' }
export const sezioneDi = (p: Partita): Sezione => (p.sicurezza ? 'sicurezza' : p.modalita === 'corpo' ? 'corpo' : 'misura')
export const SEZIONI: Sezione[] = ['misura', 'corpo', 'sicurezza']

/**
 * OPZIONI DI STAMPA DEGLI ATTI. Non riguardano il contenuto contabile — quello
 * non si sceglie — ma quanto testo si porta in stampa e se compaiono le date dei
 * rilevamenti: un registro con le declaratorie intere è illeggibile, uno senza
 * non dice che cosa è stato pagato.
 */
export interface OpzioniAtto {
  /** 'estesa': tutta la declaratoria; 'ridotta': solo la descrizione breve;
   *  'parziale': descrizione breve più l'inizio e la fine della declaratoria. */
  descrizione?: 'estesa' | 'ridotta' | 'parziale'
  /** Stampare la data del rilevamento accanto alla tariffa (libretto). */
  date?: boolean
  /** Con 'parziale': quante righe di declaratoria stampare all'inizio e alla fine. */
  righeIniziali?: number
  righeFinali?: number
}

/** Caratteri che stanno, in media, in una riga della colonna della designazione. */
const CARATTERI_PER_RIGA = 80

export const OPZIONI_ATTO_DEFAULT: Required<OpzioniAtto> = { descrizione: 'parziale', date: true, righeIniziali: 3, righeFinali: 2 }

/** Inizio e fine di un testo lungo, con l'omissione dichiarata nel mezzo. */
export function accorciaTesto(testo: string, prime = 240, ultime = 160): string {
  const t = String(testo || '').replace(/\s+/g, ' ').trim()
  if (t.length <= prime + ultime + 20) return t
  const taglioA = t.lastIndexOf(' ', prime)
  const taglioB = t.indexOf(' ', t.length - ultime)
  return `${t.slice(0, taglioA > 0 ? taglioA : prime)} […] ${t.slice(taglioB > 0 ? taglioB + 1 : t.length - ultime)}`
}

/**
 * Testo della voce negli atti, secondo l'opzione scelta. `fallback` è il modo
 * proprio dell'atto quando l'utente non ha scelto: il libretto porta la sola
 * descrizione (è l'atto delle misure), registro e sommario anche l'inizio e la
 * fine della declaratoria (dicono che cosa si paga).
 */
export function testoVoceHTML(p: Partita, opz?: OpzioniAtto, fallback: OpzioniAtto['descrizione'] = OPZIONI_ATTO_DEFAULT.descrizione): string {
  const modo = opz?.descrizione ?? fallback
  const breve = escHtml(p.descrizione || p.codice)
  if (modo === 'ridotta' || !p.declaratoria) return breve
  const lunga = modo === 'estesa' ? p.declaratoria : accorciaTesto(p.declaratoria, (opz?.righeIniziali ?? OPZIONI_ATTO_DEFAULT.righeIniziali) * CARATTERI_PER_RIGA, (opz?.righeFinali ?? OPZIONI_ATTO_DEFAULT.righeFinali) * CARATTERI_PER_RIGA)
  return `${breve}<span class="sub">${escHtml(lunga)}</span>`
}

/** Il piè normativo di un atto: nel lavoro privato il Codice non si applica, e non si cita. */
export function discDi(appalto: Appalto, testo: string): string {
  if (!appalto.privato) return testo
  return /IVA/.test(testo) ? 'Lavoro privato. Importi al netto di IVA.' : 'Lavoro privato.'
}

/** «ritenuta di garanzia 0,50% (art. 11 c. 6)» nel pubblico; quella del contratto nel privato. */
export function etichettaRitenuta(appalto: Appalto): string {
  const pct = appalto.ritenutaPct != null ? appalto.ritenutaPct : appalto.privato ? 0 : 0.5
  const s = pct.toFixed(2).replace('.', ',')
  return appalto.privato || appalto.ritenutaPct != null && appalto.ritenutaPct !== 0.5
    ? `ritenuta di garanzia ${s}% (da contratto)`
    : `ritenuta di garanzia ${s}% (art. 11 c. 6)`
}

/** «Borgofranco, 15/05/2026»: luogo e data in calce all'atto, prima delle firme. */
export function luogoDataHTML(appalto: Appalto, data?: string | null): string {
  const parti = [appalto.comune, data].filter(Boolean) as string[]
  return parti.length ? `<p class="prose" style="margin-top:6mm">${escHtml(parti.join(', '))}</p>` : ''
}
