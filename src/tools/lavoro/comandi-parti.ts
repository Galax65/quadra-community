/**
 * LE PARTI DEL FILE (shared/lavoro/parti.ts): la scelta della pagina iniziale e «＋ Aggiungi a questo
 * file…» della barra laterale. Spegnere una parte la nasconde: se ha dei dati lo si dice prima.
 */
import { type Parte, PARTI, SCELTE_FILE, apreCon, cambiaRuolo, contenutoParte, haParte, impostaContabilita, impostaParti, incaricoDi, nomeParte, normalizzaParti, partiDi, partiNascoste } from '../../shared/lavoro'
import { openModal } from '../../shared/ui/components/modal'
import { finestra, spunta } from './finestre'
import { apri } from './main'
import { CON_DOCUMENTI } from './ponte-documenti'
import { L, aggiorna, corrente, toast } from './stato'

const qui = PARTI.filter((p) => CON_DOCUMENTI || p.id !== 'documenti')

/** Dalla pagina iniziale: si sceglie, e la pagina offre solo quello che serve. I corrispettivi si aprono subito. */
export function lvScegliParti(id: string): void {
  const s = SCELTE_FILE.find((x) => x.id === id); if (!s) return
  aggiorna((l) => impostaParti(l, s.parti))
  if (id === 'corrispettivi') apri(apreCon(L))
}

/** Per la barra laterale: null finché il file è vuoto e non si è scelto niente. */
export function testaParti(): { scelte: Parte[] | null; nascoste: string[]; tutte: boolean } | null {
  const s = partiDi(L)
  if (!s && !L.revisioni.length && !L.dati.oggetto && !L.parcelle?.length) return null
  return { scelte: s ? [...s] : null, nascoste: partiNascoste(L).map(nomeParte), tutte: qui.every((p) => haParte(L, p.id)) }
}

/** «＋ Aggiungi a questo file…». `conDocumenti`: Documenti ha già dei dati (lo sa l'hub). */
export async function lvParti(conDocumenti: boolean): Promise<void> {
  const v = await finestra('Che cosa ti serve in questo file', `
    <p class="lv-nota">Si vedono solo le parti accese. Spegnerne una non cancella niente: i suoi dati restano nel file e tornano riaccendendola.</p>
    ${qui.map((p) => spunta(p.id, `${p.nome} — ${p.nota}`, haParte(L, p.id))).join('')}`, 'Applica')
  if (!v) return
  const scelte = qui.filter((p) => v[p.id]).map((p) => p.id)
  if (!scelte.length) { toast('Almeno una parte serve: il file resta com\'era'); return }
  // la contabilità porta il computo, e il computo i corrispettivi: si guarda la scelta com'è davvero
  const dopo = new Set(normalizzaParti(scelte) ?? PARTI.map((p) => p.id))
  const via = qui.filter((p) => haParte(L, p.id) && !dopo.has(p.id))
    .map((p) => [p, p.id === 'documenti' ? (conDocumenti ? 'elaborati già cominciati' : '') : contenutoParte(L, p.id)] as const).filter(([, c]) => c)
  if (via.length) {
    const ok = await openModal({ title: 'Nascondere parti che hanno dei dati?', message: `${via.map(([p, c]) => `${p.nome}: ${c}`).join('. ')}. Restano nel file: si nascondono e basta, e la barra laterale lo ricorda.`,
      actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Nascondi', variant: 'accent', value: true }] })
    if (ok !== true) return
  }
  // senza Documenti (community) la parte che qui non c'è si tiene com'era
  const altre: Parte[] = CON_DOCUMENTI || !haParte(L, 'documenti') ? [] : ['documenti']
  const accesa = dopo.has('contabilita') && !haParte(L, 'contabilita'), i = incaricoDi(L)
  aggiorna((l) => {
    const x = impostaParti(l, [...scelte, ...altre])
    // contratto e SAL sono di chi dirige o collauda (incarico.ts): accesa la contabilità, l'incarico la comprende
    return accesa && i && !i.ruoli.some((r) => r === 'dl' || r === 'collaudatore') ? impostaContabilita(x, { incarico: cambiaRuolo(i, 'dl', true) }) : x
  }, accesa ? 'Contabilità accesa: il contratto nasce da un computo consegnato' : undefined)
  // la pagina aperta può essere di una parte appena spenta
  if (corrente !== '§dati' && corrente !== '§tecnico' && via.length) apri(apreCon(L))
  else if (!corrente) apri(apreCon(L))
}
