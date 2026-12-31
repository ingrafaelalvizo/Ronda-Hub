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
class Skin {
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
