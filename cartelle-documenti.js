/**
 * DOVE STANNO I DOCUMENTI DI UN LAVORO.
 *
 * Accanto al suo file, in «Lavoro - Documenti/», divisi per fase ed emissione. Per ogni lavoro si
 * può scegliere un altro posto (un disco di rete, la cartella delle consegne) e un altro nome: lì
 * escono le emissioni, le copie di lavoro e le esportazioni. Quello che
 * serve a lavorare (Allegati, In lavorazione, Modelli compilati) resta accanto al lavoro: lo
 * leggono anche gli altri computer, che della scelta non sanno niente.
 *
 * La scelta sta nella configurazione di questo computer (un percorso non vale su un altro), con le
 * cartelle usate prima: un'emissione già uscita si ritrova dov'è. Dentro ognuna si va solo per
 * percorsi relativi, che non possono uscirne.
 *
 * CommonJS, senza Electron: lo usa main.js, lo provano i test.
 */
const fs = require('fs')
const path = require('path')

const DEL_LAVORO = ['Allegati', 'In lavorazione', 'Modelli compilati']

function nomeCartella(progetto) {
  const p = String(progetto || '')
  if (!p || !/\.quadra$/i.test(p) || !path.isAbsolute(p)) throw new Error('Il lavoro non è ancora salvato: salvalo, poi riprova.')
  return path.basename(p).replace(/\.quadra$/i, '') + ' - Documenti'
}
const accanto = (progetto) => { const n = nomeCartella(progetto); return path.join(path.dirname(String(progetto)), n) }
function dentro(base, rel) {
  const d = path.resolve(base, String(rel || '.'))
  if (d !== base && !d.startsWith(base + path.sep)) throw new Error('Cartella non valida: ' + rel)
  return d
}
/**
 * La scelta di un lavoro: la cartella che lo contiene (null: accanto al lavoro), il nome (null:
 * «Lavoro - Documenti») e le cartelle intere usate prima. La 3.4.0 teneva di quelle solo il
 * contenitore (`prima`), col nome di sempre.
 */
function sceltaDi(cfg, progetto) {
  const tutte = cfg && cfg.cartelleUscita && typeof cfg.cartelleUscita === 'object' ? cfg.cartelleUscita : {}
  const x = (Object.prototype.hasOwnProperty.call(tutte, String(progetto)) ? tutte[String(progetto)] : null) || {}
  const buone = (a) => (Array.isArray(a) ? a.filter((d) => typeof d === 'string' && path.isAbsolute(d)) : [])
  const n = nomeCartella(progetto)
  return {
    dir: buone([x.dir])[0] || null,
    nome: typeof x.nome === 'string' && x.nome ? x.nome : null,
    usate: [...buone(x.usate), ...buone(x.prima).map((d) => path.join(d, n))],
  }
}
const baseDi = (progetto, { dir, nome }) => path.join(dir || path.dirname(String(progetto)), nome || nomeCartella(progetto))
const delLavoro = (progetto, rel) => DEL_LAVORO.includes(path.relative(accanto(progetto), dentro(accanto(progetto), rel)).split(path.sep)[0])

/** La cartella (relativa) in cui scrivere. */
function cartella(cfg, progetto, rel) {
  if (delLavoro(progetto, rel)) return dentro(accanto(progetto), rel)
  const s = sceltaDi(cfg, progetto)
  // un disco staccato: non si ricrea il suo percorso su questo
  if (s.dir && !fs.existsSync(s.dir)) throw new Error(`La cartella scelta per i documenti non si raggiunge: ${s.dir}. Collega il disco, o cambiala nel percorso della fase`)
  return dentro(baseDi(progetto, s), rel)
}
/** Una cartella che forse c'è già: in quella scelta, accanto al lavoro o in una di prima; se non c'è, dove si scriverebbe. */
function trova(cfg, progetto, rel) {
  if (rel && !delLavoro(progetto, rel)) {
    const s = sceltaDi(cfg, progetto)
    for (const b of [baseDi(progetto, s), accanto(progetto), ...s.usate]) {
      const d = dentro(b, rel)
      if (fs.existsSync(d)) return d
    }
  }
  return cartella(cfg, progetto, rel)
}
/** Dove escono i documenti, per dirlo nella pagina: `scelta` se in un altro posto, `rinominata` se il nome non è quello di partenza. */
function uscita(cfg, progetto) {
  const s = sceltaDi(cfg, progetto), percorso = baseDi(progetto, s)
  return { percorso, nome: path.basename(percorso), scelta: !!s.dir, ...(s.nome ? { rinominata: true } : {}), ...(s.dir && !fs.existsSync(s.dir) ? { manca: true } : {}) }
}
/** Registra la scelta nuova; la cartella di adesso va fra quelle usate. Non sposta niente. */
function registra(cfg, progetto, dir, nome) {
  const era = sceltaDi(cfg, progetto), base = baseDi(progetto, { dir, nome })
  const usate = [...new Set([baseDi(progetto, era), ...era.usate])].filter((d) => d !== base && d !== accanto(progetto))
  const tutte = { ...((cfg && cfg.cartelleUscita) || {}) }
  // due lavori nella stessa cartella si mescolerebbero le emissioni; con un nome dato può capitare
  const uguale = (a, b) => a.normalize('NFC').toLowerCase() === b.normalize('NFC').toLowerCase()
  for (const altro of Object.keys(tutte)) {
    if (altro === String(progetto) || !/\.quadra$/i.test(altro)) continue
    const s = sceltaDi(cfg, altro)
    if ((nome || s.nome) && uguale(baseDi(altro, s), base)) throw new Error(`«${path.basename(base)}» è già la cartella dei documenti di «${path.basename(altro)}»: scegli un altro nome`)
  }
  if (dir || nome || usate.length) tutte[String(progetto)] = { dir, ...(nome ? { nome } : {}), usate }
  else delete tutte[String(progetto)]
  return { ...cfg, cartelleUscita: tutte }
}
/** Un altro posto, con lo stesso nome; null torna accanto al lavoro. */
function scegli(cfg, progetto, dir) {
  nomeCartella(progetto)
  const nuova = dir && path.resolve(dir) !== path.dirname(String(progetto)) ? path.resolve(dir) : null
  return registra(cfg, progetto, nuova, sceltaDi(cfg, progetto).nome)
}
/** Un altro nome, nello stesso posto; vuoto torna a «Lavoro - Documenti». */
function rinomina(cfg, progetto, nome) {
  const diSempre = nomeCartella(progetto), n = String(nome || '').trim(), s = sceltaDi(cfg, progetto)
  if (/[\\/:*?"<>|\u0000-\u001f]/.test(n)) throw new Error('Nel nome di una cartella non possono esserci \\ / : * ? " < > |')
  if (/^\.|\.$/.test(n)) throw new Error('Il nome di una cartella non può cominciare né finire con un punto')
  if (n.length > 120) throw new Error('Il nome è troppo lungo: al massimo 120 caratteri')
  // «Altro - Documenti» accanto ad «Altro.quadra» è di quel lavoro, anche se non ha mai scelto niente
  const altro = n !== diSempre && / - Documenti$/i.test(n) ? path.join(s.dir || path.dirname(String(progetto)), n.replace(/ - Documenti$/i, '') + '.quadra') : ''
  if (altro && fs.existsSync(altro)) throw new Error(`«${n}» è la cartella dei documenti di «${path.basename(altro)}»: scegli un altro nome`)
  return registra(cfg, progetto, s.dir, n && n !== diSempre ? n : null)
}

module.exports = { accanto, cartella, trova, uscita, scegli, rinomina }
