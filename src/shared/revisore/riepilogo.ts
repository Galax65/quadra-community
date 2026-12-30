/**
 * I CONTROLLI IN BREVE: quanti sono, detti a parole, e il riepilogo che si vede prima di
 * chiudere una revisione o di emettere. Lo usano Lavoro e Documenti. Modulo PURO.
 */
import type { Controllo, Trovato } from '../lavoro/controlli'
import type { Lavoro } from '../lavoro/modello'
import type { LivelloRegola } from './regole'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

/** Ogni livello ha una forma e una parola sue: non solo un colore. */
export const SEGNO: Record<LivelloRegola, { icona: string; titolo: string; breve: string }> = {
  errore: { icona: '✕', titolo: 'Da correggere', breve: 'da correggere' },
  avviso: { icona: '⚠', titolo: 'Da guardare', breve: 'da guardare' },
  nota: { icona: 'ℹ', titolo: 'Promemoria', breve: 'promemoria' },
}

/** «2 da correggere · 5 da guardare»; i promemoria solo se si chiedono, o se c'è solo quello. */
export function inBreve(cc: Pick<Trovato, 'livello'>[], conNote = false): string {
  const n = (l: LivelloRegola): number => cc.filter((c) => c.livello === l).length
  const parti = (['errore', 'avviso'] as const).filter((l) => n(l)).map((l) => `${n(l)} ${SEGNO[l].breve}`)
  if (n('nota') && (conNote || !parti.length)) parti.push(`${n('nota')} promemoria`)
  return parti.join(' · ') || 'niente da segnalare'
}

/** I controlli che contano per una tappa: i suoi e quelli del lavoro, non quelli di un'altra revisione o di un altro SAL. */
export function controlliPer(l: Lavoro, id: string, cc: Controllo[]): Controllo[] {
  const altre = new Set([...l.revisioni, ...l.avanzamenti].map((x) => x.id).filter((x) => x !== id))
  return cc.filter((c) => !c.dove || !altre.has(c.dove))
}

const QUANTI = 8
/** Il riepilogo nella finestra: quanti, i primi, e che si può andare avanti lo stesso. Niente se non c'è niente da correggere né da guardare. */
export function riepilogoHtml(cc: Pick<Trovato, 'livello' | 'testo'>[], azione: string, senzaPrezzario = false): string {
  const vv = cc.filter((c) => c.livello !== 'nota')
  const nota = senzaPrezzario ? ' I prezzi non sono ancora stati confrontati col prezzario.' : ''
  if (!vv.length) return `<p class="lv-nota" data-riepilogo="0">✓ I controlli non hanno trovato niente da correggere né da guardare.${nota}</p>`
  return `<div class="ehb-riepilogo" data-riepilogo="${vv.length}">
    <p><b>Controlli aperti: ${esc(inBreve(vv))}</b></p>
    <ul>${vv.slice(0, QUANTI).map((c) => `<li><span title="${SEGNO[c.livello].titolo}">${SEGNO[c.livello].icona}</span> ${esc(c.testo)}</li>`).join('')}${vv.length > QUANTI ? `<li>e altri ${vv.length - QUANTI}</li>` : ''}</ul>
    <p>${esc(azione)}${nota}</p></div>`
}
