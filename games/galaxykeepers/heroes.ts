// The crew: sculpted bodies in layered clothes, faces that blink and react, and their animation.
import * as T from 'three'
import { clayMaterial, solid, type Clay, type ClayMaterial, type Finish } from './clay'
import { isLab, type HeroId, type WeaponId } from './data'
import { joint, shape, weapon } from './models'
import {
  depth,
  eyeball,
  lid,
  loft,
  mark,
  on,
  scalp,
  skull,
  strap,
  sweep,
  type Face,
  type Ring,
} from './sculpt'
import { Lock } from './walk'
import type { Gesture } from './crewbot'
import { dyeOf, dyes, gearOf } from './wardrobe'

export type Rig = {
  root: T.Group
  hips: T.Group
  chest: T.Group
  head: T.Group
  arms: { up: T.Group; low: T.Group; hand: T.Group }[] // left, right
  legs: { up: T.Group; low: T.Group }[]
  tail?: T.Group
  skirt: T.Group[] // hanging cloth: left, right
  face: {
    root: T.Group
    eyes: T.Group[]
    lids: T.Group
    brows: T.Group[]
    mouth: T.Group
    teeth?: T.Object3D
    browY: number
  }
  material: ClayMaterial
  tall: number
  weapon?: { key: string; meshes: T.Object3D[] }
  outfit?: number
  headgear?: T.Mesh
  a: {
    phase: number
    swing: number
    shots: number
    blink: number
    speed: number
    crouch: number
    fall: number
    fear: number
    turn: number
    nod: number
    hurt: number
    dance: number
  }
}
type Part = 'hips' | 'chest' | 'head' | 'armUp' | 'armLow' | 'legUp' | 'legLow' | 'tail' | 'skirt'
type Build = {
  leg: [number, number] // thigh, shin
  arm: [number, number]
  hip: number // half width
  shoulder: number
  torso: number
  face: Face
  iris: number
  brow: { color: number; r: number; w: number; y: number; out: number; tilt: number }
  lash: number
  lidRest: number // angle of the upper lid when awake, larger is sleepier
  mouth: { y: number; w: number; color: number; teeth?: number; z?: number }
  white?: number
  glow?: number
  fist: number // size of the hand
  draw: (part: Part, c: Clay, side: number) => void
}
const cloth: Finish = { rough: 0.92 },
  leather: Finish = { rough: 0.5 },
  steel: Finish = { metal: 0.85, rough: 0.35 },
  brass: Finish = { metal: 0.9, rough: 0.3 }
const shade = (hex: number, k: number) => new T.Color(hex).multiplyScalar(k).getHex()
const blend = (a: number, b: number, k: number) => new T.Color(a).lerp(new T.Color(b), k).getHex()
const lump = (a: number, at: number, w: number) =>
  Math.exp(-((Math.atan2(Math.sin(a - at), Math.cos(a - at)) / w) ** 2))
const bell = (v: number, at: number, w: number) => Math.exp(-(((v - at) / w) ** 2))

// ---- Shared pieces ----
// A fist closed around a grip at the hand joint. The grip runs along z.
function fist(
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
function boot(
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
const band = (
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
function buckle(c: Clay, x: number, y: number, z: number, w: number, h: number, color = 0xc9a14a) {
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
const pouch = (c: Clay, x: number, y: number, z: number, yaw: number, w: number, h: number, color: number) =>
  c.at(x, y, z, 0, yaw, 0, () => {
    c.box(color, 0, 0, 0, w, h, 0.045, { ...leather, bevel: 0.012 })
      .box(shade(color, 0.8), 0, h * 0.2, -0.006, w * 1.06, h * 0.55, 0.045, { ...leather, bevel: 0.012 })
      .ball(0xc9a14a, 0, -h * 0.02, -0.031, 0.012, 0.012, 0.008, brass)
  })
// Human style head. Every hero shifts the numbers.
const headRings = (w: number, d: number, h: number, jaw: number, chin: number): Ring[] => [
  { y: -0.012, w: jaw * 0.55, d: 0.045, z: 0.006 },
  { y: 0.0, w: jaw * 0.66, d: d * 0.68, z: -chin * 0.8, n: 2.1 },
  { y: 0.022, w: jaw * 0.86, d: d * 0.83, z: -chin * 0.75, n: 2.2 },
  { y: 0.05, w: jaw, d: d * 0.92, z: -chin * 0.4, n: 2.25 },
  { y: 0.082, w: (jaw + w * 1.6) / 2.6, d: d * 0.96, z: -0.003, n: 2.25 },
  { y: h * 0.48, w: w * 0.975, d: d * 0.98, z: 0, n: 2.2 },
  { y: h * 0.62, w, d, z: 0.002, n: 2.1 },
  { y: h * 0.76, w: w * 0.95, d: d * 0.97, z: 0.005 },
  { y: h * 0.88, w: w * 0.77, d: d * 0.8, z: 0.007 },
  { y: h * 0.965, w: w * 0.46, d: d * 0.49, z: 0.008 },
  { y: h, w: 0.004, d: 0.004, z: 0.008 },
]
const lipPaint =
  (y: number, half: number, lip: number, k = 0.6) =>
  (x: number, py: number, z: number, _a: number, b: T.Color) => {
    if (z > -0.03) return
    const v = Math.exp(-((x / half) ** 4)) * bell(py, y, 0.0085)
    b.lerp(new T.Color(lip), Math.min(1, v * 1.25) * k)
  }
const ear = (c: Clay, x: number, y: number, skin: number, tip = 0) => {
  for (const s of [-1, 1])
    c.at(s * x, y, 0.012, 0, s * -0.42, s * -0.1, () => {
      loft(
        c,
        [
          { y: -0.026, w: 0.006, d: 0.008 },
          { y: -0.012, w: 0.01, d: 0.013 },
          { y: 0.012, w: 0.012, d: 0.021, z: 0.004 },
          { y: 0.028 + tip * 0.4, w: 0.009, d: 0.016, z: 0.006 },
          { y: 0.036 + tip, w: 0.004, d: 0.005, z: 0.008 + tip * 0.3 },
        ],
        { color: (a) => (Math.cos(a) > 0.2 ? shade(skin, 0.7) : skin), rough: 0.55, seg: 12, round: [1, 1] },
      )
    })
}

// ---- Quiller ---- Weathered captain in a long flight coat.
const Q = {
  coat: 0x8a4a2c,
  lining: 0x3c2420,
  fur: 0xe6d8bd,
  suit: 0x363c47,
  scarf: 0xc23c2c,
  skin: 0xd39a74,
  hair: 0x2e1f18,
  boot: 0x3a2a22,
  glove: 0x4a3226,
}
const quillBody: Ring[] = [
  { y: -0.12, w: 0.128, d: 0.092 },
  { y: 0.0, w: 0.126, d: 0.09 },
  { y: 0.1, w: 0.14, d: 0.1, n: 2.2 },
  { y: 0.24, w: 0.168, d: 0.118, n: 2.3 },
  { y: 0.34, w: 0.182, d: 0.116, n: 2.4 },
  { y: 0.41, w: 0.165, d: 0.1, n: 2.2 },
  { y: 0.45, w: 0.09, d: 0.075 },
  { y: 0.47, w: 0.062, d: 0.062 },
]
const grow = (r: Ring[], w: number, d = w): Ring[] => r.map((q) => ({ ...q, w: q.w + w, d: q.d + d }))
const quillFace: Face = {
  rings: headRings(0.079, 0.097, 0.25, 0.069, 0.014),
  eye: [0.0335, 0.124, 0.0178],
  skin: Q.skin,
  dents: [
    [0.034, 0.124, 0.0195, 0.013, -0.0125],
    [0.03, 0.146, 0.024, 0.008, 0.0065],
    [0, 0.128, 0.0085, 0.02, 0.008],
    [0, 0.104, 0.0085, 0.017, 0.013],
    [0, 0.086, 0.0115, 0.0085, 0.02],
    [0.0125, 0.082, 0.0065, 0.006, 0.008],
    [0, 0.073, 0.013, 0.004, -0.005],
    [0.047, 0.094, 0.02, 0.014, 0.005],
    [0, 0.0605, 0.019, 0.005, 0.0055],
    [0, 0.048, 0.017, 0.006, 0.0065],
    [0, 0.037, 0.016, 0.005, -0.003],
    [0, 0.016, 0.02, 0.012, 0.008],
    [0.05, 0.062, 0.014, 0.02, -0.0035],
  ],
  paint(x, y, z, a, b) {
    lipPaint(0.0545, 0.024, 0xa85a4a)(x, y, z, a, b)
    b.lerp(
      new T.Color(0xc65f45),
      bell(Math.abs(x), 0.045, 0.022) * bell(y, 0.092, 0.018) * 0.22 +
        bell(x, 0, 0.014) * bell(y, 0.086, 0.01) * 0.2,
    )
    // Short beard along the jaw and over the lip.
    const jaw = Math.max(0, 1 - Math.max(0, y - 0.045 - Math.abs(x) * 0.55) / 0.02) * (z < 0.045 ? 1 : 0),
      lips = Math.exp(-((x / 0.026) ** 4)) * bell(y, 0.054, 0.0125)
    b.lerp(
      new T.Color(Q.hair),
      Math.min(1, Math.max(jaw * (1 - lips), bell(y, 0.069, 0.0055) * Math.exp(-((x / 0.027) ** 4)))) * 0.72,
    )
  },
}
function quillDraw(part: Part, c: Clay, s: number) {
  if (part === 'hips') {
    loft(
      c,
      [
        { y: -0.08, w: 0.115, d: 0.088 },
        { y: -0.02, w: 0.14, d: 0.1 },
        { y: 0.05, w: 0.135, d: 0.098 },
        { y: 0.12, w: 0.126, d: 0.092 },
      ],
      { color: Q.suit, ...cloth, round: [0.6, 0.2] },
    )
    band(c, 0.062, 0.147, 0.11, 0.046, Q.boot)
    buckle(c, 0, 0.062, -0.114, 0.062, 0.044)
    pouch(c, -0.1, 0.045, -0.088, 0.75, 0.06, 0.07, 0x5a3c2a)
    pouch(c, 0.1, 0.045, -0.088, -0.75, 0.05, 0.06, 0x5a3c2a)
    // Second belt, slung low for the holsters.
    c.at(0, 0.0, 0, 0, 0, 0.1, () => band(c, 0, 0.158, 0.118, 0.03, 0x5a3c2a))
  } else if (part === 'chest') {
    loft(c, quillBody, {
      color: (a, y) => (Math.abs(Math.sin(a)) < 0.13 && Math.cos(a) > 0 && y < 0.4 ? 0x4b525f : Q.suit),
      ...cloth,
      seg: 32,
      bump: (a, y) => bell(y, 0.3, 0.06) * (lump(a, 0.45, 0.4) + lump(a, -0.45, 0.4)) * 0.009,
    })
    for (let i = 0; i < 4; i++)
      c.ball(0xb9bec8, ...on(quillBody, 0, 0.08 + i * 0.075, 0.004), 0.013, 0.013, 0.008, steel)
    loft(
      c,
      [
        { y: 0.42, w: 0.06, d: 0.06, z: 0.006 },
        { y: 0.47, w: 0.053, d: 0.056, z: 0.004 },
        { y: 0.52, w: 0.051, d: 0.056, z: 0.0 },
      ],
      { color: Q.skin, rough: 0.55 },
    )
    // Coat over the suit, open at the front.
    const coat = grow(quillBody.slice(0, 7), 0.026, 0.022).map((q, i) =>
      i === 6 ? { ...q, w: 0.115, d: 0.1, y: 0.44 } : i === 5 ? { ...q, w: 0.198, d: 0.124 } : q,
    )
    loft(c, coat, {
      color: (a, y) =>
        Math.min(a, 6.283 - a) < 0.5
          ? shade(Q.coat, 0.72)
          : shade(Q.coat, 0.94 + Math.sin(a * 5 + y * 20) * 0.05),
      rough: 0.62,
      open: [0.42, 5.863],
      seg: 40,
      thick: 0.014,
      bump: (a, y) => Math.sin(a * 9) * 0.002 * bell(y, 0, 0.12),
    })
    // Shoulder yoke and chest straps.
    for (const k of [-1, 1]) {
      strap(
        c,
        coat,
        [
          [k * 0.62, 0.38],
          [k * 0.66, 0.1],
          [k * 0.62, -0.06],
        ],
        0.018,
        shade(Q.coat, 0.55),
        { ...leather, off: 0.003 },
      )
      const p = on(coat, k * 0.95, 0.2, 0.004)
      c.at(p[0], p[1], p[2], 0, -k * 0.8, 0, () =>
        c
          .box(shade(Q.coat, 0.8), 0, 0, 0, 0.075, 0.075, 0.014, { ...leather, bevel: 0.006 })
          .box(shade(Q.coat, 0.65), 0, 0.026, -0.004, 0.08, 0.026, 0.014, { ...leather, bevel: 0.006 }),
      )
    }
    strap(
      c,
      coat,
      [
        [0.75, 0.4],
        [0.2, 0.26],
        [-0.4, 0.1],
        [-0.95, -0.02],
      ],
      0.034,
      0x2c211c,
      { ...leather, off: 0.008 },
    )
    c.at(...on(coat, 0.2, 0.26, 0.016), 0, -0.2, 0.5, () =>
      c
        .box(0x20262f, 0, 0, 0, 0.055, 0.036, 0.022, { rough: 0.4, bevel: 0.006 })
        .box(0x7de8ff, 0, 0.002, -0.011, 0.036, 0.018, 0.004, { glow: 1.6 }),
    )
    for (const k of [-1, 1])
      sweep(
        c,
        [
          [k * 0.05, 0.45, 0.012],
          [k * 0.13, 0.432, 0.004],
          [k * 0.205, 0.41, 0],
        ],
        [0.04, 0.05, 0.052],
        shade(Q.coat, 0.94),
        { rough: 0.62, seg: 12 },
      )
    // Shearling collar, turned up at the back.
    for (let i = 0; i < 22; i++) {
      const a = 0.55 + (i / 21) * 5.18,
        back = 1 - Math.abs(a - Math.PI) / 2.6,
        r = 0.027 + back * 0.012
      c.ball(
        shade(Q.fur, 0.88 + ((i * 37) % 10) * 0.018),
        Math.sin(a) * 0.108,
        0.432 + back * 0.034,
        -Math.cos(a) * 0.092 + 0.008,
        r * 2,
        r * 2.1,
        r * 2,
        { rough: 1 },
      )
    }
    // Scarf.
    sweep(
      c,
      Array.from({ length: 9 }, (_, i) => {
        const a = (i / 8) * 6.283
        return [
          Math.sin(a) * 0.068,
          0.452 + Math.cos(a * 2) * 0.004 - Math.cos(a) * 0.012,
          -Math.cos(a) * 0.07,
        ] as [number, number, number]
      }),
      [0.024, 0.026, 0.024],
      Q.scarf,
      { ...cloth, seg: 10 },
    )
    sweep(
      c,
      [
        [0.012, 0.44, -0.082],
        [0.03, 0.4, -0.112],
        [0.034, 0.33, -0.128],
        [0.03, 0.27, -0.13],
      ],
      [0.02, 0.028, 0.032, 0.03],
      (t) => (t > 0.86 ? shade(Q.scarf, 0.6) : Q.scarf),
      { ...cloth, flat: 0.32, up: [0, 0, 1] },
    )
  } else if (part === 'skirt') {
    // Coat tail for one side, hinged at the waist.
    const keys: Ring[] = [
      { y: 0.05, w: 0.156, d: 0.116 },
      { y: -0.08, w: 0.17, d: 0.13 },
      { y: -0.24, w: 0.19, d: 0.15, z: 0.012 },
      { y: -0.4, w: 0.212, d: 0.172, z: 0.026 },
    ]
    loft(c, keys, {
      color: (_a, y) => (y < -0.375 ? shade(Q.coat, 0.6) : Q.coat),
      rough: 0.62,
      open: s > 0 ? [0.62, 3.09] : [3.19, 5.663],
      seg: 20,
      thick: 0.012,
      bump: (a, y) => Math.sin(a * 8) * 0.006 * Math.min(1, -y * 4),
    })
  } else if (part === 'head') {
    skull(c, quillFace)
    ear(c, 0.079, 0.108, Q.skin)
    // Swept hair with a silver streak.
    loft(
      c,
      [
        { y: 0.09, w: 0.076, d: 0.06, z: 0.045 },
        { y: 0.14, w: 0.086, d: 0.082, z: 0.028 },
        { y: 0.185, w: 0.087, d: 0.092, z: 0.018 },
        { y: 0.225, w: 0.076, d: 0.085, z: 0.014 },
        { y: 0.256, w: 0.046, d: 0.055, z: 0.014 },
      ],
      {
        color: (a) => shade(Q.hair, 0.85 + Math.sin(a * 17) * 0.18),
        rough: 0.6,
        round: [0.5, 0.5],
        seg: 34,
        bump: (a) => Math.sin(a * 17) * 0.0016,
      },
    )
    for (let i = 0; i < 17; i++) {
      const u = i / 8 - 1,
        h = ((i * 7) % 5) * 0.002,
        flat = Math.abs(u),
        a = u * 0.98,
        streak = i === 6 || i === 7
      sweep(
        c,
        [
          scalp(quillFace, a, 0.5 + flat * 0.12, 0.002),
          scalp(quillFace, a + 0.02, 0.74, 0.018 - flat * 0.008 + h),
          scalp(quillFace, a + 0.05, 1.15, 0.021 - flat * 0.012 + h),
          scalp(quillFace, a + 0.04, 1.75, 0.014 - flat * 0.005 + h),
          scalp(quillFace, a * 0.9, 2.4, 0.01),
          scalp(quillFace, a * 0.7, 2.95, 0.004),
        ],
        [0.007, 0.0145, 0.0165, 0.0165, 0.014, 0.004],
        streak ? 0x8d939b : shade(Q.hair, 0.85 + ((i * 3) % 4) * 0.13),
        { rough: 0.5, flat: 0.72, seg: 8, sub: 5 },
      )
    }
    for (const k of [-1, 1])
      sweep(
        c,
        [
          [k * 0.0775, 0.17, -0.004],
          [k * 0.0785, 0.13, -0.012],
          [k * 0.0745, 0.095, -0.014],
          [k * 0.071, 0.07, -0.014],
        ],
        [0.016, 0.0135, 0.0105, 0.004],
        Q.hair,
        { rough: 0.6, flat: 0.32, up: [1, 0, 0] },
      )
    // Flight goggles pushed up.
    c.ring(0x2c211c, 0, 0.186, 0.002, 0.0865, 0.006, { ...leather, rot: [Math.PI / 2 - 0.16, 0, 0] })
    for (const k of [-1, 1])
      c.at(k * 0.034, 0.194, -0.096, -0.38, -k * 0.3, 0, () =>
        c
          .tube(0xa8793a, 0, 0, 0, 0.052, 0.022, 0.044, { ...brass, rot: [Math.PI / 2, 0, 0] })
          .ball(0xffb04a, 0, 0, -0.009, 0.04, 0.034, 0.014, { rough: 0.08, metal: 0.4, glow: 0.12 }),
      )
    c.box(0xa8793a, 0, 0.2, -0.105, 0.022, 0.008, 0.01, brass)
  } else if (part === 'armUp') {
    loft(
      c,
      [
        { y: -0.29, w: 0.05, d: 0.054 },
        { y: -0.2, w: 0.057, d: 0.062 },
        { y: -0.09, w: 0.066, d: 0.072 },
        { y: 0.0, w: 0.068, d: 0.076, x: -s * 0.004 },
      ],
      {
        color: Q.coat,
        rough: 0.62,
        round: [0.9, 0.85],
        bump: (a, y) => Math.sin(y * 70 + Math.sin(a) * 2) * 0.0022,
      },
    )
    c.at(s * 0.012, 0.03, 0, 0, 0, -s * 0.34, () =>
      loft(
        c,
        [
          { y: -0.04, w: 0.075, d: 0.082 },
          { y: 0.0, w: 0.071, d: 0.08 },
          { y: 0.03, w: 0.048, d: 0.06 },
        ],
        { color: shade(Q.coat, 0.7), ...leather, round: [0, 0.4] },
      ),
    )
    band(c, -0.17, 0.064, 0.069, 0.03, Q.scarf, cloth)
  } else if (part === 'armLow') {
    loft(
      c,
      [
        { y: -0.215, w: 0.05, d: 0.05 },
        { y: -0.13, w: 0.05, d: 0.052 },
        { y: -0.04, w: 0.053, d: 0.056 },
        { y: 0, w: 0.05, d: 0.054 },
      ],
      {
        color: Q.coat,
        rough: 0.62,
        round: [0.1, 0.9],
        bump: (a, y) => Math.sin(y * 80 + Math.sin(a) * 2) * 0.002,
      },
    )
    band(c, -0.205, 0.056, 0.057, 0.045, shade(Q.coat, 0.6))
    for (const z of [-1, 1]) c.ball(0xc9a14a, s * 0.056, -0.205, z * 0.016, 0.01, 0.01, 0.01, brass)
    // Fur cuff, then a glove without finger tips.
    for (let i = 0; i < 10; i++)
      c.ball(
        shade(Q.fur, 0.9 + (i % 3) * 0.05),
        Math.sin(i * 0.628) * 0.044,
        -0.176,
        Math.cos(i * 0.628) * 0.045,
        0.034,
        0.03,
        0.034,
        { rough: 1 },
      )
    fist(c, s, 0.94, -0.248, Q.glove, { tips: Q.skin })
  } else if (part === 'legUp') {
    loft(
      c,
      [
        { y: -0.43, w: 0.06, d: 0.064 },
        { y: -0.3, w: 0.069, d: 0.075 },
        { y: -0.12, w: 0.083, d: 0.092 },
        { y: 0.01, w: 0.085, d: 0.094 },
      ],
      {
        color: (a) => (Math.sin(a) * s > 0.86 ? 0x4b525f : Q.suit),
        ...cloth,
        round: [0.9, 0.6],
        bump: (a, y) => Math.sin(y * 55 + Math.cos(a) * 1.6) * 0.0022 * bell(y, -0.4, 0.09),
      },
    )
    // Holster.
    c.at(s * 0.092, -0.15, -0.005, 0.1, 0, s * 0.06, () =>
      c
        .box(0x5a3c2a, 0, 0, 0, 0.034, 0.15, 0.075, { ...leather, bevel: 0.014 })
        .box(0x2c211c, s * 0.004, 0.09, 0.012, 0.028, 0.05, 0.05, { ...leather, bevel: 0.01 })
        .ball(0xc9a14a, s * 0.018, 0.04, 0, 0.012, 0.012, 0.012, brass),
    )
    band(c, -0.2, 0.082, 0.09, 0.022, 0x3a2a22)
  } else if (part === 'legLow') {
    loft(
      c,
      [
        { y: -0.3, w: 0.05, d: 0.055 },
        { y: -0.12, w: 0.062, d: 0.07, z: 0.008 },
        { y: 0, w: 0.058, d: 0.062 },
      ],
      { color: Q.suit, ...cloth, round: [0, 0.9] },
    )
    boot(
      c,
      -0.42,
      1,
      Q.boot,
      0x16130f,
      [
        { y: -0.37, w: 0.046, d: 0.058, z: 0.004 },
        { y: -0.3, w: 0.05, d: 0.056, z: 0.004 },
        { y: -0.2, w: 0.066, d: 0.074, z: 0.008 },
        { y: -0.14, w: 0.074, d: 0.08, z: 0.008 },
        { y: -0.115, w: 0.076, d: 0.082, z: 0.008 },
      ],
      { cap: 0x55402f },
    )
    for (const y of [-0.17, -0.26]) {
      band(c, y, y > -0.2 ? 0.073 : 0.057, y > -0.2 ? 0.081 : 0.064, 0.018, 0x5a3c2a, leather, 0.007)
      c.box(0xc9a14a, s * (y > -0.2 ? 0.074 : 0.058), y, 0.004, 0.01, 0.024, 0.022, {
        ...brass,
        bevel: 0.003,
      })
    }
    // Boot boosters.
    for (const k of [-1, 1]) {
      c.tube(0x8c93a1, k * 0.05, -0.315, 0.06, 0.046, 0.12, 0.046, steel).tube(
        0x4d535e,
        k * 0.05,
        -0.245,
        0.06,
        0.036,
        0.03,
        0.036,
        steel,
      )
      c.tube(0xff9a3d, k * 0.05, -0.38, 0.06, 0.036, 0.014, 0.036, { glow: 2.6 })
    }
    c.at(0, -0.015, -0.055, 0, 0, 0, () =>
      loft(
        c,
        [
          { y: -0.05, w: 0.035, d: 0.014 },
          { y: 0, w: 0.047, d: 0.022 },
          { y: 0.045, w: 0.036, d: 0.014 },
        ],
        { color: 0x5a3c2a, ...leather, round: [0.8, 0.8] },
      ),
    )
  }
}

// ---- Gamory ---- Green-skinned blade fighter with a silver topknot and a single bronze pauldron.
const G = {
  skin: 0x5fae68,
  mark: 0x1f5a4a,
  hair: 0xdfe4e6,
  cloth: 0x2a2734,
  plum: 0x5b2f55,
  bronze: 0xb07a3c,
  wrap: 0xcab99a,
}
const gamBody: Ring[] = [
  { y: -0.1, w: 0.112, d: 0.084 },
  { y: 0.02, w: 0.1, d: 0.077 },
  { y: 0.12, w: 0.108, d: 0.084 },
  { y: 0.22, w: 0.13, d: 0.098, n: 2.1 },
  { y: 0.3, w: 0.146, d: 0.1, n: 2.2 },
  { y: 0.375, w: 0.14, d: 0.086, n: 2.1 },
  { y: 0.415, w: 0.085, d: 0.066 },
  { y: 0.44, w: 0.052, d: 0.053 },
]
const gamFace: Face = {
  rings: headRings(0.074, 0.093, 0.24, 0.058, 0.009),
  eye: [0.0322, 0.119, 0.0182],
  skin: G.skin,
  dents: [
    [0.033, 0.12, 0.0195, 0.013, -0.0115],
    [0.031, 0.142, 0.023, 0.007, 0.004],
    [0, 0.121, 0.007, 0.02, 0.0055],
    [0, 0.097, 0.007, 0.015, 0.009],
    [0, 0.081, 0.0095, 0.0075, 0.0155],
    [0.0105, 0.0775, 0.0055, 0.005, 0.0055],
    [0, 0.069, 0.011, 0.004, -0.004],
    [0.047, 0.094, 0.018, 0.013, 0.006],
    [0, 0.0555, 0.016, 0.005, 0.0068],
    [0, 0.0435, 0.0145, 0.0055, 0.008],
    [0, 0.034, 0.014, 0.004, -0.0025],
    [0, 0.013, 0.014, 0.01, 0.006],
    [0.045, 0.058, 0.012, 0.02, -0.004],
  ],
  paint(x, y, z, a, b) {
    lipPaint(0.0495, 0.021, 0x2f5f49, 0.8)(x, y, z, a, b)
    // Dark liner around the eyes and two war stripes on each cheek.
    const ax = Math.abs(x)
    b.lerp(new T.Color(0x16382f), bell(ax, 0.036, 0.021) * bell(y, 0.121, 0.0125) * 0.6)
  },
}
function gamDraw(part: Part, c: Clay, s: number) {
  if (part === 'hips') {
    loft(
      c,
      [
        { y: -0.08, w: 0.112, d: 0.09 },
        { y: -0.015, w: 0.138, d: 0.102 },
        { y: 0.05, w: 0.126, d: 0.094 },
        { y: 0.12, w: 0.104, d: 0.08 },
      ],
      { color: G.cloth, ...cloth, round: [0.6, 0.2] },
    )
    band(c, 0.07, 0.128, 0.098, 0.05, 0x3b2a26)
    band(c, 0.03, 0.137, 0.105, 0.02, G.bronze, brass)
    c.at(0, 0.055, -0.108, 0, 0, 0, () =>
      loft(
        c,
        [
          { y: -0.034, w: 0.014, d: 0.006 },
          { y: 0, w: 0.036, d: 0.013 },
          { y: 0.034, w: 0.022, d: 0.007 },
        ],
        { color: G.bronze, ...brass, round: [1, 1] },
      ),
    )
    c.gem(0x7dffb0, 0, 0.055, -0.121, 0.022, 0.028, 0.014, { glow: 0.9 })
    pouch(c, 0.115, 0.03, 0.05, -1.9, 0.05, 0.06, 0x3b2a26)
  } else if (part === 'skirt') {
    // Split sash: a long panel over one thigh and a short one over the other.
    const long = s < 0
    loft(
      c,
      [
        { y: 0.05, w: 0.134, d: 0.102 },
        { y: -0.1, w: 0.15, d: 0.116 },
        { y: long ? -0.3 : -0.18, w: 0.166, d: 0.134 },
        { y: long ? -0.48 : -0.25, w: 0.176, d: 0.146 },
      ],
      {
        color: (a, y) =>
          y < (long ? -0.45 : -0.225) ? G.bronze : shade(G.plum, 0.9 + Math.sin(a * 14) * 0.14),
        ...cloth,
        open: long ? [4.55, 5.95] : [0.5, 1.9],
        seg: 14,
        thick: 0.009,
        bump: (a, y) => Math.sin(a * 14) * 0.004 * Math.min(1, -y * 5),
      },
    )
  } else if (part === 'chest') {
    loft(c, gamBody, {
      color: G.skin,
      rough: 0.5,
      seg: 32,
      bump: (a, y) =>
        bell(y, 0.265, 0.045) * (lump(a, 0.42, 0.34) + lump(a, -0.42, 0.34)) * 0.026 +
        bell(y, 0.06, 0.09) * (lump(a, 0.22, 0.15) + lump(a, -0.22, 0.15)) * 0.003,
    })
    loft(
      c,
      [
        { y: 0.4, w: 0.052, d: 0.052, z: 0.006 },
        { y: 0.45, w: 0.043, d: 0.047, z: 0.004 },
        { y: 0.5, w: 0.042, d: 0.047, z: 0 },
      ],
      { color: G.skin, rough: 0.5 },
    )
    for (const k of [-1, 1])
      sweep(
        c,
        [
          [k * 0.03, 0.435, 0.012],
          [k * 0.09, 0.41, 0.006],
          [k * 0.172, 0.39, 0],
        ],
        [0.026, 0.036, 0.043],
        G.skin,
        { rough: 0.5, seg: 12 },
      )
    // Fitted armour bodice with a deep plum centre.
    const suit = grow(gamBody.slice(0, 6), 0.007)
    loft(c, [...suit.slice(0, 5), { ...suit[4], y: 0.335, w: 0.146, d: 0.1 }], {
      color: (a, y) => (Math.min(a, 6.283 - a) < 0.42 - y * 0.35 ? G.plum : G.cloth),
      rough: 0.6,
      seg: 44,
      bump: (a, y) => bell(y, 0.265, 0.045) * (lump(a, 0.42, 0.34) + lump(a, -0.42, 0.34)) * 0.028,
    })
    for (const k of [-1, 1]) {
      strap(
        c,
        suit,
        [
          [k * 0.5, -0.08],
          [k * 0.36, 0.1],
          [k * 0.52, 0.2],
        ],
        0.011,
        G.bronze,
        { ...brass, off: 0.004 },
      )
      sweep(
        c,
        [
          [k * 0.075, 0.33, -0.098],
          [k * 0.082, 0.385, -0.066],
          [k * 0.076, 0.41, 0.0],
          [k * 0.07, 0.36, 0.08],
        ],
        [0.012, 0.013, 0.013, 0.012],
        0x3b2a26,
        { ...leather, flat: 0.5, up: [1, 0, 0] },
      )
    }
    for (let i = 0; i < 3; i++)
      strap(
        c,
        suit,
        [
          [-0.3 + i * 0.02, 0.02 + i * 0.05],
          [0.3 - i * 0.02, 0.02 + i * 0.05],
        ],
        0.009,
        0x16131c,
        { off: 0.005 },
      )
    // Neck guard and a scabbard on the back.
    band(c, 0.452, 0.05, 0.053, 0.026, G.bronze, brass, 0.004)
    c.at(0.02, 0.2, 0.125, 0, 0, 0.62, () =>
      c
        .box(0x2b2126, 0, 0, 0, 0.07, 0.56, 0.026, { ...leather, bevel: 0.012 })
        .box(G.bronze, 0, 0.25, 0, 0.082, 0.05, 0.034, { ...brass, bevel: 0.008 })
        .box(G.bronze, 0, -0.26, 0, 0.078, 0.06, 0.034, { ...brass, bevel: 0.012 }),
    )
  } else if (part === 'head') {
    skull(c, gamFace)
    for (const k of [-1, 1]) {
      mark(
        c,
        gamFace,
        [
          [k * 0.03, 0.098],
          [k * 0.044, 0.091],
          [k * 0.06, 0.086],
        ],
        0.0065,
        G.mark,
      )
      mark(
        c,
        gamFace,
        [
          [k * 0.031, 0.086],
          [k * 0.043, 0.078],
          [k * 0.056, 0.073],
        ],
        0.0055,
        G.mark,
      )
    }
    mark(
      c,
      gamFace,
      [
        [0, 0.186],
        [0, 0.166],
        [0, 0.148],
      ],
      0.0065,
      G.mark,
    )
    mark(
      c,
      gamFace,
      [
        [0, 0.034],
        [0, 0.02],
        [0, 0.008],
      ],
      0.005,
      G.mark,
    )
    ear(c, 0.073, 0.106, G.skin, 0.03)
    // Undercut sides, long hair pulled into a high knot.
    loft(
      c,
      [
        { y: 0.095, w: 0.069, d: 0.055, z: 0.043 },
        { y: 0.14, w: 0.0775, d: 0.076, z: 0.026 },
        { y: 0.18, w: 0.0768, d: 0.0885, z: 0.0105 },
        { y: 0.212, w: 0.063, d: 0.0775, z: 0.011 },
        { y: 0.234, w: 0.038, d: 0.046, z: 0.011 },
      ],
      { color: 0x6d7a78, rough: 0.8, seg: 30, round: [0.4, 0.4] },
    )
    for (let i = 0; i < 15; i++) {
      const u = i / 7 - 1,
        q = Math.abs(u)
      sweep(
        c,
        [
          scalp(gamFace, u * 0.92, 0.42 + q * 0.16 + (i % 2) * 0.03, 0.001),
          scalp(gamFace, u * 0.9, 0.72, 0.012 - q * 0.004),
          scalp(gamFace, u * 0.72, 1.15, 0.012),
          scalp(gamFace, u * 0.42, 1.6, 0.014),
          [u * 0.012, 0.268, 0.05],
        ],
        [0.007, 0.0125, 0.0135, 0.0115, 0.008],
        shade(G.hair, 0.84 + (i % 3) * 0.08),
        { rough: 0.45, flat: 0.62, sub: 5 },
      )
    }
    band(c, 0.272, 0.026, 0.026, 0.022, G.bronze, brass, 0.054)
    c.at(0, 0.0, 0, 0, 0, 0, () => {
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9,
          r = i ? 0.013 : 0
        sweep(
          c,
          [
            [Math.cos(a) * r, 0.28, 0.054 + Math.sin(a) * r],
            [Math.cos(a) * r * 2.4, 0.318, 0.088 + Math.sin(a) * r],
            [Math.cos(a) * r * 2.4, 0.25, 0.15 + Math.sin(a) * r],
            [Math.cos(a) * r * 1.7, 0.11, 0.152 + Math.sin(a) * r],
            [Math.cos(a) * r * 0.6, 0.0 - i * 0.008, 0.128],
          ],
          [0.013, 0.02, 0.021, 0.016, 0.003],
          (t) => blend(shade(G.hair, 0.88 + (i % 3) * 0.07), 0x3f8f86, Math.max(0, t - 0.55) * 2),
          { rough: 0.45 },
        )
      }
    })
    for (const k of [-1, 1])
      sweep(
        c,
        [
          [k * 0.066, 0.178, -0.045],
          [k * 0.077, 0.13, -0.036],
          [k * 0.075, 0.07, -0.036],
          [k * 0.069, 0.03, -0.046],
        ],
        [0.008, 0.009, 0.007, 0.002],
        G.hair,
        { rough: 0.45, flat: 0.6, up: [1, 0, 0] },
      )
    for (let i = 0; i < 3; i++)
      c.ring(G.bronze, 0.081, 0.115 + i * 0.012, 0.018, 0.006, 0.0014, { ...brass, rot: [0, 0.5, 0] })
  } else if (part === 'armUp') {
    loft(
      c,
      [
        { y: -0.28, w: 0.034, d: 0.037 },
        { y: -0.17, w: 0.043, d: 0.047 },
        { y: -0.06, w: 0.047, d: 0.052 },
        { y: 0, w: 0.048, d: 0.053 },
      ],
      {
        color: (_a, y) => (Math.abs(y + 0.19) < 0.006 || Math.abs(y + 0.205) < 0.004 ? G.mark : G.skin),
        rough: 0.5,
        sub: 8,
        round: [0.9, 0.9],
      },
    )
    if (s < 0)
      for (let i = 0; i < 3; i++)
        c.at(-0.012 - i * 0.007, 0.028 - i * 0.045, 0, 0, 0, 0.42 + i * 0.12, () =>
          loft(
            c,
            [
              { y: -0.035, w: 0.066 - i * 0.004, d: 0.074 - i * 0.004 },
              { y: 0.0, w: 0.062 - i * 0.004, d: 0.07 - i * 0.004 },
              { y: 0.024, w: 0.04, d: 0.05 },
            ],
            {
              color: (_a, y) => (y < -0.026 ? shade(G.bronze, 1.25) : G.bronze),
              ...brass,
              round: [0.1, 0.35],
              sub: 5,
            },
          ),
        )
    else band(c, -0.13, 0.049, 0.053, 0.026, G.bronze, brass)
  } else if (part === 'armLow') {
    loft(
      c,
      [
        { y: -0.2, w: 0.028, d: 0.031 },
        { y: -0.09, w: 0.036, d: 0.041 },
        { y: 0, w: 0.035, d: 0.038 },
      ],
      { color: G.skin, rough: 0.5, round: [0.3, 0.9] },
    )
    // Wrapped bracer.
    loft(
      c,
      [
        { y: -0.195, w: 0.036, d: 0.038 },
        { y: -0.12, w: 0.043, d: 0.047 },
        { y: -0.05, w: 0.043, d: 0.047 },
      ],
      { color: 0x3b2a26, ...leather, seg: 20 },
    )
    for (let i = 0; i < 4; i++)
      c.at(0, -0.07 - i * 0.032, 0, 0.12 * (i % 2 ? 1 : -1), 0, 0, () =>
        band(c, 0, 0.046 - i * 0.0015, 0.05 - i * 0.0015, 0.012, G.wrap, cloth),
      )
    loft(
      c,
      [
        { y: -0.185, w: 0.018, d: 0.01 },
        { y: -0.11, w: 0.028, d: 0.013 },
        { y: -0.045, w: 0.02, d: 0.01 },
      ],
      { color: G.bronze, ...brass, round: [1, 1] },
      [s * 0.044, 0, 0],
      [0, s * -1.5708, 0],
    )
    fist(c, s, 0.82, -0.239, G.skin)
  } else if (part === 'legUp') {
    loft(
      c,
      [
        { y: -0.44, w: 0.052, d: 0.056 },
        { y: -0.3, w: 0.064, d: 0.071 },
        { y: -0.12, w: 0.083, d: 0.092 },
        { y: 0.01, w: 0.087, d: 0.096 },
      ],
      { color: G.cloth, rough: 0.75, round: [0.9, 0.6] },
    )
    if (s > 0) {
      band(c, -0.16, 0.082, 0.091, 0.02, 0x3b2a26)
      c.at(0.088, -0.2, 0, 0, 0, 0.05, () =>
        c
          .box(0x3b2a26, 0, 0, 0, 0.02, 0.16, 0.042, { ...leather, bevel: 0.008 })
          .box(G.bronze, 0, 0.1, 0, 0.016, 0.05, 0.02, { ...brass, bevel: 0.004 }),
      )
    } else for (const y of [-0.13, -0.17]) band(c, y, 0.084 + (y + 0.13) * 0.05, 0.093, 0.013, G.plum, cloth)
  } else if (part === 'legLow') {
    loft(
      c,
      [
        { y: -0.3, w: 0.042, d: 0.046 },
        { y: -0.12, w: 0.054, d: 0.063, z: 0.008 },
        { y: 0, w: 0.05, d: 0.054 },
      ],
      { color: G.cloth, rough: 0.75, round: [0, 0.9] },
    )
    boot(c, -0.42, 0.88, 0x322a33, 0x14111a, [
      { y: -0.37, w: 0.04, d: 0.05, z: 0.003 },
      { y: -0.3, w: 0.044, d: 0.05, z: 0.003 },
      { y: -0.16, w: 0.058, d: 0.068, z: 0.008 },
      { y: -0.05, w: 0.06, d: 0.068, z: 0.006 },
    ])
    // Bronze greave.
    loft(
      c,
      [
        { y: -0.33, w: 0.03, d: 0.02 },
        { y: -0.2, w: 0.045, d: 0.026 },
        { y: -0.06, w: 0.05, d: 0.026 },
        { y: 0.03, w: 0.026, d: 0.016 },
      ],
      {
        color: (a) => (Math.abs(Math.sin(a)) < 0.16 ? shade(G.bronze, 1.3) : G.bronze),
        ...brass,
        round: [1, 1],
        seg: 24,
      },
      [0, 0, -0.05],
    )
    for (const y of [-0.12, -0.24]) band(c, y, 0.064, 0.072, 0.014, G.wrap, cloth, 0.006)
  }
}

// ---- Daxer ---- Slate giant with pale carved tattoos and a braided beard.
const D = {
  skin: 0x7690a6,
  ink: 0x9ff0e4,
  beard: 0x27323f,
  trouser: 0x4a3b31,
  hide: 0x6b5844,
  iron: 0x6f7886,
  wrap: 0x8b6b4a,
}
const daxBody: Ring[] = [
  { y: -0.12, w: 0.165, d: 0.125 },
  { y: 0.0, w: 0.17, d: 0.13, z: -0.004 },
  { y: 0.12, w: 0.185, d: 0.135, n: 2.2 },
  { y: 0.26, w: 0.232, d: 0.155, n: 2.3 },
  { y: 0.38, w: 0.265, d: 0.165, n: 2.4 },
  { y: 0.47, w: 0.25, d: 0.145, n: 2.2, z: 0.01 },
  { y: 0.53, w: 0.15, d: 0.11, z: 0.012 },
  { y: 0.565, w: 0.095, d: 0.088, z: 0.006 },
]
const daxMuscle = (a: number, y: number) =>
  bell(y, 0.37, 0.07) * (lump(a, 0.45, 0.42) + lump(a, -0.45, 0.42)) * 0.03 -
  bell(y, 0.375, 0.09) * lump(a, 0, 0.09) * 0.014 -
  bell(y, 0.29, 0.018) * (lump(a, 0.45, 0.5) + lump(a, -0.45, 0.5)) * 0.01 +
  (bell(y, 0.03, 0.028) + bell(y, 0.105, 0.028) + bell(y, 0.18, 0.028)) *
    (lump(a, 0.2, 0.17) + lump(a, -0.2, 0.17)) *
    0.011 +
  bell(y, 0.4, 0.09) * (lump(a, 2.5, 0.5) + lump(a, -2.5, 0.5)) * 0.022
const daxFace: Face = {
  rings: headRings(0.087, 0.104, 0.25, 0.085, 0.018),
  eye: [0.0355, 0.122, 0.0158],
  skin: D.skin,
  dents: [
    [0.036, 0.122, 0.021, 0.0125, -0.014],
    [0.03, 0.143, 0.028, 0.0085, 0.013],
    [0, 0.128, 0.011, 0.018, 0.007],
    [0, 0.102, 0.011, 0.018, 0.013],
    [0, 0.084, 0.0165, 0.0095, 0.02],
    [0.017, 0.08, 0.0085, 0.007, 0.011],
    [0, 0.0705, 0.015, 0.004, -0.004],
    [0.052, 0.094, 0.022, 0.014, 0.009],
    [0, 0.058, 0.021, 0.005, 0.005],
    [0, 0.045, 0.019, 0.006, 0.007],
    [0, 0.012, 0.03, 0.013, 0.012],
    [0.055, 0.06, 0.016, 0.02, -0.004],
  ],
  paint(x, y, z, a, b) {
    lipPaint(0.0515, 0.026, 0x5a6f84, 0.7)(x, y, z, a, b)
  },
}
function daxDraw(part: Part, c: Clay, s: number) {
  if (part === 'hips') {
    loft(
      c,
      [
        { y: -0.11, w: 0.155, d: 0.12 },
        { y: -0.03, w: 0.19, d: 0.14 },
        { y: 0.05, w: 0.18, d: 0.135 },
        { y: 0.12, w: 0.168, d: 0.128 },
      ],
      { color: D.trouser, ...cloth, round: [0.6, 0.2] },
    )
    band(c, 0.075, 0.19, 0.147, 0.085, 0x33251c)
    for (let i = 0; i < 9; i++) {
      const a = 0.62 + (i / 8) * 5.04
      c.ball(D.iron, Math.sin(a) * 0.19, 0.075, -Math.cos(a) * 0.147, 0.022, 0.022, 0.022, steel)
    }
    c.at(0, 0.075, -0.155, Math.PI / 2, 0, 0, () =>
      c
        .tube(D.iron, 0, 0, 0, 0.115, 0.026, 0.115, { ...steel, sides: 8 })
        .tube(0x33251c, 0, -0.008, 0, 0.082, 0.026, 0.082, { rough: 0.6, sides: 8 }),
    )
    c.gem(D.ink, 0, 0.075, -0.173, 0.04, 0.04, 0.016, { glow: 0.7 })
  } else if (part === 'skirt') {
    loft(
      c,
      [
        { y: 0.05, w: 0.196, d: 0.152 },
        { y: -0.1, w: 0.232, d: 0.18 },
        { y: -0.27, w: 0.262, d: 0.205 },
      ],
      {
        color: (a, y) => shade(D.hide, y < -0.27 ? 0.65 : 0.92 + Math.sin(a * 11) * 0.1),
        rough: 1,
        open: s > 0 ? [0.72, 2.6] : [3.68, 5.56],
        seg: 20,
        thick: 0.014,
        bump: (a, y) => Math.sin(a * 11) * 0.006 * Math.min(1, -y * 5),
      },
    )
  } else if (part === 'chest') {
    loft(c, daxBody, { color: D.skin, rough: 0.46, seg: 56, sub: 9, bump: daxMuscle })
    // Carved lines over chest and belly.
    const skin = (a: number, y: number) => 0.0035 + daxMuscle(a, y)
    const ink = (path: [number, number][], width: number) => {
      const fine: [number, number][] = []
      for (let i = 0; i < path.length - 1; i++)
        for (let j = 0; j < 5; j++)
          fine.push([
            path[i][0] + ((path[i + 1][0] - path[i][0]) * j) / 5,
            path[i][1] + ((path[i + 1][1] - path[i][1]) * j) / 5,
          ])
      fine.push(path[path.length - 1])
      sweep(
        c,
        fine.map(([a, y]) => on(daxBody, a, y, skin(a, y) - 0.0015)),
        [width * 0.3, width, width, width * 0.3],
        D.ink,
        { rough: 0.4, seg: 6, sub: 1 },
      )
    }
    for (const k of [-1, 1]) {
      ink(
        [
          [k * 0.1, 0.33],
          [k * 0.45, 0.385],
          [k * 0.8, 0.435],
          [k * 1.2, 0.46],
        ],
        0.0055,
      )
      ink(
        [
          [k * 0.16, 0.3],
          [k * 0.5, 0.35],
          [k * 0.86, 0.395],
          [k * 1.24, 0.41],
        ],
        0.0038,
      )
      ink(
        [
          [k * 0.12, 0.09],
          [k * 0.4, 0.06],
          [k * 0.75, 0.09],
        ],
        0.0045,
      )
      ink(
        [
          [k * 0.12, 0.125],
          [k * 0.42, 0.1],
          [k * 0.8, 0.135],
        ],
        0.0032,
      )
      ink(
        [
          [k * 0.55, 0.375],
          [k * 0.62, 0.44],
          [k * 0.5, 0.49],
        ],
        0.0035,
      )
    }
    ink(
      [
        [0, 0.28],
        [0, 0.22],
        [0, 0.15],
      ],
      0.0045,
    )
    loft(
      c,
      [
        { y: 0.5, w: 0.1, d: 0.095, z: 0.014 },
        { y: 0.56, w: 0.078, d: 0.08, z: 0.008 },
        { y: 0.61, w: 0.074, d: 0.078, z: 0.002 },
      ],
      { color: D.skin, rough: 0.46 },
    )
    // Trapezius.
    for (const k of [-1, 1])
      sweep(
        c,
        [
          [k * 0.05, 0.575, 0.03],
          [k * 0.14, 0.535, 0.022],
          [k * 0.24, 0.49, 0.01],
        ],
        [0.036, 0.05, 0.05],
        D.skin,
        { rough: 0.46, seg: 12 },
      )
    // Harness with an iron ring, and a hide mantle on one shoulder.
    strap(
      c,
      daxBody,
      [
        [-0.95, 0.47],
        [-0.3, 0.33],
        [0.35, 0.18],
        [1.1, 0.03],
      ],
      0.05,
      0x33251c,
      { ...leather, off: 0.03 },
    )
    strap(
      c,
      daxBody,
      [
        [-2.2, 0.47],
        [-2.9, 0.32],
        [-3.6, 0.17],
        [-4.5, 0.03],
      ],
      0.05,
      0x33251c,
      { ...leather, off: 0.026 },
    )
    const ring = on(daxBody, -0.05, 0.27, 0.05)
    c.ring(D.iron, ...ring, 0.036, 0.0085, { ...steel, rot: [-0.1, 0, 0] })
    for (let i = 0; i < 48; i++) {
      const row = Math.floor(i / 16),
        a = -2.9 + ((i % 16) / 15) * 2.75 + row * 0.07,
        r = 0.085 + row * 0.03
      sweep(
        c,
        [
          [-0.215 + Math.sin(a) * r * 0.5, 0.6 - row * 0.028, -Math.cos(a) * r * 0.5 + 0.008],
          [-0.255 + Math.sin(a) * r, 0.575 - row * 0.04, -Math.cos(a) * r * 1.15 + 0.008],
          [
            -0.275 + Math.sin(a) * r * 1.28,
            0.5 - row * 0.05 - ((i * 5) % 4) * 0.01,
            -Math.cos(a) * r * 1.35 + 0.008,
          ],
        ],
        [0.022, 0.025, 0.003],
        shade(D.hide, 0.7 + ((i * 7) % 5) * 0.1),
        { rough: 1, seg: 6 },
      )
    }
  } else if (part === 'head') {
    skull(c, daxFace)
    mark(
      c,
      daxFace,
      [
        [0, 0.215],
        [0, 0.185],
        [0, 0.156],
      ],
      0.008,
      D.ink,
    )
    for (const k of [-1, 1]) {
      mark(
        c,
        daxFace,
        [
          [k * 0.028, 0.212],
          [k * 0.036, 0.19],
          [k * 0.03, 0.166],
        ],
        0.0065,
        D.ink,
      )
      mark(
        c,
        daxFace,
        [
          [k * 0.03, 0.093],
          [k * 0.05, 0.084],
          [k * 0.068, 0.086],
        ],
        0.0065,
        D.ink,
      )
      mark(
        c,
        daxFace,
        [
          [k * 0.036, 0.081],
          [k * 0.05, 0.074],
          [k * 0.064, 0.074],
        ],
        0.0045,
        D.ink,
      )
    }
    ear(c, 0.087, 0.106, D.skin)
    // Ridge of short hair, brow studs and a braided beard with rings.
    for (let i = 0; i < 9; i++) {
      const a = -0.75 + i * 0.32
      const y = 0.15 + Math.cos(a) * 0.1,
        z = Math.sin(a) * 0.1 + 0.004
      sweep(
        c,
        [
          [0, y - 0.012, z],
          [0, y + Math.cos(a) * 0.034, z + Math.sin(a) * 0.034 + 0.016],
        ],
        [0.0165, 0.007],
        shade(D.beard, 0.9 + (i % 2) * 0.25),
        { rough: 0.8, flat: 0.9, seg: 8 },
      )
    }
    for (let i = 0; i < 17; i++) {
      const u = i / 16 - 0.5,
        x = u * 0.158,
        z = -0.096 + u * u * 0.27,
        long = 0.075 - Math.abs(u) * 0.05
      sweep(
        c,
        [
          [x, 0.036 + Math.abs(u) * 0.085, z + 0.004],
          [x * 0.94, 0.006 + Math.abs(u) * 0.05, z - 0.018 + Math.abs(u) * 0.012],
          [x * 0.6, -0.022 - long, z - 0.006 + Math.abs(u) * 0.03],
        ],
        [0.0135, 0.0175, 0.005],
        shade(D.beard, 0.85 + (i % 3) * 0.2),
        { rough: 0.85, seg: 7 },
      )
    }
    for (const k of [-1, 1]) {
      sweep(
        c,
        [
          [k * 0.004, 0.069, -0.121],
          [k * 0.026, 0.063, -0.114],
          [k * 0.043, 0.038, -0.098],
          [k * 0.046, 0.008, -0.094],
        ],
        [0.0065, 0.0095, 0.008, 0.003],
        shade(D.beard, 1.15),
        { rough: 0.85 },
      )
      sweep(
        c,
        [
          [k * 0.022, -0.045, -0.102],
          [k * 0.025, -0.1, -0.1],
          [k * 0.02, -0.15, -0.095],
        ],
        [0.0165, 0.014, 0.005],
        D.beard,
        { rough: 0.85 },
      )
      for (const y of [-0.075, -0.118]) band(c, y, 0.0165, 0.0165, 0.013, 0xc9a14a, brass, -0.1, k * 0.0245)
      c.ring(0xc9a14a, k * 0.095, 0.088, 0.012, 0.012, 0.0025, { ...brass, rot: [0, 1.2, 0] })
    }
  } else if (part === 'armUp') {
    loft(
      c,
      [
        { y: -0.33, w: 0.066, d: 0.071 },
        { y: -0.24, w: 0.083, d: 0.093 },
        { y: -0.14, w: 0.094, d: 0.107, z: -0.006 },
        { y: -0.03, w: 0.103, d: 0.115 },
        { y: 0.03, w: 0.092, d: 0.104 },
      ],
      {
        color: D.skin,
        rough: 0.46,
        seg: 32,
        sub: 6,
        round: [0.9, 0.85],
        bump: (a, y) =>
          -bell(y, -0.105, 0.022) * Math.max(0, Math.sin(a) * s) * 0.012 +
          bell(y, -0.19, 0.06) * lump(a, 0, 0.7) * 0.012,
      },
    )
    band(c, -0.105, 0.1, 0.113, 0.028, 0x33251c)
    for (const [y, r] of [
      [-0.185, 0.0052],
      [-0.212, 0.0036],
    ])
      sweep(
        c,
        Array.from({ length: 25 }, (_, i) => {
          const a = (i / 24) * 6.283,
            f = 1 + (y + 0.24) * 0.1
          return [
            Math.sin(a) * 0.0905 * f,
            y + (i % 4 === 2 ? 0.02 : i % 4 ? 0.01 : 0),
            -Math.cos(a) * 0.1025 * f - 0.002 - Math.max(0, Math.cos(a)) * 0.009,
          ] as [number, number, number]
        }),
        [r, r],
        D.ink,
        { rough: 0.4, seg: 6, sub: 1 },
      )
    if (s > 0)
      c.at(0.02, 0.045, 0, 0, 0, -0.35, () =>
        loft(
          c,
          [
            { y: -0.06, w: 0.112, d: 0.125 },
            { y: 0.0, w: 0.106, d: 0.12 },
            { y: 0.045, w: 0.07, d: 0.085 },
          ],
          { color: (_a, y) => (y < -0.045 ? 0x8b94a3 : D.iron), ...steel, round: [0.1, 0.4], sub: 5 },
        ),
      ).cone(0x8b94a3, 0.075, 0.11, 0, 0.04, 0.075, 0.04, { ...steel, rot: [0, 0, -0.6] })
  } else if (part === 'armLow') {
    loft(
      c,
      [
        { y: -0.24, w: 0.052, d: 0.058 },
        { y: -0.12, w: 0.074, d: 0.083 },
        { y: 0, w: 0.069, d: 0.074 },
      ],
      { color: D.skin, rough: 0.46, round: [0.3, 0.9] },
    )
    loft(
      c,
      [
        { y: -0.245, w: 0.064, d: 0.069 },
        { y: -0.15, w: 0.08, d: 0.088 },
        { y: -0.09, w: 0.082, d: 0.09 },
      ],
      { color: 0x33251c, ...leather, seg: 24 },
    )
    for (const y of [-0.11, -0.165, -0.22])
      band(c, y, 0.088 + (y + 0.11) * 0.14, 0.096 + (y + 0.11) * 0.14, 0.02, D.iron, steel)
    fist(c, s, 1.32, -0.285, D.skin)
    for (let i = 0; i < 3; i++)
      c.at(0, -0.225, -0.02, 0, 0, 0, () => band(c, -i * 0.012, 0.043, 0.047, 0.011, D.wrap, cloth))
  } else if (part === 'legUp') {
    loft(
      c,
      [
        { y: -0.46, w: 0.078, d: 0.084 },
        { y: -0.3, w: 0.096, d: 0.105 },
        { y: -0.12, w: 0.114, d: 0.127 },
        { y: 0.01, w: 0.112, d: 0.126 },
      ],
      {
        color: D.trouser,
        ...cloth,
        round: [0.9, 0.6],
        bump: (a, y) => Math.sin(y * 48 + Math.cos(a) * 1.5) * 0.003 * bell(y, -0.42, 0.12),
      },
    )
  } else if (part === 'legLow') {
    loft(
      c,
      [
        { y: -0.3, w: 0.066, d: 0.072 },
        { y: -0.12, w: 0.082, d: 0.094, z: 0.01 },
        { y: 0, w: 0.076, d: 0.082 },
      ],
      { color: D.trouser, ...cloth, round: [0, 0.9] },
    )
    boot(
      c,
      -0.45,
      1.32,
      0x33251c,
      0x15110d,
      [
        { y: -0.39, w: 0.062, d: 0.078, z: 0.005 },
        { y: -0.3, w: 0.07, d: 0.08, z: 0.006 },
        { y: -0.17, w: 0.09, d: 0.103, z: 0.01 },
        { y: -0.12, w: 0.094, d: 0.108, z: 0.01 },
      ],
      { cap: D.iron },
    )
    for (let i = 0; i < 26; i++) {
      const a = i * 0.2417,
        j = ((i * 5) % 4) * 0.007
      sweep(
        c,
        [
          [Math.sin(a) * 0.086, -0.105, -Math.cos(a) * 0.1 + 0.01],
          [Math.sin(a) * 0.1, -0.13, -Math.cos(a) * 0.114 + 0.01],
          [Math.sin(a) * 0.097, -0.175 - j, -Math.cos(a) * 0.111 + 0.01],
        ],
        [0.0135, 0.0155, 0.002],
        shade(D.hide, 0.8 + (i % 3) * 0.12),
        { rough: 1, seg: 6 },
      )
    }
    c.at(0, 0.0, -0.075, 0, 0, 0, () =>
      loft(
        c,
        [
          { y: -0.07, w: 0.045, d: 0.018 },
          { y: 0, w: 0.064, d: 0.03 },
          { y: 0.06, w: 0.044, d: 0.016 },
        ],
        { color: D.iron, ...steel, round: [0.8, 0.8] },
      ),
    )
  }
}

// ---- Rocky ---- Small red-furred engineer with a striped tail.
const R = { fur: 0xb5562a, dark: 0x4a2419, cream: 0xf1e2c8, suit: 0x3f6f73, strap: 0x3a2c25, tool: 0xe0a13a }
const rockBody: Ring[] = [
  { y: -0.08, w: 0.098, d: 0.086 },
  { y: 0.0, w: 0.114, d: 0.102, z: -0.006 },
  { y: 0.08, w: 0.114, d: 0.1, z: -0.006 },
  { y: 0.17, w: 0.106, d: 0.09 },
  { y: 0.24, w: 0.092, d: 0.076 },
  { y: 0.275, w: 0.06, d: 0.056 },
]
const rockFace: Face = {
  rings: [
    { y: -0.005, w: 0.045, d: 0.05, z: 0.0 },
    { y: 0.01, w: 0.072, d: 0.076, z: -0.004 },
    { y: 0.04, w: 0.1, d: 0.092, z: 0.0 },
    { y: 0.075, w: 0.114, d: 0.098, z: 0.002 },
    { y: 0.115, w: 0.11, d: 0.096, z: 0.004 },
    { y: 0.15, w: 0.096, d: 0.086, z: 0.006 },
    { y: 0.18, w: 0.066, d: 0.062, z: 0.008 },
    { y: 0.198, w: 0.03, d: 0.03, z: 0.01 },
    { y: 0.203, w: 0.003, d: 0.003, z: 0.01 },
  ],
  eye: [0.043, 0.095, 0.023],
  skin: R.fur,
  rough: 0.95,
  seg: 64,
  dents: [
    [0.044, 0.095, 0.024, 0.018, -0.012],
    [0, 0.058, 0.03, 0.022, 0.05],
    [0, 0.062, 0.018, 0.014, 0.022],
    [0, 0.036, 0.022, 0.01, 0.01],
    [0.08, 0.05, 0.022, 0.024, 0.008],
    [0.036, 0.12, 0.02, 0.008, 0.005],
  ],
  paint(x, y, z, _a, b) {
    const ax = Math.abs(x)
    if (z > 0.03) return
    // Cream muzzle, cheeks and brow spots, with dark tear lines.
    const muzzle = Math.exp(-((x / 0.04) ** 4) - ((y - 0.045) / 0.032) ** 4),
      cheek = bell(ax, 0.092, 0.024) * bell(y, 0.055, 0.024),
      spot = bell(ax, 0.038, 0.017) * bell(y, 0.127, 0.009)
    b.lerp(
      new T.Color(R.dark),
      bell(ax, 0.056 + (0.09 - y) * 0.25, 0.012) * (y < 0.092 && y > 0.01 ? 0.85 : 0) +
        bell(ax, 0.045, 0.026) * bell(y, 0.095, 0.02) * 0.6,
    )
    b.lerp(new T.Color(R.cream), Math.min(1, Math.max(muzzle, cheek * 1.2, spot * 1.2)))
  },
}
const tuft = (
  c: Clay,
  at: [number, number, number],
  to: [number, number, number],
  r: number,
  color: number,
) =>
  sweep(
    c,
    [at, [(at[0] + to[0]) / 2, (at[1] + to[1]) / 2, (at[2] + to[2]) / 2], to],
    [r, r * 0.85, r * 0.1],
    color,
    { rough: 1, seg: 6, sub: 2 },
  )
function rockDraw(part: Part, c: Clay, s: number) {
  if (part === 'hips') {
    loft(
      c,
      [
        { y: -0.055, w: 0.088, d: 0.08 },
        { y: 0.0, w: 0.112, d: 0.102 },
        { y: 0.06, w: 0.112, d: 0.1 },
      ],
      { color: R.suit, ...cloth, round: [0.7, 0.3] },
    )
    band(c, 0.058, 0.121, 0.11, 0.03, R.strap)
    buckle(c, 0, 0.058, -0.114, 0.036, 0.028)
    pouch(c, -0.092, 0.05, -0.068, 0.9, 0.044, 0.05, 0x5a4231)
    pouch(c, 0.092, 0.05, -0.068, -0.9, 0.044, 0.05, 0x5a4231)
    // Wrench through the belt.
    c.at(0.118, 0.02, 0.03, 0.15, 0, 0.12, () =>
      c
        .box(0xaab2bf, 0, 0, 0, 0.012, 0.13, 0.018, { ...steel, bevel: 0.004 })
        .ring(0xaab2bf, 0, 0.074, 0, 0.015, 0.006, { ...steel, rot: [0, Math.PI / 2, 0] }),
    )
  } else if (part === 'chest') {
    loft(c, rockBody, { color: R.fur, rough: 1, seg: 26, bump: (a, y) => Math.sin(a * 13 + y * 60) * 0.0022 })
    // Cream bib of fur and overalls with a big pocket.
    for (let i = 0; i < 9; i++)
      tuft(
        c,
        [(i / 8 - 0.5) * 0.1, 0.252, -0.062],
        [(i / 8 - 0.5) * 0.112, 0.2 - (i % 2) * 0.014, -0.094],
        0.013,
        shade(R.cream, 0.92 + (i % 2) * 0.08),
      )
    const suit = grow(rockBody.slice(0, 4), 0.008)
    loft(c, [...suit.slice(0, 3), { ...suit[3], y: 0.115 }], {
      color: (a, y) => (y > 0.1 ? shade(R.suit, 0.7) : R.suit),
      ...cloth,
      seg: 28,
      sub: 5,
    })
    loft(
      c,
      [
        { y: 0.09, w: 0.066, d: 0.012 },
        { y: 0.185, w: 0.058, d: 0.012 },
      ],
      { color: (_a, y) => (y > 0.175 ? shade(R.suit, 0.7) : R.suit), ...cloth, round: [0, 0.6] },
      [0, 0, -0.1],
    )
    c.box(shade(R.suit, 0.82), 0, 0.135, -0.114, 0.074, 0.05, 0.012, { ...cloth, bevel: 0.005 })
    for (const [x, col0] of [
      [-0.02, R.tool],
      [0.0, 0xd6533b],
      [0.018, 0xaab2bf],
    ])
      c.tube(col0, x, 0.168, -0.113, 0.009, 0.044, 0.009, { rough: 0.4 })
    for (const k of [-1, 1]) {
      sweep(
        c,
        [
          [k * 0.05, 0.18, -0.104],
          [k * 0.064, 0.244, -0.066],
          [k * 0.062, 0.26, 0.0],
          [k * 0.05, 0.2, 0.084],
          [k * 0.03, 0.11, 0.108],
        ],
        [0.011, 0.012, 0.012, 0.012, 0.011],
        shade(R.suit, 0.75),
        { ...cloth, flat: 0.4, up: [1, 0, 0] },
      )
      c.ball(0xc9a14a, k * 0.05, 0.178, -0.114, 0.018, 0.018, 0.01, brass)
    }
    // Backpack generator.
    c.box(0x545b66, 0, 0.14, 0.126, 0.11, 0.13, 0.055, { ...steel, bevel: 0.014 })
      .tube(R.tool, -0.03, 0.14, 0.162, 0.034, 0.1, 0.034, { rough: 0.4, metal: 0.4 })
      .tube(R.tool, 0.03, 0.14, 0.162, 0.034, 0.1, 0.034, { rough: 0.4, metal: 0.4 })
    c.box(0x7dffb0, 0, 0.19, 0.156, 0.02, 0.012, 0.01, { glow: 2 })
      .limb(0x2c2f36, [0.045, 0.2, 0.12], [0.06, 0.3, 0.13], 0.003)
      .ball(0xff5a3a, 0.06, 0.305, 0.13, 0.014, 0.014, 0.014, { glow: 1.6 })
  } else if (part === 'head') {
    skull(c, rockFace)
    c.ball(0x1c1210, 0, 0.066, -0.166, 0.03, 0.021, 0.02, { rough: 0.18 })
    for (const k of [-1, 1]) {
      // Big ears with cream lining and tufts.
      c.at(k * 0.074, 0.158, 0.008, 0.08, k * -0.35, k * -0.5, () => {
        loft(
          c,
          [
            { y: -0.014, w: 0.042, d: 0.02 },
            { y: 0.025, w: 0.045, d: 0.021 },
            { y: 0.064, w: 0.028, d: 0.014 },
            { y: 0.09, w: 0.006, d: 0.005 },
          ],
          {
            color: (a) => (Math.cos(a) > 0.35 ? R.cream : R.fur),
            rough: 1,
            seg: 22,
            round: [0.5, 1],
            bump: (a) => -(Math.max(0, Math.cos(a)) ** 2) * 0.013,
          },
        )
        for (let i = 0; i < 3; i++)
          tuft(c, [(i - 1) * 0.012, 0.0, -0.01], [(i - 1) * 0.014, 0.03, -0.017], 0.007, R.cream)
      })
      for (let i = 0; i < 4; i++)
        tuft(
          c,
          [k * 0.1, 0.082 - i * 0.018, -0.02],
          [k * (0.142 - i * 0.006), 0.056 - i * 0.022, -0.006],
          0.016,
          i % 2 ? R.cream : shade(R.cream, 0.86),
        )
      for (let i = 0; i < 3; i++)
        c.limb(
          0xf6efe0,
          [k * 0.03, 0.05 - i * 0.006, -0.14],
          [k * (0.088 + i * 0.004), 0.058 - i * 0.02, -0.146],
          0.0009,
          0.0004,
        )
    }
    for (let i = 0; i < 5; i++)
      tuft(
        c,
        [(i - 2) * 0.014, 0.194, -0.01],
        [(i - 2) * 0.021, 0.232 - Math.abs(i - 2) * 0.009, 0.026],
        0.013,
        shade(R.fur, 0.85 + (i % 2) * 0.2),
      )
    // Welding goggles on the forehead.
    c.at(0, 0.146, 0.004, 0.1, 0, 0, () => band(c, 0, 0.1, 0.0905, 0.014, R.strap))
    for (const k of [-1, 1])
      c.at(k * 0.03, 0.154, -0.092, -0.42, k * -0.22, 0, () =>
        c
          .tube(0x545b66, 0, 0, 0, 0.05, 0.026, 0.05, { ...steel, rot: [Math.PI / 2, 0, 0] })
          .ball(0x67e8d8, 0, 0, -0.011, 0.038, 0.038, 0.012, { rough: 0.08, glow: 0.3 }),
      )
  } else if (part === 'armUp') {
    loft(
      c,
      [
        { y: -0.155, w: 0.028, d: 0.03 },
        { y: -0.07, w: 0.034, d: 0.037 },
        { y: 0, w: 0.038, d: 0.041 },
      ],
      { color: R.fur, rough: 1, round: [0.9, 0.9], bump: (a, y) => Math.sin(a * 7 + y * 120) * 0.0018 },
    )
  } else if (part === 'armLow') {
    loft(
      c,
      [
        { y: -0.12, w: 0.027, d: 0.029 },
        { y: -0.05, w: 0.032, d: 0.034 },
        { y: 0, w: 0.029, d: 0.031 },
      ],
      {
        color: (_a, y) => (y < -0.075 ? R.dark : R.fur),
        rough: 1,
        sub: 5,
        round: [0.5, 0.9],
        bump: (a, y) => Math.sin(a * 7 + y * 120) * 0.0018,
      },
    )
    band(c, -0.075, 0.035, 0.037, 0.02, R.strap)
    fist(c, s, 0.62, -0.138, R.dark, { rough: 0.9, claws: 0xe9dcc4 })
    if (s < 0)
      c.at(-0.034, -0.05, 0, 0, 0, 0, () =>
        c
          .box(0x2c2f36, 0, 0, 0, 0.012, 0.034, 0.04, { rough: 0.4, bevel: 0.004 })
          .box(0x7dffb0, -0.006, 0, 0, 0.003, 0.02, 0.026, { glow: 1.5 }),
      )
  } else if (part === 'legUp')
    loft(
      c,
      [
        { y: -0.145, w: 0.042, d: 0.046 },
        { y: -0.05, w: 0.054, d: 0.06 },
        { y: 0.01, w: 0.057, d: 0.064 },
      ],
      { color: R.suit, ...cloth, round: [0.9, 0.6] },
    )
  else if (part === 'legLow') {
    loft(
      c,
      [
        { y: -0.09, w: 0.033, d: 0.036 },
        { y: 0, w: 0.041, d: 0.045 },
      ],
      { color: R.suit, ...cloth, round: [0.3, 0.9] },
    )
    band(c, -0.075, 0.041, 0.045, 0.018, shade(R.suit, 0.7), cloth)
    boot(
      c,
      -0.14,
      0.72,
      R.strap,
      0x15110d,
      [
        { y: -0.1, w: 0.033, d: 0.038 },
        { y: -0.065, w: 0.038, d: 0.042 },
      ],
      { cap: 0x7a6248 },
    )
  } else if (part === 'tail') {
    const path: [number, number, number][] = [
      [0, 0, 0],
      [0, 0.03, 0.09],
      [0, 0.12, 0.17],
      [0, 0.25, 0.2],
      [0, 0.36, 0.17],
    ]
    sweep(
      c,
      path,
      [0.028, 0.05, 0.066, 0.066, 0.03],
      (t) => (Math.floor(t * 9) % 2 ? R.fur : t > 0.86 ? R.dark : shade(R.cream, 0.82)),
      { rough: 1, seg: 16, sub: 9 },
    )
    for (let i = 0; i < 26; i++) {
      const t = 0.2 + (i / 26) * 0.72,
        q = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p))).getPoint(t),
        a = i * 2.4,
        r = 0.05 + Math.sin(t * Math.PI) * 0.012
      tuft(
        c,
        [q.x + Math.cos(a) * r * 0.85, q.y, q.z + Math.sin(a) * r * 0.85],
        [q.x + Math.cos(a) * (r + 0.026), q.y + 0.032, q.z + Math.sin(a) * (r + 0.026)],
        0.018,
        Math.floor(t * 9) % 2 ? shade(R.fur, 0.9) : shade(R.cream, 0.78),
      )
    }
  }
}

// ---- Root ---- Tall tree walker, moss on the shoulders and a seed of light in the chest.
const B = { bark: 0x7a5a3c, deep: 0x4a3324, moss: 0x6b8a34, leaf: 0x8fb544, sap: 0xffb84a }
const rootBody: Ring[] = [
  { y: -0.12, w: 0.115, d: 0.09 },
  { y: 0.0, w: 0.102, d: 0.082 },
  { y: 0.14, w: 0.118, d: 0.095 },
  { y: 0.3, w: 0.165, d: 0.12, n: 2.2 },
  { y: 0.44, w: 0.198, d: 0.125, n: 2.3 },
  { y: 0.52, w: 0.17, d: 0.105 },
  { y: 0.58, w: 0.09, d: 0.078 },
  { y: 0.61, w: 0.064, d: 0.062 },
]
const grain = (a: number, y: number) =>
  Math.sin(a * 9 + Math.sin(y * 13) * 1.6) * 0.6 + Math.sin(a * 17 - y * 21) * 0.4
const barkPaint = (a: number, y: number) =>
  shade(blend(B.bark, B.deep, Math.max(0, -grain(a, y)) * 0.85), 1 + Math.max(0, grain(a, y)) * 0.16)
const rootFace: Face = {
  rings: headRings(0.077, 0.09, 0.29, 0.066, 0.012).map((q) => ({ ...q, w: q.w * (q.y > 0.2 ? 0.94 : 1) })),
  eye: [0.0345, 0.135, 0.0178],
  skin: B.bark,
  rough: 0.92,
  seg: 72,
  dents: [
    [0.035, 0.135, 0.02, 0.0155, -0.0135],
    [0.034, 0.161, 0.027, 0.0085, 0.0125],
    [0, 0.14, 0.008, 0.03, 0.0095],
    [0, 0.108, 0.0095, 0.02, 0.0135],
    [0, 0.09, 0.012, 0.008, 0.012],
    [0.05, 0.102, 0.017, 0.018, 0.0085],
    [0, 0.0665, 0.03, 0.006, 0.0045],
    [0, 0.049, 0.026, 0.006, 0.0055],
    [0, 0.012, 0.018, 0.016, 0.012],
    [0.052, 0.064, 0.012, 0.022, -0.006],
  ],
  paint(x, y, z, a, b) {
    const g = grain(a * 1.4, y * 2.4)
    b.lerp(new T.Color(B.deep), Math.max(0, -g) * 0.55).multiplyScalar(1 + Math.max(0, g) * 0.14)
    if (z < 0) b.lerp(new T.Color(B.deep), bell(y, 0.057, 0.0045) * Math.exp(-((x / 0.03) ** 4)) * 0.8)
    b.lerp(new T.Color(B.moss), Math.max(0, (y - 0.2) * 9) * Math.max(0, Math.sin(a * 5) * 0.5 + 0.4) * 0.8)
  },
}
const leaf = (
  c: Clay,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
  k: number,
  color: number,
) =>
  c.at(x, y, z, rx, ry, rz, () =>
    sweep(
      c,
      [
        [0, 0, 0],
        [0, k * 0.5, -k * 0.08],
        [0, k, 0],
      ],
      [0.002, k * 0.27, 0.001],
      color,
      { rough: 0.75, flat: 0.12, seg: 6, up: [0, 0, 1], sub: 3 },
    ),
  )
function moss(c: Clay, x: number, y: number, z: number, r: number, n: number, seed: number) {
  for (let i = 0; i < n * 2; i++) {
    const a = i * 2.4 + seed,
      d = Math.sqrt(i / n / 2) * r,
      w = 0.026 + ((i * 5) % 4) * 0.005
    c.gem(
      shade(B.moss, 0.55 + ((i * 7 + seed) % 6) * 0.1),
      x + Math.cos(a) * d,
      y - (d * d) / r / 1.6,
      z + Math.sin(a) * d,
      w,
      w * 0.8,
      w,
      { rough: 1, rot: [i, a, 0] },
    )
  }
}
function rootDraw(part: Part, c: Clay, s: number) {
  const wood = { rough: 0.92 }
  const vine = (p: [number, number, number][], r: number, color = B.bark) =>
    sweep(c, p, [r, r * 1.05, r * 0.85], color, { ...wood, seg: 7 })
  if (part === 'hips') {
    loft(
      c,
      [
        { y: -0.1, w: 0.12, d: 0.09 },
        { y: -0.02, w: 0.148, d: 0.105 },
        { y: 0.06, w: 0.13, d: 0.096 },
        { y: 0.13, w: 0.108, d: 0.085 },
      ],
      { color: barkPaint, ...wood, round: [0.6, 0.2], seg: 40, sub: 6, bump: (a, y) => grain(a, y) * 0.006 },
    )
    for (let i = 0; i < 4; i++)
      vine(
        [
          [Math.sin(i * 1.6) * 0.14, 0.06, -Math.cos(i * 1.6) * 0.1],
          [Math.sin(i * 1.6 + 0.8) * 0.152, 0.01, -Math.cos(i * 1.6 + 0.8) * 0.112],
          [Math.sin(i * 1.6 + 1.7) * 0.14, 0.05, -Math.cos(i * 1.6 + 1.7) * 0.1],
        ],
        0.014,
        B.moss,
      )
  } else if (part === 'skirt') {
    for (let i = 0; i < 9; i++)
      leaf(
        c,
        s * (0.045 + Math.sin((i / 8) * 1.57) * 0.1),
        0.03 - (i % 2) * 0.02,
        -0.1 + (i / 8) * 0.2,
        Math.PI,
        s * (0.2 + (i / 8) * 2.6),
        0,
        0.17 + (i % 3) * 0.03,
        shade(i % 2 ? B.leaf : B.moss, 0.8 + (i % 3) * 0.12),
      )
  } else if (part === 'chest') {
    loft(c, rootBody, {
      color: barkPaint,
      ...wood,
      seg: 64,
      sub: 8,
      bump: (a, y) => grain(a, y) * 0.0085 - bell(y, 0.33, 0.05) * lump(a, 0, 0.24) * 0.045,
    })
    // Heart seed behind a cage of roots.
    c.ball(B.sap, 0, 0.33, -0.088, 0.062, 0.085, 0.05, { glow: 2.2 })
    for (const k of [-1, 1]) {
      vine(
        [
          [k * 0.12, 0.44, -0.118],
          [k * 0.052, 0.36, -0.142],
          [k * 0.034, 0.27, -0.13],
          [k * 0.06, 0.14, -0.1],
        ],
        0.0135,
      )
      vine(
        [
          [k * 0.03, 0.46, -0.12],
          [k * 0.012, 0.36, -0.134],
          [k * -0.03, 0.25, -0.126],
        ],
        0.008,
        B.deep,
      )
      vine(
        [
          [k * 0.05, 0.6, 0.0],
          [k * 0.12, 0.55, -0.01],
          [k * 0.22, 0.5, 0.0],
        ],
        0.038,
      )
      moss(c, k * 0.19, 0.565, 0.0, 0.1, 22, k + 2)
      for (let i = 0; i < 5; i++)
        leaf(
          c,
          k * (0.13 + i * 0.03),
          0.565,
          -0.05 + i * 0.026,
          0.5 - i * 0.2,
          i * 1.3,
          k * -0.5,
          0.07 + (i % 2) * 0.03,
          i % 2 ? B.leaf : shade(B.leaf, 0.75),
        )
    }
    // Leaf cloak down the back.
    for (let row = 0; row < 5; row++)
      for (let i = 0; i < 9; i++)
        leaf(
          c,
          (i / 8 - 0.5) * (0.36 - row * 0.02),
          0.56 - row * 0.115,
          0.1 + row * 0.012 + Math.cos((i / 8 - 0.5) * 3) * 0.03,
          Math.PI + 0.16,
          (i / 8 - 0.5) * -1.1,
          0,
          0.17,
          shade(blend(B.leaf, B.moss, ((i + row) % 3) / 2), 0.7 + ((i * 3 + row) % 4) * 0.1),
        )
    loft(
      c,
      [
        { y: 0.56, w: 0.075, d: 0.072 },
        { y: 0.61, w: 0.056, d: 0.058 },
        { y: 0.66, w: 0.052, d: 0.056 },
      ],
      { color: barkPaint, ...wood, seg: 30, sub: 4, bump: (a, y) => grain(a, y) * 0.005 },
    )
  } else if (part === 'head') {
    skull(c, rootFace)
    // Heavy bark brow, antler branches, leaves and a lichen beard.
    for (const k of [-1, 1]) {
      sweep(
        c,
        [
          [k * 0.05, 0.235, 0.0],
          [k * 0.092, 0.3, 0.012],
          [k * 0.108, 0.385, -0.006],
          [k * 0.15, 0.45, 0.01],
        ],
        [0.024, 0.018, 0.013, 0.003],
        (t) => blend(B.bark, B.deep, t * 0.5),
        { ...wood, seg: 8 },
      )
      sweep(
        c,
        [
          [k * 0.097, 0.315, 0.01],
          [k * 0.15, 0.345, -0.012],
          [k * 0.178, 0.395, -0.02],
        ],
        [0.013, 0.01, 0.002],
        B.bark,
        wood,
      )
      sweep(
        c,
        [
          [k * 0.108, 0.385, -0.004],
          [k * 0.08, 0.435, -0.02],
          [k * 0.075, 0.47, -0.012],
        ],
        [0.011, 0.008, 0.002],
        B.bark,
        wood,
      )
      for (const [x, y, z] of [
        [0.15, 0.45, 0.01],
        [0.178, 0.395, -0.02],
        [0.075, 0.468, -0.012],
        [0.125, 0.41, 0],
      ])
        for (let i = 0; i < 3; i++)
          leaf(
            c,
            k * x,
            y - 0.006,
            z,
            0.7,
            i * 2.1 + x * 9,
            k * -0.5,
            0.055,
            i % 2 ? B.leaf : shade(B.leaf, 0.78),
          )
    }
    for (let i = 0; i < 21; i++) {
      const u = ((i * 8) % 21) / 20 - 0.5,
        long = 0.05 + ((i * 7) % 5) * 0.013 - Math.abs(u) * 0.05
      sweep(
        c,
        [
          [u * 0.115, 0.024 + Math.abs(u) * 0.075, -0.094 + u * u * 0.2],
          [u * 0.112, 0.0, -0.103 + u * u * 0.2],
          [u * 0.075 + Math.sin(i * 3) * 0.008, -long, -0.088 + (i % 3) * 0.006],
        ],
        [0.0055, 0.0072, 0.001],
        shade(blend(B.moss, B.deep, (i % 4) * 0.16), 0.9),
        { rough: 1, seg: 5 },
      )
    }
    for (let i = 0; i < 14; i++)
      sweep(
        c,
        [
          [(i / 13 - 0.5) * 0.11, 0.255, -0.03 + (i % 3) * 0.03],
          [(i / 13 - 0.5) * 0.15, 0.3 + (i % 2) * 0.014, 0.0 + (i % 3) * 0.03],
          [(i / 13 - 0.5) * 0.18, 0.33 + (i % 3) * 0.02, 0.05],
        ],
        [0.016, 0.011, 0.002],
        i % 3 ? shade(B.bark, 0.8 + (i % 2) * 0.2) : B.moss,
        { ...wood, seg: 6 },
      )
  } else if (part === 'armUp') {
    loft(
      c,
      [
        { y: -0.43, w: 0.046, d: 0.049 },
        { y: -0.25, w: 0.056, d: 0.06 },
        { y: -0.08, w: 0.064, d: 0.069 },
        { y: 0.0, w: 0.072, d: 0.076 },
      ],
      { color: barkPaint, ...wood, seg: 30, sub: 7, round: [0.9, 0.9], bump: (a, y) => grain(a, y) * 0.006 },
    )
    vine(
      [
        [s * 0.05, -0.02, -0.05],
        [-s * 0.05, -0.15, -0.045],
        [-s * 0.03, -0.28, 0.05],
        [s * 0.05, -0.38, 0.02],
      ],
      0.0125,
      B.moss,
    )
    moss(c, s * 0.02, 0.06, 0, 0.055, 8, s + 4)
  } else if (part === 'armLow') {
    loft(
      c,
      [
        { y: -0.36, w: 0.042, d: 0.045 },
        { y: -0.2, w: 0.062, d: 0.067 },
        { y: -0.07, w: 0.056, d: 0.06 },
        { y: 0, w: 0.048, d: 0.051 },
      ],
      { color: barkPaint, ...wood, seg: 30, sub: 7, round: [0.6, 0.9], bump: (a, y) => grain(a, y) * 0.0065 },
    )
    vine(
      [
        [s * 0.05, -0.05, 0.03],
        [s * 0.03, -0.18, -0.06],
        [-s * 0.05, -0.3, -0.03],
      ],
      0.011,
      B.bark,
    )
    for (let i = 0; i < 4; i++)
      leaf(c, s * 0.06, -0.1 - i * 0.05, 0.02 - i * 0.012, 2.4, s * 1.4, 0, 0.07, i % 2 ? B.leaf : B.moss)
    // Long open twig fingers.
    c.at(0, -0.386, -0.02, 0, 0, 0, () => {
      loft(
        c,
        [
          { y: 0.06, w: 0.034, d: 0.038 },
          { y: 0.01, w: 0.032, d: 0.052 },
          { y: -0.03, w: 0.024, d: 0.05 },
        ],
        { color: B.bark, ...wood, round: [0.4, 0.8], seg: 14 },
      )
      for (let i = 0; i < 4; i++) {
        const z = -0.04 + i * 0.026
        sweep(
          c,
          [
            [s * 0.006, -0.03, z],
            [s * 0.012, -0.08, z * 1.2],
            [s * 0.004, -0.125 + Math.abs(i - 1.4) * 0.008, z * 1.28],
            [-s * 0.014, -0.16 + Math.abs(i - 1.4) * 0.01, z * 1.24],
          ],
          [0.0135, 0.0125, 0.0105, 0.004],
          (t) => blend(B.bark, B.deep, t),
          { ...wood, seg: 7 },
        )
      }
      sweep(
        c,
        [
          [-s * 0.008, 0.024, -0.036],
          [-s * 0.03, -0.01, -0.062],
          [-s * 0.04, -0.06, -0.066],
        ],
        [0.0145, 0.0125, 0.004],
        (t) => blend(B.bark, B.deep, t),
        { ...wood, seg: 7 },
      )
    })
  } else if (part === 'legUp') {
    loft(
      c,
      [
        { y: -0.53, w: 0.058, d: 0.063 },
        { y: -0.32, w: 0.072, d: 0.079 },
        { y: -0.1, w: 0.088, d: 0.096 },
        { y: 0.01, w: 0.09, d: 0.098 },
      ],
      { color: barkPaint, ...wood, seg: 34, sub: 8, round: [0.9, 0.6], bump: (a, y) => grain(a, y) * 0.007 },
    )
    vine(
      [
        [s * 0.06, -0.03, -0.07],
        [-s * 0.05, -0.2, -0.075],
        [-s * 0.05, -0.36, 0.05],
        [s * 0.05, -0.48, 0.03],
      ],
      0.0145,
    )
  } else if (part === 'legLow') {
    loft(
      c,
      [
        { y: -0.45, w: 0.066, d: 0.07 },
        { y: -0.34, w: 0.056, d: 0.06 },
        { y: -0.16, w: 0.074, d: 0.082, z: 0.008 },
        { y: 0, w: 0.06, d: 0.064 },
      ],
      { color: barkPaint, ...wood, seg: 34, sub: 8, round: [0.4, 0.9], bump: (a, y) => grain(a, y) * 0.007 },
    )
    // Roots for toes.
    for (const [x, z, r] of [
      [0, -0.2, 0.03],
      [0.07, -0.17, 0.026],
      [-0.07, -0.17, 0.026],
      [0.06, 0.1, 0.024],
      [-0.06, 0.1, 0.024],
    ])
      sweep(
        c,
        [
          [x * 0.3, -0.4, z * 0.15],
          [x * 0.7, -0.462, z * 0.55],
          [x * 1.15, -0.487, z],
        ],
        [0.044, r, 0.008],
        (t) => blend(B.bark, B.deep, t * 0.7),
        { ...wood, seg: 9 },
      )
    moss(c, 0, -0.425, -0.06, 0.05, 7, s + 9)
    moss(c, 0, 0.03, -0.05, 0.04, 5, s + 5)
  }
}

// All three specialties use the same field suit and cached mesh.
const enamel = 0xd5dacc,
  rubber = 0x252e37,
  caution = 0xf0a544
function suit(part: Part, c: Clay, s: number) {
  if (part === 'hips') {
    c.ball(enamel, 0, 0.014, 0, 0.391, 0.28, 0.27, cloth)
    c.tube(rubber, 0, 0.064, 0, 0.4, 0.094, 0.276, { ...leather, sides: 20 })
    c.box(0x929d9b, 0, 0.063, -0.144, 0.098, 0.067, 0.022, steel)
    for (const side of [-1, 1]) {
      c.box(rubber, side * 0.174, 0.045, -0.06, 0.085, 0.124, 0.131, { ...leather, bevel: 0.013 })
      c.box(caution, side * 0.174, 0.075, -0.128, 0.05, 0.012, 0.009)
    }
  } else if (part === 'chest') {
    loft(
      c,
      [
        { y: -0.018, w: 0.164, d: 0.117 },
        { y: 0.035, w: 0.181, d: 0.129 },
        { y: 0.102, w: 0.166, d: 0.114 },
        { y: 0.29, w: 0.207, d: 0.138 },
        { y: 0.404, w: 0.208, d: 0.129 },
        { y: 0.454, w: 0.178, d: 0.117 },
        { y: 0.49, w: 0.092, d: 0.088 },
      ],
      { color: enamel, rough: 0.72, seg: 20 },
    )
    c.box(rubber, 0, 0.26, 0.167, 0.29, 0.409, 0.118, { bevel: 0.023, ...leather })
    for (const side of [-1, 1]) {
      const x = side * 0.129
      c.limb(0x65757b, [x, 0.425, -0.095], [side * 0.092, 0.011, -0.116], 0.023, 0.019, leather)
      c.box(rubber, x, 0.334, -0.118, 0.054, 0.068, 0.021, leather)
      c.box(caution, x, 0.333, -0.13, 0.042, 0.016, 0.008)
      c.limb(0x879695, [side * 0.077, 0.126, 0.236], [side * 0.077, 0.405, 0.236], 0.067, 0.067, steel)
      for (const y of [0.17, 0.345]) c.tube(rubber, side * 0.077, y, 0.236, 0.142, 0.041, 0.142, leather)
    }
    c.box(rubber, 0, 0.266, -0.143, 0.176, 0.149, 0.042, { ...leather, bevel: 0.014 })
    c.box(0x425567, 0, 0.268, -0.168, 0.147, 0.124, 0.019, steel)
    c.box(0x65e3dc, 0, 0.295, -0.18, 0.113, 0.035, 0.008, { glow: 0.7 })
    for (let i = -1; i < 2; i++) c.box(i ? 0xadb6be : caution, i * 0.04, 0.239, -0.18, 0.024, 0.02, 0.008)
    c.tube(rubber, 0, 0.49, 0, 0.286, 0.066, 0.26, { ...leather, sides: 22 })
    c.tube(caution, 0, 0.478, 0, 0.289, 0.014, 0.265)
  } else if (part === 'head') {
    c.ball(enamel, 0, 0.166, 0.014, 0.339, 0.366, 0.354, { rough: 0.41 })
    c.ball(rubber, 0, 0.165, -0.056, 0.335, 0.269, 0.299, { rough: 0.36 })
    c.ball(0x10334b, 0, 0.178, -0.078, 0.303, 0.214, 0.277, { rough: 0.14, metal: 0.63 })
    c.ball(0x609ba9, -0.046, 0.226, -0.192, 0.109, 0.015, 0.014, { rot: [0.19, 0.2, -0.15], glow: 0.19 })
    c.box(rubber, 0, 0.067, -0.179, 0.12, 0.073, 0.068, { bevel: 0.016 })
    for (let i = -1; i <= 1; i++) c.box(0x8a958f, 0, 0.065 + i * 0.013, -0.214, 0.074, 0.004, 0.007, steel)
    for (const side of [-1, 1]) {
      c.ball(rubber, side * 0.101, 0.061, -0.124, 0.092, 0.091, 0.095, leather)
      c.ball(caution, side * 0.106, 0.062, -0.149, 0.078, 0.066, 0.064)
      c.ball(rubber, side * 0.111, 0.062, -0.16, 0.061, 0.052, 0.059)
    }
  } else if (part === 'armUp' || part === 'legUp') {
    const arm = part === 'armUp',
      len = arm ? 0.28 : 0.42,
      dia = arm ? 0.16 : 0.197
    c.limb(enamel, [0, 0, 0], [0, -len, 0], dia * 0.5, dia * 0.412, cloth)
    c.tube(rubber, 0, -len * 0.47, 0, dia * 0.99, 0.05, dia * 0.99, leather)
    c.tube(caution, 0, -len * 0.47, 0, dia, 0.022, dia)
    if (!arm) c.box(0x55606b, s * 0.071, -0.245, 0, 0.09, 0.144, 0.145, { ...cloth, bevel: 0.013 })
  } else if (part === 'armLow') {
    c.limb(enamel, [0, 0, 0], [0, -0.2, 0], 0.076, 0.062, cloth)
    c.tube(rubber, 0, -0.177, 0, 0.135, 0.09, 0.135, leather)
    c.tube(caution, 0, -0.145, 0, 0.14, 0.018, 0.14)
    fist(c, s, 1.02, -0.25, rubber, leather)
  } else if (part === 'legLow') {
    c.limb(enamel, [0, 0, 0], [0, -0.338, 0], 0.089, 0.069, cloth)
    c.ball(rubber, 0, -0.024, -0.061, 0.152, 0.169, 0.09, leather)
    c.tube(rubber, 0, -0.278, 0, 0.18, 0.209, 0.185, leather)
    c.tube(caution, 0, -0.219, 0, 0.184, 0.028, 0.189)
    c.box(rubber, 0, -0.356, -0.042, 0.181, 0.133, 0.292, { bevel: 0.033, ...leather })
    c.box(0x151921, 0, -0.407, -0.047, 0.19, 0.035, 0.304, { bevel: 0.008 })
  }
}
const lab: Build = {
  leg: [0.42, 0.42],
  arm: [0.28, 0.27],
  hip: 0.103,
  shoulder: 0.224,
  torso: 0.5,
  face: quillFace,
  iris: 0,
  brow: { color: 0, r: 0, w: 0, y: 0, out: 0, tilt: 0 },
  lash: 0,
  lidRest: 1.16,
  mouth: { y: 0.05, w: 0.02, color: 0 },
  fist: 1.02,
  draw: suit,
}
const builds: Record<HeroId, Build> = {
  tech: lab,
  medic: lab,
  scout: lab,
  quill: {
    leg: [0.42, 0.42],
    arm: [0.28, 0.27],
    hip: 0.1,
    shoulder: 0.215,
    torso: 0.5,
    face: quillFace,
    iris: 0x4f86a8,
    brow: { color: Q.hair, r: 0.0062, w: 0.021, y: 0.0265, out: 0.004, tilt: -0.08 },
    lash: 0x2a1a14,
    lidRest: 1.16,
    mouth: { y: 0.0545, w: 0.021, color: 0x5a2420, teeth: 0xf3ead8 },
    fist: 0.94,
    draw: quillDraw,
  },
  gamory: {
    leg: [0.43, 0.42],
    arm: [0.27, 0.26],
    hip: 0.095,
    shoulder: 0.178,
    torso: 0.48,
    face: gamFace,
    iris: 0xd6a23a,
    brow: { color: 0x2f4f49, r: 0.0042, w: 0.021, y: 0.0265, out: 0.004, tilt: 0.2 },
    lash: 0x0f1f1b,
    lidRest: 1.1,
    mouth: { y: 0.0495, w: 0.017, color: 0x2a3a30, teeth: 0xf3ead8 },
    fist: 0.82,
    draw: gamDraw,
  },
  daxer: {
    leg: [0.45, 0.45],
    arm: [0.32, 0.31],
    hip: 0.13,
    shoulder: 0.31,
    torso: 0.58,
    face: daxFace,
    iris: 0xe0e6ee,
    brow: { color: D.beard, r: 0.0085, w: 0.025, y: 0.0225, out: 0.006, tilt: 0.1 },
    lash: 0x2a3642,
    lidRest: 1.2,
    mouth: { y: 0.0515, w: 0.024, color: 0x2a2f3a, teeth: 0xe9e2cf },
    fist: 1.32,
    draw: daxDraw,
  },
  rocky: {
    leg: [0.14, 0.14],
    arm: [0.15, 0.15],
    hip: 0.062,
    shoulder: 0.112,
    torso: 0.3,
    face: rockFace,
    iris: 0x7a4a1e,
    brow: { color: R.dark, r: 0.0058, w: 0.017, y: 0.0315, out: 0.004, tilt: -0.05 },
    lash: 0x24120c,
    lidRest: 1.0,
    mouth: { y: 0.029, w: 0.017, color: 0x3a1614, teeth: 0xffffff, z: 0.002 },
    fist: 0.62,
    draw: rockDraw,
  },
  root: {
    leg: [0.52, 0.5],
    arm: [0.42, 0.42],
    hip: 0.115,
    shoulder: 0.23,
    torso: 0.62,
    face: rootFace,
    iris: 0xffb84a,
    white: 0x2a1c12,
    glow: 1.4,
    brow: { color: 0x5a4029, r: 0.0098, w: 0.026, y: 0.0265, out: 0.004, tilt: -0.14 },
    lash: 0x2a1c12,
    lidRest: 1.02,
    mouth: { y: 0.057, w: 0.022, color: 0x1c110a },
    fist: 1.1,
    draw: rootDraw,
  },
}
const fabrics = {
  tech: enamel,
  medic: enamel,
  scout: enamel,
  quill: Q.coat,
  gamory: G.plum,
  daxer: D.hide,
  rocky: R.suit,
  root: B.moss,
}

export function uniformColour(material: ClayMaterial, id: HeroId, outfit: number) {
  const color = dyes[dyeOf(outfit)][1]
  material.userData.fabric.value.setHex(color ? fabrics[id] : 0)
  material.userData.dye.value.setHex(color)
}

// Fit the hardware around the eyes and temples of each different head.
function helmet(c: Clay, id: HeroId, gear: number) {
  const f = builds[id].face,
    [ex, ey] = f.eye,
    width = isLab(id) ? 0.17 : Math.max(...f.rings.map((q) => q.w)) + (id === 'gamory' ? 0.022 : 0.011),
    z = isLab(id) ? -0.221 : depth(f, ex, ey) - (id === 'rocky' ? 0.047 : 0.035),
    accent = fabrics[id],
    shell = 0x253148,
    alloy = 0x8593a8,
    light = 0x85fbff
  if (gear === 1) {
    for (const side of [-1, 1]) {
      c.ball(shell, side * width, ey - 0.012, 0, 0.055, 0.11, 0.085, leather)
      c.ball(accent, side * (width + 0.014), ey - 0.012, -0.001, 0.038, 0.09, 0.071, cloth)
      c.box(light, side * (width + 0.033), ey - 0.008, 0, 0.004, 0.012, 0.043, { glow: 0.75 })
    }
    c.limb(alloy, [width, ey - 0.033, -0.026], [width * 0.48, ey - 0.068, z], 0.006, 0.004, steel)
    c.ball(shell, width * 0.39, ey - 0.068, z, 0.047, 0.02, 0.023)
    c.limb(shell, [width, ey + 0.02, 0.01], [width + 0.018, ey + 0.148, 0.03], 0.006, 0.004)
    c.ball(light, width + 0.018, ey + 0.148, 0.03, 0.013, 0.013, 0.013, { glow: 1 })
  } else if (gear === 2) {
    c.box(shell, 0, ey, z, width * 1.77, 0.068, 0.03, leather)
    c.box(0x126596, 0, ey, z - 0.013, width * 1.64, 0.05, 0.016, { metal: 0.55, rough: 0.18 })
    c.box(light, 0, ey + 0.006, z - 0.022, width * 1.54, 0.008, 0.003, { glow: 0.95 })
    for (const side of [-1, 1]) {
      c.box(accent, side * width * 0.89, ey, z * 0.54, 0.024, 0.053, -z * 1.05, leather)
      c.box(alloy, side * width, ey, z * 0.48, 0.013, 0.038, 0.064, steel)
    }
  } else {
    const top = isLab(id) ? 0.271 : id === 'rocky' ? 0.155 : id === 'root' ? 0.245 : 0.211
    if (gear === 4) {
      c.dome(accent, 0, top, 0.01, width * 2.43, 0.29, width * 2.47, cloth)
      c.tube(shell, 0, top, 0.01, width * 2.5, 0.053, width * 2.5, cloth)
      c.ball(caution, 0, top + 0.145, 0.01, 0.076, 0.074, 0.076, cloth)
      return
    }
    if (gear === 5) {
      c.tube(0x8e5837, 0, top + 0.054, 0, width * 2.2, 0.128, width * 2.4, cloth)
      c.tube(0xb88056, 0, top, 0, width * 3.53, 0.023, width * 3.7, cloth)
      c.tube(shell, 0, top + 0.03, 0, width * 2.24, 0.032, width * 2.45, leather)
      return
    }
    c.dome(accent, 0, top, 0.005, width * 2.45, 0.235, 0.287, cloth)
    c.tube(shell, 0, top, 0.005, width * 2.46, 0.028, 0.29, { ...leather, sides: 24 })
    c.ball(accent, 0, top - 0.014, -0.122, width * 2.19, 0.021, 0.18, { ...cloth, rot: [-0.12, 0, 0] })
    c.box(0xffd57b, 0, top + 0.032, -0.13, 0.034, 0.034, 0.012, { rot: [-0.34, 0, Math.PI / 4], ...brass })
  }
}

export function outfitHero(r: Rig, id: HeroId, outfit: number) {
  if (r.outfit === outfit) return
  uniformColour(r.material, id, outfit)
  const gear = gearOf(outfit)
  if (gear !== gearOf(r.outfit ?? 0)) {
    r.headgear?.removeFromParent()
    r.headgear = gear
      ? solid(
          r.head,
          shape('gear/' + id + gear, (c) => helmet(c, id, gear)),
          r.material,
          false,
        )
      : undefined
  }
  r.outfit = outfit
}

// Forearm and hand for the first-person view, grip at the origin and the fingers toward -z.
export function forearm(id: HeroId, side: number, material: T.Material) {
  const b = builds[id],
    g = new T.Group(),
    m = solid(
      g,
      shape(`h/${isLab(id) ? 'lab' : id}/armLow${side}`, (c) => b.draw('armLow', c, side)),
      material,
      false,
    )
  m.rotation.x = Math.PI / 2
  m.position.set(0, -0.02, b.arm[1] * 0.92)
  // The upper arm leads out of the frame, so the sleeve never ends on screen.
  const up = joint(g, 0, -0.02, b.arm[1] * 0.92)
  up.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(side * 0.35, -0.6, 0.72).normalize())
  solid(
    up,
    shape(`h/${isLab(id) ? 'lab' : id}/armUp${side}`, (c) => b.draw('armUp', c, side)),
    material,
    false,
  ).position.y = b.arm[0]
  return g
}
export function hero(id: HeroId): Rig {
  const b = builds[id],
    material = clayMaterial({ rim: 0.16, detail: id === 'root' ? 0.5 : id === 'rocky' ? 0.4 : 0.2 })
  const root = new T.Group()
  const put = (parent: T.Object3D, part: string, draw: (c: Clay) => void) =>
    solid(parent, shape(`h/${isLab(id) ? 'lab' : id}/${part}`, draw), material)
  const limb = (parent: T.Object3D, part: Part, side = 0) =>
    put(parent, part + side, (c) => b.draw(part, c, side))
  const leg = b.leg[0] + b.leg[1]
  const hips = joint(root, 0, leg, 0)
  limb(hips, 'hips')
  const chest = joint(hips, 0, id === 'rocky' ? 0.07 : 0.1, 0)
  limb(chest, 'chest')
  const head = joint(chest, 0, b.torso - 0.02, 0)
  limb(head, 'head')
  // The face: eyes, lids, brows and mouth move on their own.
  const f = b.face,
    [ex, ey, er] = f.eye,
    ez = depth(f, ex, ey) + er * 0.6
  const face = joint(head, 0, 0, 0)
  if (isLab(id)) head.remove(face)
  const eyes = [-1, 1].map((s) => {
    const g = joint(face, s * ex, ey, ez)
    put(g, 'eye', (c) =>
      eyeball(c, er, b.iris, { white: b.white, glow: b.glow, size: id === 'rocky' ? 0.86 : 0.64 }),
    )
    return g
  })
  const skin = id === 'rocky' ? R.dark : f.skin
  const lids = joint(face, 0, ey, ez)
  put(lids, 'lids', (c) =>
    [-1, 1].forEach((s) =>
      lid(c, s * ex, er, -0.9, b.lidRest, shade(skin, 0.86), b.lash, s * (id === 'gamory' ? -0.16 : 0.08)),
    ),
  )
  put(face, 'low', (c) =>
    c.at(0, ey, ez, 0, 0, 0, () =>
      [-1, 1].forEach((s) => lid(c, s * ex, er, 3.3, 2.0, shade(skin, 0.86), shade(b.lash, 1.6), 0)),
    ),
  )
  const browY = ey + b.brow.y
  const brows = [-1, 1].map((s) => {
    const z = depth(f, ex, browY) - b.brow.out,
      g = joint(face, s * ex, browY, z)
    put(g, 'brow' + s, (c) => {
      const w = b.brow.w,
        r = b.brow.r,
        t = b.brow.tilt * w
      sweep(
        c,
        [
          [-s * w * 0.95, -t - 0.001, 0.0005],
          [-s * w * 0.3, 0.0018, -0.0014],
          [s * w * 0.45, 0.003 + t * 0.6, 0.002],
          [s * w * 1.08, -0.002 + t * 0.4, 0.0105],
        ],
        [r * 0.8, r, r * 0.85, r * 0.25],
        b.brow.color,
        { rough: 0.9, flat: 0.62, up: [0, 0, 1], seg: 7 },
      )
    })
    return g
  })
  const mouth = joint(face, 0, b.mouth.y, depth(f, 0, b.mouth.y) - (b.mouth.z ?? 0.0005))
  put(mouth, 'mouth', (c) => {
    c.ball(b.mouth.color, 0, 0, 0.004, b.mouth.w * 2, b.mouth.w * 1.25, 0.016, { rough: 1 })
  })
  const teeth = b.mouth.teeth
    ? put(mouth, 'teeth', (c) =>
        c.box(b.mouth.teeth!, 0, b.mouth.w * 0.36, -0.002, b.mouth.w * 1.25, b.mouth.w * 0.26, 0.006, {
          rough: 0.3,
          bevel: 0.002,
        }),
      )
    : undefined
  const arms = [-1, 1].map((s) => {
    const up = joint(chest, s * b.shoulder, b.torso * 0.82, 0)
    limb(up, 'armUp', s)
    const low = joint(up, 0, -b.arm[0], 0)
    limb(low, 'armLow', s)
    return { up, low, hand: joint(low, 0, -b.arm[1] * 0.92, -0.02) }
  })
  const legs = [-1, 1].map((s) => {
    const up = joint(hips, s * b.hip, 0, 0)
    limb(up, 'legUp', s)
    const low = joint(up, 0, -b.leg[0], 0)
    limb(low, 'legLow', s)
    return { up, low }
  })
  const skirt =
    isLab(id) || id === 'rocky'
      ? []
      : [-1, 1].map((s) => {
          const g = joint(hips, 0, 0.03, 0)
          limb(g, 'skirt', s)
          return g
        })
  let tail: T.Group | undefined
  if (id === 'rocky') {
    tail = joint(hips, 0, 0, 0.09)
    limb(tail, 'tail')
  }
  // The skull already casts the face's shadow.
  face.traverse((o) => {
    o.castShadow = false
  })
  return {
    root,
    hips,
    chest,
    head,
    arms,
    legs,
    tail,
    skirt,
    face: { root: face, eyes, lids, brows, mouth, teeth, browY },
    material,
    tall: leg,
    a: {
      phase: 0,
      swing: 9,
      shots: -1,
      blink: 1 + Math.random() * 3,
      speed: 0,
      crouch: 0,
      fall: 0,
      fear: 0,
      turn: 0,
      nod: 0,
      hurt: 0,
      dance: 0,
    },
  }
}

// ---- Animation ----
export type Pose = {
  gesture?: Gesture
  vx: number
  vz: number
  yaw: number
  pitch: number
  ground: boolean
  crouch: boolean
  lock: number
  shots: number
  weapon: WeaponId
  level: number
  busy: boolean
  helping: boolean
  hero: HeroId
  fear?: number // 0 calm, 1 terrified
  hurt?: boolean // took a hit since the last frame
  gaze?: { yaw: number; pitch: number } // where the eyes want to look, relative to the body
}
const mix = (o: T.Object3D, x: number, y: number, z: number, k: number) => {
  o.rotation.x += (x - o.rotation.x) * k
  o.rotation.y += (y - o.rotation.y) * k
  o.rotation.z += (z - o.rotation.z) * k
}
const cap = (v: number, m: number) => Math.max(-m, Math.min(m, v))
export function animate(r: Rig, p: Pose, dt: number, t: number) {
  const a = r.a,
    k = 1 - Math.exp(-dt * 14),
    slow = 1 - Math.exp(-dt * 5),
    size = r.tall / 0.84
  const s = Math.sin(p.yaw),
    c = Math.cos(p.yaw),
    ahead = -(p.vx * s + p.vz * c),
    side = p.vx * c - p.vz * s,
    speed = Math.hypot(p.vx, p.vz)
  a.speed += (speed - a.speed) * k
  a.phase += (dt * (a.speed * 1.75 + (a.speed > 0.3 ? 1.6 : 0))) / Math.max(0.55, size)
  if (p.shots !== a.shots) {
    if (a.shots >= 0) a.swing = 0
    a.shots = p.shots
  }
  a.swing += dt
  a.crouch += ((p.crouch ? 1 : 0) - a.crouch) * k
  const down = p.lock >= Lock.down,
    held = p.lock === Lock.held,
    seat = p.lock === Lock.seat
  a.fear += ((down || held ? 1 : (p.fear ?? 0)) - a.fear) * slow
  if (p.hurt) a.hurt = 1
  a.hurt = Math.max(0, a.hurt - dt * 1.6)
  const run = Math.min(1, a.speed / 6.5),
    walk = Math.min(1, a.speed / 1.5),
    back = ahead < -0.4 ? -1 : 1,
    w = Math.sin(a.phase * 2)
  a.fall += ((down ? 1 : 0) - a.fall) * (1 - Math.exp(-dt * 7))
  r.root.rotation.x = a.fall * -1.45
  const breath = Math.sin(t * (1.7 + a.fear * 2.6 + run * 2)),
    tremble = a.fear > 0.55 && !p.shots ? Math.sin(t * 41) * (a.fear - 0.55) * 0.012 : 0
  const gesture = p.ground && !p.lock && !p.busy && !p.helping ? p.gesture : undefined
  a.dance += ((gesture === 'dance' ? 1 : 0) - a.dance) * slow
  const beat = t * 6.3 + r.tall * 4,
    sway = Math.sin(beat) * a.dance,
    bounce = (0.5 - Math.cos(beat * 2) * 0.5) * a.dance,
    speaking = gesture === 'talk',
    nod = speaking ? Math.sin(t * 7) * 0.075 : gesture === 'listen' ? Math.min(0, Math.sin(t * 2)) * 0.14 : 0
  const drop = (a.crouch * 0.3 + bounce * 0.07) * r.tall
  r.hips.position.y =
    r.tall -
    drop -
    a.fall * r.tall * 0.82 +
    Math.abs(Math.cos(a.phase * 2)) * 0.045 * run * size +
    breath * 0.004 * size
  // Weight rests on one leg while standing.
  const rest = (1 - walk) * (down || seat ? 0 : 1),
    lean = Math.sin(t * 0.37 + r.tall * 11) * rest
  r.hips.position.x = (lean * 0.018 + sway * 0.068) * size
  mix(r.hips, 0, side * 0.03 * back + sway * 0.2, w * 0.05 * run + lean * -0.03 - sway * 0.11, k)
  mix(
    r.chest,
    -0.14 * run * back - a.crouch * 0.35 + p.pitch * 0.18 - a.fear * 0.07 + a.hurt * 0.16 + breath * 0.012,
    w * -0.13 * run + tremble - sway * 0.48 + (speaking ? Math.sin(t * 3) * 0.09 : 0),
    -side * 0.012 + lean * 0.035 + sway * 0.26,
    k,
  )
  const wide = 1 + breath * 0.009
  r.chest.scale.set(1, 1, wide)
  // The head leads: it turns toward whatever caught the eye.
  const look = down
    ? { yaw: 0, pitch: 0 }
    : (p.gaze ?? {
        yaw: Math.sin(t * 0.43 + r.tall * 9) * 0.28 * rest,
        pitch: Math.sin(t * 0.31 + r.tall) * 0.06,
      })
  a.turn += (cap(look.yaw, 1) - a.turn) * slow
  a.nod += (cap(look.pitch, 0.6) - a.nod) * slow
  mix(
    r.head,
    p.pitch * 0.45 + a.crouch * 0.25 + a.nod * 0.6 - a.hurt * 0.2 + nod - bounce * 0.2,
    a.turn * 0.72,
    lean * 0.04 - a.turn * 0.06 - sway * 0.24,
    k,
  )
  if (r.face.root.visible) {
    // Eyes arrive before the head does.
    const f = r.face,
      dartX =
        cap(look.yaw - a.turn * 0.72, 0.42) +
        (a.fear > 0.35
          ? Math.sin(Math.floor(t * 2.7) * 12.9) * 0.16 * a.fear
          : Math.sin(Math.floor(t * 0.7) * 7.3 + r.tall) * 0.07),
      dartY = cap(look.pitch - a.nod * 0.6, 0.25)
    for (const e of f.eyes) mix(e, dartY, dartX, 0, 1 - Math.exp(-dt * 26))
    a.blink -= dt
    if (a.blink < -0.16) a.blink = (1.6 + Math.random() * 3.6) * (1 - a.fear * 0.35)
    const shut = down ? 0.62 : a.blink < 0 ? Math.sin((-a.blink / 0.16) * Math.PI) : 0,
      squint = Math.min(1, a.hurt * 1.2) * 0.75
    f.lids.rotation.x =
      -Math.max(shut * 0.95, squint * 0.8) + a.fear * 0.3 * (1 - shut) * (down ? 0 : 1) - dartY * 0.4
    f.brows.forEach((b, i) => {
      const q = i ? 1 : -1,
        angry = a.swing < 0.6 && !down ? 1 : 0
      b.position.y +=
        (f.browY + a.fear * 0.0075 - angry * 0.0035 - a.hurt * 0.004 - b.position.y) * slow * 1.6
      b.rotation.z += (q * (a.fear * -0.34 + angry * 0.26 + a.hurt * 0.2) - b.rotation.z) * slow * 1.6
    })
    const open = Math.min(
      1,
      a.hurt * 1.1 +
        (speaking ? 0.42 + Math.sin(t * 19) * 0.34 : 0) +
        (held ? 0.9 : 0) +
        Math.max(0, a.fear - 0.45) * 0.75 +
        (a.swing < 0.3 && ['none', 'sword', 'knife', 'axe'].includes(p.weapon) ? 0.45 : 0),
    )
    f.mouth.scale.y += (0.07 + open * 0.93 - f.mouth.scale.y) * k
    if (f.teeth) f.teeth.visible = f.mouth.scale.y > 0.3
    f.mouth.scale.x += (0.96 - open * 0.2 - f.mouth.scale.x) * k
  }
  r.legs.forEach((l, i) => {
    const f = Math.sin(a.phase * 2 + i * Math.PI) * back,
      lift = Math.max(0, Math.cos(a.phase * 2 + i * Math.PI)),
      q = i ? 1 : -1
    if (!p.ground && !down && !seat)
      (mix(l.up, i ? 0.75 : -0.15, 0, 0, k), mix(l.low, i ? -1.1 : -0.55, 0, 0, k))
    else {
      const stride = Math.min(0.95, a.speed * 0.15),
        z = Math.min(1, k * 1.4)
      mix(
        l.up,
        f * stride + a.crouch * 0.95 + rest * (i ? 0.05 : -0.02) + a.fall * (i ? 0.3 : 0.05) + bounce * 0.45,
        rest * q * -0.12,
        q * (0.035 + rest * 0.035) + sway * 0.04,
        z,
      )
      mix(
        l.low,
        -lift * Math.min(1.35, a.speed * 0.2) -
          a.crouch * 1.5 -
          rest * 0.04 -
          a.fall * (i ? 0.5 : 0.1) -
          bounce * 0.8,
        0,
        q * -0.02 * rest,
        z,
      )
    }
  })
  // Cloth follows the thighs.
  r.skirt.forEach((g, i) => {
    const thigh = r.legs[i].up.rotation.x,
      flap = Math.sin(a.phase * 4 + i) * 0.06 * run
    mix(
      g,
      Math.max(-0.5, Math.min(0.9, thigh * 0.5)) - run * 0.16 + flap,
      0,
      (i ? 1 : -1) * (Math.abs(thigh) * 0.09 + run * 0.05),
      1 - Math.exp(-dt * 9),
    )
  })
  const [L, R] = r.arms
  const armSwing = w * 0.55 * run * back
  const ranged = ['blasters', 'zapper', 'scatter', 'arc'].includes(p.weapon),
    lift = p.pitch,
    calm = 0.04 + breath * 0.015
  if (held) {
    mix(L.up, 2.6 + Math.sin(t * 13) * 0.3, 0, -0.3, k)
    mix(R.up, 2.6 + Math.cos(t * 12) * 0.3, 0, 0.3, k)
    mix(L.low, 0.4, 0, 0, k)
    mix(R.low, 0.4, 0, 0, k)
  } else if (seat) {
    ;(mix(L.up, 1.1, 0, -0.1, k), mix(R.up, 1.1, 0, 0.1, k))
    ;(mix(L.low, 0.5, 0, 0, k), mix(R.low, 0.5, 0, 0, k))
    for (const l of r.legs) (mix(l.up, 1.5, 0, 0, k), mix(l.low, -1.4, 0, 0, k))
  } else if (p.busy || p.helping) {
    mix(L.up, 0.85 + (p.helping ? Math.sin(t * 9) * 0.25 : 0), 0, 0.12, k)
    mix(R.up, 0.85 - (p.helping ? Math.sin(t * 9) * 0.25 : 0), 0, -0.12, k)
    mix(L.low, 0.75, 0, 0.25, k)
    mix(R.low, 0.75, 0, -0.25, k)
  } else if (gesture === 'wave' || gesture === 'salute') {
    const wave = gesture === 'wave'
    mix(R.up, wave ? 2.54 : 1.29, 0, wave ? 0.64 : 1.12, k)
    mix(R.low, wave ? 0.44 : 1.62, 0, wave ? Math.cos(t * 10) * 0.64 : -0.87, k)
    mix(L.up, 0.13, 0, -0.14, k)
    mix(L.low, 0.11, 0, 0, k)
  } else if (gesture === 'dance') {
    for (const [i, arm] of r.arms.entries()) {
      const sign = i ? 1 : -1
      mix(arm.up, 0.68 + sign * sway * 0.68, 0, sign * 0.95 + sway * 0.45, k)
      mix(arm.low, 1.17 + Math.cos(beat) * sign * 0.35, 0, -sign * 0.28, k)
    }
  } else if (gesture === 'stretch') {
    mix(L.up, 2.65 + breath * 0.18, 0, -0.45, slow)
    mix(R.up, 2.65 - breath * 0.18, 0, 0.45, slow)
    mix(L.low, 0.68, 0, 0.75, slow)
    mix(R.low, 0.68, 0, -0.75, slow)
  } else if (gesture === 'work') {
    mix(L.up, 0.53, 0, -0.1, k)
    mix(L.low, 0.85, 0, 0.3, k)
    mix(R.up, 0.81 + Math.sin(t * 6) * 0.16, 0, 0.13, k)
    mix(R.low, 0.31, 0, -0.39 + Math.cos(t * 2) * 0.21, k)
  } else if (speaking) {
    mix(L.up, 0.31, 0, -0.39, k)
    mix(L.low, 0.68 + Math.sin(t * 4.4) * 0.45, 0, 0.2, k)
    mix(R.up, 0.58 + Math.sin(t * 5) * 0.19, 0, 0.36, k)
    mix(R.low, 0.9 + Math.cos(t * 5.3) * 0.37, 0, Math.sin(t * 3.4) * 0.52, k)
  } else if (p.weapon === 'blasters') {
    const kick = Math.max(0, 1 - a.swing * 9)
    ;[L, R].forEach((h, i) => {
      const mine = p.shots % 2 === i ? kick : 0
      mix(h.up, 1.2 + lift * 0.9 + mine * 0.35, 0, (i ? 1 : -1) * 0.06, k)
      mix(h.low, 0.28 + mine * 0.2, 0, (i ? -1 : 1) * 0.08, k)
    })
  } else if (ranged) {
    const kick = Math.max(0, 1 - a.swing * 6)
    mix(R.up, 1.05 + lift * 0.9 + kick * 0.3, 0, 0.1, k)
    mix(R.low, 0.5, 0, 0, k)
    mix(L.up, 1.0 + lift * 0.9, 0, p.weapon === 'zapper' ? -0.1 : 0.5, k)
    mix(L.low, p.weapon === 'zapper' ? 0.2 : 0.75, 0, 0, k)
  } else {
    // Melee: wind up, cut through, recover. Alternating sides.
    const q = a.swing / 0.36,
      flip = p.shots % 2 ? 1 : -1,
      bare = p.weapon === 'none'
    if (q < 1) {
      const cut = q < 0.25 ? q / 0.25 : 1 - (q - 0.25) / 0.75
      R.up.rotation.set(1.5 + lift * 0.6 + cut * 0.5, 0, (0.9 - 2.1 * Math.min(1, q * 2)) * flip * 0.6)
      R.low.rotation.x = 0.2 + (1 - Math.min(1, q * 3)) * 0.9
      r.chest.rotation.y += (0.5 - Math.min(1, q * 2)) * -0.7 * flip * k
    } else {
      mix(R.up, (bare ? calm : 0.45) - armSwing * (bare ? 1 : 0.7), 0, bare ? 0.12 : 0.16, k)
      mix(R.low, bare ? 0.2 + run * 0.5 : 0.75, 0, 0, k)
    }
    mix(L.up, p.weapon === 'knife' ? 0.7 : calm + armSwing + a.fear * 0.5 * rest, 0, -0.12, k)
    mix(L.low, p.weapon === 'knife' ? 0.9 : 0.2 + run * 0.5 + a.fear * 0.9 * rest, 0, 0, k)
  }
  if (r.tail)
    mix(
      r.tail,
      Math.sin(t * 2.3) * 0.12 - run * 0.4 + a.fear * 0.3,
      Math.sin(t * 1.7) * 0.4 * (1 - a.fear * 0.7),
      0,
      k,
    )
  // Swap the visible weapon.
  const key = p.weapon + p.level + (p.busy || p.helping || down || seat ? 'x' : '')
  if (r.weapon?.key !== key) {
    r.weapon?.meshes.forEach((m) => m.removeFromParent())
    const meshes: T.Object3D[] = []
    if (p.weapon !== 'none' && !key.endsWith('x'))
      for (const h of ['blasters', 'knife'].includes(p.weapon) ? [L, R] : [R]) {
        const m = weapon(p.weapon, p.level, r.material)
        // The arm hangs along -y, so the grip turns the muzzle down the forearm.
        m.rotation.x =
          -Math.PI / 2 + (p.weapon === 'sword' || p.weapon === 'axe' ? 0.7 : p.weapon === 'knife' ? 0.35 : 0)
        if (p.hero === 'rocky') m.scale.setScalar(p.weapon === 'zapper' ? 0.85 : 0.7)
        h.hand.add(m)
        meshes.push(m)
      }
    r.weapon = { key, meshes }
  }
}
