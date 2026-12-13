QUADRA COMMUNITY - COME AVVIARE IL PROGRAMMA, E COSA FARE SE NON PARTE
=============================================================

Quadra: computo metrico e contabilità dei lavori, pubblici e privati.
Questo file accompagna ogni release. Scarica il file del tuo sistema,
poi segui il paragrafo che lo riguarda.

  macOS ............ Quadra-Community-<versione>-arm64.dmg  (Mac Apple Silicon: M1, M2, M3, M4)
                     Quadra-Community-<versione>-x64.dmg    (Mac Intel)
  Windows .......... Quadra-Community-Setup-<versione>.exe
  Linux ............ Quadra-Community-<versione>-x86_64.AppImage (PC Intel/AMD)
                     Quadra-Community-<versione>-arm64.AppImage  (ARM)
                     oppure il .tar.gz
  Browser .......... Quadra-web-<versione>.zip (senza installare nulla)

Sistemi richiesti: macOS 12 Monterey o successivo; Windows 10 o 11 a 64 bit;
Linux a 64 bit con un desktop grafico; per la versione web un browser
aggiornato (Chrome, Edge, Firefox o Safari).

Le build non sono firmate con un certificato di Apple o di Microsoft: per
questo il sistema avvisa al primo avvio. Non è un virus né un difetto: è
il prezzo di un programma distribuito senza abbonamenti di firma.
Per controllare che il file scaricato sia autentico vedi in fondo.


1. macOS
--------
Installazione: apri il .dmg e trascina Quadra Community nella cartella Applicazioni.
Avvia Quadra da Applicazioni (non dal .dmg).

Se al primo avvio macOS dice che «non può essere aperta perché lo
sviluppatore non può essere verificato»:
  - chiudi l'avviso;
  - apri Impostazioni di Sistema > Privacy e sicurezza;
  - in fondo, accanto a «Quadra è stata bloccata», clicca «Apri comunque»;
  - conferma con la password del Mac. Dalla volta dopo si apre normalmente.

Se macOS dice che Quadra «è danneggiata e non può essere aperta»: non lo
è, è la quarantena dei file scaricati. Apri il Terminale (Applicazioni >
Utility > Terminale) e scrivi:

    xattr -cr "/Applications/Quadra Community.app"

poi riapri Quadra.

Se hai scaricato il file sbagliato (arm64 su un Mac Intel o il contrario)
Quadra non si apre o è molto lenta: menu Apple > Informazioni su questo
Mac. «Chip Apple M…» vuole arm64, «Processore Intel» vuole x64.


2. Windows
----------
Installazione: avvia «Quadra-Community-Setup-<versione>.exe» e segui le schermate.

Se compare «Windows ha protetto il PC» (SmartScreen): clicca «Ulteriori
informazioni», poi «Esegui comunque».

Se l'antivirus blocca o mette in quarantena il file: ripristinalo dalla
quarantena e aggiungi un'eccezione per l'installatore e per la cartella in
cui hai installato Quadra.

Se l'installatore non parte, sbloccalo: tasto destro sul file >
Proprietà > in basso spunta «Annulla blocco» > OK. Oppure in PowerShell,
nella cartella del file:

    Unblock-File ".\Quadra-Community-Setup-<versione>.exe"


3. Linux
--------
AppImage: rendilo eseguibile e avvialo:

    chmod +x Quadra-Community-*.AppImage
    ./Quadra-Community-*.AppImage

Se non parte e dice qualcosa su FUSE (Ubuntu 22.04 e successive):

    sudo apt install libfuse2

Se si chiude subito con un errore sul «sandbox» (alcune distribuzioni
limitano i namespace utente):

    ./Quadra-Community-*.AppImage --no-sandbox

In alternativa usa il .tar.gz: estrailo e avvia ./quadra dalla sua
cartella.


4. Browser, senza installare
----------------------------
Estrai TUTTO lo zip in una cartella (tasto destro > Estrai tutto): aprire
Quadra.html dall'interno dello zip, senza estrarlo, non funziona.
Poi fai doppio clic su Quadra.html.

Se resta una pagina bianca o un tool dice «Errore durante il caricamento»:
  - controlla che accanto a Quadra.html ci siano anche gli altri file e le
    cartelle dello zip (vendor, assets, prezzari...): non spostare
    Quadra.html da solo;
  - usa un browser aggiornato; con Safari, se non va, prova Chrome o Edge;
  - non aprirlo da una cartella di rete o di un servizio cloud non ancora
    scaricata sul computer.

Nel browser «Salva» scarica il file del progetto (.quadra) nella cartella
dei download. Mancano la cartella dei modelli dello studio, il lavoro in
più persone e il collegamento ad Archicad: per quelli serve l'app
installata. Dettagli nel LEGGIMI.txt dentro lo zip.


5. Se Quadra si apre ma qualcosa non va
---------------------------------------
Finestra bianca o vuota all'avvio: chiudi Quadra del tutto (su Mac
Cmd+Q, su Windows anche dall'icona vicino all'orologio) e riaprila. Se
continua, riavvia il computer.

Si apre una sola finestra e il doppio clic su un file .quadra non fa
nulla: Quadra è già aperta, magari nascosta o su un'altra scrivania;
cercala nel Dock o nella barra delle applicazioni.

Dopo un'interruzione (crash, mancanza di corrente) Quadra all'avvio
propone di ripristinare il lavoro non salvato: accetta, poi salva.

Un lavoro si apre «in sola lettura» perché risulta in modifica da un
altro computer che invece si è spento: il blocco scade da solo dopo poco,
richiudi e riapri il lavoro. Se era rimasto su questo stesso computer
(Quadra chiusa male), Quadra lo riprende senza chiedere.

Le impostazioni di Quadra stanno nella cartella dati del programma:
  macOS ..... ~/Library/Application Support/Quadra Community
  Windows ... %APPDATA%\Quadra Community
  Linux ..... ~/.config/Quadra Community
Se Quadra non parte più dopo un aggiornamento, chiudila, rinomina quella
cartella (per esempio «Quadra vecchia») e riaprila: riparte con le
impostazioni iniziali. I tuoi lavori (.quadra) e la cartella dei modelli
dello studio non stanno lì e non si toccano.


6. Controllare che il file sia autentico
----------------------------------------
Accanto agli installatori ci sono i file SHA256SUMS-macos.txt,
SHA256SUMS-windows.txt e SHA256SUMS-linux.txt. Nella cartella dei file
scaricati:

    shasum -a 256 -c SHA256SUMS-macos.txt          (macOS)
    sha256sum -c SHA256SUMS-linux.txt              (Linux)
    Get-FileHash ".\Quadra-Community-Setup-<versione>.exe"   (Windows, PowerShell:
                                                    confronta il numero
                                                    con SHA256SUMS-windows.txt)

Con GitHub CLI si verifica anche la provenienza dal repository:

    gh attestation verify <file-scaricato> --repo <proprietario>/<repository>


Se nulla di tutto questo risolve, scrivi allo sviluppatore indicando il
sistema operativo e la sua versione, il file scaricato e il messaggio di
errore esatto (meglio con una foto dello schermo).
