// 2D rigid bodies for side-view games. Substepped soft contacts with warm starting, joints, sleeping,
// ray casts and impact events. Units are meters, seconds and kilograms. Positive y points up.
// The code has no DOM or Node dependency, so clients can predict with the same simulation.
export type Vec = { x: number; y: number }
export type Shape = {
  r: number // circle radius, 0 for polygons
  x: number // circle center in body space
  y: number
  v: Vec[] // counterclockwise convex vertices in body space
  n: Vec[]
  density: number
  friction: number
  bounce: number
  sensor: boolean
  group: number // bit of this shape
  mask: number // bits it touches
  tag?: string
}
export type ShapeOptions = Partial<Pick<Shape, 'density' | 'friction' | 'bounce' | 'sensor' | 'group' | 'mask' | 'tag'>>
const base = (o: ShapeOptions = {}): Omit<Shape, 'r' | 'x' | 'y' | 'v' | 'n'> => ({
  density: 1,
  friction: 0.5,
  bounce: 0,
  sensor: false,
  group: 1,
  mask: 0xffff,
  ...o,
})
export const circle = (r: number, x = 0, y = 0, o?: ShapeOptions): Shape => ({ ...base(o), r, x, y, v: [], n: [] })
export function polygon(v: Vec[], o?: ShapeOptions): Shape {
  let area = 0
  v.forEach((p, i) => {
    const q = v[(i + 1) % v.length]
    area += p.x * q.y - q.x * p.y
  })
  const list = area < 0 ? [...v].reverse() : v
  return { ...base(o), r: 0, x: 0, y: 0, v: list, n: normals(list) }
}
export function box(w: number, h: number, x = 0, y = 0, angle = 0, o?: ShapeOptions): Shape {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return polygon(
    [
      [-w / 2, -h / 2],
      [w / 2, -h / 2],
      [w / 2, h / 2],
      [-w / 2, h / 2],
    ].map(([a, b]) => ({ x: x + a * c - b * s, y: y + a * s + b * c })),
    o,
  )
}
function normals(v: Vec[]) {
  return v.map((p, i) => {
    const q = v[(i + 1) % v.length],
      x = q.x - p.x,
      y = q.y - p.y,
      l = Math.hypot(x, y) || 1
    return { x: y / l, y: -x / l }
  })
}
type World2 = { v: Vec[]; n: Vec[]; x: number; y: number }
export type BodyKind = 'dynamic' | 'static' | 'kinematic'
let serial = 0
export class Body {
  id = ++serial
  // x and y locate the center of mass. `origin()` returns the authored origin.
  x = 0
  y = 0
  a = 0
  vx = 0
  vy = 0
  w = 0
  fx = 0
  fy = 0
  torque = 0
  mass = 0
  im = 0
  inertia = 0
  ii = 0
  ox = 0 // authored origin relative to the center of mass, in body space
  oy = 0
  gravity = 1
  drag = 0
  spinDrag = 0
  asleep = false
  canSleep = true
  still = 0
  data?: unknown
  minx = 0
  miny = 0
  maxx = 0
  maxy = 0
  world: World2[] = []
  // motion during the current step
  dx = 0
  dy = 0
  c = 1
  s = 0
  island = 0
  constructor(
    readonly kind: BodyKind,
    public shapes: Shape[],
    readonly fixedRotation = false,
  ) {
    this.build()
  }
  // Recompute mass after shapes change. World position and velocity of the material stay in place.
  build(shapes = this.shapes) {
    const old = { x: this.ox, y: this.oy }
    let m = 0,
      cx = 0,
      cy = 0,
      inertia = 0
    for (const s of shapes) {
      if (s.r) {
        const k = Math.PI * s.r * s.r * s.density
        m += k
        cx += s.x * k
        cy += s.y * k
        inertia += k * (0.5 * s.r * s.r + s.x * s.x + s.y * s.y)
      } else
        for (let i = 1; i < s.v.length - 1; i++) {
          const a = s.v[0],
            b = s.v[i],
            c = s.v[i + 1]
          const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x),
            k = (cross / 2) * s.density
          m += k
          cx += (k * (a.x + b.x + c.x)) / 3
          cy += (k * (a.y + b.y + c.y)) / 3
          const f = (u: 'x' | 'y') =>
            a[u] * a[u] + b[u] * b[u] + c[u] * c[u] + a[u] * b[u] + b[u] * c[u] + c[u] * a[u]
          inertia += (k * (f('x') + f('y'))) / 6
        }
    }
    const dynamic = this.kind === 'dynamic'
    if (m > 0 && dynamic) {
      cx /= m
      cy /= m
    } else cx = cy = 0
    this.shapes = shapes.map((s) => ({
      ...s,
      x: s.x - cx,
      y: s.y - cy,
      v: s.v.map((p) => ({ x: p.x - cx, y: p.y - cy })),
    }))
    this.mass = dynamic ? m : 0
    this.im = dynamic && m > 0 ? 1 / m : 0
    this.inertia = inertia - m * (cx * cx + cy * cy)
    this.ii = dynamic && !this.fixedRotation && this.inertia > 0 ? 1 / this.inertia : 0
    this.ox = old.x - cx
    this.oy = old.y - cy
    const cos = Math.cos(this.a),
      sin = Math.sin(this.a),
      dx = cx * cos - cy * sin,
      dy = cx * sin + cy * cos
    this.x += dx
    this.y += dy
    this.vx -= this.w * dy
    this.vy += this.w * dx
    this.sync()
  }
  origin(): Vec {
    return this.point(this.ox, this.oy)
  }
  // Place the authored origin.
  set(x: number, y: number, a = this.a) {
    this.a = a
    const c = Math.cos(a),
      s = Math.sin(a)
    this.x = x - (this.ox * c - this.oy * s)
    this.y = y - (this.ox * s + this.oy * c)
    this.wake()
    this.sync()
    return this
  }
  // Body space (relative to the center of mass) to world space.
  point(x: number, y: number): Vec {
    const c = Math.cos(this.a),
      s = Math.sin(this.a)
    return { x: this.x + x * c - y * s, y: this.y + x * s + y * c }
  }
  local(x: number, y: number): Vec {
    const c = Math.cos(this.a),
      s = Math.sin(this.a),
      dx = x - this.x,
      dy = y - this.y
    return { x: dx * c + dy * s, y: -dx * s + dy * c }
  }
  velocityAt(x: number, y: number): Vec {
    return { x: this.vx - this.w * (y - this.y), y: this.vy + this.w * (x - this.x) }
  }
  force(fx: number, fy: number, x = this.x, y = this.y) {
    this.fx += fx
    this.fy += fy
    this.torque += (x - this.x) * fy - (y - this.y) * fx
    if (fx || fy) this.wake()
  }
  impulse(px: number, py: number, x = this.x, y = this.y) {
    this.vx += px * this.im
    this.vy += py * this.im
    this.w += ((x - this.x) * py - (y - this.y) * px) * this.ii
    this.wake()
  }
  wake() {
    this.asleep = false
    this.still = 0
  }
  get speed() {
    return Math.hypot(this.vx, this.vy)
  }
  sync() {
    const c = (this.c = Math.cos(this.a)),
      s = (this.s = Math.sin(this.a))
    this.minx = this.miny = Infinity
    this.maxx = this.maxy = -Infinity
    this.world = this.shapes.map((q) => {
      const out = {
        x: this.x + q.x * c - q.y * s,
        y: this.y + q.x * s + q.y * c,
        v: q.v.map((p) => ({ x: this.x + p.x * c - p.y * s, y: this.y + p.x * s + p.y * c })),
        n: q.n.map((p) => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c })),
      }
      const list = q.r ? [out] : out.v
      for (const p of list) {
        this.minx = Math.min(this.minx, p.x - q.r)
        this.maxx = Math.max(this.maxx, p.x + q.r)
        this.miny = Math.min(this.miny, p.y - q.r)
        this.maxy = Math.max(this.maxy, p.y + q.r)
      }
      return out
    })
  }
}
type Point = {
  id: number
  sep: number
  x: number
  y: number
  ax: number
  ay: number
  bx: number
  by: number
  adjusted: number
  nm: number
  tm: number
  pn: number
  pt: number
  most: number
  before: number
}
export type Contact = {
  key: string
  a: Body
  b: Body
  sa: Shape
  sb: Shape
  nx: number // from a to b
  ny: number
  points: Point[]
  friction: number
  bounce: number
  belt: number // surface speed along the tangent, for conveyors
}
export type Hit = { a: Body; b: Body; sa: Shape; sb: Shape; x: number; y: number; nx: number; ny: number; impulse: number; speed: number }

type Manifold = { nx: number; ny: number; points: { x: number; y: number; sep: number; id: number }[] }
const speculative = 0.04
function deepest(a: World2, b: World2) {
  let best = -Infinity,
    edge = 0
  for (let i = 0; i < a.v.length; i++) {
    const n = a.n[i],
      p = a.v[i]
    let low = Infinity
    for (const q of b.v) low = Math.min(low, (q.x - p.x) * n.x + (q.y - p.y) * n.y)
    if (low > best) {
      best = low
      edge = i
    }
  }
  return [best, edge] as const
}
function polyPoly(a: World2, b: World2): Manifold | undefined {
  const [sa, ea] = deepest(a, b)
  if (sa > speculative) return
  const [sb, eb] = deepest(b, a)
  if (sb > speculative) return
  const flip = sb > sa + 0.002,
    [ref, inc, edge] = flip ? [b, a, eb] : [a, b, ea]
  const n = ref.n[edge],
    v1 = ref.v[edge],
    v2 = ref.v[(edge + 1) % ref.v.length]
  let low = Infinity,
    k = 0
  inc.n.forEach((m, i) => {
    const d = m.x * n.x + m.y * n.y
    if (d < low) {
      low = d
      k = i
    }
  })
  let points = [
    { ...inc.v[k], id: k },
    { ...inc.v[(k + 1) % inc.v.length], id: (k + 1) % inc.v.length },
  ]
  const tx = v2.x - v1.x,
    ty = v2.y - v1.y,
    l = Math.hypot(tx, ty) || 1
  const clip = (nx: number, ny: number, d: number, tag: number) => {
    const [p, q] = points
    if (!q) return
    const a = p.x * nx + p.y * ny - d,
      b = q.x * nx + q.y * ny - d,
      out = []
    if (a <= 0) out.push(p)
    if (b <= 0) out.push(q)
    if (a * b < 0) {
      const t = a / (a - b)
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, id: 32 + tag })
    }
    points = out
  }
  const ux = tx / l,
    uy = ty / l
  clip(-ux, -uy, -(v1.x * ux + v1.y * uy), 0)
  clip(ux, uy, v2.x * ux + v2.y * uy, 1)
  const found = points
    .map((p) => {
      const sep = (p.x - v1.x) * n.x + (p.y - v1.y) * n.y
      return { x: p.x - (n.x * sep) / 2, y: p.y - (n.y * sep) / 2, sep, id: (flip ? 4096 : 0) + edge * 64 + p.id }
    })
    .filter((p) => p.sep <= speculative)
  if (found.length) return { nx: flip ? -n.x : n.x, ny: flip ? -n.y : n.y, points: found }
}
function polyCircle(a: World2, x: number, y: number, r: number): Manifold | undefined {
  let best = -Infinity,
    k = 0
  for (let i = 0; i < a.v.length; i++) {
    const d = (x - a.v[i].x) * a.n[i].x + (y - a.v[i].y) * a.n[i].y
    if (d > best) {
      best = d
      k = i
    }
  }
  if (best - r > speculative) return
  const p = a.v[k],
    q = a.v[(k + 1) % a.v.length],
    ex = q.x - p.x,
    ey = q.y - p.y
  const t = ((x - p.x) * ex + (y - p.y) * ey) / (ex * ex + ey * ey || 1)
  let nx = a.n[k].x,
    ny = a.n[k].y,
    d = best
  if (best > 1e-6 && (t < 0 || t > 1)) {
    const c = t < 0 ? p : q
    nx = x - c.x
    ny = y - c.y
    d = Math.hypot(nx, ny)
    if (d - r > speculative) return
    nx /= d || 1
    ny /= d || 1
  }
  const sep = d - r
  return { nx, ny, points: [{ x: x - nx * (r + sep / 2), y: y - ny * (r + sep / 2), sep, id: k }] }
}
function collide(sa: Shape, a: World2, sb: Shape, b: World2): Manifold | undefined {
  if (sa.r && sb.r) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      d = Math.hypot(dx, dy),
      sep = d - sa.r - sb.r
    if (sep > speculative) return
    const nx = d ? dx / d : 0,
      ny = d ? dy / d : 1
    return { nx, ny, points: [{ x: a.x + nx * (sa.r + sep / 2), y: a.y + ny * (sa.r + sep / 2), sep, id: 0 }] }
  }
  if (sa.r) {
    const m = polyCircle(b, a.x, a.y, sa.r)
    return m && { ...m, nx: -m.nx, ny: -m.ny }
  }
  return sb.r ? polyCircle(a, b.x, b.y, sb.r) : polyPoly(a, b)
}
const soften = (hertz: number, zeta: number, h: number) => {
  if (!hertz) return { bias: 0, mass: 1, impulse: 0 }
  const omega = 2 * Math.PI * hertz,
    a1 = 2 * zeta + h * omega,
    a2 = h * omega * a1,
    a3 = 1 / (1 + a2)
  return { bias: omega / a1, mass: a2 * a3, impulse: a3 }
}
export type JointOptions = {
  // Pin: both anchors stay together. Add a motor, limits, a spring or `weld` for the relative angle.
  motor?: { speed: number; torque: number }
  limits?: [number, number]
  spring?: { angle: number; hertz: number; damping: number }
  weld?: boolean
  // Rope or strut: keeps the distance between anchors. `rope` only pulls.
  distance?: number
  rope?: boolean
  // Slider: b moves along this axis of a. Used for suspension and pistons.
  axis?: Vec
  range?: [number, number]
  hertz?: number // softness of the point, distance or slider spring. 0 is rigid
  damping?: number
  rest?: number // slider rest position
  collide?: boolean // connected bodies ignore each other by default
  strength?: number // break above this force in newtons
}
export class Joint {
  la: Vec
  lb: Vec
  angle: number // reference angle
  px = 0
  py = 0
  pm = 0
  ps = 0
  lo = 0
  hi = 0
  pw = 0
  force = 0
  broken = false
  constructor(
    readonly a: Body,
    readonly b: Body,
    x: number,
    y: number,
    readonly o: JointOptions = {},
    bx = x,
    by = y,
  ) {
    this.la = a.local(x, y)
    this.lb = b.local(bx, by)
    this.angle = b.a - a.a
    if (o.distance === undefined && o.rope) o.distance = Math.hypot(bx - x, by - y)
  }
  anchors(): [Vec, Vec] {
    return [this.a.point(this.la.x, this.la.y), this.b.point(this.lb.x, this.lb.y)]
  }
  // Slider position along its axis.
  slide() {
    const [p, q] = this.anchors(),
      { c, s } = this.a,
      u = this.o.axis!
    return (q.x - p.x) * (u.x * c - u.y * s) + (q.y - p.y) * (u.x * s + u.y * c)
  }
  solve(h: number, biased: boolean) {
    const { a, b, o } = this
    const ca = Math.cos(a.a),
      sa = Math.sin(a.a),
      cb = Math.cos(b.a),
      sb = Math.sin(b.a)
    const ax = this.la.x * ca - this.la.y * sa,
      ay = this.la.x * sa + this.la.y * ca,
      bx = this.lb.x * cb - this.lb.y * sb,
      by = this.lb.x * sb + this.lb.y * cb
    const dx = b.x + bx - a.x - ax,
      dy = b.y + by - a.y - ay
    const im = a.im + b.im,
      rigid = soften(60 / 1, 5, h)
    const relative = b.a - a.a - this.angle,
      spin = a.ii + b.ii
    const twist = (p: number) => {
      a.w -= a.ii * p
      b.w += b.ii * p
    }
    if (spin > 0) {
      if (o.spring) {
        const k = soften(o.spring.hertz, o.spring.damping, h),
          p = (-(b.w - a.w + (relative - o.spring.angle) * k.bias) * k.mass) / spin - this.pw * k.impulse
        this.pw += p
        twist(p)
      } else if (o.weld) {
        const k = biased ? rigid : { bias: 0, mass: 1, impulse: 0 },
          p = (-(b.w - a.w + relative * k.bias) * k.mass) / spin - this.pw * k.impulse
        this.pw += p
        twist(p)
      }
      if (o.motor) {
        const max = o.motor.torque * h,
          old = this.pm
        this.pm = Math.max(-max, Math.min(max, old - (b.w - a.w - o.motor.speed) / spin))
        twist(this.pm - old)
      }
      if (o.limits) {
        const [min, max] = o.limits
        for (const [sign, gap, key] of [
          [1, relative - min, 'lo'],
          [-1, max - relative, 'hi'],
        ] as const) {
          const soft = biased && gap < 0,
            bias = gap > 0 ? gap / h : soft ? gap * rigid.bias : 0
          const p =
            (-(sign * (b.w - a.w) + bias) * (soft ? rigid.mass : 1)) / spin - (soft ? this[key] * rigid.impulse : 0)
          const next = Math.max(0, this[key] + p)
          twist(sign * (next - this[key]))
          this[key] = next
        }
      }
    }
    const push = (x: number, y: number) => {
      a.vx -= a.im * x
      a.vy -= a.im * y
      a.w -= a.ii * (ax * y - ay * x)
      b.vx += b.im * x
      b.vy += b.im * y
      b.w += b.ii * (bx * y - by * x)
    }
    const vx = b.vx - b.w * by - a.vx + a.w * ay,
      vy = b.vy + b.w * bx - a.vy - a.w * ax
    if (o.distance !== undefined) {
      const l = Math.hypot(dx, dy) || 1e-6,
        nx = dx / l,
        ny = dy / l
      const ra = ax * ny - ay * nx,
        rb = bx * ny - by * nx,
        k = im + a.ii * ra * ra + b.ii * rb * rb
      if (!k) return
      const gap = l - o.distance
      if (o.rope && gap < -0.02) {
        this.px = 0
        return
      }
      const soft = o.hertz ? soften(o.hertz, o.damping ?? 1, h) : biased ? rigid : { bias: 0, mass: 1, impulse: 0 }
      let p = (-(vx * nx + vy * ny + gap * soft.bias) * soft.mass) / k - this.px * soft.impulse
      if (o.rope) p = Math.min(0, this.px + p) - this.px
      this.px += p
      push(nx * p, ny * p)
      return
    }
    if (o.axis) {
      const ux = o.axis.x * ca - o.axis.y * sa,
        uy = o.axis.x * sa + o.axis.y * ca,
        nx = -uy,
        ny = ux
      const sx = ax + dx,
        sy = ay + dy
      const along = dx * ux + dy * uy,
        off = dx * nx + dy * ny
      const a1 = sx * uy - sy * ux,
        b1 = bx * uy - by * ux,
        k1 = im + a.ii * a1 * a1 + b.ii * b1 * b1
      const a2 = sx * ny - sy * nx,
        b2 = bx * ny - by * nx,
        k2 = im + a.ii * a2 * a2 + b.ii * b2 * b2
      const apply = (x: number, y: number, p: number, ra: number, rb: number) => {
        a.vx -= a.im * x * p
        a.vy -= a.im * y * p
        a.w -= a.ii * ra * p
        b.vx += b.im * x * p
        b.vy += b.im * y * p
        b.w += b.ii * rb * p
      }
      const rate = (x: number, y: number, ra: number, rb: number) =>
        (b.vx - a.vx) * x + (b.vy - a.vy) * y + b.w * rb - a.w * ra
      if (o.hertz) {
        const soft = soften(o.hertz, o.damping ?? 0.7, h),
          p = (-(rate(ux, uy, a1, b1) + (along - (o.rest ?? 0)) * soft.bias) * soft.mass) / k1 - this.ps * soft.impulse
        this.ps += p
        apply(ux, uy, p, a1, b1)
      }
      if (o.range) {
        for (const [sign, gap, key] of [
          [1, along - o.range[0], 'lo'],
          [-1, o.range[1] - along, 'hi'],
        ] as const) {
          const soft = biased && gap < 0,
            bias = gap > 0 ? gap / h : soft ? gap * rigid.bias : 0
          const p =
            (-(sign * rate(ux, uy, a1, b1) + bias) * (soft ? rigid.mass : 1)) / k1 -
            (soft ? this[key] * rigid.impulse : 0)
          const next = Math.max(0, this[key] + p)
          apply(ux, uy, sign * (next - this[key]), a1, b1)
          this[key] = next
        }
      }
      const soft = biased ? rigid : { bias: 0, mass: 1, impulse: 0 },
        p = (-(rate(nx, ny, a2, b2) + off * soft.bias) * soft.mass) / k2 - this.px * soft.impulse
      this.px += p
      apply(nx, ny, p, a2, b2)
      return
    }
    const soft = o.hertz ? soften(o.hertz, o.damping ?? 1, h) : biased ? rigid : { bias: 0, mass: 1, impulse: 0 }
    const k11 = im + a.ii * ay * ay + b.ii * by * by,
      k12 = -a.ii * ax * ay - b.ii * bx * by,
      k22 = im + a.ii * ax * ax + b.ii * bx * bx,
      det = k11 * k22 - k12 * k12
    if (!det) return
    const cx = vx + dx * soft.bias,
      cy = vy + dy * soft.bias
    const x = (-(k22 * cx - k12 * cy) / det) * soft.mass - this.px * soft.impulse,
      y = (-(k11 * cy - k12 * cx) / det) * soft.mass - this.py * soft.impulse
    this.px += x
    this.py += y
    push(x, y)
  }
  warm() {
    // Accumulated impulses restart each step. Substeps converge quickly for the body counts used here.
    this.px = this.py = this.pm = this.ps = this.pw = this.lo = this.hi = 0
  }
}
export class Physics {
  bodies: Body[] = []
  joints: Joint[] = []
  contacts = new Map<string, Contact>()
  sensors: { sensor: Body; shape: Shape; other: Body; with: Shape }[] = []
  hits: Hit[] = [] // impacts above `loud` newton-seconds during the last step
  loud = 1
  // Return false to ignore a contact, for example on one-way platforms.
  filter?: (c: Contact) => boolean
  onBreak?: (j: Joint) => void
  constructor(
    public gx = 0,
    public gy = -9.81,
    readonly substeps = 4,
  ) {}
  add(b: Body) {
    this.bodies.push(b)
    return b
  }
  dynamic(shapes: Shape[], x: number, y: number, a = 0, fixedRotation = false) {
    return this.add(new Body('dynamic', shapes, fixedRotation).set(x, y, a))
  }
  solid(shapes: Shape[], x = 0, y = 0, a = 0) {
    return this.add(new Body('static', shapes).set(x, y, a))
  }
  // Set vx, vy and w to move a kinematic body. It pushes others and ignores forces.
  kinematic(shapes: Shape[], x: number, y: number, a = 0) {
    return this.add(new Body('kinematic', shapes).set(x, y, a))
  }
  remove(b: Body) {
    this.bodies = this.bodies.filter((o) => o !== b)
    for (const j of this.joints) if (j.a === b || j.b === b) (j.a === b ? j.b : j.a).wake()
    this.joints = this.joints.filter((j) => j.a !== b && j.b !== b)
    for (const [k, c] of this.contacts)
      if (c.a === b || c.b === b) {
        ;(c.a === b ? c.b : c.a).wake()
        this.contacts.delete(k)
      }
  }
  joint(a: Body, b: Body, x: number, y: number, o?: JointOptions, bx?: number, by?: number) {
    const j = new Joint(a, b, x, y, o, bx, by)
    this.joints.push(j)
    a.wake()
    b.wake()
    return j
  }
  unjoin(j: Joint) {
    this.joints = this.joints.filter((o) => o !== j)
    j.a.wake()
    j.b.wake()
  }
  private pairs() {
    const list = [...this.bodies].sort((a, b) => a.minx - b.minx),
      linked = new Set<string>()
    for (const j of this.joints)
      if (!j.o.collide) linked.add(j.a.id < j.b.id ? j.a.id + '/' + j.b.id : j.b.id + '/' + j.a.id)
    const next = new Map<string, Contact>()
    this.sensors = []
    const pad = speculative
    for (let i = 0; i < list.length; i++)
      for (let k = i + 1; k < list.length && list[k].minx <= list[i].maxx + pad; k++) {
        let a = list[i],
          b = list[k]
        if (a.miny > b.maxy + pad || b.miny > a.maxy + pad) continue
        if (a.kind !== 'dynamic' && b.kind !== 'dynamic') {
          // Moving platforms can still trigger sensors.
          if (a.kind === b.kind || ![...a.shapes, ...b.shapes].some((s) => s.sensor)) continue
        }
        if (a.id > b.id) [a, b] = [b, a]
        if (linked.has(a.id + '/' + b.id)) continue
        const idle = (a.asleep || !a.im) && (b.asleep || !b.im)
        for (let m = 0; m < a.shapes.length; m++)
          for (let n = 0; n < b.shapes.length; n++) {
            const sa = a.shapes[m],
              sb = b.shapes[n]
            if (!(sa.group & sb.mask) || !(sb.group & sa.mask)) continue
            const key = a.id + ':' + m + '/' + b.id + ':' + n,
              old = this.contacts.get(key)
            if (idle && old) {
              next.set(key, old)
              continue
            }
            const hit = collide(sa, a.world[m], sb, b.world[n])
            if (!hit) continue
            if (sa.sensor || sb.sensor) {
              if (hit.points.some((p) => p.sep <= 0)) {
                if (sa.sensor) this.sensors.push({ sensor: a, shape: sa, other: b, with: sb })
                if (sb.sensor) this.sensors.push({ sensor: b, shape: sb, other: a, with: sa })
              }
              continue
            }
            const c: Contact = {
              key,
              a,
              b,
              sa,
              sb,
              nx: hit.nx,
              ny: hit.ny,
              points: hit.points.map((p) => {
                const warm = old?.points.find((q) => q.id === p.id)
                return {
                  ...p,
                  ax: p.x - a.x,
                  ay: p.y - a.y,
                  bx: p.x - b.x,
                  by: p.y - b.y,
                  adjusted: 0,
                  nm: 0,
                  tm: 0,
                  pn: warm?.pn ?? 0,
                  pt: warm?.pt ?? 0,
                  most: 0,
                  before: 0,
                }
              }),
              friction: Math.sqrt(sa.friction * sb.friction),
              bounce: Math.max(sa.bounce, sb.bounce),
              belt: 0,
            }
            if (this.filter && !this.filter(c)) continue
            next.set(key, c)
            // A moving body wakes the pile it reaches.
            if (a.im && b.im && a.asleep !== b.asleep) {
              const mover = a.asleep ? b : a
              if (mover.speed > 0.15 || Math.abs(mover.w) > 0.3) (a.asleep ? a : b).wake()
            }
          }
      }
    this.contacts = next
  }
  step(dt: number) {
    if (!(dt > 0)) return
    this.pairs()
    const h = dt / this.substeps,
      soft = soften(Math.min(30, 0.25 / h), 10, h)
    const live = this.bodies.filter((b) => b.kind !== 'static' && !b.asleep)
    const active = [...this.contacts.values()].filter((c) => (c.a.im && !c.a.asleep) || (c.b.im && !c.b.asleep))
    const joints = this.joints.filter((j) => (j.a.im && !j.a.asleep) || (j.b.im && !j.b.asleep))
    for (const j of joints) {
      if (j.a.asleep) j.a.wake()
      if (j.b.asleep) j.b.wake()
      j.warm()
    }
    for (const b of live) b.dx = b.dy = 0
    for (const b of this.bodies)
      if (b.kind === 'static' || b.asleep) {
        b.dx = b.dy = 0
        b.c = Math.cos(b.a)
        b.s = Math.sin(b.a)
      }
    const start = new Map(live.map((b) => [b, b.a]))
    for (const c of active) {
      const { a, b, nx, ny } = c
      for (const p of c.points) {
        const ra = p.ax * ny - p.ay * nx,
          rb = p.bx * ny - p.by * nx
        const kn = a.im + b.im + a.ii * ra * ra + b.ii * rb * rb
        const ta = p.ax * nx + p.ay * ny,
          tb = p.bx * nx + p.by * ny
        const kt = a.im + b.im + a.ii * ta * ta + b.ii * tb * tb
        p.nm = kn > 0 ? 1 / kn : 0
        p.tm = kt > 0 ? 1 / kt : 0
        p.adjusted = p.sep - ((p.bx - p.ax) * nx + (p.by - p.ay) * ny)
        p.before =
          (b.vx - b.w * p.by - a.vx + a.w * p.ay) * nx + (b.vy + b.w * p.bx - a.vy - a.w * p.ax) * ny
      }
    }
    const apply = (c: Contact, p: Point, x: number, y: number) => {
      const { a, b } = c
      a.vx -= a.im * x
      a.vy -= a.im * y
      a.w -= a.ii * (p.ax * y - p.ay * x)
      b.vx += b.im * x
      b.vy += b.im * y
      b.w += b.ii * (p.bx * y - p.by * x)
    }
    const solve = (biased: boolean) => {
      for (const c of active) {
        const { a, b, nx, ny } = c,
          tx = -ny,
          ty = nx
        const turnA = a.a - (start.get(a) ?? a.a),
          turnB = b.a - (start.get(b) ?? b.a)
        for (const p of c.points) {
          // Small-angle update of the separation between the original contact points.
          const gx = b.dx - a.dx + (p.bx - turnB * p.by) - (p.ax - turnA * p.ay),
            gy = b.dy - a.dy + (p.by + turnB * p.bx) - (p.ay + turnA * p.ax)
          const s = gx * nx + gy * ny + p.adjusted
          let bias = 0,
            mass = 1,
            impulse = 0
          if (s > 0) bias = s / h
          else if (biased) {
            bias = Math.max(soft.bias * (s + 0.004 < 0 ? s + 0.004 : 0), -4)
            mass = soft.mass
            impulse = soft.impulse
          }
          const vn = (b.vx - b.w * p.by - a.vx + a.w * p.ay) * nx + (b.vy + b.w * p.bx - a.vy - a.w * p.ax) * ny
          const next = Math.max(0, p.pn - p.nm * mass * (vn + bias) - impulse * p.pn),
            d = next - p.pn
          p.pn = next
          p.most = Math.max(p.most, next)
          apply(c, p, nx * d, ny * d)
        }
        for (const p of c.points) {
          const vt =
            (b.vx - b.w * p.by - a.vx + a.w * p.ay) * tx + (b.vy + b.w * p.bx - a.vy - a.w * p.ax) * ty - c.belt
          const max = c.friction * p.pn,
            next = Math.max(-max, Math.min(max, p.pt - p.tm * vt)),
            d = next - p.pt
          p.pt = next
          apply(c, p, tx * d, ty * d)
        }
      }
    }
    for (let n = 0; n < this.substeps; n++) {
      for (const b of live) {
        if (b.kind !== 'dynamic') continue
        b.vx = (b.vx + h * (b.im * b.fx + this.gx * b.gravity)) / (1 + h * b.drag)
        b.vy = (b.vy + h * (b.im * b.fy + this.gy * b.gravity)) / (1 + h * b.drag)
        b.w = (b.w + h * b.ii * b.torque) / (1 + h * b.spinDrag)
      }
      for (const c of active)
        for (const p of c.points)
          apply(c, p, c.nx * p.pn - c.ny * p.pt, c.ny * p.pn + c.nx * p.pt)
      // Several joint passes keep chains and vehicles stiff.
      for (let k = 0; k < 3; k++) for (const j of joints) j.solve(h, true)
      solve(true)
      for (const b of live) {
        b.x += b.vx * h
        b.y += b.vy * h
        b.a += b.w * h
        b.dx += b.vx * h
        b.dy += b.vy * h
      }
      for (const j of joints) {
        j.solve(h, false)
        j.force = Math.max(j.force * 0.8, Math.hypot(j.px, j.py) / h)
      }
      solve(false)
    }
    for (const c of active) {
      if (c.bounce > 0)
        for (const p of c.points) {
          if (p.before > -1 || !p.most) continue
          const vn =
            (c.b.vx - c.b.w * p.by - c.a.vx + c.a.w * p.ay) * c.nx +
            (c.b.vy + c.b.w * p.bx - c.a.vy - c.a.w * p.ax) * c.ny
          const next = Math.max(0, p.pn - p.nm * (vn + c.bounce * p.before)),
            d = next - p.pn
          p.pn = next
          apply(c, p, c.nx * d, c.ny * d)
        }
    }
    this.hits = []
    for (const { a, b, sa, sb, nx, ny, points } of active) {
      const p = points.reduce((p, q) => (q.most > p.most ? q : p)),
        impulse = p.most * this.substeps
      if (impulse > this.loud && p.before < -0.4)
        this.hits.push({ a, b, sa, sb, x: p.x, y: p.y, nx, ny, impulse, speed: -p.before })
    }
    for (const b of live) {
      b.fx = b.fy = b.torque = 0
      b.sync()
    }
    const broken = this.joints.filter((j) => j.o.strength && j.force > j.o.strength)
    for (const j of broken) {
      j.broken = true
      this.unjoin(j)
      this.onBreak?.(j)
    }
    this.sleep(dt, live)
  }
  private sleep(dt: number, live: Body[]) {
    const parent = new Map<Body, Body>()
    const find = (b: Body): Body => {
      let r = b
      while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!
      parent.set(b, r)
      return r
    }
    for (const b of live) {
      const calm = b.vx * b.vx + b.vy * b.vy < 0.0036 && Math.abs(b.w) < 0.05 && b.canSleep
      b.still = calm ? b.still + dt : 0
    }
    const link = (a: Body, b: Body) => {
      if (a.kind === 'dynamic' && b.kind === 'dynamic') parent.set(find(a), find(b))
      else if (a.kind === 'kinematic' && a.speed > 0.01) b.still = 0
      else if (b.kind === 'kinematic' && b.speed > 0.01) a.still = 0
    }
    for (const c of this.contacts.values()) link(c.a, c.b)
    for (const j of this.joints) link(j.a, j.b)
    const least = new Map<Body, number>()
    for (const b of live) if (b.kind === 'dynamic') least.set(find(b), Math.min(least.get(find(b)) ?? Infinity, b.still))
    for (const b of live)
      if (b.kind === 'dynamic' && least.get(find(b))! > 0.6) {
        b.asleep = true
        b.vx = b.vy = b.w = 0
      }
  }
  // First hit along a segment. `skip` rejects bodies or shapes.
  ray(x: number, y: number, dx: number, dy: number, skip?: (b: Body, s: Shape) => boolean) {
    let best: { body: Body; shape: Shape; t: number; x: number; y: number; nx: number; ny: number } | undefined
    const minx = Math.min(x, x + dx),
      maxx = Math.max(x, x + dx),
      miny = Math.min(y, y + dy),
      maxy = Math.max(y, y + dy)
    for (const b of this.bodies) {
      if (b.minx > maxx || b.maxx < minx || b.miny > maxy || b.maxy < miny) continue
      b.shapes.forEach((s, i) => {
        if (s.sensor || skip?.(b, s)) return
        const w = b.world[i]
        let t = -1,
          nx = 0,
          ny = 0
        if (s.r) {
          const ox = x - w.x,
            oy = y - w.y,
            a = dx * dx + dy * dy,
            k = ox * dx + oy * dy,
            c = ox * ox + oy * oy - s.r * s.r,
            d = k * k - a * c
          if (d < 0 || c < 0) return
          t = (-k - Math.sqrt(d)) / a
          nx = (ox + dx * t) / s.r
          ny = (oy + dy * t) / s.r
        } else {
          let lo = 0,
            hi = 1,
            edge = -1
          for (let e = 0; e < w.v.length; e++) {
            const n = w.n[e],
              top = (w.v[e].x - x) * n.x + (w.v[e].y - y) * n.y,
              under = dx * n.x + dy * n.y
            if (Math.abs(under) < 1e-9) {
              if (top < 0) return
            } else if (under < 0) {
              if (top / under > lo) {
                lo = top / under
                edge = e
              }
            } else hi = Math.min(hi, top / under)
            if (hi < lo) return
          }
          if (edge < 0) return
          t = lo
          nx = w.n[edge].x
          ny = w.n[edge].y
        }
        if (t >= 0 && t <= 1 && (!best || t < best.t))
          best = { body: b, shape: s, t, x: x + dx * t, y: y + dy * t, nx, ny }
      })
    }
    return best
  }
  // Bodies overlapping a circle. Use for explosions, grabs and ground checks.
  near(x: number, y: number, r: number, visit: (b: Body, distance: number) => void) {
    for (const b of this.bodies) {
      if (b.minx > x + r || b.maxx < x - r || b.miny > y + r || b.maxy < y - r) continue
      let d = Infinity
      b.shapes.forEach((s, i) => {
        const w = b.world[i]
        if (s.r) d = Math.min(d, Math.max(0, Math.hypot(w.x - x, w.y - y) - s.r))
        else {
          const m = polyCircle(w, x, y, 1e4)
          if (m) d = Math.min(d, Math.max(0, m.points[0].sep + 1e4))
        }
      })
      if (d <= r) visit(b, d)
    }
  }
  // Radial impulse that fades to zero at the edge.
  explode(x: number, y: number, r: number, power: number) {
    this.near(x, y, r, (b, d) => {
      if (!b.im) return
      const dx = b.x - x,
        dy = b.y - y,
        l = Math.hypot(dx, dy) || 1,
        k = power * (1 - d / r)
      b.impulse((dx / l) * k, (dy / l) * k + k * 0.15, b.x - dx * 0.2, b.y - dy * 0.2)
    })
  }
}
