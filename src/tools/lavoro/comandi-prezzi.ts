/**
 * COMANDI — i prezzi dell'elenco (variazione, prezzario, nuovi prezzi, confronto) e la libreria personale.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { leggiNumeroTesto } from '../../shared/campo-numero'
import { aggiungiALibreria, leggiLibreria, scriviLibreria, testoLibreria } from '../../shared/compositore/libreria-personale'
import { type PrezzoAggiornato, type RigaRiferimento, type ScaffaleControlli, prezzariDiRiferimento, segnaVerificato, aggiornaAlListino, aggiungiArticolo, aggiungiVoce, analisiDi, confrontaListino, contratto, modificaVoce, nuovaAnalisi, rendiNuovoPrezzo, sigla, variaPrezzi } from '../../shared/lavoro'
import { caricaPrezzario } from '../../shared/prezzari/carica'
import { openModal } from '../../shared/ui/components/modal'
import { aggiornaPrezzari, lvPzApri } from './comandi-pannello'
import { lvNuovoComputo } from './comandi-revisioni'
import { articoloDi } from './comandi-voci'
import { campo, finestra, scelta, spunta } from './finestre'
import { apri, revAperta, revDaPagina } from './main'
import { fmt } from './schermata'
import { L, aggiorna, apriMisure, corrente, esc, oggi, pz, render, rev, toast } from './stato'

/* ── I prezzi dell'elenco: variazione, prezzario, nuovi prezzi, confronto ─ */

export async function lvVariaPrezzi(): Promise<void> {
  const r = rev(); if (!r || r.stato !== 'aperta') return
  const v = await finestra('Varia i prezzi', `
    <p class="lv-nota">Tutti i prezzi dell'elenco (non la sicurezza) cambiano della stessa percentuale; ogni cambio resta nello storico dell'articolo.</p>
    <div class="lv-righe">${campo('pct', 'Variazione %', '', 'inputmode="decimal" placeholder="es. +3,5 o -2" style="width:140px"')}${campo('nota', 'Motivo', '', 'placeholder="es. aggiornamento ISTAT"')}</div>`, 'Applica')
  if (!v) return
  const pct = leggiNumeroTesto(v.pct.replace('+', ''))
  if (pct == null || !Number.isFinite(pct) || pct === 0) { toast('Percentuale non valida'); return }
  let n = 0
  aggiorna((l) => { const x = variaPrezzi(l, r.id, pct, { nota: v.nota.trim() || undefined }); n = x.n; return x.lavoro })
  toast(`${n} prezzi variati del ${fmt(pct)}%`)
}
/**
 * «⟳ Aggiorna i prezzi…»: l'elenco prezzi della revisione portato a un prezzario
 * (di solito quello regionale dell'anno dopo), per codice. Si vede che cosa
 * cambia e che cosa il prezzario nuovo non ha; ogni prezzo cambiato entra nello
 * storico dell'articolo. Un computo consegnato non si tocca: si fa la revisione
 * nuova, copiata da quello, e si aggiorna lei.
 */
export async function lvPrezziDaPrezzario(prezzarioId?: string, revId?: string): Promise<void> {
  let r = revId ? L.revisioni.find((x) => x.id === revId) ?? null : rev() ?? revDaPagina()
  if (!r) { toast('Apri prima il computo da aggiornare'); return }
  if (r.tipo === 'contratto') { toast('I prezzi del contratto non cambiano: una variazione si fa con una perizia (i prezzi nuovi sono NP)'); return }
  if (r.stato !== 'aperta') {
    if (r.tipo !== 'computo' || contratto(L)) { toast('La revisione è chiusa: si legge, non si modifica'); return }
    const ok = await openModal({ title: `${sigla(r.numero)} è consegnata`, message: 'Una revisione consegnata resta com\'è. Per aggiornarne i prezzi si fa una revisione nuova, copiata da questa (voci, misure, categorie e WBS), e si aggiorna quella.', actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Nuova revisione…', variant: 'accent', value: true }] })
    if (ok !== true) return
    const id = await lvNuovoComputo(r.id, { aggiornaPrezzi: false })
    if (!id) return
    r = L.revisioni.find((x) => x.id === id) ?? null
    if (!r) return
  }
  if (!pz.prezzari.length) await aggiornaPrezzari()
  if (!pz.prezzari.length) { toast('Nessun prezzario nel programma: importa quello nuovo (XML o Excel della regione) e riprova'); lvPzApri('prezzario'); return }
  // di solito: il più recente della stessa regione dei prezzari già usati, che il lavoro non usa ancora
  const usati = new Set(L.prezzari.map((p) => p.id))
  const regioni = new Set(L.prezzari.map((p) => (p.regione || '').toLowerCase()).filter(Boolean))
  const anno = (x: { anno: string | null }): number => Number(x.anno) || 0
  const candidati = [...pz.prezzari].sort((a, b) => anno(b) - anno(a))
  const proposto = prezzarioId || candidati.find((p) => !usati.has(p.id) && regioni.has((p.regione || '').toLowerCase()))?.id || pz.prezzario || candidati[0].id
  const v = await finestra(`Aggiorna i prezzi di ${sigla(r.numero)}`, `
    <p class="lv-nota">Gli articoli si abbinano per <b>codice</b> al prezzario scelto. Restano fuori i nuovi prezzi e le analisi. Prima di cambiare qualcosa si vede l'elenco, voce per voce.</p>
    ${scelta('prezzario', 'Prezzario', candidati.map((p): [string, string] => [p.id, `${p.nome}${p.anno && !p.nome.includes(p.anno) ? ` ${p.anno}` : ''}${usati.has(p.id) ? ' (già usato in questo lavoro)' : ''}`]), proposto)}
    ${spunta('descrizioni', 'Aggiorna anche le descrizioni, brevi ed estese, dove il prezzario nuovo le ha cambiate', false)}`, 'Confronta')
  if (!v) return
  const p = pz.prezzari.find((y) => y.id === v.prezzario); if (!p) return
  toast(`Carico ${p.nome}…`)
  let righe
  try { righe = await caricaPrezzario(p.id) } catch (e) { toast('Prezzario non caricabile: ' + ((e as Error).message || e)); return }
  const cfr = confrontaListino(r, righe)
  const conDescr = !!v.descrizioni
  // senza la spunta delle descrizioni, dove cambia solo il testo non c'è niente da scrivere: si dice quante sono
  const cambiati = conDescr ? cfr.cambiati : cfr.cambiati.filter((c) => !c.soloTesto)
  const soloTesto = cfr.cambiati.length - cambiati.length
  // i già allineati ancora legati a un altro prezzario: si collegano a questo
  const legati = new Map(r.articoli.map((a) => [a.id, a.prezzario]))
  const daCollegare = cfr.allineati.filter((a) => legati.get(a.articolo) !== p.id)
  if (!cambiati.length && !daCollegare.length && !soloTesto) {
    toast(`Niente da aggiornare: ${cfr.uguali} articol${cfr.uguali === 1 ? 'o ha' : 'i hanno'} già il prezzo di ${p.nome}${cfr.mancanti.length ? ` · ${cfr.mancanti.length} codic${cfr.mancanti.length === 1 ? 'e non c\'è' : 'i non ci sono'}` : ''}`, 6000)
    if (!cfr.mancanti.length) return
  }
  const body = document.createElement('div'); body.className = 'lv-form'
  const prezzo = (n: number | null): string => (n != null ? '€ ' + fmt(n) : '—')
  // il testo cambiato si vede sempre: un codice riusato dalla regione per un'altra lavorazione si riconosce solo da lì
  const testoNuovo = (d: PrezzoAggiornato): string => [
    d.descrizioneNuova ? `<br><small>${conDescr ? '→' : 'nel prezzario nuovo:'} ${esc(d.descrizioneNuova)}</small>` : '',
    d.estesaNuova ? `<details><summary><small>${conDescr ? 'cambia la descrizione estesa' : 'la descrizione estesa è diversa'}</small></summary><small>${esc(d.estesaNuova)}</small></details>` : '',
  ].join('')
  body.innerHTML = `<p class="lv-nota"><b>${cambiati.length}</b> articol${cambiati.length === 1 ? 'o cambia' : 'i cambiano'} con <b>${esc(p.nome)}</b> · ${cfr.uguali} già allineat${cfr.uguali === 1 ? 'o' : 'i'}${cfr.mancanti.length ? ` · <b>${cfr.mancanti.length}</b> non trovat${cfr.mancanti.length === 1 ? 'o' : 'i'}` : ''}${cfr.esclusi ? ` · ${cfr.esclusi} fuori confronto (NP, analisi, senza codice)` : ''}.
    ${daCollegare.length ? ` ${daCollegare.length === 1 ? 'Un articolo già allineato si collega' : `${daCollegare.length} articoli già allineati si collegano`} al prezzario nuovo, senza altri cambi.` : ''}
    ${soloTesto ? ` In <b>${soloTesto}</b> articol${soloTesto === 1 ? 'o' : 'i'} cambia solo la descrizione: ${soloTesto === 1 ? 'resta com\'è' : 'restano come sono'}; per aggiornarl${soloTesto === 1 ? 'o' : 'i'} rifai il confronto con la spunta delle descrizioni.` : ''}
    ${cambiati.some((c) => c.umNuova) ? ' Dove cambia l\'<b>unità di misura</b> la riga non è spuntata: le quantità vanno ricontrollate prima.' : ''}</p>
    ${cambiati.length ? `<div class="lv-cfr-scorre"><table class="lv-cfr"><thead><tr><th><input type="checkbox" checked onchange="this.closest('table').querySelectorAll('input[data-i]').forEach(x=>x.checked=this.checked)" title="Tutti"></th><th>Codice</th><th>Descrizione</th><th>U.M.</th><th>Attuale</th><th>Nuovo</th><th>Voci</th></tr></thead><tbody>
    ${cambiati.map((d, i) => `<tr><td><input type="checkbox" data-i="${i}"${d.umNuova ? '' : ' checked'}></td><td class="lv-cfr-cod">${esc(d.codice)}</td><td>${esc(d.descrizione)}${testoNuovo(d)}</td><td>${d.umNuova ? `<b>${esc(d.um)} → ${esc(d.umNuova)}</b>` : esc(d.um)}</td><td>${prezzo(d.attuale)}</td><td>${prezzo(d.nuovo)}${d.diffPct != null && d.diffPct !== 0 ? ` <small>(${d.diffPct > 0 ? '+' : ''}${fmt(d.diffPct)}%)</small>` : ''}</td><td>${d.usi}</td></tr>`).join('')}
    </tbody></table></div>` : ''}
    ${cfr.mancanti.length ? `<details${cambiati.length ? '' : ' open'}><summary class="lv-nota">Non trovati in ${esc(p.nome)} (${cfr.mancanti.length}): restano col prezzo di adesso, si guardano a mano</summary><table class="lv-cfr"><tbody>${cfr.mancanti.map((m) => `<tr><td class="lv-cfr-cod">${esc(m.codice)}</td><td>${esc(m.descrizione)}</td><td>${m.usi} voc${m.usi === 1 ? 'e' : 'i'}</td></tr>`).join('')}</tbody></table></details>` : ''}`
  const ok = await openModal({ title: `Prezzi di ${sigla(r.numero)} → ${p.nome}`, body, actions: cambiati.length || daCollegare.length ? [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Aggiorna', variant: 'accent', value: true }] : [{ label: 'Chiudi', variant: 'accent', value: false }] })
  if (ok !== true) return
  const scelte = [...body.querySelectorAll<HTMLInputElement>('input[data-i]')].filter((x) => x.checked).map((x) => cambiati[Number(x.dataset.i)])
  if (!scelte.length && !daCollegare.length) return
  const revId2 = r.id
  aggiorna((l) => aggiornaAlListino(l, revId2, scelte, {
    nota: `prezzario ${p.nome}`, descrizioni: conDescr, allineati: daCollegare,
    prezzario: { id: p.id, nome: p.nome, ...(p.regione ? { regione: p.regione } : {}), ...(p.anno ? { anno: p.anno } : {}) },
  }), scelte.length ? `${scelte.length} articol${scelte.length === 1 ? 'o portato' : 'i portati'} a ${p.nome}: il prezzo di prima resta nello storico di ogni articolo` : `${daCollegare.length} articol${daCollegare.length === 1 ? 'o collegato' : 'i collegati'} a ${p.nome}`)
}
export function lvRendiNP(voceId: string): void {
  const r = rev(); if (!r) return
  const v = r.voci.find((x) => x.id === voceId); if (!v) return
  let codice = ''
  aggiorna((l) => { const x = rendiNuovoPrezzo(l, r.id, v.articolo); codice = x.codice; return x.lavoro })
  if (codice) toast(`Ora è il nuovo prezzo ${codice}`)
}
/* ── Gli articoli contro il prezzario (pagina «Controlli») ─────────────── */

/** Le voci dei prezzari di riferimento già lette (null: non si legge); si rileggono se cambia lo scaffale. */
const _lette = new Map<string, readonly RigaRiferimento[] | null>()
let _leggo = false, _scaffaleLetto = false
let _versione = 0
let _quandoLetto: () => void = () => undefined
/** Cambia quando i prezzari si rileggono: l'esame di prima non vale più. */
export const versioneScaffale = (): number => _versione
export function quandoLettoScaffale(f: () => void): void { _quandoLetto = f }
export const dimenticaScaffale = (): void => { _lette.clear(); _scaffaleLetto = false; _versione++; _quandoLetto() }
/** Lo scaffale per i controlli, o 'carica' mentre legge i prezzari del lavoro: finito, ridisegna la pagina. */
export function scaffaleControlli(): ScaffaleControlli | 'carica' {
  const disponibili = pz.prezzari.map((p) => ({ id: p.id, nome: p.nome, ...(p.regione ? { regione: p.regione } : {}), ...(p.anno ? { anno: p.anno } : {}) }))
  const daLeggere = prezzariDiRiferimento(L, disponibili).trovati.filter((p) => !_lette.has(p.id))
  if ((_scaffaleLetto || pz.prezzari.length) && !daLeggere.length) return { disponibili, righe: (id) => _lette.get(id) ?? null }
  if (!_leggo) {
    _leggo = true
    void (async () => {
      if (!pz.prezzari.length) await aggiornaPrezzari()
      _scaffaleLetto = true
      for (const p of daLeggere) { try { _lette.set(p.id, await caricaPrezzario(p.id)) } catch { _lette.set(p.id, null) } }
      _leggo = false; _versione++
      if (corrente === '§controlli') render(); else _quandoLetto()
    })()
  }
  return 'carica'
}
/** «Verificato…»: l'articolo non torna col prezzario, ma chi computa sa perché, e lo scrive. */
export async function lvVerificato(revId: string, artId: string): Promise<void> {
  const a = L.revisioni.find((x) => x.id === revId)?.articoli.find((x) => x.id === artId); if (!a) return
  const v = await finestra(`${a.codice} — verificato`, `<p>${esc(a.descrizione)}</p>
    <p class="lv-nota">L'avviso non torna finché il codice e il prezzo restano questi. La nota resta nell'articolo.</p>
    ${campo('nota', 'Nota', a.verificato?.nota ?? '', 'placeholder="es. prezzo dal listino dell\'impianto, 12/01/2026"')}`, 'Verificato')
  if (!v) return
  aggiorna((l) => segnaVerificato(l, revId, artId, v.nota, oggi()), `${a.codice}: verificato`)
}
/** Un codice in tutti i prezzari del programma: prezzo per prezzario. */
export async function lvConfrontaCodice(codice: string): Promise<void> {
  if (!codice) return
  toast(`Cerco ${codice} in ${pz.prezzari.length} prezzari…`)
  const trovati: { nome: string; prezzo: number | null; um: string }[] = []
  for (const p of pz.prezzari) {
    try {
      const righe = await caricaPrezzario(p.id)
      const x = righe.find((y) => (y.codice || '').trim() === codice.trim())
      if (x) trovati.push({ nome: p.nome, prezzo: x.senzaPrezzo ? null : x.prezzo, um: x.um })
    } catch { /* un prezzario illeggibile non ferma il confronto */ }
  }
  const body = document.createElement('div'); body.className = 'lv-form'
  body.innerHTML = trovati.length
    ? `<table class="lv-cfr"><thead><tr><th>Prezzario</th><th>U.M.</th><th>Prezzo</th></tr></thead><tbody>${trovati.map((t) => `<tr><td>${esc(t.nome)}</td><td>${esc(t.um)}</td><td>${t.prezzo == null ? 'prezzo non pubblicato' : `€ ${fmt(t.prezzo)}`}</td></tr>`).join('')}</tbody></table>`
    : `<p class="lv-nota">${esc(codice)} non c'è negli altri prezzari del programma.</p>`
  await openModal({ title: `Confronto: ${codice}`, body, actions: [{ label: 'Chiudi', variant: 'accent', value: true }] })
}

/* ── La libreria personale: voci e analisi da riusare ─────────────────── */

export function lvLibSalvaVoce(voceId: string): void {
  const r = rev(); if (!r) return
  const v = r.voci.find((x) => x.id === voceId); if (!v) return
  const a = articoloDi(r, v)
  const lib = aggiungiALibreria(leggiLibreria(), { nome: a.codice ? `${a.codice} — ${a.descrizione}` : a.descrizione, um: a.um || 'cad', breve: a.descrizione, estesa: a.estesa || a.descrizione })
  toast(scriviLibreria(lib) ? 'Salvata nella libreria' : 'Non riesco a salvare la libreria su questo dispositivo')
}
export function lvLibSalvaAnalisi(id: string): void {
  const a = analisiDi(L).find((x) => x.id === id); if (!a) return
  const lib = aggiungiALibreria(leggiLibreria(), { nome: `${a.codice} — ${a.descrizioneBreve}`, um: a.um || 'cad', breve: a.descrizioneBreve, estesa: a.descrizioneEstesa || a.descrizioneBreve, analisiPrezzi: JSON.parse(JSON.stringify(a)) })
  toast(scriviLibreria(lib) ? 'Analisi salvata nella libreria' : 'Non riesco a salvare la libreria su questo dispositivo')
}
/** Dalla libreria: una voce (nella revisione aperta) o un'analisi (nel lavoro). */
/** Dalla libreria dello studio: le VOCI dalla barra della revisione (entrano
 *  nella revisione aperta), le ANALISI dalla sidebar (entrano fra le analisi). */
export async function lvLibInserisci(tipo: 'voci' | 'analisi' = 'voci'): Promise<void> {
  const lib = leggiLibreria().filter((x) => (tipo === 'analisi') === !!x.analisiPrezzi)
  if (!lib.length) {
    toast(tipo === 'analisi' ? 'Nessuna analisi nella libreria: «★ Salva nella libreria» dal tasto destro su un\'analisi'
      : 'Nessuna voce nella libreria: «★ Salva nella libreria» dal tasto destro su una voce'); return
  }
  const v = await finestra(tipo === 'analisi' ? 'Analisi dalla libreria' : 'Voce dalla libreria', `
    <p class="lv-nota">${tipo === 'analisi' ? 'Le analisi salvate su questo dispositivo: quella scelta entra fra le analisi del lavoro.' : 'Le voci salvate su questo dispositivo: quella scelta entra nella revisione aperta come voce libera (il prezzo si scrive).'}</p>
    ${scelta('id', tipo === 'analisi' ? 'Analisi' : 'Voce', lib.map((x): [string, string] => [x.id, `${x.nome} (${x.um})`]))}`, 'Inserisci')
  if (!v) return
  const x = lib.find((y) => y.id === v.id); if (!x) return
  if (x.analisiPrezzi) {
    let id = ''
    aggiorna((l) => { const n = nuovaAnalisi(l, {}); id = n.id; return { ...n.lavoro, analisi: analisiDi(n.lavoro).map((a) => (a.id === id ? { ...JSON.parse(JSON.stringify(x.analisiPrezzi)), id, codice: a.codice } : a)) } }, 'Analisi dalla libreria')
    if (id) apri(`pagina:analisi:${id}`)
    return
  }
  const r = revAperta(); if (!r) { toast('Per inserire una voce serve una revisione aperta'); return }
  if (corrente !== r.id) apri(r.id)
  const t = testoLibreria(x)
  let voceId = ''
  aggiorna((l) => {
    const a = aggiungiArticolo(l, r.id, { codice: '', descrizione: t.breve, ...(t.estesa && t.estesa !== t.breve ? { estesa: t.estesa } : {}), um: x.um, prezzo: null, origine: r.tipo === 'perizia' ? 'np' : 'manuale' })
    const nv = aggiungiVoce(a.lavoro, r.id, { articolo: a.id }); voceId = nv.id
    return modificaVoce(nv.lavoro, r.id, nv.id, { misure: [{ descrizione: '', quantita: 0 }] })
  }, 'Voce dalla libreria: scrivi codice e prezzo con ✎, e le misure')
  if (voceId) { apriMisure(voceId); render() }
}
