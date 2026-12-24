/**
 * I CONTROLLI DELLA 3.11.0 NEL REGISTRO DELLE REGOLE: gli stessi esiti, le stesse parole, lo stesso
 * ordine. La fotografia (esiti-3-11.json) è stata fatta col codice di prima del registro. Le regole
 * aggiunte dopo non la cambiano: qui si guardano solo quelle che c'erano (REGOLE_3_11).
 */
import { describe, expect, it } from 'vitest'
import { controllaLavoro } from '../../src/shared/lavoro'
import { lavoriConDifetti, scaffaleDiProva } from './_lavori'

const REGOLE_3_11 = new Set([
  'dati.campo-necessario', 'dati.campo-consigliato', 'dati.data-non-valida',
  'dati.titolo-fuori-normativa', 'contratto.consegna-prima-della-stipula', 'contratto.ultimazione-prima-della-consegna',
  'contratto.inizio-prima-della-consegna', 'contratto.sal-prima-della-consegna', 'computo.vuoto',
  'computo.voce-senza-articolo', 'computo.articolo-senza-prezzo', 'computo.quantita-zero',
  'computo.senza-categoria', 'computo.articoli-non-usati', 'computo.misura-della-tavola-persa',
  'computo.vedi-voce-perso', 'computo.vedi-voce-scritto', 'prezzi.codice-non-nel-prezzario',
  'prezzi.diverso-dal-prezzario', 'prezzi.prezzario-non-letto', 'analisi.vuota',
  'analisi.prezzo-da-verificare', 'analisi.riga-incompleta', 'analisi.senza-manodopera',
  'analisi.da-riapplicare', 'analisi.composizione-persa', 'qe.riga-da-guardare',
  'qe.iva', 'qe.totale-fisso', 'qe.parcella-cambiata',
  'documenti.specifica-senza-articolo', 'proposte.da-rivedere',
])

describe('gli esiti di prima', () => {
  it('sono gli stessi, nello stesso ordine', async () => {
    const esiti = Object.fromEntries(Object.entries(lavoriConDifetti()).map(([nome, l]) => [nome,
      controllaLavoro(l, scaffaleDiProva).filter((c) => REGOLE_3_11.has(c.regola)).map((c) => `${c.livello} · ${c.area} · ${c.testo}`)]))
    await expect(JSON.stringify(esiti, null, 2) + '\n').toMatchFileSnapshot('./esiti-3-11.json')
  })
})
