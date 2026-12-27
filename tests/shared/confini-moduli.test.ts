/**
 * IL CONFINE FRA I MODULI — computo e contabilità da una parte, Documenti dall'altra.
 *
 * Quadra esce in due edizioni: completa (Lavoro + Documenti) e community (solo
 * computo e contabilità, con le loro stampe). La community si ottiene togliendo
 * `src/tools/documenti` e `src/shared/documenti`, e mettendo ogni `X.community.ts`
 * al posto del suo `X.ts` (scripts/edizione-community.mjs). Perché funzioni:
 *  - fuori da Documenti, nessun file importa Documenti, salvo i file «ponte» che
 *    hanno la loro versione community accanto;
 *  - ogni versione community esporta gli stessi nomi del file che sostituisce, e
 *    non importa Documenti.
 * Così una modifica a computo e contabilità vale per tutte e due le edizioni.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, normalize, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CON_DOCUMENTI } from '../edizione'

const ROOT = join(__dirname, '..', '..')
const DOCUMENTI = ['src/tools/documenti', 'src/shared/documenti']
const diDocumenti = (rel: string): boolean => DOCUMENTI.some((d) => rel === d || rel.startsWith(d + '/'))

function tutti(dir: string): string[] {
  const out: string[] = []
  for (const n of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${n}`
    if (statSync(join(ROOT, rel)).isDirectory()) out.push(...tutti(rel))
    else if (/\.(ts|js|mjs)$/.test(n)) out.push(rel)
  }
  return out
}

const IMPORT = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g
const importati = (rel: string): string[] =>
  [...readFileSync(join(ROOT, rel), 'utf8').matchAll(IMPORT)].map((m) => relative(ROOT, normalize(join(ROOT, dirname(rel), m[1]))))

const esportati = (rel: string): string[] => {
  const s = readFileSync(join(ROOT, rel), 'utf8')
  return [...s.matchAll(/^export\s+(?:async\s+)?(?:const|function|let|interface|type|class)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]).sort()
}

const FILE = tutti('src')
const COMMUNITY = FILE.filter((f) => /\.community\.ts$/.test(f))
const PONTI = new Set(COMMUNITY.map((f) => f.replace(/\.community\.ts$/, '.ts')))

describe('confine fra computo e contabilità e Documenti', () => {
  it('fuori da Documenti, solo i ponti con la loro versione community importano Documenti', () => {
    const sconfinano = FILE.filter((f) => !diDocumenti(f) && !PONTI.has(f))
      .flatMap((f) => importati(f).filter(diDocumenti).map((t) => `${f} → ${t}`))
    expect(sconfinano).toEqual([])
  })

  // nell'edizione community i ponti sono già al loro posto, e i .community.ts non ci sono più
  it.runIf(CON_DOCUMENTI)('ci sono i ponti attesi: Lavoro, elenco degli strumenti, guida, indice, regole, cartelle dello studio', () => {
    expect([...PONTI].sort()).toEqual([
      'src/hub/data/registry-documenti.ts',
      'src/hub/guide-documenti.ts',
      'src/hub/indice-documenti.ts',
      'src/hub/regole-documenti.ts',
      'src/hub/studio-cartelle.ts',
      'src/tools/lavoro/ponte-documenti.ts',
    ])
  })

  it.each(COMMUNITY)('%s: sostituisce un file che c\'è, con gli stessi nomi, senza Documenti', (c) => {
    const pieno = c.replace(/\.community\.ts$/, '.ts')
    expect(existsSync(join(ROOT, pieno))).toBe(true)
    expect(esportati(c)).toEqual(esportati(pieno))
    expect(importati(c).filter(diDocumenti)).toEqual([])
  })

  it('le stampe di computo e contabilità sono del modulo comune', () => {
    for (const f of FILE.filter((x) => x.startsWith('src/shared/stampa/') || x.startsWith('src/shared/studio/')))
      expect(importati(f).filter(diDocumenti), f).toEqual([])
  })

  // la ricerca vale per tutte e due le edizioni: le schede dei documenti arrivano dal ponte dell'hub
  it('l\'indice di «Trova» e il Riepilogo non conoscono Documenti: le schede e i conteggi li manda l\'hub', () => {
    const comuni = FILE.filter((x) => x.startsWith('src/shared/indice/') || x === 'src/tools/lavoro/riepilogo-pagina.ts' || x === 'src/hub/engine/tab.ts' || x === 'src/hub/engine/barra.ts')
    expect(comuni.length).toBeGreaterThan(4)
    for (const f of comuni) expect(importati(f).filter((t) => diDocumenti(t) || t.startsWith('src/tools/documenti')), f).toEqual([])
  })

  it.runIf(CON_DOCUMENTI)('le schede dei documenti sono pure: niente pagina, niente strumento', () => {
    expect(importati('src/shared/documenti/indice.ts').filter((t) => /^src\/(tools|hub)\/|shared\/ui\//.test(t))).toEqual([])
  })

  it.runIf(CON_DOCUMENTI)('Documenti è diviso per argomento: nessuno importa main.ts, che resta corto', () => {
    const suoi = FILE.filter((f) => f.startsWith('src/tools/documenti/'))
    expect(suoi.filter((f) => importati(f).some((t) => t === 'src/tools/documenti/main'))).toEqual([])
    expect(readFileSync(join(ROOT, 'src/tools/documenti/main.ts'), 'utf8').split('\n').length).toBeLessThan(400)
  })
})
