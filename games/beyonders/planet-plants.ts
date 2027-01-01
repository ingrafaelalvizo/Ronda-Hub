// Models of trees, rocks and undergrowth. Each has a close and a far version in one vertex format.
import * as T from 'three'
import { rng } from '../common/net'
import type { FloraId } from './ground'

type V = [number, number, number]
// u and v of a card corner per atlas cell. Opaque parts carry a negative u.
const cells = { leaf: [0, 0.5], needle: [0.5, 0.5], frond: [0, 0], ivy: [0.5, 0] } as const
const col = new T.Color(),
  A = new T.Vector3(),
  B = new T.Vector3(),
  C = new T.Vector3()
class Sprout {
  p: number[] = []
  n: number[] = []
  c: number[] = []
  l: number[] = [] // u, v, sway, glow
  i: number[] = []
  constructor(readonly r: () => number) {}
  private put(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    c: T.Color,
    k: number,
    u: number,
    v: number,
    sway: number,
    glow: number,
  ) {
    this.p.push(x, y, z)
    this.n.push(nx, ny, nz)
    this.c.push(c.r * k, c.g * k, c.b * k)
    this.l.push(u, v, sway, glow)
    return this.p.length / 3 - 1
  }
  // Bent tapered pipe through points.
  pipe(
    color: number,
    pts: V[],
    radii: number[],
    o: { sides?: number; sway?: number; glow?: number; lumps?: number; seg?: number } = {},
  ) {
    const sides = o.sides ?? 7,
      curve = new T.CatmullRomCurve3(pts.map((q) => new T.Vector3(...q))),
      steps = o.seg ?? (pts.length - 1) * 2,
      c = col.setHex(color).clone(),
      from = this.p.length / 3,
      up = new T.Vector3(0.01, 0.02, 1)
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        at = curve.getPoint(t),
        d = curve.getTangent(t),
        f = t * (radii.length - 1),
        k = Math.min(radii.length - 2, Math.floor(f)),
        rad = radii[k] + (radii[k + 1] - radii[k]) * (f - k),
        x = A.crossVectors(up, d).normalize().clone(),
        y = B.crossVectors(d, x).clone()
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * 6.28319,
          m = 1 + (o.lumps ?? 0) * Math.sin(a * 3 + j) * 0.5,
          nx = x.x * Math.cos(a) + y.x * Math.sin(a),
          ny = x.y * Math.cos(a) + y.y * Math.sin(a),
          nz = x.z * Math.cos(a) + y.z * Math.sin(a)
        this.put(
          at.x + nx * rad * m,
          at.y + ny * rad * m,
          at.z + nz * rad * m,
          nx,
          ny,
          nz,
          c,
          0.72 + 0.28 * Math.min(1, t * 3 + 0.2),
          -1,
          0,
          (o.sway ?? 0) * t * t,
          o.glow ?? 0,
        )
      }
    }
    for (let j = 0; j < steps; j++)
      for (let i = 0; i < sides; i++) {
        const a = from + j * (sides + 1) + i,
          b = a + sides + 1
        this.i.push(a, a + 1, b, a + 1, b + 1, b)
      }
    return this
  }
  // Lumpy stone or blob. `flat` splits the faces for a broken look.
  rock(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    o: { detail?: number; rough?: number; flat?: boolean; glow?: number; sway?: number; shade?: number } = {},
  ) {
    const g = new T.IcosahedronGeometry(1, o.detail ?? 1),
      pos = g.getAttribute('position'),
      c = col.setHex(color).clone(),
      amp = o.rough ?? 0.25,
      k = this.r() * 50,
      pt = (i: number, v: T.Vector3) => {
        v.fromBufferAttribute(pos, i)
        const m =
          1 + amp * (Math.sin(v.x * 3.1 + k) * Math.cos(v.y * 2.7 + k * 2) + Math.sin(v.z * 4.3 - k) * 0.6)
        return v.set(v.x * m * w, v.y * m * h, v.z * m * d)
      }
    for (let i = 0; i < pos.count; i += 3) {
      pt(i, A)
      pt(i + 1, B)
      pt(i + 2, C)
      const f = new T.Vector3().crossVectors(B.clone().sub(A), C.clone().sub(A)).normalize(),
        at = [A, B, C].map((v) => {
          const n =
            o.flat === false ? new T.Vector3(v.x / (w * w), v.y / (h * h), v.z / (d * d)).normalize() : f
          const low = (v.y / h) * 0.5 + 0.5
          return this.put(
            x + v.x,
            y + v.y,
            z + v.z,
            n.x,
            n.y,
            n.z,
            c,
            (o.shade ?? 0.72) + (1 - (o.shade ?? 0.72)) * low + (o.flat === false ? 0 : f.x * 0.08),
            -1,
            0,
            o.sway ?? 0,
            o.glow ?? 0,
          )
        })
      this.i.push(...at)
    }
    g.dispose()
    return this
  }
  // Textured card. Normals point away from `heart`, so a crown shades like one soft volume.
  card(
    color: number,
    at: V,
    rx: number,
    ry: number,
    rz: number,
    w: number,
    h: number,
    cell: keyof typeof cells,
    o: { heart?: V; sway?: number; glow?: number; shade?: number; base?: boolean; bend?: number } = {},
  ) {
    const m = new T.Matrix4().compose(
        new T.Vector3(...at),
        new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')),
        new T.Vector3(1, 1, 1),
      ),
      c = col.setHex(color).clone(),
      [u, v] = cells[cell],
      n = C.set(0, 0, 1).transformDirection(m).clone(),
      seg = o.bend ? 3 : 1,
      from = this.p.length / 3
    // With `base` the card grows from its anchor along x (fronds) or y (needles).
    for (let j = 0; j <= seg; j++)
      for (const s of [0, 1]) {
        const t = j / seg,
          along = cell === 'frond'
        const lx = along ? (o.base ? t : t - 0.5) * w : (s - 0.5) * w,
          ly = along ? (s - 0.5) * h : (o.base ? t : t - 0.5) * h,
          q = A.set(lx, ly, -(o.bend ?? 0) * t * t).applyMatrix4(m)
        const d = o.heart
          ? B.set(q.x - o.heart[0], (q.y - o.heart[1]) * 1.2 + 0.3, q.z - o.heart[2]).normalize()
          : B.copy(n)
              .multiplyScalar(n.y < 0 ? -1 : 1)
              .add(new T.Vector3(0, 0.6, 0))
              .normalize()
        const uu = along ? t : s,
          vv = along ? s : t
        this.put(
          q.x,
          q.y,
          q.z,
          d.x,
          d.y,
          d.z,
          c,
          o.shade ?? 1,
          u + 0.004 + uu * 0.492,
          v + 0.004 + vv * 0.492,
          (o.sway ?? 0.3) * (o.base ? 0.3 + t * 0.7 : 1),
          o.glow ?? 0,
        )
      }
    for (let j = 0; j < seg; j++)
      this.i.push(
        from + j * 2,
        from + j * 2 + 1,
        from + j * 2 + 3,
        from + j * 2,
        from + j * 2 + 3,
        from + j * 2 + 2,
      )
    return this
  }
  // A cloud of leaf cards around a point.
  puff(
    colors: number[],
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    n: number,
    size: number,
    o: { heart?: V; sway?: number; cell?: keyof typeof cells } = {},
  ) {
    const r = this.r
    for (let i = 0; i < n; i++) {
      const v = 1 - ((i + 0.5) / n) * 1.72,
        a = i * 2.39996 + r() * 0.5,
        q = Math.sqrt(Math.max(0, 1 - v * v)),
        px = x + Math.cos(a) * q * w * (0.82 + r() * 0.2),
        py = y + v * h * (0.82 + r() * 0.2),
        pz = z + Math.sin(a) * q * w * (0.82 + r() * 0.2)
      this.card(
        colors[Math.floor(r() * colors.length)],
        [px, py, pz],
        -v * 0.9 + (r() - 0.5) * 0.9,
        Math.PI / 2 - a + (r() - 0.5) * 1.1,
        r() * 6.28,
        size * (0.8 + r() * 0.5),
        size * (0.8 + r() * 0.5),
        o.cell ?? 'leaf',
        {
          heart: o.heart ?? [x, y - h * 0.3, z],
          sway: o.sway ?? 0.35,
          shade: 0.58 + 0.42 * Math.min(1, Math.max(0, v * 0.5 + 0.6)),
        },
      )
    }
    return this
  }
  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3))
    g.setAttribute('leaf', new T.Float32BufferAttribute(this.l, 4))
    g.setIndex(this.i)
    return g
  }
}
type Model = { near: number; far: number; shadow?: boolean; draw: (s: Sprout, close: boolean) => void }
const green = [0x5f8a34, 0x6f9a3c, 0x4f7a2e, 0x82a848]
export const models: Record<FloraId, Model> = {
  oak: {
    near: 70,
    far: 1100,
    shadow: true,
    draw(s, close) {
      const h: V = [0, 4.6, 0]
      s.pipe(
        0x6a5642,
        [
          [0, -0.6, 0],
          [0.1, 1.2, 0.05],
          [-0.05, 2.8, 0],
          [0.1, 4.6, 0],
        ],
        [0.62, 0.42, 0.34, 0.16],
        { sides: close ? 8 : 4, seg: close ? 6 : 2, lumps: 0.14 },
      )
      const puffs: [number, number, number, number][] = [
        [0.2, 6.3, 0, 2.4],
        [2.6, 5, 0.7, 2],
        [-2.3, 5.4, 1.3, 2],
        [0.4, 4.8, -2.7, 2],
        [-1.6, 4.5, -1.8, 1.6],
        [1, 4.5, 2.7, 1.7],
      ]
      for (const [x, y, z, w] of close ? puffs : puffs.slice(0, 5)) {
        if (close)
          s.pipe(
            0x6a5642,
            [
              [0, 2.3, 0],
              [x * 0.5, 3.4, z * 0.5],
              [x, y, z],
            ],
            [0.2, 0.12, 0.05],
            { sides: 5 },
          )
        s.rock(0x4a6e2a, x, y - 0.1, z, w * 0.6, w * 0.44, w * 0.6, {
          detail: close ? 1 : 0,
          flat: false,
          sway: 0.2,
          shade: 0.66,
        })
        s.puff(green, x, y, z, w, w * 0.78, close ? 20 : 6, close ? 1.75 : 3, { heart: h })
      }
    },
  },
  poplar: {
    near: 85,
    far: 1100,
    shadow: true,
    draw(s, close) {
      s.pipe(
        0x8a7a62,
        [
          [0, -0.5, 0],
          [0, 3, 0],
          [0.1, 8, 0],
        ],
        [0.3, 0.2, 0.06],
        { sides: close ? 7 : 4, seg: close ? 4 : 2 },
      )
      for (let i = 0; i < 4; i++) {
        const y = 3 + i * 1.9,
          w = [1.15, 1.3, 1.1, 0.7][i]
        s.rock(0x3f6224, 0, y, 0, w * 0.7, 1.15, w * 0.7, {
          detail: close ? 1 : 0,
          flat: false,
          sway: 0.25,
          shade: 0.55,
        })
        s.puff([0x7f9f3a, 0x92ad44, 0x6b8c32], 0, y, 0, w, 1.4, close ? 15 : 5, close ? 1.25 : 2.1, {
          heart: [0, y - 0.6, 0],
          sway: 0.5,
        })
      }
    },
  },
  bush: {
    near: 60,
    far: 330,
    draw(s, close) {
      s.rock(0x3c5a24, 0, 0.35, 0, 0.7, 0.55, 0.7, {
        detail: close ? 1 : 0,
        flat: false,
        sway: 0.1,
        shade: 0.45,
      })
      s.puff(green, 0, 0.45, 0, 0.9, 0.7, close ? 22 : 7, close ? 0.8 : 1.3, {
        heart: [0, -0.2, 0],
        sway: 0.15,
      })
    },
  },
  boulder: {
    near: 70,
    far: 700,
    shadow: true,
    draw(s, close) {
      s.rock(0x8f8878, 0, 0.35, 0, 1.15, 0.95, 1, { detail: close ? 2 : 1, rough: 0.2 })
      if (close)
        s.rock(0x7f7868, 1.1, 0.05, 0.5, 0.5, 0.4, 0.45, { detail: 1 }).rock(
          0x8a8272,
          -0.9,
          0,
          -0.8,
          0.4,
          0.32,
          0.36,
          { detail: 1 },
        )
    },
  },
  cactus: {
    near: 70,
    far: 600,
    shadow: true,
    draw(s, close) {
      const o = { sides: close ? 10 : 5, lumps: close ? 0.16 : 0, seg: close ? 7 : 3 }
      s.pipe(
        0x6f8f55,
        [
          [0, -0.4, 0],
          [0, 2, 0],
          [0.05, 4.2, 0],
          [0.05, 4.45, 0],
        ],
        [0.34, 0.38, 0.3, 0.03],
        o,
      )
      s.pipe(
        0x6a8a52,
        [
          [0.2, 1.7, 0],
          [1, 1.9, 0],
          [1.15, 3, 0],
          [1.15, 3.2, 0],
        ],
        [0.22, 0.24, 0.2, 0.02],
        o,
      )
      s.pipe(
        0x769659,
        [
          [-0.2, 2.3, 0],
          [-0.85, 2.5, 0.2],
          [-0.95, 3.5, 0.2],
          [-0.95, 3.7, 0.2],
        ],
        [0.18, 0.2, 0.17, 0.02],
        o,
      )
      if (close)
        for (let i = 0; i < 5; i++)
          s.rock(0xe8607a, 0.05 + Math.cos(i * 1.26) * 0.15, 4.4, Math.sin(i * 1.26) * 0.15, 0.1, 0.13, 0.1, {
            detail: 0,
          })
    },
  },
  deadtree: {
    near: 70,
    far: 600,
    shadow: true,
    draw(s, close) {
      s.pipe(
        0xa08a70,
        [
          [0, -0.5, 0],
          [0.25, 1.4, 0.1],
          [-0.1, 2.8, 0],
          [0.5, 4.6, 0.3],
        ],
        [0.36, 0.24, 0.17, 0.03],
        { sides: close ? 7 : 4, lumps: 0.15 },
      )
      for (let i = 0; i < (close ? 7 : 4); i++) {
        const a = i * 2.2,
          y = 1.5 + i * 0.45
        s.pipe(
          0x9a846a,
          [
            [0.05, y, 0],
            [Math.cos(a) * 0.9, y + 0.7, Math.sin(a) * 0.9],
            [Math.cos(a + 0.4) * 1.7, y + 0.9 + (i % 3) * 0.5, Math.sin(a + 0.4) * 1.7],
          ],
          [0.11, 0.07, 0.015],
          { sides: close ? 5 : 3, seg: close ? 4 : 2 },
        )
      }
    },
  },
  spire: {
    near: 120,
    far: 1200,
    shadow: true,
    draw(s, close) {
      const d = close ? 2 : 1
      s.rock(0xb9774a, 0, 1.6, 0, 2, 2.6, 1.9, { detail: d })
        .rock(0xa8663c, 0.2, 4.6, 0, 1.3, 2.6, 1.25, { detail: d })
        .rock(0xc5855a, 0.1, 7.4, 0.1, 1.5, 1.5, 1.4, { detail: d, rough: 0.18 })
      if (close) s.rock(0xb07045, 2.2, 0.2, 0.9, 0.8, 0.7, 0.8).rock(0xb9774a, -1.9, 0.1, -1, 0.9, 0.6, 0.7)
    },
  },
  scrub: {
    near: 50,
    far: 260,
    draw(s, close) {
      for (let i = 0; i < (close ? 9 : 4); i++) {
        const a = i * 2.4
        s.card(
          [0xa39a5a, 0x8f8a4c, 0xb5a565][i % 3],
          [Math.cos(a) * 0.15, 0.1, Math.sin(a) * 0.15],
          0.35,
          a,
          (i % 2 ? 1 : -1) * 0.2,
          close ? 0.9 : 1.4,
          0.95,
          'needle',
          { base: true, sway: 0.15 },
        )
      }
    },
  },
  giant: {
    near: 95,
    far: 1000,
    shadow: true,
    draw(s, close) {
      const h: V = [0, 44, 0]
      s.pipe(
        0x6b5038,
        [
          [0, -2, 0],
          [0.4, 6, 0],
          [0, 24, 0.5],
          [-0.6, 48, 0],
        ],
        [3.3, 2.5, 2, 0.9],
        { sides: close ? 16 : 7, seg: close ? 9 : 4, lumps: 0.16 },
      )
      for (let i = 0; i < (close ? 7 : 4); i++) {
        const a = i * 0.9 + 0.2,
          c = Math.cos(a),
          z = Math.sin(a)
        s.pipe(
          0x5f4631,
          [
            [c * 1.9, 5.5, z * 1.9],
            [c * 3.2, 1.9, z * 3.2],
            [c * 5.4, 0.2, z * 5.4],
            [c * 7.4, -1, z * 7.4],
          ],
          [0.9, 0.95, 0.6, 0.2],
          { sides: close ? 7 : 4, seg: close ? 6 : 3 },
        )
      }
      const crown: [number, number, number, number][] = [
        [0, 53, 0, 10],
        [9, 44, 3, 8],
        [-8, 46, 5, 8],
        [1, 42, -9.5, 8],
        [-5, 37, -6, 6],
        [6, 36, 8, 6],
      ]
      for (const [x, y, z, w] of crown) {
        s.pipe(
          0x6b5038,
          [
            [0, y - 13, 0],
            [x * 0.5, y - 6, z * 0.5],
            [x, y - 1, z],
          ],
          [0.8, 0.5, 0.2],
          { sides: close ? 6 : 3, seg: close ? 4 : 2 },
        )
        s.puff(
          [0x3f6f34, 0x4f7f3a, 0x35602f, 0x638f42],
          x,
          y,
          z,
          w,
          w * 0.5,
          close ? 34 : 13,
          close ? 6.4 : 9.4,
          { heart: h, sway: 0.3 },
        )
      }
      if (close) {
        // Shelf fungus and hanging vines with lights.
        for (let i = 0; i < 9; i++) {
          const a = i * 1.7,
            y = 2.5 + i * 1.5
          s.rock(i % 3 ? 0xc98f4a : 0x58e0b0, Math.cos(a) * 2.6, y, Math.sin(a) * 2.6, 0.8, 0.14, 0.8, {
            detail: 1,
            flat: false,
            glow: i % 3 ? 0 : 1.1,
          })
        }
        for (let i = 0; i < 9; i++) {
          const a = i * 0.72,
            q = 5 + (i % 3) * 2.4,
            x = Math.cos(a) * q,
            z = Math.sin(a) * q,
            y = 13 + (i % 4) * 5
          s.pipe(
            0x4f6b3a,
            [
              [x, 38, z],
              [x + 0.3, 27, z],
              [x, y, z + 0.2],
            ],
            [0.07, 0.06, 0.03],
            { sides: 3, sway: 0.5, seg: 3 },
          )
          s.rock(i % 2 ? 0x8dffd0 : 0xffd98a, x, y - 0.3, z + 0.2, 0.26, 0.38, 0.26, {
            detail: 1,
            flat: false,
            sway: 0.5,
            glow: 2.4,
          })
        }
        for (let i = 0; i < 10; i++)
          s.card(
            0x4f7a38,
            [Math.cos(i * 1.3) * 2.55, 3 + i * 1.5, Math.sin(i * 1.3) * 2.55],
            0,
            Math.PI / 2 - i * 1.3,
            0,
            2.6,
            2.6,
            'ivy',
            { heart: [0, 3 + i * 1.5, 0], sway: 0.05 },
          )
      }
    },
  },
  crown: {
    near: 170,
    far: 1000,
    shadow: true,
    draw(s, close) {
      const at: V[] = [
        [0, 2, 0],
        [8, -1, 3],
        [-6, -1.5, 7],
        [-3, -2, -8],
      ]
      for (const [x, y, z] of at) {
        s.rock(0x3f6f3a, x, y, z, 4.6, 1.5, 4.6, {
          detail: close ? 1 : 0,
          flat: false,
          sway: 0.05,
          shade: 0.72,
        })
        s.puff([0x4f8a45, 0x639a4c, 0x417a44, 0x7fae58], x, y, z, 9, 4.6, close ? 34 : 9, close ? 5.4 : 9.5, {
          heart: [0, -7, 0],
          sway: 0.15,
        })
      }
    },
  },
  mid: {
    near: 55,
    far: 420,
    shadow: true,
    draw(s, close) {
      s.pipe(
        0x5f4c38,
        [
          [0, -0.5, 0],
          [0.4, 3, 0.2],
          [0.1, 6, 0],
          [0.5, 9, 0.2],
        ],
        [0.36, 0.24, 0.17, 0.05],
        { sides: close ? 7 : 4, seg: close ? 6 : 3, lumps: 0.12 },
      )
      const at: [number, number, number, number][] = [
        [0.5, 9, 0.2, 2],
        [1.7, 6.9, 0.6, 1.6],
        [-1.3, 7.4, -0.8, 1.6],
        [-0.4, 5.6, 1.5, 1.3],
      ]
      for (const [x, y, z, w] of at) {
        if (close)
          s.pipe(
            0x5f4c38,
            [
              [0.1, y - 1.6, 0],
              [x * 0.6, y - 0.6, z * 0.6],
              [x, y, z],
            ],
            [0.11, 0.07, 0.03],
            { sides: 4 },
          )
        s.puff([0x5a8a3c, 0x4a7a35, 0x6f9a48], x, y, z, w, w * 0.45, close ? 14 : 5, close ? 1.7 : 2.8, {
          heart: [0, 6, 0],
          sway: 0.45,
        })
      }
    },
  },
  fern: {
    near: 45,
    far: 190,
    draw(s, close) {
      const n = close ? 9 : 5
      for (let i = 0; i < n; i++)
        s.card(
          [0x4f8a38, 0x5f9a42, 0x467a33][i % 3],
          [0, 0.1, 0],
          -Math.PI / 2,
          (i / n) * 6.28,
          0.75,
          1.5,
          0.8,
          'frond',
          { base: true, bend: 0.75, sway: 0.25, heart: [0, -1, 0] },
        )
    },
  },
  log: {
    near: 60,
    far: 260,
    shadow: true,
    draw(s, close) {
      s.pipe(
        0x5b4430,
        [
          [-3.2, 0.3, 0.2],
          [0, 0.42, 0],
          [3, 0.3, -0.2],
        ],
        [0.5, 0.46, 0.34],
        { sides: close ? 9 : 5, lumps: 0.15 },
      )
      if (!close) return
      for (let i = 0; i < 6; i++)
        s.card(0x5d8a3c, [-2.4 + i, 0.82, 0], -Math.PI / 2, i, 0, 1.1, 1, 'ivy', { sway: 0.02 })
      for (let i = 0; i < 5; i++)
        s.rock(0xd9a45a, -1.8 + i * 0.8, 0.5, 0.45, 0.18, 0.06, 0.18, { detail: 1, flat: false })
    },
  },
  shroom: {
    near: 55,
    far: 240,
    draw(s, close) {
      for (let i = 0; i < (close ? 5 : 3); i++) {
        const a = i * 2.3,
          d = i * 0.24,
          h = 0.8 - i * 0.12,
          x = Math.cos(a) * d,
          z = Math.sin(a) * d
        s.pipe(
          0xd6e6cf,
          [
            [x, -0.1, z],
            [x + 0.05, h * 0.6, z],
            [x, h, z],
          ],
          [0.07, 0.05, 0.045],
          { sides: close ? 6 : 3, seg: 2, glow: 0.15 },
        )
        s.rock([0x54ffc2, 0x7fb6ff, 0xb18cff][i % 3], x, h, z, 0.3 - i * 0.03, 0.14, 0.3 - i * 0.03, {
          detail: close ? 2 : 0,
          rough: 0.05,
          flat: false,
          glow: 1.5,
        })
      }
    },
  },
  palm: {
    near: 90,
    far: 900,
    shadow: true,
    draw(s, close) {
      s.pipe(
        0x9a8160,
        [
          [0, -0.6, 0],
          [0.5, 2.4, 0],
          [1.3, 5, 0],
          [2, 7.2, 0],
        ],
        [0.34, 0.24, 0.19, 0.17],
        { sides: close ? 8 : 4, seg: close ? 8 : 3, lumps: 0.08 },
      )
      const n = close ? 13 : 7
      for (let i = 0; i < n; i++)
        s.card(
          [0x6f9a3e, 0x82a848, 0x5d8a38][i % 3],
          [2, 7.2, 0],
          -Math.PI / 2,
          (i / n) * 6.28,
          i % 2 ? 0.55 : 0.15,
          3.9,
          1.5,
          'frond',
          { base: true, bend: 1.5 + (i % 3) * 0.5, sway: 0.5, heart: [2, 5.4, 0] },
        )
      for (let i = 0; i < 4; i++)
        s.rock(0x7a5638, 2 + Math.cos(i * 1.6) * 0.24, 6.95, Math.sin(i * 1.6) * 0.24, 0.15, 0.17, 0.15, {
          detail: close ? 1 : 0,
          flat: false,
        })
    },
  },
  stack: {
    near: 220,
    far: 2000,
    shadow: true,
    draw(s, close) {
      const d = close ? 2 : 1
      s.rock(0x6e7675, 0, 3, 0, 4.8, 8, 4.4, { detail: d })
        .rock(0x7d8684, 0.8, 11, 0.4, 3.4, 5.5, 3.2, { detail: d })
        .rock(0x5f7f48, 0.8, 15.6, 0.4, 2.9, 1.3, 2.7, { detail: d, flat: false })
      if (close)
        s.rock(0x666e6d, 5, 0, 2, 2, 3.4, 2, { detail: 2 }).puff(green, 0.8, 16.4, 0.4, 2.3, 0.8, 16, 1.8)
    },
  },
  reed: {
    near: 50,
    far: 200,
    draw(s, close) {
      for (let i = 0; i < (close ? 14 : 5); i++) {
        const a = i * 2.4,
          d = 0.1 + (i % 5) * 0.12,
          x = Math.cos(a) * d,
          z = Math.sin(a) * d,
          h = 1.3 + (i % 4) * 0.25
        s.pipe(
          i % 3 ? 0x8ba04c : 0xa8a85a,
          [
            [x, -0.4, z],
            [x + 0.05, h * 0.6, z],
            [x + Math.cos(a) * 0.22, h, z + Math.sin(a) * 0.22],
          ],
          [0.03, 0.022, 0.006],
          { sides: 3, seg: 2, sway: 0.35 },
        )
        if (i % 3 === 0)
          s.rock(0x6a4a2c, x + Math.cos(a) * 0.2, h, z + Math.sin(a) * 0.2, 0.045, 0.16, 0.045, {
            detail: 0,
            sway: 0.35,
          })
      }
    },
  },
  basalt: {
    near: 90,
    far: 800,
    shadow: true,
    draw(s, close) {
      for (let i = 0; i < (close ? 9 : 5); i++) {
        const a = i * 2.4,
          d = 0.45 * Math.sqrt(i) * 1.15,
          h = 4.4 - d * 1.5 + (i % 3) * 0.5
        s.pipe(
          i % 2 ? 0x37333a : 0x2b282e,
          [
            [Math.cos(a) * d, -0.6, Math.sin(a) * d],
            [Math.cos(a) * d, h, Math.sin(a) * d],
          ],
          [0.52, 0.5],
          { sides: 6, seg: 1 },
        )
        s.pipe(
          0x4a454c,
          [
            [Math.cos(a) * d, h - 0.01, Math.sin(a) * d],
            [Math.cos(a) * d, h + 0.02, Math.sin(a) * d],
          ],
          [0.5, 0.01],
          { sides: 6, seg: 1 },
        )
      }
    },
  },
  shard: {
    near: 70,
    far: 420,
    shadow: true,
    draw(s, close) {
      for (let i = 0; i < (close ? 5 : 3); i++) {
        const a = i * 2.1,
          d = i * 0.28,
          x = Math.cos(a) * d,
          z = Math.sin(a) * d,
          h = 2.8 - i * 0.45
        s.pipe(
          0x29262f,
          [
            [x, -0.4, z],
            [x * 1.5, h * 0.6, z * 1.5],
            [x * 1.9, h, z * 1.9],
          ],
          [0.42 - i * 0.04, 0.3, 0.01],
          { sides: 4, seg: 2 },
        )
      }
    },
  },
  charred: {
    near: 70,
    far: 500,
    shadow: true,
    draw(s, close) {
      s.pipe(
        0x1f1a1a,
        [
          [0, -0.5, 0],
          [0.2, 1.8, 0],
          [-0.15, 3.6, 0.1],
          [0.3, 5.4, 0],
        ],
        [0.34, 0.22, 0.14, 0.02],
        { sides: close ? 7 : 4, lumps: 0.2 },
      )
      for (let i = 0; i < (close ? 7 : 4); i++) {
        const a = i * 2.1,
          y = 1.9 + i * 0.45
        s.pipe(
          0x262020,
          [
            [0, y, 0],
            [Math.cos(a) * 0.8, y + 0.5, Math.sin(a) * 0.8],
            [Math.cos(a) * 1.3, y + 1.2, Math.sin(a) * 1.3],
          ],
          [0.1, 0.06, 0.012],
          { sides: 4, seg: 3 },
        )
      }
      if (close)
        for (let i = 0; i < 5; i++)
          s.rock(
            0xff6a20,
            Math.cos(i * 1.3) * 0.26,
            0.4 + i * 0.5,
            Math.sin(i * 1.3) * 0.26,
            0.05,
            0.16,
            0.05,
            { detail: 0, glow: 3 },
          )
    },
  },
  pine: {
    near: 90,
    far: 1100,
    shadow: true,
    draw(s, close) {
      s.pipe(
        0x4f3f33,
        [
          [0, -0.6, 0],
          [0, 4, 0],
          [0, 9, 0],
        ],
        [0.36, 0.22, 0.04],
        { sides: close ? 7 : 4, seg: 3 },
      )
      const layers = close ? 8 : 4
      for (let i = 0; i < layers; i++) {
        const t = i / layers,
          y = 1.3 + t * 7,
          w = 2.7 * (1 - t * 0.78),
          n = close ? 8 : 5
        s.rock(0x22382f, 0, y + 0.1, 0, w * 0.5, close ? 0.5 : 0.95, w * 0.5, {
          detail: 0,
          flat: false,
          shade: 0.4,
        })
        for (let k = 0; k < n; k++)
          s.card(
            [0x3d6450, 0x35594a, 0x4a7259][(k + i) % 3],
            [0, y + 0.45, 0],
            Math.PI / 2 + 0.42,
            (k / n) * 6.28 + i,
            0,
            w * (close ? 1 : 1.5),
            w * 1.12,
            'needle',
            { base: true, heart: [0, y - 1.6, 0], sway: 0.18, shade: 0.72 + 0.28 * t },
          )
      }
    },
  },
  icespike: {
    near: 90,
    far: 800,
    shadow: true,
    draw(s, close) {
      for (let i = 0; i < (close ? 6 : 3); i++) {
        const a = i * 2.2,
          d = i * 0.35,
          x = Math.cos(a) * d,
          z = Math.sin(a) * d,
          h = 4.4 - i * 0.6
        s.pipe(
          i % 2 ? 0xa9d8f0 : 0xc8e8f8,
          [
            [x, -0.5, z],
            [x * 1.3, h * 0.5, z * 1.3],
            [x * 1.5, h, z * 1.5],
          ],
          [0.5 - i * 0.04, 0.34, 0.01],
          { sides: 6, seg: 3, glow: 0.05 },
        )
      }
    },
  },
  iceberg: {
    near: 80,
    far: 700,
    shadow: true,
    draw(s, close) {
      s.rock(0xbfe2f3, 0, 0.6, 0, 1.9, 1.7, 1.6, { detail: close ? 2 : 1, rough: 0.3 })
      if (close) s.rock(0xd5eef9, 1.7, 0.1, 0.9, 0.8, 0.7, 0.7, { detail: 1 })
    },
  },
}
export function plantGeometry(kind: FloraId, close: boolean) {
  const s = new Sprout(rng(kind.length * 977 + kind.charCodeAt(0) * 31))
  models[kind].draw(s, close)
  return s.build()
}
