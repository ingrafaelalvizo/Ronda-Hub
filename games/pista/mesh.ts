// Builds merged geometry from colored primitives, so a whole model costs a handful of draw calls.
import * as T from 'three'

export type Solid = { p: number[]; n: number[]; i: number[] }
const cache = new Map<string, Solid>()
const memo = (key: string, make: () => Solid) => {
  let s = cache.get(key)
  if (!s) cache.set(key, (s = make()))
  return s
}
// Box with rounded edges and matching smooth normals.
export const slab = (w: number, h: number, d: number, r = 0.04, seg = 1): Solid =>
  memo('b' + [w, h, d, r, seg].map((v) => v.toFixed(3)).join(), () => {
    r = Math.min(r, w / 2, h / 2, d / 2)
    const p: number[] = [],
      n: number[] = [],
      i: number[] = []
    const size = [w / 2, h / 2, d / 2],
      steps = r > 0.001 ? seg * 2 + 2 : 2
    for (let axis = 0; axis < 3; axis++)
      for (const s of [-1, 1]) {
        const u = (axis + 1) % 3,
          v = (axis + 2) % 3,
          start = p.length / 3
        const line = (half: number, k: number) =>
          steps === 2
            ? k
              ? half
              : -half
            : k <= seg
              ? -half + (k / seg) * r
              : half - ((steps - 1 - k) / seg) * r
        for (let a = 0; a < steps; a++)
          for (let b = 0; b < steps; b++) {
            const c = [0, 0, 0]
            c[axis] = s * size[axis]
            c[u] = line(size[u], a)
            c[v] = line(size[v], b)
            // Project the shell onto a rounded box.
            const inner = c.map((x, k) => Math.max(-(size[k] - r), Math.min(size[k] - r, x)))
            const e = c.map((x, k) => x - inner[k]),
              l = Math.hypot(...e) || 1,
              m = r > 0.001 ? e.map((x) => x / l) : [0, 0, 0].map((_, k) => (k === axis ? s : 0))
            p.push(...inner.map((x, k) => (r > 0.001 ? x + m[k] * r : c[k])))
            n.push(...m)
          }
        for (let a = 0; a < steps - 1; a++)
          for (let b = 0; b < steps - 1; b++) {
            const q = start + a * steps + b
            if (s > 0) i.push(q, q + steps, q + 1, q + 1, q + steps, q + steps + 1)
            else i.push(q, q + 1, q + steps, q + 1, q + steps + 1, q + steps)
          }
      }
    return { p, n, i }
  })
// Profile of [radius, height] pairs turned around the vertical axis. Sharp corners repeat a point.
export const turn = (profile: [number, number][], sides = 20, arc = Math.PI * 2): Solid =>
  memo(
    't' +
      profile
        .flat()
        .map((v) => v.toFixed(3))
        .join() +
      '/' +
      sides +
      '/' +
      arc.toFixed(2),
    () => {
      const p: number[] = [],
        n: number[] = [],
        i: number[] = []
      let row = 0
      for (let k = 0; k < profile.length - 1; k++) {
        const [r0, y0] = profile[k],
          [r1, y1] = profile[k + 1]
        const l = Math.hypot(r1 - r0, y1 - y0)
        if (l < 1e-6) continue
        const slope = (a: number, b: number) => {
          // Smooth with the neighbour unless the corner is repeated.
          const [ax, ay] = profile[a] ?? profile[k],
            [bx, by] = profile[b] ?? profile[k + 1],
            m = Math.hypot(bx - ax, by - ay)
          return m < 1e-6 ? undefined : [(by - ay) / m, -(bx - ax) / m]
        }
        const own = slope(k, k + 1)!,
          near = (q?: number[]) => {
            if (!q) return own
            const x = own[0] + q[0],
              y = own[1] + q[1],
              m = Math.hypot(x, y) || 1
            return [x / m, y / m]
          }
        const first = near(k ? slope(k - 1, k) : undefined),
          second = near(k < profile.length - 2 ? slope(k + 1, k + 2) : undefined)
        for (const [r, y, m] of [
          [r0, y0, first],
          [r1, y1, second],
        ] as [number, number, number[]][])
          for (let j = 0; j <= sides; j++) {
            const a = (j / sides) * arc
            p.push(Math.cos(a) * r, y, Math.sin(a) * r)
            n.push(Math.cos(a) * m[0], m[1], Math.sin(a) * m[0])
          }
        const w = sides + 1
        for (let j = 0; j < sides; j++) {
          const q = row * w + j
          i.push(q, q + w, q + 1, q + 1, q + w, q + w + 1)
        }
        row += 2
      }
      return { p, n, i }
    },
  )
export const drum = (r0: number, r1: number, h: number, sides = 20, b = 0.03): Solid => {
  b = Math.min(b, h / 2, r0 || r1, r1 || r0)
  const y = h / 2
  return turn(
    [
      [0, -y],
      [Math.max(0, r0 - b), -y],
      [r0, -y + b],
      [r1, y - b],
      [Math.max(0, r1 - b), y],
      [0, y],
    ],
    sides,
  )
}
export const ball = (sides = 16, rows = 10): Solid =>
  turn(
    Array.from(
      { length: rows + 1 },
      (_, i) =>
        [Math.sin((i / rows) * Math.PI) * 0.5, -Math.cos((i / rows) * Math.PI) * 0.5] as [number, number],
    ),
    sides,
  )
export const ring = (r: number, tube: number, sides = 24, round = 8, arc = Math.PI * 2): Solid =>
  memo(['r', r, tube, sides, round, arc].join(), () => {
    const p: number[] = [],
      n: number[] = [],
      i: number[] = []
    for (let a = 0; a <= sides; a++)
      for (let b = 0; b <= round; b++) {
        const u = (a / sides) * arc,
          v = (b / round) * Math.PI * 2,
          c = Math.cos(v),
          s = Math.sin(v)
        p.push(Math.cos(u) * (r + tube * c), tube * s, Math.sin(u) * (r + tube * c))
        n.push(Math.cos(u) * c, s, Math.sin(u) * c)
      }
    const w = round + 1
    for (let a = 0; a < sides; a++)
      for (let b = 0; b < round; b++) {
        const q = a * w + b
        i.push(q, q + 1, q + w, q + 1, q + w + 1, q + w)
      }
    return { p, n, i }
  })
// Skin between rings with the same number of points. Normals are smoothed over the surface.
export function skin(
  rings: number[][][],
  o: { closed?: boolean; caps?: boolean; flip?: boolean } = {},
): Solid {
  const p: number[] = [],
    i: number[] = [],
    w = rings[0].length,
    around = o.closed === false ? w - 1 : w
  for (const r of rings) for (const q of r) p.push(...q)
  for (let a = 0; a < rings.length - 1; a++)
    for (let b = 0; b < around; b++) {
      const q = a * w + b,
        r = a * w + ((b + 1) % w)
      if (o.flip) i.push(q, r, q + w, r, r + w, q + w)
      else i.push(q, q + w, r, r, q + w, r + w)
    }
  const n = normals(p, i)
  if (o.caps !== false)
    for (const [k, dir] of [
      [0, 1],
      [rings.length - 1, -1],
    ]) {
      // Caps get their own flat vertices.
      const base = p.length / 3,
        r = rings[k],
        mid = [0, 1, 2].map((a) => r.reduce((s, q) => s + q[a], 0) / w)
      p.push(...mid)
      for (const q of r) p.push(...q)
      const list: number[] = []
      for (let b = 0; b < around; b++) {
        const a = base + 1 + b,
          c = base + 1 + ((b + 1) % w)
        list.push(base, ...(dir > 0 !== !!o.flip ? [a, c] : [c, a]))
      }
      i.push(...list)
      const flat = normals(p, list)
      for (let v = base * 3; v < p.length; v++) n[v] = flat[v]
    }
  return { p, n, i }
}
export function normals(p: number[], i: number[]) {
  const n = new Array<number>(p.length).fill(0)
  for (let k = 0; k < i.length; k += 3) {
    const a = i[k] * 3,
      b = i[k + 1] * 3,
      c = i[k + 2] * 3
    const ux = p[b] - p[a],
      uy = p[b + 1] - p[a + 1],
      uz = p[b + 2] - p[a + 2],
      vx = p[c] - p[a],
      vy = p[c + 1] - p[a + 1],
      vz = p[c + 2] - p[a + 2]
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx
    for (const q of [a, b, c]) {
      n[q] += x
      n[q + 1] += y
      n[q + 2] += z
    }
  }
  for (let k = 0; k < n.length; k += 3) {
    const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1
    n[k] /= l
    n[k + 1] /= l
    n[k + 2] /= l
  }
  return n
}
// Round bar between two points.
export function bar(a: number[], b: number[], r: number, sides = 8): [Solid, T.Matrix4] {
  const from = new T.Vector3(...a),
    to = new T.Vector3(...b),
    d = to.clone().sub(from),
    l = d.length()
  return [
    memo(['bar', r, sides].join(), () => drum(r, r, 1, sides, 0)),
    new T.Matrix4().compose(
      from.add(to).multiplyScalar(0.5),
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()),
      new T.Vector3(1, l, 1),
    ),
  ]
}
type Pose = { rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number; s?: number }
const e = new T.Euler(),
  q = new T.Quaternion(),
  v = new T.Vector3(),
  k = new T.Vector3()
export const pose = (x = 0, y = 0, z = 0, o: Pose = {}) =>
  new T.Matrix4().compose(
    v.set(x, y, z),
    q.setFromEuler(e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)),
    k.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1),
  )
export class Bag {
  p: number[] = []
  n: number[] = []
  c: number[] = []
  i: number[] = []
  private color = new T.Color()
  put(s: Solid, color: number, m: T.Matrix4 = new T.Matrix4(), shade?: (y: number, n: number[]) => number) {
    const base = this.p.length / 3,
      t = m.elements,
      flip = m.determinant() < 0
    const nm = new T.Matrix3().getNormalMatrix(m).elements
    this.color.setHex(color)
    for (let a = 0; a < s.p.length; a += 3) {
      const x = s.p[a],
        y = s.p[a + 1],
        z = s.p[a + 2],
        u = s.n[a],
        w = s.n[a + 1],
        o = s.n[a + 2]
      const py = t[1] * x + t[5] * y + t[9] * z + t[13]
      this.p.push(t[0] * x + t[4] * y + t[8] * z + t[12], py, t[2] * x + t[6] * y + t[10] * z + t[14])
      let nx = nm[0] * u + nm[3] * w + nm[6] * o,
        ny = nm[1] * u + nm[4] * w + nm[7] * o,
        nz = nm[2] * u + nm[5] * w + nm[8] * o
      const l = Math.hypot(nx, ny, nz) || 1
      nx /= l
      ny /= l
      nz /= l
      this.n.push(nx, ny, nz)
      const f = shade ? shade(py, [nx, ny, nz]) : 1
      this.c.push(this.color.r * f, this.color.g * f, this.color.b * f)
    }
    for (let a = 0; a < s.i.length; a += 3)
      this.i.push(base + s.i[a], base + s.i[a + (flip ? 2 : 1)], base + s.i[a + (flip ? 1 : 2)])
    return this
  }
  // Shorthand for a rounded box.
  box(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    o: Pose & { r?: number } = {},
  ) {
    return this.put(slab(w, h, d, o.r ?? Math.min(0.05, w * 0.3, h * 0.3, d * 0.3)), color, pose(x, y, z, o))
  }
  bar(color: number, a: number[], b: number[], r: number, sides = 8) {
    const [solid, m] = bar(a, b, r, sides)
    return this.put(solid, color, m)
  }
  get empty() {
    return !this.i.length
  }
  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3))
    g.setIndex(this.i)
    return g
  }
}
// Shared finishes. Every one takes its color from the vertices.
export type Finish = 'matte' | 'toy' | 'metal' | 'glow' | 'glass'
export class Finishes {
  list: Record<Finish, T.Material> = {
    matte: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }),
    toy: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, envMapIntensity: 1.2 }),
    metal: new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.28,
      metalness: 0.92,
      envMapIntensity: 1.5,
    }),
    glow: new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(1.9, 1.9, 1.9) }),
    glass: new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.06,
      metalness: 0.35,
      envMapIntensity: 1.7,
    }),
  }
  reflect(map: T.Texture) {
    for (const m of [this.list.toy, this.list.metal, this.list.glass] as T.MeshStandardMaterial[]) {
      m.envMap = map
      m.needsUpdate = true
    }
  }
  dispose() {
    Object.values(this.list).forEach((m) => m.dispose())
  }
}
export class Kit {
  bags: Partial<Record<Finish, Bag>> = {}
  constructor(readonly finishes: Finishes) {}
  get(f: Finish) {
    return (this.bags[f] ??= new Bag())
  }
  get matte() {
    return this.get('matte')
  }
  get toy() {
    return this.get('toy')
  }
  get metal() {
    return this.get('metal')
  }
  get glow() {
    return this.get('glow')
  }
  get glass() {
    return this.get('glass')
  }
  build(parent: T.Object3D, o: { cast?: boolean; receive?: boolean } = {}) {
    const out: T.Mesh[] = []
    for (const [f, b] of Object.entries(this.bags) as [Finish, Bag][]) {
      if (b.empty) continue
      const m = new T.Mesh(b.build(), this.finishes.list[f])
      m.castShadow = o.cast !== false && f !== 'glow'
      m.receiveShadow = o.receive !== false
      parent.add(m)
      out.push(m)
    }
    return out
  }
}
// Frees the geometry of a subtree. Shared materials stay.
export function wipe(o: T.Object3D) {
  o.removeFromParent()
  o.traverse((n) => {
    if (n instanceof T.Mesh) {
      n.geometry.dispose()
      if (n instanceof T.InstancedMesh) n.dispose()
      if (n.userData.own) for (const m of [n.material].flat() as T.Material[]) m.dispose()
    }
  })
}
