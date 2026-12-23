/**
 * Scheda 4 — DAL CONTRATTO AL SAL.
 * Un computo esecutivo (il dimostrativo, importato da XPWE) si consegna, diventa
 * contratto col ribasso, si misura l'eseguito nel SAL n. 1, si emette e si stampa
 * il certificato di pagamento.
 */
const fs = require('fs'), path = require('path')
const xpwe = fs.readFileSync(path.join(__dirname, '../../../esempi/Computo-dimostrativo.xpwe'), 'utf8')
const sel = (nome, re) => `{ const s=modale().querySelector('[name="${nome}"]'); const o=[...s.options].find(o=>${re}.test(o.textContent)); if(!o) throw new Error('opzione ${nome}'); s.value=o.value; s.dispatchEvent(new L.Event('change',{bubbles:true})) }`
const ct = (campo) => `LD.querySelector('[onchange^="lvCt(\\'${campo}\\'"]')`
// gli id delle voci del SAL, nell'ordine della griglia
const voci = `[...LD.querySelectorAll('.ehb-gr button')].map(b=>b.getAttribute('onclick')||'').filter(o=>/^lvToggleMisure\\(/.test(o)).map(o=>o.match(/'([^']+)'/)[1])`
const misura = (k, righe) => righe.map(([d, n, l1, l2, h], i) => `L.lvMisAggiungi(ids[${k}],1); await w(250); L.lvMisSet(ids[${k}],${i},'descrizione',${JSON.stringify(d)}); ${[['n', n], ['l1', l1], ['l2', l2], ['h', h]].filter(([, x]) => x != null).map(([c, x]) => `L.lvMisSet(ids[${k}],${i},'${c}',${JSON.stringify(String(x))});`).join(' ')} await w(200);`).join('\n')

module.exports = {
  id: 'sal', numero: '4', file: '4-Dal-contratto-al-SAL',
  titolo: 'Dal contratto al SAL',
  sottotitolo: 'Il computo esecutivo diventa contratto con il ribasso d\'asta; poi si misura l\'eseguito, si emette lo stato di avanzamento e si stampa il certificato di pagamento.',
  quando: [
    'Nella direzione dei lavori di un appalto a misura: il computo esecutivo c\'è (fatto in Quadra, scheda 1, o importato da un altro programma in XPWE) e il contratto è firmato.',
    'Per un lavoro senza computo (un privato, una manutenzione) c\'è invece «Contabilità senza computo…»: l\'elenco prezzi cresce dal SAL.',
  ],
  percorso: [
    'Il computo esecutivo si **consegna**: da lì è in sola lettura.',
    'I **dati del contratto**: date, giorni utili, ritenute, anticipazione, importo minimo dei SAL.',
    'Il computo **diventa contratto** con il ribasso; il SAL n. 1 si apre da solo.',
    'Si **misura l\'eseguito**, con le righe di misura come nel computo: sono il libretto.',
    'Si **emette** il SAL e si stampano gli atti: libretto, registro, SAL, **certificato di pagamento**.',
  ],
  prepara: `L.lvDato('oggetto','Riqualificazione del parco «Esempio»'); L.lvDato('comune','Borgo di Prova'); L.lvDato('committente','Comune di Borgo di Prova'); L.lvDato('impresa','Costruzioni Fantasia S.r.l.'); L.lvDato('direttoreLavori','Arch. Luca Bianchi'); L.lvDato('cig','A0123456789'); await w(400);
    L.lvNuovoComputo(undefined,{perXpwe:true,fase:'esecutivo'}); await w(900); L.__file=new L.File([${JSON.stringify(xpwe)}],'Computo-dimostrativo.xpwe'); await premi(/^Crea$/); await w(2500);`,
  passi: [
    {
      titolo: 'Il computo esecutivo si consegna',
      azione: `L.lvConsegna(); await w(800);`,
      zona: 'modale',
      segna: [`B(/^Consegna$/)`],
      testo: [
        'Aperto il computo esecutivo, **✓ Consegna il progetto…** lo chiude con la data di consegna degli elaborati: da lì si legge e si stampa, non si modifica più.',
        'È la base del contratto: quello che si consegna è quello che si appalta.',
      ],
    },
    {
      titolo: 'I dati del contratto',
      azione: `await premi(/^Consegna$/); await w(600); if (modale()) await premi(/^Più tardi$/); await w(300); L.lvApriDati(); await w(900); LD.querySelectorAll('.lv-schede-dati .ehb-seg__b')[2].click(); await w(800);
        L.lvCt('numeroContratto','12/2026'); L.lvCt('dataStipula','15/02/2026'); L.lvCt('dataConsegna','02/03/2026'); L.lvCt('giorniUtili','180');
        L.lvCt('ritenutaPct','0,5'); L.lvCt('anticipazionePct','20'); L.lvCt('penalePerMille','1'); L.lvCt('ivaPct','10'); L.lvCt('importoMinimoSal','20000'); await w(800);`,
      zona: [`LD.querySelector('.lv-schede-dati')`, `${ct('importoMinimoSal')}`, `${ct('giorniUtili')}`],
      segna: [`${ct('dataConsegna')}`, `${ct('ritenutaPct')}`],
      testo: [
        'In **Dati del lavoro → Contratto, tempi e pagamenti**: numero e data del contratto, (1) **consegna dei lavori** e giorni utili (da qui il termine di ultimazione e le penali), (2) **ritenuta di garanzia**, anticipazione, IVA, importo minimo di un SAL.',
        'Sono i numeri con cui Quadra calcola il certificato di pagamento: vanno scritti prima del primo SAL.',
      ],
    },
    {
      titolo: 'Il computo diventa contratto',
      azione: `L.lvPromuovi(); await w(800); campo('ribasso','12,50'); campo('data','15/02/2026');`,
      zona: 'modale',
      segna: [`modale().querySelector('[name="offerta"]')`, `modale().querySelector('[name="ribasso"]')`, `B(/Crea il contratto/)`],
      testo: [
        'Nel computo consegnato, **→ Contratto…** nella barra in alto: scegli il computo, (1) il tipo di offerta, (2) il **ribasso d\'asta** (mai sugli oneri della sicurezza), (3) **Crea il contratto**.',
        'Il contratto è una revisione nuova, subito in vigore, e il **SAL n. 1** si apre da solo. Offerta a prezzi unitari: si scrive il prezzo offerto di ogni articolo.',
      ],
    },
    {
      titolo: 'Si misura l\'eseguito',
      azione: `await premi(/Crea il contratto/); await w(1500); const ids=${voci};
        ${misura(0, [['Area giochi, lotto A', null, '24', '5', '0,4'], ['Area giochi, lotto B', null, '18,50', '5', '0,4']])}
        ${misura(1, [['Viale principale, primo tratto', null, '42', '3,5', '0,3']])}
        ${misura(3, [['Viale principale, lato nord', null, '42'], ['Viale principale, lato sud', null, '42']])}
        LD.activeElement?.blur(); await w(300); L.lvMostra('misurate'); await w(700); for(let e=LD.querySelector('.ehb-gr');e;e=e.parentElement) e.scrollTop=0; await w(300);`,
      zona: [`B(/^Misurate$/)`, `LD.querySelector('.ehb-gr')`],
      alto: 470,
      segna: [`B(/misura$/).parentElement`, `B(/^Misurate$/)`],
      testo: [
        'Il SAL ha le voci del contratto, con la quantità di contratto accanto. Si misura **a tutto il SAL**, (1) con le righe di misura come nel computo: descrizione, parti uguali, dimensioni. Le righe sono il **libretto delle misure**.',
        '(2) **Misurate** mostra solo le voci con eseguito; «Tutto il contratto» tutte. Una voce oltre la quantità di contratto si segna in rosso: si contabilizza, ma la quantità si ridetermina solo con una perizia.',
      ],
    },
    {
      titolo: 'L\'emissione',
      azione: `L.lvEmetti(); await w(800);`,
      zona: 'modale',
      segna: [`B(/^Emetti$/)`],
      testo: [
        '**✓ Emetti…** chiude il SAL con la data di emissione: da qui è in sola lettura, e il SAL n. 2 riparte dalle sue misure.',
        'Prima, se serve, **✎ Dati del SAL…** per le detrazioni (lavorazioni non conformi o in contestazione). Un SAL emesso per errore si riapre con **↺ Riapri**, finché non è firmato o pagato.',
      ],
    },
    {
      titolo: 'Gli atti: il certificato di pagamento',
      azione: `await premi(/^Emetti$/); await w(1200); L.lvStampa(); await w(800); ${sel('tipo', '/^Certificato di pagamento/')} await w(300);`,
      zona: 'modale',
      segna: [`modale().querySelector('select[name="tipo"]')`],
      testo: [
        '**⎙ Stampa…** con il SAL aperto: libretto delle misure, registro di contabilità e sommario, stato di avanzamento, **certificato di pagamento**, oppure il **fascicolo unico** con tutti gli atti del SAL in un PDF.',
        'Gli stessi atti escono anche in Excel e la contabilità in XPWE, per chi la deve controllare con un altro programma.',
      ],
    },
    {
      titolo: 'L\'anteprima del certificato',
      azione: `await premi(/^Continua$/); await attendiAnteprima();`,
      zona: [`LD.querySelector('#ehb-anteprima .ehb-anteprima__pagina')`],
      alto: 560,
      testo: [
        'Il certificato fa i conti da sé: lavori a tutto il SAL, ribasso, sicurezza, ritenuta di garanzia, anticipazione da recuperare, certificati precedenti, IVA.',
        'Se un numero non torna, la causa è quasi sempre nei **dati del contratto** (passo 2): si corregge lì e la stampa si rifà.',
      ],
    },
    {
      titolo: 'Il SAL dopo',
      azione: `LD.querySelector('#ehb-anteprima [data-az="chiudi"]')?.click(); await w(600);`,
      zona: [`B(/Stampa/)`, `B(/SAL n\\. 2/)`, `LD.querySelector('.ehb-gr thead')`],
      segna: [`B(/SAL n\\. 2/)`, `B(/SAL finale/)`],
      testo: [
        '(1) **＋ SAL n. 2…** apre il successivo, che riparte dalle misure del precedente: si aggiunge solo il nuovo eseguito.',
        '(2) **⚑ SAL finale…** a lavori ultimati: lo stato finale, poi il conto finale e il certificato di regolare esecuzione.',
      ],
    },
  ],
  errori: [
    'Scrivere solo la quantità nel SAL senza le righe di misura: il libretto resta vuoto, e il registro non ha da dove venire.',
    'Mettere il ribasso anche sugli oneri della sicurezza: in Quadra non succede, ma un computo importato con la sicurezza non segnata la fa ribassare. Controlla nella finestra della voce.',
    'Emettere il SAL prima di aver scritto ritenute e anticipazione nei dati del contratto.',
    'Correggere un SAL già pagato riaprendolo: la correzione va nel SAL successivo.',
  ],
  dopo: [
    'Le **varianti**: scheda 5, «La perizia di variante»; i SAL dopo l\'approvazione ne portano prezzi e quantità.',
    'Il **giornale dei lavori** e gli ordini di servizio sono nella sezione CANTIERE.',
    'La **revisione dei prezzi** (art. 60): nei dati del contratto, con gli indici mensili; il SAL revisionale esce con ogni SAL.',
  ],
}
