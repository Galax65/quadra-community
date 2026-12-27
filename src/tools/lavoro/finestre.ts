/**
 * LE FINESTRE dei comandi: una finestra con i campi, e i campi stessi.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { nomeFase, type Fase } from '../../shared/lavoro'
import { openModal } from '../../shared/ui/components/modal'
import { esc } from './stato'

/* ── Finestre ─────────────────────────────────────────────────────────── */

/** Un modulo nella finestra condivisa: campi in HTML, risolve coi valori o null. `guarda`: «Guarda i controlli», che chiude senza fare. */
export async function finestra(titolo: string, campiHtml: string, conferma = 'Conferma', guarda?: () => void): Promise<Record<string, string> | null> {
  const body = document.createElement('div')
  body.className = 'lv-form'
  body.innerHTML = campiHtml
  const esito = await openModal({ title: titolo, body, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, ...(guarda ? [{ label: 'Guarda i controlli', variant: 'ghost' as const, value: 'guarda' }] : []), { label: conferma, variant: 'accent', value: true }] })
  if (esito === 'guarda') guarda?.()
  if (esito !== true) return null
  const out: Record<string, string> = {}
  body.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[name]').forEach((el) => {
    if (el instanceof HTMLInputElement && el.type === 'radio' && !el.checked) return
    out[el.name] = el instanceof HTMLInputElement && el.type === 'checkbox' ? (el.checked ? '1' : '') : el.value
  })
  return out
}
export const campo = (nome: string, etichetta: string, valore: string | number = '', extra = ''): string =>
  `<label class="lv-f"><span>${esc(etichetta)}</span><input name="${nome}" value="${esc(valore)}" ${extra}></label>`
export const scelta = (nome: string, etichetta: string, voci: [string, string][], val = ''): string =>
  `<label class="lv-f"><span>${esc(etichetta)}</span><select name="${nome}">${voci.map(([v, t]) => `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`
export const spunta = (nome: string, etichetta: string, on: boolean): string =>
  `<label class="lv-f lv-f--spunta"><input type="checkbox" name="${nome}"${on ? ' checked' : ''}><span>${esc(etichetta)}</span></label>`

/** Una voce da scegliere fra poche, col suo perché. */
export const opzione = (nome: string, valore: string, etichetta: string, nota: string, on: boolean): string =>
  `<label class="lv-f lv-f--spunta lv-f--opzione"><input type="radio" name="${nome}" value="${esc(valore)}"${on ? ' checked' : ''}><span><b>${esc(etichetta)}</b><br>${esc(nota)}</span></label>`

/** Le fasi da offrire: quelle di fasiProgetto(L) (nel pubblico senza il definitivo). */
export const opzFasi = (fasi: readonly Fase[], privato = false): [string, string][] => fasi.map((f) => [f, nomeFase(f, privato)])
