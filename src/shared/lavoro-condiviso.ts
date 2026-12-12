/**
 * IL LAVORO IN PIÙ PERSONE — le parti pure che servono all'hub e ai tool.
 *
 * Il blocco vero (il file accanto al .quadra, il battito) lo tiene il guscio
 * desktop (blocco.js, main.js); qui c'è solo come lo si racconta a chi apre un
 * lavoro che un collega ha già in modifica.
 */

/** Il blocco come lo vede chi lo trova: chi, su quale computer, da quando. */
export interface BloccoAltrui {
  chi?: string
  computer?: string
  da?: string
}

const due = (n: number) => String(n).padStart(2, '0')

/** «oggi alle 10:32», «ieri alle 18:05», «il 03/12/2026 alle 09:00». */
export function quandoDetto(iso: string | undefined, ora: Date = new Date()): string {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  const alle = `alle ${due(d.getHours())}:${due(d.getMinutes())}`
  const giorno = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`
  if (giorno(d) === giorno(ora)) return `oggi ${alle}`
  const ieri = new Date(ora); ieri.setDate(ieri.getDate() - 1)
  if (giorno(d) === giorno(ieri)) return `ieri ${alle}`
  return `il ${due(d.getDate())}/${due(d.getMonth() + 1)}/${d.getFullYear()} ${alle}`
}

/** «Mario Rossi, sul computer STUDIO-2, da oggi alle 10:32». */
export function chiLoTiene(b: BloccoAltrui | null | undefined, ora: Date = new Date()): string {
  if (!b) return 'un altro'
  const chi = (b.chi || '').trim() || 'un altro'
  const dove = (b.computer || '').trim() ? `, sul computer ${b.computer!.trim()}` : ''
  const quando = quandoDetto(b.da, ora)
  return `${chi}${dove}${quando ? `, da ${quando}` : ''}`
}
