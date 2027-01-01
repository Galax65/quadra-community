/**
 * La GUIDA di computo e contabilità (nel codice «Lavoro»): dal computo alla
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
  title: 'Computo e contabilità',
  tool: 'lavoro',
  order: 10,
  updatedAt: '2026-12-27',
  chapters: [
    {
      id: 'inizio',
      title: 'Come si comincia',
      bodyHtml: `<p class="ehb-guide__lead">Il programma appena aperto (e un lavoro nuovo) mostra la <b>pagina iniziale</b>: prima i tuoi lavori, poi una domanda sola, «Che cosa devi fare?».</p>
      <h4>I tuoi lavori</h4>
      <p>«⇪ Apri un lavoro…» apre un file <code>.quadra</code>. Sotto ci sono i <b>lavori recenti</b>.</p>
      <h4>Che cosa devi fare?</h4>
      <ul>
        <li><b>Trova</b>: scrivi il nome di quello che ti serve, e lo apri o lo aggiungi da lì.</li>
        <li><b>Un'opera pubblica…</b>: oggetto, stazione appaltante, comune, incarico.</li>
        <li><b>Un lavoro privato…</b>: oggetto, committente e altri intestatari, comune, il tuo incarico. Il computo è facoltativo.</li>
        <li><b>Solo computo o parcella…</b>: un computo nuovo o da un file XPWE; una parcella; il computo di contratto da XPWE, per dirigere un progetto di altri; la contabilità senza computo, per un piccolo lavoro a misura; i costi della sicurezza; un computo d'esempio per provare, o lo stesso esempio fino al primo SAL, con sei passi che lo mostrano. Il file tiene accese solo le parti che servono.</li>
      </ul>
      <h4>Il Riepilogo</h4>
      <p>Avviato il lavoro si apre il suo <b>Riepilogo</b>, nella prima tab. Dice che cosa stavi facendo, che cosa manca e che cosa scade: ogni riga porta alla pagina dove si scrive.</p>
      <h4>Aggiungere e togliere parti</h4>
      <ul>
        <li><b>Aggiungere</b>: «＋ Aggiungi a questo file…», nella barra laterale sotto «Dati del lavoro». Quello che hai già scritto si collega alle parti nuove: gli stessi dati, senza riscriverli.</li>
        <li><b>Togliere</b>, dalla stessa finestra: una parte spenta si nasconde e basta. Se ha dei dati Quadra lo dice, e la barra ricorda che ci sono.</li>
      </ul>`,
    },
    {
      id: 'schermata',
      title: 'Com\'è fatta la schermata',
      bodyHtml: `<p class="ehb-guide__lead">Un lavoro intero sta in una finestra: in alto le sue <b>tab</b>, a sinistra la barra, al centro la pagina aperta, a destra, quando serve, l'<b>elenco prezzi</b>.</p>
      <ul>
        <li><b>Le tab in alto</b> dicono in che momento del lavoro sei: <b>Riepilogo</b>, <b>Progetto</b>, <b>Contratto</b>, <b>Cantiere</b>, <b>Chiusura</b>. C'è solo quella che serve al lavoro e al tuo incarico; un file con una cosa sola non ne ha.</li>
        <li><b>La barra a sinistra</b> elenca che cosa c'è in quella tab: i computi, i prezzi, i SAL. In fondo ci sono i comandi per aggiungere.</li>
        <li><b>«Trova»</b>, in cima alla barra (⌘K), arriva dappertutto senza passare dalle tab.</li>
        <li><b>La barra</b> in cima alla pagina serve a lavorare sulla pagina aperta: cercare, ordinare per categorie o WBS, «☰ Solo voci», «≡ Prezzi».</li>
        <li><b>«≡ Prezzi»</b> apre e chiude la colonna a destra (acceso quando è aperta; la ✕ sul pannello la chiude). C'è in computo, contratto, perizia, SAL, stato finale e CRE, e nelle analisi prezzi. Le pagine di dati (Dati generali, Contratto…) occupano tutta la larghezza e non ce l'hanno.</li>
        <li><b>Il tasto destro</b> funziona ovunque: sulle tappe dell'albero, sulla pagina, sulle voci, sulle righe di misura, sull'elenco prezzi.</li>
        <li><b>Larghezze a misura</b>: la barra laterale, l'elenco prezzi e ogni colonna della griglia (tranne la designazione, che prende il resto) si stringono o si allargano trascinandone il bordo; la larghezza si ricorda, e il doppio clic sul bordo torna a quella di partenza. I codici lunghi vanno a capo, non si tagliano.</li>
        <li><b>Colonne che non servono</b>: tasto destro sull'intestazione della griglia, o «⋯ Altro › ▥ Colonne…». Si nascondono solo a schermo: i conti e le stampe non cambiano.</li>
        <li><b>Fra le misure</b> di una voce lunga, codice e descrizione restano in cima alla griglia.</li>
        <li><b>Due computi affiancati</b>, come in PriMus: <i>File → Nuova finestra</i> (⌘⇧N) apre un secondo Quadra, <i>File → Affianca le finestre</i> (⌘⌥A) le mette una accanto all'altra a metà schermo. Una voce (o le voci selezionate) si <b>trascina</b> dal computo di una finestra a quello dell'altra: arriva con articolo e misure dove la lasci (una linea dice dove); se il codice è già nell'elenco vale il suo prezzo, in perizia un articolo nuovo è un NP. Nella stessa finestra, nell'ordine manuale, trascinare sposta la voce.</li>
        <li><b>Dal pannello prezzi al computo</b>: le righe dell'elenco prezzi, del prezzario e dell'altro progetto si trascinano nel computo: la voce nasce dove la lasci, con una riga di misura aperta (come col ＋). Il ▸ davanti alla descrizione la apre per intero, con la descrizione estesa del prezzario.</li>
        <li><b>Il colore</b> dice la fase: verde il progetto, porpora contratto e contabilità.</li>
      </ul>`,
    },
    {
      id: 'pubblico-privato',
      title: 'Opera pubblica o privata',
      bodyHtml: `<p>È la prima scelta, in cima ai <b>Dati generali</b>, e decide il resto.</p>
      <ul>
        <li><b>Opera pubblica</b>: si applica il Codice dei contratti (D.Lgs. 36/2023 e Allegato II.14). RUP, CUP e CIG, registro e sommario, certificati di pagamento con la ritenuta dello 0,50%, perizie con l'atto di sottomissione, riserve, scadenziario di legge, revisione dei prezzi (art. 60), conto finale, relazione e CRE. Se il progetto si redige in un livello solo, «<b>PFTE ed esecutivo in fase unica</b>»: i contenuti sono quelli dell'esecutivo, e copertine, intestazioni e lettera di trasmissione lo dicono.</li>
        <li><b>Opera privata</b>: il Codice non si applica; Il primo livello del computo è lo studio di fattibilità («Fattibilità»), e può avere anche la fase del progetto definitivo. Se gli intestatari sono più d'uno, gli altri vanno in «Altri intestatari». Restano gli atti che servono fra committente, impresa e direttore dei lavori — libretto, SAL e certificato, varianti, verbali di cantiere, conto finale e CRE — senza RUP, CUP, CIG, riserve, scadenze di legge, DURC né atto di sottomissione. Chi firma per il committente è il committente; la ritenuta è quella del contratto.</li>
      </ul>
      <p>La scelta si può cambiare quando si vuole: schermate, albero e stampe si adeguano subito.</p>`,
    },
    {
      id: 'dati',
      title: 'Dove si scrivono i dati',
      bodyHtml: `<p>Ogni dato si scrive <b>una volta sola</b>, e da lì va in tutte le stampe.</p>
      <ul>
        <li><b>Il mio incarico</b>, in cima ai Dati del lavoro: che cosa fa lo studio in questo lavoro (tutto, solo il progetto, solo la direzione dei lavori, solo la sicurezza, o ruolo per ruolo). Contratto, contabilità e cantiere si vedono solo a chi dirige o collauda; «Mostra anche le fasi degli altri» fa vedere tutto. Cambiarlo non cancella niente.</li>
        <li><b>Dati generali</b>: il <b>codice del progetto</b> (apre il nome dei file e sta nel piè delle stampe), oggetto, luogo, CUP e CIG, committente, RUP e atti a monte (approvazione, aggiudicazione), progettista, direttore dei lavori, coordinatore della sicurezza, impresa e rappresentante, prezzario di riferimento.</li>
                <li><b>Tecnico</b>: chi firma <b>questo</b> lavoro, scelto fra i tecnici dello studio («＋ Un altro tecnico…» ne aggiunge uno). La scelta sta nel file del lavoro e vale su ogni computer; codice fiscale, iscrizione e recapiti restano nelle schede dello studio. Senza una scelta firma il tecnico del computer da cui esce il documento. Ogni tecnico può avere la sua <b>carta intestata</b>: «Prepara la sua carta…» copia quella dello studio col suo nome (<code>Carta intestata - Nome Cognome.docx</code>) e la apre in Word; chi non l'ha usa quella dello studio.</li>
        <li><b>Contratto, tempi e pagamenti</b>: numero e data del contratto, importo offerto «come da contratto»; consegna, inizio (se diverso), giorni utili, sospensioni con il loro motivo, proroghe, ultimazione; anticipazione, ritenuta, penale, IVA, arrotondamento del certificato; revisione dei prezzi (gli indici pubblicati mese per mese si incollano o si importano da un CSV o da un Excel: ne escono l'indice del mese di aggiudicazione e quello di ogni SAL, la media se il SAL copre più mesi; con le TOL del progetto e i loro pesi l'indice sintetico lo calcola Quadra; accanto, le somme del quadro economico per la revisione, con l'avviso all'80%); conto finale e DURC.</li>
      </ul>
      <p>Niente è obbligatorio: un dato che manca resta sull'atto come spazio <i>da completare</i>, e l'atto dice dove si scrive.</p>`,
    },
    {
      id: 'prezzi',
      title: 'Prezzari, elenco prezzi e analisi',
      bodyHtml: `<ul>
        <li><b>I prezzari</b> non sono nel programma: si importano dall'elenco prezzi, scheda <b>Prezzario</b> → «⇩ Importa un prezzario…» (XML o .xlsx regionale, XPWE, listino di un fornitore, CSV del Cratere) e restano nell'archivio, per tutti i lavori. «≣ Prezzari del programma…» li apre a tutta pagina.</li>
        <li><b>Senza prezzo pubblicato</b>: le voci che il prezzario elenca senza prezzo restano, segnate. Mettendone una nel computo Quadra propone come darle un prezzo. Un prezzario importato con una versione vecchia va importato di nuovo per vederle.</li>
        <li><b>I controlli mentre lavori</b>: nel piede c'è quanti punti restano da correggere e da guardare, in tutto il lavoro. Un clic apre l'elenco a destra, al posto dei prezzi, e ogni riga porta alla cella. Nella griglia un segno sta accanto alla voce o alla misura. «Correggi…» c'è solo quando il valore giusto si conosce, e chiede conferma; «Va bene così…» chiude l'avviso con una nota, finché i dati non cambiano; «Che cosa vuol dire?» spiega la regola. Prima di chiudere una revisione o di emettere un SAL li rivedi in breve: non fermano, decidi tu.</li>
        <li><b>Fra le parti del lavoro</b> i controlli guardano anche il cronoprogramma (revisione superata, fasi rimaste senza computo, durata oltre il tempo utile), i costi della sicurezza del PSC, l'importo di contratto, e i SAL: eseguito oltre il contratto, quantità che diminuiscono, voci non previste, date fuori sequenza, certificato diverso dallo stato finale.</li>
        <li><b>«⇄ Confronta con un'altra revisione…»</b>, in «⋯ Altro»: che cosa è cambiato, voce per voce, con l'effetto in euro, dalla differenza più grande. Si può stampare.</li>
        <li><b>La verifica interna</b>: «⎙ Stampa la verifica…», nella scheda «Controlli» o fra le stampe di una revisione, dà un foglio con esiti, note e data per gli atti dello studio. È un controllo interno, e non sostituisce la verifica prevista dal Codice.</li>
        <li><b>Il confronto col prezzario</b>: nei dati del lavoro, scheda «Controlli», gli articoli «prezzario» diversi dal prezzario di riferimento (prezzo, unità, codice). «Apri l'articolo» lo corregge; «Verificato…» tiene la differenza con una nota.</li>
        <li><b>La validità del prezzario</b> (opera pubblica): un prezzario regionale vale fino al 31 dicembre, e fino al 30 giugno dell'anno dopo per i progetti approvati entro quel giorno (All. I.14 art. 4). Quadra avvisa leggendo la data in «Progetto approvato con», o quella di oggi se non c'è; una proroga della Regione si scrive accanto.</li>
        <li><b>La ricerca</b> trova anche le parole simili e le abbreviazioni: «cordolo in cls» trova «cordonata in calcestruzzo». Le trovate stanno in due gruppi: prima <b>«Nel titolo»</b>, in ordine di codice, poi <b>«Nella descrizione estesa o con parole simili»</b>; le parole cercate sono evidenziate.</li>
        <li><b>L'elenco prezzi del lavoro</b> contiene solo gli articoli usati. Schede <i>Progetto</i>, <i>Prezzario</i>, <i>Altro progetto</i>: «＋» o doppio clic porta la voce nella pagina aperta.</li>
        <li><b>L'origine</b> di ogni articolo, nell'elenco prezzi: <i>prezzario</i> (dall'archivio dei prezzari), <i>importato</i> (da un file XPWE, senza analisi), <i>scritto a mano</i>, <i>analisi</i> (composto con un'analisi prezzi), <i>NP</i> (nuovo prezzo).</li>
        <li><b>Analisi prezzi</b>: «＋ Nuova analisi…» nella barra a sinistra; righe di manodopera, noli, materiali e varie, anche pescate dal prezzario con «≡ Prezzi», spese generali e utile. «→ Porta il prezzo in …», in alto, mette il prezzo dell'analisi nell'articolo.</li>
        <li><b>Da una voce scritta a mano alla sua analisi</b>: si scrive la voce con descrizione e prezzo, e quando serve si compone: <b>Σ</b> nell'elenco prezzi, o «Σ Componi il prezzo con un'analisi…» con il tasto destro sulla voce. L'analisi nasce con codice, descrizione e unità della voce; il prezzo in elenco resta quello scritto finché non lo porti dall'analisi, e la pagina dell'analisi dice se i due sono diversi. Su un articolo che ha già l'analisi, Σ la apre.</li>
        <li><b>Le analisi dei file XPWE</b> arrivano con il computo: righe, articoli ripresi (la manodopera), spese generali e utile, collegate al loro articolo.</li>
        <li><b>Libreria dello studio</b>: «★ Salva nella libreria» e «★ Dalla libreria» per le voci che si riusano da un lavoro all'altro.</li>
      </ul>`,
    },
    {
      id: 'computo',
      title: 'Il computo',
      bodyHtml: `<ul>
        <li>«＋ Nuovo computo…» (fase PFTE o esecutivo; anche definitivo nell'opera privata, dove può essere la fase dei titoli abilitativi: nell'opera pubblica il D.Lgs. 36/2023 ha due soli livelli di progetto, e il definitivo resta solo nei lavori che lo hanno già): in «Parti da» un computo vuoto, una copia di un altro, o un file XPWE o .quadra, che si sceglie con «Crea».</li>
        <li><b>In un computo vuoto</b>, «☑ Partenza guidata…» propone dal tipo di intervento le categorie e le lavorazioni tipiche, da spuntare: quantità, codici e prezzi li metti tu.</li>
        <li><b>La scheda «Voce»</b>, in «≡ Prezzi», segue la voce su cui lavori: articoli simili del prezzario, voci che negli altri lavori stavano con lei, come è stata misurata altrove.</li>
        <li><b>Le voci</b> si aggiungono dall'elenco prezzi a destra o con «＋ Voce libera». Sotto ogni voce ci sono le sue <b>misure</b>, come nel foglio di computo: Par.ug. · Lung. · Larg. · H/peso, e la riga <b>SOMMANO</b> con quantità, prezzo e importo.</li>
        <li><b>Cronoprogramma</b> (albero, COMPUTO): le fasi sono le categorie (o la WBS) del computo, con importo e incidenza della manodopera dalle voci; una fase si divide nelle sue sottocategorie con ⊞ (e si riunisce con ⊟), per avere più dettaglio solo dove serve. La durata è importo × incidenza della manodopera ÷ (costo orario × ore × addetti), e si può imporre a mano. Il costo orario, se non lo scrivi, è la media degli operai a ora delle analisi, dell'elenco prezzi o dei prezzari del lavoro: la pagina dice da dove viene. Ogni fase segue la precedente, o quella scelta, con uno sfasamento anche negativo; il calendario salta domeniche, sabati, feste nazionali e chiusure del cantiere. Ne escono il Gantt, la fine presunta, la durata in giorni naturali (che si porta nei giorni utili del contratto), gli uomini-giorno, gli addetti contemporanei e se serve la notifica preliminare. ⎙ lo stampa con il Gantt in orizzontale.</li>
        <li><b>Riepilogo per il PSC</b> (albero, COMPUTO): le sezioni 12 e 13 del piano di sicurezza. «Da quali computi» sceglie il computo delle lavorazioni e quello dei costi della sicurezza, che possono essere due revisioni diverse (un computo dei soli costi della sicurezza, un XPWE). Date, durata e addetti dal cronoprogramma; gli uomini-giorno in tre stime (A per tipologia di opere, B dagli importi delle fasi, C da durate × addetti), con la designazione dei coordinatori e la notifica preliminare. I costi della sicurezza sono le voci del computo con la sicurezza attivata: qui si raggruppano per voce dell'All. XV, punto 4.1.1 (la lettera è proposta dalla descrizione e si cambia voce per voce). ⎙ stampa le tabelle da riportare nel PSC.</li>
        <li><b>Categorie e WBS</b> (albero, COMPUTO): supercategorie, categorie e sottocategorie; la vista e le stampe seguono l'ordine della struttura. Ordinando per <b>Categorie</b> o <b>WBS</b>, ogni ramo dice quante voci contiene e il loro importo, e si apre o si chiude con ▾/▸; «▸ Chiudi i rami» li chiude tutti, a ogni livello (riaprendo una supercategoria le sue categorie sono ancora chiuse, e così le sottocategorie), per aprire solo quello che serve, e «▾ Apri i rami» li riapre.</li>
        <li><b>Partire da un computo che c'è già</b>: in «Nuova revisione di computo», «Parti da» propone le revisioni di questo lavoro, un computo di un altro lavoro (file .quadra) o un XPWE. Vengono voci, misure, categorie e WBS.</li>
        <li><b>Un computo da Excel</b> (fatto con un altro programma, o a mano): «⇩ XPWE / Excel» nella barra, o «Parti da: un computo XPWE o Excel». Si riconoscono l'export «a stampa» (Nr., Tariffa, Designazione, righe «SOMMANO» con quantità e prezzo, con o senza colonna U.M.) e la tabella una riga per voce (codice, descrizione, u.m., quantità, prezzo, e la categoria se c'è; le righe con la sola descrizione fanno da titolo di categoria). Le voci entrano con la quantità, senza le righe di misura; le categorie del computo restano.</li>
        <li><b>Doppio clic</b> su una voce (o su un articolo dell'elenco prezzi), fuori dai campi: si apre la sua finestra, come con ✎.</li>
        <li><b>⇄ Trova e sostituisci…</b> (nel menu «⋯ Altro», o nella barra delle voci selezionate): corregge una parola ripetuta nelle descrizioni delle misure, in tutto il computo o solo nelle voci selezionate. Mentre si scrive si vede quante e quali righe cambiano; un solo ⌘/Ctrl+Z riporta tutto com'era. Quantità e importi non cambiano. A richiesta corregge anche gli articoli dell'elenco prezzi, ma non quelli presi da un prezzario, che tengono il testo ufficiale.</li>
        <li><b>⇄ Cambia articolo…</b> (tasto destro sulla voce, o su più voci selezionate): si apre la colonna dei prezzi e il ＋ sull'articolo scelto (elenco del lavoro, prezzario, altro progetto) lo aggancia alla voce, che resta al suo posto con misure, categoria e WBS. Se l'unità di misura cambia, prima lo chiede.</li>
        <li><b>Più voci insieme</b>: clic sul numero della voce per selezionarla, ⇧ per un tratto, ⌘/Ctrl una per una (anche cliccando la riga); ⌘/Ctrl+A tutte. Sopra la griglia compaiono «⌸ Categoria e WBS…», «⛑ Sicurezza» e «Non sicurezza» (oneri della sicurezza: valgono per la voce, anche se altre voci usano lo stesso articolo; la spunta dell'articolo nell'elenco prezzi è solo il valore di partenza delle voci nuove), ↑ ↓, «⇅ Sposta…», «⧉ Copia», «✕ Elimina» (Esc deseleziona, Canc elimina, Alt+↑↓ sposta).</li>
        <li><b>Annulla e ripeti</b>: ⌘/Ctrl+Z annulla l'ultima modifica al lavoro, ⇧⌘Z (o Ctrl+Y) la rifà; dentro un campo che stai scrivendo vale l'annulla del campo. Un «vedi voce» si toglie dal tasto destro sulla riga di misura: «✕ Togli il vedi voce».</li>
        <li><b>Copiare voci con le misure</b>: «⧉ Copia» (⌘/Ctrl+C) anche da una revisione chiusa, poi ⌘/Ctrl+V o «⎘ Incolla qui sotto» in un computo o in una perizia aperti, anche dopo aver aperto un altro file. Dal pannello «≡ Prezzi», scheda «Altro progetto» → «Voci con misure», si prendono voci intere da un altro lavoro o da questo (il computo esecutivo, per una perizia). Se l'articolo c'è già nell'elenco con lo stesso codice, la voce usa quello; in perizia gli articoli nuovi sono NP.</li>
        <li><b>Prezzario nuovo</b> (il comune chiede di aggiornare il computo al prezzario regionale dell'anno dopo): «⟳ Aggiorna prezzi…», in alto nell'elenco prezzi o nella barra del computo. Gli articoli si abbinano per codice; prima si vede che cosa cambia e che cosa il prezzario nuovo non ha, poi si spunta. Le descrizioni, brevi ed estese, si aggiornano con la loro spunta; dove il testo è cambiato l'elenco lo mostra comunque, perché un codice può essere stato riusato per un'altra lavorazione. Gli articoli che hanno già il prezzo nuovo si collegano al prezzario nuovo. Su un computo chiuso si fa prima la revisione nuova; la stessa scelta c'è anche in «Nuova revisione di computo» («Prezzi: aggiornati a…»).</li>
        <li>Dal menu della pagina (tasto destro): «⌸ Quadro economico…», «⌸ Offerte e gara…», «％ Varia i prezzi…», «⟳ Aggiorna i prezzi a un prezzario…».</li>
        <li><b>XPWE</b>: dalle stampe, «Computo in XPWE» esporta il computo intero — voci nel loro ordine, misure con formule e detrazioni, categorie e WBS con i nomi, lavori a corpo con il sotto-computo, sicurezza, nuovi prezzi, analisi — e lo stesso file si rilegge senza perdite. Gli altri programmi ne leggono anche le analisi.</li>
        <li><b>«Vedi voce» nei file XPWE</b>: resta un richiamo, e segue la voce richiamata. Nei lavori importati prima era solo un testo: la scheda «Controlli» propone «Trasforma in richiamo».</li>
        <li><b>«✓ Chiudi la revisione…»</b> (prima «Consegna il progetto»): il computo è finito, da lì si legge e non si modifica; per cambiarlo si fa «＋ Nuova revisione…», o si riapre. La consegna dei lavori all'impresa è un'altra cosa, e si scrive nei tempi.</li>
        <li><b>«✕ Elimina revisione…»</b> (tasto destro sulla revisione): toglie dal lavoro un computo ancora in lavorazione, per esempio una revisione nuova aperta per sbaglio. Non vale per una revisione chiusa, per il contratto, né per una revisione da cui ne è stata copiata un'altra o da cui un SAL legge i prezzi. Finché non salvi, si torna indietro riaprendo il file senza salvare.</li>
      </ul>`,
    },
    {
      id: 'misure',
      title: 'Scrivere le misure',
      bodyHtml: `<ul>
        <li><b>Invio</b> (o <b>Tab</b>) campo accanto: descrizione, parti uguali, lunghezza, larghezza, H/peso; dall'ultimo la riga sotto, dall'ultima riga ne apre una nuova · <b>⇧Invio</b> indietro · <b>↑ ↓</b> stessa colonna · <b>Esc</b> annulla la cella.</li>
        <li><b>Alt + ↑ ↓</b> sposta la riga · <b>Cmd/Ctrl + Backspace</b> toglie la riga.</li>
        <li>Si scrivono anche formule: <code>2x3,5</code>, <code>12+250+65</code>. Una <b>detrazione</b> è una riga con le parti uguali negative.</li>
        <li><b>Ferro delle armature</b>: in una voce a kg scrivi «#16 staffe» nella descrizione della misura (vanno bene anche «d16» e «fi 16»). Se l'articolo è acciaio per armature la voce si segna da sola come «ferro»; se non è chiaro, Quadra lo chiede. La descrizione diventa «Ø 16 staffe» e il peso al metro (1,578) si compila da solo in H/peso, e si può correggere. Una riga senza descrizione continua il diametro di sopra. Le sovrapposizioni non si aggiungono da sole: vanno nelle lunghezze. Per toglierla o metterla a mano: tasto destro › «Ø Voce del ferro».</li>
        <li><b>Reti elettrosaldate</b>: «＋ rete», accanto a «＋ misura», elenca le più usate col peso al m². Oppure scrivi «#8/20x20» (diametro in mm, maglia in cm): diventa «Rete Ø 8 20x20» e in H/peso va 3,95 kg/m². Lung. × larg. sono i m² di rete. Il peso è quello teorico dei fili, senza sovrapposizioni.</li>
        <li>«☰ Solo voci» mostra una riga per voce.</li>
      </ul>`,
    },
    {
      id: 'modello',
      title: 'Il computo dal modello (IFC e Archicad)',
      bodyHtml: `<p class="ehb-guide__lead">Le quantità si leggono dal modello BIM: ogni elemento diventa una riga di misura, e quando il progetto cambia il computo si aggiorna.</p>
      <ul>
        <li><b>Da dove</b>: nell'albero, COMPUTO → <b>Modello BIM</b>. «⇩ IFC…», in alto, legge un IFC di qualunque programma (da Archicad, con le quantità); «⟳ Archicad» lo legge da <b>Archicad</b> (29 o 30) aperto sullo stesso computer, senza esportare niente; se gli Archicad aperti sono più d'uno, chiede quale usare. Il piano, in Archicad, viene dalla proprietà «Quadra / Piano Ospite», di tipo Stringa con l'espressione <code>CONCAT ( STR ( Numero Piano Ospite; 0 ); " "; Nome Piano Ospite )</code>: se ogni nome comincia con il numero del piano («-1 Parcheggio», «0 Piano Terra») i piani si mettono in ordine dal più basso; senza numero si usano le quote dei piani.</li>
        <li><b>Per materiali</b> o <b>per elementi</b>: per materiali gli strati di muri, solai e coperture si raggruppano per materiale, e sotto il nome si legge di quali elementi si tratta (per esempio «Muri ×8 · MU01, MU02…»); aprendo il gruppo si vedono gli strati uno per uno. Si filtra per <b>piano</b> (dal più basso al più alto), per <b>tipo</b> di elemento, per <b>stato</b> di ristrutturazione (nuovo, esistente, da demolire), per <b>struttura</b> (struttura composta, profilo, oggetto), per <b>materiale</b>, per «solo non computati» e per ID, tipo o materiale; «✕ Filtri» li toglie tutti. La vista 3D segue gli stessi filtri. I filtri si combinano, e la spunta su un materiale prende solo gli strati che si vedono: con Piano «Interrato» e Tipo «Pilastri», la spunta su «Calcestruzzo» sceglie il calcestruzzo dei pilastri dell'interrato, e non quello di muri e travi. «—» in area o volume vuol dire che il modello non dà quella quantità (succede ai componenti dei profili complessi, che Archicad dà solo in volume).</li>
        <li><b>La vista 3D</b> («◫ 3D»): il modello colorato secondo il computo (computato, in parte, da computare, scelti); un clic su un elemento lo spunta e porta alla sua riga, il doppio clic lo inquadra. Serve il file IFC con la geometria (anche per un modello letto da Archicad). Con <b>Posto</b>, nella sua barra, si sceglie dove sta: <i>nella pagina</i>, sopra la tabella («⤒ Fissa in alto» la tiene visibile mentre la tabella scorre); <i>a destra</i>, accanto alla tabella, con il divisore da trascinare per allargarla o stringerla; <i>riquadro mobile</i>, sopra la pagina, da spostare con la maniglia ⠿, ridimensionare dall'angolo in basso a destra e ridurre alla sola barra con «–». Quadra ricorda il posto e le misure su questo computer. A destra e nel riquadro i pulsanti hanno il solo segno: il nome si legge passandoci sopra.</li>
        <li><b>Voci agli elementi simili</b>: dato una voce a un elemento, «⇉ simili» accanto alle sue voci (o «⇉ Voci ai simili…» con le cose spuntate) la dà agli elementi simili, cioè dello stesso tipo e con la stessa struttura, con lo stesso metodo di misura, lo stesso strato e lo stesso correttivo; le righe si aggiungono alla stessa voce. Sul gruppo in parte computato, «⇉ simili» dà le voci dei computati agli altri. Prima di confermare si vede quante righe nascono, e si può limitare: stesso stato di ristrutturazione (acceso all'inizio: un muro da demolire non prende le voci di uno nuovo), stesso piano, solo gli elementi in vista con i filtri, solo quelli senza voci. Chi è già misurato da quella voce non si tocca.</li>
        <li><b>Le regole</b> («⚙ Regole»): invece di assegnare a mano, una regola dà la voce a tutti gli strati di un materiale o agli elementi di un tipo. Si importa la <b>matrice delle regole</b> di Dedalo (il file Excel, foglio «Matrice_Regole») e si riesporta nello stesso formato, per un altro lavoro. Ogni regola ha l'ambito (strati, strutture, elementi, zone), le parole chiave (parole intere: <i>WC</i> non trova <i>WC1</i>; con «|» più frasi, tutte richieste), la classificazione di Archicad e lo stato di ristrutturazione, e dà codice, misura e correttivo; il codice <b>NC</b> esclude dal computo. Vince la regola più precisa; a pari merito valgono tutte (il calcestruzzo e il suo ferro). Il battiscopa si misura come in Dedalo, con «Zona: perimetro meno le porte»: il perimetro della zona meno la larghezza delle sue porte, che Archicad dà per ogni zona. Le regole con una misura che Quadra non ha (le pareti nette dei rivestimenti, per esempio) restano segnate ⚠ finché non si sceglie la misura con ✎. «▶ Applica al modello…» mostra prima quante righe nascono, quanti elementi sono esclusi, i conflitti e che cosa resta senza regola; di base salta ciò che il computo misura già. Gli articoli che l'elenco non ha si cercano nei prezzari. <b>La libreria dello studio</b>: «★ Nella libreria…» mette le regole del lavoro nella libreria (aggiunte o al posto di quelle che c'erano), e da lì valgono per ogni lavoro che non ne ha di sue, anche per quelli nuovi; il pannello dice se le regole che si vedono sono della libreria o del lavoro. Modificate o applicate in un lavoro, diventano sue: il lavoro ricorda con che regole è stato computato anche se poi la libreria cambia. «Dalla libreria…» le riporta in un lavoro che ne ha di sue. Ai colleghi passano con la memoria dello studio (Amministrazione).</li>
        <li><b>Computato o in parte</b>: un elemento è <b>computato</b> quando è misurato tutto, cioè con una voce sull'elemento intero o con una voce su ogni suo strato; se solo alcuni strati hanno una voce è <b>in parte</b>. Nella vista per elementi la riga in parte ha un segno arancio a sinistra e dice «2 di 4 strati»; il gruppo dice «3 di 8 · 2 in parte»; «solo non computati» mostra anche quelli in parte.</li>
        <li><b>Vederlo in Archicad</b>: Quadra scrive su ogni elemento «Quadra / Stato computo» (computato, parziale, da computare) e «Quadra / In assegnazione» («sì» sulle cose spuntate). «In assegnazione» è «sì» mentre l'elenco prezzi è aperto per assegnare: segue le spunte di Quadra (anche quando si tolgono dopo una voce) e si svuota con «Fine»; con uno strato spuntato vale per tutto il suo elemento. In Documento › Sostituzioni grafiche si fanno quattro regole, in quest'ordine: In assegnazione è «sì» (blu, pieno), Stato computo è «computato» (verde), è «parziale» (arancio), è «da computare» (<b>trasparente</b>: così risaltano gli elementi già assegnati, del tutto o in parte); se ne può aggiungere una per gli elementi senza valore, disegnati dopo l'ultima lettura. La trasparenza viene dalla superficie: in Opzioni › Attributi elemento › Superfici si crea «Quadra · da computare», grigio chiaro con trasparenza 80–90 %, e la regola sostituisce le superfici con quella (in pianta: retino vuoto e penne grigio chiaro). Le regole si mettono in una combinazione «Computo · stato», salvata in una vista; nelle regole si sostituiscono anche le superfici, così i colori si vedono in 3D.</li>
        <li><b>Assegnare una voce</b>: si spuntano elementi, strati o materiali interi, «＋ Assegna una voce…», e nell'elenco prezzi a destra il ＋ sull'articolo. Si apre <b>«come si misura»</b>: la quantità dal modello (prima quelle nell'unità dell'articolo, poi le altre), fino a due «× per» facoltativi, il <b>correttivo</b> e la sua nota. Con «Crea la voce» nasce la voce, o le righe si aggiungono a quella dello stesso articolo già misurata dal modello.</li>
        <li><b>Senza voce</b> («◌ Senza voce…», nel pannello delle regole): le EP mancanti, cioè gli strati e gli elementi che il computo non misura e che le regole non computano né escludono, in gruppi (gli strati per materiale e stato, gli elementi per tipo, classificazione e stato, le zone per classificazione), con il perché: nessuna regola, la regola non trova la sua quantità nel modello, regole in conflitto. Per ogni gruppo c'è la regola che li prende tutti, senza il codice. Scelti i gruppi: «Spunta» li sceglie nella vista, per una voce a mano; «＋ Alle regole» aggiunge le regole da completare (con ✎: il codice e la misura); «⇧ Matrice da completare…» esporta in Excel le regole e, sotto, una riga per gruppo senza codice, come la matrice «da Archicad» di Dedalo: si completa nel foglio e si reimporta con «Aggiungi».</li>
        <li><b>Le novità del modello</b>: a ogni lettura Quadra confronta il modello, elemento per elemento (GUID), con la lettura di prima della stessa fonte (un IFC con un IFC, Archicad con Archicad: le due fonti misurano in modo diverso). Il resoconto dice quali elementi sono nuovi, quali spariti e quali cambiati, e che cosa è cambiato (quantità, strati, nome, piano, stato, classificazione; le differenze sotto il millimetro o il millesimo non contano), e che cosa vuol dire per il computo: le righe nate dal modello che cambiano si aggiornano con «⟳ Aggiorna il computo», quelle degli elementi spariti restano con la quantità di prima, segnate ⚠; i nuovi senza voce si spuntano o si danno alle regole («Applica le regole ai nuovi…»). Se il computo è chiuso, «Nuova revisione…» ne apre una e la aggiorna. Il riquadro delle novità resta sopra la tabella finché non si preme «✓ Viste».</li>
        <li><b>Scale e parapetti</b>: per una scala ci sono la <b>linea di percorrenza</b>, la <b>superficie delle alzate</b>, il <b>numero di alzate</b> (dal vivo Archicad non lo dà: è l'altezza della scala divisa per l'altezza dell'alzata, che in una scala di Archicad sono tutte uguali), il <b>numero di pedate</b> (solo dall'IFC), le <b>pedate e pianerottoli</b> (la linea di percorrenza per la larghezza della rampa: esatta sulle rampe dritte, la convenzione su quelle con gradini a ventaglio) e le <b>pedate e alzate</b> insieme, per il rivestimento. Per un parapetto la <b>lunghezza in pianta</b> è diversa dallo <b>sviluppo</b> (la lunghezza 3D, che lungo una scala è più lunga): la superficie convenzionale è lunghezza in pianta × altezza, il peso lo sviluppo × i kg al metro nel correttivo.</li>
        <li><b>Le colonne</b>: ogni quantità va nella sua — lunghezze, perimetri, gronde e colmi in LUNG., larghezze e spessori in LARG., altezze in H/PESO, superfici, volumi e pezzi in PAR.UG. — e se la colonna è già presa nella prima libera. Il correttivo va nella colonna che resta libera.</li>
        <li><b>Vuoto per pieno</b>: per muri, solai, coperture e i loro strati, in «come si misura» si può scrivere una <b>soglia</b> in m². La riga prende allora la superficie lorda, e ogni apertura più grande della soglia ha sotto la sua riga «a dedurre», con il nome e la superficie: il conto si legge e si verifica. Una apertura pari alla soglia, o più piccola, non si deduce. Senza soglia la superficie è quella netta, come sempre. «⟳ Aggiorna computo» rilegge lorda e aperture: toglie le deduzioni delle aperture sparite e aggiunge quelle nuove. Serve un file IFC con la superficie lorda e quella delle singole aperture: se mancano Quadra lo dice e non stima; il collegamento diretto con Archicad non le dà.</li>
        <li><b>Misure composte e correttivi</b>: perimetro × altezza del locale per l'intonaco delle pareti, superficie × spessore, il volume del calcestruzzo × 100 per i kg di ferro (nota: «100 kg di ferro per m³»). Se l'unità della quantità non è quella dell'articolo (m³ per una voce a kg), serve un correttivo diverso da 1. Nessuna quantità inventata: se il modello non la dà, la riga non nasce e il programma lo dice.</li>
        <li><b>Cambiare una voce assegnata</b>: un clic sul codice nella colonna «Voci» della pagina del modello. «Cambia la misura…» rifà le righe con un'altra quantità o un altro correttivo, al loro posto; «Sostituisci l'articolo…» le porta su un altro articolo dell'elenco; «Togli» le toglie (la voce, se resta vuota); «Vai alla voce» la apre nel computo. Le righe si possono anche correggere a mano nel computo, come tutte.</li>
        <li><b>«⟳ Aggiorna computo»</b>, dopo una modifica al progetto (rileggere prima il file o Archicad): rilegge le quantità solo nelle colonne che vengono dal modello, lascia correttivi e righe scritte a mano, e dice che cosa è cambiato e quali elementi non ci sono più.</li>
        <li><b>Le voci nel modello</b>: le assegnazioni si memorizzano nel modello, per riprenderle in un altro momento o in un altro computo («⟳ Riprendi», in alto a destra, con il numero degli elementi che hanno voci da riprendere). Il modello porta solo il codice: se l'elenco prezzi non ha l'articolo, Quadra lo cerca nei prezzari (prima in quelli già usati nel lavoro) e, confermando, lo porta nell'elenco con il prezzo del prezzario; i codici che non sono in nessun prezzario (i prezzi personali) restano fuori, elencati, finché non li porti tu. In Archicad servono le proprietà del gruppo «Quadra», da creare una volta in Gestione proprietà (la tabella si apre con «◧ Voci nel modello»): <i>Assegnazioni</i>, <i>Voci EP</i>, <i>Stato computo</i> e, facoltativa, <i>In assegnazione</i>. Con Archicad collegato Quadra le scrive da sé dopo ogni assegnazione («⇧ Scrivi le voci in Archicad» le riscrive tutte); da un IFC, «⇩ Salva un IFC con le voci…» ne salva una copia con il Pset «Quadra». Se il modello porta voci che il computo non ha, Quadra non le cancella: prima di scrivere chiede se riprenderle, lasciarle nel modello o toglierle.</li>
        <li><b>Vedere gli elementi in Archicad</b>: l'interfaccia di Archicad non lascia selezionare o evidenziare gli elementi da fuori, quindi si passa dalle proprietà e dalle <b>sostituzioni grafiche</b> (Documento › Sostituzioni grafiche). Una regola per «Stato computo» — <i>computato</i> verde, <i>parziale</i> giallo, <i>da computare</i> rosso — mostra che cosa manca; una per «In assegnazione è sì» colora gli elementi che si stanno assegnando in Quadra («⊙ Mostra in Archicad», e ad ogni «Assegna una voce»; si svuota a fine assegnazione). «Voci EP» serve a etichette, abachi e a «Trova e seleziona» (per esempio «Voci EP contiene MU.01»).</li>
      </ul>`,
    },
    {
      id: 'tavole',
      title: 'Le misure da PDF e da DXF',
      bodyHtml: `<p class="ehb-guide__lead">Si misura sulle tavole di progetto in PDF, o si leggono le misure da un disegno DXF: lunghezze, aree e conteggi diventano le righe di misura delle voci, legate alla misura da cui nascono.</p>
      <ul>
        <li><b>Da un DXF</b>: «⇩ DXF…», in alto (un DXF ASCII esportato dal CAD). Si scelgono i layer: le polilinee chiuse, i cerchi e le ellissi intere diventano <b>aree</b>, linee, archi anche di ellisse, polilinee aperte e spline piane aperte <b>lunghezze</b>, i blocchi posati <b>conteggi</b> per nome. Una misura per layer (tutti i pezzi insieme) o una per figura («ogni stanza la sua riga»). Le unità vengono dal file; se il file non le dice si stimano, e si cambiano dalla tendina «Disegno in…»: le righe seguono. Si leggono il model space e i blocchi posati sul disegno; quote, retini e spline chiuse, periodiche o prive dei dati di controllo vengono saltati. Una spline indicata nel DXF come aperta dà una lunghezza anche se torna al punto di partenza. Il DXF non sta nel lavoro: restano le misure.</li>
        <li><b>Da dove</b>: nell'albero, COMPUTO → <b>Misure da PDF e DXF</b>, poi «⇩ PDF…», in alto. Meglio un PDF vettoriale esportato dal CAD che una scansione. Il PDF resta su questo computer: il lavoro conserva le misure, il nome e l'impronta del file; su un altro computer si riapre lo stesso file («⇩ Riapri il PDF…») e si riconosce da solo.</li>
        <li><b>La scala</b>, pagina per pagina: dalla tendina il rapporto (1:50, 1:100…), se il PDF è in scala; oppure <b>«⟷ Taratura»</b>: clic sui due capi di una quota nota e se ne scrive la lunghezza vera. La prima volta si può dare la stessa scala alle altre pagine. Cambiando la scala, le righe del computo si aggiornano.</li>
        <li><b>Gli strumenti</b>: <i>Lunghezza</i> (una spezzata), <i>Area</i> (un poligono), <i>Conteggio</i> (un clic per pezzo). Clic per i punti; doppio clic, Invio o tasto destro per finire; un'area si chiude anche col clic sul primo punto. Maiusc: in orizzontale o in verticale. I punti si agganciano ai vertici delle misure vicine (un cerchio) e, in un PDF uscito dal CAD, agli estremi delle linee del disegno (un quadratino); con Alt no. In una scansione le linee non ci sono, e restano i vertici. Esc annulla, ⌫ toglie l'ultimo punto.</li>
        <li><b>Muoversi</b>: rotella o due dita spostano, pizzico o ⌘ + rotella ingrandiscono, spazio + trascina sposta; + e − ingrandiscono, 0 mostra tutta la pagina.</li>
        <li><b>Ritoccare</b>: con «↖ Scegli» il clic sceglie una misura e se ne trascinano i vertici; Canc la toglie. Nell'elenco a destra il clic sul nome la mostra, il doppio clic la rinomina («soggiorno», «muro nord»); «−» la fa diventare una detrazione (un vano, un cavedio). Un'area dice anche il perimetro, passandoci sopra.</li>
        <li><b>Assegnare una voce</b>: si spuntano le misure (dello stesso tipo), «＋ Assegna una voce…», e nell'elenco prezzi il ＋ sull'articolo. Ogni misura diventa una riga: la lunghezza in LUNG., l'area e i pezzi in PAR.UG., il <b>correttivo</b> in H/PESO, con la sua nota. Un muro misurato in pianta diventa m² con l'altezza come correttivo; un massetto diventa m³ con lo spessore. Se l'unità dell'articolo non è quella della misura, il correttivo serve.</li>
        <li><b>Le righe seguono le misure</b>: ritoccando una misura, cambiando la scala o il nome, le righe del computo in lavorazione si aggiornano da sole; il correttivo resta. Una misura tolta lascia la riga coi suoi numeri, segnata «⚠», a meno di togliere anche quella. Le revisioni chiuse non cambiano.</li>
        <li>Nella colonna «Voci» il clic sul codice porta alla voce, o toglie la misura da quella voce.</li>
      </ul>`,
    },
    {
      id: 'quadro-economico',
      title: 'Quadro economico e corrispettivi',
      bodyHtml: `<ul>
        <li>«Quadro economico» nella barra laterale, sotto COMPUTO (o «⌸ Quadro economico…» dal menu «⋯ Altro» del computo): si apre quello dell'ultimo computo, e con più revisioni si sceglie in testa alla pagina. A) i lavori del computo, con la sicurezza a parte; B) le <b>somme a disposizione</b>, a righe libere («＋ Riga»).</li>
        <li>Le righe sono libere (relazione geologica, collaudo, rilievi, allacciamenti…): ognuna è un importo, o una <b>percentuale</b> dei lavori, di altre righe, delle categorie del computo. «＋ IVA per categoria» mette una riga di IVA per ogni categoria, con l'aliquota da cambiare riga per riga.</li>
        <li><b>Totale fisso</b>: se il totale dell'intervento è dato, lo si scrive, e la riga <b>«per differenza»</b> prende quello che manca, senza arrotondare. «＋ Imprevisti e arrotondamenti per differenza» la aggiunge (le righe di imprevisti o arrotondamenti scritte prima le lasciano il posto); se gli imprevisti escono dal 5–10% dei lavori, la riga lo dice.</li>
        <li>I codici B si <b>rinumerano da soli</b> nell'ordine delle righe, e i rimandi li seguono. Togliendo una riga, i rimandi a lei spariscono; una riga che si calcolava solo su di lei (la cassa sulle spese tolte) se ne va con lei. Le righe predisposte («＋ Righe tipiche», «＋ IVA per categoria») rifanno quelle che ci sono già invece di raddoppiarle.</li>
        <li>Il quadro <b>controlla l'IVA</b>: che copra tutti i lavori una volta sola, e quali somme a disposizione restano senza (giusto per incentivi e ANAC, da controllare per il resto).</li>
        <li><b>Corrispettivi professionali</b> (tab <b>Progetto</b>): il calcolo dell'All. I.13 del D.Lgs. 36/2023, per una o più <b>parcelle</b>: a base di gara (i valori scritti a mano, dal calcolo sommario del RUP), aggiudicata, ricalcolata sul progetto, di perizia (sulla differenza fra perizia e contratto). Se il corrispettivo è già dato (dal RUP, o di gara), si scrive a mano in «Corrispettivo» e il calcolo resta chiuso, per confronto. Altrimenti ogni opera (edilizia, strutture, impianti…) prende il valore a mano, da una revisione scelta (tutta o solo alcune categorie) o dalla variante di una perizia, e le prestazioni si spuntano in una tabella con una colonna per opera. Nella perizia QcI.07 si calcola sulla somma dei valori assoluti del raffronto, QcI.08 sulle voci a nuovo prezzo. La contabilità dei lavori (QcI.09 a misura, QcI.10 a corpo) si calcola a scaglioni, fino a 500.000 € e sull'eccedenza, sul valore di ogni opera; per edilizia e strutture sopra quella soglia la pagina chiede se usare lo 0,12 del D.M. 143/2013 al posto dello 0,012 del D.M. 17/06/2016. «Definisci» congela i valori. La stampa elenca le prestazioni una categoria d'opera alla volta, col suo totale, e chiude con il prospetto per categoria e quello generale.</li>
        <li><b>Incarico privato</b> (da «＋ Parcella nuova…»): il compenso concordato con il cliente, una riga per prestazione, ognuna a suo modo: <b>a corpo</b>, <b>a percentuale</b> sui lavori (scritti a mano o presi da una revisione), <b>a ore</b>, <b>a prestazione</b>. Sotto: spese in percentuale o in euro, sconto, cassa, IVA e, se il cliente è sostituto d'imposta, la ritenuta d'acconto, fino al netto da pagare.</li>
        <li><b>Confronto con i parametri</b>, facoltativo e fuori dalla stampa: scelti il tipo di opera e le prestazioni, mostra il minimo e il massimo del D.M. 140/2012 accanto al tuo compenso. Se il cliente rientra nell'<b>equo compenso</b> (L. 49/2023: banche, assicurazioni, grandi imprese, enti pubblici) e il compenso è sotto il minimo, Quadra avvisa.</li>
        <li><b>Consulenza d'ufficio (CTU)</b> (da «＋ Parcella nuova…»): gli onorari delle tabelle del D.M. 30/05/2002. Scelta la materia, Quadra calcola il minimo e il massimo, <b>a scaglioni</b> sul valore della controversia o fra due importi fissi, e tu scegli dove stare. Se nessuna materia si applica, le <b>vacazioni</b>: scrivi ore e giorni, e Quadra ne conta al più quattro al giorno, tutte a 14,68 €. Sotto: urgenza, eccezionale difficoltà, collegio, ritardo, spese, acconti, cassa, IVA e ritenuta. Con la fine delle operazioni calcola il <b>termine di 100 giorni</b> per chiedere il compenso.</li>
        <li>Nel quadro economico «＋ Spese tecniche da una parcella» copia il corrispettivo, con contributo previdenziale e IVA. La riga ricorda la parcella: se la parcella cambia il numero resta, e la riga dice «ora dà…» con «aggiorna». Un quadro di perizia può avere più parcelle (incarico e perizia), una riga ciascuna.</li>
        <li><b>In perizia</b>: «⌸ Quadro economico della perizia…», nel menu della perizia. Parte dalle righe del quadro di progetto, sui lavori della perizia al netto del ribasso: si cambia quello che varia. La relazione di perizia mette progetto, perizia e differenza in una tabella sola, riga per riga, somme a disposizione comprese.</li>
      </ul>`,
    },
    {
      id: 'gara',
      title: 'Gara e preventivi',
      bodyHtml: `<ul>
        <li><b>Lista delle lavorazioni da compilare</b>: il computo in Excel senza prezzi, da mandare alle imprese. Si scarica dalle stampe del computo o con «⭳ Lista da compilare» in «⌸ Offerte e gara…», e il file compilato rientra con «⇩ Preventivo da file…».</li>
        <li><b>«⌸ Offerte e gara…»</b>: le offerte delle imprese, a mano o da file («⇩ Preventivo da file…»), abbinate alle voci per codice o per somiglianza; il <b>confronto voce per voce</b> evidenzia il prezzo più basso, con importi, ribasso e graduatoria.</li>
      </ul>`,
    },
    {
      id: 'contratto',
      title: 'Il contratto',
      bodyHtml: `<ul>
        <li>«→ Contratto…» su un computo chiuso: con il <b>ribasso d'asta</b> («% Ribasso…») oppure a <b>prezzi unitari</b> («€ Prezzi unitari…», il prezzo offerto di ogni articolo).</li>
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
        <li><b>Libretto dei ferri</b>, fra le stampe del SAL: le voci del ferro con diametro, metri e chili, e i totali per diametro; le reti hanno i loro m² e un totale per tipo. È il dettaglio del libretto delle misure e ha lo stesso totale. Le righe senza diametro (profilati, reti senza la maglia) vanno sotto «vari».</li>
        <li>«✎ Dati del SAL…»: detrazioni, note e, se c'è la revisione dei prezzi, l'indice del periodo (vuoto = quello della tabella degli indici). All'emissione Quadra dice se manca un indice, e fissa nel SAL quello preso dalla tabella; il SAL revisionale entra nel fascicolo del SAL.</li>
        <li>«✓ Emetti…» chiude il SAL e ne fissa l'impronta: certificato di pagamento, registro e sommario sono pronti; il successivo si apre dall’albero con «＋ SAL n.», che porta già il numero giusto.</li>
        <li><b>XPWE</b>: «⇩ Importa una contabilità XPWE…» (il file è «a tutto il SAL» o con le misure datate), «⇄ Confronta con un XPWE…» per verificare i totali; dalle stampe del SAL, «Contabilità a tutto il SAL in XPWE» la esporta partita per partita.</li>
      </ul>`,
    },
    {
      id: 'perizia',
      title: 'Le perizie di variante',
      bodyHtml: `<ul>
        <li>«＋ Perizia di variante…» (o «⇩ Importa una perizia XPWE…»): una revisione nuova del contratto. I nuovi prezzi sono <b>NP</b>, con il ribasso o senza («% Ribasso NP…»).</li>
        <li>Il piede confronta con il contratto vigente e con l'originario e, nell'opera pubblica, misura la variante sui <b>limiti dell'art. 120</b>: il quinto d'obbligo, il 15% e il 50%. Gli stessi limiti tornano in approvazione e nel quadro comparativo.</li>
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
        <li>«＋ CRE…»: la tappa del <b>certificato di regolare esecuzione</b>.Il certificato e gli altri atti si scrivono con il proprio programma di videoscrittura, con gli importi delle stampe di Quadra. Il saldo comprende le ritenute trattenute sui certificati, ed è lo stesso in stato finale, conto finale, relazione e CRE.</li>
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
        <li>Nell'anteprima, «Aa Opzioni» cambia foglio, margini, carattere e contenuto (descrizioni intere o accorciate, misure o solo quantità, raggruppamenti, riepiloghi, copertina, luogo, data e firme): il documento si rifà subito. «Salva come schema…» dà un nome a quelle scelte, per riusarle. «⇩ Esporta» raccoglie tutte le uscite: stampa (anche <b>⌘P</b>), PDF e, per gli atti in testo, Word e OpenDocument.</li>
        <li>I PDF sono in PDF/A. Gli atti si salvano anche in <b>Word</b> o <b>OpenDocument</b>; SAL, registro e sommario anche in Excel.</li>
      </ul>`,
    },
    {
      id: 'salvare',
      title: 'Salvare e non perdere niente',
      bodyHtml: `<ul>
        <li>Il lavoro si salva in un file <code>.quadra</code> («Salva», «Con nome», in alto a sinistra): dentro c'è tutto, compreso l'elenco prezzi con le sole voci usate.</li>
        <li>Mentre ci sono modifiche non salvate, ogni minuto Quadra scrive una <b>copia di recupero</b>: se il programma si chiude male, al riavvio chiede se ripristinarla.</li>
        <li><b>Versioni precedenti</b> (app desktop, <b>Impostazioni → Versioni precedenti…</b>): a ogni «Salva» Quadra tiene una copia del lavoro. Restano le 10 più recenti, una al giorno per 30 giorni, una al mese. L'elenco dice data e importo; <b>«Guarda»</b> apre in sola lettura, <b>«Ripristina come copia»</b> la scrive in un file nuovo accanto al lavoro. Il file di adesso non si tocca, e una copia si ritrova anche se il file è stato cancellato.</li>
        <li>La cartella delle copie si sceglie lì. Se non risponde, la copia va su questo computer e Quadra lo dice.</li>
        <li><b>Quando apri un file</b> Quadra guarda che sia intero e che questa versione lo capisca. Se l'ha salvato una versione più recente, lo dice prima di aprirlo.</li>
        <li>Libreria delle voci, analisi, modelli di struttura, dati dello studio e prezzari importati sono dello <b>studio</b>, non del lavoro: si portano su un altro computer da <b>Impostazioni → Backup dati</b>.</li>
      </ul>`,
    },
    {
      id: 'tasti',
      title: 'I tasti',
      bodyHtml: `<ul>
        <li><b>F1</b> apre la guida, su questa sezione · <b>B</b> mostra o nasconde la barra laterale · <b>T</b> tema chiaro o scuro.</li>
        <li><b>⌘K</b> (Ctrl+K su Windows) apre «Trova»: un documento, una pagina o un comando per nome; si scrive anche nel campo «Trova» della barra · <b>⌘S</b> salva.</li>
        <li><b>Esc</b> chiude quello che è aperto sopra la pagina: l'anteprima di stampa, una finestra, un menu, la guida.</li>
        <li>Nella griglia: <b>Esc</b> deseleziona le voci, <b>Canc</b> le elimina, <b>Alt+↑↓</b> le sposta, <b>⌘/Ctrl+A</b> le prende tutte, <b>⌘/Ctrl+C</b> e <b>⌘/Ctrl+V</b> copiano le voci con le misure.</li>
        <li>Nelle misure: <b>Invio</b> o <b>Tab</b> campo accanto, <b>⇧Invio</b> indietro, <b>↑ ↓</b> stessa colonna, <b>Esc</b> annulla la cella; si scrivono anche formule, come <code>2x3,5</code> o <code>12+250+65</code>.</li>
        <li><b>Senza mouse</b>: <b>Alt+Invio</b> su una misura apre il menu della riga (aggiungi, duplica, sposta, elimina) e da lì quello della voce; sul numero di una voce apre il menu della voce, e <b>↑ ↓</b> passano da una voce all'altra. <b>Esc</b> chiude il menu e torna alla casella.</li>
      </ul>`,
    },
    {
      id: 'domande',
      title: 'Domande frequenti',
      bodyHtml: `<details><summary>Ho scritto un dato e in una stampa non c'è.</summary><div>Ogni atto usa solo i dati che lo riguardano, e alcuni (RUP, CUP, CIG, riserve, DURC) solo nell'opera pubblica. Se un dato che serve manca, l'atto scrive «da completare» o «non indicato» e dice dove si scrive.</div></details>
      <details><summary>Perché il SAL finale non ha il certificato di pagamento?</summary><div>Perché il saldo dei lavori, ritenute comprese, si liquida con il CRE (o il collaudo), non con una rata.</div></details>
      <details><summary>I documenti del lavoro vanno compilati tutti?</summary><div>No. Sono facoltativi: Quadra li prepara solo se li chiedi, e nessuno blocca il resto del lavoro.</div></details>
      <details><summary>Faccio solo il coordinatore della sicurezza: mi serve tutto il resto?</summary><div>No. CSP e CSE sono due incarichi separati, e si scelgono nei Dati del lavoro. <b>CSP</b>: dalla pagina iniziale, <b>Solo computo o parcella…</b> › I costi della sicurezza; deve fare PSC, fascicolo e stima dei costi; può preparare la notifica preliminare, che spetta al committente. <b>CSE</b>: deve verificare i POS, coordinare le imprese, segnalare, sospendere, e adeguare PSC e fascicolo ai lavori; se il CSP non è previsto, fa anche il PSC e il fascicolo, e si aggiunge il secondo incarico. Chi li ha tutti e due li sceglie insieme.</div></details>
      <details><summary>Posso continuare in Quadra un lavoro iniziato con un altro programma?</summary><div>Sì: si importano il computo, la perizia e la contabilità in XPWE, ognuno nella sua tappa, e si confrontano i totali con «⇄ Confronta con un XPWE…».</div></details>`,
    },
  ],
}
