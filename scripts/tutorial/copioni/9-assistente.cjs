/**
 * Scheda 9 — L'ASSISTENTE IA.
 * Si collega Claude (in una «casa» finta: la configurazione vera del Mac non si tocca), poi il
 * server MCP vero manda una proposta di voci, che si rivede e si accetta nel lavoro.
 */
const fs = require('fs'), path = require('path')
const xpwe = fs.readFileSync(path.join(__dirname, '../../../esempi/Computo-dimostrativo.xpwe'), 'utf8')
const collega = `[...document.querySelectorAll('#ia-body button')].find(b=>/^(Collega|Scollega)$/.test(b.textContent.trim())&&b.closest('*')&&/Claude/.test(b.parentElement.parentElement.textContent))`
let mcp = null

module.exports = {
  id: 'assistente', numero: '9', file: '9-L-assistente-IA', casaFinta: true,
  titolo: 'L\'assistente IA',
  sottotitolo: 'Un assistente che usi già (Claude, LM Studio, Cursor…) legge il lavoro aperto e propone voci, misure, dati, atti di cantiere. Niente entra nel lavoro finché non lo accetti tu, in Quadra.',
  quando: [
    'Per i lavori lunghi e ripetitivi: le voci da una tavola o da un sopralluogo, un\'analisi da un preventivo, i dati da una determina, il giornale dagli appunti della settimana, i controlli prima di consegnare.',
    'È facoltativo: Quadra funziona uguale senza. Quello che l\'assistente legge va al servizio IA che usi (salvo i modelli sul computer, come LM Studio).',
  ],
  percorso: [
    '**Impostazioni › Assistente IA › Collega**, una volta sola; poi si riapre l\'assistente.',
    'Si apre il lavoro in Quadra, poi si parla all\'assistente: **prima leggere e controllare**.',
    'Gli si danno le **fonti** (tavole, schede, preventivi, appunti) e si chiede di citarle.',
    'Le proposte si **rivedono in Quadra**, non nella chat: si accetta, si corregge, si scarta.',
    'Si **salva** dopo aver accettato.',
  ],
  prepara: `L.lvDato('oggetto','Riqualificazione del parco «Esempio»'); L.lvDato('comune','Borgo di Prova'); await w(300);
    L.lvNuovoComputo(undefined,{perXpwe:true,fase:'esecutivo'}); await w(900); L.__file=new L.File([${JSON.stringify(xpwe)}],'Computo-dimostrativo.xpwe'); await premi(/^Crea$/); await w(2500);`,
  passi: [
    {
      titolo: 'Collegare l\'assistente',
      azione: `openIa(); await w(1200);`,
      zona: [`document.querySelector('#ia-overlay .cl-box')`],
      segna: [collega],
      testo: [
        'Barra laterale, **Impostazioni › Assistente IA**: l\'elenco degli assistenti che Quadra sa collegare, con il loro stato. (1) **Collega** accanto a quello che usi: Quadra scrive la sua voce nella configurazione dell\'assistente e tiene una copia di com\'era.',
        'Poi **chiudi e riapri l\'assistente**: fra i suoi strumenti compare «quadra». Dopo un aggiornamento di Quadra, se il pannello lo chiede, **Aggiorna**.',
      ],
    },
    {
      titolo: 'Collegato: si comincia leggendo',
      azione: `${collega}.click(); await w(1500);`,
      zona: [`document.querySelector('#ia-overlay .cl-box')`], alto: 300,
      prima: async ({ assistente }) => { mcp = assistente() },
      testo: [
        'Con il lavoro aperto, la prima richiesta all\'assistente è di **leggere e controllare**: «Leggi il lavoro aperto e dimmi che cosa manca». Legge anche quello che non hai ancora salvato; alla prima richiesta gli si concede l\'uso degli strumenti di Quadra.',
        'Poi una richiesta per argomento, con le fonti: «Dalla tavola P.03 e dagli appunti del sopralluogo proponi terreno vegetale e prato dell\'aiuola sud, con i codici dell\'elenco prezzi del lavoro».',
      ],
    },
    {
      titolo: 'La proposta arriva nel lavoro',
      prima: async () => {
        await mcp.chiama('controlla_lavoro', {})
        await mcp.chiama('proponi_voci', {
          titolo: 'Aiuola sud: terreno e prato', fonti: 'Tavola P.03; appunti del sopralluogo del 12/05',
          voci: [
            { id: 'v1', codice: 'D.02.010', misure: [{ descrizione: 'Aiuola sud', l1: 18, l2: 6, h: 0.3 }], nota: 'Spessore 30 cm, come nella tavola P.03' },
            { id: 'v2', descrizione: 'Semina di prato rustico con concimazione', um: 'm²', misure: [{ descrizione: 'Aiuola sud', l1: 18, l2: 6 }], nota: 'L\'elenco prezzi del lavoro non ha la semina: da prezzare' },
          ],
        })
      },
      azione: `closeIa(); L.lvPzChiudi?.(); for(let k=0;k<40&&!LD.querySelector('.lv-pr');k++) await w(250); await w(800); LD.querySelector('.lv-pr').scrollIntoView({block:'start'}); await w(400);`,
      zona: [`LD.querySelector('.lv-pr-area')`],
      segna: [`B(/^✓ Accetta tutto$/)`, `[...LD.querySelectorAll('.lv-pr button')].find(b=>/^✓ Accetta$/.test(b.textContent.trim()))`, `[...LD.querySelectorAll('.lv-pr button')].find(b=>/^✕$/.test(b.textContent.trim()))`],
      testo: [
        'Le proposte arrivano a **pacchetti**, sopra la griglia del computo: il titolo, le fonti, e per ogni voce il codice, da dove viene il prezzo, la nota dell\'assistente e le righe di misura, segnate «da controllare».',
        '(1) **✓ Accetta tutto**, oppure voce per voce (2) **✓ Accetta** e (3) **✕** per scartare. Una lavorazione che il prezzario non ha arriva come **NP da prezzare**, o con la sua analisi «da verificare».',
      ],
    },
    {
      titolo: 'Accettata, è una voce come le altre',
      azione: `const b=[...LD.querySelectorAll('.lv-pr button')].find(b=>/^✓ Accetta$/.test(b.textContent.trim())); b.click(); await w(1200);
        const r=[...LD.querySelectorAll('.ehb-gr input, .ehb-gr td')].filter(e=>e.offsetParent&&/Aiuola sud/.test(e.value||e.textContent)).at(-1).closest('tr'); r.scrollIntoView({block:'center'}); await w(600);`,
      zona: [`[...LD.querySelectorAll('.ehb-gr input, .ehb-gr td')].filter(e=>e.offsetParent&&/Aiuola sud/.test(e.value||e.textContent)).at(-1).closest('tr').previousElementSibling`, `[...LD.querySelectorAll('.ehb-gr input, .ehb-gr td')].filter(e=>e.offsetParent&&/Aiuola sud/.test(e.value||e.textContent)).at(-1).closest('tr').nextElementSibling`],
      segna: [`[...LD.querySelectorAll('.ehb-gr input, .ehb-gr td')].filter(e=>e.offsetParent&&/Aiuola sud/.test(e.value||e.textContent)).at(-1).closest('tr')`],
      testo: [
        '(1) La voce accettata entra nel computo con le sue righe di misura, che si correggono come tutte le altre (scheda 1); la proposta che resta aspetta sopra la griglia finché non la accetti o la scarti, anche dopo aver chiuso il lavoro.',
        'Lo stesso giro vale per i **dati del lavoro**, il **cronoprogramma**, l\'**eseguito del SAL**, gli **atti di cantiere** e i **registri**: ognuno si rivede in testa alla sua pagina.',
      ],
    },
  ],
  errori: [
    'Accettare tutto senza guardare: le righe scritte dall\'assistente sono «da controllare», i prezzi senza fonte «da verificare».',
    'Misurare da una foto: le quantità vengono dalle tavole misurate in Quadra (restano legate al disegno) o da misure che hai preso tu.',
    'Correggere nella chat invece che in Quadra: la proposta si corregge e si accetta qui, dove si vede che cosa cambia.',
    'Dimenticare di salvare dopo aver accettato: le proposte accettate sono nel lavoro aperto, non ancora nel file.',
  ],
  dopo: [
    'La guida completa, con gli strumenti, il metodo e gli esempi di richieste: **Docs/11-Assistente-IA**.',
    '**Scollega** dal pannello toglie solo la voce di Quadra: il resto della configurazione dell\'assistente resta com\'era.',
  ],
}
