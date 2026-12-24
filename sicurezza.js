/**
 * CHI PUÒ CHIEDERE CHE COSA AL GUSCIO. La pagina di Quadra gira isolata (contextIsolation, sandbox)
 * e chiede a main.js di leggere e scrivere file. Qui stanno le regole, senza Electron, così si provano:
 *
 *  - rispondono i comandi solo alla pagina principale di Quadra (Quadra.html di questa installazione),
 *    non a un'altra pagina né a un riquadro;
 *  - la finestra non va da nessun'altra parte: un indirizzo http(s) si apre nel browser del sistema,
 *    e solo se è un indirizzo vero; tutto il resto si nega. Quadra non apre finestre dalla pagina;
 *  - nessuna richiesta di rete dalle pagine, nemmeno da quella nascosta che stampa i PDF (un documento
 *    importato potrebbe avere un'immagine remota: direbbe a qualcuno che lo si è aperto);
 *  - dei permessi del browser (fotocamera, posizione, notifiche…) solo gli appunti e lo schermo intero.
 *
 * CommonJS: lo usa main.js, lo provano i test.
 */
const path = require('path')
const { fileURLToPath } = require('url')

const PERMESSI = new Set(['clipboard-read', 'clipboard-sanitized-write', 'fullscreen'])

/** L'indirizzo è la pagina di Quadra che sta in `radice`? (le maiuscole non contano: Mac e Windows) */
function paginaDiQuadra(indirizzo, radice) {
  try {
    const u = new URL(String(indirizzo))
    if (u.protocol !== 'file:') return false
    const piano = (p) => path.normalize(p).normalize('NFC').toLowerCase()
    return piano(fileURLToPath(`${u.protocol}//${u.host}${u.pathname}`)) === piano(path.join(radice, 'Quadra.html'))
  } catch { return false }
}
/** Un messaggio arrivato dal riquadro `da` (event.senderFrame) si ascolta? Solo dalla pagina, non da un riquadro dentro. */
const ascolta = (da, radice) => !!da && !da.parent && paginaDiQuadra(da.url, radice)

/** Un indirizzo da aprire nel browser del sistema: http o https, con un nome, senza credenziali. */
function esterno(indirizzo) {
  try {
    const u = new URL(String(indirizzo))
    return (u.protocol === 'https:' || u.protocol === 'http:') && !!u.hostname && !u.username && !u.password
  } catch { return false }
}
/** Dove può andare un riquadro della pagina: i tool (srcdoc) e le anteprime (blob). La pagina: solo se stessa. */
function puoAndare(indirizzo, principale, radice) {
  if (paginaDiQuadra(indirizzo, radice)) return principale
  return !principale && /^(about:(srcdoc|blank)([?#]|$)|blob:)/i.test(String(indirizzo))
}
const permesso = (nome) => PERMESSI.has(nome)
/** Una richiesta che una pagina può fare: tutto quello che non esce dal computer. */
const senzaRete = (indirizzo) => !/^(https?|wss?|ftp):/i.test(String(indirizzo))

module.exports = { paginaDiQuadra, ascolta, esterno, puoAndare, permesso, senzaRete }
