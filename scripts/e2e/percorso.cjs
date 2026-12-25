/**
 * PROVA END-TO-END DI QUADRA — l'app vera (main.js, preload, hub, Lavoro),
 * pilotata come la userebbe una persona: pulsanti, finestre, file.
 *
 * Le fasi, lanciate da scripts/e2e/esegui.mjs; le prime due con la stessa cartella dati:
 *  - E2E_FASE=lavoro   il percorso completo, poi la copia di recupero e un
 *                      «crash» (uscita senza salvare);
 *  - E2E_FASE=ripresa  il riavvio: deve chiedere di ripristinare, e ripristinare.
 *  - E2E_FASE=parti    «Che cosa ti serve in questo file»: un corrispettivo, un computo, un
 *                      documento da soli, poi le altre parti aggiunte allo stesso file.
 * Ogni passo stampa una riga «E2E {json}»: nome, esito, dettagli, tempi.
 */
const { app, powerSaveBlocker, session } = require('electron')
const path = require('path')
const fs = require('fs')

const ROOT = path.resolve(__dirname, '../..')
const FASE = process.env.E2E_FASE || 'lavoro'
const DATI = process.env.E2E_DATI
const GRANDE = process.env.E2E_GRANDE
// le voci del computo di carico: quelle che ha generato esegui.mjs (E2E_VOCI, 2.000 se non si dice)
const NVOCI = Number(process.env.E2E_VOCI) || 2000
if (!DATI) { console.error('E2E_DATI mancante'); process.exit(2) }
app.setPath('userData', DATI)
// anche «Documenti» nella cartella della prova: la cartella dei modelli dello studio va lì, non nel Mac vero
app.setPath('documents', path.join(DATI, 'documenti'))
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')
// una finestra coperta da un'altra macOS la dà per nascosta, e pdf.js non disegna finché non si rivede:
// senza questo l'anteprima di stampa risultava bianca a seconda di che cosa c'era sopra la prova
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')

const attendi = (ms) => new Promise((r) => setTimeout(r, ms))
const esiti = []
// ogni esito va anche in un file della cartella della prova, scritto subito: su Windows lo
// stdout verso una pipe è asincrono e, se la fase va oltre il tempo e viene chiusa, le righe
// in coda andrebbero perse (esegui.mjs legge il file)
// L'edizione community non ha Documenti: i passi che lo usano si saltano (e si dice), gli altri
// restano uguali. Quali sono lo dice il nome del passo.
const CON_DOCUMENTI = fs.existsSync(path.join(ROOT, 'src/tools/documenti'))
const SOLO_DOCUMENTI = /^(Documenti:|modelli dello studio:|emissione:|lavoro in più persone: (in sola lettura|«Completato»|la cartella «In lavorazione»))/
const saltato = (nome) => !CON_DOCUMENTI && SOLO_DOCUMENTI.test(nome)
const riporta = (e) => {
  if (saltato(e.passo)) { console.log('E2E-SALTATO ' + e.passo + ' (senza Documenti)'); return }
  esiti.push(e); console.log('E2E ' + JSON.stringify(e))
  try { fs.appendFileSync(path.join(DATI, `esiti-${FASE}.jsonl`), JSON.stringify(e) + '\n') } catch { /* resta lo stdout */ }
}

// le cartelle che l'app aprirebbe nel Finder: durante la prova no
require('electron').shell.openPath = async () => ''
// il programma vero: registra i suoi IPC e apre la sua finestra
require(path.join(ROOT, 'main.js'))

let principale = null
app.on('browser-window-created', (_e, win) => {
  // solo la finestra del programma: le altre (i PDF delle emissioni, nascoste) fanno da sé
  if (principale) return
  principale = win
  win.hide()
  // se lo schermo del Mac si spegne a metà prova la finestra nascosta può restare senza fotogrammi:
  // pdf.js non finisce le pagine e i ridimensionamenti restano indietro. Finché gira, resta acceso
  powerSaveBlocker.start('prevent-display-sleep')
  // main.js apre «Quadra.html» relativo alla cartella dell'avvio (qui scripts/e2e): si apre quella vera
  setImmediate(async () => {
    await win.loadFile(path.join(ROOT, 'Quadra.html'))
    esegui(win).catch((err) => { riporta({ passo: 'errore', ok: false, dettaglio: String(err && err.stack || err) }); app.exit(1) })
  })
})

/* Il codice che gira nella pagina dell'hub: trova Lavoro, apre i file al posto della
   finestra di sistema, cattura i file salvati. */
const PRE = `
  const w=(ms)=>new Promise(r=>setTimeout(r,ms));
  const f=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.lvOffDaFile);
  if(!f) throw new Error('Lavoro non caricato');
  const D=f.contentDocument, W=f.contentWindow;
  const B=(re,doc)=>[...(doc||D).querySelectorAll('button')].find(b=>re.test(b.textContent.trim()));
  const modale=()=>D.querySelector('.ehb-modal, [role=dialog]');
  const campo=(nome,val)=>{const e=modale().querySelector('[name="'+nome+'"]'); if(!e) throw new Error('campo '+nome); e.value=val; e.dispatchEvent(new W.Event('input',{bubbles:true})); e.dispatchEvent(new W.Event('change',{bubbles:true}))};
  const premi=async(re)=>{const b=B(re); if(!b) throw new Error('pulsante '+re); b.click(); await w(600)};
  if(!W.__e2e){ W.__e2e=true; W.__file=null; W.__salvati=[];
    const click=W.HTMLInputElement.prototype.click;
    W.HTMLInputElement.prototype.click=function(){ if(this.type==='file'){ if(W.__file){const d=new W.DataTransfer(); d.items.add(W.__file); this.files=d.files; W.__file=null; this.dispatchEvent(new W.Event('change',{bubbles:true}))} return } return click.call(this) };
    const cou=W.URL.createObjectURL; W.URL.createObjectURL=(b)=>{ W.__salvati.push(b); return cou(b) };
  }
  const apri=(testo,nome)=>{ W.__file=new W.File([testo],nome) };
  const testo=()=>D.body.innerText;
  // il testo del documento in anteprima: l'HTML del riquadro, o il PDF (con la carta
  // intestata dello studio gli atti si mostrano già come PDF, disegnato su canvas)
  const testoAnteprima=async()=>{
    let a=null;
    for(let k=0;k<120;k++){ a=D.getElementById('ehb-anteprima'); if(a&&a.dataset.tipo&&(a.dataset.tipo!=='pdf'||a.querySelector('.ehb-anteprima__pagina'))) break; await w(150) }
    if(!a||!a.dataset.tipo) return '';
    if(a.dataset.tipo!=='pdf'){ const fr=a.querySelector('iframe'); let t='';
      for(let k=0;k<40&&!t;k++){ t=fr&&fr.contentDocument&&fr.contentDocument.body?fr.contentDocument.body.innerText:''; if(!t) await w(100) }
      return t }
    const lib=W.pdfjsLib; if(!lib) return '(pdf.js assente)';
    const leggi=async()=>{
      const doc=await lib.getDocument({data:new Uint8Array(await (await W.fetch(a.dataset.url)).arrayBuffer())}).promise; let t='';
      for(let n=1;n<=doc.numPages;n++){ const c=await (await doc.getPage(n)).getTextContent(); t+=c.items.map(x=>x.str).join(' ')+' ' }
      void doc.destroy(); return t };
    // mai più di 20 secondi: un PDF che non si legge fa fallire il passo, non la prova
    return Promise.race([leggi().catch((e)=>'(PDF non letto: '+(e&&e.message||e)+')'), w(20000).then(()=>'(PDF non letto in 20 s)')]) };
`

async function esegui(win) {
  session.defaultSession.on('will-download', (_e, item) => item.setSavePath(path.join(DATI, 'scaricati', item.getFilename())))
  // si aspetta Lavoro (al primo avvio con una cartella dati nuova ci mette un po')
  for (let i = 0; i < 60; i++) { if (await win.webContents.executeJavaScript("!![...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.lvOffDaFile)")) break; await attendi(250) }
  await attendi(1000)
  const js = (code) => win.webContents.executeJavaScript(`(async()=>{${PRE}\n${code}})()`)
  // E2E_FOTO=cartella: le immagini delle schermate, da guardare (il giro di tutte le pagine è più avanti)
  const FOTO = process.env.E2E_FOTO
  // la foto non ferma la prova: su Windows, a finestra nascosta e appena aperta, capturePage può non tornare mai
  const foto = async (nome) => {
    if (!FOTO) return
    // a finestra nascosta il primo scatto può dare il quadro di prima: si ridisegna, e vale il secondo
    const scatto = () => Promise.race([win.capturePage(), attendi(10000).then(() => null)])
    win.webContents.invalidate(); if (await scatto()) await attendi(400)
    const img = await scatto()
    if (!img) { console.log(`E2E-FOTO ${nome}: saltata (nessuna immagine in 10 s)`); return }
    fs.mkdirSync(FOTO, { recursive: true }); fs.writeFileSync(path.join(FOTO, nome + '.png'), img.toPNG())
  }
  await foto('00-inizio')
  const passo = async (nome, code) => {
    if (saltato(nome)) { console.log('E2E-SALTATO ' + nome + ' (senza Documenti)'); return }
    const t0 = Date.now()
    try {
      // un passo bloccato fallisce da solo dopo 3 minuti: gli altri passi continuano
      let t = null
      const r = await Promise.race([js(code), new Promise((_, no) => { t = setTimeout(() => no(new Error('bloccato: oltre 3 minuti')), 180000) })])
        .finally(() => clearTimeout(t))
      riporta({ passo: nome, ok: !!(r && r.ok), ms: Date.now() - t0, dettaglio: r && r.dettaglio })
    } catch (err) { riporta({ passo: nome, ok: false, ms: Date.now() - t0, dettaglio: String(err && err.message || err) }) }
  }
  if (FASE === 'ripresa') return ripresa(win, passo)
  if (FASE === 'parti') return parti(win, passo, foto)

  const computo = fs.readFileSync(path.join(ROOT, 'esempi/Computo-dimostrativo.xpwe'), 'utf8')

  await passo('import di un computo XPWE', `
    await premi(/Nuovo computo/); await premi(/^Crea$/);
    apri(${JSON.stringify(computo)}, 'Computo-dimostrativo.xpwe'); W.lvImportaXpwe(); await w(1500);
    const voci=D.querySelectorAll('.ehb-gr tr.ehb-gr-voce').length;
    return { ok: voci===10 && testo().includes('54.326,42'), dettaglio: voci+' voci, totale '+(testo().match(/€\\s?[\\d.]+,\\d\\d/)||[''])[0] }`)

  await passo('controlli: indicatore, pannello, nota, riapri', `
    const aspetta=async f=>{ for(let i=0;i<40&&!f();i++) await w(150); return !!f() };
    const ind=()=>(D.getElementById('lv-rv-ind')||{}).innerText||'';
    const prima=!!D.getElementById('lv-prezzi');
    if(!await aspetta(()=>/da correggere|da guardare|promemoria|niente da segnalare/.test(ind()))) return { ok:false, dettaglio:'indicatore: '+ind() };
    const testoInd=ind().replace(/\\s+/g,' ').trim();
    D.querySelector('#lv-rv-ind button').click(); await w(400);
    const righe=()=>D.querySelectorAll('#lv-revisore .lv-rv-riga').length, n=righe(), alPosto=!D.getElementById('lv-prezzi');
    const pr=t=>[...D.querySelectorAll('#lv-revisore .lv-rv-riga button')].find(b=>t.test(b.textContent));
    const vb=pr(/Va bene così/); if(!vb) return { ok:false, dettaglio:n+' righe, nessuna da chiudere con una nota' };
    // si segue l'avviso scelto, non il numero di righe: quelle sul prezzario arrivano qualche secondo dopo
    const suo=vb.closest('.lv-rv-riga').querySelector('.lv-rv-t').textContent, c_e=()=>[...D.querySelectorAll('#lv-revisore .lv-rv-riga .lv-rv-t')].some(x=>x.textContent===suo);
    vb.click(); await w(400); campo('nota','prova'); await premi(/Chiudi l.avviso/); const chiuso=await aspetta(()=>!c_e());
    W.lvRvLivello('chiusi'); await w(200); const r=pr(/^Riapri$/); if(r) r.click(); await w(300); W.lvRvLivello('tutti'); const riaperto=await aspetta(c_e);
    W.lvRvAlterna(); await w(300);
    const torna=!!D.getElementById('lv-prezzi')===prima && !D.getElementById('lv-revisore');
    return { ok: n>0 && alPosto && chiuso && riaperto && torna && testo().includes('54.326,42'), dettaglio: testoInd+' · '+n+' righe · nota '+(chiuso?'ok':'NO')+' · riapri '+(riaperto?'ok':'NO')+' · prezzi '+(torna?'come prima':'NON TORNATI') }`)

  await passo('preventivi: lista da compilare, due preventivi, confronto', `
    W.__salvati.length=0; await W.lvListaDaCompilare(); await w(400);
    const X=W.XLSX; const wb0=X.read(await W.__salvati.pop().arrayBuffer(),{type:'array'});
    const g=X.utils.sheet_to_json(wb0.Sheets[wb0.SheetNames[0]],{header:1,defval:''});
    const righe=g.filter(r=>typeof r[0]==='number').length;
    const mk=(k,nome)=>g.map((r,i)=>{ if(i===3) return ['Impresa offerente:',nome]; if(typeof r[0]==='number'){const x=[...r]; x[5]=10+r[0]*k; return x} return r });
    const file=(aoa,n)=>{const wb=X.utils.book_new(); X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet(aoa),'P'); return new W.File([X.write(wb,{type:'array',bookType:'xlsx'})],n)};
    B(/Altro/).click(); await w(300); [...D.querySelectorAll('.ehb-menu__v')].find(b=>/Offerte/.test(b.textContent)).click(); await w(500);
    const revId=[...D.querySelectorAll('button')].map(b=>b.getAttribute('onclick')||'').find(o=>/lvOffDaFile/.test(o)).match(/'([^']+)'/)[1];
    W.__rev=revId;
    for (const [k,n] of [[3,'Impresa Uno'],[2,'Impresa Due']]) { W.__file=file(mk(k,n),n+'.xlsx'); const p=W.lvOffDaFile(revId); await w(800); await premi(/Aggiungi l.offerta/); await p; await w(300) }
    const cfr=D.querySelectorAll('.lv-off-cfr tbody tr').length; const min=D.querySelectorAll('.lv-off-cfr .lv-off-min').length;
    const grad=[...D.querySelectorAll('.lv-off-cfr tfoot tr')].pop().textContent;
    return { ok: righe===9 && cfr===9 && min>=9 && /1ª/.test(grad), dettaglio: righe+' righe nella lista, '+cfr+' voci a confronto, '+min+' prezzi minimi evidenziati' }`)

  await passo('struttura: nuova supercategoria, categoria, spostamento', `
    W.lvApri(W.__rev); await w(400);
    B(/Altro/).click(); await w(300); [...D.querySelectorAll('.ehb-menu__v')].find(b=>/Struttura/.test(b.textContent)).click(); await w(500);
    const riga=(n)=>[...D.querySelectorAll('.lv-str tr')].find(tr=>tr.querySelector('input')&&tr.querySelector('input').value===n);
    await premi(/Supercategoria/); campo('nome','ZZ Prova'); await premi(/^Aggiungi$/);
    riga('ZZ Prova').querySelector('button[title="Un ramo dentro"]').click(); await w(500); campo('nome','Pitture'); await premi(/^Aggiungi$/);
    riga('ZZ Prova').querySelector('button[title="Su"]').click(); await w(400);
    const radici=[...D.querySelectorAll('.lv-str tr.lv-str-l0 input')].map(i=>i.value);
    const ok = !!riga('Pitture') && radici[radici.length-2]==='ZZ Prova';
    return { ok, dettaglio: radici.join(' / ') }`)

  await passo('struttura: la voce n. 1 nel ramo in fondo resta in fondo', `
    W.lvApri(W.__rev); await w(400);
    const id=[...D.querySelectorAll('button')].map(b=>b.getAttribute('onclick')||'').find(o=>/lvModificaVoce/.test(o)).match(/'([^']+)'/)[1];
    W.lvModificaVoce(id); await w(500); campo('categoria','ZZ Prova · Pitture'); await premi(/^Salva$/);
    await premi(/^Categorie$/);
    // «ZZ Prova» è stata spostata sopra SICUREZZA: la voce n. 1 sta lì, penultimo gruppo, non al suo posto d'origine
    const voci=[...D.querySelectorAll('.ehb-gr tr.ehb-gr-voce')].map(r=>r.textContent);
    const pos=voci.findIndex(t=>/D\\.01\\.010/.test(t));
    return { ok: pos===voci.length-2 && /S\\.01/.test(voci[voci.length-1]), dettaglio: 'la voce D.01.010 è la n. '+(pos+1)+' di '+voci.length }`)

  await passo('viste per categorie: i rami si chiudono e si riaprono', `
    const vociAperte=D.querySelectorAll('.ehb-gr tr.ehb-gr-voce').length;
    W.lvGruppiTutti(false); await w(300);
    const chiuse=D.querySelectorAll('.ehb-gr tr.ehb-gr-voce').length, rami=D.querySelectorAll('.ehb-gr tr.ehb-gr-gruppo').length;
    // si riapre a mano il primo ramo: i rami sotto restano chiusi (Chiudi i rami chiude ogni livello), poi si scende fino alle voci
    const primo=D.querySelector('.ehb-gr tr.ehb-gr-gruppo [onclick^="lvGruppo"]'); primo&&primo.click(); await w(300);
    const ramiDopo=D.querySelectorAll('.ehb-gr tr.ehb-gr-gruppo').length, vociDopo=D.querySelectorAll('.ehb-gr tr.ehb-gr-voce').length;
    const sottoChiusi=vociDopo===0 ? ramiDopo>rami : true;
    let unoAperto=vociDopo;
    for (let i=0; i<6 && !unoAperto; i++) {
      // il primo ramo chiuso dopo quello aperto: è il suo figlio
      const b=D.querySelector('.ehb-gr tr.ehb-gr-gruppo [onclick^="lvGruppo"][aria-expanded="false"]'); if(!b) break; b.click(); await w(250);
      unoAperto=D.querySelectorAll('.ehb-gr tr.ehb-gr-voce').length;
    }
    W.lvGruppiTutti(true); await w(300);
    const riaperte=D.querySelectorAll('.ehb-gr tr.ehb-gr-voce').length;
    return { ok: vociAperte>0 && chiuse===0 && rami>0 && sottoChiusi && unoAperto>0 && unoAperto<vociAperte && riaperte===vociAperte, dettaglio: vociAperte+' voci → chiusi '+rami+' rami → aperto il primo: '+ramiDopo+' rami, '+vociDopo+' voci → scendendo '+unoAperto+' voci → '+riaperte }`)

  await passo('larghezze a misura: colonna del codice ed elenco prezzi', `
    const trascina=async(m,dx)=>{ const r=m.getBoundingClientRect(); const x=r.left+r.width/2, y=r.top+r.height/2;
      const o={bubbles:true,pointerId:1,isPrimary:true,pointerType:'mouse',clientY:y};
      m.dispatchEvent(new W.PointerEvent('pointerdown',{...o,button:0,clientX:x}));
      D.dispatchEvent(new W.PointerEvent('pointermove',{...o,clientX:x+dx}));
      D.dispatchEvent(new W.PointerEvent('pointerup',{...o,clientX:x+dx})); await w(150) };
    const th=D.querySelector('.ehb-gr th.ehb-gr-h--codice'); const w0=th.getBoundingClientRect().width;
    await trascina(th.querySelector('[data-ridimensiona]'),60);
    const w1=D.querySelector('.ehb-gr th.ehb-gr-h--codice').getBoundingClientRect().width;
    W.lvPzAlterna(); await w(300);
    const pz=D.getElementById('lv-prezzi'); const p0=pz.getBoundingClientRect().width;
    await trascina(pz.querySelector('[data-ridimensiona]'),-80);
    const p1=D.getElementById('lv-prezzi').getBoundingClientRect().width;
    // si ricorda: un ridisegno non la perde
    W.lvCerca(''); await w(200);
    const w2=D.querySelector('.ehb-gr th.ehb-gr-h--codice').getBoundingClientRect().width;
    // doppio clic: si torna alla larghezza di partenza
    D.querySelector('.ehb-gr th.ehb-gr-h--codice [data-ridimensiona]').dispatchEvent(new W.MouseEvent('dblclick',{bubbles:true})); await w(150);
    // a pannello chiuso, come all'inizio: con i prezzi aperti la larghezza predefinita è più stretta (c'è meno posto)
    W.lvPzAlterna(); await w(200);
    const w3=D.querySelector('.ehb-gr th.ehb-gr-h--codice').getBoundingClientRect().width;
    return { ok: Math.abs(w1-w0-60)<3 && Math.abs(p1-p0-80)<3 && Math.abs(w2-w1)<1 && Math.abs(w3-w0)<1, dettaglio: 'codice '+Math.round(w0)+'→'+Math.round(w1)+' px (resta '+Math.round(w2)+', doppio clic '+Math.round(w3)+'); prezzi '+Math.round(p0)+'→'+Math.round(p1)+' px' }`)

  // E2E_FOTO=cartella: un'immagine della schermata (vista per categorie, un ramo aperto, elenco prezzi aperto), da guardare
  if (process.env.E2E_FOTO) {
    await js(`W.lvGruppiTutti(false); await w(200); const b=D.querySelector('.ehb-gr tr.ehb-gr-gruppo [onclick^="lvGruppo"]'); b&&b.click(); await w(200); W.lvPzAlterna(); await w(500);`)
    fs.writeFileSync(path.join(process.env.E2E_FOTO, 'categorie-e-prezzi.png'), (await win.capturePage()).toPNG())
    await js(`W.lvPzAlterna(); W.lvGruppiTutti(true); await w(200);`)
  }

  await passo('intestazioni delle colonne sempre visibili', `
    const body=D.getElementById('lv-body'); body.scrollTop=500; await w(300);
    const th=D.querySelector('.ehb-gr thead th'); const barra=D.querySelector('.ehb-barra');
    const d=Math.abs(th.getBoundingClientRect().top-body.getBoundingClientRect().top);
    return { ok: d<1.5 && barra.parentElement.classList.contains('lv-page'), dettaglio: 'scarto '+d.toFixed(1)+' px' }`)

  // tante proposte dell'assistente schiacciavano il computo a una riga: ora scorrono in un'area loro
  await passo('tante proposte: il computo sotto si legge e scorre, e decidendone una si resta lì', `
    const voci=Array.from({length:30},(_,i)=>({id:'v'+i,descrizione:'Lavorazione di prova n. '+(i+1),um:'m²',misure:[{descrizione:'riga',l1:2,l2:3}],...(i%3===0?{categoria:'Opere di prova'}:i%3===1?{categoria:'Opere di prova',sicurezza:true}:{})}));
    // una modifica a una voce che c'è già: la proposta ne dice il numero, quello della griglia
    const riga=[...D.querySelectorAll('.ehb-gr tr.ehb-gr-voce')][2], numero=riga.querySelector('.lv-n').textContent.trim();
    const modifiche=[{id:'m1',voce:riga.dataset.voce||riga.closest('[data-voce]').dataset.voce,quantita:7}];
    W.postMessage({type:'hub:richiesta',da:'ia',richiesta:{cosa:'proposte',pacchetto:{id:'e2e-tante',da:'Claude',titolo:'Tante proposte',voci,modifiche}}},'*');
    for(let k=0;k<40&&!D.getElementById('lv-pr-area');k++) await w(150);
    const area=()=>D.getElementById('lv-pr-area'), corpo=()=>D.getElementById('lv-body');
    // dove va ogni voce: categoria nuova, sicurezza, categoria non indicata
    const posti=[...area().querySelectorAll('.lv-pr__riga .lv-pr__posto')].slice(0,3).map(x=>x.textContent);
    const conPosto=/Opere di prova \\(nuova\\)/.test(posti[0]) && /oneri della sicurezza/.test(posti[1]) && /categoria e WBS non indicate/.test(posti[2]);
    const H=W.innerHeight, ha=area().offsetHeight, hc=corpo().clientHeight, scorre=area().scrollHeight>ha+100;
    const pagina=D.scrollingElement.scrollHeight-H;
    const conNumero=D.querySelector('.lv-pr__modifica .lv-pr__descr').textContent.trim().startsWith('n. '+numero+' · ');
    corpo().scrollTop=120; const computo=corpo().scrollTop;
    // il bordo trascinato scrive l'altezza nello style: resta dopo il ridisegno, come lo scorrimento
    area().style.height='200px'; area().scrollTop=300; await w(100);
    const testa=Math.abs(area().querySelector('.lv-pr__testa').getBoundingClientRect().top-area().getBoundingClientRect().top);
    const prima=D.querySelectorAll('.lv-pr__riga').length;
    [...area().querySelectorAll('button')].filter(b=>b.title.startsWith('Scarta la proposta'))[5].click(); await w(600);
    const dopo=D.querySelectorAll('.lv-pr__riga').length, st=area().scrollTop, alt=area().offsetHeight;
    return { ok: conPosto && conNumero && scorre && ha<=H*0.43 && hc>=H*0.2 && pagina<=1 && computo>0 && testa<2 && dopo===prima-1 && Math.abs(st-300)<2 && alt===200,
      dettaglio: posti.join(' | ')+' — voce n. '+numero+(conNumero?'':' SENZA numero')+', finestra '+H+', proposte '+ha+', computo '+hc+' px; pagina oltre '+pagina+', computo scorso '+computo+', testa '+testa.toFixed(1)+', righe '+prima+'→'+dopo+', scorrimento '+st+', altezza '+alt }`)
  await foto('proposte-tante')
  // finestra bassa (schermi piccoli, Windows con le scritte ingrandite): il computo tiene la sua parte,
  // sia con l'altezza di partenza sia col riquadro delle proposte trascinato al massimo
  const misura = win.getSize()
  const basse = []
  for (const altezza of [900, 768, 700, 640]) {
    win.setSize(1280, altezza); await attendi(400)
    basse.push(await js(`
      const a=D.getElementById('lv-pr-area'), c=D.getElementById('lv-body'), H=W.innerHeight, r=[];
      for(const h of ['', '2000px']){ a.style.height=h; await w(120); r.push({ H, proposte:a.offsetHeight, computo:c.clientHeight, oltre:D.scrollingElement.scrollHeight-H }) }
      a.style.height=''; return r`))
  }
  win.setSize(...misura); await attendi(400)
  const misure = basse.flat()
  riporta({ passo: 'tante proposte: anche in una finestra bassa il computo tiene la sua parte',
    ok: misure.length === 8 && misure.every((m) => m.computo >= m.H * 0.2 && m.proposte >= 48 && m.oltre <= 1),
    dettaglio: misure.map((m) => `${m.H}: proposte ${m.proposte}, computo ${m.computo}`).join(' | ') })
  await js(`W.lvPrScarta('e2e-tante'); await w(300);`)

  // «Aggiorna prezzi…»: si guarda il confronto e si annulla (che cosa scrive lo dicono i test di voci-gruppo)
  // il «prezzario nuovo» è lo stesso computo in XPWE, con le sole descrizioni estese ritoccate
  const prezzario27 = computo.replace(/<\/DesEstesa>/g, ' Testo del 2027.</DesEstesa>')
  await passo('aggiorna prezzi: la descrizione estesa cambiata si vede nel confronto', `
    const d=new W.DataTransfer(); d.items.add(new W.File([${JSON.stringify(prezzario27)}],'nuovo-e2e.xpwe'));
    const inp=D.createElement('input'); inp.type='file'; inp.files=d.files;
    await W.lvFilePrezzario(inp); await w(300); W.lvPzChiudi&&W.lvPzChiudi(); await w(300);
    const confronta=async(conDescr)=>{ const fatto=W.lvPrezziDaPrezzario('arc:nuovo-e2e.xpwe'); await w(500);
      const c=modale().querySelector('[name=descrizioni]'); c.checked=conDescr; c.dispatchEvent(new W.Event('change',{bubbles:true})); await premi(/^Confronta$/); await w(500);
      const t=modale().textContent.replace(/\\s+/g,' '), estese=modale().querySelectorAll('td details').length; if(!conDescr){ await premi(/^(Annulla|Chiudi)$/); await fatto } return { t, estese } };
    const senza=await confronta(false), con=await confronta(true);
    return { ok: senza.estese===0 && /cambia solo la descrizione/.test(senza.t) && con.estese>5 && /cambia la descrizione estesa/.test(con.t),
      dettaglio: con.estese+' articoli col testo nuovo; senza la spunta: '+senza.t.slice(0,220) }`)
  await foto('aggiorna-prezzi')
  await js(`await premi(/^Annulla$/);
    await new Promise((res)=>{ const rq=indexedDB.open('quadra-prezzari',1); rq.onsuccess=()=>{ const db=rq.result, t=db.transaction('prezzari','readwrite'); t.objectStore('prezzari').delete('nuovo-e2e.xpwe'); t.oncomplete=()=>{ db.close(); res() } } });`)

  await passo('anteprima di stampa del computo (pdf.js)', `
    await premi(/Stampa/); await premi(/^Continua$/);
    // pdf.js disegna le pagine con i suoi tempi: si ricontrolla finché la prima è disegnata (al massimo 15 s)
    let pag=[], scuri=0;
    for(let k=0;k<60 && scuri<=100;k++){ await w(250); pag=[...D.querySelectorAll('.ehb-anteprima__pagina')]; scuri=0; if(pag[0]&&pag[0].width){const c=pag[0].getContext('2d').getImageData(0,0,pag[0].width,pag[0].height).data; for(let i=0;i<c.length;i+=16) if(c[i]<128) scuri++} }
    const nota=D.querySelector('#ehb-anteprima small').textContent;
    D.querySelector('#ehb-anteprima [data-az="chiudi"]').click(); await w(300);
    return { ok: pag.length>0 && scuri>100, dettaglio: pag.length+' pagine disegnate ('+nota+') · '+scuri+' pixel scuri, '+(pag[0]?pag[0].width+'x'+pag[0].height:'') }`)

  await passo('XPWE: esporto e reimporto, stessi importi', `
    W.__salvati.length=0;
    await premi(/Stampa/); const sel=modale().querySelector('select[name="tipo"]'); sel.value='computo-xpwe'; sel.dispatchEvent(new W.Event('change',{bubbles:true})); await premi(/^Continua$/); await w(800);
    const xp=await W.__salvati.pop().text();
    W.lvNuovoComputo(); await w(500); campo('da',''); await premi(/^Crea$/);
    apri(xp,'giro.xpwe'); W.lvImportaXpwe(); await w(1500);
    const voci=D.querySelectorAll('.ehb-gr tr.ehb-gr-voce').length;
    return { ok: voci===10 && testo().includes('54.326,42'), dettaglio: voci+' voci reimportate' }`)

  if (GRANDE && fs.existsSync(GRANDE)) {
    const grande = fs.readFileSync(GRANDE, 'utf8')
    await passo(`carico: computo da ${NVOCI.toLocaleString('it-IT')} voci, import e schermata`, `
      W.lvNuovoComputo(); await w(500); campo('da',''); await premi(/^Crea$/);
      const t0=performance.now(); apri(${JSON.stringify(grande)},'grande.xpwe'); W.lvImportaXpwe();
      for(let i=0;i<120 && D.querySelectorAll('.ehb-gr tr.ehb-gr-voce').length<${NVOCI};i++) await w(250);
      const tImport=Math.round(performance.now()-t0);
      const t1=performance.now(); await premi(/^Categorie$/); const tVista=Math.round(performance.now()-t1-600);
      const voci=D.querySelectorAll('.ehb-gr tr.ehb-gr-voce').length;
      return { ok: voci===${NVOCI} && tImport<20000, dettaglio: voci+' voci; import e schermata '+tImport+' ms; vista per categorie '+tVista+' ms' }`)
    await passo(`carico: stampa del computo da ${NVOCI.toLocaleString('it-IT')} voci`, `
      const t0=performance.now(); await premi(/Stampa/); await premi(/^Continua$/);
      for(let i=0;i<240 && !D.querySelector('.ehb-anteprima__pagina');i++) await w(250);
      const t=Math.round(performance.now()-t0); const nota=(D.querySelector('#ehb-anteprima small')||{}).textContent||'';
      const pagine=D.querySelectorAll('.ehb-anteprima__pagina').length;
      D.querySelector('#ehb-anteprima [data-az="chiudi"]')?.click(); await w(300);
      return { ok: pagine>50 && t<60000, dettaglio: pagine+' pagine in '+t+' ms ('+nota+')' }`)
  }

  // il quadro economico dalla barra laterale, sotto COMPUTO: la voce si accende e dice il totale
  await passo('quadro economico dalla barra laterale', `
    const voce=()=>[...document.querySelectorAll('.lv-sez[data-sez="computo"] .lv-nodo')].find(n=>/Quadro economico/.test(n.textContent||''));
    if(!voce()) return { ok:false, dettaglio:'la voce non c\\'è' };
    window.__e2ePrima=W.lvStato().corrente; voce().click(); await w(600);
    const titolo=(D.querySelector('.ehb-testata')||{}).textContent||'';
    const nota=(voce().querySelector('.rev-nota')||{}).textContent||'';
    const accesa=voce().classList.contains('is-attivo');
    return { ok: /Quadro economico — rev/.test(titolo) && accesa && nota.startsWith('€') && titolo.includes(nota), dettaglio: nota+(accesa?'':', NON accesa') }`)
  await foto('qe')
  await js('W.lvApri(window.__e2ePrima); await w(400);') // i passi dopo ripartono dal computo

  // il cronoprogramma dal computo: le fasi dalle categorie, le durate dalla manodopera, il Gantt, la stampa
  await passo('cronoprogramma e riepilogo PSC: fasi dal computo, durate, Gantt, sezioni 12 e 13, stampe', `
    const prima=W.lvStato().corrente;
    W.lvApri('pagina:cronoprogramma'); await w(500);
    // la voce nella sidebar dell'hub, sotto COMPUTO
    const nodo=/Cronoprogramma/.test(document.body.textContent||'');
    W.lvCrSet('costoOrario','30'); await w(300); W.lvCrSet('inizio','02/03/2026'); await w(300);
    const righe=D.querySelectorAll('.lv-crono__tab tbody tr').length;
    // il computo di prova non ha la % di manodopera: la pagina lo dice, e si scrive a mano
    const avvisi=D.querySelectorAll('.lv-crono__avviso').length;
    for(let i=0;i<righe;i++){ const inp=D.querySelectorAll('.lv-crono__tab tbody tr')[i].querySelector('td:nth-child(5) input'); inp.value='30'; inp.dispatchEvent(new W.Event('change',{bubbles:true})); await w(150) }
    const barre=D.querySelectorAll('.lv-gantt__barra').length;
    W.lvCrNuova(); await w(300);
    const dopo=D.querySelectorAll('.lv-crono__tab tbody tr').length;
    const fine=(D.querySelector('.lv-crono__riep')||{}).textContent||'';
    W.lvCrStampa(); const t=await testoAnteprima();
    D.querySelector('#ehb-anteprima [data-az="chiudi"]')?.click(); await w(300);
    // il riepilogo per il PSC: sezioni 12 e 13, dal computo e dal cronoprogramma
    W.lvApri('pagina:psc'); await w(500);
    const psc=D.body.textContent||'';
    const pscOk=/Sezione 12/.test(psc) && /Sezione 13/.test(psc) && /tre stime/.test(psc);
    W.lvPscStampa(); const t2=await testoAnteprima();
    D.querySelector('#ehb-anteprima [data-az="chiudi"]')?.click(); await w(300);
    const pscStampa=/Sezione 13/.test(t2);
    W.lvApri(prima); await w(400);
    const ok=pscOk && pscStampa && !!nodo && righe>0 && avvisi>0 && barre>0 && dopo===righe+1 && /Fine presunta\\s*\\d\\d\\/\\d\\d\\/\\d{4}/.test(fine) && /Notifica preliminare/.test(t) && /Cronoprogramma/.test(t);
    return { ok, dettaglio: (nodo?'':'NIENTE VOCE NELLA SIDEBAR · ')+righe+' fasi ('+avvisi+' senza manodopera nel computo), '+barre+' barre nel Gantt · '+dopo+' righe dopo «＋ Fase» · stampa '+(/Notifica preliminare/.test(t)?'col riepilogo':'senza riepilogo')+' · PSC '+(pscOk?'pagina':'NIENTE PAGINA')+'/'+(pscStampa?'stampa':'NIENTE STAMPA')+' · '+((fine.match(/Fine presunta\\s*[^G]*/)||[''])[0].trim()) }`)

  await passo('contratto e SAL: consegna, contratto al 10%, misure, emissione, certificato', `
    W.lvConsegna(); await w(500); await premi(/^Consegna$/); await w(400); const dopo=[...D.querySelectorAll('.ehb-modal button')].find(b=>/^Più tardi$/.test(b.textContent.trim())); if(dopo){ dopo.click(); await w(300) }
    W.lvPromuovi(); await w(500); campo('ribasso','10'); await premi(/Crea il contratto/); await w(800);
    const inp=[...D.querySelectorAll('.ehb-gr td.ehb-gr-c--scrive input')][0];
    if(!inp) return { ok:false, dettaglio:'nessun campo da misurare nel SAL' };
    inp.focus(); inp.value='10'; inp.dispatchEvent(new W.Event('input',{bubbles:true})); inp.dispatchEvent(new W.Event('change',{bubbles:true})); inp.blur(); await w(700);
    W.lvEmetti(); await w(600); await premi(/^Emetti$/); await w(800);
    await premi(/Stampa/); const sel=modale().querySelector('select[name="tipo"]'); sel.value='certificato'; sel.dispatchEvent(new W.Event('change',{bubbles:true})); await premi(/^Continua$/);
    const t=await testoAnteprima();
    D.querySelector('#ehb-anteprima [data-az="chiudi"]')?.click();
    return { ok: /Certificato di Pagamento/i.test(t) && /CERTIFICA/.test(t), dettaglio: (t.match(/la rata di[^\\n]*/)||['certificato senza importo'])[0].slice(0,80) }`)

  await passo('SAL oltre il contratto, confronto fra revisioni, verifica interna', `
    const aspetta=async f=>{ for(let i=0;i<60&&!f();i++) await w(150); return !!f() };
    const stato=()=>W.lvStato().lavoro, prima=JSON.stringify(stato()), da=W.lvStato().corrente;
    const contr=stato().revisioni.find(r=>r.tipo==='contratto');
    // si guarda e basta: il lavoro alla fine è lo stesso
    W.lvApri(contr.id); await w(400); const conf=W.lvConfrontaRevisioni(); await w(500);
    if(D.querySelector('.ehb-modal select[name=con]')) await premi(/^Confronta$/);
    const cfr=await aspetta(()=>/Voci cambiate|voci sono uguali|voci cambiate|voce cambiata/i.test((modale()||{}).innerText||''));
    await premi(/^Annulla$/); await conf;
    W.lvApri('pagina:controlli'); await w(500);
    const b=D.querySelector('[onclick="lvVerificaStampa()"]'); if(!b) return { ok:false, dettaglio:'manca il comando nella scheda Controlli' };
    b.click(); const t=await testoAnteprima();
    D.querySelector('#ehb-anteprima [data-az="chiudi"]')?.click(); await w(200);
    if(da) W.lvApri(da); await w(300);
    const dice=/controllo interno/i.test(t)&&/non la sostituisce/i.test(t.replace(/\\s+/g,' ')), uguale=JSON.stringify(stato())===prima;
    return { ok: cfr&&dice&&uguale, dettaglio:'confronto '+(cfr?'ok':'NO')+' · verifica '+(dice?'ok':'NO: '+t.slice(0,80))+' · lavoro '+(uguale?'uguale':'CAMBIATO') }`)

  // Documenti, lo strumento accanto: legge il lavoro che Lavoro condivide, gli chiede le
  // modifiche (le parti tornano scritte solo se Lavoro le ha applicate) e prepara i verbali
  await passo('Documenti: il lavoro condiviso, una modifica chiesta a Lavoro, consegna, schema di contratto, capitolato e sopralluogo del CSE in Word', `
    W.lvCt('dataConsegna','02/03/2026'); W.lvCt('giorniUtili','90'); await w(300);
    W.lvDocumenti(); let fd=null;
    for(let i=0;i<40&&!fd;i++){ await w(250); fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcDoc) }
    if(!fd) return { ok:false, dettaglio:'Documenti non si apre' };
    const DW=fd.contentWindow, DD=fd.contentDocument; await w(800);
    const cou=DW.URL.createObjectURL; const salvati=[]; DW.URL.createObjectURL=(b)=>{ salvati.push(b); return cou(b) };
    // il Word di un documento esce dall'anteprima, dal menu «Esporta» (l'anteprima è l'unico ingresso)
    const inWord=async(genera,istanza)=>{
      await DW.dcDoc(genera,istanza); let es=null;
      for(let k=0;k<60&&!es;k++){ await w(150); es=DD.querySelector('#ehb-anteprima [data-az="esporta"]') }
      if(!es) return;
      es.click(); await w(150);
      const voce=[...DD.querySelectorAll('#ehb-menu .ehb-menu__v')].find(x=>/^Word/.test(x.textContent));
      if(voce) voce.click();
      // un documento con spazi da completare chiede conferma: si esporta lo stesso
      for(let k=0;k<10;k++){ await w(100); const si=[...DD.querySelectorAll('.ehb-modal button, [role=dialog] button')].find(b=>/lo stesso/.test(b.textContent)); if(si){ si.click(); break } }
      // il Word si salva da sé: si aspetta che ci sia, poi si chiude l'anteprima
      const n=salvati.length; for(let k=0;k<40&&!salvati.slice(n).some(x=>/word|officedocument/.test(x.type||''));k++) await w(150);
      const ch=DD.querySelector('#ehb-anteprima [data-az="chiudi"]'); if(ch) ch.click(); await w(200);
      const ws=salvati.filter(x=>/word|officedocument/.test(x.type||'')); salvati.length=0; salvati.push(...ws) };
    // una modifica chiesta a Lavoro; poi i dati del lavoro, una pagina sola in Lavoro, dalla voce fissa della sidebar
    DW.dcCt('rappresentante','Anna Prova'); await w(900);
    const voce=document.querySelector('#dati-lavoro .dati-lavoro'); if(voce) voce.click(); await w(900);
    const oggetto=(D.querySelector('input[data-k="dato:oggetto"]')||{}).value||'';
    const rapp=(D.querySelector('input[data-k="ct:rappresentante"]')||{}).value||'';
    const schede=D.querySelectorAll('.lv-schede-dati .ehb-seg__b').length;
    W.lvDocumenti('fase:esecuzione'); await w(900);
    const elenco=DD.body.innerText;
    await inWord('verbale','v-consegna'); await w(1000);
    const b=salvati.pop();
    // un elaborato che Documenti scrive da sé: lo schema di contratto, in Word
    await inWord('schema-contratto','esecutivo.schema-contratto'); await w(1000);
    const sc=salvati.pop();
    // il capitolato: dal modello guidato della cartella dei modelli (scelta multipla); esce in Word
    DW.dcApri('doc:esecutivo.capitolato'); await w(800);
    // le opere stradali, dalla pagina del capitolato guidato: accendono le loro sezioni (i conglomerati bituminosi
    // nel capitolato guidato; nella biblioteca, che vince quando c'è, le norme della strada, sempre accese con le opere stradali)
    DW.dcCapOpera('stradali',true); await w(600);
    const comp=DD.body.textContent;
    await inWord('capitolato','esecutivo.capitolato'); await w(1500);
    const ca=salvati.pop();
    // il testo dei Word (sulla carta intestata dello studio, compressi: la dimensione non dice niente)
    const testoW=async(bl)=>{ if(!bl) return ''; const z=await DW.JSZip.loadAsync(await bl.arrayBuffer()); return (await z.file('word/document.xml').async('string')).replace(/<[^>]+>/g,' ') };
    const suCarta=async(bl)=>{ if(!bl) return false; const z=await DW.JSZip.loadAsync(await bl.arrayBuffer()); return !!z.file('word/header1.xml') };
    const caT=await testoW(ca);
    const capOk=/scelta multipla/i.test(comp) && /Le opere del capitolato/i.test(comp) && /conglomerati bituminosi|classificazione della strada/i.test(caT) && caT.length>15000;
    // gli atti del coordinatore: la fase della sicurezza, e un verbale di sopralluogo in Word
    W.lvDocumenti('fase:sicurezza'); await w(900);
    const sic=DD.body.innerText;
    await inWord('cse-sopralluogo','sicurezza.sopralluogo'); await w(1000);
    const so=salvati.pop();
    const sicOk=/sopralluogo/i.test(sic) && /POS/.test(sic) && /sopralluogo/i.test(await testoW(so));
    const bT=await testoW(b), scT=await testoW(sc), carta=await suCarta(sc);
    DW.dcVaiALavoro(); await w(600);
    const ok=!!voce && schede===4 && !!oggetto && rapp==='Anna Prova' && /verbal/i.test(elenco) && /consegna/i.test(bT) && /contratto/i.test(scT) && scT.length>3000 && capOk && sicOk && carta;
    const ko=Object.entries({ voce:!!voce, schede:schede===4, oggetto:!!oggetto, rappresentante:rapp==='Anna Prova', elenco:/verbal/i.test(elenco), consegna:/consegna/i.test(bT), contratto:/contratto/i.test(scT) && scT.length>3000, 'capitolato, pagina':/scelta multipla/i.test(comp) && /Le opere del capitolato/i.test(comp), 'capitolato, strade':/conglomerati bituminosi|classificazione della strada/i.test(caT), 'capitolato, lunghezza':caT.length>15000, sicurezza:sicOk, carta }).filter(x=>!x[1]).map(x=>x[0]);
    return { ok, dettaglio: (ko.length?'NON torna: '+ko.join(', ')+' · ':'')+'oggetto «'+oggetto.slice(0,30)+'» · rappresentante «'+rapp+'» · consegna '+(b ? Math.round(b.size/1024)+' kB' : 'mancante')+' · schema di contratto '+(sc ? Math.round(sc.size/1024)+' kB' : 'mancante')+' · capitolato '+(ca ? Math.round(ca.size/1024)+' kB' : 'mancante')+' in Word · sopralluogo CSE '+(so ? Math.round(so.size/1024)+' kB' : 'mancante')+(carta?' · su carta intestata':' · NON su carta intestata')+(capOk?'':' · capitolato incompleto ('+caT.length+' caratteri; guidato '+/scelta multipla/i.test(comp)+', stradali nella pagina '+/opere stradali/i.test(comp)+', opere nella pagina '+/Le opere del capitolato/i.test(comp)+', stradali nel Word '+/conglomerati bituminosi|classificazione della strada/i.test(caT)+')') }`)

  // NESSUNA CASELLA FUORI POSTO: tutte le pagine di Lavoro e di Documenti, dalla sidebar,
  // alla larghezza normale e a quella minima della finestra. Una casella (input, select,
  // textarea) non deve uscire dal riquadro che la contiene né dallo schermo.
  const SBORDA = `
    const sborda=(doc,win,pagina)=>{ const out=[]; const W=doc.documentElement.clientWidth;
      for(const el of doc.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]),select,textarea')){
        const r=el.getBoundingClientRect(); if(!r.width||!r.height) continue;
        let p=el.parentElement, scorre=false;
        while(p&&p!==doc.body){ const cs=win.getComputedStyle(p);
          if(cs.overflowX==='auto'||cs.overflowX==='scroll'){ if(p.scrollWidth>p.clientWidth+1) scorre=true; break }
          if(parseFloat(cs.borderRightWidth)>0&&cs.display!=='inline') break; p=p.parentElement }
        if(scorre) continue;
        const box=p&&p!==doc.body?p.getBoundingClientRect():{left:0,right:W};
        const fuori=Math.max(r.right-Math.min(box.right,W), box.left-r.left);
        if(fuori>1.5) out.push(pagina+' · '+(el.name||el.getAttribute('data-k')||el.placeholder||el.tagName.toLowerCase()).slice(0,40)+' +'+Math.round(fuori)+'px');
      } return out };
    const nodi=()=>[...document.querySelectorAll('.lv-nodo')];
    const giro=async(app,frameDi)=>{ const errori=[]; let pagine=0;
      launchApp(app); await w(1200);
      const fr=frameDi(); if(!fr) return { errori:['non si apre '+app], pagine };
      const n=nodi().length;
      for(let i=0;i<n;i++){ const el=nodi()[i]; if(!el) break; const nome=el.querySelector('.rev-name')?.textContent.trim()||('nodo '+i);
        el.click(); await w(450); pagine++;
        errori.push(...sborda(fr.contentDocument, fr.contentWindow, app+' › '+nome)) }
      return { errori, pagine } };
    const lav=()=>[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.lvOffDaFile);
    const doc=()=>[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcModello);
    const tutte=async()=>{ const errori=[]; let pagine=0;
      // i dati del lavoro: le tre schede
      launchApp('lavoro'); await w(800);
      const dati=document.querySelector('.dati-lavoro'); if(dati){ dati.click(); await w(700);
        const L=lav(); const schede=L.contentDocument.querySelectorAll('.lv-schede-dati .ehb-seg__b');
        for(let k=0;k<schede.length;k++){ L.contentDocument.querySelectorAll('.lv-schede-dati .ehb-seg__b')[k].click(); await w(500); pagine++;
          errori.push(...sborda(L.contentDocument, L.contentWindow, 'dati del lavoro › scheda '+(k+1))) } }
      for(const [app,f] of [['lavoro',lav]${CON_DOCUMENTI ? ",['documenti',doc]" : ''}]){ const g=await giro(app,f); errori.push(...g.errori); pagine+=g.pagine }
      launchApp('lavoro'); await w(600);
      return { errori, pagine } };
  `
  for (const [larghezza, altezza] of [[1440, 900], [1024, 700]]) {
    win.setSize(larghezza, altezza); await attendi(600)
    await passo(`nessuna casella esce dal suo riquadro, a ${larghezza} px`, `${SBORDA}
      const r=await tutte();
      return { ok: r.pagine>${CON_DOCUMENTI ? 20 : 10} && !r.errori.length, dettaglio: r.pagine+' pagine'+(r.errori.length ? ' · '+r.errori.length+' fuori posto: '+[...new Set(r.errori)].slice(0,12).join(' | ') : ', tutte a posto') }`)
  }
  win.setSize(1440, 900); await attendi(300)
  // E2E_FOTO: ogni pagina di Lavoro e di Documenti dalla sidebar, a 1440 × 900, e le schede dei dati del lavoro
  if (FOTO) {
    const nomeFile = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50).toLowerCase()
    const schede = await win.webContents.executeJavaScript(`(async()=>{ launchApp('lavoro'); await new Promise(r=>setTimeout(r,800)); const d=document.querySelector('.dati-lavoro'); if(!d) return 0; d.click(); await new Promise(r=>setTimeout(r,700)); const L=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.lvOffDaFile); return L.contentDocument.querySelectorAll('.lv-schede-dati .ehb-seg__b').length })()`)
    for (let k = 0; k < schede; k++) {
      await win.webContents.executeJavaScript(`(async()=>{ const L=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.lvOffDaFile); L.contentDocument.querySelectorAll('.lv-schede-dati .ehb-seg__b')[${k}].click(); await new Promise(r=>setTimeout(r,600)) })()`)
      await foto(`dati-${k + 1}`)
    }
    for (const app of CON_DOCUMENTI ? ['lavoro', 'documenti'] : ['lavoro']) {
      const n = await win.webContents.executeJavaScript(`(async()=>{ launchApp('${app}'); await new Promise(r=>setTimeout(r,1200)); return document.querySelectorAll('.lv-nodo').length })()`)
      for (let i = 0; i < n; i++) {
        const nome = await win.webContents.executeJavaScript(`(async()=>{ const el=document.querySelectorAll('.lv-nodo')[${i}]; if(!el) return ''; el.click(); await new Promise(r=>setTimeout(r,900)); return (el.querySelector('.rev-name')||el).textContent.trim() })()`)
        await foto(`${app}-${String(i).padStart(2, '0')}-${nomeFile(nome)}`)
      }
    }
    await win.webContents.executeJavaScript(`launchApp('lavoro')`); await attendi(600)
  }
  await passo('Documenti: consegnato un elaborato, il computo di riferimento della fase si fissa', `
    W.lvDocumenti('fase:pfte'); let fd=null;
    for(let i=0;i<40&&!fd;i++){ await w(250); fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcComputo) }
    if(!fd) return { ok:false, dettaglio:'Documenti non si apre' };
    const DW=fd.contentWindow, DD=fd.contentDocument; await w(600);
    const prima=(DW.dcStato().stato.computi||{}).pfte||'';
    DW.dcScheda('pfte.relazione-generale','stato','consegnato'); for(let i=0;i<30&&!DD.querySelector('.ehb-modal');i++) await w(200); [...DD.querySelectorAll('.ehb-modal button')].find(b=>/^Segna consegnato$/.test(b.textContent.trim())).click(); for(let i=0;i<120&&(DW.dcStato().stato.schede['pfte.relazione-generale']||{}).stato!=='consegnato';i++) await w(250); await w(600);
    const pag=DD.body.innerText;
    const dopo=(DW.dcStato().stato.computi||{}).pfte||'';
    const scelta=DD.querySelector('select[onchange^="dcComputo"]');
    const ok=!prima && !!dopo && /Importi dal computo/i.test(pag) && !!scelta && scelta.value===dopo;
    DW.dcScheda('pfte.relazione-generale','stato',''); await w(500); const si=[...DD.querySelectorAll('.ehb-modal button')].find(b=>/^Riporta in lavorazione$/.test(b.textContent.trim())); if(si) si.click(); await w(400); DW.dcComputo('pfte',''); await w(300);
    DW.dcVaiALavoro(); await w(500);
    return { ok, dettaglio: 'prima '+(prima||'niente')+', fissato '+(dopo||'niente')+(scelta ? ', nella pagina '+(scelta.value||'automatico') : ', manca la scelta')+(/Importi dal computo/i.test(pag)?'':', manca la scelta in testata') }`)
  // ogni pagina dell'albero: «⋯ Altro» e «?» alla stessa distanza dal bordo; poi si premono davvero
  win.setSize(1360, 850); await attendi(300)
  await passo('i comandi stanno allo stesso posto in tutte le pagine', `
    const fuori=[]; let viste=0, menu=0, spiega=0; const rif={};
    for(const app of ${JSON.stringify(CON_DOCUMENTI ? ['lavoro', 'documenti'] : ['lavoro'])}){
      launchApp(app); await w(1200); const n=document.querySelectorAll('.lv-nodo').length;
      for(let i=0;i<n;i++){
        const el=document.querySelectorAll('.lv-nodo')[i]; if(!el) continue; el.click(); await w(180);
        const f=[...document.querySelectorAll('iframe')].find(x=>x.offsetParent&&x.contentWindow&&(app==='lavoro'?x.contentWindow.lvOffDaFile:x.contentWindow.dcComputo)); if(!f) continue;
        const D=f.contentDocument, T=D.querySelector('.ehb-testata'); if(!T) { fuori.push('senza testata: '+el.textContent.trim().slice(0,40)); continue }
        viste++;
        const dove=c=>{ const b=T.querySelector(c); if(!b) return 'manca'; const r=b.getBoundingClientRect(); return Math.round(D.documentElement.clientWidth-r.right) };
        for(const c of ['.ehb-testata__aiuto','.ehb-testata__altro']){ const x=dove(c); rif[c]??=x; if(x==='manca'||Math.abs(x-rif[c])>16) fuori.push(T.dataset.pagina+' '+c+' '+x+' invece di '+rif[c]) }
        const rt=T.getBoundingClientRect(), al=T.querySelector('.ehb-testata__altro'); if(al&&al.getBoundingClientRect().top-rt.top>24) fuori.push(T.dataset.pagina+': i comandi vanno a capo');
        const nome=T.querySelector('.ehb-testata__t'), az=T.querySelector('.ehb-testata__act'); if(nome&&az){ const a=nome.getBoundingClientRect(), b=az.getBoundingClientRect(); if(a.right>b.left+1&&a.bottom>b.top&&a.top<b.bottom) fuori.push(T.dataset.pagina+': il titolo finisce sotto i comandi') }
        const voci=T.querySelector('.ehb-testata__voci');
        if(voci&&!menu){ T.querySelector('.ehb-testata__altro').click(); await w(150); const m=D.querySelector('.ehb-menu'); menu=m?m.querySelectorAll('[role=menuitem]').length:0; if(menu!==voci.querySelectorAll('button').length) fuori.push('«⋯ Altro» di '+T.dataset.pagina+': '+menu+' voci'); D.dispatchEvent(new f.contentWindow.KeyboardEvent('keydown',{key:'Escape',bubbles:true})); m&&m.remove() }
        const s=T.nextElementSibling;
        if(!spiega&&s&&s.classList.contains('ehb-spiega')){ const b=T.querySelector('.ehb-testata__aiuto'); const prima=s.hidden; b.click(); spiega=prima&&!s.hidden&&s.offsetHeight>0?1:-1; b.click(); if(spiega<0||!s.hidden) fuori.push('il «?» di '+T.dataset.pagina+' non apre e chiude') }
      }
    }
    launchApp('lavoro'); await w(600);
    return { ok: viste>10 && !fuori.length && spiega===1${CON_DOCUMENTI ? ' && menu>0' : ''}, dettaglio: viste+' pagine, menu di '+menu+' voci'+(fuori.length?' — '+[...new Set(fuori)].slice(0,8).join('; '):'') }`)
  win.setSize(1440, 900); await attendi(300)
  await passo('codice progetto: nei dati, nel nome dei file e nelle stampe', `
    W.lvDato('codice','FSC4'); await w(500);
    const nomi=[]; const clk=W.HTMLAnchorElement.prototype.click;
    W.HTMLAnchorElement.prototype.click=function(){ if(this.download) nomi.push(this.download); return clk.call(this) };
    await W.lvListaDaCompilare(W.__rev); await w(500);
    W.HTMLAnchorElement.prototype.click=clk;
    const nav=[...document.querySelectorAll('*')].some(e=>e.children.length===0 && /FSC4 · /.test(e.textContent||''));
    W.lvDato('codice',''); await w(400);
    const ok=nomi.length===1 && /^FSC4 \\d{6} Lista delle lavorazioni e forniture rev\\.\\d{2}\\.xlsx$/.test(nomi[0]) && nav;
    return { ok, dettaglio: (nomi[0]||'nessun file')+(nav?', nella barra laterale':', manca nella barra laterale') }`)
  // un modello Word dello studio, di fantasia, con un segnaposto spezzato fra due run come fa Word
  const JSZip = require(path.join(ROOT, 'node_modules/jszip'))
  const docx = new JSZip()
  docx.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
  docx.file('word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Oggetto: {{ogg</w:t></w:r><w:r><w:t>etto}} — CUP {{cup}}</w:t></w:r></w:p></w:body></w:document>')
  const modelloDocx = await docx.generateAsync({ type: 'nodebuffer' })
  await passo('dati dello studio: la cartella, il backup automatico e la pagina', `
    localStorage.setItem('quadra:predefiniti', JSON.stringify({ commessa: '{aa}-{nnn}' }));
    const b=await __quadraStudio.backup(); await __quadraStudio.allinea();
    const e=__quadraStudio.esito(), st=await window.ehubNative.studio('stato'), letto=await window.ehubNative.studio('leggi',{ parte:'predefiniti' });
    await openStudio(); await w(600); const t=document.getElementById('ms-body').textContent; closeStudio();
    localStorage.removeItem('quadra:predefiniti'); await __quadraStudio.allinea();
    return { ok: !b.errore && !!e && !e.errore && !!st.backup.ultimo && letto.dati && letto.dati.commessa==='{aa}-{nnn}' && /Ultima copia/.test(t) && /il prossimo/.test(t), dettaglio: st.backup.elenco.length+' copie'+(e&&e.errore?' '+e.errore:'') }`)
  await passo('modelli dello studio: la cartella, con i modelli di partenza', `
    W.lvDocumenti(); let fd=null;
    for(let i=0;i<40&&!fd;i++){ await w(250); fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcModello) }
    if(!fd) return { ok:false, dettaglio:'Documenti non si apre' };
    const DW=fd.contentWindow, DD=fd.contentDocument;
    const cou=DW.URL.createObjectURL; const salvati=[]; DW.URL.createObjectURL=(b)=>{ salvati.push(b); return cou(b) };
    DW.dcApri('modelli'); await w(1200);
    const pag=DD.body.textContent;
    const elenco=await window.ehubNative.modelli('elenco');
    return { ok: /Lettera al committente/.test(pag) && /\{\{tecnico\.firma\}\}/.test(pag) && (elenco.file||[]).length>=6 && /Modelli di Quadra$/.test(elenco.percorso||''), dettaglio: (elenco.file||[]).length+' file in '+String(elenco.percorso||'').split('/').slice(-2).join('/') }`)
  if (CON_DOCUMENTI) fs.writeFileSync(path.join(DATI, 'documenti', 'Modelli di Quadra', 'Lettera di prova.docx'), modelloDocx)
  await passo('modelli dello studio: compilati coi dati del lavoro', `
    const fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcModello);
    const DW=fd.contentWindow, DD=fd.contentDocument;
    const salvati=[]; const cou=DW.URL.createObjectURL; DW.URL.createObjectURL=(b)=>{ salvati.push(b); return cou(b) };
    await DW.dcModelliCartella('rileggi'); await w(600);
    const visto=/Lettera di prova/.test(DD.body.innerText);
    // un campo che il lavoro non ha: Documenti chiede se salvarlo lo stesso, e si risponde sì
    const conferma=async(pr)=>{ let fatto=false; const t=(async()=>{ for(let k=0;k<40&&!fatto;k++){ await w(100); const si=[...DD.querySelectorAll('.ehb-modal button, [role=dialog] button')].find(b=>/lo stesso/.test(b.textContent)); if(si){ si.click(); break } } })(); await pr; fatto=true; await t };
    await conferma(DW.dcModello('Lettera di prova.docx','docx')); await w(1200);
    const b=salvati.pop();
    let xml='';
    if(b){ const z=await DW.JSZip.loadAsync(await b.arrayBuffer()); xml=await z.file('word/document.xml').async('string') }
    await conferma(DW.dcModello('Lettera al committente.docx','docx')); await w(1500);
    const h=salvati.pop();
    // il valore sta in un controllo del Word (si aggiorna da sé): si legge il testo, senza i tag
    xml=xml.replace(/<[^>]+>/g,'');
    const ok=visto && !!b && !/\{\{/.test(xml) && /Oggetto: [^<{]{4,}/.test(xml) && !!h && h.size>1000;
    DW.dcVaiALavoro(); await w(600);
    return { ok, dettaglio: 'Word: '+((xml.match(/Oggetto: [^<]*/)||[''])[0].slice(0,60))+' · lettera al committente in Word '+(h ? Math.round(h.size/1024)+' kB' : 'mancante') }`)
  await passo('guida: il «?» di Lavoro apre la sua sezione', `
    W.lvAiuto(); await w(500);
    const g=D.querySelector('.ehb-guide'); const t=g?g.innerText:'';
    const capitoli=g?g.querySelectorAll('.ehb-guide__nav a, .ehb-guide__nav button').length:0;
    if(g){ D.dispatchEvent(new W.KeyboardEvent('keydown',{key:'Escape',bubbles:true})); await w(200); }
    return { ok: !!g && /Opera pubblica o privata/i.test(t) && (${!CON_DOCUMENTI} || /Gli atti sono in Documenti/i.test(t)), dettaglio: g ? capitoli+' voci nell’indice' : 'la guida non si apre' }`)

  // il backup dei dati dello studio: quello che NON sta nel file .quadra (dati dello
  // studio, prezzari importati) esce in un file e rientra su un computer «vuoto»
  await passo('backup dei dati: dati dello studio e prezzari importati, esporta e reimporta', `
    const idb=(modo,fn)=>new Promise((res,rej)=>{ const rq=indexedDB.open('quadra-prezzari',1);
      rq.onupgradeneeded=()=>rq.result.createObjectStore('prezzari',{keyPath:'filename'});
      rq.onsuccess=()=>{ const db=rq.result, t=db.transaction('prezzari',modo), r=fn(t.objectStore('prezzari')); t.oncomplete=()=>{db.close(); res(r&&r.result)}; t.onerror=()=>rej(t.error) }; rq.onerror=()=>rej(rq.error) });
    const az={ name:'Studio Prova e2e', address:'Via Prova 1', piva:'', short:'SP', contatti:'', logo:'' };
    localStorage.setItem('hub:azienda', JSON.stringify(az));
    await idb('readwrite', st=>st.put({ filename:'prova-e2e.xlsx', regione:'Prova', anno:'2026', rows:[{ code:'E2E.01', desc:'Voce di prova', um:'m²', price:12.34 }], salvato:Date.now(), modificato:true }));
    window.openBackup(); await w(600);
    const righe=[...document.querySelectorAll('#bk-list .bk-row')].map(r=>r.textContent.replace(/\\s+/g,' '));
    const vede=righe.some(t=>/Prezzari importati.*1$/.test(t.trim())) && righe.some(t=>/Dati dello studio.*sì$/.test(t.trim()));
    const blobs=[]; const cou=URL.createObjectURL; URL.createObjectURL=(b)=>{ blobs.push(b); return cou.call(URL,b) };
    await window.backupEsporta(); await w(300); URL.createObjectURL=cou;
    const file=JSON.parse(await blobs.pop().text());
    const esce=(file.prezzari||[]).some(p=>p.filename==='prova-e2e.xlsx' && p.modificato) && file.parti.azienda && file.parti.azienda.name===az.name;
    // il computer nuovo: niente dati dello studio, niente prezzari
    localStorage.removeItem('hub:azienda'); await idb('readwrite', st=>st.delete('prova-e2e.xlsx'));
    const conferma=window.confirm, avviso=window.alert; let detto='';
    window.confirm=()=>true; window.alert=(m)=>{ detto=String(m) };
    const inp=document.getElementById('bk-file'); const d=new DataTransfer(); d.items.add(new File([JSON.stringify(file)],'backup.json')); inp.files=d.files;
    await window.backupImporta(inp); await w(300);
    window.confirm=conferma; window.alert=avviso;
    const rec=await idb('readonly', st=>st.get('prova-e2e.xlsx'));
    const torna=!!rec && rec.rows.length===1 && rec.modificato===true && JSON.parse(localStorage.getItem('hub:azienda')||'{}').name===az.name;
    window.closeBackup();
    await idb('readwrite', st=>st.delete('prova-e2e.xlsx')); localStorage.removeItem('hub:azienda');
    return { ok: vede && esce && torna, dettaglio: (vede?'elenco giusto':'elenco: '+righe.join(' | '))+', '+(esce?'esportati':'export incompleto')+', '+(torna?'reimportati':'non tornati')+' — '+detto.split('\\n')[0] }`)

  // i lavori recenti: si salva nella cartella dei progetti, il file va nei recenti,
  // e dai recenti si riapre (lo chiede Lavoro, come dalla pagina iniziale)
  const cartella = path.join(DATI, 'lavori')
  fs.mkdirSync(cartella, { recursive: true })
  const cfgFile = path.join(DATI, 'ehub-config.json')
  const cfg = fs.existsSync(cfgFile) ? JSON.parse(fs.readFileSync(cfgFile, 'utf8')) : {}
  fs.writeFileSync(cfgFile, JSON.stringify({ ...cfg, projectDir: cartella }))
  // il primo «Salva» propone lo stesso nome di un file che c'è già: è di un altro lavoro, e resta com'era
  const giaLi = path.join(cartella, 'altro-lavoro.quadra')
  fs.writeFileSync(giaLi, '{"di":"un altro"}')
  await passo('salvataggio: il primo «Salva» non prende il posto di un altro lavoro', `
    const r=await window.ehubNative.saveProject('altro-lavoro.quadra','{"di":"questo"}');
    return { ok: /altro-lavoro \\(2\\)\\.quadra$/.test(r.path||'') && !!r.firma, dettaglio: String(r.path||r.error).split('/').pop() }`)
  riporta({ passo: "salvataggio: l'altro lavoro è intatto", ok: fs.readFileSync(giaLi, 'utf8') === '{"di":"un altro"}' })
  fs.rmSync(giaLi); fs.rmSync(path.join(cartella, 'altro-lavoro (2).quadra'), { force: true })
  await passo('lavori recenti: salva, compare nei recenti, si riapre da lì', `
    await window.__quadraSalva(); await w(500);
    const r1=await window.ehubNative.recenti();
    if(r1.length!==1) return { ok:false, dettaglio: r1.length+' recenti dopo il salvataggio' };
    W.lvApriLavoro(r1[0].percorso); await w(4000);
    const t=document.body.innerText, pulito=!document.querySelector('.js-save-project.dirty');
    await window.__quadraSalva(); await w(500);
    const r2=await window.ehubNative.recenti();
    // riaperto dai recenti, «Salva» riscrive lo stesso file: i recenti restano uno
    const ok=/SAL 1/.test(t) && pulito && r2.length===1 && r2[0].percorso===r1[0].percorso;
    W.lvCt('rappresentante','Mario Prova bis'); await w(300);
    return { ok, dettaglio: r1[0].nome+' in '+r1[0].cartella.split('/').pop()+(pulito?', riaperto':' riaperto ma segnato da salvare')+', '+r2.length+' recente dopo il secondo salvataggio' }`)

  // LA RELAZIONE GENERALE A DOMANDE (All. I.7 art. 7): i dati che solo il progettista sa si scrivono
  // nei campi della pagina; gli spazi «da completare» spariscono dalla verifica, il testo va nel documento
  await passo('Documenti: la relazione generale si compila rispondendo alle domande', `
    W.lvDocumenti('fase:pfte'); let fd=null;
    for(let i=0;i<40&&!fd;i++){ await w(250); fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcCmp) }
    if(!fd) return { ok:false, dettaglio:'Documenti non si apre' };
    const DW=fd.contentWindow, DD=fd.contentDocument; await w(600);
    const primaV=/Relazione generale[^\\n]*da completare/i.test(DD.body.innerText);
    DW.dcApri('doc:pfte.relazione-generale'); await w(800);
    DD.querySelectorAll('details').forEach(d=>d.open=true);
    const campi=[...DD.querySelectorAll('textarea, input')].map(x=>(x.getAttribute('onchange')||'').match(/dcCmp\\('(pfte\\.relazione-generale\\|[^']+)'/)).filter(Boolean).map(m=>m[1]);
    for(const k of campi) DW.dcCmp(k,'Testo scritto dal progettista in prova.');
    // il committente è un dato del lavoro, non una domanda della relazione: si scrive nei dati
    W.lvDato('committente','Comune di Prova e2e'); W.lvDato('progettista','arch. Prova E2E');
    await w(800);
    const resta=(DD.body.innerText.match(/\\d+ da completare/)||['0'])[0];
    window.__e2eMod={ campi:campi.length, primaV };
    return { ok: campi.length>5, dettaglio: campi.length+' campi scritti, '+resta+' nella pagina' }`)
  if (process.env.E2E_FOTO) {
    fs.mkdirSync(process.env.E2E_FOTO, { recursive: true })
    fs.writeFileSync(path.join(process.env.E2E_FOTO, 'modifica-relazione.png'), (await win.capturePage()).toPNG())
  }
  await passo('Documenti: la relazione generale compilata — la verifica non la segnala più, il testo vale', `
    const fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcCmp);
    const DW=fd.contentWindow, DD=fd.contentDocument;
    const {campi, primaV}=window.__e2eMod||{};
    const comp=(DW.dcStato().stato.composti||{})['pfte.relazione-generale'];
    const scritte=comp?Object.values(comp.risposte).filter(v=>v==='Testo scritto dal progettista in prova.').length:0;
    W.lvDocumenti('fase:pfte'); await w(900);
    const riga=(DD.body.innerText.match(/Relazione generale[^\\n]*da completare[^\\n]*/i)||[''])[0];
    const dopoV=!!riga;
    DW.dcVaiALavoro(); await w(400);
    const ok=!!primaV && campi>0 && scritte===campi && !dopoV;
    return { ok, dettaglio: campi+' campi, '+scritte+' risposte salvate'+(dopoV?', la verifica la segnala ancora: '+riga:', verifica pulita')+(primaV?'':' (prima non segnalata?)') }`)

  // TAPPA 4: una stampa di Lavoro chiesta da Documenti, dal computo di riferimento, con la copertina
  await passo('Documenti: anteprima del computo del PFTE, chiesta a Lavoro, con la copertina', `
    const fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcAnteprimaLavoro);
    if(!fd) return { ok:false, dettaglio:'Documenti non pronto' };
    const DW=fd.contentWindow, DD=fd.contentDocument;
    DW.dcApri('doc:pfte.computo'); await w(500);
    const bottone=[...DD.querySelectorAll('button')].some(b=>/Anteprima/.test(b.textContent)&&/dcAnteprimaLavoro/.test(b.getAttribute('onclick')||''));
    DW.dcAnteprimaLavoro('pfte.computo');
    let pag=[]; for(let k=0;k<60&&pag.length<2;k++){ await w(250); pag=[...DD.querySelectorAll('#ehb-anteprima .ehb-anteprima__pagina')] }
    const titolo=(DD.querySelector('#ehb-anteprima')||{}).textContent||'';
    const chiudi=DD.querySelector('#ehb-anteprima [data-az="chiudi"]'); if(chiudi) chiudi.click(); await w(300);
    return { ok: bottone && pag.length>=2 && /Computo/.test(titolo), dettaglio: (bottone?'pulsante nella pagina, ':'pulsante assente, ')+pag.length+' pagine (copertina compresa)' }`)

  // I DOCUMENTI A SCELTA MULTIPLA: le prime indicazioni per la sicurezza, una risposta e una sezione spenta
  await passo('Documenti: prime indicazioni per la sicurezza a scelta multipla — risposta, sezione spenta', `
    try {
    const fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcCmp);
    if(!fd) return { ok:false, dettaglio:'Documenti non pronto' };
    const DW=fd.contentWindow, DD=fd.contentDocument;
    DW.dcApri('doc:pfte.sicurezza'); await w(600);
    // il testo è quello del PSC libero: i capitoli si aprono uno alla volta (la Sezione 8 e la 11)
    for (const t of ['Sezione 8 –','Sezione 11 –']) { const d=[...DD.querySelectorAll('details.dc-capitolo')].find(x=>(x.querySelector('summary')||{}).textContent.includes(t)); if(d&&!d.open){ d.open=true; await w(500) } }
    const K='sezione-11.c1';
    const campo=DD.querySelector('[data-k="cmp:pfte.sicurezza:'+K+'"]');
    const sezioni=DD.querySelectorAll('[onchange*="dcCmpSezione"]').length;
    DW.dcCmp('pfte.sicurezza|psc-pfte|'+K,'Ospedale civile di prova e2e'); await w(400);
    DW.dcCmpSezione('pfte.sicurezza|psc-pfte|8.1', false); await w(400);
    const comp=(DW.dcStato().stato.composti||{})['pfte.sicurezza']||{};
    const dopo=DD.querySelector('[data-k="cmp:pfte.sicurezza:'+K+'"]');
    const ok=!!campo && sezioni>3 && (comp.risposte||{})[K]==='Ospedale civile di prova e2e' && (comp.scelte||{})['8.1']===false && !!dopo && dopo.value==='Ospedale civile di prova e2e';
    return { ok, dettaglio: (campo?'domande nella pagina, ':'domande assenti, ')+sezioni+' sezioni, risposta '+((comp.risposte||{})[K]?'salvata':'NON salvata')+', interferenze '+((comp.scelte||{})['8.1']===false?'spente':'accese') }
    } catch(e) { return { ok:false, dettaglio:'errore: '+e.message } }`)

  // IL PSC DAL MODELLO GUIDATO: il Word «PSC - modello guidato.docx» della cartella dei modelli
  await passo('Documenti: il PSC dell\'esecutivo composto dal modello guidato in Word', `
    try {
    const fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcCmp);
    if(!fd) return { ok:false, dettaglio:'Documenti non pronto' };
    const DW=fd.contentWindow, DD=fd.contentDocument;
    DW.dcApri('doc:esecutivo.psc'); await w(800);
    const capitoli=[...DD.querySelectorAll('details.dc-capitolo')];
    // la Sezione 5 (organizzazione del cantiere) ha sempre le sue varianti: recinzione, servizi, terra, sollevamento
    const sez5=capitoli.find(d=>/Sezione 5 –/.test(d.textContent||''));
    if(sez5){ sez5.open=true; await w(600) }
    const aperto=[...DD.querySelectorAll('details.dc-capitolo[open]')].find(d=>/Sezione 5 –/.test(d.textContent||''));
    const varianti=aperto ? aperto.querySelectorAll('select').length : 0;
    DW.dcApri('modelli'); await w(800);
    const inUso=/Piano di sicurezza e coordinamento[\\s\\S]{0,120}in uso/.test(DD.body.innerText);
    const ok=capitoli.length>10 && !!aperto && varianti>3 && inUso;
    return { ok, dettaglio: capitoli.length+' capitoli, '+varianti+' scelte nella Sezione 5, modello '+(inUso?'in uso':'NON in uso') }
    } catch(e) { return { ok:false, dettaglio:'errore: '+e.message } }`)

  // L'EMISSIONE: il lavoro è salvato, Documenti scrive tutti gli elaborati della fase accanto al
  // suo file. Con la copia di lavoro (passa anche con errori di verifica): PDF, Word, stampe di Lavoro.
  await passo('Documenti: copia di lavoro del PFTE, i file nella cartella accanto al lavoro', `
    W.lvDato('codice','FSC4'); W.lvDato('oggetto','Lavori di prova e2e'); await w(600);
    await window.__quadraSalva(); await w(500);
    W.lvDocumenti('fase:pfte'); let fd=null;
    for(let i=0;i<40&&!fd;i++){ await w(250); fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcEmetti) }
    if(!fd) return { ok:false, dettaglio:'Documenti non si apre' };
    const DW=fd.contentWindow, DD=fd.contentDocument; await w(800);
    const percorso=!!DD.querySelector('.dc-passi');
    const emetti=[...DD.querySelectorAll('button')].find(b=>/^Emetti/.test(b.textContent.trim()));
    const p=DW.dcEmetti('pfte',true);
    let m=null; for(let i=0;i<20&&!m;i++){ await w(200); m=DD.querySelector('.ehb-modal, [role=dialog]') }
    if(!m) return { ok:false, dettaglio:'nessuna conferma' };
    [...m.querySelectorAll('button')].find(b=>/copia di lavoro/i.test(b.textContent)).click();
    await p; await w(500);
    const avviso=(DD.getElementById('dc-toast')||{}).textContent||'';
    const e=(DW.dcStato().stato.emissioni||[]).find(x=>x.bozza&&x.fase==='pfte');
    DW.dcVaiALavoro(); await w(400);
    if(!e) return { ok:false, dettaglio:'emissione non registrata'+(percorso?'':', manca il percorso')+' — '+avviso };
    window.__e2eEmissione={ cartella:e.cartella, file:e.elaborati.flatMap(x=>x.file) };
    return { ok: percorso && !!emetti && e.elaborati.length>0, dettaglio: e.elaborati.length+' elaborati in '+e.cartella+', «Emetti» '+(emetti&&emetti.disabled?'bloccato dalla verifica':'disponibile') }`)
  {
    const em = await win.webContents.executeJavaScript('window.__e2eEmissione || null')
    const base = path.join(cartella, fs.readdirSync(cartella).find((d) => / - Documenti$/.test(d)) || '?')
    const dir = em ? path.join(base, em.cartella) : ''
    const su = dir && fs.existsSync(dir) ? fs.readdirSync(dir) : []
    const nomiOk = su.length > 0 && su.every((n) => /^FSC4_\d{2} \d{6} /.test(n))
    const mancano = em ? em.file.filter((f) => !su.includes(f)) : ['?']
    const pdf = su.filter((n) => n.endsWith('.pdf')), docx = su.filter((n) => n.endsWith('.docx'))
    const pieni = su.every((n) => fs.statSync(path.join(dir, n)).size > 1000)
    // la carta intestata di partenza è nella cartella dei modelli: il Word ci esce sopra
    let carta = 'nessun Word'
    if (docx.length) {
      const JSZipC = require(path.join(ROOT, 'node_modules/jszip'))
      const z = await JSZipC.loadAsync(fs.readFileSync(path.join(dir, docx[0])))
      const d = await z.file('word/document.xml').async('string')
      carta = z.file('word/header1.xml') && !/\{\{\s*contenuto/.test(d) && /w:headerReference/.test(d) ? 'su carta intestata' : 'NON su carta intestata'
      // la relazione esce col testo scritto nelle risposte alle sue domande
      const rel = docx.find((n) => / A Relazione generale\.docx$/.test(n))
      if (rel) {
        const zr = await JSZipC.loadAsync(fs.readFileSync(path.join(dir, rel)))
        if (!/Testo scritto dal progettista in prova/.test(await zr.file('word/document.xml').async('string'))) carta += ', MA la relazione senza il testo scritto'
      }
    }
    riporta({ passo: 'emissione: i file sul disco, coi nomi giusti, su carta intestata', ok: !!em && nomiOk && !mancano.length && pdf.length > 0 && docx.length > 0 && pieni && carta === 'su carta intestata',
      dettaglio: `${pdf.length} PDF, ${docx.length} Word ${carta}, in ${dir ? path.relative(cartella, dir) : 'nessuna cartella'}${mancano.length ? `, mancano ${mancano.join(', ')}` : ''}${nomiOk ? '' : `, nomi: ${su.slice(0, 3).join(' | ')}`}${pieni ? '' : ', file vuoti'}` })
  }

  // il nome della cartella dei documenti: si cambia dalla pagina della fase, e vuoto torna quello di partenza
  await passo('emissione: la cartella dei documenti cambia nome, e torna', `
    W.lvDocumenti('fase:pfte'); await w(1000);
    const fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcUscitaNome); if(!fd) return { ok:false, dettaglio:'Documenti non si apre' };
    const DW=fd.contentWindow, DD=fd.contentDocument;
    const dove=()=>[...DD.querySelectorAll('code')].map(c=>c.textContent).find(t=>/^(\\/|[A-Z]:)/.test(t))||'';
    const cambia=async(nome)=>{ B(/^Cambia nome…/,DD).click(); await w(400); const m=DD.querySelector('.ehb-modal, [role=dialog]'); m.querySelector('[name=nome]').value=nome; [...m.querySelectorAll('button')].find(b=>/^Cambia nome$/.test(b.textContent.trim())).click(); await w(700); const s=[...DD.querySelectorAll('button')].find(b=>/^Sposta$/.test(b.textContent.trim())); if(s){ s.click(); await w(900) } return dove() };
    const prima=dove(), dopo=await cambia('Consegne e2e'), pagina=DD.body.innerText.includes('Consegne e2e');
    const sbagliato=await cambia('a/b'); const avviso=(DD.getElementById('dc-toast')||{}).textContent||'';
    window.__e2eTorna=async()=>{ const x=await cambia(''); DW.dcVaiALavoro(); await w(400); return x===prima };
    return { ok: / - Documenti$/.test(prima) && /Consegne e2e$/.test(dopo) && pagina && sbagliato===dopo && /non possono esserci/.test(avviso), dettaglio: prima.split(/[\\\\/]/).pop()+' → '+dopo.split(/[\\\\/]/).pop() }`)
  if (CON_DOCUMENTI) {
    await foto('cartella')
    const torna = await win.webContents.executeJavaScript('window.__e2eTorna ? window.__e2eTorna() : false')
    riporta({ passo: 'emissione: col nome vuoto torna la cartella di partenza', ok: torna })
    // la cartella in cui sta il .quadra: tutto lì, senza sottocartella; la scelta resta dopo un salvataggio; poi si torna
    const { dialog } = require('electron'), apri = dialog.showOpenDialog
    const file = path.join(cartella, fs.readdirSync(cartella).find((n) => /\.quadra$/.test(n)) || '?')
    const base = file.replace(/\.quadra$/, ' - Documenti')
    const conta = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter((x) => x.isFile() && !/^\.DS_Store$/.test(x.name)).length : 0)
    const prima = conta(base)
    fs.mkdirSync(path.join(base, 'Allegati'), { recursive: true }); fs.writeFileSync(path.join(base, 'Allegati', 'prova e2e.txt'), 'x')
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [cartella] })
    try {
      await passo('cartella dei documenti: quella del .quadra, con tutto dentro', `
        W.lvDocumenti('fase:pfte'); await w(1000);
        const fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcUscita), DW=fd.contentWindow, DD=fd.contentDocument;
        const sposta=async()=>{ await w(700); const s=[...DD.querySelectorAll('button')].find(b=>/^Sposta$/.test(b.textContent.trim())); if(s) s.click(); await w(1200); return !!s };
        B(/^Cambia cartella…/,DD).click(); const chiesto=await sposta();
        const scritto=DD.body.innerText;
        window.__e2eAccanto=async()=>{ B(/^Di nuovo accanto al lavoro/,DD).click(); const s=await sposta(); DW.dcVaiALavoro(); await w(400); return s };
        return { ok: chiesto && /nella cartella del lavoro/.test(scritto) && !B(/^Cambia nome…/,DD), dettaglio: chiesto?'conferma chiesta':'nessuna conferma' }`)
      await foto('cartella-del-lavoro')
      const li = fs.readdirSync(cartella), campo = () => JSON.parse(fs.readFileSync(file, 'utf8')).cartellaDocumenti
      const spostati = fs.existsSync(path.join(cartella, 'Allegati', 'prova e2e.txt')) && fs.existsSync(path.join(cartella, '1-PFTE')) && !fs.existsSync(base)
      const scritta = campo()
      await win.webContents.executeJavaScript(`document.querySelector('.js-save-project').click()`)
      await new Promise((ok) => setTimeout(ok, 3500))
      const dopo = campo()
      riporta({ passo: 'cartella dei documenti: sul disco, e nel .quadra anche dopo un salvataggio', ok: spostati && scritta?.relativa === '.' && dopo?.relativa === '.' && !('assoluta' in dopo), dettaglio: li.filter((n) => !n.startsWith('.')).join(', ') })
      // una cartella esterna, com'era possibile fino alla 3.8: si dice, e i file si copiano dentro lasciando gli originali
      const est = path.join(DATI, 'altro disco'); fs.mkdirSync(path.join(est, 'Allegati'), { recursive: true }); fs.writeFileSync(path.join(est, 'Allegati', 'da fuori.txt'), 'x')
      const pj = JSON.parse(fs.readFileSync(file, 'utf8')); pj.cartellaDocumenti = { assoluta: est }; fs.writeFileSync(file, JSON.stringify(pj, null, 2))
      await passo('cartella dei documenti: una fuori dal lavoro si segnala, e si porta dentro', `
        W.lvDocumenti('doc:pfte.relazione-generale'); await w(800); W.lvDocumenti('fase:pfte'); await w(1500);
        const DD=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcUscita).contentDocument;
        const detto=/stanno fuori dalla sua cartella/.test(DD.body.innerText);
        B(/^Porta dentro…/,DD).click(); await w(800);
        const m=DD.querySelector('.ehb-modal, [role=dialog]'), scritto=m?m.innerText:'';
        [...DD.querySelectorAll('button')].find(b=>/^Porta dentro$/.test(b.textContent.trim())).click(); await w(1500);
        return { ok: detto && /Gli originali restano/.test(scritto) && !/stanno fuori dalla sua cartella/.test(DD.body.innerText), dettaglio: scritto.slice(0,160) }`)
      const da = path.join(cartella, 'Allegati', 'da fuori.txt')
      riporta({ passo: 'cartella dei documenti: portata dentro, solo il percorso relativo', ok: fs.existsSync(da) && fs.existsSync(path.join(est, 'Allegati', 'da fuori.txt')) && JSON.stringify(campo()) === '{"relativa":"."}', dettaglio: JSON.stringify(campo()) })
      fs.rmSync(da, { force: true })
    } finally { dialog.showOpenDialog = apri }
    const tornata = await win.webContents.executeJavaScript('window.__e2eAccanto ? window.__e2eAccanto() : false')
    fs.rmSync(path.join(base, 'Allegati', 'prova e2e.txt'), { force: true })
    riporta({ passo: 'cartella dei documenti: di nuovo accanto al lavoro, coi suoi file', ok: tornata && conta(base) === prima && !fs.existsSync(path.join(cartella, '1-PFTE')), dettaglio: `${conta(base)} file su ${prima}` })
  }

  // LA CONSEGNA: due PDF fatti altrove caricati insieme, e la relazione fissata com'è. Poi il lavoro cambia, e la copia no
  if (CON_DOCUMENTI) {
    const { dialog } = require('electron'), apri = dialog.showOpenDialog
    const { PDFDocument } = require(path.join(ROOT, 'node_modules/pdf-lib'))
    const da = path.join(DATI, 'pdf-altrui'); fs.mkdirSync(da, { recursive: true })
    const nomi = ['Quadro economico.pdf', 'Cronoprogramma.pdf']
    for (const [i, n] of nomi.entries()) { const p = await PDFDocument.create(); p.addPage([300 + i, 400]); fs.writeFileSync(path.join(da, n), await p.save()) }
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: nomi.map((n) => path.join(da, n)) })
    const lavoro = path.join(cartella, fs.readdirSync(cartella).find((n) => /\.quadra$/.test(n)) || '?')
    const base = lavoro.replace(/\.quadra$/, '') + ' - Documenti'
    try {
      await passo('Documenti: i PDF fatti altrove caricati insieme, abbinati dal nome', `
        W.lvDocumenti('fase:pfte'); await w(1500);
        const DW=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcPdfFase).contentWindow, DD=DW.document;
        const p=DW.dcPdfFase('pfte'); let m=null; for(let i=0;i<30&&!m;i++){ await w(200); m=DD.querySelector('.ehb-modal') }
        if(!m) return { ok:false, dettaglio:'nessuna finestra: '+(DD.getElementById('dc-toast')||{}).textContent };
        const scelti=[...m.querySelectorAll('[data-file]')].map(s=>s.value);
        [...m.querySelectorAll('button')].find(b=>b.textContent.trim()==='Carica').click(); await p; await w(500);
        const sc=DW.dcStato().stato.schede;
        DW.dcApri('doc:pfte.qe'); await w(500); const t=DD.body.innerText;
        return { ok: scelti.join()==='pfte.qe,pfte.cronoprogramma' && !!sc['pfte.qe'].esterno && /senza copertina/.test(t), dettaglio: scelti.join(', ') }`)
      await foto('pdf-esterno')
      await passo('Documenti: la relazione consegnata tiene la sua copia, e non si riscrive', `
        const DW=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcPdfFase).contentWindow, DD=DW.document, id='pfte.relazione-generale';
        const p=DW.dcConsegnaElaborati('pfte',id); let m=null; for(let i=0;i<30&&!m;i++){ await w(200); m=DD.querySelector('.ehb-modal') }
        if(!m) return { ok:false, dettaglio:'nessuna finestra' };
        [...m.querySelectorAll('button')].find(b=>/^Segna consegnato$/.test(b.textContent.trim())).click();
        let k=null; for(let i=0;i<120&&!k;i++){ await w(250); const x=DW.dcStato().stato.schede[id]||{}; k=x.stato==='consegnato'&&x.copiaConsegna }
        if(!k) return { ok:false, dettaglio:'nessuna copia: '+DD.body.innerText.slice(-300) };
        await p; DW.dcApri('doc:'+id); await w(600);
        window.__e2eCopia={ cartella:k.cartella, file:(k.file||[]).map(f=>f.nome) };
        const t=DD.body.innerText;
        return { ok: !!k.html && k.file.length>0 && /Consegnato il/.test(t) && /Riporta in lavorazione/.test(t), dettaglio: k.file.map(f=>f.nome).join(' + ') }`)
      await foto('consegnato')
      const k = await win.webContents.executeJavaScript('window.__e2eCopia || null')
      riporta({ passo: 'Documenti: i file della copia sul disco', ok: !!k && k.file.length > 0 && k.file.every((n) => fs.existsSync(path.join(base, k.cartella, n))), dettaglio: k ? k.cartella : 'nessuna copia' })
      await passo('Documenti: la fase da consegnare, in una finestra; e riportare in lavorazione chiede conferma', `
        const DW=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcPdfFase).contentWindow, DD=DW.document, id='pfte.relazione-generale';
        const p=DW.dcConsegnaElaborati('pfte'); let m=null; for(let i=0;i<30&&!m;i++){ await w(200); m=DD.querySelector('.ehb-modal') }
        const righe=m?m.querySelectorAll('[data-copia]').length:0, qe=m&&(m.querySelector('[data-copia="pfte.qe"]')||{}).value;
        window.__e2eChiudi=async()=>{ [...DD.querySelectorAll('.ehb-modal button')].find(b=>b.textContent.trim()==='Annulla').click(); await p;
          DW.dcScheda(id,'stato','pronto'); await w(500); const c=[...DD.querySelectorAll('.ehb-modal button')].find(b=>/^Riporta in lavorazione$/.test(b.textContent.trim())); if(c) c.click(); await w(400);
          const x=DW.dcStato().stato.schede[id]; for(const e of ['pfte.qe','pfte.cronoprogramma']) DW.dcEsternoTogli(e); await w(300); DW.dcVaiALavoro(); await w(400); return !!c && x.stato==='pronto' && !!x.copiaConsegna };
        return { ok: righe>2 && qe==='pdf', dettaglio: righe+' elaborati da consegnare' }`)
      await foto('consegna-fase')
      riporta({ passo: 'Documenti: di nuovo in lavorazione, con l\'ultima consegna', ok: await win.webContents.executeJavaScript('window.__e2eChiudi ? window.__e2eChiudi() : false') })
      // UNA REVISIONE DI PRIMA: si emettono solo PDF che c'erano già, con una data passata; consegnata ancora prima, la data si corregge
      await passo('emissione: di soli PDF, con una data passata, e consegnata prima', `
        const DW=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcEmetti).contentWindow, DD=DW.document;
        window.__e2eStato=JSON.stringify(DW.dcStato().stato);
        const tieni=['pfte.qe','pfte.cronoprogramma']; W.lvDato('cup','X00X00000000000'); W.lvDocumenti('fase:pfte'); await w(1200); for(const [i,n] of [['pfte.qe','Quadro economico.pdf'],['pfte.cronoprogramma','Cronoprogramma.pdf']]) DW.dcScheda(i,'esterno','1-PFTE/'+n); await w(500);
        for(let i=0;i<80;i++){ const c=[...DD.querySelectorAll('input[onchange^="dcIncluso("]')].find(x=>x.checked&&!tieni.some(t=>x.getAttribute('onchange').includes("'"+t+"'"))); if(!c) break; c.click(); await w(60) }
        await w(500); const em=B(/^Emetti — emissione/,DD); if(!em||em.disabled) return { ok:false, dettaglio:'bloccata: '+DD.body.innerText.slice(0,900) };
        em.click(); let m=null; for(let i=0;i<40&&!m;i++){ await w(200); m=DD.querySelector('.ehb-modal [name=data-emissione]') }
        if(!m) return { ok:false, dettaglio:'nessun campo della data' };
        const ok=()=>[...DD.querySelectorAll('.ehb-modal button')].filter(b=>/emetti$/i.test(b.textContent.trim())).at(-1).click();
        m.value='01/01/2099'; ok(); await w(500); const futura=!!DD.querySelector('.ehb-modal [name=data-emissione]');
        DD.querySelector('[name=data-emissione]').value='10/03/2026'; ok();
        let e=null; for(let i=0;i<120&&!e;i++){ await w(250); e=(DW.dcStato().stato.emissioni||[]).find(x=>x.fase==='pfte'&&!x.bozza) }
        if(!e) return { ok:false, dettaglio:'non emessa: '+(DD.getElementById('dc-toast')||{}).textContent };
        await w(500); B(/^Segna inviata…/,DD).click(); await w(500); DD.querySelector('[name=data-invio]').value='04/02/2026'; [...DD.querySelectorAll('.ehb-modal button')].find(b=>b.textContent.trim()==='Segna inviata').click(); await w(800);
        window.__e2eEm=e; const t=DD.body.innerText;
        return { ok: futura && e.data==='10/03/2026' && e.elaborati.length===2 && e.elaborati.every(x=>/ 260310 /.test(x.file[0])) && /risulta inviata prima, il 04\\/02\\/2026/.test(t), dettaglio: e.elaborati.map(x=>x.file.join()).join(' + ') }`)
      await foto('emissione-consegnata-prima')
      await passo('emissione: la data si corregge, e il lavoro si salva', `
        const DW=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcEmetti).contentWindow, DD=DW.document, n=window.__e2eEm.numero;
        B(/^Correggi la data/,DD).click(); await w(600); const proposta=DD.querySelector('[name=data-emissione]').value;
        [...DD.querySelectorAll('.ehb-modal button')].find(b=>b.textContent.trim()==='Correggi e salva').click();
        let e=null; for(let i=0;i<80&&!(e&&e.corretta);i++){ await w(250); e=(DW.dcStato().stato.emissioni||[]).find(x=>x.fase==='pfte'&&!x.bozza&&x.numero===n) }
        await w(2500); window.__e2eEm=e; const t=DD.body.innerText;
        return { ok: proposta==='04/02/2026' && e.data==='04/02/2026' && !/risulta inviata prima/.test(t), dettaglio: (DD.getElementById('dc-toast')||{}).textContent }`)
      const em = await win.webContents.executeJavaScript('window.__e2eEm')
      const sulDisco = fs.existsSync(path.join(base, em.cartella)) ? fs.readdirSync(path.join(base, em.cartella)) : []
      const annullate = path.join(base, '1-PFTE', 'Annullate'), prima = fs.existsSync(annullate) ? fs.readdirSync(annullate) : []
      const salvato = fs.readFileSync(lavoro, 'utf8')
      riporta({ passo: 'emissione: i nomi nuovi sul disco e nel .quadra, la cartella di prima in «Annullate»', ok: sulDisco.length === 2 && em.elaborati.every((x) => / 260204 /.test(x.file[0]) && sulDisco.includes(x.file[0]) && salvato.includes(x.file[0])) && prima.length === 1 && fs.readdirSync(path.join(annullate, prima[0])).every((x) => / 260310 /.test(x)), dettaglio: [...sulDisco, ...prima].join(' + ') })
      // RIAPRIRLA, benché inviata: col suo computo; poi si riemette, stesso numero, già inviata
      await passo('emissione: inviata, si riapre col computo, e i PDF restano', `
        const DW=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcEmetti).contentWindow, DD=DW.document, e=window.__e2eEm;
        window.__e2eLavoro=JSON.stringify(W.lvStato().lavoro); const rev=()=>W.lvStato().lavoro.revisioni.find(r=>r.id===e.computo.id).stato, era=rev();
        // col contratto che ci poggia il computo non si riapre, e si dice; senza, sì
        B(/^Riapri…/,DD).click(); await w(600); const prova=DD.querySelector('.ehb-modal'), fermo=prova.querySelector('[name=computo]').disabled && /ci poggia il contratto/.test(prova.innerText);
        [...prova.querySelectorAll('button')].find(b=>/^Lascia com/.test(b.textContent.trim())).click(); await w(400);
        const senza=JSON.parse(window.__e2eLavoro); senza.revisioni=senza.revisioni.filter(r=>r.tipo==='computo'); senza.avanzamenti=[];
        W.postMessage({type:'hub:restore-state',state:senza},'*'); await w(1200); W.lvDocumenti('fase:pfte'); await w(1200);
        B(/^Riapri…/,DD).click(); await w(600); const m=DD.querySelector('.ehb-modal'), avvisa=/inviata il 04\\/02\\/2026/.test(m.innerText), c=m.querySelector('[name=computo]'); if(c&&!c.disabled) c.click();
        [...m.querySelectorAll('button')].find(b=>/^Riapri l'emissione/.test(b.textContent.trim())).click(); await w(4500);
        const s=DW.dcStato().stato, k=['pfte.qe','pfte.cronoprogramma'].map(i=>s.schede[i]), t=DD.body.innerText;
        window.__e2eRi=s.riaperte.at(-1);
        return { ok: fermo && avvisa && era==='chiusa' && rev()==='aperta' && !(s.emissioni||[]).some(x=>x.fase==='pfte'&&!x.bozza) && k.every(x=>x.stato==='pronto'&&/^1-PFTE\\/.*[.]pdf$/.test(x.esterno)) && /Riaperta il/.test(t), dettaglio: (fermo?'':'il contratto non lo ferma · ')+era+' → '+rev()+' · '+(DD.getElementById('dc-toast')||{}).textContent }`)
      const ri = await win.webContents.executeJavaScript('window.__e2eRi'), scritto2 = fs.readFileSync(lavoro, 'utf8')
      riporta({ passo: 'emissione riaperta: i file di prima in «Annullate», e il .quadra lo sa', ok: !fs.existsSync(path.join(base, em.cartella)) && fs.readdirSync(path.join(base, ri.cartella)).length === 2 && scritto2.includes(ri.cartella), dettaglio: ri.cartella })
      await foto('emissione-riaperta')
      await passo('emissione: di nuovo, con lo stesso numero, già inviata', `
        const DW=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcEmetti).contentWindow, DD=DW.document, n=window.__e2eEm.numero;
        B(/^Emetti — emissione/,DD).click(); let m=null; for(let i=0;i<40&&!m;i++){ await w(200); m=DD.querySelector('.ehb-modal [name=inviata]') }
        const chiusi=DD.querySelector('.dc-invio__campi').offsetParent===null; m.click(); await w(200); const aperti=DD.querySelector('.dc-invio__campi').offsetParent!==null;
        DD.querySelector('[name=data-emissione]').value='05/02/2026'; DD.querySelector('[name=estremi-invio]').value='PEC e2e';
        const ok=()=>[...DD.querySelectorAll('.ehb-modal button')].filter(b=>/emetti$/i.test(b.textContent.trim())).at(-1).click();
        DD.querySelector('[name=data-invio]').value='01/02/2026'; ok(); await w(500); const prima=!!DD.querySelector('.ehb-modal [name=data-invio]');
        DD.querySelector('[name=data-invio]').value=''; ok();
        let e=null; for(let i=0;i<120&&!(e&&e.consegna);i++){ await w(250); e=(DW.dcStato().stato.emissioni||[]).find(x=>x.fase==='pfte'&&!x.bozza) }
        await w(600); const sc=DW.dcStato().stato.schede['pfte.qe'];
        return { ok: chiusi && aperti && prima && !!e && e.numero===n && e.data==='05/02/2026' && e.consegna.data==='05/02/2026' && e.consegna.estremi==='PEC e2e' && sc.stato==='consegnato', dettaglio: e?(DD.getElementById('dc-toast')||{}).textContent:'non emessa' }`)
      await foto('emissione-gia-inviata')
      await win.webContents.executeJavaScript(`(async()=>{ const W=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.lvStato).contentWindow; W.postMessage({type:'hub:restore-state',state:JSON.parse(window.__e2eLavoro)},'*'); await new Promise(r=>setTimeout(r,800)) })()`)
      await win.webContents.executeJavaScript(`(async()=>{ const DW=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcEmetti).contentWindow; for(const x of document.querySelectorAll('iframe')) if(x.contentWindow&&x.contentWindow.lvDato) x.contentWindow.lvDato('cup',''); DW.postMessage({type:'hub:restore-state',state:JSON.parse(window.__e2eStato)},'*'); await new Promise(r=>setTimeout(r,800)); DW.dcVaiALavoro(); await new Promise(r=>setTimeout(r,400)) })()`)
      // GLI ALLEGATI PER FASE: i nuovi vanno in quella giusta; quelli di prima si dividono, e i doppioni si tolgono a lavoro salvato
      const all = path.join(base, 'Allegati')
      riporta({ passo: 'allegati: i PDF caricati stanno nella cartella della loro fase', ok: nomi.every((n) => fs.existsSync(path.join(all, '1-PFTE', n)) && !fs.existsSync(path.join(all, n))) })
      fs.writeFileSync(path.join(all, 'comune e2e.pdf'), 'x')
      const DIV = "const DW=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcPdfFase).contentWindow, DD=DW.document, ids=['pfte.relazione-generale','esecutivo.relazione-generale'];"
      await passo('allegati: un file di due fasi si divide, una copia per ciascuna', `${DIV}
        for(const i of ids) DW.dcScheda(i,'file','comune e2e.pdf');
        W.lvDocumenti('fase:pfte'); await w(1500);
        const detto=/stanno insieme in «Allegati»/.test(DD.body.innerText);
        B(/^Dividi per fase…/,DD).click(); await w(600); [...DD.querySelectorAll('.ehb-modal button')].find(b=>b.textContent.trim()==='Dividi').click(); await w(1200);
        const messi=ids.map(i=>DW.dcStato().stato.schede[i].file);
        DW.dcVaiALavoro(); await w(400);
        return { ok: detto && messi.join()==='1-PFTE/comune e2e.pdf,2-Esecutivo/comune e2e.pdf', dettaglio: messi.join(', ') }`)
      const ceLi = () => ['', '1-PFTE', '2-Esecutivo'].map((d) => fs.existsSync(path.join(all, d, 'comune e2e.pdf'))).join()
      riporta({ passo: 'allegati: finché non si salva, l\'originale resta', ok: ceLi() === 'true,true,true' })
      await win.webContents.executeJavaScript(`document.querySelector('.js-save-project').click()`)
      await new Promise((ok) => setTimeout(ok, 3500))
      await passo('allegati: a lavoro salvato si tolgono i doppioni', `${DIV}
        W.lvDocumenti('fase:pfte'); await w(1500);
        const b=B(/^Togli i doppioni/,DD); if(b) b.click(); await w(1200);
        const resta=!!B(/^Togli i doppioni/,DD); for(const i of ids) DW.dcScheda(i,'file',''); DW.dcVaiALavoro(); await w(400);
        return { ok: !!b && !resta }`)
      riporta({ passo: 'allegati: sul disco restano le copie delle fasi', ok: ceLi() === 'false,true,true', dettaglio: ceLi() })
      // I NUMERI DAVANTI ALLE FASI: il lavoro torna com'era con la 3.9 (disco e collegamenti senza), e si numera dal menu
      const COPPIE = [['1-PFTE', 'PFTE'], ['2-Esecutivo', 'Esecutivo']]
      for (const b of [base, all]) for (const [n, v] of COPPIE) if (fs.existsSync(path.join(b, n))) fs.renameSync(path.join(b, n), path.join(b, v))
      fs.mkdirSync(path.join(base, 'SAL')); fs.writeFileSync(path.join(base, 'SAL', 'appunti miei.txt'), 'x')
      await passo('cartelle delle fasi: quelle di un lavoro di prima si numerano dal menu', `${DIV}
        const s0=JSON.stringify(DW.dcStato().stato).replaceAll('1-PFTE','PFTE').replaceAll('2-Esecutivo','Esecutivo'), st=JSON.parse(s0);
        st.schede['pfte.grafici']={ stato:'consegnato', parti:[{codice:'T1',titolo:'Pianta',file:'PFTE/comune e2e.pdf'}], copiaConsegna:{ quando:'2026-12-01', versioneQuadra:'3.10.0', impronta:'g', cartella:'Allegati/PFTE', file:[{nome:'comune e2e.pdf'}] } };
        DW.postMessage({type:'hub:restore-state',state:st},'*'); await w(1000);
        for(const [i,n] of [[ids[0],'PFTE/comune e2e.pdf'],[ids[1],'Esecutivo/comune e2e.pdf']]) DW.dcScheda(i,'file',n);
        W.lvDocumenti('fase:pfte'); await w(1500);
        const menu=async()=>{ const b=[...DD.querySelectorAll('.ehb-testata__altro')].find(x=>x.offsetParent); b.click(); await w(300); return [...DD.querySelectorAll('.ehb-menu [role=menuitem]')].find(x=>/^Numera le cartelle/.test(x.textContent.trim())) };
        const v=await menu(); if(!v) return { ok:false, dettaglio:'manca la voce nel menu' };
        v.click(); await w(600); const elenco=DD.querySelector('.ehb-modal').innerText;
        [...DD.querySelectorAll('.ehb-modal button')].find(b=>b.textContent.trim()==='Numera e salva').click(); await w(4500);
        const messi=ids.map(i=>DW.dcStato().stato.schede[i].file), tav=DW.dcStato().stato.schede['pfte.grafici'].parti[0].file, resta=!!(await menu()); DD.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); await w(200);
        const altrove=/non c'è più|manca il file/i.test(DD.body.innerText);
        return { ok: /1-PFTE/.test(elenco) && !resta && !altrove && tav==='1-PFTE/comune e2e.pdf' && messi.join()==='1-PFTE/comune e2e.pdf,2-Esecutivo/comune e2e.pdf', dettaglio: messi.join(', ')+' · '+(DD.getElementById('dc-toast')||{}).textContent }`)
      const numerate = JSON.stringify(JSON.parse(fs.readFileSync(lavoro, 'utf8')).tools.documenti)
      riporta({ passo: 'cartelle delle fasi: numerate sul disco e nel .quadra, e quella dell\'utente resta', ok: COPPIE.every(([n, v]) => fs.existsSync(path.join(all, n, 'comune e2e.pdf')) && !fs.existsSync(path.join(all, v)) && numerate.includes(`${n}/comune e2e.pdf`)) && fs.existsSync(path.join(base, '1-PFTE')) && !fs.existsSync(path.join(base, 'PFTE')) && fs.existsSync(path.join(base, 'SAL', 'appunti miei.txt')), dettaglio: `${fs.readdirSync(base).join(', ')} · Allegati: ${fs.readdirSync(all).join(', ')}` })
      await win.webContents.executeJavaScript(`(async()=>{ ${DIV} for(const i of ids) DW.dcScheda(i,'file',''); DW.dcVaiALavoro(); await new Promise(r=>setTimeout(r,400)) })()`)
      // UN PDF AL POSTO DEI CAMPI: la relazione composta, col file scelto, si guarda e non si compila; poi si torna ai campi
      await passo('PDF esterno: spariscono i campi, l\'anteprima mostra il file, e i campi tornano', `${DIV}
        const id=ids[0], campi=()=>DD.querySelectorAll('[data-k^="cmp:"]').length, preme=async(re)=>{ B(re,DD).click(); await w(700) };
        const vede=async()=>{ await preme(/Anteprima$/); let n=0; for(let i=0;i<40&&!n;i++){ await w(250); n=DD.querySelectorAll('.ehb-anteprima__pagine canvas').length } const x=DD.querySelector('.ehb-anteprima__pagine canvas'); const largo=x?Math.round(100*x.width/x.height):0; const chiudi=DD.querySelector('[data-tipo="pdf"]'); if(chiudi) chiudi.remove(); return [n,largo] };
        DW.dcApri('doc:'+id); await w(700); const prima=campi();
        DW.dcScheda(id,'file','1-PFTE/Quadro economico.pdf'); await w(700); const colFile=campi(), a1=await vede();
        await preme(/^Togli il frontespizio/); const s1=DW.dcStato().stato.schede[id], a2=await vede();
        await preme(/^Torna ai campi di Quadra/); const dopo=campi(), resta=/Allega il PDF già pronto/.test(DD.body.innerText), s2=DW.dcStato().stato.schede[id]||{};
        DW.dcVaiALavoro(); await w(400);
        return { ok: resta && prima>0 && colFile===0 && dopo===prima && s1.esterno==='1-PFTE/Quadro economico.pdf' && !s1.file && !s2.esterno && a1[0]===2 && a2[0]===1 && a2[1]===75, dettaglio: JSON.stringify([prima,colFile,a1,a2,dopo]) }`)
    } finally { dialog.showOpenDialog = apri }
  }

  // LA DOCUMENTAZIONE FOTOGRAFICA: sei foto trascinate nella pagina (una coricata con l'EXIF che la
  // raddrizza e la posizione GPS, sul Mac anche un HEIC), ordinate, salvate, riaperte, emesse
  if (CON_DOCUMENTI) {
    let heic = ''
    if (process.platform === 'darwin') {
      const { execFileSync } = require('node:child_process')
      const da = path.join(DATI, 'prova-heic.png'), a = path.join(DATI, 'prova-heic.heic')
      try { fs.writeFileSync(da, (await win.capturePage()).toPNG()); execFileSync('/usr/bin/sips', ['-s', 'format', 'heic', da, '--out', a], { stdio: 'ignore' }); heic = fs.readFileSync(a).toString('base64') } catch { /* senza: la prova usa solo i JPEG */ }
    }
    const lavoro = path.join(cartella, fs.readdirSync(cartella).find((n) => /\.quadra$/.test(n)) || '?')
    const base = lavoro.replace(/\.quadra$/, '') + ' - Documenti', dirFoto = path.join(base, 'Allegati/Foto')
    await passo('Documenti: sei foto trascinate, ordinate, ruotate, con la didascalia', `
      W.lvDocumenti('doc:esecutivo.foto'); let fd=null;
      for(let i=0;i<40&&!fd;i++){ await w(250); fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcFotoAggiungi) }
      if(!fd) return { ok:false, dettaglio:'Documenti non si apre' };
      const DW=fd.contentWindow, DD=fd.contentDocument; await w(800);
      const jpeg=async(l,a,t)=>{ const c=DD.createElement('canvas'); c.width=l; c.height=a; const g=c.getContext('2d'); g.fillStyle=t%2?'#7a94a8':'#a89a7a'; g.fillRect(0,0,l,a); g.fillStyle='#fff'; g.font='bold '+Math.round(a/4)+'px sans-serif'; g.fillText('↑ '+t,l/8,a/2); return new Uint8Array(await (await new Promise(ok=>c.toBlob(ok,'image/jpeg',.8))).arrayBuffer()) };
      // EXIF: orientazione 6 (da girare di 90°), data dello scatto, un campo GPS
      const exif=()=>{ const t=new Uint8Array(140), v=new DataView(t.buffer); v.setUint16(0,0x4d4d); v.setUint16(2,42); v.setUint32(4,8); const c=(p,g,k,n,x,corto)=>{ v.setUint16(p,g); v.setUint16(p+2,k); v.setUint32(p+4,n); corto?v.setUint16(p+8,x):v.setUint32(p+8,x) };
        v.setUint16(8,3); c(10,0x0112,3,1,6,true); c(22,0x8769,4,1,60); c(34,0x8825,4,1,100); v.setUint16(60,1); c(62,0x9003,2,20,78); t.set(new TextEncoder().encode('2026:02:03 09:00:00'),78); v.setUint16(100,1); c(102,0x001d,2,11,120); t.set(new TextEncoder().encode('GPSSEGRETO'),120);
        const b=new Uint8Array(10+t.length); b.set([0xff,0xe1,0,8+t.length,0x45,0x78,0x69,0x66,0,0]); b.set(t,10); return b };
      const file=[]; const mis=[[3000,2000],[1500,2400],[2400,1500],[1200,1600],[1600,1200]];
      for(const [i,[l,a]] of mis.entries()){ let j=await jpeg(l,a,i+1); if(!i){ const e=exif(), x=new Uint8Array(j.length+e.length); x.set(j.subarray(0,2)); x.set(e,2); x.set(j.subarray(2),2+e.length); j=x } file.push(new DW.File([j],'Prova '+(i+1)+'.jpg',{type:'image/jpeg'})) }
      const h=${JSON.stringify(heic)}; file.push(h ? new DW.File([Uint8Array.from(atob(h),c=>c.charCodeAt(0))],'Prova 6.HEIC') : new DW.File([await jpeg(900,1200,6)],'Prova 6.jpg',{type:'image/jpeg'}));
      const d=new DW.DataTransfer(); file.forEach(x=>d.items.add(x));
      DD.querySelector('.dc-foto-zona').dispatchEvent(new DW.DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:d}));
      const foto=()=>((DW.dcStato().stato.schede['esecutivo.foto']||{}).foto||{elenco:[]}).elenco;
      for(let i=0;i<120&&foto().length<6;i++) await w(250);
      const avviso=(DD.getElementById('dc-toast')||{}).textContent||'';
      DW.dcFotoSposta('esecutivo.foto','Prova 2.jpg',-1); DW.dcFotoRuota('esecutivo.foto','Prova 5.jpg'); DW.dcFotoCampo('esecutivo.foto','Prova 2.jpg','didascalia','Prospetto di prova e2e');
      for(let i=0;i<40&&DD.querySelectorAll('.dc-foto__mini img').length<6;i++) await w(250);
      const mini=DD.querySelectorAll('.dc-foto__mini img').length, uno=foto().find(x=>x.nome==='Prova 1.jpg')||{};
      const ordine=foto().map(x=>x.nome.replace(/\\D/g,'')).join('');
      return { ok: foto().length===6 && mini===6 && ordine==='213456' && uno.data==='03/02/2026', dettaglio: foto().length+' foto, '+mini+' miniature, ordine '+ordine+', data dallo scatto '+(uno.data||'assente')+(h?', con un HEIC':'')+(foto().length===6?'':' — '+avviso) }`)
    if (process.env.E2E_FOTO) { fs.mkdirSync(process.env.E2E_FOTO, { recursive: true }); fs.writeFileSync(path.join(process.env.E2E_FOTO, 'documentazione-fotografica.png'), (await win.capturePage()).toPNG()) }
    {
      const { nativeImage } = require('electron')
      const su = fs.existsSync(dirFoto) ? fs.readdirSync(dirFoto) : []
      const primo = su.includes('Prova 1.jpg') ? fs.readFileSync(path.join(dirFoto, 'Prova 1.jpg')) : Buffer.alloc(0)
      const mis = nativeImage.createFromBuffer(primo).getSize(), senza = !primo.includes('GPSSEGRETO') && !primo.includes('Exif')
      riporta({ passo: 'Documenti: le copie delle foto in «Allegati/Foto», ridotte, dritte, senza GPS', ok: su.length === 6 && senza && mis.height === 2000 && mis.width < 2000,
        dettaglio: `${su.length} file, la prima ${mis.width}×${mis.height}${senza ? ', senza metadati' : ', COI METADATI'}` })
    }
    await passo('Documenti: salva e riapri, le foto tornano; quella tolta dalla cartella si segnala', `
      await window.__quadraSalva(); await w(500);
      const r=await window.ehubNative.recenti(); const p=r[0].percorso;
      W.lvApriLavoro(p); await w(4000);
      await window.ehubNative.documenti('elenca-foto',{progetto:p});
      W.lvDocumenti('doc:esecutivo.foto'); await w(1500);
      const DW=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcFotoAggiungi).contentWindow;
      const e=((DW.dcStato().stato.schede['esecutivo.foto']||{}).foto||{elenco:[]}).elenco;
      const ordine=e.map(x=>x.nome.replace(/\\D/g,'')).join('');
      return { ok: ordine==='213456' && e[0].didascalia==='Prospetto di prova e2e' && e[4].rotazione===90, dettaglio: 'ordine '+ordine+', didascalia '+(e[0]||{}).didascalia+', rotazione '+(e[4]||{}).rotazione }`)
    const testo = fs.existsSync(lavoro) ? fs.readFileSync(lavoro, 'utf8') : ''
    riporta({ passo: 'Documenti: nel .quadra ci sono i nomi delle foto, non le foto', ok: testo.includes('Prova 1.jpg') && !/data:image\/jpeg/.test(testo), dettaglio: `${Math.round(testo.length / 1024)} kB` })
    if (fs.existsSync(path.join(dirFoto, 'Prova 3.jpg'))) fs.renameSync(path.join(dirFoto, 'Prova 3.jpg'), path.join(DATI, 'Prova 3.jpg'))
    await passo('Documenti: la foto che manca è nei controlli e nella pagina; rimessa, non più', `
      const fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcFotoAggiungi); const DW=fd.contentWindow, DD=fd.contentDocument;
      DW.dcApri('doc:esecutivo.foto'); let manca=false; for(let i=0;i<20&&!manca;i++){ await w(250); manca=!!DD.querySelector('.dc-foto.is-manca') }
      DW.dcApri('fase:esecutivo'); await w(700);
      const detto=/non c'è più in «Allegati\\/Foto» \\(Prova 3\\.jpg\\)/.test(DD.body.textContent);
      return { ok: manca && detto, dettaglio: (manca?'segnata nella pagina':'NON segnata nella pagina')+(detto?', nei controlli':', NON nei controlli') }`)
    if (fs.existsSync(path.join(DATI, 'Prova 3.jpg'))) fs.renameSync(path.join(DATI, 'Prova 3.jpg'), path.join(dirFoto, 'Prova 3.jpg'))
    await passo('Documenti: la documentazione fotografica esce nella copia di lavoro dell\'esecutivo', `
      const fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcFotoAggiungi); const DW=fd.contentWindow, DD=fd.contentDocument;
      const p=DW.dcEmetti('esecutivo',true);
      let m=null; for(let i=0;i<20&&!m;i++){ await w(200); m=DD.querySelector('.ehb-modal, [role=dialog]') }
      if(!m) return { ok:false, dettaglio:'nessuna conferma' };
      [...m.querySelectorAll('button')].find(b=>/copia di lavoro/i.test(b.textContent)).click();
      await p; await w(500);
      const e=(DW.dcStato().stato.emissioni||[]).find(x=>x.bozza&&x.fase==='esecutivo');
      const avviso=(DD.getElementById('dc-toast')||{}).textContent||'';
      window.__e2eFoto=e?{ cartella:e.cartella, file:e.elaborati.flatMap(x=>x.file).filter(n=>/fotografica/i.test(n)) }:null;
      DW.dcVaiALavoro(); await w(400);
      return { ok: !!e && window.__e2eFoto.file.length===2, dettaglio: e ? window.__e2eFoto.file.join(' + ') : avviso }`)
    {
      const x = await win.webContents.executeJavaScript('window.__e2eFoto || null')
      let pagine = 0, foto = 0, rimandi = 0, immagini = 0
      if (x) {
        const { PDFDocument, PDFName, PDFRawStream } = require(path.join(ROOT, 'node_modules/pdf-lib'))
        const di = (e) => fs.readFileSync(path.join(base, x.cartella, x.file.find((n) => n.endsWith(e))))
        const pdf = await PDFDocument.load(di('.pdf'))
        pagine = pdf.getPageCount()
        immagini = pdf.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && String(o.dict.get(PDFName.of('Subtype'))) === '/Image' && Number(String(o.dict.get(PDFName.of('Height')))) >= 900).length
        const z = await require(path.join(ROOT, 'node_modules/jszip')).loadAsync(di('.docx'))
        foto = Object.keys(z.files).filter((n) => /media\/quadra-foto-/.test(n)).length
        rimandi = ((await z.file('word/document.xml').async('string')).match(/r:embed="rIdQuadraFoto/g) || []).length
      }
      riporta({ passo: 'Documenti: PDF di quattro pagine con le sei foto, e le stesse nel Word', ok: pagine === 4 && immagini >= 5 && foto === 6 && rimandi === 6, dettaglio: `${pagine} pagine con ${immagini} immagini grandi, ${foto} foto nel Word` })
    }
  }

  // IL LAVORO IN PIÙ PERSONE: il lavoro aperto è nostro (blocco accanto al file); un collega lo
  // prende: il salvataggio non sovrascrive il suo file, si passa in sola lettura. Gli elaborati
  // si prendono in carico lo stesso (cartella «In lavorazione»), e si completano.
  {
    const lavoro = fs.readdirSync(cartella).find((n) => /\.quadra$/.test(n))
    const file = path.join(cartella, lavoro || '?')
    const fileBlocco = path.join(cartella, `.${lavoro}.blocco`)
    const nostro = fs.existsSync(fileBlocco) ? JSON.parse(fs.readFileSync(fileBlocco, 'utf8')) : null
    const adesso = new Date().toISOString()
    fs.writeFileSync(fileBlocco, JSON.stringify({ sessione: 'collega-e2e', chi: 'Collega Prova', computer: 'ALTRO-PC', da: adesso, battito: adesso }))
    const prima = fs.existsSync(file) ? fs.statSync(file).mtimeMs : 0
    const dirLav = path.join(cartella, `${(lavoro || '').replace(/\.quadra$/, '')} - Documenti`, 'In lavorazione')
    await passo('lavoro in più persone: un collega lo prende, si passa in sola lettura, il suo file non si tocca', `
      W.lvCt('rappresentante','Mario Prova ter'); await w(400);
      const p=window.__quadraSalva();
      let m=null; for(let i=0;i<30&&!m;i++){ await w(200); m=[...document.querySelectorAll('.ehb-modal, [role=dialog]')].find(x=>/passato a un collega/i.test(x.textContent)) }
      const nome=m&&/Collega Prova/.test(m.textContent);
      if(m) [...m.querySelectorAll('button')].find(b=>/Ho capito/.test(b.textContent)).click();
      await p; await w(400);
      const s=document.getElementById('sola-lettura');
      const r=s&&s.getBoundingClientRect(), davanti=!!r && s.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      const striscia=davanti && !s.hidden && /Sola lettura/.test(s.textContent) && /Collega Prova/.test(s.textContent) && /ALTRO-PC/.test(s.textContent);
      return { ok: !!m && nome && striscia, dettaglio: (m?'avvisato':'NESSUN avviso')+(striscia?', striscia «Sola lettura — Collega Prova»':', striscia assente') }`)
    const dopo = fs.existsSync(file) ? fs.statSync(file).mtimeMs : -1
    riporta({ passo: 'lavoro in più persone: il blocco era nostro, e il file del collega è intatto', ok: !!nostro && nostro.sessione !== 'collega-e2e' && prima === dopo,
      dettaglio: `${nostro ? `blocco di ${nostro.chi || '?'} su ${nostro.computer || '?'}` : 'NESSUN blocco all\'apertura'}, file ${prima === dopo ? 'non toccato' : 'SOVRASCRITTO'}` })
    await passo('lavoro in più persone: in sola lettura si prende in carico la relazione generale, Word in «In lavorazione»', `
      W.lvDocumenti('doc:pfte.relazione-generale'); let fd=null;
      for(let i=0;i<40&&!fd;i++){ await w(250); fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcCaricoPrendi) }
      if(!fd) return { ok:false, dettaglio:'Documenti non si apre' };
      const DW=fd.contentWindow, DD=fd.contentDocument; await w(800);
      const sezione=/In lavorazione/.test(DD.body.innerText) && [...DD.querySelectorAll('button')].some(b=>/Prendi in carico/.test(b.textContent));
      // «Modifica» in sola lettura rimanda alla presa in carico
      DW.dcModifica('relazione-generale','pfte.relazione-generale'); await w(300);
      const rimanda=/sola lettura/i.test((DD.getElementById('dc-toast')||{}).textContent||'');
      await DW.dcCaricoPrendi('pfte.relazione-generale'); await w(600);
      return { ok: sezione && rimanda && /in corso/.test(DD.body.innerText), dettaglio: (sezione?'sezione nella pagina':'sezione ASSENTE')+(rimanda?', «Modifica» rimanda alla presa in carico':', «Modifica» NON rimanda')+', '+(/in corso/.test(DD.body.innerText)?'in corso':'NON in corso') }`)
    const schede = fs.existsSync(dirLav) ? fs.readdirSync(dirLav) : []
    const word = schede.find((n) => /Relazione generale\.docx$/.test(n))
    const scheda = schede.find((n) => /^\..*\.json$/.test(n))
    if (word) { const t = Date.now() / 1000 + 5; fs.writeFileSync(path.join(dirLav, word.replace(/\.docx$/, '.pdf')), '%PDF-1.4 prova e2e'); fs.utimesSync(path.join(dirLav, word.replace(/\.docx$/, '.pdf')), t, t) }
    await passo('lavoro in più persone: «Completato», col PDF salvato da Word accanto', `
      const fd=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcCaricoStato);
      const DW=fd.contentWindow, DD=fd.contentDocument;
      await DW.dcCaricoStato('pfte.relazione-generale','completato'); await w(600);
      const t=DD.body.innerText;
      DW.dcVaiALavoro(); await w(300);
      return { ok: /Completato da/.test(t) && /PDF accanto/.test(t), dettaglio: (/Completato da/.test(t)?'completato':'NON completato')+(/PDF accanto/.test(t)?', PDF accanto':', PDF non visto') }`)
    const sk = scheda ? JSON.parse(fs.readFileSync(path.join(dirLav, scheda), 'utf8')) : null
    riporta({ passo: 'lavoro in più persone: la cartella «In lavorazione» sul disco', ok: !!word && fs.statSync(path.join(dirLav, word)).size > 1000 && !!sk && sk.stato === 'completato' && !!sk.base,
      dettaglio: `${word || 'NESSUN Word'}${word ? ` (${Math.round(fs.statSync(path.join(dirLav, word)).size / 1024)} kB)` : ''}, scheda ${sk ? `${sk.stato}, di ${sk.chi} su ${sk.computer}` : 'ASSENTE'}` })
    // il collega chiude: il blocco si toglie (la ripresa dopo il crash non deve trovarlo)
    try { fs.unlinkSync(fileBlocco) } catch { /* già tolto */ }
  }

  // SALVARE SENZA PERDERE NIENTE: il file cambiato da un collega, e il disco che non c'è mentre si esce
  {
    const { dialog } = require('electron'), chiedi = dialog.showMessageBox
    const lavoro = fs.readdirSync(cartella).find((n) => /\.quadra$/.test(n)), file = path.join(cartella, lavoro)
    const via = cartella + ' (scollegata)'
    // il lavoro è in sola lettura (lo aveva il collega): si riprende
    await passo('salvataggio: il collega chiude, il lavoro si riprende in modifica', `
      const s=document.getElementById('sola-lettura'); [...s.querySelectorAll('button')].find(b=>/Prendilo/.test(b.textContent)).click();
      for(let i=0;i<20;i++){ await w(200); const m=[...document.querySelectorAll('.ehb-modal')].find(x=>/Prendilo comunque|Rileggi e prendilo/.test(x.textContent)); if(m) [...m.querySelectorAll('button')].find(b=>/^(Prendilo comunque|Rileggi e prendilo)$/.test(b.textContent.trim())).click(); if(s.hidden) break }
      await w(3500);
      return { ok: s.hidden, dettaglio: s.hidden?'in modifica':'ancora in sola lettura' }`)
    // LO STORICO DEI SALVATAGGI: due salvataggi, una versione ripristinata in un file nuovo, una guardata; il lavoro resta com'è
    await passo('storico: due salvataggi, le versioni con data e importo', `
      for(const n of ['Versione prima','Versione dopo']){ W.lvCt('rappresentante',n); await w(500); if(!await window.__quadraSalva()) return { ok:false, dettaglio:'non salvato' }; await w(1100) }
      await window.openStorico(); await w(2500);
      const r=[...document.querySelectorAll('#storico-overlay .st-riga')].map(x=>x.innerText.replace(/\\s+/g,' '));
      return { ok: r.length>=2 && r.slice(0,2).every(x=>/oggi alle/.test(x) && /rev\\.\\d\\d/.test(x) && /€ [\\d.]+,\\d\\d/.test(x)), dettaglio: r.length+' versioni · '+r[0] }`)
    const intatto = fs.readFileSync(file, 'utf8')
    await passo('storico: la versione prima, ripristinata in un file nuovo', `
      document.querySelectorAll('#storico-overlay .st-riga')[1].querySelector('[data-fa=ripristina]').click(); await w(4500);
      let st=null; const f1=(e)=>{ if(e.data&&e.data.type==='app:full-state') st=e.data.state }; window.addEventListener('message',f1); f.contentWindow.postMessage({type:'hub:collect-state'},'*'); await w(1200); window.removeEventListener('message',f1);
      return { ok: !!st && st.contabilita.rappresentante==='Versione prima', dettaglio: st?st.contabilita.rappresentante:'nessuno stato' }`)
    const copie = fs.readdirSync(cartella).filter((n) => /^[^.].*\(versione del .*\.quadra$/.test(n))
    riporta({ passo: 'storico: il file nuovo è accanto, quello del lavoro è intatto', ok: copie.length === 1 && fs.readFileSync(file, 'utf8') === intatto, dettaglio: copie.join(', ') || 'NESSUN file' })
    await passo('storico: una versione si guarda in sola lettura, e si torna al lavoro', `
      await window.openStorico(${JSON.stringify(file)}); await w(1200);
      document.querySelectorAll('#storico-overlay .st-riga')[1].querySelector('[data-fa=guarda]').click();
      // guardare non è modificare: Quadra non deve chiedere di scartare niente, né andando né tornando
      let chiesto=false;
      const aspetta=async(fatto)=>{ for(let i=0;i<75&&!fatto();i++){ await w(200); const m=[...document.querySelectorAll('.ehb-modal')].find(x=>/modifiche non salvate/.test(x.textContent)); if(m){ chiesto=true; [...m.querySelectorAll('button')].find(b=>/^Scarta/.test(b.textContent.trim())).click() } } };
      await aspetta(()=>{ const x=document.getElementById('sola-lettura'); return !!x && !x.hidden && /Versione precedente/.test(x.textContent) }); await w(4000);
      const daSalvare=!!document.querySelector('.js-save-project.dirty');
      const s=document.getElementById('sola-lettura');
      const r=s&&s.getBoundingClientRect(), davanti=!!r && s.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      const striscia=davanti && !s.hidden && /Versione precedente/.test(s.textContent);
      const b=striscia && [...s.querySelectorAll('button')].find(x=>/Torna al lavoro/.test(x.textContent)); if(b) b.click(); await aspetta(()=>s.hidden); await w(4500);
      const dopo=!!document.querySelector('.js-save-project.dirty');
      return { ok: !!striscia && s.hidden && !chiesto && !daSalvare && !dopo, dettaglio: (striscia?'striscia':'striscia ASSENTE')+(s.hidden?', tornato':', NON tornato')+(chiesto?', ha CHIESTO di scartare':'')+(daSalvare||dopo?', segnato DA SALVARE':', niente da salvare') }`)
    riporta({ passo: 'storico: guardando, il file del lavoro non cambia', ok: fs.readFileSync(file, 'utf8') === intatto })
    for (const n of copie) fs.rmSync(path.join(cartella, n), { force: true })
    for (const n of fs.readdirSync(cartella)) if (/^\..*\(versione del .*\.blocco$/.test(n)) fs.rmSync(path.join(cartella, n), { force: true })
    await passo('regole dei controlli: una spenta si vede in Lavoro, e si rimette', `
      window.openRegole(); await w(300);
      const c=document.querySelector('[data-regola="computo.articoli-non-usati"]'); c.click(); await w(300); window.closeRegole();
      W.lvApri('pagina:controlli'); await w(800); const detto=/regole che lo studio ha spento/.test(D.body.innerText);
      window.openRegole(); await w(200); document.querySelector('[data-fa=fabbrica]').click(); await w(600); window.closeRegole();
      const via=!/regole che lo studio ha spento/.test(D.body.innerText);
      return { ok: detto && via, dettaglio: (detto?'detto in Lavoro':'NON detto')+(via?', rimessa':', NON rimessa') }`)
    // un collega salva mentre il nostro blocco non c'era più
    const suo = JSON.parse(fs.readFileSync(file, 'utf8')); suo.name = 'Salvato dal collega'
    fs.writeFileSync(file, JSON.stringify(suo, null, 2)); fs.rmSync(path.join(cartella, `.${lavoro}.blocco`), { force: true })
    const prima = fs.readFileSync(file, 'utf8')
    await passo('salvataggio: il file cambiato da un collega non si sovrascrive', `
      W.lvCt('rappresentante','Mario Prova quater'); await w(500);
      const p=window.__quadraSalva(); let m=null;
      for(let i=0;i<40&&!m;i++){ await w(200); m=[...document.querySelectorAll('.ehb-modal')].find(x=>/cambiato da un collega/i.test(x.textContent)) }
      if(m) [...m.querySelectorAll('button')].find(b=>/Annulla/.test(b.textContent)).click();
      const r=await p;
      return { ok: !!m && r===false && !!document.querySelector('.js-save-project.dirty'), dettaglio: m?'avvisato, resta da salvare':'NESSUN avviso' }`)
    riporta({ passo: 'salvataggio: il file del collega è intatto', ok: fs.readFileSync(file, 'utf8') === prima })
    // la cartella sparisce (NAS scollegato); si chiude la finestra e si risponde «Salva»
    fs.renameSync(cartella, via)
    dialog.showMessageBox = async () => ({ response: 0 })
    win.close()
    await passo('salvataggio: il disco non c\'è, uscendo si avvisa e Quadra resta aperto', `
      let m=null; for(let i=0;i<40&&!m;i++){ await w(200); m=[...document.querySelectorAll('.ehb-modal')].find(x=>/non è stato salvato/i.test(x.textContent)) }
      if(m) [...m.querySelectorAll('button')].find(b=>/Annulla/.test(b.textContent)).click();
      await w(1200);
      return { ok: !!m && !!document.querySelector('.js-save-project.dirty'), dettaglio: m?'avvisato, resta da salvare':'NESSUN avviso' }`)
    riporta({ passo: 'salvataggio: la finestra è aperta, e nessuna copia di nascosto', ok: !win.isDestroyed() && !fs.existsSync(cartella) })
    dialog.showMessageBox = chiedi
    fs.renameSync(via, cartella)
  }

  // la copia di recupero, poi un «crash»: si esce senza salvare
  const copia = await win.webContents.executeJavaScript('window.__quadraCopiaRecupero()')
  const file = path.join(DATI, 'recupero.quadra')
  riporta({ passo: 'copia di recupero scritta', ok: !!copia && fs.existsSync(file), dettaglio: fs.existsSync(file) ? `${Math.round(fs.statSync(file).size / 1024)} kB` : 'manca' })
  app.exit(esiti.every((e) => e.ok) ? 0 : 1)
}

async function ripresa(win, passo) {
  await passo('riavvio dopo il crash: chiede e ripristina il lavoro', `
    let m=null; for(let i=0;i<120 && !m;i++){ await w(250); m=[...document.querySelectorAll('.ehb-modal, [role=dialog]')].find(x=>/non salvato/i.test(x.textContent)) }
    if(!m) return { ok:false, dettaglio:'nessuna domanda di ripristino' };
    [...m.querySelectorAll('button')].find(b=>/Ripristina/.test(b.textContent)).click();
    await w(5000);
    // l'albero del lavoro sta nella barra laterale dell'hub: lì devono tornare computi, contratto e SAL
    const t=document.body.innerText; const sporco=!!document.querySelector('.js-save-project.dirty');
    return { ok: /SAL 1/.test(t) && /Contratto/.test(t) && sporco, dettaglio: 'lavoro ripristinato'+(sporco?', segnato da salvare':' MA non segnato da salvare') }`)
  app.exit(esiti.every((e) => e.ok) ? 0 : 1)
}

/** Un file per ogni necessità: da solo, e poi coordinato col resto (shared/lavoro/parti.ts). */
async function parti(win, passo0, foto) {
  const P = `
    const finche=async(t,n=60)=>{ for(let i=0;i<n;i++){ let r=null; try{ r=await t() }catch{ r=null } if(r) return r; await w(100) } return null };
    const L=()=>W.lvStato().lavoro, barra=()=>document.getElementById('sidebar').innerText;
    const sez=()=>[...document.querySelectorAll('.lv-sez')].map(x=>x.dataset.sez).join();
    const strumenti=()=>[...document.querySelectorAll('.rev-strumenti button')].map(x=>x.textContent.trim()).join();
    const cambia=(el,v)=>{ el.value=v; el.dispatchEvent(new (el.ownerDocument.defaultView.Event)('change',{bubbles:true})) };
    const cifra=()=>(/Corrispettivo[^\\d]*([\\d.]+,\\d\\d)/.exec(testo())||[])[1];
    const spunta=(nome,on)=>{ const e=modale().querySelector('[name="'+nome+'"]'); if(e.checked!==on) e.click() };
    const parti=()=>{ document.querySelector('.parti-file').click(); return finche(()=>modale()) };
    const Do=()=>{ const f=[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti'); return f&&f.contentDocument.body.innerText };
    const riapri=async(file)=>{ window.confirm=()=>true; window.postMessage({type:'app:apri-progetto',percorso:file},'*'); await w(2500) };
  `
  const passo = (nome, code) => passo0(nome, P + code)
  const cartella = path.join(DATI, 'file'); fs.mkdirSync(cartella, { recursive: true })
  const { dialog } = require('electron')
  let nome = ''
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: path.join(cartella, nome) })
  const salva = async (n) => { nome = n; await passo(`parti: si salva ${n}`, `const r=await window.saveProgettoQuadraAs(); await w(1500); return { ok:r!==false }`); return JSON.parse(fs.readFileSync(path.join(cartella, n), 'utf8')) }
  const nuovo = async () => {
    await win.webContents.executeJavaScript('window.onbeforeunload=null;window.confirm=()=>true;void window.newProgettoQuadra();new Promise((r)=>setTimeout(()=>{const b=[...document.querySelectorAll("button")].find((x)=>x.textContent.trim()==="Scarta");r();if(b)b.click()},400))').catch(() => undefined)
    await attendi(4000)
  }

  await passo('parti: la pagina iniziale parte dal lavoro completo', `
    const on=D.querySelector('.lv-scelta.is-on'), box=D.querySelector('.lv-vuoto__box'), n=D.querySelectorAll('.lv-scelta').length;
    const fuori=[...D.querySelectorAll('.lv-strada')].filter(x=>x.scrollHeight>x.clientHeight+2||x.getBoundingClientRect().bottom>W.innerHeight).length;
    return { ok: /Lavoro completo/.test(on.textContent) && !document.querySelector('.parti-file') && !fuori, dettaglio: n+' scelte, '+fuori+' riquadri tagliati, finestra '+W.innerWidth+'×'+W.innerHeight }`)
  await foto('parti-inizio')
  await passo('parti: solo corrispettivi', `
    await premi(/^Solo corrispettivi/); W.lvCoNuova('gara'); await finche(()=>L().parcelle?.length===1);
    cambia(D.querySelector('input[placeholder="valore €"]'),'850.000,00'); await w(200); W.lvCoTipiche('esecutivo'); await w(700); window.__c=cifra();
    const colonne=/Valore da|Nel QE/i.test(testo());
    return { ok: !!window.__c && !colonne && sez()==='corrispettivi' && !/Documenti/.test(strumenti()), dettaglio: window.__c+' · '+sez()+(colonne?' · colonne del computo':'') }`)
  await foto('parti-corrispettivi')
  const uno = await salva('Parcella.quadra')
  riporta({ passo: 'parti: nel file c\'è la scelta, e nessuna cartella accanto', ok: uno.tools.lavoro.parti.join() === 'corrispettivi' && fs.readdirSync(cartella).filter((x) => !x.startsWith('.')).length === 1, dettaglio: fs.readdirSync(cartella).join() })
  await passo('parti: si riapre sui corrispettivi, stesso totale', `
    const c=cifra(); W.lvApri('dati'); await w(300); await riapri(${JSON.stringify(path.join(cartella, 'Parcella.quadra'))}); await finche(()=>cifra());
    return { ok: cifra()===c && W.lvStato().corrente==='§corrispettivi', dettaglio: cifra()+' '+W.lvStato().corrente }`)
  await passo('parti: ＋ aggiungo il computo allo stesso file', `
    const c=cifra(); await parti(); spunta('computo',true); await premi(/^Applica$/);
    return { ok: sez()==='analisi,prezzi,computo' && cifra()===c && /Corrispettivi professionali/.test(barra()), dettaglio: sez()+' · '+cifra() }`)
  await nuovo()
  const computo = fs.readFileSync(path.join(ROOT, 'esempi/Computo-dimostrativo.xpwe'), 'utf8')
  await passo('parti: solo computo, senza contratto né contabilità', `
    await premi(/^Solo computo/); const p=testo();
    W.lvNuovoComputo(); await finche(()=>modale()); await premi(/^Crea$/); apri(${JSON.stringify(computo)}, 'c.xpwe'); W.lvImportaXpwe(); await w(1500);
    for(let i=0;i<4&&modale();i++){ const b=[...modale().querySelectorAll('button')].filter(b=>b.className.includes('accent')).pop(); if(!b) break; b.click(); await w(800) }
    return { ok: sez()==='analisi,prezzi,computo' && !/Contabilità senza computo/.test(p) && L().revisioni[0].voci.length>5 && !/→ Contratto/.test(testo()), dettaglio: sez()+' · '+L().revisioni[0].voci.length+' voci' }`)
  await foto('parti-computo')
  await passo('parti: spengo il computo: lo dice, i dati restano, e torna uguale', `
    const prima=JSON.stringify(L().revisioni); await parti(); spunta('computo',false); await premi(/^Applica$/); const avviso=modale()?.innerText||''; await premi(/^Nascondi$/);
    const nascoste=document.querySelector('.parti-nascoste')?.textContent||'', s=sez(); await parti(); spunta('computo',true); await premi(/^Applica$/);
    return { ok: /1 computo/.test(avviso) && /Computo/.test(nascoste) && s==='corrispettivi' && JSON.stringify(L().revisioni)===prima && sez().includes('computo'), dettaglio: nascoste.trim() }`)
  const solo = await salva('Computo.quadra')
  riporta({ passo: 'parti: il computo salvato ha la sua scelta', ok: solo.tools.lavoro.parti.join() === 'computo,corrispettivi', dettaglio: solo.tools.lavoro.parti.join() })
  if (CON_DOCUMENTI) {
    await passo('Documenti: un PSC in un lavoro già cominciato non toglie niente', `
      const ruoli=JSON.stringify(L().contabilita?.incarico||null); W.lvUnDocumento(); await finche(()=>modale()); campo('doc','esecutivo.psc'); const opera=!!modale().querySelector('[name=opera]'); await premi(/Apri il documento/);
      await finche(()=>/coordinamento/i.test(Do()||'')); await w(800);
      return { ok: !opera && L().revisioni.length===1 && (!L().parti || L().parti.includes('documenti')) && JSON.stringify(L().contabilita?.incarico||null)===ruoli && /Documenti/.test(strumenti()), dettaglio: strumenti()+' · incarico '+ruoli }`)
    await foto('parti-psc-coordinato')
    await nuovo()
    await passo('Documenti: un PSC da solo, senza computo', `
      await premi(/^Un documento solo/); await finche(()=>modale()); campo('doc','esecutivo.psc'); await premi(/Apri il documento/);
      await finche(()=>/coordinamento/i.test(Do()||'')); await w(1000);
      const sz=[...document.querySelectorAll('.lv-sez__t')].length; return { ok: L().parti.join()==='documenti' && !L().revisioni.length && sz===3, dettaglio: L().parti.join()+' · barra: '+[...document.querySelectorAll('.lv-sez__t')].map(x=>x.textContent.trim()).join(' | ')+' · '+[...document.querySelectorAll('.lv-nodo .rev-name')].map(x=>x.textContent.trim()).join(' | ') }`)
    await foto('parti-psc-solo')
    await passo('Documenti: il computo aggiunto dopo si unisce al PSC, con tutte le sue fasi', `
      window.launchApp('lavoro'); W.lvApri('nuovo-computo'); await finche(()=>modale()); await premi(/^Crea$/); await w(600);
      return { ok: L().revisioni.length===1 && L().parti.includes('computo') && !L().documento && sez().includes('computo') && strumenti()==='Lavoro,Documenti', dettaglio: L().parti.join()+' · '+strumenti() }`)
    await nuovo()
    await passo('Documenti: solo CSP, la notifica si può preparare; il CSE è un altro incarico', `
      const Dw=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti')?.contentWindow, titoli=()=>[...document.querySelectorAll('.lv-sez__t')].map(x=>x.textContent.trim()).join(' | '), nodi=()=>[...document.querySelectorAll('.lv-nodo .rev-name')].map(x=>x.textContent.trim()).join(' | ');
      void W.lvIniziaSicurezza(); await finche(()=>modale()); await premi(/^Crea$/); await w(600); const ruoli=L().contabilita.incarico.ruoli.join();
      window.launchApp('documenti'); await finche(()=>Dw()?.dcApri&&/progettazione/i.test(titoli())); Dw().dcApri('fase:esecutivo');
      const posso=await finche(()=>/Posso prepararli per il committente/.test(Do()||'')), prima=titoli(); Dw().dcIncluso('sicurezza.notifica',true);
      const c=await finche(()=>/Notifica preliminare/.test(nodi()));
      return { ok: ruoli==='csp' && !!posso && !!c && !/in esecuzione/i.test(prima+titoli()), dettaglio: ruoli+' · '+titoli()+' · '+nodi() }`)
    await foto('parti-csp')
  }
  app.exit(esiti.every((e) => e.ok) ? 0 : 1)
}
