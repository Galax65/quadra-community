/**
 * QUADRO ECONOMICO dell'intervento (D.Lgs. 36/2023, All. I.7 art. 5 per i contenuti
 * del progetto): A) lavori, B) somme a disposizione della stazione appaltante.
 *
 * A1 lavori (dal computo, escluse le voci di sicurezza) · A2 oneri della sicurezza
 * non soggetti a ribasso (voci di sicurezza del computo + eventuale importo da PSC).
 *
 * Le righe B sono LIBERE: nessuna riga fissa, si aggiungono, si tolgono e si
 * cambiano tutte. Ognuna è un importo, oppure una percentuale di una BASE che
 * rimanda ad altri dati del quadro:
 *  - «A», «A1», «A2»: i lavori;
 *  - il codice di un'altra riga B che viene prima (anche più codici: «B2+B3»);
 *  - «cat:<categoria>»: l'importo di una categoria del computo, per l'IVA che
 *    cambia da una categoria all'altra (10% su una, 22% su un'altra);
 *  - «CORR»: i corrispettivi professionali calcolati nel lavoro.
 * Un riferimento che non si trova (o che viene dopo) vale zero ed è segnalato.
 * Le righe tipiche si propongono su richiesta (righeBTipiche), mai da sole.
 */

export interface RigaQE {
  codice: string
  descrizione: string
  /** 'importo' = valore in euro; 'percentuale' = valore % della base. */
  tipo: 'importo' | 'percentuale'
  valore: number
  base?: string
}

export interface QuadroEconomico {
  /** Oneri della sicurezza aggiunti a mano (es. costi da PSC non computati a voci). */
  sicurezzaExtra?: number
  righeB: RigaQE[]
}

export interface RisultatoQE {
  a1: number
  a2: number
  a: number
  righeB: (RigaQE & { importo: number; avviso?: string })[]
  b: number
  totale: number
  /** I riferimenti che non tornano, riga per riga. */
  avvisi: { codice: string; testo: string }[]
}

/** I dati fuori dal quadro a cui una riga può rimandare. */
export interface ContestoQE {
  /** Importo di ogni categoria del computo (lavori e sicurezza), per nome. */
  categorie?: Record<string, number>
  /** Altri valori con nome: CORR = corrispettivi professionali. */
  valori?: Record<string, number>
}

const r2 = (n: number): number => { const x = Math.abs(n) * 100; return Math.sign(n) * Math.round(Number(x.toPrecision(15))) / 100 }
const PREFISSO_CAT = 'cat:'

/**
 * Le somme a disposizione più comuni, da AGGIUNGERE quando servono: un punto di
 * partenza, non uno schema fisso. I codici si rinumerano da dove si aggiungono.
 */
export function righeBTipiche(): RigaQE[] {
  return [
    { codice: 'B1', descrizione: 'IVA sui lavori', tipo: 'percentuale', valore: 10, base: 'A' },
    { codice: 'B2', descrizione: 'Spese tecniche (progettazione, direzione lavori, sicurezza)', tipo: 'importo', valore: 0 },
    { codice: 'B3', descrizione: 'Contributo previdenziale sulle spese tecniche', tipo: 'percentuale', valore: 4, base: 'B2' },
    { codice: 'B4', descrizione: 'IVA sulle spese tecniche e contributi', tipo: 'percentuale', valore: 22, base: 'B2+B3' },
    { codice: 'B5', descrizione: 'Incentivi per funzioni tecniche (art. 45 D.Lgs. 36/2023)', tipo: 'percentuale', valore: 2, base: 'A' },
    { codice: 'B6', descrizione: 'Imprevisti', tipo: 'percentuale', valore: 5, base: 'A' },
    { codice: 'B7', descrizione: 'Contributo ANAC', tipo: 'importo', valore: 0 },
    { codice: 'B8', descrizione: 'Accantonamento per la revisione dei prezzi (art. 60 c. 5 D.Lgs. 36/2023)', tipo: 'importo', valore: 0 },
    { codice: 'B9', descrizione: 'Arrotondamenti', tipo: 'importo', valore: 0 },
  ]
}

/**
 * LE SOMME DEL QUADRO PER LA REVISIONE DEI PREZZI (art. 60 c. 5 lett. a): le righe
 * accantonate apposta («revisione» nella descrizione) e, nel limite del 50%, gli
 * imprevisti. Le altre fonti (ribassi d'asta, somme di interventi ultimati: lett.
 * b e c) dipendono da atti della stazione appaltante: non si contano qui.
 */
export function risorseRevisione(r: Pick<RisultatoQE, 'righeB'>): { accantonate: number; imprevisti: number; totale: number } {
  const accantonate = r2(r.righeB.filter((x) => /revisione/i.test(x.descrizione)).reduce((s, x) => s + x.importo, 0))
  const imprevisti = r2(r.righeB.filter((x) => /imprevist/i.test(x.descrizione) && !/revisione/i.test(x.descrizione)).reduce((s, x) => s + x.importo, 0) / 2)
  return { accantonate, imprevisti, totale: r2(accantonate + imprevisti) }
}

export function normalizzaQE(q: Partial<QuadroEconomico> | undefined | null): QuadroEconomico {
  const righe = Array.isArray(q?.righeB) ? q!.righeB.filter(r => r && typeof r.codice === 'string') : []
  return {
    sicurezzaExtra: Number(q?.sicurezzaExtra) || 0,
    righeB: righe.map(r => ({
      codice: String(r.codice).trim(),
      descrizione: String(r.descrizione ?? ''),
      tipo: r.tipo === 'percentuale' ? 'percentuale' : 'importo',
      valore: Number(r.valore) || 0,
      base: r.base ? String(r.base).trim() : undefined,
    })),
  }
}

/** La base scritta, divisa nei suoi riferimenti («B2+B3», «cat:Opere edili+cat:Impianti»). */
export const riferimentiBase = (base: string | undefined): string[] => (base || 'A').split('+').map(s => s.trim()).filter(Boolean)

/** Le righe aggiunte in coda rinumerate: B(n+1), B(n+2)…, e le loro basi che rimandano fra loro aggiornate. */
export function accodaRighe(esistenti: RigaQE[], nuove: RigaQE[]): RigaQE[] {
  const usati = new Set(esistenti.map(r => r.codice.toUpperCase()))
  let n = esistenti.length
  const mappa = new Map<string, string>()
  for (const r of nuove) {
    let c: string
    do c = `B${++n}`; while (usati.has(c))
    usati.add(c); mappa.set(r.codice.toUpperCase(), c)
  }
  return [...esistenti, ...nuove.map(r => ({
    ...r,
    codice: mappa.get(r.codice.toUpperCase())!,
    ...(r.base ? { base: riferimentiBase(r.base).map(t => mappa.get(t.toUpperCase()) ?? t).join('+') } : {}),
  }))]
}

/** Una riga di IVA per ogni categoria del computo: l'aliquota si cambia poi riga per riga. */
export function righeIvaPerCategoria(categorie: Record<string, number>, aliquota = 10): RigaQE[] {
  return Object.keys(categorie).map((nome, i) => ({ codice: `IVA${i + 1}`, descrizione: `IVA sui lavori — ${nome}`, tipo: 'percentuale' as const, valore: aliquota, base: `${PREFISSO_CAT}${nome}` }))
}

/** Le basi che una riga può usare: quelle dei lavori, le righe prima di lei, le categorie, gli altri valori. */
export function basiDisponibili(q: QuadroEconomico, i: number, ctx: ContestoQE = {}): { valore: string; etichetta: string }[] {
  return [
    { valore: 'A', etichetta: 'A — totale lavori' }, { valore: 'A1', etichetta: 'A1 — lavori senza sicurezza' }, { valore: 'A2', etichetta: 'A2 — oneri della sicurezza' },
    ...q.righeB.slice(0, i).map(r => ({ valore: r.codice, etichetta: `${r.codice} — ${r.descrizione || 'riga B'}` })),
    ...Object.keys(ctx.categorie || {}).map(c => ({ valore: `${PREFISSO_CAT}${c}`, etichetta: `categoria «${c}»` })),
    ...Object.keys(ctx.valori || {}).map(k => ({ valore: k, etichetta: k === 'CORR' ? 'CORR — corrispettivi professionali' : k })),
  ]
}

/**
 * Calcola il quadro. `lavori` = importo totale del computo, `sicurezza` = parte del
 * computo fatta di voci di sicurezza. Le basi che rimandano a righe B si risolvono
 * nell'ordine (una riga può riferirsi solo a righe che la precedono).
 */
export function calcolaQE(q: QuadroEconomico, lavori: number, sicurezza = 0, ctx: ContestoQE = {}): RisultatoQE {
  const a2 = r2(sicurezza + (q.sicurezzaExtra ?? 0))
  const a1 = r2(lavori - sicurezza)
  const a = r2(a1 + a2)
  const val = new Map<string, number>([['A', a], ['A1', a1], ['A2', a2]])
  for (const [k, v] of Object.entries(ctx.valori || {})) val.set(k.toUpperCase(), v)
  const cat = new Map(Object.entries(ctx.categorie || {}).map(([k, v]) => [k.trim().toLowerCase(), v]))
  const codici = new Set(q.righeB.map(r => r.codice.toUpperCase()))
  const avvisi: RisultatoQE['avvisi'] = []
  const righeB = q.righeB.map(r => {
    let importo = r.valore
    let avviso: string | undefined
    if (r.tipo === 'percentuale') {
      let base = 0
      const mancanti: string[] = []
      for (const t of riferimentiBase(r.base)) {
        if (t.toLowerCase().startsWith(PREFISSO_CAT)) {
          const v = cat.get(t.slice(PREFISSO_CAT.length).trim().toLowerCase())
          if (v == null) mancanti.push(`la categoria «${t.slice(PREFISSO_CAT.length).trim()}» non è nel computo`); else base += v
          continue
        }
        const v = val.get(t.toUpperCase())
        if (v != null) { base += v; continue }
        mancanti.push(codici.has(t.toUpperCase()) ? `${t} viene dopo: una riga può usare solo le righe prima di lei` : `«${t}» non è un dato del quadro`)
      }
      if (mancanti.length) { avviso = mancanti.join('; '); avvisi.push({ codice: r.codice, testo: avviso }) }
      importo = base * r.valore / 100
    }
    importo = r2(importo)
    val.set(r.codice.toUpperCase(), importo)
    return { ...r, importo, ...(avviso ? { avviso } : {}) }
  })
  const b = r2(righeB.reduce((s, r) => s + r.importo, 0))
  return { a1, a2, a, righeB, b, totale: r2(a + b), avvisi }
}
