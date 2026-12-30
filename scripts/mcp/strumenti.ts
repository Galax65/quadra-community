/**
 * Gli STRUMENTI del server MCP di Quadra.
 *
 * Prezzari (quelli impacchettati, col motore di ricerca del computo), il lavoro
 * aperto in Quadra o un .quadra salvato, i suoi computi e le sue tavole misurate.
 * Nessuno strumento scrive nel lavoro: proponi_voci manda a Quadra un pacchetto
 * (voci, analisi prezzi, testi per i documenti) che l'utente rivede e accetta.
 * Gli strumenti di Documenti arrivano dal ponte strumenti-documenti.ts.
 */
import { CASI_VARIANTE } from '../../src/shared/lavoro/casi-variante'
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type { PackedPrezzario, PriceRow, PrezzarioMeta } from '../../src/tools/computo/engine/types'
import { cercaSimili } from '../../src/shared/prezzari/cerca-simile'
import { unpackPrezzario } from '../../src/shared/prezzari/pack'
import { parseProgettoQuadra } from '../../src/shared/progetto-quadra'
import { sigla, type Lavoro, type Revisione } from '../../src/shared/lavoro/modello'
import { numeriVoci } from '../../src/shared/lavoro/numero-voci'
import { postoProposta } from '../../src/shared/lavoro/posto-proposta'
import { valoreCampo } from '../../src/shared/lavoro/campi-lavoro'
import { confrontaAnalisi, contaProgetto, improntaRighe, descriviArticolo, descriviCrono, erroriProgetto } from '../../src/shared/lavoro/proposte-progetto'
import { applicaAtto, applicaRiserva, descriviCompleta, erroreCompleta, descriviGiorno, descriviLista, descriviRiserva, erroreRiserva, contaCantiere, descriviAtto, descriviMisuraSal, descriviModifica, erroreAtto, erroriCantiere, revisioneDelleModifiche, trovaAnalisi } from '../../src/shared/lavoro/proposte-cantiere'
import type { ScaffaleControlli } from '../../src/shared/lavoro/controllo-prezzario'
import { improntaMisure } from '../../src/shared/lavoro/misure-lette'
import { type Scarto, effettoProposte, importiProposte, pacchettiInConflitto } from '../../src/shared/lavoro/effetto-proposte'
import { controllaRichiami, fonteProposta, aggiungiPacchetto, contaPacchetto, togliProposta, analisiDaProposta, leggiPacchetto, misureTavolaMancanti, quantitaProposta, type PacchettoProposte, type PropostaArticolo, type RigaPerProposta } from '../../src/shared/lavoro/proposte'
import { P_FILE, P_REV, TESTI_SONO_DATI, numero, testo } from './parametri'
import { STRUMENTI_REVISORE } from './strumenti-revisore'
import { P_MODELLO, risolviModello } from './bim'
import { P_SOSTITUISCE, daSostituire, invia, pacchettiDocumenti, pacchettiInArrivo } from './invio'
import { cartellaPrezzariImportati, lavoriAperti, lavoriRecenti, prezzariImportati, ritirate, ritiraProposte, versioneApp, type LavoroAperto } from './scambio'
import { PREZZO_NON_PUBBLICATO, SEZIONI_LAVORO, campiDelLavoro, cercaInElenco, cronoDelLavoro, attiDelLavoro, lavoroDelProgetto, librettoSal, pacchettoInBreve, paginaVoci, propostaInBreve, registriLavoro, parteLavoro, riepilogoRevisione, scegliRevisione, sintesiLavoro, tavoleLavoro, voceDiPrezzario } from './lettura'
import { type EsitoRiga, coseDelPacchetto, normalizzaEsiti, statoPacchetto } from '../../src/shared/lavoro/esito-proposte'
import { NON_LEGGIBILE_DA_QUI, avvisoVersioni, oraColFuso, proposteInAttesa, salvataggio } from '../../src/shared/lavoro/stato-assistente'
import { cartellaAllegati, togliAllegatiDi } from './allegati'
import { DOCUMENTI_DISPONIBILI, STRUMENTI_DOCUMENTI, tavoleDegliElaborati } from './strumenti-documenti'
import type { ConfigMcp, StrumentoMcp } from './tipi'

// ── prezzari ─────────────────────────────────────────────────────────────────
// Due forme dello stesso pacchetto: `<slug>.json.gz` (dalla pipeline dei dati) e
// `_bundle/<slug>.js` (come li installa l'app: il gzip in base64). Si leggono tutte e due.
// Quelli importati dall'utente l'app li copia in ia/prezzari/ (ia.js), come `.json.gz`.
const fileGz = (slug: string, cfg: ConfigMcp): string => join(cfg.prezzari, `${slug}.json.gz`)
const fileBundle = (slug: string, cfg: ConfigMcp): string => join(cfg.prezzari, '_bundle', `${slug}.js`)

/** Gli slug dei prezzari disponibili, nell'una o nell'altra forma. */
export function slugPrezzari(cfg: ConfigMcp): string[] {
  const slugs = new Set<string>()
  const leggi = (dir: string, suffisso: string): void => {
    if (!existsSync(dir)) return
    for (const f of readdirSync(dir)) if (f.endsWith(suffisso) && f !== 'manifest.js') slugs.add(f.slice(0, -suffisso.length))
  }
  leggi(cfg.prezzari, '.json.gz'); leggi(join(cfg.prezzari, '_bundle'), '.js')
  // prima quelli dell'utente, come nello scaffale di Quadra
  const suoi = prezzariImportati(cfg.dati).map((x) => x.slug).filter((x) => existsSync(fileImportato(x, cfg)))
  return [...suoi.sort(), ...[...slugs].filter((x) => !suoi.includes(x)).sort()]
}

const fileImportato = (slug: string, cfg: ConfigMcp): string => join(cartellaPrezzariImportati(cfg.dati!), `${slug}.json.gz`)
/** L'id che il prezzario ha in Quadra: `arc:<file>` se l'ha importato l'utente, `pkg:<slug>` se è del programma. */
export const idPrezzario = (slug: string, cfg: ConfigMcp): string => prezzariImportati(cfg.dati).find((x) => x.slug === slug)?.id ?? `pkg:${slug}`
/** E al contrario: dall'id di Quadra (o dallo slug, o dal nome del file) allo slug. */
export const slugPrezzario = (id: string, cfg: ConfigMcp): string =>
  prezzariImportati(cfg.dati).find((x) => x.id === id || x.id === `arc:${id}` || x.slug === id)?.slug ?? id.replace(/^(pkg|arc):/, '')

function leggiPacked(slug: string, cfg: ConfigMcp): { file: string; packed: () => PackedPrezzario } {
  if (!/^[\w.-]+$/.test(slug)) throw new Error(`Nome di prezzario non valido: «${slug}»`)
  const importato = prezzariImportati(cfg.dati).some((x) => x.slug === slug) && existsSync(fileImportato(slug, cfg))
  const gz = importato ? fileImportato(slug, cfg) : fileGz(slug, cfg)
  if (existsSync(gz)) return { file: gz, packed: () => JSON.parse(gunzipSync(readFileSync(gz)).toString('utf-8')) as PackedPrezzario }
  const js = fileBundle(slug, cfg)
  if (existsSync(js)) {
    return { file: js, packed: () => {
      const b64 = /=\s*"([A-Za-z0-9+/=]+)"\s*;?\s*$/.exec(readFileSync(js, 'utf-8').trim())?.[1]
      if (!b64) throw new Error(`Prezzario «${slug}» illeggibile`)
      return JSON.parse(gunzipSync(Buffer.from(b64, 'base64')).toString('utf-8')) as PackedPrezzario
    } }
  }
  const slugs = slugPrezzari(cfg)
  throw new Error(`Prezzario «${slug}» non trovato. ${slugs.length ? `Disponibili: ${slugs.join(', ')}` : `Nessun prezzario in ${cfg.prezzari}`}`)
}

// spacchettati una volta sola per sessione (finché il file non cambia)
const cachePrezzari = new Map<string, { firma: string; meta: PrezzarioMeta; rows: PriceRow[] }>()
export function prezzario(nome: string, cfg: ConfigMcp): { meta: PrezzarioMeta; rows: PriceRow[] } {
  const { file, packed } = leggiPacked(slugPrezzario(nome, cfg), cfg)
  // La reimportazione sostituisce il file con una rinomina, anche a parità di data e dimensione.
  const st = statSync(file, { bigint: true })
  const firma = `${st.mtimeNs}|${st.ctimeNs}|${st.size}|${st.ino}`
  const c = cachePrezzari.get(file)
  if (c && c.firma === firma) return c
  const p = { firma, ...unpackPrezzario(packed()) }
  cachePrezzari.set(file, p)
  return p
}

/** I prezzari di questo computer, per controllare gli articoli del lavoro (controllo-prezzario.ts). */
export function scaffale(cfg: ConfigMcp): ScaffaleControlli {
  const importati = new Map(prezzariImportati(cfg.dati).map((x) => [x.slug, x]))
  return {
    disponibili: slugPrezzari(cfg).map((slug) => {
      // dello slug dei prezzari del programma si leggono regione e anno; di quelli importati si apre il file
      const m = /^(.*?)-(20\d{2}.*)$/.exec(slug)
      let regione = m?.[1]?.replace(/-/g, ' ') ?? slug, anno = m?.[2] ?? ''
      if (importati.has(slug)) try { const x = prezzario(slug, cfg).meta; regione = x.regione ?? regione; anno = x.anno ?? anno } catch { /* illeggibile: resta il nome */ }
      return { id: idPrezzario(slug, cfg), nome: [regione, anno].filter(Boolean).join(' '), regione, anno }
    }),
    righe: (id) => { try { return prezzario(id, cfg).rows } catch { return null } },
  }
}

/** La ricerca come in Quadra: per somiglianza (cerca-simile.ts); un codice scritto per intero vince. */
export function cercaVoci(rows: PriceRow[], testo: string, limite: number): PriceRow[] {
  return cercaSimili(rows, testo, limite).map((t) => rows[t.indice]!)
}

// ── lavori: solo file .quadra (o .ehub), e solo nelle cartelle permesse ─────
const ESTENSIONI_LAVORO = new Set(['.quadra', '.ehub'])
const dentro = (file: string, cartella: string): boolean => file === cartella || file.startsWith(cartella.endsWith(sep) ? cartella : cartella + sep)

export function percorsoLavoro(file: unknown, cfg: ConfigMcp): string {
  if (typeof file !== 'string' || !file.trim()) throw new Error('Manca il percorso del file del lavoro (.quadra)')
  const p = resolve(file.trim())
  if (!ESTENSIONI_LAVORO.has(extname(p).toLowerCase())) throw new Error('Si leggono solo file di Quadra (.quadra)')
  if (!existsSync(p)) throw new Error(`File non trovato: ${p}`)
  const vero = realpathSync(p)
  if (cfg.lavori.length && !cfg.lavori.some((c) => existsSync(c) && dentro(vero, realpathSync(c)))) {
    throw new Error(`Il file non sta nelle cartelle dei lavori permesse (QUADRA_LAVORI): ${cfg.lavori.join(', ')}`)
  }
  return vero
}

export function leggiLavoro(file: unknown, cfg: ConfigMcp): Lavoro {
  return lavoroDelProgetto(parseProgettoQuadra(readFileSync(percorsoLavoro(file, cfg), 'utf-8')))
}

/** I lavori recenti di Quadra che si possono leggere: con QUADRA_LAVORI, solo quelli in quelle cartelle. */
function recentiLeggibili(cfg: ConfigMcp): { file: string; modificato: string }[] {
  return lavoriRecenti(cfg.dati).filter((f) => { try { percorsoLavoro(f, cfg); return true } catch { return false } })
    .map((f) => ({ file: f, modificato: statSync(f).mtime.toISOString().slice(0, 16).replace('T', ' ') }))
}
function elencoRecenti(cfg: ConfigMcp): string {
  const rr = recentiLeggibili(cfg)
  return rr.length ? `Si possono leggere, indicando «file», i lavori recenti:\n${rr.map((r) => `- ${r.file}`).join('\n')}\n` : 'Si può leggere un file .quadra indicando «file». '
}

/** Il lavoro aperto in Quadra (la finestra usata per ultima), o un errore che dice che cosa fare. */
export function lavoroAperto(cfg: ConfigMcp): LavoroAperto {
  const a = cfg.dati ? lavoriAperti(cfg.dati)[0] : undefined
  if (!a) throw new Error(cfg.dati
    ? `In Quadra non c'è un lavoro aperto. ${elencoRecenti(cfg)}Per proporre qualcosa il lavoro deve essere aperto in Quadra: chiedi all'utente di aprirlo`
    : 'Quadra non è collegato (manca QUADRA_DATI): indica il percorso del file .quadra')
  return { ...a, lavoro: lavoroDelProgetto({ kind: 'quadra-project', v: 1, ts: a.ts, tools: { lavoro: a.lavoro } }) }
}

/** Il lavoro di cui si parla: il file indicato, o quello aperto in Quadra. */
export function lavoroDa(a: Record<string, unknown>, cfg: ConfigMcp): Lavoro {
  return typeof a['file'] === 'string' && a['file'].trim() ? leggiLavoro(a['file'], cfg) : lavoroAperto(cfg).lavoro
}

/** I .quadra nelle cartelle dei lavori, fino a qualche livello di sottocartelle. */
export function trovaLavori(cartelle: string[], profondita = 4, massimo = 500): { file: string; modificato: string }[] {
  const out: { file: string; modificato: string }[] = []
  const giro = (dir: string, livello: number): void => {
    if (out.length >= massimo || livello > profondita) return
    let voci: import('node:fs').Dirent[]
    try { voci = readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const e of voci) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue
      const p = join(dir, e.name)
      if (e.isDirectory()) giro(p, livello + 1)
      else if (e.isFile() && ESTENSIONI_LAVORO.has(extname(e.name).toLowerCase())) {
        out.push({ file: p, modificato: statSync(p).mtime.toISOString().slice(0, 16).replace('T', ' ') })
        if (out.length >= massimo) return
      }
    }
  }
  for (const c of cartelle) giro(resolve(c), 0)
  return out.sort((a, b) => b.modificato.localeCompare(a.modificato))
}

const P_PREZZARIO = { type: 'string', description: 'Slug del prezzario (vedi elenco_prezzari), es. veneto-2026' }

/* ── dove si trova un codice proposto ─────────────────────────────────── */
interface ConCodice { codice?: string; prezzario?: string; trovata?: RigaPerProposta | null }
interface EsitoCodice { esito: string; descrizione?: string; um?: string; prezzo?: number | null; nonTrovato?: true }

/**
 * Cerca il codice come farà Quadra all'arrivo: nell'elenco prezzi della revisione, poi nel
 * prezzario indicato, in quelli del lavoro, in tutti gli altri. Scrive in `x` la riga trovata
 * e l'id del prezzario (che la proposta porta con sé).
 */
export function cercaCodice(l: Lavoro, r: Revisione | null, x: ConCodice, cfg: ConfigMcp): EsitoCodice {
  const c = x.codice!.trim()
  const art = r?.articoli.find((y) => y.codice.trim().toLowerCase() === c.toLowerCase())
  if (art) return { esito: 'nell\'elenco prezzi del lavoro', descrizione: art.descrizione, um: art.um, prezzo: art.prezzo }
  const chiesto = x.prezzario ? [slugPrezzario(x.prezzario, cfg)] : []
  for (const slug of new Set([...chiesto, ...l.prezzari.map((p) => slugPrezzario(p.id, cfg)), ...slugPrezzari(cfg)])) {
    let p: ReturnType<typeof prezzario>
    try { p = prezzario(slug, cfg) } catch { continue }
    const riga = p.rows.find((y) => y.codice === c) ?? p.rows.find((y) => y.codice.trim().toLowerCase() === c.toLowerCase())
    if (riga) {
      x.prezzario = idPrezzario(slug, cfg); x.codice = riga.codice
      x.trovata = { codice: riga.codice, desc_short: riga.desc_short, um: riga.um, prezzo: riga.senzaPrezzo ? null : riga.prezzo, ...(riga.ru ? { ru: riga.ru } : {}) }
      return { esito: `nel prezzario ${slug}${riga.senzaPrezzo ? `, ${PREZZO_NON_PUBBLICATO}` : ''}`, descrizione: riga.desc_short, um: riga.um, prezzo: riga.senzaPrezzo ? null : riga.prezzo }
    }
  }
  return { esito: 'codice non trovato in nessun prezzario né nell\'elenco del lavoro: in Quadra non si può accettare finché non lo si corregge. Cercalo con cerca_prezzario e riproponi', nonTrovato: true }
}

/** Per un articolo da riportare al prezzario: la riga del prezzario che ha detto il controllo. */
export function cercaRiporto(r: Revisione | null, x: PropostaArticolo, cfg: ConfigMcp): void {
  if (!x.riporta || !x.prezzario) return
  const a = r?.articoli.find((y) => y.id === x.articolo || y.codice.trim().toLowerCase() === x.articolo.trim().toLowerCase()); if (!a) return
  try {
    const riga = prezzario(x.prezzario, cfg).rows.find((y) => y.codice.trim().toLowerCase() === a.codice.trim().toLowerCase())
    x.trovata = riga ? { codice: riga.codice, desc_short: riga.desc_short, um: riga.um, prezzo: riga.senzaPrezzo ? null : riga.prezzo } : null
  } catch { x.trovata = null }
}

/** Il pacchetto come va nel file: senza le righe trovate qui, Quadra le cerca da sé nei suoi prezzari. */
export function senzaTrovate(p: PacchettoProposte): PacchettoProposte {
  for (const x of [...p.voci, ...(p.modifiche ?? []), ...(p.articoli ?? []), ...(p.analisi ?? []).flatMap((a) => a.righe), ...(p.analisiModifiche ?? []).flatMap((a) => a.righe ?? [])]) delete x.trovata
  return p
}

/**
 * Gli importi del pacchetto: ogni cosa prima e dopo, e il totale previsto della revisione
 * contando gli altri pacchetti in attesa — anche quelli appena mandati, che Quadra deve ancora
 * prendere — ma non quello che questo sostituisce. Va chiesto prima di togliere le righe trovate.
 */
export function effetto(ap: LavoroAperto, p: PacchettoProposte, cfg: ConfigMcp, a: Record<string, unknown>): { per: Map<string, Scarto>; totali: Record<string, unknown> } {
  let l = togliProposta(ap.lavoro, daSostituire(a, cfg, ap) ?? '')
  for (const x of pacchettiInArrivo(cfg.dati, ap)) {
    if (x.id === a['sostituisce']) continue
    const r = revisioneDelleModifiche(l, x)
    for (const k of [...x.voci, ...(x.modifiche ?? []), ...(x.analisi ?? []).flatMap((y) => y.righe), ...(x.analisiModifiche ?? []).flatMap((y) => y.righe ?? [])]) if (k.codice) cercaCodice(l, r, k, cfg)
    for (const k of x.articoli ?? []) cercaRiporto(r, k, cfg)
    l = aggiungiPacchetto(l, x)
  }
  const e = effettoProposte(l, p), conflitti = pacchettiInConflitto(l, p)
  const dettoAltri = e?.altri ? `Il totale previsto conta anche ${e.altri === 1 ? 'un altro pacchetto' : `altri ${e.altri} pacchetti`} in attesa` : 'Non ci sono altri pacchetti in attesa che cambiano gli importi'
  return {
    per: importiProposte(l, p),
    totali: {
      ...(e ? { importi: { ...e, nota: `${dettoAltri}${e.nonContate ? `; ${e.nonContate} cose non si possono applicare adesso e non sono nel conto` : ''}.` } } : {}),
      ...(conflitti.length ? { conflitti: conflitti.map((x) => ({ pacchetto: x.id, da: x.da, ...(x.titolo ? { titolo: x.titolo } : {}), toccaAnche: x.cose })), avviso: 'Altri pacchetti in attesa toccano le stesse cose: se uno è tuo e questo lo supera, usa «sostituisce»' } : {}),
    },
  }
}
export const conImporti = <T extends object>(righe: T[], cose: { id: string }[], x: { per: Map<string, Scarto> }): T[] => righe.map((r, i) => { const s = x.per.get(cose[i]!.id); return s ? { ...r, importo: s } : r })

/** Gli esiti dei pacchetti di un lavoro, dal più recente: da Lavoro, da Documenti, e quelli che Quadra non ha ancora preso. */
function esitiProposte(ap: LavoroAperto, cfg: ConfigMcp) {
  const docs = ap.documenti as { esitiProposte?: unknown } | undefined
  const tutti = new Map<string, { id: string; da: string; ts: number; titolo?: string; righe: EsitoRiga[]; attesa: { tipo: string; cosa: string }[]; sostituitaDa?: string; nonPresa?: boolean }>()
  const di = (p: { id?: string; da?: string; ts?: number; titolo?: string }) => {
    const x = tutti.get(p.id!) ?? { id: p.id!, da: p.da ?? '', ts: p.ts ?? 0, ...(p.titolo ? { titolo: p.titolo } : {}), righe: [], attesa: [] }
    tutti.set(x.id, x); return x
  }
  for (const e of [...normalizzaEsiti(ap.lavoro.esitiProposte), ...normalizzaEsiti(docs?.esitiProposte)]) { const x = di(e); x.righe.push(...e.righe); if (e.sostituitaDa) x.sostituitaDa = e.sostituitaDa }
  const attesa = (p: PacchettoProposte): { tipo: string; cosa: string }[] => Object.entries(coseDelPacchetto(ap.lavoro, p)).flatMap(([tipo, xx]) => xx.map((y) => ({ tipo, cosa: y.cosa })))
  const documenti = (xx: unknown): { tipo: string; cosa: string }[] => coseDocumenti(xx).map((cosa) => ({ tipo: 'documenti', cosa }))
  for (const p of ap.lavoro.proposte ?? []) di(p).attesa.push(...attesa(p))
  for (const p of pacchettiDocumenti(ap)) if (p.id) di(p).attesa.push(...documenti(p.documenti))
  for (const p of pacchettiInArrivo(cfg.dati, ap)) { if (tutti.has(p.id)) continue; const x = di(p); x.nonPresa = true; x.attesa.push(...attesa(p), ...documenti(p.documenti)) }
  for (const r of cfg.dati ? ritirate(cfg.dati, ap) : []) if (!tutti.has(r.id)) di(r).righe.push({ tipo: '', id: '', cosa: '', stato: 'ritirata', quando: r.quando })
  return [...tutti.values()].sort((x, y) => y.ts - x.ts).map((x) => {
    const stato = statoPacchetto(x.righe, x.attesa.length), righe = x.righe.filter((r) => r.id)
    const riga = (r: EsitoRiga) => ({ tipo: r.tipo, cosa: r.cosa, ...(r.finale ? { valoreFinale: r.finale } : {}) })
    const di = (s: EsitoRiga['stato']) => righe.filter((r) => r.stato === s).map(riga)
    const corrette = di('accettata').filter((r) => 'valoreFinale' in r)
    return {
      id: x.id, ...(x.titolo ? { titolo: x.titolo } : {}), da: x.da, inviata: x.ts ? oraColFuso(new Date(x.ts)) : 'non leggibile da qui', stato,
      ...(x.righe.length ? { decisa: oraColFuso(new Date(Math.max(...x.righe.map((r) => r.quando)))) } : {}),
      ...(x.sostituitaDa ? { sostituitaDa: x.sostituitaDa } : {}), ...(x.nonPresa ? { nota: 'Quadra non l\'ha ancora presa' } : {}),
      ...(stato === 'accettata in parte' ? { accettate: di('accettata'), nonAccettate: [...di('scartata'), ...di('ritirata')] } : corrette.length ? { corrette } : {}),
      ...(x.attesa.length ? { inAttesa: x.attesa.slice(0, 30) } : {}),
      ...(stato === 'in attesa' && righe.length ? { scartateFinora: di('scartata') } : {}),
    }
  })
}

const coseDocumenti = (xx: unknown): string[] => (Array.isArray(xx) ? xx as { elaborato?: string; tipo?: string }[] : []).map((d) => `${d.elaborato}: ${d.tipo}`)
/** I pacchetti ancora da rivedere, dalle stesse tre fonti di esito_proposte: Lavoro, Documenti, quelli che Quadra non ha ancora preso. */
function pacchettiDaRivedere(ap: LavoroAperto, cfg: ConfigMcp) {
  const l = ap.lavoro
  const inLavoro = (p: PacchettoProposte) => ({ siAccettaIn: 'Lavoro', ...propostaInBreve(l, p) })
  const inDocumenti = (p: { id?: string; da?: string; titolo?: string; documenti?: unknown[] }) => ({ siAccettaIn: 'Documenti', ...pacchettoInBreve(p, { documenti: coseDocumenti(p.documenti) }) })
  const vivi = [...(l.proposte ?? []).map(inLavoro), ...pacchettiDocumenti(ap).map(inDocumenti)], presi = new Set(vivi.map((x) => x.id))
  const arrivo = pacchettiInArrivo(cfg.dati, ap).filter((p) => !presi.has(p.id)).flatMap((p) => {
    const { documenti, ...resto } = p, nota = 'Quadra non l\'ha ancora presa'
    return [...(contaPacchetto(resto) ? [{ ...inLavoro(resto), nota }] : []), ...(documenti?.length ? [{ ...inDocumenti(p), nota }] : [])]
  })
  return [...vivi, ...arrivo].filter((x) => x.inAttesa)
}

/** Il lavoro aperto rispetto al suo file. Quello che non si sa si dice: mai «false» per ignoranza. */
function suDisco(ap: LavoroAperto): { haUnFile: boolean; modificheNonSalvate: boolean | string; ultimoSalvataggio: string } {
  const ignoto = 'non leggibile da qui'
  if (!ap.percorso) return { haUnFile: false, modificheNonSalvate: true, ultimoSalvataggio: 'mai salvato' }
  let ultimo = ignoto
  try { ultimo = oraColFuso(statSync(ap.percorso).mtime) } catch { /* spostato, o su un disco staccato */ }
  return { haUnFile: true, modificheNonSalvate: ap.daSalvare ?? ignoto, ultimoSalvataggio: ultimo }
}

/** Un fattore di misura: un numero o una formula, che resta nella riga. */
const P_FATTORE = { type: ['number', 'string'], description: 'Un numero, o una formula in testo («7.6+11+9.5»): resta formula. Punto o virgola per i decimali, niente separatore delle migliaia' }
const P_RIGA_MISURA = { type: 'object', properties: {
  descrizione: { type: 'string' }, n: { ...P_FATTORE, description: `Parti uguali. ${P_FATTORE.description}` }, l1: { ...P_FATTORE, description: 'Lunghezza: numero o formula' }, l2: { ...P_FATTORE, description: 'Larghezza: numero o formula' }, h: { ...P_FATTORE, description: 'Altezza o peso: numero o formula' },
  vediVoce: { type: 'string', description: 'Richiamo «vedi voce»: l\'id di un\'altra voce della revisione (voci_computo). La sua quantità prende il posto di l1, che non si scrive, e la segue quando cambia' },
} }
export const STRUMENTI_BASE: StrumentoMcp[] = [
  {
    nome: 'stato_quadra',
    descrizione: 'Lo STATO DEL COLLEGAMENTO: la versione di Quadra e quella di questo server (se non coincidono, di\' all\'utente di riaprire l\'assistente), il lavoro aperto e se è salvato, i prezzari che si vedono e da dove, le proposte in attesa per tipo, dove lasciare un file da allegare, e che cosa da qui NON si può leggere (non è mancante: non chiederlo come se mancasse). Leggilo all\'inizio, e se uno strumento o un dato che ti aspetti non c\'è.',
    schema: { type: 'object', properties: {} },
    run(_a, cfg) {
      const app = versioneApp(cfg.dati), server = cfg.versione ?? '0', avviso = avvisoVersioni(app, server)
      const aperti = cfg.dati ? lavoriAperti(cfg.dati) : []
      const slug = slugPrezzari(cfg), importati = new Set(prezzariImportati(cfg.dati).map((x) => x.slug)), propri = slug.filter((x) => importati.has(x))
      const visti = new Set(slug.map((x) => idPrezzario(x, cfg)))
      return {
        versioni: { quadra: app ?? (cfg.dati ? 'non leggibile da qui: questa copia di Quadra non la dichiara' : 'non leggibile da qui: Quadra non è collegato'), server, ...(avviso ? { avviso } : {}) },
        lavori: aperti.length ? aperti.map((x, i) => {
          const suoi = Array.isArray(x.lavoro.prezzari) ? x.lavoro.prezzari.filter((p) => !visti.has(p.id)).map((p) => p.nome || p.id) : []
          const attesa = proposteInAttesa([...(x.lavoro.proposte ?? []), ...pacchettiDocumenti(x)]), arrivo = proposteInAttesa(pacchettiInArrivo(cfg.dati, x))
          return {
            nome: x.nome || 'senza nome', ...(i === 0 ? { inUso: true } : {}), file: x.percorso ?? 'nessuno', salvataggio: salvataggio(x.percorso, x.daSalvare),
            proposteInAttesa: attesa.length ? attesa : 'nessuna', ...(arrivo.length ? { mandateNonAncoraPrese: arrivo } : {}),
            ...(suoi.length ? { prezzariDelLavoroNonLeggibiliDaQui: suoi } : {}),
          }
        }) : cfg.dati ? 'nessun lavoro aperto in Quadra' : 'non leggibile da qui: Quadra non è collegato',
        prezzari: { delProgramma: slug.length - propri.length, importatiDallUtente: propri.length, cartella: cfg.prezzari, ...(slug.length ? {} : { avviso: 'nessun prezzario leggibile da qui' }) },
        ...(cfg.dati && DOCUMENTI_DISPONIBILI ? { fileDaAllegare: cartellaAllegati(cfg.dati) } : {}),
        nonLeggibileDaQui: NON_LEGGIBILE_DA_QUI,
      }
    },
  },
  {
    nome: 'elenco_prezzari',
    descrizione: 'Elenca i prezzari di Quadra: quelli importati dall\'utente e quelli installati col programma (slug, regione, anno, numero di voci).',
    schema: { type: 'object', properties: {} },
    run(_a, cfg) {
      return slugPrezzari(cfg).map((slug) => {
        let m: PrezzarioMeta
        try { m = leggiPacked(slug, cfg).packed().meta } catch { return { slug, nonLeggibile: 'il file del prezzario c\'è ma non si legge da qui' } }
        return { slug, regione: m.regione, anno: m.anno, voci: m.count, categoria: m.categoria ?? 'pubblico', origine: idPrezzario(slug, cfg).startsWith('arc:') ? `importato (${m.source})` : 'installato' }
      })
    },
  },
  {
    nome: 'cerca_prezzario',
    descrizione: 'Cerca voci in un prezzario installato come fa Quadra: per somiglianza, con parole proprie («cordolo in cls» trova «cordonata in calcestruzzo»); un codice scritto per intero vince. Restituisce codice, descrizione, unità di misura e prezzo ufficiali. Una voce con «senzaPrezzo» esiste ma il prezzario non ne pubblica il prezzo: serve un prezzo con la sua fonte, un\'analisi o un\'altra voce.',
    schema: { type: 'object', properties: { prezzario: P_PREZZARIO, testo: { type: 'string', description: 'Che cosa cercare, es. «demolizione pavimentazione»' }, limite: { type: 'number', description: 'Numero massimo di voci (predefinito 10, al massimo 50)' } }, required: ['prezzario', 'testo'] },
    run(a, cfg) {
      const { meta, rows } = prezzario(testo(a['prezzario'], 'prezzario'), cfg)
      const trovate = cercaVoci(rows, testo(a['testo'], 'testo'), Math.min(50, Math.max(1, numero(a['limite'], 10))))
      return { prezzario: [meta.regione, meta.anno].filter(Boolean).join(' '), trovate: trovate.length, voci: trovate.map((r) => voceDiPrezzario(r)) }
    },
  },
  {
    nome: 'voce_prezzario',
    descrizione: 'Legge una voce di un prezzario installato dal suo codice: descrizione estesa, capitolo, unità di misura, prezzo, incidenza della manodopera. Con «senzaPrezzo» la voce c\'è ma il suo prezzo non è pubblicato.',
    schema: { type: 'object', properties: { prezzario: P_PREZZARIO, codice: { type: 'string', description: 'Codice della voce' } }, required: ['prezzario', 'codice'] },
    run(a, cfg) {
      const { rows } = prezzario(testo(a['prezzario'], 'prezzario'), cfg)
      const codice = testo(a['codice'], 'codice')
      const r = rows.find((x) => x.codice === codice) ?? rows.find((x) => x.codice.toLowerCase() === codice.toLowerCase())
      if (!r) throw new Error(`Nessuna voce con codice «${codice}» in questo prezzario`)
      return voceDiPrezzario(r, true)
    },
  },
  {
    nome: 'elenco_lavori',
    descrizione: 'I lavori (.quadra) che si possono leggere indicando «file» negli altri strumenti: quelli aperti o salvati di recente in Quadra, o, se sono configurate, quelli nelle cartelle dei lavori (QUADRA_LAVORI). Dice quale è aperto adesso: solo a quello si può proporre qualcosa.',
    schema: { type: 'object', properties: {} },
    run(_a, cfg) {
      const aperti = cfg.dati ? lavoriAperti(cfg.dati).map((x) => x.percorso).filter((x): x is string => !!x) : []
      const segna = (x: { file: string; modificato: string }) => ({ ...x, ...(aperti.includes(x.file) ? { apertoInQuadra: true } : {}) })
      if (cfg.lavori.length) return trovaLavori(cfg.lavori).map(segna)
      const recenti = recentiLeggibili(cfg)
      if (!recenti.length) throw new Error('Nessun lavoro da elencare: Quadra non ha lavori recenti (o non è collegato). Indica il percorso del file .quadra negli altri strumenti')
      return recenti.map(segna)
    },
  },
  {
    nome: 'leggi_lavoro',
    descrizione: 'Legge il lavoro aperto in Quadra (o un file .quadra): dati generali, prezzari di riferimento, revisioni (computi, contratto, perizie) con i loro importi e lo stato (aperta = modificabile), avanzamenti (SAL). Del lavoro aperto dice anche «haUnFile», «modificheNonSalvate» e «ultimoSalvataggio» (data, ora e fuso): con modifiche non salvate il file su disco è più vecchio di quello che leggi qui.',
    schema: { type: 'object', properties: { file: P_FILE } },
    run(a, cfg) {
      if (typeof a['file'] === 'string' && a['file'].trim()) {
        const l = sintesiLavoro(leggiLavoro(a['file'], cfg))
        // il file di un lavoro aperto può essere più vecchio di quello che l'utente ha davanti
        const suo = cfg.dati ? lavoriAperti(cfg.dati).find((x) => x.percorso && resolve(x.percorso) === resolve(String(a['file']))) : undefined
        return suo && suo.daSalvare !== false ? { avviso: `Questo lavoro è aperto in Quadra${suo.daSalvare ? ' con modifiche non ancora salvate' : ', e se ha modifiche non salvate non è leggibile da qui'}: il file può essere più vecchio. Per leggerlo com'è adesso non indicare «file»`, ...l } : l
      }
      const ap = lavoroAperto(cfg)
      return { apertoInQuadra: { nome: ap.nome || null, file: ap.percorso, ...suDisco(ap) }, ...sintesiLavoro(ap.lavoro) }
    },
  },
  {
    nome: 'riepilogo_computo',
    descrizione: 'Riepilogo economico di una revisione del lavoro aperto (o di un file): importo dei lavori e degli oneri della sicurezza, totali per categoria, nodi WBS (codice e nome, se ci sono), nuovi prezzi e articoli senza prezzo.',
    schema: { type: 'object', properties: { file: P_FILE, revisione: P_REV }, },
    run(a, cfg) { return riepilogoRevisione(scegliRevisione(lavoroDa(a, cfg), a['revisione'] as string | undefined)) },
  },
  {
    nome: 'voci_computo',
    descrizione: 'Le voci di una revisione del lavoro, nell\'ordine del computo: numero d\'ordine («numero»: vista per categorie e stampe; «numeroManuale» se nell\'ordine manuale è un altro), codice, descrizione, unità di misura, quantità, prezzo, importo, categoria. Quando parli di una voce all\'utente di\' sempre il numero insieme alla tariffa: la stessa tariffa può tornare in più voci. A pagine (da, limite) e filtrabili per categoria o per testo. Con «misure» (o chiedendo una «voce») anche le RIGHE DI MISURA: descrizione, n (parti uguali), l1 (lunghezza), l2 (larghezza), h (altezza o peso), quantità, e la misura della tavola a cui la riga è legata. Di un fattore scritto come formula dà anche la formula («formule»), di un richiamo «vedi voce» l\'id e il codice dell\'altra voce («vediVoce», «voceRichiamata»). Leggile prima di proporre misure nuove a una voce che ne ha: le righe proposte in «misure» sostituiscono tutte quelle di adesso; per correggerne una basta «righe» in proponi_cantiere.',
    schema: { type: 'object', properties: {
      file: P_FILE, revisione: P_REV,
      categoria: { type: 'string', description: 'Solo le voci la cui categoria inizia così (percorso «Super · Categoria · Sub»)' },
      voce: { type: 'string', description: 'Una voce sola, dal suo id: sempre con le misure e la descrizione estesa' },
      testo: { type: 'string', description: 'Solo le voci che hanno queste parole nel codice, nella descrizione o nelle righe di misura' },
      misure: { type: 'boolean', description: 'Anche le righe di misura di ogni voce' },
      da: { type: 'number', description: 'Indice della prima voce (predefinito 0)' },
      limite: { type: 'number', description: 'Quante voci (predefinito 100, al massimo 500)' },
    } },
    run(a, cfg) {
      const l = lavoroDa(a, cfg), r = scegliRevisione(l, a['revisione'] as string | undefined)
      const s = (k: string): string | undefined => (typeof a[k] === 'string' && a[k].trim() ? a[k].trim() : undefined)
      return paginaVoci(r, { lavoro: l, categoria: s('categoria'), voce: s('voce'), testo: s('testo'), misure: a['misure'] === true, da: numero(a['da'], 0), limite: numero(a['limite'], 100) })
    },
  },
  {
    nome: 'cerca_elenco_prezzi',
    descrizione: 'Cerca negli articoli dell\'elenco prezzi di una revisione del lavoro (compresi i nuovi prezzi), con lo stesso motore dei prezzari; dice anche quante volte ogni articolo è usato nel computo.',
    schema: { type: 'object', properties: { file: P_FILE, revisione: P_REV, testo: { type: 'string', description: 'Che cosa cercare' }, limite: { type: 'number', description: 'Numero massimo di articoli (predefinito 10, al massimo 50)' } }, required: ['testo'] },
    run(a, cfg) {
      const r = scegliRevisione(lavoroDa(a, cfg), a['revisione'] as string | undefined)
      return cercaInElenco(r, testo(a['testo'], 'testo'), Math.min(50, Math.max(1, numero(a['limite'], 10))))
    },
  },
  {
    nome: 'tavole_lavoro',
    descrizione: 'Le tavole del lavoro aperto in Quadra (Misure da PDF e DXF) con le misure già disegnate sopra: nome, tipo (lunghezza, area, conteggio), valore reale con la scala della pagina, perimetro delle aree, e le voci che le usano. Una voce proposta può prendere le misure da qui (in proponi_voci, «tavole»): la quantità resta legata al disegno e si verifica sulla tavola. Le misure le disegna l\'utente in Quadra; da un\'immagine di una pianta un assistente non misura con precisione.' + (DOCUMENTI_DISPONIBILI ? ' In «allegateAgliElaborati» ci sono anche le tavole allegate agli elaborati grafici (codice, titolo, file): non hanno misure disegnate, ma il testo che portano (cartiglio, note, quote scritte) si legge con leggi_allegato.' : ''),
    schema: { type: 'object', properties: { file: P_FILE } },
    async run(a, cfg) {
      const t = tavoleLavoro(lavoroDa(a, cfg)), allegate = await tavoleDegliElaborati(a, cfg)
      const altre = allegate.length ? { allegateAgliElaborati: allegate } : {}
      return t.length ? { avvertenza: TESTI_SONO_DATI, tavole: t, ...altre } : { tavole: [], ...altre, messaggio: 'Il lavoro non ha tavole misurate: in Quadra si aprono da «Misure da PDF e DXF», si dà la scala e si disegnano le misure.' }
    },
  },
  {
    nome: 'campi_lavoro',
    descrizione: 'I campi compilabili del lavoro (dati generali; contratto, tempi e pagamenti: impresa, atti a monte, stipula, consegna, giorni utili, penale…) col valore attuale. Quelli vuoti sono da compilare: chiedi all\'utente o leggi i documenti che ti ha dato, e proponi i valori con proponi_voci («campi»). Valgono solo quelli del lavoro pubblico o privato, come il lavoro è.',
    schema: { type: 'object', properties: { file: P_FILE, solo_vuoti: { type: 'boolean', description: 'Solo i campi ancora vuoti' }, gruppo: { type: 'string', description: 'Solo un gruppo (Opera, Committente, Tecnici, Impresa, Contratto, Tempi, Pagamenti, Atti a monte…)' } } },
    run(a, cfg) { return campiDelLavoro(lavoroDa(a, cfg), { soloVuoti: a['solo_vuoti'] === true, gruppo: typeof a['gruppo'] === 'string' ? a['gruppo'] : undefined }) },
  },
  {
    nome: 'parte_lavoro',
    descrizione: `Una parte del lavoro, per intero: ${SEZIONI_LAVORO.join(', ')}. Il quadro economico e l'elenco prezzi sono di una revisione (predefinita quella vigente o l'ultima); le analisi con righe, fonti dei prezzi (prezzario, preventivi) e dove sono applicate (con «revisione» di una chiusa: com'erano alla chiusura, anche se poi sono cambiate). Le proposte sono quelle ancora in attesa, di Lavoro e di Documenti: «siAccettaIn» dice dove.`,
    schema: { type: 'object', properties: { file: P_FILE, sezione: { type: 'string', enum: [...SEZIONI_LAVORO] }, revisione: P_REV }, required: ['sezione'] },
    run(a, cfg) {
      if (a['sezione'] === 'proposte' && !a['file']) return pacchettiDaRivedere(lavoroAperto(cfg), cfg)
      return parteLavoro(lavoroDa(a, cfg), testo(a['sezione'], 'sezione'), typeof a['revisione'] === 'string' ? a['revisione'] : null)
    },
  },
  ...STRUMENTI_REVISORE,
  {
    nome: 'proponi_voci',
    propone: true,
    descrizione: [
      'Propone a Quadra un PACCHETTO da rivedere: voci del computo, le analisi prezzi che servono e i testi per i documenti, legati fra loro. Non scrive nel lavoro: tutto compare in Quadra sopra il computo e l\'utente lo accetta, corregge o scarta (una voce si porta dietro la sua analisi e i suoi testi).',
      'Voci: il codice trovato con cerca_prezzario o cerca_elenco_prezzi (descrizione, unità e prezzo li prende Quadra), la quantità, le misure o meglio le misure delle tavole (tavole_lavoro) o del modello BIM («modello», da leggi_modello), il posto e il perché.',
      'IL POSTO di ogni voce va sempre indicato: «categoria» fra quelle del computo (riepilogo_computo), «wbs» se il computo la usa, «sicurezza» vero per gli oneri della sicurezza (dal prezzario non arrivano segnati). L\'utente lo legge prima di accettare. Se nessuna categoria va bene proponine una nuova e dillo nella nota; quando riassumi la proposta in chat, di\' dove va ogni voce.',
      'Lavorazione che nei prezzari non c\'è (un materiale nuovo da una scheda tecnica): proponi un\'ANALISI con righe dal prezzario (manodopera, noli, materiali: codice e quantità; il prezzo lo prende Quadra) e, solo per quel che il prezzario non ha, righe con i «preventivi» che l\'utente ti ha dato (ditta, numero, data, prezzo) o con prezzo e «fonte»: restano da verificare. La voce la usa con «analisi»: l\'id dell\'analisi.',
      'Un codice che non si trova da nessuna parte non si può accettare finché non è corretto: controllalo prima. Senza codice e senza analisi una voce diventa un nuovo prezzo senza prezzo, da completare.',
      'Il pacchetto può portare anche DATI DEL LAVORO («campi», da campi_lavoro: es. CUP, impresa, data di consegna, letti da un contratto o da una determina) e SOMME A DISPOSIZIONE del quadro economico («qe»): l\'utente vede il valore di adesso e quello proposto.',
    ].join(' '),
    schema: { type: 'object', properties: {
      titolo: { type: 'string', description: 'Di che si tratta, in una riga (es. «Pavimento in gres del soggiorno»)' },
      sostituisce: P_SOSTITUISCE,
      fonti: { type: 'string', description: 'Da che cosa nasce la proposta: la scheda tecnica, la foto, la pianta che l\'utente ti ha dato (nomi dei file)' },
      revisione: { ...P_REV, description: 'Revisione aperta a cui vanno le voci (sigla o id). Se manca, l\'ultima revisione aperta' },
      voci: { type: 'array', description: 'Le voci proposte', items: { type: 'object', properties: {
        id: { type: 'string', description: 'Un id tuo, per legarci i testi (es. «v1»)' },
        codice: { type: 'string', description: 'Codice del prezzario o dell\'elenco prezzi del lavoro' },
        prezzario: { type: 'string', description: 'Slug del prezzario da cui viene il codice (se lo sai)' },
        analisi: { type: 'string', description: 'L\'id di un\'analisi di questo pacchetto che fa il prezzo della voce (al posto del codice)' },
        descrizione: { type: 'string', description: 'Solo per una lavorazione senza codice né analisi (nuovo prezzo)' },
        um: { type: 'string', description: 'Solo per una lavorazione senza codice né analisi' },
        quantita: { type: 'number', description: 'Quantità, se non dai misure' },
        tavole: { type: 'array', description: 'Misure dalle tavole del lavoro (tavole_lavoro): la riga resta legata al disegno', items: { type: 'object', properties: {
          tavola: { type: 'string', description: 'Id o nome della tavola' }, misura: { type: 'string', description: 'Id o nome della misura (es. «A3»)' },
          k: { type: 'number', description: 'Correttivo in H/PESO: l\'altezza di un muro misurato in pianta, lo spessore di un massetto' },
          nota: { type: 'string', description: 'Che cos\'è il correttivo («altezza 2,70»)' },
        }, required: ['tavola', 'misura'] } },
        modello: P_MODELLO,
        misure: { type: 'array', description: 'Righe di misura scritte da te: i fattori presenti si moltiplicano. Restano da controllare', items: P_RIGA_MISURA },
        categoria: { type: 'string', description: 'Categoria, scritta come quelle del computo («Super · Categoria · Sub»): indicala sempre se il computo le usa' },
        wbs: { type: 'string', description: 'Codice WBS, se il computo usa la WBS (i nodi in riepilogo_computo)' },
        sicurezza: { type: 'boolean', description: 'Oneri della sicurezza, non soggetti a ribasso. Se manca, vale quello che dice l\'articolo dell\'elenco' },
        nota: { type: 'string', description: 'Perché la proponi (da dove viene la quantità, che cosa hai supposto)' },
      } } },
      analisi: { type: 'array', description: 'Analisi prezzi per le lavorazioni che nei prezzari non ci sono', items: { type: 'object', properties: {
        id: { type: 'string', description: 'Un id tuo, che le voci usano in «analisi» (es. «a1»)' },
        codice: { type: 'string', description: 'Codice dell\'analisi (se manca, Quadra dà il prossimo AP.nn)' },
        descrizione: { type: 'string', description: 'Descrizione breve della lavorazione' },
        estesa: { type: 'string', description: 'Descrizione estesa: materiale, caratteristiche (dalla scheda tecnica), modo di posa, che cosa è compreso' },
        um: { type: 'string', description: 'Unità di misura del prezzo' },
        quantitaRiferimento: { type: 'number', description: 'Quantità a cui si riferisce l\'analisi (es. 10 m²); predefinita 1' },
        speseGeneraliPct: { type: 'number', description: 'Spese generali % (predefinite 15)' },
        utileImpresaPct: { type: 'number', description: 'Utile d\'impresa % (predefinito 10)' },
        righe: { type: 'array', items: { type: 'object', properties: {
          tipo: { type: 'string', enum: ['manodopera', 'materiale', 'nolo', 'varie'] },
          codice: { type: 'string', description: 'Codice del prezzario (manodopera, noli, materiali): il prezzo lo prende Quadra' },
          prezzario: { type: 'string', description: 'Slug del prezzario del codice' },
          descrizione: { type: 'string', description: 'Per una riga senza codice' },
          um: { type: 'string' }, quantita: { type: 'number', description: 'Quantità per la quantità di riferimento' },
          prezzo: { type: 'number', description: 'Solo per una riga senza codice: il prezzo letto dalla fonte' },
          fonte: { type: 'string', description: 'Solo per una riga senza codice: da dove viene il prezzo (scheda tecnica, listino del fornitore, data)' },
          preventivi: { type: 'array', description: 'Solo per una riga senza codice: i preventivi del materiale che l\'utente ti ha dato (l\'indagine di mercato). Senza «prezzo», la riga prende il più basso', items: { type: 'object', properties: {
            ditta: { type: 'string' }, numero: { type: 'string' }, data: { type: 'string', description: 'gg/mm/aaaa' },
            prezzo: { type: 'number', description: 'Prezzo unitario, nella stessa unità della riga' }, file: { type: 'string', description: 'Il nome del file del preventivo' },
          }, required: ['ditta', 'prezzo'] } },
        }, required: ['quantita'] } },
        nota: { type: 'string', description: 'Che cosa hai supposto (rese orarie, sfridi…)' },
      }, required: ['descrizione', 'um', 'righe'] } },
      campi: { type: 'array', description: 'Valori per i campi del lavoro (campi_lavoro dice quali ci sono e com\'è scritta una data o un numero)', items: { type: 'object', properties: {
        campo: { type: 'string', description: 'Il campo, es. «dati.cup», «contabilita.dataConsegna»' },
        valore: { description: 'Testo, numero, data gg/mm/aaaa, sì/no' },
        nota: { type: 'string', description: 'Da dove viene il valore (il documento, la pagina)' },
      }, required: ['campo', 'valore'] } },
      qe: { type: 'array', description: 'Somme a disposizione per il quadro economico della revisione (si aggiungono in fondo alla parte B)', items: { type: 'object', properties: {
        codice: { type: 'string', description: 'Un codice provvisorio («P1») per rimandarci da un\'altra riga proposta (base «A+P1»)' },
        descrizione: { type: 'string' }, tipo: { type: 'string', enum: ['importo', 'percentuale', 'differenza'] },
        valore: { type: 'number', description: 'Euro, o la percentuale' },
        base: { type: 'string', description: 'Per una percentuale: «A», «A1», «B2», «cat:<categoria>», o somme come «A+P1»' },
        nota: { type: 'string' },
      }, required: ['descrizione', 'tipo'] } },
      testi: { type: 'array', description: 'Testi per i documenti del progetto (solo nell\'edizione completa di Quadra): l\'articolo del capitolato per il materiale, la sua scheda nel PSC (rischi, misure, DPI), il paragrafo del fascicolo o del piano di manutenzione. Testo semplice: paragrafi separati da una riga vuota, «- » per gli elenchi', items: { type: 'object', properties: {
        documento: { type: 'string', enum: ['capitolato', 'psc', 'fascicolo', 'manutenzione'] },
        titolo: { type: 'string' }, testo: { type: 'string' },
        dopo: { type: 'string', description: 'Id della sezione dopo cui va (sezioni_documento); se manca, in fondo (nel capitolato: fra i materiali)' },
        voce: { type: 'string', description: 'L\'id della voce del pacchetto a cui si riferisce: entra con lei' },
        nota: { type: 'string' },
      }, required: ['documento', 'titolo', 'testo'] } },
    } },
    run(a, cfg) {
      const ap = lavoroAperto(cfg)
      const l = ap.lavoro
      const quale = typeof a['revisione'] === 'string' && a['revisione'].trim() ? a['revisione'] : null
      const r = quale ? scegliRevisione(l, quale) : [...l.revisioni].sort((x, y) => y.ordine - x.ordine).find((x) => x.stato === 'aperta')
      const conVoci = Array.isArray(a['voci']) && a['voci'].length > 0
      if (Array.isArray(a['qe']) && a['qe'].length && !r) throw new Error('Nel lavoro aperto non c\'è una revisione a cui dare il quadro economico')
      if (conVoci && !r) throw new Error('Nel lavoro aperto non c\'è una revisione aperta: le voci si aggiungono solo a un computo o a una perizia aperti')
      if (r && r.stato !== 'aperta' && conVoci) throw new Error(`La revisione ${sigla(r.numero)} è chiusa: si legge, non si modifica`)
      if (Array.isArray(a['testi']) && a['testi'].length && !DOCUMENTI_DISPONIBILI) throw new Error('In questa edizione di Quadra non ci sono i documenti (capitolato, PSC, fascicolo): proponi solo voci e analisi')
      const dalModello = risolviModello(l, r ?? null, a['voci'], cfg)
      const id = `ia-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      const grezzo = { id, ts: Date.now(), da: cfg.cliente || 'Assistente IA', ...(r ? { revisione: r.id } : {}), titolo: a['titolo'], fonti: a['fonti'], voci: dalModello.voci, analisi: a['analisi'], testi: a['testi'], campi: a['campi'], qe: a['qe'] }
      const pacchetto: PacchettoProposte = leggiPacchetto(grezzo)

      // dove si trova ogni codice: lo si dice all'assistente, e il prezzario trovato va nella proposta
      const cerca = (x: ConCodice): EsitoCodice => cercaCodice(l, r ?? null, x, cfg)
      const analisi = (pacchetto.analisi ?? []).map((an) => {
        const righe = an.righe.map((rg) => (rg.codice
          ? { codice: rg.codice, ...cerca(rg) }
          : rg.preventivi?.length
            ? { descrizione: rg.descrizione, esito: `da ${rg.preventivi.length} preventiv${rg.preventivi.length === 1 ? 'o' : 'i'}: da verificare col documento`, prezzo: rg.prezzo ?? Math.min(...rg.preventivi.map((x) => x.prezzo)) }
            : { descrizione: rg.descrizione, esito: rg.prezzo == null ? 'senza codice né prezzo: da completare' : `prezzo da verificare${rg.fonte ? ` (${rg.fonte})` : ' — manca la fonte'}`, prezzo: rg.prezzo ?? null }))
        const { prezzo, daVerificare } = analisiDaProposta(l, r?.id ?? null, an)
        return { id: an.id, descrizione: an.descrizione, um: an.um, prezzoUnitario: prezzo, righeDaVerificare: daVerificare.length, righe }
      })
      const voci = pacchetto.voci.map((v, i) => {
        const base = v.analisi ? { analisi: v.analisi, esito: 'nuovo prezzo dall\'analisi' } : v.codice ? { codice: v.codice, ...cerca(v) } : { proposta: v.descrizione, esito: 'nuovo prezzo da completare (senza prezzo)' }
        if (r) controllaRichiami(r, v.misure ?? [])
        const mancanti = misureTavolaMancanti(l, v)
        return {
          ...base, quantita: quantitaProposta(v, l), ...(r ? { posto: postoProposta(r, v, fonteProposta(l, r.id, v)) } : {}),
          ...(dalModello.detto[i] ? { dalModello: dalModello.detto[i] } : {}),
          ...(v.tavole?.length ? { misureDaTavole: v.tavole.length - mancanti.length } : {}),
          ...(mancanti.length ? { avviso: `misure non trovate sulle tavole (o pagina senza scala): ${mancanti.map((m) => `${m.tavola} · ${m.misura}`).join(', ')}` } : {}),
        }
      })
      const importi = effetto(ap, pacchetto, cfg, a)
      const sost = invia(cfg, ap, senzaTrovate(pacchetto), daSostituire(a, cfg, ap))
      return {
        id: pacchetto.id, ...sost, inviate: { voci: pacchetto.voci.length, analisi: (pacchetto.analisi ?? []).length, testi: (pacchetto.testi ?? []).length, campi: (pacchetto.campi ?? []).length, qe: (pacchetto.qe ?? []).length },
        ...(pacchetto.campi?.length ? { campi: pacchetto.campi.map((c) => ({ campo: c.campo, valore: c.valore, adesso: valoreCampo(l, c.campo) })) } : {}),
        revisione: r ? sigla(r.numero) : null, lavoro: ap.nome || ap.percorso,
        messaggio: 'Le proposte sono in Quadra, da rivedere: l\'utente le accetta, le corregge o le scarta.',
        voci: conImporti(voci, pacchetto.voci, importi), ...(analisi.length ? { analisi } : {}), ...importi.totali,
      }
    },
  },
  {
    nome: 'esito_proposte',
    descrizione: 'CHE FINE HANNO FATTO i pacchetti di proposte mandati per il lavoro aperto: «in attesa», «accettata», «accettata in parte» (quali righe sì, quali no, quali aspettano), «scartata», «ritirata», con la data di invio e della decisione. Se l\'utente ha corretto un valore prima di accettare, «valoreFinale» è quello entrato nel lavoro. Leggilo prima di proporre di nuovo: quello che è stato scartato non si ripropone uguale. Gli id sono quelli di proponi_* e ritira_proposta.',
    schema: { type: 'object', properties: { id: { type: 'string', description: 'Solo questo pacchetto («ia-…»); se manca, gli ultimi 50' } } },
    run(a, cfg) {
      const ap = lavoroAperto(cfg), id = typeof a['id'] === 'string' ? a['id'].trim() : ''
      const esiti = esitiProposte(ap, cfg).filter((x) => !id || x.id === id)
      if (id && !esiti.length) throw new Error(`Del pacchetto «${id}» in questo lavoro non c'è traccia: l'id è di un altro lavoro, o è stato deciso prima che Quadra tenesse gli esiti`)
      return esiti.slice(0, 50)
    },
  },
  {
    nome: 'ritira_proposta',
    propone: true,
    descrizione: 'Ritira un pacchetto di proposte che hai mandato TU e che l\'utente non ha ancora rivisto: per correggerlo non serve ritirarlo, basta mandarne uno nuovo con «sostituisce». L\'id lo dà la risposta degli strumenti proponi_*, o parte_lavoro «proposte». Quello che l\'utente ha già accettato resta nel lavoro.',
    schema: { type: 'object', properties: { id: { type: 'string', description: 'L\'id del pacchetto («ia-…»)' } }, required: ['id'] },
    run(a, cfg) {
      const id = testo(a['id'], 'id')
      if (!/^[\w.-]{1,100}$/.test(id)) throw new Error('Id non valido')
      const ap = lavoroAperto(cfg), da = cfg.cliente || 'Assistente IA'
      const inDocumenti = (ap.documenti as { proposte?: { id?: string; da?: string }[] } | undefined)?.proposte
      const pl = (ap.lavoro.proposte ?? []).find((p) => p.id === id), pd = Array.isArray(inDocumenti) ? inDocumenti.find((p) => p.id === id) : undefined
      if ((pl && pl.da !== da) || (pd && pd.da !== da)) throw new Error('La proposta è di un altro assistente: non la puoi ritirare')
      if (!pl && !pd) togliAllegatiDi(cfg.dati!, id)
      const esito = ritiraProposte(cfg.dati!, { posto: ap.posto, percorso: ap.percorso }, id, da, { lavoro: !!pl, documenti: !!pd })
      return { id, messaggio: esito === 'chiesto' ? 'Quadra toglie le proposte del pacchetto ancora da rivedere; quello che l\'utente ha già accettato resta.' : 'Ritirata prima che Quadra la prendesse: l\'utente non l\'ha vista.' }
    },
  },
  {
    nome: 'leggi_sal',
    descrizione: 'Il libretto di un SAL (quello indicato o il SAL in bozza del lavoro aperto, o di un file): per ogni voce del contratto la quantità di contratto, l\'eseguito a tutto il SAL precedente e a tutto questo; per le voci a corpo la quota. Anche consegna, sospensioni e proroghe. Prima di proporre misure con proponi_cantiere.',
    schema: { type: 'object', properties: { file: P_FILE, avanzamento: { type: 'string', description: 'Id dell\'avanzamento (parte_lavoro «avanzamenti») o il numero del SAL; se manca, il SAL in bozza' } } },
    run(a, cfg) { return librettoSal(lavoroDa(a, cfg), typeof a['avanzamento'] === 'string' && a['avanzamento'].trim() ? a['avanzamento'].trim() : undefined) },
  },
  {
    nome: 'leggi_atti',
    descrizione: 'Gli atti del lavoro aperto (o di un file) che hanno un documento in Documenti: sospensioni, proroghe, ordini di servizio, accertamenti, relazioni al RUP, perizie; per ognuno «manca» dice cosa serve perché il documento esca completo. Si completano con proponi_cantiere «completa».',
    schema: { type: 'object', properties: { file: P_FILE } },
    run(a, cfg) { return attiDelLavoro(lavoroDa(a, cfg)) },
  },
  {
    nome: 'leggi_crono',
    descrizione: 'Il cronoprogramma del lavoro aperto (o di un file), calcolato da Quadra: impostazioni, totali (durata, uomini-giorno, notifica preliminare) e le fasi con id, importo, manodopera, squadra, durata calcolata e adottata, date e precedenze. Prima di proporre con proponi_progetto.',
    schema: { type: 'object', properties: { file: P_FILE } },
    run(a, cfg) { return cronoDelLavoro(lavoroDa(a, cfg)) },
  },
  {
    nome: 'proponi_progetto',
    propone: true,
    descrizione: [
      'Propone a Quadra correzioni all\'ELENCO PREZZI, alle ANALISI che ci sono e al CRONOPROGRAMMA, da accettare.',
      '«articoli»: articoli che l\'elenco della revisione aperta ha già (il codice da voci_computo o parte_lavoro «elenco_prezzi»): il prezzo di un nuovo prezzo rimasto senza, o il prezzo da un\'analisi del lavoro («analisi»: il suo codice), descrizione breve o estesa, unità, oneri della sicurezza, soggetto o no al ribasso, incidenza della manodopera. Un articolo del prezzario non cambia prezzo: si fa un nuovo prezzo; in perizia il prezzo di contratto non cambia. Il cambio vale per tutte le voci che usano l\'articolo e resta nello storico. Con «togli» un articolo che nessuna voce usa (controlla_lavoro li segnala) esce dall\'elenco.',
      '«analisi»: modifiche ad analisi che il lavoro ha già: righe, descrizione, percentuali. L\'utente vede il confronto prima e dopo. Le revisioni chiuse tengono la composizione che avevano; in quella aperta il prezzo dell\'articolo cambia quando l\'analisi si riapplica: per farlo nello stesso pacchetto proponi anche «articoli» con «analisi».',
      '«crono»: «impostazioni» (inizio dei lavori, sabato, ore al giorno, squadra tipo, giorni sfavorevoli, chiusure del cantiere) o «fase» (una di leggi_crono con «fase»: durata in giorni lavorativi, squadra, incidenza della manodopera, impresa, «dopo» quale fase, sfasamento; o una nuova senza «fase», con titolo e durata: allestimento, collaudi). Le durate che Quadra calcola dalla manodopera restano, se non ne proponi una.',
    ].join(' '),
    schema: { type: 'object', properties: {
      titolo: { type: 'string' }, fonti: { type: 'string' },
      revisione: { ...P_REV, description: 'Per gli articoli: la revisione aperta (sigla o id). Se manca, l\'ultima aperta' },
      sostituisce: P_SOSTITUISCE,
      articoli: { type: 'array', items: { type: 'object', properties: {
        articolo: { type: 'string', description: 'Il codice dell\'articolo nella revisione' },
        prezzo: { type: 'number' }, analisi: { type: 'string', description: 'Il codice di un\'analisi del lavoro che fa il prezzo' },
        descrizione: { type: 'string' }, estesa: { type: 'string' }, um: { type: 'string' },
        sicurezza: { type: 'boolean' }, soggettoRibasso: { type: 'boolean' }, incMdo: { type: 'number', description: 'Incidenza della manodopera, %' },
        togli: { type: 'boolean', description: 'Togli l\'articolo dall\'elenco (da solo, e solo se nessuna voce lo usa)' },
        nota: { type: 'string', description: 'Perché (resta nello storico del prezzo)' },
      }, required: ['articolo'] } },
      analisi: { type: 'array', description: 'Modifiche ad analisi prezzi che il lavoro ha già', items: { type: 'object', properties: {
        analisi: { type: 'string', description: 'Il codice dell\'analisi (parte_lavoro «analisi»)' },
        descrizione: { type: 'string' }, estesa: { type: 'string' }, um: { type: 'string' }, quantitaRiferimento: { type: 'number' },
        oneriAccessoriPct: { type: 'number' }, speseGeneraliPct: { type: 'number' }, utileImpresaPct: { type: 'number' },
        righe: { type: 'array', description: 'L\'elenco COMPLETO delle righe come devono diventare: una riga che resta si indica con «riga» (il suo numero di adesso, da 1), più quel che cambia; una nuova con codice o descrizione; una che non metti viene tolta. Senza «righe» restano quelle di adesso', items: { type: 'object', properties: {
          riga: { type: 'number', description: 'Il numero della riga di adesso (da 1)' },
          tipo: { type: 'string', enum: ['manodopera', 'materiale', 'nolo', 'varie'] }, codice: { type: 'string', description: 'Codice del prezzario o dell\'elenco: il prezzo lo prende Quadra' }, prezzario: { type: 'string' },
          descrizione: { type: 'string' }, um: { type: 'string' }, quantita: { type: 'number' },
          prezzo: { type: 'number', description: 'Solo senza codice: il prezzo letto dalla fonte, da verificare' }, fonte: { type: 'string' }, incMdo: { type: 'number', description: 'Manodopera compresa nel prezzo della riga, %' },
        } } },
        nota: { type: 'string', description: 'Perché' },
      }, required: ['analisi'] } },
      crono: { type: 'array', items: { type: 'object', properties: {
        id: { type: 'string', description: 'Un id tuo: un\'altra fase del pacchetto lo usa in «dopo»' },
        tipo: { type: 'string', enum: ['impostazioni', 'fase'] },
        inizio: { type: 'string', description: 'gg/mm/aaaa' }, sabato: { type: 'boolean' }, oreGiorno: { type: 'number' }, squadraTipo: { type: 'number' }, giorniSfavorevoli: { type: 'number' },
        chiusure: { type: 'array', items: { type: 'object', properties: { data: { type: 'string' }, descrizione: { type: 'string' } }, required: ['data'] } },
        fase: { type: 'string', description: 'L\'id della fase (leggi_crono); senza, una fase nuova' },
        titolo: { type: 'string' }, impresa: { type: 'string' }, squadra: { type: 'number' }, incidenza: { type: 'number' },
        durata: { type: 'number', description: 'Giorni lavorativi' }, dopo: { type: 'string', description: 'La fase che la precede (id, titolo o id di una fase nuova del pacchetto); \'\' = dall\'inizio' },
        sfasamento: { type: 'number', description: 'Giorni lavorativi rispetto alla fine della precedente (anche negativi: si sovrappongono)' },
        nota: { type: 'string' },
      }, required: ['tipo'] } },
    } },
    run(a, cfg) {
      const ap = lavoroAperto(cfg)
      const l = ap.lavoro
      const quale = typeof a['revisione'] === 'string' && a['revisione'].trim() ? scegliRevisione(l, a['revisione']) : null
      const id = `ia-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      const pacchetto: PacchettoProposte = leggiPacchetto({ id, ts: Date.now(), da: cfg.cliente || 'Assistente IA', ...(quale ? { revisione: quale.id } : {}), titolo: a['titolo'], fonti: a['fonti'], voci: [], articoli: a['articoli'], analisiModifiche: a['analisi'], crono: a['crono'] })
      if (!contaProgetto(pacchetto)) throw new Error('Non proponi niente: articoli, analisi o crono')
      const rm = revisioneDelleModifiche(l, pacchetto)
      for (const m of pacchetto.analisiModifiche ?? []) {
        for (const x of m.righe ?? []) if (x.codice) cercaCodice(l, rm, x, cfg)
        const an = trovaAnalisi(l, m.analisi); if (an) m.impronta = improntaRighe(an)
      }
      const errori = erroriProgetto(l, pacchetto)
      if (errori.length) throw new Error(`Non si possono applicare, nel lavoro com'è adesso:\n- ${errori.join('\n- ')}`)
      const rev = rm?.id ?? null
      const confronti = (pacchetto.analisiModifiche ?? []).map((m) => confrontaAnalisi(l, rev, m))
      const importi = effetto(ap, pacchetto, cfg, a)
      const sost = invia(cfg, ap, senzaTrovate(pacchetto), daSostituire(a, cfg, ap))
      return {
        id: pacchetto.id, ...sost, inviate: { articoli: pacchetto.articoli?.length ?? 0, crono: pacchetto.crono?.length ?? 0, ...(confronti.length ? { analisi: confronti.length } : {}) }, lavoro: ap.nome || ap.percorso,
        ...(pacchetto.articoli?.length ? { articoli: conImporti(pacchetto.articoli.map((x) => descriviArticolo(l, rev, x)), pacchetto.articoli, importi) } : {}),
        ...(confronti.length ? { analisi: confronti.map((c) => ({ analisi: c.analisi, prezzoPrima: c.prezzoPrima, prezzoDopo: c.prezzoDopo, righeCambiate: c.righe.filter((x) => x.cosa !== 'uguale').length, avvisi: c.avvisi })) } : {}),
        ...(pacchetto.crono?.length ? { crono: pacchetto.crono.map((x) => descriviCrono(l, x, pacchetto.crono)) } : {}),
        ...importi.totali,
        messaggio: 'Le proposte sono in Quadra, da rivedere: articoli e analisi sopra il computo, il cronoprogramma nella sua pagina.',
      }
    },
  },
  {
    nome: 'leggi_registri',
    descrizione: 'I registri di cantiere del lavoro aperto (o di un file): il giornale dei lavori (gli ultimi giorni, o fra due date), le liste in economia col loro valore, le riserve con esplicitazione e controdeduzioni. Prima di proporre giorni, liste o controdeduzioni con proponi_cantiere.',
    schema: { type: 'object', properties: {
      file: P_FILE, dal: { type: 'string', description: 'gg/mm/aaaa' }, al: { type: 'string', description: 'gg/mm/aaaa' },
      giorni: { type: 'number', description: 'Senza date: quanti degli ultimi giorni del giornale (predefinito 30)' },
    } },
    run(a, cfg) { return registriLavoro(lavoroDa(a, cfg), { ...(typeof a['dal'] === 'string' ? { dal: a['dal'] } : {}), ...(typeof a['al'] === 'string' ? { al: a['al'] } : {}), giorni: numero(a['giorni'], 30) }) },
  },
  {
    nome: 'proponi_cantiere',
    propone: true,
    descrizione: [
      'Propone a Quadra cose di CANTIERE e di contabilità, da accettare: niente si scrive da solo.',
      '«modifiche»: voci che il computo ha già (l\'id da voci_computo), con la quantità o le misure nuove (scritte o dalle tavole), o singole righe di misura corrette («righe»: le altre restano identiche, formule comprese), la categoria, un altro ARTICOLO («codice» di un prezzario o dell\'elenco, o «analisi» del lavoro: la voce resta al suo posto, con misure e categoria; solo in un computo), o da togliere; vanno alla revisione aperta (in una perizia una voce già contabilizzata non si toglie: se ne cambia la quantità).',
      '«misureSal»: l\'eseguito di una voce nel SAL in bozza (leggi_sal), A TUTTO IL SAL, cioè compreso quello dei SAL precedenti: quantità, misure (dal giornale, dalle misure prese in cantiere, dalle tavole) o, per le voci a corpo, la quota in %.',
      '«atti»: ordini di servizio, verbali di accertamento, relazioni del RUP, sospensioni (motivo, stato dei lavori, cautele; parziale con le lavorazioni sospese), riprese (chiudono la sospensione in corso), proroghe (giorni, motivo, atto che la concede). Nei lavori privati solo ordini e accertamenti.',
      '«giornale»: giorni del giornale dei lavori (meteo, lavorazioni, manodopera, mezzi, note) dagli appunti, dalle foto, dai rapportini; un giorno che c\'è già si completa.',
      '«economie»: liste settimanali in economia (operai con qualifica e ore, mezzi con ore, provviste con quantità; tariffe e prezzi dei rapportini o dell\'elenco), per un SAL non ancora emesso.',
      '«completa»: quello che manca a un atto che c\'è già, perché il suo documento (il verbale, l\'ordine, la relazione di perizia) esca completo: di una sospensione (con la data del verbale) la causa, se parziale e le lavorazioni sospese, lo stato dei lavori, le cautele; di una proroga (con la sua data) il motivo e l\'atto che la concede; di un ordine, accertamento o relazione al RUP (tipoAtto e numero) data, oggetto e testo; di una perizia (la sigla, «rev.02») la motivazione della variante e l\'atto di approvazione. Si vede com\'è adesso e com\'è proposto.',
      '«riserve»: senza numero l\'iscrizione di una riserva nuova dell\'esecutore (oggetto, data, importo, atto); col numero quel che si aggiunge a una che c\'è: l\'esplicitazione dell\'esecutore o le CONTRODEDUZIONI del direttore dei lavori (che scrivi tu, motivate, per l\'utente). Nei lavori privati niente riserve.',
      'Quadra controlla subito che ognuna si possa applicare (revisione aperta, SAL in bozza, una sospensione alla volta…) e dice quali no e perché.',
    ].join(' '),
    schema: { type: 'object', properties: {
      titolo: { type: 'string', description: 'Di che si tratta, in una riga (es. «Misure del SAL 2 dal giornale dei lavori»)' },
      sostituisce: P_SOSTITUISCE,
      fonti: { type: 'string', description: 'Da che cosa nasce: il giornale, le foto, il verbale, la nota del RUP (nomi dei file)' },
      revisione: { ...P_REV, description: 'Per le modifiche: la revisione aperta (sigla o id). Se manca, l\'ultima aperta' },
      modifiche: { type: 'array', items: { type: 'object', properties: {
        voce: { type: 'string', description: 'L\'id della voce (voci_computo)' },
        quantita: { type: 'number', description: 'La quantità nuova, se non dai misure (sostituisce le misure che c\'erano)' },
        misure: { type: 'array', description: 'Le righe di misura nuove: sostituiscono TUTTE quelle di adesso, formule comprese. Per correggerne una sola usa «righe»', items: P_RIGA_MISURA },
        righe: { type: 'array', description: 'Singole righe di misura da CORREGGERE: il numero e solo quel che cambia; il resto della riga e le altre righe restano identici, formule e richiami compresi. null svuota un campo', items: { type: 'object', properties: {
          riga: { type: 'number', description: 'Il numero della riga nella voce, da 1, nell\'ordine di voci_computo' }, descrizione: { type: 'string' },
          n: { ...P_FATTORE, type: ['number', 'string', 'null'] }, l1: { ...P_FATTORE, type: ['number', 'string', 'null'] }, l2: { ...P_FATTORE, type: ['number', 'string', 'null'] }, h: { ...P_FATTORE, type: ['number', 'string', 'null'] },
          vediVoce: { type: ['string', 'null'], description: 'L\'id della voce da richiamare; null toglie il richiamo' },
        }, required: ['riga'] } },
        tavole: { type: 'array', description: 'Misure dalle tavole (tavole_lavoro)', items: { type: 'object', properties: { tavola: { type: 'string' }, misura: { type: 'string' }, k: { type: 'number' }, nota: { type: 'string' } }, required: ['tavola', 'misura'] } },
        categoria: { type: 'string', description: 'La categoria nuova («Super · Categoria · Sub»)' },
        codice: { type: 'string', description: 'L\'articolo nuovo della voce: il codice, dell\'elenco prezzi o di un prezzario' }, prezzario: { type: 'string', description: 'Lo slug del prezzario del codice' },
        analisi: { type: 'string', description: 'Al posto del codice: un\'analisi del lavoro (il suo codice)' },
        togli: { type: 'boolean', description: 'Togli la voce dal computo' },
        nota: { type: 'string', description: 'Perché' },
      }, required: ['voce'] } },
      misureSal: { type: 'array', items: { type: 'object', properties: {
        avanzamento: { type: 'string', description: 'L\'id del SAL in bozza (leggi_sal)' },
        voce: { type: 'string', description: 'L\'id della voce del contratto (leggi_sal)' },
        quantita: { type: 'number', description: 'L\'eseguito a tutto il SAL, se non dai misure' },
        misure: { type: 'array', description: 'Le righe del libretto, a tutto il SAL: sostituiscono quelle di adesso', items: { type: 'object', properties: { descrizione: { type: 'string' }, n: P_FATTORE, l1: P_FATTORE, l2: P_FATTORE, h: P_FATTORE } } },
        tavole: { type: 'array', items: { type: 'object', properties: { tavola: { type: 'string' }, misura: { type: 'string' }, k: { type: 'number' }, nota: { type: 'string' } }, required: ['tavola', 'misura'] } },
        quotaPct: { type: 'number', description: 'Solo per una voce a corpo: la quota eseguita a tutto il SAL, in %' },
        nota: { type: 'string', description: 'Da dove viene (il giornale del giorno, la misura presa in contraddittorio)' },
      }, required: ['avanzamento', 'voce'] } },
      atti: { type: 'array', items: { type: 'object', properties: {
        tipo: { type: 'string', enum: ['ordine', 'accertamento', 'relazioneRup', 'sospensione', 'ripresa', 'proroga'] },
        data: { type: 'string', description: 'gg/mm/aaaa' },
        oggetto: { type: 'string' }, testo: { type: 'string', description: 'Il testo dell\'atto (ordine, accertamento, relazione): paragrafi separati da una riga vuota' },
        motivo: { type: 'string', description: 'Sospensione e proroga: il perché (art. 121 del Codice)' },
        giorni: { type: 'number', description: 'Proroga: i giorni' }, atto: { type: 'string', description: 'Proroga: l\'atto che la concede («nota del RUP prot. 1234»)' },
        dataIstanza: { type: 'string', description: 'Proroga: la data dell\'istanza dell\'impresa' }, giorniRichiesti: { type: 'number', description: 'Proroga: i giorni chiesti dall\'impresa' },
        parziale: { type: 'boolean' }, lavorazioniSospese: { type: 'string' }, statoLavori: { type: 'string', description: 'Sospensione: lo stato dei lavori' }, cautele: { type: 'string', description: 'Sospensione: le cautele adottate' },
        nota: { type: 'string' },
      }, required: ['tipo', 'data'] } },
      completa: { type: 'array', items: { type: 'object', properties: {
        atto: { type: 'string', enum: ['sospensione', 'proroga', 'atto', 'perizia'] },
        data: { type: 'string', description: 'Sospensione: la data del verbale («dal»); proroga: la sua data' },
        tipoAtto: { type: 'string', enum: ['ordine', 'accertamento', 'relazioneRup'] }, numero: { type: 'number', description: 'Il numero dell\'ordine, dell\'accertamento o della relazione' },
        revisione: { type: 'string', description: 'Perizia: la sigla («rev.02») o l\'id' },
        motivo: { type: 'string' }, parziale: { type: 'boolean' }, lavorazioniSospese: { type: 'string' }, statoLavori: { type: 'string' }, cautele: { type: 'string' },
        concessaCon: { type: 'string', description: 'Proroga: l\'atto che la concede' },
        dataIstanza: { type: 'string', description: 'Proroga: la data dell\'istanza dell\'impresa' }, giorniRichiesti: { type: 'number', description: 'Proroga: i giorni chiesti dall\'impresa' },
        casoArt120: { type: 'string', enum: CASI_VARIANTE.map((c) => c.id), description: `Perizia: il caso dell'art. 120 in cui rientra. ${CASI_VARIANTE.map((c) => `${c.id} = ${c.perche}`).join('; ')}` },
        nuovaData: { type: 'string', description: 'Atto: la data giusta, gg/mm/aaaa' }, oggetto: { type: 'string' }, testo: { type: 'string', description: 'Paragrafi separati da una riga vuota' },
        motivazione: { type: 'string', description: 'Perizia: la motivazione della variante (art. 120 del Codice), che la relazione di perizia riporta' },
        attoApprovazione: { type: 'string', description: 'Perizia: «determinazione n. … del …»' },
        nota: { type: 'string' },
      }, required: ['atto'] } },
      giornale: { type: 'array', items: { type: 'object', properties: {
        data: { type: 'string', description: 'gg/mm/aaaa' }, meteo: { type: 'string' }, lavorazioni: { type: 'string', description: 'Le lavorazioni eseguite' },
        manodopera: { type: 'string', description: 'es. «2 operai, 1 capo squadra»' }, mezzi: { type: 'string' }, note: { type: 'string', description: 'Note, ordini, visite' },
        nota: { type: 'string', description: 'Da dove viene (l\'appunto, la foto)' },
      }, required: ['data'] } },
      economie: { type: 'array', items: { type: 'object', properties: {
        data: { type: 'string', description: 'La settimana, gg/mm/aaaa' }, salNumero: { type: 'number', description: 'Il SAL in cui entra' }, ordineRef: { type: 'string', description: 'L\'ordine di servizio che la dispone' },
        operai: { type: 'array', items: { type: 'object', properties: { qualifica: { type: 'string' }, nominativo: { type: 'string' }, ore: { type: 'number' }, tariffaOraria: { type: 'number' }, lavorazione: { type: 'string' } } } },
        mezzi: { type: 'array', items: { type: 'object', properties: { descrizione: { type: 'string' }, ore: { type: 'number' }, tariffaOraria: { type: 'number' } }, required: ['descrizione'] } },
        provviste: { type: 'array', items: { type: 'object', properties: { descrizione: { type: 'string' }, um: { type: 'string' }, quantita: { type: 'number' }, prezzoUnitario: { type: 'number' } }, required: ['descrizione'] } },
        note: { type: 'string' }, nota: { type: 'string', description: 'Da dove viene (il rapportino, la bolla)' },
      }, required: ['data'] } },
      riserve: { type: 'array', items: { type: 'object', properties: {
        numero: { type: 'number', description: 'Il numero di una riserva che c\'è (leggi_registri); senza, una riserva nuova' },
        oggetto: { type: 'string' }, data: { type: 'string', description: 'Data d\'iscrizione, gg/mm/aaaa' }, salNumero: { type: 'number' }, importo: { type: 'number' },
        attoIscrizione: { type: 'string', description: 'L\'atto firmato con riserva (registro di contabilità del SAL n. …)' },
        dataEsplicitazione: { type: 'string' }, esplicitazione: { type: 'string', description: 'Le ragioni e le cifre dell\'esecutore' },
        controdeduzioni: { type: 'string', description: 'Le controdeduzioni motivate del direttore dei lavori' },
        nota: { type: 'string' },
      } } },
    } },
    run(a, cfg) {
      const ap = lavoroAperto(cfg)
      const l = ap.lavoro
      const quale = typeof a['revisione'] === 'string' && a['revisione'].trim() ? scegliRevisione(l, a['revisione']) : null
      const id = `ia-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      const pacchetto: PacchettoProposte = leggiPacchetto({ id, ts: Date.now(), da: cfg.cliente || 'Assistente IA', ...(quale ? { revisione: quale.id } : {}), titolo: a['titolo'], fonti: a['fonti'], voci: [], modifiche: a['modifiche'], misureSal: a['misureSal'], atti: a['atti'], completa: a['completa'], giornale: a['giornale'], economie: a['economie'], riserve: a['riserve'] })
      if (!contaCantiere(pacchetto)) throw new Error('Non proponi niente: modifiche, misureSal, atti, completa, giornale, economie o riserve')
      const revM = revisioneDelleModifiche(l, pacchetto)
      for (const m of pacchetto.modifiche ?? []) {
        delete m.impronta
        const v = revM?.voci.find((x) => x.id === m.voce); if (v) m.impronta = improntaMisure(v)
        if (m.codice) cercaCodice(l, revM, m, cfg)
      }
      // gli atti si controllano in ordine di data, uno dopo l'altro: la ripresa dopo la sua sospensione;
      // le aggiunte a una riserva dopo le riserve nuove dello stesso pacchetto
      const nuove = (pacchetto.riserve ?? []).filter((r) => r.numero == null)
      const errori = erroriCantiere(l, { ...pacchetto, atti: [], completa: [], riserve: nuove })
      let conNuove = l
      for (const r of nuove) { try { conNuove = applicaRiserva(conNuove, r) } catch { /* già detto */ } }
      for (const r of (pacchetto.riserve ?? []).filter((x) => x.numero != null)) { const e = erroreRiserva(conNuove, r); if (e) errori.push(`riserva n. ${r.numero}: ${e}`) }
      let x = l
      for (const at of [...(pacchetto.atti ?? [])].sort((u, v) => giorno(u.data) - giorno(v.data))) {
        const e = erroreAtto(x, at)
        if (e) errori.push(`atto (${at.tipo} del ${at.data}): ${e}`); else x = applicaAtto(x, at)
      }
      // i completamenti dopo gli atti nuovi: si può completare una sospensione proposta qui
      for (const [i, k] of (pacchetto.completa ?? []).entries()) { const e = erroreCompleta(x, k); if (e) errori.push(`completamento ${i + 1} (${k.atto}): ${e}`) }
      if (errori.length) throw new Error(`Non si possono applicare, nel lavoro com'è adesso:\n- ${errori.join('\n- ')}`)
      const rev = revisioneDelleModifiche(l, pacchetto)?.id ?? null
      const rr = l.revisioni.find((y) => y.id === rev), numeri = rr && numeriVoci(rr, 'categorie')
      const modifiche = (pacchetto.modifiche ?? []).map((m) => ({ ...(numeri?.has(m.voce) ? { numero: numeri.get(m.voce)! } : {}), ...descriviModifica(l, rev, m) }))
      const importi = effetto(ap, pacchetto, cfg, a)
      const sost = invia(cfg, ap, senzaTrovate(pacchetto), daSostituire(a, cfg, ap))
      return {
        id: pacchetto.id, ...sost, inviate: { modifiche: pacchetto.modifiche?.length ?? 0, misureSal: pacchetto.misureSal?.length ?? 0, atti: pacchetto.atti?.length ?? 0, completa: pacchetto.completa?.length ?? 0, giornale: pacchetto.giornale?.length ?? 0, economie: pacchetto.economie?.length ?? 0, riserve: pacchetto.riserve?.length ?? 0 },
        ...(pacchetto.giornale?.length ? { giornale: pacchetto.giornale.map((g) => descriviGiorno(l, g)) } : {}),
        ...(pacchetto.economie?.length ? { economie: pacchetto.economie.map(descriviLista) } : {}),
        ...(pacchetto.riserve?.length ? { riserve: pacchetto.riserve.map(descriviRiserva) } : {}),
        lavoro: ap.nome || ap.percorso,
        ...(modifiche.length ? { modifiche: conImporti(modifiche, pacchetto.modifiche!, importi) } : {}),
        ...(pacchetto.misureSal?.length ? { misureSal: pacchetto.misureSal.map((m) => descriviMisuraSal(l, m)) } : {}),
        ...(pacchetto.atti?.length ? { atti: pacchetto.atti.map(descriviAtto) } : {}),
        ...(pacchetto.completa?.length ? { completa: pacchetto.completa.map((k) => descriviCompleta(x, k)) } : {}),
        ...importi.totali,
        messaggio: 'Le proposte sono in Quadra, da rivedere: le modifiche sopra il computo, le misure sopra il SAL, gli atti e i completamenti in Contabilità, giorni, liste e riserve nelle loro pagine di cantiere.',
      }
    },
  },
]

const giorno = (d: string): number => { const [g, m, y] = d.split('/').map(Number); return Date.UTC(y!, m! - 1, g!) }

/** Tutti gli strumenti del server: quelli di base e, nella completa, quelli di Documenti. */
export const STRUMENTI: StrumentoMcp[] = [...STRUMENTI_BASE, ...STRUMENTI_DOCUMENTI]
