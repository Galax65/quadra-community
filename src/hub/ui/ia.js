/* hub — L'ASSISTENTE IA (ia.js lato app, scripts/mcp/LEGGIMI.md).

   Tre cose, tutte facoltative e solo nell'app desktop:
   1. il PANNELLO «Assistente IA» (Impostazioni): collega con un clic Claude, LM Studio,
      Cursor o Windsurf (scrive la voce nella loro configurazione), oppure dà la
      configurazione da copiare per gli altri. Niente terminale.
   2. la FOTOGRAFIA del lavoro aperto: con un assistente collegato, quella che Lavoro
      condivide (app:condividi) va anche, un secondo dopo l'ultima modifica, nella
      cartella dati: l'assistente legge quello che si vede, anche non salvato.
   3. le PROPOSTE: quando il server ne lascia un pacchetto per questa finestra, lo si
      consegna a Lavoro (hub:richiesta «proposte»), che lo mostra da rivedere.
   Senza assistente collegato non si scrive niente e Quadra resta com'è. */
import { hubState } from './bus.js'
import { APP_REGISTRY } from '../data/registry'
import { launchApp, loadedFrames } from './frames.js'
import { pendingRestore, percorsoCorrente } from './progetto.js'
import { escHtml, hubToast } from './shell.js'
import { closeSettings } from './tema.js'

const nativo = () => (window.ehubNative && typeof window.ehubNative.ia === 'function' ? window.ehubNative : null);
let attivo = false;
let stato = null;

export async function initIa() {
  const n = nativo();
  if (!n) return; // nel browser non c'è niente da collegare
  const voce = document.getElementById('set-ia');
  if (voce) voce.hidden = false;
  try { stato = await n.ia('stato'); attivo = !!stato.attivo; } catch { attivo = false; }
  if (typeof n.onIaProposte === 'function') n.onIaProposte(() => { consegnaProposte(); });
  if (attivo) consegnaProposte();
}

/* ── 2. la fotografia del lavoro aperto ─────────────────────────────────── */
let attesaFoto = null, ultimaFoto = null, ultimiDocumenti = null, ultimiGuidati = null;
/* Documenti non ancora aperto in questa sessione: il suo stato è quello del progetto, in attesa. */
const documentiDelProgetto = () => ultimiDocumenti || pendingRestore['documenti'] || null;
function scriviFoto() {
  if (!attivo || !nativo() || !ultimaFoto) return;
  clearTimeout(attesaFoto);
  attesaFoto = setTimeout(() => {
    nativo().ia('aperto', { percorso: percorsoCorrente() || null, nome: hubState.name || '', lavoro: ultimaFoto, documenti: documentiDelProgetto(), guidati: ultimiGuidati }).catch(() => {});
  }, 1000);
}
export function fotografiaLavoro(dati) { ultimaFoto = dati; scriviFoto(); }
/* Lo stato di Documenti (elenchi, schede, PSC, fascicolo, manutenzione, CAM…) e i modelli Word
   dello studio in uso, perché l'assistente veda le stesse domande e sezioni: vanno con il lavoro. */
export function fotografiaDocumenti(dati) {
  ultimiDocumenti = (dati && dati.stato) || null;
  ultimiGuidati = (dati && dati.guidati) || null;
  scriviFoto();
}

/* ── 3. le proposte arrivate ────────────────────────────────────────────── */
let consegnaInCorso = false;
export async function consegnaProposte() {
  const n = nativo();
  if (!n || !attivo || consegnaInCorso) return;
  consegnaInCorso = true;
  try {
    const r = await n.ia('in-attesa');
    const mio = percorsoCorrente() || null;
    for (const { destinazione = {}, pacchetto } of (r && r.proposte) || []) {
      // per questa finestra: lo stesso file, o (lavoro non salvato) lo stesso posto
      const perMe = destinazione.percorso ? destinazione.percorso === mio : destinazione.posto === r.posto;
      if (!perMe) continue;
      // la parte per Documenti va a Documenti (solo nella completa); il resto a Lavoro
      const { documenti, ...resto } = pacchetto;
      const perDocumenti = Array.isArray(documenti) && documenti.length && APP_REGISTRY.some(a => a.id === 'documenti');
      const quante = (k) => (Array.isArray(resto[k]) ? resto[k].length : 0);
      const nv = quante('voci'), perLavoro = nv + quante('analisi') + quante('testi') + quante('campi') + quante('qe') + quante('modifiche') + quante('misureSal') + quante('atti') + quante('giornale') + quante('economie') + quante('riserve') + quante('articoli') + quante('crono') + quante('completa') + quante('pratiche');
      const servono = [...(perLavoro || !perDocumenti ? ['lavoro'] : []), ...(perDocumenti ? ['documenti'] : [])];
      const manca = servono.find(id => !loadedFrames[id]);
      if (manca) { launchApp(manca); return; } // si riprende quando è pronto (app:ready)
      if (perLavoro || !perDocumenti) loadedFrames['lavoro'].contentWindow.postMessage({ type: 'hub:richiesta', da: 'ia', richiesta: { cosa: 'proposte', pacchetto: resto } }, '*');
      if (perDocumenti) loadedFrames['documenti'].contentWindow.postMessage({ type: 'hub:richiesta', da: 'ia', richiesta: { cosa: 'proposte', pacchetto: { id: pacchetto.id, ts: pacchetto.ts, da: pacchetto.da, titolo: pacchetto.titolo, fonti: pacchetto.fonti, documenti } } }, '*');
      await n.ia('prese', { id: pacchetto.id });
      // voci, analisi, testi, dati del lavoro, righe del quadro economico, documenti: tutto conta
      const tutte = perLavoro + (perDocumenti ? documenti.length : 0);
      const cosa = nv === tutte ? `${nv} ${nv === 1 ? 'voce' : 'voci'}` : tutte === 1 ? 'una cosa' : `${tutte} cose`;
      const dove = perDocumenti && perLavoro ? 'in Lavoro e in Documenti' : perDocumenti ? 'in Documenti' : 'in Lavoro';
      hubToast(`${pacchetto.da || 'L\'assistente'} propone ${cosa}${pacchetto.titolo ? ` («${pacchetto.titolo}»)` : ''}: le trovi ${dove}, da accettare o scartare.`);
    }
  } catch { /* si riprova al prossimo arrivo */ } finally { consegnaInCorso = false; }
}

/* ── 1. il pannello ─────────────────────────────────────────────────────── */
function rigaCliente(c) {
  const st = c.errore ? 'Configurazione illeggibile'
    : c.collegato ? (c.aggiornato ? 'Collegato' : 'Collegato a un\'altra copia di Quadra')
    : c.presente ? 'Da collegare' : 'Non trovato su questo computer';
  const azioni = c.errore ? ''
    : c.collegato
      ? `${c.aggiornato ? '' : `<button class="ehb-btn ehb-btn--accent" onclick="iaCollega('${c.id}')">Aggiorna</button>`}<button class="ehb-btn" onclick="iaScollega('${c.id}')">Scollega</button>`
      : `<button class="ehb-btn ehb-btn--accent" onclick="iaCollega('${c.id}')" ${c.presente ? '' : 'title="L\'assistente non sembra installato: la configurazione si prepara lo stesso, per quando lo installerai"'}>Collega</button>`;
  return `
    <div class="ia-row${c.collegato ? ' is-on' : ''}${c.presente || c.collegato ? '' : ' is-assente'}">
      <span class="ia-row__t">
        <b>${escHtml(c.nome)}</b>
        <small>${escHtml(st)}${c.collegato || c.presente ? ` · ${escHtml(c.nota)}` : ''}${c.errore ? ` · ${escHtml(c.errore)}` : ''}</small>
      </span>
      <span class="ia-row__a">${azioni}</span>
    </div>`;
}

export function renderIa() {
  const box = document.getElementById('ia-body');
  if (!box || !stato) return;
  if (!stato.disponibile) {
    box.innerHTML = '<p class="bk-warn">In questa copia di Quadra manca il server per gli assistenti (<code>mcp/quadra-mcp.cjs</code>). Nell\'app installata c\'è già; dai sorgenti si prepara con <code>npm run build:web</code>.</p>';
    return;
  }
  box.innerHTML = `
    <p>Collega l'assistente IA che usi già: potrà leggere il <b>lavoro aperto</b>, cercare nei <b>prezzari</b> e <b>proporre voci</b> per il computo. Non modifica niente da sé: le proposte arrivano in Lavoro e sei tu ad accettarle, correggerle o scartarle, con descrizione e prezzo presi dal prezzario.</p>
    <div class="ia-list">${stato.clienti.map(rigaCliente).join('')}</div>
    <details class="ia-altri">
      <summary>Un altro assistente</summary>
      <p>Per un assistente che non è nell'elenco (Claude Code, Gemini, un altro programma compatibile MCP) copia questa configurazione nelle sue impostazioni MCP, poi spunta la casella.</p>
      <div class="bk-acts">
        <button class="ehb-btn" onclick="iaCopiaConfigurazione()">Copia la configurazione</button>
        <label class="ia-manuale"><input type="checkbox" ${stato.manuale ? 'checked' : ''} onchange="iaManuale(this.checked)"> Ho collegato un altro assistente</label>
      </div>
    </details>
    <p class="hub-guide-note">Quadra funziona uguale senza assistente. Quello che l'assistente legge (il lavoro aperto) va al servizio IA che usi, salvo i modelli sul computer come LM Studio. ChatGPT per ora si collega solo a server in rete, non a un programma sul computer: con Quadra non si può collegare.</p>`;
}

async function aggiornaStato(promessa) {
  try {
    const r = await promessa;
    if (r && r.error) { hubToast(r.error, { variant: 'bad' }); return null; }
    stato = r; attivo = !!r.attivo;
    renderIa();
    if (attivo && ultimaFoto) fotografiaLavoro(ultimaFoto);
    return r;
  } catch (e) { hubToast(String(e && e.message || e), { variant: 'bad' }); return null; }
}

export async function openIa() {
  closeSettings();
  const n = nativo();
  if (!n) return;
  document.getElementById('ia-overlay')?.classList.add('open');
  await aggiornaStato(n.ia('stato'));
}
export function closeIa() { document.getElementById('ia-overlay')?.classList.remove('open'); }

export async function iaCollega(id) {
  const r = await aggiornaStato(nativo().ia('collega', { cliente: id }));
  if (r && r.esito) hubToast(`Collegato. ${r.esito.nota || ''}`);
}
export async function iaScollega(id) {
  const r = await aggiornaStato(nativo().ia('scollega', { cliente: id }));
  if (r) hubToast('Scollegato: l\'assistente non vede più Quadra.');
}
export async function iaManuale(si) { await aggiornaStato(nativo().ia('manuale', { si })); }
export async function iaCopiaConfigurazione() {
  try { await navigator.clipboard.writeText(stato.configurazione); hubToast('Configurazione copiata.'); }
  catch { prompt('Copia questa configurazione:', stato.configurazione); }
}
