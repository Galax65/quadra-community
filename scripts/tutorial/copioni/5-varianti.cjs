/**
 * Scheda 5 — LA PERIZIA DI VARIANTE.
 * Dopo il contratto e il SAL n. 1 emesso: una perizia con quantità variate e un
 * nuovo prezzo, il quadro comparativo, l'approvazione e il SAL successivo.
 */
const fs = require('fs'), path = require('path')
const xpwe = fs.readFileSync(path.join(__dirname, '../../../esempi/Computo-dimostrativo.xpwe'), 'utf8')
const sel = (nome, re) => `{ const s=modale().querySelector('[name="${nome}"]'); const o=[...s.options].find(o=>${re}.test(o.textContent)); if(!o) throw new Error('opzione ${nome}'); s.value=o.value; s.dispatchEvent(new L.Event('change',{bubbles:true})) }`
const voci = `[...LD.querySelectorAll('.ehb-gr button')].map(b=>b.getAttribute('onclick')||'').filter(o=>/^lvMisAggiungi\\(.*,1\\)/.test(o)).map(o=>o.match(/'([^']+)'/)[1])`
const misura = (k, righe) => righe.map(([d, n, l1, l2, h]) => `{ const id=ids[${k}]; const i=L.__nMis(id); L.lvMisAggiungi(id,${n && String(n).startsWith('-') ? -1 : 1}); await w(250); L.lvMisSet(id,i,'descrizione',${JSON.stringify(d)}); ${[['n', n], ['l1', l1], ['l2', l2], ['h', h]].filter(([, x]) => x != null).map(([c, x]) => `L.lvMisSet(id,i,'${c}',${JSON.stringify(String(x))});`).join(' ')} await w(200) }`).join('\n')
// quante righe di misura ha già una voce (per scrivere su quella appena aggiunta)
const nMis = `L.__nMis=(id)=>LD.querySelectorAll('[onchange^="lvMisSet(\\''+id+'\\'"][onchange*="descrizione"]').length;`

module.exports = {
  id: 'varianti', numero: '5', file: '5-La-perizia-di-variante',
  titolo: 'La perizia di variante',
  sottotitolo: 'A lavori in corso: quantità che cambiano e lavorazioni nuove, con i nuovi prezzi. La perizia si prepara accanto al contratto, si confronta, si approva; i SAL dopo ne portano prezzi e quantità.',
  quando: [
    'Quando in cantiere le quantità del contratto non bastano o sono troppe, o serve una lavorazione che il contratto non ha (un nuovo prezzo).',
    'Anche per una variante preparata con un altro programma: si importa in XPWE nella perizia aperta, e da lì il percorso è lo stesso.',
  ],
  percorso: [
    'I SAL già fatti si **emettono** prima: la perizia non li tocca.',
    '**＋ Perizia di variante…**: una revisione copiata dal contratto vigente.',
    'Si cambiano le **misure** delle voci e si aggiungono i **nuovi prezzi** (NP).',
    '**Variate** e il **quadro comparativo**: che cosa cambia, voce per voce.',
    '**✓ Approva…**: la perizia diventa il contratto vigente; il SAL dopo ne porta prezzi e quantità.',
  ],
  prepara: `L.lvDato('oggetto','Riqualificazione del parco «Esempio»'); L.lvDato('comune','Borgo di Prova'); L.lvDato('committente','Comune di Borgo di Prova'); L.lvDato('impresa','Costruzioni Fantasia S.r.l.'); await w(300);
    L.lvNuovoComputo(undefined,{perXpwe:true,fase:'esecutivo'}); await w(900); L.__file=new L.File([${JSON.stringify(xpwe)}],'Computo-dimostrativo.xpwe'); await premi(/^Crea$/); await w(2500);
    L.lvConsegna(); await w(700); await premi(/^Consegna$/); await w(600); if (modale()) await premi(/^Più tardi$/); await w(300); L.lvPromuovi(); await w(800); campo('ribasso','10'); campo('data','01/04/2026'); await premi(/Crea il contratto/); await w(1500);
    ${nMis} { const ids=${voci};
    ${misura(0, [['Area giochi', null, '40', '5', '0,4']])}
    ${misura(1, [['Viale principale', null, '42', '3,5', '0,3']])} }
    LD.activeElement?.blur(); await w(300); L.lvEmetti(); await w(800); campo('data','30/04/2026'); await premi(/^Emetti$/); await w(1200);`,
  passi: [
    {
      titolo: 'Una perizia accanto al contratto',
      azione: `L.lvNuovaPerizia(); await w(800); campo('nome','Perizia di variante n. 1'); campo('data','20/05/2026');`,
      zona: 'modale',
      segna: [`B(/Crea la perizia/)`],
      testo: [
        'Barra laterale, CONTABILITÀ → **＋ Perizia di variante…**. La perizia è una **revisione nuova**, copiata dal contratto vigente: il contratto resta com\'è finché la perizia non è approvata, e i SAL già emessi non cambiano.',
        'Numero, data e nome finiscono nelle stampe della perizia.',
      ],
    },
    {
      titolo: 'Le quantità che cambiano',
      azione: `await premi(/Crea la perizia/); await w(1500); ${nMis} const ids=${voci};
        ${misura(0, [['Ampliamento area giochi (ordine di servizio n. 2)', null, '20', '5', '0,4']])}
        ${misura(3, [['Bordure non più necessarie, lato est', '-1', '30']])}
        LD.activeElement?.blur(); await w(300); for(let e=LD.querySelector('.ehb-gr');e;e=e.parentElement) e.scrollTop=0; await w(300);`,
      zona: [`[...LD.querySelectorAll('h1,h2')].find(h=>h.offsetParent)`, `LD.querySelector('.ehb-gr')`],
      alto: 560,
      segna: [`B(/misura$/).parentElement`],
      testo: [
        'La perizia ha le voci del contratto con le loro misure: (1) si aggiungono **righe in più** o **detrazioni**, con la descrizione che dice perché (l\'ordine di servizio, la richiesta della stazione appaltante).',
        'Le misure di contratto restano: la variazione si legge riga per riga, ed è quella che finisce nel quadro comparativo.',
      ],
    },
    {
      titolo: 'Un nuovo prezzo',
      azione: `L.lvVoceLibera(); await w(900); campo('codice','NP.01'); campo('um','m²'); campo('prezzo','38,50'); campo('descrizione','Pavimentazione antitrauma in gomma colata, spessore 4 cm');`,
      zona: 'modale', alto: 560,
      segna: [`modale().querySelector('[name="codice"]')`, `modale().querySelector('[name="ribasso"]')`],
      testo: [
        'Nella perizia **＋ Voce libera** diventa **Nuovo prezzo**: (1) codice NP, unità, prezzo, descrizione; categoria e WBS dall\'elenco del lavoro. Se il prezzo nasce da un\'analisi, si compone prima in **Analisi prezzi** (barra laterale) e si porta da lì.',
        '(2) Il **ribasso d\'asta** sul nuovo prezzo: come da contratto, oppure sì o no voce per voce (con **% Ribasso NP…** per tutti insieme). Salvato, il NP nasce con una riga di misura da scrivere.',
      ],
      dopo: `await premi(/^Salva$/); await w(900); const id=${voci}.at(-1); ${nMis} L.lvMisSet(id,0,'descrizione','Area giochi, sotto le altalene'); L.lvMisSet(id,0,'l1','12'); L.lvMisSet(id,0,'l2','8'); LD.activeElement?.blur(); await w(500);`,
    },
    {
      titolo: 'Solo quello che cambia',
      azione: `L.lvMostra('variate'); await w(800); for(let e=LD.querySelector('.ehb-gr');e;e=e.parentElement) e.scrollTop=0; await w(300);`,
      zona: [`[...LD.querySelectorAll('h1,h2')].find(h=>h.offsetParent)`, `LD.querySelector('.ehb-gr')`],
      alto: 520,
      segna: [`B(/^Variate$/)`],
      testo: [
        '(1) **Variate** mostra solo le voci che la perizia cambia, nuovi prezzi compresi; «Tutto il contratto» le mostra tutte.',
        'È il controllo da fare prima di stampare: una voce che non doveva cambiare si vede subito.',
      ],
    },
    {
      titolo: 'Il quadro comparativo',
      azione: `L.lvStampa(); await w(800); ${sel('tipo', '/^Quadro comparativo/')} await premi(/^Continua$/); await attendiAnteprima();`,
      zona: [`LD.querySelector('#ehb-anteprima .ehb-anteprima__pagina')`],
      alto: 560,
      testo: [
        '**⎙ Stampa… → Quadro comparativo**: contratto e perizia affiancati, voce per voce, con le differenze e il totale; nella stessa lista l\'**Elenco dei nuovi prezzi** e il **computo metrico di perizia**.',
        'Finché la perizia non è approvata le stampe portano la scritta di bozza.',
      ],
      dopo: `LD.querySelector('#ehb-anteprima [data-az="chiudi"]')?.click(); document.querySelector('#ehb-anteprima [data-az="chiudi"]')?.click(); await w(600);`,
    },
    {
      titolo: 'L\'approvazione',
      azione: `L.lvConsegna(); await w(800); campo('data','10/06/2026');`,
      zona: 'modale',
      segna: [`B(/^Approva$/)`],
      testo: [
        '**✓ Approva…** con la data dell\'atto di approvazione. La finestra dice di quanto cambia l\'importo del contratto e avvisa se si superano i limiti delle varianti del Codice (art. 120 del D.Lgs. 36/2023).',
        'Approvata, la perizia è il **contratto vigente**: niente si modifica più, se non riaprendola finché nessun SAL la usa.',
      ],
    },
    {
      titolo: 'Il SAL dopo la perizia',
      azione: `await premi(/^Approva$/); await w(1200); L.lvNuovoSal(); await w(700); campo('data','30/06/2026'); await premi(/Apri il SAL/); await w(1500); L.lvMostra('tutte'); await w(700); for(let e=LD.querySelector('.ehb-gr');e;e=e.parentElement) e.scrollTop=0; await w(300);`,
      zona: [`[...LD.querySelectorAll('h1,h2')].find(h=>h.offsetParent)`, `LD.querySelector('.ehb-gr')`],
      alto: 360,
      testo: [
        'Il **SAL n. 2** porta i prezzi e le quantità della perizia: nell\'intestazione la revisione da cui viene, e fra le voci il nuovo prezzo, da misurare come le altre (scheda 4).',
        'Il SAL n. 1, emesso prima, resta sui prezzi del contratto originario.',
      ],
    },
  ],
  errori: [
    'Aprire la perizia con un SAL ancora in bozza: emettilo prima, o le sue misure restano legate al contratto vecchio.',
    'Correggere le misure del contratto invece di aggiungere righe: la variazione non si legge più nel quadro comparativo.',
    'Un nuovo prezzo con il codice di una voce del contratto: i NP hanno un codice proprio, che l\'elenco dei nuovi prezzi numera.',
    'Dimenticare il ribasso sui NP: controlla con «% Ribasso NP…» prima di approvare.',
  ],
  dopo: [
    'Il **verbale di concordamento dei nuovi prezzi**, l\'**atto di sottomissione** e la relazione di perizia, nell\'edizione completa, si compongono in **Documenti** con questi numeri.',
    'Una seconda perizia parte dal contratto vigente, cioè da questa: stesso percorso.',
    'A lavori finiti: **⚑ SAL finale…**, poi il conto finale e il certificato di regolare esecuzione (scheda 4, ultimo passo).',
  ],
}
