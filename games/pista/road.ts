// Smooth road meshes. Each piece becomes a textured ribbon on a plastic body, cached and merged into a few draw calls.
import * as T from 'three'

import { mix } from './car'
import type { Course } from './course'
import { palettes, type Palette } from './look'
import { Bag, ball, bar, drum, pose, slab, turn, type Finishes } from './mesh'
import { hazard, type Ball } from './physics'
import { spot, type Placed, type Spot, type Theme } from './track'

type Patch = { p: number[]; n: number[]; c: number[]; uv: number[]; i: number[] }
type Chunk = { p: Float32Array; n: Float32Array; c: Float32Array; uv?: Float32Array; i: Uint32Array }
type Part = { road: Chunk; toy: Chunk; mark: Chunk; boost: Chunk }
const patch = (): Patch => ({ p: [], n: [], c: [], uv: [], i: [] })
const pack = (o: { p: number[]; n: number[]; c: number[]; uv?: number[]; i: number[] }): Chunk => ({
  p: Float32Array.from(o.p),
  n: Float32Array.from(o.n),
  c: Float32Array.from(o.c),
  uv: o.uv && Float32Array.from(o.uv),
  i: Uint32Array.from(o.i),
})
function merge(list: Chunk[]) {
  let v = 0,
    k = 0
  for (const c of list) {
    v += c.p.length
    k += c.i.length
  }
  const p = new Float32Array(v),
    n = new Float32Array(v),
    c = new Float32Array(v),
    uv = new Float32Array((v / 3) * 2),
    i = new Uint32Array(k)
  let a = 0,
    b = 0
  for (const q of list) {
    p.set(q.p, a)
    n.set(q.n, a)
    c.set(q.c, a)
    if (q.uv) uv.set(q.uv, (a / 3) * 2)
    for (let j = 0; j < q.i.length; j++) i[b + j] = q.i[j] + a / 3
    a += q.p.length
    b += q.i.length
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(p, 3))
  g.setAttribute('normal', new T.BufferAttribute(n, 3))
  g.setAttribute('color', new T.BufferAttribute(c, 3))
  if (list.some((q) => q.uv)) g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  g.setIndex(new T.BufferAttribute(i, 1))
  return g
}
const at = spot(
  {
    kind: { id: '', name: '', group: 'road', long: 1 },
    ox: 0,
    oy: 0,
    oz: 0,
    d: 0,
    flip: 1,
    gain: 0,
    half: 6,
    length: 20,
  } as unknown as Placed,
  0,
  0,
)
const tint = new T.Color()
// Cross-section of the plastic body: [beyond the edge, below the surface, normal out, normal up].
const body = [
  [0, 0, 0.3, 0.95],
  [0.12, -0.03, 0.55, 0.83],
  [0.24, -0.14, 0.97, 0.2],
  [0.24, -0.5, 1, -0.1],
  [0.1, -0.7, 0.5, -0.86],
  [-0.6, -0.78, 0, -1],
]
const fence = [
  [-0.24, 0, -1, 0],
  [-0.22, 0.56, -1, 0.1],
  [-0.13, 0.7, -0.6, 0.8],
  [0.03, 0.7, 0.6, 0.8],
  [0.13, 0.56, 1, 0.1],
  [0.16, -0.06, 1, 0],
]
const column = 0.25
const across = [0, 0.08, 0.3, 0.5, 0.7, 0.92, 1]
// Lays one ribbon. `lo` and `hi` cut the inner edges where two lanes merge.
function ribbon(
  p: Placed,
  out: { road: Patch; toy: Patch },
  palette: Palette,
  color: number,
  stops: number[],
  branch: number,
) {
  const { road, toy } = out,
    k = p.kind,
    kerb = p.s === 0 && !!(k.arc || k.id === 'bend' || k.split || k.narrow),
    slot = p.s === 1 ? 2 : p.s === 2 ? 3 : kerb ? 1 : 0,
    split = !!k.split
  let before = -1,
    first = true
  type Row = { s: number; l: number; r: number; half: number; mid: Spot }
  const row = (s: number): Row => {
    const mid = { ...spot(p, s, 0, at, branch) }
    let l = -mid.half,
      r = mid.half
    if (split) {
      // The seam between both lanes follows the middle of the piece.
      const side =
          (mid.x - p.ox) * -[-1, 0, 1, 0][p.d] * p.flip + (mid.z - p.oz) * [0, -1, 0, 1][p.d] * p.flip,
        cut = -side / Math.max(0.2, Math.abs(mid.rx * -[-1, 0, 1, 0][p.d] + mid.rz * [0, -1, 0, 1][p.d]))
      if (branch * p.flip > 0) l = Math.max(l, Math.min(r, cut * p.flip))
      else r = Math.min(r, Math.max(l, cut * p.flip))
    }
    return { s, l, r, half: mid.half, mid }
  }
  const dark = (s: number) => (s < 0.02 || s > p.length - 0.02 ? 0.42 : 1)
  const surface = (o: Row, dim: number) => {
    const base = road.p.length / 3
    for (const f of across) {
      const q = mix(o.l, o.r, f)
      spot(p, o.s, q, at, branch)
      road.p.push(at.x, at.y, at.z)
      road.n.push(at.nx, at.ny, at.nz)
      road.c.push(dim, dim, dim)
      road.uv.push((slot + 0.004 + ((q / o.half + 1) / 2) * 0.992) * column, o.s / 12)
    }
    return base
  }
  const ring = (o: Row, sink: number, dir: number, f: number) => {
    const base = toy.p.length / 3
    // Left side, then right side. The underside closes the loop.
    for (const side of [1, -1]) {
      const edge = side > 0 ? o.r : o.l,
        clipped = Math.abs(edge) < o.half - 0.01
      spot(p, o.s, edge, at, branch)
      const list = side > 0 ? body : [...body].reverse()
      for (const [w, h, nw, nh] of list) {
        const a = clipped ? Math.min(0, w) : w * (1 - sink * 0.3) - sink * 0.05,
          y = h + (h < -0.1 ? sink * 0.04 : 0)
        toy.p.push(
          at.x + at.rx * a * side + at.nx * y,
          at.y + at.ry * a * side + at.ny * y,
          at.z + at.rz * a * side + at.nz * y,
        )
        if (dir) toy.n.push(at.tx * dir, at.ty * dir, at.tz * dir)
        else
          toy.n.push(
            at.rx * nw * side + at.nx * nh,
            at.ry * nw * side + at.ny * nh,
            at.rz * nw * side + at.nz * nh,
          )
        const g = f * (h < -0.6 ? 0.72 : 1)
        toy.c.push(tint.r * g, tint.g * g, tint.b * g)
      }
    }
    return base
  }
  const n = body.length * 2
  let lastRoad = 0,
    lastRing = 0
  const cap = (o: Row, dir: number) => {
    const base = ring(o, 1, dir, 0.5)
    for (let j = 1; j < n - 1; j++)
      toy.i.push(...(dir > 0 ? [base, base + j + 1, base + j] : [base, base + j, base + j + 1]))
  }
  tint.setHex(color)
  for (let i = 0; i < stops.length; i++) {
    const s = stops[i]
    if (k.gap && s > k.gap[0] + 0.01 && s < k.gap[1] - 0.01) {
      first = true
      continue
    }
    const o = row(s)
    if (before >= 0 && !first && k.gap && before <= k.gap[0] + 0.01 && s >= k.gap[1] - 0.01) first = true
    const a = surface(o, dark(s))
    const end = first || i === stops.length - 1 || (!!k.gap && Math.abs(s - k.gap[0]) < 0.02)
    if (first) cap(o, -1)
    else {
      for (let j = 0; j < across.length - 1; j++)
        road.i.push(lastRoad + j, lastRoad + j + 1, a + j, lastRoad + j + 1, a + j + 1, a + j)
    }
    const b = ring(o, end ? 1 : 0, 0, 1)
    if (!first)
      for (let j = 0; j < n - 1; j++)
        toy.i.push(
          lastRing + j,
          lastRing + ((j + 1) % n),
          b + j,
          lastRing + ((j + 1) % n),
          b + ((j + 1) % n),
          b + j,
        )
    if (!first && end) cap(o, 1)
    lastRoad = a
    lastRing = b
    first = false
    before = s
    if (k.gap && Math.abs(s - k.gap[0]) < 0.02) first = true
  }
  if (!p.rail || k.loop) return
  // Guard rails with alternating blocks
  for (const side of [1, -1])
    for (let i = 0; i < stops.length - 1; i++) {
      const s0 = stops[i],
        s1 = stops[i + 1]
      if (k.gap && s1 > k.gap[0] + 0.01 && s0 < k.gap[1] - 0.01) continue
      const a = row(s0),
        b = row(s1),
        e0 = side > 0 ? a.r : a.l,
        e1 = side > 0 ? b.r : b.l
      if (Math.abs(e0) < a.half - 0.3 || Math.abs(e1) < b.half - 0.3) continue
      tint.setHex(palette.rail[Math.floor((s0 + 0.01) / 2.5) % 2])
      const base = toy.p.length / 3
      for (const [s, e] of [
        [s0, e0],
        [s1, e1],
      ]) {
        spot(p, s, e, at, branch)
        for (const [w, h, nw, nh] of fence) {
          toy.p.push(
            at.x + at.rx * w * side + at.nx * h,
            at.y + at.ry * w * side + at.ny * h,
            at.z + at.rz * w * side + at.nz * h,
          )
          toy.n.push(
            at.rx * nw * side + at.nx * nh,
            at.ry * nw * side + at.ny * nh,
            at.rz * nw * side + at.nz * nh,
          )
          toy.c.push(tint.r, tint.g, tint.b)
        }
      }
      const w = fence.length
      for (let j = 0; j < w - 1; j++) {
        const q = base + j
        if (side > 0) toy.i.push(q, q + w, q + 1, q + 1, q + w, q + w + 1)
        else toy.i.push(q, q + 1, q + w, q + 1, q + w + 1, q + w)
      }
    }
}
// Flat paint on the road, slightly raised.
function paint(
  p: Placed,
  out: Patch,
  s0: number,
  s1: number,
  q0: number,
  q1: number,
  color: number,
  o: { f?: number; uv?: [number, number]; branch?: number } = {},
) {
  const base = out.p.length / 3
  tint.setHex(color).multiplyScalar(o.f ?? 1)
  for (const [s, v] of [
    [s0, 0],
    [s1, 1],
  ])
    for (const [q, u] of [
      [q0, 0],
      [q1, 1],
    ]) {
      spot(p, s, q, at, o.branch ?? 1)
      out.p.push(at.x + at.nx * 0.022, at.y + at.ny * 0.022, at.z + at.nz * 0.022)
      out.n.push(at.nx, at.ny, at.nz)
      out.c.push(tint.r, tint.g, tint.b)
      out.uv.push(u, o.uv ? o.uv[v] : v)
    }
  out.i.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
}
function stopsOf(p: Placed) {
  const k = p.kind,
    l = p.length,
    stops = new Set([0, 0.1, l - 0.1, l])
  const dense = k.loop
    ? 1
    : k.arc
      ? (k.arc * 20 * Math.PI) / 2 / Math.max(8, Math.round(l / 1.25))
      : k.lift || k.up || k.side || k.narrow || k.split
        ? 1.25
        : 2.5
  const n = Math.max(1, Math.round(l / dense))
  for (let i = 1; i < n; i++) stops.add((l * i) / n)
  if (k.gap) {
    stops.add(k.gap[0])
    stops.add(k.gap[1])
  }
  return [...stops].sort((a, b) => a - b).filter((s, i, a) => !i || s - a[i - 1] > 0.02)
}
export function pave(p: Placed, theme: Theme, color: number): Part {
  const out = { road: patch(), toy: patch() },
    palette = palettes[theme],
    mark = patch(),
    boost = patch(),
    k = p.kind,
    stops = stopsOf(p)
  for (const branch of k.split ? [-1, 1] : [1]) ribbon(p, out, palette, color, stops, branch)
  const extra = new Bag()
  if (k.boost)
    for (const q of [-3, 3])
      for (let i = 0; i < 4; i++)
        paint(p, boost, i * 5, i * 5 + 5, q - 1.8, q + 1.8, 0xffffff, {
          uv: p.back ? [2 - i / 2, 1.5 - i / 2] : [i / 2, i / 2 + 0.5],
        })
  if (k.start) {
    // Checkered line and the starting grid
    for (let a = 0; a < 3; a++)
      for (let b = 0; b < 16; b++)
        paint(
          p,
          mark,
          33.1 + a * 0.6,
          33.7 + a * 0.6,
          -5.2 + b * 0.65,
          -4.55 + b * 0.65,
          (a + b) % 2 ? 0xf6f3ea : 0x17191f,
        )
    for (let i = 0; i < 6; i++) {
      const s = 30 - Math.floor(i / 2) * 8 - (i % 2) * 3.6 + 2.6,
        q = i % 2 ? 2.7 : -2.7
      paint(p, mark, s, s + 0.16, q - 1.3, q + 1.3, 0xf6f3ea)
      for (const e of [-1.3, 1.16]) paint(p, mark, s - 1.5, s, q + e, q + e + 0.14, 0xf6f3ea)
    }
  }
  if (k.gap)
    for (const [s, dir] of [
      [k.gap[0], -1],
      [k.gap[1], 1],
    ])
      for (let i = 0; i < 10; i++)
        paint(
          p,
          mark,
          s + (dir < 0 ? -0.9 : 0.05),
          s + (dir < 0 ? -0.05 : 0.9),
          -5.5 + i * 1.1,
          -4.4 + i * 1.1,
          i % 2 ? 0xffc52e : 0x1a1c22,
        )
  if (k.lift && k.gap) for (const s of [5, 9.5, 14]) arrow(p, mark, s, 0xffc52e)
  // Turn boards on the outside of tight curves
  if (k.arc && k.arc <= 2.5 && !k.bank && !p.rail)
    for (let i = 0; i < 3; i++) {
      const s = (p.length * (i + 1.4)) / 4.4,
        q = -p.flip * (p.half + 1.5)
      spot(p, s, q, at)
      const yaw = Math.atan2(at.tx, at.tz),
        m = pose(at.x, at.y + 0.85, at.z, { ry: yaw })
      extra.put(slab(1.9, 0.86, 0.12, 0.05), 0xf0452c, m)
      extra.put(slab(0.09, 1.2, 0.09, 0.02), 0x3b4250, pose(at.x, at.y + 0.2, at.z, { ry: yaw }))
      for (const dir of [-1, 1])
        for (const x of [-0.45, 0.2])
          for (const e of [-1, 1]) {
            const local = pose((x + 0.12) * p.flip * -1, 0.14 * e, dir * 0.075, { rz: e * p.flip * -0.72 })
            extra.put(slab(0.46, 0.13, 0.03, 0.01), 0xfdf6e6, m.clone().multiply(local))
          }
    }
  if (k.loop) {
    // Side towers hold the ring.
    const mid = (k.long! * 20) / 2,
      around = 2 * Math.PI * k.loop
    for (const f of [0.25, 0.75]) {
      const s = mid + around * f
      for (const e of [-1, 1]) {
        spot(p, s, e * (p.half + 0.7), at)
        const x = at.x - at.nx * 0.5,
          z = at.z - at.nz * 0.5
        extra.bar(palette.track[2], [x, p.oy - 1, z], [x, at.y + 1.4, z], 0.32, 12)
        extra.put(ball(12, 8), palette.track[0], pose(x, at.y + 1.6, z, { s: 0.9 }))
      }
      spot(p, s, -(p.half + 0.7), at)
      const a = [at.x - at.nx * 0.9, at.y, at.z - at.nz * 0.9]
      spot(p, s, p.half + 0.7, at)
      extra.bar(palette.track[2], a, [at.x - at.nx * 0.9, at.y, at.z - at.nz * 0.9], 0.22, 10)
    }
  }
  const toy = pack(out.toy)
  return {
    road: pack(out.road),
    toy: extra.empty ? toy : join(toy, pack(extra)),
    mark: pack(mark),
    boost: pack(boost),
  }
}
const join = (a: Chunk, b: Chunk): Chunk => {
  const cat = (x: Float32Array, y: Float32Array) => {
    const o = new Float32Array(x.length + y.length)
    o.set(x)
    o.set(y, x.length)
    return o
  }
  const i = new Uint32Array(a.i.length + b.i.length)
  i.set(a.i)
  for (let j = 0; j < b.i.length; j++) i[a.i.length + j] = b.i[j] + a.p.length / 3
  return { p: cat(a.p, b.p), n: cat(a.n, b.n), c: cat(a.c, b.c), i }
}
function arrow(p: Placed, out: Patch, s: number, color: number) {
  const base = out.p.length / 3
  tint.setHex(color)
  for (const [ds, q] of [
    [0, -1.6],
    [1.5, 0],
    [0, 1.6],
    [0.9, -1.6],
    [2.4, 0],
    [0.9, 1.6],
  ]) {
    spot(p, s + ds, q, at)
    out.p.push(at.x + at.nx * 0.024, at.y + at.ny * 0.024, at.z + at.nz * 0.024)
    out.n.push(at.nx, at.ny, at.nz)
    out.c.push(tint.r, tint.g, tint.b)
    out.uv.push(0, 0)
  }
  for (const [a, b, c, d] of [
    [0, 1, 3, 4],
    [1, 2, 4, 5],
  ])
    out.i.push(base + a, base + b, base + c, base + b, base + d, base + c)
}

function textures() {
  const w = 1024,
    h = 1024,
    make = (width: number, height: number, linear: boolean) => {
      const c = document.createElement('canvas')
      c.width = width
      c.height = height
      const map = new T.CanvasTexture(c)
      map.wrapT = T.RepeatWrapping
      map.anisotropy = 8
      if (!linear) map.colorSpace = T.SRGBColorSpace
      return { g: c.getContext('2d')!, map }
    }
  const color = make(w * 4, h, false),
    rough = make(512, 256, true),
    { g } = color
  let seed = 77
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const m = w / 12 // pixels per metre
  const speck = (x0: number, count: number, tones: string[], size: number) => {
    for (let i = 0; i < count; i++) {
      g.fillStyle = tones[Math.floor(r() * tones.length)]
      const s = size * (0.4 + r())
      g.fillRect(x0 + r() * w, r() * h, s, s)
    }
  }
  const smear = (x: number, wide: number, tone: string) => {
    const f = g.createLinearGradient(x - wide, 0, x + wide, 0)
    f.addColorStop(0, '#0000')
    f.addColorStop(0.5, tone)
    f.addColorStop(1, '#0000')
    g.fillStyle = f
    g.fillRect(x - wide, 0, wide * 2, h)
  }
  for (const n of [0, 1]) {
    const x = n * w
    g.save()
    g.beginPath()
    g.rect(x, 0, w, h)
    g.clip()
    g.fillStyle = '#5c6270'
    g.fillRect(x, 0, w, h)
    speck(x, 9000, ['#6b7180', '#4f5563', '#747b8a', '#555b69'], 3.4)
    for (const q of [3.6, 5, 7, 8.4]) smear(x + q * m, m * 0.75, '#2b2e3a55')
    // Patches and hairline cracks
    for (let i = 0; i < 5; i++) {
      g.fillStyle = '#4b515f66'
      g.fillRect(x + (1.6 + r() * 8) * m, r() * h, m * (0.6 + r() * 1.4), m * (0.5 + r()))
    }
    const edge = (at: number) => {
      if (n)
        for (let i = 0; i < 12; i++) {
          g.fillStyle = i % 2 ? '#f4f1e8' : '#ea4632'
          g.fillRect(x + at * m, (i * h) / 12, m * 0.86, h / 12 + 1)
        }
      else {
        g.fillStyle = '#f1eee4'
        g.fillRect(x + (at ? at + 0.32 : 0.36) * m, 0, m * 0.2, h)
      }
    }
    edge(0)
    edge(11.14)
    g.fillStyle = '#f1eee4'
    if (n) for (const q of [1.02, 10.82]) g.fillRect(x + q * m, 0, m * 0.16, h)
    else {
      g.fillRect(x + 5.91 * m, 0, m * 0.18, h * 0.25)
      g.fillRect(x + 5.91 * m, h * 0.5, m * 0.18, h * 0.25)
    }
    g.restore()
  }
  g.save()
  g.beginPath()
  g.rect(w * 2, 0, w, h)
  g.clip()
  g.fillStyle = '#b98251'
  g.fillRect(w * 2, 0, w, h)
  speck(w * 2, 7000, ['#c99461', '#a87345', '#d3a06c', '#9d6a3f'], 5)
  for (const q of [3.4, 4.9, 7.1, 8.6]) smear(w * 2 + q * m, m * 0.5, '#7a4d2b88')
  for (let i = 0; i < 260; i++) {
    g.fillStyle = r() > 0.5 ? '#8d8478' : '#cdb898'
    g.beginPath()
    const e = r() > 0.5 ? r() * 1.4 : 12 - r() * 1.4
    g.ellipse(w * 2 + (r() > 0.7 ? r() * 12 : e) * m, r() * h, 3 + r() * 6, 2 + r() * 4, r() * 3, 0, 7)
    g.fill()
  }
  g.restore()
  g.save()
  g.beginPath()
  g.rect(w * 3, 0, w, h)
  g.clip()
  g.fillStyle = '#a9dcf2'
  g.fillRect(w * 3, 0, w, h)
  for (let i = 0; i < 70; i++) {
    const x = w * 3 + r() * w,
      y = r() * h,
      s = 60 + r() * 190,
      f = g.createRadialGradient(x, y, 0, x, y, s)
    f.addColorStop(0, r() > 0.45 ? '#e6f8ff99' : '#6fbfe466')
    f.addColorStop(1, '#0000')
    g.fillStyle = f
    g.fillRect(x - s, y - s, s * 2, s * 2)
  }
  g.lineCap = 'round'
  for (let i = 0; i < 46; i++) {
    g.strokeStyle = r() > 0.5 ? '#ffffffa8' : '#5aa9d08a'
    g.lineWidth = 1 + r() * 2.5
    g.beginPath()
    let x = w * 3 + r() * w,
      y = r() * h
    g.moveTo(x, y)
    for (let k = 0; k < 4; k++) g.lineTo((x += (r() - 0.5) * 190), (y += (r() - 0.5) * 190))
    g.stroke()
  }
  for (const x of [0, w - 26]) {
    g.fillStyle = '#ffffffcc'
    g.fillRect(w * 3 + x, 0, 26, h)
  }
  g.restore()
  // Roughness in the green channel: worn asphalt shines a little, ice a lot.
  const q = rough.g
  for (const [n, v] of [
    [0, 205],
    [1, 205],
    [2, 245],
    [3, 34],
  ]) {
    q.fillStyle = `rgb(255,${v},0)`
    q.fillRect(n * 128, 0, 128, 256)
    if (n < 2)
      for (const x of [38, 54, 75, 90]) {
        q.fillStyle = 'rgb(255,158,0)'
        q.fillRect(n * 128 + x - 6, 0, 12, 256)
      }
  }
  const chevron = make(128, 128, false)
  chevron.map.wrapS = T.ClampToEdgeWrapping
  chevron.g.fillStyle = '#0a4a58'
  chevron.g.fillRect(0, 0, 128, 128)
  chevron.g.strokeStyle = '#5ff4ff'
  chevron.g.lineWidth = 26
  for (const y of [-6, 122]) {
    chevron.g.beginPath()
    chevron.g.moveTo(6, y + 54)
    chevron.g.lineTo(64, y)
    chevron.g.lineTo(122, y + 54)
    chevron.g.stroke()
  }
  return { color: color.map, rough: rough.map, chevron: chevron.map }
}
type Prop = { piece: Placed; make: T.Group; kind: string; parts: T.Object3D[] }
const balls: Ball[] = Array.from({ length: 12 }, () => ({
  x: 0,
  y: 0,
  z: 0,
  r: 0,
  tall: 0,
  vx: 0,
  vz: 0,
  bounce: 0,
}))
const up = new T.Vector3(0, 1, 0),
  dir = new T.Vector3(),
  turnTo = new T.Quaternion()
export class Road {
  group = new T.Group()
  private maps = textures()
  private road: T.MeshStandardMaterial
  private mark: T.MeshStandardMaterial
  private boost: T.MeshBasicMaterial
  private cache = new Map<string, Part>()
  private meshes: T.Mesh[] = []
  private props: Prop[] = []
  private lamps?: T.MeshBasicMaterial[]
  private gantry?: T.Group
  constructor(
    parent: T.Object3D,
    readonly finishes: Finishes,
  ) {
    this.road = new T.MeshStandardMaterial({
      map: this.maps.color,
      roughnessMap: this.maps.rough,
      vertexColors: true,
      envMapIntensity: 1,
    })
    this.mark = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
    this.boost = new T.MeshBasicMaterial({
      map: this.maps.chevron,
      color: new T.Color(1.7, 1.7, 1.7),
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
    parent.add(this.group)
  }
  colorOf(p: Placed, i: number, theme: Theme, owner: (id: string) => number | undefined) {
    const { track } = palettes[theme]
    return (
      (p.by && owner(p.by)) ||
      (p.kind.hazard
        ? 0xffc52e
        : p.kind.boost
          ? 0x1fb6c9
          : p.kind.gap || p.kind.loop
            ? track[2]
            : track[i % 2])
    )
  }
  part(p: Placed, theme: Theme, color: number) {
    const key = [p.k, p.x, p.z, p.y, p.d, p.m, p.s, p.rail ? 1 : 0, p.back ? 1 : 0, theme, color].join()
    let part = this.cache.get(key)
    if (!part) {
      if (this.cache.size > 900) this.cache.clear()
      this.cache.set(key, (part = pave(p, theme, color)))
    }
    return part
  }
  // One free-standing piece, for the editor ghost.
  loose(p: Placed, theme: Theme, color: number, look?: T.Material) {
    const g = new T.Group(),
      part = pave(p, theme, color)
    const add = (c: Chunk, m: T.Material) => c.i.length && g.add(new T.Mesh(merge([c]), look ?? m))
    add(part.road, this.road)
    add(part.toy, this.finishes.list.toy)
    add(part.mark, this.mark)
    add(part.boost, this.boost)
    return g
  }
  set(c: Course, owner: (id: string) => number | undefined) {
    this.clear()
    const theme = c.data.theme,
      parts = c.pieces.map((p, i) => this.part(p, theme, this.colorOf(p, i, theme, owner)))
    const add = (g: T.BufferGeometry, m: T.Material, cast: boolean) => {
      const mesh = new T.Mesh(g, m)
      mesh.castShadow = cast
      mesh.receiveShadow = true
      this.meshes.push(mesh)
      this.group.add(mesh)
    }
    if (!parts.length) return
    add(merge(parts.map((p) => p.road)), this.road, false)
    add(merge(parts.map((p) => p.toy)), this.finishes.list.toy, true)
    if (parts.some((p) => p.mark.i.length)) add(merge(parts.map((p) => p.mark)), this.mark, false)
    if (parts.some((p) => p.boost.i.length)) add(merge(parts.map((p) => p.boost)), this.boost, false)
    const props = new Bag(),
      look = palettes[theme]
    for (const p of c.posts) {
      if (p.kind === 'pillar') {
        const high = p.hi + 1.6,
          low = p.lo,
          h = high - low
        props.put(
          turn(
            [
              [0.95, 0],
              [0.62, Math.min(0.9, h * 0.4)],
              [0.55, h - 0.7],
              [1.5, h - 0.05],
              [1.5, h],
            ],
            14,
          ),
          look.pillar,
          pose(p.x, low, p.z),
        )
      } else if (p.kind === 'bumper') {
        const y = p.lo + 0.5
        props.put(
          turn(
            [
              [0.95, 0],
              [0.95, 0.12],
              [0.6, 0.2],
              [0.55, 0.55],
            ],
            22,
          ),
          0xfdf6e6,
          pose(p.x, y, p.z),
        )
        props.put(
          turn(
            [
              [0, 1.5],
              [0.36, 1.46],
              [0.62, 1.3],
              [0.78, 1.05],
              [0.75, 0.8],
              [0.5, 0.62],
            ].reverse() as [number, number][],
            22,
          ),
          0xf0452c,
          pose(p.x, y, p.z),
        )
        props.put(drum(0.8, 0.8, 0.12, 22, 0.05), 0xffc52e, pose(p.x, y + 0.92, p.z))
      }
    }
    if (!props.empty) add(props.build(), this.finishes.list.toy, true)
    for (const p of c.pieces) if (p.kind.hazard && p.kind.hazard !== 'bumper') this.hazard(p)
    const start = c.pieces.find((p) => p.kind.start)
    if (start) this.arch(start, look)
  }
  private hazard(p: Placed) {
    const make = new T.Group(),
      kind = p.kind.hazard!,
      parts: T.Object3D[] = [],
      still = new Bag(),
      put = (b: Bag, parent: T.Object3D) => {
        const m = new T.Mesh(b.build(), this.finishes.list.toy)
        m.castShadow = m.receiveShadow = true
        parent.add(m)
        return m
      }
    if (kind === 'hammer')
      for (let j = 0; j < 2; j++) {
        const s = 12 + j * 16,
          a = [0, 0, 0],
          b = [0, 0, 0]
        for (const [e, o] of [
          [-7.4, a],
          [7.4, b],
        ] as const) {
          spot(p, s, e, at)
          o[0] = at.x
          o[1] = at.y
          o[2] = at.z
        }
        for (const o of [a, b]) {
          still.bar(0x2b3242, [o[0], o[1] - 1.5, o[2]], [o[0], o[1] + 7.6, o[2]], 0.28, 12)
          still.put(ball(12, 8), 0xffc52e, pose(o[0], o[1] + 7.7, o[2], { s: 0.95 }))
        }
        still.bar(0x2b3242, [a[0], a[1] + 7.6, a[2]], [b[0], b[1] + 7.6, b[2]], 0.24, 12)
        const arm = new T.Group(),
          bag = new Bag()
        spot(p, s, 0, at)
        arm.position.set(at.x, at.y + 7.6, at.z)
        bag.put(drum(0.42, 0.42, 0.9, 16), 0xfdf6e6, pose(0, 0, 0))
        bag.put(bar([0, 0, 0], [0, 5.3, 0], 0.14, 10)[0], 0xd6dbe2, bar([0, 0, 0], [0, 5.3, 0], 0.14, 10)[1])
        bag.put(
          turn(
            [
              [0, 5],
              [0.7, 5.08],
              [1.22, 5.5],
              [1.38, 6.2],
              [1.38, 6.7],
              [1.22, 7.3],
              [0.7, 7.68],
              [0, 7.75],
            ],
            26,
          ),
          0xf0452c,
        )
        bag.put(
          turn(
            [
              [1.4, 6.2],
              [1.44, 6.26],
              [1.44, 6.6],
              [1.4, 6.66],
            ],
            26,
          ),
          0xfdf6e6,
        )
        put(bag, arm)
        make.add(arm)
        parts.push(arm)
      }
    else if (kind === 'spinner') {
      const arm = new T.Group(),
        bag = new Bag()
      spot(p, 20, 0, at)
      arm.position.set(at.x, at.y, at.z)
      still.put(
        turn(
          [
            [1.3, 0],
            [1.2, 0.16],
            [0.9, 0.24],
            [0.82, 1.3],
          ],
          26,
        ),
        0x2b3242,
        pose(at.x, at.y, at.z),
      )
      bag.put(
        turn(
          [
            [0.95, 0.45],
            [0.95, 1.1],
            [0.7, 1.35],
            [0, 1.45],
          ],
          26,
        ),
        0xf0452c,
      )
      bag.put(drum(0.52, 0.58, 5.4, 18, 0.2), 0xfdf6e6, pose(0, 0.75, 3, { rx: Math.PI / 2 }))
      for (const z of [1.7, 3, 4.3])
        bag.put(drum(0.62, 0.62, 0.55, 18, 0.05), 0xf0452c, pose(0, 0.75, z, { rx: Math.PI / 2 }))
      bag.put(ball(), 0xffc52e, pose(0, 0.75, 5.6, { s: 1.3 }))
      put(bag, arm)
      make.add(arm)
      parts.push(arm)
    } else
      for (let j = 0; j < 2; j++) {
        const block = new T.Group(),
          bag = new Bag(),
          s = 10 + j * 20
        const a = [0, 0, 0]
        spot(p, s, -5.6, at)
        a[0] = at.x
        a[1] = at.y + 0.04
        a[2] = at.z
        spot(p, s, 5.6, at)
        still.bar(0x2b3242, a, [at.x, at.y + 0.04, at.z], 0.13, 8)
        block.rotation.y = Math.atan2(at.tx, at.tz)
        bag.put(slab(3.9, 1.75, 2, 0.16, 2), 0x2b74e8, pose(0, 0.98, 0))
        bag.put(slab(3.94, 0.5, 2.04, 0.12, 2), 0xfdf6e6, pose(0, 0.98, 0))
        for (const e of [-1, 1])
          for (const z of [-1.03, 1.03])
            bag.put(ball(12, 8), 0xffc52e, pose(e * 1.1, 0.98, z, { sx: 0.6, sy: 0.6, sz: 0.14 }))
        put(bag, block)
        make.add(block)
        parts.push(block)
      }
    if (!still.empty) put(still, make)
    this.group.add(make)
    this.props.push({ piece: p, make, kind, parts })
  }
  private arch(p: Placed, look: Palette) {
    const g = (this.gantry = new T.Group()),
      bag = new Bag()
    spot(p, 34, 0, at)
    g.position.set(at.x, at.y, at.z)
    g.rotation.y = Math.atan2(-at.tx, -at.tz)
    for (const e of [-1, 1]) {
      bag.put(
        turn(
          [
            [0.9, -1.4],
            [0.85, 0.3],
            [0.5, 0.6],
            [0.42, 6.2],
          ],
          18,
        ),
        look.track[0],
        pose(e * 7.6, 0, 0),
      )
      for (const y of [1.6, 3.2, 4.8]) bag.put(drum(0.52, 0.52, 0.5, 18, 0.06), 0xfdf6e6, pose(e * 7.6, y, 0))
      bag.put(ball(), 0xffc52e, pose(e * 7.6, 6.95, 0, { s: 1.15 }))
    }
    bag.put(slab(16.6, 1.5, 0.7, 0.2, 2), look.track[0], pose(0, 6, 0))
    bag.put(slab(5.4, 1.16, 1, 0.16, 2), 0x20242e, pose(0, 5.95, 0))
    for (const z of [-0.37, 0.37])
      for (const e of [-1, 1])
        for (let i = 0; i < 12; i++)
          for (let j = 0; j < 3; j++)
            bag.put(
              slab(0.36, 0.36, 0.03, 0),
              (i + j) % 2 ? 0xfdf6e6 : 0x20242e,
              pose(e * (3.1 + i * 0.36), 5.64 + j * 0.36, z),
            )
    const m = new T.Mesh(bag.build(), this.finishes.list.toy)
    m.castShadow = m.receiveShadow = true
    g.add(m)
    this.lamps = Array.from({ length: 4 }, () => new T.MeshBasicMaterial({ color: 0x240806 }))
    const disc = new T.SphereGeometry(0.4, 20, 12)
    this.lamps.forEach((mat, i) => {
      for (const z of [-0.42, 0.42]) {
        const l = new T.Mesh(disc, mat)
        l.position.set(-1.8 + i * 1.2, 5.95, z)
        l.scale.z = 0.5
        g.add(l)
      }
    })
    this.group.add(g)
  }
  // 0 dark, 1 to 4 red lamps, 5 green
  lights(n: number) {
    this.lamps?.forEach((m, i) =>
      n === 5
        ? m.color.setRGB(0.4, 4, 0.9)
        : i < n
          ? m.color.setRGB(4.6, 0.3, 0.16)
          : m.color.setRGB(0.05, 0.02, 0.02),
    )
  }
  // Hazards follow the race clock, in ticks.
  update(clock: number, t: number) {
    this.maps.chevron.offset.y = (-t * 1.6) % 1
    for (const q of this.props) {
      const n = hazard(q.piece, clock, balls)
      if (!n) continue
      if (q.kind === 'hammer')
        q.parts.forEach((o, j) => {
          const b = balls[j]
          o.quaternion.setFromUnitVectors(
            up,
            dir.set(b.x - o.position.x, b.y - o.position.y, b.z - o.position.z).normalize(),
          )
        })
      else if (q.kind === 'spinner')
        q.parts[0].quaternion.copy(
          turnTo.setFromAxisAngle(
            up,
            Math.atan2(balls[2].x - q.parts[0].position.x, balls[2].z - q.parts[0].position.z),
          ),
        )
      else
        q.parts.forEach((o, j) => {
          const a = balls[j * 2],
            b = balls[j * 2 + 1]
          o.position.set((a.x + b.x) / 2, a.y - 0.9, (a.z + b.z) / 2)
        })
    }
  }
  private clear() {
    for (const m of this.meshes) {
      m.removeFromParent()
      m.geometry.dispose()
    }
    this.meshes = []
    for (const o of [...this.props.map((p) => p.make), ...(this.gantry ? [this.gantry] : [])]) {
      o.removeFromParent()
      o.traverse((n) => n instanceof T.Mesh && n.geometry.dispose())
    }
    this.lamps?.forEach((m) => m.dispose())
    this.props = []
    this.gantry = this.lamps = undefined
  }
  dispose() {
    this.clear()
    for (const m of [this.road, this.mark, this.boost, this.maps.color, this.maps.rough, this.maps.chevron])
      m.dispose()
  }
}
