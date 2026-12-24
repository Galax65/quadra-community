# Sicurezza

## Segnalare una vulnerabilità

**Non aprire una issue pubblica.** Usa
[GitHub Security Advisories](https://github.com/Galax65/quadra-community/security/advisories/new)
(*Security* → *Report a vulnerability*): la segnalazione resta privata finché non c'è una
correzione.

Questo è un progetto mantenuto nel tempo libero, senza un team di sicurezza dietro: non
promettiamo tempi di risposta che non possiamo rispettare. L'impegno è leggere ogni
segnalazione, dire se è stata accettata o no, e — se accettata — pubblicare la correzione
insieme a un avviso che ti attribuisce la scoperta, se lo desideri.

Nella segnalazione aiuta molto avere: versione di Quadra, sistema operativo, i passi per
riprodurre e, se serve un file di innesco (`.quadra`, PDF, XLSX, DXF, IFC, XPWE), il file stesso.

## Che cosa rientra

Quadra gira **interamente in locale**: non c'è un server, non c'è un account, non ci sono
dati di altri utenti da proteggere. La superficie d'attacco reale è **il file che apri**: un
prezzario, una tavola in PDF, un DXF, un modello IFC, un computo XPWE o un lavoro `.quadra` (o il
vecchio `.ehub`) ricevuti da terzi. Se si collega un assistente IA, anche **il testo** di quei file.

Rientra quindi tutto ciò che, partendo da un file ostile, porta a:

- esecuzione di codice nel renderer o nel processo main di Electron;
- lettura o scrittura di file fuori da quelli che l'utente ha scelto (path traversal);
- uscita di dati verso la rete (Quadra non deve fare **nessuna** richiesta fuori dal computer);
- modifiche al lavoro fatte dal server MCP senza che l'utente le abbia accettate, o letture di file
  fuori da quelli ammessi;
- superamento dell'isolamento del preload (`window.ehubNative`).

Non rientrano: la mancanza di firma del codice negli installer (è dichiarata, vedi
[Docs/03-Build-e-Release.md](Docs/03-Build-e-Release.md) e il paragrafo qui sotto), e le
vulnerabilità delle dipendenze di **sviluppo** (`electron-builder`, `vitest`, `vite`), che non
finiscono nell'app distribuita.

## Verificare un installer scaricato

Gli installer nelle Release **non sono firmati**: non c'è un certificato Apple Developer ID né
Authenticode, quindi macOS e Windows mostrano un avviso al primo avvio. Al posto della firma
commerciale ci sono un checksum SHA-256 e, nelle release dell'edizione community,
un'**attestazione di provenienza** (Sigstore, generata dal workflow di release).

```bash
# Provenienza: conferma che il file è uscito da QUESTO repository, da questo
# workflow, a partire da quel commit — cosa che una firma Developer ID non dice.
gh attestation verify <file-scaricato> --repo Galax65/quadra-community

# Integrità: confronta il digest con quello pubblicato accanto agli artefatti.
shasum -a 256 -c SHA256SUMS-macos.txt
```

La firma dice «qualcuno ha pagato un certificato», l'attestazione dice «questo file viene da quel
sorgente».
Se una delle due verifiche fallisce su un file preso dalle Release ufficiali, è una
segnalazione di sicurezza a tutti gli effetti: usa il canale privato qui sopra.

## Come è difeso, oggi

- **Nessuna rete.** Ogni pagina dichiara una CSP in cui non compare alcuno schema `http:`/
  `https:`: le pagine non possono caricare risorse remote né spedire dati fuori. Il processo principale
  fa una sola richiesta, ad **Archicad sullo stesso computer** (`127.0.0.1`), quando lo si collega. Non
  c'è telemetria e non c'è aggiornamento automatico. Un link esterno si apre nel browser di sistema.
- **Renderer isolato.** Electron gira con `sandbox: true`, `contextIsolation: true` e `nodeIntegration: false`;
  il renderer vede solo l'API esposta da [preload.js](preload.js), che non legge file: li chiede a `main.js`.
- **Solo Quadra.** `main.js` ascolta soltanto la sua pagina principale, non apre altre finestre, nega i permessi
  che non usa e ferma ogni richiesta di rete delle pagine ([sicurezza.js](sicurezza.js)). La CSP non ammette
  `eval`: resta `wasm-unsafe-eval`, che serve a leggere gli IFC.
- **PDF non fidati.** Ogni `getDocument()` di pdf.js passa `isEvalSupported: false`: è la
  mitigazione indicata da Mozilla per CVE-2024-4367, che qui conta perché i PDF (cartigli,
  schede tecniche) arrivano da fuori. Il perché la libreria sia ferma alla 3.11.174 è in
  [NOTICE.md](NOTICE.md).
- **File ricevuti.** All'apertura un `.quadra` si controlla: se è rovinato o di un formato sconosciuto non
  si apre, e Quadra porta alle versioni precedenti. Un XPWE, un DXF, un IFC o un foglio di
  calcolo si leggono come dati: non eseguono niente.
- **Server MCP** ([scripts/mcp/](scripts/mcp/LEGGIMI.md)), facoltativo: parla con l'assistente su stdio, non
  apre porte e non va in rete. Non scrive nel lavoro: lascia proposte, che entrano solo se l'utente le
  accetta. Con `QUADRA_LAVORI` legge solo le cartelle indicate.
- **Testi ostili.** Un documento può contenere frasi scritte per dare ordini all'assistente. Quadra non
  può impedire all'assistente di leggerle; può impedire che cambino il lavoro da sole, ed è quello che
  fa. Le proposte si rivedono una per una, con le fonti: guardale con più attenzione se il file viene
  da terzi. Quello che l'assistente legge va al servizio IA che usi.
- **Librerie di terzi congelate.** Le copie in [vendor/](vendor/) non le aggiorna nessun
  gestore di pacchetti: versione e licenza di ciascuna sono in [NOTICE.md](NOTICE.md), ed è
  lì che si guarda quando esce un avviso di sicurezza.
- **Scansione mensile.** [Trivy](.github/workflows/trivy.yml) passa dipendenze, segreti e
  configurazioni il primo di ogni mese; non blocca la CI, i risultati stanno nel log del run.

## Limiti noti

- La CSP ammette `unsafe-inline`: le pagine sono file unici, col codice dentro e i comandi scritti nell'HTML
  (qualche centinaio). Toglierlo vuol dire riscriverli tutti.
- La cartella dello studio e i backup non sono cifrati: chi apre la cartella legge anche le schede dei tecnici.
- Il server MCP, senza `QUADRA_LAVORI`, può leggere un `.quadra` di cui gli si dia il percorso.

Il primo è da stringere: vedi la [ROADMAP](ROADMAP.md).
