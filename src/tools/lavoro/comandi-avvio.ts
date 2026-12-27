/**
 * AVVIARE UN LAVORO dalla pagina iniziale — senza computo.
 *
 * Un lavoro comincia dall'opera e da quello che fa lo studio: pubblica o privata,
 * oggetto, committente, comune, incarico; nel privato anche le prime tappe del
 * percorso (sanatoria, studio di fattibilità, pratica edilizia, esecutivo), che poi
 * si spostano e si aggiungono (shared/lavoro/pratiche.ts). Il computo si aggiunge
 * dopo, in qualunque tappa, se serve: la legge regionale non lo chiede mai.
 * Con Documenti si va al percorso (o alla fase scelta); senza, ai Dati del lavoro.
 */
import {
  type AmbitoNormativo, type Lavoro, type TitoloAbilitativo, AMBITI_NORMATIVI, PROFILI, TITOLI_ABILITATIVI, aggiungiFaseProgetto, aggiungiPratica,
  ambitoAttivo, ambitoDi, datiContabilita, haParte, impostaContabilita, impostaDati, impostaParti, incaricoDi, praticheDi, profiloDi, tappaPratica, titoliPer, titoloNellAmbitoEsiste,
} from '../../shared/lavoro'
import { commessaUsata, leggiPredefiniti, proponiCommessa, scriviPredefiniti } from '../../shared/studio/predefiniti'
import { CON_DOCUMENTI, lvDocumenti } from './ponte-documenti'
import { campo, finestra, scelta, spunta } from './finestre'
import { lvApriDati } from './comandi-xpwe'
import { L, aggiorna, toast } from './stato'

/** C'è Documenti, e questo file lo usa. */
const conDocumenti = (): boolean => CON_DOCUMENTI && haParte(L, 'documenti')

const SANATORIE = TITOLI_ABILITATIVI.filter((t) => t.sanatoria)
const PRATICHE = TITOLI_ABILITATIVI.filter((t) => !t.sanatoria && t.id !== 'libera')
/**
 * Un titolo nella finestra, prima di sapere l'ambito: col nome del FVG e, se diverso,
 * quello nazionale («Edilizia libera asseverata · CILA nel nazionale»).
 */
const opz = (v: typeof TITOLI_ABILITATIVI): [string, string][] => v.map((t) => {
  const naz = titoliPer('nazionale').find((x) => x.id === t.id)
  return [t.id, !naz ? `${t.etichetta} (solo FVG)` : naz.breve !== t.breve ? `${t.breve} · ${naz.breve} nel nazionale` : t.etichetta]
})
/** La scelta dell'ambito normativo: quelli in arrivo si vedono, non si scelgono. */
const opzAmbiti = (): [string, string][] => AMBITI_NORMATIVI.map((a) => [a.id, a.stato === 'attivo' ? `${a.nome} — ${a.legge}` : `${a.nome} — in arrivo`])

/** I dati che tutti e due gli avvii chiedono, già scritti se il lavoro li ha. */
function campiComuni(l: Lavoro, privato: boolean): string {
  // da che cosa comincia lo studio (shared/studio/predefiniti.ts), se il lavoro non dice già altro
  const p = leggiPredefiniti(), profilo = (incaricoDi(l) ? undefined : p.incarico) ?? profiloDi(incaricoDi(l))?.id ?? 'completo'
  const codice = String(l.dati.codice ?? '').trim() || proponiCommessa(p)
  return `${p.commessa ? campo('codice', 'Codice del progetto', codice, 'title="Proposto dalla numerazione dello studio: si può cambiare"') : ''}
    ${campo('oggetto', 'Oggetto dei lavori', String(l.dati.oggetto ?? ''), 'placeholder="Ampliamento di una casa unifamiliare"')}
    ${campo('committente', privato ? 'Committente' : 'Stazione appaltante', String(l.dati.committente ?? ''), `placeholder="${privato ? 'nome e cognome, o ragione sociale' : 'Comune di …'}"`)}
    ${privato ? campo('altri', 'Altri intestatari (separati da «;»)', String((l.dati as Record<string, unknown>).altriIntestatari ?? ''), 'placeholder="comproprietari, titolari della pratica"') : ''}
    ${campo('comune', 'Comune dei lavori', String(l.dati.comune ?? ''))}
    ${scelta('incarico', 'Il mio incarico', PROFILI.map((p) => [p.id, p.titolo]), profilo)}`
}

/** Avviato: il numero della commessa proposto è preso, il prossimo lavoro avrà quello dopo. */
function segnaCommessa(v: Record<string, string>): void {
  const p = leggiPredefiniti(), n = v.codice ? commessaUsata(p, v.codice) : p
  if (n !== p) scriviPredefiniti(n)
}

/** Scrive dati e incarico; l'opera pubblica o privata. */
function scriviComuni(l: Lavoro, v: Record<string, string>, privato: boolean): Lavoro {
  const p = PROFILI.find((x) => x.id === v.incarico)
  let x = impostaDati(l, { ...(v.codice?.trim() ? { codice: v.codice.trim() } : {}), oggetto: v.oggetto.trim(), committente: v.committente.trim(), comune: v.comune.trim(), ...(privato ? { altriIntestatari: (v.altri ?? '').trim() } : {}) })
  x = impostaContabilita(x, { privato: privato || undefined, incarico: !p || p.id === 'completo' ? undefined : { ruoli: [...p.ruoli] } })
  return x
}

/**
 * «Avvia un lavoro privato»: l'opera è privata, e il percorso comincia con le
 * tappe spuntate, nell'ordine in cui sono scritte (poi si spostano a piacere).
 */
/** `da`: la pratica scelta in «Trova», già spuntata; `poi` dice la pagina da aprire, saputa la pratica. */
export async function lvAvviaPrivato(da?: { tipo: TitoloAbilitativo; poi: (pratica: string) => string }): Promise<void> {
  const sanatoria = SANATORIE.some((t) => t.id === da?.tipo)
  const percorso = conDocumenti() ? `
    <h4 class="lv-form__h">Il percorso, per cominciare</h4>
    <p class="lv-nota">Spunta le tappe che fai, nell'ordine di adesso: dopo si spostano, si tolgono e se ne aggiungono altre (tab Pratiche › Il percorso del lavoro, o trascinando le righe nella barra). Il computo è facoltativo in ognuna.</p>
    ${spunta('sanatoria', 'Una sanatoria di quello che c\'è già', sanatoria)}${scelta('tipoSanatoria', 'Titolo della sanatoria', opz(SANATORIE), sanatoria ? da!.tipo : 'pdc-sanatoria')}
    ${spunta('pfte', 'Lo studio di fattibilità per il committente', false)}
    ${spunta('pratica', 'La pratica edilizia dell\'intervento', !sanatoria)}${scelta('tipoPratica', 'Titolo della pratica', opz(PRATICHE), da && !sanatoria ? da.tipo : 'scia')}
    ${spunta('esecutivo', 'Il progetto esecutivo', false)}` : ''
  const v = await finestra('Avvia un lavoro privato', `<p class="lv-nota">Opera privata: il Codice dei contratti non si applica; le pratiche seguono la legge sull'edilizia del posto: il Codice regionale del Friuli Venezia Giulia o il Testo unico nazionale. Niente computo per ora: si aggiunge quando serve.</p>
    ${campiComuni(L, true)}${scelta('ambito', 'Normativa edilizia', opzAmbiti(), (L.contabilita as { ambitoNormativo?: string } | undefined)?.ambitoNormativo ?? leggiPredefiniti().ambito ?? ambitoDi(L))}${percorso}`, 'Avvia')
  if (!v) return
  if (!v.oggetto.trim()) { toast('Scrivi l\'oggetto dei lavori: è il nome del lavoro'); return }
  if (!ambitoAttivo(v.ambito)) { toast('Questa normativa è in arrivo: per ora si sceglie fra Friuli Venezia Giulia, Veneto e nazionale', 5000); return }
  const ambito = v.ambito as AmbitoNormativo
  for (const [k, t] of [['sanatoria', v.tipoSanatoria], ['pratica', v.tipoPratica]] as const) {
    if (v[k] && t && !titoloNellAmbitoEsiste(t as TitoloAbilitativo, ambito)) { toast(`«${TITOLI_ABILITATIVI.find((x) => x.id === t)?.breve}» c'è solo nel Codice regionale del FVG: scegli un altro titolo`, 5000); return }
  }
  aggiorna((l) => {
    let x = impostaContabilita(scriviComuni(l, v, true), { ambitoNormativo: ambito })
    if (!conDocumenti()) return x
    // il percorso parte vuoto: solo le tappe spuntate, in quest'ordine
    x = impostaContabilita(x, { percorso: [] })
    if (v.sanatoria) x = aggiungiPratica(x, v.tipoSanatoria as TitoloAbilitativo).lavoro
    if (v.pfte) x = aggiungiFaseProgetto(x, 'pfte')
    if (v.pratica) x = aggiungiPratica(x, v.tipoPratica as TitoloAbilitativo).lavoro
    if (v.esecutivo) x = aggiungiFaseProgetto(x, 'esecutivo')
    return x
  }, `Lavoro privato avviato: ${v.oggetto.trim()}`)
  segnaCommessa(v)
  // la pratica scelta in «Trova», se nella finestra è rimasta quella
  const p = da && praticheDi(L).find((x) => x.tipo === da.tipo)
  if (conDocumenti()) lvDocumenti(p ? da.poi(p.id) : 'percorso'); else lvApriDati()
}

/**
 * Da «Trova», per tipo di pratica: la pratica entra nel lavoro coi documenti spuntati (`si`) e
 * senza quelli tolti (`no`). In un file ancora vuoto si avvia prima il lavoro privato.
 */
export async function lvAggiungiPratica(tipo: TitoloAbilitativo, si: string[], no: string[]): Promise<void> {
  if (!CON_DOCUMENTI || tipo === 'libera' || !titoloNellAmbitoEsiste(tipo, ambitoDi(L))) return
  const pagina = (id: string): string => `insieme:${JSON.stringify({ si: si.map((v) => `${v}@${id}`), no: no.map((v) => `${v}@${id}`), pagina: `fase:${tappaPratica(id)}` })}`
  const iniziato = !!(L.dati.oggetto || L.revisioni.length || L.contabilita?.incarico || praticheDi(L).length)
  if (!iniziato) { await lvAvviaPrivato({ tipo, poi: pagina }); return }
  if (!datiContabilita(L).privato) { toast('Le pratiche edilizie stanno nei lavori privati: questo è un\'opera pubblica', 5000); return }
  let id = ''
  if (!aggiorna((l) => {
    const p = aggiungiPratica(l, tipo); id = p.id
    const i = incaricoDi(p.lavoro)
    const x = i && !i.ruoli.includes('progettista') ? impostaContabilita(p.lavoro, { incarico: { ...i, ruoli: [...i.ruoli, 'progettista'] } }) : p.lavoro
    return haParte(x, 'documenti') ? x : impostaParti(x, [...(x.parti ?? []), 'documenti'])
  })) return
  lvDocumenti(pagina(id))
}

/**
 * «Avvia un'opera pubblica»: le fasi sono quelle del Codice, nel loro ordine; si
 * sceglie da quale cominciare, e Documenti si apre lì.
 */
export async function lvAvviaPubblico(): Promise<void> {
  const da = conDocumenti() ? scelta('da', 'Si comincia da', [
    ['fase:pfte', 'Progetto di fattibilità tecnica ed economica (PFTE)'],
    ['fase:esecutivo', 'Progetto esecutivo'],
    ['fase:affidamento', 'Affidamento e contratto'],
    ['fase:esecuzione', 'Consegna ed esecuzione (direzione dei lavori)'],
    ['fase:sicurezza', 'Coordinamento della sicurezza in esecuzione'],
  ], 'fase:pfte') : ''
  const v = await finestra('Avvia un\'opera pubblica', `<p class="lv-nota">Opera pubblica: si applica il Codice dei contratti (D.Lgs. 36/2023). Niente computo per ora: si aggiunge quando serve, nella fase che lo chiede.</p>
    ${campiComuni(L, false)}${da}`, 'Avvia')
  if (!v) return
  if (!v.oggetto.trim()) { toast('Scrivi l\'oggetto dei lavori: è il nome del lavoro'); return }
  aggiorna((l) => scriviComuni(l, v, false), `Opera pubblica avviata: ${v.oggetto.trim()}`)
  segnaCommessa(v)
  if (conDocumenti()) lvDocumenti(v.da || 'fase:pfte'); else lvApriDati()
}
