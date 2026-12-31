// The local driver: filtered controls, prediction and the chase camera.
import * as T from 'three'
import { Predictor } from '../common/predict'
import type { World } from '../common/stage'
import type { Actor } from './actor'
import { clamp, mix } from './car'
import { landAt, type Course } from './course'
import { bump, idle, packInput, spawn, step, type Body, type Input } from './physics'

const own = ['x', 'y', 'z', 'qx', 'qy', 'qz', 'qw', 'steer', 'rpm'] as const
export const views = ['Chase', 'Far', 'Hood', 'Toy box'] as const
export class Driver {
  input = idle()
  run = -1
  view = 0
  body?: Body
  prev?: Body
  private p?: Predictor<Body, Input>
  private seq = 0
  private rest = 0
  private batch: number[][] = []
  private first = 0
  private steer = 0
  private others: { body: Body; actor: Actor }[] = []
  private boost = 0
  private eye = new T.Vector3()
  private aim = new T.Vector3()
  private ahead = new T.Vector3(0, 0, -1)
  private above = new T.Vector3(0, 1, 0)
  private fresh = true
  private wide = 0
  constructor(
    readonly w: World,
    public actor: Actor,
    public course: Course,
  ) {}
  // Authoritative state. A new run starts a clean prediction.
  confirm(body: Body, ack: number, run: number) {
    if (run !== this.run || !this.p) {
      this.run = run
      const { spec } = this.actor
      this.p = new Predictor<Body, Input>(
        (b, i) => {
          step(b, i, spec, this.course)
          if (b.hold <= 0) for (const o of this.others) bump(b, spec, o.body, o.actor.spec, false)
        },
        (b) => ({ ...b }),
        1 / 60,
        [...own],
      )
      this.p.seq = Math.max(this.seq, ack)
      this.batch = []
      this.p.confirm(body, ack)
      this.prev = this.body = this.p.view()
      this.fresh = true
      this.actor.erase()
      return
    }
    this.p.confirm(body, ack)
  }
  // Other cars that can touch this one.
  near(list: Actor[]) {
    const me = this.actor.look
    this.others = list
      .filter((a) => a !== this.actor && Math.hypot(a.look.x - me.x, a.look.z - me.z) < 14)
      .map((actor) => ({ actor, body: actor.proxy(this.pool(actor)) }))
  }
  private bodies = new Map<Actor, Body>()
  private pool(a: Actor) {
    if (!this.bodies.has(a)) this.bodies.set(a, spawn(this.course, a.spec))
    return this.bodies.get(a)!
  }
  // Keyboard steering eases in and snaps back. Sticks and triggers stay analog.
  private read(dt: number, live: boolean) {
    const { w, input: i } = this
    if (!live) {
      Object.assign(i, idle())
      this.steer = 0
      return
    }
    const pad = document.hasFocus()
      ? navigator.getGamepads?.().find((g) => g?.connected && g.mapping === 'standard')
      : undefined
    const dead = (v: number) => (Math.abs(v) < 0.1 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.1) / 0.9) ** 1.35)
    const stick = pad ? dead(pad.axes[0] ?? 0) : 0
    const want = w.key('KeyD', 'ArrowRight') - w.key('KeyA', 'ArrowLeft')
    if (stick) this.steer = stick
    else {
      const turning = want && Math.sign(want) !== Math.sign(this.steer) && this.steer
      const rate = !want ? 7.5 : turning ? 11 : 4.6
      this.steer += clamp(want - this.steer, -rate * dt, rate * dt)
    }
    i.steer = this.steer
    i.gas = Math.max(w.key('KeyW', 'ArrowUp'), pad?.buttons[7]?.value ?? 0)
    i.brake = Math.max(w.key('KeyS', 'ArrowDown'), pad?.buttons[6]?.value ?? 0)
    i.hand = w.key('Space') || pad?.buttons[0]?.pressed ? 1 : 0
    i.boost = w.key('ShiftLeft', 'ShiftRight') || pad?.buttons[2]?.pressed || pad?.buttons[5]?.pressed ? 1 : 0
    i.reset = w.key('KeyR') || pad?.buttons[3]?.pressed ? 1 : 0
    i.shift = w.key('KeyE') ? 1 : w.key('KeyQ') ? -1 : 0
  }
  // Advances whole ticks and returns the bodies to blend, or undefined before the first snapshot.
  update(dt: number, live: boolean) {
    const { p, w } = this
    if (!p) return
    this.read(dt, live)
    this.rest = Math.min(this.rest + dt, 0.12)
    while (this.rest >= 1 / 60) {
      this.rest -= 1 / 60
      this.prev = p.view()
      const packed = packInput(this.input)
      // Predict with the rounded values that the server will read.
      const item = p.push({
        ...this.input,
        steer: packed[0] / 100,
        gas: packed[1] / 100,
        brake: packed[2] / 100,
      })
      this.seq = item.seq
      if (!this.batch.length) this.first = item.seq
      this.batch.push(packed)
      if (this.batch.length > 1) {
        w.send({ type: 'drive', seq: this.first, run: this.run, list: this.batch })
        this.batch = []
      }
    }
    p.settle(dt)
    this.body = p.view()
    const q = this.body!
    // The blended rotation needs unit length after error smoothing.
    const l = Math.hypot(q.qx, q.qy, q.qz, q.qw) || 1
    q.qx /= l
    q.qy /= l
    q.qz /= l
    q.qw /= l
    this.actor.adopt(this.prev!, q, clamp(this.rest * 60, 0, 1), this.input.gas, this.input.brake)
    return q
  }
  get state() {
    return this.p?.state
  }
  cut() {
    this.fresh = true
  }
  camera(dt: number, back: boolean) {
    const { w, actor } = this,
      o = actor.look,
      cam = w.camera,
      speed = actor.speed
    const q = actor.root.quaternion
    const nose = v1.set(0, 0, -1).applyQuaternion(q),
      up = v2.set(0, 1, 0).applyQuaternion(q)
    // Follow the direction of travel a little, so slides show the side of the car.
    if (speed > 5 && !back) nose.lerp(v3.set(o.vx, o.vy, o.vz).normalize(), 0.32).normalize()
    const tilted = up.y < 0.62 && o.floor >= 0
    const want = tilted ? up : v3.set(0, 1, 0).lerp(up, 0.16).normalize()
    const near = this.fresh ? 1 : 1 - Math.exp(-dt * (tilted ? 14 : 7.5))
    if (!tilted) nose.y *= 0.7
    this.ahead.lerp(nose, near).normalize()
    this.above.lerp(want, this.fresh ? 1 : 1 - Math.exp(-dt * (tilted ? 12 : 5))).normalize()
    this.boost += ((o.burst ? 1 : 0) - this.boost) * Math.min(1, dt * 5)
    const fast = clamp(speed / 62, 0, 1),
      way = back ? -1 : 1
    this.wide += (mix(56, 74, fast) + this.boost * 9 - this.wide) * (this.fresh ? 1 : Math.min(1, dt * 5))
    let fov = this.wide
    if (this.view === 2) {
      const seat = actor.at(0, actor.tall * 0.86, -actor.model.half * 0.32)
      this.eye.copy(seat)
      nose.set(0, 0, -way).applyQuaternion(q)
      this.aim.copy(seat).addScaledVector(nose, 10)
      this.above.copy(up)
    } else if (this.view === 3) {
      this.eye
        .set(o.x, o.y, o.z)
        .addScaledVector(v3.set(this.ahead.x, 0, this.ahead.z).normalize(), -17 * way)
        .add(v3.set(0, 25, 0))
      this.aim.set(o.x, o.y, o.z).addScaledVector(this.ahead, 5 * way)
      this.above.set(0, 1, 0)
      fov = 46
    } else {
      const far = this.view === 1,
        long = (far ? 10.4 : 7.4) - fast * 0.7 + this.boost * 0.5,
        high = far ? 4 : 2.7
      this.eye
        .set(o.x, o.y, o.z)
        .addScaledVector(this.ahead, -long * way)
        .addScaledVector(this.above, high)
      this.aim
        .set(o.x, o.y, o.z)
        .addScaledVector(this.ahead, 7 * way)
        .addScaledVector(this.above, 0.75)
      const ground = landAt(this.course, this.eye.x, this.eye.z) + 0.7
      if (this.eye.y < ground && this.above.y > 0.5) this.eye.y = ground
    }
    cam.up.copy(this.above)
    cam.position.copy(this.eye)
    cam.lookAt(this.aim)
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov = fov
      cam.updateProjectionMatrix()
    }
    const calm = w.props.reducedMotion
    w.look.rush = calm ? 0 : clamp((speed - 30) / 45, 0, 0.55) + this.boost * 0.4
    w.look.aberration = 0
    this.fresh = false
  }
}
const v1 = new T.Vector3(),
  v2 = new T.Vector3(),
  v3 = new T.Vector3()
