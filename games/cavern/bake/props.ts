// What other people and the cave itself left behind. Everything stands on y = 0 and keeps the size the cave expects.
import {
  ball,
  both,
  box,
  bump,
  clamp,
  crumple,
  cut,
  dice,
  egg,
  fat,
  fbm,
  limb,
  melt,
  mix,
  move,
  noise,
  pair,
  pipe,
  ring,
  rod,
  shift,
  slab,
  spin,
  ss,
  uni,
  type Model,
  type Part,
  type S,
  type Skin,
  type V3,
} from './kit'
import { models as caver } from './caver'
import { pieces } from './gear'

const { steel, dirty, soil, coil } = pieces
const m = (parts: Part[], size: number, tris: number, ao?: number): Model => ({ parts, size, tris, ao })
const times = <A>(n: number, f: (i: number) => A | A[]) =>
  Array.from({ length: n }, (_, i) => f(i)).flat() as A[]
type Paint = (x: number, y: number, z: number, n: V3) => Skin

const bone: Paint = (x, y, z) => {
  const s = fbm(x * 14, y * 14, z * 14, 5),
    crack = ss(0.05, 0.015, Math.abs(noise(x * 22, y * 22, z * 22))) * 0.45,
    k = 1 - crack + s * 0.3,
    moss = ss(0.2, 0.5, fbm(x * 8 + 5, y * 8, z * 8, 4)) * 0.6
  return {
    c: [mix(0.7 * k, 0.3, moss), mix(0.61 * k, 0.28, moss), mix(0.46 * k, 0.17, moss)],
    kind: 'bone',
    rough: 0.6 + s * 0.25,
  }
}
const rust =
  (bare = 0.3): Paint =>
  (x, y, z) => {
    const r = fbm(x * 9 + 3, y * 9, z * 9, 5),
      flake = ss(0.05, 0.3, r),
      k = 0.75 + fbm(x * 40, y * 40, z * 40, 3) * 0.6
    return {
      c: [mix(0.24, 0.47, flake) * k, mix(0.16, 0.235, flake) * k, mix(0.13, 0.1, flake) * k],
      kind: 'steel',
      metal: bare * (1 - flake),
      rough: 0.62 + flake * 0.3,
      worn: 0.35,
    }
  }
// Old timber. The grain runs along one axis.
const timber =
  (along: 0 | 1 | 2, c: V3 = [0.34, 0.235, 0.15]): Paint =>
  (x, y, z) => {
    const p = [x, y, z],
      u = p[along],
      a = p[(along + 1) % 3],
      b = p[(along + 2) % 3],
      g = Math.sin(a * 210 + noise(a * 16, b * 16, u * 2.2) * 9 + b * 90) * 0.5 + 0.5,
      split = ss(0.045, 0.01, Math.abs(noise(a * 26, b * 26, u * 1.7))) * 0.7,
      damp = ss(0, 0.5, fbm(x * 4, y * 4 + 8, z * 4, 4)),
      k = (0.68 + g * 0.42) * (1 - split) * (1 - damp * 0.45)
    return { c: [c[0] * k, c[1] * k, c[2] * k], kind: 'wood', rough: 0.9 - damp * 0.35 }
  }
const hewn = (s: S, along: 0 | 1 | 2, d = 0.008): S =>
  bump(s, d * 2, (x, y, z) => {
    const p = [x, y, z],
      a = p[(along + 1) % 3],
      b = p[(along + 2) % 3]
    return (
      (fbm(a * 14, b * 14, p[along] * 1.5, 4) -
        ss(0.05, 0.01, Math.abs(noise(a * 26, b * 26, p[along] * 1.7))) * 0.7) *
      d *
      1.6
    )
  })
const stone =
  (c: V3 = [0.42, 0.39, 0.35]): Paint =>
  (x, y, z) => {
    const k = 0.68 + fbm(x * 9, y * 9, z * 9, 5) * 0.7
    return {
      c: [c[0] * k, c[1] * k, c[2] * k],
      kind: 'stone',
      rough: 0.86 - ss(0.1, 0.5, fbm(x * 6 + 3, y * 6, z * 6)) * 0.35,
    }
  }
const pebble = (at: V3, r: number, seed: number): S =>
  bump(
    egg(at, [r * 1.15, r * 0.85, r]),
    r * 0.3,
    (x, y, z) =>
      (fbm(x / r / 1.6 + seed, y / r / 1.6, z / r / 1.6, 4) +
        Math.abs(noise(x / r + seed * 3, y / r, z / r)) * 0.3 -
        0.1) *
      r *
      0.5,
  )

// ------------------------------------------------------------ the dead
const long = (a: V3, b: V3, r: number): S => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]].map((v) => v * 0.045) as V3
  return melt(
    r * 1.6,
    limb(a, b, r),
    ball(a, r * 1.55),
    ball(b, r * 1.5),
    ball([b[0] + d[2] * 0.6, b[1], b[2] - d[0] * 0.6], r * 1.25),
    ball([a[0] - d[2] * 0.5, a[1], a[2] + d[0] * 0.5], r * 1.2),
  )
}
// Looking up, the chin points to -z.
const skull = (at: V3, r: V3): Part[] => {
  const top = melt(
    0.02,
    egg([0, 0, 0.03], [0.073, 0.083, 0.088]),
    egg([0, 0.035, -0.045], [0.052, 0.05, 0.05]),
    pair(limb([0.056, 0.032, -0.015], [0.026, 0.058, -0.05], 0.011, 0.012)),
    pair(limb([0.012, 0.07, 0.015], [0.05, 0.06, 0.014], 0.011)),
    egg([0, 0.042, -0.078], [0.032, 0.03, 0.02]),
  )
  const holes = uni(
    pair(egg([0.029, 0.078, -0.016], [0.0185, 0.026, 0.017])),
    melt(0.004, egg([0, 0.082, -0.05], [0.0085, 0.02, 0.014]), pair(ball([0.006, 0.08, -0.058], 0.007))),
    pair(egg([0.066, 0.02, -0.002], [0.012, 0.02, 0.022])),
  )
  const jaw = melt(
    0.012,
    pair(limb([0.053, -0.004, -0.03], [0.045, 0.004, -0.085], 0.0095, 0.0105)),
    pair(limb([0.045, 0.004, -0.085], [0.0, 0.042, -0.122], 0.0115, 0.014)),
  )
  const teeth = times(12, (i) => {
    const a = (i - 5.5) * 0.19
    return [
      egg([Math.sin(a) * 0.029, 0.03 + Math.cos(a) * 0.036, -0.0935], [0.0034, 0.004, 0.0065]),
      egg([Math.sin(a) * 0.029, 0.018 + Math.cos(a) * 0.036, -0.112], [0.0033, 0.004, 0.0062]),
    ]
  })
  return [
    { s: cut(top, holes, 0.006), skin: bone, share: 2.2, fine: 0.55 },
    { s: jaw, skin: bone, share: 1.6, fine: 0.55 },
    { s: uni(...teeth), fine: 0.45, share: 1.4, skin: { c: [0.66, 0.56, 0.37], kind: 'bone', rough: 0.35 } },
    {
      s: pair(egg([0.029, 0.062, -0.014], [0.019, 0.016, 0.018])),
      skin: { c: [0.03, 0.022, 0.018], rough: 0.95 },
      fine: 0.8,
      share: 0.5,
    },
  ].map((p) => shift(p as Part, at, r))
}
const vertebra = (at: V3, k = 1): S =>
  melt(
    0.006,
    egg(at, [0.021 * k, 0.018 * k, 0.013 * k]),
    limb([at[0] - 0.03 * k, at[1] + 0.006, at[2]], [at[0] + 0.03 * k, at[1] + 0.006, at[2]], 0.005),
    limb(at, [at[0], at[1] - 0.03 * k, at[2] - 0.006], 0.005),
  )
const ribs = (i: number, s: number, broken = 1): S => {
  const z = 0.47 - i * 0.041,
    w = 0.09 + Math.sin((i + 1.4) * 0.42) * 0.055,
    h = 0.2 - Math.abs(i - 3) * 0.009
  const pts: V3[] = [
    [s * 0.018, 0.075, z],
    [s * w * 0.85, 0.07, z - 0.008],
    [s * w * 1.12, 0.13, z - 0.026],
    [s * w * 0.82, h, z - 0.048],
    [s * 0.032, h + 0.008, z - 0.05],
  ]
  return pipe(pts.slice(0, Math.round(2 + 3 * broken)), (u) => 0.0068 - u * 0.0018, 5)
}
const finger = (at: V3, yaw: number, n: number, k = 1): S[] =>
  times(n, (i) => {
    const a = yaw + (i - (n - 1) / 2) * 0.24,
      p = (d: number, y: number): V3 => [at[0] + Math.sin(a) * d * k, at[1] + y, at[2] + Math.cos(a) * d * k]
    return [
      limb(p(0.02, 0.006), p(0.072, 0.012), 0.0052, 0.0042),
      limb(p(0.078, 0.012), p(0.112, 0.008), 0.0046, 0.0036),
      limb(p(0.117, 0.007), p(0.14, 0.002), 0.004, 0.0028),
    ]
  })
const pelvis: S = cut(
  melt(
    0.03,
    pair(egg([0.082, 0.085, -0.02], [0.058, 0.05, 0.072])),
    egg([0, 0.06, 0.0], [0.04, 0.03, 0.05]),
    pair(limb([0.07, 0.08, -0.07], [0.015, 0.11, -0.1], 0.014)),
  ),
  uni(ball([0, 0.1, -0.05], 0.046), pair(egg([0.075, 0.13, 0.0], [0.045, 0.05, 0.05]))),
  0.012,
)
const cloth =
  (c: V3): Paint =>
  (x, y, z) => {
    const d = ss(0, 0.5, fbm(x * 11, y * 11, z * 11, 5) + 0.1)
    return { c: soil(c, d * 0.8), kind: 'fabric', rough: 0.9 }
  }
const boot = (at: V3, yaw: number, lean: number): Part[] =>
  [
    {
      s: bump(
        cut(
          melt(
            0.05,
            limb([0, 0.05, 0], [0, 0.052, 0.17], 0.047, 0.042),
            limb([0, 0.06, 0], [0, 0.25, -0.02], 0.05, 0.06),
          ),
          uni(box([0, -0.1, 0], [0.3, 0.1, 0.4]), limb([0, 0.16, -0.01], [0, 0.32, -0.02], 0.046, 0.054)),
          0.008,
        ),
        0.006,
        (x, y, z) => (crumple(x * 9, y * 16, z * 9, 2) - 0.3) * 0.012,
      ),
      skin: dirty([0.16, 0.115, 0.08], { kind: 'rubber', rough: 0.7 }, 0.9, 14),
    } as Part,
  ].map((p) => shift(p, at, [lean, yaw, 0]))
// A rotten vest that fell flat between the ribs.
const vest: Part = {
  s: bump(
    cut(
      both(
        fat(melt(0.05, egg([0, 0.08, 0.3], [0.185, 0.13, 0.25])), 0.006),
        box([0, 0.06, 0.28], [0.3, 0.075, 0.2]),
      ),
      egg([0, 0.11, 0.3], [0.165, 0.115, 0.235]),
      0.004,
    ),
    0.02,
    (x, y, z) =>
      (crumple(x * 8, y * 13, z * 8, 3) - 0.35) * 0.03 - ss(0.16, 0.26, noise(x * 9, y * 9, z * 9)) * 0.03,
  ),
  skin: cloth([0.3, 0.16, 0.08]),
  fine: 1.15,
}
const oldHat = (at: V3, r: V3): Part[] =>
  caver['prop/helmet']()
    .parts.slice(0, 3)
    .map((p) => {
      const old = p.skin
      return shift(
        {
          ...p,
          fine: 0.7,
          share: 0.9,
          skin: (x, y, z, n) => {
            const k = typeof old === 'function' ? old(x, y, z, n) : old,
              d = ss(-0.1, 0.45, fbm(x * 12, y * 12, z * 12, 4))
            return {
              ...k,
              tint: 0,
              c: (k.tint ?? 0) > 0.1 ? soil([0.62, 0.27, 0.07], d * 0.85) : k.c,
              rough: 0.5 + d * 0.4,
            }
          },
        },
        at,
        r,
      )
    })
const skeleton = () => {
  const spine = times(15, (i) =>
    vertebra(
      [Math.sin(i * 0.4) * 0.008, 0.062 + Math.sin(i * 0.3) * 0.014, 0.56 - i * 0.0355],
      i < 4 ? 0.75 : 1 + i * 0.02,
    ),
  )
  const arms: S[] = [
    long([0.17, 0.075, 0.49], [0.3, 0.035, 0.24], 0.012),
    long([0.305, 0.03, 0.225], [0.2, 0.035, 0.0], 0.0085),
    long([0.322, 0.028, 0.21], [0.222, 0.03, -0.01], 0.0075),
    ...finger([0.205, 0.02, -0.02], 2.75, 5),
    // The other arm reaches past the head
    long([-0.17, 0.075, 0.49], [-0.35, 0.035, 0.68], 0.012),
    long([-0.355, 0.03, 0.7], [-0.27, 0.035, 0.93], 0.0085),
    long([-0.373, 0.028, 0.705], [-0.29, 0.028, 0.94], 0.0075),
    ...finger([-0.275, 0.02, 0.95], 0.35, 5),
  ]
  const legs: S[] = [
    long([0.095, 0.075, -0.06], [0.24, 0.075, -0.43], 0.0165),
    long([0.235, 0.06, -0.455], [0.13, 0.05, -0.79], 0.0135),
    long([0.258, 0.05, -0.46], [0.165, 0.045, -0.79], 0.007),
    long([-0.095, 0.075, -0.06], [-0.135, 0.065, -0.47], 0.0165),
    long([-0.14, 0.055, -0.495], [-0.155, 0.05, -0.86], 0.0135),
    long([-0.165, 0.045, -0.495], [-0.19, 0.045, -0.85], 0.007),
  ]
  return m(
    [
      ...skull([0.03, 0.09, 0.72], [0.25, -0.35, 0.12]),
      { s: uni(...spine), skin: bone, fine: 0.8 },
      {
        s: uni(...times(9, (i) => [ribs(i, 1, i === 5 ? 0.45 : 1), ribs(i, -1, i === 2 ? 0.6 : 1)])),
        skin: bone,
        fine: 0.65,
        share: 1.5,
      },
      { s: melt(0.008, limb([0, 0.215, 0.43], [0, 0.205, 0.26], 0.0135, 0.011)), skin: bone },
      {
        s: pair(
          melt(
            0.01,
            limb([0.025, 0.2, 0.47], [0.165, 0.1, 0.5], 0.0075),
            egg([0.12, 0.045, 0.42], [0.045, 0.01, 0.065]),
          ),
        ),
        skin: bone,
      },
      { s: pelvis, skin: bone, share: 1.2 },
      { s: uni(...arms), skin: bone, fine: 0.7, share: 1.4 },
      { s: uni(...legs), skin: bone, share: 1.1 },
      ...boot([0.135, 0, -0.84], 2.7, 0),
      ...boot([-0.165, 0.05, -0.92], 3.3, -1.1),
      vest,
      ...oldHat([0.24, 0.1, 0.86], [0.3, 0.5, -0.5]),
      // The belt with an empty water bottle
      {
        s: bump(
          both(ring([0, 0.07, -0.015], [0, 0.1, 1], 0.135, 0.02), box([0, 0.1, 0], [0.2, 0.09, 0.2])),
          0.004,
          (x, y, z) => fbm(x * 30, y * 30, z * 30) * 0.006,
        ),
        skin: cloth([0.12, 0.09, 0.06]),
        fine: 0.8,
      },
      {
        s: melt(
          0.01,
          egg([-0.27, 0.055, 0.16], [0.065, 0.045, 0.08]),
          rod([-0.27, 0.058, 0.23], [-0.27, 0.06, 0.262], 0.016, 0.003),
        ),
        skin: rust(0.5),
      },
    ],
    0.0058,
    17000,
    0.06,
  )
}
const scattered = () => {
  const r = dice(4),
    bones = [
      long([-0.3, 0.03, -0.5], [-0.02, 0.035, -0.75], 0.0165),
      long([0.25, 0.03, -0.35], [0.5, 0.035, -0.66], 0.0165),
      long([0.3, 0.025, 0.1], [0.34, 0.025, 0.48], 0.0135),
      long([-0.5, 0.025, 0.05], [-0.3, 0.06, 0.34], 0.0135),
      long([-0.1, 0.05, 0.1], [0.18, 0.025, 0.2], 0.012),
      long([-0.45, 0.02, 0.6], [-0.22, 0.02, 0.52], 0.0085),
      long([0.1, 0.02, -0.32], [0.16, 0.02, -0.56], 0.0085),
      ...times(8, (i) => vertebra([-0.16 + i * 0.05 + r() * 0.05, 0.025, -0.1 + (r() - 0.5) * 0.28], 1)),
      ...finger([-0.5, 0.01, -0.3], 1, 5),
      ...finger([0.45, 0.01, 0.1], 4, 4),
    ]
  const rib = times(9, (i) =>
    move(
      ribs(4, i % 2 ? 1 : -1, 0.6 + r() * 0.4),
      [(r() - 0.5) * 0.7, -0.03, (r() - 0.5) * 0.8 - 0.28],
      [0, r() * 6, 0],
    ),
  )
  return m(
    [
      ...skull([-0.12, 0.085, 0.62], [-1.0, 0.6, 0.3]),
      { s: uni(...bones), skin: bone, fine: 0.8 },
      { s: uni(...rib), skin: bone, fine: 0.7, share: 1.2 },
      { s: move(pelvis, [0.12, -0.02, -0.02], [0.2, 2, 0]), skin: bone },
      ...boot([0.35, 0, -0.78], 1, 0),
      ...boot([-0.45, 0.045, -0.75], 0.2, -1.4),
      shift({ ...vest, fine: 1.3 }, [0.0, -0.035, -0.1], [0, 1.2, 0]),
      ...oldHat([0.35, 0.07, 0.72], [0.2, 2, 2.6]),
    ],
    0.0062,
    13000,
    0.06,
  )
}

// ------------------------------------------------------------ the mine
const frame = () => {
  const post = (x: number, t: number): Part => ({
    s: hewn(melt(0.02, limb([x, -0.12, 0], [x + t, 1.34, 0], 0.085, 0.078)), 1, 0.014),
    skin: timber(1),
    share: 1.1,
  })
  return m(
    [
      post(-0.87, 0.04),
      post(0.86, -0.03),
      {
        s: hewn(move(box([0, 0, 0], [1.03, 0.088, 0.09], 0.02), [0, 1.4, 0], [0, 0, 0.018]), 0, 0.012),
        skin: timber(0, [0.3, 0.21, 0.14]),
      },
      ...[-1, 1].map((s): Part => ({
        s: hewn(
          move(box([0, 0, 0], [0.24, 0.042, 0.045], 0.008), [s * 0.66, 1.19, 0.01], [0, 0, s * -0.8]),
          0,
          0.006,
        ),
        skin: timber(0, [0.33, 0.23, 0.15]),
      })),
      // Wedges and dog irons
      ...[-1, 1].map((s): Part => ({
        s: uni(
          move(box([0, 0, 0], [0.1, 0.022, 0.075], 0.003), [s * 0.8, 1.505, 0], [0, 0, s * 0.1]),
          move(box([0, 0, 0], [0.08, 0.018, 0.06], 0.003), [s * 0.5, 1.5, 0.02], [0, 0.3, -s * 0.12]),
        ),
        skin: timber(0, [0.42, 0.3, 0.19]),
        share: 0.7,
      })),
      ...[-1, 1].map((s): Part => ({
        s: pipe(
          [
            [s * 0.84, 1.16, 0.075],
            [s * 0.84, 1.17, 0.1],
            [s * 0.83, 1.38, 0.108],
            [s * 0.83, 1.39, 0.075],
          ],
          0.008,
        ),
        skin: rust(0.6),
        fine: 0.6,
      })),
      {
        s: uni(...times(3, (i) => rod([0.2 + i * 0.04, 1.4, 0.08], [0.2 + i * 0.04, 1.4, 0.108], 0.007))),
        skin: rust(0.6),
        fine: 0.6,
      },
      // A rag and a hook somebody hung there
      {
        s: uni(
          rod([-0.28, 1.33, 0], [-0.28, 1.25, 0], 0.004),
          pipe(
            [
              [-0.28, 1.25, 0],
              [-0.27, 1.21, 0],
              [-0.25, 1.215, 0],
              [-0.247, 1.235, 0],
            ],
            0.004,
          ),
        ),
        skin: rust(0.6),
        fine: 0.6,
      },
    ],
    0.012,
    5200,
    0.14,
  )
}
const rail = () => {
  const profile: [number, number][] = [
    [-0.042, 0],
    [0.042, 0],
    [0.042, 0.012],
    [0.009, 0.022],
    [0.009, 0.062],
    [0.026, 0.07],
    [0.026, 0.09],
    [-0.026, 0.09],
    [-0.026, 0.07],
    [-0.009, 0.062],
    [-0.009, 0.022],
    [-0.042, 0.012],
  ]
  return m(
    [
      ...[-0.42, 0.42].map((x): Part => ({
        s: bump(
          move(slab(profile, 1.66), [x, 0.055, 0]),
          0.003,
          (a, b, c) => fbm(a * 22, b * 22, c * 9) * 0.004,
        ),
        skin: (a, b, c, n) =>
          n[1] > 0.8 && b > 0.14
            ? { c: [0.42, 0.35, 0.3], kind: 'steel', metal: 0.85, rough: 0.34 + fbm(a * 20, b, c * 12) * 0.3 }
            : rust(0.3)(a, b, c, n),
        share: 1.2,
      })),
      ...times(5, (i): Part => ({
        s: hewn(
          move(
            box([0, 0, 0], [0.61 + Math.sin(i * 5) * 0.03, 0.042, 0.085], 0.014),
            [Math.sin(i * 3) * 0.03, 0.02, -1.3 + i * 0.65],
            [0.02 * Math.sin(i * 7), (i - 2) * 0.03, 0.02 * Math.cos(i * 4)],
          ),
          0,
          0.012,
        ),
        skin: timber(0, [0.26, 0.19, 0.13]),
      })),
      {
        s: uni(
          ...times(5, (i) =>
            [-0.42, 0.42].flatMap((x) =>
              [-1, 1].map((s) =>
                move(
                  melt(
                    0.004,
                    rod([0, 0, 0], [0, 0.024, 0], 0.0075),
                    box([-s * 0.007, 0.024, 0], [0.014, 0.006, 0.009], 0.002),
                  ),
                  [x + s * 0.053, 0.055, -1.3 + i * 0.65 + s * 0.03],
                ),
              ),
            ),
          ),
        ),
        skin: rust(0.5),
        fine: 0.6,
        share: 0.7,
      },
      {
        s: uni(
          ...times(12, (i) =>
            pebble([Math.sin(i * 8.3) * 0.62, 0.005, -1.55 + i * 0.28], 0.03 + ((i * 37) % 10) / 300, i),
          ),
        ),
        skin: stone(),
        share: 0.6,
      },
    ],
    0.0105,
    6500,
    0.09,
  )
}
const cart = () => {
  const out = cut(box([0, 0.83, 0], [0.5, 0.3, 0.69], 0.05), box([0, 0.93, 0], [0.473, 0.36, 0.663], 0.035))
  const tub = {
    f: (x: number, y: number, z: number) =>
      out.f(x / (0.82 + (y - 0.53) * 0.3), y, z / (0.9 + (y - 0.53) * 0.16)) * 0.82,
    b: [-0.55, 0.5, -0.75, 0.55, 1.15, 0.75] as S['b'],
  }
  const wheel = (x: number, z: number): Part => ({
    s: uni(
      cut(
        spin([
          [0.0, -0.035],
          [0.155, -0.035],
          [0.155, 0.018],
          [0.185, 0.02],
          [0.185, 0.038],
          [0.0, 0.038],
        ]),
        uni(
          ...times(5, (i) =>
            rod(
              [Math.cos(i * 1.257) * 0.095, -0.1, Math.sin(i * 1.257) * 0.095],
              [Math.cos(i * 1.257) * 0.095, 0.1, Math.sin(i * 1.257) * 0.095],
              0.032,
            ),
          ),
        ),
        0.004,
      ),
      rod([0, -0.06, 0], [0, 0.06, 0], 0.035, 0.005),
    ),
    skin: rust(0.7),
    fine: 0.8,
  })
  return m(
    [
      {
        s: bump(tub, 0.012, (x, y, z) => fbm(x * 5, y * 5, z * 5, 4) * 0.018),
        skin: (x, y, z, n) => {
          const k = rust(0.45)(x, y, z, n),
            p =
              ss(0.05, 0.16, fbm(x * 5 + 9, y * 5, z * 5, 5)) *
              (n[1] > 0.5 ? 0 : 1) *
              (Math.abs(x) > 0.4 || Math.abs(z) > 0.58 ? 1 : 0)
          return {
            ...k,
            c: [mix((k.c as V3)[0], 0.13, p), mix((k.c as V3)[1], 0.2, p), mix((k.c as V3)[2], 0.19, p)],
            rough: mix(k.rough!, 0.5, p),
          }
        },
        share: 1.3,
      },
      {
        s: uni(...[-0.3, 0.3].map((z) => both(fat(tub, 0.012), box([0, 0.83, z], [0.6, 0.33, 0.03])))),
        skin: rust(0.5),
      },
      {
        s: uni(
          ...times(7, (i) =>
            [-1, 1].flatMap((s) =>
              [-0.3, 0.3].map((z) => ball([s * (0.418 + i * 0.011), 0.58 + i * 0.075, z], 0.013)),
            ),
          ),
        ),
        skin: rust(0.7),
        fine: 0.6,
        share: 0.8,
      },
      {
        s: uni(
          box([0.25, 0.46, 0], [0.05, 0.06, 0.66], 0.01),
          box([-0.25, 0.46, 0], [0.05, 0.06, 0.66], 0.01),
          box([0, 0.46, 0.5], [0.3, 0.05, 0.045], 0.01),
          box([0, 0.46, -0.5], [0.3, 0.05, 0.045], 0.01),
        ),
        skin: timber(2, [0.25, 0.18, 0.12]),
      },
      ...[-1, 1].flatMap((x) =>
        [-0.4, 0.4].map((z) => shift(wheel(0, 0), [x * 0.42, 0.33, z], [0, 0, (x * Math.PI) / 2])),
      ),
      { s: uni(...[-0.4, 0.4].map((z) => rod([-0.43, 0.33, z], [0.43, 0.33, z], 0.021))), skin: rust(0.7) },
      {
        s: uni(
          ...[-1, 1].map((s) =>
            uni(
              ring([0, 0.47, s * 0.745], [1, 0, 0], 0.034, 0.011),
              rod([0, 0.47, s * 0.64], [0, 0.47, s * 0.715], 0.016),
            ),
          ),
        ),
        skin: rust(0.7),
        fine: 0.7,
      },
      {
        s: uni(
          ...times(26, (i) =>
            pebble(
              [
                Math.sin(i * 2.4) * 0.33 * Math.sqrt(i / 26),
                1.02 - (i / 26) * 0.1 + ((i * 7) % 5) * 0.014,
                Math.cos(i * 2.4) * 0.52 * Math.sqrt(i / 26),
              ],
              0.085 + ((i * 13) % 10) / 190,
              i,
            ),
          ),
        ),
        skin: stone([0.36, 0.32, 0.29]),
        share: 0.9,
        fine: 1.2,
      },
    ],
    0.0115,
    13500,
    0.12,
  )
}
const lantern = (lit = true) => {
  const iron = rust(0.5)
  return m(
    [
      {
        s: uni(
          spin([
            [0.098, 0],
            [0.1, 0.012],
            [0.094, 0.05],
            [0.07, 0.066],
            [0.05, 0.08],
            [0.046, 0.095],
          ]),
          spin([
            [0.047, 0.29],
            [0.06, 0.3],
            [0.064, 0.315],
            [0.05, 0.34],
            [0.046, 0.365],
            [0.058, 0.37],
            [0.046, 0.39],
            [0.01, 0.4],
          ]),
        ),
        skin: (x, y, z, n) => ({
          ...iron(x, y, z, n),
          c: mixed(iron(x, y, z, n).c as V3, [0.12, 0.22, 0.17], ss(-0.1, 0.12, fbm(x * 18, y * 18, z * 18))),
        }),
        share: 1.3,
      },
      // Hot glass with the flame behind it
      {
        s: bump(
          spin([
            [0.04, 0.094],
            [0.058, 0.13],
            [0.064, 0.17],
            [0.058, 0.215],
            [0.044, 0.26],
            [0.04, 0.292],
          ]),
          0.001,
          (x, y, z) => noise(x * 40, y * 40, z * 40) * 0.0006,
        ),
        skin: (x, y, z) => {
          const k = Math.exp(-(((y - 0.16) / 0.045) ** 2)),
            s = ss(0.2, 0.28, y)
          if (!lit)
            return {
              c: [0.2 - s * 0.14, 0.19 - s * 0.14, 0.15 - s * 0.1],
              kind: 'glass',
              rough: 0.2 + s * 0.4,
            }
          return {
            c: [1, mix(0.45, 0.72, k), mix(0.12, 0.36, k)],
            kind: 'glass',
            rough: 0.15,
            glow: (1.1 + k * 5.5) * (1 - s * 0.75),
          }
        },
      },
      {
        s: uni(
          ...times(4, (i) => {
            const a = i * 1.571 + 0.78
            return pipe(
              [
                [Math.cos(a) * 0.088, 0.045, Math.sin(a) * 0.088],
                [Math.cos(a) * 0.085, 0.17, Math.sin(a) * 0.085],
                [Math.cos(a) * 0.056, 0.305, Math.sin(a) * 0.056],
              ],
              0.0036,
            )
          }),
          ring([0, 0.155, 0], [0, 1, 0], 0.085, 0.0026),
          ring([0, 0.205, 0], [0, 1, 0], 0.079, 0.0026),
          pipe(
            [
              [-0.09, 0.3, 0],
              [-0.1, 0.4, 0.01],
              [-0.06, 0.475, 0.02],
              [0, 0.495, 0.022],
              [0.06, 0.475, 0.02],
              [0.1, 0.4, 0.01],
              [0.09, 0.3, 0],
            ],
            0.0035,
          ),
          pair(
            pipe(
              [
                [0.09, 0.3, 0],
                [0.095, 0.2, 0],
                [0.085, 0.06, 0],
              ],
              0.0065,
            ),
          ),
        ),
        skin: iron,
        fine: 0.7,
        share: 1.2,
      },
      { s: rod([0.094, 0.07, 0], [0.125, 0.07, 0], 0.01, 0.002), skin: iron, fine: 0.7 },
    ],
    0.0036,
    5200,
    0.03,
  )
}
const mixed = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]
const crate = () => {
  const board = (at: V3, h: V3, along: 0 | 1 | 2, r = 0): Part => ({
    s: hewn(move(box([0, 0, 0], h, 0.004), at, [0, 0, r]), along, 0.0035),
    skin: timber(along, [0.4, 0.3, 0.19]),
    share: 0.8,
  })
  return m(
    [
      { s: box([0, 0.3, 0], [0.33, 0.27, 0.33]), skin: { c: [0.05, 0.035, 0.025], rough: 1 }, share: 0.1 },
      ...times(4, (i) =>
        [-1, 1].flatMap((s) => [
          board(
            [s * 0.005 * i, 0.09 + i * 0.142, s * 0.345],
            [0.36, 0.065, 0.013],
            0,
            0.006 * Math.sin(i * 9 + s),
          ),
          board([s * 0.345, 0.09 + i * 0.142, 0], [0.013, 0.065, 0.335], 2),
        ]),
      ),
      ...times(5, (i) =>
        board([-0.295 + i * 0.147, 0.603, 0], [0.068, 0.012, 0.375], 2, 0.01 * Math.sin(i * 5)),
      ),
      ...[-1, 1].flatMap((x) =>
        [-1, 1].map((z) => board([x * 0.345, 0.3, z * 0.368], [0.036, 0.3, 0.011], 1)),
      ),
      ...[-1, 1].map((z) => board([0, 0.3, z * 0.368], [0.41, 0.032, 0.01], 0, 0.72)),
      ...[-1, 1].map((z) => board([0, 0.625, z * 0.27], [0.37, 0.011, 0.04], 0)),
      {
        s: uni(
          ...[-1, 1].flatMap((x) =>
            [-1, 1].flatMap((z) => times(4, (i) => ball([x * 0.345, 0.09 + i * 0.142, z * 0.38], 0.0055))),
          ),
        ),
        skin: rust(0.7),
        fine: 0.5,
        share: 0.5,
      },
      // Rope handles
      ...[-1, 1].map((s): Part => ({
        s: pipe(
          [
            [s * 0.36, 0.42, -0.1],
            [s * 0.4, 0.4, -0.085],
            [s * 0.41, 0.345, 0],
            [s * 0.4, 0.4, 0.085],
            [s * 0.36, 0.42, 0.1],
          ],
          0.011,
        ),
        skin: { c: [0.5, 0.42, 0.28], kind: 'rope', rough: 0.95 },
        fine: 0.8,
      })),
    ],
    0.0062,
    7200,
    0.07,
  )
}

// ------------------------------------------------------------ camp
const tent = () => {
  const side = (s: number): S => {
    // One sheet of canvas that sags between the poles
    const flat = slabZ(
      [
        [s * 0.985, 0],
        [s * 1.0, 0.012],
        [0.0, 1.086],
        [-s * 0.014, 1.064],
      ],
      1.02,
    )
    return {
      b: [-1.1, -0.05, -1.05, 1.1, 1.15, 1.05],
      f: (x, y, z) => {
        const d =
          (crumple(x * 2.4, y * 2.2, z * 1.9, 3) - 0.35) * 0.06 -
          Math.sin(clamp(y / 1.05, 0, 1) * Math.PI) * (0.05 + 0.03 * Math.cos(z * 3)) * ss(1.06, 0.9, y)
        return flat.f(x - s * d * 0.74, y - d * 0.68, z) * 0.8
      },
    }
  }
  const sheet =
    (c: V3): Paint =>
    (x, y, z) => {
      const d = ss(-0.05, 0.5, fbm(x * 4, y * 4, z * 4, 5) + ss(0.35, 0, y) * 0.4)
      return { c: soil([c[0], c[1], c[2]], d * 0.85), kind: 'fabric', rough: 0.85 }
    }
  return m(
    [
      { s: side(1), skin: sheet([0.55, 0.3, 0.1]), share: 1.2 },
      {
        s: cut(
          side(-1),
          bump(
            egg([-0.6, 0.42, 0.45], [0.16, 0.26, 0.22]),
            0.06,
            (x, y, z) => noise(x * 11, y * 11, z * 11) * 0.06,
          ),
        ),
        skin: sheet([0.5, 0.26, 0.09]),
        share: 1.2,
      },
      {
        s: uni(
          rod([0, 1.045, -1.06], [0, 1.045, 1.06], 0.013),
          rod([0, 0, 0.98], [0, 1.08, 0.98], 0.014),
          rod([0.03, 0, -0.98], [0, 1.08, -0.98], 0.014),
        ),
        skin: steel(0.55),
      },
      // The sleeping bag was left in a hurry
      {
        s: bump(
          melt(0.1, egg([0.05, 0.08, -0.25], [0.28, 0.085, 0.6]), egg([0.14, 0.1, 0.42], [0.3, 0.1, 0.26])),
          0.03,
          (x, y, z) => Math.abs(Math.sin(z * 24)) * 0.018 + (crumple(x * 5, y * 5, z * 5, 2) - 0.3) * 0.022,
        ),
        skin: sheet([0.14, 0.2, 0.28]),
      },
      {
        s: bump(
          egg([-0.28, 0.08, 0.66], [0.17, 0.07, 0.11]),
          0.015,
          (x, y, z) => (crumple(x * 9, y * 9, z * 9, 2) - 0.3) * 0.02,
        ),
        skin: sheet([0.42, 0.4, 0.36]),
      },
      {
        s: uni(
          ...[-1, 1].flatMap((s) =>
            [-0.95, 0.95].map((z) =>
              uni(
                pipe(
                  [
                    [s * 0.97, 0.02, z],
                    [s * 1.18, 0.0, z * 1.05],
                  ],
                  0.004,
                ),
                rod([s * 1.17, -0.06, z * 1.05], [s * 1.21, 0.07, z * 1.06], 0.009),
              ),
            ),
          ),
        ),
        skin: rust(0.6),
        fine: 0.6,
      },
    ],
    0.012,
    8500,
    0.15,
  )
}
const slabZ = (pts: [number, number][], half: number): S => slab(pts, half, 0.004)
const fire = () =>
  m(
    [
      ...times(11, (i): Part => ({
        s: pebble(
          [Math.cos(i * 0.571) * 0.4, 0.045, Math.sin(i * 0.571) * 0.4],
          0.088 + ((i * 7) % 5) * 0.008,
          i,
        ),
        skin: (x, y, z, n) => {
          const k = stone()(x, y, z, n),
            soot = ss(0.42, 0.3, Math.hypot(x, z)) * 0.8
          return { ...k, c: mixed(k.c as V3, [0.05, 0.045, 0.04], soot) }
        },
        share: 0.5,
      })),
      {
        s: bump(
          egg([0, 0, 0], [0.33, 0.045, 0.33]),
          0.02,
          (x, y, z) => fbm(x * 18, y * 18, z * 18, 4) * 0.035,
        ),
        skin: (x: number, y: number, z: number): Skin => {
          const e = ss(0.0, 0.3, fbm(x * 15 + 4, y * 15, z * 15, 4)) * ss(0.28, 0.08, Math.hypot(x, z))
          return {
            c: [mix(0.2, 1, e), mix(0.19, 0.33, e), mix(0.18, 0.06, e)],
            rough: 0.95,
            glow: e * 5,
            kind: 'stone',
          }
        },
      },
      ...times(5, (i): Part => {
        const a = i * 1.35,
          p: V3 = [Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3],
          q: V3 = [-Math.cos(a) * 0.05, 0.16 + i * 0.012, -Math.sin(a) * 0.05]
        return {
          s: bump(
            limb(p, q, 0.034, 0.026),
            0.008,
            (x, y, z) => Math.abs(noise(x * 26, y * 26, z * 26)) * 0.014 - 0.004,
          ),
          skin: (x, y, z) => {
            const d = Math.hypot(x, z),
              e = ss(0.02, 0.2, noise(x * 26, y * 26, z * 26) * -1 + 0.1) * ss(0.2, 0.05, d)
            return {
              c: [mix(0.07 + d * 0.3, 1, e), mix(0.055 + d * 0.2, 0.3, e), mix(0.05 + d * 0.1, 0.05, e)],
              kind: 'wood',
              rough: 0.95,
              glow: e * 4,
            }
          },
        }
      }),
      // A dented pot
      {
        s: bump(
          cut(
            spin([
              [0.075, 0],
              [0.085, 0.015],
              [0.088, 0.12],
              [0.094, 0.125],
            ]),
            spin([
              [0.078, 0.01],
              [0.082, 0.3],
            ]),
          ),
          0.008,
          (x, y, z) => noise(x * 11, y * 11, z * 11) * 0.007,
        ),
        skin: steel(0.4),
        fine: 0.6,
      },
    ].map((p, i, l) =>
      i === l.length - 1 ? shift(p as Part, [0.56, 0.0, 0.3], [0.15, 0, -0.1]) : (p as Part),
    ),
    0.0085,
    8000,
    0.08,
  )
const page = () => {
  const leaf = (yaw: number, y: number, x: number, z: number, seed: number): Part => {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    return {
      s: {
        f: (a, b, d) => {
          const u = (a - x) * c - (d - z) * s,
            v = (a - x) * s + (d - z) * c,
            curl = Math.max(0, (u + v * 0.6 - 0.07) * 0.9) ** 2 * 6 + fbm(u * 9 + seed, 1, v * 9, 3) * 0.02,
            e = Math.max(
              Math.abs(u) - 0.11 - noise(v * 60, seed, 0) * 0.003,
              Math.abs(v) - 0.152 - noise(u * 60, 3, seed) * 0.006,
            )
          return Math.max((Math.abs(b - y - curl) - 0.0016) * 0.6, e)
        },
        b: [x - 0.2, y - 0.02, z - 0.2, x + 0.2, y + 0.13, z + 0.2],
      },
      skin: (a, b, d, n) => {
        const u = (a - x) * c - (d - z) * s,
          v = (a - x) * s + (d - z) * c,
          row = Math.abs((((v + 0.13) / 0.0165) % 1) - 0.5),
          line = Math.floor((v + 0.13) / 0.0165),
          ink =
            n[1] > 0.3 &&
            Math.abs(v) < 0.125 &&
            u > -0.085 &&
            u < 0.085 - Math.abs(noise(line * 3.3, seed, 0)) * 0.06 &&
            row < 0.2 + noise(u * 260, line * 9, seed) * 0.16 &&
            noise(u * 70, line * 5, seed) > -0.35
              ? 1
              : 0,
          stain = ss(0.05, 0.4, fbm(u * 11, v * 11, seed, 4))
        return {
          c: ink ? [0.12, 0.09, 0.07] : [0.8 - stain * 0.28, 0.72 - stain * 0.34, 0.53 - stain * 0.3],
          rough: 0.92,
          kind: 'plain',
        }
      },
      edges: 1.5,
      fine: 0.5,
    }
  }
  return m([leaf(0.2, 0.012, 0, 0, 2), leaf(-0.35, 0.03, 0.06, 0.03, 8)], 0.0028, 9000, 0.02)
}
const relic = () => {
  const gold: Paint = (x, y, z) => {
    const d = ss(0, 0.45, fbm(x * 26, y * 26, z * 26, 5))
    return {
      c: soil([0.86, 0.6, 0.2], d * 0.8),
      kind: 'steel',
      metal: 1 - d * 0.8,
      rough: 0.24 + d * 0.5,
      worn: 0.35,
    }
  }
  // A small idol: a crouching figure with a wide mouth, horns and two red stones for eyes
  const figure = melt(
    0.022,
    egg([0, 0.135, 0], [0.068, 0.085, 0.06]),
    egg([0, 0.255, 0.008], [0.078, 0.07, 0.066]),
    pair(limb([0.058, 0.165, 0.02], [0.082, 0.1, 0.05], 0.022, 0.018)),
    pair(limb([0.082, 0.1, 0.05], [0.03, 0.12, 0.072], 0.017, 0.016)),
    pair(limb([0.045, 0.07, 0.02], [0.068, 0.085, 0.07], 0.03, 0.026)),
    pair(limb([0.068, 0.085, 0.07], [0.055, 0.045, 0.07], 0.024, 0.02)),
  )
  return m(
    [
      {
        s: bump(
          cut(
            melt(
              0.008,
              figure,
              pair(
                pipe(
                  [
                    [0.05, 0.3, 0],
                    [0.095, 0.345, 0],
                    [0.1, 0.4, 0.01],
                    [0.075, 0.43, 0.02],
                  ],
                  (u) => 0.017 * (1 - u * 0.75),
                ),
              ),
              pair(ring([0.03, 0.27, 0.06], [0.15, 0.1, 1], 0.019, 0.005)),
              egg([0, 0.243, 0.073], [0.011, 0.02, 0.012]),
            ),
            uni(egg([0, 0.217, 0.075], [0.044, 0.011, 0.02]), pair(ball([0.03, 0.27, 0.07], 0.011))),
          ),
          0.002,
          (x, y, z) =>
            (Math.abs(y - 0.135) < 0.03 ? Math.sin(y * 420) * 0.0012 : 0) +
            fbm(x * 60, y * 60, z * 60) * 0.0012,
        ),
        skin: gold,
        share: 2,
      },
      {
        s: uni(...times(6, (i) => egg([-0.03 + i * 0.012, 0.218, 0.066], [0.0045, 0.008, 0.005]))),
        skin: gold,
        fine: 0.6,
        share: 0.5,
      },
      {
        s: pair(egg([0.03, 0.27, 0.063], [0.0135, 0.0135, 0.009])),
        skin: { c: [1, 0.1, 0.05], kind: 'glass', rough: 0.05, glow: 2.4 },
        fine: 0.6,
        share: 0.5,
      },
      {
        s: bump(
          spin([
            [0.1, 0],
            [0.108, 0.01],
            [0.1, 0.022],
            [0.09, 0.03],
            [0.09, 0.048],
            [0.098, 0.056],
            [0.07, 0.066],
          ]),
          0.003,
          (x, y, z) => (y > 0.03 && y < 0.05 ? Math.max(0, Math.sin(Math.atan2(z, x) * 18)) * 0.003 : 0),
        ),
        skin: gold,
      },
    ],
    0.0032,
    10000,
    0.03,
  )
}
// A lost rucksack
const loot = () => {
  const d =
    (c: V3): Paint =>
    (x, y, z) => {
      const k = ss(0, 0.5, fbm(x * 12, y * 12, z * 12, 5) + ss(0.12, 0, y) * 0.4)
      return { c: soil(c, k * 0.75), kind: 'fabric', rough: 0.85 }
    }
  const sack = bump(
    melt(0.06, egg([0, 0.15, 0], [0.24, 0.155, 0.15]), egg([0.0, 0.14, -0.02], [0.27, 0.12, 0.12])),
    0.03,
    (x, y, z) => (crumple(x * 7, y * 8, z * 7, 3) - 0.33) * 0.032,
  )
  return m(
    [
      { s: sack, skin: d([0.24, 0.27, 0.17]), share: 1.4 },
      {
        s: bump(
          melt(
            0.04,
            egg([0.01, 0.262, 0.01], [0.17, 0.055, 0.125]),
            egg([0, 0.22, 0.09], [0.14, 0.07, 0.05]),
          ),
          0.02,
          (x, y, z) => (crumple(x * 9, y * 9, z * 9, 3) - 0.33) * 0.022,
        ),
        skin: d([0.3, 0.2, 0.1]),
      },
      {
        s: bump(
          box([0.015, 0.115, 0.145], [0.1, 0.07, 0.045], 0.03),
          0.015,
          (x, y, z) => (crumple(x * 10, y * 10, z * 10, 2) - 0.3) * 0.018,
        ),
        skin: d([0.2, 0.23, 0.14]),
      },
      ...[-0.075, 0.085].map((x): Part => ({
        s: both(
          fat(melt(0.05, sack, egg([0.01, 0.262, 0.01], [0.17, 0.055, 0.125])), 0.006),
          box([x, 0.2, 0.12], [0.013, 0.25, 0.2]),
        ),
        skin: d([0.4, 0.27, 0.13]),
      })),
      {
        s: uni(
          ...[-0.075, 0.085].map((x) =>
            cut(
              box([x, 0.2, 0.176], [0.021, 0.016, 0.005], 0.003),
              box([x, 0.2, 0.176], [0.013, 0.009, 0.02]),
            ),
          ),
        ),
        skin: steel(0.55),
        fine: 0.6,
        share: 0.5,
      },
      {
        s: uni(
          ...[-0.15, 0.13].map((x) =>
            pipe(
              [
                [x, 0.24, -0.11],
                [x * 1.3, 0.2, -0.2],
                [x * 1.5, 0.05, -0.23],
                [x * 1.1, 0.03, -0.14],
              ],
              0.012,
            ),
          ),
        ),
        skin: d([0.33, 0.22, 0.11]),
      },
      // A rolled blanket on top
      {
        s: bump(
          rod([-0.19, 0.345, 0], [0.2, 0.338, 0.01], 0.056, 0.01),
          0.009,
          (x, y, z) =>
            Math.sin(Math.hypot(y - 0.34, z) * 480) * 0.002 + (crumple(x * 9, y * 9, z * 9, 2) - 0.3) * 0.012,
        ),
        skin: (x, y, z, n) => ({
          ...d(Math.abs(Math.sin(x * 38)) > 0.9 ? [0.52, 0.48, 0.38] : [0.42, 0.13, 0.08])(x, y, z, n),
          kind: 'knit',
        }),
      },
      {
        ...shift(coil(4, 0.05, 0.085, 0.005, [0, 0, 0], 0.014, 3), [0.27, 0.13, 0.03], [0, 1.35, 0.1]),
        fine: 0.6,
        share: 1.1,
      },
    ],
    0.0052,
    10500,
    0.05,
  )
}
const anchor = () =>
  m(
    [
      {
        s: uni(
          move(
            melt(
              0.004,
              box([0, 0.03, 0], [0.025, 0.035, 0.005], 0.004),
              box([0, 0.055, 0.02], [0.025, 0.005, 0.024], 0.003),
            ),
            [0, 0, 0],
          ),
          rod([0, 0.03, -0.02], [0, 0.03, 0.016], 0.009, 0.002),
        ),
        skin: steel(0.65),
      },
      {
        s: ring([0, 0.1, 0.03], [1, 0, 0.1], 0.046, 0.0065),
        skin: { c: [1, 0.36, 0.08], kind: 'paint', rough: 0.35, metal: 0.3, glow: 0.5 },
      },
      { s: uni(pebble([0, 0.0, 0], 0.07, 3), pebble([0.06, -0.01, 0.05], 0.045, 7)), skin: stone() },
    ],
    0.0026,
    2600,
    0.03,
  )
const plank = () =>
  m(
    [
      {
        s: hewn(box([0, 0, 0], [0.67, 0.027, 0.165], 0.008), 0, 0.007),
        skin: (x, y, z, n) => ({ ...timber(0, [0.95, 0.72, 0.5])(x, y, z, n), tint: 1 }),
      },
      {
        s: uni(...[-0.58, 0.58].map((x) => rod([x, 0.02, 0.05], [x, 0.032, 0.05], 0.011, 0.002))),
        skin: rust(0.7),
        fine: 0.6,
        share: 0.3,
      },
    ],
    0.0095,
    1100,
    0.05,
  )
// One unit long and one wide, for ladders
const pole = () =>
  m(
    [
      {
        s: bump(
          {
            ...box([0, 0.5, 0], [0.5, 0.5, 0.5], 0.3),
            f: (x, y, z) => Math.max(Math.hypot(x, z) - 0.47, Math.abs(y - 0.5) - 0.5) * 0.6,
          },
          0.04,
          (x, _, z) => noise(x * 4, 1, z * 4) * 0.05,
        ),
        skin: (x, y, z, n) => ({ ...timber(1, [0.4, 0.28, 0.17])(x * 0.07, y, z * 0.07, n) }),
      },
    ],
    0.05,
    180,
    0.2,
  )

// ------------------------------------------------------------ what grows
const mushroom = () => {
  const list: [V3, number, number, V3][] = [
    [[0, 0, 0], 0.4, 0.15, [0.03, 0, 0.02]],
    [[0.15, 0, 0.05], 0.25, 0.105, [0.05, 0, 0.0]],
    [[-0.09, 0, 0.13], 0.19, 0.085, [-0.04, 0, 0.03]],
    [[-0.1, 0, -0.11], 0.3, 0.1, [-0.05, 0, -0.03]],
    [[0.08, 0, -0.13], 0.13, 0.06, [0.02, 0, -0.03]],
    [[0.2, 0, -0.06], 0.09, 0.04, [0.02, 0, 0]],
    [[-0.18, 0, 0.02], 0.11, 0.046, [-0.03, 0, 0]],
  ]
  return m(
    list.flatMap(([at, h, r, d], i): Part[] => {
      const top: V3 = [at[0] + d[0], h, at[2] + d[2]],
        cap = cut(
          egg([0, 0, 0], [r, r * 0.72, r]),
          uni(
            box([0, -r, 0], [r * 2, r * 0.93, r * 2]),
            egg([0, -r * 0.16, 0], [r * 0.93, r * 0.42, r * 0.93]),
          ),
          0.004,
        )
      return [
        {
          s: bump(
            pipe([at, [at[0] + d[0] * 0.2, h * 0.5, at[2] + d[2] * 0.2], top], (u) => r * mix(0.15, 0.1, u)),
            0.002,
            (x, y, z) => noise(x * 50, y * 20, z * 50) * 0.002,
          ),
          skin: (x, y) => ({ c: [0.5, 0.78, 0.68], kind: 'skin', rough: 0.45, glow: ss(0.1, h, y) * 0.5 }),
          fine: 0.8,
        },
        {
          s: move(
            bump(cap, 0.006, (x, y, z) =>
              y < 0.002 ? Math.sin(Math.atan2(z, x) * 30) * 0.0012 : fbm(x * 26, y * 26, z * 26 + i) * 0.004,
            ),
            [top[0], top[1] - r * 0.12, top[2]],
            [d[2] * 3, 0, -d[0] * 3],
          ),
          share: 1.3,
          edges: 0.9,
          skin: (x, y, z, n) => {
            const k = Math.hypot(x - top[0], z - top[2]) / r,
              under = n[1] < -0.1,
              dot = ss(0.28, 0.4, noise(x * 60, y * 60, z * 60 + i))
            return under
              ? { c: [0.35, 1, 0.78], kind: 'skin', rough: 0.5, glow: 2.4 }
              : {
                  c: [
                    mix(0.06, 0.18, k) + dot * 0.3,
                    mix(0.38, 0.62, k) + dot * 0.3,
                    mix(0.36, 0.5, k) + dot * 0.25,
                  ],
                  kind: 'skin',
                  rough: 0.24,
                  glow: 0.35 + ss(0.5, 1, k) * 1.0 + dot * 0.9,
                }
          },
        },
      ]
    }),
    0.0042,
    5200,
    0.05,
  )
}
const glowworm = () =>
  m(
    times(13, (i): Part[] => {
      const r = dice(i + 40),
        h = 0.2 + r() * 0.55,
        x = (r() - 0.5) * 0.8,
        z = (r() - 0.5) * 0.8
      return [
        {
          s: uni(
            rod([x, 0, z], [x, h, z], 0.0013),
            ...times(Math.floor(h / 0.045), (k) => ball([x, 0.03 + k * 0.045, z], 0.0032)),
          ),
          skin: (_, y) => ({ c: [0.55, 0.8, 1], kind: 'glass', rough: 0.05, glow: 0.35 + (y / h) * 0.5 }),
          fine: 0.55,
          share: 0.9,
        },
        {
          s: limb([x, 0.004, z - 0.02], [x + 0.008, 0.006, z + 0.022], 0.0045, 0.0055),
          skin: (_, y, c) => ({
            c: [0.3, 0.72, 1],
            kind: 'glass',
            rough: 0.15,
            glow: c > z + 0.008 ? 8 : 0.4,
          }),
          fine: 0.6,
          share: 1.6,
        },
      ]
    }),
    0.003,
    4200,
    0.02,
  )
const root = () =>
  m(
    times(9, (i): Part => {
      const r = dice(i + 90),
        x = (r() - 0.5) * 0.5,
        z = (r() - 0.5) * 0.5,
        l = 0.45 + r() * 0.6,
        pts: V3[] = times(6, (k) => [
          [
            x + Math.sin(k * 1.4 + i) * 0.05 * k * 0.5,
            -0.05 + (k / 5) * l,
            z + Math.cos(k * 1.1 + i * 2) * 0.05 * k * 0.5,
          ] as V3,
        ]),
        w = 0.011 + r() * 0.014
      return {
        s: bump(
          uni(
            pipe(pts, (u) => w * (1 - u * 0.88)),
            ...times(4, (k) => {
              const p = pts[k + 1]
              return pipe(
                [
                  p,
                  [p[0] + (r() - 0.5) * 0.14, p[1] + 0.07, p[2] + (r() - 0.5) * 0.14],
                  [p[0] + (r() - 0.5) * 0.2, p[1] + 0.17 + r() * 0.07, p[2] + (r() - 0.5) * 0.2],
                ],
                (u) => 0.0038 * (1 - u * 0.7),
                4,
              )
            }),
          ),
          0.004,
          (a, b, c) => noise(a * 70, b * 20, c * 70) * 0.004,
        ),
        skin: timber(1, [0.36, 0.25, 0.16]),
      }
    }),
    0.0048,
    4800,
    0.05,
  )
const eggs = () =>
  m(
    [
      ...times(7, (i): Part => {
        const a = i * 1.9,
          d = i ? 0.19 + (i % 3) * 0.035 : 0,
          r = 0.1 + ((i * 7) % 4) * 0.012
        return {
          s: bump(
            move(
              egg([0, 0, 0], [r, r * 1.28, r]),
              [Math.cos(a) * d, r * 1.02, Math.sin(a) * d],
              [0.2 * Math.sin(i), 0, 0.25 * Math.cos(i)],
            ),
            0.004,
            (x, y, z) =>
              fbm(x * 20, y * 20, z * 20 + i, 4) * 0.006 +
              ss(0.04, 0, Math.abs(noise(x * 15, y * 15, z * 15 + i))) * 0.004,
          ),
          skin: (x, y, z) => {
            const vein = ss(0.05, 0.01, Math.abs(noise(x * 15, y * 15, z * 15 + i))),
              k = ss(-0.1, 0.4, fbm(x * 9, y * 9, z * 9 + i))
            return {
              c: [
                mix(0.72, 0.36, vein * 0.8) - k * 0.1,
                mix(0.68, 0.17, vein * 0.8) - k * 0.14,
                mix(0.5, 0.13, vein * 0.8) - k * 0.14,
              ],
              kind: 'skin',
              rough: 0.16,
              glow: 0.12,
            }
          },
        }
      }),
      // Silk ties them to the floor
      {
        s: uni(
          ...times(22, (i) => {
            const a = i * 2.4,
              b = a + 1.2 + Math.sin(i * 3) * 0.6
            return pipe(
              [
                [Math.cos(a) * 0.4, 0.0, Math.sin(a) * 0.4],
                [Math.cos((a + b) / 2) * 0.24, 0.16 + Math.sin(i * 5) * 0.08, Math.sin((a + b) / 2) * 0.24],
                [Math.cos(b) * 0.38, 0.005, Math.sin(b) * 0.38],
              ],
              0.0022,
              5,
            )
          }),
        ),
        skin: { c: [0.75, 0.75, 0.72], kind: 'fabric', rough: 0.6 },
        fine: 0.55,
        share: 0.8,
      },
    ],
    0.0058,
    7500,
    0.06,
  )

// ------------------------------------------------------------ minerals
// A six sided crystal that grows along y from the origin.
const prism = (r: number, h: number, tip: number, n = 6): S => {
  const dirs = times(n, (i) => [
      [
        Math.cos((i / n) * 6.2832 + 0.26),
        Math.sin((i / n) * 6.2832 + 0.26),
        1 + Math.sin(i * 5.1 + h * 40) * 0.13,
      ] as V3,
    ]),
    l = Math.hypot(1, tip)
  return {
    f: (x, y, z) => {
      let d = -y - r * 0.5
      for (const [c, s, k] of dirs) {
        const e = x * c + z * s
        d = Math.max(d, e - r * k, (e * tip + (y - h) * 1) / l - (k - 1) * r * 1.6)
      }
      return d
    },
    b: [-r * 1.35, -r * 0.5, -r * 1.35, r * 1.35, h + r * 0.4, r * 1.35],
  }
}
const cluster = (seed: number, n: number, size: number, fatness: number, tip: number, sides = 6) => {
  const r = dice(seed)
  return times(n, (i) => {
    const a = i * 2.4 + r(),
      lean = i ? 0.2 + (i / n) * 0.85 + r() * 0.2 : 0.06,
      h = size * (i ? 0.42 + r() * 0.42 : 1),
      w = h * fatness * (0.75 + r() * 0.5)
    return move(
      prism(w, h, tip, sides),
      [Math.sin(a) * 0.05 * Math.min(1, i), 0, Math.cos(a) * 0.05 * Math.min(1, i)],
      [lean, a, 0],
    )
  })
}
const matrix = (c: V3, r = 0.27, seed = 0): Part => ({
  s: bump(
    melt(0.05, egg([0, -0.06, 0], [r, 0.1, r * 0.92])),
    0.05,
    (x, y, z) =>
      fbm(x * 9 + seed, y * 9, z * 9, 5) * 0.06 + Math.abs(noise(x * 7 + seed, y * 7, z * 7)) * 0.03 - 0.02,
  ),
  skin: stone(c),
  fine: 1.3,
  share: 0.7,
})
const gem =
  (c: V3, glow: number, clear = 0.06): Paint =>
  (x, y, z) => {
    const h = Math.hypot(x, y, z),
      veil = ss(0.05, 0.4, fbm(x * 17, y * 9, z * 17, 4)) * 0.35,
      k = mix(0.42, 1.05, ss(0.02, 0.28, h))
    return {
      c: [clamp(c[0] * k + veil, 0, 1), clamp(c[1] * k + veil, 0, 1), clamp(c[2] * k + veil, 0, 1)],
      kind: 'glass',
      rough: clear + veil * 0.3,
      glow: glow * (0.45 + ss(0.05, 0.3, h) * 0.9),
    }
  }
const crystals =
  (
    seed: number,
    n: number,
    size: number,
    fatness: number,
    tip: number,
    skin: Paint,
    host: V3 = [0.33, 0.31, 0.29],
    sides = 6,
  ) =>
  () =>
    m(
      [
        matrix(host, 0.25, seed),
        { s: uni(...cluster(seed, n, size, fatness, tip, sides)), skin, share: 1.5 },
        {
          s: uni(
            ...cluster(seed + 9, 12, size * 0.36, fatness * 1.1, tip, sides).map((s, i) =>
              move(s, [
                Math.cos(i * 2.4) * (0.1 + (i % 4) * 0.028),
                0.015,
                Math.sin(i * 2.4) * (0.1 + (i % 4) * 0.028),
              ]),
            ),
          ),
          skin,
          fine: 0.8,
          share: 0.9,
        },
      ],
      0.0048,
      4200,
      0.05,
    )
// Native metal: wires and leaves that fill a crack in quartz.
const metal = (c: V3, green: number, seed: number) => () => {
  const r = dice(seed),
    veins = times(13, (i) => {
      const a = i * 2.4,
        d = 0.03 + Math.sqrt(i / 13) * 0.17,
        k = 0.03 + r() * 0.032
      return egg(
        [Math.cos(a) * d, 0.055 - d * 0.16 + r() * 0.02, Math.sin(a) * d],
        [k * (1 + r() * 0.5), k * 0.75, k],
      )
    }),
    arms = times(9, (i) => {
      const a = i * 0.7,
        d = 0.06 + r() * 0.1
      return pipe(
        [
          [Math.cos(a) * d * 0.3, 0.05, Math.sin(a) * d * 0.3],
          [Math.cos(a + 0.4) * d, 0.1 + r() * 0.03, Math.sin(a + 0.4) * d],
          [Math.cos(a + 0.9) * d * 1.5, 0.09 + r() * 0.06, Math.sin(a + 0.9) * d * 1.5],
        ],
        (u) => 0.013 * (1 - u * 0.65),
        4,
      )
    })
  return m(
    [
      matrix([0.5, 0.48, 0.45], 0.29, seed),
      {
        s: bump(
          melt(0.022, ...veins, ...arms),
          0.02,
          (x, y, z) =>
            Math.abs(noise(x * 34, y * 34, z * 34)) * 0.022 + fbm(x * 80, y * 80, z * 80, 3) * 0.006 - 0.008,
        ),
        share: 1.7,
        skin: (x, y, z) => {
          const t = ss(0.06, 0.3, fbm(x * 21, y * 21, z * 21, 4)) * green,
            k = 0.85 + noise(x * 50, y * 50, z * 50) * 0.3
          return {
            c: [mix(c[0] * k, 0.16, t), mix(c[1] * k, 0.42, t), mix(c[2] * k, 0.33, t)],
            kind: 'steel',
            metal: 1 - t * 0.9,
            rough: 0.2 + t * 0.6,
            worn: 0.5,
            glow: 0.06,
          }
        },
      },
    ],
    0.0045,
    5200,
    0.04,
  )
}
const all = {
  skeleton,
  scattered,
  frame,
  rail,
  cart,
  lantern: () => lantern(),
  out: () => lantern(false),
  crate,
  tent,
  fire,
  page,
  relic,
  loot,
  anchor,
  plank,
  pole,
  mushroom,
  glowworm,
  root,
  egg: eggs,
  shard: crystals(11, 9, 0.62, 0.15, 1.1, (x, y, z) => {
    const h = ss(0.05, 0.55, Math.hypot(x, y, z)),
      veil = ss(0.05, 0.4, fbm(x * 17, y * 9, z * 17, 4)) * 0.3
    return {
      c: [0.5 + h * 0.35 + veil, 0.5 + h * 0.35 + veil, 0.5 + h * 0.35 + veil],
      kind: 'glass',
      rough: 0.05 + veil * 0.3,
      glow: 0.35 + h * 0.9,
      tint: 1,
    }
  }),
}
const ores = {
  quartz: crystals(21, 9, 0.34, 0.19, 1.3, gem([0.86, 0.89, 0.93], 0.06, 0.08)),
  copper: metal([0.9, 0.44, 0.25], 1, 3),
  silver: metal([0.86, 0.88, 0.91], 0.15, 8),
  gold: metal([1, 0.72, 0.2], 0, 14),
  amethyst: crystals(33, 13, 0.27, 0.26, 1.0, gem([0.5, 0.2, 0.85], 0.55)),
  emerald: crystals(45, 8, 0.33, 0.2, 0.06, gem([0.06, 0.66, 0.33], 0.6), [0.16, 0.16, 0.17]),
  diamond: crystals(57, 8, 0.24, 0.42, 1.0, gem([0.42, 0.86, 1], 1.7, 0.02), [0.2, 0.23, 0.27], 4),
  star: crystals(63, 14, 0.36, 0.2, 1.6, gem([1, 0.6, 0.94], 2.3, 0.02), [0.2, 0.16, 0.22], 5),
}
export const models: Record<string, () => Model> = Object.fromEntries([
  ...Object.entries(all).map(([k, f]) => ['prop/' + k, f]),
  ...Object.entries(ores).map(([k, f]) => ['ore/' + k, f]),
])
