/**
 * COMANDI — le stampe: di progetto e della contabilità, con anteprima.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { loadPdfLib } from '../../shared'
import { oggiISO } from '../../shared/date-it'
import { normalizzaDatiGenerali, comuneBreve, luogoLavori } from '../../shared/dati-generali'
import { marcaBozza, renderDocPage } from '../../shared/doc/doc'
import { esportaEditabile, fondiAtti } from '../../shared/doc/fascicolo'
import { applicaStileStampa } from '../../shared/doc/stile-stampa'
import { fascicoloAnalisiHTML } from '../computo/engine/analisi-prezzi-report'
import { misurePerStampa, type Avanzamento, type Revisione, analisiDaStampare, datiContabilita, diSicurezza, quantitaVoce, registraConsegna, sigla, strutturaDi, contabilitaXpwe, qeRevisione } from '../../shared/lavoro'
import { ordinaVoci } from '../../shared/ordine-computo'
import { type OpzioniComputoPdf, computoPdf } from '../../shared/stampa/computo-pdf'
import { elencoPrezziPdf, incidenzaManodoperaPdf, incidenzaSicurezzaPdf, listaLavorazioniPdf, quadroComparativoOffertePdf, quadroEconomicoPdf, stimaLavoriPdf, verbaleNuoviPrezziPdf } from '../../shared/stampa/progetto-pdf'
import { type Chiusura, type Copertina, conElaborato } from '../../shared/stampa/registro-pdf'
import { descrizioneDi, leggiPreferenzeStampa } from '../../shared/stampe/preferenze'
import { anteprimaHTML, anteprimaPdf, usciteEditabili } from '../../shared/ui/anteprima-pdf'
import { wordSuCarta } from '../../shared/studio/carta-studio'
import { toggleGuide } from '../../shared/ui/components/guide'
import { registerGuide } from '../../shared/ui/guide'
import { LAVORO_GUIDE } from '../../shared/guida/lavoro'
import { salvaFile } from '../../shared/ui/scarica'
import { loadJSZip, loadXLSX } from '../../shared/vendor'
import { type VoceComputo, buildXpwe } from '../../shared/xpwe/xpwe'
import { analisiPrezziAOA, fascicoloIndiceAOA, fascicoloSheetName } from '../computo/engine/analisi-prezzi-excel'
import { computoMetricoAOA } from '../computo/engine/computo-excel'
import { calcolaSal as calcolaSalMotore, certificatoHTML, confrontoProgettoEseguitoPdf, contoFinaleHTML, elencoNuoviPrezziHTML, frontespizioHTML, improntaTesto, librettoHTML, librettoPdf, pacchettoAperto, partiteVigenti, quadroComparativoPdf, registroAOA, registroHTML, registroPdf, salAOA, salHTML, salRevisionaleHTML, situazioneContabilePdf, sommarioAOA, sommarioHTML, sommarioPdf, statoFinalePdf } from '../contabilita/engine'
import { consuntivoHTML } from '../contabilita/engine/consuntivo'
import { datiContrattoHTML } from '../contabilita/engine/dati-contratto'
import { enteDi, footerFieldsDi, headMetaDi, kickerDi } from '../contabilita/engine/doc-common'
import { penale, penaleHTML } from '../contabilita/engine/penali'
import { type QuadriPerizia } from '../contabilita/engine/perizia-atto'
import { corpiConSottoComputo, librettoSottoComputiHTML } from '../contabilita/engine/sotto-computo'
import { statoSvincolo, svincoloHTML } from '../contabilita/engine/svincolo'
import { tempi as tempiMotore } from '../contabilita/engine/tempi'
import { motoreOAvviso, stampaHtml } from './comandi-cantiere'
import { stampaRegistroBianco } from './comandi-contabilita'
import { lvListaDaCompilare } from './comandi-offerte'
import { vociConsuntivo } from './consuntivo'
import { opzioniXpwe, versoXpwe } from './xpwe'
import { finestra, scelta } from './finestre'
import { contabilitaMotore, quadriPeriziaDi } from './motore-contabilita'
import { titoloAvanzamento } from './schermata'
import { lvVerificaStampa } from './comandi-verifica'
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
      qty: quantitaVoce(v), ...(v.misure.length ? { misurazioni: misurePerStampa(r, v.misure) } : {}),
      ...(v.categoria ? { categoria: v.categoria } : {}), ...(v.wbs ? { wbs: v.wbs } : {}),
      ...(diSicurezza(v, a) ? { sicurezza: true } : {}), ...(v.corpo ? { corpo: true } : {}), ...(a.origine === 'np' || a.origine === 'analisi' ? { np: a.origine === 'np' } : {}),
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
/**
 * Una stampa chiesta da Documenti è un elaborato: esce sempre con la copertina,
 * col titolo dell'elenco (codice compreso), qualunque sia la preferenza di stampa.
 */
let copertinaDocumenti: string | null = null
export const copertinaPer = (titolo: string | null): void => { copertinaDocumenti = titolo }
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']
/** «16/12/2026» → «dicembre 2026». */
const meseAnno = (d: string): string => { const m = /^\d{1,2}\/(\d{1,2})\/(\d{4})$/.exec(d.trim()); return m ? `${MESI[Number(m[1]) - 1] ?? ''} ${m[2]}`.trim() : '' }
/** La fase in copertina, come la scrive Documenti. */
function faseCopertina(r: Revisione | null | undefined, privato: boolean): string {
  if (!r) return 'Esecuzione dei lavori'
  if (r.tipo !== 'computo') return r.tipo === 'perizia' ? 'Perizia di variante' : 'Esecuzione dei lavori'
  if (privato) return 'Progetto'
  return r.fase === 'PFTE' ? 'Progetto di fattibilità tecnico-economica' : r.fase === 'definitivo' ? 'Progetto definitivo' : 'Progetto esecutivo'
}
export function elaboratoDi(tipo: string, titolo: string, r?: Revisione | null): { chiusura?: Chiusura; copertina?: Copertina } | null {
  const p0 = leggiPreferenzeStampa()
  const p = copertinaDocumenti ? { ...p0, copertina: true } : p0
  if (copertinaDocumenti) titolo = copertinaDocumenti
  const dg = L.dati as Record<string, string | undefined>
  const data = dg.data || oggi()
  const luogoData = `${p.luogo || comuneBreve(dg.comune) || '____________'}, ${data}`
  const firme: Chiusura['firme'] = tipo === 'consuntivo-pdf' ? [{ ruolo: 'Il Direttore dei Lavori', nome: dg.direttoreLavori }]
    : tipo === 'quadro-offerte' ? [{ ruolo: dg.rup ? 'Il Responsabile unico del progetto' : 'Il tecnico incaricato', nome: dg.rup || dg.progettista }]
    : [{ ruolo: 'Il Progettista', nome: dg.progettista }]
  const chiusura = p.firme && !SENZA_CHIUSURA.has(tipo) ? { luogoData, firme } : undefined
  // il codice dell'elaborato («C — Computo metrico estimativo», da Documenti) va grande, sopra il titolo
  const cod = /^([A-Z][A-Z0-9.]{0,5}) — (.+)$/.exec(titolo)
  const privato = !!datiContabilita(L).privato
  const firma = firme[0]
  const copertina = p.copertina ? {
    titolo: (cod ? cod[2] : titolo).toUpperCase(), ente: dg.committente, righe: [], luogoData,
    frontespizio: {
      ...(dg.indirizzoCommittente ? { indirizzoEnte: dg.indirizzoCommittente } : {}),
      oggetto: dg.oggetto || 'Lavori',
      ...(dg.comune ? { luogo: luogoLavori(dg) } : {}),
      ...(dg.cup || dg.cig ? { codiciGara: [dg.cup && `CUP ${dg.cup}`, dg.cig && `CIG ${dg.cig}`].filter(Boolean).join(' · ') } : {}),
      fase: [faseCopertina(r ?? rev(), privato), meseAnno(data)].filter(Boolean).join(' — '),
      ...(cod ? { codice: cod[1] } : {}),
      ...(firma ? { firma: { ruolo: firma.ruolo, ...(firma.nome ? { nome: firma.nome } : {}) } } : {}),
    },
  } : undefined
  return chiusura || copertina ? { chiusura, copertina } : null
}
/**
 * La stessa copertina per le stampe in HTML di Lavoro (il cronoprogramma, le analisi):
 * davanti al documento, se le preferenze vogliono la copertina.
 */
export function conCopertinaHtml(html: string, titolo: string, r?: Revisione | null): string {
  const cp = elaboratoDi('cronoprogramma', titolo, r)?.copertina
  const fr = cp?.frontespizio
  if (!cp || !fr) return html
  const e = (t: string): string => t.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch] as string))
  // sul foglio orizzontale (il cronoprogramma) la pagina è alta 210 mm: la copertina si accorcia
  const orizzontale = /size:\s*A4\s+landscape/i.test(html)
  const pagina = `<section style="min-height:${orizzontale ? '120mm' : '230mm'};display:flex;flex-direction:column;justify-content:space-between;text-align:center;break-after:page;page-break-after:always">
    <div><p style="font-size:4.2mm;letter-spacing:.06em"><b>${e(cp.ente || '')}</b></p>${fr.indirizzoEnte ? `<p>${e(fr.indirizzoEnte)}</p>` : ''}</div>
    <div><p style="font-size:5.2mm;line-height:1.3"><b>${e(fr.oggetto)}</b></p>${fr.luogo ? `<p>${e(fr.luogo)}</p>` : ''}${fr.codiciGara ? `<p>${e(fr.codiciGara)}</p>` : ''}${fr.fase ? `<p style="margin-top:10mm;letter-spacing:.08em">${e(fr.fase.toUpperCase())}</p>` : ''}</div>
    <div>${fr.codice ? `<p style="font-size:9mm;margin:0"><b>${e(fr.codice)}</b></p>` : ''}<p style="font-size:5.6mm"><b>${e(cp.titolo || titolo)}</b></p></div>
    <div style="text-align:left;border-top:0.6pt solid #000;padding-top:2mm">${fr.firma ? `<b>${e(fr.firma.ruolo)}</b><br>${e(fr.firma.nome || '')}` : ''}</div>
  </section>`
  return /<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, (b) => b + pagina) : pagina + html
}
/** Gli atti in pagina che portano le declaratorie: per loro il pannello offre il contenuto. */
export const ATTI_CON_DESCRIZIONE = new Set(['fascicolo', 'consuntivo'])
/** Le stesse scelte per gli atti contabili in pagina (libretto, registro, sommario del fascicolo). */
export function opzAtto(): { descrizione: 'estesa' | 'ridotta' | 'parziale'; date: boolean; righeIniziali: number; righeFinali: number } {
  const p = leggiPreferenzeStampa()
  return { descrizione: p.descrizione === 'compatta' ? 'parziale' : p.descrizione, date: p.date, righeIniziali: p.righeMax, righeFinali: p.righeFinali }
}
/** Il fascicolo delle analisi dei prezzi (HTML), o null se non ce ne sono: di una revisione chiusa, le analisi com'erano alla chiusura. */
export function analisiPrezziHtml(r?: Revisione | null): string | null {
  const tutte = analisiDaStampare(L, r)
  return tutte.length ? fascicoloAnalisiHTML(tutte) : null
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
  // il CRE e la relazione sul conto finale sono atti: si preparano in Documenti
  cre: [['consuntivo-pdf', 'Computo consuntivo'], ['svincolo', 'Svincolo della ritenuta di garanzia'], ['penale', 'Ritardo e penale']],
  // la relazione di perizia, il verbale dei nuovi prezzi e l'atto di sottomissione: in Documenti
  perizia: [['quadro-comparativo', 'Quadro comparativo'], ['elenco-np', 'Elenco dei nuovi prezzi'], ['computo-metrico', 'Computo metrico di perizia']],
}

export type Prodotto = { pdf: Uint8Array; pagine: number } | { html: string }

/** Un documento contabile per la tappa aperta (avanzamento o perizia), o null se non c'è. */
export async function documentoContabile(tipo: string, a: Avanzamento | null = av()): Promise<{ titolo: string; genera: () => Promise<Prodotto>; bozza?: string } | null> {
  const m = contabilitaMotore(L)
  if (!m) return null
  const lib = async (): Promise<unknown> => { await loadPdfLib(); return (window as unknown as { PDFLib: unknown }).PDFLib }
  const pdf = (x: { bytes: Uint8Array; pagine: number }): Prodotto => ({ pdf: x.bytes, pagine: x.pagine })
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
          // la revisione dei prezzi: il SAL revisionale va con ogni SAL (All. II.2-bis art. 5 c. 4), prima del certificato che lo paga
          ...(!m.appalto.privato && m.appalto.revisione?.attiva ? [salRevisionaleHTML(m.appalto, m.partite, m.sals, n, m.liste)] : []),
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

/** Una stampa contabile di una perizia (quadro comparativo, elenco dei nuovi prezzi); gli atti sono in Documenti. */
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
    const g: Record<string, () => Promise<Prodotto>> = {
      'quadro-comparativo': async () => pdf(await quadroComparativoPdf(await lib(), m.appalto, m.partite, pz)),
      'elenco-np': async () => ({ html: elencoNuoviPrezziHTML(m.appalto, npDi) }),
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
export function quadriPerizia(r: Revisione): QuadriPerizia { return quadriPeriziaDi(L, r) }

/** Un atto fatto di una sezione (penale, svincolo): nello stesso foglio degli altri. */
export function stampaSemplice(m: NonNullable<ReturnType<typeof contabilitaMotore>>, titolo: string, corpo: string): string {
  return renderDocPage({
    tool: 'contabilita', brand: 'none', enteHeader: enteDi(m.appalto), kicker: kickerDi(m.appalto, titolo), title: titolo,
    sub: `alla data del ${oggi()}`, headMeta: headMetaDi(m.appalto), bodyHTML: corpo,
    footer: { fields: footerFieldsDi(m.appalto), disc: 'D.Lgs. 36/2023 e Allegato II.14.', page: titolo },
  })
}

/** Un file prodotto da Lavoro (Excel, XPWE): il nome e i byte. */
export interface FileProdotto { nome: string; dati: Uint8Array }
type LibXLSX = { utils: { book_new: () => unknown; aoa_to_sheet: (a: unknown[][]) => unknown; book_append_sheet: (wb: unknown, ws: unknown, n: string) => void }; write: (wb: unknown, o: Record<string, unknown>) => ArrayBuffer }
async function libXLSX(): Promise<LibXLSX> { await loadXLSX(); return (window as unknown as { XLSX: LibXLSX }).XLSX }
const xlsxDi = (X: LibXLSX, wb: unknown): Uint8Array => new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }))
const testoFile = (t: string): Uint8Array => new TextEncoder().encode(t)
/** I file di un avanzamento (Excel e XPWE della contabilità). */
export const FILE_CONTABILI = ['sal-excel', 'registro-excel', 'sommario-excel', 'contabilita-xpwe'] as const

/** Un file della contabilità di un avanzamento; null se non c'è (niente di misurato, tipo che non esiste). */
export async function fileContabile(a: Avanzamento, tipo: string): Promise<FileProdotto | null> {
  const fine = a.tipo === 'salFinale' ? 'stato finale' : `SAL ${a.n}`
  if (tipo === 'contabilita-xpwe') {
    const { voci } = contabilitaXpwe(L, a.id)
    if (!voci.length) return null
    return { nome: `Contabilità ${fine}.xpwe`, dati: testoFile(buildXpwe(voci, { datiGenerali: normalizzaDatiGenerali(L.dati) as never, sorgente: 'Quadra', data: a.data })) }
  }
  const m = contabilitaMotore(L); if (!m) return null
  const n = a.n
  const aoa = tipo === 'sal-excel' ? salAOA(m.appalto, m.partite, m.sals, n, m.liste) : tipo === 'registro-excel' ? registroAOA(m.appalto, m.partite, m.sals, m.liste) : tipo === 'sommario-excel' ? sommarioAOA(m.appalto, m.partite, m.sals, n, m.liste) : null
  if (!aoa) return null
  const X = await libXLSX()
  const wb = X.utils.book_new()
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa as unknown[][]), tipo.replace('-excel', ''))
  return { nome: `${({ 'sal-excel': 'Stato di avanzamento', 'registro-excel': 'Registro di contabilità', 'sommario-excel': 'Sommario del registro' } as Record<string, string>)[tipo]} SAL ${a.n}.xlsx`, dati: xlsxDi(X, wb) }
}

/** La contabilità a tutto il SAL in XPWE: una voce per partita del libretto, con la sua data. */
export function salvaContabilitaXpwe(): boolean {
  const a = av(); if (!a) return false
  const { voci, aCorpo } = contabilitaXpwe(L, a.id)
  if (!voci.length) { toast('Niente di misurato in questo SAL'); return true }
  void fileContabile(a, 'contabilita-xpwe').then((f) => { if (f) salvaFile(f.nome, f.dati, 'application/xml') })
  toast(`${voci.length} partite esportate${aCorpo ? ` · ${aCorpo} lavori a corpo (a quota %) restano fuori dal file` : ''}`)
  return true
}

/** Gli Excel dell'avanzamento: SAL, registro, sommario. */
export async function salvaExcelContabile(tipo: string): Promise<boolean> {
  const a = av(); if (!a) return false
  const f = await fileContabile(a, tipo); if (!f) return false
  salvaFile(f.nome, f.dati)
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
  salvaFile(`Contabilità in formato aperto.zip`, await z.generateAsync({ type: 'blob' }))
  toast(`Formato aperto: ${file.length} file nello zip`)
}

export async function stampaContabile(tipo: string): Promise<boolean> {
  if (tipo.endsWith('-excel') && av()) return salvaExcelContabile(tipo)
  if (tipo === 'contabilita-xpwe' && av()) return salvaContabilitaXpwe()
  const d = await documentoContabile(tipo)
  if (!d) return false
  return mostraDocumento(d, tipo)
}

/** Un documento contabile in anteprima (PDF o HTML); in HTML, dal menu «Esporta» anche in Word/OpenDocument da ritoccare. */
export async function mostraDocumento(d: { titolo: string; genera: () => Promise<Prodotto>; bozza?: string }, tipo: string): Promise<boolean> {
  const nomeFile = d.titolo
  try {
    const out = await d.genera()
    // un atto di una tappa chiusa è un atto prodotto: entra nel registro degli atti, con la sua impronta
    if (!d.bozza) void registraAtto(tipo, d.titolo, 'html' in out ? out.html : undefined)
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
        esporta: usciteEditabili((f) => salvaEditabile(out.html, nomeFile, f)),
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
  const dati = await esportaEditabile(html, formato, JSZip)
  // il Word sulla carta intestata dello studio, se c'è (l'OpenDocument resta sul foglio di Quadra)
  const suCarta = formato === 'docx' ? await wordSuCarta(dati, { 'elaborato.titolo': nome }).catch(() => null) : null
  salvaFile(`${nome}.${formato}`, suCarta ? new Blob([suCarta as BlobPart], { type: dati.type }) : dati)
  toast(`${nome}.${formato}: salvato${suCarta ? ' sulla carta intestata dello studio' : ''}`)
}

export async function stampaDocumento(tipo: string): Promise<void> {
  if (tipo === 'analisi-prezzi') { const h = analisiPrezziHtml(rev()); if (h) stampaHtml('Analisi dei prezzi', conCopertinaHtml(h, 'Analisi dei prezzi')); else toast('Il lavoro non ha analisi dei prezzi'); return }
  if (tipo === 'verifica-interna') { await lvVerificaStampa(); return }
  if (FILE_REVISIONE[tipo] && rev()) { await salvaFileRevisione(tipo); return }
  if (tipo === 'registro-bianco') { await stampaRegistroBianco(); return }
  if (tipo === 'dati-contratto') { const m = motoreOAvviso(); if (m) stampaHtml('Dati del contratto', datiContrattoHTML(m.appalto, m.partite)); return }
  if (tipo === 'copertina') { const m = motoreOAvviso(); if (m) stampaHtml('Copertina', frontespizioHTML(m.appalto, m.partite)); return }
  if (av() || (rev()?.tipo === 'perizia' && tipo !== 'computo-metrico' && tipo !== 'elenco-prezzi' && tipo !== 'stima-lavori')) {
    if (!(await stampaContabile(tipo))) toast('Questa stampa non è disponibile per questa tappa')
    return
  }
  const r = rev(); if (!r) return
  if (!DOC_STAMPA[tipo]) { toast('Questa stampa non è ancora disponibile'); return }
  if (!r.voci.length) { toast('La revisione non ha voci da stampare'); return }
  const generaElaborato = (): Promise<{ bytes: Uint8Array; pagine: number }> => pdfRevisione(r, tipo)
  try {
    const out = await generaElaborato()
    anteprimaPdf(out.bytes, {
      contenuto: tipo === 'computo-metrico' ? 'computo' : 'elaborato', stampa: tipo,
      titolo: `${DOC_STAMPA[tipo]} — ${sigla(r.numero)}`, nomeFile: `${DOC_STAMPA[tipo]} ${sigla(r.numero)}`,
      nota: `${out.pagine} pagin${out.pagine === 1 ? 'a' : 'e'}`, rifai: async () => (await generaElaborato()).bytes,
    })
  } catch (e) { toast('Errore nella stampa: ' + ((e as Error).message || e)) }
}
/**
 * IL PDF DI UNA STAMPA DI PROGETTO di una revisione (computo, elenco prezzi,
 * quadro economico…), con copertina e firme come dicono le preferenze: quello
 * dell'anteprima, e quello che Documenti chiede per un'emissione (titolo: il
 * codice e il titolo dell'elaborato, per la copertina).
 */
export async function pdfRevisione(r: Revisione, tipo: string, titolo = DOC_STAMPA[tipo]): Promise<{ bytes: Uint8Array; pagine: number }> {
  if (!DOC_STAMPA[tipo]) throw new Error('Questa stampa non è disponibile')
  if (!r.voci.length) throw new Error('La revisione non ha voci da stampare')
  await loadPdfLib()
  const lib = (window as unknown as { PDFLib: unknown }).PDFLib
  const genera = async (): Promise<{ bytes: Uint8Array; pagine: number }> => {
    const voci = vociPerStampa(r), dg = L.dati as Record<string, never>
    const np = voci.filter((v) => v.np || v.analisiPrezzi)
    // la descrizione delle voci, quella propria di questa stampa (pannello «Opzioni» dell'anteprima)
    const d = descrizioneDi(leggiPreferenzeStampa(), tipo)
    if (tipo === 'elenco-prezzi') return elencoPrezziPdf(lib, voci, dg, d)
    if (tipo === 'stima-lavori') return stimaLavoriPdf(lib, voci, dg, d)
    if (tipo === 'incidenza-manodopera') return incidenzaManodoperaPdf(lib, voci, dg, { ...d, wbsNodi: strutturaDi(r).wbsNodi })
    if (tipo === 'incidenza-sicurezza') return incidenzaSicurezzaPdf(lib, voci, dg, d)
    if (tipo === 'elenco-np') { if (!np.length) throw new Error('Questa revisione non ha nuovi prezzi'); return elencoPrezziPdf(lib, np, dg, { ...d, titolo: 'ELENCO DEI NUOVI PREZZI' }) }
    if (tipo === 'verbale-np-computo') { if (!np.length) throw new Error('Questa revisione non ha nuovi prezzi'); return verbaleNuoviPrezziPdf(lib, np, dg, d) }
    if (tipo === 'lista-lavorazioni') return listaLavorazioniPdf(lib, voci, dg, d)
    if (tipo === 'quadro-economico') { return quadroEconomicoPdf(lib, qeRevisione(L, r), dg, !!datiContabilita(L).privato) }
    if (tipo === 'quadro-offerte') { if (!(r.offerte || []).length) throw new Error('Nessuna offerta registrata su questa revisione: «⌸ Offerte…»'); return quadroComparativoOffertePdf(lib, voci, r.offerte!, dg) }
    return computoPdf(lib, voci, dg, { ...opzComputo(), wbsNodi: strutturaDi(r).wbsNodi })
  }
  return conElaborato(elaboratoDi(tipo, titolo, r), genera)
}
/** I file di una revisione che si producono senza chiedere niente (la lista da compilare no: è per le offerte). */
export const FILE_DI_REVISIONE = ['computo-excel', 'computo-xpwe', 'analisi-excel'] as const

/** Un file della revisione: Excel o XPWE del computo, fascicolo delle analisi; null se non c'è (nessuna analisi). */
export async function fileRevisione(r: Revisione, tipo: string): Promise<FileProdotto | null> {
  if (tipo === 'computo-xpwe') {
    // il computo intero, nel suo ordine, con analisi, struttura e sotto-computi: si rilegge senza perdite
    return { nome: `Computo ${sigla(r.numero)}.xpwe`, dati: testoFile(buildXpwe(versoXpwe(L, r), { datiGenerali: normalizzaDatiGenerali(L.dati) as never, sorgente: 'Quadra', ...opzioniXpwe(r) })) }
  }
  if (tipo === 'computo-excel') {
    const voci = vociPerStampa(r)
    const X = await libXLSX()
    const wb = X.utils.book_new()
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(computoMetricoAOA(voci.map((v) => ({ codice: v.codice, descrizione: v.desc_short || v.declaratoria || '', categoria: v.categoria, um: v.um || '', quantita: v.qty ?? 0, prezzoUnitario: v.prezzo ?? 0 })))), 'Computo')
    return { nome: `Computo ${sigla(r.numero)}.xlsx`, dati: xlsxDi(X, wb) }
  }
  if (tipo === 'analisi-excel') {
    const tutte = analisiDaStampare(L, r)
    if (!tutte.length) return null
    const X = await libXLSX()
    const wb = X.utils.book_new()
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(fascicoloIndiceAOA(tutte)), 'Indice')
    tutte.forEach((a, i) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(analisiPrezziAOA(a)), fascicoloSheetName(a, i)))
    return { nome: 'Fascicolo delle analisi dei prezzi.xlsx', dati: xlsxDi(X, wb) }
  }
  return null
}

/** Un file della revisione, salvato: Excel, XPWE, fascicolo delle analisi. */
export async function salvaFileRevisione(tipo: string): Promise<void> {
  const r = rev(); if (!r) return
  try {
    if (tipo === 'lista-excel') { await lvListaDaCompilare(r.id); return }
    const f = await fileRevisione(r, tipo)
    if (!f) { if (tipo === 'analisi-excel') toast('Nessuna analisi prezzi nel lavoro'); return }
    salvaFile(f.nome, f.dati, tipo === 'computo-xpwe' ? 'application/xml' : undefined)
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
export const SOLO_PUBBLICO = new Set(['registro', 'sommario', 'registro-excel', 'sommario-excel', 'sal-revisionale', 'svincolo', 'registro-bianco'])
export const perCommittente = (elenco: [string, string][]): [string, string][] =>
  datiContabilita(L).privato ? elenco.filter(([t]) => !SOLO_PUBBLICO.has(t)) : elenco

export async function lvStampa(): Promise<void> {
  const a = av()
  const r = rev()
  const elenco: [string, string][] = a ? perCommittente(DOC_CONTABILI[a.tipo] || [])
    : r?.tipo === 'perizia' ? perCommittente(DOC_CONTABILI.perizia)
    : r?.tipo === 'contratto' ? perCommittente([...Object.entries(DOC_STAMPA), ['registro-bianco', 'Registro di contabilità in bianco, da vidimare'] as [string, string], ['copertina', 'Copertina della contabilità'] as [string, string], ['dati-contratto', 'Dati del contratto'] as [string, string]])
    : [...Object.entries(DOC_STAMPA), ...Object.entries(FILE_REVISIONE).map(([k, v]): [string, string] => [k, `${v} (file)`])]
  // le analisi dei prezzi, un elaborato a sé, accanto all'elenco prezzi
  if (!a && analisiDaStampare(L, r).length) { const i = elenco.findIndex(([k]) => k === 'elenco-prezzi'); elenco.splice(i + 1, 0, ['analisi-prezzi', 'Analisi dei prezzi']) }
  if (!a && !r) return
  if (!a) elenco.push(['verifica-interna', 'Verifica interna del progetto, per gli atti dello studio'])
  const titolo = a ? titoloAvanzamento(a) : sigla(r!.numero)
  const v = await finestra(`Stampa — ${titolo}`, `
    <p class="lv-nota">Le stampe di questa tappa. Si guardano in anteprima, dove si sceglie anche l'aspetto del foglio e da dove si stampano o si esportano (PDF e, per gli atti, Word e OpenDocument).${(a && a.stato === 'bozza') || (r?.tipo === 'perizia' && r.stato === 'aperta') ? ' La tappa non è ancora chiusa: le stampe escono marcate come <b>bozza</b>.' : ''}</p>
    ${a?.tipo === 'cre' || r?.tipo === 'perizia' ? `<p class="lv-nota">${a?.tipo === 'cre' ? 'Il certificato di regolare esecuzione e la relazione sul conto finale' : 'La relazione di perizia, il verbale dei nuovi prezzi e l\'atto di sottomissione'} sono atti: si preparano in <a href="#" onclick="lvDocumenti();return false">Documenti →</a></p>` : ''}
    ${scelta('tipo', 'Documento', elenco)}
  `, 'Continua')
  if (v) await stampaDocumento(v.tipo)
}

/** Il «?» della barra: la guida di Lavoro, nel visore comune (lo stesso del manuale completo, F1). */
export function lvAiuto(): void {
  registerGuide(LAVORO_GUIDE)
  toggleGuide('lavoro')
}
