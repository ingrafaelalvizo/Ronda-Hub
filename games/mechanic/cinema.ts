// The car rolls in, and later somebody turns the key. Every ending is one scripted drive with its own cameras.
import * as T from 'three'
import type { World } from '../common/stage'
import { clamp, rng } from '../common/net'
import type { Emit } from '../common/fx'
import { carBody, type Body } from './body'
import { corners, paints, slots, styles, type Style } from './data'
import { lightZ, roadEnd } from './garage'
import type { Ending, Verdict } from './inspect'
import { shape } from './models'
import { Person, lookOf } from './people'
import { slotQuat, type Rig } from './rig'
import { hoodAngle, mounted, partAt, type State } from './rules'
import { clayMaterial, solid } from './clay'
import type { View } from './sim'
import { motorMix } from './sound'

type Key = [t: number, v: number]
type V = T.Vector3
type Shot = {
  from: number
  at: (c: number, o: V) => void
  look: (c: number, o: V) => void
  fov?: number
  ease?: boolean
}
type Script = {
  drive: Key[] // seconds and metres down the street
  bang: number // moment of the big event
  hold?: number // brakes locked from here on
  shots: Shot[]
}
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  a1 = v(),
  a2 = v(),
  a3 = v(),
  q1 = new T.Quaternion(),
  q2 = new T.Quaternion(),
  side = v(),
  up = v(0, 1, 0),
  X = v(1, 0, 0)
// Monotone curve through the keys. Flat keys stay flat.
export function curve(k: Key[], t: number) {
  if (t <= k[0][0]) return k[0][1]
  const last = k[k.length - 1]
  if (t >= last[0]) return last[1]
  let i = 0
  while (k[i + 1][0] < t) i++
  const slope = (j: number) => {
    if (j <= 0 || j >= k.length - 1) return 0
    const a = (k[j][1] - k[j - 1][1]) / (k[j][0] - k[j - 1][0]),
      b = (k[j + 1][1] - k[j][1]) / (k[j + 1][0] - k[j][0])
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  }
  const [t0, v0] = k[i],
    [t1, v1] = k[i + 1],
    d = t1 - t0,
    f = (t - t0) / d
  return (
    (2 * f ** 3 - 3 * f * f + 1) * v0 +
    (f ** 3 - 2 * f * f + f) * d * slope(i) +
    (-2 * f ** 3 + 3 * f * f) * v1 +
    (f ** 3 - f * f) * d * slope(i + 1)
  )
}
const go: Key[] = [
  [0, 0],
  [2, 0],
  [3.6, 4],
  [5.2, 13],
]
const engineLoad = (e: Ending) => ({ purr: 0.35, smoke: 0.7, backfire: 0.8, drag: 1.1 })[e as 'purr'] ?? 0.55

export class Cinema {
  active = false
  verdict?: Verdict
  clock = 0
  card = false // show what went wrong
  private phase = ''
  private n = -1
  private script?: Script
  private done = new Set<string>()
  private driver?: Person
  private crowd: { p: Person; x: number; z: number; yaw: number; sad: number }[] = []
  private traffic: { root: T.Group; body: Body; mat: T.Material }[] = []
  private trail: T.InstancedMesh
  private drops = 0
  private roll = 0
  private z = 0
  private speed = 0
  private pitch = 0
  private pv = 0
  private flying: {
    o: T.Object3D
    vel: V
    spin: V
    g: number
    floor: number
    bounce: number
    note?: 'clank' | 'thud' | 'tap'
  }[] = []
  private burnt = false
  private rain = 0
  private squeal = 0
  private lastShot = -1
  private stage: { o: T.Object3D; p: V; q: T.Quaternion }[] = []
  constructor(
    readonly w: World,
    readonly rig: Rig,
  ) {
    this.trail = new T.InstancedMesh(
      new T.CircleGeometry(1, 18).rotateX(-Math.PI / 2),
      new T.MeshStandardMaterial({
        color: 0x0b0908,
        roughness: 0.05,
        metalness: 0.3,
        transparent: true,
        opacity: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
      140,
    )
    this.trail.count = 0
    this.trail.frustumCulled = false
    w.scene.add(this.trail)
    for (const b of rig.garage.boxes)
      this.stage.push({ o: b, p: b.position.clone(), q: b.quaternion.clone() })
  }
  private once(id: string, when: boolean, run: () => void) {
    if (!when || this.done.has(id)) return
    this.done.add(id)
    run()
  }
  update(view: View, s: State, dt: number, t: number) {
    const { w, rig } = this
    if (s.phase !== this.phase || s.n !== this.n) this.enter(view, s)
    this.clock += dt
    if (Math.abs(this.clock - s.t) > 0.35) this.clock = s.t
    else this.clock += (s.t - this.clock) * Math.min(1, dt * 2)
    this.squeal = Math.max(0, this.squeal - dt)
    w.audio.loop('squeal', 'skid', {
      gain: this.squeal * 0.37,
      freq: 390 + this.squeal * 510,
      tone: 0.67 + this.squeal * 0.39,
    })
    if (s.phase === 'intro') this.intro(s, dt, t)
    else if (s.phase === 'drive') this.drive(s, dt, t)
    else if (s.phase === 'report' || s.phase === 'end') this.after(dt, t)
    this.active =
      s.phase === 'drive' ||
      s.phase === 'report' ||
      s.phase === 'end' ||
      (s.phase === 'intro' && this.clock < 3.6)
    rig.frozen = s.phase === 'drive' || s.phase === 'report' || s.phase === 'end'
    if (this.driver) this.seat(dt, t)
    if (s.phase === 'work' && this.driver) this.clear()
    w.look.fade =
      s.phase === 'drive'
        ? Math.max(0, 1 - this.clock * 3)
        : s.phase === 'intro'
          ? Math.max(0, 1 - this.clock * 2)
          : 0
  }
  private enter(view: View, s: State) {
    const back = s.phase === 'report' && this.phase === 'drive'
    this.phase = s.phase
    this.n = s.n
    this.clock = s.t
    this.lastShot = -1
    if (back || (s.phase === 'end' && this.verdict)) return
    this.clear()
    this.verdict = undefined
    this.card = false
    if (s.phase === 'work') return
    const suit = paints[(s.car.seed + 2) % paints.length]
    this.driver = new Person(this.w.scene, lookOf(s.car.seed % 23, suit))
    if (s.phase === 'intro') return
    const done = view.done[view.done.length - 1]
    if (!done) return
    this.verdict = done.verdict
    this.script = this.write(done.verdict.fx, done.verdict.what)
    this.rig.car.position.set(0, s.lift, 0)
    this.rig.body.hood.rotation.x = -hoodAngle(s.hood)
    this.w.audio.play('tab')
    this.w.audio.music(null)
    // Extras along the street
    const r = rng(s.car.seed)
    const extra = (x: number, z: number, yaw: number, sad: number, i: number) => {
      const p = new Person(
        this.w.scene,
        lookOf(Math.floor(r() * 90) + i, paints[Math.floor(r() * paints.length)]),
      )
      this.crowd.push({ p, x, z, yaw, sad })
    }
    if (done.verdict.fx === 'purr')
      [
        [2.1, 84.6],
        [2.9, 83.6],
        [-5, 83],
      ].forEach(([x, z], i) => extra(x, z, x < 0 ? -Math.PI / 2 : Math.PI * 0.8, 0, i))
    if (done.verdict.fx === 'crash') extra(0, roadEnd + 9.8, 0, 1, 4)
    if (done.verdict.fx === 'stall') for (let i = 0; i < 2; i++) this.car(i, s.car.seed)
    if (done.verdict.fx === 'explode' || done.verdict.fx === 'wheel') extra(-5.2, 41, -Math.PI / 2, 1, 2)
  }
  private car(i: number, seed: number) {
    const style: Style = styles[(seed + i) % 3],
      body = carBody(style, paints[(seed + i * 3 + 1) % paints.length], 'BEEP ' + (i + 1)),
      root = new T.Group(),
      mat = clayMaterial()
    root.add(body.root)
    for (const c of corners) {
      const m = solid(root, shape('wheel'), mat)
      m.position.set(...slots['wheel' + c].p)
      slotQuat('wheel' + c, m.quaternion)
    }
    this.w.scene.add(root)
    this.traffic.push({ root, body, mat })
  }
  private clear() {
    this.driver?.remove()
    this.driver = undefined
    for (const c of this.crowd) c.p.remove()
    this.crowd = []
    for (const c of this.traffic) {
      c.root.removeFromParent()
      c.body.root.traverse((o) => {
        if (!(o instanceof T.Mesh)) return
        o.geometry.dispose()
        for (const m of [o.material].flat()) {
          m.map?.dispose()
          m.dispose()
        }
      })
      c.mat.dispose()
    }
    this.traffic = []
    this.flying = []
    this.done.clear()
    this.trail.count = this.drops = 0
    this.roll = this.z = this.speed = this.pitch = this.pv = this.rain = 0
    this.burnt = false
    this.rig.mats.used.userData.grime.value = 0.22
    for (const o of this.stage) {
      o.o.position.copy(o.p)
      o.o.quaternion.copy(o.q)
    }
    this.w.audio.loop('motor', 'shopMotor', { gain: 0 })
    this.w.audio.loop('scrape', 'skid', { gain: 0 })
    this.w.audio.loop('blaze', 'fire', { gain: 0 })
  }

  // ---- Shared bits ----
  private view(at: V, look: V, fov: number, dt: number, cut: boolean) {
    const { camera } = this.w
    if (cut) camera.position.copy(at)
    else camera.position.lerp(at, 1 - Math.exp(-dt * 12))
    a3.copy(look)
    camera.up.set(0, 1, 0)
    camera.lookAt(a3)
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    this.w.focus = look.clone().setY(0)
    this.w.shadowRadius = 13
  }
  // Move the car, roll the wheels and let the body nod.
  private move(s: State, z: number, dt: number, locked = false) {
    const { rig } = this,
      speed = dt > 0 ? (z - this.z) / dt : 0,
      push = clamp((speed - this.speed) / Math.max(dt, 0.004), -30, 30)
    if (!locked) this.roll += (z - this.z) / 0.33
    this.z = z
    this.speed += (speed - this.speed) * Math.min(1, dt * 14)
    this.pv += (-this.pitch * 130 - this.pv * 11 - push * 0.09) * dt
    this.pitch = clamp(this.pitch + this.pv * dt, -0.09, 0.09)
    rig.car.position.z = z
    const turnQ = q1.setFromAxisAngle(X, this.roll)
    for (const c of corners)
      for (const k of ['wheel', 'disc']) {
        const id = partAt(s, k + c),
          m = id && rig.pieces.get(id)?.mesh
        if (m && m.parent === rig.car)
          m.quaternion.copy(slotQuat(k + c, new T.Quaternion())).premultiply(turnQ)
      }
  }
  private seat(dt: number, t: number) {
    const { rig, driver } = this
    if (!driver || !rig.body || this.done.has('out')) return
    rig.car.updateMatrixWorld(true)
    const p = a1.copy(rig.body.door).applyMatrix4(rig.car.matrixWorld)
    driver.root.position.set(p.x, p.y - 0.62, p.z)
    driver.root.rotation.set(0, Math.PI + rig.car.rotation.y, 0)
    const wheel = rig.body.wheelYaw.getWorldPosition(a2)
    driver.update(dt, t, {
      sit: true,
      right: v(wheel.x - 0.13, wheel.y + 0.05, wheel.z - 0.02),
      left: v(wheel.x + 0.13, wheel.y + 0.05, wheel.z - 0.02),
      cheer: this.verdict?.fx === 'purr' && this.clock > 11 ? 0.5 : 0,
      sad: this.verdict && this.verdict.fx !== 'purr' && this.clock > (this.script?.bang ?? 99) ? 1 : 0,
      mouth: this.verdict && this.verdict.fx !== 'purr' && this.clock > (this.script?.bang ?? 99) ? 0.9 : 0,
    })
  }
  private climbOut(x: number, z: number, soot = false) {
    const { driver } = this
    this.once('out', true, () => {
      driver?.root.position.set(x, 0, z)
      if (soot) driver?.soot()
    })
  }
  private stand(dt: number, t: number, yaw: number, act: { sad?: number; cheer?: number; mouth?: number }) {
    if (!this.driver || !this.done.has('out')) return
    this.driver.root.rotation.y = yaw
    this.driver.update(dt, t, act)
  }
  private burst(name: Parameters<World['fx']['burst']>[0], p: V, o: Partial<Emit> = {}) {
    this.w.fx.burst(name, p.x, p.y, p.z, o)
  }
  private honk(rate: number, gain = 1) {
    this.w.audio.play('shopHorn', { rate, gain })
  }
  private zap() {
    this.w.audio.play('relay', { gain: 1.4, rate: 0.8 + Math.random() * 0.8 })
    this.w.audio.play('thunder', { gain: 0.25, rate: 2.6, gap: 0.2 })
  }
  private spot(x: number, y: number, z: number) {
    return v(x, y, z).applyMatrix4(this.rig.car.matrixWorld)
  }
  private throwOff(
    o: T.Object3D | undefined,
    vel: V,
    spin: V,
    floor: number,
    bounce = 0.4,
    note?: 'clank' | 'thud' | 'tap',
    g = 9.8,
  ) {
    if (!o) return
    this.w.scene.attach(o)
    this.flying.push({ o, vel, spin, g, floor, bounce, note })
  }
  private fly(dt: number) {
    for (const f of this.flying) {
      f.vel.y -= f.g * dt
      f.o.position.addScaledVector(f.vel, dt)
      const w = f.spin.length()
      if (w > 0.01) f.o.quaternion.premultiply(q1.setFromAxisAngle(a1.copy(f.spin).divideScalar(w), w * dt))
      if (f.o.position.y < f.floor && f.vel.y < 0) {
        f.o.position.y = f.floor
        if (f.note && f.vel.y < -1)
          this.w.sfx(f.note === 'clank' ? 'shopSteel' : f.note, f.o.position, {
            gain: Math.min(1.4, -f.vel.y * 0.2),
            range: 40,
          })
        f.vel.y *= -f.bounce
        f.vel.x *= 0.82
        f.vel.z *= 0.82
        f.spin.multiplyScalar(0.7)
        if (Math.abs(f.vel.y) < 0.5) f.vel.y = 0
      }
      if (f.note === 'clank' && f.vel.y <= 0 && f.o.position.y <= f.floor + 0.02) {
        // Tip over onto the nearest side instead of balancing on a corner.
        let best = 0
        for (const axis of [a1.set(1, 0, 0), a2.set(0, 1, 0), a3.set(0, 0, 1)]) {
          axis.applyQuaternion(f.o.quaternion)
          if (Math.abs(axis.y) <= best) continue
          best = Math.abs(axis.y)
          side.copy(axis).multiplyScalar(Math.sign(axis.y))
        }
        q1.setFromUnitVectors(side, up)
        f.o.quaternion.premultiply(q2.identity().slerp(q1, 1 - Math.exp(-dt * 6)))
        f.spin.multiplyScalar(Math.exp(-dt * 5))
      }
    }
  }
  private slot(s: State, key: string) {
    const id = partAt(s, key)
    this.rig.gone.add(key)
    return id ? this.rig.pieces.get(id)?.mesh : undefined
  }

  // ---- Rolling in ----
  private intro(s: State, dt: number, t: number) {
    const c = this.clock,
      z = curve(
        [
          [0, 17],
          [0.4, 16.4],
          [2.9, 0.12],
          [3.3, 0],
          [9, 0],
        ],
        c,
      )
    this.move(s, z, dt)
    const rough = s.jobs.includes('engine') || s.jobs.includes('plugs')
    this.w.audio.loop(
      'motor',
      'shopMotor',
      motorMix(46 + Math.abs(this.speed) * 4, c < 3.4 ? 0.36 : 0, c, rough),
    )
    this.rig.body.lamps.tail.emissiveIntensity = c > 1.8 && c < 4 ? 3 : 0.3
    this.rig.car.rotation.x = this.pitch
    if (rough && c < 3.4 && Math.random() < dt * 14)
      this.burst('smoke', this.spot(-0.4, 0.3, -2.1), { n: 1, size: 0.4 })
    this.once('halt', c > 3.1, () => {
      this.squeal = 0.7
      this.burst('dust', v(0, 0.1, -1), { n: 10 })
    })
    this.once('shut', c > 3.5, () => {
      this.w.audio.play('shopStall', { gain: 0.65 })
      this.climbOut(1.35, 1)
    })
    const { driver } = this
    if (driver && this.done.has('out')) {
      // The customer walks out through the door while the job starts.
      const k = Math.max(0, c - 3.6)
      driver.root.position.set(1.35 + Math.min(1, k) * 0.7, 0, 1 + k * 3)
      driver.root.rotation.y = Math.PI
      driver.update(dt, t, { speed: 3 })
    }
    if (c < 3.6) {
      const k = clamp(c / 3.6, 0, 1)
      this.view(
        v(-3.4 + k * 0.7, 1.35 + k * 0.4, -3.3),
        v(0, 0.75, Math.min(z, 7) * 0.8 + 0.2),
        58,
        dt,
        this.lastShot !== 0,
      )
      this.lastShot = 0
    }
  }

  // ---- The drive ----
  private write(fx: Ending, what: string): Script {
    const car = this.rig.car.position,
      r = this.rig
    const shot = (
      from: number,
      x: number,
      y: number,
      z: number,
      lx: number,
      ly: number,
      lz: number,
      fov = 46,
      drift = 0,
    ): Shot => ({
      from,
      fov,
      at: (c, o) => o.set(x + (c - from) * drift, y, z),
      look: (_, o) => o.set(lx, ly, lz),
    })
    // Camera that rides along with the car.
    const ride = (
      from: number,
      x: number,
      y: number,
      z: number,
      lx = 0,
      ly = 0.6,
      lz = 0,
      fov = 48,
      dx = 0,
      dz = 0,
    ): Shot => ({
      from,
      fov,
      at: (c, o) => o.set(x + (c - from) * dx, y, car.z + z + (c - from) * dz),
      look: (_, o) => o.set(lx, ly + car.y * 0.7, car.z + lz),
    })
    // Camera on a tripod that pans after the car.
    const pan = (from: number, x: number, y: number, z: number, fov = 42): Shot => ({
      from,
      fov,
      at: (_, o) => o.set(x, y, z),
      look: (_c, o) => o.set(0, 0.65 + car.y * 0.6, car.z),
    })
    const start = ride(0, 1.75, 0.95, 3.5, 0, 0.75, 0.6, 46, -0.35, -0.2),
      door = pan(2.1, -2.35, 0.7, 10.2, 46)
    switch (fx) {
      case 'electric':
        return {
          drive: [[0, 0]],
          bang: 2.2,
          shots: [
            start,
            ride(2, -1.9, 1.75, 2.9, 0, 1, 0.9, 44, 0.12),
            ride(5.2, 3.3, 1.5, -0.4, 0, 0.95, 0.4, 50, 0, 0.12),
            ride(8.4, 0.9, 1.35, 4.3, 0, 1.1, 0.5, 52),
          ],
        }
      case 'dead':
        return {
          drive: [[0, 0]],
          bang: 2.6,
          shots: [
            start,
            ride(2.2, 1.95, 1.35, 1.15, 0.36, 1.1, -0.25, 40, -0.05),
            ride(5.4, 0, 1.05, 4.6, 0, 0.8, 0, 42, 0.14),
            ride(9, 2.7, 1.7, 2.4, 0.2, 0.8, 0.2, 48),
          ],
        }
      case 'ramp':
        return {
          drive: [
            [0, 0],
            [2, 0],
            [3, 0.7],
            [4.1, 3.4],
            [5, 4.9],
            [5.6, 5.2],
          ],
          bang: 3.4,
          hold: 4.4,
          shots: [
            start,
            {
              ...shot(1.9, -4.4, 0.9, 4.9, 0, 1.2, 1.4, 58),
              look: (_, o) => o.set(0, 0.7 + car.y * 0.6, 1 + car.z * 0.7),
            },
            pan(6.4, 3.6, 1.2, 9.6, 46),
          ],
        }
      case 'drop':
        return {
          drive: [
            [0, 0],
            [2, 0],
            [3.6, 4],
            [5.2, 11],
            [6.6, 16.5],
            [8, 19],
          ],
          bang: 4.3,
          shots: [
            start,
            { ...shot(2.1, -2.4, 0.42, 13.2, 0, 0.5, 6, 46), look: (_, o) => o.set(0, 0.5, car.z + 0.6) },
            { ...shot(6.4, 2.9, 1, 4.4, 0, 0.4, 12, 48), look: (_, o) => o.set(0, 0.45, 11.4) },
            {
              ...shot(9.4, -3.4, 0.9, 6.6, 0.4, 0.55, 13, 48, 0.1),
              look: (_, o) => o.copy(this.flying[0]?.o.position ?? car).lerp(side.set(0.6, 0.6, 15.6), 0.5),
            },
          ],
        }
      case 'explode':
        return {
          drive: [...go, [7.4, 30], [8.4, 36], [9.2, 38.6], [9.7, 39]],
          bang: 8.5,
          hold: 8.6,
          shots: [
            start,
            door,
            ride(5, 3, 0.65, 3.4, 0, 0.6, 0.6, 46, 0, -0.5),
            {
              ...shot(7.7, -5.6, 1.25, 46.5, 0, 1, 38.6, 46),
              look: (_, o) => o.set(0, 0.9 + car.y * 0.7, car.z),
            },
            shot(12.2, 2.9, 1.3, 43.2, 0.4, 0.85, 39.6, 44, -0.12),
          ],
        }
      case 'seize':
        return {
          drive: [...go, [7.5, 30], [9, 43], [9.9, 47.6], [10.4, 48.3]],
          bang: 9,
          hold: 9,
          shots: [
            start,
            door,
            ride(4.9, 1.5, 0.36, -4.6, 0, 0.35, -1.2, 46, -0.1),
            { ...shot(8.2, 4.1, 0.85, 52, 0, 0.6, 46, 44), look: (_, o) => o.set(0, 0.6, car.z + 0.6) },
            { ...shot(11.4, -3.4, 5.4, 53.4, 0, 0.3, 40, 46, 0.15) },
          ],
        }
      case 'wheel': {
        const left = what[1] !== 'R',
          x = left ? 3.6 : -3.6
        return {
          drive: [...go, [7, 25], [8.4, 35], [10, 41], [11, 42.2]],
          bang: 7,
          shots: [
            start,
            door,
            ride(
              4.9,
              x * 0.82,
              0.55,
              what[0] === 'F' ? 3 : 0.6,
              left ? 0.8 : -0.8,
              0.4,
              what[0] === 'F' ? 1.3 : -1.3,
              40,
            ),
            pan(8.3, x * 1.1, 1.05, 48, 48),
            shot(11.4, x * 0.9, 1.1, 46.8, 0, 0.5, 42, 44, -0.1),
          ],
        }
      }
      case 'stall':
        return {
          drive: [...go, [7, 26], [9.4, 45], [10.6, 50], [11.2, 50.4]],
          bang: 11.6,
          shots: [
            start,
            door,
            ride(5, -3.2, 0.9, 1.8, 0, 0.65, 0.2, 46, 0, 0.4),
            {
              ...shot(8.4, 2.7, 2, 57.6, 0, 1.2, 50, 50),
              look: (_, o) => o.set(-0.2, 1.05, Math.max(42, car.z)),
            },
            shot(12.6, -3.9, 1.9, 52.6, -0.3, 0.75, 49.6, 52, 0.1),
          ],
        }
      case 'steam':
        return {
          drive: [...go, [7.2, 27], [8.8, 37], [10, 40.4], [10.8, 40.8]],
          bang: 7.6,
          shots: [
            start,
            door,
            ride(5, 2.5, 1.5, 4, 0, 0.8, 0.8, 46, -0.3, -0.2),
            { ...shot(8.6, -4.3, 1.1, 45.6, 0, 1.6, 40.6, 52), look: (_, o) => o.set(0, 1.55, car.z + 0.4) },
            shot(12.2, 3.6, 1.5, 44.6, 0.3, 1.2, 40.6, 48, -0.1),
          ],
        }
      case 'crash':
        return {
          drive: [...go, [7, 29], [9, 56], [11, 90], [11.95, 110.4], [12.3, 111.4], [12.7, 111.6]],
          bang: 11.9,
          shots: [
            start,
            door,
            ride(5, 1.8, 1.5, 3.6, 0.2, 0.95, 0, 46, -0.1, -0.1),
            pan(8, -6.3, 1.4, lightZ + 5.5, 46),
            {
              ...shot(10.3, 5.2, 1.7, 107.4, 0, 1, 112, 54),
              look: (_, o) => o.set(0, 0.95, Math.min(112, car.z + 3)),
            },
            shot(13.6, -3.4, 1.45, 106.4, 0.2, 0.9, 112, 46, 0.12),
          ],
        }
      case 'backfire':
        return {
          drive: [
            ...go,
            [6, 19],
            [6.6, 21],
            [7.6, 30],
            [8.2, 32],
            [9.4, 45],
            [10, 47],
            [11.5, 62],
            [14, 86],
            [16, 98],
          ],
          bang: 4.6,
          shots: [
            start,
            door,
            ride(4.4, 2, 0.75, -4.7, 0, 0.6, -1, 46, -0.12),
            pan(8.6, 4.5, 1.1, 52, 44),
            ride(11.6, -1.5, 0.6, -4.3, 0, 0.6, -1, 48, 0.1),
          ],
        }
      case 'launch':
        return {
          drive: [...go, [6.6, 24], [8, 31], [9.6, 35], [10.4, 35.6]],
          bang: 6.4,
          shots: [
            start,
            door,
            ride(5, 1.9, 1.75, 3.3, 0, 0.95, 1, 46, -0.1),
            {
              from: 6.6,
              fov: 50,
              at: (_, o) => o.set(4.4, 0.6, 37),
              look: (_, o) =>
                o.copy(r.pieces.get(what)?.mesh.position ?? car).lerp(side.set(0, 0.8, car.z), 0.35),
            },
            shot(10.2, -2.2, 1.7, 39.6, 0, 0.9, 36, 42, 0.12),
          ],
        }
      case 'drag':
        return {
          drive: [...go, [8, 30], [11, 52], [14, 74], [16, 84]],
          bang: 4,
          shots: [
            start,
            door,
            ride(4.8, 1.55, 0.35, -4.3, 0, 0.3, -1.2, 44, -0.1),
            pan(8.4, -4.8, 0.8, 47, 40),
            ride(11.8, -2.1, 0.5, -3.9, 0, 0.35, -1.3, 44, 0.12),
          ],
        }
      case 'smoke':
        return {
          drive: [...go, [8, 26], [11, 42], [14, 58], [16, 66]],
          bang: 3,
          shots: [
            start,
            door,
            ride(5, 1.4, 1.2, 5, 0, 0.75, 0, 44),
            shot(8.4, 4.4, 5.6, 57, 0, 0.6, 30, 48, -0.14),
            ride(12, 3, 1.05, 3.6, 0, 0.7, 0, 46, -0.2),
          ],
        }
      default:
        return {
          drive: [...go, [7, 27], [9, 47], [11, 68], [12.8, 83], [13.8, 86.4], [14.4, 86.8]],
          bang: 13,
          shots: [
            start,
            door,
            ride(4.8, 2.9, 0.6, 3.6, 0, 0.62, 0.2, 40, 0, -0.9),
            ride(7.4, -1.6, 0.42, -3.4, -0.4, 0.5, 1.5, 50, -0.1, 0.4),
            pan(9.7, 4.6, 0.9, 74, 34),
            { ...shot(12, -2.9, 1.5, 91.4, 0, 0.95, 87, 48, 0.12) },
          ],
        }
    }
  }
  private drive(s: State, dt: number, t: number) {
    const { script, verdict, w, rig } = this
    if (!script || !verdict) return
    // Synchronize the tracking cameras and driver with the faster motor.
    const sport = verdict.fx === 'purr' && !!s.mods.motor && s.mods.motor === mounted(s)
    const c = sport && this.clock > 2 ? Math.min(15.8, 2 + (this.clock - 2) * 1.65) : this.clock,
      { fx } = verdict,
      { car, body } = rig,
      after = c - script.bang,
      runs = fx !== 'dead' && fx !== 'electric',
      z = curve(script.drive, c),
      locked = script.hold !== undefined && c > script.hold && fx !== 'crash'
    // Lamps, ignition and idle shake
    this.once('crank', c > 0.35, () => w.audio.play('shopStarter', { rate: 0.93 }))
    this.once('crank2', c > 0.65, () => w.audio.play('shopStarter', { rate: runs ? 1.08 : 0.79 }))
    this.once('fire', c > 1, () => {
      w.audio.play(runs ? 'shopIgnition' : 'shopStall', { gain: 0.84 })
      if (runs)
        this.burst('smoke', this.spot(-0.45, 0.32, -2.2), {
          n: 8,
          size: 0.3,
          color: [0xd9dde2, 0xb9bec6],
          to: 0xffffff,
        })
    })
    const on = c > 0.9 && (runs || fx === 'electric')
    body.lamps.head.emissiveIntensity = on ? 3 : c > 0.9 && c < 1.5 ? 1.2 : 0.12
    body.lamps.dash.emissiveIntensity = c > 0.4 ? 1.4 : 0
    const slowing = this.speed < 6 && c > 6
    body.lamps.tail.emissiveIntensity = slowing || (fx === 'crash' && c > 6) ? 3.4 : on ? 0.8 : 0.18
    this.move(s, z, dt, locked)
    const alive = on && runs && !this.done.has('stop'),
      shake = alive ? Math.sin(t * 61) * 0.0022 * (1 + engineLoad(fx)) : 0
    if (fx !== 'ramp' && fx !== 'explode') {
      car.position.y = Math.max(0, s.lift * (1 - Math.min(1, c / 0.8))) + Math.abs(shake)
      car.rotation.set(this.pitch, 0, shake * 2)
    }
    const rpm = 44 + Math.abs(this.speed) * 5.2 + (c < 2 ? Math.max(0, 1.4 - c) * 30 : 0)
    const rough = fx === 'backfire' || fx === 'seize' || fx === 'stall'
    w.audio.loop('motor', 'shopMotor', motorMix(rpm, alive ? 0.4 + engineLoad(fx) * 0.2 : 0, c, rough))
    car.updateMatrixWorld(true)
    this.act(fx, verdict, s, c, after, dt, t)
    this.fly(dt)
    for (const p of this.crowd) {
      p.p.root.position.set(p.x, 0, p.z)
      p.p.root.rotation.y = p.yaw
      const near = c > script.bang - 0.6
      p.p.update(
        dt,
        t + p.x,
        p.sad
          ? { sad: near ? 0.6 : 0, mouth: near ? 1 : 0, cheer: near && after < 1.4 ? 0.8 : 0 }
          : { cheer: c > 8.5 ? 1 : 0, mouth: c > 8.5 ? 0.7 : 0 },
      )
    }
    this.card = after > 1.6
    // Camera
    let i = 0
    while (i < script.shots.length - 1 && c >= script.shots[i + 1].from) i++
    const { at, look, fov } = script.shots[i]
    at(c, a1)
    look(c, a2)
    this.view(a1.clone(), a2.clone(), fov ?? 46, dt, i !== this.lastShot || this.speed > 1)
    this.lastShot = i
  }
  private act(fx: Ending, d: Verdict, s: State, c: number, after: number, dt: number, t: number) {
    const { w, rig, script } = this,
      { car, body } = rig,
      chance = (n: number) => Math.random() < dt * n,
      nose = this.spot(0, 1, 1.4)
    const stop = (when: number) =>
      this.once('stop', after > when, () => w.audio.play('shopStall', { gain: 0.95 }))
    const popHood = (to: number, speed = 7) =>
      (body.hood.rotation.x += (-to - body.hood.rotation.x) * (1 - Math.exp(-dt * speed)))
    if (fx === 'purr') {
      if (c > 3 && c < 11.8 && (s.mods.exhaust || s.mods.motor) && chance(25)) {
        for (const x of [-0.48, 0.48])
          this.burst('fire', this.spot(x, 0.26, -2.26), {
            n: 3,
            dir: [0, 0.06, -1],
            speed: 6,
            spread: 0.08,
            size: 0.28,
            life: 0.24,
            color: [0x14cfff, 0xf8d945],
          })
      }
      if (c > 2 && chance(10))
        this.burst('smoke', this.spot(-0.45, 0.3, -2.25), {
          n: 1,
          size: 0.12,
          alpha: 0.2,
          color: 0xe8edf2,
          to: 0xffffff,
        })
      this.once('joy', after > 0.8, () => {
        w.audio.play('cheer')
        w.audio.play('star')
        for (const x of [-3.6, 3.6]) this.burst('confetti', v(x, 1.2, 88), { n: 70, dir: [-x * 0.12, 1, 0] })
      })
      this.once('honk', after > 1.5, () => this.honk(1))
      this.once('honk2', after > 1.8, () => this.honk(1))
    } else if (fx === 'explode') {
      if (c > 3 && after < 0) {
        this.leak(-0.05, 0.8, 0x7a5a2a, dt, 5)
        if (chance(12)) this.burst('sparks', this.spot(0, 0.25, 0.9), { n: 4, speed: 2.5 })
        if (c > 6.2 && chance(26))
          this.burst('smoke', nose, { n: 1, size: 0.45, color: [0x2c2f33], to: 0x6a6f76 })
      }
      this.once('boom', after > 0, () => {
        const p = this.spot(0, 0.9, 0.9)
        w.audio.play('explosion', { gain: 1.6 })
        w.audio.play('blast')
        w.audio.play('glass')
        w.shake(1)
        this.burst('flash', p, { size: 7 })
        this.burst('shock', p, { size: 1.6 })
        this.burst('fire', p, { n: 90, size: 1.7, speed: 9, spread: 0.9, life: 0.9 })
        this.burst('smoke', p, {
          n: 40,
          size: 1.7,
          speed: 5,
          spread: 0.9,
          life: 3.4,
          color: [0x1b1c1f, 0x2d2f33],
          to: 0x55595f,
        })
        this.burst('sparks', p, { n: 90, speed: 15 })
        this.throwOff(body.hood, v(0.7, 13, 1.6), v(5, 0.4, 1.6), 0.05, 0.35, 'clank')
        for (const k of corners)
          this.throwOff(
            this.slot(s, 'wheel' + k),
            v(k[1] === 'L' ? 4 : -4, 5.5 + Math.random() * 2, k[0] === 'F' ? 2.5 : -2.5),
            v(2, 3, 8),
            0.12,
            0.5,
            'thud',
          )
        for (const g of body.glass) g.visible = false
        body.paint.color.setHex(0x1d1c1c)
        body.paint.roughness = 1
        body.paint.clearcoat = 0
        rig.mats.used.userData.grime.value = 1
        this.burnt = true
        this.done.add('stop')
        this.climbOut(2, 40.3, true)
      })
      if (after > 0) {
        const air = Math.max(0, 5.2 * after - 7.4 * after * after),
          bump = after > 0.7 && after < 1.1 ? Math.max(0, 1.1 * (after - 0.7) - 4 * (after - 0.7) ** 2) : 0
        car.position.y = air + bump - 0.21 * Math.min(1, after * 1.4)
        car.rotation.set(Math.min(1, air) * -0.22, 0, Math.min(1, air) * 0.16)
        this.once('fall', after > 0.71, () => {
          w.audio.play('crash')
          w.shake(0.7)
          this.burst('dust', v(0, 0.1, this.z), { n: 26, size: 1, speed: 4 })
        })
        if (chance(34))
          this.burst('fire', this.spot(Math.random() * 1.2 - 0.6, 0.85, 1.2 + Math.random() * 0.7), {
            n: 2,
            size: 0.65,
          })
        if (chance(15))
          this.burst('smoke', this.spot(0, 1.4, 1.2), {
            n: 1,
            size: 1.2,
            life: 3,
            color: [0x1f2023],
            to: 0x55595f,
          })
        w.audio.loop('blaze', 'fire', { gain: 0.5 })
        if (after > 2 && chance(3))
          this.burst('smoke', a1.copy(this.driver!.root.position).setY(1.45).clone(), { n: 2, size: 0.12 })
        this.stand(dt, t, Math.PI * 0.75, { sad: 0.6, mouth: after > 3 && Math.sin(t * 5) > 0.6 ? 1 : 0 })
      }
    } else if (fx === 'drop') {
      const e = mounted(s),
        eng = e ? rig.engines[e] : undefined
      if (c > 2.2 && after < 0 && chance(9)) w.audio.play('shopImpact', { gain: 0.5, rate: 0.8 })
      if (eng && after < 0) eng.root.position.y = 0.55 - clamp((c - 2.6) / 1.7, 0, 1) * 0.12
      this.once('fall', after > 0, () => {
        w.audio.play('crash')
        w.audio.play('thud', { gain: 1.6 })
        w.shake(0.6)
        this.burst('sparks', this.spot(0, 0.1, 1.2), { n: 50, speed: 8 })
        this.throwOff(eng?.root, v(0.15, 0.4, 4.4), v(1.5, 0.3, 0.7), 0.25, 0.3, 'clank')
        rig.gone.add('engine')
        for (let i = 0; i < 4; i++) rig.gone.add('engine')
        this.done.add('stop')
      })
      if (after > 0) {
        car.position.y = Math.max(0, Math.sin(Math.min(1, after * 1.6) * Math.PI) * 0.22)
        car.rotation.x = -0.035 + Math.sin(Math.min(1, after * 1.6) * Math.PI) * 0.09
        const f = this.flying[0]
        if (f && f.vel.lengthSq() > 0.6 && chance(30))
          this.burst('sparks', f.o.position.clone().setY(0.05), { n: 5, speed: 3 })
        if (f && chance(4)) this.burst('smoke', f.o.position.clone().setY(0.6), { n: 1, size: 0.3 })
      }
      if (after > 4.9) this.climbOut(1.15, 15.6)
      this.stand(dt, t, -0.25, { sad: 1, mouth: 0.3 })
    } else if (fx === 'seize') {
      if (c > 2.2 && after < 0) this.leak(0, 1.1, 0x0b0908, dt, 16)
      if (c > 6 && after < 3 && chance(20)) this.burst('smoke', nose, { n: 1, size: 0.4, color: [0x3a3d42] })
      this.once('lock', after > 0, () => {
        w.audio.play('shopSteel', { rate: 0.5, gain: 1.5 })
        this.squeal = 0.7
        w.audio.play('crash', { gain: 0.6 })
        this.burst('sparks', this.spot(0, 0.2, 1.2), { n: 60 })
        w.shake(0.5)
        this.done.add('stop')
      })
      if (after > 0 && after < 1.3 && chance(60))
        for (const x of [-0.8, 0.8])
          this.burst('smoke', this.spot(x, 0.08, 1.2), { n: 1, size: 0.5, color: 0xdfe3e8, to: 0xffffff })
      if (after > 0.8) {
        popHood(0.14)
        if (chance(14)) this.burst('smoke', nose, { n: 1, size: 0.6, color: [0x24262a] })
        this.pool(0, 1.1, Math.min(1.5, after * 0.3))
      }
    } else if (fx === 'wheel') {
      const key = 'wheel' + (d.what || 'FL'),
        side = d.what[1] === 'R' ? -1 : 1,
        front = d.what[0] !== 'R',
        id = partAt(s, key),
        m = id ? rig.pieces.get(id)?.mesh : undefined
      if (m && after < 0 && c > 3) {
        const k = clamp((c - 3) / 4, 0, 1)
        m.quaternion.premultiply(q1.setFromAxisAngle(a1.set(0, 0, 1), Math.sin(t * 24) * 0.12 * k))
        if (chance(8 * k)) w.audio.play('shopSocket', { gain: 0.48 * k, rate: 1.4 })
        if (s.parts[id!].bad && chance(12))
          this.burst('dust', this.spot(side * 0.8, 0.05, front ? 1.3 : -1.3), { n: 2 })
      }
      this.once('off', after > 0, () => {
        w.audio.play('shopSteel', { gain: 1.2 })
        w.audio.play('shopShear', { rate: 0.81 })
        w.shake(0.45)
        rig.gone.add(key)
        if (m) this.throwOff(m, v(side * 0.55, 2.4, 9.5), v(28, 0, 0), 0.33, 0.62, 'thud', 8)
      })
      if (after > 0) {
        const sag = Math.min(1, after * 5)
        car.rotation.set(
          (front ? 0.052 : -0.052) * sag,
          side * 0.05 * Math.min(1, after),
          -side * 0.085 * sag,
        )
        car.position.y = -0.04 * sag
        const f = this.flying[0]
        // It keeps rolling, wobbles and falls over like a coin.
        if (f) {
          const left = clamp(1 - (after - 0.4) / 5.4, 0, 1)
          f.vel.x = side * 0.3 * left
          f.vel.z = 11 * left * left + 0.01
          const lie = clamp((after - 4.6) / 1.1, 0, 1)
          f.spin.set(f.vel.z / 0.33, 0, 0)
          f.floor = 0.33 - lie * 0.21
          if (lie) {
            f.spin.set(0, (1 - lie) * 9, 0)
            f.o.quaternion.slerp(q1.setFromAxisAngle(a1.set(0, 0, 1), Math.PI / 2), 1 - Math.exp(-dt * 5))
          }
        }
        if (this.speed > 0.6) {
          if (chance(60))
            this.burst('sparks', this.spot(side * 0.8, 0.05, front ? 1.3 : -1.3), {
              n: 9,
              dir: [0, 0.5, -1],
              speed: 7,
            })
          w.audio.loop('scrape', 'skid', { gain: 0.45, freq: 500 })
        } else w.audio.loop('scrape', 'skid', { gain: 0 })
        stop(3.6)
      }
    } else if (fx === 'stall') {
      rig.garage.signal(c > 11)
      this.traffic.forEach((q, i) => {
        q.root.position.set(
          0,
          Math.abs(Math.sin(t * 50 + i)) * 0.002,
          curve(script!.drive, c - 0.35 - i * 0.3) - 6.2 * (i + 1) - Math.max(0, 7 - c) * 6,
        )
        q.body.lamps.head.emissiveIntensity = after > 1.4 && Math.sin(t * 16 + i * 2) > 0 ? 5 : 2
      })
      if (after > -0.8 && after < 0) car.position.z += Math.sin(t * 40) * 0.02
      this.once('cough', after > -0.7, () => w.audio.play('bump', { rate: 0.6 }))
      this.once('stop', after > 0, () => {
        w.audio.play('shopStall', { gain: 1.2, rate: 0.8 })
        this.burst('smoke', this.spot(-0.45, 0.3, -2.2), { n: 14, size: 0.4 })
      })
      if (after > 0) body.lamps.head.emissiveIntensity = 0.3 + Math.random() * 0.3
      for (let i = 0; i < 7; i++)
        this.once('horn' + i, after > 1.1 + i * 0.5, () => this.honk(0.85 + (i % 3) * 0.16, 0.9))
    } else if (fx === 'steam') {
      if (c > 4 && after < 0 && chance(20)) this.burst('steam', nose, { n: 1, size: 0.3, alpha: 0.35 })
      this.once('burst', after > 0, () => {
        w.audio.play('steam', { gain: 1.6 })
        w.audio.play('blast', { gain: 0.5, rate: 1.4 })
        w.shake(0.5)
        this.burst('splash', this.spot(0, 1, 1.75), {
          n: 60,
          color: [0x5fe07a, 0xb6f5c0],
          size: 0.09,
          speed: 7,
        })
      })
      if (after > 0) {
        popHood(0.95, 9)
        const p = this.spot(0, 0.95, 1.75),
          k = after < 5 ? 1 : 0.5
        if (chance(80 * k))
          this.burst('steam', p, {
            n: 2,
            size: 0.5,
            speed: 8 * k,
            spread: 0.1,
            life: 1.7,
            grow: 5,
            alpha: 0.6,
          })
        if (after < 4 && chance(50))
          this.burst('splash', p, { n: 3, color: [0x5fe07a, 0xb6f5c0], size: 0.05, speed: 6.5, spread: 0.14 })
        if (chance(3)) w.audio.play('steam', { gain: 0.7 })
        stop(2.6)
      }
      if (after > 4.5) this.climbOut(1.45, 41.6)
      this.stand(dt, t, 0.4, { sad: 1, mouth: 0.2 })
    } else if (fx === 'crash') {
      if (c > 6) this.once('honk', true, () => this.honk(1, 1.3))
      this.once('honk2', c > 8.4, () => this.honk(0.9, 1.4))
      this.once('honk3', c > 10.4, () => this.honk(0.8, 1.5))
      rig.garage.signal(false)
      if (c > 6 && after < 0 && chance(20))
        this.burst('sparks', this.spot(d.what[1] === 'R' ? -0.8 : 0.8, 0.25, 1.3), { n: 4, speed: 4 })
      this.once('smash', after > 0, () => {
        w.audio.play('crash', { gain: 1.6 })
        w.audio.play('glass')
        w.audio.play('splash')
        w.shake(1)
        this.burst('splash', v(0, 1, roadEnd + 8.6), {
          n: 90,
          color: [0xe8453a, 0x5bbf53, 0xf0a51e],
          size: 0.16,
          speed: 8,
        })
        this.burst('dust', v(0, 0.5, roadEnd + 8.4), { n: 40, size: 1, speed: 5 })
        this.burst('leaves', v(0, 1.5, roadEnd + 8.6), { n: 40 })
        const r = rng(3)
        rig.garage.boxes.forEach((b) =>
          this.throwOff(
            b,
            v(r() * 8 - 4, 3 + r() * 5, 2 + r() * 6),
            v(r() * 9 - 4, r() * 6, r() * 9 - 4),
            0.18,
            0.35,
            'tap',
          ),
        )
        this.done.add('stop')
      })
      if (after > 0) {
        popHood(0.5, 14)
        car.position.y = Math.sin(clamp(after * 2.4, 0, 1) * Math.PI) * 0.16
        car.rotation.x = Math.sin(clamp(after * 2.4, 0, 1) * Math.PI) * 0.12
        if (chance(8)) this.burst('steam', nose, { n: 1, size: 0.4 })
        const k = this.crowd[0]
        if (k) k.x = Math.min(3.1, k.x + dt * (after < 1 ? 6 : 0))
      }
    } else if (fx === 'backfire') {
      const beat = Math.floor((c - 4.4) / 0.85)
      if (c > 4.4)
        this.once('bang' + beat, true, () => {
          const p = this.spot(-0.45, 0.32, -2.3)
          w.audio.play('blast', { gain: 0.8, rate: 1.2 + Math.random() * 0.5 })
          w.shake(0.24)
          this.burst('flash', p, { size: 1.7 })
          this.burst('fire', p, { n: 26, size: 0.5, speed: 7, dir: [0, 0.15, -1], spread: 0.16 })
          this.burst('smoke', p, { n: 9, size: 0.45, speed: 3, dir: [0, 0.2, -1] })
          this.pv += 0.9
        })
      if (chance(18)) this.burst('smoke', this.spot(-0.45, 0.3, -2.25), { n: 1, size: 0.35 })
    } else if (fx === 'electric') {
      this.once('zap', after > -0.7, () => this.zap())
      const wild = after > -0.7
      if (wild) {
        const blink = Math.sin(t * 37) + Math.sin(t * 23)
        body.lamps.head.emissiveIntensity = blink > 0 ? 6 : 0.1
        body.lamps.tail.emissiveIntensity = blink < 0.3 ? 5 : 0.1
        body.lamps.blink.emissiveIntensity = Math.sin(t * 18) > 0 ? 5 : 0.1
        body.lamps.dash.emissiveIntensity = Math.random() * 3
        car.rotation.z = Math.sin(t * 30) * 0.006
        const p = this.spot(0.42, 1, 1.05)
        if (chance(22)) {
          this.burst('sparks', p, { n: 16, color: [0x9fe4ff, 0xffffff], to: 0x3f8dff, speed: 7 })
          this.burst('flash', p, { size: 0.9, color: 0x9fd8ff })
        }
        if (chance(5)) this.zap()
        if (chance(2.2)) this.honk(0.7 + Math.random() * 0.7, 0.8)
      }
      if (after > 0) {
        popHood(1, 6)
        const p = this.spot(0.35, 0.85, 1.1)
        if (chance(50)) this.burst('fire', p, { n: 3, size: 0.42 + Math.min(1, after * 0.2) * 0.5 })
        if (chance(16)) this.burst('smoke', p, { n: 1, size: 0.8, color: [0x26282c], life: 2.6 })
        w.audio.loop('blaze', 'fire', { gain: 0.45 })
        // Somebody finds the extinguisher.
        if (after > 7 && after < 10 && chance(60))
          this.burst('steam', p, { n: 3, size: 0.6, speed: 2, alpha: 0.7 })
      }
      if (after > 3) this.climbOut(1.9, 1.5)
      this.stand(dt, t, 0.9, { mouth: 1, sad: 0.4, cheer: after < 7 ? 0.9 : 0 })
    } else if (fx === 'launch') {
      const m = rig.pieces.get(d.what)?.mesh
      if (c > 2.4 && after < 0 && chance(7 + c * 2)) {
        w.audio.play('shopSteel', { gain: 0.7, rate: 0.8 + Math.random() * 0.35 })
        body.hood.rotation.x = -0.03 * Math.random()
      }
      this.once('up', after > 0, () => {
        const p = this.spot(0, 1, 1.4)
        w.audio.play('crash', { gain: 1.3, rate: 1.3 })
        w.audio.play('whoosh')
        w.shake(0.7)
        this.burst('sparks', p, { n: 60, speed: 10 })
        this.burst('smoke', p, { n: 16, size: 0.6 })
        if (m) {
          rig.wild.add(d.what)
          m.position.copy(p)
          m.scale.setScalar(2.2)
          this.throwOff(m, v(0.1, 9.4, 6.4), v(9, 2, 3), 0.05, 0.35, 'clank', 5.4)
        }
      })
      if (after > 0) {
        popHood(0.7, 8)
        if (chance(12)) this.burst('smoke', nose, { n: 1, size: 0.5 })
        const f = this.flying[0]
        if (f && f.o.position.y > 0.5 && chance(40))
          this.w.fx.emit(f.o.position.x, f.o.position.y, f.o.position.z, {
            sprite: 'spark',
            n: 1,
            size: 0.09,
            life: 0.4,
            color: 0xffd27a,
            add: 1,
            hdr: 2,
          })
        stop(2.4)
      }
    } else if (fx === 'drag') {
      const m = this.slot(s, 'muffler')
      if (m && after > 0) {
        this.once('hang', true, () => {
          w.audio.play('shopSteel', { gain: 1.3 })
          w.shake(0.3)
        })
        m.rotation.set(-0.16 + Math.sin(t * 31) * 0.012, 0, Math.sin(t * 27) * 0.03)
        m.position.y = slots.muffler.p[1] - 0.13 + Math.abs(Math.sin(t * 22)) * 0.02
      }
      if (c > 2.4) {
        const p = m
          ? this.spot(slots.muffler.p[0], 0.03, slots.muffler.p[2] - 0.4)
          : this.spot(-0.1, 0.3, 0.4)
        if (m && after > 0 && chance(70))
          this.burst('sparks', p, { n: 10, dir: [0, 0.35, -1], speed: 8, spread: 0.3 })
        if (chance(20)) this.burst('smoke', p, { n: 1, size: 0.4 })
        w.audio.loop('scrape', 'skid', { gain: m && after > 0 ? 0.4 : 0, freq: 900 })
      }
    } else if (fx === 'dead') {
      for (let i = 0; i < 4; i++)
        this.once('click' + i, after > -0.4 + i * 0.55, () => {
          w.audio.play('relay', { gain: 1.6 })
          w.audio.play('servo', { gain: 0.8 - i * 0.18, rate: 0.5 - i * 0.07 })
        })
      body.lamps.dash.emissiveIntensity =
        Math.max(0, 1.4 - Math.max(0, after) * 0.5) * (Math.sin(t * 20) > 0 ? 1 : 0.6)
      this.once('honk', after > 3.2, () => this.honk(0.6, 0.8))
      this.once('puff', after > 5, () => this.burst('smoke', nose, { n: 5, size: 0.3 }))
    } else if (fx === 'ramp') {
      const h = s.lift
      const tip = clamp((c - 2.7) / 0.7, 0, 1),
        fall = clamp((c - 3.4) / 0.42, 0, 1),
        down = clamp((c - 3.9) / 0.5, 0, 1)
      car.position.y = h * (1 - fall * fall)
      car.rotation.set(0.5 * tip * (1 - down) * Math.min(1, h), 0, 0)
      car.position.y += Math.sin(clamp((c - 3.85) / 0.45, 0, 1) * Math.PI) * 0.14
      this.once('land', c > 3.82, () => {
        w.audio.play('crash', { gain: 1.6 })
        w.audio.play('thud', { gain: 1.6 })
        w.shake(1)
        this.burst('dust', v(0, 0.2, 3.4), { n: 50, size: 0.9, speed: 5 })
        this.burst('sparks', v(0, 0.2, 4), { n: 50 })
        this.throwOff(this.slot(s, 'wheelFR'), v(-1.4, 3.4, 2.6), v(3, 2, 6), 0.12, 0.5, 'thud')
      })
      if (c > 4) {
        popHood(0.35)
        car.rotation.z = 0.05 * Math.min(1, c - 4)
        if (chance(10)) this.burst('steam', nose, { n: 1 })
        stop(1.2)
      }
    } else if (fx === 'smoke') {
      if (c > 1.4 && chance(38))
        this.burst('smoke', this.spot(-0.45, 0.35, -2.3), {
          n: 2,
          size: 1,
          grow: 5,
          life: 5.5,
          speed: 2,
          dir: [0, 0.3, -1],
          color: [0xc9d2e0, 0xaab4c6],
          to: 0xe6ebf2,
          gravity: -0.2,
        })
      this.once('cough', after > 4, () => w.audio.play('bump'))
    }
  }
  // Drops along the road
  private leak(x: number, z: number, color: number, dt: number, rate: number) {
    this.rain += dt * rate
    if (this.rain < 1) return
    this.rain = 0
    const p = this.spot(x, 0.012, z)
    this.w.fx.emit(p.x, 0.25, p.z, {
      sprite: 'drop',
      n: 2,
      size: 0.05,
      speed: 0.6,
      life: 0.3,
      gravity: 10,
      color,
    })
    ;(this.trail.material as T.MeshStandardMaterial).color.setHex(color)
    const i = this.drops++ % 140,
      r = 0.09 + Math.random() * 0.13
    this.trail.setMatrixAt(
      i,
      new T.Matrix4()
        .makeScale(r, 1, r * (1.2 + Math.min(2, this.speed * 0.14)))
        .setPosition(p.x + Math.random() * 0.14 - 0.07, 0.012 + i * 0.00005, p.z),
    )
    this.trail.count = Math.min(140, this.drops)
    this.trail.instanceMatrix.needsUpdate = true
  }
  private pool(x: number, z: number, r: number) {
    const p = this.spot(x, 0, z)
    this.trail.count = Math.max(1, this.trail.count)
    this.trail.setMatrixAt(0, new T.Matrix4().makeScale(r, 1, r * 0.8).setPosition(p.x, 0.022, p.z))
    this.trail.instanceMatrix.needsUpdate = true
  }

  // ---- Behind the report: the last picture keeps living ----
  private after(dt: number, t: number) {
    const { verdict, script } = this
    if (!verdict || !script) return this.lobby(dt, t)
    this.fly(dt)
    const c = this.clock
    this.w.audio.loop('motor', 'shopMotor', motorMix(46, verdict.fx === 'purr' ? 0.12 : 0, t, false))
    this.w.audio.loop('scrape', 'skid', { gain: 0 })
    this.w.audio.loop('blaze', 'fire', { gain: this.burnt || verdict.fx === 'electric' ? 0.16 : 0 })
    this.rig.car.updateMatrixWorld(true)
    if (this.burnt && Math.random() < dt * 26)
      this.burst('fire', this.spot(Math.random() - 0.5, 0.85, 1.3), { n: 2, size: 0.6 })
    if (verdict.fx !== 'purr' && Math.random() < dt * 9)
      this.burst('smoke', this.spot(0, 1.05, 1.3), { n: 1, size: 0.6 })
    for (const p of this.crowd) p.p.update(dt, t + p.x, p.sad ? { sad: 0.6 } : { cheer: 0.7 })
    if (this.done.has('out')) this.stand(dt, t, this.driver?.root.rotation.y ?? 0, { sad: 1 })
    const { car } = this.rig,
      a = c * 0.07 + 0.75
    this.view(
      v(Math.sin(a) * 5.4, 1.7, car.position.z + Math.cos(a) * 5.4),
      v(0, 0.75, car.position.z),
      46,
      dt,
      this.lastShot !== 99,
    )
    this.lastShot = 99
  }
  private lobby(dt: number, t: number) {
    this.view(v(-3.6 + Math.sin(t * 0.1) * 0.5, 1.9, -3.4), v(0, 0.9, 1), 56, dt, this.lastShot !== 98)
    this.lastShot = 98
  }
}
