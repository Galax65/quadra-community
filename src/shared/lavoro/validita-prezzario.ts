/**
 * LA VALIDITÀ DEI PREZZARI REGIONALI (All. I.14 art. 4 cc. 2 e 3 D.Lgs. 36/2023): cessano il 31
 * dicembre e si possono usare fino al 30 giugno dell'anno dopo per i progetti a base di gara
 * approvati entro quel giorno; conta la data dell'atto di approvazione. Una Regione può prorogare il
 * suo prezzario: la proroga si scrive nei dati del lavoro, Quadra non la conosce da sé.
 *
 * Senza la data di approvazione si guarda oggi, se chi chiama lo dice. Vale per il lavoro pubblico e
 * per i computi di progetto ancora aperti. Modulo PURO.
 */
import type { Trovato } from './controlli'
import { anno4 } from './controllo-prezzario'
import { leggiData } from './campi-lavoro'
import { sigla, type Lavoro, type Revisione } from './modello'

/** L'ultima data valida scritta in un testo: «D.G. n. 12 del 10/03/2026». */
export function dataNelTesto(t?: string): Date | null {
  const tutte = [...String(t ?? '').matchAll(/(?<!\d)(\d{1,2})[/.](\d{1,2})[/.](\d{4})(?!\d)/g)].map((m) => leggiData(`${m[1]}/${m[2]}/${m[3]}`)).filter((d): d is Date => !!d)
  return tutte.length ? tutte[tutte.length - 1]! : null
}
const scritta = (d: Date): string => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`

export type Validita = 'valido' | 'transitorio' | 'scaduto'
/** Un prezzario di quell'anno, il giorno `quando`. Con una proroga vale fino a lì. */
export function validitaPrezzario(anno: number, quando: Date, proroga?: Date | null): Validita {
  const fine = new Date(anno, 11, 31), giugno = new Date(anno + 1, 5, 30)
  const piena = proroga && proroga > fine ? proroga : fine
  return quando <= piena ? 'valido' : quando <= giugno ? 'transitorio' : 'scaduto'
}

/** Listini e tariffe che non sono di una Regione: l'art. 4 non parla di loro. */
const NON_REGIONALE = /\b(rfi|anas|dei|listino|cratere)\b/i
/** Gli anni dei prezzari regionali da cui il computo prende i prezzi; se gli articoli non lo dicono, quello dei dati generali. */
function anniUsati(l: Lavoro, r: Revisione): number[] {
  const usati = new Set(r.voci.map((v) => v.articolo)), pz = new Map(l.prezzari.map((p) => [p.id, p]))
  const aa = r.articoli.filter((a) => usati.has(a.id) && a.origine === 'prezzario')
  if (!aa.length) return []
  const citati = [...new Set(aa.map((a) => a.prezzario).filter((x): x is string => !!x))].map((id) => pz.get(id)).filter((p) => !!p)
  const anni = citati.length
    ? citati.filter((p) => p.regione && !NON_REGIONALE.test(`${p.regione} ${p.nome}`)).map((p) => anno4(p.anno))
    : NON_REGIONALE.test(l.dati.prezzario ?? '') ? [] : [anno4(l.dati.prezzario)]
  return [...new Set(anni.filter(Boolean).map(Number))].sort()
}

export function controlliValidita(l: Lavoro, r: Revisione, oggi?: Date): Trovato[] {
  if (l.contabilita?.privato || l.revisioni.some((x) => x.tipo === 'contratto')) return []
  const approvato = dataNelTesto(l.contabilita?.approvazioneProgetto), quando = approvato ?? oggi
  if (!quando) return []
  const proroga = dataNelTesto(l.contabilita?.prorogaPrezzario)
  return anniUsati(l, r).flatMap((anno): Trovato[] => {
    const v = validitaPrezzario(anno, quando, proroga)
    if (v === 'valido' || (v === 'transitorio' && approvato)) return []
    const giugno = `30/06/${anno + 1}`, comune = { area: 'computo', dove: r.id, che: String(anno), dati: `${anno} ${v} ${approvato ? scritta(approvato) : ''}`.trim() } as const
    return [v === 'transitorio'
      ? { ...comune, regola: 'prezzi.prezzario-in-scadenza', livello: 'nota', testo: `${sigla(r.numero)}: il prezzario ${anno} si può usare solo se il progetto è approvato entro il ${giugno}.` }
      : { ...comune, regola: 'prezzi.prezzario-scaduto', livello: 'avviso', testo: `${sigla(r.numero)}: il prezzario ${anno} non è più utilizzabile: ${approvato ? `il progetto è approvato il ${scritta(approvato)}, dopo il ${giugno}` : `il termine per approvare il progetto era il ${giugno}`}.` }]
  })
}
