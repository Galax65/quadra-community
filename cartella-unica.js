/**
 * LA CARTELLA COMUNE DELLO STUDIO, di solito su un NAS (per esempio «Condivisione/Quadra»):
 *
 *   <la cartella scelta>/
 *      Studio di Quadra/    i dati dello studio (cartella-studio.js)
 *      Modelli/             la carta intestata e i modelli dei documenti
 *
 * I lavori non stanno qui: ogni .quadra sta dove lo mette chi lo salva, e la cartella che li contiene è
 * un'altra scelta (main.js, `cartellaLavori`).
 *
 * La si sceglie una volta per computer. Quello che c'è già si riconosce, quello che manca nasce qui.
 * Niente si sposta: chi ha una di queste cartelle altrove può tenerla dov'è. I modelli, se nella
 * cartella non ci sono ancora, si COPIANO da quelli di adesso.
 *
 * CommonJS, senza Electron: lo usa main.js, lo provano i test.
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const cartellaStudio = require('./cartella-studio')

/** `nomi`: come la si riconosce; il primo è quello che si crea. */
const PARTI = [
  { id: 'studio', nome: 'Dati dello studio', nomi: [cartellaStudio.NOME] },
  { id: 'modelli', nome: 'Modelli', nomi: ['Modelli', 'Modelli di Quadra'] },
]
const eCartella = (d) => { try { return fs.statSync(d).isDirectory() } catch { return false } }
const uguali = (a, b) => path.resolve(a).normalize('NFC').toLowerCase() === path.resolve(b).normalize('NFC').toLowerCase()

/** La radice, quando l'utente ne indica una: se ha indicato una delle due cartelle, è quella che la contiene. */
function radiceDa(dir) {
  const d = path.resolve(dir)
  if (cartellaStudio.eStudio(d)) return path.dirname(d)
  const n = path.basename(d)
  return PARTI.some((p) => p.nomi.includes(n)) && eCartella(path.join(path.dirname(d), cartellaStudio.NOME)) ? path.dirname(d) : d
}

/**
 * Che cosa c'è nella cartella e che cosa si propone. `oggi`: { studio, modelli }, ognuno
 * { cartella, scelta }: dove stanno adesso su questo computer, e se le ha scelte l'utente.
 * → [{ id, nome, cartella, cE, oggi, uguale, tieni }]; `tieni`: la proposta è lasciarla dov'è.
 */
function proposta(radice, oggi) {
  return PARTI.map(({ id, nome, nomi }) => {
    const trovata = nomi.map((n) => path.join(radice, n)).find(eCartella)
    const cartella = trovata || path.join(radice, nomi[0]), o = oggi[id] || {}
    const uguale = !!o.cartella && uguali(o.cartella, cartella)
    return { id, nome, cartella, cE: !!trovata, oggi: o.cartella || null, uguale, tieni: !trovata && !uguale && !!o.scelta && eCartella(o.cartella) }
  })
}

const MODELLO = /\.(html?|docx|odt|doc|rtf|txt|md)$/i
/** Prepara le cartelle che si usano. `modelliDa`: da dove copiare i modelli, se la loro cartella è nuova. */
function prepara(radice, parti, { modelliDa = null } = {}) {
  if (!eCartella(radice)) throw new Error('la cartella non risponde')
  for (const p of parti) {
    if (p.id === 'studio') { cartellaStudio.prepara(p.cartella); continue }
    const nuova = !eCartella(p.cartella)
    fs.mkdirSync(p.cartella, { recursive: true })
    if (p.id !== 'modelli' || !modelliDa || uguali(modelliDa, p.cartella)) continue
    if (!nuova && fs.readdirSync(p.cartella).some((n) => MODELLO.test(n))) continue // ce ne sono già: valgono quelli
    for (const n of fs.readdirSync(modelliDa)) if (MODELLO.test(n) && !n.startsWith('~$') && !n.startsWith('.')) { try { fs.copyFileSync(path.join(modelliDa, n), path.join(p.cartella, n), fs.constants.COPYFILE_EXCL) } catch (e) { if (e.code !== 'EEXIST') throw e } }
  }
}

/**
 * LA PROVA: si legge, si scrive, si sostituisce un file (così si salva un lavoro), e due che lo
 * prendono insieme non ci riescono tutti e due (così si blocca). Il file di prova si toglie.
 * → [{ che, ok, errore? }] nell'ordine in cui si prova; dopo un no ci si ferma.
 */
function prova(dir) {
  const f = path.join(dir, `.prova-di-quadra-${crypto.randomBytes(6).toString('hex')}`), g = `${f}.b`
  const passi = [
    ['leggere', () => { fs.readdirSync(dir) }],
    ['scrivere', () => {
      fs.writeFileSync(g, 'prova, àèìòù')
      if (fs.readFileSync(g, 'utf8') !== 'prova, àèìòù') throw new Error('il file riletto non è quello scritto')
      fs.writeFileSync(f, 'vecchio'); fs.renameSync(g, f)
      if (fs.readFileSync(f, 'utf8') !== 'prova, àèìòù') throw new Error('il file sostituito non è quello nuovo')
    }],
    ['bloccare un lavoro', () => {
      let preso = false
      try { fs.closeSync(fs.openSync(f, 'wx')); preso = true } catch (e) { if (e.code !== 'EEXIST') throw e }
      if (preso) throw new Error('due computer potrebbero prendere lo stesso lavoro insieme')
    }],
  ]
  const out = []
  try {
    for (const [che, fai] of passi) {
      try { fai(); out.push({ che, ok: true }) } catch (e) { out.push({ che, ok: false, errore: String((e && e.message) || e) }); break }
    }
  } finally { for (const x of [f, g]) { try { fs.rmSync(x, { force: true }) } catch { /* non si è potuto scrivere */ } } }
  return out
}

module.exports = { PARTI, radiceDa, proposta, prepara, prova }
