// Animals. They face +z and stand with their back to +y.
import {
  ball,
  box,
  bump,
  clamp,
  crumple,
  dice,
  egg,
  fbm,
  limb,
  melt,
  mix,
  noise,
  pair,
  pipe,
  ss,
  uni,
  type Model,
  type Part,
  type S,
  type Skin,
  type V3,
} from './kit'

const m = (parts: Part[], size: number, tris: number, ao?: number): Model => ({ parts, size, tris, ao })
const times = <A>(n: number, f: (i: number) => A | A[]) =>
  Array.from({ length: n }, (_, i) => f(i)).flat() as A[]
// Wet black chitin with brown joints
const shell =
  (a: V3, b: V3, rough = 0.28) =>
  (x: number, y: number, z: number): Skin => {
    const k = ss(-0.25, 0.4, fbm(x * 4, y * 4, z * 4, 4))
    return {
      c: [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)],
      kind: 'plain',
      rough: rough + k * 0.2,
    }
  }
const spider = () => {
  const belly = egg([0, 0.16, -0.58], [0.4, 0.345, 0.52]),
    chest = melt(0.1, egg([0, 0.05, 0.1], [0.25, 0.16, 0.3]), egg([0, 0.12, 0.26], [0.15, 0.12, 0.17]))
  const r = dice(300),
    hairs: S[] = []
  for (let i = 0; i < 150; i++) {
    const a = r() * 6.283,
      u = Math.acos(1 - r() * 1.5),
      n: V3 = [Math.sin(u) * Math.cos(a), Math.cos(u), Math.sin(u) * Math.sin(a)],
      back = i < 105,
      p: V3 = back
        ? [n[0] * 0.39, 0.16 + n[1] * 0.335, -0.58 + n[2] * 0.51]
        : [n[0] * 0.24, 0.06 + n[1] * 0.16, 0.12 + n[2] * 0.3],
      l = (back ? 0.15 : 0.09) * (0.6 + r() * 0.8)
    hairs.push(limb(p, [p[0] + n[0] * l, p[1] + n[1] * l + 0.01, p[2] + n[2] * l - l * 0.55], 0.0055, 0.0018))
  }
  return m(
    [
      {
        s: bump(
          belly,
          0.035,
          (x, y, z) => fbm(x * 8, y * 8, z * 8, 4) * 0.035 + (crumple(x * 5, y * 5, z * 9, 2) - 0.3) * 0.02,
        ),
        share: 1.1,
        skin: (x, y, z) => {
          // Pale marks in the shape of a skull, more or less
          const u = (z + 0.62) / 0.34,
            mark =
              ss(
                0.02,
                -0.02,
                Math.min(
                  Math.hypot((Math.abs(x) - 0.085) / 0.9, u * 0.3 - 0.02) - 0.055,
                  Math.max(Math.abs(x) - 0.03, Math.abs(u + 0.62) - 0.22),
                  Math.hypot(x * 1.1, (u - 0.75) * 0.3) - 0.035,
                ),
              ) * ss(0.3, 0.42, y),
            k = ss(-0.2, 0.4, fbm(x * 7, y * 7, z * 7, 5))
          return {
            c: [
              mix(mix(0.07, 0.16, k), 0.62, mark),
              mix(mix(0.052, 0.105, k), 0.4, mark),
              mix(mix(0.045, 0.07, k), 0.22, mark),
            ],
            kind: 'fur',
            rough: 0.55 - k * 0.12,
          }
        },
      },
      {
        s: bump(
          chest,
          0.02,
          (x, y, z) =>
            fbm(x * 12, y * 12, z * 12, 4) * 0.016 -
            ss(0.02, 0, Math.abs(Math.abs(x) - 0.1 - z * 0.2)) * 0.012,
        ),
        skin: shell([0.07, 0.048, 0.038], [0.2, 0.115, 0.07]),
      },
      // Eight eyes
      {
        s: uni(
          ...(
            [
              [0.055, 0.185, 0.395, 0.042],
              [0.13, 0.16, 0.36, 0.027],
              [0.06, 0.245, 0.335, 0.024],
              [0.13, 0.215, 0.295, 0.02],
            ] as const
          ).map(([x, y, z, k]) => pair(ball([x, y, z], k))),
        ),
        skin: { c: [0.5, 0.35, 0.14], kind: 'glass', rough: 0.03, glow: 0.55 },
        fine: 0.6,
        share: 1.4,
      },
      {
        s: bump(
          pair(melt(0.03, limb([0.062, 0.07, 0.36], [0.075, -0.07, 0.47], 0.062, 0.05))),
          0.008,
          (x, y, z) => fbm(x * 24, y * 24, z * 24) * 0.012,
        ),
        skin: shell([0.13, 0.05, 0.03], [0.25, 0.12, 0.07]),
      },
      {
        s: pair(
          pipe(
            [
              [0.075, -0.08, 0.5],
              [0.062, -0.17, 0.53],
              [0.035, -0.25, 0.49],
            ],
            (u) => 0.026 * (1 - u * 0.85),
          ),
        ),
        skin: { c: [0.03, 0.02, 0.02], kind: 'glass', rough: 0.08 },
        fine: 0.6,
      },
      {
        s: pair(
          pipe(
            [
              [0.15, 0.03, 0.34],
              [0.27, 0.1, 0.5],
              [0.25, 0.02, 0.68],
              [0.17, -0.08, 0.76],
            ],
            (u) => 0.038 * (1 - u * 0.5),
          ),
        ),
        skin: shell([0.09, 0.055, 0.04], [0.24, 0.14, 0.09]),
        fine: 0.9,
      },
      {
        s: uni(
          ...times(3, (i) =>
            pair(
              limb(
                [0.03 + i * 0.03, 0.06 + i * 0.05, -1.06 + i * 0.02],
                [0.04 + i * 0.035, 0.04 + i * 0.06, -1.17 + i * 0.03],
                0.024,
                0.01,
              ),
            ),
          ),
        ),
        skin: shell([0.1, 0.07, 0.05], [0.2, 0.12, 0.08]),
        fine: 0.8,
      },
      { s: uni(...hairs), skin: { c: [0.24, 0.16, 0.1], kind: 'plain', rough: 0.6 }, fine: 0.5, share: 1.5 },
      {
        s: uni(...times(4, (i) => pair(ball([0.21, 0.04, 0.26 - i * 0.13], 0.058)))),
        skin: shell([0.13, 0.08, 0.05], [0.27, 0.15, 0.09]),
      },
    ],
    0.0125,
    15000,
    0.12,
  )
}
// One joint of a leg: a unit long, a unit thick, hairy and ringed. It is stretched, so the hairs lean.
const leg = () => {
  const r = dice(77),
    hairs = times(46, () => {
      const a = r() * 6.283,
        y = 0.08 + r() * 0.84
      return [
        limb(
          [Math.cos(a) * 0.4, y, Math.sin(a) * 0.4],
          [Math.cos(a) * (0.9 + r() * 0.5), y + 0.05, Math.sin(a) * (0.9 + r() * 0.5)],
          0.028,
          0.012,
        ),
      ]
    })
  const s: S = {
    f: (x, y, z) => {
      const u = clamp(y, 0, 1),
        k =
          0.37 +
          0.15 * Math.exp(-((u / 0.07) ** 2)) +
          0.13 * Math.exp(-(((u - 1) / 0.08) ** 2)) +
          Math.sin(u * 3.14) * 0.06
      return Math.max(Math.hypot(x, z) - k, -y - 0.03, y - 1.03) * 0.5
    },
    b: [-0.6, -0.04, -0.6, 0.6, 1.04, 0.6],
  }
  return m(
    [
      {
        s,
        skin: (_, y) => {
          const k = Math.min(y, 1 - y),
            ringed = ss(0.13, 0.06, k) + ss(0.05, 0.02, Math.abs(y - 0.5)) * 0.7
          return {
            c: [mix(0.11, 0.42, ringed), mix(0.075, 0.245, ringed), mix(0.055, 0.13, ringed)],
            kind: 'plain',
            rough: 0.34,
          }
        },
      },
      { s: uni(...hairs), skin: { c: [0.2, 0.135, 0.09], rough: 0.6 }, fine: 0.7 },
    ],
    0.035,
    620,
    0.2,
  )
}
const plate = (k: number): S => ({
  f: (x, y, z) => {
    const top = 0.115 * Math.sqrt(Math.max(0, 1 - (x / 0.235) ** 2)) + Math.max(0, -z - 0.05) * 0.16
    return Math.max(
      (Math.abs(y - 0.01) - top * k) * 0.6,
      Math.abs(x) - 0.232,
      Math.abs(z) - 0.2 + Math.abs(x) * 0.18,
    )
  },
  b: [-0.24, -0.16, -0.21, 0.24, 0.2, 0.21],
})
const segment = () =>
  m(
    [
      {
        s: bump(
          melt(0.02, plate(1), egg([0, -0.02, 0.05], [0.16, 0.09, 0.2])),
          0.01,
          (x, y, z) =>
            fbm(x * 16, y * 16, z * 16, 3) * 0.008 - ss(0.014, 0, Math.abs(Math.abs(x) - 0.09)) * 0.012,
        ),
        skin: (x, y, z) => {
          const edge = ss(-0.1, -0.19, z),
            k = ss(-0.2, 0.4, fbm(x * 9, y * 9, z * 9, 4))
          return {
            c:
              y < -0.03
                ? [0.42, 0.24, 0.1]
                : [mix(0.2, 0.34, k) + edge * 0.12, mix(0.045, 0.085, k) + edge * 0.06, 0.028 + edge * 0.02],
            kind: 'glass',
            rough: 0.12 + k * 0.14,
          }
        },
      },
    ],
    0.011,
    900,
    0.08,
  )
const head = () =>
  m(
    [
      {
        s: bump(
          melt(0.06, egg([0, 0.02, 0.03], [0.24, 0.115, 0.22]), egg([0, 0.0, 0.2], [0.16, 0.085, 0.1])),
          0.008,
          (x, y, z) => fbm(x * 16, y * 16, z * 16, 3) * 0.009,
        ),
        skin: (x, y, z) => ({
          c: [0.4 + fbm(x * 9, y * 9, z * 9) * 0.15, 0.1, 0.035],
          kind: 'glass',
          rough: 0.13,
        }),
      },
      // Poison claws
      {
        s: pair(
          pipe(
            [
              [0.19, -0.03, 0.1],
              [0.27, -0.045, 0.25],
              [0.19, -0.06, 0.42],
              [0.055, -0.07, 0.47],
            ],
            (u) => 0.062 * (1 - u * 0.86),
          ),
        ),
        skin: (_, y, z) => ({
          c: [mix(0.42, 0.04, ss(0.25, 0.42, z)), mix(0.13, 0.02, ss(0.25, 0.42, z)), 0.03],
          kind: 'glass',
          rough: 0.1,
        }),
        fine: 0.8,
      },
      {
        s: uni(
          ...times(17, (i) => {
            const at = (u: number): V3 => [
              0.1 + u * 0.34 + Math.sin(u * 2.4) * 0.07,
              0.07 + Math.sin(u * 2.9) * 0.17,
              0.24 + u * 0.85,
            ]
            return [pair(limb(at(i / 17), at((i + 0.86) / 17), 0.0155 * (1 - i / 24), 0.0185 * (1 - i / 24)))]
          }),
        ),
        skin: { c: [0.6, 0.27, 0.09], kind: 'glass', rough: 0.2 },
        fine: 0.55,
        share: 1.3,
      },
      {
        s: uni(
          ...[0, 1, 2, 3].map((i) =>
            pair(
              ball(
                [
                  0.15 + (i % 2) * 0.03,
                  0.085 + (i > 1 ? 0.025 : 0),
                  0.15 + (i % 2) * 0.03 - (i > 1 ? 0.035 : 0),
                ],
                0.0165,
              ),
            ),
          ),
        ),
        skin: { c: [0.06, 0.04, 0.03], kind: 'glass', rough: 0.03, glow: 0.05 },
        fine: 0.45,
      },
    ],
    0.0095,
    4200,
    0.08,
  )
const cricket = () => {
  const amber: Part['skin'] = (x, y, z) => {
    const band = ss(0.2, 0.8, Math.sin(z * 74) * 0.5 + 0.5) * ss(0.05, -0.02, z)
    return { c: [0.66 - band * 0.26, 0.47 - band * 0.24, 0.27 - band * 0.16], kind: 'glass', rough: 0.24 }
  }
  return m(
    [
      {
        s: bump(
          melt(
            0.03,
            pipe(
              [
                [0, 0.14, 0.14],
                [0, 0.17, 0.04],
                [0, 0.155, -0.1],
                [0, 0.11, -0.2],
              ],
              (u) => 0.062 - Math.abs(u - 0.45) * 0.045,
            ),
            egg([0, 0.145, 0.19], [0.042, 0.052, 0.045]),
          ),
          0.003,
          (_, y, z) => Math.sin(z * 74) * 0.002,
        ),
        skin: amber,
        share: 1.3,
      },
      {
        s: uni(
          pair(
            pipe(
              [
                [0.045, 0.14, -0.02],
                [0.125, 0.29, -0.09],
                [0.15, 0.31, -0.12],
              ],
              (u) => 0.024 * (1 - u * 0.68),
            ),
          ),
          pair(
            pipe(
              [
                [0.15, 0.31, -0.12],
                [0.19, 0.13, -0.24],
                [0.2, 0.005, -0.3],
                [0.21, 0.0, -0.35],
              ],
              (u) => 0.0085 * (1 - u * 0.5),
            ),
          ),
          ...[0.11, 0.03].map((z, i) =>
            pair(
              pipe(
                [
                  [0.04, 0.12, z],
                  [0.13, 0.19, z + 0.05 - i * 0.05],
                  [0.18, 0.08, z + 0.1 - i * 0.1],
                  [0.2, 0.0, z + 0.12 - i * 0.12],
                ],
                (u) => 0.0085 * (1 - u * 0.5),
              ),
            ),
          ),
        ),
        skin: amber,
        fine: 0.7,
        share: 1.3,
      },
      {
        s: uni(
          pair(
            pipe(
              [
                [0.014, 0.18, 0.22],
                [0.08, 0.32, 0.38],
                [0.18, 0.27, 0.62],
                [0.27, 0.12, 0.84],
              ],
              (u) => 0.0045 * (1 - u * 0.7),
              7,
            ),
          ),
          pair(
            pipe(
              [
                [0.018, 0.115, -0.21],
                [0.05, 0.13, -0.3],
              ],
              0.003,
            ),
          ),
        ),
        skin: { c: [0.62, 0.45, 0.28], rough: 0.4 },
        fine: 0.5,
        share: 0.9,
      },
      {
        s: pair(ball([0.03, 0.165, 0.212], 0.0115)),
        skin: { c: [0.05, 0.035, 0.03], kind: 'glass', rough: 0.05 },
        fine: 0.6,
        share: 0.4,
      },
    ],
    0.0052,
    5200,
    0.05,
  )
}
const olm = () => {
  const pink: Part['skin'] = (x, y, z) => {
    const k = fbm(x * 12, y * 12, z * 12, 4),
      vein = ss(0.04, 0.0, Math.abs(noise(x * 24, y * 24, z * 15))) * 0.16
    return {
      c: [0.83 + k * 0.1, 0.62 - vein + k * 0.1, 0.56 - vein + k * 0.1],
      kind: 'skin',
      rough: 0.14,
      glow: 0.05,
    }
  }
  return m(
    [
      {
        s: bump(
          uni(
            melt(
              0.03,
              pipe(
                [
                  [0, 0, 0.44],
                  [0.012, 0.005, 0.2],
                  [-0.01, 0, -0.1],
                  [0.01, 0, -0.36],
                  [0, 0.005, -0.62],
                ],
                (u) => 0.062 - u * 0.04,
                8,
              ),
              egg([0, 0.002, 0.5], [0.058, 0.04, 0.075]),
              egg([0, -0.006, 0.585], [0.045, 0.026, 0.055]),
            ),
            {
              f: (x, y, z) =>
                Math.max(
                  Math.abs(x) - 0.006,
                  Math.abs(y) - 0.062 * ss(-0.2, -0.4, z) * ss(-0.75, -0.6, z),
                  z + 0.2,
                  -z - 0.74,
                ),
              b: [-0.01, -0.07, -0.75, 0.01, 0.07, -0.2],
            },
          ),
          0.004,
          (_, y, z) => Math.sin(z * 90) * 0.0022 * ss(0.4, 0.3, z),
        ),
        skin: pink,
        share: 1.5,
      },
      {
        s: uni(
          ...times(3, (i) =>
            pair(
              uni(
                pipe(
                  [
                    [0.05, 0.02, 0.42 - i * 0.02],
                    [0.1, 0.05 + i * 0.012, 0.37 - i * 0.03],
                    [0.13, 0.07 + i * 0.02, 0.31 - i * 0.04],
                  ],
                  (u) => 0.0075 * (1 - u * 0.5),
                ),
                ...times(7, (k) =>
                  limb(
                    [0.08 + k * 0.008, 0.04 + k * 0.005 + i * 0.015, 0.39 - k * 0.011 - i * 0.03],
                    [0.1 + k * 0.008, 0.065 + k * 0.006 + i * 0.016, 0.38 - k * 0.012 - i * 0.03],
                    0.004,
                    0.002,
                  ),
                ),
              ),
            ),
          ),
        ),
        skin: { c: [0.85, 0.16, 0.14], kind: 'skin', rough: 0.2, glow: 0.12 },
        fine: 0.55,
        share: 1.3,
      },
      {
        s: uni(
          pair(
            pipe(
              [
                [0.045, -0.02, 0.27],
                [0.1, -0.045, 0.3],
                [0.13, -0.062, 0.34],
              ],
              0.0095,
            ),
          ),
          pair(
            pipe(
              [
                [0.03, -0.018, -0.3],
                [0.07, -0.045, -0.28],
                [0.095, -0.062, -0.24],
              ],
              0.008,
            ),
          ),
          ...[-1, 0, 1].map((i) =>
            pair(
              limb([0.13, -0.062, 0.34], [0.15 + i * 0.006, -0.066, 0.36 + i * 0.016 + 0.01], 0.0045, 0.003),
            ),
          ),
        ),
        skin: pink,
        fine: 0.65,
      },
      {
        s: pair(ball([0.034, 0.028, 0.56], 0.0048)),
        skin: { c: [0.35, 0.14, 0.13], kind: 'skin', rough: 0.3 },
        fine: 0.4,
        share: 0.3,
      },
    ],
    0.0058,
    5600,
    0.04,
  )
}
const bat = () => {
  const wing = (s: number): S => ({
    f: (x, y, z) => {
      const u = (x * s - 0.02) / 0.3,
        bones = 0.012 * Math.abs(Math.sin(u * 7)),
        back = -0.13 + Math.abs(Math.sin(u * 7.5)) * 0.045 + u * 0.05
      return Math.max(
        (Math.abs(y - 0.012 * Math.sin(u * 3.1)) - 0.0035 - bones * 0.25) * 0.7,
        x * s - 0.32,
        -x * s + 0.01,
        z - 0.075 + Math.abs(u - 0.45) * 0.1,
        back - z,
      )
    },
    b: s > 0 ? [0, -0.03, -0.15, 0.33, 0.04, 0.09] : [-0.33, -0.03, -0.15, 0, 0.04, 0.09],
  })
  return m(
    [
      {
        s: uni(wing(1), wing(-1)),
        skin: (x, _, z) => ({
          c: [0.13 + Math.abs(Math.sin(x * 23)) * 0.05, 0.075, 0.06 + z * 0.05],
          kind: 'skin',
          rough: 0.5,
        }),
      },
      {
        s: bump(
          melt(
            0.02,
            egg([0, 0.0, -0.01], [0.034, 0.033, 0.065]),
            ball([0, 0.012, 0.07], 0.027),
            ball([0, 0.003, 0.094], 0.013),
            pair(
              pipe(
                [
                  [0.014, 0.03, 0.07],
                  [0.026, 0.062, 0.066],
                ],
                (u) => 0.011 * (1 - u * 0.6),
              ),
            ),
          ),
          0.005,
          (x, y, z) => fbm(x * 90, y * 90, z * 40, 3) * 0.008,
        ),
        skin: (x, y, z) => ({
          c: [0.16 + fbm(x * 60, y * 60, z * 60) * 0.08, 0.1, 0.07],
          kind: 'fur',
          rough: 0.9,
        }),
      },
    ],
    0.0052,
    760,
    0.04,
  )
}
// The small ones that fill a crawlway
const bug = () => {
  const dark: Part['skin'] = { c: [0.07, 0.042, 0.028], kind: 'glass', rough: 0.14 }
  return m(
    [
      {
        s: bump(
          melt(
            0.008,
            egg([0, 0.042, -0.035], [0.037, 0.03, 0.052]),
            egg([0, 0.038, 0.022], [0.026, 0.021, 0.02]),
            egg([0, 0.034, 0.05], [0.018, 0.015, 0.016]),
          ),
          0.002,
          (x, _, z) => (z < 0.01 ? -ss(0.003, 0, Math.abs(x)) * 0.003 : 0),
        ),
        skin: dark,
        share: 1.3,
      },
      {
        s: uni(
          ...[0.035, 0.005, -0.03].map((z, i) =>
            pair(
              pipe(
                [
                  [0.022, 0.032, z],
                  [0.06, 0.058, z + 0.02 - i * 0.02],
                  [0.095, 0.0, z + 0.035 - i * 0.04],
                ],
                (u) => 0.0048 * (1 - u * 0.5),
                3,
              ),
            ),
          ),
          pair(
            pipe(
              [
                [0.008, 0.038, 0.062],
                [0.032, 0.06, 0.1],
                [0.06, 0.04, 0.14],
              ],
              0.0022,
              3,
            ),
          ),
        ),
        skin: dark,
        fine: 0.7,
      },
    ],
    0.0052,
    420,
    0.03,
  )
}
void box
export const models: Record<string, () => Model> = Object.fromEntries(
  Object.entries({ spider, leg, segment, head, cricket, olm, bat, bug }).map(([k, f]) => ['beast/' + k, f]),
)
