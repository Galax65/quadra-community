/**
 * LO STORICO DEI SALVATAGGI: copie datate del .quadra, fatte da sole a ogni «Salva».
 *
 *   <cartella dello storico>/
 *      Piazza [3f2a91c04b7e]/            una cartella per lavoro: il nome, e l'impronta del suo percorso
 *         2026-12-24 10.45.12.quadra     un file .quadra normale, si apre anche da solo
 *         indice.json                    di che lavoro è, e il riassunto di ogni copia (si rifà se manca)
 *
 * La cartella è quella scelta dallo studio, o «storico» nella cartella dati di Quadra. Se quella
 * scelta non risponde (NAS spento) la copia va nell'altra e lo si dice; l'elenco le legge tutte,
 * anche quelle scelte prima: cambiando cartella le versioni vecchie non spariscono.
 *
 * Si copia (1) quello che si è appena salvato, (2) il file com'era prima di riscriverlo, se lo
 * storico non ce l'ha (l'ha scritto un collega, o una versione di Quadra senza storico), (3) il file
 * com'è quando si apre: gli strumenti possono convertirlo. Due copie di seguito uguali non si fanno.
 *
 * ROTAZIONE (daTogliere): le 10 più recenti, l'ultima di ogni giorno per 30 giorni, l'ultima di ogni
 * mese. Si tolgono solo file con il nome di una copia; tutto il resto non si tocca.
 *
 * Lo storico non deve mai impedire un salvataggio: chi lo chiama riceve un errore, non un'eccezione.
 *
 * CommonJS, senza Electron: lo usa main.js, lo provano i test.
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const RECENTI = 10
const GIORNI = 30
const INDICE = 'indice.json'
const due = (n) => String(n).padStart(2, '0')
const NOME = /^(\d{4})-(\d{2})-(\d{2}) (\d{2})\.(\d{2})\.(\d{2})(?: \((\d+)\))?\.quadra$/

const nomeCopia = (d) => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())} ${due(d.getHours())}.${due(d.getMinutes())}.${due(d.getSeconds())}.quadra`
/** La data di una copia, dal suo nome; null se il file non è una copia. */
function dataDi(nome) {
  const m = NOME.exec(nome); if (!m) return null
  const [a, me, g, h, mi, s] = m.slice(1, 7).map(Number), d = new Date(a, me - 1, g, h, mi, s)
  return d.getMonth() === me - 1 && d.getDate() === g ? d : null
}
/** Dalla più recente; nello stesso secondo, prima quella fatta dopo. */
const ordina = (nomi) => nomi.filter(dataDi).sort((a, b) => dataDi(b) - dataDi(a) || Number(NOME.exec(b)[7] || 1) - Number(NOME.exec(a)[7] || 1))

/** Le copie che la rotazione toglie. */
function daTogliere(nomi, adesso = new Date()) {
  const tieni = new Set(), giorni = new Set(), mesi = new Set()
  const da = new Date(adesso.getFullYear(), adesso.getMonth(), adesso.getDate() - (GIORNI - 1))
  const tutte = ordina(nomi)
  tutte.forEach((n, i) => {
    const d = dataDi(n), mese = `${d.getFullYear()}-${d.getMonth()}`, giorno = `${mese}-${d.getDate()}`
    if (i < RECENTI) tieni.add(n)
    if (d >= da && !giorni.has(giorno)) tieni.add(n)
    if (!mesi.has(mese)) tieni.add(n)
    giorni.add(giorno); mesi.add(mese)
  })
  return tutte.filter((n) => !tieni.has(n))
}

/** L'impronta del lavoro dentro un .quadra (non della data del salvataggio); lancia se non è un .quadra intero. */
function improntaLavoro(contenuto) {
  const o = JSON.parse(contenuto)
  if (!o || typeof o !== 'object' || !o.tools || typeof o.tools !== 'object') throw new Error('non è un lavoro di Quadra')
  return crypto.createHash('sha256').update(JSON.stringify(o.tools)).digest('hex')
}

/** La cartella delle copie di un lavoro, dentro `base`. */
function cartellaDi(base, progetto) {
  const p = path.resolve(String(progetto)).normalize('NFC')
  const nome = path.basename(p).replace(/\.(quadra|ehub)$/i, '').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60).trim() || 'lavoro'
  return path.join(base, `${nome} [${crypto.createHash('sha256').update(p.toLowerCase()).digest('hex').slice(0, 12)}]`)
}

function leggiIndice(dir) {
  try {
    const o = JSON.parse(fs.readFileSync(path.join(dir, INDICE), 'utf8'))
    return { percorso: typeof o.percorso === 'string' ? o.percorso : null, copie: o.copie && typeof o.copie === 'object' ? o.copie : {} }
  } catch { return { percorso: null, copie: {} } }
}
function scrivi(file, testo) {
  const tmp = file + '.in-corso'
  const fd = fs.openSync(tmp, 'w')
  try { fs.writeSync(fd, testo, null, 'utf8'); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  fs.renameSync(tmp, file)
}
const scriviIndice = (dir, x) => scrivi(path.join(dir, INDICE), JSON.stringify(x, null, 2))
const copieIn = (dir) => { try { return ordina(fs.readdirSync(dir)) } catch { return [] } }
function improntaCopia(dir, indice, nome) {
  const s = indice.copie[nome]
  if (s && s.impronta) return s.impronta
  try { return improntaLavoro(fs.readFileSync(path.join(dir, nome), 'utf8')) } catch { return null }
}

function copiaIn(base, progetto, contenuto, impronta, quando, adesso, dovunque) {
  const dir = cartellaDi(base, progetto), indice = leggiIndice(dir), ci = copieIn(dir)
  // appena salvato: basta che non sia uguale all'ultima; il file trovato sul disco: che non ci sia già
  if ((dovunque ? ci : ci.slice(0, 1)).some((n) => improntaCopia(dir, indice, n) === impronta)) return { gia: true }
  fs.mkdirSync(dir, { recursive: true })
  const primo = nomeCopia(quando)
  let nome = primo
  for (let i = 2; fs.existsSync(path.join(dir, nome)); i++) nome = primo.replace(/\.quadra$/, ` (${i}).quadra`)
  scrivi(path.join(dir, nome), contenuto)
  const copie = { ...indice.copie, [nome]: { impronta } }
  for (const n of daTogliere([...ci, nome], adesso)) { if (n === nome) continue; try { fs.unlinkSync(path.join(dir, n)); delete copie[n] } catch { /* al prossimo salvataggio */ } }
  for (const n of Object.keys(copie)) if (!fs.existsSync(path.join(dir, n))) delete copie[n]
  scriviIndice(dir, { percorso: path.resolve(String(progetto)), copie })
  return { nome }
}

/**
 * Mette una copia nello storico. `basi`: la cartella da usare e, dopo, quelle di ripiego.
 * → { nome } | { gia: true }, con `ripiego: true` se la prima non risponde; { errore } se nessuna.
 */
function archivia(basi, progetto, contenuto, { quando = new Date(), adesso = new Date(), dovunque = false } = {}) {
  let impronta
  try { impronta = improntaLavoro(contenuto) } catch (e) { return { errore: String((e && e.message) || e) } }
  let errore = 'nessuna cartella per lo storico'
  for (let i = 0; i < basi.length; i++) {
    try {
      // la cartella scelta deve esserci: ricrearla sotto /Volumes di un disco scollegato la farebbe sul Mac
      if (i < basi.length - 1 && !fs.existsSync(basi[i])) throw new Error('la cartella dello storico non risponde')
      return { ...copiaIn(basi[i], progetto, contenuto, impronta, quando, adesso, dovunque), ...(i ? { ripiego: true } : {}) }
    } catch (e) { errore = String((e && e.message) || e) }
  }
  return { errore }
}
/** Il file com'è adesso sul disco, con la sua data, se lo storico non ce l'ha già. */
function archiviaFile(basi, progetto) {
  try {
    if (!fs.existsSync(progetto)) return { gia: true }
    return archivia(basi, progetto, fs.readFileSync(progetto, 'utf8'), { quando: new Date(fs.statSync(progetto).mtimeMs), dovunque: true })
  } catch (e) { return { errore: String((e && e.message) || e) } }
}

/** Le versioni di un lavoro in tutte le cartelle, dalla più recente: [{ file, ts, riassunto? }]. */
function versioni(basi, progetto) {
  const out = [], viste = new Map() // nome → impronta: la stessa copia in due cartelle si mostra una volta
  for (const b of basi) {
    const dir = cartellaDi(b, progetto), indice = leggiIndice(dir)
    for (const n of copieIn(dir)) {
      if (viste.has(n) && viste.get(n) === improntaCopia(dir, indice, n)) continue
      viste.set(n, improntaCopia(dir, indice, n))
      const s = indice.copie[n]
      out.push({ file: path.join(dir, n), ts: dataDi(n).getTime(), ...(s && s.riassunto ? { riassunto: s.riassunto } : {}) })
    }
  }
  return out.sort((a, b) => b.ts - a.ts)
}
/** I lavori che hanno uno storico, anche se il loro file non c'è più: [{ percorso, nome, ultima, manca? }]. */
function lavori(basi) {
  const m = new Map()
  for (const b of basi) {
    let dd = []
    try { dd = fs.readdirSync(b, { withFileTypes: true }).filter((d) => d.isDirectory()) } catch { continue }
    for (const d of dd) {
      const dir = path.join(b, d.name), { percorso } = leggiIndice(dir), prima = copieIn(dir)[0]
      if (!percorso || !prima) continue
      const ultima = Math.max(dataDi(prima).getTime(), (m.get(percorso) || { ultima: 0 }).ultima)
      m.set(percorso, { percorso, nome: path.basename(percorso).replace(/\.(quadra|ehub)$/i, ''), ultima, ...(fs.existsSync(percorso) ? {} : { manca: true }) })
    }
  }
  return [...m.values()].sort((a, b) => b.ultima - a.ultima)
}

/** Se `file` è una copia dello storico: { percorso } del lavoro (null se non si sa); altrimenti null. */
function diChi(basi, file) {
  const p = path.resolve(String(file || ''))
  const vero = (x) => { try { return fs.realpathSync(x) } catch { return path.resolve(x) } }
  const nonno = path.dirname(path.dirname(p))
  if (!dataDi(path.basename(p)) || !basi.some((b) => path.resolve(b) === nonno || vero(b) === vero(nonno))) return null
  return { percorso: leggiIndice(path.dirname(p)).percorso }
}
/** Un percorso qualunque dentro una cartella dello storico: lì un lavoro non si salva. */
function dentroStorico(basi, file) {
  const vero = (x) => { try { return fs.realpathSync(x) } catch { return path.resolve(x) } }
  const d = vero(path.dirname(path.resolve(String(file))))
  return basi.some((b) => d === vero(b) || d.startsWith(vero(b) + path.sep))
}
function leggi(basi, file) {
  if (!diChi(basi, file)) throw new Error('non è una versione dello storico')
  return fs.readFileSync(file, 'utf8')
}
/** Il riassunto di una copia (revisione, importo), calcolato dall'hub la prima volta che si elenca. */
function annota(basi, file, riassunto) {
  if (!diChi(basi, file)) throw new Error('non è una versione dello storico')
  const dir = path.dirname(file), n = path.basename(file), indice = leggiIndice(dir)
  if (!indice.percorso) return // senza l'indice non si sa di chi è: al prossimo salvataggio si rifà
  scriviIndice(dir, { ...indice, copie: { ...indice.copie, [n]: { ...indice.copie[n], riassunto } } })
}
/** Scrive una versione in un file NUOVO accanto al lavoro (o in `altrove`, se la sua cartella non c'è più). Mai sopra un altro. */
function ripristina(basi, progetto, file, { altrove = null } = {}) {
  const contenuto = leggi(basi, file)
  improntaLavoro(contenuto) // una copia rovinata non si ripristina
  const qui = path.dirname(path.resolve(String(progetto)))
  const dir = fs.existsSync(qui) ? qui : altrove && fs.existsSync(altrove) ? altrove : null
  if (!dir) throw new Error('la cartella del lavoro non c\'è più')
  const nome = path.basename(String(progetto)).replace(/\.(quadra|ehub)$/i, ''), quando = path.basename(file).slice(0, 16)
  let a = path.join(dir, `${nome} (versione del ${quando}).quadra`)
  for (let i = 2; fs.existsSync(a); i++) a = path.join(dir, `${nome} (versione del ${quando}) (${i}).quadra`)
  // è un lavoro a sé, come con «Salva con nome»: il suo nome, e non la cartella dei documenti dell'altro
  const { tools, cartellaDocumenti: _via, ...testa } = JSON.parse(contenuto)
  scrivi(a, JSON.stringify({ ...testa, name: path.basename(a).replace(/\.quadra$/, ''), tools }, null, 2))
  return a
}

module.exports = { RECENTI, GIORNI, nomeCopia, dataDi, daTogliere, improntaLavoro, cartellaDi, archivia, archiviaFile, versioni, lavori, diChi, dentroStorico, leggi, annota, ripristina }
