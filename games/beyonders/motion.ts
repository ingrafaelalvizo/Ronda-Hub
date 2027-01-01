// Procedural animation. Bones are solved in model space (feet at the origin, facing -z) from gait, two-bone IK and keyed
// weapon poses. Nothing here allocates per frame.
import * as T from 'three'
import type { Tool } from './data'
import type { Look } from './look'
import { pieces } from './outfit-gear'
import { B, bind, body, names, type P3 } from './rig'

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
export type Chain = { pos: T.Vector3[]; quat: T.Quaternion[] }
const palm = (s: number): P3 => [-s * 0.024, -0.088, 0]
// Solves shoulder, elbow and wrist. `hint` is the side the elbow points to. Knees use flip = -1.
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
export class Motion implements Chain {
  pos = names.map((n) => V().fromArray(bind[n]))
  quat = names.map(() => Q())
  bodyPos = V()
  bodyQuat = Q()
  draw = 0 // 0 stowed, 1 in hand
  ignite = 0
  lit = false
  private lead = -1 // which foot is in front: -1 left, 1 right
  private lunge = 0
  offhand = 1 // light of the second saber, out while that hand does something else
  left = false // which pistol fired last
  private phase = Math.random()
  private sp = 0
  private mx = 0
  private mz = -1
  private crouch = 0
  private air = 0
  private fall = 0
  private land = 0
  private seat = 0
  private down = 0
  private lift = 0
  private aim = 0
  private rest = 9 // seconds since the last shot
  private kick = 0
  private twist = 0
  private bend = 0
  private blink = 1 + Math.random() * 3
  private glance = 0
  private gaze = 0
  private seed = Math.random() * 50
  private capeA = [0.05, 0.08, 0.1]
  private capeV = [0, 0, 0]
  private capeS = [0, 0, 0]
  private capeW = [0, 0, 0]
  private tail = [0, 0]
  private tailV = [0, 0]
  private spin = 0
  private g = [V().set(0.1, -0.3, -0.3), V().set(-0.1, -0.3, -0.3)] // smoothed weapon poses in the aim frame
  private d = [V().set(0, 1, 0), V().set(0, 1, 0)]
  private curl = [0.5, 0.5]
  private feet = [V(), V()]
  private tilt = [0, 0]
  private off = 0 // weight of a free hand gesture
  update(p: Pose, dt: number, t: number, k: Kit2, scale: number, yawRate: number) {
    if (p.held === 'freeze') return // stasis keeps the exact pose
    const { pos, quat } = this,
      time = t + this.seed
    const moving = p.sit === 'none' && !p.down && p.held !== 'choke' ? p.speed / scale : 0
    this.sp += (moving - this.sp) * near(moving > this.sp ? 14 : 11, dt)
    const turnIn = near(12, dt)
    this.mx += (p.dx - this.mx) * turnIn
    this.mz += (p.dz - this.mz) * turnIn
    const v = this.sp,
      walk = ss(v, 0.15, 0.9),
      run = ss(v, 3.2, 7.2)
    this.crouch += ((p.crouch ? 1 : 0) - this.crouch) * near(13, dt)
    const airborne = p.air && p.sit === 'none' && !p.down
    if (!airborne && this.air > 0.6) this.land = Math.min(1, 0.35 + Math.abs(this.fall) * 0.06)
    this.air += ((airborne ? 1 : 0) - this.air) * near(airborne ? 15 : 20, dt)
    this.fall += (p.vy - this.fall) * near(10, dt)
    this.land *= Math.exp(-dt * 7.5)
    this.seat += ((p.sit === 'none' ? 0 : 1) - this.seat) * near(14, dt)
    this.down += ((p.down ? 1 : 0) - this.down) * near(7, dt)
    this.lift += ((p.held === 'choke' ? 1 : 0) - this.lift) * near(8, dt)
    this.rest = p.kick > 0.05 || p.aim ? 0 : this.rest + dt
    if (p.kick > this.kick + 0.25) this.left = !this.left
    this.kick += (p.kick - this.kick) * near(p.kick > this.kick ? 70 : 18, dt)
    const stow =
      hideWeapon.has(p.act) ||
      p.down ||
      p.held !== 'none' ||
      p.sit === 'chair' ||
      p.sit === 'turret' ||
      p.sit === 'bike' ||
      !k.tool
    const out = p.drawn && !stow
    this.draw = clamp(this.draw + (out ? dt : -dt) * (k.tool === 'saber' ? 4.6 : 3.6), 0, 1)
    this.lit = k.tool === 'saber' && out && this.draw > 0.62
    this.ignite = clamp(this.ignite + (this.lit ? dt * 6 : -dt * 7), 0, 1)
    this.offhand += ((offhand.has(p.act) ? 0 : 1) - this.offhand) * near(20, dt)
    this.aim += ((p.aim ? 1 : 0) - this.aim) * near(16, dt)
    const armed = this.draw * (k.tool === 'saber' ? 1 : 0.85)

    // ---- Gait ----
    const cycle = (0.62 + 0.19 * Math.min(v, 4) + 0.1 * Math.max(0, v - 4)) * (1 + this.crouch * 0.25)
    if (v > 0.1) this.phase = (this.phase + dt * cycle) % 1
    const duty = lerp(0.6, 0.26, run),
      stride = Math.min(lerp(0.3, 0.5, run), (v * duty) / cycle / 2) * (1 - this.crouch * 0.2)
    let face = Math.atan2(-this.mx, -this.mz)
    if (Math.abs(face) > 1.85) face -= Math.sign(face) * Math.PI
    const hipYaw = clamp(face * 0.62, -0.75, 0.75) * walk,
      ml = Math.hypot(this.mx, this.mz) || 1,
      ux = this.mx / ml,
      uz = this.mz / ml
    const ready = Math.max(this.draw, this.aim),
      spread = lerp(lerp(0.105, 0.16, ready), lerp(0.1, 0.045, run), walk),
      stagger = lerp(lerp(0.035, 0.13, ready), 0, walk)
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
        x = s * spread,
        z = -s * this.lead * (stagger + deep * 0.15)
      f.set(
        x * cy + z * sy + ux * along * stride * walk,
        up * walk + (s * front > 0 ? going * 0.07 * (1 - walk) : 0),
        -x * sy + z * cy + uz * along * stride * walk,
      )
      this.tilt[i] = tip * walk * (this.mz > 0.3 ? -0.5 : 1) - (s * this.lead < 0 ? deep * 0.5 : 0)
      if (s * this.lead < 0) f.y += deep * 0.05
      back = Math.max(back, f.z)
    }
    const mid = this.phase - duty / 2,
      bounce = Math.cos(4 * Math.PI * mid)
    const breath = Math.sin(time * 1.55)
    const hips = pos[B.hips]
    hips.set(
      Math.sin(2 * Math.PI * mid) * 0.014 * walk * (1 - run) +
        Math.sin(time * 0.55) * 0.016 * (1 - walk) * (1 - ready * 0.6),
      body.hip -
        0.012 -
        ready * 0.03 +
        bounce * lerp(0.016, -0.042, run) * walk -
        run * 0.045 -
        this.crouch * 0.34 -
        this.land * 0.24 -
        deep * 0.075 +
        breath * 0.0022,
      run * 0.02 - deep * 0.1,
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
    if (this.seat > 0.01) {
      hips.lerp(tmp.set(0, bike ? 0.72 : 0.53, bike ? 0.1 : 0.06), this.seat)
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1
        this.feet[i].lerp(bike ? tmp.set(s * 0.2, 0.16, 0.16) : tmp.set(s * 0.13, 0, -0.44), this.seat)
        this.tilt[i] = lerp(this.tilt[i], bike ? -0.3 : 0, this.seat)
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
    if (this.down > 0.01) {
      this.feet[0].lerp(tmp.set(-0.2, 0.02, -0.05), this.down)
      this.feet[1].lerp(tmp.set(0.16, 0.3, -0.24), this.down)
      hips.lerp(tmp.set(0, body.hip - 0.02, 0), this.down)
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
    const counter = Math.cos(2 * Math.PI * this.phase) * lerp(0.1, 0.24, run) * walk * (1 - ready * 0.65),
      toward = -uz * walk,
      lean =
        (0.03 * walk + 0.2 * run) * toward +
        this.crouch * 0.34 +
        this.land * 0.2 -
        this.hitBack(p) +
        (bike ? 0.72 * this.seat : 0) +
        this.bend,
      roll = -ux * 0.09 * walk + clamp(yawRate * 0.02 * walk, -0.14, 0.14)
    const pitch = clamp(p.pitch, -1.2, 1.2) * (1 - this.down) * (1 - this.lift)
    euler(
      quat[B.hips],
      -lean * 0.42,
      hipYaw - counter * 0.7 + dance * 0.25,
      roll * 0.5 + Math.sin(2 * Math.PI * mid) * 0.035 * walk + dance * 0.12,
    )
    euler(
      quat[B.waist],
      -lean * 0.72 + pitch * 0.16,
      hipYaw * 0.4 + this.twist * 0.4,
      roll * 0.75 - dance * 0.05,
    )
    euler(
      quat[B.chest],
      -lean + pitch * 0.38 - breath * 0.008 - this.air * (p.jet ? 0.12 : 0),
      this.twist + counter,
      roll,
    )
    // Eyes wander a little when nothing happens.
    this.glance -= dt
    if (this.glance < 0) {
      this.glance = 1.5 + Math.random() * 4
      this.gaze = (Math.random() - 0.5) * 0.9
    }
    const look =
      this.gaze *
      (1 - walk) *
      (1 - ready) *
      (p.act === 'none' || p.act === 'talk' ? 1 : 0) *
      (1 - this.seat * 0.5)
    const nod =
      p.act === 'talk'
        ? Math.sin(time * 5.1) * 0.05 + Math.sin(time * 2.3) * 0.05
        : p.act === 'beam'
          ? 0.35
          : dance * 0.1
    const headTurn = this.twist * 0.08
    euler(
      quat[B.head],
      pitch * 0.78 -
        lean * 0.18 +
        nod +
        this.lift * 0.34 -
        (p.held === 'cuffed' ? 0.42 : 0) +
        (bike ? 0.1 : 0),
      this.headYaw(look, dt) + headTurn,
      roll * 0.3 +
        Math.sin(time * 0.7) * 0.02 -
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
      // The ankle leads the sole when the toe stays down.
      const tip = this.tilt[i],
        f = this.feet[i]
      tmp2.set(f.x, f.y + body.ankle, f.z)
      pos[a + 2].copy(limb(this, a, a + 1, tmp2, body.thigh, body.shin, hint, -1))
      euler(quat[a + 2], tip, hipYaw - s * 0.14 * (1 - run), 0)
      back = Math.max(back, pos[a + 1].z)
    }
    // ---- Arms ----
    this.arms(p, dt, time, k, { walk, run, armed, ready, gesture, swing, sword })
    // ---- Lids ----
    this.blink -= dt
    if (this.blink < 0) this.blink = 1.6 + Math.random() * 4
    const shut = Math.max(
      this.down > 0.6 ? 1 : 0,
      this.blink < 0.14 ? 1 - Math.abs(this.blink - 0.07) / 0.07 : 0,
      this.lift * 0.5,
      p.hurt * 0.8,
    )
    pos[B.lids]
      .set(k.pivot[0], k.pivot[1] - body.neck, k.pivot[2])
      .applyQuaternion(quat[B.head])
      .add(pos[B.head])
    quat[B.lids].copy(quat[B.head]).multiply(q1.setFromAxisAngle(X, -0.82 * shut))
    this.drape(p, dt, time, back, yawRate)
    // ---- Whole body ----
    const lay = this.down
    this.bodyPos.set(
      0,
      lay * 0.13 + this.lift * 0.36 + (p.held === 'choke' ? Math.sin(time * 2.1) * 0.03 : 0),
      lay * -0.85,
    )
    euler(
      this.bodyQuat,
      lay * 1.5 + (p.jet ? -0.1 * toward : 0),
      0,
      p.held === 'whip' ? Math.sin(time * 6) * 0.05 : 0,
    )
  }
  private yaw = 0
  private headYaw(to: number, dt: number) {
    this.yaw += (to - this.yaw) * near(5, dt)
    return this.yaw
  }
  private hitBack(p: Pose) {
    return p.hurt * 0.3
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
  wide = 1 // shoulder width from the build
  private arms(
    p: Pose,
    dt: number,
    time: number,
    k: Kit2,
    w: {
      walk: number
      run: number
      armed: number
      ready: number
      gesture: boolean
      swing: boolean
      sword: boolean
    },
  ) {
    const { pos, quat } = this,
      { walk, run } = w,
      tool = k.tool
    for (const s of [-1, 1])
      pos[s < 0 ? B.armL : B.armR]
        .set(s * body.shoulderX * this.wide, body.shoulder - body.chest, 0)
        .applyQuaternion(quat[B.chest])
        .add(pos[B.chest])
    // Weapons follow the view, not the swaying chest.
    origin.copy(pos[B.chest])
    origin.y += 0.22
    euler(aimQ, clamp(p.pitch, -1.2, 1.2) * (1 - this.down), 0, 0)
    // ---- Wanted weapon poses ----
    const [gR, gL] = oHand
    const [dR, dL] = bladeW
    const bob = Math.sin(4 * Math.PI * this.phase) * 0.012 * walk,
      sway = Math.sin(time * 1.3) * 0.004
    let rate = 15
    if (tool === 'saber') {
      if (w.swing) {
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
      } else {
        gR.set(
          lerp(0.15, 0.105, a),
          lerp(heavy ? -0.32 : -0.19, heavy ? -0.24 : -0.062, a),
          -m.stock * 0.62 - 0.08,
        )
        dR.set(lerp(-0.05, 0, a), lerp(-0.02, 0, a), -1)
        gR.lerp(tmp.set(0.13, -0.33, -0.2), sprint)
        dR.lerp(tmp.set(-0.75, 0.52, -0.45), sprint)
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
        const u = pulse(p.actT, 0.2, 0.9, 0.3)
        gR.lerp(tmp.set(0.12, -0.25, -0.26), u)
        dR.lerp(tmp.set(-0.3, 0.55, -0.7), u)
        gL.lerp(tmp.set(-0.12, -0.25, -0.28), u)
        dL.lerp(tmp.set(0.3, 0.55, -0.7), u)
      }
      if (r || l) rate = 45
    }
    const f = near(rate, dt)
    this.g[0].lerp(gR, f)
    this.g[1].lerp(gL, f)
    this.d[0].lerp(dR.normalize(), f).normalize()
    this.d[1].lerp(dL.normalize(), f).normalize()
    // ---- Free hands ----
    const relaxed = (s: number, out: T.Vector3) => {
      const cyc = Math.sin(2 * Math.PI * (this.phase + (s > 0 ? 0 : 0.5)) + 1.2) * walk
      out.set(
        s * (0.245 * this.wide + 0.01) - s * run * 0.05,
        lerp(-0.37, -0.12, run * walk) + Math.max(0, -cyc) * 0.1 * run,
        -0.035 - run * 0.12 + cyc * lerp(0.17, 0.27, run),
      )
      if (this.air > 0.02)
        out.lerp(
          tmp.set(s * 0.42, p.jet ? -0.2 : -0.02 + Math.sin(time * 6 + s) * 0.03, p.jet ? 0.05 : -0.08),
          this.air * 0.85,
        )
      out.applyQuaternion(quat[B.chest]).add(pos[B.chest])
    }
    const stance = ss(this.draw, 0.5, 1),
      pair = tool === 'pistols' || (tool === 'saber' && k.hilt === 'twin')
    for (const i of [1, 0]) {
      const s = i ? 1 : -1,
        a = i ? B.armR : B.armL,
        h = a + 2,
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
      const freeGesture = (i === 0 && w.gesture) || (this.draw < 0.3 && this.emote(p))
      let curl = 0.55
      if (uses && this.draw > 0.02 && !(i === 0 && w.gesture)) {
        // Reach for the holster, then bring the weapon up.
        if (this.draw < 1) {
          this.stowed(i, k, hold, q2)
          g.lerp(hold, 1 - stance)
          if (this.draw < 0.5) {
            relaxed(s, hold)
            g.lerp(hold, 1 - ss(this.draw, 0, 0.45))
          }
        }
        if (this.draw < 0.3) {
          hint.set(s * 0.4, -0.3, 1)
          reach(this, s, g, null, hint, 0.5)
        } else {
          if (tool === 'saber') saberHand(d, pos[a], g, handQ)
          else handQ.copy(quat[wb]).multiply(gunHold)
          hint.set(s * 0.75, -0.75, 0.35)
          reach(this, s, g, handQ, hint, 1)
        }
        curl = 1
      } else if (freeGesture) this.free(p, i, time, k)
      else if (i === 0 && tool && this.draw > 0.45 && !pair && this.support(p, tool, k, w)) curl = 1
      else if (!this.posed(p, s, time)) {
        relaxed(s, g)
        hint.set(s * 0.35, -0.15, 1).applyQuaternion(quat[B.chest])
        reach(this, s, g, null, hint, 0.5 + run * 0.35)
      }
      void curl
      // The weapon sits where the hand really is.
      if (uses && tool) {
        if (this.draw > 0.5 && !(i === 0 && w.gesture))
          pos[wb].fromArray(palm(s)).applyQuaternion(quat[h]).add(pos[h])
        else {
          this.stowed(i, k, pos[wb], quat[wb])
        }
      }
    }
  }
  // Second hand on a fore grip or a long hilt.
  private support(p: Pose, tool: Tool, k: Kit2, w: { run: number; sword: boolean }) {
    const { pos, quat } = this
    if (tool === 'saber') {
      if (w.run > 0.45 || k.hilt === 'curved') return false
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
    gripW[0].fromArray(palm(1)).applyQuaternion(quat[B.handR]).add(pos[B.handR])
    tmp.fromArray(m.fore).applyQuaternion(quat[B.weapR])
    gripW[0].add(tmp)
    if (p.act === 'reload') {
      // Magazine out, a new one from the belt, and back.
      const u = p.actT
      tmp.set(0, -0.1, -0.12).applyQuaternion(quat[B.weapR]).add(pos[B.weapR])
      hold.set(-0.17, body.hip + 0.06, -0.1)
      const mag = u < 0.35 ? ss(u, 0, 0.25) : 1 - ss(u, 1.15, 1.4),
        belt = u > 0.35 && u < 0.95 ? pulse(u - 0.35, 0.22, 0.12, 0.26) : 0
      tmp.fromArray(palm(1)).applyQuaternion(quat[B.handR]).add(pos[B.handR])
      dir.set(0, -0.09, -0.12).applyQuaternion(quat[B.weapR])
      tmp.add(dir)
      gripW[0].lerp(tmp, mag).lerp(hold, belt)
    }
    // Palm under the barrel, fingers around the far side.
    bz.set(0, 0, 1).applyQuaternion(quat[B.weapR])
    bx.set(0, 1, 0).applyQuaternion(quat[B.weapR])
    by.crossVectors(bz, bx)
    basis(bx, by, bz, handQ)
    handQ.multiply(q1.setFromAxisAngle(Z, tool === 'repeater' ? 0.9 : 0.35))
    hint.set(-0.5, -0.9, 0.1)
    reach(this, -1, gripW[0], handQ, hint, 0.8)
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
    if (p.down) {
      out.set(s > 0 ? 0.42 : -0.5, s > 0 ? 0.98 : 1.5, s > 0 ? -0.1 : 0.04)
      hint.set(s * 0.5, -0.2, 0.6)
      reach(this, s, out, null, hint, 0.35)
      return true
    }
    if (this.seat > 0.4) {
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
  // Springs for capes, tails and hair. Angles are positive when cloth swings back.
  private drape(p: Pose, dt: number, time: number, back: number, yawRate: number) {
    const { pos, quat } = this,
      forward = -this.mz * this.sp,
      air = clamp(-this.fall * 0.05, -0.2, 1.1) * this.air,
      wind = Math.sin(time * 1.1) * 0.02 + Math.sin(time * 2.7) * 0.012
    const aim = clamp(0.04 + Math.max(-0.05, forward * 0.085) + air + wind, -0.04, 1.35) * (1 - this.down)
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
