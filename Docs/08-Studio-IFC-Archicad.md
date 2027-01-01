# 08 — Studio: computo dal modello (Archicad e IFC)

> Stato: **fatto in buona parte**. Il computo dal modello è uscito con la
> **1.0.0** (3 dicembre 2026) e si è completato nelle 1.x (correttivi, misure
> composte, simili, visore 3D). Questo documento è nato come studio, prima del
> codice: le sezioni 1–5 descrivono il progetto com'era stato pensato. Il
> paragrafo qui sotto dice cosa c'è davvero e dove il codice si è scostato;
> quello che resta è nella [ROADMAP](../ROADMAP.md), «Modello BIM e computo
> assistito».

## Com'è oggi

Il codice è in `src/shared/bim/` (modulo puro: `modello.ts` per elementi,
strati, metodi di misura e regole; `regole.ts` per la matrice delle regole;
`ifc.ts` e `archicad.ts` per le due fonti;
`visore.ts` per colori e clic della vista 3D) e in `src/tools/lavoro/`
(`bim-pagina.ts`, `comandi-bim.ts`, `visore-bim.ts`). La pagina è «Modello
BIM», sotto Computo.

**Fatto**

- **Un modello solo, due fonti**: un file IFC (da qualunque programma BIM) o
  Archicad aperto, letto dal vivo con i soli comandi ufficiali `API.*`
  dell'interfaccia JSON (ponte `ehub:archicad` in `main.js`). Da lì in poi
  elementi, strati e quantità hanno gli stessi nomi.
- **Vista per materiali e per elementi**, con filtri per stato, struttura e
  materiale; i piani nell'ordine della proprietà espressione «Quadra / Piano
  Ospite» (numero e nome), perché l'interfaccia JSON di Archicad (29 e 30) non
  dice il piano di un elemento.
- **Assegnazione**: si spuntano elementi o materiali (anche quelli selezionati
  in Archicad) e si assegna una voce dall'elenco prezzi; ogni elemento o strato
  diventa una riga di misura che ricorda da dove viene (`bim` sulla riga).
  Metodi di misura per tipo di quantità, **misure composte** («perimetro ×
  altezza») e **correttivo** con la sua nota (100 kg di ferro per m³).
- **⇉ Voci ai simili**: le voci di un elemento passano agli elementi della
  stessa categoria e con lo stesso nome (`propagaAiSimili`).
- **⚙ Regole** (`regole.ts`): la matrice delle regole di Dedalo (Excel, foglio
  «Matrice_Regole») si importa così com'è e si riesporta nello stesso formato.
  Una regola ha un ambito (strati per materiale, strutture, elementi, zone),
  parole chiave a parola intera, classificazione e stato di ristrutturazione, e
  dà codice, misura e correttivo; «NC» esclude dal computo. Vince la regola più
  precisa (classificazione, poi parole più lunghe, poi stato preciso); a pari
  merito valgono tutte, salvo stesso codice e misura con correttivi diversi
  (conflitto, non assegnato); nelle zone ogni misura sceglie da sé. I metodi di
  Dedalo diventano quelli di Quadra (il battiscopa è il perimetro della zona meno
  la larghezza delle porte, `Zone_DoorsWidth`); quelli senza equivalente
  (pareti nette dei rivestimenti, superfici delle proprietà espressione del
  modello di Dedalo…) restano nella regola come «da sistemare». «Applica al
  modello» mostra prima che cosa nasce, poi crea le righe come «Riprendi»
  (articoli dall'elenco o dai prezzari, mai prezzi inventati). Per le regole
  Quadra legge anche la **classificazione** degli elementi: da Archicad
  (`GetClassificationsOfElements`) e dall'IFC (`IfcClassificationReference`);
  senza, vale il tipo di elemento.
- **Scale e parapetti** (`quantitaDerivate` in `modello.ts`): linea di
  percorrenza (`Stair_WalkingLineLength`), superficie delle alzate
  (`Stair_FrontSurfaceArea`: provata, è numero di alzate × alzata × larghezza),
  numero di alzate (dall'IFC, o altezza / `Stair_DefaultRiserHeight`: Archicad
  29 dal vivo non dà il numero), numero di pedate (solo IFC), pedate e
  pianerottoli (percorrenza × `Stair_FlightWidth`), pedate e alzate; parapetto:
  lunghezza in pianta (`Railing_ReferenceLine2DLength`) oltre allo sviluppo 3D.
  Nell'IFC di Archicad «Area» vale come area in pianta. I metodi di Dedalo per
  scale e parapetti hanno tutti la loro misura.
- **Senza voce** (le «EP mancanti» di Dedalo; `scoperti` e `daCompletare` in
  `regole.ts`): ciò che il computo non misura e le regole non prendono, in gruppi
  con la regola da completare (anche come matrice Excel con le righe senza codice).
- **Confronto fra due letture** (`confronto.ts`, § 4.1): per GUID, solo fra
  letture della stessa fonte; nuovi, spariti, cambiati (con che cosa), le righe
  del computo che cambiano, «Nuova revisione…» se il computo è chiuso. Le
  novità restano nel lavoro (`bimNovita`) finché non si segnano viste. Provato
  sul modello vero: due letture di fila danno zero novità, dal vivo e dall'IFC.
- **Regole nella libreria dello studio** (`libreria-regole.ts`, § 3.3): «★ Nella
  libreria» le salva per lo studio; un lavoro senza regole sue usa quelle della
  libreria, e le fa sue quando le modifica o le applica. Passano ai colleghi
  con la memoria dello studio (parte «regole-bim»).
- **Stato di ogni elemento**: computato, parziale (solo alcuni strati), da
  computare.
- **Ritorno verso il modello**: tre proprietà «Quadra» (Assegnazioni, Voci EP,
  Stato computo), scritte in Archicad o in una copia dell'IFC come Pset
  «Quadra»; più «In assegnazione», per vedere con una sostituzione grafica gli
  elementi a cui si sta assegnando. Riaprendo il modello, «Riprendi le voci dal
  modello» («↺ Riprendi») ricrea le voci nel computo.
- **Aggiorna il computo dal modello**: le righe legate rileggono le quantità per GUID; i
  correttivi restano; un elemento sparito non cancella la riga, la segna con ⚠.
- **Visore 3D** dentro Quadra (§ 5), legato agli stessi elementi.

**Diverso dallo studio**

- **Niente Tapir**, per scelta: in Archicad 29 e 30 l'API ufficiale non seleziona né
  evidenzia, quindi gli elementi si vedono in Archicad con le proprietà di
  Quadra e le sostituzioni grafiche (o «Trova e seleziona»).
- **Le proprietà non le crea Quadra**: in Archicad 29 e 30 `CreatePropertyGroups` e
  `CreatePropertyDefinitions` non esistono. Il gruppo «Quadra» si importa da
  Gestione proprietà; Quadra dice quali mancano.
- **Stati**: computato, parziale, da computare. «Escluso», «da rivedere» e
  «doppione» del § 4 non ci sono.
- **Archicad 29 e 30.** Il 30 (build 4000) è stato provato il 28 dicembre 2026 in
  lettura, sul progetto già letto col 29: stesse porte, stessi comandi, stesse
  quantità sugli elementi confrontati. Funziona anche «⇧ Scrivi le voci in
  Archicad», provata su una copia del progetto: 90 elementi scritti su 97, gli altri
  7 saltati e segnalati, e le voci si rileggono.
  Il server MCP di Archicad 30 è in beta e solo per gli abbonamenti Collaborate e
  Max: Quadra non lo usa.
- **Zone come `IfcSpatialZone`** (i traduttori IFC4 e IFC4x3 di Archicad 30 lo
  permettono): Quadra le legge come i locali. Una zona che raggruppa altri locali
  non si conta, e gli elementi messi dentro una zona restano elementi a sé.
  In Archicad si ottengono dalla Mappatura Tipo del traduttore (la classificazione
  delle zone → `IfcSpatialZone`), con il layer delle zone acceso. Provato su un file
  IFC4 vero: le 9 zone arrivano con numero e nome, ma **senza piano e senza superfici**,
  perché in quel file Archicad non le lega al piano e non ne scrive le quantità. Quadra
  li ricava dalla forma (`zonaDaGeometria` in ifc.ts): il piano dalla quota, il
  pavimento dal fondo del solido. Sul file di prova il fondo dava l'area di Archicad per
  tutte e 9. Perimetro e pareti restano al collegamento diretto con Archicad.
- **Più Archicad aperti**: si sceglie quale; ogni lettura ricorda la sua porta e non
  passa mai a un'altra. Archicad non dice il nome del file: si riconoscono dal numero di
  elementi, da quanti sono selezionati e da quanti coincidono col modello letto.
- **Le voci già nel modello**: prima di scrivere Quadra le rilegge; quelle che il
  computo non ha mai avuto non si cancellano senza chiedere.

**Non ancora fatto** (le voci aperte della ROADMAP)

- Niente proprietà «escludi» e «voci in più» lette da Archicad; i pacchetti della stima
  preliminare di Dedalo non si importano.
- **Vuoto per pieno** dal collegamento diretto con Archicad: dà l'area dei vani, ma
  non dice in quale muro stanno. Dall'IFC è fatto (§ 3.4).
- **BCF** con gli elementi non computati (§ 5).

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
  **Fatto dall'IFC**: la superficie lorda viene da `GrossSideArea`/`GrossArea`, le
  aperture da `IfcRelVoidsElement` (con la loro superficie, o quella del serramento
  che le riempie). Nel computo: una riga lorda e una riga «a dedurre» per ogni
  apertura oltre la soglia; pari alla soglia non si deduce. Se manca un dato, niente
  riga e il motivo.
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
- in una **revisione chiusa** si propone una **revisione nuova**, come già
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

## 6. Tappe proposte

1. ✓ **Collegamento con Archicad**: Quadra si collega ad Archicad aperto, legge
   elementi, strati e quantità, e li mostra nella pagina «Modello BIM».
2. ✓ in parte — **Ritorno in Archicad**: proprietà «Quadra» scritte
   (assegnazioni, voci, stato) e «In assegnazione». Senza Tapir; gruppo di
   proprietà, sostituzione grafica e abaco si preparano in Archicad.
3. ✓ **Righe di misura**: metodi di misura, misure composte e correttivi; una
   voce assegnata a mano dà righe nel computo, con lo stato dell'elemento. Le
   regole che assegnano da sole non ci sono.
4. ✗ **Gruppi di voci** per struttura composta, oggetto e zona; libreria
   personale. Al loro posto, per ora, «Voci ai simili».
5. ✓ in parte — **Modello che cambia**: «Aggiorna il computo dal modello» rilegge le
   quantità e segna gli elementi spariti; manca il resoconto (§ 4.1).
6. ✓ in parte — **IFC**: visore e stesse regole fatti, Pset «Quadra» in una
   copia del file; il BCF no.

## 7. Le verifiche fatte prima del codice
- **Interfaccia JSON di Archicad 29**: porta 19723, chiamata direttamente da
  Electron con `fetch`, solo comandi ufficiali `API.*`. Lettura di elementi,
  proprietà, strati (`GetComponentsOfElements`), classificazioni e selezione;
  scrittura con `SetPropertyValuesOfElements` (il valore va con `type` e
  `status`). Con un dialogo aperto in Archicad l'API risponde errore 4001.
- **Tapir**: non usato, per scelta.
- **Sostituzione grafica e abaco**: restano da preparare in Archicad; Quadra
  scrive le proprietà su cui si basano.
- **Zone**: nel modello vivo ci sono e Quadra le legge (pavimento, soffitto,
  pareti); nell'IFC di prova no, perché il traduttore non esportava le
  IfcSpace. **GUID stabili** dopo una riesportazione: ancora da provare.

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
