/**
 * IL PROFILO DEL TECNICO: chi firma gli elaborati e gli atti — titolo, nascita,
 * codice fiscale, partita IVA, ordine e iscrizione, studio. Lo chiedono le
 * asseverazioni, le lettere di trasmissione, le intestazioni.
 *
 * Sta su QUESTO DISPOSITIVO (localStorage) e vale per i lavori dove non è scelto un altro
 * tecnico dello studio (tecnico-lavoro.ts): sono dati
 * della persona, non del lavoro, e nel file .quadra non entrano. Niente default
 * inventati: un campo vuoto resta uno spazio da completare sull'atto.
 */

export interface ProfiloTecnico {
  titolo?: string
  nome?: string
  luogoNascita?: string
  dataNascita?: string
  codiceFiscale?: string
  partitaIva?: string
  ordine?: string
  iscrizione?: string
  studio?: string
  telefono?: string
  email?: string
  pec?: string
}
export type CampoProfilo = keyof ProfiloTecnico

export const CAMPI_PROFILO: { chiave: CampoProfilo; etichetta: string; gruppo: string; segnaposto?: string; largo?: boolean }[] = [
  { chiave: 'titolo', etichetta: 'Titolo', gruppo: 'Chi firma', segnaposto: 'arch. / ing. / geom.' },
  { chiave: 'nome', etichetta: 'Nome e cognome', gruppo: 'Chi firma' },
  { chiave: 'luogoNascita', etichetta: 'Nato a', gruppo: 'Chi firma', segnaposto: 'comune (provincia)' },
  { chiave: 'dataNascita', etichetta: 'Il', gruppo: 'Chi firma', segnaposto: 'gg/mm/aaaa' },
  { chiave: 'codiceFiscale', etichetta: 'Codice fiscale', gruppo: 'Chi firma' },
  { chiave: 'partitaIva', etichetta: 'Partita IVA', gruppo: 'Chi firma' },
  { chiave: 'ordine', etichetta: 'Ordine o collegio', gruppo: 'Iscrizione', segnaposto: 'Ordine degli Architetti P.P.C. della provincia di …', largo: true },
  { chiave: 'iscrizione', etichetta: 'Numero di iscrizione', gruppo: 'Iscrizione' },
  { chiave: 'studio', etichetta: 'Studio (indirizzo)', gruppo: 'Studio', segnaposto: 'via, CAP, comune', largo: true },
  { chiave: 'telefono', etichetta: 'Telefono', gruppo: 'Studio' },
  { chiave: 'email', etichetta: 'E-mail', gruppo: 'Studio' },
  { chiave: 'pec', etichetta: 'PEC', gruppo: 'Studio' },
]

export const CHIAVE_PROFILO = 'quadra:profilo-tecnico'

interface Memoria { getItem(k: string): string | null; setItem(k: string, v: string): void }
const memoria = (): Memoria | null => { try { return globalThis.localStorage ?? null } catch { return null } }

/** Da un oggetto qualunque a un profilo: solo i campi noti, solo testo. */
export function normalizzaProfilo(raw: unknown): ProfiloTecnico {
  const out: ProfiloTecnico = {}
  if (!raw || typeof raw !== 'object') return out
  for (const { chiave } of CAMPI_PROFILO) {
    const v = (raw as Record<string, unknown>)[chiave]
    if (typeof v === 'string' && v.trim()) out[chiave] = v.trim()
  }
  return out
}

export function leggiProfilo(m: Memoria | null = memoria()): ProfiloTecnico {
  try { return normalizzaProfilo(JSON.parse(m?.getItem(CHIAVE_PROFILO) || '{}')) } catch { return {} }
}

export function scriviProfilo(campo: CampoProfilo, valore: string, m: Memoria | null = memoria()): ProfiloTecnico {
  const p = { ...leggiProfilo(m), [campo]: valore.trim() }
  const pulito = normalizzaProfilo(p)
  try { m?.setItem(CHIAVE_PROFILO, JSON.stringify(pulito)) } catch { /* memoria piena o negata: resta in pagina */ }
  return pulito
}

/** «arch. Mario Rossi», o vuoto. */
export const firmaDi = (p: ProfiloTecnico): string => [p.titolo, p.nome].filter(Boolean).join(' ')

/**
 * IL PROFILO, PER L'ASSISTENTE IA: mai i valori, che sono dati personali. L'app gli dice solo
 * QUALI campi sono compilati e se il tecnico del profilo è il progettista del lavoro; nei testi
 * che legge, al posto del dato c'è un segnaposto.
 */
export interface StatoProfilo { campi: CampoProfilo[]; progettista: boolean }
export const NEL_PROFILO = '[nel profilo del tecnico]'
export const PROFILO_IGNOTO = '[profilo del tecnico: non verificabile da qui]'

/** Il tecnico del profilo è il progettista nominato nei dati del lavoro? Sì anche se ne manca uno dei due. */
export function eIlProgettista(p: ProfiloTecnico, progettista: string | undefined): boolean {
  const piano = (x: string | undefined): string => (x ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
  const pr = piano(progettista), nome = piano(p.nome)
  return !pr || !nome || pr.includes(nome)
}
export const statoProfilo = (p: ProfiloTecnico, progettista?: string): StatoProfilo =>
  ({ campi: CAMPI_PROFILO.map((c) => c.chiave).filter((k) => !!p[k]), progettista: eIlProgettista(p, progettista) })

/** Il profilo coi segnaposti: compilati i campi che l'app dice compilati; senza notizie, tutti «non verificabile». */
export function profiloCoperto(s: StatoProfilo | null | undefined): ProfiloTecnico {
  const out: ProfiloTecnico = {}
  for (const { chiave } of CAMPI_PROFILO) {
    // titolo e nome vanno in fila nella firma: un segnaposto solo
    if (chiave === 'titolo') continue
    if (!s) out[chiave] = PROFILO_IGNOTO
    else if (s.campi.includes(chiave)) out[chiave] = NEL_PROFILO
  }
  return out
}
export const haSegnapostoProfilo = (t: string): boolean => t.includes(NEL_PROFILO) || t.includes(PROFILO_IGNOTO)
