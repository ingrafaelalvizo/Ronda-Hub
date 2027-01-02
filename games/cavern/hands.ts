// Your own two hands. They hang from springs in front of the camera and do what you do.
import * as T from 'three'
import { clamp } from '../common/net'
import { tools } from './beings'
import type { Hand } from './data'
import { sculpture, surface } from './sculpted'

type V = [number, number, number]
type Grip = 'grip' | 'wide' | 'pinch' | 'open'
// Where a hand is and which way the thing in it points. x is right, y up, z towards you.
// The forearm always comes from the elbow, so every pose stays possible for a real arm.
type Spot = { at: V; up: V; elbow?: V }
type Hold = Spot & { grip: Grip; tool?: { at: V; turn: V }; left?: Spot & { grip: Grip; on?: boolean } }
const elbow: V = [0.33, -0.6, -0.1]
const rest: Spot & { grip: Grip } = { at: [-0.3, -0.5, -0.38], up: [0.6, 0.8, 0], grip: 'open' }
// How every tool is carried. `left.on` means the left hand holds the tool as well.
const holds: Record<Hand | 'camera' | 'brush', Hold> = {
  hands: {
    at: [0.27, -0.365, -0.5],
    up: [-0.75, 0.6, 0.15],
    grip: 'open',
    left: { at: [-0.27, -0.365, -0.5], up: [0.75, 0.6, 0.15], grip: 'open' },
  },
  pick: {
    at: [0.25, -0.33, -0.46],
    up: [-0.12, 0.9, -0.3],
    elbow: [0.27, -0.62, 0.06],
    grip: 'grip',
    left: { at: [0, 0.13, 0], up: [0, 1, 0], elbow: [-0.1, -0.66, -0.12], grip: 'grip', on: true },
  },
  knife: { at: [0.19, -0.2, -0.42], up: [-0.3, 0.62, -0.72], grip: 'grip' },
  rope: { at: [0.2, -0.12, -0.46], up: [0.05, 1, 0.05], grip: 'grip' },
  flare: { at: [0.2, -0.2, -0.42], up: [-0.12, 0.95, -0.2], grip: 'grip' },
  glow: { at: [0.18, -0.19, -0.42], up: [-0.15, 0.95, -0.15], grip: 'pinch' },
  medkit: { at: [0.18, -0.13, -0.48], up: [0.08, 1, 0.1], grip: 'grip' },
  battery: { at: [0.13, -0.17, -0.38], up: [-0.3, 0.9, 0], grip: 'pinch' },
  mask: { at: [0.1, -0.2, -0.36], up: [0, 1, 0], grip: 'pinch' },
  filter: { at: [0.1, -0.2, -0.36], up: [0, 1, 0], grip: 'pinch' },
  tank: { at: [0.16, -0.2, -0.4], up: [0.1, 1, 0], grip: 'wide' },
  ration: { at: [0.13, -0.19, -0.38], up: [-0.2, 1, 0], grip: 'pinch' },
  dynamite: { at: [0.19, -0.2, -0.42], up: [-0.1, 0.95, -0.15], grip: 'wide' },
  camera: {
    at: [0.07, -0.13, -0.33],
    up: [0, 1, 0],
    grip: 'pinch',
    tool: { at: [-0.055, 0.045, 0], turn: [0, 0, 0] },
    left: { at: [-0.055, -0.13, -0.33], up: [0, 1, 0], grip: 'pinch' },
  },
  brush: {
    at: [0.1, -0.14, -0.44],
    up: [-0.45, 0.35, -0.85],
    grip: 'pinch',
    left: { at: [-0.2, -0.26, -0.5], up: [0.9, 0.3, 0.1], grip: 'open' },
  },
}
export type Doing = {
  hand: Hand
  act: string // what the server says you are doing: mine, check, heal, battery, friend, sight…
  photo: boolean // the sight in front is photographed instead of brushed
  swing: number // seconds since the last stroke
  walk: number // phase of the steps
  speed: number
  run: boolean
  air: boolean
  low: number // 0 standing, 1 flat on the ground
  swim: boolean
  steer: number
  yaw: number
  pitch: number
  wall: number // metres of open space ahead
  boom: boolean
  hide: boolean
  calm: boolean // reduced motion
  light: number // how bright the own lamp is
}
const q1 = new T.Quaternion(),
  q2 = new T.Quaternion(),
  e1 = new T.Euler(0, 0, 0, 'YXZ'),
  v1 = new T.Vector3(),
  ax = new T.Vector3(),
  ay = new T.Vector3(),
  az = new T.Vector3(),
  m1 = new T.Matrix4()
// Turn a hand so that its tool points along `up` and its arm leads to the elbow.
const aim = (out: T.Quaternion, at: T.Vector3, up: T.Vector3 | V, e: V) => {
  if (Array.isArray(up)) ay.set(...up)
  else ay.copy(up)
  ay.normalize()
  az.set(...e).sub(at)
  az.addScaledVector(ay, -az.dot(ay)).normalize()
  ax.crossVectors(ay, az)
  return out.setFromRotationMatrix(m1.makeBasis(ax, ay, az))
}
const mirrored = (e: V): V => [-e[0], e[1], e[2]]
class Arm {
  group = new T.Group()
  glove: T.Mesh
  at = new T.Vector3(0, -0.8, 0)
  turn = new T.Quaternion()
  grip: Grip | '' = ''
  constructor(
    material: T.Material,
    readonly left: boolean,
  ) {
    this.glove = new T.Mesh(sculpture('hand/open'), material)
    if (left) this.glove.scale.x = -1
    this.group.add(this.glove)
  }
  pose(g: Grip) {
    if (g === this.grip) return
    this.grip = g
    this.glove.geometry = sculpture('hand/' + g)
  }
  to(at: T.Vector3, turn: T.Quaternion, k: number) {
    this.at.lerp(at, k)
    this.turn.slerp(turn, k)
    this.group.position.copy(this.at)
    this.group.quaternion.copy(this.turn)
  }
}
export class Hands {
  root = new T.Group()
  tool: T.Mesh
  private right: Arm
  private left: Arm
  private sleeve: T.MeshStandardMaterial
  private gear: T.MeshStandardMaterial
  private shown = ''
  private next = ''
  private raise = 1 // 1 is out of sight
  private sway = new T.Vector2()
  private bounce = 0
  private drop = 0
  private yaw = 0
  private pitch = 0
  private gesture = { k: '', t: 9 }
  private near = 0
  constructor(tint: number) {
    this.sleeve = surface({ tint, wet: 0.5 })
    this.gear = surface({ wet: 0.45 })
    this.right = new Arm(this.sleeve, false)
    this.left = new Arm(this.sleeve, true)
    this.tool = new T.Mesh(tools(''), this.gear)
    this.right.group.add(this.tool)
    this.root.add(this.right.group, this.left.group)
    this.root.traverse((o) => (o.frustumCulled = false))
  }
  // Something short the hands do once: lamp, mark, throw, eat, mask.
  do(k: 'lamp' | 'mark' | 'throw' | 'eat' | 'mask' | 'flash' | 'land') {
    if (k === 'land') this.drop = 1
    else this.gesture = { k, t: 0 }
  }
  get busy() {
    return this.gesture.t < 0.7 ? this.gesture.k : ''
  }
  update(d: Doing, dt: number, t: number) {
    // The lamp sits above the eyes and would burn the hands white
    const shade = clamp(2.4 / (d.light + 0.4), 0.02, 1),
      fill = Math.min(1, d.light / 8) * 0.5
    this.sleeve.userData.u.shade.value = this.gear.userData.u.shade.value = shade
    this.sleeve.userData.u.fill.value = this.gear.userData.u.fill.value = fill
    const g = this.gesture
    g.t += dt
    const sight = d.act === 'sight',
      want = d.boom
        ? 'dynamite'
        : d.act === 'battery'
          ? 'battery'
          : sight
            ? d.photo
              ? 'camera'
              : 'brush'
            : d.act === 'heal' || d.act === 'self'
              ? 'medkit'
              : g.k === 'eat' && g.t < 1
                ? 'ration'
                : g.k === 'mask' && g.t < 0.9
                  ? 'mask'
                  : d.hand
    if (want !== this.shown) this.next = want
    // Down with the old one, up with the new one
    const down = d.hide || this.next !== ''
    this.raise = clamp(this.raise + (down ? dt * 7 : -dt * 4.2), 0, 1)
    if (this.next && this.raise >= 1) {
      this.shown = this.next
      this.next = ''
      this.tool.geometry = tools(this.shown as Hand)
      const k = holds[this.shown as Hand].tool
      this.tool.position.set(...(k?.at ?? ([0, 0, 0] as V)))
      this.tool.rotation.set(...(k?.turn ?? ([0, 0, 0] as V)))
    }
    this.root.visible = this.raise < 1
    const h = holds[(this.shown || 'hands') as Hand],
      motion = d.calm ? 0.25 : 1
    // Heavy things lag behind the eyes
    const turned = Math.atan2(Math.sin(d.yaw - this.yaw), Math.cos(d.yaw - this.yaw)),
      tilted = d.pitch - this.pitch
    this.yaw = d.yaw
    this.pitch = d.pitch
    this.sway.x = clamp((this.sway.x + turned * 0.35) * Math.exp(-dt * 9), -0.09, 0.09)
    this.sway.y = clamp((this.sway.y - tilted * 0.3) * Math.exp(-dt * 9), -0.07, 0.07)
    this.bounce += (clamp(d.speed / 5, 0, 1) * (d.air ? 0 : 1) - this.bounce) * Math.min(1, dt * 7)
    this.drop *= Math.exp(-dt * 7)
    this.near += (clamp((0.78 - d.wall) / 0.45, 0, 1) - this.near) * Math.min(1, dt * 10)
    const step = this.bounce * motion,
      s = Math.sin(d.walk),
      c = Math.cos(d.walk),
      breath = Math.sin(t * 1.5) * 0.004 * motion,
      run = d.run ? step : 0
    const at = new T.Vector3(...h.at),
      turn = new T.Vector3(),
      tip = new T.Vector3(...h.up)
    const two = h.left?.on
    at.x += this.sway.x * 0.55 + c * 0.014 * step - clamp(d.steer, -1, 1) * 0.008
    at.y +=
      this.sway.y * 0.5 + breath - Math.abs(s) * 0.02 * step - this.drop * 0.07 - run * 0.05 - this.near * 0.1
    at.z += this.near * 0.1 + d.low * 0.03
    turn.x += -this.sway.y * 0.9 + breath * 3 + s * 0.02 * step - run * 0.35
    turn.y += this.sway.x * 1.3
    turn.z += this.sway.x * 0.7 - c * 0.03 * step
    let quick = 20,
      tilt = this.near * (this.shown === 'hands' ? 0 : 0.55), // strokes turn the tool, the arm follows from the elbow
      roll = 0
    // ---- strokes
    const long = d.hand === 'pick' ? 0.56 : 0.34,
      q = d.swing / long
    if (q < 1 && !d.act && !d.boom) {
      quick = 38
      if (d.hand === 'pick') {
        // Up and back over the shoulder, then all the weight into the rock
        const up = q < 0.34 ? Math.sin((q / 0.34) * 1.5708) : 0,
          hit =
            q >= 0.34
              ? Math.sin(Math.min(1, (q - 0.34) / 0.2) * 1.5708) * (1 - Math.max(0, (q - 0.62) / 0.38))
              : 0
        at.y += up * 0.16 - hit * 0.06
        at.z += up * 0.1 - hit * 0.16
        at.x += up * 0.05 - hit * 0.1
        tilt = up * 0.7 - hit * 1.3
        roll = hit * 0.3
      } else if (d.hand === 'knife') {
        const go = Math.sin(Math.min(1, q * 1.5) * Math.PI)
        at.z -= go * 0.24
        at.x -= go * 0.1
        at.y += go * 0.05
        tilt = -go * 0.45
      } else if (d.hand === 'hands') {
        const go = Math.sin(Math.min(1, q * 1.3) * Math.PI)
        at.set(at.x - go * 0.14, at.y + go * 0.16, at.z - go * 0.2)
        tilt = -go * 0.6
      }
    }
    if (g.k === 'throw' && g.t < 0.4) {
      const u = g.t / 0.4
      quick = 34
      at.y += u < 0.4 ? u * 0.5 : 0.2 - (u - 0.4) * 0.5
      at.z += u < 0.4 ? 0.1 : -0.3 * Math.sin(((u - 0.4) / 0.6) * Math.PI)
      tilt = u < 0.4 ? 0.8 : -0.9
    }
    // ---- work
    const w = Math.sin(t * 9)
    // A hand that shares the handle has no place of its own
    const loose = h.left && !two ? h.left : rest,
      left = new T.Vector3(...loose.at),
      lup = new T.Vector3(...loose.up),
      lturn = new T.Vector3()
    let grip = loose.grip,
      busy = !!h.left && !two
    if (d.act === 'check' || d.act === 'test') {
      // Hold it up, turn it over, run a thumb along it
      at.set(0.1, -0.13, -0.38)
      tip.set(-0.25 + Math.sin(t * 1.3) * 0.25, 0.9, -0.25 + Math.sin(t * 1.8) * 0.4)
      left.set(-0.06 + Math.sin(t * 2.6) * 0.03, -0.12 + Math.cos(t * 2.1) * 0.03, -0.4)
      lup.set(0.5, 0.35, -0.75)
      grip = 'pinch'
      busy = true
    } else if (d.act === 'heal' || d.act === 'self' || d.act === 'friend') {
      left.set(-0.1 + w * 0.05, -0.2 + Math.cos(t * 9) * 0.03, -0.42)
      lup.set(0.6, 0.3, -0.72)
      grip = 'pinch'
      busy = true
      if (d.act === 'friend') {
        at.set(0.15 - w * 0.03, -0.24, -0.46)
        tip.set(-0.8, 0.5, 0.1)
      }
    } else if (d.act === 'battery') {
      // Both hands at the headlamp
      const u = 0.5 + Math.sin(t * 2.4) * 0.5
      at.set(0.11, -0.14 + u * 0.13, -0.3)
      left.set(-0.13, 0.05 + w * 0.008, -0.27)
      lup.set(0.5, 0.45, -0.72)
      grip = 'pinch'
      busy = true
    } else if (sight && !d.photo) {
      at.x += Math.sin(t * 8) * 0.055
      at.y += Math.sin(t * 2.3) * 0.03
      turn.z += Math.sin(t * 8) * 0.3
    } else if (d.act && d.act !== 'mine' && d.act !== 'helped' && !sight) {
      // Pulling, tying, lifting
      left.set(-0.13, -0.22 + w * 0.05, -0.42 - w * 0.03)
      lup.set(0.3, 0.6, -0.72)
      at.set(0.14, -0.22 - w * 0.05, -0.42 + w * 0.03)
      tip.set(-0.3, 0.9, 0)
      grip = 'grip'
      busy = true
    }
    if (g.k === 'flash' && g.t < 0.25) at.z += 0.012
    if (g.k === 'lamp' && g.t < 0.34) {
      // Two fingers to the switch on the helmet
      left.set(-0.1, 0.02, -0.22)
      lup.set(0.6, 0.45, -0.65)
      grip = 'pinch'
      busy = true
    } else if (g.k === 'mark' && g.t < 0.6) {
      left.set(-0.02 + Math.sin(g.t * 16) * 0.05, -0.05 - g.t * 0.1, -0.46)
      lup.set(0.5, 0.35, -0.75)
      grip = 'pinch'
      busy = true
    } else if ((g.k === 'eat' || g.k === 'mask') && g.t < 0.9) {
      const u = Math.sin(Math.min(1, g.t / 0.9) * Math.PI)
      at.lerp(v1.set(0.03, -0.1, -0.16), u)
      turn.x += u * 0.7
      if (g.k === 'mask') {
        left.set(-0.08, -0.12, -0.2)
        lup.set(0.45, 0.45, -0.75)
        grip = 'pinch'
        busy = true
      }
    }
    if (d.boom) {
      at.y += 0.03 + Math.sin(t * 31) * 0.004
      turn.z += Math.sin(t * 27) * 0.03
    }
    // ---- free hands swim and crawl
    const free = !d.act && (this.shown === 'hands' || (!two && !busy))
    if (d.swim && !d.act) {
      const u = t * (1.6 + Math.min(1, d.speed) * 1.4),
        reach = Math.max(0, Math.sin(u)),
        pull = Math.sin(u + 1.2)
      left.set(-0.18 - Math.max(0, -pull) * 0.24, -0.2 + reach * 0.06, -0.38 - reach * 0.22)
      lup.set(0.95, 0.25 + Math.max(0, -pull) * 0.5, 0.1)
      grip = 'open'
      busy = true
      if (this.shown === 'hands') {
        at.set(-left.x, left.y, left.z)
        tip.set(-lup.x, lup.y, lup.z)
      }
    } else if (d.low > 0.2 && free) {
      // On all fours the hands feel the way
      const u = Math.sin(d.walk),
        k = Math.min(1, d.low * 1.4) * (0.35 + step)
      left.set(-0.2, -0.3 + Math.max(0, u) * 0.07 * k, -0.42 - u * 0.13 * k)
      lup.set(0.95, 0.15, 0.15 - Math.max(0, u) * 0.3)
      grip = 'open'
      busy = true
      if (this.shown === 'hands') {
        at.set(0.2, -0.3 + Math.max(0, -u) * 0.07 * k, -0.42 + u * 0.13 * k)
        tip.set(-0.95, 0.15, 0.15 - Math.max(0, -u) * 0.3)
      }
    } else if (!busy) left.y -= 0.1
    else if (!two) {
      left.x += this.sway.x * 0.55 - c * 0.014 * step
      left.y +=
        this.sway.y * 0.5 +
        breath -
        Math.abs(c) * 0.02 * step -
        this.drop * 0.07 -
        (this.shown === 'hands' ? run * 0.03 : 0)
      left.z += this.near * 0.1
      if (this.shown === 'hands') {
        // Arms swing while walking
        left.z += s * 0.07 * step
        at.z -= s * 0.07 * step
      }
    }
    // Out of sight is below and a little closer
    const out = this.raise * this.raise * 0.42
    at.y -= out
    at.z += out * 0.3
    turn.x -= out * 1.3
    const k = 1 - Math.exp(-dt * quick)
    this.right.pose(h.grip)
    tip.applyAxisAngle(v1.set(1, 0, 0), tilt).applyAxisAngle(v1.set(0, 0, 1), roll)
    const arm = h.elbow ?? elbow,
      other = h.left?.elbow ?? mirrored(elbow)
    this.right.to(at, aim(q2, at, tip, arm).premultiply(q1.setFromEuler(e1.set(turn.x, turn.y, turn.z))), k)
    if (this.shown === 'camera') {
      // The screen faces you whatever the wrist does
      this.tool.quaternion.copy(this.right.turn).invert()
      this.tool.position.set(...holds.camera.tool!.at).applyQuaternion(this.tool.quaternion)
    }
    if (
      two &&
      !d.act &&
      !(g.k === 'lamp' && g.t < 0.34) &&
      !(g.k === 'mark' && g.t < 0.6) &&
      !(d.swim || d.low > 0.9)
    ) {
      // Glued to the handle. It slides down when the head comes down.
      this.left.pose(h.left!.grip)
      const slide = q < 1 ? Math.min(1, q * 3) * (1 - Math.max(0, q - 0.7) / 0.3) * 0.09 : 0
      const handle = new T.Vector3(0, 1, 0).applyQuaternion(this.right.turn)
      v1.copy(this.right.at).addScaledVector(handle, h.left!.at[1] - slide)
      aim(q2, v1, handle, other)
      this.left.to(v1, q2, 1 - Math.exp(-dt * 45))
    } else {
      this.left.pose(grip)
      this.left.to(
        left.setY(left.y - out),
        aim(q2, left, lup, other).premultiply(q1.setFromEuler(e1.set(lturn.x, lturn.y, lturn.z))),
        1 - Math.exp(-dt * 16),
      )
    }
  }
  // A point of the tool in the world, for sparks and light.
  point(out: T.Vector3, x: number, y: number, z: number) {
    return out.set(x, y, z).applyMatrix4(this.tool.matrixWorld)
  }
  color(tint: T.ColorRepresentation) {
    this.sleeve.userData.u.tint.value.set(tint)
  }
  get material() {
    return this.sleeve
  }
  dispose() {
    this.sleeve.dispose()
    this.gear.dispose()
  }
}
// Both gloves on a rope, one above the other.
export class Climb {
  hands: T.Mesh[]
  constructor(scene: T.Object3D, material: T.Material) {
    this.hands = [0, 1].map((i) => {
      const m = new T.Mesh(sculpture('hand/grip'), material)
      m.visible = m.frustumCulled = false
      m.scale.x = i ? 1 : -1
      scene.add(m)
      return m
    })
  }
  // `phase` runs with the climb. One hand holds while the other reaches.
  update(
    on: boolean,
    x: number,
    y: number,
    z: number,
    yaw: number,
    phase: number,
    way: number,
    eye: T.Object3D,
  ) {
    this.hands.forEach((g, i) => {
      g.visible = on
      if (!on) return
      const k = phase + i * 0.5,
        part = k - Math.floor(k),
        hold = part < 0.68,
        u = hold ? part / 0.68 : (part - 0.68) / 0.32,
        high = way ? (hold ? 0.13 - u * 0.3 : -0.17 + u * u * (3 - 2 * u) * 0.3) * way : i ? 0.07 : -0.1,
        off = hold || !way ? 0 : Math.sin(u * Math.PI) * 0.05,
        side = i ? 1 : -1,
        c = Math.cos(yaw),
        n = Math.sin(yaw)
      g.position.set(x + c * side * off + n * off * 0.6, y + high, z - n * side * off + c * off * 0.6)
      // The elbow hangs beside the chest. The fist closes around the rope and the wrist takes the rest.
      const e = v1
        .set(side * 0.34, -0.52, 0.04)
        .applyMatrix4(eye.matrixWorld)
        .toArray() as V
      v1.set(...e).sub(g.position)
      v1.y *= 0.55
      v1.normalize()
      const up = new T.Vector3(0, 1, 0).addScaledVector(v1, -v1.y)
      aim(g.quaternion, g.position, up, e)
    })
  }
}
