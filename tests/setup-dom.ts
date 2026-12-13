/**
 * Documenti legge i Word guidati con il DOMParser del browser; anche il PSC e
 * il fascicolo di Quadra passano da lì (src/shared/documenti/blocchi-guidati.ts).
 * Nei test che girano in Node il DOMParser non c'è: si usa quello di xmldom.
 */
import { DOMParser } from '@xmldom/xmldom'

if (typeof globalThis.DOMParser === 'undefined') (globalThis as { DOMParser?: unknown }).DOMParser = DOMParser
