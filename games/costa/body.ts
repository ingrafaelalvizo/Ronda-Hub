// Car models: lofted body and greenhouse, merged trim, spoked wheels, lights and dents.
import * as T from 'three'
import type { Root, World } from '../common/stage'
import { clamp } from '../common/net'
import { garage, type Shape } from './cars'
import { Kit, solid } from './kit'
const read = (keys: [number, number][], z: number) => {
  let i = 0
  while (i < keys.length - 2 && keys[i + 1][0] < z) i++
  const [a, u] = keys[i],
    [b, v] = keys[i + 1],
    f = clamp((z - a) / (b - a), 0, 1)
  return u + (v - u) * (f * f * (3 - 2 * f) * 0.6 + f * 0.4)
}
// Joins cross sections given as [x, y] lists that run from left to right.
function loft(sections: { z: number; p: [number, number][] }[], caps = true) {
  const pos: number[] = [],
    index: number[] = [],
    n = sections[0].p.length
  for (const s of sections) for (const [x, y] of s.p) pos.push(x, y, s.z)
  for (let i = 0; i < sections.length - 1; i++)
    for (let k = 0; k < n - 1; k++) {
      const a = i * n + k,
        b = a + 1,
        c = a + n,
        d = c + 1
      index.push(a, c, b, b, c, d)
    }
  if (caps)
    for (const [s, flip] of [
      [sections[0], false],
      [sections.at(-1)!, true],
    ] as const) {
      const at = pos.length / 3
      for (const [x, y] of s.p) pos.push(x, y, s.z)
      const y0 = s.p[0][1]
      pos.push(0, y0, s.z)
      for (let k = 0; k < n - 1; k++)
        index.push(...(flip ? [at + k + 1, at + k, at + n] : [at + k, at + k + 1, at + n]))
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
const mirror = (right: [number, number][]) =>
  [...right.map(([x, y]) => [-x, y] as [number, number]), ...right.slice(0, -1).reverse()] as [
    number,
    number,
  ][]
const arch = (s: Shape) => s.wheel + 0.065
// Right half of the body at z, from sill to centre line. Doubled points keep a hard crease.
function section(s: Shape, z: number): [number, number][] {
  const L = s.length / 2,
    R = arch(s),
    h = read(s.half, z),
    top = read(s.top, z),
    belt = Math.min(read(s.belt, z), top - 0.02),
    end = Math.max(0, 1 - (L - Math.abs(z)) / 0.35)
  let low = s.floor + end * 0.05
  for (const a of s.axles)
    if (Math.abs(z - a) < R) low = Math.max(low, s.wheel + Math.sqrt(R * R - (z - a) ** 2) * 0.98)
  const flare = s.axles.some((a) => Math.abs(z - a) < R + 0.14) ? 1.025 : 1,
    rise = Math.max(0.03, belt - low),
    up = top - belt
  return [
    [h * 0.94 * flare, low],
    [h * flare, low + rise * 0.17],
    [h * flare, low + rise * 0.17],
    [h * 0.972 * flare, low + rise * 0.48],
    [h * 1.006, low + rise * 0.84],
    [h * 1.006, low + rise * 0.84],
    [h * 0.95, belt + up * 0.14],
    [h * 0.83, belt + up * 0.6],
    [h * 0.6, belt + up * 0.86],
    [h * 0.6, belt + up * 0.86],
    [h * 0.3, top - 0.004],
    [0, top],
  ]
}
function hull(s: Shape) {
  const L = s.length / 2,
    zs = new Set<number>()
  for (let i = 0; i <= 44; i++) zs.add(+(-L + (s.length * i) / 44).toFixed(3))
  const R = arch(s)
  for (const a of s.axles)
    for (let i = 0; i <= 14; i++) zs.add(+(a - Math.cos((i / 14) * Math.PI) * R).toFixed(3))
  const list = [...zs].sort((a, b) => a - b).filter((z, i, v) => !i || z - v[i - 1] > 0.004)
  return loft(list.map((z) => ({ z, p: mirror(section(s, z)) })))
}
function roofline(s: Shape, z: number) {
  const [a, b, c, d] = s.cabin,
    ease = (f: number) => Math.sin((clamp(f, 0, 1) * Math.PI) / 2)
  const base = read(s.top, z) - 0.03
  if (z < b) return base + (s.roof - 0.02 - base) * ease((z - a) / (b - a)) ** 0.92
  if (z <= c) return s.roof - 0.02 * ((2 * z - b - c) / (c - b)) ** 2
  return base + (s.roof - 0.02 - base) * (1 - ((z - c) / (d - c)) ** 1.55)
}
function cabin(s: Shape, from: number, to: number, roof: boolean) {
  const out = []
  for (let i = 0; i <= 26; i++) {
    const z = from + ((to - from) * i) / 26,
      y = roofline(s, z),
      low = read(s.top, z) - 0.05,
      f = clamp((y - low) / (s.roof - low), 0, 1),
      wide = read(s.half, z) * 0.83,
      edge = wide + (s.roofHalf - wide) * f,
      k = roof ? 1.012 : 1,
      up = roof ? 0.012 : 0
    const p: [number, number][] = roof
      ? [
          [edge * k, y - 0.075],
          [edge * 0.93 * k, y - 0.02 + up],
          [edge * 0.6, y + up],
          [0, y + 0.008 + up],
        ]
      : [
          [wide, low],
          [wide + (edge - wide) * 0.55, low + (y - low) * 0.55],
          [edge, Math.max(low, y - 0.07)],
          [edge * 0.93, y - 0.02],
          [edge * 0.6, y],
          [0, y + 0.008],
        ]
    out.push({ z, p: mirror(p) })
  }
  return loft(out, roof)
}
function strip(s: Shape, x0: number, x1: number, from: number, to: number, height: (z: number) => number) {
  const pos: number[] = [],
    index: number[] = [],
    n = 18
  for (let i = 0; i <= n; i++) {
    const z = from + ((to - from) * i) / n
    pos.push(x0, height(z), z, x1, height(z), z)
    if (i < n) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
const dark = 0x0d1016,
  grey = 0x2a2f38
export type Rig = {
  body: T.Group
  wheels: { hub: T.Group; roll: T.Object3D; front: boolean }[]
  brake: T.MeshBasicMaterial
  head: T.MeshBasicMaterial
  flames: T.Mesh[]
  dent: (x: number, z: number, power: number) => void
  heal: () => void
  shape: Shape
}
let wheelCache = new WeakMap<World, Map<number, T.BufferGeometry>>()
function wheel(w: World, n: number, s: Shape) {
  let cache = wheelCache.get(w)
  if (!cache) wheelCache.set(w, (cache = new Map()))
  let g = cache.get(n)
  if (g) return g
  const k = new Kit(),
    r = s.wheel,
    wide = 0.27
  const tyre = new T.LatheGeometry(
    [
      [r * 0.68, -wide / 2 + 0.01],
      [r * 0.9, -wide / 2],
      [r * 0.985, -wide / 2 + 0.035],
      [r, 0],
      [r * 0.985, wide / 2 - 0.035],
      [r * 0.9, wide / 2],
      [r * 0.68, wide / 2 - 0.01],
    ].map(([x, y]) => new T.Vector2(x, y)),
    28,
  )
  const lie = new T.Matrix4().makeRotationZ(Math.PI / 2)
  k.add(tyre, 0x0b0c10, lie)
  k.add(
    new T.LatheGeometry(
      [
        [r * 0.72, wide / 2 - 0.005],
        [r * 0.66, wide / 2 - 0.02],
        [r * 0.64, -wide / 2 + 0.03],
      ].map(([x, y]) => new T.Vector2(x, y)),
      28,
    ),
    s.rim,
    lie,
  )
  for (const d of [1, -1]) {
    k.tube(0x1a1d24, d * 0.035, 0, 0, r * 0.62, 0.02, { rz: Math.PI / 2, sides: 20 })
    k.tube(s.rim, d * (wide / 2 - 0.035), 0, 0, r * 0.17, 0.05, { rz: Math.PI / 2, sides: 12 })
    for (let i = 0; i < s.spokes; i++) {
      const a = (i / s.spokes) * Math.PI * 2,
        q = s.spokes > 7 ? 0.03 : 0.058
      k.beam(
        s.rim,
        [d * (wide / 2 - 0.03), Math.sin(a) * r * 0.12, Math.cos(a) * r * 0.12],
        [d * (wide / 2 - 0.02), Math.sin(a) * r * 0.69, Math.cos(a) * r * 0.69],
        q,
        q * 1.1,
      )
    }
  }
  k.tube(0x6d737d, 0, 0, 0, r * 0.48, 0.045, { rz: Math.PI / 2, sides: 20 })
  g = k.geometry()
  cache.set(n, g)
  return g
}
export function car(w: World, root: Root, n: number, paintColor?: number, ghost = false): Rig {
  const { shape: s, paint, trim } = garage[n],
    color = paintColor ?? paint
  const L = s.length / 2,
    body = new T.Group(),
    skin = new Kit(),
    parts = new Kit(),
    front = new Kit(),
    rear = new Kit()
  root.add(body)
  const halfAt = (z: number) => read(s.half, z),
    topAt = (z: number) => read(s.top, z),
    beltAt = (z: number) => read(s.belt, z)
  skin.add(hull(s), color)
  skin.add(cabin(s, s.cabin[1] - 0.06, s.cabin[2] + 0.08, true), color)
  const [za, zb, zc, zd] = s.cabin
  for (const d of [-1, 1]) {
    // Pillars follow the edge of the glass.
    const edge = (z: number): number[] => {
      const y = roofline(s, z),
        low = topAt(z) - 0.05,
        f = clamp((y - low) / (s.roof - low), 0, 1),
        wide = halfAt(z) * 0.83
      return [d * (wide + (s.roofHalf - wide) * f + 0.004), Math.max(low + 0.02, y - 0.055), z]
    }
    const run = (from: number, to: number, size: number) => {
      for (let i = 0; i < 5; i++)
        skin.beam(
          color,
          edge(from + ((to - from) * i) / 5),
          edge(from + ((to - from) * (i + 1)) / 5),
          size,
          0.045,
        )
    }
    run(za + 0.05, zb, 0.05)
    run(zc, zd - 0.08, 0.13)
    const mid = zb + (zc - zb) * 0.62,
      top = edge(mid)
    parts.beam(dark, [d * halfAt(mid) * 0.835, beltAt(mid) + 0.04, mid], [top[0], top[1], mid], 0.075, 0.03)
    // Mirrors
    const zm = za + (zb - za) * 0.62
    skin.box(color, d * (halfAt(zm) * 0.9 + 0.1), topAt(zm) + 0.13, zm, 0.2, 0.12, 0.13, {
      round: 0.045,
      ry: d * -0.2,
    })
    parts.beam(
      dark,
      [d * halfAt(zm) * 0.8, topAt(zm) + 0.03, zm],
      [d * (halfAt(zm) * 0.9 + 0.06), topAt(zm) + 0.1, zm],
      0.035,
    )
    // Panel gaps follow the body section, or run along it at one height.
    const gapAt = (z: number, from: number, to: number) => {
      const p = section(s, z)
      for (let i = from; i < to; i++)
        if (p[i][0] !== p[i + 1][0])
          parts.beam(dark, [d * p[i][0], p[i][1], z], [d * p[i + 1][0], p[i + 1][1], z], 0.014, 0.016)
    }
    const along = (i: number, from: number, to: number, size = 0.014) => {
      for (let k = 0; k < 8; k++) {
        const [a, b] = [k, k + 1].map((v) => {
          const z = from + ((to - from) * v) / 8,
            p = section(s, z)[i]
          return [d * p[0], p[1], z]
        })
        parts.beam(dark, a, b, size, size)
      }
    }
    const R = arch(s),
      noseCut = Math.max(-L + 0.28, s.axles[0] - R - 0.1),
      tailCut = Math.min(L - 0.24, s.axles[1] + R + 0.1)
    for (const z of [zb - 0.28, mid + 0.18]) gapAt(z, 1, 7)
    gapAt(noseCut, 1, 11)
    gapAt(tailCut, 1, 7)
    along(9, noseCut, za + 0.02)
    if (L - 0.24 - zd > 0.15) along(9, zd, L - 0.24)
    along(7, za + 0.12, Math.min(zd, L - 0.1), 0.026)
    for (const a of s.axles)
      for (let k = 0; k < 9; k++) {
        const [u, v] = [k, k + 1].map((v) => {
          const q = (v / 9) * Math.PI,
            z = a - Math.cos(q) * R
          return [d * halfAt(z) * 0.985, s.wheel + Math.sin(q) * R * 0.98, z]
        })
        parts.beam(dark, u, v, 0.055, 0.022)
      }
    // Handle and sill
    parts.box(grey, d * halfAt(mid) * 1.002, beltAt(mid) - 0.13, mid + 0.02, 0.03, 0.035, 0.17, {
      round: 0.012,
    })
    parts.box(
      dark,
      d * halfAt(0) * 0.97,
      s.floor + 0.045,
      (s.axles[0] + s.axles[1]) / 2,
      0.14,
      0.13,
      s.axles[1] - s.axles[0] - s.wheel * 2.3,
      { round: 0.03 },
    )
    for (const a of s.axles) {
      const roof = Math.min(s.wheel * 1.75, beltAt(a) - 0.06)
      parts.box(
        dark,
        d * halfAt(a) * 0.58,
        (roof + s.wheel * 0.6) / 2,
        a,
        halfAt(a) * 0.46,
        roof - s.wheel * 0.6,
        s.wheel * 2.1,
      )
    }
    if (s.vents)
      for (let i = 0; i < 3; i++)
        parts.box(
          dark,
          d * halfAt(0.7) * 1.0,
          beltAt(0.7) - 0.16 - i * 0.075,
          0.62 + i * 0.05,
          0.05,
          0.035,
          0.34,
          { rx: 0.15 },
        )
    // Lamps
    const zf = -L + 0.15,
      xf = halfAt(zf) * 0.7,
      yf = beltAt(zf) + 0.015
    const angled = (x: number, y: number, k: number, out: number) =>
      [
        d * (x + k * Math.cos(0.42) - out * Math.sin(0.42)),
        y,
        zf + k * Math.sin(0.42) - out * Math.cos(0.42),
      ] as const
    // Black housing, two chrome projectors and a light strip on top
    const unit = (wide: number, high: number) => {
      const o = { ry: d * -0.42 }
      parts.box(dark, ...angled(xf, yf, 0, 0.02), wide + 0.08, high, 0.22, { ...o, round: 0.03 })
      front.box(0xfff3da, ...angled(xf, yf + high * 0.32, 0, 0.055), wide, 0.024, 0.17, o)
      const r = high * 0.27
      for (const k of [-0.24, 0.24]) {
        const [x, y, z] = angled(xf, yf - high * 0.12, wide * k, 0.1)
        parts.tube(0xaab2bd, x, y, z, r, 0.1, { rx: Math.PI / 2, sides: 18 })
        front.tube(0xfff3da, x, y, z - 0.01, r * 0.66, 0.1, { rx: Math.PI / 2, sides: 16 })
      }
    }
    if (s.lamps === 'slit') unit(0.46, 0.13)
    else if (s.lamps === 'block') unit(0.4, 0.19)
    else
      for (const k of s.lamps === 'quad' ? [0.02, -0.24] : [0]) {
        const x = d * (xf + k + 0.02)
        parts.tube(dark, x, yf, zf - 0.02, 0.135, 0.22, { rx: Math.PI / 2, sides: 20 })
        parts.tube(0xaab2bd, x, yf, zf - 0.03, 0.112, 0.225, { rx: Math.PI / 2, sides: 20 })
        front.tube(0xfff3da, x, yf, zf - 0.035, 0.08, 0.225, { rx: Math.PI / 2, sides: 18 })
      }
    const zr = L - 0.05,
      xr = halfAt(zr) * 0.72,
      yr = beltAt(zr) - 0.03
    parts.box(dark, d * xr, yr, zr, halfAt(zr) * 0.56, 0.2, 0.1, { round: 0.03 })
    if (s.tail === 'round')
      for (const k of [0.1, -0.12])
        rear.tube(0xff2a30, d * (xr + k), yr, zr + 0.03, 0.075, 0.09, { rx: Math.PI / 2, sides: 16 })
    else
      rear.box(0xff2a30, d * xr, yr, zr + 0.02, halfAt(zr) * 0.48, s.tail === 'block' ? 0.13 : 0.05, 0.1, {
        round: 0.02,
      })
    // Exhausts and diffuser
    parts.tube(0x858c96, d * halfAt(L) * 0.55, s.floor + 0.13, L - 0.02, 0.055, 0.16, {
      rx: Math.PI / 2,
      sides: 14,
    })
    parts.tube(0x050506, d * halfAt(L) * 0.55, s.floor + 0.13, L + 0.002, 0.043, 0.125, {
      rx: Math.PI / 2,
      sides: 14,
    })
    for (const q of [0.12, 0.32]) parts.box(dark, d * q, s.floor + 0.06, L - 0.1, 0.02, 0.16, 0.34)
    if (s.lightbar) parts.box(0x2ff0e2, d * halfAt(0) * 0.96, s.floor + 0.12, 0, 0.03, 0.02, 1.5)
    if (s.stripe === 'side') {
      const g = strip(s, 0, 0, -L * 0.42, L * 0.5, () => 0),
        p = g.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i),
          low = s.floor + (beltAt(z) - s.floor) * (i % 2 ? 0.66 : 0.4)
        p.setXYZ(i, d * (halfAt(z) * 1.008 + 0.006), low, z)
      }
      if (d < 0) g.setIndex([...g.index!.array].reverse())
      g.computeVertexNormals()
      parts.add(g, trim)
    }
  }
  if (s.tail === 'bar' || s.tail === 'slit')
    rear.box(0xff2a30, 0, beltAt(L - 0.05) - 0.03, L - 0.02, halfAt(L) * 1.3, 0.035, 0.08, { round: 0.015 })
  // Nose: grille, splitter, badge and plates
  const nose = s.floor + (beltAt(-L) - s.floor) * 0.42
  parts.box(dark, 0, nose, -L + 0.01, halfAt(-L) * 1.25, (beltAt(-L) - s.floor) * 0.42, 0.09, {
    round: 0.035,
  })
  for (let i = -1; i <= 1; i++)
    parts.box(grey, 0, nose + i * 0.045, -L - 0.035, halfAt(-L) * 1.16, 0.012, 0.02)
  parts.box(dark, 0, s.floor + 0.015, -L + 0.16, halfAt(-L + 0.2) * 1.7, 0.04, 0.38, { round: 0.015 })
  parts.box(dark, 0, s.floor + 0.06, L - 0.12, halfAt(L) * 1.7, 0.2, 0.26, { round: 0.04 })
  parts.box(0xf3f0e6, 0, beltAt(L) - 0.19, L + 0.006, 0.46, 0.12, 0.02)
  parts.box(dark, 0, s.floor + 0.05, 0, halfAt(0) * 1.7, 0.08, s.length * 0.86)
  if (s.stripe === 'twin')
    for (const d of [-1, 1]) {
      const a = d > 0 ? 0.07 : -0.25,
        b = a + 0.18
      parts.add(
        strip(s, a, b, -L + 0.03, za + 0.05, (z) => topAt(z) + 0.006),
        trim,
      )
      parts.add(
        strip(s, a, b, zb - 0.05, zc + 0.05, (z) => roofline(s, z) + 0.028),
        trim,
      )
      parts.add(
        strip(s, a, b, zd - 0.02, L - 0.02, (z) => topAt(z) + 0.006),
        trim,
      )
    }
  if (s.scoop) {
    skin.box(color, 0, topAt(-L * 0.55) + 0.05, -L * 0.52, 0.52, 0.12, 0.62, { round: 0.045, rx: -0.04 })
    parts.box(dark, 0, topAt(-L * 0.55) + 0.065, -L * 0.52 - 0.29, 0.42, 0.06, 0.07)
  }
  const wingAt = L - 0.2,
    deck = topAt(wingAt)
  if (s.wing === 'lip')
    skin.box(color, 0, deck + 0.03, L - 0.14, halfAt(wingAt) * 1.62, 0.045, 0.2, { rx: 0.22, round: 0.02 })
  if (s.wing === 'duck')
    skin.box(color, 0, deck + 0.05, L - 0.15, halfAt(wingAt) * 1.72, 0.07, 0.24, { rx: 0.42, round: 0.03 })
  if (s.wing === 'high' || s.wing === 'blade') {
    const up = s.wing === 'high' ? 0.42 : 0.24
    parts.box(s.wing === 'high' ? trim : dark, 0, deck + up, L - 0.17, halfAt(wingAt) * 1.94, 0.04, 0.34, {
      rx: 0.14,
      round: 0.018,
    })
    for (const d of [-1, 1]) {
      parts.box(dark, d * halfAt(wingAt) * 0.6, deck + up / 2, L - 0.2, 0.035, up, 0.18)
      skin.box(color, d * halfAt(wingAt) * 0.98, deck + up - 0.01, L - 0.17, 0.03, 0.17, 0.4, {
        round: 0.012,
      })
    }
  }
  const paintMaterial = new T.MeshPhysicalMaterial({
    vertexColors: true,
    metalness: 0.32,
    roughness: 0.38,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.5,
  })
  const glassMaterial = new T.MeshStandardMaterial({
    color: 0x3c4a5a,
    metalness: 0.95,
    roughness: 0.04,
    envMapIntensity: 1.5,
    side: T.DoubleSide,
  })
  const head = new T.MeshBasicMaterial({ color: 0xfff0d2 }),
    brake = new T.MeshBasicMaterial({ color: 0xff2028 })
  // Small trim stays out of the shadow map and the street reflection.
  const mesh = (g: T.BufferGeometry, m: T.Material, parent: Root = body, main = true) => {
    const o = new T.Mesh(g, m)
    o.castShadow = main
    o.receiveShadow = true
    if (main) o.layers.enable(1)
    parent.add(o)
    return o
  }
  const shell = mesh(skin.geometry(), paintMaterial)
  mesh(cabin(s, za, zd, false), glassMaterial)
  const trimMaterial = solid(0.42, 0.25)
  mesh(parts.geometry(), trimMaterial, body, false)
  for (const o of [mesh(front.geometry(), head), mesh(rear.geometry(), brake)]) o.castShadow = false
  const tyre = solid(0.55, 0.3),
    geometry = wheel(w, n, s)
  const wheels = s.axles.flatMap((z, i) =>
    [-1, 1].map((d) => {
      const hub = new T.Group()
      hub.position.set(d * (halfAt(z) - 0.115), s.wheel, z)
      root.add(hub)
      const roll = mesh(geometry, tyre, hub)
      return { hub, roll, front: i === 0 }
    }),
  )
  if (ghost)
    root.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      o.material = new T.MeshBasicMaterial({
        color: 0x5fe9ff,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      })
      o.castShadow = false
    })
  const flames = [-1, 1].map((d) => {
    const m = new T.Mesh(
      new T.ConeGeometry(0.13, 1.5, 14, 4, true).rotateX(Math.PI / 2).translate(0, 0, 0.72),
      new T.MeshBasicMaterial({
        transparent: true,
        opacity: 0.85,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    m.add(
      new T.Mesh(
        new T.ConeGeometry(0.06, 0.8, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.4),
        new T.MeshBasicMaterial({ color: new T.Color(5, 5, 5) }),
      ),
    )
    m.position.set(d * halfAt(L) * 0.55, s.floor + 0.13, L)
    m.visible = false
    body.add(m)
    return m
  })
  const place = shell.geometry.getAttribute('position') as T.BufferAttribute,
    rest = place.array.slice()
  return {
    body,
    wheels,
    brake,
    head,
    flames,
    shape: s,
    dent(x, z, power) {
      const v = place.array,
        depth = Math.min(0.13, power * 0.008)
      for (let i = 0; i < v.length; i += 3) {
        const d = Math.hypot(v[i] - x, (v[i + 2] - z) * 0.8)
        if (d > 0.95) continue
        // Neighbouring faces share the same crease pattern, so the skin stays closed.
        const f =
          (1 - d / 0.95) *
          depth *
          (0.55 + 0.45 * Math.sin(rest[i] * 17 + rest[i + 1] * 23 + rest[i + 2] * 19))
        v[i] -= Math.sign(x) * f * Math.min(1, Math.abs(x))
        v[i + 1] -= f * 0.25
        v[i + 2] -= Math.sign(z) * f * Math.min(1, Math.abs(z) / 1.6)
      }
      place.needsUpdate = true
    },
    heal() {
      place.array.set(rest)
      place.needsUpdate = true
    },
  }
}
// Everyday traffic: four plain vehicles that share a low triangle count.
export function commuter(kind: number) {
  const k = new Kit(),
    white = 0xffffff,
    glass = 0x101a26
  const van = kind === 2,
    truck = kind === 3
  k.box(white, 0, 0.68, 0, 1.92, 0.62, 4.5, { round: 0.14 })
  k.box(dark, 0, 0.36, 0, 1.86, 0.22, 4.3)
  if (van) {
    k.box(white, 0, 1.45, 0.35, 1.84, 1.15, 3.5, { round: 0.13 })
    k.box(glass, 0, 1.42, -1.42, 1.66, 0.62, 0.5, { rx: -0.45 })
    for (const d of [-1, 1]) k.box(glass, d * 0.92, 1.45, -0.75, 0.03, 0.5, 0.95)
  } else {
    k.box(glass, 0, 1.2, truck ? -0.35 : 0.15, 1.62, 0.56, truck ? 1.5 : 2.3, { round: 0.18 })
    k.box(white, 0, 1.47, truck ? -0.3 : 0.2, 1.42, 0.09, truck ? 1.1 : 1.45, { round: 0.04 })
    if (truck) for (const d of [-1, 1]) k.box(white, d * 0.9, 1.05, 1.35, 0.1, 0.24, 1.7)
    if (kind === 1) k.box(0xffd23c, 0, 1.62, 0.1, 0.62, 0.2, 0.26, { round: 0.05 })
  }
  for (const d of [-1, 1])
    for (const z of [-1.4, 1.4]) {
      k.tube(0x0b0c10, d * 0.86, 0.35, z, 0.35, 0.24, { rz: Math.PI / 2, sides: 16 })
      k.tube(0x8b929c, d * 0.985, 0.35, z, 0.2, 0.03, { rz: Math.PI / 2, sides: 10 })
    }
  k.box(dark, 0, 0.5, -2.22, 1.3, 0.2, 0.08)
  return k.geometry()
}
export function commuterLamps() {
  const head = new Kit(),
    tail = new Kit()
  for (const d of [-1, 1]) {
    head.box(0xfff0d0, d * 0.68, 0.76, -2.23, 0.4, 0.14, 0.08)
    tail.box(0xff2a2a, d * 0.7, 0.8, 2.23, 0.36, 0.16, 0.08)
  }
  return [head.geometry(), tail.geometry()]
}
