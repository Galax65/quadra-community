/**
 * IL PANNELLO PREZZI — tappa 3 di Docs/07-Un-lavoro-un-modulo.md.
 *
 * Uno solo, a destra, per ogni tappa del lavoro. Le schede:
 *  - PROGETTO (o CONTRATTO, quando la tappa è il contratto o una perizia):
 *    l'elenco prezzi della revisione aperta, con quante voci usano ogni articolo;
 *  - PREZZARIO: i prezzari del programma (quelli importati e quelli installati),
 *    da cui si cerca e si pesca;
 *  - ALTRO PROGETTO: gli articoli di un altro lavoro, aperto da file, o cercati in quelli dello studio;
 *  - PER LA VOCE: articoli simili, voci usate insieme e misure già fatte (prezzi-studio.ts).
 * Una voce entra nella tappa aperta con «＋» o con un doppio clic; se la tappa
 * è chiusa, il pannello si legge e lo dice.
 *
 * Modulo PURO: riceve lo stato e restituisce HTML; i comandi `lvPz…` li espone main.ts.
 */
import { manigliaHtml } from '../../shared/ui/ridimensiona'
import { nomeSolo, elencoArticoli, quantitaVoce, sigla, type Lavoro, type Revisione } from '../../shared/lavoro'
import type { PrezzarioDisponibile } from '../../shared/prezzari/archivio'
import type { PriceRow } from '../computo/engine/types'
import { intervalliEvidenza } from '../../shared/prezzari/cerca-simile'
import type { TrovatoStudio } from '../../shared/aiuto/lavori-studio'
import { lavoriStudioHtml, schedaPerVoce, type LavoriStudio, type PerVoce } from './prezzi-studio'
import { fmt } from './schermata'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
const q = (s: string): string => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`

export type SchedaPrezzi = 'progetto' | 'prezzario' | 'altro' | 'voce'

export interface Pannello {
  aperto: boolean
  scheda: SchedaPrezzi
  /** Ricerca della scheda aperta. */
  q: string
  /** Solo i nuovi prezzi e le analisi (da ANALISI PREZZI nella sidebar). */
  soloNp: boolean
  /** I prezzari del programma. */
  prezzari: PrezzarioDisponibile[]
  /** Il prezzario scelto, le sue righe, e quelle trovate dalla ricerca. */
  prezzario: string | null
  righe: PriceRow[]
  trovate: PriceRow[]
  /** Con una ricerca: quante delle trovate (le prime) hanno le parole nel titolo. */
  nelTitolo?: number
  stato: string
  /** Un altro lavoro aperto da file. */
  altro: {
    nome: string; lavoro: Lavoro; rev: string
    /** Le revisioni di QUESTO lavoro (il computo esecutivo da cui riprendere voci in perizia). */
    stesso?: boolean
    /** Che cosa si prende: gli articoli (col prezzo) o le voci intere, con le misure. */
    vedi?: 'articoli' | 'voci'
  } | null
  /** I filtri del prezzario, a cascata (come nel Computo): disciplina › sistema › settore. */
  filtri?: { disciplina?: string; sistema?: string; settore?: string }
  /** «Cambia articolo»: le voci a cui il ＋ aggancia l'articolo scelto, invece di aggiungere una voce. */
  sostituisci?: string[]
  /** Modello BIM: ＋ crea la voce con le misure lette dal modello per gli elementi scelti (comandi-bim.ts). */
  assegnaBim?: true
  /** Misure da PDF: ＋ crea la voce con una riga per ogni misura scelta sulla tavola (comandi-tavole.ts). */
  assegnaPdf?: true
  /** «Per la voce»: che cosa si sa della voce su cui si è (comandi-aiuto.ts). */
  perVoce?: PerVoce
  /** Gli altri lavori dello studio, e quelli che la ricerca ha trovato. */
  studio?: LavoriStudio | 'chiesto'
  studioTrovati?: TrovatoStudio[]
  /** Le righe aperte, con la descrizione intera (chiave: codice|descrizione). */
  estese?: Set<string>
}

/** La chiave di una riga del pannello aperta per intero. */
export const chiaveEstesa = (codice: string, descrizione: string): string => `${codice}|${descrizione}`

/** Le voci del prezzario che passano i filtri. */
export function filtraPrezzario(righe: PriceRow[], f: Pannello['filtri'] = {}): PriceRow[] {
  return righe.filter((x) => (!f.disciplina || x.disciplina === f.disciplina) && (!f.sistema || x.sistema === f.sistema) && (!f.settore || x.settore === f.settore))
}

/** I valori di un filtro, dentro quelli scelti più in alto (la cascata). */
export function valoriFiltro(righe: PriceRow[], campo: 'disciplina' | 'sistema' | 'settore', f: Pannello['filtri'] = {}): string[] {
  const sopra = campo === 'disciplina' ? {} : campo === 'sistema' ? { disciplina: f.disciplina } : { disciplina: f.disciplina, sistema: f.sistema }
  return [...new Set(filtraPrezzario(righe, sopra).map((x) => (x[campo] || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'))
}

export function nuovoPannello(): Pannello {
  return { aperto: true, scheda: 'progetto', q: '', soloNp: false, prezzari: [], prezzario: null, righe: [], trovate: [], stato: '', altro: null }
}

/** La prima scheda si chiama come l'elenco che mostra. */
export const nomePrimaScheda = (r: Revisione | null): string => (r && r.tipo !== 'computo' ? 'Contratto' : 'Progetto')

/** Il testo con le parole cercate evidenziate (già sicuro per l'HTML). */
function evidenziato(testo: string, query: string): string {
  const iv = query.trim() ? intervalliEvidenza(testo, query) : []
  if (!iv.length) return esc(testo)
  let out = '', da = 0
  for (const [a, b] of iv) { out += esc(testo.slice(da, a)) + '<mark class="lv-pz-mark">' + esc(testo.slice(a, b)) + '</mark>'; da = b }
  return out + esc(testo.slice(da))
}

/**
 * Una riga del pannello. trascina: la chiave per trascinarla nel computo (trascina.ts);
 * aperta: la descrizione per intero (e l'estesa, se dice di più), come in PriMus.
 */
export const riga = (o: { codice: string; descrizione: string; estesa?: string; cerca?: string; um: string; prezzo: number | null; nonPubblicato?: boolean; usi?: number; np?: boolean; sic?: boolean; aggiungi?: string; /** Che cosa fa, se non è una voce nuova. */ titoloAggiungi?: string; segnoAggiungi?: string; /** Etichetta accanto al codice («analisi»). */ etichetta?: string; /** Da dove viene, sotto la descrizione. */ sotto?: string; modifica?: string; trascina?: string; aperte?: Set<string> }): string => {
  const estesa = o.estesa && o.estesa.trim() !== (o.descrizione || '').trim() ? o.estesa : ''
  const aperta = !!o.aperte?.has(chiaveEstesa(o.codice, o.descrizione))
  return `
  <div class="lv-pz-riga${o.aggiungi ? ' is-prendibile' : ''}${aperta ? ' is-aperta' : ''}"${o.aggiungi ? ` ondblclick="${esc(o.aggiungi)}"` : ''}${aperta ? '' : ` title="${esc(o.estesa || o.descrizione)}"`}
    data-codice="${esc(o.codice)}" data-descrizione="${esc(o.descrizione)}" oncontextmenu="lvPzMenu(event,this)"${o.trascina ? ` draggable="true" data-pz-trascina="${esc(o.trascina)}"` : ''}>
    <div class="lv-pz-riga__su">
      <span class="lv-pz-cod">${esc(o.codice || '—').replace(/([./_-])/g, '$1<wbr>')}${o.np ? ' <span class="lv-pz-tag">NP</span>' : ''}${o.etichetta ? ` <span class="lv-pz-tag is-sic">${esc(o.etichetta)}</span>` : ''}${o.sic ? ' <span class="lv-pz-tag is-sic">sic.</span>' : ''}</span>
      <span class="lv-pz-um">${esc(o.um)}</span>
      <span class="lv-pz-prezzo"${o.nonPubblicato ? ' title="La voce c\'è, ma il prezzario non ne pubblica il prezzo"' : ''}>${o.nonPubblicato ? 'prezzo non pubblicato' : o.prezzo != null ? '€ ' + fmt(o.prezzo) : '—'}</span>
      ${o.usi != null ? `<span class="lv-pz-usi" title="Voci che lo usano">×${o.usi}</span>` : ''}
      ${o.modifica ? `<button class="ehb-icon-btn lv-pz-cmd" onclick="${esc(o.modifica)}" title="Modifica l'articolo" aria-label="Modifica l'articolo">✎</button>` : ''}
      ${o.aggiungi ? `<button class="ehb-btn ehb-btn--sm ehb-btn--accent-soft lv-pz-cmd" onclick="${esc(o.aggiungi)}" title="${esc(o.titoloAggiungi ?? 'Una voce nuova di questo articolo (anche doppio clic)')}">${o.segnoAggiungi ?? '＋'}</button>` : ''}
    </div>
    <div class="lv-pz-desc">${estesa || (o.descrizione || '').length > 80 ? `<button class="lv-piega lv-pz-piega" onclick="lvPzEstesa(this)" aria-expanded="${aperta}" title="${aperta ? 'Riduci la descrizione' : 'La descrizione per intero'}">${aperta ? '▾' : '▸'}</button>` : ''}${o.descrizione ? evidenziato(o.descrizione, o.cerca ?? '') : '(senza descrizione)'}</div>
    ${aperta && estesa ? `<div class="lv-pz-estesa">${evidenziato(estesa, o.cerca ?? '')}</div>` : ''}
    ${o.sotto ? `<div class="lv-pz-da">${esc(o.sotto)}</div>` : ''}
  </div>`
}

function schedaProgetto(r: Revisione | null, p: Pannello, o: OpzioniPannello): string {
  if (!r) return '<p class="lv-pz-vuoto">Apri una revisione dalla sidebar: qui compare il suo elenco prezzi.</p>'
  const scrive = o.scrive ?? r.stato === 'aperta'
  const s = p.q.trim().toLowerCase()
  const art = elencoArticoli(r)
    .filter((a) => !p.soloNp || a.origine === 'np' || a.origine === 'analisi')
    .filter((a) => !s || `${a.codice} ${a.descrizione}`.toLowerCase().includes(s))
  const righe = art.map((a) => riga({
    codice: a.codice, descrizione: a.descrizione, estesa: a.estesa, um: a.um, prezzo: a.prezzo, usi: a.usi,
    np: a.origine === 'np' || a.origine === 'analisi', sic: a.sicurezza,
    cerca: p.q,
    aggiungi: scrive ? `lvPzVoceDaArticolo(${q(a.id)})` : undefined,
    modifica: scrive && !o.inSal ? `lvPzModificaArticolo(${q(a.id)})` : undefined,
    trascina: `prog:${a.id}`, aperte: p.estese,
  })).join('')
  return `
    <p class="lv-pz-nota">${p.soloNp ? 'Nuovi prezzi e prezzi da analisi' : `L'elenco prezzi di ${esc(sigla(r.numero))}`}: ${art.length} articol${art.length === 1 ? 'o' : 'i'}.${p.soloNp ? ` <button class="lv-pz-link" onclick="lvPzSoloNp(false)">Mostra tutti</button>` : ''}</p>
    ${righe || `<p class="lv-pz-vuoto">${s ? 'Nessun articolo corrisponde.' : 'Ancora nessun articolo: pescali dal prezzario, o «＋ Voce libera».'}</p>`}`
}

function schedaPrezzario(r: Revisione | null, p: Pannello, o: OpzioniPannello): string {
  const scrive = !!o.perAnalisi || (!!o.libero && !!o.scrive) || (!o.inSal && !!r && r.stato === 'aperta')
  if (!p.prezzari.length) {
    return `<p class="lv-pz-vuoto">Nessun prezzario nel programma.</p>
      <p class="lv-pz-nota">Si importa il prezzario ufficiale della regione (XML o Excel, come si scarica dal portale), un elenco prezzi XPWE, o il listino di un fornitore in Excel: resta nell'archivio del programma.</p>
      <button class="ehb-btn ehb-btn--sm" onclick="lvPzImportaXpwe()">⇩ Importa un prezzario…</button>`
  }
  const nt = p.q.trim() ? p.nelTitolo : undefined
  const righe = p.trovate.map((x, i) => {
    // con una ricerca, due gruppi: le parole nel titolo, poi le altre trovate
    const testa = nt == null ? ''
      : i === 0 && nt > 0 ? '<p class="lv-pz-gruppo">Nel titolo · in ordine di codice</p>'
        : i === nt ? '<p class="lv-pz-gruppo">Nella descrizione estesa o con parole simili</p>' : ''
    return testa + riga({
      codice: x.codice, descrizione: x.desc_short || x.declaratoria, estesa: x.declaratoria, um: x.um, prezzo: x.prezzo, nonPubblicato: x.senzaPrezzo, cerca: p.q,
      aggiungi: scrive ? `lvPzDaPrezzario(${i})` : undefined,
      trascina: `pzr:${i}`, aperte: p.estese,
    })
  }).join('')
  const f = p.filtri || {}
  const attivi = !!(f.disciplina || f.sistema || f.settore)
  const nota = (p.q.trim() || attivi) && p.righe.length ? `${p.trovate.length} trovat${p.trovate.length === 1 ? 'a' : 'e'} su ${p.righe.length.toLocaleString('it-IT')} voci` : p.stato
  // i filtri a cascata, solo se il prezzario porta quelle colonne
  const sel = (campo: 'disciplina' | 'sistema' | 'settore', etichetta: string): string => {
    const v = valoriFiltro(p.righe, campo, f)
    if (v.length < 2 && !f[campo]) return ''
    return `<select class="lv-pz-sel lv-pz-filtro" onchange="lvPzFiltro('${campo}',this.value)" title="${etichetta}"><option value="">${etichetta}: tutte</option>${v.map((x) => `<option value="${esc(x)}"${f[campo] === x ? ' selected' : ''}>${esc(x.length > 48 ? x.slice(0, 47) + '…' : x)}</option>`).join('')}</select>`
  }
  const filtri = p.righe.length ? sel('disciplina', 'Disciplina') + (f.disciplina ? sel('sistema', 'Sistema') : '') + sel('settore', 'Settore') : ''
  return `
    ${filtri}${attivi ? '<button class="lv-pz-link lv-pz-piede" onclick="lvPzFiltro(\'\',\'\')">togli i filtri</button>' : ''}
    <p class="lv-pz-nota">${esc(nota)}${o.inSal && o.libero ? ' · «＋»: l\'articolo entra nel contratto e si misura nel SAL' : o.inSal ? ' · in un SAL si consulta: un prezzo nuovo è un nuovo prezzo, cioè una perizia' : !scrive && r ? ' · la revisione è chiusa: qui si consulta' : ''}</p>
    ${righe || (p.prezzario ? `<p class="lv-pz-vuoto">${p.q ? 'Nessuna voce corrisponde.' : ''}</p>` : '')}
    <div class="lv-pz-piede">${p.prezzario ? `<button class="lv-pz-link" onclick="lvApri('prezzario:${esc(p.prezzario)}')" title="Il prezzario a tutta pagina: si consulta, e se è dell'archivio si modifica">⤢ A tutta pagina</button> · ` : ''}<button class="lv-pz-link" onclick="lvPzImportaXpwe()" title="XML o Excel regionale, XPWE, listino Excel, CSV del Cratere">⇩ Importa un prezzario…</button></div>`
}

function schedaAltro(r: Revisione | null, p: Pannello, o: OpzioniPannello): string {
  const scrive = (!!o.libero && !!o.scrive) || (!o.inSal && !!r && r.stato === 'aperta')
  if (!p.altro) {
    return `<p class="lv-pz-nota">Da un altro lavoro (il suo file .quadra) o da un'altra revisione di questo: si prendono gli articoli col loro prezzo, oppure le <b>voci intere con le misure</b>.</p>
      <div class="lv-pz-piede"><button class="ehb-btn ehb-btn--sm" onclick="lvPzApriAltro()">Apri un altro lavoro…</button>
      <button class="ehb-btn ehb-btn--sm" onclick="lvPzQuestoLavoro()" title="Un'altra revisione di questo lavoro: per esempio il computo esecutivo, per riprenderne voci in una perizia">Da questo lavoro</button></div>${lavoriStudioHtml(p, scrive)}`
  }
  const revs = p.altro.lavoro.revisioni
  const src = revs.find((x) => x.id === p.altro!.rev) ?? revs[revs.length - 1]
  const s = p.q.trim().toLowerCase()
  const voci = p.altro.vedi === 'voci'
  const intesta = `<p class="lv-pz-nota"><b>${esc(p.altro.nome)}</b> · <button class="lv-pz-link" onclick="lvPzApriAltro()">un altro…</button>${p.altro.stesso ? '' : ' · <button class="lv-pz-link" onclick="lvPzQuestoLavoro()">questo lavoro</button>'}</p>
    <div class="lv-pz-schede lv-pz-schede--mini" role="tablist">
      <button role="tab" class="lv-pz-scheda${voci ? '' : ' is-on'}" aria-selected="${!voci}" onclick="lvPzAltroVedi('articoli')" title="Gli articoli dell'elenco prezzi, col loro prezzo">Articoli</button>
      <button role="tab" class="lv-pz-scheda${voci ? ' is-on' : ''}" aria-selected="${voci}" onclick="lvPzAltroVedi('voci')" title="Le voci del computo, con le misure, la categoria e la WBS">Voci con misure</button>
    </div>`
  if (!voci) {
    const art = src ? src.articoli.filter((a) => !s || `${a.codice} ${a.descrizione}`.toLowerCase().includes(s)) : []
    return intesta + (art.map((a) => riga({ codice: a.codice, descrizione: a.descrizione, estesa: a.estesa, um: a.um, prezzo: a.prezzo, np: a.origine === 'np', sic: a.sicurezza, aggiungi: scrive ? `lvPzDaAltro(${q(a.id)})` : undefined, trascina: `alta:${a.id}`, aperte: p.estese })).join('') || '<p class="lv-pz-vuoto">Nessun articolo.</p>')
  }
  const art = new Map((src?.articoli || []).map((a) => [a.id, a]))
  const tutte = (src?.voci || []).map((v, i) => ({ v, n: i + 1, a: art.get(v.articolo) })).filter((x) => x.a)
  const vis = tutte.filter((x) => !s || `${x.a!.codice} ${x.a!.descrizione} ${x.v.categoria || ''} ${x.v.wbs || ''}`.toLowerCase().includes(s))
  const righe = vis.map((x) => riga({
    codice: `${x.n}. ${x.a!.codice}`, descrizione: `${x.a!.descrizione}${x.v.categoria ? ` — ${x.v.categoria}` : ''}${x.v.misure.length ? ` (${x.v.misure.length} rig${x.v.misure.length === 1 ? 'a' : 'he'} di misura)` : ''}`,
    estesa: x.a!.estesa, um: `${fmt(quantitaVoce(x.v))} ${x.a!.um}`, prezzo: x.a!.prezzo, np: x.a!.origine === 'np', sic: x.a!.sicurezza,
    aggiungi: scrive ? `lvPzVoceDaAltro(${q(x.v.id)})` : undefined,
    trascina: `altv:${x.v.id}`, aperte: p.estese,
  })).join('')
  return `${intesta}
    ${scrive && vis.length ? `<div class="lv-pz-piede"><button class="ehb-btn ehb-btn--sm ehb-btn--accent-soft" onclick="lvPzVociDaAltro()" title="Tutte le voci elencate qui (quelle della ricerca, se c'è), con le misure, in fondo alla revisione aperta">＋ ${vis.length === tutte.length ? 'Tutte le' : 'Le'} ${vis.length} voc${vis.length === 1 ? 'e' : 'i'}</button>
      <button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvPzVociDaAltro(true)" title="Le copia negli appunti: poi si incollano dove si vuole (⌘/Ctrl+V)">⧉ Copia</button></div>` : ''}
    ${righe || `<p class="lv-pz-vuoto">${s ? 'Nessuna voce corrisponde.' : 'Questa revisione non ha voci.'}</p>`}`
}

/** Che cosa si sceglie PRIMA di cercare: il prezzario, o la revisione dell'altro lavoro. */
function selettore(p: Pannello): string {
  if (p.scheda === 'prezzario' && p.prezzari.length) {
    return `<select class="lv-pz-sel" onchange="lvPzScegli(this.value)" aria-label="Prezzario">${p.prezzario ? '' : '<option value="">— scegli un prezzario —</option>'}${p.prezzari.map((x) => `<option value="${esc(x.id)}"${x.id === p.prezzario ? ' selected' : ''}>${esc(x.nome)}${x.n ? ` (${x.n.toLocaleString('it-IT')} voci)` : ''}</option>`).join('')}</select>`
  }
  if (p.scheda === 'altro' && p.altro) {
    const revs = p.altro.lavoro.revisioni
    const src = revs.find((x) => x.id === p.altro!.rev) ?? revs[revs.length - 1]
    return `<select class="lv-pz-sel" onchange="lvPzRevAltro(this.value)" aria-label="Revisione dell'altro lavoro">${revs.map((x) => `<option value="${esc(x.id)}"${x.id === src?.id ? ' selected' : ''}>${esc(sigla(x.numero))} · ${esc(nomeSolo(x, { ripiego: x.fase || x.tipo }))} (${x.voci.length} voci, ${x.articoli.length} articoli)</option>`).join('')}</select>`
  }
  return ''
}

/** Nel SAL il pannello mostra l'elenco di contratto: si scrive solo nel libretto. */
export interface OpzioniPannello { scrive?: boolean; inSal?: boolean; /** SAL di una contabilità senza computo: si pesca da tutte le schede. */ libero?: boolean; /** Su una pagina di analisi: «＋» aggiunge una riga all'analisi. */ perAnalisi?: boolean; /** Sulla pagina del modello BIM: quanti elementi o strati aspettano la voce. */ perBim?: number; /** Sulla pagina delle misure da PDF: quante misure aspettano la voce. */ perPdf?: number }

/** Il pannello intero: testata, schede, ricerca, elenco. */
export function pannelloPrezziHtml(r: Revisione | null, p: Pannello, o: OpzioniPannello = {}): string {
  if (!p.aperto) return ''
  // «Per la voce» vale dove le voci si scrivono: non nel SAL, né sulle pagine di analisi, modello e tavole
  const vocale = !!r && !o.inSal && !o.perAnalisi && o.perBim == null && o.perPdf == null
  if (p.scheda === 'voce' && !vocale) p = { ...p, scheda: 'progetto' }
  const schede: [SchedaPrezzi, string][] = [['progetto', nomePrimaScheda(r)], ['prezzario', 'Prezzario'], ['altro', 'Altro progetto'], ...(vocale ? [['voce', 'Voce'] as [SchedaPrezzi, string]] : [])]
  const corpo = p.scheda === 'voce' && vocale ? schedaPerVoce(p, r!.stato === 'aperta' && r!.tipo !== 'contratto') : p.scheda === 'prezzario' ? schedaPrezzario(r, p, o) : p.scheda === 'altro' ? schedaAltro(r, p, o) : schedaProgetto(r, p, o)
  const scrive = o.scrive ?? (!!r && r.stato === 'aperta')
  return `<aside class="lv-prezzi" id="lv-prezzi" aria-label="Elenco prezzi">${manigliaHtml('--pz-w', { lato: 'sinistra', min: 220, max: 720 })}
    <div class="lv-pz-hd">
      <div class="lv-pz-t">Elenco prezzi<span>${o.perBim ? '＋: la voce nasce con le misure dal modello' : o.perPdf ? '＋: la voce nasce con le misure dalla tavola' : o.perAnalisi ? '＋: la voce entra come riga dell\'analisi' : o.inSal ? (scrive ? '＋: la voce entra nel libretto' : 'il SAL è emesso: si consulta') : scrive ? 'doppio clic o ＋: la voce entra nella tappa aperta' : 'in sola lettura'}</span></div>
      <button class="ehb-icon-btn" onclick="lvPzChiudi()" title="Chiudi il pannello (si riapre da «≡ Prezzi» nella barra)" aria-label="Chiudi il pannello">✕</button>
    </div>
    ${o.perBim ? `<div class="lv-pz-sost" role="status"><span>⬚ <b>Modello BIM</b> · ${o.perBim} ${o.perBim === 1 ? 'scelto' : 'scelti'}: ＋ (o doppio clic) sull'articolo crea la voce, con una riga di misura per elemento. Si possono assegnare più voci di fila.</span><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvBimAssegnaFine()">Fine</button></div>` : ''}
    ${o.perPdf ? `<div class="lv-pz-sost" role="status"><span>⟋ <b>Misure da PDF</b> · ${o.perPdf} ${o.perPdf === 1 ? 'misura scelta' : 'misure scelte'}: ＋ (o doppio clic) sull'articolo crea la voce, con una riga di misura per misura. Si possono assegnare più voci di fila.</span><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvTavAssegnaFine()">Fine</button></div>` : ''}
    ${p.sostituisci?.length ? `<div class="lv-pz-sost" role="status"><span>⇄ <b>Cambia articolo</b> a ${p.sostituisci.length === 1 ? '1 voce' : `${p.sostituisci.length} voci`}: ＋ (o doppio clic) sull'articolo nuovo lo sostituisce. Le misure restano.</span><button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvPzSostAnnulla()">Annulla</button></div>` : ''}
    <div class="lv-pz-schede" role="tablist">${schede.map(([id, t]) => `<button role="tab" class="lv-pz-scheda${p.scheda === id ? ' is-on' : ''}" aria-selected="${p.scheda === id}" onclick="lvPzScheda('${id}')"${id === 'voce' ? ' title="Per la voce su cui sei: simili nel prezzario, usate con lei in altri lavori, misure"' : ''}>${esc(t)}</button>`).join('')}</div>
    ${selettore(p)}
    ${p.scheda === 'voce' && vocale ? '' : '<input type="search" class="lv-pz-q" id="lv-pz-q" value="' + esc(p.q) + '" placeholder="⌕ codice o parole" aria-label="Cerca nei prezzi" oninput="lvPzCerca(this.value)" autocomplete="off">'}
    <div class="lv-pz-body" id="lv-pz-body">${corpo}</div>
  </aside>`
}
