import type { Tour } from '../../shared/ui/components/tour'

export const HUB_TOUR: Tour = {
  id: 'home',
  steps: [
    {
      selector: '#brand-mark',
      title: 'Benvenuto in Quadra',
      text: 'È il programma per il computo metrico e la contabilità dei lavori, pubblici e privati: un lavoro intero, dal computo alla chiusura, sta in un solo file .quadra.',
    },
    {
      selector: '#search-wrap',
      title: 'Trova',
      text: 'Scrivi qui che cosa cerchi: un documento, una pagina, un comando. I risultati escono sotto; ⌘K (Ctrl+K su Windows) apre la finestra, con l\'elenco dalla A alla Z.',
    },
    {
      selector: '#welcome-cards',
      title: 'Il tuo lavoro',
      text: 'Da qui si torna al lavoro e, per chi amministra, all\'Amministrazione. Di solito Quadra si apre già sul lavoro: le tab in alto ne seguono i momenti, dal progetto alla chiusura.',
    },
    {
      selector: '#side-proj',
      title: 'Il file del lavoro',
      text: 'Salva e apri il lavoro in un file .quadra; "Nuovo" riparte da zero. Sotto vedi se c’è qualcosa da salvare e dove sta il file. Mentre lavori, ogni minuto Quadra tiene una copia di recupero.',
    },
    {
      selector: '.side-proj-btn--guide',
      title: 'La Guida resta sempre qui',
      text: 'Da qui (o con F1) apri il manuale completo e rivedi questo tour quando vuoi. In cima a ogni computo, il pulsante ? apre la sua guida.',
    },
  ],
}
