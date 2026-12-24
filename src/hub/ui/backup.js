/* hub — Backup dati: quello che lo studio ha costruito lavorando (libreria voci con
   le Analisi Prezzi, vocabolario categorie, modelli di struttura, dati dello studio e
   prezzari importati), esportato e reimportato. I lavori NO: stanno nei loro file .quadra. */
import { readAuth } from '../../shared/session-profile'
import { PARTI, anteprima, esporta, importa as importaMemoria, inventario, valida } from '../../shared/memoria-studio'
import { elencoPrezzariSalvati, ripristinaPrezzario, tuttiIPrezzari } from '../../shared/prezzari/archivio'
import { copiaPrezzari } from './ia.js'
import { dlHub } from './progetto.js'
import { escHtml } from './shell.js'
import { studioCambiato } from './studio.js'
import { closeSettings } from './tema.js'

/* Aspetto: menu grafico separato (palette, font, dimensione testo, densità, ombre,
   animazioni). I controlli sono gli stessi .set-row/.set-seg spostati qui: i gestori
   setFont/setPalette/… agiscono per classe/data-* globali → funzionano senza modifiche. */
/* ── BACKUP DATI ───────────────────────────────────────────────────────────────────────
   Lavorando, lo studio costruisce: le voci composte con le loro Analisi Prezzi, il
   vocabolario delle categorie, i modelli di struttura dei computi.
   È il capitale dello studio — vale più del singolo progetto, perché il progetto finisce
   e questo resta. Ma vive nel browser di UNA macchina: il collega non ce l'ha, il PC nuovo
   riparte da zero, e se il disco muore è perso. Il server aziendale risolverà tutto questo;
   finché non c'è, un file che si esporta e si importa è ciò che rende quel capitale
   trasferibile — e sarà esattamente il payload che il server sincronizzerà domani. */
export function bkCompanyId() {
  try { return (readAuth() || {}).companyId || null } catch { return null }
}
export function bkStudio() {
  try { const a = readAuth(); return (a && (a.companyName || a.companyId)) || 'studio' } catch { return 'studio' }
}
/** Le parti che l'utente ha spuntato (di default: tutte quelle che contengono qualcosa). */
export function bkPartiScelte() {
  return [...document.querySelectorAll('#bk-list input[type=checkbox]:checked')].map(c => c.dataset.id);
}
/* I prezzari importati (anche quelli corretti a mano) stanno in IndexedDB, non in
   localStorage: si contano a parte, e sono una riga in più dell'elenco. */
const PREZZARI = 'prezzari';
async function quantiPrezzari() {
  try { return (await elencoPrezzariSalvati()).length; } catch { return 0; }
}
export async function renderBackup() {
  const box = document.getElementById('bk-list'); if (!box) return;
  const inv = inventario(localStorage, bkCompanyId());
  const nPrz = await quantiPrezzari();
  const totale = inv.reduce((s, x) => s + x.n, 0) + nPrz;
  const warn = document.getElementById('bk-warn');
  if (warn) warn.hidden = totale > 0 ? false : true;
  const riga = (id, nome, cosa, n, mostra) => `
    <label class="bk-row${n ? '' : ' is-vuota'}" title="${escHtml(cosa)}">
      <input type="checkbox" data-id="${id}" ${n ? 'checked' : 'disabled'}>
      <span class="bk-row__t">
        <b>${escHtml(nome)}</b>
        <small>${escHtml(cosa)}</small>
      </span>
      <span class="bk-row__n">${n ? mostra : '—'}</span>
    </label>`;
  box.innerHTML = inv.map(({ parte, n }) => riga(parte.id, parte.nome, parte.cosa, n, parte.unico ? 'sì' : n)).join('')
    + riga(PREZZARI, 'Prezzari importati', 'I prezzari letti da file (xlsx, xml, csv…) e quelli corretti a mano. Quelli installati col programma non servono: ci sono già.', nPrz, nPrz)
    + (totale ? '' : '<div class="bk-empty">Non c\'è ancora niente da salvare. Si riempie da sé mentre lavori: quando salvi una voce composta in Libreria, salvi un modello di struttura, inserisci i dati dello studio o importi un prezzario.</div>');
}
export function openBackup() {
  closeSettings();
  renderBackup();
  document.getElementById('backup-overlay')?.classList.add('open');
}
export function closeBackup() { document.getElementById('backup-overlay')?.classList.remove('open'); }

export async function backupEsporta() {
  const scelte = bkPartiScelte();
  if (!scelte.length) { alert('Scegli almeno una parte da salvare.'); return; }
  const parti = scelte.filter((id) => id !== PREZZARI);
  const dump = esporta(localStorage, { companyId: bkCompanyId(), studio: bkStudio(), parti: parti.length ? parti : ['-'] });
  if (scelte.includes(PREZZARI)) {
    try { dump.prezzari = await tuttiIPrezzari(); } catch { alert('Non riesco a leggere i prezzari importati: il backup esce senza.'); }
  }
  const oggi = new Date().toISOString().slice(0, 10);
  dlHub(JSON.stringify(dump), `backup-quadra-${(bkCompanyId() || 'studio')}-${oggi}.json`, 'application/json');
}
/* Importare UNISCE: due colleghi che si scambiano la memoria non devono cancellarsi il
   lavoro a vicenda. E prima di scrivere qualsiasi cosa si dice COSA c'è nel file: un
   backup che sovrascrive in silenzio non è un backup, è un incidente. */
export async function backupImporta(input) {
  const f = input.files && input.files[0];
  input.value = '';
  if (!f) return;
  let j = null;
  try { j = JSON.parse(await f.text()); } catch (e) { alert('Questo file non si legge: non è un backup di Quadra.'); return; }
  if (!valida(j)) { alert('Questo non è un backup di Quadra (schema non riconosciuto). Non è stato toccato nulla.'); return; }
  const parti = anteprima(j);
  const prezzari = Array.isArray(j.prezzari) ? j.prezzari.filter((p) => p && p.filename && Array.isArray(p.rows)) : [];
  if (!parti.length && !prezzari.length) { alert('Il backup è vuoto: non c\'è niente da importare.'); return; }
  const quando = (j.esportata || '').slice(0, 10);
  const elenco = parti.map(p => `  · ${p.parte.nome}: ${p.parte.unico ? 'sì' : p.n}`)
    .concat(prezzari.length ? [`  · Prezzari importati: ${prezzari.length}`] : []).join('\n');
  const ok = confirm(
    `Backup di «${j.studio}»${quando ? ` del ${quando}` : ''}\n\n${elenco}\n\n` +
    'Verrà UNITO al tuo: le tue decisioni restano, arrivano solo quelle che qui non c\'erano.\n\nProcedo?');
  if (!ok) return;
  const esiti = importaMemoria(localStorage, j, { companyId: bkCompanyId(), modo: 'unisci' });
  // un dato unico (i dati dello studio) conta uno, non quanti campi ha
  let nuovi = esiti.reduce((s, e) => s + (e.parte.unico ? (e.dopo && !e.prima ? 1 : 0) : Math.max(0, e.dopo - e.prima)), 0);
  // i prezzari con lo stesso nome di file già su questo computer restano quelli di qui
  let przNuovi = 0;
  for (const p of prezzari) { try { if (await ripristinaPrezzario(p)) przNuovi++; } catch { /* uno rotto non ferma gli altri */ } }
  nuovi += przNuovi;
  if (przNuovi) copiaPrezzari();
  studioCambiato(); // e agli altri computer dello studio, se c'è la cartella
  await renderBackup();
  alert(nuovi
    ? `Importato: ${nuovi} elementi nuovi${przNuovi ? ` (di cui ${przNuovi} prezzar${przNuovi === 1 ? 'io' : 'i'})` : ''}.\nRiapri i tool per vederli.`
    : 'Importato: non c\'era nulla che tu non avessi già.');
}
