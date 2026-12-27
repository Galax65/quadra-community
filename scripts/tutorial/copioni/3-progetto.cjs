/**
 * Scheda 3 — IL PROGETTO COMPLETO: corrispettivi, quadro economico, cronoprogramma,
 * consegna. Sul computo dimostrativo (PFTE), importato da XPWE.
 */
const fs = require('fs'), path = require('path')
const xpwe = fs.readFileSync(path.join(__dirname, '../../../esempi/Computo-dimostrativo.xpwe'), 'utf8')
const qe = `(LD.querySelector('[onclick*="lvQENuova"]').getAttribute('onclick').match(/'([^']+)'/)[1])`
const euro = (re) => `(()=>{ const r=[...LD.querySelectorAll('.lv-ct-quadro tr')].find(x=>${re}.test(x.textContent)); return Number((r?.lastElementChild?.textContent||'0').replace(/[^0-9,]/g,'').replace(',','.')) })()`
const menuAltro = (re) => `{ B(/Altro/).click(); await w(400); const v=[...LD.querySelectorAll('.ehb-menu__v')].find(b=>${re}.test(b.textContent)); if(!v) throw new Error('menu '+${re}); v.click(); await w(1000) }`

module.exports = {
  id: 'progetto', numero: '3', file: '3-Il-progetto-completo',
  titolo: 'Il progetto completo',
  sottotitolo: 'Attorno al computo: la parcella dei corrispettivi, il quadro economico che la porta fra le somme a disposizione, il cronoprogramma, e la consegna degli elaborati.',
  quando: [
    'Quando il computo di un progetto (PFTE o esecutivo) c\'è, e servono gli altri elaborati economici: quadro economico, calcolo dei corrispettivi, cronoprogramma.',
    'Tutto resta legato al computo: se cambia una voce, cambiano il quadro e il cronoprogramma.',
  ],
  percorso: [
    'La **parcella** (D.M. 17/06/2016, All. I.13): opere dal computo, prestazioni per fase.',
    'Il **quadro economico** dal computo: righe tipiche, spese tecniche dalla parcella, IVA.',
    'Se il finanziamento è fisso, il **totale fisso**: la differenza va negli imprevisti.',
    'Il **cronoprogramma** dalle categorie e dalla manodopera del computo.',
    'La **consegna** del progetto: da lì il computo non cambia più.',
  ],
  prepara: `L.lvDato('oggetto','Riqualificazione del parco «Esempio»'); L.lvDato('comune','Borgo di Prova'); L.lvDato('committente','Comune di Borgo di Prova'); await w(300);
    L.lvNuovoComputo(undefined,{perXpwe:true,fase:'PFTE'}); await w(900); L.__file=new L.File([${JSON.stringify(xpwe)}],'Computo-dimostrativo.xpwe'); await premi(/^Crea$/); await w(2500);`,
  passi: [
    {
      titolo: 'La parcella: opere e prestazioni',
      azione: `await nodo(/Corrispettivi/); await w(700); L.lvCoNuova('progetto'); await w(500); L.lvCoSet('nome','Incarico di progettazione e direzione lavori'); await w(300);
        for(const g of ['pfte','esecutivo','dl']){ L.lvCoTipiche(g); await w(300) } L.lvCoVista('nessuna'); await w(400); LD.querySelector('select[onchange^="lvCoFonte"]').scrollIntoView({block:'center'}); await w(400);`,
      zona: [`LD.querySelector('select[onchange^="lvCoOpera(0,\\'idOpera\\'"]')`, `B(/＋ Variante/)`, `LD.querySelector('select[onchange^="lvCoFonte"]')`],
      segna: [`LD.querySelector('select[onchange^="lvCoFonte"]')`, `B(/^＋ PFTE$/).parentElement`],
      testo: [
        '**Corrispettivi professionali** (barra laterale) → **＋ Parcella nuova…**. Ogni opera ha la sua categoria (E, S, IA, V…) e il suo importo: (1) l\'importo si prende **dal computo**, anche solo da alcune categorie, così resta aggiornato.',
        '(2) **＋ PFTE**, **＋ Esecutivo**, **＋ Direzione lavori**… spuntano le prestazioni tipiche di ogni fase (QbI, QbII, QcI…), da rivedere una per una. Il compenso esce con spese, cassa e IVA.',
      ],
    },
    {
      titolo: 'Il quadro economico dal computo',
      azione: `await nodo(/^Computo PFTE/); await w(300); ${menuAltro('/Quadro economico/')}
        const rid=${qe}; const pid=[...LD.querySelectorAll('select[onchange*="lvQEParcella"] option')].map(o=>o.value).find(Boolean); if(pid){ L.lvQEParcella(rid,pid); await w(400) }
        L.lvQETipiche(rid); await w(400); if(LD.querySelector('[onclick*="lvQEIvaCat"]')){ L.lvQEIvaCat(rid); await w(400) }
        for(let e=LD.querySelector('.lv-ct-quadro');e;e=e.parentElement) e.scrollTop=0; await w(300);`,
      zona: 'lavoro', alto: 560,
      segna: [`B(/IVA per categoria/)`, `LD.querySelector('select[onchange*="lvQEParcella"]')`, `B(/Righe tipiche/)`],
      testo: [
        'Nel computo, **⋯ Altro → Quadro economico…**: la parte A (lavori e sicurezza) viene dal computo. Per la parte B: (1) **＋ IVA per categoria** scrive una riga d\'IVA per ogni categoria, con la sua aliquota; (2) **＋ Spese tecniche da una parcella** porta il compenso calcolato al passo 1.',
        '(3) **＋ Righe tipiche** aggiunge contributi, incentivi, ANAC, accantonamenti, imprevisti: da togliere o correggere. Le righe sono libere: percentuali, importi, riferimenti ad altre righe (B1+B2).',
      ],
    },
    {
      titolo: 'Un totale fisso',
      azione: `const rid=${qe}; const a=${euro('/A\\) Totale lavori/')}, t=${euro('/Totale dell.intervento \\(A \\+ B\\)/')};
        L.lvQEFisso(rid, String(Math.ceil((t+a*0.07)/1000)*1000)); await w(700); LD.querySelector('input[onchange^="lvQEFisso"]').scrollIntoView({block:'center'}); await w(400);`,
      zona: [`LD.querySelector('input[onchange^="lvQEFisso"]').closest('section,.ehb-card,div')`, `B(/Imprevisti e arrotondamenti/)`],
      segna: [`LD.querySelector('input[onchange^="lvQEFisso"]')`],
      testo: [
        'Quando il finanziamento è dato (un contributo, una voce di bilancio), scrivi il **totale fisso**: Quadra mette la differenza in una riga sola, gli **imprevisti e arrotondamenti**, e avvisa se il quadro supera il finanziamento.',
        'Il quadro si stampa da **⎙ Stampa…** in alto, ed entra nel fascicolo del progetto.',
      ],
    },
    {
      titolo: 'Il cronoprogramma',
      azione: `L.lvApri('pagina:cronoprogramma'); await w(800); L.lvCrSet('costoOrario','30'); await w(300); L.lvCrSet('inizio','02/03/2026'); await w(400); for(const [g,p] of [['OPERE STRADALI','32'],['OPERE A VERDE','45'],['ARREDO E ILLUMINAZIONE','28']]){ L.lvCrFase('g:'+g,'incidenza',p); await w(300) }`,
      zona: 'lavoro', alto: 520,
      segna: [`LD.querySelector('input[onchange^="lvCrSet(\\'costoOrario\\'"]')`, `LD.querySelector('input[onchange^="lvCrSet(\\'inizio\\'"]')`],
      testo: [
        '**Cronoprogramma** (barra laterale): le fasi sono le **categorie del computo**; la durata viene da importo × incidenza della manodopera, diviso per (1) il **costo orario** e la squadra. (2) La **data d\'inizio** fissa il calendario, con festività e sabati.',
        'Ogni fase si corregge: durata imposta, «dopo» quale fase, sfasamento, impresa. **⊞** la divide nelle sue sottocategorie.',
      ],
    },
    {
      titolo: 'Le fasi e il diagramma',
      azione: `LD.querySelector('.lv-crono__tab').scrollIntoView({block:'start'}); await w(500);`,
      zona: [`LD.querySelector('.lv-crono__tab')`, `LD.querySelector('.lv-gantt')`],
      alto: 560,
      segna: [`LD.querySelector('input[onchange*="OPERE STRADALI"][onchange*="incidenza"]')`],
      testo: [
        '(1) L\'**incidenza della manodopera** viene dalle voci del prezzario; dove manca la si scrive. Da lì giorni, inizio, fine e uomini-giorno di ogni fase, e sotto il **diagramma di Gantt**.',
        'Più in basso, **→ Riepilogo per il PSC** porta durate e uomini-giorno nel piano di sicurezza (la stima dei costi della sicurezza, la notifica preliminare).',
        'Si stampa da **⎙ Stampa…**, come allegato del progetto.',
      ],
    },
    {
      titolo: 'La consegna del progetto',
      azione: `await nodo(/^Computo PFTE/); await w(600);`,
      zona: 'lavoro', alto: 230,
      segna: [`B(/Consegna il progetto/)`],
      testo: [
        'Quando gli elaborati sono pronti, **✓ Consegna il progetto…** nella barra del computo (o nel menu **⋯ Altro**): il computo si chiude con la data, e da lì si legge e si stampa. Quadro economico e cronoprogramma restano legati a quella revisione.',
        'La fase successiva parte da una **revisione nuova** che copia questa (scheda 1, passo 2: «Parti da»); per l\'appalto, il computo esecutivo consegnato diventa contratto (scheda 4).',
      ],
    },
  ],
  errori: [
    'Scrivere a mano l\'importo delle opere nella parcella: se il computo cambia, la parcella resta indietro. Prendilo dal computo.',
    'Spese tecniche scritte a mano nel quadro, diverse dalla parcella: portale con «＋ Spese tecniche da una parcella».',
    'Correggere a mano gli importi del quadro per far tornare il totale: c\'è il totale fisso, che mette la differenza negli imprevisti.',
    'Durate del cronoprogramma senza la manodopera: con l\'incidenza a zero la fase dura un giorno. Controlla le incidenze del prezzario.',
  ],
  dopo: [
    'Le **stampe** del progetto (computo, elenco prezzi, stima dell\'incidenza della manodopera, quadro, cronoprogramma) sono tutte in **⎙ Stampa…**.',
    'Nell\'edizione completa, **Documenti** compone relazioni, capitolato e PSC con questi numeri (scheda 7).',
    'Il contratto e i SAL: **scheda 4**.',
  ],
}
