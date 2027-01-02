// Station exteriors. One still hull, one turning part and one additive sheet of fields and beacons per station.
// The hangar mouth opens toward +z. The decks inside are their own space and look out toward -z.
import * as T from 'three'
import type { Paint, StationId, V3 } from './data'
import { matter, type Matter } from './matter'
import {
  A,
  B,
  S,
  Facets,
  Yard,
  bare,
  base,
  dark,
  iron,
  lit,
  paintwork,
  second,
  soot,
  steel,
  type P2,
} from './shipkit'
import { stillShip } from './ship'

const TAU = Math.PI * 2
type Glow = { p: number[]; u: number[]; c: number[]; k: number[] }
type Kit = { y: Yard; spin: Yard; glow: Glow; panes: Facets }
const tint = new T.Color()

// Flat lit windows, two triangles each: far cheaper than boxes at this count.
function pin(f: Facets, at: V3, right: V3, up: V3, color: number, glow: number) {
  const q = (a: number, b: number): V3 => [
    at[0] + right[0] * a + up[0] * b,
    at[1] + right[1] * a + up[1] * b,
    at[2] + right[2] * a + up[2] * b,
  ]
  f.quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), color, { glow, rough: 0.4 })
}
// Windows on a turned body: facing outward at radius r, `tilt` leans them up.
function band(
  k: Kit,
  r: number,
  y: number,
  n: number,
  w: number,
  h: number,
  color: number,
  skip = 0.3,
  from = 0,
  to = TAU,
  y0 = k.y,
) {
  for (let i = 0; i < n; i++) {
    if (y0.rand() < skip) continue
    const a = from + ((i + 0.5) / n) * (to - from)
    pin(
      k.panes,
      [Math.sin(a) * r, y, Math.cos(a) * r],
      [(Math.cos(a) * w) / 2, 0, (-Math.sin(a) * w) / 2],
      [0, h / 2, 0],
      color,
      1.1 + y0.rand(),
    )
  }
}
// Windows over a flat wall, rows by columns.
function wall(
  k: Kit,
  at: V3,
  yaw: number,
  w: number,
  h: number,
  nx: number,
  ny: number,
  size: P2,
  colors: number[],
  skip = 0.35,
) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (k.y.rand() < skip) continue
      const u = ((i + 0.5) / nx - 0.5) * w,
        v = ((j + 0.5) / ny - 0.5) * h
      pin(
        k.panes,
        [at[0] + c * u, at[1] + v, at[2] - s * u],
        [(c * size[0]) / 2, 0, (-s * size[0]) / 2],
        [0, size[1] / 2, 0],
        colors[Math.floor(k.y.rand() * colors.length)],
        1 + k.y.rand(),
      )
    }
}
const quad = (g: Glow, a: V3, b: V3, c: V3, d: V3, color: number, kind: number) => {
  tint.setHex(color)
  for (const [p, u, v] of [
    [a, 0, 0],
    [b, 1, 0],
    [c, 1, 1],
    [a, 0, 0],
    [c, 1, 1],
    [d, 0, 1],
  ] as const) {
    g.p.push(...p)
    g.u.push(u, v)
    g.c.push(tint.r, tint.g, tint.b)
    g.k.push(kind)
  }
}
// Hangar mouth facing +z: frame, lit walls inside and a thin field.
function mouth(
  k: Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  deep: number,
  color: number,
  body = B,
) {
  const o = k.y,
    t = w * 0.07
  for (const s of [-1, 1])
    o.box(body, x + s * (w / 2 + t / 2), y, z - deep / 2, t, h + t * 2, deep, {
      ...paintwork,
      bevel: t * 0.2,
    })
  for (const s of [-1, 1])
    o.box(body, x, y + s * (h / 2 + t / 2), z - deep / 2, w, t, deep, { ...paintwork, bevel: t * 0.2 })
  o.box(iron, x, y, z - deep, w, h, 2, bare)
  wall(
    k,
    [x, y + h * 0.1, z - deep + 1.4],
    0,
    w * 0.9,
    h * 0.6,
    Math.round(w / 7),
    3,
    [3.4, 1.6],
    [0xfff0d0, 0xffd090],
    0.3,
  )
  o.box(steel, x, y - h / 2 + 0.4, z - deep * 0.45, w * 0.96, 0.8, deep * 0.9, bare)
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++)
      o.chip(
        color,
        x + s * w * 0.3,
        y - h / 2 + 1,
        z - deep * (0.1 + i * 0.14),
        1.2,
        0.4,
        deep * 0.07,
        lit(2.4),
      )
  for (const s of [-1, 1]) o.chip(color, x + s * (w / 2 - 0.5), y, z + 0.3, 1.4, h * 0.92, 1.4, lit(2.2))
  for (const s of [-1, 1]) o.chip(color, x, y + s * (h / 2 - 0.5), z + 0.3, w * 0.96, 1.2, 1.4, lit(2.2))
  quad(
    k.glow,
    [x - w / 2, y - h / 2, z],
    [x + w / 2, y - h / 2, z],
    [x + w / 2, y + h / 2, z],
    [x - w / 2, y + h / 2, z],
    color,
    0,
  )
  // Guide lights in front of the mouth.
  for (let i = 1; i < 7; i++)
    for (const s of [-1, 1]) beacon(k, x + s * (w * 0.5 + i * 2), y - h * 0.5 - 3, z + i * 22, 5, color, i)
}
function beacon(k: Kit, x: number, y: number, z: number, r: number, color: number, phase = 0) {
  // Two crossed cards read as a star from everywhere.
  quad(
    k.glow,
    [x - r, y - r, z],
    [x + r, y - r, z],
    [x + r, y + r, z],
    [x - r, y + r, z],
    color,
    1 + phase * 0.13,
  )
  quad(
    k.glow,
    [x, y - r, z - r],
    [x, y - r, z + r],
    [x, y + r, z + r],
    [x, y + r, z - r],
    color,
    1 + phase * 0.13,
  )
}
const mastOf = (y: Yard, x: number, v: number, z: number, h: number, r: number) => {
  y.bar(steel, [x, v, z], [x, v + h, z], r)
  for (let i = 1; i < 4; i++)
    y.chip(iron, x, v + h * (0.3 + i * 0.17), z, h * 0.1 * (4 - i), r * 1.6, r * 1.6)
}
function dish(y: Yard, x: number, v: number, z: number, r: number, rx: number, ry: number) {
  y.at(x, v, z, rx, ry, 0, () => {
    y.lathe(
      [
        [r, r * 0.3],
        [r * 0.7, r * 0.12],
        [r * 0.25, 0.02 * r],
        [0.01, 0],
      ].reverse() as P2[],
      18,
      base(0.9),
    )
    y.lathe(
      [
        [r, r * 0.3],
        [r * 0.7, r * 0.06],
        [r * 0.25, -r * 0.06],
        [0.01, -r * 0.08],
      ],
      18,
      second(0.9),
    )
    y.bar(steel, [0, 0, 0], [0, r * 0.7, 0], r * 0.03)
    y.ball(A, 0, r * 0.7, 0, r * 0.14)
    y.bar(iron, [0, 0, 0], [0, -r * 0.7, 0], r * 0.1)
  })
}

// ---- Concord: a garden wheel on a tall white spindle ----
function concord(k: Kit) {
  const { y, spin } = k,
    R = 300
  // Spindle.
  y.lathe(
    [
      [0.1, 330],
      [5, 326],
      [8, 250],
      [16, 236],
      [20, 190],
      [46, 168],
      [58, 120],
      [58, 96],
      [84, 84],
      [92, 60],
      [92, -44],
      [80, -66],
      [52, -78],
      [46, -130],
      [64, -150],
      [64, -176],
      [30, -214],
      [18, -300],
      [4, -350],
      [0.1, -352],
    ],
    32,
    (i, s) =>
      i === 6 || i === 15
        ? A
        : i === 3 || i === 11
          ? S
          : i === 9
            ? s % 4
              ? B
              : base(0.86)
            : i === 13
              ? second(0.8)
              : B,
  )
  for (const [r, v, n] of [
    [59, 108, 60],
    [93.2, 46, 96],
    [93.2, 32, 96],
    [93.2, 4, 96],
    [93.2, -10, 96],
    [93.2, -30, 96],
    [65, -163, 52],
  ] as const)
    band(k, r, v, n, 3.6, 2.2, v === 108 || v === -163 ? 0xbfe6ff : 0xffe9c0)
  // Garden dome around the neck of the spindle.
  y.lathe(
    Array.from({ length: 7 }, (_, i): P2 => [
      Math.max(56, 88 * Math.sin(1.571 * (i / 6) * 0.72 + 0.44)),
      60 + 62 * Math.cos(1.571 * (i / 6) * 0.72 + 0.44) - 8,
    ]),
    32,
    0x2a5a4c,
    { finish: { rough: 0.08, metal: 0.3, glow: 0.1 } },
  )
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU
    y.at(0, 0, 0, 0, a, 0, () => {
      y.bar(B, [0, 62, 92], [0, 96, 72], 1.1)
      y.bar(B, [0, 96, 72], [0, 112, 57], 1.1)
      y.box(S, 0, -56, 88, 9, 26, 12, { ...paintwork, bevel: 2 })
      if (i % 2) y.box(B, 0, 200, 21, 5, 70, 5, { ...paintwork, bevel: 1 })
    })
    for (let j = 0; j < 3; j++)
      y.ball(
        [0x4f8a44, 0x6fae58, 0xd98aa8][(i + j) % 3],
        Math.sin(a + j * 0.13) * (74 - j * 4),
        66 + j * 6,
        Math.cos(a + j * 0.13) * (74 - j * 4),
        14,
        10,
        14,
        { rough: 0.9 },
      )
  }
  for (let i = 0; i < 4; i++)
    y.at(0, 0, 0, 0, i * 1.571 + 0.4, 0, () =>
      y.greeble(0, -104, 48, 50, 40, 26, 9, [Math.PI / 2, 0, 0], [iron, steel, second(0.9), dark]),
    )
  // Hangar block reaching out below the wheel plane, toward +z.
  const Z = 400
  y.skin(
    [
      {
        z: 60,
        p: [
          [0, 30],
          [52, 30],
          [64, 16],
          [64, -22],
          [44, -42],
          [0, -42],
        ],
      },
      {
        z: 200,
        p: [
          [0, 30],
          [58, 30],
          [70, 16],
          [70, -24],
          [48, -44],
          [0, -44],
        ],
      },
      {
        z: 330,
        p: [
          [0, 46],
          [72, 46],
          [92, 26],
          [92, -32],
          [66, -54],
          [0, -54],
        ],
      },
      {
        z: Z - 24,
        p: [
          [0, 50],
          [78, 50],
          [98, 28],
          [98, -34],
          [70, -58],
          [0, -58],
        ],
      },
    ],
    (j, i) =>
      j === 1 ? (i === 2 ? A : B) : j === 3 ? S : j === 4 ? second(0.8) : i === 1 && j === 0 ? A : B,
    { ends: [iron, iron] },
  )
  mouth(k, 0, -2, Z, 130, 62, 34, 0x58b4ff)
  for (const s of [-1, 1]) {
    wall(k, [s * 70.6, 0, 130], s * 1.571, 120, 20, 30, 3, [2.4, 2.2], [0xffe9c0, 0xffe9c0, 0xbfe6ff])
    wall(k, [s * 98.4, 0, 355], s * 1.571, 36, 34, 10, 5, [2.4, 2.4], [0xffe9c0, 0xbfe6ff])
    y.at(0, 0, 0, 0, 0, 0, () => y.relief(s * 30, 30.5, 130, 46, 120, 26, 12))
    y.greeble(s * 36, 47, 345, 44, 50, 26, 8)
    mastOf(y, s * 60, 48, 372, 60, 1)
    beacon(k, s * 60, 112, 372, 9, s > 0 ? 0x6fff9a : 0xff5a4a, 2)
    // Docked corvettes under the arms.
    dish(y, s * 40, 190, 10, 22, 0.9 * s, 0.6)
  }
  dish(y, 0, -232, 30, 30, 2.1, 0)
  beacon(k, 0, 334, 0, 14, 0xff5a4a)
  beacon(k, 0, -356, 0, 12, 0xff5a4a, 3)
  // The wheel. It turns.
  const H = 26
  spin.lathe(
    [
      [R + 6, H],
      [R + 30, H - 8],
      [R + 38, 8],
      [R + 38, -8],
      [R + 30, -H + 8],
      [R + 6, -H],
      [R - 22, -H],
      [R - 32, -12],
      [R - 32, 12],
      [R - 22, H],
      [R + 6, H],
    ],
    72,
    (i, s) =>
      i === 2
        ? s % 18 < 2
          ? A
          : second(0.7)
        : i === 9
          ? s % 12 === 0
            ? S
            : 0x1f4a50
          : i === 1
            ? s % 6 === 0
              ? base(0.84)
              : s % 18 === 4
                ? A
                : B
            : i === 4
              ? s % 6 === 0
                ? S
                : B
              : i === 7
                ? S
                : i === 5 || i === 6
                  ? second(0.95)
                  : B,
  )
  const old = k.panes,
    turning = (k.panes = new Facets())
  for (const v of [5, 0, -5]) band(k, R + 38.4, v, 330, 3.2, 2.2, 0xffe6b8, 0.25)
  for (let i = 0; i < 200; i++) {
    // Skylights over the ring gardens.
    const a = ((i + 0.5) / 200) * TAU
    if (i % 17 > 13) continue
    const q = (r: number, e: number): V3 => [Math.sin(a + e) * r, H + 0.4, Math.cos(a + e) * r]
    turning.quad(q(R - 16, -0.012), q(R + 1, -0.012), q(R + 1, 0.012), q(R - 16, 0.012), 0x8fd8c0, {
      glow: 0.5,
      rough: 0.1,
    })
  }
  turning.into(spin.c)
  k.panes = old
  for (let i = 0; i < 6; i++)
    spin.at(0, 0, 0, 0, (i / 6) * TAU + 0.52, 0, () => {
      spin.skin(
        [
          {
            z: 88,
            p: [
              [0, 12],
              [11, 9],
              [13, 0],
              [11, -9],
              [0, -12],
            ],
          },
          {
            z: 180,
            p: [
              [0, 8],
              [7, 6],
              [9, 0],
              [7, -6],
              [0, -8],
            ],
          },
          {
            z: R - 28,
            p: [
              [0, 14],
              [13, 10],
              [16, 0],
              [13, -10],
              [0, -14],
            ],
          },
        ],
        (j, n) => (j === 1 || j === 2 ? (n ? S : B) : B),
      )
      spin.chip(A, 0, 9.4, 150, 5, 1, 40, paintwork)
      for (let j = 0; j < 9; j++) spin.chip(0xffe6b8, 9.4, 1, 110 + j * 16, 0.6, 2, 5, lit(1.5))
      spin.greeble(0, H, R + 14, 12, 10, 10, 5)
      spin.box(B, 0, 0, R + 44, 26, 22, 16, { ...paintwork, bevel: 3 })
      spin.chip(0x58b4ff, 0, 0, R + 52.4, 18, 12, 0.8, lit(1.8))
    })
  for (let i = 0; i < 24; i++)
    spin.at(0, 0, 0, 0, (i / 24) * TAU, 0, () =>
      spin.box(i % 4 ? S : A, 0, 0, R + 3, 5, H * 2 + 4, 60, { ...paintwork, bevel: 1.5 }),
    )
  spin.at(0, 0, 0, 0, 0, 0, () => {
    for (let i = 0; i < 40; i++)
      spin.at(0, 0, 0, 0, spin.rand() * TAU, 0, () =>
        spin.greeble(0, -H, R - 8, 18, 22, 3, 8, [Math.PI, 0, 0]),
      )
  })
}

// ---- Lantern: a rock that swallowed a scrapyard, with a lit cage on top ----
function lantern(k: Kit) {
  const { y, spin } = k,
    r = y.rand
  const rock = new T.IcosahedronGeometry(1, 5),
    p = rock.getAttribute('position'),
    v = new T.Vector3(),
    col = new Float32Array(p.count * 3)
  const wave = (x: number, a: number, b: number) => Math.sin(x * a + b)
  const dent = (d: T.Vector3) =>
    1 +
    0.17 * wave(d.x, 2.3, 1) * wave(d.y, 2.9, 0.4) +
    0.13 * wave(d.z + d.x * 0.6, 4.1, 2) +
    0.06 * wave(d.y * 1.3 + d.z, 9.7, 0.7) * wave(d.x, 8.3, 1.9) +
    0.03 * wave(d.x + d.y, 19, 0) * wave(d.z, 21, 1)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    const k2 = dent(v),
      q = Math.round((k2 - 0.72) * 9) / 9 + 0.72 // broken terraces
    const s = k2 * 0.6 + q * 0.4
    p.setXYZ(i, v.x * 250 * s, v.y * 165 * s - 70, v.z * 215 * s)
  }
  rock.computeVertexNormals()
  const flat = rock.getAttribute('normal')
  for (let i = 0; i < p.count; i++) {
    const n = flat.getY(i),
      w = 0.5 + 0.5 * Math.sin(p.getY(i) * 0.11 + p.getX(i) * 0.02)
    tint.setHex(n > 0.5 ? 0x8a7460 : w > 0.6 ? 0x6e5a4a : 0x59483c).multiplyScalar(0.85 + 0.15 * w)
    col.set([tint.r, tint.g, tint.b], i * 3)
  }
  rock.setAttribute('color', new T.BufferAttribute(col, 3))
  y.c.mesh(rock, 0xffffff, 0, 0, 0, 1, 1, 1, { rough: 0.95 })
  const top = (x: number, z: number) => {
    const d = v.set(x / 250, 0, z / 215)
    d.y = Math.sqrt(Math.max(0.02, 1 - d.x * d.x - d.z * d.z))
    d.normalize()
    return d.y * 165 * dent(d) - 70
  }
  // Town: crooked stacks of containers, taller toward the middle.
  const walls = [0x8a5a3a, 0x6d6a5c, 0x7a4430, 0x566a68, 0x9a8a6c, 0x4c4a48, B, S]
  const hot = [0xffb45a, 0xffd28a, 0xff8a4a, 0xffe2b0, 0x6fe0e8]
  for (let i = 0; i < 74; i++) {
    const a = i * 2.39996,
      q = 18 + Math.sqrt(i) * 19,
      x = Math.sin(a) * q * 1.05,
      z = Math.cos(a) * q * 0.9
    if (z > 62 && Math.abs(x) < 78) continue
    const levels = Math.max(1, Math.round((1 - q / 200) * 6 + r() * 2.5)),
      yaw = a + r() * 0.6
    let g = top(x, z) - 8
    for (let j = 0; j < levels; j++) {
      const w = 18 + r() * 20 - j * 1.5,
        h = 10 + r() * 9,
        d = 16 + r() * 16 - j,
        ox = (r() - 0.5) * 7,
        oz = (r() - 0.5) * 7,
        t = yaw + (r() - 0.5) * 0.3
      y.box(walls[Math.floor(r() * walls.length)], x + ox, g + h / 2, z + oz, w, h, d, {
        rough: 0.8,
        metal: 0.25,
        bevel: 0.8,
        rot: [0, t, 0],
      })
      y.chip(iron, x + ox, g + h, z + oz, w * 1.06, 1, d * 1.06, { ...bare, rot: [0, t, 0] })
      for (let s = 0; s < 4; s++) {
        const e = t + s * 1.571,
          l = s % 2 ? w : d
        wall(
          k,
          [x + ox + Math.sin(e) * (l / 2 + 0.3), g + h / 2, z + oz + Math.cos(e) * (l / 2 + 0.3)],
          e,
          (s % 2 ? d : w) * 0.84,
          h * 0.6,
          5,
          2,
          [2, 2.2],
          hot,
          0.5,
        )
      }
      g += h
    }
    if (i % 4 === 0) mastOf(y, x, g, z, 18 + r() * 26, 0.6)
    if (i % 5 === 0) y.tube(0x5a3a28, x + 4, g + 9, z - 3, 7, 18, 7, { ...bare, sides: 8 })
    if (i % 6 === 1) dish(y, x, g + 8, z, 9, -0.7, a)
    if (i % 7 === 3) {
      const hue = [0xff4f9a, 0x4fe0ff, 0xffb03a][i % 3]
      y.box(dark, x, g + 9, z, 2, 16, 11, { ...bare, rot: [0, yaw, 0] })
      for (const s of [-1, 1])
        for (let j = 0; j < 3; j++)
          y.chip(
            hue,
            x + Math.cos(yaw) * s * 1.3,
            g + 5 + j * 4.5,
            z - Math.sin(yaw) * s * 1.3,
            0.5,
            2.4,
            6 + r() * 3,
            { ...lit(2.6), rot: [0, yaw, 0] },
          )
    }
  }
  // The lantern itself: a caged lamp as tall as a tower. The cage turns.
  const L = top(0, 0) + 96
  y.lathe(
    [
      [30, L - 20],
      [26, L - 24],
      [34, L - 60],
      [44, L - 110],
    ],
    16,
    (i) => (i === 1 ? A : iron),
    { finish: bare },
  )
  y.lathe(
    [
      [0.1, L + 74],
      [15, L + 62],
      [21, L + 30],
      [18, L - 4],
      [11, L - 20],
    ],
    20,
    0xffa23c,
    { finish: lit(2.4) },
  )
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU,
      at = (q: number, h: number): V3 => [Math.sin(a) * q, L + h, Math.cos(a) * q]
    spin.bar(iron, at(30, -20), at(42, 20), 1.8)
    spin.bar(iron, at(42, 20), at(38, 56), 1.8)
    spin.bar(iron, at(38, 56), at(12, 88), 1.8)
  }
  for (const [q, h] of [
    [30, -20],
    [42, 20],
    [38, 56],
  ] as const)
    spin.lathe(
      [
        [q + 3, L + h + 3],
        [q + 3, L + h - 3],
        [q - 2, L + h - 3],
        [q - 2, L + h + 3],
        [q + 3, L + h + 3],
      ],
      20,
      S,
      { finish: bare },
    )
  spin.lathe(
    [
      [0.1, L + 112],
      [5, L + 104],
      [20, L + 90],
      [24, L + 82],
      [0.1, L + 84],
    ],
    16,
    A,
    { finish: bare },
  )
  y.c.ring(iron, 0, L + 124, 0, 11, 2, bare)
  quad(k.glow, [-120, L - 95, 0], [120, L - 95, 0], [120, L + 145, 0], [-120, L + 145, 0], 0xff9a3a, 2)
  quad(k.glow, [0, L - 95, -120], [0, L - 95, 120], [0, L + 145, 120], [0, L + 145, -120], 0xff9a3a, 2)
  // Dock cut into the front of the rock.
  const Z = 268
  y.box(iron, 0, -10, 190, 150, 82, 120, { ...bare, bevel: 5 })
  mouth(k, 0, -12, Z, 108, 50, 40, 0xffa04a, 0x6a5446)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++)
      y.box(
        walls[(i * 3 + (s > 0 ? 1 : 0)) % 6],
        s * (74 + r() * 8),
        -44 + i * 17,
        206 + r() * 30,
        26 + r() * 12,
        15,
        30 + r() * 30,
        { rough: 0.8, metal: 0.25, bevel: 1, rot: [0, (r() - 0.5) * 0.2, 0] },
      )
    y.greeble(s * 76, 30, 215, 34, 70, 26, 8)
    // Docking arms with freighters.
    y.bar(steel, [s * 190, -60, 60], [s * 345, -40, 110], 6, { ...bare, sides: 8 })
    y.bar(iron, [s * 190, -84, 60], [s * 345, -48, 110], 2.5)
    for (let i = 0; i < 7; i++)
      y.chip(i % 2 ? iron : 0xd99a2a, s * (205 + i * 22), -57 + i * 2.9, 65 + i * 7, 5, 16, 15, bare)
    y.box(0x7a4430, s * 348, -42, 112, 22, 26, 30, { ...bare, bevel: 3 })
    beacon(k, s * 362, -26, 112, 10, s > 0 ? 0x6fff9a : 0xff5a4a, s + 1)
  }
  const wreck = (
    id: 'hauler' | 'liner' | 'shuttle' | 'corsair',
    x: number,
    h: number,
    z: number,
    e: V3,
    size: number,
    paint: Partial<Paint> = {},
  ) => {
    const g = stillShip(
      id,
      {
        base: 0x9a8f7c,
        second: 0x5b5248,
        accent: 0xa8542a,
        glow: 0xff9a4a,
        pattern: 'plain',
        wear: 1,
        decal: 0,
        ...paint,
      },
      true,
    )
    g.center()
    y.c.mesh(g, 0xffffff, x, h, z, size, size, size, { rot: e })
    g.dispose()
  }
  wreck('hauler', 372, -44, 140, [0, 0.15, 0], 1.5)
  wreck('shuttle', -374, -38, 128, [0, -0.4, 0], 1.6, { accent: 0x2f7f86 })
  // A liner that missed the dock years ago and became a street.
  wreck('liner', -168, 20, -70, [0.42, 0.9, 0.22], 1.25, { base: 0x8f8a80 })
  for (let i = 0; i < 46; i++)
    pin(
      k.panes,
      [-168 + (r() - 0.5) * 120, 42 + r() * 26, -70 + (r() - 0.5) * 130],
      [1.4, 0, 0.6],
      [0, 1.4, 0],
      hot[i % 5],
      1.6,
    )
  // Cables and lights strung from the cage to the town.
  for (let i = 0; i < 9; i++) {
    const a = i * 0.698 + 0.3,
      x = Math.sin(a) * 150,
      z = Math.cos(a) * 125,
      g = top(x, z) + 24
    let b: V3 = [Math.sin(a) * 34, L - 30, Math.cos(a) * 34]
    for (let j = 1; j <= 7; j++) {
      const t = j / 7,
        q: V3 = [
          Math.sin(a) * (34 + 116 * t) + (x - Math.sin(a) * 150) * t,
          L - 30 + (g - L + 30) * t - 40 * t * (1 - t),
          Math.cos(a) * (34 + 91 * t),
        ]
      y.bar(dark, b, q, 0.5)
      y.chip([0xffc870, 0xff8a4a, 0xff6a8a][j % 3], q[0], q[1] - 1.6, q[2], 2.4, 2.8, 2.4, lit(2.4))
      b = q
    }
  }
  // Loose rocks that never left.
  for (let i = 0; i < 16; i++) {
    const a = r() * TAU,
      q = 300 + r() * 110,
      s = 8 + r() * 26
    if (Math.cos(a) > 0.55) continue // keep the approach clear
    y.c.gem(0x6e5a4a, Math.sin(a) * q, -120 + r() * 120, Math.cos(a) * q * 0.8 - 40, s, s * 0.7, s * 0.9, {
      rough: 0.95,
      rot: [r() * 3, r() * 3, 0],
    })
  }
  for (let i = 0; i < 60; i++) {
    // Burrow windows low in the rock.
    const a = r() * TAU,
      d = new T.Vector3(Math.sin(a), -0.1 - r() * 0.5, Math.cos(a)).normalize(),
      s = dent(d)
    pin(
      k.panes,
      [d.x * 253 * s, d.y * 167 * s - 70, d.z * 218 * s],
      [Math.cos(a) * 1.6, 0, -Math.sin(a) * 1.6],
      [0, 1.4, 0],
      hot[i % 5],
      1.8,
    )
  }
}

// ---- Synod: an iron cathedral with its own reflection hanging below ----
function synod(k: Kit) {
  const { y, spin } = k,
    red = 0xff3a22
  const spire = (x: number, v: number, z: number, w: number, h: number, up: 1 | -1, n = 8) => {
    // A stepped tower that ends in a needle.
    y.at(x, v, z, up > 0 ? 0 : Math.PI, 0, 0, () => {
      let q = w,
        g = 0
      for (let i = 0; i < 3; i++) {
        const t = h * [0.3, 0.2, 0.13][i]
        y.lathe(
          [
            [q * 0.47, g + t],
            [q * 0.53, g + t * 0.94],
            [q * 0.5, g + t * 0.9],
            [q * 0.56, g],
          ],
          n,
          (j, s) => (j === 1 ? dark : j === 0 ? iron : s % 2 ? B : base(0.78)),
        )
        for (let s = 0; s < n; s++) {
          const a = ((s + 0.5) / n) * TAU
          y.chip(
            red,
            Math.sin(a) * q * 0.5,
            g + t * 0.5,
            Math.cos(a) * q * 0.5,
            q * 0.035,
            t * 0.6,
            q * 0.035,
            { ...lit(1.7), rot: [0, a, 0] },
          )
          const e = (s / n) * TAU
          y.chip(
            dark,
            Math.sin(e) * q * 0.55,
            g + t * 0.52,
            Math.cos(e) * q * 0.55,
            q * 0.07,
            t * 1.12,
            q * 0.1,
            { ...bare, rot: [0, e, 0] },
          )
        }
        g += t
        q *= 0.76
      }
      y.lathe(
        [
          [0.1, h],
          [q * 0.1, h * 0.86],
          [q * 0.44, g],
        ],
        n,
        (j, s) => (s % 2 ? S : second(0.8)),
        { finish: bare },
      )
    })
  }
  // Nave: a long ribbed hall running toward the dock.
  const nave = (z: number, w: number, h: number) => ({
    z,
    p: [
      [0, h],
      [w * 0.3, h * 0.7],
      [w * 0.5, h * 0.56],
      [w * 0.5, 0],
      [w * 0.62, -8],
      [w * 0.5, -44],
      [0, -76],
    ] as P2[],
  })
  y.skin(
    [nave(-210, 60, 90), nave(-170, 104, 132), nave(150, 104, 132), nave(214, 92, 118)],
    (j, i) =>
      j < 2 ? (i === 1 ? S : second(0.85)) : j === 2 ? B : j === 3 ? iron : j === 4 ? base(0.8) : dark,
    { ends: [iron, B] },
  )
  for (let i = 0; i < 11; i++) {
    const z = -156 + i * 30
    y.chip(iron, 0, 133, z, 5, 14, 8)
    for (const s of [-1, 1]) {
      // Flying buttresses with needles on their piers.
      y.fin(
        [
          [z - 5, -30],
          [z + 5, -30],
          [z + 5, 60],
          [z + 2, 74],
          [z - 2, 74],
          [z - 5, 60],
        ],
        s * 92,
        9,
        [iron, B, iron],
        { chamfer: 1.5 },
      )
      y.bar(iron, [s * 90, 56, z], [s * 50, 78, z], 2.6)
      y.bar(iron, [s * 90, 26, z], [s * 52, 42, z], 2.2)
      y.c.cone(S, s * 92, 92, z, 9, 38, 9, { ...bare, sides: 4 })
      // Tall windows between the piers.
      const at = z + 15
      if (i < 10) {
        y.chip(soot, s * 52.2, 36, at, 1, 62, 15)
        for (let j = -1; j < 2; j++)
          y.chip(red, s * 52.8, 34 + (j ? 0 : 5), at + j * 4.4, 0.8, 50 + (j ? 0 : 8), 2.2, lit(1.5))
      }
      y.chip(i % 2 ? 0xff8a4a : red, s * 62, -6, z, 2, 3, 6, lit(2))
      // Hanging claws.
      y.fin(
        [
          [z - 4, -40],
          [z + 4, -40],
          [z + 1, -118 - (i % 3) * 16],
        ],
        s * 40,
        6,
        [iron, dark, iron],
        { chamfer: 1 },
      )
    }
  }
  // West front: twin towers, a rose window, the dock between them.
  for (const s of [-1, 1]) {
    spire(s * 84, 20, 214, 62, 330, 1)
    spire(s * 84, 24, 214, 62, 210, -1)
    spire(s * 62, 20, -190, 42, 230, 1)
    spire(s * 62, 20, -190, 42, 190, -1)
    spire(s * 150, 0, 20, 46, 250, 1)
    spire(s * 150, 4, 20, 46, 230, -1)
    y.skin(
      [
        {
          z: -8,
          p: [
            [0, 30],
            [14, 22],
            [14, -14],
            [0, -26],
          ],
        },
        {
          z: 48,
          p: [
            [0, 30],
            [14, 22],
            [14, -14],
            [0, -26],
          ],
        },
      ],
      B,
    )
    y.box(B, s * 104, 6, 20, 76, 44, 40, { ...paintwork, bevel: 4 })
    y.box(iron, s * 104, 30, 20, 76, 6, 30, bare)
    wall(k, [s * 104, 8, 40.6], 0, 60, 22, 9, 3, [2, 4], [red, 0xff8a4a], 0.3)
    wall(k, [s * 104, 8, -0.6], Math.PI, 60, 22, 9, 3, [2, 4], [red, 0xff8a4a], 0.3)
    beacon(k, s * 84, 356, 214, 11, red, s + 1)
    beacon(k, s * 150, 254, 20, 9, red, s + 3)
  }
  spire(0, 110, -20, 86, 410, 1, 10)
  spire(0, -50, -20, 78, 330, -1, 10)
  beacon(k, 0, 526, -20, 16, red)
  y.box(B, 0, 70, 220, 110, 150, 26, { ...paintwork, bevel: 5 })
  y.at(0, 96, 234, Math.PI / 2, 0, 0, () => {
    y.lathe(
      [
        [33, 2],
        [33, -2],
        [27, 2],
        [27, 3],
      ].reverse() as P2[],
      28,
      iron,
      { finish: bare },
    )
    for (let i = 0; i < 12; i++)
      y.c.mesh(
        new T.BoxGeometry(1, 1, 1),
        i % 2 ? red : 0xff8a4a,
        Math.sin(i * 0.5236) * 16,
        1,
        Math.cos(i * 0.5236) * 16,
        4.4,
        1,
        17,
        { ...lit(1.9), rot: [0, i * 0.5236, 0] },
      )
    y.tube(red, 0, 1.4, 0, 12, 1.4, 12, { ...lit(2.4), sides: 14 })
  })
  y.box(iron, 0, 6, 240, 128, 70, 50, { ...bare, bevel: 5 })
  mouth(k, 0, 2, 296, 104, 52, 46, red, iron)
  for (const s of [-1, 1])
    y.fin(
      [
        [262, 34],
        [300, 34],
        [326, 60],
        [262, 92],
      ],
      s * 56,
      7,
      [iron, B, iron],
      { chamfer: 1.5 },
    )
  // Forge decks: bot foundries glow along the keel.
  for (const s of [-1, 1])
    y.greeble(s * 46, -58, 0, 30, 320, 90, 13, [Math.PI, 0, s * 0.5], [iron, dark, steel, second(0.7)])
  for (let i = 0; i < 22; i++) y.chip(0xff8a3a, (i % 2 ? 1 : -1) * 20, -73, -150 + i * 14, 6, 2, 7, lit(2.4))
  y.greeble(0, 131, -20, 22, 280, 60, 9)
  // The broken crown: a turning halo of blades around the high spire.
  spin.at(0, 300, -20, 0, 0, 0, () => {
    spin.lathe(
      [
        [118, 5],
        [126, 0],
        [118, -5],
        [110, 0],
        [118, 5],
      ],
      48,
      (i, s) => (s % 12 > 9 ? dark : i < 2 ? S : iron),
      { finish: bare },
    )
    for (let i = 0; i < 18; i++) {
      if (i % 6 === 5) continue
      spin.at(0, 0, 0, 0, (i / 18) * TAU, 0, () => {
        spin.fin(
          [
            [116, -16],
            [126, -16],
            [132, 0],
            [124, i % 3 ? 44 : 74],
            [118, 4],
          ],
          0,
          5,
          [iron, B, iron],
          { chamfer: 1 },
        )
        spin.chip(red, 0, 0, 127, 1.6, 20, 2, lit(2.4))
      })
    }
  })
  for (let i = 0; i < 5; i++)
    y.bar(
      iron,
      [Math.sin(i * 1.2566) * 24, 300, -20 + Math.cos(i * 1.2566) * 24],
      [Math.sin(i * 1.2566) * 112, 300, -20 + Math.cos(i * 1.2566) * 112],
      1.5,
    )
}

const sheets: Record<
  StationId,
  { slots: number[]; panels: number; wear: number; turn: number; make: (k: Kit) => void }
> = {
  concord: {
    slots: [0xe6eaee, 0x8594a3, 0x2f6fc4, 0x58b4ff],
    panels: 13,
    wear: 0.12,
    turn: 0.016,
    make: concord,
  },
  lantern: {
    slots: [0x9a8f7c, 0x5b5248, 0xb0602c, 0xffa04a],
    panels: 9,
    wear: 0.8,
    turn: 0.07,
    make: lantern,
  },
  synod: { slots: [0x74787f, 0x43464e, 0xb02820, 0xff3a22], panels: 12, wear: 0.3, turn: -0.03, make: synod },
}
type Built = { still: T.BufferGeometry; spin: T.BufferGeometry; glow: T.BufferGeometry }
const cache = new Map<StationId, Built>()
function build(id: StationId): Built {
  const old = cache.get(id)
  if (old) return old
  const k: Kit = {
    y: new Yard(),
    spin: new Yard(),
    glow: { p: [], u: [], c: [], k: [] },
    panes: new Facets(),
  }
  sheets[id].make(k)
  k.panes.into(k.y.c)
  const glow = new T.BufferGeometry()
  glow.setAttribute('position', new T.Float32BufferAttribute(k.glow.p, 3))
  glow.setAttribute('uv', new T.Float32BufferAttribute(k.glow.u, 2))
  glow.setAttribute('color', new T.Float32BufferAttribute(k.glow.c, 3))
  glow.setAttribute('kind', new T.Float32BufferAttribute(k.glow.k, 1))
  const out = { still: k.y.bones[0].clay.build(), spin: k.spin.bones[0].clay.build(), glow }
  cache.set(id, out)
  return out
}
const glowMaterial = () =>
  new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `attribute float kind; attribute vec3 color; varying vec2 u; varying vec3 c; varying float k;
      void main(){ u = uv; c = color; k = kind; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float time; varying vec2 u; varying vec3 c; varying float k;
      void main(){
        float a;
        if (k < .5) { float e = min(min(u.x, 1. - u.x) * 2., min(u.y, 1. - u.y)); a = .14 + .5 * exp(-e * 22.) + .05 * sin(u.y * 60. - time * 2. + sin(u.x * 30. + time)); }
        else { float r = length(u - .5) * 2.; a = pow(max(0., 1. - r), k > 1.9 && k < 2.1 ? 2.2 : 3.);
          a *= k > 1.9 && k < 2.1 ? .42 : 2.6 * smoothstep(.55, 1., sin(time * 2.4 + k * 9.)) + .25; }
        gl_FragColor = vec4(c * a, 1.);
      }`,
  })

export class StationModel {
  root = new T.Group()
  private skin: Matter
  private halo: T.ShaderMaterial
  private wheel: T.Mesh
  constructor(readonly id: StationId) {
    const s = sheets[id],
      g = build(id)
    this.skin = matter({ slots: s.slots, panels: s.panels, wear: s.wear, rim: 0.1 })
    this.halo = glowMaterial()
    const still = new T.Mesh(g.still, this.skin),
      glow = new T.Mesh(g.glow, this.halo)
    this.wheel = new T.Mesh(g.spin, this.skin)
    for (const m of [still, this.wheel]) m.castShadow = m.receiveShadow = true
    // The synod crown turns around its own spire.
    if (id === 'synod') {
      const pivot = new T.Group()
      pivot.position.z = -20
      this.wheel.position.z = 20
      pivot.add(this.wheel)
      this.root.add(pivot)
    } else this.root.add(this.wheel)
    glow.renderOrder = 3
    this.root.add(still, glow)
  }
  update(_dt: number, t: number) {
    const o = this.id === 'synod' ? this.wheel.parent! : this.wheel
    o.rotation.y = t * sheets[this.id].turn
    this.halo.uniforms.time.value = t
  }
  dispose() {
    this.root.removeFromParent()
    this.skin.dispose()
    this.halo.dispose()
  }
}
