/**
 * La GUIDA di «Lavoro», lo strumento in cui si fa tutto: dal computo alla
 * chiusura. Un capitolo per ogni passaggio del flusso, con i nomi dei comandi
 * così come compaiono sullo schermo. Sta nel layer condiviso perché la apre sia
 * Lavoro (il pulsante «?» della barra) sia l'hub (F1, il manuale completo).
 *
 * Quando cambia un comando o una pagina, si aggiorna qui e si sposta `updatedAt`:
 * il visore mostra la data, e una guida vecchia si riconosce a colpo d'occhio.
 */
import type { GuideSection } from '../ui/guide/types'

export const LAVORO_GUIDE: GuideSection = {
  id: 'lavoro',
  title: 'Lavoro — dal computo alla chiusura',
  tool: 'lavoro',
  order: 10,
  updatedAt: '2026-12-04',
  chapters: [
    {
      id: 'schermata',
      title: 'Com\'è fatta la schermata',
      bodyHtml: `<p class="ehb-guide__lead">Un lavoro intero sta in una finestra: a sinistra il suo <b>albero</b>, al centro la pagina aperta, a destra, quando serve, l'<b>elenco prezzi</b>.</p>
      <ul>
        <li><b>L'albero</b> segue l'ordine in cui il lavoro accade: <b>DATI DEL LAVORO</b>, <b>ANALISI PREZZI</b>, <b>ELENCO PREZZI</b>, <b>COMPUTO</b>, <b>CONTRATTO</b>, <b>CONTABILITÀ</b> (SAL e perizie, nell'ordine dei fatti) e, dal contratto in poi, <b>CANTIERE</b>. Sotto ogni tappa ci sono le sue stampe.</li>
        <li><b>La barra</b> in cima alla pagina serve a lavorare sulla pagina aperta: cercare, ordinare per categorie o WBS, «☰ Solo voci», «≡ Prezzi».</li>
        <li><b>«≡ Prezzi»</b> apre e chiude la colonna a destra (acceso quando è aperta; la ✕ sul pannello la chiude). C'è in computo, contratto, perizia, SAL, stato finale e CRE, e nelle analisi prezzi. Le pagine di dati (Dati del lavoro, Contratto, Documenti…) occupano tutta la larghezza e non ce l'hanno.</li>
        <li><b>Il tasto destro</b> funziona ovunque: sulle tappe dell'albero, sulla pagina, sulle voci, sulle righe di misura, sull'elenco prezzi.</li>
        <li><b>Larghezze a misura</b>: la barra laterale, l'elenco prezzi e ogni colonna della griglia (tranne la designazione, che prende il resto) si stringono o si allargano trascinandone il bordo; la larghezza si ricorda, e il doppio clic sul bordo torna a quella di partenza. I codici lunghi vanno a capo, non si tagliano.</li>
        <li><b>Il colore</b> dice la fase: verde il progetto, porpora contratto e contabilità.</li>
      </ul>`,
    },
    {
      id: 'pubblico-privato',
      title: 'Opera pubblica o privata',
      bodyHtml: `<p>È la prima scelta, in cima ai <b>Dati del lavoro</b>, e decide il resto.</p>
      <ul>
        <li><b>Opera pubblica</b>: si applica il Codice dei contratti (D.Lgs. 36/2023 e Allegato II.14). RUP, CUP e CIG, registro e sommario, certificati di pagamento con la ritenuta dello 0,50%, perizie con l'atto di sottomissione, riserve, scadenziario di legge, revisione dei prezzi (art. 60), conto finale, relazione e CRE.</li>
        <li><b>Opera privata</b>: il Codice non si applica. Il computo può avere anche la fase del progetto definitivo. Restano gli atti che servono fra committente, impresa e direttore dei lavori — libretto, SAL e certificato, varianti, verbali di cantiere, conto finale e CRE — senza RUP, CUP, CIG, riserve, scadenze di legge, DURC né atto di sottomissione. Chi firma per il committente è il committente; la ritenuta è quella del contratto.</li>
      </ul>
      <p>La scelta si può cambiare quando si vuole: schermate, albero e stampe si adeguano subito.</p>`,
    },
    {
      id: 'dati',
      title: 'Dove si scrivono i dati',
      bodyHtml: `<p>Ogni dato si scrive <b>una volta sola</b>, e da lì va in tutte le stampe.</p>
      <ul>
        <li><b>Dati del lavoro</b>: oggetto, luogo, CUP e CIG, committente, RUP e suo ufficio, progettista, direttore dei lavori, coordinatore della sicurezza, impresa con sede, codice fiscale e rappresentante, atti di approvazione del progetto e di aggiudicazione, prezzario di riferimento.</li>
        <li><b>Contratto, tempi e pagamenti</b>: numero e data del contratto, importo offerto «come da contratto»; consegna, inizio (se diverso), giorni utili, sospensioni con il loro motivo, proroghe, ultimazione; anticipazione, ritenuta, penale, IVA, arrotondamento del certificato; revisione dei prezzi; conto finale, DURC e le <b>dichiarazioni di chiusura</b> (infortuni, danni, cessioni di credito, avvisi ai creditori).</li>
        <li><b>Documenti del lavoro</b>: solo quello che serve a un singolo verbale (stato dei lavori e cautele di una sospensione, atto di una proroga, motivazione di una perizia).</li>
      </ul>
      <p>Niente è obbligatorio: un dato che manca resta sull'atto come spazio <i>da completare</i>, e l'atto dice dove si scrive.</p>`,
    },
    {
      id: 'prezzi',
      title: 'Prezzari, elenco prezzi e analisi',
      bodyHtml: `<ul>
        <li><b>I prezzari</b> non sono nel programma: si importano dall'elenco prezzi, scheda <b>Prezzario</b> → «⇩ Importa un prezzario…» (XML o .xlsx regionale, XPWE, listino di un fornitore, CSV del Cratere) e restano nell'archivio, per tutti i lavori. «≣ Prezzari del programma…» li apre a tutta pagina.</li>
        <li><b>La ricerca</b> trova anche le parole simili e le abbreviazioni: «cordolo in cls» trova «cordonata in calcestruzzo». Le trovate stanno in due gruppi: prima <b>«Nel titolo»</b>, in ordine di codice, poi <b>«Nella descrizione estesa o con parole simili»</b>; le parole cercate sono evidenziate.</li>
        <li><b>L'elenco prezzi del lavoro</b> contiene solo gli articoli usati. Schede <i>Progetto</i>, <i>Prezzario</i>, <i>Altro progetto</i>: «＋» o doppio clic porta la voce nella pagina aperta.</li>
        <li><b>L'origine</b> di ogni articolo, nell'elenco prezzi: <i>prezzario</i> (dall'archivio dei prezzari), <i>importato</i> (da un file XPWE, senza analisi), <i>scritto a mano</i>, <i>analisi</i> (composto con un'analisi prezzi), <i>NP</i> (nuovo prezzo).</li>
        <li><b>Analisi prezzi</b>: «＋ Nuova analisi…» nell'albero; righe di manodopera, noli, materiali e varie, anche pescate dal prezzario con «≡ Prezzi», spese generali e utile. «→ Porta il prezzo nell'elenco di …» mette il prezzo dell'analisi nell'articolo.</li>
        <li><b>Da una voce scritta a mano alla sua analisi</b>: si scrive la voce con descrizione e prezzo, e quando serve si compone: <b>Σ</b> nell'elenco prezzi, o «Σ Componi il prezzo con un'analisi…» con il tasto destro sulla voce. L'analisi nasce con codice, descrizione e unità della voce; il prezzo in elenco resta quello scritto finché non lo porti dall'analisi, e la pagina dell'analisi dice se i due sono diversi. Su un articolo che ha già l'analisi, Σ la apre.</li>
        <li><b>Le analisi dei file XPWE</b> arrivano con il computo: righe, articoli ripresi (la manodopera), spese generali e utile, collegate al loro articolo.</li>
        <li><b>Libreria dello studio</b>: «★ Salva nella libreria» e «★ Dalla libreria» per le voci che si riusano da un lavoro all'altro.</li>
      </ul>`,
    },
    {
      id: 'computo',
      title: 'Il computo',
      bodyHtml: `<ul>
        <li>La pagina iniziale: «⇪ Apri un lavoro…», i <b>lavori recenti</b> (app desktop: gli ultimi aperti o salvati, un clic e si riprende) e «◇ Apri l'esempio», un computo dimostrativo per provare il programma.</li>
        <li>«＋ Nuovo computo…» (fase PFTE o esecutivo; anche definitivo nell'opera privata, dove può essere la fase dei titoli abilitativi: nell'opera pubblica il D.Lgs. 36/2023 ha due soli livelli di progetto, e il definitivo resta solo nei lavori che lo hanno già): in «Parti da» un computo vuoto, una copia di un altro, o un file XPWE o .quadra, che si sceglie con «Crea».</li>
        <li><b>Le voci</b> si aggiungono dall'elenco prezzi a destra o con «＋ Voce libera». Sotto ogni voce ci sono le sue <b>misure</b>, come nel foglio di computo: Par.ug. · Lung. · Larg. · H/peso, e la riga <b>SOMMANO</b> con quantità, prezzo e importo.</li>
        <li><b>Categorie e WBS</b> (albero, DATI DEL LAVORO): supercategorie, categorie e sottocategorie; la vista e le stampe seguono l'ordine della struttura. Ordinando per <b>Categorie</b> o <b>WBS</b>, ogni ramo dice quante voci contiene e il loro importo, e si apre o si chiude con ▾/▸; «▸ Chiudi i rami» li chiude tutti, per aprire solo quello che serve, e «▾ Apri i rami» li riapre.</li>
        <li><b>Partire da un computo che c'è già</b>: in «Nuova revisione di computo», «Parti da» propone le revisioni di questo lavoro, un computo di un altro lavoro (file .quadra) o un XPWE. Vengono voci, misure, categorie e WBS.</li>
        <li><b>Doppio clic</b> su una voce (o su un articolo dell'elenco prezzi), fuori dai campi: si apre la sua finestra, come con ✎.</li>
        <li><b>⇄ Cambia articolo…</b> (tasto destro sulla voce, o su più voci selezionate): si apre la colonna dei prezzi e il ＋ sull'articolo scelto (elenco del lavoro, prezzario, altro progetto) lo aggancia alla voce, che resta al suo posto con misure, categoria e WBS. Se l'unità di misura cambia, prima lo chiede.</li>
        <li><b>Più voci insieme</b>: clic sul numero della voce per selezionarla, ⇧ per un tratto, ⌘/Ctrl una per una (anche cliccando la riga); ⌘/Ctrl+A tutte. Sopra la griglia compaiono «⌸ Categoria e WBS…», ↑ ↓, «⇅ Sposta…», «⧉ Copia», «✕ Elimina» (Esc deseleziona, Canc elimina, Alt+↑↓ sposta).</li>
        <li><b>Copiare voci con le misure</b>: «⧉ Copia» (⌘/Ctrl+C) anche da una revisione consegnata, poi ⌘/Ctrl+V o «⎘ Incolla qui sotto» in un computo o in una perizia aperti, anche dopo aver aperto un altro file. Dal pannello «≡ Prezzi», scheda «Altro progetto» → «Voci con misure», si prendono voci intere da un altro lavoro o da questo (il computo esecutivo, per una perizia). Se l'articolo c'è già nell'elenco con lo stesso codice, la voce usa quello; in perizia gli articoli nuovi sono NP.</li>
        <li><b>Prezzario nuovo</b> (il comune chiede di aggiornare il computo al prezzario regionale dell'anno dopo): «⟳ Aggiorna prezzi…» nella barra. Gli articoli si abbinano per codice; prima si vede che cosa cambia e che cosa il prezzario nuovo non ha, poi si spunta. Su un computo consegnato si fa prima la revisione nuova; la stessa scelta c'è anche in «Nuova revisione di computo» («Prezzi: aggiornati a…»).</li>
        <li>Dal menu della pagina (tasto destro): «⌸ Quadro economico…», «⌸ Offerte e gara…», «％ Varia i prezzi…», «⟳ Aggiorna i prezzi a un prezzario…».</li>
        <li><b>XPWE</b>: dalle stampe, «Computo in XPWE» esporta il computo intero — voci nel loro ordine, misure con formule e detrazioni, categorie e WBS con i nomi, lavori a corpo con il sotto-computo, sicurezza, nuovi prezzi, analisi — e lo stesso file si rilegge senza perdite. Gli altri programmi ne leggono anche le analisi.</li>
        <li><b>«✓ Consegna il progetto…»</b> consegna gli elaborati (non i lavori: la consegna dei lavori si scrive nei tempi). Da lì la revisione si legge e non si modifica; per cambiarla si fa «＋ Nuova revisione…».</li>
      </ul>`,
    },
    {
      id: 'misure',
      title: 'Scrivere le misure',
      bodyHtml: `<ul>
        <li><b>Invio</b> (o <b>Tab</b>) campo accanto: descrizione, parti uguali, lunghezza, larghezza, H/peso; dall'ultimo la riga sotto, dall'ultima riga ne apre una nuova · <b>⇧Invio</b> indietro · <b>↑ ↓</b> stessa colonna · <b>Esc</b> annulla la cella.</li>
        <li><b>Alt + ↑ ↓</b> sposta la riga · <b>Cmd/Ctrl + Backspace</b> toglie la riga.</li>
        <li>Si scrivono anche formule: <code>2x3,5</code>, <code>12+250+65</code>. Una <b>detrazione</b> è una riga con le parti uguali negative.</li>
        <li>«☰ Solo voci» mostra una riga per voce; «▾ Apri tutte le sezioni» e «▸ Chiudi le altre» aprono e chiudono i gruppi.</li>
      </ul>`,
    },
    {
      id: 'modello',
      title: 'Il computo dal modello (IFC e Archicad)',
      bodyHtml: `<p class="ehb-guide__lead">Le quantità si leggono dal modello BIM: ogni elemento diventa una riga di misura, e quando il progetto cambia il computo si aggiorna.</p>
      <ul>
        <li><b>Da dove</b>: nell'albero, COMPUTO → <b>Modello BIM</b>. «⇩ Apri un file IFC…» legge un IFC di qualunque programma (da Archicad, con le quantità); «⟳ Leggi da Archicad» lo legge da <b>Archicad</b> (29 o 30) aperto sullo stesso computer, senza esportare niente. Il piano, in Archicad, viene dalla proprietà «Quadra / Piano Ospite», di tipo Stringa con l'espressione <code>CONCAT ( STR ( Numero Piano Ospite; 0 ); " "; Nome Piano Ospite )</code>: se ogni nome comincia con il numero del piano («-1 Parcheggio», «0 Piano Terra») i piani si mettono in ordine dal più basso; senza numero si usano le quote dei piani.</li>
        <li><b>Per materiali</b> o <b>per elementi</b>: per materiali gli strati di muri, solai e coperture si raggruppano per materiale, e sotto il nome si legge di quali elementi si tratta (per esempio «Muri ×8 · MU01, MU02…»); aprendo il gruppo si vedono gli strati uno per uno. Si filtra per <b>piano</b> (dal più basso al più alto), per <b>tipo</b> di elemento, per <b>stato</b> di ristrutturazione (nuovo, esistente, da demolire), per <b>struttura</b> (struttura composta, profilo, oggetto), per <b>materiale</b>, per «solo non computati» e per ID, tipo o materiale; «✕ Filtri» li toglie tutti. La vista 3D segue gli stessi filtri. I filtri si combinano, e la spunta su un materiale prende solo gli strati che si vedono: con Piano «Interrato» e Tipo «Pilastri», la spunta su «Calcestruzzo» sceglie il calcestruzzo dei pilastri dell'interrato, e non quello di muri e travi. «—» in area o volume vuol dire che il modello non dà quella quantità (succede ai componenti dei profili complessi, che Archicad dà solo in volume).</li>
        <li><b>La vista 3D</b> («◫ 3D»): il modello colorato secondo il computo (computato, in parte, da computare, scelti); un clic su un elemento lo spunta e porta alla sua riga, il doppio clic lo inquadra. Serve il file IFC con la geometria (anche per un modello letto da Archicad). Con <b>Posto</b>, nella sua barra, si sceglie dove sta: <i>nella pagina</i>, sopra la tabella («⤒ Fissa in alto» la tiene visibile mentre la tabella scorre); <i>a destra</i>, accanto alla tabella, con il divisore da trascinare per allargarla o stringerla; <i>riquadro mobile</i>, sopra la pagina, da spostare con la maniglia ⠿, ridimensionare dall'angolo in basso a destra e ridurre alla sola barra con «–». Quadra ricorda il posto e le misure su questo computer. A destra e nel riquadro i pulsanti hanno il solo segno: il nome si legge passandoci sopra.</li>
        <li><b>Voci agli elementi simili</b>: dato una voce a un elemento, «⇉ simili» accanto alle sue voci (o «⇉ Voci ai simili…» con le cose spuntate) la dà agli elementi simili, cioè dello stesso tipo e con la stessa struttura, con lo stesso metodo di misura, lo stesso strato e lo stesso correttivo; le righe si aggiungono alla stessa voce. Sul gruppo in parte computato, «⇉ simili» dà le voci dei computati agli altri. Prima di confermare si vede quante righe nascono, e si può limitare: stesso stato di ristrutturazione (acceso all'inizio: un muro da demolire non prende le voci di uno nuovo), stesso piano, solo gli elementi in vista con i filtri, solo quelli senza voci. Chi è già misurato da quella voce non si tocca.</li>
        <li><b>Computato o in parte</b>: un elemento è <b>computato</b> quando è misurato tutto, cioè con una voce sull'elemento intero o con una voce su ogni suo strato; se solo alcuni strati hanno una voce è <b>in parte</b>. Nella vista per elementi la riga in parte ha un segno arancio a sinistra e dice «2 di 4 strati»; il gruppo dice «3 di 8 · 2 in parte»; «solo non computati» mostra anche quelli in parte.</li>
        <li><b>Vederlo in Archicad</b>: Quadra scrive su ogni elemento «Quadra / Stato computo» (computato, parziale, da computare) e «Quadra / In assegnazione» («sì» sulle cose spuntate). «In assegnazione» è «sì» mentre l'elenco prezzi è aperto per assegnare: segue le spunte di Quadra (anche quando si tolgono dopo una voce) e si svuota con «Fine»; con uno strato spuntato vale per tutto il suo elemento. In Documento › Sostituzioni grafiche si fanno quattro regole, in quest'ordine: In assegnazione è «sì» (blu, pieno), Stato computo è «computato» (verde), è «parziale» (arancio), è «da computare» (<b>trasparente</b>: così risaltano gli elementi già assegnati, del tutto o in parte); se ne può aggiungere una per gli elementi senza valore, disegnati dopo l'ultima lettura. La trasparenza viene dalla superficie: in Opzioni › Attributi elemento › Superfici si crea «Quadra · da computare», grigio chiaro con trasparenza 80–90 %, e la regola sostituisce le superfici con quella (in pianta: retino vuoto e penne grigio chiaro). Le regole si mettono in una combinazione «Computo · stato», salvata in una vista; nelle regole si sostituiscono anche le superfici, così i colori si vedono in 3D.</li>
        <li><b>Assegnare una voce</b>: si spuntano elementi, strati o materiali interi, «＋ Assegna una voce…», e nell'elenco prezzi a destra il ＋ sull'articolo. Si apre <b>«come si misura»</b>: la quantità dal modello (prima quelle nell'unità dell'articolo, poi le altre), fino a due «× per» facoltativi, il <b>correttivo</b> e la sua nota. Con «Crea la voce» nasce la voce, o le righe si aggiungono a quella dello stesso articolo già misurata dal modello.</li>
        <li><b>Le colonne</b>: ogni quantità va nella sua — lunghezze, perimetri, gronde e colmi in LUNG., larghezze e spessori in LARG., altezze in H/PESO, superfici, volumi e pezzi in PAR.UG. — e se la colonna è già presa nella prima libera. Il correttivo va nella colonna che resta libera.</li>
        <li><b>Misure composte e correttivi</b>: perimetro × altezza del locale per l'intonaco delle pareti, superficie × spessore, il volume del calcestruzzo × 100 per i kg di ferro (nota: «100 kg di ferro per m³»). Se l'unità della quantità non è quella dell'articolo (m³ per una voce a kg), serve un correttivo diverso da 1. Nessuna quantità inventata: se il modello non la dà, la riga non nasce e il programma lo dice.</li>
        <li><b>Cambiare una voce assegnata</b>: un clic sul codice nella colonna «Voci» della pagina del modello. «Cambia la misura…» rifà le righe con un'altra quantità o un altro correttivo, al loro posto; «Sostituisci l'articolo…» le porta su un altro articolo dell'elenco; «Togli» le toglie (la voce, se resta vuota); «Vai alla voce» la apre nel computo. Le righe si possono anche correggere a mano nel computo, come tutte.</li>
        <li><b>«⟳ Aggiorna il computo dal modello»</b>, dopo una modifica al progetto (rileggere prima il file o Archicad): rilegge le quantità solo nelle colonne che vengono dal modello, lascia correttivi e righe scritte a mano, e dice che cosa è cambiato e quali elementi non ci sono più.</li>
        <li><b>Le voci nel modello</b>: le assegnazioni si memorizzano nel modello, per riprenderle in un altro momento o in un altro computo («⟳ Riprendi», nella barra in alto, con il numero degli elementi che hanno voci da riprendere). Il modello porta solo il codice: se l'elenco prezzi non ha l'articolo, Quadra lo cerca nei prezzari (prima in quelli già usati nel lavoro) e, confermando, lo porta nell'elenco con il prezzo del prezzario; i codici che non sono in nessun prezzario (i prezzi personali) restano fuori, elencati, finché non li porti tu. In Archicad servono le proprietà del gruppo «Quadra», da creare una volta in Gestione proprietà (la tabella si apre con «◧ Voci nel modello»): <i>Assegnazioni</i>, <i>Voci EP</i>, <i>Stato computo</i> e, facoltativa, <i>In assegnazione</i>. Con Archicad collegato Quadra le scrive da sé dopo ogni assegnazione («⇧ Scrivi le voci in Archicad» le riscrive tutte); da un IFC, «⇩ Salva un IFC con le voci…» ne salva una copia con il Pset «Quadra».</li>
        <li><b>Vedere gli elementi in Archicad</b>: l'interfaccia di Archicad 29 non lascia selezionare o evidenziare gli elementi da fuori, quindi si passa dalle proprietà e dalle <b>sostituzioni grafiche</b> (Documento › Sostituzioni grafiche). Una regola per «Stato computo» — <i>computato</i> verde, <i>parziale</i> giallo, <i>da computare</i> rosso — mostra che cosa manca; una per «In assegnazione è sì» colora gli elementi che si stanno assegnando in Quadra («⊙ Mostra in Archicad», e ad ogni «Assegna una voce»; si svuota a fine assegnazione). «Voci EP» serve a etichette, abachi e a «Trova e seleziona» (per esempio «Voci EP contiene MU.01»).</li>
      </ul>`,
    },
    {
      id: 'gara',
      title: 'Gara e preventivi',
      bodyHtml: `<ul>
        <li><b>Lista delle lavorazioni da compilare</b>: il computo in Excel senza prezzi, da mandare alle imprese. Si scarica dalle stampe del computo o con «⭳ Lista da compilare (Excel)» in «⌸ Offerte e gara…», e il file compilato rientra con «⇩ Preventivo da file…».</li>
        <li><b>«⌸ Offerte e gara…»</b>: le offerte delle imprese, a mano o da file («⇩ Preventivo da file…»), abbinate alle voci per codice o per somiglianza; il <b>confronto voce per voce</b> evidenzia il prezzo più basso, con importi, ribasso e graduatoria.</li>
      </ul>`,
    },
    {
      id: 'contratto',
      title: 'Il contratto',
      bodyHtml: `<ul>
        <li>«→ Contratto…» su un computo consegnato: con il <b>ribasso d'asta</b> («% Ribasso…») oppure a <b>prezzi unitari</b> («€ Prezzi unitari…», il prezzo offerto di ogni articolo).</li>
        <li>Se il contratto scrive un importo dei lavori diverso dal calcolato (di solito per un centesimo), lo si scrive in «Contratto, tempi e pagamenti»: gli atti citano quello.</li>
        <li>Il contratto nasce già in vigore e si apre il SAL n. 1. L'offerta si corregge finché nessun SAL è emesso; un contratto riaperto torna in vigore con «✓ In vigore…».</li>
        <li>Lavori privati senza computo: «＋ Contabilità senza computo…» (l'elenco prezzi cresce misurando) o «⇩ Contabilità da un file XPWE…».</li>
      </ul>`,
    },
    {
      id: 'sal',
      title: 'I SAL',
      bodyHtml: `<ul>
        <li>Nella stessa griglia si scrive l'eseguito <b>a tutto il SAL</b>: misure, quantità o quota % dei lavori a corpo (anche dal loro sotto-computo). Ogni SAL riparte dalle misure del precedente; le misure nuove formano una nuova <b>partita</b> del libretto, con il suo importo.</li>
        <li>«≡ Prezzi» a destra è l'elenco del contratto: «＋» porta la voce nel libretto. «Oltre il contratto» mostra le voci che lo superano.</li>
        <li>«✎ Dati del SAL…»: detrazioni, note e, se c'è la revisione dei prezzi, l'indice del periodo.</li>
        <li>«✓ Emetti…» chiude il SAL e ne fissa l'impronta: certificato di pagamento, registro e sommario sono pronti; il successivo si apre dall’albero con «＋ SAL n.», che porta già il numero giusto.</li>
        <li><b>XPWE</b>: «⇩ Importa una contabilità XPWE…» (il file è «a tutto il SAL» o con le misure datate), «⇄ Confronta con un XPWE…» per verificare i totali; dalle stampe del SAL, «Contabilità a tutto il SAL in XPWE» la esporta partita per partita.</li>
      </ul>`,
    },
    {
      id: 'perizia',
      title: 'Le perizie di variante',
      bodyHtml: `<ul>
        <li>«＋ Perizia di variante…» (o «⇩ Importa una perizia XPWE…»): una revisione nuova del contratto. I nuovi prezzi sono <b>NP</b>, con il ribasso o senza («% Ribasso NP…»).</li>
        <li>Il piede confronta con il contratto vigente e con l'originario, e avvisa oltre il <b>quinto d'obbligo</b> (opera pubblica).</li>
        <li>«✓ Approva…» la rende vigente: i SAL successivi ne portano prezzi e numero. Le perizie possono essere più d'una.</li>
        <li>Gli atti — relazione, quadro comparativo, verbale ed elenco dei nuovi prezzi, atto di sottomissione — citano gli <b>importi contrattuali netti</b>; il quadro comparativo è a prezzi di elenco, e lo dice.</li>
      </ul>`,
    },
    {
      id: 'chiusura',
      title: 'Stato finale, conto finale e CRE',
      bodyHtml: `<ul>
        <li>«⚑ SAL finale…»: lo <b>stato finale</b> dei lavori. Non ha certificato di pagamento e non si arrotonda: il saldo si liquida con il CRE.</li>
        <li><b>Conto finale</b> (dalle stampe del SAL finale): riepilogo, stato finale, acconti, tempi, penale, svincolo della ritenuta, firme.</li>
        <li>«＋ CRE…»: il <b>certificato di regolare esecuzione</b> e, nell'opera pubblica, la <b>relazione sul conto finale</b>. Il saldo comprende le ritenute trattenute sui certificati, ed è lo stesso in stato finale, conto finale, relazione e CRE.</li>
        <li>Le <b>dichiarazioni di chiusura</b> (infortuni, danni, cessioni di credito, avvisi ai creditori) si scrivono una volta in «Contratto, tempi e pagamenti» e valgono per CRE e relazione.</li>
      </ul>`,
    },
    {
      id: 'documenti',
      title: 'I documenti del lavoro',
      bodyHtml: `<p><b>Documenti del lavoro</b> (albero, CANTIERE) raccoglie gli atti che si preparano da sé con i dati del lavoro. <b>Sono tutti facoltativi</b>: si preparano solo quando li chiedi, con <b>⎙ Anteprima</b> (stampa o PDF) o <b>W Word</b>, da ritoccare.</p>
      <ul>
        <li><b>Tempi</b>: verbale di consegna (e inizio, se nello stesso giorno), verbale di inizio se diverso, ogni sospensione e ripresa, ogni proroga, certificato di ultimazione. Le premesse ripercorrono la cronologia fino al giorno dell'atto, con i termini che ne risultano (giorni residui, nuovo termine, ultimazione in tempo utile o in ritardo).</li>
        <li><b>Perizie</b>: per ciascuna, motivazione e atto di approvazione, poi relazione, quadro comparativo, verbale dei nuovi prezzi e (opera pubblica) atto di sottomissione.</li>
        <li><b>Altri atti</b>: ordini di servizio, verbali di accertamento, relazioni al RUP.</li>
      </ul>`,
    },
    {
      id: 'cantiere',
      title: 'Il cantiere',
      bodyHtml: `<ul>
        <li><b>Giornale dei lavori</b>: un giorno per riga; la stampa richiama da sé SAL, verbali e riserve di quel giorno.</li>
        <li><b>Riserve</b> (opera pubblica): iscrizione, esplicitazione entro 15 giorni, esito, conferma al conto finale.</li>
        <li><b>Liste in economia</b>: operai, mezzi e provviste, che entrano nel SAL di competenza.</li>
        <li><b>Scadenziario</b> (opera pubblica): certificati e pagamenti dei SAL, anticipazione, riserve, conto finale e collaudo, con i termini di legge.</li>
        <li><b>Registro degli atti</b>: gli atti prodotti, con la loro impronta; se un SAL emesso viene cambiato, si vede.</li>
      </ul>`,
    },
    {
      id: 'stampe',
      title: 'Le stampe',
      bodyHtml: `<ul>
        <li>Stanno sotto ogni tappa, nell'albero, e in «⎙ Stampa…» in testata. Un atto di una tappa non ancora chiusa esce segnato <b>BOZZA</b>.</li>
        <li>Nell'anteprima, «Aa Opzioni» cambia foglio, margini, carattere e contenuto (descrizioni intere o accorciate, misure o solo quantità, raggruppamenti, riepiloghi, copertina, luogo, data e firme): il documento si rifà subito.</li>
        <li>I PDF sono in PDF/A. Gli atti si salvano anche in <b>Word</b> o <b>OpenDocument</b>; SAL, registro e sommario anche in Excel.</li>
      </ul>`,
    },
    {
      id: 'salvare',
      title: 'Salvare e non perdere niente',
      bodyHtml: `<ul>
        <li>Il lavoro si salva in un file <code>.quadra</code> («Salva progetto», «Salva con nome…»): dentro c'è tutto, compreso l'elenco prezzi con le sole voci usate.</li>
        <li>Mentre ci sono modifiche non salvate, ogni minuto Quadra scrive una <b>copia di recupero</b>: se il programma si chiude male, al riavvio chiede se ripristinarla.</li>
        <li>Libreria delle voci, analisi, modelli di struttura, dati dello studio e prezzari importati sono dello <b>studio</b>, non del lavoro: si portano su un altro computer da <b>Impostazioni → Backup dati</b>.</li>
      </ul>`,
    },
    {
      id: 'domande',
      title: 'Domande frequenti',
      bodyHtml: `<details><summary>Ho scritto un dato e in una stampa non c'è.</summary><div>Ogni atto usa solo i dati che lo riguardano, e alcuni (RUP, CUP, CIG, riserve, DURC) solo nell'opera pubblica. Se un dato che serve manca, l'atto scrive «da completare» o «non indicato» e dice dove si scrive.</div></details>
      <details><summary>Perché il SAL finale non ha il certificato di pagamento?</summary><div>Perché il saldo dei lavori, ritenute comprese, si liquida con il CRE (o il collaudo), non con una rata.</div></details>
      <details><summary>I documenti del lavoro vanno compilati tutti?</summary><div>No. Sono facoltativi: Quadra li prepara solo se li chiedi, e nessuno blocca il resto del lavoro.</div></details>
      <details><summary>Posso continuare in Quadra un lavoro iniziato con un altro programma?</summary><div>Sì: si importano il computo, la perizia e la contabilità in XPWE, ognuno nella sua tappa, e si confrontano i totali con «⇄ Confronta con un XPWE…».</div></details>`,
    },
  ],
}
