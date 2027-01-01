// Tailoring shared by every hero, and the extra costumes of the lab crew. The lab rig never changes, only its clothes.
import * as T from 'three'
import type { Clay, Finish } from './clay'
import { loft, on, strap, sweep, type Ring } from './sculpt'

export type Part = 'hips' | 'chest' | 'head' | 'armUp' | 'armLow' | 'legUp' | 'legLow' | 'tail' | 'skirt'
type P3 = [number, number, number]
export const cloth: Finish = { rough: 0.92 },
  leather: Finish = { rough: 0.5 },
  steel: Finish = { metal: 0.85, rough: 0.35 },
  brass: Finish = { metal: 0.9, rough: 0.3 }
export const shade = (hex: number, k: number) => new T.Color(hex).multiplyScalar(k).getHex()
export const blend = (a: number, b: number, k: number) => new T.Color(a).lerp(new T.Color(b), k).getHex()
export const lump = (a: number, at: number, w: number) =>
  Math.exp(-((Math.atan2(Math.sin(a - at), Math.cos(a - at)) / w) ** 2))
export const bell = (v: number, at: number, w: number) => Math.exp(-(((v - at) / w) ** 2))

// ---- Shared pieces ----
// A fist closed around a grip at the hand joint. The grip runs along z.
export function fist(
  c: Clay,
  s: number,
  size: number,
  y: number,
  color: number,
  o: Finish & { tips?: number; claws?: number } = {},
) {
  const f: Finish = { rough: 0.55, ...o }
  c.at(
    0,
    y,
    -0.02,
    0,
    0,
    0,
    () => {
      loft(
        c,
        [
          { y: 0.095, w: 0.026, d: 0.03 },
          { y: 0.06, w: 0.031, d: 0.041, x: s * 0.008 },
          { y: 0.022, w: 0.025, d: 0.046, x: s * 0.024, n: 2.5 },
          { y: -0.012, w: 0.016, d: 0.043, x: s * 0.034, n: 2.6 },
        ],
        { color, ...f, seg: 16, round: [0.4, 0.5] },
      )
      for (let i = 0; i < 4; i++) {
        const z = -0.033 + i * 0.0225,
          r = 0.0128 - Math.abs(i - 1.3) * 0.0009
        sweep(
          c,
          [
            [s * 0.036, 0.004, z],
            [s * 0.033, -0.027, z],
            [s * 0.004, -0.043, z],
            [-s * 0.027, -0.026, z],
            [-s * 0.027, 0.0, z],
          ],
          [r * 1.12, r, r * 0.92, r * 0.85],
          o.tips ? (t) => (t > 0.45 ? o.tips! : color) : color,
          { ...f, seg: 7, sub: 3 },
        )
        if (o.claws)
          sweep(
            c,
            [
              [-s * 0.027, 0.002, z],
              [-s * 0.02, 0.018, z],
            ],
            [r * 0.6, 0.001],
            o.claws,
            { rough: 0.35, seg: 5, sub: 2 },
          )
      }
      sweep(
        c,
        [
          [s * 0.004, 0.055, -0.034],
          [-s * 0.027, 0.035, -0.05],
          [-s * 0.034, 0.006, -0.056],
          [-s * 0.014, -0.016, -0.057],
        ],
        [0.016, 0.015, 0.0135, 0.0115],
        o.tips ? (t) => (t > 0.6 ? o.tips! : color) : color,
        { ...f, seg: 8, sub: 3 },
      )
    },
    size,
  )
}
// Boot with a separate sole. The toe points to the front.
export function boot(
  c: Clay,
  floor: number,
  size: number,
  color: number,
  sole: number,
  top: Ring[],
  o: Finish & { cap?: number } = {},
) {
  const f: Finish = { rough: 0.5, ...o }
  c.at(
    0,
    floor,
    0,
    0,
    0,
    0,
    () => {
      const lie: [number, number, number] = [-Math.PI / 2, 0, 0]
      loft(
        c,
        [
          { y: -0.078, w: 0.036, d: 0.034, z: 0.042 },
          { y: -0.05, w: 0.047, d: 0.05, z: 0.054 },
          { y: 0.0, w: 0.048, d: 0.058, z: 0.062 },
          { y: 0.06, w: 0.049, d: 0.044, z: 0.05 },
          { y: 0.12, w: 0.056, d: 0.034, z: 0.043 },
          { y: 0.165, w: 0.05, d: 0.026, z: 0.037 },
          { y: 0.19, w: 0.03, d: 0.018, z: 0.031 },
        ],
        { color: (_a, y) => (o.cap && y > 0.11 ? o.cap : color), ...f, seg: 18, round: [0.4, 0.7] },
        [0, 0, 0],
        lie,
      )
      loft(
        c,
        [
          { y: -0.09, w: 0.036, d: 0.013, z: 0.013, n: 3 },
          { y: -0.05, w: 0.053, d: 0.014, z: 0.014, n: 3 },
          { y: 0.05, w: 0.05, d: 0.013, z: 0.013, n: 3 },
          { y: 0.12, w: 0.062, d: 0.014, z: 0.014, n: 3 },
          { y: 0.19, w: 0.045, d: 0.013, z: 0.014, n: 3 },
        ],
        { color: sole, rough: 0.9, seg: 18, round: [0.4, 1.2] },
        [0, 0, 0],
        lie,
      )
    },
    size,
  )
  loft(c, top, { color, ...f, seg: 18 })
}
export const band = (
  c: Clay,
  y: number,
  w: number,
  d: number,
  h: number,
  color: number,
  f: Finish = leather,
  z = 0,
  x = 0,
) =>
  loft(
    c,
    [
      { y: y - h / 2, w: w * 0.96, d: d * 0.96, z, x },
      { y: y - h * 0.36, w, d, z, x },
      { y: y + h * 0.36, w, d, z, x },
      { y: y + h / 2, w: w * 0.96, d: d * 0.96, z, x },
    ],
    { color, ...f, seg: 24, sub: 1 },
  )
export function buckle(c: Clay, x: number, y: number, z: number, w: number, h: number, color = 0xc9a14a) {
  c.box(color, x, y, z, w, h, 0.014, { ...brass, bevel: 0.006 }).box(
    0x2a211b,
    x,
    y,
    z - 0.004,
    w * 0.55,
    h * 0.5,
    0.012,
    { rough: 0.6, bevel: 0.003 },
  )
}
export const pouch = (
  c: Clay,
  x: number,
  y: number,
  z: number,
  yaw: number,
  w: number,
  h: number,
  color: number,
) =>
  c.at(x, y, z, 0, yaw, 0, () => {
    c.box(color, 0, 0, 0, w, h, 0.045, { ...leather, bevel: 0.012 })
      .box(shade(color, 0.8), 0, h * 0.2, -0.006, w * 1.06, h * 0.55, 0.045, { ...leather, bevel: 0.012 })
      .ball(0xc9a14a, 0, -h * 0.02, -0.031, 0.012, 0.012, 0.008, brass)
  })
// ---- Lab costumes ----
export type Costume = {
  fabric: number // the colour that dyes replace
  sealed: boolean // has its own helmet, so headgear stays in the locker
  skirt?: boolean
  visor: { at: P3; r: P3; span: number } // glass that can crack: an oval, and the width of the damage
  lamp: P3 // suit light on the chest
  draw: (part: Part, c: Clay, side: number) => void
}
const black = 0x1b1e20,
  caution = 0xf0a544,
  soot = 0x2a2e31,
  glass = 0x10212c
const folds =
  (k = 1, f = 58) =>
  (a: number, y: number) =>
    (Math.sin(y * f + Math.sin(a * 2 + y * 9) * 1.9) * 0.0024 + Math.sin(a * 5 + y * 23) * 0.0014) * k
// Ribbed rubber hose.
function hose(c: Clay, points: P3[], r: number, color: number) {
  const n = (points.length - 1) * 10
  sweep(
    c,
    points,
    Array.from({ length: n + 1 }, (_, i) => r * (i % 2 ? 1.16 : 0.88)),
    (t) => (Math.round(t * n) % 2 ? color : shade(color, 0.62)),
    { rough: 0.55, seg: 9, sub: 10 },
  )
}
// Trouser leg or sleeve along the joint, from y 0 down.
const sleeve = (
  c: Clay,
  color: number,
  len: number,
  top: number,
  mid: number,
  end: number,
  k = 1,
  flat = 1.06,
) =>
  loft(
    c,
    [
      { y: -len, w: end, d: end * flat },
      { y: -len * 0.72, w: (mid + end) / 2, d: ((mid + end) / 2) * flat },
      { y: -len * 0.4, w: mid, d: mid * flat },
      { y: 0, w: top, d: top * flat },
    ],
    { color, ...cloth, seg: 22, sub: 7, round: [0.85, 0.75], bump: folds(k) },
  )
const webbing = (c: Clay, y: number, w: number, d: number, color: number, z = 0, h = 0.024) =>
  band(c, y, w, d, h, color, { rough: 0.85 }, z)
function screws(c: Clay, n: number, rx: number, y: number, rz: number, size: number, z = 0, from = 0) {
  for (let i = 0; i < n; i++) {
    const a = from + (i / n) * 6.2832
    c.ball(0x8d6a2c, Math.sin(a) * rx, y, z - Math.cos(a) * rz, size, size * 0.7, size, brass)
  }
}

// ---- Soldier ---- Olive fatigues, plate carrier, closed helmet.
const A = { olive: 0x59633b, plate: 0x30352c, web: 0x454a3a }
const torso: Ring[] = [
  { y: -0.03, w: 0.15, d: 0.106 },
  { y: 0.06, w: 0.153, d: 0.109 },
  { y: 0.18, w: 0.17, d: 0.118, n: 2.2 },
  { y: 0.31, w: 0.19, d: 0.124, n: 2.3 },
  { y: 0.405, w: 0.182, d: 0.112, n: 2.2 },
  { y: 0.45, w: 0.11, d: 0.088 },
  { y: 0.485, w: 0.076, d: 0.078 },
]
const plates: Ring[] = [
  { y: 0.055, w: 0.15, d: 0.142, n: 3 },
  { y: 0.085, w: 0.171, d: 0.153, n: 3.1 },
  { y: 0.24, w: 0.184, d: 0.163, n: 3.1 },
  { y: 0.35, w: 0.172, d: 0.159, n: 3 },
  { y: 0.395, w: 0.136, d: 0.143, n: 2.8 },
]
function soldier(part: Part, c: Clay, s: number) {
  if (part === 'hips') {
    loft(
      c,
      [
        { y: -0.095, w: 0.13, d: 0.1 },
        { y: -0.02, w: 0.158, d: 0.118 },
        { y: 0.06, w: 0.154, d: 0.112 },
        { y: 0.12, w: 0.148, d: 0.104 },
      ],
      { color: A.olive, ...cloth, seg: 26, sub: 5, round: [0.6, 0.2], bump: folds() },
    )
    band(c, 0.062, 0.166, 0.124, 0.05, black, leather)
    buckle(c, 0, 0.062, -0.127, 0.054, 0.036, 0x6f7468)
    for (const k of [-1, 1]) {
      pouch(c, k * 0.118, 0.045, -0.1, k * -0.72, 0.062, 0.086, A.web)
      pouch(c, k * 0.172, 0.04, 0.0, k * -1.57, 0.07, 0.096, A.plate)
      pouch(c, k * 0.1, 0.045, 0.112, k * 2.5, 0.074, 0.09, A.web)
    }
    c.tube(0x3f4535, 0.158, -0.05, 0.074, 0.05, 0.075, 0.05, { ...leather, sides: 12 })
  } else if (part === 'chest') {
    loft(c, torso, { color: A.olive, ...cloth, seg: 28, sub: 5, bump: folds() })
    // Plate carrier with rows of webbing.
    loft(c, plates, { color: A.plate, rough: 0.82, seg: 40, sub: 4, round: [0.12, 0.16] })
    for (let i = 0; i < 5; i++)
      for (const back of [0, Math.PI])
        strap(
          c,
          plates,
          [
            [back - 0.72, 0.125 + i * 0.05],
            [back, 0.125 + i * 0.05],
            [back + 0.72, 0.125 + i * 0.05],
          ],
          0.019,
          A.web,
          { rough: 0.9, off: 0.001, thick: 0.005 },
        )
    for (const k of [-1, 1]) {
      webbing(c, 0.13, 0.187, 0.13, black, 0.0, 0.03)
      sweep(
        c,
        [
          [k * 0.108, 0.37, -0.146],
          [k * 0.118, 0.438, -0.09],
          [k * 0.116, 0.462, 0.0],
          [k * 0.112, 0.43, 0.09],
          [k * 0.104, 0.36, 0.148],
        ],
        [0.026, 0.03, 0.033, 0.03, 0.026],
        A.plate,
        { rough: 0.85, flat: 0.45, up: [1, 0, 0], seg: 10 },
      )
      c.box(0x6f7468, k * 0.109, 0.385, -0.152, 0.05, 0.02, 0.014, { ...steel, bevel: 0.004 })
    }
    // Three magazines in front, each with its own flap.
    for (let i = -1; i < 2; i++)
      c.at(i * 0.083, 0.148, -0.178, 0.03, i * -0.14, 0, () =>
        c
          .box(A.web, 0, 0, 0, 0.074, 0.118, 0.046, { rough: 0.85, bevel: 0.011 })
          .box(black, 0, 0.065, 0, 0.052, 0.032, 0.03, { rough: 0.5, bevel: 0.005 })
          .box(shade(A.web, 0.7), 0, 0.03, -0.024, 0.026, 0.082, 0.008, { rough: 0.9, bevel: 0.003 }),
      )
    // Name tape, squad patch in the uniform colour, radio and its wire.
    c.box(A.olive, 0.052, 0.335, -0.163, 0.092, 0.046, 0.012, { ...cloth, bevel: 0.004 })
    c.box(shade(A.olive, 1.7), 0.052, 0.335, -0.17, 0.07, 0.009, 0.004, cloth)
    c.at(-0.098, 0.3, -0.172, 0.04, 0.16, 0, () =>
      c
        .box(black, 0, 0, 0, 0.054, 0.1, 0.04, { rough: 0.55, bevel: 0.008 })
        .box(soot, 0, 0.02, -0.022, 0.034, 0.03, 0.006, { rough: 0.3 })
        .limb(black, [-0.014, 0.045, 0.006], [-0.022, 0.2, 0.01], 0.006, 0.004, { rough: 0.5 })
        .tube(0x8f978c, 0.014, 0.055, 0, 0.014, 0.016, 0.014, steel),
    )
    sweep(
      c,
      [
        [-0.085, 0.345, -0.178],
        [-0.03, 0.385, -0.168],
        [0.02, 0.43, -0.12],
        [0.05, 0.475, -0.07],
      ],
      [0.005, 0.005, 0.005],
      black,
      { rough: 0.5, seg: 6 },
    )
    // Assault pack with a rolled mat.
    c.box(A.olive, 0, 0.215, 0.214, 0.27, 0.29, 0.13, { ...cloth, bevel: 0.03 })
    c.box(shade(A.olive, 0.78), 0, 0.15, 0.288, 0.2, 0.13, 0.06, { ...cloth, bevel: 0.022 })
    for (const k of [-1, 1]) {
      c.box(black, k * 0.075, 0.215, 0.281, 0.022, 0.28, 0.012, { rough: 0.8, bevel: 0.004 })
      c.box(0x6f7468, k * 0.075, 0.24, 0.29, 0.032, 0.022, 0.012, { ...steel, bevel: 0.003 })
      c.ball(shade(A.olive, 0.62), k * 0.135, 0.392, 0.212, 0.03, 0.082, 0.082, cloth)
    }
    c.tube(shade(A.olive, 0.7), 0, 0.392, 0.212, 0.088, 0.27, 0.088, { ...cloth, rot: [0, 0, Math.PI / 2] })
    for (const x of [-0.07, 0.07])
      c.tube(black, x, 0.392, 0.212, 0.095, 0.02, 0.095, { rough: 0.8, rot: [0, 0, Math.PI / 2] })
    loft(
      c,
      [
        { y: 0.43, w: 0.105, d: 0.1 },
        { y: 0.47, w: 0.094, d: 0.096 },
        { y: 0.515, w: 0.088, d: 0.092 },
      ],
      { color: black, ...cloth, seg: 24, sub: 5, bump: folds(1.3, 90), round: [0, 0.2] },
    )
  } else if (part === 'head') {
    // Neck gaiter and respirator under a cut-away helmet.
    loft(
      c,
      [
        { y: -0.01, w: 0.083, d: 0.088, z: 0.004 },
        { y: 0.05, w: 0.092, d: 0.104, z: 0 },
        { y: 0.13, w: 0.099, d: 0.112, z: 0 },
        { y: 0.21, w: 0.098, d: 0.113, z: 0 },
        { y: 0.25, w: 0.07, d: 0.08, z: 0 },
      ],
      { color: black, ...cloth, seg: 26, round: [0.2, 0.5], bump: folds(0.7, 70) },
    )
    loft(
      c,
      [
        { y: 0.035, w: 0.046, d: 0.04, z: -0.083 },
        { y: 0.065, w: 0.06, d: 0.05, z: -0.085 },
        { y: 0.1, w: 0.058, d: 0.046, z: -0.08 },
        { y: 0.125, w: 0.036, d: 0.034, z: -0.08 },
      ],
      { color: soot, rough: 0.55, seg: 22, round: [0.5, 0.5] },
    )
    for (const k of [-1, 1]) {
      c.at(k * 0.052, 0.066, -0.118, 0, -k * 0.62, 0, () => {
        c.tube(black, 0, 0, 0, 0.056, 0.036, 0.056, { rough: 0.5, rot: [Math.PI / 2, 0, 0] })
        c.tube(0x565d52, 0, 0, -0.02, 0.046, 0.012, 0.046, { rough: 0.6, rot: [Math.PI / 2, 0, 0] })
      })
      c.box(black, k * 0.104, 0.1, -0.02, 0.012, 0.022, 0.13, { rough: 0.8, bevel: 0.004 })
    }
    c.tube(soot, 0, 0.062, -0.136, 0.034, 0.02, 0.034, { rough: 0.5, rot: [Math.PI / 2, 0, 0] })
    // Ballistic visor.
    loft(
      c,
      [
        { y: 0.117, w: 0.108, d: 0.131, z: -0.003 },
        { y: 0.15, w: 0.114, d: 0.139, z: -0.003 },
        { y: 0.196, w: 0.116, d: 0.139, z: -0.003 },
      ],
      { color: glass, rough: 0.1, metal: 0.55, seg: 30, open: [-1.28, 1.28], thick: 0.01 },
    )
    loft(
      c,
      [
        { y: 0.106, w: 0.11, d: 0.134, z: -0.003 },
        { y: 0.121, w: 0.112, d: 0.137, z: -0.003 },
      ],
      { color: soot, rough: 0.5, seg: 30, open: [-1.32, 1.32], thick: 0.014 },
    )
    c.ball(0x8fb6c4, -0.052, 0.181, -0.128, 0.056, 0.007, 0.01, { rot: [0, 0.42, -0.06], glow: 0.14 })
    // Helmet: low at the back, high above the ears.
    loft(
      c,
      [
        { y: 0.19, w: 0.131, d: 0.147, z: 0.004, n: 2.1 },
        { y: 0.235, w: 0.134, d: 0.149, z: 0.006, n: 2.1 },
        { y: 0.285, w: 0.116, d: 0.129, z: 0.008 },
        { y: 0.322, w: 0.07, d: 0.08, z: 0.01 },
        { y: 0.334, w: 0.004, d: 0.004, z: 0.01 },
      ],
      { color: A.olive, rough: 0.8, seg: 34, sub: 4 },
    )
    band(c, 0.196, 0.137, 0.154, 0.016, shade(A.olive, 0.6), { rough: 0.8 }, 0.004)
    loft(
      c,
      [
        { y: 0.1, w: 0.118, d: 0.133, z: 0.008 },
        { y: 0.15, w: 0.128, d: 0.144, z: 0.006 },
        { y: 0.2, w: 0.131, d: 0.147, z: 0.004 },
      ],
      { color: A.olive, rough: 0.8, seg: 26, open: [1.75, 4.533], thick: 0.02 },
    )
    for (const k of [-1, 1]) {
      c.box(black, k * 0.137, 0.224, 0.004, 0.012, 0.022, 0.15, { rough: 0.5, bevel: 0.004 })
      c.ball(black, k * 0.122, 0.13, 0.012, 0.05, 0.088, 0.076, { rough: 0.6 })
      c.ball(A.plate, k * 0.138, 0.13, 0.012, 0.028, 0.062, 0.054, { rough: 0.7 })
      c.limb(black, [k * 0.113, 0.15, -0.06], [k * 0.07, 0.035, -0.058], 0.007, 0.007, { rough: 0.8 })
    }
    c.box(black, 0, 0.243, -0.146, 0.046, 0.044, 0.02, { rough: 0.5, bevel: 0.006, rot: [-0.18, 0, 0] })
    c.box(0x6f7468, 0, 0.243, -0.158, 0.026, 0.03, 0.014, { ...steel, rot: [-0.18, 0, 0], bevel: 0.004 })
    c.box(A.web, 0, 0.235, 0.156, 0.07, 0.036, 0.016, { rough: 0.85, bevel: 0.006 })
    c.box(0xff4b30, 0.0, 0.3, 0.096, 0.02, 0.012, 0.022, { glow: 1.1, rot: [-0.7, 0, 0] })
  } else if (part === 'armUp') {
    sleeve(c, A.olive, 0.28, 0.077, 0.069, 0.058)
    // Shoulder guard, then a slanted pocket with a patch.
    c.at(s * 0.014, 0.022, 0, 0, 0, -s * 0.3, () =>
      loft(
        c,
        [
          { y: -0.075, w: 0.076, d: 0.083 },
          { y: -0.02, w: 0.08, d: 0.088 },
          { y: 0.035, w: 0.06, d: 0.07 },
        ],
        { color: A.plate, rough: 0.75, seg: 24, round: [0.1, 0.45] },
      ),
    )
    c.at(s * 0.073, -0.135, 0, 0, 0, s * 0.03, () => {
      c.box(shade(A.olive, 0.82), 0, 0, 0, 0.018, 0.075, 0.07, { ...cloth, bevel: 0.006 })
      c.box(black, s * 0.01, 0.008, 0, 0.006, 0.036, 0.036, { rough: 0.7, bevel: 0.003 })
      c.box(caution, s * 0.014, 0.008, 0, 0.003, 0.008, 0.026)
    })
    webbing(c, -0.212, 0.068, 0.073, black)
  } else if (part === 'armLow') {
    sleeve(c, A.olive, 0.19, 0.066, 0.062, 0.05)
    c.at(0, -0.012, 0.05, 0, 0, 0, () =>
      loft(
        c,
        [
          { y: -0.05, w: 0.036, d: 0.016 },
          { y: 0, w: 0.049, d: 0.028 },
          { y: 0.05, w: 0.036, d: 0.016 },
        ],
        { color: black, rough: 0.6, round: [0.8, 0.8] },
      ),
    )
    webbing(c, -0.03, 0.073, 0.078, soot, 0, 0.018)
    band(c, -0.172, 0.055, 0.057, 0.04, black, { rough: 0.7 })
    if (s < 0) {
      c.box(soot, s * 0.058, -0.15, 0, 0.02, 0.05, 0.05, { rough: 0.4, bevel: 0.006 })
      c.box(0x86f0a8, s * 0.07, -0.15, 0, 0.004, 0.032, 0.034, { glow: 0.8 })
    }
    fist(c, s, 1, -0.248, black, { rough: 0.7, tips: 0x3a3f36 })
  } else if (part === 'legUp') {
    sleeve(c, A.olive, 0.42, 0.099, 0.09, 0.073)
    c.at(s * 0.09, -0.245, 0.004, 0, 0, s * 0.05, () => {
      if (s < 0) {
        c.box(shade(A.olive, 0.85), 0, 0, 0, 0.034, 0.13, 0.12, { ...cloth, bevel: 0.012 })
        c.box(shade(A.olive, 0.7), s * 0.005, 0.048, 0, 0.034, 0.04, 0.126, { ...cloth, bevel: 0.01 })
      } else {
        c.box(black, 0.006, 0, 0, 0.04, 0.17, 0.08, { rough: 0.6, bevel: 0.014 })
        c.box(soot, 0.008, 0.1, 0.014, 0.032, 0.056, 0.05, { rough: 0.5, bevel: 0.01 })
        c.box(0x6f7468, 0.028, 0.04, -0.004, 0.006, 0.02, 0.06, { ...steel, bevel: 0.002 })
      }
    })
    if (s > 0)
      for (const y of [-0.19, -0.3])
        webbing(c, y, 0.098 + (y + 0.19) * 0.07, 0.104 + (y + 0.19) * 0.07, black)
  } else if (part === 'legLow') {
    loft(
      c,
      [
        { y: -0.29, w: 0.066, d: 0.072 },
        { y: -0.255, w: 0.085, d: 0.094, z: 0.004 },
        { y: -0.13, w: 0.08, d: 0.088, z: 0.008 },
        { y: 0, w: 0.074, d: 0.078 },
      ],
      { color: A.olive, ...cloth, seg: 22, sub: 6, round: [0.3, 0.9], bump: folds(1.2) },
    )
    boot(c, -0.42, 1.06, black, 0x0f1011, [
      { y: -0.375, w: 0.05, d: 0.062, z: 0.002 },
      { y: -0.32, w: 0.053, d: 0.061, z: 0.004 },
      { y: -0.255, w: 0.062, d: 0.069, z: 0.006 },
    ])
    for (let i = 0; i < 4; i++)
      c.box(0x54594f, 0, -0.285 - i * 0.024, -0.06 - i * 0.005, 0.05, 0.007, 0.01, {
        rough: 0.7,
        bevel: 0.002,
      })
    // Hard knee pad.
    c.at(0, -0.008, -0.062, 0.05, 0, 0, () => {
      loft(
        c,
        [
          { y: -0.082, w: 0.046, d: 0.02 },
          { y: -0.02, w: 0.07, d: 0.036 },
          { y: 0.05, w: 0.064, d: 0.03 },
          { y: 0.08, w: 0.042, d: 0.016 },
        ],
        { color: black, rough: 0.6, seg: 24, round: [0.9, 0.9] },
      )
      c.box(soot, 0, -0.004, -0.036, 0.062, 0.07, 0.014, { rough: 0.45, bevel: 0.012 })
    })
    for (const y of [-0.055, 0.035]) webbing(c, y, 0.087, 0.092, black, 0.002, 0.017)
  }
}

// ---- Hazmat ---- Baggy orange suit, bubble visor and two fat oxygen tanks.
const Z = { suit: 0xe0601a, tape: 0xb9c0bd, tank: 0xbccb2c, rubber: 0x22282c }
function hazmat(part: Part, c: Clay, s: number) {
  const baggy = folds(2.3, 40)
  if (part === 'hips') {
    loft(
      c,
      [
        { y: -0.12, w: 0.155, d: 0.125 },
        { y: -0.04, w: 0.196, d: 0.157 },
        { y: 0.05, w: 0.196, d: 0.155 },
        { y: 0.13, w: 0.176, d: 0.136 },
      ],
      { color: Z.suit, rough: 0.66, seg: 30, sub: 6, round: [0.6, 0.2], bump: baggy },
    )
    band(c, 0.078, 0.191, 0.15, 0.044, Z.rubber)
    buckle(c, 0, 0.078, -0.155, 0.07, 0.05, 0x8b9491)
    for (const k of [-1, 1]) pouch(c, k * 0.13, 0.05, -0.122, k * -0.75, 0.075, 0.09, Z.rubber)
  } else if (part === 'chest') {
    loft(
      c,
      [
        { y: -0.04, w: 0.178, d: 0.138 },
        { y: 0.03, w: 0.2, d: 0.158 },
        { y: 0.15, w: 0.205, d: 0.16 },
        { y: 0.3, w: 0.222, d: 0.156 },
        { y: 0.41, w: 0.206, d: 0.137 },
        { y: 0.46, w: 0.15, d: 0.115 },
        { y: 0.49, w: 0.118, d: 0.108 },
      ],
      { color: Z.suit, rough: 0.66, seg: 36, sub: 6, bump: baggy },
    )
    // Taped zip flap and the big warning mark.
    c.box(shade(Z.suit, 0.72), 0, 0.2, -0.158, 0.036, 0.38, 0.022, { rough: 0.7, bevel: 0.008 })
    c.box(0x8b9491, 0, 0.385, -0.166, 0.016, 0.03, 0.012, steel)
    c.at(0.105, 0.325, -0.15, -0.04, -0.3, 0, () => {
      c.box(0xe9d53c, 0, 0, 0, 0.084, 0.084, 0.008, { rough: 0.7, bevel: 0.003 })
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * 6.2832
        c.at(Math.sin(a) * 0.019, Math.cos(a) * 0.019, -0.006, 0, 0, -a, () =>
          c.cone(black, 0, 0.002, 0, 0.032, 0.026, 0.004, { sides: 3, rot: [0, 0, Math.PI] }),
        )
      }
      c.ball(black, 0, 0, -0.006, 0.012, 0.012, 0.005)
    })
    // Harness.
    for (const k of [-1, 1]) {
      sweep(
        c,
        [
          [k * 0.13, -0.01, -0.142],
          [k * 0.126, 0.2, -0.16],
          [k * 0.13, 0.37, -0.15],
          [k * 0.132, 0.455, -0.05],
          [k * 0.126, 0.44, 0.09],
          [k * 0.11, 0.38, 0.16],
        ],
        [0.022, 0.024, 0.024, 0.025, 0.024, 0.022],
        Z.rubber,
        { rough: 0.6, flat: 0.42, up: [1, 0, 0], seg: 10 },
      )
      c.box(0x8b9491, k * 0.127, 0.16, -0.17, 0.056, 0.03, 0.016, { ...steel, bevel: 0.005 })
    }
    c.box(Z.rubber, 0, 0.16, -0.172, 0.22, 0.028, 0.012, { rough: 0.6, bevel: 0.004 })
    c.at(-0.07, 0.255, -0.182, 0, 0.1, 0, () => {
      c.box(soot, 0, 0, 0, 0.096, 0.084, 0.046, { rough: 0.5, bevel: 0.012 })
      c.tube(0xe6e3d4, 0, 0.004, -0.024, 0.056, 0.012, 0.056, { rough: 0.4, rot: [Math.PI / 2, 0, 0] })
      c.box(0xd6402c, 0.006, 0.012, -0.032, 0.005, 0.026, 0.003, { rot: [0, 0, -0.5] })
    })
    // Two tanks in a steel frame.
    c.box(Z.rubber, 0, 0.23, 0.175, 0.3, 0.36, 0.07, { rough: 0.6, bevel: 0.02 })
    for (const k of [-1, 1]) {
      const x = k * 0.098,
        z = 0.285
      c.limb(Z.tank, [x, 0.075, z], [x, 0.395, z], 0.09, 0.09, { rough: 0.38, metal: 0.25, sides: 22 })
      for (const y of [0.12, 0.34]) c.tube(Z.rubber, x, y, z, 0.19, 0.034, 0.19, { rough: 0.6, sides: 22 })
      c.tube(0xe9e4cf, x, 0.235, z, 0.184, 0.05, 0.184, { rough: 0.5, sides: 22 })
      c.tube(0x8b9491, x, 0.5, z, 0.046, 0.05, 0.046, steel)
      c.ring(0xd6402c, x, 0.525, z, 0.026, 0.008, { rot: [Math.PI / 2, 0, 0], rough: 0.5 })
      hose(
        c,
        [
          [x, 0.49, z - 0.02],
          [k * 0.19, 0.53, 0.2],
          [k * 0.225, 0.5, 0.06],
          [k * 0.19, 0.44, -0.1],
          [k * 0.1, 0.45, -0.165],
        ],
        0.021,
        0x394147,
      )
    }
    c.box(0x8b9491, 0, 0.47, 0.285, 0.13, 0.026, 0.03, { ...steel, bevel: 0.006 })
    band(c, 0.482, 0.132, 0.124, 0.04, Z.rubber)
  } else if (part === 'head') {
    // Soft hood with a wide bubble in front.
    loft(
      c,
      [
        { y: -0.01, w: 0.118, d: 0.112, z: 0.006 },
        { y: 0.05, w: 0.158, d: 0.156, z: 0.008 },
        { y: 0.15, w: 0.178, d: 0.182, z: 0.01 },
        { y: 0.25, w: 0.166, d: 0.172, z: 0.014 },
        { y: 0.32, w: 0.112, d: 0.12, z: 0.018 },
        { y: 0.348, w: 0.005, d: 0.005, z: 0.02 },
      ],
      { color: Z.suit, rough: 0.66, seg: 36, sub: 5, bump: (a, y) => baggy(a, y) * 0.8 },
    )
    const lie: P3 = [Math.PI / 2, 0, 0]
    c.ball(Z.rubber, 0, 0.16, -0.083, 0.325, 0.272, 0.2, { rough: 0.5 })
    c.ball(0x0b1216, 0, 0.162, -0.105, 0.284, 0.23, 0.2, { rough: 0.07, metal: 0.6 })
    c.ball(0x7fa6a8, -0.05, 0.222, -0.184, 0.096, 0.013, 0.012, { rot: [0.3, 0.3, -0.16], glow: 0.12 })
    c.ball(0x7fa6a8, 0.07, 0.108, -0.184, 0.03, 0.007, 0.01, { rot: [-0.3, -0.35, -0.2], glow: 0.08 })
    c.tube(0x8b9491, 0, 0.032, -0.15, 0.084, 0.05, 0.084, { ...steel, rot: lie })
    c.tube(Z.rubber, 0, 0.032, -0.178, 0.066, 0.02, 0.066, { rough: 0.5, rot: lie })
    for (const k of [-1, 1]) {
      c.tube(Z.rubber, k * 0.102, 0.04, -0.128, 0.056, 0.05, 0.056, {
        rough: 0.5,
        rot: [Math.PI / 2, 0, k * 0.6],
      })
      // Work lamps on the hood.
      c.at(k * 0.132, 0.285, -0.07, -0.05, -k * 0.16, 0, () => {
        c.tube(soot, 0, 0, 0, 0.05, 0.07, 0.05, { rough: 0.5, rot: lie })
        c.tube(0xfff0c4, 0, 0, -0.035, 0.038, 0.006, 0.038, { glow: 1.1, rot: lie })
      })
    }
    sweep(
      c,
      [
        [0, 0.315, -0.07],
        [0, 0.36, 0.02],
        [0, 0.3, 0.14],
        [0, 0.18, 0.195],
        [0, 0.06, 0.172],
      ],
      [0.011, 0.013, 0.013, 0.012, 0.01],
      shade(Z.suit, 0.7),
      { rough: 0.7, flat: 0.7 },
    )
  } else if (part === 'armUp') {
    sleeve(c, Z.suit, 0.28, 0.096, 0.09, 0.078, 2.2)
    band(c, -0.13, 0.103, 0.109, 0.032, Z.tape, { rough: 0.5 })
  } else if (part === 'armLow') {
    sleeve(c, Z.suit, 0.165, 0.083, 0.086, 0.07, 2)
    // Gauntlet taped over the sleeve.
    loft(
      c,
      [
        { y: -0.215, w: 0.046, d: 0.05 },
        { y: -0.18, w: 0.06, d: 0.064 },
        { y: -0.11, w: 0.079, d: 0.083 },
        { y: -0.1, w: 0.082, d: 0.086 },
      ],
      { color: Z.rubber, rough: 0.5, seg: 22, sub: 5, bump: (_a, y) => Math.sin(y * 190) * 0.0022 },
    )
    band(c, -0.108, 0.097, 0.102, 0.026, Z.tape, { rough: 0.5 })
    fist(c, s, 1.12, -0.25, Z.rubber, { rough: 0.5 })
  } else if (part === 'legUp') {
    sleeve(c, Z.suit, 0.42, 0.108, 0.108, 0.092, 2.3)
    band(c, -0.3, 0.114, 0.12, 0.03, Z.tape, { rough: 0.5 })
  } else if (part === 'legLow') {
    loft(
      c,
      [
        { y: -0.27, w: 0.085, d: 0.092 },
        { y: -0.2, w: 0.105, d: 0.114, z: 0.004 },
        { y: -0.1, w: 0.1, d: 0.108, z: 0.006 },
        { y: 0, w: 0.094, d: 0.1 },
      ],
      { color: Z.suit, rough: 0.66, seg: 24, sub: 7, round: [0.2, 0.9], bump: baggy },
    )
    boot(c, -0.42, 1.24, Z.rubber, 0xa9b52c, [
      { y: -0.37, w: 0.06, d: 0.074, z: 0 },
      { y: -0.3, w: 0.067, d: 0.077, z: 0.004 },
      { y: -0.215, w: 0.085, d: 0.092, z: 0.006 },
      { y: -0.2, w: 0.089, d: 0.096, z: 0.006 },
    ])
    band(c, -0.21, 0.112, 0.122, 0.026, Z.tape, { rough: 0.5 }, 0.006)
    c.ball(shade(Z.suit, 0.55), 0, -0.02, -0.078, 0.14, 0.17, 0.07, { rough: 0.6 })
  }
}

// ---- Deep diver ---- Waxed canvas, lead weights and a copper helmet.
const V = { canvas: 0x8c7448, copper: 0xb4682f, dark: 0x6d3d1e, lead: 0x5a6064, hide: 0x3c2a1d }
const copper: Finish = { metal: 0.88, rough: 0.34 }
function diver(part: Part, c: Clay, s: number) {
  const creased = folds(1.9, 44)
  if (part === 'hips') {
    loft(
      c,
      [
        { y: -0.11, w: 0.142, d: 0.116 },
        { y: -0.03, w: 0.18, d: 0.142 },
        { y: 0.06, w: 0.178, d: 0.138 },
        { y: 0.13, w: 0.165, d: 0.126 },
      ],
      { color: V.canvas, ...cloth, seg: 28, sub: 6, round: [0.6, 0.2], bump: creased },
    )
    band(c, 0.055, 0.186, 0.146, 0.054, V.hide)
    buckle(c, 0, 0.055, -0.15, 0.066, 0.056)
    // Lead blocks.
    for (const a of [0.62, 1.12, 1.62, 2.12, 2.62])
      for (const k of [-1, 1])
        c.at(Math.sin(a) * k * 0.197, 0.05, -Math.cos(a) * 0.158, 0, -a * k, 0, () =>
          c
            .box(V.lead, 0, 0, 0, 0.066, 0.084, 0.04, { metal: 0.5, rough: 0.6, bevel: 0.01 })
            .ball(0x8d6a2c, 0, 0.022, -0.02, 0.012, 0.012, 0.008, brass),
        )
  } else if (part === 'chest') {
    loft(
      c,
      [
        { y: -0.03, w: 0.165, d: 0.126 },
        { y: 0.05, w: 0.181, d: 0.14 },
        { y: 0.18, w: 0.19, d: 0.144 },
        { y: 0.3, w: 0.208, d: 0.145 },
        { y: 0.4, w: 0.196, d: 0.13 },
        { y: 0.46, w: 0.13, d: 0.11 },
      ],
      { color: V.canvas, ...cloth, seg: 32, sub: 6, bump: creased },
    )
    // Corselet: a riveted copper yoke over the shoulders.
    const yoke: Ring[] = [
      { y: 0.3, w: 0.218, d: 0.186, n: 2.5 },
      { y: 0.345, w: 0.226, d: 0.186, n: 2.4 },
      { y: 0.41, w: 0.204, d: 0.17, n: 2.2 },
      { y: 0.452, w: 0.165, d: 0.157 },
      { y: 0.48, w: 0.152, d: 0.152 },
    ]
    loft(c, yoke, { color: V.copper, ...copper, seg: 40, sub: 4, round: [0.06, 0] })
    strap(
      c,
      yoke,
      Array.from({ length: 9 }, (_, i) => [(i / 8) * 6.2832, 0.322] as [number, number]),
      0.03,
      V.dark,
      { ...copper, off: 0.002 },
    )
    for (let i = 0; i < 14; i++) {
      const p = on(yoke, (i / 14) * 6.2832 + 0.22, 0.322, 0.009)
      c.ball(0xd9a24a, ...p, 0.02, 0.02, 0.02, brass)
    }
    band(c, 0.474, 0.162, 0.162, 0.03, V.dark, copper)
    screws(c, 12, 0.163, 0.474, 0.163, 0.02)
    // Chest weight on rope, and the air gauge.
    for (const k of [-1, 1])
      sweep(
        c,
        [
          [k * 0.12, 0.34, -0.182],
          [k * 0.09, 0.27, -0.18],
          [k * 0.066, 0.23, -0.178],
        ],
        [0.008, 0.008],
        0xb9a27a,
        { ...cloth, seg: 6 },
      )
    loft(
      c,
      [
        { y: 0.085, w: 0.05, d: 0.022, z: -0.166 },
        { y: 0.13, w: 0.082, d: 0.03, z: -0.168 },
        { y: 0.215, w: 0.086, d: 0.03, z: -0.168 },
        { y: 0.245, w: 0.07, d: 0.022, z: -0.166 },
      ],
      { color: V.lead, metal: 0.55, rough: 0.5, seg: 24, round: [0.6, 0.5] },
    )
    c.tube(0xd9a24a, 0, 0.17, -0.202, 0.07, 0.016, 0.07, { ...brass, rot: [Math.PI / 2, 0, 0], sides: 20 })
    c.tube(0xe9e0c6, 0, 0.17, -0.211, 0.054, 0.006, 0.054, {
      rough: 0.4,
      rot: [Math.PI / 2, 0, 0],
      sides: 20,
    })
    c.box(0xa12f22, 0.006, 0.178, -0.216, 0.005, 0.028, 0.003, { rot: [0, 0, -0.6] })
    // Air bottles and two thick hoses to the helmet.
    c.box(V.hide, 0, 0.18, 0.165, 0.27, 0.27, 0.06, { ...leather, bevel: 0.018 })
    for (const k of [-1, 1]) {
      const x = k * 0.082
      c.limb(V.dark, [x, 0.07, 0.25], [x, 0.3, 0.25], 0.073, 0.073, { ...copper, sides: 18 })
      for (const y of [0.1, 0.27]) c.tube(0xd9a24a, x, y, 0.25, 0.155, 0.02, 0.155, { ...brass, sides: 18 })
      c.tube(0xd9a24a, x, 0.385, 0.25, 0.036, 0.04, 0.036, brass)
      hose(
        c,
        [
          [x, 0.395, 0.25],
          [k * 0.12, 0.47, 0.26],
          [k * 0.13, 0.56, 0.22],
          [k * 0.1, 0.6, 0.168],
        ],
        0.021,
        0x2f2c29,
      )
    }
  } else if (part === 'head') {
    const port = (x: number, y: number, z: number, yaw: number, pitch: number, r: number, bars: boolean) =>
      c.at(x, y, z, pitch, yaw, 0, () => {
        const lie: P3 = [Math.PI / 2, 0, 0]
        c.tube(V.dark, 0, 0, 0.012, r * 2.3, 0.05, r * 2.3, { ...copper, rot: lie, sides: 26 })
        c.ring(0xd9a24a, 0, 0, -0.016, r, 0.012, brass)
        c.ball(0x0d1d1f, 0, 0, -0.008, r * 1.9, r * 1.9, 0.034, { rough: 0.07, metal: 0.55 })
        c.ball(0x9fd0c0, -r * 0.35, r * 0.45, -0.024, r * 0.55, 0.007, 0.006, {
          rot: [0, 0, 0.5],
          glow: 0.16,
        })
        if (bars) {
          for (const k of [-1, 1])
            c.limb(
              0xd9a24a,
              [k * r * 0.33, -r * 0.95, -0.026],
              [k * r * 0.33, r * 0.95, -0.026],
              0.005,
              0.005,
              brass,
            )
          c.limb(0xd9a24a, [-r, 0, -0.03], [r, 0, -0.03], 0.005, 0.005, brass)
        }
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * 6.2832 + 0.4
          c.ball(0xd9a24a, Math.sin(a) * r * 1.14, Math.cos(a) * r * 1.14, -0.014, 0.013, 0.013, 0.011, brass)
        }
      })
    loft(
      c,
      [
        { y: 0.0, w: 0.15, d: 0.15 },
        { y: 0.03, w: 0.142, d: 0.142 },
        { y: 0.09, w: 0.166, d: 0.17 },
        { y: 0.17, w: 0.177, d: 0.182 },
        { y: 0.25, w: 0.157, d: 0.162 },
        { y: 0.315, w: 0.094, d: 0.098 },
        { y: 0.34, w: 0.004, d: 0.004 },
      ],
      { color: V.copper, ...copper, seg: 40, sub: 5 },
    )
    band(c, 0.01, 0.158, 0.158, 0.026, 0xd9a24a, brass)
    port(0, 0.168, -0.172, 0, 0, 0.083, false)
    for (const k of [-1, 1]) port(k * 0.162, 0.172, -0.02, -k * 1.5, 0, 0.054, true)
    port(0, 0.287, -0.096, 0, 0.98, 0.04, true)
    // Inlets at the back and the lamp bracket.
    for (const k of [-1, 1])
      c.at(k * 0.085, 0.135, 0.15, 0, -k * 0.5, 0, () =>
        c.tube(0xd9a24a, 0, 0, 0.01, 0.062, 0.05, 0.062, { ...brass, rot: [Math.PI / 2, 0, 0] }),
      )
    c.tube(0xd9a24a, 0, 0.345, 0.01, 0.07, 0.024, 0.07, brass)
    c.at(0, 0.368, -0.05, 0, 0, 0, () => {
      c.box(V.dark, 0, -0.01, 0.03, 0.03, 0.03, 0.06, { ...copper, bevel: 0.006 })
      c.tube(0xd9a24a, 0, 0, 0, 0.066, 0.07, 0.066, { ...brass, rot: [Math.PI / 2, 0, 0], sides: 18 })
      c.tube(0xffe7a8, 0, 0, -0.035, 0.052, 0.006, 0.052, { glow: 1.1, rot: [Math.PI / 2, 0, 0], sides: 18 })
    })
  } else if (part === 'armUp') {
    sleeve(c, V.canvas, 0.28, 0.088, 0.083, 0.072, 1.8)
    band(c, -0.2, 0.09, 0.096, 0.026, V.hide)
    c.box(0xc9a14a, s * 0.091, -0.2, 0, 0.01, 0.03, 0.034, { ...brass, bevel: 0.003 })
  } else if (part === 'armLow') {
    sleeve(c, V.canvas, 0.17, 0.077, 0.077, 0.062, 1.7)
    c.tube(V.copper, 0, -0.172, 0, 0.138, 0.05, 0.138, { ...copper, sides: 22 })
    for (const y of [-0.152, -0.192])
      c.ring(0xd9a24a, 0, y, 0, 0.068, 0.006, { ...brass, rot: [Math.PI / 2, 0, 0] })
    fist(c, s, 1.14, -0.25, V.hide, leather)
  } else if (part === 'legUp') {
    sleeve(c, V.canvas, 0.42, 0.105, 0.1, 0.085, 2)
    c.at(0, -0.2, -0.094, 0.04, 0, 0, () =>
      c.box(shade(V.canvas, 0.72), 0, 0, 0, 0.1, 0.12, 0.02, { ...cloth, bevel: 0.008 }),
    )
    if (s > 0)
      c.at(0.103, -0.22, 0, 0, 0, 0.05, () =>
        c
          .box(V.hide, 0, 0, 0, 0.026, 0.19, 0.05, { ...leather, bevel: 0.01 })
          .tube(0xd9a24a, 0, 0.115, 0, 0.026, 0.06, 0.032, brass),
      )
  } else if (part === 'legLow') {
    loft(
      c,
      [
        { y: -0.26, w: 0.078, d: 0.084 },
        { y: -0.19, w: 0.096, d: 0.102, z: 0.004 },
        { y: -0.09, w: 0.092, d: 0.098, z: 0.006 },
        { y: 0, w: 0.087, d: 0.092 },
      ],
      { color: V.canvas, ...cloth, seg: 24, sub: 7, round: [0.2, 0.9], bump: creased },
    )
    boot(
      c,
      -0.42,
      1.26,
      V.hide,
      V.lead,
      [
        { y: -0.37, w: 0.061, d: 0.075, z: 0 },
        { y: -0.3, w: 0.068, d: 0.077, z: 0.004 },
        { y: -0.23, w: 0.081, d: 0.088, z: 0.004 },
      ],
      { cap: 0xa86a30 },
    )
    for (const y of [-0.3, -0.24]) {
      band(
        c,
        y,
        y < -0.27 ? 0.078 : 0.093,
        y < -0.27 ? 0.088 : 0.102,
        0.02,
        shade(V.hide, 1.7),
        leather,
        0.003,
      )
      c.box(0xd9a24a, s * 0.08, y, 0, 0.01, 0.026, 0.026, { ...brass, bevel: 0.003 })
    }
    c.at(0, -0.01, -0.082, 0, 0, 0, () =>
      c.box(shade(V.canvas, 0.66), 0, 0, 0, 0.1, 0.13, 0.026, { ...cloth, bevel: 0.01 }),
    )
  }
}

// ---- Salvager ---- Patched overalls, tool belt and a welding mask.
const W = { denim: 0x3d5f78, shirt: 0xa2563c, hide: 0x6b4528, mask: 0x3a3f3d, rag: 0xc9b184 }
const patch = (
  c: Clay,
  x: number,
  y: number,
  z: number,
  yaw: number,
  w: number,
  h: number,
  color: number,
  tilt = 0,
) =>
  c.at(x, y, z, 0, yaw, tilt, () => {
    c.box(color, 0, 0, 0, w, h, 0.01, { ...cloth, bevel: 0.004 })
    for (let i = 0; i < 4; i++)
      for (const k of [-1, 1])
        c.box(0xe5d8b4, (i / 3 - 0.5) * w * 0.8, k * h * 0.42, -0.005, 0.007, 0.003, 0.004, cloth)
  })
function salvager(part: Part, c: Clay, s: number) {
  if (part === 'hips') {
    loft(
      c,
      [
        { y: -0.1, w: 0.136, d: 0.108 },
        { y: -0.02, w: 0.167, d: 0.128 },
        { y: 0.06, w: 0.162, d: 0.122 },
        { y: 0.13, w: 0.156, d: 0.115 },
      ],
      { color: W.denim, ...cloth, seg: 28, sub: 6, round: [0.6, 0.2], bump: folds(1.4) },
    )
    c.at(0, 0.035, 0, 0, 0, -0.06, () => {
      band(c, 0, 0.177, 0.136, 0.05, W.hide)
      buckle(c, 0.01, 0, -0.14, 0.07, 0.056)
    })
    // Tools on both sides.
    pouch(c, -0.11, 0.0, -0.118, 0.6, 0.085, 0.1, W.hide)
    pouch(c, 0.118, -0.005, -0.112, -0.65, 0.07, 0.085, shade(W.hide, 0.8))
    c.at(-0.19, -0.035, 0.0, 0.06, 0, -0.05, () => {
      c.ring(0x9aa0a0, 0, 0.055, 0, 0.022, 0.005, { ...steel, rot: [0, Math.PI / 2, 0] })
      c.limb(0xb06a34, [0, 0.07, 0], [0, -0.17, 0], 0.012, 0.014, cloth)
      c.box(0x8a9192, 0, 0.082, 0, 0.032, 0.034, 0.1, { ...steel, bevel: 0.008 })
    })
    c.at(0.186, -0.03, 0.02, -0.05, 0, 0.06, () => {
      c.box(0xa7adad, 0, -0.03, 0, 0.012, 0.17, 0.026, { ...steel, bevel: 0.005 })
      c.ring(0xa7adad, 0, -0.125, 0, 0.018, 0.008, { ...steel, rot: [0, Math.PI / 2, 0] })
      c.box(0xa7adad, 0, 0.065, 0, 0.014, 0.036, 0.05, { ...steel, bevel: 0.006 })
    })
    // Rag hanging from the back.
    sweep(
      c,
      [
        [0.085, 0.03, 0.14],
        [0.092, -0.06, 0.155],
        [0.082, -0.15, 0.15],
      ],
      [0.016, 0.034, 0.042],
      0xa63d2f,
      { ...cloth, flat: 0.3, up: [0, 0, 1] },
    )
  } else if (part === 'chest') {
    // Checked work shirt under the bib.
    loft(c, torso, {
      color: (a, y) => {
        const u = Math.sin(a * 11) > 0.55,
          v = Math.sin(y * 95) > 0.55
        return u && v ? 0x4a2119 : u || v ? 0x74392a : W.shirt
      },
      ...cloth,
      seg: 72,
      sub: 9,
      bump: folds(),
    })
    const bib = grown(torso.slice(0, 5), 0.011)
    loft(c, bib.slice(0, 3), {
      color: W.denim,
      ...cloth,
      seg: 30,
      sub: 6,
      bump: folds(1.2),
      round: [0, 0.05],
    })
    loft(c, [...bib.slice(1, 4), { ...bib[3], y: 0.345 }], {
      color: (_a, y) => (y > 0.335 ? shade(W.denim, 0.68) : W.denim),
      ...cloth,
      open: [-0.72, 0.72],
      seg: 18,
      sub: 5,
      thick: 0.012,
    })
    c.box(shade(W.denim, 0.82), 0, 0.235, -0.139, 0.12, 0.088, 0.016, { ...cloth, bevel: 0.006 })
    c.box(0xe2b33c, -0.034, 0.285, -0.145, 0.01, 0.06, 0.01, { rough: 0.5, bevel: 0.002 })
    c.box(0xb9bec0, -0.014, 0.28, -0.145, 0.009, 0.05, 0.009, steel)
    patch(c, 0.118, 0.085, -0.112, -0.72, 0.082, 0.074, 0x8a8f5a, 0.1)
    patch(c, -0.125, 0.0, -0.1, 0.86, 0.07, 0.06, W.shirt, -0.12)
    for (const k of [-1, 1]) {
      sweep(
        c,
        [
          [k * 0.088, 0.33, -0.139],
          [k * 0.108, 0.405, -0.118],
          [k * 0.112, 0.448, -0.02],
          [k * 0.085, 0.4, 0.108],
          [k * 0.03, 0.26, 0.142],
          [k * -0.05, 0.1, 0.13],
        ],
        [0.02, 0.022, 0.023, 0.021, 0.02, 0.02],
        shade(W.denim, 0.86),
        { ...cloth, flat: 0.32, up: [1, 0, 0], seg: 10 },
      )
      c.tube(0xc9a14a, k * 0.088, 0.325, -0.15, 0.03, 0.01, 0.03, { ...brass, rot: [Math.PI / 2, 0, 0] })
    }
    // A coil of cable over one shoulder and a battery pack.
    for (let i = 0; i < 4; i++) {
      const k = (i - 1.5) * 0.019,
        o = i % 2 ? 0.006 : 0
      sweep(
        c,
        [
          [-0.196 - o, 0.06 + k, 0.0],
          [-0.11, 0.13 + k, -0.152 - o],
          [0.03 + k, 0.27, -0.168 - o],
          [0.118 + k, 0.4, -0.145 - o],
          [0.142 + k, 0.478 + o, -0.01],
          [0.125 + k, 0.4, 0.15 + o],
          [0.05 + k, 0.27, 0.258 + o],
          [-0.1, 0.11 + k, 0.25 + o],
          [-0.18, 0.06 + k, 0.13 + o],
          [-0.196 - o, 0.06 + k, 0.0],
        ],
        [0.0105, 0.0105],
        i % 2 ? 0x1f2325 : 0xd8862c,
        { rough: 0.55, seg: 7, sub: 5 },
      )
    }
    c.box(0x4a4f4d, 0, 0.2, 0.19, 0.22, 0.25, 0.11, { rough: 0.6, metal: 0.35, bevel: 0.018 })
    c.box(0xd8862c, 0, 0.29, 0.25, 0.17, 0.03, 0.012, { rough: 0.6, bevel: 0.004 })
    c.limb(0x8a9192, [-0.06, 0.33, 0.19], [0.06, 0.33, 0.19], 0.011, 0.011, steel)
    for (let i = 0; i < 3; i++) c.box(black, 0, 0.15 + i * 0.035, 0.247, 0.13, 0.012, 0.008, { rough: 0.6 })
    // Neckerchief.
    sweep(
      c,
      Array.from({ length: 9 }, (_, i) => {
        const a = (i / 8) * 6.2832
        return [Math.sin(a) * 0.084, 0.468 - Math.cos(a) * 0.014, -Math.cos(a) * 0.086] as P3
      }),
      [0.026, 0.03, 0.026],
      W.rag,
      { ...cloth, seg: 9 },
    )
    c.at(0.0, 0.435, -0.118, 0.34, 0, 0, () =>
      c.cone(W.rag, 0, 0, 0, 0.11, 0.1, 0.022, { ...cloth, sides: 4, rot: [Math.PI, 0, 0] }),
    )
  } else if (part === 'head') {
    // Leather cap, goggles strap and the mask, flipped down.
    loft(
      c,
      [
        { y: -0.01, w: 0.07, d: 0.076, z: 0.006 },
        { y: 0.05, w: 0.085, d: 0.1, z: 0.002 },
        { y: 0.13, w: 0.096, d: 0.112, z: 0 },
        { y: 0.2, w: 0.097, d: 0.113, z: 0.002 },
        { y: 0.25, w: 0.07, d: 0.083, z: 0.004 },
        { y: 0.268, w: 0.004, d: 0.004, z: 0.004 },
      ],
      { color: (_a, y) => (y < 0.06 ? 0x4b3324 : W.hide), ...leather, rough: 0.7, seg: 28, round: [0.2, 0] },
    )
    for (const k of [-1, 0, 1])
      sweep(
        c,
        [
          [k * 0.07, 0.2, -0.085],
          [k * 0.055, 0.262, 0.0],
          [k * 0.06, 0.2, 0.1],
          [k * 0.062, 0.1, 0.112],
        ],
        [0.004, 0.005, 0.004],
        shade(W.hide, 0.55),
        { ...leather, seg: 6 },
      )
    const shell: Ring[] = [
      { y: -0.03, w: 0.058, d: 0.1, z: -0.03, n: 2.6 },
      { y: 0.02, w: 0.098, d: 0.13, z: -0.02, n: 2.8 },
      { y: 0.1, w: 0.118, d: 0.144, z: -0.014, n: 2.9 },
      { y: 0.19, w: 0.121, d: 0.144, z: -0.012, n: 2.9 },
      { y: 0.24, w: 0.11, d: 0.126, z: -0.012, n: 2.7 },
      { y: 0.262, w: 0.085, d: 0.1, z: -0.01, n: 2.5 },
    ]
    loft(c, shell, {
      color: (a, y) => (Math.abs(a) < 0.34 && y > 0.205 ? 0xd8862c : W.mask),
      rough: 0.5,
      metal: 0.35,
      open: [-1.5, 1.5],
      seg: 34,
      sub: 5,
      thick: 0.012,
    })
    c.box(0x23272a, 0, 0.15, -0.162, 0.152, 0.082, 0.024, { rough: 0.5, bevel: 0.01 })
    c.box(0x0c2117, 0, 0.15, -0.172, 0.126, 0.056, 0.012, { rough: 0.06, metal: 0.55, bevel: 0.005 })
    c.box(0x6fe0a0, -0.022, 0.167, -0.179, 0.06, 0.005, 0.002, { glow: 0.3, rot: [0, 0, 0.06] })
    for (let i = 0; i < 4; i++)
      c.box(black, 0, 0.066 - i * 0.017, -0.157 + i * 0.006, 0.066 - i * 0.008, 0.006, 0.014, { rough: 0.6 })
    for (const k of [-1, 1]) {
      c.tube(0xb9924a, k * 0.118, 0.185, 0.012, 0.05, 0.026, 0.05, { ...brass, rot: [0, 0, Math.PI / 2] })
      c.ball(black, k * 0.133, 0.185, 0.012, 0.016, 0.022, 0.022, { rough: 0.5 })
    }
    band(c, 0.185, 0.104, 0.119, 0.026, black, { rough: 0.8 }, 0.004)
  } else if (part === 'armUp') {
    sleeve(c, W.shirt, 0.28, 0.078, 0.07, 0.06, 1.3)
    for (let i = 0; i < 4; i++)
      band(c, -0.05 - i * 0.062, 0.0755 - i * 0.004, 0.08 - i * 0.004, 0.012, 0x74392a, cloth)
    if (s > 0) c.at(0.07, -0.16, 0, 0, 0, 0.05, () => patch(c, 0, 0, 0, -1.5708, 0.066, 0.06, W.denim, 0.1))
  } else if (part === 'armLow') {
    sleeve(c, W.shirt, 0.11, 0.066, 0.066, 0.062, 1.2)
    // Long welding gauntlet.
    loft(
      c,
      [
        { y: -0.215, w: 0.043, d: 0.047 },
        { y: -0.17, w: 0.054, d: 0.058 },
        { y: -0.09, w: 0.073, d: 0.078 },
        { y: -0.065, w: 0.079, d: 0.085 },
      ],
      { color: W.hide, rough: 0.72, seg: 22, sub: 5, bump: folds(0.9, 70) },
    )
    band(c, -0.068, 0.082, 0.088, 0.016, shade(W.hide, 0.55), leather)
    fist(c, s, 1.08, -0.25, W.hide, { rough: 0.72 })
  } else if (part === 'legUp') {
    sleeve(c, W.denim, 0.42, 0.102, 0.093, 0.078, 1.5)
    patch(c, s * 0.05, -0.2, -0.084, s * -0.5, 0.09, 0.1, s > 0 ? 0x8a8f5a : shade(W.denim, 0.55), s * 0.08)
    c.box(shade(W.denim, 0.78), s * 0.088, -0.25, 0.012, 0.022, 0.13, 0.085, { ...cloth, bevel: 0.007 })
    if (s < 0) c.limb(0xe2b33c, [-0.102, -0.16, 0.02], [-0.102, -0.28, 0.02], 0.008, 0.008, { rough: 0.5 })
  } else if (part === 'legLow') {
    loft(
      c,
      [
        { y: -0.3, w: 0.083, d: 0.092, z: 0.002 },
        { y: -0.27, w: 0.084, d: 0.093, z: 0.002 },
        { y: -0.12, w: 0.082, d: 0.089, z: 0.006 },
        { y: 0, w: 0.079, d: 0.083 },
      ],
      { color: W.denim, ...cloth, seg: 24, sub: 7, round: [0.05, 0.9], bump: folds(1.6) },
    )
    band(c, -0.285, 0.088, 0.098, 0.036, shade(W.denim, 1.35), cloth, 0.002)
    boot(
      c,
      -0.42,
      1.14,
      0x5a3a22,
      0x1a1512,
      [
        { y: -0.37, w: 0.054, d: 0.067, z: 0.002 },
        { y: -0.27, w: 0.062, d: 0.069, z: 0.004 },
      ],
      { cap: 0x8a9192 },
    )
    patch(c, 0, -0.01, -0.083, 0, 0.1, 0.11, W.hide)
  }
}
const grown = (r: Ring[], k: number): Ring[] => r.map((q) => ({ ...q, w: q.w + k, d: q.d + k }))

// ---- Warden ---- Long storm coat, peaked cap and a gas mask.
const N = { coat: 0x3b4656, lining: 0x6e2424, hide: 0x1d1c1e, trim: 0xa98d4f }
const coatRings: Ring[] = [
  { y: -0.06, w: 0.172, d: 0.13 },
  { y: 0.04, w: 0.17, d: 0.13 },
  { y: 0.18, w: 0.188, d: 0.142, n: 2.2 },
  { y: 0.31, w: 0.21, d: 0.148, n: 2.3 },
  { y: 0.4, w: 0.206, d: 0.136, n: 2.2 },
  { y: 0.45, w: 0.13, d: 0.112 },
]
function warden(part: Part, c: Clay, s: number) {
  if (part === 'hips') {
    loft(
      c,
      [
        { y: -0.1, w: 0.126, d: 0.1 },
        { y: -0.02, w: 0.15, d: 0.114 },
        { y: 0.06, w: 0.148, d: 0.11 },
        { y: 0.12, w: 0.14, d: 0.104 },
      ],
      { color: N.hide, ...cloth, seg: 24, round: [0.6, 0.2] },
    )
    band(c, 0.07, 0.184, 0.143, 0.054, N.hide)
    buckle(c, 0, 0.07, -0.146, 0.074, 0.056)
    pouch(c, 0.125, 0.05, -0.118, -0.72, 0.066, 0.08, 0x33302f)
    // Lantern and a ring of keys.
    c.at(-0.168, -0.045, -0.062, 0, 0, 0, () => {
      c.ring(0x8f8a78, 0, 0.066, 0, 0.022, 0.004, steel)
      c.tube(0x2c2e30, 0, 0.034, 0, 0.066, 0.02, 0.066, { ...steel, sides: 8 })
      c.tube(0xffb648, 0, 0, 0, 0.046, 0.056, 0.046, { glow: 1.5, sides: 8 })
      for (let i = 0; i < 4; i++) {
        const a = i * 1.5708 + 0.78
        c.limb(
          0x2c2e30,
          [Math.sin(a) * 0.029, -0.03, Math.cos(a) * 0.029],
          [Math.sin(a) * 0.029, 0.03, Math.cos(a) * 0.029],
          0.004,
          0.004,
          steel,
        )
      }
      c.tube(0x2c2e30, 0, -0.036, 0, 0.068, 0.018, 0.068, { ...steel, sides: 8 })
    })
    c.ring(0xb9a36a, 0.19, 0.02, 0.02, 0.026, 0.004, { ...brass, rot: [0, Math.PI / 2, 0] })
    for (let i = -1; i < 2; i++)
      c.box(0xb9a36a, 0.194, -0.032, 0.02 + i * 0.013, 0.005, 0.058, 0.009, {
        ...brass,
        rot: [i * 0.22, 0, 0],
      })
  } else if (part === 'skirt') {
    loft(
      c,
      [
        { y: 0.05, w: 0.174, d: 0.134 },
        { y: -0.1, w: 0.19, d: 0.154 },
        { y: -0.3, w: 0.212, d: 0.182, z: 0.01 },
        { y: -0.52, w: 0.236, d: 0.208, z: 0.022 },
      ],
      {
        color: (_a, y) => (y < -0.49 ? shade(N.coat, 0.6) : N.coat),
        rough: 0.7,
        open: s > 0 ? [0.26, 3.09] : [3.19, 6.023],
        seg: 26,
        sub: 5,
        thick: 0.012,
        bump: (a, y) => Math.sin(a * 9 + 0.6) * 0.009 * Math.min(1, -y * 2.6) + folds(0.6)(a, y),
      },
    )
  } else if (part === 'chest') {
    loft(c, coatRings, { color: N.coat, rough: 0.7, seg: 38, sub: 6, bump: folds(0.9) })
    // Double-breasted front.
    strap(
      c,
      coatRings,
      [
        [-0.34, 0.41],
        [-0.3, 0.2],
        [-0.26, -0.05],
      ],
      0.01,
      shade(N.coat, 0.5),
      { rough: 0.8, off: 0.004 },
    )
    for (let i = 0; i < 4; i++)
      for (const a of [-0.58, 0.3])
        c.ball(N.trim, ...on(coatRings, a, 0.03 + i * 0.09, 0.006), 0.022, 0.022, 0.013, brass)
    // Short storm cape over the shoulders.
    loft(
      c,
      [
        { y: 0.25, w: 0.315, d: 0.18, n: 2.3 },
        { y: 0.35, w: 0.305, d: 0.168, n: 2.2 },
        { y: 0.43, w: 0.25, d: 0.142, n: 2.1 },
        { y: 0.462, w: 0.124, d: 0.112 },
      ],
      {
        color: (_a, y) => (y < 0.262 ? shade(N.coat, 0.55) : shade(N.coat, 0.86)),
        rough: 0.7,
        open: [0.5, 5.783],
        seg: 44,
        sub: 5,
        thick: 0.012,
        bump: (a, y) => Math.sin(a * 12) * 0.006 * Math.max(0, (0.42 - y) * 6),
      },
    )
    // High collar.
    loft(
      c,
      [
        { y: 0.43, w: 0.116, d: 0.104, z: 0.004 },
        { y: 0.48, w: 0.114, d: 0.112, z: 0.008 },
        { y: 0.55, w: 0.133, d: 0.132, z: 0.014 },
      ],
      {
        color: (_a, y) => (y > 0.535 ? shade(N.coat, 0.55) : N.coat),
        rough: 0.7,
        open: [0.62, 5.663],
        seg: 30,
        thick: 0.016,
      },
    )
    loft(
      c,
      [
        { y: 0.42, w: 0.08, d: 0.08 },
        { y: 0.5, w: 0.07, d: 0.076 },
      ],
      { color: N.lining, ...cloth, seg: 20, sub: 6, bump: folds(1.2, 90) },
    )
    // Cross belt with a badge.
    strap(
      c,
      grown(coatRings, 0.004),
      [
        [0.95, 0.36],
        [0.3, 0.22],
        [-0.45, 0.06],
        [-0.95, -0.03],
      ],
      0.04,
      N.hide,
      { ...leather, off: 0.006 },
    )
    c.at(...on(coatRings, 0.28, 0.215, 0.022), 0, -0.22, 0.2, () => {
      c.gem(N.trim, 0, 0, 0, 0.066, 0.076, 0.016, brass)
      c.ball(0xa8342a, 0, 0, -0.008, 0.022, 0.022, 0.012, { rough: 0.2, metal: 0.3 })
    })
    for (const k of [-1, 1])
      c.at(k * 0.2, 0.43, 0, 0, 0, -k * 0.4, () => {
        c.box(N.hide, 0, 0.012, 0, 0.1, 0.016, 0.075, { ...leather, bevel: 0.006 })
        c.box(N.trim, k * 0.042, 0.018, 0, 0.01, 0.014, 0.078, brass)
      })
    // Filter drum on the back, feeding the mask.
    c.limb(0x4c5256, [0, 0.15, 0.215], [0, 0.34, 0.215], 0.072, 0.072, { ...steel, rough: 0.5, sides: 18 })
    for (const y of [0.16, 0.25, 0.34])
      c.tube(N.hide, 0, y, 0.215, 0.154, 0.018, 0.154, { ...leather, sides: 18 })
    hose(
      c,
      [
        [0.05, 0.4, 0.21],
        [0.16, 0.45, 0.16],
        [0.212, 0.46, 0.02],
        [0.17, 0.43, -0.13],
        [0.075, 0.47, -0.185],
      ],
      0.02,
      0x35393b,
    )
  } else if (part === 'head') {
    loft(
      c,
      [
        { y: -0.01, w: 0.072, d: 0.078, z: 0.006 },
        { y: 0.05, w: 0.086, d: 0.1, z: 0 },
        { y: 0.13, w: 0.097, d: 0.112, z: 0 },
        { y: 0.21, w: 0.096, d: 0.112, z: 0 },
        { y: 0.25, w: 0.07, d: 0.08, z: 0 },
      ],
      { color: N.hide, ...leather, rough: 0.6, seg: 28, round: [0.2, 0.4] },
    )
    // Mask: cheeks, a snout with its filter and two round lenses.
    const lie: P3 = [Math.PI / 2, 0, 0]
    c.ball(0x4f4a42, 0, 0.116, -0.062, 0.186, 0.196, 0.128, { rough: 0.55 })
    c.ball(0x4f4a42, 0, 0.066, -0.1, 0.108, 0.1, 0.1, { rough: 0.55 })
    c.tube(0x2a2c2c, 0, 0.05, -0.155, 0.078, 0.03, 0.078, { rough: 0.5, rot: lie, sides: 20 })
    c.tube(0x6c7270, 0, 0.05, -0.185, 0.094, 0.044, 0.094, { ...steel, rot: lie, sides: 20 })
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.2832
      c.ball(0x141515, Math.sin(a) * 0.026, 0.05 + Math.cos(a) * 0.026, -0.207, 0.014, 0.014, 0.006)
    }
    for (const k of [-1, 1]) {
      c.at(k * 0.046, 0.145, -0.113, 0, -k * 0.34, 0, () => {
        c.tube(0x2a2c2c, 0, 0, 0, 0.078, 0.034, 0.078, { rough: 0.5, rot: lie, sides: 22 })
        c.ring(N.trim, 0, 0, -0.017, 0.033, 0.005, brass)
        c.ball(0xc9761c, 0, 0, -0.012, 0.062, 0.062, 0.018, { rough: 0.08, metal: 0.4, glow: 0.28 })
        c.ball(0xffe2a6, -0.009, 0.012, -0.021, 0.018, 0.005, 0.003, { glow: 0.7, rot: [0, 0, 0.5] })
      })
      c.box(0x1f1f20, k * 0.098, 0.125, -0.02, 0.01, 0.02, 0.12, { ...leather, bevel: 0.003 })
      c.box(0x1f1f20, k * 0.09, 0.07, -0.02, 0.01, 0.016, 0.12, { ...leather, bevel: 0.003 })
    }
    c.tube(0x2a2c2c, 0.058, 0.03, -0.12, 0.05, 0.05, 0.05, { rough: 0.5, rot: [Math.PI / 2, 0, 0.9] })
    // Peaked cap with a wide crown.
    band(c, 0.212, 0.112, 0.128, 0.05, N.hide, { rough: 0.6 }, 0)
    loft(
      c,
      [
        { y: 0.232, w: 0.113, d: 0.129 },
        { y: 0.27, w: 0.15, d: 0.162, z: -0.004 },
        { y: 0.292, w: 0.152, d: 0.164, z: -0.008 },
        { y: 0.306, w: 0.12, d: 0.13, z: -0.01 },
        { y: 0.311, w: 0.004, d: 0.004, z: -0.01 },
      ],
      { color: N.coat, rough: 0.7, seg: 34, sub: 5 },
    )
    band(c, 0.279, 0.155, 0.167, 0.008, N.trim, cloth, -0.006)
    c.at(0, 0.2, -0.112, 0.36, 0, 0, () =>
      c.ball(0x0f1011, 0, 0, -0.012, 0.196, 0.016, 0.125, { rough: 0.16, metal: 0.2 }),
    )
    c.gem(N.trim, 0, 0.25, -0.142, 0.046, 0.05, 0.02, { ...brass, rot: [-0.3, 0, 0] })
    sweep(
      c,
      [
        [-0.108, 0.206, -0.06],
        [-0.06, 0.203, -0.118],
        [0, 0.201, -0.135],
        [0.06, 0.203, -0.118],
        [0.108, 0.206, -0.06],
      ],
      [0.006, 0.006],
      N.trim,
      { ...brass, seg: 7 },
    )
  } else if (part === 'armUp') {
    sleeve(c, N.coat, 0.28, 0.068, 0.071, 0.066, 1)
    band(c, -0.205, 0.0745, 0.08, 0.036, N.lining, cloth)
  } else if (part === 'armLow') {
    sleeve(c, N.coat, 0.165, 0.071, 0.07, 0.066, 1)
    loft(
      c,
      [
        { y: -0.185, w: 0.068, d: 0.073 },
        { y: -0.13, w: 0.074, d: 0.079 },
        { y: -0.1, w: 0.078, d: 0.084 },
      ],
      { color: shade(N.coat, 0.58), rough: 0.7, seg: 24, round: [0.1, 0.05] },
    )
    for (const z of [-0.022, 0.022]) c.ball(N.trim, s * 0.075, -0.14, z, 0.012, 0.018, 0.018, brass)
    fist(c, s, 1.02, -0.248, N.hide, leather)
  } else if (part === 'legUp') {
    sleeve(c, 0x2b2d31, 0.42, 0.092, 0.085, 0.07, 1)
  } else if (part === 'legLow') {
    sleeve(c, 0x2b2d31, 0.16, 0.071, 0.07, 0.068, 1)
    boot(c, -0.42, 1.08, N.hide, 0x0e0e0f, [
      { y: -0.37, w: 0.05, d: 0.063, z: 0.002 },
      { y: -0.29, w: 0.054, d: 0.06, z: 0.004 },
      { y: -0.16, w: 0.075, d: 0.083, z: 0.006 },
      { y: -0.06, w: 0.08, d: 0.087, z: 0.004 },
    ])
    for (const y of [-0.095, -0.2, -0.31]) {
      const k = y > -0.15 ? 0.081 : y > -0.25 ? 0.071 : 0.058
      band(c, y, k, k * 1.1, 0.018, 0x35302d, leather, 0.005)
      c.box(N.trim, s * k, y, 0.005, 0.01, 0.024, 0.024, { ...brass, bevel: 0.003 })
    }
  }
}

// In the order of `costumes` in wardrobe.ts. The standard suit lives with the heroes.
export const wear: (Costume | undefined)[] = [
  undefined,
  {
    fabric: A.olive,
    sealed: true,
    visor: { at: [0, 0.16, -0.003], r: [0.119, 0.5, 0.142], span: 0.05 },
    lamp: [0.125, 0.395, -0.162],
    draw: soldier,
  },
  {
    fabric: Z.suit,
    sealed: true,
    visor: { at: [0, 0.162, -0.105], r: [0.142, 0.115, 0.1], span: 0.08 },
    lamp: [-0.07, 0.315, -0.19],
    draw: hazmat,
  },
  {
    fabric: V.canvas,
    sealed: true,
    visor: { at: [0, 0.168, -0.18], r: [0.079, 0.079, 0.018], span: 0.05 },
    lamp: [0.1, 0.38, -0.186],
    draw: diver,
  },
  {
    fabric: W.denim,
    sealed: false,
    visor: { at: [0, 0.15, -0.172], r: [0.5, 0.5, 0.008], span: 0.032 },
    lamp: [0.088, 0.36, -0.15],
    draw: salvager,
  },
  {
    fabric: N.coat,
    sealed: true,
    skirt: true,
    visor: { at: [-0.046, 0.145, -0.122], r: [0.032, 0.032, 0.012], span: 0.022 },
    lamp: [-0.12, 0.3, -0.172],
    draw: warden,
  },
]
