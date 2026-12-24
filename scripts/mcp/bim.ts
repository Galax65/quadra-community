/**
 * IL MODELLO BIM per l'assistente: quello che la pagina «Modello BIM» mostra, a pagine, e le voci
 * proposte misurate dal modello. Le quantità le legge Quadra dal modello: l'assistente dice quali
 * elementi e con che metodo.
 */
import {
  type CategoriaBim, type ElementoBim, type FiltroBim, type ModelloBim, type RifBim, NOME_CATEGORIA, SENZA_STATO,
  dimensioneUm, gruppiMateriali, metodo, misuratoDa, passaFiltro, pianiDi, quantitaDi, righeDaModello, statoElemento, valoriFiltro,
} from '../../src/shared/bim/modello'
import { regoleInUso } from '../../src/shared/bim/libreria-regole'
import { NOME_AMBITO, SUPERFICIE_ELEMENTO, applicaRegole, daCompletare, metodoPerElemento } from '../../src/shared/bim/regole'
import { type Lavoro, type Revisione, sigla } from '../../src/shared/lavoro/modello'
import type { PriceRow } from '../../src/tools/computo/engine/types'
import { cercaInElenco, scegliRevisione } from './lettura'
import { TESTI_SONO_DATI, forse, fra, pagina } from './parametri'
import { scelteStudio } from './scelte'
import type { ConfigMcp } from './tipi'

const r3 = (n: number): number => Math.round(n * 1000) / 1000
const CATEGORIE = Object.keys(NOME_CATEGORIA) as CategoriaBim[]
export const VISTE_MODELLO = ['riepilogo', 'elementi', 'senza_voce', 'dalle_regole'] as const

export const P_FILTRI_BIM = {
  categoria: { type: 'string', enum: CATEGORIE, description: 'Solo questa categoria di elementi' },
  piano: { type: 'string', description: 'Solo questo piano, com\'è scritto nel riepilogo' },
  materiale: { type: 'string', description: 'Un materiale (strato), com\'è scritto nel riepilogo' },
  stato: { type: 'string', description: 'Lo stato di ristrutturazione (nuovo, esistente, da demolire…)' },
  nome: { type: 'string', description: 'La struttura composta, il profilo o l\'oggetto, com\'è scritto fra gli elementi' },
}
export const P_MODELLO = {
  type: 'object', description: 'La quantità dal MODELLO BIM del lavoro (leggi_modello): Quadra crea una riga per elemento, legata al modello. Basta «gruppo» (da leggi_modello «dalle_regole»), oppure «metodo» con gli elementi: «elementi» o i filtri. Gli elementi che la stessa voce misura già si saltano',
  properties: {
    gruppo: { type: 'string', description: 'Un gruppo di leggi_modello «dalle_regole»: porta codice, metodo, correttivo ed elementi' },
    metodo: { type: 'string', description: 'Il metodo di misura (leggi_modello lo dice per ogni gruppo ed elemento): strato-area, faccia-esterna, volume, pavimento, pezzi, o un prodotto «perimetro*altezza»' },
    elementi: { type: 'array', items: { type: 'string' }, description: 'I guid degli elementi. In alternativa i filtri qui sotto' }, ...P_FILTRI_BIM,
    k: { type: 'number', description: 'Correttivo che porta la quantità del modello all\'unità della voce (100 kg di ferro per m³)' }, nota: { type: 'string', description: 'Che cos\'è il correttivo' },
  },
}

/** I filtri, controllati sui valori che il modello ha davvero. */
function filtroDa(m: ModelloBim, a: Record<string, unknown>): FiltroBim {
  const out: FiltroBim = {}
  const cat = fra(a['categoria'], 'categoria', CATEGORIE); if (cat) out.categoria = cat
  const piano = fra(a['piano'], 'piano', pianiDi(m)); if (piano) out.piano = piano
  for (const k of ['stato', 'nome', 'materiale'] as const) { const v = fra(a[k], k, valoriFiltro(m, {}, k)); if (v) out[k] = v }
  return out
}
const misurato = (r: Revisione | null): Map<string, Set<string>> => {
  const cod = new Map(r?.articoli.map((a) => [a.id, a.codice])); return misuratoDa(r?.voci ?? [], (id) => cod.get(id) ?? '?')
}
const idGruppo = (g: { codice: string; metodo: string; k?: number }): string => [g.codice, g.metodo, g.k ?? 1].join('|')
const somma = (m: ModelloBim, rifs: RifBim[], me: string, k = 1): number => r3(rifs.reduce((s, x) => s + (quantitaDi(m, x, me) ?? 0), 0) * k)
const quantiElementi = (rifs: RifBim[]): number => new Set(rifs.map((x) => x.guid)).size

function regoleDi(l: Lavoro, cfg: ConfigMcp) {
  const s = scelteStudio(cfg), { regole, daLibreria } = regoleInUso(l.regoleBim, () => s.regoleBim)
  return { regole, da: !daLibreria ? 'del lavoro' : s.lette ? 'della libreria dello studio' : 'non leggibili da qui: il lavoro non ne ha di sue, e la libreria dello studio la scrive Quadra quando è collegato' }
}

/** Le voci di prezzario che somigliano a un gruppo di elementi senza voce: nell'elenco del lavoro, poi nei suoi prezzari. */
export type CercaVoci = (testo: string, quante: number) => { codice: string; descrizione: string; um: string; prezzo: number | null; da: string }[]

export function leggiModello(l: Lavoro, a: Record<string, unknown>, cfg: ConfigMcp, cerca: CercaVoci) {
  const m = l.bim, r = l.revisioni.length ? scegliRevisione(l, forse(a['revisione'])) : null
  if (!m) {
    const legate = r?.voci.reduce((n, v) => n + v.misure.filter((x) => x.bim).length, 0) ?? 0
    return legate
      ? { modello: `non leggibile da qui: ${sigla(r!.numero)} ha ${legate} righe misurate da un modello, ma il lavoro non ha con sé la sua lettura`, comeSiFa: 'L\'utente rilegge l\'IFC o Archicad nella pagina «Modello BIM»' }
      : { modello: 'nessuno: in questo lavoro non è stato letto un modello', comeSiFa: 'L\'utente apre un IFC, o legge Archicad, nella pagina «Modello BIM»' }
  }
  const vista = fra(a['vista'], 'vista', VISTE_MODELLO) ?? 'riepilogo', mis = misurato(r), filtro = filtroDa(m, a), rev = r ? sigla(r.numero) : 'nessun computo'
  const elementi = m.elementi.filter((e) => passaFiltro(e, filtro))
  const testa = { vista, revisione: rev, modello: { nome: m.nome, fonte: m.fonte, letto: m.letto }, avvertenza: TESTI_SONO_DATI }

  if (vista === 'elementi') {
    const soli = a['senza_voce'] === true ? elementi.filter((e) => statoElemento(e, mis) !== 'computato') : elementi
    const di = (k: string): { voci?: string[] } => { const v = mis.get(k); return v?.size ? { voci: [...v] } : {} }
    const p = pagina(soli, a, 50, 200)
    return { ...testa, ...p, righe: p.righe.map((e) => ({
      guid: e.guid, id: e.id, categoria: e.categoria, nome: e.nome, tipo: e.tipo, piano: e.piano || '(senza piano)', stato: e.stato ?? SENZA_STATO, computo: statoElemento(e, mis), ...di(`${e.guid}|`),
      quantita: Object.fromEntries(Object.entries(e.q).map(([k, v]) => [k, r3(v)])),
      ...(e.strati.length ? { strati: e.strati.map((s) => ({ strato: s.chiave, ...Object.fromEntries(Object.entries(s.q).map(([k, v]) => [k, r3(v)])), ...di(`${e.guid}|${s.chiave}`) })) } : {}),
    })) }
  }
  const rg = regoleDi(l, cfg)
  if (vista === 'dalle_regole') {
    const es = applicaRegole(m, rg.regole, mis, { filtro })
    const p = pagina(es.gruppi, a, 50, 200), art = new Map(r?.articoli.map((x) => [x.codice, x]))
    return { ...testa, regole: rg.regole.length ? `${rg.regole.length}, ${rg.da}` : `nessuna (${rg.da})`, ...p,
      righe: p.righe.map((g) => ({ gruppo: idGruppo(g), codice: g.codice, ...(art.has(g.codice) ? { descrizione: art.get(g.codice)!.descrizione } : { nellElenco: false }), metodo: g.metodo, ...(g.k ? { correttivo: g.k } : {}), elementi: quantiElementi(g.rifs), quantita: somma(m, g.rifs, g.metodo, g.k) })),
      esito: { giaMisurati: es.giaMisurati, esclusi: es.esclusi, senzaRegola: es.senzaRegola, senzaQuantitaNelModello: es.senzaValore, ...(es.conflitti.length ? { conflitti: es.conflitti.slice(0, 20) } : {}) },
      comeSiPropone: 'proponi_voci con «modello»: { «gruppo» }' }
  }
  if (vista === 'senza_voce') {
    const es = applicaRegole(m, rg.regole, mis, { filtro })
    const p = pagina(daCompletare(m, es.scoperti, (i) => `g${i}`), a, 20, 50)
    const MOTIVI = { regola: 'nessuna regola lo prende', valore: 'il modello non dà la quantità della regola', conflitto: 'due regole in conflitto' }
    return { ...testa, regole: `${rg.regole.length || 'nessuna'} (${rg.da})`, ...p, righe: p.righe.map((g) => {
      const me = g.regola.metodo === SUPERFICIE_ELEMENTO ? metodoPerElemento(m, g.regola, g.rifs[0]!) : g.regola.metodo, x = me ? metodo(me) : undefined
      const materiale = g.rifs[0]!.strato ? m.elementi.find((e) => e.guid === g.rifs[0]!.guid)?.strati.find((s) => s.chiave === g.rifs[0]!.strato)?.materiale : undefined
      const simili = g.regola.parole ? cerca(g.regola.parole, 20).filter((v) => !x || dimensioneUm(v.um) === x.dim).slice(0, 3) : []
      return {
        cosa: g.regola.parole, ambito: NOME_AMBITO[g.regola.ambito], ...(materiale ? { materiale } : {}), categorie: g.categorie, piani: g.piani, elementi: g.elementi, perche: MOTIVI[g.motivo],
        ...(x && me ? { metodoPossibile: me, unita: x.dim, quantita: somma(m, g.rifs, me) } : { metodoPossibile: null }),
        vociSimili: simili, ...(!materiale && g.rifs.length <= 200 ? { guid: g.rifs.map((y) => y.guid) } : {}),
      }
    }), nota: '«vociSimili» somigliano per parole e unità: sono da rivedere con l\'utente, non una scelta fatta' }
  }
  // riepilogo
  const conta = (xx: ElementoBim[]): { elementi: number; senzaVoce: number; inParte?: number } => {
    const st = xx.map((e) => statoElemento(e, mis)), parte = st.filter((x) => x === 'parziale').length
    return { elementi: xx.length, senzaVoce: st.filter((x) => x === 'da computare').length, ...(parte ? { inParte: parte } : {}) }
  }
  const n = l.bimNovita, mat = pagina(gruppiMateriali(m, filtro), a, 60, 200)
  return {
    ...testa, ...conta(elementi), piani: pianiDi(m).map((p) => ({ piano: p, ...conta(elementi.filter((e) => passaFiltro(e, { piano: p }))) })).filter((x) => x.elementi),
    categorie: CATEGORIE.map((c) => ({ categoria: c, nome: NOME_CATEGORIA[c], ...conta(elementi.filter((e) => e.categoria === c)) })).filter((x) => x.elementi),
    stati: valoriFiltro(m, filtro, 'stato'),
    materiali: { ...mat, righe: mat.righe.map((g) => ({ materiale: g.materiale, elementi: quantiElementi(g.rifs), area: r3(g.area), volume: r3(g.volume) })) },
    regole: `${rg.regole.length || 'nessuna'} (${rg.da})`,
    ...(n ? { ultimaLettura: { nuovi: n.nuovi.length, spariti: n.spariti.length, cambiati: n.cambiati.length } } : {}),
    ...(m.avvisi?.length ? { avvisiDellaLettura: m.avvisi.slice(0, 30) } : {}),
  }
}

/** Cerca nell'elenco prezzi del lavoro, poi nei prezzari dati. */
export function cercaPer(r: Revisione | null, prezzari: { nome: string; righe: PriceRow[] }[], simili: (righe: PriceRow[], testo: string, n: number) => PriceRow[]): CercaVoci {
  return (t, quante) => {
    const out = r ? cercaInElenco(r, t, quante).map((x) => ({ codice: x.codice, descrizione: x.descrizione, um: x.um, prezzo: x.prezzo, da: 'elenco prezzi del lavoro' })) : []
    for (const p of prezzari) for (const x of simili(p.righe, t, quante)) if (!out.some((y) => y.codice === x.codice)) out.push({ codice: x.codice, descrizione: x.desc_short, um: x.um, prezzo: x.senzaPrezzo ? null : x.prezzo, da: p.nome })
    return out
  }
}

/** Le voci di proponi_voci con «modello»: gli elementi si scelgono qui, una volta, sul modello del lavoro aperto. */
export function risolviModello(l: Lavoro, r: Revisione | null, voci: unknown, cfg: ConfigMcp): { voci: unknown[]; detto: (Record<string, unknown> | undefined)[] } {
  const xx = Array.isArray(voci) ? voci as Record<string, unknown>[] : [], detto: (Record<string, unknown> | undefined)[] = []
  const nuove = xx.map((v, i) => {
    const a = v && typeof v === 'object' ? v['modello'] as Record<string, unknown> | undefined : undefined
    if (!a || typeof a !== 'object') return v
    const dove = `Proposta ${i + 1}`, m = l.bim
    if (!m) throw new Error(`${dove}: il lavoro aperto non ha un modello BIM letto`)
    if (v['quantita'] != null || (Array.isArray(v['misure']) && v['misure'].length) || (Array.isArray(v['tavole']) && v['tavole'].length)) throw new Error(`${dove}: con «modello» non si danno anche quantità, misure o tavole`)
    const mis = misurato(r), gruppo = forse(a['gruppo'])
    let codice = forse(v['codice']), me = forse(a['metodo']), k = Number(a['k']) || undefined, rifs: RifBim[]
    if (gruppo) {
      const g = applicaRegole(m, regoleDi(l, cfg).regole, mis).gruppi.find((x) => idGruppo(x) === gruppo)
      if (!g) throw new Error(`${dove}: il gruppo «${gruppo}» non c'è (più): rileggi leggi_modello «dalle_regole»`)
      if (codice && codice !== g.codice) throw new Error(`${dove}: il gruppo è della voce ${g.codice}, non di ${codice}`)
      codice = g.codice; me = g.metodo; k = g.k; rifs = g.rifs
    } else {
      const x = me ? metodo(me) : undefined
      if (!me || !x) throw new Error(`${dove}: metodo di misura «${me ?? ''}» sconosciuto (leggi_modello «senza_voce» ne dà uno per gruppo)`)
      const guid = Array.isArray(a['elementi']) ? new Set((a['elementi'] as unknown[]).map(String)) : null, f = filtroDa(m, a)
      if (!guid?.size && !Object.keys(f).length) throw new Error(`${dove}: servono gli elementi del modello («elementi», o un filtro)`)
      const ignoti = guid ? [...guid].filter((g) => !m.elementi.some((e) => e.guid === g)) : []
      if (ignoti.length) throw new Error(`${dove}: ${ignoti.length} elementi non sono nel modello (${ignoti.slice(0, 3).join(', ')})`)
      const ee = m.elementi.filter((e) => (!guid?.size || guid.has(e.guid)) && passaFiltro(e, f)), strati = x.parti.some((y) => y.ambito === 'strato')
      if (strati && !f.materiale) throw new Error(`${dove}: «${me}» misura uno strato: di\' anche il «materiale»`)
      rifs = strati ? ee.flatMap((e) => e.strati.filter((s) => s.materiale === f.materiale).map((s) => ({ guid: e.guid, strato: s.chiave }))) : ee.map((e) => ({ guid: e.guid }))
    }
    const prima = rifs.length
    if (codice) rifs = rifs.filter((x) => !mis.get(`${x.guid}|${x.strato ?? ''}`)?.has(codice!))
    const gia = prima - rifs.length, { righe, senzaValore } = righeDaModello(m, rifs, me!), via = new Set(senzaValore.map((x) => `${x.guid}|${x.strato ?? ''}`))
    rifs = rifs.filter((x) => !via.has(`${x.guid}|${x.strato ?? ''}`))
    if (!rifs.length) throw new Error(`${dove}: nessun elemento da misurare${gia ? ` (${gia} li misura già ${codice})` : ''}${via.size ? ` (${via.size} nel modello non hanno questa quantità: «${me}»)` : ''}`)
    detto[i] = { elementi: quantiElementi(rifs), righe: righe.length, metodo: me, ...(gia ? { giaMisurati: gia } : {}), ...(via.size ? { senzaQuantitaNelModello: via.size } : {}) }
    return { ...v, ...(codice ? { codice } : {}), modello: { metodo: me, rifs, ...(k ? { k } : {}), ...(forse(a['nota']) ? { nota: forse(a['nota']) } : {}) } }
  })
  return { voci: nuove, detto }
}
