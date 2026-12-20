/**
 * Gli STRUMENTI del server MCP di Quadra.
 *
 * Prezzari (quelli impacchettati, col motore di ricerca del computo), il lavoro
 * aperto in Quadra o un .quadra salvato, i suoi computi e le sue tavole misurate.
 * Nessuno strumento scrive nel lavoro: proponi_voci manda a Quadra un pacchetto
 * (voci, analisi prezzi, testi per i documenti) che l'utente rivede e accetta.
 * Gli strumenti di Documenti arrivano dal ponte strumenti-documenti.ts.
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type { PackedPrezzario, PriceRow, PrezzarioMeta } from '../../src/tools/computo/engine/types'
import { cercaSimili } from '../../src/shared/prezzari/cerca-simile'
import { unpackPrezzario } from '../../src/shared/prezzari/pack'
import { parseProgettoQuadra } from '../../src/shared/progetto-quadra'
import { sigla, type Lavoro } from '../../src/shared/lavoro/modello'
import { valoreCampo } from '../../src/shared/lavoro/campi-lavoro'
import { contaProgetto, descriviArticolo, descriviCrono, erroriProgetto } from '../../src/shared/lavoro/proposte-progetto'
import { applicaAtto, applicaRiserva, descriviCompleta, erroreCompleta, descriviGiorno, descriviLista, descriviRiserva, erroreRiserva, contaCantiere, descriviAtto, descriviMisuraSal, descriviModifica, erroreAtto, erroriCantiere, revisioneDelleModifiche } from '../../src/shared/lavoro/proposte-cantiere'
import { analisiDaProposta, leggiPacchetto, misureTavolaMancanti, quantitaProposta, type PacchettoProposte, type RigaPerProposta } from '../../src/shared/lavoro/proposte'
import { lavoriAperti, scriviProposte, type LavoroAperto } from './scambio'
import { SEZIONI_LAVORO, campiDelLavoro, cercaInElenco, controlliDelLavoro, cronoDelLavoro, attiDelLavoro, lavoroDelProgetto, librettoSal, paginaVoci, registriLavoro, parteLavoro, riepilogoRevisione, scegliRevisione, sintesiLavoro, tavoleLavoro, voceDiPrezzario } from './lettura'
import { DOCUMENTI_DISPONIBILI, STRUMENTI_DOCUMENTI } from './strumenti-documenti'
import type { ConfigMcp, StrumentoMcp } from './tipi'

// ── prezzari ─────────────────────────────────────────────────────────────────
// Due forme dello stesso pacchetto: `<slug>.json.gz` (dalla pipeline dei dati) e
// `_bundle/<slug>.js` (come li installa l'app: il gzip in base64). Si leggono tutte e due.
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
  return [...slugs].sort()
}

function leggiPacked(slug: string, cfg: ConfigMcp): { file: string; packed: () => PackedPrezzario } {
  if (!/^[\w.-]+$/.test(slug)) throw new Error(`Nome di prezzario non valido: «${slug}»`)
  const gz = fileGz(slug, cfg)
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
const cachePrezzari = new Map<string, { mtime: number; meta: PrezzarioMeta; rows: PriceRow[] }>()
function prezzario(slug: string, cfg: ConfigMcp): { meta: PrezzarioMeta; rows: PriceRow[] } {
  const { file, packed } = leggiPacked(slug, cfg)
  const mtime = statSync(file).mtimeMs
  const c = cachePrezzari.get(file)
  if (c && c.mtime === mtime) return c
  const p = { mtime, ...unpackPrezzario(packed()) }
  cachePrezzari.set(file, p)
  return p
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

/** Il lavoro aperto in Quadra (la finestra usata per ultima), o un errore che dice che cosa fare. */
export function lavoroAperto(cfg: ConfigMcp): LavoroAperto {
  const a = cfg.dati ? lavoriAperti(cfg.dati)[0] : undefined
  if (!a) throw new Error(cfg.dati
    ? 'In Quadra non c\'è un lavoro aperto: chiedi all\'utente di aprirlo (o indica il file .quadra)'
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

const testo = (v: unknown, nome: string): string => {
  const s = Array.isArray(v) ? v.join(' ') : typeof v === 'string' ? v : ''
  if (!s.trim()) throw new Error(`Manca il parametro «${nome}»`)
  return s.trim()
}
const numero = (v: unknown, ripiego: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || ripiego)

const P_FILE = { type: 'string', description: 'Percorso di un file .quadra. Se manca, il lavoro aperto in Quadra' }
const P_REV = { type: 'string', description: 'Revisione: sigla (rev.02), numero o id. Se manca, quella vigente (contratto o perizia approvata) o l\'ultima' }
const P_PREZZARIO = { type: 'string', description: 'Slug del prezzario (vedi elenco_prezzari), es. veneto-2026' }

export const STRUMENTI_BASE: StrumentoMcp[] = [
  {
    nome: 'elenco_prezzari',
    descrizione: 'Elenca i prezzari installati in Quadra (slug, regione, anno, numero di voci).',
    schema: { type: 'object', properties: {} },
    run(_a, cfg) {
      return slugPrezzari(cfg).map((slug) => {
        const m = leggiPacked(slug, cfg).packed().meta
        return { slug, regione: m.regione, anno: m.anno, voci: m.count, categoria: m.categoria ?? 'pubblico' }
      })
    },
  },
  {
    nome: 'cerca_prezzario',
    descrizione: 'Cerca voci in un prezzario installato come fa Quadra: per somiglianza, con parole proprie («cordolo in cls» trova «cordonata in calcestruzzo»); un codice scritto per intero vince. Restituisce codice, descrizione, unità di misura e prezzo ufficiali.',
    schema: { type: 'object', properties: { prezzario: P_PREZZARIO, testo: { type: 'string', description: 'Che cosa cercare, es. «demolizione pavimentazione»' }, limite: { type: 'number', description: 'Numero massimo di voci (predefinito 10, al massimo 50)' } }, required: ['prezzario', 'testo'] },
    run(a, cfg) {
      const { meta, rows } = prezzario(testo(a['prezzario'], 'prezzario'), cfg)
      const trovate = cercaVoci(rows, testo(a['testo'], 'testo'), Math.min(50, Math.max(1, numero(a['limite'], 10))))
      return { prezzario: [meta.regione, meta.anno].filter(Boolean).join(' '), trovate: trovate.length, voci: trovate.map((r) => voceDiPrezzario(r)) }
    },
  },
  {
    nome: 'voce_prezzario',
    descrizione: 'Legge una voce di un prezzario installato dal suo codice: descrizione estesa, capitolo, unità di misura, prezzo, incidenza della manodopera.',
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
    descrizione: 'Elenca i file dei lavori (.quadra) nelle cartelle dei lavori configurate (QUADRA_LAVORI), dal più recente.',
    schema: { type: 'object', properties: {} },
    run(_a, cfg) {
      if (!cfg.lavori.length) throw new Error('Nessuna cartella dei lavori configurata: impostare QUADRA_LAVORI, oppure indicare direttamente il percorso del file .quadra negli altri strumenti')
      return trovaLavori(cfg.lavori)
    },
  },
  {
    nome: 'leggi_lavoro',
    descrizione: 'Legge il lavoro aperto in Quadra (o un file .quadra): dati generali, prezzari di riferimento, revisioni (computi, contratto, perizie) con i loro importi e lo stato (aperta = modificabile), avanzamenti (SAL).',
    schema: { type: 'object', properties: { file: P_FILE } },
    run(a, cfg) {
      if (typeof a['file'] === 'string' && a['file'].trim()) return sintesiLavoro(leggiLavoro(a['file'], cfg))
      const ap = lavoroAperto(cfg)
      return { apertoInQuadra: { nome: ap.nome || null, file: ap.percorso, salvato: !!ap.percorso }, ...sintesiLavoro(ap.lavoro) }
    },
  },
  {
    nome: 'riepilogo_computo',
    descrizione: 'Riepilogo economico di una revisione del lavoro aperto (o di un file): importo dei lavori e degli oneri della sicurezza, totali per categoria, nuovi prezzi e articoli senza prezzo.',
    schema: { type: 'object', properties: { file: P_FILE, revisione: P_REV }, },
    run(a, cfg) { return riepilogoRevisione(scegliRevisione(lavoroDa(a, cfg), a['revisione'] as string | undefined)) },
  },
  {
    nome: 'voci_computo',
    descrizione: 'Le voci di una revisione del lavoro, nell\'ordine del computo: codice, descrizione, unità di misura, quantità, prezzo, importo, categoria. A pagine (da, limite) e filtrabili per categoria.',
    schema: { type: 'object', properties: {
      file: P_FILE, revisione: P_REV,
      categoria: { type: 'string', description: 'Solo le voci la cui categoria inizia così (percorso «Super · Categoria · Sub»)' },
      da: { type: 'number', description: 'Indice della prima voce (predefinito 0)' },
      limite: { type: 'number', description: 'Quante voci (predefinito 100, al massimo 500)' },
    } },
    run(a, cfg) {
      const r = scegliRevisione(lavoroDa(a, cfg), a['revisione'] as string | undefined)
      return paginaVoci(r, { categoria: typeof a['categoria'] === 'string' ? a['categoria'] : undefined, da: numero(a['da'], 0), limite: numero(a['limite'], 100) })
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
    descrizione: 'Le tavole del lavoro aperto in Quadra (Misure da PDF e DXF) con le misure già disegnate sopra: nome, tipo (lunghezza, area, conteggio), valore reale con la scala della pagina, perimetro delle aree, e le voci che le usano. Una voce proposta può prendere le misure da qui (in proponi_voci, «tavole»): la quantità resta legata al disegno e si verifica sulla tavola. Le misure le disegna l\'utente in Quadra; da un\'immagine di una pianta un assistente non misura con precisione.',
    schema: { type: 'object', properties: { file: P_FILE } },
    run(a, cfg) {
      const t = tavoleLavoro(lavoroDa(a, cfg))
      return t.length ? { tavole: t } : { tavole: [], messaggio: 'Il lavoro non ha tavole misurate: in Quadra si aprono da «Misure da PDF e DXF», si dà la scala e si disegnano le misure.' }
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
    descrizione: `Una parte del lavoro, per intero: ${SEZIONI_LAVORO.join(', ')}. Il quadro economico e l'elenco prezzi sono di una revisione (predefinita quella vigente o l'ultima); le analisi con righe, fonti dei prezzi (prezzario, preventivi) e dove sono applicate.`,
    schema: { type: 'object', properties: { file: P_FILE, sezione: { type: 'string', enum: [...SEZIONI_LAVORO] }, revisione: P_REV }, required: ['sezione'] },
    run(a, cfg) { return parteLavoro(lavoroDa(a, cfg), testo(a['sezione'], 'sezione'), typeof a['revisione'] === 'string' ? a['revisione'] : null) },
  },
  {
    nome: 'controlla_lavoro',
    descrizione: 'Il controllo del lavoro, lo stesso della scheda «Controlli» di Quadra: che cosa MANCA (dati per la fase in cui è il lavoro: progetto, contratto, contabilità) e che cosa NON TORNA (date fuori ordine, voci senza prezzo o a quantità zero, analisi da riapplicare o con prezzi da verificare, quadro economico che non torna, testi legati ad articoli spariti). Usalo per guidare l\'utente: spiega, poi proponi i rimedi con proponi_voci.',
    schema: { type: 'object', properties: { file: P_FILE } },
    run(a, cfg) { return controlliDelLavoro(lavoroDa(a, cfg)) },
  },
  {
    nome: 'proponi_voci',
    propone: true,
    descrizione: [
      'Propone a Quadra un PACCHETTO da rivedere: voci del computo, le analisi prezzi che servono e i testi per i documenti, legati fra loro. Non scrive nel lavoro: tutto compare in Quadra sopra il computo e l\'utente lo accetta, corregge o scarta (una voce si porta dietro la sua analisi e i suoi testi).',
      'Voci: il codice trovato con cerca_prezzario o cerca_elenco_prezzi (descrizione, unità e prezzo li prende Quadra), la quantità, le misure o meglio le misure delle tavole (tavole_lavoro), la categoria e il perché.',
      'Lavorazione che nei prezzari non c\'è (un materiale nuovo da una scheda tecnica): proponi un\'ANALISI con righe dal prezzario (manodopera, noli, materiali: codice e quantità; il prezzo lo prende Quadra) e, solo per quel che il prezzario non ha, righe con i «preventivi» che l\'utente ti ha dato (ditta, numero, data, prezzo) o con prezzo e «fonte»: restano da verificare. La voce la usa con «analisi»: l\'id dell\'analisi.',
      'Senza codice e senza analisi una voce diventa un nuovo prezzo senza prezzo, da completare.',
      'Il pacchetto può portare anche DATI DEL LAVORO («campi», da campi_lavoro: es. CUP, impresa, data di consegna, letti da un contratto o da una determina) e SOMME A DISPOSIZIONE del quadro economico («qe»): l\'utente vede il valore di adesso e quello proposto.',
    ].join(' '),
    schema: { type: 'object', properties: {
      titolo: { type: 'string', description: 'Di che si tratta, in una riga (es. «Pavimento in gres del soggiorno»)' },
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
        misure: { type: 'array', description: 'Righe di misura scritte da te: i fattori presenti si moltiplicano. Restano da controllare', items: { type: 'object', properties: {
          descrizione: { type: 'string' }, n: { type: 'number', description: 'parti uguali' }, l1: { type: 'number', description: 'lunghezza' }, l2: { type: 'number', description: 'larghezza' }, h: { type: 'number', description: 'altezza o peso' },
        } } },
        categoria: { type: 'string', description: 'Categoria, come quelle del computo («Super · Categoria · Sub»)' },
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
      const id = `ia-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      const grezzo = { id, ts: Date.now(), da: cfg.cliente || 'Assistente IA', ...(r ? { revisione: r.id } : {}), titolo: a['titolo'], fonti: a['fonti'], voci: a['voci'] ?? [], analisi: a['analisi'], testi: a['testi'], campi: a['campi'], qe: a['qe'] }
      const pacchetto: PacchettoProposte = leggiPacchetto(grezzo)

      // dove si trova ogni codice: lo si dice all'assistente, e il prezzario trovato va nella proposta
      const slugsLavoro = l.prezzari.map((p) => (p.id.startsWith('pkg:') ? p.id.slice(4) : null)).filter((x): x is string => !!x)
      const cerca = (x: { codice?: string; prezzario?: string; trovata?: RigaPerProposta | null }): { esito: string; descrizione?: string; um?: string; prezzo?: number | null } => {
        const c = x.codice!.trim()
        const art = r?.articoli.find((y) => y.codice.trim().toLowerCase() === c.toLowerCase())
        if (art) return { esito: 'nell\'elenco prezzi del lavoro', descrizione: art.descrizione, um: art.um, prezzo: art.prezzo }
        const slugChiesto = x.prezzario?.replace(/^pkg:/, '')
        for (const slug of [...new Set([...(slugChiesto ? [slugChiesto] : []), ...slugsLavoro, ...slugPrezzari(cfg)])]) {
          let righe: PriceRow[]
          try { righe = prezzario(slug, cfg).rows } catch { continue }
          const riga = righe.find((y) => y.codice === c) ?? righe.find((y) => y.codice.toLowerCase() === c.toLowerCase())
          if (riga) {
            x.prezzario = `pkg:${slug}`; x.codice = riga.codice
            x.trovata = { codice: riga.codice, desc_short: riga.desc_short, um: riga.um, prezzo: riga.prezzo }
            return { esito: `nel prezzario ${slug}`, descrizione: riga.desc_short, um: riga.um, prezzo: riga.prezzo }
          }
        }
        return { esito: 'non trovato nei prezzari installati: Quadra lo cercherà nei prezzari del lavoro' }
      }
      const analisi = (pacchetto.analisi ?? []).map((an) => {
        const righe = an.righe.map((rg) => (rg.codice
          ? { codice: rg.codice, ...cerca(rg) }
          : rg.preventivi?.length
            ? { descrizione: rg.descrizione, esito: `da ${rg.preventivi.length} preventiv${rg.preventivi.length === 1 ? 'o' : 'i'}: da verificare col documento`, prezzo: rg.prezzo ?? Math.min(...rg.preventivi.map((x) => x.prezzo)) }
            : { descrizione: rg.descrizione, esito: rg.prezzo == null ? 'senza codice né prezzo: da completare' : `prezzo da verificare${rg.fonte ? ` (${rg.fonte})` : ' — manca la fonte'}`, prezzo: rg.prezzo ?? null }))
        const { prezzo, daVerificare } = analisiDaProposta(l, r?.id ?? null, an)
        return { id: an.id, descrizione: an.descrizione, um: an.um, prezzoUnitario: prezzo, righeDaVerificare: daVerificare.length, righe }
      })
      const voci = pacchetto.voci.map((v) => {
        const base = v.analisi ? { analisi: v.analisi, esito: 'nuovo prezzo dall\'analisi' } : v.codice ? { codice: v.codice, ...cerca(v) } : { proposta: v.descrizione, esito: 'nuovo prezzo da completare (senza prezzo)' }
        const mancanti = misureTavolaMancanti(l, v)
        return {
          ...base, quantita: quantitaProposta(v, l),
          ...(v.tavole?.length ? { misureDaTavole: v.tavole.length - mancanti.length } : {}),
          ...(mancanti.length ? { avviso: `misure non trovate sulle tavole (o pagina senza scala): ${mancanti.map((m) => `${m.tavola} · ${m.misura}`).join(', ')}` } : {}),
        }
      })
      // la riga trovata dal server non va nel file: Quadra la cerca da sé, anche nei prezzari importati
      for (const v of pacchetto.voci) delete v.trovata
      for (const an of pacchetto.analisi ?? []) for (const rg of an.righe) delete rg.trovata
      if (!cfg.dati) throw new Error('Quadra non è collegato (manca QUADRA_DATI)')
      scriviProposte(cfg.dati, { posto: ap.posto, percorso: ap.percorso }, pacchetto)
      return {
        inviate: { voci: pacchetto.voci.length, analisi: (pacchetto.analisi ?? []).length, testi: (pacchetto.testi ?? []).length, campi: (pacchetto.campi ?? []).length, qe: (pacchetto.qe ?? []).length },
        ...(pacchetto.campi?.length ? { campi: pacchetto.campi.map((c) => ({ campo: c.campo, valore: c.valore, adesso: valoreCampo(l, c.campo) })) } : {}),
        revisione: r ? sigla(r.numero) : null, lavoro: ap.nome || ap.percorso,
        messaggio: 'Le proposte sono in Quadra, da rivedere: l\'utente le accetta, le corregge o le scarta.',
        voci, ...(analisi.length ? { analisi } : {}),
      }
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
      'Propone a Quadra correzioni all\'ELENCO PREZZI e al CRONOPROGRAMMA, da accettare.',
      '«articoli»: articoli che l\'elenco della revisione aperta ha già (il codice da voci_computo o parte_lavoro «elenco_prezzi»): il prezzo di un nuovo prezzo rimasto senza, o il prezzo da un\'analisi del lavoro («analisi»: il suo codice), descrizione breve o estesa, unità, oneri della sicurezza, soggetto o no al ribasso, incidenza della manodopera. Un articolo del prezzario non cambia prezzo: si fa un nuovo prezzo; in perizia il prezzo di contratto non cambia. Il cambio vale per tutte le voci che usano l\'articolo e resta nello storico.',
      '«crono»: «impostazioni» (inizio dei lavori, sabato, ore al giorno, squadra tipo, giorni sfavorevoli, chiusure del cantiere) o «fase» (una di leggi_crono con «fase»: durata in giorni lavorativi, squadra, incidenza della manodopera, impresa, «dopo» quale fase, sfasamento; o una nuova senza «fase», con titolo e durata: allestimento, collaudi). Le durate che Quadra calcola dalla manodopera restano, se non ne proponi una.',
    ].join(' '),
    schema: { type: 'object', properties: {
      titolo: { type: 'string' }, fonti: { type: 'string' },
      revisione: { ...P_REV, description: 'Per gli articoli: la revisione aperta (sigla o id). Se manca, l\'ultima aperta' },
      articoli: { type: 'array', items: { type: 'object', properties: {
        articolo: { type: 'string', description: 'Il codice dell\'articolo nella revisione' },
        prezzo: { type: 'number' }, analisi: { type: 'string', description: 'Il codice di un\'analisi del lavoro che fa il prezzo' },
        descrizione: { type: 'string' }, estesa: { type: 'string' }, um: { type: 'string' },
        sicurezza: { type: 'boolean' }, soggettoRibasso: { type: 'boolean' }, incMdo: { type: 'number', description: 'Incidenza della manodopera, %' },
        nota: { type: 'string', description: 'Perché (resta nello storico del prezzo)' },
      }, required: ['articolo'] } },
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
      const pacchetto: PacchettoProposte = leggiPacchetto({ id, ts: Date.now(), da: cfg.cliente || 'Assistente IA', ...(quale ? { revisione: quale.id } : {}), titolo: a['titolo'], fonti: a['fonti'], voci: [], articoli: a['articoli'], crono: a['crono'] })
      if (!contaProgetto(pacchetto)) throw new Error('Non proponi niente: articoli o crono')
      const errori = erroriProgetto(l, pacchetto)
      if (errori.length) throw new Error(`Non si possono applicare, nel lavoro com'è adesso:\n- ${errori.join('\n- ')}`)
      if (!cfg.dati) throw new Error('Quadra non è collegato (manca QUADRA_DATI)')
      scriviProposte(cfg.dati, { posto: ap.posto, percorso: ap.percorso }, pacchetto)
      const rev = revisioneDelleModifiche(l, pacchetto)?.id ?? null
      return {
        inviate: { articoli: pacchetto.articoli?.length ?? 0, crono: pacchetto.crono?.length ?? 0 }, lavoro: ap.nome || ap.percorso,
        ...(pacchetto.articoli?.length ? { articoli: pacchetto.articoli.map((x) => descriviArticolo(l, rev, x)) } : {}),
        ...(pacchetto.crono?.length ? { crono: pacchetto.crono.map((x) => descriviCrono(l, x, pacchetto.crono)) } : {}),
        messaggio: 'Le proposte sono in Quadra, da rivedere: gli articoli sopra il computo, il cronoprogramma nella sua pagina.',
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
      '«modifiche»: voci che il computo ha già (l\'id da voci_computo), con la quantità o le misure nuove (scritte o dalle tavole), la categoria, o da togliere; vanno alla revisione aperta (in una perizia una voce già contabilizzata non si toglie: se ne cambia la quantità).',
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
      fonti: { type: 'string', description: 'Da che cosa nasce: il giornale, le foto, il verbale, la nota del RUP (nomi dei file)' },
      revisione: { ...P_REV, description: 'Per le modifiche: la revisione aperta (sigla o id). Se manca, l\'ultima aperta' },
      modifiche: { type: 'array', items: { type: 'object', properties: {
        voce: { type: 'string', description: 'L\'id della voce (voci_computo)' },
        quantita: { type: 'number', description: 'La quantità nuova, se non dai misure (sostituisce le misure che c\'erano)' },
        misure: { type: 'array', description: 'Le righe di misura nuove: sostituiscono quelle di adesso', items: { type: 'object', properties: { descrizione: { type: 'string' }, n: { type: 'number' }, l1: { type: 'number' }, l2: { type: 'number' }, h: { type: 'number' } } } },
        tavole: { type: 'array', description: 'Misure dalle tavole (tavole_lavoro)', items: { type: 'object', properties: { tavola: { type: 'string' }, misura: { type: 'string' }, k: { type: 'number' }, nota: { type: 'string' } }, required: ['tavola', 'misura'] } },
        categoria: { type: 'string', description: 'La categoria nuova («Super · Categoria · Sub»)' },
        togli: { type: 'boolean', description: 'Togli la voce dal computo' },
        nota: { type: 'string', description: 'Perché' },
      }, required: ['voce'] } },
      misureSal: { type: 'array', items: { type: 'object', properties: {
        avanzamento: { type: 'string', description: 'L\'id del SAL in bozza (leggi_sal)' },
        voce: { type: 'string', description: 'L\'id della voce del contratto (leggi_sal)' },
        quantita: { type: 'number', description: 'L\'eseguito a tutto il SAL, se non dai misure' },
        misure: { type: 'array', description: 'Le righe del libretto, a tutto il SAL: sostituiscono quelle di adesso', items: { type: 'object', properties: { descrizione: { type: 'string' }, n: { type: 'number' }, l1: { type: 'number' }, l2: { type: 'number' }, h: { type: 'number' } } } },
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
      if (!cfg.dati) throw new Error('Quadra non è collegato (manca QUADRA_DATI)')
      scriviProposte(cfg.dati, { posto: ap.posto, percorso: ap.percorso }, pacchetto)
      const rev = revisioneDelleModifiche(l, pacchetto)?.id ?? null
      return {
        inviate: { modifiche: pacchetto.modifiche?.length ?? 0, misureSal: pacchetto.misureSal?.length ?? 0, atti: pacchetto.atti?.length ?? 0, completa: pacchetto.completa?.length ?? 0, giornale: pacchetto.giornale?.length ?? 0, economie: pacchetto.economie?.length ?? 0, riserve: pacchetto.riserve?.length ?? 0 },
        ...(pacchetto.giornale?.length ? { giornale: pacchetto.giornale.map((g) => descriviGiorno(l, g)) } : {}),
        ...(pacchetto.economie?.length ? { economie: pacchetto.economie.map(descriviLista) } : {}),
        ...(pacchetto.riserve?.length ? { riserve: pacchetto.riserve.map(descriviRiserva) } : {}),
        lavoro: ap.nome || ap.percorso,
        ...(pacchetto.modifiche?.length ? { modifiche: pacchetto.modifiche.map((m) => descriviModifica(l, rev, m)) } : {}),
        ...(pacchetto.misureSal?.length ? { misureSal: pacchetto.misureSal.map((m) => descriviMisuraSal(l, m)) } : {}),
        ...(pacchetto.atti?.length ? { atti: pacchetto.atti.map(descriviAtto) } : {}),
        ...(pacchetto.completa?.length ? { completa: pacchetto.completa.map((k) => descriviCompleta(x, k)) } : {}),
        messaggio: 'Le proposte sono in Quadra, da rivedere: le modifiche sopra il computo, le misure sopra il SAL, gli atti e i completamenti in Contabilità, giorni, liste e riserve nelle loro pagine di cantiere.',
      }
    },
  },
]

const giorno = (d: string): number => { const [g, m, y] = d.split('/').map(Number); return Date.UTC(y!, m! - 1, g!) }

/** Tutti gli strumenti del server: quelli di base e, nella completa, quelli di Documenti. */
export const STRUMENTI: StrumentoMcp[] = [...STRUMENTI_BASE, ...STRUMENTI_DOCUMENTI]
