/* hub — IL LAVORO IN PIÙ PERSONE: chi apre un lavoro da una cartella condivisa
   (NAS, server) lo prende IN MODIFICA; chi lo apre dopo lo trova occupato e lo
   apre in SOLA LETTURA, con una striscia in alto che dice chi lo ha, e lo vede
   aggiornarsi da solo ogni volta che quello salva.

   Il blocco vero (il file nascosto accanto al .quadra, il battito ogni minuto, il
   rifiuto di sovrascrivere) lo tiene il guscio desktop: main.js e blocco.js. Qui
   c'è solo il dialogo con la persona. Nel browser non c'è niente di tutto questo:
   un file scaricato non è condiviso. */
import { openModal } from '../../shared/ui/components/modal'
import { leggiProfilo } from '../../shared/studio/profilo'
import { chiLoTiene } from '../../shared/lavoro-condiviso'
import { hubToast } from './shell.js'
import { ripristinaVersione } from './storico.js'

const BATTITO_MS = 60000      // il blocco si rinnova ogni minuto (main lo dà per abbandonato dopo tre)
const GUARDA_MS = 30000       // in sola lettura: il collega lo ha lasciato?

const nativo = () => (window.ehubNative && typeof window.ehubNative.blocco === 'function') ? window.ehubNative : null
const chi = () => { try { return (leggiProfilo().nome || '').trim() } catch { return '' } }
const nomeDi = (p) => String(p || '').split(/[\\/]/).pop().replace(/\.(quadra|ehub)$/i, '')

/* Il lavoro aperto: il suo file e, se è in sola lettura, il blocco di chi lo ha. */
const corrente = { percorso: null, sola: null, libero: false }
let _battito = null
let _guarda = null
let _ganci = null   // { ricarica(percorso), salvaCopia(), dirty(), firma(), avvisaTool() } — da progetto.js

/** progetto.js si presenta una volta: come rileggere il file, come salvarne una copia. */
export function collegaBlocco(ganci) {
  _ganci = ganci
  const n = nativo()
  if (n && typeof n.onProgettoCambiato === 'function') n.onProgettoCambiato(cambiato)
}

/** Lo stato per i tool (hub:progetto): null se il lavoro è modificabile. */
export function solaLettura() {
  if (!corrente.sola) return null
  const { chi: c, computer, da, versione } = corrente.sola
  return { chi: c || '', computer: computer || '', da: da || '', ...(versione ? { versione: versione.quando } : {}) }
}

/**
 * PRIMA di aprire un lavoro: è libero? Se un collega lo ha in modifica, si chiede
 * come aprirlo. → 'scrittura' | 'lettura' | 'forza' | null (annullato).
 */
export async function decidiApertura(percorso) {
  const n = nativo()
  if (!n || !percorso) return 'scrittura'
  let s = null
  try { s = await n.blocco('stato', { percorso }) } catch { s = null }
  if (!s || s.error || !s.blocco || s.mio) return 'scrittura'
  // rimasto da una sessione di Quadra chiusa male su questo stesso computer: è nostro, si riprende
  if (s.stessoComputer) return 'forza'
  const scelta = await openModal({
    title: 'Il lavoro è in modifica da un collega',
    message: `«${nomeDi(percorso)}» è in modifica da ${chiLoTiene(s.blocco)}.\n\n` +
      'Aprilo in sola lettura: vedi tutto, e si aggiorna da solo ogni volta che lui salva. ' +
      'Prenderlo comunque in modifica gli toglie la possibilità di salvare: fallo solo se sei sicuro ' +
      'che non ci stia lavorando (per esempio, il suo computer si è spento).',
    actions: [
      { label: 'Annulla', variant: 'ghost', value: 'annulla' },
      { label: 'Prendilo comunque', value: 'forza' },
      { label: 'Apri in sola lettura', variant: 'accent', value: 'lettura' },
    ],
  })
  return scelta === 'lettura' || scelta === 'forza' ? scelta : null
}

/** DOPO aver aperto (o salvato con nome) un lavoro: lo si prende, o lo si guarda. */
export async function entraNelLavoro(percorso, modo = 'scrittura') {
  const n = nativo()
  if (!n || !percorso) return
  if (corrente.percorso && corrente.percorso !== percorso) await lasciaLavoro()
  if (modo === 'lettura') {
    let s = null
    try { s = await n.blocco('stato', { percorso }) } catch { s = null }
    if (s && s.blocco && !s.mio) { inSolaLettura(percorso, s.blocco); return }
  }
  let r = null
  try { r = await n.blocco('prendi', { percorso, chi: chi(), forza: modo === 'forza' }) } catch (e) { r = { error: String(e) } }
  if (r && r.ok) { inScrittura(percorso); return }
  if (r && r.occupato) { inSolaLettura(percorso, r.occupato); hubToast(`Aperto in sola lettura: è in modifica da ${chiLoTiene(r.occupato)}`, { warn: true }); return }
  // cartella non scrivibile, NAS irraggiungibile: si lavora senza blocco, come prima
  inScrittura(percorso, { senzaBlocco: true })
}

/** Una versione dello storico, appena caricata: si guarda. Il suo lavoro non si prende e non si osserva.
 *  `v`: { percorso (del lavoro), file (della copia), quando }. */
export async function guardaCopia(v) {
  fermaTutto()
  corrente.percorso = null; corrente.sola = { chi: '', versione: v }; corrente.libero = false
  mostraStriscia()
  if (_ganci) _ganci.avvisaTool()
}

/** Lascia il lavoro (nuovo progetto, un altro lavoro): il blocco si toglie. */
export async function lasciaLavoro() {
  const n = nativo()
  const p = corrente.percorso
  fermaTutto()
  corrente.percorso = null; corrente.sola = null; corrente.libero = false
  mostraStriscia()
  if (!n || !p) return
  try { await n.blocco('lascia', { percorso: p }); await n.blocco('smetti', {}) } catch { /* cartella non raggiungibile */ }
}

/** Il «Salva» quando il lavoro è in sola lettura: solo una copia. → true se gestito qui. */
export async function salvaInSolaLettura() {
  if (!corrente.sola) return false
  const v = corrente.sola.versione
  const scelta = await openModal({
    title: v ? 'È una versione precedente' : 'Il lavoro è in sola lettura',
    message: v ? `Salvata ${v.quando}: si guarda e basta, e il file del lavoro non si tocca. Le tue modifiche si possono salvare come copia, in un altro file.` : `Lo ha in modifica ${chiLoTiene(corrente.sola)}: il suo file non si sovrascrive. ` +
      'Le tue modifiche si possono salvare come copia, in un altro file.',
    actions: [
      { label: 'Annulla', variant: 'ghost', value: 'annulla' },
      { label: 'Salva una copia…', variant: 'accent', value: 'copia' },
    ],
  })
  if (scelta === 'copia' && _ganci) await _ganci.salvaCopia()
  return true
}

/** Il salvataggio è stato rifiutato perché un altro ha preso il lavoro nel frattempo. */
export async function bloccoPerso(blocco) {
  if (!corrente.percorso) return
  const n = nativo()
  let b = blocco
  if (!b && n) { try { const s = await n.blocco('stato', { percorso: corrente.percorso }); b = s && s.blocco } catch { b = null } }
  inSolaLettura(corrente.percorso, b || { chi: '' })
  await openModal({
    title: 'Il lavoro è passato a un collega',
    message: `Lo ha preso in modifica ${chiLoTiene(b)}: ora sei in sola lettura e il suo file non si sovrascrive. ` +
      'Le modifiche che non hai salvato restano qui: salvale come copia con «Salva con nome», se ti servono.',
    actions: [{ label: 'Ho capito', variant: 'accent', value: 'ok' }],
  })
}

/**
 * Il file non è più quello che avevamo letto: mentre il blocco era scaduto (questo computer in stop,
 * la rete giù) un collega lo ha preso, salvato e chiuso. Il suo non si sovrascrive. → true se le
 * modifiche di qui sono salvate (in una copia).
 */
let _avvisoCambiato = false
export async function fileCambiato() {
  const p = corrente.percorso
  if (!p || !_ganci || _avvisoCambiato) return false
  fermaTutto() // niente battito: il blocco non è più nostro finché non si rilegge
  const rileggi = async () => {
    if (!(await _ganci.ricarica(p, { scarta: true }))) return false
    await entraNelLavoro(p)
    return true
  }
  if (!_ganci.dirty()) {
    if (!(await rileggi())) return false
    hubToast('Aggiornato: un collega ha salvato il lavoro mentre questo computer era fermo')
    return true
  }
  _avvisoCambiato = true
  try {
    const scelta = await openModal({
      title: 'Il file è stato cambiato da un collega',
      message: `«${nomeDi(p)}» non è più com'era quando lo hai aperto: qualcuno lo ha salvato mentre questo computer era fermo o scollegato. ` +
        'Per non cancellare il suo lavoro, non lo sovrascrivo. Salva le tue modifiche come copia, oppure rileggi il file: le tue modifiche non salvate si perdono.',
      actions: [
        { label: 'Annulla', variant: 'ghost', value: 'annulla' },
        { label: 'Rileggi il file', value: 'rileggi' },
        { label: 'Salva una copia…', variant: 'accent', value: 'copia' },
      ],
    })
    if (scelta === 'copia') return !!(await _ganci.salvaCopia())
    if (scelta === 'rileggi') await rileggi()
    return false
  } finally { _avvisoCambiato = false }
}

/* ── gli stati ── */

function fermaTutto() {
  clearInterval(_battito); _battito = null
  clearInterval(_guarda); _guarda = null
}

function inScrittura(percorso, o = {}) {
  const n = nativo()
  fermaTutto()
  const eraSola = !!corrente.sola
  corrente.percorso = percorso; corrente.sola = null; corrente.libero = false
  if (n) { try { n.blocco('smetti', {}) } catch { /* niente da smettere */ } }
  if (!o.senzaBlocco) _battito = setInterval(battito, BATTITO_MS)
  mostraStriscia()
  if (eraSola && _ganci) _ganci.avvisaTool()
}

function inSolaLettura(percorso, b) {
  const n = nativo()
  fermaTutto()
  corrente.percorso = percorso; corrente.sola = b || { chi: '' }; corrente.libero = false
  if (n) { try { n.blocco('osserva', { percorso }) } catch { /* senza osservatore: si ricarica a mano */ } }
  _guarda = setInterval(guarda, GUARDA_MS)
  mostraStriscia()
  if (_ganci) _ganci.avvisaTool()
}

async function battito() {
  const n = nativo()
  if (!n || !corrente.percorso || corrente.sola) return
  let r = null
  try { r = await n.blocco('rinnova', { percorso: corrente.percorso, chi: chi(), firma: _ganci ? _ganci.firma() : null }) } catch { return }
  if (r && r.cambiato) { await fileCambiato(); return }
  if (r && r.perso) await bloccoPerso(r.perso)
}

/* In sola lettura: il collega ha chiuso? Allora si può prendere. */
async function guarda() {
  const n = nativo()
  if (!n || !corrente.sola || !corrente.percorso) return
  let s = null
  try { s = await n.blocco('stato', { percorso: corrente.percorso }) } catch { return }
  if (!s || s.error) return
  const libero = !s.blocco
  if (s.blocco && !s.mio) corrente.sola = s.blocco
  if (libero !== corrente.libero) { corrente.libero = libero; mostraStriscia() }
}

/* Il file è cambiato su disco: il collega ha salvato. Si rilegge, se non ci sono
   modifiche fatte qui (che si perderebbero). */
async function cambiato(dati) {
  if (!corrente.sola || !dati || dati.percorso !== corrente.percorso || !_ganci) return
  if (_ganci.dirty()) {
    hubToast(`${(corrente.sola.chi || 'Il collega')} ha salvato il lavoro: non lo rileggo, perché qui ci sono modifiche non salvate. Prendilo in modifica o salvale come copia.`, { warn: true, ms: 12000 })
    return
  }
  await _ganci.ricarica(corrente.percorso)
  hubToast(`Aggiornato: ${(corrente.sola && corrente.sola.chi) || 'il collega'} ha salvato il lavoro`)
}

/* «Prendilo in modifica» dalla striscia. */
async function prendiDallaStriscia() {
  const n = nativo()
  if (!n || !corrente.sola || !_ganci) return
  const p = corrente.percorso
  if (!corrente.libero) {
    const s = await openModal({
      title: 'Prendere il lavoro in modifica?',
      message: `Lo ha ancora ${chiLoTiene(corrente.sola)}. Se lo prendi tu, lui non potrà più salvare sul file: fallo solo se sei sicuro che non ci stia lavorando.`,
      actions: [
        { label: 'Annulla', variant: 'ghost', value: 'annulla' },
        { label: 'Prendilo comunque', variant: 'accent', value: 'forza' },
      ],
    })
    if (s !== 'forza') return
  }
  if (_ganci.dirty()) {
    const s = await openModal({
      title: 'Modifiche fatte in sola lettura',
      message: 'Prendendolo in modifica il lavoro si rilegge dal file, com\'è ora: le modifiche fatte qui in sola lettura si perdono. Se ti servono, salvale prima come copia.',
      actions: [
        { label: 'Annulla', variant: 'ghost', value: 'annulla' },
        { label: 'Rileggi e prendilo', variant: 'accent', value: 'ok' },
      ],
    })
    if (s !== 'ok') return
  }
  let r = null
  try { r = await n.blocco('prendi', { percorso: p, chi: chi(), forza: !corrente.libero }) } catch (e) { r = { error: String(e) } }
  if (r && r.occupato) { corrente.sola = r.occupato; corrente.libero = false; mostraStriscia(); hubToast(`L'ha appena preso ${chiLoTiene(r.occupato)}`, { warn: true }); return }
  if (!r || !r.ok) { hubToast('Non riesco a prenderlo: ' + ((r && r.error) || 'cartella non raggiungibile'), { warn: true }); return }
  inScrittura(p)
  await _ganci.ricarica(p, { scarta: true })
  hubToast('Il lavoro è tuo: lo stai modificando')
}

/* ── la striscia in alto ── */

function mostraStriscia() {
  let el = document.getElementById('sola-lettura')
  if (!corrente.sola) { if (el) el.hidden = true; return }
  if (!el) {
    el = document.createElement('div')
    el.id = 'sola-lettura'
    el.setAttribute('role', 'status')
    const content = document.getElementById('content')
    const bar = document.getElementById('app-bar')
    if (content && bar) bar.after(el); else (content || document.body).prepend(el)
  }
  el.hidden = false
  el.replaceChildren()
  if (corrente.sola.versione) { strisciaVersione(el, corrente.sola.versione); return }
  const testo = document.createElement('span')
  testo.className = 'sl-testo'
  const b = document.createElement('b'); b.textContent = 'Sola lettura'
  testo.append(b, corrente.libero
    ? ' — nessuno lo ha più in modifica: puoi prenderlo tu.'
    : ` — lo ha in modifica ${chiLoTiene(corrente.sola)}. Si aggiorna da solo quando salva; qui non si salva sul suo file.`)
  const prendi = document.createElement('button')
  prendi.className = 'ehb-btn' + (corrente.libero ? ' ehb-btn--accent' : '')
  prendi.textContent = corrente.libero ? 'Prendilo in modifica' : 'Prendilo comunque…'
  prendi.onclick = () => prendiDallaStriscia()
  const copia = document.createElement('button')
  copia.className = 'ehb-btn ehb-btn--ghost'
  copia.textContent = 'Salva una copia…'
  copia.onclick = () => _ganci && _ganci.salvaCopia()
  el.append(testo, copia, prendi)
}

/* Una versione precedente: si torna al lavoro, o la si ripristina in un file nuovo. */
function strisciaVersione(el, v) {
  const testo = document.createElement('span')
  testo.className = 'sl-testo'
  const b = document.createElement('b'); b.textContent = 'Versione precedente'
  testo.append(b, ` — «${nomeDi(v.percorso)}» com'era ${v.quando}, in sola lettura. Il lavoro di adesso non è cambiato.`)
  const bottone = (etichetta, classe, fa) => { const x = document.createElement('button'); x.className = 'ehb-btn' + classe; x.textContent = etichetta; x.onclick = fa; return x }
  const conScarto = async (titolo, fa) => { if (_ganci && await _ganci.confermaScarto(titolo)) await fa() }
  el.append(testo,
    bottone('Torna al lavoro', ' ehb-btn--ghost', () => conScarto('Tornare al lavoro', () => _ganci.riapri(v.percorso))),
    bottone('Ripristina come copia', ' ehb-btn--accent', () => conScarto('Ripristinare la versione', () => ripristinaVersione(v.percorso, v.file))))
}
