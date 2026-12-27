/**
 * LE SCHEDE TUTORIAL — brevi guide in PDF, una per operazione, con le foto
 * dell'app vera e il pulsante da premere segnato in ogni passo.
 *
 *   npm run build:web && npx electron scripts/tutorial/schede.cjs
 *
 *   TUTORIAL_SOLO=computo   solo le schede il cui id contiene «computo»
 *   TUTORIAL_FOTO=0         rifà solo i PDF, con le foto che ci sono già
 *   TUTORIAL_PROVA=1        foto in più dopo ogni azione, in Docs/tutorial/prova (per scrivere i passi)
 *
 * Il copione di ogni scheda sta in scripts/tutorial/copioni/*.cjs: i testi, e per
 * ogni passo il codice che lo prepara nella pagina e che cosa evidenziare.
 * Le foto vanno in Docs/tutorial/img, i PDF in Docs/tutorial.
 *
 * Usa una cartella dati temporanea (il Mac vero non si tocca) e un prezzario di
 * fantasia: i prezzari regionali installati non si caricano, così nelle foto non
 * finiscono dati veri.
 */
const { app, session, BrowserWindow } = require('electron')
const path = require('path')
const fs = require('fs')
const os = require('os')

const ROOT = path.resolve(__dirname, '../..')
const USCITA = path.join(ROOT, 'Docs/tutorial')
const FOTO = path.join(USCITA, 'img')
const PROVA = process.env.TUTORIAL_PROVA ? path.join(USCITA, 'prova') : null
const SOLO = process.env.TUTORIAL_SOLO || ''
const CON_FOTO = process.env.TUTORIAL_FOTO !== '0'
const VERSIONE = require(path.join(ROOT, 'versions.js')).app.version
const DATI = fs.mkdtempSync(path.join(os.tmpdir(), 'quadra-tutorial-'))
app.setPath('userData', DATI)
app.setPath('documents', path.join(DATI, 'documenti'))
fs.mkdirSync(path.join(DATI, 'lavori'), { recursive: true })
fs.writeFileSync(path.join(DATI, 'ehub-config.json'), JSON.stringify({ projectDir: path.join(DATI, 'lavori') }))
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')
app.commandLine.appendSwitch('force-device-scale-factor', '2')
require('electron').shell.openPath = async () => ''

// una scheda per processo: ogni scheda parte da un programma appena installato
const UNA = process.env.TUTORIAL_UNA || ''
const COPIONI = fs.readdirSync(path.join(__dirname, 'copioni')).filter((f) => f.endsWith('.cjs')).sort()
  .map((f) => require(path.join(__dirname, 'copioni', f)))
  .filter((s) => (UNA ? s.id === UNA : !SOLO || s.id.includes(SOLO)))

const attendi = (ms) => new Promise((r) => setTimeout(r, ms))

// La scheda dell'assistente IA collega davvero Claude: in una «casa» finta dentro la cartella
// temporanea, con una configurazione di Claude vuota, così quella vera del Mac non si tocca.
if (UNA && COPIONI[0]?.casaFinta) {
  const casa = path.join(DATI, 'casa')
  fs.mkdirSync(path.join(casa, 'Library', 'Application Support', 'Claude'), { recursive: true })
  fs.writeFileSync(path.join(casa, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'), '{}\n')
  process.env.HOME = casa
}

/** Il server MCP vero (mcp/quadra-mcp.cjs), come lo avvia l'assistente: senza i prezzari installati. */
function assistente() {
  const cp = require('child_process').spawn(process.execPath, [path.join(ROOT, 'mcp', 'quadra-mcp.cjs')], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', QUADRA_DATI: DATI, QUADRA_PREZZARI: fs.mkdirSync(path.join(DATI, 'nessun-prezzario'), { recursive: true }) || path.join(DATI, 'nessun-prezzario') }, stdio: ['pipe', 'pipe', 'inherit'],
  })
  process.on('exit', () => cp.kill())
  let buf = '', id = 0
  const attese = new Map()
  cp.stdout.on('data', (d) => {
    buf += d
    let i
    while ((i = buf.indexOf('\n')) >= 0) {
      const riga = buf.slice(0, i).trim(); buf = buf.slice(i + 1)
      if (!riga) continue
      try { const m = JSON.parse(riga); if (m.id != null && attese.has(m.id)) { attese.get(m.id)(m); attese.delete(m.id) } } catch { /* righe non JSON */ }
    }
  })
  const manda = (method, params, notifica) => new Promise((ok) => {
    const m = { jsonrpc: '2.0', method, ...(params ? { params } : {}) }
    if (!notifica) { m.id = ++id; attese.set(m.id, ok) } else ok()
    cp.stdin.write(JSON.stringify(m) + '\n')
  })
  const pronto = manda('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'Claude', version: '1' } }).then(() => manda('notifications/initialized', null, true))
  return {
    async chiama(nome, argomenti) {
      await pronto
      const r = await manda('tools/call', { name: nome, arguments: argomenti })
      const testo = (r.result?.content || []).map((c) => c.text).join('\n')
      if (r.error || r.result?.isError) throw new Error(`${nome}: ${r.error?.message || testo}`)
      return testo
    },
    chiudi() { cp.kill() },
  }
}
const LARGO = 1360, ALTO = 850

if (CON_FOTO && !UNA) {
  // il regista: un processo Electron per scheda, poi i PDF
  app.whenReady().then(async () => {
    let ok = true
    for (const s of COPIONI) {
      const r = require('child_process').spawnSync(process.execPath, [__filename], { stdio: 'inherit', env: { ...process.env, TUTORIAL_UNA: s.id } })
      if (r.status !== 0) { ok = false; console.error(`scheda ${s.id}: non riuscita`) }
    }
    try { if (ok) await stampa() } catch (e) { ok = false; console.error('SCHEDE NON FATTE:', e && e.stack || e) }
    fs.rmSync(DATI, { recursive: true, force: true })
    app.exit(ok ? 0 : 1)
  })
} else if (CON_FOTO) {
  require(path.join(ROOT, 'main.js'))
  let principale = null
  app.on('browser-window-created', (_e, win) => {
    if (principale) return
    principale = win
    win.setSize(LARGO, ALTO)
    setImmediate(async () => {
      let ok = true
      try {
        // i prezzari impacchettati col programma non si caricano: solo quello di fantasia
        session.defaultSession.webRequest.onBeforeRequest({ urls: ['file://*/*'] }, (d, cb) => cb({ cancel: /\/prezzari\/_bundle\//.test(d.url) }))
        session.defaultSession.on('will-download', (_e2, item) => item.setSavePath(path.join(DATI, 'scaricati', item.getFilename())))
        await win.loadFile(path.join(ROOT, 'Quadra.html'))
        await fotografa(win)
      } catch (e) { ok = false; console.error('SCHEDE NON FATTE:', e && e.stack || e) }
      fs.rmSync(DATI, { recursive: true, force: true })
      app.exit(ok ? 0 : 1)
    })
  })
} else {
  app.whenReady().then(async () => {
    let ok = true
    try { await stampa() } catch (e) { ok = false; console.error('SCHEDE NON FATTE:', e && e.stack || e) }
    fs.rmSync(DATI, { recursive: true, force: true })
    app.exit(ok ? 0 : 1)
  })
}

/* ── Nella pagina dell'hub: L/LD = la finestra e il documento di Lavoro ─────── */
const PRE = `
  const w=(ms)=>new Promise(r=>setTimeout(r,ms));
  const fr=(t)=>[...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow[t]);
  const F=fr('lvOffDaFile'), L=F.contentWindow, LD=F.contentDocument;
  /** Documenti (solo nell'edizione completa): D/DD come L/LD */
  const FD=fr('dcApri'), D=FD?.contentWindow, DD=FD?.contentDocument;
  if(!L.__tut){ L.__tut=true; L.__file=null;
    const click=L.HTMLInputElement.prototype.click;
    L.HTMLInputElement.prototype.click=function(){ if(this.type==='file'){ if(L.__file){const d=new L.DataTransfer(); d.items.add(L.__file); this.files=d.files; L.__file=null; this.dispatchEvent(new L.Event('change',{bubbles:true}))} return } return click.call(this) };
    L.HTMLAnchorElement.prototype.click=function(){ return undefined };
  }
  const modale=()=>LD.querySelector('.ehb-modal');
  /** il pulsante (visibile) il cui testo corrisponde, nella finestra aperta se c'è */
  const B=(re,dove)=>{ const tra=(r)=>r&&[...r.querySelectorAll('button')].find(b=>re.test(b.textContent.trim().replace(/\\s+/g,' '))&&b.offsetParent!==null); return dove?tra(dove):(tra(modale())||tra(LD)) };
  const attendiB=async(re,ms=15000)=>{ for(let t=0;t<ms;t+=250){ if(B(re)) return B(re); await w(250) } throw new Error('pulsante (atteso) '+re) };
  const premi=async(re,dove)=>{ const b=B(re,dove); if(!b) throw new Error('pulsante '+re); b.click(); await w(700) };
  const campo=(nome,val)=>{ const e=modale().querySelector('[name="'+nome+'"]'); if(!e) throw new Error('campo '+nome); e.value=val; e.dispatchEvent(new L.Event('input',{bubbles:true})); e.dispatchEvent(new L.Event('change',{bubbles:true})) };
  const scrivi=async(el,val)=>{ el.focus(); el.value=val; el.dispatchEvent(new L.Event('input',{bubbles:true})); el.dispatchEvent(new L.Event('change',{bubbles:true})); el.blur(); await w(350) };
  const chiudi=async()=>{ const m=modale(); if(!m) return; const b=[...m.querySelectorAll('button')].find(b=>/^(Annulla|Chiudi|✕)$/.test(b.textContent.trim())); if(b) b.click(); await w(400) };
  const nodo=async(re)=>{ const cerca=()=>[...document.querySelectorAll('.lv-nodo')].find(e=>re.test((e.textContent||'').replace(/\\s+/g,' ').trim().replace(/^[·▸▾•\\s]+/,'')));
    let n=cerca(); for(const t of n?[]:[...document.querySelectorAll('.ehb-tab[data-tab]')].map(b=>b.dataset.tab)){ apriTab(t); await w(500); for(const g of document.querySelectorAll('.lv-gruppo[aria-expanded="false"]')) toggleGruppo(g.dataset.gruppo); n=cerca(); if(n) break }
    if(!n) throw new Error('nodo '+re+' fra: '+[...document.querySelectorAll('.lv-nodo')].map(e=>(e.textContent||'').trim().slice(0,40)).join(' | ')); n.click(); await w(900) };
  const attendiAnteprima=async()=>{ for(let k=0;k<80;k++){ const a=LD.getElementById('ehb-anteprima'); if(a&&a.dataset.tipo&&(a.dataset.tipo!=='pdf'||a.querySelector('.ehb-anteprima__pagina'))) break; await w(200) } await w(1500) };
  /** dove sta un elemento nella finestra dell'hub (anche se è dentro un iframe) */
  const rettangolo=(el)=>{ const r=el.getBoundingClientRect(); let x=r.left,y=r.top; const v=el.ownerDocument.defaultView; if(v!==window){ const fe=[...document.querySelectorAll('iframe')].find(f=>f.contentWindow===v); const o=fe.getBoundingClientRect(); x+=o.left; y+=o.top } return {x,y,w:r.width,h:r.height} };
  /** i segni: un riquadro attorno all'elemento e il numero accanto; nell'hub, sopra tutto */
  const segna=(el,n)=>{ if(!el) throw new Error('niente da segnare'); el.scrollIntoView({block:'nearest',inline:'nearest'}); const r=rettangolo(el);
    const d=document.createElement('div'); d.className='tut-segno'; const m=5;
    d.style.cssText='position:fixed;z-index:2147483646;pointer-events:none;left:'+(r.x-m)+'px;top:'+(r.y-m)+'px;width:'+(r.w+2*m)+'px;height:'+(r.h+2*m)+'px;border:3px solid #e2561f;border-radius:9px;box-shadow:0 0 0 3px rgba(255,255,255,.85),0 0 0 9999px rgba(20,24,28,.10)';
    document.body.appendChild(d);
    if(n){ const b=document.createElement('div'); b.className='tut-segno'; b.textContent=n; b.style.cssText='position:fixed;z-index:2147483647;pointer-events:none;width:26px;height:26px;border-radius:13px;background:#e2561f;color:#fff;font:700 15px/26px -apple-system,Helvetica,Arial,sans-serif;text-align:center;box-shadow:0 0 0 2px #fff;left:'+(r.x-m-14)+'px;top:'+(r.y-m-14<4?r.y+r.h+m-12:r.y-m-14)+'px'; document.body.appendChild(b) }
    return r };
  const togliSegni=()=>document.querySelectorAll('.tut-segno').forEach(e=>e.remove());
`

async function fotografa(win) {
  for (let i = 0; i < 80; i++) { if (await win.webContents.executeJavaScript("!![...document.querySelectorAll('iframe')].find(x=>x.contentWindow&&x.contentWindow.lvOffDaFile)")) break; await attendi(250) }
  await attendi(1500)
  const js = (code) => win.webContents.executeJavaScript(`(async()=>{${PRE}\n${code}})()`)
  fs.mkdirSync(FOTO, { recursive: true })
  if (PROVA) fs.mkdirSync(PROVA, { recursive: true })
  // il prezzario di fantasia nell'archivio del programma (IndexedDB della pagina di Lavoro)
  await js(`await new Promise((ok,no)=>{ const rq=L.indexedDB.open('quadra-prezzari',1); rq.onupgradeneeded=()=>rq.result.createObjectStore('prezzari',{keyPath:'filename'});
    rq.onsuccess=()=>{ const t=rq.result.transaction('prezzari','readwrite'); t.objectStore('prezzari').put(${JSON.stringify(require('./prezzario-di-prova.cjs'))}); t.oncomplete=()=>{rq.result.close();ok()}; t.onerror=()=>no(t.error) }; rq.onerror=()=>no(rq.error) });`)

  /** Cattura finché due catture di fila sono uguali (la finestra in secondo piano ridisegna in ritardo). */
  const cattura = async (rect) => {
    await attendi(500)
    let img = null, prima = null
    for (let k = 0; k < 10; k++) {
      win.webContents.invalidate(); await attendi(350)
      img = await win.capturePage(rect)
      const b = img.toBitmap()
      if (prima && k >= 2 && b.equals(prima)) break
      prima = b
    }
    return img
  }
  /**
   * La parte di finestra da fotografare: 'tutto', 'modale', 'lavoro' (la pagina di Lavoro senza
   * la barra dell'hub) o un elenco di espressioni che danno elementi; sempre con dentro i segni.
   * `alto`: l'altezza massima (px), dall'alto della zona.
   */
  const zonaDi = async (zona, alto) => {
    if (!zona || zona === 'tutto') return undefined
    const espr = zona === 'modale' ? ['modale()'] : zona === 'lavoro' ? ['F'] : zona
    const r = await js(`const rr=[${espr.join(',')}].flat().filter(Boolean).map(rettangolo); if(!rr.length) throw new Error('zona vuota');
      const ss=[...document.querySelectorAll('.tut-segno')].map(e=>e.getBoundingClientRect()).map(q=>({x:q.left,y:q.top,w:q.width,h:q.height}));
      let x0=Math.min(...rr.map(q=>q.x)), y0=Math.min(...rr.map(q=>q.y)), x1=Math.max(...rr.map(q=>q.x+q.w)), y1=Math.max(...rr.map(q=>q.y+q.h));
      ${alto ? `y1=Math.min(y1,y0+${alto});` : ''}
      for(const q of ss){ x0=Math.min(x0,q.x); y0=Math.min(y0,q.y); x1=Math.max(x1,q.x+q.w); y1=Math.max(y1,q.y+q.h) }
      return {x:x0,y:y0,w:x1-x0,h:y1-y0}`)
    const m = zona === 'modale' ? 30 : 12
    const x = Math.max(0, Math.floor(r.x - m)), y = Math.max(0, Math.floor(r.y - m))
    return { x, y, width: Math.min(LARGO - x, Math.ceil(r.w + 2 * m)), height: Math.min(ALTO - y, Math.ceil(r.h + 2 * m)) }
  }

  for (const s of COPIONI) {
    console.log('scheda', s.id)
    if (s.prepara) await js(s.prepara)
    let n = 0
    for (const p of s.passi) {
      n++
      const nome = `${s.id}-${String(n).padStart(2, '0')}`
      try {
        if (p.prima) { const out = await p.prima({ DATI, assistente }); if (PROVA && out !== undefined) console.log('  ⇢', String(out).slice(0, 3000)) }
        if (p.azione) { const out = await js(p.azione); if (PROVA && out !== undefined) console.log('  →', JSON.stringify(out).slice(0, 4000)) }
        if (PROVA) fs.writeFileSync(path.join(PROVA, nome + '-a.jpg'), (await cattura()).toJPEG(70))
        await js(`[...document.querySelectorAll('body *')].filter(e=>e.children.length===0&&/build non firmata/.test(e.textContent)).forEach(e=>(e.closest('[class*=toast]')||e).remove())`)
        await js(`{ const t=document.querySelector('iframe')?.contentDocument; for (const d of [document, ...[...document.querySelectorAll('iframe')].map(f=>f.contentDocument).filter(Boolean)]) { for (const x of d.querySelectorAll('[id$="-toast"]')) x.hidden=true } }`)
        if (p.segna) await js(`${p.segna.map((x, i) => `segna(${x}, ${p.segna.length > 1 ? i + 1 : 0});`).join('\n')}`)
        const zona = await zonaDi(p.zona, p.alto)
        const img = await cattura(zona)
        await js('togliSegni()')
        fs.writeFileSync(path.join(FOTO, nome + '.jpg'), img.toJPEG(84))
        console.log('  foto', nome)
        if (p.dopo) await js(p.dopo)
      } catch (e) {
        await js('togliSegni()').catch(() => {})
        throw new Error(`${nome} (${p.titolo}): ${String(e && e.message || e).slice(0, 400)}`)
      }
    }
  }
}

/* ── Le schede in PDF ──────────────────────────────────────────────────────── */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** Il testo dei copioni: «virgolette» e **grassetto**, il resto com'è (niente HTML a mano). */
const testo = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<kbd>$1</kbd>')

function htmlScheda(s) {
  const passi = s.passi.map((p, i) => `
    <section class="passo${p.largo === false ? ' stretto' : ''}">
      <div class="passo-t"><span class="n">${i + 1}</span><h2>${testo(p.titolo)}</h2></div>
      <img src="img/${s.id}-${String(i + 1).padStart(2, '0')}.jpg" alt="">
      <div class="passo-d">${[].concat(p.testo).map((x) => `<p>${testo(x)}</p>`).join('')}</div>
    </section>`).join('')
  return `<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>${esc(s.titolo)}</title>
  <link rel="stylesheet" href="scheda.css"></head><body>
  <header class="testa">
    <div class="sopra">Quadra · scheda ${esc(s.numero)}</div>
    <h1>${testo(s.titolo)}</h1>
    <p class="sotto">${testo(s.sottotitolo)}</p>
  </header>
  <div class="riquadri">
    <div class="riq"><h3>Quando</h3>${s.quando.map((x) => `<p>${testo(x)}</p>`).join('')}</div>
    <div class="riq riq-percorso"><h3>Il percorso migliore</h3><ol>${s.percorso.map((x) => `<li>${testo(x)}</li>`).join('')}</ol></div>
  </div>
  <p class="nota-segni"><span></span>In ogni foto il riquadro arancione segna dove si preme; i numeri, quando ce ne sono più d'uno, l'ordine.</p>
  ${passi}
  <div class="riquadri fine">
    <div class="riq"><h3>Errori tipici</h3><ul>${s.errori.map((x) => `<li>${testo(x)}</li>`).join('')}</ul></div>
    <div class="riq"><h3>Dopo</h3><ul>${s.dopo.map((x) => `<li>${testo(x)}</li>`).join('')}</ul></div>
  </div>
  </body></html>`
}

async function stampa() {
  fs.mkdirSync(USCITA, { recursive: true })
  const win = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { sandbox: false } })
  for (const s of COPIONI) {
    const html = path.join(USCITA, `${s.file}.html`)
    fs.writeFileSync(html, htmlScheda(s))
    await win.loadFile(html)
    const rotte = await win.webContents.executeJavaScript(`Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r }))).then(() => document.fonts.ready).then(() => [...document.images].filter(i => !i.naturalWidth).map(i => i.src))`)
    if (rotte.length) throw new Error(`${s.id}: foto mancanti: ${rotte.join(', ')}`)
    // le foto strette (una finestra ritagliata) vanno accanto al testo
    await win.webContents.executeJavaScript(`document.querySelectorAll('.passo img').forEach(i => { if (i.naturalWidth / i.naturalHeight < 1.6) i.closest('.passo').classList.add('affiancato') })`)
    const pdf = await win.webContents.printToPDF({
      pageSize: 'A4', printBackground: true, preferCSSPageSize: true, generateDocumentOutline: true, generateTaggedPDF: true,
      displayHeaderFooter: true, headerTemplate: '<div></div>',
      footerTemplate: `<div style="width:100%;font-family:Helvetica,Arial,sans-serif;font-size:7.5px;color:#7a838c;padding:0 15mm;display:flex;justify-content:space-between">
        <span>Quadra ${VERSIONE} — ${esc(s.titolo)}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
    })
    fs.writeFileSync(path.join(USCITA, `${s.file}.pdf`), pdf)
    fs.rmSync(html)
    console.log(`${s.file}.pdf: ${(pdf.length / 1024).toFixed(0)} kB`)
  }
}
