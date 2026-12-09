/**
 * Il calcolo del numero di versione, unico per release.mjs e bump.mjs.
 *
 *   0.x.y            → sviluppo: minor/patch automatici (vedi release.mjs).
 *   1.0.0-rc.N       → release candidate: niente funzioni nuove, solo
 *                      correzioni; ogni rilascio automatico porta a rc.N+1.
 *   1.0.0            → la versione stabile, uguale all'ultima rc.
 *
 * Tipi:
 *   major | minor | patch — come sempre (da una rc: rientrano nella rc stessa
 *                           solo con «finale», vedi sotto).
 *   rc                    — 0.x.y → (X+1).0.0-rc.1 ; X.Y.Z-rc.N → X.Y.Z-rc.N+1
 *   finale                — X.Y.Z-rc.N → X.Y.Z (la rc diventa stabile)
 */

/** true se la versione è una release candidate (es. 1.0.0-rc.2). */
export function eRc(v) {
  return /-rc\.\d+$/.test(String(v))
}

export function bumpVer(v, t) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?$/.exec(String(v).trim())
  if (!m) throw new Error('versione non valida: ' + v)
  const [x, y, z] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const rc = m[4] == null ? null : Number(m[4])
  if (t === 'rc') return rc == null ? `${x + 1}.0.0-rc.1` : `${x}.${y}.${z}-rc.${rc + 1}`
  if (t === 'finale') {
    if (rc == null) throw new Error(`«finale» vale solo da una release candidate (ora ${v})`)
    return `${x}.${y}.${z}`
  }
  if (rc != null) throw new Error(`${v} è una release candidate: si va avanti con «rc» o si chiude con «finale»`)
  if (t === 'major') return `${x + 1}.0.0`
  if (t === 'minor') return `${x}.${y + 1}.0`
  if (t === 'patch') return `${x}.${y}.${z + 1}`
  throw new Error('tipo non valido: ' + t + ' (major|minor|patch|rc|finale)')
}

export const TIPI = ['major', 'minor', 'patch', 'rc', 'finale']
