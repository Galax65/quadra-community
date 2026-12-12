import { describe, it, expect, afterEach } from 'vitest'
import * as lib from 'pdf-lib'
import { creaRegistroPdf, impostaFondoPdf, type FondoPdf } from '../../src/shared/stampa/registro-pdf'
import { leggiRichiesta } from '../../src/shared/lavoro'

/**
 * LA CARTA DELLO STUDIO SUI PDF DISEGNATI (computo, elenco prezzi, registri…):
 * il fondo con intestazione e piè va sotto ogni pagina, e i margini lasciano il
 * posto alla carta. Dati di prova inventati.
 */
const COLONNE = [
  { chiave: 'desc', etichetta: 'DESCRIZIONE', larghezza: 120 },
  { chiave: 'tot', etichetta: 'IMPORTO', larghezza: 40, allinea: 'destra' as const },
]
const righe = Array.from({ length: 400 }, (_, i) => ({ celle: { desc: `Voce di prova ${i + 1}`, tot: '1,00' } }))

async function fondo(): Promise<Uint8Array> {
  const d = await lib.PDFDocument.create()
  const p = d.addPage([595.28, 841.89])
  p.drawText('STUDIO DI PROVA', { x: 40, y: 800, size: 12, font: await d.embedFont(lib.StandardFonts.Helvetica) })
  return d.save()
}
/** Quanti XObject di pagina (il fondo incorporato) ha ogni pagina. */
async function fondiPerPagina(bytes: Uint8Array): Promise<number[]> {
  const doc = await lib.PDFDocument.load(bytes)
  return doc.getPages().map((p) => {
    const xo = p.node.Resources()?.lookupMaybe(lib.PDFName.of('XObject'), lib.PDFDict)
    return xo ? xo.keys().length : 0
  })
}

afterEach(() => impostaFondoPdf(null))

describe('registro-pdf sulla carta dello studio', () => {
  it('senza carta: nessun fondo', async () => {
    const r = await creaRegistroPdf(lib, { titolo: 'COMPUTO', colonne: COLONNE, colonnaRiporto: 'tot', colonnaEtichetta: 'desc', pdfa: false }, righe)
    expect((await fondiPerPagina(r.bytes)).every((n) => n === 0)).toBe(true)
  })

  it('con la carta: il fondo su ogni pagina, il titolo chiesto, margini più alti (più pagine)', async () => {
    const senza = await creaRegistroPdf(lib, { titolo: 'COMPUTO', colonne: COLONNE, colonnaRiporto: 'tot', colonnaEtichetta: 'desc', pdfa: false }, righe)
    const chiesti: string[] = []
    const pdf = await fondo()
    impostaFondoPdf(async (_w, _h, titolo): Promise<FondoPdf> => { chiesti.push(titolo); return { sopra: 55, sotto: 45, pdf } })
    const con = await creaRegistroPdf(lib, { titolo: 'COMPUTO', colonne: COLONNE, colonnaRiporto: 'tot', colonnaEtichetta: 'desc', pdfa: false }, righe)
    expect(chiesti).toEqual(['COMPUTO'])
    const n = await fondiPerPagina(con.bytes)
    expect(n.length).toBe(con.pagine)
    expect(n.every((x) => x >= 1)).toBe(true)
    expect(con.pagine).toBeGreaterThan(senza.pagine)
  })

  it('i byte del fondo che vengono da un\'altra finestra (l\'hub) si usano lo stesso', async () => {
    // in Quadra il PDF della carta lo fa la finestra principale: i suoi Uint8Array non sono
    // «instanceof Uint8Array» nell'iframe dello strumento, e pdf-lib li rifiutava (carta bianca)
    const { runInNewContext } = await import('node:vm')
    const nostro = await fondo()
    const straniero = runInNewContext('new Uint8Array(n)', { n: nostro.length }) as Uint8Array
    straniero.set(nostro)
    expect(straniero instanceof Uint8Array).toBe(false)
    const pagine: number[] = []
    impostaFondoPdf(async (): Promise<FondoPdf> => ({ sopra: 55, sotto: 45, numera: true, pdf: async (n) => { pagine.push(n); return straniero } }))
    const r = await creaRegistroPdf(lib, { titolo: 'COMPUTO', colonne: COLONNE, colonnaRiporto: 'tot', colonnaEtichetta: 'desc', pdfa: false }, righe)
    expect(pagine).toEqual([r.pagine])
    expect((await fondiPerPagina(r.bytes)).every((x) => x >= 1)).toBe(true)
  })

  it('un errore della carta non ferma la stampa; senzaCarta la salta', async () => {
    impostaFondoPdf(async () => { throw new Error('carta illeggibile') })
    const r = await creaRegistroPdf(lib, { titolo: 'COMPUTO', colonne: COLONNE, colonnaRiporto: 'tot', colonnaEtichetta: 'desc', pdfa: false }, righe)
    expect(r.pagine).toBeGreaterThan(0)
    let chiamata = false
    impostaFondoPdf(async () => { chiamata = true; return null })
    await creaRegistroPdf(lib, { titolo: 'COMPUTO', colonne: COLONNE, colonnaRiporto: 'tot', colonnaEtichetta: 'desc', pdfa: false, senzaCarta: true }, righe)
    expect(chiamata).toBe(false)
  })
})

describe('la stampa chiesta da Documenti porta l\'elaborato', () => {
  it('codice e titolo dell\'elaborato passano; un elaborato malformato si ignora', () => {
    expect(leggiRichiesta({ cosa: 'stampa', id: 'x', revisione: 'r1', tipo: 'computo', titolo: 'F2 — Computo', elaborato: { codice: 'F2', titolo: 'Computo' } }))
      .toMatchObject({ elaborato: { codice: 'F2', titolo: 'Computo' } })
    expect(leggiRichiesta({ cosa: 'stampa', id: 'x', revisione: 'r1', tipo: 'computo', titolo: 'Computo', elaborato: 'F2' })).not.toHaveProperty('elaborato')
  })
})
