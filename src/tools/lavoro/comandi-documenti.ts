/**
 * COMANDI — i documenti del lavoro: verbali dei tempi, atti di perizia, altri
 * atti. Ogni documento è facoltativo: si prepara solo quando lo si chiede, in
 * anteprima (PDF) o in Word da ritoccare. Nel lavoro privato restano solo gli
 * atti che servono anche fra privati.
 */
import { descrivi } from '../../shared/lavoro'
import { verbaleHTML, titoloVerbale } from '../contabilita/engine'
import { motoreOAvviso, stampaHtml } from './comandi-cantiere'
import { documentoPerizia, mostraDocumento, salvaEditabile } from './comandi-stampe'
import { L, aggiorna, toast } from './stato'

/** Un verbale: anteprima o Word. */
export async function lvDocAtto(id: string, formato = 'anteprima'): Promise<void> {
  const m = motoreOAvviso(); if (!m) return
  const v = m.verbali.find((x) => x.id === id); if (!v) return
  const titolo = `${titoloVerbale(m.appalto, v, m.verbali)}${v.data ? ` ${v.data}` : ''}`
  const html = verbaleHTML(m.appalto, v, m.partite, m.verbali)
  if (formato === 'docx' || formato === 'odt') { await salvaEditabile(html, titolo.replace(/[^\w.àèéìòù-]+/gi, '-'), formato); return }
  stampaHtml(titolo, html)
}

/** Un atto di perizia, dalla pagina dei documenti: anteprima o Word. */
export async function lvDocPerizia(revId: string, tipo: string, formato = 'anteprima'): Promise<void> {
  const r = L.revisioni.find((x) => x.id === revId && x.tipo === 'perizia'); if (!r) return
  const d = await documentoPerizia(r, tipo)
  if (!d) { toast('Gli atti della perizia si preparano dal contratto in poi'); return }
  await mostraDocumento(d, tipo, formato)
}

/** Motivazione e atto di approvazione di una perizia: testo, si scrive anche a perizia approvata. */
export function lvPz(revId: string, campo: string, testo: string): void {
  if (campo !== 'motivazione' && campo !== 'attoApprovazione') return
  aggiorna((l) => descrivi(l, revId, { [campo]: String(testo).trim() || undefined }))
}
