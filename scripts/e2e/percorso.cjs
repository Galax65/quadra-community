/**
 * PROVA END-TO-END DI QUADRA — l'app vera (main.js, preload, hub, Lavoro),
 * pilotata come la userebbe una persona: pulsanti, finestre, file.
 *
 * Due fasi, lanciate da scripts/e2e/esegui.mjs con la stessa cartella dati:
 *  - E2E_FASE=lavoro   il percorso completo, poi la copia di recupero e un
 *                      «crash» (uscita senza salvare);
 *  - E2E_FASE=ripresa  il riavvio: deve chiedere di ripristinare, e ripristinare.
 * Ogni passo stampa una riga «E2E {json}»: nome, esito, dettagli, tempi.
 */
const { app, session } = require('electron')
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
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')

const attendi = (ms) => new Promise((r) => setTimeout(r, ms))
const esiti = []
const riporta = (e) => { esiti.push(e); console.log('E2E ' + JSON.stringify(e)) }

// il programma vero: registra i suoi IPC e apre la sua finestra
require(path.join(ROOT, 'main.js'))

app.on('browser-window-created', (_e, win) => {
  win.hide()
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
`

async function esegui(win) {
  session.defaultSession.on('will-download', (_e, item) => item.setSavePath(path.join(DATI, 'scaricati', item.getFilename())))
  // si aspetta Lavoro (al primo avvio con una cartella dati nuova ci mette un po')
  for (let i = 0; i < 60; i++) { if (await win.webContents.executeJavaScript("!![...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.lvOffDaFile)")) break; await attendi(250) }
  await attendi(1000)
  const js = (code) => win.webContents.executeJavaScript(`(async()=>{${PRE}\n${code}})()`)
  const passo = async (nome, code) => {
    const t0 = Date.now()
    try {
      const r = await js(code)
      riporta({ passo: nome, ok: !!(r && r.ok), ms: Date.now() - t0, dettaglio: r && r.dettaglio })
    } catch (err) { riporta({ passo: nome, ok: false, ms: Date.now() - t0, dettaglio: String(err && err.message || err) }) }
  }
  if (FASE === 'ripresa') return ripresa(win, passo)

  const computo = fs.readFileSync(path.join(ROOT, 'esempi/Computo-dimostrativo.xpwe'), 'utf8')

  await passo('import di un computo XPWE', `
    await premi(/Nuovo computo/); await premi(/^Crea$/);
    apri(${JSON.stringify(computo)}, 'Computo-dimostrativo.xpwe'); W.lvImportaXpwe(); await w(1500);
    const voci=D.querySelectorAll('.ehb-gr tr.ehb-gr-voce').length;
    return { ok: voci===10 && testo().includes('54.326,42'), dettaglio: voci+' voci, totale '+(testo().match(/€\\s?[\\d.]+,\\d\\d/)||[''])[0] }`)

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
    const primo=D.querySelector('.ehb-gr tr.ehb-gr-gruppo [onclick^="lvGruppo"]'); primo&&primo.click(); await w(300);
    const unoAperto=D.querySelectorAll('.ehb-gr tr.ehb-gr-voce').length;
    W.lvGruppiTutti(true); await w(300);
    const riaperte=D.querySelectorAll('.ehb-gr tr.ehb-gr-voce').length;
    return { ok: vociAperte>0 && chiuse===0 && rami>0 && unoAperto>0 && unoAperto<vociAperte && riaperte===vociAperte, dettaglio: vociAperte+' voci → chiusi '+rami+' rami → '+unoAperto+' con un ramo aperto → '+riaperte }`)

  await passo('larghezze a misura: colonna del codice ed elenco prezzi', `
    const trascina=async(m,dx)=>{ const r=m.getBoundingClientRect(); const x=r.left+r.width/2, y=r.top+r.height/2;
      m.dispatchEvent(new W.MouseEvent('mousedown',{bubbles:true,button:0,clientX:x,clientY:y}));
      D.dispatchEvent(new W.MouseEvent('mousemove',{bubbles:true,clientX:x+dx,clientY:y}));
      D.dispatchEvent(new W.MouseEvent('mouseup',{bubbles:true,clientX:x+dx,clientY:y})); await w(150) };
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
    const w3=D.querySelector('.ehb-gr th.ehb-gr-h--codice').getBoundingClientRect().width;
    W.lvPzAlterna(); await w(200);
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

  await passo('contratto e SAL: consegna, contratto al 10%, misure, emissione, certificato', `
    W.lvConsegna(); await w(500); await premi(/^Consegna$/);
    W.lvPromuovi(); await w(500); campo('ribasso','10'); await premi(/Crea il contratto/); await w(800);
    const inp=[...D.querySelectorAll('.ehb-gr td.ehb-gr-c--scrive input')][0];
    if(!inp) return { ok:false, dettaglio:'nessun campo da misurare nel SAL' };
    inp.focus(); inp.value='10'; inp.dispatchEvent(new W.Event('input',{bubbles:true})); inp.dispatchEvent(new W.Event('change',{bubbles:true})); inp.blur(); await w(700);
    W.lvEmetti(); await w(600); await premi(/^Emetti$/); await w(800);
    await premi(/Stampa/); const sel=modale().querySelector('select[name="tipo"]'); sel.value='certificato'; sel.dispatchEvent(new W.Event('change',{bubbles:true})); await premi(/^Continua$/); await w(1500);
    const fr=D.querySelector('#ehb-anteprima iframe'); const doc=fr&&fr.contentDocument; const t=doc?doc.body.innerText:'';
    D.querySelector('#ehb-anteprima [data-az="chiudi"]')?.click();
    return { ok: /Certificato di Pagamento/i.test(t) && /CERTIFICA/.test(t), dettaglio: (t.match(/la rata di[^\\n]*/)||['certificato senza importo'])[0].slice(0,80) }`)

  await passo('documenti del lavoro: verbali dai tempi, consegna in Word', `
    W.lvCt('dataConsegna','02/03/2026'); W.lvCt('giorniUtili','90'); W.lvCt('rappresentante','Mario Prova'); await w(300);
    W.lvApri('pagina:verbali'); await w(700);
    const t=testo().toLowerCase();
    W.__salvati.length=0; await W.lvDocAtto('v-consegna','docx'); await w(1000);
    const b=W.__salvati.pop();
    const ok=!!b && b.size>2000 && t.includes('documenti del lavoro') && t.includes('verbale di consegna dei lavori') && t.includes('si scrivono una volta nei dati del lavoro');
    return { ok, dettaglio: (b ? Math.round(b.size/1024)+' kB in Word' : 'nessun file Word')+' · '+((t.match(/\\d+ document[oi]/)||['pagina non aperta'])[0]) }`)

  await passo('guida: il «?» di Lavoro apre la sua sezione', `
    W.lvAiuto(); await w(500);
    const g=D.querySelector('.ehb-guide'); const t=g?g.innerText:'';
    const capitoli=g?g.querySelectorAll('.ehb-guide__nav a, .ehb-guide__nav button').length:0;
    if(g){ D.dispatchEvent(new W.KeyboardEvent('keydown',{key:'Escape',bubbles:true})); await w(200); }
    return { ok: !!g && /Opera pubblica o privata/i.test(t) && /Documenti del lavoro/i.test(t), dettaglio: g ? capitoli+' voci nell’indice' : 'la guida non si apre' }`)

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

  // la copia di recupero, poi un «crash»: si esce senza salvare
  const copia = await win.webContents.executeJavaScript('window.__quadraCopiaRecupero()')
  const file = path.join(DATI, 'recupero.quadra')
  riporta({ passo: 'copia di recupero scritta', ok: !!copia && fs.existsSync(file), dettaglio: fs.existsSync(file) ? `${Math.round(fs.statSync(file).size / 1024)} kB` : 'manca' })
  app.exit(esiti.every((e) => e.ok) ? 0 : 1)
}

async function ripresa(win, passo) {
  await passo('riavvio dopo il crash: chiede e ripristina il lavoro', `
    let m=null; for(let i=0;i<40 && !m;i++){ await w(250); m=[...document.querySelectorAll('.ehb-modal, [role=dialog]')].find(x=>/non salvato/i.test(x.textContent)) }
    if(!m) return { ok:false, dettaglio:'nessuna domanda di ripristino' };
    [...m.querySelectorAll('button')].find(b=>/Ripristina/.test(b.textContent)).click();
    await w(5000);
    // l'albero del lavoro sta nella barra laterale dell'hub: lì devono tornare computi, contratto e SAL
    const t=document.body.innerText; const sporco=!!document.querySelector('.js-save-project.dirty');
    return { ok: /SAL 1/.test(t) && /Contratto/.test(t) && sporco, dettaglio: 'lavoro ripristinato'+(sporco?', segnato da salvare':' MA non segnato da salvare') }`)
  app.exit(esiti.every((e) => e.ok) ? 0 : 1)
}
