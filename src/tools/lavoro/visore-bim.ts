/**
 * IL VISORE 3D del modello BIM (pagina «Modello BIM»): la geometria del file
 * IFC con web-ifc, il disegno con three.js. Colora gli elementi secondo il
 * computo (computato, in parte, da computare, scelti), segue i filtri della
 * pagina, e il clic su un elemento lo spunta come nella tabella.
 *
 * Le librerie stanno in vendor/ e si caricano solo all'apertura della vista
 * (loadVisoreIfc). La tela è UNA per tutta la sessione: la pagina si ridisegna
 * con innerHTML, e a ogni ridisegno la tela si rimette nel suo posto
 * (#lv-bim-3d-posto) con i colori aggiornati (dopoDisegno).
 *
 * Il .quadra non conserva la geometria (solo elementi e quantità): dopo aver
 * riaperto un lavoro, per la vista 3D si riapre il file IFC.
 *
 * Le regole (che cosa si vede, di che colore, che cosa spunta il clic) sono
 * nel modulo puro shared/bim/visore.ts.
 */
import type * as T from 'three'
import type { OrbitControls as TOrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { FlatMesh, IfcAPI as TIfcAPI } from 'web-ifc'
import { loadVisoreIfc } from '../../shared/vendor'
import { leggiIfc, type MappaGeometria } from '../../shared/bim/ifc'
import { descriviPezzo, indiceElementi, pezzoVisore, type FiltriVisore, type RifGeometria, type StatoVisore } from '../../shared/bim/visore'
import type { ElementoBim, ModelloBim } from '../../shared/bim/modello'

interface Lib { THREE: typeof T; OrbitControls: typeof TOrbitControls; IfcAPI: typeof TIfcAPI }

/** Un pezzo disegnato: un'entità del file con la sua geometria. */
interface Pezzo { id: number; mesh: T.Mesh; spigoli?: T.LineSegments; originale: T.Material; rif?: RifGeometria; chiave?: string; visibile: boolean }

interface Scena {
  lib: Lib
  renderer: T.WebGLRenderer
  scena: T.Scene
  camera: T.PerspectiveCamera
  controlli: TOrbitControls
  gruppo: T.Group
  materiali: Record<StatoVisore, T.MeshLambertMaterial>
  matSpigoli: T.LineBasicMaterial
  taglio: T.Plane
  contenitore: HTMLDivElement
  cartellino: HTMLDivElement
  raggio: T.Raycaster
}

/** Quello che serve al visore dalla pagina, a ogni ridisegno. */
export interface DatiVisore {
  modello: ModelloBim
  mis: Map<string, Set<string>>
  sel: Set<string>
  filtri: FiltriVisore
  modo: 'materiali' | 'elementi'
  colori: 'stato' | 'originali'
  /** 0–100: l'altezza del piano di taglio orizzontale sul modello (100 = niente taglio). */
  taglio: number
}

export interface StatoCaricamento {
  /** Il file IFC con la geometria (anche quando il modello viene da Archicad). */
  nome?: string
  /** Quanti pezzi disegnati sono elementi del modello letto. */
  collegati: number
  pezzi: number
  inCorso: boolean
  errore?: string
}

let lib: Lib | null = null
let api: TIfcAPI | null = null
let sc: Scena | null = null
const pezzi = new Map<number, Pezzo>()
let mappa: MappaGeometria = new Map()
let ultimi: DatiVisore | null = null
/** L'altezza scelta trascinando l'angolo della vista: resta a ogni ridisegno della pagina. */
let altezzaPosto = 0
let indice: { modello: ModelloBim; el: Map<string, ElementoBim> } | null = null
let suClic: (chiave: string, rif: RifGeometria) => void = () => undefined
export const caricamento: StatoCaricamento = { collegati: 0, pezzi: 0, inCorso: false }

/** Il file IFC letto in questa sessione: la vista 3D si apre senza sceglierlo di nuovo. */
let fileInAttesa: { nome: string; testo: string } | null = null
export function ricordaFileIfc(nome: string, testo: string): void { fileInAttesa = { nome, testo } }
export const haFileIfc = (): boolean => !!fileInAttesa || pezzi.size > 0

/** Che cosa fa il clic su un elemento (lo decide chi chiama: spunta, apre il gruppo…). */
export function impostaClic(f: (chiave: string, rif: RifGeometria) => void): void { suClic = f }

/* ── Le librerie ──────────────────────────────────────────────────────── */

async function libreria(): Promise<Lib> {
  if (lib) return lib
  await loadVisoreIfc()
  const g = globalThis as unknown as { QuadraVisoreLib?: Lib; QuadraWebIfcWasm?: string }
  if (!g.QuadraVisoreLib || !g.QuadraWebIfcWasm) throw new Error('Mancano le librerie del visore in vendor/ (npm run vendor:visore)')
  lib = g.QuadraVisoreLib
  return lib
}

/** web-ifc, una volta sola: il wasm viene dal base64 di vendor/ (fetch non legge file:// nell'app desktop). */
async function motore(l: Lib): Promise<TIfcAPI> {
  if (api) return api
  const b64 = (globalThis as unknown as { QuadraWebIfcWasm: string }).QuadraWebIfcWasm
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bin], { type: 'application/wasm' }))
  const a = new l.IfcAPI()
  await a.Init(() => url, true)
  api = a
  return a
}

/* ── I colori: dai token del tema, così seguono chiaro/scuro e la fase ── */

function coloreToken(nome: string, riserva: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(nome).trim()
  return v || riserva
}
function aggiornaColoriTema(s: Scena): void {
  const C = s.lib.THREE.Color
  // i token del tema chiaro sono scuri (fatti per il testo): sulla tela servono colori più accesi e più chiari
  const vivo = (c: T.Color): T.Color => { const h = { h: 0, s: 0, l: 0 }; c.getHSL(h); return c.setHSL(h.h, Math.max(h.s, 0.6), Math.min(Math.max(h.l, 0.5), 0.62)) }
  const bianco = new C(1, 1, 1)
  // computato = l'accento (come «✓ computato» nella tabella), scelto = l'avviso, da computare = neutro chiaro
  const accento = vivo(new C(coloreToken('--accent', '#1ca371')))
  const neutro = new C(coloreToken('--muted', '#93a0b1')).lerp(bianco, 0.55)
  s.materiali.computato.color.copy(accento)
  s.materiali.parziale.color.copy(accento.clone().lerp(neutro, 0.55))
  s.materiali['da computare'].color.copy(neutro)
  s.materiali.scelto.color.copy(vivo(new C(coloreToken('--warn', '#e7a13a'))))
  s.materiali.fuori.color.copy(neutro)
  s.matSpigoli.color.copy(new C(coloreToken('--line3', '#3c4654')))
  s.scena.background = new C(coloreToken('--panel2', '#171b22'))
  // la leggenda della pagina usa gli stessi colori (variabili CSS sul riquadro della vista)
  const riquadro = s.contenitore.closest<HTMLElement>('.lv-bim-3d')
  for (const k of ['computato', 'parziale', 'da computare', 'scelto'] as const) riquadro?.style.setProperty(`--lv-3d-${k.replace(' ', '-')}`, `#${s.materiali[k].color.getHexString()}`)
}

/* ── La scena ─────────────────────────────────────────────────────────── */

function creaScena(l: Lib): Scena {
  const { THREE } = l
  const contenitore = document.createElement('div')
  contenitore.className = 'lv-bim-3d-tela'
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.localClippingEnabled = false
  contenitore.appendChild(renderer.domElement)
  const cartellino = document.createElement('div')
  cartellino.className = 'lv-bim-3d-cartellino'
  cartellino.hidden = true
  contenitore.appendChild(cartellino)

  const scena = new THREE.Scene()
  scena.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 2.2))
  const sole = new THREE.DirectionalLight(0xffffff, 1.6); sole.position.set(40, 80, 30); scena.add(sole)
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 5000)
  camera.position.set(20, 15, 20)
  const controlli = new l.OrbitControls(camera, renderer.domElement)
  controlli.enableDamping = false
  controlli.screenSpacePanning = true
  const gruppo = new THREE.Group(); scena.add(gruppo)
  const mat = (opz: T.MeshLambertMaterialParameters = {}): T.MeshLambertMaterial => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...opz })
  const materiali: Scena['materiali'] = {
    scelto: mat({ emissiveIntensity: 0.25 }), computato: mat(), parziale: mat(), 'da computare': mat(),
    fuori: mat({ transparent: true, opacity: 0.18, depthWrite: false }),
  }
  const s: Scena = {
    lib: l, renderer, scena, camera, controlli, gruppo, materiali,
    matSpigoli: new THREE.LineBasicMaterial({ transparent: true, opacity: 0.55 }),
    taglio: new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6),
    contenitore, cartellino, raggio: new THREE.Raycaster(),
  }
  aggiornaColoriTema(s)
  controlli.addEventListener('change', () => disegna())
  new ResizeObserver(() => {
    const posto = contenitore.parentElement
    // l'altezza scelta si ricorda solo nella pagina: a destra, nel riquadro e nella finestra la vista riempie il suo spazio
    if (posto?.id === 'lv-bim-3d-posto' && posto.dataset.pronto && !posto.dataset.libero) altezzaPosto = posto.clientHeight
    adattaDimensioni()
  }).observe(contenitore)
  ascoltaPuntatore(s)
  return s
}

let _attesa = 0
function disegna(): void {
  if (!sc || _attesa) return
  _attesa = requestAnimationFrame(() => { _attesa = 0; if (sc) sc.renderer.render(sc.scena, sc.camera) })
}

/** Rifà le misure della tela (la finestra separata o il riquadro hanno cambiato misura). */
export function adatta(): void { adattaDimensioni() }

function adattaDimensioni(): void {
  if (!sc) return
  const w = sc.contenitore.clientWidth, h = sc.contenitore.clientHeight
  if (!w || !h) return
  sc.renderer.setSize(w, h, false)
  sc.camera.aspect = w / h
  sc.camera.updateProjectionMatrix()
  disegna()
}

/* ── Il clic e il cartellino ──────────────────────────────────────────── */

function pezzoSotto(s: Scena, ev: PointerEvent | MouseEvent): Pezzo | null {
  const r = s.renderer.domElement.getBoundingClientRect()
  const p = new s.lib.THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1)
  s.raggio.setFromCamera(p, s.camera)
  const visibili = [...pezzi.values()].filter((x) => x.mesh.visible).map((x) => x.mesh)
  for (const h of s.raggio.intersectObjects(visibili, false)) {
    // con il taglio attivo, le parti sopra il piano non si toccano
    if (s.renderer.clippingPlanes.length && s.taglio.distanceToPoint(h.point) < 0) continue
    const pz = pezzi.get(h.object.userData.id as number)
    if (pz) return pz
  }
  return null
}

function ascoltaPuntatore(s: Scena): void {
  const tela = s.renderer.domElement
  let giu: { x: number; y: number } | null = null
  tela.addEventListener('pointerdown', (ev) => { giu = { x: ev.clientX, y: ev.clientY } })
  tela.addEventListener('pointerup', (ev) => {
    const g = giu; giu = null
    if (!g || Math.hypot(ev.clientX - g.x, ev.clientY - g.y) > 4 || ev.button !== 0) return // era un trascinamento
    const pz = pezzoSotto(s, ev)
    if (pz?.chiave && pz.rif) suClic(pz.chiave, pz.rif)
  })
  tela.addEventListener('dblclick', (ev) => { const pz = pezzoSotto(s, ev); if (pz) inquadra([pz]) })
  let attesa = 0
  tela.addEventListener('pointermove', (ev) => {
    if (ev.buttons) { s.cartellino.hidden = true; return }
    if (attesa) return
    attesa = requestAnimationFrame(() => {
      attesa = 0
      const pz = pezzoSotto(s, ev)
      if (!pz || !ultimi || !indice) { s.cartellino.hidden = true; tela.style.cursor = ''; return }
      const d = descriviPezzo(pz.rif, indice.el, ultimi.mis)
      s.cartellino.replaceChildren()
      const b = document.createElement('b'); b.textContent = d.titolo; s.cartellino.appendChild(b)
      for (const r of d.righe) { const x = document.createElement('div'); x.textContent = r; s.cartellino.appendChild(x) }
      const r = s.contenitore.getBoundingClientRect()
      s.cartellino.style.left = `${Math.min(ev.clientX - r.left + 14, r.width - 230)}px`
      s.cartellino.style.top = `${Math.max(ev.clientY - r.top - 10, 4)}px`
      s.cartellino.hidden = false
      tela.style.cursor = pz.chiave ? 'pointer' : ''
    })
  })
  tela.addEventListener('pointerleave', () => { s.cartellino.hidden = true })
}

/* ── Il caricamento del file ──────────────────────────────────────────── */

function svuota(s: Scena): void {
  for (const p of pezzi.values()) {
    p.mesh.geometry.dispose(); p.originale.dispose()
    if (p.spigoli) p.spigoli.geometry.dispose()
  }
  s.gruppo.clear()
  pezzi.clear()
}

/**
 * Legge la geometria del file e la disegna. `modello` serve solo a contare
 * quanti pezzi sono elementi del computo: la mappa pezzo → elemento viene dal
 * file stesso (leggiIfc, con le stesse regole della lettura delle quantità).
 */
async function caricaGeometria(nome: string, testo: string, modello: ModelloBim | null): Promise<void> {
  caricamento.inCorso = true; caricamento.errore = undefined
  try {
    const l = await libreria()
    const a = await motore(l)
    if (!sc) sc = creaScena(l)
    const s = sc
    const { THREE } = l
    // la mappa pezzo → elemento, dalla lettura «solo quantità» del file
    const nuova: MappaGeometria = new Map()
    leggiIfc(testo, nome, nuova)
    const id = a.OpenModel(new TextEncoder().encode(testo), { COORDINATE_TO_ORIGIN: true })
    if (id < 0) throw new Error('web-ifc non riesce ad aprire il file')
    svuota(s)
    mappa = nuova
    const m4 = new THREE.Matrix4()
    let triangoli = 0
    try {
      a.StreamAllMeshes(id, (fm: FlatMesh) => {
        const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = []
        let alfa = 1
        const n = fm.geometries.size()
        for (let i = 0; i < n; i++) {
          const pg = fm.geometries.get(i)
          if (pg.geomType !== undefined && pg.geomType !== 0) continue // solo triangoli
          const g = a.GetGeometry(id, pg.geometryExpressID)
          const v = a.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize())
          const ix = a.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize())
          m4.fromArray(pg.flatTransformation)
          const nm = new THREE.Matrix3().getNormalMatrix(m4)
          const base = pos.length / 3
          const vp = new THREE.Vector3(), vn = new THREE.Vector3()
          for (let k = 0; k < v.length; k += 6) {
            vp.set(v[k]!, v[k + 1]!, v[k + 2]!).applyMatrix4(m4)
            vn.set(v[k + 3]!, v[k + 4]!, v[k + 5]!).applyMatrix3(nm).normalize()
            pos.push(vp.x, vp.y, vp.z); nor.push(vn.x, vn.y, vn.z); col.push(pg.color.x, pg.color.y, pg.color.z)
          }
          for (let k = 0; k < ix.length; k++) idx.push(base + ix[k]!)
          alfa = Math.min(alfa, pg.color.w)
          g.delete()
        }
        if (!idx.length) return
        triangoli += idx.length / 3
        const geo = new THREE.BufferGeometry()
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
        geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
        geo.setIndex(idx)
        geo.computeBoundingBox(); geo.computeBoundingSphere()
        const originale = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: alfa < 0.99, opacity: alfa, depthWrite: alfa >= 0.99, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
        const mesh = new THREE.Mesh(geo, originale)
        mesh.userData.id = fm.expressID
        s.gruppo.add(mesh)
        pezzi.set(fm.expressID, { id: fm.expressID, mesh, originale, rif: mappa.get(fm.expressID), visibile: true })
      })
    } finally {
      a.CloseModel(id)
    }
    // un IFC «solo dati» (elementi e quantità, senza forme): meglio dirlo che mostrare una tela vuota
    if (!pezzi.size) throw new Error(`«${nome}» non contiene geometria 3D: ha gli elementi e le quantità, ma non le loro forme. Esporta di nuovo l'IFC dal programma BIM con la geometria (in Archicad: traduttore con la geometria 3D degli elementi). Il modello dimostrativo ha la geometria dalla versione 1.4: scarica di nuovo esempi/Modello-dimostrativo.ifc`)
    // gli spigoli aiutano a leggere il modello; oltre il milione di triangoli si lasciano (troppa memoria)
    if (triangoli < 1_000_000) {
      for (const p of pezzi.values()) {
        const sp = new THREE.LineSegments(new THREE.EdgesGeometry(p.mesh.geometry, 30), s.matSpigoli)
        sp.userData.id = p.id
        p.spigoli = sp; s.gruppo.add(sp)
      }
    }
    fileInAttesa = null
    caricamento.nome = nome
    caricamento.pezzi = pezzi.size
    caricamento.collegati = modello ? contaCollegati(modello) : 0
    inquadra()
  } catch (e) {
    caricamento.errore = (e as Error).message || String(e)
    caricamento.nome = nome; caricamento.pezzi = 0; caricamento.collegati = 0
    fileInAttesa = null
    throw e
  } finally {
    caricamento.inCorso = false
  }
}

function contaCollegati(m: ModelloBim): number {
  const el = indiceElementi(m)
  let n = 0
  for (const p of pezzi.values()) if (p.rif && el.has(p.rif.guid)) n++
  return n
}

/** Apre la vista 3D con il file letto in questa sessione (se c'è). */
export async function caricaInAttesa(modello: ModelloBim | null): Promise<boolean> {
  if (!fileInAttesa) return false
  const f = fileInAttesa
  await caricaGeometria(f.nome, f.testo, modello)
  return true
}

/** Apre un file IFC solo per la geometria (il modello del computo non cambia). */
export async function caricaFile(nome: string, testo: string, modello: ModelloBim | null): Promise<void> {
  await caricaGeometria(nome, testo, modello)
}

/* ── Dopo ogni ridisegno della pagina ─────────────────────────────────── */

/**
 * Rimette la tela nel suo posto (se la pagina ce l'ha) e aggiorna colori,
 * visibilità e taglio. Senza posto (pagina chiusa, vista 3D chiusa) non fa niente.
 */
export function dopoDisegno(d: DatiVisore, posto: HTMLElement | null = document.getElementById('lv-bim-3d-posto')): void {
  ultimi = d
  if (!posto || !sc || !pezzi.size) return
  if (altezzaPosto && !posto.dataset.libero) posto.style.height = `${altezzaPosto}px`
  if (sc.contenitore.parentElement !== posto) posto.appendChild(sc.contenitore)
  posto.dataset.pronto = '1' // da qui in poi un cambio d'altezza è dell'utente
  aggiornaColoriTema(sc)
  if (indice?.modello !== d.modello) indice = { modello: d.modello, el: indiceElementi(d.modello) }
  caricamento.collegati = contaCollegati(d.modello)
  for (const p of pezzi.values()) {
    const st = pezzoVisore(p.rif, indice.el, d.mis, d.sel, d.filtri, d.modo)
    p.visibile = st.visibile
    p.chiave = st.chiave
    p.mesh.visible = st.visibile
    if (p.spigoli) p.spigoli.visible = st.visibile
    p.mesh.material = d.colori === 'originali' && st.stato !== 'scelto' ? p.originale : sc.materiali[st.stato]
  }
  impostaTaglio(d.taglio)
  adattaDimensioni()
  disegna()
}

/** Il piano di taglio orizzontale: 0–100 dell'altezza del modello visibile (100 = niente). */
function impostaTaglio(per100: number): void {
  if (!sc) return
  if (per100 >= 100) { sc.renderer.clippingPlanes = []; return }
  const b = scatola([...pezzi.values()].filter((p) => p.visibile))
  if (b.isEmpty()) { sc.renderer.clippingPlanes = []; return }
  sc.taglio.constant = b.min.y + (b.max.y - b.min.y) * (per100 / 100)
  sc.renderer.clippingPlanes = [sc.taglio]
}

function scatola(lista: Pezzo[]): T.Box3 {
  const b = new sc!.lib.THREE.Box3()
  for (const p of lista) { if (p.mesh.geometry.boundingBox) b.union(p.mesh.geometry.boundingBox) }
  return b
}

/** Inquadra i pezzi dati (o tutti quelli visibili, o tutti). */
export function inquadra(lista?: Pezzo[]): void {
  if (!sc) return
  const l = lista ?? [...pezzi.values()].filter((p) => p.visibile)
  const b = scatola(l.length ? l : [...pezzi.values()])
  if (b.isEmpty()) return
  const { THREE } = sc.lib
  const centro = b.getCenter(new THREE.Vector3())
  const r = Math.max(b.getSize(new THREE.Vector3()).length() / 2, 0.5)
  const dist = r / Math.sin((sc.camera.fov * Math.PI) / 360) * 1.0
  const dir = sc.camera.position.clone().sub(sc.controlli.target)
  if (dir.lengthSq() < 1e-6) dir.set(1, 0.8, 1)
  dir.normalize()
  sc.controlli.target.copy(centro)
  sc.camera.position.copy(centro.clone().add(dir.multiplyScalar(dist)))
  sc.camera.near = Math.max(dist / 1000, 0.01); sc.camera.far = dist * 100
  sc.camera.updateProjectionMatrix()
  sc.controlli.update()
  disegna()
}

/** Inquadra le cose scelte nella pagina (elementi o strati); se non ce ne sono, tutto. */
export function inquadraScelti(): void {
  if (!ultimi) return inquadra()
  const sel = ultimi.sel
  const scelti = [...pezzi.values()].filter((p) => p.rif && (sel.has(`${p.rif.guid}|`) || (p.rif.strato !== undefined ? sel.has(`${p.rif.guid}|${p.rif.strato}`) : [...sel].some((k) => k.startsWith(`${p.rif!.guid}|`)))))
  inquadra(scelti.length ? scelti : undefined)
}

/** Le viste standard: dall'alto e assonometria. */
export function vista(dove: 'alto' | 'assonometria'): void {
  if (!sc) return
  const t = sc.controlli.target
  const d = sc.camera.position.distanceTo(t)
  if (dove === 'alto') sc.camera.position.set(t.x, t.y + d, t.z + d * 0.001)
  else sc.camera.position.set(t.x + d * 0.58, t.y + d * 0.58, t.z + d * 0.58)
  sc.controlli.update()
  disegna()
}

/** Un'immagine della vista (PNG), per una relazione o un verbale. */
export function immagine(): string | null {
  if (!sc) return null
  sc.renderer.render(sc.scena, sc.camera)
  return sc.renderer.domElement.toDataURL('image/png')
}
