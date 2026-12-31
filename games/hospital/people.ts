// Skinned characters. One mesh per person, about forty bones, animated by formulas instead of clips.
import * as T from 'three'
import { rng } from '../common/net'
import { Clay, Pat, type ClayMaterial, type Ring, type Skin, type V3 } from './clay'

const B = {
  hips: 0,
  spine: 1,
  chest: 2,
  neck: 3,
  head: 4,
  armL: 5,
  foreL: 6,
  handL: 7,
  armR: 8,
  foreR: 9,
  handR: 10,
  legL: 11,
  shinL: 12,
  footL: 13,
  legR: 14,
  shinR: 15,
  footR: 16,
  eyeL: 17,
  eyeR: 18,
  lidL: 19,
  lidR: 20,
  browL: 21,
  browR: 22,
  mouth: 23,
  mouthL: 24,
  mouthR: 25,
  jaw: 26,
  mask: 27,
  cap: 28,
  hair: 29,
} as const
type Bone = keyof typeof B
const rest: [Bone, Bone | '', V3][] = [
  ['hips', '', [0, 0.93, 0]],
  ['spine', 'hips', [0, 1.05, 0]],
  ['chest', 'spine', [0, 1.2, 0]],
  ['neck', 'chest', [0, 1.41, -0.01]],
  ['head', 'neck', [0, 1.48, 0]],
  ['armL', 'chest', [0.185, 1.355, 0]],
  ['foreL', 'armL', [0.232, 1.11, -0.005]],
  ['handL', 'foreL', [0.262, 0.875, 0.01]],
  ['armR', 'chest', [-0.185, 1.355, 0]],
  ['foreR', 'armR', [-0.232, 1.11, -0.005]],
  ['handR', 'foreR', [-0.262, 0.875, 0.01]],
  ['legL', 'hips', [0.092, 0.88, 0]],
  ['shinL', 'legL', [0.1, 0.49, 0.005]],
  ['footL', 'shinL', [0.104, 0.09, -0.01]],
  ['legR', 'hips', [-0.092, 0.88, 0]],
  ['shinR', 'legR', [-0.1, 0.49, 0.005]],
  ['footR', 'shinR', [-0.104, 0.09, -0.01]],
  ['eyeL', 'head', [0.058, 1.622, 0.118]],
  ['eyeR', 'head', [-0.058, 1.622, 0.118]],
  ['lidL', 'head', [0.058, 1.662, 0.118]],
  ['lidR', 'head', [-0.058, 1.662, 0.118]],
  ['browL', 'head', [0.06, 1.69, 0.137]],
  ['browR', 'head', [-0.06, 1.69, 0.137]],
  ['mouth', 'head', [0, 1.532, 0.139]],
  ['mouthL', 'head', [0.04, 1.535, 0.13]],
  ['mouthR', 'head', [-0.04, 1.535, 0.13]],
  ['jaw', 'head', [0, 1.532, 0.136]],
  ['mask', 'head', [0, 1.55, 0.1]],
  ['cap', 'head', [0, 1.72, -0.02]],
  ['hair', 'head', [0, 1.65, -0.03]],
]
const only =
  (b: Bone): Skin =>
  () => [B[b], B[b], 0]
const ramp = (v: number, a: number, b: number) => Math.max(0, Math.min(1, (v - a) / (b - a)))
// Body weights blend between neighbours, so joints bend like cloth.
const torso: Skin = (_, y) =>
  y < 1.0
    ? [B.hips, B.spine, ramp(y, 0.94, 1.06)]
    : y < 1.18
      ? [B.spine, B.chest, ramp(y, 1.08, 1.2)]
      : [B.chest, B.neck, ramp(y, 1.4, 1.46)]
const arm =
  (l: boolean): Skin =>
  (x, y) => {
    const a = l ? B.armL : B.armR,
      f = l ? B.foreL : B.foreR,
      h = l ? B.handL : B.handR
    if (y > 1.2) return [a, B.chest, ramp(y, 1.33, 1.42) * 0.55 * (Math.abs(x) < 0.21 ? 1 : 0.4)]
    return y > 0.98 ? [a, f, 1 - ramp(y, 1.07, 1.15)] : [f, h, 1 - ramp(y, 0.86, 0.9)]
  }
const leg =
  (l: boolean): Skin =>
  (_, y) => {
    const a = l ? B.legL : B.legR,
      f = l ? B.shinL : B.shinR,
      h = l ? B.footL : B.footR
    if (y > 0.72) return [a, B.hips, ramp(y, 0.8, 0.94)]
    return y > 0.3 ? [a, f, 1 - ramp(y, 0.44, 0.55)] : [f, h, 1 - ramp(y, 0.07, 0.12)]
  }
const skirt: Skin = (x, y) => [
  B.hips,
  x > 0 ? B.legL : B.legR,
  ramp(0.95 - y, 0, 0.3) * ramp(Math.abs(x), 0, 0.09) * 0.85,
]

export type Outfit = 'scrubs' | 'nurse' | 'casual' | 'dress' | 'gown' | 'suit' | 'paramedic'
export type Look = {
  seed: number
  age: 0 | 1 | 2
  outfit: Outfit
  color?: number
  mark?: string
  vip?: boolean
}
const skins = [0xf6cfb2, 0xeebb95, 0xd99e74, 0xb97a50, 0x8f5a3a, 0x6b4230, 0xf3c6a5, 0xc98d62]
const hairs = [0x2a2024, 0x4a2f22, 0x7a4a2a, 0xb98445, 0xe0b65c, 0xa8452c, 0x3d2b3f, 0x1f2a3a]
const cloth = [
  0xe4604e, 0x3f8fd6, 0xf2b63c, 0x4fae72, 0x9b6bd0, 0xef8a4a, 0x2f9c9c, 0xd95f92, 0x5b6c8f, 0xf0e2c4,
]
const pants = [0x3b4a6b, 0x5a4a42, 0x2f3b45, 0x7a7f8a, 0x4d5b3c, 0x8a6a4c]
const dark = (c: number, k: number) => new T.Color(c).multiplyScalar(k).getHex()
const mix = (a: number, b: number, k: number) => new T.Color(a).lerp(new T.Color(b), k).getHex()

function model(o: Look) {
  const r = rng(o.seed * 733 + 5)
  for (let i = 0; i < 5; i++) r()
  const pick = <X>(l: X[]) => l[Math.floor(r() * l.length) % l.length]
  const skin = pick(skins),
    blush = mix(skin, 0xe8604c, 0.24),
    hair = o.age === 2 ? pick([0xd8d8dc, 0xb9bcc4, 0xf1eee8]) : pick(hairs),
    wide = 0.94 + r() * 0.26 + (o.age === 2 ? 0.05 : 0),
    belly = r() * (o.age ? 0.05 : 0.02),
    style = Math.floor(r() * 9),
    top = o.color ?? pick(cloth),
    low = pick(pants),
    glasses = r() < (o.age === 2 ? 0.6 : 0.22),
    beard = o.age === 1 && style !== 1 && style !== 7 && style !== 4 && r() < 0.3
  const c = new Clay()
  const { outfit } = o
  const medic = outfit === 'scrubs' || outfit === 'nurse' || outfit === 'paramedic'
  const shirt = outfit === 'gown' ? 0x9fdccf : outfit === 'suit' ? 0x2c2f3d : top
  const fabric = { rough: 0.86, pat: outfit === 'gown' ? Pat.dots : Pat.plain }
  const shoe =
      outfit === 'gown'
        ? 0xf4a6b8
        : medic
          ? 0xf7f7f4
          : outfit === 'suit'
            ? 0x1c1c22
            : pick([0xf2f2ee, 0xd8503e, 0x3a3f4c, 0x4aa06a]),
    iris = pick([0x4a2c1c, 0x35587a, 0x3f6b46, 0x2c2320])
  const legs = medic ? dark(top, 0.88) : outfit === 'suit' ? 0x2c2f3d : outfit === 'gown' ? 0x6fb3a6 : low
  const long = outfit === 'suit' || (outfit === 'casual' && r() < 0.45)
  const tunic = outfit === 'dress' || outfit === 'gown'
  // Torso
  c.skin = torso
  const hem = outfit === 'casual' || medic ? 0.845 : 0.9
  const ring = (y: number, rx: number, rz: number, z = 0, flat = 2.5): Ring => ({
    at: [0, y, z],
    rx: rx * wide,
    rz: rz * (0.6 + wide * 0.4),
    flat,
  })
  c.loft(
    shirt,
    [
      ring(hem, 0.166, 0.122, 0.005),
      ring(0.93, 0.162, 0.12 + belly * 0.5, 0.006 + belly * 0.3),
      ring(1.02, 0.152, 0.112 + belly, 0.008 + belly * 0.5),
      ring(1.12, 0.158, 0.114 + belly * 0.7, 0.008 + belly * 0.3),
      ring(1.22, 0.174, 0.12, 0.006, 2.7),
      ring(1.31, 0.184, 0.112, 0, 2.8),
      ring(1.37, 0.168, 0.094, -0.006, 2.6),
      ring(1.408, 0.118, 0.076, -0.01, 2.2),
      ring(1.428, 0.068, 0.062, -0.01, 2),
    ],
    fabric,
  )
  // Neck and neckline
  c.skin = (_, y) => [B.neck, B.head, ramp(y, 1.45, 1.5)]
  c.loft(skin, [
    { at: [0, 1.38, -0.012], rx: 0.062, rz: 0.056 },
    { at: [0, 1.44, -0.01], rx: 0.05, rz: 0.05 },
    { at: [0, 1.52, 0], rx: 0.05, rz: 0.052 },
  ])
  c.skin = torso
  if (medic) {
    c.loft(skin, [
      { at: [0, 1.29, 0.107 + 0.012], rx: 0.004, rz: 0.004 },
      { at: [0, 1.36, 0.088 + 0.008], rx: 0.036, rz: 0.012 },
      { at: [0, 1.418, 0.05], rx: 0.056, rz: 0.02 },
    ])
    c.wire(
      dark(top, 0.72),
      [
        [-0.062, 1.42, 0.044],
        [-0.036, 1.36, 0.1],
        [0, 1.284, 0.124],
        [0.036, 1.36, 0.1],
        [0.062, 1.42, 0.044],
      ],
      0.006,
    )
    c.box(dark(top, 0.82), 0.085 * wide, 1.23, 0.121, 0.07, 0.08, 0.012, {
      bevel: 0.006,
      rot: [-0.06, 0.28, 0],
    })
    c.box(0xffffff, -0.08 * wide, 1.24, 0.127, 0.055, 0.075, 0.008, { bevel: 0.005, rot: [-0.06, -0.26, 0] })
    c.box(0x58a8e0, -0.08 * wide, 1.262, 0.13, 0.055, 0.02, 0.008, { bevel: 0.003, rot: [-0.06, -0.26, 0] })
  }
  if (outfit === 'scrubs') {
    // Stethoscope
    c.wire(
      0x2f3440,
      [
        [-0.05, 1.23, 0.128],
        [-0.078, 1.35, 0.1],
        [-0.07, 1.43, 0.0],
        [0, 1.452, -0.07],
        [0.07, 1.43, 0.0],
        [0.074, 1.35, 0.1],
        [0.042, 1.25, 0.128],
        [0.03, 1.17, 0.13],
      ],
      0.0075,
      { rough: 0.4 },
      40,
    )
    c.tube(0xd6dbe2, 0.03, 1.155, 0.134, 0.042, 0.014, 0.042, {
      metal: 0.9,
      rough: 0.25,
      rot: [Math.PI / 2 - 0.1, 0, 0],
    })
  }
  if (outfit === 'paramedic') {
    for (const y of [1.06, 1.18])
      c.loft(
        0xf6f27a,
        [ring(y - 0.016, 0.164, 0.122 + belly, 0.008), ring(y + 0.016, 0.172, 0.126 + belly * 0.7, 0.008)],
        { glow: 0.25, cap: false },
      )
  }
  if (outfit === 'suit') {
    c.loft(0xffffff, [
      { at: [0, 1.15, 0.122], rx: 0.004, rz: 0.004 },
      { at: [0, 1.32, 0.112], rx: 0.04, rz: 0.014 },
      { at: [0, 1.42, 0.05], rx: 0.058, rz: 0.022 },
    ])
    c.box(0xc8344a, 0, 1.27, 0.126, 0.03, 0.22, 0.012, { rot: [-0.08, 0, 0] })
  }
  if (outfit === 'casual' && r() < 0.4)
    c.loft(
      mix(top, 0xffffff, 0.55),
      [
        ring(1.13, 0.168, 0.125 + belly * 0.72, 0.008),
        ring(1.165, 0.173, 0.127 + belly * 0.5, 0.007, 2.6),
        ring(1.2, 0.179, 0.128 + belly * 0.2, 0.006, 2.7),
      ],
      { cap: false, rough: 0.86 },
    )
  if (outfit === 'casual' && long)
    c.wire(
      dark(top, 0.8),
      [
        [-0.07, 1.42, 0.03],
        [0, 1.4, 0.072],
        [0.07, 1.42, 0.03],
      ],
      0.014,
      { rough: 0.9 },
    )
  // Pelvis and legs
  c.skin = (x, y) =>
    y > 0.9 ? [B.hips, B.hips, 0] : [B.hips, x > 0 ? B.legL : B.legR, ramp(0.9 - y, 0, 0.1) * 0.7]
  c.loft(
    legs,
    [ring(0.76, 0.12, 0.095, 0, 2.2), ring(0.83, 0.156, 0.116, 0.002), ring(0.95, 0.156, 0.116, 0.004)],
    { rough: 0.88 },
  )
  for (const l of [true, false]) {
    const m = l ? 1 : -1
    c.skin = leg(l)
    const pipe = (y: number, k: number, z = 0): Ring => ({
      at: [m * (0.104 - (y - 0.09) * 0.014), y, z],
      rx: k * (0.7 + wide * 0.3),
      rz: k * (0.75 + wide * 0.25),
    })
    c.loft(
      legs,
      [
        pipe(0.055, 0.062, -0.005),
        pipe(0.1, 0.06, -0.006),
        pipe(0.3, 0.063, -0.008),
        pipe(0.46, 0.063),
        pipe(0.54, 0.068, 0.003),
        pipe(0.7, 0.08),
        pipe(0.86, 0.088),
      ],
      { rough: 0.88 },
    )
    c.skin = only(l ? 'footL' : 'footR')
    c.loft(
      shoe,
      [
        { at: [m * 0.106, 0.045, -0.085], rx: 0.03, rz: 0.03 },
        { at: [m * 0.106, 0.052, -0.06], rx: 0.044, rz: 0.044 },
        { at: [m * 0.108, 0.052, 0.0], rx: 0.045, rz: 0.044 },
        { at: [m * 0.112, 0.044, 0.07], rx: 0.05, rz: 0.036 },
        { at: [m * 0.114, 0.036, 0.125], rx: 0.044, rz: 0.028 },
        { at: [m * 0.114, 0.032, 0.152], rx: 0.022, rz: 0.016 },
      ],
      { rough: 0.55 },
    )
    c.box(outfit === 'suit' ? 0x111114 : 0xffffff, m * 0.11, 0.012, 0.03, 0.096, 0.024, 0.25, {
      bevel: 0.012,
    })
  }
  if (tunic) {
    c.skin = skirt
    const long = outfit === 'gown' ? 0.6 : 0.64
    c.loft(
      shirt,
      [
        ring(long, 0.196, 0.158, 0.01, 2.2),
        ring(0.72, 0.186, 0.146, 0.008, 2.2),
        ring(0.83, 0.174, 0.132, 0.005),
        ring(0.95, 0.158, 0.118 + belly * 0.5, 0.006),
      ],
      { ...fabric, cap: false },
    )
    if (outfit === 'dress')
      c.loft(
        dark(top, 0.7),
        [ring(0.955, 0.162, 0.123 + belly * 0.6, 0.007), ring(1.0, 0.157, 0.118 + belly, 0.008)],
        { cap: false },
      )
  }
  // Arms
  for (const l of [true, false]) {
    const m = l ? 1 : -1
    c.skin = arm(l)
    const tubeAt = (t: number, k: number): Ring => {
      // Shoulder, elbow, wrist
      const A: V3 = [0.172, 1.362, -0.004],
        E: V3 = [0.234, 1.11, -0.005],
        W: V3 = [0.264, 0.872, 0.01]
      const [p, q, u] = t < 1 ? [A, E, t] : [E, W, t - 1]
      return {
        at: [m * (p[0] + (q[0] - p[0]) * u), p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u],
        rx: k,
        rz: k,
      }
    }
    c.loft(skin, [
      tubeAt(0.35, 0.044),
      tubeAt(0.7, 0.043),
      tubeAt(1, 0.04),
      tubeAt(1.3, 0.042),
      tubeAt(1.7, 0.033),
      tubeAt(2, 0.027),
    ])
    const end = long ? 1.84 : 0.62
    c.loft(
      shirt,
      long
        ? [
            tubeAt(end, 0.038),
            tubeAt(1.6, 0.044),
            tubeAt(1.2, 0.05),
            tubeAt(1, 0.05),
            tubeAt(0.6, 0.055),
            tubeAt(0.25, 0.062),
            tubeAt(0, 0.06),
            tubeAt(-0.12, 0.04),
          ].reverse()
        : [tubeAt(-0.12, 0.04), tubeAt(0, 0.06), tubeAt(0.2, 0.063), tubeAt(0.42, 0.061), tubeAt(end, 0.063)],
      fabric,
    )
    if (o.mark === 'swollen' && l) c.ball(mix(skin, 0xe8604c, 0.45), m * 0.246, 1.0, 0, 0.13, 0.2, 0.13)
    if (o.mark === 'sling' && l)
      c.loft(0xf2f4f6, [tubeAt(0.85, 0.056), tubeAt(1.2, 0.06), tubeAt(1.75, 0.054)], { rough: 0.95 })
    c.skin = only(l ? 'handL' : 'handR')
    const glove = medic ? 0x8fd3ea : skin
    c.loft(glove, [
      { at: [m * 0.263, 0.885, 0.01], rx: 0.026, rz: 0.028 },
      { at: [m * 0.267, 0.845, 0.014], rx: 0.024, rz: 0.04 },
      { at: [m * 0.268, 0.8, 0.016], rx: 0.021, rz: 0.042 },
      { at: [m * 0.266, 0.785, 0.016], rx: 0.016, rz: 0.036 },
    ])
    for (let f = 0; f < 4; f++)
      c.limb(
        glove,
        [m * 0.267, 0.802, -0.014 + f * 0.02],
        [m * 0.256, 0.73 - (f === 1 || f === 2 ? 0.008 : 0) + (f === 0 ? 0.01 : 0), -0.012 + f * 0.02],
        0.0115,
        0.0095,
        { sides: 7 },
      )
    c.limb(glove, [m * 0.257, 0.85, 0.044], [m * 0.238, 0.79, 0.06], 0.013, 0.0105, { sides: 7 })
    if (o.mark === 'bandage' && l)
      c.loft(
        0xf6f6f2,
        [
          { at: [m * 0.267, 0.84, 0.014], rx: 0.032, rz: 0.048 },
          { at: [m * 0.268, 0.79, 0.016], rx: 0.03, rz: 0.05 },
        ],
        { rough: 0.95 },
      )
    if (o.mark === 'splinter' && l)
      c.limb(0x8a5a30, [m * 0.255, 0.74, 0.02], [m * 0.22, 0.62, 0.06], 0.007, 0.012, { sides: 6 })
  }
  if (o.mark === 'leg') {
    c.skin = leg(true)
    c.loft(
      0xf2f4f6,
      [
        { at: [0.102, 0.2, -0.005], rx: 0.074, rz: 0.076 },
        { at: [0.1, 0.4, -0.004], rx: 0.08, rz: 0.082 },
      ],
      { rough: 0.95 },
    )
    for (const x of [-1, 1]) c.box(0xc79a62, 0.1 + x * 0.082, 0.3, 0, 0.014, 0.34, 0.05)
  }
  // Head: a sphere with a narrower jaw
  c.skin = only('head')
  const g = new T.SphereGeometry(0.5, 26, 18),
    P = g.getAttribute('position')
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i) * 2,
      z = P.getZ(i) * 2
    const y = P.getY(i) * 2
    const jaw = Math.max(0, -y)
    x *= 1 - jaw * jaw * 0.3 - Math.max(0, y) * 0.02
    z *= 1 - jaw * jaw * (z > 0 ? 0.12 : 0.34)
    if (z > 0 && y > -0.2 && y < 0.35) z *= 1 - 0.045 * Math.cos(((y - 0.08) / 0.27) * 1.57) // eye line
    P.setXYZ(i, x * 0.139, y * 0.166, z * 0.146)
  }
  g.computeVertexNormals()
  c.mesh(g, skin, 0, 1.612, 0, 1, 1, 1, { rough: 0.58 })
  g.dispose()
  for (const m of [1, -1]) {
    c.ball(skin, m * 0.139, 1.605, -0.008, 0.032, 0.062, 0.045)
    c.ball(blush, m * 0.139 + m * 0.006, 1.605, -0.004, 0.018, 0.036, 0.026)
    c.ball(blush, m * 0.082, 1.566, 0.099, 0.052, 0.034, 0.03, { rough: 0.7 })
  }
  if (o.mark === 'ear') c.ball(0xf0563e, 0.143, 1.605, -0.008, 0.045, 0.082, 0.058, { glow: 0.25 })
  c.ball(o.mark === 'nose' ? 0xf0664e : mix(skin, blush, 0.35), 0, 1.583, 0.146, 0.034, 0.032, 0.036, {
    glow: o.mark === 'nose' ? 0.15 : 0,
  })
  // Eyes, lids, brows and mouth sit on their own bones
  for (const l of [true, false]) {
    const m = l ? 1 : -1
    c.skin = only('head')
    c.ball(0xffffff, m * 0.058, 1.622, 0.116, 0.052, 0.062, 0.036, { rough: 0.25 })
    c.skin = only(l ? 'eyeL' : 'eyeR')
    c.ball(iris, m * 0.057, 1.62, 0.13, 0.031, 0.037, 0.012, { rough: 0.2 })
    c.ball(0x0d0d12, m * 0.057, 1.62, 0.134, 0.018, 0.022, 0.009, { rough: 0.1 })
    c.ball(0xffffff, m * 0.057 + 0.007, 1.629, 0.1375, 0.008, 0.008, 0.005, { glow: 0.8 })
    c.skin = only(l ? 'lidL' : 'lidR')
    c.ball(mix(skin, 0x7a3b2c, 0.12), m * 0.058, 1.622, 0.118, 0.06, 0.07, 0.046, { rough: 0.6 })
    c.skin = only(l ? 'browL' : 'browR')
    c.limb(
      hair === 0xf1eee8 ? 0xd2cfc8 : dark(hair, 0.85),
      [m * 0.036, 1.688, 0.139],
      [m * 0.082, 1.689, 0.124],
      0.0075,
      0.005,
      { sides: 6 },
    )
  }
  c.skin = (x) =>
    Math.abs(x) < 0.006
      ? [B.mouth, B.mouth, 0]
      : [B.mouth, x > 0 ? B.mouthL : B.mouthR, ramp(Math.abs(x), 0, 0.034)]
  c.wire(
    0x7c2f2c,
    [
      [-0.036, 1.533, 0.129],
      [-0.018, 1.532, 0.1365],
      [0, 1.5315, 0.139],
      [0.018, 1.532, 0.1365],
      [0.036, 1.533, 0.129],
    ],
    0.0055,
    {},
    14,
  )
  c.skin = only('jaw')
  c.ball(0x5a1f22, 0, 1.532, 0.129, 0.052, 0.05, 0.026)
  c.ball(0xe8757a, 0, 1.52, 0.134, 0.034, 0.02, 0.02)
  c.skin = only('mask')
  c.loft(
    0xbfe6f2,
    [
      { at: [0, 1.488, 0.068], rx: 0.085, rz: 0.074, flat: 2.4 },
      { at: [0, 1.53, 0.068], rx: 0.112, rz: 0.088, flat: 2.4 },
      { at: [0, 1.585, 0.062], rx: 0.126, rz: 0.092, flat: 2.4 },
    ],
    { rough: 0.9, cap: false },
  )
  // Hair above the ears tucks in under a theatre cap.
  c.skin = (_, y) => [y > 1.6 ? B.hair : B.head, B.head, 0]
  const H = { rough: 0.72 }
  const dome = (k = 1, tilt = -0.34, drop = 0) => {
    const d = new T.SphereGeometry(0.5, 22, 9, 0, 6.2832, 0, 1.72)
    c.mesh(d, hair, 0, 1.63 + drop, -0.012, 0.31 * k, 0.345 * k, 0.33 * k, { ...H, rot: [tilt, 0, 0] })
    d.dispose()
  }
  if (style === 5 || (o.age === 2 && style < 3)) {
    for (const m of [1, -1]) {
      c.ball(hair, m * 0.122, 1.625, -0.04, 0.07, 0.11, 0.13, H)
      c.ball(hair, m * 0.07, 1.585, -0.115, 0.12, 0.13, 0.08, H)
    }
  } else if (style === 0) {
    dome(1.0)
    for (let i = 0; i < 6; i++)
      c.ball(
        hair,
        -0.085 + i * 0.034,
        1.742 - Math.abs(i - 1.5) * 0.006,
        0.103 - Math.abs(i - 2.5) * 0.009,
        0.062,
        0.05,
        0.06,
        { ...H, rot: [0, 0, 0.5] },
      )
  } else if (style === 1) {
    dome(1.05)
    for (const m of [1, -1])
      c.loft(
        hair,
        [
          { at: [m * 0.118, 1.5, -0.005], rx: 0.026, rz: 0.05 },
          { at: [m * 0.142, 1.58, 0.0], rx: 0.034, rz: 0.075 },
          { at: [m * 0.125, 1.69, 0.0], rx: 0.045, rz: 0.09 },
        ],
        H,
      )
    c.loft(
      hair,
      [
        { at: [0, 1.49, -0.09], rx: 0.115, rz: 0.045 },
        { at: [0, 1.58, -0.1], rx: 0.14, rz: 0.06 },
        { at: [0, 1.7, -0.08], rx: 0.13, rz: 0.07 },
      ],
      H,
    )
    c.ball(hair, 0.03, 1.745, 0.085, 0.17, 0.05, 0.07, { ...H, rot: [0, 0, -0.25] })
  } else if (style === 2) {
    dome(1.02)
    c.ball(hair, 0, 1.82, -0.06, 0.13, 0.12, 0.13, H)
    c.ring(top, 0, 1.775, -0.05, 0.045, 0.012, { rot: [1.3, 0, 0] })
    c.ball(hair, -0.03, 1.75, 0.09, 0.16, 0.045, 0.06, { ...H, rot: [0, 0, 0.2] })
  } else if (style === 3) {
    const q = rng(o.seed + 3)
    for (let i = 0; i < 46; i++) {
      const y = 0.02 + q() * 0.98,
        a = q() * 6.283,
        k = Math.sqrt(1 - y * y)
      const z = Math.sin(a) * k
      if (z > 0.35 && y < 0.62) continue
      c.nub(
        i % 3 ? hair : dark(hair, 1.25),
        Math.cos(a) * k * 0.142,
        1.628 + y * 0.165,
        z * 0.145 - 0.014,
        0.085 + q() * 0.03,
        undefined,
        undefined,
        H,
      )
    }
  } else if (style === 4) {
    dome(1.02)
    c.ball(hair, 0.02, 1.748, 0.088, 0.17, 0.046, 0.062, { ...H, rot: [0, 0, -0.2] })
    c.loft(
      hair,
      [
        { at: [0, 1.7, -0.13], rx: 0.03, rz: 0.03 },
        { at: [0, 1.68, -0.19], rx: 0.045, rz: 0.045 },
        { at: [0, 1.56, -0.215], rx: 0.042, rz: 0.04 },
        { at: [0, 1.43, -0.19], rx: 0.012, rz: 0.012 },
      ],
      H,
    )
    c.ring(top, 0, 1.695, -0.155, 0.032, 0.011, { rot: [0.4, 0, 0] })
  } else if (style === 6) {
    dome(0.99)
    for (let i = 0; i < 9; i++) {
      const a = -0.95 + i * 0.24
      c.cone(
        hair,
        Math.sin(a * 1.3) * 0.05,
        1.755 + Math.cos(a) * 0.045,
        Math.sin(-a) * 0.1 + 0.005,
        0.075,
        0.13,
        0.075,
        { ...H, rot: [-a, 0, Math.sin(i * 2.1) * 0.35], sides: 8 },
      )
    }
  } else if (style === 7) {
    dome(1.05)
    c.loft(
      hair,
      [
        { at: [0, 1.28, -0.125], rx: 0.09, rz: 0.03 },
        { at: [0, 1.4, -0.135], rx: 0.135, rz: 0.04 },
        { at: [0, 1.56, -0.105], rx: 0.15, rz: 0.06 },
        { at: [0, 1.7, -0.07], rx: 0.14, rz: 0.08 },
      ],
      H,
    )
    for (const m of [1, -1])
      c.loft(
        hair,
        [
          { at: [m * 0.13, 1.4, -0.03], rx: 0.02, rz: 0.04 },
          { at: [m * 0.146, 1.53, -0.01], rx: 0.026, rz: 0.06 },
          { at: [m * 0.13, 1.69, 0.0], rx: 0.04, rz: 0.09 },
        ],
        H,
      )
    c.ball(hair, -0.04, 1.75, 0.085, 0.15, 0.05, 0.066, { ...H, rot: [0, 0, 0.3] })
  } else {
    dome(0.985)
    const hat = pick([0xe85d4c, 0x3f7fd0, 0xf0b93a, 0x57a66a])
    if (!medic) {
      const d = new T.SphereGeometry(0.5, 24, 10, 0, 6.2832, 0, 1.5)
      c.mesh(d, hat, 0, 1.665, -0.012, 0.325, 0.33, 0.335, { rough: 0.95, rot: [-0.2, 0, 0] })
      d.dispose()
      c.ring(mix(hat, 0xffffff, 0.4), 0, 1.682, -0.012, 0.155, 0.02, {
        rot: [Math.PI / 2 - 0.2, 0, 0],
        rough: 0.95,
      })
      c.ball(0xffffff, 0, 1.85, -0.045, 0.075, 0.075, 0.075, { rough: 1 })
    }
  }
  c.skin = only('head')
  if (beard) {
    c.loft(
      hair,
      [
        { at: [0, 1.452, 0.06], rx: 0.045, rz: 0.03 },
        { at: [0, 1.485, 0.066], rx: 0.083, rz: 0.062 },
        { at: [0, 1.52, 0.045], rx: 0.112, rz: 0.08 },
        { at: [0, 1.56, 0.01], rx: 0.133, rz: 0.09 },
      ],
      H,
    )
    c.ball(skin, 0, 1.53, 0.112, 0.085, 0.036, 0.05)
    c.ball(hair, 0, 1.553, 0.138, 0.075, 0.018, 0.022, H)
  }
  if (glasses) {
    for (const m of [1, -1]) {
      c.ring(0x2d2f3a, m * 0.058, 1.62, 0.146, 0.039, 0.0045, { rough: 0.3 })
      c.limb(0x2d2f3a, [m * 0.095, 1.625, 0.135], [m * 0.138, 1.62, 0.0], 0.0035, 0.0035, { sides: 5 })
    }
    c.limb(0x2d2f3a, [-0.02, 1.625, 0.151], [0.02, 1.625, 0.151], 0.0035, 0.0035, { sides: 5 })
  }
  if (o.vip) {
    for (const m of [1, -1]) c.ball(0x17171f, m * 0.056, 1.622, 0.143, 0.082, 0.06, 0.02, { rough: 0.08 })
    c.limb(0xe8c15a, [-0.13, 1.632, 0.1], [0.13, 1.632, 0.1], 0.004, 0.004)
  }
  if (o.mark === 'bump') {
    c.ball(mix(skin, 0xe8604c, 0.5), 0.06, 1.755, 0.07, 0.07, 0.085, 0.07)
    c.box(0xf7d9a8, 0.07, 1.735, 0.108, 0.06, 0.02, 0.012, { rot: [-0.6, 0.4, 0.5], bevel: 0.004 })
    c.box(0xf7d9a8, 0.07, 1.736, 0.109, 0.06, 0.02, 0.012, { rot: [-0.6, 0.4, -0.7], bevel: 0.004 })
  }
  if (o.mark === 'scarf') {
    c.skin = torso
    c.loft(
      0xe85d4c,
      [
        { at: [0, 1.4, 0], rx: 0.1, rz: 0.095 },
        { at: [0, 1.435, 0.004], rx: 0.112, rz: 0.104 },
        { at: [0, 1.47, 0], rx: 0.095, rz: 0.09 },
      ],
      { rough: 1 },
    )
    c.box(0xe85d4c, 0.05, 1.3, 0.125, 0.07, 0.2, 0.03, { rough: 1, rot: [-0.12, 0, 0.1] })
    c.skin = only('head')
    c.limb(0xffffff, [-0.02, 1.535, 0.14], [-0.075, 1.54, 0.2], 0.006, 0.006, { sides: 6 })
    c.ball(0xff5040, -0.077, 1.54, 0.202, 0.016, 0.016, 0.016)
  }
  // Theatre cap, hidden until its bone grows.
  c.skin = only('cap')
  const d = new T.SphereGeometry(0.5, 22, 9, 0, 6.2832, 0, 1.62)
  c.mesh(d, medic ? mix(top, 0xffffff, 0.2) : 0xbfe6f2, 0, 1.645, -0.018, 0.345, 0.38, 0.365, {
    rough: 0.95,
    rot: [-0.32, 0, 0],
  })
  d.dispose()
  return c.build()
}
const cache = new Map<string, { g: T.BufferGeometry; used: number }>()
function geometry(o: Look) {
  const key = JSON.stringify(o)
  let e = cache.get(key)
  if (!e) {
    e = { g: model(o), used: 0 }
    e.g.userData.shared = true
    cache.set(key, e)
  }
  e.used = performance.now()
  if (cache.size > 40) {
    const [k, old] = [...cache].sort((a, b) => a[1].used - b[1].used)[0]
    old.g.dispose()
    cache.delete(k)
  }
  return e.g
}
export const forget = () => {
  for (const e of cache.values()) e.g.dispose()
  cache.clear()
}
export type Act =
  | 'idle'
  | 'sit'
  | 'perch'
  | 'lie'
  | 'push'
  | 'carry'
  | 'tray'
  | 'operate'
  | 'cpr'
  | 'type'
  | 'sleepwalk'
  | 'cheer'
  | 'floor'
  | 'wave'
export type Mood = 'calm' | 'happy' | 'sad' | 'pain' | 'sleep' | 'angry' | 'laugh' | 'focus'
export type State = {
  act: Act
  speed: number
  mood: Mood
  mask?: boolean
  cap?: boolean
  look?: number // head turn, radians
  nod?: number
  ache?: string // hand rests on the sore part
  sneeze?: number // 0..1
  talk?: boolean
  kick?: number
}
const E = new T.Euler()
export const scaleOf = (o: { seed: number; age: number }) =>
  o.age === 0 ? 0.72 : o.age === 2 ? 0.95 : 0.98 + ((o.seed * 37) % 10) / 120
export class Person {
  readonly root = new T.Group()
  private inner = new T.Group()
  readonly mesh: T.SkinnedMesh
  private bones: T.Bone[] = []
  private pose = new Float32Array(rest.length * 3)
  private goal = new Float32Array(rest.length * 3)
  private phase = Math.random() * 10
  private blink = Math.random() * 3
  private glance = 0
  private glanceT = 0
  private y = 0
  private tilt = 0
  private fresh = true
  private scale: number
  head = new T.Vector3()
  constructor(
    parent: T.Object3D,
    readonly look: Look,
    material: ClayMaterial,
  ) {
    for (const [name, up, at] of rest) {
      const b = new T.Bone(),
        base = up ? rest[B[up]][2] : [0, 0, 0]
      b.name = name
      b.position.set(at[0] - base[0], at[1] - base[1], at[2] - base[2])
      b.userData.y = b.position.y
      b.userData.x = b.position.x
      if (up) this.bones[B[up]].add(b)
      this.bones.push(b)
    }
    this.mesh = new T.SkinnedMesh(geometry(look), material)
    this.mesh.add(this.bones[0])
    this.mesh.bind(new T.Skeleton(this.bones))
    this.mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0.9, 0), 1.4)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.inner.add(this.mesh)
    this.root.add(this.inner)
    this.scale = scaleOf(look)
    this.inner.scale.setScalar(this.scale)
    if (look.age === 0) this.bones[B.head].scale.setScalar(1.28)
    parent.add(this.root)
  }
  bone = (n: Bone) => this.bones[B[n]]
  private set(n: Bone, x: number, y = 0, z = 0) {
    const i = B[n] * 3
    this.goal[i] = x
    this.goal[i + 1] = y
    this.goal[i + 2] = z
  }
  private both(n: 'arm' | 'fore' | 'leg' | 'shin' | 'hand' | 'foot', x: number, y = 0, z = 0) {
    this.set((n + 'L') as Bone, x, y, z)
    this.set((n + 'R') as Bone, x, -y, -z)
  }
  update(dt: number, t: number, s: State) {
    const walk = Math.min(1, s.speed / 1.2),
      run = ramp(s.speed, 3.4, 5.4)
    this.phase += dt * ((s.speed * (3.1 - run * 0.75)) / this.scale + 0)
    const p = this.phase,
      a = Math.sin(p),
      still = 1 - walk,
      breath = Math.sin(t * 1.7 + this.look.seed)
    this.goal.fill(0)
    let y = 0,
      tilt = 0,
      rate = 14
    // Walk cycle first, then the upper body for the task.
    const stride = 0.52 + run * 0.38
    this.set('legL', -a * stride * walk)
    this.set('legR', a * stride * walk)
    const bendL = Math.max(0, Math.cos(p)) * (0.75 + run * 0.75),
      bendR = Math.max(0, -Math.cos(p)) * (0.75 + run * 0.75)
    this.set('shinL', (0.06 + bendL) * walk)
    this.set('shinR', (0.06 + bendR) * walk)
    this.set('footL', (a * 0.28 - bendL * 0.1) * walk)
    this.set('footR', (-a * 0.28 - bendR * 0.1) * walk)
    this.set('armL', a * (0.42 + run * 0.4) * walk + breath * 0.012, 0, 0.07 + breath * 0.012)
    this.set('armR', -a * (0.42 + run * 0.4) * walk + breath * 0.012, 0, -0.07 - breath * 0.012)
    this.both('fore', -0.18 - run * 1.05 - walk * 0.12, 0, 0)
    this.set('hips', walk * 0.02, a * 0.07 * walk, Math.cos(p) * 0.03 * walk)
    this.set(
      'spine',
      0.02 + run * 0.12 + breath * 0.012 * still,
      -a * 0.06 * walk,
      Math.sin(t * 0.6 + this.look.seed) * 0.018 * still,
    )
    this.set('chest', breath * 0.018, -a * 0.05 * walk)
    y = (Math.abs(Math.cos(p)) - 0.5) * (0.03 + run * 0.035) * walk
    switch (s.act) {
      case 'sit':
      case 'perch':
        this.both('leg', -1.5, 0, s.act === 'sit' ? 0.06 : 0.04)
        this.both('shin', 1.45 + (s.act === 'perch' ? Math.sin(t * 1.4 + this.look.seed) * 0.08 : 0))
        if (s.kick) this.set('shinR', 1.45 - s.kick * 1.2)
        this.both('arm', -0.12, 0, 0.1)
        this.both('fore', -1.05, 1.2)
        this.set('spine', 0.06 + breath * 0.015)
        y = s.act === 'sit' ? -0.4 : -0.02
        break
      case 'lie':
      case 'floor':
        tilt = -Math.PI / 2
        this.both('arm', 0.04, 0, -0.05)
        this.both('fore', -0.14)
        this.both('leg', 0, 0, 0.05)
        this.both('shin', 0.04)
        this.both('foot', 0.5)
        this.set('chest', breath * 0.03)
        if (s.act === 'floor') {
          this.set('armL', 0, 0, 1.3)
          this.set('foreL', -0.7)
          this.set('legR', -0.1, 0, -0.25)
        }
        break
      case 'push':
        this.both('arm', -0.95, 0, 0.02)
        this.both('fore', -0.42)
        this.set('spine', 0.13 + run * 0.1)
        break
      case 'carry':
        this.both('arm', -0.7, 0, 0.02)
        this.both('fore', -0.95)
        this.set('spine', -0.05)
        break
      case 'tray':
        this.set('armR', -0.5, 0, -0.1)
        this.set('foreR', -1.35)
        break
      case 'operate':
        this.set('spine', 0.24 + breath * 0.01)
        this.set('chest', 0.12)
        this.set('neck', 0.2)
        this.set('armL', -0.78, 0, 0.02)
        this.set('armR', -0.82 + Math.sin(t * 2.3) * 0.05, 0, -0.02 + Math.sin(t * 1.7) * 0.05)
        this.set('foreL', -0.72, 0.4)
        this.set('foreR', -0.76 + Math.sin(t * 3.1) * 0.06, -0.4)
        break
      case 'cpr': {
        const d = Math.max(0, Math.sin(t * 11.5))
        this.set('spine', 0.5 + d * 0.16)
        this.set('chest', 0.25)
        this.set('armL', -0.95, 0, -0.28)
        this.set('armR', -0.95, 0, 0.28)
        this.both('fore', -0.05)
        if (s.kick) {
          this.both('leg', -0.35)
          this.both('shin', 1.9)
          y = -0.42
        }
        rate = 30
        break
      }
      case 'type':
        this.both('arm', -0.62, 0, 0.02)
        this.set('foreL', -0.95 + Math.sin(t * 13) * 0.04, 0.3)
        this.set('foreR', -0.95 + Math.sin(t * 11 + 1) * 0.04, -0.3)
        break
      case 'sleepwalk':
        this.both('arm', -1.5 + Math.sin(t * 1.3) * 0.05)
        this.both('fore', -0.05)
        this.both('hand', 0.5)
        this.set('head', 0.12, 0, 0.16)
        break
      case 'cheer':
        this.set('armL', -2.7 + Math.sin(t * 9) * 0.2, 0, 0.35)
        this.set('armR', -2.7 - Math.sin(t * 9) * 0.2, 0, -0.35)
        this.both('fore', -0.4)
        y = Math.abs(Math.sin(t * 6)) * 0.07
        break
      case 'wave':
        this.set('armR', -2.5, 0, -0.5)
        this.set('foreR', -0.5, 0, Math.sin(t * 9) * 0.45)
        break
    }
    // A sore spot pulls a hand toward it.
    if (s.ache && ['idle', 'sit', 'perch'].includes(s.act)) {
      const hold: Record<string, [Bone, V3, Bone, V3]> = {
        belly: ['armL', [-0.35, 0, -0.15], 'foreL', [-1.35, 0.9, 0]],
        heart: ['armR', [-0.62, 0, 0.18], 'foreR', [-1.6, -0.9, 0]],
        sling: ['armL', [-0.3, 0, 0.02], 'foreL', [-1.5, 0.75, 0]],
        ear: ['armL', [-1.6, 0, 0.7], 'foreL', [-2.05, 0, 0]],
        bump: ['armR', [-1.9, 0, -0.6], 'foreR', [-1.9, 0, 0]],
        bandage: ['armL', [-0.85, 0, -0.05], 'foreL', [-1.15, 0.3, 0]],
        splinter: ['armL', [-0.85, 0, -0.05], 'foreL', [-1.15, 0.3, 0]],
      }
      const h = hold[s.ache]
      if (h) {
        this.set(h[0], ...h[1])
        this.set(h[2], ...h[3])
      }
      if (s.ache === 'belly' || s.ache === 'heart') this.set('spine', 0.2 + breath * 0.02)
    }
    // Head: follow something, glance around, or droop.
    this.glanceT -= dt
    if (this.glanceT < 0) {
      this.glanceT = 1.2 + Math.random() * 3.5
      this.glance = (Math.random() - 0.5) * 1.1
    }
    const turn = s.look ?? this.glance * (s.act === 'lie' ? 0.4 : 0.7) * still
    if (s.act !== 'sleepwalk')
      this.set(
        'head',
        (s.nod ?? 0) +
          (s.mood === 'sad' ? 0.18 : 0) +
          breath * 0.012 -
          (s.mood === 'laugh' ? 0.2 + Math.sin(t * 16) * 0.06 : 0),
        T.MathUtils.clamp(turn, -1.1, 1.1) * 0.7,
        0,
      )
    this.set('neck', this.goal[B.neck * 3], T.MathUtils.clamp(turn, -1.1, 1.1) * 0.3)
    if (s.sneeze) {
      const k = s.sneeze
      this.set('head', k < 0.6 ? -0.5 * (k / 0.6) : 0.75)
      this.set('spine', k < 0.6 ? -0.12 : 0.4)
      rate = 26
    }
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * rate)
    for (let i = 0; i < this.pose.length; i++) this.pose[i] += (this.goal[i] - this.pose[i]) * k
    this.y += (y - this.y) * k
    this.tilt += (tilt - this.tilt) * (this.fresh ? 1 : 1 - Math.exp(-dt * 8))
    this.fresh = false
    for (let i = 0; i < 17; i++)
      this.bones[i].quaternion.setFromEuler(
        E.set(this.pose[i * 3], this.pose[i * 3 + 1], this.pose[i * 3 + 2]),
      )
    this.inner.position.y = this.y * this.scale
    this.inner.rotation.x = this.tilt
    this.face(dt, t, s, turn)
    this.bone('head').getWorldPosition(this.head)
  }
  private face(dt: number, t: number, s: State, turn: number) {
    this.blink -= dt
    if (this.blink < -0.13) this.blink = 1.4 + Math.random() * 3.6
    const m = s.mood,
      closed =
        m === 'sleep'
          ? 1
          : this.blink < 0
            ? 1
            : m === 'pain'
              ? 0.45
              : m === 'laugh'
                ? 0.8
                : m === 'sad'
                  ? 0.28
                  : m === 'focus' || m === 'angry'
                    ? 0.22
                    : 0.04
    for (const l of ['L', 'R'] as const) {
      const side = l === 'L' ? 1 : -1
      const lid = this.bone(('lid' + l) as Bone)
      lid.scale.y += (Math.max(0.03, closed) - lid.scale.y) * Math.min(1, dt * 30)
      lid.scale.x = lid.scale.z = lid.scale.y < 0.06 ? 0.3 : 1
      const eye = this.bone(('eye' + l) as Bone)
      eye.position.x = eye.userData.x + T.MathUtils.clamp(turn, -1, 1) * 0.0085
      eye.position.y = eye.userData.y - (s.nod ?? 0) * 0.008
      const brow = this.bone(('brow' + l) as Bone)
      const lift =
          m === 'happy' || m === 'laugh'
            ? 0.009
            : m === 'pain' || m === 'sad'
              ? 0.004
              : m === 'angry' || m === 'focus'
                ? -0.011
                : 0,
        lean = m === 'pain' || m === 'sad' ? 0.42 : m === 'angry' || m === 'focus' ? -0.36 : 0.02
      brow.position.y += (brow.userData.y + lift - brow.position.y) * Math.min(1, dt * 10)
      brow.rotation.z += (-lean * side - brow.rotation.z) * Math.min(1, dt * 10)
      const curl =
        m === 'happy' || m === 'laugh' ? 0.017 : m === 'pain' || m === 'sad' || m === 'angry' ? -0.014 : 0.004
      const corner = this.bone(('mouth' + l) as Bone)
      corner.position.y += (corner.userData.y + curl - corner.position.y) * Math.min(1, dt * 10)
    }
    const mid = this.bone('mouth')
    const dip = m === 'happy' || m === 'laugh' ? -0.007 : m === 'pain' || m === 'sad' ? 0.006 : 0
    mid.position.y += (mid.userData.y + dip - mid.position.y) * Math.min(1, dt * 10)
    const open = s.talk
      ? 0.35 + 0.35 * Math.sin(t * 17)
      : m === 'laugh'
        ? 0.75 + Math.sin(t * 16) * 0.2
        : m === 'pain'
          ? 0.3 + Math.sin(t * 2.2) * 0.25
          : m === 'sleep'
            ? 0.16 + Math.sin(t * 1.6) * 0.1
            : 0.01
    const jaw = this.bone('jaw')
    jaw.scale.y += (Math.max(0.01, open) - jaw.scale.y) * Math.min(1, dt * 24)
    jaw.scale.x = jaw.scale.z = jaw.scale.y < 0.05 ? 0.05 : 0.7 + jaw.scale.y * 0.3
    this.bone('mask').scale.setScalar(s.mask ? 1 : 0.001)
    this.bone('cap').scale.setScalar(s.cap ? 1 : 0.001)
    this.bone('hair').scale.setScalar(s.cap ? 0.7 : 1)
  }
  dispose() {
    this.mesh.skeleton.dispose()
    this.root.removeFromParent()
  }
}
