// Plants, corals, junk, ice, islands, boats, nets and everything edible.
import * as T from 'three'
import { clamp, rng } from '../common/net'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Root, World } from '../common/stage'
import { foods, type Food } from './data'
import { netSize } from './fleet'
import { blend, fin, Forge, loft, sea, skin, tube, type Vec } from './forge'
import { chunk } from './sea'
import { leafShade, leafSkin, species, sprout } from './growth'
import { built, deck, isleAt } from './land'
import { stoneSkin } from './soil'
import {
  alive,
  beds,
  blocks,
  dens,
  floor,
  isles,
  member,
  noise,
  safe,
  zoneAt,
  whaleFallSite,
  type Den,
  type Isle,
  type School,
} from './world'

const lump = (seed: number, detail: number, amp: number, flat = 1) => {
  const g = new T.IcosahedronGeometry(0.5, detail),
    p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      k =
        1 +
        (noise(x * 3.1 + seed, z * 3.1 + y * 2.3) - 0.5) * amp +
        (noise(x * 7 + y * 6, z * 7 + seed) - 0.5) * amp * 0.4
    p.setXYZ(i, x * k, y * k * flat, z * k)
  }
  g.computeVertexNormals()
  return g
}
// Broken stone: a ball cut by flat planes, with worn edges.
const boulder = (seed: number, detail: number, size: Vec, dark: number, light: number) => {
  const r = rng(seed),
    faces = Array.from({ length: 15 }, () => {
      const y = r() * 2 - 1,
        a = r() * 6.28,
        q = Math.sqrt(1 - y * y)
      return [Math.cos(a) * q, y, Math.sin(a) * q, 0.32 + r() * 0.17]
    }),
    g = mergeVertices(new T.IcosahedronGeometry(1, detail).deleteAttribute('normal').deleteAttribute('uv')),
    p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    let sum = 1.9 ** 14
    for (const [a, b, c, d] of faces) sum += (Math.max(0, x * a + y * b + z * c) / d) ** 14
    const k = sum ** (-1 / 14) * (1 + (noise(x * 4 + seed, z * 4 + y * 5) - 0.5) * 0.14)
    p.setXYZ(i, x * k * size[0], y * k * size[1], z * k * size[2])
  }
  g.computeVertexNormals()
  return new Forge()
    .shape(g, [0, 0.08, 0], [1, 1, 1], [0, 0, 0], (q, u) =>
      blend(dark, light, clamp(q * 0.45 + 0.5 + (noise(u * 6, q * 5 + seed) - 0.5) * 0.5, 0, 1)),
    )
    .build()
}
// Ice pushed up by the pack: leaning blue plates.
const shard = (detail: number) => {
  const f = new Forge(),
    r = rng(19)
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4,
      d = Math.sqrt(i) * 0.32,
      h = 1.25 - i * 0.12
    f.shape(
      boulder(40 + i, detail, [0.3 + r() * 0.15, h, 0.55 + r() * 0.3], 0x6fb4d4, 0xf1faff),
      [Math.cos(a) * d, h * 0.22, Math.sin(a) * d],
      [1, 1, 1],
      [(r() - 0.5) * 0.9, a, 0.35 + r() * 0.5],
    )
  }
  return f.build()
}
const stones: Record<string, (lite?: boolean) => T.BufferGeometry> = {
  rock: (lite) => boulder(3, lite ? 2 : 6, [1, 0.8, 1], 0x56565a, 0x9a958a),
  slab: (lite) => boulder(8, lite ? 2 : 6, [1.45, 0.5, 0.95], 0x4c5560, 0x8b959c),
  shard: (lite) => shard(lite ? 1 : 3),
}
function strands(
  n: number,
  high: number,
  wide: number,
  spread: number,
  colors: [number, number],
  seed: number,
  bow = 0.25,
) {
  const r = rng(seed),
    pos: number[] = [],
    tint: number[] = [],
    move: number[] = [],
    index: number[] = [],
    c = new T.Color()
  for (let k = 0; k < n; k++) {
    const a = r() * 6.28,
      d = Math.sqrt(r()) * spread,
      h = high * (0.6 + r() * 0.5),
      face = r() * 6.28,
      lean = bow * (0.4 + r()),
      base = pos.length / 3,
      steps = 5
    for (let i = 0; i <= steps; i++) {
      const f = i / steps,
        w = wide * Math.sin(Math.PI * (0.2 + f * 0.8)) ** 0.8 * 0.5 + 0.002
      for (const s of [-1, 1]) {
        pos.push(
          Math.cos(a) * d + Math.cos(face) * w * s + Math.cos(a) * lean * h * f * f,
          h * f,
          Math.sin(a) * d + Math.sin(face) * w * s + Math.sin(a) * lean * h * f * f,
        )
        c.setHex(blend(colors[0], colors[1], f * (0.7 + r() * 0.3)))
        tint.push(c.r, c.g, c.b)
        move.push(f * f * Math.min(3, h * 0.5))
      }
      if (i < steps)
        index.push(
          base + i * 2,
          base + i * 2 + 1,
          base + i * 2 + 2,
          base + i * 2 + 1,
          base + i * 2 + 3,
          base + i * 2 + 2,
        )
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  g.setAttribute('sway', new T.Float32BufferAttribute(move, 1))
  g.setIndex(index)
  // Normals that point up keep thin leaves evenly lit.
  g.setAttribute(
    'normal',
    new T.Float32BufferAttribute(
      pos.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  )
  return g
}
function kelp(seed: number) {
  const r = rng(seed),
    f = new Forge()
  for (let k = 0; k < 4; k++) {
    const x = (r() - 0.5) * 1.6,
      z = (r() - 0.5) * 1.6,
      h = 8 + r() * 4,
      path: Vec[] = [0, 0.33, 0.66, 1].map((u) => [
        x + Math.sin(u * 4 + k) * 0.35 * u,
        h * u,
        z + Math.cos(u * 3 + k) * 0.3 * u,
      ])
    f.shape(
      tube(path, 0.055, 0.025, 0x5d6b25, 5, 10),
      [0, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
      undefined,
      (_, y) => (y / 10) ** 2 * 3,
    )
    for (let i = 0; i < 15; i++) {
      const u = 0.12 + (i / 15) * 0.88,
        a = i * 2.4 + k,
        leaf = fin(
          [
            [0, -0.05, 0.05, 0.01],
            [0.35, -0.14, 0.14, 0.008],
            [0.8, -0.08, 0.1, 0.006],
            [1.15, 0, 0.02, 0.002],
          ],
          (_, v) => blend(0x6f7f27, 0xb4a53a, v),
          4,
          3,
        )
      f.shape(
        leaf,
        [x + Math.sin(u * 4 + k) * 0.35 * u, h * u, z + Math.cos(u * 3 + k) * 0.3 * u],
        [1, 1, 1],
        [0, a, 1.15 + Math.sin(i) * 0.3],
        undefined,
        () => u * u * 3,
      )
    }
  }
  return f.build()
}
function branch(color: number, tip: number, seed: number) {
  const r = rng(seed),
    f = new Forge()
  const grow = (p: Vec, dir: T.Vector3, long: number, thick: number, depth: number) => {
    const q = new T.Vector3(...p).addScaledVector(dir, long),
      mid = new T.Vector3(...p)
        .addScaledVector(dir, long * 0.5)
        .add(new T.Vector3((r() - 0.5) * 0.06, 0, (r() - 0.5) * 0.06))
    f.shape(
      tube(
        [p, mid.toArray() as Vec, q.toArray() as Vec],
        thick,
        thick * 0.66,
        (_, u) => blend(color, tip, (2 - depth + u) / 3),
        5,
        2,
      ),
    )
    if (!depth) return void f.add('chip', tip, q.toArray() as Vec, [thick * 1.5, thick * 1.5, thick * 1.5])
    for (let i = 0; i < 3; i++)
      grow(
        q.toArray() as Vec,
        dir
          .clone()
          .add(new T.Vector3((r() - 0.5) * 1.5, r() * 0.5, (r() - 0.5) * 1.5))
          .normalize(),
        long * 0.74,
        thick * 0.68,
        depth - 1,
      )
  }
  for (let i = 0; i < 4; i++)
    grow(
      [(r() - 0.5) * 0.2, 0, (r() - 0.5) * 0.2],
      new T.Vector3((r() - 0.5) * 1.3, 1, (r() - 0.5) * 1.3).normalize(),
      0.34,
      0.06,
      2,
    )
  return f.build()
}
// Scalloped plates. Each shelf grows from a narrow foot to a thin pale lip.
function coralPlate(seed: number) {
  const geometry = new T.BufferGeometry(),
    points: number[] = [],
    paint: number[] = [],
    faces: number[] = []
  const body = seed % 3 === 1 ? 0xca435e : 0xe87442
  const rings = [
    [0.002, 0.08, 0x733936],
    [0.38, 0.079, body],
    [0.83, 0.106, body],
    [0.982, 0.129, 0xffc696],
    [1, 0.104, 0xffe2b8],
    [0.87, 0.054, 0xab4837],
    [0.12, -0.04, 0x6e4035],
    [0.002, -0.05, 0x653832],
  ]
  const count = 28
  for (let j = 0; j < rings.length; j++) {
    const [u, h, hex] = rings[j]
    for (let i = 0; i < count; i++) {
      const a = (2 * Math.PI * i) / count,
        r =
          u *
          (1 +
            0.156 * Math.sin(a * 3 + seed) +
            0.105 * Math.sin(a * 6 + seed * 2) +
            0.064 * Math.sin(a * 11 - seed))
      const ripple =
        0.08 * Math.cos(a * 4 + seed) + 0.024 * Math.sin(10 * a - seed) + 0.112 * Math.sin(a * 2 - seed)
      points.push(0.53 * r * Math.cos(a), h + ripple * u * u, 0.45 * r * Math.sin(a))
      const color = new T.Color(hex).multiplyScalar(0.91 + 0.12 * Math.sin(a * 9 + seed))
      paint.push(color.r, color.g, color.b)
      if (j > 0) {
        const k = (j - 1) * count + i,
          next = (j - 1) * count + ((i + 1) % count)
        faces.push(k, next, k + count, next, next + count, k + count)
      }
    }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(paint, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}
function terrace() {
  const f = new Forge()
  f.shape(lump(35, 2, 0.63, 1), [0, 0.24, 0], [2, 1.37, 1.8], [0, 0, 0], 0x675348)
  f.shape(lump(79, 2, 0.59, 1), [0, 0.74, 0], [1.06, 1.65, 1.02], [0, 0, 0], 0x874938)
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4,
      d = 0.92 - i * 0.051,
      x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      y = 0.33 + 0.105 * i
    const w = 1.42 - i * 0.047
    const tilt: Vec = [Math.sin(a) * -0.26, a, Math.cos(a) * 0.26]
    f.shape(
      tube(
        [
          [0, y * 0.57, 0],
          [x * 0.78, y * 0.78, z * 0.78],
          [x, y + 0.03, z],
        ],
        0.19,
        0.074,
        0x934431,
        6,
        4,
      ),
    )
    f.shape(coralPlate(i), [x, y, z], [w, 1, w], tilt)
  }
  return f.build()
}

function whaleFall() {
  const f = new Forge(),
    ivory = 0xbfc1a5,
    bone = 0x848f7b
  f.add('stone', 0x14202b, [0, -0.17, 1], [7, 0.54, 13])
  f.add('stone', ivory, [0, 1, -2.1], [3.9, 2.8, 3.6])
  f.add('stone', bone, [0, 0.46, -3.6], [2.8, 1.5, 4.5])
  for (const side of [-1, 1]) {
    f.add('bead', 0x0e1922, [side * 1.51, 1.25, -2.8], [0.83, 1.23, 1.47])
    f.add('stone', ivory, [side * 1.37, 1.83, -2.74], [1.27, 0.37, 1.7], [0, 0, -side * 0.29])
    f.shape(
      tube(
        [
          [side * 1.36, 0.83, -2.8],
          [side * 1.1, 1.09, -4],
          [side * 0.19, 0.72, -6.5],
        ],
        0.41,
        0.16,
        ivory,
        6,
        7,
      ),
    )
    f.shape(
      tube(
        [
          [side * 1.6, 0.34, -2.3],
          [side * 1.42, 0.13, -4],
          [side * 0.24, 0.07, -6.45],
        ],
        0.34,
        0.14,
        bone,
        6,
        7,
      ),
    )
    for (let j = 0; j < 8; j++)
      f.add(
        'cone',
        ivory,
        [side * (1.24 - 0.114 * j), 0.74 - j * 0.045, -4 - j * 0.29],
        [0.18, 0.55, 0.18],
        [Math.PI, 0, 0],
      )
    for (let j = 0; j < 7; j++) {
      const z = 0.25 + j * 0.83,
        w = 2.52 - Math.abs(j - 2) * 0.31
      f.shape(
        tube(
          [
            [0, 1.1, z],
            [side * w * 0.54, 2.3, z + 0.2],
            [side * w, 1.85, z + 0.45],
            [side * w * 0.88, -0.3, z + 1],
          ],
          0.17,
          0.085,
          ivory,
          6,
          10,
        ),
      )
    }
  }
  for (let j = 0; j < 13; j++) {
    const x = Math.max(0, j - 6) ** 2 * 0.064,
      z = j * 0.79 - 0.6
    f.add('stone', j % 2 ? ivory : bone, [x, 0.73, z], [1.27 - j * 0.059, 1.32 - j * 0.056, 0.85])
    f.add('cone', bone, [x, 1.35 - j * 0.04, z], [0.44, 1.3 - j * 0.064, 0.39], [0.27, 0, 0])
  }
  return f.build()
}
const models: Record<string, () => T.BufferGeometry> = {
  terrace,
  whaleFall,
  kelp: () => kelp(4),
  grass: () => strands(26, 1.15, 0.1, 0.75, [0x2f6b3a, 0x8fd05a], 3),
  tuft: () => strands(9, 0.5, 0.07, 0.25, [0x3c6a45, 0x83a85a], 9, 0.5),
  staghorn: () => branch(0xd8763f, 0xffe2b0, 11),
  finger: () => branch(0x8b4fc0, 0xf0b8ff, 5),
  brain: () => {
    const g = new T.SphereGeometry(0.5, 32, 17, 0, 6.3, 0, 1.9),
      p = g.getAttribute('position'),
      tint = new Float32Array(p.count * 3),
      c = new T.Color()
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        v = Math.sin(x * 26 + Math.sin(z * 15) * 2.4 + y * 9)
      p.setXYZ(i, x * (1 + v * 0.035), y * 0.82 * (1 + v * 0.035), z * (1 + v * 0.035))
      c.setHex(blend(0x8f5b3e, 0xf2c06a, v * 0.5 + 0.5))
      tint.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('color', new T.BufferAttribute(tint, 3))
    g.computeVertexNormals()
    return new Forge().shape(g, [0, 0.12, 0]).build()
  },
  table: () => {
    const f = new Forge()
    f.shape(
      tube(
        [
          [0, 0, 0],
          [0.03, 0.25, 0],
          [0, 0.5, 0.02],
        ],
        0.16,
        0.1,
        0x7d6a80,
        9,
        5,
      ),
    )
    for (const [y, r, x] of [
      [0.52, 1.5, 0],
      [0.34, 0.8, 0.35],
    ]) {
      const g = new T.CylinderGeometry(r * 0.5, r * 0.2, 0.1, 26, 1),
        p = g.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const a = Math.atan2(p.getZ(i), p.getX(i)),
          k = 1 + Math.sin(a * 7 + x) * 0.07 + Math.sin(a * 13) * 0.04
        p.setXYZ(
          i,
          p.getX(i) * k,
          p.getY(i) + (Math.hypot(p.getX(i), p.getZ(i)) / r) ** 2 * 0.16,
          p.getZ(i) * k,
        )
      }
      g.computeVertexNormals()
      f.shape(g, [x, y, 0], [1, 1, 1], [0, 0, 0], (s) => (s > 0 ? 0x6fc3b0 : 0x3d6f7a))
    }
    return f.build()
  },
  sponge: () => {
    const f = new Forge()
    for (const [x, z, h, r] of [
      [0, 0, 0.9, 0.15],
      [0.24, 0.1, 0.62, 0.12],
      [-0.2, 0.14, 0.7, 0.13],
      [0.05, -0.25, 0.5, 0.11],
    ]) {
      f.shape(
        tube(
          [
            [x, 0, z],
            [x * 1.1, h * 0.5, z * 1.1],
            [x * 1.25, h, z * 1.25],
          ],
          r * 0.7,
          r,
          (_, u) => blend(0xc9408a, 0xffa3cf, u),
          12,
          6,
        ),
      )
      f.add('disc', 0x5b1c48, [x * 1.25, h - 0.01, z * 1.25], [r * 1.5, 0.05, r * 1.5])
    }
    return f.build()
  },
  anemone: () => {
    const f = new Forge()
    f.add('dome', 0xb35a7a, [0, 0, 0], [0.6, 0.3, 0.6])
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4,
        d = 0.05 + 0.22 * Math.sqrt(i / 26)
      f.shape(
        tube(
          [
            [Math.cos(a) * d, 0.12, Math.sin(a) * d],
            [Math.cos(a) * d * 1.4, 0.3, Math.sin(a) * d * 1.4],
            [Math.cos(a) * d * 1.9, 0.46, Math.sin(a) * d * 1.9],
          ],
          0.028,
          0.02,
          (_, u) => blend(0xff9d6b, 0xfff0c2, u),
          5,
          4,
        ),
        [0, 0, 0],
        [1, 1, 1],
        [0, 0, 0],
        undefined,
        (_, y) => Math.max(0, y - 0.1) * 0.6,
      )
    }
    return f.build()
  },
  fan: () => {
    const f = new Forge()
    for (let i = -5; i <= 5; i++) {
      const a = i * 0.17
      f.shape(
        tube(
          [
            [0, 0, 0],
            [Math.sin(a) * 0.5, Math.cos(a) * 0.5, 0.02],
            [Math.sin(a * 1.15) * 1.15, Math.cos(a * 1.15) * 1.1, 0],
          ],
          0.032,
          0.012,
          0xc23a4b,
          5,
          5,
        ),
        [0, 0, 0],
        [1, 1, 1],
        [0, 0, 0],
        undefined,
        (_, y) => y * y * 0.35,
      )
      for (let k = 2; k < 8; k++)
        f.shape(
          tube(
            [
              [Math.sin(a) * k * 0.14, Math.cos(a) * k * 0.14, 0],
              [Math.sin(a + 0.17) * (k * 0.14 + 0.05), Math.cos(a + 0.17) * (k * 0.14 + 0.05), 0],
            ],
            0.011,
            0.011,
            0xe8687a,
            4,
            1,
          ),
          [0, 0, 0],
          [1, 1, 1],
          [0, 0, 0],
          undefined,
          (_, y) => y * y * 0.35,
        )
    }
    return f.build()
  },
  star: () => {
    const f = new Forge()
    for (let i = 0; i < 5; i++)
      f.shape(
        fin(
          [
            [0, -0.09, 0.09, 0.09],
            [0.18, -0.055, 0.055, 0.06],
            [0.33, -0.01, 0.01, 0.02],
          ],
          (s) => (Math.abs(s) < 0.3 ? 0xffc27a : 0xe05a3a),
          6,
        ),
        [0, 0.03, 0],
        [1, 1, 1],
        [Math.PI / 2, 0, (i * Math.PI * 2) / 5],
      )
    return f.build()
  },
  bottle: () => {
    const p = [
      [0, 0],
      [0.24, 0],
      [0.26, 0.05],
      [0.26, 0.62],
      [0.2, 0.76],
      [0.1, 0.86],
      [0.095, 1.05],
      [0.12, 1.07],
      [0.12, 1.13],
      [0.08, 1.13],
      [0.07, 0.9],
    ].map(([x, y]) => new T.Vector2(x, y))
    return new Forge()
      .shape(new T.LatheGeometry(p, 24), [0, 0.24, 0.5], [1, 1, 1], [-Math.PI / 2, 0, 0], 0x3f9a6c)
      .add('box', 0xf3e7c4, [0, 0.42, 0.12], [0.34, 0.12, 0.34])
      .build()
  },
  crate: () => {
    const f = new Forge()
    for (let i = 0; i < 4; i++)
      for (const s of [1, -1]) {
        f.add('box', i % 2 ? 0x9a7448 : 0x86623a, [s * 0.48, 0.14 + i * 0.24, 0], [0.05, 0.2, 1])
        f.add('box', i % 2 ? 0x8d693f : 0xa07a4d, [0, 0.14 + i * 0.24, 0.48], [1, 0.2, 0.05])
      }
    for (const x of [-0.45, 0.45])
      for (const z of [-0.45, 0.45]) f.add('box', 0x6d4e2c, [x, 0.5, z], [0.1, 1.05, 0.1])
    f.add('box', 0x7a5834, [0, 0.03, 0], [1, 0.06, 1]).add(
      'box',
      0x9a7448,
      [0.2, 1.02, 0.1],
      [0.5, 0.05, 1.02],
      [0, 0.35, 0.05],
    )
    return f.build()
  },
  jar: () =>
    new Forge()
      .shape(
        new T.LatheGeometry(
          [
            [0, 0],
            [0.2, 0],
            [0.42, 0.3],
            [0.45, 0.6],
            [0.3, 0.9],
            [0.18, 1],
            [0.24, 1.12],
            [0.2, 1.12],
            [0.14, 1],
          ].map(([x, y]) => new T.Vector2(x, y)),
          26,
        ),
        [0, 0.36, 0.4],
        [1, 1, 1],
        [-1.3, 0, 0],
        (s) => (Math.abs(s - 1.2) < 0.12 ? 0x3b2b33 : 0xc7793f),
      )
      .add('ring', 0xb56a35, [0.3, 0.42, -0.4], [0.4, 0.4, 0.4])
      .build(),
  shell: () => {
    const f = new Forge()
    for (const s of [1, -1]) {
      const g = new T.SphereGeometry(0.6, 36, 12, 0, 6.3, 0, 1.4),
        p = g.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const a = Math.atan2(p.getX(i), p.getZ(i) + 0.5),
          k = 1 + Math.sin(a * 16) * 0.05
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.42 * k, p.getZ(i) * k)
      }
      g.computeVertexNormals()
      f.shape(g, [0, s > 0 ? 0.34 : 0.16, 0], [1, s, 1], [s > 0 ? -0.5 : 0, 0, 0], (q) =>
        blend(0xf6d6c2, 0xd98a9c, Math.abs(q)),
      )
    }
    return f.add('ball', 0xfff6ec, [0, 0.24, 0.1], [0.2, 0.2, 0.2]).build()
  },
  barrel: () => {
    const f = new Forge()
    f.shape(
      new T.LatheGeometry(
        [
          [0.36, 0],
          [0.45, 0.35],
          [0.47, 0.6],
          [0.45, 0.85],
          [0.36, 1.2],
          [0.31, 1.2],
          [0.4, 0.6],
          [0.31, 0.03],
          [0, 0.03],
        ].map(([x, y]) => new T.Vector2(x, y)),
        22,
      ),
      [0, 0.45, 0.6],
      [1, 1, 1],
      [-Math.PI / 2, 0, 0],
      (_, u) => (Math.floor(u * 9) % 2 ? 0x8a5f38 : 0x9d7044),
    )
    for (const z of [-0.35, 0, 0.35]) f.add('ring', 0x565c62, [0, 0.45, z], [1.08, 1.08, 0.8])
    return f.build()
  },
  tire: () => {
    const f = new Forge()
    f.shape(new T.TorusGeometry(0.5, 0.2, 14, 34), [0, 0.2, 0], [1, 1, 1], [1.5, 0, 0], 0x2a2c30)
    for (let i = 0; i < 20; i++)
      f.add(
        'box',
        0x3a3d42,
        [Math.cos(i * 0.314) * 0.69, 0.2, Math.sin(i * 0.314) * 0.69],
        [0.05, 0.3, 0.08],
        [0, -i * 0.314, 0],
      )
    return f.build()
  },
  chest: () => {
    const f = new Forge()
    f.add('box', 0x7a4d28, [0, 0.27, 0], [1.1, 0.52, 0.7])
    f.shape(
      new T.CylinderGeometry(0.36, 0.36, 1.1, 18, 1, false, 0, Math.PI),
      [0, 0.6, -0.3],
      [1, 1, 1],
      [-0.9, 0, Math.PI / 2],
      0x8d5c31,
    )
    for (const x of [-0.42, 0, 0.42]) f.add('box', 0xcaa04a, [x, 0.28, 0.02], [0.08, 0.56, 0.72])
    for (let i = 0; i < 14; i++)
      f.add(
        'disc',
        0xffd34d,
        [Math.sin(i * 7) * 0.4, 0.55 + (i % 3) * 0.03, Math.cos(i * 5) * 0.22],
        [0.14, 0.03, 0.14],
        [i, 0, i * 2],
      )
    return f.build()
  },
  boot: () => {
    const f = new Forge()
    f.shape(
      new T.LatheGeometry(
        [
          [0.24, 0],
          [0.26, 0.5],
          [0.3, 0.9],
          [0.26, 0.9],
          [0.2, 0.4],
          [0, 0.1],
        ].map(([x, y]) => new T.Vector2(x, y)),
        18,
      ),
      [0, 0.12, 0.1],
      [1, 1, 1],
      [0, 0, 0],
      0x4f6b3c,
    )
    f.add('ball', 0x567543, [0, 0.2, -0.22], [0.5, 0.42, 0.85]).add(
      'box',
      0x2f3328,
      [0, 0.04, -0.1],
      [0.46, 0.08, 1],
    )
    return f.build()
  },
}
type Prop = keyof typeof models
const soft = ['kelp', 'grass', 'tuft', 'anemone', 'fan']
// Plants too low to throw a shadow worth drawing.
const low = ['fern', 'blossom', 'scrub', 'reed', 'log']
export class Flora {
  private stock = new Map<Prop, T.BufferGeometry>()
  private solid = skin({ rough: 0.7 })
  private bone = skin({ rough: 0.92, glow: { value: 0.22 } })
  private leafy = skin({ sway: true, rough: 0.6, side: T.DoubleSide })
  private glass = skin({ rough: 0.18, side: T.DoubleSide })
  private green = leafSkin()
  private shade = leafShade()
  private stone = stoneSkin()
  private frost = skin({ rough: 0.24 })
  private chunks = new Map<string, Root>()
  private ice: { mesh: T.Mesh; x: number; z: number; r: number }[] = []
  private skyline?: (eye: T.Vector3, below: boolean) => void
  constructor(readonly w: World) {
    this.skyline = this.horizon()
    w.controller.signal.addEventListener('abort', () => this.stock.forEach((g) => g.dispose()))
    for (const b of blocks) {
      const f = new Forge(),
        r = rng(b.id * 77 + 5)
      if (b.kind === 'deck') f.shape(deck(b))
      else if (b.kind === 'pier') {
        for (let i = -3; i <= 3; i++)
          f.add('box', i % 2 ? 0xa98a62 : 0x957650, [i * 1.36, 1.38, 0], [1.28, 0.2, 7])
        for (const z of [-2.8, 2.8])
          for (const x of [-3, 3]) f.add('pole', 0x6b553c, [x, -9, z], [0.5, 23, 0.5])
      } else {
        const rock = b.kind === 'rock',
          low = rock ? floor(b.x, b.z) - 3 : b.low,
          rows = rock ? 26 : 10,
          around = 30,
          g = new T.CylinderGeometry(1, 1, 1, around, rows),
          p = g.getAttribute('position')
        for (let i = 0; i < p.count; i++) {
          const v = p.getY(i) + 0.5,
            a = Math.atan2(p.getZ(i), p.getX(i)),
            rim = Math.hypot(p.getX(i), p.getZ(i)) > 0.5,
            y = low + (b.top - low) * v
          const rough =
            1 +
            (noise(Math.cos(a) * 2.2 + b.id * 9, Math.sin(a) * 2.2 + y * 0.16) - 0.5) * (rock ? 0.42 : 0.24)
          const taper = rock ? 1 + ((b.top - y) / 60) * 0.9 : y < 0 ? 1 - ((0 - y) / -low) * 0.5 : 1
          p.setXYZ(
            i,
            rim ? Math.cos(a) * b.r * rough * taper : 0,
            y +
              (v > 0.99 && !rim
                ? b.kind === 'berg'
                  ? 3
                  : 0.12
                : v > 0.99
                  ? (noise(a * 3, b.id) - 0.5) * (b.kind === 'berg' ? 2.4 : 0.14)
                  : 0),
            rim ? Math.sin(a) * b.r * rough * taper : 0,
          )
        }
        g.computeVertexNormals()
        const c = new T.Color(),
          tint = new Float32Array(p.count * 3)
        for (let i = 0; i < p.count; i++) {
          const y = p.getY(i),
            m = noise(p.getX(i) * 0.7 + b.id, y * 0.6 + p.getZ(i) * 0.7)
          c.setHex(
            rock
              ? y > 0.6
                ? blend(0x8d8478, 0xd9d6cb, m)
                : blend(0x4c4f4b, 0x6f7a5c, m)
              : y > b.top - 0.5
                ? 0xffffff
                : y > -0.4
                  ? blend(0xbfe4f5, 0xf2fbff, m)
                  : blend(0x6fb7d8, 0xa9dcee, m),
          )
          tint.set([c.r, c.g, c.b], i * 3)
        }
        g.setAttribute('color', new T.BufferAttribute(tint, 3))
        f.shape(g)
        if (b.kind === 'berg')
          for (let i = 0; i < 4; i++)
            f.shape(
              lump(b.id + i, 2, 0.8, 1.6),
              [(r() - 0.5) * b.r, b.top + 1.5, (r() - 0.5) * b.r],
              [b.r * 0.8, b.r * (0.4 + r() * 0.4), b.r * 0.7],
              [0, r() * 6, 0],
              (s) => blend(0xa9d5ea, 0xffffff, s * 0.5 + 0.7),
            )
      }
      const m = w.mesh(
        w.scene,
        f.build(),
        b.kind === 'deck'
          ? skin({ rough: 0.55, side: T.DoubleSide })
          : b.kind === 'rock'
            ? this.stone
            : b.kind === 'pier'
              ? this.solid
              : skin({ rough: 0.32 }),
      )
      m.position.set(b.x, 0, b.z)
      if (b.kind === 'rock') m.castShadow = false
      this.ice.push({ mesh: m, x: b.x, z: b.z, r: b.r })
    }
  }
  private geometry(k: Prop) {
    let g = this.stock.get(k)
    if (g) return g
    // A trailing ! asks for the simple version that stands in the distance.
    const lite = k.endsWith('!'),
      name = lite ? k.slice(0, -1) : k
    g = species.includes(name) ? sprout(name, lite) : stones[name] ? stones[name](lite) : models[k]()
    this.stock.set(k, g)
    return g
  }
  // Same position, same plants: placement follows from the chunk key.
  grow(key: string, x0: number, z0: number) {
    const r = rng((Math.round(x0) * 7349 + Math.round(z0) * 9151) >>> 0),
      list = new Map<Prop, { m: T.Matrix4; c: T.Color }[]>(),
      q = new T.Quaternion(),
      e = new T.Euler(),
      v = new T.Vector3(),
      s = new T.Vector3()
    const put = (k: Prop, x: number, z: number, scale: number, tint = 1, tilt = 0.12, y = floor(x, z)) => {
      if (!list.has(k)) list.set(k, [])
      list.get(k)!.push({
        m: new T.Matrix4().compose(
          v.set(x, y - 0.04, z),
          q.setFromEuler(e.set((r() - 0.5) * tilt, r() * 6.28, (r() - 0.5) * tilt)),
          s.setScalar(scale),
        ),
        c: new T.Color(tint, tint, tint),
      })
    }
    for (const d of dens as Den[])
      if (d.x >= x0 && d.x < x0 + chunk && d.z >= z0 && d.z < z0 + chunk) {
        e.set(0, d.yaw, 0)
        if (!list.has(d.kind)) list.set(d.kind, [])
        list.get(d.kind)!.push({
          m: new T.Matrix4().compose(
            v.set(d.x, d.y - 0.05, d.z),
            q.setFromEuler(e),
            s.setScalar(d.size * 0.72),
          ),
          c: new T.Color(1, 1, 1),
        })
      }
    for (const b of beds) {
      if (b.x + b.r < x0 || b.x - b.r > x0 + chunk || b.z + b.r < z0 || b.z - b.r > z0 + chunk) continue
      const reef = b.kind === 'coral' && zoneAt(b.x, b.z) === 'tropics'
      if (reef && b.x >= x0 && b.x < x0 + chunk && b.z >= z0 && b.z < z0 + chunk)
        put('terrace', b.x, b.z, Math.min(b.r * 0.19, (-floor(b.x, b.z) - 0.65) / 2), 1, 0.08)
      const n = Math.round(
        b.r *
          b.r *
          (b.kind === 'grass'
            ? 0.62
            : b.kind === 'kelp'
              ? 0.13
              : b.kind === 'mangrove'
                ? 0.16
                : reef
                  ? 0.15
                  : 0.2),
      )
      const seeded = rng(Math.round(b.x * 13 + b.z * 7) >>> 0)
      for (let i = 0; i < n; i++) {
        const a = seeded() * 6.28,
          d = Math.sqrt(seeded()) * b.r,
          x = b.x + Math.cos(a) * d,
          z = b.z + Math.sin(a) * d,
          t = seeded(),
          size = seeded()
        if (x < x0 || x >= x0 + chunk || z < z0 || z >= z0 + chunk) continue
        const y = floor(x, z)
        if (b.kind === 'mangrove') {
          if (y > -3.4 && y < 0.9)
            put(
              t < 0.62 ? 'mangrove' : 'reed',
              x,
              z,
              0.75 + size * 0.6,
              0.8 + t * 0.35,
              0.08,
              Math.max(y, -2.4),
            )
          continue
        }
        if (y > -1.1) continue
        if (b.kind === 'grass') put('grass', x, z, 0.8 + size * 0.7, 0.8 + t * 0.35)
        else if (b.kind === 'kelp')
          put(
            'kelp',
            x,
            z,
            Math.min(1.5, Math.max(0.3, (-y - 1) / 11)) * (0.7 + size * 0.3),
            0.8 + t * 0.4,
            0.05,
          )
        else {
          const kinds: Prop[] = [
            'staghorn',
            'brain',
            'table',
            'finger',
            'sponge',
            'anemone',
            'fan',
            'brain',
            'staghorn',
          ]
          const k = reef && t < 0.14 ? 'terrace' : kinds[Math.floor(t * kinds.length)]
          put(
            k,
            x,
            z,
            Math.min(
              (-y - 0.5) / 2,
              (k === 'brain' ? 1.1 : k === 'table' ? 1.3 : 1.2) * (0.7 + size * 1.3) * (reef ? 1.32 : 1),
            ),
            0.8 + t * 0.4,
            0.25,
          )
        }
      }
    }
    const fall = whaleFallSite(x0, z0, chunk)
    if (fall) {
      const { x: bx, z: bz, y, yaw, size } = fall
      list.set('whaleFall', [
        {
          m: new T.Matrix4().compose(
            v.set(bx, y - 0.07, bz),
            q.setFromEuler(e.set(0, yaw, 0)),
            s.setScalar(size),
          ),
          c: new T.Color(0.92, 0.92, 0.92),
        },
      ])
      for (let j = 0; j < 4; j++) {
        const a = r() * 6.28
        put('slab', bx + 13 * Math.cos(a), bz + 13 * Math.sin(a), 4 + r() * 8, 0.25, 0.6)
      }
    }
    const wild = isleAt(x0 + chunk / 2, z0 + chunk / 2)?.look === 'jungle'
    for (let i = 0; i < (wild ? 210 : 84); i++) {
      const x = x0 + r() * chunk,
        z = z0 + r() * chunk,
        y = floor(x, z),
        zone = zoneAt(x, z),
        t = r(),
        // Plants of one kind keep company.
        grove = noise(x * 0.045 + 20, z * 0.045)
      if (y > 1.4) {
        if (built(x, z)) continue
        const look = isleAt(x, z)?.look
        if (look === 'volcano') {
          if (y > 11 || t < 0.2) put('rock', x, z, 0.5 + r() ** 2 * 3, 0.42 + r() * 0.15, 0.5)
          else if (y > 6.5) put(t < 0.34 ? 'snag' : 'scrub', x, z, 0.7 + r() * 0.5, 0.8 + r() * 0.3, 0.15)
          else
            put(
              t < 0.36 ? 'palm' : t < 0.5 ? 'treefern' : t < 0.68 ? 'bush' : t < 0.8 ? 'fern' : 'scrub',
              x,
              z,
              0.75 + r() * 0.5,
              0.8 + r() * 0.3,
              0.1,
            )
        } else if (zone === 'jungle') {
          if (t < 0.13 && y > 1.9) put('kapok', x, z, 0.8 + r() * 0.65, 0.85 + r() * 0.3, 0.05)
          else if (t < 0.18 && y > 1.9) put('fig', x, z, 0.8 + r() * 0.5, 0.85 + r() * 0.3, 0.05)
          else if (t < 0.24) put('palm', x, z, 0.8 + r() * 0.6, 0.8 + r() * 0.3, 0.1)
          else if (t < 0.32) put('treefern', x, z, 0.8 + r() * 0.7, 0.85 + r() * 0.3, 0.12)
          else if (t < 0.4) put('banana', x, z, 0.8 + r() * 0.6, 0.85 + r() * 0.3, 0.1)
          else if (t < 0.43) put('log', x, z, 0.8 + r() * 0.7, 0.9, 0.1)
          else if (t < 0.48) put('blossom', x, z, 0.9 + r() * 0.8, 1, 0.1)
          else if (t < 0.51) put('rock', x, z, 0.4 + r() ** 2 * 1.6, 0.7, 0.4)
          else if (t < 0.63) put('bush', x, z, 0.9 + r(), 0.7 + r() * 0.3)
          else
            put(grove + (t - 0.8) * 0.8 > 0.5 ? 'arum' : 'fern', x, z, 0.9 + r() * 1, 0.8 + r() * 0.35, 0.15)
        } else if (zone !== 'antarctica') {
          if (t < 0.17 && y > 1.7) put('palm', x, z, 0.85 + r() * 0.5, 0.85 + r() * 0.3, 0.1)
          else if (t < 0.25 && y > 2.2) put('almond', x, z, 0.7 + r() * 0.5, 0.85 + r() * 0.3, 0.06)
          else if (t < 0.33) put('blossom', x, z, 0.8 + r() * 0.8, 1, 0.1)
          else if (t < 0.38) put('fern', x, z, 0.6 + r() * 0.5, 0.95, 0.12)
          else if (t < 0.43) put('rock', x, z, 0.35 + r() ** 2 * 1.8, 1.05, 0.4)
          else put(grove > 0.5 ? 'bush' : 'scrub', x, z, 0.7 + r() * 0.8, 0.8 + r() * 0.3)
        } else if (t < 0.09) put('slab', x, z, 1 + r() * 2.4, 1.1, 0.5)
        else if (t < 0.13) put('rock', x, z, 0.5 + r() ** 2 * 2.6, 0.9, 0.5)
        else if (t < 0.13 + grove * 0.2) put('shard', x, z, 0.5 + r() ** 2 * 1.5, 1, 0.5)
      } else if (y > -0.5 && zone === 'jungle') {
        if (t < 0.5 && !built(x, z)) put('reed', x, z, 0.7 + r() * 0.6, 0.85 + r() * 0.3, 0.1)
      } else if (y > 0.5 && zone !== 'antarctica') {
        // The top of the beach: dune grass, driftwood and stones.
        if (built(x, z)) continue
        if (t < 0.16) put('scrub', x, z, 0.5 + r() * 0.5, 0.9 + r() * 0.3)
        else if (t < 0.2) put('log', x, z, 0.5 + r() * 0.5, 1.5, 0.15)
        else if (t < 0.28) put('rock', x, z, 0.15 + r() ** 2 * 0.8, 1.1, 0.5)
      } else if (y < -0.8) {
        if (t < 0.34) put('rock', x, z, 0.4 + r() ** 3 * (zone === 'open' ? 9 : 4.5), 0.75 + r() * 0.4, 0.6)
        else if (t < 0.5) put('slab', x, z, 0.5 + r() ** 2 * 3.4, 0.75 + r() * 0.4, 0.5)
        else if (t < 0.78 && zone !== 'open') put('tuft', x, z, 0.7 + r() * 0.9, 0.8 + r() * 0.4)
        else if (t < 0.86 && zone !== 'antarctica' && y > -30) put('star', x, z, 0.5 + r() * 0.7, 1, 0.1)
        else if (t < 0.93 && (zone === 'tropics' || zone === 'sanctuary'))
          put(r() < 0.5 ? 'brain' : 'staghorn', x, z, 0.6 + r() * 1.2)
      }
    }
    const root = this.w.group(this.w.scene)
    for (const [k, items] of list) {
      const m = new T.InstancedMesh(
        this.geometry(k),
        k === 'whaleFall'
          ? this.bone
          : k === 'bottle'
            ? this.glass
            : soft.includes(k as string)
              ? this.leafy
              : species.includes(k as string)
                ? this.green
                : k === 'shard'
                  ? this.frost
                  : stones[k]
                    ? this.stone
                    : this.solid,
        items.length,
      )
      if (species.includes(k as string)) m.customDepthMaterial = this.shade
      if (species.includes(k as string) || stones[k]) m.userData.kind = k
      items.forEach((o, i) => {
        m.setMatrixAt(i, o.m)
        m.setColorAt(i, o.c)
      })
      m.castShadow = !['tuft', 'star', 'grass', ...low].includes(k as string)
      m.receiveShadow = true
      m.computeBoundingSphere()
      m.boundingSphere!.radius += 3
      root.add(m)
    }
    root.userData.x = x0 + chunk / 2
    root.userData.z = z0 + chunk / 2
    this.chunks.set(key, root)
  }
  // Trees on every island stay visible from far away, before their chunk loads. Near ones are detailed.
  private horizon() {
    const r = rng(12),
      o = new T.Object3D(),
      sets = (
        [
          ['palm', ['reef', 'cay', 'harbour', 'village', 'volcano'], 5],
          ['almond', ['reef', 'harbour', 'village'], 9],
          ['kapok', ['jungle'], 2],
          ['fig', ['jungle'], 5],
        ] as [string, Isle['look'][], number][]
      ).map(([kind, looks, each]) => {
        const spots: { m: T.Matrix4; x: number; z: number }[] = []
        for (const i of isles)
          if (looks.includes(i.look))
            for (let k = 0; k < i.r / each; k++) {
              const a = r() * 6.28,
                d = Math.sqrt(r()) * i.r * 0.72,
                x = i.x + Math.cos(a) * d,
                z = i.z + Math.sin(a) * d,
                y = floor(x, z)
              if (y < 1.2 || (i.look === 'volcano' && y > 8) || built(x, z)) continue
              o.position.set(x, y - 0.1, z)
              o.rotation.y = r() * 6.28
              o.scale.setScalar(1 + r() * 0.6)
              o.updateMatrix()
              spots.push({ m: o.matrix.clone(), x, z })
            }
        const [near, far] = [kind, kind + '!'].map((k) => {
          const m = new T.InstancedMesh(this.geometry(k), this.green, spots.length)
          m.customDepthMaterial = this.shade
          m.frustumCulled = false
          m.castShadow = m.receiveShadow = true
          this.w.scene.add(m)
          return m
        })
        far.castShadow = far.receiveShadow = false
        return { spots, near, far }
      }),
      last = new T.Vector3(1e9, 0, 0)
    return (eye: T.Vector3, below: boolean) => {
      for (const s of sets) s.far.visible = !below
      if (Math.hypot(eye.x - last.x, eye.z - last.z) < 8) return
      last.copy(eye)
      for (const s of sets) {
        s.near.count = s.far.count = 0
        for (const p of s.spots) {
          const d = Math.hypot(p.x - eye.x, p.z - eye.z),
            m = d < 65 ? s.near : s.far
          if (d < 760) m.setMatrixAt(m.count++, p.m)
        }
        s.near.instanceMatrix.needsUpdate = s.far.instanceMatrix.needsUpdate = true
      }
    }
  }
  drop(key: string) {
    const root = this.chunks.get(key)
    if (!root) return
    root.traverse((o) => o instanceof T.InstancedMesh && o.dispose())
    root.removeFromParent()
    this.chunks.delete(key)
  }
  update(eye: T.Vector3, below: boolean, far: number) {
    // Avoid drawing entire beds of instanced coral past the underwater fog.
    const reach = Math.max(far, (this.w.scene.fog as T.Fog).far) + chunk * 0.71 + 10
    for (const root of this.chunks.values()) {
      const d = Math.hypot(root.userData.x - eye.x, root.userData.z - eye.z)
      root.visible = !below || d < reach
      // Plants swap to a simple shape in chunks further away, with some slack so they never flicker.
      const near = d < (root.userData.near ? 78 : 70)
      if (near === root.userData.near) continue
      root.userData.near = near
      for (const m of root.children as T.InstancedMesh[]) {
        const k = m.userData.kind
        if (!k) continue
        m.geometry = this.geometry(near ? k : k + '!')
        // The shadow map only covers what is near the animal.
        m.castShadow = near && !low.includes(k)
        m.receiveShadow = near
      }
    }
    this.skyline?.(eye, below)
    for (const b of this.ice)
      b.mesh.visible = Math.hypot(b.x - eye.x, b.z - eye.z) - b.r < (below ? far + 10 : 520)
  }
}
// Buoys around the sanctuary.
export function skyline(w: World) {
  const o = new T.Object3D()
  // Buoys mark the border of the sanctuary.
  const f = new Forge()
  f.add('ball', 0xffcf3f, [0, 0.15, 0], [1.3, 1, 1.3])
    .add('cone', 0xffffff, [0, 1.1, 0], [0.7, 1.5, 0.7])
    .add('ball', 0x7dffcf, [0, 1.95, 0], [0.34, 0.34, 0.34])
  const buoys = new T.InstancedMesh(f.build(), skin({ rough: 0.4 }), 28)
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * 6.283
    o.position.set(safe.x + Math.cos(a) * safe.r, 0, safe.z + Math.sin(a) * safe.r)
    o.scale.setScalar(1)
    o.updateMatrix()
    buoys.setMatrixAt(i, o.matrix)
  }
  buoys.frustumCulled = false
  w.scene.add(buoys)
}

// ---- Food ----
const bites: Record<Food, () => T.BufferGeometry> = {
  algae: () => {
    const f = new Forge()
    for (let i = 0; i < 9; i++)
      f.add(
        'stone',
        i % 2 ? 0x8be04a : 0x4fae3c,
        [Math.sin(i * 2.4) * 0.17, Math.cos(i * 1.7) * 0.12, Math.cos(i * 2.4) * 0.17],
        [0.2, 0.17, 0.2],
        [i, i, 0],
        0.08,
      )
    return f.build()
  },
  grass: () => strands(16, 0.95, 0.12, 0.26, [0x3f8f3a, 0xd6f27a], 17, 0.5),
  polyp: () => {
    const f = new Forge()
    for (let i = 0; i < 15; i++)
      f.add(
        'bead',
        [0xffb0e6, 0xffe08a, 0x9ff5e6][i % 3],
        [Math.sin(i * 2.4) * 0.2, 0.06 + (i % 4) * 0.07, Math.cos(i * 2.4) * 0.2],
        [0.09, 0.09, 0.09],
        [0, 0, 0],
        0.1,
      )
    return f.build()
  },
  shrimp: () => {
    const f = new Forge()
    f.shape(
      tube(
        [
          [0, 0.02, -0.2],
          [0, 0.09, -0.08],
          [0, 0.07, 0.07],
          [0, -0.05, 0.15],
          [0, -0.13, 0.1],
        ],
        0.062,
        0.025,
        (_, u) => (Math.floor(u * 9) % 2 ? 0xff8f7a : 0xffc7ae),
        8,
        10,
      ),
    )
    f.shape(
      fin(
        [
          [0, -0.05, 0.05, 0.012],
          [0.08, -0.07, 0.07, 0.004],
        ],
        0xff7a66,
      ),
      [0, -0.13, 0.08],
      [1, 1, 1],
      [2.6, 0, 0],
    )
    f.eyes(0.05, 0.05, -0.18, 0.016, 0x1b1d22, 0.25, 'chip')
    for (const s of [1, -1])
      f.shape(
        tube(
          [
            [s * 0.02, 0.05, -0.2],
            [s * 0.1, 0.16, -0.3],
            [s * 0.14, 0.12, -0.46],
          ],
          0.006,
          0.002,
          0xff9c86,
          4,
          5,
        ),
      )
    for (let i = 0; i < 5; i++)
      f.add('pole', 0xffb29c, [0, -0.03, -0.12 + i * 0.05], [0.012, 0.13, 0.012], [0.3, 0, 0.3])
    return f.build()
  },
  urchin: () => {
    const f = new Forge()
    f.add('ball', 0x3b2350, [0, 0.12, 0], [0.26, 0.22, 0.26])
    for (let i = 0; i < 42; i++) {
      const y = 1 - (i / 41) * 1.5,
        a = i * 2.4,
        d = Math.sqrt(Math.max(0, 1 - y * y)),
        n = new T.Vector3(Math.cos(a) * d, y, Math.sin(a) * d)
      f.shape(
        tube(
          [
            [n.x * 0.1, 0.12 + n.y * 0.08, n.z * 0.1],
            [n.x * 0.31, 0.12 + n.y * 0.28, n.z * 0.31],
          ],
          0.012,
          0.002,
          (_, u) => blend(0x4a2a6e, 0xc98cf0, u),
          4,
          1,
        ),
      )
    }
    return f.build()
  },
  meat: () => {
    const f = new Forge()
    f.shape(lump(5, 2, 0.7, 0.75), [0, 0, 0], [0.42, 0.42, 0.52], [0, 0, 0], (s, u) =>
      blend(0xc4414b, 0xff9a94, s * 0.3 + u * 0.6),
    )
    f.shape(
      tube(
        [
          [0, 0.02, -0.34],
          [0, 0.03, 0.36],
        ],
        0.032,
        0.032,
        0xfff3df,
        7,
        2,
      ),
    )
      .add('ball', 0xfff3df, [0.03, 0.05, 0.38], [0.09, 0.09, 0.09])
      .add('ball', 0xfff3df, [-0.03, 0, 0.38], [0.09, 0.09, 0.09])
    return f.build()
  },
  krill: () => {
    const f = new Forge()
    f.shape(
      tube(
        [
          [0, 0.015, -0.12],
          [0, 0.03, -0.04],
          [0, 0.015, 0.04],
          [0, -0.03, 0.1],
        ],
        0.024,
        0.009,
        (c, u) => blend(Math.sin(u * 34) > 0.2 ? 0xff7f63 : 0xff5a4c, 0xffd9bd, c < -0.2 ? 0.7 : u * 0.4),
        5,
        6,
      ),
    )
    f.shape(
      fin(
        [
          [0, -0.012, 0.012, 0.004],
          [0.05, 0.03, 0.055, 0.002],
        ],
        0xffb08c,
        2,
        4,
      ),
      [0, -0.03, 0.1],
      [1, 1, 1],
      [1.5, 0, 0],
    )
    for (const x of [-0.016, 0.016]) {
      f.add('chip', 0x140a10, [x, 0.028, -0.125], [0.022, 0.024, 0.022])
      f.shape(
        tube(
          [
            [x, 0.03, -0.13],
            [x * 2.4, 0.06, -0.2],
            [x * 4, 0.04, -0.27],
          ],
          0.003,
          0.001,
          0xffb9a0,
          3,
          2,
        ),
      )
    }
    return f.build()
  },
  sardine: () => {
    const f = new Forge()
    f.shape(
      loft(
        [
          [-0.21, 0.001, 0.003, 0.003],
          [-0.16, 0.023, 0.032, 0.031],
          [-0.09, 0.034, 0.054, 0.05],
          [0.03, 0.026, 0.044, 0.034],
          [0.15, 0.008, 0.012, 0.012],
          [0.19, 0.003, 0.009, 0.009],
        ],
        (s) => (s > 0.3 ? 0x2d6d94 : s > -0.2 ? 0xbfe2ee : 0xffffff),
        8,
        7,
      ),
    )
    f.shape(
      fin(
        [
          [0, -0.04, 0.034, 0.01],
          [0.037, 0.011, 0.02, 0.002],
        ],
        0x325a79,
        4,
        4,
      ),
      [0, 0.043, -0.04],
    )
    f.shape(
      fin(
        [
          [-0.075, 0.03, 0.06, 0.002],
          [0, -0.02, 0.02, 0.012],
          [0.075, 0.03, 0.06, 0.002],
        ],
        0x7ba9bd,
        6,
      ),
      [0, 0, 0.175],
    )
    f.add('bead', 0x0c1218, [0, 0.012, -0.15], [0.062, 0.022, 0.022])
    return f.build()
  },
  squid: () => {
    const f = new Forge()
    f.shape(
      tube(
        [
          [0, 0, 0.34],
          [0, 0, 0.1],
          [0, 0, -0.06],
        ],
        0.02,
        0.085,
        (_, u) => blend(0xe88aa0, 0xffd9d2, u),
        10,
        8,
      ),
    )
    f.shape(
      fin(
        [
          [-0.17, 0.05, 0.12, 0.004],
          [0, -0.05, 0.14, 0.02],
          [0.17, 0.05, 0.12, 0.004],
        ],
        0xe88aa0,
      ),
      [0, 0, 0.22],
      [1, 1, 1],
      [0, 0, Math.PI / 2],
    )
    f.eyes(0.075, 0, -0.08, 0.026, 0xffe48a, 0.25, 'bead')
    for (let i = 0; i < 8; i++)
      f.shape(
        tube(
          [
            [Math.cos(i * 0.785) * 0.045, Math.sin(i * 0.785) * 0.045, -0.08],
            [Math.cos(i * 0.785) * 0.07, Math.sin(i * 0.785) * 0.07, -0.24],
            [Math.cos(i * 0.785) * 0.03, Math.sin(i * 0.785) * 0.03, -0.42],
          ],
          0.016,
          0.004,
          0xf2a3ae,
          5,
          5,
        ),
      )
    return f.build()
  },
}
// Every member that can be eaten leads a clump of smaller companions, so a shoal looks as dense as it should.
const copies = { krill: 4, sardine: 13, squid: 2 } as Partial<Record<Food, number>>
const clump = Array.from({ length: 14 }, (_, j) => [
  Math.sin(j * 2.4) * 0.62,
  Math.cos(j * 1.9) * 0.5,
  Math.sin(j * 4.1 + 1) * 0.62,
])
const shoalTints = [0xffffff, 0x99ffda, 0xffdf92, 0x99d8ff].map((hex) => new T.Color(hex))
export type Bite = [number, number, number, number, number]
export type Shoal = [number, number, number, number, number, number, number, number, number]
export class Pantry {
  private mesh: Record<Food, T.InstancedMesh>
  private hot = Object.fromEntries(foods.map((f) => [f, { value: 0 }])) as Record<Food, { value: number }>
  private o = new T.Object3D()
  private at = { x: 0, y: 0, z: 0 }
  private to = { x: 0, y: 0, z: 0 }
  private pops = new Map<number, number>()
  private place = new Map<number, { x: number; y: number; z: number }>()
  constructor(w: World) {
    this.mesh = Object.fromEntries(
      foods.map((f) => {
        const m = new T.InstancedMesh(
          bites[f](),
          skin({
            glow: this.hot[f],
            rough: f === 'sardine' ? 0.22 : 0.5,
            metal: f === 'sardine' ? 0.35 : 0,
            side: f === 'grass' ? T.DoubleSide : T.FrontSide,
            sway: true,
          }),
          f === 'krill' ? 1800 : f === 'sardine' ? 9000 : 260,
        )
        m.frustumCulled = false
        m.castShadow = f !== 'krill' && f !== 'sardine'
        m.count = 0
        w.scene.add(m)
        return [f, m]
      }),
    ) as unknown as Record<Food, T.InstancedMesh>
  }
  // `diet` glows softly so an animal recognises its own food.
  update(food: Bite[], shoals: Shoal[], t: number, dt: number, diet: Food[]) {
    const n = Object.fromEntries(foods.map((f) => [f, 0])) as Record<Food, number>,
      o = this.o
    for (const f of foods) this.hot[f].value = diet.includes(f) ? 0.3 + Math.sin(t * 3) * 0.14 : 0
    const put = (f: Food, school = 0) => {
      const m = this.mesh[f]
      if (n[f] >= m.instanceMatrix.count) return
      o.updateMatrix()
      if (f === 'sardine') m.setColorAt(n[f], shoalTints[school % shoalTints.length])
      m.setMatrixAt(n[f]++, o.matrix)
    }
    for (const [id, k, x, y, z] of food) {
      const f = foods[k],
        born = this.pops.get(id) ?? 0
      if (born < 1) this.pops.set(id, Math.min(1, born + dt * 3))
      const floats = f === 'algae' || f === 'shrimp' || f === 'meat',
        wave = floats ? Math.sin(t * 1.3 + id) * 0.09 : 0,
        s = born * (f === 'grass' ? 1.1 : 1)
      o.position.set(x, y + wave, z)
      o.rotation.set(
        floats ? Math.sin(t * 0.7 + id) * 0.25 : 0,
        id * 1.7 + (floats ? t * 0.35 : 0),
        floats ? Math.cos(t * 0.6 + id) * 0.2 : 0,
      )
      o.scale.setScalar(Math.max(0.01, s))
      put(f)
    }
    if (this.pops.size > 1500) this.pops.clear()
    for (const q of shoals) {
      const f = foods[q[1]]
      let c = this.place.get(q[0])
      if (!c) this.place.set(q[0], (c = { x: q[2], y: q[3], z: q[4] }))
      const far = Math.hypot(q[2] - c.x, q[3] - c.y, q[4] - c.z),
        k = far > 12 ? 1 : 1 - Math.exp(-dt * 9)
      c.x += (q[2] - c.x) * k
      c.y += (q[3] - c.y) * k
      c.z += (q[4] - c.z) * k
      const s = { id: q[0], food: f, ...c, n: q[5], mask: q[6], panic: q[7], size: q[8] } as School
      for (let i = 0; i < s.n; i++) {
        if (!alive(s, i)) continue
        member(s, i, t, this.at)
        member(s, i, t + 0.12, this.to)
        const yaw = Math.atan2(-(this.to.x - this.at.x), -(this.to.z - this.at.z))
        for (let j = 0; j < (copies[f] ?? 1); j++) {
          if (f === 'sardine' && j) {
            // Companions ride along without the cost of their own path.
            const [cx, cy, cz] = clump[j],
              b = 1 + s.panic * 0.7,
              w = t * 1.1 + i * 1.3 + j
            o.position.set(
              this.at.x + (cx + Math.sin(w) * 0.13) * b,
              Math.min(-0.3, this.at.y + (cy + Math.cos(w * 0.8) * 0.12) * b),
              this.at.z + (cz + Math.cos(w) * 0.13) * b,
            )
            o.rotation.set(0, yaw + Math.sin(t * (9 + s.panic * 9) + i * 2 + j) * 0.16, 0)
            o.scale.setScalar(0.78 + ((i + j) % 4) * 0.1)
            put(f, s.id)
            continue
          }
          o.position.set(
            this.at.x + (j ? Math.sin(i * 5 + j * 2.1 + t * 0.6) * 0.9 : 0),
            this.at.y + (j ? Math.cos(i * 3 + j * 1.7 + t * 0.5) * 0.7 : 0),
            this.at.z + (j ? Math.sin(i * 7 + j * 2.9) * 0.9 : 0),
          )
          o.rotation.set(Math.sin(t * 6 + i) * 0.08, yaw + Math.sin(t * (9 + s.panic * 9) + i * 2) * 0.16, 0)
          o.scale.setScalar(
            f === 'krill'
              ? 1.25 + ((i + j) % 4) * 0.16
              : f === 'squid'
                ? 1.3 - j * 0.3
                : 1.05 + (i % 5) * 0.09,
          )
          put(f, s.id)
        }
      }
    }
    for (const f of foods) {
      this.mesh[f].count = n[f]
      this.mesh[f].instanceMatrix.needsUpdate = true
      const colors = this.mesh[f].instanceColor
      if (colors) colors.needsUpdate = true
    }
  }
}

// ---- Fishing boats ----
export type Ship = { root: Root; hull: Root; beam: T.Mesh; man: Root; gun: Root }
export function ship(w: World, parent: Root, id: number): Ship {
  const root = w.group(parent),
    hull = w.group(root),
    paint = [0xc9473a, 0x2f7fb0, 0xe0a030, 0x3f9a6b, 0x8758a8][id % 5],
    f = new Forge()
  // Hull from cross sections: pointed bow at -z, flat stern.
  const pos: number[] = [],
    tint: number[] = [],
    index: number[] = [],
    c = new T.Color(),
    rows = 18,
    cols = 12
  for (let j = 0; j <= rows; j++) {
    const v = j / rows,
      wide = 2.3 * Math.min(1, Math.sin(Math.min(1, v * 1.7 + 0.02) * Math.PI * 0.5)) * (1 - 0.12 * v),
      rail = 1.25 + 0.9 * (1 - v) ** 2.4
    for (let i = 0; i <= cols; i++) {
      const a = (i / cols) * 2 - 1,
        y = -1.35 * (1 - Math.abs(a) ** 2.6) * Math.min(1, v * 4 + 0.15) + rail * Math.abs(a) ** 2.6
      pos.push(
        Math.sign(a) * wide * Math.abs(a) ** 0.6,
        y,
        -6.2 + v * 12 - (y > 0 ? (1 - v) ** 3 * y * 0.7 : 0),
      )
      c.setHex(y < -0.1 ? 0x7a2f2a : y > rail - 0.32 ? 0xf5efe2 : paint)
      tint.push(c.r, c.g, c.b)
      if (j < rows && i < cols) {
        const q = j * (cols + 1) + i
        index.push(q, q + 1, q + cols + 1, q + 1, q + cols + 2, q + cols + 1)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  f.shape(g)
  for (let i = 0; i < 10; i++)
    f.add('box', i % 2 ? 0xa9875a : 0x9a784c, [0, 0.72, -4 + i], [Math.min(4, 1.8 + i * 0.55), 0.1, 0.96])
  f.add('box', 0xf5efe2, [0, 0.6, 5.7], [4, 1.5, 0.2])
  f.add('box', 0xf5efe2, [0, 1.75, 1.6], [2.5, 2, 2.4])
    .add('box', 0x23364a, [0, 2.05, 0.38], [2.1, 0.8, 0.06])
    .add('box', 0x23364a, [1.26, 2.05, 1.5], [0.06, 0.8, 1.6])
    .add('box', 0x23364a, [-1.26, 2.05, 1.5], [0.06, 0.8, 1.6])
  f.add('box', paint, [0, 2.85, 1.5], [2.9, 0.18, 2.9])
    .add('pole', 0xd8d2c2, [0, 4.3, 2], [0.12, 3.1, 0.12])
    .add('ball', 0xffe9a8, [0, 5.9, 2], [0.32, 0.32, 0.32])
  for (const s of [1, -1])
    f.shape(
      tube(
        [
          [s * 0.4, 2.9, 3],
          [s * 1.8, 5, 4.6],
          [s * 3.4, 5.4, 5.4],
        ],
        0.08,
        0.04,
        0xcfc7b2,
        7,
        6,
      ),
    )
  for (let i = 0; i < 6; i++)
    f.add('ball', i % 2 ? 0xff7a3a : 0xffffff, [-1.4 + i * 0.56, 0.98, 4.6 + (i % 2) * 0.4], [0.5, 0.5, 0.5])
  f.add('ring', 0xff5b3a, [2.02, 1.5, 3.2], [0.9, 0.9, 1.4], [0, Math.PI / 2, 0]).add(
    'ring',
    0xff5b3a,
    [-2.02, 1.5, 3.2],
    [0.9, 0.9, 1.4],
    [0, Math.PI / 2, 0],
  )
  w.mesh(hull, f.build(), skin({ rough: 0.55, side: T.DoubleSide }))
  // A fisher at the bow with a harpoon gun.
  const man = w.group(hull, 0, 0.78, -2.7),
    b = new Forge()
  b.add('pole', 0x2c4b66, [0.14, 0.4, 0], [0.22, 0.8, 0.24]).add(
    'pole',
    0x2c4b66,
    [-0.14, 0.4, 0],
    [0.22, 0.8, 0.24],
  )
  b.add('ball', 0xf2c230, [0, 1.05, 0], [0.66, 0.86, 0.5])
    .add('ball', 0xe0a985, [0, 1.62, 0], [0.36, 0.4, 0.36])
    .add('dome', 0xf2c230, [0, 1.68, 0], [0.5, 0.5, 0.56])
    .add('disc', 0xf2c230, [0, 1.69, -0.06], [0.68, 0.05, 0.7])
    .add('ball', 0xeee6da, [0, 1.5, -0.12], [0.3, 0.26, 0.22])
  b.shape(
    tube(
      [
        [0.3, 1.25, 0],
        [0.42, 1.05, -0.3],
        [0.2, 1.12, -0.62],
      ],
      0.1,
      0.08,
      0xf2c230,
      8,
      6,
    ),
  ).shape(
    tube(
      [
        [-0.3, 1.25, 0],
        [-0.4, 1.0, -0.2],
        [-0.05, 1.05, -0.45],
      ],
      0.1,
      0.08,
      0xf2c230,
      8,
      6,
    ),
  )
  w.mesh(man, b.build(), skin({ rough: 0.6 }))
  const gun = w.group(man, 0.08, 1.12, -0.6),
    h = new Forge()
  h.add('box', 0x5d4630, [0, 0, 0.25], [0.12, 0.16, 0.7])
    .add('pole', 0x8d969d, [0, 0.05, -0.5], [0.09, 1.3, 0.09], [Math.PI / 2, 0, 0])
    .add('cone', 0xdfe6ea, [0, 0.05, -1.25], [0.17, 0.4, 0.17], [-Math.PI / 2, 0, 0])
  w.mesh(gun, h.build(), skin({ rough: 0.35, metal: 0.4 }))
  const beam = new T.Mesh(
    new T.CylinderGeometry(0.035, 0.035, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0xff4636,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  beam.frustumCulled = false
  beam.renderOrder = 960
  w.scene.add(beam)
  return { root, hull, beam, man, gun }
}
export function spear(w: World, parent: Root) {
  const f = new Forge()
  f.add('pole', 0xaab4bb, [0, 0, 0], [0.09, 2.2, 0.09], [Math.PI / 2, 0, 0]).add(
    'cone',
    0xf1f6f8,
    [0, 0, -1.25],
    [0.24, 0.5, 0.24],
    [-Math.PI / 2, 0, 0],
  )
  return w.mesh(parent, f.build(), skin({ rough: 0.3, metal: 0.4 }))
}
// Drift net. The mesh fades in and out, the floats on the surface always give it away.
export type Web = { root: Root; mesh: T.Mesh; u: { seen: { value: number }; pull: { value: number } } }
export function web(w: World, parent: Root): Web {
  const root = w.group(parent),
    u = { tide: sea.tide, seen: { value: 0.1 }, pull: { value: 0 } }
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: u,
    vertexShader: `varying vec2 v; varying float d; uniform float tide, pull;
      void main(){ v = uv; vec3 p = position; float hang = 1. - uv.y;
        p.z += (sin(tide * .7 + uv.x * 5.) * .8 + sin(tide * 1.1 + uv.x * 9. + uv.y * 3.) * .3) * hang + pull * sin(uv.x * 3.14) * hang * 3.; p.y += pull * hang * 5.;
        vec4 q = modelViewMatrix * vec4(p, 1.); d = -q.z; gl_Position = projectionMatrix * q; }`,
    fragmentShader: `varying vec2 v; varying float d; uniform float seen, tide, pull;
      void main(){ vec2 g = v * vec2(${netSize.len}., ${netSize.deep}.) * 1.5; vec2 r = mat2(.707, .707, -.707, .707) * g;
        vec2 w = fwidth(r); vec2 l = 1. - smoothstep(vec2(.045), vec2(.045) + w * 1.2, abs(fract(r) - .5));
        float line = max(l.x, l.y) * clamp(1.6 - max(w.x, w.y) * 1.8, .25, 1.);
        float glint = pow(max(0., sin(v.x * 40. + v.y * 22. + tide * 1.7)), 24.) * .5;
        float edge = step(.985, max(v.y, max(abs(v.x - .5) * 2., 1. - v.y)));
        float close = 1. - smoothstep(3., 9., d);
        float a = line * (seen + close * .4 + glint * .35) + edge * .5;
        if (a < .012) discard;
        gl_FragColor = vec4(mix(vec3(.78,.95,.92), vec3(1.,.4,.28), pull * .8), min(a, .95) * (1. - smoothstep(45., 85., d))); }`,
  })
  const mesh = new T.Mesh(
    new T.PlaneGeometry(netSize.len, netSize.deep, 30, 12).translate(0, -netSize.deep / 2, 0),
    m,
  )
  mesh.renderOrder = 955
  mesh.frustumCulled = false
  root.add(mesh)
  const f = new Forge()
  for (let i = 0; i <= 10; i++)
    f.add('ball', i % 5 ? 0xff7a3a : 0xffffff, [(i / 10 - 0.5) * netSize.len, 0.02, 0], [0.45, 0.38, 0.45])
  for (let i = 0; i <= 6; i++)
    f.add('stone', 0x5d6368, [(i / 6 - 0.5) * netSize.len, -netSize.deep, 0], [0.3, 0.3, 0.3])
  w.mesh(root, f.build(), skin({ rough: 0.5 }))
  return { root, mesh, u }
}
