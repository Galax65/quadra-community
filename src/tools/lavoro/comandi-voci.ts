/**
 * COMANDI — le voci e le misure: modifica, copia e incolla, vedi voce, ordine, tasto destro.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { leggiNumeroTesto } from '../../shared/campo-numero'
import { type MisurazioneRiga } from '../../shared/compositore/misurazioni'
import { RETI, ferriDelleRighe, ferroDaScritto, nomeFerro, pesoAutomatico, pesoIncollate, pesoRete, puoEssereFerro, scriviDiametro, sembraFerro, type Ferro } from '../../shared/compositore/ferri'
import { type Fattore, copiaRighe, impostaCampo, leggiCampo, misureATesto, spostaRiga, testoAMisure } from '../../shared/compositore/misure-edit'
import { nomeConSigla, registraPrezzario, eVerificato, misurePerStampa, scrittaInRichiamo, type Articolo, type Lavoro, type Revisione, type RigaAvanzamento, type Voce, aggiungiArticolo, aggiungiVoce, avanzamento, contratto, duplicaVoce, eliminaVoce, modificaArticolo, modificaRigaAvanzamento, modificaVoce, modificabile, quantitaVoce, revisione, ribassoRisultante, rigaDi, segnaFerro, sigla, spostaVoce, voceNelContrattoLibero } from '../../shared/lavoro'
import { type VoceMenu, apriMenuContestuale } from '../../shared/ui/components/menu'
import { openModal } from '../../shared/ui/components/modal'
import { azioniTappa } from './azioni'
import { passoNascosto, sceltaFinestra } from './comandi-aiuto'

import { lvConfrontaCodice, lvLibSalvaVoce, lvRendiNP } from './comandi-prezzi'
import { campo, finestra, scelta, spunta } from './finestre'
import { menuDaAzioni } from './main'
import { type Vista, fmt, misureAVista, percorsoGruppo, titoloAvanzamento, vociVisibili } from './schermata'
import { L, aggiorna, apriMisure, av, corrente, esc, impostaFuocoDopo, pz, render, rev, revDiAv, toast, vista } from './stato'
import { scelteStruttura } from './struttura-pagina'
import { leggiAppunti, lvIncolla, lvSelCopia, lvSelGiu, lvSelNessuna, lvSelSicurezza, lvSelSposta, lvSelStruttura, lvSelSu, lvSelTogli, selezionate } from './comandi-selezione'
import { ordineVoci, vaiAllaRiga } from '../../shared/griglia'

/* ── Comandi: le voci ─────────────────────────────────────────────────── */

export function articoloDi(r: Revisione, v: Voce): Articolo { return r.articoli.find((a) => a.id === v.articolo)! }

/** La regola del contratto sui nuovi prezzi, in chiaro. */
export function regolaRibasso(): string {
  const c = contratto(L)
  if (!c) return 'ribassato'
  if (c.contratto?.prezziOfferti) { const rr = ribassoRisultante(c); return `prezzi unitari, nessun ribasso${rr != null ? ` (risultante ${fmt(rr)}% se soggetto)` : ''}` }
  return `ribassato del ${fmt(c.contratto?.ribassoPct ?? 0, 4)}%`
}

/** Le voci di un elenco di struttura, con «nessuna» in testa e il valore attuale anche se non è più in struttura. */
export function opzioniStruttura(voci: { valore: string; etichetta: string }[], attuale: string | undefined, nessuna: string): [string, string][] {
  const out: [string, string][] = [['', `— ${nessuna} —`], ...voci.map((x): [string, string] => [x.valore, x.etichetta])]
  if (attuale && !voci.some((x) => x.valore === attuale)) out.push([attuale, attuale])
  return out
}
/**
 * La scheda di una voce (o, con soloArticolo, di un articolo dell'elenco prezzi).
 * La sicurezza è della VOCE: l'articolo dà solo il valore di partenza alle voci
 * che non dicono niente; dall'elenco prezzi si cambia quel valore di partenza.
 */
export async function finestraVoce(r: Revisione, a: Partial<Articolo>, v: Partial<Voce>, titolo: string, soloArticolo = false): Promise<{ art: Partial<Articolo>; voce: Partial<Voce> } | null> {
  const sicPrima = soloArticolo ? !!a.sicurezza : (v.sicurezza ?? !!a.sicurezza)
  const usi = a.id ? r.voci.filter((x) => x.articolo === a.id).length : 0
  // la scelta del ribasso serve ai nuovi prezzi (o a un articolo già segnato), dove c'è un contratto
  // il ferro: su un articolo a kg si può dire, e se sembra acciaio per armature Quadra lo propone
  const conFerro = puoEssereFerro(a), propostoFerro = a.ferro == null && sembraFerro(a)
  const sc = scelteStruttura(r)
  const conRibasso = !!contratto(L) && r.tipo !== 'computo' && !sicPrima && (a.origine === 'np' || a.origine === 'analisi' || a.soggettoRibasso != null)
  const x = await finestra(titolo, `
    <div class="lv-righe">
      ${campo('codice', 'Codice', a.codice || '', 'style="width:140px"')}
      ${campo('um', 'U.M.', a.um || '', 'style="width:70px"')}
      ${campo('prezzo', 'Prezzo €', a.prezzo != null ? fmt(a.prezzo) : '', 'inputmode="decimal" style="width:110px"')}
    </div>
    ${campo('descrizione', 'Descrizione', a.descrizione || '', a.codice ? '' : 'oninput="lvFvCerca(this)"')}
    ${a.codice ? '' : '<div class="lv-fvs" data-fv aria-live="polite"></div>'}
    <label class="lv-f"><span>Descrizione estesa</span><textarea name="estesa" rows="4">${esc(a.estesa || '')}</textarea></label>
    <div class="lv-righe">
      ${scelta('categoria', 'Categoria', opzioniStruttura(sc.categorie, v.categoria, 'nessuna categoria'), v.categoria || '')}
      ${scelta('wbs', 'WBS', opzioniStruttura(sc.wbs, v.wbs, 'nessuna WBS'), v.wbs || '')}
    </div>
    <p class="lv-nota">Categorie e nodi WBS si scelgono dall'elenco: si creano e si ordinano nella pagina «Categorie e WBS» (nella barra laterale, sotto COMPUTO).</p>
    <div class="lv-righe">${spunta('sicurezza', soloArticolo ? 'Oneri della sicurezza, per le voci nuove con questo articolo (ogni voce lo può cambiare)' : 'Oneri della sicurezza (non soggetti a ribasso): vale per questa voce', sicPrima)}${soloArticolo ? '' : spunta('corpo', 'Lavoro a corpo', !!v.corpo)}</div>
    ${conFerro ? `<div class="lv-righe">${spunta('ferro', `Voce del ferro${propostoFerro ? ' (proposta da Quadra: conferma o togli)' : ''}`, a.ferro ?? propostoFerro)}</div><p class="lv-nota">Scrivendo «#16», «d16» o «fi 16» nella descrizione di una misura, compare Ø 16 e il peso al metro si compila da solo; per una rete scrivi «#8/20x20», o scegli da «＋ rete»; nei SAL la voce entra nel libretto dei ferri.</p>` : ''}
    ${conRibasso ? scelta('ribasso', "Ribasso d'asta", [
      ['', `come da contratto: ${regolaRibasso()}`],
      ['si', 'soggetto a ribasso'],
      ['no', 'non soggetto a ribasso'],
    ], a.soggettoRibasso === true ? 'si' : a.soggettoRibasso === false ? 'no' : '') : ''}
    ${a.storico?.length ? `<p class="lv-nota"><b>Storico del prezzo</b>${a.prezzoListino != null ? ` — listino € ${fmt(a.prezzoListino)}` : ''}</p><ul class="lv-nota">${a.storico.map((x) => `<li>${esc(x.data)}: ${x.da != null ? '€ ' + fmt(x.da) : '—'} → ${x.a != null ? '€ ' + fmt(x.a) : '—'}${x.nota ? ` (${esc(x.nota)})` : ''}</li>`).join('')}</ul>` : ''}
    ${a.verificato ? `<p class="lv-nota"><b>Verificato</b> il ${esc(a.verificato.data)}: ${esc(a.verificato.nota)}${eVerificato(a as Articolo) ? '' : ' (il codice o il prezzo da allora sono cambiati: non vale più)'}</p>` : ''}
    ${usi > 1 ? `<p class="lv-nota">Codice, descrizione, unità e prezzo sono dell'<b>articolo</b>: valgono per tutte le ${usi} voci che lo usano.</p>` : ''}
  `, 'Salva')
  if (!x) return null
  const prezzo = x.prezzo.trim() ? leggiNumeroTesto(x.prezzo) : null
  return {
    art: {
      codice: x.codice.trim(), descrizione: x.descrizione.trim(), estesa: x.estesa.trim() || undefined, um: x.um.trim(), prezzo: prezzo != null && Number.isFinite(prezzo) ? prezzo : null,
      ...(soloArticolo ? { sicurezza: !!x.sicurezza || undefined } : {}),
      ...(conFerro && (a.ferro != null || propostoFerro || x.ferro) ? { ferro: !!x.ferro } : {}),
      ...(conRibasso ? { soggettoRibasso: x.ribasso === 'si' ? true : x.ribasso === 'no' ? false : undefined } : {}),
    },
    // la voce scrive la sicurezza solo se è diversa da quella dell'articolo
    voce: { categoria: x.categoria.trim() || undefined, wbs: x.wbs.trim() || undefined, corpo: !!x.corpo || undefined, sicurezza: soloArticolo || !!x.sicurezza === !!a.sicurezza ? undefined : !!x.sicurezza },
  }
}

/** Misurare un articolo nel SAL di una contabilità senza computo: entra nel contratto, e si apre la sua misura. */
export function misuraNelSalLibero(art: Omit<Articolo, 'id'>, voce: Partial<Voce> = {}): void {
  const a = av(); if (!a) return
  let voceId = ''
  const ok = aggiorna((l) => {
    const x = voceNelContrattoLibero(l, a.id, art, { ...(voce.categoria ? { categoria: voce.categoria } : {}) })
    voceId = x.voce
    const riga = rigaDi(avanzamento(x.lavoro, a.id), x.voce)
    return riga.misure.length ? x.lavoro : modificaRigaAvanzamento(x.lavoro, a.id, x.voce, { misure: [{ descrizione: '', quantita: 0 }] })
  })
  if (ok && voceId) {
    apriMisure(voceId); impostaFuocoDopo(`mis|${voceId}|0:descrizione`); render()
    toast(`${art.codice || art.descrizione || 'Voce'}: scrivi le misure`)
    requestAnimationFrame(() => vaiAllaRiga(voceId))
  }
}

export async function lvVoceLibera(): Promise<void> {
  const sal = av()
  if (sal && contratto(L)?.contratto?.libero) {
    const x = await finestraVoce(revDiAv(sal), { origine: 'manuale' }, {}, 'Voce nuova (entra nel contratto)')
    if (x) misuraNelSalLibero({ codice: '', descrizione: '', um: '', prezzo: null, origine: 'manuale', ...x.art } as Omit<Articolo, 'id'>, x.voce)
    return
  }
  const r = rev(); if (!r || !modificabile(L, r.id)) return
  const np = r.tipo === 'perizia'
  const x = await finestraVoce(r, { origine: np ? 'np' : 'manuale' }, {}, np ? 'Nuovo prezzo' : 'Voce nuova')
  if (!x) return
  let voceId = ''
  // presa dal prezzario nella finestra: vale come dal pannello (in perizia resta un nuovo prezzo, col codice da cui nasce)
  const s = sceltaFinestra(x.art), dal = s ? (np ? { ...s.articolo, origine: 'np' as const, codiceOrig: x.art.codice } : s.articolo) : {}
  aggiorna((l) => {
    const a = aggiungiArticolo(s ? registraPrezzario(l, s.prezzario) : l, r.id, { codice: '', descrizione: '', um: '', prezzo: null, origine: np ? 'np' : 'manuale', ...x.art, ...dal } as Omit<Articolo, 'id'>)
    const v = aggiungiVoce(a.lavoro, r.id, { articolo: a.id })
    voceId = v.id
    // nasce con una riga di misura vuota: si scrive subito, senza cercare il comando
    return modificaVoce(v.lavoro, r.id, v.id, { ...x.voce, misure: [{ descrizione: '', quantita: 0 }] })
  })
  if (voceId) { apriMisure(voceId); impostaFuocoDopo(`mis|${voceId}|0:descrizione`); render() }
}

export async function lvModificaVoce(voceId: string): Promise<void> {
  const r = rev(); if (!r) return
  const v = r.voci.find((x) => x.id === voceId); if (!v) return
  const a = articoloDi(r, v)
  const x = await finestraVoce(r, a, v, `${a.codice || 'Voce'} — modifica`)
  if (!x) return
  const s = a.origine === 'manuale' ? sceltaFinestra(x.art) : null
  aggiorna((l) => modificaVoce(modificaArticolo(s ? registraPrezzario(l, s.prezzario) : l, r.id, a.id, { ...x.art, ...(s?.articolo ?? {}) }), r.id, v.id, x.voce))
}

/**
 * «⇄ Cambia articolo…»: si apre la colonna dei prezzi (elenco del lavoro,
 * prezzario, altro progetto) e il ＋ sull'articolo scelto lo aggancia a queste
 * voci, che restano dove sono con le loro misure. Solo nel computo aperto.
 */
export function lvCambiaArticolo(ids: string[]): void {
  const r = rev(); if (!r || r.tipo !== 'computo' || r.stato !== 'aperta' || !ids.length) return
  pz.sostituisci = [...ids]
  pz.aperto = true
  if (pz.scheda === 'altro' && pz.altro?.vedi === 'voci') pz.altro.vedi = 'articoli'
  render()
  requestAnimationFrame(() => (document.getElementById('lv-pz-q') as HTMLInputElement | null)?.focus())
}

/** Doppio clic sulla voce, fuori da campi e pulsanti: la sua finestra, come ✎ (solo a revisione aperta). */
export function lvVoceDoppioClic(ev: MouseEvent, voceId: string): void {
  if ((ev.target as HTMLElement | null)?.closest('input,textarea,select,button,a,label,[contenteditable="true"]')) return
  const r = rev(); if (!r || av() || r.stato !== 'aperta') return
  window.getSelection()?.removeAllRanges()
  void lvModificaVoce(voceId)
}
export function lvSetQta(voceId: string, testo: string): void {
  const r = rev(); if (!r) return
  const t = String(testo).trim()
  const n = !t ? undefined : /[+*/x:()]/i.test(t) ? leggiCampo(t).valore ?? NaN : leggiNumeroTesto(t)
  if (n != null && !Number.isFinite(n)) { toast('Quantità non valida'); render(); return }
  aggiorna((l) => modificaVoce(l, r.id, voceId, { quantita: n ?? undefined }))
}
export function lvSetPrezzo(artId: string, testo: string): void {
  const r = rev(); if (!r) return
  const n = String(testo).trim() ? leggiNumeroTesto(testo) : null
  if (n != null && !Number.isFinite(n)) { toast('Prezzo non valido'); render(); return }
  aggiorna((l) => modificaArticolo(l, r.id, artId, { prezzo: n }))
}
export function lvDuplica(voceId: string): void { const r = rev(); if (r) aggiorna((l) => duplicaVoce(l, r.id, voceId).lavoro) }
/** Il numero di voce che prende il fuoco quando se ne toglie una: la voce dopo, o quella prima. */
function voceAccanto(voceId: string): string | null {
  const righe = ordineVoci()
  const i = righe.indexOf(voceId)
  return i < 0 ? null : righe[i + 1] ?? righe[i - 1] ?? null
}
export function lvElimina(voceId: string): void {
  const r = rev(); if (!r) return
  const accanto = voceAccanto(voceId)
  if (accanto && document.activeElement?.closest(`[data-voce="${CSS.escape(voceId)}"]`)) impostaFuocoDopo(`voce|${accanto}`)
  aggiorna((l) => eliminaVoce(l, r.id, voceId), 'Voce tolta dal computo')
}

/* ── Comandi: le misure ───────────────────────────────────────────────── */

/**
 * Le misure di una voce nella tappa aperta: quelle del computo in una
 * revisione, quelle a tutto il SAL in un avanzamento. Stessa tabella, stessi
 * tasti; cambia solo dove si scrivono.
 */
export interface MisureVoce { /** Voce del ferro: il peso delle barre si compila da solo. */ ferro: boolean; art?: Articolo; corpo: boolean; v: { misure: MisurazioneRiga[]; quantita?: number }; salva: (l: Lavoro, patch: { misure: MisurazioneRiga[]; quantita?: undefined }) => Lavoro }
export function misureDi(voceId: string): MisureVoce | null {
  const a = av()
  if (a) {
    const r = revDiAv(a), v = r.voci.find((x) => x.id === voceId); if (!v) return null
    const riga: RigaAvanzamento = rigaDi(a, voceId)
    return { ferro: !!articoloDi(r, v)?.ferro, art: articoloDi(r, v), corpo: !!v.corpo, v: riga, salva: (l, patch) => modificaRigaAvanzamento(l, a.id, voceId, patch) }
  }
  const r = rev(); if (!r) return null
  const v = r.voci.find((x) => x.id === voceId)
  return v ? { ferro: !!articoloDi(r, v)?.ferro, art: articoloDi(r, v), corpo: !!v.corpo, v, salva: (l, patch) => modificaVoce(l, r.id, voceId, patch) } : null
}
/** Segna o toglie la «voce del ferro» (anche a contratto stipulato: prezzi e quantità non cambiano). */
export function lvFerro(artId: string, ferro: boolean): void {
  aggiorna((l) => segnaFerro(l, artId, ferro), ferro ? 'Voce del ferro: scrivi «#16» nella descrizione della misura: diventa Ø 16 e il peso si compila da solo' : 'Non è più una voce del ferro: le misure restano come sono')
}
const menuFerro = (a: Articolo): VoceMenu[] => (puoEssereFerro(a)
  ? [{ etichetta: a.ferro ? 'Ø Non è una voce del ferro' : 'Ø Voce del ferro', titolo: a.ferro ? 'Il peso non si compila più da solo, e la voce esce dal libretto dei ferri' : 'Il peso delle barre si compila dal diametro, e la voce entra nel libretto dei ferri', azione: () => lvFerro(a.id, !a.ferro) }]
  : [])
/* ── il ferro si riconosce da quel che si scrive ─────────────────────── */

const FERRO_DA_SOLO = 'Riconosciuta come voce del ferro: il peso si compila da solo. Se non lo è, tasto destro › «Ø Non è una voce del ferro»'
let _chiedeFerro = false
/** Le righe di una voce appena diventata «del ferro»: i diametri per esteso e i pesi che mancano, anche su quelle scritte prima. */
function righeDelFerro(misure: MisurazioneRiga[]): MisurazioneRiga[] {
  let out = pesoIncollate(misure, 0, misure.length)
  // sulle righe ancora senza lunghezze il peso si vede subito, come quando si scrive il diametro
  out.forEach((m, i) => { if (m.descrizione && m.n == null && m.l1 == null && m.l2 == null) out = pesoAutomatico(out, i) })
  return out
}
/** Un diametro in una voce a kg che non è chiaramente acciaio per armature: si chiede una volta. Chiudere senza rispondere non decide. */
async function chiediFerro(voceId: string, fuoco?: string): Promise<void> {
  const a = misureDi(voceId)?.art
  if (!a || _chiedeFerro) return
  _chiedeFerro = true
  try {
    const body = document.createElement('div')
    body.innerHTML = `<p>Hai scritto un diametro nella voce <b>${esc(a.codice || '—')}</b> ${esc(a.descrizione.slice(0, 120))}.</p><p class="lv-nota">Se è ferro per cemento armato, il peso si compila da solo e la voce entra nel libretto dei ferri. Se rispondi «No», per questo articolo non lo chiedo più.</p>`
    const si = await openModal({ title: 'È una voce del ferro?', body, actions: [{ label: 'No', variant: 'ghost', value: 'no' }, { label: 'Sì, è ferro', variant: 'accent', value: 'si' }] })
    const x = misureDi(voceId)   // riletta: intanto si può aver scritto altro
    if (!x || (si !== 'si' && si !== 'no')) return
    if (fuoco) impostaFuocoDopo(fuoco)
    if (si === 'no') aggiorna((l) => segnaFerro(l, a.id, false))
    else { const misure = righeDelFerro(x.v.misure); aggiorna((l) => segnaFerro(misure.length ? x.salva(l, { misure }) : l, a.id, true)) }
  } finally { _chiedeFerro = false }
}
/** Righe incollate o copiate in una voce: i pesi che mancano, e la voce segnata «del ferro» se lo dicono i diametri. */
function salvaRighe(voceId: string, x: MisureVoce, misure: MisurazioneRiga[], da: number, quante: number, messaggio: string): void {
  const esito = x.art && !x.corpo ? ferroDaScritto(x.art, misure.slice(da, da + quante).map((m) => m.descrizione)) : null
  const pronte = esito === 'si' ? righeDelFerro(misure) : x.ferro ? pesoIncollate(misure, da, quante) : misure
  aggiorna((l) => { const y = x.salva(l, { misure: pronte, quantita: undefined }); return esito === 'si' ? segnaFerro(y, x.art!.id, true) : y }, esito === 'si' ? `${messaggio}. ${FERRO_DA_SOLO}` : messaggio)
  if (esito === 'chiedi') void chiediFerro(voceId)
}
/** «＋ rete»: la tendina delle reti elettrosaldate più usate, col peso al m². */
export function lvMisReti(ev: MouseEvent, voceId: string): void {
  ev.preventDefault(); ev.stopPropagation()
  const b = (ev.currentTarget as HTMLElement | null)?.getBoundingClientRect?.()
  apriMenuContestuale(b ? b.left : ev.clientX, b ? b.bottom + 2 : ev.clientY, RETI.map(([d, p]) => ({
    etichetta: `Ø ${d} · ${p}x${p} · ${fmt(pesoRete(d, [p, p]))} kg/m²`, azione: () => metteRete(voceId, { d, maglia: [p, p] }),
  })), { titolo: 'Altre: scrivi «#8/25x25»' })
}
function metteRete(voceId: string, f: Ferro): void {
  const x = misureDi(voceId); if (!x?.art) return
  const art = x.art, ultima = x.v.misure.at(-1), nome = nomeFerro(f).replace(/^r/, 'R')
  const misure = !x.v.misure.length && x.v.quantita ? [{ descrizione: 'quantità di partenza', l1: x.v.quantita, quantita: x.v.quantita }] : [...x.v.misure]
  // una riga ancora tutta vuota si usa, altrimenti se ne aggiunge una in fondo
  if (ultima && !ultima.descrizione?.trim() && !ultima.quantita && !ultima.vediVoce && ultima.n == null && ultima.l1 == null && ultima.l2 == null && ultima.h == null) misure[misure.length - 1] = { ...ultima, descrizione: nome }
  else misure.push({ descrizione: nome, quantita: 0 })
  const i = misure.length - 1
  impostaFuocoDopo(`mis|${voceId}|${i}:n`)
  aggiorna((l) => { const y = x.salva(l, { misure: pesoAutomatico(misure, i), quantita: undefined }); return art.ferro ? y : segnaFerro(y, art.id, true) })
}
export function lvMisSet(voceId: string, i: number, c: string, testo: string): void {
  const x = misureDi(voceId); if (!x) return
  let misure = x.v.misure.map((m) => ({ ...m, ...(m.formule ? { formule: { ...m.formule } } : {}) }))
  const riga = misure[i]; if (!riga) return
  const prima = ferriDelleRighe(misure)[i] ?? null
  const esito = c === 'descrizione' && x.art && !x.corpo ? ferroDaScritto(x.art, [testo]) : null
  if (c === 'descrizione') riga.descrizione = x.ferro ? scriviDiametro(testo) : testo
  else if (impostaCampo(riga, c as Fattore, testo).errore) { toast('Numero o formula non valida'); render(); return }
  // il peso del ferro si compila da solo, salvo quando lo si sta scrivendo (o togliendo)
  if (c !== 'h' && x.ferro) misure = pesoAutomatico(misure, i, prima)
  if (esito === 'si') { const id = x.art!.id, mm = righeDelFerro(misure); aggiorna((l) => segnaFerro(x.salva(l, { misure: mm }), id, true), FERRO_DA_SOLO); return }
  aggiorna((l) => x.salva(l, { misure }))
  if (esito === 'chiedi') void chiediFerro(voceId, `mis|${voceId}|${i}:n`)
}
export function lvMisAggiungi(voceId: string, segno = 1): void {
  const x = misureDi(voceId); if (!x) return
  const nuova = segno < 0 ? { descrizione: 'a dedurre', n: -1, quantita: 0 } : { descrizione: '', quantita: 0 }
  impostaFuocoDopo(`mis|${voceId}|${x.v.misure.length}:descrizione`)
  // la prima riga di dettaglio parte dalla quantità che c'era, per non perderla
  const base = !x.v.misure.length && x.v.quantita ? [{ descrizione: 'quantità di partenza', l1: x.v.quantita, quantita: x.v.quantita }] : []
  if (base.length) impostaFuocoDopo(`mis|${voceId}|1:descrizione`)
  aggiorna((l) => x.salva(l, { misure: [...base, ...x.v.misure, nuova], quantita: undefined }))
}
export function lvMisDuplica(voceId: string, i: number): void {
  const x = misureDi(voceId); if (!x) return
  const misure = [...x.v.misure]; misure.splice(i + 1, 0, JSON.parse(JSON.stringify(misure[i])))
  aggiorna((l) => x.salva(l, { misure }))
}
export function lvMisElimina(voceId: string, i: number): void {
  const x = misureDi(voceId); if (!x) return
  aggiorna((l) => x.salva(l, { misure: x.v.misure.filter((_, j) => j !== i) }))
}
/* ── Vedi voce, copia e incolla, misure da un'altra voce, ordine ──────── */

export async function lvMisVediVoce(voceId: string, i: number): Promise<void> {
  const r = rev(); if (!r) return
  const x = misureDi(voceId); const m = x?.v.misure[i]; if (!x || !m) return
  const altre = r.voci.filter((v) => v.id !== voceId).map((v): [string, string] => { const a = articoloDi(r, v); return [v.id, `${a.codice || '—'} ${a.descrizione.slice(0, 60)} (${fmt(quantitaVoce(v))} ${a.um})`] })
  if (!altre.length) { toast('Non ci sono altre voci da richiamare'); return }
  const v = await finestra('Vedi voce', `
    <p class="lv-nota">La quantità della voce scelta entra come <b>L1</b> di questa riga, e la segue quando cambia; gli altri fattori la moltiplicano (es. par.ug. 0,5 per la metà).</p>
    ${scelta('voce', 'Voce richiamata', [['', '— nessuna (togli il richiamo)'], ...altre], m.vediVoce || '')}`, 'Applica')
  if (!v) return
  const misure = x.v.misure.map((y, j) => (j === i ? { ...y, ...(v.voce ? { vediVoce: v.voce } : {}), ...(!v.voce ? { vediVoce: undefined } : {}) } : y))
  aggiorna((l) => x.salva(l, { misure }))
}
/** Dalla pagina dei controlli: la scritta «(vedi voce CODICE)» di un vecchio import diventa un richiamo vero. */
export function lvScrittaInRichiamo(revId: string, voceId: string, i: number): void {
  aggiorna((l) => scrittaInRichiamo(l, revId, voceId, i), 'La riga ora richiama la voce: codice e quantità la seguono')
}
/** Toglie il richiamo «vedi voce»: la riga resta, con la lunghezza che aveva. */
export function lvMisTogliVediVoce(voceId: string, i: number): void {
  const x = misureDi(voceId); if (!x?.v.misure[i]?.vediVoce) return
  const misure = x.v.misure.map((y, j) => { if (j !== i) return y; const { vediVoce: _v, ...resto } = y; return resto })
  aggiorna((l) => x.salva(l, { misure }), 'Tolto il vedi voce: la lunghezza resta quella di adesso, e ora si scrive a mano')
}
/** Incollare righe da Excel in un campo delle misure: diventano righe di misura. */
export function lvMisIncolla(ev: ClipboardEvent, voceId: string, i: number): void {
  const testo = ev.clipboardData?.getData('text/plain') || ''
  if (!/[\t\n]/.test(testo.trim())) return   // un numero solo si incolla nel campo, come sempre
  const nuove = testoAMisure(testo); if (!nuove.length) return
  ev.preventDefault()
  const x = misureDi(voceId); if (!x) return
  const misure = [...x.v.misure]
  const vuota = (m?: MisurazioneRiga): boolean => !!m && !m.descrizione && !m.quantita && m.l1 == null && m.l2 == null && m.h == null
  const da = vuota(misure[i]) ? i : i + 1
  misure.splice(da, vuota(misure[i]) ? 1 : 0, ...nuove)
  salvaRighe(voceId, x, misure, da, nuove.length, `${nuove.length} righe incollate`)
}
export function lvMisCopia(voceId: string): void { const x = misureDi(voceId); if (x?.v.misure.length) { const r = rev(); copia(misureATesto(r ? misurePerStampa(r, x.v.misure) : x.v.misure)) } else toast('Nessuna misura da copiare') }
export async function lvMisIncollaTutte(voceId: string): Promise<void> {
  let testo = ''
  try { testo = await navigator.clipboard.readText() } catch { toast('Non riesco a leggere gli appunti: incolla con Ctrl/⌘+V in un campo delle misure'); return }
  const nuove = testoAMisure(testo); if (!nuove.length) { toast('Negli appunti non ci sono righe di misura'); return }
  const x = misureDi(voceId); if (!x) return
  apriMisure(voceId)
  salvaRighe(voceId, x, [...x.v.misure, ...nuove], x.v.misure.length, nuove.length, `${nuove.length} righe incollate`)
}
/** Misure da un'altra voce: di questo computo, o del progetto aperto in «Altro progetto». */
export async function lvMisDaVoce(voceId: string): Promise<void> {
  const r = rev(); if (!r) return
  const opz: [string, string][] = []
  for (const v of r.voci) if (v.id !== voceId && v.misure.length) { const a = articoloDi(r, v); opz.push([`q:${v.id}`, `${a.codice || '—'} ${a.descrizione.slice(0, 50)} · ${v.misure.length} righe`]) }
  const altro = pz.altro ? pz.altro.lavoro.revisioni.find((x) => x.id === pz.altro!.rev) : null
  if (altro) for (const v of altro.voci) if (v.misure.length) { const a = altro.articoli.find((y) => y.id === v.articolo); opz.push([`a:${v.id}`, `[${pz.altro!.nome}] ${a?.codice || '—'} ${(a?.descrizione || '').slice(0, 40)} · ${v.misure.length} righe`]) }
  if (!opz.length) { toast("Nessuna voce con misure: apri un altro progetto nella scheda «Altro progetto» dell'elenco prezzi per prenderle da lì"); return }
  const v = await finestra("Misure da un'altra voce", `${scelta('da', 'Voce', opz)}${scelta('modo', 'Le righe', [['aggiungi', 'si aggiungono a quelle che ci sono'], ['sostituisci', 'prendono il posto di quelle che ci sono']], 'aggiungi')}`, 'Copia')
  if (!v) return
  const src = v.da.startsWith('q:') ? r.voci.find((x) => x.id === v.da.slice(2)) : altro?.voci.find((x) => x.id === v.da.slice(2))
  const x = misureDi(voceId); if (!src || !x) return
  const righe = copiaRighe(src.misure).map((m) => { const { vediVoce: _v, ...resto } = m; return resto })
  apriMisure(voceId)
  const prima = v.modo === 'sostituisci' ? [] : x.v.misure
  salvaRighe(voceId, x, [...prima, ...righe], prima.length, righe.length, `${righe.length} righe copiate`)
}
export function lvMisSposta(voceId: string, i: number, delta: number): void {
  const x = misureDi(voceId); if (!x) return
  const misure = copiaRighe(x.v.misure)
  const j = spostaRiga(misure, i, delta); if (j === i) return
  impostaFuocoDopo(`mis|${voceId}|${j}:descrizione`)
  aggiorna((l) => x.salva(l, { misure }))
}
export function lvVoceSposta(voceId: string, delta: number): void {
  const r = rev(); if (!r) return
  const i = r.voci.findIndex((v) => v.id === voceId)
  const j = i + delta; if (i < 0 || j < 0 || j >= r.voci.length) return
  const primaDi = delta < 0 ? r.voci[j].id : (r.voci[j + 1]?.id ?? null)
  aggiorna((l) => spostaVoce(l, r.id, voceId, primaDi))
}
/** Invio: il campo dopo, come Tab (dall'ultimo la riga sotto, o una nuova in fondo); ⇧Invio indietro. Esc: annulla. */
export function lvMisTasti(ev: KeyboardEvent, voceId: string, i: number, c: string): void {
  if (ev.key === 'Enter' && ev.altKey) return   // il menu della riga: tasti-voci.ts
  const x = misureDi(voceId); if (!x) return
  const el = ev.target as HTMLInputElement
  const vai = (j: number): void => {
    const dest = el.closest('tbody')?.querySelector(`[data-voce="${CSS.escape(voceId)}"] [data-mis-input="${j}:${c}"]`)
    if (dest instanceof HTMLInputElement) { ev.preventDefault(); el.blur(); dest.focus(); dest.select() }
  }
  // Esc: lascia il campo com'era
  if (ev.key === 'Escape') { ev.preventDefault(); el.value = el.defaultValue; impostaFuocoDopo(null); el.blur(); return }
  // come in un foglio di calcolo: frecce su e giù, la stessa colonna nella riga accanto
  if ((ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && !ev.altKey && !ev.ctrlKey && !ev.metaKey) { vai(i + (ev.key === 'ArrowUp' ? -1 : 1)); return }
  // Alt+↑↓ sposta la riga, Ctrl+D la duplica, Ctrl+Canc la toglie
  if ((ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && ev.altKey) { ev.preventDefault(); lvMisSet(voceId, i, c, el.value); lvMisSposta(voceId, i, ev.key === 'ArrowUp' ? -1 : 1); return }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'd') { ev.preventDefault(); lvMisSet(voceId, i, c, el.value); impostaFuocoDopo(`mis|${voceId}|${i + 1}:${c}`); lvMisDuplica(voceId, i); return }
  if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'Delete' || ev.key === 'Backspace')) { ev.preventDefault(); impostaFuocoDopo(`mis|${voceId}|${Math.max(0, i - 1)}:${c}`); lvMisElimina(voceId, i); return }
  if (ev.key !== 'Enter') return
  ev.preventDefault()
  // Invio come Tab: il campo dopo nella riga (descrizione → par.ug. → lung. → larg. → H/peso);
  // dall'ultimo, la riga sotto; dall'ultima riga, una riga nuova. ⇧Invio torna indietro.
  const campi = (j: number): string[] => [...(el.closest('tbody')?.querySelectorAll<HTMLInputElement>(`[data-voce="${CSS.escape(voceId)}"] [data-mis-input^="${j}:"]`) ?? [])]
    .filter((x) => !x.readOnly).map((x) => (x.getAttribute('data-mis-input') || '').split(':')[1] || '')
    .sort((a, b) => ORDINE_CAMPI.indexOf(a) - ORDINE_CAMPI.indexOf(b))
  const qui = campi(i), k = qui.indexOf(c)
  lvMisSet(voceId, i, c, el.value)
  let dest: string | null = null
  if (ev.shiftKey) {
    if (k > 0) dest = `${i}:${qui[k - 1]}`
    else if (i > 0) { const su = campi(i - 1); if (su.length) dest = `${i - 1}:${su[su.length - 1]}` }
  } else if (k >= 0 && k < qui.length - 1) dest = `${i}:${qui[k + 1]}`
  else if (i < x.v.misure.length - 1) { const giu = campi(i + 1); dest = `${i + 1}:${giu[0] || 'descrizione'}` }
  else { lvMisAggiungi(voceId); return }
  if (dest) impostaFuocoDopo(`mis|${voceId}|${dest}`)
  render()
}
/** L'ordine dei campi di una riga di misura, per Invio. */
const ORDINE_CAMPI = ['descrizione', 'n', 'l1', 'l2', 'h']
/** Una voce a misura del SAL aperto senza righe di misura: sta su una riga sola finché non la si apre. */
function vuotaNelSal(voceId: string): boolean {
  const a = av(); if (!a) return false
  return !revisione(L, a.leggeDa).voci.find((v) => v.id === voceId)?.corpo && !rigaDi(a, voceId).misure.length
}
export function lvToggleMisure(voceId: string): void {
  if (misureAVista(vista, voceId, vuotaNelSal(voceId))) { vista.aperte.delete(voceId); vista.chiuse?.add(voceId) } else apriMisure(voceId)
  render()
}
/** Il foglio con le misure, o solo le voci (una riga ciascuna). */
export function lvEspandiTutte(): void {
  vista.soloVoci = !vista.soloVoci
  vista.aperte.clear(); vista.chiuse?.clear()
  render()
}
export function lvCerca(testo: string): void { vista.q = testo; render() }
/** Apre o chiude un ramo della vista per categorie o WBS. */
export function lvGruppo(chiave: string): void {
  const s = vista.gruppiChiusi ?? (vista.gruppiChiusi = new Set())
  if (s.has(chiave)) s.delete(chiave); else s.add(chiave)
  render()
}
/**
 * Apre tutti i rami, o li chiude tutti a ogni livello: riaprendo a mano una
 * supercategoria si trovano le sue categorie ancora chiuse, e così le sottocategorie.
 */
export function lvGruppiTutti(apri: boolean): void {
  const r = rev(); if (!r) return
  const s = vista.gruppiChiusi ?? (vista.gruppiChiusi = new Set())
  s.clear()
  if (!apri) for (const x of vociVisibili(r, vista)) { for (const g of percorsoGruppo(r, x.voce, vista.ordine)) s.add(g.chiave) }
  render()
}
export function lvOrdine(m: string): void { vista.ordine = (['manuale', 'categorie', 'wbs'].includes(m) ? m : 'manuale') as Vista['ordine']; render() }

/* ── Il tasto destro su una voce ──────────────────────────────────────── */

/** Dove si apre un menu: un clic, o Alt+Invio dalla casella in cui si scrive (tasti-voci.ts). */
export type PuntoMenu = Pick<MouseEvent, 'target' | 'clientX' | 'clientY' | 'preventDefault' | 'stopPropagation'> & { daTastiera?: boolean }

/** Nei campi di testo resta il menu del sistema: copia, incolla, correttore. */
export const menuNativo = (ev: Pick<MouseEvent, 'target'>): boolean => !!(ev.target as HTMLElement | null)?.closest('input,textarea,select,[contenteditable="true"]')

export function titoloCorrente(): string {
  const a = av(); if (a) return titoloAvanzamento(a)
  const r = rev(); return r ? r.tipo === 'perizia' ? nomeConSigla(r) : `${r.tipo === 'contratto' ? 'Contratto' : 'Computo'} ${sigla(r.numero)}` : ''
}

/** Tasto destro su un punto qualunque della pagina: le azioni della tappa aperta. */
export function lvMenuPagina(ev: MouseEvent): void {
  if (menuNativo(ev) || !corrente) return
  const azioni = azioniTappa(L, corrente)
  if (!azioni.length) return
  ev.preventDefault()
  menuDaAzioni(ev.clientX, ev.clientY, azioni.filter((v) => v === 'sep' || !v.comando.startsWith('t:apri:')), titoloCorrente())
}

/** «⋯ Altro» nella testata: lo stesso menu del tasto destro, sotto il pulsante. */
export function lvMenuAltro(ev: MouseEvent): void {
  if (!corrente) return
  const azioni = azioniTappa(L, corrente).filter((v) => v === 'sep' || !v.comando.startsWith('t:apri:'))
  if (passoNascosto() && document.getElementById('lv-passo')) azioni.push('sep', { etichetta: '◉ Mostra il prossimo passo', comando: `t:passo:${corrente}`, titolo: 'La riga sotto la testata con la cosa più utile da fare adesso' })
  if (document.querySelector('#lv-app table.ehb-gr')) azioni.push('sep', { etichetta: '▥ Colonne…', comando: `t:colonne:${corrente}`, titolo: 'Quali colonne vedere nella griglia (anche col tasto destro sulla sua intestazione)' })
  if (!azioni.length) return
  const b = (ev.currentTarget as HTMLElement | null)?.getBoundingClientRect()
  menuDaAzioni(b ? b.right : ev.clientX, b ? b.bottom + 4 : ev.clientY, azioni, titoloCorrente())
}

/** In fondo a ogni menu di riga: le azioni della tappa, a un clic. */
export const azioniDellaTappa = (ev: PuntoMenu): VoceMenu => ({
  etichetta: `${titoloCorrente()}: azioni…`, titolo: 'Consegna, stampe, import e le altre azioni di questa tappa',
  azione: () => { if (corrente) menuDaAzioni(ev.clientX, ev.clientY, azioniTappa(L, corrente).filter((v) => v === 'sep' || !v.comando.startsWith('t:apri:')), titoloCorrente()) },
})

/** Tasto destro su una voce: i suoi comandi, dove si è. */
export function lvMenuVoce(ev: PuntoMenu, voceId: string): void {
  if (menuNativo(ev)) return
  ev.preventDefault(); ev.stopPropagation()
  const aperta = misureAVista(vista, voceId, vuotaNelSal(voceId))
  const misure: VoceMenu = { etichetta: aperta ? '▾ Nascondi le misure' : '▸ Mostra le misure', azione: () => lvToggleMisure(voceId) }
  const copiaMis: VoceMenu = { etichetta: '⧉ Copia le misure', titolo: 'Si incollano in un\'altra voce o in Excel', azione: () => lvMisCopia(voceId) }
  const a = av()
  if (a) {
    const r = revDiAv(a)
    const v = r.voci.find((x) => x.id === voceId); if (!v) return
    const ar = articoloDi(r, v)
    const scrive = a.stato === 'bozza' && a.tipo !== 'cre'
    const riga = rigaDi(a, voceId)
    apriMenuContestuale(ev.clientX, ev.clientY, [
      ...(v.corpo ? [] : [misure]),
      ...(scrive && !v.corpo ? [
        { etichetta: '＋ Riga di misura', azione: () => { apriMisure(voceId); lvMisAggiungi(voceId, 1) } },
        { etichetta: '− Riga in detrazione', azione: () => { apriMisure(voceId); lvMisAggiungi(voceId, -1) } },
        copiaMis,
        { etichetta: '⎘ Incolla le misure', titolo: 'Righe copiate da Excel o da un\'altra voce', azione: () => void lvMisIncollaTutte(voceId) },
        ...(!riga.misure.length ? [{ etichetta: '= Eseguito come da contratto', titolo: `Scrive l'eseguito a tutto il SAL uguale alla quantità di contratto (${fmt(quantitaVoce(v))} ${ar.um})`, azione: () => aggiorna((l) => modificaRigaAvanzamento(l, a.id, voceId, { quantita: quantitaVoce(v) })) }] : []),
        ...(misurataRiga(riga) ? [{ etichetta: "✕ Azzera l'eseguito", pericolo: true, azione: () => aggiorna((l) => modificaRigaAvanzamento(l, a.id, voceId, { misure: [], quantita: undefined, quotaPct: undefined })) }] : []),
      ] : []),
      ...menuFerro(ar),
      'sep',
      { etichetta: "≡ Mostra nell'elenco prezzi", azione: () => mostraNelPannello(ar.codice) },
      { etichetta: '⧉ Copia il codice', azione: () => copia(ar.codice) },
      'sep',
      azioniDellaTappa(ev),
    ], { titolo: ar.codice || ar.descrizione, daTastiera: ev.daTastiera })
    return
  }
  const r = rev(); if (!r) return
  const v = r.voci.find((x) => x.id === voceId); if (!v) return
  const ar = articoloDi(r, v)
  const scrive = r.stato === 'aperta'
  // tasto destro dentro una selezione di più voci: i comandi valgono per tutte
  const sel = selezionate(r)
  if (sel.length > 1 && sel.includes(voceId)) {
    apriMenuContestuale(ev.clientX, ev.clientY, [
      ...(scrive ? [
        { etichetta: '⌸ Categoria e WBS…', azione: () => void lvSelStruttura() },
        { etichetta: `⛑ Oneri della sicurezza (${sel.length} voci)`, titolo: 'Non soggette a ribasso', azione: () => lvSelSicurezza(true) },
        { etichetta: '⛑ Non della sicurezza', titolo: 'Tornano lavori soggetti a ribasso', azione: () => lvSelSicurezza(false) },
        ...(r.tipo === 'computo' ? [{ etichetta: `⇄ Cambia articolo a ${sel.length} voci…`, titolo: 'Le voci restano con le loro misure: cambia l\'articolo a cui sono agganciate', azione: () => lvCambiaArticolo(sel) }] : []),
        ...(vista.ordine === 'manuale' ? [
          { etichetta: '↑ Su di un posto', azione: lvSelSu },
          { etichetta: '↓ Giù di un posto', azione: lvSelGiu },
          { etichetta: '⇅ Sposta…', azione: () => void lvSelSposta() },
        ] : []),
        'sep' as const,
      ] : []),
      { etichetta: '⧉ Copia con le misure', titolo: 'Si incollano qui, in un\'altra revisione o in un altro lavoro (⌘/Ctrl+C)', azione: () => lvSelCopia() },
      ...(scrive && leggiAppunti() ? [{ etichetta: '⎘ Incolla le voci copiate qui sotto', azione: () => lvIncolla() }] : []),
      'sep',
      { etichetta: 'Deseleziona', azione: lvSelNessuna },
      ...(scrive ? ['sep' as const, { etichetta: `✕ Elimina ${sel.length} voci`, pericolo: true, azione: () => void lvSelTogli() }] : []),
    ], { titolo: `${sel.length} voci selezionate`, daTastiera: ev.daTastiera })
    return
  }
  const app = scrive ? leggiAppunti() : null
  apriMenuContestuale(ev.clientX, ev.clientY, [
    misure,
    ...(scrive ? [
      { etichetta: '✎ Modifica la voce…', azione: () => void lvModificaVoce(voceId) },
      ...(r.tipo === 'computo' ? [{ etichetta: '⇄ Cambia articolo…', titolo: 'La voce resta con le sue misure, categoria e WBS: si aggancia a un altro articolo dell\'elenco o del prezzario', azione: () => lvCambiaArticolo([voceId]) }] : []),
      { etichetta: '＋ Riga di misura', azione: () => { apriMisure(voceId); lvMisAggiungi(voceId, 1) } },
      { etichetta: '− Riga in detrazione', azione: () => { apriMisure(voceId); lvMisAggiungi(voceId, -1) } },
      { etichetta: '⧉ Ripeti la voce', azione: () => lvDuplica(voceId) },
      'sep' as const,
      { etichetta: '⇣ Misure da un\'altra voce…', azione: () => void lvMisDaVoce(voceId) },
      { etichetta: '⎘ Incolla le misure', titolo: 'Righe copiate da Excel o da un\'altra voce', azione: () => void lvMisIncollaTutte(voceId) },
      ...(vista.ordine === 'manuale' ? [
        { etichetta: '↑ Sposta su', azione: () => lvVoceSposta(voceId, -1) },
        { etichetta: '↓ Sposta giù', azione: () => lvVoceSposta(voceId, 1) },
      ] : []),
    ] : []),
    ...menuFerro(ar),
    { etichetta: '★ Salva nella libreria', titolo: 'La descrizione della voce, da riusare in altri lavori', azione: () => lvLibSalvaVoce(voceId) },
    ...(scrive && ar.origine !== 'np' && r.tipo !== 'contratto' ? [{ etichetta: '◆ Rendi nuovo prezzo (NP)', titolo: 'L\'articolo diventa NP.nn e conserva il codice da cui nasce', azione: () => lvRendiNP(voceId) }] : []),
    ...(ar.codice ? [{ etichetta: '⇄ Confronta nei prezzari', azione: () => void lvConfrontaCodice(ar.codice) }] : []),
    ...(ar.sicurezza ? [] : [ar.analisi
      ? { etichetta: 'Σ Apri l\'analisi del prezzo', azione: () => (window as unknown as { lvApri: (id: string) => void }).lvApri(`pagina:analisi:${ar.analisi}`) }
      : { etichetta: 'Σ Componi il prezzo con un\'analisi…', titolo: 'L\'analisi nasce con codice, descrizione e unità della voce; il prezzo cambia solo quando lo porti dall\'analisi', azione: () => (window as unknown as { lvElAnalisi: (r: string, a: string) => void }).lvElAnalisi(r.id, ar.id) }]),
    ...(v.misure.length ? [{ etichetta: '⧉ Copia le misure', titolo: 'Negli appunti, da incollare in Excel o in un\'altra voce', azione: () => lvMisCopia(voceId) }] : []),
    'sep',
    { etichetta: '⧉ Copia la voce con le misure', titolo: 'Si incolla in un altro computo, in una perizia o in un altro lavoro. Per più voci: clic sui numeri con ⇧ o ⌘/Ctrl', azione: () => lvSelCopia(voceId) },
    ...(app ? [{ etichetta: `⎘ Incolla ${app.voci.length === 1 ? 'la voce copiata' : `le ${app.voci.length} voci copiate`} qui sotto`, titolo: `Da ${app.da}`, azione: () => lvIncolla(voceId) }] : []),
    'sep',
    { etichetta: "≡ Mostra nell'elenco prezzi", azione: () => mostraNelPannello(ar.codice) },
    { etichetta: '⧉ Copia il codice', azione: () => copia(ar.codice) },
    ...(scrive ? ['sep' as const, { etichetta: `✕ Elimina ${r.tipo === 'perizia' ? 'dalla perizia' : 'dal computo'}`, pericolo: true, azione: () => lvElimina(voceId) }] : []),
    'sep',
    azioniDellaTappa(ev),
  ], { titolo: ar.codice || ar.descrizione, daTastiera: ev.daTastiera })
}

export const misurataRiga = (r: RigaAvanzamento): boolean => r.misure.length > 0 || (r.quantita ?? 0) !== 0 || (r.quotaPct ?? 0) !== 0

/** Tasto destro su una riga di misura: inserire, duplicare, togliere proprio lì. */
export function lvMisMenu(ev: PuntoMenu, voceId: string, i: number): void {
  if (menuNativo(ev)) return
  const x = misureDi(voceId); if (!x) return
  const scrive = av() ? av()!.stato === 'bozza' && av()!.tipo !== 'cre' : rev()?.stato === 'aperta'
  ev.preventDefault(); ev.stopPropagation()
  const m = x.v.misure[i]
  apriMenuContestuale(ev.clientX, ev.clientY, [
    ...(scrive ? [
      { etichetta: '＋ Riga sotto', azione: () => lvMisInserisci(voceId, i, 1) },
      { etichetta: '− Riga in detrazione sotto', azione: () => lvMisInserisci(voceId, i, -1) },
      { etichetta: '⧉ Duplica la riga', azione: () => lvMisDuplica(voceId, i) },
      { etichetta: '↑ Sposta su', azione: () => lvMisSposta(voceId, i, -1) },
      { etichetta: '↓ Sposta giù', azione: () => lvMisSposta(voceId, i, 1) },
      ...(!av() ? [{ etichetta: m?.vediVoce ? '↪ Cambia la voce richiamata…' : '↪ Vedi voce…', titolo: 'L1 = la quantità di un\'altra voce', azione: () => void lvMisVediVoce(voceId, i) }] : []),
      ...(!av() && m?.vediVoce ? [{ etichetta: '✕ Togli il vedi voce', titolo: 'La riga torna una misura normale: L1 resta quella di adesso, da scrivere', azione: () => lvMisTogliVediVoce(voceId, i) }] : []),
    ] : []),
    ...(m ? [{ etichetta: '⧉ Copia la quantità', titolo: 'Negli appunti, con la virgola', azione: () => copia(fmt(m.quantita ?? 0)) }] : []),
    ...(scrive ? ['sep' as const, { etichetta: '✕ Elimina la riga', pericolo: true, azione: () => lvMisElimina(voceId, i) }] : []),
    // da tastiera si arriva solo qui: i comandi della voce stanno un passo più in là
    ...(ev.daTastiera ? ['sep' as const, { etichetta: 'Menu della voce…', azione: () => lvMenuVoce(ev, voceId) }] : []),
  ], { titolo: m?.descrizione ? m.descrizione : `Riga ${i + 1}`, daTastiera: ev.daTastiera })
}

/** Una riga di misura nuova subito sotto la i-esima (in detrazione col segno meno). */
export function lvMisInserisci(voceId: string, i: number, segno = 1): void {
  const x = misureDi(voceId); if (!x) return
  const nuova = segno < 0 ? { descrizione: 'a dedurre', n: -1, quantita: 0 } : { descrizione: '', quantita: 0 }
  const misure = [...x.v.misure]; misure.splice(i + 1, 0, nuova)
  impostaFuocoDopo(`mis|${voceId}|${i + 1}:descrizione`)
  aggiorna((l) => x.salva(l, { misure }))
}

/** Tasto destro su una riga dell'elenco prezzi: i suoi comandi, e gli appunti. */
export function lvPzMenu(ev: MouseEvent, el: HTMLElement): void {
  ev.preventDefault(); ev.stopPropagation()
  const cod = el.dataset.codice || '', des = el.dataset.descrizione || ''
  const prendi = el.querySelector<HTMLButtonElement>('.lv-pz-cmd.ehb-btn')
  const modifica = el.querySelector<HTMLButtonElement>('.lv-pz-cmd.ehb-icon-btn')
  apriMenuContestuale(ev.clientX, ev.clientY, [
    ...(prendi ? [{ etichetta: av() ? '＋ Nel libretto, con le misure aperte' : '＋ Nella tappa aperta', azione: () => prendi.click() }] : []),
    ...(modifica ? [{ etichetta: "✎ Modifica l'articolo…", azione: () => modifica.click() }] : []),
    ...(prendi || modifica ? ['sep' as const] : []),
    { etichetta: '⧉ Copia il codice', azione: () => copia(cod) },
    { etichetta: '⧉ Copia la descrizione', azione: () => copia(des) },
    ...(cod ? [{ etichetta: '⇄ Confronta nei prezzari', titolo: 'Lo stesso codice in tutti i prezzari del programma', azione: () => void lvConfrontaCodice(cod) }] : []),
  ], { titolo: cod || des })
}

export function copia(testo: string): void {
  void navigator.clipboard?.writeText(testo).then(() => toast('Copiato negli appunti'), () => toast('Non riesco a scrivere negli appunti'))
}

/** Apre l'elenco prezzi a destra, sulla scheda della tappa, cercando il codice. */
export function mostraNelPannello(codice: string): void {
  pz.aperto = true; pz.scheda = 'progetto'; pz.soloNp = false; pz.q = codice; render()
}
