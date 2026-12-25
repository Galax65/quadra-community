/**
 * LA SCHERMATA UNICA — tappa 2 di Docs/07-Un-lavoro-un-modulo.md.
 *
 * Una tappa del lavoro si apre sempre qui: testata, barra, griglia delle voci
 * con le misure di dettaglio, piede. Cambia solo quello che si scrive e se si
 * può ancora scrivere: una revisione consegnata si legge e basta. Tutto è fatto
 * con i moduli condivisi (griglia, celle, tabella delle misure, barra, testata,
 * piede): qui si decide solo che cosa ci va.
 *
 * Modulo PURO: riceve il lavoro e lo stato della vista, restituisce HTML. I
 * comandi sono funzioni globali `lv…` che main.ts espone.
 */
import {
  FASE_PROGETTO, FASE_CONTRATTO, FASE_SAL, FASE_PERIZIA, OPZ_ORDINE, type StrutturaFase, grigliaHtml, nascosteDi, senzaNascoste, rigaDettaglioHtml, righeFoglioHtml, piedeFaseHtml, piedeHtml, testataHtml, barraVoci,
  type RigaGriglia, type RigaVoce, type Cella, type AzioniMisure,
} from '../../shared/griglia'
import { SCELTE_FILE, haParte, normalizzaParti, partiDi, nomeSolo,
  nomeTappa, percorsoDi, datiContabilita, importiRevisione, importiContratto, importiAvanzamento, diSicurezza, prezzoVoce, quantitaVoce, quantitaEseguita, rigaDi, misurata, contratto,
  numeriVoci, numeroDi, revisione, sigla, strutturaDi, vociEccedenti, totaleSotto, quotaDaSotto, importiPerizia, primoSuperato, contoFinale, vigente, offertaModificabile, ribassoArticolo, type ImportiPerizia, type Lavoro, type Revisione, type Voce, type Articolo, type Avanzamento, importoEseguito } from '../../shared/lavoro'
import type { LavoroRecente } from '../../shared/bus'
import { importoQta } from '../../shared/importo'
import { CAT_SEP } from '../../shared/xpwe/xpwe'
import { CON_DOCUMENTI } from './ponte-documenti'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
/** Un id dentro un attributo onclick tra apici singoli. */
const q = (s: string): string => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`

export const fmt = (n: number, dec = 2): string => (Number.isFinite(n) ? n : 0).toLocaleString('it-IT', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: 'always' } as unknown as Intl.NumberFormatOptions)
export const eur = (n: number): string => '€ ' + fmt(n)
const numIn = (n: number | null | undefined): string => (n == null || n === 0 ? '' : String(n).replace('.', ','))

/** Il piede delle tappe: a sinistra il posto dell'indicatore dei controlli, che riempie comandi-revisore.ts. */
const PIEDE = { id: 'lv-piede', azioni: '<span id="lv-rv-ind"></span>' }

/** Lo stato della vista: non è un dato del lavoro, non va nel file. */
export interface Vista {
  /** Il prossimo passo (HTML già pronto), se c'è. */
  passo?: string
  q: string
  ordine: 'manuale' | 'categorie' | 'wbs'
  /** Solo voci: le misure si nascondono, ogni voce sta su una riga (si riaprono una per una). */
  soloVoci?: boolean
  /** Con «solo voci»: le voci riaperte una per una. */
  aperte: Set<string>
  /** Nel foglio (misure a vista): le voci chiuse una per una. */
  chiuse?: Set<string>
  /** Il pannello prezzi a destra è aperto. */
  prezziAperti?: boolean
  /** Nel SAL: solo le voci misurate, quelle oltre il contratto, o tutto. In perizia: solo le variate, o tutto. */
  mostra?: 'misurate' | 'eccedenti' | 'variate' | 'tutte'
  /** Nelle viste per categorie o WBS: i rami chiusi (chiave «ordine|percorso»). */
  gruppiChiusi?: Set<string>
  /** Le voci selezionate (clic sul numero, ⇧ e ⌘/Ctrl) e l'ultima cliccata, da cui parte ⇧. */
  sel?: Set<string>
  ancora?: string
}

/**
 * Il percorso di una voce nella vista raggruppata: supercategoria › categoria ›
 * sottocategoria, o i livelli del codice WBS (01 › 01.02 › 01.02.03). Ogni livello
 * è un ramo che si apre e si chiude.
 */
export function percorsoGruppo(r: Revisione, v: Voce, ordine: Vista['ordine']): { chiave: string; titolo: string }[] {
  if (ordine === 'wbs') {
    if (!v.wbs) return [{ chiave: 'wbs|—', titolo: 'Senza WBS' }]
    const parti = v.wbs.split('.')
    const nodi = strutturaDi(r).wbsNodi
    return parti.map((_, i) => {
      const cod = parti.slice(0, i + 1).join('.')
      return { chiave: `wbs|${cod}`, titolo: `WBS ${cod}${nodi[cod] ? ` — ${nodi[cod]}` : ''}` }
    }).filter((x, i, arr) => i === arr.length - 1 || nodi[x.chiave.slice(4)])
  }
  if (!v.categoria) return [{ chiave: 'cat|—', titolo: 'Senza categoria' }]
  const parti = v.categoria.split(CAT_SEP)
  return parti.map((t, i) => ({ chiave: `cat|${parti.slice(0, i + 1).join(CAT_SEP)}`, titolo: t }))
}

/**
 * Le misure di una voce sono a vista? Nel foglio sì, salvo le chiuse; con «solo voci» no, salvo le riaperte.
 * `vuota`: una voce del SAL senza misure sta su una riga sola, finché non la si apre per scriverle.
 */
export function misureAVista(vista: Vista, id: string, vuota = false): boolean {
  return vista.soloVoci || vuota ? vista.aperte.has(id) : !vista.chiuse?.has(id)
}

/** I comandi delle righe di misura di una voce: gli stessi nel computo e nel libretto. */
function azioniMisure(id: string, extra: Partial<AzioniMisure> = {}): AzioniMisure {
  return {
    set: (i, c) => `lvMisSet(${q(id)},${i},'${c}',this.value)`,
    tasti: (i, c) => `lvMisTasti(event,${q(id)},${i},'${c}')`,
    duplica: (i) => `lvMisDuplica(${q(id)},${i})`,
    elimina: (i) => `lvMisElimina(${q(id)},${i})`,
    menu: (i) => `lvMisMenu(event,${q(id)},${i})`,
    incollaQui: (i) => `lvMisIncolla(event,${q(id)},${i})`,
    aggiungi: `lvMisAggiungi(${q(id)},1)`,
    detrazione: `lvMisAggiungi(${q(id)},-1)`,
    ...extra,
  }
}

/** Che cosa dice la testata di una revisione: nome, fase, stato. */
export function titoloRevisione(r: Revisione, privato = false): string {
  if (r.tipo === 'contratto') return 'Contratto'
  if (r.tipo === 'perizia') return nomeSolo(r, { ripiego: 'Perizia di variante' })
  return `Computo · ${nomeSolo(r, { privato })}`
}
export function statoRevisione(r: Revisione): string {
  if (r.stato === 'aperta') return r.tipo === 'contratto' ? 'in definizione' : r.tipo === 'perizia' ? 'in bozza' : 'in lavorazione'
  return r.tipo === 'contratto' ? 'in vigore' : r.tipo === 'perizia' ? 'approvata' : 'consegnata'
}

/* ── La griglia ───────────────────────────────────────────────────────── */

/** Accanto a un nuovo prezzo (o a un articolo segnato): se il ribasso d'asta lo tocca. */
function chipRibasso(c: Revisione | null, r: Revisione, a: Articolo, v: Voce): string[] {
  if (!c || diSicurezza(v, a) || !(a.origine === 'np' || a.origine === 'analisi' || a.soggettoRibasso != null)) return []
  const rib = ribassoArticolo(c, r, a, v)
  const scelto = a.soggettoRibasso != null ? ' (scelto)' : ''
  return [rib
    ? `<span class="lv-chip" title="Il ribasso d'asta si applica a questo prezzo${scelto}">ribassato ${fmt(rib, rib % 1 ? 2 : 0)}%</span>`
    : `<span class="lv-chip" title="Il ribasso d'asta non si applica a questo prezzo${scelto}">non ribassato</span>`]
}

/** In perizia, accanto alla voce: com'era nel vigente e di quanto cambia. */
function chipPerizia(v: Voce, a: Articolo, cfr: ImportiPerizia): string[] {
  const x = cfr.perVoce.get(v.id)
  if (!x) return []
  if (x.qPrima == null) return ['<span class="lv-chip is-var" title="Voce che il contratto vigente non aveva">nuova in perizia</span>']
  const d = quantitaVoce(v) - x.qPrima
  return [`<span class="lv-chip is-var" title="Quantità nel contratto vigente e variazione">vigente ${fmt(x.qPrima)} ${esc(a.um)} → ${d >= 0 ? '+' : '−'}${fmt(Math.abs(d))}</span>`]
}

/** Il sotto-computo di una voce a corpo, sotto le sue misure: lavorazioni, importi, quadratura col corpo. */
function sottoComputoHtml(r: Revisione, v: Voce, a: Articolo, scrive: boolean): string {
  const sc = v.sottoComputo || []
  const corpo = importoQta(quantitaVoce(v), prezzoVoce(r, v, a), a.um)
  const tot = totaleSotto(v)
  const cella = (i: number, k: string, val: string, extra = ''): string => scrive ? `<input value="${esc(val)}" onchange="lvSc(${q(v.id)},${i},'${k}',this.value)" ${extra}>` : esc(val)
  const nIn = (x: number | null | undefined): string => (x == null ? '' : String(x).replace('.', ','))
  return `<div class="lv-sc">
    <div class="ehb-mis-titolo">Sotto-computo del corpo d'opera — la quota del SAL si ricava da qui</div>
    ${sc.length ? `<table class="lv-ct-tab"><thead><tr><th>Codice</th><th>Lavorazione</th><th>U.M.</th><th>Quantità</th><th>€ unit.</th><th>Importo</th><th></th></tr></thead><tbody>
      ${sc.map((x, i) => `<tr><td>${cella(i, 'codice', x.codice || '', 'style="width:80px"')}</td><td>${cella(i, 'descrizione', x.descrizione)}</td><td>${cella(i, 'um', x.um || '', 'style="width:50px"')}</td><td>${cella(i, 'qty', nIn(x.qty), 'inputmode="decimal" style="width:80px"')}</td><td>${cella(i, 'prezzo', nIn(x.prezzo), 'inputmode="decimal" style="width:80px"')}</td><td class="lv-ct-n">${eur((x.qty || 0) * (x.prezzo || 0))}</td><td>${scrive ? `<button class="ehb-icon-btn ehb-icon-btn--danger" title="Elimina" aria-label="Elimina" onclick="lvScTogli(${q(v.id)},${i})">✕</button>` : ''}</td></tr>`).join('')}
    </tbody></table>` : `<p class="lv-nota">${scrive ? 'Nessuna lavorazione: senza sotto-computo la quota del SAL si scrive a mano.' : 'Nessun sotto-computo.'}</p>`}
    ${scrive ? `<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvScNuova(${q(v.id)})">＋ Lavorazione</button>` : ''}
    ${sc.length ? `<p class="lv-nota">Sotto-computo ${eur(tot)} su corpo ${eur(corpo)}${Math.abs(tot - corpo) >= 0.005 ? ` — <b>non quadra</b> (${tot > corpo ? '+' : '−'} ${eur(Math.abs(tot - corpo))}): la quota si misura sul sotto-computo` : ' — quadra'}</p>` : ''}
  </div>`
}

/** La fase com'è a schermo: senza le colonne che l'utente ha nascosto. */
const aSchermo = <T extends StrutturaFase>(f: T): T => senzaNascoste(f, nascosteDi(f))

function rigaVoce(r: Revisione, v: Voce, a: Articolo, vista: Vista, n: number, cfr?: ImportiPerizia, offerta?: boolean, c: Revisione | null = null): RigaVoce {
  const scrive = r.stato === 'aperta'
  const qty = quantitaVoce(v)
  const misure = v.misure.length
  const aperta = misureAVista(vista, v.id)
  const quantita: Cella = misure
    ? { tipo: 'misurata', valore: fmt(qty), um: a.um, misure, id: `lv-q-${v.id}` }
    : scrive
      ? { tipo: 'campo', valore: numIn(v.quantita), um: a.um, segnaposto: '—', isola: true, comando: `lvSetQta(${q(v.id)},this.value)`, titolo: 'Quantità (virgola decimale, anche formule). Per il dettaglio scrivi le misure: «＋ misura»', id: `lv-q-${v.id}` }
      : { tipo: 'numero', testo: `${fmt(qty)} ${a.um}`.trim(), muto: !qty }
  // in perizia il prezzo di contratto è fisso: si scrive solo quello dei nuovi prezzi
  // nel contratto a prezzi unitari si scrive il prezzo OFFERTO (finché nessun SAL è emesso)
  const sic = diSicurezza(v, a)
  const offerto = r.tipo === 'contratto' && !!r.contratto?.prezziOfferti && !sic
  const prezzo: Cella = offerto && offerta
    ? { tipo: 'campo', valore: r.contratto!.prezziOfferti![a.id] != null ? fmt(r.contratto!.prezziOfferti![a.id]) : '', segnaposto: a.prezzo ? fmt(a.prezzo) : '—', isola: true, comando: `lvSetOfferto(${q(a.id)},this.value)`, titolo: "Prezzo unitario offerto dall'impresa: vuoto = vale il prezzo di progetto", id: `lv-p-${v.id}` }
    : scrive && (r.tipo !== 'perizia' || a.origine === 'np')
    ? { tipo: 'campo', valore: a.prezzo ? fmt(a.prezzo) : '', segnaposto: '—', isola: true, comando: `lvSetPrezzo(${q(a.id)},this.value)`, titolo: "Prezzo dell'articolo: vale per tutte le voci che lo usano", id: `lv-p-${v.id}` }
    : { tipo: 'numero', testo: a.prezzo ? fmt(prezzoVoce(r, v, a)) : '—' }
  const meta: string[] = []
  if (sic) meta.push(`<span class="lv-chip is-sic" title="Oneri della sicurezza: non soggetti a ribasso${v.sicurezza != null && v.sicurezza !== !!a.sicurezza ? ' (scelto per questa voce)' : ''}">sicurezza</span>`)
  if (a.prezzo == null && a.origine === 'prezzario') meta.push(scrive && r.tipo !== 'perizia'
    ? `<button class="lv-chip is-oltre" onclick="lvSenzaPrezzo(${q(r.id)},${q(a.id)})" title="Il prezzario non ne pubblica il prezzo: scrivine uno con la sua fonte, fanne un'analisi, o scegli un'altra voce">prezzo non pubblicato</button>`
    : '<span class="lv-chip is-oltre">prezzo non pubblicato</span>')
  if (v.corpo) meta.push('<span class="lv-chip" title="Lavoro a corpo">a corpo</span>')
  // categoria e WBS non stanno sulla riga della voce: le dice l'intestazione del
  // gruppo, nelle viste per categoria e per WBS; nell'ordine manuale la riga resta libera
  if (cfr) meta.push(...chipPerizia(v, a, cfr))
  if (r.tipo !== 'computo') meta.push(...chipRibasso(c, r, a, v))
  if (offerto) {
    const off = r.contratto!.prezziOfferti![a.id]
    meta.push(off != null
      ? `<span class="lv-chip" title="Prezzo di progetto">progetto ${eur(a.prezzo ?? 0)}</span>`
      : '<span class="lv-chip is-oltre" title="Manca il prezzo offerto: vale quello di progetto">prezzo offerto mancante</span>')
  }
  // la voce si trascina: nell'ordine manuale cambia posto, in un'altra finestra di Quadra
  // arriva con le misure (trascina.ts ascolta gli eventi sul documento)
  const sposta = scrive && vista.ordine === 'manuale'
  const trascina = ' draggable="true"'
  const importo: Cella = { tipo: 'numero', testo: fmt(importoQta(qty, prezzoVoce(r, v, a), a.um)), id: `lv-i-${v.id}` }
  const testa: RigaVoce['celle'] = {
    codice: { tipo: 'codice', codice: a.codice, senza: '✎ libera', tono: a.origine === 'np' ? 'np' : !a.codice ? 'libera' : undefined, ...(a.origine === 'np' ? { etichetta: 'NP' } : {}) },
    designazione: {
      tipo: 'designazione', testo: a.descrizione, vuoto: 'voce libera — scrivi la descrizione con ✎',
      meta,
      // i comandi della voce, accanto ai suoi dati: modifica, ripeti, togli
      azioni: scrive ? `<span class="lv-voce-az"><button class="ehb-icon-btn" onclick="lvModificaVoce(${q(v.id)})" title="Codice, descrizione, unità, prezzo, categoria, WBS" aria-label="Codice, descrizione, unità, prezzo, categoria, WBS">✎</button><button class="ehb-icon-btn" onclick="lvDuplica(${q(v.id)})" title="Ripeti la voce: lo stesso articolo, con misure proprie" aria-label="Ripeti la voce">⧉</button><button class="ehb-icon-btn is-pericolo" onclick="lvElimina(${q(v.id)})" title="Elimina la voce dal${r.tipo === 'perizia' ? 'la perizia' : ' computo'} (l'articolo resta nell'elenco prezzi)">✕</button></span>` : '',
    },
  }
  // nel foglio la quantità sta sulla riga SOMMANO, sotto le sue misure
  const qSommano: Cella = misure ? { tipo: 'numero', testo: fmt(qty), id: `lv-q-${v.id}` } : quantita
  const etichettaVediVoce = (k: string): string => { const x = r.voci.find((y) => y.id === k); const ar = x && r.articoli.find((z) => z.id === x.articolo); return ar ? `${ar.codice || 'voce'} ${fmt(quantitaVoce(x!))} ${ar.um}` : 'voce tolta' }
  return {
    classe: `${aperta ? 'lv-voce is-foglio' : 'lv-voce'}${vista.sel?.has(v.id) ? ' is-sel' : ''}`,
    attributi: `data-voce="${esc(v.id)}" oncontextmenu="lvMenuVoce(event,${q(v.id)})" onclick="lvSeleziona(event,${q(v.id)})" ondblclick="lvVoceDoppioClic(event,${q(v.id)})"${trascina}`,
    sel: `<span class="lv-n" role="checkbox" tabindex="0" aria-label="Seleziona la voce ${n}" onkeydown="if(event.key===' '){event.preventDefault();lvSeleziona(event,${q(v.id)},true)}" aria-checked="${!!vista.sel?.has(v.id)}" onclick="lvSeleziona(event,${q(v.id)},true)" title="Clic: seleziona la voce · ⇧ un tratto · ⌘/Ctrl una per una · trascina ${sposta ? 'per spostarla, o ' : ''}in un'altra finestra per copiarla con le misure" style="cursor:grab">${n}</span><button class="lv-piega" onclick="lvToggleMisure(${q(v.id)})" title="${aperta ? 'Nascondi' : 'Mostra'} le misure" aria-expanded="${aperta}">${aperta ? '▾' : '▸'}</button>`,
    celle: aperta ? testa : { ...testa, quantita, prezzo, importo },
    dopo: aperta
      ? righeFoglioHtml(aSchermo(FASE_PROGETTO), {
          righe: v.misure, um: a.um, fmt: (x) => fmt(x), soloLettura: !scrive, conSelezione: true,
          attributi: `data-voce="${esc(v.id)}" oncontextmenu="lvMenuVoce(event,${q(v.id)})"`,
          etichettaVediVoce,
          azioni: azioniMisure(v.id, { vediVoce: (i) => `lvMisVediVoce(${q(v.id)},${i})` }),
          sommano: { quantita: qSommano, prezzo, importo },
        }) + (v.corpo ? rigaDettaglioHtml(aSchermo(FASE_PROGETTO), { conSelezione: true, attributi: `data-voce="${esc(v.id)}"`, contenuto: sottoComputoHtml(r, v, a, scrive) }) : '')
      : '',
  }
}

/** Le voci a schermo, filtrate dalla ricerca e ordinate come si è scelto. */
export function vociVisibili(r: Revisione, vista: Vista): { voce: Voce; articolo: Articolo; n: number }[] {
  const art = new Map(r.articoli.map((a) => [a.id, a]))
  const tutte = r.voci.map((v, i) => ({ voce: v, articolo: art.get(v.articolo)!, n: i + 1 })).filter((x) => x.articolo)
  const s = vista.q.trim().toLowerCase()
  const cercate = s ? tutte.filter((x) => `${x.articolo.codice} ${x.articolo.descrizione} ${x.voce.categoria || ''}`.toLowerCase().includes(s)) : tutte
  if (vista.ordine === 'manuale') return cercate
  // l'ordine è quello della STRUTTURA (pagina «Categorie e WBS»: rami spostati con ↑↓,
  // WBS per codice), non quello alfabetico; dentro un gruppo, l'ordine del computo.
  // Si ordinano TUTTE le voci (non solo le cercate) e si numerano in quell'ordine:
  // il numero a schermo è quello della stampa raggruppata allo stesso modo, e una
  // voce spostata in fondo dalla struttura non resta «n. 1» in fondo all'elenco.
  const numero = numeriVoci(r, vista.ordine)
  return cercate.map((x) => ({ ...x, n: numero.get(x.voce.id)! })).sort((a, b) => a.n - b.n)
}

export function grigliaRevisione(r: Revisione, vista: Vista, cfr?: ImportiPerizia, offerta?: boolean, c: Revisione | null = null): string {
  const soloVariate = !!cfr && vista.mostra === 'variate'
  const vis = vociVisibili(r, vista).filter((x) => !soloVariate || cfr!.perVoce.has(x.voce.id) || (!!vista.soloVoci && vista.aperte.has(x.voce.id)))
  const righe: RigaGriglia[] = []
  if (vista.ordine === 'manuale') {
    for (const x of vis) righe.push(rigaVoce(r, x.voce, x.articolo, vista, x.n, cfr, offerta, c))
  } else {
    // i rami: ognuno con il numero delle voci e il loro importo, e si apre e si chiude
    // (durante una ricerca restano tutti aperti: si vede dove sta quello che si cerca)
    const percorsi = new Map(vis.map((x) => [x.voce.id, percorsoGruppo(r, x.voce, vista.ordine)]))
    const somma = new Map<string, { n: number; importo: number }>()
    for (const x of vis) for (const g of percorsi.get(x.voce.id)!) {
      const s = somma.get(g.chiave) ?? { n: 0, importo: 0 }
      s.n++; s.importo += importoQta(quantitaVoce(x.voce), prezzoVoce(r, x.voce, x.articolo), x.articolo.um)
      somma.set(g.chiave, s)
    }
    const chiusi = vista.q.trim() ? new Set<string>() : (vista.gruppiChiusi ?? new Set<string>())
    let aperti: string[] = []
    for (const x of vis) {
      const p = percorsi.get(x.voce.id)!
      p.forEach((g, liv) => {
        if (aperti[liv] === g.chiave) return
        aperti = [...aperti.slice(0, liv), g.chiave]
        // un ramo dentro un ramo chiuso non si mostra
        if (p.slice(0, liv).some((s) => chiusi.has(s.chiave))) return
        const chiuso = chiusi.has(g.chiave)
        const s = somma.get(g.chiave)!
        righe.push({
          tipo: 'gruppo', titolo: g.titolo, livello: Math.min(liv, 2),
          nota: ` · ${s.n} voc${s.n === 1 ? 'e' : 'i'} · € ${fmt(Math.round(s.importo * 100) / 100)}`,
          prima: `<button class="lv-piega" onclick="lvGruppo(${q(g.chiave)})" title="${chiuso ? 'Apri' : 'Chiudi'} il ramo" aria-expanded="${!chiuso}">${chiuso ? '▸' : '▾'}</button> `,
          attributi: `data-gruppo="${esc(g.chiave)}"`,
        })
      })
      if (p.some((g) => chiusi.has(g.chiave))) continue
      righe.push(rigaVoce(r, x.voce, x.articolo, vista, x.n, cfr, offerta, c))
    }
  }
  return grigliaHtml({
    fase: aSchermo(FASE_PROGETTO), colonne: { nascoste: nascosteDi(FASE_PROGETTO).length, onclick: 'lvColonne(event)' }, righe, selezione: { tutte: 'lvSelTutte(this.checked)', piena: r.voci.some((v) => vista.sel?.has(v.id)) }, idCorpo: 'lv-corpo',
    vuoto: vista.q ? 'Nessuna voce corrisponde alla ricerca.'
      : soloVariate ? 'Nessuna voce variata: cambia le quantità in «Tutto il contratto», o porta un nuovo prezzo con «＋» dall\'elenco a destra.'
      : r.stato === 'aperta' ? 'Computo vuoto. Si può cominciare dalle categorie e dalle lavorazioni tipiche («Partenza guidata…» qui sopra, o in «⋯ Altro»). Le voci si prendono dal prezzario («≡ Prezzi», scheda Prezzario), si scrivono («＋ Voce libera»), si importano («⇩ XPWE») o si copiano con le misure da un altro computo («≡ Prezzi», scheda Altro progetto → Voci con misure; oppure ⌘/Ctrl+V di voci copiate).' : 'Questa revisione non ha voci.',
  })
}

/* ── La pagina intera ─────────────────────────────────────────────────── */

export function paginaRevisione(l: Lavoro, r: Revisione, vista: Vista, selbar = ''): string {
  const scrive = r.stato === 'aperta'
  // l'offerta del contratto (ribasso o prezzi offerti) si corregge finché nessun SAL è emesso
  const offerta = r.tipo === 'contratto' && offertaModificabile(l)
  const imp = importiRevisione(r)
  const perizia = r.tipo === 'perizia'
  const cfr = perizia ? importiPerizia(l, r.id) : undefined
  // il limite dell'art. 120 più grave superato (nel privato non ce ne sono)
  const limite = cfr ? primoSuperato(cfr.controlli) : null
  const ultimoAv = [...l.avanzamenti].sort((x, y) => x.ordine - y.ordine).pop()
  const salDopo = !ultimoAv || (ultimoAv.tipo === 'sal' && ultimoAv.stato === 'emesso')
  const extra = perizia
    ? (scrive
      ? [{ etichetta: '✓ Approva…', titolo: 'La perizia approvata diventa il contratto vigente: i SAL successivi ne portano prezzi e numero', onclick: 'lvConsegna()', stile: 'accent' as const }]
      : [
          ...(vigente(l)?.id === r.id && salDopo ? [{ etichetta: `＋ SAL n. ${(ultimoAv?.n ?? 0) + 1}…`, titolo: 'Il SAL successivo, ai prezzi di questa perizia', onclick: 'lvNuovoSal()', stile: 'accent' as const }] : []),
          ...(vigente(l)?.id === r.id && ultimoAv && ultimoAv.stato === 'bozza' && ultimoAv.tipo !== 'cre'
            ? [{ etichetta: `→ ${titoloAvanzamento(ultimoAv)}`, titolo: `Il ${titoloAvanzamento(ultimoAv)} è in bozza e misura già ai prezzi di questa perizia: si emette quello, poi si apre il successivo`, onclick: `lvApri('${ultimoAv.id}')`, stile: 'accent' as const }]
            : []),
          { etichetta: '↺ Riapri', titolo: 'Torna in bozza (se nessun SAL ne ha già usato i prezzi)', onclick: 'lvRiapri()', stile: 'ghost' as const },
        ])
    : r.tipo === 'contratto'
    ? (scrive
      // un contratto ancora «in definizione» (file di prima): si mette in vigore
      ? [{ etichetta: '✓ In vigore…', titolo: 'Il contratto entra in vigore: da qui si apre il SAL', onclick: 'lvConsegna()', stile: 'accent' as const }]
      : l.avanzamenti.length ? [] : [{ etichetta: '＋ SAL n. 1…', titolo: 'Apre il primo stato di avanzamento: si misura l\'eseguito nella stessa griglia', onclick: 'lvNuovoSal()', stile: 'accent' as const }])
    : scrive
      ? [{ etichetta: '✓ Consegna il progetto…', titolo: 'Consegna degli elaborati di progetto (non dei lavori): chiude la revisione, da qui si legge e non si modifica più. Si può riaprire finché niente ci poggia sopra.', onclick: 'lvConsegna()', stile: 'accent' as const }]
      : [
          ...(r.tipo === 'computo' && !contratto(l) && haParte(l, 'contabilita') ? [{ etichetta: '→ Contratto…', titolo: 'Questo computo consegnato diventa contratto: si fissa il ribasso d\'asta', onclick: 'lvPromuovi()', stile: 'accent' as const }] : []),
          ...(r.tipo === 'computo' && !contratto(l) ? [{ etichetta: '＋ Nuova revisione…', titolo: 'Una revisione nuova, copiata da questa: ci si lavora sopra, questa resta com\'è', onclick: 'lvNuovaDaQuesta()', stile: 'ghost' as const }] : []),
          { etichetta: '↺ Riapri', titolo: 'Torna in lavorazione (se niente ci poggia sopra)', onclick: 'lvRiapri()', stile: 'ghost' as const },
        ]
  const testata = testataHtml({
    titolo: titoloRevisione(r, !!datiContabilita(l).privato),
    revisione: sigla(r.numero),
    sottotitolo: `${r.voci.length} voc${r.voci.length === 1 ? 'e' : 'i'} · ${r.data}`,
    pastiglie: [
      { testo: r.tipo === 'computo' ? 'progetto' : r.tipo, tono: 'fase' },
      { testo: statoRevisione(r), ...(scrive ? { tono: 'bozza' as const } : {}) },
      ...(scrive ? [] : [{ testo: offerta ? '🔒 voci · offerta correggibile' : '🔒 sola lettura' }]),
    ],
    stampa: { onclick: 'lvStampa()', titolo: 'Le stampe di questa revisione: computo metrico, elenco prezzi, stima dei lavori' },
    avanti: extra.find((x) => x.stile === 'accent'),
    altro: { onclick: 'lvMenuAltro(event)', titolo: 'Tutte le azioni della revisione: elenco prezzi, struttura, quadro economico, varia i prezzi… (anche col tasto destro)' },
  })
  const barra = barraVoci({
    cerca: { valore: vista.q, onInput: 'lvCerca(this.value)', placeholder: perizia ? '⌕ cerca nella perizia' : r.tipo === 'contratto' ? '⌕ cerca nel contratto' : '⌕ cerca nel computo' },
    // in perizia la barra mostra variate/tutte al posto dell'ordine: la prima riga resta una
    ...(perizia ? {} : { ordine: { valore: vista.ordine, opzioni: OPZ_ORDINE, onclickTpl: "lvOrdine('%v')" } }),
    ...(perizia ? { mostra: { valore: vista.mostra === 'variate' ? 'variate' : 'tutte', opzioni: FASE_PERIZIA.mostra || [], onclickTpl: "lvMostra('%v')" } } : {}),
    espandi: { tutteAperte: !vista.soloVoci, onclick: 'lvEspandiTutte()' },
    // nelle viste raggruppate, un tasto solo accanto alle misure: chiude tutti i rami (si apre poi solo quello che serve) o li riapre
    ...(vista.ordine !== 'manuale' && !perizia ? { rami: { chiusi: !!vista.gruppiChiusi?.size, onclick: `lvGruppiTutti(${vista.gruppiChiusi?.size ? 'true' : 'false'})` } } : {}),
    aggiungi: [
      { etichetta: '≡ Prezzi', attiva: !!vista.prezziAperti, titolo: vista.prezziAperti ? "Chiudi la colonna dei prezzi a destra" : "Apri a destra i prezzi da cui pescare: elenco del progetto, prezzario, altro progetto", onclick: 'lvPzAlterna()' },
      ...(scrive ? [{ etichetta: '＋ Voce libera', titolo: 'Una voce nuova: codice, descrizione e prezzo si scrivono con ✎', onclick: 'lvVoceLibera()' }, { etichetta: '★ Dalla libreria', titolo: 'Una voce salvata nella libreria dello studio', onclick: "lvLibInserisci('voci')" }] : []),
    ],
    dati: scrive && (r.tipo === 'computo' || perizia) ? [{ etichetta: '⇩ XPWE / Excel', titolo: perizia ? 'Importa la perizia preparata con un altro programma (XPWE o Excel): i prezzi di contratto restano, gli articoli nuovi sono NP' : 'Importa un computo XPWE o Excel (da un altro programma) in questa revisione: dall\'Excel le voci entrano con la quantità, senza le righe di misura', onclick: 'lvImportaXpwe()', stile: 'ghost' }] : [],
    strumenti: r.tipo === 'computo' && !contratto(l) ? [
      { etichetta: '⟳ Aggiorna prezzi…', titolo: scrive ? 'Porta l\'elenco prezzi a un prezzario (di solito il regionale dell\'anno nuovo), per codice: prima si vede che cosa cambia' : 'Una revisione nuova copiata da questa, coi prezzi portati al prezzario nuovo', onclick: 'lvPrezziDaPrezzario()', stile: 'ghost' },
    ] : perizia && scrive ? [
      { etichetta: '% Ribasso NP…', titolo: "Il ribasso d'asta su tutti i nuovi prezzi di questa perizia: come da contratto, soggetti o non soggetti", onclick: 'lvRibassoNp()', stile: 'ghost' },
    ] : offerta ? [
      { etichetta: '% Ribasso…', titolo: "Offerta a ribasso: il ribasso d'asta si deduce sul totale dei lavori di ogni SAL, mai sulla sicurezza", onclick: 'lvRibasso()', stile: 'ghost' },
      ...(r.contratto?.libero ? [{ etichetta: '€ Importo pattuito…', titolo: 'L\'importo pattuito col committente, se c\'è: il riferimento del lavoro', onclick: 'lvImportoPattuito()', stile: 'ghost' as const }] : []),
      ...(r.contratto?.prezziOfferti || r.contratto?.libero ? [] : [{ etichetta: '€ Prezzi unitari…', titolo: "Offerta a prezzi unitari: si scrive il prezzo offerto di ogni articolo, e il ribasso non si applica più", onclick: 'lvPrezziUnitari()', stile: 'ghost' as const }]),
    ] : [],
    extra: extra.filter((x) => x.stile !== 'accent'),
  })
  const ic = r.tipo === 'contratto' ? importiContratto(r) : null
  // la perizia si consegna a prezzi di progetto e NP, LORDI; il ribasso si scrive a parte
  const segno = (n: number): string => `${n >= 0 ? '+ ' : '− '}${eur(Math.abs(n))}`
  const piede = r.tipo === 'contratto' && r.contratto?.libero
    ? piedeHtml({
        sintesi: `Contratto a misura, senza computo · <b>${r.articoli.length}</b> articol${r.articoli.length === 1 ? 'o' : 'i'} in elenco${r.contratto.ribassoPct ? ` · ribasso ${fmt(r.contratto.ribassoPct, 4)}%` : ''}`,
        etichetta: r.contratto.importoPattuito ? 'Importo pattuito' : 'Importo',
        valore: r.contratto.importoPattuito ? eur(r.contratto.importoPattuito) : 'a misura',
        sotto: ['l\'elenco prezzi cresce dai SAL: si misura quello che si fa'],
      }, PIEDE)
    : cfr
    ? piedeHtml({
        sintesi: `<b>${cfr.variate}</b> voci variate su ${cfr.voci}`
          + `<span class="ehb-piede__muto"> · maggiori lavori ${eur(cfr.lordo.aumenti)} · minori ${eur(cfr.lordo.diminuzioni)}</span>`
          + `<div class="ehb-piede__muto">Contratto vigente ${eur(cfr.lordo.prima)} → con la perizia ${eur(cfr.lordo.dopo)}</div>`,
        etichetta: 'Differenza sul contratto vigente',
        valore: segno(cfr.lordo.differenza),
        sotto: [
          cfr.ribassoPct ? `al netto del ribasso ${fmt(cfr.ribassoPct, 4)}%: ${eur(cfr.prima)} → ${eur(cfr.dopo)} (${segno(cfr.differenza)})` : '',
          `sul contratto originario ${cfr.variazionePct == null ? '—' : `${cfr.variazionePct >= 0 ? '+' : '−'}${fmt(Math.abs(cfr.variazionePct))}%`}${limite ? ` — ${limite.titolo.toLowerCase()}: superato (${limite.norma})` : ''}`,
        ],
        allarme: !!limite,
      }, PIEDE)
    : ic
    ? piedeFaseHtml(FASE_CONTRATTO, {
        baseAsta: ic.baseAsta, contrattuale: ic.contrattuale, sicurezza: ic.sicurezza,
        ribasso: ic.ribassoPct != null ? `${fmt(ic.ribassoPct, 4)}%` : ic.ribassoRisultante != null ? `${fmt(ic.ribassoRisultante, 2)}% risultante dai prezzi offerti` : null,
      }, eur, PIEDE)
    : piedeFaseHtml(FASE_PROGETTO, {
        totale: imp.totale,
        sotto: [`lavori ${eur(imp.lavori)}${imp.sicurezza ? ` · sicurezza ${eur(imp.sicurezza)}` : ''}`],
      }, eur, PIEDE)
  return `<section class="lv-page${scrive ? '' : ' is-chiusa'}" oncontextmenu="lvMenuPagina(event)" data-stato="${r.stato}">
    ${testata}
    ${PASSO(vista)}${barra}${selbar}<div class="lv-body lv-body--griglia" id="lv-body">${grigliaRevisione(r, vista, cfr, offerta, contratto(l))}</div>
    ${piede}
  </section>`
}

/** Il prossimo passo, sotto la testata: una riga che c'è solo se c'è qualcosa da dire (comandi-aiuto.ts la tiene aggiornata). */
const PASSO = (v: Vista): string => `<div class="lv-passo" id="lv-passo" role="status">${v.passo ?? ''}</div>`

/** Data e ora di un file, all'italiana: «oggi alle 10:42», «ieri…», «03/12/2026». */
function quando(ms: number, adesso = Date.now()): string {
  const d = new Date(ms), g = (x: Date): string => x.toLocaleDateString('it-IT')
  const ora = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
  if (g(d) === g(new Date(adesso))) return `oggi alle ${ora}`
  if (g(d) === g(new Date(adesso - 864e5))) return `ieri alle ${ora}`
  return g(d)
}

/**
 * LA PAGINA INIZIALE: il lavoro senza tappe di computo, anche all'avvio del programma.
 *
 * Un lavoro non comincia dal computo: comincia dall'opera e da quello che fa lo
 * studio. Si AVVIA un lavoro privato (le pratiche edilizie, FVG o nazionali, in fila
 * come le si fa: sanatoria, studio di fattibilità, pratica, esecutivo) o un'opera
 * pubblica (le fasi del Codice); il computo si aggiunge dopo, se e dove serve.
 * Accanto, le scorciatoie di chi parte da qualcosa che ha già (un computo, un XPWE
 * di contratto, la contabilità senza computo, i costi della sicurezza, un documento
 * solo) e «Riprendi» (un lavoro salvato, i recenti, l'esempio).
 *
 * Avviato il lavoro, finché non c'è un computo la pagina è la sua: il percorso,
 * ogni tappa che apre i suoi documenti, e quello che si può aggiungere.
 */
export function paginaVuota(l: Lavoro, recenti: LavoroRecente[] = [], nellEdizione = CON_DOCUMENTI): string {
  // le parti usate in questo file (shared/lavoro/parti.ts): la pagina offre solo quello che serve
  const conDocumenti = nellEdizione && haParte(l, 'documenti'), conComputo = haParte(l, 'computo'), conContabilita = haParte(l, 'contabilita')
  const dc = datiContabilita(l)
  const avviato = !!l.dati.oggetto || Array.isArray(dc.percorso)
  const privato = !!dc.privato
  const elenco = recenti.length ? `
          <h4 class="lv-vuoto__h">Lavori recenti</h4>
          <ul class="lv-recenti">${recenti.map((x) => `
            <li><button class="lv-recenti__b" onclick="lvApriLavoro(${esc(q(x.percorso))})" title="${esc(x.percorso)}">
              <span class="lv-recenti__n">${esc(x.nome)}</span>
              <span class="lv-recenti__d">${esc(x.cartella)}</span>
              <span class="lv-recenti__t">${esc(quando(x.modificato))}</span>
            </button></li>`).join('')}
          </ul>` : ''
  const b = (onclick: string, testo: string, titolo: string, stile = 'ghost'): string =>
    `<button class="ehb-btn ehb-btn--${stile} ehb-btn--sm" onclick="${esc(onclick)}" title="${esc(titolo)}">${testo}</button>`
  const doc = (pagina: string, testo: string, titolo: string, stile = 'ghost'): string => !conDocumenti ? '' : b(`lvDocumenti(${q(pagina)})`, testo, titolo, stile)
  // le scorciatoie: si parte da qualcosa che c'è già
  const scorciatoie = [
    ...(conComputo ? [b('lvNuovoComputo()', '＋ Nuovo computo…', 'Un computo dal prezzario, in una fase qualunque: il lavoro nasce da lì')] : []),
    ...(conComputo && !conContabilita ? [b("lvNuovoComputo(undefined,{perXpwe:true})", '⇪ Computo da XPWE…', 'Un computo preparato con un altro programma, da un file XPWE')] : []),
    ...(conContabilita ? [
      b("lvNuovoComputo(undefined,{perXpwe:true,fase:'esecutivo'})", '⇪ Computo di contratto da XPWE…', 'Il computo esecutivo di contratto, preparato con un altro programma: per dirigere i lavori'),
      b('lvContabilitaLibera()', 'Contabilità senza computo…', 'Un contratto a misura in vigore da subito: l\'elenco prezzi cresce dal SAL'),
    ] : []),
    ...(conComputo ? [b('lvIniziaSicurezza()', '＋ Costi della sicurezza…', 'Sono il CSP di un\'opera progettata da altri: il computo dei soli costi della sicurezza, poi PSC e fascicolo')] : []),
    ...(conDocumenti && avviato ? [b('lvUnDocumento()', '＋ Un documento solo…', 'Solo un capitolato, una relazione CAM, un PSC, un piano di manutenzione: anche senza computo')] : []),
    b('lvApriDati()', 'Dati del lavoro →', 'Oggetto, committente, impresa, chi firma, il contratto: una pagina sola'),
    b("lvApri('pagina:tecnico')", 'Tecnico →', 'Chi firma: per le asseverazioni e gli atti, salvato su questo computer'),
  ].join('')
  const riprendi = `
        <article class="lv-strada lv-riprendi">
          <h3>Riprendi</h3>
          <div class="lv-strada__az">
            <button class="ehb-btn ehb-btn--sm" onclick="lvApriLavoro()" title="Un lavoro salvato (.quadra): computo, contratto, contabilità e documenti insieme">⇪ Apri un lavoro…</button>
            <button class="ehb-btn ehb-btn--ghost ehb-btn--sm" onclick="lvApriEsempio(true)" title="Un computo dimostrativo di 10 voci, per provare il programma: non tocca niente di tuo">◇ Apri l'esempio</button>
          </div>${elenco}
        </article>`

  if (avviato) {
    // il lavoro c'è, il computo no: il suo percorso, e quello che si aggiunge
    const tappe = privato ? percorsoDi(l) : []
    const fasiPub: [string, string][] = [['fase:pfte', 'PFTE'], ['fase:esecutivo', 'Progetto esecutivo'], ['fase:affidamento', 'Affidamento e contratto'], ['fase:esecuzione', 'Consegna ed esecuzione'], ['fase:chiusura', 'Conto finale e CRE']]
    const voci = privato
      ? tappe.map((t) => `<li>${conDocumenti ? `<a href="#" onclick="lvDocumenti(${esc(q(`fase:${t}`))});return false">${esc(nomeTappa(l, t))}</a>` : esc(nomeTappa(l, t))}</li>`).join('')
      : fasiPub.map(([p, t]) => `<li>${conDocumenti ? `<a href="#" onclick="lvDocumenti(${esc(q(p))});return false">${esc(t)}</a>` : esc(t)}</li>`).join('')
    const percorso = conDocumenti ? `
        <article class="lv-strada lv-strada--grande">
          <h3>${privato ? 'Il percorso del lavoro' : 'Le fasi dell\'opera'}</h3>
          <p>${privato ? 'Le tappe nell\'ordine in cui le fai: ognuna apre i suoi documenti in Documenti. Si spostano, si tolgono e se ne aggiungono dal percorso, o trascinando le sezioni nell\'albero.' : 'Le fasi del Codice dei contratti, nel loro ordine: ognuna apre i suoi documenti in Documenti.'}</p>
          ${voci ? `<ol class="lv-strada__tappe lv-strada__tappe--percorso">${voci}</ol>` : '<p><i>Il percorso è vuoto: edilizia libera, nessuna fase di progetto.</i></p>'}
          <div class="lv-strada__az">${privato ? doc('percorso', 'Il percorso: sposta, aggiungi →', 'Le tappe del lavoro privato, nell\'ordine che vuoi', 'accent-soft') : doc('mappa', 'Tutte le fasi e i documenti →', 'Il percorso intero, fase per fase', 'accent-soft')}${b('lvApriDati()', 'Dati del lavoro →', 'Oggetto, committente, intestatari, pratiche, incarico')}</div>
        </article>` : `
        <article class="lv-strada lv-strada--grande">
          <h3>Il lavoro</h3>
          <p>${privato ? 'Opera privata' : 'Opera pubblica'}${l.dati.committente ? ` · ${esc(String(l.dati.committente))}` : ''}${l.dati.comune ? ` · ${esc(String(l.dati.comune))}` : ''}</p>
          <div class="lv-strada__az">${b('lvApriDati()', 'Dati del lavoro →', 'Oggetto, committente, incarico', 'accent-soft')}</div>
        </article>`
    return `<section class="lv-page lv-vuoto">
    <div class="lv-vuoto__box lv-vuoto__box--strade">
      <h1>${esc([l.dati.codice, String(l.dati.oggetto || 'Lavoro senza oggetto')].filter(Boolean).join(' · '))}</h1>
      <p>${privato ? 'Lavoro privato' : 'Opera pubblica'}${l.dati.committente ? ` · ${esc(String(l.dati.committente))}` : ''}. Non c'è ancora un computo: ${privato ? 'è facoltativo, e si aggiunge quando una tappa lo chiede' : 'si aggiunge quando la fase lo chiede'}.</p>
      <div class="lv-strade lv-strade--avviato">${percorso}
        <article class="lv-strada">
          <h3>Aggiungi al lavoro</h3>
          <p>${conContabilita ? 'Un computo (anche da un altro programma), la contabilità, i costi della sicurezza.' : conComputo ? 'Un computo (anche da un altro programma), i costi della sicurezza.' : 'Un altro documento, i dati del lavoro.'}</p>
          <div class="lv-strada__az lv-strada__az--scorciatoie">${scorciatoie}</div>
        </article>${riprendi}
      </div>
    </div>
  </section>`
  }

  // la scelta del file: di partenza c'è tutto; il resto della pagina segue
  const scelta = [...(partiDi(l) ?? [])].join()
  const scelte = SCELTE_FILE.filter((x) => nellEdizione || x.id !== 'documenti').map((x) => {
    const on = (normalizzaParti(x.parti) ?? []).join() === scelta
    return `<button type="button" class="lv-scelta${on ? ' is-on' : ''}" aria-pressed="${on}" onclick="lvScegliParti('${x.id}')" title="${esc(x.nota)}"><b>${esc(x.titolo)}</b><span>${esc(x.nota)}</span></button>`
  })
  // da solo in questo file; lo stesso documento si unisce a un lavoro già cominciato (ponte-documenti.ts)
  if (nellEdizione) scelte.splice(1, 0, `<button type="button" class="lv-scelta" onclick="lvUnDocumento()" title="Un PSC, un capitolato, una relazione CAM…: si apre solo quello, senza computo né fasi"><b>Un documento solo…</b><span>un PSC, un capitolato, una relazione</span></button>`)
  return `<section class="lv-page lv-vuoto">
    <div class="lv-vuoto__box lv-vuoto__box--strade">
      <h1>Quadra — lavori pubblici e privati</h1>
      <p>Un lavoro comincia dall'opera e da quello che fai tu. ${conDocumenti ? 'Le tappe e i loro documenti vengono dopo, in Documenti; il computo si aggiunge quando serve, in qualunque tappa.' : conContabilita ? 'Il computo, il contratto e la contabilità si aggiungono quando servono.' : 'Le altre parti si aggiungono quando servono, dalla barra laterale.'}</p>
      <div class="lv-scelte" role="group" aria-label="Che cosa ti serve in questo file">
        <h2>Che cosa ti serve in questo file?</h2>
        <div class="lv-scelte__b">${scelte.join('')}</div>
      </div>
      <div class="lv-strade lv-strade--avvio${conDocumenti ? '' : ' lv-strade--senza-documenti'}">
        <article class="lv-strada lv-strada--grande">
          <h3>Lavoro privato</h3>
          <p>${conDocumenti ? 'Senza gara, con le pratiche edilizie del Friuli Venezia Giulia (L.R. 19/2009) o del Testo unico nazionale (D.P.R. 380/2001). Le tappe le scegli tu, nell\'ordine in cui le fai, e si spostano quando vuoi; il computo è facoltativo in ognuna.' : conContabilita ? 'Senza gara: il contratto fra privati, la contabilità a misura, il collaudo. Il computo è facoltativo.' : 'Senza gara: il computo per il committente, coi prezzi e le analisi.'}</p>
          <ol class="lv-strada__tappe">${(conDocumenti ? ['Sanatoria', 'Studio di fattibilità', 'Pratica edilizia', 'Esecutivo', 'Cantiere', 'Agibilità'] : !conContabilita ? ['Dati', 'Computo', 'Quadro economico'] : ['Dati', 'Computo o contabilità', 'SAL', 'Collaudo']).map((t) => `<li>${t}</li>`).join('')}</ol>
          <div class="lv-strada__az">${b('lvAvviaPrivato()', '＋ Avvia un lavoro privato…', 'Opera privata: oggetto, committente e intestatari, incarico, e le prime tappe del percorso. Senza computo', 'accent-soft')}</div>
        </article>
        <article class="lv-strada lv-strada--grande">
          <h3>Opera pubblica</h3>
          <p>${conDocumenti ? 'Il Codice dei contratti (D.Lgs. 36/2023): le fasi nel loro ordine, ognuna con gli elaborati e gli atti che chiede. Si comincia dalla fase dell\'incarico.' : conContabilita ? 'Il Codice dei contratti (D.Lgs. 36/2023): computo, quadro economico, contratto, contabilità e CRE.' : 'Il Codice dei contratti (D.Lgs. 36/2023): computo e quadro economico.'}</p>
          <ol class="lv-strada__tappe">${(conDocumenti ? ['PFTE', 'Esecutivo', 'Affidamento', 'Esecuzione', 'Conto finale'] : !conContabilita ? ['Dati', 'Computo', 'Quadro economico'] : ['Dati', 'Computo', 'Contratto', 'SAL', 'CRE']).map((t) => `<li>${t}</li>`).join('')}</ol>
          <div class="lv-strada__az">${b('lvAvviaPubblico()', "＋ Avvia un'opera pubblica…", 'Opera pubblica: oggetto, stazione appaltante, incarico, e la fase da cui si comincia. Senza computo', 'accent-soft')}</div>
        </article>
        <article class="lv-strada">
          <h3>Oppure parti da…</h3>
          <p>Qualcosa che hai già, o un pezzo solo del lavoro.</p>
          <div class="lv-strada__az lv-strada__az--scorciatoie">${scorciatoie}</div>
        </article>${riprendi}
      </div>
    </div>
  </section>`
}

/* ── Il SAL: la stessa pagina, si scrive l'eseguito ─────────────────────── */

export function titoloAvanzamento(a: Avanzamento): string {
  return a.tipo === 'sal' ? `SAL n. ${a.n}` : a.tipo === 'salFinale' ? 'SAL finale' : 'Certificato di regolare esecuzione'
}

function rigaSal(a: Avanzamento, r: Revisione, v: Voce, ar: Articolo, vista: Vista, n: number, c: Revisione | null = null): RigaVoce {
  const scrive = a.stato === 'bozza' && a.tipo !== 'cre'
  const riga = rigaDi(a, v.id)
  const aperta = misureAVista(vista, v.id, !v.corpo && !riga.misure.length)
  const qtyContratto = quantitaVoce(v)
  const eseguito = quantitaEseguita(riga)
  const qSotto = v.corpo ? quotaDaSotto(v, riga) : null
  const quantita: Cella = v.corpo && qSotto != null
    ? { tipo: 'numero', testo: `${fmt(riga.quotaPct ?? qSotto)} %`, muto: false }
    : v.corpo
    ? (scrive
      ? { tipo: 'campo', percento: true, valore: riga.quotaPct != null ? String(riga.quotaPct).replace('.', ',') : '', segnaposto: '%', isola: true, comando: `lvSalQuota(${q(v.id)},this.value)`, titolo: 'Lavoro a corpo: quota eseguita a tutto il SAL, in %', id: `lv-q-${v.id}` }
      : { tipo: 'numero', testo: `${fmt(riga.quotaPct ?? 0)} %` })
    : riga.misure.length
      ? { tipo: 'misurata', valore: fmt(eseguito), um: ar.um, misure: riga.misure.length, id: `lv-q-${v.id}` }
      : scrive
        ? { tipo: 'campo', valore: numIn(riga.quantita), um: ar.um, segnaposto: '—', isola: true, comando: `lvSalQta(${q(v.id)},this.value)`, titolo: "Eseguito a tutto il SAL. Per il dettaglio scrivi le misure: «＋ misura»", id: `lv-q-${v.id}` }
        : { tipo: 'numero', testo: `${fmt(eseguito)} ${ar.um}`.trim(), muto: !eseguito }
  const prezzo = prezzoVoce(r, v, ar)
  const importo = v.corpo ? importoQta(qtyContratto, prezzo, ar.um) * (riga.quotaPct ?? 0) / 100 : importoEseguito(riga, prezzo, ar.um)
  // la voce che supera il contratto si vede in blu
  const eccede = !v.corpo && eseguito > qtyContratto + 1e-9
  const meta = [
    `<span class="lv-chip" title="Quantità di contratto">contratto ${v.corpo ? 'a corpo' : `${fmt(qtyContratto)} ${esc(ar.um)}`}</span>`,
    ...(diSicurezza(v, ar) ? ['<span class="lv-chip is-sic">sicurezza</span>'] : []),
    ...chipRibasso(c, r, ar, v),
    ...(eccede ? [`<span class="lv-chip is-eccede" title="L'eseguito supera la quantità di contratto: si può contabilizzare, ma la quantità si ridetermina solo con una perizia">oltre il contratto +${fmt(eseguito - qtyContratto)} ${esc(ar.um)}</span>`] : []),
  ]
  // nel foglio (misure a vista) le voci a misura portano le loro righe e la riga SOMMANO
  const foglio = aperta && !v.corpo
  const testa: RigaVoce['celle'] = {
    codice: { tipo: 'codice', codice: ar.codice, tono: ar.origine === 'np' ? 'np' : undefined, ...(ar.origine === 'np' ? { etichetta: 'NP' } : {}) },
    designazione: { tipo: 'designazione', testo: ar.descrizione, meta },
  }
  const numeri: RigaVoce['celle'] = {
    quantita,
    prezzo: { tipo: 'numero', testo: v.corpo ? fmt(importoQta(qtyContratto, prezzo, ar.um)) : fmt(prezzo), muto: v.corpo },
    importo: { tipo: 'numero', testo: fmt(importo), id: `lv-i-${v.id}` },
  }
  return {
    classe: (eccede ? 'lv-voce is-eccede lv-voce--sal' : 'lv-voce lv-voce--sal') + (foglio ? ' is-foglio' : ''),
    attributi: `data-voce="${esc(v.id)}" oncontextmenu="lvMenuVoce(event,${q(v.id)})"`,
    sel: `<span class="lv-n">${n}</span>${(v.corpo ? !v.sottoComputo?.length : !scrive && !riga.misure.length) ? '' : `<button class="lv-piega" onclick="lvToggleMisure(${q(v.id)})" title="${aperta ? 'Chiudi' : 'Apri'} ${v.corpo ? 'il sotto-computo' : 'le misure'}" aria-expanded="${aperta}">${aperta ? '▾' : '▸'}</button>`}`,
    celle: foglio ? testa : { ...testa, ...numeri },
    dopo: aperta && v.corpo && v.sottoComputo?.length ? rigaDettaglioHtml(aSchermo(FASE_SAL), {
      conSelezione: true, attributi: `data-voce="${esc(v.id)}"`,
      contenuto: `<div class="lv-sc"><div class="ehb-mis-titolo">Sotto-computo: eseguito a tutto il SAL di ogni lavorazione — quota ${fmt(qSotto ?? 0)} %</div>
        <table class="lv-ct-tab"><thead><tr><th>Lavorazione</th><th>Previsto</th><th>Eseguito</th><th>Importo eseguito</th></tr></thead><tbody>
        ${v.sottoComputo.map((x) => { const e = riga.sotto?.find((y) => y.voceId === x.id); const qe = e?.quantita ?? 0
          return `<tr><td>${esc(x.codice ? x.codice + ' ' : '')}${esc(x.descrizione)}</td><td class="lv-ct-n">${fmt(x.qty || 0)} ${esc(x.um || '')}</td><td>${scrive ? `<input value="${qe ? String(qe).replace('.', ',') : ''}" inputmode="decimal" style="width:90px" onchange="lvScEseg(${q(v.id)},${q(x.id)},this.value)">` : `${fmt(qe)}`}</td><td class="lv-ct-n">${eur(qe * (x.prezzo || 0))}</td></tr>` }).join('')}
        </tbody></table></div>`,
    }) : foglio ? righeFoglioHtml(aSchermo(FASE_SAL), {
      righe: riga.misure, um: ar.um, fmt: (x) => fmt(x), soloLettura: !scrive, conSelezione: true,
      attributi: `data-voce="${esc(v.id)}" oncontextmenu="lvMenuVoce(event,${q(v.id)})"`,
      etichetta: `A TUTTO IL SAL${ar.um ? ' ' + ar.um : ''}`,
      azioni: azioniMisure(v.id),
      sommano: { ...numeri, quantita: riga.misure.length ? { tipo: 'numero', testo: fmt(eseguito), id: `lv-q-${v.id}` } : quantita },
    }) : '',
  }
}

export function paginaAvanzamento(l: Lavoro, a: Avanzamento, vista: Vista, proposte = ''): string {
  const cre = a.tipo === 'cre'
  // contabilità senza computo: l'elenco prezzi cresce dal SAL
  const libero = !!contratto(l)?.contratto?.libero
  // il CRE certifica lo stato finale: le misure si leggono, non si scrivono
  const scrive = a.stato === 'bozza' && !cre
  const r = revisione(l, a.leggeDa)
  const art = new Map(r.articoli.map((x) => [x.id, x]))
  const mostra = vista.mostra === 'tutte' ? 'tutte' : vista.mostra === 'eccedenti' ? 'eccedenti' : 'misurate'
  const eccedenti = vociEccedenti(l, a)
  const s = vista.q.trim().toLowerCase()
  const tutte = r.voci.map((v, i) => ({ v, ar: art.get(v.articolo)!, n: i + 1 })).filter((x) => x.ar)
  const vis = tutte
    .filter((x) => mostra === 'tutte' || (mostra === 'eccedenti' ? eccedenti.some((e) => e.voce === x.v.id) : misurata(rigaDi(a, x.v.id))) || (vista.soloVoci && vista.aperte.has(x.v.id)))
    .filter((x) => !s || `${x.ar.codice} ${x.ar.descrizione} ${x.v.categoria || ''}`.toLowerCase().includes(s))
  const imp = importiAvanzamento(l, a.id)
  const ultimo = !l.avanzamenti.some((x) => x.ordine > a.ordine)
  const titolo = titoloAvanzamento(a)
  const bozza = a.stato === 'bozza'
  const extra = bozza
    ? [cre
        ? { etichetta: '✓ Approva…', titolo: 'Il certificato di regolare esecuzione si approva: il lavoro è chiuso', onclick: 'lvEmetti()', stile: 'accent' as const }
        : { etichetta: '✓ Emetti…', titolo: a.tipo === 'salFinale' ? 'Lo stato finale si emette: dopo viene il CRE' : 'Il SAL si emette: da qui è in sola lettura, e si può aprire il successivo', onclick: 'lvEmetti()', stile: 'accent' as const }]
    : [
        ...(ultimo && a.tipo === 'sal' && !l.revisioni.some((x) => x.tipo === 'perizia' && x.stato === 'aperta' && x.ordine < a.ordine)
          ? [{ etichetta: `＋ SAL n. ${a.n + 1}…`, titolo: 'Il SAL successivo: riparte dalle misure di questo', onclick: 'lvNuovoSal()', stile: 'accent' as const },
             { etichetta: '⚑ SAL finale…', titolo: "Lo stato finale dei lavori: l'ultimo avanzamento, riparte dalle misure di questo", onclick: 'lvSalFinale()', stile: 'ghost' as const }]
          : []),
        ...(ultimo && a.tipo === 'salFinale' ? [{ etichetta: '＋ CRE…', titolo: 'Il certificato di regolare esecuzione, sullo stato finale', onclick: 'lvCre()', stile: 'accent' as const }] : []),
        ...(ultimo ? [{ etichetta: '↺ Riapri', titolo: 'Torna in bozza (è l\'ultimo: niente dopo parte dalle sue quantità)', onclick: 'lvRiapri()', stile: 'ghost' as const }] : []),
      ]
  const testata = testataHtml({
    titolo, revisione: sigla(numeroDi(l, a.id)),
    sottotitolo: `${a.data} · prezzi di ${r.tipo === 'contratto' ? 'contratto' : 'perizia'} ${sigla(r.numero)}`,
    pastiglie: [
      { testo: 'contabilità', tono: 'fase' },
      { testo: bozza ? 'in bozza' : cre ? 'approvato' : 'emesso', ...(bozza ? { tono: 'bozza' as const } : {}) },
      ...(scrive ? [] : [{ testo: '🔒 sola lettura' }]),
    ],
    stampa: { onclick: 'lvStampa()', titolo: cre ? 'Le stampe del CRE: certificato, relazione sul conto finale' : a.tipo === 'salFinale' ? 'Le stampe dello stato finale: libretto, registro, stato finale, conto finale' : 'Le stampe di questo SAL: libretto, registro, SAL, certificato' },
    avanti: extra.find((x) => x.stile === 'accent'),
    altro: { onclick: 'lvMenuAltro(event)', titolo: 'Tutte le azioni di questo avanzamento: stampe, dati, confronto XPWE, riapri… (anche col tasto destro)' },
  })
  const barra = barraVoci({
    cerca: { valore: vista.q, onInput: 'lvCerca(this.value)', placeholder: cre ? '⌕ cerca nello stato finale' : '⌕ cerca nel SAL' },
    strumenti: scrive && a.tipo !== 'cre' ? [{ etichetta: '✎ Dati del SAL…', titolo: 'Detrazioni (lavorazioni non conformi o in contestazione) e note', onclick: 'lvDatiSal()', stile: 'ghost' }]
      : cre && a.stato === 'bozza' ? [{ etichetta: '✎ Relazione…', titolo: 'Il testo della relazione sul conto finale', onclick: 'lvDatiSal()', stile: 'ghost' }] : [],
    mostra: { valore: mostra, opzioni: [...(FASE_SAL.mostra || []), ...(eccedenti.length ? [{ valore: 'eccedenti', etichetta: `Oltre il contratto (${eccedenti.length})`, titolo: 'Le voci il cui eseguito supera la quantità di contratto: si rideterminano solo con una perizia' }] : [])], onclickTpl: "lvMostra('%v')" },
    dati: scrive && a.tipo === 'sal'
      ? [{ etichetta: '⇩ XPWE', titolo: 'Importa le misure datate di una contabilità XPWE: le date vicine fanno un SAL, le misure si abbinano alle voci del contratto', onclick: 'lvImportaXpweSal()', stile: 'ghost' }]
      : a.tipo === 'salFinale' && scrive
        ? [{ etichetta: '⇩ XPWE', titolo: 'Una contabilità XPWE: confronta i totali con lo stato finale, o ne prende le misure', onclick: 'lvConfrontaXpwe()', stile: 'ghost' }]
        : !cre ? [{ etichetta: '⇄ XPWE', titolo: 'Confronta le misure di questo avanzamento con una contabilità XPWE: voce per voce e nei totali, senza cambiare niente', onclick: 'lvConfrontaXpwe()', stile: 'ghost' }] : [],
    espandi: { tutteAperte: !vista.soloVoci, onclick: 'lvEspandiTutte()' },
    aggiungi: [
      { etichetta: '≡ Prezzi', attiva: !!vista.prezziAperti, titolo: cre ? "L'elenco prezzi vigente, a destra" : libero ? 'I prezzi a destra: contratto, prezzario, altro progetto — «＋» misura la voce nel SAL' : "L'elenco prezzi di contratto, a destra: «＋» porta la voce nel libretto", onclick: 'lvPzAlterna()' },
      ...(libero && scrive ? [{ etichetta: '＋ Voce libera', titolo: 'Un articolo nuovo: entra nel contratto e si misura in questo SAL', onclick: 'lvVoceLibera()' }] : []),
    ],
    extra: extra.filter((x) => x.stile !== 'accent'),
  })
  const righe: RigaGriglia[] = vis.map((x) => rigaSal(a, r, x.v, x.ar, vista, x.n, contratto(l)))
  const griglia = grigliaHtml({
    fase: aSchermo(FASE_SAL), colonne: { nascoste: nascosteDi(FASE_SAL).length, onclick: 'lvColonne(event)' }, righe, selezione: {}, idCorpo: 'lv-corpo',
    vuoto: s ? 'Nessuna voce corrisponde alla ricerca.'
      : libero && !r.voci.length ? 'Contabilità senza computo: si misura quello che si fa. «＋» dal prezzario o da un altro progetto a destra, o «＋ Voce libera»: l\'articolo entra nel contratto.'
      : mostra === 'misurate' ? 'Ancora nessuna voce misurata in questo SAL: «Tutto il contratto» in MOSTRA, oppure «＋» dall\'elenco prezzi a destra.' : 'Il contratto non ha voci.',
  })
  const cf = a.tipo === 'sal' ? null : contoFinale(l)
  const rib = imp.ribassoPct ? `, ribasso ${fmt(imp.ribassoPct, 4)}%` : ''
  const piede = cf && cre
    ? piedeHtml({
        sintesi: `Conto finale <b>${eur(cf.netto)}</b><span class="ehb-piede__muto"> · lordo ${eur(cf.lordo)}${rib} · già nei SAL ${eur(cf.neiSal)}</span>`,
        etichetta: "Credito residuo dell'impresa",
        valore: eur(cf.credito),
        sotto: [`di cui sicurezza a tutto lo stato finale ${eur(cf.sicurezza)}`],
      }, PIEDE)
    : cf
    ? piedeHtml({
        sintesi: `<b>${imp.misurate}</b> ${imp.misurate === 1 ? 'voce misurata' : 'voci misurate'} su ${imp.voci}${vis.length !== imp.voci ? ` · ${vis.length} mostrate` : ''}<span class="ehb-piede__muto"> · già nei SAL ${eur(cf.neiSal)}</span>`,
        etichetta: 'Stato finale dei lavori',
        valore: eur(cf.lordo),
        sotto: [`di cui sicurezza ${eur(cf.sicurezza)} · netto ${eur(cf.netto)}${rib} · credito residuo ${eur(cf.credito)}`],
      }, PIEDE)
    // importi LORDI, ai prezzi di contratto; il netto del ribasso a parte
    : piedeHtml({
        sintesi: `<b>${imp.misurate}</b> ${imp.misurate === 1 ? 'voce misurata' : 'voci misurate'} su ${imp.voci}${vis.length !== imp.voci ? ` · ${vis.length} mostrate` : ''}`
          + (eccedenti.length ? ` · <span class="lv-eccede">${eccedenti.length} oltre il contratto</span>` : '')
          + (imp.economia ? `<span class="ehb-piede__muto"> · in economia ${eur(imp.economia)}</span>` : '')
          + (imp.detrazioni ? `<span class="ehb-piede__muto"> · detrazioni − ${eur(imp.detrazioni)}</span>` : '')
          + (a.n > 1 ? `<span class="ehb-piede__muto"> · in questo SAL ${eur(imp.questoLordo)}</span>` : ''),
        etichetta: `Totale contabilizzato a tutto il SAL n. ${a.n}`,
        valore: eur(imp.lordo),
        sotto: [
          `di cui sicurezza ${eur(imp.sicurezza)}`,
          imp.ribassoPct
            ? `al netto del ribasso ${fmt(imp.ribassoPct, 4)}%: ${eur(imp.netto)} · in questo SAL ${eur(imp.questo)}`
            : (a.n > 1 ? `in questo SAL ${eur(imp.questo)}` : ''),
        ],
      }, PIEDE)
  return `<section class="lv-page${scrive ? '' : ' is-chiusa'}" oncontextmenu="lvMenuPagina(event)" data-stato="${a.stato}">
    ${testata}
    ${PASSO(vista)}${barra}${proposte}<div class="lv-body lv-body--griglia" id="lv-body">${griglia}</div>
    ${piede}
  </section>`
}
