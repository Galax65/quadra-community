# 02 — Guida Utente (ELI5)

Questa guida spiega come **usare** Quadra, con parole semplici. Non serve sapere niente di
programmazione. *(Il numero di strumenti e i loro «primi passi» sono generati dal codice:
vedi i blocchi automatici più sotto.)*

Quadra è un programma per il **computo metrico estimativo** e la **contabilità dei lavori
pubblici** (D.Lgs. 36/2023, Allegato II.14): il computo, il contratto, i SAL e le perizie
stanno nello stesso strumento, **Lavoro**, senza ridigitare nulla, e tutto si salva in un unico
file di progetto **`.quadra`**. Vale per le opere pubbliche e per quelle private. Funziona su
Mac, Windows e Linux, senza account e senza internet.

> La guida completa, capitolo per capitolo, è **dentro il programma**: il pulsante **?** nella
> barra di Lavoro, o **F1**. Questa pagina è il riassunto.

## 1. Avviare l'app

- **Mac:** doppio click su `Quadra.app` (di solito in *Applicazioni*).
- **Windows:** doppio click sull'icona Quadra (dopo aver lanciato l'installer una volta).
- **Linux:** il file `.AppImage` (reso eseguibile) o l'archivio `.tar.gz`.

Non c'è login: Quadra si apre **direttamente su Lavoro**, con un progetto vuoto pronto. Il nome
del file si sceglie al primo salvataggio.

## 2. La schermata

- **A sinistra**, la barra laterale di Quadra: in alto l'**albero del lavoro**, in fondo i comandi
  di progetto (**Nuovo**, **Apri**, **Salva**, **Con nome**), **Guida**, tema e **Impostazioni**
  (Aspetto, Backup dati, Centro di controllo per chi amministra, Crediti e Note legali).
- **Al centro**, la pagina aperta: una tappa del lavoro (computo, contratto, SAL, perizia…) o una
  pagina di dati.
- **A destra**, quando serve, l'**elenco prezzi** («≡ Prezzi» nella barra lo apre e lo chiude).

La schermata con le schede degli strumenti (Lavoro, Amministrazione) compare solo se Lavoro non si
può aprire, o tornando alla home con il logo **Quadra** in alto a sinistra.

## 3. Scorciatoie da tastiera

| Tasto | Azione |
|---|---|
| `F1` | Apre la guida (in Lavoro, la sua sezione) |
| `B` | Mostra/nasconde la barra laterale |
| `T` | Cambia tema chiaro/scuro |
| `/` | Nella home, va alla ricerca degli strumenti |
| `Esc` | Chiude finestre, menu e guida |

Nelle **misure**: `Tab` cella accanto, `Invio` riga sotto (dall'ultima ne apre una nuova), `↑ ↓`
stessa colonna, `Esc` annulla la cella, `Alt + ↑ ↓` sposta la riga, `Cmd/Ctrl + Backspace` la
toglie. Si scrivono anche formule: `2x3,5`, `12+250+65`.

## 4. Aspetto e tema

- Il **tema chiaro/scuro** vale per tutto il programma: all'inizio segue il sistema operativo,
  poi si fissa dalla barra laterale o con il tasto `T`.
- Da **Impostazioni → Aspetto** (barra laterale) scegli **palette** colori, **carattere** (di sistema, di default),
  **dimensione del testo**, **densità**, **ombre** e **animazioni**: valgono per tutta la suite.

## 5. Gli strumenti, in breve

<!-- AUTO:tools:list:START -->
<!-- ⚙️ generato da `npm run sync:docs` (fonte: src/hub/data/registry.ts) — NON editare a mano -->
Strumenti: **2** (Quadra v1.5.3).

- **Lavoro** — Dal progetto alla contabilità, in una schermata sola _(beta)_
- **Amministrazione** — Centro di controllo dell'hub _(stabile)_
<!-- AUTO:tools:list:END -->

Come si usano, in pratica:

- **Lavoro** — un lavoro intero in una schermata sola: computo e sue revisioni, contratto,
  SAL, perizie, stato finale e CRE. La sidebar è l'albero del lavoro; ogni tappa si apre nella
  stessa pagina, con la stessa griglia delle voci, lo stesso elenco prezzi a destra e le stesse
  stampe. Il dettaglio è in [07-Un-lavoro-un-modulo.md](07-Un-lavoro-un-modulo.md).
- **Amministrazione** — utenti dello studio, statistiche, manutenzione (solo per chi amministra).

### Lavoro, passo per passo

1. **Dati del lavoro** (in alto nell'albero): prima di tutto **opera pubblica o privata**, poi
   l'anagrafica — oggetto, luogo, CUP e CIG, committente, RUP, tecnici, impresa con sede e
   rappresentante, atti di approvazione e di aggiudicazione. Nel privato CUP, CIG e RUP spariscono.
2. **Contratto, tempi e pagamenti**: numero e data del contratto; consegna, giorni utili,
   sospensioni e proroghe (anche più d'una) con il termine vigente, ultimazione; anticipazione,
   ritenuta, penale, IVA; revisione dei prezzi e DURC (pubblico); dichiarazioni di chiusura.
3. **Il computo**: «＋ Nuovo computo…» (PFTE, definitivo, esecutivo) o «⇩ Importa un computo
   XPWE…». Voci dall'elenco prezzi a destra o «＋ Voce libera»; misure come nel foglio di computo;
   categorie e WBS, quadro economico. «✓ Consegna il progetto…» chiude la revisione (è la consegna
   degli elaborati, non dei lavori); per cambiarla, «＋ Nuova revisione…».
4. **Gara**: la lista delle lavorazioni da compilare (Excel senza prezzi), i preventivi da file e
   il confronto voce per voce.
5. **Contratto**: «→ Contratto…» con il ribasso d'asta o a prezzi unitari: nasce già in vigore,
   e si apre il SAL n. 1.
   Un lavoro privato senza computo parte da «＋ Contabilità senza computo…».
6. **SAL**: l'eseguito a tutto il SAL, misure o quota dei lavori a corpo; ogni SAL riparte dalle
   misure del precedente, e le misure nuove formano una nuova partita del libretto. «✓ Emetti…»
   lo chiude. La contabilità di un altro programma entra con «⇩ Importa una contabilità XPWE…».
7. **Perizia di variante**: «＋ Perizia di variante…», i nuovi prezzi (NP), il confronto con il
   contratto e il quinto d'obbligo; «✓ Approva…» la rende vigente.
8. **Chiusura**: «⚑ SAL finale…» (stato finale, senza certificato), conto finale, «＋ CRE…»
   con la relazione sul conto finale (pubblico). Il saldo, ritenute comprese, è lo stesso in tutti
   gli atti.
9. **Documenti del lavoro** (CANTIERE): verbali di consegna, sospensione, ripresa, proroga e
   ultimazione, atti di perizia, ordini di servizio. Tutti **facoltativi**, in anteprima o in
   **Word**; le premesse ripercorrono la cronologia con i termini.
10. **Cantiere**: giornale dei lavori, liste in economia, registro degli atti; nel pubblico anche
    riserve e scadenziario.

**Le stampe** stanno sotto ogni tappa, nell'albero, e in «⎙ Stampa…»: PDF/A, Word, OpenDocument,
Excel. «Aa Opzioni» nell'anteprima cambia foglio e contenuto. Una tappa non chiusa stampa in bozza.

**Il tasto destro** funziona ovunque: sulle tappe dell'albero, sulla pagina, sulle voci, sulle
righe di misura e sull'elenco prezzi.

**I prezzari** non sono nel programma: si importano dall'elenco prezzi, scheda *Prezzario* →
«⇩ Importa un prezzario…» (XML o .xlsx regionale, XPWE, listino .xlsx, CSV del Cratere) e restano
nell'archivio. La ricerca trova anche le parole simili e le abbreviazioni.

## 5bis. Primi passi (tour guidato)

Al primo accesso parte da solo un breve **tour guidato** (skippabile). Lo riapri quando vuoi dal
bottone **Guida** (barra laterale nell'hub, o `? Guida` in alto in ogni tool) → **Rivedi il tour**.

<!-- AUTO:tours:coverage:START -->
<!-- ⚙️ generato da `npm run sync:docs` (fonte: src/hub/data/tour.ts + src/tools/*/data/tour.ts) — NON editare a mano -->
Hanno un tour guidato (▶ nell'hub) e i "primi passi" qui sotto: .

Non ancora coperti da un tour: Lavoro · Amministrazione.
<!-- AUTO:tours:coverage:END -->

I "primi passi" qui sotto **sono** gli step di quei tour: stessa fonte, nessuna doppia scrittura.

**Home**

<!-- AUTO:guide:home:START -->
<!-- ⚙️ generato da `npm run sync:docs` (fonte: src/hub/data/tour.ts) — NON editare a mano -->
- **Benvenuto in Quadra** — È il programma per il computo metrico e la contabilità dei lavori, pubblici e privati: un lavoro intero, dal computo alla chiusura, sta in Lavoro e in un solo file .quadra.
- **Cerca uno strumento** — Digita per filtrare l’elenco qui sotto, o premi / per metterti subito a fuoco sulla ricerca.
- **Gli strumenti** — Lavoro, dal computo alla chiusura, e, per chi amministra, Amministrazione. Clicca una scheda per aprirla: di solito Quadra si apre già su Lavoro.
- **Progetto Quadra** — Salva e apri il lavoro in un file .quadra; "Nuovo" riparte da zero. Mentre lavori, ogni minuto Quadra tiene una copia di recupero.
- **La Guida resta sempre qui** — Da qui (o con F1) apri il manuale completo e rivedi questo tour quando vuoi. In Lavoro, il pulsante ? apre la sua guida.
<!-- AUTO:guide:home:END -->

## 6. Da dove entrano i dati (il flusso)

- **XPWE** — un computo, un elenco prezzi, una contabilità con le misure datate, una perizia:
  «Lavoro» li importa ognuno nella sua tappa, e con un XPWE si confrontano i totali di un SAL.
- **Prezzari** — dall'archivio del programma, condiviso da tutti i lavori.
- **Altro progetto** — gli articoli di un altro lavoro, con il loro prezzo, dalla scheda
  *Altro progetto* dell'elenco prezzi.

## 7. Il Progetto Quadra (file `.quadra`)

In fondo alla barra laterale:

- **Nuovo** — riparte da zero.
- **Apri** — riprende un file `.quadra` (anche i vecchi `.ehub`).
- **Salva** / **Con nome** — scrive tutto il lavoro in un unico file: elenco prezzi con le sole
  voci usate (non i prezzari interi), misure, categorie, WBS, quadro economico, contabilità, atti.

Mentre ci sono modifiche non salvate, ogni minuto Quadra scrive una **copia di recupero**: se il
programma si chiude male, al riavvio chiede se ripristinarla. Libreria delle voci, analisi,
modelli di struttura, dati dello studio (intestazione e logo) e prezzari importati sono dello
studio: si spostano su un altro computer da *Impostazioni → Backup dati* (un file `.json`).
I lavori si spostano copiando i loro file `.quadra`.

## 8. I miei dati si salvano? Servono account o internet?

Gli strumenti lavorano sui file che apri tu (prezzari .xlsx/XML, XPWE, PDF, `.quadra`). Le preferenze (tema,
aspetto, utenti locali, ultimo stato) restano **sul tuo computer**: non viene inviato niente su
internet e **non serve un account** cloud per usare l'app.

## 9. "L'app dice che è danneggiata / Windows mi avvisa"

Non è rotta: è solo che l'app **non è firmata digitalmente**.
- **Mac** ("è danneggiata"): vedi la soluzione in [doc 05](05-Manutenzione-e-Troubleshooting.md#mac).
- **Windows** (avviso SmartScreen): clicca *Ulteriori informazioni → Esegui comunque*.

Se costruisci l'app **in locale** (vedi doc 03) il problema non compare proprio.

---

➡️ Prossimo: [03 — Build e Release](03-Build-e-Release.md)
