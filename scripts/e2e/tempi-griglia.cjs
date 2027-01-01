/**
 * I TEMPI DELLA GRIGLIA con un computo grande: apertura, scorrimento, scrittura di una misura, ricerca.
 * Ogni tempo arriva fino al fotogramma disegnato (mediana di più giri).
 *   npx vite-node scripts/e2e/grande.ts -- <file.xpwe> 2000
 *   npm run build:lavoro && npx electron scripts/e2e/tempi-griglia.cjs <file.xpwe>
 */
const { app, BrowserWindow } = require('electron')
const fs = require('fs'), os = require('os'), path = require('path')
const file = process.argv.at(-1)
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'quadra-tempi-')))
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1440, height: 900, webPreferences: { backgroundThrottling: false } })
  await win.loadFile(path.join(__dirname, '../../Lavoro.html'))
  const js = (c) => win.webContents.executeJavaScript(`(async()=>{${c}})()`)
  try {
    const out = await js(`
      const w=(ms)=>new Promise(r=>setTimeout(r,ms)), raf=()=>new Promise(r=>requestAnimationFrame(r));
      const med=(a)=>Math.round([...a].sort((x,y)=>x-y)[a.length>>1]);
      const B=()=>document.querySelector('.lv-body'), voci=()=>lvStato().lavoro?.revisioni?.[0]?.voci?.length||0;
      const premi=async(re)=>{const b=[...document.querySelectorAll('button')].find(b=>re.test(b.textContent.trim())); if(!b) throw new Error('pulsante '+re); b.click(); await w(600)};
      window.confirm=()=>true; let f=null; const click=HTMLInputElement.prototype.click;
      HTMLInputElement.prototype.click=function(){ if(this.type!=='file') return click.call(this); const d=new DataTransfer(); d.items.add(f); this.files=d.files; this.dispatchEvent(new Event('change',{bubbles:true})) };
      lvNuovoComputo(); await w(600); await premi(/^Crea$/);
      f=new File([${JSON.stringify(fs.readFileSync(file, 'utf8'))}],'grande.xpwe');
      let t=performance.now(); lvImportaXpwe(); while(!document.querySelector('tr.ehb-gr-voce')) await w(20); await raf(); await raf();
      const out={ importazione: Math.round(performance.now()-t) }; await w(1500);
      const giro=async(n,f)=>{const a=[]; for(let i=0;i<n;i++){const t=performance.now(); await f(i); await raf(); await raf(); a.push(performance.now()-t); await w(400)} return med(a)};
      const id=lvStato().corrente;
      out.apertura=await giro(5,async()=>{lvApri('dati'); lvApri(id)});
      out.scriviMisura=await giro(5,(i)=>{const el=document.querySelectorAll('[data-mis-input="0:l1"]')[3]; el.focus(); el.value=String(3+i); el.dispatchEvent(new Event('change',{bubbles:true}))});
      out.ricerca=await giro(4,(i)=>lvCerca(['mu','mura','in','gres'][i])); lvCerca('');
      await w(500); B().scrollTop=0; await w(300);
      const fr=[]; let p=performance.now(); for(let i=0;i<120;i++){B().scrollTop+=500; await raf(); const n=performance.now(); fr.push(n-p); p=n}
      out.fotogrammaScorrendo=med(fr); out.fotogrammaPeggiore=Math.round(Math.max(...fr));
      out.elementi=document.querySelectorAll('.ehb-gr *').length; out.altezza=B().scrollHeight;
      return out`)
    console.log(JSON.stringify(out, null, 1)); app.exit(0)
  } catch (e) { console.error(e); app.exit(1) }
})
