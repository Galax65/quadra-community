/**
 * L'ALBERO DEL LAVORO, letto dal modello (modello.ts): la sidebar come l'ha
 * disegnata chi lo usa.
 *
 *   DATI DEL LAVORO
 *   ANALISI PREZZI
 *   ELENCO PREZZI        i prezzari caricati
 *   COMPUTO              PFTE rev.00 · Esecutivo rev.02 · …
 *   CONTRATTO            rev.06
 *   CONTABILITÀ          SAL 1 rev.06 · Perizia rev.07 · SAL 3 rev.07 · SAL finale · CRE
 *
 * Tutte le sezioni sono collassabili; sotto ogni tappa, collassati, i suoi
 * DOCUMENTI (le stampe di quella tappa). Un nodo dice che cosa apre (una tappa
 * nella schermata unica, una pagina dei dati, un documento): chi disegna la
 * sidebar non decide niente.
 */
import { nomeSolo } from './nome-revisione'
import { haRuolo, ruoliAttivi } from './incarico'
import { catena, nomeFase, sigla, type Lavoro, type Revisione, type Avanzamento } from './modello'
import { tempiLavoro, datiContabilita } from './contabilita'
import { attiDi } from './atti'
import { haParte } from './parti'
import { analisiDi } from './analisi'
import { calcolaAnalisi } from '../compositore/analisi-prezzi'
import { cronoLavoro } from './cronoprogramma'
import { esitoParcella, parcelleDi } from './parcelle'
import { riepilogoPsc } from './psc'
import { qeRevisione } from './qe-lavoro'

export type IdSezione = 'dati' | 'analisi' | 'prezzi' | 'computo' | 'contratto' | 'contabilita' | 'cantiere' | 'corrispettivi'

/** Un documento di una tappa: si apre nella finestra unica delle stampe. */
export interface DocumentoNodo { tipo: string; titolo: string }

export interface NodoAlbero {
  /** Che cosa apre il clic: una tappa (id), una pagina dei dati, un prezzario. */
  apre: { cosa: 'tappa' | 'dati' | 'contabilita' | 'analisi' | 'prezzario' | 'pagina'; id?: string }
  etichetta: string
  /** «rev.06»: il numero che la tappa porta (il suo, o quello da cui legge i prezzi). */
  sigla?: string
  /** In chiaro, sotto l'etichetta: data, stato. */
  nota?: string
  /** aperta/bozza = si scrive; chiusa/emessa = sola lettura. */
  stato?: 'aperta' | 'chiusa'
  /** Le stampe di questa tappa, collassate sotto il nodo. */
  documenti?: DocumentoNodo[]
  /** Un documento pronto o consegnato: esce da «Aperti di recente» (hub/engine/barra.ts). */
  fatto?: boolean
  /** La fase di un computo («pfte», «esecutivo»): la barra lo mette sotto la riga della sua fase. */
  fase?: string
}

export interface SezioneAlbero {
  id: IdSezione
  titolo: string
  nodi: NodoAlbero[]
}

/* Le stampe di ogni tipo di tappa: le stesse, in qualunque lavoro. */
const DOC: Record<string, DocumentoNodo[]> = {
  computo: [
    { tipo: 'computo-metrico', titolo: 'Computo metrico estimativo' },
    { tipo: 'elenco-prezzi', titolo: 'Elenco prezzi unitari' },
    { tipo: 'stima-lavori', titolo: 'Stima dei lavori' },
    { tipo: 'incidenza-manodopera', titolo: 'Incidenza della manodopera' },
    { tipo: 'incidenza-sicurezza', titolo: 'Incidenza della sicurezza' },
    { tipo: 'quadro-economico', titolo: 'Quadro economico' },
  ],
  contratto: [
    { tipo: 'registro-bianco', titolo: 'Registro in bianco da vidimare' },
    { tipo: 'copertina', titolo: 'Copertina della contabilità' },
    { tipo: 'dati-contratto', titolo: 'Dati del contratto' },
    { tipo: 'elenco-prezzi', titolo: 'Elenco prezzi contrattuale' },
    { tipo: 'computo-metrico', titolo: 'Computo metrico di contratto' },
    { tipo: 'lista-lavorazioni', titolo: 'Lista delle lavorazioni' },
  ],
  perizia: [
    // relazione di perizia, nuovi prezzi e atto di sottomissione: in Documenti
    { tipo: 'quadro-comparativo', titolo: 'Quadro comparativo' },
    { tipo: 'elenco-np', titolo: 'Elenco dei nuovi prezzi' },
  ],
  sal: [
    { tipo: 'fascicolo', titolo: 'Atti del SAL (fascicolo unico)' },
    { tipo: 'consuntivo-pdf', titolo: 'Computo consuntivo' },
    { tipo: 'libretto', titolo: 'Libretto delle misure' },
    { tipo: 'registro', titolo: 'Registro di contabilità' },
    { tipo: 'sommario', titolo: 'Sommario del registro' },
    { tipo: 'sal', titolo: 'Stato di avanzamento lavori' },
    { tipo: 'certificato', titolo: 'Certificato di pagamento' },
  ],
  salFinale: [
    { tipo: 'consuntivo-pdf', titolo: 'Computo consuntivo' },
    { tipo: 'libretto', titolo: 'Libretto delle misure' },
    { tipo: 'registro', titolo: 'Registro di contabilità' },
    { tipo: 'stato-finale', titolo: 'Stato finale dei lavori' },
    { tipo: 'conto-finale', titolo: 'Conto finale' },
  ],
  cre: [
    { tipo: 'consuntivo-pdf', titolo: 'Computo consuntivo' },
    // il CRE e la relazione sul conto finale: in Documenti
    { tipo: 'svincolo', titolo: 'Svincolo della ritenuta di garanzia' },
    { tipo: 'penale', titolo: 'Ritardo e penale' },
  ],
}

const statoRev = (r: Revisione): string =>
  r.stato === 'aperta'
    ? (r.tipo === 'contratto' ? 'in definizione' : r.tipo === 'perizia' ? 'in bozza' : 'in lavorazione')
    : (r.tipo === 'contratto' ? (r.contratto?.prezziOfferti ? 'prezzi offerti' : `ribasso ${String(r.contratto?.ribassoPct ?? 0).replace('.', ',')}%`) : r.tipo === 'perizia' ? 'approvata' : 'chiusa')

function nodoRevisione(r: Revisione, privato = false): NodoAlbero {
  const fase = nomeFase(r.fase, privato), breve = fase === 'PFTE' ? fase : fase.charAt(0).toLowerCase() + fase.slice(1)
  // «Computo esecutivo»: accanto c'è la riga dei documenti della stessa fase, e non deve sembrare la stessa cosa
  const etichetta = r.tipo === 'computo' ? nomeSolo(r, { privato, ripiego: `Computo${breve.includes(' ') ? ',' : ''} ${breve}` })
    : r.tipo === 'contratto' ? 'Contratto'
    : nomeSolo(r, { ripiego: 'Perizia di variante' })
  return {
    apre: { cosa: 'tappa', id: r.id }, etichetta, sigla: sigla(r.numero),
    nota: [r.data, statoRev(r)].filter(Boolean).join(' · '),
    stato: r.stato, documenti: DOC[r.tipo],
    ...(r.tipo === 'computo' ? { fase: (r.fase ?? 'PFTE').toLowerCase() } : {}),
  }
}

function nodoAvanzamento(l: Lavoro, a: Avanzamento): NodoAlbero {
  const da = l.revisioni.find((r) => r.id === a.leggeDa)
  const etichetta = a.tipo === 'sal' ? `SAL ${a.n}` : a.tipo === 'salFinale' ? 'SAL finale' : 'CRE'
  // il libretto dei ferri c'è solo dove c'è una voce del ferro
  const documenti = da?.articoli.some((x) => x.ferro)
    ? DOC[a.tipo]?.flatMap((d) => (d.tipo === 'libretto' ? [d, { tipo: 'libretto-ferri', titolo: 'Libretto dei ferri' }] : [d]))
    : DOC[a.tipo]
  return {
    apre: { cosa: 'tappa', id: a.id }, etichetta, sigla: da ? sigla(da.numero) : undefined,
    nota: [a.data, a.stato === 'emesso' ? (a.tipo === 'cre' ? 'approvato' : 'emesso') : 'in bozza'].join(' · '),
    stato: a.stato === 'emesso' ? 'chiusa' : 'aperta', documenti,
  }
}

/** Categorie e WBS: la struttura della revisione su cui si lavora (l'ultima fuori dal contratto). */
function nodoStruttura(l: Lavoro): NodoAlbero[] {
  const ord = [...l.revisioni].sort((a, b) => a.ordine - b.ordine)
  const r = ord.filter((x) => x.tipo !== 'contratto').pop() ?? ord.pop()
  if (!r) return []
  return [{ apre: { cosa: 'pagina', id: `struttura:${r.id}` }, etichetta: 'Categorie e WBS', sigla: sigla(r.numero), nota: r.stato === 'aperta' ? 'si ordinano e si creano qui' : 'si consultano' }]
}

/** Il quadro economico: quello dell'ultimo computo (gli altri si scelgono dalla pagina). Perizie e contratto non ne hanno uno. */
function nodoQE(l: Lavoro): NodoAlbero[] {
  const r = l.revisioni.filter((x) => x.tipo === 'computo').sort((a, b) => a.ordine - b.ordine).pop()
  if (!r) return []
  const { totale } = qeRevisione(l, r)
  return [{ apre: { cosa: 'pagina', id: `qe:${r.id}` }, etichetta: 'Quadro economico', sigla: sigla(r.numero), nota: totale ? `€ ${totale.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: true })}` : 'lavori e somme a disposizione' }]
}

/** Il cronoprogramma e il riepilogo per il PSC (sezioni 12 e 13): dal computo. */
function nodoCrono(l: Lavoro): NodoAlbero[] {
  if (!l.revisioni.length) return []
  const e = cronoLavoro(l)
  const nota = !e ? undefined : e.fine ? `fine ${e.fine}` : e.giorniLavorativi ? `${e.giorniLavorativi} giorni lavorativi` : 'dalle categorie del computo'
  const sic = riepilogoPsc(l)
  const notaPsc = !sic ? undefined : sic.costi.voci.length ? `sicurezza € ${sic.costi.totale.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: true })} · ${sic.ug.adottata} u-g` : `${sic.ug.adottata} uomini-giorno`
  return [
    { apre: { cosa: 'pagina', id: 'cronoprogramma' }, etichetta: 'Cronoprogramma', nota },
    { apre: { cosa: 'pagina', id: 'psc' }, etichetta: 'Riepilogo per il PSC', nota: notaPsc },
  ]
}

/** I corrispettivi: ci sono anche senza computo (la parcella a base di gara viene prima). */
function nodoCorrispettivi(l: Lavoro): NodoAlbero {
  const pp = parcelleDi(l)
  const ultima = pp.at(-1)
  const nota = !ultima ? 'All. I.13'
    : pp.length === 1 ? `€ ${esitoParcella(l, ultima).totale.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: true })} oltre cassa e IVA`
    : `${pp.length} parcelle`
  return { apre: { cosa: 'pagina', id: 'corrispettivi' }, etichetta: 'Corrispettivi professionali', nota }
}

/** L'elenco prezzi del lavoro, a tutta pagina: quello dell'ultima revisione (le altre si scelgono dalla pagina). */
function nodoElenco(l: Lavoro): NodoAlbero[] {
  const ult = [...l.revisioni].sort((a, b) => a.ordine - b.ordine).pop()
  if (!ult) return []
  const n = ult.articoli.length
  return [{ apre: { cosa: 'pagina', id: `elenco:${ult.id}` }, etichetta: 'Elenco prezzi del lavoro', sigla: sigla(ult.numero), nota: `${n} articol${n === 1 ? 'o' : 'i'}${ult.stato === 'aperta' ? '' : ' · si consulta'}` }]
}

/** Quanti nuovi prezzi e prezzi da analisi ha l'ultima revisione: ANALISI PREZZI. */
function npDellUltima(l: Lavoro): number {
  const ult = [...l.revisioni].sort((a, b) => a.ordine - b.ordine).pop()
  return ult ? ult.articoli.filter((a) => a.origine === 'np' || a.origine === 'analisi').length : 0
}

/** Sotto la voce fissa «Dati del lavoro»: il termine vigente, o che i lavori sono sospesi. */
export function notaTempi(l: Lavoro): string | undefined {
  const t = tempiLavoro(l)
  return t.sospensioneAperta ? 'lavori sospesi' : t.termineVigente ? `termine ${t.termineVigente}` : undefined
}

/** Giornale, riserve, liste in economia, scadenziario, registro degli atti: pagine, con quanto c'è dentro (i verbali sono in Documenti). */
function nodiCantiere(l: Lavoro): NodoAlbero[] {
  const a = attiDi(l)
  const conta = (n: number, uno: string, molti: string): string | undefined => (n ? `${n} ${n === 1 ? uno : molti}` : undefined)
  const aperte = a.riserve.filter((r) => r.esito !== 'definita' && r.esito !== 'rinunciata').length
  const pub = !datiContabilita(l).privato
  return [
    { apre: { cosa: 'pagina', id: 'giornale' }, etichetta: 'Giornale dei lavori', nota: conta(a.giornale.length, 'giorno', 'giorni') },
    // riserve e scadenze di legge sono procedure del Codice: nel lavoro privato non ci sono
    ...(pub ? [{ apre: { cosa: 'pagina' as const, id: 'riserve' }, etichetta: 'Riserve', nota: a.riserve.length ? `${a.riserve.length} · ${aperte} apert${aperte === 1 ? 'a' : 'e'}` : undefined }] : []),
    { apre: { cosa: 'pagina', id: 'economie' }, etichetta: 'Liste in economia', nota: conta(a.economie.length, 'lista', 'liste') },
    ...(pub ? [{ apre: { cosa: 'pagina' as const, id: 'scadenze' }, etichetta: 'Scadenziario' }] : []),
    { apre: { cosa: 'pagina', id: 'registro-atti' }, etichetta: 'Registro degli atti', nota: conta(a.consegne.length, 'atto prodotto', 'atti prodotti') },
  ]
}

/** Il modello BIM (un IFC o Archicad): da lì si assegnano le voci e si leggono le quantità. */
function nodoModello(l: Lavoro): NodoAlbero {
  const m = l.bim
  return { apre: { cosa: 'pagina', id: 'modello' }, etichetta: 'Modello BIM', nota: m ? `${m.elementi.length} elementi · ${m.fonte === 'archicad' ? 'Archicad' : 'IFC'}` : 'da un file IFC o da Archicad' }
}

/** Le tavole PDF su cui si misura: lunghezze, aree e conteggi che diventano righe di misura. */
function nodoTavole(l: Lavoro): NodoAlbero {
  const t = l.tavole ?? []
  const n = t.reduce((s, x) => s + x.misure.length, 0)
  return { apre: { cosa: 'pagina', id: 'tavole' }, etichetta: 'Misure da PDF e DXF', nota: t.length ? `${t.length} ${t.length === 1 ? 'tavola' : 'tavole'} · ${n} ${n === 1 ? 'misura' : 'misure'}` : 'da una tavola PDF o un DXF' }
}

/** L'albero intero, nell'ordine in cui il lavoro accade. */
export function alberoLavoro(l: Lavoro): SezioneAlbero[] {
  const tappe = catena(l)
  const computi = tappe.filter((t): t is Revisione & { famiglia: 'revisione' } => t.famiglia === 'revisione' && t.tipo === 'computo')
  const contr = tappe.filter((t): t is Revisione & { famiglia: 'revisione' } => t.famiglia === 'revisione' && t.tipo === 'contratto')
  // in contabilità SAL e perizie stanno insieme, nell'ordine dei fatti
  const conta = tappe.filter((t) => t.famiglia === 'avanzamento' || t.tipo === 'perizia')
  // i dati del lavoro (dati generali, tecnico, contratto tempi e pagamenti) non sono
  // nell'albero: sono la voce fissa in cima alla sidebar, la stessa da ogni strumento.
  // Contratto, contabilità e cantiere sono di chi dirige o collauda i lavori (incarico.ts):
  // chi fa solo il progetto o la sicurezza ha il computo, il cronoprogramma, il riepilogo per il PSC
  // …e se questo file la usa (parti.ts); senza computo restano, da soli, i corrispettivi
  const contabile = haRuolo(ruoliAttivi(l), 'dl', 'collaudatore') && haParte(l, 'contabilita')
  if (!haParte(l, 'computo')) return haParte(l, 'corrispettivi') ? [{ id: 'corrispettivi', titolo: 'CORRISPETTIVI', nodi: [nodoCorrispettivi(l)] }] : []
  return [
    // le analisi del lavoro, una pagina ciascuna; poi i nuovi prezzi della revisione, nel pannello
    { id: 'analisi', titolo: 'ANALISI PREZZI', nodi: [
      ...analisiDi(l).map((a): NodoAlbero => {
        const p = calcolaAnalisi(a).prezzoUnitario
        return { apre: { cosa: 'pagina', id: `analisi:${a.id}` }, etichetta: `${a.codice} ${a.descrizioneBreve}`, nota: `€ ${p.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: true })}${a.um ? ` al ${a.um}` : ''}` }
      }),
      ...(npDellUltima(l) ? [{ apre: { cosa: 'analisi' as const }, etichetta: 'Nuovi prezzi della revisione', nota: `${npDellUltima(l)} articol${npDellUltima(l) === 1 ? 'o' : 'i'}` }] : []),
    ] },
    { id: 'prezzi', titolo: 'ELENCO PREZZI', nodi: [...nodoElenco(l), ...l.prezzari.map((p) => ({ apre: { cosa: 'prezzario' as const, id: p.id }, etichetta: p.nome, nota: ((n) => (n && n !== p.nome ? n : undefined))([p.regione, p.anno].filter(Boolean).join(' ')) }))] },
    { id: 'computo', titolo: 'COMPUTO', nodi: [...computi.map((r) => nodoRevisione(r, !!datiContabilita(l).privato)), ...nodoStruttura(l), ...nodoQE(l), ...nodoCrono(l), nodoCorrispettivi(l), nodoModello(l), nodoTavole(l)] },
    ...(contabile ? [
      { id: 'contratto' as const, titolo: 'CONTRATTO', nodi: contr.map((r) => nodoRevisione(r)) },
      { id: 'contabilita' as const, titolo: 'CONTABILITÀ', nodi: conta.map((t) => (t.famiglia === 'avanzamento' ? nodoAvanzamento(l, t) : nodoRevisione(t))) },
      // gli atti del cantiere: da quando c'è un contratto
      ...(contr.length ? [{ id: 'cantiere' as const, titolo: 'CANTIERE', nodi: nodiCantiere(l) }] : []),
    ] : []),
  ]
}
