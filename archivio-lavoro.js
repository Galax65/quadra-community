/**
 * L'ARCHIVIO DEL LAVORO: uno zip col .quadra, i suoi documenti (allegati, emissioni, esportazioni) e
 * un elenco con l'impronta SHA-256 di ogni file. Estratto dove si vuole, il lavoro si apre e ritrova
 * i documenti: i posti rispetto al .quadra sono gli stessi. E i FILE DEL LAVORO, per la finestra di
 * Documenti che dice che cosa c'è (shared/documenti/file-lavoro.ts).
 *
 * Si scrive in un file provvisorio, si RILEGGE confrontando le impronte, e solo allora prende il suo
 * nome: mai sopra un file che c'è già. Un file alla volta, così in memoria ce n'è uno solo.
 *
 * CommonJS, senza Electron: lo usa main.js, lo provano i test.
 */
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const crypto = require('crypto')
const cartelle = require('./cartelle-documenti')

const GIGA4 = 0xffffffff
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex')
const ignora = (n) => n === '.DS_Store' || n === 'Thumbs.db' || n === 'desktop.ini' || n.startsWith('~$') || n.startsWith('.~lock.') || /\.tmp$/i.test(n)

/** Tutti i file sotto `dir`, senza seguire i collegamenti; quello che non si legge va in `no`. */
function sotto(dir, no, out = []) {
  let voci
  try { voci = fs.readdirSync(dir, { withFileTypes: true }) } catch { no.push(dir); return out }
  for (const e of voci) {
    if (ignora(e.name)) continue
    const f = path.join(dir, e.name)
    if (e.isDirectory()) sotto(f, no, out); else if (e.isFile()) out.push(f); else no.push(f)
  }
  return out
}
/**
 * I file dei documenti: { da: percorso, rel: «Allegati/…» }. Se la cartella è quella del .quadra ci
 * stanno anche cose d'altri: lì si prendono solo le cartelle di Quadra. `rovina`: non si è potuto guardare.
 */
function documenti(cfg, progetto) {
  const d = cartelle.dove(cfg, progetto), no = [], file = [], visti = new Set()
  if (d.esterna) return { file, no, base: d.base, guaio: `La cartella dei documenti sta fuori da quella del lavoro (${d.base}): portala dentro da Documenti, «⋯ Altro», «Cambia cartella…»` }
  if (d.serve && !fs.existsSync(d.serve)) return { file, no, base: d.base, guaio: `La cartella dei documenti non c'è: ${d.serve}. Se è su un NAS o si sta sincronizzando, aspetta che arrivi` }
  const casa = path.resolve(path.dirname(String(progetto)))
  for (const b of [d.base, d.lavoro, ...d.altre]) {
    if (visti.has(path.resolve(b)) || !fs.existsSync(b)) continue
    visti.add(path.resolve(b))
    const radici = path.resolve(b) === casa ? cartelle.diQuadra(b).map((r) => path.join(b, r)) : [b]
    for (const r of radici) for (const f of sotto(r, no)) file.push({ da: f, rel: path.relative(b, f).split(path.sep).join('/') })
  }
  return { file, no, base: d.base, delLavoro: path.resolve(d.base) === casa }
}

/* ── i file del lavoro ─────────────────────────────────────────────────── */

const impronta = (f) => new Promise((si, no) => {
  const h = crypto.createHash('sha256')
  fs.createReadStream(f).on('error', no).on('data', (x) => h.update(x)).on('end', () => si(h.digest('hex')))
})
/** L'elenco per la finestra: percorso, grandezza, e per gli allegati della stessa grandezza l'impronta. */
async function elenca(cfg, progetto) {
  const x = documenti(cfg, progetto), out = [], perPeso = new Map()
  for (const f of x.file) {
    let st; try { st = fs.statSync(f.da) } catch { x.no.push(f.da); continue }
    const v = { p: f.rel, peso: st.size, lungo: f.da.length }
    out.push(v)
    if (/^Allegati\//.test(f.rel) && st.size) perPeso.set(st.size, [...(perPeso.get(st.size) || []), { v, da: f.da }])
  }
  for (const g of perPeso.values()) if (g.length > 1) for (const { v, da } of g) { try { v.impronta = await impronta(da) } catch { x.no.push(da) } }
  return { file: out, base: x.base, no: x.no, ...(x.guaio ? { guaio: x.guaio } : {}), ...(x.delLavoro ? { delLavoro: true } : {}) }
}

/* ── lo zip ────────────────────────────────────────────────────────────── */

const TAVOLA = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TAVOLA[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const COMPRESSI = /\.(pdf|docx|xlsx|zip|jpe?g|png|heic|p7m|dwfx?|ifczip|mp4)$/i
/** L'intestazione di un file: `centro` per l'indice in fondo. I nomi sono in UTF-8 (accenti). */
function testa(v, centro) {
  const b = Buffer.alloc(centro ? 46 : 30), k = centro ? 2 : 0
  b.writeUInt32LE(centro ? 0x02014b50 : 0x04034b50, 0)
  if (centro) b.writeUInt16LE(20, 4)
  b.writeUInt16LE(20, 4 + k); b.writeUInt16LE(0x800, 6 + k); b.writeUInt16LE(v.metodo, 8 + k)
  b.writeUInt16LE(v.ora, 10 + k); b.writeUInt16LE(v.giorno, 12 + k)
  b.writeUInt32LE(v.crc, 14 + k); b.writeUInt32LE(v.compresso, 18 + k); b.writeUInt32LE(v.peso, 22 + k); b.writeUInt16LE(v.nome.length, 26 + k)
  if (centro) b.writeUInt32LE(v.dove, 42)
  return Buffer.concat([b, v.nome])
}
const libero = (p) => { const e = path.extname(p), n = p.slice(0, p.length - e.length); let q = p; for (let k = 2; fs.existsSync(q); k++) q = `${n} ${k}${e}`; return q }

/**
 * Scrive l'archivio in `dove` (o accanto, con un numero, se c'è già). Rende il percorso, quanti file,
 * e quelli che non si sono potuti prendere (`no`), scritti anche nell'elenco.
 */
function crea(cfg, progetto, dove, adesso = new Date()) {
  const quadra = path.resolve(String(progetto)), casa = path.dirname(quadra), nome = path.basename(quadra).replace(/\.quadra$/i, '')
  if (!fs.existsSync(quadra)) throw new Error('il file del lavoro non c\'è: salvalo, poi riprova')
  const x = documenti(cfg, quadra)
  if (x.guaio) throw new Error(x.guaio)
  // con la cartella scelta nel .quadra i posti restano quelli; se no «Lavoro - Documenti», che è dove li cerca
  const s = cartelle.scelta(quadra), rad = s ? path.relative(casa, s.dir).split(path.sep).join('/') : path.basename(cartelle.accanto(quadra))
  const lista = [{ da: quadra, a: path.basename(quadra) }, ...x.file.map((f) => ({ da: f.da, a: [rad, f.rel].filter(Boolean).join('/') }))].filter((f, i) => !i || path.resolve(f.da) !== quadra)
  const presi = new Map()
  for (const f of lista) {
    const k = f.a.normalize('NFC').toLowerCase()
    if (presi.has(k)) { if (sha(fs.readFileSync(presi.get(k))) !== sha(fs.readFileSync(f.da))) throw new Error(`«${f.a}» c'è due volte, in due versioni diverse: dai alla cartella dei documenti un posto solo, da Documenti`); f.doppio = true } else presi.set(k, f.da)
  }
  const full = libero(/\.zip$/i.test(dove) ? dove : dove + '.zip'), tmp = `${full}.${process.pid}.tmp`
  const d = adesso, ora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), giorno = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  const indice = [], no = x.no.map((f) => path.relative(casa, f)); let qui = 0
  const fd = fs.openSync(tmp, 'wx+')
  const scrivi = (b) => { for (let i = 0; i < b.length;) i += fs.writeSync(fd, b, i, b.length - i); qui += b.length }
  const metti = (a, dati) => {
    const piccoli = COMPRESSI.test(a) ? dati : zlib.deflateRawSync(dati), usa = piccoli.length < dati.length ? piccoli : dati
    const v = { a, nome: Buffer.from(`${nome}/${a}`.normalize('NFC')), metodo: usa === dati ? 0 : 8, ora, giorno, crc: crc32(dati), compresso: usa.length, peso: dati.length, dove: qui, sha: sha(dati) }
    if (qui + usa.length + 1000 > GIGA4 || indice.length > 65000) throw new Error('i documenti superano i 4 GB: archivia a parte le cartelle più grandi')
    scrivi(testa(v, false)); scrivi(usa); indice.push(v)
  }
  try {
    for (const f of lista) {
      if (f.doppio) continue
      let dati; try { dati = fs.readFileSync(f.da) } catch (e) { if (f.da === quadra) throw e; no.push(path.relative(casa, f.da)); continue }
      metti(f.a, dati)
    }
    metti('ELENCO.txt', Buffer.from([
      `Archivio del lavoro «${nome}», fatto con Quadra il ${d.toLocaleDateString('it-IT')} alle ${d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}.`,
      `Per riprenderlo: estrai tutto in una cartella e apri «${path.basename(quadra)}» con Quadra.`,
      ...(x.delLavoro ? ['I documenti stanno nella stessa cartella del lavoro: qui ci sono quelli delle cartelle di Quadra, non gli altri file.'] : []),
      ...(no.length ? ['', 'NON CI SONO, perché non si sono potuti leggere:', ...no.map((n) => `  ${n}`)] : []),
      '', 'Impronta SHA-256, byte, file', ...indice.map((v) => `${v.sha}  ${String(v.peso).padStart(12)}  ${v.a}`), '',
    ].join('\r\n')))
    const inizio = qui; for (const v of indice) scrivi(testa(v, true))
    const lungo = qui - inizio, fine = Buffer.alloc(22)
    fine.writeUInt32LE(0x06054b50, 0); fine.writeUInt16LE(indice.length, 8); fine.writeUInt16LE(indice.length, 10); fine.writeUInt32LE(lungo, 12); fine.writeUInt32LE(inizio, 16)
    scrivi(fine); fs.fsyncSync(fd)
    // si rilegge dal disco: ogni file deve ridare la sua impronta
    for (const v of indice) {
      const b = Buffer.alloc(v.compresso); let i = 0
      while (i < b.length) { const n = fs.readSync(fd, b, i, b.length - i, v.dove + 30 + v.nome.length + i); if (!n) break; i += n }
      if (sha(v.metodo ? zlib.inflateRawSync(b) : b) !== v.sha) throw new Error(`l'archivio scritto non corrisponde (${v.a}): il disco potrebbe avere un problema`)
    }
    fs.closeSync(fd)
    const finale = libero(full); fs.renameSync(tmp, finale)
    return { percorso: finale, file: indice.length - 1, no }
  } catch (e) { try { fs.closeSync(fd) } catch { /* già chiuso */ } fs.rmSync(tmp, { force: true }); throw e }
}

module.exports = { crea, elenca }
