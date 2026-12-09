import type { Tour } from '../../shared/ui/components/tour'

export const HUB_TOUR: Tour = {
  id: 'home',
  steps: [
    {
      selector: '#brand-mark',
      title: 'Benvenuto in Quadra',
      text: 'È il programma per il computo metrico e la contabilità dei lavori, pubblici e privati: un lavoro intero, dal computo alla chiusura, sta in Lavoro e in un solo file .quadra.',
    },
    {
      selector: '#search-wrap',
      title: 'Cerca uno strumento',
      text: 'Digita per filtrare l’elenco qui sotto, o premi / per metterti subito a fuoco sulla ricerca.',
    },
    {
      selector: '#welcome-cards',
      title: 'Gli strumenti',
      text: 'Lavoro, dal computo alla chiusura, e, per chi amministra, Amministrazione. Clicca una scheda per aprirla: di solito Quadra si apre già su Lavoro.',
    },
    {
      selector: '#side-proj',
      title: 'Progetto Quadra',
      text: 'Salva e apri il lavoro in un file .quadra; "Nuovo" riparte da zero. Mentre lavori, ogni minuto Quadra tiene una copia di recupero.',
    },
    {
      selector: '.side-proj-btn--guide',
      title: 'La Guida resta sempre qui',
      text: 'Da qui (o con F1) apri il manuale completo e rivedi questo tour quando vuoi. In Lavoro, il pulsante ? apre la sua guida.',
    },
  ],
}
