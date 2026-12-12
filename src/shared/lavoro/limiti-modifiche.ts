/**
 * I LIMITI DELLE MODIFICHE DEL CONTRATTO (art. 120 D.Lgs. 36/2023), controllati su
 * ogni perizia — verificati sul testo dell'articolo:
 *  - comma 9, il QUINTO D'OBBLIGO: entro un quinto dell'importo del contratto
 *    (aumento o diminuzione) l'appaltatore esegue alle condizioni originarie;
 *  - comma 3, le modifiche «minori»: senza nuova procedura se il valore della
 *    modifica è sotto la soglia europea (art. 14) E sotto il 15% del valore
 *    iniziale per i lavori; con più modifiche conta il valore complessivo;
 *  - comma 2, nei casi del comma 1 lett. b) e c) (lavori supplementari, varianti
 *    per circostanze imprevedibili) l'aumento di prezzo non può superare il 50%
 *    del valore del contratto iniziale, per ciascuna modifica.
 * La soglia dell'art. 14 non è un numero di Quadra: si richiama, non si calcola.
 * Nel lavoro privato il Codice non si applica: nessun controllo.
 *
 * PURO.
 */

export interface ControlloModifica {
  id: 'quinto' | 'quindici' | 'cinquanta'
  titolo: string
  norma: string
  /** Il valore misurato, in % del contratto originario. */
  valorePct: number
  limitePct: number
  superato: boolean
  nota: string
}

const r2 = (n: number): number => Math.round(n * 100) / 100

/**
 * originario = contratto iniziale; prima = contratto vigente prima di questa
 * perizia; dopo = con questa perizia. Importi omogenei (tutti netti o tutti lordi).
 */
export function controlliArt120(originario: number, prima: number, dopo: number): ControlloModifica[] {
  if (!(originario > 0)) return []
  const cumulata = r2((dopo - originario) / originario * 100)
  const aumento = r2(Math.max(0, dopo - prima) / originario * 100)
  const abs = Math.abs(cumulata)
  return [
    {
      id: 'quinto', titolo: 'Quinto d\'obbligo', norma: 'art. 120 c. 9', valorePct: abs, limitePct: 20, superato: abs > 20.0001,
      nota: abs > 20.0001 ? 'oltre il quinto: l\'appaltatore non è tenuto a eseguire alle condizioni originarie, serve il suo consenso (atto aggiuntivo)' : 'entro il quinto: se i documenti di gara lo prevedono, la stazione appaltante può imporre l\'esecuzione alle condizioni originarie',
    },
    {
      id: 'quindici', titolo: 'Modifica minore (15% del valore iniziale)', norma: 'art. 120 c. 3 lett. b', valorePct: abs, limitePct: 15, superato: abs > 15.0001,
      nota: abs > 15.0001 ? 'oltre il 15%: la modifica deve rientrare in uno dei casi del comma 1' : 'entro il 15%: ammessa senza nuova procedura se è anche sotto la soglia europea dell\'art. 14 e non altera la natura complessiva del contratto',
    },
    {
      id: 'cinquanta', titolo: 'Aumento di prezzo di questa modifica (50%)', norma: 'art. 120 c. 2', valorePct: aumento, limitePct: 50, superato: aumento > 50.0001,
      nota: aumento > 50.0001 ? 'oltre il 50%: nei casi del comma 1 lett. b) e c) la modifica non è ammessa' : 'entro il 50% del valore iniziale (limite per i casi del comma 1 lett. b e c, modifica per modifica)',
    },
  ]
}

/** Il controllo più grave superato, per un avviso breve; null se tutti rispettati. */
export const primoSuperato = (c: ControlloModifica[]): ControlloModifica | null =>
  c.find((x) => x.id === 'cinquanta' && x.superato) ?? c.find((x) => x.id === 'quinto' && x.superato) ?? c.find((x) => x.id === 'quindici' && x.superato) ?? null
