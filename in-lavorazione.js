/**
 * GLI ELABORATI IN LAVORAZIONE: chi ha preso in carico che cosa.
 *
 * Il lavoro (.quadra) ha un solo scrittore alla volta (blocco.js); gli elaborati
 * invece si scrivono in tanti, ognuno il suo, in Word. Per questo la presa in
 * carico NON sta nel .quadra ma accanto, nella cartella dei documenti del lavoro:
 *
 *   «Piazza - Documenti/In lavorazione/»
 *      Relazione generale.docx        ← il Word che Quadra ha preparato e che si completa
 *      Relazione generale.pdf         ← (facoltativo) il PDF salvato da Word, per le emissioni
 *      .esecutivo.relazione.json      ← chi, da quando, a che punto (nascosto)
 *
 * Così chi ha il lavoro in sola lettura può comunque prendere in carico un
 * elaborato, completarlo e dire «completato»: non tocca il .quadra.
 * La scheda si crea in modo esclusivo («wx»): due che prendono lo stesso
 * elaborato nello stesso momento, uno solo ci riesce.
 *
 * CommonJS, senza Electron: lo usa main.js, lo provano i test.
 */
const fs = require('fs')
const path = require('path')

const STATI = ['in-corso', 'completato']

/** Il nome (nascosto) della scheda di una voce. */
const fileScheda = (voce) => `.${String(voce).replace(/[^\w.-]+/g, '_')}.json`

const nomeSicuro = (n) => {
  const s = path.basename(String(n || '')).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim()
  if (!s || s === '.' || s === '..') throw new Error('Nome di file non valido')
  return s
}

function leggiScheda(dir, voce) {
  try {
    const o = JSON.parse(fs.readFileSync(path.join(dir, fileScheda(voce)), 'utf8'))
    return o && typeof o.voce === 'string' && STATI.includes(o.stato) ? o : null
  } catch { return null }
}

function scriviScheda(dir, s, esclusivo) {
  const f = path.join(dir, fileScheda(s.voce))
  const testo = JSON.stringify(s, null, 2)
  if (esclusivo) {
    const fd = fs.openSync(f, 'wx')
    try { fs.writeSync(fd, testo) } finally { fs.closeSync(fd) }
    return
  }
  const tmp = `${f}.${process.pid}.tmp`
  fs.writeFileSync(tmp, testo)
  fs.renameSync(tmp, f)
}

/** È mia? La stessa persona sullo stesso computer. */
const mia = (s, io) => !!s && s.chi === (io.chi || '') && s.computer === (io.computer || '')

/** Tutte le schede della cartella (vuoto se la cartella non c'è). */
function elenco(dir) {
  let nomi = []
  try { nomi = fs.readdirSync(dir) } catch { return [] }
  const out = []
  for (const n of nomi) {
    if (!/^\..+\.json$/.test(n)) continue
    try {
      const o = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'))
      if (!o || typeof o.voce !== 'string' || !STATI.includes(o.stato)) continue
      // il Word c'è ancora? E il PDF salvato da Word, accanto, è più recente del Word?
      const w = o.file ? path.join(dir, o.file) : null
      const stw = w && fs.existsSync(w) ? fs.statSync(w) : null
      const pdf = o.file ? path.join(dir, o.file.replace(/\.[^.]+$/, '') + '.pdf') : null
      const stp = pdf && fs.existsSync(pdf) ? fs.statSync(pdf) : null
      out.push({ ...o, manca: !stw, ...(stw ? { modificato: new Date(stw.mtimeMs).toISOString() } : {}), pdf: !!(stp && stw && stp.mtimeMs >= stw.mtimeMs - 1000) })
    } catch { /* scheda illeggibile: come assente */ }
  }
  return out
}

/**
 * Prende in carico un elaborato. o: { file, dati?, base?, titolo? }.
 * Il Word si scrive SOLO se non c'è già (dentro può esserci il lavoro di qualcuno).
 * → { ok, scheda, nuovo } | { occupato: scheda }
 */
function prendi(dir, voce, io, o = {}) {
  fs.mkdirSync(dir, { recursive: true })
  const file = nomeSicuro(o.file)
  const ora = (o.ora ? new Date(o.ora) : new Date()).toISOString()
  const prima = leggiScheda(dir, voce)
  if (prima && prima.stato === 'in-corso' && !mia(prima, io) && !o.forza) return { occupato: prima }
  const s = {
    voce, chi: io.chi || '', computer: io.computer || '', da: ora, stato: 'in-corso',
    file: prima && prima.file && fs.existsSync(path.join(dir, prima.file)) ? prima.file : file,
    ...(o.titolo ? { titolo: String(o.titolo) } : {}),
    ...(o.base ? { base: String(o.base) } : prima && prima.base ? { base: prima.base } : {}),
  }
  if (prima && mia(prima, io) && prima.stato === 'in-corso') s.da = prima.da
  // il Word che resta tiene i suoi controlli contenuto, coi valori di allora (se la scheda li sa ancora)
  if (prima && prima.campi && s.file === prima.file) s.campi = prima.campi
  else if (o.campi && typeof o.campi === 'object') s.campi = o.campi
  if (!prima) {
    try { scriviScheda(dir, s, true) } catch (e) {
      if (e && e.code === 'EEXIST') { const altra = leggiScheda(dir, voce); if (altra && !mia(altra, io)) return { occupato: altra } } else throw e
    }
  } else scriviScheda(dir, s, false)
  const w = path.join(dir, s.file)
  let nuovo = false
  if (!fs.existsSync(w) && o.dati) {
    fs.writeFileSync(w, Buffer.from(o.dati), { flag: 'wx' }); nuovo = true
    // il Word nuovo: i dati nei suoi controlli contenuto sono quelli di adesso
    const c = leggiScheda(dir, voce)
    if (c && mia(c, io) && c.campi !== o.campi) { const n = { ...c, campi: o.campi && typeof o.campi === 'object' ? o.campi : undefined }; scriviScheda(dir, n, false) }
  }
  const dopo = leggiScheda(dir, voce)
  return dopo && mia(dopo, io) ? { ok: true, scheda: dopo, nuovo } : { occupato: dopo || s }
}

/** Completato (o di nuovo in corso). Solo chi lo ha in carico. → { ok, scheda } | { error } */
function imposta(dir, voce, io, stato, o = {}) {
  if (!STATI.includes(stato)) return { error: 'stato non valido' }
  const s = leggiScheda(dir, voce)
  if (!s) return { error: 'L\'elaborato non è in carico a nessuno' }
  if (!mia(s, io) && !o.forza) return { error: `L'elaborato è in carico a ${s.chi || 'un altro'}` }
  if (stato === 'completato' && !fs.existsSync(path.join(dir, s.file))) return { error: `Il file «${s.file}» non c'è più in «In lavorazione»` }
  const ora = (o.ora ? new Date(o.ora) : new Date()).toISOString()
  const n = { ...s, stato, ...(stato === 'completato' ? { completato: ora } : {}) }
  if (stato !== 'completato') delete n.completato
  scriviScheda(dir, n, false)
  return { ok: true, scheda: n }
}

/** Lascia l'elaborato: la scheda si toglie, il Word resta (chi lo riprende riparte da lì). */
function lascia(dir, voce, io, o = {}) {
  const s = leggiScheda(dir, voce)
  if (!s) return { ok: true }
  if (!mia(s, io) && !o.forza) return { error: `L'elaborato è in carico a ${s.chi || 'un altro'}` }
  try { fs.unlinkSync(path.join(dir, fileScheda(voce))) } catch { /* già tolta */ }
  return { ok: true }
}

/** Word tiene aperto un file? Accanto c'è il suo «~$…» (il nome, coi primi caratteri tolti se è lungo). */
function apertoInWord(dir, file) {
  const n = nomeSicuro(file)
  return ['~$' + n, '~$' + n.slice(1), '~$' + n.slice(2)].some((x) => fs.existsSync(path.join(dir, x)))
}

/**
 * I dati del lavoro aggiornati nel Word (i controlli contenuto): il file nuovo e
 * i valori che ora ci sono. Non mentre Word lo tiene aperto: al salvataggio lo
 * riscriverebbe com'era. → { ok, scheda } | { aperto } | { error }
 */
function aggiornaWord(dir, voce, io, dati, campi, o = {}) {
  const s = leggiScheda(dir, voce)
  if (!s) return { error: 'L\'elaborato non è in carico a nessuno' }
  if (!mia(s, io) && !o.forza) return { error: 'L\'elaborato è in carico a ' + (s.chi || 'un altro') }
  // senza dati: nel Word non c'era niente da cambiare, si registrano solo i valori
  if (dati) {
    if (apertoInWord(dir, s.file)) return { aperto: true }
    const w = path.join(dir, nomeSicuro(s.file))
    if (!fs.existsSync(w)) return { error: 'Il file «' + s.file + '» non c\'è più in «In lavorazione»' }
    const tmp = w + '.' + process.pid + '.tmp'
    fs.writeFileSync(tmp, Buffer.from(dati))
    fs.renameSync(tmp, w)
  }
  const n = { ...s, campi: { ...(s.campi || {}), ...(campi || {}) } }
  scriviScheda(dir, n, false)
  return { ok: true, scheda: n }
}

/** Il PDF salvato da Word accanto al file, se è più recente del Word. */
function pdfAccanto(dir, file) {
  const w = path.join(dir, nomeSicuro(file))
  const p = w.replace(/\.[^.]+$/, '') + '.pdf'
  if (!fs.existsSync(w) || !fs.existsSync(p)) return null
  return fs.statSync(p).mtimeMs >= fs.statSync(w).mtimeMs - 1000 ? p : null
}

module.exports = { STATI, fileScheda, leggiScheda, elenco, prendi, imposta, lascia, pdfAccanto, mia, apertoInWord, aggiornaWord }
