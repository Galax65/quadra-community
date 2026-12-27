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
 *  - gli altri valori con nome del contesto.
 *
 * Le righe B sono libere: importi, percentuali di una base, oppure PER DIFFERENZA
 * da un TOTALE FISSO dell'intervento (di solito è dato: «imprevisti e
 * arrotondamenti» prende quello che resta, senza arrotondare). I codici B si
 * rinumerano da soli nell'ordine delle righe, e i rimandi li seguono; togliendo
 * una riga, i rimandi a lei spariscono (e le righe che vivevano solo di lei).
 * Il quadro CONTROLLA L'IVA: che copra tutti i lavori una volta sola, e quali
 * somme a disposizione restano senza. Una riga può ricordare la PARCELLA da cui viene il
 * suo importo: il numero resta quello scritto, ma se la parcella ora dà altro il
 * quadro lo dice (parcellaOra) e si aggiorna solo a richiesta.
 * Un riferimento che non si trova (o che viene dopo) vale zero ed è segnalato.
 * Le righe tipiche si propongono su richiesta (righeBTipiche), mai da sole.
 */

export interface RigaQE {
  codice: string
  descrizione: string
  /**
   * 'importo' = valore in euro; 'percentuale' = valore % della base; 'differenza' =
   * quello che manca al totale fisso, esatto (una riga sola: imprevisti e arrotondamenti).
   */
  tipo: 'importo' | 'percentuale' | 'differenza'
  valore: number
  base?: string
  /** La parcella da cui è stato preso l'importo (id, in Lavoro): resta scritto, non segue da solo. */
  parcella?: string
}

export interface QuadroEconomico {
  /** Oneri della sicurezza aggiunti a mano (es. costi da PSC non computati a voci). */
  sicurezzaExtra?: number
  righeB: RigaQE[]
  /** Il totale dell'intervento, fisso: le righe per differenza lo fanno tornare. */
  totaleFisso?: number | null
}

export interface RisultatoQE {
  a1: number
  a2: number
  a: number
  righeB: (RigaQE & { importo: number; avviso?: string; parcellaNome?: string; parcellaOra?: number })[]
  b: number
  totale: number
  /** Il totale fisso, se c'è; e quanto A + B se ne scosta (0 quando la riga per differenza lo fa tornare). */
  totaleFisso?: number
  scarto?: number
  /** I controlli sull'IVA, se il quadro ha righe di IVA: che cosa non torna, in chiaro. */
  controlliIva?: string[]
  /** I riferimenti che non tornano, riga per riga. */
  avvisi: { codice: string; testo: string; /** Un consiglio per chi compila: non va sulla carta. */ consiglio?: true }[]
}

/** I dati fuori dal quadro a cui una riga può rimandare. */
export interface ContestoQE {
  /** Importo di ogni categoria del computo (lavori e sicurezza), per nome. */
  categorie?: Record<string, number>
  /** I lavori al lordo del ribasso, dove A1 è al netto (una perizia): per la base «A lordo». */
  lavoriLordi?: number
  /** Altri valori con nome, da usare come base. */
  valori?: Record<string, number>
  /** Le parcelle del lavoro: nome e totale di oggi, per dire se una riga presa da una parcella è rimasta indietro. */
  parcelle?: Record<string, { nome: string; totale: number }>
}

const r2 = (n: number): number => { const x = Math.abs(n) * 100; return Math.sign(n) * Math.round(Number(x.toPrecision(15))) / 100 }
const PREFISSO_CAT = 'cat:'
/** 1700 → «1.700,00»: sempre col punto delle migliaia (l'italiano di Intl non lo mette sotto 10.000). */
const euroTesto = (n: number): string => { const [i, d] = Math.abs(n).toFixed(2).split('.'); return `${i.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${d}` }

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
    { codice: 'B5', descrizione: 'Incentivi per funzioni tecniche (art. 45 D.Lgs. 36/2023)', tipo: 'percentuale', valore: 2, base: 'A lordo' },
    { codice: 'B6', descrizione: 'Contributo ANAC', tipo: 'importo', valore: 0 },
    { codice: 'B7', descrizione: 'Accantonamento per la revisione dei prezzi (art. 60 c. 5 D.Lgs. 36/2023)', tipo: 'importo', valore: 0 },
    { codice: 'B8', descrizione: 'Imprevisti e arrotondamenti', tipo: 'differenza', valore: 0 },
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
  const fisso = q?.totaleFisso != null && Number.isFinite(Number(q.totaleFisso)) && Number(q.totaleFisso) > 0 ? Number(q.totaleFisso) : null
  return {
    sicurezzaExtra: Number(q?.sicurezzaExtra) || 0,
    righeB: rinumera(righe.map(r => {
      const tipo: RigaQE['tipo'] = r.tipo === 'percentuale' || r.tipo === 'differenza' ? r.tipo : 'importo'
      return {
        codice: String(r.codice).trim(),
        descrizione: String(r.descrizione ?? ''),
        tipo,
        valore: tipo === 'differenza' ? 0 : Number(r.valore) || 0,
        base: tipo === 'percentuale' && r.base ? String(r.base).trim() : undefined,
        ...(tipo === 'importo' && r.parcella ? { parcella: String(r.parcella) } : {}),
      }
    })),
    ...(fisso != null ? { totaleFisso: fisso } : {}),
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

/**
 * I codici B1, B2… nell'ordine delle righe, e i rimandi delle basi che li
 * seguono. Un rimando a un codice che non c'è resta com'è (il quadro lo segnala).
 */
export function rinumera(righe: RigaQE[]): RigaQE[] {
  const mappa = new Map<string, string>()
  righe.forEach((r, i) => { const k = r.codice.trim().toUpperCase(); if (!mappa.has(k)) mappa.set(k, `B${i + 1}`) })
  return righe.map((r, i) => ({
    ...r,
    codice: `B${i + 1}`,
    ...(r.base ? { base: riferimentiBase(r.base).map(t => mappa.get(t.toUpperCase()) ?? t).join('+') } : {}),
  }))
}

/** Toglie una riga e i rimandi a lei; una riga che viveva solo di lei (la cassa sulle spese tolte) se ne va anche lei. */
export function togliRiga(righe: RigaQE[], i: number): { righe: RigaQE[]; tolte: string[] } {
  const tolte: string[] = []
  let resto = [...righe]
  const via = (idx: number): void => {
    const r = resto[idx]; if (!r) return
    tolte.push(r.descrizione || r.codice)
    const k = r.codice.toUpperCase()
    resto = resto.filter((_, j) => j !== idx)
    // i rimandi a lei: via dalla base; se la base resta vuota, via la riga
    for (let j = 0; j < resto.length; j++) {
      const x = resto[j]
      if (x.tipo !== 'percentuale' || !x.base) continue
      const t = riferimentiBase(x.base)
      if (!t.some(y => y.toUpperCase() === k)) continue
      const nuova = t.filter(y => y.toUpperCase() !== k)
      resto[j] = { ...x, base: nuova.join('+') }
      if (!nuova.length) { via(j); j = -1 }
    }
  }
  via(i)
  return { righe: rinumera(resto), tolte }
}

const chiaveRiga = (d: string): string => d.trim().toLowerCase().replace(/\s+/g, ' ')
/** «IVA sui lavori» vale per tutte le IVA sui lavori (anche quelle per categoria). */
const ivaLavori = (d: string): boolean => /^iva sui lavori\b/i.test(d.trim())

/**
 * LE RIGHE PREDISPOSTE (tipiche, IVA per categoria, spese tecniche, imprevisti):
 * una riga che c'è già con la stessa descrizione si RIFÀ al suo posto (l'importo
 * scritto resta), le altre si aggiungono prima della riga per differenza, che
 * chiude il quadro. I rimandi fra le nuove seguono, e tutto si rinumera.
 */
export function integraRighe(esistenti: RigaQE[], nuove: RigaQE[], o: { sostituisci?: boolean } = { sostituisci: true }): RigaQE[] {
  // ogni riga ha un'identità provvisoria: E<n> le esistenti, N<n> le nuove
  type R = RigaQE & { _k: string }
  const out: R[] = esistenti.map((r, i) => ({ ...r, _k: `E${i}` }))
  const kEsistente = new Map<string, string>()
  esistenti.forEach((r, i) => { const c = r.codice.toUpperCase(); if (!kEsistente.has(c)) kEsistente.set(c, `E${i}`) })
  const kNuova = new Map<string, string>()
  const aggiunte: R[] = []
  nuove.forEach((n, i) => {
    const k = chiaveRiga(n.descrizione)
    const idx = !o.sostituisci || !k ? -1 : out.findIndex(r => chiaveRiga(r.descrizione) === k || (ivaLavori(n.descrizione) && ivaLavori(r.descrizione) && (n.base || 'A') === (r.base || 'A')))
    if (idx >= 0) {
      const prima = out[idx]
      const valore = n.tipo === 'importo' && prima.tipo === 'importo' && prima.valore ? prima.valore : n.valore
      out[idx] = { ...n, valore, ...(prima.parcella && n.tipo === 'importo' && !n.parcella ? { parcella: prima.parcella } : {}), _k: prima._k, _nuova: true } as R
      kNuova.set(n.codice.toUpperCase(), prima._k)
    } else {
      const x = { ...n, _k: `N${i}`, _nuova: true } as R
      aggiunte.push(x)
      kNuova.set(n.codice.toUpperCase(), x._k)
    }
  })
  const primaDiff = out.findIndex(r => r.tipo === 'differenza')
  const diffNuove = aggiunte.filter(r => r.tipo === 'differenza')
  const altre = aggiunte.filter(r => r.tipo !== 'differenza')
  const tutte = primaDiff < 0 ? [...out, ...altre, ...diffNuove] : [...out.slice(0, primaDiff), ...altre, ...out.slice(primaDiff), ...diffNuove]
  // i rimandi: delle nuove verso le nuove, delle esistenti verso le esistenti; poi i codici veri
  const posto = new Map<string, string>(); tutte.forEach((r, i) => posto.set(r._k, `B${i + 1}`))
  return tutte.map((r, i) => {
    const nuova = (r as R & { _nuova?: boolean })._nuova
    const { _k: _x, _nuova: _y, ...pulita } = r as R & { _nuova?: boolean }
    const base = r.base ? riferimentiBase(r.base).map(t => { const k = (nuova ? kNuova : kEsistente).get(t.toUpperCase()); return k ? posto.get(k)! : t }).join('+') : undefined
    return { ...pulita, codice: `B${i + 1}`, ...(base !== undefined ? { base } : {}) }
  })
}

/** Le righe nuove (una riga libera, le spese di una parcella), senza sostituirne nessuna, prima della riga per differenza. */
export const inserisciRighe = (esistenti: RigaQE[], nuove: RigaQE[]): RigaQE[] => integraRighe(esistenti, nuove, { sostituisci: false })

/** Imprevisti e arrotondamenti: una riga sola, per differenza dal totale fisso. */
export function righeDifferenza(): RigaQE[] {
  return [{ codice: 'D1', descrizione: 'Imprevisti e arrotondamenti', tipo: 'differenza', valore: 0 }]
}

/** Una riga di IVA per ogni categoria del computo: l'aliquota si cambia poi riga per riga. */
export function righeIvaPerCategoria(categorie: Record<string, number>, aliquota = 10): RigaQE[] {
  return Object.keys(categorie).map((nome, i) => ({ codice: `IVA${i + 1}`, descrizione: `IVA sui lavori — ${nome}`, tipo: 'percentuale' as const, valore: aliquota, base: `${PREFISSO_CAT}${nome}` }))
}

/** Le basi che una riga può usare: quelle dei lavori, le righe prima di lei, le categorie, gli altri valori. */
export function basiDisponibili(q: QuadroEconomico, i: number, ctx: ContestoQE = {}): { valore: string; etichetta: string }[] {
  return [
    { valore: 'A', etichetta: 'A — totale lavori' }, { valore: 'A1', etichetta: 'A1 — lavori senza sicurezza' }, { valore: 'A2', etichetta: 'A2 — oneri della sicurezza' },
    { valore: 'A lordo', etichetta: 'A lordo — lavori prima del ribasso, e sicurezza' },
    ...q.righeB.slice(0, i).map(r => ({ valore: r.codice, etichetta: `${r.codice} — ${r.descrizione || 'riga B'}` })),
    ...Object.keys(ctx.categorie || {}).map(c => ({ valore: `${PREFISSO_CAT}${c}`, etichetta: `categoria «${c}»` })),
    ...Object.keys(ctx.valori || {}).map(k => ({ valore: k, etichetta: k })),
  ].filter(b => !q.righeB.some(r => r.tipo === 'differenza' && r.codice === b.valore))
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
  const val = new Map<string, number>([['A', a], ['A1', a1], ['A2', a2], ['A LORDO', r2((ctx.lavoriLordi ?? a1) + a2)]])
  for (const [k, v] of Object.entries(ctx.valori || {})) val.set(k.toUpperCase(), v)
  const cat = new Map(Object.entries(ctx.categorie || {}).map(([k, v]) => [k.trim().toLowerCase(), v]))
  const codici = new Set(q.righeB.map(r => r.codice.toUpperCase()))
  const avvisi: RisultatoQE['avvisi'] = []
  const perDifferenza = new Set(q.righeB.filter(r => r.tipo === 'differenza').map(r => r.codice.toUpperCase()))
  const righeB: RisultatoQE['righeB'] = q.righeB.map(r => {
    let importo = r.tipo === 'differenza' ? 0 : r.valore
    let avviso: string | undefined
    if (r.tipo === 'percentuale') {
      let base = 0
      const mancanti: string[] = []
      for (const t of riferimentiBase(r.base)) {
        if (t.toLowerCase().startsWith(PREFISSO_CAT)) {
          const v = cat.get(t.slice(PREFISSO_CAT.length).trim().toLowerCase())
          if (v == null) mancanti.push(`la categoria «${t.slice(PREFISSO_CAT.length).trim()}» non è fra quelle dei lavori`); else base += v
          continue
        }
        if (perDifferenza.has(t.toUpperCase())) { mancanti.push(`${t} è per differenza: non può fare da base`); continue }
        const v = val.get(t.toUpperCase())
        if (v != null) { base += v; continue }
        mancanti.push(codici.has(t.toUpperCase()) ? `${t} viene dopo: una riga può usare solo le righe prima di lei` : `«${t}» non è un dato del quadro`)
      }
      if (mancanti.length) { avviso = mancanti.join('; '); avvisi.push({ codice: r.codice, testo: avviso }) }
      importo = base * r.valore / 100
    }
    importo = r2(importo)
    val.set(r.codice.toUpperCase(), importo)
    // la parcella da cui viene: il numero resta, ma se lei ora dà altro si dice
    const pc = r.tipo === 'importo' && r.parcella ? ctx.parcelle?.[r.parcella] : undefined
    const parcella = r.tipo === 'importo' && r.parcella ? (pc ? { parcellaNome: pc.nome, ...(Math.abs(pc.totale - r.valore) >= 0.005 ? { parcellaOra: pc.totale } : {}) } : { parcellaNome: '(parcella eliminata)' }) : {}
    return { ...r, importo, ...(avviso ? { avviso } : {}), ...parcella }
  })
  // la riga per differenza: quello che manca al totale fisso, esatto; una sola
  const fisso = q.totaleFisso != null && q.totaleFisso > 0 ? q.totaleFisso : undefined
  const idxDiff = righeB.map((r, i) => (r.tipo === 'differenza' ? i : -1)).filter(i => i >= 0)
  const segna = (i: number, testo: string, consiglio = false): void => { righeB[i].avviso = righeB[i].avviso ? `${righeB[i].avviso}; ${testo}` : testo; avvisi.push({ codice: righeB[i].codice, testo, ...(consiglio ? { consiglio: true as const } : {}) }) }
  idxDiff.slice(1).forEach(i => segna(i, 'una sola riga per differenza: questa vale zero'))
  if (idxDiff.length) {
    const i = idxDiff[0]
    if (fisso == null) segna(i, 'per differenza: manca il totale fisso dell\'intervento')
    else {
      righeB[i].importo = r2(fisso - a - righeB.reduce((s, r, j) => s + (j === i ? 0 : r.importo), 0))
      const imp = righeB[i].importo
      if (imp < 0) segna(i, `il totale fisso non basta: mancano € ${euroTesto(-imp)}`)
      else if (a > 0 && /imprevist/i.test(righeB[i].descrizione)) {
        const pc = imp / a * 100
        if (pc < 5 || pc > 10) segna(i, `gli imprevisti sono il ${pc.toFixed(1).replace('.', ',')}% dei lavori: di solito fra il 5% e il 10%`, true)
      }
    }
  }
  const b = r2(righeB.reduce((s, r) => s + r.importo, 0))
  const totale = r2(a + b)
  const controlliIva = controllaIva(righeB, { a, a1, a2 }, cat)
  return { a1, a2, a, righeB, b, totale, avvisi, ...(fisso != null ? { totaleFisso: fisso, scarto: r2(totale - fisso) } : {}), ...(controlliIva.length ? { controlliIva } : {}) }
}

/**
 * IL CONTROLLO DELL'IVA, se il quadro ne ha: le righe di IVA (una «% di» con
 * «IVA» nella descrizione) devono coprire i lavori A una volta sola (con A, con
 * A1 + A2, o con le categorie); e le somme a disposizione che nessuna IVA prende
 * si elencano, perché qualcuna è giusto che non l'abbia (incentivi, ANAC) e
 * qualcuna no (rilievi, allacciamenti).
 */
function controllaIva(righe: RisultatoQE['righeB'], lav: { a: number; a1: number; a2: number }, cat: Map<string, number>): string[] {
  const iva = righe.filter(r => r.tipo === 'percentuale' && /\biva\b/i.test(r.descrizione))
  if (!iva.length) return []
  const out: string[] = []
  let coperto = 0
  const prese = new Set<string>()
  for (const r of iva) {
    for (const t of riferimentiBase(r.base)) {
      const k = t.toUpperCase()
      if (k === 'A') coperto += lav.a
      else if (k === 'A1') coperto += lav.a1
      else if (k === 'A2') coperto += lav.a2
      else if (t.toLowerCase().startsWith(PREFISSO_CAT)) coperto += cat.get(t.slice(PREFISSO_CAT.length).trim().toLowerCase()) ?? 0
      else prese.add(k)
    }
  }
  coperto = r2(coperto)
  if (Math.abs(coperto - lav.a) >= 0.01) {
    out.push(coperto > lav.a
      ? `L'IVA sui lavori è calcolata su € ${euroTesto(coperto)}, più dei lavori (A € ${euroTesto(lav.a)}): qualcosa è contato due volte (una categoria e le sue sottocategorie, o A e le categorie insieme).`
      : `L'IVA sui lavori è calcolata su € ${euroTesto(coperto)}, ma i lavori (A) sono € ${euroTesto(lav.a)}: mancano € ${euroTesto(lav.a - coperto)} (voci senza categoria, o la sicurezza A2?).`)
  }
  // non si elencano le righe che l'IVA l'hanno dentro («compresi contributi e IVA», «IVA inclusa»)
  // né quelle che per legge non l'hanno (incentivi per funzioni tecniche, contributo ANAC)
  const ivaDentro = (d: string): boolean => /\b(compres[aoie]|inclus[aoie]|comprensiv[aoie])\b[^.;]*\biva\b|\biva\s+(compresa|inclusa)\b/i.test(d)
  const senzaPerLegge = (d: string): boolean => /incentiv|funzioni tecniche|\bANAC\b/i.test(d)
  const senza = righe.filter(r => r.tipo !== 'differenza' && !iva.includes(r) && r.importo !== 0 && !prese.has(r.codice.toUpperCase()) && !ivaDentro(r.descrizione) && !senzaPerLegge(r.descrizione))
  if (senza.length) out.push(`Senza IVA: ${senza.map(r => `${r.codice} ${r.descrizione || '(senza descrizione)'}`).join(', ')}. Controlla che sia giusto.`)
  return out
}

/* ── In perizia: il quadro di progetto e quello della perizia ─────────── */

export interface QuadriPerizia {
  /** Il quadro economico di progetto e quello della perizia. */
  progetto?: RisultatoQE
  perizia?: RisultatoQE
  /** Il ribasso con cui sono al netto i lavori della perizia; a prezzi di elenco, se si conoscono. */
  periziaRibasso?: { pct: number; lordo?: number }
  /** I lavori al lordo del ribasso, divisi per categoria: null dove quel quadro la categoria non ce l'ha. */
  categorie?: CategoriaQuadri[]
}
export interface CategoriaQuadri { nome: string; progetto: number | null; perizia: number | null }
/** Una riga del raffronto: null dove quel quadro la riga non ce l'ha. */
export interface RigaRaffronto { codice: string; codiceProgetto?: string; descrizione: string; progetto: number | null; perizia: number | null; differenza: number; avviso?: string }
/**
 * Le somme a disposizione dei due quadri, riga per riga. Le righe si riconoscono dalla descrizione,
 * non dal codice, che si rinumera; quelle tolte in perizia restano al posto che avevano.
 */
export function raffrontoSomme(progetto: RisultatoQE, perizia: RisultatoQE): RigaRaffronto[] {
  const chiave = (d: string): string => d.trim().toLowerCase().replace(/\s+/g, ' ')
  const libere = progetto.righeB.map((x) => ({ x, preso: false }))
  const out = perizia.righeB.map((y): RigaRaffronto & { _p?: number } => {
    const k = libere.findIndex((z) => !z.preso && chiave(z.x.descrizione) === chiave(y.descrizione)), p = libere[k]
    if (p) p.preso = true
    return { codice: y.codice, descrizione: y.descrizione, progetto: p?.x.importo ?? null, perizia: y.importo, differenza: r2(y.importo - (p?.x.importo ?? 0)),
      ...(p && p.x.codice !== y.codice ? { codiceProgetto: p.x.codice } : {}), ...(y.avviso ? { avviso: y.avviso } : {}), ...(p ? { _p: k } : {}) }
  })
  libere.forEach(({ x, preso }, k) => {
    if (preso) return
    let dopo = out.length
    while (dopo && !((out[dopo - 1]!._p ?? Infinity) < k)) dopo--
    out.splice(dopo, 0, { codice: x.codice, descrizione: x.descrizione, progetto: x.importo, perizia: null, differenza: r2(-x.importo), _p: k })
  })
  return out.map(({ _p: _, ...y }) => y)
}
