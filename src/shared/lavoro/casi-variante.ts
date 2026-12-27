/**
 * I CASI IN CUI UNA VARIANTE È AMMESSA (art. 120 D.Lgs. 36/2023, letto il 26/12/2026):
 * il comma e la lettera, scelti nella perizia e citati nella relazione e nella
 * sottomissione. La ragione nel concreto resta la motivazione, scritta da chi firma.
 * La sostituzione del contraente (comma 1 lett. d) non è una variante dei lavori: non c'è.
 *
 * Il limite proprio del caso (50% per il comma 1 lett. b e c, 15% per il comma 3) è
 * uno di quelli di limiti-modifiche.ts.
 *
 * PURO. Gli id finiscono nei file .quadra: non si rinominano.
 */
import { type ControlloModifica, controlliArt120 } from './limiti-modifiche'

export const CASI_VARIANTE = [
  { id: '1a', norma: 'comma 1, lettera a)', perche: 'modifica prevista in clausole chiare, precise e inequivocabili dei documenti di gara iniziali' },
  { id: '1b', norma: 'comma 1, lettera b)', perche: 'lavori supplementari, non previsti nell\'appalto iniziale, per i quali cambiare contraente è impraticabile per motivi economici o tecnici, o comporta notevoli disagi o un sostanziale incremento dei costi', limite: 'cinquanta' },
  { id: '1c1', norma: 'comma 1, lettera c), numero 1)', perche: 'circostanze imprevedibili: nuove disposizioni di legge o regolamento, o provvedimenti sopravvenuti di autorità o enti preposti alla tutela di interessi rilevanti', limite: 'cinquanta' },
  { id: '1c2', norma: 'comma 1, lettera c), numero 2)', perche: 'circostanze imprevedibili: eventi naturali straordinari e imprevedibili, o casi di forza maggiore, che incidono sui beni oggetto dell\'intervento', limite: 'cinquanta' },
  { id: '1c3', norma: 'comma 1, lettera c), numero 3)', perche: 'circostanze imprevedibili: rinvenimenti imprevisti, o non prevedibili con la dovuta diligenza nella fase di progettazione', limite: 'cinquanta' },
  { id: '1c4', norma: 'comma 1, lettera c), numero 4)', perche: 'circostanze imprevedibili: difficoltà di esecuzione per cause geologiche, idriche e simili, non prevedibili con le conoscenze disponibili al momento della progettazione', limite: 'cinquanta' },
  { id: '3', norma: 'comma 3', perche: 'modifica di valore inferiore sia alla soglia europea dell\'articolo 14 sia al 15 per cento del valore iniziale del contratto', limite: 'quindici' },
  { id: '7a', norma: 'commi 5 e 7, lettera a)', perche: 'modifica non sostanziale, entro il quadro economico, che assicura risparmi da usare in compensazione di aumenti dei costi' },
  { id: '7b', norma: 'commi 5 e 7, lettera b)', perche: 'modifica non sostanziale, entro il quadro economico, che realizza soluzioni equivalenti o migliorative in termini economici, tecnici o di tempi' },
  { id: '7c', norma: 'commi 5 e 7, lettera c)', perche: 'modifica non sostanziale: interventi disposti dal direttore dei lavori per risolvere questioni tecniche emerse nell\'esecuzione, finanziabili con le risorse del quadro economico' },
] as const satisfies readonly { id: string; norma: string; perche: string; limite?: ControlloModifica['id'] }[]

export type CasoVariante = (typeof CASI_VARIANTE)[number]['id']
export const casoVariante = (id: unknown): (typeof CASI_VARIANTE)[number] | undefined => CASI_VARIANTE.find((c) => c.id === id)
export const eCasoVariante = (id: unknown): id is CasoVariante => !!casoVariante(id)

/** Per l'elenco: «comma 3 — modifica di valore…». */
export const etichettaCaso = (c: (typeof CASI_VARIANTE)[number]): string => `${c.norma} — ${c.perche.length > 90 ? `${c.perche.slice(0, 90).replace(/[\s,:;]+\S*$/, '')}…` : c.perche}`
/** «articolo 120, comma 3, del D.Lgs. 36/2023 (modifica di…)»: come si cita negli atti. */
export const citaCaso = (id: unknown): string => { const c = casoVariante(id); return c ? `articolo 120, ${c.norma}, del D.Lgs. 36/2023 (${c.perche})` : '' }

/** Il limite proprio del caso scelto, se la perizia lo supera. */
export function limiteDelCaso(id: unknown, originario: number, prima: number, dopo: number): ControlloModifica | null {
  const c = casoVariante(id)
  return c && 'limite' in c ? controlliArt120(originario, prima, dopo).find((x) => x.id === c.limite && x.superato) ?? null : null
}
