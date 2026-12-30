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
import { conAperto, inCorso, senzaAperto } from '../engine/barra';
import { componiTab, eNodo, nodiDi, tabDi } from '../engine/tab';
import { nonCominciato } from '../../shared/lavoro/parti';
import { alberoDi } from '../indice-documenti';
import { condiviso, hubState } from './bus.js';
import { pendingRestore, percorsoCorrente } from './progetto.js';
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
  paginaDiPrima = String(correnti.documenti || '').slice(1) || null;
  for (const k of Object.keys(perTool)) delete perTool[k];
  for (const k of Object.keys(sezioniPerTool)) delete sezioniPerTool[k];
  ultimi = []; chiaveUltimi = null; tolto = null; ultimaPagina = {}; tabOra = 'riepilogo'; attesa = null;
  for (const k of Object.keys(correnti)) correnti[k] = null;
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

export const conDocumenti = () => APP_REGISTRY.some(a => a.id === 'documenti');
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
export function apriDatiLavoro() { vaiA('lavoro', 'dati', '§dati'); }

/** Apre la pagina «Tecnico»: chi firma. */
export function apriTecnico() { vaiA('lavoro', 'pagina:tecnico', '§tecnico'); }

/** Tutto l'albero, anche i rami chiusi, per «Trova» (ui/trova.js): Lavoro e Documenti. */
export function nodiPerRicerca() {
  const out = [], tab = composte().tab;
  for (const t of tab) {
    for (const v of t.voci) for (const n of nodiDi(v)) {
      const fase = faseDi(n.apre);
      out.push({ tool: v.tool, fase, etichetta: n.etichetta, dove: [t.titolo, n.sigla].filter(Boolean).join(' '), titolo: n.nota || '', fai: () => vaiA(v.tool, fase, correnteDi(n.apre)) });
    }
    for (const a of t.azioni) out.push({ tool: a.tool, etichetta: a.etichetta, dove: t.titolo, titolo: a.titolo || '', fai: () => comandoAlbero(a.comando, a.tool) });
  }
  // quello che non sta nella barra (i modelli dello studio)
  for (const s of sezioniDocumenti() || []) if (s.fuoriBarra) for (const n of s.nodi) out.push({ tool: 'documenti', fase: faseDi(n.apre), etichetta: n.etichetta, dove: s.titolo, titolo: n.nota || '', fai: () => vaiA('documenti', faseDi(n.apre), correnteDi(n.apre)) });
  return out;
}

function renderDatiLavoro() {
  const host = document.getElementById('dati-lavoro');
  if (!host) return;
  const corrente = correnti.lavoro;
  const attiva = toolVisibile === 'lavoro' && PAGINE_DATI.includes(corrente);
  const nota = [testaLavoro.oggetto || 'nessun oggetto', testaLavoro.tempi].filter(Boolean).join(' · ');
  host.innerHTML = `<button type="button" class="dati-lavoro${attiva ? ' active' : ''}" onclick="apriDatiLavoro()" title="Dati generali, tecnico, contratto tempi e pagamenti: una pagina sola, per computo, contabilità e documenti">
      <span class="dati-lavoro__i" aria-hidden="true">⚙</span>
      <span class="dati-lavoro__t"><b>Dati del lavoro</b><span>${escHtml(nota)}</span></span>
    </button>${partiHTML()}`;
}

/** Gli strumenti che hanno un albero: le loro voci si dividono fra le tab. */
const STRUMENTI_ALBERO = ['lavoro', 'documenti'];
let toolVisibile = 'lavoro';

/* GLI ULTIMI DOCUMENTI APERTI, per «Aperti di recente»: su questo computer, per file (col percorso, o con
   l'identità finché non è salvato). Non vanno nel .quadra: dicono che cosa stava facendo chi è qui. */
const CHIAVE_ULTIMI = 'hub:documenti-aperti';
let ultimi = [], chiaveUltimi = null;
/* La pagina rimasta aperta del file di prima: ripubblicata col nuovo, non è un documento che qui si è aperto. */
let paginaDiPrima = null;
/* Il documento tolto con la ✕ mentre è a schermo: ripubblicato a ogni modifica, non deve tornare finché non lo si riapre. */
let tolto = null;
function leggiUltimi() {
  const k = percorsoCorrente() || hubState.id;
  if (!k || k === chiaveUltimi) return;
  // il file si è salvato con un altro nome, o si è appena aperto: quelli di adesso, poi quelli ricordati
  let m = {}; try { m = JSON.parse(localStorage.getItem(CHIAVE_ULTIMI) || '{}') || {}; } catch { /* si riparte da vuoto */ }
  chiaveUltimi = k;
  ultimi = [...new Set([...ultimi, ...(Array.isArray(m[k]) ? m[k] : [])])];
}
function segnaAperto(id) {
  if (id === paginaDiPrima || id === tolto) return;
  paginaDiPrima = null;
  leggiUltimi();
  const nuovi = conAperto(ultimi, id, visti);
  if (nuovi.join() === ultimi.join()) return;
  ricorda(nuovi);
}
/** La ✕ su una voce di «Aperti di recente»: la toglie da qui, il documento resta com'è. */
export function togliAperto(id) {
  if (correnti.documenti === `§${id}`) tolto = id;
  ricorda(senzaAperto(ultimi, id));
  renderRevisioni();
}
function ricorda(nuovi) {
  ultimi = nuovi;
  if (!chiaveUltimi) return;
  try {
    const { [chiaveUltimi]: _, ...altri } = JSON.parse(localStorage.getItem(CHIAVE_ULTIMI) || '{}') || {};
    localStorage.setItem(CHIAVE_ULTIMI, JSON.stringify(Object.fromEntries([...Object.entries(altri).slice(-59), [chiaveUltimi, ultimi]])));
  } catch { /* best-effort */ }
}

/* ── LE TAB PER AREA (engine/tab.ts) ───────────────────────────────────────
   Le voci dei due alberi divise per momento del lavoro: la tab dice dove si è, la barra che
   cosa c'è lì, la pagina ci lavora sopra. Lo strumento giusto si apre da solo, senza dirlo. */
/** L'albero di Documenti: quello che pubblica, o finché non è aperto quello ricavato dal lavoro. */
function sezioniDocumenti() {
  if (!documentiInVista()) return null;
  return sezioniPerTool.documenti?.sezioni || alberoDi(condiviso('lavoro'), condiviso('documenti')?.stato || pendingRestore.documenti || null);
}
const composte = () => componiTab(
  { sezioni: sezioniPerTool.lavoro?.sezioni || null, azioni: sezioniPerTool.lavoro?.azioni },
  { sezioni: sezioniDocumenti(), azioni: sezioniPerTool.documenti?.azioni });

/** La pagina aperta di ogni strumento, come la pubblica («§fase:esecutivo», l'id di una tappa). */
const correnti = {};
/* La pagina appena chiesta: finché lo strumento non ci arriva (si sta caricando) vale lei. */
let attesa = null;
let tabOra = 'riepilogo', ultimaPagina = {}, visti = [];
const gruppiAperti = new Set();

/** Un file appena nato, sulla pagina iniziale: non c'è ancora un lavoro da dividere. */
function daIniziare() {
  const l = condiviso('lavoro');
  return toolVisibile === 'lavoro' && !correnti.lavoro && (!l || nonCominciato(l));
}

/** Al Riepilogo di Lavoro (riepilogo-pagina.ts): i documenti pronti fase per fase, e gli ultimi aperti. */
let mandato = '', aChi = null;
function mandaRiepilogo(docs) {
  const finestra = document.querySelector('iframe[data-app="lavoro"]')?.contentWindow;
  if (!finestra || !sezioniPerTool.lavoro) return;
  const documenti = {
    fasi: docs.filter(s => s.riga).map(s => ({ pagina: s.nodi[0]?.apre.id || `fase:${s.id}`, etichetta: s.riga.etichetta, fatti: s.riga.fatti, conta: s.riga.conta })),
    aperti: inCorso(docs, ultimi, 0).map(x => ({ pagina: x.id, titolo: x.nodo.etichetta, fase: x.fase })),
  };
  const j = JSON.stringify(documenti);
  if (j === mandato && finestra === aChi) return;
  mandato = j; aChi = finestra;
  finestra.postMessage({ type: 'hub:riepilogo', documenti }, '*');
}

export function setSezioniLavoro(nuove, azioni, corrente, tool = 'lavoro') {
  sezioniPerTool[tool] = { sezioni: Array.isArray(nuove) ? nuove : null, azioni: Array.isArray(azioni) ? azioni : [] };
  /* Mentre si carica, lo strumento dice prima la sua pagina di partenza; quella dopo è quella chiesta,
     anche se si chiama in un altro modo («anche:esecutivo.psc» apre «doc:esecutivo.psc»). */
  if (attesa?.tool === tool && attesa.prima === undefined && attesa.corrente !== corrente) attesa.prima = corrente;
  if (!attesa || attesa.tool !== tool || corrente !== attesa.prima || Date.now() > attesa.fino) {
    if (attesa?.tool === tool) attesa = null;
    correnti[tool] = corrente || null;
    if (tool === 'documenti' && corrente !== `§${tolto}`) tolto = null;
    if (tool === 'documenti' && String(corrente).startsWith('§doc:')) segnaAperto(corrente.slice(1));
  }
  renderRevisioni();
}

/** Lo strumento aperto è cambiato. */
export function mostraSezioniDi(tool) { toolVisibile = tool || 'lavoro'; renderRevisioni(); }

/** Va a una pagina, dovunque stia: `fase` è quella di hub:vai-a, `corrente` come la dirà lo strumento. */
function vaiA(tool, fase, corrente) {
  // uno strumento che si sta caricando dice prima la sua pagina di partenza: non è quella chiesta
  attesa = document.querySelector(`iframe[data-app="${tool}"]`) ? null : { tool, corrente, fino: Date.now() + 6000 };
  correnti[tool] = corrente;
  if (tool === 'documenti') tolto = null;
  alTool(tool, { type: 'hub:vai-a', fase });
  renderRevisioni();
}
const correnteDi = (apre) => (apre.cosa === 'tappa' ? apre.id : apre.cosa === 'prezzario' ? `§prezzario:${apre.id}` : apre.cosa === 'pagina' ? `§${apre.id}` : `§${apre.cosa}`);
const faseDi = (apre) => (apre.cosa === 'tappa' ? apre.id : apre.cosa === 'prezzario' ? `prezzario:${apre.id}` : apre.cosa === 'pagina' ? `pagina:${apre.id}` : apre.cosa);

/** Una tab: la pagina dove ci si era fermati, o la sua prima voce. */
export function apriTab(id) {
  const t = composte().tab.find((x) => x.id === id), u = ultimaPagina[id];
  if (!t) return;
  tabOra = id;
  if (u) { const k = u.corrente.replace(/^§/, ''); vaiA(u.tool, !u.corrente.startsWith('§') || ['dati', 'contabilita', 'analisi'].includes(k) || k.startsWith('prezzario:') ? k : `pagina:${k}`, u.corrente); return; }
  const v = t.voci[0], n = v && nodiDi(v)[0];
  if (n) vaiA(v.tool, faseDi(n.apre), correnteDi(n.apre)); else renderRevisioni();
}

function renderTab(c, vuoto) {
  const host = document.getElementById('tab-lavoro');
  if (!host) return;
  host.hidden = vuoto || !c.conTab || !STRUMENTI_ALBERO.includes(toolVisibile);
  if (host.hidden) { host.innerHTML = ''; return; }
  const nome = testaLavoro.oggetto;
  host.innerHTML = `<div class="ehb-tabs">${c.tab.map(t => `<button type="button" class="ehb-tab${t.id === tabOra ? ' is-active' : ''}" data-tab="${t.id}"${t.id === tabOra ? ' aria-current="true"' : ''} onclick="apriTab('${t.id}')">${escHtml(t.titolo)}</button>`).join('')}</div>${nome ? `<span class="tab-lavoro__nome" title="${escHtml(nome)}">${escHtml(nome)}</span>` : ''}`;
}

function renderBarra(list, label, count) {
  const c = composte(), vuoto = daIniziare(), corrente = correnti[toolVisibile];
  const qui = tabDi(c.tab, toolVisibile, corrente);
  if (qui) { tabOra = qui; ultimaPagina[qui] = { tool: toolVisibile, corrente }; }
  if (!c.tab.some(t => t.id === tabOra)) tabOra = c.tab[0]?.id || 'riepilogo';
  renderTab(c, vuoto);
  // i dati del lavoro stanno nel Riepilogo; senza tab sono sempre in vista
  const dati = document.getElementById('dati-lavoro');
  if (dati) dati.hidden = !vuoto && c.conTab && tabOra !== 'riepilogo';
  for (const x of [label.querySelector('.rev-tools'), count]) if (x) x.hidden = true;
  const t = vuoto ? null : c.tab.find(x => x.id === tabOra);
  label.hidden = !t || !t.voci.length;
  if (!t) { list.innerHTML = ''; return; }
  const titolo = label.querySelector('span');
  if (titolo) { titolo.className = ''; titolo.textContent = c.conTab ? t.titolo : 'In questo file'; }

  leggiUltimi();
  const attivo = (n, tool) => tool === toolVisibile && eNodo(n, corrente);
  const docs = sezioniDocumenti() || [];
  mandaRiepilogo(docs);
  const occupate = t.voci.reduce((n, v) => n + 1 + (v.tipo === 'gruppo' ? (gruppiAperti.has(v.id) ? v.nodi.length : v.nodi.some(x => attivo(x, v.tool)) ? 1 : 0) : 0), dati && !dati.hidden ? 1 : 0);
  const corso = inCorso(docs, ultimi, occupate);
  visti = corso.map(x => x.id);
  const inCima = corso.some(x => attivo(x.nodo, 'documenti')); // si accende una voce sola: il documento, o la sua fase
  list.innerHTML = t.voci.map(v => {
    const dentro = v.tipo === 'fase' ? faseHTML(v.sezione, !inCima && v.sezione.nodi.some(n => attivo(n, v.tool)))
      : v.tipo === 'gruppo' ? gruppoHTML(v, attivo)
      : nodoHTML(v.nodo, v.tool, attivo(v.nodo, v.tool));
    return `<div class="lv-sez${v.sotto ? ' lv-sez--sotto' : ''}" data-sez="${escHtml(v.tipo === 'fase' ? v.sezione.id : v.sez)}">${dentro}</div>`;
  }).join('') + azioniHTML(t)
    + (corso.length ? `<div class="lv-sez" data-sez="in-corso"><div class="nav-group-title" title="Gli ultimi documenti aperti su questo computer e non ancora pronti">Aperti di recente</div>${corso.map(x => nodoHTML({ ...x.nodo, nota: x.fase }, 'documenti', attivo(x.nodo, 'documenti'), true)).join('')}</div>` : '');
  mostraAttivo(list);
}

/** Quello che si può far nascere in quest'area: un comando solo, o un menu. */
function azioniHTML(t) {
  if (!t.azioni.length) return '';
  if (t.azioni.length <= 2) return t.azioni.map(azioneHTML).join('');
  return `<div class="rev-azione" role="button" tabindex="0" aria-haspopup="menu" title="${escHtml(t.azioni.map(a => a.etichetta).join(' · '))}" onclick="menuAggiungi(event)" onkeydown="if(event.key==='Enter')menuAggiungi(event)">＋ Aggiungi o importa…</div>`;
}
export function menuAggiungi(ev) {
  const t = composte().tab.find(x => x.id === tabOra), r = ev.currentTarget.getBoundingClientRect();
  if (t) apriMenuContestuale(r.left, r.bottom, t.azioni.map(a => ({ etichetta: a.etichetta, titolo: a.titolo, azione: () => comandoAlbero(a.comando, a.tool) })), { titolo: t.titolo });
}

function gruppoHTML(v, attivo) {
  const aperto = gruppiAperti.has(v.id), nodi = aperto ? v.nodi : v.nodi.filter(n => attivo(n, v.tool));
  return `<div class="rev-item lv-gruppo" role="button" tabindex="0" aria-expanded="${aperto}" data-gruppo="${escHtml(v.id)}" title="${escHtml(v.nodi.map(n => n.etichetta).join(' · '))}"
      onclick="toggleGruppo('${escHtml(v.id)}')" onkeydown="if(event.key==='Enter')toggleGruppo('${escHtml(v.id)}')"><span class="rev-tw">${aperto ? '▾' : '▸'}</span><span class="rev-name">${escHtml(v.etichetta)}</span><span class="lv-fase__n">${v.nodi.length}</span></div>
    ${nodi.length ? `<div class="lv-gruppo__n">${nodi.map(n => nodoHTML(n, v.tool, attivo(n, v.tool))).join('')}</div>` : ''}`;
}
export function toggleGruppo(id) { if (gruppiAperti.has(id)) gruppiAperti.delete(id); else gruppiAperti.add(id); renderRevisioni(); }

function faseHTML(s, attiva) {
  const { etichetta, fatti, conta } = s.riga, apre = s.nodi[0].apre, finita = conta > 0 && fatti === conta;
  const trascina = (sezioniPerTool.documenti?.azioni || []).find(a => a.sezione === s.id && a.trascina);
  const dnd = trascina ? ` draggable="true" data-trascina="${escHtml(trascina.comando)}" ondragstart="trascinaSezione(event)" ondragover="sopraSezione(event)" ondragleave="fuoriSezione(event)" ondrop="lasciaSezione(event)" ondragend="fineTrascina()"` : '';
  const titolo = `${etichetta}: ${conta ? `${fatti} di ${conta} pronti o consegnati` : 'nessun documento'}${trascina ? '. Trascina per spostarla nel percorso; tasto destro per gli altri comandi' : ''}`;
  return `<div class="rev-item lv-nodo lv-fase${attiva ? ' is-attivo' : ''}" role="button" tabindex="0" title="${escHtml(titolo)}"${attiva ? ' aria-current="page"' : ''}${dnd}
      onclick="apriNodoLavoro('${escHtml(apre.cosa)}','${escHtml(apre.id || '')}','documenti')"
      onkeydown="if(event.key==='Enter')apriNodoLavoro('${escHtml(apre.cosa)}','${escHtml(apre.id || '')}','documenti')"
      oncontextmenu="menuSezioneLavoro(event,'${escHtml(s.id)}')"><span class="rev-name">${escHtml(etichetta)}</span><span class="lv-fase__n${finita ? ' is-fatta' : ''}">${finita ? '✓ fatto' : conta ? `${fatti}/${conta}` : ''}</span></div>`;
}

/* La voce aperta si vede: quando cambia (un'altra pagina, l'altro strumento) la lista
   scorre fin lì; se resta la stessa, la lista resta dove l'ha lasciata chi la scorre. */
let attivoVisto = '';
function mostraAttivo(list) {
  const el = list.querySelector('.lv-nodo.is-attivo');
  const chiave = `${toolVisibile}|${correnti[toolVisibile] || ''}`;
  if (!el || chiave === attivoVisto) return;
  attivoVisto = chiave;
  el.scrollIntoView({ block: 'nearest' });
}

function nodoHTML(n, tool, attivo, siToglie = false) {
  const id = n.apre.id || n.apre.cosa;
  const docs = Array.isArray(n.documenti) ? n.documenti : [];
  const apertiDoc = docAperti.has(id);
  return `
    <div class="rev-item lv-nodo${n.stato === 'aperta' ? ' is-bozza' : ''}${attivo ? ' is-attivo' : ''}" role="button" tabindex="0"
         onclick="apriNodoLavoro('${escHtml(n.apre.cosa)}','${escHtml(n.apre.id || '')}','${tool}')"
         onkeydown="if(event.key==='Enter')apriNodoLavoro('${escHtml(n.apre.cosa)}','${escHtml(n.apre.id || '')}','${tool}')"
         oncontextmenu="menuNodoLavoro(event,'${escHtml(chiaveNodo(n.apre))}','${tool}')"
         title="${escHtml(n.etichetta)}${n.nota ? ' — ' + escHtml(n.nota) : ''}">
      <span class="rev-tw">${docs.length ? `<button type="button" class="lv-doc-tw" aria-expanded="${apertiDoc}" title="${apertiDoc ? 'Nascondi' : 'Mostra'} i documenti"
        onclick="event.stopPropagation();toggleDocLavoro('${escHtml(id)}')">${apertiDoc ? '▾' : '▸'}</button>` : '·'}</span>
      <span class="rev-meta">
        <span class="rev-name">${escHtml(n.etichetta)}${n.sigla ? ` <span class="rev-n">${escHtml(n.sigla)}</span>` : ''}</span>
        ${n.nota ? `<span class="rev-nota" title="${escHtml(n.nota)}">${escHtml(n.nota)}</span>` : ''}
      </span>
      ${n.stato === 'chiusa' ? '<span class="lv-lucchetto" title="Chiusa: in sola lettura">🔒</span>' : n.stato === 'aperta' ? '<span class="nav-badge beta">aperta</span>' : ''}${siToglie ? `<button type="button" class="ehb-icon-btn lv-togli" title="Togli da questo elenco: il documento resta com'è" aria-label="Togli dall'elenco: ${escHtml(n.etichetta)}"
        onclick="event.stopPropagation();togliAperto('${escHtml(id)}')" onkeydown="event.stopPropagation()">✕</button>` : ''}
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

function nodoPerChiave(k, tool) {
  for (const s of (tool === 'documenti' ? sezioniDocumenti() : sezioniPerTool.lavoro?.sezioni) || []) for (const n of s.nodi) if (chiaveNodo(n.apre) === k) return n;
  return null;
}
const aComando = (tool) => (v) => (v === 'sep' ? 'sep' : {
  etichetta: v.etichetta, titolo: v.titolo, pericolo: v.pericolo,
  azione: () => alTool(tool, { type: 'hub:comando', comando: v.comando }),
});

export function menuNodoLavoro(ev, k, tool) {
  ev.preventDefault();
  const n = nodoPerChiave(k, tool);
  if (!n) return;
  const menu = Array.isArray(n.menu) ? n.menu : [];
  const docs = Array.isArray(n.documenti) ? n.documenti : [];
  const id = n.apre.id || n.apre.cosa;
  apriMenuContestuale(ev.clientX, ev.clientY, [
    ...(menu.length ? menu.map(aComando(tool)) : [{ etichetta: 'Apri', azione: () => apriNodoLavoro(n.apre.cosa, n.apre.id || '', tool) }]),
    ...(docs.length ? ['sep', { etichetta: docAperti.has(id) ? '▾ Nascondi i documenti' : '▸ Mostra i documenti', azione: () => toggleDocLavoro(id) }] : []),
  ], { titolo: `${n.etichetta}${n.sigla ? ' ' + n.sigla : ''}` });
}

/** Il menu di una fase (tasto destro sulla sua riga). */
export function menuSezioneLavoro(ev, sezId) {
  ev.preventDefault();
  const s = (sezioniDocumenti() || []).find((x) => x.id === sezId);
  if (!s) return;
  const a = s.nodi[0].apre;
  apriMenuContestuale(ev.clientX, ev.clientY, [
    { etichetta: 'Apri', azione: () => apriNodoLavoro(a.cosa, a.id || '', 'documenti') },
    ...(sezioniPerTool.documenti?.azioni || []).filter((x) => x.sezione === sezId && !x.trascina).map((x) => ({ etichetta: x.etichetta, titolo: x.titolo, azione: () => comandoAlbero(x.comando, 'documenti') })),
  ], { titolo: s.riga?.etichetta || s.titolo });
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
  comandoAlbero(`${trascinata}>${al}`, 'documenti');
  trascinata = null;
}
export function fineTrascina() { trascinata = null; }

export function menuDocLavoro(ev, id, tipo, titolo) {
  ev.preventDefault();
  apriMenuContestuale(ev.clientX, ev.clientY, [
    { etichetta: '⎙ Anteprima', azione: () => apriDocumentoLavoro(id, tipo) },
  ], { titolo });
}

export function toggleDocLavoro(id) { if (docAperti.has(id)) docAperti.delete(id); else docAperti.add(id); renderRevisioni(); }
export function apriNodoLavoro(cosa, id, tool = 'lavoro') { vaiA(tool, faseDi({ cosa, id }), correnteDi({ cosa, id })); }
export function apriDocumentoLavoro(id, tipo) { alTool('lavoro', { type: 'hub:apri-documento', fase: id, tipo }); }

export function renderRevisioni() {
  const list = document.getElementById('rev-list');
  const label = document.getElementById('rev-label');
  const count = document.getElementById('rev-count');
  if (!list || !label) return;
  renderDatiLavoro();
  if (sezioniPerTool.lavoro || sezioniPerTool.documenti) { renderBarra(list, label, count); return; }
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
export function apriPaginaDi(tool, pagina) { vaiA(tool, `pagina:${pagina}`, `§${pagina}`); }

/** Un ramo: apre o chiude gli atti, e intanto porta alla tappa. */
export function apriRamo(tool, fase, apribile, apre) {
  if (apribile) { if (aperti.has(fase)) aperti.delete(fase); else aperti.add(fase); }
  if (apre) { apriAtto(tool, fase, apre); return; }
  if (fase) { corrente = ''; alTool(tool, { type: 'hub:vai-a', fase }); }
  renderRevisioni();
}

/** Apri tutto / chiudi tutto, come la coppia di pulsanti sopra un albero. */
export function espandiRami(tutti) {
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
