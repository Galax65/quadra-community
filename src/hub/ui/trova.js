/* hub — «TROVA»: una casella sola per documenti, pratiche, pagine, comandi e guida (shared/indice).
   Si scrive direttamente nel campo della barra laterale, coi risultati subito sotto; ⌘K (Ctrl+K su
   Windows) apre la finestra, coi tre modi: per parole, dalla A alla Z, per tipo di pratica.
   Ogni risultato dice dove sta e che cosa se ne può fare: si apre, si aggiunge, o perché qui non è
   previsto. I comandi della pagina aperta li manda lo strumento (hub:elenca-comandi → app:comandi).
   Tutto resta sul computer: l'indice si fa dal lavoro che l'hub ha già. */
import { cercaSchede, chiavePagina, dallaAallaZ, lettera, pagineMancanti, parolePagina, siglePagina, unisci } from '../../shared/indice'
import { nuovoLavoro } from '../../shared/lavoro'
import { getGuide } from '../../shared/ui/guide/registry'
import { openGuide } from '../../shared/ui/components/guide'
import { documentiDi, nodoGiaNelleSchede, praticheAmmesse, schedeDi, tipiDi } from '../indice-documenti'
import { condiviso } from './bus.js'
import { diQuadra, tasto } from './comandi.js'
import { currentId, loadedFrames } from './frames.js'
import { pendingRestore } from './progetto.js'
import { apriDatiLavoro, apriPaginaDi, apriPartiFile, apriTecnico, comandoAlbero, documentiInVista, nodiPerRicerca } from './revisioni-nav.js'

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...figli) => { const x = Object.assign(document.createElement(tag), props); x.append(...figli.filter(Boolean)); return x; };
const senzaTag = (html) => el('div', { innerHTML: html }).textContent;

/* ── l'indice di adesso ────────────────────────────────────────────────── */

const lavoro = () => condiviso('lavoro') || pendingRestore.lavoro || nuovoLavoro();
const statoDoc = () => condiviso('documenti')?.stato || pendingRestore.documenti || null;

/** Quello che un'azione di una scheda fa davvero. */
function esegue(a) {
  if (a.fai) { a.fai(); return; }
  if (a.cosa === 'tipo') apriTrova({ modo: 'tipo', tipo: a.id });
  else if (a.cosa === 'apri') apriPaginaDi('documenti', a.id);
  else if (a.cosa === 'aggiungi') comandoAlbero(`documento:${a.id}`, 'lavoro');
  else if (a.id === 'parti') apriPartiFile();
  else comandoAlbero(a.id, 'lavoro');
}

let indice = [], dellaPagina = [];
function componi() {
  const l = lavoro(), presenti = new Set();
  const nodi = nodiPerRicerca().filter((n) => !(n.tool === 'documenti' && n.fase && nodoGiaNelleSchede(n.fase.replace(/^pagina:/, '')))).map((n, i) => {
    const k = n.tool === 'lavoro' && n.fase ? chiavePagina(l, n.fase) : '';
    if (k) presenti.add(k);
    return { id: `nodo:${i}`, genere: n.fase ? 'pagina' : 'comando', titolo: n.etichetta, dove: n.dove, nota: n.titolo, parole: `${n.dove} ${k ? parolePagina(k) : ''}`, sigle: k ? siglePagina(k) : [], presente: true, azioni: [{ testo: n.fase ? 'Apri' : 'Fai', fai: n.fai }] };
  });
  const comando = (c, i, dove) => ({ id: `comando:${dove}:${i}`, genere: 'comando', titolo: c.etichetta, dove: dove || c.dove, nota: c.titolo, parole: `${c.cerca || ''} ${c.titolo || ''}`, tasti: c.tasti, azioni: [{ testo: 'Fai', fai: c.fai }] });
  // le due pagine fisse, fuori dall'albero
  const fisse = [['dati', 'Dati del lavoro', 'committente stazione appaltante cup cig oggetto comune rup impresa incarico direttore lavori contratto tempi pagamenti', apriDatiLavoro],
    ['tecnico', 'Tecnico', 'chi firma professionista timbro albo iscrizione progettista', apriTecnico]].map(([id, titolo, parole, fai]) => ({ id: `fissa:${id}`, genere: 'pagina', titolo, parole, dove: 'Riepilogo', presente: true, azioni: [{ testo: 'Apri', fai }] }));
  const guide = getGuide().flatMap((s) => s.chapters.map((c) => ({
    id: `guida:${s.id}/${c.id}`, genere: 'guida', titolo: senzaTag(c.title), dove: `Guida · ${senzaTag(s.title)}`, parole: 'guida manuale aiuto',
    azioni: [{ testo: 'Leggi', fai: () => openGuide({ focusSection: 'hub', capitolo: `${s.id}/${c.id}` }) }],
  })));
  indice = [
    ...dellaPagina.map((c, i) => comando(c, i, 'Questa pagina')),
    ...fisse, ...unisci([...nodi, ...pagineMancanti(l, presenti)], schedeDi(l, statoDoc())),
    ...diQuadra().map((c, i) => comando(c, i, '')),
    ...guide,
  ];
}

/* ── una riga ──────────────────────────────────────────────────────────── */

/** `r.scelta`: l'azione che parte con Invio (→ e ← la cambiano). */
function riga(s, i, scelto, quale, avvia) {
  const az = s.azioni || [], sotto = [s.dove, s.norma || s.nota].filter(Boolean).join(' · ');
  const r = el('div', { className: `cmd-riga${scelto ? ' is-scelto' : ''}${az.length ? '' : ' is-spenta'}`, id: '' },
    el('div', { className: 'cmd-x' }, el('span', { className: 'cmd-t', textContent: s.titolo }), sotto && el('span', { className: 'cmd-d', textContent: sotto, title: sotto })),
    s.no && el('span', { className: 'cmd-no', textContent: s.no }),
    s.tasti && el('kbd', { textContent: s.tasti }));
  r.dataset.i = i; r.setAttribute('role', 'option'); r.setAttribute('aria-selected', String(scelto));
  // un comando non ha bisogno del pulsante: la riga è lui
  if (s.genere !== 'comando' || az.length > 1) az.forEach((a, j) => {
    const b = el('button', { type: 'button', tabIndex: -1, className: `ehb-btn ehb-btn--sm ehb-btn--${scelto && j === quale ? 'accent-soft' : 'ghost'}`, textContent: a.testo });
    if (a.id) b.dataset.az = a.id;
    b.addEventListener('click', (e) => { e.stopPropagation(); avvia(a); });
    r.append(b);
  });
  if (az.length) r.addEventListener('click', () => avvia(az[0]));
  return r;
}

/** Un elenco di righe con la sua casella: serve al campo della barra e alla finestra. */
function elenco(casella, lista, prefisso, avvia, esci) {
  let righe = [], scelto = 0, quale = 0;
  const disegna = () => {
    const rr = [...lista.querySelectorAll('.cmd-riga[data-i]')];
    rr.forEach((r) => { const s = righe[Number(r.dataset.i)]; const n = riga(s, Number(r.dataset.i), Number(r.dataset.i) === scelto, quale, avvia); n.id = `${prefisso}-${r.dataset.i}`; r.replaceWith(n); });
    casella.setAttribute('aria-activedescendant', righe.length ? `${prefisso}-${scelto}` : '');
    lista.querySelector('.is-scelto')?.scrollIntoView({ block: 'nearest' });
  };
  casella.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); esci(); return; }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && righe.length) {
      e.preventDefault(); e.stopPropagation(); quale = 0;
      scelto = (scelto + (e.key === 'ArrowDown' ? 1 : -1) + righe.length) % righe.length; disegna();
    } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && righe[scelto]?.azioni?.length > 1 && casella.selectionStart === casella.value.length) {
      e.preventDefault(); const n = righe[scelto].azioni.length; quale = (quale + (e.key === 'ArrowRight' ? 1 : -1) + n) % n; disegna();
    } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const a = righe[scelto]?.azioni?.[quale]; if (a) avvia(a); }
  });
  return {
    /** Mette le righe; `prima(s, i)` può dare un titoletto da mettere sopra una riga. */
    metti(nuove, vuoto, prima) {
      righe = nuove; scelto = 0; quale = 0;
      lista.replaceChildren(...(righe.length ? righe.flatMap((s, i) => { const t = prima?.(s, i), r = el('div', { className: 'cmd-riga' }); r.dataset.i = i; return t ? [el('div', { className: 'cmd-sez', textContent: t }), r] : [r]; }) : [vuoto]).filter(Boolean));
      disegna();
    },
  };
}
const niente = () => el('div', { className: 'cmd-vuoto' }, 'Niente con queste parole. ', el('button', { type: 'button', className: 'ehb-btn ehb-btn--ghost ehb-btn--sm', textContent: 'Guarda dalla A alla Z', onclick: () => apriTrova({ modo: 'az' }) }));

/* ── la finestra ───────────────────────────────────────────────────────── */

let modo = 'parole', ambito = 'tutti', soloDoc = false, tipo = null, spunte = null, prima = null, righe = null;
export const trovaAperta = () => !!$('comandi') && !$('comandi').hidden;

function crea() {
  if ($('comandi')) return;
  const d = el('div', { id: 'comandi', hidden: true });
  d.innerHTML = `<div class="cmd-box" role="dialog" aria-modal="true" aria-label="Trova">
    <input id="cmd-q" type="text" role="combobox" aria-expanded="true" aria-controls="cmd-lista" aria-autocomplete="list" aria-label="Trova un documento, una pratica, una pagina, un comando" placeholder="Trova un documento, una pratica, una pagina, un comando…" autocomplete="off" spellcheck="false">
    <div class="cmd-modi" id="cmd-modi" role="group" aria-label="Come cercare"></div>
    <div id="cmd-lista" role="listbox" aria-label="Risultati"></div>
    <div class="cmd-piede" id="cmd-piede"></div></div>`;
  document.body.append(d);
  d.addEventListener('mousedown', (e) => { if (e.target === d) chiudiTrova(); });
  d.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); chiudiTrova(); } });
  righe = elenco($('cmd-q'), $('cmd-lista'), 'cmd', (a) => { if (a.cosa !== 'tipo') chiudiTrova(); esegue(a); }, chiudiTrova);
  $('cmd-q').addEventListener('input', () => { if (modo === 'tipo') { modo = 'parole'; tipo = null; } disegna(); });
}

const pulsante = (testo, on, fai) => { const b = el('button', { type: 'button', className: `ehb-btn ehb-btn--sm ehb-btn--${on ? 'accent-soft' : 'ghost'}`, textContent: testo, onclick: fai }); b.setAttribute('aria-pressed', String(on)); return b; };
const vai = (m) => () => { modo = m; tipo = null; spunte = null; disegna(); $('cmd-q').focus(); };

const ESEMPI = () => (tipiDi(lavoro()).length ? ['PSC', 'CRE', 'CILA', 'fine lavori', 'art. 120', 'segnaletica', 'sanatoria', 'parcella'] : ['quadro economico', 'SAL', 'parcella', 'giornale', 'cronoprogramma']);

function disegna() {
  const q = $('cmd-q').value.trim(), l = lavoro(), tipi = tipiDi(l), lista = $('cmd-lista');
  $('cmd-modi').replaceChildren(...[['parole', 'Per parole'], ['az', 'Dalla A alla Z'], ...(tipi.length ? [['tipo', 'Per tipo di pratica']] : [])].map(([m, t]) => pulsante(t, modo === m, vai(m))));
  $('cmd-piede').textContent = '↑ ↓ per scegliere · → per l\'altra azione · Invio per farla · Esc per chiudere';
  lista.setAttribute('role', modo === 'tipo' ? 'group' : 'listbox');
  if (modo === 'tipo') { righe.metti([], null); if (tipo) unTipo(l, tipi); else iTipi(tipi); return; }
  if (modo === 'az') {
    const x = dallaAallaZ(indice.filter((s) => (!soloDoc || s.azioni?.some((a) => a.cosa === 'aggiungi' || a.cosa === 'apri')) && (ambito === 'tutti' || !s.ambito || s.ambito === ambito) && s.genere !== 'guida' && s.dove !== 'Questa pagina'));
    const viste = q ? cercaSchede(x, q, 500) : x; let ultima = '';
    $('cmd-modi').append(el('span', { className: 'cmd-stacco' }), ...[['tutti', 'Tutto'], ['pubblico', 'Opera pubblica'], ['privato', 'Lavoro privato']].map(([a, t]) => pulsante(t, ambito === a, () => { ambito = a; disegna(); $('cmd-q').focus(); })));
    if (soloDoc) $('cmd-modi').append(pulsante('Solo documenti', true, () => { soloDoc = false; disegna(); $('cmd-q').focus(); }));
    righe.metti(viste, niente(), (s) => { const c = q ? '' : lettera(s); if (!c || c === ultima) return ''; ultima = c; return c; });
    return;
  }
  if (q) { righe.metti(cercaSchede(indice, q), niente()); return; }
  // senza parole: qualche esempio, e i comandi della pagina e del file
  righe.metti(indice.filter((s) => s.genere === 'comando' && (s.dove === 'Questa pagina' || s.id.startsWith('comando::'))), null, (s, i) => (i === 0 ? 'Comandi' : ''));
  lista.prepend(el('div', { className: 'cmd-sez', textContent: 'Per esempio' }), el('div', { className: 'cmd-esempi' }, ...ESEMPI().map((t) => pulsante(t, false, () => { $('cmd-q').value = t; disegna(); $('cmd-q').focus(); }))));
}

/** I tipi: i titoli edilizi e gli argomenti; nell'opera pubblica prima gli argomenti. */
function iTipi(tipi) {
  const gruppo = (g, t) => [el('div', { className: 'cmd-sez', textContent: t }), el('div', { className: 'cmd-tipi' }, ...tipi.filter((x) => x.genere === g).map((x) => {
    const b = el('button', { type: 'button', className: 'cmd-tipo', onclick: () => { tipo = x.id; spunte = null; disegna(); } }, el('b', { textContent: x.titolo }), el('span', { textContent: x.nota }));
    b.dataset.tipo = x.id; return b;
  }))];
  const a = gruppo('titolo', 'Pratiche edilizie (lavoro privato)'), b = gruppo('argomento', 'Per argomento');
  $('cmd-lista').replaceChildren(...(praticheAmmesse(lavoro()) ? [...a, ...b] : [...b, ...a]));
}

/** I documenti di un tipo, con le spunte: si aggiungono insieme. */
function unTipo(l, tipi) {
  const t = tipi.find((x) => x.id === tipo); if (!t) { tipo = null; iTipi(tipi); return; }
  const docs = documentiDi(tipo, l, statoDoc()), titolo = t.genere === 'titolo', ferma = titolo && !praticheAmmesse(l);
  spunte ??= new Set(docs.filter((d) => d.serve && !d.presente && !d.no).map((d) => d.id));
  const una = (d) => {
    const c = el('input', { type: 'checkbox', checked: d.presente || spunte.has(d.id), disabled: d.presente || !!d.no || ferma, onchange: () => { if (c.checked) spunte.add(d.id); else spunte.delete(d.id); piede(); } });
    c.dataset.doc = d.id;
    return el('label', { className: 'cmd-spunta' }, c, el('span', { className: 'cmd-x' }, el('span', { className: 'cmd-t', textContent: d.titolo }), d.norma && el('span', { className: 'cmd-d', textContent: d.norma })), (d.presente || d.no) && el('span', { className: 'cmd-no', textContent: d.presente ? 'c\'è già' : d.no }));
  };
  const si = docs.filter((d) => d.serve), se = docs.filter((d) => !d.serve);
  $('cmd-lista').replaceChildren(
    el('div', { className: 'cmd-testa' }, pulsante('← Tutti i tipi', false, () => { tipo = null; disegna(); }), el('b', { textContent: t.titolo }), titolo && el('span', { className: 'cmd-d', textContent: t.nota })),
    ...(si.length ? [el('div', { className: 'cmd-sez', textContent: `Servono (${si.length})` }), ...si.map(una)] : []),
    ...(se.length ? [el('div', { className: 'cmd-sez', textContent: si.length ? `Se servono (${se.length})` : 'Documenti' }), ...se.map(una)] : []));
  $('cmd-lista').scrollTop = 0;
  const piede = () => {
    const n = spunte.size, quanti = `${n} ${n === 1 ? 'documento' : 'documenti'}`;
    if (ferma) { $('cmd-piede').textContent = 'Questa è un\'opera pubblica: le pratiche edilizie stanno nei lavori privati.'; return; }
    const b = el('button', { type: 'button', className: 'ehb-btn ehb-btn--accent ehb-btn--sm', id: 'cmd-aggiungi', disabled: !titolo && !n, textContent: titolo ? `Aggiungi la pratica con ${quanti}` : n ? `Aggiungi ${quanti}` : 'Spunta i documenti da aggiungere', onclick: () => {
      const scelti = docs.filter((d) => spunte.has(d.id)).map((d) => d.id), tolti = docs.filter((d) => d.serve && !spunte.has(d.id)).map((d) => d.id), id = tipo;
      chiudiTrova();
      comandoAlbero(titolo ? `pratica:${id.slice(2)}:${scelti.join(',')}:${tolti.join(',')}` : `documento:${scelti.join(',')}`, 'lavoro');
    } });
    $('cmd-piede').replaceChildren(b);
  };
  piede();
}

const chiediComandi = () => { try { currentId && loadedFrames[currentId]?.contentWindow.postMessage({ type: 'hub:elenca-comandi' }, '*'); } catch (e) { /* strumento non pronto */ } };

export function apriTrova(o = {}) {
  // sopra una domanda in corso non si apre: prima si risponde
  if (!trovaAperta() && document.querySelector('.ehb-modal-backdrop, .cl-overlay.open')) return;
  crea();
  if (!trovaAperta()) prima = document.activeElement;
  // quello che si stava scrivendo nella barra continua qui
  const testo = o.testo ?? (document.activeElement === $('trova-q') ? $('trova-q').value : '');
  chiudiSotto(true);
  modo = o.modo || 'parole'; tipo = o.tipo || null; spunte = null; soloDoc = !!o.soloDocumenti; ambito = 'tutti';
  dellaPagina = []; componi();
  $('comandi').hidden = false;
  $('cmd-q').value = testo;
  disegna();
  $('cmd-q').focus();
  chiediComandi();
}
export function chiudiTrova() {
  if (!trovaAperta()) return;
  $('comandi').hidden = true;
  if (prima && prima.focus && prima !== $('trova-q')) prima.focus();
}

/** Lo strumento aperto ha risposto coi comandi della sua pagina. */
export function arrivanoComandi(appId, comandi) {
  if ((!trovaAperta() && !sottoAperto()) || appId !== currentId || !Array.isArray(comandi)) return;
  const f = loadedFrames[appId];
  dellaPagina = comandi.filter(c => c && typeof c.id === 'string' && typeof c.etichetta === 'string').map(c => ({
    etichetta: c.etichetta, titolo: c.titolo,
    fai: () => { f.focus(); f.contentWindow.postMessage({ type: 'hub:esegui-comando', id: c.id }, '*'); },
  }));
  componi();
  if (!trovaAperta()) disegnaSotto(); else if (modo !== 'tipo') disegna();
}

/* ── il campo nella barra ──────────────────────────────────────────────── */

let sotto = null;
const sottoAperto = () => !!$('trova-sotto') && !$('trova-sotto').hidden;
function chiudiSotto(svuota) {
  const q = $('trova-q'), s = $('trova-sotto');
  if (!q || !s) return;
  s.hidden = true; q.setAttribute('aria-expanded', 'false');
  if (svuota) q.value = '';
}
function disegnaSotto() {
  const q = $('trova-q'), s = $('trova-sotto');
  if (!q.value.trim()) { chiudiSotto(false); return; }
  const r = $('trova-campo').getBoundingClientRect();
  s.style.left = `${Math.round(r.left)}px`; s.style.top = `${Math.round(r.bottom + 6)}px`;
  s.hidden = false; q.setAttribute('aria-expanded', 'true');
  sotto.metti(cercaSchede(indice, q.value, 12), niente());
}

/** «/»: nel campo della barra, o nella finestra se la barra è chiusa. */
export function vaiATrova() { const q = $('trova-q'); if (q && q.offsetParent) { q.focus(); q.select(); } else apriTrova(); }

export function initTrova() {
  const q = $('trova-q');
  if (!q) return;
  q.title = `Scrivi qui che cosa cerchi; ${tasto('K')} apre la finestra, con l'elenco dalla A alla Z`;
  q.parentElement.querySelector('kbd').textContent = tasto('K');
  const lista = el('div', { id: 'trova-lista' });
  lista.setAttribute('role', 'listbox'); lista.setAttribute('aria-label', 'Risultati');
  const s = el('div', { id: 'trova-sotto', hidden: true }, lista, el('div', { className: 'cmd-piede cmd-piede--modi' },
    el('button', { type: 'button', className: 'ehb-btn ehb-btn--ghost ehb-btn--sm', textContent: 'Dalla A alla Z', onclick: () => apriTrova({ modo: 'az' }) }),
    tipiDi(lavoro()).length && el('button', { type: 'button', className: 'ehb-btn ehb-btn--ghost ehb-btn--sm', textContent: 'Per tipo di pratica', onclick: () => apriTrova({ modo: 'tipo' }) })));
  document.body.append(s);
  sotto = elenco(q, lista, 'trova', (a) => { chiudiSotto(true); q.blur(); esegue(a); }, () => { chiudiSotto(true); q.blur(); });
  // premere un risultato non toglie il fuoco al campo: il clic arriva
  s.addEventListener('mousedown', (e) => e.preventDefault());
  q.addEventListener('focus', () => { dellaPagina = []; componi(); if (q.value.trim()) disegnaSotto(); });
  q.addEventListener('input', () => { const nuova = !sottoAperto(); disegnaSotto(); if (nuova) chiediComandi(); });
  q.addEventListener('blur', () => chiudiSotto(false));
  window.addEventListener('resize', () => { if (sottoAperto()) disegnaSotto(); });
}
