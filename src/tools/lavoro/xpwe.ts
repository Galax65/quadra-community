/**
 * IL COMPUTO E L'XPWE, andata e ritorno. Verso il file: le voci nell'ordine del
 * computo, con categorie, WBS, misure (formule e detrazioni), lavori a corpo e
 * il loro sotto-computo, sicurezza, nuovi prezzi, analisi. Dal file: ogni voce
 * XPWE diventa un articolo dell'elenco prezzi e una voce con le sue misure.
 * Quello che il tracciato non prevede viaggia nell'estensione Quadra del file.
 * Modulo puro: lo usano main.ts e i test.
 */
import { analisiDellArticolo, caricaVoci, cambiaStruttura, importaAnalisi, nuovoId, diSicurezza, prezzoVoce, quantitaVoce, strutturaDi, type AnalisiImportata, type Articolo, type Lavoro, type Revisione, type Voce } from '../../shared/lavoro'
import { xpweToVoci, type BuildXpweOpts, type VoceComputo, type XpweDoc } from '../../shared/xpwe/xpwe'

const soloQuantita = (v: VoceComputo): boolean => v.misurazioni?.length === 1 && (() => {
  const m = v.misurazioni[0]
  return m.n == null && m.l1 == null && m.l2 == null && m.h == null && !m.descrizione && !m.formule
})()

/** Una voce XPWE → un articolo e una voce del lavoro. */
export function daXpwe(v: VoceComputo): { articolo: Omit<Articolo, 'id'>; voce: Omit<Voce, 'id' | 'articolo'>; chiave?: string } {
  return {
    ...(v.chiave ? { chiave: v.chiave } : {}),
    articolo: {
      codice: v.codice || '', descrizione: (v.desc_short || v.declaratoria || '').trim(), ...(v.declaratoria && v.declaratoria !== v.desc_short ? { estesa: v.declaratoria } : {}),
      um: v.um || '', prezzo: v.prezzo ?? null, origine: v.np ? 'np' : v.analisiPrezzi ? 'analisi' : 'prezzario',
      ...(v.codiceOrig ? { codiceOrig: v.codiceOrig } : {}), ...(v.sicurezza ? { sicurezza: true } : {}),
      ...(v.capitolo?.length ? { capitolo: v.capitolo } : {}),
      ...(v.incMdo ? { incMdo: v.incMdo } : {}), ...(v.soggettoRibasso != null ? { soggettoRibasso: v.soggettoRibasso } : {}),
    },
    voce: {
      // una sola riga con la sola quantità (né fattori, né descrizione, né formule) è una quantità scritta direttamente
      ...(soloQuantita(v) ? { misure: [], quantita: v.misurazioni![0].quantita } : {
        misure: v.misurazioni ? v.misurazioni.map((m) => ({ ...m })) : [],
        ...(!v.misurazioni?.length && v.qty ? { quantita: v.qty } : {}),
      }),
      ...(v.categoria ? { categoria: v.categoria } : {}), ...(v.wbs ? { wbs: v.wbs } : {}), ...(v.corpo ? { corpo: true } : {}),
      ...(v.sottoComputo?.length ? { sottoComputo: v.sottoComputo.map((s) => ({ ...s, id: nuovoId('sc') })) } : {}),
    },
  }
}

/**
 * Una revisione → le voci del file XPWE, nell'ordine del computo (quello manuale:
 * è l'ordine che l'altro programma ritrova), con l'analisi di ogni articolo che ne ha una.
 */
export function versoXpwe(l: Lavoro, r: Revisione): VoceComputo[] {
  const art = new Map(r.articoli.map((a) => [a.id, a]))
  return r.voci.map((v) => {
    const a = art.get(v.articolo)!
    const an = analisiDellArticolo(l, r, a)
    return {
      chiave: v.id, codice: a.codice, desc_short: a.descrizione, declaratoria: a.estesa || a.descrizione, um: a.um, prezzo: prezzoVoce(r, v, a) ?? 0,
      qty: quantitaVoce(v), ...(v.misure.length ? { misurazioni: v.misure } : {}),
      ...(v.categoria ? { categoria: v.categoria } : {}), ...(v.wbs ? { wbs: v.wbs } : {}),
      ...(diSicurezza(v, a) ? { sicurezza: true } : {}), ...(v.corpo ? { corpo: true } : {}),
      ...(v.corpo && v.sottoComputo?.length ? { sottoComputo: v.sottoComputo.map(({ id: _id, ...s }) => s) } : {}),
      ...(a.origine === 'np' ? { np: true } : {}), ...(a.codiceOrig ? { codiceOrig: a.codiceOrig } : {}),
      ...(a.origine === 'analisi' || an ? { analisiPrezzi: true } : {}),
      ...(an ? { analisi: {
        righe: an.righe.map((x) => ({ descrizione: x.descrizione, um: x.um, quantita: x.quantita, prezzo: x.prezzoUnitario, tipo: x.tipo })),
        speseGeneraliPct: an.speseGeneraliPct, utileImpresaPct: an.utileImpresaPct,
        ...(an.oneriAccessoriPct ? { oneriAccessoriPct: an.oneriAccessoriPct } : {}),
        ...(an.quantitaRiferimento && an.quantitaRiferimento !== 1 ? { quantitaRiferimento: an.quantitaRiferimento } : {}),
        ...(an.arrotondamento ? { arrotondamento: an.arrotondamento } : {}),
      } } : {}),
      ...(a.soggettoRibasso != null ? { soggettoRibasso: a.soggettoRibasso } : {}),
      ...(a.incMdo != null ? { incMdo: a.incMdo } : {}),
      ...(a.capitolo?.length ? { capitolo: a.capitolo } : {}),
    }
  })
}

/** La struttura della revisione per il file: ordine dei rami, nomi delle WBS, rami senza voci. */
export function opzioniXpwe(r: Revisione): Pick<BuildXpweOpts, 'ordineCategorie' | 'wbsNodi' | 'categorieDichiarate'> {
  const st = strutturaDi(r)
  return {
    ...(st.ordineLivelli?.length ? { ordineCategorie: st.ordineLivelli } : {}),
    ...(Object.keys(st.wbsNodi).length ? { wbsNodi: st.wbsNodi } : {}),
    ...(st.dichiarate.length ? { categorieDichiarate: st.dichiarate } : {}),
  }
}

/**
 * Un computo XPWE dentro una revisione aperta: le voci con le loro misure, le
 * analisi (collegate ai loro articoli), la struttura (ordine dei rami, nomi delle
 * WBS, rami senza voci). I rami che c'erano restano al loro posto.
 */
/** Voci da un altro formato (il computo da Excel) nella revisione: come l'XPWE, senza struttura né analisi. */
export function computoDaVoci(l: Lavoro, revId: string, voci: VoceComputo[]): Lavoro {
  return caricaVoci(l, revId, voci.map(daXpwe))
}

export function computoDaXpwe(l: Lavoro, revId: string, doc: XpweDoc): { lavoro: Lavoro; voci: number; analisi: number } {
  const voci = xpweToVoci(doc, { richiami: true })
  const analisi = analisiDelleVoci(voci)
  let x = caricaVoci(l, revId, voci.map(daXpwe))
  x = importaAnalisi(x, revId, analisi).lavoro
  if (doc.ordineCategorie?.some((n) => n.length) || doc.wbsNodi || doc.categorieDichiarate) {
    x = cambiaStruttura(x, revId, ({ s }) => {
      if (doc.ordineCategorie?.some((n) => n.length)) s.ordineLivelli = doc.ordineCategorie.map((nuovi, k) => { const c = s.ordineLivelli?.[k] ?? []; return [...c, ...nuovi.filter((n) => !c.includes(n))] })
      if (doc.wbsNodi) s.wbsNodi = { ...doc.wbsNodi, ...s.wbsNodi }
      if (doc.categorieDichiarate) s.dichiarate = [...new Set([...s.dichiarate, ...doc.categorieDichiarate])]
    })
  }
  return { lavoro: x, voci: voci.length, analisi: analisi.length }
}

/** Le analisi che il file porta, una per articolo (codice). */
export function analisiDelleVoci(voci: VoceComputo[]): AnalisiImportata[] {
  const perCodice = new Map<string, AnalisiImportata>()
  for (const v of voci) if (v.analisi && v.codice && !perCodice.has(v.codice)) perCodice.set(v.codice, { codice: v.codice, descrizione: (v.desc_short || v.declaratoria || '').trim(), ...(v.declaratoria && v.declaratoria !== v.desc_short ? { estesa: v.declaratoria } : {}), um: v.um || '', ...v.analisi })
  return [...perCodice.values()]
}
