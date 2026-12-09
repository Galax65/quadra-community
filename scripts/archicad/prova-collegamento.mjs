#!/usr/bin/env node
/**
 * PROVA DEL COLLEGAMENTO CON ARCHICAD — prima del codice in Quadra.
 *
 * Con Archicad aperto su un progetto, verifica che cosa l'interfaccia JSON
 * ufficiale (senza Tapir, senza Python) sa dare a Quadra:
 *
 *   1. trovare Archicad (porta, versione);
 *   2. elencare gli elementi e i loro tipi;
 *   3. le proprietà native disponibili (quantità comprese);
 *   4. per ogni tipo di elemento, quali quantità hanno davvero un valore;
 *   5. gli STRATI (componenti) di muri, solai, tetti… con materiale e quantità,
 *      raggruppati per materiale da costruzione: la base per assegnare le voci
 *      «a un materiale»;
 *   6. classificazioni e piano;
 *   7. la selezione corrente di Archicad (per assegnare «agli elementi scelti»);
 *   8. se i comandi di SCRITTURA esistono (provati a vuoto: non cambiano nulla).
 *
 * Solo lettura, salvo con --scrivi: allora scrive la proprietà «Quadra ·
 * prova» SOLO sugli elementi selezionati in Archicad (si annulla con Annulla
 * di Archicad). La proprietà va creata prima in Gestione proprietà: in
 * Archicad 29 l'interfaccia JSON scrive i valori ma non crea definizioni.
 *
 * Uso:
 *   node scripts/archicad/prova-collegamento.mjs [--porta 19723] [--scrivi]
 *
 * Il resoconto va in prova-archicad/ (ignorata da git: contiene dati del modello).
 * Nulla esce dal computer: le sole richieste sono verso 127.0.0.1.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chiama, trovaArchicad, aBlocchi, valore, proprietaPiano } from './archicad-json.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const args = process.argv.slice(2)
const SCRIVI = args.includes('--scrivi')
const portaArg = args.includes('--porta') ? Number(args[args.indexOf('--porta') + 1]) : null

const res = { quando: new Date().toISOString(), passi: [] }
const t0 = Date.now()
function passo(nome, esito, dati = {}) {
  const p = { nome, esito, ms: Date.now() - t0, ...dati }
  res.passi.push(p)
  console.log(`${esito === 'ok' ? '✓' : esito === 'avviso' ? '!' : '✗'} ${nome}${dati.sintesi ? ' — ' + dati.sintesi : ''}`)
  return p
}
async function prova(nome, fn) {
  try { return await fn() } catch (e) {
    passo(nome, 'errore', { sintesi: e.message, risposta: e.risposta })
    return undefined
  }
}

// ── 1. Archicad ─────────────────────────────────────────────────────────────
const istanze = await trovaArchicad()
if (!istanze.length) {
  console.error('✗ Archicad non risponde su nessuna porta 19723–19744. Apri Archicad con un progetto e riprova.')
  process.exit(1)
}
const ac = portaArg ? istanze.find((i) => i.porta === portaArg) || { porta: portaArg } : istanze[0]
const P = ac.porta
res.archicad = { istanze, usata: ac }
passo('Archicad trovato', 'ok', { sintesi: `porta ${P}, versione ${ac.versione ?? '?'} build ${ac.build ?? '?'} (${istanze.length} aperti)` })
const c = (cmd, par, opz) => chiama(P, cmd, par, opz)

// ── 2. Elementi e tipi ──────────────────────────────────────────────────────
const elementi = (await prova('Elementi', () => c('GetAllElements')))?.elements || []
const tipi = []
for (const blocco of aBlocchi(elementi, 1000)) {
  const r = await prova('Tipi degli elementi', () => c('GetTypesOfElements', { elements: blocco }))
  for (const t of r?.typesOfElements || []) tipi.push(t?.typeOfElement?.elementType || '?')
}
const perTipo = {}
elementi.forEach((e, i) => { (perTipo[tipi[i] || '?'] ??= []).push(e) })
passo('Elementi e tipi', elementi.length ? 'ok' : 'errore', {
  sintesi: `${elementi.length} elementi · ` + Object.entries(perTipo).map(([t, v]) => `${t} ${v.length}`).join(', '),
  conteggi: Object.fromEntries(Object.entries(perTipo).map(([t, v]) => [t, v.length])),
})

// ── 3. Proprietà native ─────────────────────────────────────────────────────
const nomi = (await prova('Nomi delle proprietà', () => c('GetAllPropertyNames')))?.properties || []
const native = nomi.filter((n) => n.type === 'BuiltIn' && n.nonLocalizedName)
const utente = nomi.filter((n) => n.type !== 'BuiltIn')
const INTERESSANTI = /^(General|Geometry|ModelView|IdAndCategories|Construction|Positioning|SurfaceAndMaterials|BuildingMaterial|Category|Wall|Slab|Roof|Shell|Zone|Stair|Railing|WindowDoor|Window|Door|OpeningFiller|Opening|Beam|Column|Morph|Object|ObjectLamp|Lamp|CurtainWall|Mesh|Skylight|Component)_/
const scelte = native.filter((n) => INTERESSANTI.test(n.nonLocalizedName))
const ids = []
for (const blocco of aBlocchi(scelte, 200)) {
  const r = await prova('Identificativi delle proprietà', () => c('GetPropertyIds', { properties: blocco.map((n) => ({ type: 'BuiltIn', nonLocalizedName: n.nonLocalizedName })) }))
  ;(r?.properties || []).forEach((x, i) => { if (x?.propertyId) ids.push({ nome: blocco[i].nonLocalizedName, id: x.propertyId }) })
}
passo('Proprietà', ids.length ? 'ok' : 'errore', {
  sintesi: `${native.length} native (${ids.length} utili risolte), ${utente.length} definite dall'utente`,
  gruppiUtente: [...new Set(utente.map((u) => (u.localizedName || [])[0]).filter(Boolean))],
})
const idDi = Object.fromEntries(ids.map((x) => [x.nome, x.id]))

async function leggi(elems, nomiProp) {
  const props = nomiProp.filter((n) => idDi[n]).map((n) => ({ propertyId: idDi[n] }))
  const usati = nomiProp.filter((n) => idDi[n])
  const out = elems.map(() => ({}))
  let k = 0
  for (const blocco of aBlocchi(elems, 200)) {
    for (const pb of aBlocchi(props.map((p, i) => [p, usati[i]]), 150)) {
      const r = await c('GetPropertyValuesOfElements', { elements: blocco, properties: pb.map((x) => x[0]) })
      ;(r?.propertyValuesForElements || []).forEach((pe, i) => {
        ;(pe.propertyValues || []).forEach((pv, j) => { const v = valore(pv); if (v !== null && v !== '' ) out[k + i][pb[j][1]] = v })
      })
    }
    k += blocco.length
  }
  return out
}

// ── 4. Quantità per tipo: su 3 elementi per tipo, tutte le proprietà utili ─
const campioni = {}
const DI_STRATO = /^(Component_|SurfaceAndMaterials_Component|BuildingMaterial_|Construction_ComponentType|Geometry_Component)/
const tuttiNomi = ids.map((x) => x.nome).filter((n) => !DI_STRATO.test(n))
for (const [tipo, elems] of Object.entries(perTipo)) {
  const r = await prova(`Quantità: ${tipo}`, () => leggi(elems.slice(0, 3), tuttiNomi))
  if (!r) continue
  campioni[tipo] = r.map((vals, i) => ({ guid: elems[i].elementId.guid, valori: vals }))
  const conValore = new Set(r.flatMap((v) => Object.keys(v)))
  passo(`Quantità: ${tipo}`, 'ok', { sintesi: `${conValore.size} proprietà con valore (es. ${[...conValore].filter((n) => /Area|Volume|Length|Perimeter|Height/.test(n)).slice(0, 4).join(', ')})` })
}
res.campioni = campioni

// ── 5. Strati (componenti) raggruppati per materiale ───────────────────────
const CON_STRATI = ['Wall', 'Slab', 'Roof', 'Shell', 'Beam', 'Column', 'Morph']
const conStrati = Object.entries(perTipo).filter(([t]) => CON_STRATI.includes(t)).flatMap(([, v]) => v)
const COMP = ids.map((x) => x.nome).filter((n) => DI_STRATO.test(n))
res.strati = { proprietaComponente: COMP }
if (conStrati.length) {
  const cr = await prova('Strati degli elementi', () => c('GetComponentsOfElements', { elements: conStrati.slice(0, 200) }))
  if (cr) {
    const voci = cr.componentsOfElements || cr.components || []
    res.strati.rispostaGrezza = JSON.stringify(cr).slice(0, 3000)
    const comps = voci.flatMap((x, i) => (x.components || x.elementComponents || []).map((cc) => ({ el: i, cc })))
    passo('Strati degli elementi', comps.length ? 'ok' : 'avviso', { sintesi: `${comps.length} strati su ${Math.min(conStrati.length, 200)} elementi` })
    if (comps.length && COMP.length) {
      const props = COMP.map((n) => ({ propertyId: idDi[n] }))
      const rv = await prova('Quantità degli strati', () => c('GetPropertyValuesOfElementComponents', { elementComponents: comps.map((x) => x.cc), properties: props }))
      if (rv) {
        const valori = (rv.propertyValuesForElementComponents || rv.propertyValuesForElements || []).map((pe) =>
          Object.fromEntries((pe.propertyValues || []).map((pv, j) => [COMP[j], valore(pv)]).filter(([, v]) => v !== null && v !== '')))
        const perMateriale = {}
        for (const v of valori) {
          const m = v.SurfaceAndMaterials_ComponentBuildingMaterialName || v.BuildingMaterial_Name || '(senza nome)'
          const g = (perMateriale[m] ??= { strati: 0, area: 0, volume: 0 })
          g.strati++
          g.area += Number(v.Component_NetProjectedArea ?? 0) || 0
          g.volume += Number(v.Component_NetVolume ?? 0) || 0
        }
        res.strati.esempi = valori.slice(0, 12)
        res.strati.perMateriale = perMateriale
        passo('Strati per materiale', Object.keys(perMateriale).length ? 'ok' : 'avviso', {
          sintesi: Object.entries(perMateriale).slice(0, 6).map(([m, g]) => `${m}: ${g.strati} strati, ${g.area.toFixed(2)} m², ${g.volume.toFixed(3)} m³`).join(' · '),
        })
      }
    }
  }
}

// ── 6. Classificazioni e piano ──────────────────────────────────────────────
const sistemi = await prova('Sistemi di classificazione', () => c('GetAllClassificationSystems'))
if (sistemi) {
  const ss = sistemi.classificationSystems || []
  passo('Sistemi di classificazione', 'ok', { sintesi: ss.map((s) => `${s.name} ${s.version || ''}`.trim()).join(', ') })
  if (ss[0] && elementi.length) {
    const rc = await prova('Classificazioni degli elementi', () => c('GetClassificationsOfElements', {
      elements: elementi.slice(0, 50), classificationSystemIds: ss.map((s) => ({ classificationSystemId: s.classificationSystemId })),
    }))
    if (rc) {
      res.classificazioni = JSON.stringify(rc).slice(0, 2000)
      passo('Classificazioni degli elementi', 'ok', { sintesi: `lette su ${Math.min(50, elementi.length)} elementi` })
    }
  }
}

// ── 6bis. Piano di ogni elemento (proprietà espressione «Piano Ospite») ──────
const defPiano = proprietaPiano(nomi)
if (!defPiano) passo('Piano degli elementi', 'avviso', { sintesi: "manca una proprietà espressione «Piano Ospite» (valore: Piano Ospite / Nome) in Gestione proprietà" })
else {
  await prova('Piano degli elementi', async () => {
    const pid = (await c('GetPropertyIds', { properties: [defPiano] }))?.properties?.[0]?.propertyId
    const piani = {}
    let senza = 0
    for (const blocco of aBlocchi(elementi, 300)) {
      const r = await c('GetPropertyValuesOfElements', { elements: blocco, properties: [{ propertyId: pid }] })
      for (const pe of r.propertyValuesForElements || []) { const v = valore(pe.propertyValues?.[0]); if (v) piani[v] = (piani[v] || 0) + 1; else senza++ }
    }
    res.piani = { proprieta: defPiano.localizedName.join(' / '), piani, senza }
    passo('Piano degli elementi', senza ? 'avviso' : 'ok', { sintesi: `da «${defPiano.localizedName.join(' / ')}»: ` + Object.entries(piani).map(([p, n]) => `${p} ${n}`).join(', ') + (senza ? ` · ${senza} senza piano` : '') })
  })
}

// ── 7. Selezione corrente (senza Tapir) ────────────────────────────────────
const sel = await prova('Selezione di Archicad', () => c('GetSelectedElements'))
const selezionati = sel?.elements || []
if (sel) passo('Selezione di Archicad', 'ok', { sintesi: `${selezionati.length} elementi selezionati ora in Archicad` })

// ── 8. Comandi di scrittura: esistono? (provati a vuoto) ───────────────────
res.scrittura = {}
// Indispensabile: scrivere i valori. Facoltativi: creare gruppi e definizioni
// (assenti in Archicad 29: la definizione si importa in Gestione proprietà).
for (const [cmd, par, serve] of [
  ['SetPropertyValuesOfElements', { elementPropertyValues: [] }, true],
  ['CreatePropertyGroups', { propertyGroups: [] }, false],
  ['CreatePropertyDefinitions', { propertyDefinitions: [] }, false],
]) {
  try {
    await c(cmd, par)
    res.scrittura[cmd] = 'disponibile'
    passo(`Comando ${cmd}`, 'ok', { sintesi: 'disponibile' })
  } catch (e) {
    const sconosciuto = /unknown|not found|non esiste|invalid command/i.test(e.message)
    res.scrittura[cmd] = sconosciuto ? 'assente' : 'presente (rifiuta l\'elenco vuoto): ' + e.message
    passo(`Comando ${cmd}`, sconosciuto && serve ? 'errore' : 'avviso', { sintesi: res.scrittura[cmd] + (serve ? '' : ' (facoltativo)') })
  }
}

// ── --scrivi: «Quadra · prova» sui soli elementi selezionati ───────────────
if (SCRIVI) {
  if (!selezionati.length) passo('Scrittura di prova', 'avviso', { sintesi: 'nessun elemento selezionato in Archicad: niente da scrivere' })
  else {
    await prova('Scrittura di prova', async () => {
      // Archicad 29 non crea definizioni di proprietà dall'interfaccia JSON
      // (CreatePropertyGroups/Definitions assenti): «Quadra · prova» va creata una
      // volta in Gestione proprietà (gruppo «Quadra», tipo testo, disponibile per
      // tutte le classificazioni), poi qui si scrive soltanto.
      const def = utente.find((u) => (u.localizedName || []).join(' / ') === 'Quadra / Quadra · prova')
      if (!def) throw new Error('manca la proprietà «Quadra · prova» (gruppo «Quadra») in Gestione proprietà')
      const pid = (await c('GetPropertyIds', { properties: [def] }))?.properties?.[0]?.propertyId
      if (!pid) throw new Error('identificativo di «Quadra · prova» non trovato')
      const testo = 'prova Quadra ' + new Date().toLocaleString('it-IT')
      const w = await c('SetPropertyValuesOfElements', { elementPropertyValues: selezionati.map((e) => ({
        elementId: e.elementId, propertyId: pid, propertyValue: { type: 'string', status: 'normal', value: testo } })) })
      res.scrittura.esito = w
      const errati = (w?.executionResults || []).filter((x) => !x.success)
      passo('Scrittura di prova', errati.length ? 'avviso' : 'ok', { sintesi: `«Quadra · prova» = «${testo}» su ${selezionati.length - errati.length}/${selezionati.length} elementi` })
    })
  }
}

// ── Resoconto ───────────────────────────────────────────────────────────────
const dir = resolve(ROOT, 'prova-archicad')
mkdirSync(dir, { recursive: true })
const file = resolve(dir, `resoconto-${res.quando.replace(/[:.]/g, '-')}.json`)
writeFileSync(file, JSON.stringify(res, null, 2))
const errori = res.passi.filter((p) => p.esito === 'errore').length
console.log(`\n${errori ? `✗ ${errori} passi con errore` : '✓ tutti i passi riusciti'} in ${((Date.now() - t0) / 1000).toFixed(1)} s — resoconto: ${file}`)
