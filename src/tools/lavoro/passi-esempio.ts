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

/**
 * DAL COMPUTO AL PRIMO SAL, in sei passi: l'esempio si apre col contratto e il SAL n. 1 già fatti, e il
 * tour passa da una pagina all'altra (`pagina`) senza cambiare niente. Si salta quando si vuole.
 */
export const PASSI_CANTIERE: Tour = {
  id: 'cantiere',
  steps: [
    { pagina: 'computo', selector: '.ehb-testata__tit', title: 'Il computo chiuso', text: 'Finito il computo, «✓ Chiudi la revisione…»: da lì si legge e si stampa, non si modifica più. In questo esempio è già fatto.' },
    { pagina: 'contratto', selector: '.ehb-testata__tit', title: 'Il contratto', text: 'Sul computo chiuso compare «→ Contratto…»: voci e prezzi del computo diventano quelli del contratto, che è subito in vigore.' },
    { pagina: 'contratto', selector: '.ehb-barra__g--strumenti', title: 'Il ribasso', text: 'Con «% Ribasso…» si corregge il ribasso d’asta finché nessun SAL è emesso. Si toglie dai lavori, mai dalla sicurezza.' },
    { pagina: 'sal', selector: '#lv-corpo tr.ehb-gr-voce', title: 'Il primo SAL', text: 'Dal contratto, «＋ SAL n. 1…» apre lo stato di avanzamento. Le voci sono quelle del contratto: si misura quanto è stato eseguito, con le righe del computo.' },
    { pagina: 'sal', selector: '.ehb-piede', title: 'Quanto vale', text: 'In fondo c’è l’importo del SAL, che cambia mentre scrivi le misure.' },
    { pagina: 'sal', selector: '.ehb-testata__act', title: 'Emetti e stampa', text: '«⎙ Stampa…» prepara libretto, registro, SAL e certificato. «✓ Emetti…» chiude il SAL; poi si apre il successivo, che riparte da queste misure.' },
  ],
}
