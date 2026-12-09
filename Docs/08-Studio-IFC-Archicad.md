# 08 — Studio: computo dal modello (Archicad e IFC)

> Stato: **studio preliminare**, niente codice. Il computo dal modello è
> previsto **dopo la 1.0** (vedi [ROADMAP](../ROADMAP.md), «Dopo la 1.0 —
> modello BIM»). Questo documento prepara il lavoro: come Quadra parla con
> Archicad, come si assegnano le voci nei due sensi, che cosa si misura, e
> che ruolo resta all'IFC.

## 1. L'obiettivo

Dal modello Archicad, Quadra **legge gli elementi e le loro quantità**,
permette di **assegnare le voci di elenco prezzi** (anche a gruppi: una
parete → muratura, cappotto, intonaco interno, tinteggiatura), **scrive il
computo con le quantità già misurate** e mostra **sul modello** quali elementi
sono computati e quali no.

L'assegnazione va nei **due sensi**:

- **da Archicad a Quadra**: il modello porta elementi, strati, quantità,
  classificazioni, e le scelte del progettista (escludere un elemento,
  aggiungere una voce);
- **da Quadra ad Archicad**: Quadra scrive sugli elementi lo stato del computo
  e le voci assegnate, e li evidenzia in Archicad.

Come PriMus IFC, ma pensato per Archicad e dentro la catena di Quadra
(computo → revisioni → contratto → SAL).

Principi fermi:

- **Il tecnico decide.** Le regole propongono, niente entra nel computo senza conferma.
- Ogni riga di misura **ricorda l'elemento** (e lo strato) e la **regola** da cui viene.
- **Niente quantità sostitutive**: se il dato di Archicad manca, la riga resta
  vuota e segnalata, non stimata («niente sostituzioni», CLAUDE.md § 5).
- Niente AI per ora: assegnazione per **regole e filtri**.

## 2. Da dove si parte: Dedalo

Prima di Quadra il computo da Archicad era fatto da **Dedalo**, un programma
Python dell'autore che lavora accanto ad Archicad aperto. Non è nel
repository. Qui interessa per tre motivi: dimostra che la strada funziona,
e se ne riusano i metodi di misura e il modo di scegliere le regole.

### 2.1 Come parla con Archicad
Dedalo **non usa l'IFC**: lavora dal vivo con l'**interfaccia JSON di
Archicad** (porta locale, attiva con Archicad aperto) e con il componente
aggiuntivo libero **Tapir**. I comandi che usa sono la mappa di quello che
serve a Quadra:

| Cosa | Comandi |
|---|---|
| Elementi del progetto | `GetAllElements`, `GetSelectedElements` |
| Proprietà e quantità degli elementi | `GetAllPropertyNames`, `GetPropertyIds`, `GetPropertyValuesOfElements` |
| **Strati** (componenti) e le loro quantità | `GetComponentsOfElements`, `GetPropertyValuesOfElementComponents` |
| Classificazioni | `GetClassificationSystems`, `GetClassificationsOfElements`, `GetDetailsOfClassificationItems` |
| **Scrivere nel modello** | `CreatePropertyGroup`, `CreatePropertyDefinition`, `SetPropertyValuesOfElements` |
| **Evidenziare e selezionare** (Tapir) | `HighlightElements`, `ChangeSelectionOfElements`, `GetSelectedElements` |
| Altro (Tapir) | `GetDetailsOfElements`, `GetLayers`, opzioni di progetto |

### 2.2 I metodi di misura
Una trentina di metodi, ognuno «quantità nativa di Archicad × fattore»,
oppure una formula con le variabili H, L, A e V:

- **strato**: superficie, volume;
- **elemento**: lunghezza, lunghezza al netto delle porte, superficie, volume netto, altezza;
- **zone**: pavimento, soffitto, pareti lorde, pareti vuoto per pieno con
  soglia, perimetro al netto delle porte (battiscopa), volume, altezza;
- **coperture**: sviluppo delle grondaie dal perimetro della falda, colmi e compluvi;
- **scavi**: trincea, splateamento, con sfrido;
- **scale**: superficie in pianta, struttura, rivestimento;
- **parapetti**: superficie, peso al metro;
- **facciate continue**: montanti e traversi;
- **pezzi**: numero.

Dove il metodo non si applica al tipo di elemento, o il dato non c'è, la
quantità è zero con un avviso, non un ripiego.

### 2.3 Come sceglie la regola
- **Parole chiave a parola intera** sul testo dell'elemento o dello strato
  (materiale da costruzione, struttura composta, nome dell'oggetto): «WC» non
  trova «WC1».
- **Classificazione** richiesta, facoltativa.
- **Stato di ristrutturazione**: nuovo, esistente, da demolire, o tutti.
- Vince la regola più specifica. Se due regole con codici diversi vincono alla
  pari, **non assegna**: decide il tecnico.

### 2.4 Cosa non si riprende
- **Prezzi e listino scritti nel modello.** Dedalo scrive su ogni elemento
  codice, prezzo, listino e un blocco codificato. Invecchiano col prezzario e
  appesantiscono il modello. In Quadra **i prezzi stanno solo in Quadra**; nel
  modello vanno codici e stato.
- **Un file unico con la sua interfaccia, i suoi riepiloghi e le sue
  esportazioni.** In Quadra il computo entra nella catena esistente: revisioni,
  confronti, stampe, XPWE.
- **La stima preliminare** (forme con l'impronta dell'edificio, pacchetti
  parametrici): fuori da questo studio, si valuta a parte.

## 3. La strada principale: collegamento diretto con Archicad

Quadra è un'app Electron: il processo principale può chiamare l'interfaccia
JSON di Archicad sulla porta locale **senza Python**. Le chiamate sono le
stesse di Dedalo, perché il pacchetto Python `archicad` ne è solo un involucro.
Serve Archicad aperto sullo stesso computer, con Tapir installato per
l'evidenziazione.

### 3.1 Da Archicad a Quadra
- **Lettura del modello**: elementi, piano, tipo, struttura composta o oggetto,
  classificazione, stato di ristrutturazione, quantità dell'elemento e di ogni
  strato, zone con le loro superfici.
- **Le scelte fatte in Archicad**, tramite due proprietà Quadra compilabili a mano:
  - «Quadra · escludi» (sì/no): arredi, riferimenti, oggetti di contesto;
  - «Quadra · voci in più»: codici da aggiungere a quell'elemento oltre alle regole.
- **Selezione in Archicad → Quadra**: si selezionano elementi in Archicad e
  Quadra mostra le loro voci (o propone le regole per assegnarle).

### 3.2 Da Quadra ad Archicad
- **Proprietà scritte da Quadra** su ogni elemento, in un gruppo «Quadra»
  creato da Quadra stessa:
  - «Quadra · stato»: computato / non computato / escluso / da rivedere;
  - «Quadra · voci»: i codici assegnati, leggibili (es. `22.1.FG2.02.C; 46.2.KM1.04.A`).
- **Vista in Archicad**: una **sostituzione grafica** per «Quadra · stato»
  (grigio, verde, trasparente, arancio) e un **abaco** dei non computati.
  Si consegnano pronti da importare.
- **Quadra → selezione in Archicad**: clic su una voce o su un gruppo e i suoi
  elementi si evidenziano in Archicad. **Archicad stesso fa da visore 3D.**

### 3.3 Assegnazione per tipo, non per elemento
Il lavoro si fa una volta per tipo, e ogni elemento nuovo di quel tipo si
computa da solo:

- **struttura composta** (es. «MURO - Perimetrale - Cappotto - Controparete»):
  una voce per **strato**, legata al materiale da costruzione (Poroton →
  muratura in m³, lana di roccia → cappotto in m², gesso → intonaco interno in
  m²), più le voci dell'intero muro (facce, spigoli, vani);
- **oggetto di libreria** (porte, finestre, grondaie, sanitari): voci a numero,
  a lunghezza o a superficie;
- **zone**: pavimenti, soffitti, pareti, battiscopa per categoria di zona;
- **classificazione, piano e stato di ristrutturazione** come filtri in più;
- **eccezioni** sul singolo elemento, da Quadra o con «Quadra · voci in più»
  in Archicad.

Un insieme di regole per tipo è un **gruppo di voci**: si salva nella
**libreria personale** e si riusa da un lavoro all'altro.

### 3.4 Regole di misura italiane
- **Vuoto per pieno** con soglia impostabile per voce (es. si deducono solo i
  vani oltre 2 m²): Archicad dà sia le superfici nette sia l'area di porte,
  finestre e fori, quindi la regola è calcolabile.
- Ogni riga di misura generata porta nella descrizione l'**ID dell'elemento
  Archicad** e il piano (leggibili in stampa) e, nascosti, il GUID, lo strato e
  la regola.

## 4. La pagina «Modello» in Lavoro

Stessa logica del resto di Lavoro (la sidebar per navigare, la barra per
lavorare sulla pagina):

- **a sinistra** l'albero: piani → tipi di elemento → strutture composte e
  oggetti, con il conteggio «computati / totali» su ogni ramo;
- **al centro** l'elenco degli elementi del ramo scelto, con quantità, stato e
  voci; filtro rapido **solo non computati**;
- **a destra** le **regole** e i **gruppi di voci** che misurano il ramo o
  l'elemento, con l'anteprima delle quantità prima di confermare;
- **in basso** la solita griglia delle voci del computo; clic su una voce →
  i suoi elementi in Archicad.

| Stato | Colore (dai token) | Significato |
|---|---|---|
| Non computato | grigio | nessuna regola lo misura |
| Computato | verde | almeno una voce lo misura |
| Escluso | trasparente | scelto apposta |
| Da rivedere | arancio | cambiato o sparito dopo l'ultima lettura del modello |
| Doppione | rosso | misurato due volte dalla stessa voce |

### 4.1 Il modello cambia
A ogni nuova lettura Quadra confronta per GUID con la lettura precedente e fa
un **resoconto**: elementi nuovi (non computati), spariti, cambiati (quantità
diverse). Poi:

- in una **revisione aperta** si aggiornano le righe, con il resoconto da accettare;
- in una **revisione consegnata** si propone una **revisione nuova**, come già
  fa «Aggiorna prezzi».

### 4.2 Salvataggio
Il `.quadra` conserva la **lettura del modello** usata per il computo
(elementi, strati, quantità; niente geometria), così il computo si riapre e si
stampa anche senza Archicad. Ricorda il nome del progetto Archicad. Alla
lettura successiva propone il confronto del § 4.1.

## 5. La seconda strada: IFC

Serve quando Archicad non è aperto, o il modello viene da un altro programma.

- **Visore** dentro Quadra (fatto): **web-ifc** per la geometria e **three.js**
  per il disegno, usati direttamente, senza That Open Components (più strumenti
  pronti, ma più pesante e con più dipendenze); licenze MPL-2.0 e MIT
  compatibili con quella di Quadra. Scartato **xeokit**, perché la sua licenza
  AGPL obbligherebbe Quadra a cambiare la propria. IfcOpenShell (Python) più
  avanti, per le quantità dalla geometria. Com'è fatto:
  - le librerie stanno in `vendor/` (`npm run vendor:visore`) e si caricano
    solo all'apertura della vista; il motore WebAssembly è in base64 dentro uno
    script, perché l'app desktop apre le pagine da `file://`, dove `fetch()`
    non legge i file locali;
  - la geometria di ogni entità del file si lega all'elemento del modello con
    le stesse regole della lettura (`leggiIfc` con la mappa della geometria:
    stesso GUID, le parti esplose portano al loro strato, i pezzi di un assieme
    all'assieme);
  - colori, visibilità e clic vengono da un modulo puro
    (`src/shared/bim/visore.ts`, con i test); il disegno è in
    `src/tools/lavoro/visore-bim.ts`. La tela è una sola: a ogni ridisegno della
    pagina torna nel suo posto con i colori aggiornati;
  - il `.quadra` non conserva la geometria: dopo aver riaperto un lavoro, per
    la vista 3D si riapre il file IFC.
- **Stesse regole e stessi gruppi di voci** del collegamento diretto: cambia
  solo da dove arrivano gli elementi e le quantità.
- **Ritorno verso il programma di modellazione**:
  - un file **BCF** con gli elementi non computati, da importare nella gestione
    delle segnalazioni di Archicad (o di qualunque programma BIM), che li
    evidenzia per GUID;
  - oppure un IFC riscritto con un insieme di proprietà `Quadra`.

### 5.1 Il traduttore IFC di Archicad: cosa ha mostrato il modello di prova
Prova su un piccolo edificio in Archicad 29 (quattro piani compresi
fondazioni e copertura), esportato in IFC2x3 Coordination View 2.0 con
l'aggiunta per le quantità:

- **quantità presenti e buone**:
  - le Base Quantities IFC;
  - soprattutto le **quantità Archicad in italiano**: superfici nette delle
    due facce dei muri, area di porte e finestre, superfici superiore,
    inferiore e dei bordi dei solai, lati e volume delle fondazioni;
- **strati esportati uno per uno** (preservazione dei materiali: «esplodi
  tutto»), ciascuno con area, volume e spessore;
- **fondazioni senza Base Quantities** (limite noto), ma con le quantità
  Archicad: nessun problema;
- **ogni elemento porta il GUID di Archicad** (attributo Tag e proprietà «ID
  unico») oltre a quello IFC: il collegamento con il modello vivo è diretto;
- **IFC2x3 basta**: non serve passare a IFC4.

Da correggere nel traduttore:

1. **Elementi da esportare: tutti**, non solo i visibili. Altrimenti un lucido
   spento fa sparire elementi dal computo senza che nessuno se ne accorga.
2. **Zone**: nel file di prova non c'erano. Senza zone non si computano
   pavimenti, soffitti e pareti per locale.
3. **GUID stabili**: va provata una seconda esportazione dopo una piccola
   modifica. Copia/incolla, cancella-e-ridisegna ed elementi esplosi producono
   GUID nuovi, quindi elementi «nuovi» per Quadra: va scritto nella guida per
   chi modella.

## 6. Tappe proposte (dopo la 1.0)

1. **Collegamento con Archicad**: Quadra si collega ad Archicad aperto, legge
   elementi, strati e quantità, e li mostra nella pagina «Modello», senza computo.
2. **Ritorno in Archicad**: gruppo di proprietà «Quadra», scrittura dello
   stato, evidenziazione con Tapir, sostituzione grafica e abaco pronti.
3. **Regole e righe di misura**: i metodi di misura (§ 2.2), una voce più un
   filtro danno righe nel computo, con stato computato/non computato.
4. **Gruppi di voci** per struttura composta, oggetto e zona; libreria personale.
5. **Modello che cambia**: confronto e resoconto (§ 4.1).
6. **IFC**: visore, stesse regole, BCF verso il programma di modellazione.

## 7. Da verificare prima del codice
- La porta e i comandi dell'interfaccia JSON in **Archicad 29**, chiamati
  direttamente da Electron (Dedalo li usa attraverso il pacchetto Python).
- **Tapir** per Archicad 29: versione e comandi di evidenziazione.
- **Sostituzione grafica e abaco**: come si consegnano pronti da importare
  (file di attributi o modello di progetto).
- **Zone** nel modello di prova, e **GUID stabili** dopo una riesportazione.

## Fonti
- ACCA, PriMus IFC — pagina prodotto: <https://www.accasoftware.com/en/primus-ifc>
- ACCA, guida rapida PriMus-IFC v8: <https://bimsoftwaretraining.accasoftware.com/it/wp-content/uploads/sites/7/2020/09/PriMus-IFC_mini_guida_.pdf>
- ACCA BibLus, computo automatico dal modello 3D: <https://biblus.acca.it/computo-metrico-automatico-dal-modello-3d/>
- Graphisoft, ARCHICAD Python / JSON (guida introduttiva): <https://dl.graphisoft.com/Python/ARCHICAD-Python_Connection_Getting_Started.pdf>
- Pacchetto Python `archicad` (involucro dell'interfaccia JSON): <https://pypi.org/project/archicad/>
- Tapir, comandi JSON aggiuntivi per Archicad: <https://github.com/ENZYME-APD/tapir-archicad-automation>
- Graphisoft, Data Conversion for IFC Export (Base Quantities): <https://help.graphisoft.com/SOLO/27/INT/_AC27_Help/121_IFC/121_IFC-42.htm>
- Graphisoft Community, Base Quantities with IFC export: <https://community.graphisoft.com/t5/Collaboration-with-other/Base-Quantities-with-IFC-export/m-p/257261>
- Graphisoft Community, Base Quantities for Objects 2025: <https://community.graphisoft.com/t5/Collaboration-with-other/Base-Quantities-for-Objects-2025/td-p/652161>
- Graphisoft Community, BaseQuantities Export MEP: <https://community.graphisoft.com/t5/Project-data-BIM/BaseQuantities-Export-MEP/m-p/718474>
- Graphisoft, BCF in Archicad: <https://help.graphisoft.com/AC/22/ITA/_AC22_Help/080_Collaboration/080_Collaboration-74.htm>
- That Open Engine, web-ifc: <https://github.com/ThatOpen/engine_web-ifc>
