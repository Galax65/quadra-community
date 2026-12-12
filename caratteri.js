/**
 * I CARATTERI DELLA CARTA CHE IL SISTEMA HA MA NON MOSTRA.
 *
 * macOS tiene sul disco alcuni caratteri «per le applicazioni» (Century Gothic,
 * per esempio, che Word usa): Word li vede, Chromium no, e la carta intestata
 * stampata da Quadra ripiegava su Arial. Qui li si cerca per nome di famiglia
 * nelle cartelle di quei caratteri e li si incorpora nella pagina da stampare
 * con @font-face (anche nell'intestazione e nel piè, che sono documenti a sé).
 *
 * Un file .ttc ne contiene più d'uno (normale, grassetto, corsivo…): si separano
 * in .ttf singoli, ognuno col suo peso e stile letti dalla tabella OS/2.
 */
const fs = require('fs')
const path = require('path')

const CARTELLE = process.platform === 'darwin'
  ? ['/System/Library/PrivateFrameworks/FontServices.framework/Versions/A/Resources/Fonts/ApplicationSupport']
  : []

/** I font di un file: uno solo per .ttf/.otf, tutti quelli di una raccolta .ttc. */
function fontDelFile(buf) {
  if (buf.length < 12) return []
  if (buf.toString('latin1', 0, 4) !== 'ttcf') return [buf]
  const n = buf.readUInt32BE(8)
  const out = []
  for (let i = 0; i < n; i++) {
    const o = buf.readUInt32BE(12 + i * 4)
    const tabelle = buf.readUInt16BE(o + 4)
    const testa = 12 + tabelle * 16
    let lungo = testa
    const voci = []
    for (let t = 0; t < tabelle; t++) {
      const r = o + 12 + t * 16
      const v = { tag: buf.subarray(r, r + 4), somma: buf.readUInt32BE(r + 4), da: buf.readUInt32BE(r + 8), lunga: buf.readUInt32BE(r + 12) }
      voci.push(v)
      lungo += (v.lunga + 3) & ~3
    }
    const f = Buffer.alloc(lungo)
    buf.copy(f, 0, o, o + 12)
    let at = testa
    voci.forEach((v, t) => {
      const r = 12 + t * 16
      v.tag.copy(f, r)
      f.writeUInt32BE(v.somma, r + 4)
      f.writeUInt32BE(at, r + 8)
      f.writeUInt32BE(v.lunga, r + 12)
      buf.copy(f, at, v.da, v.da + v.lunga)
      at += (v.lunga + 3) & ~3
    })
    out.push(f)
  }
  return out
}

function tabella(f, tag) {
  const n = f.readUInt16BE(4)
  for (let t = 0; t < n; t++) {
    const r = 12 + t * 16
    if (f.toString('latin1', r, r + 4) === tag) return { da: f.readUInt32BE(r + 8), lunga: f.readUInt32BE(r + 12) }
  }
  return null
}

/** Famiglia (nome 16, se no 1), peso e corsivo di un font. */
function descrivi(f) {
  const nomi = {}
  const nt = tabella(f, 'name')
  if (nt) {
    const conta = f.readUInt16BE(nt.da + 2), base = nt.da + f.readUInt16BE(nt.da + 4)
    for (let i = 0; i < conta; i++) {
      const r = nt.da + 6 + i * 12
      const piatt = f.readUInt16BE(r), id = f.readUInt16BE(r + 6), lunga = f.readUInt16BE(r + 8), da = base + f.readUInt16BE(r + 10)
      if ((id !== 1 && id !== 16) || nomi[id]) continue
      if (piatt === 3 || piatt === 0) {
        let s = ''
        for (let k = 0; k + 1 < lunga; k += 2) s += String.fromCharCode(f.readUInt16BE(da + k))
        nomi[id] = s
      } else if (piatt === 1) nomi[id] = f.toString('latin1', da, da + lunga)
    }
  }
  const os2 = tabella(f, 'OS/2')
  const peso = os2 ? f.readUInt16BE(os2.da + 4) : 400
  const corsivo = os2 ? (f.readUInt16BE(os2.da + 62) & 1) === 1 : false
  return { famiglia: nomi[16] || nomi[1] || '', peso, corsivo }
}

const chiave = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '')
let _indice = null
/** famiglia → file, per i caratteri nascosti (si legge una volta). */
function indice(cartelle = CARTELLE) {
  if (_indice && cartelle === CARTELLE) return _indice
  const ix = new Map()
  for (const dir of cartelle) {
    let nomi = []
    try { nomi = fs.readdirSync(dir) } catch { continue }
    for (const n of nomi) {
      if (!/\.(ttf|otf|ttc)$/i.test(n)) continue
      const p = path.join(dir, n)
      try {
        for (const f of fontDelFile(fs.readFileSync(p))) {
          const k = chiave(descrivi(f).famiglia)
          if (k && !ix.has(k)) ix.set(k, p)
        }
      } catch { /* file illeggibile: si salta */ }
    }
  }
  if (cartelle === CARTELLE) _indice = ix
  return ix
}

/** Le famiglie che un HTML chiede per prime: font-family:'Century Gothic',Arial… → Century Gothic. */
function famiglieUsate(html) {
  const out = new Set()
  for (const m of String(html).matchAll(/font-family\s*:\s*(?:'([^']+)'|"([^"]+)"|&quot;([^&]+)&quot;|([^;,"'}]+))/gi)) {
    const f = (m[1] || m[2] || m[3] || m[4] || '').trim()
    if (f) out.add(f)
  }
  return [...out]
}

const _stili = new Map()
/**
 * Lo <style> con i @font-face dei caratteri nascosti che l'HTML usa, e un pezzetto
 * invisibile che li usa tutti: va nella pagina, perché intestazione e piè si
 * stampano subito e un carattere non ancora caricato lì ripiegherebbe su Arial.
 */
function caratteriNascosti(html, cartelle = CARTELLE) {
  const ix = indice(cartelle)
  if (!ix.size) return { stile: '', usa: '' }
  let css = '', usa = ''
  for (const fam of famiglieUsate(html)) {
    const p = ix.get(chiave(fam))
    if (!p) continue
    const k = `${fam}|${p}`
    if (!_stili.has(k)) {
      const s = { css: '', usa: '' }
      for (const f of fontDelFile(fs.readFileSync(p))) {
        const d = descrivi(f)
        if (chiave(d.famiglia) !== chiave(fam)) continue
        const nome = fam.replace(/['"<>]/g, ''), stile = d.corsivo ? 'italic' : 'normal'
        s.css += `@font-face{font-family:'${nome}';font-weight:${d.peso};font-style:${stile};src:url(data:font/ttf;base64,${f.toString('base64')})}`
        s.usa += `<span style="font-family:'${nome}';font-weight:${d.peso};font-style:${stile}">a</span>`
      }
      _stili.set(k, s)
    }
    css += _stili.get(k).css
    usa += _stili.get(k).usa
  }
  if (!css) return { stile: '', usa: '' }
  return { stile: `<style>${css}</style>`, usa: `<div aria-hidden="true" style="position:absolute;left:0;top:0;width:0;height:0;overflow:hidden">${usa}</div>` }
}

/** La pagina da stampare con i caratteri nascosti incorporati (e caricati); per intestazione e piè lo stile. */
function conCaratteri(html, intestazione = '', piede = '', cartelle = CARTELLE) {
  const c = caratteriNascosti(`${html}${intestazione}${piede}`, cartelle)
  if (!c.stile) return { html: String(html), stile: '' }
  let h = String(html)
  const pezzo = c.stile + c.usa
  if (/<body[^>]*>/i.test(h)) h = h.replace(/<body[^>]*>/i, (b) => b + pezzo)
  else h = pezzo + h
  return { html: h, stile: c.stile }
}

module.exports = { CARTELLE, fontDelFile, descrivi, famiglieUsate, caratteriNascosti, conCaratteri }
