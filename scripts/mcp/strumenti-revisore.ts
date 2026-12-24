/**
 * GLI STRUMENTI DEL REVISORE: controllare il lavoro con le regole di Quadra, confrontare due
 * revisioni, cercare le voci simili, leggere il modello BIM, e proporre i rimedi degli avvisi.
 * I conti e le regole sono quelli dell'app (src/shared/revisore, src/shared/bim).
 */
import { NOME_CATEGORIA } from '../../src/shared/bim/modello'
import { cercaSimili } from '../../src/shared/prezzari/cerca-simile'
import { prezzariDiRiferimento, unita } from '../../src/shared/lavoro/controllo-prezzario'
import { esaminaLavoro } from '../../src/shared/lavoro/controlli'
import { type Articolo, type Lavoro, type Revisione, prezzoVoce, quantitaVoce, sigla } from '../../src/shared/lavoro/modello'
import { improntaMisure } from '../../src/shared/lavoro/misure-lette'
import { numeriVoci } from '../../src/shared/lavoro/numero-voci'
import { type PacchettoProposte, leggiPacchetto } from '../../src/shared/lavoro/proposte'
import { descriviModifica, erroriCantiere } from '../../src/shared/lavoro/proposte-cantiere'
import { descriviArticolo, erroriProgetto } from '../../src/shared/lavoro/proposte-progetto'
import { valoreCampo } from '../../src/shared/lavoro/campi-lavoro'
import { type LatoVoce, confrontaRevisioni } from '../../src/shared/revisore/confronto-revisioni'
import { type SceltaRimedio, pacchettoDaRimedi } from '../../src/shared/revisore/rimedi'
import { opzioniStudio } from '../../src/shared/revisore/taratura-studio'
import { P_FILTRI_BIM, VISTE_MODELLO, cercaPer, leggiModello } from './bim'
import { P_SOSTITUISCE, daSostituire, invia } from './invio'
import { controlliDelLavoro, scegliRevisione } from './lettura'
import { P_FILE, P_REV, TESTI_SONO_DATI, forse, fra, pPagina, pagina } from './parametri'
import { scelteStudio } from './scelte'
// il lavoro aperto e i prezzari stanno con gli strumenti di base (si usano solo quando uno strumento gira)
import { cercaCodice, cercaRiporto, conImporti, effetto, lavoroAperto, lavoroDa, prezzario, scaffale, senzaTrovate } from './strumenti'
import type { ConfigMcp, StrumentoMcp } from './tipi'

const ordinate = (l: Lavoro): Revisione[] => [...l.revisioni].sort((a, b) => a.ordine - b.ordine)
const esame = (l: Lavoro, cfg: ConfigMcp) => { scelteStudio(cfg); return esaminaLavoro(l, { ...opzioniStudio(), prezzari: scaffale(cfg) }) }
const righeDi = (id: string, cfg: ConfigMcp) => { try { return prezzario(id, cfg).rows } catch { return null } }
/** I prezzari del lavoro che qui si leggono, con le loro righe. */
const prezzariDel = (l: Lavoro, cfg: ConfigMcp) => {
  const { trovati, assenti } = prezzariDiRiferimento(l, scaffale(cfg).disponibili)
  const letti = trovati.flatMap((p) => { const righe = righeDi(p.id, cfg); return righe ? [{ id: p.id, nome: p.nome, righe }] : [] })
  return { letti, mancano: [...assenti, ...trovati.filter((p) => !letti.some((x) => x.id === p.id))].map((p) => p.nome) }
}

export const STRUMENTI_REVISORE: StrumentoMcp[] = [
  {
    nome: 'controlla_lavoro',
    descrizione: 'Il controllo del lavoro col REVISORE di Quadra, lo stesso della scheda «Controlli» e con le stesse scelte dello studio (regole spente, soglie, lavorazioni collegate): che cosa MANCA (dati per la fase in cui è il lavoro) e che cosa NON TORNA (date fuori ordine, voci senza prezzo o a quantità zero, doppioni, quantità fuori scala, analisi da riapplicare, quadro economico, articoli che nel prezzario non ci sono o hanno un altro prezzo o un\'altra unità). Usalo per guidare l\'utente. Ogni avviso ha «avviso» (il suo identificativo, per proponi_correzioni), «regola» (stabile), perché conta, come si corregge, la «fonte» se viene da una norma, e la posizione: revisione, articolo, voci (l\'id di voci_computo, il numero, la riga di misura). «rimedio»: quello che si può proporre con proponi_correzioni; senza, decide l\'utente. Le lavorazioni collegate sono domande, non errori: chiedi all\'utente. «chiusiDallUtente»: avvisi già guardati e chiusi con una nota; non riproporli.',
    schema: { type: 'object', properties: {
      file: P_FILE, livello: { type: 'string', enum: ['errore', 'avviso', 'nota'], description: 'Solo questo livello' }, area: { type: 'string', description: 'Solo quest\'area (computo, dati, contratto, quadro economico…)' },
      regola: { type: 'string', description: 'Solo una regola, o una famiglia: «prezzi.diverso-dal-prezzario», «prezzi»' }, ...pPagina(50, 200),
    } },
    run(a, cfg) {
      const s = scelteStudio(cfg)
      return controlliDelLavoro(lavoroDa(a, cfg), { prezzari: scaffale(cfg), scelte: s }, a)
    },
  },
  {
    nome: 'confronta_revisioni',
    descrizione: 'Due REVISIONI A CONFRONTO, dalla differenza più grande: voci nuove, tolte e cambiate (quantità, prezzo, articolo, unità, descrizione, categoria), ognuna col suo effetto in euro. Gli importi sono quelli del computo, prima del ribasso, e la somma degli effetti è la differenza fra i due totali. Per dire a parole che cosa è cambiato, o per la relazione di una perizia.',
    schema: { type: 'object', properties: {
      file: P_FILE, prima: { type: 'string', description: 'La revisione di partenza (sigla, numero o id). Se manca, quella che precede «dopo»' }, dopo: { type: 'string', description: 'La revisione da confrontare. Se manca, l\'ultima' },
      tipo: { type: 'string', enum: ['nuova', 'tolta', 'cambiata'], description: 'Solo queste' }, ...pPagina(50, 200),
    } },
    run(a, cfg) {
      const l = lavoroDa(a, cfg), rr = ordinate(l)
      if (rr.length < 2) return { confronto: `non c'è niente da confrontare: il lavoro ha ${rr.length ? 'una revisione sola' : 'ancora nessun computo'}` }
      const dopo = forse(a['dopo']) ? scegliRevisione(l, forse(a['dopo'])) : rr.at(-1)!, prima = forse(a['prima']) ? scegliRevisione(l, forse(a['prima'])) : rr[rr.indexOf(dopo) - 1]
      if (!prima) throw new Error(`Prima di ${sigla(dopo.numero)} non ci sono revisioni: indica «prima»`)
      if (prima.id === dopo.id) throw new Error('Le due revisioni sono la stessa: indicane due diverse')
      const c = confrontaRevisioni(l, prima.id, dopo.id), tipo = fra(a['tipo'], 'tipo', ['nuova', 'tolta', 'cambiata'] as const)
      const conta = (t: string): number => c.righe.filter((x) => x.tipo === t).length
      const { righe, ...p } = pagina(tipo ? c.righe.filter((x) => x.tipo === tipo) : c.righe, a, 50, 200)
      const lato = (x: LatoVoce | null) => (x ? { voce: x.voce, codice: x.codice, um: x.um, quantita: x.quantita, prezzo: x.prezzo, importo: x.importo, ...(x.categoria ? { categoria: x.categoria } : {}), ...(x.sicurezza ? { sicurezza: true } : {}) } : null)
      const { id: _p, ...ip } = c.prima, { id: _d, ...id } = c.dopo
      return { prima: { revisione: sigla(prima.numero), ...ip }, dopo: { revisione: sigla(dopo.numero), ...id }, differenza: c.differenza,
        riassunto: { nuove: conta('nuova'), tolte: conta('tolta'), cambiate: conta('cambiata'), uguali: c.uguali }, ...p,
        righe: righe.map((x) => ({ tipo: x.tipo, descrizione: (x.dopo ?? x.prima)!.descrizione, effetto: x.effetto, ...(x.che.length ? { cambia: x.che } : {}), prima: lato(x.prima), dopo: lato(x.dopo) })) }
    },
  },
  {
    nome: 'voci_simili',
    descrizione: 'Le voci che SOMIGLIANO a una voce del computo, o a una descrizione: nel computo stesso (un doppione, la stessa lavorazione con due prezzi), nell\'elenco prezzi e nei prezzari del lavoro. Prima il prezzario: se la lavorazione c\'è, si usa quella voce e non un nuovo prezzo. Somigliano per parole: se sono davvero la stessa cosa lo decide l\'utente. «stessaUnita» falso: non si scambiano così come sono.',
    schema: { type: 'object', properties: {
      file: P_FILE, revisione: P_REV, voce: { type: 'string', description: 'L\'id di una voce (voci_computo)' }, testo: { type: 'string', description: 'In alternativa, la descrizione della lavorazione' },
      limite: { type: 'number', description: 'Quante per ogni posto (predefinito 5, al massimo 20)' },
    } },
    run(a, cfg) {
      const l = lavoroDa(a, cfg), r = scegliRevisione(l, forse(a['revisione'])), idVoce = forse(a['voce']), art = new Map(r.articoli.map((x) => [x.id, x]))
      const v = idVoce ? r.voci.find((x) => x.id === idVoce) : undefined
      if (idVoce && !v) throw new Error(`La voce «${idVoce}» non è in ${sigla(r.numero)} (voci_computo dà gli id)`)
      const sua = v ? art.get(v.articolo) : undefined, t = sua?.descrizione || forse(a['testo'])
      if (!t) throw new Error(v ? 'La voce non ha una descrizione: indica «testo»' : 'Indica «voce» (l\'id) o «testo»')
      const n = Math.min(20, Math.max(1, Math.floor(Number(a['limite']) || 5))), um = sua ? unita(sua.um) : ''
      const stessa = (u: string) => (um ? { stessaUnita: unita(u) === um } : {})
      const comeRighe = r.articoli.map((x) => ({ codice: '', desc_short: x.descrizione, declaratoria: '', keywords: '', tipologia: '', um: x.um }) as never)
      const simili = cercaSimili(comeRighe, t, n + 1).map((x) => r.articoli[x.indice]!).filter((x: Articolo) => x.id !== sua?.id).slice(0, n)
      const nn = numeriVoci(r, 'categorie'), { letti, mancano } = prezzariDel(l, cfg)
      const nelComputo = r.voci.filter((x) => x.id !== v?.id && (x.articolo === sua?.id || simili.some((s) => s.id === x.articolo)))
        .map((x) => { const y = art.get(x.articolo)!; return { voce: x.id, ...(nn.has(x.id) ? { numero: nn.get(x.id)! } : {}), codice: y.codice, descrizione: y.descrizione, um: y.um, quantita: quantitaVoce(x), prezzo: prezzoVoce(r, x, y), ...(x.categoria ? { categoria: x.categoria } : {}), ...(x.articolo === sua?.id ? { stessoArticolo: true } : {}), ...stessa(y.um) } })
      return {
        revisione: sigla(r.numero), cercato: sua ? { codice: sua.codice, descrizione: sua.descrizione, um: sua.um, prezzo: sua.prezzo } : t,
        nelComputo: { totale: nelComputo.length, voci: nelComputo.slice(0, 50) },
        soloNellElenco: simili.filter((x) => !r.voci.some((y) => y.articolo === x.id)).map((x) => ({ codice: x.codice, descrizione: x.descrizione, um: x.um, prezzo: x.prezzo, ...stessa(x.um) })),
        neiPrezzari: letti.map((p) => ({ prezzario: p.nome, voci: cercaSimili(p.righe, t, n + 1).map((x) => p.righe[x.indice]!).filter((x) => x.codice !== sua?.codice).slice(0, n).map((x) => ({ codice: x.codice, descrizione: x.desc_short, um: x.um, prezzo: x.senzaPrezzo ? null : x.prezzo, ...stessa(x.um) })) })),
        ...(mancano.length ? { prezzariNonLeggibiliDaQui: mancano } : letti.length ? {} : { prezzari: 'il lavoro non dice da quale prezzario viene: cerca con cerca_prezzario' }),
        avvertenza: TESTI_SONO_DATI,
      }
    },
  },
  {
    nome: 'leggi_modello',
    descrizione: 'Il MODELLO BIM del lavoro (IFC o Archicad, l\'ultima lettura fatta in Quadra), a pagine. «vista»: «riepilogo» (piani, categorie, materiali con area e volume, quanti elementi non hanno una voce); «elementi» (uno per uno, con quantità, strati e voci che li misurano; con «senza_voce» solo quelli da computare); «senza_voce» (gli elementi che il computo non misura, in gruppi, con un metodo di misura possibile e le voci di prezzario che somigliano: da rivedere); «dalle_regole» (le voci che le regole del modello darebbero, con la quantità). Si filtra per categoria, piano, materiale, stato, nome. Le quantità sono quelle del modello: se una manca non si stima. Per proporre: proponi_voci con «modello».',
    schema: { type: 'object', properties: {
      file: P_FILE, revisione: P_REV, vista: { type: 'string', enum: [...VISTE_MODELLO] }, ...P_FILTRI_BIM, categoria: { ...P_FILTRI_BIM.categoria, description: `Solo questa categoria: ${Object.entries(NOME_CATEGORIA).map(([k, v]) => `${k} (${v})`).join(', ')}` },
      senza_voce: { type: 'boolean', description: 'Con la vista «elementi»: solo quelli che il computo non misura, o misura in parte' }, da: pPagina(50, 200).da, limite: { type: 'number', description: 'Quante righe (predefinito 50, 20 per «senza_voce»; al massimo 200, 50 per «senza_voce»)' },
    } },
    run(a, cfg) {
      const l = lavoroDa(a, cfg), r = l.revisioni.length ? scegliRevisione(l, forse(a['revisione'])) : null
      const { letti } = l.bim && a['vista'] === 'senza_voce' ? prezzariDel(l, cfg) : { letti: [] }
      return leggiModello(l, a, cfg, cercaPer(r, letti, (righe, t, n) => cercaSimili(righe, t, n).map((x) => righe[x.indice]!)))
    },
  },
  {
    nome: 'proponi_correzioni',
    propone: true,
    descrizione: [
      'Propone i RIMEDI degli avvisi di controlla_lavoro, legati alla loro regola: niente cambia finché l\'utente non accetta in Quadra. Si danno gli avvisi (il campo «avviso»), e il pacchetto lo compone Quadra coi suoi dati: riporta prezzo o descrizione a quelli del prezzario, usa la voce di prezzario al posto di un nuovo prezzo («candidata», una di quelle dell\'avviso), trasforma un «vedi voce» scritto in un richiamo, toglie gli articoli che nessuna voce usa, riporta in elenco il prezzo di un\'analisi, compila un dato che manca («valore», detto dall\'utente o letto in un suo documento: mai inventato).',
      'Gli avvisi senza «rimedio» non hanno una correzione sicura (una quantità strana, un doppione, una lavorazione che manca): chiedi all\'utente, poi usa proponi_cantiere o proponi_voci. Parla con l\'utente prima di proporre in blocco. Una revisione chiusa non si corregge.',
    ].join(' '),
    schema: { type: 'object', properties: {
      titolo: { type: 'string', description: 'Di che si tratta, in una riga' }, fonti: { type: 'string', description: 'Per i valori: il documento da cui vengono' }, sostituisce: P_SOSTITUISCE,
      correzioni: { type: 'array', description: 'Gli avvisi da correggere, al massimo 100', items: { type: 'object', properties: {
        avviso: { type: 'string', description: 'L\'identificativo dell\'avviso, com\'è in controlla_lavoro' }, candidata: { type: 'string', description: 'Il codice scelto fra le «candidate» dell\'avviso' },
        valore: { description: 'Per un dato che manca: testo, numero o data gg/mm/aaaa' }, nota: { type: 'string', description: 'Perché, o da dove viene il valore' },
      }, required: ['avviso'] } },
    }, required: ['correzioni'] },
    run(a, cfg) {
      const scelte = (Array.isArray(a['correzioni']) ? a['correzioni'] : []).flatMap((x: unknown): SceltaRimedio[] => {
        const o = (x ?? {}) as Record<string, unknown>, avviso = typeof x === 'string' ? x : forse(o['avviso'])
        return avviso ? [{ avviso, ...(forse(o['candidata']) ? { candidata: forse(o['candidata'])! } : {}), ...(o['valore'] != null ? { valore: o['valore'] } : {}), ...(forse(o['nota']) ? { nota: forse(o['nota'])! } : {}) }] : []
      })
      if (!scelte.length) throw new Error('Mancano gli avvisi da correggere: «correzioni» è un elenco di { avviso }, con gli identificativi di controlla_lavoro')
      if (scelte.length > 100) throw new Error(`Troppe correzioni insieme: ${scelte.length}, al massimo 100. Dividile in più pacchetti`)
      const ap = lavoroAperto(cfg), l = ap.lavoro, e = esame(l, cfg), qui = scaffale(cfg).disponibili
      const k = pacchettoDaRimedi(l, e.aperti, scelte, (nome) => qui.find((p) => p.nome === nome)?.id)
      const chiusi = new Map(e.chiusi.map((c) => [c.chiave, c.nota]))
      const senza = k.senza.map((x) => (chiusi.has(x.avviso) ? { ...x, perche: `l'utente l'ha già guardato e chiuso con una nota: «${chiusi.get(x.avviso)}»` } : x))
      if (!k.articoli.length && !k.modifiche.length && !k.campi.length) throw new Error(`Nessuna correzione da proporre:\n- ${senza.map((x) => `${x.avviso}: ${x.perche}`).join('\n- ')}`)
      const r = l.revisioni.find((x) => x.id === k.revisione) ?? null, di = new Map(e.aperti.map((c) => [c.chiave, c]))
      // da quale prezzario si riporta: quello la cui riga dice il valore dell'avviso
      const { letti } = k.articoli.some((x) => x.riporta) ? prezzariDel(l, cfg) : { letti: [] }
      for (const x of k.articoli) if (x.riporta) {
        const cod = r!.articoli.find((y) => y.id === x.articolo)!.codice.trim().toLowerCase(), nuovo = di.get(x.avviso!)!.correzione!.nuovo
        const p = letti.find((y) => y.righe.some((z) => z.codice.trim().toLowerCase() === cod && (x.riporta === 'prezzo' ? z.prezzo : z.desc_short) === nuovo)); if (p) x.prezzario = p.id
      }
      const id = `ia-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      const p: PacchettoProposte = leggiPacchetto({ id, ts: Date.now(), da: cfg.cliente || 'Assistente IA', ...(r ? { revisione: r.id } : {}), titolo: a['titolo'] ?? 'Correzioni dai controlli', fonti: a['fonti'], voci: [], articoli: k.articoli, modifiche: k.modifiche, campi: k.campi })
      for (const m of p.modifiche ?? []) { const v = r!.voci.find((x) => x.id === m.voce)!; m.impronta = improntaMisure(v); if (m.codice) cercaCodice(l, r, m, cfg) }
      for (const x of p.articoli ?? []) cercaRiporto(r, x, cfg)
      const errori = [...erroriProgetto(l, p), ...erroriCantiere(l, p)]
      if (errori.length) throw new Error(`Non si possono applicare, nel lavoro com'è adesso:\n- ${errori.join('\n- ')}`)
      const nn = r ? numeriVoci(r, 'categorie') : new Map<string, number>(), rev = r?.id ?? null
      const articoli = (p.articoli ?? []).map((x) => ({ regola: x.regola, ...descriviArticolo(l, rev, x) })), modifiche = (p.modifiche ?? []).map((m) => { const { righeOra: _o, righeDopo: _d, ...d } = descriviModifica(l, rev, m); return { regola: m.regola, ...(nn.has(m.voce) ? { numero: nn.get(m.voce)! } : {}), ...d } })
      const importi = effetto(ap, p, cfg, a), sost = invia(cfg, ap, senzaTrovate(p), daSostituire(a, cfg, ap))
      return {
        id: p.id, ...sost, ...(r ? { revisione: sigla(r.numero) } : {}), lavoro: ap.nome || ap.percorso, inviate: { articoli: articoli.length, modifiche: modifiche.length, campi: p.campi?.length ?? 0 },
        ...(articoli.length ? { articoli: conImporti(articoli, p.articoli!, importi) } : {}), ...(modifiche.length ? { modifiche: conImporti(modifiche, p.modifiche!, importi) } : {}),
        ...(p.campi?.length ? { campi: p.campi.map((c) => ({ regola: c.regola, campo: c.campo, valore: c.valore, adesso: valoreCampo(l, c.campo) })) } : {}),
        ...(senza.length ? { nonProposte: senza } : {}), ...importi.totali,
        messaggio: 'Le correzioni sono in Quadra, da rivedere: ognuna dice il controllo da cui viene. Il lavoro cambia solo quando l\'utente accetta.',
      }
    },
  },
]
