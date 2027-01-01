import * as T from 'three'
import { describe, expect, it } from 'vitest'
import type { HeroId } from './data'
import { animate, hero, type Pose, type Rig } from './heroes'
import { Ragdoll, type Terrain } from './ragdoll'
import { Lock } from './walk'

const still = (id: HeroId): Pose => ({
  vx: 0,
  vz: 0,
  yaw: 0,
  pitch: 0,
  ground: true,
  crouch: false,
  lock: 0,
  shots: 0,
  weapon: 'none',
  level: 1,
  busy: false,
  helping: false,
  hero: id,
})
const flat: Terrain = { floor: () => 0 }
const stand = (id: HeroId, costume = 0) => {
  const r = hero(id, costume)
  for (let i = 0; i < 30; i++) animate(r, still(id), 1 / 60, i / 60)
  return r
}
const limbs = (r: Rig) => [...r.parts.filter((q) => q.part !== 'skirt').map((q) => q.mesh)]
const v = new T.Vector3()
function lowest(r: Rig) {
  r.root.updateMatrixWorld(true)
  let y = 1e9,
    high = -1e9
  for (const m of limbs(r)) {
    const P = m.geometry.getAttribute('position')
    for (let i = 0; i < P.count; i += 3) {
      v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld)
      y = Math.min(y, v.y)
      high = Math.max(high, v.y)
    }
  }
  return { y, high }
}
const finite = (r: Rig) =>
  [
    r.root,
    r.hips,
    r.chest,
    r.head,
    ...r.arms.flatMap((a) => [a.up, a.low]),
    ...r.legs.flatMap((l) => [l.up, l.low]),
  ].every((g) => [...g.quaternion.toArray(), ...g.position.toArray()].every(Number.isFinite))

describe('ragdoll', () => {
  const pushes = { back: [0, 1, 4], front: [0, 1, -5], side: [4, 0.5, 0], none: [0, 0, 0], blast: [-7, 8, 6] }
  for (const id of ['tech', 'quill', 'daxer', 'rocky', 'root'] as HeroId[])
    for (const [name, [x, y, z]] of Object.entries(pushes))
      it(`${id} falls ${name} and lies still on the floor`, () => {
        const r = stand(id),
          arm = r.arms[0].low.position.y,
          d = new Ragdoll(r, { x: 3, y: 0, z: -2, yaw: 0.7 }, { x, y, z })
        let t = 0
        for (; t < 9 && d.settle < 1; t += 1 / 60) {
          d.update(1 / 60, flat)
          expect(finite(r)).toBe(true)
        }
        const { y: low, high } = lowest(r)
        if (process.env.SHOW)
          console.log(
            id,
            name,
            'rest',
            t.toFixed(2),
            'low',
            low.toFixed(3),
            'high',
            high.toFixed(2),
            'hips',
            d.at.y.toFixed(2),
          )
        expect(d.settle).toBe(1)
        expect(t).toBeLessThan(6)
        expect(low).toBeGreaterThan(id === 'root' ? -0.075 : -0.055) // twigs may bend
        expect(low).toBeLessThan(0.02)
        expect(high).toBeLessThan(r.tall * 1.4)
        expect(r.arms[0].low.position.y).toBe(arm)
      })
  for (const costume of [1, 2, 3, 4, 5])
    it(`costume ${costume} lies on the floor, whatever is strapped to it`, () => {
      const r = stand('scout', costume),
        d = new Ragdoll(r, { x: 0, y: 0, z: 0, yaw: 0 }, { x: 0.5, y: 1, z: 4 })
      for (let i = 0; i < 400; i++) d.update(1 / 60, flat)
      expect(d.settle).toBe(1)
      expect(lowest(r).y).toBeGreaterThan(-0.055)
      expect(lowest(r).y).toBeLessThan(0.02)
    })
  it('is stable from 240 to 20 updates a second', () => {
    for (const dt of [1 / 240, 1 / 144, 1 / 30, 1 / 20]) {
      const d = new Ragdoll(stand('tech', 2), { x: 0, y: 0, z: 0, yaw: 0 }, { x: 2, y: 1, z: 4 })
      for (let t = 0; t < 7; t += dt) d.update(dt, flat)
      expect(d.settle, 'at ' + dt).toBe(1)
      expect(Math.hypot(d.at.x, d.at.z)).toBeLessThan(4)
    }
  })
  it('does not tremble once it lies down', () => {
    const r = stand('tech'),
      d = new Ragdoll(r, { x: 0, y: 0, z: 0, yaw: 0 }, { x: 0, y: 0, z: 3 })
    for (let i = 0; i < 360; i++) d.update(1 / 60, flat)
    const was = r.arms[1].low.quaternion.clone(),
      at = { ...d.at }
    for (let i = 0; i < 120; i++) d.update(1 / 60, flat)
    expect(r.arms[1].low.quaternion.angleTo(was)).toBeLessThan(1e-6)
    expect(d.at).toEqual(at)
  })
  it('lies on a slope, stops at walls and falls off a ledge', () => {
    const hill = stand('scout'),
      a = new Ragdoll(hill, { x: 0, y: 0, z: 0, yaw: 0 }, { x: 1, y: 0, z: 2 })
    for (let i = 0; i < 480; i++) a.update(1 / 60, { floor: (x) => x * 0.2 })
    expect(a.settle).toBe(1)
    expect(Math.abs(a.at.y - a.at.x * 0.2 - 0.15)).toBeLessThan(0.15)
    const b = new Ragdoll(stand('tech'), { x: 0, y: 0, z: 0, yaw: 0 }, { x: 0, y: 1, z: 9 })
    let far = 0
    for (let i = 0; i < 300; i++) {
      b.update(1 / 60, { floor: () => 0, hit: (_x, _y, z, r) => z + r > 1 })
      far = Math.max(far, b.at.z)
    }
    expect(far).toBeLessThan(1.05)
    const c = new Ragdoll(stand('tech'), { x: 0, y: 2, z: 0, yaw: 0 }, { x: 5, y: 0, z: 0 })
    for (let i = 0; i < 420; i++) c.update(1 / 60, { floor: (x) => (x > 0.4 ? 0 : 2) })
    expect(c.at.y).toBeLessThan(0.6)
    expect(c.settle).toBe(1)
  })
  it('can be dragged, shoved and moved, and hands the rig back smoothly', () => {
    const r = stand('tech'),
      d = new Ragdoll(r, { x: 0, y: 0, z: 0, yaw: 0 }, { x: 0, y: 0, z: 3 })
    for (let i = 0; i < 300; i++) d.update(1 / 60, flat)
    for (let i = 0; i < 240; i++) {
      d.drag(i * 0.03, 0.7, 2)
      d.update(1 / 60, flat)
      expect(d.settle).toBe(0)
    }
    expect(d.at.x).toBeGreaterThan(5)
    for (let i = 0; i < 360; i++) d.update(1 / 60, flat)
    expect(d.settle).toBe(1)
    d.nudge(0, 5, 0)
    d.update(1 / 60, flat)
    expect(d.settle).toBe(0)
    const x = d.at.x
    d.shift(1, 0, 0)
    d.update(0, flat)
    expect(d.at.x).toBeCloseTo(x + 1, 5)
    for (let i = 0; i < 360; i++) d.update(1 / 60, flat)
    d.stop()
    const head = () => {
      r.root.updateMatrixWorld(true)
      return r.head.getWorldPosition(new T.Vector3())
    }
    let last = head(),
      jump = 0
    for (let i = 0; i < 90; i++) {
      r.root.position.set(d.at.x, 0, d.at.z)
      r.root.rotation.y = 2
      animate(r, { ...still('tech'), yaw: 2, lock: Lock.down, vx: 0.6 }, 1 / 60, 9 + i / 60)
      const now = head()
      jump = Math.max(jump, now.distanceTo(last))
      last = now
    }
    expect(r.blend).toBeUndefined()
    expect(jump).toBeLessThan(0.12)
    expect(lowest(r).y).toBeGreaterThan(-0.12)
  })
  it('is cheap', () => {
    const all = Array.from(
      { length: 10 },
      () => new Ragdoll(stand('tech'), { x: 0, y: 0, z: 0, yaw: 0 }, { x: 1, y: 2, z: 4 }),
    )
    const from = performance.now()
    for (let i = 0; i < 60; i++) for (const d of all) d.update(1 / 60, flat)
    const each = (performance.now() - from) / 60
    if (process.env.SHOW) console.log('ten ragdolls', each.toFixed(2), 'ms a frame')
    expect(each).toBeLessThan(8)
  })
})
