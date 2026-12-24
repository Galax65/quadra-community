/**
 * COMANDI — le PROPOSTE dell'assistente IA (src/shared/lavoro/proposte.ts).
 *
 * Un pacchetto arriva dall'hub (hub:richiesta «proposte», da un assistente collegato
 * col server MCP). Prima di metterlo nel lavoro si cerca ogni codice — delle voci e
 * delle righe d'analisi — nei prezzari del lavoro, anche in quelli importati a mano
 * che il server non vede: così la striscia sopra la griglia mostra già descrizione,
 * unità e prezzo UFFICIALI, cioè quello che entrerà davvero nel computo.
 *
 * Un pacchetto è un GRUPPO: la voce con la sua analisi, le misure prese dalle tavole e
 * i testi per i documenti. Si rivede insieme, si accetta o si scarta insieme. Niente
 * entra nel lavoro da solo.
 */
import { leggiNumeroTesto } from '../../shared/campo-numero'
import {
  DOCUMENTI_SPECIFICA, type PacchettoProposte, type PropostaCampo, type PropostaRigaQE,
  accettaCampoProposta, accettaRigheQEProposta, campoLavoro, testoValoreCampo, togliCampoProposta, togliRigaQEProposta, valoreCampo, type PropostaAnalisi, type PropostaTesto, type PropostaVoce, type Revisione, type RigaPerProposta,
  accettaAnalisiProposta, accettaProposta, accettaTestoProposta, aggiungiPacchetto, analisiDaProposta, analisiDiProposta, analisiSole,
  correggiProposta, fonteProposta, fonteRiga, misureTavolaMancanti, proposteDi, quantitaProposta, sigla, testiDi, testiSoli,
  togliAnalisiProposta, togliProposta, togliTestoProposta, trovaMisuraTavola,
  type Avanzamento, type PropostaAtto, type PropostaMisuraSal, type PropostaModifica,
  accettaAtto, accettaCantiere, accettaMisuraSal, accettaModifica, descriviAtto, descriviMisuraSal, descriviModifica,
  applicaAtto, erroreAtto, erroreMisuraSal, erroreModifica, type PacchettoProposte as Pk,
  accettaArticolo, accettaCrono, accettaTuttoCrono, descriviArticolo, descriviCrono, erroreArticolo, erroreCrono, applicaCrono, type PropostaArticolo, type PropostaCrono,
  accettaModificaAnalisi, confrontaAnalisi, correggiCodiceProposta, erroreModificaAnalisi, revisione, type PropostaModificaAnalisi,
  accettaCompleta, descriviCompleta, erroreCompleta, type PropostaCompleta, accettaPratica, descriviPratica, errorePratica,
  accettaGiorno, accettaLista, accettaRiserva, applicaRiserva, type PropostaRiserva, descriviGiorno, descriviLista, descriviRiserva, erroreGiorno, erroreLista, erroreRiserva, contaRegistri, revisioneDelleModifiche, togliDalPacchetto,
  segnaEsiti, numeriVoci, postoProposta, type Lavoro, accettaSopra, effettoProposte, importiProposte, pacchettiInConflitto, type Scarto,
} from '../../shared/lavoro'
import { elementiMancanti } from '../../shared/lavoro/proposte'
import { metodo } from '../../shared/bim/modello'
import { REGISTRO_LAVORO } from '../../shared/revisore/regole-lavoro'
import { applicaRichiesta } from '../../shared/lavoro/richieste'
import { testoValore } from '../../shared/tavole/tavole'
import { fonteDellaRiga } from '../../shared/compositore/analisi-prezzi'
import { caricaPrezzario, prezzariDisponibili } from '../../shared/prezzari/carica'
import { cercaCodici, ordinePrezzari } from '../../shared/prezzari/cerca-codici'
import { ultimoPrezzario } from '../../shared/prezzari/archivio'
import { apri } from './main'
import { eur, fmt } from './schermata'
import { L, aggiorna, corrente, esc, toast, vista } from './stato'
import { CON_DOCUMENTI } from './ponte-documenti'

interface ConCodice { codice?: string; prezzario?: string; trovata?: RigaPerProposta | null }

/**
 * Cerca i codici proposti nei prezzari: quello che la proposta indica, poi quelli del lavoro,
 * poi tutti gli altri che il programma ha (importati e installati), come cercaCodici per il BIM.
 * Scrive in ognuno la riga trovata col suo prezzario; null = non c'è da nessuna parte.
 */
async function trovaNeiPrezzari(xx: ConCodice[]): Promise<void> {
  const daCercare = xx.filter((x) => x.codice?.trim())
  if (!daCercare.length) return
  const tutti = ordinePrezzari(await prezzariDisponibili(), L.prezzari.map((x) => x.id), ultimoPrezzario() ? `arc:${ultimoPrezzario()}` : null)
  const k = (c: string): string => c.trim().toUpperCase()
  // si raggruppa per prezzario indicato: ogni gruppo cerca prima lì
  const gruppi = new Map<string, ConCodice[]>()
  for (const x of daCercare) {
    const id = tutti.find((p) => p.id === x.prezzario || p.id === `pkg:${x.prezzario}` || p.id === `arc:${x.prezzario}`)?.id ?? ''
    gruppi.set(id, [...(gruppi.get(id) ?? []), x])
  }
  for (const [id, gruppo] of gruppi) {
    const trovati = await cercaCodici([...new Set(gruppo.map((x) => k(x.codice!)))], [...tutti.filter((p) => p.id === id), ...tutti.filter((p) => p.id !== id)], caricaPrezzario)
    for (const x of gruppo) {
      const t = trovati.get(k(x.codice!))
      if (!t) { x.trovata = null; continue }
      const { riga: r, prezzario: p } = t
      x.prezzario = p.id
      x.trovata = {
        codice: r.codice, desc_short: r.desc_short, declaratoria: r.declaratoria, um: r.um, prezzo: r.senzaPrezzo ? null : r.prezzo, ...(r.ru ? { ru: r.ru } : {}),
        da: { id: p.id, nome: p.nome, ...(p.regione ? { regione: p.regione } : {}), ...(p.anno ? { anno: p.anno } : {}) },
      }
    }
  }
}

/** Gli articoli da riportare al prezzario: vale solo la riga del prezzario che ha detto il controllo, non quella di un altro. */
async function trovaRiporti(xx: PropostaArticolo[], r: Revisione | null): Promise<void> {
  const nudo = (id?: string): string => (id ?? '').replace(/^(pkg|arc):/, '')
  const cercati = xx.filter((x) => x.riporta).map((x) => ({ x, k: { codice: r?.articoli.find((a) => a.id === x.articolo)?.codice, prezzario: x.prezzario } as ConCodice }))
  await trovaNeiPrezzari(cercati.map((c) => c.k))
  for (const { x, k } of cercati) x.trovata = k.trovata && x.prezzario && nudo(k.trovata.da?.id) === nudo(x.prezzario) ? k.trovata : null
}

/** Quello che si rivede sopra il computo: voci, analisi, testi, dati, QE e le modifiche alle voci. */
const conta = (p: PacchettoProposte): number => p.voci.length + analisiSole(p).length + testiSoli(p).length + (p.campi?.length ?? 0) + (p.qe?.length ?? 0) + (p.modifiche?.length ?? 0) + (p.articoli?.length ?? 0) + (p.analisiModifiche?.length ?? 0)
/** Un pacchetto che propone solo dati del lavoro: si rivede nella pagina dei dati. */
const soloCampi = (p: PacchettoProposte): boolean => !!p.campi?.length && !p.voci.length && !p.analisi?.length && !p.testi?.length && !p.qe?.length && !p.modifiche?.length && !p.articoli?.length && !p.analisiModifiche?.length

/** Un pacchetto arrivato: si cercano i codici, poi entra nel lavoro e si apre la revisione a cui va. */
export async function riceviProposte(p: PacchettoProposte): Promise<void> {
  if ((L.proposte ?? []).some((x) => x.id === p.id)) return
  const r = p.revisione ? L.revisioni.find((x) => x.id === p.revisione) : null
  const rm = p.modifiche?.length || p.articoli?.length ? revisioneDelleModifiche(L, p) : null
  const elenco = new Set((r ?? rm)?.articoli.map((a) => a.codice.trim().toLowerCase()) ?? [])
  const tutte: ConCodice[] = [...p.voci, ...(p.modifiche ?? []), ...(p.analisi ?? []).flatMap((a) => a.righe), ...(p.analisiModifiche ?? []).flatMap((a) => a.righe ?? [])]
  await trovaNeiPrezzari(tutte.filter((x) => x.codice && !elenco.has(x.codice.trim().toLowerCase())))
  await trovaRiporti(p.articoli ?? [], rm)
  if (!aggiorna((l) => aggiungiPacchetto(l, p))) return
  // dove si rivede: il primo posto si apre, gli altri si dicono
  const n = conta(p) + (p.misureSal?.length ?? 0) + (p.atti?.length ?? 0) + (p.completa?.length ?? 0) + (p.pratiche?.length ?? 0) + contaRegistri(p) + (p.crono?.length ?? 0)
  const posti: [string, () => void][] = []
  if (soloCampi(p) || (p.pratiche?.length && !conta(p))) posti.push(['nei dati del lavoro', () => { if (corrente !== '§dati') apri('dati') }])
  else if (conta(p)) posti.push(['sopra il computo', () => { const qui = r ?? rm ?? revAperta() ?? L.revisioni.at(-1); if (qui && corrente !== qui.id) apri(qui.id) }])
  if (p.misureSal?.length) posti.push(['sopra il SAL', () => { if (corrente !== p.misureSal![0]!.avanzamento) apri(p.misureSal![0]!.avanzamento) }])
  if (p.pratiche?.length && conta(p) && !soloCampi(p)) posti.push(['nei dati del lavoro (le pratiche)', () => { if (corrente !== '§dati') apri('dati') }])
  if (p.atti?.length || p.completa?.length) posti.push(['in Contabilità', () => { if (corrente !== '§contabilita') apri('contabilita') }])
  if (p.crono?.length) posti.push(['nel cronoprogramma', () => { if (corrente !== '§cronoprogramma') apri('pagina:cronoprogramma') }])
  if (p.giornale?.length) posti.push(['nel giornale dei lavori', () => { if (corrente !== '§giornale') apri('pagina:giornale') }])
  if (p.economie?.length) posti.push(['nelle liste in economia', () => { if (corrente !== '§economie') apri('pagina:economie') }])
  if (p.riserve?.length) posti.push(['nelle riserve', () => { if (corrente !== '§riserve') apri('pagina:riserve') }])
  posti[0]?.[1]()
  const dove = posti.map(([d]) => d).join(', ') || 'sopra il computo'
  toast(`${p.da} propone ${n === 1 ? 'una cosa' : `${n} cose`}${p.titolo ? ` («${p.titolo}»)` : ''}: rivedile ${dove}`, 5000)
}

/* ── la striscia sopra la griglia ─────────────────────────────────────── */

const DA: Record<string, string> = { elenco: 'dall\'elenco del lavoro', prezzario: 'dal prezzario', np: 'nuovo prezzo, da prezzare', mancante: '', analisi: 'nuovo prezzo da analisi' }
const TIPO_RIGA: Record<string, string> = { manodopera: 'manodopera', materiale: 'materiale', nolo: 'nolo', varie: 'varie' }

/** L'analisi proposta, aperta sotto la voce: le righe, da dove viene ogni prezzo, il prezzo che ne esce. */
function dettaglioAnalisi(r: Revisione, a: PropostaAnalisi): string {
  const { righe, daVerificare, prezzo } = analisiDaProposta(L, r.id, a)
  const fonti = a.righe.map((x) => fonteRiga(L, r.id, x))
  return `<details class="lv-pr__det"${daVerificare.length ? ' open' : ''}>
    <summary>Analisi prezzi: ${righe.length} righe → ${esc(eur(prezzo))} al ${esc(a.um)}${a.quantitaRiferimento && a.quantitaRiferimento !== 1 ? ` (analizzati ${esc(fmt(a.quantitaRiferimento, 3))} ${esc(a.um)})` : ''} · SG ${a.speseGeneraliPct ?? 15}% · utile ${a.utileImpresaPct ?? 10}%${daVerificare.length ? ` · <b class="lv-pr__warn">${daVerificare.length} prezz${daVerificare.length === 1 ? 'o' : 'i'} da verificare</b>` : ''}</summary>
    <table class="lv-pr__an"><tbody>${righe.map((rg, i) => {
      const f = fonti[i]!
      const da = f.tipo === 'prezzario' ? `${esc(rg.fonte?.codice ?? '')} · prezzario` : f.tipo === 'elenco' ? `${esc(rg.fonte?.codice ?? '')} · elenco del lavoro` : `<b class="lv-pr__warn">da verificare</b> · ${esc(fonteDellaRiga(rg) || f.testo || 'nessuna fonte')}`
      return `<tr><td>${esc(TIPO_RIGA[rg.tipo] ?? rg.tipo)}</td><td>${esc(rg.descrizione)}<small>${da}</small></td><td class="lv-pr__q">${esc(fmt(rg.quantita, 3))} ${esc(rg.um)}</td><td class="lv-pr__imp">${esc(eur(rg.prezzoUnitario))}</td></tr>`
    }).join('')}</tbody></table>
    ${a.nota ? `<small class="lv-pr__nota">«${esc(a.nota)}»</small>` : ''}
  </details>`
}

/** I testi per i documenti legati a una voce (o soli). */
function dettaglioTesto(p: PacchettoProposte, t: PropostaTesto, scrive: boolean, solo: boolean): string {
  const args = `'${esc(p.id)}','${esc(t.id)}'`
  const paragrafi = t.testo.split(/\n\s*\n/).map((x) => `<p>${esc(x).replace(/\n/g, '<br>')}</p>`).join('')
  return `<details class="lv-pr__det lv-pr__testo">
    <summary>${esc(DOCUMENTI_SPECIFICA[t.documento])}: <b>${esc(t.titolo)}</b>${solo ? `<span class="lv-pr__az">${scrive ? `<button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="event.preventDefault();lvPrAccettaTesto(${args})" title="Il testo entra nel lavoro: Documenti lo mette nel documento">✓ Accetta</button>` : ''}<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="event.preventDefault();lvPrScartaTesto(${args})" title="Scarta il testo" aria-label="Scarta il testo">✕</button></span>` : ''}</summary>
    <div class="lv-pr__corpo">${paragrafi}</div>
    ${t.nota ? `<small class="lv-pr__nota">«${esc(t.nota)}»</small>` : ''}
  </details>`
}

/** Le misure di una voce: quelle dalle tavole (si vedono sulla tavola), quelle scritte dall'assistente. */
function dettaglioMisure(v: PropostaVoce): string {
  const out: string[] = []
  const mancanti = new Set(misureTavolaMancanti(L, v))
  for (const m of v.tavole ?? []) {
    const t = trovaMisuraTavola(L, m)
    out.push(t && !mancanti.has(m)
      ? `📐 ${esc(t.tavola.nome.replace(/\.(pdf|dxf)$/i, ''))} · ${esc(t.misura.nome)}: ${esc(testoValore(t.tavola, t.misura))}${m.k ? ` × ${esc(fmt(m.k, 3))}` : ''}`
      : `<b class="lv-pr__warn">⚠ ${esc(m.tavola)} · ${esc(m.misura)}: ${t ? 'la pagina non ha la scala' : 'non c\'è nelle tavole del lavoro'}</b>`)
  }
  if (v.modello) {
    const n = new Set(v.modello.rifs.map((x) => x.guid)).size, persi = elementiMancanti(L, v).length, me = metodo(v.modello.metodo)
    out.push(`🧱 dal modello BIM: ${n} element${n === 1 ? 'o' : 'i'}, ${esc(me?.etichetta ?? v.modello.metodo)}${v.modello.k ? ` × ${esc(fmt(v.modello.k, 3))}` : ''}${persi ? ` · <b class="lv-pr__warn">⚠ ${L.bim ? `${persi} non si misurano più nel modello di adesso: la proposta va rifatta` : 'il lavoro non ha il modello'}</b>` : ''}`)
  }
  if (v.misure?.length) out.push(`${v.misure.length} rig${v.misure.length === 1 ? 'a' : 'he'} scritt${v.misure.length === 1 ? 'a' : 'e'} dall'assistente, da controllare${v.misure.some((m) => m.descrizione) ? `: ${esc(v.misure.map((m) => m.descrizione).filter(Boolean).join(', '))}` : ''}`)
  return out.length ? `<small class="lv-pr__mis">${out.join('<br>')}</small>` : ''
}

/** «Va in …»: categoria, WBS e sicurezza in una riga sola; vuoto se il computo non le usa. */
function postoHtml(r: Revisione, v: PropostaVoce): string {
  const x = postoProposta(r, v, fonteProposta(L, r.id, v))
  const nuova = ' <i title="Nel computo non c\'è ancora: nasce accettando la voce">(nuova)</i>'
  const dove = [
    x.categoria ? `<b>${esc(x.categoria)}</b>${x.categoriaNuova ? nuova : ''}` : '',
    x.wbs ? `WBS <b>${esc(x.wbs)}</b>${x.wbsNome ? ` ${esc(x.wbsNome)}` : ''}${x.wbsNuova ? nuova : ''}` : '',
    x.sicurezza ? '<b>oneri della sicurezza</b>' : '',
    x.manca.length ? `<span class="lv-pr__warn">${x.manca.join(' e ')} non indicat${x.manca.length === 1 ? 'a' : 'e'}</span>` : '',
  ].filter(Boolean).join(' · ')
  return dove ? `→ ${dove}` : ''
}
/** Il posto, se è lo stesso per tutte le voci del pacchetto: si dice una volta sola, in testa. */
function postoComune(r: Revisione, p: PacchettoProposte): string {
  if (p.voci.length < 2) return ''
  const posti = new Set(p.voci.map((v) => postoHtml(r, v)))
  return posti.size === 1 ? [...posti][0]! : ''
}

function rigaProposta(r: Revisione, p: PacchettoProposte, v: PropostaVoce, scrive: boolean, comune: string): string {
  const an = analisiDiProposta(p, v)
  const f = fonteProposta(L, r.id, v)
  const tipo = an ? 'analisi' : f.tipo
  const descr = an ? an.descrizione : f.tipo === 'elenco' ? f.articolo.descrizione : f.tipo === 'prezzario' ? f.riga.desc_short : (v.descrizione || v.codice || '')
  const um = an ? an.um : f.tipo === 'elenco' ? f.articolo.um : f.tipo === 'prezzario' ? f.riga.um : (v.um || 'cad')
  const prezzo = an ? analisiDaProposta(L, r.id, an).prezzo : f.tipo === 'elenco' ? f.articolo.prezzo : f.tipo === 'prezzario' ? f.riga.prezzo : null
  const q = quantitaProposta(v, L)
  const codice = an ? (an.codice || 'AP') : f.tipo === 'np' ? 'NP' : f.tipo === 'mancante' ? f.codice : f.tipo === 'elenco' ? f.articolo.codice : f.riga.codice
  const manca = tipo === 'mancante', posto = postoHtml(r, v)
  const testi = testiDi(p, v.id)
  const args = `'${esc(p.id)}','${esc(v.id)}'`
  const cosa = [an ? 'l\'analisi' : '', testi.length ? `${testi.length === 1 ? 'il testo' : `i ${testi.length} testi`} per i documenti` : ''].filter(Boolean).join(' e ')
  return `<tr class="lv-pr__riga${tipo === 'np' || manca ? ' is-np' : ''}">
    <td class="lv-pr__cod">${manca && scrive ? `<input class="lv-pr__in lv-pr__in--cod" value="${esc(codice)}" onchange="lvPrCodice(${args},this.value)" aria-label="Codice da correggere" title="Scrivi il codice giusto: Quadra lo cerca nell'elenco e nei prezzari. Vuoto: nuovo prezzo da completare">` : esc(codice)}</td>
    <td class="lv-pr__descr"><span>${esc(descr)}</span><small>${manca ? '<b class="lv-pr__warn">codice non trovato</b> nell\'elenco prezzi né nei prezzari: correggilo per accettare la voce' : esc(DA[tipo])}${posto && !comune ? ` <span class="lv-pr__posto">${posto}</span>` : ''}</small>${v.nota ? `<small class="lv-pr__nota">«${esc(v.nota)}»</small>` : ''}${dettaglioMisure(v)}${an ? dettaglioAnalisi(r, an) : ''}${testi.map((t) => dettaglioTesto(p, t, scrive, false)).join('')}</td>
    <td class="lv-pr__um">${esc(um)}</td>
    <td class="lv-pr__q">${scrive ? `<input class="lv-pr__in" inputmode="decimal" value="${esc(fmt(q, 3).replace(/,?0+$/, ''))}" onchange="lvPrQta(${args},this.value)" aria-label="Quantità proposta">` : esc(fmt(q, 3))}</td>
    <td class="lv-pr__imp">${prezzo == null ? '—' : esc(eur(prezzo))}</td>
    <td class="lv-pr__az">${scrive ? `<button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="lvPrAccetta(${args})"${manca ? ' disabled' : ''} title="${manca ? 'Il codice non si trova: correggilo prima' : `La voce entra in fondo al computo${cosa ? `, con ${cosa}` : ''}`}">✓ Accetta</button>` : ''}<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvPrScarta(${args})" title="Scarta la proposta${cosa ? `, con ${cosa}` : ''}">✕</button></td>
  </tr>`
}

/** Un'analisi proposta da sola (senza voce): entra fra le analisi del lavoro. */
function rigaAnalisi(r: Revisione, p: PacchettoProposte, a: PropostaAnalisi, scrive: boolean): string {
  const args = `'${esc(p.id)}','${esc(a.id)}'`
  return `<tr class="lv-pr__riga">
    <td class="lv-pr__cod">${esc(a.codice || 'AP')}</td>
    <td class="lv-pr__descr"><span>${esc(a.descrizione)}</span><small>analisi prezzi, da applicare dove serve</small>${dettaglioAnalisi(r, a)}</td>
    <td class="lv-pr__um">${esc(a.um)}</td><td></td>
    <td class="lv-pr__imp">${esc(eur(analisiDaProposta(L, r.id, a).prezzo))}</td>
    <td class="lv-pr__az">${scrive ? `<button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="lvPrAccettaAnalisi(${args})" title="L'analisi entra in ANALISI PREZZI">✓ Accetta</button>` : ''}<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvPrScartaAnalisi(${args})" title="Scarta l'analisi" aria-label="Scarta l'analisi">✕</button></td>
  </tr>`
}

/** Che cosa porta con sé il pacchetto oltre alle voci: «1 analisi e 2 testi per i documenti». */
function conCosa(p: PacchettoProposte): string {
  const a = (p.analisi ?? []).length, t = (p.testi ?? []).length, c = (p.campi ?? []).length, q = (p.qe ?? []).length
  const m = (p.modifiche ?? []).length, ar = (p.articoli ?? []).length, am = (p.analisiModifiche ?? []).length
  const parti = [m ? `${m} modific${m === 1 ? 'a' : 'he'} a voci del computo` : '', ar ? `${ar} correzion${ar === 1 ? 'e' : 'i'} all'elenco prezzi` : '', am ? `${am} modific${am === 1 ? 'a' : 'he'} ad analisi` : '', a ? `${a} analisi prezzi` : '', t ? `${t} test${t === 1 ? 'o' : 'i'} per i documenti` : '', c ? `${c} dat${c === 1 ? 'o' : 'i'} del lavoro` : '', q ? `${q} rig${q === 1 ? 'a' : 'he'} del quadro economico` : ''].filter(Boolean)
  return parti.length > 1 ? `${parti.slice(0, -1).join(', ')} e ${parti.at(-1)}` : parti[0] ?? ''
}

/** Un dato del lavoro proposto: com'è adesso e come sarebbe. */
function rigaCampo(p: PacchettoProposte, c: PropostaCampo): string {
  const k = campoLavoro(c.campo)!
  const ora = valoreCampo(L, c.campo)
  const args = `'${esc(p.id)}','${esc(c.id)}'`
  return `<tr class="lv-pr__riga lv-pr__campo">
    <td class="lv-pr__cod">${esc(k.gruppo)}</td>
    <td class="lv-pr__descr"><span>${esc(k.etichetta)}: <b>${esc(testoValoreCampo(k, c.valore))}</b></span><small>${ora == null ? 'ora vuoto' : `<span class="lv-pr__warn">sostituisce</span> «${esc(testoValoreCampo(k, ora))}»`}${daRegola(c)}${c.nota ? ` · ${esc(c.nota)}` : ''}</small></td>
    <td></td><td></td><td></td>
    <td class="lv-pr__az"><button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="lvPrAccettaCampo(${args})" title="Scrive il valore nei dati del lavoro">✓ Accetta</button><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvPrScartaCampo(${args})" title="Scarta il valore" aria-label="Scarta il valore">✕</button></td>
  </tr>`
}

/** Una somma a disposizione proposta per il quadro economico. */
function rigaQE(p: PacchettoProposte, q: PropostaRigaQE): string {
  const args = `'${esc(p.id)}','${esc(q.id)}'`
  const valore = q.tipo === 'percentuale' ? `${fmt(q.valore, 2)}% di ${esc(q.base || 'A')}` : q.tipo === 'differenza' ? 'per differenza' : esc(eur(q.valore))
  return `<tr class="lv-pr__riga lv-pr__qe">
    <td class="lv-pr__cod">QE</td>
    <td class="lv-pr__descr"><span>${esc(q.descrizione)}</span><small>somma a disposizione${q.nota ? ` · ${esc(q.nota)}` : ''}</small></td>
    <td></td><td></td><td class="lv-pr__imp">${valore}</td>
    <td class="lv-pr__az"><button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="lvPrAccettaQE(${args})" title="La riga entra in fondo alle somme a disposizione del quadro economico">✓ Accetta</button><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvPrScartaQE(${args})" title="Scarta la riga" aria-label="Scarta la riga">✕</button></td>
  </tr>`
}

/* ── l'effetto sugli importi (effetto-proposte.ts) ────────────────────── */

const conSegno = (n: number): string => `${n > 0 ? '+' : n < 0 ? '−' : ''}${eur(Math.abs(n))}`
/** «€ 1.000,00 → € 1.200,00 (+€ 200,00)», per la riga di una modifica. */
const importi = (s: Scarto | undefined): string => (s ? ` · importo ${esc(eur(s.prima))} → <b>${esc(eur(s.dopo))}</b>${s.differenza ? ` (${esc(conSegno(s.differenza))})` : ''}` : '')

/* Il conto si rifà a lavoro cambiato: la griglia si ridisegna molto più spesso. */
let contato: { l: unknown; per: Map<string, { importi: ReturnType<typeof importiProposte>; effetto: ReturnType<typeof effettoProposte> }> } = { l: null, per: new Map() }
function conto(p: PacchettoProposte): { importi: ReturnType<typeof importiProposte>; effetto: ReturnType<typeof effettoProposte> } {
  if (contato.l !== L) contato = { l: L, per: new Map() }
  let x = contato.per.get(p.id)
  if (!x) contato.per.set(p.id, x = { importi: importiProposte(L, p), effetto: effettoProposte(L, p) })
  return x
}

/** Quanto fa il computo accettando: il totale previsto, contando gli altri pacchetti, e gli scarti. */
function effettoHtml(p: PacchettoProposte): string {
  const e = conto(p).effetto
  const conflitti = pacchettiInConflitto(L, p).map((x) => `<div class="lv-pr__fonti lv-pr__warn">⚠ Anche un'altra proposta in attesa${x.titolo ? ` («${esc(x.titolo)}», da ${esc(x.da)})` : ` (da ${esc(x.da)})`} tocca ${esc(x.cose.slice(0, 4).join(', '))}${x.cose.length > 4 ? ` e altre ${x.cose.length - 4} cose` : ''}</div>`).join('')
  if (!e || (!e.totale.differenza && !e.quadroEconomico?.differenza && !e.nonContate)) return conflitti
  const pr = e.precedente
  const parti = [
    `Totale di ${esc(e.revisione)}: ${esc(eur(e.totale.prima))} → <b>${esc(eur(e.totale.dopo))}</b> (${esc(conSegno(e.totale.differenza))})${e.altri ? `, contando ${e.altri === 1 ? 'anche l\'altra proposta' : `anche le altre ${e.altri} proposte`} in attesa (con questa sola ${esc(eur(e.soloQuesto!))})` : ''}`,
    pr ? `rispetto a ${esc(pr.revisione)} (${esc(eur(pr.totale))}): <b>${esc(conSegno(pr.differenza))}</b>` : '',
    e.quadroEconomico ? `quadro economico: ${esc(eur(e.quadroEconomico.prima))} → <b>${esc(eur(e.quadroEconomico.dopo))}</b>${pr?.quadroEconomico ? `, ${esc(conSegno(pr.quadroEconomico.differenza))} rispetto a ${esc(pr.revisione)}` : ''}` : '',
    e.nonContate ? `<span class="lv-pr__warn">${e.nonContate === 1 ? 'una cosa non si può applicare adesso e non è' : `${e.nonContate} cose non si possono applicare adesso e non sono`} nel conto</span>` : '',
  ].filter(Boolean)
  return `<div class="lv-pr__fonti">${parti.join(' · ')}</div>${conflitti}`
}

/* ── le proposte di cantiere (proposte-cantiere.ts) ───────────────────── */

const bottoni = (accetta: string, scarta: string, errore: string | null, titolo: string): string =>
  `<td class="lv-pr__az"><button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="${accetta}"${errore ? ' disabled' : ''} title="${esc(errore ?? titolo)}">✓ Accetta</button><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="${scarta}" title="Scarta la proposta" aria-label="Scarta la proposta">✕</button></td>`
/** Il controllo a cui la proposta rimedia. */
const daRegola = (x: { regola?: string }): string => (x.regola ? ` · <i>dal controllo «${esc(REGISTRO_LAVORO.get(x.regola)?.titolo ?? x.regola)}»</i>` : '')
const nota = (n?: string, errore?: string | null): string => `${n ? ` · ${esc(n)}` : ''}${errore ? ` · <span class="lv-pr__warn">${esc(errore)}</span>` : ''}` // dopo un testo che c'è sempre

/** Le righe di misura di adesso e quelle proposte, una sotto l'altra: le nuove sostituiscono tutte le vecchie. */
function righePrimaDopo(d: { righeOra?: string[]; righeDopo?: string[] }): string {
  if (!d.righeOra || !d.righeDopo) return ''
  const n = Math.max(d.righeOra.length, d.righeDopo.length)
  return `<details class="lv-pr__det" open><summary>Misure, prima e dopo</summary><table class="lv-pr__an"><tbody><tr><th>adesso</th><th>dopo</th></tr>${Array.from({ length: n }, (_, i) => {
    const a = d.righeOra![i] ?? '', b = d.righeDopo![i] ?? ''
    return `<tr><td>${esc(a)}</td><td>${a === b ? '=' : `<b>${esc(b)}</b>`}</td></tr>`
  }).join('')}</tbody></table></details>`
}

/** Il numero d'ordine della voce, quello che si vede nella griglia: la tariffa da sola non dice quale, se torna più volte. */
const numeroVoce = (n: number | undefined): string => (n ? `<b title="Il numero d'ordine della voce nel computo, com'è ordinato adesso">n. ${n}</b> · ` : '')

/** Una voce che c'è già, cambiata (o tolta): com'è e come sarebbe. */
function rigaModifica(r: Revisione, p: PacchettoProposte, m: PropostaModifica): string {
  const rev = revisioneDelleModifiche(L, p)?.id ?? null
  const d = descriviModifica(L, rev, m), e = erroreModifica(L, rev === r.id ? rev : null, m)
  const args = `'${esc(p.id)}','${esc(m.id)}'`
  return `<tr class="lv-pr__riga lv-pr__modifica">
    <td class="lv-pr__cod">${m.togli ? 'togli' : 'cambia'}</td>
    <td class="lv-pr__descr"><span>${numeroVoce(rev === r.id ? numeriVoci(r, vista.ordine).get(m.voce) : undefined)}${esc(d.voce)}</span><small>ora ${esc(d.ora)} → <b>${esc(d.dopo)}</b>${importi(conto(p).importi.get(m.id))}${daRegola(m)}${nota(m.nota, e)}</small>${righePrimaDopo(d)}</td>
    <td></td><td></td><td></td>
    ${bottoni(`lvPrAccettaModifica(${args})`, `lvPrScartaCantiere(${args},'modifica')`, e, m.togli ? 'Toglie la voce dal computo' : 'Cambia la voce nel computo')}
  </tr>`
}

/** Un'analisi che c'è già, cambiata: prezzo, righe e percentuali, prima e dopo. */
function rigaModificaAnalisi(p: PacchettoProposte, m: PropostaModificaAnalisi): string {
  const rev = revisioneDelleModifiche(L, p)?.id ?? null
  const e = erroreModificaAnalisi(L, rev, m)
  const args = `'${esc(p.id)}','${esc(m.id)}'`
  let titolo = m.analisi, corpo = ''
  if (!e) {
    const c = confrontaAnalisi(L, rev, m)
    titolo = c.analisi
    const lato = (x?: { quantita: number; um: string; prezzoUnitario: number }): string => (x ? `${esc(fmt(x.quantita, 3))} ${esc(x.um)} × ${esc(eur(x.prezzoUnitario))}` : '—')
    const NOMI = { uguale: '', cambia: 'cambia', nuova: 'nuova', tolta: 'tolta' }
    corpo = `<small>prezzo ${esc(eur(c.prezzoPrima))} → <b>${esc(eur(c.prezzoDopo))}</b> al ${esc(c.um)}${m.nota ? ` · ${esc(m.nota)}` : ''}</small>
      ${c.avvisi.map((a) => `<small class="lv-pr__warn">${esc(a)}</small>`).join('')}
      <details class="lv-pr__det" open><summary>Prima e dopo</summary><table class="lv-pr__an"><tbody>${c.altro.map((a) => `<tr><td>cambia</td><td>${esc(a.campo)}</td><td>${esc(a.prima)}</td><td><b>${esc(a.dopo)}</b></td></tr>`).join('')}${c.righe.map((x) => {
        const y = x.dopo ?? x.prima!
        const nome = x.prima && x.dopo && x.prima.descrizione !== x.dopo.descrizione ? `${esc(x.prima.descrizione)} → <b>${esc(x.dopo.descrizione)}</b>` : esc(y.descrizione)
        const inc = (x.prima?.incMdo ?? 0) !== (x.dopo?.incMdo ?? 0) && x.dopo ? `<small>manodopera ${esc(fmt(x.prima?.incMdo ?? 0, 2))}% → ${esc(fmt(x.dopo.incMdo ?? 0, 2))}%</small>` : ''
        return `<tr><td>${NOMI[x.cosa]}</td><td>${nome}${y.daVerificare ? `<small><b class="lv-pr__warn">da verificare</b> · ${esc(y.daVerificare)}</small>` : ''}${inc}</td><td>${lato(x.prima)}</td><td>${x.cosa === 'uguale' ? '=' : `<b>${lato(x.dopo)}</b>`}</td></tr>`
      }).join('')}</tbody></table></details>`
  }
  return `<tr class="lv-pr__riga"><td class="lv-pr__cod">analisi</td>
    <td class="lv-pr__descr"><span>${esc(titolo)}</span>${corpo || `<small>${e ? `<span class="lv-pr__warn">${esc(e)}</span>` : ''}</small>`}</td><td></td><td></td><td></td>
    ${bottoni(`lvPrAccettaModificaAnalisi(${args})`, `lvPrScartaCantiere(${args},'analisiModifica')`, e, "Cambia l'analisi del lavoro: le revisioni chiuse tengono la loro copia")}</tr>`
}

/** Un articolo dell'elenco prezzi corretto: vale per tutte le voci che lo usano. */
function rigaArticolo(r: Revisione, p: PacchettoProposte, a: PropostaArticolo): string {
  const rev = revisioneDelleModifiche(L, p)?.id ?? null
  const d = descriviArticolo(L, rev, a), e = erroreArticolo(L, rev === r.id ? rev : null, a)
  const args = `'${esc(p.id)}','${esc(a.id)}'`
  return `<tr class="lv-pr__riga"><td class="lv-pr__cod">${a.togli ? 'togli' : 'elenco'}</td>
    <td class="lv-pr__descr"><span>${esc(d.articolo)}</span><small><b>${esc(d.cambia.join(' · '))}</b>${importi(conto(p).importi.get(a.id))}${daRegola(a)}${nota(a.nota, e)}</small></td><td></td><td></td><td></td>
    ${bottoni(`lvPrAccettaArticolo(${args})`, `lvPrScartaCantiere(${args},'articolo')`, e, a.togli ? "Toglie l'articolo dall'elenco prezzi" : "Cambia l'articolo nell'elenco prezzi: vale per tutte le voci che lo usano")}</tr>`
}

/** Le proposte per il cronoprogramma, in testa alla sua pagina (vuoto se non ce ne sono). */
export function proposteCronoHtml(): string {
  return (L.proposte ?? []).map((p) => {
    const cc = p.crono ?? []
    if (!cc.length) return ''
    // in ordine: una fase può seguire quella nuova proposta prima
    let x = L
    const righe = cc.map((c: PropostaCrono) => {
      let e = erroreCrono(L, c)
      if (e && !erroreCrono(x, c)) e = 'Si accetta dopo le proposte che la precedono'
      if (!erroreCrono(x, c)) x = applicaCrono(x, c)
      const args = `'${esc(p.id)}','${esc(c.id)}'`
      return `<tr class="lv-pr__riga"><td class="lv-pr__cod">${c.tipo === 'fase' ? 'fase' : 'imposta'}</td>
        <td class="lv-pr__descr"><span>${esc(descriviCrono(L, c, cc))}</span>${c.nota || e ? `<small>${[c.nota ? esc(c.nota) : '', e ? `<span class="lv-pr__warn">${esc(e)}</span>` : ''].filter(Boolean).join(' · ')}</small>` : ''}</td><td></td><td></td><td></td>
        ${bottoni(`lvPrAccettaCrono(${args})`, `lvPrScartaCantiere(${args},'crono')`, e, 'Scrive nel cronoprogramma')}</tr>`
    }).join('')
    return `<div class="lv-pr" role="region" aria-label="Cronoprogramma proposto dall'assistente">
    <div class="lv-pr__testa">
      <b>✦ ${esc(p.da)} propone ${cc.length === 1 ? 'una modifica' : `${cc.length} modifiche`} al cronoprogramma${p.titolo ? ` · ${esc(p.titolo)}` : ''}</b>
      <small>Niente entra nel lavoro finché non lo accetti.</small>
      <span class="ehb-hdr__spacer"></span>
      ${cc.length > 1 ? `<button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="lvPrAccettaTuttoCrono('${esc(p.id)}')">✓ Accetta tutto</button>` : ''}
    </div>${p.fonti ? `<div class="lv-pr__fonti">Da: ${esc(p.fonti)}</div>` : ''}<table class="lv-pr__tab"><tbody>${righe}</tbody></table></div>`
  }).join('')
}

function testaCantiere(p: PacchettoProposte, cosa: string, n: number): string {
  return `<div class="lv-pr__testa">
      <b>✦ ${esc(p.da)} propone ${cosa}${p.titolo ? ` · ${esc(p.titolo)}` : ''}</b>
      <small>Niente entra nel lavoro finché non lo accetti.</small>
      <span class="ehb-hdr__spacer"></span>
      ${n > 1 ? `<button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="lvPrAccettaCantiere('${esc(p.id)}')">✓ Accetta tutto</button>` : ''}
    </div>${p.fonti ? `<div class="lv-pr__fonti">Da: ${esc(p.fonti)}</div>` : ''}`
}

const giornoDi = (d: string): number => { const [g, m, a] = d.split('/').map(Number); return Date.UTC(a!, m! - 1, g!) }

/** Sopra una griglia le proposte hanno un'area loro, che scorre da sé: per tante che siano,
 *  sotto si legge e si scorre il computo. L'altezza trascinata la tiene disegna() (main.ts). */
const areaProposte = (html: string): string => (html ? `<div class="lv-pr-area" id="lv-pr-area" tabindex="0" role="region" aria-label="Proposte da rivedere">${html}</div>` : '')

/** Le misure proposte per un SAL in bozza, sopra il suo libretto (vuoto se non ce ne sono). */
export function proposteSalHtml(a: Avanzamento): string {
  return areaProposte((L.proposte ?? []).map((p) => {
    const ss = (p.misureSal ?? []).filter((s) => s.avanzamento === a.id)
    if (!ss.length) return ''
    const contrattuale = L.revisioni.find((x) => x.id === a.leggeDa)
    const numeri = contrattuale && numeriVoci(contrattuale, 'manuale') // il libretto è nell'ordine del computo
    const righe = ss.map((s: PropostaMisuraSal) => {
      const d = descriviMisuraSal(L, s), e = erroreMisuraSal(L, s)
      const args = `'${esc(p.id)}','${esc(s.id)}'`
      return `<tr class="lv-pr__riga"><td class="lv-pr__cod">eseguito</td>
        <td class="lv-pr__descr"><span>${numeroVoce(numeri?.get(s.voce))}${esc(d.voce)}</span><small><b>${esc(d.dopo)}</b>${nota(s.nota, e)}</small></td><td></td><td></td><td></td>
        ${bottoni(`lvPrAccettaMisuraSal(${args})`, `lvPrScartaCantiere(${args},'misuraSal')`, e, 'Scrive l\'eseguito nel libretto di questo SAL')}</tr>`
    }).join('')
    return `<div class="lv-pr" role="region" aria-label="Misure proposte dall'assistente">${testaCantiere(p, `${ss.length === 1 ? 'una misura' : `${ss.length} misure`} dell'eseguito`, ss.length)}<table class="lv-pr__tab"><tbody>${righe}</tbody></table></div>`
  }).join(''))
}

/** Gli atti di cantiere proposti, in testa alla pagina Contabilità (vuoto se non ce ne sono). */
export function proposteAttiHtml(): string {
  return (L.proposte ?? []).map((p) => {
    const aa = p.atti ?? []
    const kk = p.completa ?? []
    if (!aa.length && !kk.length) return ''
    const ordinati = [...aa].sort((u, v) => giornoDi(u.data) - giornoDi(v.data))
    const righe = aa.map((a: PropostaAtto) => {
      let e = erroreAtto(L, a)
      if (e) {
        // un atto che segue un altro dello stesso pacchetto (la ripresa dopo la sua sospensione): si accetta dopo
        let x = L; const prima: PropostaAtto[] = []
        for (const b of ordinati) { if (b === a) break; if (!erroreAtto(x, b)) { x = applicaAtto(x, b); prima.push(b) } }
        if (prima.length && !erroreAtto(x, a)) e = `Si accetta dopo: ${prima.map((b) => descriviAtto(b).split(' · ')[0]).join(', ')}`
      }
      const args = `'${esc(p.id)}','${esc(a.id)}'`
      const sotto = [a.testo ? esc(a.testo.slice(0, 240)) + (a.testo.length > 240 ? '…' : '') : '', a.statoLavori ? `Stato dei lavori: ${esc(a.statoLavori)}` : '', a.nota ? esc(a.nota) : '', e ? `<span class="lv-pr__warn">${esc(e)}</span>` : ''].filter(Boolean).join(' · ')
      return `<tr class="lv-pr__riga"><td class="lv-pr__cod">atto</td>
        <td class="lv-pr__descr"><span>${esc(descriviAtto(a))}</span>${sotto ? `<small>${sotto}</small>` : ''}</td><td></td><td></td><td></td>
        ${bottoni(`lvPrAccettaAtto(${args})`, `lvPrScartaCantiere(${args},'atto')`, e, 'Scrive l\'atto nel lavoro')}</tr>`
    }).join('') + kk.map((k) => rigaCompleta(p, k, ordinati)).join('')
    const cosa = [aa.length ? (aa.length === 1 ? 'un atto di cantiere' : `${aa.length} atti di cantiere`) : '', kk.length ? `${kk.length === 1 ? 'un completamento' : `${kk.length} completamenti`} degli atti` : ''].filter(Boolean).join(' e ')
    return `<div class="lv-pr" role="region" aria-label="Atti proposti dall'assistente">${testaCantiere(p, cosa, aa.length + kk.length)}<table class="lv-pr__tab"><tbody>${righe}</tbody></table></div>`
  }).join('')
}

/** Quello che manca a un atto che c'è: campo per campo, com'è adesso e com'è proposto. */
function rigaCompleta(p: Pk, k: PropostaCompleta, atti: PropostaAtto[]): string {
  let e = erroreCompleta(L, k)
  if (e && atti.length) {
    // l'atto da completare è proposto nello stesso pacchetto: si accetta dopo
    let x = L
    for (const b of atti) if (!erroreAtto(x, b)) x = applicaAtto(x, b)
    if (!erroreCompleta(x, k)) e = 'Si accetta dopo gli atti proposti qui sopra'
  }
  const d = descriviCompleta(L, k)
  const corto = (t: string): string => esc(t.length > 160 ? `${t.slice(0, 160)}…` : t)
  const campi = d.campi.map((c) => `<b>${esc(c.campo)}</b> ${c.ora ? `${corto(c.ora)} → ` : ''}${corto(c.dopo)}`).join(' · ')
  const args = `'${esc(p.id)}','${esc(k.id)}'`
  return `<tr class="lv-pr__riga"><td class="lv-pr__cod">completa</td>
    <td class="lv-pr__descr"><span>${esc(d.atto)}</span><small>${[campi, k.nota ? esc(k.nota) : '', e ? `<span class="lv-pr__warn">${esc(e)}</span>` : ''].filter(Boolean).join(' · ')}</small></td><td></td><td></td><td></td>
    ${bottoni(`lvPrAccettaCompleta(${args})`, `lvPrScartaCantiere(${args},'completa')`, e, 'Scrive i dati nell\'atto: il documento li prende')}</tr>`
}

/* ── i registri di cantiere: giornale, liste in economia, riserve ──────── */

type Registro = 'giornale' | 'economie' | 'riserve'
const NOMI_REGISTRO: Record<Registro, [string, string]> = { giornale: ['un giorno', 'giorni'], economie: ['una lista', 'liste'], riserve: ['una riserva', 'cose per le riserve'] }

function righeRegistro(p: Pk, quale: Registro): string {
  const args = (id: string): string => `'${esc(p.id)}','${esc(id)}','${quale}'`
  const riga = (id: string, cod: string, titolo: string, sotto: string, e: string | null): string => `<tr class="lv-pr__riga"><td class="lv-pr__cod">${cod}</td>
    <td class="lv-pr__descr"><span>${esc(titolo)}</span>${sotto || e ? `<small>${[sotto, e ? `<span class="lv-pr__warn">${esc(e)}</span>` : ''].filter(Boolean).join(' · ')}</small>` : ''}</td><td></td><td></td><td></td>
    ${bottoni(`lvPrAccettaRegistro(${args(id)})`, `lvPrScartaCantiere('${esc(p.id)}','${esc(id)}','${quale === 'giornale' ? 'giorno' : quale === 'economie' ? 'lista' : 'riserva'}')`, e, 'Scrive nel registro')}</tr>`
  const corto = (t?: string, n = 200): string => (t ? esc(t.length > n ? `${t.slice(0, n)}…` : t) : '')
  if (quale === 'giornale') return (p.giornale ?? []).map((g) => riga(g.id, 'giorno', descriviGiorno(L, g), [corto(g.lavorazioni), g.manodopera ? `manodopera: ${corto(g.manodopera, 80)}` : '', g.mezzi ? `mezzi: ${corto(g.mezzi, 80)}` : '', corto(g.nota, 120)].filter(Boolean).join(' · '), erroreGiorno(L, g))).join('')
  if (quale === 'economie') return (p.economie ?? []).map((x) => riga(x.id, 'lista', descriviLista(x), [x.operai.map((o) => `${esc(o.qualifica || o.nominativo || 'operaio')} ${o.ore ?? 0} h`).join(', '), x.mezzi.map((m) => `${esc(m.descrizione)} ${m.ore ?? 0} h`).join(', '), x.provviste.map((v) => `${esc(v.descrizione)} ${v.quantita ?? 0} ${esc(v.um || '')}`).join(', '), corto(x.nota, 120)].filter(Boolean).join(' · '), erroreLista(L, x))).join('')
  // un'aggiunta a una riserva che nasce nello stesso pacchetto: si accetta dopo quella
  const nuove = (p.riserve ?? []).filter((r) => r.numero == null)
  let conNuove = L
  for (const r of nuove) { if (!erroreRiserva(conNuove, r)) conNuove = applicaRiserva(conNuove, r) }
  const errore = (r: PropostaRiserva): string | null => {
    const e = erroreRiserva(L, r)
    return e && r.numero != null && nuove.length && !erroreRiserva(conNuove, r) ? `Si accetta dopo: ${nuove.map(descriviRiserva).map((d) => d.split(' · ')[0]).join(', ')}` : e
  }
  return (p.riserve ?? []).map((r) => riga(r.id, 'riserva', descriviRiserva(r), [corto(r.esplicitazione), r.controdeduzioni ? `Controdeduzioni: ${corto(r.controdeduzioni)}` : '', corto(r.nota, 120)].filter(Boolean).join(' · '), errore(r))).join('')
}

/** Le proposte per un registro, in testa alla sua pagina (vuoto se non ce ne sono). */
export function proposteRegistriHtml(quale: Registro): string {
  return (L.proposte ?? []).map((p) => {
    const n = (p[quale] ?? []).length
    if (!n) return ''
    const [uno, tanti] = NOMI_REGISTRO[quale]
    const testa = `<div class="lv-pr__testa">
      <b>✦ ${esc(p.da)} propone ${n === 1 ? uno : `${n} ${tanti}`}${p.titolo ? ` · ${esc(p.titolo)}` : ''}</b>
      <small>Niente entra nel lavoro finché non lo accetti.</small>
      <span class="ehb-hdr__spacer"></span>
      ${n > 1 ? `<button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="lvPrAccettaRegistri('${esc(p.id)}','${quale}')">✓ Accetta tutto</button>` : ''}
    </div>${p.fonti ? `<div class="lv-pr__fonti">Da: ${esc(p.fonti)}</div>` : ''}`
    return `<div class="lv-pr" role="region" aria-label="Proposte dell'assistente per il registro">${testa}<table class="lv-pr__tab"><tbody>${righeRegistro(p, quale)}</tbody></table></div>`
  }).join('')
}

/** I dati del lavoro proposti, in testa alla pagina dei dati (vuoto se non ce ne sono). */
export function proposteCampiHtml(): string {
  const pratiche = (p: Pk): NonNullable<Pk['pratiche']> => (CON_DOCUMENTI ? p.pratiche ?? [] : [])
  const pk = (L.proposte ?? []).filter((p) => p.campi?.length || pratiche(p).length)
  if (!pk.length) return ''
  return pk.map((p) => {
    const nc = p.campi?.length ?? 0, np = pratiche(p).length
    const cosa = [nc ? (nc === 1 ? 'un dato del lavoro' : `${nc} dati del lavoro`) : '', np ? (np === 1 ? 'una pratica edilizia' : `${np} pratiche edilizie`) : ''].filter(Boolean).join(' e ')
    return `<div class="lv-pr" role="region" aria-label="Dati proposti dall'assistente">
    <div class="lv-pr__testa">
      <b>✦ ${esc(p.da)} propone ${cosa}${p.titolo ? ` · ${esc(p.titolo)}` : ''}</b>
      <small>Niente si scrive finché non lo accetti.</small>
      <span class="ehb-hdr__spacer"></span>
      ${nc > 1 ? `<button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="lvPrAccettaCampi('${esc(p.id)}')">✓ Accetta tutti</button>` : ''}
    </div>
    ${p.fonti ? `<div class="lv-pr__fonti">Da: ${esc(p.fonti)}</div>` : ''}
    <table class="lv-pr__tab"><tbody>${(p.campi ?? []).map((c) => rigaCampo(p, c)).join('')}${pratiche(p).map((q) => {
      const e = errorePratica(L, q), args = `'${esc(p.id)}','${esc(q.id)}'`
      return `<tr class="lv-pr__riga"><td class="lv-pr__cod">pratica</td>
        <td class="lv-pr__descr"><span>${esc(descriviPratica(L, q))}</span>${q.nota || e ? `<small>${[q.nota ? esc(q.nota) : '', e ? `<span class="lv-pr__warn">${esc(e)}</span>` : ''].filter(Boolean).join(' · ')}</small>` : ''}</td><td></td><td></td><td></td>
        ${bottoni(`lvPrAccettaPratica(${args})`, `lvPrScartaCantiere(${args},'pratica')`, e, q.pratica ? 'Scrive i dati nella pratica' : 'Aggiunge la pratica in fondo al percorso')}</tr>`
    }).join('')}</tbody></table>
  </div>`
  }).join('')
}

/** Le proposte per la revisione aperta, sopra la griglia (vuoto se non ce ne sono). */
export function proposteHtml(r: Revisione): string {
  const sullaRevisione = (p: Pk): number => (p.modifiche?.length ?? 0) + (p.articoli?.length ?? 0)
  const pacchetti = proposteDi(L, r.id).filter((p) => conta(p) > sullaRevisione(p) || (sullaRevisione(p) > 0 && revisioneDelleModifiche(L, p)?.id === r.id))
  if (!pacchetti.length) return ''
  const scrive = r.stato === 'aperta'
  return areaProposte(pacchetti.map((p) => {
    const n = conta(p), sole = analisiSole(p), soli = testiSoli(p), comune = postoComune(r, p)
    return `<div class="lv-pr" role="region" aria-label="Proposte dell'assistente">
    <div class="lv-pr__testa">
      <b>✦ ${esc(p.da)} propone ${p.voci.length && n === p.voci.length ? `${n} ${n === 1 ? 'voce' : 'voci'}` : `${n === 1 ? 'una cosa' : `${n} cose`}`}${p.titolo ? ` · ${esc(p.titolo)}` : ''}</b>
      ${conCosa(p) ? `<small>con ${esc(conCosa(p))}</small>` : ''}
      <small>Niente entra nel lavoro finché non lo accetti. ${scrive ? '' : `${sigla(r.numero)} è chiusa: per usarle riaprila.`}</small>
      <span class="ehb-hdr__spacer"></span>
      ${scrive && n > 1 ? `<button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="lvPrAccettaTutte('${esc(p.id)}')">✓ Accetta tutto</button>` : ''}
      <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvPrScarta('${esc(p.id)}')">Scarta tutto</button>
    </div>
    ${p.fonti ? `<div class="lv-pr__fonti">Da: ${esc(p.fonti)}</div>` : ''}
    ${comune ? `<div class="lv-pr__fonti lv-pr__posto">Tutte le voci ${comune}</div>` : ''}
    ${effettoHtml(p)}
    <table class="lv-pr__tab"><tbody>${p.voci.map((v) => rigaProposta(r, p, v, scrive, comune)).join('')}${sole.map((a) => rigaAnalisi(r, p, a, scrive)).join('')}${(p.qe ?? []).map((q) => rigaQE(p, q)).join('')}${(p.campi ?? []).map((c) => rigaCampo(p, c)).join('')}${(p.modifiche ?? []).map((m) => rigaModifica(r, p, m)).join('')}${(p.analisiModifiche ?? []).map((m) => rigaModificaAnalisi(p, m)).join('')}${(p.articoli ?? []).map((a) => rigaArticolo(r, p, a)).join('')}</tbody></table>
    ${soli.length ? `<div class="lv-pr__soli">${soli.map((t) => dettaglioTesto(p, t, scrive, true)).join('')}</div>` : ''}
  </div>`
  }).join(''))
}

/* ── i comandi ────────────────────────────────────────────────────────── */

/* chi decide lascia scritto l'esito, che l'assistente rilegge (esito-proposte.ts) */
const accetta = (f: (l: Lavoro) => Lavoro, messaggio?: string): boolean => aggiorna((l) => segnaEsiti(l, f(l), 'accettata'), messaggio)
const scarta = (f: (l: Lavoro) => Lavoro, messaggio?: string): boolean => aggiorna((l) => segnaEsiti(l, f(l), 'scartata'), messaggio)

const revAperta = (): Revisione | null => L.revisioni.find((x) => x.id === corrente) ?? null
const voceDi = (pacchetto: string, voce: string): PropostaVoce | undefined => L.proposte?.find((p) => p.id === pacchetto)?.voci.find((v) => v.id === voce)

export function lvPrAccetta(pacchetto: string, voce: string): void {
  const r = revAperta(); const v = voceDi(pacchetto, voce)
  if (!r || !v) return
  const p = L.proposte?.find((x) => x.id === pacchetto)
  const t = p ? testiDi(p, voce).length : 0
  if (accetta((l) => accettaProposta(l, r.id, pacchetto, v, fonteProposta(l, r.id, v)).lavoro)) {
    toast(`Voce aggiunta in fondo al computo${p && analisiDiProposta(p, v) ? ', con la sua analisi' : ''}${t ? `; ${t === 1 ? 'il testo va' : `${t} testi vanno`} nei documenti` : ''}`)
  }
}

export function lvPrAccettaTutte(pacchetto: string): void {
  const r = revAperta()
  if (!r) return
  let esito: ReturnType<typeof accettaSopra> | null = null
  if (accetta((l) => {
    const x = accettaSopra(l, r.id, pacchetto)
    esito = x
    return x.lavoro
  }) && esito) {
    const e = esito as ReturnType<typeof accettaSopra>
    const mo = e.modifiche, restano = e.restano + e.restanoModifiche
    toast([e.voci ? `${e.voci} ${e.voci === 1 ? 'voce' : 'voci'} nel computo` : '', mo ? `${mo} ${mo === 1 ? 'cosa cambiata' : 'cose cambiate'}` : '', e.analisi ? `${e.analisi} analisi in ANALISI PREZZI` : '', e.testi ? `${e.testi} test${e.testi === 1 ? 'o' : 'i'} per i documenti` : '', e.campi ? `${e.campi} dat${e.campi === 1 ? 'o' : 'i'} del lavoro` : '', e.qe ? `${e.qe} rig${e.qe === 1 ? 'a' : 'he'} nel quadro economico` : '', restano ? `${restano} rest${restano === 1 ? 'a' : 'ano'} da guardare` : ''].filter(Boolean).join(', '))
  }
}

export function lvPrAccettaModifica(pacchetto: string, id: string): void {
  if (accetta((l) => accettaModifica(l, pacchetto, id))) toast('Voce cambiata nel computo')
}
export function lvPrAccettaMisuraSal(pacchetto: string, id: string): void {
  if (accetta((l) => accettaMisuraSal(l, pacchetto, id))) toast('Eseguito scritto nel libretto')
}
export function lvPrAccettaAtto(pacchetto: string, id: string): void {
  if (accetta((l) => accettaAtto(l, pacchetto, id))) toast('Atto scritto nel lavoro')
}
/** Accetta le misure del SAL e gli atti del pacchetto che si possono applicare; le altre restano. */
export function lvPrAccettaCantiere(pacchetto: string): void {
  let e: { accettate: number; restano: number } | null = null
  if (accetta((l) => { const x = accettaCantiere(l, pacchetto); e = x; return x.lavoro }) && e) {
    const { accettate, restano } = e as { accettate: number; restano: number }
    toast(`${accettate} accettat${accettate === 1 ? 'a' : 'e'}${restano ? `; ${restano} rest${restano === 1 ? 'a' : 'ano'} da guardare` : ''}`)
  }
}
export function lvPrAccettaCompleta(pacchetto: string, id: string): void {
  if (accetta((l) => accettaCompleta(l, pacchetto, id))) toast('Atto completato: il documento prende i dati')
}
export function lvPrAccettaPratica(pacchetto: string, id: string): void {
  if (accetta((l) => accettaPratica(l, pacchetto, id))) toast('Pratica scritta nel lavoro')
}
export function lvPrAccettaModificaAnalisi(pacchetto: string, id: string): void {
  if (accetta((l) => accettaModificaAnalisi(l, pacchetto, id))) toast('Analisi cambiata: il prezzo in elenco si aggiorna quando la applichi')
}
/** Il codice corretto a mano: si cerca nell'elenco e nei prezzari, come all'arrivo. */
export async function lvPrCodice(pacchetto: string, voce: string, codice: string): Promise<void> {
  const r = revAperta(); if (!r) return
  const c = codice.trim()
  const x: ConCodice = { codice: c }
  if (c && !revisione(L, r.id).articoli.some((a) => a.codice.trim().toLowerCase() === c.toLowerCase())) await trovaNeiPrezzari([x])
  if (aggiorna((l) => correggiCodiceProposta(l, pacchetto, voce, c, x.trovata ?? null, x.prezzario)) && x.trovata === null) toast(`«${c}» non si trova nei prezzari`)
}
/** L'assistente ritira un suo pacchetto ancora da rivedere: quello che è già stato accettato resta. */
export function ritiraProposte(id: string, da: string): void {
  const p = (L.proposte ?? []).find((x) => x.id === id)
  if (!p || p.da !== da) return
  if (aggiorna((l) => applicaRichiesta(l, { cosa: 'ritira-proposte', id, da }))) toast(`${da} ha ritirato la proposta${p.titolo ? ` «${p.titolo}»` : ''}`)
}
export function lvPrAccettaArticolo(pacchetto: string, id: string): void {
  if (accetta((l) => accettaArticolo(l, pacchetto, id))) toast('Elenco prezzi aggiornato')
}
export function lvPrAccettaCrono(pacchetto: string, id: string): void {
  if (accetta((l) => accettaCrono(l, pacchetto, id))) toast('Cronoprogramma aggiornato')
}
export function lvPrAccettaTuttoCrono(pacchetto: string): void {
  let e: { accettate: number; restano: number } | null = null
  if (accetta((l) => { const x = accettaTuttoCrono(l, pacchetto); e = x; return x.lavoro }) && e) {
    const { accettate, restano } = e as { accettate: number; restano: number }
    toast(`${accettate} accettat${accettate === 1 ? 'a' : 'e'}${restano ? `; ${restano} rest${restano === 1 ? 'a' : 'ano'} da guardare` : ''}`)
  }
}

const ACCETTA_REGISTRO = { giornale: accettaGiorno, economie: accettaLista, riserve: accettaRiserva }
const DETTO_REGISTRO = { giornale: 'Giorno scritto nel giornale', economie: 'Lista in economia aggiunta', riserve: 'Riserva aggiornata' }
export function lvPrAccettaRegistro(pacchetto: string, id: string, quale: Registro): void {
  if (accetta((l) => ACCETTA_REGISTRO[quale](l, pacchetto, id))) toast(DETTO_REGISTRO[quale])
}
/** Tutte quelle di un registro che si possono applicare (le riserve nuove prima, le liste per data). */
export function lvPrAccettaRegistri(pacchetto: string, quale: Registro): void {
  let fatte = 0, restano = 0
  accetta((l) => {
    let x = l
    const pk = l.proposte?.find((p) => p.id === pacchetto)
    const lista = [...(pk?.[quale] ?? [])] as { id: string; numero?: number; data?: string }[]
    if (quale === 'riserve') lista.sort((u, v) => (u.numero == null ? 0 : 1) - (v.numero == null ? 0 : 1))
    for (const r of lista) { try { x = ACCETTA_REGISTRO[quale](x, pacchetto, r.id); fatte++ } catch { restano++ } }
    return x
  })
  toast(`${fatte} accettat${fatte === 1 ? 'a' : 'e'}${restano ? `; ${restano} rest${restano === 1 ? 'a' : 'ano'} da guardare` : ''}`)
}
export const lvPrScartaCantiere = (pacchetto: string, id: string, cosa: 'modifica' | 'misuraSal' | 'atto' | 'giorno' | 'lista' | 'riserva' | 'articolo' | 'analisiModifica' | 'crono' | 'completa' | 'pratica'): void => { scarta((l) => togliDalPacchetto(l, pacchetto, { [cosa]: id }), 'Proposta scartata') }

export function lvPrScarta(pacchetto: string, voce?: string): void {
  scarta((l) => togliProposta(l, pacchetto, voce), voce ? 'Proposta scartata' : 'Proposte scartate')
}

export function lvPrAccettaAnalisi(pacchetto: string, id: string): void {
  if (accetta((l) => accettaAnalisiProposta(l, corrente || null, pacchetto, id).lavoro)) toast('Analisi aggiunta in ANALISI PREZZI')
}
export const lvPrScartaAnalisi = (pacchetto: string, id: string): void => { scarta((l) => togliAnalisiProposta(l, pacchetto, id), 'Analisi scartata') }
export function lvPrAccettaTesto(pacchetto: string, id: string): void {
  if (accetta((l) => accettaTestoProposta(l, pacchetto, id))) toast('Testo accettato: Documenti lo mette nel documento')
}
export const lvPrScartaTesto = (pacchetto: string, id: string): void => { scarta((l) => togliTestoProposta(l, pacchetto, id), 'Testo scartato') }

export function lvPrAccettaCampo(pacchetto: string, id: string): void {
  if (accetta((l) => accettaCampoProposta(l, pacchetto, id))) toast('Dato scritto nel lavoro')
}
export const lvPrScartaCampo = (pacchetto: string, id: string): void => { scarta((l) => togliCampoProposta(l, pacchetto, id), 'Dato scartato') }
/** Tutti i dati del lavoro di un pacchetto (dalla pagina dei dati: le voci restano dove sono). */
export function lvPrAccettaCampi(pacchetto: string): void {
  const p = L.proposte?.find((x) => x.id === pacchetto)
  if (!p?.campi?.length) return
  const n = p.campi.length
  if (accetta((l) => p.campi!.reduce((x, c) => accettaCampoProposta(x, pacchetto, c.id), l))) toast(`${n} dati scritti nel lavoro`)
}
export function lvPrAccettaQE(pacchetto: string, id: string): void {
  const r = revAperta(); if (!r) return
  if (accetta((l) => accettaRigheQEProposta(l, r.id, pacchetto, [id]))) toast(`Riga aggiunta al quadro economico di ${sigla(r.numero)}`)
}
export const lvPrScartaQE = (pacchetto: string, id: string): void => { scarta((l) => togliRigaQEProposta(l, pacchetto, id), 'Riga scartata') }

export function lvPrQta(pacchetto: string, voce: string, valore: string): void {
  const t = valore.trim()
  const q = t ? leggiNumeroTesto(t) : null
  if (t && (q == null || !Number.isFinite(q))) { toast('Quantità non valida'); return }
  aggiorna((l) => correggiProposta(l, pacchetto, voce, q))
}
