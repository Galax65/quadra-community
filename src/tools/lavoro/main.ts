/**
 * LAVORO — lo strumento unico di Docs/07-Un-lavoro-un-modulo.md (tappa 2).
 *
 * Tiene il lavoro (src/shared/lavoro/) e apre ogni tappa nella stessa
 * schermata (schermata.ts). La navigazione è l'albero della sidebar dell'hub:
 * questo strumento gliela pubblica (alberoLavoro) e ne riceve i clic. Tutto il
 * resto — griglia, misure, barra, testata, piede, stampe — viene dai moduli
 * condivisi: qui ci sono solo i comandi.
 *
 * COME È DIVISO (30/11/2026: era un file solo di 2.850 righe):
 *  - main.ts                 il disegno della pagina (disegna), l'albero per l'hub
 *                            (pubblicaAlbero), le azioni di una tappa, il dialogo
 *                            con l'hub e i comandi esposti alla pagina (window.lv*);
 *  - stato.ts                il lavoro (L), la tappa aperta (corrente), vista e
 *                            pannello prezzi, aggiorna / toast / rev / av. Gli altri
 *                            moduli LEGGONO queste variabili e le CAMBIANO solo con
 *                            impostaL, impostaCorrente, impostaFuocoDopo;
 *  - finestre.ts             la finestra dei comandi e i suoi campi;
 *  - comandi-revisioni.ts    computo: nuovo, descrizione, consegna, riapertura;
 *  - comandi-voci.ts         voci e misure, copia e incolla, ordine, tasto destro;
 *  - comandi-struttura.ts    categorie, WBS, modelli;
 *  - comandi-prezzi.ts       variazione prezzi, nuovi prezzi, libreria personale;
 *  - comandi-elenco-analisi.ts  elenco prezzi a pagina intera, analisi prezzi;
 *  - comandi-offerte.ts      quadro economico, offerte, preventivi da file;
 *  - comandi-sal.ts          contratto e SAL;
 *  - comandi-contabilita.ts  dati della contabilità, registri, contabilità senza computo;
 *  - comandi-cantiere.ts     giornale, verbali, riserve, economie, scadenze;
 *  - comandi-xpwe.ts         dati del lavoro, import XPWE (computo, perizia, contabilità);
 *  - comandi-stampe.ts       tutte le stampe, di progetto e di contabilità;
 *  - comandi-pannello.ts     il pannello prezzi a destra e il prezzario a pagina intera.
 * Le PAGINE (HTML puro) restano nei loro moduli: schermata.ts, contabilita.ts, …
 */
import { type HubToTool, type LavoroRecente, applySuiteAesthetics, bindThemeShortcut, onHubMessage, sendToHub } from '../../shared'
import { oggiISO } from '../../shared/date-it'
import { type AnalisiPrezzi, type Lavoro, type Revisione, alberoLavoro, analisiDi, contratto, datiContabilita, vigente } from '../../shared/lavoro'
import { impostaStileStampaPdf, impostaStudioStampe } from '../../shared/stampa/registro-pdf'
import { leggiPreferenzeStampa } from '../../shared/stampe/preferenze'
import { type RigaMenu, apriMenuContestuale } from '../../shared/ui/components/menu'
import { bindGuideShortcut } from '../../shared/ui/components/guide'
import { abilitaRidimensionamento } from '../../shared/ui/ridimensiona'
import { registerGuide } from '../../shared/ui/guide'
import { LAVORO_GUIDE } from '../../shared/guida/lavoro'

import { paginaAnalisi } from './analisi-pagina'
import { type AzioneTappa, azioniTappa, chiaveNodo } from './azioni'
import { lvDocAtto, lvDocPerizia, lvPz } from './comandi-documenti'
import { paginaEconomie, paginaGiornale, paginaRegistroAtti, paginaRiserve, paginaScadenze, paginaVerbali } from './cantiere'
import { lvAtto, lvAttoNuovo, lvAttoStampa, lvAttoTogli, lvEco, lvEcoNuova, lvEcoRiga, lvEcoRigaNuova, lvEcoRigaTogli, lvEcoStampa, lvEcoTogli, lvGio, lvGioNuovo, lvGioStampa, lvGioTogli, lvRis, lvRisNuova, lvRisStampa, lvRisTogli, lvScadStampa, stampaPagina } from './comandi-cantiere'
import { _verifiche, lvAq, lvAqApp, lvAqMax, lvAqNuovo, lvAqTogli, lvContabilitaLibera, lvContabilitaXpwe, lvCt, lvCtCF, lvFatt, lvFattNuova, lvFattStampa, lvFattTogli, lvImportoPattuito, lvProroga, lvProrogaNuova, lvProrogaTogli, lvRegistroAttiStampa, lvSosp, lvSospNuova, lvSospTogli, prospettoRevisione, verificaImpronte } from './comandi-contabilita'
import { _el, lvElDoppioClic, lvAp, lvApAggiorna, lvApApplica, lvApDuplica, lvApFascicolo, lvApNuova, lvApRiga, lvApRigaNuova, lvApRigaTogli, lvApStampa, lvApTogli, lvElCerca, lvElFiltro, lvElModifica, lvElNP, lvElNuovo, lvElPannello, lvElRev, lvElSet, lvElTogli, lvMenuAnalisi, lvElAnalisi } from './comandi-elenco-analisi'
import { lvListaDaCompilare, lvOff, lvOffContratto, lvOffDaFile, lvOffNuova, lvOffPrezzi, lvOffTogli, lvQE, lvQENuova, lvQESic, lvQETogli, lvStampaRev } from './comandi-offerte'
import { _pp, lvPzSostAnnulla, aggiornaPrezzari, destinazionePrezzario, fileAltro, filePrezzario, lvPpAltre, lvPpApri, lvPpCerca, lvPpCopia, lvPpFiltro, lvPpNuova, lvPpPrendi, lvPpScegli, lvPpSet, lvPpTogli, lvPpTogliPrezzario, lvPpVoce, lvPzAlterna, lvPzApri, lvPzApriAltro, lvPzCerca, lvPzChiudi, lvPzDaAltro, lvPzDaPrezzario, lvPzFiltro, lvPzImportaXpwe, lvPzModificaArticolo, lvPzRevAltro, lvPzQuestoLavoro, lvPzAltroVedi, lvPzVoceDaAltro, lvPzVociDaAltro, lvPzScegli, lvPzScheda, lvPzSoloNp, lvPzVoceDaArticolo } from './comandi-pannello'
import { lvConfrontaCodice, lvLibInserisci, lvLibSalvaAnalisi, lvLibSalvaVoce, lvPrezziDaPrezzario, lvRendiNP, lvVariaPrezzi } from './comandi-prezzi'
import { barraSelezioneHtml, lvIncolla, lvSelCopia, lvSelGiu, lvSelNessuna, lvSelSposta, lvSelStruttura, lvSelSu, lvSelTogli, lvSelTutte, lvSeleziona } from './comandi-selezione'
import { lvConsegna, lvDescrivi, lvNuovaDaQuesta, lvNuovoComputo, lvRiapri } from './comandi-revisioni'
import { lvCre, lvDatiSal, lvEmetti, lvMostra, lvNuovaPerizia, lvNuovoSal, lvPrezziUnitari, lvPromuovi, lvRibasso, lvRibassoNp, lvSalFinale, lvSalQta, lvSalQuota, lvSc, lvScEseg, lvScNuova, lvScTogli, lvSetOfferto } from './comandi-sal'
import { lvAiuto, lvFormatoAperto, lvStampa, stampaDocumento, vociPerStampa } from './comandi-stampe'
import { lvModApplica, lvModSalva, lvStrElimina, lvStrNuova, lvStrRinomina, lvStrSposta, lvWbsCodice, lvWbsDescr, lvWbsElimina, lvWbsNuovo, modelliStruttura } from './comandi-struttura'
import { lvCambiaArticolo, lvCerca, lvVoceDoppioClic, lvDragFine, lvDragSopra, lvDragVoce, lvDropVoce, lvDuplica, lvElimina, lvEspandiTutte, lvMenuAltro, lvMenuPagina, lvMenuVoce, lvMisAggiungi, lvMisCopia, lvMisDaVoce, lvMisDuplica, lvMisElimina, lvMisIncolla, lvMisIncollaTutte, lvMisMenu, lvMisSet, lvMisSposta, lvMisTasti, lvMisVediVoce, lvModificaVoce, lvOrdine, lvPzMenu, lvSetPrezzo, lvSetQta, lvToggleMisure, lvVoceLibera, lvVoceSposta, lvGruppo, lvGruppiTutti } from './comandi-voci'
import { fileXpwe, importSalPossibile, lvApriDati, lvApriEsempio, lvApriLavoro, lvConfrontaXpwe, lvDato, lvImportaXpwe, lvImportaXpwePerizia, lvImportaXpweSal } from './comandi-xpwe'
import { dopoRenderBim, lvBim3d, lvBim3dFissa, lvBim3dPosto, lvBim3dDivisore, lvBim3dSposta, lvBim3dRiduci, lvBim3dApri, lvBim3dColori, lvBim3dImmagine, lvBim3dInquadra, lvBim3dIsola, lvBim3dTaglio, lvBim3dVista, inAssegnazioneBim, lvBimTogliDopo, lvBimRiprendi, lvBimSalvaIfc, lvBimScriviArchicad, lvBimVoce, lvBimMostraInArchicad, lvBimApri, lvBimArchicad, lvBimAggiorna, lvBimAssegna, lvBimAssegnaFine, lvBimCerca, lvBimIfc, lvBimModo, lvBimNessuno, lvBimPiano, lvBimCategoria, lvBimStato, lvBimNome, lvBimMateriale, lvBimFiltriVia, lvBimPropaga, lvBimMemoria, lvBimSelezioneArchicad, lvBimSoloNon, lvBimSpunta, paginaBim, vistaBim } from './comandi-bim'
import { paginaContabilita } from './contabilita'
import { paginaDati } from './dati-pagina'
import { paginaElencoPrezzi } from './elenco-prezzi-pagina'
import { contabilitaMotore } from './motore-contabilita'
import { paginaPrezzario } from './prezzario-pagina'
import { pannelloPrezziHtml } from './prezzi'
import { paginaOfferte, paginaQE } from './progetto-pagine'
import { paginaAvanzamento, paginaRevisione, paginaVuota } from './schermata'
import { $, L, annullaRidisegno, av, collegaDisegno, corrente, impostaCorrente, impostaL, oggi, prendiFuocoDopo, pubblica, pz, render, rev, revDiAv, vista } from './stato'
import { paginaStruttura } from './struttura-pagina'

/* ── Disegno ──────────────────────────────────────────────────────────── */

/** Il campo col fuoco, per ritrovarlo dopo il ridisegno (le misure si scrivono di fila). */
function chiaveFuoco(el: Element | null): string | null {
  if (!el || !(el instanceof HTMLElement)) return null
  if (el.id === 'lv-pz-q') return 'id|lv-pz-q'
  if (el.id === 'lv-el-q') return 'id|lv-el-q'
  if (el.id === 'lv-pp-q') return 'id|lv-pp-q'
  const mis = el.getAttribute('data-mis-input')
  const voce = el.closest('[data-voce]')?.getAttribute('data-voce')
  if (mis && voce) return `mis|${voce}|${mis}`
  const td = el.closest('td[id]')
  return td ? `td|${td.id}` : null
}
function ritrovaFuoco(k: string | null): void {
  if (!k) return
  const [tipo, a, b] = k.split('|')
  if (tipo === 'id') {
    const inp = document.getElementById(a)
    if (inp instanceof HTMLInputElement) { inp.focus(); const n = inp.value.length; inp.setSelectionRange(n, n) }
    return
  }
  const el = tipo === 'mis'
    ? document.querySelector(`[data-voce="${CSS.escape(a)}"] [data-mis-input="${CSS.escape(b)}"]`)
    : document.querySelector(`#${CSS.escape(a)} input`)
  if (el instanceof HTMLInputElement) { el.focus(); el.select?.() }
}

/** La pagina che si sta guardando: la tappa o la pagina di dati aperta. */
const chiavePagina = (): string => `${corrente ?? ''}|${av()?.id ?? rev()?.id ?? ''}`
let paginaDisegnata = ''
/** I lavori recenti (app desktop): li manda l'hub, per la pagina iniziale. */
let recenti: LavoroRecente[] = []

function disegna(): void {
  annullaRidisegno()
  const host = $('lv-app'); if (!host) return
  const fuoco = prendiFuocoDopo() ?? chiaveFuoco(document.activeElement)
  // la posizione di lettura resta dov'era: in ogni pagina (griglie e pagine di dati), finché si resta sulla stessa
  const corpoPrima = host.querySelector<HTMLElement>('.lv-body')
  const scroll = paginaDisegnata === chiavePagina() ? (corpoPrima?.scrollTop ?? 0) : 0
  const scrollPz = $('lv-pz-body')?.scrollTop ?? 0
  vista.prezziAperti = pz.aperto
  const r = rev(), a = av()
  // il colore dice la FASE: progetto verde, contratto e contabilità porpora
  document.documentElement.setAttribute('data-tool', a || (r && r.tipo !== 'computo') ? 'contabilita' : 'computo')
  const pagina = corrente === PAGINA_CONTABILITA ? paginaContabilita(L, oggi(), prospettoRevisione())
    : corrente === '§dati' ? paginaDati(L)
    : corrente?.startsWith('§prezzario') ? paginaPrezzario(_pp, { prezzari: pz.prezzari, destinazione: destinazionePrezzario() })
    : corrente?.startsWith('§analisi:') && apAperta() ? paginaAnalisi(L, apAperta()!, revAperta(), pz.aperto)
    : corrente?.startsWith('§struttura:') && revDaPagina() ? paginaStruttura(revDaPagina()!, modelliStruttura())
    : corrente?.startsWith('§elenco:') && revDaPagina() ? paginaElencoPrezzi(L, revDaPagina()!, _el)
    : corrente?.startsWith('§qe:') && revDaPagina() ? paginaQE(revDaPagina()!, !!datiContabilita(L).privato)
    : corrente?.startsWith('§offerte:') && revDaPagina() ? paginaOfferte(L, revDaPagina()!, vociPerStampa(revDaPagina()!))
    : corrente === '§modello' ? paginaBim()
    : corrente === '§giornale' ? paginaGiornale(L)
    : corrente === '§verbali' ? paginaVerbali(L)
    : corrente === '§riserve' ? paginaRiserve(L, oggiISO())
    : corrente === '§economie' ? paginaEconomie(L)
    : corrente === '§scadenze' ? paginaScadenze(L, contabilitaMotore(L), oggiISO())
    : corrente === '§registro-atti' ? paginaRegistroAtti(L, _verifiche)
    : a ? paginaAvanzamento(L, a, vista) : r ? paginaRevisione(L, r, vista, barraSelezioneHtml(r)) : paginaVuota(L, recenti)
  // nel SAL l'elenco prezzi è quello del contratto: si consulta, e «＋» porta la voce nel libretto
  // «questo lavoro» nel pannello: si legge sempre com'è adesso
  if (pz.altro?.stesso) pz.altro.lavoro = L
  host.innerHTML = pagina + (a ? pannelloPrezziHtml(revDiAv(a), pz, { scrive: a.stato === 'bozza' && a.tipo !== 'cre', inSal: true, libero: !!contratto(L)?.contratto?.libero })
    : apAperta() ? pannelloPrezziHtml(revAperta(), pz, { perAnalisi: true })
    // sul modello BIM l'elenco è quello della revisione aperta: ＋ crea la voce con le misure dal modello
    : corrente === '§modello' && revAperta() ? pannelloPrezziHtml(revAperta(), pz, { perBim: inAssegnazioneBim() ? vistaBim.sel.size : 0 })
    // le pagine di dati (dati, prezzari, elenco, contabilità…) occupano tutta la larghezza: niente colonna vuota
    : r ? pannelloPrezziHtml(r, pz) : '')
  host.querySelectorAll<HTMLInputElement>('input[data-misto]').forEach((x) => { x.indeterminate = true })
  dopoRenderBim() // la tela 3D torna al suo posto
  const body = host.querySelector<HTMLElement>('.lv-body'); if (body) body.scrollTop = scroll
  paginaDisegnata = chiavePagina()
  const bpz = $('lv-pz-body'); if (bpz) bpz.scrollTop = scrollPz
  ritrovaFuoco(fuoco)
}

/* ── L'albero della sidebar: lo pubblica chi tiene il lavoro ──────────── */

function pubblicaAlbero(): void {
  sendToHub({ type: 'app:project-update', appId: 'lavoro', project: {
    // ogni nodo porta il suo menu del tasto destro: le stesse azioni della pagina
    sezioni: alberoLavoro(L).map((sez) => ({ ...sez, nodi: sez.nodi.map((n) => ({ ...n, menu: azioniTappa(L, chiaveNodo(n.apre)) })) })),
    azioniSezioni: [
      // dopo il contratto un computo nuovo è una perizia: le azioni del computo non si propongono più
      ...(contratto(L) ? [] : [
        { sezione: 'computo', etichetta: '＋ Nuovo computo…', comando: 'nuovo-computo', titolo: 'Una revisione di computo, in una fase qualunque' },
        // con un computo già aperto l'import sta nella sua barra («⇩ XPWE»): qui solo per cominciare
        ...(L.revisioni.some((r) => r.tipo === 'computo') ? [] : [{ sezione: 'computo', etichetta: '⇩ Importa un computo XPWE…', comando: 'importa-xpwe', titolo: 'Da un altro programma che esporta il formato XPWE' }]),
      ]),
      { sezione: 'prezzi', etichetta: '≣ Prezzari del programma…', comando: 'carica-prezzario', titolo: 'I prezzari regionali e i listini, a tutta pagina: si consultano, si importano, e quelli dell\'archivio si modificano' },
      { sezione: 'analisi', etichetta: '＋ Nuova analisi…', comando: 'nuova-analisi', titolo: "Un prezzo composto: manodopera, materiali, noli, spese generali e utile" },
      { sezione: 'analisi', etichetta: '★ Analisi dalla libreria…', comando: 'libreria', titolo: 'Le analisi salvate su questo dispositivo' },
      ...(contratto(L) ? [{ sezione: 'contabilita', etichetta: '⭳ Contabilità in formato aperto…', comando: 'formato-aperto', titolo: 'Uno zip con JSON, CSV e un leggimi: leggibile anche senza Quadra' }] : []),
      ...(analisiDi(L).length ? [{ sezione: 'analisi', etichetta: '⎙ Fascicolo delle analisi…', comando: 'fascicolo-analisi', titolo: 'Tutte le analisi del lavoro, con l\'indice' }] : []),
      ...azioniContabili(),
    ],
    corrente,
    dati: L.dati,
    ts: Date.now(),
  } } as never)
}

/* ── Le azioni di una tappa: il tasto destro, nella pagina e nella sidebar ──
   Un elenco solo, fatto qui: la pagina lo apre col tasto destro, la sidebar lo
   riceve con l'albero e rimanda il comando scelto («t:<azione>:<id>»). */

/** Esegue un'azione di tappa: apre la tappa, poi fa la cosa. */
function eseguiAzioneTappa(comando: string): void {
  const [, azione, ...resto] = comando.split(':')
  const id = resto.join(':')
  if (!azione || !id) return
  if (id.startsWith('pagina:')) { apri(id); if (azione === 'stampa') void stampaPagina(id.slice(7)); return }
  if (id === 'dati' || id === 'contabilita' || id === 'analisi' || id.startsWith('prezzario:')) { apri(id); return }
  if (corrente !== id) apri(id)
  const fa: Record<string, () => unknown> = {
    apri: () => undefined, stampa: lvStampa, consegna: lvConsegna, voce: lvVoceLibera, xpwe: lvImportaXpwe,
    promuovi: lvPromuovi, 'nuova-da': lvNuovaDaQuesta, riapri: lvRiapri, descrivi: lvDescrivi,
    ribasso: lvRibasso, 'prezzi-unitari': lvPrezziUnitari, sal: lvNuovoSal, 'ribasso-np': lvRibassoNp,
    'varia-prezzi': lvVariaPrezzi, 'prezzi-prezzario': lvPrezziDaPrezzario,
    qe: () => apri(`pagina:qe:${id}`), offerte: () => apri(`pagina:offerte:${id}`), struttura: () => apri(`pagina:struttura:${id}`), elenco: () => apri(`pagina:elenco:${id}`),
    emetti: lvEmetti, 'xpwe-sal': lvImportaXpweSal, 'dati-sal': lvDatiSal, confronta: lvConfrontaXpwe, 'sal-finale': lvSalFinale, cre: lvCre,
  }
  void fa[azione]?.()
}

/** Il menu di una tappa nella pagina (tasto destro sulla testata o su un punto vuoto). */
export function menuDaAzioni(x: number, y: number, azioni: AzioneTappa[], titolo?: string): void {
  apriMenuContestuale(x, y, azioni.map((v): RigaMenu => (v === 'sep' ? 'sep' : { etichetta: v.etichetta, titolo: v.titolo, pericolo: v.pericolo, azione: () => eseguiAzioneTappa(v.comando) })), { titolo })
}

/** Le azioni che fanno crescere il lavoro dopo il progetto: dove si può, quando si può. */
function azioniContabili(): { sezione: string; etichetta: string; comando: string; titolo?: string }[] {
  const out: { sezione: string; etichetta: string; comando: string; titolo?: string }[] = []
  const c = contratto(L)
  if (!c) {
    out.push({ sezione: 'contabilita', etichetta: '＋ Contabilità senza computo…', comando: 'contabilita-libera', titolo: 'Lavoro privato o senza computo: si misura quello che si fa, l\'elenco prezzi cresce dal SAL' })
    out.push({ sezione: 'contabilita', etichetta: '⇩ Contabilità da un file XPWE…', comando: 'contabilita-xpwe', titolo: 'Il contratto dall\'elenco della contabilità, i SAL dalle misure datate' })
  }
  if (!c && L.revisioni.some((r) => r.tipo === 'computo' && r.stato === 'chiusa')) {
    out.push({ sezione: 'contratto', etichetta: '→ Contratto da un computo consegnato…', comando: 'promuovi', titolo: 'Il computo consegnato diventa contratto, con il ribasso d\'asta' })
  }
  if (vigente(L)) {
    const ult = [...L.avanzamenti].sort((x, y) => x.ordine - y.ordine).pop()
    const finale = L.avanzamenti.some((a) => a.tipo !== 'sal')
    if (!ult || (ult.tipo === 'sal' && ult.stato === 'emesso')) {
      out.push({ sezione: 'contabilita', etichetta: `＋ SAL n. ${(ult?.n ?? 0) + 1}…`, comando: 'nuovo-sal', titolo: 'Un nuovo stato di avanzamento: si misura l\'eseguito nella stessa griglia' })
      if (ult) out.push({ sezione: 'contabilita', etichetta: '⚑ SAL finale…', comando: 'sal-finale', titolo: 'Lo stato finale dei lavori: dopo viene il CRE' })
    }
    if (!finale && !L.revisioni.some((r) => r.tipo === 'perizia' && r.stato === 'aperta')) {
      out.push({ sezione: 'contabilita', etichetta: '＋ Perizia di variante…', comando: 'perizia', titolo: 'Una revisione nuova del contratto: quantità variate e nuovi prezzi' })
    }
    if (!finale) {
      out.push({ sezione: 'contabilita', etichetta: '⇩ Importa una perizia XPWE…', comando: 'importa-xpwe-perizia', titolo: 'La variante preparata con un altro programma: nella perizia in bozza, o in una nuova' })
    }
    if (importSalPossibile()) {
      out.push({ sezione: 'contabilita', etichetta: '⇩ Importa una contabilità XPWE…', comando: 'importa-xpwe-sal', titolo: 'Le misure datate di una contabilità XPWE: diventano i SAL, abbinate alle voci del contratto' })
    }
    const fin = L.avanzamenti.find((a) => a.tipo === 'salFinale')
    if (fin && fin.stato === 'emesso' && !L.avanzamenti.some((a) => a.tipo === 'cre')) {
      out.push({ sezione: 'contabilita', etichetta: '＋ CRE…', comando: 'cre', titolo: 'Il certificato di regolare esecuzione' })
    }
  }
  return out
}

/** Apre una tappa nella schermata (dalla sidebar, o dopo averla creata). */
/** L'analisi aperta adesso, se la pagina è un'analisi. */
export function apAperta(): AnalisiPrezzi | null {
  if (!corrente?.startsWith('§analisi:')) return null
  const id = corrente.slice('§analisi:'.length)
  return analisiDi(L).find((a) => a.id === id) ?? null
}
/** La revisione di una pagina di progetto (quadro economico, offerte). */
export function revDaPagina(): Revisione | null {
  const m = /^§(?:qe|offerte|struttura|elenco):(.+)$/.exec(corrente || '')
  return m ? L.revisioni.find((r) => r.id === m[1]) ?? null : null
}
/** La revisione dove si scrive adesso: il computo in lavorazione o la perizia in bozza (l'ultima). */
export function revAperta(): Revisione | null {
  return [...L.revisioni].filter((r) => r.stato === 'aperta' && r.tipo !== 'contratto').sort((x, y) => x.ordine - y.ordine).pop() ?? null
}

/** La pagina dei dati della contabilità: non è una tappa, ma si apre nello stesso posto. */
const PAGINA_CONTABILITA = '§contabilita'

export function apri(id: string | null): void {
  if (id === 'dati') { impostaCorrente('§dati'); pz.aperto = false; render(); pubblica(); return }
  if (id === 'contabilita') { impostaCorrente(PAGINA_CONTABILITA); pz.aperto = false; render(); pubblica(); return }
  if (id && id.startsWith('pagina:')) {
    impostaCorrente(`§${id.slice(7)}`); pz.aperto = false; pz.assegnaBim = undefined; render(); pubblica()
    if (id === 'pagina:registro-atti') void verificaImpronte().then(() => { if (corrente === '§registro-atti') render() })
    return
  }
  if (id === 'analisi') { pz.aperto = true; pz.scheda = 'progetto'; pz.soloNp = true; render(); return }
  if (id && id.startsWith('prezzario:')) { void lvPpScegli(id.slice(10)); return }
  const esiste = !!id && (L.revisioni.some((r) => r.id === id) || L.avanzamenti.some((a) => a.id === id))
  if (id && !esiste) return
  impostaCorrente(esiste ? id : null)
  vista.aperte.clear(); vista.chiuse?.clear(); vista.sel?.clear(); vista.ancora = undefined
  pz.sostituisci = undefined // «Cambia articolo» vale per le voci della tappa da cui si è partiti
  render(); pubblica()
}

/* ── Il dialogo con l'hub ─────────────────────────────────────────────── */

onHubMessage((hm) => {
  const m = hm as unknown as Record<string, unknown>
  if (m.type === 'hub:set-theme') document.documentElement.setAttribute('data-theme', String(m.theme))
  applySuiteAesthetics(m as HubToTool)
  if (m.type === 'hub:set-company') impostaStudioStampe((m.company as { name?: string } | null)?.name)
  if (m.type === 'hub:collect-state') sendToHub({ type: 'app:full-state', appId: 'lavoro', state: L } as never)
  if (m.type === 'hub:restore-state' && m.state) {
    const s = m.state as Lavoro
    if (s && s.versione === 1) { impostaL(s); impostaCorrente(null); apri(L.revisioni.at(-1)?.id ?? null) }
  }
  if (m.type === 'hub:recenti') { recenti = (m.elenco as LavoroRecente[]) || []; if (!rev() && !av() && !corrente) render() }
  if (m.type === 'hub:vai-a' && m.fase) apri(String(m.fase))
  if (m.type === 'hub:apri-documento' && m.fase && m.tipo) { apri(String(m.fase)); void stampaDocumento(String(m.tipo)) }
  if (m.type === 'hub:comando') {
    const c = String(m.comando)
    if (c.startsWith('t:')) eseguiAzioneTappa(c)
    else if (c === 'nuovo-computo') void lvNuovoComputo()
    else if (c === 'importa-xpwe') void lvImportaXpwe()
    else if (c === 'importa-xpwe-sal') lvImportaXpweSal()
    else if (c === 'nuova-analisi') void lvApNuova()
    else if (c === 'contabilita-libera') void lvContabilitaLibera()
    else if (c === 'contabilita-xpwe') void lvContabilitaXpwe()
    else if (c === 'libreria') void lvLibInserisci('analisi')
    else if (c === 'formato-aperto') void lvFormatoAperto()
    else if (c === 'fascicolo-analisi') lvApFascicolo()
    else if (c === 'importa-xpwe-perizia') void lvImportaXpwePerizia()
    else if (c === 'carica-prezzario') void lvPpApri()
    else if (c === 'promuovi') void lvPromuovi()
    else if (c === 'nuovo-sal') void lvNuovoSal()
    else if (c === 'sal-finale') void lvSalFinale()
    else if (c === 'perizia') void lvNuovaPerizia()
    else if (c === 'cre') void lvCre()
  }
})

// la guida di Lavoro: F1 da dentro lo strumento apre la sua sezione (il «?» della barra fa lo stesso)
registerGuide(LAVORO_GUIDE)
bindGuideShortcut('lavoro')
// colonne ed elenco prezzi a misura: le larghezze salvate, e le maniglie vive
abilitaRidimensionamento()

Object.assign(window, {
  lvNuovoComputo, lvNuovaDaQuesta, lvDescrivi, lvConsegna, lvRiapri, lvVoceLibera, lvModificaVoce, lvSetQta, lvSetPrezzo,
  lvDuplica, lvElimina, lvMisSet, lvMisAggiungi, lvMisDuplica, lvMisElimina, lvMisTasti, lvToggleMisure, lvEspandiTutte,
  lvCerca, lvOrdine, lvMenuVoce, lvMenuAltro, lvPzAlterna, lvPromuovi, lvRibasso, lvNuovoSal, lvEmetti, lvNuovaPerizia, lvSalFinale, lvCre, lvImportaXpweSal, lvConfrontaXpwe, lvPrezziUnitari, lvSetOfferto, lvRibassoNp, lvMenuPagina, lvMisMenu, lvPzMenu,
  lvContabilitaLibera, lvContabilitaXpwe, lvImportoPattuito, lvPzFiltro, lvVariaPrezzi, lvPrezziDaPrezzario, lvRendiNP, lvConfrontaCodice, lvLibSalvaVoce, lvLibSalvaAnalisi, lvLibInserisci, lvStrRinomina, lvStrElimina, lvStrSposta, lvStrNuova, lvWbsCodice, lvWbsDescr, lvWbsNuovo, lvWbsElimina, lvModSalva, lvModApplica,
  lvMisVediVoce, lvMisIncolla, lvMisCopia, lvMisIncollaTutte, lvMisDaVoce, lvMisSposta, lvVoceSposta, lvDragVoce, lvDragSopra, lvDragFine, lvDropVoce,
  lvAq, lvAqMax, lvAqNuovo, lvAqApp, lvAqTogli, lvScNuova, lvSc, lvScTogli, lvScEseg, lvDatiSal, lvCtCF, lvFattNuova, lvFatt, lvFattTogli, lvFattStampa, lvRegistroAttiStampa, lvQE, lvQESic, lvQENuova, lvQETogli, lvOffNuova, lvOff, lvOffPrezzi, lvOffTogli, lvOffContratto, lvStampaRev,
  lvPpScegli, lvPpCerca, lvPpFiltro, lvPpAltre, lvPpSet, lvPpNuova, lvPpTogli, lvPpVoce, lvPpPrendi, lvPpCopia, lvPpTogliPrezzario,
  lvElRev, lvElDoppioClic, lvElFiltro, lvElCerca, lvElSet, lvElModifica, lvElNP, lvElTogli, lvElNuovo, lvElPannello,
  lvApNuova, lvAp, lvApRigaNuova, lvApRiga, lvApRigaTogli, lvApApplica, lvApDuplica, lvApTogli, lvApAggiorna, lvApStampa, lvApFascicolo, lvMenuAnalisi,
  lvDocAtto, lvDocPerizia, lvPz, lvGruppo, lvGruppiTutti, lvElAnalisi,
  lvGioNuovo, lvGio, lvGioTogli, lvGioStampa, lvAttoNuovo, lvAtto, lvAttoTogli, lvAttoStampa, lvRisNuova, lvRis, lvRisTogli, lvRisStampa,
  lvEcoNuova, lvEco, lvEcoTogli, lvEcoRigaNuova, lvEcoRiga, lvEcoRigaTogli, lvEcoStampa, lvScadStampa, lvCt, lvSospNuova, lvSosp, lvSospTogli, lvProrogaNuova, lvProroga, lvProrogaTogli, lvApri: (id: string) => apri(id), lvOffDaFile, lvListaDaCompilare, lvSalQta, lvSalQuota, lvMostra, lvApriDati, lvApriLavoro, lvApriEsempio, lvDato, lvImportaXpwe, lvStampa, lvAiuto,
  lvFileXpwe: fileXpwe,
  lvBimTogliDopo, lvBimModo, lvBimPiano, lvBimCategoria, lvBimStato, lvBimNome, lvBimMateriale, lvBimFiltriVia, lvBimPropaga, lvBimMemoria, lvBimSoloNon, lvBimCerca, lvBimApri, lvBimSpunta, lvBimNessuno, lvBimIfc, lvBimArchicad, lvBimSelezioneArchicad, lvBimAssegna, lvBimAssegnaFine, lvBimAggiorna, lvBimScriviArchicad, lvBimSalvaIfc, lvBimRiprendi, lvBimVoce, lvBimMostraInArchicad,
  lvBim3d, lvBim3dFissa, lvBim3dPosto, lvBim3dDivisore, lvBim3dSposta, lvBim3dRiduci, lvBim3dApri, lvBim3dInquadra, lvBim3dVista, lvBim3dIsola, lvBim3dColori, lvBim3dTaglio, lvBim3dImmagine,
  lvPzApri, lvPzChiudi, lvPzScheda, lvPzSoloNp, lvPzCerca, lvPzScegli, lvPzVoceDaArticolo, lvPzModificaArticolo, lvPzDaPrezzario,
  lvSeleziona, lvVoceDoppioClic, lvCambiaArticolo, lvPzSostAnnulla, lvSelTutte, lvSelNessuna, lvSelStruttura, lvSelSu, lvSelGiu, lvSelSposta, lvSelTogli, lvSelCopia, lvIncolla,
  lvPzApriAltro, lvPzRevAltro, lvPzQuestoLavoro, lvPzAltroVedi, lvPzVoceDaAltro, lvPzVociDaAltro, lvPzDaAltro, lvPzImportaXpwe, lvFileAltro: fileAltro, lvFilePrezzario: filePrezzario,
  /** Per i test e la console: il lavoro com'è adesso. */
  lvStato: () => ({ lavoro: L, corrente }),
})

collegaDisegno(disegna, pubblicaAlbero)
impostaStileStampaPdf(() => leggiPreferenzeStampa().stile)
bindThemeShortcut(() => {
  const t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'
  document.documentElement.setAttribute('data-theme', t)
  sendToHub({ type: 'app:theme', theme: t } as never)
})
render()
pubblica()
void aggiornaPrezzari().then(() => render())
try { window.parent.postMessage({ type: 'app:ready' }, '*') } catch { /* fuori da iframe */ }
