// Lab explorers. `Hero` poses one rig from game state, `Crew` draws every rig with a handful of instanced meshes.
import * as T from 'three'
import type { World } from '../common/stage'
import { body } from './move'
import { ball, fuse, hoop, pill, put, rod, slab } from './shapes'

export type Mood = 'calm' | 'happy' | 'scared' | 'dizzy' | 'focus' | 'wink'
const moods: Mood[] = ['calm', 'happy', 'scared', 'dizzy', 'focus', 'wink']
export type Look = {
  x: number
  y: number
  vx: number
  vy: number
  g: number
  face: number
  ground: boolean
  climb: boolean
  carry: boolean
  push: boolean
  stun: boolean
  held: boolean
  dead: boolean
  ax: number
  ay: number
  armed: boolean
  recording: boolean
}
export const emotes = ['Wave', 'Dance', 'Cheer', 'Laugh', 'Oops', 'Love'] as const
const up = new T.Vector3(0, 1, 0),
  lag = (v: number, to: number, rate: number, dt: number) => v + (to - v) * (1 - Math.exp(-rate * dt)),
  clamp = T.MathUtils.clamp
const thigh = 0.185,
  shin = 0.18,
  upper = 0.17,
  fore = 0.17
const joints = [
  'shell',
  'face',
  'torso',
  'pack',
  'core',
  'gun',
  'muzzle',
  'thighL',
  'thighR',
  'shinL',
  'shinR',
  'bootL',
  'bootR',
  'armL',
  'armR',
  'foreL',
  'foreR',
  'handL',
  'handR',
] as const
type Joint = (typeof joints)[number]
export class Hero {
  root = new T.Object3D()
  joint = Object.fromEntries(joints.map((k) => [k, new T.Object3D()])) as Record<Joint, T.Object3D>
  hidden = true
  mood: Mood = 'calm'
  eye = { x: 0, y: 0, blink: 0 }
  // Set by the scene.
  emote = -1
  emoteAt = -99
  tool = new T.Vector3() // world position of the muzzle
  z = 0
  stepped = false // a foot touched the floor in this frame
  private tumble = new T.Object3D()
  private squash = new T.Object3D()
  private yaw = new T.Object3D()
  private torso = new T.Object3D()
  private neck = new T.Object3D()
  private stride = 0
  private beat = 0
  private stretch = { v: 0, x: 1 }
  private turn = 0
  private angle = 0
  private lean = 0
  private roll = 0
  private spin = 0
  private aim = new T.Vector2()
  private kick = 0
  private air = 0
  private rest = 0
  private born = 9
  private blinkAt = 2
  private fidget = 0
  private was = { ground: true, vy: 0, dead: true, g: 0, x: 0, y: 0 }
  private hand = [new T.Vector3(0.3, 0.3, 0.1), new T.Vector3(-0.3, 0.3, 0.1)]
  private foot = [new T.Vector3(0.1, 0, 0), new T.Vector3(-0.1, 0, 0)]
  constructor(readonly seed = Math.random()) {
    this.root.add(this.tumble)
    this.tumble.add(this.squash)
    this.squash.position.y = -body.tall
    this.squash.add(this.yaw)
    this.yaw.add(
      this.torso,
      ...(
        [
          'thighL',
          'thighR',
          'shinL',
          'shinR',
          'bootL',
          'bootR',
          'armL',
          'armR',
          'foreL',
          'foreR',
          'handL',
          'handR',
          'gun',
          'muzzle',
        ] as const
      ).map((k) => this.joint[k]),
    )
    this.torso.add(this.neck, this.joint.torso, this.joint.pack, this.joint.core)
    this.neck.add(this.joint.shell, this.joint.face)
    this.root.traverse((o) => (o.matrixAutoUpdate = true))
  }
  // Squash and stretch impulses from the scene. Positive stretches.
  pop(power: number) {
    this.stretch.v += power
  }
  recoil() {
    this.kick = 1
    this.pop(-1.2)
  }
  flip(power: number) {
    this.spin = power
  }
  // Leave a portal at an angle and swing back upright.
  twist(angle: number) {
    this.angle += angle
  }
  play(n: number, t: number) {
    this.emote = n
    this.emoteAt = t
  }
  pose(s: Look, dt: number, t: number) {
    const { was, stretch } = this
    this.hidden = s.dead
    if (s.dead) {
      was.dead = true
      return
    }
    if (was.dead) {
      was.dead = false
      this.born = 0
      this.spin = this.roll = 0
      this.stretch = { v: 5, x: 0.4 }
    }
    this.born += dt
    const side = s.g > 1,
      along = side ? s.vy : s.vx, // speed along the floor
      ups = [1, -1, 1, -1][s.g],
      rise = (side ? s.vx : s.vy) * ups,
      speed = Math.abs(along)
    // Direction of local +x after the body turned with gravity.
    const sense = [1, -1, -1, 1][s.g],
      face = s.face * sense,
      angle = [0, Math.PI, -Math.PI / 2, Math.PI / 2][s.g]
    this.angle +=
      Math.atan2(Math.sin(angle - this.angle), Math.cos(angle - this.angle)) * (1 - Math.exp(-dt * 13))

    // ── Springs ──
    if (s.ground && !was.ground) this.pop(-clamp(-was.vy * 0.42, 1, 7.5))
    if (!s.ground && was.ground && rise > 4) this.pop(3.4)
    stretch.v += (-(stretch.x - 1) * 260 - stretch.v * 17) * dt
    stretch.x = clamp(stretch.x + stretch.v * dt, 0.45, 1.6)
    this.kick = lag(this.kick, 0, 11, dt)
    this.air = s.ground || s.climb ? 0 : this.air + dt
    const still = s.ground && speed < 0.4 && !s.push && !s.carry && !s.stun
    this.rest = still ? this.rest + dt : 0
    const age = t - this.emoteAt,
      acting = age < 2.6 ? this.emote : -1

    // ── Heading ──
    const yaw = s.climb ? Math.PI * 0.97 : acting >= 0 && still ? face * 0.35 : face * (s.push ? 1.3 : 0.98)
    this.turn = lag(this.turn, yaw, 15, dt)
    const moving = s.ground && speed > 0.4
    this.stride += dt * clamp(speed, 0, 9) * 2.05 * Math.sign(along * sense * (this.turn || 1) || 1)
    const w = this.stride * 1.15,
      beat = Math.floor(w / Math.PI)
    this.stepped = moving && beat !== this.beat
    this.beat = beat
    const gait = moving ? clamp(speed / 5, 0.25, 1) : 0
    const breath = Math.sin(t * 2.3 + this.seed * 9)

    // ── Root ──
    this.root.position.set(s.x, s.y, this.z)
    this.root.rotation.z = this.angle
    this.spin = s.stun ? 9 : lag(this.spin, 0, 2.6, dt)
    this.roll =
      s.stun || Math.abs(this.spin) > 0.6
        ? this.roll + this.spin * dt * -face
        : Math.atan2(Math.sin(this.roll), Math.cos(this.roll)) * Math.exp(-dt * 12)
    this.tumble.rotation.z = this.roll
    const fly = s.ground || s.climb ? 0 : clamp(Math.abs(rise) * 0.011, 0, 0.22),
      grow = Math.min(1, this.born * 5),
      tall = (stretch.x + fly) * grow
    this.squash.scale.set(grow / Math.sqrt(tall / grow || 1), tall, grow / Math.sqrt(tall / grow || 1))
    this.squash.position.y = -body.tall
    this.yaw.rotation.y = this.turn

    // ── Hips and torso ──
    const bob = moving ? Math.abs(Math.sin(w)) * 0.055 * gait - 0.02 : still ? breath * 0.006 : 0
    let crouch = s.ground ? clamp((1 - stretch.x) * 0.25, 0, 0.14) : 0
    let lean = moving ? 0.1 + gait * 0.2 : s.ground ? 0 : clamp(rise * -0.018, -0.12, 0.3)
    if (s.push) lean = 0.42
    if (s.climb) lean = 0.05
    if (s.held) lean = -0.25
    let twist = moving ? Math.sin(w) * 0.2 * gait : 0,
      sway = 0
    if (acting === 1) {
      twist = Math.sin(t * 9) * 0.6
      sway = Math.sin(t * 9) * 0.16
      crouch = Math.abs(Math.sin(t * 9)) * 0.07
    }
    if (acting === 2) crouch = -Math.abs(Math.sin(t * 8)) * 0.13
    if (acting === 3) lean = -0.18 + Math.sin(t * 22) * 0.05
    if (acting === 4) lean = 0.22
    this.lean = lag(this.lean, lean, 14, dt)
    const hip = 0.37 + bob - crouch
    this.torso.position.set(sway * 0.4, hip, 0)
    this.torso.rotation.set(this.lean, twist, sway)
    const swell = 1 + (still ? breath * 0.015 : 0)
    this.joint.torso.scale.set(swell, 1, swell)

    // ── Head ──
    const far = Math.hypot(s.ax, s.ay) || 1,
      dx = s.ax / far,
      dy = s.ay / far
    this.aim.set(lag(this.aim.x, dx, 18, dt), lag(this.aim.y, dy, 18, dt))
    // Aim in body space: forward along the face, up against gravity.
    const c = Math.cos(-this.angle),
      n = Math.sin(-this.angle),
      fx = (this.aim.x * c - this.aim.y * n) * face,
      fy = this.aim.x * n + this.aim.y * c
    this.fidget = this.rest > 5 ? (this.rest - 5) % 9 : 9
    let headYaw = s.climb ? 0 : clamp((1 - fx) * -0.5 * face, -0.9, 0.9) - this.turn * 0.3,
      headPitch = clamp(-fy * 0.55, -0.5, 0.45)
    if (this.fidget < 1.6) {
      headYaw = -this.turn * 0.9
      headPitch = 0
    }
    if (acting >= 0) {
      headYaw = -this.turn * 0.8
      headPitch = acting === 3 ? -0.3 : acting === 4 ? 0.35 : Math.sin(t * 6) * 0.06
    }
    this.neck.position.set(0, 0.25, 0.015)
    this.neck.rotation.set(
      lag(this.neck.rotation.x, headPitch - this.lean * 0.75, 14, dt),
      lag(this.neck.rotation.y, headYaw - twist * 0.6, 12, dt),
      lag(this.neck.rotation.z, acting === 5 ? 0.25 : acting === 1 ? -sway : 0, 12, dt),
    )

    // ── Legs ──
    for (const k of [0, 1]) {
      const sign = k ? -1 : 1,
        phase = w + (k ? Math.PI : 0),
        goal = tmp.set(sign * 0.105, 0.05, 0)
      if (moving) {
        goal.z = Math.cos(phase) * 0.27 * gait
        goal.y = 0.05 + Math.max(0, -Math.sin(phase)) * 0.19 * gait
      } else if (s.climb) {
        goal.y = 0.05 + Math.max(0, Math.sin(s.y * 4.4 + k * Math.PI)) * 0.2
        goal.z = 0.13
      } else if (s.held) goal.set(sign * 0.13, 0.12 + Math.sin(t * 11 + k * 2) * 0.05, 0.22)
      else if (!s.ground) {
        const open = clamp(this.air * 6, 0, 1)
        goal.y = 0.05 + (k ? 0.02 : 0.16) * open + (rise < 0 ? Math.sin(t * 16 + k * 3) * 0.03 : 0)
        goal.z = (k ? -0.17 : 0.1) * open
      } else if (acting === 1) {
        goal.x = sign * 0.15
        goal.y = 0.05 + Math.max(0, Math.sin(t * 9 + k * Math.PI)) * 0.09
      } else goal.x = sign * 0.12
      const f = this.foot[k].lerp(goal, 1 - Math.exp(-dt * (moving ? 34 : 18)))
      const top = ends[0].set(sign * 0.095, hip, 0)
      this.limb(k ? 'thighR' : 'thighL', k ? 'shinR' : 'shinL', top, f, thigh, shin, bendKnee)
      const boot = this.joint[k ? 'bootR' : 'bootL']
      boot.position.copy(f)
      boot.rotation.x = moving ? clamp(-Math.sin(phase) * 0.7 * gait, -0.6, 0.9) : s.ground ? 0 : 0.45
    }

    // ── Arms ──
    this.torso.updateMatrix()
    const armed = s.armed && !s.carry && !s.climb && !s.push && !s.stun && !s.held && acting < 0
    const near = this.turn > 0 ? 1 : 0 // the arm closest to the camera holds the launcher
    for (const k of [0, 1]) {
      const sign = k ? -1 : 1,
        shoulder = ends[1].set(sign * 0.225, 0.2, 0).applyMatrix4(this.torso.matrix),
        goal = tmp.set(sign * 0.33, 0.33, 0.05)
      const swing = Math.cos(w + (k ? 0 : Math.PI))
      if (moving) goal.set(sign * 0.29, 0.38 + Math.abs(swing) * 0.05, swing * 0.24 * gait + 0.05)
      if (!s.ground)
        goal.set(
          sign * 0.4,
          0.45 + clamp(-rise * 0.03, 0, 0.42) + (rise < 0 ? Math.sin(t * 19 + k * 2) * 0.06 : 0),
          0.04,
        )
      if (s.push) goal.set(sign * 0.13, 0.62, 0.4)
      if (s.carry) goal.set(sign * 0.42, 1.2, 0.02)
      if (s.climb) goal.set(sign * 0.15, 0.85 + Math.sin(s.y * 4.4 + k * Math.PI) * 0.14, 0.27)
      if (s.stun || s.held) goal.set(sign * 0.44, 0.72 + Math.sin(t * 17 + k * 2.4) * 0.16, 0.1)
      if (armed && k === near)
        goal.set(sign * 0.2 + 0, 0.6 + fy * 0.36, 0.16 + Math.max(0.05, fx) * 0.27 - this.kick * 0.15)
      if (this.fidget < 1.6 && k !== near) goal.set(sign * 0.22, 0.92 + Math.sin(t * 13) * 0.03, 0.3)
      if (s.recording && k !== near && !s.carry) goal.set(sign * 0.12, 0.72, 0.33)
      if (acting === 0 && k !== near) goal.set(sign * 0.42 + Math.sin(t * 12) * 0.1, 1.1, 0.12)
      if (acting === 1) goal.set(sign * 0.4, 0.62 + Math.sin(t * 9 + k * Math.PI) * 0.36, 0.12)
      if (acting === 2) goal.set(sign * 0.3, 1.22 + Math.sin(t * 16) * 0.05, 0.05)
      if (acting === 3) goal.set(sign * 0.13, 0.46, 0.27)
      if (acting === 4) goal.set(sign * 0.13, 0.98, 0.32)
      if (acting === 5) goal.set(sign * 0.09, 0.58 + Math.sin(t * 7) * 0.02, 0.34)
      const h = this.hand[k].lerp(goal, 1 - Math.exp(-dt * (armed && k === near ? 32 : 20)))
      this.limb(k ? 'armR' : 'armL', k ? 'foreR' : 'foreL', shoulder, h, upper, fore, bendElbow)
      this.joint[k ? 'handR' : 'handL'].position.copy(h)
    }
    const { gun, muzzle } = this.joint
    gun.visible = muzzle.visible = armed || (s.armed && acting >= 0)
    const h = this.hand[near]
    gun.position.copy(h)
    // The barrel points at the cursor even when the arm bends.
    gun.quaternion.setFromUnitVectors(forward, tmp.set(0, fy, Math.max(0.12, fx)).normalize())
    muzzle.position.copy(gun.position)
    muzzle.quaternion.copy(gun.quaternion)

    // ── Face ──
    this.blinkAt -= dt
    if (this.blinkAt < -0.13) this.blinkAt = 1.6 + Math.random() * 3.4
    this.eye.blink = this.blinkAt < 0 ? 1 : 0
    this.eye.x = lag(this.eye.x, clamp(fx * 0.3 * face, -1, 1), 10, dt)
    this.eye.y = lag(this.eye.y, fy * 0.6, 10, dt)
    this.mood = s.stun
      ? 'dizzy'
      : acting === 0 || acting === 1 || acting === 2 || acting === 3 || acting === 5
        ? 'happy'
        : acting === 4 || rise < -13 || s.held
          ? 'scared'
          : s.push || s.carry
            ? 'focus'
            : this.fidget < 1.6
              ? 'wink'
              : 'calm'
    was.ground = s.ground
    was.vy = rise
    this.root.updateMatrixWorld(true)
    this.tool.set(0, 0, 0.26).applyMatrix4(gun.matrixWorld)
  }
  // Two bones between a and b with a fixed bend direction, all in yaw space.
  // Limbs stretch a little to reach a carried cube.
  private limb(one: Joint, two: Joint, a: T.Vector3, b: T.Vector3, l1: number, l2: number, bend: T.Vector3) {
    dir.copy(b).sub(a)
    const long = clamp(dir.length() / (l1 + l2), 1, 1.75)
    l1 *= long
    l2 *= long
    const l = Math.min(dir.length(), (l1 + l2) * 0.999)
    dir.normalize()
    b.copy(a).addScaledVector(dir, l)
    const d = (l * l + l1 * l1 - l2 * l2) / (2 * l || 1),
      h = Math.sqrt(Math.max(0, l1 * l1 - d * d))
    out.copy(bend).addScaledVector(dir, -bend.dot(dir)).normalize()
    mid.copy(a).addScaledVector(dir, d).addScaledVector(out, h)
    this.bone(this.joint[one], a, mid, long)
    this.bone(this.joint[two], mid, b, long)
  }
  private bone(o: T.Object3D, a: T.Vector3, b: T.Vector3, long: number) {
    o.scale.y = long
    o.position.copy(a).add(b).multiplyScalar(0.5)
    o.quaternion.setFromUnitVectors(up, seg.copy(b).sub(a).normalize())
  }
}
const tmp = new T.Vector3(),
  dir = new T.Vector3(),
  out = new T.Vector3(),
  mid = new T.Vector3(),
  seg = new T.Vector3(),
  forward = new T.Vector3(0, 0, 1),
  bendKnee = new T.Vector3(0, 0, 1),
  bendElbow = new T.Vector3(0, -0.5, -1),
  ends = [new T.Vector3(), new T.Vector3()]

// ── Drawing ───────────────────────────────────────────────────────────────────────────────────────────
const white = 0xffffff,
  cream = 0xf3ecdd,
  dark = 0x23272f
const geometry = () => ({
  shell: fuse([
    put(ball(0.335, 30, 22), white, { at: [0, 0.3, 0], size: [1.03, 0.94, 1] }),
    ...[-1, 1].flatMap((s) => [
      put(rod(0.12, 0.08, 22), 0xb9bec9, { at: [s * 0.335, 0.29, -0.01], turn: [0, 0, Math.PI / 2] }),
      put(rod(0.075, 0.1, 18), dark, { at: [s * 0.345, 0.29, -0.01], turn: [0, 0, Math.PI / 2] }),
    ]),
    put(hoop(0.262, 0.032, 34), 0xc9ced9, { at: [0, 0.3, 0.215], size: [1.03, 0.8, 1.1] }),
    put(rod(0.012, 0.17, 8), dark, { at: [0.2, 0.62, -0.1], turn: [-0.2, 0, -0.28] }),
    put(hoop(0.18, 0.04, 28), dark, { at: [0, 0.01, 0], turn: [Math.PI / 2, 0, 0] }),
  ]),
  face: put(new T.SphereGeometry(0.305, 26, 18, Math.PI / 2 - 0.95, 1.9, Math.PI / 2 - 0.72, 1.44), white, {
    at: [0, 0.3, 0.052],
    turn: [0, 0, 0],
  }),
  torso: fuse([
    put(ball(0.225, 24, 18), white, { at: [0, 0.115, 0], size: [1.06, 1.02, 0.96] }),
    put(hoop(0.212, 0.026, 30), dark, { at: [0, 0.01, 0], turn: [Math.PI / 2, 0, 0], size: [1.04, 0.96, 1] }),
    put(slab(0.2, 0.13, 0.05, 0.02), 0xd9dde5, { at: [0, 0.14, 0.205] }),
  ]),
  pack: fuse([
    put(slab(0.3, 0.3, 0.15, 0.05), 0x4a515e, { at: [0, 0.14, -0.235] }),
    ...[-1, 1].map((s) => put(pill(0.05, 0.17), 0xd9dde5, { at: [s * 0.105, 0.14, -0.31] })),
  ]),
  core: fuse([
    put(rod(0.035, 0.02, 14), white, { at: [0.045, 0.145, 0.234], turn: [Math.PI / 2, 0, 0] }),
    put(slab(0.055, 0.02, 0.02, 0.005, 1), white, { at: [-0.045, 0.165, 0.234] }),
    put(slab(0.055, 0.02, 0.02, 0.005, 1), white, { at: [-0.045, 0.125, 0.234] }),
    put(slab(0.05, 0.2, 0.03, 0.01, 1), white, { at: [0, 0.14, -0.315] }),
  ]),
  tip: put(ball(0.035, 12, 10), white, { at: [0.225, 0.71, -0.118] }),
  thigh: put(pill(0.082, thigh - 0.05), white),
  shin: put(pill(0.075, shin - 0.05), cream),
  arm: put(pill(0.068, upper - 0.05), white),
  fore: put(pill(0.063, fore - 0.05), cream),
  boot: fuse([
    put(slab(0.17, 0.12, 0.26, 0.055, 3), white, { at: [0, 0.015, 0.035] }),
    put(slab(0.18, 0.04, 0.275, 0.018, 1), dark, { at: [0, -0.035, 0.035] }),
  ]),
  hand: put(ball(0.082, 14, 10), cream),
  gun: fuse([
    put(slab(0.1, 0.13, 0.26, 0.035), 0xe6e9ef, { at: [0, 0.02, 0.1] }),
    put(slab(0.05, 0.12, 0.07, 0.02), dark, { at: [0, -0.07, 0.04] }),
    ...[0, 1, 2].map((i) =>
      put(slab(0.02, 0.025, 0.12, 0.008, 1), dark, {
        at: [Math.sin(i * 2.094) * 0.06, 0.03 + Math.cos(i * 2.094) * 0.06, 0.28],
      }),
    ),
  ]),
  muzzle: fuse([
    put(ball(0.042, 14, 10), white, { at: [0, 0.03, 0.25] }),
    put(rod(0.055, 0.02, 14), white, { at: [0, 0.092, 0.09] }),
  ]),
})
type Pool = keyof ReturnType<typeof geometry>
const plan: [Pool, Joint[]][] = [
  ['shell', ['shell']],
  ['face', ['face']],
  ['torso', ['torso']],
  ['pack', ['pack']],
  ['core', ['core']],
  ['tip', ['shell']],
  ['thigh', ['thighL', 'thighR']],
  ['shin', ['shinL', 'shinR']],
  ['arm', ['armL', 'armR']],
  ['fore', ['foreL', 'foreR']],
  ['boot', ['bootL', 'bootR']],
  ['hand', ['handL', 'handR']],
  ['gun', ['gun']],
  ['muzzle', ['muzzle']],
]
const plain: Pool[] = ['shin', 'fore', 'hand', 'gun', 'pack'], // keep their own colors
  lit: Pool[] = ['core', 'tip', 'muzzle']
const most = 14
export const clock = { value: 0 }
export class Crew {
  private solid = new Map<Pool, T.InstancedMesh>()
  private ghost = new Map<Pool, T.InstancedMesh>()
  private mood = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4)
  private count = { solid: 0, ghost: 0 }
  private color = new T.Color()
  constructor(w: World) {
    const shapes = geometry()
    const suit = rim(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.02 })),
      glow = new T.MeshBasicMaterial({ color: new T.Color(2.6, 2.6, 2.6) }),
      face = visor(),
      holo = hologram()
    for (const [pool, list] of plan) {
      const make = (material: T.Material, geometry: T.BufferGeometry) => {
        const m = new T.InstancedMesh(geometry, material, most * list.length)
        m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(most * list.length * 3).fill(1), 3)
        m.instanceMatrix.setUsage(T.DynamicDrawUsage)
        m.frustumCulled = false
        m.count = 0
        w.scene.add(m)
        return m
      }
      const m = make(pool === 'face' ? face : lit.includes(pool) ? glow : suit, shapes[pool])
      m.castShadow = !lit.includes(pool)
      m.receiveShadow = !lit.includes(pool)
      this.solid.set(pool, m)
      const g = make(holo, shapes[pool])
      g.renderOrder = 40
      this.ghost.set(pool, g)
    }
    this.mood.setUsage(T.DynamicDrawUsage)
    shapes.face.setAttribute('mood', this.mood)
  }
  begin() {
    this.count.solid = this.count.ghost = 0
  }
  // `shift` draws a twin at another place, used while a body crosses a portal.
  draw(h: Hero, color: number, light: number, holo = false, shift?: T.Matrix4) {
    if (h.hidden) return
    const set = holo ? this.ghost : this.solid,
      n = holo ? this.count.ghost++ : this.count.solid++
    if (n >= most) return
    for (const [pool, list] of plan) {
      const m = set.get(pool)!
      list.forEach((k, i) => {
        const o = h.joint[k],
          at = n * list.length + i
        if (!o.visible) place.makeScale(0, 0, 0)
        else if (shift) place.multiplyMatrices(shift, o.matrixWorld)
        else place.copy(o.matrixWorld)
        m.setMatrixAt(at, place)
        this.color.setHex(
          holo ? color : plain.includes(pool) || pool === 'face' ? white : lit.includes(pool) ? light : color,
        )
        m.setColorAt(at, this.color)
      })
    }
    if (!holo) this.mood.setXYZW(n, h.eye.x, h.eye.y, h.eye.blink, moods.indexOf(h.mood))
  }
  end() {
    for (const [set, n] of [
      [this.solid, this.count.solid],
      [this.ghost, this.count.ghost],
    ] as const)
      for (const [pool, list] of plan) {
        const m = set.get(pool)!
        m.count = Math.min(most, n) * list.length
        m.visible = m.count > 0
        m.instanceMatrix.needsUpdate = true
        m.instanceColor!.needsUpdate = true
      }
    this.mood.needsUpdate = true
  }
}
const place = new T.Matrix4()
// Soft edge light separates characters from the dark laboratory.
export function rim(m: T.MeshStandardMaterial, power = 0.55) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float edge = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 2.6);
      totalEmissiveRadiance += (diffuseColor.rgb * .7 + vec3(.25, .3, .38)) * edge * ${power.toFixed(2)} + diffuseColor.rgb * .06;`,
    )
  }
  m.customProgramCacheKey = () => 'rim' + power
  return m
}
// Black glass with eyes drawn from signed distances.
function visor() {
  const m = new T.MeshStandardMaterial({ color: 0x07090d, roughness: 0.12, metalness: 0.2 })
  m.defines = { USE_UV: '' }
  m.onBeforeCompile = (s) => {
    s.uniforms.clock = clock
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 mood; varying vec4 vMood; varying vec2 vFace;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMood = mood; vFace = uv * 2. - 1.;')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec4 vMood; varying vec2 vFace; uniform float clock;
        float blob(vec2 p, vec2 b, float r){ vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
        float stroke(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, l = b - a; return length(q - l * clamp(dot(q, l) / dot(l, l), 0., 1.)); }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec2 f = vFace * vec2(1.32, 1.); f -= vec2(vMood.x * .34, vMood.y * .3); float kind = vMood.w; float eye = 9.;
        for (int i = 0; i < 2; i++) {
          float k = i == 0 ? -1. : 1.; vec2 p = f - vec2(k * .37, .02); float open = mix(1., .08, vMood.z), e;
          if (kind > .5 && kind < 1.5) e = abs(length(p + vec2(0., .16)) - .24) - .055 + step(p.y, -.1) * 9.;
          else if (kind > 1.5 && kind < 2.5) e = length(p * vec2(1.05, .9)) - .25;
          else if (kind > 2.5 && kind < 3.5) e = min(stroke(p, vec2(-.16), vec2(.16)), stroke(p, vec2(-.16, .16), vec2(.16, -.16))) - .05;
          else if (kind > 3.5 && kind < 4.5) e = max(blob(p, vec2(.17, .22), .12), p.y + p.x * k * -.45 - .06);
          else if (kind > 4.5 && k > 0.) e = blob(p, vec2(.19, .045), .04);
          else e = blob(p, vec2(.15, .27 * open), .15 * open);
          eye = min(eye, e);
        }
        float shine = smoothstep(.03, -.03, eye);
        totalEmissiveRadiance += vec3(.55, .95, 1.) * (shine * 2.7 + exp(-max(eye, 0.) * 9.) * .22) * (.93 + .07 * sin(vFace.y * 90.));`,
      )
  }
  m.customProgramCacheKey = () => 'paradox-visor'
  return m
}
export function hologram(power = 1) {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { clock, power: { value: power } },
    vertexShader: `varying vec3 vNormalV, vView, vTint; varying float vY;
      void main(){
        #ifdef USE_INSTANCING
          mat4 m = modelMatrix * instanceMatrix;
        #else
          mat4 m = modelMatrix;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vTint = instanceColor;
        #else
          vTint = vec3(1.);
        #endif
        vec4 p = m * vec4(position, 1.); vY = p.y; vec4 v = viewMatrix * p;
        vNormalV = normalize(mat3(viewMatrix) * mat3(m) * normal); vView = -v.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec3 vNormalV, vView, vTint; varying float vY; uniform float clock, power;
      void main(){ float edge = pow(1. - abs(dot(normalize(vNormalV), normalize(vView))), 1.8);
        float scan = .72 + .28 * sin(vY * 58. - clock * 7.), roll = smoothstep(.97, 1., sin(vY * 1.3 - clock * 2.2));
        vec3 c = mix(vTint, vec3(.75, .95, 1.), .35); gl_FragColor = vec4(c * (.16 + edge * 1.25 + roll * .5) * scan * power, 1.); }`,
  })
}
