/**
 * DOVE STANNO I DOCUMENTI DI UN LAVORO.
 *
 * Una cartella sola, con dentro tutto quello che Quadra genera: gli Allegati, i Word In
 * lavorazione, i Modelli compilati, le Esportazioni, e una cartella per fase con le emissioni.
 * Di partenza è «Lavoro - Documenti», accanto al file. Se ne può scegliere un'altra, usata così
 * com'è: quella in cui sta il .quadra, o una sua sottocartella. Mai fuori di lì.
 *
 *   Documenti/
 *      Piazza.quadra
 *      Allegati/  Esportazioni/  In lavorazione/  Esecutivo/Emissione 00/ …
 *
 * La scelta sta nel .quadra (`cartellaDocumenti`: { relativa }), non nella configurazione del
 * computer: gli altri dello studio e l'assistente IA (scripts/mcp/allegati.ts la legge allo stesso
 * modo) devono trovare gli stessi allegati. È SOLO il percorso relativo al .quadra: lo stesso lavoro
 * si apre dal NAS, da Drive, da un altro computer, e la radice cambia ogni volta. Un percorso
 * assoluto farebbe leggere e scrivere, di nascosto, nell'altra copia. Gli strumenti non la conoscono:
 * la scrive main.js, che a ogni salvataggio sullo stesso file la conserva (conserva).
 *
 * Fino alla 3.8 si poteva scegliere una cartella fuori da quella del lavoro, e nel campo c'era anche
 * `assoluta`. Una scelta così (esterna) non si usa più: si dice, e scegliendo una cartella dentro i
 * file si COPIANO da lì (gli originali restano, può essere la copia di un altro disco).
 * «Salva con nome» non la passa alla copia: due lavori si mescolerebbero allegati ed emissioni.
 *
 * Cambiando cartella i file si spostano (applica): mai sopra un file diverso, e se uno non si
 * sposta tornano tutti dov'erano. Si toccano solo le cartelle di Quadra.
 *
 * Le scelte della 3.4 e della 3.5 (nella configurazione: solo emissioni ed esportazioni, con gli
 * allegati accanto al lavoro) valgono com'erano finché non si sceglie di nuovo.
 *
 * CommonJS, senza Electron: lo usa main.js, lo provano i test.
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const DEL_LAVORO = ['Allegati', 'In lavorazione', 'Modelli compilati']
const FISSE = [...DEL_LAVORO, 'Esportazioni', 'Copie consegnate']
/** Le cartelle delle emissioni, dentro quella della loro fase (shared/documenti/emissioni.ts). */
const DI_FASE = /^((Emissione|Bozza) \d+|Annullate)$/

function nomeCartella(progetto) {
  const p = String(progetto || '')
  if (!p || !/\.quadra$/i.test(p) || !path.isAbsolute(p)) throw new Error('Il lavoro non è ancora salvato: salvalo, poi riprova.')
  return path.basename(p).replace(/\.quadra$/i, '') + ' - Documenti'
}
const accanto = (progetto) => { const n = nomeCartella(progetto); return path.join(path.dirname(String(progetto)), n) }
const contiene = (base, d) => d === base || d.startsWith(base.endsWith(path.sep) ? base : base + path.sep)
function dentro(base, rel) {
  const d = path.resolve(base, String(rel || '.'))
  if (!contiene(base, d)) throw new Error('Cartella non valida: ' + rel)
  return d
}
const chiave = (d) => path.resolve(d).normalize('NFC').toLowerCase()
const uguali = (a, b) => chiave(a) === chiave(b)
/** Il percorso di `d` rispetto a `base`, coi «/» («.»: la stessa); null se sta fuori. Un collegamento alla stessa cartella vale. */
function relativaA(base, d) {
  const vero = (x) => { try { return fs.realpathSync(x) } catch { return path.resolve(x) } }
  for (const [b, x] of [[path.resolve(base), path.resolve(d)], [vero(base), vero(d)]]) {
    if (!contiene(chiave(b), chiave(x))) continue
    const pezzi = (y) => y.split(path.sep).filter(Boolean)
    return pezzi(x).slice(pezzi(b).length).join('/') || '.'
  }
  return null
}

/* ── La scelta ─────────────────────────────────────────────────────────── */

const CAMPO = 'cartellaDocumenti'
/** L'ultima lettura di ogni .quadra: si rilegge solo se è cambiato, e vale se il disco per un attimo non risponde. */
const lette = new Map()
/** Il campo com'è scritto nel .quadra, o null. */
function campo(progetto) {
  const p = String(progetto), prima = lette.get(p)
  try {
    const st = fs.statSync(p), firma = `${st.mtimeMs}|${st.size}|${st.ino}`
    if (prima && prima.firma === firma) return prima.valore
    const o = JSON.parse(fs.readFileSync(p, 'utf8')), v = o && o[CAMPO]
    const valore = v && typeof v === 'object' ? v : null
    lette.set(p, { firma, valore })
    return valore
  } catch (e) {
    if (e.code === 'ENOENT') { lette.delete(p); return null }
    return prima ? prima.valore : null
  }
}
/** Il contenuto di un .quadra con quel campo (null: senza). */
function conCampo(contenuto, valore) {
  const o = JSON.parse(contenuto)
  delete o[CAMPO]
  const { tools, ...testa } = o
  return JSON.stringify({ ...testa, ...(valore ? { [CAMPO]: valore } : {}), ...(tools === undefined ? {} : { tools }) }, null, 2)
}
/** Il contenuto da salvare su `progetto`, con la cartella che il file aveva. */
function conserva(progetto, contenuto) {
  const v = campo(progetto), s = v ? scelta(progetto) : null
  // il percorso assoluto che scrivevano le versioni fino alla 3.8 non si riscrive
  return v ? conCampo(contenuto, s && s.relativa ? { relativa: s.relativa } : v) : contenuto
}
/**
 * La FIRMA di un .quadra: la stessa se il lavoro dentro è lo stesso. Non conta la cartella dei
 * documenti, che main.js riscrive da sé. Chi salva dice la firma del file che aveva letto: se sul
 * disco ce n'è un'altra, nel frattempo qualcuno ci ha scritto (main.js, ehub:save-project-to).
 */
function firma(contenuto) {
  let t = String(contenuto)
  try { t = conCampo(t, null) } catch { /* non è JSON: vale com'è */ }
  return crypto.createHash('sha256').update(t).digest('hex')
}
/** Il file c'è, e non è più quello di quella firma? (senza firma non si sa: no) */
function cambiato(progetto, attesa) {
  return !!attesa && fs.existsSync(progetto) && firma(fs.readFileSync(progetto, 'utf8')) !== attesa
}
/**
 * La cartella scelta per il lavoro, o null: `dir`, e `relativa` se sta dentro quella del .quadra (non
 * si guarda se c'è). `esterna`: una scelta di prima, fuori di lì, da cui si possono solo portare i file.
 */
function scelta(progetto) {
  const o = campo(progetto), qui = path.dirname(String(progetto))
  const rel = o && typeof o.relativa === 'string' && o.relativa ? path.resolve(qui, o.relativa) : null
  const ass = o && typeof o.assoluta === 'string' && path.isAbsolute(o.assoluta) ? o.assoluta : null
  for (const d of [rel, ass]) {
    const r = d && relativaA(qui, d)
    if (r) return { dir: path.resolve(qui, r), relativa: r }
  }
  const fuori = [rel, ass].find((d) => d && fs.existsSync(d)) || ass || rel
  return fuori ? { dir: fuori, esterna: true } : null
}
/** Cambia solo quel campo nel file: le modifiche non ancora salvate restano tali. */
function scriviScelta(progetto, dir, scrivi) {
  if (!dir && !campo(progetto)) return
  const relativa = dir ? relativaA(path.dirname(String(progetto)), dir) : null
  if (dir && !relativa) throw new Error('la cartella è fuori da quella del lavoro')
  const valore = dir ? { relativa } : null
  scrivi(String(progetto), conCampo(fs.readFileSync(String(progetto), 'utf8'), valore))
}
/** La scelta della 3.4 e della 3.5: il contenitore (`dir`), il nome, e le cartelle di prima. */
function sceltaVecchia(cfg, progetto) {
  const tutte = cfg && cfg.cartelleUscita && typeof cfg.cartelleUscita === 'object' ? cfg.cartelleUscita : {}
  const x = Object.prototype.hasOwnProperty.call(tutte, String(progetto)) ? tutte[String(progetto)] : null
  if (!x) return null
  const buone = (a) => (Array.isArray(a) ? a.filter((d) => typeof d === 'string' && path.isAbsolute(d)) : [])
  const n = nomeCartella(progetto), dir = buone([x.dir])[0]
  return { base: path.join(dir || path.dirname(String(progetto)), typeof x.nome === 'string' && x.nome ? x.nome : n), contenitore: dir || null, usate: [...buone(x.usate), ...buone(x.prima).map((d) => path.join(d, n))] }
}
/** Dove sta tutto: `base` (emissioni, esportazioni), `lavoro` (allegati, lavorazione), `altre` in cui cercare, `serve` che ci sia, `esterna`: fuori dalla cartella del lavoro, non si legge e non si scrive. */
function dove(cfg, progetto) {
  const qui = accanto(progetto), s = scelta(progetto)
  if (s) return { base: s.dir, lavoro: s.dir, altre: [], serve: s.dir, ...(s.esterna ? { esterna: true } : {}) }
  const v = sceltaVecchia(cfg, progetto)
  if (v) return { base: v.base, lavoro: qui, altre: [qui, ...v.usate], serve: v.contenitore }
  return { base: qui, lavoro: qui, altre: [], serve: null }
}

/* ── Leggere e scrivere ────────────────────────────────────────────────── */

/** La cartella (relativa) in cui scrivere. */
function cartella(cfg, progetto, rel) {
  const d = dove(cfg, progetto)
  if (d.esterna) throw new Error(`I documenti di questo lavoro stanno fuori dalla sua cartella (${d.base}), e da un altro computer non si troverebbero: portali dentro, dalla pagina della fase, «⋯ Altro», «Cambia cartella…»`)
  const primo = path.relative(d.base, dentro(d.base, rel)).split(path.sep)[0]
  const radice = DEL_LAVORO.includes(primo) ? d.lavoro : d.base
  // non si ricrea vuota: se sta ancora arrivando dalla sincronizzazione, ce ne sarebbero due
  if (radice === d.base && d.serve && !fs.existsSync(d.serve)) throw new Error(`La cartella dei documenti non c'è: ${d.serve}. Se il lavoro è su una cartella sincronizzata (NAS, Drive), aspetta che arrivi`)
  return dentro(radice, rel)
}
/** Una cartella che forse c'è già (anche dove usciva prima); se non c'è, dove si scriverebbe. */
function trova(cfg, progetto, rel) {
  const qui = cartella(cfg, progetto, rel)
  if (!rel || fs.existsSync(qui)) return qui
  for (const b of dove(cfg, progetto).altre) { const d = dentro(b, rel); if (fs.existsSync(d)) return d }
  return qui
}
/** Per dirlo nella pagina. `scelta`: non è quella di partenza; `delLavoro`: è quella del .quadra; `divisa`: gli allegati sono altrove. */
function uscita(cfg, progetto) {
  const d = dove(cfg, progetto)
  return {
    percorso: d.base, nome: path.basename(d.base) || d.base, scelta: !uguali(d.base, accanto(progetto)),
    ...(uguali(d.base, path.dirname(String(progetto))) ? { delLavoro: true } : {}),
    ...(uguali(d.base, d.lavoro) ? {} : { divisa: true }),
    ...(d.esterna ? { esterna: true } : {}),
    ...(d.serve && !fs.existsSync(d.serve) ? { manca: true } : {}),
  }
}

/**
 * Quali di questi file ({ cartella, nome }) non ci sono: «cartella/nome». `motivo`: perché non se ne
 * trova nessuno (la cartella dei documenti è esterna, o non c'è); senza, mancano solo quelli.
 */
function mancanti(cfg, progetto, file) {
  let motivo = ''
  try { cartella(cfg, progetto, '') } catch (e) { motivo = e.message }
  const ceLo = (f) => { try { return fs.existsSync(path.join(trova(cfg, progetto, String(f.cartella)), path.basename(String(f.nome)))) } catch { return false } }
  const mancano = file.filter((f) => !ceLo(f)).map((f) => `${f.cartella}/${f.nome}`)
  return { mancano, ...(motivo && mancano.length && mancano.length === file.length ? { motivo } : {}) }
}

/* ── Gli allegati, divisi per fase (shared/documenti/allegati-fase.ts) ──── */

/** La cartella «Allegati», o quella di una fase lì dentro («PFTE»). */
const cartellaAllegati = (cfg, progetto, sotto) => dentro(cartella(cfg, progetto, 'Allegati'), sotto || '.')
/** Un allegato com'è scritto nel lavoro: «PFTE/Tavola 1.pdf», o «Tavola 1.pdf». */
const allegato = (cfg, progetto, valore) => dentro(cartella(cfg, progetto, 'Allegati'), String(valore).split('/').join(path.sep))

/**
 * Copia i file ({ nome, cartella }) da «Allegati» alla cartella della loro fase; `copia` è
 * copiaSenzaSovrascrivere (ia.js). Gli originali restano: il .quadra sul disco li indica finché
 * non si salva. Rende `fatti` («fase/nome» → il nome che ha lì) e `mancano`.
 */
function riordina(cfg, progetto, file, copia) {
  const fatti = {}, mancano = []
  for (const f of file) {
    const da = allegato(cfg, progetto, path.basename(f.nome))
    if (!fs.existsSync(da)) { mancano.push(f.nome); continue }
    try { fatti[`${f.cartella}/${f.nome}`] = copia(da, cartellaAllegati(cfg, progetto, f.cartella), path.basename(f.nome)) } catch (e) { mancano.push(`${f.nome} (${e.message})`) }
  }
  return { fatti, mancano: [...new Set(mancano)] }
}
/** Il .quadra SUL DISCO indica ancora questo file senza la sua fase? */
function indicati(progetto) {
  const out = new Set()
  const gira = (v, dove) => {
    if (typeof v === 'string') {
      if (dove === 'Allegati') out.add(v.normalize('NFC'))
      if (/^[[{]/.test(v)) { try { gira(JSON.parse(v), dove) } catch { /* è un testo */ } }
    } else if (Array.isArray(v)) for (const x of v) gira(x, dove)
    else if (v && typeof v === 'object') { const d = typeof v.cartella === 'string' ? v.cartella : dove; for (const x of Object.values(v)) gira(x, d) }
  }
  gira(JSON.parse(fs.readFileSync(progetto, 'utf8')), 'Allegati')
  return out
}
/**
 * I file rimasti in «Allegati» dopo la divisione: c'è lo stesso in una fase, e né il .quadra sul
 * disco né la pagina (`usati`) li indicano più. Con `togli` si cancellano, dopo averli confrontati.
 */
function doppioni(cfg, progetto, usati, togli) {
  const base = cartellaAllegati(cfg, progetto)
  if (!fs.existsSync(base)) return []
  const fasi = cartelleIn(base).filter((n) => n !== 'Foto')
  if (!fasi.length) return []
  const tieni = indicati(progetto)
  for (const u of usati || []) tieni.add(String(u).normalize('NFC'))
  const out = []
  for (const e of fs.readdirSync(base, { withFileTypes: true })) {
    if (!e.isFile() || e.name.startsWith('.') || tieni.has(e.name.normalize('NFC'))) continue
    const f = path.join(base, e.name), size = fs.statSync(f).size
    const gemelli = fasi.map((n) => path.join(base, n, e.name)).filter((g) => fs.existsSync(g) && fs.statSync(g).size === size)
    if (!gemelli.length) continue
    if (togli) { if (!gemelli.some((g) => stessoFile(f, g))) continue; fs.rmSync(f) }
    out.push(e.name)
  }
  return out
}

/**
 * RINOMINA le cartelle: [{ da, a }], percorsi interi. O tutte o nessuna: prima si guarda che i nomi
 * nuovi siano liberi, e se una non si sposta (un file aperto) tornano indietro quelle già fatte.
 * Una che sul disco non c'è (un'emissione cancellata a mano) si salta.
 */
function rinomina(cambi) {
  const ci = cambi.filter((x) => fs.existsSync(x.da)), prese = ci.filter((x) => fs.existsSync(x.a)).map((x) => path.basename(x.a))
  if (prese.length) throw new Error(`C'è già: ${[...new Set(prese)].join(', ')}`)
  const fatte = []
  try { for (const x of ci) { fs.renameSync(x.da, x.a); fatte.push(x) } } catch (e) { for (const x of fatte.reverse()) fs.renameSync(x.a, x.da); throw e }
  return fatte.length
}

/* ── La data corretta di un'emissione (tools/documenti/correggi-emissione.ts) ── */

/** Un nome che non c'è ancora: «x», «x 2», «x 3». */
const libero = (p) => { let q = p; for (let k = 2; fs.existsSync(q); k++) q = `${p} ${k}`; return q }
/**
 * Rifà la cartella `dir` coi nomi nuovi. `file`: [{ da, a, con? }], `con` è il percorso del PDF
 * che prende il posto di quello emesso; `via`: quelli che non servono più. Si prepara una copia
 * accanto; solo se è completa la cartella di prima va in `parte`, intera, e la copia al suo posto.
 */
function correggiEmissione(dir, parte, file, via) {
  if (!fs.existsSync(dir)) throw new Error(`La cartella dell'emissione non c'è: ${dir}`)
  const mancano = file.map((f) => f.con || path.join(dir, f.da)).filter((p) => !fs.existsSync(p)).map((p) => path.basename(p))
  if (mancano.length) throw new Error(`Non ci sono: ${mancano.join(', ')}`)
  if (new Set(file.map((f) => f.a)).size !== file.length) throw new Error('Due file avrebbero lo stesso nome')
  const nuova = libero(`${dir} (in correzione)`)
  try {
    fs.cpSync(dir, nuova, { recursive: true, preserveTimestamps: true })
    for (const n of [...via, ...file.filter((f) => f.con || f.da !== f.a).map((f) => f.da)]) fs.rmSync(path.join(nuova, n), { force: true })
    for (const f of file) {
      if (!f.con && f.da === f.a) continue
      const da = f.con || path.join(dir, f.da), a = path.join(nuova, f.a), d = fs.statSync(da)
      if (fs.existsSync(a)) throw new Error(`«${f.a}» c'è già`)
      fs.copyFileSync(da, a); fs.utimesSync(a, d.atime, d.mtime)
    }
    const tieni = libero(parte)
    fs.mkdirSync(path.dirname(tieni), { recursive: true })
    fs.renameSync(dir, tieni)
    try { fs.renameSync(nuova, dir) } catch (e) { fs.renameSync(tieni, dir); throw e }
    return tieni
  } catch (e) { fs.rmSync(nuova, { recursive: true, force: true }); throw e }
}

/* ── Cambiare ──────────────────────────────────────────────────────────── */

const daIgnorare = (n) => n === '.DS_Store' || n === 'Thumbs.db' || n === 'desktop.ini'
function fileIn(dir) {
  const out = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (daIgnorare(e.name)) continue
    if (e.isDirectory()) out.push(...fileIn(path.join(dir, e.name)))
    else out.push(path.join(dir, e.name))
  }
  return out
}
const cartelleIn = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) } catch { return [] } }
/** Le cartelle di Quadra dentro `base`: le fisse, e nelle fasi solo le emissioni («Sicurezza» può esserci già, di altri). */
function diQuadra(base) {
  return cartelleIn(base).flatMap((n) => (FISSE.includes(n) ? [n] : cartelleIn(path.join(base, n)).filter((x) => DI_FASE.test(x)).map((x) => path.join(n, x))))
}
const stessoFile = (a, b) => fs.statSync(a).size === fs.statSync(b).size && fs.readFileSync(a).equals(fs.readFileSync(b))

/**
 * Che cosa succede scegliendo `dir` (null: di nuovo accanto al lavoro): i file da spostare, o da
 * copiare se adesso stanno fuori dalla cartella del lavoro (`copia`).
 * Non tocca niente; se non si può, lo dice con un errore.
 */
function prepara(cfg, progetto, dir) {
  const qui = accanto(progetto), casa = path.dirname(String(progetto))
  const r = dir ? relativaA(casa, String(dir)) : null
  if (dir && !r) throw new Error(`«${path.basename(String(dir))}» sta fuori dalla cartella del lavoro: da un altro computer, o da una copia sincronizzata, i documenti non si troverebbero. Scegli «${path.basename(casa)}», o una sua sottocartella`)
  const nuova = dir ? path.resolve(casa, r) : qui
  const d = dove(cfg, progetto)
  const manca = !!d.serve && !fs.existsSync(d.serve)
  // una esterna può non tornare più (un altro computer): si va avanti lo stesso, e lo dice la conferma
  if (manca && !d.esterna) throw new Error(`La cartella di adesso non c'è (${d.serve}): se sta ancora arrivando dalla sincronizzazione aspettala, se no i file che ci sono restano indietro`)
  // due lavori nella stessa cartella si mescolerebbero gli allegati e le emissioni
  const vicini = [...new Set([path.dirname(String(progetto)), nuova])].flatMap((c) => { try { return fs.readdirSync(c).filter((n) => /\.quadra$/i.test(n) && !n.startsWith('.')).map((n) => path.join(c, n)) } catch { return [] } })
  const noti = [...vicini, ...(Array.isArray(cfg && cfg.recenti) ? cfg.recenti : []), ...Object.keys((cfg && cfg.cartelleUscita) || {})]
  for (const altro of noti) {
    if (typeof altro !== 'string' || !/\.quadra$/i.test(altro) || !path.isAbsolute(altro) || uguali(altro, progetto) || !fs.existsSync(altro)) continue
    const x = dove(cfg, altro)
    if (uguali(x.base, nuova) || uguali(x.lavoro, nuova)) throw new Error(`«${path.basename(nuova)}» è già la cartella dei documenti di «${path.basename(altro)}»: scegline un'altra`)
  }
  const da = []
  for (const b of [d.base, d.lavoro, ...d.altre]) if (!uguali(b, nuova) && !da.some((x) => uguali(x, b)) && fs.existsSync(b)) da.push(b)
  const mosse = [], prese = new Set()
  for (const b of da) for (const rel of diQuadra(b)) {
    if (contiene(chiave(path.join(b, rel)), chiave(nuova))) throw new Error(`«${path.basename(nuova)}» sta dentro «${rel}», che è una cartella di Quadra: scegline un'altra`)
    for (const f of fileIn(path.join(b, rel))) {
      const nome = path.basename(f)
      if (nome.startsWith('~$')) throw new Error(`Un documento è aperto in Word (${nome.slice(2)}, in «${rel}»): chiudilo, poi riprova`)
      const a = path.join(nuova, path.relative(b, f)), k = chiave(a)
      if (prese.has(k) || (fs.existsSync(a) && !stessoFile(f, a))) throw new Error(`Nella cartella nuova c'è già «${path.relative(nuova, a)}», diverso da quello di adesso: rinominane uno, poi riprova`)
      prese.add(k); mosse.push({ da: f, a, uguale: fs.existsSync(a) })
    }
  }
  return { dir: nuova, da, mosse, ...(d.esterna ? { copia: true, daDove: d.base, ...(manca ? { manca: true } : {}) } : {}) }
}

/** Toglie le cartelle rimaste vuote, da sotto in su; con dentro qualcosa restano. */
function togliVuote(dir) {
  for (const n of cartelleIn(dir)) togliVuote(path.join(dir, n))
  try {
    const resto = fs.readdirSync(dir)
    if (!resto.every(daIgnorare)) return
    for (const n of resto) fs.rmSync(path.join(dir, n), { force: true })
    fs.rmdirSync(dir)
  } catch { /* resta: non fa danno */ }
}

/** Sceglie `dir` e ci porta i file; `scrivi(file, contenuto)` riscrive il .quadra. Rende la configurazione senza la scelta vecchia. */
function applica(cfg, progetto, dir, scrivi) {
  const { dir: nuova, da, mosse, copia } = prepara(cfg, progetto, dir)
  const fatte = [], daTogliere = []
  try {
    fs.mkdirSync(nuova, { recursive: true })
    for (const m of mosse) {
      if (m.uguale) { if (!copia) daTogliere.push(m.da); continue }
      fs.mkdirSync(path.dirname(m.a), { recursive: true })
      let copiare = !!copia
      if (!copiare) { try { fs.renameSync(m.da, m.a); fatte.push({ ...m, copiato: false }) } catch (e) { if (e.code !== 'EXDEV') throw e; copiare = true } }
      if (copiare) {
        // un altro disco: si copia, e l'originale si toglie solo alla fine (se viene da fuori, resta)
        fatte.push({ ...m, copiato: true })
        fs.copyFileSync(m.da, m.a, fs.constants.COPYFILE_EXCL)
        const st = fs.statSync(m.da)
        if (fs.statSync(m.a).size !== st.size) throw new Error('copia incompleta di ' + path.basename(m.da))
        fs.utimesSync(m.a, st.atime, st.mtime)
        if (!copia) daTogliere.push(m.da)
      }
    }
    scriviScelta(progetto, uguali(nuova, accanto(progetto)) ? null : nuova, scrivi) // per ultimo: se non riesce, i file tornano
  } catch (e) {
    for (const m of fatte.reverse()) { try { if (m.copiato) fs.rmSync(m.a, { force: true }); else fs.renameSync(m.a, m.da) } catch { /* resta nella nuova */ } }
    throw new Error(`I file non si sono spostati, e la cartella resta quella di prima: ${e.message || e}`)
  }
  for (const f of daTogliere) { try { fs.rmSync(f, { force: true }) } catch { /* resta un doppione */ } }
  for (const b of copia ? [] : da) {
    for (const rel of diQuadra(b)) togliVuote(path.join(b, rel))
    // le fasi rimaste vuote, e la cartella stessa se era solo di Quadra
    for (const n of cartelleIn(b)) if (!contiene(chiave(path.join(b, n)), chiave(nuova)) && fs.readdirSync(path.join(b, n)).every(daIgnorare) && mosse.some((m) => contiene(path.join(b, n), m.da))) togliVuote(path.join(b, n))
    if (!uguali(b, path.dirname(String(progetto))) && fs.readdirSync(b).every(daIgnorare)) togliVuote(b)
  }
  const cartelleUscita = { ...((cfg && cfg.cartelleUscita) || {}) }
  delete cartelleUscita[String(progetto)]
  return { ...cfg, cartelleUscita }
}

/** La cartella di adesso con un altro nome (vuoto: «Lavoro - Documenti»), da passare a prepara e applica. */
function conNome(cfg, progetto, nome) {
  const d = dove(cfg, progetto), n = String(nome || '').trim()
  if (uguali(d.base, path.dirname(String(progetto)))) throw new Error('È la cartella in cui sta il lavoro: si rinomina dal Finder, o se ne sceglie un\'altra')
  if (/[\\/:*?"<>|\u0000-\u001f]/.test(n)) throw new Error('Nel nome di una cartella non possono esserci \\ / : * ? " < > |')
  if (/^\.|\.$/.test(n)) throw new Error('Il nome di una cartella non può cominciare né finire con un punto')
  if (n.length > 120) throw new Error('Il nome è troppo lungo: al massimo 120 caratteri')
  return path.join(path.dirname(d.base), n || nomeCartella(progetto))
}

module.exports = { dove, scelta, diQuadra, accanto, cartella, cartellaAllegati, allegato, riordina, doppioni, correggiEmissione, rinomina, trova, uscita, mancanti, prepara, applica, conNome, conserva, firma, cambiato }
