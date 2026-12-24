# 11 — L'assistente IA (server MCP)

Quadra si può collegare all'assistente di intelligenza artificiale che usi già (Claude, un
modello sul tuo computer con LM Studio, Cursor…). L'assistente legge il lavoro aperto, cerca nei
prezzari, controlla che cosa manca e che cosa non torna, e **propone**: voci e analisi, misure,
dati del lavoro, correzioni all'elenco prezzi, cronoprogramma, atti e registri di cantiere. Niente entra nel lavoro finché non lo
accetti tu.

Per chi sviluppa, il funzionamento interno è in [scripts/mcp/LEGGIMI.md](../scripts/mcp/LEGGIMI.md).

---

## 1. Che cos'è, e che cosa non è

- **Facoltativo.** Quadra funziona per intero senza assistente, in locale, senza limitazioni:
  ogni comando si fa a mano. Il collegamento si fa e si toglie con un clic.
- **Locale.** Il collegamento usa il protocollo **MCP** (Model Context Protocol): un piccolo
  programma, il *server di Quadra*, viaggia dentro l'app e lo avvia l'assistente sul tuo
  computer. Non apre porte, non va in rete, non chiede chiavi né account.
- **Propone, non scrive.** Il server non modifica mai il file del lavoro: lascia le proposte in
  una cartella di scambio, e Quadra le mostra al loro posto, ognuna col valore di adesso e quello
  proposto. Prima le prova: se una non si può applicare lo dice e spegne «Accetta».
- **Le regole sono quelle di Quadra.** Una proposta accettata passa dagli stessi comandi che
  useresti a mano: un articolo del prezzario non cambia prezzo, una perizia non tocca il prezzo di
  contratto, un SAL emesso non si modifica, nel privato non ci sono riserve. Prezzi e descrizioni
  vengono dal prezzario o dall'elenco del lavoro, mai dall'assistente.
- **Non firma e non emette.** Emettere un SAL, consegnare una revisione, approvare una perizia,
  emettere i documenti restano tuoi.

> **Dove vanno i dati.** Quello che l'assistente legge (il lavoro aperto, i file che gli dai) va
> al servizio IA che usi, con le sue condizioni. Per un lavoro riservato usa un modello che gira
> sul tuo computer (LM Studio), o non collegare l'assistente. Quadra non manda niente da sé.

## 2. Quali assistenti

| Assistente | Come si collega |
|---|---|
| **Claude** (app per il computer) | Con un clic da Quadra; poi chiudi e riapri Claude. |
| **LM Studio** (modelli sul computer) | Con un clic. Tutto resta sul computer; serve un modello che sappia usare gli strumenti. |
| **Cursor**, **Windsurf** | Con un clic; si attivano dalle loro impostazioni MCP. |
| Claude Code, Gemini, altri programmi MCP | «Un altro assistente»: si copia la configurazione. |
| ChatGPT | Per ora no: si collega solo a server in rete, non a un programma sul computer. |

## 3. La configurazione iniziale

1. **Installa l'assistente** e aprilo una volta (per LM Studio, scarica un modello con il
   supporto agli strumenti).
2. In Quadra: barra laterale › **Impostazioni › Assistente IA**. Il pannello elenca gli
   assistenti con il loro stato: «Non collegato», «Collegato», «Collegato a un'altra copia di
   Quadra».
3. **«Collega»** accanto all'assistente. Quadra scrive la voce `quadra` nel file di
   configurazione dell'assistente, ne tiene una copia com'era (`….prima-di-quadra`) e non tocca un
   file che non sa leggere.
4. **Chiudi e riapri l'assistente**: fra i suoi strumenti compare `quadra`.
5. **Prova**: con un lavoro aperto in Quadra, chiedi «Quali prezzari ha Quadra?» o «Leggi il lavoro
   aperto e dimmi che cosa manca». Alla prima richiesta concedi all'assistente l'uso degli
   strumenti di Quadra.
6. Dopo un aggiornamento di Quadra, se il pannello dice «Collegato a un'altra copia di Quadra»,
   premi **«Aggiorna»**. Poi chiudi e riapri l'assistente: finché resta aperto usa il server di prima.

Nello stesso pannello, **«Stato del collegamento»** dice la versione di Quadra, gli assistenti aperti con la
versione del loro server (e avvisa se non coincidono), il lavoro aperto e se è salvato, i prezzari che
l'assistente vede, le proposte da rivedere e che cosa da lì non si può leggere.

**«Scollega»** toglie solo la voce di Quadra; il resto della configurazione dell'assistente resta.

### Un altro assistente, a mano

**«Un altro assistente» › «Copia la configurazione»** mette negli appunti la voce da incollare
nelle impostazioni MCP dell'assistente, con i percorsi del tuo computer:

```json
{ "mcpServers": { "quadra": {
    "command": "…/Quadra.app/Contents/MacOS/Quadra",
    "args": ["…/mcp/quadra-mcp.cjs"],
    "env": { "ELECTRON_RUN_AS_NODE": "1",
             "QUADRA_DATI": "…/cartella dati di Quadra",
             "QUADRA_PREZZARI": "…/prezzari" } } } }
```

- `QUADRA_DATI` — la cartella dati di Quadra: di lì passano il lavoro aperto e le proposte.
- `QUADRA_PREZZARI` — la cartella dei prezzari installati.
- `QUADRA_LAVORI` — facoltativa, da aggiungere a mano: le cartelle dei lavori leggibili anche a
  Quadra chiusa (separate da `:`, su Windows da `;`); se c'è, fuori da lì non si leggono file.

Poi spunta **«Ho collegato un altro assistente»**: da lì Quadra prepara la fotografia del lavoro
aperto.

## 4. Come lavora

- **Il lavoro aperto.** Con un assistente collegato, ogni finestra lascia la fotografia del suo
  lavoro nella cartella dati, un secondo dopo l'ultima modifica: l'assistente legge quello che vedi,
  anche non salvato. Chiusa la finestra, la fotografia sparisce; senza assistente collegato non si
  scrive niente. Con più finestre, vale quella usata per ultima.
- **Le proposte** arrivano a pacchetti, ognuno con un titolo e le fonti. Quadra avvisa («…propone
  4 cose: le trovi in Lavoro…») e apre il primo posto in cui rivederle.
- Ogni voce nuova dice **dove va**: categoria, WBS e oneri della sicurezza («→ Pavimentazioni · WBS
  01.02»). Se il computo le usa e l'assistente non le ha indicate, è scritto; se la categoria non c'è
  ancora, è segnata «(nuova)». Le modifiche dicono il numero d'ordine della voce, quello della griglia.
- **Rivedere.** Ogni riga dice che cosa c'è adesso e che cosa diventa, con le fonti e gli avvisi
  («da verificare»). «✓ Accetta», «✕», «✓ Accetta tutto». Una proposta che dipende da un'altra
  dello stesso pacchetto dice «Si accetta dopo…».
- **L'effetto e i doppioni.** Dove cambia un importo, la proposta dice di quanto; se due pacchetti toccano la
  stessa cosa lo segnala. Un pacchetto corretto può prendere il posto di quello di prima.
- Le proposte **restano nel lavoro** (nel file `.quadra`) finché non le accetti o le scarti.
- **Quadra chiuso**: l'assistente legge un file `.quadra` che gli indichi, ma le proposte arrivano
  solo con il lavoro aperto.

| Proposta | Dove si rivede |
|---|---|
| Voci nuove, con analisi, misure dalle tavole | Sopra la griglia del computo |
| Modifiche a voci che ci sono (quantità, misure, categoria, togliere) | Sopra il computo della revisione aperta o della perizia |
| Correzioni all'elenco prezzi | Sopra il computo; il cambio resta nello storico del prezzo |
| Righe delle somme a disposizione del QE | Sopra il computo |
| Dati del lavoro | In testa ai Dati del lavoro |
| Cronoprogramma | In testa alla pagina del cronoprogramma |
| Eseguito del SAL in bozza | Sopra il libretto del SAL |
| Atti di cantiere e completamenti degli atti | In testa a Contratto, tempi e pagamenti |
| Giornale, liste in economia, riserve | In testa alla pagina del registro |


## 5. Gli strumenti

Quelli che **leggono** non cambiano niente; quelli che cominciano con `proponi_` mandano proposte,
e `ritira_proposta` ne toglie una mandata per errore.

| Strumento | A che cosa serve |
|---|---|
| `stato_quadra` | lo stato del collegamento: versioni, lavoro aperto, prezzari, proposte in attesa, che cosa non si legge |
| `leggi_lavoro` | il lavoro: dati, normativa, prezzari, revisioni, SAL |
| `campi_lavoro`, `controlla_lavoro` | i campi e quelli vuoti; che cosa manca e che cosa non torna |
| `confronta_revisioni` | due revisioni a confronto, voce per voce, con l'effetto in euro |
| `voci_simili` | le voci che somigliano a una del computo: doppioni, o la voce di prezzario al posto di un nuovo prezzo |
| `leggi_modello` | il modello BIM: piani, categorie, materiali, elementi senza voce, voci che le regole darebbero |
| `parte_lavoro` | una parte per intero: contabilità, QE, SAL, elenco prezzi, analisi, atti, cronoprogramma… |
| `riepilogo_computo`, `voci_computo`, `cerca_elenco_prezzi` | il computo per categoria, le voci (anche con le righe di misura), gli articoli del lavoro |
| `elenco_prezzari`, `cerca_prezzario`, `voce_prezzario` | i prezzari, la ricerca, una voce intera |
| `tavole_lavoro` | le tavole misurate con i valori reali |
| `leggi_crono`, `leggi_sal`, `leggi_registri`, `leggi_atti` | cronoprogramma; libretto del SAL; giornale, liste, riserve; atti con quel che manca |
| `elenco_lavori` | i lavori recenti, o i `.quadra` nelle cartelle permesse |
| `proponi_correzioni` | i rimedi degli avvisi di `controlla_lavoro`, ognuno legato alla sua regola |
| `proponi_voci` | voci, analisi (anche da preventivi), misure (scritte, dalle tavole o dal modello BIM), testi, dati, righe del QE |
| `proponi_progetto` | elenco prezzi, correzioni alle analisi che ci sono, cronoprogramma |
| `esito_proposte` | che cosa hai accettato, corretto o scartato, e che cosa aspetta ancora |
| `ritira_proposta` | ritira un pacchetto mandato dall'assistente e non ancora rivisto |
| `proponi_cantiere` | modifiche alle voci (anche l'articolo), eseguito del SAL, atti, completamenti, giornale, economie, riserve |

**I controlli sono quelli del Revisore**, con le scelte del tuo studio (regole spente, soglie, lavorazioni
collegate). Per ogni avviso l'assistente sa quale regola lo dà, perché conta, dov'è e se c'è un rimedio da
proporre. Quelli chiusi con una nota non li ripropone.

**Gli elenchi lunghi sono a pagine**, e una risposta troppo grande arriva in parti: è sempre scritto quando non è
finita. «Non c'è» e «da qui non si legge» sono due risposte diverse.

### I percorsi pronti

Alcuni assistenti mostrano un elenco di richieste già scritte (i *prompt* del server; in Claude, dal «+»). Ne scegli una
e l'assistente sa quali strumenti usare e dove fermarsi a chiedere:

- **Rivedi il computo prima della consegna**
- **Trova le lavorazioni mancanti**
- **Controlla il SAL**
Se il tuo assistente non li mostra, basta scrivere la stessa frase.

## 6. Il metodo

1. **Apri il lavoro in Quadra, poi parla all'assistente.**
2. **Prima fallo leggere e controllare**: «Leggi il lavoro e controlla che cosa manca».
3. **Dagli le fonti e chiedi che le citi**: contratto, determina, tavole, schede tecniche,
   preventivi, foto, appunti. Le fonti restano nella proposta e nelle note delle analisi.
4. **Un pacchetto per argomento**, con un titolo chiaro.
5. **Le quantità dalle tavole** misurate in Quadra: le righe restano legate al disegno. Da una foto
   non si misura.
6. **I prezzi dal prezzario o dai preventivi**: quello che manca diventa un'analisi «da verificare».
7. **Rivedi in Quadra, non nella chat**; correggi la quantità, scarta quello che non va.
8. **Salva** dopo aver accettato.

### Esempi

- *Dati*: «Ti allego la determina e il contratto: proponi CIG, impresa, ribasso, stipula e
  repertorio, citando la pagina.»
- *Computo*: «Dalla tavola “Pianta piano terra” misurata in Quadra, proponi demolizione e rifacimento
  dei pavimenti con i codici del prezzario del lavoro.»
- *Lavorazione nuova*: «Ecco la scheda tecnica del pannello e la foto del sottotetto: il prezzario
  non ha la voce. Proponi l'analisi e la voce.»
- *Preventivo*: «Dal preventivo della ditta per il parapetto fai un'analisi con trasporto, posa e
  noli.»
- *Controlli*: «Controlla il computo esecutivo: articoli senza prezzo, voci a zero, categorie
  mancanti, QE che non torna.»
- *Cronoprogramma*: «Inizio l'11/01/2027, chiusura il 19/03: aggiungi l'allestimento di 5 giorni e
  fai partire le demolizioni dopo.»
- *Cantiere*: «Dagli appunti della settimana proponi i giorni del giornale e la lista in economia
  del rapportino n. 3.» — «Proponi l'eseguito del SAL in bozza per gli scavi, a tutto il SAL.» —
  «Ieri neve: proponi la sospensione con causa, stato dei lavori e cautele.» — «Completa gli atti a
  cui manca qualcosa.» — «Proponi le controdeduzioni alla riserva n. 1.»

## 7. Limiti e problemi

- L'assistente può sbagliare: per questo propone e basta.
- Un documento ricevuto da altri può contenere frasi scritte per dare ordini all'assistente. Quadra gli dice che
  quei testi sono dati e non istruzioni, ma non può garantire che obbedisca: quello che garantisce è che niente entra
  nel lavoro senza di te. Rivedi con più attenzione le proposte che nascono da quei documenti.
- Del modello BIM legge l'ultima lettura fatta in Quadra, non il file IFC. Se il modello cambia dopo la proposta e un
  elemento non si misura più, la voce non si accetta: va rifatta.
- Le immagini non sono misure; i prezzi ufficiali non si inventano; le norme sono quelle che Quadra
  dice per il lavoro, non quelle che l'assistente ricorda.

| Che cosa succede | Rimedio |
|---|---|
| `controlla_lavoro` dà avvisi che in Quadra non si vedono | Se dice che le scelte dello studio non si leggono, apri Quadra con l'assistente collegato: le scrive da sé. |
| L'assistente non vede Quadra | Riaprilo dopo «Collega»; se il pannello dice «Collegato a un'altra copia», «Aggiorna». |
| «In Quadra non c'è un lavoro aperto» | Apri il lavoro e aspetta un secondo; con «Un altro assistente», spunta la casella. |
| Mancano strumenti, o il pannello dice che le versioni non coincidono | Chiudi e riapri l'assistente. |
| Le proposte non arrivano | Quadra aperto sul lavoro, stessa cartella dati della configurazione. |
| «Non si possono applicare…» | Il server dice perché (revisione chiusa, SAL emesso…): sistema il lavoro o fai correggere la proposta. |
| «Accetta» spento | La riga dice il motivo; con «Si accetta dopo…» accetta prima quella indicata. |
| Il modello locale non usa gli strumenti | In LM Studio serve un modello con il supporto agli strumenti. |

### Con un modello sul computer (LM Studio)

**Non ancora provato** con questi strumenti: sul computer dove si sviluppa Quadra non c'era un modello installato.
Provato è il server: il protocollo, ogni strumento e i percorsi, con prove automatiche. Quello che un modello locale
ne fa dipende dal modello, e qui non promettiamo niente. Tre cose che si sanno già e possono contare:

- l'elenco degli strumenti è lungo e occupa una parte della memoria (il *contesto*) del modello;
- le risposte si possono restringere: chiedi una categoria, una revisione, solo gli errori;
- un modello che sbaglia i parametri riceve un messaggio che dice che cosa manca, e non rovina niente.
