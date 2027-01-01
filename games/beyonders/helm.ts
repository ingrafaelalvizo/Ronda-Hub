// The pilot's seat: mouse stick, autopilot, collisions, aim help and the chase camera.
import * as T from 'three'
import { clamp } from '../common/net'
import { hulls, sectorRadius, stations, type Fit, type PlanetId, type V3 } from './data'
import { bump, stationOf } from './sector'
import {
  flight,
  fly,
  hullGap,
  lead,
  rollTime,
  specOf,
  steer,
  still,
  worn,
  type Flight,
  type Quat,
  type Spec,
  type Stick,
} from './flight'
import type { Craft } from './fleet'

export type Course = { at: V3; near: number; name: string }
const q = new T.Quaternion(),
  v = new T.Vector3(),
  look = new T.Matrix4(),
  tilt = new T.Quaternion()
export class Helm {
  f: Flight = flight(0, 0, 0)
  spec: Spec = specOf({ hull: 'talon', levels: { engine: 0, tank: 0, shield: 0, armor: 0, power: 0 } })
  hull: Fit['hull'] = 'talon'
  stick = { x: 0, y: 0 }
  course?: Course
  boost = false
  knock = 0 // collision damage since the last packet
  rolled = false
  aim = new T.Vector3(0, 0, -1)
  cam = new T.Vector3()
  turn = new T.Quaternion()
  private back = 0
  private tap = { k: '', t: 0 }
  private fresh = true
  private tilt = 0
  take(x: number, y: number, z: number, s: Quat, vel: V3, thr: number, fuel: number) {
    Object.assign(this.f, {
      x,
      y,
      z,
      q: [...s],
      vx: vel[0],
      vy: vel[1],
      vz: vel[2],
      thr,
      fuel,
      roll: 0,
      spin: [0, 0, 0],
    })
    this.stick.x = this.stick.y = 0
    this.fresh = true
  }
  mouse(dx: number, dy: number, sense = 1) {
    this.stick.x += dx * 0.0032 * sense
    this.stick.y += dy * 0.0032 * sense
    const l = Math.hypot(this.stick.x, this.stick.y)
    if (l > 1) {
      this.stick.x /= l
      this.stick.y /= l
    }
    if (this.course && l > 0.5) this.course = undefined
  }
  // Two quick taps roll out of the line of fire.
  key(k: string, t: number) {
    if (k !== 'KeyA' && k !== 'KeyD') return false
    const twice = this.tap.k === k && t - this.tap.t < 0.28
    this.tap = { k, t }
    if (!twice || this.f.roll) return false
    this.f.roll = k === 'KeyA' ? rollTime : -rollTime
    this.rolled = true
    return true
  }
  step(
    dt: number,
    keys: Set<string>,
    planet: PlanetId,
    lost: number,
    hurt: number,
    crafts: Map<string, Craft>,
    me: string,
    dead: boolean,
  ) {
    const { f } = this,
      on = (k: string) => (keys.has(k) ? 1 : 0)
    let s: Stick = {
      ...still,
      pitch: -this.stick.y,
      yaw: -this.stick.x,
      roll: on('KeyA') - on('KeyD'),
      thr: on('KeyW') - on('KeyS'),
      boost: !!on('ShiftLeft'),
      drift: !!on('KeyC'),
    }
    if (this.course) {
      const c = this.course,
        t = steer(f, ...c.at, 1),
        stop = c.near + Math.hypot(f.vx, f.vy, f.vz) * 0.9
      s = {
        ...t,
        thr: t.far < stop ? -1.4 : t.off < 0.5 ? 1 : f.thr > 0.5 ? -0.5 : 0,
        boost: t.far > stop + 2600 && t.off < 0.12 && f.fuel > 0.4,
      }
      // Lift over rocks and hulls in the way.
      const d = v.set(0, 0, -1).applyQuaternion(q.set(...f.q)),
        probe = { x: f.x + d.x * 260, y: f.y + d.y * 260, z: f.z + d.z * 260 }
      if (bump(planet, probe, 60) > 0) s.pitch = 1
      if (t.far < c.near) this.course = undefined
    } else {
      // The stick drifts back to the middle once the mouse rests.
      const k = Math.exp(-dt * 0.9)
      this.stick.x *= k
      this.stick.y *= k
    }
    if (dead) s = { ...still, thr: -1 }
    this.boost = s.boost && f.fuel > 0
    const far = Math.hypot(f.x, f.y, f.z)
    if (far > sectorRadius) {
      // Past the edge the ship bends home on its own.
      const t = steer(f, 0, 0, 0, 1)
      s.pitch = t.pitch
      s.yaw = t.yaw
    }
    fly(f, s, worn(this.spec, lost, hurt), dt)
    const r = hulls[this.hull].radius * 0.55,
      hit = bump(planet, f, r)
    let stop = hit
    const st = stationOf(planet)
    if (st) stop = Math.max(stop, this.push(stations[st].at, 250 + r))
    for (const c of crafts.values()) {
      if (c.id === me) continue
      const h = hulls[c.v.k]
      if (Math.abs(c.pos.x - f.x) > h.length + 60 || Math.abs(c.pos.z - f.z) > h.length + 60) continue
      const g =
        hullGap(
          { ...f, x: c.pos.x, y: c.pos.y, z: c.pos.z, q: c.q.toArray() as Quat },
          h.length,
          h.radius * 0.7,
          f.x,
          f.y,
          f.z,
        ) - r
      if (g > 0) continue
      v.set(f.x - c.pos.x, f.y - c.pos.y, f.z - c.pos.z)
      const along = v.dot(tiltAxis.set(0, 0, 1).applyQuaternion(c.q))
      v.addScaledVector(tiltAxis, -clamp(along, -h.length * 0.4, h.length * 0.4)).normalize()
      f.x -= v.x * g
      f.y -= v.y * g
      f.z -= v.z * g
      stop = Math.max(stop, -g)
    }
    if (stop > 0.05) {
      const speed = Math.hypot(f.vx, f.vy, f.vz)
      this.knock = Math.min(60, this.knock + speed * 0.06)
      const k = speed > 60 ? 0.35 : 0.9
      f.vx *= k
      f.vy *= k
      f.vz *= k
      f.thr *= 0.5
      return speed
    }
    return 0
  }
  private push(at: V3, r: number) {
    const { f } = this
    v.set(f.x - at[0], f.y - at[1], f.z - at[2])
    const d = v.length() || 1
    if (d >= r) return 0
    v.multiplyScalar((r - d) / d)
    f.x += v.x
    f.y += v.y
    f.z += v.z
    return r - d
  }
  // Chase camera: trails behind the ship, leans into turns and pulls back during a boost.
  chase(dt: number, camera: T.PerspectiveCamera, zoom: number) {
    const { f } = this,
      h = hulls[this.hull]
    q.set(...f.q)
    this.back += ((this.boost ? 1 : 0) - this.back) * Math.min(1, dt * 3)
    this.tilt += (-this.stick.x * 0.16 - this.tilt) * Math.min(1, dt * 5)
    if (this.fresh) this.turn.copy(q)
    else this.turn.slerp(q, 1 - Math.exp(-dt * (5.5 + this.spec.turn * 2)))
    this.fresh = false
    tilt.setFromEuler(new T.Euler(-this.stick.y * 0.1, -this.stick.x * 0.16, this.tilt))
    const long = h.length * (1.25 + this.back * 0.25) * zoom + 6
    v.set(this.stick.x * h.length * 0.12, h.length * 0.32 * Math.sqrt(zoom) + 1.4, long).applyQuaternion(
      this.turn,
    )
    camera.position.set(f.x + v.x, f.y + v.y, f.z + v.z)
    camera.quaternion.copy(this.turn).multiply(tilt)
    this.cam.copy(camera.position)
  }
  // Shots go where the cursor points. Close to a target's lead point they snap onto it.
  target(
    camera: T.Camera,
    aspect: number,
    fov: number,
    crafts: Map<string, Craft>,
    me: string,
    speed: number,
    locked?: string,
  ) {
    const { f } = this,
      k = Math.tan((fov * Math.PI) / 360)
    v.set(this.stick.x * 0.62 * k * Math.min(aspect, 1.5), -this.stick.y * 0.62 * k, -1)
      .normalize()
      .applyQuaternion(camera.quaternion)
    const at = camera.position.clone().addScaledVector(v, 1400)
    this.aim.set(at.x - f.x, at.y - f.y, at.z - f.z).normalize()
    let best = 0.985,
      pip: T.Vector3 | undefined,
      on: string | undefined
    for (const c of crafts.values()) {
      if (c.id === me || !(c.v.f & 64 || c.id === locked) || c.v.f & 4) continue
      const d = Math.hypot(c.pos.x - f.x, c.pos.y - f.y, c.pos.z - f.z)
      if (d > 2300) continue
      const p = lead([f.x, f.y, f.z], c.pos.toArray() as V3, c.vel.toArray() as V3, speed),
        dot =
          (this.aim.x * (p[0] - f.x) + this.aim.y * (p[1] - f.y) + this.aim.z * (p[2] - f.z)) /
          (Math.hypot(p[0] - f.x, p[1] - f.y, p[2] - f.z) || 1),
        want = dot + (c.id === locked ? 0.01 : 0)
      if (want > best) {
        best = want
        pip = new T.Vector3(...p)
        on = c.id
      }
    }
    if (pip) this.aim.set(pip.x - f.x, pip.y - f.y, pip.z - f.z).normalize()
    return { pip, on }
  }
  facing(to: T.Quaternion, d: T.Vector3) {
    return to.setFromRotationMatrix(look.lookAt(new T.Vector3(), d, new T.Vector3(0, 1, 0)))
  }
}
const tiltAxis = new T.Vector3()
