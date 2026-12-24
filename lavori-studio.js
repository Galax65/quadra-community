/**
 * I LAVORI DELLO STUDIO, da leggere: i recenti, e i .quadra che stanno nelle loro cartelle e in
 * quella dei progetti (un livello di sottocartelle). Serve a cercare una voce o un'analisi già
 * fatta. Solo lettura: niente si apre, si copia o finisce fra i recenti, e si legge solo un file
 * che sta nell'elenco. Le copie dello storico non sono lavori.
 *
 * CommonJS, senza Electron: lo usa main.js, lo provano i test.
 */
const fs = require('fs')
const path = require('path')

const MAX_LAVORI = 60
const MAX_BYTE = 60 * 1024 * 1024
/** Quante cose si guardano al più: la cartella dei progetti può essere «Documenti». */
const MAX_VOCI = 4000
const eLavoro = (n) => /\.quadra$/i.test(n) && !n.startsWith('.')
const dentro = (base, p) => { const r = path.relative(base, p); return !r || (!r.startsWith('..') && !path.isAbsolute(r)) }

async function percorsi({ file = [], cartelle = [], escluse = [] }) {
  const out = new Set(), viste = new Set()
  let guardate = 0
  const fuori = (p) => escluse.some((e) => dentro(e, p))
  const metti = (p) => { if (eLavoro(path.basename(p)) && !fuori(p)) out.add(path.resolve(p)) }
  file.forEach(metti)
  const guarda = async (dir, giu) => {
    dir = path.resolve(dir)
    const k = `${dir}|${giu}`
    if (viste.has(k) || viste.has(`${dir}|true`) || fuori(dir) || guardate > MAX_VOCI) return
    viste.add(k)
    let voci = []
    try { voci = await fs.promises.readdir(dir, { withFileTypes: true }) } catch (e) { return } // cartella tolta, o disco di rete spento
    guardate += voci.length
    for (const v of voci) {
      if (v.isFile()) metti(path.join(dir, v.name))
      else if (giu && v.isDirectory() && !v.name.startsWith('.') && !/\.(app|photoslibrary)$/i.test(v.name)) await guarda(path.join(dir, v.name), false)
    }
  }
  for (const c of cartelle) await guarda(c, true)
  return [...out]
}

/** [{ percorso, nome, modificato }], dal più recente. */
async function elenco(dove) {
  const out = []
  for (const p of await percorsi(dove)) {
    try { const st = await fs.promises.stat(p); if (st.size <= MAX_BYTE) out.push({ percorso: p, nome: path.basename(p).replace(/\.quadra$/i, ''), modificato: st.mtimeMs }) } catch (e) { /* tolto intanto */ }
  }
  return out.sort((a, b) => b.modificato - a.modificato).slice(0, MAX_LAVORI)
}

/** { content } | { error }: solo un file dell'elenco. */
async function leggi(dove, percorso) {
  if (typeof percorso !== 'string' || !(await percorsi(dove)).includes(path.resolve(percorso))) return { error: 'non è fra i lavori dello studio' }
  try { return { content: await fs.promises.readFile(percorso, 'utf8') } } catch (e) { return { error: String((e && e.message) || e) } }
}

module.exports = { elenco, leggi, MAX_LAVORI }
