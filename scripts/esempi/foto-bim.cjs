/**
 * LE IMMAGINI DEL README per il computo dal modello: Quadra vero (main.js),
 * una cartella dati vuota, il modello dimostrativo (esempi/Modello-dimostrativo.ifc)
 * e un elenco prezzi scritto qui, con codici e prezzi inventati. Si assegnano le
 * voci dalla pagina «Modello BIM» come farebbe una persona, e si fotografano:
 *  - Docs/screenshots/modello-bim.png      la pagina del modello, per materiali
 *  - Docs/screenshots/modello-misura.png   «come si misura», con un correttivo
 *  - Docs/screenshots/modello-computo.png  le righe nate dal modello nel computo
 *  - Docs/screenshots/modello-3d.png       la vista 3D, colorata secondo il computo, con due materiali scelti
 *
 *   npm run build:web && npx electron scripts/esempi/foto-bim.cjs
 */
const { app } = require('electron')
const path = require('path')
const fs = require('fs')
const os = require('os')

const ROOT = path.resolve(__dirname, '../..')
const FOTO = path.join(ROOT, 'Docs/screenshots')
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'quadra-foto-')))
app.setPath('documents', app.getPath('userData')) // la cartella dello studio nasce qui, non nei Documenti veri
app.commandLine.appendSwitch('force-device-scale-factor', '1.5')
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
const attendi = (ms) => new Promise((r) => setTimeout(r, ms))

require(path.join(ROOT, 'main.js'))

app.on('browser-window-created', (_e, win) => {
  // una finestra nascosta o del tutto trasparente non si fotografa: si mostra senza fuoco né clic del mouse
  win.setIgnoreMouseEvents(true); win.setFocusable(false); win.showInactive(); win.webContents.setBackgroundThrottling(false)
  setImmediate(async () => {
    await win.loadFile(path.join(ROOT, 'Quadra.html'))
    win.setContentSize(1200, 721)
    foto(win).then(() => app.exit(0), async (err) => {
      console.error(err)
      if (process.env.FOTO_DEBUG) fs.writeFileSync(process.env.FOTO_DEBUG, (await win.capturePage()).toPNG())
      app.exit(1)
    })
  })
})

const PRE = `
  const w=(ms)=>new Promise(r=>setTimeout(r,ms));
  const f=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.lvBimIfc);
  const D=f.contentDocument, W=f.contentWindow;
  // la barra laterale (l'albero del lavoro) è nell'hub, fuori da Lavoro
  const lato=async(re)=>{for(const g of document.querySelectorAll('.lv-gruppo[aria-expanded="false"]')) toggleGruppo(g.dataset.gruppo); await w(300); const b=[...document.querySelectorAll('.lv-nodo')].find(x=>re.test(x.textContent)); if(!b) throw new Error('albero '+re); b.click(); await w(600)};
  const B=(re,doc)=>[...(doc||D).querySelectorAll('button')].find(b=>re.test(b.textContent.trim()));
  const modale=()=>D.querySelector('.ehb-modal, [role=dialog]');
  const campo=async(nome,val)=>{for(let i=0;i<30&&!modale();i++) await w(100); if(!modale()) throw new Error('nessuna finestra per '+nome); const e=modale().querySelector('[name="'+nome+'"]'); if(!e) throw new Error('campo '+nome); e.value=val; e.dispatchEvent(new W.Event('input',{bubbles:true})); e.dispatchEvent(new W.Event('change',{bubbles:true}))};
  const premi=async(re)=>{const b=B(re); if(!b) throw new Error('pulsante '+re); b.click(); await w(500)};
  if(!W.__foto){ W.__foto=true; W.__file=null;
    const click=W.HTMLInputElement.prototype.click;
    W.HTMLInputElement.prototype.click=function(){ if(this.type==='file'){ if(W.__file){const d=new W.DataTransfer(); d.items.add(W.__file); this.files=d.files; W.__file=null; this.dispatchEvent(new W.Event('change',{bubbles:true}))} return } return click.call(this) };
  }
  const spunta=async(testo)=>{const tr=[...D.querySelectorAll('.lv-bim-tab tr')].find(r=>r.querySelector('b')?.textContent.trim()===testo); if(!tr) throw new Error('riga '+testo); tr.querySelector('input[type=checkbox]').click(); await w(250)};
  const articolo=(codice)=>{const r=D.querySelector('.lv-pz-riga[data-codice="'+codice+'"] [onclick*="lvPzVoceDaArticolo"]'); if(!r) throw new Error('articolo '+codice); return r};
`

/** Le voci dell'elenco prezzi: codici, descrizioni e prezzi inventati. */
const ARTICOLI = [
  ['FO.01', 'm³', '165,00', 'Calcestruzzo C25/30 per strutture di fondazione'],
  ['FO.02', 'kg', '1,45', 'Acciaio in barre B450C per cemento armato'],
  ['MU.01', 'm²', '78,50', 'Muratura portante in laterizio, spessore 30 cm'],
  ['IS.01', 'm²', '62,00', 'Isolamento a cappotto in EPS, spessore 10 cm'],
  ['IN.01', 'm²', '24,00', 'Intonaco civile per interni'],
  ['TI.01', 'm²', '7,80', 'Tinteggiatura con idropittura traspirante'],
  ['PA.01', 'm²', '48,00', 'Pavimento in gres porcellanato'],
  ['SE.01', 'cad', '420,00', 'Porta interna in legno tamburato'],
]

async function foto(win) {
  for (let i = 0; i < 80; i++) { if (await win.webContents.executeJavaScript("!![...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.lvBimIfc)")) break; await attendi(250) }
  await attendi(1200)
  const js = (code) => win.webContents.executeJavaScript(`(async()=>{${PRE}\n${code}})()`)
  // l'avviso dell'hub all'avvio (build non firmata) non va nelle immagini
  const scatta = async (nome) => { await win.webContents.executeJavaScript("document.querySelectorAll('.hub-toast,#hub-toast').forEach(e=>e.remove()); document.querySelectorAll('iframe').forEach(f=>{const t=f.contentDocument&&f.contentDocument.getElementById('lv-toast'); if(t) t.hidden=true})"); win.webContents.invalidate(); await attendi(700); fs.writeFileSync(path.join(FOTO, nome), (await win.capturePage()).toPNG()); console.log('✓', nome) }
  const ifc = fs.readFileSync(path.join(ROOT, 'esempi/Modello-dimostrativo.ifc'), 'utf8')

  // un computo, l'elenco prezzi, il modello
  await js(`
    W.lvDato('oggetto','Nuova sede della biblioteca comunale'); W.lvDato('comune','Borgo di Prova'); W.lvDato('committente','Comune di Borgo di Prova'); await w(300);
    W.lvNuovoComputo(); await w(800); await premi(/^Crea$/); await w(400);
    await lato(/Elenco prezzi del lavoro/);
    const revId=D.querySelector('[onclick^="lvElNuovo"]').getAttribute('onclick').match(/lvElNuovo\\('([^']+)'/)[1]; W.__rev=revId;
    for (const [c,u,p,d] of ${JSON.stringify(ARTICOLI)}) { const x=W.lvElNuovo(revId); await w(300); await campo('codice',c); await campo('um',u); await campo('prezzo',p); await campo('descrizione',d); await premi(/^Salva$/); await x; await w(150) }
    await lato(/Modello BIM/);
    W.__file=new W.File([${JSON.stringify(ifc)}],'Modello-dimostrativo.ifc'); W.lvBimIfc(); for(let i=0;i<60&&!D.querySelector('.lv-bim-tab');i++) await w(250); await w(500);
  `)

  /** Assegna una voce a un materiale (o a più): spunta, ＋ sull'articolo, la finestra «come si misura». */
  const assegna = (materiali, codice, campi, fotoFinestra) => js(`
    W.lvBimNessuno(); await w(200);
    for (const m of ${JSON.stringify(materiali)}) await spunta(m);
    W.lvBimAssegna(); await w(500);
    W.lvPzScheda('progetto'); await w(300);
    articolo(${JSON.stringify(codice)}).click(); await w(500);
    for (const [k,v] of ${JSON.stringify(Object.entries(campi))}) await campo(k,v);
    ${fotoFinestra ? 'return "finestra"' : 'await premi(/Crea la voce/); W.lvBimAssegnaFine(); await w(300)'}
  `)

  await assegna(['Calcestruzzo C25/30'], 'FO.01', { m1: 'strato-volume' })
  await assegna(['Calcestruzzo C25/30'], 'FO.02', { m1: 'strato-volume', k: '100', nota: '100 kg di ferro per m³ di calcestruzzo' }, true)
  await scatta('modello-misura.png')
  await js(`await premi(/Crea la voce/); W.lvBimAssegnaFine(); await w(300)`)
  await assegna(['Laterizio portante'], 'MU.01', { m1: 'strato-area' })
  await assegna(['Isolante EPS'], 'IS.01', { m1: 'strato-area' })
  await assegna(['Intonaco interno'], 'IN.01', { m1: 'strato-area' })
  await assegna(['Pavimento in gres'], 'PA.01', { m1: 'strato-area' })

  // la pagina del modello: per materiali, con le voci e lo stato
  await js(`W.lvBimNessuno(); W.lvPzChiudi && W.lvPzChiudi(); await w(200); await spunta('Intonaco esterno'); await spunta('Tegole in laterizio'); D.querySelector('.lv-bim-memoria')?.removeAttribute('open'); await w(300)`)
  await scatta('modello-bim.png')

  // la vista 3D: i colori del computo, i due materiali scelti accesi
  await js(`W.lvBim3d(); for(let i=0;i<80&&!D.querySelector('#lv-bim-3d-posto canvas');i++) await w(250); await w(4500); D.getElementById('lv-bim-3d-posto').scrollIntoView({block:'start'}); D.querySelector('.lv-body').scrollTop-=150; await w(300)`)
  await scatta('modello-3d.png')
  await js(`W.lvBim3d(); await w(300)`)

  // le righe nel computo: la voce del ferro, con il volume in PAR.UG. e il correttivo in H/PESO
  await js(`
    W.lvBimNessuno(); await w(200);
    W.lvApri(W.__rev); await w(800);
    const v=[...D.querySelectorAll('[data-voce]')].find(x=>x.textContent.includes('FO.02')); v?.scrollIntoView({block:'start'}); let sc=v?.parentElement; while(sc&&sc.scrollHeight<=sc.clientHeight+2) sc=sc.parentElement; if(sc) sc.scrollTop-=110; await w(300);
  `)
  await scatta('modello-computo.png')
}
