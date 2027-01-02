// Norbert's body: eleven soft-jointed parts that can stand by themselves, go limp, grow, freeze and come apart.
import { Joint, box, circle, type Body, type Physics, type Shape } from '../common/physics'
import { P, parts } from './data'

const skin = { group: 2, mask: 0xffff & ~(2 | 8), friction: 0.6, bounce: 0.12 }
type Spec = { x: number; y: number; make: (s: number) => Shape[] }
// Centers in the T-pose at scale 1.
export const spec: Spec[] = [
  { x: 0, y: 2.86, make: (s) => [circle(0.5 * s, 0, 0, { ...skin, density: 0.62 })] },
  { x: 0, y: 2.0, make: (s) => [box(0.84 * s, 0.6 * s, 0, 0, 0, { ...skin, density: 1.1 })] },
  { x: 0, y: 1.42, make: (s) => [circle(0.5 * s, 0, 0, { ...skin, density: 1.1 })] },
  ...[-1, 1].flatMap((k): Spec[] => [
    { x: 0.72 * k, y: 2.14, make: (s) => [box(0.6 * s, 0.24 * s, 0, 0, 0, skin)] },
    {
      x: 1.27 * k,
      y: 2.14,
      make: (s) => [box(0.5 * s, 0.22 * s, 0, 0, 0, skin), circle(0.2 * s, 0.33 * k * s, 0, skin)],
    },
  ]),
  ...[-1, 1].flatMap((k): Spec[] => [
    { x: 0.24 * k, y: 0.85, make: (s) => [box(0.27 * s, 0.54 * s, 0, 0, 0, skin)] },
    {
      x: 0.24 * k,
      y: 0.38,
      make: (s) => [
        box(0.24 * s, 0.44 * s, 0, 0, 0, skin),
        box(0.44 * s, 0.22 * s, 0.07 * k * s, -0.27 * s, 0, { ...skin, friction: 0.9 }),
      ],
    },
  ]),
]
// Parent, child, anchor and bend limits.
type Link = [number, number, number, number, number, number]
export const links: Link[] = [
  [P.chest, P.head, 0, 2.36, -0.7, 0.7],
  [P.chest, P.belly, 0, 1.7, -0.6, 0.6],
  [P.chest, P.armL, -0.42, 2.14, -1.7, 2.2],
  [P.armL, P.foreL, -1.02, 2.14, -2.3, 2.3],
  [P.chest, P.armR, 0.42, 2.14, -2.2, 1.7],
  [P.armR, P.foreR, 1.02, 2.14, -2.3, 2.3],
  [P.belly, P.legL, -0.24, 1.1, -1.9, 0.9],
  [P.legL, P.shinL, -0.24, 0.6, -1.2, 1.9],
  [P.belly, P.legR, 0.24, 1.1, -0.9, 1.9],
  [P.legR, P.shinR, 0.24, 0.6, -1.9, 1.2],
]
export type Pose = number[] // relative angle per link
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Doll {
  scale = 1
  bodies: Body[] = []
  joints: (Joint | undefined)[] = []
  free: number[] = links.map(() => 0) // seconds a limb stays off
  strain: number[] = links.map(() => 0)
  mass = 0
  constructor(
    readonly world: Physics,
    x = 0,
    y = 0,
  ) {
    this.build(1)
    this.place(x, y)
  }
  get chest() {
    return this.bodies[P.chest]
  }
  get belly() {
    return this.bodies[P.belly]
  }
  get head() {
    return this.bodies[P.head]
  }
  get whole() {
    return this.joints.every(Boolean)
  }
  has(b: Body) {
    return this.bodies.includes(b)
  }
  private build(scale: number) {
    const old = this.bodies,
      hub = old[P.belly] ? { x: old[P.belly].x, y: old[P.belly].y } : { x: 0, y: 0 },
      k = scale / this.scale
    this.scale = scale
    this.bodies = spec.map((q, i) => {
      const b = this.world.dynamic(q.make(scale), q.x * scale, q.y * scale)
      b.data = { part: i }
      b.canSleep = false
      b.spinDrag = 0.9
      b.drag = 0.12
      const was = old[i]
      if (was) {
        const o = was.origin()
        b.set(hub.x + (o.x - hub.x) * k, hub.y + (o.y - hub.y) * k, was.a)
        Object.assign(b, { vx: was.vx, vy: was.vy, w: was.w, gravity: was.gravity })
      }
      return b
    })
    this.mass = this.bodies.reduce((m, b) => m + b.mass, 0)
    for (const b of old) this.world.remove(b)
    this.joints = links.map((_, i) => (this.free[i] > 0 ? undefined : this.link(i)))
  }
  // Keeps pose and speed. Anything tied to the old bodies must be tied again by the caller.
  resize(scale: number) {
    this.build(scale)
  }
  // Joins a child to its parent from wherever both are. The soft pin pulls them together.
  private link(i: number) {
    const [pa, ch, x, y, lo, hi] = links[i],
      a = this.bodies[pa],
      b = this.bodies[ch],
      s = this.scale
    b.a = a.a + wrap(b.a - a.a)
    const from = (q: Body, n: number) => {
      const o = spec[n],
        c = Math.cos(q.a),
        w = Math.sin(q.a),
        dx = (x - o.x) * s,
        dy = (y - o.y) * s,
        at = q.origin()
      return { x: at.x + dx * c - dy * w, y: at.y + dx * w + dy * c }
    }
    const p = from(a, pa),
      q = from(b, ch)
    const j = this.world.joint(
      a,
      b,
      p.x,
      p.y,
      { limits: [lo, hi], spring: { angle: 0, hertz: 3, damping: 0.8 }, hertz: 26, damping: 2 },
      q.x,
      q.y,
    )
    j.angle = 0
    return j
  }
  socket(i: number) {
    const [pa, , x, y] = links[i],
      a = this.bodies[pa],
      o = spec[pa],
      at = a.origin(),
      c = Math.cos(a.a),
      s = Math.sin(a.a),
      dx = (x - o.x) * this.scale,
      dy = (y - o.y) * this.scale
    return { x: at.x + dx * c - dy * s, y: at.y + dx * s + dy * c }
  }
  detach(i: number, seconds: number) {
    const j = this.joints[i]
    if (!j) return false
    this.world.unjoin(j)
    this.joints[i] = undefined
    this.free[i] = seconds
    this.strain[i] = 0
    return true
  }
  attach(i: number) {
    if (this.joints[i]) return
    this.free[i] = 0
    this.joints[i] = this.link(i)
  }
  place(x: number, y: number) {
    this.bodies.forEach((b, i) => {
      b.set(x + spec[i].x * this.scale, y + spec[i].y * this.scale, 0)
      b.vx = b.vy = b.w = 0
    })
  }
  target(i: number, x: number, floor: number) {
    return { x: x + spec[i].x * this.scale, y: floor + spec[i].y * this.scale }
  }
  pose(target: Pose, hertz: number, damping = 0.9) {
    this.joints.forEach((j, i) => {
      if (!j?.o.spring) return
      j.o.spring.angle = target[i]
      j.o.spring.hertz = hertz
      j.o.spring.damping = damping
    })
  }
  relative(i: number) {
    const [a, b] = links[i]
    return wrap(this.bodies[b].a - this.bodies[a].a)
  }
  // Height of whatever he could stand on below the belly.
  ground() {
    const { x, y } = this.belly,
      reach = 2.6 * this.scale
    const hit = this.world.ray(
      x,
      y,
      0,
      -reach,
      (b, s) => !!(s.group & 2) || (b.kind === 'dynamic' && b.mass < 2),
    )
    return hit ? y - hit.y : Infinity
  }
  // Puppet balance. `want` is the walking speed. Returns true while the feet have something to push on.
  stand(dt: number, g: number, want: number, lean = 0) {
    const s = this.scale,
      gap = this.ground(),
      near = gap < 1.95 * s
    const { chest, belly, head } = this
    for (const [b, k] of [
      [chest, 1],
      [belly, 0.8],
      [head, 0.6],
    ] as const) {
      const turn = wrap(lean - b.a)
      b.w += (turn * 300 - b.w * 26) * dt * k
    }
    if (!near) return false
    const lift = Math.max(0, Math.min(70, (1.43 * s - gap) * 150 - belly.vy * 17 + g)),
      share = (this.mass * lift) / (chest.mass + belly.mass)
    for (const b of [chest, belly]) {
      b.vy += share * dt
      b.vx += (want - b.vx) * Math.min(1, dt * 9)
    }
    return true
  }
  each(f: (b: Body, i: number) => void) {
    this.bodies.forEach(f)
  }
  nearest(x: number, y: number) {
    let best = 0,
      far = Infinity,
      dist = Infinity
    this.bodies.forEach((b, i) => {
      let d = Infinity
      b.shapes.forEach((q, k) => {
        const w = b.world[k]
        if (q.r) d = Math.min(d, Math.hypot(w.x - x, w.y - y) - q.r)
        else {
          // Distance to the box through its local frame.
          const p = b.local(x, y),
            xs = q.v.map((v) => v.x),
            ys = q.v.map((v) => v.y)
          const dx = Math.max(Math.min(...xs) - p.x, 0, p.x - Math.max(...xs)),
            dy = Math.max(Math.min(...ys) - p.y, 0, p.y - Math.max(...ys))
          d = Math.min(d, Math.hypot(dx, dy))
        }
      })
      // Limbs are drawn in front of the body, so they win where both overlap.
      const rank = Math.max(0, d) - (i > P.belly ? (i % 2 ? 0.03 : 0.06) : i ? 0 : 0.02)
      if (rank < far) {
        far = rank
        dist = d
        best = i
      }
    })
    return { part: best, d: dist, body: this.bodies[best] }
  }
  get names() {
    return parts
  }
}

// Poses. Left limbs turn with positive angles, right limbs mirror them.
const mirror = (
  neck: number,
  waist: number,
  sl: number,
  el: number,
  sr: number,
  er: number,
  hl: number,
  kl: number,
  hr: number,
  kr: number,
): Pose => [neck, waist, sl, el, -sr, -er, -hl, kl, hr, -kr]
export const poses = {
  idle: (t: number) =>
    mirror(
      Math.sin(t * 1.3) * 0.06,
      0,
      1.18 + Math.sin(t * 1.7) * 0.05,
      0.25,
      1.18 + Math.sin(t * 1.7 + 1) * 0.05,
      0.25,
      0.06,
      0,
      0.06,
      0,
    ),
  walk: (t: number) => {
    const k = Math.sin(t * 11)
    return mirror(
      k * 0.08,
      0,
      1 + k * 0.45,
      0.4,
      1 - k * 0.45,
      0.4,
      0.12 + k * 0.34,
      Math.max(0, k) * 0.7,
      0.12 - k * 0.34,
      Math.max(0, -k) * 0.7,
    )
  },
  panic: (t: number) => {
    const k = Math.sin(t * 17)
    return mirror(
      k * 0.16,
      0,
      -1.1 + k * 0.5,
      -0.5 - k * 0.5,
      -1.1 - k * 0.5,
      -0.5 + k * 0.5,
      0.12 + k * 0.4,
      Math.max(0, k) * 0.9,
      0.12 - k * 0.4,
      Math.max(0, -k) * 0.9,
    )
  },
  flail: (t: number) =>
    mirror(
      Math.sin(t * 9) * 0.2,
      0,
      Math.sin(t * 13) * 1.1,
      Math.sin(t * 15) * 0.9,
      Math.sin(t * 12 + 2) * 1.1,
      Math.sin(t * 16 + 1) * 0.9,
      0.4 + Math.sin(t * 14) * 0.6,
      0.5,
      0.4 + Math.sin(t * 13 + 2) * 0.6,
      0.5,
    ),
  wave: (t: number) => mirror(0.12, 0, 1.15, 0.25, -1, -0.75 + Math.sin(t * 10) * 0.5, 0.06, 0, 0.06, 0),
  cower: (t: number) => mirror(Math.sin(t * 26) * 0.05, 0, 0.35, -2.1, 0.35, -2.1, 0.1, 0.1, 0.1, 0.1),
  tickle: (t: number) =>
    mirror(
      Math.sin(t * 15) * 0.22,
      Math.sin(t * 13) * 0.16,
      1.2 + Math.sin(t * 19) * 0.25,
      1.4,
      1.2 + Math.sin(t * 17) * 0.25,
      1.4,
      0.15 + Math.sin(t * 15) * 0.18,
      0.2,
      0.15 - Math.sin(t * 15) * 0.18,
      0.2,
    ),
  proud: () => mirror(0, 0, 0.72, 1.5, 0.72, 1.5, 0.16, 0, 0.16, 0),
  dance: (t: number) =>
    mirror(
      Math.sin(t * 8) * 0.22,
      Math.sin(t * 4) * 0.12,
      -0.7 + Math.sin(t * 8) * 0.5,
      -0.9,
      -0.7 - Math.sin(t * 8) * 0.5,
      -0.9,
      0.1 + Math.sin(t * 4) * 0.25,
      0.1,
      0.1 - Math.sin(t * 4) * 0.25,
      0.1,
    ),
} satisfies Record<string, (t: number) => Pose>
export type PoseName = keyof typeof poses
