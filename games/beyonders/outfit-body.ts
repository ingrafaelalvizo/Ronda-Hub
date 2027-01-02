// Torsos, arms, legs, belts and chest markings. Torso parts use model space: the waist is near y 1.05, the collar near 1.5.
import * as T from 'three'
import { on } from '../galaxykeepers/sculpt'
import type { Look } from './look'
import { bell, emblem, grow, ink, lump, mat, type Finish, type Kit, type P3, type Ring } from './rig'

const ss = T.MathUtils.smoothstep
export const trunk: Ring[] = [
  { y: 0.85, w: 0.118, d: 0.088 },
  { y: 0.92, w: 0.152, d: 0.107 },
  { y: 0.99, w: 0.15, d: 0.104 },
  { y: 1.07, w: 0.134, d: 0.097 },
  { y: 1.17, w: 0.149, d: 0.107, n: 2.1 },
  { y: 1.28, w: 0.172, d: 0.121, n: 2.3 },
  { y: 1.37, w: 0.188, d: 0.118, n: 2.4 },
  { y: 1.44, w: 0.178, d: 0.1, n: 2.2 },
  { y: 1.482, w: 0.112, d: 0.08 },
  { y: 1.515, w: 0.066, d: 0.066 },
]
export const surface = (off: number) => grow(trunk, off)
// How far each torso stands off the body, for belts, marks and straps.
export const bulk: Record<Look['torso'], number> = {
  tunic: 0.02,
  robe: 0.03,
  jacket: 0.024,
  trooper: 0.03,
  clan: 0.03,
  tyrant: 0.026,
  cyborg: 0.02,
  plated: 0.036,
  vest: 0.02,
  flight: 0.018,
  wraps: 0.012,
  royal: 0.026,
}

// Polygons in a unit square, drawn on chests, shoulders and helmets. All shapes are our own.
const star = (n: number, r: number, R: number): [number, number][] =>
  Array.from({ length: n * 2 }, (_, i) => [
    Math.sin((i * Math.PI) / n) * (i % 2 ? r : R),
    Math.cos((i * Math.PI) / n) * (i % 2 ? r : R),
  ])
const both = (p: [number, number][]): [number, number][][] => [
  p,
  p.map(([x, y]) => [-x, y] as [number, number]).reverse(),
]
export const badges: Record<Look['mark'], [number, number][][]> = {
  none: [],
  stripe: [],
  split: [],
  chevron: [0, 1, 2].flatMap((i) =>
    both([
      [0, 0.8 - i * 0.62],
      [0.9, 0.1 - i * 0.62],
      [0.9, -0.26 - i * 0.62],
      [0, 0.44 - i * 0.62],
    ]),
  ),
  skull: [
    [
      [-0.75, 0.95],
      [-0.95, 0.35],
      [-0.8, -0.1],
      [-0.45, -0.2],
      [-0.4, -0.45],
      [0.4, -0.45],
      [0.45, -0.2],
      [0.8, -0.1],
      [0.95, 0.35],
      [0.75, 0.95],
      [0, 1.15],
    ],
    [
      [-0.34, -0.55],
      [-0.24, -1.1],
      [-0.08, -0.55],
    ],
    [
      [0.34, -0.55],
      [0.24, -1.1],
      [0.08, -0.55],
    ],
  ],
  sun: [star(8, 0.55, 1.05)],
  wing: both([
    [0.1, 0.1],
    [0.6, 0.7],
    [1.5, 1],
    [1.2, 0.5],
    [1.05, 0.2],
    [0.85, -0.05],
    [0.6, -0.25],
    [0.15, -0.7],
  ]),
  eye: [
    [
      [-1.2, 0],
      [-0.5, 0.55],
      [0, 0.66],
      [0.5, 0.55],
      [1.2, 0],
      [0.5, 0.3],
      [0, 0.4],
      [-0.5, 0.3],
    ],
    [
      [-1.2, -0.06],
      [-0.5, 0.2],
      [-0.3, -0.2],
      [0, -0.35],
      [0.3, -0.2],
      [0.5, 0.2],
      [1.2, -0.06],
      [0.5, -0.6],
      [0, -0.72],
      [-0.5, -0.6],
    ],
    star(4, 0.14, 0.26),
  ],
  claw: [-0.62, 0, 0.62].map(
    (x) =>
      [
        [x - 0.05, 1],
        [x + 0.24, 0.3],
        [x + 0.1, -1.05],
        [x - 0.18, 0.25],
      ] as [number, number][],
  ),
}

const cloth = mat.cloth,
  leather = mat.leather,
  plate = mat.plate,
  steel = mat.steel
const weave = (a: number, y: number) => 0.96 + Math.sin(a * 7 + y * 31) * 0.035
// Open garment panel between two angles that follows the trunk.
const panel = (
  k: Kit,
  off: number,
  from: number,
  to: number,
  open: [number, number],
  color: number | ((a: number, y: number) => number),
  f: Finish,
  o: { seg?: number; thick?: number; bump?: (a: number, y: number) => number } = {},
) => {
  const base = surface(off),
    r: Ring[] = [base.find((q) => q.y >= from)!],
    at = (y: number): Ring => {
      const i = Math.max(
          1,
          base.findIndex((q) => q.y >= y),
        ),
        a = base[i - 1],
        b = base[i],
        t = (y - a.y) / (b.y - a.y),
        mix = (p: number, q: number) => p + (q - p) * t
      return { y, w: mix(a.w, b.w), d: mix(a.d, b.d), n: mix(a.n ?? 2, b.n ?? 2) }
    }
  r.length = 0
  r.push(at(from), ...base.filter((q) => q.y > from + 0.012 && q.y < to - 0.012), at(to))
  k.loft(r, { color, ...f, open, seg: o.seg ?? 20, thick: o.thick ?? 0.012, bump: o.bump, tight: true })
}
// Hanging cloth around the legs. `to` is the hem height.
export function skirt(
  k: Kit,
  to: number,
  flare: number,
  open: [number, number] | undefined,
  color: (a: number, y: number) => number,
  o: Finish & { bulk?: number; thick?: number; rag?: number } = {},
) {
  const b = o.bulk ?? 0.02,
    span = 1.02 - to
  k.to('hips', 'skirt').loft(
    [
      { y: to, w: 0.17 + flare + b * 0.6, d: 0.145 + flare + b * 0.6, z: 0.012 },
      { y: to + span * 0.25, w: 0.168 + flare * 0.72 + b * 0.7, d: 0.14 + flare * 0.7 + b * 0.7, z: 0.01 },
      { y: to + span * 0.5, w: 0.166 + flare * 0.42 + b * 0.8, d: 0.132 + flare * 0.4 + b * 0.8, z: 0.006 },
      { y: to + span * 0.78, w: 0.16 + flare * 0.14 + b, d: 0.118 + flare * 0.1 + b },
      { y: 1.02, w: 0.143 + b, d: 0.1 + b },
    ],
    {
      color,
      ...cloth,
      ...o,
      open,
      hang: !!open,
      seg: 30,
      thick: o.thick ?? 0.011,
      sub: 2,
      bump: (a, y) =>
        (Math.sin(a * 9) * 0.011 + Math.sin(a * 4 + 1) * 0.007) *
        ss(1 - y, 0.0, 0.6) *
        (1 - 0.9 * Math.min(1, lump(a, 0, 0.5) + lump(a, Math.PI, 0.5))),
    },
  )
}
const neckline = (k: Kit, color: number, f: Finish = cloth, tall = 0.02) =>
  k.loft(
    [
      { y: 1.47, w: 0.1, d: 0.088, z: 0.004 },
      { y: 1.5 + tall * 0.4, w: 0.078, d: 0.078, z: 0.005 },
      { y: 1.515 + tall, w: 0.071, d: 0.074, z: 0.006 },
    ],
    { color, ...f, seg: 22, round: [0, 0.1] },
  )
function torso(k: Kit, l: Look) {
  const t = l.torso,
    off = bulk[t],
    lower = l.legs === 'robe',
    lowered = ['vest', 'jacket', 'flight', 'royal'].includes(t)
  k.to('hips', 'torso')
  const base = (
    color: (a: number, y: number) => number,
    f: Finish = cloth,
    extra = 0.004,
    bump?: (a: number, y: number) => number,
  ) =>
    k.loft(surface(extra), {
      color: lowered ? (a, y) => (y < 0.985 ? ink.secondary(0.9) : color(a, y)) : color,
      ...f,
      seg: 28,
      bump,
    })
  if (t === 'tunic' || t === 'robe') {
    const fat = t === 'robe' ? 0.012 : 0.004
    base(() => ink.secondary(0.95), cloth, 0.002)
    // Crossed layers: right over left.
    panel(k, fat + 0.004, 0.97, 1.475, [-0.5, 3.6], (a, y) => ink.primary(0.82 * weave(a, y)), cloth, {
      seg: 26,
    })
    panel(k, fat + 0.012, 0.97, 1.478, [-3.6, 0.36], (a, y) => ink.primary(weave(a, y)), cloth, {
      seg: 30,
      bump: (a, y) => Math.sin(a * 5 + y * 22) * 0.003,
    })
    for (const q of [-1, 1]) {
      const edge: [number, number][] = [
        [q * 1.5, 1.476],
        [q * 0.85, 1.452],
        [q * 0.46, 1.38],
        [q * 0.18, 1.27],
        [-q * 0.12, 1.12],
        [-q * 0.3, 1.0],
      ]
      k.strap(
        surface(fat + (q > 0 ? 0.014 : 0.007)),
        edge,
        0.046,
        q > 0 ? ink.primary(0.9) : ink.primary(0.78),
        { ...cloth, thick: 0.014 },
      )
    }
    // Folded collar around the neck that runs into the crossed edges.
    k.sweep(
      [
        [-0.045, 1.4, -0.13],
        [-0.088, 1.462, -0.082],
        [-0.095, 1.5, 0.0],
        [-0.06, 1.522, 0.07],
        [0, 1.528, 0.09],
        [0.06, 1.522, 0.07],
        [0.095, 1.5, 0.0],
        [0.088, 1.462, -0.082],
        [0.045, 1.4, -0.13],
      ],
      [0.02, 0.026, 0.028, 0.028, 0.026, 0.02],
      ink.primary(0.86),
      { ...cloth, flat: 0.5, seg: 8, sub: 2 },
    )
    if (t === 'robe') {
      // Broad stole from the shoulders to the hem.
      for (const q of [-1, 1])
        k.strap(
          surface(0.022),
          [
            [q * 1.45, 1.47],
            [q * 0.95, 1.43],
            [q * 0.62, 1.32],
            [q * 0.5, 1.16],
            [q * 0.46, 1.0],
          ],
          0.085,
          ink.secondary(1.05),
          { ...cloth, thick: 0.012 },
        )
    }
    if (!lower)
      skirt(k, t === 'robe' ? 0.5 : 0.7, 0.035, [0.34, 5.943], (a, y) => ink.primary(0.94 * weave(a, y)), {
        bulk: off,
      })
    k.to('hips', 'skirt')
    if (t === 'tunic' || lower) {
      const long = lower ? 0.22 : 0.66
      for (const back of [0, Math.PI])
        k.loft(
          [
            { y: long, w: 0.2 + (lower ? 0.045 : 0), d: 0.19 + (lower ? 0.06 : 0), z: 0.01 },
            ...(lower ? [{ y: 0.55, w: 0.215, d: 0.205, z: 0.008 }] : []),
            { y: 0.8, w: 0.188, d: 0.162, z: 0.004 },
            { y: 1.0, w: 0.168, d: 0.13 },
          ],
          {
            color: (a, y) => ink.secondary(1.05 * weave(a, y)),
            ...cloth,
            open: [back - 0.36, back + 0.36],
            seg: 8,
            thick: 0.01,
            tight: lower,
          },
        )
    }
  } else if (t === 'jacket') {
    base((a) => ink.primary(Math.abs(Math.sin(a)) < 0.06 ? 0.7 : 0.94), cloth)
    neckline(k, ink.primary(0.85))
    panel(k, 0.02, 0.9, 1.475, [0.42, 5.863], (a, y) => ink.secondary(weave(a, y)), leather, {
      seg: 36,
      thick: 0.014,
      bump: (a, y) => Math.sin(a * 9) * 0.002 * bell(y, 0.95, 0.1),
    })
    for (const q of [-1, 1]) {
      k.strap(
        surface(0.028),
        [
          [q * 0.48, 0.975],
          [q * 0.48, 1.25],
          [q * 0.56, 1.4],
          [q * 1.1, 1.475],
          [q * 2.9, 1.49],
        ],
        0.045,
        ink.secondary(0.72),
        { ...leather, thick: 0.018 },
      )
      k.strap(
        surface(0.026),
        [
          [q * 1.4, 1.3],
          [q * 0.62, 1.3],
        ],
        0.02,
        ink.accent(),
        { ...leather },
      )
      const p = on(surface(0.03), q * 0.9, 1.06)
      k.box(ink.secondary(0.8), p[0], p[1], p[2], 0.085, 0.08, 0.02, { ...leather, rot: [0, -q * 0.9, 0] })
    }
    k.loft(
      [
        { y: 1.455, w: 0.12, d: 0.098, z: 0.01 },
        { y: 1.5, w: 0.108, d: 0.1, z: 0.016 },
        { y: 1.535, w: 0.112, d: 0.106, z: 0.022 },
      ],
      { color: ink.trim(1.1), ...leather, open: [0.72, 5.563], seg: 24, thick: 0.014 },
    )
  } else if (t === 'trooper') {
    base(
      (a, y) =>
        Math.abs(Math.sin(y * 130)) < 0.25 ? ink.secondary(0.7) : ink.secondary(1 + Math.sin(a * 30) * 0.05),
      mat.rubber,
    )
    const gloss = { rough: 0.3, metal: 0.04 }
    // Chest shell with a raised keel, then three belly plates and a back shell.
    panel(
      k,
      0.022,
      1.19,
      1.462,
      [-1.38, 1.38],
      (a, y) => ink.primary(y > 1.45 ? 0.85 : 1 - Math.abs(Math.sin(a * 2)) * 0.02),
      gloss,
      {
        seg: 32,
        thick: 0.02,
        bump: (a, y) =>
          (lump(a, 0.55, 0.42) + lump(a, -0.55, 0.42)) * bell(y, 1.34, 0.07) * 0.016 -
          lump(a, 0, 0.05) * 0.007,
      },
    )
    for (let i = 0; i < 3; i++)
      panel(
        k,
        0.014 + i * 0.002,
        1.0 + i * 0.062,
        1.05 + i * 0.062,
        [-0.95 + i * 0.05, 0.95 - i * 0.05],
        i === 1 ? ink.primary(0.97) : ink.primary(0.92),
        gloss,
        { seg: 16, thick: 0.014 },
      )
    panel(
      k,
      0.022,
      1.13,
      1.462,
      [1.76, 4.523],
      (a) => ink.primary(Math.abs(a - Math.PI) < 0.3 ? 0.82 : 0.97),
      gloss,
      { seg: 24, thick: 0.02, bump: (a, y) => lump(a, Math.PI, 0.3) * bell(y, 1.34, 0.07) * 0.016 },
    )
    for (const q of [-1, 1]) {
      k.strap(
        surface(0.036),
        [
          [q * 0.62, 1.45],
          [q * 1.1, 1.475],
          [q * 2.4, 1.46],
        ],
        0.05,
        ink.trim(),
        { ...leather, thick: 0.014 },
      )
      const p = on(surface(0.03), q * 1.56, 1.2)
      k.box(ink.trim(), ...p, 0.014, 0.12, 0.06, leather)
    }
    k.box(ink.trim(), 0, 1.248, -0.157, 0.09, 0.018, 0.012, mat.rubber)
      .box(ink.accent(), 0.062, 1.285, -0.158, 0.03, 0.014, 0.01, plate)
      .ball(ink.visor(1.3), -0.07, 1.248, -0.157, 0.012, 0.012, 0.01, { glow: 1.5 })
    neckline(k, 0x24272c, mat.rubber, 0.012)
  } else if (t === 'clan') {
    base(
      (a, y) =>
        ink.secondary(
          0.95 *
            (Math.abs(Math.sin(a * 9 + y * 40)) < 0.14 || Math.abs(Math.sin(a * 9 - y * 40)) < 0.14
              ? 0.72
              : 1),
        ),
      cloth,
      0.008,
    )
    const metal = { rough: 0.32, metal: 0.5 }
    for (const q of [-1, 1]) {
      const a = Math.min(q * 0.08, q * 1.2),
        b = Math.max(q * 0.08, q * 1.2)
      panel(k, 0.022, 1.3, 1.44, [a, b], ink.primary(), metal, {
        seg: 12,
        thick: 0.018,
        bump: (x, y) => lump(x, q * 0.6, 0.4) * bell(y, 1.37, 0.06) * 0.012,
      })
      panel(
        k,
        0.019,
        1.175,
        1.285,
        [Math.min(q * 0.16, q * 1.05), Math.max(q * 0.16, q * 1.05)],
        ink.primary(0.93),
        metal,
        { seg: 10, thick: 0.016 },
      )
      panel(
        k,
        0.02,
        1.2,
        1.42,
        [Math.PI + Math.min(q * 0.12, q * 1.2), Math.PI + Math.max(q * 0.12, q * 1.2)],
        ink.primary(0.9),
        metal,
        { seg: 10, thick: 0.016 },
      )
      panel(
        k,
        0.012,
        1.02,
        1.16,
        [Math.min(q * 0.7, q * 1.5), Math.max(q * 0.7, q * 1.5)],
        ink.accent(0.9),
        metal,
        { seg: 8 },
      )
    }
    panel(k, 0.014, 1.0, 1.155, [-0.52, 0.52], ink.primary(0.88), metal, { seg: 12, thick: 0.014 })
    // Lozenge at the heart.
    k.box(ink.accent(), 0, 1.288, -0.158, 0.052, 0.052, 0.014, { ...metal, rot: [0, 0, Math.PI / 4] }).box(
      ink.metal(1.2),
      0,
      1.288,
      -0.166,
      0.022,
      0.022,
      0.01,
      { ...steel, rot: [0, 0, Math.PI / 4] },
    )
    k.sweep(
      Array.from({ length: 9 }, (_, i): P3 => {
        const a = (i / 8) * 6.283
        return [Math.sin(a) * 0.095, 1.478 - Math.cos(a) * 0.012, -Math.cos(a) * 0.088 + 0.004]
      }),
      [0.022, 0.024, 0.022],
      ink.accent(0.8),
      { ...cloth, seg: 9 },
    )
  } else if (t === 'tyrant') {
    base(
      (a, y) =>
        ink.secondary(1.05 - (Math.abs(Math.sin(y * 105)) < 0.16 ? 0.35 : 0) + Math.sin(a * 2) * 0.04),
      { rough: 0.45 },
      0.01,
      (_a, y) => Math.abs(Math.sin(y * 105)) * 0.004,
    )
    const black = { rough: 0.2, metal: 0.3 }
    k.loft(
      [
        { y: 1.36, w: 0.222, d: 0.156, n: 2.5 },
        { y: 1.42, w: 0.215, d: 0.142, n: 2.4 },
        { y: 1.475, w: 0.145, d: 0.11, n: 2.2 },
        { y: 1.5, w: 0.095, d: 0.09 },
      ],
      {
        color: (a) => ink.primary(Math.abs(Math.sin(a * 4)) < 0.1 ? 0.6 : 1.1),
        ...black,
        seg: 34,
        open: [0, 6.2831],
        thick: 0.014,
      },
    )
    k.sweep(
      Array.from({ length: 13 }, (_, i): P3 => {
        const a = -2 + (i / 12) * 4
        return [Math.sin(a) * 0.208, 1.385, -Math.cos(a) * 0.15]
      }),
      [0.005, 0.005],
      ink.metal(0.9),
      { ...steel, seg: 6, sub: 2 },
    )
    // Life-support box.
    k.box(ink.trim(0.9), 0, 1.255, -0.142, 0.17, 0.098, 0.036, { ...black, bevel: 0.012 })
    for (let i = 0; i < 3; i++)
      k.box([0xff2a1c, 0x2f8dff, 0x3cff7a][i], -0.052 + i * 0.052, 1.276, -0.163, 0.024, 0.012, 0.006, {
        glow: 2,
      })
    for (let i = 0; i < 5; i++)
      k.box(ink.metal(), -0.056 + i * 0.028, 1.238, -0.163, 0.012, 0.03, 0.008, steel)
    k.box(ink.accent(), 0.064, 1.212, -0.162, 0.02, 0.008, 0.006, { glow: 1.6 })
    if (!lower)
      skirt(k, 0.42, 0.03, [0.5, 5.783], (a, y) => ink.secondary(weave(a, y)), { bulk: 0.02, rough: 0.7 })
  } else if (t === 'cyborg') {
    // Machine spine and ribs around a lit core.
    base(
      (a, y) => (y > 1.14 ? ink.secondary(0.9 + Math.sin(a * 24) * 0.08) : ink.secondary(0.7)),
      mat.rubber,
      -0.018,
    )
    const s = surface(0.008)
    for (let i = 0; i < 5; i++)
      for (const q of [-1, 1])
        k.sweep(
          [0.35, 1.1, 1.9, 2.75].map((a) => on(s, q * a, 1.17 + i * 0.05 + a * 0.012, 0)),
          [0.011, 0.015, 0.014, 0.01],
          i % 2 ? ink.metal(0.85) : ink.metal(),
          { ...steel, seg: 5, sub: 3, flat: 0.7 },
        )
    k.loft(
      [
        { y: 1.16, w: 0.05, d: 0.03, z: -0.1, n: 2.6 },
        { y: 1.28, w: 0.066, d: 0.036, z: -0.108, n: 2.6 },
        { y: 1.42, w: 0.1, d: 0.04, z: -0.088, n: 2.5 },
      ],
      { color: ink.primary(), ...plate, metal: 0.4, seg: 20, round: [0.4, 0.3] },
    )
    k.tube(ink.metal(0.7), 0, 1.3, -0.144, 0.062, 0.016, 0.062, {
      ...steel,
      sides: 18,
      rot: [Math.PI / 2, 0, 0],
    }).ball(ink.accent(), 0, 1.3, -0.15, 0.042, 0.042, 0.016, { glow: 2.4 })
    for (const q of [-1, 1]) {
      panel(
        k,
        0.016,
        1.33,
        1.465,
        [Math.min(q * 0.5, q * 1.7), Math.max(q * 0.5, q * 1.7)],
        ink.primary(0.95),
        { ...plate, metal: 0.35 },
        { seg: 14, thick: 0.02 },
      )
      for (let i = 0; i < 2; i++)
        k.sweep(
          [
            [q * (0.03 + i * 0.03), 1.2, -0.1],
            [q * (0.06 + i * 0.03), 1.1, -0.11],
            [q * (0.05 + i * 0.03), 1.0, -0.1],
          ],
          [0.01, 0.01, 0.01],
          (u) => (i ? ink.trim() : Math.floor(u * 14) % 2 ? 0x1b1d20 : 0x30343a),
          { ...mat.rubber, seg: 7, sub: 5 },
        )
      k.tube(ink.metal(), q * 0.06, 1.08, 0.085, 0.03, 0.16, 0.03, steel)
    }
    for (let i = 0; i < 7; i++)
      k.box(ink.metal(0.8), 0, 1.03 + i * 0.062, 0.108 + bell(i, 4, 2) * 0.012, 0.05, 0.04, 0.03, steel)
  } else if (t === 'plated') {
    base(() => ink.secondary(0.8), mat.rubber)
    const hard = { rough: 0.42, metal: 0.45 }
    for (let i = 0; i < 4; i++)
      panel(
        k,
        0.018 + i * 0.006,
        0.99 + i * 0.06,
        1.065 + i * 0.06,
        [-1.5, 1.5],
        ink.primary(0.84 + i * 0.05),
        hard,
        { seg: 22, thick: 0.016, bump: (a) => lump(a, 0, 0.1) * 0.008 },
      )
    panel(
      k,
      0.036,
      1.22,
      1.462,
      [-1.45, 1.45],
      (a) => (Math.abs(a) < 0.16 ? ink.accent() : ink.primary()),
      hard,
      { seg: 30, thick: 0.024, bump: (a, y) => lump(a, 0, 0.5) * bell(y, 1.34, 0.1) * 0.024 },
    )
    panel(k, 0.03, 1.02, 1.462, [1.62, 4.663], ink.primary(0.9), hard, { seg: 24, thick: 0.02 })
    k.loft(
      [
        { y: 1.455, w: 0.15, d: 0.125 },
        { y: 1.5, w: 0.128, d: 0.118, z: 0.004 },
        { y: 1.53, w: 0.132, d: 0.124, z: 0.006 },
      ],
      { color: ink.primary(0.92), ...hard, open: [0.6, 5.683], seg: 26, thick: 0.014 },
    )
    for (const q of [-1, 1])
      for (const y of [1.25, 1.43])
        k.ball(ink.metal(), ...on(surface(0.038), q * 1.0, y), 0.02, 0.02, 0.014, steel)
  } else if (t === 'vest') {
    base(
      (a, y) => ink.primary((Math.abs(a) < 0.12 || a > 6.16) && y > 1.3 ? 0.7 : weave(a, y)),
      cloth,
      0.006,
      (a, y) => Math.sin(a * 6 + y * 25) * 0.002,
    )
    // Open collar with a V of skin.
    k.loft(
      [
        { y: 1.34, w: 0.02, d: 0.005, z: -0.123 },
        { y: 1.42, w: 0.042, d: 0.02, z: -0.1 },
        { y: 1.49, w: 0.06, d: 0.05, z: -0.03 },
      ],
      { color: ink.skin(0.95), ...mat.skin, open: [-1.3, 1.3], seg: 10, thick: 0.004 },
    )
    k.sweep(
      [
        [-0.014, 1.33, -0.134],
        [-0.05, 1.43, -0.118],
        [-0.086, 1.482, -0.062],
        [-0.088, 1.51, 0.01],
        [-0.05, 1.53, 0.068],
        [0, 1.534, 0.08],
        [0.05, 1.53, 0.068],
        [0.088, 1.51, 0.01],
        [0.086, 1.482, -0.062],
        [0.05, 1.43, -0.118],
        [0.014, 1.33, -0.134],
      ],
      [0.01, 0.024, 0.026, 0.026, 0.024, 0.01],
      ink.primary(1.06),
      { ...cloth, flat: 0.34, seg: 8, sub: 2 },
    )
    panel(
      k,
      0.018,
      0.955,
      1.468,
      [0.5, 5.783],
      (a, y) => ink.secondary(weave(a, y)),
      { rough: 0.8 },
      { seg: 34, thick: 0.012 },
    )
    for (const q of [-1, 1]) {
      const s = surface(0.024)
      for (const y of [1.08, 1.25]) {
        const p = on(s, q * 0.72, y)
        k.box(ink.secondary(1.25), ...p, 0.075, 0.075, 0.018, { ...cloth, rot: [0, -q * 0.72, 0] }).box(
          ink.secondary(1.4),
          p[0],
          p[1] + 0.026,
          p[2] - 0.006,
          0.078,
          0.022,
          0.016,
          { ...cloth, rot: [0, -q * 0.72, 0] },
        )
      }
    }
  } else if (t === 'flight') {
    base(
      (a, y) => ink.primary((Math.cos(a) > 0.995 && y < 1.45 ? 0.6 : 1) * weave(a, y)),
      { rough: 0.8 },
      0.012,
      (a, y) => Math.sin(a * 5 + y * 30) * 0.003,
    )
    k.loft(
      [
        { y: 1.455, w: 0.115, d: 0.1, z: 0.004 },
        { y: 1.5, w: 0.088, d: 0.088, z: 0.006 },
        { y: 1.525, w: 0.092, d: 0.092, z: 0.006 },
      ],
      { color: ink.secondary(1.1), ...cloth, seg: 24, open: [0.25, 6.033], thick: 0.014 },
    )
    for (const q of [-1, 1])
      k.strap(
        surface(0.02),
        [
          [q * 0.5, 1.0],
          [q * 0.52, 1.25],
          [q * 0.7, 1.44],
          [q * 1.5, 1.485],
          [q * 2.5, 1.4],
          [q * 2.6, 1.05],
        ],
        0.042,
        ink.secondary(),
        { ...leather },
      )
    k.strap(
      surface(0.021),
      [
        [-0.5, 1.2],
        [0, 1.2],
        [0.5, 1.2],
      ],
      0.036,
      ink.secondary(),
      leather,
    )
    k.box(ink.trim(1.2), 0, 1.3, -0.152, 0.13, 0.085, 0.04, { ...plate, bevel: 0.01 })
    for (let i = 0; i < 4; i++)
      k.box(
        i % 2 ? ink.accent() : ink.metal(1.2),
        -0.042 + i * 0.028,
        1.318,
        -0.175,
        0.014,
        0.014,
        0.008,
        i % 2 ? { glow: 1 } : steel,
      )
    k.sweep(
      [
        [0.05, 1.27, -0.165],
        [0.1, 1.2, -0.16],
        [0.14, 1.28, -0.11],
        [0.12, 1.42, -0.1],
      ],
      [0.01, 0.01, 0.01],
      (u) => (Math.floor(u * 22) % 2 ? 0x24272c : 0x44494f),
      { ...mat.rubber, seg: 7, sub: 6 },
    )
    k.tube(ink.accent(), 0, 1.2, -0.146, 0.04, 0.014, 0.04, { ...plate, rot: [Math.PI / 2, 0, 0] })
  } else if (t === 'wraps') {
    base((a, y) => (y > 1.43 ? ink.skin(0.95) : ink.secondary(0.95)), cloth, 0)
    const s = surface(0.008)
    for (let i = 0; i < 7; i++) {
      const y = 1.03 + i * 0.05,
        q = i % 2 ? 1 : -1
      k.loft(
        [
          { y: -0.022, w: 0, d: 0 },
          { y: 0.022, w: 0, d: 0 },
        ].map((r) => {
          const at = surface(0.007 + (i % 3) * 0.002),
            e = on(at, Math.PI / 2, y),
            f = on(at, 0, y)
          return { ...r, w: e[0], d: -f[2], n: 2.2 }
        }),
        {
          color: (a) => ink.primary((i % 2 ? 0.9 : 1) * (1 + Math.sin(a * 30) * 0.03)),
          ...cloth,
          seg: 26,
          sub: 1,
        },
        [0, y, 0],
        [0, 0, q * 0.1],
      )
    }
    for (const q of [-1, 1])
      k.strap(
        s,
        [
          [q * 0.35, 1.3],
          [q * 0.8, 1.44],
          [q * 1.3, 1.462],
        ],
        0.06,
        ink.primary(0.94),
        cloth,
      )
    k.strap(
      surface(0.018),
      [
        [-1.1, 1.44],
        [-0.4, 1.33],
        [0.3, 1.18],
        [1.0, 1.05],
      ],
      0.04,
      ink.accent(),
      leather,
    )
  } else if (t === 'royal') {
    base((a, y) => ink.primary(weave(a, y)), { rough: 0.6 }, 0.012)
    panel(
      k,
      0.022,
      0.98,
      1.47,
      [0.1, 6.183],
      (a, y) => ink.primary(0.97 * weave(a, y)),
      { rough: 0.55 },
      { seg: 36 },
    )
    for (const q of [-1, 1]) {
      k.strap(
        surface(0.03),
        [
          [q * 0.13, 0.985],
          [q * 0.13, 1.3],
          [q * 0.2, 1.44],
          [q * 0.9, 1.49],
        ],
        0.024,
        ink.accent(1.1),
        { rough: 0.3, metal: 0.7 },
      )
      for (let i = 0; i < 4; i++)
        k.sweep(
          [
            on(surface(0.032), q * 0.2, 1.06 + i * 0.095),
            on(surface(0.034), q * 0.45, 1.075 + i * 0.1),
            on(surface(0.032), q * (0.62 + i * 0.05), 1.06 + i * 0.1),
          ],
          [0.004, 0.006, 0.003],
          ink.accent(1.1),
          { rough: 0.3, metal: 0.7, seg: 5 },
        )
      k.loft(
        [
          { y: 0.0, w: 0.085, d: 0.07 },
          { y: 0.03, w: 0.07, d: 0.055 },
          { y: 0.045, w: 0.03, d: 0.025 },
        ],
        { color: ink.accent(1.05), rough: 0.35, metal: 0.6, seg: 16 },
        [q * 0.2, 1.445, 0],
        [0, 0, -q * 0.3],
      )
    }
    k.loft(
      [
        { y: 1.46, w: 0.1, d: 0.092, z: 0.006 },
        { y: 1.53, w: 0.083, d: 0.088, z: 0.01 },
        { y: 1.59, w: 0.1, d: 0.1, z: 0.018 },
      ],
      {
        color: (_a, y) => (y > 1.575 ? ink.accent(1.1) : ink.primary(0.9)),
        rough: 0.55,
        seg: 26,
        open: [0.42, 5.863],
        thick: 0.012,
      },
    )
    if (!lower)
      skirt(
        k,
        0.36,
        0.05,
        [0.26, 6.023],
        (a, y) => (y < 0.385 ? ink.accent(1.05) : ink.primary(0.95 * weave(a, y))),
        { bulk: 0.026, rough: 0.6 },
      )
  }
  if (!k.lite || l.mark === 'stripe') badge(k, l)
}
function badge(k: Kit, l: Look) {
  if (l.mark === 'none') return
  k.to('hips', 'torso')
  const f: Finish = { rough: 0.5 },
    s = surface(bulk[l.torso] + 0.006)
  if (l.mark === 'stripe') {
    for (const x of [0.32, 0.47])
      k.loft(
        [1.215, 1.3, 1.37, 1.44].map((y) => {
          const e = on(s, Math.PI / 2, y),
            g = on(s, 0, y)
          return { y, w: e[0] + 0.012, d: -g[2] + 0.012, n: 2.3 }
        }),
        { color: ink.accent(), ...f, open: [x, x + 0.1], seg: 2, sub: 1, thick: 0.004 },
      )
    return
  }
  if (l.mark === 'split') {
    k.loft(
      [1.0, 1.1, 1.2, 1.3, 1.4, 1.455].map((y) => {
        const e = on(s, Math.PI / 2, y),
          g = on(s, 0, y)
        return { y, w: e[0] + 0.004, d: -g[2] + 0.004, n: 2.3 }
      }),
      { color: ink.accent(), ...f, open: [0.06, 0.95], seg: 10, sub: 1, thick: 0.004 },
    )
    return
  }
  emblem(k, s, badges[l.mark], l.torso === 'clan' ? 0.09 : 0.085, 1.37, 0.03, ink.accent(), {
    ...f,
    off: 0.014,
  })
}

// ---- Arms ----
const upperRings = (o: number): Ring[] => [
  { y: -0.3, w: 0.043 + o, d: 0.046 + o },
  { y: -0.2, w: 0.047 + o, d: 0.051 + o },
  { y: -0.1, w: 0.055 + o, d: 0.058 + o },
  { y: -0.01, w: 0.058 + o, d: 0.061 + o },
  { y: 0.026, w: 0.044 + o, d: 0.05 + o },
]
const foreRings = (o: number, cuff = 0): Ring[] => [
  { y: -0.265, w: 0.03 + o + cuff, d: 0.033 + o + cuff },
  { y: -0.17, w: 0.036 + o + cuff * 0.6, d: 0.04 + o + cuff * 0.6 },
  { y: -0.08, w: 0.044 + o, d: 0.047 + o },
  { y: 0.01, w: 0.044 + o, d: 0.047 + o },
]
// An open hand with a wrist at the origin and the palm on the inner side. Two finger joints close it into a fist.
export function hand(k: Kit, color: number, f: Finish, tip = color, machine = false) {
  const s = k.s,
    thin = machine ? 0.82 : 1
  if (k.lite) {
    k.loft(
      [
        { y: 0.02, w: 0.024, d: 0.03 },
        { y: -0.09, w: 0.018, d: 0.042 },
        { y: -0.13, w: 0.015, d: 0.038 },
        { y: -0.175, w: 0.008, d: 0.03 },
      ],
      { color, ...f, seg: 18, round: [0.5, 0] },
    )
    return void k.sweep(
      [
        [-s * 0.008, -0.03, -0.034],
        [-s * 0.034, -0.1, -0.044],
      ],
      [0.014, 0.009],
      color,
      { ...f, seg: 8 },
    )
  }
  k.loft(
    [
      { y: 0.03, w: 0.024, d: 0.03 },
      { y: -0.01, w: 0.021, d: 0.033, n: 2.4 },
      { y: -0.055, w: 0.019, d: 0.043, n: 2.6 },
      { y: -0.095, w: 0.016, d: 0.042, n: 2.6 },
    ],
    { color, ...f, seg: 14, round: [0.2, 0.5] },
  )
  for (let i = 0; i < 4; i++) {
    const z = -0.0315 + i * 0.021,
      long = 0.078 - Math.abs(i - 1.2) * 0.007
    k.sweep(
      [
        [0, -0.082, z],
        [0, -0.095 - long * 0.5, z],
        [-s * 0.003, -0.095 - long, z],
      ],
      [0.012 * thin, 0.0112 * thin, 0.0092 * thin],
      (t) => (machine && Math.floor(t * 5) % 2 ? ink.trim() : t > 0.62 ? tip : color),
      { ...f, seg: 6, sub: 3, up: [0, 0, 1] },
    )
  }
  k.sweep(
    [
      [-s * 0.006, -0.02, -0.03],
      [-s * 0.024, -0.05, -0.05],
      [-s * 0.034, -0.085, -0.046],
      [-s * 0.034, -0.108, -0.034],
    ],
    [0.014, 0.0135, 0.0115, 0.008],
    (t) => (t > 0.6 ? tip : color),
    { ...f, seg: 7, sub: 2 },
  )
}
function arm(k: Kit, l: Look, side: 'L' | 'R') {
  const a = l.arms,
    s = side === 'L' ? -1 : 1,
    up = ('arm' + side) as 'armL',
    low = ('fore' + side) as 'foreL',
    end = ('hand' + side) as 'handL',
    machine = a === 'machine' || l.species === 'droid',
    sleeve = ['tyrant', 'vest', 'flight', 'royal', 'tunic', 'robe', 'jacket'].includes(l.torso)
      ? l.torso === 'jacket' || l.torso === 'tyrant'
        ? ink.secondary
        : ink.primary
      : ink.secondary
  const limb = (color: (a: number, y: number) => number, f: Finish, o = 0, o2 = o, cuff = 0) => {
    k.to(up, 'soft').loft(upperRings(o), {
      color,
      ...f,
      seg: 16,
      round: [0, 0.5],
      bump: (q, y) => Math.sin(q * 3 + y * 50) * 0.0025 * (f.rough! > 0.6 ? 1 : 0),
    })
    k.to(low, 'soft').loft(foreRings(o2, cuff), {
      color,
      ...f,
      seg: 16,
      bump: (q, y) => Math.sin(q * 3 + y * 60) * 0.0022 * (f.rough! > 0.6 ? 1 : 0),
    })
  }
  const finish = l.torso === 'jacket' ? leather : cloth,
    glove = (c: number, f: Finish, tip = c) => void (k.to(end, 'finger'), hand(k, c, f, tip, machine))
  const pauldron = (color: number, f: Finish, size = 1, accent?: number) => {
    if (l.cape === 'poncho' || l.cape === 'cloak' || (l.cape === 'half' && s < 0)) return // cloth covers it
    k.to(up)
    k.loft(
      [
        { y: -0.085, w: 0.083, d: 0.084, n: 2.3 },
        { y: -0.03, w: 0.086, d: 0.088, n: 2.3 },
        { y: 0.03, w: 0.076, d: 0.08 },
        { y: 0.066, w: 0.046, d: 0.05 },
        { y: 0.078, w: 0.008, d: 0.01 },
      ].map((r) => ({ ...r, y: r.y * size, w: r.w * size, d: r.d * size, x: s * 0.006 })),
      {
        color: (_q, y) => (accent && y < -0.055 * size ? accent : color),
        ...f,
        seg: 20,
        open: s > 0 ? [-0.5, 3.64] : [2.64, 6.783],
        thick: 0.012,
        tight: true,
      },
    )
  }
  if (machine) {
    k.to(up).ball(ink.metal(0.8), 0, 0.0, 0, 0.1, 0.1, 0.1, steel)
    k.loft(
      [
        { y: -0.25, w: 0.03, d: 0.034 },
        { y: -0.14, w: 0.042, d: 0.046, n: 2.6 },
        { y: -0.05, w: 0.046, d: 0.05, n: 2.6 },
      ],
      { color: ink.primary(), ...plate, metal: 0.4, seg: 14, round: [0.4, 0.4] },
    )
    k.tube(ink.metal(), 0, -0.15, 0.045, 0.02, 0.2, 0.02, steel).tube(
      ink.metal(1.2),
      0,
      -0.24,
      0.045,
      0.011,
      0.09,
      0.011,
      steel,
    )
    k.to(low)
      .tube(ink.trim(), 0, 0, 0, 0.066, 0.07, 0.066, { ...steel, rot: [0, 0, Math.PI / 2] })
      .tube(ink.metal(), 0, -0.12, 0.018, 0.022, 0.24, 0.022, steel)
      .tube(ink.metal(1.1), 0, -0.12, -0.018, 0.016, 0.24, 0.016, steel)
    k.loft(
      [
        { y: -0.22, w: 0.032, d: 0.036, n: 2.8 },
        { y: -0.13, w: 0.04, d: 0.046, n: 2.8 },
        { y: -0.045, w: 0.034, d: 0.04, n: 2.8 },
      ],
      {
        color: ink.primary(0.95),
        ...plate,
        metal: 0.4,
        seg: 14,
        open: s > 0 ? [0.1, 3.04] : [3.24, 6.18],
        thick: 0.01,
      },
    )
    k.box(ink.accent(), s * 0.041, -0.13, 0, 0.006, 0.05, 0.02, plate)
    pauldron(ink.primary(), { ...plate, metal: 0.4 }, 0.95)
    glove(ink.metal(0.85), steel, ink.metal())
  } else if (a === 'sleeves') {
    limb((q, y) => sleeve(0.95 * weave(q, y)), finish, 0.004, 0.005)
    k.to(low, 'soft').loft(
      [
        { y: -0.262, w: 0.039, d: 0.042 },
        { y: -0.215, w: 0.042, d: 0.045 },
      ],
      { color: sleeve(0.75), ...finish, seg: 16, round: [0.2, 0.2] },
    )
    glove(ink.skin(0.98), mat.skin, ink.skin(0.94))
  } else if (a === 'wide') {
    k.to(low, 'soft').loft(foreRings(0), {
      color: (q, y) => ink.secondary(0.9 * weave(q, y)),
      ...cloth,
      seg: 14,
      sub: 1,
    })
    k.to(up, 'soft').loft(upperRings(0.014), {
      color: (q, y) => ink.primary(0.97 * weave(q, y)),
      ...cloth,
      seg: 18,
      round: [0, 0.7],
    })
    // Bell sleeve that hangs open at the wrist.
    k.to(low, 'soft').loft(
      [
        { y: -0.24, w: 0.066, d: 0.098, z: 0.03 },
        { y: -0.17, w: 0.06, d: 0.082, z: 0.02 },
        { y: -0.08, w: 0.056, d: 0.065, z: 0.006 },
        { y: 0.012, w: 0.057, d: 0.06 },
      ],
      {
        color: (q, y) => (y < -0.225 ? ink.primary(0.82) : ink.primary(0.97 * weave(q, y))),
        ...cloth,
        seg: 22,
        open: [0, 6.2831],
        thick: 0.01,
        bump: (q, y) => Math.sin(q * 5) * 0.004 * ss(-y, 0.05, 0.24),
      },
    )
    glove(ink.skin(0.98), mat.skin, ink.skin(0.94))
  } else if (a === 'bare') {
    limb(() => ink.skin(), mat.skin, -0.003, -0.003)
    k.to(up, 'soft').loft(
      upperRings(0.006)
        .slice(2)
        .map((r, i) => (i ? r : { ...r, y: -0.06 })),
      { color: sleeve(0.9), ...cloth, seg: 16, round: [0.1, 0.7] },
    )
    k.to(low, 'soft').loft(
      [
        { y: -0.25, w: 0.034, d: 0.037 },
        { y: -0.19, w: 0.039, d: 0.043 },
      ],
      { color: ink.trim(), ...leather, seg: 14, round: [0.2, 0.2] },
    )
    glove(ink.skin(0.98), mat.skin, ink.skin(0.94))
  } else if (a === 'trooper') {
    limb(() => ink.secondary(0.9), mat.rubber, 0, 0)
    const gloss = { rough: 0.3, metal: 0.04 }
    k.to(up).loft(
      [
        { y: -0.235, w: 0.056, d: 0.06, n: 2.3 },
        { y: -0.17, w: 0.061, d: 0.066, n: 2.3 },
        { y: -0.1, w: 0.066, d: 0.07, n: 2.3 },
      ],
      { color: ink.primary(0.97), ...gloss, seg: 18, round: [0.15, 0.1] },
    )
    k.to(low)
      .loft(
        [
          { y: -0.235, w: 0.046, d: 0.05, n: 2.4 },
          { y: -0.14, w: 0.056, d: 0.062, n: 2.4 },
          { y: -0.045, w: 0.056, d: 0.062, n: 2.3 },
        ],
        { color: ink.primary(0.97), ...gloss, seg: 18, round: [0.15, 0.2] },
      )
      .box(ink.trim(), s * 0.054, -0.13, 0, 0.012, 0.075, 0.034, mat.rubber)
      .dome(ink.primary(0.9), 0, -0.005, 0.03, 0.07, 0.04, 0.07, { ...gloss, rot: [1.2, 0, 0] })
    pauldron(ink.primary(), gloss, 1, ink.accent())
    glove(ink.secondary(1.1), leather, ink.secondary(0.9))
    k.to(end).box(ink.primary(0.95), s * 0.021, -0.045, 0, 0.012, 0.05, 0.062, gloss)
  } else if (a === 'clan') {
    limb((q, y) => ink.secondary(0.95 * weave(q, y)), cloth, 0.004, 0.003)
    const metal = { rough: 0.32, metal: 0.5 }
    pauldron(ink.primary(), metal, 1.02, ink.accent())
    k.to(low).loft(
      [
        { y: -0.24, w: 0.05, d: 0.054, n: 2.8 },
        { y: -0.15, w: 0.06, d: 0.066, n: 2.8 },
        { y: -0.055, w: 0.055, d: 0.062, n: 2.6 },
      ],
      { color: ink.primary(0.95), ...metal, seg: 16, round: [0.1, 0.2] },
    )
    k.box(ink.trim(), s * 0.058, -0.145, -0.01, 0.022, 0.11, 0.046, plate)
      .tube(ink.metal(), s * 0.066, -0.175, -0.016, 0.014, 0.13, 0.014, steel)
      .tube(ink.metal(0.8), s * 0.066, -0.175, 0.01, 0.01, 0.1, 0.01, steel)
      .box(ink.accent(), s * 0.07, -0.1, 0, 0.008, 0.022, 0.028, { glow: 0.8 })
    k.to(up).loft(
      [
        { y: -0.235, w: 0.056, d: 0.058 },
        { y: -0.13, w: 0.062, d: 0.066 },
      ],
      { color: ink.primary(0.88), ...metal, seg: 10, open: s > 0 ? [0.5, 2.6] : [3.68, 5.78], thick: 0.01 },
    )
    glove(ink.trim(1.1), leather, ink.trim(0.9))
  } else if (a === 'gauntlets') {
    limb((q, y) => sleeve(0.97 * weave(q, y)), l.torso === 'tyrant' ? { rough: 0.5 } : finish, 0.005, 0.002)
    k.to(low, 'soft').loft(
      [
        { y: -0.262, w: 0.039, d: 0.043 },
        { y: -0.16, w: 0.049, d: 0.054 },
        { y: -0.07, w: 0.06, d: 0.066 },
        { y: -0.052, w: 0.061, d: 0.067 },
      ],
      { color: (_q, y) => (y > -0.075 ? ink.trim(0.8) : ink.trim(1.15)), rough: 0.35, metal: 0.1, seg: 18 },
    )
    for (let i = 0; i < 2; i++)
      k.to(low).tube(ink.metal(0.9), 0, -0.12 - i * 0.07, 0, 0.112 - i * 0.016, 0.012, 0.12 - i * 0.016, {
        ...steel,
        sides: 16,
      })
    if (l.torso === 'tyrant') pauldron(ink.primary(1.1), { rough: 0.2, metal: 0.3 }, 1.12)
    glove(ink.trim(1.1), leather, ink.trim(1))
  } else if (a === 'bracers') {
    limb((q, y) => sleeve(0.95 * weave(q, y)), finish, 0.002, 0.002)
    k.to(low).loft(
      [
        { y: -0.235, w: 0.041, d: 0.045 },
        { y: -0.15, w: 0.049, d: 0.053 },
        { y: -0.07, w: 0.053, d: 0.057 },
      ],
      { color: ink.trim(1.1), ...leather, seg: 16, round: [0.1, 0.1] },
    )
    for (let i = 0; i < 3; i++)
      k.tube(ink.secondary(0.8), 0, -0.095 - i * 0.05, 0, 0.108 - i * 0.006, 0.011, 0.116 - i * 0.006, {
        ...leather,
        sides: 16,
      }).ball(ink.metal(1.2), s * (0.053 - i * 0.003), -0.095 - i * 0.05, 0, 0.012, 0.014, 0.014, steel)
    glove(ink.skin(0.98), mat.skin, ink.skin(0.94))
    k.to(end, 'hard').loft(
      [
        { y: 0.01, w: 0.026, d: 0.034 },
        { y: -0.06, w: 0.023, d: 0.046, n: 2.5 },
      ],
      { color: ink.trim(), ...leather, seg: 12 },
    )
  }
  if (l.torso === 'wraps' || l.torso === 'plated') {
    if (!machine && a !== 'trooper' && a !== 'clan')
      pauldron(
        l.torso === 'plated' ? ink.primary() : ink.accent(),
        l.torso === 'plated' ? { rough: 0.42, metal: 0.45 } : leather,
        l.torso === 'plated' ? 1.15 : 0.9,
      )
  }
}

// ---- Legs ----
const thighRings = (o: number): Ring[] => [
  { y: -0.45, w: 0.053 + o, d: 0.057 + o },
  { y: -0.34, w: 0.06 + o, d: 0.064 + o },
  { y: -0.2, w: 0.071 + o, d: 0.077 + o },
  { y: -0.07, w: 0.08 + o, d: 0.089 + o },
  { y: 0.02, w: 0.08 + o, d: 0.092 + o, x: 0 },
]
// `tuck` narrows the lower half, so cloth stays inside a boot.
const shinRings = (o: number, tuck = 0): Ring[] => [
  { y: -0.4, w: 0.038 + o - tuck, d: 0.042 + o - tuck, z: 0.004 },
  { y: -0.27, w: 0.046 + o - tuck, d: 0.052 + o - tuck, z: 0.01 },
  { y: -0.14, w: 0.056 + o, d: 0.061 + o, z: 0.012 },
  { y: 0.02, w: 0.053 + o, d: 0.057 + o },
]
function bootOn(
  k: Kit,
  side: 'L' | 'R',
  color: number,
  sole: number,
  f: Finish,
  o: { shaft?: number; flare?: number; cuff?: number; toe?: number } = {},
) {
  const shaft = o.shaft ?? 0.3
  k.to(('shin' + side) as 'shinL', 'soft').loft(
    [
      { y: -0.43, w: 0.046, d: 0.053, z: 0.002 },
      { y: -0.36, w: 0.045, d: 0.05, z: 0.004 },
      { y: -0.43 + shaft * 0.62, w: 0.056, d: 0.063, z: 0.01 },
      { y: -0.43 + shaft - 0.02, w: 0.065 + (o.flare ?? 0), d: 0.071 + (o.flare ?? 0), z: 0.01 },
      { y: -0.43 + shaft, w: 0.064 + (o.flare ?? 0), d: 0.07 + (o.flare ?? 0), z: 0.01 },
    ],
    {
      color: (a, y) => (o.cuff && y > -0.43 + shaft - 0.035 ? o.cuff : color),
      ...f,
      seg: 18,
      bump: (a, y) => Math.sin(a * 2 + y * 60) * 0.002 * (f.rough! > 0.5 ? 1 : 0),
    },
  )
  k.to(('foot' + side) as 'footL')
  const lie: P3 = [-Math.PI / 2, 0, 0]
  k.loft(
    [
      { y: -0.078, w: 0.037, d: 0.034, z: -0.045 },
      { y: -0.05, w: 0.047, d: 0.052, z: -0.032 },
      { y: 0.0, w: 0.049, d: 0.056, z: -0.026 },
      { y: 0.06, w: 0.049, d: 0.043, z: -0.038 },
      { y: 0.12, w: 0.055, d: 0.034, z: -0.046 },
      { y: 0.165, w: 0.05, d: 0.026, z: -0.053 },
      { y: 0.19, w: 0.03, d: 0.018, z: -0.058 },
    ],
    { color: (_a, y) => (o.toe && y > 0.1 ? o.toe : color), ...f, seg: 16, round: [0.4, 0.7] },
    [0, 0, 0],
    lie,
  )
  k.loft(
    [
      { y: -0.09, w: 0.037, d: 0.013, z: -0.077, n: 3 },
      { y: -0.05, w: 0.053, d: 0.014, z: -0.076, n: 3 },
      { y: 0.05, w: 0.05, d: 0.013, z: -0.077, n: 3 },
      { y: 0.12, w: 0.061, d: 0.014, z: -0.076, n: 3 },
      { y: 0.19, w: 0.045, d: 0.013, z: -0.076, n: 3 },
    ],
    { color: sole, rough: 0.9, seg: 14, round: [0.4, 1.2] },
    [0, 0, 0],
    lie,
  )
}
function leg(k: Kit, l: Look, side: 'L' | 'R') {
  const g = l.legs,
    s = side === 'L' ? -1 : 1,
    up = ('thigh' + side) as 'thighL',
    low = ('shin' + side) as 'shinL',
    machine = g === 'machine' || (l.species === 'droid' && g !== 'robe')
  const limb = (color: (a: number, y: number) => number, f: Finish, o = 0, o2 = o, tuck = 0) => {
    k.to(up, 'soft').loft(thighRings(o), {
      color,
      ...f,
      seg: 18,
      bump: (q, y) => Math.sin(q * 3 + y * 34) * 0.003 * (f.rough! > 0.6 ? 1 : 0),
    })
    k.to(low, 'soft').loft(shinRings(o2, tuck), {
      color,
      ...f,
      seg: 16,
      bump: (q, y) => Math.sin(q * 3 + y * 44) * 0.003 * (f.rough! > 0.6 ? 1 : 0),
    })
  }
  const kneeCap = (color: number, f: Finish, size = 1) =>
    k.to(low).loft(
      [
        { y: -0.05, w: 0.05, d: 0.03, n: 2.5 },
        { y: 0.0, w: 0.056, d: 0.036, n: 2.5 },
        { y: 0.05, w: 0.046, d: 0.028, n: 2.5 },
      ].map((r) => ({ ...r, y: r.y * size, w: r.w * size, z: -0.045 })),
      { color, ...f, seg: 14, round: [0.5, 0.5] },
    )
  const gloss = { rough: 0.3, metal: 0.04 }
  if (machine) {
    k.to(up)
      .ball(ink.metal(0.8), 0, 0, 0, 0.13, 0.13, 0.13, steel)
      .loft(
        [
          { y: -0.36, w: 0.042, d: 0.046, n: 2.8 },
          { y: -0.2, w: 0.06, d: 0.068, n: 2.7 },
          { y: -0.06, w: 0.066, d: 0.076, n: 2.6 },
        ],
        { color: ink.primary(), ...plate, metal: 0.4, seg: 16, round: [0.4, 0.4] },
      )
      .tube(ink.metal(), 0, -0.24, 0.066, 0.026, 0.28, 0.026, steel)
      .box(ink.accent(), s * 0.064, -0.16, 0, 0.008, 0.09, 0.03, plate)
    k.to(low)
      .tube(ink.trim(), 0, 0, 0, 0.09, 0.1, 0.09, { ...steel, rot: [0, 0, Math.PI / 2] })
      .tube(ink.metal(), 0, -0.2, 0.03, 0.03, 0.38, 0.03, steel)
      .tube(ink.metal(1.1), 0, -0.2, -0.014, 0.022, 0.38, 0.022, steel)
    k.loft(
      [
        { y: -0.36, w: 0.034, d: 0.034, z: -0.014, n: 2.8 },
        { y: -0.2, w: 0.05, d: 0.05, z: -0.012, n: 2.8 },
        { y: -0.06, w: 0.048, d: 0.05, z: -0.014, n: 2.8 },
      ],
      {
        color: ink.primary(0.95),
        ...plate,
        metal: 0.4,
        seg: 16,
        open: [-1.7, 1.7],
        thick: 0.012,
        round: [0.2, 0.3],
      },
    )
    k.to(('foot' + side) as 'footL')
      .tube(ink.trim(), 0, 0, 0, 0.07, 0.08, 0.07, { ...steel, rot: [0, 0, Math.PI / 2] })
      .box(ink.primary(0.9), 0, -0.052, -0.045, 0.09, 0.05, 0.16, { ...plate, metal: 0.4, bevel: 0.015 })
    for (const x of [-0.03, 0.03])
      k.box(ink.metal(), x, -0.068, -0.15, 0.042, 0.042, 0.09, { ...steel, bevel: 0.01 })
    k.box(ink.metal(0.8), 0, -0.066, 0.07, 0.05, 0.045, 0.06, { ...steel, bevel: 0.01 })
  } else if (g === 'trousers') {
    limb((a, y) => ink.secondary(weave(a, y)), cloth, 0.004, 0.005, 0.018)
    bootOn(k, side, ink.trim(), 0x15130f, leather, { shaft: 0.29, cuff: ink.trim(1.3) })
  } else if (g === 'striped') {
    limb(
      (a, y) =>
        Math.abs(a - (s > 0 ? Math.PI / 2 : (3 * Math.PI) / 2)) < 0.17
          ? ink.accent()
          : ink.secondary(weave(a, y)),
      cloth,
      0.002,
      0.002,
      0.018,
    )
    bootOn(k, side, ink.trim(1.1), 0x120f0c, { rough: 0.42 }, { shaft: 0.36, flare: -0.004 })
  } else if (g === 'robe') {
    k.to(low, 'soft').loft(shinRings(-0.002), { color: ink.secondary(0.7), ...cloth, seg: 12, sub: 1 })
    bootOn(k, side, ink.trim(), 0x15130f, leather, { shaft: 0.2 })
  } else if (g === 'trooper') {
    limb(() => ink.secondary(0.9), mat.rubber)
    k.to(up)
      .loft(
        [
          { y: -0.345, w: 0.067, d: 0.072, n: 2.4 },
          { y: -0.2, w: 0.08, d: 0.087, n: 2.4 },
          { y: -0.07, w: 0.087, d: 0.096, n: 2.3 },
        ],
        { color: ink.primary(0.97), ...gloss, seg: 20, round: [0.12, 0.05] },
      )
      .box(ink.trim(), s * 0.082, -0.19, 0, 0.012, 0.1, 0.036, mat.rubber)
    k.to(low).loft(
      [
        { y: -0.37, w: 0.055, d: 0.062, z: 0.002, n: 2.4 },
        { y: -0.2, w: 0.064, d: 0.071, z: 0.008, n: 2.4 },
        { y: -0.055, w: 0.064, d: 0.068, z: 0.004, n: 2.4 },
      ],
      {
        color: (a) => (Math.abs(Math.sin(a)) < 0.07 ? ink.primary(0.75) : ink.primary(0.97)),
        ...gloss,
        seg: 20,
        round: [0.1, 0.1],
      },
    )
    kneeCap(ink.primary(0.93), gloss)
    bootOn(k, side, ink.primary(0.9), ink.trim(0.7), gloss, { shaft: 0.1, toe: ink.primary() })
  } else if (g === 'clan') {
    limb((a, y) => ink.secondary(0.95 * weave(a, y)), cloth, 0.008, 0.008)
    const metal = { rough: 0.32, metal: 0.5 },
      out: [number, number] = s > 0 ? [-0.5, 1.9] : [-1.9, 0.5]
    k.to(up).loft(
      [
        { y: -0.3, w: 0.075, d: 0.082, n: 2.4 },
        { y: -0.2, w: 0.085, d: 0.092, n: 2.4 },
        { y: -0.1, w: 0.092, d: 0.1, n: 2.4 },
      ],
      {
        color: (_a, y) => (y < -0.275 ? ink.accent() : ink.primary(0.95)),
        ...metal,
        seg: 14,
        open: out,
        thick: 0.014,
      },
    )
    k.to(low).loft(
      [
        { y: -0.37, w: 0.054, d: 0.062, n: 2.4 },
        { y: -0.2, w: 0.064, d: 0.073, z: 0.006, n: 2.4 },
        { y: -0.06, w: 0.064, d: 0.07, n: 2.4 },
      ],
      {
        color: ink.primary(0.95),
        ...metal,
        seg: 16,
        open: [-1.25, 1.25],
        thick: 0.012,
        bump: (a) => lump(a, 0, 0.18) * 0.008,
      },
    )
    kneeCap(ink.primary(), metal, 1.08)
    bootOn(k, side, ink.trim(1.15), 0x15130f, leather, { shaft: 0.16 })
    k.to(up, 'hard').strap(
      thighRings(0.02),
      [
        [0, -0.33],
        [1.57, -0.325],
        [3.14, -0.33],
        [4.7, -0.325],
        [6.28, -0.33],
      ],
      0.022,
      ink.trim(),
      leather,
    )
  } else if (g === 'plated') {
    limb(() => ink.secondary(0.9), mat.rubber, 0.002, 0.002)
    const hard = { rough: 0.35, metal: 0.45 }
    for (let i = 0; i < 2; i++)
      k.to(up).loft(
        [
          { y: -0.33 + i * 0.13, w: 0.074 + i * 0.01, d: 0.08 + i * 0.012, n: 2.5 },
          { y: -0.17 + i * 0.13, w: 0.088 + i * 0.01, d: 0.096 + i * 0.012, n: 2.5 },
        ],
        {
          color: ink.primary(0.9 + i * 0.08),
          ...hard,
          seg: 14,
          open: [-1.75, 1.75],
          thick: 0.014,
          tight: true,
        },
      )
    k.to(low).loft(
      [
        { y: -0.37, w: 0.056, d: 0.066, n: 2.4 },
        { y: -0.2, w: 0.068, d: 0.078, n: 2.4 },
        { y: -0.07, w: 0.072, d: 0.08, n: 2.4 },
      ],
      {
        color: (a) => (Math.abs(a) < 0.16 ? ink.accent() : ink.primary(0.95)),
        ...hard,
        seg: 18,
        open: [-1.9, 1.9],
        thick: 0.014,
        tight: true,
        bump: (a) => lump(a, 0, 0.14) * 0.01,
      },
    )
    kneeCap(ink.primary(1.05), hard, 1.15)
    bootOn(k, side, ink.primary(0.8), ink.trim(0.7), hard, { shaft: 0.1, toe: ink.metal() })
  } else if (g === 'wraps') {
    limb((a, y) => ink.secondary(weave(a, y)), cloth, 0.006, 0)
    for (let i = 0; i < 6; i++)
      k.to(low).tube(
        ink.primary(i % 2 ? 0.86 : 0.98),
        0,
        -0.34 + i * 0.05,
        0.007,
        0.104 + Math.sin(i * 0.7) * 0.022,
        0.05,
        0.114 + Math.sin(i * 0.7) * 0.022,
        { ...cloth, sides: 14, rot: [0, 0, i % 2 ? 0.14 : -0.14] },
      )
    bootOn(k, side, ink.trim(), 0x15130f, leather, { shaft: 0.1, toe: ink.primary(0.8) })
  }
}
function belt(k: Kit, l: Look) {
  const o = bulk[l.torso],
    b = l.belt
  if (b === 'none') return
  const at = (y: number, off: number, h: number, color: number, f: Finish) => {
    const q = surface(off + 0.008),
      e = on(q, Math.PI / 2, y),
      d = on(q, 0, y)
    k.loft(
      [
        { y: y - h / 2, w: e[0], d: -d[2], n: 2.1 },
        { y: y - h * 0.3, w: e[0] + 0.008, d: -d[2] + 0.008, n: 2.1 },
        { y: y + h * 0.3, w: e[0] + 0.008, d: -d[2] + 0.008, n: 2.1 },
        { y: y + h / 2, w: e[0], d: -d[2], n: 2.1 },
      ],
      { color, ...f, seg: 26, sub: 1 },
    )
  }
  k.to('hips', 'torso')
  const ring = surface(o + 0.022),
    box = (a: number, y: number, w: number, h: number, d: number, color: number, f: Finish) => {
      const p = on(ring, a, y)
      k.box(color, p[0], p[1], p[2], w, h, d, { ...f, bevel: 0.008, rot: [0, -a, 0] })
    }
  if (b === 'sash') {
    at(1.03, o, 0.1, ink.accent(), cloth)
    at(1.055, o + 0.006, 0.03, ink.accent(0.8), cloth)
    k.to('hips', 'skirt').sweep(
      [
        [0.1, 1.02, -0.13],
        [0.125, 0.88, -0.17],
        [0.12, 0.7, -0.18],
        [0.125, 0.58, -0.175],
      ],
      [0.018, 0.034, 0.036, 0.03],
      ink.accent(0.95),
      { ...cloth, flat: 0.25, up: [0, 0, 1] },
    )
    return
  }
  at(1.015, o, 0.05, b === 'utility' && l.torso === 'trooper' ? ink.primary(0.88) : ink.trim(), leather)
  box(0, 1.015, 0.06, 0.048, 0.02, ink.metal(1.1), steel)
  if (b === 'utility')
    for (const a of [-1.9, -1.35, -0.85, -0.5, 0.5, 0.85, 1.35, 2.3, 3.14])
      box(
        a,
        1.005,
        0.046,
        0.058,
        0.034,
        l.torso === 'trooper' ? ink.primary(0.95) : ink.trim(1.3),
        l.torso === 'trooper' ? plate : leather,
      )
  if (b === 'holster') {
    for (const q of [-1, 1]) {
      k.to('hips', 'torso').strap(
        surface(o + 0.02),
        [
          [q * 0.2, 1.0],
          [q * 0.9, 0.965],
          [q * 1.6, 0.935],
        ],
        0.036,
        ink.trim(1.1),
        leather,
      )
      k.to(q > 0 ? 'thighR' : 'thighL')
        .box(ink.trim(1.1), q * 0.1, -0.1, 0.0, 0.03, 0.17, 0.075, { ...leather, bevel: 0.012 })
        .tube(ink.trim(0.9), 0, -0.19, 0, 0.17, 0.02, 0.185, leather)
    }
    k.to('hips', 'torso')
    for (let i = 0; i < 6; i++) box(-1.3 + i * 0.16, 1.015, 0.01, 0.034, 0.018, ink.metal(1.2), steel)
  }
  if (b === 'bandolier' && l.cape !== 'poncho') {
    const s = surface(o + 0.02)
    const path: [number, number][] = [
      [-1.2, 1.45],
      [-0.6, 1.36],
      [0, 1.24],
      [0.6, 1.12],
      [1.2, 1.03],
    ]
    k.strap(s, path, 0.05, ink.trim(1.1), leather).strap(
      s,
      [
        [-1.2, 1.45],
        [-2.2, 1.34],
        [-3.14, 1.2],
        [-4.1, 1.08],
        [-5.083, 1.03],
      ],
      0.05,
      ink.trim(1.1),
      leather,
    )
    k.fine(() => {
      for (let i = 0; i < 8; i++) {
        const t = i / 7,
          p = on(s, -1 + t * 2, 1.42 - t * 0.37 - Math.sin(t * 3.14) * 0.0, 0.012)
        k.box(ink.metal(1.15), ...p, 0.016, 0.046, 0.02, { ...steel, rot: [0, 1 - t * 2, 0.5] })
      }
    })
    for (const a of [-0.8, 0.9]) box(a, 1.0, 0.05, 0.06, 0.034, ink.trim(1.3), leather)
  }
  if (b === 'plates') {
    k.to('hips', 'skirt')
    for (const a of [-1.57, -0.72, 0, 0.72, 1.57, 2.5, 3.78])
      k.loft(
        [
          { y: 0.82, w: 0.185 + o * 0.6, d: 0.155 + o * 0.6, n: 2.2 },
          { y: 0.9, w: 0.18 + o * 0.8, d: 0.143 + o * 0.8, n: 2.2 },
          { y: 1.0, w: 0.165 + o, d: 0.12 + o, n: 2.2 },
        ],
        {
          color: (_x, y) => (y < 0.84 ? ink.accent(0.9) : ink.primary(0.9)),
          rough: 0.36,
          metal: 0.45,
          open: [a - 0.3, a + 0.3],
          seg: 6,
          thick: 0.012,
          sub: 1,
        },
      )
  }
}
export function drawBody(k: Kit, l: Look) {
  torso(k, l)
  // Crotch and hip cloth under everything.
  if (l.legs !== 'robe')
    k.to('hips').loft(
      [
        { y: -0.1, w: 0.06, d: 0.075 },
        { y: -0.05, w: 0.13, d: 0.1 },
        { y: 0.03, w: 0.155, d: 0.108 },
      ],
      { color: ink.secondary(0.9), ...cloth, seg: 18, round: [0.5, 0] },
    )
  for (const s of ['L', 'R'] as const) {
    arm(k, l, s)
    leg(k, l, s)
  }
  if (l.legs === 'robe') {
    const from = ['tunic', 'robe', 'royal'].includes(l.torso) ? ink.primary : ink.secondary
    skirt(k, 0.085, 0.075, undefined, (a, y) => from((y < 0.11 ? 0.75 : 0.95) * weave(a, y)), {
      bulk: bulk[l.torso] * 0.8,
      thick: 0.01,
    })
    k.loft(
      [
        { y: 0.1, w: 0.235, d: 0.212, z: 0.012 },
        { y: 0.35, w: 0.2, d: 0.175, z: 0.01 },
        { y: 0.6, w: 0.16, d: 0.13 },
      ],
      { color: ink.secondary(0.5), ...cloth, seg: 20, open: [0, 6.2831], thick: 0.01, sub: 1 },
    )
  }
  belt(k, l)
}
export const arms = arm
