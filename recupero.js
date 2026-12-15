/**
 * LE COPIE DI RECUPERO, UNA PER FINESTRA.
 *
 * Il lavoro non salvato di ogni finestra si copia ogni minuto nella cartella dati
 * di Quadra (l'hub chiede, main.js scrive). Con una copia sola per tutte, due
 * finestre si sovrascrivevano a vicenda: dopo un crash si ritrovava il lavoro di
 * una sola, e il «Salva» di una cancellava la copia dell'altra.
 *
 * Ogni finestra prende un POSTO (1, 2, 3…: il più basso libero) e scrive solo il
 * suo file: «recupero.quadra» per il posto 1 (lo stesso nome di prima: una copia
 * rimasta da una versione precedente si ritrova), «recupero-2.quadra» e così via
 * per gli altri. Al riavvio si riapre una finestra per ogni copia rimasta, al suo
 * posto: ognuna chiede se ripristinare la sua.
 *
 * CommonJS, senza Electron: lo usa main.js, lo provano i test.
 */
const fs = require('fs')
const path = require('path')

/** Il nome del file della copia di un posto. */
const nomeCopia = (posto) => (posto > 1 ? `recupero-${posto}.quadra` : 'recupero.quadra')

/** Il posto di un nome di file, o null se non è una copia di recupero. */
function postoDi(nome) {
  const m = /^recupero(?:-(\d+))?\.quadra$/.exec(nome)
  if (!m) return null
  const n = m[1] ? Number(m[1]) : 1
  return n >= 1 ? n : null
}

/** Il posto più basso che nessuna finestra aperta occupa. */
function postoLibero(occupati) {
  const usati = new Set(occupati)
  let n = 1
  while (usati.has(n)) n++
  return n
}

/** I posti che hanno una copia nella cartella, in ordine. */
function postiConCopia(cartella) {
  let nomi = []
  try { nomi = fs.readdirSync(cartella) } catch { return [] }
  return nomi.map(postoDi).filter((n) => n != null).sort((a, b) => a - b)
}

/** Il percorso della copia di un posto. */
const fileCopia = (cartella, posto) => path.join(cartella, nomeCopia(posto))

module.exports = { nomeCopia, postoDi, postoLibero, postiConCopia, fileCopia }
