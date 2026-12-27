/**
 * I CORRISPETTIVI IN LAVORO: pagina e comandi stanno in shared/lavoro
 * (parcelle-pagina.ts e parcelle-comandi.ts); qui si collegano allo stato di Lavoro.
 */
import { comandiParcelleLavoro } from '../../shared/lavoro/parcelle-comandi'
import { paginaCorrispettivi as pagina } from '../../shared/lavoro/parcelle-pagina'
import { portaParcellaNelQE } from '../../shared/lavoro'
import { L, aggiorna, oggi, render, toast } from './stato'
import { CON_DOCUMENTI } from './ponte-documenti'
import { stampaHtml } from './comandi-cantiere'

const { corrente, vista, comandi } = comandiParcelleLavoro({ lavoro: () => L, cambia: aggiorna, portaNelQE: (id, rev, msg) => { aggiorna((l) => portaParcellaNelQE(l, id, rev), msg) }, stampa: (t, h) => stampaHtml(t, h), render, toast, oggi })
export const { lvCoApri, lvCoVista, lvCoNuova, lvCoCopia, lvCoDefinisci, lvCoRiapri, lvCoSet, lvCoOpera, lvCoOperaNuova, lvCoOperaTogli, lvCoPrest, lvCoCella, lvCoQ, lvCoTipiche, lvCoStampa, lvCoRigaNuova, lvCoRiga, lvCoRigaTogli, lvCo140Opera, lvCo140Prest, lvCo140Tipiche, lvCoCtuRiga, lvCoCtuRigaNuova, lvCoCtuRigaTogli, lvCoCtuSpesa, lvCoCtuSpesaNuova, lvCoCtuSpesaTogli, lvCoTogli, lvCoFonte, lvCoCategoria, lvCoQE, lvCoDaFile } = comandi

/** La pagina com'è adesso. */
export function paginaCorrispettivi(): string {
  return pagina(L, corrente(), vista(), CON_DOCUMENTI)
}
