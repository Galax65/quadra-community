/**
 * IL MODELLO IFC DIMOSTRATIVO — una casa di due piani, inventata: fondazioni,
 * pilastri e travi, muri a strati, solai, copertura, porte, finestre e locali,
 * con le quantità come le esporta Archicad (BaseQuantities, ArchiCADQuantities,
 * parti per gli strati). Serve a provare la pagina «Modello BIM» senza un
 * modello proprio, e alle immagini del README.
 *
 *   node scripts/esempi/modello-dimostrativo.mjs   → esempi/Modello-dimostrativo.ifc
 *
 * Dati inventati, nessun progetto reale. Gli identificativi sono fissi (il file
 * rigenerato è identico), così le voci assegnate si ritrovano.
 *
 * C'è anche una geometria semplice, per la vista 3D: ogni strato (parte) è un
 * parallelepipedo estruso, porte e finestre sono pannelli appena più spessi del
 * muro (niente fori), il tetto è piano, i locali non hanno forma. Le entità della
 * geometria non hanno GlobalId: i GUID degli elementi restano quelli di prima.
 */
import { writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
const righe = []
let n = 0
const id = () => ++n
const add = (s) => { const i = id(); righe.push(`#${i}=${s};`); return i }
const t = (s) => `'${String(s).replace(/'/g, "''").replace(/[^\x20-\x7e]/g, (c) => `\\X2\\${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}\\X0\\`)}'`
const num = (x) => { const s = String(Math.round(x * 1e6) / 1e6); return s.includes('.') || s.includes('e') ? s : s + '.' }
// identificativi fissi: un contatore che diventa un GUID «alla Archicad» e un GlobalId di 22 caratteri
let g = 0
const guid = () => { g++; const h = g.toString(16).toUpperCase().padStart(12, '0'); return `0D3E0000-0000-4000-8000-${h}` }
const gid = () => `3Qd${String(g).padStart(5, '0')}xx${'0'.repeat(12)}`.slice(0, 22)

const OH = '$'

/* ── La geometria: contesto, colori e parallelepipedi ───────────────────── */
const pt = (x, y, z) => add(`IFCCARTESIANPOINT((${num(x)},${num(y)},${num(z)}))`)
const pt2 = (x, y) => add(`IFCCARTESIANPOINT((${num(x)},${num(y)}))`)
const asseZ = add('IFCDIRECTION((0.,0.,1.))')
const origine = add(`IFCAXIS2PLACEMENT3D(#${pt(0, 0, 0)},$,$)`)
const contesto = add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#${origine},$)`)
const unita = add(`IFCUNITASSIGNMENT((#${add('IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)')},#${add('IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)')},#${add('IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)')}))`)
/** I colori dei materiali (solo per la vista «colori del modello»). */
const COLORE = {
  'Magrone': [0.62, 0.62, 0.6], 'Calcestruzzo C25/30': [0.72, 0.72, 0.7], 'Intonaco esterno': [0.93, 0.9, 0.82], 'Isolante EPS': [0.96, 0.96, 0.96],
  'Laterizio portante': [0.78, 0.42, 0.3], 'Laterizio forato': [0.82, 0.5, 0.38], 'Intonaco interno': [0.95, 0.94, 0.9], 'Vespaio aerato': [0.4, 0.4, 0.42],
  'Massetto': [0.68, 0.66, 0.62], 'Pavimento in gres': [0.82, 0.76, 0.66], 'Laterocemento': [0.75, 0.55, 0.45], 'Tavolato in legno': [0.7, 0.52, 0.32],
  'Fibra di legno': [0.6, 0.48, 0.3], 'Tegole in laterizio': [0.66, 0.28, 0.18], porta: [0.48, 0.32, 0.2], finestra: [0.55, 0.75, 0.9],
}
const stili = new Map()
function stile(nome) {
  if (!stili.has(nome)) {
    const [r, g, b] = COLORE[nome] ?? [0.8, 0.8, 0.8]
    const tr = nome === 'finestra' ? 0.5 : 0
    const c = add(`IFCCOLOURRGB($,${num(r)},${num(g)},${num(b)})`)
    const sr = add(`IFCSURFACESTYLERENDERING(#${c},${num(tr)},$,$,$,$,$,$,.FLAT.)`)
    const ss = add(`IFCSURFACESTYLE(${t(nome)},.BOTH.,(#${sr}))`)
    stili.set(nome, add(`IFCPRESENTATIONSTYLEASSIGNMENT((#${ss}))`))
  }
  return stili.get(nome)
}
/** Un parallelepipedo [x, y, z, dx, dy, dz] (spigolo in basso a sinistra, metri) → «#posizione,#forma» per l'oggetto. */
function forma([x, y, z, dx, dy, dz], colore) {
  const prof = add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,#${add(`IFCAXIS2PLACEMENT2D(#${pt2(dx / 2, dy / 2)},$)`)},${num(dx)},${num(dy)})`)
  const solido = add(`IFCEXTRUDEDAREASOLID(#${prof},#${add(`IFCAXIS2PLACEMENT3D(#${pt(0, 0, 0)},$,$)`)},#${asseZ},${num(dz)})`)
  add(`IFCSTYLEDITEM(#${solido},(#${stile(colore)}),$)`)
  const rap = add(`IFCSHAPEREPRESENTATION(#${contesto},'Body','SweptSolid',(#${solido}))`)
  const pds = add(`IFCPRODUCTDEFINITIONSHAPE($,$,(#${rap}))`)
  const pos = add(`IFCLOCALPLACEMENT($,#${add(`IFCAXIS2PLACEMENT3D(#${pt(x, y, z)},$,$)`)})`)
  return `#${pos},#${pds}`
}
/**
 * Gli strati di un elemento come parallelepipedi: lo spessore si divide lungo
 * l'asse dato ('x', 'y': muri, dal lato «da» verso l'altro; 'z': solai e
 * fondazioni, dal basso). `scatola` è l'ingombro intero dell'elemento.
 */
function aStrati(scatola, asse, strati, da = 'min') {
  const [x, y, z, dx, dy, dz] = scatola
  const i = { x: 0, y: 1, z: 2 }[asse]
  const totale = strati.reduce((tt, [, sp]) => tt + sp, 0)
  const lato = [dx, dy, dz][i]
  let pos = da === 'min' ? 0 : lato
  return strati.map(([, sp]) => {
    const l = (sp / totale) * lato
    const b = [x, y, z, dx, dy, dz]
    b[i + 3] = l
    b[i] = [x, y, z][i] + (da === 'min' ? pos : pos - l)
    pos += da === 'min' ? l : -l
    return b
  })
}

const piani = {}
for (const [nome, quota] of [['Fondazioni', -0.6], ['Piano Terra', 0], ['Piano Primo', 3.1], ['Copertura', 6.2]]) {
  guid(); piani[nome] = { id: add(`IFCBUILDINGSTOREY(${t(gid())},${OH},${t(nome)},$,$,$,$,$,.ELEMENT.,${num(quota)})`), el: [], zone: [] }
}

/** Un insieme di quantità e il legame con l'oggetto. */
function quantita(ogg, nomeInsieme, q) {
  const qq = Object.entries(q).filter(([, v]) => v != null).map(([k, v]) => {
    const tipo = /Volume/i.test(k) ? 'IFCQUANTITYVOLUME' : /Area|Superficie/i.test(k) ? 'IFCQUANTITYAREA' : 'IFCQUANTITYLENGTH'
    return add(`${tipo}(${t(k)},$,$,${num(v)})`)
  })
  if (!qq.length) return
  guid(); const s = add(`IFCELEMENTQUANTITY(${t(gid())},${OH},${t(nomeInsieme)},$,$,(${qq.map((x) => '#' + x).join(',')}))`)
  guid(); add(`IFCRELDEFINESBYPROPERTIES(${t(gid())},${OH},$,$,(#${ogg}),#${s})`)
}
function proprieta(ogg, insieme, p) {
  const pp = Object.entries(p).map(([k, v]) => add(`IFCPROPERTYSINGLEVALUE(${t(k)},$,IFCLABEL(${t(v)}),$)`))
  guid(); const s = add(`IFCPROPERTYSET(${t(gid())},${OH},${t(insieme)},$,(${pp.map((x) => '#' + x).join(',')}))`)
  guid(); add(`IFCRELDEFINESBYPROPERTIES(${t(gid())},${OH},$,$,(#${ogg}),#${s})`)
}
const materiali = new Map()
const materiale = (nome) => { if (!materiali.has(nome)) materiali.set(nome, add(`IFCMATERIAL(${t(nome)})`)); return materiali.get(nome) }

/** Un elemento con le sue parti (gli strati): [materiale, spessore]; area di ogni strato = area. */
function elemento(tipo, idEl, piano, struttura, q, strati = [], area = 0, extra = '', geo = null) {
  const tag = guid()
  // la geometria: sull'elemento se non ha strati (porte, finestre), altrimenti sulle parti
  const fe = geo && !strati.length ? forma(geo.scatola, geo.colore ?? tipo.replace('IFC', '').toLowerCase()) : '$,$'
  const fp = geo && strati.length ? aStrati(geo.scatola, geo.asse ?? 'z', strati, geo.da) : []
  const e = add(`${tipo}(${t(gid())},${OH},${t(idEl)},$,$,${fe},${t(tag)}${extra})`)
  quantita(e, 'BaseQuantities', q.base ?? {})
  if (q.ac) quantita(e, 'ArchiCADQuantities', q.ac)
  proprieta(e, 'ArchiCADProperties', { 'Struttura Composta': struttura, 'Renovation Status': 'New' })
  if (strati.length) {
    const parti = strati.map(([mat, sp, a], k) => {
      guid(); const p = add(`IFCBUILDINGELEMENTPART(${t(gid())},${OH},'Parte',$,$,${fp[k] ? forma(fp[k], mat) : '$,$'},$)`)
      const ar = a ?? area
      quantita(p, 'Component Quantities', { 'Area Proiettata Componente (Netta)': ar, 'Volume Componente (Netto)': ar * sp, 'Spessore Componente': sp })
      guid(); add(`IFCRELASSOCIATESMATERIAL(${t(gid())},${OH},$,$,(#${p}),#${materiale(mat)})`)
      return p
    })
    guid(); add(`IFCRELAGGREGATES(${t(gid())},${OH},$,$,#${e},(${parti.map((x) => '#' + x).join(',')}))`)
  }
  piani[piano].el.push(e)
  return e
}

// ── fondazioni: travi rovesce 0,60 × 0,50 su magrone
const CLS = 'Calcestruzzo C25/30'
// la casa è 10 × 8 m, con lo spigolo nell'origine; x lungo i lati di 10 m, y lungo quelli di 8
/** L'ingombro di un elemento lungo il perimetro (lato 1 y=0, 2 x=10, 3 y=8, 4 x=0), largo w, da z per h. */
const lungoLato = (lato, w, z, h) => [
  [-w / 2, -w / 2, z, 10 + w, w, h], [10 - w / 2, w / 2, z, w, 8 - w, h],
  [-w / 2, 8 - w / 2, z, 10 + w, w, h], [-w / 2, w / 2, z, w, 8 - w, h],
][lato - 1]
for (const [i, L] of [[1, 10], [2, 8], [3, 10], [4, 8]]) {
  elemento('IFCFOOTING', `FO${String(i).padStart(2, '0')}`, 'Fondazioni', 'Trave di fondazione 60×50',
    { base: { Length: L, Width: 0.6, Height: 0.5, NetVolume: L * 0.6 * 0.5 } },
    [['Magrone', 0.1, L * 0.7], [CLS, 0.5, L * 0.6]], 0, ',.STRIP_FOOTING.', { scatola: lungoLato(i, 0.6, -0.92, 0.6) })
}
// ── pilastri e travi
const QUOTA = { 'Piano Terra': 0, 'Piano Primo': 3.1 }
for (const piano of ['Piano Terra', 'Piano Primo']) {
  const z0 = QUOTA[piano]
  for (let i = 1; i <= 4; i++) {
    const k = piano === 'Piano Terra' ? i : i + 4
    const [cx, cy] = [[0, 0], [10, 0], [10, 8], [0, 8]][i - 1]
    elemento('IFCCOLUMN', `PI${String(k).padStart(2, '0')}`, piano, 'Pilastro 30×30', { base: { Length: 3, Height: 3, Width: 0.3, NetVolume: 0.27 } }, [[CLS, 0.3, 0.9]],
      0, '', { scatola: [cx - 0.15, cy - 0.15, z0, 0.3, 0.3, 2.75] })
  }
  for (const [i, L] of [[1, 10], [2, 8], [3, 10], [4, 8]]) {
    const k = piano === 'Piano Terra' ? i : i + 4
    elemento('IFCBEAM', `TR${String(k).padStart(2, '0')}`, piano, 'Trave 30×50', { base: { Length: L, Width: 0.3, Height: 0.5, NetVolume: L * 0.15 } }, [[CLS, 0.3, L * 0.5]],
      0, '', { scatola: lungoLato(i, 0.3, z0 + 2.75, 0.35) })
  }
}
// ── muri: esterni a cappotto, interni in forato
const ESTERNO = [['Intonaco esterno', 0.015], ['Isolante EPS', 0.1], ['Laterizio portante', 0.3], ['Intonaco interno', 0.015]]
const INTERNO = [['Intonaco interno', 0.015], ['Laterizio forato', 0.08], ['Intonaco interno', 0.015]]
let m = 0
// i tramezzi: [x, y, dx, dy] in pianta; gli strati dal lato di x (o di y) minore
const TRAMEZZI = {
  'Piano Terra': [[0.215, 4.445, 5.8, 0.11], [5.945, 0.215, 0.11, 4.23]],
  'Piano Primo': [[0.215, 3.945, 5.8, 0.11], [5.945, 4.055, 0.11, 3.73], [6.055, 3.945, 3.73, 0.11]],
}
for (const piano of ['Piano Terra', 'Piano Primo']) {
  const z0 = QUOTA[piano]
  for (const [i, [L, aperture]] of [[10, 4.56], [8, 1.68], [10, 3.36], [8, 1.68]].entries()) {
    m++
    const H = 3, A = L * H - aperture
    // gli strati dall'esterno: lati 1 e 4 (y=0, x=0) dal lato minore, 2 e 3 dal maggiore
    elemento('IFCWALLSTANDARDCASE', `MU${String(m).padStart(2, '0')}`, piano, 'Muro esterno a cappotto 43', {
      base: { Length: L, Height: H, Width: 0.43, NetVolume: A * 0.43, NetSideArea: A },
      ac: { 'Area Superficie del Muro sulla Faccia Interna (Netto)': A - 1.2, 'Area Superficie del Muro sulla Faccia Esterna (Netto)': A + 1.4 },
    }, ESTERNO, A, '', { scatola: lungoLato(i + 1, 0.43, z0, 2.75), asse: i % 2 ? 'x' : 'y', da: i === 0 || i === 3 ? 'min' : 'max' })
  }
  for (const [k, L] of (piano === 'Piano Terra' ? [6, 4.5] : [6, 4.5, 3.5]).entries()) {
    m++
    const H = 2.7, A = L * H - 1.68
    const [x, y, dx, dy] = TRAMEZZI[piano][k]
    elemento('IFCWALLSTANDARDCASE', `MU${String(m).padStart(2, '0')}`, piano, 'Tramezzo in forato 11', {
      base: { Length: L, Height: H, Width: 0.11, NetVolume: A * 0.11, NetSideArea: A },
      ac: { 'Area Superficie del Muro sulla Faccia Interna (Netto)': A, 'Area Superficie del Muro sulla Faccia Esterna (Netto)': A },
    }, INTERNO, A, '', { scatola: [x, y, z0, dx, dy, 2.75], asse: dx > dy ? 'y' : 'x' })
  }
}
// ── solai e copertura
elemento('IFCSLAB', 'SO01', 'Piano Terra', 'Solaio contro terra', { base: { NetArea: 80, NetVolume: 80 * 0.37, Perimeter: 36, Width: 0.37 } },
  [['Vespaio aerato', 0.25], ['Massetto', 0.06], ['Pavimento in gres', 0.01]], 80, ',.FLOOR.', { scatola: [-0.215, -0.215, -0.32, 10.43, 8.43, 0.32] })
elemento('IFCSLAB', 'SO02', 'Piano Primo', 'Solaio in laterocemento 24+4', { base: { NetArea: 80, NetVolume: 80 * 0.35, Perimeter: 36, Width: 0.35 } },
  [['Laterocemento', 0.28], ['Massetto', 0.06], ['Pavimento in gres', 0.01]], 80, ',.FLOOR.', { scatola: [0.215, 0.215, 2.75, 9.57, 7.57, 0.35] })
elemento('IFCSLAB', 'CO01', 'Copertura', 'Tetto in legno ventilato', {
  base: { NetArea: 96, NetVolume: 96 * 0.27, Width: 0.27 },
  ac: { 'Lunghezza Gronde': 20, 'Lunghezza Colmi': 10 },
}, [['Tavolato in legno', 0.03], ['Fibra di legno', 0.16], ['Tegole in laterizio', 0.08]], 96, ',.ROOF.', { scatola: [-0.6, -0.6, 5.85, 11.2, 9.2, 0.27] })
// ── porte e finestre
let d = 0, f = 0
// dove stanno: [x, y, lungo x?] — sul muro esterno (spessore 0,43) o sul tramezzo (0,11); pannelli appena più spessi del muro
const PORTE = {
  'Piano Terra': [[5, 0, true, 0.47], [3, 4.5, true, 0.15], [5.999, 2.5, false, 0.15]],
  'Piano Primo': [[3, 4, true, 0.15], [5.999, 6, false, 0.15], [8, 4, true, 0.15]],
}
const FINESTRE = [[2, 0, true], [8, 0, true], [10, 4, false], [5, 8, true]]
for (const [piano, porte, finestre] of [['Piano Terra', [[2.1, 1.2], [2.1, 0.8], [2.1, 0.8]], 4], ['Piano Primo', [[2.1, 0.8], [2.1, 0.8], [2.1, 0.8]], 4]]) {
  const z0 = QUOTA[piano]
  for (const [k, [h, l]] of porte.entries()) {
    d++
    const [x, y, lx, sp] = PORTE[piano][k]
    elemento('IFCDOOR', `PO${String(d).padStart(2, '0')}`, piano, l > 1 ? 'Portoncino d\'ingresso' : 'Porta interna', { base: {} }, [], 0, `,${num(h)},${num(l)}`,
      { scatola: lx ? [x - l / 2, y - sp / 2, z0, l, sp, h] : [x - sp / 2, y - l / 2, z0, sp, l, h], colore: 'porta' })
  }
  for (let i = 0; i < finestre; i++) {
    f++
    const [x, y, lx] = FINESTRE[i]
    elemento('IFCWINDOW', `FI${String(f).padStart(2, '0')}`, piano, 'Finestra 120×140', { base: {} }, [], 0, `,1.4,1.2`,
      { scatola: lx ? [x - 0.6, y - 0.235, z0 + 0.9, 1.2, 0.47, 1.4] : [x - 0.235, y - 0.6, z0 + 0.9, 0.47, 1.2, 1.4], colore: 'finestra' })
  }
}
// ── locali: pavimento, soffitto, pareti, perimetro e altezza
let z = 0
for (const [piano, locali] of [['Piano Terra', [['Soggiorno', 30, 22], ['Cucina', 16, 16], ['Bagno', 6, 10], ['Disimpegno', 8, 12]]], ['Piano Primo', [['Camera', 18, 17], ['Camera', 14, 15], ['Bagno', 7, 10.6], ['Studio', 12, 14]]]]) {
  for (const [nome, a, p] of locali) {
    z++; guid()
    const s = add(`IFCSPACE(${t(gid())},${OH},${t(String(z))},$,$,$,$,${t(nome)},.ELEMENT.,.INTERNAL.,$)`)
    quantita(s, 'BaseQuantities', { NetFloorArea: a, NetCeilingArea: a, NetWallArea: p * 2.7 - 3, Height: 2.7, NetPerimeter: p })
    piani[piano].zone.push(s)
  }
}

// ── la struttura spaziale
guid(); const progetto = add(`IFCPROJECT(${t(gid())},${OH},'Casa dimostrativa',$,$,$,$,(#${contesto}),#${unita})`)
guid(); const sito = add(`IFCSITE(${t(gid())},${OH},'Sito',$,$,$,$,$,.ELEMENT.,$,$,$,$,$)`)
guid(); const edificio = add(`IFCBUILDING(${t(gid())},${OH},'Casa dimostrativa',$,$,$,$,$,.ELEMENT.,$,$,$)`)
guid(); add(`IFCRELAGGREGATES(${t(gid())},${OH},$,$,#${progetto},(#${sito}))`)
guid(); add(`IFCRELAGGREGATES(${t(gid())},${OH},$,$,#${sito},(#${edificio}))`)
guid(); add(`IFCRELAGGREGATES(${t(gid())},${OH},$,$,#${edificio},(${Object.values(piani).map((p) => '#' + p.id).join(',')}))`)
for (const p of Object.values(piani)) {
  if (p.el.length) { guid(); add(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${t(gid())},${OH},$,$,(${p.el.map((x) => '#' + x).join(',')}),#${p.id})`) }
  if (p.zone.length) { guid(); add(`IFCRELAGGREGATES(${t(gid())},${OH},$,$,#${p.id},(${p.zone.map((x) => '#' + x).join(',')}))`) }
}

const testo = `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('ViewDefinition [CoordinationView_V2.0, QuantityTakeOffAddOnView]'),'2;1');
FILE_NAME('Modello-dimostrativo.ifc','2026-01-01T00:00:00',('Quadra'),('Quadra'),'Quadra','Quadra: modello dimostrativo','');
FILE_SCHEMA(('IFC2X3'));
ENDSEC;
DATA;
${righe.join('\n')}
ENDSEC;
END-ISO-10303-21;
`
writeFileSync(join(ROOT, 'esempi/Modello-dimostrativo.ifc'), testo)
console.log(`esempi/Modello-dimostrativo.ifc: ${n} entità, ${(testo.length / 1024).toFixed(0)} kB`)
