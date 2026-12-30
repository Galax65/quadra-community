/**
 * Scheda 2 — DA E VERSO UN ALTRO PROGRAMMA (XPWE).
 * Un computo fatto con un altro programma entra in Quadra, torna fuori in XPWE, e la
 * contabilità di un lavoro avviato altrove si importa nei SAL, divisa per data.
 */
const fs = require('fs'), path = require('path')
const xpwe = fs.readFileSync(path.join(__dirname, '../../../esempi/Computo-dimostrativo.xpwe'), 'utf8')
const cont = fs.readFileSync(path.join(__dirname, '../../../esempi/Contabilita-dimostrativa.xpwe'), 'utf8')
const sel = (nome, re) => `{ const s=modale().querySelector('[name="${nome}"]'); const o=[...s.options].find(o=>${re}.test(o.textContent)); if(!o) throw new Error('opzione ${nome}'); s.value=o.value; s.dispatchEvent(new L.Event('change',{bubbles:true})) }`

module.exports = {
  id: 'xpwe', numero: '2', file: '2-Da-e-verso-un-altro-programma',
  titolo: 'Da e verso un altro programma',
  sottotitolo: 'Il formato XPWE (quello di PriMus e di molti altri programmi): un computo che entra con misure e categorie, che torna fuori, e la contabilità di un lavoro avviato altrove.',
  quando: [
    'Il computo l\'ha fatto un altro studio, o tu stesso con un altro programma, e lo vuoi continuare, controllare o contabilizzare in Quadra.',
    'Qualcuno deve ricevere il tuo computo nel suo programma; oppure prendi la direzione lavori di un cantiere già avviato, con i SAL tenuti altrove.',
  ],
  percorso: [
    'Il computo **entra da XPWE** in una revisione nuova: voci, misure, categorie, WBS, analisi.',
    'Si **controlla** come un computo nato in Quadra (scheda 1).',
    'Esce di nuovo in **XPWE** (o in Excel) dalla stampa.',
    'Per un lavoro già avviato: computo, contratto, poi la **contabilità XPWE nei SAL**, divisa per data.',
    'Prima di firmare un SAL fatto altrove, il **confronto** con il file dell\'impresa.',
  ],
  prepara: `L.lvDato('direttoreLavori','Arch. Luca Bianchi'); await w(300);`,
  passi: [
    {
      titolo: 'Un computo da XPWE',
      azione: `L.lvNuovoComputo(undefined,{perXpwe:true,fase:'esecutivo'}); await w(900);`,
      zona: 'modale',
      segna: [`modale().querySelector('[name="da"]')`, `B(/^Crea$/)`],
      testo: [
        'Dalla pagina iniziale **Solo computo o parcella…**, poi **Un computo da XPWE** (o quello di contratto, se dirigi i lavori): (1) «Parti da» propone **un computo XPWE o Excel**; (2) con **Crea** si sceglie il file.',
        'Il computo entra in una **revisione nuova**: quello che c\'era resta com\'era. In un computo già aperto lo stesso import è il pulsante **⇩ XPWE / Excel** della barra.',
      ],
    },
    {
      titolo: 'Che cosa arriva',
      azione: `L.__file=new L.File([${JSON.stringify(xpwe)}],'Computo-dimostrativo.xpwe'); await premi(/^Crea$/); await w(2500); L.lvOrdine('categorie'); await w(500); L.lvEspandiTutte(); await w(600); for(let e=LD.querySelector('.ehb-gr');e;e=e.parentElement) e.scrollTop=0;`,
      zona: [`[...LD.querySelectorAll('h1,h2')].find(h=>h.offsetParent)`, `LD.querySelector('.ehb-gr')`],
      alto: 500,
      segna: [`B(/XPWE \\/ Excel/)`],
      testo: [
        'Da XPWE arrivano **voci, righe di misura, categorie** (super, categorie e sotto), **WBS**, le **analisi** dei prezzi e i **dati generali** (oggetto, committente, se il lavoro non li ha già).',
        'Da **Excel** arrivano solo le voci con la quantità, senza le righe di misura: va bene per un preventivo, non per un computo da controllare.',
      ],
    },
    {
      titolo: 'Il ritorno: il computo in XPWE',
      azione: `L.lvStampa(); await w(800); ${sel('tipo', '/^Computo in XPWE/')} await w(300);`,
      zona: 'modale',
      segna: [`modale().querySelector('select[name="tipo"]')`],
      testo: [
        '**⎙ Stampa…** → **Computo in XPWE**: il file si apre in PriMus e negli altri programmi con voci, misure e categorie. Accanto ci sono il **Computo in Excel** e la **lista delle lavorazioni** da compilare (Excel senza prezzi, per le offerte).',
        'Andata e ritorno non perdono niente: è provato a ogni versione sullo stesso computo dimostrativo.',
      ],
      dopo: `await chiudi();`,
    },
    {
      titolo: 'Un lavoro già avviato: la contabilità nei SAL',
      azione: `L.lvConsegna(); await w(700); await premi(/^Chiudi la revisione$/); await w(600); if (modale()) await premi(/^Più tardi$/); await w(300); L.lvPromuovi(); await w(800); campo('ribasso','10'); campo('data','01/04/2026'); modale().querySelector('[name="sal"]').checked=false; await premi(/Crea il contratto/); await w(1500);
        L.lvNuovoSal(); await w(700); campo('data','30/04/2026'); await premi(/Apri il SAL/); await w(1200);
        L.__file=new L.File([${JSON.stringify(cont)}],'Contabilita-impresa.xpwe'); L.lvImportaXpweSal(); await w(1500); ${sel('modo', '/dividere nei SAL/')} await w(300);`,
      zona: 'modale',
      segna: [`modale().querySelector('[name="modo"]')`, `B(/^Avanti$/)`],
      testo: [
        'Per un cantiere avviato con un altro programma: il computo di contratto da XPWE, **→ Contratto…**, poi nel SAL **⇩ XPWE** con il file della contabilità.',
        '(1) Il file è **la contabilità a tutto il SAL** (le misure diventano quelle del SAL) oppure **misure da dividere nei SAL secondo la loro data**; (2) **Avanti**.',
      ],
    },
    {
      titolo: 'Le misure divise nei SAL',
      azione: `await premi(/^Avanti$/); await w(900);`,
      zona: 'modale',
      segna: [`modale().querySelector('[name="giorni"]')`, `B(/^Importa$/)`],
      testo: [
        'Quadra propone i SAL: le date vicine vanno nello stesso, (1) **SAL nuovo dopo** un certo numero di giorni senza misure. Cambiando i giorni la proposta si rifà. Ogni misura va sulla voce del contratto con lo stesso codice e prezzo.',
        '(2) **Importa**. Quello che il contratto non ha (una voce di perizia, una voce a corpo) si elenca e non si importa: niente entra in silenzio.',
      ],
    },
    {
      titolo: 'Il confronto con il file dell\'impresa',
      azione: `await premi(/^Importa$/); await w(1200); if(modale()) { await premi(/Ho capito/); await w(400) }
        await nodo(/^SAL 1/); await w(800); L.__file=new L.File([${JSON.stringify(cont)}],'SAL-impresa.xpwe'); L.lvConfrontaXpwe(); await w(1500);`,
      zona: 'modale', alto: 560,
      testo: [
        'Quando l\'impresa (o un collaboratore) prepara il SAL con il suo programma, **⇄ XPWE** in un SAL emesso lo confronta con quello di Quadra, voce per voce: le differenze di quantità e d\'importo, e le voci che uno ha e l\'altro no.',
        'È il controllo da fare prima di firmare: nessuno dei due file si modifica.',
      ],
    },
  ],
  errori: [
    'Importare da Excel un computo da contabilizzare: senza righe di misura il libretto non ha da dove partire. Chiedi l\'XPWE.',
    'Importare un computo nuovo sopra quello chiuso: l\'import va sempre in una revisione nuova (o in una perizia, dopo il contratto).',
    'Importare due volte le stesse misure nei SAL: se un SAL è già emesso, scrivi «Solo le misure dal» con la data giusta.',
    'Cercare di importare misure di voci che il contratto non ha: prima la perizia con i nuovi prezzi.',
  ],
  dopo: [
    'Il computo importato si lavora come quello della **scheda 1**; il contratto e i SAL come nella **scheda 4**.',
    'Una **perizia** preparata con un altro programma si importa nella perizia aperta (**⇩ XPWE / Excel**): i prezzi di contratto restano, gli articoli nuovi diventano NP (scheda 5).',
  ],
}
