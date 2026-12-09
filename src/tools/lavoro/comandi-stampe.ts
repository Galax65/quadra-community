/**
 * COMANDI — le stampe: di progetto e della contabilità, con anteprima.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { loadPdfLib } from '../../shared'
import { oggiISO } from '../../shared/date-it'
import { intestazioneStampa, normalizzaDatiGenerali } from '../../shared/dati-generali'
import { marcaBozza, renderDocPage } from '../../shared/doc/doc'
import { esportaEditabile, fondiAtti } from '../../shared/doc/fascicolo'
import { applicaStileStampa } from '../../shared/doc/stile-stampa'
import { type Revisione, analisiDi, datiContabilita, importiRevisione, quantitaVoce, registraConsegna, sigla, strutturaDi, contabilitaXpwe } from '../../shared/lavoro'
import { ordinaVoci } from '../../shared/ordine-computo'
import { calcolaQE, normalizzaQE } from '../../shared/quadro-economico'
import { type OpzioniComputoPdf, computoPdf } from '../../shared/stampa/computo-pdf'
import { elencoPrezziPdf, incidenzaManodoperaPdf, incidenzaSicurezzaPdf, listaLavorazioniPdf, quadroComparativoOffertePdf, quadroEconomicoPdf, stimaLavoriPdf, verbaleNuoviPrezziPdf } from '../../shared/stampa/progetto-pdf'
import { type Chiusura, type Copertina, conElaborato } from '../../shared/stampa/registro-pdf'
import { leggiPreferenzeStampa } from '../../shared/stampe/preferenze'
import { anteprimaHTML, anteprimaPdf } from '../../shared/ui/anteprima-pdf'
import { toggleGuide } from '../../shared/ui/components/guide'
import { registerGuide } from '../../shared/ui/guide'
import { LAVORO_GUIDE } from '../../shared/guida/lavoro'
import { salvaFile } from '../../shared/ui/scarica'
import { loadJSZip, loadXLSX } from '../../shared/vendor'
import { type VoceComputo, buildXpwe } from '../../shared/xpwe/xpwe'
import { analisiPrezziAOA, fascicoloFileName, fascicoloIndiceAOA, fascicoloSheetName } from '../computo/engine/analisi-prezzi-excel'
import { computoMetricoAOA } from '../computo/engine/computo-excel'
import { attoSottomissioneHTML, calcolaSal as calcolaSalMotore, certificatoHTML, confrontoProgettoEseguitoPdf, contoFinaleHTML, creHTML, elencoNuoviPrezziHTML, frontespizioHTML, improntaTesto, librettoHTML, librettoPdf, pacchettoAperto, partiteVigenti, quadroComparativoHTML, quadroComparativoPdf, registroAOA, registroHTML, registroPdf, relazioneFinaleHTML, salAOA, salHTML, salRevisionaleHTML, situazioneContabilePdf, sommarioAOA, sommarioHTML, sommarioPdf, statoFinalePdf, verbaleHTML } from '../contabilita/engine'
import { consuntivoHTML } from '../contabilita/engine/consuntivo'
import { datiContrattoHTML } from '../contabilita/engine/dati-contratto'
import { enteDi, footerFieldsDi, headMetaDi, kickerDi } from '../contabilita/engine/doc-common'
import { penale, penaleHTML } from '../contabilita/engine/penali'
import { periziaHTML, type QuadriPerizia } from '../contabilita/engine/perizia-atto'
import { corpiConSottoComputo, librettoSottoComputiHTML } from '../contabilita/engine/sotto-computo'
import { statoSvincolo, svincoloHTML } from '../contabilita/engine/svincolo'
import { tempi as tempiMotore } from '../contabilita/engine/tempi'
import { motoreOAvviso, stampaHtml } from './comandi-cantiere'
import { stampaRegistroBianco } from './comandi-contabilita'
import { lvListaDaCompilare } from './comandi-offerte'
import { vociConsuntivo } from './consuntivo'
import { opzioniXpwe, versoXpwe } from './xpwe'
import { finestra, scelta } from './finestre'
import { contabilitaMotore } from './motore-contabilita'
import { titoloAvanzamento } from './schermata'
import { L, av, impostaL, oggi, pubblica, rev, revDiAv, toast } from './stato'

/* ── Stampe ───────────────────────────────────────────────────────────── */

/** Le voci di una revisione nella forma che leggono i moduli di stampa. */
/**
 * Le voci della revisione per le stampe, NELL'ORDINE DELLA STRUTTURA: per
 * categorie (i rami come nella pagina «Categorie e WBS»), per WBS (per codice)
 * o nell'ordine manuale, secondo le preferenze di stampa. Prima uscivano
 * nell'ordine manuale e un ramo messo in fondo alla struttura si stampava dove
 * stava la sua prima voce. Il numero d'ordine stampato segue questo ordine;
 * lista delle lavorazioni e prezzi delle offerte usano lo stesso.
 */
export function vociPerStampa(r: Revisione): VoceComputo[] {
  const art = new Map(r.articoli.map((a) => [a.id, a]))
  const modo = leggiPreferenzeStampa().raggruppa
  const st = strutturaDi(r)
  const per = new Map(r.voci.map((v) => [v.id, v]))
  const ordinate = ordinaVoci(r.voci.map((v) => v.id), modo, {
    ordine: r.voci.map((v) => v.id),
    categoria: Object.fromEntries(r.voci.map((v) => [v.id, v.categoria || ''])),
    wbs: Object.fromEntries(r.voci.map((v) => [v.id, v.wbs || ''])),
    ordineLivelli: st.ordineLivelli,
  }).map((k) => per.get(k)!)
  return ordinate.map((v) => {
    const a = art.get(v.articolo)!
    return {
      codice: a.codice, desc_short: a.descrizione, declaratoria: a.estesa || a.descrizione, um: a.um, prezzo: a.prezzo ?? 0,
      qty: quantitaVoce(v), ...(v.misure.length ? { misurazioni: v.misure } : {}),
      ...(v.categoria ? { categoria: v.categoria } : {}), ...(v.wbs ? { wbs: v.wbs } : {}),
      ...(a.sicurezza ? { sicurezza: true } : {}), ...(v.corpo ? { corpo: true } : {}), ...(a.origine === 'np' || a.origine === 'analisi' ? { np: a.origine === 'np' } : {}),
      ...(a.origine === 'analisi' ? { analisiPrezzi: true } : {}), ...(a.codiceOrig ? { codiceOrig: a.codiceOrig } : {}),
      ...(a.incMdo != null ? { incMdo: a.incMdo } : {}),
    }
  })
}
export const DOC_STAMPA: Record<string, string> = {
  'computo-metrico': 'Computo metrico estimativo', 'elenco-prezzi': 'Elenco prezzi unitari', 'stima-lavori': 'Stima dei lavori',
  'incidenza-manodopera': 'Incidenza della manodopera', 'incidenza-sicurezza': 'Incidenza della sicurezza',
  'elenco-np': 'Elenco dei nuovi prezzi', 'verbale-np-computo': 'Verbale dei nuovi prezzi',
  'quadro-economico': 'Quadro economico', 'lista-lavorazioni': 'Lista delle lavorazioni e forniture', 'quadro-offerte': 'Quadro comparativo delle offerte',
}
/** Il contenuto del computo, dalle preferenze di stampa (pannello «Contenuto» dell'anteprima). */
export function opzComputo(): OpzioniComputoPdf {
  const p = leggiPreferenzeStampa()
  return { descrizione: p.descrizione, conRidotta: p.conRidotta, righeMax: p.righeMax, righeFinali: p.righeFinali, rigaWbs: p.rigaWbs, riepilogo: p.riepilogo, senzaPrezzi: p.senzaPrezzi, misure: p.misure, raggruppa: p.raggruppa }
}
/**
 * COPERTINA E FIRME DEGLI ELABORATI. Chi firma dipende dall'elaborato: il
 * progettista quelli di progetto, il direttore dei lavori il consuntivo, il RUP
 * (o il tecnico, nei lavori privati) il confronto delle offerte. Le liste e i
 * verbali che hanno già le loro firme non ne ricevono altre.
 */
export const SENZA_CHIUSURA = new Set(['lista-lavorazioni', 'verbale-np-computo'])
export function elaboratoDi(tipo: string, titolo: string): { chiusura?: Chiusura; copertina?: Copertina } | null {
  const p = leggiPreferenzeStampa()
  const dg = L.dati as Record<string, string | undefined>
  const data = dg.data || oggi()
  const luogoData = `${p.luogo || dg.comune || '____________'}, ${data}`
  const firme: Chiusura['firme'] = tipo === 'consuntivo-pdf' ? [{ ruolo: 'Il Direttore dei Lavori', nome: dg.direttoreLavori }]
    : tipo === 'quadro-offerte' ? [{ ruolo: dg.rup ? 'Il Responsabile unico del progetto' : 'Il tecnico incaricato', nome: dg.rup || dg.progettista }]
    : [{ ruolo: 'Il Progettista', nome: dg.progettista }]
  const chiusura = p.firme && !SENZA_CHIUSURA.has(tipo) ? { luogoData, firme } : undefined
  const copertina = p.copertina ? { titolo: titolo.toUpperCase(), ente: dg.committente, righe: intestazioneStampa(L.dati as never, data).filter((r) => !r.startsWith('Data:')), luogoData } : undefined
  return chiusura || copertina ? { chiusura, copertina } : null
}
/** Gli atti in pagina che portano le declaratorie: per loro il pannello offre il contenuto. */
export const ATTI_CON_DESCRIZIONE = new Set(['fascicolo', 'consuntivo'])
/** Le stesse scelte per gli atti contabili in pagina (libretto, registro, sommario del fascicolo). */
export function opzAtto(): { descrizione: 'estesa' | 'ridotta' | 'parziale'; date: boolean; righeIniziali: number; righeFinali: number } {
  const p = leggiPreferenzeStampa()
  return { descrizione: p.descrizione === 'compatta' ? 'parziale' : p.descrizione, date: p.date, righeIniziali: p.righeMax, righeFinali: p.righeFinali }
}
/** I file che escono dalla revisione: si salvano, non si stampano. */
export const FILE_REVISIONE: Record<string, string> = { 'lista-excel': 'Lista delle lavorazioni da compilare, senza prezzi (Excel)', 'computo-excel': 'Computo in Excel', 'computo-xpwe': 'Computo in XPWE', 'analisi-excel': 'Fascicolo delle analisi in Excel' }
/* ── Le stampe della contabilità: le fa il motore della Contabilità ──────── */

/** Le stampe di ogni tipo di tappa contabile (le stesse dell'albero). */
export const DOC_CONTABILI: Record<string, [string, string][]> = {
  sal: [['fascicolo', 'Atti del SAL — fascicolo unico'], ['libretto', 'Libretto delle misure'], ['registro', 'Registro di contabilità'], ['sommario', 'Sommario del registro'], ['sal', 'Stato di avanzamento lavori'], ['certificato', 'Certificato di pagamento'], ['sal-revisionale', 'SAL revisionale (revisione prezzi, art. 60)'],
    ['consuntivo-pdf', 'Computo consuntivo'], ['sottocomputi', 'Libretto dei sotto-computi (lavori a corpo)'], ['situazione', 'Situazione contabile'], ['confronto', 'Confronto progetto / eseguito'], ['consuntivo', 'Computo consuntivo (atto della contabilità)'],
    ['sal-excel', 'SAL in Excel (file)'], ['registro-excel', 'Registro in Excel (file)'], ['sommario-excel', 'Sommario in Excel (file)'], ['contabilita-xpwe', 'Contabilità a tutto il SAL in XPWE (file)']],
  salFinale: [['contabilita-xpwe', 'Contabilità a tutto il SAL in XPWE (file)'], ['libretto', 'Libretto delle misure'], ['registro', 'Registro di contabilità'], ['stato-finale', 'Stato finale dei lavori'], ['conto-finale', 'Conto finale'], ['sal-revisionale', 'SAL revisionale (revisione prezzi, art. 60)'],
    ['consuntivo-pdf', 'Computo consuntivo'], ['confronto', 'Confronto progetto / eseguito'], ['consuntivo', 'Computo consuntivo (atto della contabilità)'], ['penale', 'Ritardo e penale'], ['situazione', 'Situazione contabile']],
  cre: [['consuntivo-pdf', 'Computo consuntivo'], ['relazione-conto-finale', 'Relazione sul conto finale'], ['svincolo', 'Svincolo della ritenuta di garanzia'], ['penale', 'Ritardo e penale'], ['cre', 'Certificato di regolare esecuzione']],
  perizia: [['fascicolo-perizia', 'Atti della perizia — fascicolo unico'], ['perizia', 'Perizia di variante'], ['quadro-comparativo', 'Quadro comparativo'], ['verbale-np', 'Verbale di concordamento nuovi prezzi'], ['elenco-np', 'Elenco dei nuovi prezzi'], ['atto-sottomissione', 'Atto di sottomissione'], ['computo-metrico', 'Computo metrico di perizia']],
}

export type Prodotto = { pdf: Uint8Array; pagine: number } | { html: string }

/** Un documento contabile per la tappa aperta (avanzamento o perizia), o null se non c'è. */
export async function documentoContabile(tipo: string): Promise<{ titolo: string; genera: () => Promise<Prodotto>; bozza?: string } | null> {
  const m = contabilitaMotore(L)
  if (!m) return null
  const lib = async (): Promise<unknown> => { await loadPdfLib(); return (window as unknown as { PDFLib: unknown }).PDFLib }
  const pdf = (x: { bytes: Uint8Array; pagine: number }): Prodotto => ({ pdf: x.bytes, pagine: x.pagine })
  const a = av()
  if (a) {
    const elenco = DOC_CONTABILI[a.tipo] || []
    const nome = elenco.find(([t]) => t === tipo)?.[1]
    if (!nome) return null
    const n = a.tipo === 'cre' ? (L.avanzamenti.find((x) => x.tipo === 'salFinale')?.n ?? a.n) : a.n
    const sal = m.sals.find((x) => x.numero === n)
    const bozza = a.stato === 'bozza' ? `il ${titoloAvanzamento(a)} non è ancora ${a.tipo === 'cre' ? 'approvato' : 'emesso'}` : undefined
    const titolo = `${nome} — ${titoloAvanzamento(a)}`
    const g: Record<string, () => Promise<Prodotto>> = {
      libretto: async () => pdf(await librettoPdf(await lib(), m.appalto, m.partite, sal!)),
      registro: async () => pdf(await registroPdf(await lib(), m.appalto, m.partite, m.sals, n, m.liste)),
      sommario: async () => pdf(await sommarioPdf(await lib(), m.appalto, m.partite, m.sals, n, m.liste)),
      sal: async () => ({ html: salHTML(m.appalto, m.partite, m.sals, n, m.liste, m.verbali, a.data) }),
      certificato: async () => ({ html: certificatoHTML(m.appalto, m.partite, m.sals, n, m.liste) }),
      'sal-revisionale': async () => ({ html: salRevisionaleHTML(m.appalto, m.partite, m.sals, n, m.liste) }),
      'stato-finale': async () => pdf(await statoFinalePdf(await lib(), m.appalto, m.partite, m.sals, m.liste)),
      'conto-finale': async () => ({ html: contoFinaleHTML(m.appalto, m.partite, m.sals, m.verbali, m.liste, m.riserve) }),
      cre: async () => ({ html: creHTML(m.appalto, m.partite, m.sals, m.verbali, m.liste, { data: a.tipo === 'cre' ? (a.emessoIl || a.data) : undefined, note: a.tipo === 'cre' ? a.note : undefined, oggi: oggi() }) }),
      'relazione-conto-finale': async () => ({ html: relazioneFinaleHTML(m.appalto, m.partite, m.sals, m.riserve, a.tipo === 'cre' ? a.note : L.avanzamenti.find((x) => x.tipo === 'cre')?.note, m.verbali, m.liste) }),
      sottocomputi: async () => {
        if (!corpiConSottoComputo(m.partite, n).length) throw new Error('Nessun lavoro a corpo con sotto-computo in questo SAL')
        return { html: librettoSottoComputiHTML(m.appalto, m.partite, sal!) }
      },
      'consuntivo-pdf': async () => {
        const voci = vociConsuntivo(L, a.id, leggiPreferenzeStampa().raggruppa)
        if (!voci.length) throw new Error('Niente di contabilizzato in questo SAL')
        const st = strutturaDi(revDiAv(a))
        return pdf(await conElaborato(elaboratoDi('consuntivo-pdf', 'Computo consuntivo'), async () => computoPdf(await lib(), voci, L.dati as Record<string, never>, { ...opzComputo(), senzaPrezzi: false, titolo: 'COMPUTO CONSUNTIVO', wbsNodi: st.wbsNodi })))
      },
      situazione: async () => pdf(await situazioneContabilePdf(await lib(), m.appalto, m.partite, m.sals, m.liste)),
      confronto: async () => pdf(await confrontoProgettoEseguitoPdf(await lib(), m.appalto, m.partite, m.sals, n, m.liste)),
      consuntivo: async () => ({ html: consuntivoHTML(m.appalto, m.partite, m.sals, n, m.liste) }),
      penale: async () => {
        const t = tempiMotore(m.appalto, m.verbali, oggi())
        return { html: stampaSemplice(m, 'Ritardo e penale', penaleHTML(penale(m.appalto, m.partite, t), t)) }
      },
      svincolo: async () => {
        const res = calcolaSalMotore(m.appalto, m.partite, m.sals, n, m.liste, m.perizie)
        return { html: stampaSemplice(m, 'Svincolo della ritenuta di garanzia', svincoloHTML(statoSvincolo(m.appalto, res?.ritenuta ?? 0))) }
      },
      // il SAL è un fascicolo: libretto, registro, sommario, SAL e certificato in un documento, nell'ordine del codice
      fascicolo: async () => {
        const pv = partiteVigenti(m.partite, m.perizie, n)
        return { html: fondiAtti([
          librettoHTML(m.appalto, pv, sal!, m.liste, m.consegne, opzAtto(), m.sals),
          ...(corpiConSottoComputo(m.partite, n).length ? [librettoSottoComputiHTML(m.appalto, m.partite, sal!)] : []),
          ...(m.appalto.privato ? [] : [
            registroHTML(m.appalto, pv, m.sals, m.riserve, m.liste, m.consegne, oggiISO(), opzAtto()),
            sommarioHTML(m.appalto, pv, m.sals, n, m.liste, opzAtto()),
          ]),
          salHTML(m.appalto, m.partite, m.sals, n, m.liste, m.verbali, a.data),
          certificatoHTML(m.appalto, m.partite, m.sals, n, m.liste),
        ]) }
      },
    }
    if (!g[tipo] || ((tipo === 'libretto') && !sal)) return null
    return { titolo, genera: g[tipo], bozza }
  }
  const r = rev()
  return r?.tipo === 'perizia' ? documentoPerizia(r, tipo) : null
}

/** Un atto di una perizia (relazione, quadro comparativo, nuovi prezzi, sottomissione), anche fuori dalla sua pagina. */
export async function documentoPerizia(r: Revisione, tipo: string): Promise<{ titolo: string; genera: () => Promise<Prodotto>; bozza?: string } | null> {
  const m = contabilitaMotore(L)
  if (!m) return null
  const lib = async (): Promise<unknown> => { await loadPdfLib(); return (window as unknown as { PDFLib: unknown }).PDFLib }
  const pdf = (x: { bytes: Uint8Array; pagine: number }): Prodotto => ({ pdf: x.bytes, pagine: x.pagine })
  if (r.tipo === 'perizia') {
    const k = L.revisioni.filter((x) => x.tipo === 'perizia').sort((x, y) => x.ordine - y.ordine).findIndex((x) => x.id === r.id)
    const pz = m.perizie[k]
    const nome = DOC_CONTABILI.perizia.find(([t]) => t === tipo)?.[1]
    if (!pz || !nome || tipo === 'computo-metrico') return null
    const npDi = m.partite.filter((p) => p.np?.periziaN === pz.numero)
    const quadri = quadriPerizia(r)
    const g: Record<string, () => Promise<Prodotto>> = {
      'fascicolo-perizia': async () => ({ html: fondiAtti([
        periziaHTML(m.appalto, m.partite, pz, quadri), quadroComparativoHTML(m.appalto, m.partite, pz),
        elencoNuoviPrezziHTML(m.appalto, npDi), attoSottomissioneHTML(m.appalto, m.partite, pz),
      ]) }),
      perizia: async () => ({ html: periziaHTML(m.appalto, m.partite, pz, quadri) }),
      'quadro-comparativo': async () => pdf(await quadroComparativoPdf(await lib(), m.appalto, m.partite, pz)),
      'verbale-np': async () => ({ html: verbaleHTML(m.appalto, { id: `vnp-${r.id}`, tipo: 'nuoviprezzi', data: r.data }, npDi) }),
      'elenco-np': async () => ({ html: elencoNuoviPrezziHTML(m.appalto, npDi) }),
      'atto-sottomissione': async () => ({ html: attoSottomissioneHTML(m.appalto, m.partite, pz) }),
    }
    return g[tipo] ? { titolo: `${nome} — ${sigla(r.numero)}`, genera: g[tipo], ...(r.stato === 'aperta' ? { bozza: 'la perizia non è ancora approvata' } : {}) } : null
  }
  return null
}

/**
 * I quadri economici per la relazione di perizia, se il lavoro li ha: quello del
 * progetto (l'ultimo computo con le somme a disposizione) e quello della perizia,
 * con i lavori al netto del ribasso come nell'atto.
 */
export function quadriPerizia(r: Revisione): QuadriPerizia {
  const prog = [...L.revisioni].filter((x) => x.tipo !== 'perizia' && x.ordine < r.ordine && x.qe).sort((a, b) => b.ordine - a.ordine)[0]
  const out: QuadriPerizia = {}
  if (prog) { const imp = importiRevisione(prog); out.progetto = calcolaQE(normalizzaQE(prog.qe), imp.totale, imp.sicurezza) }
  if (r.qe) {
    const imp = importiRevisione(r)
    const rib = r.contratto?.prezziOfferti ? 0 : (r.contratto?.ribassoPct ?? L.revisioni.find((x) => x.tipo === 'contratto')?.contratto?.ribassoPct ?? 0)
    const netto = Math.round(imp.lavori * (1 - rib / 100) * 100) / 100
    out.perizia = calcolaQE(normalizzaQE(r.qe), netto + imp.sicurezza, imp.sicurezza)
    if (rib) out.periziaRibasso = { pct: rib, lordo: imp.lavori }
  }
  return out
}

/** Un atto fatto di una sezione (penale, svincolo): nello stesso foglio degli altri. */
export function stampaSemplice(m: NonNullable<ReturnType<typeof contabilitaMotore>>, titolo: string, corpo: string): string {
  return renderDocPage({
    tool: 'contabilita', brand: 'none', enteHeader: enteDi(m.appalto), kicker: kickerDi(m.appalto, titolo), title: titolo,
    sub: `alla data del ${oggi()}`, headMeta: headMetaDi(m.appalto), bodyHTML: corpo,
    footer: { fields: footerFieldsDi(m.appalto), disc: 'D.Lgs. 36/2023 e Allegato II.14.', page: titolo },
  })
}

/** Gli Excel dell'avanzamento: SAL, registro, sommario. */
/** La contabilità a tutto il SAL in XPWE: una voce per partita del libretto, con la sua data. */
export function salvaContabilitaXpwe(): boolean {
  const a = av(); if (!a) return false
  const { voci, aCorpo } = contabilitaXpwe(L, a.id)
  if (!voci.length) { toast('Niente di misurato in questo SAL'); return true }
  salvaFile(`contabilita-${a.tipo === 'salFinale' ? 'stato-finale' : `sal-${a.n}`}.xpwe`, buildXpwe(voci, { datiGenerali: normalizzaDatiGenerali(L.dati) as never, sorgente: 'Quadra', data: a.data }), 'application/xml')
  toast(`${voci.length} partite esportate${aCorpo ? ` · ${aCorpo} lavori a corpo (a quota %) restano fuori dal file` : ''}`)
  return true
}

export async function salvaExcelContabile(tipo: string): Promise<boolean> {
  const a = av(); const m = contabilitaMotore(L); if (!a || !m) return false
  const n = a.n
  const aoa = tipo === 'sal-excel' ? salAOA(m.appalto, m.partite, m.sals, n, m.liste) : tipo === 'registro-excel' ? registroAOA(m.appalto, m.partite, m.sals, m.liste) : tipo === 'sommario-excel' ? sommarioAOA(m.appalto, m.partite, m.sals, n, m.liste) : null
  if (!aoa) return false
  await loadXLSX()
  const X = (window as unknown as { XLSX: { utils: { book_new: () => unknown; aoa_to_sheet: (a: unknown[][]) => unknown; book_append_sheet: (wb: unknown, ws: unknown, n: string) => void }; write: (wb: unknown, o: Record<string, unknown>) => ArrayBuffer } }).XLSX
  const wb = X.utils.book_new()
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa as unknown[][]), tipo.replace('-excel', ''))
  salvaFile(`${tipo.replace('-excel', '')}-${a.n}.xlsx`, X.write(wb, { type: 'array', bookType: 'xlsx' }))
  toast('Salvato')
  return true
}

/** La contabilità in formato aperto: uno zip di JSON, CSV e un leggimi, leggibile anche senza Quadra. */
export async function lvFormatoAperto(): Promise<void> {
  const m = motoreOAvviso(); if (!m) return
  const file = pacchettoAperto({ appalto: m.appalto, partite: m.partite, sals: m.sals, economia: m.liste, consegne: m.consegne, riserve: m.riserve, verbali: m.verbali, giornale: m.giornale })
  await loadJSZip()
  const JSZip = (window as unknown as { JSZip: new () => { file: (p: string, c: string) => void; generateAsync: (o: { type: string }) => Promise<Blob> } }).JSZip
  const z = new JSZip()
  for (const f of file) z.file(f.nome, f.testo)
  salvaFile(`contabilita-${(String(L.dati.oggetto || 'lavoro')).replace(/[^\w-]+/g, '-').slice(0, 40)}.zip`, await z.generateAsync({ type: 'blob' }))
  toast(`Formato aperto: ${file.length} file nello zip`)
}

export async function stampaContabile(tipo: string, formato = 'anteprima'): Promise<boolean> {
  if (tipo.endsWith('-excel') && av()) return salvaExcelContabile(tipo)
  if (tipo === 'contabilita-xpwe' && av()) return salvaContabilitaXpwe()
  const d = await documentoContabile(tipo)
  if (!d) return false
  return mostraDocumento(d, tipo, formato)
}

/** Un documento contabile in anteprima (PDF o HTML) o in Word/OpenDocument da ritoccare. */
export async function mostraDocumento(d: { titolo: string; genera: () => Promise<Prodotto>; bozza?: string }, tipo: string, formato = 'anteprima'): Promise<boolean> {
  const nomeFile = d.titolo.replace(/[^\w.àèéìòù-]+/gi, '-')
  try {
    const out = await d.genera()
    // un atto di una tappa chiusa è un atto prodotto: entra nel registro degli atti, con la sua impronta
    if (!d.bozza) void registraAtto(tipo, d.titolo, 'html' in out ? out.html : undefined)
    if ((formato === 'docx' || formato === 'odt') && 'html' in out) { await salvaEditabile(out.html, nomeFile, formato); return true }
    if (formato === 'docx' || formato === 'odt') toast('Questo atto esce solo in PDF: si apre l\'anteprima')
    if ('pdf' in out) {
      anteprimaPdf(out.pdf, {
        ...(tipo === 'consuntivo-pdf' ? { contenuto: 'computo' as const } : ['libretto', 'registro', 'sommario', 'stato-finale'].includes(tipo) ? { contenuto: 'atto' as const } : {}),
        titolo: d.titolo, nomeFile, nota: `${out.pagine} pagin${out.pagine === 1 ? 'a' : 'e'}${d.bozza ? ` · BOZZA: ${d.bozza}` : ''}`,
        rifai: async () => { const x = await d.genera(); return 'pdf' in x ? x.pdf : new Uint8Array() },
      })
    } else {
      // l'HTML segna la bozza sulla carta: un atto non emesso non si confonde con uno vero
      const html = d.bozza ? marcaBozza(out.html, d.bozza) : out.html
      anteprimaHTML(applicaStileStampa(html, leggiPreferenzeStampa().stile), {
        titolo: d.titolo, nomeFile, estensione: 'html',
        ...(ATTI_CON_DESCRIZIONE.has(tipo) ? { contenuto: 'atto' as const } : {}),
        // si rifà l'atto, non solo il foglio: le scelte di contenuto cambiano il testo
        rifai: async () => {
          const x = await d.genera()
          const h = 'html' in x ? x.html : out.html
          return applicaStileStampa(d.bozza ? marcaBozza(h, d.bozza) : h, leggiPreferenzeStampa().stile)
        },
      })
    }
  } catch (e) { toast('Errore nella stampa: ' + ((e as Error).message || e)) }
  return true
}

/** Registra un atto prodotto: tipo, SAL, data della tappa, impronta dell'HTML. */
export async function registraAtto(tipo: string, label: string, html?: string): Promise<void> {
  const a = av()
  const data = a ? (a.emessoIl || a.data) : (rev()?.chiusaIl || rev()?.data || oggi())
  const impronta = html ? await improntaTesto(html) : null
  impostaL(registraConsegna(L, { tipo, label, data, ...(a ? { salNumero: a.n } : {}), ...(impronta ? { impronta } : {}) }))
  pubblica()
}
/** Un atto in Word o OpenDocument, da ritoccare. */
export async function salvaEditabile(html: string, nome: string, formato: 'docx' | 'odt'): Promise<void> {
  await loadJSZip()
  const JSZip = (window as unknown as { JSZip: never }).JSZip
  salvaFile(`${nome}.${formato}`, await esportaEditabile(html, formato, JSZip))
  toast(`${nome}.${formato}: salvato`)
}

export async function stampaDocumento(tipo: string, formato = 'anteprima'): Promise<void> {
  if (FILE_REVISIONE[tipo] && rev()) { await salvaFileRevisione(tipo); return }
  if (tipo === 'registro-bianco') { await stampaRegistroBianco(); return }
  if (tipo === 'dati-contratto') { const m = motoreOAvviso(); if (m) stampaHtml('Dati del contratto', datiContrattoHTML(m.appalto, m.partite)); return }
  if (tipo === 'copertina') { const m = motoreOAvviso(); if (m) stampaHtml('Copertina', frontespizioHTML(m.appalto, m.partite)); return }
  if (av() || (rev()?.tipo === 'perizia' && tipo !== 'computo-metrico' && tipo !== 'elenco-prezzi' && tipo !== 'stima-lavori')) {
    if (!(await stampaContabile(tipo, formato))) toast('Questa stampa non è disponibile per questa tappa')
    return
  }
  const r = rev(); if (!r) return
  if (!DOC_STAMPA[tipo]) { toast('Questa stampa non è ancora disponibile'); return }
  if (!r.voci.length) { toast('La revisione non ha voci da stampare'); return }
  await loadPdfLib()
  const lib = (window as unknown as { PDFLib: unknown }).PDFLib
  const genera = async (): Promise<{ bytes: Uint8Array; pagine: number }> => {
    const voci = vociPerStampa(r), dg = L.dati as Record<string, never>
    const np = voci.filter((v) => v.np || v.analisiPrezzi)
    if (tipo === 'elenco-prezzi') return elencoPrezziPdf(lib, voci, dg)
    if (tipo === 'stima-lavori') return stimaLavoriPdf(lib, voci, dg)
    if (tipo === 'incidenza-manodopera') return incidenzaManodoperaPdf(lib, voci, dg, { wbsNodi: strutturaDi(r).wbsNodi })
    if (tipo === 'incidenza-sicurezza') return incidenzaSicurezzaPdf(lib, voci, dg)
    if (tipo === 'elenco-np') { if (!np.length) throw new Error('Questa revisione non ha nuovi prezzi'); return elencoPrezziPdf(lib, np, dg, { titolo: 'ELENCO DEI NUOVI PREZZI' }) }
    if (tipo === 'verbale-np-computo') { if (!np.length) throw new Error('Questa revisione non ha nuovi prezzi'); return verbaleNuoviPrezziPdf(lib, np, dg) }
    if (tipo === 'lista-lavorazioni') return listaLavorazioniPdf(lib, voci, dg)
    if (tipo === 'quadro-economico') { const imp = importiRevisione(r); return quadroEconomicoPdf(lib, calcolaQE(normalizzaQE(r.qe), imp.totale, imp.sicurezza), dg, !!datiContabilita(L).privato) }
    if (tipo === 'quadro-offerte') { if (!(r.offerte || []).length) throw new Error('Nessuna offerta registrata su questa revisione: «⌸ Offerte…»'); return quadroComparativoOffertePdf(lib, voci, r.offerte!, dg) }
    return computoPdf(lib, voci, dg, { ...opzComputo(), wbsNodi: strutturaDi(r).wbsNodi })
  }
  const generaElaborato = (): Promise<{ bytes: Uint8Array; pagine: number }> => conElaborato(elaboratoDi(tipo, DOC_STAMPA[tipo]), genera)
  try {
    const out = await generaElaborato()
    anteprimaPdf(out.bytes, {
      contenuto: tipo === 'computo-metrico' ? 'computo' : 'elaborato',
      titolo: `${DOC_STAMPA[tipo]} — ${sigla(r.numero)}`, nomeFile: `${DOC_STAMPA[tipo]}-${sigla(r.numero)}`.replace(/\s+/g, '-'),
      nota: `${out.pagine} pagin${out.pagine === 1 ? 'a' : 'e'}`, rifai: async () => (await generaElaborato()).bytes,
    })
  } catch (e) { toast('Errore nella stampa: ' + ((e as Error).message || e)) }
}
/** Un file della revisione: Excel, XPWE, fascicolo delle analisi. */
export async function salvaFileRevisione(tipo: string): Promise<void> {
  const r = rev(); if (!r) return
  const voci = vociPerStampa(r)
  const xlsx = async (): Promise<{ utils: { book_new: () => unknown; aoa_to_sheet: (a: unknown[][]) => Record<string, unknown>; book_append_sheet: (wb: unknown, ws: unknown, n: string) => void }; write: (wb: unknown, o: Record<string, unknown>) => ArrayBuffer }> => { await loadXLSX(); return (window as unknown as { XLSX: never }).XLSX }
  try {
    if (tipo === 'computo-xpwe') {
      // il computo intero, nel suo ordine, con analisi, struttura e sotto-computi: si rilegge senza perdite
      salvaFile(`computo-${sigla(r.numero)}.xpwe`, buildXpwe(versoXpwe(L, r), { datiGenerali: normalizzaDatiGenerali(L.dati) as never, sorgente: 'Quadra', ...opzioniXpwe(r) }), 'application/xml')
    } else if (tipo === 'lista-excel') {
      await lvListaDaCompilare(r.id); return
    } else if (tipo === 'computo-excel') {
      const X = await xlsx()
      const wb = X.utils.book_new()
      const ws = X.utils.aoa_to_sheet(computoMetricoAOA(voci.map((v) => ({ codice: v.codice, descrizione: v.desc_short || v.declaratoria || '', categoria: v.categoria, um: v.um || '', quantita: v.qty ?? 0, prezzoUnitario: v.prezzo ?? 0 }))))
      X.utils.book_append_sheet(wb, ws, 'Computo')
      salvaFile(`computo-${sigla(r.numero)}.xlsx`, X.write(wb, { type: 'array', bookType: 'xlsx' }))
    } else if (tipo === 'analisi-excel') {
      const tutte = analisiDi(L)
      if (!tutte.length) { toast('Nessuna analisi prezzi nel lavoro'); return }
      const X = await xlsx()
      const wb = X.utils.book_new()
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(fascicoloIndiceAOA(tutte)), 'Indice')
      tutte.forEach((a, i) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(analisiPrezziAOA(a)), fascicoloSheetName(a, i)))
      salvaFile(fascicoloFileName(), X.write(wb, { type: 'array', bookType: 'xlsx' }))
    } else return
    toast(`${FILE_REVISIONE[tipo]}: salvato`)
  } catch (e) { toast('Non riesco a salvare: ' + ((e as Error).message || e)) }
}

/**
 * Gli atti che un lavoro PRIVATO non ha: la catena del registro (registro,
 * sommario, registro in bianco), gli istituti del Codice (revisione prezzi di
 * legge, svincolo della ritenuta di legge, verbale e atto di sottomissione
 * restano: si concordano anche fra privati). Il fascicolo del SAL si fa con
 * libretto, SAL e certificato.
 */
export const SOLO_PUBBLICO = new Set(['relazione-conto-finale', 'atto-sottomissione', 'fascicolo-perizia', 'registro', 'sommario', 'registro-excel', 'sommario-excel', 'sal-revisionale', 'svincolo', 'registro-bianco'])
export const perCommittente = (elenco: [string, string][]): [string, string][] =>
  datiContabilita(L).privato ? elenco.filter(([t]) => !SOLO_PUBBLICO.has(t)) : elenco

export async function lvStampa(): Promise<void> {
  const a = av()
  const r = rev()
  const elenco: [string, string][] = a ? perCommittente(DOC_CONTABILI[a.tipo] || [])
    : r?.tipo === 'perizia' ? perCommittente(DOC_CONTABILI.perizia)
    : r?.tipo === 'contratto' ? perCommittente([...Object.entries(DOC_STAMPA), ['registro-bianco', 'Registro di contabilità in bianco, da vidimare'] as [string, string], ['copertina', 'Copertina della contabilità'] as [string, string], ['dati-contratto', 'Dati del contratto'] as [string, string]])
    : [...Object.entries(DOC_STAMPA), ...Object.entries(FILE_REVISIONE).map(([k, v]): [string, string] => [k, `${v} (file)`])]
  if (!a && !r) return
  const titolo = a ? titoloAvanzamento(a) : sigla(r!.numero)
  const v = await finestra(`Stampa — ${titolo}`, `
    <p class="lv-nota">Le stampe di questa tappa. Si guardano in anteprima, dove si sceglie anche l'aspetto del foglio.${(a && a.stato === 'bozza') || (r?.tipo === 'perizia' && r.stato === 'aperta') ? ' La tappa non è ancora chiusa: le stampe escono marcate come <b>bozza</b>.' : ''}</p>
    ${scelta('tipo', 'Documento', elenco)}
    ${a || r?.tipo === 'perizia' ? scelta('formato', 'Formato', [['anteprima', 'Anteprima (stampa o PDF)'], ['docx', 'Word (.docx), da ritoccare'], ['odt', 'OpenDocument (.odt), da ritoccare']], 'anteprima') : ''}
  `, 'Continua')
  if (v) await stampaDocumento(v.tipo, v.formato || 'anteprima')
}

/** Il «?» della barra: la guida di Lavoro, nel visore comune (lo stesso del manuale completo, F1). */
export function lvAiuto(): void {
  registerGuide(LAVORO_GUIDE)
  toggleGuide('lavoro')
}
