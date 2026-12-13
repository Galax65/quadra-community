import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Quadra.html aperto col doppio clic (file://). I browser non lasciano leggere con
 * fetch un altro file del disco, e l'hub non apriva gli strumenti («Errore durante il
 * caricamento di: Lavoro.html»). Ora la build scrive accanto a ogni strumento anche
 * «<nome>.html.js», e da file:// l'hub carica quello come <script>.
 */
const leggi = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8')

describe('Quadra.html aperto da file', () => {
  it('la build scrive la copia in forma di script di ogni strumento, non dell\'hub', () => {
    const s = leggi('scripts/place-builds.mjs')
    expect(s).toMatch(/writeFileSync\(resolve\(dest \+ '\.js'\)/)
    expect(s).toContain('window.QUADRA_STRUMENTI')
    expect(s).toMatch(/dest !== 'Quadra\.html'/)
  })

  it('da file:// l\'hub legge lo script, sul web resta fetch', () => {
    const f = leggi('src/hub/ui/frames.js')
    expect(f).toMatch(/location\.protocol === 'file:'/)
    expect(f).toMatch(/if \(daDisco\) return leggiDaScript\(n\)/)
  })

  it('la copia resta fuori dal repo e dall\'installer', () => {
    expect(leggi('.gitignore')).toMatch(/^\/\*\.html\.js$/m)
    const files: string[] = JSON.parse(leggi('package.json')).build.files
    expect(files.some((g) => g.endsWith('.html.js') || g === '*.js' || g === '**')).toBe(false)
  })

  it('lo script generato è la pagina dello strumento, intera', () => {
    const html = '<!doctype html><script>if(a<b&&"</script>")x()</script> '
    const js = `;(window.QUADRA_STRUMENTI = window.QUADRA_STRUMENTI || {})[${JSON.stringify('Lavoro.html')}] = ${JSON.stringify(html)};\n`
    const window: { QUADRA_STRUMENTI?: Record<string, string> } = {}
    new Function('window', js)(window)
    expect(window.QUADRA_STRUMENTI!['Lavoro.html']).toBe(html)
  })

  it('la release allega la versione per browser, con tutto quello che le serve', () => {
    const r = leggi('.github/workflows/release.yml')
    expect(r).toContain('npm run build:pacchetto-web')
    expect(r).toMatch(/dist\/Quadra-web-\*\.zip/)
    const p = leggi('scripts/pacchetto-web.mjs')
    for (const f of ['Quadra.html', 'Lavoro.html.js', 'Documenti.html.js', 'Amministrazione.html.js', 'versions.js', "'vendor'", "'assets'", 'prezzari/_bundle']) expect(p).toContain(f)
  })

  it('la release allega README.txt: come avviare Quadra su ogni sistema e cosa fare se non parte', () => {
    const r = leggi('.github/workflows/release.yml')
    expect(r).toContain('cp Docs/README-release.txt dist/README.txt')
    expect(r).toMatch(/dist\/README\.txt/)
    const t = leggi('Docs/README-release.txt')
    for (const x of ['Esegui comunque', 'libfuse2', 'Quadra.html', 'Application Support/Quadra']) expect(t).toContain(x)
    // nella community l'app si chiama «Quadra Community» (scripts/edizione-community.mjs)
    expect(t).toMatch(/xattr -cr "?\/Applications\/Quadra( Community)?\.app/)
  })

  it('la release allega il manuale in PDF quando c\'è la sua sorgente; la community non ce l\'ha e lo salta', () => {
    const r = leggi('.github/workflows/release.yml')
    expect(r).toMatch(/if: hashFiles\('Docs\/manuale\/manuale\.html'\) != ''/)
    expect(r).toContain('scripts/manuale/pdf.cjs')
    expect(r).toContain('dist/Manuale-Quadra.pdf')
    const e = leggi('scripts/edizione-community.mjs')
    expect(e).toContain('^Docs\\/manuale\\/')
    // lo zip per il browser senza Documenti, nella community
    expect(leggi('scripts/pacchetto-web.mjs')).toMatch(/CON_DOCUMENTI \? \['Documenti\.html'/)
  })
})
