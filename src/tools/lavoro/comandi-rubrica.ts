/** La rubrica dello studio in «Dati del lavoro» (shared/studio/rubrica.ts): scegliere, e mettere un nome nuovo. */
import { openModal } from '../../shared/ui/components/modal'
import { cambiCopiando, cercaContatti, confronta, conContattoDelLavoro, copiaNelLavoro, leggiRubrica, scriviRubrica, type RuoloRubrica } from '../../shared/studio/rubrica'
import { L, aggiorna, render, toast } from './stato'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
const elenco = (xx: string[]): string => xx.join(', ')

/** La riga sotto il titolo del riquadro: da dove vengono i dati, e che cosa si può fare. */
export function rubricaHtml(r: RuoloRubrica): string {
  const cc = leggiRubrica(), k = confronta(L, r, cc), ce = cercaContatti(cc, '', r).length
  const detto = !k.nome ? '' : !k.contatto ? 'Non è nella rubrica dello studio.'
    : !k.nuovi.length && !k.mancano.length ? 'Uguale alla scheda della rubrica.'
    : [k.nuovi.length ? `Diverso dalla rubrica: ${elenco(k.nuovi)}.` : '', k.mancano.length ? `La rubrica ha anche: ${elenco(k.mancano)}.` : ''].filter(Boolean).join(' ')
  const b = (cmd: string, testo: string, titolo: string): string => `<button class="ehb-btn ehb-btn--ghost ehb-btn--sm" onclick="${cmd}('${r}')" title="${esc(titolo)}">${testo}</button>`
  if (!ce && !k.nome) return ''
  return `<div class="dg-rubrica">${detto ? `<small>${esc(detto)}</small>` : ''}
      ${ce ? b('lvRubrica', 'Dalla rubrica…', 'Sceglie una scheda della rubrica dello studio: i suoi dati si copiano nel lavoro') : ''}
      ${k.nome && !k.contatto ? b('lvInRubrica', '＋ Metti in rubrica', 'Entra nella rubrica dello studio, con i dati scritti qui') : ''}
      ${k.contatto && k.nuovi.length ? b('lvInRubrica', 'Aggiorna la rubrica', 'La scheda prende i dati scritti qui; gli altri lavori non cambiano') : ''}</div>`
}

export async function lvRubrica(r: RuoloRubrica): Promise<void> {
  const cc = leggiRubrica(), mio = confronta(L, r, cc).contatto
  const body = document.createElement('div'); body.className = 'lv-form'
  body.innerHTML = `<label class="lv-f"><span>Cerca</span><input class="ehb-input" type="search" placeholder="nome, comune, codice fiscale"></label>
    <select class="ehb-select lv-rubrica" size="8" aria-label="Schede della rubrica"></select><div class="lv-nota" data-cambi role="status"></div>`
  const cerca = body.querySelector('input')!, sel = body.querySelector('select')!, dice = body.querySelector<HTMLElement>('[data-cambi]')!
  const scelto = () => cc.find((c) => c.id === sel.value)
  const mostra = (): void => {
    const c = scelto()
    if (!c) { dice.textContent = 'Nessuna scheda con queste parole.'; return }
    const cambi = cambiCopiando(L, r, c)
    dice.innerHTML = cambi.length ? `<ul>${cambi.map((x) => `<li><b>${esc(x.etichetta)}</b>: ${x.prima ? `${esc(x.prima)} → ` : ''}${x.dopo ? esc(x.dopo) : '<i>vuoto</i>'}</li>`).join('')}</ul>` : 'Il lavoro ha già questi dati.'
  }
  const riempi = (): void => {
    const prima = sel.value || mio?.id
    const xx = cercaContatti(cc, cerca.value, r)
    sel.innerHTML = xx.map((c) => `<option value="${esc(c.id)}">${esc([c.nome, c.indirizzo].filter(Boolean).join(' · '))}</option>`).join('')
    sel.value = xx.some((c) => c.id === prima) ? prima! : xx[0]?.id ?? ''
    mostra()
  }
  cerca.oninput = riempi; sel.onchange = mostra; riempi()
  const ok = await openModal({ title: r === 'impresa' ? 'Un\'impresa dalla rubrica' : 'Un committente dalla rubrica', body, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Copia nel lavoro', variant: 'accent', value: true }] })
  const c = scelto()
  if (ok !== true || !c || !cambiCopiando(L, r, c).length) return
  aggiorna((l) => copiaNelLavoro(l, r, c), `Copiati dalla rubrica i dati di ${c.nome}`)
}

export function lvInRubrica(r: RuoloRubrica): void {
  const cc = leggiRubrica(), k = confronta(L, r, cc); if (!k.nome) return
  const ok = scriviRubrica(conContattoDelLavoro(cc, L, r, `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`))
  render(); toast(!ok ? 'Non riesco a salvare: la memoria di questo computer è piena' : k.contatto ? `Scheda aggiornata: ${k.nome}` : `Nella rubrica dello studio: ${k.nome}`)
}
