/**
 * Contratto degli strumenti del server MCP di Quadra: ognuno ha un nome, una
 * descrizione per l'assistente, lo schema JSON dei parametri e una funzione che
 * risponde con un oggetto (il server lo manda come testo JSON). Gli errori
 * «attesi» (file mancante, revisione sbagliata) sono semplici `throw`: il server
 * li restituisce all'assistente come risultato in errore, senza fermarsi.
 */
export interface ConfigMcp {
  /** Cartella dei prezzari impacchettati (`<slug>.json.gz`). */
  prezzari: string
  /** Cartelle dei lavori: se ce ne sono, si leggono solo i file che stanno lì dentro. */
  lavori: string[]
  /** La cartella dati di Quadra (QUADRA_DATI): il lavoro aperto e le proposte. Assente = niente app collegata. */
  dati?: string
  /** La versione di questo server (quella di Quadra con cui è stato fatto). */
  versione?: string
  /** Il nome dell'assistente collegato (dall'initialize): firma le proposte. */
  cliente?: string
}

export interface StrumentoMcp {
  nome: string
  descrizione: string
  /** JSON Schema dell'oggetto dei parametri. */
  schema: { type: 'object'; properties: Record<string, unknown>; required?: string[] }
  run(args: Record<string, unknown>, cfg: ConfigMcp): unknown | Promise<unknown>
  /** Manda qualcosa a Quadra (proposte da rivedere): non è in sola lettura. Non modifica mai il lavoro da sé. */
  propone?: true
}

/** Un percorso pronto (un «prompt» MCP): l'utente lo sceglie da un elenco nel suo assistente. */
export interface PercorsoMcp {
  nome: string
  titolo: string
  descrizione: string
  argomenti: { nome: string; descrizione: string }[]
  /** I passi, una riga per uno. */
  testo: string[]
}
