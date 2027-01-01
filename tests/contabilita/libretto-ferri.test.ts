/** Il libretto dei ferri: lo stesso totale del libretto delle misure, diametro per diametro. Dati di fantasia. */
import { writeFileSync } from 'node:fs'
import * as lib from 'pdf-lib'
import { expect, it } from 'vitest'
import { calcolaRigaMisurazione, type MisurazioneRiga } from '../../src/shared/compositore/misurazioni'
import { librettoFerriPdf, righeLibretto, righeLibrettoFerri, type Appalto, type Partita, type Sal } from '../../src/tools/contabilita/engine'

const m = (x: Partial<MisurazioneRiga>): MisurazioneRiga => ({ ...x, quantita: calcolaRigaMisurazione(x) })
const P: Partita[] = [
  { id: 'a', modalita: 'misura', codice: 'S.01', descrizione: 'Acciaio B450C in barre', um: 'kg', prezzoUnitario: 2, ferro: true },
  { id: 'b', modalita: 'misura', codice: 'S.02', descrizione: 'Acciaio B450C per fondazioni', um: 'kg', prezzoUnitario: 2, ferro: true },
  { id: 'c', modalita: 'misura', codice: 'M.01', descrizione: 'Scavo', um: 'm³', prezzoUnitario: 10 },
]
const A: Appalto = { oggetto: 'Passerella di prova', ente: { denominazione: 'Comune di Prova' }, impresa: { denominazione: 'Impresa' }, modalita: 'misura', ribassoPct: 0 }
const S: Sal = { numero: 1, data: '01/12/2026', righe: [
  { partitaId: 'a', misurazioni: [m({ descrizione: 'Travi 1-5' }), m({ descrizione: 'Ø 20 correnti', n: 120, l1: 6, h: 2.466 }), m({ descrizione: 'Ø 8 staffe', n: 960, l1: 3.55, h: 0.395 }), m({ descrizione: 'Pilastri' }), m({ descrizione: 'Ø 20', n: 8, l1: 4, h: 2.466 }), m({ descrizione: 'rete elettrosaldata Ø 8', l1: 5, l2: 2, h: 5.92 }), m({ descrizione: 'a dedurre Ø 20', n: -1, l1: 6, h: 2.466 })] },
  { partitaId: 'b', misurazioni: [], quantitaProgressiva: 250 },
  { partitaId: 'c', misurazioni: [m({ l1: 10, l2: 2, h: 1.255 })] },
] }
const qta = (rr: ReturnType<typeof righeLibretto>, ref: string) => rr.find((r) => r.ref === ref)?.celle.qta

it('ogni voce ha lo stesso SOMMANO del libretto delle misure; le altre voci non ci sono', () => {
  const f = righeLibrettoFerri(P, S), l = righeLibretto(P, S)
  for (const id of ['a', 'b']) expect(qta(f, id)).toBe(qta(l, id))
  expect(qta(f, 'c')).toBeUndefined()
})
it('parziali per gruppo, totali per diametro coi vari, riepilogo di tutte le voci', () => {
  const t = righeLibrettoFerri(P, S).map((r) => [r.celle.desc ?? r.celle.tariffa, r.celle.d, r.celle.svil, r.celle.qta].filter(Boolean).join(' | '))
  expect(t.filter((x) => x.startsWith('Parziale'))).toEqual(['Parziale kg | 3.121,68', 'Parziale kg | 123,31'])
  expect(t.filter((x) => x.startsWith('Totale ferro'))).toEqual([
    'Totale ferro Ø 8 | Ø 8 | 3.408,00 | 1.346,16', 'Totale ferro Ø 20 | Ø 20 | 746,00 | 1.839,63', 'Totale ferro vario (profilati, righe senza diametro o maglia) | vari | 59,20',
    'Totale ferro vario (profilati, righe senza diametro o maglia) | vari | 250,00',
    'Totale ferro Ø 8 | Ø 8 | 3.408,00 | 1.346,16', 'Totale ferro Ø 20 | Ø 20 | 746,00 | 1.839,63', 'Totale ferro vario (profilati, righe senza diametro o maglia) | vari | 309,20',
  ])
  expect(t.at(-1)).toBe('TOTALE kg | 3.494,99')
})
it('il peso ha tre decimali nel libretto delle misure; le altezze restano a due', () => {
  const h = righeLibretto(P, S).map((r) => r.celle.h).filter(Boolean)
  expect(h).toContain('0,395'); expect(h).toContain('1,25')
})
it('il PDF esce; senza voci del ferro dice che cosa fare', async () => {
  const x = await librettoFerriPdf(lib, A, P, S)
  if (process.env.FERRI_PDF) writeFileSync(process.env.FERRI_PDF, x.bytes)
  expect(x.pagine).toBeGreaterThanOrEqual(1)
  await expect(librettoFerriPdf(lib, A, P.map(({ ferro: _f, ...p }) => p), S)).rejects.toThrow(/Voce del ferro/)
})
it('una rete con la maglia ha i m² e un totale suo', () => {
  const s: Sal = { ...S, righe: [{ partitaId: 'a', misurazioni: [m({ descrizione: 'Ø 8', n: 10, l1: 2, h: 0.395 }), m({ descrizione: 'Rete Ø 8 20x20', l1: 100, l2: 12.5, h: 3.95 })] }] }
  const t = righeLibrettoFerri(P, s).map((r) => [r.celle.desc, r.celle.d, r.celle.svil, r.celle.qta].filter(Boolean).join(' | '))
  expect(t).toContain('Totale ferro Ø 8 | Ø 8 | 20,00 | 7,90')
  expect(t).toContain('Totale rete Ø 8 20x20 | Ø 8 | 1.250,00 m² | 4.937,50')
})
