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
import { frecceFraCaselle } from '../../shared/ui/frecce-caselle'
import { type HubToTool, type LavoroRecente, applySuiteAesthetics, bindThemeShortcut, escDalHub, onHubMessage, sendToHub } from '../../shared'
import { oggiISO } from '../../shared/date-it'
import { type AnalisiPrezzi, type Lavoro, type Revisione, alberoLavoro, analisiDi, apreCon, congelaAnalisi, convertiCorrispettivi, notaTempi, applicaRichiesta, contratto, datiContabilita, impostaChiuso, leggiRichiesta, nuovoLavoro, vigente } from '../../shared/lavoro'
import { impostaStileStampaPdf, impostaStudioStampe, inBozza } from '../../shared/stampa/registro-pdf'
import { codiceProgetto, fonteCodiceProgetto, fonteEmissioneProgetto } from '../../shared/codice-progetto'
import { leggiPreferenzeStampa } from '../../shared/stampe/preferenze'
import { type RigaMenu, apriMenuContestuale } from '../../shared/ui/components/menu'
import { bindGuideShortcut } from '../../shared/ui/components/guide'
import { abilitaRidimensionamento } from '../../shared/ui/ridimensiona'
import { chiudiAnteprimaPdf } from '../../shared/ui/anteprima-pdf'
import { registerGuide } from '../../shared/ui/guide'
import { legaScorciatoie, rispondiComandi } from '../../shared/ui/comandi-pagina'
import { ancoraVoce, impostaGuida, montaBlocchi, rigaVoce, seguiVoce, tieniPunto } from '../../shared/griglia'
import { LAVORO_GUIDE } from '../../shared/guida/lavoro'

import { paginaAnalisi } from './analisi-pagina'
import { type AzioneTappa, azioniTappa, chiaveNodo } from './azioni'
import { paginaEconomie, paginaGiornale, paginaRegistroAtti, paginaRiserve, paginaScadenze } from './cantiere'
import { lvEco, lvEcoNuova, lvEcoRiga, lvEcoRigaNuova, lvEcoRigaTogli, lvEcoStampa, lvEcoTogli, lvGio, lvGioNuovo, lvGioStampa, lvGioTogli, lvRis, lvRisNuova, lvRisStampa, lvRisTogli, lvScadStampa, stampaPagina } from './comandi-cantiere'
import { _verifiche, lvAq, lvAqApp, lvAqMax, lvAqNuovo, lvAqTogli, lvContabilitaLibera, lvContabilitaXpwe, lvCt, lvCtCF, lvCtIndici, lvIntervento, lvCtIndiciFile, lvCtTol, lvCtTolFile, lvCtTolIndici, lvCtTolPeso, lvCtTolTogli, lvIncaricoProfilo, lvIncaricoRuolo, lvIncaricoTutte, lvPratica, lvPraticaNuova, lvPraticaSposta, lvPraticaTogli, lvFatt, lvFattNuova, lvFattStampa, lvFattTogli, lvImportoPattuito, lvProroga, lvProrogaNuova, lvProrogaTogli, lvRegistroAttiStampa, fondoRevisione, lvSosp, lvSospNuova, lvSospTogli, prospettoRevisione, verificaImpronte } from './comandi-contabilita'
import { _el, lvElDoppioClic, lvAp, lvApAggiorna, lvApApplica, lvApDuplica, lvApFascicolo, lvApNuova, lvApRiga, lvApPreventivo, lvApRigaNuova, lvApRigaTogli, lvApStampa, lvApTogli, lvApVerificato, lvElCerca, lvElFiltro, lvElModifica, lvElNP, lvElNuovo, lvElPannello, lvElRev, lvElSet, lvElTogli, lvMenuAnalisi, lvElAnalisi } from './comandi-elenco-analisi'
import { lvListaDaCompilare, lvOff, lvOffContratto, lvOffDaFile, lvOffNuova, lvOffPrezzi, lvOffTogli, lvQE, lvQEAggiornaParcella, lvQEDifferenza, lvQEFisso, lvQEParcella, lvQEScollega, lvQEIvaCat, lvQENuova, lvQESic, lvQESposta, lvQETipiche, lvQEDaMano, lvQETogli, lvStampaRev } from './comandi-offerte'
import { _pp, lvPzSostAnnulla, lvSenzaPrezzo, aggiornaPrezzari, destinazionePrezzario, fileAltro, filePrezzario, lvPpAltre, lvPpApri, lvPpCerca, lvPpCopia, lvPpFiltro, lvPpNuova, lvPpPrendi, lvPpScegli, lvPpSet, lvPpTogli, lvPpTogliPrezzario, lvPpVoce, lvPzAlterna, lvPzApri, lvPzApriAltro, lvPzCerca, lvPzChiudi, lvPzDaAltro, lvPzDaPrezzario, lvPzEstesa, lvPzFiltro, lvPzImportaXpwe, lvPzModificaArticolo, lvPzRevAltro, lvPzQuestoLavoro, lvPzAltroVedi, lvPzVoceDaAltro, lvPzVociDaAltro, lvPzScegli, lvPzScheda, lvPzSoloNp, lvPzVoceDaArticolo } from './comandi-pannello'
import { lvVerificato, scaffaleControlli, lvConfrontaCodice, lvLibInserisci, lvLibSalvaAnalisi, lvLibSalvaVoce, lvPrezziDaPrezzario, lvRendiNP, lvVariaPrezzi } from './comandi-prezzi'
import { lvPrAccetta, lvPrAccettaAnalisi, lvPrAccettaCampi, lvPrAccettaCampo, lvPrAccettaQE, lvPrAccettaTesto, lvPrAccettaTutte, lvPrQta, lvPrScarta, lvPrScartaAnalisi, lvPrScartaCampo, lvPrScartaQE, lvPrScartaTesto, proposteCampiHtml, proposteHtml, riceviProposte, lvPrAccettaModifica, lvPrAccettaMisuraSal, lvPrAccettaAtto, lvPrAccettaCantiere, lvPrScartaCantiere, proposteSalHtml, proposteAttiHtml, proposteRegistriHtml, lvPrAccettaRegistro, lvPrAccettaRegistri, proposteCronoHtml, lvPrAccettaArticolo, lvPrAccettaCompleta, lvPrAccettaPratica, lvPrAccettaCrono, lvPrAccettaTuttoCrono, lvPrAccettaModificaAnalisi, lvPrCodice, ritiraProposte } from './comandi-proposte'
import { barraSelezioneHtml, lvIncolla, lvSelCopia, lvSelGiu, lvSelNessuna, lvSelSicurezza, lvSelSposta, lvSelStruttura, lvSelSu, lvSelTogli, lvSelTutte, lvSeleziona } from './comandi-selezione'
import { lvSostituisci } from './comandi-sostituisci'
import { lvAggiungiPratica, lvAvviaPrivato, lvAvviaPubblico } from './comandi-avvio'
import { lvParti, lvSoloComputo, lvTrova, testaParti } from './comandi-parti'
import { lvConsegna, lvDescrivi, lvNuovaDaQuesta, lvIniziaPrivato, lvIniziaSicurezza, lvNuovoComputo, lvRiapri, lvEliminaRevisione } from './comandi-revisioni'
import { lvConfrontaRevisioni, lvVerificaStampa } from './comandi-verifica'
import { azzeraRevisore, segnaRighe, dopoRenderRevisore, lvRvAlterna, lvRvArea, lvRvChiudiCon, lvRvCorreggi, lvRvLivello, lvRvRiapri, lvRvSpiega, lvRvUsa, lvRvVai, lvRvVoce, pannelloRevisore, statoRevisore } from './comandi-revisore'
import { lvColonne } from './comandi-colonne'
import { arrivaStudio, calcolaPerVoce, lvFvCerca, lvFvUsa, lvPartenza, lvPassoMostra, lvPassoVai, lvPerVoce, lvStPrendi, lvVcInsieme, lvVcMisure, lvVcSimile, passoHtml, passoInAttesa } from './comandi-aiuto'
import { CON_DOCUMENTI, lvAggiungiDocumenti, lvCoIstanza, lvDocumenti, lvUnDocumento } from './ponte-documenti'
import { lvCre, lvDatiSal, lvEmetti, lvMostra, lvNuovaPerizia, lvNuovoSal, lvPrezziUnitari, lvPromuovi, lvRibasso, lvRibassoNp, lvSalFinale, lvSalQta, lvSalQuota, lvSc, lvScEseg, lvScNuova, lvScTogli, lvSetOfferto } from './comandi-sal'
import { analisiPrezziHtml, copertinaPer, documentoContabile, fileContabile, fileRevisione, lvAiuto, lvFormatoAperto, lvStampa, pdfRevisione, stampaDocumento, vociPerStampa } from './comandi-stampe'
import { lvModApplica, lvModSalva, lvStrElimina, lvStrNuova, lvStrRinomina, lvStrSposta, lvWbsCodice, lvWbsDescr, lvWbsElimina, lvWbsNuovo, modelliStruttura } from './comandi-struttura'
import { lvScrittaInRichiamo, lvCambiaArticolo, lvCerca, lvVoceDoppioClic, lvDuplica, lvElimina, lvFerro, lvMisReti, lvEspandiTutte, lvMenuAltro, lvMenuPagina, lvMenuVoce, lvMisAggiungi, lvMisCopia, lvMisDaVoce, lvMisDuplica, lvMisElimina, lvMisIncolla, lvMisIncollaTutte, lvMisMenu, lvMisSet, lvMisSposta, lvMisTasti, lvMisTogliVediVoce, lvMisVediVoce, lvModificaVoce, lvOrdine, lvPzMenu, lvSetPrezzo, lvSetQta, lvToggleMisure, lvVoceLibera, lvVoceSposta, lvGruppo, lvGruppiTutti } from './comandi-voci'
import { fileXpwe, importSalPossibile, lvApriDati, lvApriEsempio, lvApriLavoro, lvConfrontaXpwe, lvDato, lvImportaXpwe, lvImportaXpwePerizia, lvImportaXpweSal } from './comandi-xpwe'
import { dopoRenderBim, lvBim3d, lvBim3dFissa, lvBim3dPosto, lvBim3dDivisore, lvBim3dSposta, lvBim3dRiduci, lvBim3dApri, lvBim3dColori, lvBim3dImmagine, lvBim3dInquadra, lvBim3dIsola, lvBim3dTaglio, lvBim3dVista, inAssegnazioneBim, lvBimTogliDopo, lvBimRiprendi, lvBimRegole, lvBimRegoleImporta, lvBimRegoleEsporta, lvBimRegoleVia, lvBimRegoleInLibreria, lvBimRegoleDallaLibreria, lvBimRegolaTogli, lvBimRegolaModifica, lvBimApplicaRegole, lvBimSenzaVoce, lvBimNovita, lvBimNovitaViste, lvBimSalvaIfc, lvBimScriviArchicad, lvBimVoce, lvBimMostraInArchicad, lvBimApri, lvBimArchicad, lvBimAggiorna, lvBimAssegna, lvBimAssegnaFine, lvBimCerca, lvBimIfc, lvBimModo, lvBimNessuno, lvBimPiano, lvBimCategoria, lvBimStato, lvBimNome, lvBimMateriale, lvBimFiltriVia, lvBimPropaga, lvBimMemoria, lvBimSelezioneArchicad, lvBimSoloNon, lvBimSpunta, paginaBim, vistaBim } from './comandi-bim'
import { paginaContabilita } from './contabilita'
import { lvCoApri, lvCoCella, lvCoDaFile, lvCoVista, lvCoCategoria, lvCoCopia, lvCoDefinisci, lvCoFonte, lvCoNuova, lvCoOpera, lvCoOperaNuova, lvCoOperaTogli, lvCoPrest, lvCoQ, lvCoQE, lvCoRiapri, lvCoSet, lvCoStampa, lvCoTipiche, lvCoRigaNuova, lvCoRiga, lvCoRigaTogli, lvCo140Opera, lvCo140Prest, lvCo140Tipiche, lvCoCtuRiga, lvCoCtuRigaNuova, lvCoCtuRigaTogli, lvCoCtuSpesa, lvCoCtuSpesaNuova, lvCoCtuSpesaTogli, lvCoTogli, paginaCorrispettivi } from './comandi-corrispettivi'
import { cronoHtmlPerEmissione, pscHtmlPerEmissione, lvCrDettaglia, lvCrFase, lvCrNuova, lvCrRiunisci, lvCrRaggruppa, lvCrRiportaGiorni, lvCrSet, lvCrSposta, lvCrStampa, lvCrTogli, lvPscClasse, lvPscStampa, lvPscTip, lvPscTutto, paginaCronoprogramma, paginaRiepilogoPsc } from './comandi-crono'
import { paginaControlli, paginaDati, paginaTecnico } from './dati-pagina'
import { CHIAVE_PROFILO } from '../../shared/studio/profilo'
import { CHIAVE_TECNICI } from '../../shared/studio/tecnici'
import { profiloDelLavoro } from '../../shared/studio/tecnico-lavoro'
import { lvCartaNuova, lvChiFirma, lvTecnico, lvTecnicoScheda, vistaTecnico } from './comandi-tecnico'
import { dopoRenderTavole, inAssegnazionePdf, lvTavApri, lvTavApriDxf, lvTavUnitaDxf, lvTavAssegna, lvTavAssegnaFine, lvTavDetrai, lvTavMostra, lvTavNessuna, lvTavPagina, lvTavRinomina, lvTavScala, lvTavScegliTavola, lvTavSpunta, lvTavSpuntaTutte, lvTavStrumento, lvTavTogli, lvTavTogliDopo, lvTavTogliTavola, lvTavTutte, lvTavVoce, lvTavZoom, paginaPdf, quanteScelte } from './comandi-tavole'
import { paginaElencoPrezzi } from './elenco-prezzi-pagina'
import { contabilitaMotore } from './motore-contabilita'
import { paginaPrezzario } from './prezzario-pagina'
import { pannelloPrezziHtml } from './prezzi'
import type { LavoriStudio } from './prezzi-studio'
import { paginaOfferte, paginaQE } from './progetto-pagine'
import { paginaAvanzamento, paginaRevisione, paginaVuota } from './schermata'
import { lvInRubrica, lvRubrica, rubricaHtml } from './comandi-rubrica'
import { arrivaElenco, chiediElenco, elencoStudio, lvLavoriCerca, lvLavoriChiuso, type ElencoArrivato } from './comandi-elenco'
import { $, L, aggiorna, annullaPasso, annullaRidisegno, av, collegaDisegno, corrente, impostaCorrente, impostaL, oggi, prendiCambiato, prendiFuocoDopo, pubblica, pz, render, rev, revDiAv, toast, vista } from './stato'
import { paginaRiepilogo } from './riepilogo-pagina'
import type { RiepilogoDocumenti } from '../../shared/bus'
import { esaminaLavoro, haParte, nonCominciato } from '../../shared/lavoro'
import { opzioniStudio } from '../../shared/revisore/taratura-studio'
import { paginaStruttura } from './struttura-pagina'
import { attivaTrascinamento } from './trascina'
import { tastiVoce } from './tasti-voci'
import { apriCartellaModelli, attivaCartaStudio } from '../../shared/studio/carta-studio'
import { valoriModello } from '../../shared/studio/valori-modello'
import { normalizzaDatiGenerali } from '../../shared/dati-generali'
import { chiaveFuoco, ritrovaFuoco, selezioneDi } from '../../shared/ui/fuoco'
import { spostaFraSchede } from './dati-pagina'

/* ── Disegno ──────────────────────────────────────────────────────────── */

/** La pagina che si sta guardando: la tappa o la pagina di dati aperta. */
const chiavePagina = (): string => `${corrente ?? ''}|${av()?.id ?? rev()?.id ?? ''}`
let paginaDisegnata = ''
/** I lavori recenti (app desktop): li manda l'hub, per la pagina iniziale. */
let recenti: LavoroRecente[] = []
/** I documenti pronti fase per fase e gli ultimi aperti: li manda l'hub, per il Riepilogo. */
let documentiLavoro: RiepilogoDocumenti | null = null
const riepilogo = (): string => paginaRiepilogo(L, { controlli: esaminaLavoro(L, opzioniStudio()).aperti, motore: contabilitaMotore(L), documenti: documentiLavoro, oggi: oggiISO(), conDocumenti: CON_DOCUMENTI && haParte(L, 'documenti') })
/** Si sta guardando il Riepilogo (la pagina, o il lavoro cominciato senza una tappa aperta). */
const nelRiepilogo = (): boolean => corrente === '§riepilogo' || (!corrente && !rev() && !av() && !nonCominciato(L))

function disegna(): void {
  annullaRidisegno()
  const host = $('lv-app'); if (!host) return
  const dopo = prendiFuocoDopo()
  const fuoco = dopo ?? chiaveFuoco(document.activeElement, host)
  const sel = dopo ? null : selezioneDi(document.activeElement)
  // la posizione di lettura resta dov'era: in ogni pagina (griglie e pagine di dati), finché si resta sulla stessa
  const corpoPrima = host.querySelector<HTMLElement>('.lv-body')
  const scroll = paginaDisegnata === chiavePagina() ? (corpoPrima?.scrollTop ?? 0) : 0
  const ancora = scroll ? ancoraVoce() : null
  const scrollPz = $('lv-pz-body')?.scrollTop ?? 0
  // le proposte sopra la griglia: accettandone una si resta dov'era, con l'altezza trascinata
  const prPrima = paginaDisegnata === chiavePagina() ? $('lv-pr-area') : null
  const scrollPr = prPrima?.scrollTop ?? 0, altezzaPr = prPrima?.style.height ?? ''
  const controlli = av() || rev() ? pannelloRevisore() : ''
  vista.prezziAperti = pz.aperto
  if (pz.aperto && pz.scheda === 'voce') calcolaPerVoce()
  vista.passo = av() || rev() ? passoHtml() || (paginaDisegnata === chiavePagina() ? passoInAttesa() : '') : ''
  const r = rev(), a = av()
  // il colore dice la FASE: progetto verde, contratto e contabilità porpora
  document.documentElement.setAttribute('data-tool', a || (r && r.tipo !== 'computo') ? 'contabilita' : 'computo')
  const pagina = corrente === PAGINA_CONTABILITA ? paginaContabilita(L, oggi(), prospettoRevisione(), datiContabilita(L).revisioneAttiva ? fondoRevisione() : null, proposteAttiHtml())
    : corrente === '§dati' ? paginaDati(L, proposteCampiHtml(), rubricaHtml)
    : corrente === '§riepilogo' ? riepilogo()
    : corrente === '§tecnico' ? paginaTecnico(L, vistaTecnico())
    : corrente === '§controlli' ? paginaControlli(L, scaffaleControlli())
    : corrente?.startsWith('§prezzario') ? paginaPrezzario(_pp, { prezzari: pz.prezzari, destinazione: destinazionePrezzario() })
    : corrente?.startsWith('§analisi:') && apAperta() ? paginaAnalisi(L, apAperta()!, revAperta(), pz.aperto)
    : corrente?.startsWith('§struttura:') && revDaPagina() ? paginaStruttura(revDaPagina()!, modelliStruttura())
    : corrente?.startsWith('§elenco:') && revDaPagina() ? paginaElencoPrezzi(L, revDaPagina()!, _el)
    : corrente?.startsWith('§qe:') && revDaPagina() ? paginaQE(L, revDaPagina()!, !!datiContabilita(L).privato)
    : corrente?.startsWith('§offerte:') && revDaPagina() ? paginaOfferte(L, revDaPagina()!, vociPerStampa(revDaPagina()!))
    : corrente === '§cronoprogramma' ? paginaCronoprogramma(proposteCronoHtml())
    : corrente === '§psc' ? paginaRiepilogoPsc()
    : corrente === '§corrispettivi' ? paginaCorrispettivi()
    : corrente === '§modello' ? paginaBim()
    : corrente === '§tavole' ? paginaPdf()
    : corrente === '§giornale' ? paginaGiornale(L, proposteRegistriHtml('giornale'))
    : corrente === '§riserve' ? paginaRiserve(L, oggiISO(), proposteRegistriHtml('riserve'))
    : corrente === '§economie' ? paginaEconomie(L, proposteRegistriHtml('economie'))
    : corrente === '§scadenze' ? paginaScadenze(L, contabilitaMotore(L), oggiISO())
    : corrente === '§registro-atti' ? paginaRegistroAtti(L, _verifiche)
    : a ? paginaAvanzamento(L, a, vista, proposteSalHtml(a)) : r ? paginaRevisione(L, r, vista, proposteHtml(r) + barraSelezioneHtml(r)) : nonCominciato(L) ? paginaVuota(recenti, undefined, elencoStudio()) : riepilogo()
  // nel SAL l'elenco prezzi è quello del contratto: si consulta, e «＋» porta la voce nel libretto
  // «questo lavoro» nel pannello: si legge sempre com'è adesso
  if (pz.altro?.stesso) pz.altro.lavoro = L
  const scrollRv = $('lv-rv-body')?.scrollTop ?? 0
  host.innerHTML = pagina + (controlli || (a ? pannelloPrezziHtml(revDiAv(a), pz, { scrive: a.stato === 'bozza' && a.tipo !== 'cre', inSal: true, libero: !!contratto(L)?.contratto?.libero })
    : apAperta() ? pannelloPrezziHtml(revAperta(), pz, { perAnalisi: true })
    // sul modello BIM l'elenco è quello della revisione aperta: ＋ crea la voce con le misure dal modello
    : corrente === '§modello' && revAperta() ? pannelloPrezziHtml(revAperta(), pz, { perBim: inAssegnazioneBim() ? vistaBim.sel.size : 0 })
    // sulle tavole PDF lo stesso: ＋ crea la voce con una riga per ogni misura scelta
    : corrente === '§tavole' && revAperta() ? pannelloPrezziHtml(revAperta(), pz, { perPdf: inAssegnazionePdf() ? quanteScelte() : 0 })
    // le pagine di dati (dati, prezzari, elenco, contabilità…) occupano tutta la larghezza: niente colonna vuota
    : r ? pannelloPrezziHtml(r, pz) : ''))
  host.classList.toggle('ha-foglio', !!host.querySelector('table.ehb-gr')) // il pannello lascia al foglio le sue colonne (lavoro.css)
  host.querySelectorAll<HTMLInputElement>('input[data-misto]').forEach((x) => { x.indeterminate = true })
  dopoRenderBim() // la tela 3D torna al suo posto
  dopoRenderTavole() // e il visore delle tavole al suo
  const body = host.querySelector<HTMLElement>('.lv-body'); if (body) body.scrollTop = scroll
  montaBlocchi(body, scroll, segnaRighe, ancora) // un computo grande: solo le righe a schermo
  const areaPr = $('lv-pr-area'); if (areaPr) { areaPr.style.height = altezzaPr; areaPr.scrollTop = scrollPr }
  seguiVoce(body)
  paginaDisegnata = chiavePagina()
  const bpz = $('lv-pz-body'); if (bpz) bpz.scrollTop = scrollPz
  const brv = $('lv-rv-body'); if (brv) brv.scrollTop = scrollRv
  const voceFuoco = /^(?:mis|voce|td|in)\|(?:lv-[a-z]+-)?([^|]+)/.exec(fuoco ?? '')?.[1]
  if (voceFuoco) rigaVoce(voceFuoco)
  dopoRenderRevisore()
  tieniPunto(body, scroll, ancora) // prima del fuoco: lui può scorrere apposta
  ritrovaFuoco(fuoco, host, sel)
}

/* ── L'albero della sidebar: lo pubblica chi tiene il lavoro ──────────── */

function pubblicaAlbero(): void {
  sendToHub({ type: 'app:project-update', appId: 'lavoro', cambiato: prendiCambiato(), project: {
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
    // la voce fissa «Dati del lavoro» in cima alla sidebar: sotto, l'oggetto del lavoro
    oggetto: [codiceProgetto(), L.dati.oggetto ? String(L.dati.oggetto) : ''].filter(Boolean).join(' · '),
    tempi: notaTempi(L) || '',
    dati: L.dati,
    parti: testaParti(),
    ts: Date.now(),
  } } as never)
  condividi()
}

/**
 * LA FOTOGRAFIA DEL LAVORO per gli altri strumenti (Documenti): l'hub la tiene in
 * memoria e la passa a chi la vuole. Dopo una pausa, non a ogni tasto: un lavoro
 * grande è qualche centinaio di kB, e copiarlo a ogni lettera non serve a nessuno.
 */
let _condividiT: number | undefined
function condividi(): void {
  clearTimeout(_condividiT)
  _condividiT = window.setTimeout(() => sendToHub({ type: 'app:condividi', appId: 'lavoro', dati: L }), 300)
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
    promuovi: lvPromuovi, 'nuova-da': lvNuovaDaQuesta, riapri: lvRiapri, elimina: lvEliminaRevisione, descrivi: lvDescrivi, 'confronta-rev': lvConfrontaRevisioni,
    partenza: lvPartenza, passo: () => lvPassoMostra(true), colonne: () => lvColonne(),
    ribasso: lvRibasso, 'prezzi-unitari': lvPrezziUnitari, sal: lvNuovoSal, 'ribasso-np': lvRibassoNp,
    'varia-prezzi': lvVariaPrezzi, sostituisci: lvSostituisci, 'prezzi-prezzario': lvPrezziDaPrezzario,
    qe: () => apri(`pagina:qe:${id}`), offerte: () => apri(`pagina:offerte:${id}`), struttura: () => apri(`pagina:struttura:${id}`), elenco: () => apri(`pagina:elenco:${id}`),
    emetti: lvEmetti, 'xpwe-sal': lvImportaXpweSal, 'dati-sal': lvDatiSal, confronta: lvConfrontaXpwe, 'sal-finale': lvSalFinale, cre: lvCre,
  }
  void fa[azione]?.()
}

/** Il menu di una tappa nella pagina (tasto destro sulla testata o su un punto vuoto). */
export function menuDaAzioni(x: number, y: number, azioni: AzioneTappa[], titolo?: string): void {
  apriMenuContestuale(x, y, azioni.map((v): RigaMenu => (v === 'sep' ? 'sep' : { etichetta: v.etichetta, titolo: v.titolo, pericolo: v.pericolo, azione: () => eseguiAzioneTappa(v.comando) })), { titolo })
}

/** Le azioni della tappa aperta (il menu «⋯ Altro»), per «Trova». */
function comandiAltro(): { etichetta: string; titolo?: string; fai: () => void }[] {
  if (!corrente) return []
  return azioniTappa(L, corrente).flatMap((v) => (v === 'sep' || v.comando.startsWith('t:apri:') ? [] : [{ etichetta: v.etichetta, titolo: v.titolo, fai: () => eseguiAzioneTappa(v.comando) }]))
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
    out.push({ sezione: 'contratto', etichetta: '→ Contratto da un computo chiuso…', comando: 'promuovi', titolo: 'Il computo chiuso diventa contratto, con il ribasso d\'asta' })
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

/** Gli elaborati e gli atti (verbali, perizia, CRE…) sono nello strumento accanto: Documenti
 *  (su una sua pagina, se detta: «dati», «parti», «tecnico», «fase:pfte»…). */
/** La cartella dei modelli dello studio, dove va la carta intestata (app desktop). */
/** Il lavoro aperto: chiuso o in corso, per l'elenco dei lavori. */
const lvChiuso = (si: boolean): void => { aggiorna((l) => impostaChiuso(l, si)) }
const lvCartellaModelli = async (): Promise<void> => { const e = await apriCartellaModelli(); if (e) toast(e, 5000) }

// le schede cambiate altrove (Il mio studio, un altro computer): la pagina «Tecnico» le mostra
window.addEventListener('storage', (e) => { if (corrente === '§tecnico' && [CHIAVE_PROFILO, CHIAVE_TECNICI].includes(e.key ?? '')) render() })
window.addEventListener('focus', () => { if (corrente === '§tecnico') render() }) // tornando da Word o dalla cartella: la carta di chi firma

/** La pagina dei dati della contabilità: non è una tappa, ma si apre nello stesso posto. */
const PAGINA_CONTABILITA = '§contabilita'

export function apri(id: string | null): void {
  if (id === 'dati') { impostaCorrente('§dati'); pz.aperto = false; render(); pubblica(); return }
  if (id === 'contabilita') { impostaCorrente(PAGINA_CONTABILITA); pz.aperto = false; render(); pubblica(); return }
  if (id && id.startsWith('pagina:')) {
    impostaCorrente(`§${id.slice(7)}`); pz.aperto = false; pz.assegnaBim = undefined; pz.assegnaPdf = undefined; render(); pubblica()
    if (id === 'pagina:registro-atti') void verificaImpronte().then(() => { if (corrente === '§registro-atti') render() })
    return
  }
  if (id === 'nuovo-computo') { void lvNuovoComputo(); return }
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
  rispondiComandi(m as HubToTool, 'lavoro', comandiAltro)
  if (m.type === 'hub:set-company') { impostaStudioStampe((m.company as { name?: string } | null)?.name); studioNome = String((m.company as { name?: string } | null)?.name ?? '').trim() }
  if (m.type === 'hub:collect-state') sendToHub({ type: 'app:full-state', appId: 'lavoro', state: L } as never)
  // il file aperto non ha la parte di Lavoro: non resta quella del lavoro di prima
  if (m.type === 'hub:restore-state' && !m.state) { azzeraRevisore(); impostaL(nuovoLavoro(), true); impostaCorrente(null); apri(null) }
  if (m.type === 'hub:restore-state' && m.state) {
    const s = m.state as Lavoro
    if (s && s.versione === 1) { azzeraRevisore(); impostaL(congelaAnalisi(convertiCorrispettivi(s)), true); impostaCorrente(null); apri(apreCon(L)) }
  }
  if (m.type === 'hub:recenti') { recenti = (m.elenco as LavoroRecente[]) || []; if (!rev() && !av() && !corrente) { render(); chiediElenco() } }
  if (m.type === 'hub:riepilogo') { documentiLavoro = m.documenti as RiepilogoDocumenti; if (nelRiepilogo()) render() }
  if (m.type === 'hub:elenco-lavori') arrivaElenco(m as unknown as ElencoArrivato, () => !rev() && !av() && !corrente)
  if (m.type === 'hub:lavori-studio') arrivaStudio(m as unknown as LavoriStudio)
  // una voce scelta nella sidebar: si va lì, senza l'anteprima di prima rimasta sopra
  if (m.type === 'hub:vai-a' && m.fase) { chiudiAnteprimaPdf(); apri(String(m.fase)) }
  if (m.type === 'hub:apri-documento' && m.fase && m.tipo) { chiudiAnteprimaPdf(); apri(String(m.fase)); void stampaDocumento(String(m.tipo)) }
  // una modifica chiesta da Documenti: i dati sono di Lavoro, si applicano qui (shared/lavoro/richieste.ts)
  if (m.type === 'hub:richiesta') {
    const r = leggiRichiesta(m.richiesta)
    if (!r) return
    // da Documenti: la pagina della tappa, senza un'anteprima rimasta aperta da prima
    if (r.cosa === 'apri') { chiudiAnteprimaPdf(); apri(r.fase); if (r.tipo) void stampaDocumento(r.tipo) }
    else if (r.cosa === 'stampa') void rispondiStampa(r, String(m.da))
    else if (r.cosa === 'file') void rispondiFile(r, String(m.da))
    // le proposte dell'assistente IA: prima si cercano i codici nei prezzari, poi entrano da rivedere
    else if (r.cosa === 'proposte') void riceviProposte(r.pacchetto)
    else if (r.cosa === 'ritira-proposte') { if (m.da === 'ia') ritiraProposte(r.id, r.da) }
    else aggiorna((l) => applicaRichiesta(l, r))
  }
  if (m.type === 'hub:esc') escDalHub()
  if (m.type === 'hub:comando') {
    const c = String(m.comando)
    if (c === 'parti' || c === 'parti:documenti') void lvParti(c !== 'parti')
    else if (c.startsWith('t:')) eseguiAzioneTappa(c)
    // da «Trova» (hub, ui/trova.js): uno o più documenti, o una pratica coi suoi
    else if (c.startsWith('documento:')) void lvAggiungiDocumenti(c.slice(10).split(','))
    else if (c.startsWith('pratica:')) { const [, tipo, si, no] = c.split(':'); const v = (x = ''): string[] => x.split(',').filter(Boolean); void lvAggiungiPratica(tipo as Parameters<typeof lvAggiungiPratica>[0], v(si), v(no)) }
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
impostaGuida(lvAiuto)
bindGuideShortcut('lavoro')
// colonne ed elenco prezzi a misura: le larghezze salvate, e le maniglie vive
abilitaRidimensionamento()
// le voci si trascinano: nel computo, da una finestra all'altra, dal pannello prezzi
attivaTrascinamento()
legaScorciatoie()
// le schede in testa a una pagina (i dati del lavoro): le frecce passano dall'una all'altra
document.addEventListener('keydown', (ev) => { spostaFraSchede(ev) })
// le frecce fra le caselle delle tabelle, come in un foglio di calcolo
document.addEventListener('keydown', (ev) => { frecceFraCaselle(ev) })
// Alt+Invio: il menu della riga o della voce, senza mouse
document.addEventListener('keydown', (ev) => { tastiVoce(ev) })
// ⌘Z / ⇧⌘Z (Ctrl su Windows): dentro un campo che si sta scrivendo vale quello del campo,
// fuori annulla e ripete le modifiche al lavoro
document.addEventListener('keydown', (ev) => {
  if (!(ev.metaKey || ev.ctrlKey) || ev.altKey) return
  const k = ev.key.toLowerCase()
  if (k !== 'z' && k !== 'y') return
  const t = ev.target as HTMLElement | null
  if (t && (t.isContentEditable || (/^(INPUT|TEXTAREA)$/.test(t.tagName) && !/^(checkbox|radio|button)$/.test((t as HTMLInputElement).type)))) return
  ev.preventDefault()
  const avanti = k === 'y' || ev.shiftKey
  if (!annullaPasso(avanti)) toast(avanti ? 'Niente da ripetere' : 'Niente da annullare')
  else toast(avanti ? 'Ripetuto' : 'Annullato (⇧⌘Z per ripetere)', 1600)
})

Object.assign(window, {
  lvPrAccetta, lvPrAccettaCampi, lvPrAccettaCampo, lvPrAccettaQE, lvPrScartaCampo, lvPrScartaQE, lvPrAccettaAnalisi, lvPrAccettaTesto, lvPrAccettaTutte, lvPrQta, lvPrScarta, lvPrScartaAnalisi, lvPrScartaTesto,
  lvPrAccettaModifica, lvPrAccettaMisuraSal, lvPrAccettaAtto, lvPrAccettaCantiere, lvPrScartaCantiere, lvPrAccettaRegistro, lvPrAccettaRegistri, lvPrAccettaArticolo, lvPrAccettaCompleta, lvPrAccettaPratica, lvPrAccettaCrono, lvPrAccettaTuttoCrono, lvPrAccettaModificaAnalisi, lvPrCodice,
  lvTavApri, lvTavApriDxf, lvTavUnitaDxf, lvTavAssegna, lvTavAssegnaFine, lvTavDetrai, lvTavMostra, lvTavNessuna, lvTavPagina, lvTavRinomina, lvTavScala, lvTavScegliTavola, lvTavSpunta, lvTavSpuntaTutte, lvTavStrumento, lvTavTogli, lvTavTogliDopo, lvTavTogliTavola, lvTavTutte, lvTavVoce, lvTavZoom,
  lvAvviaPrivato, lvAvviaPubblico, lvSoloComputo, lvTrova, lvNuovoComputo, lvIniziaPrivato, lvIniziaSicurezza, lvUnDocumento, lvNuovaDaQuesta, lvDescrivi, lvConsegna, lvRiapri, lvVoceLibera, lvModificaVoce, lvSetQta, lvSetPrezzo,
  lvDuplica, lvElimina, lvFerro, lvMisSet, lvMisAggiungi, lvMisDuplica, lvMisElimina, lvMisTasti, lvToggleMisure, lvEspandiTutte,
  lvMisReti, lvCerca, lvOrdine, lvMenuVoce, lvMenuAltro, lvPzAlterna, lvPromuovi, lvRibasso, lvNuovoSal, lvEmetti, lvNuovaPerizia, lvSalFinale, lvCre, lvImportaXpweSal, lvConfrontaXpwe, lvPrezziUnitari, lvSetOfferto, lvRibassoNp, lvMenuPagina, lvMisMenu, lvPzMenu,
  lvContabilitaLibera, lvContabilitaXpwe, lvImportoPattuito, lvPzFiltro, lvVariaPrezzi, lvPrezziDaPrezzario, lvRendiNP, lvConfrontaCodice, lvLibSalvaVoce, lvLibSalvaAnalisi, lvLibInserisci, lvStrRinomina, lvStrElimina, lvStrSposta, lvStrNuova, lvWbsCodice, lvWbsDescr, lvWbsNuovo, lvWbsElimina, lvModSalva, lvModApplica,
  lvScrittaInRichiamo, lvMisTogliVediVoce, lvMisVediVoce, lvMisIncolla, lvMisCopia, lvMisIncollaTutte, lvMisDaVoce, lvMisSposta, lvVoceSposta, lvPzEstesa,
  lvAq, lvAqMax, lvAqNuovo, lvAqApp, lvAqTogli, lvScNuova, lvSc, lvScTogli, lvScEseg, lvDatiSal, lvCtCF, lvCtIndici, lvCtIndiciFile, lvCtTol, lvCtTolFile, lvCtTolIndici, lvCtTolPeso, lvCtTolTogli, lvIncaricoProfilo, lvIncaricoRuolo, lvIncaricoTutte, lvPratica, lvPraticaNuova, lvPraticaSposta, lvPraticaTogli, lvFattNuova, lvFatt, lvFattTogli, lvFattStampa, lvRegistroAttiStampa, lvQE, lvQESic, lvQENuova, lvQETogli, lvQESposta, lvQETipiche, lvQEDaMano, lvQEIvaCat, lvQEParcella, lvQEAggiornaParcella, lvQEScollega, lvQEFisso, lvQEDifferenza, lvOffNuova, lvOff, lvOffPrezzi, lvOffTogli, lvOffContratto, lvStampaRev,
  lvPpScegli, lvPpCerca, lvPpFiltro, lvPpAltre, lvPpSet, lvPpNuova, lvPpTogli, lvPpVoce, lvPpPrendi, lvPpCopia, lvPpTogliPrezzario,
  lvElRev, lvElDoppioClic, lvElFiltro, lvElCerca, lvElSet, lvElModifica, lvElNP, lvElTogli, lvElNuovo, lvElPannello,
  lvApNuova, lvAp, lvApRigaNuova, lvApRiga, lvApPreventivo, lvApVerificato, lvApRigaTogli, lvApApplica, lvApDuplica, lvApTogli, lvApAggiorna, lvApStampa, lvApFascicolo, lvMenuAnalisi,
  lvLavoriCerca, lvLavoriChiuso, lvChiuso, lvRubrica, lvInRubrica,
  lvDocumenti, lvTecnico, lvTecnicoScheda, lvChiFirma, lvCartaNuova, lvCartellaModelli, lvCrSet, lvCrRaggruppa, lvCrFase, lvCrDettaglia, lvCrRiunisci, lvCrNuova, lvCrTogli, lvCrSposta, lvCrRiportaGiorni, lvCrStampa, lvPscTip, lvPscTutto, lvPscClasse, lvPscStampa, lvCoSet, lvCoOpera, lvCoOperaNuova, lvCoOperaTogli, lvCoPrest, lvCoQ, lvCoTipiche, lvCoRigaNuova, lvCoRiga, lvCoRigaTogli, lvCo140Opera, lvCo140Prest, lvCo140Tipiche, lvCoCtuRiga, lvCoCtuRigaNuova, lvCoCtuRigaTogli, lvCoCtuSpesa, lvCoCtuSpesaNuova, lvCoCtuSpesaTogli, lvCoIstanza, lvCoQE, lvCoStampa, lvCoApri, lvCoNuova, lvCoCopia, lvCoTogli, lvCoDefinisci, lvCoRiapri, lvCoFonte, lvCoCategoria, lvCoCella, lvCoDaFile, lvCoVista, lvGruppo, lvGruppiTutti, lvElAnalisi,
  lvGioNuovo, lvGio, lvGioTogli, lvGioStampa, lvRisNuova, lvRis, lvRisTogli, lvRisStampa,
  lvEcoNuova, lvEco, lvEcoTogli, lvEcoRigaNuova, lvEcoRiga, lvEcoRigaTogli, lvEcoStampa, lvScadStampa, lvCt, lvIntervento, lvSospNuova, lvSosp, lvSospTogli, lvProrogaNuova, lvProroga, lvProrogaTogli, lvApri: (id: string) => apri(id), lvOffDaFile, lvListaDaCompilare, lvSalQta, lvSalQuota, lvMostra, lvApriDati, lvApriLavoro, lvApriEsempio, lvDato, lvImportaXpwe, lvStampa, lvAiuto,
  lvFileXpwe: fileXpwe,
  lvStampaAnalisi: () => void stampaDocumento('analisi-prezzi'),
  lvBimTogliDopo, lvBimModo, lvBimPiano, lvBimCategoria, lvBimStato, lvBimNome, lvBimMateriale, lvBimFiltriVia, lvBimPropaga, lvBimMemoria, lvBimSoloNon, lvBimCerca, lvBimApri, lvBimSpunta, lvBimNessuno, lvBimIfc, lvBimArchicad, lvBimSelezioneArchicad, lvBimAssegna, lvBimAssegnaFine, lvBimAggiorna, lvBimScriviArchicad, lvBimSalvaIfc, lvBimRiprendi, lvBimVoce, lvBimMostraInArchicad,
  lvBimRegole, lvBimRegoleImporta, lvBimRegoleEsporta, lvBimRegoleVia, lvBimRegoleInLibreria, lvBimRegoleDallaLibreria, lvBimRegolaTogli, lvBimRegolaModifica, lvBimApplicaRegole, lvBimSenzaVoce, lvBimNovita, lvBimNovitaViste,
  lvBim3d, lvBim3dFissa, lvBim3dPosto, lvBim3dDivisore, lvBim3dSposta, lvBim3dRiduci, lvBim3dApri, lvBim3dInquadra, lvBim3dVista, lvBim3dIsola, lvBim3dColori, lvBim3dTaglio, lvBim3dImmagine,
  lvColonne, lvFvCerca, lvFvUsa, lvPartenza, lvPassoMostra, lvPassoVai, lvPerVoce, lvStPrendi, lvVcInsieme, lvVcMisure, lvVcSimile,
  lvConfrontaRevisioni, lvVerificaStampa, lvRvAlterna, lvRvArea, lvRvChiudiCon, lvRvCorreggi, lvRvLivello, lvRvRiapri, lvRvSpiega, lvRvUsa, lvRvVai, lvRvVoce, lvRevisore: statoRevisore,
  lvSenzaPrezzo, lvVerificato, lvPzApri, lvPzChiudi, lvPzScheda, lvPzSoloNp, lvPzCerca, lvPzScegli, lvPzVoceDaArticolo, lvPzModificaArticolo, lvPzDaPrezzario,
  lvSeleziona, lvVoceDoppioClic, lvCambiaArticolo, lvPzSostAnnulla, lvSelTutte, lvSelNessuna, lvSelSicurezza, lvSelStruttura, lvSelSu, lvSelGiu, lvSelSposta, lvSelTogli, lvSelCopia, lvIncolla, lvSostituisci,
  lvPzApriAltro, lvPzRevAltro, lvPzQuestoLavoro, lvPzAltroVedi, lvPzVoceDaAltro, lvPzVociDaAltro, lvPzDaAltro, lvPzImportaXpwe, lvFileAltro: fileAltro, lvFilePrezzario: filePrezzario,
  /** Per i test e la console: il lavoro com'è adesso. */
  lvStato: () => ({ lavoro: L, corrente }),
})

collegaDisegno(disegna, pubblicaAlbero)
impostaStileStampaPdf(() => leggiPreferenzeStampa().stile)
// il codice del progetto: nel nome dei file salvati e nel piè delle stampe
fonteCodiceProgetto(() => L.dati.codice)
// …e, solo mentre si stampa per un'emissione di Documenti, il suo numero (FSC4_01)
let emissioneInCorso: number | null = null
fonteEmissioneProgetto(() => emissioneInCorso)
// la carta intestata dello studio su ogni stampa; per un'emissione, con codice e titolo dell'elaborato
let studioNome = ''
let elaboratoInCorso: { codice: string; titolo: string } | null = null
attivaCartaStudio(() => ({
  ...valoriModello({ l: L, dg: normalizzaDatiGenerali(L.dati), profilo: profiloDelLavoro(L), studio: studioNome || undefined }),
  ...(elaboratoInCorso ? { 'elaborato.codice': elaboratoInCorso.codice, 'elaborato.titolo': elaboratoInCorso.titolo } : {}),
}), () => profiloDelLavoro(L))

/**
 * Documenti chiede una stampa (per un'emissione o un'anteprima): il PDF (o
 * l'HTML) di una revisione, di un avanzamento o di una pagina, con la copertina
 * dell'elaborato e, in un'emissione, il suo numero dopo il codice.
 */
async function rispondiStampa(r: { id: string; revisione?: string; avanzamento?: string; tipo: string; emissione?: number; titolo: string; bozza?: boolean; elaborato?: { codice: string; titolo: string } }, a: string): Promise<void> {
  const rispondi = (x: { dati?: unknown; errore?: string }): void => sendToHub({ type: 'app:risposta', a, id: r.id, ...x })
  emissioneInCorso = r.emissione ?? null
  elaboratoInCorso = r.elaborato ?? null
  copertinaPer(r.titolo)
  try {
    if (r.tipo === 'analisi-prezzi') {
      const html = analisiPrezziHtml(L.revisioni.find((x) => x.id === r.revisione))
      rispondi(html ? { dati: { html } } : { errore: 'Il lavoro non ha analisi dei prezzi: l\'elaborato si spegne nella pagina della sua fase' })
      return
    }
    if (r.tipo === 'cronoprogramma' || r.tipo === 'psc') {
      // chiesta da una fase: con i computi di quella fase, non con gli ultimi del lavoro
      const rf = r.revisione ? L.revisioni.find((x) => x.id === r.revisione) : null
      if (r.revisione && !rf) { rispondi({ errore: 'Questa revisione non c\'è più' }); return }
      const html = r.tipo === 'psc' ? pscHtmlPerEmissione(rf) : cronoHtmlPerEmissione(rf)
      rispondi(html ? { dati: { html } } : { errore: r.tipo === 'psc' ? 'Il riepilogo per il PSC si fa dal computo' : 'Il cronoprogramma si fa dal computo' })
      return
    }
    if (r.avanzamento) {
      const av = L.avanzamenti.find((x) => x.id === r.avanzamento)
      if (!av) { rispondi({ errore: 'Questo avanzamento non c\'è più' }); return }
      const d = await documentoContabile(r.tipo, av)
      if (!d) { rispondi({ errore: 'Questa stampa non c\'è per questa tappa' }); return }
      const out = await inBozza(!!r.bozza, d.genera)
      rispondi({ dati: 'pdf' in out ? { pdf: out.pdf } : { html: out.html } })
      return
    }
    const rev = L.revisioni.find((x) => x.id === r.revisione)
    if (!rev) { rispondi({ errore: 'Questa revisione non c\'è più' }); return }
    const out = await inBozza(!!r.bozza, () => pdfRevisione(rev, r.tipo, r.titolo))
    rispondi({ dati: { pdf: out.bytes } })
  } catch (e) {
    rispondi({ errore: (e as Error).message || String(e) })
  } finally { emissioneInCorso = null; elaboratoInCorso = null; copertinaPer(null) }
}
/** Un file di Lavoro chiesto da Documenti (l'esportazione di tutti i documenti): Excel o XPWE, o niente se non c'è. */
async function rispondiFile(r: { id: string; revisione?: string; avanzamento?: string; tipo: string }, a: string): Promise<void> {
  const rispondi = (x: { dati?: unknown; errore?: string }): void => sendToHub({ type: 'app:risposta', a, id: r.id, ...x })
  try {
    const rv = r.revisione ? L.revisioni.find((x) => x.id === r.revisione) : null
    const avz = r.avanzamento ? L.avanzamenti.find((x) => x.id === r.avanzamento) : null
    if (!rv && !avz) { rispondi({ errore: 'Questa revisione o avanzamento non c\'è più' }); return }
    const f = rv ? await fileRevisione(rv, r.tipo) : await fileContabile(avz!, r.tipo)
    rispondi({ dati: f ? { nome: f.nome, file: f.dati } : {} })
  } catch (e) { rispondi({ errore: (e as Error).message || String(e) }) }
}
bindThemeShortcut(() => {
  const t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'
  document.documentElement.setAttribute('data-theme', t)
  sendToHub({ type: 'app:theme', theme: t } as never)
})
render()
pubblica()
void aggiornaPrezzari().then(() => render())
try { window.parent.postMessage({ type: 'app:ready' }, '*') } catch { /* fuori da iframe */ }
