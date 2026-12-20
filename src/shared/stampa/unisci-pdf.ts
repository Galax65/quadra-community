/**
 * LA COPERTINA DI QUADRA SOPRA UN PDF FATTO ALTROVE, IN UN FILE SOLO, E SE SI PUÒ PDF/A.
 *
 * Le relazioni specialistiche, i calcoli, il PSC scritto con un altro programma arrivano
 * come PDF. Nell'emissione escono come un unico PDF: la copertina con i dati del lavoro,
 * e dietro le pagine del file.
 *
 * Il PDF/A-2b (pdfa.ts) chiede soprattutto che i caratteri siano DENTRO il file. Quelli
 * della copertina (Chromium) lo sono; quelli del file esterno dipendono da chi l'ha fatto:
 * Word, LibreOffice e i programmi CAD di norma li incorporano. Se ci sono, il file unito
 * riceve metadati XMP, intento di output sRGB e identificativo, ed è PDF/A-2b. Se manca
 * anche un solo carattere, o ci sono colori CMYK (il profilo è sRGB), JavaScript o file
 * allegati, resta un PDF normale e `motivo` dice perché: dichiararlo PDF/A sarebbe falso.
 * Per una conversione vera di quei file serve uno strumento come Ghostscript.
 *
 * PURO: pdf-lib lo passa chi chiama (window.PDFLib, o il modulo nei test).
 */
import { rendiPdfA, salvaPdfA } from './pdfa'

type Lib = any // pdf-lib

export interface PdfUnito { bytes: Uint8Array; pagine: number; pdfa: boolean; motivo?: string }

/** Perché il documento non può dirsi PDF/A-2b, o null. Guarda caratteri, colori, script, allegati. */
export function motivoNonPdfA(doc: any, lib: Lib): string | null {
  const { PDFName, PDFDict, PDFArray, PDFRef } = lib
  const ctx = doc.context
  const risolvi = (x: unknown): any => (x instanceof PDFRef ? ctx.lookup(x) : x)
  const nome = (d: any, k: string): string | undefined => { const v = risolvi(d.get(PDFName.of(k))); return v ? String(v).replace(/^\//, '') : undefined }
  const senza: string[] = []
  let cmyk = false
  for (const [, obj] of ctx.enumerateIndirectObjects()) {
    const d = obj instanceof PDFDict ? obj : obj?.dict instanceof PDFDict ? obj.dict : null
    if (!d) continue
    const tipo = nome(d, 'Type')
    const sotto = nome(d, 'Subtype')
    if (tipo === 'Font' && sotto && sotto !== 'Type3' && sotto !== 'Type0') {
      const fd = risolvi(d.get(PDFName.of('FontDescriptor')))
      const dentro = fd instanceof PDFDict && ['FontFile', 'FontFile2', 'FontFile3'].some((k) => fd.has(PDFName.of(k)))
      if (!dentro) senza.push(nome(d, 'BaseFont') || 'senza nome')
    }
    if (sotto === 'Image' && nome(d, 'ColorSpace') === 'DeviceCMYK') cmyk = true
  }
  const nomi = risolvi(doc.catalog.get(PDFName.of('Names')))
  const js = nomi instanceof PDFDict && nomi.has(PDFName.of('JavaScript'))
  const allegati = nomi instanceof PDFDict && nomi.has(PDFName.of('EmbeddedFiles'))
  const aa = doc.catalog.has(PDFName.of('AA')) || doc.catalog.has(PDFName.of('OpenAction')) && risolvi(doc.catalog.get(PDFName.of('OpenAction'))) instanceof PDFDict
  if (senza.length) return `caratteri non incorporati (${[...new Set(senza)].slice(0, 4).join(', ')}${new Set(senza).size > 4 ? '…' : ''})`
  if (cmyk) return 'immagini in CMYK'
  if (js || aa) return 'contiene JavaScript o azioni automatiche'
  if (allegati) return 'contiene file allegati'
  void PDFArray
  return null
}

/**
 * Unisce i PDF nell'ordine (la copertina per prima). Un file che pdf-lib non apre
 * (cifrato, rotto) fa fallire: lo si dice a chi emette.
 */
export async function unisciPdf(lib: Lib, parti: Uint8Array[], titolo: string, data = new Date()): Promise<PdfUnito> {
  const doc = await lib.PDFDocument.create()
  for (const p of parti) {
    // i file letti dall'app arrivano da un'altra finestra (Documenti è in un riquadro): il loro
    // Uint8Array non è «instanceof» di questa, e pdf-lib li rifiuta. Una copia di qui sì.
    const src = await lib.PDFDocument.load(new Uint8Array(p), { updateMetadata: false })
    const pagine = await doc.copyPages(src, src.getPageIndices())
    for (const pg of pagine) doc.addPage(pg)
  }
  const motivo = motivoNonPdfA(doc, lib)
  if (motivo) {
    doc.setTitle(titolo)
    return { bytes: await doc.save(), pagine: doc.getPageCount(), pdfa: false, motivo }
  }
  rendiPdfA(doc, lib, { titolo, creatore: 'Quadra', produttore: 'Quadra (pdf-lib)', data })
  return { bytes: await salvaPdfA(doc), pagine: doc.getPageCount(), pdfa: true }
}

/** Un file PDF dal nome o dalla firma «%PDF-». */
export const ePdf = (nome: string, dati?: Uint8Array | null): boolean =>
  /\.pdf$/i.test(nome) || (!!dati && dati.length > 4 && String.fromCharCode(...dati.slice(0, 5)) === '%PDF-')
