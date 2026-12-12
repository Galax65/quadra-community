# Quadra — roadmap

Dove sta andando Quadra, versione per versione. Le novità già rilasciate sono in [CHANGELOG.md](CHANGELOG.md).

## Numerazione delle versioni

- **0.x.y** — sviluppo: `x` cresce con un gruppo di funzioni nuove, `y` con correzioni e piccoli ritocchi. Ogni pubblicazione su `main` alza il numero da sé.
- **1.0.0-rc.N** — *release candidate*: nessuna funzione nuova, solo uso reale e correzioni. Si apre con `npm run release -- rc`; da lì ogni pubblicazione è la rc successiva (rc.2, rc.3…), segnata su GitHub come *pre-release*.
- **1.0.0** — lo stesso codice dell'ultima rc, dopo un periodo d'uso senza errori su importi e stampe (`npm run release -- finale`).
- Tutto il resto — modello BIM, computo assistito, funzioni nuove — arriva **dopo la 1.0**: prima un programma di contabilità affidabile, poi il resto.

*La roadmap prevedeva la «0.9» come release candidate; la numerazione automatica l'ha superata (siamo alla 0.31), quindi la release candidate si chiama 1.0.0-rc.1.*

## Verso la 1.0

### Fatto
- **Funzioni complete**: computo con misure, categorie, WBS, lavori a corpo e oneri della sicurezza; offerte e quadro comparativo; contratto, SAL, perizie, stato finale, conto finale e CRE; stampe di progetto e di contabilità complete; lavoro privato e revisione prezzi.
- **Verifica degli importi al centesimo** contro atti già prodotti e controllati (vedi la checklist in fondo). Fatta rifacendo in Quadra un lavoro pubblico già chiuso: computo, perizia di variante, due SAL con certificati, stato finale, conto finale e CRE coincidono al centesimo. Le differenze trovate sono state corrette (importi per partita del libretto, stato finale non arrotondato, ritenuta progressiva, proroghe senza data, importo offerto da contratto, giorno della consegna) e le stampe di chiusura allineate agli atti firmati. I dati di quel lavoro non sono nel repository: i test usano dati inventati.
- **XPWE**: giro completo esportazione/rilettura senza perdite (misure con formule e detrazioni, categorie, WBS, sicurezza, lavori a corpo, nuovi prezzi, analisi, prezzi con tutti i decimali), provato su un computo reale di 125 voci; contabilità «a tutto il SAL» in lettura e scrittura.
- **Giornale dei lavori** collegato alla contabilità; **lavori a corpo** con aliquote dei corpi d'opera.
- **Backup dei dati dello studio** su un altro computer: libreria voci con le analisi, modelli di struttura, dati dello studio (intestazione e logo) e prezzari importati, in un file che si reimporta unendo senza cancellare (*Impostazioni → Backup dati*). I lavori viaggiano nei loro file `.quadra`.
- La prova end-to-end dell'app vera gira in automatico anche su **Windows** a ogni pubblicazione.

### Prima della release candidate (1.0.0-rc.1)
- [ ] **Un'opera reale condotta interamente in Quadra**: computo → gara (lista delle lavorazioni o offerte) → contratto → almeno due SAL con certificati di pagamento → stato finale e conto finale.
- [ ] **Raccolta di ciò che manca o rallenta il lavoro** durante quell'opera, e correzioni.
- [ ] **Prova dell'installatore su Windows**: installazione, apertura e salvataggio dei progetti, stampe PDF.
- [ ] **Backup e ripristino provati su un secondo computer** (il backup c'è e ha la sua prova automatica: manca la prova sul campo).
- [ ] **PDF/A**: validare le stampe con veraPDF.
- [ ] **Documentazione allineata**: guida interna, guida utente, README e schermate uguali all'interfaccia.

### 1.0.0-rc.N — release candidate
- [ ] Nessuna funzione nuova: solo uso reale e correzione degli errori.

### 1.0
- [ ] Lo stesso codice dell'ultima rc, se nel periodo di prova non emergono errori su importi o stampe.

## Dopo la 1.0 — modello BIM e computo assistito

Dopo la 1.0 il centro dello sviluppo è il **computo dal modello** e l'**assistenza dell'AI**. Ogni passo è utile anche da solo.

### Spostati dopo la 1.0 (erano previsti prima)
- [ ] **Firma del codice** per macOS (e Windows): installazione senza passaggi manuali. Richiede l'Apple Developer Program.
- [ ] **Libretto dei ferri.**
- [ ] **Cronoprogramma.**
- [ ] Versione **iPad** via web (Safari / PWA): comandi touch, uso offline. *In pausa.*
- [ ] **Lettura IFC**: è il primo passo del modello BIM, vedi sotto.

### IFC bidirezionale
- [ ] **Lettura**: Quadra apre l'IFC (IFC4 / IFC2x3) esportato dal software di modellazione: elementi con GUID, tipo, piano, classificazione, materiali e strati, quantità e proprietà. Ogni riga di misura ricorda l'elemento da cui proviene.
- [ ] **Assegnazione**: regole e AI propongono la voce di prezzario per elemento o materiale; il tecnico conferma.
- [ ] **Scrittura verso il modello**: codice della voce, prezzo e stato dell'assegnazione restituiti come proprietà dedicate, per vederli e filtrarli nel software di modellazione.
- [ ] **Confronto tra versioni del modello**: due IFC confrontati per GUID → misure aggiunte, variate, eliminate; il computo si aggiorna senza perdere le scelte manuali (voci aggiunte a mano, nuovi prezzi, categorie, scelte di gara).
- [ ] Prezzari e regole di assegnazione condivisi tra computo dal modello e computo tradizionale.

### Associazione semiautomatica delle voci
- [ ] Da una descrizione libera («massetto in sabbia e cemento 5 cm») proporre le voci di prezzario più adatte, con il perché.
- [ ] Da un elenco di lavorazioni (foglio di calcolo, capitolato, relazione) proporre la voce per ogni riga: si accetta, se ne sceglie un'altra o si crea un nuovo prezzo.
- [ ] Controlli di coerenza: unità di misura incompatibili, voci duplicate, lavorazioni senza le voci collegate.

### Computo dai disegni
- [x] **Misure su PDF**: la tavola nel programma, la scala per pagina (rapporto o taratura su una quota nota), lunghezze, aree e conteggi disegnati a mano; ogni misura diventa una riga di misura legata alla tavola e alla sua posizione, e si aggiorna quando la misura o la scala cambiano.
- [ ] **PDF vettoriali, lettura assistita**: aggancio alle linee del disegno, lettura di quote, superfici e conteggi proposte da verificare.
- [ ] **DWG / DXF**: layer, polilinee chiuse (aree), lunghezze, blocchi (conteggi), testi.
- [ ] **Tavole scansionate**: riconoscimento assistito, solo come proposta da verificare.

### Dati di progetto
- [ ] Lettura di relazioni e capitolato: proposta della struttura (categorie, WBS) e delle lavorazioni da computare.
- [ ] Confronto computo / capitolato: lavorazioni descritte e non computate, o computate e non descritte.

### Fotografie e cantiere
- [ ] Fotografie datate e geolocalizzate collegate a voci, misure e SAL; documentazione fotografica del SAL in PDF.
- [ ] Proposta di avanzamento delle lavorazioni (anche a corpo) dalle fotografie, da confermare da parte del direttore dei lavori.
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
