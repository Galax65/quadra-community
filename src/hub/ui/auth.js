/* hub — utenti, profilo (fisso, locale), sessione e visibilità dei tool per utente. */
import { CHIAVE_PROFILO, leggiProfilo } from '../../shared/studio/profilo'
import { writeAuth } from '../../shared/session-profile'
import { aziendaSalvata, companyLogoHtml, findCompany, recapitiAzienda, studio } from '../data/companies'
import { APP_REGISTRY } from '../data/registry'
import { findUser, normalizeUsers } from '../data/users'
import { isToolVisible } from '../engine/index'
import { applyFont, broadcastFont, resolveFont, suiteFont } from './aspetto.js'
import { loadedFrames } from './frames.js'
import { refreshProfileUI } from './guida.js'
import { renderList, renderWelcomeCards } from './navigazione.js'
import { escHtml } from './shell.js'

/* ── Profilo (mono-studio locale, nessun login) ──
   Quadra è per un singolo studio self-hosted: non c'è login né sessione
   da scadere. All'avvio si entra sempre con un profilo admin locale fisso,
   scritto in sessionStorage (vedi shared/session-profile) così i tool aperti
   in iframe (stessa origine) lo riconoscono — usato in particolare dal gate
   difensivo di Amministrazione (Centro di controllo), che va protetto anche aprendo il suo
   HTML direttamente fuori dall'hub. */
export let authProfile = null;

/* ── Utenti aziendali (PREDISPOSIZIONE locale, gestiti dall'admin) ──
   Store in localStorage['hub:users'], seminato da SEED_USERS al primo avvio.
   L'admin li gestisce dal pannello; il login aziendale li riconosce. */
export const USERS_KEY = 'hub:users';
export let hubUsers = [];
export function loadUsers() {
  try { hubUsers = normalizeUsers(JSON.parse(localStorage.getItem(USERS_KEY) || 'null')); }
  catch (e) { hubUsers = normalizeUsers(null); }
}
export function persistUsers() {
  try { localStorage.setItem(USERS_KEY, JSON.stringify(hubUsers)); } catch (e) {}
}

/* Logica PURA in src/hub/engine/visibility.ts (testata): tutti i tool sono
   visibili di default, l'unico gate è `adminOnly` (solo admin). */
export function isToolEnabledForCurrentUser(id) {
  const app = APP_REGISTRY.find(a => a.id === id);
  if (!app) return false;
  return isToolVisible(app, { isAdmin: !!(authProfile && authProfile.role === 'admin') });
}
export function enabledApps() { return APP_REGISTRY.filter(a => isToolEnabledForCurrentUser(a.id)); }
/* Ridisegna lista, welcome e conteggio secondo i flag correnti. */
export function refreshToolVisibility() {
  renderList(enabledApps());
  renderWelcomeCards();
}
export const USER_ICON = '<svg class="prof-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
/* Il nome da mostrare: il tecnico (titolo, nome e cognome) e sotto lo studio. Mai «admin», che è solo
   il ruolo interno. `nome` vuoto = nessuno l'ha ancora scritto. */
function chiLavora() {
  const p = leggiProfilo(), azienda = aziendaProfilo();
  const nome = [p.titolo, p.nome].filter(Boolean).join(' ');
  return p.nome ? { nome, sotto: azienda ? azienda.name : '' } : { nome: '', sotto: azienda ? azienda.name : 'Scrivi il tuo nome' };
}
/* Impostazioni: icona utente e nome.
   Logo azienda discreto nel footer solo per i profili aziendali (admin → niente). */
export function renderAuthProfile() {
  const row = document.getElementById('set-profile');
  const who = document.getElementById('set-prof-who');
  const adminBtn = document.getElementById('set-prof-admin');
  const sideCo = document.getElementById('side-company');
  if (!row || !who) return;
  if (!authProfile) {
    row.hidden = true;
    if (sideCo) { sideCo.hidden = true; sideCo.innerHTML = ''; }
    return;
  }
  const { nome, sotto } = chiLavora();
  who.innerHTML = `${USER_ICON}<span class="set-prof__name">${escHtml(nome || sotto)}</span>`;
  row.hidden = false;
  if (adminBtn) adminBtn.hidden = authProfile.role !== 'admin';
  const company = aziendaProfilo();
  if (sideCo) {
    // Chi lavora, SEMPRE: il tecnico e il suo studio, com'è scritto nella pagina «Tecnico»
    // (o in Amministrazione). Finché non c'è un nome, il riquadro porta a scriverlo.
    const logo = company ? companyLogoHtml(company, 'side-co__logo') : USER_ICON;
    sideCo.innerHTML = `<button type="button" class="side-co__b" onclick="apriTecnico()" title="Il tecnico di questo computer: nome, iscrizione, recapiti. In ogni lavoro si può scegliere chi firma">${logo}`
      + `<span class="side-co__txt"><span class="side-co__user">${escHtml(nome || sotto)}</span>${nome && sotto ? `<span class="side-co__name">${escHtml(sotto)}</span>` : ''}</span></button>`;
    sideCo.hidden = false;
  }
}
/* Brand azienda per le STAMPE dei tool: ragione sociale + indirizzo +
   HTML del logo (template/immagine). null per admin (nessuna intestazione). */
export function currentCompanyBrand() {
  const co = aziendaProfilo();
  if (!co) return null;
  return { name: co.name, address: recapitiAzienda(co), logoHtml: companyLogoHtml(co) };
}
/* L'azienda del profilo; per l'admin locale (Quadra è mono-studio) lo studio, ma solo
   dopo che l'utente l'ha personalizzato in Amministrazione → Azienda: il demo non
   finisce nelle intestazioni dei documenti. */
function aziendaProfilo() {
  if (authProfile && authProfile.companyId) return findCompany(authProfile.companyId);
  return aziendaSalvata() ? studio() : null;
}
/* Amministrazione salva i dati dello studio in localStorage: l'hub (stessa origine)
   riceve l'evento storage, ridisegna il profilo e lo ripassa a tutti i tool. */
export function ascoltaAzienda() {
  window.addEventListener('storage', (e) => {
    if (e.key === CHIAVE_PROFILO) renderAuthProfile(); // il nome del tecnico, scritto in Lavoro
    if (e.key !== 'hub:azienda') return;
    renderAuthProfile(); broadcastCompany();
  });
}
/* Propaga l'azienda a TUTTI i frame aperti (via bus). I tool la useranno nei documenti. */
export function broadcastCompany() {
  const company = currentCompanyBrand();
  Object.values(loadedFrames).forEach(f => {
    try { f.contentWindow.postMessage({ type: 'hub:set-company', company }, '*'); } catch (e) {}
  });
}

/* Nessun login, nessun logout: Quadra è mono-studio locale, si entra
   sempre con un profilo admin locale fisso (vedi initAuth). */

/* Avvio: nessun gate. Il profilo admin locale è sintetizzato subito e scritto
   in sessionStorage (vedi shared/session-profile) — così i tool caricati in
   iframe dall'hub (stessa origine) lo trovano, in particolare il gate
   difensivo di Amministrazione (Centro di controllo) se il suo HTML viene aperto fuori
   dall'hub. Un gate lato client offline non sarebbe comunque un confine di
   sicurezza reale: qui serve solo a riconoscere "sono stato aperto dall'hub". */
export function initAuth() {
  loadUsers();
  authProfile = { azienda: 'admin', utente: 'admin', role: 'admin', companyId: null, ts: Date.now() };
  writeAuth(authProfile);
  resolveFont(); applyFont(); broadcastFont(suiteFont);
  renderAuthProfile();
  refreshProfileUI();
}
