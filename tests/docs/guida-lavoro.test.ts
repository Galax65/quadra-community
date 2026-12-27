/**
 * LA GUIDA DI LAVORO NON MENTE: ogni comando che la guida cita fra «…» con il suo
 * simbolo (＋ ⇩ ✓ ⎙ ≡ …) deve esistere davvero nell'interfaccia. Se un pulsante
 * cambia nome, questo test lo dice prima che la guida resti indietro.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { LAVORO_GUIDE } from '../../src/shared/guida/lavoro'
import { CON_DOCUMENTI } from '../edizione'

const radice = resolve(__dirname, '../..')
const leggiCartella = (dir: string): string => readdirSync(resolve(radice, dir)).filter((f) => /\.(ts|js|html)$/.test(f)).map((f) => readFileSync(resolve(radice, dir, f), 'utf8')).join('\n')
const interfaccia = [leggiCartella('src/tools/lavoro'), leggiCartella('src/hub/ui'), leggiCartella('src/shared/ui'), leggiCartella('src/shared/corrispettivi'), readFileSync(resolve(radice, 'src/hub/index.html'), 'utf8')].join('\n')
const testoGuida = LAVORO_GUIDE.chapters.map((c) => c.bodyHtml).join('\n').replace(/<[^>]+>/g, '')

describe('la guida di Lavoro', () => {
  it('ha una data di revisione e tutti i passaggi del flusso', () => {
    expect(LAVORO_GUIDE.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    // il capitolo «Gli atti sono in Documenti» c'è solo nell'edizione completa
    for (const id of ['pubblico-privato', 'dati', 'computo', 'contratto', 'sal', 'perizia', 'chiusura', ...(CON_DOCUMENTI ? ['documenti'] : []), 'cantiere', 'stampe', 'salvare']) {
      expect(LAVORO_GUIDE.chapters.map((c) => c.id)).toContain(id)
    }
  })
  it('ogni comando citato esiste nell\'interfaccia, con lo stesso nome', () => {
    const comandi = [...testoGuida.matchAll(/«([＋⇩⇄✓⚑⎙≡☰⌸％⟳⭳✎€%→↺▾▸★≣W][^»]{1,60})»/g)].map((m) => m[1].replace(/…$/, ''))
    expect(comandi.length).toBeGreaterThan(30)
    const mancanti = comandi.filter((c) => !interfaccia.includes(c))
    expect(mancanti).toEqual([])
  })
  it('si apre dal «?» di Lavoro, con F1 in Lavoro e nel manuale completo dell\'hub', () => {
    expect(readFileSync(resolve(radice, 'src/tools/lavoro/comandi-stampe.ts'), 'utf8')).toContain("toggleGuide('lavoro')")
    expect(readFileSync(resolve(radice, 'src/tools/lavoro/main.ts'), 'utf8')).toContain("bindGuideShortcut('lavoro')")
    expect(readFileSync(resolve(radice, 'src/hub/main.js'), 'utf8')).toContain('registerGuide(LAVORO_GUIDE)')
  })
})
