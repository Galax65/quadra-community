/**
 * I VALORI DEI CAMPI dei modelli dello studio ({{oggetto}}, {{rup}},
 * {{tecnico.nome}}…) nel lavoro aperto: li usano i modelli di Documenti e la
 * carta intestata di ogni documento che esce da Quadra (Lavoro compreso).
 *
 * PURO: niente DOM, niente file.
 */
import { eur, pctEsatta } from '../format'
import { CAMPI_MODELLO } from './modelli'
import { type Lavoro, type Revisione, contratto, datiContabilita, importiContratto, importiRevisione, quadroDi, riepilogoPsc, stimaDi, tempiLavoro } from '../lavoro'
import { type ProfiloTecnico, firmaDi } from './profilo'
import { codiceConEmissione, emissioneProgetto } from '../codice-progetto'
import { type DatiGenerali, elencoNomi, intestatari } from '../dati-generali'

/** Quello che serve per compilare i campi: il lavoro, i suoi dati generali, chi scrive. */
export interface FonteValori { l: Lavoro | null; dg: DatiGenerali; profilo: ProfiloTecnico; studio?: string }

export const oggiIt = (): string => new Date().toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' })

/** I valori dei campi nel lavoro aperto (vuoti quelli che non sa). */
/** `revisione`: il computo della fase dell'elaborato, da cui vengono costi della sicurezza e uomini-giorno. */
export function valoriModello(c: FonteValori, revisione?: Revisione | null): Record<string, string> {
  const dg = c.dg
  const ct = c.l ? datiContabilita(c.l) : null
  const p = c.profilo
  const ctr = c.l ? contratto(c.l) : null
  const ultimo = c.l ? [...c.l.revisioni].filter((r) => r.tipo === 'computo').sort((a, b) => a.ordine - b.ordine).pop() : null
  const qe = quadroDi(c.l, (ctr ?? ultimo)?.qe ? ctr ?? ultimo : null)
  // senza computo: la stima scritta a mano
  const st = ultimo || ctr ? null : stimaDi(c.l)
  const importo = ctr ? importiContratto(ctr).contrattuale : ultimo ? importiRevisione(ultimo).totale : st && st.lavori + st.sicurezza ? st.lavori + st.sicurezza : null
  // il riepilogo per il PSC: costi della sicurezza dalle voci del computo, uomini-giorno e durata dal cronoprogramma
  let psc: ReturnType<typeof riepilogoPsc> = null
  try { psc = c.l ? riepilogoPsc(c.l, revisione) : null } catch { psc = null }
  const durata = ct?.giorniUtili || psc?.crono.giorniNaturali || null
  const t = c.l ? tempiLavoro(c.l) : null, sosp = ct?.sospensioni.at(-1), prg = ct?.proroghe.at(-1)
  const ic = ctr ? importiContratto(ctr) : null, n = (x: number | null | undefined): string => (x ? String(x) : '')
  return {
    // un campo che qui non si sa resta vuoto (perizia e conto finale li aggiunge Documenti)
    ...Object.fromEntries(CAMPI_MODELLO.map((x) => [x.chiave, ''])),
    committenteCF: ct?.committenteCF ?? '', ufficioRup: ct?.ufficioRup ?? '', segretarioRogante: ct?.segretarioRogante ?? '',
    impresaCF: ct?.impresaCF ?? '', rappresentante: ct?.rappresentante ?? '', rappresentanteQualita: ct?.rappresentanteQualita ?? '', rappresentanteNascita: ct?.rappresentanteNascita ?? '',
    inps: ct?.inps ?? '', inail: ct?.inail ?? '', cassaEdile: ct?.cassaEdile ?? '', cciaa: ct?.cciaa ?? '', rea: ct?.rea ?? '',
    approvazioneProgetto: ct?.approvazioneProgetto ?? '', aggiudicazione: ct?.aggiudicazione ?? '', 'contratto.numero': ct?.numeroContratto ?? '', 'contratto.registrazione': ct?.registrazione ?? '',
    ...(ic ? { 'contratto.base': eur(ic.baseAsta), 'contratto.ribasso': ic.ribassoPct ?? ic.ribassoRisultante ? pctEsatta((ic.ribassoPct ?? ic.ribassoRisultante)!) : '', 'contratto.lavori': eur(ic.contrattuale - ic.sicurezza), 'contratto.sicurezza': eur(ic.sicurezza), 'contratto.importo': eur(ic.contrattuale) } : {}),
    'contratto.penale': ct?.penalePerMille ? `${String(ct.penalePerMille).replace('.', ',')}‰` : '',
    'data.inizio': ct?.dataInizioLavori ?? '', 'data.termine': t?.termineContrattuale ?? '', 'data.termineVigente': t?.termineVigente ?? '', 'data.ultimazione': ct?.dataUltimazione ?? '',
    'consegna.tipo': !ct?.dataConsegna ? '' : ct.consegnaMod === 'urgenza' ? 'in via d\'urgenza' : ct.consegnaMod === 'parziale' ? 'parziale' : 'di tutti i lavori',
    'consegna.lavorazioniUrgenti': ct?.lavorazioniUrgenti ?? '', 'consegna.areeConsegnate': ct?.areeConsegnate ?? '', 'consegna.areeNonDisponibili': ct?.areeNonDisponibili ?? '', 'consegna.pos': ct?.posVerificatoIl ?? '',
    'sospensione.data': sosp?.dal ?? '', 'sospensione.causa': sosp?.motivo ?? '', 'sospensione.statoLavori': sosp?.statoLavori ?? '', 'sospensione.ripresa': sosp?.al ?? '', 'sospensione.giorni': n(t?.giorniSospensione),
    'proroga.data': prg?.data ?? '', 'proroga.giorni': n(prg?.giorni), 'proroga.motivo': prg?.motivo ?? '', 'proroga.atto': prg?.atto ?? '', 'proroga.istanza': prg?.dataIstanza ?? '', 'proroga.giorniRichiesti': n(prg?.giorniRichiesti),
    'qe.lavori': qe ? eur(qe.a) : '', 'qe.somme': qe ? eur(qe.b) : '',
    codice: codiceConEmissione(dg.codice, emissioneProgetto()), oggetto: dg.oggetto, comune: dg.comune, provincia: dg.provincia, cup: dg.cup, cig: dg.cig,
    importo: importo ? eur(importo) : '',
    'computo.lavori': psc ? eur(psc.importoLavori) : st?.lavori ? eur(st.lavori) : '', 'computo.sicurezza': psc ? eur(psc.costi.totale) : st?.sicurezza ? eur(st.sicurezza) : '',
    'qe.totale': qe ? eur(qe.totale) : '', 'data.stipula': ct?.dataStipula ?? '', 'data.consegna': ct?.dataConsegna ?? '',
    durata: durata ? `${durata} giorni naturali e consecutivi` : '',
    'psc.uominiGiorno': psc && !psc.altraFase ? String(psc.ug.adottata) : '', 'psc.notifica': psc && !psc.altraFase ? `${psc.ug.notifica.serve ? 'serve' : 'non serve'}: ${psc.ug.notifica.perche}` : '',
    committente: dg.committente, intestatari: elencoNomi(intestatari(dg)), indirizzoCommittente: dg.indirizzoCommittente, pecCommittente: ct?.pecCommittente ?? '',
    rup: dg.rup, progettista: dg.progettista, direttoreLavori: dg.direttoreLavori, cse: dg.cse,
    impresa: dg.impresa, impresaSede: ct?.impresaSede ?? '', impresaPec: ct?.impresaPec ?? '', direttoreCantiere: ct?.direttoreCantiere ?? '',
    'tecnico.firma': firmaDi(p) || '', 'tecnico.nome': p.nome ?? '', 'tecnico.titolo': p.titolo ?? '',
    'tecnico.codiceFiscale': p.codiceFiscale ?? '', 'tecnico.partitaIva': p.partitaIva ?? '',
    'tecnico.ordine': p.ordine ?? '', 'tecnico.iscrizione': p.iscrizione ?? '',
    'tecnico.telefono': p.telefono ?? '', 'tecnico.email': p.email ?? '', 'tecnico.pec': p.pec ?? '',
    'studio.nome': c.studio && c.studio !== p.studio ? c.studio : '', 'studio.indirizzo': p.studio ?? '',
    oggi: oggiIt(),
    // la carta intestata: li riempie chi scrive l'elaborato (emissione, Word)
    contenuto: '', 'elaborato.codice': '', 'elaborato.titolo': '', 'elaborato.data': '', fase: '',
  }
}
