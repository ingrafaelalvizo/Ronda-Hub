// Bodies with a real mouth: one profile is cut along the lip line into an upper
// body with a palate and throat, and a lower jaw that swings on its own hinge.
import * as T from 'three'
import { clamp } from '../common/net'
import { blend, curve, type Vec } from './forge'

// Skin colour from height on the ring (-1 belly, 1 back), distance from the nose (0 to 1) and ring angle.
export type Coat = (s: number, v: number, a: number) => number
export type Mouth = {
  from: number // z of the front of the lips
  to: number // z of the jaw joint
  lip: number // height of the lips at the joint, -1 to 1 on the ring
  front?: number // height at the front. -1 puts the mouth under the snout
  round?: number // how quickly an underslung lip line opens out
  wide?: number // jaw width against the head
  high?: number // arch of the palate
  low?: number // depth of the floor
  flesh?: number
  gum?: number
  teeth?: { n: number; size: Vec; lower?: number; color?: number; plate?: boolean }
  tongue?: boolean
  cheek?: number // size of the skin fold in the corners, less for thin jaws
}
type Row = { z: number; lip: number; q: number[] }
const mixed = (a: number, b: number, f: number) => a + (b - a) * f

class Sheet {
  pos: number[] = []
  tint: number[] = []
  index: number[] = []
  // True surface normals, used where two patches of skin meet.
  exact: [number, Vec][] = []
  private c = new T.Color()
  // Points in rows. `flip` turns the visible side around.
  grid(rows: [Vec, number][][], flip = false) {
    const base = this.pos.length / 3,
      n = rows[0].length
    for (const r of rows)
      for (const [p, color] of r) {
        this.pos.push(...p)
        this.c.setHex(color)
        this.tint.push(this.c.r, this.c.g, this.c.b)
      }
    for (let j = 0; j < rows.length - 1; j++)
      for (let i = 0; i < n - 1; i++) {
        const a = base + j * n + i,
          b = a + n
        if (flip) this.index.push(a, a + 1, b, a + 1, b + 1, b)
        else this.index.push(a, b, a + 1, a + 1, b, b + 1)
      }
    return base
  }
  tooth(at: Vec, size: Vec, down: boolean, yaw: number, color: number, plate = false) {
    const g = plate ? new T.BoxGeometry(1, 1, 1) : new T.ConeGeometry(0.5, 1, 6),
      m = new T.Matrix4().compose(
        new T.Vector3(...at),
        new T.Quaternion().setFromEuler(new T.Euler(down ? Math.PI : 0, down ? -yaw : yaw, 0, 'YXZ')),
        new T.Vector3(...size),
      )
    g.applyMatrix4(m)
    const base = this.pos.length / 3,
      p = g.getAttribute('position')
    this.c.setHex(color)
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i))
      this.tint.push(this.c.r, this.c.g, this.c.b)
    }
    for (const i of g.index!.array) this.index.push(base + i)
    g.dispose()
  }
  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.tint, 3))
    g.setIndex(this.index)
    g.computeVertexNormals()
    const n = g.getAttribute('normal')
    for (const [i, v] of this.exact) n.setXYZ(i, ...v)
    return g
  }
}

export class Form {
  private rings: number[][]
  // Sections run from the nose to the tail: [z, half width, top, bottom, centre y].
  constructor(sections: number[][]) {
    this.rings = sections.map((q) => (q.length < 5 ? [...q, 0] : q))
  }
  at(z: number) {
    let a = 0,
      b = 1
    for (let i = 0; i < 22; i++) {
      const m = (a + b) / 2
      if (curve(this.rings, m)[0] < z) a = m
      else b = m
    }
    return curve(this.rings, (a + b) / 2)
  }
  point(z: number, a: number, lift = 1, q = this.at(z)): Vec {
    const s = Math.cos(a)
    return [Math.sin(a) * Math.max(0, q[1]) * lift, q[4] + s * Math.max(0, s > 0 ? q[2] : q[3]) * lift, z]
  }
  // Outward direction of the skin at every angle of one ring.
  facing(z: number) {
    const h = 0.004,
      before = this.at(z - h),
      q = this.at(z),
      after = this.at(z + h)
    return (a: number): Vec => {
      const p = this.point(z, a, 1, q),
        a0 = this.point(z, a - 0.05, 1, q),
        a1 = this.point(z, a + 0.05, 1, q),
        z0 = this.point(before[0], a, 1, before),
        z1 = this.point(after[0], a, 1, after),
        n = new T.Vector3(a1[0] - a0[0], a1[1] - a0[1], 0).cross(new T.Vector3(z1[0] - z0[0], z1[1] - z0[1], z1[2] - z0[2]))
      if (n.lengthSq() < 1e-14) return [0, 0, z < 0 ? -1 : 1]
      n.normalize()
      return n.x * p[0] + n.y * (p[1] - q[4]) < 0 ? [-n.x, -n.y, -n.z] : [n.x, n.y, n.z]
    }
  }
  // A line drawn on the skin, for gills, ridges and creases.
  trace(path: [number, number][], lift = 1.005) {
    return path.map(([z, a]) => this.point(z, a, lift))
  }
  private zs(rows: number, m?: Mouth) {
    const list = Array.from({ length: rows + 1 }, (_, j) => curve(this.rings, j / rows)[0])
    if (!m) return list
    const inside = Array.from({ length: 15 }, (_, i) => mixed(m.from, m.to, (i / 14) ** 1.25))
    return [...list.filter((z) => z < m.from - 0.002 || z > m.to + 0.002), ...inside].sort((a, b) => a - b)
  }
  // The body without a mouth, or the upper half with one.
  build(paint: Coat, rows = 56, sides = 28, mouth?: Mouth) {
    const sheet = new Sheet(),
      cols = [0, 0.014, 0.045, ...Array.from({ length: sides - 5 }, (_, i) => 0.08 + (0.84 * i) / (sides - 6)), 0.955, 0.986, 1]
    const list: Row[] = []
    for (const z of this.zs(rows, mouth)) {
      const q = this.at(z)
      if (mouth && z >= mouth.from - 1e-6 && z <= mouth.to + 1e-6) list.push({ z, q, lip: lipAngle(mouth, z) })
      if (!mouth || z < mouth.from - 1e-6 || z >= mouth.to - 1e-6) list.push({ z, q, lip: Math.PI })
    }
    const lips = mouth?.flesh ?? 0x7d3a40
    sheet.grid(
      list.map(({ z, q, lip }) =>
        cols.map((f) => {
          const a = (f * 2 - 1) * lip,
            color = paint(Math.cos(a), clamp(z + 0.5, 0, 1), a)
          const rim = lip < Math.PI && (f < 0.01 || f > 0.99)
          return [this.point(z, a, 1, q), rim ? blend(color, lips, 0.6) : color] as [Vec, number]
        }),
      ),
    )
    list.forEach((r, j) => {
      const face = this.facing(r.z)
      cols.forEach((f, i) => sheet.exact.push([j * cols.length + i, face((f * 2 - 1) * r.lip)]))
    })
    if (!mouth) return sheet.build()
    const m = mouth,
      long = m.to - m.from,
      flesh = m.flesh ?? 0xb9656a,
      deep = blend(flesh, 0x1a070b, 0.86),
      wet = (t: number) => (t < 0.5 ? blend(flesh, blend(flesh, 0x3c1017, 0.55), t * 2) : blend(blend(flesh, 0x3c1017, 0.55), deep, t * 2 - 1))
    const inside = list.filter((r) => r.lip < Math.PI),
      span = Array.from({ length: 11 }, (_, i) => (i / 10) * 2 - 1)
    const arch = (r: Row) => {
      const e = this.point(r.z, r.lip, 1, r.q),
        t = (r.z - m.from) / long
      return { e, t, up: (r.q[4] + r.q[2] - e[1]) * (m.high ?? 0.5) * Math.min(1, 0.25 + t * 2) }
    }
    sheet.grid(
      inside.map((r) => {
        const { e, t, up } = arch(r)
        return span.map((x) => [[e[0] * 0.985 * x, e[1] + up * (1 - x * x) ** 0.75, r.z], wet(t * 0.8)] as [Vec, number])
      }),
      true,
    )
    // Throat: a dark funnel that ends inside the neck.
    const last = arch(inside.at(-1)!)
    const fall = (last.e[1] - (this.at(m.to)[4] - this.at(m.to)[3])) * 0.8
    sheet.grid(
      [
        [0, 1],
        [0.3, 0.74],
        [0.62, 0.34],
        [0.8, 0.01],
      ].map(([d, r], j) =>
        Array.from({ length: 15 }, (_, i) => {
          const a = (i / 14) * Math.PI * 2,
            s = Math.cos(a)
          return [
            [Math.sin(a) * last.e[0] * 0.97 * r, last.e[1] + s * r * (s > 0 ? last.up : fall), m.to + d * long * 0.8],
            j ? 0x14060a : deep,
          ] as [Vec, number]
        }),
      ),
      true,
    )
    // Cheeks: a fold of skin that closes the corners while the jaw drops.
    for (const side of [1, -1])
      for (const flip of [false, true])
        sheet.grid(
          inside
            .filter((r) => r.z > m.from + long * 0.42)
            .map((r) => {
              const { e, t } = arch(r),
                drop = Math.min((1 - t) * 0.72, (t - 0.42) * 0.9) * long * (m.cheek ?? 1)
              // Stay inside the lower jaw while the mouth is shut.
              return [0, 0.5, 1].map((k) => {
                const y = e[1] - Math.max(0, drop) * k,
                  s = (y - r.q[4]) / (y > r.q[4] ? r.q[2] : r.q[3]),
                  x = r.q[1] * Math.sqrt(Math.max(0, 1 - s * s)) * 0.93 * (m.wide ?? 0.985)
                return [[side * x, y, r.z], blend(flesh, 0x4a151c, 0.35 + k * 0.2)] as [Vec, number]
              })
            }),
          flip,
        )
    if (m.teeth) this.teeth(sheet, m, true)
    return sheet.build()
  }
  hinge(m: Mouth): Vec {
    return [0, this.point(m.to, lipAngle(m, m.to))[1], m.to]
  }
  // Lower jaw, relative to its hinge.
  jaw(paint: Coat, m: Mouth, sides = 20) {
    const sheet = new Sheet(),
      hinge = this.hinge(m),
      wide = m.wide ?? 0.985,
      flesh = m.flesh ?? 0xb9656a,
      long = m.to - m.from
    const rows: (Row & { k: number })[] = Array.from({ length: 15 }, (_, i) => {
      const z = mixed(m.from, m.to, (i / 14) ** 1.25)
      return { z, q: this.at(z), lip: lipAngle(m, z), k: 1 }
    })
    const end = rows.at(-1)!
    for (const [d, k] of [
      [0.12, 0.93],
      [0.28, 0.74],
      [0.4, 0.4],
    ])
      rows.push({ ...end, z: m.to + long * d, q: this.at(m.to + long * d), k })
    const local = (p: Vec): Vec => [p[0] * wide - hinge[0], p[1] - hinge[1], p[2] - hinge[2]],
      cols = [0, 0.018, 0.06, ...Array.from({ length: sides - 5 }, (_, i) => 0.11 + (0.78 * i) / (sides - 6)), 0.94, 0.982, 1]
    sheet.grid(
      rows.map((r) =>
        cols.map((f) => {
          const a = r.lip + f * (Math.PI * 2 - 2 * r.lip),
            p = this.point(r.z, a, 1, r.q),
            color = paint(Math.cos(a), clamp(r.z + 0.5, 0, 1), a)
          p[0] *= r.k
          p[1] = mixed(hinge[1], p[1], r.k)
          return [local(p), f < 0.01 || f > 0.99 ? blend(color, flesh, 0.6) : color] as [Vec, number]
        }),
      ),
    )
    rows.forEach((r, j) => {
      const face = this.facing(r.z)
      cols.forEach((f, i) => sheet.exact.push([j * cols.length + i, face(r.lip + f * (Math.PI * 2 - 2 * r.lip))]))
    })
    sheet.grid(
      rows.slice(0, 15).map((r) => {
        const e = this.point(r.z, r.lip, 1, r.q),
          t = (r.z - m.from) / long,
          down = (e[1] - (r.q[4] - r.q[3])) * (m.low ?? 0.45) * Math.min(1, 0.2 + t * 2)
        return Array.from({ length: 11 }, (_, i) => {
          const x = (i / 10) * 2 - 1
          return [local([e[0] * 0.985 * x, e[1] - down * (1 - x * x) ** 0.75, r.z]), blend(flesh, 0x3c1017, t * 0.75)] as [Vec, number]
        })
      }),
    )
    if (m.tongue !== false) {
      const at = (t: number) => this.point(m.from + long * t, lipAngle(m, m.from + long * t)),
        w = Math.abs(at(0.6)[0]) * 0.52
      sheet.grid(
        Array.from({ length: 9 }, (_, j) => {
          const t = 0.2 + (j / 8) * 0.8,
            e = at(t),
            r = Math.sin(Math.min(1, (j / 8) * 1.6) * Math.PI * 0.5)
          return Array.from({ length: 9 }, (_, i) => {
            const x = (i / 8) * 2 - 1,
              q = this.at(e[2]),
              deep = (e[1] - (q[4] - q[3])) * (m.low ?? 0.45) * 0.75
            return [
              local([w * x * r, e[1] - deep + Math.sqrt(1 - x * x) * r * deep * 0.72 - Math.exp(-x * x * 30) * deep * 0.1, e[2]]),
              blend(blend(flesh, 0xf09a98, 0.55), 0x5a1c24, t * 0.55),
            ] as [Vec, number]
          })
        }),
      )
    }
    if (m.teeth && m.teeth.lower !== 0) this.teeth(sheet, m, false, local)
    return sheet.build()
  }
  private teeth(sheet: Sheet, m: Mouth, top: boolean, local = (p: Vec) => p) {
    const { n, size, lower = 0.85, color = 0xfbf7ea, plate } = m.teeth!,
      path: Vec[] = []
    for (let i = -24; i <= 24; i++) {
      const t = (Math.abs(i) / 24) * 0.86,
        z = m.from + 0.004 + (m.to - m.from) * t,
        p = this.point(z, lipAngle(m, z))
      path.push([Math.sign(i) * Math.abs(p[0]) * (top ? 0.88 : 0.9), p[1] + (top ? 0.1 : 0) * size[1], z])
    }
    const len = [0]
    for (let i = 1; i < path.length; i++)
      len.push(len[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2]))
    const total = len.at(-1)!,
      count = top ? n : n - 1
    for (let k = 0; k < count; k++) {
      const d = ((k + (top ? 0.5 : 1)) / n) * total
      let i = 1
      while (i < len.length - 1 && len[i] < d) i++
      const a = path[i - 1],
        b = path[i],
        f = (d - len[i - 1]) / (len[i] - len[i - 1] || 1),
        back = Math.abs(d / total - 0.5) * 2,
        k1 = (1 - back * 0.5) * (top ? 1 : lower),
        s: Vec = [size[0] * (plate ? 1 : k1), size[1] * k1, size[2]],
        y = mixed(a[1], b[1], f) + (top ? -1 : 1) * s[1] * 0.34
      sheet.tooth(
        local([mixed(a[0], b[0], f), y, mixed(a[2], b[2], f)]),
        s,
        top,
        Math.atan2(-(b[2] - a[2]), b[0] - a[0]),
        blend(color, 0xd9c79a, back * 0.35),
        plate,
      )
    }
  }
}
function lipAngle(m: Mouth, z: number) {
  const a = Math.acos(m.front ?? m.lip),
    t = clamp((z - m.from) / (m.to - m.from), 0, 1)
  return a + (Math.acos(m.lip) - a) * t ** (m.round ?? 1)
}
