/**
 * LE VOCI SENZA PREZZO di un prezzario: esistono, ma l'ente non ne pubblica il prezzo. Non si
 * scartano (sembrerebbe che il codice sia sbagliato): entrano con `senzaPrezzo`, prezzo 0.
 * Una riga senza prezzo è una voce se ha l'unità di misura (sua o della madre) e nessuna
 * sottovoce; con sottovoci è un titolo o una voce madre; il resto si conta fra le scartate.
 */

/** I codici che ne hanno altri sotto: «01.1» per «01.1.AB1», «M01001» per «M01001a». */
export function codiciMadre(codici: Iterable<string>): Set<string> {
  const out = new Set<string>()
  for (const codice of codici) {
    let c = codice
    for (;;) {
      const su = /[a-z]$/.test(c) && /\d[a-z]$/.test(c) ? c.slice(0, -1) : c.replace(/[._\-\s/][^._\-\s/]*$/, '')
      if (!su || su === c) break
      out.add(su); c = su
    }
  }
  return out
}

/** Decide che cosa fare di ogni riga col codice, e conta quelle che restano fuori. */
export class VociSenzaPrezzo {
  scartate = 0
  private madri: Set<string>
  constructor(codici: Iterable<string>) { this.madri = codiciMadre(codici) }
  /** Il segno da mettere sulla voce ({} se ha un prezzo), o null se la riga non è una voce. */
  segno(codice: string, um: string, prezzo: number): { senzaPrezzo?: true } | null {
    if (prezzo !== 0) return {}
    if (this.madri.has(codice) || !/\d/.test(codice)) return null // titoli, voci madre, intestazioni di colonna
    if (um) return { senzaPrezzo: true }
    this.scartate++
    return null
  }
}
