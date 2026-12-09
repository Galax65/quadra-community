/**
 * Il collegamento con Archicad: l'interfaccia JSON che Archicad apre sulla
 * porta locale (19723 e seguenti) quando è aperto. Niente Python, niente
 * componenti aggiuntivi: solo i comandi ufficiali «API.*».
 *
 * Ogni richiesta è un POST con { command, parameters }; la risposta è
 * { succeeded, result } oppure { succeeded:false, error:{ code, message } }.
 * Le misure arrivano in unità SI (m, m², m³).
 *
 * Questo modulo resta piccolo apposta: la prova (prova-collegamento.mjs) lo
 * usa per capire che cosa Archicad sa dare, prima di portarlo in Quadra.
 */

export const PORTE = Array.from({ length: 22 }, (_, i) => 19723 + i)

/** Una richiesta all'interfaccia JSON di Archicad. Lancia un errore leggibile. */
export async function chiama(porta, comando, parametri, { attesaMs = 60_000 } = {}) {
  const corpo = { command: comando.includes('.') ? comando : 'API.' + comando }
  if (parametri !== undefined) corpo.parameters = parametri
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), attesaMs)
  try {
    const r = await fetch(`http://127.0.0.1:${porta}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
      signal: ctrl.signal,
    })
    const j = await r.json()
    if (!j.succeeded) {
      const e = new Error(`${corpo.command}: ${j.error?.message || 'errore'} (${j.error?.code ?? '?'})`)
      e.risposta = j
      throw e
    }
    return j.result
  } finally {
    clearTimeout(timer)
  }
}

/** Le istanze di Archicad aperte: [{ porta, versione, build, lingua }]. */
export async function trovaArchicad() {
  const trovate = []
  await Promise.all(PORTE.map(async (porta) => {
    try {
      const vivo = await chiama(porta, 'IsAlive', undefined, { attesaMs: 800 })
      if (!vivo?.isAlive) return
      let info = {}
      try { info = await chiama(porta, 'GetProductInfo', undefined, { attesaMs: 2000 }) } catch { /* versioni vecchie */ }
      trovate.push({ porta, versione: info.version, build: info.buildNumber, lingua: info.languageCode })
    } catch { /* nessuno su questa porta */ }
  }))
  return trovate.sort((a, b) => a.porta - b.porta)
}

/** Divide un elenco in blocchi (Archicad regge meglio richieste da qualche centinaio di elementi). */
export function aBlocchi(elenco, n = 300) {
  const out = []
  for (let i = 0; i < elenco.length; i += n) out.push(elenco.slice(i, i + n))
  return out
}

/** Il valore leggibile di una proprietà come la restituisce Archicad. */
export function valore(pv) {
  const v = pv?.propertyValue
  if (!v || v.status !== 'normal') return null
  if (v.value && typeof v.value === 'object' && !Array.isArray(v.value)) return v.value.displayValue ?? v.value.nonLocalizedValue ?? JSON.stringify(v.value)
  if (Array.isArray(v.value)) return v.value.map((x) => (x && typeof x === 'object' ? x.displayValue ?? x.nonLocalizedValue : x)).join('; ')
  return v.value
}

/**
 * Il piano dell'elemento. L'interfaccia JSON di Archicad 29 non espone una
 * proprietà nativa leggibile per il piano ospite: serve una proprietà
 * ESPRESSIONE di testo, definita dall'utente, che vale «Piano Ospite / Nome».
 * Il gruppo non conta: si riconosce dal nome (come faceva Dedalo).
 */
const NOMI_PIANO = new Set(['pianoospite', 'bimpianoospite', 'pianoospitenome', 'pianodiappartenenza', 'homestory', 'homestoryname'])
export function proprietaPiano(nomiProprieta) {
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  return nomiProprieta.find((p) => p.type !== 'BuiltIn' && NOMI_PIANO.has(norm((p.localizedName || []).at(-1)))) || null
}
