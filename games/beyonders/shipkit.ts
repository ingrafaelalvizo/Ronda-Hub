// Tools for hull building: faceted skins, plates, lathes, nozzles and greebles, collected per moving part.
// A hull ends up as one skinned mesh with rigid bones, so wings, turrets, gear and broken parts cost no draw calls.
import * as T from 'three'
import { Clay, type Finish } from '../galaxykeepers/clay'
import { rng } from '../common/net'
import { hullSlot, slot } from './matter'
import type { V3 } from './data'

export const B = slot(hullSlot.base),
  S = slot(hullSlot.second),
  A = slot(hullSlot.accent),
  G = slot(hullSlot.glow)
export const base = (k: number) => slot(hullSlot.base, k),
  second = (k: number) => slot(hullSlot.second, k),
  accent = (k: number) => slot(hullSlot.accent, k)
export const dark = 0x1d2126,
  iron = 0x3b4148,
  steel = 0x6b747c,
  soot = 0x0e1013,
  glass = 0x0a1420
export const paintwork: Finish = { rough: 0.46, metal: 0.22 },
  bare: Finish = { rough: 0.42, metal: 0.55 },
  rubber: Finish = { rough: 0.85 },
  pane: Finish = { rough: 0.08, metal: 0.35 }
export const lit = (glow = 2.4): Finish => ({ glow, rough: 0.5 })

export type P2 = [number, number]
// A cross section of the right side, top centre first, bottom centre last. The left side is mirrored.
export type Section = { z: number; p: P2[] }
type Paint = number | ((strip: number, section: number, side: number) => number)
type Bone = { name: string; pivot: V3; clay: Clay; part: number }

const chip = new T.BoxGeometry(1, 1, 1)
const ballRough = new T.IcosahedronGeometry(0.5, 0),
  ballLow = new T.IcosahedronGeometry(0.5, 1),
  ballMid = new T.IcosahedronGeometry(0.5, 2)
const col = new T.Color()

// Triangles with flat normals and a paint slot each.
export class Facets {
  p: number[] = []
  n: number[] = []
  c: number[] = []
  s: number[] = []
  tri(a: V3, b: V3, c: V3, color: number, f: Finish = paintwork) {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2]
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx,
      l = Math.hypot(x, y, z)
    if (l < 1e-9) return
    col.setHex(color)
    for (const q of [a, b, c]) {
      this.p.push(...q)
      this.n.push(x / l, y / l, z / l)
      this.c.push(col.r, col.g, col.b)
      this.s.push(f.rough ?? 0.5, f.metal ?? 0.2, f.glow ?? 0)
    }
  }
  quad(a: V3, b: V3, c: V3, d: V3, color: number, f?: Finish) {
    this.tri(a, b, c, color, f)
    this.tri(a, c, d, color, f)
  }
  into(clay: Clay) {
    if (!this.p.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3))
    g.setAttribute('surf', new T.Float32BufferAttribute(this.s, 3))
    clay.mesh(g, 0xffffff, 0, 0, 0)
    g.dispose()
  }
}

export class Yard {
  bones: Bone[] = []
  guns: V3[] = []
  turretAt: V3[] = []
  engines: { at: V3; r: number; long?: number; part?: number }[] = []
  parts: { name: string; at: V3 }[] = []
  eye: V3 = [0, 1, 0]
  emblems: { at: V3; size: number; rot: V3 }[] = []
  rand = rng(71)
  private now: Bone
  constructor(readonly lite = false) {
    this.now = this.bone('hull', [0, 0, 0])
  }
  private bone(name: string, pivot: V3, part = -1) {
    const b = { name, pivot, clay: new Clay(), part }
    this.bones.push(b)
    return b
  }
  get c() {
    return this.now.clay
  }
  // Draw onto a moving piece. `part` ties it to one of the four pieces that can break off.
  on(name: string, pivot: V3, part: number, draw: () => void) {
    const old = this.now
    this.now = this.bones.find((b) => b.name === name) ?? this.bone(name, pivot, part)
    draw()
    this.now = old
  }
  part(i: number, name: string, at: V3) {
    this.parts[i] = { name, at }
  }
  fine(draw: () => void) {
    if (!this.lite) draw()
  }
  at(x: number, y: number, z: number, rx: number, ry: number, rz: number, draw: () => void, k = 1) {
    this.c.at(x, y, z, rx, ry, rz, draw, k)
  }
  // Mirror a drawing. `s` is 1 on the right and -1 on the left.
  both(draw: (s: number) => void) {
    draw(1)
    draw(-1)
  }
  box(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    o: Finish = paintwork,
  ) {
    if (this.lite) this.c.mesh(chip, color, x, y, z, w, h, d, o)
    else this.c.box(color, x, y, z, w, h, d, o)
  }
  // Square-edged box for the smallest details.
  chip(color: number, x: number, y: number, z: number, w: number, h: number, d: number, o: Finish = bare) {
    if (!this.lite) this.c.mesh(chip, color, x, y, z, w, h, d, o)
  }
  ball(color: number, x: number, y: number, z: number, w: number, h = w, d = w, o: Finish = paintwork) {
    this.c.mesh(
      this.lite ? (w > 8 ? ballLow : ballRough) : w > 1.2 ? ballMid : ballLow,
      color,
      x,
      y,
      z,
      w,
      h,
      d,
      o,
    )
  }
  tube(color: number, x: number, y: number, z: number, w: number, h: number, d = w, o: Finish = paintwork) {
    if (this.lite) {
      const g = new T.CylinderGeometry(o.top ?? 0.5, 0.5, 1, Math.min(7, o.sides ?? 7))
      this.c.mesh(g, color, x, y, z, w, h, d, o)
      g.dispose()
      return
    }
    const sides = o.sides ?? 12
    this.c.tube(color, x, y, z, w, h, d, { ...o, sides })
  }
  // Cylinder along z.
  rod(color: number, x: number, y: number, z: number, r: number, l: number, o: Finish = bare) {
    this.tube(color, x, y, z, r * 2, l, r * 2, { ...o, rot: [Math.PI / 2, 0, 0] })
  }
  bar(color: number, a: V3, b: V3, r: number, o: Finish = bare) {
    const d = new T.Vector3(...b).sub(new T.Vector3(...a)),
      l = d.length()
    const g = new T.CylinderGeometry(r, r, l, this.lite ? 4 : (o.sides ?? 6), 1)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()))
    this.c.mesh(g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 1, 1, 1, o)
    g.dispose()
  }
  // Hull body from cross sections, nose first. Strips are numbered from the top.
  skin(
    sections: Section[],
    color: Paint,
    o: { finish?: Finish; ends?: [number, number]; x?: number; half?: 1 | -1 } = {},
  ) {
    const f = new Facets(),
      ox = o.x ?? 0
    const paint = (j: number, i: number, s: number) => (typeof color === 'number' ? color : color(j, i, s))
    for (const s of o.half ? [o.half] : [1, -1]) {
      for (let i = 0; i < sections.length - 1; i++) {
        const a = sections[i],
          b = sections[i + 1]
        for (let j = 0; j < a.p.length - 1; j++) {
          const q = (k: Section, n: number): V3 => [ox + s * k.p[n][0], k.p[n][1], k.z]
          const [p0, p1, p2, p3] = [q(a, j), q(b, j), q(b, j + 1), q(a, j + 1)]
          if (s > 0) f.quad(p0, p1, p2, p3, paint(j, i, s), o.finish)
          else f.quad(p3, p2, p1, p0, paint(j, i, s), o.finish)
        }
      }
      // End caps, as a fan around the middle of the section.
      ;[sections[0], sections[sections.length - 1]].forEach((k, e) => {
        const mid: V3 = [ox, (k.p[0][1] + k.p[k.p.length - 1][1]) / 2, k.z]
        for (let j = 0; j < k.p.length - 1; j++) {
          const u: V3 = [ox + s * k.p[j][0], k.p[j][1], k.z],
            v: V3 = [ox + s * k.p[j + 1][0], k.p[j + 1][1], k.z]
          const flip = (e === 0) === s > 0
          f.tri(mid, flip ? u : v, flip ? v : u, o.ends?.[e] ?? iron, o.finish)
        }
      })
    }
    f.into(this.c)
  }
  // Flat plate from an outline in x and z with chamfered edges. Any winding works.
  plate(
    outline: P2[],
    y0: number,
    y1: number,
    color: number | [top: number, edge: number, low: number],
    o: { chamfer?: number; finish?: Finish; taper?: number } = {},
  ) {
    const [top, edge, low] = typeof color === 'number' ? [color, color, color] : color
    let pts = outline
    const area = pts.reduce((v, p, i) => {
      const q = pts[(i + 1) % pts.length]
      return v + p[0] * q[1] - q[0] * p[1]
    }, 0)
    if (area < 0) pts = [...pts].reverse()
    const n = pts.length,
      k = this.lite ? 0 : Math.min(o.chamfer ?? (y1 - y0) * 0.3, (y1 - y0) * 0.45)
    const inset = (amount: number): P2[] =>
      pts.map((p, i) => {
        const a = pts[(i + n - 1) % n],
          b = pts[(i + 1) % n]
        const u = norm(p[0] - a[0], p[1] - a[1]),
          v = norm(b[0] - p[0], b[1] - p[1])
        // Inner side of an edge for this winding.
        const nx = -u[1] - v[1],
          nz = u[0] + v[0],
          l = nx * nx + nz * nz || 1,
          m = Math.min(4, 2 / l)
        return [p[0] + nx * m * amount, p[1] + nz * m * amount]
      })
    const f = new Facets(),
      deep = inset(k),
      cap = k ? deep : pts
    const ring = (p: P2[], y: number) => p.map(([x, z]): V3 => [x, y, z])
    const rows = k
      ? [ring(deep, y0), ring(pts, y0 + k), ring(pts, y1 - k), ring(deep, y1)]
      : [ring(pts, y0), ring(pts, y1)]
    for (let r = 0; r < rows.length - 1; r++)
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        f.quad(rows[r][i], rows[r + 1][i], rows[r + 1][j], rows[r][j], edge, o.finish)
      }
    const tris = T.ShapeUtils.triangulateShape(
      cap.map(([x, z]) => new T.Vector2(x, z)),
      [],
    )
    for (const [a, b, c] of tris) {
      const q = (i: number, y: number): V3 => [cap[i][0], y, cap[i][1]]
      const up =
        (cap[b][0] - cap[a][0]) * (cap[c][1] - cap[a][1]) -
          (cap[c][0] - cap[a][0]) * (cap[b][1] - cap[a][1]) <
        0
      f.tri(q(a, y1), up ? q(b, y1) : q(c, y1), up ? q(c, y1) : q(b, y1), top, o.finish)
      f.tri(q(a, y0), up ? q(c, y0) : q(b, y0), up ? q(b, y0) : q(c, y0), low, o.finish)
    }
    f.into(this.c)
  }
  // Same plate standing up: outline in z and y, thickness along x.
  fin(
    outline: P2[],
    x: number,
    thick: number,
    color: number | [number, number, number],
    o: { chamfer?: number; finish?: Finish } = {},
  ) {
    this.c.at(x, 0, 0, 0, 0, Math.PI / 2, () =>
      // Local x becomes world y, local y becomes world -x.
      this.plate(
        outline.map(([z, y]): P2 => [y, z]),
        -thick / 2,
        thick / 2,
        color,
        o,
      ),
    )
  }
  // Turned body around y. List the profile from the top down to face outward. Strips start at the first point.
  lathe(
    profile: P2[],
    seg: number,
    color: number | ((strip: number, seg: number) => number),
    o: { finish?: Finish; from?: number; to?: number; bump?: (strip: number, seg: number) => number } = {},
  ) {
    const f = new Facets(),
      a0 = o.from ?? 0,
      a1 = o.to ?? Math.PI * 2
    const q = (i: number, k: number, lift: number): V3 => {
      const a = a0 + ((a1 - a0) * k) / seg
      return [Math.sin(a) * profile[i][0], profile[i][1] + lift, Math.cos(a) * profile[i][0]]
    }
    for (let i = 0; i < profile.length - 1; i++)
      for (let k = 0; k < seg; k++) {
        const h = o.bump?.(i, k) ?? 0
        f.quad(
          q(i, k, h),
          q(i + 1, k, h),
          q(i + 1, k + 1, h),
          q(i, k + 1, h),
          typeof color === 'number' ? color : color(i, k),
          o.finish,
        )
      }
    f.into(this.c)
  }
  // Engine bell facing +z with a glowing throat. Registers the nozzle for the flame.
  nozzle(
    x: number,
    y: number,
    z: number,
    r: number,
    l: number,
    o: { ring?: number; flare?: number; petals?: boolean } = {},
  ) {
    const seg = this.lite ? 8 : Math.max(12, Math.min(20, Math.round(r * 14))),
      k = o.flare ?? 1.12
    this.c.at(x, y, z, Math.PI / 2, 0, 0, () => {
      this.lathe(
        [
          [r * 0.8, -l],
          [r, -l * 0.6],
          [r, -l * 0.35],
          [r * k, 0],
          [r * k * 0.9, 0.01],
          [r * 0.78, -l * 0.25],
        ].reverse() as P2[],
        seg,
        (i) => (i === 0 ? soot : i === 1 ? steel : i === 2 ? iron : i === 3 ? (o.ring ?? iron) : iron),
        { finish: bare },
      )
      this.lathe(
        [
          [0, -l * 0.27],
          [r * 0.5, -l * 0.25],
        ],
        seg,
        0xffffff,
        { finish: lit(2.2) },
      )
      this.lathe(
        [
          [r * 0.5, -l * 0.25],
          [r * 0.79, -l * 0.25],
        ],
        seg,
        G,
        { finish: lit(3.2) },
      )
      if (o.petals && !this.lite)
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * 6.283
          this.c.mesh(
            chip,
            iron,
            Math.sin(a) * r * k,
            -l * 0.18,
            Math.cos(a) * r * k,
            r * 0.34,
            l * 0.42,
            r * 0.1,
            { ...bare, rot: [0.12, a, 0] },
          )
        }
    })
    this.engines.push({ at: [x, y, z], r: r * 0.72, part: this.now.part })
  }
  // Machinery scattered over a rectangle. `up` is the axis it grows along.
  greeble(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    n: number,
    size: number,
    rot: V3 = [0, 0, 0],
    colors = [iron, dark, steel, iron],
  ) {
    if (this.lite) return
    this.c.at(x, y, z, ...rot, () => {
      for (let i = 0; i < n; i++) {
        const r = this.rand,
          long = r() < 0.3,
          a = size * (0.35 + r() * 0.9),
          b = size * (0.3 + r() * 0.6) * (long ? 2.6 : 1),
          h = size * (0.12 + r() * 0.42)
        const px = (r() - 0.5) * Math.max(0, w - a),
          pz = (r() - 0.5) * Math.max(0, d - b)
        this.c.mesh(chip, colors[Math.floor(r() * colors.length)], px, h / 2, pz, a, h, b, bare)
      }
    })
  }
  // Raised armor plates in hull paint, flat against a surface.
  relief(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    n: number,
    size: number,
    rot: V3 = [0, 0, 0],
    colors = [base(0.88), base(1), base(1.08), base(0.78), S],
  ) {
    if (this.lite) return
    this.c.at(x, y, z, ...rot, () => {
      for (let i = 0; i < n; i++) {
        const r = this.rand,
          a = size * (0.5 + r() * 0.9),
          b = size * (0.9 + r() * 2)
        this.c.mesh(
          chip,
          colors[Math.floor(r() * r() * colors.length)],
          (r() - 0.5) * Math.max(0, w - a),
          size * 0.02,
          (r() - 0.5) * Math.max(0, d - b),
          a,
          size * (0.06 + r() * 0.07),
          b,
          paintwork,
        )
      }
    })
  }
  // Row of small lit windows.
  windows(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    n: number,
    w: number,
    h: number,
    d: number,
    color = 0xffe2a8,
    skip = 0.25,
  ) {
    if (this.lite) return
    for (let i = 0; i < n; i++)
      if (this.rand() > skip) this.c.mesh(chip, color, x + dx * i, y + dy * i, z + dz * i, w, h, d, lit(1.7))
  }
  gun(x: number, y: number, z: number, l: number, r: number, color = iron) {
    // z is the back of the gun, the muzzle points to -z.
    this.rod(color, x, y, z - l * 0.2, r * 1.5, l * 0.4)
    this.rod(steel, x, y, z - l * 0.65, r * 0.62, l * 0.7)
    this.fine(() => {
      this.rod(dark, x, y, z - l * 0.93, r, l * 0.1)
      this.rod(iron, x, y, z - l * 0.5, r * 0.95, l * 0.05)
      this.chip(iron, x, y + r * 1.4, z - l * 0.2, r, r * 0.9, l * 0.3)
    })
    this.guns.push([x, y, z - l])
  }
  // Ball turret with two barrels: yaw bone, then a pitch bone on top.
  turret(i: number, x: number, y: number, z: number, r: number, up: 1 | -1) {
    this.tube(iron, x, y, z, r * 2.3, r * 0.35, r * 2.3, { ...bare, sides: 14 })
    this.on('yaw' + i, [x, y, z], -1, () => {
      this.ball(B, x, y + up * r * 0.35, z, r * 1.9, r * 1.5, r * 1.9)
      this.box(dark, x, y + up * r * 0.5, z - r * 0.5, r * 1.1, r * 0.8, r * 1.2, bare)
    })
    this.on('pitch' + i, [x, y + up * r * 0.5, z], -1, () => {
      for (const s of [-1, 1]) {
        this.rod(steel, x + s * r * 0.38, y + up * r * 0.5, z - r * 1.7, r * 0.11, r * 2.4)
        this.fine(() => this.rod(dark, x + s * r * 0.38, y + up * r * 0.5, z - r * 1.1, r * 0.2, r * 1))
        this.fine(() => this.rod(dark, x + s * r * 0.38, y + up * r * 0.5, z - r * 2.8, r * 0.17, r * 0.3))
      }
      this.fine(() =>
        this.ball(0xff5a3a, x, y + up * r * 0.72, z - r * 1.1, r * 0.3, r * 0.3, r * 0.3, lit(2)),
      )
    })
    this.turretAt[i] = [x, y + up * r * 0.5, z - r * 3]
  }
  // Landing leg with a foot, tucked into the hull until the ship lands.
  leg(i: number, x: number, y: number, z: number, h: number, size: number) {
    if (this.lite) return
    this.on('gear' + i, [x, y, z], -1, () => {
      this.bar(steel, [x, y + h * 0.3, z], [x, y - h, z], size * 0.22)
      this.bar(iron, [x, y, z + size * 0.9], [x, y - h * 0.7, z], size * 0.13)
      this.box(dark, x, y - h, z, size * 1.5, size * 0.3, size * 2, bare)
      this.box(iron, x, y - h + size * 0.28, z, size * 0.8, size * 0.3, size * 1.1, bare)
    })
  }
}
const norm = (x: number, z: number): P2 => {
  const l = Math.hypot(x, z) || 1
  return [x / l, z / l]
}
// Shorthand for a half section: pairs of x and y.
export const sec = (z: number, ...v: number[]): Section => ({
  z,
  p: Array.from({ length: v.length / 2 }, (_, i): P2 => [v[i * 2], v[i * 2 + 1]]),
})
