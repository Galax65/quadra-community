# Server MCP di Quadra

Un piccolo server [MCP](https://modelcontextprotocol.io) (Model Context Protocol) che permette a un
assistente IA scelto dall'utente (Claude, LM Studio con un modello locale, Cursor…) di lavorare con
Quadra: leggere il lavoro aperto, cercare nei prezzari, riepilogare il computo e **proporre voci**,
che entrano nel computo solo quando l'utente le accetta.

## Quadra funziona uguale senza IA

- Il server è **facoltativo**: un programma a parte, che si avvia solo se lo si collega a un assistente.
  L'app, le stampe e i file `.quadra` non ne dipendono, nell'edizione completa come nella community.
- È **locale**: parla con l'assistente su stdio, non apre porte, non usa la rete, non chiede chiavi.
  Quali dati arrivano al servizio IA lo decide l'assistente che si usa, non Quadra.
- **Non aggiunge dipendenze**: il protocollo è scritto a mano (`protocollo.ts`).
- **Non modifica il lavoro da sé**: propone, e decide chi lavora.

## Collegare un assistente, senza terminale

Nell'app: **Impostazioni › Assistente IA**. Accanto a ogni assistente che Quadra sa collegare da solo
(Claude per il computer, LM Studio, Cursor, Windsurf) c'è **Collega**: Quadra scrive la voce «quadra»
nel file di configurazione dell'assistente, ne tiene una copia com'era prima (`….prima-di-quadra`) e
non tocca un file che non sa leggere. **Scollega** toglie solo quella voce. Poi si riapre l'assistente.

Il server viaggia dentro l'app (`mcp/quadra-mcp.cjs`, fuori dall'archivio asar) e lo lancia lo
stesso eseguibile di Quadra in modalità Node (`ELECTRON_RUN_AS_NODE=1`): non si installa niente.
Per un assistente che non è nell'elenco, «Un altro assistente» dà la configurazione da copiare.

ChatGPT, per ora, si collega solo a server in rete e non a un programma sul computer: con Quadra
non si collega.

## Come lavora

- **Il lavoro aperto.** Con un assistente collegato, ogni finestra scrive la fotografia del suo
  lavoro in `ia/aperto-<n>.json` nella cartella dati di Quadra, un secondo dopo l'ultima modifica:
  l'assistente legge quello che si vede, anche non salvato. Chiusa la finestra, il file sparisce.
  Senza assistente collegato non si scrive niente.
- **Le proposte: un pacchetto integrato.** `proponi_voci` non scrive nel lavoro: lascia un pacchetto in
  `ia/proposte/`. Quadra lo vede arrivare, cerca ogni codice — delle voci e delle righe d'analisi — nei
  prezzari del lavoro (anche in quelli importati a mano) e lo mostra sopra la griglia del computo. Un
  pacchetto può portare:
  - **voci**, con descrizione, unità e prezzo **ufficiali** presi dal prezzario o dall'elenco del lavoro;
  - **analisi prezzi** per una lavorazione che nei prezzari non c'è (un materiale da una scheda tecnica):
    manodopera, noli e materiali col codice del prezzario; quel che manca col prezzo letto dalla fonte,
    indicata e segnata **da verificare** (finisce anche nelle note dell'analisi);
  - **misure dalle tavole** del lavoro (Misure da PDF e DXF): la riga resta legata al disegno e si
    rilegge se la misura cambia; le misure scritte dall'assistente restano «da controllare»;
  - **testi per i documenti** (solo nell'edizione completa): l'articolo del capitolato, la scheda del PSC,
    il paragrafo del fascicolo o del piano di manutenzione.
  - **dati del lavoro** (i campi di `campi_lavoro`: CUP, impresa, stipula, consegna, giorni utili…), letti
    da un contratto o da una determina: Quadra mostra il valore di adesso e quello proposto;
  - **somme a disposizione** del quadro economico della revisione, in coda alla parte B.

  Il prezzo di un materiale che il prezzario non ha può venire da **preventivi** (un parapetto su misura,
  chiesto a una ditta): la riga dell'analisi li tiene tutti (ditta, numero, data, file), prende il più
  basso e resta «da verificare»; nella pagina dell'analisi si sceglie un altro preventivo («usa questo») e si
  dichiara verificato.

  Una voce si accetta o si scarta **con la sua analisi e i suoi testi**; si corregge la quantità; «Accetta
  tutto» prende il pacchetto intero. Una lavorazione senza codice né analisi entra come nuovo prezzo
  (`NP.IA.nn`) senza prezzo, da completare.

| Strumento | Che cosa fa |
|---|---|
| `stato_quadra` | lo stato del collegamento: versioni di Quadra e del server (se non coincidono: riaprire l'assistente), lavoro aperto e se è salvato, prezzari visibili e da dove, proposte in attesa per tipo, che cosa non si legge da qui |
| `leggi_lavoro` | il lavoro aperto in Quadra (o un `.quadra`): dati, prezzari, revisioni con importi e stato, SAL; del lavoro aperto `haUnFile`, `modificheNonSalvate`, `ultimoSalvataggio` (quello che non si sa è detto, non `false`) |
| `riepilogo_computo` | lavori e sicurezza, totali per categoria, nuovi prezzi, articoli senza prezzo |
| `voci_computo` | le voci di una revisione, a pagine, per categoria o per testo; con «misure» (o una «voce») anche le righe di misura |
| `cerca_elenco_prezzi` | cerca negli articoli del lavoro, con quante volte sono usati |
| `elenco_prezzari` | i prezzari installati (slug, regione, anno, voci) |
| `cerca_prezzario` | cerca come fa Quadra, per somiglianza; un codice intero vince |
| `voce_prezzario` | una voce dal codice: descrizione estesa, capitolo, prezzo, manodopera |
| `elenco_lavori` | i lavori recenti di Quadra, o i `.quadra` nelle cartelle permesse (`QUADRA_LAVORI`) |
| `campi_lavoro` | i campi compilabili del lavoro (dati generali, contratto, tempi, pagamenti) col valore, e quali sono vuoti |
| `parte_lavoro` | una parte per intero: contabilità, quadro economico, SAL, elenco prezzi, analisi, atti, cronoprogramma, parcelle, specifiche, proposte |
| `controlla_lavoro` | i controlli del Revisore, a pagine: identificativo dell'avviso, regola, perché, posizione, fonte, rimedio possibile; filtri per livello, area, regola |
| `confronta_revisioni` | due revisioni: voci nuove, tolte, cambiate, con l'effetto in euro (predefinite le ultime due) |
| `voci_simili` | le voci che somigliano a una del computo o a un testo: nel computo, nell'elenco, nei prezzari del lavoro |
| `leggi_modello` | il modello BIM del lavoro, a pagine: `riepilogo`, `elementi`, `senza_voce`, `dalle_regole`; filtri per categoria, piano, materiale, stato, nome |
| `proponi_correzioni` | un pacchetto di rimedi legati agli avvisi di `controlla_lavoro` |
| `tavole_lavoro` | le tavole misurate del lavoro: misure col valore reale, perimetri, voci che le usano |
| `proponi_voci` | manda a Quadra un pacchetto da rivedere: voci, analisi prezzi, testi per i documenti |
| `leggi_atti` | gli atti che hanno un documento (sospensioni, proroghe, ordini, accertamenti, relazioni al RUP, perizie), con quel che manca a ognuno |
| `leggi_crono` | il cronoprogramma calcolato: impostazioni, totali, fasi con durata, squadra, date e precedenze |
| `proponi_progetto` | manda a Lavoro correzioni ad articoli dell'elenco prezzi (prezzo di un NP o da un'analisi, descrizioni, unità, sicurezza, ribasso; togliere un articolo che nessuna voce usa), alle analisi che ci sono e al cronoprogramma (impostazioni, fasi), da accettare |
| `esito_proposte` | che fine hanno fatto i pacchetti mandati: in attesa, accettata, accettata in parte (quali righe sì e quali no), scartata, ritirata, con le date e il valore finale di quel che l'utente ha corretto |
| `ritira_proposta` | toglie un pacchetto mandato dallo stesso assistente e non ancora rivisto: si corregge e si rimanda, senza doppioni |
| `leggi_sal` | il libretto di un SAL: per ogni voce del contratto la quantità, l'eseguito al SAL precedente e a questo; consegna, sospensioni, proroghe |
| `leggi_registri` | giornale dei lavori, liste in economia col loro valore, riserve con esplicitazione e controdeduzioni |
| `proponi_cantiere` | manda a Lavoro modifiche a voci del computo (anche il codice dell'articolo), misure dell'eseguito per il SAL in bozza, atti di cantiere (ordini, accertamenti, relazioni del RUP, sospensioni, riprese, proroghe) e i completamenti di quelli che ci sono, giorni del giornale, liste in economia, riserve e controdeduzioni, da accettare |

**Quello che il server non può leggere si dichiara «non leggibile da qui»**, mai vuoto o mancante: vale per
ogni strumento (`src/shared/lavoro/stato-assistente.ts`). Le stesse righe di `stato_quadra` sono in Impostazioni ›
Assistente IA. L'app scrive la sua versione in `ia/app.json`, ogni server avviato si segnala in
`ia/server-<pid>.json`; la versione del server entra nel bundle quando lo si costruisce.

**Effetto e conflitti.** Ogni `proponi_*` risponde con l'effetto sugli importi, quando c'è, e con gli altri
pacchetti in attesa che toccano le stesse cose (`src/shared/lavoro/effetto-proposte.ts`). Con «sostituisce» (l'id
di un pacchetto dello stesso assistente, non ancora rivisto) il nuovo prende il posto del vecchio.

**L'esito.** Chi accetta o scarta lascia scritto l'esito nel lavoro (`esitiProposte`, per le proposte dei documenti
nello stato di Documenti): resta nel `.quadra`, segue «Annulla», e si tengono gli ultimi 100 pacchetti
(`src/shared/lavoro/esito-proposte.ts`). Un pacchetto ritirato prima che Quadra lo prenda è in `ia/ritirate.json`.

Gli importi li calcola il modello di Lavoro; prezzi e descrizioni vengono solo dal prezzario o dal
lavoro, mai dall'assistente.

Il **controllo del lavoro** (`src/shared/lavoro/controlli.ts`, regole in `src/shared/revisore/`) vale anche senza
assistente: è il Revisore di Lavoro. `controlla_lavoro` lascia fuori gli avvisi chiusi con una nota. Le scelte dello
studio (regole spente o tarate, lavorazioni collegate, libreria delle regole del modello) l'app le scrive in
`ia/studio.json` quando un assistente è collegato (`scelte.ts`); se il file non c'è, lo strumento lo dice. I campi compilabili sono in `src/shared/lavoro/campi-lavoro.ts`.

**Le correzioni** (`src/shared/revisore/rimedi.ts`): l'assistente sceglie gli avvisi, il pacchetto lo compone Quadra.
Un articolo da riportare al prezzario porta `riporta` e il prezzario, mai il valore: lo legge Lavoro quando il
pacchetto arriva, e se in quel prezzario la voce non si trova «Accetta» resta spento. Gli avvisi senza una
correzione sicura non hanno rimedio.

**Le voci dal modello** (`bim.ts`): in `proponi_voci`, `modello` dice quali elementi e con che metodo. Il server li
risolve sul modello del lavoro, salta quelli che la voce misura già, e nel computo nasce una riga per elemento, legata al
modello come quelle della pagina «Modello BIM».

**Percorsi pronti** (prompts MCP): `percorsi.ts`. Nominano solo
strumenti e regole che esistono: lo controlla `tests/mcp/revisore-ia.test.ts`.

**Pagine e dimensione.** Gli elenchi nuovi hanno `da` e `limite` e rispondono con `totale` e `prossima`. Una risposta
oltre 100.000 caratteri si divide, e il resto si chiede con `porzione` (`protocollo.ts`).

**I testi sono dati.** Quello che viene da XPWE, IFC, PDF e Word passa com'è, dentro un risultato; le istruzioni del
server dicono di non eseguirlo. La difesa vera è che nessuno strumento accetta: un test mette ordini in un
computo e in un modello e controlla che il lavoro non cambi.

La **normativa** che vale per il lavoro (`src/shared/lavoro/normativa.ts`) si sceglie nei dati del lavoro
privato: Friuli Venezia Giulia (L.R. 19/2009, il predefinito), Veneto (D.P.R. 380/2001 con le leggi regionali) o nazionale (D.P.R. 380/2001); le
Province autonome di Trento e di Bolzano sono in arrivo. Decide i titoli abilitativi con i loro articoli e le
norme citate negli elaborati della pratica e dell'agibilità; `leggi_lavoro` la dice all'assistente (`normativa`),
e il campo `contabilita.ambitoNormativo` si può proporre.

**Righe di misura**: ogni fattore è un numero o una formula («3*(1,20+0,80)»); decimali col punto o con la
virgola, senza separatore delle migliaia. `vediVoce` richiama la quantità di un'altra voce del computo (non nei
SAL). In `proponi_cantiere`, `righe` corregge una riga sola di una voce che c'è già.

**Cantiere** (fase 6, `src/shared/lavoro/proposte-cantiere.ts`): `proponi_cantiere` porta modifiche a voci che
il computo ha già (si rivedono sopra il computo, con la quantità di adesso e quella proposta), misure
dell'eseguito per il SAL in bozza, a tutto il SAL (sopra il libretto del SAL) e atti di cantiere (in testa alla
pagina Contabilità). Ognuna si applica con le stesse funzioni dei comandi di Lavoro, quindi con le stesse
regole: il server le prova prima di mandarle, Lavoro le riprova e spegne «Accetta» se nel frattempo non si
possono più applicare. Emettere il SAL e firmare restano dell'utente.

**Elenco prezzi e cronoprogramma** (fase 8, `src/shared/lavoro/proposte-progetto.ts`): `proponi_progetto` corregge
articoli che l'elenco ha già (sopra il computo; il cambio vale per tutte le voci e resta nello storico del prezzo;
un articolo del prezzario non cambia prezzo, in perizia il prezzo di contratto nemmeno) e propone il
cronoprogramma: impostazioni e fasi, anche nuove, che altre fasi dello stesso pacchetto possono seguire. Si
rivedono in testa alla pagina del cronoprogramma.

**Registri di cantiere** (fase 7): con `proponi_cantiere` anche giorni del giornale dei lavori (un giorno che c'è
si completa, senza ripetere), liste in economia (mai in un SAL già emesso) e riserve: l'iscrizione di una
nuova, o l'esplicitazione e le controdeduzioni del direttore dei lavori per una che c'è (non una definita,
rinunciata o decaduta; nel privato niente riserve). Si rivedono in testa alla pagina del registro.

**Atti ripetuti** (fase 9): gli atti che si ripetono (verbali di sospensione e ripresa, proroghe, ordini di
servizio, accertamenti, relazioni al RUP, perizie) hanno il documento scritto da Quadra coi dati dell'atto.
`leggi_atti` dice cosa manca a ognuno; con `proponi_cantiere` «completa» l'assistente propone quei dati (la
causa e lo stato dei lavori di una sospensione, l'atto che concede una proroga, il testo di un ordine, la
motivazione di una perizia), che si vedono in Contabilità campo per campo, com'erano e come diventano. Accettati,
il documento li prende da sé.

## Dai sorgenti

`npm run build:web` (o `npm run build:mcp`) prepara `mcp/quadra-mcp.cjs`; poi il pannello funziona
come nell'app installata. Si può anche lanciare il server a mano:

```
<cartella di Quadra>/node_modules/.bin/vite-node <cartella di Quadra>/scripts/mcp/quadra-mcp.run.ts
```

Variabili d'ambiente (il pannello le scrive da sé):

- `QUADRA_DATI` — la cartella dati di Quadra: il lavoro aperto e le proposte.
- `QUADRA_PREZZARI` — la cartella dei prezzari: `<slug>.json.gz` o `_bundle/<slug>.js`.
- `QUADRA_LAVORI` — cartelle dei lavori, separate da `:` (su Windows `;`): se c'è, i file indicati
  si leggono solo lì dentro.

## Per chi sviluppa

- `npm run -s mcp` avvia il server dal terminale (`-s`: npm non deve scrivere su stdout).
- Uno strumento nuovo va in `strumenti.ts`.
- Lato app: `ia.js` (CommonJS, accanto a `main.js`) e `src/hub/ui/ia.js`; le proposte nel lavoro:
  `src/shared/lavoro/proposte.ts` e `src/tools/lavoro/comandi-proposte.ts`; le specifiche per i documenti:
  `src/shared/lavoro/specifiche.ts`.
- Test: `tests/mcp/`, `tests/lavoro/proposte-ia.test.ts`, `tests/lavoro/proposte-integrate.test.ts`, `tests/lavoro/controlli-campi.test.ts`, `tests/lavoro/normativa.test.ts`, con dati di fantasia.
