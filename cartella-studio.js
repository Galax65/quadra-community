/**
 * I DATI DELLO STUDIO SU DISCO: la cartella dello studio e il backup automatico.
 *
 *   Studio di Quadra/                 in Documenti, o quella scelta (anche su un NAS)
 *      LEGGIMI.txt
 *      studio.json                    che cartella è: un identificativo, sempre lo stesso
 *      libreria-voci.json …           una parte per file: { schema, parte, salvato, dati }
 *      Da parte/                      i dati cambiati da due persone insieme: la versione che non è rimasta
 *
 *   <cartella dei backup>/
 *      Dati dello studio/2026-12-24 10.45.12.json      un «Backup dati» normale, si riprende da Quadra
 *      Prezzari importati/<nome> [impronta].json       un prezzario importato, solo quando cambia
 *
 * Che cosa tenere fra le due copie lo decide src/shared/memoria-studio/allinea.ts; qui si legge e si scrive.
 * Un file che non si legge non si riscrive mai: potrebbe essere a metà di una sincronizzazione. Una
 * cartella scelta che non risponde non si ricrea: sotto /Volumes di un disco scollegato nascerebbe sul Mac.
 *
 * CommonJS, senza Electron: lo usa main.js, lo provano i test.
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { daTogliere, dataDi, nomeCopia } = require('./storico')

const NOME = 'Studio di Quadra'
const SCHEMA = 'quadra/studio@1'
const SCHEMA_PARTE = 'quadra/studio-parte@1'
const DA_PARTE = 'Da parte'
const LEGGIMI = `STUDIO DI QUADRA

Qui Quadra tiene i dati dello studio: la libreria delle voci con le analisi, i modelli di struttura,
le regole dei controlli, i tecnici, i predefiniti. Un file per parte, in testo (JSON).

- La cartella si può spostare, copiare o mettere su un disco condiviso: in Quadra, Impostazioni ›
  Il mio studio › Cambia cartella. Gli altri computer dello studio scelgono la stessa.
- Ogni computer tiene anche la sua copia: se la cartella non risponde si lavora lo stesso, e i
  cambiamenti si riuniscono dopo.
- In «${DA_PARTE}» ci sono le versioni non usate dei dati cambiati da due persone insieme.
- I lavori non sono qui: stanno nei loro file .quadra.
`
const parteBuona = (id) => /^[a-z][a-z0-9-]{1,40}$/.test(String(id))
const impronta = (t) => crypto.createHash('sha256').update(t).digest('hex')

function scrivi(file, testo) {
  const tmp = `${file}.${process.pid}.in-corso`
  const fd = fs.openSync(tmp, 'w')
  try { fs.writeSync(fd, testo, null, 'utf8'); fs.fsyncSync(fd) } catch (e) { fs.closeSync(fd); fs.rmSync(tmp, { force: true }); throw e }
  fs.closeSync(fd)
  fs.renameSync(tmp, file)
}

/* ── La cartella dello studio ──────────────────────────────────────────── */

const eStudio = (dir) => { try { const o = JSON.parse(fs.readFileSync(path.join(dir, 'studio.json'), 'utf8')); return o && o.schema === SCHEMA && typeof o.id === 'string' ? o.id : null } catch { return null } }
/** La cartella da usare quando l'utente ne sceglie una: quella, se è già di uno studio; se no una «Studio di Quadra» lì dentro. */
function daScelta(dir) {
  if (eStudio(dir) || path.basename(dir) === NOME) return dir
  return path.join(dir, NOME)
}
/** Prepara la cartella e ne rende l'identificativo. `crea`: può nascere anche la cartella che la contiene (quella predefinita). */
function prepara(dir, { crea = false } = {}) {
  if (!fs.existsSync(dir)) {
    if (!crea && !fs.existsSync(path.dirname(dir))) throw new Error('la cartella dello studio non risponde')
    fs.mkdirSync(dir, { recursive: true })
  }
  const testa = path.join(dir, 'studio.json')
  let id = eStudio(dir)
  if (!id) {
    if (fs.existsSync(testa)) throw new Error('studio.json non si legge: forse la cartella si sta ancora sincronizzando')
    id = crypto.randomUUID()
    // due computer insieme: vale il primo che lo scrive
    try { fs.writeFileSync(testa, JSON.stringify({ schema: SCHEMA, id, creato: new Date().toISOString() }, null, 2), { flag: 'wx' }) } catch (e) { if (e.code !== 'EEXIST') throw e; id = eStudio(dir); if (!id) throw new Error('studio.json non si legge') }
    if (!fs.existsSync(path.join(dir, 'LEGGIMI.txt'))) fs.writeFileSync(path.join(dir, 'LEGGIMI.txt'), LEGGIMI, 'utf8')
  }
  return id
}
const fileParte = (dir, id) => { if (!parteBuona(id)) throw new Error('parte non valida: ' + id); return path.join(dir, `${id}.json`) }

/** Una parte: { manca } se il file non c'è, { illeggibile } se non si capisce, se no { dati, firma }. */
function leggiParte(dir, id) {
  const f = fileParte(dir, id)
  let t
  try { t = fs.readFileSync(f, 'utf8') } catch (e) { return e.code === 'ENOENT' ? { manca: true } : { illeggibile: true } }
  try {
    const o = JSON.parse(t)
    if (!o || o.schema !== SCHEMA_PARTE || o.parte !== id || !('dati' in o)) return { illeggibile: true }
    return { dati: o.dati, firma: impronta(t) }
  } catch { return { illeggibile: true } }
}

const VECCHIA = 30000
/** Esegue `fn` da solo: un altro computer che scrive la stessa parte aspetta il giro dopo. */
function conSerratura(dir, id, fn) {
  const s = path.join(dir, `.${id}.occupato`)
  try { fs.writeFileSync(s, String(process.pid), { flag: 'wx' }) } catch (e) {
    if (e.code !== 'EEXIST') throw e
    let eta = 0; try { eta = Date.now() - fs.statSync(s).mtimeMs } catch { /* appena tolta */ }
    if (eta < VECCHIA) return { occupato: true }
    fs.rmSync(s, { force: true }) // rimasta da un computer spento a metà
    try { fs.writeFileSync(s, String(process.pid), { flag: 'wx' }) } catch { return { occupato: true } }
  }
  try { return fn() } finally { fs.rmSync(s, { force: true }) }
}
/** Scrive una parte se il file è ancora quello letto (`firma`; null: non c'era). → { firma } | { cambiato } | { occupato }. */
function scriviParte(dir, id, dati, firma, daParte, adesso = new Date()) {
  const f = fileParte(dir, id)
  return conSerratura(dir, id, () => {
    const ora = leggiParte(dir, id)
    if (ora.illeggibile) return { illeggibile: true }
    if ((ora.firma || null) !== (firma || null)) return { cambiato: true }
    if (Array.isArray(daParte) && daParte.length) mettiDaParte(dir, id, daParte, adesso)
    const t = JSON.stringify({ schema: SCHEMA_PARTE, parte: id, salvato: adesso.toISOString(), dati: dati === undefined ? null : dati }, null, 2)
    scrivi(f, t)
    return { firma: impronta(t) }
  })
}
/** La versione che non è rimasta, in un file suo. */
function mettiDaParte(dir, id, elementi, adesso = new Date()) {
  const d = path.join(dir, DA_PARTE); fs.mkdirSync(d, { recursive: true })
  const primo = nomeCopia(adesso).replace(/\.quadra$/, ` ${id}`)
  let n = `${primo}.json`; for (let i = 2; fs.existsSync(path.join(d, n)); i++) n = `${primo} (${i}).json`
  scrivi(path.join(d, n), JSON.stringify({ parte: id, quando: adesso.toISOString(), elementi }, null, 2))
  return path.join(d, n)
}

/* ── Il backup automatico ──────────────────────────────────────────────── */

const DATI = 'Dati dello studio', PREZZARI = 'Prezzari importati', PER_PREZZARIO = 3
const comeQuadra = (n) => n.replace(/\.json$/, '.quadra'), comeJson = (n) => n.replace(/\.quadra$/, '.json')
const copie = (base) => { try { return fs.readdirSync(path.join(base, DATI)).filter((n) => /\.json$/.test(n) && dataDi(comeQuadra(n))).sort().reverse() } catch { return [] } }
/** L'impronta dei dati di un backup, non della data in cui è uscito; lancia se non è un backup intero. */
function improntaBackup(testo) {
  const o = JSON.parse(testo)
  if (!o || !o.parti || typeof o.parti !== 'object') throw new Error('non è un backup di Quadra')
  return impronta(JSON.stringify(o.parti))
}
/**
 * Mette un backup nella prima cartella che risponde; `basi`: quella scelta, poi quella di ripiego.
 * → { file } | { gia: true }, con `ripiego` se la scelta non risponde; { errore } se nessuna.
 */
function backup(basi, testo, adesso = new Date()) {
  let mia
  try { mia = improntaBackup(testo) } catch (e) { return { errore: String((e && e.message) || e) } }
  let errore = 'nessuna cartella per il backup'
  for (let i = 0; i < basi.length; i++) {
    try {
      if (i < basi.length - 1 && !fs.existsSync(basi[i])) throw new Error('la cartella dei backup non risponde')
      const dir = path.join(basi[i], DATI), ci = copie(basi[i]), altrove = i ? { ripiego: true } : {}
      let uguale = false
      if (ci[0]) { try { uguale = improntaBackup(fs.readFileSync(path.join(dir, ci[0]), 'utf8')) === mia } catch { /* rovinato: se ne fa un altro */ } }
      if (uguale) return { gia: true, ...altrove }
      fs.mkdirSync(dir, { recursive: true })
      const primo = comeJson(nomeCopia(adesso)); let n = primo
      for (let k = 2; fs.existsSync(path.join(dir, n)); k++) n = primo.replace(/\.json$/, ` (${k}).json`)
      scrivi(path.join(dir, n), testo)
      if (improntaBackup(fs.readFileSync(path.join(dir, n), 'utf8')) !== mia) throw new Error('la copia scritta non è uguale')
      for (const v of daTogliere([...ci, n].map(comeQuadra), adesso).map(comeJson)) if (v !== n) { try { fs.unlinkSync(path.join(dir, v)) } catch { /* la prossima volta */ } }
      return { file: path.join(dir, n), ...altrove }
    } catch (e) { errore = String((e && e.message) || e) }
  }
  return { errore }
}
const nomePrezzario = (nome, firma) => `${String(nome).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').slice(0, 80)} [${impronta(String(firma)).slice(0, 12)}].json`
/** Quali prezzari importati ({ nome, firma }) mancano nel backup. */
const prezzariMancanti = (basi, elenco) => { const b = basi.find((x) => fs.existsSync(x)) || basi.at(-1); return elenco.filter((p) => !fs.existsSync(path.join(b, PREZZARI, nomePrezzario(p.nome, p.firma)))) }
/** Un prezzario nel backup; dello stesso prezzario restano le ultime versioni. */
function backupPrezzario(basi, p, testo) {
  const b = basi.find((x) => fs.existsSync(x)) || basi.at(-1), d = path.join(b, PREZZARI), n = nomePrezzario(p.nome, p.firma)
  if (improntaBackup(testo) && fs.existsSync(path.join(d, n))) return { gia: true }
  fs.mkdirSync(d, { recursive: true })
  scrivi(path.join(d, n), testo)
  const testa = n.slice(0, n.lastIndexOf(' ['))
  const altri = fs.readdirSync(d).filter((x) => x.startsWith(testa + ' [') && x.endsWith('].json') && x.lastIndexOf(' [') === testa.length).map((x) => ({ x, t: fs.statSync(path.join(d, x)).mtimeMs })).sort((a, c) => c.t - a.t)
  for (const { x } of altri.slice(PER_PREZZARIO)) if (x !== n) fs.rmSync(path.join(d, x), { force: true })
  return { file: path.join(d, n) }
}
/** I backup che ci sono, dal più recente: [{ file, ts }]. */
const elencoBackup = (basi) => basi.flatMap((b) => copie(b).map((n) => ({ file: path.join(b, DATI, n), ts: dataDi(comeQuadra(n)).getTime() }))).sort((a, b) => b.ts - a.ts)
/** Il testo di un backup dell'elenco; un altro percorso non si legge. */
function leggiBackup(basi, file) {
  if (!elencoBackup(basi).some((x) => x.file === file)) throw new Error('non è un backup di Quadra')
  return fs.readFileSync(file, 'utf8')
}

module.exports = { NOME, DA_PARTE, VECCHIA, eStudio, daScelta, prepara, leggiParte, scriviParte, mettiDaParte, backup, prezzariMancanti, backupPrezzario, elencoBackup, leggiBackup }
