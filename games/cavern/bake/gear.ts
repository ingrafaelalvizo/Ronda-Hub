// Everything a caver carries. Handles run along y through the origin and tools point away from you, towards -z.
import {
  ball,
  both,
  box,
  bump,
  cut,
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
  type Skin,
  type V3,
} from './kit'

const mud: V3 = [0.33, 0.235, 0.145]
const soil = (c: V3, k: number): V3 => [mix(c[0], mud[0], k), mix(c[1], mud[1], k), mix(c[2], mud[2], k)]
const dirty =
  (c: V3, rest: Partial<Skin>, much = 0.5, scale = 30) =>
  (x: number, y: number, z: number): Skin => {
    const d = ss(0.05, 0.5, fbm(x * scale + 3, y * scale, z * scale, 4)) * much
    return { ...rest, c: soil(c, d), rough: (rest.rough ?? 0.6) + d * 0.35 } as Skin
  }
const steel =
  (shade = 0.5): ((x: number, y: number, z: number) => Skin) =>
  (x, y, z) => {
    const r = ss(0.12, 0.5, fbm(x * 45, y * 45, z * 45 + 9, 4))
    return {
      c: [mix(shade, 0.36, r), mix(shade * 1.01, 0.2, r), mix(shade * 1.04, 0.12, r)],
      metal: 1 - r * 0.75,
      rough: 0.34 + r * 0.45,
      kind: 'steel',
      worn: 0.7,
    }
  }
const hickory = (x: number, y: number, z: number): Skin => {
  const g = Math.sin(x * 900 + noise(x * 60, y * 5, z * 60) * 7 + z * 240) * 0.5 + 0.5,
    d = ss(0.1, 0.55, fbm(x * 40, y * 14, z * 40, 4) + ss(0.08, -0.05, Math.abs(y)) * 0.3)
  return {
    c: soil([mix(0.52, 0.66, g), mix(0.33, 0.44, g), mix(0.17, 0.25, g)], d * 0.6),
    kind: 'wood',
    rough: 0.58,
  }
}
// Curved plates drawn in the side view: first number forwards, second up.
const sideways = (s: ReturnType<typeof slab>) => move(s, [0, 0, 0], [0, Math.PI / 2, 0])
const model = (parts: Part[], size: number, tris: number, ao?: number): Model => ({ parts, size, tris, ao })
// One strand going round and round, with a colored tracer twisted into the sheath
const coil = (loops: number, rx: number, ry: number, r: number, at: V3, wide: number, seed: number): Part => {
  const pts: V3[] = [],
    n = loops * 30
  for (let i = 0; i <= n; i++) {
    const a = (i / 30) * Math.PI * 2,
      l = i / 30,
      k = 1 + noise(l * 2.1 + seed, 0.5, 0) * 0.13
    pts.push([
      at[0] + Math.sin(a) * rx * k + noise(l * 1.3, 3, seed) * 0.014,
      at[1] + Math.cos(a) * ry * (1 + noise(l * 1.7, 9, seed) * 0.07),
      at[2] + noise(l * 2.3 + 5, 1, seed) * wide + Math.sin(a * 0.5 + seed) * wide * 0.5,
    ])
  }
  return {
    s: uni(...pts.slice(1).map((p, i) => limb(pts[i], p, r))),
    skin: (x, y, z, m) => {
      const a = Math.atan2(x - at[0], y - at[1]),
        out = m[0] * Math.sin(a) + m[1] * Math.cos(a),
        u = Math.atan2(m[2], out),
        k = Math.sin(a * 46 + u * 2) * 0.5 + 0.5,
        t = false,
        d = ss(0, 0.5, fbm(x * 30, y * 30, z * 30)) * 0.55
      return {
        c: soil(t ? [0.83, 0.2, 0.08] : [mix(0.72, 0.86, k), mix(0.69, 0.82, k), mix(0.6, 0.72, k)], d),
        kind: 'rope',
        rough: 0.9,
      }
    },
  }
}
const carabiner = (at: V3, r: V3, k = 1): Part[] => {
  const pts: V3[] = [
    [-0.016, -0.04, 0],
    [-0.024, 0, 0],
    [-0.02, 0.036, 0],
    [0, 0.05, 0],
    [0.018, 0.038, 0],
    [0.021, 0.016, 0],
  ]
  return [
    {
      s: uni(
        pipe(pts, 0.0052, 4),
        pipe(
          [
            [0.021, -0.022, 0],
            [0.014, -0.045, 0],
            [0, -0.05, 0],
            [-0.016, -0.04, 0],
          ],
          0.0052,
          4,
        ),
      ),
      skin: { c: 0xb9bec4, kind: 'steel', metal: 1, rough: 0.28, worn: 0.4 },
    } as Part,
    {
      s: rod([0.021, -0.024, 0], [0.021, 0.018, 0], 0.0046, 0.001),
      skin: { c: 0x8d9298, kind: 'steel', metal: 1, rough: 0.3 },
    } as Part,
    {
      s: bump(
        rod([0.021, -0.012, 0], [0.021, 0.01, 0], 0.0076, 0.001),
        0.0006,
        (x, _, z) => Math.sin(Math.atan2(z, x - 0.021) * 14) * 0.0005,
      ),
      skin: { c: 0xd4571c, kind: 'paint', metal: 0.6, rough: 0.35, worn: 0.8 },
    } as Part,
  ].map((p) => shift(p, at, r, k))
}
export const pieces = { coil, carabiner, steel, hickory, dirty, soil }

export const models: Record<string, () => Model> = {
  pick: () => {
    const head: [number, number][] = [
      [-0.205, 0.372],
      [-0.17, 0.4],
      [-0.115, 0.426],
      [-0.05, 0.442],
      [-0.022, 0.45],
      [0.022, 0.45],
      [0.05, 0.442],
      [0.095, 0.43],
      [0.132, 0.412],
      [0.136, 0.404],
      [0.098, 0.412],
      [0.05, 0.418],
      [0.022, 0.406],
      [-0.022, 0.406],
      [-0.055, 0.416],
      [-0.115, 0.404],
      [-0.168, 0.382],
    ]
    return model(
      [
        {
          s: bump(
            melt(
              0.02,
              move(
                spin(
                  [
                    [0.0128, -0.17],
                    [0.0165, -0.155],
                    [0.0152, -0.11],
                    [0.0138, 0],
                    [0.0142, 0.14],
                    [0.0155, 0.3],
                    [0.0158, 0.462],
                  ],
                  0.0015,
                ),
                [0, 0, 0],
              ),
            ),
            0.0007,
            (x, y, z) => noise(x * 120, y * 9, z * 120) * 0.0006,
          ),
          skin: hickory,
          share: 1.2,
        },
        {
          s: bump(
            rod([0, -0.06, 0], [0, 0.07, 0], 0.0172, 0.0015),
            0.0012,
            (x, y, z) => Math.sin(y * 420 + Math.atan2(z, x)) * 0.0009,
          ),
          skin: dirty([0.1, 0.1, 0.105], { kind: 'rubber', rough: 0.75 }, 0.5),
        },
        {
          // Forged head: a point for prying, a chisel for chopping
          s: bump(
            melt(
              0.008,
              sideways(
                slab(
                  head,
                  (x) =>
                    x < -0.03
                      ? mix(0.0135, 0.003, ss(0.03, 0.2, -x))
                      : x > 0.03
                        ? mix(0.0125, 0.021, ss(0.05, 0.13, x))
                        : 0.021,
                  0.0022,
                ),
              ),
              box([0, 0.428, 0], [0.0215, 0.027, 0.025], 0.004),
            ),
            0.0012,
            (x, y, z) => fbm(x * 70, y * 70, z * 70, 3) * 0.0012,
          ),
          skin: steel(0.42),
          share: 2,
        },
        { s: box([0, 0.463, 0], [0.003, 0.003, 0.013], 0.001), skin: steel(0.55) },
      ],
      0.0024,
      9000,
      0.03,
    )
  },
  knife: () => {
    const blade: [number, number][] = [
      [-0.017, 0.062],
      [-0.0175, 0.14],
      [-0.013, 0.178],
      [-0.004, 0.204],
      [0.006, 0.215],
      [0.009, 0.196],
      [0.0115, 0.16],
      [0.0125, 0.062],
    ]
    return model(
      [
        {
          s: sideways(
            slab(
              blade,
              (x, y) => mix(0.0004, 0.0021, ss(-0.0165, -0.004, x + ss(0.15, 0.21, y) * -0.008)),
              0.0002,
            ),
          ),
          skin: (x, y, z) => ({
            c: [0.66, 0.68, 0.7],
            kind: 'steel',
            metal: 1,
            rough: z > 0.008 - ss(0.15, 0.2, y) * 0.01 ? 0.12 : 0.27 + noise(0, y * 200, z * 90) * 0.05,
            worn: 0.3,
          }),
          fine: 0.6,
          share: 2,
        },
        {
          s: bump(
            melt(
              0.01,
              limb([0, -0.05, 0.002], [0, 0.045, -0.001], 0.0125, 0.0118),
              egg([0, -0.056, 0.004], [0.0125, 0.014, 0.018]),
            ),
            0.0016,
            (x, y, z) =>
              Math.cos(y * 275) * 0.0011 * ss(0.002, -0.01, z) + (Math.sin(y * 900) > 0.3 ? 0.0005 : 0),
          ),
          skin: dirty([0.085, 0.09, 0.095], { kind: 'rubber', rough: 0.6 }, 0.35),
        },
        { s: box([0, 0.056, -0.002], [0.008, 0.0035, 0.024], 0.003), skin: steel(0.5) },
        {
          s: pipe(
            [
              [0, -0.064, 0.008],
              [0.012, -0.085, 0.02],
              [0.016, -0.12, 0.016],
              [0.003, -0.14, 0.012],
              [-0.008, -0.115, 0.012],
              [-0.006, -0.08, 0.01],
              [0, -0.064, 0.006],
            ],
            0.0021,
          ),
          skin: { c: 0xd9661f, kind: 'rope', rough: 0.9 },
        },
      ],
      0.0013,
      6500,
      0.02,
    )
  },
  rope: () =>
    model(
      [
        coil(9, 0.085, 0.175, 0.0053, [0, -0.165, 0], 0.017, 2),
        // Wraps that keep the coil together, right under the hand
        ...[0, 1, 2, 3, 4].map((i): Part => ({
          s: pipe(
            [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k): V3 => [
              Math.sin((k / 8) * 6.283) * 0.036,
              -0.035 - i * 0.0105 + Math.sin(i * 2 + k) * 0.0015 - k * 0.0013,
              Math.cos((k / 8) * 6.283) * 0.03,
            ]),
            0.0053,
            3,
          ),
          skin: (x, y, z, n) => ({
            c: soil(
              n[1] > 9 ? [0.83, 0.2, 0.08] : [0.8, 0.77, 0.67],
              ss(0, 0.5, fbm(x * 30, y * 30, z * 30)) * 0.5,
            ),
            kind: 'rope',
            rough: 0.9,
          }),
        })),
        ...carabiner([0.055, -0.3, 0.03], [0.4, 0.9, 0.3]),
      ],
      0.0026,
      15000,
      0.03,
    ),
  flare: () =>
    model(
      [
        {
          s: bump(
            rod([0, -0.085, 0], [0, 0.095, 0], 0.0145, 0.001),
            0.0004,
            (x, y, z) => fbm(x * 90, y * 60, z * 90) * 0.0005,
          ),
          skin: (x, y, z) => {
            const band = Math.abs(y - 0.02) < 0.032,
              ink = Math.abs(Math.abs(y - 0.02) - 0.024) < 0.0028,
              d = ss(0.1, 0.55, fbm(x * 40, y * 40, z * 40)) * 0.45
            return {
              c: soil(ink ? [0.1, 0.1, 0.1] : band ? [0.86, 0.82, 0.7] : [0.66, 0.07, 0.045], d),
              kind: 'paint',
              rough: 0.5 + d * 0.3,
            }
          },
        },
        {
          s: bump(
            rod([0, 0.092, 0], [0, 0.128, 0], 0.0168, 0.002),
            0.0008,
            (x, _, z) => Math.sin(Math.atan2(z, x) * 16) * 0.0007,
          ),
          skin: dirty([0.07, 0.07, 0.075], { kind: 'rubber', rough: 0.5 }, 0.3),
        },
        {
          s: rod([0, -0.098, 0], [0, -0.083, 0], 0.0158, 0.002),
          skin: dirty([0.07, 0.07, 0.075], { kind: 'rubber', rough: 0.5 }, 0.3),
        },
        {
          s: rod([0, 0.128, 0], [0, 0.133, 0], 0.012, 0.0015),
          skin: { c: 0x54331f, rough: 0.95, kind: 'stone' },
        },
      ],
      0.0017,
      2600,
      0.02,
    ),
  glow: () =>
    model(
      [
        {
          s: limb([0, -0.05, 0], [0, 0.088, 0], 0.0076, 0.0078),
          skin: (x, y) => ({
            c: [0.42, 1, 0.28],
            kind: 'glass',
            rough: 0.16,
            glow: 2.2 + Math.cos(y * 20) * 0.5,
          }),
        },
        {
          s: melt(
            0.003,
            rod([0, 0.09, 0], [0, 0.104, 0], 0.0086, 0.002),
            ring([0, 0.112, 0], [0, 0, 1], 0.0062, 0.0021),
          ),
          skin: { c: 0xcfe8c4, kind: 'glass', rough: 0.3, glow: 0.5 },
        },
        {
          s: pipe(
            [
              [0, 0.118, 0],
              [0.01, 0.14, 0.004],
              [0.004, 0.165, 0.006],
              [-0.008, 0.14, 0.002],
              [0, 0.118, 0],
            ],
            0.0014,
          ),
          skin: { c: 0x1d1d1f, kind: 'rope', rough: 0.9 },
        },
      ],
      0.0012,
      1800,
      0.02,
    ),
  medkit: () =>
    model(
      [
        {
          s: bump(
            box([0, -0.085, 0], [0.098, 0.066, 0.036], 0.024),
            0.004,
            (x, y, z) =>
              fbm(x * 22, y * 22, z * 22, 3) * 0.004 -
              Math.exp(-((Math.abs(y + 0.085) - 0.045) ** 2) * 9000) * 0.001,
          ),
          skin: (x, y, z) => {
            const d = ss(0.05, 0.5, fbm(x * 17, y * 17, z * 17 + 4, 4) + ss(-0.09, -0.15, y) * 0.25) * 0.65
            return { c: soil([0.63, 0.075, 0.06], d), kind: 'fabric', rough: 0.72 + d * 0.2 }
          },
          share: 1.3,
        },
        // Zip with its two rows of teeth
        {
          s: bump(
            both(
              fat(box([0, -0.085, 0], [0.098, 0.066, 0.036], 0.024), 0.0016),
              box([0, -0.085, 0], [0.2, 0.2, 0.0042]),
            ),
            0.0005,
            (x, y) => Math.sin((x + y) * 1400) * 0.0004,
          ),
          skin: { c: 0x17181a, kind: 'steel', metal: 0.4, rough: 0.5 },
        },
        {
          s: both(
            fat(box([0, -0.085, 0], [0.098, 0.066, 0.036], 0.024), 0.0024),
            move(
              uni(box([0, 0, 0], [0.011, 0.034, 0.02]), box([0, 0, 0], [0.034, 0.011, 0.02])),
              [0, -0.085, -0.038],
            ),
          ),
          skin: dirty([0.9, 0.9, 0.87], { kind: 'fabric', rough: 0.6 }, 0.5),
        },
        {
          s: both(
            fat(box([0, -0.085, 0], [0.098, 0.066, 0.036], 0.024), 0.0024),
            move(
              uni(box([0, 0, 0], [0.011, 0.034, 0.02]), box([0, 0, 0], [0.034, 0.011, 0.02])),
              [0, -0.085, 0.038],
            ),
          ),
          skin: dirty([0.9, 0.9, 0.87], { kind: 'fabric', rough: 0.6 }, 0.5),
        },
        {
          s: uni(
            ...[
              [-0.052, -0.022, -0.05, -0.002],
              [-0.05, -0.002, -0.03, 0.006],
              [-0.03, 0.006, 0.03, 0.006],
              [0.03, 0.006, 0.05, -0.002],
              [0.05, -0.002, 0.052, -0.022],
            ].map(([a, b, c, d]) =>
              move(
                box([0, 0, 0], [Math.hypot(c - a, d - b) / 2 + 0.003, 0.0019, 0.0125], 0.0012),
                [(a + c) / 2, (b + d) / 2, 0],
                [0, 0, Math.atan2(d - b, c - a)],
              ),
            ),
          ),
          skin: dirty([0.09, 0.09, 0.1], { kind: 'fabric', rough: 0.8 }, 0.4),
        },
        {
          s: pipe(
            [
              [0.09, -0.052, 0.006],
              [0.101, -0.062, 0.009],
              [0.103, -0.078, 0.008],
            ],
            0.0022,
          ),
          skin: { c: 0xd9661f, kind: 'rope', rough: 0.9 },
        },
      ],
      0.0026,
      7000,
      0.03,
    ),
  battery: () =>
    model(
      [
        ...[-0.0098, 0.0098].map((x): Part => ({
          s: rod([x, -0.034, 0], [x, 0.034, 0], 0.0096, 0.0014),
          skin: (a, y, z) => {
            const label = y > -0.012 && y < 0.02 && z < 0.002,
              ink = label && Math.abs(y - 0.004) < 0.0045
            return {
              c: ink
                ? [0.93, 0.93, 0.9]
                : y > 0.026
                  ? [0.9, 0.55, 0.08]
                  : label
                    ? [0.06, 0.16, 0.36]
                    : [0.07, 0.27, 0.55],
              kind: 'paint',
              rough: 0.3,
            }
          },
        })),
        ...[-0.0098, 0.0098].map((x): Part => ({
          s: rod([x, 0.033, 0], [x, 0.0372, 0], 0.0042, 0.0008),
          skin: { c: 0xc9cdd2, kind: 'steel', metal: 1, rough: 0.25 },
        })),
        {
          s: box([0, -0.0352, 0], [0.013, 0.0008, 0.0035], 0.0004),
          skin: { c: 0xc9cdd2, kind: 'steel', metal: 1, rough: 0.25 },
        },
      ],
      0.0011,
      2200,
      0.012,
    ),
  mask: () =>
    model(
      [
        {
          s: bump(
            cut(
              melt(
                0.022,
                egg([0, -0.01, 0], [0.052, 0.056, 0.05]),
                egg([0, 0.035, -0.012], [0.024, 0.04, 0.036]),
              ),
              egg([0, -0.005, 0.03], [0.045, 0.062, 0.05]),
              0.005,
            ),
            0.0006,
            (x, y, z) => fbm(x * 80, y * 80, z * 80) * 0.0008,
          ),
          skin: dirty([0.23, 0.25, 0.27], { kind: 'rubber', rough: 0.55 }, 0.35),
          share: 1.3,
        },
        ...[-1, 1].flatMap((s): Part[] => {
          const at: V3 = [s * 0.06, -0.018, -0.028],
            r: V3 = [Math.PI / 2, s * 0.62, 0]
          return [
            {
              s: move(
                bump(
                  spin(
                    [
                      [0.034, -0.011],
                      [0.038, -0.006],
                      [0.038, 0.006],
                      [0.034, 0.011],
                    ],
                    0.001,
                  ),
                  0.0012,
                  (x, _, z) => Math.sin(Math.atan2(z, x) * 40) * 0.0008,
                ),
                at,
                r,
              ),
              skin: (x, y, z) => ({
                c: soil([0.72, 0.1, 0.33], ss(0.1, 0.5, fbm(x * 40, y * 40, z * 40)) * 0.5),
                kind: 'paint',
                rough: 0.55,
              }),
            },
            {
              s: move(
                spin([
                  [0.016, -0.016],
                  [0.018, -0.012],
                  [0.018, 0.02],
                  [0.012, 0.022],
                ]),
                at,
                r,
              ),
              skin: dirty([0.12, 0.13, 0.14], { kind: 'paint', rough: 0.4 }, 0.3),
            },
          ]
        }),
        {
          s: bump(
            rod([0, -0.03, -0.045], [0, -0.032, -0.064], 0.0165, 0.003),
            0.0006,
            (x, y) => Math.sin(Math.atan2(y + 0.03, x) * 18) * 0.0006,
          ),
          skin: dirty([0.15, 0.16, 0.18], { kind: 'paint', rough: 0.4 }, 0.3),
        },
        ...[-1, 1].map((s): Part => ({
          s: pipe(
            [
              [s * 0.046, 0.012, 0],
              [s * 0.074, 0.02, 0.05],
              [s * 0.05, 0.03, 0.11],
              [0, 0.036, 0.13],
            ],
            0.0042,
            5,
          ),
          skin: { c: 0x1e2022, kind: 'fabric', rough: 0.9 },
        })),
      ],
      0.0023,
      7500,
      0.03,
    ),
  filter: () =>
    model(
      [
        {
          s: bump(
            spin(
              [
                [0.034, -0.012],
                [0.0385, -0.007],
                [0.0385, 0.007],
                [0.034, 0.012],
              ],
              0.001,
            ),
            0.0012,
            (x, _, z) => Math.sin(Math.atan2(z, x) * 40) * 0.0008,
          ),
          skin: (x, y, z) => ({
            c: soil(
              Math.hypot(x, z) < 0.022 && y > 0 ? [0.85, 0.83, 0.78] : [0.72, 0.1, 0.33],
              ss(0.1, 0.5, fbm(x * 40, y * 40, z * 40)) * 0.3,
            ),
            kind: 'paint',
            rough: 0.55,
          }),
        },
        {
          s: cut(
            rod([0, -0.021, 0], [0, -0.01, 0], 0.0185, 0.001),
            rod([0, -0.03, 0], [0, -0.012, 0], 0.014),
          ),
          skin: { c: 0x26282b, kind: 'paint', rough: 0.4 },
        },
      ],
      0.0017,
      2200,
      0.015,
    ),
  tank: () =>
    model(
      [
        {
          s: spin(
            [
              [0.02, -0.15],
              [0.036, -0.146],
              [0.0425, -0.135],
              [0.0425, 0.07],
              [0.036, 0.09],
              [0.02, 0.102],
              [0.014, 0.112],
            ],
            0.001,
          ),
          skin: (x, y, z) => {
            const band = Math.abs(y - 0.005) < 0.03,
              ink = Math.abs(Math.abs(y - 0.005) - 0.02) < 0.0035,
              d = ss(0.1, 0.5, fbm(x * 24, y * 24, z * 24)) * 0.5
            return {
              c: soil(ink ? [0.9, 0.9, 0.88] : band ? [0.07, 0.2, 0.38] : [0.84, 0.6, 0.05], d),
              kind: 'paint',
              rough: 0.34 + d * 0.4,
              worn: 0.8,
            }
          },
          share: 1.2,
        },
        {
          s: uni(
            rod([0, 0.108, 0], [0, 0.145, 0], 0.0125, 0.002),
            rod([-0.03, 0.135, 0], [0.018, 0.135, 0], 0.0085, 0.0015),
          ),
          skin: steel(0.68),
        },
        {
          s: bump(
            rod([-0.046, 0.135, 0], [-0.03, 0.135, 0], 0.016, 0.003),
            0.0016,
            (_, y, z) => Math.sin(Math.atan2(z, y - 0.135) * 8) * 0.0014,
          ),
          skin: dirty([0.06, 0.06, 0.07], { kind: 'rubber', rough: 0.55 }, 0.3),
        },
        {
          s: melt(
            0.01,
            rod([0, 0.155, -0.006], [0, 0.155, -0.03], 0.023, 0.004),
            rod([0, 0.148, 0.004], [0, 0.148, 0.03], 0.0105, 0.003),
            box([0, 0.148, 0.034], [0.015, 0.006, 0.008], 0.003),
          ),
          skin: dirty([0.09, 0.1, 0.11], { kind: 'rubber', rough: 0.45 }, 0.2),
        },
      ],
      0.0024,
      5200,
      0.03,
    ),
  ration: () =>
    model(
      [
        {
          s: bump(
            box([0, 0.05, 0], [0.034, 0.045, 0.0055], 0.0012),
            0.0014,
            (x, y) => -Math.max(0, Math.cos(x * 185) ** 24 + Math.cos(y * 140) ** 24) * 0.0016,
          ),
          skin: (x, y, z) => ({
            c: [0.19 + noise(x * 90, y * 90, z * 90) * 0.02, 0.085, 0.04],
            kind: 'plain',
            rough: 0.38,
          }),
        },
        {
          s: bump(
            box([0, -0.02, 0], [0.037, 0.055, 0.0085], 0.003),
            0.0026,
            (x, y, z) =>
              fbm(x * 60, y * 60, z * 60, 3) * 0.0022 +
              ss(0.02, 0.036, y) * noise(x * 220, y * 90, 4) * 0.003,
          ),
          skin: (x, y, z) => {
            const foil = y > 0.018 + noise(x * 130, 2, 0) * 0.006,
              word = !foil && (Math.abs(y + 0.02) < 0.013 || Math.abs(Math.abs(y + 0.02) - 0.019) < 0.0017)
            return foil
              ? { c: [0.82, 0.82, 0.84], kind: 'steel', metal: 1, rough: 0.28 }
              : {
                  c: word ? [0.92, 0.78, 0.42] : [0.36, 0.045, 0.05],
                  kind: 'paint',
                  rough: 0.35 + Math.abs(z),
                }
          },
        },
      ],
      0.0013,
      3600,
      0.015,
    ),
  dynamite: () =>
    model(
      [
        ...(
          [
            [-0.0165, 0.0095],
            [0.0165, 0.0095],
            [0, -0.019],
          ] as const
        ).map(([x, z], i): Part => ({
          s: bump(
            rod([x, -0.1, z], [x, 0.1 + i * 0.003, z], 0.0158, 0.0035),
            0.0012,
            (a, y, c) =>
              fbm(a * 60 + i * 9, y * 45, c * 60, 3) * 0.0011 +
              ss(0.085, 0.1, Math.abs(y)) * Math.sin(Math.atan2(c - z, a - x) * 11) * 0.0011,
          ),
          skin: (a, y, c) => {
            const d = ss(0.08, 0.5, fbm(a * 40 + i, y * 30, c * 40)) * 0.5,
              ink = Math.abs(y - 0.001) < 0.003 || Math.abs(y - 0.012) < 0.0015
            return { c: soil(ink ? [0.16, 0.08, 0.06] : [0.55, 0.17, 0.1], d), kind: 'fabric', rough: 0.85 }
          },
        })),
        ...[-0.05, 0.052].map((y): Part => ({
          s: bump(
            box([0, y, -0.0005], [0.0345, 0.0105, 0.0325], 0.0155),
            0.0006,
            (x, b, z) => noise(x * 90, b * 300, z * 90) * 0.0007,
          ),
          skin: { c: 0x141414, kind: 'rubber', rough: 0.35 },
        })),
        {
          s: pipe(
            [
              [0, 0.1, 0.002],
              [0.004, 0.125, 0.004],
              [0.016, 0.146, 0],
              [0.02, 0.172, -0.006],
              [0.012, 0.195, -0.004],
            ],
            0.0024,
          ),
          skin: (x, y, z) => ({
            c: y > 0.188 ? [0.08, 0.07, 0.06] : [0.62 + Math.sin((y + x) * 1500) * 0.14, 0.56, 0.42],
            kind: 'rope',
            rough: 0.95,
            glow: y > 0.193 ? 5 : 0,
          }),
        },
      ],
      0.0019,
      6000,
      0.02,
    ),
  camera: () =>
    model(
      [
        {
          s: bump(
            melt(
              0.006,
              box([0, 0, 0], [0.056, 0.034, 0.0125], 0.0055),
              box([0.042, 0, -0.006], [0.0125, 0.03, 0.0125], 0.006),
            ),
            0.0003,
            (x, y, z) => noise(x * 400, y * 400, z * 400) * 0.0003,
          ),
          skin: (x, y, z) => ({
            c: soil(
              Math.abs(x) > 0.032 ? [0.09, 0.095, 0.1] : [0.86, 0.42, 0.05],
              ss(0.1, 0.5, fbm(x * 40, y * 40, z * 40)) * 0.4,
            ),
            kind: Math.abs(x) > 0.028 ? 'rubber' : 'paint',
            rough: 0.5,
            worn: 0.5,
          }),
          share: 1.2,
        },
        {
          s: cut(
            uni(
              rod([0.002, -0.002, -0.011], [0.002, -0.002, -0.021], 0.0235, 0.002),
              rod([0.002, -0.002, -0.02], [0.002, -0.002, -0.027], 0.0195, 0.0015),
            ),
            rod([0.002, -0.002, -0.022], [0.002, -0.002, -0.04], 0.0135),
            0.001,
          ),
          skin: { c: 0x1c1d20, kind: 'paint', metal: 0.3, rough: 0.35, worn: 0.5 },
        },
        {
          s: egg([0.002, -0.002, -0.0215], [0.0132, 0.0132, 0.004]),
          skin: { c: 0x0c1220, kind: 'glass', rough: 0.03 },
        },
        {
          s: box([0.028, 0.0235, -0.0125], [0.0095, 0.005, 0.0015], 0.001),
          skin: { c: 0xf2f0e6, kind: 'glass', rough: 0.12, glow: 0.15 },
        },
        {
          s: box([-0.006, -0.002, 0.0128], [0.033, 0.0225, 0.0006], 0.0004),
          skin: (x, y) => ({
            c: [0.13 + Math.max(0, 0.1 - Math.hypot(x, y) * 3), 0.17, 0.15],
            kind: 'glass',
            rough: 0.06,
            glow: 0.45,
          }),
        },
        {
          s: rod([0.036, 0.033, 0], [0.036, 0.037, 0], 0.0068, 0.001),
          skin: { c: 0xb9bdc2, kind: 'steel', metal: 1, rough: 0.3 },
        },
        {
          s: pipe(
            [
              [-0.055, 0.015, 0],
              [-0.07, -0.01, 0.008],
              [-0.072, -0.07, 0.012],
              [-0.06, -0.085, 0.01],
              [-0.055, -0.05, 0.006],
              [-0.056, 0.01, 0.002],
            ],
            0.0022,
          ),
          skin: { c: 0x1d1d1f, kind: 'rope', rough: 0.9 },
        },
      ],
      0.0016,
      6500,
      0.015,
    ),
  brush: () =>
    model(
      [
        {
          s: sideways(
            slab(
              [
                [-0.008, -0.11],
                [0.008, -0.11],
                [0.011, -0.095],
                [0.009, -0.05],
                [0.008, 0],
                [0.013, 0.035],
                [0.02, 0.055],
                [-0.02, 0.055],
                [-0.013, 0.035],
                [-0.008, 0],
                [-0.009, -0.05],
                [-0.011, -0.095],
              ],
              0.0055,
              0.003,
            ),
          ),
          skin: hickory,
        },
        {
          s: bump(
            box([0, 0.066, 0], [0.0075, 0.014, 0.023], 0.002),
            0.0005,
            (_, y) => Math.sin(y * 900) * 0.0004,
          ),
          skin: steel(0.66),
        },
        {
          s: bump(
            sideways(
              slab(
                [
                  [-0.0215, 0.076],
                  [0.0215, 0.076],
                  [0.025, 0.118],
                  [0.019, 0.126],
                  [-0.019, 0.126],
                  [-0.025, 0.118],
                ],
                0.0062,
                0.002,
              ),
            ),
            0.0016,
            (x, _, z) => noise(x * 900, 0, z * 900) * 0.0016,
          ),
          skin: (x, y, z) => ({
            c: [0.3 + noise(x * 900, 0, z * 900) * 0.1, 0.21, 0.13],
            kind: 'fur',
            rough: 0.9,
          }),
        },
      ],
      0.0014,
      3600,
      0.015,
    ),
  rag: () => model([{ s: ball([0, 0, 0], 0.001), skin: { c: 0 } }], 0.0005, 40),
}
void pair
