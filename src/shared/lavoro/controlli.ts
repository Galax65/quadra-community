/**
 * IL CONTROLLO DEL LAVORO: che cosa MANCA e che cosa NON TORNA, detto in chiaro e
 * col posto dove si corregge. Lo usa Lavoro («Controlla il lavoro») e lo legge
 * l'assistente IA (controlla_lavoro) per guidare la compilazione: le stesse regole,
 * con o senza IA.
 *
 * Livelli: «errore» = un dato sbagliato o che manca per un atto che si sta già
 * facendo; «avviso» = da guardare; «nota» = un promemoria (proposte in attesa,
 * prezzi da verificare). Ogni controllo è una REGOLA del registro (shared/revisore): lì c'è
 * la spiegazione, qui il conto. Un controllo si chiude con una nota (`chiudiControllo`) e
 * torna se cambiano i dati da cui viene. Modulo PURO.
 */
import { controlliValidita } from './validita-prezzario'
import { calcolaAnalisi } from '../compositore/analisi-prezzi'
import { calcolaQE, normalizzaQE } from '../quadro-economico'
import { campoLavoro, campiPer, ePrivato, leggiData, valoreCampo } from './campi-lavoro'
import { analisiDi, usiAnalisi } from './analisi'
import { composizioniPerse } from './analisi-congelate'
import { contratto, importiRevisione, quantitaVoce, sigla, type Lavoro, type Revisione } from './modello'
import { haParte } from './parti'
import { contaProposte } from './proposte'
import { ambitoDi, descrittoreAmbito, titoloNellAmbitoEsiste } from './normativa'
import { nomePratica, praticheDi } from './pratiche'
import { contestoQE } from './qe-lavoro'
import { type ScaffaleControlli, controlliPrezzario } from './controllo-prezzario'
import { controlliRichiami } from './richiami'
import { DOCUMENTI_SPECIFICA, specificheDi } from './specifiche'
import { type Chiudibile, chiudiCon, dividi, hash, riapriDa } from '../revisore/chiusi'
import { type Taratura, accesa } from '../revisore/regole'
import { REGISTRO_LAVORO } from '../revisore/regole-lavoro'
import { type Collegata, controlliCollegate } from '../revisore/collegate'
import { contestoComputo, controlliVoci, detrazioneMaggiore } from '../revisore/computo'
import { controlliParti } from '../revisore/parti'
import { controlliPrezzi } from '../revisore/prezzi'
import { controlliSal } from '../revisore/sal'

export type LivelloControllo = 'errore' | 'avviso' | 'nota'
export type AreaControllo = 'dati' | 'contratto' | 'computo' | 'analisi' | 'quadro economico' | 'tavole' | 'cronoprogramma' | 'contabilità' | 'documenti' | 'proposte'

/** Una voce, una riga, un articolo di cui parla un controllo: per segnarli nella griglia e per andarci. */
export interface Posto { voce?: string; riga?: number; articolo?: string; /** Il fattore da guardare, se si sa quale. */ cella?: 'n' | 'l1' | 'l2' | 'h' }

/** Quello che una regola ha trovato. */
export interface Trovato {
  /** L'id della regola (REGISTRO_LAVORO). */
  regola: string
  livello: LivelloControllo
  area: AreaControllo
  testo: string
  /** Il campo da compilare (CAMPI_LAVORO), se il rimedio è un campo. */
  campo?: string
  /** La revisione, l'analisi, la tavola: l'id, per andarci. */
  dove?: string
  /** L'articolo dell'elenco prezzi (in `dove`), se il rimedio è lì. */
  articolo?: string
  /** Una scritta «vedi voce» che può diventare un richiamo: la voce e l'indice della riga (richiami.ts). */
  richiamo?: { voce: string; riga: number }
  /** Le voci e gli articoli di `dove` di cui si parla, tutti: il testo ne nomina i primi. */
  posti?: Posto[]
  /** Distingue due esiti della stessa regola nello stesso posto. */
  che?: string
  /** I dati da cui viene, se il testo dice anche altro (un numero d'ordine che si sposta). Assente: il testo. */
  dati?: string
  /** Il rimedio, quando è uno solo e viene da una fonte (il prezzario): il valore di adesso e quello nuovo. Lo applica l'utente. */
  correzione?: Correzione
  /** Le voci di prezzario che dicono la stessa cosa di un nuovo prezzo. */
  candidate?: Candidata[]
}
/** Una correzione dell'articolo `articolo` di `dove`. */
export interface Correzione { campo: 'prezzo' | 'descrizione'; adesso: string | number | null; nuovo: string | number }
export interface Candidata { codice: string; descrizione: string; um: string; prezzo: number | null; prezzario: string }

/** Un esito con il suo nome e i dati da cui viene (Chiudibile). */
export interface Controllo extends Trovato, Chiudibile {}
export interface ControlloChiuso extends Controllo { nota: string; data?: string }

const ORDINE: Record<LivelloControllo, number> = { errore: 0, avviso: 1, nota: 2 }

/** I campi che servono, secondo quel che il lavoro ha già: progetto, contratto, contabilità. */
function campiRichiesti(l: Lavoro): { campo: string; perche: string; livello: LivelloControllo }[] {
  const privato = ePrivato(l)
  const c = contratto(l)
  const contabilita = l.avanzamenti.length > 0
  const out: { campo: string; perche: string; livello: LivelloControllo }[] = [
    { campo: 'dati.oggetto', perche: 'sta in testa a ogni stampa', livello: 'errore' },
    { campo: 'dati.committente', perche: 'sta in testa a ogni stampa', livello: 'errore' },
    { campo: 'dati.comune', perche: 'il luogo dei lavori', livello: 'avviso' },
  ]
  // la contabilità non si usa in questo file (parti.ts): i dati che chiederebbe restano facoltativi, gli errori no
  const usata = haParte(l, 'contabilita')
  if (l.revisioni.length) out.push({ campo: 'dati.progettista', perche: 'firma il computo', livello: 'avviso' })
  if (!privato) {
    out.push({ campo: 'dati.cup', perche: 'obbligatorio negli atti di un\'opera pubblica', livello: 'avviso' })
    out.push({ campo: 'dati.rup', perche: 'firma gli atti di un\'opera pubblica', livello: 'avviso' })
  }
  if (c) {
    out.push({ campo: 'dati.impresa', perche: 'c\'è il contratto', livello: 'errore' })
    out.push({ campo: 'dati.direttoreLavori', perche: 'c\'è il contratto', livello: 'errore' })
    if (!privato && usata) out.push({ campo: 'dati.cig', perche: 'c\'è il contratto', livello: 'avviso' })
    if (c.stato === 'chiusa' && usata) {
      out.push({ campo: 'contabilita.dataStipula', perche: 'il contratto è stipulato', livello: 'avviso' })
      if (!privato) out.push({ campo: 'contabilita.numeroContratto', perche: 'gli atti citano il contratto', livello: 'avviso' })
    }
  }
  if (contabilita) {
    out.push({ campo: 'contabilita.dataConsegna', perche: 'ci sono SAL: i tempi contano dalla consegna', livello: 'errore' })
    out.push({ campo: 'contabilita.giorniUtili', perche: 'ci sono SAL: serve il termine dei lavori', livello: 'errore' })
  }
  return out
}

function controlliDati(l: Lavoro): Trovato[] {
  const out: Trovato[] = []
  const validi = new Set(campiPer(l).map((x) => x.id))
  for (const r of campiRichiesti(l)) {
    if (!validi.has(r.campo) || valoreCampo(l, r.campo) != null) continue
    out.push({ regola: r.livello === 'errore' ? 'dati.campo-necessario' : 'dati.campo-consigliato', livello: r.livello, area: r.campo.startsWith('dati.') ? 'dati' : 'contratto', campo: r.campo, testo: `Manca «${campoLavoro(r.campo)!.etichetta}»: ${r.perche}.` })
  }
  // le date scritte devono essere date, e in ordine
  for (const c of campiPer(l).filter((x) => x.tipo === 'data')) {
    const v = valoreCampo(l, c.id)
    if (v != null && !leggiData(v)) out.push({ regola: 'dati.data-non-valida', livello: 'errore', area: c.id.startsWith('dati.') ? 'dati' : 'contratto', campo: c.id, testo: `«${c.etichetta}» non è una data gg/mm/aaaa: «${String(v)}».` })
  }
  const d = (id: string): Date | null => leggiData(valoreCampo(l, id))
  const prima = (regola: string, a: string, b: string, testo: string): void => {
    const x = d(a), y = d(b)
    if (x && y && x > y) out.push({ regola, livello: 'errore', area: 'contratto', campo: b, testo })
  }
  prima('contratto.consegna-prima-della-stipula', 'contabilita.dataStipula', 'contabilita.dataConsegna', 'La consegna dei lavori viene prima della stipula del contratto: va bene solo con la consegna in via d\'urgenza, da dire nel verbale.')
  prima('contratto.ultimazione-prima-della-consegna', 'contabilita.dataConsegna', 'contabilita.dataUltimazione', 'L\'ultimazione viene prima della consegna dei lavori.')
  prima('contratto.inizio-prima-della-consegna', 'contabilita.dataConsegna', 'contabilita.dataInizioLavori', 'L\'inizio dei lavori viene prima della consegna.')
  const cons = d('contabilita.dataConsegna')
  if (cons) for (const a of l.avanzamenti) {
    const x = leggiData(a.data)
    if (x && x < cons) out.push({ regola: 'contratto.sal-prima-della-consegna', livello: 'avviso', area: 'contratto', dove: a.id, testo: `${a.tipo === 'sal' ? 'Il SAL' : 'L\'avanzamento'} n. ${a.n} (${a.data}) viene prima della consegna dei lavori (${valoreCampo(l, 'contabilita.dataConsegna')}).` })
  }
  return out
}

/** Le revisioni da guardare: quelle aperte, e la più recente se sono tutte chiuse. */
function revisioniDaGuardare(l: Lavoro): Revisione[] {
  const ord = [...l.revisioni].sort((a, b) => a.ordine - b.ordine)
  const aperte = ord.filter((r) => r.stato === 'aperta')
  return aperte.length ? aperte : ord.slice(-1)
}

const delleVoci = (vv: { id: string }[]): Posto[] => vv.map((v) => ({ voce: v.id }))
/** Il testo di un avviso senza le sue cifre: dice di quale avviso si tratta anche quando gli importi cambiano. */
const senzaNumeri = (t: string): string => hash(t.replace(/\d+/g, '#'))

/** Quello che le regole ricevono da chi chiama: i prezzari, le scelte dello studio, la sua tabella delle lavorazioni collegate. */
export interface OpzioniEsame { prezzari?: ScaffaleControlli; taratura?: Taratura; collegate?: readonly Collegata[]; /** Per le regole che guardano il calendario; senza, valgono solo le date scritte nel lavoro. */ oggi?: Date }

/** Le regole del Revisore sul computo: solo le revisioni aperte, che si possono ancora correggere. Il contratto copia le voci del progetto. */
function controlliRevisore(l: Lavoro, o: OpzioniEsame): Trovato[] {
  return l.revisioni.filter((r) => r.stato === 'aperta' && r.tipo !== 'contratto' && r.voci.length).flatMap((r) => {
    const c = contestoComputo(r, o.taratura)
    return [...controlliVoci(c, ePrivato(l)), ...controlliPrezzi(l, r, o.prezzari, o.taratura), ...controlliValidita(l, r, o.oggi), ...(accesa(REGISTRO_LAVORO.get('computo.lavorazione-collegata')!, o.taratura) ? controlliCollegate(c, o.collegate) : [])]
  })
}

function controlliComputo(l: Lavoro, t?: Taratura): Trovato[] {
  const out: Trovato[] = []
  // se le detrazioni superano il resto, lo dice la sua regola, con le righe: non due volte
  const detta = (r: Revisione, v: Revisione['voci'][number]): boolean => r.stato === 'aperta' && r.tipo !== 'contratto' && accesa(REGISTRO_LAVORO.get('computo.detrazione-maggiore')!, t) && !!detrazioneMaggiore(v)
  for (const r of revisioniDaGuardare(l)) {
    const s = sigla(r.numero)
    const art = new Map(r.articoli.map((a) => [a.id, a]))
    if (!r.voci.length && !r.contratto?.libero) out.push({ regola: 'computo.vuoto', livello: 'avviso', area: 'computo', dove: r.id, testo: `${s}: nessuna voce.` })
    const orfane = r.voci.filter((v) => !art.has(v.articolo)), senzaArticolo = orfane.length
    if (senzaArticolo) out.push({ regola: 'computo.voce-senza-articolo', livello: 'errore', area: 'computo', dove: r.id, posti: delleVoci(orfane), testo: `${s}: ${senzaArticolo} voc${senzaArticolo === 1 ? 'e' : 'i'} senza articolo nell'elenco prezzi.` })
    const usati = new Set(r.voci.map((v) => v.articolo))
    const senzaPrezzo = r.articoli.filter((a) => usati.has(a.id) && !(a.prezzo! > 0)), vuoti = new Set(senzaPrezzo.map((a) => a.id))
    if (senzaPrezzo.length) out.push({ regola: 'computo.articolo-senza-prezzo', livello: 'errore', area: 'computo', dove: r.id, posti: r.voci.filter((v) => vuoti.has(v.articolo)).map((v) => ({ voce: v.id, articolo: v.articolo })), testo: `${s}: ${senzaPrezzo.length === 1 ? 'un articolo usato è' : `${senzaPrezzo.length} articoli usati sono`} senza prezzo: ${senzaPrezzo.slice(0, 5).map((a) => a.codice).join(', ')}${senzaPrezzo.length > 5 ? '…' : ''}.` })
    const zero = r.voci.filter((v) => art.has(v.articolo) && !(quantitaVoce(v) > 0) && !v.corpo && !detta(r, v))
    if (zero.length) out.push({ regola: 'computo.quantita-zero', livello: 'avviso', area: 'computo', dove: r.id, posti: delleVoci(zero), testo: `${s}: ${zero.length === 1 ? 'una voce ha' : `${zero.length} voci hanno`} quantità zero o negativa: ${zero.slice(0, 5).map((v) => art.get(v.articolo)!.codice).join(', ')}${zero.length > 5 ? '…' : ''}.` })
    const sciolte = r.voci.filter((v) => !v.categoria), senzaCategoria = sciolte.length
    if (senzaCategoria && senzaCategoria < r.voci.length) out.push({ regola: 'computo.senza-categoria', livello: 'nota', area: 'computo', dove: r.id, posti: delleVoci(sciolte), testo: `${s}: ${senzaCategoria} voc${senzaCategoria === 1 ? 'e' : 'i'} senza categoria, mentre le altre ce l'hanno.` })
    const perse = r.voci.flatMap((v) => v.misure.flatMap((m, riga): Posto[] => (m.pdf && (m.descrizione ?? '').startsWith('⚠') ? [{ voce: v.id, riga }] : [])))
    const avvisate = new Set(perse.map((p) => p.voce)).size
    if (avvisate) out.push({ regola: 'computo.misura-della-tavola-persa', livello: 'avviso', area: 'tavole', dove: r.id, posti: perse, testo: `${s}: ${avvisate} voc${avvisate === 1 ? 'e ha' : 'i hanno'} righe legate a una misura delle tavole che non si trova più (o senza scala).` })
    const inutili = r.articoli.filter((a) => !usati.has(a.id)), nonUsati = inutili.length
    if (nonUsati && r.tipo !== 'contratto') out.push({ regola: 'computo.articoli-non-usati', livello: 'nota', area: 'computo', dove: r.id, posti: inutili.map((a) => ({ articolo: a.id })), testo: `${s}: ${nonUsati} articol${nonUsati === 1 ? 'o' : 'i'} dell'elenco senza voci.` })
  }
  return out
}

function controlliAnalisi(l: Lavoro): Trovato[] {
  const out: Trovato[] = []
  for (const a of analisiDi(l)) {
    const nome = `${a.codice} ${a.descrizioneBreve}`.trim()
    if (!a.righe.length) { out.push({ regola: 'analisi.vuota', livello: 'avviso', area: 'analisi', dove: a.id, testo: `L'analisi ${nome} non ha righe.` }); continue }
    const daVer = a.righe.filter((r) => r.daVerificare)
    if (daVer.length) out.push({ regola: 'analisi.prezzo-da-verificare', livello: 'nota', area: 'analisi', dove: a.id, testo: `L'analisi ${nome} ha ${daVer.length === 1 ? 'un prezzo' : `${daVer.length} prezzi`} da verificare: ${daVer.map((r) => r.descrizione).join('; ')}.` })
    const zero = a.righe.filter((r) => !(r.prezzoUnitario > 0) || !(r.quantita > 0))
    if (zero.length) out.push({ regola: 'analisi.riga-incompleta', livello: 'avviso', area: 'analisi', dove: a.id, testo: `L'analisi ${nome}: ${zero.length === 1 ? 'una riga è' : `${zero.length} righe sono`} senza prezzo o quantità (${zero.map((r) => r.descrizione || '—').join('; ')}).` })
    if (!a.righe.some((r) => r.tipo === 'manodopera' || (r.incMdo ?? 0) > 0)) out.push({ regola: 'analisi.senza-manodopera', livello: 'nota', area: 'analisi', dove: a.id, testo: `L'analisi ${nome} non ha manodopera: la posa è compresa nel prezzo del fornitore?` })
    for (const u of usiAnalisi(l, a.id)) {
      if (!u.aggiornato && u.aperta) out.push({ regola: 'analisi.da-riapplicare', livello: 'avviso', area: 'analisi', dove: a.id, che: u.rev, testo: `L'analisi ${nome} dà ${calcolaAnalisi(a).prezzoUnitario.toLocaleString('it-IT', { minimumFractionDigits: 2 })} €, ma in ${sigla(u.numero)} il prezzo è ${u.prezzo == null ? 'vuoto' : `${u.prezzo.toLocaleString('it-IT', { minimumFractionDigits: 2 })} €`}: va riapplicata.` })
    }
  }
  // una composizione consegnata che non c'è più (lavori di prima delle copie congelate): si dice, non si inventa
  for (const r of l.revisioni) {
    const perse = composizioniPerse(l, r)
    if (perse.length) out.push({ regola: 'analisi.composizione-persa', livello: 'avviso', area: 'analisi', dove: r.id, posti: perse.map((a) => ({ articolo: a.id })), testo: `${sigla(r.numero)} è chiusa, ma ${perse.length === 1 ? 'l\'analisi di un suo prezzo è stata cambiata' : `le analisi di ${perse.length} suoi prezzi sono state cambiate`} dopo: ${perse.slice(0, 5).map((a) => a.codice).join(', ')}${perse.length > 5 ? '…' : ''}. La composizione consegnata non è più nel lavoro (si ritrova in una copia precedente del file).` })
  }
  return out
}

function controlliQE(l: Lavoro): Trovato[] {
  const out: Trovato[] = []
  for (const r of revisioniDaGuardare(l)) {
    if (!r.qe) continue
    const imp = importiRevisione(r)
    const q = calcolaQE(normalizzaQE(r.qe), imp.totale, imp.sicurezza, contestoQE(l, r))
    const s = sigla(r.numero)
    for (const a of q.avvisi) out.push({ regola: 'qe.riga-da-guardare', livello: 'avviso', area: 'quadro economico', dove: r.id, che: `${a.codice} ${senzaNumeri(a.testo)}`, testo: `${s}, QE ${a.codice}: ${a.testo}` })
    for (const t of q.controlliIva ?? []) out.push({ regola: 'qe.iva', livello: 'avviso', area: 'quadro economico', dove: r.id, che: senzaNumeri(t), testo: `${s}, IVA: ${t}` })
    if (q.scarto != null && Math.abs(q.scarto) >= 0.01) out.push({ regola: 'qe.totale-fisso', livello: 'errore', area: 'quadro economico', dove: r.id, testo: `${s}: il quadro economico non torna col totale fisso (scarto ${q.scarto.toLocaleString('it-IT', { minimumFractionDigits: 2 })} €).` })
    for (const rg of q.righeB) if (rg.parcellaOra != null && Math.abs(rg.parcellaOra - rg.importo) >= 0.01) out.push({ regola: 'qe.parcella-cambiata', livello: 'avviso', area: 'quadro economico', dove: r.id, che: rg.codice, testo: `${s}, QE ${rg.codice}: la parcella «${rg.parcellaNome ?? ''}» oggi vale ${rg.parcellaOra.toLocaleString('it-IT', { minimumFractionDigits: 2 })} €, il quadro ne ha copiato ${rg.importo.toLocaleString('it-IT', { minimumFractionDigits: 2 })}.` })
  }
  return out
}

function controlliSpecifiche(l: Lavoro): Trovato[] {
  const codici = new Set(l.revisioni.flatMap((r) => r.articoli.map((a) => a.codice.trim())))
  return specificheDi(l)
    .filter((s) => s.articolo && !codici.has(s.articolo.trim()))
    .map((s): Trovato => ({ regola: 'documenti.specifica-senza-articolo', livello: 'avviso', area: 'documenti', dove: s.id, testo: `Il testo «${s.titolo}» (${DOCUMENTI_SPECIFICA[s.documento]}) è legato all'articolo ${s.articolo}, che non è più in nessun elenco prezzi.` }))
}

/** Le pratiche hanno titoli che la normativa scelta conosce? */
function controlliNormativa(l: Lavoro): Trovato[] {
  if (!ePrivato(l)) return []
  const a = ambitoDi(l)
  return praticheDi(l)
    .filter((p) => !titoloNellAmbitoEsiste(p.tipo, a))
    .map((p): Trovato => ({ regola: 'dati.titolo-fuori-normativa', livello: 'errore', area: 'dati', campo: 'contabilita.ambitoNormativo', che: p.id, testo: `La pratica «${nomePratica(l, p)}» è un titolo che c'è solo nel Codice regionale del FVG, ma la normativa del lavoro è ${descrittoreAmbito(a).breve} (${descrittoreAmbito(a).legge}): cambia il titolo o la normativa.` }))
}

/** Chi è un esito (la regola, il posto) e da quali dati viene: se i dati cambiano, una nota messa prima non vale più. */
function conChiave(t: Trovato): Controllo {
  const p = t.richiamo
  return {
    ...t, chiave: [t.regola, t.dove, t.campo ?? t.articolo ?? p?.voce, p?.riga, t.che].map((x) => x ?? '').join('|').replace(/\|+$/, ''),
    impronta: `${t.dati ?? t.testo}${t.posti ? ` ${JSON.stringify(t.posti)}` : ''}`,
  }
}

/**
 * L'esame del lavoro: i controlli aperti, dagli errori alle note, e quelli chiusi con una nota.
 * Con i prezzari di chi chiama, anche gli articoli contro il prezzario. `taratura`: le scelte
 * dello studio (regole spente).
 */
export function esaminaLavoro(l: Lavoro, o: OpzioniEsame = {}): { aperti: Controllo[]; chiusi: ControlloChiuso[] } {
  const out = [...controlliDati(l), ...controlliNormativa(l), ...controlliComputo(l, o.taratura), ...controlliRevisore(l, o), ...controlliRichiami(l), ...(o.prezzari ? controlliPrezzario(l, o.prezzari) : []), ...controlliAnalisi(l), ...controlliQE(l), ...controlliSpecifiche(l)]
  out.push(...controlliParti(l, o.taratura), ...controlliSal(l))
  const n = contaProposte(l)
  if (n) out.push({ regola: 'proposte.da-rivedere', livello: 'nota', area: 'proposte', testo: `${n === 1 ? 'Una proposta' : `${n} proposte`} dell'assistente IA da rivedere: sopra il computo, sopra il SAL, in Contabilità, nel cronoprogramma o nei registri di cantiere.` })
  const accesi = out.filter((c) => accesa(REGISTRO_LAVORO.get(c.regola)!, o.taratura))
  return dividi(accesi.map(conChiave).sort((a, b) => ORDINE[a.livello] - ORDINE[b.livello]), l.revisore?.chiusi)
}

/** I controlli aperti del lavoro, dagli errori alle note. */
export const controllaLavoro = (l: Lavoro, prezzari?: ScaffaleControlli): Controllo[] => esaminaLavoro(l, prezzari ? { prezzari } : {}).aperti

/** «Va bene così, perché…»: chiude un controllo finché i suoi dati restano questi. Non cambia nient'altro. */
export function chiudiControllo(l: Lavoro, c: Chiudibile, nota: string, data?: string): Lavoro {
  return { ...l, revisore: { ...l.revisore, chiusi: chiudiCon(l.revisore?.chiusi, c, nota, data) } }
}
export function riapriControllo(l: Lavoro, chiave: string): Lavoro {
  const chiusi = riapriDa(l.revisore?.chiusi, chiave), { revisore: _, ...resto } = l
  return chiusi ? { ...resto, revisore: { chiusi } } : resto
}

/** In breve: quanti errori, avvisi e note. */
export function riassuntoControlli(c: Pick<Trovato, 'livello'>[]): Record<LivelloControllo, number> {
  return { errore: c.filter((x) => x.livello === 'errore').length, avviso: c.filter((x) => x.livello === 'avviso').length, nota: c.filter((x) => x.livello === 'nota').length }
}
