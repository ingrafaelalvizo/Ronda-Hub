import * as T from 'three'
import type { World } from '../common/stage'
import { bloomTime, eventAt, jellies, jelly, shoal, shoals, whale, whaleTime } from './lagoon'
import { fishMesh, jellyMesh, ray, whaleModel } from './models'

const each = 13
const tints = [0xffc83a, 0x3fb8ff, 0xff7a4a, 0xf4f7ff, 0x8ef0c0, 0xff8ac2]
// Fish, rays, turtles, jellyfish and the whale. Positions follow the match clock.
export function wildlife(w: World, floor: (x: number, z: number) => number) {
  const fish = fishMesh(w, shoals * each),
    bloom = jellyMesh(w, jellies),
    o = new T.Object3D(),
    panic = new Float32Array(shoals),
    c = new T.Color()
  for (let i = 0; i < shoals; i++)
    for (let k = 0; k < each; k++) fish.setColorAt(i * each + k, c.setHex(tints[i % tints.length]))
  const giant = w.group(w.scene),
    bend = whaleModel(w, giant)
  const swimmers = Array.from({ length: 6 }, (_, i) => {
    const g = w.group(w.scene)
    g.scale.setScalar(0.62)
    return { g, flap: ray(w, g, i % 2 === 1), turtle: i % 2 === 1 }
  })
  let spout = 0
  return (t: number, clock: number, dt: number, spook: number[]) => {
    for (let i = 0; i < shoals; i++) {
      const wild = spook.includes(i),
        before = panic[i]
      panic[i] += ((wild ? 1 : 0) - before) * (1 - Math.exp(-dt * (wild ? 9 : 1.2)))
      const p = shoal(i, clock),
        n = shoal(i, clock + 0.4),
        dir = Math.atan2(n.x - p.x, n.z - p.z),
        fright = panic[i]
      if (wild && before < 0.12) {
        w.fx.burst('splash', p.x, 0.2, p.z, { n: 26, area: 2, speed: 5 })
        w.sfx('splash', { x: p.x, z: p.z }, { gain: 0.35, rate: 1.7, range: 45 })
      }
      for (let k = 0; k < each; k++) {
        const a = k * 2.4 + i,
          r = 0.5 + Math.sqrt(k) * 0.52,
          out = r * (1 + fright * 3.4),
          x = p.x + Math.cos(a) * out,
          z = p.z + Math.sin(a) * out
        const leap = fright > 0.2 && k % 3 === 0 ? Math.max(0, Math.sin(fright * 3.1 + k)) * 2.2 : 0
        o.position.set(x, -1 - (k % 4) * 0.22 + Math.sin(t * 1.4 + k) * 0.12 + leap, z)
        const flee = Math.atan2(Math.cos(a), Math.sin(a))
        o.rotation.set(
          -leap * 0.2,
          (fright > 0.25 && wild ? flee : dir) + Math.sin(t * (9 + fright * 14) + k * 1.7) * 0.22,
          0,
        )
        o.scale.setScalar(floor(x, z) > -1.5 ? 0.001 : 0.85 + (k % 3) * 0.16)
        o.updateMatrix()
        fish.setMatrixAt(i * each + k, o.matrix)
      }
    }
    fish.instanceMatrix.needsUpdate = true
    const age = clock - eventAt.jelly
    bloom.visible = age > 0 && age < bloomTime
    if (bloom.visible) {
      const fade = Math.min(1, age / 2, (bloomTime - age) / 2)
      for (let i = 0; i < jellies; i++) {
        const p = jelly(i, age),
          beat = Math.sin(t * 2.4 + i * 1.3)
        o.position.set(p.x, -0.42 + beat * 0.2, p.z)
        o.rotation.set(0.12 * beat, i, 0.1)
        o.scale.set(1.15 + beat * 0.12, 1.1 - beat * 0.16, 1.15 + beat * 0.12).multiplyScalar(fade)
        o.updateMatrix()
        bloom.setMatrixAt(i, o.matrix)
      }
      bloom.instanceMatrix.needsUpdate = true
    }
    const since = clock - eventAt.whale
    giant.visible = since > 0 && since < whaleTime
    if (giant.visible) {
      const p = whale(since),
        roll = Math.sin(since * 0.9)
      giant.position.set(p.x, -1.15 + roll * 0.45, p.z)
      giant.rotation.set(-roll * 0.07, p.dir, 0, 'YXZ')
      bend.set(since * 1.7, 0.5, 0, 0)
      spout -= dt
      if (spout < 0) {
        spout = 4.2
        const x = p.x + Math.sin(p.dir) * 6,
          z = p.z + Math.cos(p.dir) * 6
        w.fx.burst('splash', x, 0.8, z, { n: 60, speed: 10, spread: 0.16, size: 0.2, life: 1.2 })
        w.fx.burst('steam', x, 1.2, z, { n: 14, speed: 6, size: 0.8, life: 1.7 })
        w.sfx('steam', { x, z }, { range: 70 })
        w.sfx('portal', { x, z }, { rate: 0.32, gain: 1.4, range: 110 })
      }
      if (Math.random() < dt * 14)
        w.fx.burst('foam', p.x + (Math.random() - 0.5) * 4, 0.2, p.z + (Math.random() - 0.5) * 12, {
          n: 2,
          size: 1,
        })
    }
    swimmers.forEach(({ g, flap, turtle }, i) => {
      const a = t * 0.045 * (i % 3 ? 1 : -1) + i * 1.9,
        at = (q: number) => [Math.cos(q) * (18 + i * 6), Math.sin(q * 1.3) * (16 + i * 5)],
        [x, z] = at(a),
        [u, v] = at(a + (i % 3 ? 0.01 : -0.01)),
        bed = floor(x, z)
      g.visible = bed < -1.7
      g.position.set(x, Math.max(bed + 0.7, -2.3), z)
      g.rotation.y = Math.atan2(u - x, v - z)
      flap.forEach(
        (f, k) => (f.rotation.z = (k ? 1 : -1) * (Math.sin(t * (turtle ? 2.2 : 2.8) + i) * 0.42 + 0.05)),
      )
    })
  }
}
