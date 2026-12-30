/**
 * IL PROSSIMO PASSO: la cosa più utile da fare adesso, letta dallo stato vero del lavoro. Una sola,
 * e solo se c'è: la prima di un elenco in ordine d'importanza. Non cambia niente e non blocca
 * niente; il pulsante porta dove si fa. Modulo PURO: `fai` dice che cosa, chi disegna lo collega.
 */
import type { Controllo } from '../lavoro/controlli'
import { haParte } from '../lavoro/parti'
import { contratto, misurata, quantitaVoce, rigaDi, vigente, type Avanzamento, type Lavoro, type Revisione } from '../lavoro/modello'

export type FaiPasso =
  | { cosa: 'dati' } | { cosa: 'partenza' } | { cosa: 'controlli' } | { cosa: 'consegna' } | { cosa: 'promuovi' }
  | { cosa: 'sal' } | { cosa: 'emetti' } | { cosa: 'mostra-contratto' } | { cosa: 'cre' } | { cosa: 'qe' }
  | { cosa: 'apri'; id: string } | { cosa: 'voce'; id: string; per: 'articolo' | 'prezzo' | 'quantita' }
export interface Passo { testo: string; comando: string; fai: FaiPasso }

const voci = (n: number): string => `${n} voc${n === 1 ? 'e' : 'i'}`
const haOggetto = (l: Lavoro): boolean => !!String(l.dati.oggetto ?? '').trim()

/** `controlli`: gli avvisi aperti dell'ultimo esame, o null se non è ancora stato fatto. */
export function prossimoPasso(l: Lavoro, dove: { r?: Revisione | null; a?: Avanzamento | null }, controlli: readonly Controllo[] | null): Passo | null {
  const { r, a } = dove
  if (a) return passoSal(l, a)
  if (!r) return null
  if (r.stato === 'aperta' && r.tipo !== 'contratto') {
    if (!r.voci.length) return r.tipo === 'perizia' ? null : { testo: 'Il computo è vuoto: comincia dalle categorie e dalle lavorazioni tipiche dell\'intervento', comando: 'Partenza guidata…', fai: { cosa: 'partenza' } }
    const art = new Map(r.articoli.map((x) => [x.id, x]))
    const senzaCodice = r.voci.filter((v) => { const x = art.get(v.articolo); return !!x && !x.codice.trim() && x.prezzo == null && x.origine === 'manuale' })
    if (senzaCodice.length) return { testo: `${voci(senzaCodice.length)} col solo titolo: scegli l'articolo dal prezzario`, comando: 'Vai alla prima', fai: { cosa: 'voce', id: senzaCodice[0]!.id, per: 'articolo' } }
    const senzaPrezzo = r.voci.filter((v) => { const x = art.get(v.articolo); return !!x && (x.prezzo == null || x.prezzo === 0) })
    if (senzaPrezzo.length) return { testo: `${voci(senzaPrezzo.length)} senza prezzo: non ${senzaPrezzo.length === 1 ? 'conta' : 'contano'} nel totale`, comando: 'Vai alla prima', fai: { cosa: 'voce', id: senzaPrezzo[0]!.id, per: 'prezzo' } }
    // in perizia una quantità a zero può essere voluta: la voce non si fa più
    const senzaQ = r.tipo === 'perizia' ? [] : r.voci.filter((v) => !v.corpo && !quantitaVoce(v))
    if (senzaQ.length) return { testo: `${voci(senzaQ.length)} ancora da misurare`, comando: 'Vai alla prima', fai: { cosa: 'voce', id: senzaQ[0]!.id, per: 'quantita' } }
    const qui = (controlli ?? []).filter((c) => !c.dove || c.dove === r.id), errori = qui.filter((c) => c.livello === 'errore' && !c.campo)
    if (errori.length) return { testo: `${errori.length} error${errori.length === 1 ? 'e' : 'i'} nel computo da sistemare`, comando: 'Guarda', fai: { cosa: 'controlli' } }
    const mancano = qui.filter((c) => c.livello === 'errore' && c.campo)
    if (mancano.length || !haOggetto(l)) return { testo: mancano.length ? `Dati del lavoro: ${mancano[0]!.testo.replace(/\.$/, '').replace(/^Manca/, 'manca')}${mancano.length > 1 ? `, e altri ${mancano.length - 1}` : ''}` : 'Scrivi l\'oggetto dei lavori: sta in testa a ogni stampa', comando: 'Dati del lavoro', fai: { cosa: 'dati' } }
    const avvisi = qui.filter((c) => c.livello === 'avviso' && !c.campo)
    if (avvisi.length) return { testo: `${avvisi.length === 1 ? 'Un avviso' : `${avvisi.length} avvisi`} da guardare prima ${r.tipo === 'perizia' ? 'di approvare' : 'della consegna'}`, comando: 'Guarda', fai: { cosa: 'controlli' } }
    if (!controlli) return null
    if (r.tipo === 'computo' && !l.contabilita?.privato && !r.qe) return { testo: 'Il computo è completo: manca il quadro economico', comando: 'Quadro economico', fai: { cosa: 'qe' } }
    return { testo: r.tipo === 'perizia' ? 'Niente da segnalare: la perizia si può approvare' : 'Niente da segnalare: la revisione si può chiudere', comando: r.tipo === 'perizia' ? 'Approva…' : 'Chiudi la revisione…', fai: { cosa: 'consegna' } }
  }
  // chiusa: si dice dove si lavora adesso, o che cosa viene dopo
  const aperta = [...l.revisioni].reverse().find((x) => x.stato === 'aperta' && x.tipo !== 'contratto' && x.id !== r.id)
  if (aperta) return { testo: 'Questa revisione è chiusa: si lavora in quella aperta', comando: 'Aprila', fai: { cosa: 'apri', id: aperta.id } }
  // la contabilità non si usa in questo file: dopo la consegna non c'è altro da proporre
  if (!haParte(l, 'contabilita')) return null
  const c = contratto(l)
  if (!c) return r.tipo === 'computo' ? { testo: 'Consegnato. Con l\'offerta dell\'impresa diventa contratto', comando: 'Contratto…', fai: { cosa: 'promuovi' } } : null
  const ultimo = [...l.avanzamenti].sort((x, y) => x.ordine - y.ordine).pop()
  if (!ultimo) return c.stato === 'chiusa' && vigente(l)?.id === r.id ? { testo: 'Contratto in vigore: a lavori cominciati si apre il primo SAL', comando: 'SAL n. 1…', fai: { cosa: 'sal' } } : null
  if (ultimo.stato === 'bozza') return { testo: 'C\'è un avanzamento in bozza', comando: 'Aprilo', fai: { cosa: 'apri', id: ultimo.id } }
  return null
}

function passoSal(l: Lavoro, a: Avanzamento): Passo | null {
  const ultimo = !l.avanzamenti.some((x) => x.ordine > a.ordine)
  if (a.stato === 'bozza') {
    if (a.tipo === 'cre') return { testo: 'Rileggi la relazione, poi il certificato si approva', comando: 'Approva…', fai: { cosa: 'emetti' } }
    const r = l.revisioni.find((x) => x.id === a.leggeDa)
    const fatte = r ? r.voci.filter((v) => misurata(rigaDi(a, v.id))).length : 0
    if (!fatte) return { testo: 'Ancora nessuna misura: scrivi l\'eseguito sulle voci del contratto', comando: 'Tutto il contratto', fai: { cosa: 'mostra-contratto' } }
    return { testo: `${fatte === 1 ? '1 voce misurata' : `${fatte} voci misurate`}. Quando le misure sono complete, si emette`, comando: 'Emetti…', fai: { cosa: 'emetti' } }
  }
  if (!ultimo) return null
  if (a.tipo === 'salFinale') return { testo: 'Stato finale emesso: resta il certificato di regolare esecuzione', comando: 'CRE…', fai: { cosa: 'cre' } }
  return a.tipo === 'sal' ? { testo: `SAL n. ${a.n} emesso. Quando i lavori vanno avanti, si apre il successivo`, comando: `SAL n. ${a.n + 1}…`, fai: { cosa: 'sal' } } : null
}
