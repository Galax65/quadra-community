/**
 * DOVE STANNO I DOCUMENTI DI UN LAVORO.
 *
 * Una cartella sola, con dentro tutto quello che Quadra genera: gli Allegati, i Word In
 * lavorazione, i Modelli compilati, le Esportazioni, e una cartella per fase con le emissioni.
 * Di partenza è «Lavoro - Documenti», accanto al file. Se ne può scegliere un'altra, usata così
 * com'è: anche quella in cui sta il .quadra.
 *
 *   Documenti/
 *      Piazza.quadra
 *      Allegati/  Esportazioni/  In lavorazione/  Esecutivo/Emissione 00/ …
 *
 * La scelta sta nel .quadra (`cartellaDocumenti`: { relativa, assoluta }), non nella configurazione
 * del computer: gli altri dello studio e l'assistente IA (scripts/mcp/allegati.ts la legge allo
 * stesso modo) devono trovare gli stessi allegati. Il percorso relativo vale anche se la cartella
 * del lavoro si sposta, o su un altro computer; quello assoluto è di riserva. Gli strumenti non la
 * conoscono: la scrive main.js, che a ogni salvataggio sullo stesso file la conserva (conserva).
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
const FISSE = [...DEL_LAVORO, 'Esportazioni']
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
  const v = campo(progetto)
  return v ? conCampo(contenuto, v) : contenuto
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
/** La cartella scelta per il lavoro, o null. Una che non c'è (un disco staccato) si dà lo stesso. */
function scelta(progetto) {
  const o = campo(progetto)
  const rel = o && typeof o.relativa === 'string' && o.relativa ? path.resolve(path.dirname(String(progetto)), o.relativa) : null
  const ass = o && typeof o.assoluta === 'string' && path.isAbsolute(o.assoluta) ? o.assoluta : null
  return [rel, ass].find((d) => d && fs.existsSync(d)) || ass || rel
}
/** Cambia solo quel campo nel file: le modifiche non ancora salvate restano tali. */
function scriviScelta(progetto, dir, scrivi) {
  if (!dir && !campo(progetto)) return
  const relativa = dir ? path.relative(path.dirname(String(progetto)), dir) || '.' : ''
  const valore = dir ? { ...(path.isAbsolute(relativa) ? {} : { relativa: relativa.split(path.sep).join('/') }), assoluta: dir } : null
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
/** Dove sta tutto: `base` (emissioni, esportazioni), `lavoro` (allegati, lavorazione), `altre` in cui cercare, `serve` che ci sia. */
function dove(cfg, progetto) {
  const qui = accanto(progetto), s = scelta(progetto)
  if (s) return { base: s, lavoro: s, altre: [], serve: s }
  const v = sceltaVecchia(cfg, progetto)
  if (v) return { base: v.base, lavoro: qui, altre: [qui, ...v.usate], serve: v.contenitore }
  return { base: qui, lavoro: qui, altre: [], serve: null }
}

/* ── Leggere e scrivere ────────────────────────────────────────────────── */

/** La cartella (relativa) in cui scrivere. */
function cartella(cfg, progetto, rel) {
  const d = dove(cfg, progetto)
  const primo = path.relative(d.base, dentro(d.base, rel)).split(path.sep)[0]
  const radice = DEL_LAVORO.includes(primo) ? d.lavoro : d.base
  // un disco staccato: non si ricrea il suo percorso su questo
  if (radice === d.base && d.serve && !fs.existsSync(d.serve)) throw new Error(`La cartella scelta per i documenti non si raggiunge: ${d.serve}. Collega il disco, o cambiala nel percorso della fase`)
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
    ...(d.serve && !fs.existsSync(d.serve) ? { manca: true } : {}),
  }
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
 * Che cosa succede scegliendo `dir` (null: di nuovo accanto al lavoro): i file da spostare.
 * Non tocca niente; se non si può, lo dice con un errore.
 */
function prepara(cfg, progetto, dir) {
  const qui = accanto(progetto), nuova = dir ? path.resolve(String(dir)) : qui
  const d = dove(cfg, progetto)
  if (d.serve && !fs.existsSync(d.serve)) throw new Error(`La cartella di adesso non si raggiunge (${d.serve}): collega il disco, se no i file che ci sono restano indietro`)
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
  return { dir: nuova, da, mosse }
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
  const { dir: nuova, da, mosse } = prepara(cfg, progetto, dir)
  const fatte = [], daTogliere = []
  try {
    fs.mkdirSync(nuova, { recursive: true })
    for (const m of mosse) {
      if (m.uguale) { daTogliere.push(m.da); continue }
      fs.mkdirSync(path.dirname(m.a), { recursive: true })
      try { fs.renameSync(m.da, m.a); fatte.push({ ...m, copiato: false }) } catch (e) {
        if (e.code !== 'EXDEV') throw e
        // un altro disco: si copia, e l'originale si toglie solo alla fine
        fatte.push({ ...m, copiato: true })
        fs.copyFileSync(m.da, m.a, fs.constants.COPYFILE_EXCL)
        const st = fs.statSync(m.da)
        if (fs.statSync(m.a).size !== st.size) throw new Error('copia incompleta di ' + path.basename(m.da))
        fs.utimesSync(m.a, st.atime, st.mtime)
        daTogliere.push(m.da)
      }
    }
    scriviScelta(progetto, uguali(nuova, accanto(progetto)) ? null : nuova, scrivi) // per ultimo: se non riesce, i file tornano
  } catch (e) {
    for (const m of fatte.reverse()) { try { if (m.copiato) fs.rmSync(m.a, { force: true }); else fs.renameSync(m.a, m.da) } catch { /* resta nella nuova */ } }
    throw new Error(`I file non si sono spostati, e la cartella resta quella di prima: ${e.message || e}`)
  }
  for (const f of daTogliere) { try { fs.rmSync(f, { force: true }) } catch { /* resta un doppione */ } }
  for (const b of da) {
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

module.exports = { accanto, cartella, trova, uscita, prepara, applica, conNome, conserva, firma, cambiato }
