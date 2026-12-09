/**
 * MODELLO BIM: metodi di misura, righe di misura legate al modello,
 * «Aggiorna dal modello», stato computato / non computato. Dati inventati.
 */
import { describe, it, expect } from 'vitest'
import {
  assegnazioniDaComputo, codificaAssegnazioni, daRiprendere, leggiAssegnazioni, statoElemento,
  colonneMetodo, correttivoRiga, metodiFattore, metodo,
  aggiornaDaModello, chiaviStrati, computato, dimensioneUm, gruppiElementi, gruppiMateriali, metodiPer,
  misuratoDa, pianiDi, categorieDiModello, quantitaDi, righeDaModello, type ModelloBim,
} from '../../../src/shared/bim/modello'

const modello = (facciaInterna = 10): ModelloBim => ({
  fonte: 'archicad', nome: 'prova', letto: '2026-01-01T00:00:00Z',
  elementi: [
    { guid: 'A', id: 'M1', categoria: 'muro', tipo: 'Wall', nome: 'Muratura', piano: 'PT', q: { facciaInterna, volume: 3 },
      strati: [{ chiave: 'Mattone#1', materiale: 'Mattone', q: { area: 12, volume: 2.4 } }, { chiave: 'Gesso#1', materiale: 'Gesso', q: { area: 10 } }] },
    { guid: 'B', id: 'M2', categoria: 'muro', tipo: 'Wall', nome: 'Muratura', piano: 'P1', q: { facciaInterna: 5 },
      strati: [{ chiave: 'Mattone#1', materiale: 'Mattone', q: { area: 6, volume: 1.2 } }] },
    { guid: 'C', id: 'P1', categoria: 'porta', tipo: 'Door', nome: 'Porta', piano: 'PT', q: { vano: 1.89 }, strati: [] },
  ],
})

describe('unità e metodi', () => {
  it('dimensione delle unità dell\'elenco prezzi', () => {
    expect(dimensioneUm('mq')).toBe('m²')
    expect(dimensioneUm('m³')).toBe('m³')
    expect(dimensioneUm('ml')).toBe('m')
    expect(dimensioneUm('cad.')).toBe('cad')
    expect(dimensioneUm('kg')).toBeNull()
  })
  it('metodi per elementi o strati, della dimensione dell\'articolo, con un valore', () => {
    const m = modello()
    expect(metodiPer(m, [{ guid: 'A' }], 'm2').map((x) => x.id)).toEqual(['faccia-interna'])
    expect(metodiPer(m, [{ guid: 'A', strato: 'Mattone#1' }], 'm3').map((x) => x.id)).toEqual(['strato-volume'])
    expect(metodiPer(m, [{ guid: 'C' }], 'cad').map((x) => x.id)).toEqual(['pezzi'])
  })
  it('niente valore, niente quantità', () => {
    const m = modello()
    expect(quantitaDi(m, { guid: 'A', strato: 'Gesso#1' }, 'strato-volume')).toBeNull()
    expect(quantitaDi(m, { guid: 'A', strato: 'Gesso#1' }, 'faccia-interna')).toBeNull()
    expect(quantitaDi(m, { guid: 'X' }, 'pezzi')).toBeNull()
  })
})

describe('raggruppamenti', () => {
  const m = modello()
  it('piani, materiali, elementi', () => {
    expect(pianiDi(m)).toEqual(['PT', 'P1'])
    const mat = gruppiMateriali(m)
    expect(mat.map((g) => [g.materiale, g.area, g.rifs.length])).toEqual([['Gesso', 10, 1], ['Mattone', 18, 2]])
    expect(gruppiMateriali(m, 'P1').map((g) => g.materiale)).toEqual(['Mattone'])
    expect(gruppiElementi(m).map((g) => [g.categoria, g.elementi.length])).toEqual([['muro', 2], ['porta', 1]])
  })
  it('tipo e materiale insieme: gli strati di un materiale solo negli elementi di quel tipo (e piano)', () => {
    const m2: ModelloBim = { ...m, elementi: [...m.elementi,
      { guid: 'D', id: 'PI1', categoria: 'pilastro', tipo: 'Column', nome: 'Pilastro', piano: 'PT', q: {},
        strati: [{ chiave: 'Mattone#1', materiale: 'Mattone', q: { volume: 0.5 } }] }] }
    expect(categorieDiModello(m2)).toEqual(['muro', 'pilastro', 'porta'])
    expect(categorieDiModello(m2, 'PT', true)).toEqual(['muro', 'pilastro'])
    expect(gruppiMateriali(m2, undefined, 'pilastro').map((g) => [g.materiale, g.rifs.map((r) => r.guid)])).toEqual([['Mattone', ['D']]])
    expect(gruppiMateriali(m2, 'PT', 'muro').map((g) => [g.materiale, g.rifs.map((r) => r.guid)])).toEqual([['Gesso', ['A']], ['Mattone', ['A']]])
    expect(gruppiMateriali(m2, 'P1', 'pilastro')).toEqual([])
    expect(gruppiElementi(m2, undefined, 'pilastro').map((g) => g.elementi.map((e) => e.id))).toEqual([['PI1']])
  })
  it('chiavi degli strati ripetuti', () => {
    expect(chiaviStrati(['a', 'b', 'a'])).toEqual(['a#1', 'b#1', 'a#2'])
  })
})

describe('righe di misura e aggiornamento', () => {
  it('una riga per elemento, legata al modello; senza valore resta fuori', () => {
    const { righe, senzaValore } = righeDaModello(modello(), [{ guid: 'A', strato: 'Mattone#1' }, { guid: 'B', strato: 'Mattone#1' }, { guid: 'A', strato: 'Gesso#1' }], 'strato-volume')
    expect(righe).toEqual([
      { descrizione: 'M1 · PT · Mattone', n: 2.4, quantita: 2.4, bim: { guid: 'A', strato: 'Mattone#1', metodo: 'strato-volume', col: ['n'] } },
      { descrizione: 'M2 · P1 · Mattone', n: 1.2, quantita: 1.2, bim: { guid: 'B', strato: 'Mattone#1', metodo: 'strato-volume', col: ['n'] } },
    ])
    expect(senzaValore).toEqual([{ guid: 'A', strato: 'Gesso#1' }])
  })
  it('le misure hanno due decimali, come quelle scritte a mano', () => {
    const m = modello(30.16875)
    expect(righeDaModello(m, [{ guid: 'A' }], 'faccia-interna').righe[0]).toMatchObject({ n: 30.17, quantita: 30.17 })
  })
  it('a numero: uno strato conta come il suo elemento, una volta', () => {
    const { righe } = righeDaModello(modello(), [{ guid: 'A', strato: 'Mattone#1' }, { guid: 'A', strato: 'Gesso#1' }], 'pezzi')
    expect(righe).toEqual([{ descrizione: 'M1 · PT', n: 1, quantita: 1, bim: { guid: 'A', metodo: 'pezzi', col: ['n'] } }])
  })
  it('aggiorna le quantità, segna gli elementi spariti, non tocca le righe a mano', () => {
    const { righe } = righeDaModello(modello(), [{ guid: 'A' }, { guid: 'B' }], 'faccia-interna')
    const voci = [{ articolo: 'x', misure: [...righe, { descrizione: 'a mano', quantita: 7 }] }]
    const nuovo = modello(12)
    nuovo.elementi = nuovo.elementi.filter((e) => e.guid !== 'B')
    const es = aggiornaDaModello(voci, nuovo)
    expect(es).toMatchObject({ righe: 2, cambiate: 1, mancanti: 1 })
    expect(es.voci[0]!.misure[0]!.quantita).toBe(12)
    expect(es.voci[0]!.misure[1]!.descrizione).toMatch(/^⚠ non più nel modello · M2/)
    expect(es.voci[0]!.misure[1]!.quantita).toBe(5)
    expect(es.voci[0]!.misure[2]).toEqual({ descrizione: 'a mano', quantita: 7 })
    // tornato l'elemento, il segno se ne va
    const di = aggiornaDaModello(es.voci, modello(12))
    expect(di.voci[0]!.misure[1]!.descrizione).toBe('M2 · P1')
  })
  it('computato / non computato', () => {
    const m = modello()
    const { righe } = righeDaModello(m, [{ guid: 'A', strato: 'Gesso#1' }], 'strato-area')
    const mis = misuratoDa([{ articolo: 'k', misure: righe }], (a) => a.toUpperCase())
    expect(mis.get('A|Gesso#1')).toEqual(new Set(['K']))
    expect(computato(m.elementi[0]!, mis)).toBe(true)
    expect(computato(m.elementi[1]!, mis)).toBe(false)
  })
})

describe('le assegnazioni memorizzate nel modello', () => {
  it('codifica e rilettura; un testo guasto non dà niente', () => {
    const a = [{ codice: 'A.01', metodo: 'strato-area', strato: 'Gesso#1' }, { codice: 'B "2"', metodo: 'pezzi' }]
    expect(leggiAssegnazioni(codificaAssegnazioni(a))).toEqual(a)
    expect(codificaAssegnazioni([])).toBe('')
    expect(leggiAssegnazioni('scritto a mano')).toEqual([])
    expect(leggiAssegnazioni('[["A","metodo-inventato"]]')).toEqual([])
  })
  it('dal computo: per elemento, senza doppioni', () => {
    const m = modello()
    const { righe } = righeDaModello(m, [{ guid: 'A', strato: 'Gesso#1' }, { guid: 'B' }], 'strato-area')
    const r2 = righeDaModello(m, [{ guid: 'A' }], 'faccia-interna').righe
    const as = assegnazioniDaComputo([{ articolo: 'x', misure: righe }, { articolo: 'y', misure: [...r2, ...r2] }], (a) => a.toUpperCase())
    expect(as.get('A')).toEqual([{ codice: 'X', metodo: 'strato-area', strato: 'Gesso#1' }, { codice: 'Y', metodo: 'faccia-interna' }])
    expect(as.has('B')).toBe(false) // B non ha strati Gesso: nessuna riga
  })
  it('stato: computato, parziale, da computare', () => {
    const m = modello()
    const mis = new Map([['A|Gesso#1', new Set(['X'])], ['C|', new Set(['Y'])]])
    expect(m.elementi.map((e) => statoElemento(e, mis))).toEqual(['parziale', 'da computare', 'computato'])
  })
  it('riprendere: le assegnazioni del modello che il computo non ha, per codice e metodo', () => {
    const m = modello()
    m.elementi[0]!.assegnazioni = [{ codice: 'X', metodo: 'strato-area', strato: 'Gesso#1' }, { codice: 'Y', metodo: 'faccia-interna' }, { codice: 'Z', metodo: 'strato-area', strato: 'Sparito#1' }]
    m.elementi[1]!.assegnazioni = [{ codice: 'Y', metodo: 'faccia-interna' }]
    const mis = new Map([['A|Gesso#1', new Set(['X'])]])
    expect(daRiprendere(m, mis)).toEqual([{ codice: 'Y', metodo: 'faccia-interna', rifs: [{ guid: 'A' }, { guid: 'B' }] }])
  })
})

describe('i correttivi', () => {
  it('ferro per m³ di calcestruzzo: il volume in PAR.UG., il correttivo in H/PESO, la nota nella descrizione', () => {
    const { righe } = righeDaModello(modello(), [{ guid: 'A', strato: 'Mattone#1' }], 'strato-volume', { k: 100, nota: '100 kg/m³' })
    expect(righe).toEqual([{ descrizione: 'M1 · PT · Mattone · 100 kg/m³', n: 2.4, h: 100, quantita: 240,
      bim: { guid: 'A', strato: 'Mattone#1', metodo: 'strato-volume', col: ['n'], nota: '100 kg/m³' } }])
  })
  it('anche a numero; un correttivo non valido vale 1', () => {
    expect(righeDaModello(modello(), [{ guid: 'C' }], 'pezzi', { k: 2.5 }).righe[0]).toMatchObject({ n: 1, h: 2.5, quantita: 2.5 })
    for (const k of [0, NaN, Infinity, 1]) expect(righeDaModello(modello(), [{ guid: 'C' }], 'pezzi', { k }).righe[0]).not.toHaveProperty('h')
  })
  it('l\'aggiornamento rilegge solo la misura del modello: i fattori aggiunti restano', () => {
    const { righe } = righeDaModello(modello(), [{ guid: 'A' }], 'faccia-interna', { k: 0.5 })
    const scritta = { ...righe[0]!, l1: 3, quantita: 15, formule: { n: '5+5', l1: '1+2' } } // L1 messo a mano
    const es = aggiornaDaModello([{ articolo: 'x', misure: [scritta] }], modello(12))
    expect(es.voci[0]!.misure[0]).toMatchObject({ n: 12, h: 0.5, l1: 3, quantita: 18, formule: { l1: '1+2' } })
    expect(es.cambiate).toBe(1)
    // a numero: N torna 1, gli altri fattori restano
    const p = righeDaModello(modello(), [{ guid: 'C' }], 'pezzi', { k: 4 }).righe
    expect(aggiornaDaModello([{ articolo: 'x', misure: p }], modello()).voci[0]!.misure[0]).toMatchObject({ n: 1, h: 4, quantita: 4 })
  })
  it('si memorizzano nel modello e si riprendono', () => {
    const a = [{ codice: 'F.01', metodo: 'strato-volume', strato: 'Mattone#1', k: 100, nota: 'kg/m³' }, { codice: 'F.02', metodo: 'volume', k: 0.8 },
      { codice: 'F.03', metodo: 'pezzi', nota: 'solo nota' }, { codice: 'F.04', metodo: 'pezzi' }]
    const t = codificaAssegnazioni(a)
    expect(t).toBe('[["F.01","strato-volume","Mattone#1",100,"kg/m³"],["F.02","volume","",0.8],["F.03","pezzi","",1,"solo nota"],["F.04","pezzi"]]')
    expect(leggiAssegnazioni(t)).toEqual(a)
    // dal computo: il correttivo è il prodotto dei fattori che non vengono dal modello
    const m = modello()
    const r = righeDaModello(m, [{ guid: 'A', strato: 'Mattone#1' }], 'strato-volume', { k: 100, nota: 'kg/m³' }).righe
    const r1 = righeDaModello(m, [{ guid: 'A', strato: 'Mattone#1' }], 'strato-volume').righe
    expect(assegnazioniDaComputo([{ articolo: 'f', misure: [...r, ...r1] }], (x) => x).get('A')).toEqual([
      { codice: 'f', metodo: 'strato-volume', strato: 'Mattone#1', k: 100, nota: 'kg/m³' }, { codice: 'f', metodo: 'strato-volume', strato: 'Mattone#1' }])
    // ripresa: gruppi distinti per correttivo
    m.elementi[0]!.assegnazioni = [{ codice: 'F', metodo: 'volume', k: 100 }]
    m.elementi[1]!.assegnazioni = [{ codice: 'F', metodo: 'volume', k: 120 }]
    expect(daRiprendere(m, new Map()).map((g) => [g.k, g.rifs.length])).toEqual([[100, 1], [120, 1]])
  })
})

describe('le colonne e la misura composta', () => {
  const zona = (): ModelloBim => ({ ...modello(), elementi: [
    { guid: 'Z', id: '1 Soggiorno', categoria: 'zona', tipo: 'Zone', nome: 'Soggiorno', piano: 'PT', q: { perimetro: 18.4, altezza: 2.7, pavimento: 20 }, strati: [] },
    { guid: 'W', id: 'M9', categoria: 'muro', tipo: 'Wall', nome: 'Muro', piano: 'PT', q: { lunghezza: 5, altezza: 3, spessore: 0.3 }, strati: [{ chiave: 'Cls#1', materiale: 'Cls', q: { area: 15 } }] },
  ] })
  it('ogni quantità nella sua colonna, il correttivo nella prima libera', () => {
    expect(colonneMetodo('volume')).toEqual({ parti: ['n'], correttivo: 'h' })
    expect(colonneMetodo('lunghezza')).toEqual({ parti: ['l1'], correttivo: 'h' })
    expect(colonneMetodo('altezza')).toEqual({ parti: ['h'], correttivo: 'n' })
    expect(colonneMetodo('perimetro*altezza')).toEqual({ parti: ['l1', 'h'], correttivo: 'n' })
    expect(colonneMetodo('lunghezza*spessore*altezza')).toEqual({ parti: ['l1', 'l2', 'h'], correttivo: 'n' })
    expect(colonneMetodo('lunghezza*perimetro')).toEqual({ parti: ['l1', 'l2'], correttivo: 'h' })
  })
  it('perimetro × altezza × correttivo: una zona, vuoto per pieno', () => {
    const { righe } = righeDaModello(zona(), [{ guid: 'Z' }], 'perimetro*altezza', { k: 0.85 })
    expect(righe[0]).toMatchObject({ n: 0.85, l1: 18.4, h: 2.7, quantita: 42.23, bim: { metodo: 'perimetro*altezza', col: ['l1', 'h'] } })
    expect(metodo('perimetro*altezza')).toMatchObject({ dim: 'm²', etichetta: 'Perimetro × Altezza' })
  })
  it('composte impossibili: pezzi, ripetute, oltre i m³', () => {
    expect(metodo('pezzi*altezza')).toBeUndefined()
    expect(metodo('altezza*altezza')).toBeUndefined()
    expect(metodo('volume*altezza')).toBeUndefined()
    expect(metodo('lunghezza*altezza*spessore*perimetro')).toBeUndefined()
  })
  it('uno strato per un fattore dell\'elemento; manca un fattore → niente riga', () => {
    expect(righeDaModello(zona(), [{ guid: 'W', strato: 'Cls#1' }], 'strato-area*spessore').righe[0]).toMatchObject({ n: 15, l2: 0.3, quantita: 4.5 })
    expect(righeDaModello(zona(), [{ guid: 'Z' }], 'perimetro*spessore').senzaValore).toEqual([{ guid: 'Z' }])
    expect(metodiFattore(zona(), [{ guid: 'Z' }]).map((x) => x.id)).toEqual(['pavimento', 'perimetro', 'altezza'])
  })
  it('l\'aggiornamento rilegge tutti i fattori del modello, e rifà nelle colonne giuste le righe della 1.1', () => {
    const { righe } = righeDaModello(zona(), [{ guid: 'Z' }], 'perimetro*altezza', { k: 0.85 })
    const m2 = zona(); m2.elementi[0]!.q = { perimetro: 20, altezza: 3 }
    expect(aggiornaDaModello([{ misure: righe }], m2).voci[0]!.misure[0]).toMatchObject({ n: 0.85, l1: 20, h: 3, quantita: 51 })
    const vecchia = { descrizione: 'x', l1: 10, l2: 2, quantita: 20, bim: { guid: 'A', metodo: 'faccia-interna' } }
    // la riga della 1.1 si rifà nelle colonne giuste: la superficie in PAR.UG., il correttivo in H/PESO
    expect(aggiornaDaModello([{ misure: [vecchia] }], modello(12)).voci[0]!.misure[0]).toEqual({ descrizione: 'x', n: 12, h: 2, quantita: 24, bim: { guid: 'A', metodo: 'faccia-interna', col: ['n'] } })
    expect(correttivoRiga(vecchia)).toBe(2)
    expect(correttivoRiga(righe[0]!)).toBe(0.85)
  })
})

describe('piani in ordine, filtri, voci ai simili', () => {
  it('i piani dal basso: il numero nel nome, poi le quote, poi le parole; «(senza piano)» in fondo', async () => {
    const { ordinaPiani } = await import('../../../src/shared/bim/modello')
    expect(ordinaPiani(['1 Piano Primo', '0 Piano Terra', '2 Copertura', '-1 Parcheggio', '-2 Fondazioni'])).toEqual(['-2 Fondazioni', '-1 Parcheggio', '0 Piano Terra', '1 Piano Primo', '2 Copertura'])
    // il numero nel nome vince sulle quote
    expect(ordinaPiani(['1 A', '0 B'], { '1 A': -5, '0 B': 0 })).toEqual(['0 B', '1 A'])
    // senza numeri: le quote
    expect(ordinaPiani(['Primo', 'Terra', 'Interrato', '(senza piano)'], { Primo: 3, Terra: 0, Interrato: -3 })).toEqual(['Interrato', 'Terra', 'Primo', '(senza piano)'])
    // né numeri né quote: le parole
    expect(ordinaPiani(['Copertura', 'Primo piano', 'Piano terra', 'Piano interrato'])).toEqual(['Piano interrato', 'Piano terra', 'Primo piano', 'Copertura'])
    expect(ordinaPiani(['10 Attico', '2 Secondo', '-1 Box'])).toEqual(['-1 Box', '2 Secondo', '10 Attico'])
  })

  const m3 = (): ModelloBim => ({
    fonte: 'archicad', nome: 'prova', letto: '2026-01-01T00:00:00Z',
    elementi: [
      { guid: 'A', id: 'M1', categoria: 'muro', tipo: 'Wall', nome: 'Muratura', piano: '0 PT', stato: 'Nuovo', q: { facciaInterna: 10 },
        strati: [{ chiave: 'Mattone#1', materiale: 'Mattone', q: { area: 12, volume: 2.4 } }] },
      { guid: 'B', id: 'M2', categoria: 'muro', tipo: 'Wall', nome: 'Muratura', piano: '1 P1', stato: 'Nuovo', q: { facciaInterna: 5 },
        strati: [{ chiave: 'Mattone#1', materiale: 'Mattone', q: { area: 6, volume: 1.2 } }] },
      { guid: 'C', id: 'M3', categoria: 'muro', tipo: 'Wall', nome: 'Muratura', piano: '0 PT', stato: 'Da demolire', q: { facciaInterna: 7 },
        strati: [{ chiave: 'Mattone#1', materiale: 'Mattone', q: { area: 7, volume: 1.4 } }] },
      { guid: 'D', id: 'M4', categoria: 'muro', tipo: 'Wall', nome: 'Cartongesso', piano: '0 PT', stato: 'Nuovo', q: { facciaInterna: 3 }, strati: [] },
      { guid: 'E', id: 'M5', categoria: 'muro', tipo: 'Wall', nome: 'Muratura', piano: '0 PT', stato: 'Nuovo', q: {}, strati: [] },
    ],
  })

  it('filtri per stato, struttura e materiale, combinati', async () => {
    const { passaFiltro, valoriFiltro } = await import('../../../src/shared/bim/modello')
    const m = m3()
    const ids = (f: Parameters<typeof passaFiltro>[1]) => m.elementi.filter((e) => passaFiltro(e, f)).map((e) => e.id)
    expect(ids({ stato: 'Da demolire' })).toEqual(['M3'])
    expect(ids({ nome: 'Muratura', piano: '0 PT', stato: 'Nuovo' })).toEqual(['M1', 'M5'])
    expect(ids({ materiale: 'Mattone', stato: 'Nuovo' })).toEqual(['M1', 'M2'])
    expect(valoriFiltro(m, {}, 'stato')).toEqual(['Nuovo', 'Da demolire'])
    expect(valoriFiltro(m, { stato: 'Da demolire' }, 'nome')).toEqual(['Muratura'])
    expect(gruppiElementi(m, { stato: 'Nuovo', nome: 'Muratura' }).map((g) => g.elementi.map((e) => e.id))).toEqual([['M1', 'M2', 'M5']])
    expect(gruppiMateriali(m, { stato: 'Da demolire' }).map((g) => g.rifs.map((r) => r.guid))).toEqual([['C']])
  })

  it('le voci di un elemento vanno ai simili: stesso metodo, strato e correttivo, nella stessa voce', async () => {
    const { propagaAiSimili } = await import('../../../src/shared/bim/modello')
    const m = m3()
    const voci = [
      { id: 'v1', articolo: 'a1', misure: righeDaModello(m, [{ guid: 'A' }], 'faccia-interna').righe },
      { id: 'v2', articolo: 'a2', misure: righeDaModello(m, [{ guid: 'A', strato: 'Mattone#1' }], 'strato-volume', { k: 100, nota: 'ferro' }).righe },
    ]
    // stesso stato: M2 (P1) sì, M3 (da demolire) no, M4 (altra struttura) no, M5 senza quantità
    const es = propagaAiSimili(voci, m, ['A|'], { stessoStato: true })
    expect(es.voci[0]!.misure.map((r) => [r.bim!.guid, r.quantita])).toEqual([['A', 10], ['B', 5]])
    expect(es.voci[1]!.misure.map((r) => [r.bim!.guid, r.bim!.strato, r.quantita, r.bim!.nota])).toEqual([['A', 'Mattone#1', 240, 'ferro'], ['B', 'Mattone#1', 120, 'ferro']])
    expect([es.righe, es.elementi, es.senzaValore]).toEqual([2, 1, 2])
    // senza «stesso stato» anche M3; con «stesso piano» solo M3 e M5
    expect(propagaAiSimili(voci, m, ['A|']).elementi).toBe(2)
    expect(propagaAiSimili(voci, m, ['A|'], { stessoPiano: true }).voci[0]!.misure.map((r) => r.bim!.guid)).toEqual(['A', 'C'])
    // una seconda volta non aggiunge niente: sono già misurati
    const due = propagaAiSimili(es.voci, m, ['A|'], { stessoStato: true })
    expect([due.righe, due.saltati]).toEqual([0, 2])
    // solo uno strato: va solo la voce di quello strato
    expect(propagaAiSimili(voci, m, ['A|Mattone#1'], { stessoStato: true }).perVoce.map((x) => x.voce)).toEqual(['v2'])
    // con un filtro: solo i simili che lo passano
    expect(propagaAiSimili(voci, m, ['A|'], { filtro: { piano: '0 PT' } }).voci[0]!.misure.map((r) => r.bim!.guid)).toEqual(['A', 'C'])
  })
})

describe('pagina del modello: computato vuol dire tutti gli strati', () => {
  it('un elemento con voce su uno strato solo è «in parte», non computato', async () => {
    const { corpoModello, nuovaVistaBim } = await import('../../../src/tools/lavoro/bim-pagina')
    const m = modello()
    const mis = misuratoDa([{ articolo: 'a', misure: righeDaModello(m, [{ guid: 'A', strato: 'Mattone#1' }, { guid: 'B', strato: 'Mattone#1' }], 'strato-area').righe }], () => 'MU.01')
    expect(statoElemento(m.elementi[0]!, mis)).toBe('parziale') // M1: 1 di 2 strati
    expect(statoElemento(m.elementi[1]!, mis)).toBe('computato') // M2: il suo unico strato
    const v = { ...nuovaVistaBim(), modo: 'elementi' as const }
    v.aperti.add('el|muro|Muratura')
    const html = corpoModello({ bim: m } as never, { vista: v, mis, destinazione: null, archicad: false, inAssegnazione: 0, daRiprendere: [] })
    expect(html).toContain('1 di 2')
    expect(html).toContain('1 in parte')
    expect(html).toContain('1 di 2 strati')
    expect(html).toMatch(/lv-bim-riga is-parziale[^>]*data-chiave="A\|"/)
    expect(html).toMatch(/lv-bim-riga is-fatto[^>]*data-chiave="B\|"/)
    // «solo non computati»: resta M1 (in parte) e la porta, non M2
    const solo = corpoModello({ bim: m } as never, { vista: { ...v, soloNonComputati: true }, mis, destinazione: null, archicad: false, inAssegnazione: 0, daRiprendere: [] })
    expect(solo).toContain('data-chiave="A|"')
    expect(solo).not.toContain('data-chiave="B|"')
  })
})

describe('pagina del modello: «⇉ simili» solo se c\'è qualcosa da dare', () => {
  it('compare finché un simile non ha la voce, poi sparisce', async () => {
    const { corpoModello, nuovaVistaBim } = await import('../../../src/tools/lavoro/bim-pagina')
    const m = modello()
    const v = { ...nuovaVistaBim(), modo: 'elementi' as const }
    v.aperti.add('el|muro|Muratura')
    const pagina = (rifs: { guid: string; strato?: string }[]) => corpoModello({ bim: m } as never, {
      vista: v, mis: misuratoDa([{ articolo: 'a', misure: righeDaModello(m, rifs, 'strato-area').righe }], () => 'MU.01'),
      destinazione: null, archicad: false, inAssegnazione: 0, daRiprendere: [] })
    expect(pagina([{ guid: 'A', strato: 'Mattone#1' }]).match(/lv-bim-propaga/g)?.length).toBe(2) // il gruppo e M1
    expect(pagina([{ guid: 'A', strato: 'Mattone#1' }, { guid: 'B', strato: 'Mattone#1' }])).not.toContain('lv-bim-propaga')
  })
})

describe('pagina del modello: il posto della vista 3D', () => {
  it('nella pagina, a destra (con il divisore) o in un riquadro mobile', async () => {
    const { paginaModello, nuovaVistaBim } = await import('../../../src/tools/lavoro/bim-pagina')
    const m = modello()
    const html = (d3: Partial<ReturnType<typeof nuovaVistaBim>['d3']>): string => {
      const v = nuovaVistaBim()
      Object.assign(v.d3, { aperta: true, ...d3 })
      return paginaModello({ bim: m } as never, { vista: v, mis: new Map(), destinazione: null, archicad: false, inAssegnazione: 0, daRiprendere: [], visore: { pronto: true, inCorso: false, pezzi: 2, collegati: 2 } })
    }
    const pagina = html({})
    expect(pagina).toContain('lv-bim-fisso')
    expect(pagina).toContain('⌂ Tutto')
    expect(pagina).not.toContain('lv-bim-affianca')
    expect(pagina).not.toContain('data-libero')
    const destra = html({ posto: 'destra', larghezza: 90 })
    expect(destra).toContain('lv-bim-affianca')
    expect(destra).toContain('lvBim3dDivisore(event)')
    expect(destra).toContain('--lv-bim-dx:75%') // al massimo tre quarti: la tabella resta leggibile
    expect(destra).toContain('data-libero="1"')
    expect(destra).not.toContain('Fissa in alto')
    const riquadro = html({ posto: 'riquadro', riquadro: { x: 10, y: 20, w: 400, h: 300 } })
    expect(riquadro).toContain('id="lv-bim-riquadro" style="left:10px;top:20px;width:400px;height:300px"')
    expect(riquadro).toContain('lvBim3dSposta(event)')
    expect(html({ posto: 'riquadro', ridotto: true })).toContain('lv-bim-riquadro is-ridotto')
  })
  it('il riquadro resta dentro la finestra, almeno con la barra', async () => {
    const { riquadroDentro, RIQUADRO_INIZIALE } = await import('../../../src/tools/lavoro/bim-pagina')
    expect(riquadroDentro({ x: 5000, y: -40, w: 3000, h: 100 }, 1200, 800)).toEqual({ x: 1080, y: 0, w: 1184, h: 180 })
    const r = RIQUADRO_INIZIALE(1200, 800)
    expect(r.x + r.w).toBeLessThanOrEqual(1200)
    expect(r.y + r.h).toBeLessThanOrEqual(800)
  })
})
