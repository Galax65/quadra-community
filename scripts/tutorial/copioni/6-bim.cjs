/**
 * Scheda 6 — DAL MODELLO BIM AL COMPUTO.
 * Il modello dimostrativo (IFC) si legge, «Senza voce» propone le regole, si completano
 * con il codice, si applicano: le righe di misura nascono nel computo. Poi una seconda
 * lettura con un modello cambiato: le novità e l'aggiornamento.
 */
const fs = require('fs'), path = require('path')
const ifc = fs.readFileSync(path.join(__dirname, '../../../esempi/Modello-dimostrativo.ifc'), 'utf8')
// la seconda versione del modello: una trave di fondazione più grande e un muro rifatto (GUID nuovo)
const ifc2 = ifc.replace("#17=IFCQUANTITYVOLUME('NetVolume',$,$,3.);", "#17=IFCQUANTITYVOLUME('NetVolume',$,$,3.6);")
  .replace("'0D3E0000-0000-4000-8000-0000000000F5'", "'0D3E0000-0000-4000-8000-0000000009F5'")
if (ifc2 === ifc) throw new Error('il modello dimostrativo è cambiato: rivedi la seconda versione nella scheda BIM')
const sel = (nome, re) => `{ const s=modale().querySelector('[name="${nome}"]'); const o=[...s.options].find(o=>${re}.test(o.textContent)); if(!o) throw new Error('opzione ${nome} '+${re}); s.value=o.value; s.dispatchEvent(new L.Event('change',{bubbles:true})) }`
// la riga della finestra «Senza voce» il cui materiale corrisponde
const riga = (re) => `[...modale().querySelectorAll('tbody tr')].find(t=>${re}.test(t.textContent))`
const spunta = (re) => `{ const c=${riga(re)}?.querySelector('input[data-i]'); if(!c) throw new Error('gruppo '+${re}); c.checked=true; c.dispatchEvent(new L.Event('change',{bubbles:true})) }`
// completa la regola (dal pannello) il cui testo corrisponde: codice e misura
const completa = (re, codice, metodo) => `{ const t=[...LD.querySelectorAll('.lv-bim-regole tbody tr')].find(t=>${re}.test(t.textContent)); t.querySelector('button[title="Modifica la regola"]').click(); await w(500);
  campo('codice',${JSON.stringify(codice)}); ${metodo ? sel('metodo', metodo) : ''} await premi(/^Salva$/); await w(400) }`

module.exports = {
  id: 'bim', numero: '6', file: '6-Dal-modello-BIM-al-computo',
  titolo: 'Dal modello BIM al computo',
  sottotitolo: 'Le quantità lette dal modello (un file IFC o Archicad dal vivo), date alle voci del computo con le regole: una volta impostate, valgono per ogni lettura e per ogni lavoro.',
  quando: [
    'Quando il progetto è un modello BIM (Archicad, Revit, qualunque programma che esporti IFC) e il computo deve seguirlo.',
    'Le regole sono quelle della matrice di Dedalo: chi l\'ha già compilata la importa così com\'è (⚙ Regole → ⇩ Importa la matrice…) e salta ai passi 5–6.',
  ],
  percorso: [
    'Un **computo aperto** (scheda 1) e il **modello letto**.',
    '**Senza voce**: Quadra raggruppa ciò che il computo non misura e propone la regola.',
    'Si dà a ogni regola il **codice** dell\'articolo e la **misura**.',
    '**Applica**: le righe di misura nascono nel computo, con le quantità del modello.',
    'A ogni nuova lettura, le **novità**: si aggiorna il computo o si apre una revisione.',
  ],
  prepara: `L.lvDato('oggetto','Nuova sede della biblioteca comunale'); L.lvDato('comune','Borgo di Prova'); await w(300);
    L.lvNuovoComputo(); await w(900); ${sel('fase', '/Esecutivo/')} await premi(/^Crea$/); await w(1200);`,
  passi: [
    {
      titolo: 'Il modello: un IFC o Archicad',
      azione: `await nodo(/^Modello BIM/); await w(800);`,
      zona: [`B(/Apri un file IFC/).parentElement.parentElement`],
      segna: [`B(/Apri un file IFC/)`, `B(/Leggi da Archicad/)`],
      testo: [
        'Con il computo aperto, nella barra laterale **Modello BIM**. (1) **⇩ Apri un file IFC…** legge un IFC esportato da qualunque programma; (2) **⟳ Leggi da Archicad** lo legge dal vivo, con Archicad aperto (solo lettura: il modello non si tocca).',
        'Da Archicad conviene leggere dal vivo: le quantità sono quelle di Archicad, strati compresi, senza passare dall\'esportazione.',
      ],
    },
    {
      titolo: 'Che cosa c\'è nel modello',
      azione: `L.__file=new L.File([${JSON.stringify(ifc)}],'Modello-dimostrativo.ifc'); L.lvBimIfc(); await w(4000);`,
      zona: 'lavoro', alto: 520,
      segna: [`B(/^Materiali$/).parentElement`, `LD.querySelector('select[onchange^="lvBimPiano"]').closest('label')||LD.querySelector('select[onchange^="lvBimPiano"]')`, `B(/3D/)`],
      testo: [
        'Il modello si legge per (1) **Materiali** (gli strati: intonaci, isolanti, calcestruzzi, con le loro superfici e volumi) o per **Elementi** (muri, solai, porte, zone…). (2) I filtri per piano, tipo, stato e materiale restringono la vista; (3) **◫ 3D** lo mostra.',
        'Per poche voci si fa a mano: spunta gli strati, **≡ Prezzi**, ＋ sull\'articolo, e Quadra chiede la misura. Per tutto il resto ci sono le regole.',
      ],
    },
    {
      titolo: 'Senza voce: le regole proposte',
      azione: `L.lvBimRegole(); await w(400); L.lvBimSenzaVoce(); await w(900);
        ${spunta('/Calcestruzzo C25/')} ${spunta('/Intonaco interno/')} ${spunta('/Intonaco esterno/')} ${spunta('/Isolante EPS/')} ${spunta('/Pavimento in gres/')} await w(300);`,
      zona: 'modale',
      alto: 300,
      segna: [`${riga('/Calcestruzzo C25/')}`],
      testo: [
        '**⚙ Regole → ◌ Senza voce…** elenca quello che il computo non misura e nessuna regola prende, **in gruppi**: gli strati per materiale, gli elementi per tipo e classificazione. Per ogni gruppo c\'è la regola che li prende tutti, senza il codice.',
        'Spunta i gruppi da computare (qui il calcestruzzo, gli intonaci, l\'isolante, il pavimento) e premi **＋ Alle regole**, in fondo alla finestra. Con **⇧ Matrice da completare…** gli stessi gruppi escono in Excel, come la matrice di Dedalo: si completano nel foglio e si reimportano.',
      ],
    },
    {
      titolo: 'Il codice e la misura di ogni regola',
      azione: `await premi(/Alle regole/); await w(700);
        ${completa('/Intonaco interno/', 'E.01.010')} ${completa('/Intonaco esterno/', 'E.01.020')} ${completa('/Isolante EPS/', 'F.01.010')} ${completa('/Pavimento in gres/', 'G.02.010')}
        { const t=[...LD.querySelectorAll('.lv-bim-regole tbody tr')].find(t=>/Calcestruzzo C25/.test(t.textContent)); t.querySelector('button[title="Modifica la regola"]').click(); await w(500); campo('codice','C.01.020'); ${sel('metodo', '/[Vv]olume/')} }`,
      zona: 'modale',
      segna: [`modale().querySelector('[name="codice"]')`, `modale().querySelector('[name="metodo"]')`],
      testo: [
        'Nel pannello delle regole, **✎** su ogni regola: (1) il **codice** dell\'articolo (dall\'elenco prezzi del lavoro o da un prezzario: se manca nell\'elenco, Quadra lo porta dal prezzario) e (2) la **misura**: la superficie dello strato, il suo volume, il pavimento di una zona…',
        'Le regole complete si salvano con **★ Nella libreria…**: valgono per tutti i lavori dello studio che non ne hanno di loro.',
      ],
      dopo: `await premi(/^Salva$/); await w(500);`,
    },
    {
      titolo: 'Applica: le righe nascono nel computo',
      azione: `L.lvBimApplicaRegole(); await w(800); await premi(/^Avanti/); await attendiB(/crea le righe/i); await w(400);`,
      zona: 'modale', alto: 600,
      segna: [`B(/crea le righe/i)`],
      testo: [
        '**▶ Applica al modello…** dice prima che cosa farà: quante righe, in quante voci, che cosa resta senza regola. Con «solo ciò che il computo non misura ancora» acceso si può applicare più volte, senza doppioni.',
        'Con **Avanti…** si vedono le voci una per una. Gli articoli che l\'elenco prezzi del lavoro non ha ancora vengono dal prezzario: **Porta gli articoli e crea le righe** li aggiunge e scrive le righe nel computo.',
      ],
    },
    {
      titolo: 'Il computo dal modello',
      azione: `(await attendiB(/crea le righe/i)).click(); await w(1500);
        await nodo(/^Esecutivo/); await w(900); L.lvOrdine('manuale'); await w(300); for(let e=LD.querySelector('.ehb-gr');e;e=e.parentElement) e.scrollTop=0; await w(400);`,
      zona: [`[...LD.querySelectorAll('h1,h2')].find(h=>h.offsetParent)`, `LD.querySelector('.ehb-gr')`],
      alto: 520,
      segna: [`LD.querySelectorAll('.ehb-gr tr.ehb-gr-mis')[0]`],
      testo: [
        'Ogni riga di misura porta l\'elemento del modello da cui viene (il muro, il piano, lo strato) e la sua quantità: il computo resta leggibile come uno scritto a mano, e chi lo controlla ritrova ogni numero nel modello.',
        'Le righe nate dal modello si possono correggere come le altre; **⟳ Aggiorna computo** nella pagina del modello le riallinea alle quantità lette.',
      ],
    },
    {
      titolo: 'Il modello cambia: le novità',
      azione: `await nodo(/^Modello BIM/); await w(700); L.__file=new L.File([${JSON.stringify(ifc2)}],'Modello-dimostrativo-v2.ifc'); L.lvBimIfc(); await w(4500);`,
      zona: 'modale',
      segna: [`B(/Aggiorna il computo/)`],
      testo: [
        'Rileggendo il modello (un IFC nuovo, o di nuovo da Archicad), Quadra lo confronta elemento per elemento con la lettura di prima: **nuovi**, **spariti**, **cambiati**, e che cosa è cambiato.',
        '**⟳ Aggiorna il computo** riallinea le righe; quelle degli elementi spariti restano, segnate ⚠. I nuovi senza voce: **Applica le regole ai nuovi…**. Se il computo è consegnato, **Nuova revisione…** ne apre una e la aggiorna.',
      ],
    },
  ],
  errori: [
    'Confrontare un IFC con una lettura dal vivo di Archicad: misurano in modo diverso, e Quadra non le confronta. Scegli una fonte e resta su quella.',
    'Regole con parole troppo generiche («Intonaco»): prendono anche quello che non devono. Le parole sono intere, e «|» chiede più frasi insieme.',
    'Correggere a mano le quantità delle righe nate dal modello invece del modello: alla lettura dopo tornano come prima.',
    'Dimenticare gli esclusi: quello che non si computa (camere d\'aria, finiture già comprese) va escluso con il codice NC, se no resta per sempre «senza voce».',
  ],
  dopo: [
    'La **stampa** del computo è quella di sempre (scheda 1); le righe dal modello portano la loro descrizione.',
    'Le regole si **esportano** in Excel (⇧ Esporta la matrice…) per lavorarle con altri o in Dedalo.',
    'Lo studio sull\'IFC e su Archicad: `Docs/08-Studio-IFC-Archicad.md`.',
  ],
}
