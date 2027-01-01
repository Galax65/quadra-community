/**
 * COMANDI — trova e sostituisci nelle descrizioni: una finestra che mostra, mentre si scrive,
 * quante e quali righe cambiano; poi un passo solo, che si annulla in una volta.
 */
import { numeriVoci, sostituisciDescrizioni, trovaSostituzioni, type CambioTesto, type CercaSostituisci } from '../../shared/lavoro'
import { openModal } from '../../shared/ui/components/modal'
import { selezionate } from './comandi-selezione'
import { campo, spunta } from './finestre'
import { aggiorna, esc, rev, toast, vista } from './stato'

const MOSTRA = 100
const conta = (n: number, una: string, tante: string): string => `${n} ${n === 1 ? una : tante}`

export async function lvSostituisci(): Promise<void> {
  const r = rev()
  if (!r || r.stato !== 'aperta') { toast('Il computo è chiuso: si legge, non si modifica'); return }
  const sel = selezionate(r), numeri = numeriVoci(r, vista.ordine)
  const body = document.createElement('div')
  body.className = 'lv-form'
  body.innerHTML = `${campo('cerca', 'Trova', '', 'autocomplete="off" placeholder="es. piano terra"')}
    ${campo('con', 'Sostituisci con', '', 'autocomplete="off" placeholder="es. piano rialzato (vuoto: toglie il testo)"')}
    ${sel.length ? spunta('sel', sel.length === 1 ? 'Solo la voce selezionata' : `Solo le ${sel.length} voci selezionate`, true) : ''}
    ${spunta('intere', 'Solo parole intere', false)}
    ${spunta('maiuscole', 'Distingui maiuscole e minuscole', false)}
    ${spunta('articoli', "Anche le descrizioni degli articoli nell'elenco prezzi (non quelle prese da un prezzario)", false)}
    <div class="lv-sost" data-esito aria-live="polite"></div>`
  const el = (n: string): HTMLInputElement | null => body.querySelector<HTMLInputElement>(`[name="${n}"]`)
  const leggi = (): CercaSostituisci => ({
    cerca: el('cerca')!.value, con: el('con')!.value, intere: el('intere')!.checked, maiuscole: el('maiuscole')!.checked, articoli: el('articoli')!.checked,
    ...(el('sel')?.checked ? { voci: sel } : {}),
  })
  const riga = (c: CambioTesto): string => `<li><span class="lv-sost__dove">${c.dove === 'misura' ? `voce ${numeri.get(c.id) ?? ''} · ${esc(c.codice)} · riga ${c.riga! + 1}` : `articolo ${esc(c.codice)}${c.dove === 'estesa' ? ' · testo esteso' : ''}${c.altreVoci ? ` · lo ${c.altreVoci === 1 ? 'usa un\'altra voce' : `usano altre ${c.altreVoci} voci`}` : ''}`}</span>
    <del>${esc(c.prima)}</del><ins>${esc(c.dopo) || '<i>(vuota)</i>'}</ins></li>`
  const mostra = (): void => {
    const o = leggi(), e = trovaSostituzioni(r, o), n = e.cambi.length, legate = e.cambi.filter((c) => c.legata).length
    const note = [
      e.ufficiali ? `${conta(e.ufficiali, 'articolo di prezzario o di contratto contiene', 'articoli di prezzario o di contratto contengono')} il testo cercato: la loro descrizione resta com'è.` : '',
      e.ferri ? `${conta(e.ferri, 'riga del ferro resta', 'righe del ferro restano')} com'è: cambierebbe il diametro ma non il peso. Si corregge nella riga.` : '',
      legate ? `${conta(legate, 'riga viene', 'righe vengono')} da una tavola o dal modello: aggiornandole da lì, il testo torna quello di prima.` : '',
    ].filter(Boolean)
    body.querySelector('[data-esito]')!.innerHTML = !o.cerca ? '<p class="lv-nota">Qui sotto si vede che cosa cambia, prima di farlo. Quantità e importi restano quelli.</p>'
      : `<p><b>${n ? `${n === 1 ? 'Cambia' : 'Cambiano'} ${conta(n, 'descrizione', 'descrizioni')}` : 'Nessuna descrizione da cambiare'}</b></p>${note.map((t) => `<p class="lv-nota">${t}</p>`).join('')}
        ${n ? `<ul>${e.cambi.slice(0, MOSTRA).map(riga).join('')}</ul>${n > MOSTRA ? `<p class="lv-nota">…e altre ${n - MOSTRA}.</p>` : ''}` : ''}`
  }
  body.addEventListener('input', mostra)
  mostra()
  const esito = openModal({ title: 'Trova e sostituisci nelle descrizioni', body, largo: true, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Sostituisci', variant: 'accent', value: true }] })
  el('cerca')!.focus()
  if (await esito !== true) return
  const o = leggi(), n = trovaSostituzioni(r, o).cambi.length
  if (!n) { toast(o.cerca ? 'Nessuna descrizione da cambiare' : 'Manca il testo da trovare'); return }
  aggiorna((l) => sostituisciDescrizioni(l, r.id, o), `${conta(n, 'descrizione cambiata', 'descrizioni cambiate')} (⌘/Ctrl+Z per tornare indietro)`)
}
