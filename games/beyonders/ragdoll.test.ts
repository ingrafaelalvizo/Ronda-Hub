import { beforeEach, describe, expect, it } from 'vitest'
import * as T from 'three'
import { Motion, idle, type Kit2 } from './motion'
import { freeDoll, J, limpBodies, physics, points, Ragdoll, sample, takeDoll } from './ragdoll'
import { B, body, names } from './rig'

const kit: Kit2 = { tool: null, hilt: 'classic', pivot: [0, 1.6, -0.07], back: 0.15, thigh: false }
const now = new Float64Array(points * 3),
  was = new Float64Array(points * 3)
function drop(o: { k?: number; loose?: number; pack?: number; speed?: number; seed?: number } = {}) {
  const m = new Motion(),
    k = o.k ?? 1,
    speed = o.speed ?? 0,
    d = new Ragdoll(),
    floor = physics.floor(0, 0, 1)
  for (let i = 0; i < 30 + (o.seed ?? 0) * 7; i++) m.update({ ...idle, speed }, 1 / 60, i / 60, kit, k, 0)
  sample(m, 0, floor, speed / 60, 0.4, k, was)
  m.update({ ...idle, speed }, 1 / 60, 1, kit, k, 0)
  sample(m, 0, floor, 0, 0.4, k, now)
  d.start(now, was, 1 / 60, { k, wide: 1.05, loose: o.loose, pack: o.pack })
  return d
}
const at = (d: Ragdoll, i: number) => new T.Vector3(d.p[i * 3], d.p[i * 3 + 1], d.p[i * 3 + 2])
const bones = () => ({ pos: names.map(() => new T.Vector3()), quat: names.map(() => new T.Quaternion()) })

describe('ragdoll', () => {
  beforeEach(() => {
    physics.terrain = undefined
    physics.time += 99
  })
  it('stays finite, above the floor and keeps its bones, whatever hits it', () => {
    for (let n = 0; n < 24; n++) {
      const k = [0.66, 1, 1.15][n % 3],
        d = drop({ k, speed: n % 2 ? 7 : 0, pack: n % 4 ? 0 : 0.1, seed: n }),
        a = n * 1.1
      d.push(0, 1.2 * k, 0, Math.sin(a) * 9, n % 5, Math.cos(a) * 9, n % 4 ? 0.2 : 0.9)
      const out = bones()
      let t = 0
      while (d.awake && t < 9) {
        d.step(t % 0.5 < 0.2 ? 1 / 20 : 1 / 60)
        t += 1 / 60
        for (const v of d.p) expect(Number.isFinite(v)).toBe(true)
        for (let i = 0; i < points; i++) expect(at(d, i).y).toBeGreaterThan(0)
        d.write(out, 0.3, 0, -0.2, 1)
        for (const v of out.pos) expect(v.toArray().every(Number.isFinite)).toBe(true)
        for (const q of out.quat) expect(Math.abs(q.length() - 1)).toBeLessThan(1e-3)
      }
      expect(d.awake, 'settles').toBe(false)
      for (const [i, j, l] of [
        [J.hipL, J.knL, body.thigh],
        [J.knR, J.anR, body.shin],
        [J.shL, J.elL, body.upper],
        [J.elR, J.haR, body.fore],
      ])
        expect(Math.abs(at(d, i).distanceTo(at(d, j)) / (l * k) - 1)).toBeLessThan(0.06)
      // Lies down: neither floating nor standing.
      for (const i of [J.spine, J.head, J.hipL]) expect(at(d, i).y).toBeLessThan(0.55 * k)
      // The mesh keeps exact lengths.
      expect(out.pos[B.shinL].distanceTo(out.pos[B.thighL])).toBeCloseTo(body.thigh, 4)
      expect(out.pos[B.handR].distanceTo(out.pos[B.foreR])).toBeCloseTo(body.fore, 4)
    }
  })
  it('never ends with a knee that bends the wrong way', () => {
    const x = new T.Vector3()
    for (let n = 0; n < 40; n++) {
      const d = drop({ seed: n, speed: (n % 4) * 2 })
      d.push(0, 1.1, 0, Math.sin(n) * 8, 2, Math.cos(n) * 8)
      for (let i = 0; i < 400 && d.awake; i++) d.step(1 / 60)
      x.subVectors(at(d, J.hipR), at(d, J.hipL)).normalize()
      for (const [h, k] of [
        [J.hipL, J.knL],
        [J.hipR, J.knR],
      ]) {
        const thigh = at(d, k).sub(at(d, h)).normalize(),
          shin = at(d, k + 1)
            .sub(at(d, k))
            .normalize()
        expect(thigh.cross(shin).dot(x), `fall ${n}`).toBeLessThan(0.35)
      }
    }
  })
  it('lies on slopes and stops at walls', () => {
    physics.terrain = {
      floor: (x) => x * 0.3,
      slide: (_f, to, r) => ({ x: Math.min(to.x, 0.8 - r), z: to.z }),
      ray: () => 99,
    }
    const d = drop()
    d.push(0, 1, 0, 7, 1, 0, 0.9)
    for (let i = 0; i < 400 && d.awake; i++) d.step(1 / 60)
    for (let i = 0; i < points; i++) {
      expect(at(d, i).y).toBeGreaterThan(at(d, i).x * 0.3 - 0.02)
      expect(at(d, i).x).toBeLessThan(1)
    }
  })
  it('feels shots from the right side and blasts as a whole', () => {
    physics.shock(0, 1.3, 0, 0, 0, 1)
    const a = drop()
    a.strike(0, 0, 0, 0, -1)
    for (let i = 0; i < 90; i++) a.step(1 / 60)
    physics.time += 9
    physics.shock(0, 1.3, 0, 0, 0, -1)
    const b = drop()
    b.strike(0, 0, 0, 0, 1)
    for (let i = 0; i < 90; i++) b.step(1 / 60)
    expect(at(a, J.head).z).toBeGreaterThan(at(b, J.head).z)
  })
  it('lets machines lose parts', () => {
    const d = drop({ loose: 1 | 4 }),
      out = bones()
    for (let i = 0; i < 500 && d.awake; i++) d.step(1 / 60)
    d.write(out, 0, 0, 0, 0)
    expect(at(d, J.exR).distanceTo(at(d, J.shR))).toBeGreaterThan(0.1)
    for (const q of out.quat) expect(Math.abs(q.length() - 1)).toBeLessThan(1e-3)
  })
  it('shares a small pool', () => {
    const list = Array.from({ length: 14 }, takeDoll)
    expect(list.filter(Boolean)).toHaveLength(10)
    expect(limpBodies()).toBe(10)
    for (const d of list) if (d) freeDoll(d)
    expect(limpBodies()).toBe(0)
  })
  it('is cheap', () => {
    const list = Array.from({ length: 10 }, (_, i) => drop({ seed: i })),
      t0 = performance.now()
    for (let i = 0; i < 60; i++) for (const d of list) d.step(1 / 60)
    const ms = (performance.now() - t0) / 60
    console.log('ten bodies', ms.toFixed(3), 'ms per frame')
    expect(ms).toBeLessThan(6)
  })
})
