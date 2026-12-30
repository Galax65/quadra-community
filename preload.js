// preload.js
// ──────────────────────────────────────────────────────────────────────────
// STEP 7 — hardening: contextIsolation:true. Il renderer (hub) è isolato dal
// contesto Node del preload; espone SOLO un'API minima e sicura via
// contextBridge (`window.ehubNative`). L'hub la usa per scoprire e caricare i
// tool dalla cartella risorse dell'app (dove vivono gli .html + vendor/), al
// posto della File System Access API (che non esiste sotto file://).
// Gira nella sandbox: niente 'fs' né 'path', ogni file lo legge main.js, che
// ascolta solo la pagina di Quadra (sicurezza.js).
// ──────────────────────────────────────────────────────────────────────────
const { contextBridge, ipcRenderer } = require('electron')

const risorse = (nome) => {
  const r = ipcRenderer.sendSync('ehub:risorse', nome === undefined ? {} : { nome: String(nome) })
  if (!r || r.error) throw new Error((r && r.error) || 'risorsa non leggibile')
  return r
}

contextBridge.exposeInMainWorld('ehubNative', {
  /** Nome della cartella risorse (per la UI). */
  folderName() {
    return risorse().cartella
  },
  /** Nomi dei file .html direttamente nella cartella risorse. */
  listHtml() {
    return risorse().html
  },
  /** Il testo di una pagina .html della cartella risorse. */
  readText(name) {
    return risorse(name).testo
  },
  /** «Salva con nome», e il primo «Salva»: finestra di salvataggio nativa. Ritorna { path } | { canceled } | { error }. */
  saveProjectAs(filename, content, da) {
    return ipcRenderer.invoke('ehub:save-project-as', { filename, content, da })
  },
  /** Riscrive il progetto nel suo file, se è ancora quello di `firma`. → { path, firma } | { error, occupato?, cambiato? }. */
  saveProjectTo(absPath, content, firma) {
    return ipcRenderer.invoke('ehub:save-project-to', { path: absPath, content, firma })
  },
  /** Apre un PDF nel visore del sistema (Anteprima su Mac), da cui si stampa. Ritorna { path } | { error }. */
  openPdf(data, filename) {
    return ipcRenderer.invoke('ehub:apri-pdf', { data, filename })
  },
  /** La copia di recupero del lavoro non salvato: azione 'scrivi' | 'leggi' | 'cancella'. */
  recupero(azione, content) {
    return ipcRenderer.invoke('ehub:recupero', { azione, content })
  },
  /**
   * Lo storico dei salvataggi (main.js, storico.js). azione: 'elenco' ({ percorso }) → { versioni:
   * [{ file, ts, riassunto? }], lavori, cartella, scelta, manca }; 'apertura' ({ percorso }): copia il
   * file com'è, prima di aprirlo; 'leggi' ({ file }) → { content }; 'annota' ({ file, riassunto });
   * 'ripristina' ({ percorso, file }) → { path }, un file nuovo; 'scegli-cartella',
   * 'cartella-predefinita', 'apri-cartella'.
   */
  storico(azione, argomenti) {
    return ipcRenderer.invoke('ehub:storico', { azione, ...(argomenti || {}) })
  },
  /**
   * I dati dello studio (main.js, cartella-studio.js). azione: 'stato' → { cartella, scelta, manca, backup };
   * 'prepara' → { id }; 'leggi' ({ parte }) → { dati, firma } | { manca } | { illeggibile }; 'scrivi'
   * ({ parte, dati, firma, daParte? }) → { firma } | { cambiato } | { occupato }; 'da-parte'; 'backup' ({ testo });
   * 'prezzari-mancanti', 'backup-prezzario'; 'leggi-backup' ({ file }); 'scegli-cartella',
   * 'cartella-predefinita', 'scegli-backup', 'backup-predefinito', 'apri-cartella', 'apri-backup'.
   */
  /**
   * La cartella comune dello studio (main.js, cartella-unica.js). azione: 'scegli' → { radice, prova, parti? };
   * 'usa' ({ tieni: ['studio'|'modelli'] }): quella appena scelta; 'prova' → { radice, prova };
   * 'apri'. La cartella dei lavori: 'scegli-lavori' → { ok?, radice, prova }, 'prova-lavori', 'apri-lavori', 'lascia-lavori'.
   */
  cartellaUnica(azione, argomenti) {
    return ipcRenderer.invoke('ehub:cartella-unica', { ...(argomenti || {}), azione })
  },
  /** L'archivio del lavoro in uno zip (ehub:archivio): { percorso, file, no } | { canceled } | { error } */
  archivio: (percorso) => ipcRenderer.invoke('ehub:archivio', { path: percorso }),
  studio(azione, argomenti) {
    return ipcRenderer.invoke('ehub:studio', { ...(argomenti || {}), azione })
  },
  /** «Apri»: la finestra del sistema. Ritorna { path, content, firma } | { canceled } | { error }. */
  apriProgetto() {
    return ipcRenderer.invoke('ehub:apri-progetto')
  },
  /**
   * Il lavoro in più persone (main.js, blocco.js). azione: 'prendi' ({ percorso, chi, forza? })
   * → { ok } | { occupato: { chi, computer, da, battito } }; 'rinnova' ({ firma }) → { ok } | { perso } | { cambiato };
   * 'lascia'; 'stato' → { blocco, mio }; 'osserva' (il file cambia → onProgettoCambiato); 'smetti'.
   */
  blocco(azione, argomenti) {
    return ipcRenderer.invoke('ehub:blocco', { azione, ...(argomenti || {}) })
  },
  /** Il file del lavoro osservato è cambiato su disco (un altro ha salvato). */
  onProgettoCambiato(cb) {
    ipcRenderer.on('ehub:progetto-cambiato', (_e, dati) => { try { cb(dati) } catch (err) { /* il callback non rompe il preload */ } })
  },
  /** Un lavoro recente, dal percorso. Ritorna { path, content } | { error, mancante? }. */
  leggiProgetto(absPath) {
    return ipcRenderer.invoke('ehub:leggi-progetto', { path: absPath })
  },
  /** Il file .quadra con cui si è aperto Quadra (doppio clic), se c'è: { percorso } | null. Una volta sola. */
  async fileDaAprire() {
    const p = await ipcRenderer.invoke('ehub:file-da-aprire')
    return p ? { percorso: p } : null
  },
  /** Un file .quadra aperto col doppio clic mentre Quadra è già aperto. */
  onApriFile(cb) {
    ipcRenderer.on('ehub:apri-file', (_e, dati) => { try { cb(dati) } catch (err) { /* il callback non rompe il preload */ } })
  },
  /** I lavori aperti o salvati di recente: [{ percorso, nome, cartella, modificato }]. */
  recenti() {
    return ipcRenderer.invoke('ehub:recenti')
  },
  /**
   * I lavori dello studio, per cercarci voci e analisi (lavori-studio.js). azione: 'elenco' →
   * [{ percorso, nome, modificato }]; 'leggi' (percorso, fra quelli dell'elenco) → { content } | { error }.
   * Solo lettura: niente finisce fra i recenti.
   */
  lavoriStudio(azione, percorso) {
    return ipcRenderer.invoke('ehub:lavori-studio', { azione, percorso })
  },
  /**
   * La cartella dei modelli dello studio (vedi main.js). azione: 'elenco' →
   * { percorso, file:[{nome,dimensione,modificato}] }; 'leggi' (nome) → { testo } per
   * l'HTML, { base64 } per gli altri; 'apri' (nome), 'apri-cartella', 'scegli-cartella';
   * 'scrivi-testo-tipo' (nome, testo): un testo tipo nuovo, mai sopra uno che c'è.
   */
  modelli(azione, nome, testo) {
    return ipcRenderer.invoke('ehub:modelli', { azione, nome, testo })
  },
  /**
   * I documenti emessi di un lavoro, nella cartella accanto al suo file (vedi
   * main.js). azione: 'pdf' ({ html, intestazione?, piede? }) → { dati } (i byte
   * del PDF); 'scrivi' ({ progetto, cartella, nome, dati }) → { percorso };
   * 'esiste' ({ progetto, cartella }) → { esiste }; 'apri' ({ progetto, cartella? });
   * 'uscita' ({ progetto }) → { percorso, nome, scelta, delLavoro?, divisa?, manca? }, la cartella dei documenti;
   * 'scegli-uscita', 'uscita-accanto' ({ progetto }) e 'rinomina-uscita' ({ progetto, nome }) → { percorso, file } da
   * spostare, e 'applica-uscita' ({ progetto }) lo fa;
   * 'leggi' ({ progetto, cartella, nome }) → { dati }; 'scegli-allegato' ({ progetto }) → { nome }
   * (copiato in «Allegati»; con estensioni e nome, per i sorgenti); 'date-allegati' ({ progetto, file[] }) → { date }; 'apri-allegato' ({ progetto, file }); 'copia-allegato'
   * ({ progetto, file, cartella, nome }): il file di un elaborato fatto altrove in un'emissione;
   * 'allegato-ia' ({ copia }) → { dati }, 'apri-allegato-ia', 'prendi-allegato-ia' ({ progetto, copia }) → { nome },
   * 'togli-allegato-ia' ({ copia } | { pacchetto }): il file di una proposta dell'assistente.
   */
  documenti(azione, argomenti) {
    return ipcRenderer.invoke('ehub:documenti', { azione, ...(argomenti || {}) })
  },
  /**
   * Un comando dell'interfaccia JSON di Archicad aperto (vedi
   * main.js): lettura del modello e scrittura delle proprietà di Quadra. `porta` dice quale Archicad.
   * Ritorna { result, porta } | { error, assente?, scegli?, persa? }; comando 'aperti' → l'elenco di quelli aperti.
   */
  archicad(comando, parametri, porta) {
    return ipcRenderer.invoke('ehub:archicad', { comando, parametri, porta })
  },
  /**
   * L'assistente IA collegato (main.js, ia.js). azione: 'stato' → { attivo, disponibile,
   * clienti, configurazione }; 'collega' / 'scollega' ({ cliente }); 'manuale' ({ si });
   * 'aperto' ({ percorso, nome, lavoro }): la fotografia del lavoro di questa finestra;
   * 'chiudi'; 'in-attesa' → { posto, proposte }; 'prese' ({ id }); 'prezzari' → { copiati },
   * 'prezzario' ({ id, firma, pacchetto }), 'togli-prezzario' ({ id }): la copia di quelli importati.
   */
  ia(azione, argomenti) {
    return ipcRenderer.invoke('ehub:ia', { azione, ...(argomenti || {}) })
  },
  /** Sono arrivate proposte dall'assistente (la cartella ia/proposte è cambiata). */
  onIaProposte(cb) {
    ipcRenderer.on('ehub:ia-proposte', () => { try { cb() } catch (err) { /* il callback non rompe il preload */ } })
  },
  /** Forza la scelta di una nuova cartella di salvataggio progetti. */
  chooseProjectDir() {
    return ipcRenderer.invoke('ehub:choose-project-dir')
  },
})
