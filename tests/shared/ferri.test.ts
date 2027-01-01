/** I ferri: diametro letto dal testo, peso teorico, totali per diametro. Dati di fantasia. */
import { describe, expect, it } from 'vitest'
import { RETI, diametroNelTesto, ferriDelleRighe, ferroDaScritto, pesoRete, reteNelTesto, pesoAutomatico, pesoFerro, pesoIncollate, scriviDiametro, sembraFerro, sommaTotali, totaliFerri } from '../../src/shared/compositore/ferri'
import { calcolaRigaMisurazione, sommaMisurazioni, type MisurazioneRiga } from '../../src/shared/compositore/misurazioni'
import { impostaCampo, testoAMisure } from '../../src/shared/compositore/misure-edit'

const riga = (m: Partial<MisurazioneRiga>): MisurazioneRiga => ({ ...m, quantita: m.quantita ?? calcolaRigaMisurazione(m) })

describe('diametro e peso', () => {
  it('i pesi sono quelli delle tabelle, a tre decimali', () => {
    const tab: Record<number, number> = { 6: 0.222, 8: 0.395, 10: 0.617, 12: 0.888, 14: 1.208, 16: 1.578, 18: 1.998, 20: 2.466, 22: 2.984, 24: 3.551, 25: 3.853, 26: 4.168, 28: 4.834, 30: 5.549, 32: 6.313, 40: 9.865 }
    for (const [d, p] of Object.entries(tab)) expect(pesoFerro(Number(d)), `Ø ${d}`).toBe(p)
  })
  it('si legge nei modi in cui si scrive', () => {
    for (const t of ['Ø 16 staffe', 'staffe ø16', '4 Ø 16 superiori', 'fi 16', 'Fi. 16', 'diam. 16', 'diametro 16 mm', 'φ16', '⌀ 16', 'Ø16/20', 'pilastri: 4Ø16 + 2Ø16']) expect(diametroNelTesto(t), t).toBe(16)
  })
  it('non si inventa: due diametri, una rete, un tubo, un numero qualunque', () => {
    for (const t of ['Ø 16 e Ø 8', 'rete Ø 8 15x15', 'tubo Ø 40', 'travi 16', 'uffici 16', 'piano 2', 'Ø 1,6 cm', '', undefined]) expect(diametroNelTesto(t), String(t)).toBeNull()
  })
  it('le scorciatoie da tastiera diventano Ø; una maglia, un blocco o una quota no', () => {
    for (const [a, b] of [['#16 staffe', 'Ø 16 staffe'], ['# 16 staffe', 'Ø 16 staffe'], ['4 d16 superiori', '4 Ø 16 superiori'], ['staffe d8/20', 'staffe Ø 8/20'], ['fi 12', 'Ø 12'], ['Fi12 correnti', 'Ø 12 correnti']]) {
      expect(scriviDiametro(a!)).toBe(b); expect(diametroNelTesto(a), a).toBe(diametroNelTesto(b))
    }
    for (const t of ['# 15x15', 'rete #8', 'blocco D12', 'fino a 16', 'Ø 8 # 15', '#16 e #8', 'diam. 16', 'Ø 16']) expect(scriviDiametro(t), t).toBe(t)
    expect(diametroNelTesto('# 15x15')).toBeNull(); expect(diametroNelTesto('Ø 8 # 15')).toBe(8)
  })
  it('una riga senza descrizione continua il diametro di sopra; una con un altro testo no', () => {
    expect(ferriDelleRighe([{ descrizione: 'Ø 20 correnti' }, {}, { descrizione: ' ' }, { descrizione: 'sfridi' }, {}]).map((f) => f?.d ?? null)).toEqual([20, 20, 20, null, null])
  })
})

describe('peso automatico', () => {
  it('scritto il diametro il peso entra, e finché mancano le lunghezze la quantità è zero', () => {
    const [m] = pesoAutomatico([riga({ descrizione: 'Ø 16 staffe' })], 0)
    expect([m!.h, m!.quantita]).toEqual([1.578, 0])
    impostaCampo(m!, 'n', '10'); impostaCampo(m!, 'l1', '2')
    expect(m!.quantita).toBe(31.56)
  })
  it('cambiato il diametro cambia il peso, ma quello scritto a mano o con una formula resta', () => {
    const con = (h: number, x: Partial<MisurazioneRiga> = {}) => pesoAutomatico([riga({ descrizione: 'Ø 20', l1: 10, h, ...x })], 0, { d: 16 })[0]!.h
    expect(con(1.578)).toBe(2.466)
    expect(con(1.6)).toBe(1.6)
    expect(con(1.578, { formule: { h: '0.789*2' } })).toBe(1.578)
  })
  it('limite: un diametro che non esiste non dà un peso', () => {
    expect(pesoAutomatico([riga({ descrizione: 'Ø 160', l1: 1 })], 0)[0]!.h).toBeUndefined()
  })
  it('incollate da un foglio: il peso entra solo dove manca', () => {
    const mm = testoAMisure('Ø 8 staffe\t10\t2\nØ 8\t10\t2\t\t0,4\nØ 8\t10\t2\t0,395\nTravi')
    const x = pesoIncollate(mm, 0, mm.length)
    expect(x.map((m) => [m.h ?? null, m.quantita])).toEqual([[0.395, 7.9], [0.4, 8], [null, 7.9], [null, 0]])
  })
})

describe('totali per diametro', () => {
  const mm = [
    riga({ descrizione: 'Travi 1-5' }), riga({ descrizione: 'Ø 20 correnti', n: 120, l1: 6, h: 2.466 }), riga({ descrizione: 'Ø 8 staffe', n: 960, l1: 3.55, h: 0.395 }),
    riga({ n: 3, l1: 3.33, h: 0.395 }), riga({ descrizione: 'rete Ø 8', l1: 5, l2: 2, h: 5.92 }), riga({ descrizione: 'a dedurre Ø 20', n: -1, l1: 6, h: 2.466 }),
  ]
  it('metri e chili, coi vari in fondo; la somma è quella del libretto delle misure', () => {
    expect(mm[1]!.quantita).toBe(1775.52); expect(mm[2]!.quantita).toBe(1346.16)
    const t = totaliFerri(mm)
    expect(t).toEqual([{ diametro: 8, lunghezza: 3417.99, peso: 1350.11 }, { diametro: 20, lunghezza: 714, peso: 1760.72 }, { diametro: null, lunghezza: 0, peso: 59.2 }])
    expect(t.reduce((s, x) => s + x.peso, 0)).toBeCloseTo(sommaMisurazioni(mm), 6)
    expect(sommaTotali([t, t]).map((x) => x.peso)).toEqual([2700.22, 3521.44, 118.4])
  })
  it('un peso scritto in larghezza non diventa un\'altra lunghezza', () => {
    expect(totaliFerri([riga({ descrizione: 'Ø 8', n: 10, l1: 2, l2: 0.395 })])).toEqual([{ diametro: 8, lunghezza: 20, peso: 7.9 }])
  })
})

it('sembraFerro: acciaio per armature a kg, non la carpenteria né il ferro a corpo', () => {
  const si = [['kg', 'Acciaio per armature in barre B450C'], ['Kg', 'Fornitura di acciaio per cemento armato'], ['kg', 'Rete elettrosaldata'], ['kg', 'Tondino Fe B 44 k']], no = [['kg', 'Acciaio in profilati per carpenteria metallica S275'], ['m³', 'Calcestruzzo armato con acciaio B450C'], ['kg', 'Ringhiera in ferro'], ['kg', 'Materiale bentonitico']]
  for (const [um, descrizione] of si) expect(sembraFerro({ um, descrizione }), descrizione).toBe(true)
  for (const [um, descrizione] of no) expect(sembraFerro({ um, descrizione }), descrizione).toBe(false)
})

describe('reti elettrosaldate', () => {
  it('i pesi al m² sono quelli delle tabelle', () => {
    for (const [d, p, kg] of [[5, 15, 2.053], [5, 20, 1.54], [6, 10, 4.44], [6, 15, 2.96], [6, 20, 2.22], [8, 15, 5.267], [8, 20, 3.95], [10, 15, 8.227], [10, 20, 6.17], [12, 20, 8.88]] as const) expect(pesoRete(d, [p, p]), `Ø ${d} ${p}x${p}`).toBe(kg)
    expect(pesoRete(8, [15, 20])).toBe(4.608)
    for (const [d, p] of RETI) expect(reteNelTesto(`Rete Ø ${d} ${p}x${p}`)).toEqual({ d, maglia: [p, p] })
  })
  it('si legge nei modi in cui si scrive, maglia in cm o in mm', () => {
    for (const t of ['#8/20x20', '#8/20x20 platea', 'd8/20x20', 'fi 8/20x20', 'rete Ø 8 20x20', 'rete 20x20 Ø 8', 'rete Ø8/20x20', 'rete d8/20', 'rete 8/20x20', 'rete Ø 8 # 20x20', 'Rete elettrosaldata diam. 8 maglia 200x200', 'reti #8 20×20 pannelli 2x3']) {
      expect(reteNelTesto(t), t).toEqual({ d: 8, maglia: [20, 20] }); expect(diametroNelTesto(t), t).toBeNull()
    }
  })
  it('non si inventa: staffe, reti senza maglia o senza diametro, due maglie', () => {
    for (const t of ['staffe Ø 8 20x20', 'staffe #8/20x20', 'staffe d8/20', '#8 20x20', 'rete #8', 'rete 20x20', 'rete Ø 8 15x15 e 20x20', 'rete Ø 8 e Ø 6 20x20', 'pilastro 30x30', '']) expect(reteNelTesto(t), t).toBeNull()
    expect(diametroNelTesto('staffe #8/20x20')).toBe(8)
  })
  it('il codice breve si scrive per esteso', () => {
    for (const [a, b] of [['#8/20x20 platea', 'Rete Ø 8 20x20 platea'], ['platea d8/20 x 20', 'platea rete Ø 8 20x20'], ['rete #8 20x20', 'rete Ø 8 20x20'], ['rete #8/20', 'rete Ø 8/20'], ['rete Ø 8 20x20', 'rete Ø 8 20x20']]) {
      expect(scriviDiametro(a!)).toBe(b); expect(reteNelTesto(b), b).toEqual({ d: 8, maglia: [20, 20] })
    }
  })
  it('il peso al m² entra da solo, e nei totali la rete ha i suoi m²', () => {
    const [m] = pesoAutomatico([riga({ descrizione: 'Rete Ø 8 20x20' })], 0)
    impostaCampo(m!, 'l1', '10'); impostaCampo(m!, 'l2', '5')
    expect([m!.h, m!.quantita]).toEqual([3.95, 197.5])
    expect(totaliFerri([m!, riga({ descrizione: 'Ø 16', l1: 10, h: 1.578 })])).toEqual([{ diametro: 16, lunghezza: 10, peso: 15.78 }, { diametro: 8, maglia: [20, 20], lunghezza: 50, peso: 197.5 }])
    // da barra a rete il peso automatico cambia
    expect(pesoAutomatico([riga({ descrizione: 'Rete Ø 8 20x20', l1: 2, h: 0.395 })], 0, { d: 8 })[0]!.h).toBe(3.95)
  })
  it('incollata: la larghezza è una misura, se non è proprio il peso', () => {
    const mm = testoAMisure('Rete Ø 8 20x20\t1\t10\t5\nRete Ø 8 20x20\t1\t50\t3,95')
    expect(pesoIncollate(mm, 0, 2).map((m) => [m.h ?? null, m.quantita])).toEqual([[3.95, 197.5], [null, 197.5]])
  })
})

it('ferroDaScritto: l\'acciaio per armature si segna da solo, il dubbio si chiede, il già deciso resta', () => {
  const barre = { um: 'kg', descrizione: 'Acciaio B450C in barre' }, altro = { um: 'kg', descrizione: 'Bulloneria zincata' }
  for (const t of ['d16', '#16', 'fi16', 'Ø 16 staffe', '#8/20x20']) { expect(ferroDaScritto(barre, [t]), t).toBe('si'); expect(ferroDaScritto(altro, [t]), t).toBe('chiedi') }
  expect(ferroDaScritto(barre, ['piano terra', undefined])).toBeNull()
  expect(ferroDaScritto({ ...barre, um: 'm³' }, ['d16'])).toBeNull()
  for (const ferro of [true, false]) expect(ferroDaScritto({ ...barre, ferro }, ['d16'])).toBeNull()
})
