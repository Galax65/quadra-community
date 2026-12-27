/** La rubrica di committenti e imprese (shared/studio/rubrica.ts). */
import { describe, expect, it } from 'vitest'
import { datiContabilita, impostaContabilita, impostaDati, nuovoLavoro, type Lavoro } from '../../src/shared/lavoro'
import { allinea, type Base } from '../../src/shared/memoria-studio/allinea'
import type { ParteMemoria } from '../../src/shared/memoria-studio'
import { cambiCopiando, cercaContatti, confronta, conContattoDelLavoro, copiaNelLavoro, normalizzaRubrica, type Contatto } from '../../src/shared/studio/rubrica'

const A: Contatto = { id: 'a', genere: 'ente', nome: 'Comune di Prova', indirizzo: 'Piazza Uno 1', cf: '00000000001', pec: 'a@pec.prova.it' }
const B: Contatto = { id: 'b', genere: 'ente', nome: 'Comune di Esempio', indirizzo: 'Via Due 2' }
const I: Contatto = { id: 'i', genere: 'impresa', nome: 'Edile Finta S.r.l.', cf: '00000000002', rappresentante: 'Mario Finto', inps: '123' }
const pubblico = (d = {}): Lavoro => impostaDati(nuovoLavoro(), d)
const privato = (d = {}): Lavoro => impostaContabilita(pubblico(d), { privato: true })

describe('la rubrica dello studio', () => {
  it('copia i valori; quello che la scheda non ha si svuota, non resta quello di un altro', () => {
    const l = copiaNelLavoro(pubblico({ oggetto: 'Piazza' }), 'committente', A)
    expect(l.dati).toMatchObject({ oggetto: 'Piazza', committente: 'Comune di Prova', indirizzoCommittente: 'Piazza Uno 1' }); expect(datiContabilita(l).committenteCF).toBe('00000000001')
    const m = copiaNelLavoro(l, 'committente', B); expect(datiContabilita(m).committenteCF).toBeUndefined(); expect(datiContabilita(m).pecCommittente).toBeUndefined()
    expect(cambiCopiando(l, 'committente', B).find((x) => x.etichetta === 'PEC')).toEqual({ etichetta: 'PEC', prima: 'a@pec.prova.it', dopo: '' })
  })
  it('correggere la rubrica non cambia il lavoro', () => { const l = copiaNelLavoro(pubblico(), 'committente', A), t = JSON.stringify(l); conContattoDelLavoro([{ ...A, pec: 'nuova@pec' }], l, 'committente', 'x'); expect(JSON.stringify(l)).toBe(t) })
  it('nel privato non scrive i campi che lì non ci sono', () => { const l = copiaNelLavoro(privato(), 'impresa', I); expect(datiContabilita(l)).toMatchObject({ rappresentante: 'Mario Finto', impresaCF: '00000000002' }); expect(datiContabilita(l).inps).toBeUndefined() })
  it('dice se il nome è nuovo, uguale o diverso', () => {
    expect(confronta(pubblico(), 'committente', [A])).toMatchObject({ nome: '', contatto: null })
    expect(confronta(pubblico({ committente: 'Altro' }), 'committente', [A]).contatto).toBeNull()
    const l = copiaNelLavoro(pubblico(), 'committente', A); expect(confronta(l, 'committente', [B, A])).toMatchObject({ contatto: { id: 'a' }, nuovi: [], mancano: [] })
    expect(confronta(impostaContabilita(l, { pecCommittente: undefined, committenteCF: '9' }), 'committente', [A])).toMatchObject({ nuovi: ['Codice fiscale'], mancano: ['PEC'] })
    expect(confronta(pubblico({ impresa: 'Comune di Prova' }), 'impresa', [A]).contatto).toBeNull()
  })
  it('due omonimi: quello che somiglia di più', () => { const o = { ...A, id: 'o', cf: '7' }; expect(confronta(copiaNelLavoro(pubblico(), 'committente', A), 'committente', [o, A]).contatto!.id).toBe('a') })
  it('mettere in rubrica: nuovo, o la sua scheda senza perdere quello che il lavoro non ha', () => {
    expect(conContattoDelLavoro([], privato({ committente: 'Anna Finta' }), 'committente', 'n')).toEqual([{ id: 'n', genere: 'committente', nome: 'Anna Finta' }])
    expect(conContattoDelLavoro([A], pubblico({ committente: 'COMUNE DI PROVA', indirizzoCommittente: 'Nuova 3' }), 'committente', 'n')).toEqual([{ ...A, nome: 'COMUNE DI PROVA', indirizzo: 'Nuova 3' }])
    expect(conContattoDelLavoro([A], pubblico(), 'committente', 'n')).toEqual([A])
  })
  it('una memoria rovinata non rompe niente; si cerca in tutta la scheda', () => {
    expect(normalizzaRubrica([null, { id: 'z' }, { id: 'a', genere: 'ente', nome: ' ' }, A, A, { ...B, altro: 1 }])).toEqual([A, B]); expect(normalizzaRubrica('x')).toEqual([])
    expect(cercaContatti([A, B, I], 'finto edile').map((c) => c.id)).toEqual(['i']); expect(cercaContatti([I, A, B], '', 'committente').map((c) => c.id)).toEqual(['b', 'a'])
  })
  it('cambiata da due computer insieme: si riunisce, e la versione persa va da parte', () => {
    const p: ParteMemoria = { id: 'rubrica', nome: '', cosa: '', chiave: 'quadra:rubrica', fusione: 'lista-unica', tool: 'Amministrazione' }
    const base: Base = allinea(p, [A, B], undefined, null).base
    const r = allinea(p, [{ ...A, pec: 'mia' }, B, I], [{ ...A, pec: 'sua' }], base)
    expect(r.valore).toEqual([{ ...A, pec: 'sua' }, I]); expect(r.daParte).toMatchObject([{ chiave: 'a', mio: { pec: 'mia' } }])
  })
})
