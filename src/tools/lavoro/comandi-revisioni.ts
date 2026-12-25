/**
 * COMANDI — le revisioni: nuovo computo, nuova da questa, descrizione, consegna, riapertura.
 * (Diviso da main.ts: vedi l'intestazione di main.ts.)
 */
import { haParte, incaricoDi, nomeConSigla, nomeSenzaSigla, type Fase, datiContabilita, chiudi, impostaContabilita, fasiProgetto, contratto, descrivi, eliminaRevisione, motivoNonSiElimina, importiContratto, importiPerizia, numeroProposto, nuovoComputo, revisione, riapri, riapriAvanzamento, rinumera, sigla } from '../../shared/lavoro'
import { openModal } from '../../shared/ui/components/modal'
import { riepilogoPrima } from './comandi-revisore'
import { campo, finestra, opzFasi, scelta } from './finestre'
import { aggiornaPrezzari, computoDaFile } from './comandi-pannello'
import { lvPrezziDaPrezzario } from './comandi-prezzi'
import { apri } from './main'
import { fmt, titoloAvanzamento } from './schermata'
import { $, L, aggiorna, av, oggi, pz, rev, toast } from './stato'
import { proponiConsegnaDocumenti } from './ponte-documenti'

/* ── Comandi: le revisioni ────────────────────────────────────────────── */

/** Da dove parte una revisione nuova che viene da fuori: si legge il file dopo averla creata. */
const DA_QUADRA = '§quadra', DA_XPWE = '§xpwe'

/** `perXpwe`: si arriva da «Importa un computo XPWE»: «Parti da» propone già il file XPWE. */
/** `o.fase`: la fase proposta (dalla pagina iniziale: il computo del contratto è l'esecutivo). */
export async function lvNuovoComputo(da?: string, o: { aggiornaPrezzi?: boolean; perXpwe?: boolean; fase?: Fase } = {}): Promise<string | null> {
  if (contratto(L)) { toast('Il contratto c\'è già: un computo nuovo dopo il contratto è una perizia di variante (sidebar, CONTABILITÀ)'); return null }
  const computi = L.revisioni.filter((r) => r.tipo === 'computo').sort((a, b) => a.ordine - b.ordine)
  const src = da ? revisione(L, da) : computi[computi.length - 1]
  if (o.aggiornaPrezzi !== false && !pz.prezzari.length) await aggiornaPrezzari()
  const v = await finestra('Nuova revisione di computo', `
    <p class="lv-nota">Una revisione di computo, in una fase qualunque. Il numero è proposto in ordine, ma si può cambiare (anche saltando: le revisioni del progetto che non toccano il computo non ne prendono uno).</p>
    <div class="lv-righe">
      ${scelta('fase', 'Fase', opzFasi(fasiProgetto(L), !!datiContabilita(L).privato), o.fase && fasiProgetto(L).includes(o.fase) ? o.fase : src?.fase && fasiProgetto(L).includes(src.fase) ? src.fase : 'PFTE')}
      ${campo('numero', 'Revisione n.', numeroProposto(L), 'inputmode="numeric" style="width:80px"')}
      ${campo('data', 'Data', oggi(), 'placeholder="gg/mm/aaaa"')}
    </div>
    ${campo('nome', 'Nome (facoltativo)', '', 'placeholder="es. Esecutivo dopo la conferenza dei servizi"')}
    ${scelta('da', 'Parti da', [
      ['', 'un computo vuoto'],
      ...computi.map((r): [string, string] => [r.id, `${nomeConSigla(r, { prima: true, privato: !!datiContabilita(L).privato })} (${r.voci.length} voci)`]),
      [DA_XPWE, 'un computo XPWE o Excel (da un altro programma): con «Crea» si sceglie il file…'],
      [DA_QUADRA, 'un computo di un altro lavoro (file .quadra): con «Crea» si sceglie il file…'],
    ], o.perXpwe ? DA_XPWE : src?.id || '')}
    ${o.aggiornaPrezzi !== false && !o.perXpwe && pz.prezzari.length ? scelta('prezzi', 'Prezzi', [
      ['', 'come sono nel computo di partenza'],
      ...pz.prezzari.map((p): [string, string] => [p.id, `aggiornati a: ${p.nome}${p.anno && !p.nome.includes(p.anno) ? ` ${p.anno}` : ''}`]),
    ], '') : ''}
    <p class="lv-nota">Copiando un computo vengono voci, misure, categorie e WBS. Con «aggiornati a» si vede prima che cosa cambia, articolo per articolo (si usa quando esce il prezzario regionale nuovo).</p>
  `, 'Crea')
  if (!v) return null
  const esterno = v.da === DA_QUADRA || v.da === DA_XPWE
  let id: string | null = null
  aggiorna((l) => {
    const r = nuovoComputo(l, { fase: v.fase as Fase, numero: Number(v.numero), data: v.data || oggi(), ...(v.da && !esterno ? { da: v.da } : {}), ...(v.nome.trim() ? { nome: v.nome.trim() } : {}) })
    id = r.id
    return r.lavoro
  })
  if (!id) return null
  apri(id)
  if (v.da === DA_XPWE) { ($('lv-file') as HTMLInputElement | null)?.click(); return id }
  if (v.da === DA_QUADRA) { computoDaFile(id, v.prezzi || null); ($('lv-file-ehub') as HTMLInputElement | null)?.click(); return id }
  if (v.prezzi) await lvPrezziDaPrezzario(v.prezzi, id)
  return id
}
export function lvNuovaDaQuesta(): void { const r = rev(); if (r) void lvNuovoComputo(r.id) }

export async function lvDescrivi(): Promise<void> {
  const r = rev(); if (!r) return
  const v = await finestra(`${sigla(r.numero)} — numero, fase, nome e data`, `
    <div class="lv-righe">
      ${campo('numero', 'Revisione n.', r.numero, 'inputmode="numeric" style="width:80px"')}
      ${r.tipo === 'computo' ? scelta('fase', 'Fase', opzFasi(fasiProgetto(L, r.fase), !!datiContabilita(L).privato), r.fase) : ''}
      ${campo('data', 'Data', r.data)}
    </div>
    ${campo('nome', 'Nome', r.nome || '')}
    <p class="lv-nota">Si correggono anche a revisione consegnata: non cambiano il contenuto.</p>
  `, 'Salva')
  if (!v) return
  aggiorna((l) => {
    let x = Number(v.numero) !== r.numero ? rinumera(l, r.id, Number(v.numero)) : l
    x = descrivi(x, r.id, { ...(v.fase ? { fase: v.fase as Fase } : {}), nome: v.nome.trim() || undefined, data: v.data || r.data })
    return x
  })
}

export async function lvConsegna(): Promise<void> {
  const r = rev(); if (!r) return
  const rp = riepilogoPrima(r.id, r.tipo === 'computo' ? 'Puoi consegnare lo stesso.' : 'Puoi andare avanti lo stesso.')
  if (r.tipo === 'perizia') {
    const i = importiPerizia(L, r.id)
    const v = await finestra(`Approvazione della perizia ${sigla(r.numero)}`, `
      <p class="lv-nota">La perizia si <b>chiude</b> e diventa il contratto vigente: i SAL successivi ne portano prezzi e numero. Contratto vigente € ${fmt(i.lordo.prima)} → con la perizia <b>€ ${fmt(i.lordo.dopo)}</b> (${i.lordo.differenza >= 0 ? '+' : '−'} € ${fmt(Math.abs(i.lordo.differenza))})${i.ribassoPct ? `; al netto del ribasso ${fmt(i.ribassoPct, 4)}%: € ${fmt(i.prima)} → € ${fmt(i.dopo)}` : ''}.</p>
      ${i.controlli.filter((c) => c.superato).map((c) => `<p class="lv-nota"><b>${c.titolo}: superato</b> (${fmt(c.valorePct)}% sul contratto originario, limite ${fmt(c.limitePct, 0)}%, ${c.norma}): ${c.nota}.</p>`).join('')}
      ${rp.html}
      ${campo('data', 'Data di approvazione', oggi())}`, 'Approva', rp.guarda)
    if (!v) return
    aggiorna((l) => chiudi(l, r.id, v.data || oggi()), `Perizia ${sigla(r.numero)} approvata: i SAL successivi ne portano i prezzi`)
    return
  }
  const contr = r.tipo === 'contratto'
  const ic = contr ? importiContratto(r) : null
  const v = await finestra(contr ? `Contratto ${sigla(r.numero)} in vigore` : `Consegna degli elaborati — ${sigla(r.numero)}`, contr ? `
    <p class="lv-nota">Il contratto entra <b>in vigore</b>: da qui si apre il SAL. Importo contrattuale <b>€ ${fmt(ic!.contrattuale)}</b> (base d'asta € ${fmt(ic!.baseAsta)}${ic!.ribassoPct != null ? `, ribasso ${fmt(ic!.ribassoPct, 4)}%` : ''}, sicurezza € ${fmt(ic!.sicurezza)}).</p>
    ${rp.html}
    ${campo('data', 'Data', oggi())}` : `
    <p class="lv-nota">Si consegna il <b>progetto</b> (gli elaborati), non i lavori: la consegna dei lavori all'impresa si scrive nei tempi, in «Contratto, tempi e pagamenti». La revisione si <b>chiude</b>: da qui si legge e si stampa, non si modifica più. Per cambiarla si fa una revisione nuova; si può anche riaprire, finché niente ci poggia sopra (un contratto stipulato, per esempio).</p>
    ${rp.html}
    ${campo('data', 'Data di consegna degli elaborati', oggi())}
  `, contr ? 'In vigore' : 'Consegna', rp.guarda)
  if (!v) return
  aggiorna((l) => chiudi(l, r.id, v.data || oggi()), contr ? `Contratto ${sigla(r.numero)} in vigore: ora si apre il SAL n. 1` : `${sigla(r.numero)} consegnata: ora è in sola lettura`)
  if (!contr && haParte(L, 'documenti') && L.revisioni.find((x) => x.id === r.id)?.stato === 'chiusa') await proponiConsegnaDocumenti(r.fase)
}

export async function lvRiapri(): Promise<void> {
  const a = av()
  if (a) {
    const ok = await openModal({ title: `Riaprire il ${titoloAvanzamento(a)}?`, message: 'Torna in bozza e le misure si possono cambiare. Se è già stato firmato o pagato, la correzione va fatta nel SAL successivo.', actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Riapri', variant: 'accent', value: true }] })
    if (ok === true) aggiorna((l) => riapriAvanzamento(l, a.id), `${titoloAvanzamento(a)} di nuovo in bozza`)
    return
  }
  const r = rev(); if (!r) return
  const ok = await openModal({ title: `Riaprire ${sigla(r.numero)}?`, message: 'Torna in lavorazione e si può modificare. Se la revisione è già stata consegnata a qualcuno, meglio farne una nuova.', actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Riapri', variant: 'accent', value: true }] })
  if (ok === true) aggiorna((l) => riapri(l, r.id), `${sigla(r.numero)} di nuovo in lavorazione`)
}

/** «Elimina revisione»: un computo aperto su cui niente poggia; si chiede prima. */
export async function lvEliminaRevisione(): Promise<void> {
  const r = rev(); if (!r) return
  const no = motivoNonSiElimina(L, r.id)
  if (no) { toast(`${sigla(r.numero)} non si elimina: ${no.charAt(0).toLowerCase()}${no.slice(1)}`); return }
  const voci = r.voci.length
  const ok = await openModal({
    title: `Eliminare ${sigla(r.numero)}${nomeSenzaSigla(r.nome, r.numero) ? ` «${nomeSenzaSigla(r.nome, r.numero)}»` : ''}?`,
    message: `La revisione esce dal lavoro${voci ? ` con ${voci === 1 ? 'la sua voce' : `le sue ${voci} voci`}, le misure, il quadro economico e le offerte` : ''}. Le altre revisioni restano com'erano. Finché non salvi, si torna indietro riaprendo il file senza salvare.`,
    actions: [{ label: 'Annulla', variant: 'ghost', value: false }, { label: 'Elimina', variant: 'accent', value: true }],
  })
  if (ok !== true) return
  const prima = [...L.revisioni].filter((x) => x.id !== r.id && x.ordine < r.ordine).sort((a, b) => b.ordine - a.ordine)[0]
  if (aggiorna((l) => eliminaRevisione(l, r.id), `${sigla(r.numero)} eliminata`)) apri(prima?.id ?? L.revisioni[0]?.id ?? null)
}

/**
 * Dalla pagina iniziale, «Lavoro privato»: anche nel privato si parte dal
 * computo, e poi la contabilità. L'opera è privata e l'incarico è tutto il
 * lavoro (progetto, direzione lavori, sicurezza): si ritocca nei Dati del lavoro.
 */
export async function lvIniziaPrivato(): Promise<void> {
  aggiorna((l) => impostaContabilita(l, { privato: true, incarico: { ruoli: ['progettista', 'dl', 'csp', 'cse'] } }))
  await lvNuovoComputo()
}

/**
 * Dalla pagina iniziale, «Costi della sicurezza»: l'incarico è quello del CSP, che
 * li stima col PSC (il CSE è un altro incarico: si aggiunge nei Dati del lavoro, se
 * c'è). Un incarico già dichiarato resta, col CSP in più. Il computo è quello dei costi della
 * sicurezza (apprestamenti, misure, impianti: le voci dell'All. XV p. 4.1.1).
 * Il computo dei lavori del progettista, se c'è, si importa a parte da XPWE.
 */
export async function lvIniziaSicurezza(): Promise<void> {
  aggiorna((l) => impostaContabilita(l, { incarico: { ruoli: [...new Set([...(incaricoDi(l)?.ruoli ?? []), 'csp' as const])] } }))
  await lvNuovoComputo(undefined, { fase: 'esecutivo' })
}

