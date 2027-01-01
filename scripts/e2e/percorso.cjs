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
// E2E_LINGUA=en-US: la prova come su un computer in un'altra lingua (i numeri si leggono sempre all'italiana)
if (process.env.E2E_LINGUA) app.commandLine.appendSwitch('lang', process.env.E2E_LINGUA)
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

// un errore nel guscio aprirebbe una finestra di Electron che ferma la prova finché qualcuno non la
// chiude: qui si scrive fra gli esiti, col punto da cui viene, e fa fallire la fase
process.on('uncaughtException', (err) => riporta({ passo: 'errore nel guscio di Quadra', ok: false, dettaglio: String(err && err.stack || err) }))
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
  if (FASE === 'studio') return studio(win, passo, foto)

  const computo = fs.readFileSync(path.join(ROOT, 'esempi/Computo-dimostrativo.xpwe'), 'utf8')

  await passo('import di un computo XPWE', `
    void W.lvNuovoComputo(); await w(500); await premi(/^Crea$/);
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

  // la finestra piccola: con l'elenco prezzi aperto il foglio tiene tutte le colonne, e dove non ci sta
  // più niente (stretta e bassa) la maniglia del pannello funziona lo stesso
  const primaPiccola = win.getSize()
  await js(`W.__pzW=D.documentElement.style.getPropertyValue('--pz-w'); D.documentElement.style.removeProperty('--pz-w'); W.lvPzAlterna(); await w(300)`)
  const fuori = [] // alte 850: sotto i 640 px utili (su Windows menu e bordi ne tolgono di più) il pannello resta di lato
  for (const [larga, alta] of [[1280, 720], [1100, 850], [1024, 850]]) {
    win.setSize(larga, alta); await attendi(400)
    fuori.push(await js(`
      const c=D.getElementById('lv-body'), max=c.getBoundingClientRect().left+c.clientWidth+1;
      return { misura:${larga}+'x'+${alta}+' (utili '+W.innerWidth+'x'+W.innerHeight+')', colonne:[...c.querySelectorAll('.ehb-gr thead th')].filter(t=>t.getBoundingClientRect().right>max).map(t=>t.textContent.trim()), prezzi:!!D.getElementById('lv-prezzi') }`))
  }
  win.setSize(1024, 680); await attendi(400)
  await passo('finestra piccola: le colonne del computo restano a schermo, il pannello si allarga a mano', `
    const casi=${JSON.stringify(fuori)};
    const pz=D.getElementById('lv-prezzi'), m=pz.querySelector('[data-ridimensiona]'), p0=pz.getBoundingClientRect().width;
    const r=m.getBoundingClientRect(), o={bubbles:true,pointerId:1,isPrimary:true,pointerType:'mouse',clientY:r.top+r.height/2}, x=r.left+r.width/2;
    m.dispatchEvent(new W.PointerEvent('pointerdown',{...o,button:0,clientX:x}));
    D.dispatchEvent(new W.PointerEvent('pointermove',{...o,clientX:x-60}));
    D.dispatchEvent(new W.PointerEvent('pointerup',{...o,clientX:x-60})); await w(150);
    const p1=pz.getBoundingClientRect().width;
    W.lvPzAlterna(); D.documentElement.style.setProperty('--pz-w', W.__pzW); await w(200);
    return { ok: casi.every(c=>c.prezzi && !c.colonne.length) && Math.abs(p1-p0-60)<3,
      dettaglio: casi.map(c=>c.misura+' '+(c.colonne.length?'FUORI: '+c.colonne.join(', '):'tutte')).join(' | ')+'; 1024x680 pannello '+Math.round(p0)+'→'+Math.round(p1)+' px' }`)
  win.setSize(...primaPiccola); await attendi(300)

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
    const dopo=D.querySelectorAll('.lv-pr__riga').length, st=area().scrollTop, alt=area().offsetHeight, sotto=corpo().offsetHeight;
    // decidendo può comparire la riga «Adesso»: in una finestra bassa quel posto lo cedono le proposte, e solo
    // se il computo è già al suo minimo (24vh); l'altezza scelta resta scritta
    const tenuta=area().style.height==='200px' && (alt===200 || (alt<200 && alt>=120 && Math.abs(sotto-H*0.24)<2));
    return { ok: conPosto && conNumero && scorre && ha<=H*0.43 && hc>=H*0.2 && pagina<=1 && computo>0 && testa<2 && dopo===prima-1 && Math.abs(st-300)<2 && tenuta,
      dettaglio: posti.join(' | ')+' — voce n. '+numero+(conNumero?'':' SENZA numero')+', finestra '+H+', proposte '+ha+', computo '+hc+' px; pagina oltre '+pagina+', computo scorso '+computo+', testa '+testa.toFixed(1)+', righe '+prima+'→'+dopo+', scorrimento '+st+', altezza '+alt+', computo dopo '+sotto }`)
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
      // un computo grande disegna solo le righe a schermo: quante voci ha lo dice la griglia
      const quante=()=>Number(D.querySelector('.ehb-gr')?.dataset.blocchi)||D.querySelectorAll('.ehb-gr tr.ehb-gr-voce').length;
      for(let i=0;i<120 && quante()<${NVOCI};i++) await w(250);
      const tImport=Math.round(performance.now()-t0);
      const t1=performance.now(); await premi(/^Categorie$/); const tVista=Math.round(performance.now()-t1-600);
      const voci=quante();
      return { ok: voci===${NVOCI} && tImport<20000, dettaglio: voci+' voci; import e schermata '+tImport+' ms; vista per categorie '+tVista+' ms' }`)
    await passo('carico: in fondo al computo le righe ci sono, si scrive una misura e si resta lì', `
      const lista=()=>D.querySelector('.lv-body'), voci=()=>W.lvStato().lavoro.revisioni.at(-1).voci, riga=(id)=>D.querySelector('tr.lv-voce[data-voce="'+id+'"]');
      W.lvOrdine('manuale'); await w(300);
      lista().scrollTop=lista().scrollHeight; await w(400); const ultima=!!riga(voci().at(-1).id), disegnate=D.querySelectorAll('.ehb-gr tr.ehb-gr-voce').length;
      const el=[...D.querySelectorAll('[data-mis-input="0:l1"]')].at(-1), id=el.closest('[data-voce]').dataset.voce; el.focus(); await w(200); const y=el.getBoundingClientRect().top;
      el.value='9'; el.dispatchEvent(new W.KeyboardEvent('keydown',{key:'Enter',bubbles:true})); await w(500);
      const a=D.activeElement, fermo=Math.abs(a.getBoundingClientRect().top-y)<3, scritta=voci().find(v=>v.id===id).misure[0].l1===9;
      const qui=a.dataset.misInput==='0:l2' && a.closest('[data-voce]').dataset.voce===id; a.blur(); D.dispatchEvent(new W.KeyboardEvent('keydown',{key:'z',ctrlKey:true,metaKey:true,bubbles:true})); await w(300);
      return { ok: ultima && scritta && fermo && qui && (${NVOCI}<=150 || disegnate<300), dettaglio: disegnate+' voci disegnate'+(ultima?'':', ultima voce NON a schermo')+(scritta?'':', misura NON scritta')+(fermo?'':', la pagina si è spostata')+(qui?'':', fuoco perso') }`)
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

  await passo('contratto e SAL: chiusura del computo, contratto al 10%, misure, emissione, certificato', `
    W.lvConsegna(); await w(500); await premi(/^Chiudi la revisione$/); await w(400); const dopo=[...D.querySelectorAll('.ehb-modal button')].find(b=>/^Più tardi$/.test(b.textContent.trim())); if(dopo){ dopo.click(); await w(300) }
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
  // le pagine da visitare: le voci fisse della barra, e in Documenti ogni documento degli elenchi di fase, coi suoi atti
  const VISITE = `
    const voci=()=>[...document.querySelectorAll('.lv-sez:not([data-sez="in-corso"]) .lv-nodo')];
    const visite=async(app)=>{ const out=[], fasi=[];
      const aree=[...document.querySelectorAll('.ehb-tab[data-tab]')].map(b=>b.dataset.tab);
      for(const t of aree){ apriTab(t); await w(300); for(const g of document.querySelectorAll('.lv-gruppo[aria-expanded="false"]')) toggleGruppo(g.dataset.gruppo);
        for(const el of voci()){ const m=/apriNodoLavoro\\('([^']*)','([^']*)','([^']*)'\\)/.exec(el.getAttribute('onclick')); if(!m||m[3]!==app) continue;
          out.push({ nome: el.querySelector('.rev-name').textContent.trim(), vai:()=>apriNodoLavoro(m[1],m[2],m[3]) }); if(el.classList.contains('lv-fase')) fasi.push(out.at(-1)) } }
      if(app!=='documenti') return out;
      const F=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcModello), D=F.contentDocument, ids=new Map(), ripete=[];
      const legge=(sel)=>[...D.querySelectorAll(sel)].map(a=>[(/doc:[^'&]+/.exec(a.getAttribute('onclick'))||[])[0], a]).filter(x=>x[0]);
      for(const f of fasi){ f.vai(); await w(350);
        for(const [id,a] of legge('tr:not(.is-escluso) a[onclick*="doc:"]')){ ids.set(id,a.textContent.trim()); if(/[0-9]+ nel lavoro/.test(a.closest('td').textContent)) ripete.push(id) } }
      for(const id of ripete){ F.contentWindow.dcApri(id); await w(200); for(const [k,a] of legge('.dc-atto a[onclick*="doc:"]')) ids.set(k,a.textContent.trim()) }
      return [...out, ...[...ids].map(([id,nome])=>({ nome, vai:()=>F.contentWindow.dcApri(id) }))] };
  `
  const SBORDA = `${VISITE}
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
    const giro=async(app,frameDi)=>{ const errori=[]; let pagine=0;
      launchApp(app); await w(1200);
      const fr=frameDi(); if(!fr) return { errori:['non si apre '+app], pagine };
      for(const v of await visite(app)){ v.vai(); await w(450); pagine++;
        errori.push(...sborda(fr.contentDocument, fr.contentWindow, app+' › '+v.nome)) }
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
      return { ok: r.pagine>${CON_DOCUMENTI ? 60 : 10} && !r.errori.length, dettaglio: r.pagine+' pagine'+(r.errori.length ? ' · '+r.errori.length+' fuori posto: '+[...new Set(r.errori)].slice(0,12).join(' | ') : ', tutte a posto') }`)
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
      const n = await win.webContents.executeJavaScript(`(async()=>{ launchApp('${app}'); await new Promise(r=>setTimeout(r,1200)); const w=(ms)=>new Promise(r=>setTimeout(r,ms)); ${VISITE} window.__visite=await visite('${app}'); return window.__visite.length })()`)
      for (let i = 0; i < n; i++) {
        const nome = await win.webContents.executeJavaScript(`(async()=>{ const v=window.__visite[${i}]; v.vai(); await new Promise(r=>setTimeout(r,900)); return v.nome })()`)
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
  await passo('i comandi stanno allo stesso posto in tutte le pagine', `${VISITE}
    const fuori=[]; let viste=0, menu=0, spiega=0; const rif={};
    for(const app of ${JSON.stringify(CON_DOCUMENTI ? ['lavoro', 'documenti'] : ['lavoro'])}){
      launchApp(app); await w(1200);
      for(const v of await visite(app)){
        v.vai(); await w(180);
        const f=[...document.querySelectorAll('iframe')].find(x=>x.offsetParent&&x.contentWindow&&(app==='lavoro'?x.contentWindow.lvOffDaFile:x.contentWindow.dcComputo)); if(!f) continue;
        const D=f.contentDocument, T=D.querySelector('.ehb-testata'); if(!T) { fuori.push('senza testata: '+v.nome.slice(0,40)); continue }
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
    return { ok: viste>${CON_DOCUMENTI ? 60 : 10} && !fuori.length && spiega===1${CON_DOCUMENTI ? ' && menu>0' : ''}, dettaglio: viste+' pagine, menu di '+menu+' voci'+(fuori.length?' — '+[...new Set(fuori)].slice(0,8).join('; '):'') }`)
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
    return { ok: !!g && /Opera pubblica o privata/i.test(t) && (${!CON_DOCUMENTI} || /Gli elaborati e gli atti/i.test(t)), dettaglio: g ? capitoli+' voci nell’indice' : 'la guida non si apre' }`)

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
  // il primo «Salva» chiede dove, come «Con nome», partendo dalla cartella dei lavori
  const primaFinestra = require('electron').dialog.showSaveDialog
  let proposto = '', risposta = { canceled: true }
  require('electron').dialog.showSaveDialog = async (_w, o) => { proposto = o.defaultPath; return risposta }
  await passo('salvataggio: il primo «Salva» annullato non salva niente', `
    const r=await window.saveProgettoQuadra(); return { ok: r===false && !!document.querySelector('.js-save-project.dirty'), dettaglio: 'resta da salvare' }`)
  riporta({ passo: 'salvataggio: la finestra parte dalla cartella dei lavori, e nessun file è nato', ok: path.dirname(proposto) === cartella && !fs.readdirSync(cartella).some((n) => /\.quadra$/.test(n)), dettaglio: path.basename(proposto) })
  risposta = { canceled: false, filePath: path.join(cartella, 'progetto-e2e.quadra') }
  await passo('lavori recenti: salva, compare nei recenti, si riapre da lì', `
    await window.__quadraSalva(); await w(500);
    const r1=await window.ehubNative.recenti();
    if(r1.length!==1) return { ok:false, dettaglio: r1.length+' recenti dopo il salvataggio' };
    W.lvApriLavoro(r1[0].percorso); await w(4000);
    window.apriTab('cantiere'); await w(400);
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
      const ri = await win.webContents.executeJavaScript('window.__e2eRi')
      // il lavoro si salva per ultimo, dopo i file spostati: su un computer carico ci mette di più
      let scritto2 = ''
      for (let i = 0; i < 60; i++) { scritto2 = fs.readFileSync(lavoro, 'utf8'); if (scritto2.includes(ri.cartella)) break; await new Promise((f) => setTimeout(f, 250)) }
      riporta({ passo: 'emissione riaperta: i file di prima in «Annullate», e il .quadra lo sa', ok: !fs.existsSync(path.join(base, em.cartella)) && fs.readdirSync(path.join(base, ri.cartella)).length === 2 && scritto2.includes(ri.cartella), dettaglio: ri.cartella })
      await foto('emissione-riaperta')
      await passo('emissione: di nuovo, con lo stesso numero, già inviata; il computo riaperto si chiude insieme', `
        const DW=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.dcEmetti).contentWindow, DD=DW.document, n=window.__e2eEm.numero;
        B(/^Emetti — emissione/,DD).click(); let m=null; for(let i=0;i<40&&!m;i++){ await w(200); m=DD.querySelector('.ehb-modal [name=inviata]') }
        const spunta=!!DD.querySelector('.ehb-modal [name=chiudi-computo]')?.checked; const chiusi=DD.querySelector('.dc-invio__campi').offsetParent===null; m.click(); await w(200); const aperti=DD.querySelector('.dc-invio__campi').offsetParent!==null;
        DD.querySelector('[name=data-emissione]').value='05/02/2026'; DD.querySelector('[name=estremi-invio]').value='PEC e2e';
        const ok=()=>[...DD.querySelectorAll('.ehb-modal button')].filter(b=>/emetti$/i.test(b.textContent.trim())).at(-1).click();
        DD.querySelector('[name=data-invio]').value='01/02/2026'; ok(); await w(500); const prima=!!DD.querySelector('.ehb-modal [name=data-invio]');
        DD.querySelector('[name=data-invio]').value=''; ok();
        let e=null; for(let i=0;i<120&&!(e&&e.consegna);i++){ await w(250); e=(DW.dcStato().stato.emissioni||[]).find(x=>x.fase==='pfte'&&!x.bozza) }
        await w(600); const sc=DW.dcStato().stato.schede['pfte.qe'], comp=W.lvStato().lavoro.revisioni.find(r=>r.id===e?.computo?.id);
        return { ok: chiusi && aperti && prima && !!e && e.numero===n && e.data==='05/02/2026' && e.consegna.data==='05/02/2026' && e.consegna.estremi==='PEC e2e' && sc.stato==='consegnato' && spunta && comp && comp.stato==='chiusa' && comp.chiusaIl==='05/02/2026', dettaglio: (spunta?'':'NON propone di chiudere il computo · ')+(comp?comp.stato+' '+(comp.chiusaIl||''):'')+' · '+(e?(DD.getElementById('dc-toast')||{}).textContent:'non emessa') }`)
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
    // l'albero del lavoro sta nella barra laterale dell'hub: lì devono tornare computi, contratto e SAL
    // una tab per volta: il contratto nella sua, i SAL in Cantiere
    const barra=()=>[...document.querySelectorAll('.lv-nodo')].map(e=>e.textContent).join(' | ');
    let t='', contratto='', cantiere=''; for(let i=0;i<120;i++){ await w(250); if(!document.querySelector('.ehb-tab[data-tab="cantiere"]')) continue;
      window.apriTab('contratto'); await w(150); contratto=barra(); window.apriTab('cantiere'); await w(150); cantiere=barra(); t=contratto+cantiere; if(/SAL 1/.test(cantiere)&&/Contratto rev/.test(contratto)) break }
    // appena tornato è già da salvare: la copia di recupero non si cancella (sotto si guarda sul disco)
    const sporco=!!document.querySelector('.js-save-project.dirty');
    return { ok: /SAL 1/.test(cantiere) && /Contratto rev/.test(contratto) && sporco, dettaglio: (/SAL 1/.test(t)?'lavoro ripristinato':'manca il SAL: '+t.slice(0,300))+(sporco?', segnato da salvare':' MA non segnato da salvare') }`)
  const copia = path.join(DATI, 'recupero.quadra')
  riporta({ passo: 'dopo il ripristino la copia di recupero è ancora sul disco', ok: fs.existsSync(copia) })
  app.exit(esiti.every((e) => e.ok) ? 0 : 1)
}

/**
 * DUE COMPUTER SULLO STESSO NAS: due copie di Quadra insieme, ognuna coi suoi dati, sulla stessa cartella.
 * «a» fa la prova e lancia «b» (E2E_RUOLO); si aspettano con dei file nella cartella «segnali».
 */
async function studio(win, passo0, foto) {
  const computo = fs.readFileSync(path.join(ROOT, 'esempi/Computo-dimostrativo.xpwe'), 'utf8')
  const RUOLO = process.env.E2E_RUOLO || 'a', NAS = process.env.E2E_NAS || path.join(DATI, 'NAS'), segnali = path.join(NAS, '..', 'segnali')
  fs.mkdirSync(NAS, { recursive: true }); fs.mkdirSync(segnali, { recursive: true })
  const segna = (s) => fs.writeFileSync(path.join(segnali, s), ''), aspetta = async (s) => { for (let i = 0; i < 400; i++) { if (fs.existsSync(path.join(segnali, s))) return; await attendi(150) } throw new Error('l\'altro computer non è arrivato a «' + s + '»') }
  const P = `
    const finche=async(t,n=100)=>{ for(let i=0;i<n;i++){ let r=null; try{ r=await t() }catch{ r=null } if(r) return r; await w(100) } return null };
    const L=()=>W.lvStato().lavoro, elenco=()=>D.getElementById('lv-elenco')?.innerText||'';
    const hub=(re)=>[...document.querySelectorAll('.ehb-modal button')].find(b=>re.test(b.textContent.trim()));
    const rilegge=async(re)=>{ for(let i=0;i<8;i++){ W.dispatchEvent(new W.Event('focus')); if(await finche(()=>re.test(elenco()),35)) return true } return false };
    const cambia=(el,v)=>{ el.value=v; el.dispatchEvent(new (el.ownerDocument.defaultView.Event)('change',{bubbles:true})) };
  `
  const passo = (nome, code) => passo0(`${RUOLO === 'a' ? 'primo' : 'secondo'} computer: ${nome}`, P + code)
  const { dialog } = require('electron')
  // i dati comuni da una parte, i lavori dall'altra, ognuno nella sua cartella
  const COMUNE = path.join(NAS, 'Condivisione', 'Quadra'), LAVORI = path.join(NAS, 'Documenti'), QUI = path.join(LAVORI, 'FSC4 appartamenti', '0-Quadra'), FILE = path.join(QUI, 'FSC4.quadra')
  for (const d of [COMUNE, QUI]) fs.mkdirSync(d, { recursive: true })
  let indicata = COMUNE
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [indicata] })
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: FILE })
  const scegliLavori = async () => { indicata = LAVORI; await passo('sceglie la cartella che contiene i lavori', `
    document.querySelector('#ms-body [data-fa=unica-scegli-lavori]').click(); await finche(()=>document.querySelector('#ms-body [data-fa=unica-lascia-lavori]')); await w(300);
    const s=await window.ehubNative.studio('stato'); return { ok: s.lavori?.cartella===${JSON.stringify(LAVORI)}, dettaglio: s.lavori?.cartella.split('/').pop() }`) }
  const scegli = (che) => passo(che, `
    await window.openStudio(); await w(400); [...document.querySelectorAll('#ms-body button')].find(b=>b.dataset.fa==='unica-scegli').click();
    const si=await finche(()=>hub(/^Usa questa cartella$/)); const t=document.querySelector('.ehb-modal').innerText; si.click();
    await finche(()=>document.querySelector('[data-fa=unica-prova]')); await w(800);
    const s=await window.ehubNative.studio('stato'); return { ok: /uno alla volta/.test(t) && !!s.unica && s.unica.parti.every(p=>p.dentro), dettaglio: s.unica&&s.unica.parti.map(p=>p.cartella.split('/').pop()).join(', ') }`)

  if (RUOLO === 'b') {
    await scegli('sceglie la stessa cartella comune, e la riconosce')
    await scegliLavori()
    await win.webContents.executeJavaScript('window.closeStudio()')
    await passo('l\'elenco dice chi ha aperto il lavoro; la rubrica è la stessa', `
      const visto=await rilegge(/aperto da/), r=JSON.parse(localStorage.getItem('quadra:rubrica')||'[]');
      return { ok: visto && /Piazza di Prova/.test(elenco()) && r.some(c=>c.nome==='Comune di Prova'), dettaglio: elenco().replace(/\\s+/g,' ').slice(0,200) }`)
    await foto('studio-elenco')
    await passo('quello aperto da un altro non si segna chiuso', `
      const r=await window.ehubNative.elencoLavori('chiudi',{ percorso: ${JSON.stringify(FILE)}, chiuso:true }); return { ok: /in modifica/.test(r.error||''), dettaglio: r.error||'SEGNATO' }`)
    await passo('aggiunge una scheda alla rubrica', `
      const r=JSON.parse(localStorage.getItem('quadra:rubrica')); localStorage.setItem('quadra:rubrica',JSON.stringify([...r,{id:'b1',genere:'impresa',nome:'Edile Finta S.r.l.',cf:'00000000002',pec:'edile@pec.prova.it'}]));
      await window.__quadraStudio.allinea(); const e=window.__quadraStudio.esito(); return { ok: !e.errore, dettaglio: e.errore||'' }`)
    segna('b-ha-letto'); await aspetta('a-ha-chiuso')
    await passo('aperto qui, il lavoro lo firma sempre lo stesso tecnico, coi suoi dati', `
      localStorage.setItem('quadra:profilo-tecnico',JSON.stringify({titolo:'ing.',nome:'Sempronio Finto',pec:'sempronio@pec.prova.it'})); await window.__quadraStudio.allinea();
      window.confirm=()=>true; window.postMessage({type:'app:apri-progetto',percorso:${JSON.stringify(FILE)}},'*'); await finche(()=>L().tecnico,80); W.lvApri('pagina:tecnico');
      await finche(()=>D.querySelector('[data-k="tec:pec"]')); await w(500); const v=D.querySelector('[data-k="tec:pec"]')?.value, sua=await finche(()=>/Carta intestata - Caio Esempio\\.docx, la carta di/.test(testo()));
      return { ok: v==='caio@pec.prova.it' && !!sua && /Chi lavora su questo computer/.test(testo()), dettaglio: String(v) }`)
    await foto('studio-tecnico-b')
    await win.webContents.executeJavaScript('window.onbeforeunload=null;void window.newProgettoQuadra();0').catch(() => undefined)
    await attendi(3500)
    await passo('chiuso il lavoro dall\'altro, si ritrova fra i chiusi', `
      const via=await (async()=>{ for(let i=0;i<8;i++){ W.dispatchEvent(new W.Event('focus')); if(await finche(()=>!/Piazza di Prova/.test(elenco()),35)) return true } return false })();
      cambia(D.querySelector('[data-k="elenco:stato"]'),'chiusi'); const ce=/Piazza di Prova/.test(elenco()) && !/aperto da/.test(elenco()); return { ok: via && ce, dettaglio: elenco().replace(/\\s+/g,' ').slice(0,160) }`)
    segna('b-pronto'); await aspetta('nas-spento')
    await passo('il NAS spento: l\'elenco è fermo, lo dice, e non si apre niente a vuoto', `
      const detto=await rilegge(/non risponde/); return { ok: detto && /Piazza di Prova/.test(elenco()) && !!D.querySelector('#lv-elenco .lv-recenti__b[disabled]'), dettaglio: elenco().replace(/\\s+/g,' ').slice(0,200) }`)
    await foto('studio-nas-spento')
    segna('b-fatto'); app.exit(esiti.every((e) => e.ok) ? 0 : 1); return
  }

  await scegli('la cartella comune, vuota: nascono dati dello studio e modelli')
  await scegliLavori()
  await foto('studio-cartella')
  riporta({ passo: 'primo computer: nella cartella comune niente lavori, in quella dei lavori niente di nuovo', ok: fs.readdirSync(COMUNE).filter((n) => !n.startsWith('.')).sort().join() === 'Modelli,Studio di Quadra' && fs.readdirSync(LAVORI).join() === 'FSC4 appartamenti', dettaglio: fs.readdirSync(COMUNE).join(', ') })
  await win.webContents.executeJavaScript('window.closeStudio()')
  await passo('un lavoro nuovo: il committente entra nella rubrica con un clic', `
    W.lvCt('privato',''); W.lvApri('dati'); await w(300); W.lvDato('oggetto','Piazza di Prova'); W.lvDato('committente','Comune di Prova'); W.lvCt('pecCommittente','comune@pec.prova.it'); await w(400);
    const riga=()=>D.querySelector('.dg-rubrica')?.innerText||'', prima=riga(); B(/Metti in rubrica/).click(); await w(400); const dopo=riga();
    return { ok: /Non è nella rubrica/.test(prima) && /Uguale alla scheda/.test(dopo), dettaglio: prima.replace(/\\s+/g,' ')+' → '+dopo.replace(/\\s+/g,' ') }`)
  await win.webContents.executeJavaScript(`[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.lvOffDaFile).contentDocument.querySelector('.dg-rubrica').scrollIntoView({block:'center'})`)
  await foto('studio-dati')
  await passo('il lavoro lo firma un altro tecnico: la scheda nasce qui, nel file va solo il nome', `
    localStorage.setItem('quadra:profilo-tecnico',JSON.stringify({titolo:'arch.',nome:'Tizio Prova',pec:'tizio@pec.prova.it',iscrizione:'11'}));
    W.lvApri('pagina:tecnico'); await finche(()=>D.querySelector('[data-k="tec:chi"]')); await w(300); cambia(D.querySelector('[data-k="tec:chi"]'),'+');
    await finche(()=>modale()); const campi=modale().querySelectorAll('input'); campi[0].value='arch.'; campi[1].value='Caio Esempio'; await premi(/^Aggiungi, firma/); await finche(()=>L().tecnico);
    cambia(D.querySelector('[data-k="tec:pec"]'),'caio@pec.prova.it'); await w(300);
    const tt=JSON.parse(localStorage.getItem('quadra:tecnici')||'[]'), mio=JSON.parse(localStorage.getItem('quadra:profilo-tecnico'));
    return { ok: L().tecnico.nome==='Caio Esempio' && L().dati.progettista==='arch. Caio Esempio' && !/caio@/.test(JSON.stringify(L())) && tt.some(t=>t.profilo.pec==='caio@pec.prova.it') && mio.pec==='tizio@pec.prova.it', dettaglio: JSON.stringify(L().tecnico)+' · qui '+mio.nome }`)
  await passo('la carta di chi firma: una copia di quella dello studio, col suo nome', `
    await finche(()=>B(/Prepara la sua carta/)); B(/Prepara la sua carta/).click(); const si=await finche(()=>/Carta intestata - Caio Esempio\\.docx, la carta di/.test(testo())); return { ok: !!si, dettaglio: D.querySelector('.lv-dati__carta')?.innerText.replace(/\\s+/g,' ') }`)
  await foto('studio-tecnico')
  {
    // la sua carta, ritoccata come farebbe in Word: la stampa deve uscire su questa
    const JSZip = require(path.join(ROOT, 'node_modules/jszip')), f = path.join(COMUNE, 'Modelli', 'Carta intestata - Caio Esempio.docx')
    const z = await JSZip.loadAsync(fs.readFileSync(f)), h = await z.file('word/header1.xml').async('string')
    z.file('word/header1.xml', h.replace('{{studio.nome}}', 'ATELIER CAIO')); fs.writeFileSync(f, await z.generateAsync({ type: 'nodebuffer' }))
  }
  await passo('la stampa esce sulla carta e coi recapiti di chi firma; con un altro tecnico, su quella dello studio', `
    const stampa=async()=>{ D.getElementById('ehb-anteprima')?.remove(); void W.lvStampa(); await finche(()=>modale()); const sel=modale().querySelector('select[name="tipo"]'); if(sel){ sel.value='computo-metrico'; sel.dispatchEvent(new W.Event('change',{bubbles:true})) } await premi(/^Continua$/); const t=await testoAnteprima(); await w(500); return t };
    W.lvNuovoComputo(); await finche(()=>modale()); await premi(/^Crea$/); await finche(()=>!modale()); apri(${JSON.stringify(computo)},'c.xpwe'); W.lvImportaXpwe(); await finche(()=>L().revisioni[0]?.voci.length); await w(300); const a=await stampa(); W.lvChiFirma(''); await w(300); const b=await stampa();
    const c=JSON.parse(localStorage.getItem('quadra:tecnici'))[0].id; W.lvChiFirma(c); await w(300); await stampa();
    return { ok: /ATELIER CAIO/.test(a) && /caio@pec/.test(a) && !/tizio@/.test(a) && !/ATELIER|caio@/.test(b) && /tizio@pec/.test(b) && L().tecnico.nome==='Caio Esempio', dettaglio: a.slice(0,160)+' ··· '+b.slice(0,160) }`)
  await foto('studio-carta')
  await win.webContents.executeJavaScript(`[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.lvOffDaFile).contentDocument.getElementById('ehb-anteprima')?.remove();0`)
  await passo('il primo «Salva» chiede dove: nella cartella di quel lavoro', `const r=await window.saveProgettoQuadra(); await window.__quadraStudio.allinea(); await w(800); return { ok: r===true, dettaglio: '' }`)
  const lavori = fs.readdirSync(QUI), riassunti = () => { try { return fs.readdirSync(path.join(COMUNE, 'Studio di Quadra', 'Elenco')) } catch { return [] } }
  riporta({ passo: 'primo computer: sul disco il lavoro, il suo riassunto e la rubrica', ok: lavori.includes('FSC4.quadra') && riassunti().length === 1 && fs.existsSync(path.join(COMUNE, 'Studio di Quadra', 'rubrica.json')), dettaglio: `${lavori.join(', ')} · ${riassunti().length} riassunto` })

  const datiB = path.join(DATI, 'secondo'); fs.mkdirSync(datiB, { recursive: true })
  const b = require('node:child_process').spawn(process.execPath, [path.join(ROOT, 'scripts/e2e/percorso.cjs')], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, E2E_DATI: datiB, E2E_RUOLO: 'b', E2E_NAS: NAS } })
  const finito = new Promise((ok) => b.on('exit', ok))
  try {
    await aspetta('b-ha-letto')
    await passo('la scheda dell\'altro arriva, e si copia nel lavoro vedendo che cosa cambia', `
      await window.__quadraStudio.allinea(); W.lvApri('dati'); await w(400); const p=W.lvRubrica('impresa'); await finche(()=>modale()); const t=modale().innerText; await premi(/^Copia nel lavoro$/); await p; await w(300);
      return { ok: /Edile Finta/.test(t) && L().dati.impresa==='Edile Finta S.r.l.' && L().contabilita.impresaPec==='edile@pec.prova.it', dettaglio: L().dati.impresa+' · '+L().contabilita.impresaPec }`)
    await passo('segna il lavoro chiuso, lo salva e lo lascia', `
      W.lvChiuso(true); await w(300); const r=await window.saveProgettoQuadra(); return { ok: r===true && L().chiuso===true, dettaglio: '' }`)
    await win.webContents.executeJavaScript('window.onbeforeunload=null;void window.newProgettoQuadra();0').catch(() => undefined)
    await attendi(3500); segna('a-ha-chiuso'); await aspetta('b-pronto')
    await passo('lo rimette in corso dall\'elenco, senza aprirlo', `
      await rilegge(/./); cambia(D.querySelector('[data-k="elenco:stato"]'),'chiusi'); await finche(()=>/Piazza di Prova/.test(elenco())); D.querySelector('#lv-elenco .ehb-icon-btn').click();
      const via=await finche(()=>/Nessun lavoro/.test(elenco())); cambia(D.querySelector('[data-k="elenco:stato"]'),'corso'); return { ok: !!via && /Piazza di Prova/.test(elenco()), dettaglio: elenco().replace(/\\s+/g,' ').slice(0,160) }`)
    for (let i = 1; i <= 80; i++) fs.writeFileSync(path.join(fs.mkdirSync(path.join(LAVORI, `Lavoro ${i}`, '0-Quadra'), { recursive: true }) && path.join(LAVORI, `Lavoro ${i}`, '0-Quadra'), `Lavoro ${i}.quadra`), JSON.stringify({ kind: 'quadra-project', v: 1, ts: Date.now() - i * 864e5, tools: { lavoro: { versione: 1, dati: { oggetto: `Manutenzione di prova n. ${i}`, committente: 'Comune di Prova', comune: i % 2 ? 'Udine' : 'Trieste' }, contabilita: { privato: i % 5 === 0 } } } }))
    await passo('ottantuno lavori: la pagina resta intera, e si cerca per parola', `
      await window.ehubNative.elencoLavori('completo'); await new Promise(r=>setTimeout(r,3100)); await rilegge(/Altri 21/); const box=D.querySelector('.lv-riprendi').getBoundingClientRect();
      const c=D.querySelector('[data-k="elenco:testo"]'); c.value='trieste prova n. 42'; c.dispatchEvent(new W.Event('input',{bubbles:true})); const n=D.querySelectorAll('#lv-elenco li').length; c.value=''; c.dispatchEvent(new W.Event('input',{bubbles:true}));
      return { ok: n===1 && D.querySelectorAll('#lv-elenco li').length===60 && box.bottom<=W.innerHeight+1, dettaglio: n+' trovato · fondo '+Math.round(box.bottom)+' su '+W.innerHeight }`)
    await foto('studio-tanti')
    fs.renameSync(NAS, NAS + '-spento'); segna('nas-spento'); await aspetta('b-fatto')
    fs.renameSync(NAS + '-spento', NAS)
  } catch (e) { riporta({ passo: 'due computer insieme', ok: false, dettaglio: String(e && e.message || e) }) }
  await Promise.race([finito, attendi(8000).then(() => b.kill())])
  for (const r of fs.readFileSync(path.join(datiB, 'esiti-studio.jsonl'), 'utf8').split('\n').filter(Boolean)) riporta(JSON.parse(r))
  app.exit(esiti.every((e) => e.ok) ? 0 : 1)
}

/** Un file per ogni necessità: da solo, e poi coordinato col resto (shared/lavoro/parti.ts). */
async function parti(win, passo0, foto) {
  const P = `
    const finche=async(t,n=60)=>{ for(let i=0;i<n;i++){ let r=null; try{ r=await t() }catch{ r=null } if(r) return r; await w(100) } return null };
    const L=()=>W.lvStato().lavoro, barra=()=>document.getElementById('sidebar').innerText;
    const sez=()=>[...document.querySelectorAll('.lv-sez')].map(x=>x.dataset.sez).join();
    const tab=()=>[...document.querySelectorAll('.ehb-tab[data-tab]')].map(x=>x.textContent.trim()).join();
    const cambia=(el,v)=>{ el.value=v; el.dispatchEvent(new (el.ownerDocument.defaultView.Event)('change',{bubbles:true})) };
    const cifra=()=>(/Corrispettivo[^\\d]*([\\d.]+,\\d\\d)/.exec(testo())||[])[1];
    const spunta=(nome,on)=>{ const e=modale().querySelector('[name="'+nome+'"]'); if(e.checked!==on) e.click() };
    const parti=()=>{ document.querySelector('.parti-file').click(); return finche(()=>modale()) };
    const Do=()=>{ const f=[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti'); return f&&f.contentDocument.body.innerText };
    const soloComputo=async(k)=>{ await premi(/^Solo computo o parcella/); await finche(()=>modale()); modale().querySelector('[value="'+k+'"]').click(); await premi(/^Continua$/) };
    const trova=()=>{ const t=document.getElementById('comandi'); return t&&!t.hidden&&t };
    // «Un documento solo…» apre «Trova»: si sceglie lì, e l'opera si chiede solo se il documento vale per tutte e due
    const unDocumento=async(k)=>{ await premi(/^Un documento solo/); await scegliDoc(k) };
    const scegliDoc=async(k)=>{ await finche(()=>trova()); [...trova().querySelectorAll('[data-az]')].find(b=>b.dataset.az===k).click(); await finche(()=>!trova()); await finche(()=>modale(),12); if(modale()?.querySelector('[name=opera]')) await premi(/Apri il documento/) };
    const scriviTrova=async(t)=>{ const q=document.getElementById('trova-q'); q.focus(); if(document.activeElement!==q) q.dispatchEvent(new Event('focus')); q.value=t; q.dispatchEvent(new Event('input',{bubbles:true})); await w(300); return [...document.querySelectorAll('#trova-sotto .cmd-riga')] };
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

  await passo('la pagina iniziale: prima i lavori, poi una domanda; al massimo sei scelte, tutte in vista', `
    const v=D.querySelector('.lv-vuoto'), scelte=[...v.querySelectorAll('button,input,select,a')].filter(x=>!x.closest('.lv-recenti,.lv-lavori__f')).map(x=>x.textContent.trim()), h=[...v.querySelectorAll('h2')].map(x=>x.textContent);
    const fuori=[...D.querySelectorAll('.lv-strada')].filter(x=>x.scrollHeight>x.clientHeight+2||x.getBoundingClientRect().bottom>W.innerHeight).length;
    return { ok: scelte.length<=6 && h.join()==='I tuoi lavori,Che cosa devi fare?' && !document.querySelector('.parti-file') && !tab() && !fuori, dettaglio: scelte.length+' scelte, '+fuori+' riquadri tagliati, finestra '+W.innerWidth+'×'+W.innerHeight }`)
  await foto('parti-inizio')
  await passo('parti: solo corrispettivi', `
    await soloComputo('parcella'); W.lvCoNuova('gara'); await finche(()=>L().parcelle?.length===1);
    cambia(D.querySelector('input[placeholder="valore €"]'),'850.000,00'); await w(200); W.lvCoTipiche('esecutivo'); await w(700); window.__c=cifra();
    const colonne=/Valore da|Nel QE/i.test(testo());
    return { ok: !!window.__c && !colonne && sez()==='corrispettivi' && !tab(), dettaglio: window.__c+' · '+sez()+(colonne?' · colonne del computo':'') }`)
  await foto('parti-corrispettivi')
  const uno = await salva('Parcella.quadra')
  riporta({ passo: 'parti: nel file c\'è la scelta, e nessuna cartella accanto', ok: uno.tools.lavoro.parti.join() === 'corrispettivi' && fs.readdirSync(cartella).filter((x) => !x.startsWith('.')).length === 1, dettaglio: fs.readdirSync(cartella).join() })
  await passo('parti: si riapre sui corrispettivi, stesso totale', `
    const c=cifra(); W.lvApri('dati'); await w(300); await riapri(${JSON.stringify(path.join(cartella, 'Parcella.quadra'))}); await finche(()=>cifra());
    return { ok: cifra()===c && W.lvStato().corrente==='§corrispettivi', dettaglio: cifra()+' '+W.lvStato().corrente }`)
  await passo('parti: ＋ aggiungo il computo allo stesso file', `
    const c=cifra(); await parti(); spunta('computo',true); await premi(/^Applica$/);
    return { ok: tab()==='Riepilogo,Progetto' && cifra()===c && /Corrispettivi professionali/.test(barra()), dettaglio: tab()+' · '+cifra() }`)
  await passo('parti: una parcella per un incarico privato, coi quattro modi e il confronto', `
    const k=(x)=>D.querySelector('[data-k="co:'+x+'"]'), metti=async(x,v)=>{ cambia(await finche(()=>k(x)),v); await w(150) }, bottone=async(re)=>{ [...D.querySelectorAll('.lv-co button')].find(b=>re.test(b.textContent.trim())).click(); await w(200) };
    const nuovaP=[...D.querySelectorAll('select.lv-co__nuova')].find(s=>[...s.options].some(o=>o.value==='privato')); cambia(nuovaP,'privato'); await finche(()=>k('r1:importo'));
    await metti('r1:descrizione','Progetto architettonico'); await metti('r1:importo','5.000,00');
    await bottone(/A percentuale$/); await metti('r2:descrizione','Direzione lavori'); await metti('r2:base','100.000'); await metti('r2:pct','4,5');
    await bottone(/A ore$/); await metti('r3:descrizione','Assistenza in cantiere'); await metti('r3:quantita','12,5'); await metti('r3:prezzo','60');
    await bottone(/A prestazione$/); await metti('r4:descrizione','Accatastamento'); await metti('r4:quantita','2'); await metti('r4:prezzo','450');
    await metti('speseImporto','300'); [...D.querySelectorAll('.lv-co label')].find(x=>/ritenuta d'acconto/.test(x.textContent)).querySelector('input').click(); await w(200);
    const conti=testo(), netto=(/Netto da pagare[^\\d]*([\\d.]+,\\d\\d)/.exec(conti)||[])[1];
    cambia([...D.querySelectorAll('.lv-co select')].find(s=>/Sì: banca/.test(s.textContent)),'si'); await w(200); [...D.querySelectorAll('.lv-co label')].find(x=>/D.M. 140/.test(x.textContent)).querySelector('input').click(); await w(200);
    await bottone(/^＋ Definitivo$/); await bottone(/^＋ Direzione lavori$/); W.lvCoRiga(3,'fuori140','1'); await w(300);
    const e=/(sotto il minimo|fra il minimo e il massimo|sopra il massimo)/.exec(testo())?.[1], larga=D.documentElement.scrollWidth-W.innerWidth;
    const ore=k('r3:quantita').getBoundingClientRect().top===k('r3:prezzo').getBoundingClientRect().top; // «ore a €/ora» su una riga
    // 5.000 + 4.500 + 750 + 900 + 300 = 11.450; cassa 458; IVA 2.619,76; ritenuta 2.290
    return { ok: netto==='12.237,76' && !!e && L().parcelle.length===2 && larga<=0 && ore, dettaglio: 'netto '+netto+' · '+e+' · sborda '+larga }`)
  await foto('parti-privata')
  await passo('parti: il confronto con i parametri, come si vede', `
    [...D.querySelectorAll('.lv-co h2')].find(x=>/^Confronto/.test(x.textContent)).scrollIntoView(); await w(300); return { ok: true, dettaglio: '' }`)
  await foto('parti-privata-confronto')
  await passo('parti: una parcella CTU, a scaglioni e a vacazioni, con spese e acconti', `
    const k=(x)=>D.querySelector('[data-k="co:'+x+'"]'), metti=async(x,v)=>{ cambia(await finche(()=>k(x)),v); await w(150) };
    cambia([...D.querySelectorAll('select.lv-co__nuova')].find(s=>[...s.options].some(o=>o.value==='ctu')),'ctu'); await finche(()=>k('r1:valore'));
    await metti('r1:descrizione','Vizi della copertura'); await metti('r1:valore','100.000');
    cambia([...D.querySelectorAll('select.lv-co__nuova')].find(s=>[...s.options].some(o=>o.value==='vacazioni')),'vacazioni'); await metti('r2:descrizione','Accesso agli atti'); await metti('r2:ore','8'); await metti('r2:giorni','2');
    await metti('eccezionalePct','10'); [...D.querySelectorAll('.lv-co button')].find(b=>/^＋ Spesa$/.test(b.textContent.trim())).click(); await metti('s1:descrizione','Prove di laboratorio'); await metti('s1:data','10/11/2026'); await metti('s1:importo','200');
    await metti('fine','01/12/2026'); await metti('acconti','500'); await w(300);
    const t=testo().replace(/\u00a0/g,' '), resta=(/Resta da ricevere[^\\d]*([\\d.]+,\\d\\d)/.exec(t)||[])[1], larga=D.documentElement.scrollWidth-W.innerWidth;
    // (4.199,93 + 58,72) + 10% di ognuno (419,99 + 5,87) = 4.684,51; + 200 = 4.884,51; cassa 195,38; IVA 1.117,58; - 500
    return { ok: resta==='5.697,47' && /11.03.2027/.test(t) && /da € 2\.798,05 a € 5\.601,81/.test(t) && !/Porta nel quadro/.test(t) && larga<=0, dettaglio: 'resta '+resta+' · sborda '+larga }`)
  await foto('parti-ctu')
  await passo('parti: la CTU, spese e riepilogo, come si vede', `
    [...D.querySelectorAll('.lv-co h2')].find(x=>/^Aumenti/.test(x.textContent)).scrollIntoView(); await w(300); return { ok: true, dettaglio: '' }`)
  await foto('parti-ctu-conti')
  if (CON_DOCUMENTI) {
    await passo('Documenti: dalla parcella CTU all\'istanza di liquidazione', `
      const Dw=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti')?.contentWindow;
      [...D.querySelectorAll('.lv-co button')].find(b=>/Istanza di liquidazione/.test(b.textContent)).click();
      const t=await finche(()=>{ const x=(Do()||'').replace(/\u00a0/g,' '); return /Istanza di liquidazione/.test(x)&&/da presentare entro il 11.03.2027/i.test(x)&&x }); await w(600);
      return { ok: !!t && L().parti.includes('documenti') && L().parcelle.filter(x=>x.ctu).length===1, dettaglio: (Dw()?.document.querySelector('.ehb-testata__s')?.textContent||'')+' · '+L().parti.join() }`)
    await foto('parti-istanza-ctu')
  }
  await nuovo()
  const computo = fs.readFileSync(path.join(ROOT, 'esempi/Computo-dimostrativo.xpwe'), 'utf8')
  await passo('parti: solo computo, senza contratto né contabilità', `
    await soloComputo('computo'); await finche(()=>modale()); await premi(/^Annulla$/); const annullato=!L().parti; await soloComputo('computo');
    await finche(()=>modale()); await premi(/^Crea$/); apri(${JSON.stringify(computo)}, 'c.xpwe'); W.lvImportaXpwe(); await w(1500);
    for(let i=0;i<4&&modale();i++){ const b=[...modale().querySelectorAll('button')].filter(b=>b.className.includes('accent')).pop(); if(!b) break; b.click(); await w(800) }
    return { ok: tab()==='Riepilogo,Progetto' && annullato && L().parti.join()==='computo,corrispettivi' && L().revisioni[0].voci.length>5 && !/→ Contratto/.test(testo()), dettaglio: tab()+' · '+L().revisioni[0].voci.length+' voci' }`)
  await foto('parti-computo')
  await passo('parti: spengo il computo: lo dice, i dati restano, e torna uguale', `
    const prima=JSON.stringify(L().revisioni); await parti(); spunta('computo',false); await premi(/^Applica$/); const avviso=modale()?.innerText||''; await premi(/^Nascondi$/);
    const nascoste=document.querySelector('.parti-nascoste')?.textContent||'', s=sez(); await parti(); spunta('computo',true); await premi(/^Applica$/);
    return { ok: /1 computo/.test(avviso) && /Computo/.test(nascoste) && s==='corrispettivi' && JSON.stringify(L().revisioni)===prima && tab()==='Riepilogo,Progetto', dettaglio: nascoste.trim() }`)
  const solo = await salva('Computo.quadra')
  riporta({ passo: 'parti: il computo salvato ha la sua scelta', ok: solo.tools.lavoro.parti.join() === 'computo,corrispettivi', dettaglio: solo.tools.lavoro.parti.join() })
  if (CON_DOCUMENTI) {
    await passo('Documenti: un PSC in un lavoro già cominciato non toglie niente', `
      const ruoli=JSON.stringify(L().contabilita?.incarico||null); W.lvUnDocumento(); await finche(()=>trova()); [...trova().querySelectorAll('[data-az]')].find(b=>b.dataset.az==='esecutivo.psc').click(); await w(500); const opera=!!modale();
      await finche(()=>/coordinamento/i.test(Do()||'')); await finche(()=>document.querySelector('.lv-nodo.is-attivo')); await w(300);
      return { ok: !opera && L().revisioni.length===1 && (!L().parti || L().parti.includes('documenti')) && JSON.stringify(L().contabilita?.incarico||null)===ruoli && !!document.querySelector('.lv-fase') && /Progetto/.test(tab()), dettaglio: tab()+' · incarico '+ruoli }`)
    await foto('parti-psc-coordinato')
    await passo('Trova: si scrive nella barra, si aggiunge e poi si apre', `
      const v='esecutivo.segnalamento', az=(r,k)=>r.flatMap(x=>[...x.querySelectorAll('[data-az]')]).find(b=>b.dataset.az===k);
      const r=await scriviTrova('segnaletca'), agg=az(r,v), sotto=document.getElementById('trova-sotto').getBoundingClientRect(), dentro=sotto.right<=innerWidth&&sotto.bottom<=innerHeight; if(!agg) return { ok:false, dettaglio:r.map(x=>x.textContent).join(' / ') };
      agg.click(); await finche(()=>/segnalamento/i.test(Do()||'')); await w(900); const chiusa=document.getElementById('trova-sotto').hidden;
      const poi=!!az(await scriviTrova('segnaletica'),'doc:'+v), cre=(await scriviTrova('CRE'))[0]?.textContent||'', vuoto=await scriviTrova('xyzzy');
      return { ok: dentro && chiusa && poi && /regolare esecuzione/i.test(cre) && !vuoto.length, dettaglio: [dentro,chiusa,poi,vuoto.length].join(' · ')+' · '+cre }`)
    await passo('Trova: come si vede sotto la barra', `const r=await scriviTrova('sicurezza'); return { ok: r.length>3, dettaglio: r.length+' risultati' }`)
    await foto('trova-barra')
    await passo('Trova: la finestra, per tipo di pratica', `
      document.getElementById('trova-q').value=''; document.getElementById('trova-q').blur(); window.apriTrova({modo:'tipo'}); await w(300); trova().querySelector('[data-tipo="g:Sicurezza"]').click(); await w(200);
      const gia=[...trova().querySelectorAll('[data-doc]')].find(x=>x.dataset.doc==='esecutivo.psc'), nuovi=[...trova().querySelectorAll('[data-doc]')].filter(x=>!x.checked&&!x.disabled).slice(0,2).map(x=>x.dataset.doc);
      for(const k of nuovi){ const c=[...trova().querySelectorAll('[data-doc]')].find(x=>x.dataset.doc===k); if(!c.checked) c.click() } const t=document.getElementById('cmd-aggiungi').textContent;
      document.getElementById('cmd-aggiungi').click(); await w(1500); window.apriTrova({modo:'tipo',tipo:'g:Sicurezza'}); await w(300);
      const ora=nuovi.every(k=>[...trova().querySelectorAll('[data-doc]')].find(x=>x.dataset.doc===k).disabled);
      return { ok: gia.checked && gia.disabled && nuovi.length===2 && /2 documenti/.test(t) && ora, dettaglio: t+' · '+nuovi.join()+' · '+[gia.checked,gia.disabled,ora].join(' · ') }`)
    await foto('trova-tipo')
    await passo('Trova: dalla A alla Z', `window.apriTrova({modo:'az'}); await w(300); const n=trova().querySelectorAll('.cmd-riga').length, senza=[...trova().querySelectorAll('.cmd-riga')].filter(r=>!r.querySelector('button')&&!r.querySelector('.cmd-no')&&!r.classList.contains('is-spenta')).length; return { ok: n>150, dettaglio: n+' voci, '+senza+' comandi' }`)
    await foto('trova-az')
    await passo('Trova: si chiude', `[...document.querySelectorAll('#cmd-q')][0].dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); await w(200); return { ok: !trova(), dettaglio: '' }`)
    const BARRA = `
      const Dw=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti').contentWindow;
      const nodi=()=>[...document.querySelectorAll('.lv-nodo')], corso=()=>[...document.querySelectorAll('[data-sez="in-corso"] .rev-name')].map(x=>x.textContent.trim());
      const esec=()=>document.querySelector('[data-sez="esecutivo"] .lv-fase__n').textContent, fatti=()=>Number(/^(\\d+)\\//.exec(esec())[1]), attivi=()=>[...document.querySelectorAll('.lv-nodo.is-attivo')].map(x=>x.textContent.replace(/\\s+/g,' ').trim());`
    await passo('le tab per area: una riga per fase col conteggio, al massimo 12 voci', BARRA + `
      window.launchApp('documenti'); Dw().dcApri('fase:esecutivo'); await w(500);
      const accesa=attivi(), conta=esec(), per=[]; let fasi=0;
      for(const t of [...document.querySelectorAll('.ehb-tab[data-tab]')].map(x=>x.dataset.tab)){ apriTab(t); await w(400); fasi+=document.querySelectorAll('.lv-fase').length; per.push(t+' '+document.querySelectorAll('#rev-list .rev-item').length) }
      apriTab('cantiere'); await w(300); apriNodoLavoro('pagina','fase:sicurezza','documenti'); await w(400); apriTab('progetto'); await w(400); apriTab('cantiere'); await w(400); const torna=attivi();
      Dw().dcApri('fase:esecutivo'); await w(400);
      return { ok: tab()==='Riepilogo,Progetto,Contratto,Cantiere,Chiusura' && fasi>=8 && per.every(x=>Number(x.split(' ')[1])<=12) && /^\\d+\\/\\d+$/.test(conta) && accesa.length===1 && /^Progetto esecutivo/.test(accesa[0]) && /Coordinamento/.test(torna[0]), dettaglio: tab()+' · '+per.join(', ')+' · accesa: '+accesa.join(' | ')+' · tornando in Cantiere: '+torna.join() }`)
    await passo('il Riepilogo: che cosa manca e a che punto sono le fasi; ogni riga porta alla sua pagina', BARRA + `
      const lav=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='lavoro').contentWindow, qd=()=>lav().document, rie=(r)=>[...qd().querySelectorAll('[data-riquadro="'+r+'"] .lv-rie__b')];
      const apre=async()=>{ apriTab('riepilogo'); await w(300); apriNodoLavoro('pagina','riepilogo','lavoro'); return finche(()=>rie('fasi').length) };
      await apre(); await w(200); const riquadri=[...qd().querySelectorAll('.lv-rie__q')].map(x=>x.dataset.riquadro), acceso=attivi(), nFasi=rie('fasi').length, conta=rie('fasi').find(x=>/esecutivo/i.test(x.textContent)).querySelector('.lv-rie__n').textContent;
      rie('fasi').find(x=>/esecutivo/i.test(x.textContent)).click(); const alla=await finche(()=>/^Progetto esecutivo/.test(attivi()[0]||'')), tabFase=document.querySelector('.ehb-tab.is-active,.ehb-tab[aria-selected="true"]')?.textContent.trim();
      await apre(); qd().querySelector('[data-riquadro="manca"] > .ehb-btn').click(); const ctrl=await finche(()=>lav().lvStato().corrente==='§controlli');
      const largo=qd().documentElement.scrollWidth<=qd().documentElement.clientWidth+1; window.launchApp('documenti'); Dw().dcApri('fase:esecutivo'); await finche(()=>document.querySelector('[data-sez="esecutivo"] .lv-fase__n'));
      return { ok: riquadri.includes('fasi') && riquadri.includes('manca') && acceso.length===1 && /manca/.test(acceso[0]) && !!alla && tabFase==='Progetto' && !!ctrl && largo && /pronti su/.test(conta), dettaglio: riquadri.join()+' · '+nFasi+' fasi · esecutivo '+conta+' → tab '+tabFase+' · controlli '+!!ctrl }`)
    await passo('«Aperti di recente»: il documento aperto c\'è, pronto se ne va e il conteggio sale; la ✕ lo toglie', BARRA + `
      Dw().dcApri('doc:esecutivo.manutenzione'); const c=await finche(()=>corso().some(x=>/manutenzione/i.test(x))), acceso=attivi(), prima=fatti();
      Dw().dcScheda('esecutivo.manutenzione','stato','pronto'); const via=await finche(()=>!corso().some(x=>/manutenzione/i.test(x))), dopo=fatti();
      Dw().dcScheda('esecutivo.manutenzione','stato',''); await finche(()=>corso().some(x=>/manutenzione/i.test(x)));
      const croce=()=>[...document.querySelectorAll('[data-sez="in-corso"] .lv-nodo')].find(x=>/manutenzione/i.test(x.textContent))?.querySelector('.lv-togli'); croce()?.click(); await w(200);
      Dw().dcScheda('esecutivo.manutenzione','codice','X.9'); await w(600); const tolto=!corso().some(x=>/manutenzione/i.test(x)); Dw().dcScheda('esecutivo.manutenzione','codice','');
      Dw().dcApri('fase:esecutivo'); await w(400); Dw().dcApri('doc:esecutivo.manutenzione'); const torna=await finche(()=>corso().some(x=>/manutenzione/i.test(x)));
      return { ok: !!c && !!via && tolto && !!torna && dopo===prima+1 && acceso.length===1 && /manutenzione/i.test(acceso[0]) && document.querySelectorAll('#rev-list .rev-item').length<=12, dettaglio: prima+' → '+dopo+' · '+corso().join(' | ')+' · '+nodi().length+' voci' }`)
    await foto('barra-corta')
    await nuovo()
    await passo('Documenti: un PSC da solo, senza computo', `
      await unDocumento('esecutivo.psc');
      await finche(()=>/coordinamento/i.test(Do()||'')); await w(1000);
      return { ok: L().parti.join()==='documenti' && !L().revisioni.length && !tab() && /in questo file/i.test(barra()) && /Aggiungi un altro documento/.test(barra()), dettaglio: L().parti.join()+' · '+[...document.querySelectorAll('.lv-nodo .rev-name')].map(x=>x.textContent.trim()).join(' | ') }`)
    await foto('parti-psc-solo')
    await passo('Documenti: il computo aggiunto dopo si unisce al PSC, con tutte le sue fasi', `
      window.launchApp('lavoro'); W.lvApri('nuovo-computo'); await finche(()=>modale()); await premi(/^Crea$/); await w(600);
      return { ok: L().revisioni.length===1 && L().parti.includes('computo') && !L().documento && sez().includes('computo') && /Riepilogo,Progetto/.test(tab()) && !!document.querySelector('.lv-fase'), dettaglio: L().parti.join()+' · '+tab() }`)
    await nuovo()
    await passo('Documenti: un CRE da solo, con gli importi scritti a mano', `
      const Dw=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti')?.contentWindow, titolo=()=>Dw()?.document.querySelector('.ehb-testata__s')?.textContent||'';
      const scrivi=async(k,v)=>{ const e=await finche(()=>Dw().document.querySelector('[data-k="'+k+'"]')); e.value=v; e.dispatchEvent(new (Dw().Event)('change',{bubbles:true})); await w(350) };
      await premi(/^Un documento solo/); await finche(()=>trova()); const modi=()=>[...trova().querySelectorAll('.cmd-modi button')]; modi().find(b=>/tipo di pratica/.test(b.textContent)).click(); await w(200);
      const gruppi=trova().querySelectorAll('[data-tipo^="g:"]').length, titoli=trova().querySelectorAll('[data-tipo^="t:"]').length; modi().find(b=>/A alla Z/.test(b.textContent)).click(); await w(200); await scegliDoc('chiusura.cre');
      await finche(()=>/regolare esecuzione/i.test(titolo())); await w(800);
      await scrivi('dd:contratto:base:','100.000,00'); await scrivi('dd:contratto:ribassoPct:','10'); await scrivi('dd:contratto:sicurezza:','5.000,00'); await scrivi('dd:finale:lavori:','88.500,25');
      Dw().dcImportiNuovo('certificato'); const c=await finche(()=>L().contabilita?.importiAtti?.certificati?.[0]); await w(300); await scrivi('dd:certificato:importo:'+c.id,'70.000,00');
      await scrivi('dd:finale:data:','ieri'); const rifiutata=!L().contabilita.importiAtti.finale.data;
      const x=L().contabilita.importiAtti; Dw().dcApri('doc:chiusura.cre'); await w(500); const pronto=!/oppure scrivi/.test(Do()||'');
      return { ok: gruppi===9 && titoli>=7 && x.finale.lavori===88500.25 && x.certificati[0].importo===70000 && rifiutata && pronto, dettaglio: gruppi+' gruppi · '+JSON.stringify(x) }`)
    await passo('Documenti: la pagina dei dati, come si vede', `
      const Dw=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti')?.contentWindow; Dw().dcApri('dati-documenti:cre'); await w(700); return { ok: /Stato finale/.test(Do()||''), dettaglio: '' }`)
    await foto('dati-documenti')
    await nuovo()
    await passo('Documenti: un piano particellare da solo, le particelle scritte in tabella', `
      const Dw=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti')?.contentWindow, titolo=()=>Dw()?.document.querySelector('.ehb-testata__s')?.textContent||'';
      const K='esecutivo.espropri|espropri|es-ditte', cella=(r,c)=>[...(Dw()?.document.querySelectorAll('[data-k]')||[])].find(e=>e.dataset.k==='cella:'+K+':'+r+':'+c);
      const scrivi=async(e,v)=>{ e.value=v; e.dispatchEvent(new (Dw().Event)('change',{bubbles:true})); await w(300) };
      await unDocumento('esecutivo.espropri'); await finche(()=>/particellare/i.test(titolo())); await w(800);
      const riga=['Rossi Mario','12','345','seminativo','100','150','','','non edificabile','10','','']; for(let c=0;c<riga.length;c++) if(riga[c]) await scrivi(await finche(()=>cella(0,c)),riga[c]);
      const avviso=/supera quella catastale/.test(Do()||''); await scrivi(cella(0,4),'1.000'); const tolto=!/supera quella catastale/.test(Do()||'');
      const t=[...Dw().document.querySelectorAll('textarea')].find(e=>e.dataset.k==='testo:'+K); await scrivi(t, t.value+String.fromCharCode(10)+['Verdi srl','12','346','prato','400','20','','','edificabile','100'].join(String.fromCharCode(9)));
      return { ok: avviso && tolto && cella(1,0)?.value==='Verdi srl' && cella(2,0)?.value==='' && cella(0,9)?.value==='10', dettaglio: [0,1,2].map(r=>cella(r,0)?.value).join(' / ') }`)
    await passo('Documenti: la tabella delle particelle, come si vede', `
      const Dw=[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti').contentWindow; Dw.document.querySelector('.dc-griglia').scrollIntoView({block:'center'}); await w(400); return { ok: true, dettaglio: '' }`)
    await foto('parti-espropri')
    await nuovo()
    await passo('Documenti: le interferenze da sole, e il totale nel quadro economico', `
      const Dw=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti')?.contentWindow, titolo=()=>Dw()?.document.querySelector('.ehb-testata__s')?.textContent||'';
      const K='esecutivo.interferenze|interferenze|if-tabella', area=()=>[...Dw().document.querySelectorAll('textarea')].find(e=>e.dataset.k==='testo:'+K);
      const scrivi=async(v)=>{ const e=area(); e.value=v; e.dispatchEvent(new (Dw().Event)('change',{bubbles:true})); await w(400) };
      const porta=async()=>{ const b=[...Dw().document.querySelectorAll('button')].find(x=>/quadro economico$/.test(x.textContent.trim())); b?.click(); await w(500) };
      await unDocumento('esecutivo.interferenze'); await finche(()=>/interferenze/i.test(titolo())); await w(800);
      const riga=(costo)=>['Gasdotto','Gas Prova','tav. 3','ricevuto','spostamento','nuovo tratto','10',costo].join(' | ');
      await scrivi(riga('1.500,50')); await porta(); const v=()=>(L().contabilita?.importiAtti?.qe?.righeB||[]).map(x=>x.descrizione+' '+x.valore).join('; '), prima=v();
      await scrivi(riga('2.000')); const indietro=/Nel quadro economico c'è/.test(Do()||''); await porta(); const dopo=v(); Dw().document.querySelector('.dc-griglia')?.scrollIntoView({block:'center'}); await w(300);
      return { ok: prima==='Risoluzione delle interferenze 1500.5' && indietro && dopo==='Risoluzione delle interferenze 2000', dettaglio: prima+' → '+dopo }`)
    await foto('parti-interferenze')
    await nuovo()
    await passo('Documenti: una procura da sola chiede la pratica, e resta sola nell\'elenco', `
      const Dw=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti')?.contentWindow, titolo=()=>Dw()?.document.querySelector('.ehb-testata__s')?.textContent||'';
      await unDocumento('pratica.procura'); await finche(()=>/pratica edilizia/i.test(modale()?.textContent||'') && [...document.querySelectorAll('iframe')].length && /Titolo edilizio/.test(modale().textContent)); campo('titolo','pdc'); await premi(/^Continua/);
      await finche(()=>/procura/i.test(titolo())); await w(800);
      const pr=(L().contabilita?.pratiche||[]).map(x=>x.tipo).join(), solo=!/Relazione tecnica/.test(Do()||'');
      return { ok: pr==='pdc' && !!L().contabilita.privato && solo && /trasmettere la pratica/.test(Do()||''), dettaglio: pr+' · '+titolo() }`)
    await foto('parti-procura')
    const conPratica = `
      const pratica=async(t)=>{ window.apriTrova({modo:'tipo',tipo:'t:'+t}); await w(300); const cc=[...trova().querySelectorAll('[data-doc]')], tolto=cc.find(c=>c.checked), messo=cc.find(c=>!c.checked&&!c.disabled); tolto.click(); messo.click(); document.getElementById('cmd-aggiungi').click(); await w(400); return { tolto:tolto.dataset.doc, messo:messo.dataset.doc } };
      const esito=async(t,x)=>{ const p=await finche(()=>(L().contabilita?.pratiche||[]).find(y=>y.tipo===t)); const D2=()=>[...document.querySelectorAll('iframe')].find(f=>f.dataset.app==='documenti')?.contentWindow; await finche(()=>D2().dcStato().pagina==='fase:pratica:'+p.id); await w(500);
        const st=D2().dcStato(), sc=(st.stato||st.S||st).schede||{}; return { ok: st.pagina==='fase:pratica:'+p.id && sc[x.tolto+'@'+p.id]?.incluso===false && sc[x.messo+'@'+p.id]?.incluso===true, dettaglio: st.pagina+' · senza '+x.tolto+' · con '+x.messo } };`
    await passo('Trova: una sanatoria si aggiunge al lavoro privato coi documenti spuntati', conPratica + `
      const x=await pratica('pdc-sanatoria'), r=await esito('pdc-sanatoria',x); return { ...r, ok: r.ok && L().contabilita.pratiche.length===2 }`)
    await nuovo()
    await passo('Trova: in un file vuoto la pratica avvia il lavoro privato', conPratica + `
      const x=await pratica('scia'); await finche(()=>modale()); campo('oggetto','Casa di prova'); await premi(/^Avvia/); const r=await esito('scia',x); return { ...r, ok: r.ok && !!L().contabilita.privato && L().dati.oggetto==='Casa di prova' }`)
    await foto('trova-pratica')
    await nuovo()
    await passo('Documenti: un collaudo da solo, la verifica finale e il PFTE semplificato', `
      const Dw=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti')?.contentWindow, titolo=()=>Dw()?.document.querySelector('.ehb-testata__s')?.textContent||'';
      const spunte=(re)=>[...Dw().document.querySelectorAll('tr')].filter(t=>t.querySelector('input[type=checkbox]:checked')&&re.test(t.textContent)).length;
      await unDocumento('chiusura.collaudo-certificato'); await finche(()=>/Dati per i documenti/.test(titolo())); await w(800);
      const solo=/Certificato di collaudo/.test(Do()||'');
      const sel=()=>Dw().document.querySelector('select[aria-label="Verifica finale"]'); await finche(()=>{ if(!sel()) Dw().dcApri('fase:chiusura'); return sel() }); await w(500);
      if(!sel()) return { ok:false, dettaglio:'niente scelta: '+titolo()+' · '+JSON.stringify(Dw().dcStato().pagina)+' · '+(Do()||'').slice(0,200) };
      sel().value='collaudo'; sel().dispatchEvent(new (Dw().Event)('change',{bubbles:true})); await w(500); const si=spunte(/Verbale di visita di collaudo/)===1 && spunte(/regolare esecuzione/)===0 && sel().value==='collaudo';
      sel().value='cre'; sel().dispatchEvent(new (Dw().Event)('change',{bubbles:true})); await w(500); const no=spunte(/Verbale di visita di collaudo/)===0;
      Dw().dcApri('fase:pfte'); await w(500); const c=Dw().dcPfteSemplificato(true); await w(400);
      const b=[...document.querySelectorAll('button'),...Dw().document.querySelectorAll('button')].find(x=>/^Usa il semplificato/.test(x.textContent.trim())); b?.click(); await c; await w(500);
      return { ok: solo && si && no && /PFTE semplificato/.test(Do()||'') && spunte(/Elenco dei prezzi|Elenco prezzi/i)===1, dettaglio: [solo,si,no,!!b].join(' · ')+' · '+titolo() }`)
    await foto('parti-collaudo')
    await nuovo()
    await passo('Documenti: il registro delle prove da solo, il verbale che lo legge, i beni culturali', `
      const Dw=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti')?.contentWindow, titolo=()=>Dw()?.document.querySelector('.ehb-testata__s')?.textContent||'';
      const spunte=(re)=>[...Dw().document.querySelectorAll('tr')].filter(t=>t.querySelector('input[type=checkbox]:checked')&&re.test(t.textContent)).length;
      await unDocumento('esecuzione.prove-registro'); await finche(()=>/Registro dei prelievi/.test(titolo())||/I prelievi/.test(Do()||'')); await w(800);
      const R='esecuzione.prove-registro', V='esecuzione.prelievo'; Dw().dcApri('doc:'+R); await finche(()=>/I prelievi/.test(Do()||''));
      Dw().dcCmp(R+'|prove-registro|pr-materiali','calcestruzzo | C25/30 | 30 | 400'); await w(300);
      Dw().dcCmp(R+'|prove-registro|pr-registro','1 | 02/03/2026 | C25/30 | plinti | | 2 | P1\\n2 | 05/03/2026 | C25/30 | travi | | 2 | P2'); await finche(()=>/2 prelievi su 6/.test(Do()||''));
      const conta=/2 prelievi su 6/.test(Do()||''); Dw().dcIncluso(V,true); await w(300); Dw().dcApri('doc:'+V); await finche(()=>/da un altro documento/.test(Do()||'')); const legge=/da un altro documento/.test(Do()||'') && /travi/.test(Do()||'');
      Dw().dcApri('fase:pfte'); await w(500); const c=Dw().dcBeniCulturali(); await w(400);
      const b=[...document.querySelectorAll('button'),...Dw().document.querySelectorAll('button')].find(x=>/^Progetto di restauro/.test(x.textContent.trim())); b?.click(); await c; await w(500);
      const beni=/All. II.18 art. 13/.test(Do()||'') && spunte(/Scheda tecnica del bene/)===1 && spunte(/Relazione di sostenibilit/)===0;
      return { ok: conta && legge && beni, dettaglio: [conta,legge,!!b,beni].join(' · ')+' · '+titolo() }`)
    await foto('parti-prove')
    await nuovo()
    await passo('Documenti: un quadro economico a mano, e quello della perizia accanto', `
      const Dw=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti')?.contentWindow, titolo=()=>Dw()?.document.querySelector('.ehb-testata__s')?.textContent||'';
      const campoD=(k)=>[...(Dw()?.document.querySelectorAll('[data-k]')||[])].find(e=>e.dataset.k===k), scrivi=async(k,v)=>{ const e=await finche(()=>campoD(k)); e.value=v; e.dispatchEvent(new (Dw().Event)('change',{bubbles:true})); await w(350) };
      const clic=async(t,sel)=>{ const b=await finche(()=>[...Dw().document.querySelectorAll((sel||'')+' button')].find(x=>x.textContent.trim()===t)); b.click(); await w(400) };
      await unDocumento('esecutivo.qe'); await finche(()=>/quadro economico/i.test(titolo())); await w(800); Dw().dcApri('dati-documenti'); await w(500); // tutti i dati: anche la base di gara
      await scrivi('dd:contratto:base:','100.000'); await scrivi('dd:contratto:sicurezza:','5.000'); await scrivi('dd:contratto:ribassoPct:','10');
      await clic('＋ Riga','#dd-qe'); await scrivi('qe::0:descrizione','IVA sui lavori'); await scrivi('qe::0:tipo','percentuale'); await scrivi('qe::0:valore','10');
      await clic('＋ Riga','#dd-qe'); await scrivi('qe::1:descrizione','Spese tecniche'); await scrivi('qe::1:valore','8.000,00');
      await scrivi('qe::fisso','130.000'); await clic('＋ Imprevisti per differenza','#dd-qe');
      const progetto=/130\\.000,00/.test(Dw().document.querySelector('#dd-qe')?.textContent||'');
      Dw().dcImportiNuovo('perizia'); const p=await finche(()=>L().contabilita?.importiAtti?.perizie?.[0]); await w(400); Dw().dcApri('dati-documenti:perizia'); await w(600);
      await scrivi('dd:perizia:lavori:'+p.id,'95.000'); await scrivi('qe:'+p.id+':1:valore','9.500,00');
      const a=L().contabilita.importiAtti; return { ok: progetto && a.qe.righeB[1].valore===8000 && a.perizie[0].qe.righeB[1].valore===9500 && a.qe.totaleFisso===130000, dettaglio: JSON.stringify({ progetto: a.qe, perizia: a.perizie[0].qe }).slice(0,400) }`)
    await passo('Documenti: il quadro della perizia, come si vede', `
      const Dw=[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti').contentWindow; [...Dw.document.querySelectorAll('.dc-griglia')].pop().scrollIntoView({block:'center'}); await w(400); return { ok: true, dettaglio: '' }`)
    await foto('parti-quadro-perizia')
    await passo('Documenti: lavori per categoria, e in perizia solo quella che cambia', `
      const Dw=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti')?.contentWindow, A=()=>L().contabilita.importiAtti;
      const campoD=(k)=>[...(Dw()?.document.querySelectorAll('[data-k]')||[])].find(e=>e.dataset.k===k), scrivi=async(k,v)=>{ const e=await finche(()=>campoD(k)); if(!e) throw new Error('manca il campo '+k); e.value=v; e.dispatchEvent(new (Dw().Event)('change',{bubbles:true})); await w(350) };
      const clic=async(t,sel)=>{ const b=await finche(()=>[...Dw().document.querySelectorAll((sel||'')+' button')].find(x=>x.textContent.trim()===t)); b.click(); await w(400) };
      Dw().dcApri('dati-documenti:perizia'); await w(500); const p=A().perizie[0].id;
      await clic('＋ Categoria','#dd-qe'); await clic('＋ Categoria','#dd-qe'); const [a,b]=A().categorie.map(x=>x.id);
      await scrivi('dd:categoria:nome:'+a,'Area esterna'); await scrivi('dd:categoria:importo:'+a,'60.000'); await scrivi('dd:categoria:nome:'+b,'Edificio'); await scrivi('dd:categoria:importo:'+b,'40.000');
      await scrivi('dd:categoria-perizia:importo:'+p+'|'+a,'70.000');
      const t=(Dw().document.querySelector('#dd-perizie')?.textContent||'').replace(/\u00a0/g,' '), ok=/110\.000,00/.test(t)&&/99\.000,00/.test(t)&&!campoD('dd:perizia:lordo:'+p);
      campoD('dd:categoria-perizia:importo:'+p+'|'+a).scrollIntoView({block:'center'}); await w(400);
      return { ok, dettaglio: ok ? '' : t.slice(0,600) }`)
    await foto('parti-perizia-categorie')
    await passo('Documenti: consegna parziale, giorni in più della perizia e termine', `
      const Dw=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti')?.contentWindow;
      const campoD=(k)=>[...(Dw()?.document.querySelectorAll('[data-k]')||[])].find(e=>e.dataset.k===k), scrivi=async(k,v)=>{ const e=await finche(()=>campoD(k)); if(!e) throw new Error('manca il campo '+k); e.value=v; e.dispatchEvent(new (Dw().Event)('change',{bubbles:true})); await w(350) };
      const p=L().contabilita.importiAtti.perizie[0]; await scrivi('dd:perizia:giorniAggiuntivi:'+p.id,'20'); await scrivi('dd:perizia:casoArt120:'+p.id,'1c3'); const cita=/comma 1, lettera c\\), numero 3/.test([...Dw().document.querySelectorAll('.dc-nota')].map(x=>x.textContent).join(' ')); await scrivi('dd:perizia:approvataIl:'+p.id,'01/05/2026'); await scrivi('dd:contabilita.segretarioRogante','Ada Bruni');
      Dw().dcApri('dati-documenti:consegna'); await w(500); await scrivi('dd:contabilita.dataConsegna','01/03/2026'); await scrivi('dd:contabilita.giorniUtili','100'); await scrivi('ct:consegnaMod','parziale'); await scrivi('ct:areeConsegnate','ala nord');
      const senza=/il termine non si calcola ancora/i.test(Dw().document.body.textContent); await scrivi('dd:chiusura:dataUltimaConsegna:','01/04/2026');
      const con=/30\\/07\\/2026/.test(Dw().document.body.textContent), c=L().contabilita; campoD('ct:consegnaMod').scrollIntoView({block:'center'}); await w(300);
      return { ok: senza && con && cita && c.importiAtti.perizie[0].casoArt120==='1c3' && c.consegnaMod==='parziale' && c.segretarioRogante==='Ada Bruni', dettaglio: JSON.stringify({ senza, con, mod: c.consegnaMod, giorni: c.importiAtti.perizie[0].giorniAggiuntivi }) }`)
    await foto('parti-consegna-parziale')
    await passo('Documenti: la proroga con la sua istanza', `
      const Dw=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti')?.contentWindow, campoD=(k)=>[...(Dw()?.document.querySelectorAll('[data-k]')||[])].find(e=>e.dataset.k===k), scrivi=async(k,v)=>{ const e=await finche(()=>campoD(k)); if(!e) throw new Error('manca il campo '+k); e.value=v; e.dispatchEvent(new (Dw().Event)('change',{bubbles:true})); await w(350) };
      Dw().dcTempiNuovo('proroga'); const p=await finche(()=>L().contabilita.proroghe[0]); Dw().dcApri('dati-documenti:proroga'); await w(500);
      await scrivi('dd:prg:data:'+p.id,'20/06/2026'); await scrivi('dd:prg:giorni:'+p.id,'10'); await scrivi('dd:prg:dataIstanza:'+p.id,'01/05/2026'); await scrivi('dd:prg:giorniRichiesti:'+p.id,'15');
      const avviso=/passano 50 giorni/.test(Dw().document.body.textContent), x=L().contabilita.proroghe[0]; return { ok: avviso && x.giorniRichiesti===15 && x.dataIstanza==='01/05/2026', dettaglio: JSON.stringify(x) }`)
    await foto('parti-proroga')
    await passo('Documenti: la perizia col caso della variante, come si vede', `
      const Dw=[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti').contentWindow; Dw.dcApri('dati-documenti:perizia'); await w(600); const e=[...Dw.document.querySelectorAll('[data-k]')].find(x=>x.dataset.k.startsWith('dd:perizia:casoArt120')); e.scrollIntoView({block:'center'}); await w(300); return { ok: e.value==='1c3', dettaglio: e.selectedOptions[0].textContent }`)
    await foto('parti-perizia-caso')
    await nuovo()
    await passo('Documenti: solo CSP, la notifica si può preparare; il CSE è un altro incarico', `
      const Dw=()=>[...document.querySelectorAll('iframe')].find(x=>x.dataset.app==='documenti')?.contentWindow, titoli=()=>[...document.querySelectorAll('.lv-fase .rev-name')].map(x=>x.textContent.trim()).join(' | '), nodi=()=>[...document.querySelectorAll('.lv-nodo .rev-name')].map(x=>x.textContent.trim()).join(' | ');
      void W.lvIniziaSicurezza(); await finche(()=>modale()); await premi(/^Crea$/); await w(600); const ruoli=L().contabilita.incarico.ruoli.join();
      window.launchApp('documenti'); await finche(()=>Dw()?.dcApri&&/progettazione/i.test(titoli())); Dw().dcApri('fase:esecutivo');
      const posso=await finche(()=>/Posso prepararli per il committente/.test(Do()||'')), prima=titoli(), conta=()=>Number(/\\/(\\d+)/.exec([...document.querySelectorAll('.lv-fase .lv-fase__n')].at(-1).textContent)[1]), quanti=conta(); Dw().dcIncluso('sicurezza.notifica',true); const contata=await finche(()=>conta()===quanti+1); Dw().dcApri('doc:sicurezza.notifica');
      const c=await finche(()=>/Notifica preliminare/.test(nodi()));
      return { ok: ruoli==='csp' && !!posso && !!contata && !!c && !/in esecuzione/i.test(prima+titoli()), dettaglio: ruoli+' · '+titoli()+' · '+nodi() }`)
    await foto('parti-csp')
  }
  await nuovo()
  await passo('SAL a corpo: la quota con tre decimali resta quella, e si rivede scritta', `
    W.lvNuovoComputo(); await finche(()=>modale()); await premi(/^Crea$/); apri(${JSON.stringify(computo)}, 'c.xpwe'); W.lvImportaXpwe(); await finche(()=>L().revisioni[0]?.voci.length>5); await w(500);
    for(let i=0;i<4&&modale();i++){ const b=[...modale().querySelectorAll('button')].filter(b=>b.className.includes('accent')).pop(); if(!b) break; b.click(); await w(800) }
    void W.lvModificaVoce(L().revisioni[0].voci[0].id); await finche(()=>modale()); modale().querySelector('[name="corpo"]').click(); await premi(/^Salva$/); await w(400);
    void W.lvConsegna(); await finche(()=>modale()); await premi(/^Chiudi la revisione$/); await w(400); const poi=[...D.querySelectorAll('.ehb-modal button')].find(b=>/^Più tardi$/.test(b.textContent.trim())); if(poi){ poi.click(); await w(300) }
    void W.lvPromuovi(); await finche(()=>modale()); campo('ribasso','10'); await premi(/Crea il contratto/); await w(800);
    const casella=()=>D.querySelector('input.ehb-gr-campo--pct'), visti=[], tenuti=[];
    for(const v of ['12.5','33.333']){ const c=await finche(casella); cambia(c,v); await w(500); visti.push(casella().value); tenuti.push(JSON.stringify(L()).match(/"quotaPct":([0-9.]+)/)?.[1]) }
    return { ok: visti.join()==='12.5,33.333' && tenuti.join()==='12.5,33.333', dettaglio: 'si vede '+visti.join(' e ')+' · nel lavoro '+tenuti.join(' e ') }`)
  await nuovo()
  await passo('il ferro: si riconosce dal diametro, il dubbio si chiede, le reti hanno il peso al m², il codice sta su una riga, il libretto dei ferri esce dal SAL', `
    W.lvNuovoComputo(); await finche(()=>modale()); await premi(/^Crea$/);
    void W.lvVoceLibera(); await finche(()=>modale()); campo('codice','20.3.DH2.01.B'); campo('um','kg'); campo('prezzo','2'); campo('descrizione','Acciaio B450C in barre per cemento armato'); await premi(/^Salva$/); await w(500);
    const id=L().revisioni[0].voci[0].id, casella=(k)=>D.querySelector('[data-mis-input="'+k+'"]');
    const chiede=!!await finche(()=>B(/^ferro\\?$/));
    if(!casella('0:descrizione')){ W.lvToggleMisure(id); await w(400) }
    for(const [k,v] of [['0:descrizione','#16 staffe'],['0:n','10'],['0:l1','2']]){ cambia(await finche(()=>casella(k)),v); await w(400) }
    const m=L().revisioni[0].voci[0].misure[0], peso=casella('0:h').value, daSolo=L().revisioni[0].articoli[0].ferro===true;
    const cod=D.querySelector('tr.ehb-gr-voce .ehb-gr-cod'), unaRiga=cod.getBoundingClientRect().height<26;
    B(/rete ▾/).click(); await w(300); const vr=[...D.querySelectorAll('#ehb-menu button, #ehb-menu [role="menuitem"]')].find(b=>/Ø 8 · 20x20 · 3,95/.test(b.textContent)); if(vr) vr.click(); await w(400);
    for(const [k,v] of [['1:l1','10'],['1:l2','5']]){ cambia(await finche(()=>casella(k)),v); await w(400) }
    const rete=L().revisioni[0].voci[0].misure[1], reteOk=rete&&rete.descrizione==='Rete Ø 8 20x20'&&rete.quantita===197.5;
    void W.lvVoceLibera(); await finche(()=>modale()); campo('codice','B.01'); campo('um','kg'); campo('prezzo','3'); campo('descrizione','Bulloneria zincata'); await premi(/^Salva$/); await w(500);
    const id2=L().revisioni[0].voci[1].id, cas2=()=>D.querySelector('[data-voce="'+id2+'"] [data-mis-input="0:descrizione"]'); if(!cas2()){ W.lvMisAggiungi(id2); await w(400) }
    cambia(await finche(cas2),'d16'); const domanda=!!await finche(()=>modale()&&/voce del ferro/.test(modale().textContent)); await premi(/^No$/); await w(400);
    const dubbio=domanda && L().revisioni[0].articoli[1].ferro===false && L().revisioni[0].voci[1].misure[0].descrizione==='d16';
    W.lvElimina(id2); await w(400); if(modale()) { await premi(/Elimina|Conferma|Sì/); await w(300) }
    void W.lvConsegna(); await finche(()=>modale()); await premi(/^Chiudi la revisione$/); await w(400); const poi=[...D.querySelectorAll('.ehb-modal button')].find(b=>/^Più tardi$/.test(b.textContent.trim())); if(poi){ poi.click(); await w(300) }
    void W.lvPromuovi(); await finche(()=>modale()); campo('ribasso','10'); await premi(/Crea il contratto/); await w(800);
    W.lvMisAggiungi(id); await w(400); if(!casella('0:descrizione')){ W.lvToggleMisure(id); await w(400) }
    for(const [k,v] of [['0:descrizione','Ø 8'],['0:n','100'],['0:l1','1,5']]){ cambia(await finche(()=>casella(k)),v); await w(400) }
    await premi(/Stampa/); const sel=modale().querySelector('select[name="tipo"]'); sel.value='libretto-ferri'; sel.dispatchEvent(new W.Event('change',{bubbles:true})); await premi(/^Continua$/);
    const t=await testoAnteprima(); D.querySelector('#ehb-anteprima [data-az="chiudi"]')?.click();
    const stampa=/LIBRETTO DEI FERRI/.test(t) && /Totale ferro Ø 8/.test(t) && /0,395/.test(t) && /59,25/.test(t);
    return { ok: chiede && daSolo && unaRiga && reteOk && dubbio && peso==='1,578' && m.quantita===31.56 && m.descrizione==='Ø 16 staffe' && stampa, dettaglio: (chiede?'':'NON PROPONE · ')+(daSolo?'':'NON SI SEGNA DA SOLA · ')+(unaRiga?'':'CODICE A CAPO · ')+(reteOk?'':'RETE '+JSON.stringify(rete)+' · ')+(dubbio?'':'DUBBIO NON CHIESTO · ')+'Ø 16 → '+peso+' · '+m.quantita+' kg · stampa '+(stampa?'giusta':'SBAGLIATA: '+t.slice(0,300)) }`)
  app.exit(esiti.every((e) => e.ok) ? 0 : 1)
}
