/** I lavori dello studio: schede, ricerca, voci usate insieme, misure già fatte; e la lettura dei file. */
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cercaNeiLavori, misureUsate, quandoPrezzo, schedaLavoro, usateInsieme, type SchedaLavoro } from '../../src/shared/aiuto/lavori-studio'
import { aggiungiArticolo, aggiungiVoce, modificaVoce, nuovaAnalisi, nuovoComputo, nuovoLavoro, registraPrezzario, type Lavoro } from '../../src/shared/lavoro'

const P = { id: 'arc:fantasia-2024.xlsx', nome: 'Fantasia', regione: 'Fantasia', anno: '2024' }
function lavoro(voci: [codice: string, descrizione: string, cat?: string][]): { l: Lavoro; rev: string } {
  const c = nuovoComputo(registraPrezzario(nuovoLavoro({ oggetto: 'Prova' }), P), { fase: 'esecutivo', data: '10/03/2025' })
  let l = c.lavoro
  for (const [codice, descrizione, categoria] of voci) {
    const a = aggiungiArticolo(l, c.id, { codice, descrizione, um: 'm²', prezzo: 10, origine: 'prezzario', prezzario: P.id })
    const v = aggiungiVoce(a.lavoro, c.id, { articolo: a.id, categoria })
    l = modificaVoce(v.lavoro, c.id, v.id, { misure: [{ descrizione: 'bagno', l1: 2, l2: 3, quantita: 6 }] })
  }
  return { l, rev: c.id }
}
const scheda = (nome: string, ...v: [string, string, string?][]): SchedaLavoro => schedaLavoro(lavoro(v).l, `/x/${nome}.quadra`, nome)!

describe('la scheda di un lavoro', () => {
  it('porta gli articoli con prezzario, anno, data e misure', () => {
    const s = scheda('Scuola', ['P.01', 'Massetto', 'Finiture'])
    expect(s).toMatchObject({ nome: 'Scuola', data: '10/03/2025' })
    expect(s.articoli[0]).toMatchObject({ codice: 'P.01', prezzo: 10, prezzario: 'Fantasia', anno: '2024' })
    expect(s.articoli[0]!.misure).toHaveLength(1)
    expect(quandoPrezzo(s.articoli[0]!, s)).toBe('Fantasia 2024')
  })
  it('un prezzo senza prezzario dice la data del lavoro, e non un anno', () => {
    expect(quandoPrezzo({ origine: 'manuale' }, { data: '10/03/2025' })).toBe('scritto a mano, 10/03/2025')
  })
  it('un lavoro vuoto non ha scheda; un «vedi voce» non si porta altrove', () => {
    expect(schedaLavoro(nuovoLavoro(), '/x', 'x')).toBeNull()
    const { l, rev } = lavoro([['A', 'Uno'], ['B', 'Due']]), r = l.revisioni[0]!
    const x = modificaVoce(l, rev, r.voci[1]!.id, { misure: [{ vediVoce: r.voci[0]!.id, l1: 6, quantita: 6 }] })
    expect(schedaLavoro(x, '/x', 'x')!.articoli[1]!.misure).toBeUndefined()
  })
})

describe('mentre si scrive una voce', () => {
  const schede = [
    scheda('Uno', ['P.01', 'Massetto', 'Finiture'], ['P.02', 'Pavimento in gres', 'Finiture'], ['S.01', 'Scavo', 'Scavi']),
    scheda('Due', ['P.01', 'Massetto', 'Finiture'], ['P.02', 'Pavimento in gres', 'Finiture'], ['P.03', 'Battiscopa', 'Finiture']),
    scheda('Tre', ['Z.01', 'Tinteggiatura', 'Finiture']),
  ]
  it('le voci della stessa categoria, dalla più frequente', () => {
    const r = usateInsieme(schede, { codice: 'P.01', descrizione: 'Massetto' }, [])
    expect(r.conQuesta).toBe(2)
    expect(r.voci.map((x) => [x.articolo.codice, x.lavori])).toEqual([['P.02', 2], ['P.03', 1]])
  })
  it('quelle che ci sono già non si ripetono; una voce mai usata non dà niente', () => {
    expect(usateInsieme(schede, { codice: 'P.01', descrizione: 'Massetto' }, [{ codice: 'P.02', descrizione: 'Altro titolo' }]).voci.map((x) => x.articolo.codice)).toEqual(['P.03'])
    expect(usateInsieme(schede, { codice: 'Q.9', descrizione: 'Mai vista' }, [])).toEqual({ conQuesta: 0, voci: [] })
  })
  it('le misure: prima il lavoro di adesso, poi gli altri; mai con un\'altra unità', () => {
    const { l } = lavoro([['P.01', 'Massetto'], ['P.01', 'Massetto']]), r = l.revisioni[0]!
    const m = misureUsate(schede, { codice: 'P.01', descrizione: 'Massetto', um: 'm²' }, { r, tranne: r.voci[1]!.id })
    expect(m.map((x) => x.da)).toEqual(['qui, voce 1', 'Uno, 10/03/2025', 'Due, 10/03/2025'])
    expect(misureUsate(schede, { codice: 'P.01', descrizione: 'Massetto', um: 'm³' }, null)).toEqual([])
  })
})

describe('cercare nei lavori', () => {
  it('trova voci e analisi, e dice da quale lavoro', () => {
    const { l } = lavoro([['P.01', 'Massetto alleggerito']])
    const s = schedaLavoro(nuovaAnalisi(l, { descrizioneBreve: 'Massetto radiante', um: 'm²' }).lavoro, '/x/Q.quadra', 'Q')!
    const t = cercaNeiLavori([s], 'massetto')
    expect(t.map((x) => x.tipo).sort()).toEqual(['analisi', 'voce'])
    expect(t[0]!.da.nome).toBe('Q')
    expect(cercaNeiLavori([s], ' ')).toEqual([])
  })
})

describe('lavori-studio.js: si leggono solo i lavori dello studio', () => {
  const ls = createRequire(import.meta.url)('../../lavori-studio.js') as {
    elenco: (d: object) => Promise<{ percorso: string; nome: string }[]>; leggi: (d: object, p: string) => Promise<{ content?: string; error?: string }>
  }
  let dir = ''
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quadra-lavori-'))
    for (const d of ['A', 'storico', 'A/B']) fs.mkdirSync(path.join(dir, d), { recursive: true })
    for (const f of ['Uno.quadra', 'A/Due.quadra', 'A/B/Tre.quadra', 'storico/Copia.quadra', '.Uno.quadra.blocco', 'nota.txt']) fs.writeFileSync(path.join(dir, f), '{}')
  })
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))
  const dove = (): object => ({ file: [path.join(dir, 'Uno.quadra')], cartelle: [dir], escluse: [path.join(dir, 'storico')] })
  it('i recenti e la cartella, un livello sotto; niente copie dello storico né doppioni', async () => {
    expect((await ls.elenco(dove())).map((x) => x.nome).sort()).toEqual(['Due', 'Uno'])
  })
  it('legge un file dell\'elenco, e nessun altro', async () => {
    expect(await ls.leggi(dove(), path.join(dir, 'A/Due.quadra'))).toEqual({ content: '{}' })
    for (const p of ['nota.txt', 'storico/Copia.quadra', 'A/B/Tre.quadra']) expect((await ls.leggi(dove(), path.join(dir, p))).error).toBeTruthy()
  })
  it('una cartella che non c\'è più non ferma le altre', async () => {
    expect((await ls.elenco({ file: [], cartelle: ['/non/esiste', dir], escluse: [] })).length).toBe(3)
  })
})
