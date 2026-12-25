/**
 * Una stampa in Word o OpenDocument, scaricata. Il Word esce sulla carta intestata dello studio, se
 * c'è; l'OpenDocument resta sul foglio di Quadra. Lo usano Lavoro e Corrispettivi.
 */
import { esportaEditabile } from '../doc/fascicolo'
import { salvaFile } from '../ui/scarica'
import { loadJSZip } from '../vendor'
import { wordSuCarta } from './carta-studio'

/** Salva il file e dice che cosa ha fatto (il messaggio da mostrare). */
export async function salvaEditabile(html: string, nome: string, formato: 'docx' | 'odt'): Promise<string> {
  await loadJSZip()
  const JSZip = (window as unknown as { JSZip: never }).JSZip
  const dati = await esportaEditabile(html, formato, JSZip)
  const suCarta = formato === 'docx' ? await wordSuCarta(dati, { 'elaborato.titolo': nome }).catch(() => null) : null
  salvaFile(`${nome}.${formato}`, suCarta ? new Blob([suCarta as BlobPart], { type: dati.type }) : dati)
  return `${nome}.${formato}: salvato${suCarta ? ' sulla carta intestata dello studio' : ''}`
}
