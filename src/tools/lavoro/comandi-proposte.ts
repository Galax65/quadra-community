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
  accettaCampoProposta, accettaRigheQEProposta, campoLavoro, testoValoreCampo, togliCampoProposta, togliRigaQEProposta, valoreCampo, type PropostaAnalisi, type PropostaRigaAnalisi, type PropostaTesto, type PropostaVoce, type Revisione, type RigaPerProposta,
  accettaAnalisiProposta, accettaPacchetto, accettaProposta, accettaTestoProposta, aggiungiPacchetto, analisiDaProposta, analisiDiProposta, analisiSole,
  correggiProposta, fonteProposta, fonteRiga, misureTavolaMancanti, proposteDi, quantitaProposta, sigla, testiDi, testiSoli,
  togliAnalisiProposta, togliProposta, togliTestoProposta, trovaMisuraTavola,
  type Avanzamento, type PropostaAtto, type PropostaMisuraSal, type PropostaModifica,
  accettaAtto, accettaCantiere, accettaMisuraSal, accettaModifica, descriviAtto, descriviMisuraSal, descriviModifica,
  applicaAtto, erroreAtto, erroreMisuraSal, erroreModifica, type PacchettoProposte as Pk,
  accettaArticolo, accettaCrono, accettaTuttoCrono, descriviArticolo, descriviCrono, erroreArticolo, erroreCrono, applicaCrono, type PropostaArticolo, type PropostaCrono,
  accettaCompleta, descriviCompleta, erroreCompleta, type PropostaCompleta, accettaPratica, descriviPratica, errorePratica,
  accettaGiorno, accettaLista, accettaRiserva, applicaRiserva, type PropostaRiserva, descriviGiorno, descriviLista, descriviRiserva, erroreGiorno, erroreLista, erroreRiserva, contaRegistri, revisioneDelleModifiche, togliDalPacchetto,
} from '../../shared/lavoro'
import { testoValore } from '../../shared/tavole/tavole'
import { fonteDellaRiga } from '../../shared/compositore/analisi-prezzi'
import { caricaPrezzario } from '../../shared/prezzari/carica'
import { apri } from './main'
import { eur, fmt } from './schermata'
import { L, aggiorna, corrente, esc, toast } from './stato'
import { CON_DOCUMENTI } from './ponte-documenti'

/** Cerca il codice nei prezzari: quello indicato dalla proposta, poi quelli del lavoro. */
async function trovaNeiPrezzari(v: { codice?: string; prezzario?: string }, ids: string[]): Promise<RigaPerProposta | null> {
  const c = v.codice?.trim().toLowerCase()
  if (!c) return null
  for (const id of ids) {
    try {
      const righe = await caricaPrezzario(id)
      const r = righe.find((x) => x.codice.trim().toLowerCase() === c)
      if (r) { v.prezzario = id; return { codice: r.codice, desc_short: r.desc_short, declaratoria: r.declaratoria, um: r.um, prezzo: r.prezzo, ...(r.ru ? { ru: r.ru } : {}) } }
    } catch { /* un prezzario che non c'è più: si passa al prossimo */ }
  }
  return null
}

/** Quello che si rivede sopra il computo: voci, analisi, testi, dati, QE e le modifiche alle voci. */
const conta = (p: PacchettoProposte): number => p.voci.length + analisiSole(p).length + testiSoli(p).length + (p.campi?.length ?? 0) + (p.qe?.length ?? 0) + (p.modifiche?.length ?? 0) + (p.articoli?.length ?? 0)
/** Un pacchetto che propone solo dati del lavoro: si rivede nella pagina dei dati. */
const soloCampi = (p: PacchettoProposte): boolean => !!p.campi?.length && !p.voci.length && !p.analisi?.length && !p.testi?.length && !p.qe?.length && !p.modifiche?.length && !p.articoli?.length

/** Un pacchetto arrivato: si cercano i codici, poi entra nel lavoro e si apre la revisione a cui va. */
export async function riceviProposte(p: PacchettoProposte): Promise<void> {
  if ((L.proposte ?? []).some((x) => x.id === p.id)) return
  const r = p.revisione ? L.revisioni.find((x) => x.id === p.revisione) : null
  const ids = [...new Set(L.prezzari.map((x) => x.id))]
  const nellElenco = (c: string): boolean => !!r?.articoli.some((a) => a.codice.trim().toLowerCase() === c.trim().toLowerCase())
  const cerca = async (x: PropostaVoce | PropostaRigaAnalisi): Promise<void> => {
    if (!x.codice || nellElenco(x.codice)) return
    x.trovata = await trovaNeiPrezzari(x, [...new Set([...(x.prezzario ? [x.prezzario] : []), ...ids])])
  }
  for (const v of p.voci) await cerca(v)
  for (const a of p.analisi ?? []) for (const rg of a.righe) await cerca(rg)
  if (!aggiorna((l) => aggiungiPacchetto(l, p))) return
  // dove si rivede: il primo posto si apre, gli altri si dicono
  const rm = p.modifiche?.length ? revisioneDelleModifiche(L, p) : null
  const n = conta(p) + (p.misureSal?.length ?? 0) + (p.atti?.length ?? 0) + (p.completa?.length ?? 0) + (p.pratiche?.length ?? 0) + contaRegistri(p) + (p.crono?.length ?? 0)
  const posti: [string, () => void][] = []
  if (soloCampi(p) || (p.pratiche?.length && !conta(p))) posti.push(['nei dati del lavoro', () => { if (corrente !== '§dati') apri('dati') }])
  else if (conta(p)) posti.push(['sopra il computo', () => { const qui = r ?? rm; if (qui && corrente !== qui.id) apri(qui.id) }])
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

const DA: Record<string, string> = { elenco: 'dall\'elenco del lavoro', prezzario: 'dal prezzario', np: 'nuovo prezzo, da prezzare', analisi: 'nuovo prezzo da analisi' }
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
    <summary>${esc(DOCUMENTI_SPECIFICA[t.documento])}: <b>${esc(t.titolo)}</b>${solo ? `<span class="lv-pr__az">${scrive ? `<button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="event.preventDefault();lvPrAccettaTesto(${args})" title="Il testo entra nel lavoro: Documenti lo mette nel documento">✓ Accetta</button>` : ''}<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="event.preventDefault();lvPrScartaTesto(${args})" title="Scarta il testo">✕</button></span>` : ''}</summary>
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
  if (v.misure?.length) out.push(`${v.misure.length} rig${v.misure.length === 1 ? 'a' : 'he'} scritt${v.misure.length === 1 ? 'a' : 'e'} dall'assistente, da controllare${v.misure.some((m) => m.descrizione) ? `: ${esc(v.misure.map((m) => m.descrizione).filter(Boolean).join(', '))}` : ''}`)
  return out.length ? `<small class="lv-pr__mis">${out.join('<br>')}</small>` : ''
}

function rigaProposta(r: Revisione, p: PacchettoProposte, v: PropostaVoce, scrive: boolean): string {
  const an = analisiDiProposta(p, v)
  const f = fonteProposta(L, r.id, v)
  const tipo = an ? 'analisi' : f.tipo
  const descr = an ? an.descrizione : f.tipo === 'elenco' ? f.articolo.descrizione : f.tipo === 'prezzario' ? f.riga.desc_short : (v.descrizione || v.codice || '')
  const um = an ? an.um : f.tipo === 'elenco' ? f.articolo.um : f.tipo === 'prezzario' ? f.riga.um : (v.um || 'cad')
  const prezzo = an ? analisiDaProposta(L, r.id, an).prezzo : f.tipo === 'elenco' ? f.articolo.prezzo : f.tipo === 'prezzario' ? f.riga.prezzo : null
  const q = quantitaProposta(v, L)
  const codice = an ? (an.codice || 'AP') : f.tipo === 'np' ? (v.codice ? `${v.codice} → NP` : 'NP') : f.tipo === 'elenco' ? f.articolo.codice : f.riga.codice
  const testi = testiDi(p, v.id)
  const args = `'${esc(p.id)}','${esc(v.id)}'`
  const cosa = [an ? 'l\'analisi' : '', testi.length ? `${testi.length === 1 ? 'il testo' : `i ${testi.length} testi`} per i documenti` : ''].filter(Boolean).join(' e ')
  return `<tr class="lv-pr__riga${tipo === 'np' ? ' is-np' : ''}">
    <td class="lv-pr__cod">${esc(codice)}</td>
    <td class="lv-pr__descr"><span>${esc(descr)}</span><small>${esc(DA[tipo])}${v.categoria ? ` · ${esc(v.categoria)}` : ''}</small>${v.nota ? `<small class="lv-pr__nota">«${esc(v.nota)}»</small>` : ''}${dettaglioMisure(v)}${an ? dettaglioAnalisi(r, an) : ''}${testi.map((t) => dettaglioTesto(p, t, scrive, false)).join('')}</td>
    <td class="lv-pr__um">${esc(um)}</td>
    <td class="lv-pr__q">${scrive ? `<input class="lv-pr__in" inputmode="decimal" value="${esc(fmt(q, 3).replace(/,?0+$/, ''))}" onchange="lvPrQta(${args},this.value)" aria-label="Quantità proposta">` : esc(fmt(q, 3))}</td>
    <td class="lv-pr__imp">${prezzo == null ? '—' : esc(eur(prezzo))}</td>
    <td class="lv-pr__az">${scrive ? `<button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="lvPrAccetta(${args})" title="La voce entra in fondo al computo${cosa ? `, con ${cosa}` : ''}">✓ Accetta</button>` : ''}<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvPrScarta(${args})" title="Scarta la proposta${cosa ? `, con ${cosa}` : ''}">✕</button></td>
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
    <td class="lv-pr__az">${scrive ? `<button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="lvPrAccettaAnalisi(${args})" title="L'analisi entra in ANALISI PREZZI">✓ Accetta</button>` : ''}<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvPrScartaAnalisi(${args})" title="Scarta l'analisi">✕</button></td>
  </tr>`
}

/** Che cosa porta con sé il pacchetto oltre alle voci: «1 analisi e 2 testi per i documenti». */
function conCosa(p: PacchettoProposte): string {
  const a = (p.analisi ?? []).length, t = (p.testi ?? []).length, c = (p.campi ?? []).length, q = (p.qe ?? []).length
  const m = (p.modifiche ?? []).length, ar = (p.articoli ?? []).length
  const parti = [m ? `${m} modific${m === 1 ? 'a' : 'he'} a voci del computo` : '', ar ? `${ar} correzion${ar === 1 ? 'e' : 'i'} all'elenco prezzi` : '', a ? `${a} analisi prezzi` : '', t ? `${t} test${t === 1 ? 'o' : 'i'} per i documenti` : '', c ? `${c} dat${c === 1 ? 'o' : 'i'} del lavoro` : '', q ? `${q} rig${q === 1 ? 'a' : 'he'} del quadro economico` : ''].filter(Boolean)
  return parti.length > 1 ? `${parti.slice(0, -1).join(', ')} e ${parti.at(-1)}` : parti[0] ?? ''
}

/** Un dato del lavoro proposto: com'è adesso e come sarebbe. */
function rigaCampo(p: PacchettoProposte, c: PropostaCampo): string {
  const k = campoLavoro(c.campo)!
  const ora = valoreCampo(L, c.campo)
  const args = `'${esc(p.id)}','${esc(c.id)}'`
  return `<tr class="lv-pr__riga lv-pr__campo">
    <td class="lv-pr__cod">${esc(k.gruppo)}</td>
    <td class="lv-pr__descr"><span>${esc(k.etichetta)}: <b>${esc(testoValoreCampo(k, c.valore))}</b></span><small>${ora == null ? 'ora vuoto' : `<span class="lv-pr__warn">sostituisce</span> «${esc(testoValoreCampo(k, ora))}»`}${c.nota ? ` · ${esc(c.nota)}` : ''}</small></td>
    <td></td><td></td><td></td>
    <td class="lv-pr__az"><button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="lvPrAccettaCampo(${args})" title="Scrive il valore nei dati del lavoro">✓ Accetta</button><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvPrScartaCampo(${args})" title="Scarta il valore">✕</button></td>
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
    <td class="lv-pr__az"><button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="lvPrAccettaQE(${args})" title="La riga entra in fondo alle somme a disposizione del quadro economico">✓ Accetta</button><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvPrScartaQE(${args})" title="Scarta la riga">✕</button></td>
  </tr>`
}

/* ── le proposte di cantiere (proposte-cantiere.ts) ───────────────────── */

const bottoni = (accetta: string, scarta: string, errore: string | null, titolo: string): string =>
  `<td class="lv-pr__az"><button class="ehb-btn ehb-btn--sm ehb-btn--accent" onclick="${accetta}"${errore ? ' disabled' : ''} title="${esc(errore ?? titolo)}">✓ Accetta</button><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="${scarta}" title="Scarta la proposta">✕</button></td>`
const nota = (n?: string, errore?: string | null): string => `${n ? ` · ${esc(n)}` : ''}${errore ? ` · <span class="lv-pr__warn">${esc(errore)}</span>` : ''}` // dopo un testo che c'è sempre

/** Una voce che c'è già, cambiata (o tolta): com'è e come sarebbe. */
function rigaModifica(r: Revisione, p: PacchettoProposte, m: PropostaModifica): string {
  const rev = revisioneDelleModifiche(L, p)?.id ?? null
  const d = descriviModifica(L, rev, m), e = erroreModifica(L, rev === r.id ? rev : null, m)
  const args = `'${esc(p.id)}','${esc(m.id)}'`
  return `<tr class="lv-pr__riga lv-pr__modifica">
    <td class="lv-pr__cod">${m.togli ? 'togli' : 'cambia'}</td>
    <td class="lv-pr__descr"><span>${esc(d.voce)}</span><small>ora ${esc(d.ora)} → <b>${esc(d.dopo)}</b>${nota(m.nota, e)}</small></td>
    <td></td><td></td><td></td>
    ${bottoni(`lvPrAccettaModifica(${args})`, `lvPrScartaCantiere(${args},'modifica')`, e, m.togli ? 'Toglie la voce dal computo' : 'Cambia la voce nel computo')}
  </tr>`
}

/** Un articolo dell'elenco prezzi corretto: vale per tutte le voci che lo usano. */
function rigaArticolo(r: Revisione, p: PacchettoProposte, a: PropostaArticolo): string {
  const rev = revisioneDelleModifiche(L, p)?.id ?? null
  const d = descriviArticolo(L, rev, a), e = erroreArticolo(L, rev === r.id ? rev : null, a)
  const args = `'${esc(p.id)}','${esc(a.id)}'`
  return `<tr class="lv-pr__riga"><td class="lv-pr__cod">elenco</td>
    <td class="lv-pr__descr"><span>${esc(d.articolo)}</span><small><b>${esc(d.cambia.join(' · '))}</b>${nota(a.nota, e)}</small></td><td></td><td></td><td></td>
    ${bottoni(`lvPrAccettaArticolo(${args})`, `lvPrScartaCantiere(${args},'articolo')`, e, "Cambia l'articolo nell'elenco prezzi: vale per tutte le voci che lo usano")}</tr>`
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

/** Le misure proposte per un SAL in bozza, sopra il suo libretto (vuoto se non ce ne sono). */
export function proposteSalHtml(a: Avanzamento): string {
  return (L.proposte ?? []).map((p) => {
    const ss = (p.misureSal ?? []).filter((s) => s.avanzamento === a.id)
    if (!ss.length) return ''
    const righe = ss.map((s: PropostaMisuraSal) => {
      const d = descriviMisuraSal(L, s), e = erroreMisuraSal(L, s)
      const args = `'${esc(p.id)}','${esc(s.id)}'`
      return `<tr class="lv-pr__riga"><td class="lv-pr__cod">eseguito</td>
        <td class="lv-pr__descr"><span>${esc(d.voce)}</span><small><b>${esc(d.dopo)}</b>${nota(s.nota, e)}</small></td><td></td><td></td><td></td>
        ${bottoni(`lvPrAccettaMisuraSal(${args})`, `lvPrScartaCantiere(${args},'misuraSal')`, e, 'Scrive l\'eseguito nel libretto di questo SAL')}</tr>`
    }).join('')
    return `<div class="lv-pr" role="region" aria-label="Misure proposte dall'assistente">${testaCantiere(p, `${ss.length === 1 ? 'una misura' : `${ss.length} misure`} dell'eseguito`, ss.length)}<table class="lv-pr__tab"><tbody>${righe}</tbody></table></div>`
  }).join('')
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
  return pacchetti.map((p) => {
    const n = conta(p), sole = analisiSole(p), soli = testiSoli(p)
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
    <table class="lv-pr__tab"><tbody>${p.voci.map((v) => rigaProposta(r, p, v, scrive)).join('')}${sole.map((a) => rigaAnalisi(r, p, a, scrive)).join('')}${(p.qe ?? []).map((q) => rigaQE(p, q)).join('')}${(p.campi ?? []).map((c) => rigaCampo(p, c)).join('')}${(p.modifiche ?? []).map((m) => rigaModifica(r, p, m)).join('')}${(p.articoli ?? []).map((a) => rigaArticolo(r, p, a)).join('')}</tbody></table>
    ${soli.length ? `<div class="lv-pr__soli">${soli.map((t) => dettaglioTesto(p, t, scrive, true)).join('')}</div>` : ''}
  </div>`
  }).join('')
}

/* ── i comandi ────────────────────────────────────────────────────────── */

const revAperta = (): Revisione | null => L.revisioni.find((x) => x.id === corrente) ?? null
const voceDi = (pacchetto: string, voce: string): PropostaVoce | undefined => L.proposte?.find((p) => p.id === pacchetto)?.voci.find((v) => v.id === voce)

export function lvPrAccetta(pacchetto: string, voce: string): void {
  const r = revAperta(); const v = voceDi(pacchetto, voce)
  if (!r || !v) return
  const p = L.proposte?.find((x) => x.id === pacchetto)
  const t = p ? testiDi(p, voce).length : 0
  if (aggiorna((l) => accettaProposta(l, r.id, pacchetto, v, fonteProposta(l, r.id, v)).lavoro)) {
    toast(`Voce aggiunta in fondo al computo${p && analisiDiProposta(p, v) ? ', con la sua analisi' : ''}${t ? `; ${t === 1 ? 'il testo va' : `${t} testi vanno`} nei documenti` : ''}`)
  }
}

export function lvPrAccettaTutte(pacchetto: string): void {
  const r = revAperta()
  if (!r) return
  let esito: ReturnType<typeof accettaPacchetto> | null = null
  if (aggiorna((l) => {
    esito = accettaPacchetto(l, r.id, pacchetto)
    // le modifiche alle voci di questa revisione, quelle che si possono applicare
    let x = esito.lavoro, m = 0
    for (const mo of l.proposte?.find((p) => p.id === pacchetto)?.modifiche ?? []) { try { x = accettaModifica(x, pacchetto, mo.id); m++ } catch { /* resta, col suo errore */ } }
    for (const ar of l.proposte?.find((p) => p.id === pacchetto)?.articoli ?? []) { try { x = accettaArticolo(x, pacchetto, ar.id); m++ } catch { /* resta, col suo errore */ } }
    esito = { ...esito, lavoro: x, modifiche: m } as typeof esito
    return x
  }) && esito) {
    const e = esito as ReturnType<typeof accettaPacchetto>
    const mo = (e as { modifiche?: number }).modifiche ?? 0
    toast([e.voci ? `${e.voci} ${e.voci === 1 ? 'voce' : 'voci'} nel computo` : '', mo ? `${mo} ${mo === 1 ? 'voce o articolo cambiato' : 'voci e articoli cambiati'}` : '', e.analisi ? `${e.analisi} analisi in ANALISI PREZZI` : '', e.testi ? `${e.testi} test${e.testi === 1 ? 'o' : 'i'} per i documenti` : '', e.campi ? `${e.campi} dat${e.campi === 1 ? 'o' : 'i'} del lavoro` : '', e.qe ? `${e.qe} rig${e.qe === 1 ? 'a' : 'he'} nel quadro economico` : ''].filter(Boolean).join(', '))
  }
}

export function lvPrAccettaModifica(pacchetto: string, id: string): void {
  if (aggiorna((l) => accettaModifica(l, pacchetto, id))) toast('Voce cambiata nel computo')
}
export function lvPrAccettaMisuraSal(pacchetto: string, id: string): void {
  if (aggiorna((l) => accettaMisuraSal(l, pacchetto, id))) toast('Eseguito scritto nel libretto')
}
export function lvPrAccettaAtto(pacchetto: string, id: string): void {
  if (aggiorna((l) => accettaAtto(l, pacchetto, id))) toast('Atto scritto nel lavoro')
}
/** Accetta le misure del SAL e gli atti del pacchetto che si possono applicare; le altre restano. */
export function lvPrAccettaCantiere(pacchetto: string): void {
  let e: { accettate: number; restano: number } | null = null
  if (aggiorna((l) => { const x = accettaCantiere(l, pacchetto); e = x; return x.lavoro }) && e) {
    const { accettate, restano } = e as { accettate: number; restano: number }
    toast(`${accettate} accettat${accettate === 1 ? 'a' : 'e'}${restano ? `; ${restano} rest${restano === 1 ? 'a' : 'ano'} da guardare` : ''}`)
  }
}
export function lvPrAccettaCompleta(pacchetto: string, id: string): void {
  if (aggiorna((l) => accettaCompleta(l, pacchetto, id))) toast('Atto completato: il documento prende i dati')
}
export function lvPrAccettaPratica(pacchetto: string, id: string): void {
  if (aggiorna((l) => accettaPratica(l, pacchetto, id))) toast('Pratica scritta nel lavoro')
}
export function lvPrAccettaArticolo(pacchetto: string, id: string): void {
  if (aggiorna((l) => accettaArticolo(l, pacchetto, id))) toast('Articolo corretto nell\'elenco prezzi')
}
export function lvPrAccettaCrono(pacchetto: string, id: string): void {
  if (aggiorna((l) => accettaCrono(l, pacchetto, id))) toast('Cronoprogramma aggiornato')
}
export function lvPrAccettaTuttoCrono(pacchetto: string): void {
  let e: { accettate: number; restano: number } | null = null
  if (aggiorna((l) => { const x = accettaTuttoCrono(l, pacchetto); e = x; return x.lavoro }) && e) {
    const { accettate, restano } = e as { accettate: number; restano: number }
    toast(`${accettate} accettat${accettate === 1 ? 'a' : 'e'}${restano ? `; ${restano} rest${restano === 1 ? 'a' : 'ano'} da guardare` : ''}`)
  }
}

const ACCETTA_REGISTRO = { giornale: accettaGiorno, economie: accettaLista, riserve: accettaRiserva }
const DETTO_REGISTRO = { giornale: 'Giorno scritto nel giornale', economie: 'Lista in economia aggiunta', riserve: 'Riserva aggiornata' }
export function lvPrAccettaRegistro(pacchetto: string, id: string, quale: Registro): void {
  if (aggiorna((l) => ACCETTA_REGISTRO[quale](l, pacchetto, id))) toast(DETTO_REGISTRO[quale])
}
/** Tutte quelle di un registro che si possono applicare (le riserve nuove prima, le liste per data). */
export function lvPrAccettaRegistri(pacchetto: string, quale: Registro): void {
  let fatte = 0, restano = 0
  aggiorna((l) => {
    let x = l
    const pk = l.proposte?.find((p) => p.id === pacchetto)
    const lista = [...(pk?.[quale] ?? [])] as { id: string; numero?: number; data?: string }[]
    if (quale === 'riserve') lista.sort((u, v) => (u.numero == null ? 0 : 1) - (v.numero == null ? 0 : 1))
    for (const r of lista) { try { x = ACCETTA_REGISTRO[quale](x, pacchetto, r.id); fatte++ } catch { restano++ } }
    return x
  })
  toast(`${fatte} accettat${fatte === 1 ? 'a' : 'e'}${restano ? `; ${restano} rest${restano === 1 ? 'a' : 'ano'} da guardare` : ''}`)
}
export const lvPrScartaCantiere = (pacchetto: string, id: string, cosa: 'modifica' | 'misuraSal' | 'atto' | 'giorno' | 'lista' | 'riserva' | 'articolo' | 'crono' | 'completa' | 'pratica'): void => { aggiorna((l) => togliDalPacchetto(l, pacchetto, { [cosa]: id }), 'Proposta scartata') }

export function lvPrScarta(pacchetto: string, voce?: string): void {
  aggiorna((l) => togliProposta(l, pacchetto, voce), voce ? 'Proposta scartata' : 'Proposte scartate')
}

export function lvPrAccettaAnalisi(pacchetto: string, id: string): void {
  if (aggiorna((l) => accettaAnalisiProposta(l, corrente || null, pacchetto, id).lavoro)) toast('Analisi aggiunta in ANALISI PREZZI')
}
export const lvPrScartaAnalisi = (pacchetto: string, id: string): void => { aggiorna((l) => togliAnalisiProposta(l, pacchetto, id), 'Analisi scartata') }
export function lvPrAccettaTesto(pacchetto: string, id: string): void {
  if (aggiorna((l) => accettaTestoProposta(l, pacchetto, id))) toast('Testo accettato: Documenti lo mette nel documento')
}
export const lvPrScartaTesto = (pacchetto: string, id: string): void => { aggiorna((l) => togliTestoProposta(l, pacchetto, id), 'Testo scartato') }

export function lvPrAccettaCampo(pacchetto: string, id: string): void {
  if (aggiorna((l) => accettaCampoProposta(l, pacchetto, id))) toast('Dato scritto nel lavoro')
}
export const lvPrScartaCampo = (pacchetto: string, id: string): void => { aggiorna((l) => togliCampoProposta(l, pacchetto, id), 'Dato scartato') }
/** Tutti i dati del lavoro di un pacchetto (dalla pagina dei dati: le voci restano dove sono). */
export function lvPrAccettaCampi(pacchetto: string): void {
  const p = L.proposte?.find((x) => x.id === pacchetto)
  if (!p?.campi?.length) return
  const n = p.campi.length
  if (aggiorna((l) => p.campi!.reduce((x, c) => accettaCampoProposta(x, pacchetto, c.id), l))) toast(`${n} dati scritti nel lavoro`)
}
export function lvPrAccettaQE(pacchetto: string, id: string): void {
  const r = revAperta(); if (!r) return
  if (aggiorna((l) => accettaRigheQEProposta(l, r.id, pacchetto, [id]))) toast(`Riga aggiunta al quadro economico di ${sigla(r.numero)}`)
}
export const lvPrScartaQE = (pacchetto: string, id: string): void => { aggiorna((l) => togliRigaQEProposta(l, pacchetto, id), 'Riga scartata') }

export function lvPrQta(pacchetto: string, voce: string, valore: string): void {
  const t = valore.trim()
  const q = t ? leggiNumeroTesto(t) : null
  if (t && (q == null || !Number.isFinite(q))) { toast('Quantità non valida'); return }
  aggiorna((l) => correggiProposta(l, pacchetto, voce, q))
}
