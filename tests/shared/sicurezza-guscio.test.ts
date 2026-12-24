import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(__dirname, '../..')
const s = createRequire(import.meta.url)(join(ROOT, 'sicurezza.js')) as {
  paginaDiQuadra(u: string, r: string): boolean; ascolta(f: unknown, r: string): boolean; esterno(u: string): boolean
  puoAndare(u: string, principale: boolean, r: string): boolean; permesso(n: string): boolean; senzaRete(u: string): boolean
}
const qui = pathToFileURL(join('/Applicazioni/Città nuova/Quadra', 'Quadra.html')).href
const R = '/Applicazioni/Città nuova/Quadra'

describe('il guscio ascolta solo la pagina di Quadra', () => {
  it('la riconosce, con spazi, accenti e ancore', () => {
    expect(s.paginaDiQuadra(qui, R)).toBe(true)
    expect(s.paginaDiQuadra(qui + '#x', R)).toBe(true)
  })
  it('non un\'altra pagina, né un\'altra cartella, né la rete', () => {
    for (const u of [qui.replace('Quadra.html', 'Lavoro.html'), 'file:///tmp/Quadra.html', 'https://esempio.it/Quadra.html', 'about:srcdoc', '', 'x']) expect(s.paginaDiQuadra(u, R)).toBe(false)
  })
  it('non un riquadro dentro la pagina, anche con lo stesso indirizzo', () => {
    expect(s.ascolta({ url: qui, parent: null }, R)).toBe(true)
    expect(s.ascolta({ url: qui, parent: {} }, R)).toBe(false)
    expect(s.ascolta(null, R)).toBe(false)
  })
})
describe('la finestra non va altrove', () => {
  it('fuori si aprono solo indirizzi http(s) veri', () => {
    expect(s.esterno('https://www.normattiva.it/')).toBe(true)
    for (const u of ['file:///etc/passwd', 'javascript:alert(1)', 'smb://nas/x', 'https://a:b@esempio.it/', 'data:text/html,x', '']) expect(s.esterno(u)).toBe(false)
  })
  it('la pagina resta se stessa, i riquadri sono i tool e le anteprime', () => {
    expect(s.puoAndare(qui, true, R)).toBe(true)
    expect(s.puoAndare('blob:file:///x', false, R)).toBe(true)
    expect(s.puoAndare('about:srcdoc', false, R)).toBe(true)
    for (const u of ['blob:file:///x', 'https://esempio.it', 'file:///tmp/a.html', 'about:srcdoc']) expect(s.puoAndare(u, true, R)).toBe(false)
    for (const u of ['https://esempio.it', 'file:///tmp/a.html', 'data:text/html,x', qui]) expect(s.puoAndare(u, false, R)).toBe(false)
  })
  it('niente rete, e solo i permessi che servono', () => {
    expect(s.senzaRete('file:///x')).toBe(true); expect(s.senzaRete('blob:file:///x')).toBe(true)
    expect(s.senzaRete('http://127.0.0.1/')).toBe(false); expect(s.senzaRete('WSS://x')).toBe(false)
    expect(s.permesso('clipboard-read')).toBe(true); expect(s.permesso('media')).toBe(false); expect(s.permesso('geolocation')).toBe(false)
  })
})
describe('com\'è montato', () => {
  const leggi = (f: string): string => readFileSync(join(ROOT, f), 'utf8')
  it('sandbox accesa, e il preload non chiede file né percorsi a Node', () => {
    expect(leggi('main.js')).not.toMatch(/sandbox:\s*false/)
    expect([...leggi('preload.js').matchAll(/require\('([^']+)'\)/g)].map((m) => m[1])).toEqual(['electron'])
  })
  it('ogni comando passa dal controllo di chi lo manda', () => {
    expect(leggi('main.js').match(/ipcMain\.handle\(/g)).toHaveLength(1)
    expect(leggi('main.js').match(/ipcMain\.on\(/g)).toHaveLength(1)
  })
  it('nessuna pagina può eseguire testo come codice', () => {
    for (const f of ['src/hub/index.html', 'src/tools/lavoro/index.html', 'src/tools/amministrazione/index.html']) {
      expect(leggi(f)).not.toContain("'unsafe-eval'")
      expect(leggi(f)).toContain("'wasm-unsafe-eval'")
    }
  })
})
