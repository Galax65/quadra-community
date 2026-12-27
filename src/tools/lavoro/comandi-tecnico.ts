/** «Dati del lavoro › Tecnico»: chi firma questo lavoro, le schede dei tecnici, la carta di ognuno. */
import { openModal } from '../../shared/ui/components/modal'
import { type CampoProfilo, firmaDi, leggiProfilo, normalizzaProfilo, scriviProfilo } from '../../shared/studio/profilo'
import { conTecnico, leggiTecnici, schedaDi, scriviTecnici, type Tecnico } from '../../shared/studio/tecnici'
import { chiFirma, scegliTecnico } from '../../shared/studio/tecnico-lavoro'
import { cartaInUso, nuovaCarta } from '../../shared/studio/carta-studio'
import { haRuolo, ruoliAttivi } from '../../shared/lavoro'
import type { VistaTecnico } from './dati-pagina'
import { L, aggiorna, render, toast } from './stato'

const idNuovo = (): string => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const PIENA = 'Non riesco a salvare: la memoria di questo computer è piena'

/* la carta di chi firma sta nella cartella dei modelli: si guarda aprendo la pagina, e tornando da Word */
let carta: { di: string; nome: string; sua: boolean } | null = null
async function guardaCarta(): Promise<void> {
  const p = chiFirma(L).profilo, di = firmaDi(p), c = await cartaInUso(p)
  const nuova = c ? { di, ...c } : null
  if (JSON.stringify(nuova) !== JSON.stringify(carta)) { carta = nuova; render() }
}
export function vistaTecnico(): VistaTecnico {
  const f = chiFirma(L), mio = leggiProfilo(), tt = leggiTecnici()
  void guardaCarta()
  return { firma: f, mio, mia: schedaDi(tt, mio), tecnici: tt, carta: carta?.di === firmaDi(f.profilo) ? carta : null }
}

function scegli(t: Tecnico | null): void {
  const prima = chiFirma(L).profilo, mio = leggiProfilo()
  aggiorna((l) => scegliTecnico(l, t, prima, mio, haRuolo(ruoliAttivi(l), 'progettista')), t ? `Questo lavoro lo firma ${firmaDi(t.profilo)}` : 'Questo lavoro lo firma il tecnico del computer')
}
export async function lvChiFirma(v: string): Promise<void> {
  if (v === '') return scegli(null)
  if (v === '+') return nuovoTecnico()
  if (v === 'io') {
    const tt = conTecnico(leggiTecnici(), leggiProfilo(), idNuovo())
    if (!scriviTecnici(tt)) { render(); return toast(PIENA) }
    return scegli(schedaDi(tt, leggiProfilo()) ?? null)
  }
  const t = leggiTecnici().find((x) => x.id === v)
  if (t) scegli(t); else render()
}
async function nuovoTecnico(): Promise<void> {
  const body = document.createElement('div'); body.className = 'lv-form'
  body.innerHTML = `<label class="lv-f"><span>Titolo</span><input class="ehb-input" name="titolo" placeholder="arch. / ing. / geom."></label>
    <label class="lv-f"><span>Nome e cognome</span><input class="ehb-input" name="nome"></label>
    <p class="lv-nota">La scheda entra nell'elenco dei tecnici dello studio, in comune fra i computer. Iscrizione, codice fiscale e recapiti si scrivono poi in questa pagina.</p>`
  const v = (n: string): string => body.querySelector<HTMLInputElement>(`[name=${n}]`)!.value
  const ok = await openModal({ title: 'Un altro tecnico', body, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Aggiungi, firma questo lavoro', variant: 'accent', value: true }] })
  const p = normalizzaProfilo({ titolo: v('titolo'), nome: v('nome') })
  if (ok !== true || !p.nome) { render(); return }
  const c = leggiTecnici(), gia = schedaDi(c, p)
  if (gia) return scegli(gia)
  const t: Tecnico = { id: idNuovo(), profilo: p }
  if (!scriviTecnici([...c, t])) { render(); return toast(PIENA) }
  scegli(t)
}

/** Un campo della scheda di chi firma, se è un tecnico scelto; se è anche quello di questo computer, cambiano insieme. */
export function lvTecnicoScheda(campo: string, valore: string): void {
  const k = campo as CampoProfilo, v = String(valore).trim(), tt = leggiTecnici(), t = chiFirma(L, tt).scheda
  if (!t) return
  if (k === 'nome' && !v) { render(); return toast('Il nome serve: per togliere una scheda, Impostazioni › Il mio studio') }
  const mia = schedaDi(tt, leggiProfilo())?.id === t.id, dopo: Tecnico = { ...t, profilo: normalizzaProfilo({ ...t.profilo, [k]: v }) }
  if (!scriviTecnici(tt.map((x) => (x === t ? dopo : x)))) { render(); return toast(PIENA) }
  if (mia) scriviProfilo(k, v)
  if (k === 'nome' || k === 'titolo') aggiorna((l) => scegliTecnico(l, dopo, t.profilo, dopo.profilo, false))
  else render()
}
/** Il profilo di chi lavora su questo computer. */
export function lvTecnico(campo: string, valore: string): void { scriviProfilo(campo as CampoProfilo, String(valore)); render() }

export async function lvCartaNuova(): Promise<void> {
  const e = await nuovaCarta(chiFirma(L).profilo)
  toast(e ?? 'È una copia di quella dello studio: cambia in Word intestazione e logo', 6000)
  void guardaCarta()
}
