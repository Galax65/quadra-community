# 01 — Panoramica e Architettura

## 1. Cos'è Quadra, spiegato semplice

Immagina una **cassetta degli attrezzi**. Dentro ci sono gli attrezzi (oggi **Lavoro**, che
tiene il lavoro dal computo alla contabilità, e **Amministrazione**). Ogni attrezzo è completo e funziona da solo. La cassetta
(il "hub") serve a tenerli tutti insieme e a passartene uno quando ti serve.

In Quadra:
- ogni **attrezzo** è un file `.html` (gira nel browser/in una finestra, senza installare nulla);
- la **cassetta** è `Quadra.html`, che mostra il menu e apre gli attrezzi;
- il tutto è chiuso dentro un'**app desktop** (Electron) così sembra e si comporta come un
  normale programma per Mac, Windows e Linux, e funziona **senza internet**.

## 2. Gli strumenti attuali

Il lanciatore **Quadra** (`Quadra.html`) scopre e apre gli altri tool. Il catalogo
qui sotto è **auto-generato** dal registry (fonte unica), quindi non invecchia:

<!-- AUTO:tools:table:START -->
<!-- ⚙️ generato da `npm run sync:docs` (fonte: src/hub/data/registry.ts) — NON editare a mano -->
| Strumento | Categoria | Cosa fa | Stato |
|---|---|---|---|
| **Lavoro** (`src/tools/lavoro/`) | Lavoro | Dal progetto alla contabilità, in una schermata sola | beta |
| **Amministrazione** (`src/tools/amministrazione/`) | Amministrazione | Centro di controllo dell'hub | stabile |
<!-- AUTO:tools:table:END -->

> **I nomi file sono stabili e SENZA versione** (es. `Amministrazione.html`, non più `phi_v6_14.html`).
> La versione di ogni tool e dell'app vive **solo** in [versions.js](../versions.js) (fonte unica),
> ed è mostrata in tabella nel [README.md](../README.md) (auto-generata da `versions.js`).

## 3. La struttura dei file

```
quadra/
├── src/                      ← I SORGENTI (si lavora qui)
│   ├── hub/                  ←   il lanciatore
│   ├── tools/<tool>/         ←   un tool per cartella (vedi tabella sotto)
│   └── shared/               ←   codice comune a tutti (bus, tema, modello del lavoro, Revisore, BIM, XPWE, stampe…)
│
├── *.html                    ← artefatti di build a nome stabile, aperti dall'hub
├── main.js                   ← Electron: crea la finestra, i menu
├── preload.js                ← Electron: "ponte" che fa funzionare il hub (vedi §6)
├── package.json              ← config del progetto + ricette di build
├── versions.js               ← fonte unica del numero di versione (la legge l'hub)
├── storico.js                ← Electron: le copie datate a ogni «Salva» e il ripristino
├── cartella-studio.js        ← Electron: i file della cartella dello studio e il backup dei suoi dati
├── cartella-unica.js         ← Electron: la cartella comune con dati dello studio e modelli, e la sua prova
├── archivio-lavoro.js        ← Electron: lo zip del lavoro coi documenti, l'elenco dei file
├── sicurezza.js              ← Electron: chi può parlare col guscio, finestre, permessi, rete
├── recupero.js, blocco.js    ← Electron: copia di recupero; un solo scrittore per lavoro
├── cartelle-documenti.js     ← Electron: la cartella dei documenti del lavoro
├── ia.js                     ← Electron: collega un assistente, fotografia del lavoro, proposte
│
├── scripts/                  ← build, release, sincronizzazione dei doc
│   ├── mcp/                  ←   il server MCP, che diventa mcp/quadra-mcp.cjs (vedi §11)
│   └── e2e/                  ←   la prova dell'app vera
├── tests/                    ← test dei motori, dei contratti e della documentazione
│
├── prezzari/                 ← prezzari compilati dallo studio (non nel repo)
│   ├── *.json.gz             ←   dataset normalizzati (gitignored)
│   └── _bundle/              ←   wrapper .js generati (gitignored, rigenerati al build)
│
├── vendor/                   ← librerie scaricate in locale (per funzionare OFFLINE)
│   ├── xlsx.full.min.js      ←   lettura Excel (Lavoro)
│   ├── visore-ifc.min.js / web-ifc-wasm.js  ←  vista 3D del modello BIM
│   ├── jszip.min.js          ←   zip (Lavoro)
│   ├── pdf.min.js / pdf.worker.min.js  ←  lettura PDF (Lavoro)
│   ├── fonts.css             ←   i font del progetto
│   └── fonts/*.woff2         ←   i file dei font (Inter, JetBrains Mono)
│
├── assets/icon.png           ← icona dell'app
├── .github/workflows/        ← CI: typecheck, lint, test, build
└── Docs/                     ← questa documentazione
```

Quale sorgente genera quale file a root:

<!-- AUTO:files:root:START -->
<!-- ⚙️ generato da `npm run sync:docs` (fonte: src/hub/data/registry.ts) — NON editare a mano -->
| File a root (aperto dall'hub) | Sorgente | Strumento |
|---|---|---|
| `Quadra.html` | [`src/hub/`](../src/hub/) | Quadra — il lanciatore |
| `Lavoro.html` | [`src/tools/lavoro/`](../src/tools/lavoro/) | Lavoro |
| `Amministrazione.html` | [`src/tools/amministrazione/`](../src/tools/amministrazione/) | Amministrazione |

I file a root sono **artefatti di build** (rigenerati da `npm run build:web`): si modifica il sorgente, mai l'HTML a root.
<!-- AUTO:files:root:END -->

> **Regola d'oro:** i file generati (`node_modules/`, `dist/`) **non** vanno su git —
> sono già nel [.gitignore](../.gitignore). Tutto il resto sì, **compreso `vendor/`**
> (così la build automatica funziona senza riscaricare nulla).

## 4. Come gira: i tre livelli

```
┌─────────────────────────────────────────────────────────┐
│  ELECTRON (l'app desktop: finestra, menu, accesso file)  │  ← main.js
│  ┌───────────────────────────────────────────────────┐  │
│  │  IL HUB  (Quadra.html)                                │  │  ← menu + lanciatore
│  │  ┌─────────────────────────────────────────────┐  │  │
│  │  │  IL TOOL ATTIVO  (es. Amministrazione.html)              │  │  │  ← dentro un <iframe>
│  │  │  caricato dentro un iframe                    │  │  │
│  │  └─────────────────────────────────────────────┘  │  │
│  └───────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
```

1. **Electron** apre una finestra e ci carica il hub.
2. **Il hub** mostra le card dei tool. Quando ne scegli uno, lo carica **dentro un `<iframe>`**
   (una "finestra nella finestra"), iniettandone l'HTML.
3. **Il tool** gira isolato nel suo iframe e fa il suo lavoro.

## 5. Come il hub scopre i tool (il "registry")

Il hub non ha link fissi agli altri file. Ha invece un **elenco**, `APP_REGISTRY`, definito in
[src/hub/data/registry.ts](../src/hub/data/registry.ts) (compilato dentro `Quadra.html`). Ogni voce
descrive un tool e punta a un **nome file stabile**:

```ts
{
  id:      "esempio",                      // identificatore unico
  name:    "Esempio",                      // nome mostrato
  tagline: "Che cosa fa, in una riga",
  file:    "Esempio.html",                 // ← nome file STABILE (senza versione)
  srcDir:  "esempio",                      // ← cartella sorgente in src/tools/ (OBBLIGATORIA)
  logoType:"esempio",                      // icona
  tags:    ["parole","per","la","ricerca"],
  status:  "beta",                         // 'stable' | 'beta'
  category:"lavoro",                       // tematica (raggruppamento nell'hub)
}
```

> `srcDir` è **obbligatorio** apposta: è ciò che lega il tool alla sua cartella, e ci si
> appoggiano i doc generati e le guardie di build. Un tool nuovo senza `srcDir` non compila,
> quindi la documentazione non può restare indietro.

Il hub poi **scansiona la cartella** (`resolveFiles`) e, per ogni voce, verifica semplicemente che
`file` sia presente (`resolvedFile = file` o `null`). **Niente più parsing di versione dal nome**:
i file hanno nomi stabili (`Amministrazione.html`, `Lavoro.html`, `Quadra.html`) e la
versione è unica, definita in [versions.js](../versions.js) (vedi doc 03 §4). Vedi doc 04 per
aggiungere un tool.

## 6. Il pezzo magico: `preload.js` (perché esiste)

Questo è il punto più importante da capire, perché è anche il più facile da rompere.

**Il problema.** Il hub, nel browser, scopre i file usando una funzione del browser chiamata
`window.showDirectoryPicker()` (la "File System Access API"). Questa funzione **non esiste**
quando una pagina è aperta come file locale (`file://`), che è esattamente come Electron
carica il hub. Senza un rimedio, il pulsante "Apri cartella" non farebbe nulla e **nessun
tool si aprirebbe**.

**La soluzione.** [preload.js](../preload.js) **offre** all'hub un accesso equivalente
(`window.ehubNative`), appoggiato al filesystem vero tramite Node (`fs`), puntato alla cartella dell'app.
Così il hub funziona **senza modifiche al suo codice**, come se fosse in un browser normale.
In più la apre da sola all'avvio, così non devi cliccare "Apri cartella" ogni volta.

```
hub chiede la cartella            →  preload risponde con quella dell'app
hub legge i file                  →  preload li chiede a main.js
hub inietta il tool nell'iframe   →  funziona ✅
```

> ⚠️ **Conseguenza tecnica:** in [main.js](../main.js) la finestra usa `contextIsolation: true` e
> `nodeIntegration: false`: le pagine vedono solo quello che il preload espone. Con
> `sandbox: true` il preload non legge file: li chiede a `main.js`, che ascolta solo la pagina di Quadra
> (`sicurezza.js`); vedi [SECURITY.md](../SECURITY.md).

## 7. Come i tool "parlano" tra loro (bus di messaggi)

Hub e tool si scambiano messaggi con `postMessage` (è il modo standard con cui un iframe e
la pagina che lo contiene comunicano). Ecco il "contratto" completo — utile se aggiungi un
tool che vuole integrarsi (vedi anche doc 04).

Il contratto completo è tipizzato in [src/shared/bus.ts](../src/shared/bus.ts) — la tabella
qui sotto ne è generata, quindi non può divergere:

<!-- AUTO:bus:messages:START -->
<!-- ⚙️ generato da `npm run sync:docs` (fonte: src/shared/bus.ts) — NON editare a mano -->
**Hub → Tool**

| Messaggio | Dati | Cosa fa |
|---|---|---|
| `hub:set-theme` | `theme`, `palette?` | Push esplicito del tema dal picker dell'hub (il tema resta per-tool, con override locale). |
| `hub:set-palette` | `palette` | Palette di suite (ORTOGONALE al tema): propagata sempre a tutti i tool. |
| `hub:set-font` | `font` | Font di suite (ORTOGONALE a tema/palette): propagato sempre a tutti i tool. |
| `hub:set-text-size` | `size`, `scale?` | Dimensione testo di suite (ORTOGONALE alle altre): propagata sempre a tutti i tool. |
| `hub:set-motion` | `motion` | Riduci animazioni (ORTOGONALE alle altre): propagato sempre a tutti i tool. |
| `hub:set-shadow` | `shadow` | Intensità ombre (ORTOGONALE alle altre): propagata sempre a tutti i tool. |
| `hub:set-density` | `density` | Densità (ORTOGONALE alle altre): propagata sempre a tutti i tool. |
| `hub:elenca-comandi` | — | «Trova» (⌘K) chiede al tool aperto che cosa si può fare adesso (risposta: `app:comandi`). |
| `hub:esegui-comando` | `id` | Un comando scelto dalla ricerca: l'id è quello mandato con `app:comandi`. |
| `hub:project-state` | `source`, `project` | Risposta a `app:request-state`: lo stato pubblicato da un altro tool. |
| `hub:collect-state` | — | "Progetto Quadra": l'hub chiede al tool il suo stato pieno serializzabile. |
| `hub:restore-state` | `appId?`, `state` | "Progetto Quadra": l'hub chiede al tool di ripristinare uno stato salvato. |
| `hub:vai-a` | `fase` | La sidebar ha cliccato una revisione: il tool apra quella fase. |
| `hub:apri-documento` | `fase`, `tipo` | L'albero in sidebar ha cliccato un ATTO dentro una fase: il tool lo apra. |
| `hub:comando` | `comando` | L'albero ha chiesto di CREARE qualcosa: un SAL, una perizia, una revisione. |
| `hub:set-company` | `company` | Intestazione azienda per le stampe (null = nessuna, es. admin). |
| `hub:recenti` | `elenco` | I lavori aperti o salvati di recente (solo app desktop), per la pagina iniziale. |
| `hub:riepilogo` | `documenti` | Per il Riepilogo di Lavoro: quanti documenti sono pronti in ogni fase, e gli ultimi aperti. |
| `hub:condiviso` | `da`, `dati` | La fotografia che un altro tool condivide (Lavoro: il lavoro intero, per Documenti). |
| `hub:richiesta` | `da`, `richiesta` | Un altro tool chiede a questo di cambiare i SUOI dati (Documenti → Lavoro: un dato generale, una causa di sospensione, un atto). |
| `hub:risposta` | `da`, `id`, `dati?`, `errore?` | La risposta del tool `da` a una richiesta con `id` (Lavoro → Documenti: il PDF di una stampa per un'emissione). |
| `hub:progetto` | `percorso`, `solaLettura?` | Dove sta il file del lavoro aperto (app desktop), o null se non è ancora salvato: Documenti ci mette accanto la cartella delle emissioni. |
| `hub:esc` | — | Esc premuto con il fuoco sull'hub (sidebar): lo riceve il tool aperto, che chiude prima ciò che ha sopra (anteprima, finestra, menu); se non c'è niente da chiudere risponde `hub:go-home`. |
| `hub:lavori-studio` | `schede`, `nonLetti`, `disponibile`, `errore?` | Le schede degli altri lavori dello studio (shared/aiuto/lavori-studio.ts), chieste con `app:lavori-studio`. |
| `hub:elenco-lavori` | `lavori`, `letto`, `inLettura?`, `ferma?`, `troppi?`, `errore?` | L'elenco dei lavori dello studio, chiesto con `app:elenco-lavori`. |

**Tool → Hub**

| Messaggio | Dati | Cosa fa |
|---|---|---|
| `app:ready` | — | Il tool ha finito di caricare: l'hub può togliere l'overlay di caricamento. |
| `app:theme` | `theme`, `palette?` | Il tool ha cambiato tema da sé: l'hub allinea l'interfaccia intorno all'iframe. |
| `app:request-state` | `want?` | Il tool chiede lo stato condiviso di un altro tool (`want` = quale). |
| `app:project-update` | `appId`, `project`, `cambiato?` | Il tool pubblica il proprio stato corrente, così gli altri possono consumarlo. |
| `app:full-state` | `appId`, `state` | Risposta a `hub:collect-state`: stato pieno del tool per il progetto Quadra. |
| `hub:navigate` | `appId`, `pagina?` | Il tool chiede all'hub di aprire un altro tool (i "ponti" fra strumenti); con `pagina`, su quella pagina (per Documenti: «dati», «parti», «fase:pfte»…). |
| `hub:go-home` | — | Il tool chiede all'hub di tornare alla schermata iniziale. |
| `app:apri-progetto` | `percorso?` | Il tool chiede all'hub di aprire un lavoro: quel file recente, o (senza percorso) la finestra «Apri». |
| `app:condividi` | `appId`, `dati` | Il tool condivide la sua fotografia con gli altri (vedi `hub:condiviso`). |
| `app:prezzari` | — | Il tool ha importato, corretto o tolto un prezzario dell'archivio: l'hub aggiorna la copia per l'assistente IA. |
| `app:lavori-studio` | — | Il tool vuole le voci e le analisi degli altri lavori dello studio (risposta: `hub:lavori-studio`). |
| `app:elenco-lavori` | `percorso?`, `chiuso?` | Il tool vuole l'elenco dei lavori (risposta: `hub:elenco-lavori`); con `percorso`, prima segna quello chiuso o in corso. |
| `app:richiesta` | `a`, `richiesta` | Il tool chiede al tool `a` di cambiare i dati di quello (vedi `hub:richiesta`). |
| `app:comandi` | `appId`, `elenco` | I comandi della pagina aperta, per la ricerca (vedi `hub:elenca-comandi`). |
| `app:scorciatoia` | `comando` | Una scorciatoia di Quadra premuta dentro il tool: i tasti di un iframe non risalgono all'hub. |
| `app:risposta` | `a`, `id`, `dati?`, `errore?` | La risposta a una `hub:richiesta` che aveva un `id`: va al tool `a` (vedi `hub:risposta`). |

<!-- AUTO:bus:messages:END -->

> Attenzione alla direzione: `hub:navigate` e `hub:go-home` hanno prefisso `hub:` ma sono
> richieste del **tool verso l'hub** ("aprimi quest'altro tool", "torna alla home").

Esempio reale: **Lavoro** pubblica il proprio stato (`app:project-update`) con l'albero del
lavoro; l'hub lo conserva, ne disegna i rami in sidebar e lo ritrasmette agli altri tool. Un
tool appena aperto chiede lo stato (`app:request-state`) e lo riceve come replay.

## 8. Perché "tutto offline"

Originariamente i tool caricavano librerie (Excel, 3D, PDF, font) da internet (CDN). Un'app
desktop deve funzionare anche **senza rete**, quindi tutte queste librerie sono state
**scaricate dentro `vendor/`** e i riferimenti negli HTML puntano lì. Nessuna chiamata a
internet a runtime. Vedi doc 05 per come aggiornarle.

## 9. Il Revisore: un motore solo per i controlli

I controlli stanno in [src/shared/revisore/](../src/shared/revisore/), moduli puri senza DOM.

- **Il registro** (`src/shared/revisore/regole.ts`, `src/shared/revisore/regole-lavoro.ts`): ogni regola ha un
  identificativo stabile (`computo.voci-doppie`), un livello, un perché e, se serve, le soglie. Chi la
  scrive nei test o la chiude con una nota si riferisce a quell'id: non si cambia.
- **L'esame** (`esaminaLavoro` in `src/shared/lavoro/controlli.ts`) dà gli avvisi aperti e quelli chiusi,
  ognuno con il punto del lavoro da cui nasce. Lo usano la griglia, il pannello, il riepilogo prima di
  consegnare e il server MCP.
- **Gli avvisi chiusi** (`src/shared/revisore/chiusi.ts`) stanno nel `.quadra`, con la nota e l'impronta dei dati:
  se i dati cambiano, l'avviso torna.
- **Le scelte dello studio** (`src/shared/revisore/taratura-studio.ts`) stanno su questo computer: regole spente,
  soglie, tabella delle lavorazioni collegate (`src/shared/revisore/lavorazioni-collegate.json`).

Una regola nuova vuole almeno tre test (scatta, non scatta, caso limite) in `tests/revisore/`, e non
corregge mai niente da sé.

## 10. I salvataggi e lo storico

`main.js` scrive il `.quadra` in modo atomico, poi `storico.js` ne tiene una copia datata: le 10
più recenti, una al giorno per 30 giorni, una al mese. Le copie stanno nella cartella dati di Quadra o
in quella scelta. Il ripristino scrive un file nuovo, mai sopra il lavoro. Se la copia non riesce, il
salvataggio vale lo stesso e Quadra lo dice. All'apertura `src/shared/lavoro/controllo-file.ts` guarda
che il file sia intero e di un formato conosciuto; dal campo facoltativo `app` riconosce un file
salvato da una versione più recente.

**I dati dello studio.** Gli strumenti li leggono dal `localStorage`; `src/shared/memoria-studio/memoria.ts`
(`PARTI`) dice quali sono. Nell'app desktop `src/hub/ui/studio.js` li tiene uguali ai file della cartella dello
studio: confronta a tre vie, elemento per elemento, con le impronte dell'ultimo allineamento
(`memoria-studio/allinea.ts`). In un conflitto vale la cartella, e l'altra versione va prima in «Da parte». Un file
che manca non è una cancellazione; uno che non si legge non si tocca. Il primo allineamento comincia da un backup.
Le preferenze personali (tema, densità, colonne) non sono fra le `PARTI`.

## 11. Il server MCP

Un programma a parte (`scripts/mcp/`), che l'assistente IA avvia sul computer. Legge la fotografia del
lavoro che l'app gli lascia nella cartella dati e risponde con gli stessi motori di Quadra; le proposte
tornano per la stessa strada, e le applica Lavoro quando l'utente le accetta. Vedi
[scripts/mcp/LEGGIMI.md](../scripts/mcp/LEGGIMI.md) e [11 — L'assistente IA](11-Assistente-IA.md).

---

➡️ Prossimo: [02 — Guida Utente](02-Guida-Utente.md)
