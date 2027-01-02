// Heads, hair, beards and helmets. Origin at the top of the neck, chin near y 0, face toward -z.
import * as T from 'three'
import {
  dentAt,
  depth,
  lid,
  mark,
  on,
  scalp,
  skull,
  Skin,
  type Dent,
  type Face,
  type Ring,
} from '../galaxykeepers/sculpt'
import type { Look } from './look'
import { bell, body, emblem, grow, ink, lump, mat, type Kit, type P3 } from './rig'
import { badges } from './outfit-body'

const closed = ['trooper', 'commander', 'clan', 'tyrant', 'scout', 'hunter', 'general']
export const isClosed = (l: Look) => closed.includes(l.helmet)
const rings = (w: number, d: number, h: number, jaw: number, chin: number): Ring[] => [
  { y: -0.012, w: jaw * 0.55, d: 0.045, z: 0.006 },
  { y: 0.0, w: jaw * 0.66, d: d * 0.58, z: -0.01 - chin * 0.8, n: 2.1 },
  { y: 0.022, w: jaw * 0.86, d: d * 0.71, z: -0.012 - chin * 0.75, n: 2.2 },
  { y: 0.05, w: jaw, d: d * 0.81, z: -0.011 - chin * 0.4, n: 2.25 },
  { y: 0.082, w: (jaw + w * 1.6) / 2.6, d: d * 0.89, z: -0.01, n: 2.25 },
  { y: h * 0.48, w: w * 0.975, d: d * 0.98, z: 0, n: 2.2 },
  { y: h * 0.62, w, d, z: 0.002, n: 2.1 },
  { y: h * 0.76, w: w * 0.95, d: d * 0.97, z: 0.005 },
  { y: h * 0.88, w: w * 0.77, d: d * 0.8, z: 0.007 },
  { y: h * 0.965, w: w * 0.46, d: d * 0.49, z: 0.008 },
  { y: h, w: 0.004, d: 0.004, z: 0.008 },
]
const shapes: Record<
  Look['face'],
  {
    jaw: number
    chin: number
    cheek: number
    brow: number
    nose: number
    eye: number
    tilt: number
    lid: number
  }
> = {
  calm: { jaw: 0.067, chin: 0.013, cheek: 0.005, brow: 0.0065, nose: 1, eye: 0.0178, tilt: 0, lid: 1.16 },
  stern: { jaw: 0.072, chin: 0.018, cheek: 0.006, brow: 0.0095, nose: 1.1, eye: 0.017, tilt: 0.3, lid: 1.26 },
  young: {
    jaw: 0.062,
    chin: 0.009,
    cheek: 0.004,
    brow: 0.004,
    nose: 0.82,
    eye: 0.019,
    tilt: -0.1,
    lid: 1.05,
  },
  old: {
    jaw: 0.068,
    chin: 0.012,
    cheek: 0.008,
    brow: 0.009,
    nose: 1.15,
    eye: 0.0165,
    tilt: -0.16,
    lid: 1.26,
  },
  scarred: {
    jaw: 0.069,
    chin: 0.015,
    cheek: 0.006,
    brow: 0.0085,
    nose: 1,
    eye: 0.0175,
    tilt: 0.24,
    lid: 1.2,
  },
  sharp: {
    jaw: 0.059,
    chin: 0.017,
    cheek: 0.01,
    brow: 0.0075,
    nose: 0.95,
    eye: 0.0175,
    tilt: 0.16,
    lid: 1.16,
  },
}
export function faceOf(l: Look): Face {
  const f = shapes[l.face],
    sp = l.species
  const wide = sp === 'elder' ? 1.16 : sp === 'amphibian' ? 1.14 : sp === 'insectoid' ? 1.02 : 1,
    tall = sp === 'amphibian' ? 0.245 : sp === 'elder' ? 0.225 : 0.25
  const old = l.face === 'old' || sp === 'elder' ? 1 : 0,
    nose = f.nose * (sp === 'elder' ? 0.7 : sp === 'amphibian' || sp === 'insectoid' ? 0.15 : 1)
  const dents: Dent[] = [
    [0.034, 0.124, 0.0195, 0.013, -0.0125],
    [0.03, 0.146, 0.024, 0.008, f.brow],
    [0, 0.128, 0.0085, 0.02, 0.008 * nose],
    [0, 0.104, 0.0085, 0.017, 0.013 * nose],
    [0, 0.086, 0.0115, 0.0085, 0.02 * nose],
    [0.0125, 0.082, 0.0065, 0.006, 0.008 * nose],
    [0, 0.073, 0.013, 0.004, -0.005],
    [0.047, 0.094, 0.02, 0.014, f.cheek],
    [0, 0.0605, 0.019, 0.005, 0.0055],
    [0, 0.0545, 0.02, 0.0022, -0.004],
    [0, 0.048, 0.017, 0.006, 0.0065],
    [0, 0.037, 0.016, 0.005, -0.003],
    [0, 0.016, 0.02, 0.012, 0.005 + f.chin * 0.3],
    [0.05, 0.062, 0.014, 0.02, l.face === 'sharp' ? -0.008 : -0.0035],
  ]
  if (old)
    dents.push(
      [0.03, 0.073, 0.005, 0.017, -0.0042],
      [0.03, 0.105, 0.014, 0.0035, -0.0032],
      [0, 0.176, 0.05, 0.0028, -0.0026],
      [0, 0.19, 0.045, 0.0028, -0.0024],
      [0.05, 0.05, 0.01, 0.018, -0.005],
    )
  if (sp === 'amphibian')
    dents.push([0, 0.05, 0.055, 0.004, -0.008], [0, 0.1, 0.03, 0.03, 0.01], [0.03, 0.15, 0.03, 0.02, 0.006])
  const lip = (x: number, y: number) => Math.exp(-((x / 0.023) ** 4)) * bell(y, 0.0545, 0.0085)
  return {
    rings: rings(0.079 * wide, 0.097, tall, f.jaw * wide, f.chin),
    eye: [0.0335 * (wide > 1.1 ? 1.06 : 1), 0.124, f.eye * (sp === 'elder' ? 1.12 : 1)],
    skin: ink.skin(),
    dents,
    rough: sp === 'amphibian' ? 0.3 : 0.55,
    // Only ever darken: the palette lookup depends on the ratio between channels.
    paint(x, y, z, a, b) {
      const front = z < -0.03 ? 1 : 0
      let k = 1 - lip(x, y) * front * 0.3
      k *=
        1 -
        front *
          (bell(Math.abs(x), 0.034, 0.02) * bell(y, 0.116, 0.013) * 0.16 +
            bell(x, 0, 0.014) * bell(y, 0.075, 0.005) * 0.25)
      const jaw =
        Math.max(0, 1 - Math.max(0, y - 0.045 - Math.abs(x) * 0.55) / 0.02) *
        (z < 0.045 ? 1 : 0) *
        (1 - lip(x, y))
      if (l.beard === 'stubble')
        k *= 1 - Math.min(1, Math.max(jaw, bell(y, 0.069, 0.0055) * Math.exp(-((x / 0.027) ** 4)))) * 0.34
      if (sp === 'amphibian') k *= 1 + Math.sin(a * 5 + y * 60) * Math.sin(y * 90) * 0.13
      if (sp === 'elder') k *= 1 + Math.sin(y * 210 + Math.abs(x) * 40) * 0.05 * front
      b.multiplyScalar(k)
    },
  }
}
function ears(k: Kit, f: Face, tip = 0, size = 1) {
  const x = f.rings[5].w * 1.0
  for (const s of [-1, 1])
    k.at(
      s * x,
      0.108,
      0.012,
      0,
      s * -0.42,
      s * -0.1,
      () =>
        k.loft(
          [
            { y: -0.026, w: 0.006, d: 0.008 },
            { y: -0.012, w: 0.01, d: 0.013 },
            { y: 0.012, w: 0.012, d: 0.021, z: 0.004 },
            { y: 0.028 + tip * 0.4, w: 0.009, d: 0.016, z: 0.006 },
            { y: 0.036 + tip, w: 0.004, d: 0.005, z: 0.008 + tip * 0.3 },
          ],
          { color: (a) => ink.skin(Math.cos(a) > 0.2 ? 0.7 : 1), rough: 0.55, seg: 10, round: [1, 1] },
        ),
      size,
    )
}
// Iris in the eye slot with a dark pupil. Rows run from the pupil to the white.
function eye(
  k: Kit,
  x: number,
  y: number,
  z: number,
  r: number,
  o: { glow?: number; white?: number; size?: number } = {},
) {
  const size = o.size ?? 0.64,
    row: [number, number, number][] = [
      [0.02, 0x08070a, 0],
      [size * 0.42, 0x08070a, 0],
      [size * 0.44, ink.eyes(1.2), 0],
      [size * 0.8, ink.eyes(1), 0],
      [size * 0.98, ink.eyes(0.45), 0],
      [size * 1.04, o.white ?? 0xeee8de, 0],
      [1.2, o.white ?? 0xeee8de, 0],
      [1.9, 0xcfc6ba, 0],
    ]
  k.loft(
    row.map(([a]) => ({ y: Math.cos(a) * r, w: Math.sin(a) * r, d: Math.sin(a) * r })),
    {
      color: (_a, _y, t) => row[Math.round(t * (row.length - 1))][1],
      rough: 0.1,
      glow: o.glow ?? 0,
      seg: k.lite ? 16 : 18,
      sub: 1,
    },
    [x, y, z],
    [-Math.PI / 2, 0, 0],
  )
  k.fine(() => k.bead(0xffffff, x + r * 0.26, y + r * 0.34, z - r * 0.88, r * 0.22, { glow: 1, rough: 0.1 }))
}
function eyes(k: Kit, l: Look, f: Face, o: { glow?: number; white?: number; size?: number } = {}) {
  const [ex, ey, er] = f.eye,
    ez = depth(f, ex, ey) + er * 0.6,
    s = shapes[l.face]
  k.pivot = [0, body.neck + ey, ez]
  k.to('head')
  for (const q of [-1, 1]) {
    eye(k, q * ex, ey, ez, er, o)
    k.at(0, ey, ez, 0, 0, 0, () => {
      if (!k.lite) lid(k.c, q * ex, er, 3.3, 2.0, ink.skin(0.84), ink.skin(0.6), 0)
    })
  }
  k.to('lids')
  for (const q of [-1, 1])
    if (!k.lite) lid(k.c, q * ex, er, -0.9, s.lid, ink.skin(0.88), 0x1a1210, q * s.tilt * 0.3)
  k.to('head')
}
function brows(k: Kit, l: Look, f: Face, color = ink.hair(0.8)) {
  const s = shapes[l.face],
    [ex, ey] = f.eye,
    y = ey + 0.0245,
    z = depth(f, ex, y) - 0.0015,
    w = 0.0165,
    r = l.face === 'old' ? 0.0052 : 0.0042,
    t = s.tilt * w
  for (const q of [-1, 1])
    k.sweep(
      [
        [q * (ex - w * 0.95), y - t - 0.001, z + 0.0005],
        [q * (ex - w * 0.3), y + 0.0018, z - 0.0014],
        [q * (ex + w * 0.45), y + 0.003 + t * 0.6, z + 0.002],
        [q * (ex + w * 1.08), y - 0.002 + t * 0.4, z + 0.0105],
      ],
      [r * 0.8, r, r * 0.85, r * 0.25],
      color,
      { rough: 0.9, flat: 0.62, up: [0, 0, 1], seg: 6 },
    )
}
function beard(k: Kit, l: Look, f: Face) {
  const b = l.beard
  if (b === 'none' || b === 'stubble') return
  const c = (t = 1) => ink.hair(0.92 * t)
  if (b !== 'goatee')
    for (const q of [-1, 1])
      k.sweep(
        [
          [q * 0.002, 0.0695, depth(f, 0.002, 0.0695) - 0.002],
          [q * 0.016, 0.068, depth(f, 0.016, 0.068) - 0.003],
          [q * 0.029, 0.058, depth(f, 0.029, 0.058) - 0.002],
          ...(b === 'moustache' ? ([[q * 0.034, 0.042, depth(f, 0.034, 0.042) - 0.002]] as P3[]) : []),
        ],
        [0.0055, 0.0072, 0.003],
        c(1.05),
        { rough: 0.85, seg: 7, flat: 0.7, up: [0, 0, 1] },
      )
  if (b === 'goatee')
    k.loft(
      [
        { y: 0.04, w: 0.017, d: 0.012 },
        { y: 0.02, w: 0.02, d: 0.02 },
        { y: -0.004, w: 0.013, d: 0.016 },
        { y: -0.026, w: 0.003, d: 0.004 },
      ],
      {
        color: (a) => c(0.92 + Math.sin(a * 9) * 0.12),
        rough: 0.85,
        seg: 14,
        bump: (a) => Math.sin(a * 9) * 0.0008,
      },
      [0, 0, -0.086],
    )
  if (b === 'short' || b === 'full') {
    const low = b === 'full' ? 0.034 : 0.006,
      shell = grow(f.rings.slice(0, 5), 0.007, 0.0095).map((r, i) =>
        i === 0
          ? { ...r, y: -0.016 - low, w: r.w * 0.78, d: r.d * 1.1, z: -0.022 }
          : i === 1
            ? { ...r, y: -0.004 - low * 0.5, z: (r.z ?? 0) - 0.008 }
            : r,
      )
    // The jaw line from ear to ear, with a gap for the mouth.
    k.loft(shell, {
      color: (a, y) => c(0.86 + Math.sin(a * 23 + y * 90) * 0.13),
      rough: 0.9,
      seg: 40,
      sub: 2,
      open: [-1.66, 1.66],
      thick: 0.006,
      tight: true,
      round: [0.5, 0],
      bump: (a, y) =>
        -T.MathUtils.smoothstep(Math.abs(a), 1.15, 1.66) * 0.0075 +
        Math.sin(a * 23 + y * 70) * 0.0012 -
        T.MathUtils.smoothstep(y, 0.036, 0.046) * Math.exp(-((a / 0.34) ** 4)) * 0.019 -
        T.MathUtils.smoothstep(y, 0.062, 0.082) * T.MathUtils.smoothstep(1.2 - Math.abs(a), 0, 0.5) * 0.016,
    })
  }
}
const lock = (k: Kit, pts: P3[], r: number[], t = 1, flat = 0.7) =>
  k.sweep(pts, r, ink.hair(t), { rough: 0.55, flat, seg: k.lite ? 3 : 4, sub: k.lite ? 1 : 2 })
function hair(k: Kit, l: Look, f: Face) {
  const h = l.hair
  if (h === 'none') return
  // Hair that grows out of the skull: no edge stands off, and the grooves follow the comb.
  const mane = (
    off: (u: number, v: number) => number,
    o: { color?: (shade: number) => number; line?: number; low?: number; groove?: number } = {},
  ) => {
    const cols = k.lite ? 10 : 36,
      rows = k.lite ? 5 : 13,
      skin = new Skin()
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const u = (i / cols) * 2 - 1,
          v = j / rows,
          au = Math.abs(u),
          from = (o.line ?? 0.56) + 0.42 * au ** 3 - 0.1 * bell(au, 0.62, 0.2) + (i % 2) * 0.03,
          to = (o.low ?? 3.78) - au * 0.35,
          edge = T.MathUtils.smoothstep(Math.min(v * 13, (1 - v) * 9, (1 - au) * 9), 0, 1),
          ridge = Math.sin(u * 52 + v * 2.5)
        const p = scalp(
          f,
          u * 1.38,
          from + (to - from) * v,
          -0.002 + edge * (off(u, v) + ridge * (o.groove ?? 0.0011)),
        )
        if (p[2] < 0) p[2] -= Math.max(0, dentAt(f, p[0], p[1])) * edge // clears the brow
        skin.add(...p, (o.color ?? ink.hair)(0.9 + ridge * 0.13 + Math.sin(u * 19) * 0.05), { rough: 0.6 })
      }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++)
        skin.quad(
          j * (cols + 1) + i,
          j * (cols + 1) + i + 1,
          (j + 1) * (cols + 1) + i + 1,
          (j + 1) * (cols + 1) + i,
          true,
        )
    skin.into(k.c)
  }
  const rows = (n: number, draw: (a: number, flat: number, i: number) => void) => {
    const m = k.lite ? Math.ceil(n / 2) : n
    for (let i = 0; i < m; i++) {
      const u = m > 1 ? (i / (m - 1)) * 2 - 1 : 0
      draw(u, Math.abs(u), i)
    }
  }
  const P = (side: number, t: number, off: number) => scalp(f, side, t, off)
  const burn = () => {
    for (const q of [-1, 1])
      k.sweep(
        [
          [q * 0.0775, 0.17, -0.004],
          [q * 0.0785, 0.13, -0.012],
          [q * 0.0745, 0.095, -0.014],
        ],
        [0.014, 0.011, 0.004],
        ink.hair(0.9),
        { rough: 0.6, flat: 0.32, up: [1, 0, 0] },
      )
  }
  if (h === 'short') {
    mane((u, v) => 0.008 + bell(v, 0.3, 0.3) * 0.007 - Math.abs(u) * 0.003)
    rows(9, (u, flat, i) =>
      lock(
        k,
        [
          P(u * 0.9 + 0.06, 0.56 + flat * 0.14 + ((i * 5) % 4) * 0.035, 0.001),
          P(u * 0.95 + 0.03, 0.82 + (i % 2) * 0.06, 0.013 - flat * 0.004),
          P(u * 0.9, 1.3, 0.013 - flat * 0.005),
          P(u * 0.85, 1.95, 0.005),
        ],
        [0.004, 0.013, 0.016, 0.004],
        0.85 + (i % 3) * 0.12,
      ),
    )
    burn()
  } else if (h === 'swept') {
    mane((u, v) => 0.009 + bell(v, 0.2, 0.2) * 0.016 - Math.abs(u) * 0.004)
    rows(11, (u, flat, i) =>
      lock(
        k,
        [
          P(u * 0.9 - 0.05, 0.55 + flat * 0.16 + ((i * 5) % 4) * 0.03, 0.001),
          P(u * 0.95 + 0.04, 0.74, 0.02 - flat * 0.01 + ((i * 7) % 5) * 0.002),
          P(u + 0.1, 1.15, 0.024 - flat * 0.013),
          P(u + 0.08, 1.75, 0.014 - flat * 0.006),
          P(u * 0.9, 2.5, 0.004),
        ],
        [0.004, 0.014, 0.018, 0.017, 0.004],
        0.84 + ((i * 3) % 4) * 0.12,
      ),
    )
    burn()
  } else if (h === 'long' || h === 'bun' || h === 'braids') {
    mane((u, v) => 0.009 + bell(v, 0.3, 0.3) * 0.006 - Math.abs(u) * 0.002)
    rows(11, (u, flat, i) =>
      lock(
        k,
        [
          P(u * 0.9 + 0.04, 0.55 + flat * 0.14 + ((i * 5) % 4) * 0.03, 0.001),
          P(u * 1.05, 0.8, 0.013),
          P(u * 1.05, 1.35, 0.013 - flat * 0.003),
          P(u * 0.95, 2.1, 0.012),
          P(u * (h === 'bun' ? 0.4 : 0.8), 2.75, 0.008),
        ],
        [0.004, 0.012, 0.015, 0.014, 0.006],
        0.84 + (i % 4) * 0.11,
      ),
    )
    if (h === 'bun')
      k.ball(ink.hair(0.95), 0, 0.19, 0.118, 0.075, 0.072, 0.06, { rough: 0.6 })
        .ring(ink.accent(), 0, 0.186, 0.096, 0.026, 0.006, mat.cloth)
        .ring(ink.hair(0.75), 0, 0.19, 0.125, 0.026, 0.006, { rough: 0.6 })
    if (h === 'long') {
      k.to('head', 'tail')
      rows(13, (u, flat, i) => {
        const a = u * 2.05,
          x = Math.sin(a) * 0.084,
          z = Math.cos(a) * 0.078 + 0.03
        lock(
          k,
          [
            [x * 0.94, 0.16, z * 0.9],
            [x * 1.06, 0.06, z + 0.006],
            [x * 1.02, -0.05, z + 0.012],
            [x * 0.95 + Math.sin(i * 2.3) * 0.006, -0.13 + flat * 0.05 + (i % 3) * 0.01, z + 0.01],
          ],
          [0.013, 0.018, 0.016, 0.004],
          0.82 + (i % 4) * 0.12,
        )
      })
      k.to('head')
    }
    if (h === 'braids') {
      for (const q of [-1, 0, 1]) {
        k.to('head', 'tail')
        for (let i = 0; i < (k.lite ? 2 : 9); i++) {
          const t = i / (k.lite ? 2 : 9)
          k.bead(
            ink.hair(i % 2 ? 1 : 0.8),
            q * (0.062 + t * 0.012) + (i % 2 ? 0.003 : -0.003),
            0.075 - t * 0.29,
            0.066 + Math.sin(t * 3) * 0.018,
            0.034 - t * 0.009,
            { rough: 0.6 },
            k.lite ? 4.8 : 1.35,
          )
        }
        if (!k.lite) k.ball(ink.metal(), q * 0.074, -0.222, 0.07, 0.022, 0.026, 0.022, mat.steel)
      }
      k.to('head')
    }
    burn()
  } else if (h === 'curls') {
    mane(() => 0.012, { groove: 0.002 })
    const n = k.lite ? 16 : 48
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n,
        v = 1 - t * 1.28,
        a = i * 2.39996,
        r = Math.sqrt(Math.max(0, 1 - v * v)),
        p: P3 = [Math.sin(a) * r * 0.089, 0.165 + v * 0.098, Math.cos(a) * r * 0.1 + 0.018]
      if ((p[2] < -0.045 && p[1] < 0.19) || (p[2] < 0.01 && p[1] < 0.165)) continue
      k.bead(ink.hair(0.78 + ((i * 7) % 6) * 0.08), ...p, k.lite ? 0.06 : 0.039 + ((i * 3) % 4) * 0.004, {
        rough: 0.8,
      })
    }
  } else if (h === 'crop') {
    mane(() => 0.0068, { groove: 0.0004 })
  } else if (h === 'mohawk') {
    mane(() => 0.0058, { color: (t) => ink.skin(0.3 + t * 0.35), groove: 0 })
    rows(9, (u, _f, i) => {
      const t = 0.62 + ((u + 1) / 2) * 2.1,
        a = P(0, t, -0.002),
        b = P(0, t + 0.16, 0.052 - Math.abs(u) * 0.018)
      for (const q of [-1, 1])
        lock(
          k,
          [
            [q * 0.007, a[1], a[2]],
            [q * 0.005, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
            [0, b[1], b[2]],
          ],
          [0.015, 0.014, 0.003],
          0.85 + (i % 3) * 0.14,
          0.8,
        )
    })
  } else if (h === 'topknot') {
    mane(() => 0.0058, { color: (t) => ink.skin(0.3 + t * 0.35), groove: 0 })
    rows(9, (u, flat, i) =>
      lock(
        k,
        [P(u * 0.7, 0.75 + flat * 0.1, 0.001), P(u * 0.6, 1.1, 0.008), P(u * 0.3, 1.75, 0.012)],
        [0.006, 0.013, 0.01],
        0.85 + (i % 3) * 0.12,
      ),
    )
    k.ring(ink.accent(), 0, 0.262, 0.03, 0.014, 0.006, { ...mat.cloth, rot: [Math.PI / 2, 0, 0] })
    k.to('head', 'tail')
    lock(
      k,
      [
        [0, 0.255, 0.03],
        [0, 0.305, 0.055],
        [0, 0.26, 0.115],
        [0, 0.14, 0.14],
        [0, 0.03, 0.13],
      ],
      [0.013, 0.02, 0.022, 0.018, 0.003],
      1,
      0.8,
    )
    k.to('head')
  }
}
function species(k: Kit, l: Look, f: Face) {
  const sp = l.species,
    covered = isClosed(l)
  if (sp === 'tendril') {
    if (!covered && l.helmet !== 'hood') {
      // A soft crown that divides into two long tails, with painted bands.
      const crown = new Skin(),
        cols = k.lite ? 8 : 26,
        rows = k.lite ? 4 : 10
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= cols; i++) {
          const u = (i / cols) * 2 - 1,
            v = j / rows,
            edge = T.MathUtils.smoothstep(Math.min(v * 9, (1 - v) * 7, (1 - Math.abs(u)) * 8), 0, 1)
          crown.add(
            ...scalp(
              f,
              u * 1.34,
              0.66 + Math.abs(u) ** 3 * 0.3 + v * 2.85,
              -0.002 + edge * (0.011 + Math.sin(v * 3.1) * 0.009),
            ),
            v < 0.06 ? ink.accent() : ink.skin(0.96 - bell(u, 0, 0.16) * 0.1),
            { rough: 0.5 },
          )
        }
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++)
          crown.quad(
            j * (cols + 1) + i,
            j * (cols + 1) + i + 1,
            (j + 1) * (cols + 1) + i + 1,
            (j + 1) * (cols + 1) + i,
            true,
          )
      crown.into(k.c)
      k.sweep(
        [-1.25, -0.8, -0.4, 0, 0.4, 0.8, 1.25].map((u) =>
          scalp(f, u, 0.68 + Math.abs(u / 1.34) ** 3 * 0.3, 0.006),
        ),
        [0.005, 0.0062, 0.005],
        ink.accent(),
        { ...mat.leather, seg: 6 },
      )
      k.ball(ink.metal(1.1), ...scalp(f, 0, 0.67, 0.011), 0.018, 0.022, 0.012, mat.steel)
    }
    k.to('head', 'tail')
    for (const q of [-1, 1])
      k.sweep(
        [
          [q * 0.05, 0.2, 0.07],
          [q * 0.088, 0.12, 0.085],
          [q * 0.108, 0.0, 0.07],
          [q * 0.118, -0.14, 0.045],
          [q * 0.12, -0.3, 0.03],
          [q * 0.115, -0.42, 0.035],
        ],
        [0.032, 0.042, 0.044, 0.038, 0.026, 0.006],
        (t) =>
          (t > 0.3 && t < 0.36) || (t > 0.55 && t < 0.6) || (t > 0.76 && t < 0.8)
            ? ink.trim(1.2)
            : ink.skin(1 - Math.sin(t * 46) ** 8 * 0.16),
        { rough: 0.5, seg: 12, sub: 6 },
      )
    k.sweep(
      [
        [0, 0.2, 0.1],
        [0, 0.08, 0.125],
        [0, -0.06, 0.12],
        [0, -0.17, 0.11],
      ],
      [0.03, 0.036, 0.028, 0.006],
      (t) => (t > 0.5 && t < 0.58 ? ink.trim(1.2) : ink.skin(0.95)),
      { rough: 0.5, seg: 10, sub: 5 },
    )
    k.to('head')
    if (!covered && !k.lite) {
      for (const q of [-1, 1])
        mark(
          k.c,
          f,
          [
            [q * 0.05, 0.1],
            [q * 0.056, 0.078],
            [q * 0.046, 0.058],
          ],
          0.007,
          ink.trim(1.3),
        )
      mark(
        k.c,
        f,
        [
          [0, 0.172],
          [0, 0.15],
          [0, 0.138],
        ],
        0.01,
        ink.trim(1.3),
      )
    }
  } else if (sp === 'horned' && !covered) {
    if (l.helmet !== 'hood' && l.helmet !== 'hat')
      for (let i = 0; i < 9; i++) {
        const a = -1.9 + (i / 8) * 3.8,
          lift = i % 2 ? 1 : 0.72,
          p = on(f.rings, a, 0.2, -0.006),
          d = new T.Vector3(p[0], 0.055, p[2]).normalize().multiplyScalar(0.05 * lift + (i === 4 ? 0.006 : 0))
        k.sweep(
          [
            p,
            [p[0] + d.x * 0.6, p[1] + d.y * 0.55, p[2] + d.z * 0.6],
            [p[0] + d.x * 0.8, p[1] + d.y * 1.3, p[2] + d.z * 0.8],
          ],
          [0.012, 0.0085, 0.0015],
          (t) => (t < 0.25 ? 0x6d5d49 : t > 0.7 ? 0xe2d6bc : 0xb9a888),
          { rough: 0.4, seg: 7 },
        )
      }
    if (!k.lite) {
      const dark = { rough: 0.5 }
      for (const q of [-1, 1]) {
        mark(
          k.c,
          f,
          [
            [q * 0.008, 0.186],
            [q * 0.018, 0.164],
            [q * 0.02, 0.146],
          ],
          0.011,
          0x0d0b0c,
          dark,
        )
        mark(
          k.c,
          f,
          [
            [q * 0.064, 0.15],
            [q * 0.056, 0.13],
            [q * 0.05, 0.112],
            [q * 0.036, 0.098],
            [q * 0.024, 0.08],
          ],
          0.011,
          0x0d0b0c,
          dark,
        )
        mark(
          k.c,
          f,
          [
            [q * 0.062, 0.096],
            [q * 0.056, 0.07],
            [q * 0.04, 0.05],
            [q * 0.03, 0.032],
          ],
          0.01,
          0x0d0b0c,
          dark,
        )
        mark(
          k.c,
          f,
          [
            [q * 0.01, 0.046],
            [q * 0.012, 0.03],
            [q * 0.008, 0.012],
          ],
          0.006,
          0x0d0b0c,
          dark,
        )
      }
      mark(
        k.c,
        f,
        [
          [0, 0.142],
          [0, 0.12],
          [0, 0.1],
        ],
        0.007,
        0x0d0b0c,
        dark,
      )
    }
  } else if (sp === 'elder' && !covered) {
    for (const q of [-1, 1])
      k.sweep(
        [
          [q * 0.082, 0.112, 0.01],
          [q * 0.13, 0.13, 0.004],
          [q * 0.185, 0.142, 0.012],
          [q * 0.235, 0.13, 0.03],
        ],
        [0.014, 0.034, 0.027, 0.003],
        (t) => ink.skin(1 - t * 0.14),
        { rough: 0.55, flat: 0.3, up: [0, 0.2, 1], seg: 12, sub: 4 },
      )
    if (l.hair === 'none')
      for (let i = 0; i < (k.lite ? 4 : 11); i++) {
        const a = (i - 5) * 0.34
        lock(
          k,
          [scalp(f, a * 0.5, 2.2, 0), scalp(f, a * 0.52, 2.5, 0.008), scalp(f, a * 0.55, 2.9, 0.006)],
          [0.003, 0.005, 0.001],
          1,
        )
      }
  } else if (sp === 'amphibian' && !covered) {
    for (const q of [-1, 1]) {
      for (let i = 0; i < 3; i++)
        k.sweep(
          [
            [q * (0.083 - i * 0.004), 0.075 - i * 0.014, 0.018 + i * 0.01],
            [q * (0.088 - i * 0.004), 0.05 - i * 0.014, 0.03 + i * 0.01],
            [q * (0.07 - i * 0.004), 0.026 - i * 0.012, 0.034 + i * 0.01],
          ],
          [0.003, 0.006, 0.002],
          ink.skin(0.62 + i * 0.1),
          { rough: 0.3, flat: 0.5 },
        )
      if (l.helmet !== 'hood')
        k.sweep(
          [
            [q * 0.06, 0.18, 0.04],
            [q * 0.08, 0.2, 0.085],
            [q * 0.072, 0.17, 0.13],
          ],
          [0.008, 0.022, 0.004],
          ink.accent(0.9),
          { rough: 0.35, flat: 0.25, up: [1, 0, 0] },
        )
    }
    if (l.helmet !== 'hood')
      k.sweep(
        [
          [0, 0.24, -0.03],
          [0, 0.272, 0.025],
          [0, 0.242, 0.085],
          [0, 0.14, 0.105],
        ],
        [0.008, 0.028, 0.032, 0.008],
        ink.accent(0.9),
        { rough: 0.35, flat: 0.16, up: [1, 0, 0.01], seg: 10 },
      )
  } else if (sp === 'insectoid' && !covered) {
    for (const q of [-1, 1]) {
      k.sweep(
        [
          [q * 0.03, 0.2, -0.05],
          [q * 0.045, 0.27, -0.06],
          [q * 0.07, 0.32, -0.03],
        ],
        [0.006, 0.004, 0.0035],
        ink.skin(0.7),
        { seg: 6 },
      )
      if (l.helmet === 'none') k.ball(ink.skin(1.2), q * 0.071, 0.322, -0.028, 0.016, 0.016, 0.016)
      k.sweep(
        [
          [q * 0.026, 0.045, -0.085],
          [q * 0.032, 0.022, -0.108],
          [q * 0.014, 0.0, -0.11],
        ],
        [0.011, 0.009, 0.002],
        ink.skin(0.6),
        { rough: 0.35 },
      )
      k.sweep(
        [
          [q * 0.048, 0.05, -0.065],
          [q * 0.056, 0.018, -0.085],
          [q * 0.034, -0.01, -0.092],
        ],
        [0.01, 0.008, 0.002],
        ink.skin(0.75),
        { rough: 0.35 },
      )
    }
    for (let i = 0; i < 4; i++)
      k.sweep(
        [
          [-0.05 + i * 0.008, 0.2 + i * 0.012, -0.05 + i * 0.016],
          [0, 0.222 + i * 0.01, -0.062 + i * 0.018],
          [0.05 - i * 0.008, 0.2 + i * 0.012, -0.05 + i * 0.016],
        ],
        [0.004, 0.008, 0.004],
        ink.skin(0.72 + i * 0.08),
        { rough: 0.35, seg: 6 },
      )
  } else if (sp === 'cyborg' && !covered) {
    // Plated jaw and temple with a lens over one eye.
    const jaw = grow(f.rings.slice(1, 5), 0.0055, 0.006)
    k.loft(jaw, {
      color: (a, y) =>
        Math.abs(Math.sin(a * 10)) < 0.22 && Math.cos(a) > 0.3 && y < 0.05
          ? 0x15171a
          : ink.metal(0.95 - Math.abs(Math.sin(a * 2)) * 0.1),
      ...mat.steel,
      seg: 32,
      open: [-1.9, 1.9],
      thick: 0.006,
      round: [0.4, 0],
      bump: (a, y) => -T.MathUtils.smoothstep(y, 0.05, 0.072) * Math.exp(-((a / 0.5) ** 4)) * 0.03,
    })
    for (const q of [-1, 1])
      k.tube(ink.metal(0.8), q * 0.079, 0.085, 0.012, 0.03, 0.016, 0.03, {
        ...mat.steel,
        rot: [0, 0, Math.PI / 2],
      }).tube(0x15171a, q * 0.088, 0.085, 0.012, 0.016, 0.008, 0.016, { rot: [0, 0, Math.PI / 2] })
    k.loft(
      [
        { y: 0.1, w: 0.081, d: 0.099, n: 2.2 },
        { y: 0.15, w: 0.084, d: 0.101, z: 0.002, n: 2.1 },
        { y: 0.21, w: 0.072, d: 0.088, z: 0.006 },
      ],
      { color: ink.metal(0.85), ...mat.steel, seg: 16, open: [0.72, 1.9], thick: 0.006 },
    )
    k.tube(ink.metal(0.7), 0.0335, 0.124, -0.094, 0.044, 0.02, 0.044, {
      ...mat.steel,
      rot: [Math.PI / 2, 0, 0],
    }).ball(ink.visor(), 0.0335, 0.124, -0.104, 0.026, 0.026, 0.01, { glow: 2.6, rough: 0.1 })
    for (let i = 0; i < 3; i++)
      k.sweep(
        [
          [0.07, 0.2 - i * 0.012, 0.03 + i * 0.02],
          [0.088, 0.15, 0.06 + i * 0.016],
          [0.05, 0.03, 0.085 + i * 0.006],
        ],
        [0.005, 0.005, 0.005],
        i === 1 ? ink.accent(0.8) : 0x22262b,
        { rough: 0.6, seg: 6 },
      )
  }
}
const P2 = (f: Face, side: number, t: number) => scalp(f, side, t, 0.004)
function droidHead(k: Kit, l: Look) {
  if (isClosed(l)) return
  const bare =
    l.helmet === 'none' ||
    l.helmet === 'hood' ||
    l.helmet === 'hat' ||
    l.helmet === 'crown' ||
    l.helmet === 'goggles'
  k.loft(
    [
      { y: 0.0, w: 0.036, d: 0.045, z: -0.014, n: 3 },
      { y: 0.03, w: 0.05, d: 0.07, z: -0.016, n: 3 },
      { y: 0.08, w: 0.062, d: 0.084, z: -0.006, n: 2.8 },
      { y: 0.14, w: 0.07, d: 0.088, n: 2.6 },
      { y: 0.2, w: 0.062, d: 0.082, z: 0.006, n: 2.4 },
      { y: 0.236, w: 0.034, d: 0.05, z: 0.01 },
    ],
    {
      color: (a, y) =>
        Math.abs(y - 0.092) < 0.004 ? ink.trim() : ink.primary(0.95 + Math.cos(a * 2) * 0.06),
      ...mat.plate,
      metal: 0.4,
      seg: 24,
      round: [0.3, 0.6],
    },
  )
  for (const q of [-1, 1]) {
    if (bare)
      k.ball(0x111316, q * 0.028, 0.126, -0.082, 0.036, 0.03, 0.02, { rough: 0.3 }).ball(
        ink.eyes(),
        q * 0.028,
        0.126,
        -0.091,
        0.018,
        0.016,
        0.008,
        { glow: 3, rough: 0.1 },
      )
    k.tube(ink.metal(), q * 0.071, 0.12, 0.012, 0.045, 0.014, 0.045, {
      ...mat.steel,
      rot: [0, 0, Math.PI / 2],
    })
    k.sweep(
      [
        [q * 0.03, 0.02, 0.03],
        [q * 0.05, 0.0, 0.055],
        [q * 0.035, -0.06, 0.05],
      ],
      [0.006, 0.006, 0.006],
      0x1d2024,
      { seg: 6 },
    )
  }
  for (let i = 0; i < 4; i++)
    k.box(0x15171a, 0, 0.034 + i * 0.011, -0.088 + i * 0.0015, 0.05 - Math.abs(i - 1.5) * 0.008, 0.004, 0.012)
  k.box(ink.accent(), 0, 0.21, -0.062, 0.018, 0.06, 0.03, { ...mat.plate, rot: [0.5, 0, 0] })
}

// ---- Helmets ----
const shell: Ring[] = [
  { y: -0.02, w: 0.088, d: 0.1, z: -0.004, n: 2.3 },
  { y: 0.03, w: 0.102, d: 0.116, z: -0.006, n: 2.3 },
  { y: 0.09, w: 0.108, d: 0.124, z: -0.002, n: 2.2 },
  { y: 0.15, w: 0.109, d: 0.128, z: 0.002, n: 2.1 },
  { y: 0.205, w: 0.1, d: 0.118, z: 0.005 },
  { y: 0.25, w: 0.076, d: 0.092, z: 0.008 },
  { y: 0.276, w: 0.036, d: 0.045, z: 0.01 },
  { y: 0.283, w: 0.004, d: 0.005, z: 0.01 },
]
// Raised patch that hugs a shell between two angles and heights.
const patchOn = (
  k: Kit,
  from: Ring[],
  a0: number,
  a1: number,
  y0: number,
  y1: number,
  off: number,
  color: number,
  o = {},
  seg = 12,
  bump?: (a: number, y: number) => number,
) => {
  const r: Ring[] = []
  for (let i = 0; i <= 4; i++) {
    const y = y0 + ((y1 - y0) * i) / 4,
      side = on(from, Math.PI / 2, y),
      front = on(from, 0, y),
      back = on(from, Math.PI, y)
    r.push({ y, w: side[0] + off, d: (back[2] - front[2]) / 2 + off, z: (back[2] + front[2]) / 2, n: 2.2 })
  }
  k.loft(r, { color, open: [a0, a1], seg, sub: 1, thick: 0.008, bump, ...o })
}
function helmet(k: Kit, l: Look) {
  const h = l.helmet
  if (h === 'none') return
  const white = (t = 1) => ink.primary(t),
    gloss = { rough: 0.26, metal: 0.05 },
    glass = { rough: 0.06, metal: 0.6 }
  if (h === 'trooper' || h === 'commander') {
    k.loft(shell, {
      color: (a, y) => (y < -0.012 ? ink.trim() : white(0.97 + Math.cos(a) * 0.03)),
      ...gloss,
      seg: 34,
      round: [0.2, 0],
      bump: (a, y) => lump(a, 0, 0.34) * bell(y, 0.02, 0.05) * 0.012,
    })
    // Broad eye band that dips to a point under each eye.
    k.plate(
      shell,
      -1.24,
      1.24,
      (a) => 0.106 + 0.014 * (a / 1.24) ** 2 - 0.05 * bell(Math.abs(a), 0.42, 0.19),
      (a) => 0.157 - 0.012 * (a / 1.24) ** 2,
      0.004,
      ink.visor(),
      { ...glass, seg: 34, rows: 3 },
    )
    k.plate(
      shell,
      -1.3,
      1.3,
      (a) => 0.157 - 0.01 * (a / 1.24) ** 2,
      (a) => 0.176 - 0.014 * (a / 1.24) ** 2,
      0.013,
      white(0.9),
      { ...gloss, seg: 24 },
    )
    for (const q of [-1, 1]) {
      k.plate(
        shell,
        q * 0.24,
        q * 0.68,
        () => 0.0,
        (a) => 0.036 - Math.abs(Math.abs(a) - 0.3) * 0.03,
        0.009,
        ink.trim(0.8),
        { ...mat.rubber, seg: 8 },
      )
      k.fine(() => {
        for (let i = 0; i < 4; i++) {
          const p = on(shell, q * (0.32 + i * 0.08), 0.016, 0.011)
          k.box(ink.metal(0.9), ...p, 0.005, 0.024, 0.006, { ...mat.steel, rot: [0, -q * 0.45, 0] })
        }
      })
      k.tube(white(0.9), q * 0.106, 0.09, 0.018, 0.058, 0.02, 0.066, {
        ...gloss,
        rot: [0, 0, Math.PI / 2],
      }).tube(ink.accent(), q * 0.115, 0.09, 0.018, 0.034, 0.012, 0.034, {
        ...mat.plate,
        rot: [0, 0, Math.PI / 2],
      })
      k.plate(
        shell,
        q * 0.84,
        q * 1.42,
        (a) => 0.008 + Math.abs(a) * 0.01,
        (a) => 0.02 + (Math.abs(a) - 0.84) * 0.075,
        0.005,
        ink.accent(),
        { ...gloss, seg: 8 },
      )
      k.plate(
        shell,
        q * 1.95,
        q * 2.9,
        (a) => 0.03 + (Math.abs(a) - 1.95) * 0.02,
        () => 0.066,
        0.004,
        ink.trim(1.1),
        { ...mat.rubber, seg: 8 },
      )
    }
    k.sweep(
      [
        [0, 0.17, -0.128],
        [0, 0.24, -0.1],
        [0, 0.288, -0.02],
        [0, 0.262, 0.07],
        [0, 0.19, 0.13],
      ],
      [0.009, 0.013, 0.015, 0.013, 0.008],
      ink.accent(),
      { ...gloss, flat: 1, seg: 8 },
    )
    k.tube(ink.trim(), 0, 0.022, -0.136, 0.034, 0.02, 0.034, { ...mat.rubber, rot: [Math.PI / 2, 0, 0] })
    if (h === 'commander') {
      k.plate(
        shell,
        -1.05,
        1.05,
        (a) => 0.17 - 0.012 * a * a,
        (a) => 0.181 - 0.012 * a * a,
        0.034,
        ink.accent(),
        { ...gloss, seg: 22 },
      )
      for (const q of [-1, 1])
        k.sweep(
          [
            [q * 0.05, 0.255, -0.03],
            [q * 0.06, 0.298, 0.01],
            [q * 0.05, 0.27, 0.07],
          ],
          [0.006, 0.01, 0.004],
          ink.accent(),
          { ...gloss, flat: 0.5 },
        )
      k.tube(ink.metal(), 0.124, 0.17, 0.02, 0.012, 0.13, 0.012, mat.steel)
        .box(ink.trim(), 0.124, 0.235, 0.006, 0.02, 0.026, 0.05, mat.plate)
        .ball(ink.visor(), 0.124, 0.236, -0.02, 0.014, 0.014, 0.01, { glow: 1.5 })
      k.tube(ink.metal(), -0.12, 0.2, 0.034, 0.006, 0.2, 0.006, mat.steel)
    }
  } else if (h === 'clan') {
    const steel = { rough: 0.3, metal: 0.55 }
    k.loft(shell, {
      color: (a, y) => (y < -0.012 ? ink.trim() : ink.primary(0.97 + Math.cos(a * 2) * 0.03)),
      ...steel,
      seg: 34,
      round: [0.15, 0],
      bump: (a, y) =>
        -lump(a, 0, 0.75) * bell(y, 0.02, 0.06) * 0.006 +
        (lump(a, 0.95, 0.24) + lump(a, -0.95, 0.24)) * bell(y, 0.045, 0.045) * 0.011,
    })
    // Winged brow over a visor slot that narrows down to the chin.
    k.plate(
      shell,
      -1.18,
      1.18,
      (a) => 0.088 + 0.028 * T.MathUtils.smoothstep(Math.abs(a), 0.15, 1.1),
      (a) => 0.148 - 0.008 * a * a,
      0.004,
      ink.visor(),
      { ...glass, seg: 30 },
    )
    k.plate(
      shell,
      -0.17,
      0.17,
      (a) => -0.012 - Math.abs(a) * 0.02,
      () => 0.1,
      0.004,
      ink.visor(),
      { ...glass, seg: 6, rows: 3 },
    )
    for (const q of [-1, 1]) {
      // Cheeks sweep back from the slot.
      k.plate(
        shell,
        q * 0.2,
        q * 1.12,
        (a) => -0.008 + T.MathUtils.smoothstep(Math.abs(a), 0.5, 1.12) * 0.03,
        (a) => 0.079 + 0.022 * T.MathUtils.smoothstep(Math.abs(a), 0.2, 1.1),
        0.009,
        ink.primary(0.92),
        { ...steel, seg: 14, rows: 3 },
      )
      k.plate(
        shell,
        q * 0.0,
        q * 1.3,
        (a) => 0.15 - 0.008 * a * a,
        (a) => 0.176 - 0.014 * a * a,
        0.012,
        ink.accent(),
        { ...steel, seg: 14 },
      )
      k.fine(() => {
        for (let i = 0; i < 3; i++)
          patchOn(
            k,
            shell,
            Math.min(q * 0.55, q * 0.85),
            Math.max(q * 0.55, q * 0.85),
            0.012 + i * 0.014,
            0.018 + i * 0.014,
            0.019,
            ink.trim(0.8),
            mat.rubber,
            4,
          )
      })
      k.tube(ink.metal(0.9), q * 0.11, 0.115, 0.02, 0.072, 0.018, 0.072, {
        ...steel,
        rot: [0, 0, Math.PI / 2],
      }).box(ink.accent(), q * 0.118, 0.115, 0.02, 0.012, 0.016, 0.06, mat.plate)
    }
    k.box(ink.metal(), 0.126, 0.2, 0.026, 0.014, 0.15, 0.022, steel).box(
      ink.trim(),
      0.126,
      0.276,
      0.014,
      0.018,
      0.022,
      0.05,
      mat.plate,
    )
    k.sweep(
      [
        [0, 0.176, -0.13],
        [0, 0.25, -0.088],
        [0, 0.283, 0],
      ],
      [0.005, 0.007, 0.004],
      ink.primary(0.85),
      { ...steel, seg: 7 },
    )
  } else if (h === 'tyrant') {
    const black = { rough: 0.16, metal: 0.25 }
    // Flared bowl over a hard angular mask.
    k.loft(
      [
        { y: 0.28, w: 0.02, d: 0.026, z: 0.01 },
        { y: 0.262, w: 0.07, d: 0.085, z: 0.01 },
        { y: 0.21, w: 0.108, d: 0.126, z: 0.008 },
        { y: 0.15, w: 0.118, d: 0.138, z: 0.008 },
        { y: 0.09, w: 0.127, d: 0.144, z: 0.012 },
        { y: 0.02, w: 0.145, d: 0.156, z: 0.02 },
        { y: -0.03, w: 0.166, d: 0.17, z: 0.026 },
      ],
      {
        color: (a, y) => ink.primary(y < -0.022 ? 1.3 : 1),
        ...black,
        seg: 40,
        open: [0.66, 5.62],
        thick: 0.012,
        round: [0.2, 0],
        bump: (a) => lump(a, Math.PI, 0.12) * 0.006,
      },
    )
    k.loft(
      [
        { y: 0.15, w: 0.108, d: 0.13, z: 0.006 },
        { y: 0.21, w: 0.1, d: 0.118, z: 0.006 },
        { y: 0.262, w: 0.066, d: 0.08, z: 0.008 },
      ],
      { color: ink.primary(), ...black, seg: 14, open: [-0.75, 0.75], thick: 0.01 },
    )
    const mask: Ring[] = [
      { y: -0.035, w: 0.05, d: 0.075, z: -0.036, n: 2.6 },
      { y: 0.01, w: 0.078, d: 0.1, z: -0.03, n: 2.5 },
      { y: 0.06, w: 0.09, d: 0.11, z: -0.02, n: 2.4 },
      { y: 0.11, w: 0.097, d: 0.112, z: -0.012, n: 2.4 },
      { y: 0.16, w: 0.1, d: 0.118, z: -0.006, n: 2.2 },
    ]
    k.loft(mask, {
      color: (a) => ink.primary(0.9 + Math.cos(a * 4) * 0.1),
      ...black,
      seg: 30,
      round: [0.5, 0],
      bump: (a, y) =>
        lump(a, 0, 0.16) * bell(y, 0.085, 0.045) * 0.016 -
        (lump(a, 0.52, 0.28) + lump(a, -0.52, 0.28)) *
          (bell(y, 0.118, 0.018) * 0.016 + bell(y, 0.04, 0.02) * 0.007),
    })
    for (const q of [-1, 1]) {
      const p = on(mask, q * 0.5, 0.118, -0.007)
      k.ball(ink.visor(1.2), ...p, 0.056, 0.032, 0.02, {
        rough: 0.05,
        metal: 0.4,
        glow: 0.35,
        rot: [0, -q * 0.4, q * 0.3],
      })
      k.sweep(
        [
          [q * 0.006, 0.136, -0.14],
          [q * 0.05, 0.152, -0.126],
          [q * 0.088, 0.142, -0.07],
        ],
        [0.007, 0.009, 0.005],
        ink.primary(1.3),
        { ...black, seg: 7 },
      )
      k.sweep(
        [
          [q * 0.03, 0.062, -0.128],
          [q * 0.052, 0.02, -0.112],
          [q * 0.032, -0.03, -0.1],
        ],
        [0.005, 0.007, 0.005],
        ink.metal(0.8),
        { ...mat.steel, seg: 6 },
      )
    }
    for (let i = 0; i < 5; i++)
      k.box(
        i % 2 ? ink.metal(0.9) : ink.trim(0.6),
        (i - 2) * 0.0115,
        0.018 - Math.abs(i - 2) * 0.004,
        -0.131 + Math.abs(i - 2) * 0.004,
        0.006,
        0.052,
        0.014,
        mat.steel,
      )
  } else if (h === 'scout') {
    k.loft(shell, {
      color: (a, y) => (y < 0 ? ink.trim() : ink.primary(0.97)),
      ...gloss,
      seg: 32,
      round: [0.2, 0],
    })
    k.plate(
      shell,
      -1.08,
      1.08,
      (a) => 0.07 + 0.03 * (a / 1.08) ** 2 + 0.014 * bell(a, 0, 0.2),
      (a) => 0.166 - 0.022 * (a / 1.08) ** 2,
      0.005,
      ink.visor(),
      { ...glass, seg: 28, rows: 4 },
    )
    k.plate(
      shell,
      -1.25,
      1.25,
      (a) => 0.167 - 0.02 * (a / 1.1) ** 2,
      (a) => 0.184 - 0.02 * (a / 1.1) ** 2,
      0.026,
      ink.primary(0.85),
      { ...gloss, seg: 24 },
    )
    k.loft(
      [
        { y: 0, w: 0.06, d: 0.032, n: 2.8 },
        { y: 0.035, w: 0.05, d: 0.03, n: 2.8 },
        { y: 0.062, w: 0.036, d: 0.024, n: 2.6 },
      ],
      { color: ink.secondary(1.2), ...mat.rubber, seg: 18, round: [0, 0.4] },
      [0, 0.032, -0.1],
      [-Math.PI / 2, 0, 0],
    )
    for (const q of [-1, 1])
      k.tube(ink.trim(), q * 0.04, 0.022, -0.135, 0.034, 0.05, 0.034, {
        ...mat.rubber,
        rot: [Math.PI / 2, 0, q * 0.3],
      }).tube(ink.accent(), q * 0.104, 0.1, 0.02, 0.066, 0.022, 0.066, {
        ...mat.plate,
        rot: [0, 0, Math.PI / 2],
      })
    k.box(ink.trim(), 0, 0.235, -0.082, 0.05, 0.026, 0.04, { ...mat.plate, rot: [0.6, 0, 0] }).ball(
      ink.accent(),
      0.012,
      0.24,
      -0.104,
      0.016,
      0.016,
      0.01,
      { glow: 1.6 },
    )
  } else if (h === 'pilot') {
    const open = grow(shell, 0.004)
    k.loft(open, {
      color: (a, y) => (Math.abs(a - 3.14) < 0.35 && y > 0.05 ? ink.accent() : ink.primary(0.98)),
      ...gloss,
      seg: 36,
      open: [1.02, 5.263],
      thick: 0.014,
    })
    k.loft(
      [
        { y: 0.178, w: 0.108, d: 0.126, z: 0.005 },
        { y: 0.215, w: 0.1, d: 0.117, z: 0.006 },
        { y: 0.252, w: 0.077, d: 0.093, z: 0.008 },
        { y: 0.28, w: 0.036, d: 0.045, z: 0.01 },
        { y: 0.287, w: 0.004, d: 0.005, z: 0.01 },
      ],
      {
        color: (a) => (Math.abs(Math.sin(a)) < 0.22 && Math.cos(a) > 0 ? ink.accent() : ink.primary(0.98)),
        ...gloss,
        seg: 30,
      },
    )
    k.plate(
      shell,
      -1.05,
      1.05,
      (a) => 0.172 - 0.006 * a * a,
      (a) => 0.226 - 0.02 * a * a,
      0.014,
      ink.visor(),
      { ...glass, glow: 0.06, seg: 24, rows: 3 },
    )
    for (const q of [-1, 1])
      k.tube(ink.trim(), q * 0.108, 0.1, 0.0, 0.07, 0.026, 0.08, { ...mat.rubber, rot: [0, 0, Math.PI / 2] })
        .tube(ink.metal(), q * 0.122, 0.1, 0, 0.036, 0.01, 0.036, { ...mat.steel, rot: [0, 0, Math.PI / 2] })
        .sweep(
          [
            [q * 0.1, 0.06, -0.03],
            [q * 0.088, 0.012, -0.055],
            [q * 0.03, -0.014, -0.07],
          ],
          [0.008, 0.008, 0.007],
          ink.trim(),
          { ...mat.leather, flat: 0.5 },
        )
    k.sweep(
      [
        [0.108, 0.08, -0.03],
        [0.098, 0.044, -0.08],
        [0.045, 0.036, -0.112],
      ],
      [0.004, 0.0035, 0.0035],
      0x1c1f24,
      { seg: 5 },
    ).ball(0x1c1f24, 0.038, 0.037, -0.113, 0.018, 0.014, 0.014)
  } else if (h === 'hunter') {
    const r: Ring[] = [
      { y: -0.022, w: 0.078, d: 0.094, z: -0.01, n: 2.8 },
      { y: 0.04, w: 0.096, d: 0.114, z: -0.008, n: 2.8 },
      { y: 0.11, w: 0.105, d: 0.122, n: 2.6 },
      { y: 0.18, w: 0.1, d: 0.118, z: 0.006, n: 2.5 },
      { y: 0.24, w: 0.072, d: 0.092, z: 0.012, n: 2.4 },
      { y: 0.266, w: 0.034, d: 0.045, z: 0.014 },
      { y: 0.273, w: 0.004, d: 0.005, z: 0.014 },
    ]
    k.loft(r, {
      color: (a, y) => (y < 0 ? ink.trim() : ink.primary(0.9 + Math.cos(a * 3) * 0.08)),
      rough: 0.45,
      metal: 0.4,
      seg: 30,
      round: [0.2, 0],
    })
    for (const q of [-1, 1]) {
      k.at(q * 0.044, 0.122, -0.118, 0, -q * 0.3, 0, () =>
        k
          .tube(ink.metal(0.9), 0, 0, 0, 0.066, 0.034, 0.066, {
            ...mat.steel,
            sides: 16,
            rot: [Math.PI / 2, 0, 0],
          })
          .ball(ink.visor(1.3), 0, 0, -0.016, 0.05, 0.05, 0.022, { rough: 0.05, glow: 1.1 }),
      )
      k.sweep(
        [
          [q * 0.03, 0.02, -0.13],
          [q * 0.085, -0.01, -0.1],
          [q * 0.1, 0.02, 0.03],
          [q * 0.06, 0.03, 0.12],
        ],
        [0.012, 0.011, 0.011, 0.01],
        (t) => (Math.floor(t * 18) % 2 ? 0x15171a : 0x2a2e33),
        { ...mat.rubber, seg: 7, sub: 5 },
      )
      k.box(ink.accent(), q * 0.1, 0.19, 0.03, 0.012, 0.07, 0.11, { ...mat.plate, rot: [-0.3, 0, q * 0.2] })
    }
    k.tube(ink.trim(), 0, 0.032, -0.14, 0.066, 0.05, 0.056, {
      ...mat.rubber,
      top: 0.38,
      rot: [-Math.PI / 2, 0, 0],
    })
    for (let i = 0; i < 3; i++)
      k.box(ink.metal(), (i - 1) * 0.014, 0.032, -0.168, 0.006, 0.03, 0.008, mat.steel)
    k.box(ink.accent(), 0, 0.2, -0.09, 0.03, 0.05, 0.05, { ...mat.plate, rot: [0.7, 0, 0] })
  } else if (h === 'visor') {
    const r: Ring[] = [
      { y: 0.095, w: 0.088, d: 0.108, n: 2.3 },
      { y: 0.155, w: 0.088, d: 0.108, n: 2.2 },
    ]
    k.loft(r, { color: ink.trim(), ...mat.plate, seg: 30, open: [-1.9, 1.9], thick: 0.014 })
    k.plate(
      r,
      -1.15,
      1.15,
      (a) => 0.114 + 0.004 * a * a,
      (a) => 0.138 - 0.004 * a * a,
      0.004,
      ink.visor(),
      { glow: 1.8, rough: 0.1, seg: 24 },
    )
    for (const q of [-1, 1]) k.box(ink.metal(), q * 0.092, 0.126, 0.028, 0.016, 0.05, 0.06, mat.steel)
    k.sweep(
      [
        [0.098, 0.15, 0.03],
        [0.104, 0.24, 0.05],
      ],
      [0.004, 0.002],
      ink.metal(),
      { ...mat.steel, seg: 5 },
    )
  } else if (h === 'mask') {
    const r: Ring[] = [
      { y: -0.022, w: 0.05, d: 0.078, z: -0.03, n: 2.4 },
      { y: 0.02, w: 0.072, d: 0.096, z: -0.022, n: 2.4 },
      { y: 0.07, w: 0.084, d: 0.108, z: -0.008, n: 2.3 },
      { y: 0.1, w: 0.086, d: 0.108, z: -0.004, n: 2.3 },
    ]
    k.loft(r, {
      color: (a, y) =>
        Math.abs(a) < 0.5 && Math.abs(Math.sin(y * 210)) < 0.3 && y < 0.055 ? 0x101215 : ink.secondary(1.1),
      ...mat.plate,
      seg: 32,
      open: [-1.85, 1.85],
      thick: 0.01,
      round: [0.5, 0],
      bump: (a, y) => lump(a, 0, 0.3) * bell(y, 0.055, 0.05) * 0.016,
    })
    for (const q of [-1, 1])
      k.tube(ink.metal(), q * 0.05, 0.034, -0.11, 0.036, 0.026, 0.036, {
        ...mat.steel,
        rot: [Math.PI / 2, 0, q * 0.7],
      }).box(ink.trim(), q * 0.084, 0.085, 0.05, 0.008, 0.024, 0.12, mat.leather)
    k.box(ink.trim(), 0, 0.085, 0.104, 0.13, 0.024, 0.008, mat.leather)
  } else if (h === 'crown') {
    k.loft(
      [
        { y: 0.172, w: 0.089, d: 0.108, z: 0.002 },
        { y: 0.196, w: 0.087, d: 0.105, z: 0.004 },
      ],
      { color: ink.metal(1.1), ...mat.steel, seg: 36, sub: 1, open: [0, 6.2831], thick: 0.007 },
    )
    for (let i = 0; i < 9; i++) {
      const a = (i - 4) * 0.34,
        tall = 0.075 - Math.abs(i - 4) * 0.011
      k.sweep(
        [
          [Math.sin(a) * 0.09, 0.185, -Math.cos(a) * 0.106],
          [Math.sin(a) * 0.1, 0.185 + tall * 0.6, -Math.cos(a) * 0.112],
          [Math.sin(a) * 0.094, 0.185 + tall, -Math.cos(a) * 0.1],
        ],
        [0.008, 0.006, 0.001],
        ink.metal(1.1),
        { ...mat.steel, flat: 0.5, seg: 6 },
      )
    }
    k.ball(ink.accent(), 0, 0.184, -0.11, 0.022, 0.026, 0.014, { rough: 0.05, glow: 0.8 })
  } else if (h === 'hat') {
    k.loft(
      [
        { y: 0.17, w: 0.096, d: 0.116, z: 0.004 },
        { y: 0.21, w: 0.093, d: 0.112, z: 0.004 },
        { y: 0.262, w: 0.076, d: 0.098, z: 0.004 },
        { y: 0.285, w: 0.06, d: 0.082, z: 0.004 },
      ],
      {
        color: (_a, y) => (y < 0.196 ? ink.trim() : ink.secondary(1.1)),
        ...mat.leather,
        seg: 30,
        round: [0, 0.35],
        bump: (a, y) => -T.MathUtils.smoothstep(y, 0.25, 0.28) * lump(a, 0, 0.5) * 0.02,
      },
    )
    k.loft(
      [
        { y: 0.17, w: 0.092, d: 0.112 },
        { y: 0.172, w: 0.14, d: 0.155 },
        { y: 0.184, w: 0.185, d: 0.19 },
      ],
      { color: ink.secondary(1.05), ...mat.leather, seg: 34, open: [0, 6.2831], thick: 0.008 },
    )
    k.box(ink.metal(), 0.0, 0.184, -0.115, 0.03, 0.022, 0.008, mat.steel)
  } else if (h === 'goggles') {
    k.ring(ink.trim(), 0, 0.185, 0.002, 0.095, 0.008, { ...mat.leather, rot: [Math.PI / 2 - 0.16, 0, 0] })
    for (const q of [-1, 1])
      k.at(q * 0.032, 0.196, -0.088, 0.35, -q * 0.24, 0, () =>
        k
          .tube(ink.metal(), 0, 0, 0, 0.054, 0.03, 0.05, {
            ...mat.steel,
            sides: 16,
            rot: [Math.PI / 2, 0, 0],
          })
          .ball(ink.visor(1.3), 0, 0, -0.014, 0.042, 0.04, 0.012, { rough: 0.05, glow: 0.3 }),
      )
  } else if (h === 'general') {
    // A long bare skull of a mask with swept fins.
    const r: Ring[] = [
      { y: -0.05, w: 0.026, d: 0.04, z: -0.055, n: 2.6 },
      { y: 0.0, w: 0.045, d: 0.07, z: -0.036, n: 2.5 },
      { y: 0.06, w: 0.066, d: 0.09, z: -0.018, n: 2.3 },
      { y: 0.115, w: 0.08, d: 0.1, z: -0.006, n: 2.2 },
      { y: 0.19, w: 0.084, d: 0.105, z: 0.004 },
      { y: 0.25, w: 0.062, d: 0.082, z: 0.01 },
      { y: 0.28, w: 0.022, d: 0.03, z: 0.014 },
    ]
    k.loft(r, {
      color: (a, y) => ink.primary(0.98 - Math.abs(Math.sin(a * 3 + y * 8)) * 0.07),
      rough: 0.5,
      seg: 34,
      round: [0.4, 0.15],
      bump: (a, y) =>
        -(lump(a, 0.42, 0.24) + lump(a, -0.42, 0.24)) * bell(y, 0.118, 0.022) * 0.026 -
        (lump(a, 0.5, 0.2) + lump(a, -0.5, 0.2)) * bell(y, 0.05, 0.03) * 0.01 +
        lump(a, 0, 0.12) * 0.006,
    })
    for (const q of [-1, 1]) {
      k.ball(0x0c0b0a, q * 0.033, 0.118, -0.082, 0.036, 0.032, 0.03, { rough: 0.6 }).ball(
        ink.eyes(),
        q * 0.033,
        0.118,
        -0.095,
        0.014,
        0.014,
        0.01,
        { glow: 3 },
      )
      k.sweep(
        [
          [q * 0.072, 0.13, -0.02],
          [q * 0.11, 0.17, 0.05],
          [q * 0.118, 0.25, 0.13],
        ],
        [0.014, 0.024, 0.003],
        ink.primary(0.88),
        { rough: 0.5, flat: 0.3, up: [0, 0, 1] },
      )
      k.sweep(
        [
          [q * 0.06, 0.06, -0.02],
          [q * 0.085, 0.03, 0.03],
          [q * 0.085, 0.04, 0.09],
        ],
        [0.008, 0.013, 0.003],
        ink.primary(0.8),
        { rough: 0.5, flat: 0.4, up: [0, 0, 1] },
      )
    }
    for (let i = 0; i < 6; i++)
      k.box(0x191614, 0, 0.034 - i * 0.012, -0.108 + i * 0.002, 0.03 - i * 0.003, 0.0035, 0.01)
  }
  if (h !== 'hood' && isClosed(l) && l.mark !== 'none' && h !== 'general' && !k.lite) {
    const m = badges[l.mark]
    if (m.length) emblem(k, shell, m, -0.055, 0.2, 0.026, ink.accent(0.8), { ...mat.plate, off: 0.0045 })
  }
}
function hood(k: Kit) {
  // Deep cloth cowl with a dark lining. The front edge frames the face.
  k.to('head')
  const r: Ring[] = [
    { y: -0.142, w: 0.012, d: 0.02, z: 0.14 },
    { y: -0.13, w: 0.062, d: 0.08, z: 0.135 },
    { y: -0.08, w: 0.106, d: 0.128, z: 0.122 },
    { y: 0.0, w: 0.12, d: 0.15, z: 0.124 },
    { y: 0.07, w: 0.117, d: 0.152, z: 0.13 },
    { y: 0.118, w: 0.107, d: 0.15, z: 0.13 },
    { y: 0.14, w: 0.097, d: 0.14, z: 0.128 },
  ]
  k.loft(
    r,
    {
      color: (a, y) => ink.cape((y > 0.13 ? 0.8 : 0.95) + Math.sin(a * 7 + y * 30) * 0.06),
      ...mat.cloth,
      seg: 30,
      open: [0.5, 5.783],
      thick: 0.014,
      bump: (a, y) => Math.sin(a * 5 + y * 40) * 0.003 + lump(a, Math.PI, 0.3) * bell(y, 0.12, 0.06) * 0.008,
    },
    [0, 0, 0],
    [-Math.PI / 2, 0, 0],
  )
  k.to('chest', 'hard')
  k.loft(
    [
      { y: 0.235, w: 0.155, d: 0.125, z: 0.004 },
      { y: 0.28, w: 0.13, d: 0.12, z: 0.008 },
      { y: 0.32, w: 0.112, d: 0.112, z: 0.012 },
    ],
    {
      color: (a, y) => ink.cape(0.85 + Math.sin(a * 9 + y * 60) * 0.08),
      ...mat.cloth,
      seg: 30,
      open: [0.3, 5.983],
      thick: 0.016,
      bump: (a) => Math.sin(a * 8) * 0.004,
    },
  )
}
// `off`: the face without its helmet. A solid helmet becomes a part of its own, for the hands or the belt.
const carried = (l: Look) => l.species !== 'droid' && (isClosed(l) || l.helmet === 'pilot')
export function drawHead(k: Kit, l: Look, off = false) {
  if (off && l.species !== 'droid') {
    drawHead(k, { ...l, helmet: 'none' })
    if (carried(l)) helmet(k.to('helm'), l)
    return
  }
  k.to('head')
  const cover = isClosed(l),
    f = faceOf(l)
  if (l.species === 'droid') droidHead(k, l)
  else if (!cover) {
    if (k.lite) {
      const seg = 18
      k.loft(f.rings, {
        rough: f.rough,
        seg,
        color: () => ink.skin(),
        bump: (a, y) => {
          const p = on(f.rings, a, y)
          return Math.cos(a) > 0 ? dentAt(f, p[0], p[1]) * Math.cos(a) : 0
        },
      })
    } else skull(k.c, { ...f, seg: 23 })
    if (
      l.species !== 'elder' &&
      l.species !== 'amphibian' &&
      l.species !== 'insectoid' &&
      l.species !== 'tendril'
    )
      ears(k, f)
    if (l.species === 'insectoid')
      for (const q of [-1, 1])
        k.ball(ink.eyes(0.9), q * 0.046, 0.132, -0.058, 0.066, 0.084, 0.07, {
          rough: 0.08,
          metal: 0.3,
          glow: 0.12,
          rot: [0, 0, q * 0.35],
        }).fine(() => k.ball(0xffffff, q * 0.04, 0.152, -0.09, 0.01, 0.014, 0.006, { glow: 0.8 }))
    else if (l.species === 'amphibian')
      for (const q of [-1, 1]) {
        k.ball(ink.skin(0.85), q * 0.064, 0.158, -0.03, 0.066, 0.064, 0.064, { rough: 0.3 })
        eye(k, q * 0.07, 0.16, -0.038, 0.029, { size: 1.05, white: 0x2a2418 })
      }
    else if (!k.lite || l.helmet !== 'visor') {
      // From afar the band of a visor hides the eyes.
      eyes(k, l, f)
      if (l.species !== 'horned' && l.species !== 'tendril')
        brows(k, l, f, l.species === 'elder' ? ink.hair() : undefined)
    }
    if (!k.lite && l.species !== 'insectoid' && l.helmet !== 'mask') {
      const w = l.species === 'amphibian' ? 0.046 : 0.0205,
        smile = l.face === 'calm' || l.face === 'sharp' ? 0.0012 : l.face === 'young' ? 0.002 : -0.0012
      mark(
        k.c,
        f,
        [
          [-w, 0.0545 + smile],
          [0, 0.054],
          [w, 0.0545 + smile],
        ],
        0.0034,
        ink.skin(0.45),
      )
      if (l.species !== 'amphibian')
        mark(
          k.c,
          f,
          [
            [-0.015, 0.0488],
            [0, 0.0468],
            [0.015, 0.0488],
          ],
          0.0068,
          ink.skin(0.76),
        )
    }
    if (['human', 'cyborg', 'elder'].includes(l.species) && l.helmet !== 'mask') beard(k, l, f)
    if (l.face === 'scarred' && !k.lite && l.species !== 'insectoid' && l.species !== 'amphibian')
      for (const [pts, w] of [
        [
          [
            [0.045, 0.172],
            [0.037, 0.15],
            [0.035, 0.143],
          ],
          0.004,
        ],
        [
          [
            [0.036, 0.102],
            [0.041, 0.085],
            [0.04, 0.066],
          ],
          0.0045,
        ],
      ] as [[number, number][], number][])
        mark(k.c, f, pts, w, ink.skin(0.58))
    const wig = ['none', 'goggles', 'visor', 'mask', 'crown'].includes(l.helmet)
    if (wig && ['human', 'cyborg', 'elder', 'horned'].includes(l.species)) hair(k, l, f)
    else if (
      ['hat', 'hood', 'pilot'].includes(l.helmet) &&
      l.hair !== 'none' &&
      ['human', 'cyborg'].includes(l.species)
    ) {
      hair(k, { ...l, hair: 'crop' }, f)
    }
  }
  k.to('head')
  species(k, l, f)
  k.to('head')
  if (l.helmet === 'hood') hood(k)
  else helmet(k, l)
  // Neck. Closed helmets sit on a seal.
  k.to('chest')
  const bare = !cover && l.species !== 'droid'
  k.loft(
    [
      { y: 0.285, w: 0.068, d: 0.066, z: 0.008 },
      { y: 0.32, w: 0.054, d: 0.057, z: 0.006 },
      { y: 0.365, w: 0.05, d: 0.054, z: 0.003 },
    ],
    {
      color: bare ? ink.skin(0.92) : (_a, _y, t) => (Math.floor(t * 6) % 2 ? 0x191b1f : 0x272a2f),
      rough: bare ? 0.55 : 0.75,
      seg: 18,
    },
  )
}
