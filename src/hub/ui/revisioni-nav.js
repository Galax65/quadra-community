/*
  L'ALBERO DEL LAVORO in sidebar.

  È la cronologia del lavoro e, insieme, la sua unica navigazione: i capitoli
  (Computo, Contabilità, Perizie, Chiusura), dentro i capitoli le tappe in
  ordine cronologico — contratto, SAL, perizie, conto finale — e dentro ogni
  tappa i suoi ATTI, che si aprono a tutta pagina.

  Un ramo si apre e si chiude; cliccarlo porta alla tappa, cliccare una foglia
  apre direttamente quel documento. Prima la stessa navigazione stava in tre
  posti (qui, la linea del tempo e un muro di schede al centro): si cercava la
  stessa cosa in tre modi e non si trovava in nessuno.

  I rami li pubblica chi tiene la tappa: il Computo il progetto (il computo in
  corso e le revisioni congelate), la Contabilità il resto (contratto, SAL,
  perizie, chiusura). Qui si uniscono in un albero solo (unisciAlberi): il
  lavoro è uno, anche se gli strumenti sono due.
*/
import { TITOLO_RAMO, perCapitoliAlbero, siglaRevisione, unisciAlberi } from '../../shared/revisioni';
import { escHtml } from './shell.js';
import { APP_REGISTRY } from '../data/registry';
import { statoDocumenti } from './ia.js';
import { apriMenuContestuale } from '../../shared/ui/components/menu';

let albero = [];
let azioni = [];
/** I rami pubblicati da ciascuno strumento, prima di unirli. */
const perTool = {};
/** Rami aperti: si ricordano fra un ridisegno e l'altro. */
const aperti = new Set();
/** L'atto aperto adesso, per tenerlo evidenziato: «fase∣tipo». */
let corrente = '';
/** Al primo albero che arriva si apre la tappa in bozza: è lì che si lavora. */
let primaVolta = true;

/** Riceve i rami di uno strumento (dal suo stato di progetto) e ridisegna l'albero intero. */
export function setAlberoLavoro(rami, nuoveAzioni, tool = 'contabilita') {
  const prima = perTool[tool] || {};
  perTool[tool] = {
    rami: Array.isArray(rami) ? rami : [],
    azioni: Array.isArray(nuoveAzioni) ? nuoveAzioni : (prima.azioni || []),
  };
  const u = unisciAlberi(perTool);
  albero = u.rami;
  azioni = u.azioni;
  if (primaVolta && albero.length) {
    primaVolta = false;
    const viva = albero.find(r => r.stato === 'bozza') || albero[albero.length - 1];
    if (viva) aperti.add(viva.fase);
  }
  renderRevisioni();
}

/** Ricomincia da zero: un progetto nuovo o appena aperto non ha ancora rami. */
export function azzeraAlbero() {
  for (const k of Object.keys(perTool)) delete perTool[k];
  for (const k of Object.keys(sezioniPerTool)) delete sezioniPerTool[k];
  sezioni = null; azioniSezioni = []; correnteLavoro = null;
  albero = []; azioni = []; aperti.clear(); corrente = ''; primaVolta = true;
  renderRevisioni();
}

/** Compatibilità: la vecchia catena piatta vale come albero senza atti. */
export function setRevisioni(rev) {
  if (perTool.contabilita) return;
  setAlberoLavoro((Array.isArray(rev) ? rev : []).map(r => ({
    fase: r.fase || '', etichetta: r.etichetta, dataIt: r.dataIt, stato: r.stato,
    rev: r.n, leggeDa: r.leggeDa, capitolo: 'contabilita', tool: r.tool || 'contabilita',
    nota: r.voci ? `${r.voci} voci` : undefined, atti: [],
  })));
}

/* ── L'ALBERO DI «LAVORO» (Docs/07-Un-lavoro-un-modulo.md) ────────────────
   Lo strumento unico pubblica il suo albero già fatto, a SEZIONI (dati del
   lavoro, analisi prezzi, elenco prezzi, computo, contratto, contabilità):
   l'hub lo disegna e basta. Le sezioni si chiudono; sotto ogni tappa, chiusi,
   i suoi documenti. Quando c'è, prende il posto dell'albero dei due strumenti
   vecchi. */
let sezioni = null;
let azioniSezioni = [];
let correnteLavoro = null;
let toolLavoro = 'lavoro';
const sezChiuse = new Set();
const docAperti = new Set();

/* UN ALBERO PER STRUMENTO: Lavoro pubblica le sue tappe, Documenti le sue fasi.
   La sidebar mostra quello dello strumento aperto (mostraSezioniDi, da frames.js);
   uno strumento senza albero (Amministrazione) lascia vedere quello di Lavoro. */
const sezioniPerTool = {};
/* I DATI DEL LAVORO: una voce fissa in cima alla sidebar, sopra il selettore e
   l'albero, uguale da ogni strumento. Apre in Lavoro la pagina unica (dati
   generali, tecnico, contratto tempi e pagamenti); sotto, l'oggetto e i tempi. */
const PAGINE_DATI = ['§dati', '§tecnico', '§contabilita'];
/* Le parti usate in questo file (shared/lavoro/parti.ts): le pubblica Lavoro; null = tutte, o file vuoto. */
let parti = null;
let testaLavoro = { oggetto: '', tempi: '' };

/** Lavoro ha pubblicato il suo stato: l'oggetto e i tempi per la voce fissa. */
export function setTestaLavoro(p) {
  parti = p && p.parti && typeof p.parti === 'object' ? p.parti : null;
  testaLavoro = { oggetto: typeof p?.oggetto === 'string' ? p.oggetto : '', tempi: typeof p?.tempi === 'string' ? p.tempi : '' };
}

const conDocumenti = () => APP_REGISTRY.some(a => a.id === 'documenti');
/** Documenti si offre? Se il file lo usa, se è aperto adesso, o se ci sono proposte da rivedere. */
export function documentiInVista() {
  return !(parti && Array.isArray(parti.scelte)) || parti.scelte.includes('documenti') || toolVisibile === 'documenti' || statoDocumenti().proposte;
}
/** «＋ Aggiungi a questo file…»: Lavoro apre la finestra; se Documenti ha dei dati lo sa solo l'hub. */
export function apriPartiFile() { comandoAlbero(conDocumenti() && statoDocumenti().dati ? 'parti:documenti' : 'parti', 'lavoro'); }
function partiHTML() {
  if (!parti) return '';
  const nascoste = [...(parti.nascoste || []), ...(conDocumenti() && Array.isArray(parti.scelte) && !parti.scelte.includes('documenti') && statoDocumenti().dati ? ['Documenti'] : [])];
  return `<button type="button" class="ehb-btn ehb-btn--ghost ehb-btn--sm parti-file" onclick="apriPartiFile()" title="Le parti che usi in questo file: computo, contabilità, ${conDocumenti() ? 'documenti, ' : ''}corrispettivi. Spegnerle le nasconde, non cancella niente">${parti.tutte ? 'Parti di questo file…' : '＋ Aggiungi a questo file…'}</button>
    ${nascoste.length ? `<div class="parti-nascoste">Nascoste, con dati: ${escHtml(nascoste.join(', '))}</div>` : ''}`;
}

/** Apre i dati del lavoro, da qualunque strumento si sia. */
export function apriDatiLavoro() { alTool('lavoro', { type: 'hub:vai-a', fase: 'dati' }); }

/** Apre la pagina «Tecnico»: chi firma. */
export function apriTecnico() { alTool('lavoro', { type: 'hub:vai-a', fase: 'pagina:tecnico' }); }

/** Tutto l'albero, anche i rami chiusi, per la ricerca dei comandi: Lavoro e Documenti. */
export function nodiPerRicerca() {
  const out = [];
  for (const tool of STRUMENTI_ALBERO) {
    const x = sezioniPerTool[tool];
    if (!x || !x.sezioni || (tool === 'documenti' && !documentiInVista())) continue;
    const vai = (fase) => () => alTool(tool, { type: 'hub:vai-a', fase });
    for (const s of x.sezioni) {
      for (const n of s.nodi) out.push({
        etichetta: `${n.etichetta}${n.sigla ? ' ' + n.sigla : ''}`, dove: s.titolo, titolo: n.nota || '',
        fai: vai(n.apre.cosa === 'tappa' ? n.apre.id : n.apre.id ? `${n.apre.cosa}:${n.apre.id}` : n.apre.cosa),
      });
      for (const a of x.azioni) if (a.sezione === s.id && !a.trascina) out.push({ etichetta: a.etichetta, dove: s.titolo, titolo: a.titolo || '', fai: () => comandoAlbero(a.comando, tool) });
    }
  }
  return out;
}

function renderDatiLavoro() {
  const host = document.getElementById('dati-lavoro');
  if (!host) return;
  const corrente = sezioniPerTool.lavoro && sezioniPerTool.lavoro.corrente;
  const attiva = toolVisibile === 'lavoro' && PAGINE_DATI.includes(corrente);
  const nota = [testaLavoro.oggetto || 'nessun oggetto', testaLavoro.tempi].filter(Boolean).join(' · ');
  host.innerHTML = `<button type="button" class="dati-lavoro${attiva ? ' active' : ''}" onclick="apriDatiLavoro()" title="Dati generali, tecnico, contratto tempi e pagamenti: una pagina sola, per Lavoro e per Documenti">
      <span class="dati-lavoro__i" aria-hidden="true">⚙</span>
      <span class="dati-lavoro__t"><b>Dati del lavoro</b><span>${escHtml(nota)}</span></span>
    </button>${partiHTML()}`;
}

/** Gli strumenti che hanno un albero, nell'ordine del selettore in testa alla sidebar. */
const STRUMENTI_ALBERO = ['lavoro', 'documenti'];
let toolVisibile = 'lavoro';

function scegliAlbero() {
  const ha = (t) => !!(sezioniPerTool[t] && sezioniPerTool[t].sezioni);
  const t = ha(toolVisibile) ? toolVisibile : ha('lavoro') ? 'lavoro' : Object.keys(sezioniPerTool).find(ha);
  const x = t ? sezioniPerTool[t] : null;
  sezioni = x ? x.sezioni : null;
  azioniSezioni = x ? x.azioni : [];
  correnteLavoro = x ? x.corrente : null;
  toolLavoro = t || 'lavoro';
}

export function setSezioniLavoro(nuove, azioni, corrente, tool = 'lavoro') {
  sezioniPerTool[tool] = {
    sezioni: Array.isArray(nuove) ? nuove : null,
    azioni: Array.isArray(azioni) ? azioni : [],
    corrente: corrente || null,
  };
  scegliAlbero();
  renderRevisioni();
}

/** Lo strumento aperto è cambiato: la sidebar passa al suo albero. */
export function mostraSezioniDi(tool) {
  toolVisibile = tool || 'lavoro';
  scegliAlbero();
  renderRevisioni();
}

function renderSezioni(list, label, count) {
  label.hidden = false;
  /* il titolo dice di chi è l'albero, ed è anche il modo di passare all'altro:
     la lista degli strumenti non è più a schermo, e senza questo selettore
     Documenti si raggiungeva solo dai collegamenti dentro le pagine di Lavoro. */
  const titolo = label.querySelector('span');
  if (titolo) {
    const strumenti = STRUMENTI_ALBERO.map(id => APP_REGISTRY.find(a => a.id === id)).filter(a => a && (a.id === 'documenti' ? documentiInVista() : a.id === toolLavoro || !(sezioniPerTool.lavoro && sezioniPerTool.lavoro.sezioni) || sezioniPerTool.lavoro.sezioni.length > 0));
    titolo.className = strumenti.length > 1 ? 'ehb-seg rev-strumenti' : '';
    titolo.innerHTML = strumenti.length > 1
      ? strumenti.map(a => `<button type="button" class="ehb-seg__b${a.id === toolLavoro ? ' is-on' : ''}" aria-pressed="${a.id === toolLavoro}"
          onclick="launchApp('${escHtml(a.id)}')" title="Apri ${escHtml(a.name)}">${escHtml(a.name)}</button>`).join('')
      : escHtml((strumenti[0] || APP_REGISTRY.find(a => a.id === toolLavoro) || {}).name || 'Lavoro');
  }
  // Lavoro conta le sue tappe; uno strumento senza tappe (Documenti) i suoi nodi
  const diTappe = sezioni.filter(s => ['computo', 'contratto', 'contabilita'].includes(s.id));
  const tappe = (diTappe.length ? diTappe : sezioni).reduce((n, s) => n + s.nodi.length, 0);
  if (count) count.textContent = tappe;
  list.innerHTML = sezioni.map(s => {
    const chiusa = sezChiuse.has(s.id);
    // le azioni «solo menu» stanno nel menu della sezione; quella «trascina» rende la sezione spostabile
    const azioni = azioniSezioni.filter(a => a.sezione === s.id && !a.soloMenu && !a.trascina);
    const trascina = azioniSezioni.find(a => a.sezione === s.id && a.trascina);
    const dnd = trascina ? ` draggable="true" data-trascina="${escHtml(trascina.comando)}" ondragstart="trascinaSezione(event)" ondragover="sopraSezione(event)" ondragleave="fuoriSezione(event)" ondrop="lasciaSezione(event)" ondragend="fineTrascina()"` : '';
    return `<div class="lv-sez" data-sez="${escHtml(s.id)}">
      <button type="button" class="nav-group-title lv-sez__t${trascina ? ' is-spostabile' : ''}" aria-expanded="${!chiusa}"${trascina ? ' title="Trascina per spostarla nel percorso; tasto destro per gli altri comandi"' : ''}${dnd}
        onclick="toggleSezioneLavoro('${escHtml(s.id)}')" oncontextmenu="menuSezioneLavoro(event,'${escHtml(s.id)}')"><span class="lv-sez__tw">${chiusa ? '▸' : '▾'}</span>${escHtml(s.titolo)}${s.nodi.length && ['computo', 'contabilita', 'prezzi'].includes(s.id) ? `<span class="lv-sez__n">${s.nodi.length}</span>` : ''}</button>
      ${chiusa ? '' : s.nodi.map(nodoHTML).join('') + azioni.map(a => azioneHTML({ ...a, tool: toolLavoro })).join('')}
    </div>`;
  }).join('');
  mostraAttivo(list);
}

/* La voce aperta si vede: quando cambia (un'altra pagina, l'altro strumento) la lista
   scorre fin lì; se resta la stessa, la lista resta dove l'ha lasciata chi la scorre. */
let attivoVisto = '';
function mostraAttivo(list) {
  const el = list.querySelector('.lv-nodo.is-attivo');
  const chiave = `${toolLavoro}|${correnteLavoro || ''}`;
  if (!el || chiave === attivoVisto) return;
  attivoVisto = chiave;
  el.scrollIntoView({ block: 'nearest' });
}

function nodoHTML(n) {
  const id = n.apre.id || n.apre.cosa;
  const docs = Array.isArray(n.documenti) ? n.documenti : [];
  const apertiDoc = docAperti.has(id);
  const attivo = correnteLavoro && (n.apre.id === correnteLavoro || (n.apre.cosa === 'pagina' && `§${n.apre.id}` === correnteLavoro)
    || ((n.apre.cosa === 'dati' || n.apre.cosa === 'contabilita') && `§${n.apre.cosa}` === correnteLavoro)
    || (n.apre.cosa === 'prezzario' && `§prezzario:${n.apre.id}` === correnteLavoro));
  return `
    <div class="rev-item lv-nodo${n.stato === 'aperta' ? ' is-bozza' : ''}${attivo ? ' is-attivo' : ''}" role="button" tabindex="0"
         onclick="apriNodoLavoro('${escHtml(n.apre.cosa)}','${escHtml(n.apre.id || '')}')"
         onkeydown="if(event.key==='Enter')apriNodoLavoro('${escHtml(n.apre.cosa)}','${escHtml(n.apre.id || '')}')"
         oncontextmenu="menuNodoLavoro(event,'${escHtml(chiaveNodo(n.apre))}')"
         title="${escHtml(n.etichetta)}${n.nota ? ' — ' + escHtml(n.nota) : ''}">
      <span class="rev-tw">${docs.length ? `<button type="button" class="lv-doc-tw" aria-expanded="${apertiDoc}" title="${apertiDoc ? 'Nascondi' : 'Mostra'} i documenti"
        onclick="event.stopPropagation();toggleDocLavoro('${escHtml(id)}')">${apertiDoc ? '▾' : '▸'}</button>` : '·'}</span>
      <span class="rev-meta">
        <span class="rev-name">${escHtml(n.etichetta)}${n.sigla ? ` <span class="rev-n">${escHtml(n.sigla)}</span>` : ''}</span>
        ${n.nota ? `<span class="rev-nota" title="${escHtml(n.nota)}">${escHtml(n.nota)}</span>` : ''}
      </span>
      ${n.stato === 'chiusa' ? '<span class="lv-lucchetto" title="Chiusa: in sola lettura">🔒</span>' : n.stato === 'aperta' ? '<span class="nav-badge beta">aperta</span>' : ''}
    </div>
    ${apertiDoc && docs.length ? `<div class="rev-atti">${docs.map(d => `
      <div class="rev-atto is-stampa" role="button" tabindex="0"
           onclick="apriDocumentoLavoro('${escHtml(n.apre.id || '')}','${escHtml(d.tipo)}')"
           oncontextmenu="menuDocLavoro(event,'${escHtml(n.apre.id || '')}','${escHtml(d.tipo)}','${escHtml(d.titolo)}')"
           onkeydown="if(event.key==='Enter')apriDocumentoLavoro('${escHtml(n.apre.id || '')}','${escHtml(d.tipo)}')"
           title="${escHtml(d.titolo)}"><span class="rev-atto__i">⎙</span><span class="rev-atto__n">${escHtml(d.titolo)}</span></div>`).join('')}</div>` : ''}`;
}

/* ── Il tasto destro nell'albero (tappa 7) ─────────────────────────────────
   Il menu è quello condiviso (shared/ui/components/menu.ts); le voci di ogni
   nodo le pubblica lo strumento con l'albero, e il comando scelto torna a lui. */
const chiaveNodo = (a) => (a.cosa === 'tappa' ? a.id || '' : a.cosa === 'prezzario' ? `prezzario:${a.id}` : a.cosa === 'pagina' ? `pagina:${a.id}` : a.cosa);

function nodoPerChiave(k) {
  for (const s of sezioni || []) for (const n of s.nodi) if (chiaveNodo(n.apre) === k) return n;
  return null;
}
const aComando = (v) => (v === 'sep' ? 'sep' : {
  etichetta: v.etichetta, titolo: v.titolo, pericolo: v.pericolo,
  azione: () => alTool(toolLavoro, { type: 'hub:comando', comando: v.comando }),
});

export function menuNodoLavoro(ev, k) {
  ev.preventDefault();
  const n = nodoPerChiave(k);
  if (!n) return;
  const menu = Array.isArray(n.menu) ? n.menu : [];
  const docs = Array.isArray(n.documenti) ? n.documenti : [];
  const id = n.apre.id || n.apre.cosa;
  apriMenuContestuale(ev.clientX, ev.clientY, [
    ...(menu.length ? menu.map(aComando) : [{ etichetta: 'Apri', azione: () => apriNodoLavoro(n.apre.cosa, n.apre.id || '') }]),
    ...(docs.length ? ['sep', { etichetta: docAperti.has(id) ? '▾ Nascondi i documenti' : '▸ Mostra i documenti', azione: () => toggleDocLavoro(id) }] : []),
  ], { titolo: `${n.etichetta}${n.sigla ? ' ' + n.sigla : ''}` });
}

export function menuSezioneLavoro(ev, sezId) {
  ev.preventDefault();
  const s = (sezioni || []).find((x) => x.id === sezId);
  if (!s) return;
  const chiusa = sezChiuse.has(sezId);
  apriMenuContestuale(ev.clientX, ev.clientY, [
    ...azioniSezioni.filter((a) => a.sezione === sezId && !a.trascina).map((a) => ({ etichetta: a.etichetta, titolo: a.titolo, azione: () => comandoAlbero(a.comando, toolLavoro) })),
    'sep',
    { etichetta: chiusa ? '▾ Apri la sezione' : '▸ Chiudi la sezione', azione: () => toggleSezioneLavoro(sezId) },
    { etichetta: '▾ Apri tutte le sezioni', azione: () => { sezChiuse.clear(); renderRevisioni(); } },
    { etichetta: '▸ Chiudi le altre', azione: () => { for (const x of sezioni) if (x.id !== sezId) sezChiuse.add(x.id); sezChiuse.delete(sezId); renderRevisioni(); } },
  ], { titolo: s.titolo });
}

/* Le sezioni spostabili (il percorso del privato in Documenti): si trascinano una sull'altra,
   e lo strumento riceve «<comando>><sezione su cui è caduta>». */
let trascinata = null;
export function trascinaSezione(ev) {
  trascinata = ev.currentTarget.dataset.trascina || null;
  ev.dataTransfer.effectAllowed = 'move';
  try { ev.dataTransfer.setData('text/plain', trascinata || ''); } catch { /* niente */ }
}
export function sopraSezione(ev) {
  const t = ev.currentTarget;
  if (!trascinata || !t.dataset.trascina || t.dataset.trascina === trascinata) return;
  ev.preventDefault();
  t.classList.add('is-sopra');
}
export function fuoriSezione(ev) { ev.currentTarget.classList.remove('is-sopra'); }
export function lasciaSezione(ev) {
  const t = ev.currentTarget;
  t.classList.remove('is-sopra');
  const al = t.closest('.lv-sez')?.dataset.sez;
  if (!trascinata || !al || !t.dataset.trascina || t.dataset.trascina === trascinata) return;
  ev.preventDefault();
  comandoAlbero(`${trascinata}>${al}`, toolLavoro);
  trascinata = null;
}
export function fineTrascina() { trascinata = null; }

export function menuDocLavoro(ev, id, tipo, titolo) {
  ev.preventDefault();
  apriMenuContestuale(ev.clientX, ev.clientY, [
    { etichetta: '⎙ Anteprima', azione: () => apriDocumentoLavoro(id, tipo) },
  ], { titolo });
}

export function toggleSezioneLavoro(id) { if (sezChiuse.has(id)) sezChiuse.delete(id); else sezChiuse.add(id); renderRevisioni(); }
export function toggleDocLavoro(id) { if (docAperti.has(id)) docAperti.delete(id); else docAperti.add(id); renderRevisioni(); }
export function apriNodoLavoro(cosa, id) {
  correnteLavoro = cosa === 'tappa' ? id : correnteLavoro;
  if (sezioniPerTool[toolLavoro]) sezioniPerTool[toolLavoro].corrente = correnteLavoro;
  alTool(toolLavoro, { type: 'hub:vai-a', fase: cosa === 'tappa' ? id : cosa === 'prezzario' ? `prezzario:${id}` : cosa === 'pagina' ? `pagina:${id}` : cosa });
  renderRevisioni();
}
export function apriDocumentoLavoro(id, tipo) { alTool(toolLavoro, { type: 'hub:apri-documento', fase: id, tipo }); }

export function renderRevisioni() {
  const list = document.getElementById('rev-list');
  const label = document.getElementById('rev-label');
  const count = document.getElementById('rev-count');
  if (!list || !label) return;
  renderDatiLavoro();
  if (sezioni) { renderSezioni(list, label, count); return; }
  if (!albero.length) { list.innerHTML = ''; label.hidden = true; return; }
  label.hidden = false;
  if (count) count.textContent = albero.length;
  /* I capitoli esistono anche quando sono ancora vuoti ma c'è qualcosa da
     avviarci: è lì che si clicca per far crescere il lavoro. */
  const gruppi = perCapitoliAlbero(albero);
  const ordine = ['lavoro', 'computo', 'contabilita', 'perizia', 'chiusura'];
  for (const a of azioni) {
    if (gruppi.some(g => g.capitolo === a.capitolo)) continue;
    gruppi.push({ capitolo: a.capitolo, titolo: TITOLO_RAMO[a.capitolo] || a.capitolo, rami: [] });
  }
  gruppi.sort((x, y) => ordine.indexOf(x.capitolo) - ordine.indexOf(y.capitolo));
  /* Il capitolo «Lavoro» (i dati generali) non ripete il titolo: la sezione
     sopra si chiama già LAVORO, e due «LAVORO» uno sotto l'altro sembravano un errore. */
  list.innerHTML = gruppi.map(g => `
    ${g.capitolo === 'lavoro' ? '' : `<div class="nav-group-title">${escHtml(g.titolo)}</div>`}
    ${g.rami.map(ramoHTML).join('')}
    ${azioni.filter(a => a.capitolo === g.capitolo).map(azioneHTML).join('')}`).join('');
}

function azioneHTML(a) {
  return `<div class="rev-azione" role="button" tabindex="0" title="${escHtml(a.titolo || a.etichetta)}"
    onclick="comandoAlbero('${escHtml(a.comando)}','${escHtml(a.tool || 'contabilita')}')"
    onkeydown="if(event.key==='Enter')comandoAlbero('${escHtml(a.comando)}','${escHtml(a.tool || 'contabilita')}')">${escHtml(a.etichetta)}</div>`;
}

/** Crea (o elimina) una tappa: il comando va allo strumento che la tiene. */
export function comandoAlbero(comando, tool = 'contabilita') {
  alTool(tool, { type: 'hub:comando', comando });
}

function ramoHTML(r) {
  const tool = r.tool || 'contabilita';
  const apribile = r.atti.length > 0;
  const stati = (r.stati || []).filter(x => x && x.valore);
  const aperto = apribile && aperti.has(r.fase);
  const nota = [
    r.dataIt || '',
    r.leggeDa != null ? `prezzi ${siglaRevisione(r.leggeDa)}` : '',
    r.nota || '',
  ].filter(Boolean).join(' · ');
  const sigla = r.rev != null ? siglaRevisione(r.rev) : '';
  const attivo = corrente.startsWith(`${r.fase}|`);
  return `
    <div class="rev-item${r.stato === 'bozza' ? ' is-bozza' : ''}${attivo ? ' is-attivo' : ''}" data-tool="${escHtml(tool)}"
         onclick="apriRamo('${escHtml(tool)}','${escHtml(r.fase)}',${apribile},'${escHtml(r.apre || '')}')" role="button" tabindex="0"
         onkeydown="if(event.key==='Enter')apriRamo('${escHtml(tool)}','${escHtml(r.fase)}',${apribile},'${escHtml(r.apre || '')}')"
         title="${escHtml(r.etichetta)}${r.stato === 'bozza' ? ' — in bozza' : ''}">
      <span class="rev-tw">${apribile ? (aperto ? '▾' : '▸') : '·'}</span>
      ${sigla ? `<span class="rev-n">${sigla}</span>` : ''}
      <span class="rev-meta">
        <span class="rev-name">${escHtml(r.etichetta)}</span>
        ${nota ? `<span class="rev-nota" title="${escHtml(nota)}">${escHtml(nota)}</span>` : ''}
      </span>
      ${r.stato === 'bozza' ? '<span class="nav-badge beta">bozza</span>' : ''}
      ${r.elimina ? `<button type="button" class="rev-del" title="Elimina questa tappa" aria-label="Elimina questa tappa"
        onclick="event.stopPropagation();comandoAlbero('${escHtml(r.elimina)}','${escHtml(tool)}')">✕</button>` : ''}
    </div>
    ${stati.length ? `<div class="rev-stati">${stati.map(x =>
      `<div class="rev-stato" title="${escHtml(x.etichetta)}: ${escHtml(x.valore)}"><span>${escHtml(x.etichetta)}</span><b>${escHtml(x.valore)}</b></div>`).join('')}</div>` : ''}
    ${aperto ? `<div class="rev-atti">${r.atti.map(a => attoHTML(tool, r.fase, a)).join('')}</div>` : ''}`;
}

/* Due cose diverse, e si devono distinguere a colpo d'occhio: le schermate
   DI LAVORO, dove si scrive, e le ANTEPRIME di stampa, che mostrano l'atto
   esattamente come verrà emesso e non si modificano. */
function attoHTML(tool, fase, a) {
  const k = `${fase}|${a.tipo}`;
  return `
    <div class="rev-atto${a.lavoro ? ' is-lavoro' : ' is-stampa'}${corrente === k ? ' is-attivo' : ''}" role="button" tabindex="0"
         onclick="apriAtto('${escHtml(tool)}','${escHtml(fase)}','${escHtml(a.tipo)}')"
         onkeydown="if(event.key==='Enter')apriAtto('${escHtml(tool)}','${escHtml(fase)}','${escHtml(a.tipo)}')"
         title="${escHtml(a.label)}${a.art ? ' — ' + escHtml(a.art) : ''}">
      <span class="rev-atto__i">${a.lavoro ? '✎' : '⎙'}</span>
      <span class="rev-atto__n">${escHtml(a.label)}</span>
      ${a.art ? `<span class="rev-atto__art">${escHtml(a.art)}</span>` : ''}
    </div>`;
}

/** Parla al tool che tiene la fase, e lo porta davanti: quello che si apre
 *  dall'albero si deve vedere. Prima, se il tool era già caricato, il messaggio
 *  arrivava al riquadro NASCOSTO — «Importa un computo» apriva la sua finestra
 *  dietro lo strumento a schermo, e sembrava non fare niente. */
function alTool(tool, msg) {
  const gia = document.querySelector(`iframe[data-app="${tool}"]`);
  window.launchApp?.(tool);
  const frame = () => document.querySelector(`iframe[data-app="${tool}"]`);
  const manda = () => frame()?.contentWindow?.postMessage(msg, '*');
  if (gia) { manda(); return; }
  /* lo strumento si sta caricando adesso: il messaggio parte quando la pagina
     c'è (con un ripiego a tempo, se l'evento si è già perso) */
  let fatto = false;
  const una = () => { if (!fatto) { fatto = true; manda(); } };
  frame()?.addEventListener('load', () => setTimeout(una, 150), { once: true });
  setTimeout(una, 1500);
}

/** Apre uno strumento su una sua pagina (i ponti dalla pagina iniziale di Lavoro a Documenti). */
export function apriPaginaDi(tool, pagina) { alTool(tool, { type: 'hub:vai-a', fase: `pagina:${pagina}` }); }

/** Un ramo: apre o chiude gli atti, e intanto porta alla tappa. */
export function apriRamo(tool, fase, apribile, apre) {
  if (apribile) { if (aperti.has(fase)) aperti.delete(fase); else aperti.add(fase); }
  if (apre) { apriAtto(tool, fase, apre); return; }
  if (fase) { corrente = ''; alTool(tool, { type: 'hub:vai-a', fase }); }
  renderRevisioni();
}

/** Apri tutto / chiudi tutto, come la coppia di pulsanti sopra un albero. */
export function espandiRami(tutti) {
  /* L'albero di «Lavoro»: ⊞ apre tutte le sezioni e i documenti di ogni tappa;
     ⊟ chiude prima i documenti e, al clic dopo, anche le sezioni. */
  if (sezioni) {
    if (tutti) {
      sezChiuse.clear();
      for (const s of sezioni) for (const n of s.nodi) if (Array.isArray(n.documenti) && n.documenti.length) docAperti.add(n.apre.id || n.apre.cosa);
    } else if (docAperti.size) {
      docAperti.clear();
    } else {
      for (const s of sezioni) sezChiuse.add(s.id);
    }
    renderRevisioni();
    return;
  }
  aperti.clear();
  if (tutti) for (const r of albero) if (r.atti.length) aperti.add(r.fase);
  renderRevisioni();
}

/** Una foglia: apre quel documento a tutta pagina. */
export function apriAtto(tool, fase, tipo) {
  corrente = `${fase}|${tipo}`;
  alTool(tool, { type: 'hub:apri-documento', fase, tipo });
  renderRevisioni();
}

/** Compatibilità con il vecchio nome. */
export function apriRevisione(tool, fase) { apriRamo(tool, fase, false, ''); }
