/**
 * IL LAVORO NEL MOTORE DELLA CONTABILITÀ — per le stampe della tappa 6.
 *
 * Le stampe contabili (libretto, registro, sommario, SAL, certificato di
 * pagamento, stato finale, conto finale, quadro comparativo) le sa già fare il
 * motore della Contabilità (src/tools/contabilita/engine), con le sue regole:
 * ritenuta 0,5%, anticipazione e suo recupero, IVA, arrotondamento del
 * certificato, perizie che valgono dal loro SAL. Qui il lavoro si traduce nei
 * suoi dati, senza inventare niente:
 *
 *  - le PARTITE sono le voci del contratto (quantità e misure di contratto),
 *    più i nuovi prezzi delle perizie, che compaiono dal SAL della perizia;
 *  - ogni PERIZIA dà le nuove quantità di tutte le sue voci (zero per quelle
 *    tolte), valide dal primo SAL che ne legge i prezzi;
 *  - i SAL (e il SAL finale) portano le misure a tutto il SAL, voce per voce;
 *  - il RIBASSO: quello del contratto, sui lavori; un NP «non soggetto» è una
 *    partita non ribassata; coi prezzi offerti il prezzo della partita è già
 *    quello di contratto, e un NP «soggetto» entra al prezzo ribassato.
 *  - gli oneri della sicurezza sono VOCI (partite di sicurezza), non un
 *    importo a forfait: oneriSicurezza resta zero, per non contarli due volte.
 */
import type { Appalto, Partita, Perizia, Sal, RigaSal, ListaEconomia, Verbale, Riserva, RigaGiornale, Consegna } from '../contabilita/engine/types'
import {
  contratto, datiContabilita, attiDi, verbaliDi, tempiLavoro, importiContratto, importiRevisione, diSicurezza, prezzoVoce, quantitaVoce, ribassoArticolo, sigla, qeRevisione, contestoQE,
  type Articolo, type Lavoro, type Revisione, type Voce,
  misurePerStampa,
} from '../../shared/lavoro'
import { sommaMisurazioni } from '../../shared/compositore/misurazioni'
import { importoQta } from '../../shared/importo'
import { comuneBreve, elencoNomi, intestatari, provinciaBreve } from '../../shared/dati-generali'
import { calcolaQE, normalizzaQE } from '../../shared/quadro-economico'
import { indiciDeiSal, indiceBaseDi } from '../../shared/lavoro/indici-revisione'
import { descrizioneTol, fonteIndici } from '../../shared/lavoro/tol'
import type { QuadriPerizia } from '../contabilita/engine/perizia-atto'

export interface ContabilitaMotore {
  appalto: Appalto
  partite: Partita[]
  sals: Sal[]
  perizie: Perizia[]
  /** Gli atti del cantiere, nella forma del motore. */
  liste: ListaEconomia[]
  verbali: Verbale[]
  riserve: Riserva[]
  giornale: RigaGiornale[]
  consegne: Consegna[]
}

const r2 = (n: number): number => Math.round(n * 100) / 100

function partitaDi(r: Revisione, c: Revisione, v: Voce, a: Articolo, introdottaSal?: number): Partita {
  const offerte = !!c.contratto?.prezziOfferti
  // coi prezzi offerti un NP «soggetto» entra al prezzo ribassato del ribasso risultante
  const rib = ribassoArticolo(c, r, a, v)
  const prezzo = offerte && rib ? r2(prezzoVoce(r, v, a) * (1 - rib / 100)) : prezzoVoce(r, v, a)
  const sic = diSicurezza(v, a)
  const qty = quantitaVoce(v)
  return {
    id: v.id,
    modalita: v.corpo ? 'corpo' : 'misura',
    codice: a.codice,
    descrizione: a.descrizione,
    ...(a.estesa ? { declaratoria: a.estesa } : {}),
    um: a.um,
    ...(v.categoria ? { categoria: v.categoria } : {}),
    ...(v.wbs ? { wbs: v.wbs } : {}),
    ...(sic ? { sicurezza: true } : {}),
    // col ribasso unico, la partita che il ribasso non tocca
    ...(!offerte && !sic && rib === 0 && (c.contratto?.ribassoPct ?? 0) > 0 ? { nonRibassata: true } : {}),
    ...(v.corpo
      ? { importoContrattuale: r2(qty * prezzo), ...(v.sottoComputo?.length ? { sottoComputo: v.sottoComputo.map((x) => ({ ...x })) } : {}) }
      : { prezzoUnitario: prezzo, prezzoContratto: prezzo, qtyProgetto: qty, ...(v.misure.length ? { misurazioniProgetto: misurePerStampa(r, v.misure) } : {}) }),
    ...(offerte && a.prezzo != null ? { prezzoBase: a.prezzo } : {}),
    ...(introdottaSal && introdottaSal > 1 ? { introdottaSal } : {}),
  }
}

/** Il lavoro tradotto nei dati del motore della Contabilità. */
export function contabilitaMotore(l: Lavoro): ContabilitaMotore | null {
  const c = contratto(l)
  if (!c) return null
  const d = l.dati
  const dc = datiContabilita(l)
  const ic = importiContratto(c)
  const ordinati = [...l.avanzamenti].filter((a) => a.tipo !== 'cre').sort((x, y) => x.ordine - y.ordine)
  // la revisione dei prezzi: l'ISpx di ogni SAL (scritto, o dalla tabella degli indici)
  const ispx = indiciDeiSal(l.avanzamenti, fonteIndici(dc).indiciMensili, dc.dataConsegna)
  const cre = l.avanzamenti.find((a) => a.tipo === 'cre')
  const ultimoN = ordinati.length ? ordinati[ordinati.length - 1].n : 0

  // le partite del contratto
  const artC = new Map(c.articoli.map((a) => [a.id, a]))
  const partite: Partita[] = c.voci.filter((v) => artC.has(v.articolo)).map((v) => partitaDi(c, c, v, artC.get(v.articolo)!))
  const presenti = new Set(partite.map((p) => p.id))

  // le perizie: nuove quantità e NP, dal primo SAL che ne legge i prezzi
  const perizie: Perizia[] = []
  const revPerizie = l.revisioni.filter((r) => r.tipo === 'perizia').sort((x, y) => x.ordine - y.ordine)
  let vigenti = new Set(c.voci.map((v) => v.id))
  revPerizie.forEach((p, i) => {
    const primo = ordinati.find((a) => a.leggeDa === p.id)
    const dalSal = primo ? primo.n : ultimoN + 1
    const art = new Map(p.articoli.map((a) => [a.id, a]))
    for (const v of p.voci) {
      if (presenti.has(v.id) || !art.has(v.articolo)) continue
      // il NP entra come partita dal SAL della perizia, senza quantità di contratto,
      // con la sua scheda (numero, iter, derivazione): la leggono verbale ed elenco NP
      const a = art.get(v.articolo)!
      const numNp = Number(/^NP[.\s-]?(\d+)/i.exec(a.codice.trim())?.[1]) || partite.filter((x) => x.np).length + 1
      const rib = ribassoArticolo(c, p, a, v)
      partite.push({
        ...partitaDi(p, c, v, a, dalSal), qtyProgetto: null,
        np: {
          numero: numNp, stato: p.stato === 'chiusa' ? 'approvato' : 'concordato', periziaN: i + 1,
          origine: a.origine === 'analisi' ? 'analisi' : a.codiceOrig ? 'assimilazione' : 'prezzario',
          ...(a.codiceOrig ? { base: { codice: a.codiceOrig, prezzo: a.prezzo } } : {}),
          ...(rib ? { ribassoPct: rib } : {}),
        },
      })
      presenti.add(v.id)
    }
    const qui = new Set(p.voci.map((v) => v.id))
    perizie.push({
      numero: i + 1, data: p.data, oggetto: p.nome || `Perizia di variante ${sigla(p.numero)}`, dalSal,
      approvata: p.stato === 'chiusa', ...(p.chiusaIl ? { dataApprovazione: p.chiusaIl } : {}),
      ...(p.motivazione ? { motivazione: p.motivazione } : {}), ...(p.attoApprovazione ? { attoApprovazione: p.attoApprovazione } : {}),
      voci: [
        ...p.voci.map((v) => (v.corpo
          ? { partitaId: v.id, importo: r2(quantitaVoce(v) * prezzoVoce(p, v, art.get(v.articolo)!)) }
          : { partitaId: v.id, qty: quantitaVoce(v), ...(v.misure.length ? { misurazioni: misurePerStampa(p, v.misure) } : {}) })),
        // le voci che la perizia toglie: quantità zero
        ...[...vigenti].filter((id) => !qui.has(id)).map((id) => ({ partitaId: id, qty: 0 })),
      ],
    })
    vigenti = qui
  })

  // i SAL e il SAL finale: misure a tutto il SAL
  const sals: Sal[] = ordinati.map((a) => ({
    numero: a.n, data: a.data,
    righe: a.righe.filter((x) => presenti.has(x.voce)).map((x): RigaSal => ({
      partitaId: x.voce,
      ...(x.quotaPct != null ? { quotaPct: x.quotaPct } : {}),
      ...(x.sotto?.length ? { sotto: x.sotto.map((y) => ({ voceId: y.voceId, ...(y.misure?.length ? { misurazioni: y.misure } : { quantitaProgressiva: y.quantita ?? null }) })) } : {}),
      ...(x.misure.length ? { misurazioni: x.misure, quantitaProgressiva: sommaMisurazioni(x.misure) } : x.quantita != null ? { quantitaProgressiva: x.quantita } : {}),
    })),
    ...(a.stato === 'emesso' ? { firmato: true, ...(a.emessoIl ? { dataFirma: a.emessoIl } : {}) } : {}),
    ...(a.detrazioni ? { detrazioni: a.detrazioni } : {}), ...(a.note ? { note: a.note } : {}),
    ...(a.tipo === 'salFinale' ? { finale: true } : {}),
    // il certificato di pagamento porta la data di EMISSIONE del SAL
    ...(a.stato === 'emesso' && a.emessoIl && a.tipo !== 'salFinale' ? { dataCertificato: a.emessoIl } : {}),
    ...(ispx[a.id] ? { indiceRevisione: ispx[a.id]!.valore } : {}),
    ...(a.impronta ? { impronta: a.impronta, improntaAlgo: 'SHA-256', ...(a.improntaTs ? { improntaTs: a.improntaTs } : {}) } : {}),
  }))

  // dai dati del progetto: le somme a disposizione dal quadro economico (l'ultimo fino al contratto),
  // la manodopera dall'incidenza scritta negli articoli del contratto. Se mancano, gli atti lo dicono.
  const revQe = [...l.revisioni].filter((r) => r.tipo !== 'perizia' && r.qe && r.ordine <= c.ordine).sort((a, b) => b.ordine - a.ordine)[0]
  const sommeADisposizione = revQe ? qeRevisione(l, revQe).b : null
  let mdo = 0, conMdo = false
  for (const v of c.voci) {
    const a = artC.get(v.articolo)
    if (a?.incMdo != null) { conMdo = true; mdo += importoQta(quantitaVoce(v), prezzoVoce(c, v, a), a.um) * a.incMdo / 100 }
  }
  const pubblico = !dc.privato
  const appalto: Appalto = {
    oggetto: String(d.oggetto || ''),
    // CUP, CIG e RUP esistono solo nell'opera pubblica: nel privato non vanno negli atti anche se scritti prima
    ...(d.cup && pubblico ? { cup: d.cup } : {}), ...(d.cig && pubblico ? { cig: d.cig } : {}),
    ...(sommeADisposizione ? { sommeADisposizione } : {}),
    ...(conMdo ? { importoManodopera: Math.round(mdo * 100) / 100 } : {}),
    // nel privato gli intestatari possono essere più d'uno: «Mario Rossi e Anna Bianchi»
    ente: { denominazione: pubblico ? String(d.committente || '') : elencoNomi(intestatari({ committente: String(d.committente || ''), altriIntestatari: String(d.altriIntestatari || '') })), ...(d.indirizzoCommittente ? { indirizzo: d.indirizzoCommittente } : {}) },
    impresa: {
      denominazione: String(d.impresa || ''),
      ...(dc.impresaSede ? { indirizzo: dc.impresaSede } : {}), ...(dc.impresaCF ? { codiceFiscale: dc.impresaCF } : {}),
      ...(dc.rappresentante ? { rappresentante: dc.rappresentante } : {}),
      ...(dc.rappresentanteQualita ? { qualitaRappresentante: dc.rappresentanteQualita } : {}),
      ...(dc.rappresentanteNascita ? { nascitaRappresentante: dc.rappresentanteNascita } : {}),
    },
    ...(d.rup && pubblico ? { rup: d.rup } : {}), ...(d.direttoreLavori ? { direttoreLavori: d.direttoreLavori } : {}),
    ...(dc.ufficioRup && pubblico ? { ufficioRup: dc.ufficioRup } : {}),
    ...(dc.approvazioneProgetto ? { approvazioneProgetto: dc.approvazioneProgetto } : {}),
    ...(dc.aggiudicazione ? { aggiudicazione: dc.aggiudicazione } : {}),
    ...(dc.dataInizioLavori ? { dataInizio: dc.dataInizioLavori } : {}),
    ...(dc.giorniCompletamento ? { giorniCompletamento: dc.giorniCompletamento } : {}),
    ...(dc.infortuni || dc.occupazioniDanni || dc.cessioniCredito || dc.avvisiCreditori ? { dichiarazioni: {
      ...(dc.infortuni ? { infortuni: dc.infortuni } : {}), ...(dc.occupazioniDanni ? { occupazioniDanni: dc.occupazioniDanni } : {}),
      ...(dc.cessioniCredito ? { cessioniCredito: dc.cessioniCredito } : {}), ...(dc.avvisiCreditori ? { avvisiCreditori: dc.avvisiCreditori } : {}),
    } } : {}),
    ...(d.comune ? { comune: comuneBreve(d.comune) } : {}), ...(d.provincia ? { provincia: provinciaBreve(d.provincia) } : {}),
    ...(d.progettista ? { progettista: d.progettista } : {}), ...(d.cse ? { cse: d.cse } : {}),
    ...(d.prezzario ? { prezzario: d.prezzario } : {}),
    baseAsta: ic.baseAsta,
    ...(c.contratto?.prezziOfferti ? { prezziUnitari: true, ribassoPct: null } : { ribassoPct: c.contratto?.ribassoPct ?? 0 }),
    oneriSicurezza: 0,
    ...(dc.ivaPct != null ? { ivaPct: dc.ivaPct } : {}),
    ...(dc.dataStipula ? { dataStipula: dc.dataStipula } : {}),
    ...(dc.numeroContratto ? { numeroContratto: dc.numeroContratto } : {}),
    ...(dc.registrazione ? { registrazione: { luogo: dc.registrazione } } : {}),
    ...(dc.dataConsegna ? { dataConsegna: dc.dataConsegna } : {}),
    ...(dc.giorniUtili ? { giorniUtili: dc.giorniUtili } : {}),
    // il termine è quello della pagina del contratto (tempiLavoro): un calcolo solo, per pagina e atti
    ...(tempiLavoro(l).termineContrattuale ? { dataUltimazionePrevista: tempiLavoro(l).termineContrattuale } : {}),
    ...(dc.importoOfferta != null && !c.contratto?.prezziOfferti ? { importoOfferta: dc.importoOfferta } : {}),
    ...(dc.penalePerMille != null ? { penalePerMille: dc.penalePerMille } : {}),
    ...(dc.anticipazionePct != null ? { anticipazionePct: dc.anticipazionePct } : {}),
    ...(dc.arrotondamentoCertificato ? { arrotondamentoCertificato: dc.arrotondamentoCertificato } : {}),
    ...(dc.articoloCapitolato ? { articoloCapitolato: dc.articoloCapitolato } : {}),
    ...(dc.revisioneAttiva ? { revisione: { attiva: true, indiceBase: indiceBaseDi(fonteIndici(dc))?.valore ?? null, ...(dc.indiceDescrizione || dc.tol?.length ? { descrizioneIndice: dc.indiceDescrizione || descrizioneTol(dc.tol!) } : {}) } } : {}),
    ...(dc.contoFinale ? { contoFinale: { ...dc.contoFinale } } : {}),
    ...(dc.durcRegolare != null || dc.durcData ? { durc: { regolare: !!dc.durcRegolare, ...(dc.durcData ? { data: dc.durcData } : {}) } } : {}),
    ...(dc.semplificata ? { contabilitaSemplificata: true } : {}),
    ...(dc.accordoQuadro ? { accordoQuadro: { importoMassimo: dc.accordoQuadro.importoMassimo, applicativi: dc.accordoQuadro.applicativi.map((x) => ({ ...x })) } } : {}),
    // il CRE del lavoro è il collaudo dell'appalto: senza la sua approvazione la ritenuta non si svincola
    ...(cre ? { collaudo: { tipo: 'cre' as const, data: cre.data, ...(cre.stato === 'emesso' && cre.emessoIl ? { dataApprovazione: cre.emessoIl } : {}) } } : {}),
    perizie,
    modalita: partite.some((p) => p.modalita === 'corpo') ? (partite.some((p) => p.modalita === 'misura') ? 'misto' : 'corpo') : 'misura',
    tipologia: 'lavori',
    ...(dc.privato ? { privato: true } : {}),
    ...(dc.ritenutaPct != null ? { ritenutaPct: dc.ritenutaPct } : {}),
  }
  const atti = attiDi(l)
  const liste: ListaEconomia[] = atti.economie.map((x) => ({
    id: x.id, numero: x.numero, data: x.data, ...(x.salNumero != null ? { salNumero: x.salNumero } : {}), ...(x.ordineRef ? { ordineRef: x.ordineRef } : {}),
    operai: x.operai, mezzi: x.mezzi, provviste: x.provviste, ...(x.note ? { note: x.note } : {}),
  }))
  const verbali: Verbale[] = verbaliDi(l).map((v) => ({
    id: v.id, tipo: v.tipo, ...(v.data ? { data: v.data } : {}), ...(v.numero != null ? { numero: v.numero } : {}),
    ...(v.oggetto ? { oggetto: v.oggetto } : {}), ...(v.testo ? { testo: v.testo } : {}), ...(v.motivo ? { motivo: v.motivo } : {}),
    ...(v.giorniProroga != null ? { giorniProroga: v.giorniProroga } : {}),
    ...(v.atto ? { atto: v.atto } : {}), ...(v.parziale ? { parziale: true } : {}),
    ...(v.lavorazioniSospese ? { lavorazioniSospese: v.lavorazioniSospese } : {}),
    ...(v.statoLavori ? { statoLavori: v.statoLavori } : {}), ...(v.cautele ? { cautele: v.cautele } : {}),
  }))
  const riserve: Riserva[] = atti.riserve.map(({ id: _id, ...r }) => r)
  const giornale: RigaGiornale[] = atti.giornale.map(({ id: _id, ...g }) => g)
  const consegne: Consegna[] = atti.consegne.map((c) => ({ ...c }))
  return { appalto, partite, sals, perizie, liste, verbali, riserve, giornale, consegne }
}


/**
 * I quadri economici per la relazione di perizia, se il lavoro li ha: quello del
 * progetto (l'ultimo computo con le somme a disposizione) e quello della perizia,
 * con i lavori al netto del ribasso come nell'atto. Puro: lo usano Lavoro e Documenti.
 */
export function quadriPeriziaDi(l: Lavoro, r: Revisione): QuadriPerizia {
  const prog = [...l.revisioni].filter((x) => x.tipo !== 'perizia' && x.ordine < r.ordine && x.qe).sort((a, b) => b.ordine - a.ordine)[0]
  const out: QuadriPerizia = {}
  if (prog) out.progetto = qeRevisione(l, prog)
  if (r.qe) {
    const imp = importiRevisione(r)
    const rib = r.contratto?.prezziOfferti ? 0 : (r.contratto?.ribassoPct ?? l.revisioni.find((x) => x.tipo === 'contratto')?.contratto?.ribassoPct ?? 0)
    const netto = Math.round(imp.lavori * (1 - rib / 100) * 100) / 100
    // le categorie seguono i lavori al netto del ribasso, come A
    out.perizia = calcolaQE(normalizzaQE(r.qe), netto + imp.sicurezza, imp.sicurezza, contestoQE(l, r, imp.totale ? (netto + imp.sicurezza) / imp.totale : 1))
    if (rib) out.periziaRibasso = { pct: rib, lordo: imp.lavori }
  }
  return out
}
