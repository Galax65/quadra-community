/**
 * LE PARTI DEL FILE (shared/lavoro/parti.ts): la scelta della pagina iniziale e «＋ Aggiungi a questo
 * file…» della barra laterale. Spegnere una parte la nasconde: se ha dei dati lo si dice prima.
 */
import { type Parte, PARTI, apreCon, cambiaRuolo, contenutoParte, haParte, impostaContabilita, impostaParti, incaricoDi, nomeParte, nonCominciato, normalizzaParti, partiDi, partiNascoste } from '../../shared/lavoro'
import { openModal } from '../../shared/ui/components/modal'
import { sendToHub } from '../../shared'
import { lvContabilitaLibera } from './comandi-contabilita'
import { lvIniziaSicurezza, lvNuovoComputo } from './comandi-revisioni'
import { lvApriEsempio, lvEsempioCantiere } from './comandi-xpwe'
import { finestra, opzione, spunta } from './finestre'
import { apri } from './main'
import { CON_DOCUMENTI } from './ponte-documenti'
import { L, aggiorna, corrente, toast } from './stato'

const qui = PARTI.filter((p) => CON_DOCUMENTI || p.id !== 'documenti')

/** La casella «Trova» della pagina iniziale: la stessa di ⌘K. */
export const lvTrova = (): void => sendToHub({ type: 'app:scorciatoia', comando: 'cerca' })

/** Che cosa si può fare senza avviare un'opera: chi ha già un computo, chi dirige soltanto, chi fa una parcella. */
const SOLO: { id: string; titolo: string; nota: string; parti?: Parte[]; fai: () => unknown }[] = [
  { id: 'computo', titolo: 'Un computo nuovo', nota: 'dal prezzario o da un altro computo; il file si apre col solo computo', parti: ['computo'], fai: () => lvNuovoComputo() },
  { id: 'xpwe', titolo: 'Un computo da XPWE', nota: 'preparato con un altro programma', parti: ['computo'], fai: () => lvNuovoComputo(undefined, { perXpwe: true }) },
  { id: 'parcella', titolo: 'Una parcella', nota: 'i corrispettivi, senza computo né altri dati', parti: ['corrispettivi'], fai: () => apri(apreCon(L)) },
  { id: 'contratto', titolo: 'Il computo di contratto da XPWE', nota: 'per dirigere i lavori: poi contratto e SAL', fai: () => lvNuovoComputo(undefined, { perXpwe: true, fase: 'esecutivo' }) },
  { id: 'contabilita', titolo: 'La contabilità senza computo', nota: 'un contratto a misura in vigore da subito: l\'elenco prezzi cresce dal SAL', fai: () => lvContabilitaLibera() },
  { id: 'sicurezza', titolo: 'I costi della sicurezza', nota: 'per il CSP di un\'opera progettata da altri', fai: () => lvIniziaSicurezza() },
  { id: 'esempio', titolo: 'Il computo d\'esempio', nota: '10 voci dimostrative, per provare', fai: () => lvApriEsempio(true) },
  { id: 'esempio-sal', titolo: 'L\'esempio fino al primo SAL', nota: 'lo stesso computo col contratto e il SAL n. 1, e sei passi che li mostrano', fai: () => lvEsempioCantiere() },
]

/** «Solo computo o parcella…»: si sceglie, e il file tiene accese solo le parti che servono. */
export async function lvSoloComputo(): Promise<void> {
  // in un lavoro già cominciato si aggiunge, e le parti accese restano quelle
  const nuovo = nonCominciato(L), quali = nuovo ? SOLO : SOLO.filter((x) => !x.id.startsWith('esempio'))
  const v = await finestra(nuovo ? 'Solo computo o parcella' : 'Aggiungi al lavoro', quali.map((x, i) => opzione('cosa', x.id, x.titolo, x.nota, i === 0)).join(''), 'Continua')
  const x = SOLO.find((s) => s.id === v?.cosa)
  if (!x) return
  const prima = L.parti
  if (!nuovo) {
    const serve: Parte = x.id === 'parcella' ? 'corrispettivi' : x.id === 'contratto' || x.id === 'contabilita' ? 'contabilita' : 'computo'
    if (!haParte(L, serve)) aggiorna((l) => impostaParti(l, [...(l.parti ?? []), serve]))
    if (x.id === 'parcella') apri('pagina:corrispettivi'); else await x.fai()
    return
  }
  if (x.parti) aggiorna((l) => impostaParti(l, x.parti))
  await x.fai()
  // si è annullata la finestra dopo: il file torna com'era
  if (x.id !== 'parcella' && x.parti && !L.revisioni.length) aggiorna((l) => impostaParti(l, prima))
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
  }, accesa ? 'Contabilità accesa: il contratto nasce da un computo chiuso' : undefined)
  // la pagina aperta può essere di una parte appena spenta
  if (corrente !== '§dati' && corrente !== '§tecnico' && via.length) apri(apreCon(L))
  else if (!corrente) apri(apreCon(L))
}
