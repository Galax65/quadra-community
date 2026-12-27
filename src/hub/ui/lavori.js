/* hub — I LAVORI DELLO STUDIO: legge i .quadra dei recenti e delle loro cartelle (app desktop) e ne
   fa una scheda leggera ciascuno (shared/aiuto/lavori-studio.ts), per chi cerca una voce già fatta.
   Le schede stanno solo in memoria: si rifanno se il file è cambiato. Niente si scrive. */
import { schedaLavoro } from '../../shared/aiuto/lavori-studio'
import { parseProgettoQuadra } from '../../shared/progetto-quadra'
import { percorsoCorrente } from './progetto.js'
import { hubToast } from './shell.js'

const _schede = new Map(); // percorso → { modificato, scheda | null }
let _corsa = null;

async function leggiLavori() {
  const n = window.ehubNative;
  if (!n || !n.lavoriStudio) return { schede: [], nonLetti: 0, disponibile: false };
  const elenco = await n.lavoriStudio('elenco');
  if (!Array.isArray(elenco)) return { schede: [], nonLetti: 0, disponibile: true, errore: (elenco && elenco.error) || 'non si leggono' };
  const mio = percorsoCorrente(), schede = [];
  let nonLetti = 0;
  for (const f of elenco) {
    if (f.percorso === mio) continue; // il lavoro aperto non è un altro lavoro
    let x = _schede.get(f.percorso);
    if (!x || x.modificato !== f.modificato) {
      const r = await n.lavoriStudio('leggi', f.percorso);
      try {
        const l = r && r.content != null ? parseProgettoQuadra(r.content).tools.lavoro : null;
        if (!r || r.error) throw new Error('non si legge');
        x = { modificato: f.modificato, scheda: l && l.versione === 1 ? schedaLavoro(l, f.percorso, f.nome) : null };
      } catch (e) { nonLetti++; continue; } // un file rotto non ferma gli altri: si dice quanti
      _schede.set(f.percorso, x);
      await new Promise(ok => setTimeout(ok)); // un respiro fra un file e l'altro: la finestra resta viva
    }
    if (x.scheda) schede.push(x.scheda);
  }
  return { schede, nonLetti, disponibile: true };
}

/** Risponde a chi le ha chieste; una lettura alla volta. */
export async function mandaLavoriStudio(verso) {
  _corsa = _corsa || leggiLavori().catch(e => ({ schede: [], nonLetti: 0, disponibile: true, errore: String((e && e.message) || e) })).finally(() => { _corsa = null; });
  const r = await _corsa;
  try { verso.postMessage({ type: 'hub:lavori-studio', ...r }, '*'); } catch (e) { /* frame chiuso */ }
}

/** L'elenco dei lavori (elenco-lavori.js): subito l'ultima lettura, poi quella nuova. */
export async function mandaElencoLavori(verso, m = {}) {
  const n = window.ehubNative; if (!n || !n.elencoLavori) return;
  const manda = (r) => { try { verso.postMessage({ type: 'hub:elenco-lavori', ...r }, '*'); } catch (e) { /* frame chiuso */ } };
  if (m.percorso) {
    const r = await n.elencoLavori('chiudi', { percorso: m.percorso, chiuso: !!m.chiuso });
    hubToast(r.error ? `Non segnato: ${r.error}` : m.chiuso ? 'Segnato come chiuso: si ritrova con il filtro «Chiusi»' : 'Segnato di nuovo in corso', r.error ? { warn: true } : {});
  } else { const u = await n.elencoLavori('ultimo'); if (u) manda({ lavori: u.lavori, letto: u.letto, inLettura: true }); }
  const arrivato = (r) => manda(r && Array.isArray(r.lavori) ? { lavori: r.lavori, letto: r.letto, ferma: !!r.ferma, troppi: !!r.troppi } : { lavori: [], letto: null, errore: (r && r.error) || 'non si legge' });
  const r = await n.elencoLavori('leggi');
  if (!r || !r.continua) return arrivato(r);
  if (r.lavori.length) manda({ lavori: r.lavori, letto: r.letto, inLettura: true }); // il giro di tutte le cartelle dura di più
  arrivato(await n.elencoLavori('completo'));
}
