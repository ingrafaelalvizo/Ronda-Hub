// A right hand in a coated caving glove, with the sleeve of the oversuit. Every grip is its own model, so the cloth folds
// where the fingers really bend. Modelled with fingers along +y, the palm facing +z and the thumb at +x, then turned so
// that whatever it holds runs along y through the origin and the arm comes from +z.
import {
  bump,
  clamp,
  crumple,
  fbm,
  flip,
  limb,
  melt,
  mix,
  move,
  noise,
  pipe,
  put,
  ring,
  ss,
  turn,
  unput,
  type Model,
  type Part,
  type S,
  type V3,
} from './kit'

type Finger = [mcp: number, pip: number, dip: number, splay?: number]
type Pose = {
  f: [Finger, Finger, Finger, Finger]
  thumb: [V3, V3, V3, V3]
  hold: V3
  wrist?: number
  side?: number
}
const rad = Math.PI / 180
const roots: V3[] = [
  [0.029, 0.09, -0.003],
  [0.008, 0.094, -0.006],
  [-0.0125, 0.089, -0.005],
  [-0.031, 0.079, -0.002],
]
const bones = [
  [0.044, 0.027, 0.021],
  [0.049, 0.031, 0.022],
  [0.045, 0.029, 0.021],
  [0.035, 0.021, 0.019],
]
const thick = [
  [0.0108, 0.0101, 0.0094, 0.0082],
  [0.0112, 0.0104, 0.0096, 0.0084],
  [0.0107, 0.0099, 0.0092, 0.0081],
  [0.0096, 0.0088, 0.0082, 0.0073],
]
type Seg = { a: V3; b: V3; ra: number; rb: number; palm: V3; tip: number }
const glove = (p: Pose) => {
  const segs: Seg[] = []
  p.f.forEach((f, i) => {
    let at = roots[i],
      angle = 0
    const s = (f[3] ?? 0) * rad
    for (let k = 0; k < 3; k++) {
      angle += f[k]! * rad
      const l = bones[i][k],
        c = Math.cos(angle),
        b: V3 = [at[0] + Math.sin(s) * l * c, at[1] + Math.cos(s) * l * c, at[2] + Math.sin(angle) * l]
      segs.push({
        a: at,
        b,
        ra: thick[i][k],
        rb: thick[i][k + 1],
        palm: [0, -Math.sin(angle), Math.cos(angle)],
        tip: k === 2 ? 1 : 0,
      })
      at = b
    }
  })
  const t = p.thumb,
    tr = [0.0165, 0.0128, 0.0116, 0.0092]
  for (let k = 0; k < 3; k++)
    segs.push({
      a: t[k],
      b: t[k + 1],
      ra: tr[k],
      rb: tr[k + 1],
      palm: [-0.75, 0.1, 0.65],
      tip: k === 2 ? 1 : 0,
    })
  const fingers = [0, 1, 2, 3].map((i) =>
    melt(0.005, ...segs.slice(i * 3, i * 3 + 3).map((s) => limb(s.a, s.b, s.ra, s.rb))),
  )
  const palm = melt(
    0.016,
    limb([0.0215, 0.016, 0], roots[0], 0.0135, 0.0128),
    limb([0.007, 0.012, -0.002], roots[1], 0.0145, 0.0132),
    limb([-0.0085, 0.013, -0.002], roots[2], 0.014, 0.0126),
    limb([-0.02, 0.018, 0.001], roots[3], 0.0135, 0.0115),
    limb([0.013, 0.02, 0.008], [0.024, 0.045, 0.012], 0.013, 0.0125),
    limb([-0.021, 0.025, 0.009], [-0.024, 0.06, 0.009], 0.0125, 0.011),
  )
  const thumb = melt(0.009, ...segs.slice(12).map((s) => limb(s.a, s.b, s.ra, s.rb)))
  const solid = melt(0.0075, palm, thumb, melt(0.0022, ...fingers))
  const near = (x: number, y: number, z: number) => {
    let best = segs[0],
      d = 1e9,
      u = 0
    for (const s of segs) {
      const ex = s.b[0] - s.a[0],
        ey = s.b[1] - s.a[1],
        ez = s.b[2] - s.a[2],
        t = clamp(
          ((x - s.a[0]) * ex + (y - s.a[1]) * ey + (z - s.a[2]) * ez) / (ex * ex + ey * ey + ez * ez),
          0,
          1,
        ),
        e = Math.hypot(x - s.a[0] - ex * t, y - s.a[1] - ey * t, z - s.a[2] - ez * t) - mix(s.ra, s.rb, t)
      if (e < d) ((d = e), (best = s), (u = t))
    }
    return { s: best, u, d }
  }
  // Which side a point is on: 1 is the gripping side.
  const side = (x: number, y: number, z: number, n: V3) => {
    const q = near(x, y, z)
    if (q.d > 0.004) return n[2]
    return n[0] * q.s.palm[0] + n[1] * q.s.palm[1] + n[2] * q.s.palm[2]
  }
  // Folds gather at the joints and the glove is a size too large.
  const folded = bump(solid, 0.0016, (x, y, z) => {
    const q = near(x, y, z),
      joint = q.d < 0.006 ? Math.exp(-((Math.min(q.u, 1 - q.u) * 7) ** 2)) : 0
    return (
      fbm(x * 130, y * 130, z * 130, 3) * 0.0011 +
      Math.sin(q.u * 46 + noise(x * 260, y * 260, z * 260) * 2.4) * 0.00075 * joint -
      0.0002
    )
  })
  return { folded, side, near }
}
const mud: V3 = [0.33, 0.235, 0.145]
const soil = (c: V3, k: number): V3 => [mix(c[0], mud[0], k), mix(c[1], mud[1], k), mix(c[2], mud[2], k)]
// `straight` lines the hand up with the arm. A hand that holds something up bends towards the little finger.
export const make = (p: Pose, straight = false): Model => {
  const { folded, side } = glove(p)
  const w = (p.wrist ?? 0) * rad,
    bend = (s: S): S => move(s, [0, 0.01, 0], [w, 0, straight ? 0 : ((p.side ?? -30) * Math.PI) / 180]),
    tilt = turn([w, 0, 0])
  const parts: Part[] = [
    {
      s: folded,
      fine: 0.8,
      share: 1.5,
      skin: (x, y, z, n) => {
        const k = side(x, y, z, n) + fbm(x * 90, y * 90, z * 90, 2) * 0.3,
          dirt = ss(0.05, 0.55, fbm(x * 38 + 4, y * 38, z * 38, 4) + (k > -0.1 ? 0.22 : 0.02))
        if (k > -0.12) {
          // Crinkled latex, worn pale on the pads
          const pad = ss(0.75, 1, k) * 0.1
          return {
            c: soil([0.115 + pad, 0.12 + pad, 0.125 + pad], dirt * 0.6),
            kind: 'rubber',
            rough: 0.44 + dirt * 0.3,
          }
        }
        return { c: soil([0.49, 0.475, 0.44], dirt * 0.75), kind: 'knit', rough: 0.95 }
      },
    },
    {
      // Knitted cuff
      s: bend(
        bump(
          limb([0, -0.006, 0], [0, -0.05, 0.001], 0.0262, 0.0295),
          0.001,
          (x, y, z) => Math.sin(Math.atan2(z, x) * 30) * 0.0008,
        ),
      ),
      skin: (x, y, z) => ({
        c: soil([0.3, 0.3, 0.29], ss(0, 0.5, fbm(x * 50, y * 50, z * 50))),
        kind: 'knit',
        rough: 0.95,
      }),
    },
    {
      // Colored hem of the glove
      s: bend(ring([0, -0.047, 0.001], [0, 1, 0], 0.0278, 0.003)),
      skin: { c: 0xb8742a, kind: 'fabric', rough: 0.85 },
    },
    {
      // Oversuit: coated nylon, gathered by elastic and crumpled along the forearm
      s: bend(
        bump(
          melt(
            0.02,
            limb([0, -0.048, 0.002], [0, -0.07, 0.003], 0.032, 0.04),
            limb([0, -0.07, 0.003], [0.004, -0.2, 0.008], 0.041, 0.051),
            limb([0.004, -0.2, 0.008], [0.008, -0.42, 0.014], 0.051, 0.062),
          ),
          0.0075,
          (x, y, z) => {
            const a = Math.atan2(z, x),
              hem = ss(-0.095, -0.05, y),
              q = noise(x * 16 + 3, y * 11, z * 16),
              deep = crumple(x * 13 + a * 0.4, y * 27 + a * 0.5, z * 13, 3)
            return (
              hem * (Math.sin(a * 17 + q) * 0.0022 - 0.001) +
              (1 - hem) * (deep * 0.0125 - 0.0045 + fbm(x * 30, y * 30, z * 30, 2) * 0.002)
            )
          },
        ),
      ),
      share: 1.4,
      skin: (x, y, z) => {
        const dirt = ss(0.02, 0.62, fbm(x * 15, y * 13 + 7, z * 15, 5) + ss(-0.24, -0.05, y) * 0.26)
        return {
          c: soil([0.86, 0.86, 0.86], dirt * 0.72),
          kind: 'fabric',
          rough: 0.46 + dirt * 0.4,
          tint: 1 - dirt * dirt * 0.8,
        }
      },
    },
  ]
  // Into the frame of the tool: across the palm becomes up, fingers point away.
  const m = turn([0, 0, 0])
  m.splice(0, 9, 0, 0, -1, 1, 0, 0, 0, -1, 0)
  void tilt
  const to = (q: Part): Part => {
    const skin = q.skin,
      h = p.hold,
      s: S = {
        f: (x, y, z) => q.s.f(y + h[0], -z + h[1], -x + h[2]),
        b: [
          -(q.s.b[5] - h[2]),
          q.s.b[0] - h[0],
          -(q.s.b[4] - h[1]),
          -(q.s.b[2] - h[2]),
          q.s.b[3] - h[0],
          -(q.s.b[1] - h[1]),
        ],
      }
    return {
      ...q,
      s,
      skin:
        typeof skin === 'function'
          ? (x, y, z, n) => skin(y + h[0], -z + h[1], -x + h[2], [n[1], -n[2], -n[0]])
          : skin,
    }
  }
  return { parts: parts.map(to), size: 0.0019, tris: 11500, ao: 0.03 }
}
void flip
void pipe
void put
void unput
export const poses: Record<string, Pose> = {
  // Around a handle about as thick as a broom stick
  grip: {
    f: [
      [62, 84, 52, 1],
      [66, 86, 54],
      [70, 86, 54],
      [74, 84, 52, -2],
    ],
    thumb: [
      [0.022, 0.021, 0.006],
      [0.04, 0.053, 0.021],
      [0.036, 0.083, 0.041],
      [0.015, 0.1, 0.053],
    ],
    hold: [0, 0.083, 0.027],
    wrist: 8,
  },
  // Around something as thick as a bottle
  wide: {
    f: [
      [46, 62, 44, 2],
      [48, 64, 46],
      [52, 64, 46],
      [56, 64, 44, -3],
    ],
    thumb: [
      [0.022, 0.021, 0.006],
      [0.043, 0.047, 0.026],
      [0.042, 0.075, 0.052],
      [0.028, 0.093, 0.068],
    ],
    hold: [0, 0.088, 0.04],
    wrist: 4,
  },
  // A small thing between the thumb and two fingers
  pinch: {
    f: [
      [46, 46, 26, -2],
      [52, 48, 30],
      [62, 66, 40],
      [70, 74, 44, -3],
    ],
    thumb: [
      [0.022, 0.02, 0.006],
      [0.039, 0.045, 0.029],
      [0.034, 0.07, 0.052],
      [0.022, 0.091, 0.066],
    ],
    hold: [0.018, 0.101, 0.063],
    wrist: 10,
    side: -16,
  },
  // Empty and at ease
  open: {
    f: [
      [16, 24, 14, 5],
      [20, 28, 16, 1],
      [26, 32, 18, -3],
      [32, 36, 20, -8],
    ],
    thumb: [
      [0.022, 0.02, 0.005],
      [0.047, 0.044, 0.014],
      [0.061, 0.071, 0.022],
      [0.067, 0.094, 0.027],
    ],
    hold: [0, 0.083, 0.027],
    wrist: 6,
    side: 0,
  },
}
export const models = Object.fromEntries(Object.entries(poses).map(([k, p]) => ['hand/' + k, () => make(p)]))
