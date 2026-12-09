/**
 * Un COMPUTO GRANDE per la prova di carico della suite end-to-end: N voci
 * (default 2.000) con 3 righe di misura ciascuna, su 4 supercategorie e
 * 40 categorie. Scrive un file XPWE nel percorso indicato.
 *   vite-node scripts/e2e/grande.ts -- <file.xpwe> [voci]
 */
import { writeFileSync } from 'node:fs'
import { buildXpwe, type VoceComputo } from '../../src/shared/xpwe/xpwe'

const [, , file, n0] = process.argv.filter((a) => a !== '--')
const n = Number(n0) || 2000
const lavori = ['Scavo di sbancamento', 'Calcestruzzo per fondazioni', 'Muratura in blocchi', 'Intonaco civile', 'Massetto in sabbia e cemento', 'Pavimento in gres', 'Tinteggiatura', 'Tubazione in PVC']
const voci: VoceComputo[] = Array.from({ length: n }, (_, i) => {
  const misurazioni = [1, 2, 3].map((k) => ({ descrizione: `tratto ${k}`, n: 1, l1: 2 + k, l2: 1.5, h: 0.3 + (i % 5) / 10, quantita: Math.round((2 + k) * 1.5 * (0.3 + (i % 5) / 10) * 100) / 100 }))
  return {
    codice: `G.${String(Math.floor(i / 50)).padStart(2, '0')}.${String(i % 50).padStart(3, '0')}`,
    desc_short: `${lavori[i % lavori.length]} — voce ${i + 1}`,
    declaratoria: `${lavori[i % lavori.length]} eseguito a regola d'arte, compreso ogni onere e magistero per dare il lavoro finito. Voce di prova n. ${i + 1}.`,
    um: 'm³', prezzo: 10 + (i % 37), misurazioni,
    categoria: `OPERE ${['EDILI', 'STRADALI', 'A VERDE', 'IMPIANTI'][i % 4]} · Categoria ${Math.floor(i / 50) % 10}`,
  } as VoceComputo
})
writeFileSync(file!, buildXpwe(voci, { sorgente: 'Quadra (prova di carico)' }), 'utf8')
console.log(`${n} voci → ${file}`)
