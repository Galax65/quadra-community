/**
 * IL BLOCCO DI UN LAVORO: un solo scrittore alla volta.
 *
 * Lo studio tiene i lavori su una cartella condivisa (NAS, server). Chi apre un
 * lavoro lo prende IN MODIFICA: accanto al file si scrive un piccolo file di
 * blocco, nascosto («.Piazza.quadra.blocco»), con chi, su quale computer, da
 * quando, e un BATTITO che si rinnova ogni minuto finché il lavoro è aperto.
 * Chi lo apre dopo lo vede occupato e lo apre in SOLA LETTURA: legge tutto,
 * sempre aggiornato, ma non lo sovrascrive.
 *
 * Un blocco senza battito da più di DURATA è abbandonato (un computer spento,
 * un crash): si riprende. Si può anche prendere comunque, a ragion veduta: chi
 * lo aveva se ne accorge al battito dopo, e passa in sola lettura.
 *
 * Il file di blocco si crea in modo esclusivo (flag «wx»): se due lo prendono
 * nello stesso istante, uno solo ci riesce. Su un NAS è affidabile; su una
 * cartella sincronizzata (Dropbox, iCloud) no, ed è per questo che Quadra non
 * la consiglia per lavorare in più persone.
 *
 * CommonJS, senza Electron: lo usa main.js, lo provano i test.
 */
const fs = require('fs')
const path = require('path')

/** Senza battito da tanto, il blocco è abbandonato. */
const DURATA = 3 * 60 * 1000

const fileBlocco = (p) => path.join(path.dirname(p), `.${path.basename(p)}.blocco`)

/** Il blocco di un lavoro, o null. */
function leggi(p) {
  try {
    const o = JSON.parse(fs.readFileSync(fileBlocco(p), 'utf8'))
    return o && typeof o.sessione === 'string' ? o : null
  } catch { return null }
}

/** Il blocco è di qualcuno che c'è ancora? */
const vivo = (b, ora = Date.now()) => !!b && ora - Date.parse(b.battito || b.da || '') < DURATA

const mio = (b, io) => !!b && b.sessione === io.sessione

function scrivi(p, b, esclusivo) {
  const f = fileBlocco(p)
  const testo = JSON.stringify(b)
  if (esclusivo) {
    const fd = fs.openSync(f, 'wx')
    try { fs.writeSync(fd, testo) } finally { fs.closeSync(fd) }
    return
  }
  const tmp = `${f}.${process.pid}.tmp`
  fs.writeFileSync(tmp, testo)
  fs.renameSync(tmp, f)
}

/**
 * Prende il lavoro in modifica. io: { sessione, chi, computer }.
 * → { ok: true } | { occupato: blocco } (di un altro, vivo).
 */
function prendi(p, io, o = {}) {
  const ora = o.ora ?? Date.now()
  const adesso = new Date(ora).toISOString()
  const prima = leggi(p)
  if (prima && mio(prima, io)) { scrivi(p, { ...prima, battito: adesso }, false); return { ok: true } }
  if (prima && vivo(prima, ora) && !o.forza) return { occupato: prima }
  const b = { sessione: io.sessione, chi: io.chi || '', computer: io.computer || '', da: adesso, battito: adesso }
  if (!prima) {
    try { scrivi(p, b, true) } catch (e) {
      if (e && e.code === 'EEXIST') { const altro = leggi(p); if (altro && !mio(altro, io)) return { occupato: altro } } else throw e
    }
  } else scrivi(p, b, false)
  // riletto: se nel frattempo l'ha preso un altro, è suo
  const dopo = leggi(p)
  return dopo && mio(dopo, io) ? { ok: true } : { occupato: dopo || b }
}

/** Il battito. → { ok } | { perso: blocco|null } (l'ha preso un altro, o il blocco non c'è più). */
function rinnova(p, io, ora = Date.now()) {
  const b = leggi(p)
  if (!b) {
    // sparito (cancellato a mano): si riprende, se nessuno l'ha preso
    return prendi(p, io, { ora }).ok ? { ok: true } : { perso: leggi(p) }
  }
  if (!mio(b, io)) return { perso: b }
  scrivi(p, { ...b, battito: new Date(ora).toISOString() }, false)
  return { ok: true }
}

/** Lascia il lavoro (solo se il blocco è suo). */
function lascia(p, io) {
  const b = leggi(p)
  if (b && mio(b, io)) { try { fs.unlinkSync(fileBlocco(p)) } catch { /* già tolto */ } }
}

/** Si può scrivere il file? Sì se il blocco è suo, o se non c'è nessuno vivo. */
function puoScrivere(p, io, ora = Date.now()) {
  const b = leggi(p)
  return !b || mio(b, io) || !vivo(b, ora)
}

module.exports = { DURATA, fileBlocco, leggi, vivo, prendi, rinnova, lascia, puoScrivere }
