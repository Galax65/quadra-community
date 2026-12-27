/**
 * EDIZIONE COMMUNITY — computo e contabilità, senza Documenti.
 *
 *   node scripts/edizione-community.mjs <cartella> [--versione X.Y.Z]   (es. un clone di quadra-community)
 *
 * La community ha la sua numerazione e il suo CHANGELOG: si tengono quelli della cartella di
 * destinazione; `--versione` ne fissa una nuova (versions.js, package.json, package-lock).
 *
 * Quadra si sviluppa in un repository solo, con tutto dentro. L'edizione community
 * se ne ricava, mai a mano, così ogni modifica a computo e contabilità vale per
 * tutte e due:
 *  1. si copiano i file del repository (quelli che git conosce, non gli ignorati);
 *  2. si tolgono Documenti (`src/tools/documenti`, `src/shared/documenti`, la sua
 *     guida, i suoi test e Docs) e i modelli dello studio, salvo la carta intestata;
 *  3. ogni `X.community.ts` prende il posto del suo `X.ts` (i «ponti»: Lavoro,
 *     l'elenco degli strumenti, la guida dell'hub);
 *  4. si tolgono test e script che importano qualcosa che non c'è più (fino a che
 *     non ne resta nessuno), e i file di `edizione-community/` si sovrappongono
 *     (il LEGGIMI dei modelli, CONTRIBUTING e il modello delle PR, che la community ha suoi);
 *  5. nei testi (.md, e le stringhe della guida in .ts/.js/.html) le parti fra `<!-- SOLO-COMPLETA -->` e `<!-- /SOLO-COMPLETA -->`
 *     si tolgono (e le righe con `<!-- SOLO-COMPLETA-RIGA -->`, nei .yml `# SOLO-COMPLETA-RIGA`), quelle in `<!-- COMMUNITY: … -->` si scoprono; i link a file che non
 *     ci sono più restano solo testo; i rimandi a Galax65/quadra vanno a quadra-community.
 *     Nel codice, le righe fra `// SOLO-COMPLETA:START` e `// SOLO-COMPLETA:END` si tolgono.
 * La cartella di destinazione si svuota prima (salvo `.git` e `node_modules`), poi si ricontrolla:
 * `npm ci && npm run typecheck && npx vitest run && npm run build:web` là dentro.
 * tests/shared/confini-moduli.test.ts tiene il confine che rende possibile tutto questo.
 */
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const argv = process.argv.slice(2)
const iv = argv.indexOf('--versione')
const VERSIONE_NUOVA = iv >= 0 ? argv[iv + 1] : null
const DEST = argv.find((x, i) => !x.startsWith('--') && argv[i - 1] !== '--versione') ? resolve(argv.find((x, i) => !x.startsWith('--') && argv[i - 1] !== '--versione')) : null
if (!DEST) { console.error('uso: node scripts/edizione-community.mjs <cartella> [--versione X.Y.Z]'); process.exit(1) }
if (VERSIONE_NUOVA && !/^\d+\.\d+\.\d+(-rc\.\d+)?$/.test(VERSIONE_NUOVA)) { console.error(`✗ versione non valida: ${VERSIONE_NUOVA}`); process.exit(1) }
if (DEST === ROOT || ROOT.startsWith(DEST + '/')) { console.error('✗ la destinazione non può essere questo repository'); process.exit(1) }

/** Quello che nell'edizione community non c'è. */
const VIA = [
  /^src\/tools\/documenti\//,
  /^src\/shared\/documenti\//,
  /^src\/shared\/guida\/documenti\.ts$/,
  /^tests\/documenti\//,
  /^tests\/docs\/guida-documenti\.test\.ts$/,
  /^Docs\/09-Documenti\.md$/,
  /^Docs\/10-Manuale-d-uso\.md$/,          // il manuale segue anche Documenti: la community avrà il suo
  /^Docs\/manuale\//,                      // il manuale in PDF (sorgente e schermate): idem
  /^Docs\/tutorial\/(7|8)-[^/]*\.pdf$/,        // le schede tutorial di Documenti e del lavoro privato
  /^Docs\/tutorial\/img\/(documenti|privato)-/,
  /^scripts\/tutorial\/copioni\/(7-documenti|8-privato)\.cjs$/,
  /^scripts\/manuale\//,
  /^elenco-lavori\.js$/,                      // l'elenco dei lavori dello studio (con la rubrica) è della completa
  /^tests\/shared\/elenco-lavori\.test\.ts$/,
  /^scripts\/e2e\/tabelle\.(mjs|cjs)$/,      // le tabelle impaginate: le genera tabelle-genera.ts, che legge Documenti
  /^scripts\/genera-modelli\//,
  /^scripts\/modelli-guidati\.ts$/,
  /^superati\//,                           // i modelli e i generatori messi da parte
  /^scripts\/e2e\/foto-readme\.cjs$/,
  /^modelli\/(?!Carta intestata\.docx$)/,   // i modelli dello studio restano privati; la carta intestata serve alle stampe
  /^edizione-community\//,                   // si sovrappone, non si copia com'è
  /^\.claude\//,
]

// 1. i file del repository (anche quelli nuovi non ancora in un commit, mai gli ignorati)
const elenco = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: ROOT, encoding: 'utf8' })
  .split('\0').filter(Boolean).filter((f) => existsSync(join(ROOT, f)))
let file = new Set(elenco.filter((f) => !VIA.some((r) => r.test(f))))

// 3. i ponti: X.community.ts al posto di X.ts
const ponti = new Map()
for (const f of [...file]) if (f.endsWith('.community.ts')) { ponti.set(f.replace(/\.community\.ts$/, '.ts'), f); file.delete(f) }

// 4. test e script che importano un file che non c'è più (in src non succede: lo vieta il test dei confini)
// solo le importazioni vere, in testa a una riga (non un nome di file citato in un'asserzione)
const IMPORT = /^\s*(?:import|export)\b[^;'"]*?\bfrom\s*['"](\.{1,2}\/[^'"]+)['"]|^\s*import\s*['"](\.{1,2}\/[^'"]+)['"]|\brequire\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/gm
const ESTENSIONI = ['', '.ts', '.js', '.mjs', '.cjs', '/index.ts', '/index.js']
const esiste = (rel) => ESTENSIONI.some((e) => file.has(rel + e)) || (file.size && [...file].some((f) => f.startsWith(rel + '/')))
const tolti = []
for (let giro = true; giro;) {
  giro = false
  for (const f of [...file]) {
    if (!/^(tests|scripts)\//.test(f) || !/\.(ts|js|mjs|cjs)$/.test(f)) continue
    // un ponte si legge nella sua versione della community: è quella che finisce nella copia
    const testo = readFileSync(join(ROOT, ponti.get(f) ?? f), 'utf8')
    const manca = [...testo.matchAll(IMPORT)].map((m) => relative(ROOT, normalize(join(ROOT, dirname(f), m[1] ?? m[2] ?? m[3])))).find((t) => !esiste(t))
    if (manca) { file.delete(f); tolti.push(`${f} (importa ${manca})`); giro = true }
  }
}

// la community ha una numerazione sua e il suo CHANGELOG: si tengono quelli della destinazione
// (la versione cambia solo con --versione)
const versioneDi = (testo) => (testo.match(/"app"\s*:\s*\{[^}]*?"version"\s*:\s*"([^"]+)"/) ?? [])[1] ?? null
const VERSIONE = VERSIONE_NUOVA ?? (existsSync(join(DEST, 'versions.js')) ? versioneDi(readFileSync(join(DEST, 'versions.js'), 'utf8')) : null)
const CHANGELOG = existsSync(join(DEST, 'CHANGELOG.md')) ? readFileSync(join(DEST, 'CHANGELOG.md'), 'utf8') : null

// la destinazione: svuotata, salvo la storia git e le dipendenze installate
mkdirSync(DEST, { recursive: true })
for (const n of readdirSync(DEST)) if (n !== '.git' && n !== 'node_modules') rmSync(join(DEST, n), { recursive: true, force: true })

for (const f of file) {
  const da = ponti.has(f) ? ponti.get(f) : f
  mkdirSync(dirname(join(DEST, f)), { recursive: true })
  cpSync(join(ROOT, da), join(DEST, f))
}

// i file propri dell'edizione community, sopra a tutto
const SOPRA = join(ROOT, 'edizione-community')
const sovrapposti = []
const giu = (dir) => { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) giu(p); else { const rel = relative(SOPRA, p); mkdirSync(dirname(join(DEST, rel)), { recursive: true }); cpSync(p, join(DEST, rel)); sovrapposti.push(rel) } } }
if (existsSync(SOPRA)) giu(SOPRA)

// i testi: le parti solo dell'edizione completa via, quelle solo della community in chiaro,
// e i rimandi al repository pubblico
const SOLO_COMPLETA = /<!-- SOLO-COMPLETA -->[\s\S]*?<!-- \/SOLO-COMPLETA -->\n?/g
const SOLO_COMMUNITY = /<!-- COMMUNITY:\n([\s\S]*?)-->\n?/g
const SOLO_COMMUNITY_IN_RIGA = /<!-- COMMUNITY: ([^\n]*?) -->/g
const RIGA = /^.*<!-- SOLO-COMPLETA-RIGA -->.*\n/gm
const RIGA_YML = /^.*# SOLO-COMPLETA-RIGA\n/gm
const BLOCCO_CODICE = /^[ \t]*\/\/ SOLO-COMPLETA:START[\s\S]*?^[ \t]*\/\/ SOLO-COMPLETA:END.*\n/gm
for (const f of file) {
  if (!/\.(md|json|ts|js|html|yml)$/.test(f)) continue
  const p = join(DEST, f), t = readFileSync(p, 'utf8')
  // i testi (anche quelli della guida, dentro il codice): via le parti solo della completa, in chiaro quelle della community
  let n = f.endsWith('.json') ? t : t.replace(BLOCCO_CODICE, '').replace(SOLO_COMPLETA, '').replace(SOLO_COMMUNITY, '$1').replace(SOLO_COMMUNITY_IN_RIGA, '$1').replace(RIGA, '')
  if (f.endsWith('.yml')) n = t.replace(RIGA_YML, '')
  if (/\.(md|json)$/.test(f)) n = n.replace(/Galax65\/quadra(?![-\w])/g, 'Galax65/quadra-community')
  if (n !== t) writeFileSync(p, n)
}

// nei testi, un link a un file che non c'è più resta solo testo
const LINK = /\[([^\]]+)\]\(([^)#\s]+)(#[^)]*)?\)/g
const propri = new Set(sovrapposti)
for (const f of file) {
  if (!f.endsWith('.md') || propri.has(f)) continue   // i file propri della community restano come sono
  const p = join(DEST, f), t = readFileSync(p, 'utf8')
  const n = t.replace(LINK, (m, testo, href) => {
    if (/^[a-z]+:/i.test(href)) return m
    const rel = relative(DEST, normalize(join(dirname(p), href))).replace(/\/$/, '')
    return existsSync(join(DEST, rel)) ? m : testo
  })
  if (n !== t) writeFileSync(p, n)
}

if (CHANGELOG !== null) writeFileSync(join(DEST, 'CHANGELOG.md'), CHANGELOG)
if (VERSIONE) {
  const vj = join(DEST, 'versions.js')
  writeFileSync(vj, readFileSync(vj, 'utf8').replace(/("app"\s*:\s*\{[^}]*?"version"\s*:\s*")[^"]+(")/, `$1${VERSIONE}$2`))
  const lock = join(DEST, 'package-lock.json')
  if (existsSync(lock)) {
    const l = JSON.parse(readFileSync(lock, 'utf8'))
    l.version = VERSIONE; if (l.packages?.['']) l.packages[''].version = VERSIONE
    writeFileSync(lock, JSON.stringify(l, null, 2) + '\n')
  }
}

// package.json: niente comandi di Documenti, descrizione dell'edizione
const pj = JSON.parse(readFileSync(join(DEST, 'package.json'), 'utf8'))
if (VERSIONE) pj.version = VERSIONE
pj.build = { ...pj.build, files: (pj.build?.files ?? []).filter((f) => f !== 'elenco-lavori.js') }
pj.description = 'Quadra community: computo metrico e contabilità dei lavori pubblici e privati, offline-first'
// un'app distinta dalla completa: si installano tutte e due senza pestarsi (cartella dei dati compresa)
pj.build = { ...pj.build, appId: `${pj.build?.appId ?? 'it.galax65.quadra'}.community`, productName: 'Quadra Community' }
for (const k of ['mac', 'linux']) if (pj.build[k]) pj.build[k] = { ...pj.build[k], artifactName: 'Quadra-Community-${version}-${arch}.${ext}' }
pj.build.nsis = { ...(pj.build.nsis ?? {}), artifactName: 'Quadra-Community-Setup-${version}.${ext}' }
for (const k of Object.keys(pj.scripts ?? {})) if (/documenti|genera-modelli|modelli-guidati/.test(k + pj.scripts[k])) delete pj.scripts[k]
// un comando che lancia uno script tolto non serve più (test:tabelle)
for (const k of Object.keys(pj.scripts ?? {})) for (const f of pj.scripts[k].match(/scripts\/[\w./-]+\.(?:mjs|cjs|js|ts)/g) ?? []) if (!existsSync(join(DEST, f))) { delete pj.scripts[k]; break }
writeFileSync(join(DEST, 'package.json'), JSON.stringify(pj, null, 2) + '\n')

// il README.txt della release: i nomi dell'app community (file, applicazione, cartella dei dati)
const readmeRelease = join(DEST, 'Docs/README-release.txt')
if (existsSync(readmeRelease)) {
  let t = readFileSync(readmeRelease, 'utf8')
  for (const [da, a] of [
    ['QUADRA - COME AVVIARE', 'QUADRA COMMUNITY - COME AVVIARE'],
    ['xattr -cr /Applications/Quadra.app', 'xattr -cr "/Applications/Quadra Community.app"'],
    ['Quadra-<versione>-', 'Quadra-Community-<versione>-'],
    ['Quadra.Setup.<versione>.exe', 'Quadra-Community-Setup-<versione>.exe'],
    ['Quadra-*.AppImage', 'Quadra-Community-*.AppImage'],
    ['Application Support/Quadra', 'Application Support/Quadra Community'],
    ['%APPDATA%\\Quadra', '%APPDATA%\\Quadra Community'],
    ['~/.config/Quadra', '~/.config/Quadra Community'],
    ['trascina Quadra nella cartella Applicazioni', 'trascina Quadra Community nella cartella Applicazioni'],
  ]) t = t.split(da).join(a)
  writeFileSync(readmeRelease, t)
}

// i blocchi AUTO dei doc (elenco degli strumenti, indice) secondo questa edizione
// (in una cartella senza dipendenze installate, per questo passo si prendono in prestito quelle di qui)
const prestito = !existsSync(join(DEST, 'node_modules'))
if (prestito) symlinkSync(join(ROOT, 'node_modules'), join(DEST, 'node_modules'), 'dir')
try {
  execFileSync(join(ROOT, 'node_modules/.bin/vite-node'), ['scripts/sync-docs.run.ts'], { cwd: DEST, stdio: ['ignore', 'ignore', 'inherit'] })
  execFileSync('node', ['scripts/sync-readme.mjs'], { cwd: DEST, stdio: ['ignore', 'ignore', 'inherit'] })
} finally { if (prestito) rmSync(join(DEST, 'node_modules')) }

console.log(`✓ edizione community ${VERSIONE ?? ''} in ${DEST}`)
console.log(`  ${file.size} file, ${ponti.size} ponti sostituiti, ${sovrapposti.length} file propri della community`)
if (tolti.length) console.log(`  tolti perché importano Documenti:\n    ${tolti.join('\n    ')}`)
