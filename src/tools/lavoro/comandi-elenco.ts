/** L'elenco dei lavori nella pagina iniziale (elenco-studio.ts): chiederlo all'hub, cercare, segnare chiuso. */
import { sendToHub, type LavoroStudio } from '../../shared/bus'
import { righeElenco, SENZA_FILTRI, type ElencoStudio, type FiltriElenco } from './elenco-studio'
import { CON_DOCUMENTI } from './ponte-documenti'
import { $, render } from './stato'

export interface ElencoArrivato { lavori: LavoroStudio[]; letto: number | null; inLettura?: boolean; ferma?: boolean; troppi?: boolean; errore?: string }
let studio: ElencoStudio | null = null
let filtri: FiltriElenco = { ...SENZA_FILTRI }
let chiesto = 0

export const elencoStudio = (): ElencoStudio | null => studio && { ...studio, filtri }
const ridisegna = (): void => {
  const el = $('lv-elenco'), s = elencoStudio(); if (!el || !s) return
  const alto = el.querySelector('.lv-recenti')?.scrollTop ?? 0
  el.innerHTML = righeElenco(s)
  const ul = el.querySelector('.lv-recenti'); if (ul) ul.scrollTop = alto
}

/** Lo si rilegge arrivando sulla pagina iniziale, tornando sulla finestra, e ogni minuto finché la si guarda. */
export function chiediElenco(): void {
  if (!CON_DOCUMENTI || Date.now() - chiesto < 3000) return
  chiesto = Date.now()
  sendToHub({ type: 'app:elenco-lavori' })
}
const seSiGuarda = (): void => { if (document.querySelector('.lv-riprendi') && document.visibilityState === 'visible') chiediElenco() }
if (CON_DOCUMENTI && typeof window !== 'undefined') { window.addEventListener('focus', seSiGuarda); setInterval(seSiGuarda, 60000) }

export function arrivaElenco(m: ElencoArrivato, paginaIniziale: () => boolean): void {
  if (m.errore) return // resta l'ultimo elenco, o i recenti
  if (m.inLettura && studio && !studio.inLettura) { studio = { ...studio, inLettura: true }; return } // quello che si vede è già più fresco
  studio = { lavori: m.lavori, letto: m.letto, inLettura: m.inLettura, ferma: m.ferma, troppi: m.troppi, filtri }
  if (!paginaIniziale()) return
  if ($('lv-elenco') && studio.lavori.length) ridisegna(); else render()
}
export function lvLavoriCerca(che: keyof FiltriElenco, valore: string): void { filtri = { ...filtri, [che]: valore }; ridisegna() }
export function lvLavoriChiuso(percorso: string, chiuso: boolean): void { sendToHub({ type: 'app:elenco-lavori', percorso, chiuso }) }
