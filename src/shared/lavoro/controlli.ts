/**
 * IL CONTROLLO DEL LAVORO: che cosa MANCA e che cosa NON TORNA, detto in chiaro e
 * col posto dove si corregge. Lo usa Lavoro («Controlla il lavoro») e lo legge
 * l'assistente IA (controlla_lavoro) per guidare la compilazione: le stesse regole,
 * con o senza IA.
 *
 * Livelli: «errore» = un dato sbagliato o che manca per un atto che si sta già
 * facendo; «avviso» = da guardare; «nota» = un promemoria (proposte in attesa,
 * prezzi da verificare). Modulo PURO.
 */
import { calcolaAnalisi } from '../compositore/analisi-prezzi'
import { calcolaQE, normalizzaQE } from '../quadro-economico'
import { campoLavoro, campiPer, ePrivato, leggiData, valoreCampo } from './campi-lavoro'
import { analisiDi, usiAnalisi } from './analisi'
import { composizioniPerse } from './analisi-congelate'
import { contratto, importiRevisione, quantitaVoce, sigla, type Lavoro, type Revisione } from './modello'
import { contaProposte } from './proposte'
import { ambitoDi, descrittoreAmbito, titoloNellAmbitoEsiste } from './normativa'
import { nomePratica, praticheDi } from './pratiche'
import { contestoQE } from './qe-lavoro'
import { type ScaffaleControlli, controlliPrezzario } from './controllo-prezzario'
import { controlliRichiami } from './richiami'
import { DOCUMENTI_SPECIFICA, specificheDi } from './specifiche'

export type LivelloControllo = 'errore' | 'avviso' | 'nota'
export type AreaControllo = 'dati' | 'contratto' | 'computo' | 'analisi' | 'quadro economico' | 'tavole' | 'documenti' | 'proposte'

export interface Controllo {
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
}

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
  if (l.revisioni.length) out.push({ campo: 'dati.progettista', perche: 'firma il computo', livello: 'avviso' })
  if (!privato) {
    out.push({ campo: 'dati.cup', perche: 'obbligatorio negli atti di un\'opera pubblica', livello: 'avviso' })
    out.push({ campo: 'dati.rup', perche: 'firma gli atti di un\'opera pubblica', livello: 'avviso' })
  }
  if (c) {
    out.push({ campo: 'dati.impresa', perche: 'c\'è il contratto', livello: 'errore' })
    out.push({ campo: 'dati.direttoreLavori', perche: 'c\'è il contratto', livello: 'errore' })
    if (!privato) out.push({ campo: 'dati.cig', perche: 'c\'è il contratto', livello: 'avviso' })
    if (c.stato === 'chiusa') {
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

function controlliDati(l: Lavoro): Controllo[] {
  const out: Controllo[] = []
  const validi = new Set(campiPer(l).map((x) => x.id))
  for (const r of campiRichiesti(l)) {
    if (!validi.has(r.campo) || valoreCampo(l, r.campo) != null) continue
    out.push({ livello: r.livello, area: r.campo.startsWith('dati.') ? 'dati' : 'contratto', campo: r.campo, testo: `Manca «${campoLavoro(r.campo)!.etichetta}»: ${r.perche}.` })
  }
  // le date scritte devono essere date, e in ordine
  for (const c of campiPer(l).filter((x) => x.tipo === 'data')) {
    const v = valoreCampo(l, c.id)
    if (v != null && !leggiData(v)) out.push({ livello: 'errore', area: c.id.startsWith('dati.') ? 'dati' : 'contratto', campo: c.id, testo: `«${c.etichetta}» non è una data gg/mm/aaaa: «${String(v)}».` })
  }
  const d = (id: string): Date | null => leggiData(valoreCampo(l, id))
  const prima = (a: string, b: string, testo: string): void => {
    const x = d(a), y = d(b)
    if (x && y && x > y) out.push({ livello: 'errore', area: 'contratto', campo: b, testo })
  }
  prima('contabilita.dataStipula', 'contabilita.dataConsegna', 'La consegna dei lavori viene prima della stipula del contratto: va bene solo con la consegna in via d\'urgenza, da dire nel verbale.')
  prima('contabilita.dataConsegna', 'contabilita.dataUltimazione', 'L\'ultimazione viene prima della consegna dei lavori.')
  prima('contabilita.dataConsegna', 'contabilita.dataInizioLavori', 'L\'inizio dei lavori viene prima della consegna.')
  const cons = d('contabilita.dataConsegna')
  if (cons) for (const a of l.avanzamenti) {
    const x = leggiData(a.data)
    if (x && x < cons) out.push({ livello: 'avviso', area: 'contratto', dove: a.id, testo: `${a.tipo === 'sal' ? 'Il SAL' : 'L\'avanzamento'} n. ${a.n} (${a.data}) viene prima della consegna dei lavori (${valoreCampo(l, 'contabilita.dataConsegna')}).` })
  }
  return out
}

/** Le revisioni da guardare: quelle aperte, e la più recente se sono tutte chiuse. */
function revisioniDaGuardare(l: Lavoro): Revisione[] {
  const ord = [...l.revisioni].sort((a, b) => a.ordine - b.ordine)
  const aperte = ord.filter((r) => r.stato === 'aperta')
  return aperte.length ? aperte : ord.slice(-1)
}

function controlliComputo(l: Lavoro): Controllo[] {
  const out: Controllo[] = []
  for (const r of revisioniDaGuardare(l)) {
    const s = sigla(r.numero)
    const art = new Map(r.articoli.map((a) => [a.id, a]))
    if (!r.voci.length && !r.contratto?.libero) out.push({ livello: 'avviso', area: 'computo', dove: r.id, testo: `${s}: nessuna voce.` })
    const senzaArticolo = r.voci.filter((v) => !art.has(v.articolo)).length
    if (senzaArticolo) out.push({ livello: 'errore', area: 'computo', dove: r.id, testo: `${s}: ${senzaArticolo} voc${senzaArticolo === 1 ? 'e' : 'i'} senza articolo nell'elenco prezzi.` })
    const usati = new Set(r.voci.map((v) => v.articolo))
    const senzaPrezzo = r.articoli.filter((a) => usati.has(a.id) && !(a.prezzo! > 0))
    if (senzaPrezzo.length) out.push({ livello: 'errore', area: 'computo', dove: r.id, testo: `${s}: ${senzaPrezzo.length === 1 ? 'un articolo usato è' : `${senzaPrezzo.length} articoli usati sono`} senza prezzo: ${senzaPrezzo.slice(0, 5).map((a) => a.codice).join(', ')}${senzaPrezzo.length > 5 ? '…' : ''}.` })
    const zero = r.voci.filter((v) => art.has(v.articolo) && !(quantitaVoce(v) > 0) && !v.corpo)
    if (zero.length) out.push({ livello: 'avviso', area: 'computo', dove: r.id, testo: `${s}: ${zero.length === 1 ? 'una voce ha' : `${zero.length} voci hanno`} quantità zero o negativa: ${zero.slice(0, 5).map((v) => art.get(v.articolo)!.codice).join(', ')}${zero.length > 5 ? '…' : ''}.` })
    const senzaCategoria = r.voci.filter((v) => !v.categoria).length
    if (senzaCategoria && senzaCategoria < r.voci.length) out.push({ livello: 'nota', area: 'computo', dove: r.id, testo: `${s}: ${senzaCategoria} voc${senzaCategoria === 1 ? 'e' : 'i'} senza categoria, mentre le altre ce l'hanno.` })
    const avvisate = r.voci.filter((v) => v.misure.some((m) => m.pdf && (m.descrizione ?? '').startsWith('⚠'))).length
    if (avvisate) out.push({ livello: 'avviso', area: 'tavole', dove: r.id, testo: `${s}: ${avvisate} voc${avvisate === 1 ? 'e ha' : 'i hanno'} righe legate a una misura delle tavole che non si trova più (o senza scala).` })
    const nonUsati = r.articoli.filter((a) => !usati.has(a.id)).length
    if (nonUsati && r.tipo !== 'contratto') out.push({ livello: 'nota', area: 'computo', dove: r.id, testo: `${s}: ${nonUsati} articol${nonUsati === 1 ? 'o' : 'i'} dell'elenco senza voci.` })
  }
  return out
}

function controlliAnalisi(l: Lavoro): Controllo[] {
  const out: Controllo[] = []
  for (const a of analisiDi(l)) {
    const nome = `${a.codice} ${a.descrizioneBreve}`.trim()
    if (!a.righe.length) { out.push({ livello: 'avviso', area: 'analisi', dove: a.id, testo: `L'analisi ${nome} non ha righe.` }); continue }
    const daVer = a.righe.filter((r) => r.daVerificare)
    if (daVer.length) out.push({ livello: 'nota', area: 'analisi', dove: a.id, testo: `L'analisi ${nome} ha ${daVer.length === 1 ? 'un prezzo' : `${daVer.length} prezzi`} da verificare: ${daVer.map((r) => r.descrizione).join('; ')}.` })
    const zero = a.righe.filter((r) => !(r.prezzoUnitario > 0) || !(r.quantita > 0))
    if (zero.length) out.push({ livello: 'avviso', area: 'analisi', dove: a.id, testo: `L'analisi ${nome}: ${zero.length === 1 ? 'una riga è' : `${zero.length} righe sono`} senza prezzo o quantità (${zero.map((r) => r.descrizione || '—').join('; ')}).` })
    if (!a.righe.some((r) => r.tipo === 'manodopera' || (r.incMdo ?? 0) > 0)) out.push({ livello: 'nota', area: 'analisi', dove: a.id, testo: `L'analisi ${nome} non ha manodopera: la posa è compresa nel prezzo del fornitore?` })
    for (const u of usiAnalisi(l, a.id)) {
      if (!u.aggiornato && u.aperta) out.push({ livello: 'avviso', area: 'analisi', dove: a.id, testo: `L'analisi ${nome} dà ${calcolaAnalisi(a).prezzoUnitario.toLocaleString('it-IT', { minimumFractionDigits: 2 })} €, ma in ${sigla(u.numero)} il prezzo è ${u.prezzo == null ? 'vuoto' : `${u.prezzo.toLocaleString('it-IT', { minimumFractionDigits: 2 })} €`}: va riapplicata.` })
    }
  }
  // una composizione consegnata che non c'è più (lavori di prima delle copie congelate): si dice, non si inventa
  for (const r of l.revisioni) {
    const perse = composizioniPerse(l, r)
    if (perse.length) out.push({ livello: 'avviso', area: 'analisi', dove: r.id, testo: `${sigla(r.numero)} è chiusa, ma ${perse.length === 1 ? 'l\'analisi di un suo prezzo è stata cambiata' : `le analisi di ${perse.length} suoi prezzi sono state cambiate`} dopo: ${perse.slice(0, 5).map((a) => a.codice).join(', ')}${perse.length > 5 ? '…' : ''}. La composizione consegnata non è più nel lavoro (si ritrova in una copia precedente del file).` })
  }
  return out
}

function controlliQE(l: Lavoro): Controllo[] {
  const out: Controllo[] = []
  for (const r of revisioniDaGuardare(l)) {
    if (!r.qe) continue
    const imp = importiRevisione(r)
    const q = calcolaQE(normalizzaQE(r.qe), imp.totale, imp.sicurezza, contestoQE(l, r))
    const s = sigla(r.numero)
    for (const a of q.avvisi) out.push({ livello: 'avviso', area: 'quadro economico', dove: r.id, testo: `${s}, QE ${a.codice}: ${a.testo}` })
    for (const t of q.controlliIva ?? []) out.push({ livello: 'avviso', area: 'quadro economico', dove: r.id, testo: `${s}, IVA: ${t}` })
    if (q.scarto != null && Math.abs(q.scarto) >= 0.01) out.push({ livello: 'errore', area: 'quadro economico', dove: r.id, testo: `${s}: il quadro economico non torna col totale fisso (scarto ${q.scarto.toLocaleString('it-IT', { minimumFractionDigits: 2 })} €).` })
    for (const rg of q.righeB) if (rg.parcellaOra != null && Math.abs(rg.parcellaOra - rg.importo) >= 0.01) out.push({ livello: 'avviso', area: 'quadro economico', dove: r.id, testo: `${s}, QE ${rg.codice}: la parcella «${rg.parcellaNome ?? ''}» oggi vale ${rg.parcellaOra.toLocaleString('it-IT', { minimumFractionDigits: 2 })} €, il quadro ne ha copiato ${rg.importo.toLocaleString('it-IT', { minimumFractionDigits: 2 })}.` })
  }
  return out
}

function controlliSpecifiche(l: Lavoro): Controllo[] {
  const codici = new Set(l.revisioni.flatMap((r) => r.articoli.map((a) => a.codice.trim())))
  return specificheDi(l)
    .filter((s) => s.articolo && !codici.has(s.articolo.trim()))
    .map((s): Controllo => ({ livello: 'avviso', area: 'documenti', dove: s.id, testo: `Il testo «${s.titolo}» (${DOCUMENTI_SPECIFICA[s.documento]}) è legato all'articolo ${s.articolo}, che non è più in nessun elenco prezzi.` }))
}

/** Le pratiche hanno titoli che la normativa scelta conosce? */
function controlliNormativa(l: Lavoro): Controllo[] {
  if (!ePrivato(l)) return []
  const a = ambitoDi(l)
  return praticheDi(l)
    .filter((p) => !titoloNellAmbitoEsiste(p.tipo, a))
    .map((p): Controllo => ({ livello: 'errore', area: 'dati', campo: 'contabilita.ambitoNormativo', testo: `La pratica «${nomePratica(l, p)}» è un titolo che c'è solo nel Codice regionale del FVG, ma la normativa del lavoro è ${descrittoreAmbito(a).nome.toLowerCase()} (${descrittoreAmbito(a).legge}): cambia il titolo o la normativa.` }))
}

/** Tutti i controlli del lavoro, dagli errori alle note. Con i prezzari di chi chiama, anche gli articoli contro il prezzario. */
export function controllaLavoro(l: Lavoro, prezzari?: ScaffaleControlli): Controllo[] {
  const out = [...controlliDati(l), ...controlliNormativa(l), ...controlliComputo(l), ...controlliRichiami(l), ...(prezzari ? controlliPrezzario(l, prezzari) : []), ...controlliAnalisi(l), ...controlliQE(l), ...controlliSpecifiche(l)]
  const n = contaProposte(l)
  if (n) out.push({ livello: 'nota', area: 'proposte', testo: `${n === 1 ? 'Una proposta' : `${n} proposte`} dell'assistente IA da rivedere: sopra il computo, sopra il SAL, in Contabilità, nel cronoprogramma o nei registri di cantiere.` })
  return out.sort((a, b) => ORDINE[a.livello] - ORDINE[b.livello])
}

/** In breve: quanti errori, avvisi e note. */
export function riassuntoControlli(c: Controllo[]): Record<LivelloControllo, number> {
  return { errore: c.filter((x) => x.livello === 'errore').length, avviso: c.filter((x) => x.livello === 'avviso').length, nota: c.filter((x) => x.livello === 'nota').length }
}
