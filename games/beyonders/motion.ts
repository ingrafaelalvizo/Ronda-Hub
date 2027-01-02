// Procedural animation. Bones are solved in model space (feet at the origin, facing -z) from gait, two-bone IK and keyed
// weapon poses. Nothing here allocates per frame.
import * as T from 'three'
import type { Tool } from './data'
import type { Look } from './look'
import { pieces } from './outfit-gear'
import { B, bind, body, names, type P3 } from './rig'
import { clips, length, mix, O, poses, read, size, type ClipName, type Stance } from './stance'

export type Act =
  | 'none'
  | 'swing1'
  | 'swing2'
  | 'swing3'
  | 'block'
  | 'push'
  | 'freeze'
  | 'lightning'
  | 'choke'
  | 'throw'
  | 'reload'
  | 'rocket'
  | 'flame'
  | 'whip'
  | 'stim'
  | 'interact'
  | 'hail'
  | 'cheer'
  | 'wave'
  | 'dance'
  | 'talk'
  | 'beam'
export type Pose = {
  speed: number // m/s
  dx: number // local move direction, -dz is forward
  dz: number
  air: boolean
  vy: number
  crouch: boolean
  pitch: number // up is positive
  drawn: boolean
  act: Act
  actT: number // seconds since the act began
  aim: boolean
  kick: number // 0..1 recoil
  sit: 'none' | 'chair' | 'bike' | 'turret'
  down: boolean
  held: 'none' | 'choke' | 'freeze' | 'whip' | 'cuffed'
  jet: boolean
  hurt: number
  dead?: boolean // with `down`: a limp body
  aid?: number // 0..1 while a friend helps them up
  rest?: 'none' | 'bench' | 'floor'
  seatY?: number // cushion height above the feet
  bare?: boolean // helmet off
  empty?: boolean // the weapon lies somewhere else
  stoop?: 'none' | 'kneel' | 'low' // what 'interact' reaches for: a body or something on the floor
  seeYaw?: number // somebody worth looking at, relative to the body
  seePitch?: number
  heat?: number // 0..1, how hot the gun is
  calm?: boolean // free to fidget, lean and lower the weapon
}
export const idle: Pose = {
  speed: 0,
  dx: 0,
  dz: -1,
  air: false,
  vy: 0,
  crouch: false,
  pitch: 0,
  drawn: false,
  act: 'none',
  actT: 0,
  aim: false,
  kick: 0,
  sit: 'none',
  down: false,
  held: 'none',
  jet: false,
  hurt: 0,
  dead: false,
  aid: 0,
  rest: 'none',
  bare: false,
  empty: false,
  stoop: 'none',
}
const V = () => new T.Vector3(),
  Q = () => new T.Quaternion()
const { clamp, lerp, smoothstep: ss } = T.MathUtils
const X = new T.Vector3(1, 0, 0),
  Y = new T.Vector3(0, 1, 0),
  Z = new T.Vector3(0, 0, 1)
const m4 = new T.Matrix4(),
  bx = V(),
  by = V(),
  bz = V(),
  dir = V(),
  elbow = V(),
  pole = V(),
  tmp = V(),
  tmp2 = V(),
  q1 = Q(),
  q2 = Q(),
  e1 = new T.Euler()
const near = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
export const basis = (x: T.Vector3, y: T.Vector3, z: T.Vector3, out: T.Quaternion) =>
  out.setFromRotationMatrix(m4.makeBasis(x, y, z))
const euler = (out: T.Quaternion, x: number, y: number, z: number, order: T.EulerOrder = 'YXZ') =>
  out.setFromEuler(e1.set(x, y, z, order))
// Turn from the weapon frame to the hand that holds its pistol grip.
const gunHold = Q().setFromAxisAngle(X, Math.PI / 2)
export type Chain = { pos: T.Vector3[]; quat: T.Quaternion[]; curl?: number[] }
const palm = (s: number): P3 => [-s * 0.024, -0.088, 0]
// Solves shoulder, elbow and wrist. `hint` is the side the elbow points to. Knees use flip = -1.
let low = -9 // floor for knees and elbows, only while a body sits or lies
function limb(
  c: Chain,
  a: number,
  b: number,
  end: T.Vector3,
  la: number,
  lb: number,
  hint: T.Vector3,
  flip = 1,
) {
  const from = c.pos[a]
  dir.copy(end).sub(from)
  const d = clamp(dir.length(), 0.08, (la + lb) * 0.992)
  dir.normalize()
  pole.copy(hint).addScaledVector(dir, -hint.dot(dir))
  if (pole.lengthSq() < 1e-5) pole.set(0, 0, 1).addScaledVector(dir, -dir.z)
  pole.normalize()
  const along = (la * la - lb * lb + d * d) / (2 * d),
    out = Math.sqrt(Math.max(0, la * la - along * along))
  // Near the floor the joint swings up around the line of the limb until it is clear.
  const need = (low - from.y - dir.y * along) / Math.max(out, 1e-4)
  if (pole.y < need) {
    bx.set(0, 1, 0).addScaledVector(dir, -dir.y)
    const top = bx.length()
    if (top > 0.05) {
      bx.divideScalar(top)
      const rise = Math.min(1, need / top)
      by.copy(pole).addScaledVector(bx, -pole.dot(bx))
      if (by.lengthSq() > 1e-6) by.normalize()
      pole
        .copy(bx)
        .multiplyScalar(rise)
        .addScaledVector(by, Math.sqrt(1 - rise * rise))
        .normalize()
    }
  }
  elbow.copy(from).addScaledVector(dir, along).addScaledVector(pole, out)
  c.pos[b].copy(elbow)
  // The hinge axis is the normal of the plane of the limb.
  bx.crossVectors(pole, dir).multiplyScalar(flip).normalize()
  by.copy(from).sub(elbow).normalize()
  bz.crossVectors(bx, by).normalize()
  basis(bx, by, bz, c.quat[a])
  tmp.copy(from).addScaledVector(dir, d)
  by.copy(elbow).sub(tmp).normalize()
  bz.crossVectors(bx, by).normalize()
  basis(bx, by, bz, c.quat[b])
  return tmp
}
// Puts a hand with a known orientation on a grip point, then solves the arm behind it.
export function reach(
  c: Chain,
  s: number,
  grip: T.Vector3,
  turn: T.Quaternion | null,
  hint: T.Vector3,
  curl: number,
  hold = 1,
) {
  const a = s < 0 ? B.armL : B.armR,
    b = a + 1,
    h = a + 2,
    p = palm(s)
  if (turn) {
    tmp2.set(p[0], p[1], p[2]).multiplyScalar(hold).applyQuaternion(turn)
    tmp2.subVectors(grip, tmp2)
    c.pos[h].copy(limb(c, a, b, tmp2, body.upper, body.fore, hint))
    c.quat[h].copy(turn)
    // Share part of the wrist twist with the forearm.
    bx.copy(X).applyQuaternion(turn)
    by.copy(Y).applyQuaternion(c.quat[b])
    bx.addScaledVector(by, -bx.dot(by))
    if (bx.lengthSq() > 0.05) {
      bx.normalize()
      tmp2.copy(X).applyQuaternion(c.quat[b])
      if (bx.dot(tmp2) > -0.3) {
        bx.add(tmp2).normalize()
        bz.crossVectors(bx, by).normalize()
        basis(bx, by, bz, c.quat[b])
      }
    }
  } else {
    c.pos[h].copy(limb(c, a, b, grip, body.upper, body.fore, hint))
    c.quat[h].copy(c.quat[b])
  }
  fingers(c, s, curl)
}
export function fingers(c: Chain, s: number, curl: number) {
  if (c.curl) c.curl[s < 0 ? 0 : 1] = curl
  const h = s < 0 ? B.handL : B.handR,
    f = s < 0 ? B.curlL : B.curlR
  c.pos[f].set(0, -0.088, 0).applyQuaternion(c.quat[h]).add(c.pos[h])
  c.quat[f].copy(c.quat[h]).multiply(q1.setFromAxisAngle(Z, -s * curl * 1.15))
  c.pos[f + 1].set(0, -0.04, 0).applyQuaternion(c.quat[f]).add(c.pos[f])
  c.quat[f + 1].copy(c.quat[f]).multiply(q1.setFromAxisAngle(Z, -s * curl * 1.3))
}
// Hand around a saber: the blade leaves on the thumb side and the wrist stays close to the forearm.
export function saberHand(blade: T.Vector3, from: T.Vector3, grip: T.Vector3, out: T.Quaternion) {
  bz.copy(blade).negate()
  by.copy(from).sub(grip)
  by.addScaledVector(bz, -by.dot(bz))
  if (by.lengthSq() < 1e-4) by.set(0, 1, 0).addScaledVector(bz, -bz.y)
  by.normalize()
  bx.crossVectors(by, bz)
  return basis(bx, by, bz, out)
}
// Open palm that faces `aim` with the fingers toward `up`.
export function palmHand(s: number, aim: T.Vector3, up: T.Vector3, out: T.Quaternion) {
  bx.copy(aim).multiplyScalar(-s)
  by.copy(up).negate()
  by.addScaledVector(bx, -by.dot(bx)).normalize()
  bz.crossVectors(bx, by)
  return basis(bx, by, bz, out)
}
// Keyed poses in the aim frame: grip position, blade direction, chest yaw and lean.
type Key = { t: number; g: P3; d: P3; yaw: number; lean: number }
const K = (t: number, g: P3, d: P3, yaw = 0, lean = 0): Key => ({ t, g, d, yaw, lean })
const guard = K(0, [0.05, -0.3, -0.31], [-0.28, 0.86, -0.42], -0.22)
const swings: Record<'swing1' | 'swing2' | 'swing3', Key[]> = {
  swing1: [
    K(0.06, [0.27, 0.13, -0.08], [0.5, 0.8, 0.45], -0.62, -0.04),
    K(0.15, [0.1, 0.02, -0.46], [0.3, 0.45, -0.85], -0.1, 0.12),
    K(0.22, [-0.14, -0.22, -0.4], [-0.72, -0.3, -0.62], 0.42, 0.2),
    K(0.32, [-0.27, -0.36, -0.16], [-0.72, -0.42, 0.52], 0.62, 0.16),
    K(0.5, guard.g, guard.d, -0.1),
  ],
  swing2: [
    K(0.06, [-0.28, -0.1, -0.14], [-0.66, 0.1, 0.74], 0.68, 0.02),
    K(0.15, [-0.1, -0.1, -0.46], [-0.6, 0.06, -0.8], 0.25, 0.12),
    K(0.22, [0.19, -0.1, -0.45], [0.72, 0.12, -0.68], -0.35, 0.12),
    K(0.32, [0.37, -0.06, -0.12], [0.72, 0.3, 0.62], -0.66, 0.06),
    K(0.5, guard.g, guard.d, -0.3),
  ],
  swing3: [
    K(0.08, [0.06, 0.27, 0.0], [-0.08, 0.3, 0.95], -0.25, -0.16),
    K(0.17, [0.03, 0.2, -0.36], [0, 0.86, -0.5], -0.08, 0.04),
    K(0.24, [0.0, -0.16, -0.54], [0, -0.05, -1], 0.06, 0.28),
    K(0.34, [-0.03, -0.42, -0.38], [-0.08, -0.72, -0.7], 0.12, 0.34),
    K(0.54, guard.g, guard.d, -0.1),
  ],
}
const grip = V(),
  blade = V()
let keyYaw = 0,
  keyLean = 0
function sample(keys: Key[], t: number) {
  let i = 0
  while (i < keys.length - 1 && keys[i].t < t) i++
  const b = keys[i],
    a = i ? keys[i - 1] : guard,
    from = i ? a.t : 0,
    u = clamp((t - from) / (b.t - from || 1), 0, 1),
    f = i === 0 ? 1 - (1 - u) ** 2 : u
  grip.set(lerp(a.g[0], b.g[0], f), lerp(a.g[1], b.g[1], f), lerp(a.g[2], b.g[2], f))
  blade.set(lerp(a.d[0], b.d[0], f), lerp(a.d[1], b.d[1], f), lerp(a.d[2], b.d[2], f)).normalize()
  keyYaw = lerp(a.yaw, b.yaw, f)
  keyLean = lerp(a.lean, b.lean, f)
}
const acting = (p: Pose, until: number) => p.actT < until
const offhand = new Set<Act>([
  'push',
  'freeze',
  'choke',
  'throw',
  'rocket',
  'flame',
  'whip',
  'stim',
  'interact',
  'hail',
  'lightning',
])
const hideWeapon = new Set<Act>(['lightning', 'cheer', 'dance', 'beam'])
// Act timing for short gestures: 0 to 1 and back.
const pulse = (t: number, up: number, hold: number, down: number) =>
  t < up ? ss(t, 0, up) : t < up + hold ? 1 : 1 - ss(t, up + hold, up + hold + down)

const oHand = [V(), V()],
  gripW = [V(), V()],
  bladeW = [V(), V()],
  origin = V(),
  aimQ = Q(),
  hint = V(),
  handQ = Q(),
  hold = V()
export type Kit2 = { tool: Tool | null; hilt: Look['hilt']; pivot: P3; back: number; thigh: boolean }
// Bones up to the feet form a chain. Transitions blend their joint angles, so limbs never stretch on the way.
const chained = 16,
  parent = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14]
const hinges = [B.foreL, B.foreR, B.handL, B.handR, B.shinL, B.shinR]
const touching = [B.footL, B.footR, B.shinL, B.shinR, B.handL, B.handR, B.foreL, B.foreR, B.head]
const one = Q(),
  qa = Q(),
  qb = Q(),
  qc = Q(),
  va = V(),
  vb = V(),
  aimV = V(),
  upV = V()
export type Mode = 'go' | 'limp' | ClipName
const dead = (m: Mode) => m === 'limp' || m === 'back' || m === 'front' || m === 'side'
// Movement of the whole body since the last frame, in its own frame. Keeps planted feet where they are.
export type Go = { x: number; z: number; yaw: number }
const still: Go = { x: 0, z: 0, yaw: 0 }
const slow = new Set<Act>(['wave', 'cheer', 'talk', 'hail', 'dance', 'stim', 'beam'])
const fidgets = ['cross', 'hip', 'neck', 'wrist', 'belt'] as const
export class Motion implements Chain {
  pos = names.map((n) => V().fromArray(bind[n]))
  quat = names.map(() => Q())
  curl = [0.5, 0.5]
  bodyPos = V()
  bodyQuat = Q()
  draw = 0 // 0 stowed, 1 in hand
  ignite = 0
  lit = false
  mode: Mode = 'go'
  cap = 0 // helmet: 0 on the head, 1 on the belt
  rise = [0, 0] // floor under each foot, from the root
  fine = true // near enough to care about planted feet and fingers
  back = 0 // distance to a wall behind, for leaning
  private clock = 0 // place in the clip of the current mode
  private s: Stance = new Float32Array(size)
  private pick = [0, 0] // idle variants of a seat: from, to
  private fade = 1
  private vary = 6
  private crawl = 0
  private drag = 0
  private plea = 0
  private fresh = true
  private sit: Pose['sit'] = 'none'
  // Inertial blending
  private lastP = V()
  private lastQ = Array.from({ length: chained }, () => Q())
  private gapP = V()
  private gapQ = Array.from({ length: chained }, () => Q())
  private since = 9
  private span = 0.01
  private ask = 0
  private bent = hinges.map(V)
  private code = [0, 0]
  private codes = [0, 0]
  private weapP = [V(), V()]
  private weapQ = [Q(), Q()]
  private weapIn = [false, false]
  private weapT = [9, 9]
  private held = [false, false]
  private lead = -1 // which foot is in front: -1 left, 1 right
  private lunge = 0
  offhand = 1 // light of the second saber, out while that hand does something else
  left = false // which pistol fired last
  private phase = Math.random()
  private sp = 0
  private mx = 0
  private mz = -1
  private ax = 0
  private az = 0
  private vx = 0
  private vz = 0
  private crouch = 0
  private air = 0
  private fall = 0
  private land = 0
  private seat = 0
  private lift = 0
  private aim = 0
  private rest = 9 // seconds since the last shot
  private kick = 0
  private twist = 0
  private bend = 0
  private blink = 1 + Math.random() * 3
  private glance = 0
  private gaze = 0
  private dipped = 0
  private gazeTo = 0
  private seed = Math.random() * 50
  private weight = Math.random() < 0.5 ? -1 : 1
  private shift = 0
  private shiftIn = Math.random() * 5
  private fidget = -1
  private fidgetW = 0
  private fidgetIn = 2 + Math.random() * 9
  private easy = 0
  // Flinch: pitch, yaw and roll of the chest after a hit
  private jolt = [0, 0, 0]
  private joltV = [0, 0, 0]
  private hurt = 0
  private blow = [0, 1] // where the next hit pushes
  private capeA = [0.05, 0.08, 0.1]
  private capeV = [0, 0, 0]
  private capeS = [0, 0, 0]
  private capeW = [0, 0, 0]
  private tail = [0, 0]
  private tailV = [0, 0]
  private g = [V().set(0.1, -0.3, -0.3), V().set(-0.1, -0.3, -0.3)] // smoothed weapon poses in the aim frame
  private d = [V().set(0, 1, 0), V().set(0, 1, 0)]
  private feet = [V(), V()]
  private tilt = [0, 0]
  // Planted feet
  private sole = [V(), V()]
  private slip = [V(), V()]
  private slipYaw = [0, 0]
  private stride = [0, 0] // progress of a small step, 0 for none
  private from = [V(), V()]
  private fromYaw = [0, 0]
  private idleFor = 0
  private ground = [0, 0]
  private w = { walk: 0, run: 0, gesture: false, swing: false }
  wide = 1 // shoulder width from the build

  // ---- States ----
  get busy() {
    return this.mode !== 'go'
  }
  // A fallen body at rest.
  get done() {
    return dead(this.mode) && this.mode !== 'limp' && this.clock > 1.4
  }
  // Starts a blend from what was on screen in the last frame.
  blend(span: number) {
    this.ask = Math.max(this.ask, span)
  }
  // Without any transition: a new place, or the first time anybody sees this body.
  snap() {
    this.fresh = true
    this.since = 9
    this.ask = 0
    for (const o of this.slip) o.set(0, 0, 0)
  }
  private enter(mode: Mode, at = 0, span = 0.22) {
    this.mode = mode
    this.clock = at
    this.pick[0] = this.pick[1] = 0
    this.fade = 1
    this.away.set(0, 0, 0)
    this.vary = 4 + Math.random() * 7
    this.blend(span)
  }
  // Somebody died without a ragdoll to spare.
  drop(which: 'back' | 'front' | 'side') {
    this.enter(which, this.mode === 'down' || this.mode === 'floor' ? 0.5 : 0)
  }
  limp() {
    this.mode = 'limp'
    this.held[0] = this.held[1] = false
  }
  // Direction of a hit, in the frame of the body.
  hit(x: number, z: number) {
    this.blow[0] = x
    this.blow[1] = z
  }
  // Hands of a ragdoll go slack.
  slack(dt: number) {
    for (let i = 0; i < 2; i++) fingers(this, i ? 1 : -1, this.curl[i] + (0.42 - this.curl[i]) * near(5, dt))
  }
  get pace() {
    return this.sp
  }
  private choose(p: Pose, dt: number) {
    const was = this.mode
    if (p.dead && p.down) {
      if (!dead(was)) this.drop('back')
      this.clock += dt
      return
    }
    const want: Mode = p.down
      ? 'down'
      : p.rest && p.rest !== 'none'
        ? p.rest
        : p.sit !== 'none' || p.held !== 'none' || p.air || p.jet
          ? 'go'
          : p.stoop && p.stoop !== 'none'
            ? p.stoop
            : this.back && p.speed < 0.1 && !p.drawn
              ? 'lean'
              : 'go'
    if (this.fresh && want !== 'go') return this.enter(want, 99, 0)
    if (want === was) {
      this.clock = Math.min(this.clock + dt, 99)
      if (was !== 'go' && this.clock - dt > length(clips[was as ClipName])) return
      return
    }
    if (was === 'go') return this.enter(want, 0, 0.26)
    if (dead(was)) {
      // A new life starts on both feet.
      this.mode = want
      this.clock = 99
      return this.snap()
    }
    if (want !== 'go') {
      const start =
        want === 'down' ? (was === 'bench' || was === 'kneel' ? 0.3 : was === 'floor' ? 0.6 : 0) : 0
      return this.enter(want, start, 0.34)
    }
    if (p.air || p.jet || p.held !== 'none' || p.sit !== 'none') return this.enter('go', 0, 0.3)
    if (was === 'down') return this.enter('rise', this.clock < 0.5 ? 0.85 : 0, 0.3)
    if (was === 'rise') {
      this.clock += dt * (p.speed > 0.5 ? 1.5 : 1)
      if (this.clock >= length(clips.rise) - (p.speed > 0.5 ? 0.3 : 0.05)) this.enter('go', 0, 0.3)
      return
    }
    const long = length(clips[was as ClipName])
    if (this.clock > long) {
      if (this.pick[1] || this.fade < 1) this.blend(0.5)
      this.clock = long
      this.pick[0] = this.pick[1] = 0
      this.fade = 1
    }
    this.clock -= dt * (p.speed > 0.5 ? 2.2 : 1.1)
    if (this.clock <= (p.speed > 0.5 ? long * 0.3 : 0)) this.enter('go', 0, 0.28)
  }

  update(p: Pose, dt: number, t: number, k: Kit2, scale: number, yawRate: number, go: Go = still) {
    if (p.held === 'freeze') return // stasis keeps the exact pose
    const time = t + this.seed
    this.choose(p, dt)
    const loco = this.mode === 'go'
    if (p.sit !== this.sit) {
      this.sit = p.sit
      this.blend(0.34)
    }
    this.signals(p, dt, k, loco, scale)
    if (loco) this.walk(p, dt, time, k, yawRate, go)
    else this.rested(p, dt, time, scale, go)
    this.helmet(p, dt)
    for (let i = 0; i < 2; i++)
      if (this.code[i] !== this.codes[i]) {
        this.code[i] = this.codes[i]
        this.blend(slow.has(p.act) ? 0.34 : 0.23)
      }
    // Knees and elbows that find a shorter way around swing over instead of snapping.
    const fast = 0.13 * Math.max(1, dt * 60)
    for (let i = 0; i < hinges.length; i++) {
      const at = this.pos[hinges[i]]
      if (i < 4 ? !this.w.swing || !loco : !loco)
        if (at.distanceToSquared(this.bent[i]) > fast * fast) this.blend(0.26)
      this.bent[i].copy(at)
    }
    this.inertia(dt)
    this.finish(p, dt, time, k, yawRate, loco)
  }
  // Values that run on in every state.
  private signals(p: Pose, dt: number, k: Kit2, loco: boolean, scale: number) {
    const moving = loco && p.sit === 'none' && p.held !== 'choke' ? p.speed / scale : 0
    if (moving > 0.6 && this.sp < 0.12 && !p.air) this.blend(0.24)
    this.sp += (moving - this.sp) * near(moving > this.sp ? 14 : 11, dt)
    const turnIn = near(12, dt)
    this.mx += (p.dx - this.mx) * turnIn
    this.mz += (p.dz - this.mz) * turnIn
    // Acceleration leans the body into a start and back into a stop.
    const vx = this.mx * this.sp,
      vz = this.mz * this.sp,
      q = near(9, dt)
    this.ax += (clamp((vx - this.vx) / dt, -30, 30) - this.ax) * q
    this.az += (clamp((vz - this.vz) / dt, -30, 30) - this.az) * q
    this.vx = vx
    this.vz = vz
    this.crouch += ((p.crouch ? 1 : 0) - this.crouch) * near(13, dt)
    const airborne = loco && p.air && p.sit === 'none'
    if (!airborne && this.air > 0.6) this.land = Math.min(1, 0.35 + Math.abs(this.fall) * 0.06)
    this.air += ((airborne ? 1 : 0) - this.air) * near(airborne ? 15 : 20, dt)
    this.fall += (p.vy - this.fall) * near(10, dt)
    this.land *= Math.exp(-dt * 7.5)
    this.seat = p.sit === 'none' ? 0 : 1
    this.lift += ((p.held === 'choke' ? 1 : 0) - this.lift) * near(8, dt)
    this.rest = p.kick > 0.05 || p.aim ? 0 : this.rest + dt
    if (p.kick > this.kick + 0.25) this.left = !this.left
    this.kick += (p.kick - this.kick) * near(p.kick > this.kick ? 70 : 18, dt)
    const stow =
      !loco ||
      hideWeapon.has(p.act) ||
      p.down ||
      p.held !== 'none' ||
      p.sit === 'chair' ||
      p.sit === 'turret' ||
      p.sit === 'bike' ||
      (this.cap > 0 && this.cap < 1) ||
      !k.tool
    const out = p.drawn && !stow
    this.draw = this.fresh
      ? out
        ? 1
        : 0
      : clamp(this.draw + (out ? dt : -dt) * (k.tool === 'saber' ? 4.6 : 3.6), 0, 1)
    this.lit = k.tool === 'saber' && out && this.draw > 0.62
    this.ignite = clamp(this.ignite + (this.lit ? dt * 6 : -dt * 7), 0, 1)
    this.offhand += ((offhand.has(p.act) ? 0 : 1) - this.offhand) * near(20, dt)
    this.aim += ((p.aim ? 1 : 0) - this.aim) * near(16, dt)
    this.easy +=
      ((p.calm && this.rest > 4 && k.tool !== 'saber' && p.act === 'none' && this.sp < 2.4 ? 1 : 0) -
        this.easy) *
      near(this.rest < 0.1 ? 26 : 3.5, dt)
    // Flinch
    if (p.hurt > this.hurt + 0.3) {
      const [x, z] = this.blow
      this.joltV[0] += z * (3.6 + Math.random() * 1.6)
      this.joltV[1] += (Math.random() - 0.5) * 9
      this.joltV[2] -= x * 4 + (Math.random() - 0.5) * 3
      this.blow[0] = 0
      this.blow[1] = 1
    }
    this.hurt = p.hurt
    const step = Math.min(dt, 0.033)
    for (let i = 0; i < 3; i++) {
      this.joltV[i] += (-this.jolt[i] * 190 - this.joltV[i] * 17) * step
      this.jolt[i] += this.joltV[i] * step
    }
    // Eyes follow somebody near, or wander a little when nothing happens.
    this.glance -= dt
    if (this.glance < 0) {
      this.glance = 1.2 + Math.random() * 4.5
      this.gazeTo = (Math.random() - 0.5) * (Math.random() < 0.3 ? 1.7 : 0.8)
      this.dipped = (Math.random() - 0.6) * 0.16
    }
    const see = p.seeYaw !== undefined && Math.abs(p.seeYaw) < 1.75
    this.gaze += ((see ? clamp(p.seeYaw!, -1.15, 1.15) : this.gazeTo) - this.gaze) * near(see ? 6.5 : 5, dt)
    this.nod += ((see ? clamp(p.seePitch ?? 0, -0.5, 0.5) : this.dipped) - this.nod) * near(5, dt)
  }
  private nod = 0
  // ---- On the feet ----
  private walk(p: Pose, dt: number, time: number, k: Kit2, yawRate: number, go: Go) {
    const { pos, quat } = this
    const v = this.sp,
      walk = ss(v, 0.15, 0.9),
      run = ss(v, 3.2, 7.2)
    // ---- Gait ----
    const cycle = (0.62 + 0.19 * Math.min(v, 4) + 0.1 * Math.max(0, v - 4)) * (1 + this.crouch * 0.25)
    if (v > 0.1) this.phase = (this.phase + dt * cycle) % 1
    const duty = lerp(0.6, 0.26, run),
      stride = Math.min(lerp(0.34, 0.56, run), (v * duty) / cycle / 2) * (1 - this.crouch * 0.2)
    let face = Math.atan2(-this.mx, -this.mz)
    if (Math.abs(face) > 1.85) face -= Math.sign(face) * Math.PI
    const hipYaw = clamp(face * 0.62, -0.75, 0.75) * walk,
      ml = Math.hypot(this.mx, this.mz) || 1,
      ux = this.mx / ml,
      uz = this.mz / ml
    const ready = Math.max(this.draw * (1 - this.easy * 0.6), this.aim),
      spread = lerp(lerp(0.1, 0.16, ready), lerp(0.1, 0.045, run), walk),
      stagger = lerp(lerp(0.03, 0.13, ready), 0, walk),
      idling = (1 - walk) * (1 - this.air) * (1 - this.seat)
    // Each cut steps through with the other foot and drops the weight onto it.
    const cut =
        k.tool === 'saber' && this.draw > 0.5
          ? { swing1: 1, swing2: -1, swing3: 1.25 }[p.act as 'swing1']
          : undefined,
      front = cut ?? (this.lunge > 0.25 ? this.lead : -1),
      going = Math.min(1, Math.abs(front - this.lead))
    this.lead += (front - this.lead) * near(cut ? 17 : 9, dt)
    this.lunge +=
      ((cut && p.actT > 0.05 && p.actT < 0.36 ? Math.abs(cut) : 0) - this.lunge) * near(cut ? 15 : 7, dt)
    const deep = this.lunge * (1 - walk) * (1 - this.air)
    // The weight wanders from one leg to the other.
    this.shiftIn -= dt
    if (this.shiftIn < 0) {
      this.shiftIn = 4 + Math.random() * 8
      this.weight = Math.random() < 0.2 ? 0 : -Math.sign(this.weight || Math.random() - 0.5)
    }
    this.shift += (this.weight * (1 - ready * 0.85) * idling - this.shift) * near(walk > 0.1 ? 8 : 2.1, dt)
    let back = 0
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1,
        u = (this.phase + (i ? 0.5 : 0)) % 1,
        f = this.feet[i]
      let along: number,
        up = 0,
        tip: number
      if (u < duty) {
        const a = u / duty
        along = lerp(1, -1, a)
        tip = a < 0.18 ? (0.18 - a) * 1.9 : -ss(a, 0.55, 1) * lerp(0.5, 0.8, run)
      } else {
        const a = (u - duty) / (1 - duty)
        along = lerp(-1, 1, ss(a, 0, 0.92))
        up = Math.sin(Math.PI * a ** 0.72) * lerp(0.1, 0.34, run)
        tip = lerp(lerp(-0.5, -1.15, run), 0.34, ss(a, 0.1, 0.95))
      }
      up += Math.max(0, -tip) * 0.13 * (u < duty ? 1 : 0.4)
      const cy = Math.cos(hipYaw),
        sy = Math.sin(hipYaw),
        // The free leg of a relaxed stance rests a little forward and out.
        ease = Math.max(0, -s * this.shift),
        x = s * (spread + ease * 0.035),
        z = -s * this.lead * (stagger + deep * 0.15) - ease * 0.07
      f.set(
        x * cy + z * sy + ux * along * stride * walk,
        up * walk + (s * front > 0 ? going * 0.07 * (1 - walk) : 0),
        -x * sy + z * cy + uz * along * stride * walk,
      )
      this.tilt[i] = tip * walk * (this.mz > 0.3 ? -0.5 : 1) - (s * this.lead < 0 ? deep * 0.5 : 0)
      if (s * this.lead < 0) f.y += deep * 0.05
      if (this.fine) this.plant(i, u < duty, walk, dt, go)
      back = Math.max(back, f.z)
    }
    const mid = this.phase - duty / 2,
      bounce = Math.cos(4 * Math.PI * mid)
    const breath = Math.sin(time * 1.55)
    const hips = pos[B.hips],
      low = this.fine ? Math.min(this.ground[0], this.ground[1]) : 0
    hips.set(
      Math.sin(2 * Math.PI * mid) * 0.018 * walk * (1 - run * 0.7) +
        this.shift * 0.042 +
        (this.slip[0].x + this.slip[1].x) * 0.3 +
        Math.sin(time * 0.55) * 0.006 * idling,
      body.hip -
        0.01 -
        ready * 0.03 -
        Math.abs(this.shift) * 0.008 +
        bounce * lerp(0.017, -0.042, run) * walk -
        walk * (1 - run) * 0.012 -
        run * 0.045 -
        this.crouch * 0.34 -
        this.land * 0.24 -
        deep * 0.075 +
        low * 0.92 +
        breath * 0.0022,
      run * 0.02 - deep * 0.1 + (this.slip[0].z + this.slip[1].z) * 0.3,
    )
    // ---- Jump, seat, lift ----
    if (this.air > 0.01) {
      const rise = ss(this.fall, -2, 5),
        flail = Math.sin(time * 7)
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1
        tmp.set(
          s * lerp(0.15, 0.1, rise),
          lerp(0.14 + s * 0.05, 0.3 - s * 0.14, rise) + flail * s * 0.02 * (1 - rise),
          p.jet ? 0.12 + s * 0.05 : lerp(0.05 + s * 0.14, s * 0.2 - 0.05, rise),
        )
        if (p.jet) tmp.y = 0.06 + s * 0.03
        this.feet[i].lerp(tmp, this.air)
        this.tilt[i] = lerp(this.tilt[i], -0.65, this.air)
      }
      hips.y = lerp(hips.y, body.hip + 0.01, this.air)
    }
    const bike = p.sit === 'bike'
    if (this.seat) {
      hips.set(0, bike ? 0.72 : 0.53, bike ? 0.1 : 0.06)
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1
        if (bike) this.feet[i].set(s * 0.2, 0.16, 0.16)
        else this.feet[i].set(s * 0.13, 0, -0.44)
        this.tilt[i] = bike ? -0.3 : 0
      }
    }
    if (this.lift > 0.01) {
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1,
          kick = Math.sin(time * 9 + i * 2.6)
        this.feet[i].lerp(tmp.set(s * 0.09, 0.06 + Math.max(0, kick) * 0.16, kick * 0.2), this.lift)
        this.tilt[i] = lerp(this.tilt[i], -0.7, this.lift)
      }
    }
    // ---- Spine ----
    let wYaw = 0,
      wLean = 0
    const sword = k.tool === 'saber' && this.draw > 0.5,
      swing = (p.act === 'swing1' || p.act === 'swing2' || p.act === 'swing3') && sword
    if (swing) {
      sample(swings[p.act as 'swing1'], p.actT)
      wYaw = keyYaw
      wLean = keyLean
    } else if (sword) wYaw = -0.2 * (1 - walk)
    else if (k.tool && k.tool !== 'pistols') wYaw = -0.34 * this.draw * (1 - run * 0.5)
    const gesture = offhand.has(p.act)
    let dance = 0
    if (p.act === 'dance') dance = Math.sin(time * 6.2)
    if (p.act === 'push') wYaw += lerp(0.3, -0.42, ss(p.actT, 0.05, 0.16)) * pulse(p.actT, 0.1, 0.25, 0.2)
    if (p.act === 'throw') wYaw += lerp(0.6, -0.5, ss(p.actT, 0.12, 0.3)) * pulse(p.actT, 0.1, 0.3, 0.2)
    if (p.act === 'choke' || p.act === 'freeze' || p.act === 'flame' || p.act === 'rocket') wYaw += -0.35
    if (p.act === 'lightning') wLean += 0.14
    this.twist += (wYaw - this.twist) * near(swing ? 34 : 13, dt)
    this.bend += (wLean - this.bend) * near(swing ? 30 : 12, dt)
    const counter = Math.cos(2 * Math.PI * this.phase) * lerp(0.13, 0.27, run) * walk * (1 - ready * 0.65),
      toward = -uz * walk,
      // Starts and stops: the trunk goes first and the hips follow.
      push = clamp(-this.az * 0.021, -0.3, 0.34) * (1 - this.air),
      lean =
        (0.045 * walk + 0.17 * run) * toward +
        push +
        this.crouch * 0.34 +
        this.land * 0.2 +
        this.jolt[0] * -1 +
        (bike ? 0.72 * this.seat : 0) +
        this.bend,
      roll =
        -ux * 0.09 * walk + clamp(yawRate * 0.022 * walk, -0.16, 0.16) - clamp(this.ax * 0.012, -0.16, 0.16),
      // The shoulder takes the shot and the trunk gives a little.
      shock = this.kick * (k.tool === 'pistols' ? 0.03 : k.tool === 'saber' ? 0 : 0.055)
    const pitch = clamp(p.pitch, -1.2, 1.2) * (1 - this.lift)
    euler(
      quat[B.hips],
      -lean * 0.42,
      hipYaw - counter * 0.75 + dance * 0.25 - this.shift * 0.07,
      roll * 0.5 + Math.sin(2 * Math.PI * mid) * 0.042 * walk + dance * 0.12 + this.shift * 0.055,
    )
    euler(
      quat[B.waist],
      -lean * 0.72 + pitch * 0.16 + shock * 0.4,
      hipYaw * 0.4 + this.twist * 0.4 + this.jolt[1] * 0.4,
      roll * 0.75 - dance * 0.05 - this.shift * 0.012,
    )
    euler(
      quat[B.chest],
      -lean + pitch * 0.38 - breath * 0.009 - this.air * (p.jet ? 0.12 : 0) + shock,
      this.twist + counter + this.jolt[1] - shock * 0.8,
      roll - this.shift * 0.045 + this.jolt[2],
    )
    const look =
      this.gaze *
      (1 - run) *
      (1 - ready * 0.9) *
      (p.act === 'none' || p.act === 'talk' ? 1 : 0.25) *
      (1 - this.seat * 0.5)
    const nod =
      (p.act === 'talk'
        ? Math.sin(time * 5.1) * 0.05 + Math.sin(time * 2.3) * 0.05
        : p.act === 'beam'
          ? 0.35
          : dance * 0.1) +
      this.nod * (1 - ready) * (1 - run) -
      (this.fidget === 3 ? this.fidgetW * 0.34 : 0)
    this.yaw += (look - this.yaw) * near(7, dt)
    euler(
      quat[B.head],
      pitch * 0.78 -
        lean * 0.18 +
        nod +
        this.lift * 0.34 -
        (p.held === 'cuffed' ? 0.42 : 0) +
        this.jolt[0] * 0.5 +
        (bike ? 0.1 : 0),
      this.yaw + this.twist * 0.08 - this.jolt[1] * 0.3,
      roll * 0.3 +
        Math.sin(time * 0.7) * 0.02 +
        this.shift * 0.03 -
        (this.aim > 0.4 && k.tool !== 'saber' && k.tool !== 'pistols' ? 0.12 : 0),
    )
    this.stack()
    // ---- Legs ----
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1,
        a = i ? B.thighR : B.thighL
      pos[a]
        .set(s * body.hipX, 0, 0)
        .applyQuaternion(quat[B.hips])
        .add(hips)
      hint.set(s * (0.16 + this.crouch * 0.3 + (bike ? 0.9 : 0)), 0, -1).applyQuaternion(quat[B.hips])
      const turn = this.slipYaw[i] * (1 - this.air)
      if (turn) hint.applyQuaternion(q1.setFromAxisAngle(Y, turn * 0.6))
      // The ankle leads the sole when the toe stays down.
      const tip = this.tilt[i],
        f = this.feet[i]
      tmp2.set(f.x, f.y + body.ankle + (this.fine ? this.ground[i] * (1 - this.air) : 0), f.z)
      pos[a + 2].copy(limb(this, a, a + 1, tmp2, body.thigh, body.shin, hint, -1))
      euler(quat[a + 2], tip, hipYaw + turn - s * 0.14 * (1 - run), 0)
      back = Math.max(back, pos[a + 1].z)
    }
    this.behind = back
    this.idler(p, dt, idling)
    // ---- Arms ----
    this.w.walk = walk
    this.w.run = run
    this.w.gesture = gesture
    this.w.swing = swing
    this.arms(p, dt, time, k)
    this.bodyPos.set(0, this.lift * 0.36 + (p.held === 'choke' ? Math.sin(time * 2.1) * 0.03 : 0), 0)
    euler(this.bodyQuat, p.jet ? -0.1 * toward : 0, 0, p.held === 'whip' ? Math.sin(time * 6) * 0.05 : 0)
  }
  private behind = 0
  private yaw = 0
  // Feet on the floor stay there while the body moves over them. Standing bodies catch up with small steps.
  private plant(i: number, down: boolean, walk: number, dt: number, go: Go) {
    const f = this.feet[i],
      g = this.sole[i],
      o = this.slip[i],
      near1 = near(16, dt)
    this.ground[i] += (clamp(this.rise[i], -0.35, 0.35) - this.ground[i]) * near1
    const loose = this.air > 0.3 || this.seat || this.lift > 0.1 || this.lunge > 0.05 || this.fresh
    if (loose) {
      o.set(0, 0, 0)
      this.slipYaw[i] = this.stride[i] = 0
    } else if (this.stride[i] > 0) {
      const u = (this.stride[i] = Math.min(1, this.stride[i] + dt / 0.27)),
        e = 1 - ss(u, 0, 0.95)
      o.copy(this.from[i]).multiplyScalar(e)
      this.slipYaw[i] = this.fromYaw[i] * e
      f.y += Math.sin(Math.PI * u) * 0.065
      this.tilt[i] -= Math.sin(Math.PI * u) * 0.28
      if (u >= 1) this.stride[i] = 0
    } else if (down || walk < 0.06) {
      const c = Math.cos(go.yaw),
        s = Math.sin(go.yaw),
        x = g.x - go.x,
        z = g.z - go.z
      o.set(x * c - z * s - f.x, 0, x * s + z * c - f.z)
      this.slipYaw[i] = clamp(this.slipYaw[i] - go.yaw, -1, 1)
      const most = lerp(0.3, 0.2, walk),
        far = Math.hypot(o.x, o.z)
      if (far > most) o.multiplyScalar(most / far)
      if (walk > 0.06) {
        o.multiplyScalar(Math.exp(-dt * 5))
        this.slipYaw[i] *= Math.exp(-dt * 6)
      }
      const turned = Math.abs(this.slipYaw[i])
      if (walk < 0.3 && !this.stride[1 - i]) {
        // Settle after a stop, or keep up with a turn.
        const late = this.idleFor > 0.12 && (far > 0.05 || turned > 0.16)
        if (far > 0.13 || turned > 0.45 || late) {
          this.stride[i] = 0.001
          this.from[i].copy(o)
          this.fromYaw[i] = this.slipYaw[i]
          this.idleFor = 0
        }
      }
    } else {
      o.multiplyScalar(Math.exp(-dt * 13))
      this.slipYaw[i] *= Math.exp(-dt * 13)
    }
    if (i) this.idleFor = walk < 0.1 ? this.idleFor + dt : 0
    f.x += o.x
    f.z += o.z
    g.copy(f)
  }
  // Small habits of people who wait.
  private idler(p: Pose, dt: number, idling: number) {
    const free =
      idling > 0.95 &&
      this.draw < 0.02 &&
      p.act === 'none' &&
      p.held === 'none' &&
      p.sit === 'none' &&
      !p.aim &&
      !p.crouch
    this.fidgetIn -= dt
    if (!free) {
      this.fidgetW *= Math.exp(-dt * 11)
      this.fidgetIn = Math.max(this.fidgetIn, 1.5)
      if (this.fidgetW < 0.01) this.fidget = -1
      return
    }
    if (this.fidget < 0) {
      if (this.fidgetIn > 0) return
      this.fidget = Math.floor(Math.random() * fidgets.length)
      this.fidgetIn = this.fidget < 2 || this.fidget === 4 ? 6 + Math.random() * 9 : 1.6 + Math.random()
    }
    const on = this.fidgetIn > 0 ? 1 : 0
    this.fidgetW = clamp(this.fidgetW + (on ? dt : -dt) * 1.9, 0, 1)
    if (!on && !this.fidgetW) {
      this.fidget = -1
      this.fidgetIn = 3 + Math.random() * 11
    }
  }
  // ---- Off the feet ---- Clips plus breathing, crawling and work of the hands.
  // The seat and the place to stand are apart. The body travels between them at its own pace.
  private away = V()
  private rested(p: Pose, dt: number, time: number, scale: number, go: Go) {
    low = 0.05
    this.lay(p, dt, time, scale, go)
    low = -9
  }
  private lay(p: Pose, dt: number, time: number, scale: number, go: Go) {
    const { s, pos, quat } = this,
      mode = this.mode as ClipName,
      c = clips[mode],
      lasts = length(c),
      over = this.clock >= lasts
    read(c, this.clock, s)
    if ((mode === 'bench' || mode === 'floor') && over) {
      const list = poses[mode as 'bench']
      this.vary -= dt
      if (this.fade >= 1 && this.vary < 0) {
        this.pick[0] = this.pick[1]
        this.pick[1] = (this.pick[1] + 1 + Math.floor(Math.random() * 2)) % 3
        this.fade = 0
        this.vary = 8 + Math.random() * 12
      }
      this.fade = Math.min(1, this.fade + dt / 1.5)
      s.set(list[this.pick[0]])
      mix(s, list[this.pick[1]], ss(this.fade, 0, 1))
    }
    let hard = 0
    if (mode === 'down') {
      const crawling = over && p.speed > 0.06 ? 1 : 0
      this.crawl += (crawling - this.crawl) * near(6, dt)
      this.plea += ((over && p.aid ? 1 : 0) * (1 - crawling) - this.plea) * near(4.5, dt)
      hard = 1
      if (this.crawl > 0.01) this.creep(s, dt, p.speed / scale)
      mix(s, poses.plea, this.plea)
      if (this.plea > 0.01) {
        s[O.hands + 4] += Math.sin(time * 2.3) * 0.02 * this.plea
        s[O.hands + 3] += Math.sin(time * 1.7) * 0.015 * this.plea
      }
    } else this.crawl = this.plea = 0
    const d = this.away,
      turn = Math.cos(go.yaw),
      side = Math.sin(go.yaw),
      wx = d.x - go.x,
      wz = d.z - go.z
    d.set(wx * turn - wz * side, 0, wx * side + wz * turn)
    if (mode !== 'bench') d.set(0, 0, 0)
    else if (p.rest === 'bench') d.multiplyScalar(Math.exp(-dt * 5.5))
    if (d.x || d.z)
      for (const n of [O.hips, O.feet, O.feet + 3, O.hands, O.hands + 3]) {
        s[n] += d.x
        s[n + 2] += d.z
      }
    const breath = Math.sin(time * (hard ? 3.1 : 1.55)) * (dead(mode) ? 0 : hard ? 0.022 : 0.011)
    s[O.chest] -= breath
    s[O.waist] -= breath * 0.6
    if (mode === 'kneel') {
      const on = ss(this.clock, 0.35, 0.6)
      s[O.hands + 1] += Math.sin(time * 6.3) * 0.03 * on
      s[O.hands + 4] += Math.sin(time * 6.3 + 1.9) * 0.03 * on
      s[O.hands] += Math.sin(time * 2.1) * 0.03 * on
      s[O.hands + 3] += Math.sin(time * 2.1 + 0.8) * 0.03 * on
      s[O.chest + 1] += Math.sin(time * 1.3) * 0.05 * on
    }
    if (mode === 'lean') {
      const d = (this.back - 0.24) * ss(this.clock, 0, 0.7)
      s[O.hips + 2] += d
      for (const n of [O.feet, O.hands]) ((s[n + 2] += d), (s[n + 5] += d))
    }
    const rise = ((p.seatY ?? 0.46) / scale - 0.46) * s[O.cushion]
    pos[B.hips].set(s[O.hips], s[O.hips + 1] + rise, s[O.hips + 2])
    euler(quat[B.hips], s[O.turn], s[O.turn + 1], s[O.turn + 2], 'XYZ')
    euler(qa, s[O.waist], s[O.waist + 1], s[O.waist + 2], 'XYZ')
    quat[B.waist].multiplyQuaternions(quat[B.hips], qa)
    euler(qa, s[O.chest] + this.jolt[0], s[O.chest + 1] + this.jolt[1], s[O.chest + 2] + this.jolt[2], 'XYZ')
    quat[B.chest].multiplyQuaternions(quat[B.waist], qa)
    const look = s[O.look] * (mode === 'lean' ? 0.8 : 1)
    euler(
      qa,
      s[O.head] + this.nod * look + this.jolt[0] * 0.5 + (p.act === 'talk' ? Math.sin(time * 5.1) * 0.05 : 0),
      s[O.head + 1] + this.gaze * 0.8 * look,
      s[O.head + 2],
      'XYZ',
    )
    quat[B.head].multiplyQuaternions(quat[B.chest], qa)
    this.stack()
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1,
        a = i ? B.thighR : B.thighL,
        f = O.feet + i * 3,
        h = O.knees + i * 3
      pos[a]
        .set(side * body.hipX, 0, 0)
        .applyQuaternion(quat[B.hips])
        .add(pos[B.hips])
      hint.set(s[h], s[h + 1], s[h + 2])
      tmp2.set(s[f], s[f + 1], s[f + 2])
      pos[a + 2].copy(limb(this, a, a + 1, tmp2, body.thigh, body.shin, hint, -1))
      euler(quat[a + 2], s[O.tip + i], -side * s[O.toe + i], 0)
      const free = s[O.free + i]
      if (free > 0.01) {
        qa.copy(quat[a + 1]).multiply(q1.setFromAxisAngle(X, -0.72))
        quat[a + 2].slerp(qa, Math.min(1, free))
      }
    }
    this.shoulders()
    for (let i = 0; i < 2; i++) {
      const h = O.hands + i * 3,
        e = O.elbows + i * 3,
        a = O.palms + i * 3,
        u = O.points + i * 3
      hold.set(s[h], s[h + 1] + rise, s[h + 2])
      hint.set(s[e], s[e + 1], s[e + 2])
      aimV.set(s[a], s[a + 1], s[a + 2])
      upV.set(s[u], s[u + 1], s[u + 2])
      this.place(i ? 1 : -1, hold, aimV, upV, hint, clamp(s[O.curl + i], 0, 1), 1)
      this.codes[i] = 0
      this.held[i] = false
    }
    this.behind = Math.max(pos[B.shinL].z, pos[B.shinR].z)
    this.bodyPos.set(0, 0, 0)
    this.bodyQuat.identity()
    this.sp = 0
    for (let i = 0; i < 2; i++) {
      this.slip[i].set(0, 0, 0)
      this.slipYaw[i] = this.stride[i] = 0
      this.sole[i].set(pos[i ? B.footR : B.footL].x, 0, pos[i ? B.footR : B.footL].z)
    }
  }
  // One arm pulls, the other leg pushes. The planted hand stays on its spot of the floor.
  private creep(s: Stance, dt: number, speed: number) {
    const w = this.crawl,
      duty = 0.62,
      reach = 0.42,
      long = reach / duty
    this.drag = (this.drag + (dt * Math.max(speed, 0.15 * w)) / long) % 1
    mix(s, poses.crawl, w)
    const u = this.drag,
      pull = u < duty,
      a = pull ? u / duty : (u - duty) / (1 - duty),
      way = pull ? a : 1 - ss(a, 0, 1),
      up = pull ? 0 : Math.sin(a * Math.PI),
      wave = Math.sin(u * Math.PI * 2)
    s[O.hands + 2] += (-0.12 + way * reach) * w
    s[O.hands + 1] += up * 0.11 * w
    s[O.hands] -= up * 0.1 * w
    s[O.feet + 5] += (-0.16 + way * 0.34) * w
    s[O.feet + 4] += up * 0.03 * w
    s[O.feet + 2] += wave * 0.03 * w
    s[O.turn + 1] += wave * 0.16 * w
    s[O.turn + 2] += wave * 0.07 * w
    s[O.chest + 1] -= wave * 0.14 * w
    s[O.chest] += (pull ? Math.sin(a * Math.PI) * 0.08 : 0) * w
    s[O.head] += wave * 0.05 * w
    s[O.hips + 1] += Math.max(0, wave) * 0.018 * w
  }
  // Puts a palm on a spot. A palm direction of zero lets the hand follow the forearm.
  private place(
    s: number,
    at: T.Vector3,
    face: T.Vector3,
    fingersTo: T.Vector3,
    elbowTo: T.Vector3,
    curl: number,
    grasp: number,
  ) {
    const w = Math.min(1, face.length())
    if (w < 0.98) {
      reach(this, s, at, null, elbowTo, curl)
      if (w < 0.03) return
      qb.copy(this.quat[s < 0 ? B.handL : B.handR])
    }
    if (fingersTo.lengthSq() < 1e-4) fingersTo.set(0, 0, -1)
    aimV.copy(face).normalize()
    palmHand(s, aimV, fingersTo, qc)
    if (w < 0.98) qc.slerp(qb, 1 - w)
    reach(this, s, at, qc, elbowTo, curl, grasp)
  }
  // ---- Helmet ---- Both hands go up, lift it, and one hangs it on the belt. Backwards to put it on.
  private helmet(p: Pose, dt: number) {
    const to = p.bare ? 1 : 0,
      { pos, quat } = this
    if (this.fresh || !this.fine) this.cap = to
    else if (this.cap !== to && (this.cap === 0 || this.cap === 1)) this.blend(this.draw > 0 ? 0.45 : 0.3)
    if (this.cap !== to) this.cap = clamp(this.cap + (to > this.cap ? dt : -dt) / 1.25, 0, 1)
    const c = this.cap,
      at = pos[B.helm],
      q = quat[B.helm]
    if (c < 0.36) {
      at.copy(pos[B.head])
      q.copy(quat[B.head])
    } else {
      const up = ss(c, 0.36, 0.56),
        over = ss(c, 0.54, 0.95)
      // Above the head, past the chest, down to the belt.
      va.set(0, 0.24 * up, -0.07 * up)
        .applyQuaternion(quat[B.head])
        .add(pos[B.head])
      hold.set(-0.36, 0.24, -0.34).applyQuaternion(quat[B.hips]).add(pos[B.hips])
      vb.set(-0.165, -0.15, 0.2).applyQuaternion(quat[B.hips]).add(pos[B.hips])
      at.copy(va).multiplyScalar((1 - over) ** 2)
      at.addScaledVector(hold, 2 * over * (1 - over))
      at.addScaledVector(vb, over * over)
      euler(qa, 0.35, 0.9, 0.25)
      qa.premultiply(quat[B.hips])
      q.copy(quat[B.head]).slerp(qa, over)
    }
    if (c <= 0 || c >= 1 || dead(this.mode) || p.down) return
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1,
        w = ss(c, 0, 0.3) * (1 - ss(c, i ? 0.6 : 0.88, i ? 0.8 : 1)),
        h = i ? B.handR : B.handL
      if (w <= 0) continue
      hold
        .set(s * 0.13, 0.2, -0.05)
        .applyQuaternion(q)
        .add(at)
      va.set(-s * 0.024, -0.088, 0)
        .applyQuaternion(quat[h])
        .add(pos[h])
      hold.lerp(va, 1 - w)
      // The way up leads around the front of the shoulder.
      va.set(s * 0.16, 0, -0.34)
        .applyQuaternion(quat[B.chest])
        .multiplyScalar(Math.sin(w * Math.PI))
      hold.add(va)
      hint.set(s, -0.45, 0.4).applyQuaternion(quat[B.chest])
      qb.copy(quat[h])
      aimV.set(-s, 0, 0).applyQuaternion(q)
      upV.set(0, 1, 0.3).applyQuaternion(q)
      palmHand(s, aimV, upV, qc)
      qc.slerp(qb, 1 - w)
      reach(this, s, hold, qc, hint, 0.35)
    }
  }
  // ---- Blending ----
  private inertia(dt: number) {
    const { pos, quat } = this
    if (this.fresh) {
      this.ask = 0
      this.since = 9
      this.fresh = false
    }
    if (this.ask > 0) {
      // The gap between the last picture and the new pose closes over time.
      this.gapP.subVectors(this.lastP, pos[B.hips])
      for (let i = 0; i < chained; i++) {
        const u = parent[i]
        qa.copy(quat[i])
        qb.copy(this.lastQ[i])
        if (u >= 0) {
          qa.premultiply(qc.copy(quat[u]).invert())
          qb.premultiply(qc.copy(this.lastQ[u]).invert())
        }
        this.gapQ[i].copy(qb).multiply(qa.invert()).normalize()
      }
      this.since = 0
      this.span = this.ask
      this.ask = 0
    }
    if (this.since < this.span) {
      this.since += dt
      const u = Math.min(1, this.since / this.span),
        w = (1 - u) ** 3 * (1 + 3 * u) // starts and ends without a jerk
      for (let i = 0; i < 2; i++) {
        const h = i ? B.handR : B.handL
        this.weapQ[i]
          .copy(quat[h])
          .invert()
          .multiply(quat[i ? B.weapR : B.weapL])
      }
      // Joint angles first, from the feet of the chain to its root.
      for (let i = chained - 1; i > 0; i--) quat[i].premultiply(qa.copy(quat[parent[i]]).invert())
      for (let i = 0; i < chained; i++) {
        quat[i].premultiply(qa.copy(one).slerp(this.gapQ[i], w))
        if (i) quat[i].premultiply(quat[parent[i]])
      }
      pos[B.hips].addScaledVector(this.gapP, w)
      this.chain()
      // Joints on their way between two poses may not dip into the floor.
      let deep = 0
      for (const b of touching)
        deep = Math.max(deep, (b === B.footL || b === B.footR ? 0.055 : 0.035) - pos[b].y)
      if (deep > 0 && deep < 0.5) for (let i = 0; i < chained; i++) pos[i].y += deep
      for (let i = 0; i < 2; i++) {
        fingers(this, i ? 1 : -1, this.curl[i])
        if (this.held[i])
          quat[i ? B.weapR : B.weapL].copy(quat[i ? B.handR : B.handL]).multiply(this.weapQ[i])
      }
      if (this.cap <= 0.36) {
        pos[B.helm].copy(pos[B.head])
        quat[B.helm].copy(quat[B.head])
      }
    }
    this.lastP.copy(pos[B.hips])
    for (let i = 0; i < chained; i++) this.lastQ[i].copy(quat[i])
  }
  // Joint positions from joint turns.
  private chain() {
    const { pos, quat } = this
    this.stack()
    this.shoulders()
    for (const s of [0, 1]) {
      const a = s ? B.armR : B.armL,
        l = s ? B.thighR : B.thighL
      pos[a + 1].set(0, -body.upper, 0).applyQuaternion(quat[a]).add(pos[a])
      pos[a + 2]
        .set(0, -body.fore, 0)
        .applyQuaternion(quat[a + 1])
        .add(pos[a + 1])
      pos[l]
        .set((s ? 1 : -1) * body.hipX, 0, 0)
        .applyQuaternion(quat[B.hips])
        .add(pos[B.hips])
      pos[l + 1].set(0, -body.thigh, 0).applyQuaternion(quat[l]).add(pos[l])
      pos[l + 2]
        .set(0, -body.shin, 0)
        .applyQuaternion(quat[l + 1])
        .add(pos[l + 1])
    }
  }
  private stack() {
    const { pos, quat } = this
    pos[B.waist]
      .set(0, body.waist - body.hip, 0)
      .applyQuaternion(quat[B.hips])
      .add(pos[B.hips])
    pos[B.chest]
      .set(0, body.chest - body.waist, 0)
      .applyQuaternion(quat[B.waist])
      .add(pos[B.waist])
    pos[B.head]
      .set(0, body.neck - body.chest, 0)
      .applyQuaternion(quat[B.chest])
      .add(pos[B.chest])
  }
  private shoulders() {
    for (const s of [-1, 1])
      this.pos[s < 0 ? B.armL : B.armR]
        .set(s * body.shoulderX * this.wide, body.shoulder - body.chest, 0)
        .applyQuaternion(this.quat[B.chest])
        .add(this.pos[B.chest])
  }
  // Everything that hangs on the finished body. Ragdolls use it too.
  finish(p: Pose, dt: number, time: number, k: Kit2, yawRate: number, loco: boolean) {
    const { pos, quat } = this
    // Weapons: in the hand, or where they are carried. They swing over instead of jumping.
    for (let i = 0; i < 2; i++) {
      const wb = i ? B.weapR : B.weapL,
        h = i ? B.handR : B.handL,
        s = i ? 1 : -1,
        inHand = this.held[i]
      if (inHand) pos[wb].fromArray(palm(s)).applyQuaternion(quat[h]).add(pos[h])
      else if (k.tool) this.stowed(i, k, pos[wb], quat[wb])
      if (inHand !== this.weapIn[i]) {
        this.weapIn[i] = inHand
        this.weapT[i] = 0
      }
      if (this.weapT[i] < 0.16) {
        const w = 1 - ss((this.weapT[i] += dt), 0, 0.16)
        pos[wb].lerp(this.weapP[i], w)
        quat[wb].slerp(this.weapD[i], w)
      }
      this.weapP[i].copy(pos[wb])
      this.weapD[i].copy(quat[wb])
    }
    // ---- Lids ----
    this.blink -= dt
    if (this.blink < 0) this.blink = 1.6 + Math.random() * 4
    const shut = Math.max(
      dead(this.mode) ? 1 : this.mode === 'down' ? 0.25 : 0,
      this.blink < 0.14 ? 1 - Math.abs(this.blink - 0.07) / 0.07 : 0,
      this.lift * 0.5,
      p.hurt * 0.8,
    )
    pos[B.lids]
      .set(k.pivot[0], k.pivot[1] - body.neck, k.pivot[2])
      .applyQuaternion(quat[B.head])
      .add(pos[B.head])
    quat[B.lids].copy(quat[B.head]).multiply(q1.setFromAxisAngle(X, -0.82 * shut))
    if (loco) this.drape(p, dt, time, this.behind, yawRate)
    else this.hang(dt, time)
  }
  private weapD = [Q(), Q()]
  private arms(p: Pose, dt: number, time: number, k: Kit2) {
    const { pos, quat } = this,
      { walk, run, gesture, swing } = this.w,
      tool = k.tool
    this.shoulders()
    // Weapons follow the view, not the swaying chest.
    origin.copy(pos[B.chest])
    origin.y += 0.22
    euler(aimQ, clamp(p.pitch, -1.2, 1.2), 0, 0)
    // ---- Wanted weapon poses ----
    const [gR, gL] = oHand
    const [dR, dL] = bladeW
    const bob = Math.sin(4 * Math.PI * this.phase) * 0.012 * walk,
      sway = Math.sin(time * 1.3) * 0.004
    let rate = 15
    if (tool === 'saber') {
      if (swing) {
        sample(swings[p.act as 'swing1'], p.actT)
        gR.copy(grip)
        dR.copy(blade)
        rate = 42
        if (k.hilt === 'twin') {
          sample(swings[p.act as 'swing1'], Math.max(0, p.actT - 0.06))
          gL.set(-grip.x - 0.04, grip.y - 0.02, grip.z + 0.03)
          dL.set(-blade.x, blade.y, blade.z)
        }
      } else if (p.act === 'block') {
        const f = Math.sin(time * 9) * 0.03
        gR.set(0.12 + f, -0.14, -0.36)
        dR.set(-0.82, 0.55 + f * 2, -0.2)
        gL.set(-0.14, -0.2, -0.38)
        dL.set(0.7, 0.72, -0.2)
        rate = 24
      } else if (run > 0.45) {
        gR.set(0.29, -0.42, 0.06 + Math.sin(2 * Math.PI * this.phase) * 0.06)
        dR.set(0.32, -0.22, 0.92)
        gL.set(-0.29, -0.42, 0.06 - Math.sin(2 * Math.PI * this.phase) * 0.06)
        dL.set(-0.32, -0.22, 0.92)
        rate = 11
      } else {
        gR.fromArray(guard.g)
        dR.fromArray(guard.d)
        if (k.hilt === 'staff') {
          gR.set(0.1, -0.28, -0.36)
          dR.set(-0.86, 0.48, -0.16)
        } else if (k.hilt === 'curved') {
          gR.set(0.2, -0.24, -0.34)
          dR.set(-0.2, 0.5, -0.84)
        } else if (k.hilt === 'twin') {
          gR.set(0.2, -0.28, -0.3)
          dR.set(-0.1, 0.55, -0.83)
        }
        gL.set(-0.23, -0.34, -0.2)
        dL.set(-0.34, 0.62, -0.7)
        gR.y += bob + sway
        gL.y += bob - sway
      }
    } else if (tool) {
      const sprint = run * (1 - this.aim) * ss(this.rest, 0.5, 1),
        a = this.aim
      const pair = tool === 'pistols',
        heavy = tool === 'repeater',
        m = pieces[tool]
      if (pair) {
        gR.set(lerp(0.19, 0.13, a), lerp(-0.2, -0.03, a), lerp(-0.37, -0.47, a))
        gL.set(-gR.x, gR.y, gR.z)
        dR.set(0, 0, -1)
        dL.set(0, 0, -1)
        gR.lerp(tmp.set(0.22, -0.3, -0.16 + Math.sin(2 * Math.PI * this.phase) * 0.16), sprint)
        gL.lerp(tmp.set(-0.22, -0.3, -0.16 - Math.sin(2 * Math.PI * this.phase) * 0.16), sprint)
        dR.lerp(tmp.set(-0.1, 0.55, -0.8), sprint)
        dL.lerp(tmp.set(0.1, 0.55, -0.8), sprint)
        gR.lerp(tmp.set(0.24, -0.4, -0.16), this.easy)
        gL.lerp(tmp.set(-0.24, -0.4, -0.16), this.easy)
        dR.lerp(tmp.set(-0.05, -0.75, -0.65), this.easy)
        dL.lerp(tmp.set(0.05, -0.75, -0.65), this.easy)
      } else {
        gR.set(
          lerp(0.15, 0.105, a),
          lerp(heavy ? -0.32 : -0.19, heavy ? -0.24 : -0.062, a),
          -m.stock * 0.62 - 0.08,
        )
        dR.set(lerp(-0.05, 0, a), lerp(-0.02, 0, a), -1)
        gR.lerp(tmp.set(0.13, -0.33, -0.2), sprint)
        dR.lerp(tmp.set(-0.75, 0.52, -0.45), sprint)
        // Guards carry the muzzle low.
        gR.lerp(tmp.set(0.15, heavy ? -0.34 : -0.27, -0.24), this.easy)
        dR.lerp(tmp.set(-0.62, -0.5, -0.62), this.easy)
      }
      gR.y += (bob + sway) * (1 - a * 0.7)
      gL.y += (bob - sway) * (1 - a * 0.7)
      const r = !pair || !this.left ? this.kick : 0,
        l = pair && this.left ? this.kick : 0
      gR.z += r * 0.06
      dR.y += r * (pair ? 0.34 : 0.1)
      gL.z += l * 0.06
      dL.y += l * 0.34
      if (p.act === 'reload') {
        // Too hot: turn the vents up, slap them open and shake the heat out.
        const u = ss(p.actT, 0, 0.22),
          s = p.actT < 0.3 ? 9 : (p.actT - 0.3) % 0.85,
          jolt = Math.exp(-s * 15) * 0.03
        gR.lerp(tmp.set(0.12, -0.2 - jolt, -0.28), u)
        dR.lerp(tmp.set(-0.42, 0.34, -0.84), u)
        gL.lerp(tmp.set(-0.13, -0.2 - jolt, -0.3), u)
        dL.lerp(tmp.set(0.34, 0.4, -0.84), u)
      }
      if (r || l) rate = 45
    }
    const f = near(rate, dt)
    this.g[0].lerp(gR, f)
    this.g[1].lerp(gL, f)
    this.d[0].lerp(dR.normalize(), f).normalize()
    this.d[1].lerp(dL.normalize(), f).normalize()
    // ---- Free hands ----
    const stance = ss(this.draw, 0.5, 1),
      pair = tool === 'pistols' || (tool === 'saber' && k.hilt === 'twin')
    for (let i = 1; i >= 0; i--) {
      const s = i ? 1 : -1,
        a = i ? B.armR : B.armL,
        wb = i ? B.weapR : B.weapL,
        uses = i === 1 || pair
      // Weapon frame, in model space.
      const g = gripW[i]
          .copy(this.g[i ? 0 : 1])
          .applyQuaternion(aimQ)
          .add(origin),
        d = tmp2.copy(this.d[i ? 0 : 1]).applyQuaternion(aimQ)
      bz.copy(d).negate()
      by.set(0, 1, 0).applyQuaternion(aimQ)
      if (Math.abs(by.dot(bz)) > 0.97) by.set(0, 0, 1)
      bx.crossVectors(by, bz).normalize()
      by.crossVectors(bz, bx)
      basis(bx, by, bz, quat[wb])
      const freeGesture = (i === 0 && gesture) || (this.draw < 0.3 && this.emote(p))
      this.held[i] = false
      if (uses && this.draw > 0.02 && !(i === 0 && gesture)) {
        // Reach for the holster, then bring the weapon up.
        if (this.draw < 1) {
          this.stowed(i, k, hold, q2)
          g.lerp(hold, 1 - stance)
          if (this.draw < 0.5) {
            this.relaxed(p, s, time, hold)
            g.lerp(hold, 1 - ss(this.draw, 0, 0.45))
          }
        }
        if (this.draw < 0.3) {
          hint.set(s * 0.4, -0.3, 1)
          reach(this, s, g, null, hint, 0.5)
          this.codes[i] = 1
        } else {
          if (tool === 'saber') saberHand(d, pos[a], g, handQ)
          else handQ.copy(quat[wb]).multiply(gunHold)
          hint.set(s * 0.75, -0.75, 0.35)
          reach(this, s, g, handQ, hint, 1)
          this.codes[i] = 2
        }
        this.held[i] = !!tool && this.draw > 0.5
      } else if (freeGesture) {
        this.free(p, i, time, k)
        this.codes[i] = 100 + p.act.length * 7 + p.act.charCodeAt(0)
      } else if (i === 0 && tool && this.draw > 0.45 && !pair && this.support(p, tool, k)) this.codes[i] = 3
      else if (this.posed(p, s, time)) this.codes[i] = 4
      else {
        this.relaxed(p, s, time, g)
        this.habit(s, g)
        this.codes[i] = 5
      }
    }
  }
  private relaxed(p: Pose, s: number, time: number, out: T.Vector3) {
    const { walk, run } = this.w,
      cyc = Math.sin(2 * Math.PI * (this.phase + (s > 0 ? 0 : 0.5)) + 1.2) * walk
    out.set(
      s * (0.235 * this.wide + 0.012) - s * run * 0.05,
      lerp(-0.37, -0.12, run * walk) + Math.max(0, -cyc) * (0.03 + 0.1 * run),
      -0.045 - run * 0.1 + cyc * lerp(0.17, 0.27, run),
    )
    // Arms lag behind turns and starts.
    out.z += clamp(this.az * 0.006, -0.08, 0.08)
    if (this.air > 0.02)
      out.lerp(
        tmp.set(s * 0.42, p.jet ? -0.2 : -0.02 + Math.sin(time * 6 + s) * 0.03, p.jet ? 0.05 : -0.08),
        this.air * 0.85,
      )
    out.applyQuaternion(this.quat[B.chest]).add(this.pos[B.chest])
  }
  // A hanging arm, or what it does to pass the time.
  private habit(s: number, g: T.Vector3) {
    const { pos, quat } = this,
      w = ss(this.fidgetW, 0, 1),
      { run } = this.w
    hint.set(s * 0.35, -0.15, 1).applyQuaternion(quat[B.chest])
    aimV.set(0, 0, 0)
    let on: string | undefined
    if (w > 0.001 && this.fidget >= 0) {
      on = fidgets[this.fidget]
      let bone: number = B.chest
      if (on === 'cross') {
        vb.set(s < 0 ? 0.13 : -0.12, s < 0 ? -0.05 : -0.02, s < 0 ? -0.18 : -0.21)
        aimV.set(0, 0.2, 1)
        upV.set(-s, 0.32, 0)
        va.set(s * 0.8, -0.9, -0.1)
      } else if (on === 'hip' && s === (this.seed > 25 ? 1 : -1)) {
        bone = B.hips
        vb.set(s * 0.175, 0.055, 0.0)
        aimV.set(-s, -0.25, -0.1)
        upV.set(-s * 0.2, -0.5, -1)
        va.set(s, 0.1, 0.45)
      } else if (on === 'neck' && s < 0) {
        bone = B.head
        vb.set(-0.045, 0.02 + Math.sin(this.fidgetIn * 11) * 0.012, 0.085)
        aimV.set(0.3, 0, -1)
        upV.set(0.8, 0.5, 0)
        va.set(-0.9, 0.5, -0.3)
      } else if (on === 'wrist' && s < 0) {
        vb.set(-0.02, -0.03, -0.3)
        aimV.set(0, -1, 0.35)
        upV.set(1, 0, 0)
        va.set(-0.8, -0.7, 0)
      } else if (on === 'belt') {
        bone = B.hips
        vb.set(s * 0.125, 0.06, -0.13)
        aimV.set(-s * 0.2, 0, 1)
        upV.set(-s * 0.5, -0.8, 0)
        va.set(s, -0.1, 0.5)
      } else on = undefined
      if (on) {
        vb.applyQuaternion(quat[bone]).add(pos[bone])
        aimV.applyQuaternion(quat[bone]).normalize().multiplyScalar(w)
        upV.applyQuaternion(quat[bone])
        // Out and around the belly rather than through it.
        g.lerp(vb, w)
        tmp
          .set(s * 0.12, 0, -0.12)
          .applyQuaternion(quat[B.chest])
          .multiplyScalar(Math.sin(w * Math.PI))
        g.add(tmp)
        hint.lerp(va, w)
      }
    }
    if (!on) return reach(this, s, g, null, hint, 0.5 + run * 0.35)
    va.copy(aimV)
    this.place(s, g, va, upV, hint, lerp(0.5, on === 'belt' || on === 'hip' ? 0.3 : 0.4, w), 1)
  }
  // Second hand on a fore grip or a long hilt.
  private support(p: Pose, tool: Tool, k: Kit2) {
    const { pos, quat } = this
    if (tool === 'saber') {
      if (this.w.run > 0.45 || k.hilt === 'curved') return false
      // Behind the front hand, or spread along a staff.
      tmp.fromArray(palm(1)).applyQuaternion(quat[B.handR]).add(pos[B.handR])
      hold.set(0, 0, 1).applyQuaternion(quat[B.weapR])
      tmp.addScaledVector(hold, k.hilt === 'staff' ? -0.15 : 0.088)
      hold.negate()
      gripW[0].copy(tmp)
      if (gripW[0].distanceTo(pos[B.armL]) > body.upper + body.fore + 0.06) return false
      saberHand(hold, pos[B.armL], gripW[0], handQ)
      hint.set(-0.7, -0.8, 0.2)
      reach(this, -1, gripW[0], handQ, hint, 1)
      return true
    }
    const m = pieces[tool as 'rifle']
    if (!m.fore) return false
    tmp.fromArray(m.fore)
    if (p.act === 'reload') {
      // The palm leaves the barrel, swings out and comes down on the vents.
      const u = p.actT,
        s = u < 0.3 ? 0 : (u - 0.3) % 0.85,
        off =
          ss(u, 0.04, 0.2) * (1 - ss(u, 0.23, 0.3)) +
          (u > 1.15 ? Math.sin(Math.min(1, s / 0.3) * Math.PI) * 0.5 : 0)
      tmp.lerp(tmp2.set(-0.045, 0.05, -0.2), ss(u, 0, 0.14))
      tmp.x -= off * 0.16
      tmp.y += off * 0.08
    }
    gripW[0].fromArray(palm(1)).applyQuaternion(quat[B.handR]).add(pos[B.handR])
    tmp.applyQuaternion(quat[B.weapR])
    gripW[0].add(tmp)
    // Palm under the barrel, fingers around the far side.
    bz.set(0, 0, 1).applyQuaternion(quat[B.weapR])
    bx.set(0, 1, 0).applyQuaternion(quat[B.weapR])
    by.crossVectors(bz, bx)
    basis(bx, by, bz, handQ)
    handQ.multiply(q1.setFromAxisAngle(Z, tool === 'repeater' ? 0.9 : 0.35))
    hint.set(-0.5, -0.9, 0.1)
    reach(this, -1, gripW[0], handQ, hint, p.act === 'reload' ? 0.25 : 0.8)
    return true
  }
  private emote(p: Pose) {
    return (
      p.act !== 'none' &&
      p.act !== 'reload' &&
      p.act !== 'block' &&
      !p.act.startsWith('swing') &&
      p.held === 'none' &&
      p.sit === 'none'
    )
  }
  // Hand targets for powers, gestures and emotes.
  private free(p: Pose, i: number, time: number, k: Kit2) {
    const s = i ? 1 : -1,
      { pos, quat } = this,
      u = p.actT,
      main = i === 0,
      out = gripW[i]
    const chest = (x: number, y: number, z: number) => out.set(x, y, z).applyQuaternion(aimQ).add(origin)
    const rest = () => {
      out
        .set(s * 0.25, -0.36, -0.04)
        .applyQuaternion(quat[B.chest])
        .add(pos[B.chest])
      hint.set(s * 0.35, -0.15, 1)
      reach(this, s, out, null, hint, 0.5)
    }
    const fwd = hold.set(0, 0, -1).applyQuaternion(aimQ),
      up = tmp2.set(0, 1, 0)
    hint.set(s * 0.8, -0.6, 0.3)
    const open = (curl: number) => {
      palmHand(s, fwd, up, handQ)
      reach(this, s, out, handQ, hint, curl, 0.5)
    }
    const fist = () => {
      // Forearm straight ahead with the back of the hand up.
      by.copy(fwd).negate()
      bx.set(0, -s, 0)
      bx.addScaledVector(by, -bx.dot(by)).normalize()
      bz.crossVectors(bx, by)
      basis(bx, by, bz, handQ)
      reach(this, s, out, handQ, hint, 1, 0.3)
    }
    switch (p.act) {
      case 'push': {
        if (!main) return rest()
        const a = ss(u, 0.05, 0.15)
        chest(lerp(-0.2, -0.05, a), lerp(-0.14, 0, a), lerp(-0.14, -0.52, a))
        return open(0.05)
      }
      case 'freeze':
        if (!main) return rest()
        chest(-0.08 + Math.sin(time * 31) * 0.003, 0.02, -0.5)
        return open(0.34 + Math.sin(time * 23) * 0.04)
      case 'choke':
        if (!main) return rest()
        chest(-0.1, 0.05 + Math.min(0.14, u * 0.25), -0.48)
        up.set(0.25, 0.6, -0.5)
        palmHand(s, fwd.set(0.3, -0.3, -0.9).normalize(), up, handQ)
        return reach(this, s, out, handQ, hint, 0.55 + Math.sin(time * 17) * 0.05, 0.5)
      case 'lightning':
        chest(s * 0.14 + Math.sin(time * 41 + i) * 0.008, -0.03 + Math.sin(time * 37 + i * 2) * 0.008, -0.49)
        up.set(-s * 0.2, 0.75, -0.66)
        palmHand(s, fwd, up, handQ)
        return reach(this, s, out, handQ, hint, 0.3 + Math.sin(time * 29 + i) * 0.08, 0.5)
      case 'throw': {
        if (!main) return rest()
        const a = ss(u, 0.14, 0.28)
        chest(lerp(-0.34, -0.02, a), lerp(0.22, -0.06, a), lerp(0.16, -0.5, a))
        return open(u < 0.24 ? 0.8 : 0.1)
      }
      case 'whip': {
        if (!main) return rest()
        const a = ss(u, 0.06, 0.18)
        chest(lerp(-0.36, -0.04, a), lerp(-0.1, 0.03, a), lerp(-0.02, -0.52, a))
        return fist()
      }
      case 'rocket':
      case 'flame':
        if (!main) return rest()
        chest(
          -0.09,
          -0.03 + (p.act === 'flame' ? Math.sin(time * 33) * 0.004 : Math.exp(-u * 9) * 0.07),
          -0.5 + Math.exp(-u * 9) * 0.1,
        )
        return fist()
      case 'stim': {
        if (!main) return rest()
        const a = pulse(u, 0.15, 0.35, 0.2)
        chest(-0.16, lerp(-0.25, 0.03, a), lerp(-0.2, -0.06, a))
        hint.set(-1, 0.1, -0.2)
        return reach(this, s, out, null, hint, 1)
      }
      case 'interact':
        if (!main) return rest()
        out.set(
          -0.06 + Math.sin(time * 8) * 0.04,
          1.14 - this.crouch * 0.3 + Math.abs(Math.sin(time * 11)) * 0.025,
          -0.46,
        )
        palmHand(s, fwd.set(0, -0.9, -0.3).normalize(), up.set(0.1, 0.1, -1), handQ)
        return reach(this, s, out, handQ, hint, 0.35, 0.5)
      case 'hail':
        if (!main) return rest()
        out.set(-0.115, 0.1, -0.02).applyQuaternion(quat[B.head]).add(pos[B.head])
        hint.set(-1, -0.4, -0.2)
        palmHand(s, fwd.set(1, 0, 0), up.set(0.1, 1, -0.1), handQ)
        return reach(this, s, out, handQ, hint, 0.35)
      case 'cheer':
        chest(s * 0.26, 0.42 + Math.abs(Math.sin(time * 7)) * 0.1, -0.06)
        hint.set(s, 0, 0.2)
        return reach(this, s, out, null, hint, 1)
      case 'wave':
        if (!main) return rest()
        chest(-0.3 + Math.sin(time * 9) * 0.09, 0.3, -0.14)
        hint.set(-1, -0.6, 0.1)
        palmHand(s, fwd, up.set(Math.sin(time * 9) * 0.5, 1, 0), handQ)
        return reach(this, s, out, handQ, hint, 0.05, 0.3)
      case 'dance': {
        const b = Math.sin(time * 6.2 + (s > 0 ? Math.PI : 0))
        chest(s * (0.3 + b * 0.04), -0.08 + b * 0.26, -0.24)
        hint.set(s, -0.5, 0.3)
        return reach(this, s, out, null, hint, 0.8)
      }
      case 'talk': {
        const b = Math.sin(time * 2.6 + i * 1.9) * 0.5 + Math.sin(time * 4.3 + i) * 0.5
        chest(s * (0.2 + b * 0.03), -0.3 + b * 0.07 * (main ? 1 : 0.5), -0.3)
        hint.set(s * 0.6, -0.6, 0.7)
        palmHand(s, fwd.set(-s * 0.6, 0.6, -0.2).normalize(), up.set(0, 0.35, -1), handQ)
        return reach(this, s, out, handQ, hint, 0.3, 0.3)
      }
      case 'beam':
        out.set(s * 0.4, 1.0, -0.06)
        hint.set(s, 0, 0.4)
        return reach(this, s, out, null, hint, 0.1)
      default:
        return rest()
    }
    void k
  }
  // Poses that replace everything: throat, cuffs, seats and the ground.
  private posed(p: Pose, s: number, time: number) {
    const { pos, quat } = this,
      out = gripW[s < 0 ? 0 : 1]
    if (p.held === 'choke') {
      out
        .set(s * 0.055, -0.02 + Math.sin(time * 13 + s) * 0.006, -0.085)
        .applyQuaternion(quat[B.head])
        .add(pos[B.head])
      hint.set(s, -0.5, -0.1)
      reach(this, s, out, null, hint, 0.9)
      return true
    }
    if (p.held === 'cuffed') {
      out
        .set(s * 0.045, -0.3, -0.24)
        .applyQuaternion(quat[B.chest])
        .add(pos[B.chest])
      hint.set(s * 0.8, -0.4, 0.5)
      reach(this, s, out, null, hint, 0.8)
      return true
    }
    if (p.held === 'whip') {
      out
        .set(s * 0.17, -0.36, 0.0)
        .applyQuaternion(quat[B.chest])
        .add(pos[B.chest])
      hint.set(s * 0.3, 0, 1)
      reach(this, s, out, null, hint, 0.9)
      return true
    }
    if (this.seat) {
      if (p.sit === 'bike') out.set(s * 0.27, 1.02, -0.5)
      else if (p.sit === 'turret')
        out.set(s * 0.17, 1.0 + Math.sin(time * 30) * 0.006 * p.kick, -0.43 + p.kick * 0.04)
      else out.set(s * 0.2, 0.72 + Math.sin(time * 0.9 + s) * 0.006, -0.3)
      hint.set(s * 0.9, -0.5, 0.5)
      if (p.sit === 'chair') reach(this, s, out, null, hint, 0.3)
      else {
        bz.set(0, p.sit === 'turret' ? -1 : 0, p.sit === 'turret' ? 0 : 0)
        if (p.sit === 'bike') bz.set(s, 0, 0)
        by.set(0, 0.25, 1).normalize()
        by.addScaledVector(bz, -by.dot(bz)).normalize()
        bx.crossVectors(by, bz)
        basis(bx, by, bz, handQ)
        reach(this, s, out, handQ, hint, 1)
      }
      return true
    }
    return false
  }
  // Where a weapon rests when it is not in the hand.
  private stowed(i: number, k: Kit2, at: T.Vector3, turn: T.Quaternion) {
    const { pos, quat } = this,
      s = i ? 1 : -1
    if (k.tool === 'saber') {
      if (k.hilt === 'staff') {
        at.set(0.02, 0.07, k.back * 0.95)
        euler(turn, 0, Math.PI / 2, 0.2)
      } else {
        const q = k.hilt === 'twin' ? s : -1
        at.set(q * 0.2, 0.0, -0.05)
        euler(turn, -Math.PI / 2 + 0.16, 0, q * 0.1)
      }
      at.applyQuaternion(quat[B.hips]).add(pos[B.hips])
      turn.premultiply(quat[B.hips])
    } else if (k.tool === 'pistols') {
      const b = i ? B.thighR : B.thighL
      at.set(s * 0.112, -0.055, 0.01)
        .applyQuaternion(quat[b])
        .add(pos[b])
      euler(turn, -Math.PI / 2, 0, 0).premultiply(quat[b])
    } else {
      // Across the back with the muzzle down.
      bz.set(0.5, 0.86, 0)
      bx.set(0, 0, 1)
      by.crossVectors(bz, bx)
      basis(bx, by, bz, turn)
      at.set(0.12, 0.13, k.back + 0.035)
        .applyQuaternion(quat[B.chest])
        .add(pos[B.chest])
      turn.premultiply(quat[B.chest])
    }
  }
  // Cloth on a body that sits, kneels or lies: it hangs straight down until it meets the floor.
  private hang(dt: number, time: number) {
    const { pos, quat } = this
    void dt
    by.set(0, 1, 0).applyQuaternion(quat[B.chest])
    const flat = 1 - ss(Math.abs(by.y), 0.45, 0.8)
    let at = -1
    for (let i = 0; i < 3; i++) {
      const b = B.cape1 + i
      if (i === 0) pos[b].set(0, 0.2, 0.13).applyQuaternion(quat[B.chest]).add(pos[B.chest])
      else
        pos[b]
          .set(0, i === 1 ? -0.4 : -0.42, 0.02)
          .applyQuaternion(quat[at])
          .add(pos[at])
      // Away from the back, level once the floor is too close.
      tmp.set(0, 0, 1).applyQuaternion(quat[i ? B.hips : B.chest])
      tmp.y = 0
      if (tmp.lengthSq() < 1e-3) tmp.set(0, 0, 1)
      tmp.normalize()
      const room = clamp((pos[b].y - 0.035) / 0.42, 0, 0.985)
      by.set(tmp.x * Math.sqrt(1 - room * room), -room, tmp.z * Math.sqrt(1 - room * room)).negate()
      bx.crossVectors(by, tmp)
      if (bx.lengthSq() < 1e-4) bx.set(1, 0, 0)
      bx.normalize()
      bz.crossVectors(bx, by)
      basis(bx, by, bz, qa)
      qb.copy(quat[i === 0 ? B.chest : i === 1 ? B.waist : B.hips])
      quat[b].copy(qa).slerp(qb, flat)
      at = b
    }
    for (let i = 0; i < 2; i++) {
      const b = B.tail1 + i
      if (i)
        pos[b]
          .set(0, -0.23, 0.03)
          .applyQuaternion(quat[b - 1])
          .add(pos[b - 1])
      else pos[b].set(0, 0.06, 0.05).applyQuaternion(quat[B.head]).add(pos[B.head])
      q1.copy(quat[B.head]).slerp(quat[B.chest], i ? 0.95 : 0.55)
      quat[b].copy(q1)
      if (!dead(this.mode)) quat[b].multiply(q2.setFromAxisAngle(X, Math.sin(time * 1.1 - i) * 0.02))
    }
  }
  // Springs for capes, tails and hair. Angles are positive when cloth swings back.
  private drape(p: Pose, dt: number, time: number, back: number, yawRate: number) {
    const { pos, quat } = this,
      forward = -this.mz * this.sp,
      air = clamp(-this.fall * 0.05, -0.2, 1.1) * this.air,
      wind = Math.sin(time * 1.1) * 0.02 + Math.sin(time * 2.7) * 0.012
    const aim = clamp(0.04 + Math.max(-0.05, forward * 0.085) + air + wind, -0.04, 1.35)
    const flutter = Math.min(1, this.sp * 0.12 + Math.abs(air))
    const step = Math.min(dt, 0.033)
    const hipsZ = pos[B.hips].z
    for (let i = 0; i < 3; i++) {
      const to =
        aim * [0.62, 0.95, 1.12][i] + Math.sin(time * 7.5 - i * 1.3) * 0.055 * flutter * (i + 1) * 0.6
      this.capeV[i] += ((to - this.capeA[i]) * [90, 62, 46][i] - this.capeV[i] * [13, 10, 8][i]) * step
      this.capeA[i] += this.capeV[i] * step
      // Legs push the cloth out.
      const clear = i === 0 ? 0 : clamp(Math.atan2(back - hipsZ - 0.07, i === 1 ? 0.5 : 0.62), 0, 1)
      if (this.capeA[i] < clear) {
        this.capeA[i] += (clear - this.capeA[i]) * 0.5
        this.capeV[i] = Math.max(0, this.capeV[i])
      }
      const side = clamp(-this.mx * this.sp * 0.05 - yawRate * 0.05, -0.5, 0.5) * (0.5 + i * 0.25)
      this.capeW[i] += ((side - this.capeS[i]) * 55 - this.capeW[i] * 9) * step
      this.capeS[i] += this.capeW[i] * step
    }
    const turn = q2
    for (let i = 0; i < 3; i++) {
      const b = B.cape1 + i
      if (i === 0) pos[b].set(0, 0.2, 0.13).applyQuaternion(quat[B.chest]).add(pos[B.chest])
      else
        pos[b]
          .set(0, i === 1 ? -0.4 : -0.42, 0.02)
          .applyQuaternion(quat[b - 1])
          .add(pos[b - 1])
      euler(turn, -this.capeA[i], this.twist * (0.5 - i * 0.2), this.capeS[i])
      quat[b].copy(turn)
      if (p.sit !== 'none') euler(quat[b], i ? -0.1 : 0, 0, 0)
    }
    for (let i = 0; i < 2; i++) {
      const to =
        clamp(forward * 0.05 + air * 0.8 + wind, -0.06, 0.95) * (i ? 1 : 0.55) +
        Math.sin(time * 6 - i) * 0.03 * flutter
      this.tailV[i] += ((to - this.tail[i]) * (i ? 52 : 80) - this.tailV[i] * (i ? 7 : 10)) * step
      this.tail[i] += this.tailV[i] * step
      const b = B.tail1 + i
      if (i)
        pos[b]
          .set(0, -0.23, 0.03)
          .applyQuaternion(quat[b - 1])
          .add(pos[b - 1])
      else pos[b].set(0, 0.06, 0.05).applyQuaternion(quat[B.head]).add(pos[B.head])
      q1.copy(quat[B.head]).slerp(quat[B.chest], i ? 0.95 : 0.55)
      quat[b].copy(q1).multiply(euler(turn, -this.tail[i], 0, this.capeS[i] * 0.5))
    }
  }
}
