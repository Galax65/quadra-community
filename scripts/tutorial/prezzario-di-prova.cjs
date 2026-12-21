/**
 * Un prezzario DI FANTASIA per le foto delle schede tutorial: codici, descrizioni e
 * prezzi inventati (verosimili, ma di nessun prezzario vero). Si mette nell'archivio
 * dei prezzari del programma, nella cartella dati temporanea della prova.
 */
const capitoli = {
  A: 'DEMOLIZIONI E RIMOZIONI',
  B: 'SCAVI E MOVIMENTI DI TERRA',
  C: 'OPERE IN CALCESTRUZZO',
  D: 'MURATURE E TRAMEZZI',
  E: 'INTONACI',
  F: 'ISOLAMENTI E IMPERMEABILIZZAZIONI',
  G: 'PAVIMENTI E RIVESTIMENTI',
  H: 'SERRAMENTI',
  K: 'TINTEGGIATURE',
  S: 'ONERI DELLA SICUREZZA',
}
// [codice, unità, prezzo, % manodopera, descrizione]
const voci = [
  ['A.01.010', 'm²', 14.8, 78, 'Demolizione di pavimento in piastrelle, compreso il sottofondo fino a 6 cm, il carico e il trasporto a discarica autorizzata'],
  ['A.01.020', 'm²', 9.6, 82, 'Rimozione di intonaco interno ammalorato fino al vivo della muratura, compresi i ponteggi interni e lo sgombero dei detriti'],
  ['A.02.010', 'cad', 38.5, 70, 'Rimozione di serramento interno o esterno di qualsiasi dimensione, compreso il controtelaio e l\'accatastamento in cantiere'],
  ['A.03.010', 'm³', 182.0, 74, 'Demolizione di muratura in laterizio di qualsiasi spessore, eseguita a mano o con piccoli mezzi, compreso il trasporto a discarica'],
  ['B.01.010', 'm³', 11.2, 35, 'Scavo di sbancamento con mezzi meccanici in terreno di qualsiasi natura, esclusa la roccia, compreso il carico sui mezzi'],
  ['B.01.020', 'm³', 24.9, 48, 'Scavo a sezione obbligata per fondazioni, eseguito con mezzi meccanici fino a 2 m di profondità'],
  ['B.02.010', 'm³', 19.4, 40, 'Rinterro con materiale di risulta dagli scavi, compreso il costipamento a strati di 30 cm'],
  ['C.01.010', 'm³', 128.6, 22, 'Calcestruzzo per magroni e sottofondazioni, classe di resistenza C12/15, gettato in opera'],
  ['C.01.020', 'm³', 168.4, 25, 'Calcestruzzo strutturale per fondazioni, classe di resistenza C25/30, classe di esposizione XC2, compresa la vibratura'],
  ['C.01.030', 'm³', 196.2, 28, 'Calcestruzzo strutturale per pilastri, travi e solette, classe di resistenza C30/37, compresa la vibratura'],
  ['C.02.010', 'kg', 1.62, 30, 'Acciaio in barre ad aderenza migliorata B450C per armature, lavorato e posto in opera, compresi sfridi e legature'],
  ['C.03.010', 'm²', 31.8, 72, 'Casseforme in legno per getti di fondazione e di elevazione, compreso il disarmo e la pulizia'],
  ['D.01.010', 'm²', 58.4, 55, 'Muratura portante in blocchi di laterizio alveolato spessore 30 cm, con malta cementizia, compresi i ponteggi'],
  ['D.01.020', 'm²', 34.7, 58, 'Tramezzo in laterizio forato spessore 8 cm, con malta bastarda, compresi i ponteggi interni'],
  ['D.02.010', 'm²', 46.9, 52, 'Parete in lastre di cartongesso su orditura metallica, spessore complessivo 10 cm, con isolante interno'],
  ['E.01.010', 'm²', 22.6, 68, 'Intonaco civile per interni a tre strati (rinzaffo, arriccio e stabilitura), su pareti e soffitti, compresi i ponteggi'],
  ['E.01.020', 'm²', 26.3, 66, 'Intonaco civile per esterni a tre strati con malta bastarda, compresi i ponteggi e i paraspigoli'],
  ['E.02.010', 'm²', 18.9, 62, 'Intonaco premiscelato a base di calce e cemento per interni, applicato a macchina, spessore 1,5 cm'],
  ['E.03.010', 'm²', 31.4, 60, 'Intonaco deumidificante macroporoso per murature umide, spessore 2 cm, compreso il rinzaffo'],
  ['F.01.010', 'm²', 64.8, 45, 'Isolamento termico a cappotto con pannelli in EPS con grafite spessore 12 cm, compresi rasatura, rete e finitura'],
  ['F.01.020', 'm²', 78.5, 44, 'Isolamento termico a cappotto con pannelli in lana di roccia spessore 12 cm, compresi rasatura, rete e finitura'],
  ['F.02.010', 'm²', 21.7, 38, 'Impermeabilizzazione con doppia membrana bituminosa elastoplastomerica spessore 4 mm, a fiamma'],
  ['F.03.010', 'm²', 16.4, 42, 'Isolamento di solaio con pannelli in polistirene estruso spessore 6 cm, posati a secco'],
  ['G.01.010', 'm²', 24.1, 55, 'Massetto di sottofondo in sabbia e cemento spessore 5 cm, tirato a frattazzo'],
  ['G.02.010', 'm²', 52.6, 48, 'Pavimento in piastrelle di gres porcellanato 30×60, posate a colla, compresa la stuccatura dei giunti'],
  ['G.02.020', 'm', 14.3, 58, 'Battiscopa in gres porcellanato h 8 cm, posato a colla, compresi tagli e sfridi'],
  ['G.03.010', 'm²', 61.9, 50, 'Rivestimento di pareti in piastrelle di ceramica 20×20, posate a colla fino a 2,20 m di altezza'],
  ['H.01.010', 'm²', 498.0, 18, 'Serramento in PVC con vetrocamera basso emissivo, Uw ≤ 1,3 W/m²K, compresi controtelaio, posa e sigillature'],
  ['H.01.020', 'm²', 612.0, 16, 'Serramento in alluminio a taglio termico con vetrocamera, Uw ≤ 1,4 W/m²K, compresi controtelaio e posa'],
  ['H.02.010', 'cad', 386.0, 24, 'Porta interna in legno tamburato ad un\'anta 80×210 cm, con telaio, coprifili e maniglia'],
  ['K.01.010', 'm²', 7.4, 72, 'Tinteggiatura di pareti e soffitti interni con idropittura traspirante, due mani, compresa la preparazione del fondo'],
  ['K.01.020', 'm²', 11.8, 66, 'Tinteggiatura di facciate con pittura ai silossani, due mani, compreso il fissativo'],
  ['S.01.010', 'm²', 9.8, 60, 'Ponteggio metallico fisso a telai prefabbricati, per il primo mese, compresi montaggio, smontaggio e trasporti'],
  ['S.01.020', 'm²', 1.6, 55, 'Ponteggio metallico fisso: per ogni mese successivo al primo'],
  ['S.02.010', 'cad', 245.0, 20, 'Box di cantiere uso ufficio o spogliatoio, per il primo mese, compresi trasporto e posizionamento'],
  ['S.03.010', 'm', 6.9, 64, 'Recinzione di cantiere con rete in polietilene su paletti, altezza 1,80 m, montaggio e smontaggio'],
]

const rows = voci.map(([codice, um, prezzo, ru, d]) => {
  const cap = codice[0]
  return {
    codice, declaratoria: d, desc_short: d.length > 90 ? d.slice(0, 88) + '…' : d, um, prezzo,
    importo_netto: Math.round((prezzo / 1.2465) * 100) / 100, ru,
    liv1: `${cap} - ${capitoli[cap]}`, liv2: '', liv3: '', liv4: '',
    materia: '', disciplina: '', sistema: '', attivita: '', settore: '', keywords: '', tipologia: '',
    regione: 'Prezzario di prova', anno: '2026',
  }
})

module.exports = { filename: 'prezzario-di-prova-2026.xlsx', format: 'xlsx', regione: 'Prezzario di prova', anno: '2026', tipo: 'pubblico', variante: '', rows }
