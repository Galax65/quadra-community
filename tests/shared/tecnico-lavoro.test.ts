/** Chi firma ogni lavoro, e la carta intestata di ognuno (studio/tecnico-lavoro.ts, carta-intestata.ts). */
import { describe, expect, it } from 'vitest'
import { impostaDati, nuovoLavoro, type Lavoro } from '../../src/shared/lavoro'
import { cartaPer, eCarta, nomeCartaDi } from '../../src/shared/studio/carta-intestata'
import { statoProfilo } from '../../src/shared/studio/profilo'
import type { Tecnico } from '../../src/shared/studio/tecnici'
import { chiFirma, scegliTecnico } from '../../src/shared/studio/tecnico-lavoro'
import { paginaTecnico } from '../../src/tools/lavoro/dati-pagina'

const T: Tecnico = { id: 't1', profilo: { titolo: 'arch.', nome: 'Tizio Prova', pec: 'tizio@pec.prova.it', codiceFiscale: 'TZIPRV' } }
const C: Tecnico = { id: 't2', profilo: { titolo: 'arch.', nome: 'Caio Esempio', pec: 'caio@pec.prova.it', codiceFiscale: 'CAIESM', iscrizione: '22' } }
const con = (t: Tecnico | null, l: Lavoro = nuovoLavoro(), prima = T.profilo): Lavoro => scegliTecnico(l, t, prima, T.profilo, true)

describe('chi firma il lavoro', () => {
  it('senza scelta è il tecnico del computer; scelto, è lui su qualunque computer', () => {
    expect(chiFirma(nuovoLavoro(), [T, C], T.profilo)).toMatchObject({ scelto: false, profilo: T.profilo })
    const l = JSON.parse(JSON.stringify(con(C))) as Lavoro
    expect(chiFirma(l, [T, C], T.profilo).profilo).toEqual(C.profilo)
    expect(chiFirma(l, [C], {}).profilo).toEqual(C.profilo)
  })
  it('nel file entra solo il nome', () => {
    expect(con(C).tecnico).toEqual({ id: 't2', titolo: 'arch.', nome: 'Caio Esempio' })
    expect(JSON.stringify(con(C))).not.toMatch(/CAIESM|caio@pec/)
  })
  it('se la scheda non c\'è resta il nome, mai i dati di un altro', () => {
    const f = chiFirma(con(C), [T], T.profilo)
    expect(f).toEqual({ profilo: { titolo: 'arch.', nome: 'Caio Esempio' }, scelto: true, manca: true })
  })
  it('una scheda rifatta altrove si riconosce dal nome', () => expect(chiFirma(con(C), [{ ...C, id: 'zz' }], {}).profilo.pec).toBe('caio@pec.prova.it'))
  it('un richiamo rovinato nel file vale come nessuna scelta', () => expect(chiFirma({ tecnico: {} as never }, [C], T.profilo).scelto).toBe(false))
  it('all\'assistente IA solo quali campi ci sono', () => expect(JSON.stringify(statoProfilo(chiFirma(con(C), [C], T.profilo).profilo, 'arch. Caio Esempio'))).not.toMatch(/CAIESM|pec\.prova|Caio/))
})

describe('il progettista segue la scelta', () => {
  it('se è vuoto o era quello di prima', () => {
    expect(con(C).dati.progettista).toBe('arch. Caio Esempio')
    expect(con(null, con(C), C.profilo).dati.progettista).toBe('arch. Tizio Prova')
    expect(con(null, con(C), C.profilo).tecnico).toBeUndefined()
  })
  it('un altro nome non si tocca', () => expect(con(C, impostaDati(nuovoLavoro(), { progettista: 'ing. Sempronio' })).dati.progettista).toBe('ing. Sempronio'))
  it('vuoto resta vuoto se il progetto non è nell\'incarico', () => expect(scegliTecnico(nuovoLavoro(), C, T.profilo, T.profilo, false).dati.progettista).toBeFalsy())
})

describe('la carta di ognuno', () => {
  const studio = 'Carta intestata.docx', sua = 'Carta intestata - Caio Esempio.docx'
  it('la sua se c\'è, se no quella dello studio, se no nessuna', () => {
    expect(cartaPer([studio, sua], C.profilo)).toEqual({ nome: sua, sua: true })
    expect(cartaPer([studio, sua], T.profilo)).toEqual({ nome: studio, sua: false })
    expect(cartaPer([sua], T.profilo)).toBeNull()
    expect(cartaPer([studio, sua], {})).toEqual({ nome: studio, sua: false })
  })
  it('riconosce titolo, maiuscole e accenti scomposti (i nomi dei file del Mac)', () => {
    expect(cartaPer(['carta intestata - ARCH. caio esempio.docx'], C.profilo)?.sua).toBe(true)
    expect(cartaPer(['Carta intestata - Niccolò Prova.docx'.normalize('NFD')], { nome: 'Niccolò Prova' })?.sua).toBe(true)
    expect(cartaPer([studio, 'Carta intestata - Caio Esempio Junior.docx'], C.profilo)?.sua).toBe(false)
  })
  it('il nome del file proposto è quello che poi si riconosce', () => {
    const p = { nome: 'D\'Anna / Prova: Caio' }
    expect(nomeCartaDi(p)).not.toMatch(/[/:]/); expect(cartaPer([nomeCartaDi(p)], p)?.sua).toBe(true); expect(eCarta(nomeCartaDi(p))).toBe(true)
    expect(nomeCartaDi({})).toBe('')
  })
})

describe('la pagina «Tecnico»', () => {
  const vista = (l: Lavoro, tt: Tecnico[]) => paginaTecnico(l, { firma: chiFirma(l, tt, T.profilo), mio: T.profilo, mia: tt.find((t) => t.id === 't1'), tecnici: tt })
  it('mostra la scheda di chi firma, e quella del computer se è un altro', () => {
    const h = vista(con(C), [T, C])
    expect(h).toContain('lvTecnicoScheda(&#39;pec&#39;'); expect(h).toContain('caio@pec.prova.it'); expect(h).toContain('Chi lavora su questo computer'); expect(h).toContain('data-k="mio:pec"')
    expect(vista(nuovoLavoro(), [T, C])).not.toContain('Chi lavora su questo computer</h3>')
  })
  it('dice quando la scheda manca, senza campi da compilare al suo posto', () => { const h = vista(con(C), [T]); expect(h).toContain('scheda non trovata'); expect(h).not.toContain('lvTecnicoScheda') })
  it('avvisa se il progettista è un altro', () => expect(vista(impostaDati(con(C), { progettista: 'ing. Sempronio' }), [C])).toContain('ing. Sempronio'))
})
