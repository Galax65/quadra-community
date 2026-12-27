/**
 * Bus di messaggi hub↔tool (postMessage) — contratto tipizzato.
 * Estratto fedelmente dal comportamento dei monoliti (vedi Docs/01 §7): i tipi
 * e la semantica NON cambiano, così l'hub continua a parlare con i tool invariato.
 *
 * La validazione dei messaggi in ingresso (`parseHubMessage`) è pura e testabile
 * senza DOM; `sendToHub`/`onHubMessage` sono glue sottile su window.
 */
import type { SchedaLavoro } from './aiuto/lavori-studio'
export type Theme = 'light' | 'dark'

/**
 * Palette nominate note. Dimensione ORTOGONALE a `Theme` (light/dark):
 * `theme` resta il "modo", `palette` è la famiglia di colori. Single source of
 * truth condivisa da hub, token CSS e validazione bus.
 */
export const PALETTES = ['ardesia', 'carbonio', 'pergamena', 'notturno', 'inchiostro'] as const
export type Palette = (typeof PALETTES)[number]
export const DEFAULT_PALETTE: Palette = 'inchiostro'

/** True se `p` è una palette nota (type guard). */
export function isPalette(p: unknown): p is Palette {
  return typeof p === 'string' && (PALETTES as readonly string[]).includes(p)
}

/**
 * Font di sistema. Dimensione ORTOGONALE a tema/palette:
 * JetBrains Mono resta il default (copre anche il greco per i vecchi fallback
 * testuali), le altre 5 sono alternative "mood" open source, solo latino — i
 * nomi dei tool sono comunque glifi vettoriali SVG (vedi shared/ui/glyphs.ts),
 * quindi il cambio font non li tocca.
 */
export const FONTS = ['jetbrains-mono', 'cormorant', 'sistema', 'pixelify', 'fredoka'] as const
export type FontChoice = (typeof FONTS)[number]
export const DEFAULT_FONT: FontChoice = 'sistema'

/** True se `f` è un font noto (type guard). */
export function isFont(f: unknown): f is FontChoice {
  return typeof f === 'string' && (FONTS as readonly string[]).includes(f)
}

/**
 * Dimensione testo. Dimensione ORTOGONALE a tema/palette/font:
 * moltiplica --ui-scale in tokens.css, da cui derivano tutti i --fs-* — "md" (100%)
 * è il default invariato.
 */
export const TEXT_SIZES = ['sm', 'md', 'lg', 'xl'] as const
export type TextSize = (typeof TEXT_SIZES)[number]
export const DEFAULT_TEXT_SIZE: TextSize = 'md'

/** True se `s` è una dimensione testo nota (type guard). */
export function isTextSize(s: unknown): s is TextSize {
  return typeof s === 'string' && (TEXT_SIZES as readonly string[]).includes(s)
}

/**
 * Riduci animazioni. Dimensione ORTOGONALE alle altre: azzera
 * --tr/--tr-slow (usati da una parte reale delle transizioni della suite, non
 * tutte — vedi tokens.css) + una regola ombrello su animation/transition-duration.
 */
export const MOTION_MODES = ['normal', 'reduced'] as const
export type MotionMode = (typeof MOTION_MODES)[number]
export const DEFAULT_MOTION: MotionMode = 'normal'

/** True se `m` è un modo movimento noto (type guard). */
export function isMotionMode(m: unknown): m is MotionMode {
  return typeof m === 'string' && (MOTION_MODES as readonly string[]).includes(m)
}

/**
 * Intensità ombre. Dimensione ORTOGONALE alle altre:
 * moltiplica l'alpha di --shadow-1/2/3 via color-mix — copertura reale parziale
 * (circa metà dei box-shadow della suite usa i token, il resto è rgba() letterale).
 */
/** Densità di suite: normale (testo di lavoro 13 px) o compatta (12 px, righe più basse). */
export const DENSITIES = ['comfortable', 'compact'] as const
export type Density = (typeof DENSITIES)[number]
export const DEFAULT_DENSITY: Density = 'comfortable'

export const SHADOW_INTENSITIES = ['flat', 'soft', 'normal', 'deep'] as const
export type ShadowIntensity = (typeof SHADOW_INTENSITIES)[number]
export const DEFAULT_SHADOW: ShadowIntensity = 'normal'

/** True se `s` è un'intensità ombre nota (type guard). */
export function isShadowIntensity(s: unknown): s is ShadowIntensity {
  return typeof s === 'string' && (SHADOW_INTENSITIES as readonly string[]).includes(s)
}

/**
 * Intestazione dello STUDIO (azienda cliente di Quadra) propagata ai tool
 * per le stampe: ragione sociale + indirizzo + HTML del logo (immagine o template).
 * Shape piatta, coincide con `DocCompany` di shared/doc (i documenti la accettano
 * così com'è). `null` = nessuna azienda (profilo admin → comportamento normale).
 */
export interface CompanyBrand {
  name: string
  address?: string
  logoHtml?: string
}

/** Un lavoro aperto o salvato di recente (app desktop). `modificato` in ms. */
export interface LavoroRecente {
  percorso: string
  nome: string
  cartella: string
  modificato: number
}

/** Un lavoro dell'elenco dello studio (elenco-lavori.js). */
export interface LavoroStudio {
  percorso: string; nome: string; cartella: string
  /** Quando è stato salvato (dal file; se il file non si legge, la data sul disco). */
  salvato: number
  codice?: string; oggetto?: string; committente?: string; comune?: string
  privato?: boolean; interventi?: string[]; destinazioni?: string[]; chiuso?: boolean
  /** Chi lo ha in modifica adesso; `mio`: è aperto in questo Quadra. */
  aperto?: { chi: string; computer: string; da: string; mio?: boolean }
  /** Il file c'è ma non si legge. */
  nonLetto?: boolean
  /** La sua cartella adesso non risponde: è l'ultima lettura. */
  lontano?: boolean
}

/** Messaggi dall'hub verso il tool. */
export type HubToTool =
  /** Push esplicito del tema dal picker dell'hub (il tema resta per-tool, con override locale). */
  | { type: 'hub:set-theme'; theme: Theme; palette?: Palette }
  /** Palette di suite (ORTOGONALE al tema): propagata sempre a tutti i tool. Il
   *  tema (light/dark) resta invece per-tool con override locale; `hub:set-theme`
   *  è solo il push esplicito del picker dell'hub. */
  | { type: 'hub:set-palette'; palette: Palette }
  /** Font di suite (ORTOGONALE a tema/palette): propagato sempre a tutti i tool. */
  | { type: 'hub:set-font'; font: FontChoice }
  /** Dimensione testo di suite (ORTOGONALE alle altre): propagata sempre a tutti i tool.
   *  `size` = preset più vicino (back-compat / anti-flash); `scale` = valore CONTINUO
   *  del moltiplicatore --ui-scale, pilotato dallo slider. */
  | { type: 'hub:set-text-size'; size: TextSize; scale?: number }
  /** Riduci animazioni (ORTOGONALE alle altre): propagato sempre a tutti i tool. */
  | { type: 'hub:set-motion'; motion: MotionMode }
  /** Intensità ombre (ORTOGONALE alle altre): propagata sempre a tutti i tool. */
  | { type: 'hub:set-shadow'; shadow: ShadowIntensity }
  /** Densità (ORTOGONALE alle altre): propagata sempre a tutti i tool. */
  | { type: 'hub:set-density'; density: Density }
  /** «Trova» (⌘K) chiede al tool aperto che cosa si può fare adesso (risposta: `app:comandi`). */
  | { type: 'hub:elenca-comandi' }
  /** Un comando scelto dalla ricerca: l'id è quello mandato con `app:comandi`. */
  | { type: 'hub:esegui-comando'; id: string }
  /** Risposta a `app:request-state`: lo stato pubblicato da un altro tool. */
  | { type: 'hub:project-state'; source: string; project: unknown }
  /** "Progetto Quadra": l'hub chiede al tool il suo stato pieno serializzabile. */
  | { type: 'hub:collect-state' }
  /** "Progetto Quadra": l'hub chiede al tool di ripristinare uno stato salvato. */
  | { type: 'hub:restore-state'; appId?: string; state: unknown }
  /** La sidebar ha cliccato una revisione: il tool apra quella fase.
   *  `fase` è la chiave della catena documentale (es. «sal-2», «perizia-1»). */
  | { type: 'hub:vai-a'; fase: string }
  /** L'albero in sidebar ha cliccato un ATTO dentro una fase: il tool lo apra.
   *  `tipo` è la chiave del documento nella fase (es. «libretto», «registro»). */
  | { type: 'hub:apri-documento'; fase: string; tipo: string }
  /** L'albero ha chiesto di CREARE qualcosa: un SAL, una perizia, una
   *  revisione. L'albero è la navigazione, quindi è anche da lì che il lavoro
   *  cresce — senza pulsanti sparsi altrove. */
  | { type: 'hub:comando'; comando: string }
  /** Intestazione azienda per le stampe (null = nessuna, es. admin). */
  | { type: 'hub:set-company'; company: CompanyBrand | null }
  /** I lavori aperti o salvati di recente (solo app desktop), per la pagina iniziale. */
  | { type: 'hub:recenti'; elenco: LavoroRecente[] }
  /** Per il Riepilogo di Lavoro: quanti documenti sono pronti in ogni fase, e gli ultimi aperti. */
  | { type: 'hub:riepilogo'; documenti: RiepilogoDocumenti }
  /** La fotografia che un altro tool condivide (Lavoro: il lavoro intero, per
   *  Documenti). L'hub la tiene in memoria e la rimanda a chi si carica dopo:
   *  non va nel localStorage, è troppo grande e si rifà a ogni modifica. */
  | { type: 'hub:condiviso'; da: string; dati: unknown }
  /** Un altro tool chiede a questo di cambiare i SUOI dati (Documenti → Lavoro:
   *  un dato generale, una causa di sospensione, un atto). Chi riceve decide:
   *  applica, ripubblica, e la nuova fotografia torna a tutti. */
  | { type: 'hub:richiesta'; da: string; richiesta: unknown }
  /** La risposta del tool `da` a una richiesta con `id` (Lavoro → Documenti: il
   *  PDF di una stampa per un'emissione). `errore` se non si è potuta fare. */
  | { type: 'hub:risposta'; da: string; id: string; dati?: unknown; errore?: string }
  /** Dove sta il file del lavoro aperto (app desktop), o null se non è ancora
   *  salvato: Documenti ci mette accanto la cartella delle emissioni.
   *  `solaLettura`: il lavoro è in modifica da un collega (cartella condivisa):
   *  chi, su quale computer, da quando. Assente o null = lo si può modificare. */
  | { type: 'hub:progetto'; percorso: string | null; solaLettura?: SolaLettura | null }
  /** Esc premuto con il fuoco sull'hub (sidebar): lo riceve il tool aperto, che
   *  chiude prima ciò che ha sopra (anteprima, finestra, menu); se non c'è niente
   *  da chiudere risponde `hub:go-home`. Vedi `escDalHub`. */
  | { type: 'hub:esc' }
  /** Le schede degli altri lavori dello studio (shared/aiuto/lavori-studio.ts), chieste con
   *  `app:lavori-studio`. `disponibile`: false nel browser, dove i file non si leggono. */
  | { type: 'hub:lavori-studio'; schede: SchedaLavoro[]; nonLetti: number; disponibile: boolean; errore?: string }
  /** L'elenco dei lavori dello studio, chiesto con `app:elenco-lavori`. `letto`: quando; `inLettura`: è l'ultima
   *  lettura, quella nuova arriva fra poco; `ferma`: la cartella dei lavori non risponde. */
  | { type: 'hub:elenco-lavori'; lavori: LavoroStudio[]; letto: number | null; inLettura?: boolean; ferma?: boolean; troppi?: boolean; errore?: string }

/** Le fasi coi documenti pronti sul totale, e i documenti aperti di recente e non finiti: `pagina` è di Documenti. */
export interface RiepilogoDocumenti {
  fasi: { pagina: string; etichetta: string; fatti: number; conta: number }[]
  aperti: { pagina: string; titolo: string; fase: string }[]
}

/** Il lavoro aperto è in modifica da un altro (hub:progetto). */
export interface SolaLettura {
  chi: string; computer?: string; da?: string
  /** Non è di un collega: è una versione precedente dello storico, salvata allora («24/12/2026 alle 10:45»). */
  versione?: string
}

/** Un comando della pagina, com'è scritto sul suo pulsante. */
export interface ComandoPagina { id: string; etichetta: string; titolo?: string }
/** Le scorciatoie che valgono ovunque: ⌘K, ⌘S, ⇧⌘S, ⌘O; «documento» apre «Trova» sui documenti da aggiungere. */
export type ScorciatoiaQuadra = 'cerca' | 'documento' | 'salva' | 'salva-nome' | 'apri'

/** Messaggi dal tool verso l'hub. */
export type ToolToHub =
  /** Il tool ha finito di caricare: l'hub può togliere l'overlay di caricamento. */
  | { type: 'app:ready' }
  /** Il tool ha cambiato tema da sé: l'hub allinea l'interfaccia intorno all'iframe. */
  | { type: 'app:theme'; theme: Theme; palette?: Palette }
  /** Il tool chiede lo stato condiviso di un altro tool (`want` = quale). */
  | { type: 'app:request-state'; want?: string }
  /** Il tool pubblica il proprio stato corrente, così gli altri possono consumarlo.
   *  `cambiato`: i dati sono cambiati dall'ultima volta, e il lavoro è da salvare; `false` se è solo
   *  una ripubblicazione (apertura, cambio di pagina). Chi non lo dice vale come una modifica. */
  | { type: 'app:project-update'; appId: string; project: unknown; cambiato?: boolean }
  /** Risposta a `hub:collect-state`: stato pieno del tool per il progetto Quadra. */
  | { type: 'app:full-state'; appId: string; state: unknown }
  /** Il tool chiede all'hub di aprire un altro tool (i "ponti" fra strumenti);
   *  con `pagina`, su quella pagina (per Documenti: «dati», «parti», «fase:pfte»…). */
  | { type: 'hub:navigate'; appId: string; pagina?: string }
  /** Il tool chiede all'hub di tornare alla schermata iniziale. */
  | { type: 'hub:go-home' }
  /** Il tool chiede all'hub di aprire un lavoro: quel file recente, o (senza percorso) la finestra «Apri». */
  | { type: 'app:apri-progetto'; percorso?: string }
  /** Il tool condivide la sua fotografia con gli altri (vedi `hub:condiviso`). */
  | { type: 'app:condividi'; appId: string; dati: unknown }
  /** Il tool ha importato, corretto o tolto un prezzario dell'archivio: l'hub aggiorna la copia per l'assistente IA. */
  | { type: 'app:prezzari' }
  /** Il tool vuole le voci e le analisi degli altri lavori dello studio (risposta: `hub:lavori-studio`). */
  | { type: 'app:lavori-studio' }
  /** Il tool vuole l'elenco dei lavori (risposta: `hub:elenco-lavori`); con `percorso`, prima segna quello chiuso o in corso. */
  | { type: 'app:elenco-lavori'; percorso?: string; chiuso?: boolean }
  /** Il tool chiede al tool `a` di cambiare i dati di quello (vedi `hub:richiesta`). */
  | { type: 'app:richiesta'; a: string; richiesta: unknown }
  /** I comandi della pagina aperta, per la ricerca (vedi `hub:elenca-comandi`). */
  | { type: 'app:comandi'; appId: string; elenco: ComandoPagina[] }
  /** Una scorciatoia di Quadra premuta dentro il tool: i tasti di un iframe non risalgono all'hub. */
  | { type: 'app:scorciatoia'; comando: ScorciatoiaQuadra }
  /** La risposta a una `hub:richiesta` che aveva un `id`: va al tool `a` (vedi `hub:risposta`). */
  | { type: 'app:risposta'; a: string; id: string; dati?: unknown; errore?: string }

const HUB_TYPES = new Set<HubToTool['type']>([
  'hub:set-theme', 'hub:set-palette', 'hub:set-font', 'hub:set-text-size', 'hub:set-motion', 'hub:set-shadow', 'hub:set-density',
  'hub:elenca-comandi', 'hub:esegui-comando',
  'hub:project-state', 'hub:collect-state', 'hub:restore-state', 'hub:set-company',
  'hub:vai-a', 'hub:apri-documento', 'hub:comando', 'hub:recenti', 'hub:riepilogo',
  'hub:condiviso', 'hub:richiesta', 'hub:risposta', 'hub:progetto', 'hub:esc', 'hub:lavori-studio', 'hub:elenco-lavori',
])

/** Valida e tipizza un messaggio in arrivo dall'hub; null se non riconosciuto. */
export function parseHubMessage(data: unknown): HubToTool | null {
  if (!data || typeof data !== 'object') return null
  const m = data as Record<string, unknown>
  if (typeof m.type !== 'string' || !HUB_TYPES.has(m.type as HubToTool['type'])) return null
  if (m.type === 'hub:set-theme') {
    if (m.theme !== 'light' && m.theme !== 'dark') return null
    // `palette` è opzionale (retro-compat coi messaggi legacy col solo `theme`):
    // se presente DEVE essere una palette nota, altrimenti il messaggio è invalido.
    if ('palette' in m && m.palette !== undefined && !isPalette(m.palette)) return null
  }
  if (m.type === 'hub:set-palette' && !isPalette(m.palette)) return null
  if (m.type === 'hub:set-font' && !isFont(m.font)) return null
  if (m.type === 'hub:set-text-size' && !isTextSize(m.size)) return null
  // `scale` opzionale: se presente dev'essere un numero finito in un intervallo sano.
  if (m.type === 'hub:set-text-size' && m.scale !== undefined &&
      (typeof m.scale !== 'number' || !Number.isFinite(m.scale) || m.scale < 0.5 || m.scale > 2)) return null
  if (m.type === 'hub:set-motion' && !isMotionMode(m.motion)) return null
  if (m.type === 'hub:set-shadow' && !isShadowIntensity(m.shadow)) return null
  if (m.type === 'hub:set-density' && !(DENSITIES as readonly unknown[]).includes(m.density)) return null
  if (m.type === 'hub:esegui-comando' && (typeof m.id !== 'string' || !m.id)) return null
  if (m.type === 'hub:project-state' && typeof m.source !== 'string') return null
  if (m.type === 'hub:restore-state' && !('state' in m)) return null
  // la navigazione dall'albero porta sempre una fase, e l'atto anche il tipo
  if (m.type === 'hub:vai-a' && (typeof m.fase !== 'string' || !m.fase)) return null
  if (m.type === 'hub:apri-documento' && (typeof m.fase !== 'string' || !m.fase || typeof m.tipo !== 'string' || !m.tipo)) return null
  if (m.type === 'hub:comando' && (typeof m.comando !== 'string' || !m.comando)) return null
  // fotografie e richieste fra tool dicono sempre da chi vengono
  if ((m.type === 'hub:condiviso' || m.type === 'hub:richiesta') && (typeof m.da !== 'string' || !m.da)) return null
  if (m.type === 'hub:richiesta' && (!m.richiesta || typeof m.richiesta !== 'object')) return null
  if (m.type === 'hub:risposta' && (typeof m.da !== 'string' || !m.da || typeof m.id !== 'string' || !m.id)) return null
  if (m.type === 'hub:progetto' && m.percorso !== null && typeof m.percorso !== 'string') return null
  if (m.type === 'hub:progetto' && m.solaLettura != null && (typeof m.solaLettura !== 'object' || typeof (m.solaLettura as SolaLettura).chi !== 'string')) return null
  if (m.type === 'hub:lavori-studio' && (!Array.isArray(m.schede) || typeof m.disponibile !== 'boolean')) return null
  if (m.type === 'hub:elenco-lavori' && (!Array.isArray(m.lavori) || !m.lavori.every((x) =>
    x && typeof x === 'object' && typeof (x as LavoroStudio).percorso === 'string' && typeof (x as LavoroStudio).nome === 'string'))) return null
  if (m.type === 'hub:riepilogo' && !(Array.isArray((m.documenti as RiepilogoDocumenti | undefined)?.fasi) && Array.isArray((m.documenti as RiepilogoDocumenti).aperti))) return null
  if (m.type === 'hub:recenti' && (!Array.isArray(m.elenco) || !m.elenco.every((x) =>
    x && typeof x === 'object' && typeof (x as LavoroRecente).percorso === 'string' && typeof (x as LavoroRecente).nome === 'string'))) return null
  if (m.type === 'hub:set-company') {
    const c = m.company
    if (c !== null && (typeof c !== 'object' || typeof (c as Record<string, unknown>).name !== 'string')) return null
  }
  return m as HubToTool
}

/** Invia un messaggio all'hub (no-op fuori da un iframe). */
export function sendToHub(m: ToolToHub): void {
  try { window.parent.postMessage(m, '*') } catch { /* fuori da iframe */ }
}

/** True se l'origin del messaggio è accettabile: same-origin (edizione cloud)
 *  oppure offline (Electron/file:// → origin '' o 'null'). Blocca solo i
 *  messaggi cross-origin, che nel contesto web non devono essere ascoltati. */
function isTrustedOrigin(origin: string): boolean {
  if (!origin || origin === 'null') return true
  try { return origin === location.origin } catch { return true }
}

/** Sottoscrive i messaggi dell'hub; ritorna la funzione di unsubscribe.
 *
 *  Fiducia: oltre al check di origin, è SEMPRE accettato un messaggio che
 *  arriva dal PROPRIO parent (`ev.source === window.parent`). I tool girano
 *  in iframe `srcdoc`, e per un documento srcdoc `location.origin` è la
 *  stringa 'null' (origin opaco) anche quando eredita l'origine del parent:
 *  il confronto `ev.origin === location.origin` falliva SEMPRE nel contesto
 *  http, e il tool ignorava OGNI messaggio dell'hub — collect/restore-state
 *  compresi, quindi il progetto non si salvava. Fidarsi del parent
 *  non allarga la superficie: chi può incorporarti in un iframe controlla
 *  già l'intero documento. */
/**
 * `hub:esc` arrivato: Esc va a ciò che il tool ha aperto sopra la pagina (le
 * anteprime, le finestre, i menu ascoltano Esc sul documento e lo consumano con
 * preventDefault). Se nessuno lo consuma, il tool chiede all'hub di tornare a
 * casa, come faceva Esc sulla sidebar.
 */
export function escDalHub(): void {
  const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  document.body.dispatchEvent(ev)
  if (!ev.defaultPrevented) sendToHub({ type: 'hub:go-home' })
}

export function onHubMessage(fn: (m: HubToTool) => void): () => void {
  const handler = (ev: MessageEvent): void => {
    if (ev.source !== window.parent && !isTrustedOrigin(ev.origin)) return
    const m = parseHubMessage(ev.data)
    if (m) fn(m)
  }
  window.addEventListener('message', handler)
  return () => window.removeEventListener('message', handler)
}
