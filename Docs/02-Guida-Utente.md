# 02 — Guida Utente (ELI5)

Questa guida spiega come **usare** Quadra, con parole semplici. Non serve sapere niente di
programmazione. *(Il numero di strumenti e i loro «primi passi» sono generati dal codice:
vedi i blocchi automatici più sotto.)*

Quadra è un programma per il **computo metrico estimativo** e la **contabilità dei lavori
pubblici** (D.Lgs. 36/2023, Allegato II.14): il computo, il contratto, i SAL e le perizie
stanno nello stesso programma, senza ridigitare nulla. Tutto si salva in un unico
file di progetto **`.quadra`**. Vale per le opere pubbliche e per quelle private. Funziona su
Mac, Windows e Linux, senza account e senza internet.

> La guida completa, capitolo per capitolo, è **dentro il programma**: **Guida** nella barra
> laterale, il pulsante **?** in alto a destra, o **F1** (apre la sezione della pagina aperta). Questa pagina è il riassunto.

## 1. Avviare l'app

- **Mac:** doppio click su `Quadra.app` (di solito in *Applicazioni*).
- **Windows:** doppio click sull'icona Quadra (dopo aver lanciato l'installer una volta).
- **Linux:** il file `.AppImage` (reso eseguibile) o l'archivio `.tar.gz`.

Non c'è login: Quadra si apre sulla **pagina iniziale**. A sinistra **I tuoi lavori**: i recenti, e «⇪ Apri un lavoro…». A destra una domanda sola:

| Che cosa devi fare | Per |
|---|---|
| **Trova** | sai già che cosa ti serve: un PSC, una CILA, un SAL. Scrivi il nome |
| **Un'opera pubblica…** | il Codice dei contratti, dalla fase del tuo incarico |
| **Un lavoro privato…** | senza gara, dalla pratica edilizia all'agibilità; il computo è facoltativo |
| **Solo computo o parcella…** | un computo nuovo o da XPWE, una parcella, il computo di contratto da XPWE, la contabilità senza computo, i costi della sicurezza, l'esempio |

Avviato il lavoro si apre il suo **Riepilogo**: che cosa stavi facendo, che cosa manca, che cosa scade. Ogni
riga porta alla pagina dove si scrive.

Un file tiene accese solo le parti che servono. Le altre si aggiungono con «＋ Aggiungi a questo file…», nella
barra laterale: trovano i dati che ci sono già. Spegnere una parte la nasconde, non cancella niente. Il primo
«Salva» chiede il nome del file e dove metterlo.

## 2. La schermata

- **In alto**, le **tab**: Riepilogo, Progetto, Contratto, Cantiere, Chiusura. C'è solo quella
  che serve al lavoro e al tuo incarico; un file con una cosa sola non ne ha.
- **A sinistra**, la barra laterale di Quadra. In alto i comandi del file (**Nuovo**, **Apri**, **Salva**,
  **Con nome**), se il lavoro è da salvare e dove sta, e il campo **Trova**. Poi le
  voci della tab aperta: i computi, i prezzi, i SAL. In fondo **Impostazioni**, il tuo nome e il tema.
  Nelle impostazioni:
  Aspetto, Il mio studio, Backup dati, Versioni precedenti, Regole dei controlli, Centro di controllo per chi amministra, Crediti e Note legali.
- **Al centro**, la pagina aperta: una tappa del lavoro (computo, contratto, SAL, perizia…) o una
  pagina di dati.
- **A destra**, quando serve, l'**elenco prezzi** («≡ Prezzi» nella barra lo apre e lo chiude).

La schermata con le schede degli strumenti (Lavoro, Amministrazione) compare solo se Lavoro non si
può aprire, o tornando alla home con il logo **Quadra** in alto a sinistra.

## 3. Scorciatoie da tastiera

| Tasto | Azione |
|---|---|
| `F1` | Apre la guida (sulla sezione della pagina aperta) |
| `B` | Mostra/nasconde la barra laterale |
| `T` | Cambia tema chiaro/scuro |
| `⌘K` / `Ctrl+K` | Apre «Trova»: un documento, una pagina o un comando per nome, o l'elenco dalla A alla Z |
| `/` | Va al campo «Trova» della barra |
| `⌘N` `⌘O` `⌘S` `⇧⌘S` (`Ctrl` su Windows) | Nuovo, Apri, Salva, Salva con nome |
| `Esc` | Chiude quello che è aperto sopra la pagina: anteprima di stampa, finestra, menu, guida. |

Nelle **misure**: `Tab` cella accanto, `Invio` riga sotto (dall'ultima ne apre una nuova), `↑ ↓`
stessa colonna, `Esc` annulla la cella, `Alt + ↑ ↓` sposta la riga, `Cmd/Ctrl + Backspace` la
toglie. Si scrivono anche formule: `2x3,5`, `12+250+65`.

## 4. Aspetto e tema

- Il **tema chiaro/scuro** vale per tutto il programma: all'inizio segue il sistema operativo,
  poi si fissa dalla barra laterale o con il tasto `T`.
- Da **Impostazioni → Aspetto** (barra laterale) scegli **palette** colori, **carattere** (di sistema, di default),
  **dimensione del testo**, **densità**, **ombre** e **animazioni**: valgono per tutta la suite.
  La densità **compatta** riporta la griglia ai caratteri e alle righe più fitte di prima.
- **Le colonne della griglia** si nascondono col tasto destro sull'intestazione, o da «⋯ Altro › Colonne…». I conti
  non cambiano, e le stampe hanno sempre tutte le colonne.
- Il **nome in fondo** alla barra è quello di chi firma: un clic apre i dati del tecnico.

## 5. Gli strumenti, in breve

<!-- AUTO:tools:list:START -->
<!-- ⚙️ generato da `npm run sync:docs` (fonte: src/hub/data/registry.ts) — NON editare a mano -->
Strumenti: **2** (Quadra v2.10.0).

- **Lavoro** — Dal progetto alla contabilità, in una schermata sola _(beta)_
- **Amministrazione** — Centro di controllo dell'hub _(stabile)_
<!-- AUTO:tools:list:END -->

Come si usano, in pratica:

- **Lavoro** — un lavoro intero in una schermata sola: computo e sue revisioni, contratto,
  SAL, perizie, stato finale e CRE. Le tab in alto dicono in che momento sei; ogni tappa si apre nella
  stessa pagina, con la stessa griglia delle voci, lo stesso elenco prezzi a destra e le stesse
  stampe. Il dettaglio è in [07-Un-lavoro-un-modulo.md](07-Un-lavoro-un-modulo.md).
- **Amministrazione** — utenti dello studio, statistiche, manutenzione (solo per chi amministra).

### Lavoro, passo per passo

1. **Dati del lavoro** (in alto nell'albero): prima di tutto **opera pubblica o privata** e
   **il mio incarico** (tutto, solo il progetto, solo la direzione dei lavori, solo la sicurezza:
   si vedono solo le fasi che servono), poi l'anagrafica — codice del progetto, oggetto, luogo, CUP e CIG, committente, RUP, tecnici, impresa con sede e
   rappresentante, atti di approvazione e di aggiudicazione. Nel privato CUP, CIG e RUP spariscono.
2. **Contratto, tempi e pagamenti**: numero e data del contratto; consegna, giorni utili,
   sospensioni e proroghe (anche più d'una) con il termine vigente, ultimazione; anticipazione,
   ritenuta, penale, IVA; revisione dei prezzi e DURC (pubblico); dichiarazioni di chiusura.
3. **Il computo**: «＋ Nuovo computo…» (PFTE, definitivo, esecutivo) o «⇩ Importa un computo
   XPWE…». Voci dall'elenco prezzi a destra o «＋ Voce libera»; misure come nel foglio di computo;
   categorie e WBS. «⌸ Quadro economico…» con le somme a disposizione a righe libere (anche in
   percentuale, e l'IVA per categoria; totale fisso con le righe per differenza) e i
   **corrispettivi professionali** dell'All. I.13, o il compenso di un incarico privato o di una consulenza d'ufficio, in una o più parcelle;
   **cronoprogramma** dal computo (fasi, durate, Gantt) e riepilogo per il PSC. Il computo può
   nascere anche dal **modello BIM** (IFC o Archicad) o dalle **misure su una tavola PDF**.
   «✓ Chiudi la revisione…» congela il computo; per cambiarlo, «＋ Nuova revisione…».
4. **Gara**: la lista delle lavorazioni da compilare (Excel senza prezzi), i preventivi da file e
   il confronto voce per voce.
5. **Contratto**: «→ Contratto…» con il ribasso d'asta o a prezzi unitari: nasce già in vigore,
   e si apre il SAL n. 1.
   Un lavoro privato senza computo parte da «＋ Contabilità senza computo…».
6. **SAL**: l'eseguito a tutto il SAL, misure o quota dei lavori a corpo; ogni SAL riparte dalle
   misure del precedente, e le misure nuove formano una nuova partita del libretto. «✓ Emetti…»
   lo chiude. La contabilità di un altro programma entra con «⇩ Importa una contabilità XPWE…».
7. **Perizia di variante**: «＋ Perizia di variante…», i nuovi prezzi (NP), il confronto con il
   contratto e, nel pubblico, i limiti dell'art. 120 (quinto d'obbligo, 15%, 50%); «✓ Approva…»
   la rende vigente.
8. **Chiusura**: «⚑ SAL finale…» (stato finale, senza certificato), conto finale, «＋ CRE…»
   con la relazione sul conto finale (pubblico). Il saldo, ritenute comprese, è lo stesso in tutti
   gli atti.
10. **Cantiere**: giornale dei lavori, liste in economia, registro degli atti; nel pubblico anche
    riserve e scadenziario.

**I controlli** si fanno da soli mentre lavori. In basso a sinistra Quadra dice quante cose ci sono da
correggere e da guardare; un clic apre il pannello al posto dell'elenco prezzi. Ogni avviso dice perché, e
porta alla voce giusta. Se va bene così, si chiude con una nota: resta nel lavoro, e torna se i dati
cambiano. Prima della consegna un riepilogo dice che cosa resta aperto. Quadra non corregge niente da sé.
«⇄ Confronta con un'altra revisione…», in «⋯ Altro», dice che cosa è cambiato, con l'effetto in euro.
**Le stampe** stanno sotto ogni tappa, nell'albero, e in «⎙ Stampa…»: PDF/A, Word, OpenDocument,
Excel. «Aa Opzioni» nell'anteprima cambia foglio e contenuto. Una tappa non chiusa stampa in bozza.

### La carta intestata e i modelli dello studio

I modelli stanno nella **cartella dei modelli dello studio** (`Documenti/Modelli di Quadra`, o
quella scelta), che si apre da **Dati del lavoro → Tecnico → «Apri la cartella dei modelli…»**.

- **Carta intestata**: un Word chiamato esattamente `Carta intestata.docx`, con intestazione e
  logo dello studio e `{{contenuto}}` nel corpo, dove va il testo. **Tutti i documenti** che
  escono da Quadra ci escono sopra: le stampe di Lavoro
  (computo, elenco prezzi, quadro economico, SAL, registri, certificati), in PDF e in Word.
  I campi di Word del piè e dell'intestazione si aggiornano: numero di pagina, data di oggi. Quadra ne copia uno di partenza la prima volta: si sostituisce col
  proprio, con lo stesso nome.
- **La carta di ogni tecnico**: `Carta intestata - Nome Cognome.docx`, nella stessa cartella, vale per i lavori
  che firma lui. La prepara «Prepara la sua carta…» in *Dati del lavoro → Tecnico*; chi non l'ha usa quella dello studio.
- **I campi** si scrivono fra doppie graffe nell'intestazione e nel piè della carta: `{{oggetto}}`, `{{committente}}`, `{{tecnico.firma}}`, `{{oggi}}`.

**Il tasto destro** funziona ovunque: sulle tappe dell'albero, sulla pagina, sulle voci, sulle
righe di misura e sull'elenco prezzi.

**I prezzari** non sono nel programma: si importano dall'elenco prezzi, scheda *Prezzario* →
«⇩ Importa un prezzario…» (XML o .xlsx regionale, XPWE, listino .xlsx, CSV del Cratere) e restano
nell'archivio. La ricerca trova anche le parole simili e le abbreviazioni.

## 5bis. Primi passi (tour guidato)

Al primo accesso parte da solo un breve **tour guidato** (skippabile). Lo riapri quando vuoi dal
bottone **Guida** (barra laterale nell'hub, o `? Guida` in alto in ogni tool) → **Rivedi il tour**.

<!-- AUTO:tours:coverage:START -->
<!-- ⚙️ generato da `npm run sync:docs` (fonte: TOURS in scripts/sync-docs.ts) — NON editare a mano -->
Hanno un tour guidato e i "primi passi" qui sotto: Lavoro.

Non ancora coperti da un tour: Amministrazione.
<!-- AUTO:tours:coverage:END -->

I "primi passi" qui sotto **sono** gli step di quei tour: stessa fonte, nessuna doppia scrittura.

**Home**

<!-- AUTO:guide:home:START -->
<!-- ⚙️ generato da `npm run sync:docs` (fonte: src/hub/data/tour.ts) — NON editare a mano -->
- **Benvenuto in Quadra** — È il programma per il computo metrico e la contabilità dei lavori, pubblici e privati: un lavoro intero, dal computo alla chiusura, sta in un solo file .quadra.
- **Trova** — Scrivi qui che cosa cerchi: un documento, una pagina, un comando. I risultati escono sotto; ⌘K (Ctrl+K su Windows) apre la finestra, con l'elenco dalla A alla Z.
- **Il tuo lavoro** — Da qui si torna al lavoro e, per chi amministra, all'Amministrazione. Di solito Quadra si apre già sul lavoro: le tab in alto ne seguono i momenti, dal progetto alla chiusura.
- **Il file del lavoro** — Salva e apri il lavoro in un file .quadra; "Nuovo" riparte da zero. Sotto vedi se c’è qualcosa da salvare e dove sta il file. Mentre lavori, ogni minuto Quadra tiene una copia di recupero.
- **La Guida resta sempre qui** — Da qui (o con F1) apri il manuale completo e rivedi questo tour quando vuoi. In cima a ogni computo, il pulsante ? apre la sua guida.
<!-- AUTO:guide:home:END -->

**Lavoro** — dalla pagina iniziale, «Solo computo o parcella…»: *Il computo d'esempio* mostra i primi
cinque passi, *L'esempio fino al primo SAL* gli altri sei, dal computo chiuso al SAL. Partono solo da lì.

<!-- AUTO:guide:lavoro:START -->
<!-- ⚙️ generato da `npm run sync:docs` (fonte: src/tools/lavoro/passi-esempio.ts) — NON editare a mano -->
- **La voce** — Codice e descrizione vengono dall’elenco prezzi. Sotto la descrizione trovi categoria e comandi della voce; col tasto destro ci sono tutti gli altri.
- **Le misure** — Si scrivono come in un foglio di calcolo: Invio passa alla casella accanto, le frecce alla riga sotto. SOMMANO fa la quantità e l’importo; in fondo alla pagina c’è il totale.
- **I prezzi** — Da qui apri a destra il prezzario e l’elenco del lavoro, e con «＋» porti una voce nel computo.
- **Il prossimo passo** — Questa riga dice la cosa più utile da fare adesso, guardando lo stato del lavoro. Si può nascondere.
- **Controlla, stampa, consegna** — I comandi della pagina stanno sempre qui, nello stesso ordine; quelli rari sono in «⋯ Altro». Per trovarne uno per nome scrivi in «Trova», nella barra a sinistra.
- **Il computo chiuso** — Finito il computo, «✓ Chiudi la revisione…»: da lì si legge e si stampa, non si modifica più. In questo esempio è già fatto.
- **Il contratto** — Sul computo chiuso compare «→ Contratto…»: voci e prezzi del computo diventano quelli del contratto, che è subito in vigore.
- **Il ribasso** — Con «% Ribasso…» si corregge il ribasso d’asta finché nessun SAL è emesso. Si toglie dai lavori, mai dalla sicurezza.
- **Il primo SAL** — Dal contratto, «＋ SAL n. 1…» apre lo stato di avanzamento. Le voci sono quelle del contratto: si misura quanto è stato eseguito, con le righe del computo.
- **Quanto vale** — In fondo c’è l’importo del SAL, che cambia mentre scrivi le misure.
- **Emetti e stampa** — «⎙ Stampa…» prepara libretto, registro, SAL e certificato. «✓ Emetti…» chiude il SAL; poi si apre il successivo, che riparte da queste misure.
<!-- AUTO:guide:lavoro:END -->

## 6. Da dove entrano i dati (il flusso)

- **XPWE** — un computo, un elenco prezzi, una contabilità con le misure datate, una perizia:
  «Lavoro» li importa ognuno nella sua tappa, e con un XPWE si confrontano i totali di un SAL.
- **Prezzari** — dall'archivio del programma, condiviso da tutti i lavori.
- **Altro progetto** — gli articoli di un altro lavoro, con il loro prezzo, dalla scheda
  *Altro progetto* dell'elenco prezzi.

## 7. Il Progetto Quadra (file `.quadra`)

In alto nella barra laterale:

- **Nuovo** — riparte da zero.
- **Apri** — riprende un file `.quadra` (anche i vecchi `.ehub`).
- **Salva** / **Con nome** — scrive tutto il lavoro in un unico file: elenco prezzi con le sole
  voci usate (non i prezzari interi), misure, categorie, WBS, quadro economico, contabilità, atti.

Un punto su **Salva** e la scritta «Da salvare» dicono che ci sono modifiche; a lavoro salvato leggi l'ora e la
cartella del file.

Mentre ci sono modifiche non salvate, ogni minuto Quadra scrive una **copia di recupero**: se il
programma si chiude male, al riavvio chiede se ripristinarla.

**Versioni precedenti** (app desktop, *Impostazioni → Versioni precedenti…*). A ogni «Salva»
Quadra tiene una copia datata del lavoro: le 10 più recenti, una al giorno per 30 giorni, una al
mese. Si guardano in sola lettura e si ripristinano in un file nuovo, accanto al lavoro: quello di
adesso non si tocca. La cartella delle copie si sceglie; se non risponde, la copia va sul computer
e Quadra lo dice.
**All'apertura** Quadra controlla che il file sia intero e che questa versione lo capisca, e mette
nello storico il file com'è, prima di convertirlo.

**Regole dei controlli** (*Impostazioni → Regole dei controlli*): lo studio le accende, le spegne e
ne cambia le soglie.
**Il mio studio** (*Impostazioni → Il mio studio*): in una pagina studio e logo, tecnici, modelli, regole dei
controlli e da che cosa parte un lavoro nuovo (prezzario, normativa, incarico, codice della commessa).
Un codice `{aa}-{nnn}` propone 26-001, 26-002… e ricomincia ogni anno.
- **I tecnici**: ogni lavoro può averne uno diverso. In *Dati del lavoro → Tecnico* si sceglie chi firma: la scelta
  sta nel `.quadra` e vale su ogni computer, i dati della persona restano nelle schede dello studio. Senza una scelta
  firma il tecnico del computer; se una scheda manca, esce il nome e il resto è da completare.
- **La cartella comune** (app desktop), per esempio `Condivisione/Quadra` sul NAS: contiene `Studio di Quadra` (i dati
  qui sotto) e `Modelli`. Si sceglie una volta per computer, la stessa per tutti. Quello che c'è già si riconosce,
  quello che manca nasce lì; niente si sposta. «Prova la cartella» controlla che si legga, si scriva e che un file lo
  prenda uno alla volta.
- **La cartella dei lavori** (app desktop), per esempio `Lavori`: quella che contiene i lavori, ognuno nella sua
  cartella. Da lì partono «Apri» e il primo «Salva», che chiede dove mettere il `.quadra`: per esempio in
  `Lavori/FSC4 appartamenti/0-Quadra`. Quadra non crea cartelle da sé.- **I dati dello studio** (app desktop): libreria delle voci, analisi, modelli di struttura, regole, tecnici,
  schemi di stampa. È in «Documenti/Studio di Quadra»; per averla uguale su più computer mettila su un disco
  condiviso e scegli la stessa su ognuno. Se due cambiano la stessa cosa vale quella della cartella, e l'altra
  va in «Da parte». Se la cartella non risponde si lavora con la copia del computer.
- **Backup automatico**: una copia a parte, fatta da sola quando qualcosa cambia, coi prezzari importati. Scegli
  un altro disco. «Riprendi una copia…» unisce quello che manca, o rimette tutto com'era.
- **Schemi di stampa**: dall'anteprima, «Opzioni», «Salva come schema…».


**Archivio del lavoro…** (menu *File*, o ⌘K): uno zip col lavoro salvato, i suoi documenti e `ELENCO.txt` con
l'impronta di ogni file. Per riprenderlo si estrae e si apre il `.quadra`.

Senza cartella condivisa, i dati dello studio e i prezzari importati si spostano su un altro computer da
*Impostazioni → Backup dati* (un file `.json`).
I lavori si spostano copiando i loro file `.quadra`.

**Lavorare in più persone sullo stesso lavoro.** Se i lavori stanno in una cartella condivisa
dello studio (un NAS o un server; non Dropbox o iCloud), chi apre un lavoro lo prende **in
modifica**. Un collega che lo apre dopo lo vede occupato («lo ha in modifica Anna, sul computer
STUDIO-1, da oggi alle 10:32») e lo apre **in sola lettura**: una striscia in alto lo ricorda, il
lavoro si aggiorna da solo ogni volta che Anna salva, e «Salva» propone solo una copia. Quando
Anna chiude il lavoro, la striscia offre «Prendilo in modifica». Se il computer di Anna si è spento
senza chiudere, dopo tre minuti il lavoro è di nuovo libero; si può anche prenderlo comunque, e
Anna passa in sola lettura. Se un collega ha salvato il lavoro mentre il tuo computer era in stop o
scollegato, Quadra se ne accorge e non sovrascrive il suo file: puoi salvare le tue modifiche come copia
o rileggere il suo. Il nome che compare è quello della scheda del tecnico.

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
