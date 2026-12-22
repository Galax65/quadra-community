/**
 * L'AMBITO NORMATIVO del lavoro privato (normativa.ts): FVG (L.R. 19/2009, il predefinito,
 * così i lavori di prima restano come erano), Veneto (D.P.R. 380/2001 con le leggi regionali) o
 * nazionale (D.P.R. 380/2001); Trento e Bolzano si vedono ma non si scelgono ancora. Dati di fantasia.
 */
import { describe, expect, it } from 'vitest'
import {
  AMBITI_NORMATIVI, aggiungiPratica, ambitoAttivo, ambitoDi, campoLavoro, controllaLavoro, descrittoreTitolo, impostaCampo,
  impostaContabilita, leggeEdilizia, nomePratica, nuovoLavoro, praticheDi, titoliPer, valoreValido, type Lavoro,
} from '../../src/shared/lavoro'
import { normativaDelLavoro } from '../../scripts/mcp/lettura'

const privato = (ambito?: string): Lavoro =>
  impostaContabilita(nuovoLavoro({ oggetto: 'Casa di Fantasia', committente: 'Mario Prova' }), { privato: true, ...(ambito ? { ambitoNormativo: ambito as 'fvg' } : {}) })

describe('l\'ambito normativo', () => {
  it('assente vale FVG; uno in arrivo vale come nazionale; FVG, nazionale e Veneto si scelgono', () => {
    expect(ambitoDi(privato())).toBe('fvg')
    expect(ambitoDi(privato('nazionale'))).toBe('nazionale')
    expect(ambitoDi(privato('veneto'))).toBe('veneto')
    expect(ambitoDi(privato('trento'))).toBe('nazionale')
    expect(AMBITI_NORMATIVI.filter((a) => a.stato === 'attivo').map((a) => a.id)).toEqual(['fvg', 'nazionale', 'veneto'])
    expect(AMBITI_NORMATIVI.filter((a) => a.stato === 'in-arrivo').map((a) => a.id)).toEqual(['trento', 'bolzano'])
    expect(ambitoAttivo('trento')).toBe(false)
    expect(leggeEdilizia(privato())).toBe('L.R. FVG 19/2009')
    expect(leggeEdilizia(privato('nazionale'))).toBe('D.P.R. 380/2001')
  })

  it('gli stessi titoli cambiano nome e articoli; l\'autotutela è solo del FVG', () => {
    expect(descrittoreTitolo('libera-asseverata', 'fvg').norma).toBe('L.R. FVG 19/2009 art. 16 bis')
    expect(descrittoreTitolo('libera-asseverata', 'nazionale')).toMatchObject({ breve: 'CILA', norma: 'D.P.R. 380/2001 art. 6 bis' })
    expect(descrittoreTitolo('pdc-sanatoria', 'nazionale').norma).toContain('art. 36')
    expect(descrittoreTitolo('scia-sanatoria', 'nazionale').norma).toContain('art. 36 bis')
    expect(titoliPer('fvg').some((t) => t.id === 'autotutela')).toBe(true)
    expect(titoliPer('nazionale').some((t) => t.id === 'autotutela')).toBe(false)
    // il nome della pratica segue l'ambito
    const r = aggiungiPratica(privato('nazionale'), 'libera-asseverata')
    expect(nomePratica(r.lavoro, praticheDi(r.lavoro)[0]!)).toBe('CILA')
    // la norma della fase di quella pratica in Documenti: tests/documenti/normativa-documenti.test.ts
  })

  it('nel Veneto i titoli del Testo unico, con le leggi regionali; mai l\'art. 93 bis dichiarato illegittimo', () => {
    expect(titoliPer('veneto').map((t) => t.id)).toEqual(titoliPer('nazionale').map((t) => t.id))
    expect(descrittoreTitolo('libera-asseverata', 'veneto')).toMatchObject({ breve: 'CILA', norma: 'D.P.R. 380/2001 art. 6 bis' })
    expect(descrittoreTitolo('scia-alternativa', 'veneto').norma).toContain('L.R. Veneto 19/2021 art. 2')
    expect(descrittoreTitolo('scia-sanatoria', 'veneto').norma).toContain('L.R. Veneto 61/1985 art. 92')
    expect(JSON.stringify(titoliPer('veneto'))).not.toMatch(/93 bis|FVG/)
    expect(JSON.stringify(titoliPer('nazionale'))).not.toMatch(/Veneto/)
  })

  it('è un campo del lavoro privato che l\'assistente può proporre, fra le scelte attive', () => {
    const c = campoLavoro('contabilita.ambitoNormativo')!
    expect(c).toMatchObject({ tipo: 'scelta', solo: 'privato' })
    expect(valoreValido(c, 'nazionale')).toBe('nazionale')
    expect(() => valoreValido(c, 'trento')).toThrow(/si sceglie fra fvg, nazionale, veneto/)
    expect(ambitoDi(impostaCampo(privato(), 'contabilita.ambitoNormativo', 'nazionale'))).toBe('nazionale')
  })

  it('il controllo segnala un titolo che la normativa scelta non ha', () => {
    let l = aggiungiPratica(privato(), 'autotutela').lavoro
    expect(controllaLavoro(l).some((c) => c.campo === 'contabilita.ambitoNormativo')).toBe(false)
    l = impostaContabilita(l, { ambitoNormativo: 'nazionale' })
    const c = controllaLavoro(l).find((x) => x.campo === 'contabilita.ambitoNormativo')
    expect(c).toMatchObject({ livello: 'errore' })
    expect(c?.testo).toMatch(/solo nel Codice regionale del FVG/)
  })

  it('l\'assistente legge la normativa: pubblica col Codice, privata con ambito, titoli e pratiche', () => {
    expect(normativaDelLavoro(nuovoLavoro())).toMatchObject({ opera: 'pubblica' })
    const l = aggiungiPratica(privato('nazionale'), 'scia').lavoro
    const n = normativaDelLavoro(l) as { ambito: string; pratiche: { norma: string }[]; ambitiInArrivo: string[] }
    expect(n.ambito).toBe('nazionale')
    expect(n.pratiche[0]!.norma).toContain('D.P.R. 380/2001 art')
    expect(n.ambitiInArrivo).toContain('Provincia autonoma di Bolzano')
  })
})

