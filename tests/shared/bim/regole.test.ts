/**
 * LE REGOLE DEL MODELLO: la matrice di Dedalo importata, la scelta della
 * regola più precisa, i gruppi di righe da creare. Dati inventati.
 */
import { describe, it, expect } from 'vitest'
import {
  MANCA_CODICE, SUPERFICIE_ELEMENTO, applicaRegole, daCompletare, matriceDaRegole, metodoPerElemento, normalizza, numeroMatrice, punteggio, regoleDaMatrice, statoRegola, vincitrici,
  type RegolaBim,
} from '../../../src/shared/bim/regole'
import type { ElementoBim, ModelloBim } from '../../../src/shared/bim/modello'

const el = (x: Partial<ElementoBim> & Pick<ElementoBim, 'guid' | 'categoria'>): ElementoBim => ({ id: x.guid, tipo: '', nome: '', piano: 'PT', q: {}, strati: [], ...x })
const MODELLO: ModelloBim = {
  fonte: 'archicad', nome: 'prova', letto: '2026-12-21', elementi: [
    el({ guid: 'M1', id: 'M001', categoria: 'muro', tipo: 'Wall', nome: 'MURO - Perimetrale - Cappotto', stato: 'Nuovo', classificazione: ['Muro'],
      q: { facciaEsterna: 30, facciaInterna: 28, volume: 9 },
      strati: [
        { chiave: 'IS - Lana roccia - S100#1', materiale: 'IS - Lana roccia - S100', q: { area: 30, volume: 3 } },
        { chiave: 'CS - Soletta#1', materiale: 'CS - Soletta', q: { area: 30, volume: 6 } },
        { chiave: 'AR - Camera aria#1', materiale: 'AR - Camera aria', q: { area: 30 } },
      ] }),
    el({ guid: 'M2', id: 'M002', categoria: 'muro', tipo: 'Wall', nome: 'TRAMEZZO - Cartongesso', stato: 'Da demolire', classificazione: ['Muro'], q: { facciaEsterna: 12 } }),
    el({ guid: 'P1', id: 'P001', categoria: 'porta', tipo: 'Door', nome: 'Porta 1 Anta', stato: 'Nuovo', classificazione: ['Porta'], q: { vano: 1.89 } }),
    el({ guid: 'P2', id: 'P002', categoria: 'porta', tipo: 'Door', nome: 'Porta 1 Anta', stato: 'Esistente', classificazione: ['Porta'], q: { vano: 1.89 } }),
    el({ guid: 'Z1', id: '1 Soggiorno', categoria: 'zona', tipo: 'Zone', nome: 'Soggiorno', stato: 'Nuovo', classificazione: ['Spazio'], q: { pavimento: 24, soffitto: 24, pareti: 60 } }),
    el({ guid: 'O1', id: 'WC1', categoria: 'oggetto', tipo: 'Object', nome: 'WC sospeso', stato: 'Nuovo', classificazione: ['Seduta WC'] }),
  ],
}
const R = (x: Partial<RegolaBim> & Pick<RegolaBim, 'ambito' | 'codice'>, i = 0): RegolaBim => ({ id: `r${i}`, parole: '', metodo: 'strato-area', ...x })
const nessuno = new Map<string, Set<string>>()

describe('il testo e il punteggio', () => {
  it('parole intere: «WC» non trova «WC1»; tutte le frasi separate da | servono', () => {
    const e = { categoria: 'oggetto' as const, stato: 'Nuovo' }
    expect(punteggio({ parole: 'WC' }, normalizza('WC1 sospeso'), e)).toBeNull()
    expect(punteggio({ parole: 'WC' }, normalizza('WC sospeso'), e)).not.toBeNull()
    expect(punteggio({ parole: 'Lana roccia | S100' }, normalizza('IS - Lana roccia - S100'), e)).toEqual([0, 15, 0])
    expect(punteggio({ parole: 'Lana roccia | S140' }, normalizza('IS - Lana roccia - S100'), e)).toBeNull()
  })
  it('lo stato: «tutti» vale sempre, uno preciso solo per quello (anche in inglese)', () => {
    expect(statoRegola('TUTTI')).toBe('')
    expect(statoRegola('DA DEMOLIRE')).toBe('Da demolire')
    const t = normalizza('porta')
    expect(punteggio({ parole: 'porta', stato: 'Nuovo' }, t, { categoria: 'porta', stato: 'New' })).toEqual([0, 5, 1])
    expect(punteggio({ parole: 'porta', stato: 'Nuovo' }, t, { categoria: 'porta', stato: 'Esistente' })).toBeNull()
    expect(punteggio({ parole: 'porta', stato: 'Nuovo' }, t, { categoria: 'porta' })).toBeNull()
  })
  it('la classificazione: uguale vale più di contenuta; senza classificazioni nel modello vale il tipo', () => {
    const t = normalizza('x')
    expect(punteggio({ parole: '', classificazione: 'Muro' }, t, { categoria: 'muro', classificazione: ['Muro'] })![0]).toBe(2)
    expect(punteggio({ parole: '', classificazione: 'Muro' }, t, { categoria: 'muro', classificazione: ['Muro portante'] })![0]).toBe(1)
    expect(punteggio({ parole: '', classificazione: 'Muro' }, t, { categoria: 'muro', classificazione: ['Solaio'] })).toBeNull()
    expect(punteggio({ parole: '', classificazione: 'Spazio' }, t, { categoria: 'zona' })![0]).toBe(1)
    expect(punteggio({ parole: '' }, t, { categoria: 'muro' })).toBeNull() // né parole né classificazione: non è una regola
  })
  it('vince la più precisa; a pari merito tutte', () => {
    const e = { categoria: 'muro' as const, stato: 'Nuovo' }
    const t = normalizza('IS - Lana roccia - S100')
    const a = R({ ambito: 'materiale', codice: 'A', parole: 'Lana roccia' }, 1)
    const b = R({ ambito: 'materiale', codice: 'B', parole: 'Lana roccia - S100' }, 2)
    const c = R({ ambito: 'materiale', codice: 'C', parole: 'Lana roccia - S100', stato: 'Nuovo' }, 3)
    const d = R({ ambito: 'materiale', codice: 'D', parole: 'Lana roccia - S100', stato: 'Nuovo' }, 4)
    expect(vincitrici([a, b], t, e).map((r) => r.codice)).toEqual(['B'])
    expect(vincitrici([a, b, c, d], t, e).map((r) => r.codice)).toEqual(['C', 'D'])
  })
})

describe('applicaRegole', () => {
  const regole: RegolaBim[] = [
    R({ ambito: 'materiale', codice: '46.2.KM1', parole: 'Lana roccia | S100', stato: 'Nuovo' }, 1),
    // il calcestruzzo e il suo ferro: due voci a pari merito, volute
    R({ ambito: 'materiale', codice: '20.1.EQ4', parole: 'CS - Soletta', metodo: 'strato-volume' }, 2),
    R({ ambito: 'materiale', codice: '20.3.DH2', parole: 'CS - Soletta', metodo: 'strato-volume', k: 100 }, 3),
    R({ ambito: 'materiale', codice: 'NC', parole: 'AR - Camera aria' }, 4),
    R({ ambito: 'struttura', codice: '22.2.BG2', classificazione: 'Muro', parole: 'TRAMEZZO - Cartongesso', stato: 'Da demolire', metodo: SUPERFICIE_ELEMENTO }, 5),
    R({ ambito: 'elemento', codice: '32.2.XH4', classificazione: 'Porta', parole: 'Porta', stato: 'Nuovo', metodo: SUPERFICIE_ELEMENTO }, 6),
    R({ ambito: 'elemento', codice: 'NC', classificazione: 'Porta', parole: 'Porta', stato: 'Esistente', metodo: 'pezzi' }, 7),
    R({ ambito: 'zona', codice: '43.1.PAV', classificazione: 'Spazio', metodo: 'pavimento' }, 8),
    R({ ambito: 'zona', codice: '42.3.VV6', classificazione: 'Spazio', metodo: 'soffitto' }, 9),
    R({ ambito: 'zona', codice: '42.3.VV6', classificazione: 'Spazio', metodo: 'pareti' }, 10),
    // una regola con un problema non si applica
    R({ ambito: 'elemento', codice: '74.1', classificazione: 'Seduta WC', metodo: '', problema: 'misura di Dedalo senza equivalente' }, 11),
  ]
  it('dà i gruppi per codice, misura e correttivo; NC esclude; le zone prendono una voce per misura', () => {
    const es = applicaRegole(MODELLO, regole, nessuno)
    const g = Object.fromEntries(es.gruppi.map((x) => [`${x.codice} ${x.metodo}${x.k ? ' ×' + x.k : ''}`, x.rifs.map((r) => r.strato ? `${r.guid}/${r.strato}` : r.guid)]))
    expect(g).toEqual({
      '20.1.EQ4 strato-volume': ['M1/CS - Soletta#1'],
      '20.3.DH2 strato-volume ×100': ['M1/CS - Soletta#1'],
      '22.2.BG2 faccia-esterna': ['M2'],
      '32.2.XH4 vano': ['P1'],
      '42.3.VV6 pareti': ['Z1'],
      '42.3.VV6 soffitto': ['Z1'],
      '43.1.PAV pavimento': ['Z1'],
      '46.2.KM1 strato-area': ['M1/IS - Lana roccia - S100#1'],
    })
    expect(es.esclusi).toBe(2) // la camera d'aria e la porta esistente
    expect(es.senzaRegola).toBe(1) // il WC: la sua regola ha un problema
    expect(es.conflitti).toEqual([])
    expect(es.usate.has('r11')).toBe(false)
  })
  it('stesso codice e misura a pari merito con correttivi diversi: conflitto, non si assegna', () => {
    const es = applicaRegole(MODELLO, [
      R({ ambito: 'materiale', codice: '20.3', parole: 'CS - Soletta', metodo: 'strato-volume', k: 80 }, 1),
      R({ ambito: 'materiale', codice: '20.3', parole: 'CS - Soletta', metodo: 'strato-volume', k: 100 }, 2),
    ], nessuno)
    expect(es.gruppi).toEqual([])
    expect(es.conflitti).toEqual([{ cosa: 'M001 · CS - Soletta', codice: '20.3', regole: ['r1', 'r2'] }])
  })
  it('ciò che il computo misura già si salta (con qualunque voce, o solo con la stessa)', () => {
    const mis = new Map([['M1|CS - Soletta#1', new Set(['20.1.EQ4'])], ['P1|', new Set(['ALTRO'])]])
    const tutte = applicaRegole(MODELLO, regole, mis)
    expect(tutte.gruppi.some((g) => g.rifs.some((r) => r.strato === 'CS - Soletta#1'))).toBe(false)
    expect(tutte.gruppi.some((g) => g.codice === '32.2.XH4')).toBe(false)
    const stessa = applicaRegole(MODELLO, regole, mis, { soloSenzaVoci: false })
    expect(stessa.gruppi.map((g) => g.codice)).toContain('20.3.DH2')
    expect(stessa.gruppi.map((g) => g.codice)).not.toContain('20.1.EQ4')
    expect(stessa.gruppi.map((g) => g.codice)).toContain('32.2.XH4')
  })
  it('niente quantità sostitutive: se il modello non la dà, la riga non nasce e si conta', () => {
    const es = applicaRegole(MODELLO, [R({ ambito: 'materiale', codice: 'V', parole: 'AR - Camera aria', metodo: 'strato-volume' })], nessuno)
    expect(es.gruppi).toEqual([])
    expect(es.senzaValore).toBe(1)
  })
  it('con i filtri solo gli elementi in vista', () => {
    const es = applicaRegole(MODELLO, regole, nessuno, { filtro: { categoria: 'porta' } })
    expect(es.gruppi.map((g) => g.codice)).toEqual(['32.2.XH4'])
  })
  it('la superficie dell\'elemento è quella che il tipo ha', () => {
    const r = R({ ambito: 'elemento', codice: 'X', metodo: SUPERFICIE_ELEMENTO })
    expect(metodoPerElemento(MODELLO, r, { guid: 'P1' })).toBe('vano')
    expect(metodoPerElemento(MODELLO, r, { guid: 'Z1' })).toBe('pavimento')
    expect(metodoPerElemento(MODELLO, r, { guid: 'M1' })).toBe('faccia-esterna')
    expect(metodoPerElemento(MODELLO, r, { guid: 'O1' })).toBeNull()
  })
})

describe('la matrice di Dedalo', () => {
  const INT = ['Categoria', 'Classificazione', 'Keyword Materiale / Elemento', 'Stato Ristrutturazione', 'Codice EP', 'WBS FVG', 'Descrizione WBS FVG', 'Descrizione sintetica EP', 'Metodo Misura', 'Fattore / H', 'Ambito', 'Note & Descrizione', 'Pacchetto']
  const righe = [
    INT,
    ['MATERIALI', '', 'CS - Soletta', 'NUOVO', '20.3.DH2.01.B', '20.3', 'Armature', 'Acciaio per c.a.', 'Strato_Volume_mc', '100', 'MATERIALE', '', ''],
    ['MATERIALI', '', 'CS - Soletta', 'NUOVO', '20.3.DH2.01.B', '20.3', 'Armature', 'Acciaio per c.a.', 'Strato_Volume_mc', '100', 'MATERIALE', 'doppia', ''],
    ['MATERIALI', '', 'AR - Camera aria', 'NUOVO', 'NC', '', '', 'Escluso dal computo — NC', 'Strato_Area_mq', '1.0', 'MATERIALE', '', ''],
    ['FONDAZIONI', 'Fondazione Continua', 'Trave', 'NUOVO', '', '', '', '', 'Elem_Superficie_Esterna_mq', '1.0', 'ELEMENTO', '', ''],
    ['ZONE ED AMBIENTI', 'Spazio', 'Battiscopa (Perimetro Netto)', 'NUOVO', '43.9.RI1', '', '', '', 'Zones_Perimetro_Netto_Porte_m', '1', 'ZONA', '', ''],
    ['ZONE ED AMBIENTI', 'Spazio', 'Intradosso / Soffitto / Controsoffitto', 'NUOVO', '42.3.VV6', '', '', '', 'Zone_Superficie_Soffitto_mq', '1', 'ZONA', '', ''],
    ['OPERE DI TERRA', 'SCAVO TERRENO', 'Forma', 'NUOVO', '11.7.CP1', '', '', '', 'Scavo_Sfrido_mc', '1,0', 'ELEMENTO', '', ''],
    ['ASCENSORE', 'Ascensore', 'ascensore', 'NUOVO', '66.1.b', '', '', '', 'Pezzo_nr', '-2,0', 'ELEMENTO', '', ''],
    ['X', '', 'qualcosa', '', '99', '', '', '', 'Pezzo_nr', 'H*2', 'ELEMENTO', '', ''],
    ['X', '', 'qualcosa', '', '98', '', '', '', 'Pezzo_nr', '1', 'BOH', '', ''],
  ]
  const es = regoleDaMatrice(righe, (i) => `r${i}`)
  it('legge le regole, salta i segnaposti senza codice e le doppie, dice che cosa scarta', () => {
    expect(es.senzaCodice).toBe(1)
    expect(es.doppie).toBe(1)
    expect(es.scartate).toEqual([{ riga: 11, motivo: 'ambito «BOH» sconosciuto' }])
    expect(es.regole).toHaveLength(7)
    expect(es.regole[0]).toEqual({ id: 'r0', gruppo: 'MATERIALI', ambito: 'materiale', parole: 'CS - Soletta', stato: 'Nuovo', codice: '20.3.DH2.01.B', metodo: 'strato-volume', k: 100, descrizione: 'Acciaio per c.a.', wbs: '20.3' })
  })
  it('i metodi di Dedalo diventano quelli di Quadra; senza equivalente resta un problema da risolvere', () => {
    const per = Object.fromEntries(es.regole.map((r) => [r.codice, r]))
    expect(per['42.3.VV6']).toMatchObject({ ambito: 'zona', metodo: 'soffitto', classificazione: 'Spazio', parole: '' }) // la pseudo-misura non è una parola chiave
    expect(per['43.9.RI1']).toMatchObject({ ambito: 'zona', metodo: 'perimetro-netto' }) // il battiscopa: perimetro meno porte
    expect(per['43.9.RI1']!.problema).toBeUndefined()
    expect(per['11.7.CP1']).toMatchObject({ metodo: 'volume', k: 1.2 }) // lo sfrido del 20%
    expect(per['66.1.b']).toMatchObject({ metodo: 'pezzi', k: -2 })
    expect(per['99']!.problema).toMatch(/fattore/)
  })
  it('scale e parapetti: i metodi di Dedalo hanno la loro misura (salvo le proprietà espressione del suo modello)', () => {
    const riga = (codice: string, metodo: string) => ['SCALE', 'Scala', 'x', '', codice, '', '', '', metodo, '1', 'ELEMENTO', '', '']
    const sp = regoleDaMatrice([INT, riga('S1', 'Scala_Lunghezza_Percorso_m'), riga('S2', 'Scala_Alzate_mq'), riga('S3', 'Scala_Pedate_mq'),
      riga('S4', 'Scala_Pedate_Alzate_mq'), riga('P1', 'Parapetto_Lunghezza_Pianta_m'), riga('P2', 'Parapetto_Superficie_Convenzionale_mq'),
      riga('S5', 'Scala_Rivestimento_mq')], (i) => `s${i}`)
    expect(sp.regole.map((r) => [r.codice, r.metodo, !!r.problema])).toEqual([
      ['S1', 'scala-percorso', false], ['S2', 'scala-alzate', false], ['S3', 'scala-pedate', false], ['S4', 'scala-rivestimento', false],
      ['P1', 'lunghezza-pianta', false], ['P2', 'lunghezza-pianta*altezza', false], ['S5', '', true],
    ])
    expect(sp.regole.at(-1)!.problema).toMatch(/pedate e alzate/)
  })
  it('si riesporta nello stesso formato, e si rilegge uguale (anche le regole da sistemare)', () => {
    const di = regoleDaMatrice(matriceDaRegole(es.regole), (i) => `r${i}`)
    expect(di.regole).toEqual(es.regole)
  })
  it('numeri scritti all\'italiana o all\'inglese', () => {
    expect(numeroMatrice('1,0')).toBe(1)
    expect(numeroMatrice('-2,0')).toBe(-2)
    expect(numeroMatrice('80')).toBe(80)
    expect(numeroMatrice('H*2')).toBeNull()
  })
  it('non è una matrice: lo dice', () => {
    expect(() => regoleDaMatrice([['Codice', 'Prezzo']])).toThrow(/matrice delle regole/)
  })
})

describe('le EP mancanti (senza voce)', () => {
  // solo il calcestruzzo ha una regola; la camera d'aria è esclusa; il soffitto della zona non ha la quantità
  const regole: RegolaBim[] = [
    R({ ambito: 'materiale', codice: '20.1.EQ4', parole: 'CS - Soletta', metodo: 'strato-volume' }, 1),
    R({ ambito: 'materiale', codice: 'NC', parole: 'AR - Camera aria' }, 2),
  ]
  const mis = new Map([['P1|', new Set(['32.2.XH4'])]]) // la porta nuova è già misurata a mano
  const es = applicaRegole(MODELLO, regole, mis)
  it('ciò che il computo non misura e le regole non prendono, col motivo', () => {
    const k = es.scoperti.map((x) => `${x.rif.guid}|${x.rif.strato ?? ''}|${x.motivo}`)
    expect(k).toEqual(['M1|IS - Lana roccia - S100#1|regola', 'M2||regola', 'P2||regola', 'Z1||regola', 'O1||regola'])
    expect(k.some((x) => x.startsWith('P1|'))).toBe(false) // misurato
    expect(k.some((x) => x.includes('Camera aria') || x.includes('Soletta'))).toBe(false) // escluso, computato
  })
  it('in gruppi, ognuno con la regola che li prende tutti (senza codice)', () => {
    const gg = daCompletare(MODELLO, es.scoperti, (i) => `c${i}`)
    expect(gg.map((g) => [g.regola.ambito, g.regola.classificazione ?? '', g.regola.parole, g.regola.stato ?? '', g.regola.metodo, g.rifs.length])).toEqual([
      ['materiale', '', 'IS - Lana roccia - S100', 'Nuovo', 'strato-area', 1], // lo stato resta: lo strato di un muro da demolire è un'altra voce
      ['struttura', '', 'TRAMEZZO - Cartongesso', 'Da demolire', SUPERFICIE_ELEMENTO, 1],
      ['elemento', 'Porta', 'Porta 1 Anta', 'Esistente', 'pezzi', 1],
      ['elemento', 'Seduta WC', 'WC sospeso', 'Nuovo', 'pezzi', 1],
      ['zona', 'Spazio', '', 'Nuovo', 'pavimento', 1],
    ])
    expect(gg.every((g) => g.regola.codice === '' && g.regola.problema === MANCA_CODICE)).toBe(true)
    expect(gg[0]).toMatchObject({ elementi: 1, categorie: ['muro'], piani: ['PT'], motivo: 'regola' })
    // completate con un codice, le regole proposte prendono proprio quei gruppi: non resta niente senza voce
    const complete = gg.map((g, i) => ({ ...g.regola, codice: `X.${i}`, problema: undefined }))
    const dopo = applicaRegole(MODELLO, [...regole, ...complete], mis)
    expect(dopo.scoperti).toEqual([])
  })
  it('la quantità che manca è un motivo; «solo questi elementi» per i nuovi di una lettura', () => {
    const soffitto = [R({ ambito: 'zona', codice: '42.3', classificazione: 'Spazio', metodo: 'perimetro' }, 9)]
    const z = applicaRegole(MODELLO, soffitto, nessuno, { soloGuid: new Set(['Z1']) })
    expect(z.scoperti).toEqual([{ rif: { guid: 'Z1' }, motivo: 'valore' }])
    expect(z.senzaRegola).toBe(0) // gli altri elementi non si guardano
  })
})
