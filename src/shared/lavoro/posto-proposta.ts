/**
 * DOVE VA A FINIRE una voce proposta: categoria, WBS, oneri della sicurezza. Si dice
 * prima di accettarla, anche quando l'assistente non l'ha indicato, perché una voce
 * fuori dalle categorie (o la sicurezza finita tra i lavori) poi va cercata.
 */
import { strutturaDi, type Revisione } from './modello'
import type { FonteProposta, PropostaVoce } from './proposte'

export interface PostoProposta {
  categoria?: string
  /** La categoria non c'è ancora nel computo: accettando la voce nasce. */
  categoriaNuova?: true
  wbs?: string
  wbsNome?: string
  wbsNuova?: true
  sicurezza: boolean
  /** Il computo usa le categorie (o la WBS) e la proposta non ne dice una. */
  manca: ('categoria' | 'WBS')[]
}

export function postoProposta(r: Revisione, v: PropostaVoce, fonte?: FonteProposta): PostoProposta {
  const st = strutturaDi(r)
  const categorie = [...st.dichiarate, ...r.voci.map((x) => x.categoria ?? '')].filter(Boolean)
  const wbs = new Set([...Object.keys(st.wbsNodi), ...r.voci.map((x) => x.wbs ?? '')].filter(Boolean))
  const c = v.categoria, w = v.wbs
  const nome = w ? st.wbsNodi[w] : undefined
  return {
    ...(c ? { categoria: c, ...(categorie.some((x) => x === c || x.startsWith(`${c} · `)) ? {} : { categoriaNuova: true as const }) } : {}),
    ...(w ? { wbs: w, ...(nome ? { wbsNome: nome } : {}), ...(wbs.has(w) ? {} : { wbsNuova: true as const }) } : {}),
    sicurezza: v.sicurezza ?? (fonte?.tipo === 'elenco' && !v.analisi && !!fonte.articolo.sicurezza),
    manca: [...(!c && categorie.length ? ['categoria' as const] : []), ...(!w && wbs.size ? ['WBS' as const] : [])],
  }
}
