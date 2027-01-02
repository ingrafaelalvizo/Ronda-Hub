// Capes, packs, blasters and saber hilts.
import type { Tool } from './data'
import type { Look } from './look'
import { bulk, surface } from './outfit-body'
import { ink, mat, type Finish, type Kit, type P3, type Ring } from './rig'

const { cloth, leather, steel, plate } = mat
const fold = (a: number, y: number) =>
  (Math.sin(a * 11) * 0.011 + Math.sin(a * 6 + 1.3) * 0.009) * Math.min(1, Math.max(0, (1.42 - y) * 1.5))
function sheet(
  k: Kit,
  hem: number,
  a0: number,
  a1: number,
  color: (a: number, y: number) => number,
  o: { w?: number; flare?: number; seg?: number; top?: number; x?: number } = {},
) {
  const w = o.w ?? 0.215,
    f = o.flare ?? 0.07,
    span = 1.4 - hem
  const r: Ring[] = [
    { y: hem, w: w + f, d: 0.2 + f, z: 0.02 },
    { y: hem + span * 0.33, w: w + f * 0.7, d: 0.185 + f * 0.6, z: 0.02 },
    { y: hem + span * 0.66, w: w + f * 0.3, d: 0.17 + f * 0.2, z: 0.016 },
    { y: 1.36, w, d: 0.158, z: 0.012 },
    { y: 1.44, w: w * 0.86, d: 0.128, z: 0.01 },
    { y: o.top ?? 1.49, w: 0.108, d: 0.094, z: 0.01 },
  ].map((q) => ({ ...q, x: o.x ?? 0 }))
  k.loft(r, {
    color,
    ...cloth,
    open: [a0, a1],
    seg: o.seg ?? 30,
    sub: 2,
    thick: 0.009,
    bump: fold,
    hang: true,
  })
}
export function drawCape(k: Kit, l: Look) {
  const c = l.cape
  if (c === 'none') return
  const tone = (a: number, y: number) =>
    ink.cape(0.96 + Math.sin(a * 11) * 0.1 + Math.sin(a * 5 + y * 9) * 0.03)
  if (c === 'cloak') {
    k.to('chest', 'cape')
    sheet(k, 0.1, 1.5, 4.783, tone, { w: 0.25, flare: 0.085, seg: 32 })
    // A hood lying on the back and lapels over the shoulders.
    for (const q of [-1, 1] as const) {
      // Cloth over each shoulder moves with the arm.
      k.to(q < 0 ? 'armL' : 'armR').loft(
        [
          { y: -0.2, w: 0.104, d: 0.112, z: 0.008 },
          { y: -0.09, w: 0.1, d: 0.11, z: 0.006 },
          { y: 0.0, w: 0.088, d: 0.1 },
          { y: 0.05, w: 0.064, d: 0.084 },
          { y: 0.072, w: 0.02, d: 0.05 },
        ],
        {
          color: tone,
          ...cloth,
          seg: 20,
          open: q > 0 ? [0.35, 3.9] : [2.383, 5.933],
          tight: true,
          thick: 0.014,
          bump: (a, y) => Math.sin(a * 6 + y * 20) * 0.005,
        },
      )
    }
    // The yoke follows the coat below it, just outside its straps, so the edge stays clean.
    const yoke = surface(bulk[l.torso] + 0.046).filter((q) => q.y > 1.3 && q.y < 1.49)
    k.to('hips', 'torso').loft(
      [...yoke, { y: 1.5, w: 0.128, d: 0.122, z: 0.016 }, { y: 1.53, w: 0.104, d: 0.104, z: 0.02 }],
      {
        color: tone,
        ...cloth,
        open: [1.2, 5.083],
        seg: 30,
        thick: 0.014,
        bump: (a, y) => Math.sin(a * 8 + y * 20) * 0.0025,
      },
    )
    if (l.helmet !== 'hood')
      k.to('chest').sweep(
        [
          [-0.118, 0.298, 0.0],
          [-0.13, 0.285, 0.06],
          [0, 0.25, 0.152],
          [0.13, 0.285, 0.06],
          [0.118, 0.298, 0.0],
        ],
        [0.012, 0.04, 0.066, 0.04, 0.012],
        ink.cape(0.92),
        { ...cloth, seg: 9, sub: 2, flat: 0.8 },
      )
    for (const q of [-1, 1])
      k.to('chest').tube(ink.accent(), q * 0.124, 0.27, -0.108, 0.026, 0.012, 0.026, {
        ...steel,
        rot: [Math.PI / 2 - 0.5, 0, 0],
      })
  } else if (c === 'cape') {
    k.to('chest', 'cape')
    sheet(k, 0.14, 1.95, 4.333, tone, { w: 0.24, flare: 0.08, seg: 32 })
    k.to('chest')
    for (const q of [-1, 1])
      k.tube(ink.metal(1.1), q * 0.125, 0.222, -0.098, 0.046, 0.016, 0.046, {
        ...steel,
        rot: [Math.PI / 2 - 0.25, 0, 0],
      }).sweep(
        [
          [q * 0.125, 0.222, -0.09],
          [q * 0.17, 0.265, -0.03],
          [q * 0.13, 0.27, 0.08],
        ],
        [0.014, 0.022, 0.024],
        ink.cape(0.95),
        { ...cloth, seg: 8, flat: 0.7 },
      )
    k.sweep(
      [
        [-0.12, 0.222, -0.112],
        [-0.05, 0.226, -0.15],
        [0.05, 0.226, -0.15],
        [0.12, 0.222, -0.112],
      ],
      [0.0045, 0.0045],
      ink.metal(1.1),
      { ...steel, seg: 6, sub: 4 },
    )
  } else if (c === 'half') {
    k.to('chest', 'cape')
    sheet(k, 0.52, 2.7, 4.95, tone, { w: 0.245, flare: 0.055, seg: 22 })
    k.to('armL').loft(
      [
        { y: -0.16, w: 0.1, d: 0.105 },
        { y: -0.06, w: 0.1, d: 0.108 },
        { y: 0.03, w: 0.088, d: 0.096 },
        { y: 0.088, w: 0.04, d: 0.055 },
      ],
      {
        color: tone,
        ...cloth,
        seg: 20,
        open: [3.0, 6.5],
        thick: 0.01,
        bump: (a, y) => Math.sin(a * 6 + y * 20) * 0.005,
      },
    )
    k.to('chest').sweep(
      [
        [-0.15, 0.255, -0.06],
        [-0.02, 0.215, -0.13],
        [0.11, 0.255, -0.07],
        [0.09, 0.28, 0.06],
        [-0.1, 0.27, 0.09],
      ],
      [0.02, 0.022, 0.02],
      ink.cape(0.9),
      { ...cloth, seg: 8, flat: 0.5 },
    )
  } else if (c === 'tattered') {
    k.to('chest', 'cape')
    const n = k.lite ? 4 : 8
    for (let i = 0; i < n; i++) {
      const a = 1.85 + (i / n) * 2.58,
        w = 2.58 / n
      sheet(
        k,
        0.2 + ((i * 7) % 5) * 0.085,
        a - (i % 2) * 0.03,
        a + w + 0.05,
        (x, y) => ink.cape((y < 0.5 ? 0.82 : 0.96) + Math.sin(x * 11) * 0.1),
        { w: 0.238 + (i % 2) * 0.004, flare: 0.06, seg: 5 },
      )
    }
    k.to('chest').sweep(
      [
        [-0.14, 0.25, -0.07],
        [0, 0.205, -0.14],
        [0.14, 0.25, -0.07],
        [0.1, 0.28, 0.07],
        [-0.1, 0.28, 0.07],
      ],
      [0.026, 0.03, 0.026],
      ink.cape(0.88),
      { ...cloth, seg: 9, flat: 0.55 },
    )
  } else if (c === 'poncho') {
    k.to('chest', 'mantle').loft(
      [
        { y: 0.93, w: 0.315, d: 0.225, z: 0.005 },
        { y: 1.1, w: 0.31, d: 0.205, n: 2.1 },
        { y: 1.28, w: 0.3, d: 0.184, n: 2.2 },
        { y: 1.4, w: 0.282, d: 0.16, n: 2.2 },
        { y: 1.462, w: 0.252, d: 0.138, n: 2.1 },
        { y: 1.495, w: 0.165, d: 0.112 },
        { y: 1.518, w: 0.1, d: 0.094, z: 0.006 },
      ],
      {
        color: (a, y) => ((y > 1.0 && y < 1.03) || (y > 0.965 && y < 0.98) ? ink.accent(0.95) : tone(a, y)),
        ...cloth,
        open: [0, 6.2831],
        seg: 40,
        sub: 4,
        thick: 0.01,
        bump: (a, y) => (Math.sin(a * 7) * 0.012 + Math.cos(a * 2) * 0.01) * (1.5 - y),
      },
    )
    k.to('chest').sweep(
      Array.from({ length: 9 }, (_, i): P3 => {
        const a = (i / 8) * 6.283
        return [Math.sin(a) * 0.098, 0.285 - Math.cos(a) * 0.014, -Math.cos(a) * 0.092 + 0.006]
      }),
      [0.026, 0.028, 0.026],
      ink.cape(0.86),
      { ...cloth, seg: 9 },
    )
  } else if (c === 'kama') {
    k.to('hips', 'skirt').loft(
      [
        { y: 0.42, w: 0.245, d: 0.215, z: 0.01 },
        { y: 0.65, w: 0.216, d: 0.18, z: 0.008 },
        { y: 0.86, w: 0.19, d: 0.15, z: 0.004 },
        { y: 1.02, w: 0.178, d: 0.132 },
      ],
      {
        color: (a, y) => (y < 0.45 ? ink.accent(0.9) : ink.cape(0.97 + Math.sin(a * 10) * 0.05)),
        ...leather,
        rough: 0.75,
        open: [0.85, 5.433],
        hang: true,
        seg: 28,
        sub: 2,
        thick: 0.011,
        bump: (a, y) => Math.sin(a * 7) * 0.008 * (1.02 - y),
      },
    )
  }
}
export function drawPack(k: Kit, l: Look) {
  const p = l.pack
  if (p === 'none') return
  // Packs hang outside the cloth on the back.
  const z = 0.122 + bulk[l.torso] + (l.cape === 'none' || l.cape === 'kama' ? 0 : 0.03)
  k.to('chest')
  for (const q of [-1, 1])
    if (l.torso !== 'trooper' && l.cape === 'none')
      k.to('hips', 'torso').strap(
        surface(bulk[l.torso] + 0.014),
        [
          [q * 2.6, 1.1],
          [q * 1.9, 1.16],
          [q * 1.1, 1.24],
          [q * 0.75, 1.36],
          [q * 0.95, 1.46],
          [q * 2.5, 1.46],
        ],
        0.032,
        ink.trim(),
        leather,
      )
  k.to('chest')
  k.at(0, 0.09, z, 0, 0, 0, () => {
    if (p === 'jetpack') {
      const metal: Finish = { rough: 0.35, metal: 0.5 }
      k.box(ink.primary(0.9), 0, 0, 0.035, 0.12, 0.25, 0.06, { ...metal, bevel: 0.014 }).box(
        ink.accent(),
        0,
        0.05,
        0.068,
        0.07,
        0.09,
        0.02,
        metal,
      )
      for (const q of [-1, 1]) {
        k.loft(
          [
            { y: -0.15, w: 0.028, d: 0.028 },
            { y: -0.11, w: 0.042, d: 0.042 },
            { y: 0.06, w: 0.047, d: 0.047 },
            { y: 0.13, w: 0.04, d: 0.04 },
          ],
          { color: (_a, y) => (y > 0.09 ? ink.accent() : ink.primary()), ...metal, seg: 18, round: [0, 0.9] },
          [q * 0.088, 0, 0.045],
        )
        k.tube(ink.metal(0.7), q * 0.088, -0.165, 0.045, 0.062, 0.04, 0.062, { ...steel, top: 0.36 }).tube(
          0x0b0c0e,
          q * 0.088,
          -0.186,
          0.045,
          0.046,
          0.006,
          0.046,
        )
        k.box(ink.metal(), q * 0.13, -0.02, 0.05, 0.03, 0.1, 0.016, { ...steel, rot: [0, 0, q * 0.25] })
      }
      k.tube(ink.trim(1.2), 0, 0.17, 0.045, 0.05, 0.1, 0.05, { ...metal, top: 0.1 })
    } else if (p === 'rucksack') {
      k.loft(
        [
          { y: -0.17, w: 0.12, d: 0.06, n: 3 },
          { y: 0, w: 0.135, d: 0.078, n: 3 },
          { y: 0.12, w: 0.125, d: 0.07, n: 3 },
        ],
        { color: (a) => ink.trim(1.3 + Math.sin(a * 6) * 0.06), ...cloth, seg: 24, round: [0.4, 0.4] },
        [0, 0, 0.06],
      )
      k.tube(ink.secondary(1.1), 0, 0.19, 0.06, 0.09, 0.3, 0.09, { ...cloth, rot: [0, 0, Math.PI / 2] })
      for (const q of [-1, 1])
        k.box(ink.trim(0.9), q * 0.06, 0.02, 0.138, 0.022, 0.24, 0.01, leather)
          .box(ink.metal(1.1), q * 0.06, -0.02, 0.145, 0.028, 0.022, 0.008, steel)
          .box(ink.trim(1.15), q * 0.15, -0.06, 0.06, 0.05, 0.11, 0.08, { ...leather, bevel: 0.014 })
      k.box(ink.trim(1.15), 0, -0.07, 0.142, 0.1, 0.09, 0.03, { ...leather, bevel: 0.012 })
    } else if (p === 'antenna') {
      k.box(ink.primary(0.85), 0, 0, 0.04, 0.2, 0.22, 0.07, { ...plate, bevel: 0.016 }).box(
        ink.trim(),
        0,
        0.03,
        0.078,
        0.15,
        0.1,
        0.014,
        mat.rubber,
      )
      for (let i = 0; i < 4; i++)
        k.box(
          i === 1 ? ink.accent() : ink.metal(),
          -0.05 + i * 0.033,
          0.03,
          0.088,
          0.018,
          0.07,
          0.008,
          i === 1 ? { glow: 1.2 } : steel,
        )
      k.tube(ink.metal(), 0.085, 0.27, 0.05, 0.012, 0.36, 0.012, steel)
        .tube(ink.metal(), 0.085, 0.52, 0.05, 0.006, 0.2, 0.006, steel)
        .ball(ink.accent(), 0.085, 0.625, 0.05, 0.016, 0.016, 0.016, { glow: 2 })
      k.tube(ink.metal(0.9), -0.08, 0.17, 0.05, 0.09, 0.012, 0.09, { ...steel, rot: [1.1, 0.4, 0] })
    } else if (p === 'tanks') {
      for (const q of [-1, 1]) {
        k.loft(
          [
            { y: -0.14, w: 0.045, d: 0.045 },
            { y: -0.1, w: 0.055, d: 0.055 },
            { y: 0.1, w: 0.055, d: 0.055 },
            { y: 0.14, w: 0.045, d: 0.045 },
          ],
          {
            color: (_a, y) => (Math.abs(y - 0.06) < 0.02 ? ink.accent() : ink.primary(0.95)),
            ...plate,
            seg: 18,
            round: [0.7, 0.7],
          },
          [q * 0.062, 0, 0.055],
        )
        k.tube(ink.metal(), q * 0.062, 0.2, 0.055, 0.026, 0.04, 0.026, steel)
      }
      k.sweep(
        [
          [-0.062, 0.215, 0.055],
          [0, 0.24, 0.055],
          [0.062, 0.215, 0.055],
        ],
        [0.008, 0.008],
        ink.metal(),
        { ...steel, seg: 6 },
      )
        .sweep(
          [
            [0.062, 0.215, 0.055],
            [0.15, 0.24, 0.02],
            [0.17, 0.14, -0.09],
          ],
          [0.009, 0.009],
          0x24272c,
          { ...mat.rubber, seg: 7 },
        )
        .box(ink.trim(), 0, -0.02, 0.06, 0.24, 0.024, 0.125, leather)
    } else if (p === 'quiver') {
      k.at(0, 0, 0.05, 0, 0, -0.42, () => {
        k.loft(
          [
            { y: -0.2, w: 0.035, d: 0.03 },
            { y: 0, w: 0.045, d: 0.038 },
            { y: 0.18, w: 0.055, d: 0.045 },
          ],
          {
            color: (_a, y) => (y > 0.15 ? ink.accent() : ink.trim(1.2)),
            ...leather,
            seg: 16,
            round: [0.5, 0],
          },
        )
        for (let i = 0; i < 5; i++) {
          const x = Math.sin(i * 2.5) * 0.025,
            q = Math.cos(i * 2.5) * 0.02
          k.tube(ink.metal(), x, 0.22, q, 0.008, 0.16, 0.008, steel).box(
            ink.accent(1.1),
            x,
            0.285,
            q,
            0.022,
            0.06,
            0.004,
            cloth,
          )
        }
      })
    }
  })
}
// ---- Weapons ---- The grip is at the origin, the barrel or blade points to -z.
// `sight` is the rear end of the sight line, which runs straight to -z. `eye` is how far the eye stays behind it.
export type Piece = {
  muzzle: P3
  fore?: P3
  stock: number
  sight: P3
  eye: number
  glass?: [number, number, number]
}
export const pieces: Record<Exclude<Tool, 'saber'>, Piece> = {
  rifle: {
    muzzle: [0, 0.062, -0.56],
    fore: [0, 0.018, -0.29],
    stock: 0.3,
    sight: [0, 0.152, -0.015],
    eye: 0.2,
    glass: [0.0215, 0.0215, -0.05],
  },
  pistols: { muzzle: [0, 0.06, -0.27], stock: 0.05, sight: [0, 0.101, 0.02], eye: 0.36 },
  repeater: {
    muzzle: [0, 0.05, -0.72],
    fore: [-0.02, 0.0, -0.34],
    stock: 0.24,
    sight: [0, 0.178, -0.05],
    eye: 0.23,
    glass: [0.031, 0.0225, -0.066],
  },
  sniper: {
    muzzle: [0, 0.07, -0.98],
    fore: [0, 0.022, -0.34],
    stock: 0.36,
    sight: [0, 0.145, 0.045],
    eye: 0.12,
    glass: [0.019, 0.019, 0.02],
  },
  scatter: {
    muzzle: [0, 0.062, -0.46],
    fore: [0, 0.01, -0.28],
    stock: 0.28,
    sight: [0, 0.118, 0.03],
    eye: 0.24,
  },
}
const frame = 0x76818c, // receivers
  dark = 0x2b3037,
  grips = 0x1f2226,
  worn = 0xa4adb6, // edges where the paint is gone
  slit = 0x0d0e11
const st = { rough: 0.44, metal: 0.3 },
  bright = { rough: 0.34, metal: 0.55 },
  // A negative glow marks metal that heats up with the gun, see `body` in avatar.ts.
  hot = { rough: 0.5, metal: 0.35, glow: -1 },
  warm = { rough: 0.5, metal: 0.35, glow: -0.6 }
const forward: [number, number, number] = [Math.PI / 2, 0, 0]
function grip(k: Kit, wood = false) {
  k.at(0, -0.02, 0.012, -0.22, 0, 0, () => {
    k.loft(
      [
        { y: -0.075, w: 0.016, d: 0.026, n: 2.8 },
        { y: 0.0, w: 0.015, d: 0.023, n: 2.8 },
        { y: 0.05, w: 0.015, d: 0.027, n: 2.8 },
      ],
      { color: wood ? ink.trim(1.2) : grips, rough: 0.75, seg: 12, round: [0.3, 0] },
    )
    k.fine(() => {
      for (let i = 0; i < 4; i++)
        k.slab(slit, 0, -0.06 + i * 0.022, 0.001, 0.033, 0.004, 0.034, { rough: 0.9 })
    })
  })
  k.fine(() => k.ring(dark, 0, 0.005, -0.045, 0.024, 0.0038, { ...bright, rot: [0, Math.PI / 2, 0] }))
}
const tubeZ = (
  k: Kit,
  c: number,
  x: number,
  y: number,
  z: number,
  r: number,
  len: number,
  f: Finish = steel,
  sides = 12,
) => k.tube(c, x, y, z, r * 2, len, r * 2, { ...f, sides, rot: forward })
// A tube you can look through.
const hollow = (k: Kit, c: number, y: number, z: number, r: number, len: number, wall = 0.003, seg = 24) =>
  k.loft(
    [
      { y: -len / 2, w: r + wall, d: r + wall },
      { y: len / 2, w: r + wall, d: r + wall },
    ],
    { color: c, ...st, seg, sub: 1, open: [0, 6.2832], thick: wall, hang: true },
    [0, y, z],
    [-Math.PI / 2, 0, 0],
  )
// The same small part on both sides.
const both = (draw: (q: number) => void) => [-1, 1].forEach(draw)
// Rows of slots that show the heat inside.
const vents = (k: Kit, x: number, y: number, z: number, n: number, gap: number, h: number, d: number) =>
  k.fine(() =>
    both((q) => {
      for (let i = 0; i < n; i++) k.slab(slit, q * x, y, z - i * gap, 0.004, h, d, hot)
    }),
  )
const rail = (k: Kit, y: number, z: number, len: number, w = 0.02) => {
  k.box(dark, 0, y, z, w, 0.008, len, st)
  k.fine(() => {
    for (let i = 0; i < len / 0.024 - 1; i++)
      k.slab(0x3b424b, 0, y + 0.005, z + len / 2 - 0.018 - i * 0.024, w + 0.002, 0.005, 0.011, st)
  })
}
// Thin lines: seams are dark, worn corners are bare metal.
const line = (k: Kit, c: number, x: number, y: number, z: number, h: number, d: number) =>
  k.fine(() => both((q) => k.slab(c, q * x, y, z, 0.0016, h, d, bright)))
export function drawGun(k: Kit, tool: Exclude<Tool, 'saber'>) {
  grip(k, tool === 'pistols' || tool === 'sniper')
  if (tool === 'rifle') {
    k.box(dark, 0, 0.038, -0.05, 0.042, 0.046, 0.25, { ...st, bevel: 0.008 })
      .box(frame, 0, 0.074, -0.05, 0.05, 0.042, 0.28, { ...st, bevel: 0.01 })
      .box(ink.primary(0.9), 0, 0.062, -0.24, 0.056, 0.056, 0.14, { ...plate, bevel: 0.012 })
    line(k, worn, 0.0212, 0.0935, -0.05, 0.0022, 0.24)
    line(k, slit, 0.0252, 0.057, -0.05, 0.002, 0.26)
    line(k, slit, 0.0252, 0.074, -0.1, 0.034, 0.002)
    k.fine(() =>
      k
        .slab(slit, 0.0252, 0.078, -0.045, 0.0016, 0.017, 0.06, { rough: 0.3, metal: 0.6 })
        .slab(worn, 0.0258, 0.078, -0.02, 0.003, 0.012, 0.012, bright)
        .ball(worn, 0.0215, 0.04, 0.03, 0.008, 0.008, 0.004, bright)
        .ball(worn, 0.0215, 0.04, -0.1, 0.008, 0.008, 0.004, bright),
    )
    vents(k, 0.0275, 0.064, -0.195, 3, 0.042, 0.02, 0.026)
    rail(k, 0.099, -0.05, 0.25)
    tubeZ(k, 0x4a525b, 0, 0.062, -0.42, 0.014, 0.24, warm)
    for (let i = 0; i < 4; i++) tubeZ(k, 0x3b424b, 0, 0.062, -0.335 - i * 0.028, 0.0225, 0.011, hot, 9)
    tubeZ(k, 0x6b757f, 0, 0.062, -0.535, 0.022, 0.05, hot)
    k.fine(() => both((q) => k.slab(slit, q * 0.021, 0.062, -0.535, 0.006, 0.01, 0.03, hot)))
    // Stock on two rods
    k.box(dark, 0, 0.066, 0.17, 0.024, 0.02, 0.2, st)
      .box(0x4a525b, 0, 0.034, 0.16, 0.014, 0.014, 0.2, st)
      .box(grips, 0, 0.032, 0.27, 0.036, 0.108, 0.034, { ...mat.rubber, bevel: 0.01 })
    k.box(dark, 0, -0.03, -0.13, 0.034, 0.1, 0.055, { ...st, rot: [0.18, 0, 0] })
    both((q) =>
      k
        .slab(ink.accent(), q * 0.0178, -0.026, -0.13, 0.002, 0.05, 0.018, { glow: 1.1, rot: [0.18, 0, 0] })
        .slab(ink.accent(), q * 0.0256, 0.088, 0.058, 0.002, 0.007, 0.028, { glow: 1.7 }),
    )
    // Reflex sight
    k.box(dark, 0, 0.115, -0.05, 0.02, 0.026, 0.046, st)
    hollow(k, 0x3b424b, 0.152, -0.05, 0.0225, 0.062)
    k.fine(() =>
      k.tube(worn, 0.027, 0.152, -0.05, 0.014, 0.008, 0.014, { ...bright, rot: [0, 0, Math.PI / 2] }),
    )
  } else if (tool === 'pistols') {
    k.box(dark, 0, 0.036, -0.03, 0.028, 0.03, 0.12, { ...st, bevel: 0.007 })
      .box(frame, 0, 0.066, -0.05, 0.034, 0.038, 0.15, { ...st, bevel: 0.009 })
      .box(ink.metal(0.9), 0, 0.064, -0.135, 0.038, 0.034, 0.036, { ...bright, bevel: 0.008 })
    line(k, worn, 0.0146, 0.083, -0.05, 0.002, 0.12)
    line(k, slit, 0.0172, 0.052, -0.05, 0.002, 0.13)
    vents(k, 0.0165, 0.068, -0.035, 3, 0.016, 0.016, 0.006)
    tubeZ(k, 0x4a525b, 0, 0.06, -0.2, 0.0115, 0.12, warm)
    tubeZ(k, 0x6b757f, 0, 0.06, -0.25, 0.018, 0.034, hot)
    for (let i = 0; i < 3; i++) tubeZ(k, 0x3b424b, 0, 0.06, -0.165 - i * 0.02, 0.016, 0.008, hot, 8)
    k.box(ink.accent(), 0, 0.03, -0.085, 0.02, 0.016, 0.04, { glow: 0.9 })
    // Open sights: two posts behind, one in front, all just below the line.
    k.fine(() => {
      both((q) =>
        k
          .box(dark, q * 0.0105, 0.094, 0.018, 0.008, 0.017, 0.012, { ...st, bevel: 0.0015 })
          .ball(ink.accent(), q * 0.0105, 0.0965, 0.0245, 0.0042, 0.0042, 0.002, { glow: 2 }),
      )
      k.slab(dark, 0, 0.0835, -0.25, 0.005, 0.02, 0.014, st).ball(
        ink.accent(),
        0,
        0.0915,
        -0.2425,
        0.004,
        0.004,
        0.002,
        { glow: 2.2 },
      )
    })
  } else if (tool === 'repeater') {
    k.box(dark, 0, 0.034, -0.08, 0.078, 0.066, 0.34, { ...st, bevel: 0.014 })
      .box(frame, 0, 0.078, -0.08, 0.085, 0.05, 0.33, { ...st, bevel: 0.014 })
      .box(ink.primary(0.85), 0, 0.108, -0.13, 0.058, 0.026, 0.2, { ...plate, bevel: 0.009 })
    line(k, worn, 0.0365, 0.0995, -0.08, 0.0025, 0.28)
    line(k, slit, 0.0427, 0.055, -0.08, 0.0025, 0.3)
    line(k, slit, 0.0427, 0.078, -0.02, 0.04, 0.0025)
    vents(k, 0.0415, 0.08, -0.07, 5, 0.032, 0.026, 0.015)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * 6.283 + 0.5
      tubeZ(k, 0x4a525b, Math.sin(a) * 0.024, 0.05 + Math.cos(a) * 0.024, -0.46, 0.012, 0.46, warm, 8)
    }
    tubeZ(k, 0x3b424b, 0, 0.05, -0.28, 0.047, 0.05, st, 16)
    for (const z of [-0.46, -0.67]) tubeZ(k, 0x6b757f, 0, 0.05, z, 0.045, 0.03, hot, 16)
    tubeZ(k, ink.metal(0.9), 0.075, 0.03, -0.1, 0.055, 0.12, bright, 16).tube(
      ink.accent(),
      0.075,
      0.03,
      -0.165,
      0.06,
      0.008,
      0.06,
      { glow: 1.2, rot: forward },
    )
    k.box(dark, 0, 0.03, 0.16, 0.04, 0.056, 0.16, st)
      .box(grips, 0, 0.01, 0.235, 0.045, 0.13, 0.03, { ...mat.rubber, bevel: 0.01 })
      .tube(grips, -0.02, -0.03, -0.34, 0.03, 0.1, 0.03, mat.rubber)
      .slab(ink.accent(), -0.0432, 0.09, 0.04, 0.002, 0.008, 0.03, { glow: 1.7 })
    // Open holo frame
    k.box(dark, 0, 0.128, -0.066, 0.034, 0.02, 0.05, st).box(
      0x3b424b,
      0,
      0.1505,
      -0.066,
      0.07,
      0.007,
      0.022,
      st,
    )
    both((q) => k.box(0x3b424b, q * 0.0335, 0.177, -0.066, 0.0045, 0.05, 0.018, { ...st, bevel: 0.0015 }))
    k.box(0x3b424b, 0, 0.2035, -0.066, 0.07, 0.0045, 0.018, { ...st, bevel: 0.0015 })
  } else if (tool === 'sniper') {
    k.box(dark, 0, 0.036, -0.08, 0.038, 0.036, 0.34, { ...st, bevel: 0.008 })
      .box(frame, 0, 0.068, -0.08, 0.042, 0.036, 0.36, { ...st, bevel: 0.009 })
      .loft(
        [
          { y: -0.14, w: 0.018, d: 0.05, n: 2.6 },
          { y: 0.02, w: 0.018, d: 0.034, n: 2.6 },
          { y: 0.14, w: 0.014, d: 0.024, n: 2.6 },
        ],
        { color: ink.trim(1.3), ...leather, seg: 14, round: [0.2, 0.2] },
        [0, 0.028, 0.22],
        [-Math.PI / 2, 0, 0],
      )
    line(k, worn, 0.0182, 0.0845, -0.08, 0.002, 0.3)
    line(k, slit, 0.0212, 0.052, -0.08, 0.002, 0.33)
    vents(k, 0.0205, 0.07, -0.14, 4, 0.026, 0.014, 0.012)
    k.box(ink.trim(1.3), 0, 0.03, -0.32, 0.036, 0.032, 0.22, { ...leather, bevel: 0.01 })
    tubeZ(k, 0x4a525b, 0, 0.07, -0.62, 0.0115, 0.66, warm)
    tubeZ(k, 0x6b757f, 0, 0.07, -0.93, 0.019, 0.1, hot).box(0x3b424b, 0, 0.07, -0.94, 0.054, 0.014, 0.03, hot)
    for (let i = 0; i < 3; i++) tubeZ(k, ink.metal(0.9), 0, 0.07, -0.48 - i * 0.12, 0.016, 0.02, bright)
    hollow(k, 0x3b424b, 0.145, -0.075, 0.02, 0.24)
    hollow(k, dark, 0.145, -0.21, 0.026, 0.05)
    hollow(k, dark, 0.145, 0.035, 0.0225, 0.022)
    k.tube(worn, 0, 0.172, -0.07, 0.018, 0.012, 0.018, bright)
      .box(dark, 0, 0.105, -0.12, 0.016, 0.04, 0.03, st)
      .box(dark, 0, 0.105, -0.03, 0.016, 0.04, 0.03, st)
    k.tube(ink.metal(1.1), 0.04, 0.06, -0.02, 0.01, 0.05, 0.01, { ...bright, rot: [0, 0, Math.PI / 2] }).box(
      ink.accent(),
      -0.0215,
      0.07,
      -0.03,
      0.003,
      0.01,
      0.08,
      { glow: 1.4 },
    )
  } else {
    k.box(dark, 0, 0.034, -0.05, 0.05, 0.05, 0.22, { ...st, bevel: 0.01 }).box(
      frame,
      0,
      0.07,
      -0.045,
      0.056,
      0.04,
      0.21,
      { ...st, bevel: 0.011 },
    )
    line(k, worn, 0.0235, 0.088, -0.045, 0.0022, 0.17)
    line(k, slit, 0.0282, 0.052, -0.045, 0.002, 0.2)
    both((q) => {
      tubeZ(k, 0x4a525b, q * 0.019, 0.066, -0.3, 0.0175, 0.32, warm).tube(
        0x6b757f,
        q * 0.019,
        0.066,
        -0.45,
        0.043,
        0.024,
        0.043,
        { ...hot, rot: forward },
      )
      k.slab(slit, q * 0.027, 0.074, -0.1, 0.004, 0.018, 0.04, hot)
    })
    k.loft(
      [
        { y: -0.08, w: 0.03, d: 0.026, n: 2.6 },
        { y: 0, w: 0.034, d: 0.03, n: 2.6 },
        { y: 0.08, w: 0.03, d: 0.026, n: 2.6 },
      ],
      {
        color: ink.trim(1.3),
        ...leather,
        seg: 14,
        round: [0.3, 0.3],
        bump: (_a, y) => Math.sin(y * 220) * 0.0015,
      },
      [0, 0.022, -0.28],
      [-Math.PI / 2, 0, 0],
    )
    k.loft(
      [
        { y: -0.12, w: 0.019, d: 0.054, n: 2.6 },
        { y: 0.1, w: 0.016, d: 0.03, n: 2.6 },
      ],
      { color: ink.trim(1.3), ...leather, seg: 14, round: [0.2, 0.2] },
      [0, 0.022, 0.18],
      [-Math.PI / 2, 0, 0],
    )
    for (let i = 0; i < 4; i++)
      k.tube(ink.accent(), -0.034, 0.05, 0.02 - i * 0.03, 0.016, 0.016, 0.016, {
        ...plate,
        rot: [0, 0, Math.PI / 2],
      })
    k.slab(ink.accent(), 0.0288, 0.08, 0.03, 0.002, 0.007, 0.024, { glow: 1.6 })
    // Ring behind, bright bead in front
    k.box(dark, 0, 0.096, 0.02, 0.012, 0.012, 0.016, st)
    hollow(k, dark, 0.118, 0.02, 0.0155, 0.01, 0.0026, 18)
    k.box(dark, 0, 0.094, -0.44, 0.005, 0.03, 0.012, { ...st, bevel: 0.001 }).ball(
      ink.accent(),
      0,
      0.1115,
      -0.434,
      0.0055,
      0.0055,
      0.0055,
      { glow: 2.4 },
    )
  }
}
// Blades of a hilt: start, direction and length, all in weapon space.
export type Edge = { at: P3; dir: P3; len: number; r: number }
const main = (z: number, len = 0.96): Edge => ({ at: [0, 0, z], dir: [0, 0, -1], len, r: 0.019 })
export const edges: Record<Look['hilt'], Edge[]> = {
  classic: [main(-0.15)],
  claw: [main(-0.17)],
  crossguard: [
    main(-0.16),
    { at: [0.05, 0, -0.145], dir: [1, 0, 0], len: 0.13, r: 0.013 },
    { at: [-0.05, 0, -0.145], dir: [-1, 0, 0], len: 0.13, r: 0.013 },
  ],
  curved: [{ at: [0, 0.022, -0.155], dir: [0, 0.1, -0.995], len: 0.96, r: 0.018 }],
  staff: [main(-0.27, 0.9), { at: [0, 0, 0.27], dir: [0, 0, 1], len: 0.9, r: 0.019 }],
  twin: [main(-0.13, 0.84)],
}
export function drawHilt(k: Kit, hilt: Look['hilt']) {
  const m: Finish = { rough: 0.24, metal: 0.9 }
  const body = (z: number, len: number, r = 0.0175) => tubeZ(k, ink.metal(1.05), 0, 0, z, r, len, m, 12)
  const ribs = (z: number, n: number, r = 0.0195) => {
    for (let i = 0; i < n; i++) tubeZ(k, 0x16181b, 0, 0, z + i * 0.016, r, 0.009, mat.rubber, 9)
  }
  const button = (z: number) =>
    k.box(ink.accent(), 0, 0.02, z, 0.01, 0.008, 0.016, { rough: 0.3, glow: 0.5, bevel: 0.002 })
  if (hilt === 'classic') {
    body(0, 0.26)
    ribs(0.02, 6)
    tubeZ(k, ink.trim(1.2), 0, 0, -0.055, 0.021, 0.05, m)
    tubeZ(k, ink.metal(1.2), 0, 0, -0.135, 0.023, 0.03, m, 12)
    tubeZ(k, 0x16181b, 0, 0, -0.105, 0.014, 0.03, m)
    tubeZ(k, ink.metal(0.8), 0, 0, 0.135, 0.021, 0.022, m, 12).ring(ink.metal(), 0, 0, 0.156, 0.011, 0.003, {
      ...m,
      rot: [0, Math.PI / 2, 0],
    })
    button(-0.06)
  } else if (hilt === 'claw') {
    body(0.01, 0.27, 0.019)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283
      k.box(0x121316, Math.sin(a) * 0.02, Math.cos(a) * 0.02, 0.06, 0.007, 0.007, 0.13, {
        ...mat.rubber,
        rot: [0, 0, -a],
      })
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * 6.283
      k.sweep(
        [
          [Math.sin(a) * 0.02, Math.cos(a) * 0.02, -0.1],
          [Math.sin(a) * 0.033, Math.cos(a) * 0.033, -0.15],
          [Math.sin(a) * 0.024, Math.cos(a) * 0.024, -0.2],
        ],
        [0.006, 0.007, 0.002],
        ink.metal(1.1),
        { ...m, seg: 6 },
      )
    }
    k.box(ink.trim(1.2), 0, 0.02, -0.05, 0.016, 0.014, 0.06, { ...m, bevel: 0.004 })
    button(-0.03)
  } else if (hilt === 'crossguard') {
    body(0.02, 0.3, 0.018)
    k.box(ink.trim(1.1), 0, 0, -0.14, 0.1, 0.032, 0.036, { rough: 0.45, metal: 0.6, bevel: 0.008 }).box(
      ink.metal(),
      0,
      0,
      -0.12,
      0.05,
      0.044,
      0.05,
      { ...m, bevel: 0.01 },
    )
    ribs(0.0, 8, 0.0205)
    k.sweep(
      [
        [0.018, 0.012, 0.1],
        [0.026, 0.01, 0.0],
        [0.016, 0.014, -0.1],
      ],
      [0.004, 0.004],
      ink.accent(0.9),
      { ...mat.rubber, seg: 5 },
    )
  } else if (hilt === 'curved') {
    k.sweep(
      [
        [0, 0.026, -0.15],
        [0, 0.004, -0.06],
        [0, -0.004, 0.04],
        [0, 0.014, 0.15],
      ],
      [0.0185, 0.0175, 0.0185, 0.021],
      (t) => (t > 0.35 && t < 0.75 && Math.floor(t * 40) % 2 ? 0x16181b : ink.metal(1.05)),
      { ...m, seg: 14, sub: 8, up: [1, 0, 0] },
    )
    tubeZ(k, ink.accent(0.9), 0, 0.022, -0.14, 0.023, 0.014, m)
    button(-0.05)
  } else if (hilt === 'staff') {
    body(0, 0.52, 0.018)
    for (const q of [-1, 1]) {
      for (let i = 0; i < 6; i++) tubeZ(k, 0x16181b, 0, 0, q * (0.07 + i * 0.016), 0.02, 0.009, mat.rubber, 9)
      tubeZ(k, ink.trim(1.1), 0, 0, q * 0.2, 0.022, 0.03, m)
      tubeZ(k, ink.metal(1.2), 0, 0, q * 0.255, 0.024, 0.03, m, 12)
    }
    tubeZ(k, ink.accent(), 0, 0, 0, 0.021, 0.03, m)
    button(-0.03)
  } else {
    body(0, 0.22, 0.016)
    tubeZ(k, ink.trim(1.2), 0, 0, 0.03, 0.019, 0.1, leather)
    k.ring(ink.accent(), 0, 0, -0.08, 0.02, 0.003, m)
    tubeZ(k, ink.metal(1.2), 0, 0, -0.12, 0.02, 0.024, m)
    button(-0.045)
  }
}
