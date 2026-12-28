/**
 * LE REGOLE DEGLI AVANZAMENTI: ogni SAL contro il contratto da cui legge e contro il SAL prima.
 * Le quantità sono sempre a tutto il SAL, quindi non possono diminuire. Un SAL emesso non si tocca:
 * si dice che cosa non torna, e chi dirige i lavori decide. Modulo PURO.
 */
import type { Posto, Trovato } from '../lavoro/controlli'
import { leggiData } from '../lavoro/campi-lavoro'
import { importiAvanzamento, misurata, quantitaEseguita, revisione, vociEccedenti, type Avanzamento, type Lavoro, type RigaAvanzamento } from '../lavoro/modello'
import { controlliFerri } from './ferri'
import type { Taratura } from './regole'
import { DUE, TRE } from './testo'

const nome = (a: Avanzamento): string => (a.tipo === 'sal' ? `SAL n. ${a.n}` : a.tipo === 'salFinale' ? 'SAL finale' : 'Certificato di regolare esecuzione')
const fatto = (r: RigaAvanzamento | undefined, corpo: boolean): number => (!r ? 0 : corpo ? r.quotaPct ?? 0 : quantitaEseguita(r))
const primi = (xx: string[], n = 4): string => `${xx.slice(0, n).join('; ')}${xx.length > n ? `; e altre ${xx.length - n}` : ''}`
const piu = (n: number, una: string, tante: string): string => (n === 1 ? una : `${n} ${tante}`)

export function controlliSal(l: Lavoro, t?: Taratura): Trovato[] {
  const out: Trovato[] = []
  const tutti = [...l.avanzamenti].sort((a, b) => a.ordine - b.ordine)
  let prima: Avanzamento | undefined
  for (const a of tutti) {
    if (!l.revisioni.some((r) => r.id === a.leggeDa)) continue
    const r = revisione(l, a.leggeDa), voci = new Map(r.voci.map((v) => [v.id, v])), art = new Map(r.articoli.map((x) => [x.id, x]))
    const codice = (id: string): string => art.get(voci.get(id)?.articolo ?? '')?.codice || 'senza codice'
    const mette = (regola: string, livello: Trovato['livello'], testo: string, x: Partial<Trovato> = {}): void => { out.push({ regola, livello, area: 'contabilità', dove: a.id, testo: `${nome(a)}: ${testo}`, ...x }) }
    const posti = (ids: string[]): Posto[] => ids.map((voce) => ({ voce }))

    if (a.tipo === 'cre') {
      // il certificato copia lo stato finale: se non dice le stesse quantità, i due atti si contraddicono
      const fin = tutti.find((x) => x.tipo === 'salFinale')
      if (fin) {
        const x = importiAvanzamento(l, fin.id).netto, y = importiAvanzamento(l, a.id).netto
        if (Math.abs(x - y) >= 0.005) mette('sal.certificato-diverso', 'errore', `certifica ${DUE.format(y)} € netti, ma lo stato finale è di ${DUE.format(x)} €.`)
      }
    } else {
      const righe = new Map(a.righe.map((x) => [x.voce, x]))
      const fuori = a.righe.filter((x) => misurata(x) && !voci.has(x.voce))
      if (fuori.length) mette('sal.voce-non-prevista', 'errore', `${piu(fuori.length, 'una riga misurata è di una voce', 'righe misurate sono di voci')} che il contratto da cui legge non ha. ${fuori.length === 1 ? 'Non entra' : 'Non entrano'} negli importi.`, { dati: fuori.map((x) => `${x.voce} ${fatto(x, false)}`).join('|') })
      // le quantità sono a tutto il SAL: conta l'ultimo, che comprende gli altri
      if (!tutti.some((x) => x.ordine > a.ordine && x.tipo !== 'cre')) {
        for (const x of a.righe) {
          const v = voci.get(x.voce), ar = art.get(v?.articolo ?? '')
          if (v && ar?.ferro && !v.corpo) out.push(...controlliFerri(x.voce, `${nome(a)}: ${codice(x.voce)}`, x.misure, { dove: a.id, area: 'contabilità' }, t))
        }
        const ecc = vociEccedenti(l, a)
        if (ecc.length) mette('sal.oltre-il-contratto', 'avviso', `${piu(ecc.length, 'una voce supera', 'voci superano')} la quantità di contratto: ${primi(ecc.map((x) => `${x.codice} ${TRE.format(x.eseguito)} su ${TRE.format(x.contratto)} ${x.um}`))}.`, { posti: posti(ecc.map((x) => x.voce)), dati: ecc.map((x) => `${x.voce} ${x.eseguito} ${x.contratto}`).join('|') })
      }
      if (prima) {
        const calate = prima.righe.flatMap((x) => {
          const v = voci.get(x.voce); if (!v) return []
          const era = fatto(x, !!v.corpo), ora = fatto(righe.get(x.voce), !!v.corpo)
          return ora < era - 1e-6 ? [{ voce: x.voce, testo: `${codice(x.voce)} da ${TRE.format(era)} a ${TRE.format(ora)}${v.corpo ? '%' : ` ${art.get(v.articolo)?.um ?? ''}`}`.trim() }] : []
        })
        if (calate.length) mette('sal.quantita-diminuita', 'avviso', `${piu(calate.length, 'una voce ha', 'voci hanno')} meno del ${nome(prima)}: ${primi(calate.map((x) => x.testo))}.`, { posti: posti(calate.map((x) => x.voce)), dati: calate.map((x) => `${x.voce} ${x.testo}`).join('|') })
        const d = leggiData(a.data), p = leggiData(prima.data)
        if (d && p && d < p) mette('sal.date-fuori-sequenza', 'errore', `ha la data ${a.data}, prima del ${nome(prima)} (${prima.data}).`)
        const ea = leggiData(a.emessoIl), ep = leggiData(prima.emessoIl)
        if (ea && ep && ea < ep && !(d && p && d < p)) mette('sal.date-fuori-sequenza', 'errore', `risulta emesso il ${a.emessoIl}, prima del ${nome(prima)} (${prima.emessoIl}).`, { che: 'emissione' })
      }
      const pz = r.tipo === 'perizia' ? leggiData(r.chiusaIl) : null, da = leggiData(a.data)
      if (pz && da && da < pz) mette('sal.date-fuori-sequenza', 'errore', `ha la data ${a.data}, ma la perizia da cui legge è approvata il ${r.chiusaIl}.`, { che: 'perizia' })
      const questo = importiAvanzamento(l, a.id).questo
      if (questo < -0.005) mette('sal.certificato-negativo', 'avviso', `matura ${DUE.format(questo)} €: il certificato di pagamento sarebbe negativo.`)
      prima = a
    }
    // il certificato di pagamento porta la data di emissione
    const d = leggiData(a.data), em = leggiData(a.emessoIl)
    if (d && em && em < d) mette('sal.emesso-prima-della-data', 'errore', `è del ${a.data}, ma risulta emesso il ${a.emessoIl}. ${a.tipo === 'sal' ? 'Il certificato di pagamento porta quella data.' : ''}`.trim())
  }
  return out
}
