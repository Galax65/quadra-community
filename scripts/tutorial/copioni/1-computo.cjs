/**
 * Scheda 1 — DAL PREZZARIO AL COMPUTO.
 * Un computo esecutivo da un computo vuoto: prima la struttura, poi le voci dal
 * prezzario con le misure, infine la vista per categorie e la stampa.
 */
const sel = (nome, re) => `{ const s=modale().querySelector('[name="${nome}"]'); const o=[...s.options].find(o=>${re}.test(o.textContent)); if(!o) throw new Error('opzione ${nome} '+${re}); s.value=o.value; s.dispatchEvent(new L.Event('change',{bubbles:true})) }`
// una categoria (o un ramo dentro un'altra), dalla pagina «Categorie e WBS»
const categoria = (padre, nome) => `L.lvStrNuova(${JSON.stringify(JSON.stringify(padre))}); await w(500); campo('nome',${JSON.stringify(nome)}); await premi(/^Aggiungi$/); await w(400);`
const ultimaVoce = `[...LD.querySelectorAll('.ehb-gr tr.ehb-gr-voce button')].map(b=>b.getAttribute('onclick')||'').filter(o=>/^lvModificaVoce/.test(o)).pop().match(/'([^']+)'/)[1]`
// una voce dal prezzario, con le sue misure [descrizione, n, l1, l2, h, segno] e la sua categoria
const voce = (codice, misure, cat) => `
  L.lvPzCerca(${JSON.stringify(codice)}); await w(500); L.lvPzDaPrezzario(0); await w(700);
  { const id=${ultimaVoce};
    ${misure.map(([d, n, l1, l2, h, segno], i) => `${i ? `L.lvMisAggiungi(id,${segno || 1}); await w(250);` : ''}
    L.lvMisSet(id,${i},'descrizione',${JSON.stringify(d)}); ${[['n', segno < 0 ? -n : n], ['l1', l1], ['l2', l2], ['h', h]].filter(([, x]) => x != null).map(([c, x]) => `L.lvMisSet(id,${i},'${c}',${JSON.stringify(String(x))});`).join(' ')} await w(200);`).join('\n')}
    ${cat ? `L.lvModificaVoce(id); await w(600); ${sel('categoria', cat)} await premi(/^Salva$/); await w(400);` : ''}
  }`

module.exports = {
  id: 'computo', numero: '1', file: '1-Dal-prezzario-al-computo',
  titolo: 'Dal prezzario al computo',
  sottotitolo: 'Un computo metrico estimativo nuovo, con le voci prese dal prezzario regionale, le misure, le categorie e la stampa.',
  quando: [
    'Quando il computo nasce in Quadra: un progetto di fattibilità, un esecutivo, un preventivo per un privato.',
    'Se il computo esiste già in un altro programma, si parte invece da «⇩ Importa un computo XPWE…»: il resto della scheda vale uguale.',
  ],
  percorso: [
    'I **dati del lavoro** (oggetto, committente): finiscono in tutte le stampe.',
    'Il **computo vuoto**, nella fase giusta.',
    'La **struttura** prima delle voci: categorie e sottocategorie.',
    'Le **voci dal prezzario**, cercate con parole proprie, con le **misure** riga per riga.',
    'Il controllo **per categorie**, poi la **stampa**.',
  ],
  passi: [
    {
      titolo: 'Un computo nuovo dalla pagina iniziale',
      azione: `await w(500);`,
      zona: [`B(/Solo computo o parcella/).closest('.lv-strada')`],
      segna: [`B(/Solo computo o parcella/)`],
      testo: [
        'Nella pagina iniziale, a «Che cosa devi fare?», premi **Solo computo o parcella…** e scegli **Un computo nuovo**. Il file tiene accesa solo la parte che serve: il resto si aggiunge dopo, con **＋ Aggiungi a questo file…**.',
        'Compila **Dati del lavoro** (nella barra laterale): oggetto, comune e committente entrano nelle intestazioni di tutte le stampe.',
        'In un lavoro già avviato lo stesso comando è nella tab **Progetto**: **＋ Nuovo computo…**.',
      ],
    },
    {
      titolo: 'Fase e punto di partenza',
      azione: `L.lvDato('oggetto','Ristrutturazione della scuola primaria «G. Esempio»'); L.lvDato('comune','Borgo di Prova'); L.lvDato('committente','Comune di Borgo di Prova'); await w(500); L.lvNuovoComputo(); await w(900); ${sel('fase', '/Esecutivo/')}`,
      zona: 'modale',
      segna: [`modale().querySelector('[name="fase"]')`, `modale().querySelector('[name="da"]')`, `B(/^Crea$/)`],
      testo: [
        'Scegli la **fase** (PFTE, Esecutivo…): decide il titolo delle stampe e il posto del computo nel lavoro.',
        '«Parti da» resta **un computo vuoto**. Le altre scelte partono da un computo che c\'è già: di questo lavoro, un XPWE, un altro lavoro Quadra.',
      ],
    },
    {
      titolo: 'Prima la struttura: le categorie',
      azione: `await premi(/^Crea$/); await w(1200); await nodo(/^Categorie e WBS/); await w(400);
        ${categoria([], 'Opere edili')}${categoria(['Opere edili'], 'Demolizioni')}${categoria(['Opere edili'], 'Intonaci')}${categoria(['Opere edili'], 'Pavimenti')}
        ${categoria([], 'Energia')}${categoria(['Energia'], 'Cappotto')}${categoria(['Energia'], 'Serramenti')}
        ${categoria([], 'Sicurezza')}`,
      zona: [`B(/Supercategoria/).closest('section, .ehb-card, .lv-ct-sez, div[class*=card]')`],
      segna: [`B(/Supercategoria/)`],
      testo: [
        'In **Categorie e WBS** (barra laterale) crea le categorie prima delle voci: **＋ Supercategoria**, poi il **＋** di ogni riga per un ramo dentro.',
        'Così ogni voce va subito al suo posto, e il riepilogo per categorie del computo, del quadro economico e del cronoprogramma viene da solo. Una struttura usata spesso si salva come modello.',
      ],
    },
    {
      titolo: 'Il prezzario: cerca con parole tue',
      azione: `await nodo(/^Computo esecutivo/); await w(500); L.lvPzApri('prezzario'); await w(500); await L.lvPzScegli('arc:prezzario-di-prova-2026.xlsx'); await w(800); L.lvPzCerca('intonaco civile'); await w(900);`,
      zona: [`LD.getElementById('lv-prezzi')`],
      alto: 470,
      segna: [`LD.querySelector('#lv-prezzi select')`, `LD.getElementById('lv-pz-q')`, `LD.querySelector('#lv-prezzi .lv-pz-riga button.ehb-icon-btn, #lv-prezzi .lv-pz-riga button[onclick^="lvPzDaPrezzario"]')`],
      testo: [
        'Nel computo premi **≡ Prezzi**: a destra si apre il pannello, scheda **Prezzario**. (1) Scegli il prezzario: i regionali installati o uno tuo, importato da Excel o XML.',
        '(2) Cerca **con parole tue**: la ricerca è per somiglianza, «cordolo in cls» trova anche «cordonata in calcestruzzo»; un codice intero va dritto alla voce.',
        '(3) **＋** (o doppio clic) e la voce entra nel computo. Il prezzo è copiato nell\'**elenco prezzi del lavoro**: se il prezzario cambia, il computo resta com\'era finché non lo aggiorni tu.',
      ],
    },
    {
      titolo: 'Le misure, riga per riga',
      azione: `L.lvPzDaPrezzario(0); await w(900); { const id=${ultimaVoce};
        L.lvMisSet(id,0,'descrizione','Aula 1 — pareti'); L.lvMisSet(id,0,'n','2'); L.lvMisSet(id,0,'l1','7,20'); L.lvMisSet(id,0,'h','3,10'); await w(200);
        L.lvMisAggiungi(id,1); await w(250); L.lvMisSet(id,1,'descrizione','Aula 1 — pareti corte'); L.lvMisSet(id,1,'n','2'); L.lvMisSet(id,1,'l1','6,00'); L.lvMisSet(id,1,'h','3,10'); await w(200);
        L.lvMisAggiungi(id,-1); await w(250); L.lvMisSet(id,2,'descrizione','a dedurre finestre'); L.lvMisSet(id,2,'n','-3'); L.lvMisSet(id,2,'l1','1,80'); L.lvMisSet(id,2,'h','1,50'); await w(300); LD.activeElement?.blur(); await w(300); }`,
      zona: [`LD.querySelector('.ehb-gr')`],
      segna: [`B(/misura$/).parentElement`],
      testo: [
        'Sotto la voce si scrivono le **righe di misura**: descrizione, parti uguali, lunghezza, larghezza, altezza o peso. Le celle vuote non contano; `Invio` passa alla cella dopo.',
        '**＋ misura** aggiunge una riga, **− detrazione** una riga che si sottrae (parti uguali negative: le finestre da un intonaco). Scrivi sempre la descrizione: è quello che rende il computo controllabile.',
      ],
    },
    {
      titolo: 'Ogni voce nella sua categoria',
      azione: `{ const id=${ultimaVoce}; L.lvModificaVoce(id); await w(700); ${sel('categoria', '/Intonaci/')} }`,
      zona: 'modale',
      segna: [`modale().querySelector('[name="categoria"]')`],
      testo: [
        'Il **✎** della voce (o doppio clic sul codice) apre la sua scheda: qui si sceglie la **categoria** (e il nodo WBS) dall\'elenco del passo 3.',
        'Nella stessa finestra si segnano gli **oneri della sicurezza** (non soggetti a ribasso) e le voci **a corpo**.',
      ],
      dopo: `await premi(/^Salva$/); await w(500);`,
    },
    {
      titolo: 'Il controllo: la vista per categorie',
      azione: `
        ${voce('A.01.020', [['Aula 1', 1, '26,40', null, '3,10'], ['Corridoio', 1, '18,50', null, '3,10']], '/Demolizioni/')}
        ${voce('A.01.010', [['Aule 1 e 2', 2, '7,20', '6,00']], '/Demolizioni/')}
        ${voce('G.02.010', [['Aule 1 e 2', 2, '7,20', '6,00'], ['Corridoio', 1, '18,50', '2,20']], '/Pavimenti/')}
        ${voce('K.01.010', [['Aule — pareti e soffitti', 2, '26,40', null, '3,10'], ['soffitti', 2, '7,20', '6,00']], '/Intonaci/')}
        ${voce('F.01.010', [['Prospetto sud', 1, '24,00', null, '7,50'], ['a dedurre finestre', 6, '1,80', null, '1,50', -1]], '/Cappotto/')}
        ${voce('H.01.010', [['Finestre aule', 6, '1,80', null, '1,50']], '/Serramenti/')}
        ${voce('S.01.010', [['Prospetto sud', 1, '26,00', null, '9,00']], '/Sicurezza/')}
        L.lvPzChiudi(); await w(300); L.lvOrdine('categorie'); await w(500); L.lvEspandiTutte(); await w(500); LD.activeElement?.blur(); for(let e=LD.querySelector('.ehb-gr');e;e=e.parentElement) e.scrollTop=0; await w(500);`,
      zona: [`B(/^Categorie$/)`, `LD.querySelector('.ehb-gr')`],
      alto: 520,
      segna: [`B(/^Categorie$/)`],
      testo: [
        'Con le voci inserite, passa da **Manuale** a **Categorie**: il computo si raggruppa per categoria, con i totali di ogni gruppo. È il modo più rapido per vedere se manca qualcosa o se un importo è fuori misura.',
        '**WBS** fa lo stesso con la scomposizione del lavoro; **Solo voci** (qui acceso) nasconde le misure: una voce per riga.',
      ],
    },
    {
      titolo: 'La stampa',
      azione: `L.lvStampa(); await w(900); await premi(/^Continua$/); await attendiAnteprima();`,
      zona: [`LD.querySelector('#ehb-anteprima .ehb-anteprima__pagina')`],
      alto: 330,
      testo: [
        '**⎙ Stampa…** in alto a destra: scegli il documento (computo metrico estimativo, stima sommaria, elenco prezzi, lista delle lavorazioni, incidenza della manodopera…) e premi **Continua**.',
        'L\'anteprima è il documento vero: **Opzioni** regola descrizioni, raggruppamenti, copertina e firme; il PDF o il Word si salvano dalla barra in alto.',
        'Il computo resta **in lavorazione** finché non lo consegni (**✓ Consegna il progetto…**): da lì non cambia più, e si corregge in una revisione nuova.',
      ],
    },
  ],
  errori: [
    'Scrivere direttamente la quantità invece delle righe di misura: il numero torna, ma nessuno (nemmeno tu, fra sei mesi) sa più da dove viene.',
    'Inserire le voci prima di creare le categorie: poi vanno riprese una per una.',
    'Mescolare prezzari di anni diversi senza accorgersene: l\'elenco prezzi del lavoro dice da dove viene ogni articolo.',
    'Correggere un computo già consegnato invece di aprirne una revisione nuova.',
  ],
  dopo: [
    'Il **quadro economico**, i **corrispettivi** e il **cronoprogramma**: scheda 3, «Il progetto completo».',
    'Un computo che arriva da un altro programma, o che deve andarci: scheda 2 (XPWE).',
    'Consegnato il progetto, il computo diventa il **contratto**: scheda 4, «Dal contratto al SAL».',
  ],
}
