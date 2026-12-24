/**
 * L'EDIZIONE COMMUNITY si genera da questo repository (scripts/edizione-community.mjs):
 * qui la si genera in una cartella temporanea e si controlla che non vi resti nulla di
 * Documenti — né codice, né modelli dello studio, né testi che lo citano — e che sia
 * un'app distinta dalla completa. Il typecheck e i test della community si fanno là
 * dentro (vedi l'intestazione dello script); qui solo quello che costa poco.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { CON_DOCUMENTI } from '../edizione'

const ROOT = join(__dirname, '..', '..')
let DEST = ''

function tutti(dir: string, rel = ''): string[] {
  const out: string[] = []
  for (const n of readdirSync(join(dir, rel))) {
    if (n === 'node_modules' || n === '.git') continue
    const r = rel ? `${rel}/${n}` : n
    if (statSync(join(dir, r)).isDirectory()) out.push(...tutti(dir, r)); else out.push(r)
  }
  return out
}
const leggi = (rel: string): string => readFileSync(join(DEST, rel), 'utf8')
/** «Documenti» come strumento, non la cartella Documenti del computer («Documenti/Modelli di Quadra»). */
const citaDocumenti = (t: string): string[] => t.split('\n').filter((r) => /\bDocumenti\b(?!\/)/.test(r))

describe.runIf(CON_DOCUMENTI)('edizione community', () => {
  beforeAll(() => {
    DEST = mkdtempSync(join(tmpdir(), 'quadra-community-'))
    execFileSync('node', ['scripts/edizione-community.mjs', DEST], { cwd: ROOT, stdio: 'ignore' })
  }, 120_000)
  afterAll(() => { if (DEST) rmSync(DEST, { recursive: true, force: true }) })

  it('niente codice di Documenti, e i ponti al loro posto', () => {
    const f = tutti(DEST)
    expect(f.filter((x) => /^src\/(tools|shared)\/documenti\//.test(x) || x === 'src/shared/guida/documenti.ts')).toEqual([])
    expect(f.filter((x) => x.endsWith('.community.ts'))).toEqual([])
    expect(leggi('src/tools/lavoro/ponte-documenti.ts')).toContain('CON_DOCUMENTI = false')
    expect(leggi('src/hub/data/registry-documenti.ts')).toContain('APP_DOCUMENTI: AppDef[] = []')
  })

  it('dei modelli dello studio resta solo la carta intestata', () => {
    expect(readdirSync(join(DEST, 'modelli')).sort()).toEqual(['Carta intestata.docx', 'LEGGIMI.md'])
    expect(leggi('modelli/LEGGIMI.md')).not.toMatch(/guidat|PSC|fascicolo/i)
  })

  it('nessun segno di edizione rimasto nei testi', () => {
    const testi = tutti(DEST).filter((x) => /\.(md|ts|js|html)$/.test(x) && !x.startsWith('scripts/edizione-community'))
    const conSegni = testi.filter((x) => /<!-- (\/?SOLO-COMPLETA|COMMUNITY:)|\/\/ SOLO-COMPLETA:/.test(leggi(x)))
    expect(conSegni.filter((x) => !x.startsWith('tests/'))).toEqual([])
  })

  it('README, guida utente, guida nel programma e CLAUDE.md non citano Documenti', () => {
    for (const f of ['README.md', 'Docs/02-Guida-Utente.md', 'src/shared/guida/lavoro.ts', 'src/hub/data/guida.ts', 'CLAUDE.md'])
      expect(citaDocumenti(leggi(f)), f).toEqual([])
    for (const f of ['bug', 'proposta']) expect(leggi(`.github/ISSUE_TEMPLATE/${f}.yml`)).not.toMatch(/Documenti|SOLO-COMPLETA/)
    expect(leggi('README.md')).toMatch(/^# Quadra\n/)
    expect(leggi('README.md')).toContain('Cerchiamo aiuto')
    expect(leggi('README.md')).not.toMatch(/Galax65\/quadra(?![-\w])/)
  })

  it("un'app distinta dalla completa, senza i comandi di Documenti", () => {
    const pj = JSON.parse(leggi('package.json'))
    expect(pj.build.appId).toBe('it.galax65.quadra.community')
    expect(pj.build.productName).toBe('Quadra Community')
    expect(Object.keys(pj.scripts).filter((k) => /documenti/.test(k))).toEqual([])
    expect(pj.repository.url).toContain('Galax65/quadra-community')
  })
})
