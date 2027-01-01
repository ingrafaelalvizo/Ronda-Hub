// Parts every cabin shares: stencils, monitors, lamps and the crew's furniture.
import * as T from 'three'
import { rng } from '../common/net'
import type { Clay, Finish } from './clay'
import { deck as f } from './ground'
import { layoutOf } from './layout'
import { sweep } from './sculpt'

export const steel: Finish = { metal: 0.6, rough: 0.45 },
  plate: Finish = { metal: 0.25, rough: 0.6 },
  soft: Finish = { rough: 0.9 }
const { pad } = layoutOf(0)
export const dark = 0x22262c,
  grey = 0x5c626b,
  hazard = 0xd9a02e,
  amber = 0xff9a3c,
  soot = 0x16171a
export const along: [number, number, number] = [Math.PI / 2, 0, 0] // tubes that lie fore and aft
export type P3 = [number, number, number]
const mix = new T.Color()
export const tone = (hex: number, k: number) => mix.setHex(hex).multiplyScalar(k).getHex()
// Block letters, five rows of three. Numbers and the few letters the yard stencils.
const font: Record<string, string> = {
  0: '111101101101111',
  1: '010110010010111',
  2: '111001111100111',
  3: '111001111001111',
  4: '101101111001001',
  5: '111100111001111',
  6: '111100111101111',
  7: '111001010010010',
  8: '111101111101111',
  9: '111101111001111',
  G: '111100101101111',
  K: '101110100110101',
  A: '010101111101101',
  E: '111100110100111',
  T: '111010010010010',
  L: '100100100100111',
  X: '101101010101101',
  Y: '101101010010010',
  '-': '000000111000000',
  '!': '010010010000010',
}
// Stencil on a plane of the current frame: text runs along x and faces +z.
export function stencil(
  c: Clay,
  text: string,
  x: number,
  y: number,
  z: number,
  size: number,
  color: number,
  o: Finish = soft,
) {
  const u = size / 5,
    from = x - ((text.length * 4 - 1) * u) / 2
  ;[...text].forEach((ch, k) =>
    [...(font[ch] ?? '')].forEach(
      (b, i) =>
        b === '1' &&
        c.box(color, from + (k * 4 + (i % 3) + 0.5) * u, y + (2 - Math.floor(i / 3)) * u, z, u, u, 0.012, {
          bevel: 0,
          ...o,
        }),
    ),
  )
}
// Warning tape along x.
export function tape(c: Clay, x: number, y: number, z: number, long: number, tall: number, d = 0.02) {
  const n = Math.max(3, Math.round(long / (tall * 1.1)))
  for (let i = 0; i < n; i++)
    c.box(i % 2 ? soot : hazard, x - long / 2 + ((i + 0.5) * long) / n, y, z, long / n + 0.004, tall, d, {
      ...soft,
      bevel: 0,
    })
}
export const wall = 0x858070,
  low = 0x4a4f55,
  iron = 0x474c54
// A glass tube monitor. It faces +z of the current frame.
export function crt(
  c: Clay,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  kind: 'text' | 'graph' | 'radar' | 'off',
  color = 0x55ff8c,
  seed = 1,
) {
  const r = rng(seed * 71 + 5),
    flat: Finish = { bevel: 0, glow: 1.05 }
  c.at(x, y, z, 0, 0, 0, () => {
    c.box(0x4b4a42, 0, 0, -0.13, w + 0.14, h + 0.13, 0.26, { ...plate, bevel: 0.04 })
    c.box(0x35342f, 0, 0, -0.32, w * 0.72, h * 0.72, 0.2, { ...plate, bevel: 0.06 })
    c.box(0x0b0c0c, 0, 0, 0.004, w + 0.03, h + 0.03, 0.02, { rough: 0.3, bevel: 0.01 })
    c.box(kind === 'off' ? 0x07090a : tone(color, 0.045), 0, 0, 0.014, w, h, 0.02, {
      glow: kind === 'off' ? 0 : 1,
      rough: 0.15,
      bevel: 0.02,
    })
    c.box(0x8a3a20, w / 2 - 0.03, -h / 2 - 0.035, 0.006, 0.03, 0.02, 0.02, { glow: 1.4, bevel: 0 })
    const ink = (k: number) => tone(color, k)
    if (kind === 'text') {
      const n = Math.floor(h / 0.045)
      for (let i = 0; i < n; i++) {
        let u = -w / 2 + 0.04 + (i % 5 && r() < 0.3 ? 0.06 : 0)
        const end = w / 2 - 0.04 - r() * w * 0.55
        while (u < end) {
          const l = 0.025 + r() * 0.085
          c.box(ink(i % 7 ? 0.42 : 0.9), u + l / 2, h / 2 - 0.035 - i * 0.043, 0.026, l, 0.017, 0.004, flat)
          u += l + 0.016
        }
      }
    } else if (kind === 'graph') {
      for (let i = 0; i < 5; i++)
        c.box(ink(0.14), 0, -h / 2 + 0.05 + (i * (h - 0.1)) / 4, 0.025, w - 0.06, 0.006, 0.003, flat)
      const n = Math.floor(w / 0.035)
      let v = 0.5
      for (let i = 0; i < n; i++) {
        v = Math.max(0.1, Math.min(0.95, v + (r() - 0.5) * 0.34))
        c.box(
          ink(0.75),
          -w / 2 + 0.03 + i * 0.035,
          -h / 2 + 0.03 + ((h - 0.08) * v) / 2,
          0.027,
          0.018,
          (h - 0.08) * v,
          0.004,
          flat,
        )
      }
    } else if (kind === 'radar') {
      const q = Math.min(w, h) / 2
      for (const k of [0.9, 0.6, 0.3]) c.ring(ink(0.4), 0, 0, 0.026, q * k, 0.005, { glow: 1 })
      c.box(ink(0.25), 0, 0, 0.026, q * 1.8, 0.006, 0.004, flat).box(
        ink(0.25),
        0,
        0,
        0.026,
        0.006,
        q * 1.8,
        0.004,
        flat,
      )
      c.box(ink(0.9), q * 0.25, q * 0.25, 0.028, q * 0.74, 0.008, 0.004, { ...flat, rot: [0, 0, 0.785] })
      for (let i = 0; i < 4; i++)
        c.box(ink(1), (r() - 0.5) * q * 1.3, (r() - 0.5) * q * 1.3, 0.029, 0.018, 0.018, 0.004, flat)
    }
  })
}
// A caged work light.
export const cage = (c: Clay, x: number, y: number, z: number, color = amber, glow = 2.6) =>
  c.at(x, y, z, 0, 0, 0, () => {
    c.tube(iron, 0, 0.08, 0, 0.16, 0.05, 0.16, steel).tube(color, 0, 0, 0, 0.09, 0.13, 0.09, {
      glow,
      sides: 10,
    })
    for (let i = 0; i < 4; i++)
      c.box(dark, Math.cos(i * 1.571) * 0.07, -0.01, Math.sin(i * 1.571) * 0.07, 0.012, 0.17, 0.012, steel)
    c.ring(dark, 0, -0.07, 0, 0.065, 0.008, { ...steel, rot: along })
  })
export const cable = (c: Clay, points: P3[], t = 0.018, color = 0x15161a) =>
  sweep(c, points, [t, t], color, { rough: 0.8, seg: 5, sub: 4 })
export const sign = (
  c: Clay,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  color: number,
  turn = 0,
) => c.box(color, x, y, z, w, h, 0.006, { ...soft, bevel: 0, rot: [0, 0, turn] })

// Furniture every cabin shares. Written at its place in the classic one.
export const worn =
  (r: () => number) =>
  (hex: number, k = 1) =>
    tone(hex, k * (0.72 + r() * 0.34))
export function pilotSeat(c: Clay) {
  // Pilot seat: cracked leather, tape and a harness.
  const hide = 0x3a2a22
  c.box(hide, 0, f + 0.52, -6.75, 0.62, 0.16, 0.6, { ...soft, bevel: 0.06 })
  c.box(hide, 0, f + 1.02, -6.42, 0.6, 1.0, 0.13, { ...soft, bevel: 0.05, rot: [0.12, 0, 0] })
  c.box(tone(hide, 1.25), 0, f + 1.55, -6.36, 0.34, 0.2, 0.12, { ...soft, bevel: 0.05 })
  c.box(iron, 0, f + 1.0, -6.33, 0.44, 0.9, 0.05, { ...steel, rot: [0.12, 0, 0] })
  for (let i = 0; i < 4; i++)
    c.box(tone(hide, 0.7), 0, f + 0.72 + i * 0.2, -6.5 + i * 0.024, 0.5, 0.014, 0.02, {
      ...soft,
      rot: [0.12, 0, 0],
    })
  for (const s of [-1, 1]) {
    c.box(iron, s * 0.36, f + 0.72, -6.72, 0.07, 0.06, 0.5, steel).box(
      0x1a1a1c,
      s * 0.36,
      f + 0.77,
      -6.74,
      0.1,
      0.05,
      0.42,
      { ...soft, bevel: 0.02 },
    )
    c.box(0x8a7a50, s * 0.16, f + 1.06, -6.5, 0.05, 0.8, 0.015, { ...soft, rot: [0.12, 0, s * 0.06] })
  }
  c.box(0x9a9a94, 0.17, f + 0.86, -6.505, 0.2, 0.07, 0.014, { ...soft, rot: [0.12, 0, 0.5] })
  c.tube(grey, 0, f + 0.24, -6.7, 0.2, 0.48, 0.2, steel).tube(iron, 0, f + 0.04, -6.7, 0.7, 0.05, 0.7, steel)
}
export function starTable(c: Clay, r: () => number) {
  const grimy = worn(r)
  // ---- Star map table ----
  c.tube(0x2b2f35, 0, f + 0.4, -3.4, 1.5, 0.8, 1.5, { ...plate, sides: 8 })
  for (let i = 0; i < 8; i++)
    c.at(0, f + 0.4, -3.4, 0, (i * Math.PI) / 4 + Math.PI / 8, 0, () => {
      c.box(grimy(wall, 0.85), 0, 0, 0.7, 0.46, 0.62, 0.04, { ...plate, bevel: 0.02 })
      if (i % 2) for (let k = 0; k < 4; k++) c.box(soot, 0, -0.16 + k * 0.08, 0.725, 0.28, 0.03, 0.01, soft)
      else c.box(0xa8481f, 0, 0.2, 0.725, 0.3, 0.06, 0.01, soft)
      c.box(amber, 0, 0.38, 0.79, 0.1, 0.02, 0.02, { glow: 1.5, bevel: 0 })
    })
  c.tube(iron, 0, f + 0.8, -3.4, 1.86, 0.1, 1.86, { ...steel, sides: 8 })
  c.tube(0x1a5b78, 0, f + 0.855, -3.4, 1.34, 0.03, 1.34, { glow: 0.7, sides: 24 })
  for (const k of [0.3, 0.52]) c.ring(0x4fd6ff, 0, f + 0.872, -3.4, k, 0.006, { glow: 1.4, rot: along })
  cable(
    c,
    [
      [0.5, f + 0.5, -2.85],
      [0.9, f + 0.06, -2.5],
      [1.5, f + 0.05, -2.1],
      [2.7, f + 0.07, -1.5],
      [3, f + 0.3, -1.3],
    ],
    0.03,
  )
}
export function weaponBench(c: Clay, r: () => number) {
  // ---- Weapon bench ----
  c.box(0x54402c, -3.08, f + 0.88, 1.2, 0.95, 0.1, 2.4, soft)
  c.box(0x3a3e44, -3.08, f + 0.935, 1.2, 0.9, 0.012, 2.3, { metal: 0.6, rough: 0.5 })
  for (const z of [0.1, 2.3]) c.box(iron, -3.08, f + 0.42, z, 0.85, 0.84, 0.08, steel)
  for (const [z, h, k] of [
    [0.5, 0.52, 0x4a5238],
    [1.15, 0.38, 0x5e3a22],
    [1.85, 0.6, 0x3d4148],
  ]) {
    c.box(k, -3.18, f + h / 2 + 0.02, z, 0.58, h, 0.56, { ...plate, bevel: 0.03 })
    c.box(tone(k, 0.6), -2.885, f + h / 2 + 0.02, z, 0.02, h * 0.3, 0.4, soft)
    c.box(0x8d929a, -2.88, f + h - 0.06, z, 0.03, 0.06, 0.1, steel)
  }
  c.box(iron, -3.52, f + 1.72, 1.2, 0.05, 1.2, 2.3, steel)
  for (let i = 0; i < 70; i++)
    c.box(0x1a1c20, -3.492, f + 1.25 + (i % 7) * 0.15, 0.2 + Math.floor(i / 7) * 0.22, 0.005, 0.03, 0.03, {
      bevel: 0,
    })
  for (let i = 0; i < 7; i++) {
    const z = 0.3 + i * 0.29
    c.limb(
      [0xa8481f, 0x8d929a, 0x3c5f7d][i % 3],
      [-3.44, f + 2.15, z],
      [-3.44, f + 1.75 - (i % 2) * 0.12, z],
      0.022,
      0.03,
      steel,
    )
    c.box(0x8d929a, -3.43, f + 1.68 - (i % 2) * 0.12, z, 0.04, 0.12, 0.09, steel)
  }
  c.box(0x8a2f22, -2.95, f + 1.01, 0.4, 0.34, 0.16, 0.3, { ...steel, bevel: 0.02 }).box(
    0x8d929a,
    -2.95,
    f + 1.12,
    0.4,
    0.04,
    0.03,
    0.2,
    steel,
  )
  c.tube(0x67d8ff, -3.15, f + 1.05, 2.05, 0.14, 0.22, 0.14, { glow: 1.1 }).tube(
    iron,
    -3.15,
    f + 1.17,
    2.05,
    0.16,
    0.05,
    0.16,
    steel,
  )
  c.tube(0x74ff9c, -3.35, f + 1.02, 1.85, 0.1, 0.16, 0.1, { glow: 0.9 }).tube(
    iron,
    -3.35,
    f + 1.11,
    1.85,
    0.12,
    0.04,
    0.12,
    steel,
  )
  c.box(0x3c4046, -2.95, f + 0.99, 1.35, 0.2, 0.1, 0.5, { ...steel, bevel: 0.02 }).tube(
    0x26292e,
    -2.95,
    f + 1.02,
    1.0,
    0.05,
    0.36,
    0.05,
    { ...steel, rot: along },
  )
  for (let i = 0; i < 9; i++)
    c.box(0x9aa0a8, -2.75 - r() * 0.5, f + 0.95, 0.7 + r() * 1.3, 0.03, 0.02, 0.03 + r() * 0.05, {
      ...steel,
      bevel: 0.004,
      rot: [0, r() * 3, 0],
    })
  c.limb(grey, [-3.4, f + 0.95, 0.5], [-3.1, f + 1.75, 0.8], 0.025, 0.022, steel)
  c.cone(0xa8481f, -3.02, f + 1.72, 0.86, 0.26, 0.2, 0.26, { ...plate, rot: [0.3, 0, -0.5] }).ball(
    0xffb968,
    -3.0,
    f + 1.66,
    0.88,
    0.1,
    0.1,
    0.1,
    { glow: 2.4 },
  )
}
export function commsBank(c: Clay, r: () => number) {
  const grimy = worn(r)
  // ---- Comms: a bank of tubes ----
  c.box(0x2e3339, 3.2, f + 0.55, -1.2, 0.75, 1.1, 1.95, { ...plate, bevel: 0.07 })
  c.at(2.81, f + 0.5, -1.2, 0, -Math.PI / 2, 0, () => {
    for (const x of [-0.6, 0, 0.6])
      c.box(grimy(wall, 0.9), x, 0, 0, 0.56, 0.84, 0.04, { ...plate, bevel: 0.02 })
    for (let i = 0; i < 6; i++) c.box(soot, 0.6, -0.24 + i * 0.08, 0.02, 0.36, 0.035, 0.01, soft)
    c.box(0xa8481f, -0.6, 0.3, 0.02, 0.4, 0.07, 0.012, soft)
  })
  c.at(3.3, f + 1.5, -1.2, 0, -Math.PI / 2, 0, () => {
    crt(c, -0.44, 0.06, 0, 0.84, 0.62, 'radar', 0x55ff8c, 3)
    crt(c, 0.53, 0.17, 0, 0.66, 0.4, 'text', 0x55ff8c, 8)
    crt(c, 0.36, -0.2, 0.04, 0.3, 0.2, 'graph', 0xffa33c, 9)
    crt(c, 0.74, -0.2, 0.03, 0.3, 0.2, 'off', 0x55ff8c, 9)
    crt(c, 0.5, 0.66, -0.04, 0.5, 0.34, 'text', 0xffa33c, 11)
    sign(c, -0.5, -0.33, 0.01, 0.16, 0.05, 0xd8c9a0, 0.05)
  })
  for (let i = 0; i < 30; i++)
    c.box(
      i % 7 ? 0x8d8a7c : [0xff5a47, 0xffc94d][i % 2],
      2.92 + (i % 3) * 0.075,
      f + 1.115,
      -2.05 + Math.floor(i / 3) * 0.1,
      0.05,
      0.03,
      0.065,
      { glow: i % 7 ? 0 : 1.5, bevel: 0.01 },
    )
  c.limb(grey, [3.0, f + 1.1, -0.35], [2.8, f + 1.45, -0.45], 0.013, 0.01, steel).ball(
    dark,
    2.79,
    f + 1.47,
    -0.45,
    0.07,
    0.07,
    0.07,
  )
  cable(
    c,
    [
      [3.1, f + 1.1, -0.3],
      [2.95, f + 0.75, -0.2],
      [3.2, f + 0.3, -0.22],
      [3.5, f + 0.5, -0.1],
    ],
    0.014,
  )
}
export function clonePod(c: Clay) {
  // ---- Clone pod ----
  c.tube(0x33383e, -3, f + 0.15, 4.4, 1.3, 0.3, 1.3, steel).tube(
    0x33383e,
    -3,
    f + 2.35,
    4.4,
    1.3,
    0.34,
    1.3,
    steel,
  )
  c.ring(0xa8481f, -3, f + 0.3, 4.4, 0.6, 0.03, { ...plate, rot: along }).ring(
    iron,
    -3,
    f + 2.2,
    4.4,
    0.6,
    0.04,
    { ...steel, rot: along },
  )
  c.tube(0x2fc49c, -3, f + 0.33, 4.4, 1.0, 0.05, 1.0, { glow: 1.1 })
  for (const s of [-1, 1]) {
    c.box(iron, -3.35, f + 1.2, 4.4 + s * 0.5, 0.12, 2, 0.12, steel)
    c.tube(0x6e4023, -3.4, f + 1.2, 4.4 + s * 0.68, 0.1, 2.3, 0.1, { ...steel, sides: 8 })
  }
  for (let i = 0; i < 5; i++)
    c.box([0x74ff9c, 0xffa33c][+(i > 2)], -2.37, f + 2.35, 4.24 + i * 0.08, 0.02, 0.06, 0.05, {
      glow: 1.5,
      bevel: 0,
    })
  cable(
    c,
    [
      [-3, f + 2.5, 4.4],
      [-2.95, f + 2.9, 4.1],
      [-3.2, f + 3.15, 3.6],
    ],
    0.05,
  )
  cable(
    c,
    [
      [-3.2, f + 2.5, 4.6],
      [-3.3, f + 2.85, 4.9],
      [-3.3, f + 3.1, 5.3],
    ],
    0.035,
    0x5e1f16,
  )
}
export function mixtape(c: Clay) {
  // ---- Mixtape corner ----
  c.box(0x3f2c20, 3.28, f + 0.45, -4.8, 0.55, 0.9, 1.0, { ...soft, bevel: 0.03 })
  c.box(0x23262b, 3.24, f + 1.08, -4.8, 0.45, 0.36, 0.9, { ...plate, bevel: 0.04 })
  c.box(amber, 3.01, f + 0.98, -4.8, 0.02, 0.05, 0.6, { glow: 1.5, bevel: 0.005 })
  for (let i = 0; i < 9; i++)
    c.box(
      tone([0xe8643c, 0x4f7da8, 0xe9c04a, 0x58a06c, 0xb0538a][i % 5], 0.6),
      3.04,
      f + 0.5,
      -5.18 + i * 0.09,
      0.1,
      0.3,
      0.06,
      soft,
    )
}
export function suits(c: Clay) {
  // Two empty suits on hooks by the ramp. They sway in nobody's wind.
  for (const [s, z] of [
    [-1, 6.0],
    [-1, 6.55],
  ])
    c.at(s * 3.42, f + 1.25, z, 0, -s * -1.571, 0, () => {
      c.box(iron, 0, 0.88, -0.08, 0.3, 0.05, 0.05, steel).limb(
        iron,
        [0, 0.86, 0],
        [0, 0.7, 0.02],
        0.014,
        0.014,
        { ...steel, plain: true },
      )
      c.box(0xa34a20, 0, 0.3, 0, 0.42, 0.62, 0.17, { ...soft, bevel: 0.07 }).box(
        0xb9b3a4,
        0,
        0.36,
        0.09,
        0.2,
        0.16,
        0.03,
        { ...soft, bevel: 0.02 },
      )
      c.ball(0xb9b3a4, 0, 0.66, 0.02, 0.28, 0.26, 0.24, { rough: 0.5 }).ball(
        0x08090b,
        0,
        0.64,
        0.07,
        0.22,
        0.17,
        0.18,
        { rough: 0.1, metal: 0.5 },
      )
      for (const k of [-1, 1]) {
        c.limb(0xa34a20, [k * 0.2, 0.5, 0], [k * 0.25, 0.02, 0.03], 0.07, 0.055, soft).limb(
          0xa34a20,
          [k * 0.1, 0, 0],
          [k * 0.1, -0.72, 0.02],
          0.085,
          0.07,
          soft,
        )
        c.box(0x1f2124, k * 0.1, -0.84, 0.05, 0.12, 0.13, 0.24, { ...soft, bevel: 0.03 }).ball(
          0x1f2124,
          k * 0.255,
          -0.04,
          0.03,
          0.09,
          0.12,
          0.08,
          soft,
        )
      }
      c.box(0x26292e, 0, 0.05, 0, 0.4, 0.05, 0.19, soft)
    })
}
export function rampControls(c: Clay) {
  // ---- Ramp controls, with a matching release switch outside ----
  c.box(0x2e3339, -1.95, 1.55, 7.72, 0.44, 0.72, 0.35, steel)
    .box(tone(hazard, 0.9), -1.95, 1.55, 7.9, 0.32, 0.46, 0.06, plate)
    .box(0xff5a47, -1.95, 1.55, 7.96, 0.19, 0.24, 0.09, { glow: 1.6 })
  c.box(0x2e3339, -1.95, f + 1.15, 6.95, 0.42, 0.7, 0.3, steel)
    .box(tone(hazard, 0.9), -1.95, f + 1.56, 6.95, 0.46, 0.1, 0.32, plate)
    .box(0xff5a47, -1.8, f + 1.36, 6.79, 0.08, 0.08, 0.03, { glow: 2 })
  c.at(-1.95, f + 1.72, 6.79, 0, Math.PI, 0, () => stencil(c, 'GATE', 0, 0, 0, 0.12, 0xd8cfbb))
  c.limb(iron, [-1.95, f + 0.8, 7.05], [-1.95, f, 7.05], 0.045, 0.045, steel)
}
export function gunStations(c: Clay, r: () => number, only = 0) {
  const grimy = worn(r)
  // ---- Gunner stations: a sight on a swivel arm between two ammo drums ----
  for (const [s, z] of [
    [-1, -1.2],
    [1, 0.95],
  ]) {
    if (only && s !== only) continue
    c.box(0x2e3339, s * 3.32, f + 0.5, z, 0.5, 1, 0.9, { ...plate, bevel: 0.06 })
      .box(grimy(wall), s * 3.06, f + 0.5, z, 0.03, 0.8, 0.74, { ...plate, bevel: 0.01 })
      .box(0xa8481f, s * 3.04, f + 0.78, z, 0.02, 0.1, 0.7, soft)
    c.at(s * 3.035, f + 0.42, z, 0, (-s * Math.PI) / 2, 0, () =>
      stencil(c, s < 0 ? 'T1' : 'T2', 0, 0, 0, 0.26, 0x2b2f35),
    )
    c.box(0x22262c, s * 3.2, f + 1.04, z, 0.5, 0.08, 0.86, { ...plate, rot: [0, 0, s * 0.2] })
    for (const k of [-1, 1]) {
      c.tube(0x464f38, s * 3.34, f + 1.3, z + k * 0.3, 0.26, 0.42, 0.26, { ...steel, sides: 16 }).ring(
        tone(hazard, 0.9),
        s * 3.34,
        f + 1.42,
        z + k * 0.3,
        0.135,
        0.012,
        { ...plate, rot: along },
      )
      c.limb(
        grey,
        [s * 3.05, f + 1.06, z + k * 0.15],
        [s * 2.86, f + 1.12, z + k * 0.17],
        0.022,
        0.022,
        steel,
      ).limb(dark, [s * 2.86, f + 1.04, z + k * 0.17], [s * 2.84, f + 1.22, z + k * 0.17], 0.026, 0.024, soft)
    }
    c.limb(grey, [s * 3.34, f + 1.1, z], [s * 3.2, f + 1.62, z], 0.035, 0.03, steel).box(
      dark,
      s * 3.08,
      f + 1.66,
      z,
      0.3,
      0.3,
      0.4,
      { ...steel, bevel: 0.05 },
    )
    c.at(s * 2.925, f + 1.67, z, 0, (-s * Math.PI) / 2, 0, () => {
      c.box(0x0f3a22, 0, 0, 0, 0.3, 0.2, 0.012, { glow: 1, bevel: 0.004 })
      c.ring(0x55ff8c, 0, 0, 0.009, 0.06, 0.003, { glow: 1.3 })
        .box(0x55ff8c, 0, 0, 0.009, 0.24, 0.005, 0.003, { glow: 1, bevel: 0 })
        .box(0x55ff8c, 0, 0, 0.009, 0.005, 0.16, 0.003, { glow: 1, bevel: 0 })
    })
  }
}
export function shieldRelay(c: Clay) {
  // ---- Shield relay beside the ramp ----
  c.box(0x2e3339, 2.35, f + 1.35, 7.12, 0.72, 0.86, 0.14, { ...steel, bevel: 0.03 }).box(
    0x17191d,
    2.35,
    f + 1.42,
    7.05,
    0.56,
    0.5,
    0.04,
    plate,
  )
  for (let i = 0; i < 4; i++)
    c.box(0x7de8ff, 2.17 + i * 0.12, f + 1.46, 7.02, 0.06, 0.34, 0.02, { glow: 0.5 + i * 0.35, bevel: 0.005 })
  c.box(tone(hazard, 0.9), 2.35, f + 1.06, 7.02, 0.3, 0.07, 0.09, { ...plate, bevel: 0.02 })
  for (const k of [-0.2, 0, 0.2])
    cable(
      c,
      [
        [2.35 + k, f + 1.75, 7.1],
        [2.4 + k * 1.3, f + 2.3, 7.08],
        [2.3 + k, f + 3.1, 7.12],
      ],
      0.03,
      k ? 0x131417 : 0x5e1f16,
    )
}
export function teleFrame(c: Clay) {
  // ---- Teleporter: everything that does not move ----
  c.at(pad.x, f, pad.z, 0, 0, 0, () => {
    c.tube(0x24282e, 0, 0.018, 0, 1.56, 0.036, 1.56, { ...steel, sides: 28, bevel: 0.01 })
    c.ring(0x6d727a, 0, 0.036, 0, 0.735, 0.022, { ...steel, rot: along })
    for (let i = 0; i < 16; i++)
      c.at(0, 0.038, 0, 0, (i * Math.PI) / 8, 0, () =>
        c.box(i % 2 ? 0x3c4148 : 0x555b63, 0, 0, 0.6, 0.2, 0.014, 0.16, { ...steel, bevel: 0.004 }),
      )
    for (let i = -4; i <= 4; i++)
      c.box(0x474c54, i * 0.1, 0.04, 0, 0.022, 0.01, 2 * Math.sqrt(Math.max(0, 0.2 - (i * 0.1) ** 2)), {
        ...steel,
        bevel: 0,
      })
    for (let i = 0; i < 4; i++)
      c.at(0, 0.03, 0, 0, i * 1.571 + 0.785, 0, () => tape(c, 0, 0.004, 0.84, 0.34, 0.03, 0.1))
  })
  c.at(-3.45, f, pad.z, 0, Math.PI / 2, 0, () => {
    // Local x runs along the wall, +z looks into the cabin.
    c.box(0x26292e, 0, 1.12, -0.05, 1.36, 2.16, 0.12, { ...plate, bevel: 0.03 })
    for (const s of [-1, 1]) {
      c.box(0x3d4249, s * 0.66, 1.05, 0.0, 0.2, 2.1, 0.24, { ...steel, bevel: 0.03 })
      // Copper wound by hand.
      for (let i = 0; i < 13; i++)
        c.ring(i % 5 === 4 ? 0x3c4148 : 0x9a5428, s * 0.66, 0.42 + i * 0.1, 0.02, 0.135, 0.03, {
          metal: 0.8,
          rough: 0.35,
          rot: along,
        })
      c.tube(0xb9b3a4, s * 0.66, 1.84, 0.02, 0.2, 0.2, 0.2, { rough: 0.3, sides: 12 }).tube(
        iron,
        s * 0.66,
        0.28,
        0.02,
        0.3,
        0.1,
        0.3,
        steel,
      )
      c.at(s * 0.66, 0.1, 0.13, 0, 0, 0, () => tape(c, 0, 0, 0, 0.2, 0.16, 0.012))
      cable(
        c,
        [
          [s * 0.66, 1.95, 0],
          [s * 0.55, 2.35, -0.04],
          [s * 0.72, 2.75, -0.08],
        ],
        0.035,
        s > 0 ? 0x5e1f16 : 0x131417,
      )
      c.limb(iron, [s * 0.3, 2.2, 0.06], [s * 0.1, 2.44, 0.78], 0.035, 0.03, steel)
    }
    c.box(0x3d4249, 0, 2.17, 0.02, 1.5, 0.2, 0.26, { ...steel, bevel: 0.05 })
    for (let i = 0; i < 7; i++)
      c.box(0x9a5428, -0.45 + i * 0.15, 2.17, 0.02, 0.06, 0.24, 0.3, { metal: 0.8, rough: 0.35, bevel: 0.02 })
    c.ring(0x555b63, 0, 1.14, 0.03, 0.53, 0.035, steel)
    // Emitter over the plate.
    c.tube(0x33383e, 0, 2.47, 0.9, 0.62, 0.12, 0.62, { ...steel, sides: 18 }).ring(
      0x9a5428,
      0,
      2.42,
      0.9,
      0.27,
      0.035,
      { metal: 0.8, rough: 0.35, rot: along },
    )
    cable(
      c,
      [
        [0.1, 2.52, 0.9],
        [0.2, 2.85, 0.7],
        [0.35, 3.0, 0.1],
        [0.3, 2.9, -0.08],
      ],
      0.03,
    )
    // Console: two buttons and a gauge.
    c.at(0.94, 1.15, 0.0, 0, 0, 0, () => {
      c.box(0x33383e, 0, 0, 0, 0.3, 0.62, 0.2, { ...plate, bevel: 0.03 }).box(
        0x1a1c20,
        0,
        0.02,
        0.1,
        0.25,
        0.52,
        0.02,
        { ...plate, bevel: 0.01 },
      )
      c.limb(iron, [0, -0.3, -0.03], [0, -1.15, -0.03], 0.035, 0.035, steel)
      for (const [y, k] of [
        [0.02, 0xffa33c],
        [-0.15, 0x4fb8ff],
      ]) {
        c.tube(0x6d727a, -0.045, y, 0.11, 0.13, 0.03, 0.13, { ...steel, rot: along }).tube(
          k,
          -0.045,
          y,
          0.135,
          0.095,
          0.04,
          0.095,
          { glow: 1.3, rot: along, bevel: 0.01 },
        )
        // Arrows: home, and out.
        const up = k === 0xffa33c ? 1 : -1
        c.box(0xb9b3a4, 0.075, y, 0.114, 0.014, 0.07, 0.004, { bevel: 0 })
        for (const a of [-1, 1])
          c.box(0xb9b3a4, 0.075 + a * 0.014, y + up * 0.026, 0.114, 0.012, 0.04, 0.004, {
            bevel: 0,
            rot: [0, 0, a * up * 0.8],
          })
      }
      c.box(0x0c0d0f, -0.095, 0.19, 0.112, 0.03, 0.1, 0.01, { bevel: 0 })
    })
  })
}
