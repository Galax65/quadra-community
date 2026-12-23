/**
 * I COMANDI DEL CRONOPROGRAMMA (pagina in cronoprogramma-pagina.ts, calcolo in
 * src/shared/lavoro/cronoprogramma.ts). Ogni campo salva da solo; i numeri si
 * leggono all'italiana (virgola) e un campo vuoto torna al valore calcolato.
 */
import { conCopertinaHtml } from './comandi-stampe'
import { leggiNumeroTesto } from '../../shared/campo-numero'
import { itToISO } from '../../shared/date-it'
import { caricaPrezzario } from '../../shared/prezzari/carica'
import {
  aggiungiFaseLibera, cambiaRaggruppamento, costoOrarioCrono, costoOrarioDa, cronoDi, cronoLavoro, dettagliaFase, impostaContabilita, impostaCrono, modificaFase, nuovoId, riunisciFase,
  leggiChiusure, revisioneCrono, riepilogoPsc, cronoDellaFase, senzaTempi, type Revisione, TIPOLOGIE_OPERE, VOCI_XV, spostaFase, togliFase, type Cronoprogramma, type FaseCrono,
} from '../../shared/lavoro'
import { L, aggiorna, oggi, render, toast } from './stato'
import { stampaHtml } from './comandi-cantiere'
import { cronoHTML, paginaCrono } from './cronoprogramma-pagina'
import { paginaPsc, pscHTML } from './psc-pagina'

/** La pagina com'è adesso. */
export function paginaCronoprogramma(proposte = ''): string {
  const c = cronoDi(L)
  const costo = costoOrarioCrono(L, c)
  if (costo.valore == null) void costoDaiPrezzari()
  return paginaCrono(L, c, revisioneCrono(L, c), cronoLavoro(L), costo, proposte)
}

/**
 * Il costo orario dai prezzari del lavoro, quando né le analisi né l'elenco
 * prezzi hanno un operaio: la media degli operai a ora del primo prezzario che
 * ne ha (si legge una volta per gruppo di prezzari, poi resta nel lavoro).
 */
const provati = new Set<string>()
async function costoDaiPrezzari(): Promise<void> {
  const chiave = L.prezzari.map((p) => p.id).join('|')
  if (!chiave || provati.has(chiave)) return
  provati.add(chiave)
  for (const p of L.prezzari) {
    try {
      const righe = await caricaPrezzario(p.id)
      const stima = costoOrarioDa(righe.map((x) => ({ codice: x.codice, descrizione: [x.liv1, x.liv2, x.liv3, x.desc_short].filter(Boolean).join(' '), um: x.um, prezzo: x.prezzo })), `dal prezzario ${p.nome}`)
      if (stima) { aggiorna((l) => impostaCrono(l, { costoOrarioPrezzario: stima })); return }
    } catch { /* prezzario non leggibile: si prova il prossimo */ }
  }
}

/** Un numero scritto in un campo: null se vuoto, undefined se non è un numero (e lo dice). */
function numero(testo: string): number | null | undefined {
  const t = String(testo).trim()
  if (!t) return null
  const n = leggiNumeroTesto(t)
  if (n == null || !Number.isFinite(n)) { toast('Numero non valido'); render(); return undefined }
  return n
}

export function lvCrSet(chiave: string, valore: string): void {
  const v = String(valore)
  let campi: Partial<Cronoprogramma>
  if (chiave === 'costoOrario' || chiave === 'oreGiorno' || chiave === 'squadraTipo' || chiave === 'giorniSfavorevoli' || chiave === 'imprese') {
    const n = numero(v); if (n === undefined) return
    campi = chiave === 'costoOrario' ? { costoOrario: n }
      : chiave === 'oreGiorno' ? { oreGiorno: n && n > 0 ? n : 8 }
      : chiave === 'squadraTipo' ? { squadraTipo: n && n > 0 ? Math.round(n) : 4 }
      : { [chiave]: n && n > 0 ? Math.round(n) : undefined }
  } else if (chiave === 'inizio') {
    if (v.trim() && !itToISO(v.trim())) { toast('Data non valida: gg/mm/aaaa'); render(); return }
    campi = { inizio: v.trim() || undefined }
  } else if (chiave === 'sabato') campi = { sabato: !!v || undefined }
  else if (chiave === 'revisione') campi = { revisione: v || undefined }
  else if (chiave === 'revisioneCosti') campi = { revisioneCosti: v || undefined }
  else if (chiave === 'chiusure') {
    const { chiusure, scartate } = leggiChiusure(v)
    if (scartate) toast(`${scartate} righ${scartate === 1 ? 'a' : 'e'} senza una data gg/mm/aaaa: non conta${scartate === 1 ? '' : 'no'}`)
    campi = { chiusure }
  } else return
  aggiorna((l) => impostaCrono(l, campi))
}

export function lvCrRaggruppa(valore: string): void {
  const [modo, liv] = String(valore).split(':')
  const c = cronoDi(L)
  const persi = c.fasi.filter((f) => f.gruppo).length
  if (persi && !confirm('Cambiando il raggruppamento le fasi del computo si rifanno: squadre, durate imposte e precedenze scritte su di esse si perdono. Le fasi scritte a mano restano. Continuare?')) { render(); return }
  aggiorna((l) => cambiaRaggruppamento(l, modo === 'wbs' ? 'wbs' : 'categorie', Number(liv) || 1))
}

const NUMERI_FASE = new Set(['incidenza', 'squadra', 'durataImposta', 'sfasamento'])

export function lvCrFase(id: string, campo: string, valore: string): void {
  const v = String(valore)
  let campi: Partial<FaseCrono>
  if (NUMERI_FASE.has(campo)) {
    const n = numero(v); if (n === undefined) return
    campi = { [campo]: n == null ? undefined : campo === 'incidenza' ? n : Math.round(n) } as Partial<FaseCrono>
  } else if (campo === 'dopo') campi = { dopo: v === '~' ? undefined : v }
  else if (campo === 'titolo' || campo === 'impresa') campi = { [campo]: v.trim() || undefined }
  else return
  // «la precedente» è l'assenza del campo: modificaFase toglie i campi undefined
  aggiorna((l) => modificaFase(l, id, campi))
}

/** Divide una fase del computo nei suoi sottogruppi (categoria → sottocategorie). */
export function lvCrDettaglia(chiave: string): void { aggiorna((l) => dettagliaFase(l, chiave)) }
/** Riunisce in una fase i sottogruppi di un gruppo diviso. */
export function lvCrRiunisci(padre: string): void { aggiorna((l) => riunisciFase(l, padre)) }

export function lvCrNuova(): void { aggiorna((l) => aggiungiFaseLibera(l, nuovoId('fase'), 'Nuova fase')) }
export function lvCrTogli(id: string): void { aggiorna((l) => togliFase(l, id)) }
export function lvCrSposta(id: string, verso: number): void { aggiorna((l) => spostaFase(l, id, verso < 0 ? -1 : 1)) }

/** La durata in giorni naturali e consecutivi diventa il tempo utile del contratto. */
export function lvCrRiportaGiorni(): void {
  const e = cronoLavoro(L)
  if (!e?.giorniNaturali) return
  aggiorna((l) => impostaContabilita(l, { giorniUtili: e.giorniNaturali }))
  toast(`Giorni utili: ${e.giorniNaturali}`)
}

/** L'HTML del cronoprogramma (per un'emissione di Documenti), o null se non si fa. */
export function cronoHtmlPerEmissione(rev?: Revisione | null): string | null {
  const f = rev ? cronoDellaFase(L, rev) : { l: L, altraFase: false }
  const e = cronoLavoro(f.l)
  return e ? cronoHTML(f.l, f.altraFase ? senzaTempi(e) : e, revisioneCrono(f.l), oggi(), f.altraFase) : null
}

export function lvCrStampa(): void {
  const e = cronoLavoro(L)
  if (!e) { toast('Il cronoprogramma si fa dal computo'); return }
  stampaHtml('Cronoprogramma', conCopertinaHtml(cronoHTML(L, e, revisioneCrono(L), oggi()), 'Cronoprogramma dei lavori', revisioneCrono(L)))
}

/* ── Il riepilogo per il PSC (psc-pagina.ts, calcolo in shared/lavoro/psc.ts) ── */

export function paginaRiepilogoPsc(): string { return paginaPsc(L, riepilogoPsc(L)) }

/** Metodo A degli uomini-giorno: l'importo di una tipologia di opere. */
export function lvPscTip(id: string, valore: string): void {
  if (!TIPOLOGIE_OPERE.some((t) => t.id === id)) return
  const n = numero(valore); if (n === undefined) return
  const tip = { ...(cronoDi(L).tipologie || {}) }
  if (n && n > 0) tip[id] = n; else delete tip[id]
  aggiorna((l) => impostaCrono(l, { tipologie: tip }))
}

/** Tutto l'importo dei lavori in una tipologia sola (il caso più comune). */
export function lvPscTutto(id: string): void {
  const p = riepilogoPsc(L)
  if (!id || !p || !TIPOLOGIE_OPERE.some((t) => t.id === id)) { render(); return }
  aggiorna((l) => impostaCrono(l, { tipologie: { [id]: p.importoLavori } }))
}

/** La voce dell'All. XV di un articolo di sicurezza, scelta a mano ('' = torna alla proposta). */
export function lvPscClasse(codice: string, lettera: string): void {
  const classi = { ...(cronoDi(L).classiXV || {}) }
  if (VOCI_XV.some((y) => y.lettera === lettera)) classi[codice] = lettera; else delete classi[codice]
  aggiorna((l) => impostaCrono(l, { classiXV: classi }))
}

/** Il riepilogo per il PSC come HTML, per un'emissione di Documenti (null se non c'è un computo). */
export function pscHtmlPerEmissione(rev?: Revisione | null): string | null {
  const p = riepilogoPsc(L, rev)
  return p ? pscHTML(L, p, oggi()) : null
}

export function lvPscStampa(): void {
  const p = riepilogoPsc(L)
  if (!p) { toast('Il riepilogo per il PSC si fa dal computo'); return }
  stampaHtml('Riepilogo PSC', pscHTML(L, p, oggi()))
}
