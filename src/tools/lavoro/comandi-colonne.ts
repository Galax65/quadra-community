/** COMANDI — le colonne del computo e del libretto: quali si vedono (shared/griglia/colonne.ts). */
import { COLONNE_MISURA, FASE_PROGETTO, FASE_SAL, nascondibili, nascosteDi, salvaNascoste, type IdColonna, type StrutturaFase } from '../../shared/griglia'
import { apriMenuContestuale } from '../../shared/ui/components/menu'
import { av, render } from './stato'

/** Il menu delle colonne: un clic toglie o rimette. Dal tasto destro sull'intestazione o da «⋯ Altro». */
export function lvColonne(ev?: MouseEvent): void {
  ev?.preventDefault(); ev?.stopPropagation()
  const f: StrutturaFase = av() ? FASE_SAL : FASE_PROGETTO
  const via = new Set(nascosteDi(f))
  const scrivi = (ids: Iterable<IdColonna>): void => { salvaNascoste(f, [...ids]); render() }
  const misure = COLONNE_MISURA.map((c) => c.id)
  const nome = (id: IdColonna): string => { const c = f.colonne.find((x) => x.id === id)!; return c.aiuto && misure.includes(id) ? `${c.titolo} · ${c.aiuto.split(' (')[0]!.toLowerCase()}` : c.titolo }
  const b = ev && ev.clientX ? null : document.querySelector('.ehb-testata__altro')?.getBoundingClientRect()
  apriMenuContestuale(b ? b.right : ev?.clientX ?? 0, b ? b.bottom + 4 : ev?.clientY ?? 0, [
    ...nascondibili(f).map((id) => ({
      etichetta: `${via.has(id) ? '☐' : '☑'} ${nome(id)}`, titolo: via.has(id) ? 'Mostra la colonna' : 'Nascondi la colonna: i dati e i conti restano',
      azione: () => { if (via.has(id)) via.delete(id); else via.add(id); scrivi(via) },
    })),
    ...(via.size ? ['sep' as const, { etichetta: 'Mostrale tutte', azione: () => scrivi([]) }] : []),
  ], { titolo: 'Colonne a schermo' })
}
