/**
 * LE COPIE DI RECUPERO, UNA PER FINESTRA (recupero.js, nel guscio desktop): con
 * due finestre aperte ognuna scrive la sua copia, e dopo un crash si ritrovano
 * tutte e due. Prima era un file solo: vinceva l'ultima finestra che scriveva.
 */
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const require = createRequire(import.meta.url)
const recupero = require('../../recupero.js') as {
  nomeCopia: (posto: number) => string
  postoDi: (nome: string) => number | null
  postoLibero: (occupati: Iterable<number>) => number
  postiConCopia: (cartella: string) => number[]
  fileCopia: (cartella: string, posto: number) => string
}

describe('recupero.js — una copia per finestra', () => {
  it('il posto 1 tiene il nome di sempre, gli altri il loro numero', () => {
    expect(recupero.nomeCopia(1)).toBe('recupero.quadra')
    expect(recupero.nomeCopia(2)).toBe('recupero-2.quadra')
    expect(recupero.postoDi('recupero.quadra')).toBe(1)
    expect(recupero.postoDi('recupero-3.quadra')).toBe(3)
    expect(recupero.postoDi('recupero-0.quadra')).toBeNull()
    expect(recupero.postoDi('recupero.quadra.tmp')).toBeNull()
    expect(recupero.postoDi('Piazza.quadra')).toBeNull()
  })

  it('una finestra nuova prende il posto più basso libero', () => {
    expect(recupero.postoLibero([])).toBe(1)
    expect(recupero.postoLibero([1])).toBe(2)
    // chiusa la finestra 1 con la 2 ancora aperta: la prossima riprende l'1
    expect(recupero.postoLibero(new Map([[7, 2]]).values())).toBe(1)
    expect(recupero.postoLibero([1, 2, 4])).toBe(3)
  })

  it('al riavvio si trovano le copie di tutte le finestre, e ognuna resta al suo posto', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quadra-recupero-'))
    try {
      expect(recupero.postiConCopia(dir)).toEqual([])
      fs.writeFileSync(recupero.fileCopia(dir, 1), '{"finestra":1}')
      fs.writeFileSync(recupero.fileCopia(dir, 3), '{"finestra":3}')
      fs.writeFileSync(path.join(dir, 'finestra.json'), '{}')
      expect(recupero.postiConCopia(dir)).toEqual([1, 3])
      // il «Salva» della finestra 1 cancella solo la sua
      fs.unlinkSync(recupero.fileCopia(dir, 1))
      expect(recupero.postiConCopia(dir)).toEqual([3])
      expect(fs.readFileSync(recupero.fileCopia(dir, 3), 'utf8')).toBe('{"finestra":3}')
    } finally { fs.rmSync(dir, { recursive: true, force: true }) }
    expect(recupero.postiConCopia(path.join(dir, 'non-c-e'))).toEqual([])
  })
})
