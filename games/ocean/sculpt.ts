// Solid bodies from blended shapes: signed distances are joined softly and the surface is meshed once.
// Each vertex follows the bones it lies closest to, so legs and shoulders move without seams.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clamp } from '../common/net'
import { curve, type Vec } from './forge'

export type Solid = (x: number, y: number, z: number) => number
// Much faster than Math.hypot, and called a few million times.
const root = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z)
export const ball = (c: Vec, r: Vec, tilt = 0): Solid => {
  const [cx, cy, cz] = c,
    [a, b, d] = r,
    cos = Math.cos(tilt),
    sin = Math.sin(tilt)
  return (x, y, z) => {
    const px = x - cx,
      v = y - cy,
      w = z - cz,
      py = v * cos + w * sin,
      pz = w * cos - v * sin,
      k0 = root(px / a, py / b, pz / d),
      k1 = root(px / (a * a), py / (b * b), pz / (d * d))
    return k1 < 1e-9 ? -Math.min(a, b, d) : (k0 * (k0 - 1)) / k1
  }
}
// A rounded cone between two points.
export const bar = (p: Vec, q: Vec, r0: number, r1: number): Solid => {
  const dx = q[0] - p[0],
    dy = q[1] - p[1],
    dz = q[2] - p[2],
    l = dx * dx + dy * dy + dz * dz || 1
  return (x, y, z) => {
    const t = clamp(((x - p[0]) * dx + (y - p[1]) * dy + (z - p[2]) * dz) / l, 0, 1)
    return root(x - p[0] - dx * t, y - p[1] - dy * t, z - p[2] - dz * t) - (r0 + (r1 - r0) * t)
  }
}
// Cross sections along z: [z, half width, top, bottom, centre y]. `square` above 2 flattens back and belly.
export const hull = (sections: number[][], square = 2): Solid & { at: (z: number) => number[] } => {
  const n = 320,
    first = sections[0][0],
    last = sections.at(-1)![0],
    full = sections.map((q) => (q.length < 5 ? [...q, 0] : q)),
    table: number[][] = []
  for (let i = 0, j = 0; i <= n; i++) {
    const z = first + ((last - first) * i) / n
    let q = curve(full, j / 4000)
    while (q[0] < z && j < 4000) q = curve(full, ++j / 4000)
    table.push(q)
  }
  const at = (z: number) => {
    const f = clamp((z - first) / (last - first), 0, 1) * n,
      i = Math.min(n - 1, Math.floor(f)),
      k = f - i,
      a = table[i],
      b = table[i + 1]
    return a.map((v, m) => v + (b[m] - v) * k)
  }
  const solid = (x: number, y: number, z: number) => {
    const [, w, up, down, mid] = at(z),
      v = y - mid,
      h = Math.max(0.0015, v > 0 ? up : down),
      a = Math.max(0.0015, w),
      u = Math.abs(x) / a,
      t = Math.abs(v) / h,
      k = (u ** square + t ** square) ** (1 / square),
      // True distance along the direction to the middle, which stays close for flat bodies.
      d =
        k < 1e-6
          ? -Math.min(a, h)
          : (root(x, v, 0) / k) * (k - 1) * (0.62 + (0.38 * Math.min(a, h)) / Math.max(a, h)),
      out = z < first ? first - z : z > last ? z - last : 0
    return out ? Math.hypot(Math.max(0, d), out) : d
  }
  return Object.assign(solid, { at })
}
export const melt = (a: number, b: number, k: number) => {
  const h = Math.max(0, k - Math.abs(a - b)) / k
  return Math.min(a, b) - h * h * k * 0.25
}
export const carve = (a: number, b: number, k: number) => -melt(-a, b, k)
export const join =
  (k: number, ...list: Solid[]): Solid =>
  (x, y, z) => {
    let d = 9
    for (const s of list) d = melt(d, s(x, y, z), k)
    return d
  }
const stepped = (from: number, to: number, size: (v: number) => number) => {
  const list = [from]
  while (list.at(-1)! < to) list.push(list.at(-1)! + size(list.at(-1)!))
  while ((list.length - 1) % 4) list.push(list.at(-1)! + size(list.at(-1)!))
  return list
}
export type Grid = {
  x: [number, number]
  y: [number, number]
  z: [number, number]
  size: (axis: number, v: number) => number
}
export type Skin = [bone: number, weight: number][]
// Surface nets over a grid whose cells may shrink where the detail is, such as the head.
export function sculpt(
  solid: Solid,
  grid: Grid,
  paint: (p: Vec, n: Vec) => Vec,
  bind: (p: Vec) => Skin,
  extra?: { name: string; value: (p: Vec, n: Vec) => number },
) {
  const xs = stepped(...grid.x, (v) => grid.size(0, v)),
    ys = stepped(...grid.y, (v) => grid.size(1, v)),
    zs = stepped(...grid.z, (v) => grid.size(2, v)),
    nx = xs.length,
    ny = ys.length,
    nz = zs.length,
    field = new Float32Array(nx * ny * nz).fill(1),
    near = new Uint8Array(nx * ny * nz),
    id = (i: number, j: number, k: number) => (k * ny + j) * nx + i
  // Blocks of 4 x 4 x 4 cells far from the surface are skipped.
  for (let k = 0; k < nz - 1; k += 4)
    for (let j = 0; j < ny - 1; j += 4)
      for (let i = 0; i < nx - 1; i += 4) {
        // The last block of a row may be smaller.
        const i1 = Math.min(i + 4, nx - 1),
          j1 = Math.min(j + 4, ny - 1),
          k1 = Math.min(k + 4, nz - 1),
          a = xs[i1] - xs[i],
          b = ys[j1] - ys[j],
          c = zs[k1] - zs[k],
          d = solid(xs[i] + a / 2, ys[j] + b / 2, zs[k] + c / 2),
          far = Math.hypot(a, b, c) * 0.5 * 1.35
        for (let n = k; n <= k1; n++)
          for (let m = j; m <= j1; m++)
            for (let l = i; l <= i1; l++) {
              const q = id(l, m, n)
              if (near[q]) continue
              if (Math.abs(d) < far) {
                near[q] = 1
                field[q] = solid(xs[l], ys[m], zs[n])
              } else field[q] = d
            }
      }
  const slot = new Int32Array(nx * ny * nz).fill(-1),
    pos: number[] = [],
    index: number[] = []
  const edges = [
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
  const f = new Float32Array(8)
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let inside = 0
        for (let c = 0; c < 8; c++)
          if ((f[c] = field[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]) < 0) inside++
        if (!inside || inside === 8) continue
        let x = 0,
          y = 0,
          z = 0,
          n = 0
        for (const [a, b] of edges) {
          if (f[a] < 0 === f[b] < 0) continue
          const t = f[a] / (f[a] - f[b])
          x += (a & 1) + ((b & 1) - (a & 1)) * t
          y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t
          z += (a >> 2) + ((b >> 2) - (a >> 2)) * t
          n++
        }
        slot[id(i, j, k)] = pos.length / 3
        pos.push(
          xs[i] + ((xs[i + 1] - xs[i]) * x) / n,
          ys[j] + ((ys[j + 1] - ys[j]) * y) / n,
          zs[k] + ((zs[k + 1] - zs[k]) * z) / n,
        )
      }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) index.push(a, c, b, a, d, c)
    else index.push(a, b, c, a, c, d)
  }
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const o = field[id(i, j, k)] < 0
        if (o !== field[id(i + 1, j, k)] < 0)
          quad(slot[id(i, j - 1, k - 1)], slot[id(i, j, k - 1)], slot[id(i, j, k)], slot[id(i, j - 1, k)], !o)
        if (o !== field[id(i, j + 1, k)] < 0)
          quad(slot[id(i - 1, j, k - 1)], slot[id(i - 1, j, k)], slot[id(i, j, k)], slot[id(i, j, k - 1)], !o)
        if (o !== field[id(i, j, k + 1)] < 0)
          quad(slot[id(i - 1, j - 1, k)], slot[id(i, j - 1, k)], slot[id(i, j, k)], slot[id(i - 1, j, k)], !o)
      }
  const count = pos.length / 3,
    nor = new Float32Array(count * 3),
    tint = new Float32Array(count * 3),
    bones = new Uint16Array(count * 4),
    weight = new Float32Array(count * 4),
    more = new Float32Array(count),
    e = 0.0016
  for (let v = 0; v < count; v++) {
    const p: Vec = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]],
      n: Vec = [0, 1, 0]
    // Gradient from four samples. Slide onto the exact surface, never further than a fraction of a cell.
    const [x, y, z] = p,
      a = solid(x + e, y - e, z - e),
      b = solid(x - e, y - e, z + e),
      c = solid(x - e, y + e, z - e),
      d = solid(x + e, y + e, z + e),
      gx = a - b - c + d,
      gy = -a - b + c + d,
      gz = -a + b - c + d,
      l = Math.hypot(gx, gy, gz) || 1,
      off = clamp((((a + b + c + d) / 4) * 4 * e) / l, -0.003, 0.003)
    n[0] = gx / l
    n[1] = gy / l
    n[2] = gz / l
    for (let q = 0; q < 3; q++) p[q] -= n[q] * off
    for (let a = 0; a < 3; a++) pos[v * 3 + a] = p[a]
    nor.set(n, v * 3)
    tint.set(paint(p, n), v * 3)
    more[v] = extra?.value(p, n) ?? 0
    const s = bind(p)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4),
      sum = s.reduce((a, b) => a + b[1], 0) || 1
    s.forEach(([b, w], i) => {
      bones[v * 4 + i] = b
      weight[v * 4 + i] = w / sum
    })
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(nor, 3))
  g.setAttribute('color', new T.BufferAttribute(tint, 3))
  g.setAttribute('sway', new T.BufferAttribute(new Float32Array(count), 1))
  g.setAttribute('skinIndex', new T.BufferAttribute(bones, 4))
  g.setAttribute('skinWeight', new T.BufferAttribute(weight, 4))
  g.setAttribute('fur', new T.BufferAttribute(more, 1))
  g.setIndex(index)
  return g
}
// Attaches a part made with the Forge. `bind` is one bone, or the bones of each vertex.
export function rigid(g: T.BufferGeometry, bind: number | ((p: Vec) => Skin)) {
  const n = g.getAttribute('position').count,
    p = g.getAttribute('position'),
    bones = new Uint16Array(n * 4),
    weight = new Float32Array(n * 4)
  for (let v = 0; v < n; v++) {
    const s: Skin = typeof bind === 'number' ? [[bind, 1]] : bind([p.getX(v), p.getY(v), p.getZ(v)])
    const sum = s.reduce((a, b) => a + b[1], 0) || 1
    s.slice(0, 4).forEach(([b, w], i) => {
      bones[v * 4 + i] = b
      weight[v * 4 + i] = w / sum
    })
  }
  g.setAttribute('skinIndex', new T.BufferAttribute(bones, 4))
  g.setAttribute('skinWeight', new T.BufferAttribute(weight, 4))
  g.setAttribute('fur', new T.BufferAttribute(new Float32Array(n), 1))
  return g
}
export const merge = (...list: T.BufferGeometry[]) => {
  const g = mergeGeometries(list)
  if (!g) throw Error('Parts do not match')
  list.forEach((q) => q.dispose())
  return g
}
// Weights from the distance to each bone. `soft` is the width of the blend.
export const nearest =
  (soft: number, list: [number, Solid][]) =>
  (p: Vec): Skin => {
    const d = list.map(([b, s]) => [b, s(...p)] as [number, number]),
      low = Math.min(...d.map((q) => q[1]))
    return d
      .map(([b, v]) => [b, Math.max(0, 1 - (v - low) / soft) ** 2] as [number, number])
      .filter((q) => q[1] > 0)
  }
