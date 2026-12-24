# 00 — Perché Quadra

> Questa pagina spiega cos'è Quadra e a che punto è. Per l'uso quotidiano vedi
> [02 — Guida Utente](02-Guida-Utente.md); per costruire l'app vedi il
> [README](../README.md#️-scarica).

## Il problema

Chi fa progettazione e direzione lavori di opere pubbliche in Italia lavora ogni giorno con
**prezzari regionali, computi metrici, elenchi prezzi e contabilità dei lavori** (libretto delle
misure, registro di contabilità, SAL, certificati di pagamento). Lo strumento di riferimento è un
software commerciale chiuso, che gira solo su Windows e scambia i dati in un formato proprietario
(XPWE). Chi lavora su Mac, o vuole controllare i propri dati, resta senza alternative.

## Cosa fa Quadra

Quadra è un programma **per Mac, Windows e Linux** per:

- **leggere i prezzari regionali** (tra cui Friuli Venezia Giulia, Veneto, Lombardia, Valle
  d'Aosta, Basilicata, Emilia-Romagna, Cratere Centro Italia) e cercare le voci;
- **comporre il computo metrico**: elenco prezzi, misure (lunghezza × larghezza × altezza ×
  parti uguali, con detrazioni), categorie, analisi prezzi;
- **scambiare il computo con altri programmi** in formato **XPWE**, in entrambe le direzioni;
- **computare dal modello BIM** (IFC o Archicad) e dalle tavole PDF e DXF;
- **controllare il lavoro mentre lo si fa**: il Revisore segnala quello che manca e quello che non torna;
- **tenere la contabilità dei lavori pubblici** secondo il D.Lgs. 36/2023 (Allegato II.14):
  giornale dei lavori, libretto delle misure, registro di contabilità, sommario, SAL, certificato
  di pagamento, conto finale, liste in economia, verbali del Direttore dei Lavori; appalti a
  misura, a corpo e misti.

Tutto gira **in locale**: nessun account, nessun cloud, nessun dato che lascia il computer.

## Gli strumenti

![Il computo di un lavoro in Quadra](screenshots/lavoro-computo.png)

- **Lavoro** — tutto il lavoro in una schermata: prezzari, elenco prezzi e analisi, computo con
  le revisioni, contratto, SAL, perizie, stato finale e CRE, con le stampe e l'XPWE.
- **Amministrazione** — utenti, studi, intestazioni dei documenti, modelli di struttura,
  visibile solo agli amministratori.

## Stato del progetto

Il numero di versione corrente e le novità di ciascuna stanno in [CHANGELOG.md](../CHANGELOG.md);
quello che manca, nella [ROADMAP](../ROADMAP.md).

Le funzioni ci sono: computo e revisioni, offerte, contratto, SAL, perizie, stato finale e CRE,
con le stampe; quadro economico, corrispettivi, cronoprogramma, revisione dei prezzi; lavoro
privato; computo dal modello BIM; assistente IA facoltativo. Gli importi coincidono al centesimo con quelli di un lavoro
pubblico già chiuso, rifatto in Quadra.

Manca la prova più importante: **un'opera reale condotta per intero in Quadra**. Finché non c'è,
tieni un riscontro con lo strumento che usavi prima.

I documenti prodotti vanno sempre **verificati dal tecnico** che li firma: Quadra è uno
strumento di supporto, non sostituisce la responsabilità professionale.

## Origine e licenza

Quadra deriva da [**Open E.Hub**](https://github.com/bbossolo/Open-E.Hub) di Davide Bottura, una
suite open source per la progettazione impiantistica, da cui ha preso l'architettura, i lettori
dei prezzari e il motore della contabilità. Gli strumenti non pertinenti al computo e alla
contabilità (copertine degli elaborati, smistamento layer DXF) sono stati tolti.

Licenza **MIT**: l'avviso di copyright originale resta nel file [LICENSE](../LICENSE) e nei
crediti dell'app.

## Piattaforma bianca

Quadra non include prezzari, cataloghi o marchi di terzi: i prezzari si scaricano dai portali
ufficiali e si caricano nell'app (vedi [CLAUDE.md](../CLAUDE.md), sezione «Porta il tuo
prezzario»). Il nome e i dati dello studio (intestazioni, logo) si impostano
dall'app, in Amministrazione.
