import type { Tour } from '../../shared/ui/components/tour'

/** I CINQUE PASSI sull'esempio: quello che serve per cominciare, su un computo vero. Si saltano quando si vuole. */
export const PASSI_ESEMPIO: Tour = {
  id: 'esempio',
  steps: [
    { selector: '#lv-corpo tr.ehb-gr-voce', title: 'La voce', text: 'Codice e descrizione vengono dall’elenco prezzi. Sotto la descrizione trovi categoria e comandi della voce; col tasto destro ci sono tutti gli altri.' },
    { selector: '#lv-corpo tr.ehb-gr-mis', title: 'Le misure', text: 'Si scrivono come in un foglio di calcolo: Invio passa alla casella accanto, le frecce alla riga sotto. SOMMANO fa la quantità e l’importo; in fondo alla pagina c’è il totale.' },
    { selector: '.ehb-barra__g--aggiungi > .ehb-btn', title: 'I prezzi', text: 'Da qui apri a destra il prezzario e l’elenco del lavoro, e con «＋» porti una voce nel computo.' },
    { selector: '#lv-passo', title: 'Il prossimo passo', text: 'Questa riga dice la cosa più utile da fare adesso, guardando lo stato del lavoro. Si può nascondere.' },
    { selector: '.ehb-testata__act', title: 'Controlla, stampa, consegna', text: 'I comandi della pagina stanno sempre qui, nello stesso ordine; quelli rari sono in «⋯ Altro». Per trovarne uno per nome scrivi in «Trova», nella barra a sinistra.' },
  ],
}
