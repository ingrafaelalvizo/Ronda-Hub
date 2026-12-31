// One car on screen: model, wheels, smoke, skid marks and engine voice. Fed by the prediction or by snapshots.
import * as T from 'three'
import { Ribbon } from '../common/fx'
import type { World } from '../common/stage'
import { bodies, clamp, engines, specOf, type Car, type Spec } from './car'
import { landAt, type Course } from './course'
import type { Finishes } from './mesh'
import { Model } from './model'
import { flagBits, type CarSnap } from './net'
import { gravity, type Body } from './physics'

export type Look = {
  x: number
  y: number
  z: number
  qx: number
  qy: number
  qz: number
  qw: number
  vx: number
  vy: number
  vz: number
  steer: number
  rpm: number
  spin: number
  slip: number
  gear: number
  floor: number
  c: [number, number, number, number]
  brake: boolean
  burst: boolean
  gas: boolean
  safe: boolean
  out: boolean
  done: boolean
  boost: number
}
export const lookOf = (): Look => ({
  x: 0,
  y: 0,
  z: 0,
  qx: 0,
  qy: 0,
  qz: 0,
  qw: 1,
  vx: 0,
  vy: 0,
  vz: 0,
  steer: 0,
  rpm: 0,
  spin: 0,
  slip: 0,
  gear: 0,
  floor: 0,
  c: [0, 0, 0, 0],
  brake: false,
  burst: false,
  gas: false,
  safe: false,
  out: false,
  done: false,
  boost: 0,
})
const keyOf = (c: Car) =>
  [
    c.body,
    c.engine,
    c.gearbox,
    c.tyre,
    c.spring,
    c.aero,
    c.brake,
    c.rim,
    c.metal,
    c.topper,
    c.ride,
    c.finish,
  ].join()
const hues = (c: Car) => [c.paint, c.second, c.finish, c.decal, c.number, c.metal].join()
const v = new T.Vector3(),
  q0 = new T.Quaternion(),
  q1 = new T.Quaternion()
const smokeTone = [
  [0xe9edf2, 0xcfd5dd],
  [0xc99a68, 0xa97a4a],
  [0xf4fbff, 0xd8effa],
  [0x9bbf6a, 0xb59a68],
]
export class Actor {
  root = new T.Group()
  model!: Model
  spec!: Spec
  look = lookOf()
  speed = 0
  private built = ''
  private painted = ''
  private turned = 0
  private heat = 0
  private last?: { t: number; s: CarSnap }
  private snap?: { t: number; s: CarSnap }
  private marks: Ribbon[] = []
  private puff = 0
  private popped = 0
  private lifted = 0
  private windup = 0
  private trail = 0
  private lit = 0
  private wasAir = 0
  pops = 0
  constructor(
    readonly w: World,
    readonly finishes: Finishes,
    readonly id: string,
    public car: Car,
    parent: T.Object3D,
  ) {
    parent.add(this.root)
    this.dress(car)
  }
  // Rebuild only what changed. Paint is a texture refresh.
  dress(car: Car) {
    this.car = car
    if (this.built !== keyOf(car)) {
      this.model?.dispose()
      this.model = new Model(car, this.finishes)
      this.root.add(this.model.root)
      this.built = keyOf(car)
      this.painted = hues(car)
    } else if (this.painted !== hues(car)) {
      this.model.respray(car)
      this.painted = hues(car)
    } else return false
    this.spec = specOf(car)
    return true
  }
  // Remote cars continue along their last motion, so contacts happen where they are seen.
  receive(s: CarSnap, t: number) {
    const far = this.snap && Math.hypot(s.x - this.snap.s.x, s.z - this.snap.s.z) > 9
    this.last = far ? undefined : this.snap
    this.snap = { t, s }
    if (far || !this.last)
      Object.assign(this.look, {
        x: s.x,
        y: s.y,
        z: s.z,
        qx: s.qx,
        qy: s.qy,
        qz: s.qz,
        qw: s.qw,
        vx: 0,
        vy: 0,
        vz: 0,
      })
  }
  get fresh() {
    return this.snap
  }
  follow(now: number, dt: number, lead: number) {
    const { snap, last, look } = this
    if (!snap) return
    const { s } = snap
    let f = 0
    if (last) {
      const span = clamp((snap.t - last.t) / 1000, 0.02, 0.2),
        l = last.s
      look.vx += ((s.x - l.x) / span - look.vx) * Math.min(1, dt * 20)
      look.vy += ((s.y - l.y) / span - look.vy) * Math.min(1, dt * 20)
      look.vz += ((s.z - l.z) / span - look.vz) * Math.min(1, dt * 20)
      const ahead = clamp((now - snap.t) / 1000 + lead, 0, 0.16)
      f = ahead / span
      const k = 1 - Math.exp(-dt * 11)
      look.x += look.vx * dt
      look.y += look.vy * dt
      look.z += look.vz * dt
      look.x += (s.x + ((s.x - l.x) / span) * ahead - look.x) * k
      look.y += (s.y + ((s.y - l.y) / span) * ahead - look.y) * k
      look.z += (s.z + ((s.z - l.z) / span) * ahead - look.z) * k
      q0.set(l.qx, l.qy, l.qz, l.qw).normalize()
      q1.set(s.qx, s.qy, s.qz, s.qw).normalize()
      q0.slerp(q1, clamp(1 + f * 0.7, 1, 2.6)).normalize()
      q1.set(look.qx, look.qy, look.qz, look.qw)
        .slerp(q0, 1 - Math.exp(-dt * 16))
        .normalize()
      look.qx = q1.x
      look.qy = q1.y
      look.qz = q1.z
      look.qw = q1.w
    }
    const e = 1 - Math.exp(-dt * 14)
    look.steer += (s.steer - look.steer) * e
    look.rpm += (s.rpm - look.rpm) * e
    look.spin += (s.spin - look.spin) * e
    look.slip += (s.slip - look.slip) * e
    look.c[0] += (s.c0 - look.c[0]) * e
    look.c[1] += (s.c1 - look.c[1]) * e
    look.c[2] += (s.c2 - look.c[2]) * e
    look.c[3] += (s.c3 - look.c[3]) * e
    look.gear = s.gear
    look.floor = s.floor
    this.flags(s.flags)
  }
  private flags(f: number) {
    const { look } = this
    look.brake = !!(f & flagBits.brake)
    look.burst = !!(f & flagBits.burst)
    look.gas = !!(f & flagBits.gas)
    look.safe = !!(f & flagBits.safe)
    look.out = !!(f & flagBits.out)
    look.done = !!(f & flagBits.done)
  }
  // The local car takes its state straight from the prediction.
  adopt(a: Body, b: Body, f: number, gas: number, brake: number) {
    const { look } = this,
      m = (x: number, y: number) => x + (y - x) * f
    look.x = m(a.x, b.x)
    look.y = m(a.y, b.y)
    look.z = m(a.z, b.z)
    q0.set(a.qx, a.qy, a.qz, a.qw)
    q1.set(b.qx, b.qy, b.qz, b.qw)
    q0.slerp(q1, f)
    look.qx = q0.x
    look.qy = q0.y
    look.qz = q0.z
    look.qw = q0.w
    look.vx = b.vx
    look.vy = b.vy
    look.vz = b.vz
    look.steer = m(a.steer, b.steer)
    look.rpm = m(a.rpm, b.rpm)
    look.spin = (b.s2 + b.s3) / 2
    look.slip = b.slip
    look.c = [m(a.c0, b.c0), m(a.c1, b.c1), m(a.c2, b.c2), m(a.c3, b.c3)]
    look.gear = b.gear
    look.floor = b.floor
    look.brake = brake > 0.1 && b.gear >= 0
    look.gas = gas > 0.2
    look.burst = !!b.burst
    look.safe = b.safe > 0
    look.out = b.out > 0
    look.boost = b.boost
  }
  // A body for one-sided contacts in the prediction.
  proxy(b: Body) {
    const { look } = this
    b.x = look.x
    b.y = look.y
    b.z = look.z
    b.qx = look.qx
    b.qy = look.qy
    b.qz = look.qz
    b.qw = look.qw
    b.vx = look.vx
    b.vy = look.vy
    b.vz = look.vz
    b.safe = look.safe ? 1 : 0
    b.out = look.out ? 1 : 0
    return b
  }
  draw(dt: number, t: number) {
    const { look: o, spec: s, model: m } = this
    this.speed = Math.hypot(o.vx, o.vy, o.vz)
    this.root.quaternion.set(o.qx, o.qy, o.qz, o.qw)
    v.set(0, -s.cg, (s.rear - s.front) / 2).applyQuaternion(this.root.quaternion)
    this.root.position.set(o.x + v.x, o.y + v.y, o.z + v.z)
    this.turned = (this.turned + o.spin * dt) % (Math.PI * 2)
    const sum = s.front + s.rear
    m.wheels.forEach((q, i) => {
      const sag = (s.mass * gravity * (q.axle ? s.front : s.rear)) / sum / 2 / s.k[q.axle]
      q.hub.position.y = m.radius + clamp(o.c[i] - sag, -0.28, 0.24)
      q.hub.rotation.y = q.axle ? 0 : -o.steer * 1.1
      q.spin.rotation.x = -this.turned
    })
    // Engine shiver and wind-up key
    const load = o.gas ? 1 : 0.4,
      live = s.electric ? 0 : 1
    m.body.rotation.z = Math.sin(t * 61) * 0.0022 * load * live
    this.windup += dt * (o.burst ? -26 : clamp(Math.abs(o.slip) * this.speed * 0.4, 0, 9) + 0.5)
    m.key.rotation.z = this.windup
    if (m.fan) m.fan.rotation.z += dt * 34
    if (m.prop) m.prop.rotation.y += dt * (3 + this.speed * 0.9)
    this.heat = clamp(this.heat + (o.brake ? this.speed * 0.012 : -0.35) * dt * 3, 0, 1)
    m.lights(o.brake, this.heat)
    // Blink while contacts are off after a respawn.
    this.root.visible = !(o.safe && !o.out && Math.floor(t * 11) % 2 === 0)
  }
  // Smoke, dust, sparks and rubber. `strong` is the detail for the local car.
  effects(dt: number, t: number, course: Course | undefined) {
    const { look: o, w, model: m } = this,
      slide = Math.abs(o.slip),
      touching = o.floor >= 0,
      wheel = Math.abs(o.spin * m.radius) - this.speed
    const smoky = touching && this.speed > 5 && (slide > 0.2 || (o.brake && this.speed > 14 && slide > 0.1)),
      burn = touching && wheel > 7 && o.gas,
      loose = touching && o.floor !== 0 && this.speed > 7
    this.puff += dt * (smoky || burn ? 26 : loose ? 13 : 0)
    const tone = smokeTone[Math.max(0, o.floor)],
      back = this.at(0, 0.1, m.half * 0.55)
    if (this.puff > 1) {
      this.puff = 0
      for (const side of [-1, 1]) {
        const p = this.at(side * this.spec.half, 0.12, (this.spec.front + this.spec.rear) / 2)
        w.fx.emit(p.x, p.y, p.z, {
          sprite: 'smoke',
          n: 1,
          color: tone,
          size: smoky ? 0.9 : 0.6,
          grow: 3.4,
          life: smoky ? 1.1 : 0.7,
          speed: 1.6,
          dir: [-o.vx * 0.1, 1, -o.vz * 0.1],
          spread: 0.5,
          gravity: -0.7,
          drag: 1.6,
          alpha: o.floor === 0 ? clamp(slide * 0.9, 0.15, 0.5) : 0.42,
        })
        if (o.floor === 3 && Math.random() < 0.4)
          w.fx.burst('leaves', p.x, p.y, p.z, { n: 1, speed: 4, color: [0x6fae3f, 0x9ccb54, 0x8a6b42] })
      }
    }
    // Wheel spray over water edges
    if (course && o.y < landAt(course, o.x, o.z) + 0.2 && o.y < -1.6 && this.speed > 3)
      w.fx.burst('splash', o.x, o.y, o.z, { n: 3 })
    if (o.burst) {
      this.trail += dt * 60
      while (this.trail > 1) {
        this.trail--
        w.fx.emit(back.x, back.y + 0.35, back.z, {
          sprite: 'glow',
          n: 1,
          color: [0xffd35c, 0xff9a3c],
          to: 0xf0452c,
          size: 0.5,
          grow: 0.2,
          life: 0.35,
          speed: 2,
          spread: 1,
          add: 1,
          hdr: 2.6,
        })
        if (Math.random() < 0.3)
          w.fx.emit(back.x, back.y + 0.4, back.z, {
            sprite: 'star',
            n: 1,
            color: 0xfff1b8,
            size: 0.35,
            grow: 0.1,
            life: 0.5,
            speed: 4,
            spread: 1,
            add: 1,
            spin: 6,
            hdr: 2.4,
          })
      }
    }
    // Backfire when the throttle closes at high revs
    if (o.gas) this.lifted = 0
    else this.lifted += dt
    const hot = !this.spec.electric && o.rpm > this.spec.redline * 0.62 && this.speed > 8
    if (hot && this.lifted > 0.03 && this.lifted < 0.5 && t - this.popped > 0.09 && Math.random() < 0.4) {
      this.popped = t
      this.pops++
      for (const e of m.exhaust) {
        const p = v.copy(e).applyMatrix4(m.root.matrixWorld)
        w.fx.emit(p.x, p.y, p.z, {
          sprite: 'flame',
          n: 2,
          color: [0xffc24a, 0x6fb8ff],
          to: 0xff5a1f,
          size: 0.34,
          grow: 0.3,
          life: 0.13,
          speed: 2,
          dir: [-o.vx, 0.4, -o.vz],
          spread: 0.2,
          add: 1,
          hdr: 4,
        })
      }
    }
    this.rubber(t, touching && (slide > 0.16 || burn || (o.brake && this.speed > 18)) && this.speed > 4)
    if (!touching) this.wasAir += dt
    else if (this.wasAir > 0.45) {
      for (const side of [-1, 1]) {
        const p = this.at(side * 1.1, 0.1, 0)
        w.fx.burst('dust', p.x, p.y, p.z, { n: 6, color: tone, speed: 3.4 })
      }
      this.wasAir = 0
    } else this.wasAir = 0
  }
  private rubber(t: number, on: boolean) {
    if (!this.marks.length) {
      if (!on) return
      for (let i = 0; i < 2; i++)
        this.marks.push(
          new Ribbon(this.w.scene, {
            color: 0x14151b,
            width: 0.26,
            life: 7,
            max: 150,
            normal: new T.Vector3(0, 1, 0),
            alpha: 0.5,
          }),
        )
    }
    const o = this.look
    this.marks.forEach((r, i) => {
      if (on && o.floor < 2 && t - this.lit > 0.03) {
        const p = this.at((i ? 1 : -1) * this.spec.half, 0.035, (this.spec.front + this.spec.rear) / 2)
        v.set(0, 1, 0).applyQuaternion(this.root.quaternion)
        r.o.normal!.copy(v)
        r.push(p.x, p.y, p.z, t, clamp(0.5 + Math.abs(o.slip), 0.5, 1.2))
      } else if (!on) r.lift()
      r.update(t, this.w.camera)
    })
    if (t - this.lit > 0.03) this.lit = t
  }
  at(x: number, y: number, z: number) {
    return new T.Vector3(x, y, z).applyQuaternion(this.root.quaternion).add(this.root.position)
  }
  // Voice of the engine and tyres. `mine` is louder and centred.
  voice(mine: boolean, level: number) {
    const { look: o, w, spec: s } = this,
      a = w.audio,
      d = mine ? 0 : v.set(o.x, o.y, o.z).sub(w.camera.position).length()
    const near = mine ? 1 : clamp(1 - d / 85, 0, 1) ** 1.6 * 0.75
    let pan = 0
    if (!mine && d > 1) pan = clamp(v.dot(q1Right(w)) / d, -0.8, 0.8)
    const rev = o.rpm / s.redline,
      kind = s.electric ? 'electric' : 'engine',
      load = o.gas ? 1 : 0.55
    const freq = s.electric ? 60 + this.speed * 9 : 26 + (o.rpm / 60) * s.cyl * 0.36
    a.loop('engine' + this.id + kind, kind, {
      gain: near * level * load * (0.1 + rev * 0.16) * (mine ? 1 : 0.8),
      freq,
      tone: (o.gas ? 1.25 : 0.6) + rev * 0.8,
      pan,
    })
    const slide = clamp(Math.abs(o.slip) * 2.2 - 0.3, 0, 1) * clamp(this.speed / 12, 0, 1)
    a.loop('skid' + this.id, 'skid', {
      gain: o.floor === 0 ? near * level * slide * 0.2 : 0,
      freq: 520 + this.speed * 9,
      pan,
    })
    if (mine) {
      a.loop('roll', 'roll', {
        gain: o.floor > 0 ? clamp(this.speed / 45, 0, 1) * 0.5 * level : 0,
        tone: o.floor === 2 ? 3 : 1.2,
      })
      a.loop('air', 'wind', {
        gain: clamp((this.speed - 16) / 60, 0, 1) * 0.3 * level,
        tone: 0.8 + this.speed / 45,
      })
    }
  }
  silence() {
    for (const k of ['engine' + this.id + 'engine', 'engine' + this.id + 'electric', 'skid' + this.id])
      this.w.audio.loop(k, 'engine', { gain: 0 })
  }
  get tall() {
    return bodies[this.car.body].height
  }
  erase() {
    this.marks.forEach((m) => m.dispose())
    this.marks = []
  }
  dispose() {
    this.silence()
    this.erase()
    this.model.dispose()
    this.root.removeFromParent()
  }
}
const right = new T.Vector3()
const q1Right = (w: World) => right.set(1, 0, 0).applyQuaternion(w.camera.quaternion)
