/**
 * I CARATTERI DELLA CARTA CHE IL SISTEMA HA MA CHROMIUM NON VEDE (caratteri.js,
 * nel guscio desktop): si trovano per famiglia, una raccolta .ttc si divide nei
 * suoi font, e la pagina da stampare li incorpora e li carica.
 * I font qui sono finti: solo le tabelle «name» e «OS/2» che servono.
 */
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const require = createRequire(import.meta.url)
const caratteri = require('../../caratteri.js') as {
  fontDelFile(b: Buffer): Buffer[]
  descrivi(b: Buffer): { famiglia: string; peso: number; corsivo: boolean }
  famiglieUsate(html: string): string[]
  conCaratteri(html: string, testa?: string, piede?: string, cartelle?: string[]): { html: string; stile: string }
}

function tabellaName(famiglia: string): Buffer {
  const s = Buffer.from(famiglia, 'utf16le').swap16()
  const b = Buffer.alloc(6 + 12 + s.length)
  b.writeUInt16BE(0, 0); b.writeUInt16BE(1, 2); b.writeUInt16BE(18, 4)
  b.writeUInt16BE(3, 6); b.writeUInt16BE(1, 8); b.writeUInt16BE(0x409, 10); b.writeUInt16BE(1, 12); b.writeUInt16BE(s.length, 14); b.writeUInt16BE(0, 16)
  s.copy(b, 18)
  return b
}
function tabellaOs2(peso: number, corsivo: boolean): Buffer {
  const b = Buffer.alloc(78)
  b.writeUInt16BE(peso, 4); b.writeUInt16BE(corsivo ? 1 : 0, 62)
  return b
}
/** Un sfnt con le sue tabelle, a partire da `base` (per metterlo in una raccolta). */
function sfnt(tabelle: [string, Buffer][], base = 0): Buffer {
  const testa = 12 + tabelle.length * 16
  const corpo: Buffer[] = []
  const h = Buffer.alloc(testa)
  h.writeUInt32BE(0x00010000, 0); h.writeUInt16BE(tabelle.length, 4)
  let at = base + testa
  tabelle.forEach(([tag, t], i) => {
    const r = 12 + i * 16
    h.write(tag, r, 'latin1'); h.writeUInt32BE(at, r + 8); h.writeUInt32BE(t.length, r + 12)
    const p = Buffer.alloc((t.length + 3) & ~3); t.copy(p)
    corpo.push(p); at += p.length
  })
  return Buffer.concat([h, ...corpo])
}
const font = (fam: string, peso: number, corsivo = false, base = 0): Buffer => sfnt([['OS/2', tabellaOs2(peso, corsivo)], ['name', tabellaName(fam)]], base)
function raccolta(...f: [string, number, boolean][]): Buffer {
  const testa = 12 + f.length * 4
  const h = Buffer.alloc(testa)
  h.write('ttcf', 0, 'latin1'); h.writeUInt32BE(0x00010000, 4); h.writeUInt32BE(f.length, 8)
  const parti: Buffer[] = []
  let at = testa
  f.forEach(([fam, peso, cors], i) => {
    h.writeUInt32BE(at, 12 + i * 4)
    const p = font(fam, peso, cors, at)
    parti.push(p); at += p.length
  })
  return Buffer.concat([h, ...parti])
}

describe('i font di un file', () => {
  it('un .ttc si divide nei suoi font, ognuno con famiglia, peso e corsivo', () => {
    const fonts = caratteri.fontDelFile(raccolta(['Gotica Prova', 400, false], ['Gotica Prova', 600, false], ['Gotica Prova', 400, true]))
    expect(fonts.map(caratteri.descrivi)).toEqual([
      { famiglia: 'Gotica Prova', peso: 400, corsivo: false },
      { famiglia: 'Gotica Prova', peso: 600, corsivo: false },
      { famiglia: 'Gotica Prova', peso: 400, corsivo: true },
    ])
    expect(caratteri.fontDelFile(font('Sola', 400)).map(caratteri.descrivi)).toEqual([{ famiglia: 'Sola', peso: 400, corsivo: false }])
  })

  it('le famiglie chieste dall\'HTML, coi nomi fra apici o no', () => {
    expect(caratteri.famiglieUsate(`<span style="font-family:'Gotica Prova',Arial">a</span><p style='font-family: Verdana; color:red'>b</p>`))
      .toEqual(['Gotica Prova', 'Verdana'])
  })
})

describe('la pagina da stampare', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quadra-caratteri-'))
  fs.writeFileSync(path.join(dir, 'GoticaProva.ttc'), raccolta(['Gotica Prova', 400, false], ['Gotica Prova', 600, false]))

  it('incorpora i caratteri nascosti che intestazione e piè usano, e li carica nella pagina', () => {
    const r = caratteri.conCaratteri('<html><head></head><body><p>testo</p></body></html>', `<span style="font-family:'Gotica Prova',Arial">Studio</span>`, '', [dir])
    expect(r.stile.match(/@font-face/g)).toHaveLength(2)
    expect(r.stile).toContain("font-family:'Gotica Prova';font-weight:600")
    expect(r.html).toMatch(/<body><style>@font-face.*<div aria-hidden="true"[^>]*>.*font-weight:600.*<\/div><p>testo/)
  })

  it('niente da incorporare se i caratteri sono quelli del sistema', () => {
    const html = '<p>testo</p>'
    expect(caratteri.conCaratteri(html, `<span style="font-family:Arial">x</span>`, '', [dir])).toEqual({ html, stile: '' })
    expect(caratteri.conCaratteri(html, `<span style="font-family:'Gotica Prova'">x</span>`, '', [path.join(dir, 'non-c-e')])).toEqual({ html, stile: '' })
  })
})
