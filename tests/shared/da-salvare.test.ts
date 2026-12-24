// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { nuovoLavoro } from '../../src/shared/lavoro/modello'
import * as lv from '../../src/tools/lavoro/stato'

/* «Da salvare» si accende solo se i dati cambiano: lo strumento lo dice all'hub in ogni app:project-update. */
describe('Lavoro dice se i dati sono cambiati', () => {
  beforeEach(() => { lv.collegaDisegno(() => {}, () => {}); lv.impostaL(nuovoLavoro(), true) })
  const cambia = (): boolean => lv.aggiorna((l) => ({ ...l, dati: { ...l.dati, oggetto: 'Scuola' } }))

  it('aprire un lavoro non è una modifica, e ripubblicare nemmeno', () => {
    expect(lv.prendiCambiato()).toBe(false); lv.pubblica(); expect(lv.prendiCambiato()).toBe(false)
  })
  it('una modifica si dice una volta sola', () => { cambia(); expect(lv.prendiCambiato()).toBe(true); expect(lv.prendiCambiato()).toBe(false) })
  it('un comando che non cambia niente, o che non riesce, non si dice', () => {
    lv.aggiorna((l) => l); expect(lv.prendiCambiato()).toBe(false)
    lv.aggiorna(() => { throw new Error('no') }); expect(lv.prendiCambiato()).toBe(false)
  })
  it('annulla e ripeti sono modifiche', () => {
    cambia(); lv.prendiCambiato()
    lv.annullaPasso(); expect(lv.prendiCambiato()).toBe(true)
    lv.annullaPasso(true); expect(lv.prendiCambiato()).toBe(true)
  })
  it('un atto registrato (impostaL) è una modifica; un altro file aperto dopo una modifica no', () => {
    lv.impostaL({ ...lv.L }); expect(lv.prendiCambiato()).toBe(true)
    cambia(); lv.impostaL(nuovoLavoro(), true); expect(lv.prendiCambiato()).toBe(false)
  })
})
