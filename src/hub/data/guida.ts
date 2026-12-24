/** Quadra — sezione «panoramica» della guida unica condivisa. */
import type { GuideSection } from '../../shared/ui/guide'

export const HUB_GUIDE: GuideSection = {
  id: 'hub',
  title: 'Quadra — Panoramica',
  tool: 'hub',
  order: 5,
  updatedAt: '2026-12-07',
  chapters: [
    {
      id: 'cos-e',
      title: 'Cos\'è Quadra',
      bodyHtml: `<p class="ehb-guide__lead">Quadra è il programma per il computo metrico e la contabilità dei lavori, pubblici e privati. Un lavoro intero sta in un solo file <code>.quadra</code> e in <b>Lavoro</b>: prezzi, computo, contratto, SAL, perizie, chiusura, con le loro stampe. Si passa dall'uno all'altro in cima alla barra laterale.</p>
      <p>All'avvio si apre direttamente <b>Lavoro</b>, sulla pagina iniziale: si sceglie da dove parte il lavoro (progetto, direzione dei lavori, lavoro privato, sicurezza, prima i dati) o si riprende un lavoro salvato. L'<b>Amministrazione</b> (utenti, intestazioni dei documenti, modelli di struttura, statistiche) è riservata a chi amministra.</p>
      <p>Tutto resta sul computer: non serve un account né internet.</p>`,
    },
    {
      id: 'progetto',
      title: 'Il progetto (.quadra)',
      bodyHtml: `<p>I comandi del file stanno in alto nella barra laterale (e nel menu File): <b>Nuovo</b> riparte da zero, <b>Apri</b> riprende un file <code>.quadra</code> (anche i vecchi <code>.ehub</code>), <b>Salva</b> scrive tutto il lavoro in un unico file, <b>Con nome</b> sceglie nome e cartella. Un punto su «Salva» e la scritta «Da salvare» dicono che ci sono modifiche; sotto, l'ora dell'ultimo salvataggio e la cartella.</p>
      <p>Mentre ci sono modifiche non salvate, ogni minuto Quadra scrive una <b>copia di recupero</b>: se il programma si chiude male, al riavvio chiede se ripristinarla. Il file vero si scrive in modo sicuro, senza mai lasciarne uno a metà.</p>`,
    },
    {
      id: 'in-piu-persone',
      title: 'Lavorare in più persone',
      bodyHtml: `<p>Con i lavori su una cartella condivisa (NAS, server), chi apre un <code>.quadra</code> lo prende in modifica. Chi lo apre dopo lo vede in <b>sola lettura</b>, aggiornato da sé quando il collega salva, oppure lo prende comunque (l'altro passa in sola lettura).</p>`,
    },
    {
      id: 'tasti',
      title: 'I tasti',
      bodyHtml: `<p><b>F1</b> guida · <b>B</b> barra laterale · <b>T</b> tema chiaro o scuro · <b>⌘K</b> (Ctrl+K su Windows) o <b>/</b> cerca un comando, una pagina o un documento per nome · <b>⌘N</b>, <b>⌘O</b>, <b>⌘S</b> nuovo, apri, salva. <b>Esc</b> chiude prima quello che è aperto (anteprima di stampa, finestra, menu, guida).</p>`,
    },
    {
      id: 'guida',
      title: 'Come funziona questa guida',
      bodyHtml: `<p>Il pulsante <b>Guida</b> nella barra laterale (o <b>F1</b>) apre il manuale completo: le sezioni nell'indice a sinistra, i capitoli chiusi finché non li apri. Il pulsante <b>?</b> nella barra di Lavoro apre direttamente la sezione di Lavoro. Ogni sezione porta la data della sua ultima revisione.</p>`,
    },
    {
      id: 'accesso',
      title: 'Profili',
      bodyHtml: `<p>Con un profilo aziendale il <b>logo dello studio</b> compare nelle intestazioni dei documenti. L'<b>amministratore</b> gestisce utenti e impostazioni dall'<b>Amministrazione</b> (Impostazioni → Centro di controllo).</p>`,
    },
    {
      id: 'backup-dati',
      title: 'Backup dati: cosa NON viaggia col Progetto',
      bodyHtml: `<p>Alcune cose valgono per lo studio, non per un singolo progetto: le <b>voci composte</b> salvate in Libreria con le loro <b>Analisi Prezzi</b>, il <b>vocabolario delle categorie</b> e i <b>modelli di struttura</b> (categorie e WBS). Non stanno nel file <code>.quadra</code>.</p>
      <p>Nell'app desktop le tiene la <b>cartella dello studio</b> (<b>Impostazioni → Il mio studio</b>): su un disco condiviso, scelta uguale su ogni computer, dà a tutti gli stessi dati. Un <b>backup automatico</b> ne fa una copia a parte: scegli un altro disco, e da lì la riprendi.</p>
      <p>Senza cartella condivisa, da <b>Impostazioni → Backup dati</b> le esporti in un file e le importi su un altro PC: importare <b>unisce</b>, non cancella quello che c'è già.</p>
      <p>È diverso da <b>Amministrazione → Configurazione</b>: lì l'amministratore salva gli <b>utenti</b> e le <b>impostazioni del programma</b>, non i dati dello studio. Per spostare tutto su un PC nuovo servono tutti e due, più i file <code>.quadra</code> dei lavori.</p>`,
    },
    {
      id: 'regole-controlli',
      title: 'Regole dei controlli',
      bodyHtml: `<p>Da <b>Impostazioni → Regole dei controlli</b> lo studio sceglie quali controlli accendere e con quali soglie. Vale per tutti i lavori su questo computer, e si porta su un altro col <b>Backup dati</b>. Quello che è spento lo dicono la scheda Controlli e la stampa «Verifica interna del progetto».</p>
      <p>Lì si salva anche la tabella delle <b>lavorazioni collegate</b> (scavo e trasporto, calcestruzzo e casseri…): è un file di testo, si modifica e si ricarica. Se una riga non va, Quadra dice quale e tiene la tabella di prima.</p>`,
    },
    {
      id: 'aspetto',
      title: 'Aspetto',
      bodyHtml: `<p>Da <b>Impostazioni → Aspetto</b> (barra laterale) scegli <b>palette</b> colori (5: ardesia, carbonio, pergamena, notturno, inchiostro), <b>carattere</b> (quello di sistema di default, il più leggibile), <b>densità</b> (normale, o compatta con righe e caratteri più fitti), <b>intensità ombre</b> e <b>animazioni</b> dell'interfaccia, comuni a tutto il programma; la <b>dimensione del testo</b> si regola con continuità da uno <b>slider</b> (A− / A+ per passi fini). Il tema chiaro/scuro si cambia dalla barra laterale o con il tasto <b>T</b>.</p>`,
    },
    {
      id: 'schermi-piccoli',
      title: 'Su schermi piccoli',
      bodyHtml: `<p>L'interfaccia si <b>adatta</b> alle finestre strette: sotto i ~768&nbsp;px la barra laterale si comprime, e si riapre con il suo pulsante (o il tasto <b>B</b>).</p>
      <details><summary>«Nuovo progetto» cancella anche la libreria delle voci o i modelli di struttura?</summary><div>No: sono dati dello studio (capitolo «Backup dati»), non del progetto, e restano anche dopo un «Nuovo progetto».</div></details>`,
    },
  ],
  footNote: '<b>Guida</b> nella barra laterale (o <b>F1</b>) apre questo manuale; <b>?</b> nella barra di Lavoro apre la sola sezione di Lavoro · <b>Crediti</b> e <b>Note legali</b> sono in Impostazioni.',
}
