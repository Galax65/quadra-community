/**
 * LA STRUTTURA DI UNA REVISIONE — categorie (Supercategoria › Categoria ›
 * Subcategoria) e WBS, con voci e importi, e i modelli di struttura da
 * riusare fra progetti. Le funzioni sono quelle condivise
 * (struttura-computo.ts); qui la pagina. Modulo PURO.
 */
import { testataHtml, titoloRiquadro } from '../../shared/griglia'
import { alberoCategorie, alberoWbs, appiattisci, type ModelloStruttura } from '../../shared/struttura-computo'
import { strutturaDi, quantitaVoce, prezzoIn, sigla, type Revisione } from '../../shared/lavoro'
import { importoQta } from '../../shared/importo'
import { eur } from './schermata'

const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
/**
 * Un argomento JS dentro un attributo HTML (onclick="…"). Due codifiche, una
 * dentro l'altra: prima la stringa JS tra apici singoli, poi l'HTML. Senza la
 * seconda il JSON di un percorso (["Opere"]) portava doppi apici che CHIUDEVANO
 * l'attributo: ↑ ↓ ＋ ✕ dei rami non facevano nulla, e la struttura sembrava bloccata.
 */
const pj = (p: string[]): string => esc(`'${JSON.stringify(p).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`)
const q = (s: string): string => esc(`'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`)

/**
 * Le scelte per una voce: le categorie e i nodi WBS della revisione,
 * nell'ordine della struttura. Categoria e WBS si scelgono da qui, non si
 * scrivono a mano (un refuso farebbe un ramo nuovo); i rami e i nodi nuovi
 * si creano nella pagina «Categorie e WBS».
 */
export function scelteStruttura(r: Revisione): { categorie: { valore: string; etichetta: string }[]; wbs: { valore: string; etichetta: string }[] } {
  const st = strutturaDi(r)
  const categoria = Object.fromEntries(r.voci.map((v) => [v.id, v.categoria]))
  const nodi = appiattisci(alberoCategorie(categoria, r.voci.map((v) => v.id), {}, st.dichiarate, st.ordineLivelli))
  const wbs = alberoWbs(Object.fromEntries(r.voci.map((v) => [v.id, v.wbs])), st.wbsNodi)
  const rientro = (n: number): string => '\u00a0\u00a0\u00a0'.repeat(n)
  return {
    categorie: nodi.map((n) => ({ valore: n.percorso.join(' · '), etichetta: `${rientro(n.livello)}${n.nome}` })),
    wbs: wbs.map((n) => ({ valore: n.codice, etichetta: `${rientro(n.livello)}${n.codice}${n.descrizione ? ` — ${n.descrizione}` : ''}` })),
  }
}

export function paginaStruttura(r: Revisione, modelli: ModelloStruttura[]): string {
  const scrive = r.stato === 'aperta'
  const st = strutturaDi(r)
  const art = new Map(r.articoli.map((a) => [a.id, a]))
  const importi: Record<string, number> = {}
  for (const v of r.voci) { const a = art.get(v.articolo); if (a) importi[v.id] = importoQta(quantitaVoce(v), prezzoIn(r, a), a.um) }
  const categoria = Object.fromEntries(r.voci.map((v) => [v.id, v.categoria]))
  const wbs = Object.fromEntries(r.voci.map((v) => [v.id, v.wbs]))
  const nodi = appiattisci(alberoCategorie(categoria, r.voci.map((v) => v.id), importi, st.dichiarate, st.ordineLivelli))
  const LIV = ['Supercategoria', 'Categoria', 'Subcategoria']
  const righeCat = nodi.map((n) => `<tr class="lv-str-l${n.livello}">
      <td style="padding-left:${8 + n.livello * 22}px">${scrive ? `<input value="${esc(n.nome)}" onchange="lvStrRinomina(${pj(n.percorso)},this.value)" title="${LIV[n.livello] || ''}: il nuovo nome vale per tutte le sue voci">` : esc(n.nome)}</td>
      <td class="lv-ct-n">${n.voci || '—'}</td><td class="lv-ct-n">${n.importo ? eur(n.importo) : '—'}</td>
      <td class="lv-str-az">${scrive ? `
        <button class="ehb-icon-btn" title="Su" aria-label="Su" onclick="lvStrSposta(${pj(n.percorso)},-1)">↑</button>
        <button class="ehb-icon-btn" title="Giù" aria-label="Giù" onclick="lvStrSposta(${pj(n.percorso)},1)">↓</button>
        ${n.livello < 2 ? `<button class="ehb-icon-btn" title="Un ramo dentro" aria-label="Un ramo dentro" onclick="lvStrNuova(${pj(n.percorso)})">＋</button>` : ''}
        <button class="ehb-icon-btn ehb-icon-btn--danger" title="Elimina il ramo: le sue voci restano senza questa categoria" aria-label="Elimina il ramo" onclick="lvStrElimina(${pj(n.percorso)})">✕</button>` : ''}</td>
    </tr>`).join('')
  const w = alberoWbs(wbs, st.wbsNodi, importi)
  const righeWbs = w.map((n) => `<tr>
      <td style="padding-left:${8 + n.livello * 18}px">${scrive ? `<input value="${esc(n.codice)}" style="width:110px" onchange="lvWbsCodice(${q(n.codice)},this.value)" title="Cambiare il codice porta con sé i figli e le voci">` : esc(n.codice)}</td>
      <td>${scrive ? `<input value="${esc(n.descrizione)}" placeholder="${n.implicito ? 'nodo senza descrizione' : ''}" onchange="lvWbsDescr(${q(n.codice)},this.value)">` : esc(n.descrizione)}</td>
      <td class="lv-ct-n">${n.voci || '—'}</td><td class="lv-ct-n">${n.importo ? eur(n.importo) : '—'}</td>
      <td class="lv-str-az">${scrive ? `<button class="ehb-icon-btn" title="Un nodo figlio" aria-label="Un nodo figlio" onclick="lvWbsNuovo(${q(n.codice)})">＋</button><button class="ehb-icon-btn ehb-icon-btn--danger" title="Elimina il nodo e i figli: le voci restano senza WBS" aria-label="Elimina il nodo e i figli" onclick="lvWbsElimina(${q(n.codice)})">✕</button>` : ''}</td>
    </tr>`).join('')
  return `<section class="lv-page lv-dati">
    ${testataHtml({ titolo: 'Categorie e WBS', revisione: sigla(r.numero), sottotitolo: `${nodi.length} rami · ${w.length} nodi WBS${scrive ? '' : ' · in sola lettura'}`, pastiglie: [{ testo: 'struttura', tono: 'fase' }],
      aiuto: '<p><b>Categorie</b>: supercategoria › categoria › subcategoria, con voci e importi. L\'ordine che si dà qui con ↑↓ è quello della vista «Categorie» del computo e delle stampe per categoria. Rinominare, spostare o togliere un ramo vale per tutte le sue voci; la categoria della singola voce si sceglie da un elenco, entrando nella voce con ✎.</p><p><b>WBS</b>: i codici a punti (01, 01.02…) e la descrizione di ogni nodo: le stampe raggruppate per WBS li usano.</p><p><b>Modelli</b>: una struttura da riusare in un altro lavoro. Si salva da qui e si applica a una revisione aperta (aggiunge i rami e i nodi che mancano); si gestiscono anche in Amministrazione.</p>' })}
    <div class="lv-body lv-dati__corpo lv-dati__corpo--largo">
     <div class="lv-colonne">
      <section class="lv-ct">
        ${titoloRiquadro('Categorie', scrive ? '<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvStrNuova(\'[]\')">＋ Supercategoria</button>' : '')}
        ${righeCat ? `<table class="lv-ct-tab lv-str"><thead><tr><th>Ramo</th><th>Voci</th><th>Importo</th><th></th></tr></thead><tbody>${righeCat}</tbody></table>` : '<p class="lv-nota">Nessuna categoria.</p>'}
      </section>
      <section class="lv-ct">
        ${titoloRiquadro('WBS', scrive ? '<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvWbsNuovo(\'\')">＋ Nodo</button>' : '')}
        ${righeWbs ? `<table class="lv-ct-tab lv-str"><thead><tr><th>Codice</th><th>Descrizione</th><th>Voci</th><th>Importo</th><th></th></tr></thead><tbody>${righeWbs}</tbody></table>` : '<p class="lv-nota">Nessun nodo WBS.</p>'}
      </section>
     </div>
      <section class="lv-ct">
        ${titoloRiquadro('Modelli di struttura', '<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvModSalva()">⭳ Salva questa struttura come modello…</button>')}
        ${modelli.length ? `<table class="lv-ct-tab"><tbody>${modelli.map((m) => `<tr><td><b>${esc(m.nome)}</b><div class="lv-nota">${m.categorie.length} rami · ${Object.keys(m.wbs).length} nodi WBS</div></td><td class="lv-str-az">${scrive ? `<button class="ehb-btn ehb-btn--sm ehb-btn--ghost" onclick="lvModApplica(${q(m.id)})">Applica</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="lv-nota">Nessun modello salvato.</p>'}
      </section>
    </div>
  </section>`
}
