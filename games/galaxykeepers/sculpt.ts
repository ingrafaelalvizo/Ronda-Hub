// Smooth organic shapes for the characters: lofts, sweeps, ribbons and a sculpted head. Everything lands in one Clay mesh.
import * as T from 'three'
import type { Clay, Finish } from './clay'

// One cross section. Angle 0 looks to the front (-z) and grows toward +x.
export type Ring = { y: number; w: number; d: number; x?: number; z?: number; n?: number } // n: 2 is round, more is boxier
type Paint = number | ((a: number, y: number, t: number) => number)
export type Loft = Finish & {
  seg?: number
  sub?: number
  color: Paint
  bump?: (a: number, y: number, t: number) => number // outward offset in metres
  open?: [number, number] // draw only this angular range, with a visible thickness
  thick?: number
  round?: [number, number] // rounded bottom and top, as a share of the end radius
}
const spline = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
const pick = (r: Ring, k: 'y' | 'w' | 'd' | 'x' | 'z' | 'n') => r[k] ?? (k === 'n' ? 2 : 0)
function between(rings: Ring[], i: number, t: number): Required<Ring> {
  const g = (n: number) => rings[Math.max(0, Math.min(rings.length - 1, n))],
    f = (k: Parameters<typeof pick>[1]) =>
      spline(pick(g(i - 1), k), pick(g(i), k), pick(g(i + 1), k), pick(g(i + 2), k), t)
  return {
    y: f('y'),
    w: Math.max(0.0005, f('w')),
    d: Math.max(0.0005, f('d')),
    x: f('x'),
    z: f('z'),
    n: Math.max(1.5, f('n')),
  }
}
const spot = (r: Required<Ring>, a: number, off: number): [number, number, number] => {
  const s = Math.sin(a),
    c = -Math.cos(a),
    p = 2 / r.n
  return [
    r.x + Math.sign(s) * Math.abs(s) ** p * (r.w + off),
    r.y,
    r.z + Math.sign(c) * Math.abs(c) ** p * (r.d + off),
  ]
}
// Point on a loft's surface at a height, for straps, buttons and pockets.
export function on(rings: Ring[], a: number, y: number, off = 0) {
  let i = 0
  const up = rings[rings.length - 1].y > rings[0].y
  while (i < rings.length - 2 && (up ? rings[i + 1].y < y : rings[i + 1].y > y)) i++
  const t = Math.max(0, Math.min(1, (y - rings[i].y) / (rings[i + 1].y - rings[i].y || 1)))
  return spot({ ...between(rings, i, t), y }, a, off)
}
const col = new T.Color()
export class Skin {
  p: number[] = []
  c: number[] = []
  s: number[] = []
  i: number[] = []
  add(x: number, y: number, z: number, color: number, f: Finish) {
    this.p.push(x, y, z)
    col.setHex(color)
    this.c.push(col.r, col.g, col.b)
    this.s.push(f.rough ?? 0.7, f.metal ?? 0, f.glow ?? 0)
    return this.p.length / 3 - 1
  }
  quad(a: number, b: number, c: number, d: number, flip = false) {
    if (flip) this.i.push(a, c, b, a, d, c)
    else this.i.push(a, b, c, a, c, d)
  }
  into(clay: Clay, at: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0]) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3))
    g.setAttribute('surf', new T.Float32BufferAttribute(this.s, 3))
    g.setIndex(this.i)
    g.computeVertexNormals()
    clay.mesh(g, 0xffffff, ...at, 1, 1, 1, { rot })
    g.dispose()
  }
}
export function loft(
  clay: Clay,
  keys: Ring[],
  o: Loft,
  at?: [number, number, number],
  rot?: [number, number, number],
) {
  const sub = o.sub ?? 3,
    rings: Required<Ring>[] = []
  for (let i = 0; i < keys.length - 1; i++)
    for (let k = 0; k < sub; k++) rings.push(between(keys, i, k / sub))
  rings.push(between(keys, keys.length - 1, 0))
  const [low, high] = o.round ?? [0, 0]
  const cap = (r: Required<Ring>, dir: number, share: number) => {
    const out: Required<Ring>[] = []
    for (let k = 1; k <= 5; k++) {
      const u = (k / 5) * 1.5708
      out.push({
        ...r,
        y: r.y + dir * Math.sin(u) * Math.min(r.w, r.d) * share,
        w: Math.max(0.0004, r.w * Math.cos(u)),
        d: Math.max(0.0004, r.d * Math.cos(u)),
      })
    }
    return out
  }
  const dir = Math.sign(keys[keys.length - 1].y - keys[0].y) || 1
  if (high) rings.push(...cap(rings[rings.length - 1], dir, high))
  if (low) rings.unshift(...cap(rings[0], -dir, low).reverse())
  const seg = o.seg ?? 20,
    k = new Skin(),
    closed = !o.open,
    [a0, a1] = o.open ?? [0, Math.PI * 2],
    n = closed ? seg : seg + 1,
    paint = (a: number, y: number, t: number) => (typeof o.color === 'number' ? o.color : o.color(a, y, t))
  const sheet = (inset: number, flip: boolean) => {
    const from = k.p.length / 3
    rings.forEach((r, j) => {
      for (let i = 0; i < n; i++) {
        const a = a0 + ((a1 - a0) * i) / seg,
          t = j / (rings.length - 1)
        k.add(...spot(r, a, (o.bump?.(a, r.y, t) ?? 0) - inset), paint(a, r.y, t), o)
      }
    })
    for (let j = 0; j < rings.length - 1; j++)
      for (let i = 0; i < seg; i++) {
        const a = from + j * n + i,
          b = from + j * n + ((i + 1) % n)
        k.quad(a, b, b + n, a + n, flip !== dir > 0)
      }
    return from
  }
  sheet(0, false)
  if (!closed) {
    const back = sheet(o.thick ?? 0.012, true),
      last = rings.length - 1
    // Rims close the garment.
    for (let j = 0; j < last; j++) {
      const a = j * n,
        b = a + seg
      k.quad(a, a + n, back + a + n, back + a, dir < 0)
      k.quad(b, back + b, back + b + n, b + n, dir < 0)
    }
    for (let i = 0; i < seg; i++) {
      k.quad(i, back + i, back + i + 1, i + 1, dir < 0)
      const e = last * n + i
      k.quad(e, e + 1, back + e + 1, back + e, dir < 0)
    }
  }
  k.into(clay, at, rot)
}
type P3 = [number, number, number]
// Tapered tube along a curve: hair locks, vines, horns, fingers.
export function sweep(
  clay: Clay,
  points: P3[],
  radii: number[],
  color: number | ((t: number) => number),
  o: Finish & { flat?: number; seg?: number; sub?: number; up?: P3 } = {},
) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
    steps = (points.length - 1) * (o.sub ?? 4),
    seg = o.seg ?? 8,
    k = new Skin(),
    up = new T.Vector3(...(o.up ?? [0, 1, 0.01]))
  const x = new T.Vector3(),
    y = new T.Vector3(),
    at = new T.Vector3()
  for (let j = -2; j <= steps + 2; j++) {
    const t = Math.max(0, Math.min(1, j / steps)),
      dir = curve.getTangent(t),
      f = t * (radii.length - 1),
      i0 = Math.min(radii.length - 2, Math.floor(f)),
      end = j < 0 ? [0.02, 0.75][j + 2] : j > steps ? [0.75, 0.02][j - steps - 1] : 1,
      base = radii[i0] + (radii[i0 + 1] - radii[i0]) * (f - i0),
      r = base * end
    curve.getPoint(t, at)
    if (end < 1) at.addScaledVector(dir, (j < 0 ? -1 : 1) * base * (end < 0.1 ? 0.9 : 0.6))
    x.crossVectors(dir, up)
    if (x.lengthSq() < 1e-5) x.set(1, 0, 0)
    x.normalize()
    y.crossVectors(x, dir).normalize()
    const c = typeof color === 'number' ? color : color(t)
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * 6.2832,
        u = Math.cos(a) * r,
        v = Math.sin(a) * r * (o.flat ?? 1)
      k.add(at.x + x.x * u + y.x * v, at.y + x.y * u + y.y * v, at.z + x.z * u + y.z * v, c, o)
    }
  }
  for (let j = 0; j < steps + 4; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * seg + i,
        b = j * seg + ((i + 1) % seg)
      k.quad(a, a + seg, b + seg, b)
    }
  k.into(clay)
}
// Flat strap that lies on a loft. The path is a list of angle and height pairs.
export function strap(
  clay: Clay,
  rings: Ring[],
  path: [number, number][],
  width: number,
  color: number,
  o: Finish & { off?: number; thick?: number } = {},
) {
  const k = new Skin(),
    pts: P3[] = [],
    nor: T.Vector3[] = [],
    steps = 10
  for (let i = 0; i < path.length - 1; i++)
    for (let j = i ? 1 : 0; j <= steps; j++) {
      const u = j / steps,
        a = path[i][0] + (path[i + 1][0] - path[i][0]) * u,
        y = path[i][1] + (path[i + 1][1] - path[i][1]) * u,
        p = on(rings, a, y, o.off ?? 0.006),
        q = on(rings, a, y, (o.off ?? 0.006) + 0.01)
      pts.push(p)
      nor.push(new T.Vector3(q[0] - p[0], 0, q[2] - p[2]).normalize())
    }
  const h = (o.thick ?? 0.008) / 2
  pts.forEach((p, i) => {
    const a = new T.Vector3(...pts[Math.max(0, i - 1)]),
      b = new T.Vector3(...pts[Math.min(pts.length - 1, i + 1)]),
      side = b
        .sub(a)
        .normalize()
        .cross(nor[i])
        .normalize()
        .multiplyScalar(width / 2),
      out = nor[i].clone().multiplyScalar(h)
    for (const [u, v] of [
      [-1, -1],
      [-1, 0.5],
      [-0.8, 1],
      [0.8, 1],
      [1, 0.5],
      [1, -1],
    ])
      k.add(
        p[0] + side.x * u + out.x * v,
        p[1] + side.y * u + out.y * v,
        p[2] + side.z * u + out.z * v,
        color,
        o,
      )
  })
  for (let j = 0; j < pts.length - 1; j++)
    for (let i = 0; i < 5; i++) k.quad(j * 6 + i, j * 6 + i + 1, (j + 1) * 6 + i + 1, (j + 1) * 6 + i)
  k.into(clay)
}

// ---- Heads ---- Origin at the top of the neck, chin near y 0.
export type Dent = [x: number, y: number, sx: number, sy: number, depth: number]
export type Face = {
  rings: Ring[]
  dents: Dent[] // both sides unless x is 0
  eye: [x: number, y: number, r: number]
  skin: number
  paint?: (x: number, y: number, z: number, a: number, base: T.Color) => void
  rough?: number
  seg?: number
}
const wide = (u: number) => Math.PI * (0.52 * u + 0.48 * u * u * u) // more columns at the front
export function dentAt(f: Face, x: number, y: number) {
  let v = 0
  for (const [dx, dy, sx, sy, k] of f.dents)
    for (const s of dx ? [-1, 1] : [1]) v += k * Math.exp(-(((x - s * dx) / sx) ** 2) - ((y - dy) / sy) ** 2)
  return v
}
// z of the face surface at a point, so that eyes and mouths can sit in it.
export function depth(f: Face, x: number, y: number) {
  let lo = 0,
    hi = Math.PI / 2
  for (let i = 0; i < 16; i++) {
    const a = (lo + hi) / 2
    if (on(f.rings, a, y)[0] < Math.abs(x)) lo = a
    else hi = a
  }
  return on(f.rings, lo, y)[2] - dentAt(f, x, y)
}
export function skull(clay: Clay, f: Face) {
  const seg = f.seg ?? 60,
    sub = 6,
    rows: Required<Ring>[] = []
  for (let i = 0; i < f.rings.length - 1; i++)
    for (let k = 0; k < sub; k++) rows.push(between(f.rings, i, k / sub))
  rows.push(between(f.rings, f.rings.length - 1, 0))
  const k = new Skin(),
    base = new T.Color()
  for (const r of rows)
    for (let i = 0; i < seg; i++) {
      const a = wide((i / seg) * 2 - 1),
        p = spot(r, a, 0),
        front = Math.max(0, Math.cos(a)) ** 0.5
      const z = p[2] - (front > 0 ? dentAt(f, p[0], p[1]) * Math.min(1, front * 1.3) : 0)
      base.setHex(f.skin)
      // Soft creases darken a little, which reads as occlusion.
      if (front > 0.2)
        base.multiplyScalar(1 + Math.max(-0.38, Math.min(0.05, dentAt(f, p[0], p[1]) * 16)) * front)
      f.paint?.(p[0], p[1], z, a, base)
      k.add(p[0], p[1], z, 0xffffff, { rough: f.rough ?? 0.55 })
      k.c.splice(-3, 3, base.r, base.g, base.b)
    }
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * seg + i,
        b = j * seg + ((i + 1) % seg)
      k.quad(a, b, b + seg, a + seg, true)
    }
  k.into(clay)
}
// Point above the scalp. `side` leans left or right, `t` runs from the brow (0) over the crown (1.57) to the nape.
export function scalp(f: Face, side: number, t: number, off: number, mid = 0.14): [number, number, number] {
  const d = new T.Vector3(Math.sin(side), Math.cos(side) * Math.sin(t), -Math.cos(side) * Math.cos(t))
  let lo = 0,
    hi = 0.3
  const top = f.rings[f.rings.length - 1].y
  for (let i = 0; i < 14; i++) {
    const r = (lo + hi) / 2,
      y = mid + d.y * r
    let inside = y < top
    if (inside) {
      const p = on(f.rings, Math.atan2(d.x, -d.z), y)
      inside = Math.hypot(p[0], p[2]) > r * Math.hypot(d.x, d.z)
    }
    if (inside) lo = r
    else hi = r
  }
  d.multiplyScalar(lo + off)
  return [d.x, mid + d.y, d.z]
}
// Painted line that follows the face: tattoos, scars and war paint.
export function mark(
  clay: Clay,
  f: Face,
  points: [number, number][],
  width: number,
  color: number,
  o: Finish = {},
) {
  const k = new Skin(),
    pts = new T.CatmullRomCurve3(points.map(([x, y]) => new T.Vector3(x, y, 0))).getPoints(points.length * 6)
  const at = (x: number, y: number) => k.add(x, y, depth(f, x, y) - 0.0016, color, { rough: 0.5, ...o })
  pts.forEach((p, i) => {
    const d = pts[Math.min(pts.length - 1, i + 1)]
        .clone()
        .sub(pts[Math.max(0, i - 1)])
        .normalize(),
      w = (width / 2) * Math.min(1, Math.min(i, pts.length - 1 - i) / 3 + 0.12)
    for (const u of [-1, 0, 1]) at(p.x - d.y * w * u, p.y + d.x * w * u)
  })
  for (let j = 0; j < pts.length - 1; j++)
    for (let i = 0; i < 2; i++) {
      const a = j * 3 + i
      // The lines run in any direction, so pick the winding that faces the front.
      const [ax, ay, bx, by, dx, dy] = [a, a + 1, a + 3].flatMap((n) => [k.p[n * 3], k.p[n * 3 + 1]])
      k.quad(a, a + 1, a + 4, a + 3, (bx - ax) * (dy - ay) - (by - ay) * (dx - ax) > 0)
    }
  k.into(clay)
}
// Eyeball around its own center, iris toward -z.
export function eyeball(
  clay: Clay,
  r: number,
  iris: number,
  o: { white?: number; pupil?: number; size?: number; glow?: number; slit?: number } = {},
) {
  const k = new Skin(),
    size = o.size ?? 0.62,
    seg = 24,
    deep = new T.Color(iris).multiplyScalar(0.45).getHex(),
    white = o.white ?? 0xf4efe6,
    glow = o.glow ?? 0
  const rows: [number, number, number][] = [
    [0.001, o.pupil ?? 0x08070a, 0],
    [size * 0.42, o.pupil ?? 0x08070a, 0],
    [size * 0.44, iris, glow],
    [size * 0.78, iris, glow],
    [size * 0.96, deep, glow * 0.4],
    [size, deep, 0],
    [size * 1.06, white, 0],
    [size * 1.4, white, 0],
    [1.2, white, 0],
    [1.6, white, 0],
    [2.1, white, 0],
  ]
  for (const [a, c, g] of rows)
    for (let i = 0; i < seg; i++) {
      const u = (i / seg) * 6.2832,
        s = Math.sin(a) * r * (a < size * 0.43 ? (o.slit ?? 1) : 1),
        flat = a < size ? r * Math.cos(size * 0.8) * 0.06 : 0
      k.add(Math.cos(u) * s, Math.sin(u) * Math.sin(a) * r, -Math.cos(a) * r + flat, c, {
        rough: 0.12,
        glow: g,
      })
    }
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * seg + i,
        b = j * seg + ((i + 1) % seg)
      k.quad(a, a + seg, b + seg, b, true)
    }
  k.into(clay)
  clay.ball(0xffffff, r * 0.24, r * 0.3, -r * 0.9, r * 0.24, r * 0.24, r * 0.12, { glow: 1.1, rough: 0.1 })
}
// Eyelid shell around an eyeball at x. It turns around the x axis to blink.
export function lid(
  clay: Clay,
  x: number,
  r: number,
  from: number,
  to: number,
  skin: number,
  lash: number,
  tilt = 0,
) {
  const k = new Skin(),
    U = 14,
    V = 8
  for (let j = 0; j <= V; j++)
    for (let i = 0; i <= U; i++) {
      const u = (i / U) * 2 - 1,
        edge = j === V,
        a = from + (to - from) * (j / V),
        w = Math.sqrt(Math.max(0.0001, 1 - (u * 0.985) ** 2)),
        q = r * (edge ? 1.13 : j === V - 1 ? 1.13 : 1.09)
      // Angle 0 points up, a quarter turn points to the front.
      k.add(x + u * q, Math.cos(a + tilt * u) * w * q, -Math.sin(a + tilt * u) * w * q, edge ? lash : skin, {
        rough: 0.5,
      })
    }
  for (let j = 0; j < V; j++)
    for (let i = 0; i < U; i++)
      k.quad(
        j * (U + 1) + i,
        j * (U + 1) + i + 1,
        (j + 1) * (U + 1) + i + 1,
        (j + 1) * (U + 1) + i,
        to < from,
      )
  k.into(clay)
}

// ---- Anatomy for the creatures ---- Small parts are short sweeps, far cheaper than balls.
export type Coat = (a: number, y: number, t?: number) => number
const hue = new T.Color(),
  hue2 = new T.Color()
export const blend = (a: number, b: number, k: number) =>
  hue
    .setHex(a)
    .lerp(hue2.setHex(b), Math.max(0, Math.min(1, k)))
    .getHex()
// Mottled skin with bruises and thin veins. `f` is the grain: higher for small bodies.
export const mottle =
  (base: number, dark: number, vein = dark, f = 1, seed = 0): Coat =>
  (a, y) => {
    const u = y * f,
      n =
        Math.sin(a * 2 + u * 7 + seed) + Math.sin(a * 3 - u * 12 + seed * 2) + Math.sin(a * 5 + u * 23) * 0.5,
      line = Math.abs(Math.sin(a * 2.5 + Math.sin(u * 9 + seed) * 1.5 + u * 4))
    return blend(blend(base, dark, n * 0.36 + 0.2), vein, line < 0.08 ? 0.5 : 0)
  }
export const knob = (
  clay: Clay,
  [x, y, z]: P3,
  r: number,
  color: number,
  o: Finish & { flat?: number; seg?: number; long?: P3 } = {},
) => {
  const [u, v, w] = o.long ?? [0, r * 0.5, 0]
  sweep(
    clay,
    [
      [x - u, y - v, z - w],
      [x + u, y + v, z + w],
    ],
    [r, r],
    color,
    { seg: 7, sub: 1, up: [0.01, 0.02, 1], ...o },
  )
}
// A wet eye with one pinpoint of returned light.
export function glint(
  clay: Clay,
  p: P3,
  r: number,
  color = 0x070708,
  spark = 0xfff3dc,
  size = 0.2,
  glow = 2.6,
) {
  knob(clay, p, r, color, { rough: 0.05, seg: 10, long: [0, r * 0.12, 0] })
  knob(clay, [p[0], p[1] + r * 0.1, p[2] - r * 1.02], r * size, spark, {
    glow,
    seg: 6,
    long: [0, r * size * 0.2, 0],
  })
}
// Hand with the wrist at the origin, fingers down and the palm to +z. The thumb sits on side `s`.
export function hand(
  clay: Clay,
  s: number,
  o: Finish & {
    color: number
    tip?: number
    long?: number
    spread?: number
    curl?: number
    thin?: number
    fingers?: number
    lite?: boolean
  },
) {
  const { color, tip = color, long = 1, spread = 1, curl = 0.4, thin = 1, fingers = 4 } = o,
    f: Finish = { rough: o.rough ?? 0.4 },
    tone = (t: number) =>
      t > 0.9
        ? blend(tip, 0x17110f, 0.75)
        : blend(color, tip, t * 0.9 + (Math.abs(Math.sin(t * 9.4)) < 0.25 ? 0.15 : 0))
  sweep(
    clay,
    [
      [0, 0.025, 0],
      [0, -0.035, 0.002],
      [0, -0.092, 0],
    ],
    [0.02, 0.036 * thin, 0.041 * thin],
    color,
    { ...f, flat: 0.44, seg: o.lite ? 6 : 9, sub: o.lite ? 1 : 3, up: [0, 0, 1] },
  )
  for (let i = 0; i < fingers; i++) {
    const u = (i - (fingers - 1) / 2) * s,
      l = (0.082 - Math.abs(i - (fingers - 1) * 0.4) * 0.008) * long,
      x = u * 0.0215 * thin,
      out = u * 0.13 * spread,
      pt = (d: number, bend: number): P3 => [
        x + Math.sin(out) * d * l,
        -0.088 - Math.cos(bend) * d * l,
        Math.sin(bend) * d * l,
      ]
    const a = pt(0.02, 0),
      b = pt(0.55, curl * -0.25),
      c = pt(0.98, curl * 0.35),
      d = pt(1.35, curl * 0.95)
    sweep(
      clay,
      [a, b, c, d],
      [0.0115, 0.0085, 0.0102, 0.0072, 0.009, 0.0062, 0.0018].map((r) => r * thin),
      tone,
      { ...f, seg: o.lite ? 4 : 6, sub: o.lite ? 2 : 3, up: [0, 0, 1] },
    )
    if (o.lite) continue
    // Tendon over the back of the hand.

    sweep(
      clay,
      [
        [x * 0.45, -0.01, -0.012],
        [x, -0.086, -0.0135],
      ],
      [0.003, 0.0055],
      color,
      { ...f, seg: 4, sub: 1 },
    )
  }
  sweep(
    clay,
    [
      [s * 0.022 * thin, -0.022, 0.004],
      [s * 0.055 * thin, -0.052 - 0.01 * long, 0.014],
      [s * (0.064 + 0.012 * long) * thin, -0.07 - 0.035 * long, 0.018 + 0.01 * curl],
    ],
    [0.015, 0.011, 0.0115, 0.002].map((r) => r * thin),
    tone,
    { ...f, seg: o.lite ? 4 : 6, sub: o.lite ? 2 : 3, up: [0, 0, 1] },
  )
}
// Ribs under tight skin. They follow a loft from the breastbone to the spine and sag toward the front.
export function ribs(
  clay: Clay,
  rings: Ring[],
  o: Finish & {
    n: number
    from: number
    to: number
    r: number
    color: number
    sag?: number
    off?: number
    end?: number
  },
  at?: P3,
  rot?: P3,
) {
  const draw = () => {
    for (let i = 0; i < o.n; i++)
      for (const s of [-1, 1]) {
        const y = o.from + ((o.to - o.from) * i) / (o.n - 1),
          start = 0.32 + ((i * 7) % 3) * 0.07
        sweep(
          clay,
          [0, 0.33, 0.66, 1].map((u) =>
            on(
              rings,
              s * (start + ((o.end ?? 2.8) - start) * u),
              y - (o.sag ?? 0.05) * (1 - u) ** 1.5,
              (o.off ?? -0.12) * o.r,
            ),
          ),
          [o.r * 0.55, o.r, o.r, o.r * 0.7],
          o.color,
          { rough: o.rough ?? 0.4, seg: 5, sub: 2 },
        )
      }
  }
  if (at) clay.at(...at, ...(rot ?? [0, 0, 0]), draw)
  else draw()
}
// Row of small uneven teeth along a path. `h` is signed: up is positive.
export function teeth(
  clay: Clay,
  n: number,
  at: (u: number) => P3,
  h: number,
  w: number,
  color = 0x9c8a63,
  seed = 1,
) {
  for (let i = 0; i < n; i++) {
    const [x, y, z] = at(n > 1 ? (i / (n - 1)) * 2 - 1 : 0),
      k = Math.sin(i * 12.9 + seed * 4.1),
      q = Math.sin(i * 7.3 + seed * 9.7)
    if (q > 0.93) continue
    sweep(
      clay,
      [
        [x, y - h * 0.3, z],
        [x + k * w * 0.35, y + h * (0.72 + q * 0.22), z + k * w * 0.3],
      ],
      [w * 0.5, w * (0.46 + k * 0.1)],
      (t) => blend(0x3d2519, color, t * 1.5 + k * 0.2),
      { rough: 0.25, seg: 5, sub: 1, flat: 0.62, up: [0, 0, 1] },
    )
  }
}
// Thin wet hair or skin that hangs down.
export function strand(
  clay: Clay,
  [x, y, z]: P3,
  length: number,
  out: [number, number],
  r: number,
  color: number,
  seed = 0,
) {
  const w = Math.sin(seed * 5.3) * length * 0.07
  sweep(
    clay,
    [
      [x, y, z],
      [x + out[0], y - length * 0.3, z + out[1]],
      [x + out[0] * 1.1 + w, y - length * 0.7, z + out[1] * 1.1 - w],
      [x + out[0] * 0.9, y - length, z + out[1] * 0.9 + w],
    ],
    [r, r * 0.9, r * 0.6, r * 0.1],
    color,
    { rough: 0.3, seg: 3, sub: 2, flat: 0.5 },
  )
}
// Gaunt human face without a lower jaw, chin line near y 0 and crown near 0.24. Width and depth stay human.
export type Visage = {
  skin: number
  dark?: number
  tall?: number // stretches the face
  seg?: number
  nose?: number // 1 keeps a nose, 0 leaves two slits
  eyes?: 'pin' | 'white' | 'shut' | 'hole'
  gape?: number // width of the mouth
  rough?: number
  skew?: number // lowers one eye and drags the mouth
  teeth?: number
  hair?: boolean // darkens the scalp
}
export const visageRings = (k = 1): Ring[] => [
  { y: 0.022 * k, w: 0.034, d: 0.046, z: -0.022 },
  { y: 0.05 * k, w: 0.05, d: 0.066, z: -0.014 },
  { y: 0.1 * k, w: 0.064, d: 0.08, z: -0.002 },
  { y: 0.155 * k, w: 0.073, d: 0.093, z: 0.008 },
  { y: 0.205 * k, w: 0.064, d: 0.084, z: 0.014 },
  { y: 0.238 * k, w: 0.034, d: 0.046, z: 0.018 },
  { y: 0.246 * k, w: 0.004, d: 0.006, z: 0.02 },
]
export function visage(clay: Clay, o: Visage) {
  const k = o.tall ?? 1,
    { skin, nose = 1, eyes: look = 'pin', gape = 1, skew = 0 } = o,
    dark = o.dark ?? blend(skin, 0x2a1518, 0.75),
    deep = look === 'shut' ? 0.35 : 1,
    ey = (s: number) => (0.118 + s * skew * 0.008) * k
  const coat = mottle(skin, blend(skin, dark, 0.45), blend(skin, 0x3b2b45, 0.6), 9, 3)
  const f: Face = {
    rings: visageRings(k),
    dents: [
      [0.03, 0.137 * k, 0.02, 0.008 * k, 0.007],
      [0.05, 0.096 * k, 0.014, 0.01 * k, 0.007],
      [0.044, 0.06 * k, 0.014, 0.02 * k, -0.017],
      [0.06, 0.15 * k, 0.014, 0.02 * k, -0.009],
      ...(nose
        ? ([
            [0, 0.1 * k, 0.0075, 0.017 * k, 0.013 * nose],
            [0, 0.083 * k, 0.011, 0.007 * k, 0.017 * nose],
          ] as Dent[])
        : ([[0, 0.088 * k, 0.014, 0.012 * k, -0.007]] as Dent[])),
      [0, 0.03 * k, 0.03 * gape, 0.02 * k, -0.034],
      [0.03, 0.118 * k, 0.0165, 0.0135 * k, look === 'shut' ? -0.006 : -0.024],
    ],
    eye: [0.03, 0.118 * k, 0.012],
    skin,
    rough: o.rough ?? 0.34,
    seg: o.seg ?? 46,
    paint: (x, y, _z, a, base) => {
      const scalp = o.hair ? (y / k - 0.165 - Math.cos(a) * 0.035) * 32 : 0
      if (Math.cos(a) < -0.1) return void base.setHex(blend(coat(a, y), 0x0f0c0b, scalp))
      let hole = 0
      for (const s of [-1, 1])
        hole = Math.max(hole, Math.exp(-(((x - s * 0.03) / 0.019) ** 2) - ((y - ey(s)) / (0.0165 * k)) ** 2))
      const mouth = Math.exp(-((x / (0.03 * gape)) ** 4) - ((y - 0.022 * k) / (0.024 * k)) ** 2),
        slit = nose
          ? 0
          : Math.exp(-(((Math.abs(x) - 0.008) / 0.004) ** 2) - ((y - 0.086 * k) / (0.009 * k)) ** 2)
      base.setHex(coat(a, y)).multiplyScalar(1 + Math.max(-0.6, Math.min(0.1, dentAt(f, x, y) * 22)))
      base.lerp(hue.setHex(0x050203), Math.min(0.97, hole * 1.5 * deep))
      base.lerp(hue.setHex(0x0d0304), Math.min(1, mouth * 1.5 + slit))
      if (scalp > 0) base.lerp(hue.setHex(0x0f0c0b), Math.min(1, scalp))
    },
  }
  skull(clay, f)
  if (look === 'shut')
    for (const s of [-1, 1]) {
      // Skin grown over the sockets, with a puckered seam.
      const at = (x: number, y: number): P3 => [x, y, depth(f, x, y) - 0.0005]
      sweep(
        clay,
        [at(s * 0.014, ey(s)), at(s * 0.03, ey(s) - 0.003), at(s * 0.046, ey(s) + 0.001)],
        [0.001, 0.0026, 0.001],
        blend(skin, 0x3a1a1e, 0.7),
        { seg: 4, sub: 3, rough: 0.4 },
      )
      for (let i = 0; i < 4; i++) {
        const x = s * (0.018 + i * 0.008)
        sweep(
          clay,
          [at(x - 0.001, ey(s) + 0.006), at(x + 0.001, ey(s) - 0.009)],
          [0.0008, 0.001],
          blend(skin, 0x3a1a1e, 0.55),
          { seg: 3, sub: 1 },
        )
      }
    }
  else if (look !== 'hole')
    for (const s of [-1, 1]) {
      const p: P3 = [s * 0.03, ey(s), depth(f, s * 0.03, ey(s)) + 0.0045]
      if (look === 'pin') glint(clay, p, 0.0115)
      else {
        knob(clay, p, 0.0135, 0x8f8878, { rough: 0.06, seg: 12, long: [0, 0.0008, 0] })
        knob(clay, [p[0] - s * 0.002, p[1], p[2] - 0.0133], 0.0026, 0x050304, {
          rough: 0.05,
          seg: 7,
          long: [0, 0.0004, 0],
        })
        knob(clay, [p[0] + 0.0035, p[1] + 0.004, p[2] - 0.0122], 0.0013, 0xfff3dc, {
          glow: 2.2,
          seg: 5,
          long: [0, 0.0002, 0],
        })
      }
    }
  if (o.teeth !== 0)
    teeth(
      clay,
      o.teeth ?? 15,
      (u) => {
        const x = u * 0.033 * gape,
          y = (0.05 - u * u * 0.006) * k + skew * u * 0.003
        return [x, y, -0.014 - 0.043 * Math.sqrt(1 - (u * 0.85) ** 2)]
      },
      -0.0125 * k,
      0.0052 * gape,
      0x94835c,
      skin % 7,
    )
  return f
}
// Lower jaw for a visage. The hinge is at the origin, below the ears: place it at y 0.055, z 0.01.
export function jawbone(
  clay: Clay,
  o: { skin: number; gape?: number; n?: number; long?: number; rough?: number },
) {
  const { skin, gape = 1, long = 1 } = o,
    rough = o.rough ?? 0.34,
    coat = mottle(skin, blend(skin, 0x3a1c20, 0.5), blend(skin, 0x3b2b45, 0.6), 9, 1),
    w = 0.5 + gape * 0.5
  loft(
    clay,
    [
      { y: 0, w: 0.05 * w, d: 0.02 },
      { y: 0.04 * long, w: 0.046 * w, d: 0.018 },
      { y: 0.072 * long, w: 0.032 * w, d: 0.02 },
      { y: 0.088 * long, w: 0.017 * w, d: 0.016 },
    ],
    {
      color: (a, y) => (Math.cos(a) < -0.35 ? 0x1b0608 : coat(a, y)),
      rough,
      seg: 18,
      sub: 3,
      round: [0.5, 0.9],
    },
    [0, -0.034, 0.002],
    [-Math.PI / 2, 0, 0],
  )
  for (const s of [-1, 1])
    sweep(
      clay,
      [
        [s * 0.055 * w, 0.006, 0.004],
        [s * 0.052 * w, -0.018, -0.012],
        [s * 0.042 * w, -0.03, -0.045 * long],
      ],
      [0.007, 0.01, 0.009],
      blend(skin, 0x3a1c20, 0.2),
      { rough, seg: 6, sub: 2 },
    )
  // Tongue and lower teeth.
  sweep(
    clay,
    [
      [0, -0.022, 0.002],
      [0.004, -0.012, -0.035 * long],
      [0.002, -0.02, -0.07 * long],
    ],
    [0.018, 0.019, 0.008],
    0x35131a,
    { rough: 0.15, flat: 0.45, seg: 7, sub: 2 },
  )
  teeth(
    clay,
    o.n ?? 14,
    (u) => [u * 0.036 * w, -0.018, -0.03 * long - 0.048 * long * Math.sqrt(1 - (u * 0.85) ** 2)],
    0.012,
    0.005 * gape,
    0x8c7b55,
    5,
  )
}
// Strings of skin that still join the jaw to the face.
export function sinew(clay: Clay, skin: number, n = 3, drop = 0.05) {
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++)
      sweep(
        clay,
        [
          [s * (0.05 - i * 0.003), 0.062, -0.006 - i * 0.016],
          [s * (0.047 - i * 0.004), 0.062 - drop * 0.5, -0.004 - i * 0.014],
          [s * (0.05 - i * 0.003), 0.062 - drop, -0.008 - i * 0.012],
        ],
        [0.004, 0.0014, 0.0035],
        blend(skin, 0x3b1418, 0.6),
        { rough: 0.25, seg: 4, sub: 2 },
      )
}
// Ear about one unit tall with its root at the origin. It opens to the front and leans to side `s`.
export function auricle(clay: Clay, s: number, skin: number, inner: number, torn = 0, small = false) {
  const f: Finish = { rough: 0.42 },
    rim = blend(skin, 0x35191c, 0.3),
    z: P3 = [0, 0, 1]
  sweep(
    clay,
    [
      [s * 0.1, -0.4, 0],
      [s * 0.17, -0.16, 0.02],
      [s * 0.21, 0.1, 0.05],
      [s * 0.2, 0.32, 0.04],
      [s * 0.15, 0.52, 0],
    ],
    [0.06, 0.13, 0.2, 0.235, 0.21, 0.09],
    (t) =>
      blend(
        blend(inner, skin, Math.abs(t - 0.5) * 1.5 + Math.sin(t * 21) * 0.12),
        0x120708,
        1.1 - Math.abs(t - 0.36) * 5,
      ),
    { ...f, flat: 0.13, seg: small ? 8 : 14, sub: small ? 2 : 5, up: z },
  )
  sweep(
    clay,
    [
      [s * 0.06, -0.42, -0.02],
      [s * 0.19, -0.42, -0.02],
      [s * 0.31, -0.16, -0.01],
      [s * (0.43 - torn * 0.07), 0.1, 0.02],
      [s * 0.43, 0.34, 0.01],
      [s * (0.3 - torn * 0.05), 0.55, -0.04],
      [s * 0.08, 0.56, -0.05],
      [s * -0.05, 0.36, -0.04],
      [s * 0.02, 0.14, -0.05],
      [s * 0.16, 0.06, -0.04],
    ],
    [0.03, 0.05, 0.026, 0.018, 0.021, 0.026, 0.024, 0.027, 0.024, 0.01],
    (t) => blend(skin, rim, Math.sin(t * 17) * 0.5 + 0.5),
    { ...f, seg: small ? 5 : 7, sub: small ? 1 : 4, up: z },
  )
  for (const q of small ? [0] : [0, 1])
    sweep(
      clay,
      [
        [s * 0.11, -0.24, -0.03],
        [s * 0.25, -0.08, -0.05],
        [s * 0.29, 0.14, -0.04],
        [s * (q ? 0.28 : 0.15), 0.36, -0.03],
      ],
      [0.014, 0.022, 0.018, 0.006],
      blend(skin, inner, 0.4),
      { ...f, seg: 6, sub: 3, up: z },
    )
  knob(clay, [s * 0.02, -0.04, -0.06], 0.036, skin, { ...f, long: [0, 0.04, 0] })
  if (small) return
  // Veins that branch behind the thin skin.
  for (let i = 0; i < 4; i++)
    sweep(
      clay,
      [
        [s * 0.12, -0.02 + i * 0.03, 0.0],
        [s * (0.24 + (i % 2) * 0.05), 0.02 + i * 0.13, -0.012],
        [s * (0.38 - i * 0.05), 0.1 + i * 0.13, -0.008],
      ],
      [0.009, 0.006, 0.002],
      blend(inner, 0x3a0d14, 0.7),
      { seg: 4, sub: 2, rough: 0.3 },
    )
}
// Human foot, ankle at the origin and toes toward -z.
export function foot(clay: Clay, color: number, tip: number, o: { size?: number; rough?: number } = {}) {
  const k = o.size ?? 1,
    f: Finish = { rough: o.rough ?? 0.42 }
  sweep(
    clay,
    [
      [0, 0.03 * k, 0],
      [0, -0.03 * k, 0.025 * k],
      [0, -0.045 * k, -0.07 * k],
      [0, -0.058 * k, -0.16 * k],
    ],
    [0.03 * k, 0.034 * k, 0.034 * k, 0.04 * k],
    (t) => blend(color, tip, t * 0.5),
    { ...f, flat: 0.62, seg: 8, sub: 2 },
  )
  for (let i = 0; i < 5; i++)
    sweep(
      clay,
      [
        [(i - 2) * 0.016 * k, -0.06 * k, -0.17 * k],
        [(i - 2) * 0.021 * k, -0.052 * k, -0.21 * k],
        [(i - 2) * 0.022 * k, -0.068 * k, -0.245 * k + Math.abs(i - 1) * 0.008 * k],
      ],
      [0.011 * k, 0.01 * k, 0.003 * k],
      (t) => (t > 0.85 ? 0x1d1614 : tip),
      { ...f, seg: 5, sub: 2 },
    )
}
