// Discoveries. They lie in the xz plane and y points out of the rock. On walls +z is up.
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
  ss,
  uni,
  type Model,
  type Part,
  type S,
  type Skin,
  type V3,
} from './kit'
import { headParts } from './caver'
import { models as hands } from './hands'

const stoneSkin =
  (c: V3, wet = 0) =>
  (x: number, y: number, z: number): Skin => {
    const k = 0.72 + fbm(x * 9, y * 9, z * 9, 5) * 0.55,
      line = Math.sin(y * 90 + fbm(x * 5, y * 5, z * 5) * 8) * 0.05
    return {
      c: [c[0] * (k + line), c[1] * (k + line), c[2] * k],
      kind: 'stone',
      rough: 0.85 - wet - ss(0.1, 0.5, fbm(x * 6 + 3, y * 6, z * 6)) * 0.3,
    }
  }
const lime: V3 = [0.47, 0.43, 0.375],
  shale: V3 = [0.29, 0.275, 0.265]
const boneSkin = (x: number, y: number, z: number, n?: V3): Skin => {
  const s = fbm(x * 16, y * 16, z * 16, 5),
    crack = ss(0.06, 0.02, Math.abs(noise(x * 24, y * 24, z * 24))) * 0.4
  const k = 1 - crack + s * 0.35
  return { c: [0.56 * k, 0.43 * k, 0.28 * k + (n ? n[1] * 0.02 : 0)], kind: 'bone', rough: 0.55 + s * 0.3 }
}
// A broken piece of rock around a fossil that sinks into the wall.
const bed = (rx: number, rz: number, top = 0.012, c = lime, seed = 0): Part => ({
  s: bump(
    melt(
      0.05,
      egg([0, -0.09, 0], [rx, 0.1 + top, rz]),
      box([0, -0.12, 0], [rx * 0.72, 0.11 + top, rz * 0.72], 0.05),
    ),
    0.03,
    (x, y, z) => {
      // Flat where the find lies, rough at the rim
      const k = 0.14 + 0.86 * ss(0.62, 1.02, Math.hypot(x / rx, z / rz))
      return (
        (fbm(x * 7 + seed, y * 7, z * 7, 5) * 0.045 +
          Math.abs(noise(x * 4 + seed, y * 12, z * 4)) * 0.02 -
          0.01) *
          k -
        (1 - k) * 0.019
      )
    },
  ),
  skin: stoneSkin(c),
})
const m = (parts: Part[], size: number, tris: number, ao?: number): Model => ({
  parts,
  size,
  tris: tris * 0.62,
  ao,
})
const around = (n: number, f: (i: number, a: number) => Part | Part[]) =>
  Array.from({ length: n }, (_, i) => f(i, (i / n) * Math.PI * 2)).flat()

const ammonite = () => {
  const turns = 3.3,
    at = (u: number): V3 => {
      const a = u * turns * Math.PI * 2,
        r = 0.013 * Math.exp(a * 0.128)
      return [Math.cos(a) * r, 0.018 + r * 0.06, Math.sin(a) * r]
    }
  const pts = Array.from({ length: 110 }, (_, i) => at(i / 109)),
    s = uni(
      ...pts
        .slice(1)
        .map((p, i) =>
          limb(
            pts[i],
            p,
            0.0042 * Math.exp((i / 109) * turns * 6.283 * 0.128),
            0.0042 * Math.exp(((i + 1) / 109) * turns * 6.283 * 0.128),
          ),
        ),
    )
  return m(
    [
      bed(0.3, 0.27, 0.012, lime, 3),
      {
        s: bump(s, 0.006, (x, _, z) => {
          const r = Math.hypot(x, z)
          return Math.max(0, Math.sin(Math.atan2(z, x) * 26 - Math.log(r + 0.004) * 9)) * r * 0.028
        }),
        share: 2,
        fine: 0.7,
        skin: (x, y, z) => {
          const r = Math.hypot(x, z),
            k = Math.sin(Math.atan2(z, x) * 26 - Math.log(r + 0.004) * 9) * 0.5 + 0.5,
            pearl = ss(0.1, 0.4, fbm(x * 14, y * 14, z * 14 + 6))
          return {
            c: [mix(0.34, 0.6, k), mix(0.235, 0.45 + pearl * 0.1, k), mix(0.15, 0.3 + pearl * 0.18, k)],
            kind: 'bone',
            rough: 0.5 - pearl * 0.28,
            metal: pearl * 0.25,
          }
        },
      },
    ],
    0.0038,
    11000,
    0.03,
  )
}
const trilobite = () => {
  const body = (x: number, z: number) => {
    const u = clamp((z + 0.1) / 0.2, 0, 1),
      w = 0.064 * Math.sqrt(Math.max(0, 1 - Math.abs(u > 0.6 ? (u - 0.6) / 0.4 : (0.6 - u) / 0.6) ** 2.3)),
      ax = Math.abs(x),
      axis = Math.max(0, 1 - (ax / 0.02) ** 2) * 0.012,
      lobe = Math.sqrt(Math.max(0, 1 - (ax / (w + 1e-4)) ** 2)) * 0.02,
      rib = u < 0.72 ? Math.max(0, Math.sin((z - ax * 0.5) * 420)) * 0.0045 * (u > 0.15 ? 1 : 0.5) : 0
    return { h: lobe + axis + rib, w }
  }
  return m(
    [
      bed(0.17, 0.19, 0.008, shale, 5),
      {
        s: uni(
          {
            f: (x, y, z) => {
              const { h, w } = body(x, z),
                e = Math.max(Math.abs(x) - w, Math.abs(z - 0.002) - 0.1)
              return Math.max((Math.abs(y - 0.004) - h) * 0.55, e * 0.8)
            },
            b: [-0.07, -0.04, -0.105, 0.07, 0.05, 0.105],
          },
          pair(ball([0.026, 0.025, 0.062], 0.0095)),
          melt(
            0.008,
            egg([0, 0.022, 0.07], [0.021, 0.015, 0.024]),
            egg([0, 0.02, 0.05], [0.017, 0.013, 0.02]),
          ),
          pair(
            pipe(
              [
                [0.056, 0.004, 0.05],
                [0.066, 0.008, 0.0],
                [0.062, 0.008, -0.06],
              ],
              (u) => 0.0055 * (1 - u * 0.8),
            ),
          ),
        ),
        fine: 0.6,
        share: 2,
        skin: (x, y, z) => ({
          c: [0.2 + y * 2.2, 0.15 + y * 1.7, 0.12 + y],
          kind: 'bone',
          rough: 0.34 + noise(x * 90, y * 90, z * 90) * 0.1,
        }),
      },
    ],
    0.0026,
    9000,
    0.02,
  )
}
const fishbed = () => {
  const spine: V3[] = [
      [-0.19, 0.016, 0.0],
      [-0.08, 0.018, 0.018],
      [0.06, 0.017, 0.014],
      [0.17, 0.015, -0.012],
      [0.235, 0.014, -0.02],
    ],
    bones: S[] = [pipe(spine, 0.0042)]
  for (let i = 0; i < 24; i++) {
    const x = -0.1 + i * 0.0135,
      z = 0.016 - (x - 0.02) ** 2 * 0.75,
      l =
        (0.083 * Math.sin(Math.min(1, (i + 7) / 25) * Math.PI * 0.94) + 0.006) *
        (1 + noise(i * 1.7, 2, 0) * 0.15)
    for (const s of [-1, 1])
      bones.push(
        pipe(
          [
            [x, 0.016, z],
            [x + l * 0.42, 0.019, z + s * l * 0.55],
            [x + l * 0.72, 0.012, z + s * l],
          ],
          (u) => 0.0021 * (1 - u * 0.5),
          3,
        ),
      )
  }
  for (let i = -7; i <= 7; i++)
    bones.push(
      limb(
        [0.235, 0.014, -0.02],
        [0.32 - Math.abs(i) * 0.0035 + (Math.abs(i) > 3 ? 0.02 : 0), 0.011, -0.022 + i * 0.0125],
        0.0028,
        0.0015,
      ),
    )
  for (let i = 0; i < 11; i++)
    bones.push(
      limb(
        [-0.03 + i * 0.012, 0.014, 0.085 - Math.abs(i - 3) * 0.003],
        [-0.005 + i * 0.016, 0.011, 0.128 - i * 0.004],
        0.0022,
        0.0012,
      ),
    )
  const head = cut(
    melt(
      0.02,
      egg([-0.155, 0.006, 0.008], [0.072, 0.022, 0.056]),
      egg([-0.205, 0.006, -0.008], [0.04, 0.017, 0.03]),
    ),
    uni(
      rod([-0.178, 0, 0.022], [-0.178, 0.1, 0.022], 0.0125),
      limb([-0.25, 0.022, -0.014], [-0.19, 0.022, -0.022], 0.0035),
    ),
    0.004,
  )
  return m(
    [
      bed(0.42, 0.22, 0.009, [0.55, 0.49, 0.38], 8),
      { s: uni(...bones), fine: 0.62, share: 2.4, skin: boneSkin },
      {
        s: bump(head, 0.003, (x, y, z) => Math.abs(noise(x * 60, y * 60, z * 60)) * 0.004),
        fine: 0.7,
        share: 2,
        skin: (x, y, z) => ({ ...boneSkin(x, y, z), c: [0.36, 0.24, 0.15] }),
      },
      {
        s: ring([-0.178, 0.013, 0.022], [0, 1, 0], 0.0115, 0.0025),
        fine: 0.6,
        skin: { c: [0.16, 0.1, 0.07], kind: 'bone', rough: 0.4 },
      },
    ],
    0.0042,
    15000,
    0.025,
  )
}
const fern = () => {
  const leaf: S[] = []
  for (const [ox, oz, a, l] of [
    [-0.06, -0.2, 0.15, 0.46],
    [0.1, -0.17, -0.5, 0.3],
  ] as const) {
    const at = (u: number): V3 => [
      ox + Math.sin(a + u * 0.35) * u * l,
      0.0125,
      oz + Math.cos(a + u * 0.35) * u * l,
    ]
    leaf.push(pipe([at(0), at(0.33), at(0.66), at(1)], (u) => 0.0035 * (1 - u * 0.7)))
    for (let i = 1; i < 19; i++)
      for (const s of [-1, 1]) {
        const u = i / 19,
          p = at(u),
          w = 0.1 * l * 2.1 * Math.sin(Math.min(1, u * 1.25 + 0.15) * Math.PI * 0.93),
          d = a + u * 0.35 + s * 1.05
        leaf.push({
          ...egg([0, 0, 0], [0.0062, 0.0035, w / 2]),
          ...move(
            egg([0, 0, 0], [0.0065, 0.0035, w / 2]),
            [p[0] + (Math.sin(d) * w) / 2, p[1] + 0.001, p[2] + (Math.cos(d) * w) / 2],
            [0, d, 0],
          ),
        })
      }
  }
  return m(
    [
      bed(0.3, 0.33, 0.011, [0.42, 0.4, 0.37], 12),
      {
        s: uni(...leaf),
        fine: 0.6,
        share: 2.2,
        skin: (x, y, z) => ({
          c: [0.1 + noise(x * 50, y, z * 50) * 0.03, 0.085, 0.07],
          kind: 'bone',
          rough: 0.42,
        }),
      },
    ],
    0.0038,
    12000,
    0.02,
  )
}
const tooth = () =>
  m(
    [
      bed(0.17, 0.15, 0.0, lime, 15),
      {
        s: bump(
          melt(
            0.02,
            pipe(
              [
                [-0.085, 0.01, 0.0],
                [-0.02, 0.05, 0.004],
                [0.045, 0.075, 0.0],
                [0.105, 0.072, -0.012],
                [0.15, 0.05, -0.02],
              ],
              (u) => mix(0.041, 0.0035, u ** 1.15),
            ),
            ball([-0.1, 0.005, 0], 0.042),
          ),
          0.0016,
          (x, y, z) =>
            x < -0.02
              ? fbm(x * 60, y * 120, z * 120) * 0.004
              : Math.sin(x * 700) > 0 && z < -0.014
                ? 0.0008
                : 0,
        ),
        skin: (x, y, z) => {
          const k = ss(-0.035, 0, x + noise(y * 40, z * 40, 0) * 0.008),
            s = fbm(x * 24, y * 90, z * 90)
          return {
            c: [mix(0.38, 0.25, k) + s * 0.1, mix(0.27, 0.13, k) + s * 0.07, mix(0.18, 0.07, k) + s * 0.04],
            kind: k > 0.5 ? 'plain' : 'bone',
            rough: mix(0.75, 0.17, k),
          }
        },
        share: 2,
      },
    ],
    0.003,
    6500,
    0.03,
  )
const tracks = () => {
  const print = (x: number, z: number, turn: number, seed: number): Part => {
    const toe = (a: number, l: number) =>
      melt(
        0.03,
        limb([0, 0.03, 0.02], [Math.sin(a) * l * 0.6, 0.022, Math.cos(a) * l * 0.6], 0.042, 0.04),
        limb(
          [Math.sin(a) * l * 0.6, 0.022, Math.cos(a) * l * 0.6],
          [Math.sin(a) * l, 0.035, Math.cos(a) * l],
          0.036,
          0.008,
        ),
      )
    const foot = melt(
      0.03,
      egg([0, 0.03, -0.03], [0.065, 0.055, 0.075]),
      toe(-0.55, 0.24),
      toe(0, 0.3),
      toe(0.55, 0.24),
    )
    const pad = bump(
      egg([0, -0.06, 0.06], [0.33, 0.085, 0.36]),
      0.03,
      (a, b, c) =>
        fbm(a * 6 + seed, b * 6, c * 6, 5) * 0.03 +
        Math.exp(-((foot.f(a, b, c) - 0.018) ** 2) * 2200) * 0.016,
    )
    return shift(
      {
        s: cut(pad, foot, 0.012),
        skin: (a, b, c) => {
          const inside = ss(0.03, 0, foot.f(a, b, c)),
            k = 0.75 + fbm(a * 12 + seed, b * 12, c * 12, 5) * 0.5
          return {
            c: [0.3 * k - inside * 0.07, 0.235 * k - inside * 0.06, 0.165 * k - inside * 0.05],
            kind: 'stone',
            rough: 0.75 - inside * 0.55,
          }
        },
      },
      [x, 0, z],
      [0, turn, 0],
    )
  }
  return m(
    [print(-0.24, -0.95, 0.12, 1), print(0.2, 0, -0.08, 4), print(-0.18, 0.95, 0.1, 9)],
    0.009,
    11000,
    0.07,
  )
}
const raptor = () => {
  // In profile, snout towards -x, half sunk into the rock
  const skull: [number, number][] = [
      [0.27, 0.0],
      [0.29, 0.075],
      [0.25, 0.14],
      [0.17, 0.165],
      [0.08, 0.15],
      [-0.05, 0.13],
      [-0.18, 0.1],
      [-0.28, 0.065],
      [-0.315, 0.03],
      [-0.3, 0.012],
      [-0.15, 0.012],
      [0, 0.0],
      [0.13, -0.012],
      [0.2, -0.03],
    ],
    jaw: [number, number][] = [
      [0.24, -0.035],
      [0.25, -0.075],
      [0.14, -0.115],
      [-0.02, -0.165],
      [-0.17, -0.225],
      [-0.235, -0.235],
      [-0.235, -0.205],
      [-0.13, -0.165],
      [0.0, -0.105],
      [0.12, -0.055],
      [0.19, -0.03],
    ]
  const flat = (p: [number, number][], h: number | ((x: number, y: number) => number), r: number) =>
    move(slab(p, h, r), [0, 0, 0], [Math.PI / 2, 0, 0])
  // x stays, y of the outline becomes z
  const up = (s: S): S => ({
    f: (x, y, z) => s.f(x, -y, z),
    b: [s.b[0], -s.b[4], s.b[2], s.b[3], -s.b[1], s.b[5]],
  })
  const hole = (x: number, z: number, a: number, b: number, t = 0) =>
    move(egg([0, 0, 0], [a, 0.12, b]), [x, 0.06, z], [0, t, 0])
  const top = cut(
    melt(
      0.02,
      up(flat(skull, 0.055, 0.02)),
      limb([0.2, 0.03, 0.14], [-0.22, 0.025, 0.085], 0.03, 0.018),
      limb([0.21, 0.045, 0.04], [0.02, 0.045, 0.03], 0.016, 0.012),
    ),
    uni(
      hole(0.105, 0.088, 0.045, 0.042),
      hole(-0.03, 0.075, 0.055, 0.028, 0.2),
      hole(0.205, 0.075, 0.022, 0.045),
      hole(-0.245, 0.055, 0.02, 0.012),
    ),
    0.01,
  )
  const teeth: S[] = []
  for (let i = 0; i < 13; i++) {
    const x = -0.29 + i * 0.026,
      l = 0.032 + 0.014 * Math.sin(i * 2.3)
    teeth.push(
      pipe(
        [
          [x, 0.032, 0.014],
          [x + 0.005, 0.036, -l * 0.55],
          [x + 0.014, 0.033, -l],
        ],
        (u) => 0.0068 * (1 - u * 0.9),
        3,
      ),
    )
    const t = i / 12,
      jx = mix(-0.22, 0.03, t),
      jz = mix(-0.205, -0.098, t)
    if (i < 11)
      teeth.push(
        pipe(
          [
            [jx, 0.03, jz],
            [jx + 0.006, 0.034, jz + l * 0.5],
            [jx + 0.015, 0.03, jz + l * 0.85],
          ],
          (u) => 0.006 * (1 - u * 0.9),
          3,
        ),
      )
  }
  const neck = Array.from({ length: 6 }, (_, i) => {
    const x = 0.31 + i * 0.062,
      z = 0.06 - i * i * 0.011
    return melt(
      0.012,
      egg([x, 0.01, z], [0.027, 0.032, 0.03]),
      limb([x, 0.01, z], [x + 0.012, 0.03, z + 0.062], 0.012, 0.007),
      limb([x, 0.01, z], [x + 0.005, 0.03, z - 0.05], 0.012, 0.007),
    )
  })
  return m(
    [
      bed(0.5, 0.36, 0.002, lime, 21),
      { s: bump(top, 0.004, (x, y, z) => fbm(x * 30, y * 30, z * 30, 4) * 0.005), skin: boneSkin, share: 2 },
      {
        s: bump(up(flat(jaw, 0.042, 0.016)), 0.004, (x, y, z) => fbm(x * 30, y * 30, z * 30 + 4, 4) * 0.005),
        skin: boneSkin,
        share: 1.6,
      },
      {
        s: uni(...teeth),
        fine: 0.55,
        skin: (x, y, z) => ({
          c: [0.28, 0.17, 0.09],
          kind: 'plain',
          rough: 0.22 + noise(x * 50, y * 50, z * 50) * 0.05,
        }),
        share: 1.6,
      },
      { s: uni(...neck), skin: boneSkin, share: 1.4 },
    ],
    0.0055,
    17000,
    0.05,
  )
}
const ribs = () => {
  const out: S[] = [],
    back: S[] = []
  for (let i = 0; i < 13; i++) {
    const x = -1.55 + i * 0.26,
      z = 0.95 - ((i - 6) / 6) ** 2 * 0.3
    back.push(
      melt(
        0.05,
        egg([x, 0.0, z], [0.105, 0.14, 0.13]),
        limb([x, 0.02, z], [x + 0.05, 0.05, z + 0.32 - Math.abs(i - 6) * 0.025], 0.05, 0.028),
      ),
    )
    if (i < 2 || i > 10) continue
    const l = 1 - Math.abs(i - 6) * 0.07
    out.push(
      pipe(
        [
          [x, 0.05, z - 0.02],
          [x + 0.03, 0.44 * l, z - 0.18],
          [x + 0.07, 0.72 * l, z - 0.72 * l],
          [x + 0.06, 0.66 * l, z - 1.3 * l],
          [x, 0.36 * l, z - 1.72 * l],
        ],
        (u) => 0.058 * (1 - u * 0.55) * (1 + noise(u * 9, i, 0) * 0.14),
        8,
      ),
    )
  }
  // One is broken off and lies at the foot
  out[4] = pipe(
    [
      [-0.03, 0.05, 0.9],
      [0.0, 0.42, 0.76],
      [0.03, 0.62, 0.42],
    ],
    (u) => 0.058 * (1 - u * 0.2),
  )
  const rough = (s: S) => bump(s, 0.012, (x, y, z) => fbm(x * 12, y * 12, z * 12, 4) * 0.016)
  return m(
    [
      { s: rough(uni(...out)), skin: boneSkin, share: 1.8 },
      { s: rough(uni(...back)), skin: boneSkin },
      {
        s: bump(
          egg([0, -0.24, 0.85], [2.0, 0.27, 0.5]),
          0.08,
          (x, y, z) => fbm(x * 2.5, y * 3, z * 2.5, 5) * 0.11,
        ),
        skin: stoneSkin(lime),
        share: 0.8,
      },
    ],
    0.021,
    17000,
    0.16,
  )
}
const eggs = () =>
  m(
    [
      {
        s: bump(
          melt(0.05, ring([0, -0.01, 0], [0, 1, 0], 0.27, 0.06), egg([0, -0.05, 0], [0.28, 0.055, 0.28])),
          0.02,
          (x, y, z) => fbm(x * 9, y * 9, z * 9, 5) * 0.03,
        ),
        skin: stoneSkin([0.37, 0.29, 0.21]),
      },
      ...around(5, (i, a) => {
        const at: V3 = [Math.cos(a) * 0.135, 0.045, Math.sin(a) * 0.135],
          whole = egg([0, 0, 0], [0.058, 0.055, 0.088]),
          lean: V3 = [0.25, -a + 0.4, 0.15]
        const s =
          i === 2
            ? cut(
                cut(whole, egg([0, 0.004, 0.01], [0.05, 0.048, 0.08])),
                bump(
                  egg([0.01, 0.06, 0.03], [0.05, 0.05, 0.062]),
                  0.02,
                  (x, y, z) => noise(x * 45, y * 45, z * 45) * 0.016,
                ),
              )
            : whole
        return shift(
          {
            s: bump(s, 0.002, (x, y, z) => noise(x * 130, y * 130, z * 130) * 0.0022),
            skin: (x, y, z) => {
              const k = 0.8 + fbm(x * 22 + i, y * 22, z * 22, 4) * 0.5,
                spot = ss(0.2, 0.4, noise(x * 75, y * 75, z * 75 + i))
              return {
                c: [0.5 * k * (1 - spot * 0.3), 0.42 * k * (1 - spot * 0.35), 0.31 * k * (1 - spot * 0.4)],
                kind: 'bone',
                rough: 0.6,
              }
            },
            share: 1.4,
          },
          at,
          lean,
        )
      }),
      // Somebody small, still inside
      {
        s: melt(
          0.008,
          pipe(
            [
              [-0.15, 0.05, 0.075],
              [-0.13, 0.066, 0.1],
              [-0.1, 0.06, 0.1],
              [-0.095, 0.05, 0.075],
            ],
            0.0085,
          ),
          egg([-0.1, 0.06, 0.064], [0.014, 0.012, 0.02]),
        ),
        skin: boneSkin,
        fine: 0.5,
      },
    ],
    0.0045,
    11000,
    0.05,
  )
const amber = () => {
  const bug = (x: number, z: number) => {
    const seg = (ax: number, az: number, bx: number, bz: number, r: number) => {
      const dx = bx - ax,
        dz = bz - az,
        t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
      return Math.hypot(x - ax - dx * t, z - az - dz * t) - r
    }
    let d = Math.min(
      seg(-0.004, 0.0, 0.021, -0.004, 0.0032),
      seg(-0.008, 0.002, -0.004, 0.001, 0.0052),
      seg(-0.014, 0.0, -0.013, 0.0, 0.003),
      seg(-0.016, 0, -0.029, -0.005, 0.0008),
    )
    for (const [a, b, c, e] of [
      [-0.012, 0.021, -0.02, 0.034],
      [-0.004, 0.024, -0.002, 0.039],
      [0.004, 0.021, 0.018, 0.032],
      [-0.012, -0.018, -0.022, -0.03],
      [-0.003, -0.022, 0.0, -0.037],
      [0.005, -0.019, 0.02, -0.03],
    ])
      d = Math.min(d, seg(-0.006, 0, a, b, 0.0009), seg(a, b, c, e, 0.0008))
    const wing = Math.min(seg(-0.004, 0.003, 0.02, 0.013, 0.0045), seg(-0.004, -0.001, 0.02, -0.014, 0.0045))
    return { d, wing }
  }
  return m(
    [
      bed(0.14, 0.13, -0.004, shale, 31),
      {
        s: bump(
          egg([0, 0.004, 0], [0.064, 0.034, 0.056]),
          0.003,
          (x, y, z) => fbm(x * 30, y * 30, z * 30, 3) * 0.004,
        ),
        fine: 0.6,
        edges: 2,
        share: 4,
        skin: (x, y, z) => {
          const { d, wing } = bug(x + 0.004, z),
            dark = ss(0.0008, -0.0004, d),
            veil = ss(0.001, -0.001, wing) * 0.35,
            k = 1 - dark * 0.95 - veil,
            edge = 1 - Math.hypot(x / 0.064, z / 0.056)
          return {
            c: [0.95 * k, (0.42 + edge * 0.17 + noise(x * 60, y, z * 60) * 0.05) * k, 0.045 * k],
            kind: 'glass',
            rough: 0.05,
            glow: 0.55 * k,
          }
        },
      },
    ],
    0.0022,
    12000,
    0.02,
  )
}
const tusk = () =>
  m(
    [
      {
        s: bump(
          pipe(
            [
              [-0.95, -0.14, -0.2],
              [-0.6, 0.07, -0.28],
              [-0.1, 0.28, -0.2],
              [0.38, 0.36, 0.05],
              [0.68, 0.33, 0.38],
              [0.74, 0.28, 0.68],
            ],
            (u) => mix(0.085, 0.014, u ** 1.3),
            10,
          ),
          0.003,
          (x, y, z) => noise(x * 5, y * 40, z * 40) * 0.003,
        ),
        skin: (x, y, z) => {
          const g = noise(x * 6, y * 60, z * 60) * 0.5 + 0.5,
            crack = ss(0.05, 0.0, Math.abs(noise(x * 4, y * 26, z * 26)))
          return {
            c: [
              mix(0.78, 0.9, g) * (1 - crack * 0.45),
              mix(0.66, 0.8, g) * (1 - crack * 0.55),
              mix(0.46, 0.6, g) * (1 - crack * 0.65),
            ],
            kind: 'bone',
            rough: 0.3 + crack * 0.3,
          }
        },
        share: 2,
      },
      {
        s: bump(
          melt(0.05, egg([-0.92, -0.06, -0.2], [0.3, 0.13, 0.26])),
          0.03,
          (x, y, z) => fbm(x * 8, y * 8, z * 8, 4) * 0.05,
        ),
        skin: (x, y, z) => ({
          c: [0.5 + noise(x * 9, y * 9, z * 9) * 0.1, 0.66, 0.74],
          kind: 'glass',
          rough: 0.1,
        }),
      },
    ],
    0.009,
    6500,
    0.09,
  )
const iceman = () => {
  const frost = (p: Part, much = 0.45): Part => {
    const old = p.skin
    return {
      ...p,
      skin: (x, y, z, n) => {
        const k = typeof old === 'function' ? old(x, y, z, n) : old,
          c =
            typeof k.c === 'number'
              ? ([((k.c >> 16) & 255) / 255, ((k.c >> 8) & 255) / 255, (k.c & 255) / 255] as V3)
              : k.c,
          f = clamp(much + fbm(x * 16, y * 16, z * 16, 4) * 0.7 + n[1] * 0.1, 0, 0.92)
        return {
          ...k,
          tint: 0,
          c: [mix(c[0] * 0.72, 0.68, f), mix(c[1] * 0.8, 0.81, f), mix(c[2] * 0.9, 0.9, f)],
          rough: mix(k.rough ?? 0.6, 0.32, f),
          metal: 0,
        }
      },
    }
  }
  // The head looks out of the wall, +z is up.
  const face = headParts()
    .slice(0, 3)
    .map((p) => frost(shift(shift(p, [0, 0, 0], [-Math.PI / 2, Math.PI, 0]), [0, 0.02, 0.42]), 0.25))
  const coat = bump(
    melt(
      0.1,
      limb([-0.2, -0.09, 0.3], [0.2, -0.09, 0.3], 0.09),
      egg([0, -0.11, 0.1], [0.23, 0.15, 0.3]),
      egg([0, -0.14, -0.3], [0.19, 0.14, 0.3]),
      limb([0.21, -0.07, 0.29], [0.3, 0.06, 0.02], 0.075, 0.062),
      limb([-0.21, -0.07, 0.29], [-0.26, 0.05, 0.1], 0.075, 0.064),
      limb([-0.26, 0.05, 0.1], [-0.16, 0.27, 0.24], 0.062, 0.05),
    ),
    0.016,
    (x, y, z) => (crumple(x * 6, y * 6, z * 11, 3) - 0.3) * 0.022,
  )
  const glove = hands['hand/open']().parts[0]
  return m(
    [
      ...face,
      frost(
        {
          s: coat,
          skin: (x, y, z) => ({
            c: Math.abs(x) < 0.01 && y > 0 ? [0.1, 0.08, 0.06] : [0.27, 0.19, 0.11],
            kind: 'fabric',
            rough: 0.85 + y * 0 + z * 0,
          }),
          fine: 1.7,
        },
        0.3,
      ),
      frost(
        {
          s: bump(
            ring([0, 0.0, 0.375], [0, 0.25, 1], 0.105, 0.045),
            0.02,
            (x, y, z) => fbm(x * 55, y * 55, z * 55, 3) * 0.03,
          ),
          skin: { c: [0.35, 0.27, 0.18], kind: 'fur', rough: 0.95 },
          fine: 1.4,
        },
        0.4,
      ),
      // The hand reaches out
      frost(
        shift(
          shift(
            { ...glove, skin: { c: [0.55, 0.42, 0.36], kind: 'skin', rough: 0.5 } },
            [0, 0, 0],
            [-1.25, 0, 0],
          ),
          [-0.145, 0.345, 0.285],
          [0, 0.2, 0],
        ),
        0.3,
      ),
      {
        s: bump(
          melt(0.1, egg([0, -0.2, 0.05], [0.5, 0.22, 0.72])),
          0.06,
          (x, y, z) => fbm(x * 5, y * 5, z * 5, 5) * 0.08,
        ),
        skin: (x, y, z) => ({
          c: [0.42 + noise(x * 6, y * 6, z * 6) * 0.1, 0.6, 0.7],
          kind: 'glass',
          rough: 0.09,
        }),
        fine: 2.2,
        share: 1.2,
      },
    ],
    0.0042,
    20000,
    0.07,
  )
}
const pearls = () => {
  const r = dice(12)
  const list = Array.from({ length: 34 }, (_, i) => {
    const a = i * 2.4,
      d = Math.sqrt(i / 34) * 0.15,
      k = 0.011 + r() * 0.012
    return ball([Math.cos(a) * d, 0.012 + k * 0.7 - d * 0.02, Math.sin(a) * d], k)
  })
  return m(
    [
      {
        s: bump(
          cut(egg([0, -0.045, 0], [0.27, 0.085, 0.25]), egg([0, 0.055, 0], [0.19, 0.06, 0.175]), 0.02),
          0.008,
          (x, y, z) => fbm(x * 14, y * 14, z * 14, 4) * 0.012,
        ),
        skin: (x, y, z) => ({
          c: [0.66 + noise(x * 12, y * 12, z * 12) * 0.1, 0.55, 0.4],
          kind: 'stone',
          rough: 0.3,
        }),
      },
      {
        s: uni(...list),
        fine: 0.6,
        share: 2,
        skin: (x, y, z) => ({
          c: [0.9, 0.86 + noise(x * 40, y * 40, z * 40) * 0.05, 0.77],
          kind: 'plain',
          rough: 0.14,
        }),
      },
    ],
    0.0032,
    11000,
    0.025,
  )
}
// ------------------------------------------------------------ small animals
const leg = (pts: V3[], r: number, thin = 0.35) => pipe(pts, (u) => r * (1 - u * (1 - thin)), 4)
const whip = () => {
  const limbs: S[] = []
  for (const s of [-1, 1]) {
    ;[
      [0.9, 0.17],
      [0.15, 0.2],
      [-0.6, 0.18],
    ].forEach(([a, l]) =>
      limbs.push(
        leg(
          [
            [s * 0.018, 0.016, 0.008 + a * 0.012],
            [s * (0.018 + Math.cos(a) * l * 0.45), 0.058, 0.01 + Math.sin(a) * l * 0.5],
            [s * (0.018 + Math.cos(a) * l * 0.95), 0.01, 0.01 + Math.sin(a) * l],
          ],
          0.0046,
          0.25,
        ),
      ),
    )
    limbs.push(
      leg(
        [
          [s * 0.016, 0.018, 0.022],
          [s * 0.1, 0.055, 0.1],
          [s * 0.23, 0.035, 0.2],
          [s * 0.34, 0.025, 0.4 - s * 0.05],
        ],
        0.003,
        0.2,
      ),
    )
    limbs.push(
      leg(
        [
          [s * 0.012, 0.016, 0.03],
          [s * 0.055, 0.024, 0.062],
          [s * 0.032, 0.022, 0.098],
          [s * 0.012, 0.02, 0.088],
        ],
        0.0075,
        0.4,
      ),
    )
    for (let i = 0; i < 5; i++)
      limbs.push(
        limb(
          [s * (0.05 - i * 0.004), 0.024, 0.066 + i * 0.007],
          [s * (0.03 - i * 0.003), 0.027, 0.064 + i * 0.008],
          0.0016,
          0.0005,
        ),
      )
  }
  const skin = (x: number, y: number, z: number): Skin => ({
    c: [0.17 + noise(x * 60, y * 60, z * 60) * 0.05, 0.095, 0.055],
    kind: 'plain',
    rough: 0.3,
  })
  return m(
    [
      { s: uni(...limbs), skin, share: 1.5, fine: 0.8 },
      {
        s: bump(
          melt(
            0.008,
            egg([0, 0.019, 0.014], [0.03, 0.01, 0.022]),
            egg([0, 0.02, -0.03], [0.021, 0.011, 0.034]),
          ),
          0.002,
          (_, __, z) => (z < -0.004 ? Math.sin(z * 620) * 0.0013 : 0),
        ),
        skin: (x, y, z) => ({
          c: z < -0.004 && Math.sin(z * 620) < -0.3 ? [0.08, 0.045, 0.03] : [0.2, 0.11, 0.06],
          kind: 'plain',
          rough: 0.26,
        }),
      },
      {
        s: pair(ball([0.006, 0.0285, 0.029], 0.0028)),
        fine: 0.4,
        skin: { c: [0.02, 0.02, 0.02], kind: 'glass', rough: 0.05 },
      },
    ],
    0.0019,
    7000,
    0.02,
  )
}
const beetle = () => {
  const limbs: S[] = []
  for (const s of [-1, 1]) {
    ;[
      [0.75, 0.05],
      [0, 0.056],
      [-0.75, 0.064],
    ].forEach(([a, l]) =>
      limbs.push(
        leg(
          [
            [s * 0.012, 0.012, 0.006 + a * 0.012],
            [s * (0.012 + Math.cos(a) * l * 0.5), 0.026, 0.006 + Math.sin(a) * l * 0.5],
            [s * (0.012 + Math.cos(a) * l), 0.0, 0.006 + Math.sin(a) * l * 1.2],
          ],
          0.0024,
          0.3,
        ),
      ),
    )
    limbs.push(
      leg(
        [
          [s * 0.004, 0.016, 0.042],
          [s * 0.025, 0.028, 0.068],
          [s * 0.045, 0.018, 0.1],
        ],
        0.0013,
        0.4,
      ),
    )
  }
  return m(
    [
      { s: uni(...limbs), fine: 0.7, skin: { c: [0.26, 0.1, 0.035], kind: 'plain', rough: 0.25 } },
      {
        s: bump(
          melt(
            0.004,
            egg([0, 0.018, -0.016], [0.019, 0.016, 0.03]),
            egg([0, 0.015, 0.018], [0.0115, 0.01, 0.014]),
            egg([0, 0.014, 0.036], [0.0075, 0.0075, 0.011]),
          ),
          0.001,
          (x, _, z) => (z < 0 ? Math.sin(x * 1100) * 0.0005 - Math.exp(-((x / 0.0009) ** 2)) * 0.0011 : 0),
        ),
        skin: (x, y) => ({ c: [0.36 + y * 2, 0.13 + y, 0.035], kind: 'plain', rough: 0.14 }),
      },
    ],
    0.0011,
    3600,
    0.012,
  )
}
const moths = () => {
  const moth = (at: V3, turn: number, k: number, hue: number): Part[] => {
    const wing = both(
      egg([0, 0, 0], [0.034, 0.008, 0.034]),
      box([0.02, 0, -0.008], [0.025, 0.02, 0.03]),
      0.004,
    )
    return [
      {
        s: pair(move(move(wing, [0, 0, 0], [0, 0.5, 0]), [0.002, 0.008, -0.008], [0, 0, -0.42])),
        fine: 0.9,
        skin: (x: number, y: number, z: number): Skin => {
          const r = Math.hypot(x, z),
            b = Math.sin(r * 420 + noise(x * 90, 0, z * 90) * 2) * 0.5 + 0.5
          return {
            c: [mix(0.34, 0.58, b) + hue * 0.12, mix(0.24, 0.43, b), mix(0.16, 0.3, b)],
            kind: 'fur',
            rough: 0.9,
          }
        },
      },
      {
        s: uni(
          egg([0, 0.01, -0.004], [0.006, 0.006, 0.019]),
          pair(
            pipe(
              [
                [0.002, 0.01, 0.013],
                [0.01, 0.012, 0.024],
                [0.022, 0.009, 0.031],
              ],
              0.0007,
            ),
          ),
        ),
        fine: 0.6,
        skin: { c: [0.3, 0.2, 0.13], kind: 'fur', rough: 0.95 },
      },
      // Dew
      {
        s: uni(
          ...Array.from({ length: 16 }, (_, i) =>
            ball(
              [
                Math.sin(i * 2.4) * 0.006 * Math.sqrt(i),
                0.0125 - Math.sqrt(i) * 0.0022,
                -0.008 + Math.cos(i * 2.4) * 0.006 * Math.sqrt(i),
              ],
              0.0013,
            ),
          ),
        ),
        fine: 0.5,
        share: 0.7,
        skin: { c: [0.9, 0.95, 1], kind: 'glass', rough: 0.02, glow: 0.12 },
      },
    ].map((p) => shift(p as Part, at, [0, turn, 0], k))
  }
  const r = dice(4)
  return m(
    Array.from({ length: 7 }, (_, i) =>
      moth(
        [Math.cos(i * 2.4) * 0.09 * Math.sqrt(i), 0, Math.sin(i * 2.4) * 0.09 * Math.sqrt(i)],
        r() * 6.28,
        0.9 + r() * 0.5,
        r(),
      ),
    ).flat(),
    0.0014,
    12000,
    0.012,
  )
}
const isopod = () => {
  const one = (at: V3, turn: number, k: number): Part[] => {
    const limbs: S[] = []
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++)
        limbs.push(
          leg(
            [
              [s * 0.006, 0.004, 0.012 - i * 0.005],
              [s * 0.016, 0.006, 0.014 - i * 0.007],
              [s * 0.022, 0, 0.013 - i * 0.008],
            ],
            0.0008,
            0.4,
          ),
        )
      limbs.push(
        leg(
          [
            [s * 0.002, 0.006, 0.02],
            [s * 0.014, 0.01, 0.034],
            [s * 0.03, 0.005, 0.05],
          ],
          0.0009,
          0.3,
        ),
      )
    }
    return [
      { s: uni(...limbs), fine: 0.7, skin: { c: [0.9, 0.84, 0.8], kind: 'glass', rough: 0.15 } },
      {
        s: bump(
          egg([0, 0.006, 0], [0.0095, 0.0065, 0.022]),
          0.0012,
          (_, __, z) => Math.abs(Math.sin(z * 560)) * 0.0011,
        ),
        skin: (x: number, _: number, z: number): Skin => ({
          c: [0.93, 0.86 - Math.exp(-((x / 0.002) ** 2)) * 0.2, 0.82 + z],
          kind: 'glass',
          rough: 0.13,
        }),
      },
    ].map((p) => shift(p as Part, at, [0, turn, 0], k))
  }
  return m(
    [
      ...one([0, 0, 0], 0.3, 1.5),
      ...one([0.07, 0, 0.04], 2.1, 1.1),
      ...one([-0.06, 0, 0.06], -1.2, 1.25),
      ...one([-0.03, 0, -0.08], 4, 0.9),
      ...one([0.08, 0, -0.06], 5, 1),
    ],
    0.0011,
    9000,
    0.01,
  )
}
const harvest = () => {
  const r = dice(9),
    limbs: S[] = [],
    bodies: S[] = []
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4,
      d = Math.sqrt(i) * 0.034,
      c: V3 = [Math.cos(a) * d, 0.026 + r() * 0.016, Math.sin(a) * d]
    bodies.push(egg(c, [0.0072, 0.006, 0.0085]))
    for (let k = 0; k < 8; k++) {
      const b = (k / 8) * 6.28 + r() * 0.5,
        l = 0.07 + r() * 0.05
      limbs.push(
        pipe(
          [
            c,
            [c[0] + Math.cos(b) * l * 0.45, c[1] + 0.028, c[2] + Math.sin(b) * l * 0.45],
            [c[0] + Math.cos(b) * l, 0.002, c[2] + Math.sin(b) * l],
          ],
          (u) => 0.0013 * (1 - u * 0.4),
          3,
        ),
      )
    }
  }
  return m(
    [
      { s: uni(...limbs), share: 1, skin: { c: [0.1, 0.07, 0.05], kind: 'plain', rough: 0.45 } },
      {
        s: uni(...bodies),
        skin: (x, y, z) => ({
          c: [0.27 + noise(x * 90, y * 90, z * 90) * 0.1, 0.17, 0.09],
          kind: 'plain',
          rough: 0.4,
        }),
        share: 2,
      },
    ],
    0.0013,
    13000,
    0.015,
  )
}
const lantern = () => {
  const path: V3[] = [
      [-0.12, 0.012, -0.05],
      [-0.06, 0.013, 0.03],
      [0.01, 0.013, 0.02],
      [0.045, 0.013, -0.04],
      [0.1, 0.013, -0.045],
      [0.14, 0.013, 0.02],
      [0.11, 0.013, 0.07],
    ],
    legs: S[] = [],
    plates: S[] = []
  const line = pipe(path, 0.0095, 9)
  for (let i = 0; i < 46; i++) {
    const u = (i / 46) * (path.length - 1),
      k = Math.floor(u),
      a = path[k],
      b = path[Math.min(path.length - 1, k + 1)],
      c: V3 = [mix(a[0], b[0], u - k), 0.011, mix(a[2], b[2], u - k)],
      l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1,
      n: [number, number] = [-(b[2] - a[2]) / l, (b[0] - a[0]) / l]
    for (const s of [-1, 1])
      legs.push(
        pipe(
          [
            [c[0] + n[0] * s * 0.006, 0.008, c[2] + n[1] * s * 0.006],
            [c[0] + n[0] * s * 0.017, 0.011, c[2] + n[1] * s * 0.017],
            [c[0] + n[0] * s * 0.022, 0.0, c[2] + n[1] * s * 0.022],
          ],
          0.0011,
          3,
        ),
      )
  }
  void plates
  return m(
    [
      {
        s: uni(...legs),
        share: 0.8,
        fine: 0.8,
        skin: { c: [0.45, 1, 0.72], kind: 'glass', rough: 0.3, glow: 1.6 },
      },
      {
        s: bump(line, 0.002, (x, y, z) => Math.abs(Math.sin((x * 0.9 + z * 0.55) * 300)) * 0.0018 + y * 0),
        skin: (x, y, z) => {
          const k = ss(0.35, 0.05, Math.abs(Math.sin((x * 0.9 + z * 0.55) * 300)))
          return {
            c: [mix(0.06, 0.4, k), mix(0.14, 1, k), mix(0.12, 0.7, k)],
            kind: 'glass',
            rough: 0.12,
            glow: k * 3.2 + y,
          }
        },
      },
    ],
    0.0015,
    9000,
    0.014,
  )
}
const snail = () => {
  const pts: V3[] = [],
    n = 54
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 3.1 * 6.283,
      r = 0.0026 * Math.exp(a * 0.1)
    pts.push([0.0 + 0.011 - (i / n) * 0.011, 0.024 + Math.sin(a) * r, -0.004 + Math.cos(a) * r])
  }
  const shell = uni(
    ...pts
      .slice(1)
      .map((p, i) =>
        limb(
          pts[i],
          p,
          0.0017 * Math.exp((i / n) * 3.1 * 6.283 * 0.1),
          0.0017 * Math.exp(((i + 1) / n) * 3.1 * 6.283 * 0.1),
        ),
      ),
  )
  return m(
    [
      {
        s: shell,
        skin: (_x: number, y: number, z: number) => ({
          c: [0.75 + Math.sin(Math.atan2(y - 0.024, z) * 20) * 0.08, 0.84, 0.82],
          kind: 'glass',
          rough: 0.05,
          glow: 0.14,
        }),
        share: 1.4,
      },
      {
        s: melt(
          0.006,
          limb([0, 0.005, -0.04], [0, 0.006, 0.02], 0.0035, 0.007),
          limb([0, 0.006, 0.02], [0, 0.012, 0.036], 0.007, 0.006),
          ...[-1, 1].flatMap((s) => [
            limb([s * 0.003, 0.015, 0.037], [s * 0.009, 0.029, 0.047], 0.0014, 0.0011),
            limb([s * 0.002, 0.01, 0.041], [s * 0.005, 0.009, 0.05], 0.0012, 0.0008),
          ]),
        ),
        skin: { c: [0.92, 0.82, 0.76], kind: 'glass', rough: 0.14 },
      },
      {
        s: egg([0.006, 0.026, -0.002], [0.0042, 0.0036, 0.0036]),
        skin: { c: [0.8, 0.08, 0.06], kind: 'glass', rough: 0.2, glow: 0.6 },
      },
    ].map((p) => shift(p as Part, [0, 0, 0], [0, 0, 0], 1.7)),
    0.0016,
    5000,
    0.015,
  )
}
void rod
void fat
export const models: Record<string, () => Model> = Object.fromEntries(
  Object.entries({
    ammonite,
    trilobite,
    fishbed,
    fern,
    tooth,
    tracks,
    raptor,
    ribs,
    eggs,
    amber,
    tusk,
    iceman,
    pearls,
    whip,
    beetle,
    moths,
    isopod,
    harvest,
    lantern,
    snail,
  }).map(([k, f]) => ['find/' + k, f]),
)
