/**
 * FRA LE PARTI DEL LAVORO: cronoprogramma, PSC, quadro economico e contratto devono raccontare lo
 * stesso computo. Quello che Quadra calcola da sé (gli importi del quadro economico, i prezzi delle
 * analisi) ha già le sue regole; qui c'è quello che si scrive o si sceglie in un posto e può restare
 * indietro. Modulo PURO.
 */
import type { Trovato } from '../lavoro/controlli'
import { datiContabilita } from '../lavoro/contabilita'
import { contenutoRevisione, cronoDi, cronoLavoro, revisioneCosti, revisioneCrono } from '../lavoro/cronoprogramma'
import { contratto, importiContratto, importiRevisione, sigla, type Lavoro } from '../lavoro/modello'
import { uominiGiorno } from '../lavoro/psc'
import { type Taratura, accesa, parametro } from './regole'
import { REGISTRO_LAVORO } from './regole-lavoro'
import { DUE } from './testo'

const elenco = (nomi: string[], n = 4): string => `${nomi.slice(0, n).map((x) => `«${x}»`).join(', ')}${nomi.length > n ? ` e altre ${nomi.length - n}` : ''}`

function controlliCrono(l: Lavoro, t?: Taratura): Trovato[] {
  if (!l.cronoprogramma) return []
  const c = cronoDi(l), r = revisioneCrono(l, c), e = cronoLavoro(l)
  if (!r || !e) return []
  const out: Trovato[] = [], base = { area: 'cronoprogramma' as const, dove: r.id }
  // 1. scelto a mano su una revisione, e dopo ne è nata un'altra della stessa fase
  const dopo = c.revisione ? [...l.revisioni].sort((a, b) => b.ordine - a.ordine)
    .find((x) => x.ordine > r.ordine && x.tipo === r.tipo && x.fase === r.fase && contenutoRevisione(x).lavorazioni > 0) : undefined
  if (dopo) {
    const a = importiRevisione(r).lavori, b = importiRevisione(dopo).lavori
    out.push({ ...base, regola: 'crono.revisione-superata', livello: 'avviso', testo: `Il cronoprogramma legge ${sigla(r.numero)} (lavori ${DUE.format(a)} €), ma c'è ${sigla(dopo.numero)}${Math.abs(a - b) < 0.005 ? ', con lo stesso importo' : ` (${DUE.format(b)} €)`}.` })
  }
  // 2. fasi legate a un gruppo che nel computo non c'è più
  const orfane = e.righe.filter((x) => x.orfana)
  if (orfane.length) out.push({ ...base, regola: 'crono.fase-senza-computo', livello: 'avviso', testo: `Cronoprogramma: ${orfane.length === 1 ? 'una fase legge' : `${orfane.length} fasi leggono`} una parte del computo che non c'è più: ${elenco(orfane.map((x) => x.titolo))}.` })
  // 3. fasi con un importo e senza durata: solo se il cronoprogramma si è cominciato a riempire
  const ferme = e.righe.filter((x) => !x.orfana && x.importo > 0 && x.durata == null)
  if (ferme.length && ferme.length < e.righe.length) out.push({ ...base, regola: 'crono.fase-senza-durata', livello: 'nota', testo: `Cronoprogramma: ${ferme.length === 1 ? 'una fase non ha' : `${ferme.length} fasi non hanno`} una durata: ${elenco(ferme.map((x) => x.titolo))}.` })
  // 4. più lungo del tempo utile
  const utili = datiContabilita(l).giorniUtili
  if (utili && e.giorniNaturali != null && e.giorniNaturali > utili) out.push({ ...base, regola: 'crono.oltre-i-giorni-utili', livello: 'avviso', testo: `Il cronoprogramma dura ${e.giorniNaturali} giorni naturali e consecutivi, ma il tempo utile scritto nel lavoro è di ${utili}.` })
  // 5. uomini-giorno: dalla manodopera del computo e dalle squadre
  const regola = REGISTRO_LAVORO.get('psc.uomini-giorno')!, u = uominiGiorno(l, e), soglia = parametro(regola, 'scarto', t)
  if (u.b && u.c && u.scostamento != null && Math.abs(u.scostamento) * 100 > soglia) out.push({ ...base, regola: regola.id, livello: regola.livello, testo: `Uomini-giorno: ${u.b} dalla manodopera del computo, ${u.c} da durate e squadre del cronoprogramma (${u.scostamento > 0 ? '+' : ''}${Math.round(u.scostamento * 100)}%).` })
  return out
}

/** Il PSC può leggere i costi della sicurezza da un computo suo (il coordinatore): devono essere quelli del computo dei lavori e del suo quadro economico. */
function controlliSicurezza(l: Lavoro): Trovato[] {
  const r = revisioneCrono(l), rc = revisioneCosti(l)
  if (!r || !rc || r.id === rc.id) return []
  const a = importiRevisione(r).sicurezza, b = importiRevisione(rc).sicurezza
  if (Math.abs(a - b) < 0.005 || (!a && !r.qe)) return []
  return [{ regola: 'psc.sicurezza-diversa', livello: 'avviso', area: 'cronoprogramma', dove: rc.id, che: r.id, testo: `Costi della sicurezza: nel PSC ${DUE.format(b)} € (da ${sigla(rc.numero)}), nel computo dei lavori${r.qe ? ' e nel suo quadro economico' : ''} ${DUE.format(a)} € (${sigla(r.numero)}).` }]
}

/** L'importo scritto nel contratto e quello che esce da prezzi e ribasso: un centesimo di arrotondamento va bene, un euro no. */
function controlliContratto(l: Lavoro): Trovato[] {
  const c = contratto(l), scritto = datiContabilita(l).importoOfferta
  if (!c || !scritto || c.contratto?.libero) return []
  const i = importiContratto(c), calcolato = Math.round((i.contrattuale - i.sicurezza) * 100) / 100
  if (Math.abs(calcolato - scritto) <= 1) return []
  return [{ regola: 'contratto.importo-diverso', livello: 'avviso', area: 'contratto', campo: 'contabilita.importoOfferta', dati: `${scritto} ${calcolato}`, testo: `Il contratto dice ${DUE.format(scritto)} € di lavori, ma prezzi, quantità e ribasso danno ${DUE.format(calcolato)} €.` }]
}

export function controlliParti(l: Lavoro, t?: Taratura): Trovato[] {
  const crono = ['crono.revisione-superata', 'crono.fase-senza-computo', 'crono.fase-senza-durata', 'crono.oltre-i-giorni-utili', 'psc.uomini-giorno'].some((x) => accesa(REGISTRO_LAVORO.get(x)!, t))
  return [...(crono ? controlliCrono(l, t) : []), ...controlliSicurezza(l), ...controlliContratto(l)]
}
