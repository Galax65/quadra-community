# Quadra — roadmap

Dove sta andando Quadra. Le novità già rilasciate sono in [CHANGELOG.md](CHANGELOG.md).

## Numerazione delle versioni

- Ogni pubblicazione su `main` alza da sé la versione: `Y` cresce con un gruppo di funzioni nuove, `Z` con correzioni e piccoli ritocchi.
- `X` si alza a mano, per un passo grande: la **1.0.0** (3 dicembre 2026) è arrivata col computo dal modello BIM, la **2.0.0** (6 dicembre 2026) col programma completo (cronoprogramma, PSC, atti del DL e del CSE, quadro economico libero), la **3.0.0** (20 dicembre 2026) con l'assistente IA. La community ha una numerazione sua: la sua 2.0.0 viene dalla 3.0.0. Il dettaglio è in [Docs/03-Build-e-Release.md](Docs/03-Build-e-Release.md).
- La **release candidate** prevista prima della 1.0 non c'è stata: la 1.0 è uscita senza. Le prove sul campo che dovevano precederla restano da fare (sotto): finché non sono fatte, Quadra non si dichiara stabile per un'opera vera.

## Fatto

- **Computo e contabilità completi**: computo con misure, categorie, WBS, lavori a corpo e oneri della sicurezza; offerte e quadro comparativo; contratto, SAL, perizie, stato finale, conto finale e CRE; stampe di progetto e di contabilità complete; lavoro privato e contabilità semplificata.
- **Verifica degli importi al centesimo** contro atti già prodotti e controllati (vedi la checklist in fondo). Fatta rifacendo in Quadra un lavoro pubblico già chiuso: computo, perizia di variante, due SAL con certificati, stato finale, conto finale e CRE coincidono al centesimo. Le differenze trovate sono state corrette (importi per partita del libretto, stato finale non arrotondato, ritenuta progressiva, proroghe senza data, importo offerto da contratto, giorno della consegna) e le stampe di chiusura allineate agli atti firmati. I dati di quel lavoro non sono nel repository: i test usano dati inventati.
- **XPWE**: giro completo esportazione/rilettura senza perdite (misure con formule e detrazioni, categorie, WBS, sicurezza, lavori a corpo, nuovi prezzi, analisi, prezzi con tutti i decimali), provato su un computo reale di 125 voci; contabilità «a tutto il SAL» in lettura e scrittura.
- **Giornale dei lavori** collegato alla contabilità; **lavori a corpo** con aliquote dei corpi d'opera.
- **Revisione prezzi** (art. 60, All. II.2-bis) con gli indici mese per mese, le somme del QE e il SAL revisionale.
- **Cronoprogramma dal computo**: durate da importo e incidenza della manodopera, precedenze, giorni lavorativi, uomini-giorno; fasi divisibili per sottocategoria o WBS.
- **Quadro economico** con somme a disposizione a righe libere, percentuali e IVA per categoria.
- **Documenti** (edizione completa): elaborati di ogni fase del lavoro pubblico e privato, PSC, fascicolo, piano di manutenzione, capitolato speciale a biblioteca, relazioni CAM e di sostenibilità, verbali del DL e atti del CSE; modelli in Word con i controlli contenuto, lavoro in più persone, «Esporta tutto» per fase.
- **Assistente IA, facoltativo e locale** (server MCP dentro l'app): si collega con un clic a Claude per il computer, LM Studio, Cursor o Windsurf (gli altri a mano), legge tutto il lavoro, i prezzari, le tavole e i documenti, usa i controlli di Quadra e **propone**: voci, analisi anche dai preventivi, misure dalle tavole, dati, QE, elenco prezzi, cronoprogramma, SAL, atti, registri; nella completa anche i testi di Documenti e le pratiche. Si accetta o si scarta in Quadra; senza assistente non cambia nulla. Guida in [Docs/11-Assistente-IA.md](Docs/11-Assistente-IA.md).
- **Il Revisore** *(dalla 2.6.0)*: un motore solo per i controlli, con regole dall'identificativo stabile, spiegazione e nota di chiusura; indicatore e segni nella griglia, riepilogo prima di consegnare, confronto fra due revisioni; regole accese, spente e tarate dallo studio.
- **Le parti del file** *(dalla 2.7.0)*: un file con solo quello che serve (corrispettivi, computo, contabilità), e il resto che si aggiunge dopo sugli stessi dati.
- **Dati al sicuro** *(dalla 2.6.0)*: storico dei salvataggi con «Versioni precedenti…», controllo del file all'apertura, avviso se viene da una versione più recente.
- **Normativa edilizia per ambito** nel lavoro privato: L.R. FVG 19/2009, Veneto o D.P.R. 380/2001.
- **Due edizioni da un codice solo**: completa e community (computo e contabilità).
- **Backup dei dati dello studio** su un altro computer: libreria voci con le analisi, modelli di struttura, dati dello studio (intestazione e logo) e prezzari importati, in un file che si reimporta unendo senza cancellare (*Impostazioni → Backup dati*). I lavori viaggiano nei loro file `.quadra`.
- La prova end-to-end dell'app vera è pronta per girare in automatico anche su **Windows**; il **manuale d'uso** in PDF è allegato a ogni release.

## Prove sul campo (da fare)

- [ ] **Un'opera reale condotta interamente in Quadra**: computo → gara (lista delle lavorazioni o offerte) → contratto → almeno due SAL con certificati di pagamento → stato finale e conto finale.
- [ ] **Raccolta di ciò che manca o rallenta il lavoro** durante quell'opera, e correzioni.
- [ ] **Prova dell'installatore su Windows** su un PC vero: installazione, apertura e salvataggio dei progetti, stampe PDF.
- [ ] **Backup e ripristino provati su un secondo computer** (il backup c'è e ha la sua prova automatica: manca la prova sul campo).
- [ ] **PDF/A**: validare le stampe con veraPDF.
- [ ] **Documentazione allineata**: i testi (README, guide, architettura) e le immagini (schermate, manuale in PDF, schede tutorial) sono allineati al 24 dicembre 2026; resta da rifare la schermata del confronto fra preventivi.

## Prossime tappe

- [x] **Normativa**: registro delle norme citate con la data di verifica, validità dei prezzari.
- [x] **Assistente**: lettura del modello BIM, percorsi pronti, le stesse regole del Revisore scelte dallo studio.
- [x] **Aiuto alla compilazione** senza IA, poi **interfaccia**: testi e pulsanti più grandi, «Salva» che non sembra un errore.
- [x] **Cartella dello studio**: dati condivisi, backup automatico, archivio del lavoro; protezioni di Electron più strette.
- [ ] **La cartella dello studio provata su un NAS vero e su Windows**, con due computer che lavorano insieme.
- [ ] **Comandi fuori dall'HTML**, per togliere `unsafe-inline` dalla CSP.

## Ancora da fare

- [ ] **Firma del codice** per macOS (e Windows): installazione senza passaggi manuali. Richiede l'Apple Developer Program.
- [ ] **Libretto dei ferri.**
- [ ] **Normativa edilizia, seconda fase**: Provincia di Trento (L.P. 15/2015), Provincia di Bolzano (L.P. 9/2018); le altre regioni dopo. Il Veneto c'è, da rivedere con chi ci lavora.
- [ ] Versione **iPad** via web (Safari / PWA): comandi touch, uso offline. *In pausa.*

## Modello BIM e computo assistito

Il centro dello sviluppo da qui in avanti è il **computo dal modello** e l'**assistenza dell'AI**. Ogni passo è utile anche da solo. Dalla 3.0.0 l'assistenza passa da un assistente esterno collegato a Quadra (vedi «Fatto»): i punti sotto segnati «con l'assistente» si fanno così; quelli ancora aperti chiedono un pezzo di Quadra in più.

### IFC e Archicad, nei due sensi
- [x] **Lettura**: Quadra apre l'IFC (IFC4 / IFC2x3) esportato dal software di modellazione, o legge Archicad aperto: elementi con GUID, tipo, piano, classificazione, materiali e strati, quantità e proprietà. Ogni riga di misura ricorda l'elemento (e lo strato) da cui proviene; anche misure composte (perimetro × altezza) e correttivi.
- [x] **Assegnazione a mano**: si scelgono elementi o materiali e si assegna una voce di elenco prezzi; «propaga ai simili» la dà agli elementi uguali.
- [ ] **Assegnazione proposta**: regole e AI propongono la voce di prezzario per elemento o materiale; il tecnico conferma. *Con l'assistente: legge gli elementi senza voce e propone voci misurate dal modello.*
- [x] **Scrittura verso il modello**: una copia dell'IFC con il Pset «Quadra» (codice della voce, stato dell'assegnazione) su ogni elemento; in Archicad le stesse proprietà. Da lì le assegnazioni si riprendono in un computo nuovo.
- [x] **Aggiorna dal modello**: le righe legate rileggono le quantità per GUID; un elemento sparito non cancella la riga ma la segnala.
- [x] **Confronto tra versioni del modello**: a ogni lettura nuova Quadra la confronta per GUID con quella di prima → elementi nuovi, cambiati, spariti; il computo non cambia da solo.
- [ ] Prezzari e regole di assegnazione condivisi tra computo dal modello e computo tradizionale.

### Associazione semiautomatica delle voci
- [x] Da una descrizione libera («massetto in sabbia e cemento 5 cm») proporre le voci di prezzario più adatte, con il perché — *con l'assistente* (cerca nel prezzario e propone; il perché accompagna ogni proposta).
- [x] Da un elenco di lavorazioni (foglio di calcolo, capitolato, relazione) proporre la voce per ogni riga: si accetta, se ne sceglie un'altra o si crea un nuovo prezzo — *con l'assistente* (voci proposte riga per riga; dove il prezzario non basta, l'analisi del nuovo prezzo).
- [x] Controlli di coerenza: unità di misura incompatibili, voci duplicate, lavorazioni senza le voci collegate (nel Revisore; la tabella delle lavorazioni collegate si può modificare).

### Computo dai disegni
- [x] **Misure su PDF**: la tavola nel programma, la scala per pagina (rapporto o taratura su una quota nota), lunghezze, aree e conteggi disegnati a mano; ogni misura diventa una riga di misura legata alla tavola e alla sua posizione, e si aggiorna quando la misura o la scala cambiano.
- [x] **DXF**: misure per layer — lunghezze (linee, archi, polilinee aperte), aree (polilinee chiuse e cerchi), conteggi dei blocchi; ogni misura resta legata alla tavola come quelle da PDF.
- [ ] **DWG**.
- [ ] **PDF vettoriali, lettura assistita**: aggancio alle linee del disegno, lettura di quote, superfici e conteggi proposte da verificare. *L'assistente usa le misure disegnate in Quadra, non misura lui dal disegno.*
- [ ] **Tavole scansionate**: riconoscimento assistito, solo come proposta da verificare.

### Dati di progetto
- [ ] Lettura di relazioni e capitolato: proposta della struttura (categorie, WBS) e delle lavorazioni da computare. *In parte con l'assistente: le lavorazioni sì (voci proposte con la categoria), la struttura di categorie e WBS no.*

### Fotografie e cantiere
- [ ] Fotografie datate e geolocalizzate collegate a voci, misure e SAL; documentazione fotografica del SAL in PDF.- [ ] Proposta di avanzamento delle lavorazioni (anche a corpo) dalle fotografie, da confermare da parte del direttore dei lavori.
- [ ] Fotografie a supporto di riserve, verbali e giornale dei lavori.

### Principi
- **L'AI propone, il tecnico conferma.** Ogni proposta resta segnata come tale e porta la sua fonte (modello, tavola, pagina, fotografia) finché non viene accettata.
- Negli atti contabili non entra nulla che non sia stato attestato dal direttore dei lavori.
- I dati di progetto non escono dal computer senza una scelta esplicita dell'utente; dove possibile, elaborazione in locale.

## Checklist di verifica degli importi

Stesso intervento, stessi prezzi, stesse misure: confrontare con atti già prodotti e controllati.

- **Computo**: totale lavori; totali per categoria e per WBS; quantità di ogni voce; totale della sicurezza; scomposizione misura / corpo / sicurezza.
- **Elenco prezzi e nuovi prezzi**: prezzi in cifre e in lettere; codici dei nuovi prezzi e origine.
- **Contratto**: base di gara, importo offerto, ribasso (4 decimali), importo contrattuale, oneri della sicurezza.
- **Per ogni SAL**: quantità progressive del libretto; importi del registro (pagina per pagina, riporti); lavori a misura, a corpo, in economia; ribasso; sicurezza liquidata; ritenuta dello 0,5 %; anticipazione e recupero; certificato di pagamento (importo, IVA, arrotondamento, importo in lettere).
- **Sommario**: richiami SAL / pagina del registro e totali per voce.
- **Perizia di variante**: quadro comparativo (contratto / perizia / differenza) e nuovo importo.
- **Chiusura**: stato finale, credito residuo, conto finale.
- **Arrotondamenti**: dove i risultati differiscono, annotare la regola applicata (per voce, per riga di misura, per totale).
