# Quadra

**Computo metrico e contabilità dei lavori pubblici e privati, open source, per Mac, Windows e Linux.**

Quadra porta un lavoro dal computo al certificato di regolare esecuzione in **una schermata
sola**: prezzari, elenco prezzi e analisi, computo con le sue revisioni, contratto, SAL,
perizie di variante, stato finale e CRE. Produce gli atti contabili del **D.Lgs. 36/2023
(Allegato II.14)** — e, per i lavori privati, solo quelli che servono —, confronta i preventivi
delle imprese voce per voce, scambia i dati in formato **XPWE** con gli altri programmi del
settore, **computa dal modello BIM** (file IFC o collegamento diretto con Archicad) e gira **tutto in locale**: niente account, niente cloud, niente abbonamento.

[![Ultima versione](https://img.shields.io/github/v/release/Galax65/quadra-community?label=versione)](https://github.com/Galax65/quadra-community/releases/latest)
[![Licenza MIT](https://img.shields.io/badge/licenza-MIT-blue)](LICENSE)
[![CI](https://github.com/Galax65/quadra-community/actions/workflows/ci.yml/badge.svg)](https://github.com/Galax65/quadra-community/actions/workflows/ci.yml)

![La pagina iniziale di Quadra](Docs/screenshots/inizio.png)

> **A che punto è.** Il programma copre computo e contabilità, e i conti sono
> coperti da oltre 1.900 test automatici. Gli importi sono stati verificati al centesimo
> rifacendo in Quadra un lavoro pubblico già chiuso (computo, perizia, due SAL, stato finale,
> CRE), ma nessuna opera è ancora stata condotta per intero in Quadra. Vedi [a che punto siamo](#a-che-punto-siamo).

---

## Perché esiste

Chi progetta o dirige lavori pubblici in Italia passa le giornate su prezzari regionali,
computi metrici, libretti delle misure, registri di contabilità e SAL. Gli strumenti diffusi
sono commerciali, chiusi, in buona parte solo per Windows, e tengono i dati in formati che
l'utente non controlla.

Quadra nasce da un tecnico che voleva lavorare su Mac, con i propri dati in file propri, e
con un programma di cui poter leggere i conti. È **gratuito e libero** (licenza MIT): lo puoi
usare, studiare, modificare e redistribuire, anche in uno studio o in un ente.

---

## ⬇️ Scarica

Dalla pagina [**Releases**](https://github.com/Galax65/quadra-community/releases/latest):

| Sistema | File |
|---|---|
| Mac con chip Apple (M1–M4) | `Quadra-Community-<versione>-arm64.dmg` |
| Mac con processore Intel | `Quadra-Community-<versione>-x64.dmg` |
| Windows | `Quadra-Community-Setup-<versione>.exe` |
| Linux (PC Intel/AMD) | `Quadra-Community-<versione>-x86_64.AppImage` (oppure il `.tar.gz`) |
| Linux (ARM) | `Quadra-Community-<versione>-arm64.AppImage` |

Se nell'ultima versione manca il file del tuo sistema, prendi quello della precedente dall'elenco delle
[release](https://github.com/Galax65/quadra-community/releases).

Sul Mac apri il `.dmg` e trascina **Quadra Community** in **Applicazioni**. Su Linux rendi eseguibile
l'AppImage (`chmod +x Quadra-*.AppImage`) e aprila; su Ubuntu 22.04 e successive può servire
`sudo apt install libfuse2`.

<details>
<summary><b>Primo avvio: il sistema blocca l'app?</b></summary>

L'app non è firmata digitalmente (la firma ha un costo annuo e dietro il progetto non c'è
un'azienda), quindi il sistema chiede una conferma la prima volta.

- **macOS**: *Impostazioni di Sistema → Privacy e sicurezza*, scorri fino al messaggio su
  Quadra e premi **Apri comunque**. Se macOS dice che l'app «è danneggiata», apri il
  Terminale e scrivi `xattr -cr "/Applications/Quadra Community.app"`, poi riaprila.
- **Windows**: se compare «Windows ha protetto il PC», premi **Ulteriori informazioni →
  Esegui comunque**.

</details>

### Provalo in due minuti

Nella cartella [`esempi/`](esempi/) ci sono un **computo** e una **contabilità** dimostrativi
in formato XPWE e un **modello IFC** di una piccola casa (tutti con dati inventati).

1. Nella pagina iniziale scegli **Solo computo o parcella…** → **Un computo da XPWE**
   → `Computo-dimostrativo.xpwe` (oppure **Il computo d'esempio**, già pronto).
2. **✓ Chiudi la revisione…**, poi **→ Contratto…** con un ribasso (per esempio 12,35%).
3. Nella tab **Cantiere**, **⇩ Importa una contabilità XPWE…** → `Contabilita-dimostrativa.xpwe`:
   le misure datate diventano i SAL.
4. **⎙ Stampa…** su un SAL: libretto, registro, sommario, stato d'avanzamento, certificato
   di pagamento.
5. Nella tab **Progetto**, **Modello BIM → ⇩ Apri un file IFC…** → `Modello-dimostrativo.ifc`: spunta
   un materiale (per esempio *Laterizio portante*), **＋ Assegna una voce…** e scegli un
   articolo dall'elenco prezzi a destra. Le righe di misura nascono dal modello.
   **◫ Vista 3D** mostra la casa colorata secondo il computo: un clic su un elemento lo spunta.

![Il SAL n. 1 del lavoro dimostrativo: eseguito a tutto il SAL, quantità di contratto, importi lordi e al netto del ribasso](Docs/screenshots/lavoro-sal.png)

---

## Cosa fa

Le **tab** in alto seguono il lavoro: Riepilogo, Progetto, Contratto, Cantiere, Chiusura.
A sinistra le voci della tab, al centro **una griglia**: ogni tappa si apre nella
stessa pagina, con lo stesso elenco prezzi a destra, lo stesso tasto destro e la stessa
finestra di stampa. Le tappe chiuse restano leggibili ma non si modificano più. La **guida**
completa è dentro il programma: **Guida** nella barra laterale, il
pulsante **?** in cima alla pagina, o **F1**.

**Come si comincia**
- **Una domanda sola**: a sinistra i tuoi lavori, a destra «Che cosa devi fare?». Un'opera pubblica, un lavoro
  privato, solo un computo o una parcella; o si scrive in **Trova** quello che serve.
- **Il Riepilogo** di ogni lavoro: che cosa stavi facendo, che cosa manca, che cosa scade. Ogni riga apre la pagina giusta.
- **Un file con solo quello che serve**: le altre parti si aggiungono dopo, nello stesso file.
- **L'incarico**: lo studio può fare tutto il lavoro o una parte sola (solo il progetto, solo la
  direzione dei lavori, solo il coordinamento della sicurezza). Si vedono solo le fasi e gli
  elaborati dei propri ruoli; cambiarlo non cancella niente.

**Opera pubblica o privata**
- È la prima scelta nei *Dati del lavoro*, e decide il resto. Nell'opera **pubblica** valgono
  il D.Lgs. 36/2023 e l'Allegato II.14: RUP, CUP e CIG, registro e sommario, ritenuta dello
  0,50%, atto di sottomissione, riserve, scadenziario di legge, revisione dei prezzi, CRE.
  Nell'opera **privata** restano solo gli atti che servono fra committente, impresa e direttore
  dei lavori, senza RUP, CUP, CIG, riserve né scadenze di legge: firma il committente, la
  ritenuta è quella del contratto.
- Ogni dato si scrive **una volta sola** e va in tutte le stampe; niente è obbligatorio, e un
  dato che manca resta sull'atto come spazio da completare.

**Prezzi**
- Prezzari regionali in **XML, fogli di calcolo (.xlsx) e CSV**: Quadra non ne distribuisce nessuno, li scarichi
  dal portale della tua Regione e li importi. Riconosce oggi i formati di Friuli Venezia
  Giulia, Veneto, Lombardia, Valle d'Aosta, Basilicata, Emilia-Romagna, Cratere Centro Italia,
  i prezzari nei formati regionali più comuni e gli elenchi prezzi in XPWE.
- Ricerca a parole e per codice, elenco prezzi del lavoro, **nuovi prezzi**, **analisi
  prezzi** (manodopera, materiali, noli, spese generali e utile), libreria personale di voci
  e analisi da riusare, variazioni in percentuale.
- **Aggiornamento al prezzario nuovo** (il comune chiede il computo ai prezzi del prezzario
  regionale appena uscito): gli articoli si abbinano per codice e prima di cambiare qualcosa
  si vede che cosa cambia, che cosa il prezzario nuovo non ha più e dove cambia l'unità di
  misura. Il prezzo di prima resta nello storico dell'articolo; un computo già chiuso
  non si tocca, si aggiorna la revisione nuova.

**Computo**
- Misure: parti uguali × lunghezza × larghezza × altezza/peso, detrazioni, **formule** nei
  campi (`12+250+65`), incolla da foglio di calcolo, misure riprese da un'altra voce.
- Supercategorie, categorie e subcategorie, **WBS**, modelli di struttura riusabili: l'ordine
  della struttura è quello del computo a schermo e in stampa. Lavori a misura, a corpo e oneri
  della sicurezza.
- **Più voci insieme**: si selezionano col clic sul numero (⇧ per un tratto, ⌘/Ctrl una per
  una) e in un gesto si assegnano categoria e WBS, si spostano, si tolgono.
- **Voci copiate con le misure**: da un computo all'altro, anche da una revisione chiusa
  o da un altro lavoro (⌘/Ctrl+C, ⌘/Ctrl+V), per esempio per riprendere voci intere del
  computo esecutivo in una perizia. Un computo nuovo può partire da uno che c'è già: di questo
  lavoro, di un altro file Quadra o da un XPWE.
- **Computo da Excel** di un altro programma: l'export «a stampa» (Nr., Tariffa, Designazione,
  SOMMANO) o la tabella una riga per voce; le voci entrano con le quantità e le categorie.
- **Revisioni**: PFTE ed esecutivo (e definitivo nei lavori privati), ciascuna congelata alla
  consegna, con il quadro comparativo tra una e l'altra.
- **Quadro economico** con le somme a disposizione a righe libere: importi o percentuali dei
  lavori, di altre righe o delle categorie del computo (IVA per categoria); totale fisso, con
  imprevisti e arrotondamento per differenza. **Corrispettivi professionali** secondo l'All.
  I.13 del D.Lgs. 36/2023, in più parcelle (a base di gara, aggiudicata, ricalcolata, di
  perizia) e per più categorie d'opera, copiati nel quadro economico. Per un **incarico privato**:
  a corpo, a percentuale, a ore, a prestazione, fino al netto da pagare, con il confronto
  facoltativo con i parametri del D.M. 140/2012 (equo compenso). Per una **consulenza d'ufficio (CTU)**:
  gli onorari delle tabelle del D.M. 30/05/2002 o a vacazioni, con aumenti, spese e scadenze.
- **Cronoprogramma** dal computo: le fasi sono le categorie, la durata viene da importo e
  manodopera, con precedenze, festività e chiusure del cantiere; Gantt, uomini-giorno e
  riepilogo per il PSC, che può prendere le lavorazioni da un computo e i costi della sicurezza
  da un altro (anche un computo dei soli costi della sicurezza, o un XPWE).
- **Offerte e preventivi**: la **lista delle lavorazioni da compilare in Excel** (senza prezzi)
  si manda alle imprese; i preventivi tornano **da file** (Excel o CSV, anche impaginati a modo
  loro) e si abbinano alle voci per codice o per descrizione. Il **confronto voce per voce**
  evidenzia il prezzo più basso, calcola gli importi sulle stesse quantità e fa la graduatoria;
  dall'offerta scelta nasce il contratto.

**Il Revisore: il secondo paio d'occhi**
- **Controlli mentre si lavora**, in locale e senza IA. In fondo alla pagina Quadra dice quante cose
  ci sono da correggere e da guardare; un segno le indica accanto alla voce, e un clic porta alla
  cella giusta.
- Più di 60 regole: unità e misure che non
  tornano, voci doppie, prezzi diversi dal prezzario, nuovi prezzi che il prezzario ha già,
  lavorazioni che di solito ne portano un'altra (lo scavo e il trasporto), analisi, quadro
  economico, cronoprogramma, SAL oltre il contratto.
- Ogni avviso **spiega perché** e si può chiudere con una nota, che resta nel lavoro; se i dati
  cambiano, torna. Quadra segnala e basta: non corregge niente da sé.
- **Prima di chiudere una revisione** un riepilogo dice che cosa resta aperto.- **Confronto fra due revisioni**, voce per voce, con l'effetto in euro.- Lo studio **accende, spegne e tara** le regole, e può cambiare la tabella delle lavorazioni collegate.

![Il computo di un lavoro in Quadra: in alto le tab, a sinistra le pagine, al centro le voci, a destra l'elenco prezzi](Docs/screenshots/lavoro-computo.png)

**Computo dal modello BIM**
- Il modello arriva da un **file IFC** (da qualunque programma BIM) o **direttamente da
  Archicad (29 e 30)**, collegato mentre è aperto, senza esportare niente. Nella pagina *Modello BIM*
  si vedono gli elementi **per materiali** (gli strati di muri, solai e coperture, raggruppati
  per materiale, con gli elementi a cui appartengono) o **per elementi**, filtrati per piano e per tipo
  (per esempio il calcestruzzo dei soli pilastri dell'interrato),
  e per ciascuno se è già computato e con quali voci.
- Si spuntano elementi, strati o materiali interi e si assegna una voce dell'elenco prezzi: si
  sceglie **come si misura** (superficie o volume dello strato, lunghezza, altezza, perimetro
  e superficie dei locali, pezzi…) e **ogni elemento diventa una riga di misura**, con ogni
  quantità nella sua colonna: lunghezze in LUNG., larghezze e spessori in LARG., altezze in
  H/PESO, superfici, volumi e pezzi in PAR.UG.
- **Misure composte e correttivi**: per esempio perimetro × altezza del locale, o il volume
  del calcestruzzo × 100 kg/m³ per il ferro, con la nota che lo spiega. Il correttivo va nella
  colonna libera e resta quando il modello cambia.
- **Aggiorna il computo dal modello**: dopo una modifica al progetto rilegge le quantità, solo
  nelle colonne che vengono dal modello, e **confronta le due letture**: elementi nuovi, cambiati
  e spariti. Una voce assegnata si cambia o si toglie dal suo codice nella pagina del modello.
- Le voci si possono **memorizzare nel modello** (proprietà «Quadra» in Archicad, o una copia
  del file IFC) e riprendere in un altro computo; con le sostituzioni grafiche di Archicad si
  colorano gli elementi computati, quelli da computare e quelli a cui si sta assegnando una voce.
  Nessuna quantità inventata: se il modello non la dà, la riga non nasce.
- **Vista 3D** del modello, dentro Quadra: gli elementi colorati secondo il computo (computati,
  in parte, da computare, scelti), con gli stessi filtri della pagina (piano, tipo, solo non
  computati). Un clic su un elemento lo spunta come nella tabella, e quello che si spunta nella
  tabella si accende nel modello; poi «solo i scelti», un piano di taglio orizzontale, i colori
  dei materiali del file e l'immagine della vista. La vista si può **fissare in alto**: resta visibile
  mentre scorri la tabella, e il clic su un elemento porta alla sua riga. La geometria viene dal file IFC (anche per un
  modello letto da Archicad: si apre un IFC esportato dallo stesso progetto).

![La pagina Modello BIM: i materiali del modello dimostrativo con gli elementi a cui appartengono, area, volume, stato del computo e voci assegnate](Docs/screenshots/modello-bim.png)

![La vista 3D del modello dimostrativo: in verde gli strati computati, in arancio i materiali scelti, in grigio quello che resta da computare](Docs/screenshots/modello-3d.png)

![La finestra «come si misura»: il volume del calcestruzzo per un correttivo di 100 kg di ferro per m³](Docs/screenshots/modello-misura.png)

![Le righe nate dal modello nel computo: il volume di ogni elemento in PAR.UG. e il correttivo in H/PESO](Docs/screenshots/modello-computo.png)

**Contratto e contabilità**
- Il contratto nasce da un computo chiuso, **a ribasso** o **a prezzi unitari**, ed è
  subito in vigore. Si può anche aprire una **contabilità senza computo**.
- **SAL** con l'eseguito a tutto il SAL; le voci che superano la quantità di contratto si
  vedono in blu. Importi in calce **lordi**, il ribasso a parte.
- **Perizie di variante** con il confronto sul contratto vigente e su quello originario, i
  limiti dell'**art. 120** (quinto d'obbligo, 15%, 50%), i nuovi prezzi ribassati o no voce per voce, l'atto di sottomissione.
- **SAL finale**, stato finale, conto finale e **certificato di regolare esecuzione** con i
  contenuti dell'art. 28 All. II.14 e il controllo dei tre mesi dall'ultimazione. Lo stato
  finale non ha certificato di pagamento: il saldo, ritenute comprese, è lo stesso in stato
  finale, conto finale, relazione e CRE, verificato al centesimo su un lavoro reale.
- **Revisione dei prezzi** (art. 60 e All. II.2-bis): indice del mese di aggiudicazione e
  indice di ogni SAL, soglia del 3% e 90% dell'eccedenza, **SAL revisionale** in stampa e
  compensazione nel certificato di pagamento.
- Dati della contabilità: consegna, sospensioni e proroghe con il termine vigente,
  anticipazione, ritenute, penali, pagamenti.
- Cantiere: giornale dei lavori, lavori in economia e registro degli atti; nell'opera pubblica
  anche riserve e scadenziario di legge. Firma dei SAL con l'**impronta** del documento.
**Stampe ed export**
- PDF in **PDF/A-2b**: computo, computo consuntivo, elenco prezzi, stima dei lavori, analisi;
  **libretto delle misure, libretto dei ferri, registro di contabilità, sommario, stato d'avanzamento,
  certificato di pagamento**, perizia, quadro comparativo, verbale dei nuovi prezzi, stato
  finale, conto finale, CRE, SAL revisionale. **Anteprima** con foglio, margini e carattere
  regolabili e le **opzioni di contenuto**: descrizione intera o accorciata, misure o solo
  quantità, raggruppamento per categorie o WBS, riepiloghi, computo senza prezzi, copertina,
  luogo, data e firme in calce.
- Fascicoli in DOCX e ODT, tabelle in .xlsx, contabilità in formato aperto.
- **XPWE** in ogni tappa: computo, perizia e contabilità, con le misure datate o «a tutto il
  SAL», anche per continuare in Quadra un lavoro iniziato con un altro programma, o per
  confrontarne i totali; la contabilità di ogni SAL si esporta in XPWE partita per partita.
  Un computo esportato si rilegge **senza perdite** (struttura, sotto-computi, nuovi prezzi,
  analisi), e le analisi dei file degli altri programmi entrano come analisi del lavoro.

**I dati al sicuro** (app desktop)
- **Versioni precedenti**: a ogni «Salva» Quadra tiene una copia datata del lavoro (le 10 più recenti,
  una al giorno per 30 giorni, una al mese). Si guardano in sola lettura e si ripristinano in un file
  nuovo, senza toccare quello di adesso.
- **All'apertura** controlla che il file sia intero, e avvisa se viene da una versione più recente.
- Ogni minuto una **copia di recupero** delle modifiche non salvate; il salvataggio non lascia mai un
  file a metà. 
- **«Il mio studio»** (*Impostazioni*): tecnici, logo, modelli, regole e predefiniti in una cartella che si può
  mettere su un NAS, uguale per tutti i computer, con un **backup automatico** a parte. I lavori stanno a
  parte, ognuno nella cartella che dici tu.
- **«Archivio del lavoro…»**: lavoro e documenti in uno zip, con le impronte dei file.

![Il confronto voce per voce di tre preventivi caricati da file: in verde il prezzo più basso, in fondo importi, ribasso e graduatoria](Docs/screenshots/offerte-confronto.png)

![L'anteprima di stampa del computo con le opzioni di foglio e di contenuto](Docs/screenshots/stampa-opzioni.png)

![Una pagina del registro di contabilità prodotto da Quadra](Docs/screenshots/registro.png)

**Misure da PDF e da DXF**
- Si apre una **tavola di progetto in PDF** (meglio vettoriale, esportata dal CAD), si dà la
  **scala** a ogni pagina — il rapporto (1:100) se il PDF è in scala, o la **taratura** su una
  quota nota — e ci si disegnano sopra **lunghezze, aree e conteggi**, con l'aggancio ai vertici
  vicini e agli estremi delle linee del disegno, e Maiusc per i tratti orizzontali e verticali.
- Le misure scelte diventano le **righe di misura di una voce**: la lunghezza in LUNG., l'area e
  i pezzi in PAR.UG., il correttivo in H/PESO (l'altezza di un muro misurato in pianta, lo
  spessore di un massetto). Una misura può essere una **detrazione**.
- **Le righe seguono le misure**: ritoccando una misura, o cambiando la scala, le righe del
  computo in lavorazione si aggiornano da sole; il correttivo resta.
- Il PDF resta sul computer: il lavoro conserva le misure, il nome e l'impronta del file.
- Da un **DXF** le misure si leggono dal disegno, layer per layer: le polilinee chiuse diventano
  aree, linee e polilinee aperte lunghezze, i blocchi conteggi per nome; con le unità del file,
  senza scala da dare. Il lettore DXF viene da [Open-E.Hub](https://github.com/bbossolo/Open-E.Hub) (MIT).

![Le misure lette da un DXF di prova: le stanze come aree, i muri come lunghezze, le porte contate per blocco](Docs/screenshots/misure-dxf.png)

---

## A che punto siamo

| | |
|---|---|
| ✅ Fatto | Computo, contratto, SAL, perizie, stato finale e CRE nella stessa schermata; opera pubblica o privata; incarico per una parte sola del lavoro; tutte le stampe contabili con i riferimenti dell'art. 12 All. II.14; quadro economico, corrispettivi e cronoprogramma; revisione prezzi (art. 60); preventivi da file e confronto voce per voce; voci in gruppo e copiate con le misure, aggiornamento al prezzario nuovo; computo dal modello BIM (IFC e Archicad 29 e 30) con misure composte e correttivi; **il Revisore** (controlli mentre si lavora, confronto fra revisioni, regole regolabili); validità dei prezzari e registro delle norme citate; **versioni precedenti** e controllo del file all'apertura; misure da PDF con scala e taratura e da DXF per layer; computo da Excel; XPWE in lettura e scrittura; PDF/A; guida nel programma; assistente IA facoltativo (server MCP locale: legge il lavoro e il modello BIM, controlla e propone, si accetta in Quadra); Mac, Windows e Linux. |
| 🔜 Prossimo | Un'interfaccia più leggibile. Un'opera reale condotta per intero in Quadra e le correzioni che ne escono; prova dell'installatore su Windows (la prova dell'app vera ci gira già in automatico); backup dei dati provato su un secondo computer; validazione PDF/A; schermate e manuale rifatti. |
| 🌱 Più avanti | Firma del codice, versione iPad. |

Per collegare un assistente IA (facoltativo) c'è
[L'assistente IA](Docs/11-Assistente-IA.md). Il dettaglio è nella [roadmap](ROADMAP.md); le novità di ogni versione nel
[CHANGELOG](CHANGELOG.md).

---

## 🤝 Cerchiamo aiuto

Quadra è fatto da una persona sola, nel tempo libero. Servono soprattutto **tecnici che lo
usino** e ci dicano dove sbaglia, più che codice. In ordine di utilità:

1. **Provalo su un lavoro vero** (progettisti, direttori dei lavori, RUP, uffici tecnici).
   Rifai in Quadra un computo o un SAL che hai già chiuso con un altro programma e confronta
   gli importi: ogni differenza, anche di un centesimo, è una
   [segnalazione preziosa](https://github.com/Galax65/quadra-community/issues/new?template=bug.yml).
   Basta un file XPWE con dati di fantasia per riprodurla: **non allegare mai dati di un
   progetto reale**.
2. **Il tuo prezzario regionale non viene letto?** Apri una
   [issue](https://github.com/Galax65/quadra-community/issues/new?template=proposta.yml) indicando la
   Regione, l'anno e il link al portale ufficiale da cui si scarica. Se sai programmare, un
   lettore nuovo è un file in
   [`src/tools/computo/engine/parsers/`](src/tools/computo/engine/parsers/) più una riga di
   registro: vedi [CLAUDE.md §2](CLAUDE.md#2-porta-il-tuo-prezzario-computo).
3. **Normativa.** Revisione prezzi, contabilità semplificata sotto i 40.000 €, appalti misti,
   accordi quadro: se conosci bene un punto dell'Allegato II.14 o dell'art. 60 e vedi che
   Quadra lo tratta male, scrivilo. Una citazione precisa vale più di cento righe di codice.
4. **Windows.** Lo sviluppo avviene su Mac: chi usa Windows può dire cosa non va
   nell'installazione, nei file, nelle stampe.
5. **Stampe.** Un modello di atto usato dalla tua stazione appaltante, con le sue colonne e le
   sue diciture, aiuta a rendere le stampe accettabili ovunque.
6. **Codice.** TypeScript, motori puri e testati, nessun framework pesante. Guarda le issue con
   l'etichetta [`good first issue`](https://github.com/Galax65/quadra-community/labels/good%20first%20issue)
   e leggi [CONTRIBUTING](CONTRIBUTING.md).

Per domande e idee che non sono un errore usa le
[Discussions](https://github.com/Galax65/quadra-community/discussions).

---

## 🧭 Dal codice sorgente

Serve [**Node.js**](https://nodejs.org) 24.15 o superiore.

```bash
git clone https://github.com/Galax65/quadra-community.git
cd quadra
npm install           # una volta sola
npm start             # apre l'app desktop
npm run serve         # oppure: nel browser, all'indirizzo che compare
                      # (dopo npm run build:web basta anche aprire Quadra.html col doppio clic)
npm test              # i test
npm run build:mac     # il .dmg in dist/ (su macOS); build:win su Windows, build:linux per Linux
```

**Com'è fatto.** Un'app [Electron](https://www.electronjs.org) che ospita pagine HTML
autonome costruite con Vite: l'**hub** (`src/hub/`) e gli strumenti (`src/tools/`), che si
parlano con un bus di messaggi tipizzato ([`src/shared/bus.ts`](src/shared/bus.ts)). Lo
strumento principale è **Lavoro** ([`src/tools/lavoro/`](src/tools/lavoro/)), con il
modello dei dati in [`src/shared/lavoro/`](src/shared/lavoro/); i conti della contabilità
li fa il motore puro di [`src/tools/contabilita/engine/`](src/tools/contabilita/engine/),
senza DOM e testato da Node. Le librerie esterne stanno in [`vendor/`](vendor/): niente
CDN, niente rete.

| Documento | Per |
|---|---|
| [Perché Quadra](Docs/00-Perche-Quadra.md) | origine, obiettivi, stato |
| [Guida utente](Docs/02-Guida-Utente.md) | usare il programma |
| [Panoramica e architettura](Docs/01-Panoramica-e-Architettura.md) | come sono incastrati i pezzi |
| [Build e release](Docs/03-Build-e-Release.md) | installer, versioni, CI |
| [Un lavoro, un modulo](Docs/07-Un-lavoro-un-modulo.md) | il disegno dello strumento Lavoro |
| [CONTRIBUTING](CONTRIBUTING.md) · [CLAUDE.md](CLAUDE.md) | lavorarci, a mano o con un assistente AI |
| [Tutta la documentazione](Docs/README.md) | indice |

Le release si costruiscono da sole su GitHub Actions a ogni tag `v*`.

<!-- VERSIONS:START — auto-generato da versions.js (`npm run sync:readme`). NON editare a mano. -->
**Quadra v2.10.0**
<!-- VERSIONS:END -->

---

## Licenza e note

Distribuito con **licenza MIT** ([LICENSE](LICENSE)): uso libero, anche commerciale, senza
garanzia. Quadra deriva da [Open E.Hub](https://github.com/bbossolo/Open-E.Hub) di Davide
Bottura (MIT), da cui ha preso l'architettura, i lettori dei prezzari e il primo motore della
contabilità — vedi [origine e licenza](Docs/00-Perche-Quadra.md#origine-e-licenza).

Quadra **non include prezzari, cataloghi o dati di terzi**: i prezzari sono dei rispettivi enti
ed editori e li importa l'utente. I formati di interscambio sono letti e scritti solo a fini di
interoperabilità. Le librerie incluse e le loro licenze sono in [NOTICE.md](NOTICE.md).

Quadra è uno **strumento di supporto**: gli atti prodotti vanno verificati dal tecnico che li
firma, che ne resta responsabile.

Partecipando accetti il [codice di condotta](CODE_OF_CONDUCT.md). Una **vulnerabilità** non va
in una issue pubblica: segui [SECURITY.md](SECURITY.md).
