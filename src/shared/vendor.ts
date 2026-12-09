/**
 * Loader runtime delle librerie in `vendor/` (xlsx, jszip, pdf, pdf-lib, fontkit).
 * Restano file ESTERNI caricati a runtime (non inglobati nel bundle singlefile),
 * per preservare il funzionamento offline. Ogni libreria viene iniettata una sola
 * volta: la cache delle Promise rende `loadScript` idempotente.
 */

/** Funzione che inietta effettivamente lo script (sostituibile nei test). */
export type Injector = (src: string) => Promise<void>

const cache = new Map<string, Promise<void>>()

/** Iniezione reale via <script> (path relativo, async=false per preservare l'ordine). */
const domInject: Injector = src => new Promise<void>((resolve, reject) => {
  try {
    const s = document.createElement('script')
    s.src = src
    s.async = false
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('vendor load failed: ' + src))
    document.head.appendChild(s)
  } catch (e) {
    reject(e instanceof Error ? e : new Error(String(e)))
  }
})

/** Carica uno script di vendor una sola volta (chiamate ripetute riusano la Promise). */
export function loadScript(src: string, inject: Injector = domInject): Promise<void> {
  let p = cache.get(src)
  if (!p) { p = inject(src); cache.set(src, p) }
  return p
}

/** Svuota la cache del loader (solo per i test). */
export function _resetVendorCache(): void { cache.clear() }

/** Se la libreria è già sulla pagina non c'è niente da caricare (vale anche nei test). */
function giaPresente(globale: string): boolean {
  return typeof (globalThis as unknown as Record<string, unknown>)[globale] !== 'undefined'
}
export const loadXLSX = (inject?: Injector): Promise<void> => giaPresente('XLSX') ? Promise.resolve() : loadScript('vendor/xlsx.full.min.js', inject)
export const loadJSZip = (inject?: Injector): Promise<void> => giaPresente('JSZip') ? Promise.resolve() : loadScript('vendor/jszip.min.js', inject)
/**
 * pdf-lib, e con lui fontkit: senza fontkit i caratteri non si incorporano e
 * i PDF non possono essere PDF/A (stampa/pdfa.ts). Se fontkit non si carica, si
 * stampa lo stesso con i caratteri standard: meglio un PDF non da conservazione
 * che nessun PDF.
 */
export const loadPdfLib = async (inject?: Injector): Promise<void> => {
  await loadScript('vendor/pdf-lib.min.js', inject)
  await loadScript('vendor/fontkit.min.js', inject).catch(() => undefined)
}
/**
 * pdf.js (Mozilla): disegna le pagine di un PDF in un <canvas>. Serve all'anteprima
 * di stampa, che così non dipende dal visore PDF del browser — nell'app desktop su
 * Mac il visore lasciava il riquadro bianco. Il worker è nello stesso vendor/; se
 * non parte, pdf.js lavora nel thread principale (più lento, ma funziona).
 */
export const loadPdfJs = async (inject?: Injector): Promise<void> => {
  if (!giaPresente('pdfjsLib')) await loadScript('vendor/pdf.min.js', inject)
  const lib = (globalThis as unknown as { pdfjsLib?: { GlobalWorkerOptions: { workerSrc: string } } }).pdfjsLib
  if (lib && !lib.GlobalWorkerOptions.workerSrc) lib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'
}
/**
 * Il visore IFC: three.js + web-ifc (vendor/visore-ifc.min.js, globale
 * QuadraVisoreLib) e il motore WebAssembly di web-ifc in base64
 * (vendor/web-ifc-wasm.js, globale QuadraWebIfcWasm). Pesano qualche MB: si
 * caricano solo quando si apre la vista 3D. Li costruisce `npm run vendor:visore`.
 */
export const loadVisoreIfc = async (inject?: Injector): Promise<void> => {
  if (!giaPresente('QuadraVisoreLib')) await loadScript('vendor/visore-ifc.min.js', inject)
  if (!giaPresente('QuadraWebIfcWasm')) await loadScript('vendor/web-ifc-wasm.js', inject)
}
