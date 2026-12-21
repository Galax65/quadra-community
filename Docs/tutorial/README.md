# Schede tutorial

Brevi guide in PDF, una per operazione, con il **percorso migliore** passo per passo e le foto
dell'app vera (il pulsante da premere segnato in arancione).

| Scheda | Per |
|---|---|
| [1 · Dal prezzario al computo](1-Dal-prezzario-al-computo.pdf) | un computo nuovo: struttura, voci dal prezzario, misure, stampa |
| [2 · Da e verso un altro programma](2-Da-e-verso-un-altro-programma.pdf) | XPWE: un computo che entra, che esce, la contabilità di un lavoro avviato altrove, il confronto |
| [3 · Il progetto completo](3-Il-progetto-completo.pdf) | corrispettivi, quadro economico, totale fisso, cronoprogramma, consegna |
| [4 · Dal contratto al SAL](4-Dal-contratto-al-SAL.pdf) | consegna, contratto con il ribasso, SAL, certificato di pagamento |
| [5 · La perizia di variante](5-La-perizia-di-variante.pdf) | quantità variate, nuovi prezzi, quadro comparativo, approvazione, il SAL dopo |
| [6 · Dal modello BIM al computo](6-Dal-modello-BIM-al-computo.pdf) | IFC o Archicad, «Senza voce», regole, novità della rilettura |
| [9 · L'assistente IA](9-L-assistente-IA.pdf) | collegare l'assistente, le proposte, rivederle e accettarle |

## Rifarle

```bash
npm run tutorial
```

Ricostruisce l'app (`build:web`), la avvia con una cartella dati temporanea e un prezzario di
fantasia, percorre ogni copione e fotografa i passi, poi impagina i PDF. Quando l'interfaccia
cambia basta rilanciarlo.

- I copioni stanno in `scripts/tutorial/copioni/`: per ogni passo il testo, il codice che lo
  prepara nella pagina, che cosa evidenziare (`segna`) e che parte fotografare (`zona`).
- `TUTORIAL_SOLO=bim` rifà solo le schede il cui id contiene «bim»; `TUTORIAL_FOTO=0` rifà solo
  i PDF; `TUTORIAL_PROVA=1` salva in più una foto intera dopo ogni azione in `prova/` (ignorata
  da git), utile per scrivere un copione nuovo.
- La scheda dell'assistente IA collega Claude in una «casa» finta dentro la cartella temporanea
  (la configurazione vera del Mac non si tocca) e fa mandare la proposta dal server MCP vero
  (`mcp/quadra-mcp.cjs`, da `npm run build:mcp`), senza i prezzari installati.
- Solo dati inventati: il prezzario è `scripts/tutorial/prezzario-di-prova.cjs`, i computi e il
  modello vengono da `esempi/`. I prezzari regionali installati non si caricano.
