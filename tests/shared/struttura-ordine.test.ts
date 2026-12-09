/**
 * LA STRUTTURA DECIDE L'ORDINE. Un ramo creato in fondo resta in fondo anche
 * quando riceve una voce che nel computo sta al n. 1; i pulsanti dei rami
 * portano argomenti che non spezzano l'attributo HTML.
 */
// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { alberoCategorie, appiattisci, fissaOrdineLivelli } from '../../src/shared/struttura-computo'
import { ordinaVoci } from '../../src/shared/ordine-computo'
import { righeComputo } from '../../src/shared/stampa/computo-pdf'
import { paginaStruttura } from '../../src/tools/lavoro/struttura-pagina'
import type { Revisione } from '../../src/shared/lavoro'

const ordine = ['v1', 'v2', 'v3']
const categoria: Record<string, string | undefined> = { v1: 'OPERE · Scavi', v2: 'OPERE · Sottofondi', v3: 'VERDE · Prati' }

describe('ordine della struttura', () => {
  it('senza ordine fissato un ramo nuovo con la voce n. 1 salterebbe in testa (il difetto)', () => {
    const cat = { ...categoria, v1: 'ZZ · Pitture' }
    const nodi = appiattisci(alberoCategorie(cat, ordine, {}, ['ZZ · Pitture'])).filter((n) => n.livello === 0).map((n) => n.nome)
    expect(nodi[0]).toBe('ZZ')
  })
  it('fissato l\'ordine, il ramo creato in fondo resta in fondo dopo aver ricevuto la voce', () => {
    const ol = fissaOrdineLivelli(categoria, ordine, [])
    ol[0].push('ZZ'); ol[1].push('Pitture')
    const cat = { ...categoria, v1: 'ZZ · Pitture' }
    const radici = alberoCategorie(cat, ordine, {}, ['ZZ · Pitture'], ol).map((n) => n.nome)
    expect(radici).toEqual(['OPERE', 'VERDE', 'ZZ'])
    // e le voci lo seguono: a schermo (vista Categorie) e in stampa
    expect(ordinaVoci(ordine, 'categorie', { ordine, categoria: cat, ordineLivelli: ol })).toEqual(['v2', 'v3', 'v1'])
  })
  it('la stampa numera nell\'ordine ricevuto e mette i titoli una volta sola', () => {
    const voci = ['v2', 'v3', 'v1'].map((k, i) => ({ codice: `C${i}`, desc_short: k, um: 'm', prezzo: 1, qty: 1, categoria: k === 'v1' ? 'ZZ · Pitture' : categoria[k] }))
    const r = righeComputo(voci as never, {}, {})
    const titoli = r.filter((x) => x.unisci && x.celle.tariffa).map((x) => x.celle.tariffa)
    expect(titoli).toEqual(['OPERE', 'SOTTOFONDI', 'VERDE', 'PRATI', 'ZZ', 'PITTURE'])
    expect(r.filter((x) => x.celle.n).map((x) => `${x.celle.n}:${x.celle.tariffa}`)).toEqual(['1:C0', '2:C1', '3:C2'])
  })
})

describe('i pulsanti dei rami', () => {
  it('l\'argomento JSON del percorso non chiude l\'attributo onclick', () => {
    const r = {
      id: 'r1', tipo: 'computo', numero: 0, stato: 'aperta', data: '', ordine: 0,
      articoli: [{ id: 'a1', codice: 'A', descrizione: 'x', um: 'm', prezzo: 1 }],
      voci: [{ id: 'v1', articolo: 'a1', misure: [], categoria: 'OPERE · Scavi', wbs: '01' }],
      struttura: { dichiarate: [], wbsNodi: { '01': 'Opere' } },
    } as unknown as Revisione
    const host = document.createElement('div')
    host.innerHTML = paginaStruttura(r, [])
    const su = [...host.querySelectorAll('button[title="Su"]')].map((b) => b.getAttribute('onclick'))
    expect(su[0]).toBe(`lvStrSposta('["OPERE"]',-1)`)
    expect(su[1]).toBe(`lvStrSposta('["OPERE","Scavi"]',-1)`)
    expect(host.querySelector('button[title="Un ramo dentro"]')?.getAttribute('onclick')).toBe(`lvStrNuova('["OPERE"]')`)
    expect(host.querySelector('button[title="Un nodo figlio"]')?.getAttribute('onclick')).toBe(`lvWbsNuovo('01')`)
  })
})
