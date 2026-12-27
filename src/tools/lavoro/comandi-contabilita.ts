/**
 * COMANDI — i dati della contabilità, il registro in bianco e degli atti, la contabilità senza computo.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { loadPdfLib } from '../../shared'
import { leggiNumeroTesto } from '../../shared/campo-numero'
import { nomeConSigla, type DatiContabilita, type Ruolo, PROFILI, aggiungiFaseProgetto, aggiungiPratica, modificaPratica, nomeTappa, spostaTappa, titoloValido, togliTappa, NOME_FASE_PRIVATO, type TappaPercorso, cambiaRuolo, incaricoDi, aggiungiFattura, aggiungiProroga, aggiungiSospensione, contratto, datiContabilita, impostaContabilita, qeRevisione, quadroAMano, modificaFattura, modificaProroga, modificaSospensione, numeroProposto, nuovaContabilitaLibera, nuovoSal, togliFattura, togliProroga, togliSospensione } from '../../shared/lavoro'
import { anteprimaPdf } from '../../shared/ui/anteprima-pdf'
import { type Verifica, calcolaSals, registroAttiHTML, registroInBiancoPdf, verificaSal, vistoFatturaHTML } from '../contabilita/engine'
import { motoreOAvviso, stampaHtml } from './comandi-cantiere'
import { lvPzApri } from './comandi-pannello'
import { lvImportaXpweSal } from './comandi-xpwe'
import { campo, finestra, spunta } from './finestre'
import { risorseRevisione } from '../../shared/quadro-economico'
import { indiciDeiSal, leggiIndici, meseInParole } from '../../shared/lavoro/indici-revisione'
import { fonteIndici, leggiIndiciTol, type QuotaTol } from '../../shared/lavoro/tol'
import { libXlsx, scegliFile } from './comandi-offerte'
import { apri } from './main'
import { contabilitaMotore } from './motore-contabilita'
import { fmt } from './schermata'
import { L, aggiorna, oggi, render, rev, toast, vista } from './stato'

/* ── I dati della contabilità ─────────────────────────────────────────── */

export const DATE_CT = new Set(['dataStipula', 'dataConsegna', 'dataUltimazione', 'dataInizioLavori'])
export const NUMERI_CT = new Set(['giorniUtili', 'anticipazionePct', 'penalePerMille', 'ivaPct', 'importoMinimoSal', 'arrotondamentoCertificato', 'indiceBase', 'ritenutaPct', 'importoOfferta', 'giorniCompletamento'])
export const SPUNTE_CT = new Set(['durcRegolare', 'semplificata', 'revisioneAttiva', 'privato', 'faseUnica', 'giornoConsegnaIncluso', 'vincolato', 'inUso'])
export const dataValida = (t: string): boolean => /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(t)

/** Un campo della pagina: date gg/mm/aaaa, numeri con la virgola, testo. Vuoto lo toglie. */
export function lvCt(chiave: string, testo: string): void {
  const t = String(testo).trim()
  let v: unknown = t || undefined
  if (t && (DATE_CT.has(chiave) || chiave === 'durcData') && !dataValida(t)) { toast('Data non valida: gg/mm/aaaa'); render(); return }
  if (SPUNTE_CT.has(chiave)) v = !!t || undefined
  if (NUMERI_CT.has(chiave)) {
    const n = t ? leggiNumeroTesto(t) : null
    if (n != null && !Number.isFinite(n)) { toast('Numero non valido'); render(); return }
    v = n ?? undefined
  }
  aggiorna((l) => impostaContabilita(l, { [chiave]: v } as Partial<DatiContabilita>))
}
/** L'intervento: un tipo o una destinazione d'uso accesi o spenti (scelta multipla). */
export function lvIntervento(campo: 'interventi' | 'destinazioni', id: string, on: boolean): void {
  aggiorna((l) => {
    const prima = datiContabilita(l)[campo] ?? []
    const dopo = on ? [...new Set([...prima, id])] : prima.filter((x) => x !== id)
    return impostaContabilita(l, { [campo]: dopo.length ? dopo : undefined })
  })
}
export function lvCtCF(chiave: string, testo: string): void {
  const t = String(testo).trim()
  if (t && chiave.startsWith('data') && !dataValida(t)) { toast('Data non valida: gg/mm/aaaa'); render(); return }
  let v: unknown = t || undefined
  if (chiave === 'giorniTermine') { const n = t ? Math.round(Number(t)) : null; if (n != null && !(n > 0 && n <= 30)) { toast('Il termine va da 1 a 30 giorni'); render(); return } v = n ?? undefined }
  aggiorna((l) => impostaContabilita(l, { contoFinale: { ...(datiContabilita(l).contoFinale || {}), [chiave]: v } }))
}
/* Gli indici della revisione dei prezzi, mese per mese: scritti (incollati) o da un file */
function salvaIndici(testo: string, sostituisci: boolean): void {
  const { indici, scartate } = leggiIndici(testo)
  const n = Object.keys(indici).length
  if (!n && String(testo).trim()) { toast('Nessun indice letto: una riga per mese, «03/2026  104,7»'); render(); return }
  const prima = sostituisci ? {} : (datiContabilita(L).indiciMensili || {})
  const tutti = { ...prima, ...indici }
  aggiorna((l) => impostaContabilita(l, { indiciMensili: Object.keys(tutti).length ? tutti : undefined }))
  if (n) toast(`${n} ${n === 1 ? 'indice' : 'indici'} mensili${scartate ? ` · ${scartate} righe non lette` : ''}`)
}
export function lvCtIndici(testo: string): void { salvaIndici(testo, true) }
/** Una tabella da un file: il testo del CSV, o il primo foglio con le celle separate da tabulazioni. */
async function tabellaDaFile(): Promise<string | null> {
  const f = await scegliFile('.csv,.txt,.tsv,.xlsx,.xls,.ods')
  if (!f) return null
  let testo = ''
  if (/\.(xlsx|xls|ods)$/i.test(f.name)) {
    const X = await libXlsx()
    const wb = X.read(await f.arrayBuffer(), { type: 'array' })
    const ws = wb.Sheets[wb.SheetNames[0]]
    const righe = X.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' })
    testo = righe.map((r) => r.map((c) => String(c ?? '').trim()).join('\t')).join('\n')
  } else testo = await f.text()
  return testo
}
export async function lvCtIndiciFile(): Promise<void> { const t = await tabellaDaFile(); if (t != null) salvaIndici(t, false) }

/* Le TOL del progetto: tipologie, pesi e indici pubblicati (shared/lavoro/tol.ts) */
function salvaTol(tol: QuotaTol[]): void {
  const prima = datiContabilita(L).tol ?? []
  // con le TOL la base diventa 100: un SAL che ha già il suo indice cambierebbe importo
  const dc = datiContabilita(L), ispx = indiciDeiSal(L.avanzamenti, fonteIndici(dc).indiciMensili, dc.dataConsegna)
  if (!prima.length !== !tol.length && L.avanzamenti.some((a) => a.indiceRevisione != null || (a.stato === 'emesso' && ispx[a.id]))) {
    toast('Un SAL ha già il suo indice, su un\'altra base: le TOL non si possono più mettere o togliere'); render(); return
  }
  aggiorna((l) => impostaContabilita(l, { tol: tol.length ? [...tol].sort((a, b) => a.n - b.n) : undefined }))
}
export function lvCtTol(n: number): void {
  const prima = datiContabilita(L).tol ?? []
  if (!(n >= 1 && n <= 20) || prima.some((x) => x.n === n)) { render(); return }
  const resto = Math.max(0, Math.round((100 - prima.reduce((t, x) => t + x.peso, 0)) * 100) / 100)
  salvaTol([...prima, { n, peso: resto }])
}
export function lvCtTolPeso(n: number, testo: string): void {
  const p = leggiNumeroTesto(String(testo).replace('%', '').trim())
  if (p == null || !(p > 0 && p <= 100)) { toast('Il peso va da 0 a 100'); render(); return }
  salvaTol((datiContabilita(L).tol ?? []).map((x) => (x.n === n ? { n, peso: p } : x)))
}
export function lvCtTolTogli(n: number): void { salvaTol((datiContabilita(L).tol ?? []).filter((x) => x.n !== n)) }
/** Gli indici delle TOL: si aggiungono a quelli che ci sono; un mese già scritto prende il valore nuovo. */
export function lvCtTolIndici(testo: string): void {
  if (!String(testo).trim()) return
  const { indici, scartate, disordine } = leggiIndiciTol(testo), nn = Object.keys(indici)
  if (disordine) { toast(`I mesi in testa alla tabella non sono in ordine (${disordine}): correggila e riprova`); render(); return }
  if (!nn.length) { toast('Nessun indice letto: serve una riga con i mesi e una riga per ogni TOL («TOL.1 …»)'); render(); return }
  aggiorna((l) => {
    const prima = datiContabilita(l).indiciTol ?? {}
    return impostaContabilita(l, { indiciTol: { ...prima, ...Object.fromEntries(nn.map((n) => [n, { ...prima[n], ...indici[n] }])) } })
  })
  toast(`Indici letti per ${nn.length} TOL${scartate ? ` · ${scartate} righe non lette` : ''}`)
}
export async function lvCtTolFile(): Promise<void> { const t = await tabellaDaFile(); if (t != null) lvCtTolIndici(t) }
/** Il periodo di un SAL in parole, per il prospetto: «media di marzo 2026 – maggio 2026», o il mese. */
export function periodoInParole(mesi: { mese: string; usato: string }[]): string {
  if (!mesi.length) return ''
  const non = mesi.filter((x) => x.usato !== x.mese).length
  const dove = mesi.length === 1 ? meseInParole(mesi[0].mese) : `media di ${meseInParole(mesi[0].mese)} – ${meseInParole(mesi[mesi.length - 1].mese)}`
  return dove + (non ? ` (${non === 1 ? 'un mese' : non + ' mesi'} non ancora pubblicat${non === 1 ? 'o' : 'i'}: vale l'ultimo uscito)` : '')
}

/**
 * Le somme del quadro economico per la revisione (art. 60 c. 5 lett. a): dal QE
 * dell'ultima revisione fino al contratto, come le somme a disposizione degli atti.
 * null se nessun QE.
 */
export function fondoRevisione(): { accantonate: number; imprevisti: number; totale: number; fonte: string } | null {
  const c = contratto(L); if (!c) return null
  const revQe = [...L.revisioni].filter((r) => r.tipo !== 'perizia' && r.qe && r.ordine <= c.ordine).sort((a, b) => b.ordine - a.ordine)[0]
  const aMano = revQe ? null : quadroAMano(L)
  if (aMano) return { ...risorseRevisione(aMano), fonte: 'quadro economico scritto a mano' }
  if (!revQe) return null
  return { ...risorseRevisione(qeRevisione(L, revQe)), fonte: nomeConSigla(revQe, { ripiego: 'computo' }) }
}

/* L'accordo quadro */
export type AQ = NonNullable<ReturnType<typeof datiContabilita>['accordoQuadro']>
export const aqDi = (): AQ => JSON.parse(JSON.stringify(datiContabilita(L).accordoQuadro || { importoMassimo: null, applicativi: [] }))
export function lvAq(si: boolean): void { aggiorna((l) => impostaContabilita(l, { accordoQuadro: si ? aqDi() : undefined })) }
export function lvAqMax(testo: string): void {
  const t = String(testo).trim(); const n = t ? leggiNumeroTesto(t) : null
  if (n != null && !Number.isFinite(n)) { toast('Importo non valido'); render(); return }
  aggiorna((l) => impostaContabilita(l, { accordoQuadro: { ...aqDi(), importoMassimo: n } }))
}
export function lvAqNuovo(): void { const aq = aqDi(); aq.applicativi.push({ numero: aq.applicativi.reduce((m, x) => Math.max(m, x.numero), 0) + 1, data: oggi(), importo: 0 }); aggiorna((l) => impostaContabilita(l, { accordoQuadro: aq })) }
export function lvAqApp(i: number, k: string, testo: string): void {
  const aq = aqDi(); const x = aq.applicativi[i]; if (!x) return
  const t = String(testo).trim()
  if (k === 'importo') { const n = leggiNumeroTesto(t || '0'); if (n == null || !Number.isFinite(n)) { toast('Importo non valido'); render(); return } x.importo = n }
  else if (k === 'data' && t && !dataValida(t)) { toast('Data non valida: gg/mm/aaaa'); render(); return }
  else (x as unknown as Record<string, string>)[k] = t
  aggiorna((l) => impostaContabilita(l, { accordoQuadro: aq }))
}
export function lvAqTogli(i: number): void { const aq = aqDi(); aq.applicativi.splice(i, 1); aggiorna((l) => impostaContabilita(l, { accordoQuadro: aq })) }

export function lvFattNuova(): void { aggiorna((l) => aggiungiFattura(l, { data: oggi() })) }
export function lvFatt(id: string, k: string, testo: string): void {
  const t = String(testo).trim()
  if ((k === 'data' || k === 'vistoData') && t && !dataValida(t)) { toast('Data non valida: gg/mm/aaaa'); render(); return }
  let v: unknown = t || undefined
  if (k === 'importo') { const n = t ? leggiNumeroTesto(t) : null; if (n != null && !Number.isFinite(n)) { toast('Importo non valido'); render(); return } v = n ?? undefined }
  aggiorna((l) => modificaFattura(l, id, { [k]: v }))
}
export function lvFattTogli(id: string): void { aggiorna((l) => togliFattura(l, id)) }
export function lvFattStampa(id: string): void {
  const m = motoreOAvviso(); if (!m) return
  const f = (datiContabilita(L).fatture || []).find((x) => x.id === id); if (!f) return
  stampaHtml(`Visto sulla fattura ${f.numero || ''}`.trim(), vistoFatturaHTML(m.appalto, f, m.partite, m.sals, datiContabilita(L).fatture, m.liste))
}
export function lvSospNuova(): void { aggiorna((l) => aggiungiSospensione(l, { dal: oggi() })) }
export function lvSosp(id: string, campo: string, testo: string): void {
  const t = String(testo).trim()
  if ((campo === 'dal' || (campo === 'al' && t)) && !dataValida(t)) { toast('Data non valida: gg/mm/aaaa'); render(); return }
  // la sospensione parziale è una spunta: vale vero o niente
  aggiorna((l) => modificaSospensione(l, id, { [campo]: campo === 'parziale' ? (t ? true : undefined) : t || undefined }))
}
export function lvSospTogli(id: string): void { aggiorna((l) => togliSospensione(l, id)) }
export function lvProrogaNuova(): void { aggiorna((l) => aggiungiProroga(l, { data: oggi(), giorni: 0 })) }
export function lvProroga(id: string, campo: string, testo: string): void {
  const t = String(testo).trim()
  if (campo === 'giorni') {
    const n = Math.round(Number(t.replace(',', '.')) || 0)
    aggiorna((l) => modificaProroga(l, id, { giorni: Math.max(0, n) })); return
  }
  if (campo === 'data' && t && !dataValida(t)) { toast('Data non valida: gg/mm/aaaa'); render(); return }
  aggiorna((l) => modificaProroga(l, id, { [campo]: t || undefined }))
}
export function lvProrogaTogli(id: string): void { aggiorna((l) => togliProroga(l, id)) }

/* ── Registro in bianco e registro degli atti ─────────────────────────── */

export async function stampaRegistroBianco(): Promise<void> {
  const m = contabilitaMotore(L); if (!m) { toast('Il registro si prepara dal contratto in poi'); return }
  const v = await finestra('Registro di contabilità in bianco', `
    <p class="lv-nota">I fogli numerati e vuoti del registro, da bollare e vidimare prima dell'inizio dei lavori.</p>
    ${campo('fogli', 'Fogli', 50, 'inputmode="numeric" style="width:100px"')}`, 'Anteprima')
  if (!v) return
  await loadPdfLib()
  const genera = (): ReturnType<typeof registroInBiancoPdf> => registroInBiancoPdf((window as unknown as { PDFLib: unknown }).PDFLib, m.appalto, Number(v.fogli) || 50)
  const out = await genera()
  anteprimaPdf(out.bytes, { titolo: 'Registro di contabilità in bianco', nomeFile: 'Registro di contabilità in bianco', nota: `${out.pagine} pagine`, rifai: async () => (await genera()).bytes })
}

/** Le verifiche delle impronte dei SAL firmati: si calcolano aprendo la pagina. */
export let _verifiche: Verifica[] = []
export async function verificaImpronte(): Promise<void> {
  const m = contabilitaMotore(L); if (!m) { _verifiche = []; return }
  _verifiche = await Promise.all(m.sals.filter((s) => s.firmato).map((s) => verificaSal(m.appalto, m.partite, m.sals, s.numero, m.liste)))
}
export function lvRegistroAttiStampa(): void {
  const m = motoreOAvviso(); if (!m) return
  stampaHtml('Registro degli atti prodotti', registroAttiHTML(m.appalto, m.consegne, m.sals, _verifiche))
}

/** Il prospetto della revisione prezzi, SAL per SAL, per la pagina del contratto (vuoto se la clausola è spenta). */
export function prospettoRevisione(): { numero: number; data: string; indice: number | null; daTabella: boolean; periodo: string; variazionePct: number | null; base: number; importo: number }[] {
  if (!datiContabilita(L).revisioneAttiva) return []
  const m = contabilitaMotore(L); if (!m) return []
  try {
    const dc = datiContabilita(L)
    const ispx = indiciDeiSal(L.avanzamenti, fonteIndici(dc).indiciMensili, dc.dataConsegna)
    const perN = new Map(L.avanzamenti.filter((a) => a.tipo !== 'cre').map((a) => [a.n, ispx[a.id]]))
    return calcolaSals(m.appalto, m.partite, m.sals, m.liste).map((r) => ({
      numero: r.numero, data: r.data || "", indice: m.sals.find((s) => s.numero === r.numero)?.indiceRevisione ?? null,
      daTabella: !!perN.get(r.numero)?.daTabella, periodo: perN.get(r.numero)?.daTabella ? periodoInParole(perN.get(r.numero)!.periodo!.mesi) : '',
      variazionePct: r.variazioneIndicePct, base: r.baseRevisione, importo: r.revisioneSal,
    }))
  } catch { return [] }
}


/* ── La contabilità senza computo (lavori privati) ─────────────────────── */

export async function lvContabilitaLibera(): Promise<string | null> {
  if (contratto(L)) { toast("Il contratto c'è già"); return null }
  const v = await finestra('Contabilità senza computo', `
    <p class="lv-nota">Per un lavoro privato, o un lavoro senza computo: un contratto <b>a misura</b> in vigore da subito. Nel SAL si misura quello che si fa: ogni articolo preso dal prezzario, da un altro progetto o scritto a mano entra nell'elenco del contratto. Il computo consuntivo si stampa da ogni SAL.</p>
    <div class="lv-righe">
      ${campo('data', 'Data', oggi())}
      ${campo('ribasso', 'Sconto o ribasso %', '', 'inputmode="decimal" placeholder="nessuno" style="width:140px"')}
      ${campo('pattuito', 'Importo pattuito €', '', 'inputmode="decimal" placeholder="se c\'è" style="width:150px"')}
      ${campo('numero', 'Revisione n.', numeroProposto(L), 'inputmode="numeric" style="width:80px"')}
    </div>
    ${spunta('privato', 'Committente privato: atti essenziali, senza RUP, DURC e ritenuta di legge (si cambia nei dati del contratto)', true)}
    ${spunta('sal', 'Apri subito il SAL n. 1', true)}`, 'Crea')
  if (!v) return null
  const rib = v.ribasso.trim() ? leggiNumeroTesto(v.ribasso) : 0
  const patt = v.pattuito.trim() ? leggiNumeroTesto(v.pattuito) : null
  if (rib == null || !Number.isFinite(rib) || (patt != null && !Number.isFinite(patt))) { toast('Numero non valido'); return null }
  let id = '', sal = ''
  aggiorna((l) => {
    const c0 = nuovaContabilitaLibera(l, { data: v.data || oggi(), numero: Number(v.numero), ribassoPct: rib, importoPattuito: patt }); id = c0.id
    const c = { ...c0, lavoro: v.privato ? impostaContabilita(c0.lavoro, { privato: true }) : c0.lavoro }
    if (!v.sal) return c.lavoro
    const s = nuovoSal(c.lavoro, v.data || oggi()); sal = s.id; return s.lavoro
  }, 'Contabilità senza computo: in vigore')
  if (sal) { vista.mostra = 'misurate'; apri(sal); lvPzApri('prezzario') } else if (id) apri(id)
  return id || null
}
/** Un lavoro avviato con un altro programma, senza il computo: il contratto nasce dall'elenco della contabilità XPWE. */
export async function lvContabilitaXpwe(): Promise<void> {
  if (!contratto(L)) {
    const v = await finestra('Contabilità da un file XPWE', `
      <p class="lv-nota">Il contratto nasce a misura dall'elenco prezzi della contabilità; le misure datate diventano i SAL (prima si vede come si raggruppano).</p>
      <div class="lv-righe">${campo('data', 'Data del contratto', oggi())}${campo('ribasso', 'Ribasso %', '', 'inputmode="decimal" placeholder="nessuno" style="width:130px"')}</div>`, 'Scegli il file')
    if (!v) return
    const rib = v.ribasso.trim() ? leggiNumeroTesto(v.ribasso) : 0
    if (rib == null || !Number.isFinite(rib)) { toast('Ribasso non valido'); return }
    if (!aggiorna((l) => nuovaContabilitaLibera(l, { data: v.data || oggi(), ribassoPct: rib }).lavoro)) return
  }
  lvImportaXpweSal()
}
export async function lvImportoPattuito(): Promise<void> {
  const r = rev(); if (!r?.contratto?.libero) return
  const v = await finestra('Importo pattuito', `${campo('importo', 'Importo €', r.contratto.importoPattuito ? fmt(r.contratto.importoPattuito) : '', 'inputmode="decimal" style="width:160px"')}<p class="lv-nota">L'importo concordato col committente, se c'è: è il riferimento del lavoro. Vuoto = solo a misura.</p>`, 'Salva')
  if (!v) return
  const n = v.importo.trim() ? leggiNumeroTesto(v.importo) : null
  if (n != null && !Number.isFinite(n)) { toast('Importo non valido'); return }
  aggiorna((l) => ({ ...l, revisioni: l.revisioni.map((x) => (x.id === r.id ? { ...x, contratto: { ...x.contratto!, importoPattuito: n } } : x)) }))
}

/* ── Le pratiche edilizie del lavoro privato (shared/lavoro/pratiche.ts) ── */
export function lvPraticaNuova(tipo: string): void {
  if (tipo === 'pfte' || tipo === 'esecutivo') { aggiorna((l) => aggiungiFaseProgetto(l, tipo)); toast(`${NOME_FASE_PRIVATO[tipo]} nel percorso: in fondo, si sposta con ↑ ↓`); return }
  const t = titoloValido(tipo); if (!t || t === 'libera') { render(); return }
  aggiorna((l) => aggiungiPratica(l, t).lavoro)
  toast('Pratica aggiunta: nella tab Pratiche ha il suo elenco di elaborati')
}
export function lvPratica(id: string, campo: 'tipo' | 'nome' | 'data' | 'estremi' | 'computo', testo: string): void {
  const t = String(testo).trim()
  if (campo === 'data' && t && !dataValida(t)) { toast('Data non valida: gg/mm/aaaa'); render(); return }
  if (campo === 'tipo') { const x = titoloValido(t); if (!x || x === 'libera') { render(); return } aggiorna((l) => modificaPratica(l, id, { tipo: x })); return }
  aggiorna((l) => modificaPratica(l, id, { [campo]: t }))
}
/** Una tappa del percorso (fase di progetto o `pratica:<id>`) prima o dopo. */
export function lvPraticaSposta(tappa: string, d: -1 | 1): void { aggiorna((l) => spostaTappa(l, tappa as TappaPercorso, d)) }
export async function lvPraticaTogli(tappa: string): Promise<void> {
  const t = tappa as TappaPercorso
  const pratica = t.startsWith('pratica:')
  const ok = await finestra('Togli dal percorso', `<p>Tolgo «${nomeTappa(L, t).replace(/[&<>]/g, '')}» dal percorso? ${pratica ? 'La pratica esce dal lavoro; gli' : 'La fase si spegne; gli'} elaborati che le hai preparato restano salvati ma non si vedono più.</p>`, 'Togli')
  if (!ok) return
  aggiorna((l) => togliTappa(l, t))
}

/* ── L'incarico (shared/lavoro/incarico.ts): la scheda dei dati generali ── */
export function lvIncaricoRuolo(r: Ruolo, on: boolean): void {
  aggiorna((l) => impostaContabilita(l, { incarico: cambiaRuolo(incaricoDi(l), r, on) }))
}
export function lvIncaricoProfilo(id: string): void {
  const p = PROFILI.find((x) => x.id === id); if (!p) return
  aggiorna((l) => impostaContabilita(l, { incarico: p.id === 'completo' ? undefined : { ruoli: [...p.ruoli], ...(incaricoDi(l)?.tutte ? { tutte: true } : {}) } }))
}
export function lvIncaricoTutte(on: boolean): void {
  aggiorna((l) => { const i = incaricoDi(l); return i ? impostaContabilita(l, { incarico: { ruoli: i.ruoli, ...(on ? { tutte: true } : {}) } }) : l })
}
