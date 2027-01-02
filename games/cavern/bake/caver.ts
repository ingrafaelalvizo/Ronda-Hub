// A caver in full kit, modelled facing +z with the feet at the origin and the arms a little away from the body.
// Suit, face and helmet are painted white where the game tints them per player.
import {
  ball,
  both,
  box,
  bump,
  clamp,
  crumple,
  cut,
  egg,
  fat,
  fbm,
  flip,
  limb,
  melt,
  mirror,
  mix,
  move,
  noise,
  pair,
  pipe,
  ring,
  rod,
  shift,
  slab,
  ss,
  uni,
  type Model,
  type Part,
  type S,
  type Skin,
  type V3,
} from './kit'
import { pieces } from './gear'
import { make, poses } from './hands'

const { soil, steel, dirty, carabiner, coil } = pieces
export const lean = { arm: 0.42, leg: 0.1 }
const down = (from: V3, a: number, l: number): V3 => [
  from[0] - Math.sin(a) * l,
  from[1] - Math.cos(a) * l,
  from[2],
]
const shoulder: V3 = [-0.205, 1.43, 0],
  elbow = down(shoulder, lean.arm, 0.28),
  wrist = down(shoulder, lean.arm, 0.54),
  hip: V3 = [-0.1, 0.92, 0],
  knee = down(hip, lean.leg, 0.43),
  ankle = down(hip, lean.leg, 0.84)
const other = (p: V3): V3 => [-p[0], p[1], p[2]]
export const bones: Model['bones'] = {
  hips: { at: [0, 0.96, 0], to: [0, 0.9, 0] },
  torso: { at: [0, 1.06, 0], to: [0, 1.42, 0] },
  armL: {
    at: [shoulder[0] + 0.02, shoulder[1], 0],
    to: [mix(shoulder[0], elbow[0], 0.86), mix(shoulder[1], elbow[1], 0.86), 0],
  },
  foreL: {
    at: [mix(elbow[0], wrist[0], 0.16), mix(elbow[1], wrist[1], 0.16), 0],
    to: down(shoulder, lean.arm, 0.72),
  },
  legL: {
    at: [mix(hip[0], knee[0], 0.12), mix(hip[1], knee[1], 0.12), 0],
    to: [mix(hip[0], knee[0], 0.86), mix(hip[1], knee[1], 0.86), 0],
  },
  shinL: { at: [mix(knee[0], ankle[0], 0.14), mix(knee[1], ankle[1], 0.14), 0], to: [ankle[0], 0, 0.06] },
} as NonNullable<Model['bones']>
for (const n of ['arm', 'fore', 'leg', 'shin']) {
  const b = bones![n + 'L']
  bones![n + 'R'] = { at: other(b.at), to: other(b.to) }
}
const suit = (() => {
  const arm = melt(
      0.05,
      limb(shoulder, elbow, 0.071, 0.06),
      limb(elbow, down(shoulder, lean.arm, 0.5), 0.061, 0.046),
    ),
    leg = melt(
      0.06,
      limb([-0.088, 0.9, -0.005], knee, 0.103, 0.077),
      limb(knee, down(hip, lean.leg, 0.66), 0.077, 0.081),
    ),
    torso = melt(
      0.09,
      egg([0, 1.27, -0.005], [0.172, 0.2, 0.122]),
      egg([0, 1.06, 0.005], [0.158, 0.16, 0.122]),
      egg([0, 0.935, -0.012], [0.163, 0.105, 0.128]),
      limb([-0.15, 1.425, -0.005], [0.15, 1.425, -0.005], 0.062),
      limb([0, 1.42, -0.008], [0, 1.492, 0.004], 0.078, 0.073),
    )
  const whole = melt(0.05, torso, pair(flip(melt(0.02, arm, leg))))
  return bump(whole, 0.022, (x, y, z) => {
    const ax = Math.abs(x),
      // Along the arm instead of up
      u = (ax + shoulder[0]) * Math.sin(lean.arm) + (shoulder[1] - y) * Math.cos(lean.arm),
      v = (ax + shoulder[0]) * Math.cos(lean.arm) - (shoulder[1] - y) * Math.sin(lean.arm),
      sleeve = ss(0.02, 0.1, ax - 0.16) * ss(0.95, 1.03, y),
      legs = ss(0.9, 0.8, y),
      side = x < 0 ? 0 : 31,
      bunch =
        Math.exp(-(((u - 0.28) / 0.07) ** 2)) * sleeve +
        legs * Math.exp(-(((y - 0.5) / 0.09) ** 2)) +
        legs * Math.exp(-(((y - 0.3) / 0.09) ** 2)) * 1.25 +
        (1 - sleeve) * (1 - legs) * Math.exp(-(((y - 1.06) / 0.09) ** 2)) * 0.8 +
        Math.exp(-(((u - 0.47) / 0.06) ** 2)) * sleeve
    const f = mix(
      mix(
        crumple(x * 5 + side, y * 9 + ax * 7, z * 6, 3),
        crumple(x * 6 + side, y * 14 + z * 4, z * 6, 3),
        legs,
      ),
      crumple(v * 9 + side, u * 17, z * 9, 3),
      sleeve,
    )
    return (f - 0.28) * mix(0.012, 0.027, clamp(bunch, 0, 1)) + fbm(x * 9 + side, y * 9, z * 9, 2) * 0.007
  })
})()
const grime = (x: number, y: number, z: number) => {
  const low = ss(0.95, 0.35, y) * 0.34,
    knees = Math.exp(-(((y - 0.5) / 0.13) ** 2)) * ss(0, 0.07, z) * 0.4,
    seat = Math.exp(-(((y - 0.92) / 0.11) ** 2)) * ss(0, -0.1, z) * 0.35,
    cuffs = ss(0.34, 0.45, Math.abs(x)) * 0.3
  return ss(0.02, 0.6, fbm(x * 5.5 + 3, y * 5, z * 5.5, 6) * 1.15 + low + knees + seat + cuffs)
}
const strap = (c: V3): Skin => ({ c, kind: 'fabric', rough: 0.75 })
const band = (y: number, h: number, by: number): S => both(fat(suit, by), box([0, y, 0], [0.7, h, 0.5]))
const body = (): Model => {
  const arms: Part[] = [
    {
      // Elastic cuff
      s: bump(
        limb(down(shoulder, lean.arm, 0.485), down(shoulder, lean.arm, 0.525), 0.046, 0.036),
        0.003,
        (x, y, z) => Math.sin(Math.atan2(z, (x - wrist[0]) * Math.cos(lean.arm)) * 13) * 0.0024,
      ),
      skin: (x, y, z) => ({ c: soil([0.11, 0.11, 0.12], grime(x, y, z) * 0.6), kind: 'fabric', rough: 0.8 }),
      bones: ['foreL'],
    },
    {
      // Reflective tape on the forearm
      s: both(
        fat(suit, 0.0022),
        move(box([0, 0, 0], [0.12, 0.017, 0.12]), down(shoulder, lean.arm, 0.4), [0, 0, -lean.arm]),
      ),
      skin: (x, y, z) => ({
        c: soil([0.8, 0.82, 0.84], grime(x, y, z) * 0.6),
        kind: 'paint',
        metal: 0.35,
        rough: 0.3,
      }),
      bones: ['armL', 'foreL'],
    },
  ]
  // Hands: the first one grips a tool, the other hangs loose.
  const glove = (pose: string, flip: boolean): Part[] =>
    make(poses[pose], true)
      .parts.slice(0, 3)
      .map((p) => {
        // Thumb forward, arm up. Then along the lean of the arm.
        const q = shift(p, [0, 0, 0], [-Math.PI / 2, Math.PI, 0]),
          r = shift(q, down(shoulder, lean.arm, 0.628), [0, 0, -lean.arm])
        return { ...(flip ? mirror(r) : r), bones: [flip ? 'foreR' : 'foreL'], fine: 0.42, share: 1.5 }
      })
  const legs: Part[] = [
    {
      // Knee pad
      s: bump(
        both(fat(suit, 0.013), egg([knee[0], knee[1], 0.085], [0.068, 0.095, 0.07]), 0.02),
        0.0025,
        (x, y) => Math.cos((y - knee[1]) * 130) * 0.0022,
      ),
      skin: (x, y, z) => ({
        c: soil([0.06, 0.06, 0.065], ss(0.1, 0.6, grime(x, y, z)) * 0.75),
        kind: 'rubber',
        rough: 0.62,
      }),
      bones: ['legL', 'shinL'],
    },
    ...[0.045, -0.05].map((d): Part => ({
      s: both(fat(suit, 0.0035), box([knee[0], knee[1] + d, 0], [0.13, 0.009, 0.2])),
      skin: strap([0.05, 0.05, 0.055]),
      bones: ['legL', 'shinL'],
    })),
    {
      // Rubber boot
      s: bump(
        cut(
          melt(
            0.05,
            limb(down(hip, lean.leg, 0.62), down(hip, lean.leg, 0.78), 0.071, 0.056),
            limb([ankle[0] - 0.002, 0.07, -0.025], [ankle[0] - 0.006, 0.052, 0.03], 0.05, 0.046),
            limb([ankle[0] - 0.006, 0.052, 0.03], [ankle[0] - 0.012, 0.04, 0.15], 0.046, 0.041),
          ),
          box([ankle[0], -0.1, 0], [0.3, 0.1, 0.4]),
          0.01,
        ),
        0.005,
        (x, y, z) => (crumple(x * 9, y * 16, z * 9, 2) - 0.3) * 0.008 * ss(0.34, 0.2, y) * ss(0.05, 0.13, y),
      ),
      skin: (x, y, z) => {
        const d = ss(0.02, 0.5, fbm(x * 12, y * 12, z * 12, 4) + ss(0.16, 0.02, y) * 0.45)
        return { c: soil([0.055, 0.058, 0.06], d * 0.85), kind: 'rubber', rough: 0.34 + d * 0.45 }
      },
      bones: ['shinL'],
      share: 1.1,
    },
    {
      // Sole with a tread
      s: bump(
        both(
          fat(
            melt(
              0.05,
              limb([ankle[0] - 0.002, 0.07, -0.025], [ankle[0] - 0.006, 0.052, 0.03], 0.05, 0.046),
              limb([ankle[0] - 0.006, 0.052, 0.03], [ankle[0] - 0.012, 0.04, 0.15], 0.046, 0.041),
            ),
            0.005,
          ),
          box([ankle[0], 0.006, 0.05], [0.2, 0.02, 0.3]),
        ),
        0.003,
        (_, __, z) => Math.sin(z * 260) * 0.0025,
      ),
      skin: (x, y, z) => ({
        c: soil([0.44, 0.3, 0.1], ss(0, 0.4, fbm(x * 14, y * 14, z * 14)) * 0.8),
        kind: 'rubber',
        rough: 0.75,
      }),
      bones: ['shinL'],
    },
    {
      // Collar of the boot
      s: ring(down(hip, lean.leg, 0.62), [Math.sin(lean.leg), 1, 0], 0.073, 0.0055),
      skin: { c: [0.5, 0.33, 0.1], kind: 'rubber', rough: 0.6 },
      bones: ['shinL'],
    },
    {
      // Leg loop of the harness
      s: both(
        fat(suit, 0.007),
        move(box([0, 0, 0], [0.145, 0.018, 0.2], 0.003), [-0.1, 0.795, 0], [0, 0, 0.32]),
      ),
      skin: (x, y, z) => ({
        c: soil(
          Math.abs(Math.sin((y + x * 0.33) * 150)) > 0.86 ? [0.75, 0.16, 0.06] : [0.07, 0.07, 0.08],
          grime(x, y, z) * 0.45,
        ),
        kind: 'fabric',
        rough: 0.7,
      }),
      bones: ['legL', 'hips'],
    },
  ]
  return {
    size: 0.0062,
    tris: 21000,
    ao: 0.09,
    bones,
    parts: [
      {
        s: suit,
        share: 1.5,
        skin: (x, y, z) => {
          const d = grime(x, y, z),
            seam = Math.abs(x) < 0.006 && z > 0 && y > 0.95
          return seam
            ? { c: [0.08, 0.08, 0.085], kind: 'steel', metal: 0.3, rough: 0.5 }
            : {
                c: soil([0.87, 0.87, 0.87], d * 0.78),
                kind: 'fabric',
                rough: 0.44 + d * 0.4,
                tint: 1 - d * d * 0.8,
              }
        },
      },
      ...arms,
      ...arms.map(mirror),
      ...glove('grip', false),
      ...glove('open', true),
      ...legs,
      ...legs.map(mirror),
      // Storm flap beside the zip and the collar
      {
        s: both(fat(suit, 0.0055), box([0.021, 1.22, 0.2], [0.019, 0.27, 0.2])),
        skin: (x, y, z) => ({
          c: soil([0.72, 0.72, 0.72], grime(x, y, z) * 0.7),
          kind: 'fabric',
          rough: 0.55,
          tint: 1 - grime(x, y, z) ** 2 * 0.8,
        }),
        bones: ['torso', 'hips'],
      },
      {
        s: bump(
          ring([0, 1.487, 0.005], [0, 1, 0.12], 0.0735, 0.0125),
          0.003,
          (x, y, z) => fbm(x * 30, y * 30, z * 30, 2) * 0.006,
        ),
        skin: (x, y, z) => ({
          c: soil([0.3, 0.3, 0.3], grime(x, y, z) * 0.5),
          kind: 'fabric',
          rough: 0.7,
          tint: 0.9,
        }),
        bones: ['torso'],
      },
      {
        s: band(1.235, 0.017, 0.0024),
        skin: (x, y, z) => ({
          c: soil([0.8, 0.82, 0.84], grime(x, y, z) * 0.55),
          kind: 'paint',
          metal: 0.35,
          rough: 0.3,
        }),
        bones: ['torso'],
      },
      // Harness belt, chest strap and the shoulder straps of the pack
      {
        s: both(fat(suit, 0.009), box([0, 0.965, 0], [0.24, 0.024, 0.3], 0.004)),
        skin: (x, y, z) => ({
          c: soil(
            Math.abs(y - 0.965) > 0.015 ? [0.07, 0.07, 0.08] : [0.62, 0.13, 0.06],
            grime(x, y, z) * 0.45,
          ),
          kind: 'fabric',
          rough: 0.7,
        }),
        bones: ['hips'],
      },
      ...[-1, 1].map((s): Part => ({
        s: both(
          fat(suit, 0.0095),
          move(box([0, 0, 0], [0.021, 0.3, 0.3]), [s * 0.1, 1.28, 0], [0, 0, s * 0.07]),
        ),
        skin: (x, y, z) => ({
          c: soil([0.06, 0.062, 0.07], grime(x, y, z) * 0.4),
          kind: 'fabric',
          rough: 0.75,
        }),
        bones: ['torso'],
      })),
      {
        s: both(fat(suit, 0.0115), box([0, 1.305, 0.2], [0.1, 0.0095, 0.2])),
        skin: strap([0.06, 0.062, 0.07]),
        bones: ['torso'],
      },
      {
        s: box([0, 1.305, 0.139], [0.021, 0.014, 0.0055], 0.003),
        skin: dirty([0.05, 0.05, 0.055], { kind: 'plain', rough: 0.4 }, 0.3),
        bones: ['torso'],
      },
      // Steel ring, carabiners and the lanyards that hang from it
      {
        s: move(
          cut(ring([0, 0, 0], [0, 0, 1], 0.029, 0.0052), box([0, 0.06, 0], [0.1, 0.028, 0.1])),
          [0, 0.962, 0.147],
        ),
        skin: steel(0.7),
        bones: ['hips'],
      },
      {
        s: rod([-0.03, 0.992, 0.147], [0.03, 0.992, 0.147], 0.0055, 0.001),
        skin: steel(0.7),
        bones: ['hips'],
      },
      ...carabiner([-0.07, 0.885, 0.142], [0.15, 0.5, 0.1]).map((p) => ({ ...p, bones: ['hips'] })),
      ...carabiner([0.14, 0.9, 0.085], [0, 1.2, -0.1]).map((p) => ({ ...p, bones: ['hips'] })),
      ...carabiner([0.155, 0.895, 0.02], [0, 1.5, 0.15]).map((p) => ({ ...p, bones: ['hips'] })),
      {
        s: pipe(
          [
            [0.006, 0.945, 0.15],
            [-0.03, 0.9, 0.165],
            [-0.055, 0.915, 0.16],
            [-0.07, 0.935, 0.147],
          ],
          0.0058,
        ),
        skin: { c: [0.72, 0.68, 0.3], kind: 'rope', rough: 0.9 },
        bones: ['hips'],
      },
      {
        s: pipe(
          [
            [0.012, 0.945, 0.15],
            [0.05, 0.86, 0.165],
            [0.1, 0.87, 0.14],
            [0.138, 0.945, 0.088],
          ],
          0.0058,
        ),
        skin: { c: [0.2, 0.42, 0.6], kind: 'rope', rough: 0.9 },
        bones: ['hips'],
      },
      // Descender
      ...[0, 1].map((i): Part => ({
        s: move(
          melt(
            0.012,
            box([0, 0, 0], [0.011, 0.065, 0.0035], 0.003),
            egg([0, -0.045, 0], [0.02, 0.025, 0.006]),
          ),
          [-0.155, 0.87, 0.045 + i * 0.016],
          [0.1, 0.5, 0.15],
        ),
        skin: steel(0.62),
        bones: ['hips'],
      })),
      // Tackle bag: a PVC tube with a drawstring, webbing and a grab handle
      {
        s: bump(
          rod([0, 1.0, -0.222], [0, 1.47, -0.2], 0.117, 0.03, 0.122),
          0.01,
          (x, y, z) =>
            (crumple(x * 7 + 4, y * 9, z * 7, 2) - 0.3) * 0.012 +
            ss(1.42, 1.47, y) * Math.sin(Math.atan2(z + 0.2, x) * 14) * 0.005,
        ),
        skin: (x, y, z) => {
          const d = ss(0.02, 0.55, fbm(x * 8, y * 7, z * 8 + 5, 5) + ss(1.15, 1, y) * 0.35),
            lid = y > 1.41
          return {
            c: soil(lid ? [0.08, 0.08, 0.09] : [0.78, 0.5, 0.05], d * 0.8),
            kind: lid ? 'fabric' : 'rubber',
            rough: 0.42 + d * 0.35,
          }
        },
        bones: ['torso'],
        share: 1.1,
      },
      ...[1.09, 1.36].map((y): Part => ({
        s: both(
          fat(rod([0, 1.0, -0.222], [0, 1.47, -0.2], 0.117, 0.03, 0.122), 0.007),
          box([0, y, -0.2], [0.3, 0.013, 0.3]),
        ),
        skin: strap([0.06, 0.06, 0.07]),
        bones: ['torso'],
      })),
      {
        s: pipe(
          [
            [-0.035, 1.45, -0.2],
            [-0.03, 1.5, -0.205],
            [0.03, 1.5, -0.205],
            [0.035, 1.45, -0.2],
          ],
          0.0085,
        ),
        skin: strap([0.07, 0.07, 0.08]),
        bones: ['torso'],
      },
      {
        ...shift(coil(6, 0.055, 0.115, 0.0052, [0, 0, 0], 0.017, 7), [0.138, 1.19, -0.215], [0.1, 1.35, 0]),
        bones: ['torso'],
        fine: 0.5,
        share: 1.6,
      },
      {
        s: limb([-0.14, 1.12, -0.215], [-0.136, 1.3, -0.207], 0.032),
        skin: (x, y, z) => ({
          c:
            y > 1.285
              ? [0.1, 0.1, 0.11]
              : soil([0.55, 0.58, 0.6], ss(0, 0.5, fbm(x * 20, y * 20, z * 20)) * 0.4),
          kind: 'steel',
          metal: y > 1.285 ? 0 : 0.9,
          rough: 0.35,
          worn: 0.5,
        }),
        bones: ['torso'],
      },
    ],
  }
}
// Joint of the neck is the origin.
const face = (): Model => {
  const head = melt(
    0.022,
    egg([0, 0.165, -0.014], [0.0745, 0.094, 0.094]),
    egg([0, 0.088, 0.026], [0.053, 0.062, 0.062]),
    ball([0, 0.046, 0.068], 0.0165),
    pair(egg([0.034, 0.088, 0.05], [0.022, 0.03, 0.025])),
    pair(egg([0.04, 0.114, 0.056], [0.023, 0.022, 0.022])),
    pair(limb([0.05, 0.163, 0.068], [0.014, 0.161, 0.083], 0.0105, 0.0095)),
    pair(limb([0.058, 0.09, 0.02], [0.03, 0.05, 0.05], 0.013, 0.014)),
  )
  const nose = melt(
    0.007,
    limb([0, 0.155, 0.0825], [0, 0.124, 0.0995], 0.0066, 0.0082),
    pair(ball([0.0092, 0.117, 0.0905], 0.0062)),
    ball([0, 0.1185, 0.1005], 0.0078),
  )
  const shape = melt(
    0.008,
    cut(melt(0.012, head, nose), pair(egg([0.031, 0.1425, 0.094], [0.018, 0.0105, 0.0145])), 0.012),
    pair(egg([0.0765, 0.132, -0.008], [0.009, 0.031, 0.019])),
    pair(limb([0.019, 0.0765, 0.078], [0, 0.0792, 0.0862], 0.0022, 0.0038)),
    pair(limb([0.0175, 0.0745, 0.0775], [0, 0.0712, 0.085], 0.0024, 0.0044)),
  )
  const neck = limb([0, -0.06, -0.012], [0, 0.07, -0.004], 0.06, 0.056)
  return {
    size: 0.0024,
    tris: 8500,
    ao: 0.03,
    parts: [
      {
        s: bump(melt(0.02, shape, neck), 0.0008, (x, y, z) => fbm(x * 110, y * 110, z * 110, 3) * 0.0007),
        share: 1.6,
        skin: (x, y, z) => {
          const ax = Math.abs(x),
            lip = z > 0.07 && ax < 0.021 && Math.abs(y - 0.0752) < 0.0078 - ax * 0.28,
            mouth = lip && Math.abs(y - 0.0757) < 0.0011,
            brow =
              z > 0.05 &&
              ax > 0.01 &&
              ax < 0.056 &&
              Math.abs(y - 0.1665 + (ax - 0.03) ** 2 * 6) < 0.0052 + noise(x * 400, y * 400, 0) * 0.0015,
            beard =
              ss(0.1, 0.07, y + ss(0.02, 0.06, ax) * -0.03) *
              ss(-0.02, 0.03, z) *
              (0.6 + noise(x * 300, y * 300, z * 300) * 0.4),
            flush = Math.exp(-((ax - 0.042) ** 2 + (y - 0.113) ** 2) * 2600) * 0.5 + (z > 0.095 ? 0.5 : 0),
            d = ss(0.15, 0.55, fbm(x * 24 + 8, y * 24, z * 24, 5)) * 0.6
          const c: V3 = brow
            ? [0.2, 0.13, 0.09]
            : mouth
              ? [0.25, 0.12, 0.1]
              : lip
                ? [0.82, 0.6, 0.54]
                : [mix(0.95, 0.9, flush), mix(0.9, 0.7, flush), mix(0.86, 0.62, flush)]
          const b = beard * 0.5
          return {
            c: soil([mix(c[0], 0.25, b), mix(c[1], 0.2, b), mix(c[2], 0.17, b)], d),
            kind: 'skin',
            rough: lip ? 0.42 : 0.56 + d * 0.3,
            tint: brow ? 0 : 1 - d * d * 0.7,
          }
        },
      },
      {
        s: pair(ball([0.0308, 0.1425, 0.0735], 0.0128)),
        fine: 0.5,
        edges: 1,
        skin: (x, y) => {
          const r = Math.hypot(Math.abs(x) - 0.0302, y - 0.1425)
          return {
            c: r < 0.0024 ? [0.015, 0.012, 0.01] : r < 0.0056 ? [0.24, 0.17, 0.1] : [0.86, 0.82, 0.78],
            kind: 'glass',
            rough: 0.05,
          }
        },
      },
      // Lids
      {
        s: pair(
          cut(
            ball([0.0308, 0.1425, 0.0735], 0.0144),
            egg([0.0308, 0.1418, 0.0875], [0.0145, 0.0054, 0.012]),
            0.001,
          ),
        ),
        fine: 0.6,
        skin: { c: [0.84, 0.72, 0.66], kind: 'skin', rough: 0.5, tint: 1 },
      },
      // Neck warmer pulled up to the chin
      {
        s: bump(
          melt(
            0.02,
            limb([0, -0.075, -0.008], [0, 0.005, 0.002], 0.069, 0.066),
            egg([0, 0.026, 0.03], [0.058, 0.03, 0.055]),
          ),
          0.006,
          (x, y, z) => (crumple(x * 11, y * 26, z * 11, 2) - 0.3) * 0.013,
        ),
        skin: (x, y, z) => ({
          c: soil([0.12, 0.15, 0.19], ss(0, 0.5, fbm(x * 20, y * 20, z * 20)) * 0.4),
          kind: 'knit',
          rough: 0.95,
        }),
      },
      // Chin strap
      ...[-1, 1].map((s): Part => ({
        s: pipe(
          [
            [s * 0.083, 0.175, 0.02],
            [s * 0.0745, 0.11, 0.024],
            [s * 0.05, 0.045, 0.045],
            [s * 0.014, 0.022, 0.074],
          ],
          0.0045,
        ),
        skin: strap([0.05, 0.05, 0.055]),
      })),
      ...[-1, 1].map((s): Part => ({
        s: pipe(
          [
            [s * 0.083, 0.175, -0.055],
            [s * 0.081, 0.12, -0.018],
            [s * 0.0745, 0.1, 0.024],
          ],
          0.0042,
        ),
        skin: strap([0.05, 0.05, 0.055]),
      })),
    ],
  }
}
export const headParts = () => face().parts
const helmet = (lamp = true): Model => {
  const shell = cut(
    melt(0.012, egg([0, 0.185, -0.012], [0.108, 0.117, 0.132]), egg([0, 0.168, 0.0], [0.117, 0.018, 0.149])),
    uni(box([0, 0.06, 0], [0.3, 0.092, 0.3]), egg([0, 0.165, -0.012], [0.096, 0.118, 0.121])),
    0.003,
  )
  const ridge = bump(shell, 0.005, (x, y, z) => {
    const ax = Math.abs(x),
      top = ss(0.2, 0.25, y)
    return (
      top *
        (Math.exp(-(((ax - 0.032) / 0.008) ** 2)) * 0.0045 + Math.exp(-((ax / 0.006) ** 2)) * 0.003) *
        ss(0.1, 0.05, Math.abs(z + 0.01)) -
      ss(0.0055, 0.003, Math.hypot((z + 0.02) * 0.28, y - 0.222 - z * 0.1)) * 0.004 * ss(0.07, 0.09, ax)
    )
  })
  const scar = (x: number, y: number, z: number) =>
    ss(0.28, 0.4, Math.abs(noise(x * 46, y * 130, z * 30)) * fbm(x * 15, y * 15, z * 15 + 3, 3) * 4)
  return {
    size: 0.0024,
    tris: lamp ? 7000 : 5200,
    ao: 0.03,
    parts: [
      {
        s: ridge,
        share: 1.4,
        skin: (x, y, z) => {
          const inside = Math.hypot(x / 0.1, (y - 0.165) / 0.12, (z + 0.012) / 0.125) < 1,
            d = ss(0.08, 0.55, fbm(x * 13 + 3, y * 13, z * 13, 5) + 0.05),
            s = scar(x, y, z)
          return inside
            ? { c: [0.06, 0.06, 0.065], rough: 0.8, kind: 'fabric' }
            : {
                c: soil([mix(0.9, 0.7, s), mix(0.9, 0.7, s), mix(0.9, 0.7, s)], d * 0.75),
                kind: 'paint',
                rough: 0.27 + d * 0.5 + s * 0.3,
                tint: 1 - Math.max(d * d * 0.8, s * 0.4),
              }
        },
      },
      ...(lamp
        ? ([
            // Lamp, its bracket, the cable and the battery at the back
            {
              s: melt(
                0.006,
                box([0, 0.232, 0.134], [0.033, 0.0225, 0.014], 0.008),
                rod([0, 0.235, 0.139], [0, 0.237, 0.158], 0.0235, 0.003),
              ),
              skin: dirty([0.07, 0.072, 0.078], { kind: 'plain', rough: 0.42 }, 0.35),
            },
            {
              s: bump(
                cut(
                  rod([0, 0.237, 0.155], [0, 0.2375, 0.165], 0.0265, 0.002),
                  rod([0, 0.237, 0.157], [0, 0.2375, 0.18], 0.0212),
                ),
                0.001,
                (x, y) => Math.sin(Math.atan2(y - 0.237, x) * 18) * 0.0008,
              ),
              skin: { c: [0.55, 0.56, 0.58], kind: 'steel', metal: 1, rough: 0.3, worn: 0.5 },
            },
            {
              s: pipe(
                [
                  [0.03, 0.236, 0.13],
                  [0.075, 0.245, 0.09],
                  [0.1, 0.232, 0.0],
                  [0.07, 0.24, -0.1],
                  [0.03, 0.225, -0.135],
                ],
                0.0032,
              ),
              skin: { c: 0x101113, kind: 'rubber', rough: 0.5 },
            },
            {
              s: box([0, 0.215, -0.147], [0.032, 0.021, 0.015], 0.006),
              skin: dirty([0.07, 0.072, 0.078], { kind: 'plain', rough: 0.45 }, 0.4),
            },
            ...[-1, 1]
              .map((s): Part => ({
                s: both(fat(shell, 0.003), box([0, 0.19, 0], [0.3, 0.006, 0.3])),
                skin: strap([0.05, 0.05, 0.06]),
              }))
              .slice(1),
          ] as Part[])
        : []),
    ],
  }
}
void slab
export const models: Record<string, () => Model> = {
  caver: body,
  'prop/helmet': () => {
    const m = helmet()
    return {
      ...m,
      parts: m.parts
        .map((p) => shift(p, [0, 0.01, 0.06], [0.5, 0, 0.35]))
        .map((p) => shift(p, [0, -0.1, -0.02])),
    }
  },
  'head/face': face,
  'head/helmet': () => helmet(),
  'head/bulb': () => ({
    size: 0.0018,
    tris: 260,
    parts: [
      {
        s: egg([0, 0.2373, 0.157], [0.0208, 0.0208, 0.0055]),
        skin: { c: [1, 0.95, 0.83], kind: 'glass', rough: 0.08, glow: 8 },
      },
    ],
  }),
}
