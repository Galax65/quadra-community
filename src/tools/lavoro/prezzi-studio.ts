/**
 * IL PANNELLO PREZZI — «Per la voce» e i lavori dello studio (shared/aiuto/lavori-studio.ts).
 * Modulo PURO, come prezzi.ts: riceve lo stato e restituisce HTML; i comandi li espone comandi-aiuto.ts.
 */
import { quandoPrezzo, type Insieme, type MisureUsate, type SchedaLavoro, type TrovatoStudio } from '../../shared/aiuto/lavori-studio'
import { calcolaAnalisi } from '../../shared/compositore/analisi-prezzi'
import type { MisurazioneRiga } from '../../shared/compositore/misurazioni'
import type { PriceRow } from '../computo/engine/types'
import { riga, type Pannello } from './prezzi'
import { fmt } from './schermata'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

/** Gli altri lavori dello studio, letti dall'hub quando servono. */
export interface LavoriStudio { schede: SchedaLavoro[]; nonLetti: number; disponibile: boolean; errore?: string }
/** Quello che si sa della voce su cui si è. */
export interface PerVoce {
  voce: string; codice: string; descrizione: string
  /** La voce ha solo il titolo: l'articolo scelto diventa il suo, invece di una voce nuova. */
  daScegliere: boolean
  prezzario?: string
  /** null: il prezzario si sta leggendo. */
  simili: PriceRow[] | null
  insieme: { conQuesta: number; voci: Insieme[] } | null
  misure: MisureUsate[]
}

const gruppo = (t: string): string => `<p class="lv-pz-gruppo">${esc(t)}</p>`
const nota = (t: string): string => `<p class="lv-pz-nota">${t}</p>`

/** Lo stato della lettura degli altri lavori, in chiaro; vuoto se non c'è niente da dire. */
export function statoStudio(s: LavoriStudio | 'chiesto' | undefined): string {
  if (!s || s === 'chiesto') return 'Leggo gli altri lavori dello studio…'
  if (!s.disponibile) return 'Gli altri lavori si leggono solo dall\'app per computer: qui si apre un file alla volta.'
  if (s.errore) return `Gli altri lavori non si leggono: ${s.errore}`
  const persi = s.nonLetti ? ` ${s.nonLetti} file non si ${s.nonLetti === 1 ? 'legge' : 'leggono'}.` : ''
  if (!s.schede.length) return `Nessun altro lavoro con un computo fra i recenti e nelle loro cartelle.${persi}`
  return persi.trim()
}

const fattori = (m: MisurazioneRiga): string => [m.n, m.l1, m.l2, m.h].map((x) => (x == null ? '' : fmt(x, 3).replace(/,?0+$/, ''))).filter(Boolean).join(' × ')

/** La scheda «Per la voce». */
export function schedaPerVoce(p: Pannello, scrive: boolean): string {
  const v = p.perVoce
  if (!v) return '<p class="lv-pz-vuoto">Metti il cursore su una voce del computo: qui compaiono gli articoli simili del prezzario, le voci che di solito stanno con lei e come è stata misurata altrove.</p>'
  const testa = `<p class="lv-pz-nota lv-pz-nota--voce"><b>${esc(v.codice || 'Voce col solo titolo')}</b> ${esc(v.descrizione)}</p>`
  const simili = v.prezzario == null ? nota('Il lavoro non ha ancora un prezzario: sceglilo nella scheda «Prezzario».')
    : v.simili == null ? nota('Leggo il prezzario…')
      : v.simili.length ? v.simili.map((x, i) => riga({
        codice: x.codice, descrizione: x.desc_short || x.declaratoria, estesa: x.declaratoria, um: x.um, prezzo: x.prezzo, nonPubblicato: x.senzaPrezzo, aperte: p.estese,
        ...(scrive ? { aggiungi: `lvVcSimile(${i})`, titoloAggiungi: v.daScegliere ? 'Usa questo articolo per la voce: le misure restano' : 'Una voce nuova di questo articolo (anche doppio clic)', ...(v.daScegliere ? { segnoAggiungi: 'Usa' } : {}) } : {}),
      })).join('') : nota('Nessun articolo simile: prova altre parole nella scheda «Prezzario».')
  const studio = p.studio && p.studio !== 'chiesto' ? p.studio : null
  const detto = statoStudio(p.studio)
  const ins = v.insieme
  const insieme = ins?.voci.length ? ins.voci.map((x, i) => riga({
    codice: x.articolo.codice, descrizione: x.articolo.descrizione, estesa: x.articolo.estesa, um: x.articolo.um, prezzo: x.articolo.prezzo, aperte: p.estese,
    sotto: `in ${x.lavori} di ${ins.conQuesta} lavor${ins.conQuesta === 1 ? 'o' : 'i'} · ${x.da.nome}: ${quandoPrezzo(x.articolo, x.da)}`,
    ...(scrive ? { aggiungi: `lvVcInsieme(${i})`, titoloAggiungi: 'Una voce nuova: se il codice è nel prezzario del lavoro si prende da lì, col prezzo di oggi' } : {}),
  })).join('') : studio?.schede.length ? nota(ins?.conQuesta ? 'Le voci che stavano con questa ci sono già.' : 'Questa lavorazione non è in nessuno degli altri lavori.') : ''
  const misure = v.misure.map((m, i) => `<div class="lv-pz-riga">
      <div class="lv-pz-riga__su"><span class="lv-pz-da">${esc(m.da)}</span>${scrive ? `<button class="ehb-btn ehb-btn--sm lv-pz-cmd" onclick="lvVcMisure(${i})" title="Aggiunge queste righe alla voce: descrizioni e dimensioni sono quelle di allora, da correggere">Copia nella voce</button>` : ''}</div>
      <ul class="lv-pz-mis">${m.misure.slice(0, 5).map((x) => `<li><span>${esc(x.descrizione || '—')}</span><span>${esc(fattori(x))}</span></li>`).join('')}${m.misure.length > 5 ? `<li><span>e altre ${m.misure.length - 5}</span></li>` : ''}</ul>
    </div>`).join('')
  return testa + gruppo(v.prezzario ? `Nel prezzario · ${v.prezzario}` : 'Nel prezzario') + simili
    + gruppo('Con questa, negli altri lavori') + (detto ? nota(esc(detto)) : '') + insieme
    + (misure ? gruppo('Come è stata misurata') + misure : '')
}

/** I lavori dello studio, nella scheda «Altro progetto»: si cerca una voce o un'analisi, e si copia. */
export function lavoriStudioHtml(p: Pannello, scrive: boolean): string {
  const s = p.studio, detto = statoStudio(s)
  const testa = gruppo('Nei lavori dello studio')
  if (!s || s === 'chiesto' || !s.schede.length) return testa + nota(esc(detto))
  const n = s.schede.length
  if (!p.q.trim()) return testa + nota(`Scrivi qui sopra un codice o qualche parola: cerco fra le voci e le analisi di ${n} lavor${n === 1 ? 'o' : 'i'}.${detto ? ` ${esc(detto)}` : ''}`)
  const righe = (p.studioTrovati ?? []).map((t, i) => rigaTrovata(p, t, i, scrive)).join('')
  return testa + (righe || '<p class="lv-pz-vuoto">Nessuna voce e nessuna analisi corrisponde.</p>')
}
function rigaTrovata(p: Pannello, t: TrovatoStudio, i: number, scrive: boolean): string {
  const da = `${t.da.nome}${t.da.data ? ` · ${t.da.data}` : ''}`
  if (t.tipo === 'analisi') {
    const a = t.analisi
    return riga({ codice: a.codice, descrizione: a.descrizioneBreve, estesa: a.descrizioneEstesa, um: a.um, prezzo: calcolaAnalisi(a).prezzoUnitario, cerca: p.q, aperte: p.estese, etichetta: 'analisi', sotto: da,
      ...(scrive ? { aggiungi: `lvStPrendi(${i})`, titoloAggiungi: 'Copia l\'analisi fra quelle del lavoro: i prezzi delle righe sono quelli di allora' } : {}) })
  }
  const a = t.articolo
  return riga({ codice: a.codice, descrizione: a.descrizione, estesa: a.estesa, um: a.um, prezzo: a.prezzo, sic: a.sicurezza, cerca: p.q, aperte: p.estese, sotto: `${da} · ${quandoPrezzo(a, t.da)}`,
    ...(scrive ? { aggiungi: `lvStPrendi(${i})`, titoloAggiungi: 'Una voce nuova: se il codice è nel prezzario del lavoro si prende da lì, col prezzo di oggi' } : {}) })
}
