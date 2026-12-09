# Quadra — dove eravamo rimasti (03/12/2026)

Note per riprendere il lavoro: lo stato, quello che resta e come si compila. La
direzione è nella [ROADMAP](../ROADMAP.md); la storia della riprogettazione in
[07-Un-lavoro-un-modulo.md](07-Un-lavoro-un-modulo.md) (chiusa).

## Stato

Versione **0.31.0** su `main`. C'è uno strumento solo, **«Lavoro»**
(`src/tools/lavoro/`, modello in `src/shared/lavoro/`): computo e revisioni,
offerte, contratto, SAL, perizie, stato finale, conto finale e CRE sono tappe
della stessa catena, nella stessa schermata, opera pubblica o privata. Di
`src/tools/computo` e `src/tools/contabilita` restano solo i **motori**
`engine/` (prezzari, XPWE, contabilità e stampe).

Fatto, in breve:
- tutte le funzioni dei vecchi Computo e Contabilità, più revisione prezzi
  (art. 60), lavoro privato, preventivi da file, documenti del lavoro in Word;
- importi verificati al centesimo su un lavoro pubblico reale già chiuso (i dati
  non sono nel repo);
- XPWE in andata e ritorno senza perdite, anche le analisi e la contabilità;
- pagina iniziale con lavori recenti ed esempio, voci in gruppo, «Cambia
  articolo», copia di recupero e scrittura atomica dei file;
- **backup dei dati dello studio** (*Impostazioni → Backup dati*): libreria
  voci, modelli di struttura, dati dello studio, prezzari importati;
- numerazione pronta per la **release candidate** (`scripts/versione.mjs`):
  `npm run release -- rc` apre la 1.0.0-rc.1, `npm run release -- finale`
  chiude con la 1.0.0 (vedi [03-Build-e-Release.md](03-Build-e-Release.md) §4).

## Cosa resta da fare prima della release candidate

Dalla ROADMAP («Prima della release candidate»):

1. **Un'opera reale condotta in Quadra** dall'inizio alla fine, raccogliendo
   difetti e rallentamenti (tocca all'utente; le correzioni arrivano a giri).
2. **Prova dell'installatore Windows** su un PC vero.
3. **Backup provato su un secondo computer.**
4. **PDF/A validati con veraPDF** (non installato su questo Mac).
5. **Documentazione allineata** all'interfaccia (guida, README, schermate).

Poi la 1.0.0-rc.1: da lì niente funzioni nuove. Firma del codice, libretto dei
ferri, cronoprogramma, iPad e tutto il BIM/IFC sono **dopo la 1.0**.

Verifiche prima di ogni pubblicazione: `npm run typecheck`, `npx vitest run`,
`npm run lint:css`, `npm run build:web`, `npm run test:e2e`.

## Come si compila e si avvia

Requisiti: **Node ≥ 24.15** (`node -v`) e npm.

> **Mai copiare `node_modules` da un Mac all'altro** (AirDrop, chiavetta,
> cloud): dentro ci sono Electron e moduli nativi per l'architettura di
> quel Mac, e macOS li blocca o li uccide. È quello che è successo in questa
> sessione. Su ogni Mac si reinstalla da zero.

### Sviluppo (su qualunque Mac, Apple Silicon o Intel)

```bash
cd ~/Progetti/Quadra
rm -rf node_modules          # solo se la cartella arriva da un altro Mac
npm ci                       # dipendenze per QUESTO Mac (scarica l'Electron giusto)
npm start                    # compila (build:web) e apre l'app desktop
```

Altri comandi utili:

```bash
npm run serve                # l'hub nel browser, su http://localhost:8080/Quadra.html
npm run typecheck            # controllo dei tipi
npx vitest run               # tutti i test
npm run lint:css             # contratto UI
npm run build:web            # rigenera Quadra.html, Lavoro.html, Amministrazione.html
```

### Applicazione da installare (.dmg)

```bash
# per il Mac su cui si lancia (Apple Silicon → arm64, Intel → x64)
npm run build:mac

# per Mac Intel, anche lanciandolo da un Mac Apple Silicon
npm run prebuild:mac && npx electron-builder --mac --x64

# una sola app per tutti e due (più grande)
npm run prebuild:mac && npx electron-builder --mac --universal
```

I file finiscono in `dist/` (`Quadra-<versione>-<arch>.dmg` e `.zip`).
`prebuild:mac` rigenera i tool e i prezzari in bundle: i prezzari regionali non
sono nel repo, vanno messi in `prezzari-src/` e compilati con
`npm run build:prezzari` (vedi `CLAUDE.md` §2).

L'app non è firmata con un certificato Apple: al primo avvio su un altro Mac
macOS la blocca. Si apre con **clic destro → Apri** (una volta), oppure da
Impostazioni di Sistema → Privacy e sicurezza → «Apri comunque».
