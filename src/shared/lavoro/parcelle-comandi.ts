/**
 * I COMANDI DELLE PARCELLE DI UN LAVORO, per Lavoro e per lo strumento Corrispettivi: quelli comuni
 * (shared/corrispettivi/comandi.ts) e quelli che vogliono un lavoro — da quale revisione viene un
 * valore, il quadro economico, l'eliminazione che scioglie i legami, la copia da un altro file. Chi li
 * usa dice come si legge e come si cambia il lavoro.
 */
import { comandiParcelle } from '../corrispettivi/comandi'
import type { FonteValore, OperaCorr } from '../corrispettivi/calcolo'
import { comeOpera } from '../corrispettivi/privata'
import { eur } from '../corrispettivi/pagina'
import { parseProgettoQuadra } from '../progetto-quadra'
import { openModal } from '../ui/components/modal'
import { type Lavoro, revisione } from './modello'
import { type Parcella, esitoParcella, nomeRevisione, nuovaParcella, parcelleDi, portaParcellaNelQE, revisioniPerParcelle, togliParcella, valoreOpera } from './parcelle'
import { aggiungiParcelleCopiate, parcelleDelFile } from './parcelle-altrove'
import { corrispettiviHTML } from './parcelle-pagina'

export interface CasaLavoro {
  lavoro: () => Lavoro
  cambia: (f: (l: Lavoro) => Lavoro, messaggio?: string) => unknown
  /** Copia il corrispettivo della parcella nel quadro economico di una revisione. */
  portaNelQE: (id: string, revisione: string, messaggio: string) => void
  /** Mostra l'anteprima di una stampa. */
  stampa: (titolo: string, html: string) => void
  render: () => void
  toast: (messaggio: string) => void
  oggi: () => string
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- il tipo è l'elenco dei comandi, in fondo
export function comandiParcelleLavoro(casa: CasaLavoro) {
  const { corrente, salva, vista, comandi } = comandiParcelle({
    parcelle: () => parcelleDi(casa.lavoro()),
    cambia: (f, msg) => { casa.cambia((l) => ({ ...l, parcelle: f(parcelleDi(l)) }), msg) },
    nuova: (o, msg) => { let id = ''; casa.cambia((l) => { const r = nuovaParcella(l, o); id = r.id; return r.lavoro }, msg); return id },
    valuta: (o) => valoreOpera(casa.lavoro(), o),
    conRevisioni: () => casa.lavoro().revisioni.length > 0,
    fonteLavori: () => { const r = [...revisioniPerParcelle(casa.lavoro())].reverse().find((x) => x.tipo === 'computo'); return r ? { da: 'computo', rev: r.id } : { da: 'mano' } },
    stampa: (titolo, p, e) => casa.stampa(titolo, corrispettiviHTML(casa.lavoro(), p, e, casa.oggi())),
    render: casa.render, toast: casa.toast, oggi: casa.oggi,
  })
  const { lvCoApri } = comandi

  const valoreOggi = (c: Parcella, i: number): number | null => { const e = esitoParcella(casa.lavoro(), c); return (e.privato ? e.privato.righe[i]?.base : e.opere[i]?.v) ?? null }

  async function lvCoTogli(id: string): Promise<void> {
    const p = parcelleDi(casa.lavoro()).find((x) => x.id === id); if (!p) return
    const ok = await openModal({ title: `Eliminare la parcella «${p.nome}»?`, message: 'Le righe dei quadri economici che ne venivano tengono il loro importo, senza più il legame.', actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Elimina', variant: 'accent', value: true }] })
    if (!ok) return
    casa.cambia((l) => togliParcella(l, id), 'Parcella eliminata')
  }
  /** L'opera, o la riga a percentuale di un incarico privato, che prende il valore da una fonte. */
  const conFonte = (i: number): OperaCorr | null => { const c = corrente(), r = c?.privata?.righe[i]; return c?.privata ? (r ? comeOpera(r) : null) : c?.opere[i] ?? null }
  function salvaFonte(i: number, fonte: FonteValore, valore: number | null): void {
    const c = corrente(); if (!c) return
    if (c.privata) salva({ privata: { ...c.privata, righe: c.privata.righe.map((x, j) => (j === i ? { ...x, fonte, base: valore } : x)) } })
    else salva({ opere: c.opere.map((x, j) => (j === i ? { ...x, fonte, valore } : x)) })
  }
  /** Da dove viene il valore: «mano», «computo:id», «differenza:id». Passando a mano, il valore di oggi resta scritto. */
  function lvCoFonte(i: number, scelta: string): void {
    const c = corrente(), o = conFonte(i); if (!c || !o) return
    const [da, rev] = String(scelta).split(':')
    let fonte: FonteValore
    if (da === 'computo' && rev) fonte = { da: 'computo', rev }
    else if (da === 'differenza' && rev) fonte = { da: 'differenza', rev }
    else fonte = { da: 'mano' }
    const valore = fonte.da === 'mano' ? (o.valore ?? valoreOggi(c, i)) : o.valore ?? null
    salvaFonte(i, fonte, valore)
  }
  function lvCoCategoria(i: number, nome: string, acceso: boolean): void {
    const o = conFonte(i); if (!o?.fonte || o.fonte.da === 'mano') return
    const prima = o.fonte.categorie ?? []
    const categorie = acceso ? [...new Set([...prima, nome])] : prima.filter((x) => x !== nome)
    const fonte: FonteValore = { ...o.fonte, ...(categorie.length ? { categorie } : { categorie: undefined }) }
    salvaFonte(i, fonte, o.valore ?? null)
  }
  /** Le spese tecniche nel QE della revisione scelta: l'importo copiato, con cassa e IVA. */
  function lvCoQE(revId: string): void {
    const p = corrente(); if (!p || !revId) return
    const l = casa.lavoro(), nome = nomeRevisione(revisione(l, revId))
    if (portaParcellaNelQE(l, p.id, revId) === l) { casa.toast(`Il quadro economico di ${nome} ha già la riga di questa parcella`); return }
    casa.portaNelQE(p.id, revId, `Spese tecniche nel quadro economico di ${nome}, con cassa e IVA`)
  }
  /** Le parcelle di un altro file (di soli corrispettivi, o di un lavoro): si scelgono e si copiano, con i valori scritti. */
  function lvCoDaFile(): void {
    const inp = document.createElement('input')
    inp.type = 'file'; inp.accept = '.quadra,.ehub,.json'
    inp.onchange = async (): Promise<void> => {
      const f = inp.files?.[0]; if (!f) return
      try {
        const pp = parcelleDelFile(parseProgettoQuadra(await f.text()))
        if (!pp.length) { casa.toast(`In «${f.name}» non ci sono parcelle`); return }
        const corpo = document.createElement('div'); corpo.className = 'ehb-form'
        pp.forEach((x, i) => {
          const r = document.createElement('label'); r.className = 'dg-f dg-f--spunta'
          const c = document.createElement('input'); c.type = 'checkbox'; c.checked = true; c.dataset.i = String(i)
          const t = document.createElement('span'); t.textContent = `${x.parcella.nome} — ${eur(x.totale)} oltre cassa e IVA`
          r.append(c, t); corpo.append(r)
        })
        const nota = document.createElement('p'); nota.className = 'ehb-muted'
        nota.textContent = 'Si copiano con gli stessi importi. I valori presi da un computo di quel file restano scritti: non lo seguono più.'
        corpo.append(nota)
        const ok = await openModal({ title: `Parcelle da «${f.name}»`, body: corpo, actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Copia', variant: 'accent', value: true }] })
        if (!ok) return
        const scelte = pp.filter((_, i) => corpo.querySelector<HTMLInputElement>(`[data-i="${i}"]`)?.checked).map((x) => x.parcella)
        if (!scelte.length) return
        let id = ''
        casa.cambia((l) => { const r = aggiungiParcelleCopiate(l, scelte); id = r.ids.at(-1) ?? ''; return r.lavoro }, scelte.length === 1 ? 'Parcella copiata' : `${scelte.length} parcelle copiate`)
        if (id) lvCoApri(id)
      } catch (e) { casa.toast('File non leggibile: ' + ((e as Error).message || String(e))) }
    }
    inp.click()
  }

  return { corrente, vista, comandi: { ...comandi, lvCoTogli, lvCoFonte, lvCoCategoria, lvCoQE, lvCoDaFile } }
}
