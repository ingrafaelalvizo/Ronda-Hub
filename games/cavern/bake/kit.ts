// A small sculpting kit. Shapes are signed distance functions in metres that melt into each other,
// and every model becomes one mesh with baked color, shading and surface type per vertex.
// Run `node --import tsx games/cavern/bake/run.ts` after changing a model.
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

export type V3 = [number, number, number]
type F = (x: number, y: number, z: number) => number
type Box = [number, number, number, number, number, number]
export type S = { f: F; b: Box }
// What the shader does with a surface. The order is the number stored in the mesh.
export const kinds = [
  'plain',
  'fabric',
  'knit',
  'rubber',
  'steel',
  'paint',
  'wood',
  'rope',
  'bone',
  'skin',
  'glass',
  'stone',
  'fur',
] as const
export type Kind = (typeof kinds)[number]
export type Skin = {
  c: number | V3
  kind?: Kind
  rough?: number
  metal?: number
  glow?: number
  tint?: number
  worn?: number
}
export type Part = {
  s: S
  skin: Skin | ((x: number, y: number, z: number, n: V3) => Skin)
  bones?: string[] // joints this part may follow
  share?: number // share of the triangles
  edges?: number // how much painted edges matter
  fine?: number // smaller than 1 samples this part closer
}
export type Model = {
  parts: Part[]
  size: number
  tris: number
  ao?: number
  bones?: Record<string, { at: V3; to: V3 }>
}

// ------------------------------------------------------------ numbers
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ss = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const table = new Float32Array(4096)
{
  const r = dice(5)
  for (let i = 0; i < 4096; i++) table[i] = r() * 2 - 1
}
const cell = (x: number, y: number, z: number) =>
  table[(Math.imul(x, 1619) ^ Math.imul(y, 31337) ^ Math.imul(z, 6971)) & 4095]
export const noise = (x: number, y: number, z: number) => {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z)
  let u = x - ix,
    v = y - iy,
    w = z - iz
  u = u * u * (3 - 2 * u)
  v = v * v * (3 - 2 * v)
  w = w * w * (3 - 2 * w)
  const a = mix(
    mix(cell(ix, iy, iz), cell(ix + 1, iy, iz), u),
    mix(cell(ix, iy + 1, iz), cell(ix + 1, iy + 1, iz), u),
    v,
  )
  const b = mix(
    mix(cell(ix, iy, iz + 1), cell(ix + 1, iy, iz + 1), u),
    mix(cell(ix, iy + 1, iz + 1), cell(ix + 1, iy + 1, iz + 1), u),
    v,
  )
  return mix(a, b, w)
}
export const fbm = (x: number, y: number, z: number, n = 4) => {
  let s = 0,
    a = 0.5
  for (let i = 0; i < n; i++) {
    s += noise(x, y, z) * a
    x = x * 2.03 + 11
    y = y * 2.03 + 5
    z = z * 2.03 + 7
    a *= 0.5
  }
  return s
}

// ------------------------------------------------------------ shapes
const grow = (b: Box, k: number): Box => [b[0] - k, b[1] - k, b[2] - k, b[3] + k, b[4] + k, b[5] + k]
const join = (list: Box[]): Box =>
  list.reduce((a, b) => [
    Math.min(a[0], b[0]),
    Math.min(a[1], b[1]),
    Math.min(a[2], b[2]),
    Math.max(a[3], b[3]),
    Math.max(a[4], b[4]),
    Math.max(a[5], b[5]),
  ])
const away = (b: Box, x: number, y: number, z: number) => {
  const dx = Math.max(b[0] - x, 0, x - b[3]),
    dy = Math.max(b[1] - y, 0, y - b[4]),
    dz = Math.max(b[2] - z, 0, z - b[5])
  return Math.sqrt(dx * dx + dy * dy + dz * dz)
}
export const ball = (c: V3, r: number): S => ({
  f: (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r,
  b: [c[0] - r, c[1] - r, c[2] - r, c[0] + r, c[1] + r, c[2] + r],
})
export const egg = (c: V3, r: V3): S => ({
  f: (x, y, z) => {
    const a = (x - c[0]) / r[0],
      b = (y - c[1]) / r[1],
      d = (z - c[2]) / r[2],
      k0 = Math.sqrt(a * a + b * b + d * d),
      k1 = Math.sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (d / r[2]) ** 2)
    return k0 < 1e-4 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1
  },
  b: [c[0] - r[0], c[1] - r[1], c[2] - r[2], c[0] + r[0], c[1] + r[1], c[2] + r[2]],
})
// A limb: round at both ends, with its own thickness at each.
export const limb = (a: V3, b: V3, ra: number, rb = ra): S => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    l = dx * dx + dy * dy + dz * dz || 1e-9
  return {
    f: (x, y, z) => {
      const u = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l, 0, 1)
      return Math.hypot(x - a[0] - dx * u, y - a[1] - dy * u, z - a[2] - dz * u) - ra - (rb - ra) * u
    },
    b: join([ball(a, ra).b, ball(b, rb).b]),
  }
}
export const box = (c: V3, h: V3, r = 0): S => ({
  f: (x, y, z) => {
    const a = Math.abs(x - c[0]) - h[0] + r,
      b = Math.abs(y - c[1]) - h[1] + r,
      d = Math.abs(z - c[2]) - h[2] + r
    return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r
  },
  b: [c[0] - h[0], c[1] - h[1], c[2] - h[2], c[0] + h[0], c[1] + h[1], c[2] + h[2]],
})
// A cylinder with flat ends between two points.
export const rod = (a: V3, b: V3, r: number, round = 0, rb = r): S => {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    l = Math.hypot(...d),
    n: V3 = [d[0] / l, d[1] / l, d[2] / l],
    big = Math.max(r, rb)
  return {
    f: (x, y, z) => {
      const px = x - a[0],
        py = y - a[1],
        pz = z - a[2],
        t = px * n[0] + py * n[1] + pz * n[2],
        e =
          Math.sqrt(Math.max(0, px * px + py * py + pz * pz - t * t)) -
          mix(r, rb, clamp(t / l, 0, 1)) +
          round,
        h = Math.abs(t - l / 2) - l / 2 + round
      return Math.hypot(Math.max(e, 0), Math.max(h, 0)) + Math.min(Math.max(e, h), 0) - round
    },
    b: join([ball(a, big).b, ball(b, big).b]),
  }
}
// A ring around an axis.
export const ring = (c: V3, axis: V3, R: number, r: number): S => {
  const l = Math.hypot(...axis),
    n: V3 = [axis[0] / l, axis[1] / l, axis[2] / l]
  return {
    f: (x, y, z) => {
      const px = x - c[0],
        py = y - c[1],
        pz = z - c[2],
        t = px * n[0] + py * n[1] + pz * n[2],
        e = Math.sqrt(Math.max(0, px * px + py * py + pz * pz - t * t)) - R
      return Math.hypot(e, t) - r
    },
    b: ball(c, R + r).b,
  }
}
// A bent pipe through points. `r` may change along the way.
export const curve = (p: V3[], steps = 6): V3[] => {
  if (p.length < 3) return p
  const out: V3[] = []
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)],
      b = p[i],
      c = p[i + 1],
      d = p[Math.min(p.length - 1, i + 2)]
    for (let k = 0; k < steps; k++) {
      const t = k / steps,
        q = (j: number) =>
          0.5 *
          (2 * b[j] +
            (c[j] - a[j]) * t +
            (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
            (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)
      out.push([q(0), q(1), q(2)])
    }
  }
  out.push(p[p.length - 1])
  return out
}
export const pipe = (p: V3[], r: number | ((u: number) => number), steps = 6): S => {
  const q = curve(p, steps),
    at = typeof r === 'number' ? () => r : r
  return uni(...q.slice(1).map((e, i) => limb(q[i], e, at(i / (q.length - 1)), at((i + 1) / (q.length - 1)))))
}
// A flat outline pushed along z. Points run around the shape.
export const slab = (
  pts: [number, number][],
  half: number | ((x: number, y: number) => number),
  round = 0,
): S => {
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]),
    top = typeof half === 'number' ? half : 0.2
  return {
    f: (x, y, z) => {
      let d = 1e9,
        inside = false
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const ex = pts[j][0] - pts[i][0],
          ey = pts[j][1] - pts[i][1],
          wx = x - pts[i][0],
          wy = y - pts[i][1],
          u = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-12), 0, 1)
        d = Math.min(d, (wx - ex * u) ** 2 + (wy - ey * u) ** 2)
        if (pts[i][1] > y !== pts[j][1] > y && x < (ex * (y - pts[i][1])) / ey + pts[i][0]) inside = !inside
      }
      const e = (inside ? -1 : 1) * Math.sqrt(d) + round,
        h = Math.abs(z) - (typeof half === 'number' ? half : half(x, y)) + round
      return Math.hypot(Math.max(e, 0), Math.max(h, 0)) + Math.min(Math.max(e, h), 0) - round
    },
    b: [Math.min(...xs), Math.min(...ys), -top, Math.max(...xs), Math.max(...ys), top],
  }
}
// A profile of [radius, height] spun around y.
export const spin = (pts: [number, number][], round = 0): S => {
  const s = slab([[-1e-4, pts[0][1]], ...pts, [-1e-4, pts[pts.length - 1][1]]], 1, 0),
    r = Math.max(...pts.map((p) => p[0]))
  return {
    f: (x, y, z) => s.f(Math.hypot(x, z), y, 0) - round,
    b: [-r - round, s.b[1] - round, -r - round, r + round, s.b[4] + round, r + round],
  }
}

// ------------------------------------------------------------ joining
export const uni = (...l: S[]): S => ({
  f: (x, y, z) => {
    let d = 1e9
    for (const s of l) {
      if (away(s.b, x, y, z) >= d) continue
      const e = s.f(x, y, z)
      if (e < d) d = e
    }
    return d
  },
  b: join(l.map((s) => s.b)),
})
export const melt = (k: number, ...l: S[]): S => ({
  f: (x, y, z) => {
    let d = 1e9
    for (const s of l) {
      if (away(s.b, x, y, z) >= d + k) continue
      const e = s.f(x, y, z),
        h = Math.max(0, k - Math.abs(d - e))
      d = Math.min(d, e) - (h * h) / (4 * k)
    }
    return d
  },
  b: grow(join(l.map((s) => s.b)), k * 0.25),
})
export const cut = (a: S, b: S, k = 0): S => ({
  f: (x, y, z) => {
    const d = a.f(x, y, z)
    if (away(b.b, x, y, z) > k + 0.5 && d > 0) return d
    const e = -b.f(x, y, z),
      h = k ? Math.max(0, k - Math.abs(d - e)) : 0
    return Math.max(d, e) + (k ? (h * h) / (4 * k) : 0)
  },
  b: a.b,
})
export const both = (a: S, b: S, k = 0): S => ({
  f: (x, y, z) => {
    const d = a.f(x, y, z),
      e = b.f(x, y, z),
      h = k ? Math.max(0, k - Math.abs(d - e)) : 0
    return Math.max(d, e) + (k ? (h * h) / (4 * k) : 0)
  },
  b: [
    Math.max(a.b[0], b.b[0]),
    Math.max(a.b[1], b.b[1]),
    Math.max(a.b[2], b.b[2]),
    Math.min(a.b[3], b.b[3]),
    Math.min(a.b[4], b.b[4]),
    Math.min(a.b[5], b.b[5]),
  ],
})
// Crumpled cloth: sharp ridges with soft valleys, 0 to 1. Stretch the input to lay the folds in a direction.
export const crumple = (x: number, y: number, z: number, n = 3) => {
  let s = 0,
    a = 0.6,
    w = 1
  for (let i = 0; i < n; i++) {
    const r =
      (1 - Math.min(1, Math.abs(noise(x + fbm(x * 0.7 + 9, y * 0.7, z * 0.7, 2) * 0.9, y, z)) * 2.1)) ** 2
    s += r * a * w
    w = clamp(r * 1.6, 0.25, 1)
    x = x * 1.93 + 13
    y = y * 1.93 + 7
    z = z * 1.93 + 3
    a *= 0.5
  }
  return s
}
// Push the surface out by a pattern. Keep `most` close to the largest push.
export const bump = (s: S, most: number, h: F): S => ({
  f: (x, y, z) => {
    const d = s.f(x, y, z)
    return Math.abs(d) > most * 4 + 0.02 ? d - Math.sign(d) * most : d - h(x, y, z)
  },
  b: grow(s.b, most),
})
export const fat = (s: S, by: number): S => ({ f: (x, y, z) => s.f(x, y, z) - by, b: grow(s.b, by) })
// Turn in the order x, y, z, then move.
export const turn = (r: V3) => {
  const [a, b, c] = r,
    [sa, ca, sb, cb, sc, cc] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)]
  return [
    cb * cc,
    sa * sb * cc - ca * sc,
    ca * sb * cc + sa * sc,
    cb * sc,
    sa * sb * sc + ca * cc,
    ca * sb * sc - sa * cc,
    -sb,
    sa * cb,
    ca * cb,
  ]
}
export const put = (p: V3, m: number[], at: V3 = [0, 0, 0], k = 1): V3 => [
  (m[0] * p[0] + m[1] * p[1] + m[2] * p[2]) * k + at[0],
  (m[3] * p[0] + m[4] * p[1] + m[5] * p[2]) * k + at[1],
  (m[6] * p[0] + m[7] * p[1] + m[8] * p[2]) * k + at[2],
]
export const unput = (x: number, y: number, z: number, m: number[], at: V3, k = 1): V3 => {
  x = (x - at[0]) / k
  y = (y - at[1]) / k
  z = (z - at[2]) / k
  return [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z]
}
export const move = (s: S, at: V3, r: V3 = [0, 0, 0], k = 1): S => {
  const m = turn(r),
    c: V3[] = []
  for (const x of [s.b[0], s.b[3]])
    for (const y of [s.b[1], s.b[4]]) for (const z of [s.b[2], s.b[5]]) c.push(put([x, y, z], m, at, k))
  return {
    f: (x, y, z) => {
      const p = unput(x, y, z, m, at, k)
      return s.f(p[0], p[1], p[2]) * k
    },
    b: [0, 1, 2]
      .map((i) => Math.min(...c.map((q) => q[i])))
      .concat([0, 1, 2].map((i) => Math.max(...c.map((q) => q[i])))) as Box,
  }
}
export const flip = (s: S): S => ({
  f: (x, y, z) => s.f(-x, y, z),
  b: [-s.b[3], s.b[1], s.b[2], -s.b[0], s.b[4], s.b[5]],
})
export const pair = (s: S): S => ({
  f: (x, y, z) => s.f(Math.abs(x), y, z),
  b: [
    -Math.max(Math.abs(s.b[0]), Math.abs(s.b[3])),
    s.b[1],
    s.b[2],
    Math.max(Math.abs(s.b[0]), Math.abs(s.b[3])),
    s.b[4],
    s.b[5],
  ],
})
// The same part somewhere else, paint included.
export const shift = (p: Part, at: V3, r: V3 = [0, 0, 0], k = 1): Part => {
  const m = turn(r),
    skin = p.skin
  return {
    ...p,
    s: move(p.s, at, r, k),
    skin:
      typeof skin === 'function'
        ? (x, y, z, n) => skin(...unput(x, y, z, m, at, k), unput(...n, m, [0, 0, 0]))
        : skin,
  }
}
export const mirror = (p: Part): Part => {
  const skin = p.skin
  return {
    ...p,
    s: flip(p.s),
    skin: typeof skin === 'function' ? (x, y, z, n) => skin(-x, y, z, [-n[0], n[1], n[2]]) : skin,
    bones: p.bones?.map((b) =>
      b.endsWith('L') ? b.slice(0, -1) + 'R' : b.endsWith('R') ? b.slice(0, -1) + 'L' : b,
    ),
  }
}

// ------------------------------------------------------------ meshing
const B = 8
function net(s: S, h: number) {
  const pad = h * 2.5,
    [x0, y0, z0] = [s.b[0] - pad, s.b[1] - pad, s.b[2] - pad],
    n = [0, 1, 2].map((i) => Math.ceil((s.b[i + 3] + pad - [x0, y0, z0][i]) / h / B) * B + 1),
    [nx, ny, nz] = n
  if (nx * ny * nz > 9e7) throw Error('Too fine: ' + n)
  const d = new Float32Array(nx * ny * nz).fill(1)
  const reach = (B / 2) * h * 1.7321 * 1.45
  for (let k = 0; k < nz - 1; k += B)
    for (let j = 0; j < ny - 1; j += B)
      for (let i = 0; i < nx - 1; i += B) {
        const c = s.f(x0 + (i + B / 2) * h, y0 + (j + B / 2) * h, z0 + (k + B / 2) * h)
        const skip = Math.abs(c) > reach + h
        for (let c2 = k; c2 <= k + B; c2++)
          for (let b = j; b <= j + B; b++)
            for (let a = i, q = (c2 * ny + b) * nx + i; a <= i + B; a++, q++) {
              if (skip) {
                if (d[q] === 1) d[q] = c > 0 ? 1.5 : -1.5
              } else if (Math.abs(d[q]) >= 1) d[q] = s.f(x0 + a * h, y0 + b * h, z0 + c2 * h)
            }
      }
  const pos: number[] = [],
    idx: number[] = [],
    id = new Int32Array(nx * ny * nz).fill(-1),
    corner = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1],
    edges = [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
      [0, 2],
      [1, 3],
      [4, 6],
      [5, 7],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ]
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0, q = (k * ny + j) * nx; i < nx - 1; i++, q++) {
        let m = 0
        for (let c = 0; c < 8; c++) if (d[q + corner[c]] < 0) m |= 1 << c
        if (!m || m === 255) continue
        let x = 0,
          y = 0,
          z = 0,
          w = 0
        for (const [a, b] of edges) {
          if (!!(m & (1 << a)) === !!(m & (1 << b))) continue
          const u = d[q + corner[a]] / (d[q + corner[a]] - d[q + corner[b]])
          x += (a & 1) + ((b & 1) - (a & 1)) * u
          y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * u
          z += (a >> 2) + ((b >> 2) - (a >> 2)) * u
          w++
        }
        id[q] = pos.length / 3
        pos.push(x0 + (i + x / w) * h, y0 + (j + y / w) * h, z0 + (k + z / w) * h)
        // One quad for every edge that leaves this cell's corner towards +x, +y and +z
        const s0 = d[q] < 0
        if (j && k && s0 !== d[q + 1] < 0) quad(id[q], id[q - nx], id[q - nx - nx * ny], id[q - nx * ny], s0)
        if (i && k && s0 !== d[q + nx] < 0) quad(id[q], id[q - nx * ny], id[q - 1 - nx * ny], id[q - 1], s0)
        if (i && j && s0 !== d[q + nx * ny] < 0) quad(id[q], id[q - 1], id[q - 1 - nx], id[q - nx], s0)
      }
  function quad(a: number, b: number, c: number, e: number, s0: boolean) {
    if (s0) idx.push(a, b, c, a, c, e)
    else idx.push(a, c, b, a, e, c)
  }
  return { pos, idx }
}
const slope = (f: F, x: number, y: number, z: number, e: number): V3 => {
  const nx = f(x + e, y, z) - f(x - e, y, z),
    ny = f(x, y + e, z) - f(x, y - e, z),
    nz = f(x, y, z + e) - f(x, y, z - e),
    l = Math.hypot(nx, ny, nz) || 1
  return [nx / l, ny / l, nz / l]
}
type Opt = {
  ready: Promise<void>
  simplifyWithAttributes(
    i: Uint32Array,
    p: Float32Array,
    ps: number,
    a: Float32Array,
    as: number,
    w: number[],
    lock: null,
    n: number,
    e: number,
    f?: string[],
  ): [Uint32Array, number]
  compactMesh(i: Uint32Array): [Uint32Array, number]
}
let opt: Opt | undefined
const simplifier = async () => {
  if (opt) return opt
  const p = resolve('node_modules/.pnpm/meshoptimizer@1.0.1/node_modules/meshoptimizer/index.js')
  if (!existsSync(p)) throw Error('meshoptimizer is not installed')
  opt = (await import(pathToFileURL(p).href)).MeshoptSimplifier as Opt
  await opt.ready
  return opt
}
export type Baked = {
  pos: Float32Array
  nor: Int8Array
  paint: Uint8Array
  surf: Uint8Array
  skin?: Uint8Array
  weight?: Uint8Array
  index: Uint32Array
  far: Uint32Array[]
  joints?: string[]
}
const srgb = (c: number | V3): V3 =>
  typeof c === 'number' ? [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255] : c
export async function bake(m: Model): Promise<Baked> {
  const o = await simplifier(),
    whole = uni(...m.parts.map((p) => p.s)),
    joints = m.bones && Object.keys(m.bones)
  const raw = m.parts.map((p) => ({ p, h: m.size * (p.fine ?? 1), ...net(p.s, m.size * (p.fine ?? 1)) }))
  const total = raw.reduce((k, r) => k + (r.idx.length / 3) * (r.p.share ?? 1) * (r.h / m.size) ** 2, 0)
  const out = {
    pos: [] as number[],
    nor: [] as number[],
    paint: [] as number[],
    surf: [] as number[],
    skin: [] as number[],
    weight: [] as number[],
    index: [] as number[],
  }
  for (const r of raw) {
    const f = r.p.s.f,
      n = r.pos.length / 3,
      pos = new Float32Array(r.pos),
      nor = new Float32Array(n * 3)
    if (!n) continue
    for (let i = 0; i < n; i++) {
      let [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]
      for (let k = 0; k < 2; k++) {
        const g = slope(f, x, y, z, r.h * 0.5),
          d = clamp(f(x, y, z), -r.h * 0.5, r.h * 0.5)
        x -= g[0] * d
        y -= g[1] * d
        z -= g[2] * d
      }
      pos.set([x, y, z], i * 3)
      nor.set(slope(f, x, y, z, r.h * 0.7), i * 3)
    }
    const want = Math.max(
      40,
      Math.round((m.tris * ((r.idx.length / 3) * (r.p.share ?? 1) * (r.h / m.size) ** 2)) / total),
    )
    // Painted edges count as much as bent ones, so stripes and labels stay sharp.
    const skins: Skin[] = [],
      look = new Float32Array(n * 6)
    for (let i = 0; i < n; i++) {
      const g: V3 = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]],
        k =
          typeof r.p.skin === 'function' ? r.p.skin(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], g) : r.p.skin
      skins.push(k)
      look.set([...g, ...srgb(k.c)], i * 6)
    }
    const paint = r.p.edges ?? 0.25
    let index: Uint32Array = new Uint32Array(r.idx)
    if (want * 3 < index.length)
      index = o.simplifyWithAttributes(
        index,
        pos,
        3,
        look,
        6,
        [0.35, 0.35, 0.35, paint, paint, paint],
        null,
        want * 3,
        1,
      )[0]
    const [map, count] = o.compactMesh(index),
      base = out.pos.length / 3,
      back = new Uint32Array(count)
    for (let i = 0; i < map.length; i++) if (map[i] !== 0xffffffff) back[map[i]] = i
    for (let i = 0; i < count; i++) {
      const q = back[i],
        x = pos[q * 3],
        y = pos[q * 3 + 1],
        z = pos[q * 3 + 2],
        g: V3 = [nor[q * 3], nor[q * 3 + 1], nor[q * 3 + 2]]
      out.pos.push(x, y, z)
      out.nor.push(...g.map((v) => Math.round(clamp(v, -1, 1) * 127)), 0)
      // Creases are dark, edges are worn.
      let dark = 0
      const reach = m.ao ?? m.size * 16
      for (let k = 1; k <= 5; k++) {
        const e = (reach * k * k) / 25
        dark += Math.max(0, e - whole.f(x + g[0] * e, y + g[1] * e, z + g[2] * e)) / e
      }
      const ao = clamp(1 - (dark / 5) * 1.15, 0.05, 1),
        e = r.h * 1.6,
        edge = clamp(
          ((f(x + e, y, z) +
            f(x - e, y, z) +
            f(x, y + e, z) +
            f(x, y - e, z) +
            f(x, y, z + e) +
            f(x, y, z - e)) /
            e) *
            0.6,
          -1,
          1,
        )
      const k = skins[q],
        c = srgb(k.c),
        worn = (k.worn ?? 0) * Math.max(0, edge)
      out.paint.push(
        ...c.map((v) =>
          Math.round(clamp(v * (1 + Math.min(0, edge) * 0.35) + worn * (0.75 - v), 0, 1) * 255),
        ),
        Math.round(ao * 255),
      )
      out.surf.push(
        Math.round(clamp((k.rough ?? 0.7) - worn * 0.3, 0.02, 1) * 255),
        Math.round(clamp((k.metal ?? 0) + worn * 0.6, 0, 1) * 255),
        Math.round(clamp((k.glow ?? 0) / 8, 0, 1) * 255),
        kinds.indexOf(k.kind ?? 'plain') + 16 * Math.round(clamp(k.tint ?? 0, 0, 1) * 15),
      )
      if (joints) {
        const list = (r.p.bones ?? joints)
          .map((j) => {
            const b = m.bones![j],
              d = limb(b.at, b.to, 0).f(x, y, z)
            return { j: joints.indexOf(j), w: 1 / (d * d * d * d + 1e-7) }
          })
          .sort((a, b) => b.w - a.w)
          .slice(0, 4)
        const sum = list.reduce((a, b) => a + b.w, 0),
          w = list.map((b) => Math.round((b.w / sum) * 255))
        while (w.length < 4) w.push(0)
        w[0] += 255 - w.reduce((a, b) => a + b, 0)
        out.skin.push(...[0, 1, 2, 3].map((i) => list[i]?.j ?? 0))
        out.weight.push(...w)
      }
    }
    for (const i of index) out.index.push(base + i) // compactMesh already renumbered them
  }
  // Lighter versions for a distance. They use the same points.
  const count = out.pos.length / 3,
    all = new Float32Array(count * 6)
  for (let i = 0; i < count; i++)
    for (let k = 0; k < 3; k++)
      ((all[i * 6 + k] = out.nor[i * 4 + k] / 127), (all[i * 6 + 3 + k] = out.paint[i * 4 + k] / 255))
  const far = [0.24, 0.05].map(
    (k) =>
      o.simplifyWithAttributes(
        new Uint32Array(out.index),
        new Float32Array(out.pos),
        3,
        all,
        6,
        [0.2, 0.2, 0.2, 0.25, 0.25, 0.25],
        null,
        Math.min(out.index.length, Math.max(60, Math.round((out.index.length / 3) * k)) * 3),
        1,
        ['Prune'],
      )[0],
  )
  return {
    far,
    pos: new Float32Array(out.pos),
    nor: new Int8Array(out.nor),
    paint: new Uint8Array(out.paint),
    surf: new Uint8Array(out.surf),
    index: new Uint32Array(out.index),
    ...(joints ? { skin: new Uint8Array(out.skin), weight: new Uint8Array(out.weight), joints } : {}),
  }
}
