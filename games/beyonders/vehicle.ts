// Hover vehicles for the surface. The origin is the hull at hover height, the nose is -z.
import * as T from 'three'
import { rng } from '../common/net'
import { Clay } from '../galaxykeepers/clay'
import { loft } from '../galaxykeepers/sculpt'
import type { Vehicle } from './data'
import { sweep } from './planet-sweep'
import { matter, slot, type Matter } from './matter'

const base = slot(1),
  base2 = slot(1, 0.8),
  second = slot(2),
  accent = slot(3),
  glowing = slot(4),
  dark = 0x1c2024,
  steel = 0x8d979f,
  leather = 0x4a3224,
  glass = 0x17313c
const metal = { metal: 0.75, rough: 0.35 },
  paint = { metal: 0.25, rough: 0.38 }
type V3 = [number, number, number]
const flatLoft: V3 = [-Math.PI / 2, 0, 0]
type Kit = {
  body: Clay
  turret?: { at: V3; clay: Clay }
  seats: V3[]
  muzzle: V3
  jets: [V3, number][]
  wake: number
  y: number
}
function engine(c: Clay, x: number, y: number, z: number, r: number, l: number) {
  loft(
    c,
    [
      { y: -l / 2, w: r * 0.72, d: r * 0.72 },
      { y: -l * 0.3, w: r, d: r },
      { y: l * 0.25, w: r * 1.02, d: r * 1.02 },
      { y: l * 0.46, w: r * 0.84, d: r * 0.84 },
      { y: l / 2, w: r * 0.74, d: r * 0.74 },
    ],
    { color: base, ...paint, seg: 20 },
    [x, y, z],
    flatLoft,
  )
  loft(
    c,
    [
      { y: l * 0.34, w: r * 1.03, d: r * 1.03 },
      { y: l * 0.47, w: r * 0.9, d: r * 0.9 },
      { y: l / 2 + 0.01, w: r * 0.8, d: r * 0.8 },
    ],
    { color: accent, ...paint, seg: 20 },
    [x, y, z],
    flatLoft,
  )
  c.ring(steel, x, y, z - l * 0.1, r * 1.01, r * 0.05, metal).ring(
    steel,
    x,
    y,
    z + l * 0.16,
    r,
    r * 0.05,
    metal,
  )
  c.tube(dark, x, y, z - l / 2 - 0.01, r * 1.3, 0.04, r * 1.3, { rot: flatLoft, rough: 0.8, sides: 18 }).ball(
    steel,
    x,
    y,
    z - l / 2,
    r * 0.5,
    r * 0.5,
    r * 0.7,
    metal,
  )
  for (let i = 0; i < 9; i++)
    c.box(
      steel,
      x + Math.cos(i * 0.698) * r * 0.42,
      y + Math.sin(i * 0.698) * r * 0.42,
      z - l / 2 - 0.02,
      r * 0.5,
      0.02,
      0.05,
      { ...metal, rot: [0, 0.4, i * 0.698] },
    )
  c.tube(dark, x, y, z + l / 2 + 0.05, r * 1.35, 0.14, r * 1.35, { rot: flatLoft, ...metal, sides: 18 }).tube(
    glowing,
    x,
    y,
    z + l / 2 + 0.12,
    r * 1.05,
    0.02,
    r * 1.05,
    { rot: flatLoft, glow: 2.6, sides: 16 },
  )
}
function seat(c: Clay, x: number, y: number, z: number, w = 0.52) {
  c.box(leather, x, y, z, w, 0.14, 0.5, { rough: 0.7, bevel: 0.05 })
    .box(leather, x, y + 0.33, z + 0.27, w, 0.62, 0.13, { rough: 0.7, bevel: 0.05, rot: [0.16, 0, 0] })
    .box(dark, x, y + 0.67, z + 0.33, w * 0.6, 0.14, 0.11, { rough: 0.6, bevel: 0.04 })
  for (let i = -1; i < 2; i++)
    c.box(0x35241a, x + i * w * 0.28, y + 0.35, z + 0.2, 0.012, 0.5, 0.02, { rough: 0.9, rot: [0.16, 0, 0] })
}
const makers: Record<Vehicle, () => Kit> = {
  bike() {
    const c = new Clay()
    loft(
      c,
      [
        { y: -0.95, w: 0.16, d: 0.17 },
        { y: -0.5, w: 0.25, d: 0.24, z: 0.02 },
        { y: 0.1, w: 0.2, d: 0.2 },
        { y: 0.55, w: 0.17, d: 0.19, z: -0.02 },
        { y: 1, w: 0.1, d: 0.12, z: -0.02 },
      ],
      {
        color: (a, y) => (Math.cos(a) < -0.55 ? second : base),
        ...paint,
        seg: 20,
        sub: 5,
        round: [0.5, 0.6],
      },
      [0, 0, 0],
      flatLoft,
    )
    c.box(leather, 0, 0.27, 0.3, 0.3, 0.12, 0.74, { rough: 0.7, bevel: 0.05 }).box(
      leather,
      0,
      0.35,
      0.66,
      0.28,
      0.16,
      0.12,
      { rough: 0.7, bevel: 0.05 },
    )
    for (const s of [-1, 1]) {
      // Long outriggers with steering vanes.
      sweep(
        c,
        [
          [s * 0.1, -0.02, -0.55],
          [s * 0.15, -0.06, -1.2],
          [s * 0.13, -0.1, -2],
        ],
        [0.045, 0.035, 0.03],
        steel,
        { ...metal, seg: 8 },
      )
      c.box(base, s * 0.27, -0.12, -2.02, 0.34, 0.035, 0.34, {
        ...paint,
        rot: [0.1, s * 0.25, s * -0.3],
      }).box(accent, s * 0.42, -0.165, -2.04, 0.05, 0.05, 0.36, { ...paint, rot: [0.1, s * 0.25, s * -0.3] })
      c.limb(dark, [s * 0.1, 0.3, -0.5], [s * 0.34, 0.42, -0.36], 0.022, 0.022, { ...metal, sides: 7 }).limb(
        0x0e0f10,
        [s * 0.34, 0.42, -0.36],
        [s * 0.42, 0.42, -0.24],
        0.03,
        0.03,
        { rough: 0.9, sides: 8 },
      )
      c.limb(steel, [s * 0.18, -0.16, 0.1], [s * 0.34, -0.26, 0.25], 0.022, 0.022, metal).box(
        dark,
        s * 0.38,
        -0.27,
        0.27,
        0.13,
        0.03,
        0.24,
        { rough: 0.8 },
      )
      engine(c, s * 0.24, -0.05, 0.85, 0.135, 0.8)
      c.box(second, s * 0.215, 0.05, -0.25, 0.03, 0.12, 0.6, { ...paint, rot: [0, s * -0.06, 0] })
      for (let i = 0; i < 4; i++) c.box(dark, s * 0.25, -0.02, 0.02 + i * 0.08, 0.02, 0.14, 0.03, metal)
    }
    c.limb(steel, [-0.14, -0.1, -1.55], [0.14, -0.1, -1.55], 0.022, 0.022, metal)
      .tube(dark, 0, -0.17, -0.85, 0.07, 0.7, 0.07, { rot: flatLoft, ...metal })
      .tube(steel, 0, -0.17, -1.25, 0.045, 0.25, 0.045, { rot: flatLoft, ...metal })
    c.box(glass, 0, 0.3, -0.6, 0.22, 0.2, 0.02, { rough: 0.06, rot: [-0.7, 0, 0] })
      .box(glowing, 0, 0.235, -0.46, 0.14, 0.02, 0.1, { glow: 1.6 })
      .ball(0xfff2d0, 0, 0.02, -1.0, 0.1, 0.1, 0.07, { glow: 3 })
    c.box(0x7a6a4a, 0.0, 0.16, 1.05, 0.26, 0.16, 0.3, { rough: 0.9, bevel: 0.05 })
    return {
      body: c,
      seats: [[0, 0.36, 0.28]],
      muzzle: [0, -0.17, -1.5],
      jets: [
        [[-0.24, -0.05, 1.3], 0.13],
        [[0.24, -0.05, 1.3], 0.13],
      ],
      wake: 1,
      y: 0,
    }
  },
  speeder() {
    const c = new Clay()
    loft(
      c,
      [
        { y: -2, w: 0.72, d: 0.2, n: 3 },
        { y: -1.5, w: 1, d: 0.3, n: 3 },
        { y: -0.4, w: 1.06, d: 0.32, n: 3 },
        { y: 0.8, w: 1, d: 0.27, n: 3 },
        { y: 1.7, w: 0.76, d: 0.18, n: 2.6, z: 0.05 },
        { y: 2.15, w: 0.4, d: 0.09, n: 2.4, z: 0.08 },
      ],
      {
        color: (a, y) =>
          Math.cos(a) > 0.55
            ? dark
            : Math.abs(Math.sin(a)) > 0.93
              ? accent
              : y > 1.05 && Math.abs(Math.sin(a)) < 0.25
                ? second
                : base,
        ...paint,
        seg: 32,
        sub: 5,
        round: [0.5, 0.6],
      },
      [0, 0, 0],
      flatLoft,
    )
    // Cabin tub
    c.box(0x15181b, 0, 0.27, 0.35, 1.5, 0.12, 1.95, { rough: 0.9, bevel: 0.05 })
    for (const s of [-1, 1]) {
      c.box(base2, s * 0.84, 0.36, 0.3, 0.14, 0.2, 2.1, { ...paint, bevel: 0.06 }).box(
        steel,
        s * 0.84,
        0.47,
        0.3,
        0.05,
        0.03,
        2,
        metal,
      )
      engine(c, s * 1.18, 0.16, 1.15, 0.25, 1.5)
      c.box(base2, s * 0.98, 0.1, 1.1, 0.24, 0.12, 0.7, { ...paint, bevel: 0.04 })
      c.ball(0xfff2d0, s * 0.52, 0.02, -1.93, 0.2, 0.08, 0.1, { glow: 2.6 }).box(
        0xff3a2a,
        s * 0.6,
        0.12,
        2,
        0.28,
        0.06,
        0.05,
        { glow: 2.2 },
      )
      for (let i = 0; i < 5; i++)
        c.box(dark, s * 0.45, 0.245 - i * 0.012, -1.1 - i * 0.11, 0.42, 0.02, 0.05, { rough: 0.6 })
      seat(c, s * 0.38, 0.4, 0.02)
      seat(c, s * 0.38, 0.4, 0.95)
    }
    engine(c, 0, 0.62, 1.72, 0.24, 1.1)
    c.box(base2, 0, 0.4, 1.75, 0.16, 0.3, 0.6, paint)
    c.box(dark, 0, 0.48, -0.62, 1.5, 0.2, 0.26, { rough: 0.6, bevel: 0.05 })
      .box(glowing, -0.38, 0.53, -0.5, 0.36, 0.09, 0.03, { glow: 1.6, rot: [-0.5, 0, 0] })
      .box(0xffb04a, 0.3, 0.53, -0.5, 0.24, 0.07, 0.03, { glow: 1.2, rot: [-0.5, 0, 0] })
    c.ring(dark, -0.38, 0.62, -0.36, 0.14, 0.018, { rough: 0.7, rot: [0.5, 0, 0] })
    loft(
      c,
      [
        { y: 0, w: 0.84, d: 0.5, z: 0 },
        { y: 0.2, w: 0.78, d: 0.4, z: 0.08 },
        { y: 0.4, w: 0.68, d: 0.28, z: 0.2 },
      ],
      { color: glass, rough: 0.05, metal: 0.3, seg: 18, open: [-1.25, 1.25], thick: 0.02 },
      [0, 0.42, -0.42],
    )
    return {
      body: c,
      seats: [
        [-0.38, 0.47, 0.02],
        [0.38, 0.47, 0.02],
        [-0.38, 0.47, 0.95],
        [0.38, 0.47, 0.95],
      ],
      muzzle: [0, 0.2, -2.2],
      jets: [
        [[-1.18, 0.16, 1.98], 0.24],
        [[1.18, 0.16, 1.98], 0.24],
        [[0, 0.62, 2.35], 0.22],
      ],
      wake: 2,
      y: -0.12,
    }
  },
  tank() {
    const c = new Clay(),
      u = new Clay()
    loft(
      c,
      [
        { y: -2.9, w: 1.5, d: 0.38, n: 4 },
        { y: -2.3, w: 1.85, d: 0.56, n: 4 },
        { y: 0.5, w: 1.8, d: 0.58, n: 4 },
        { y: 2, w: 1.5, d: 0.42, n: 3.6, z: -0.06 },
        { y: 2.9, w: 1, d: 0.16, n: 3, z: -0.16 },
      ],
      {
        color: (a, y) => (Math.cos(a) > 0.5 ? dark : Math.sin(y * 2.2) > 0.9 ? second : base),
        ...paint,
        seg: 32,
        sub: 5,
        round: [0.3, 0.4],
      },
      [0, 0.25, 0],
      flatLoft,
    )
    for (const s of [-1, 1]) {
      // Repulsor pods with skirts
      for (const z of [-1.55, 1.45]) {
        loft(
          c,
          [
            { y: -1.2, w: 0.44, d: 0.34, n: 3 },
            { y: -0.9, w: 0.6, d: 0.46, n: 3.4 },
            { y: 0.8, w: 0.6, d: 0.46, n: 3.4 },
            { y: 1.25, w: 0.36, d: 0.26, n: 3 },
          ],
          {
            color: (a) => (Math.cos(a) > 0.6 ? 0x101214 : Math.abs(Math.sin(a)) > 0.95 ? accent : base2),
            ...paint,
            seg: 24,
            round: [0.4, 0.5],
          },
          [s * 2.05, -0.02, z],
          flatLoft,
        )
        c.box(glowing, s * 2.05, -0.47, z, 0.7, 0.05, 1.7, { glow: 1.8 }).box(
          dark,
          s * 1.72,
          0.1,
          z,
          0.5,
          0.3,
          0.9,
          metal,
        )
        for (let i = 0; i < 5; i++) c.box(steel, s * 2.66, 0.02, z - 0.7 + i * 0.35, 0.04, 0.36, 0.1, metal)
      }
      engine(c, s * 0.95, 0.5, 2.55, 0.34, 1.1)
      c.box(0xfff2d0, s * 1.2, 0.2, -2.72, 0.34, 0.1, 0.08, { glow: 2.6 }).box(
        dark,
        s * 1.1,
        0.72,
        1.3,
        0.8,
        0.1,
        1,
        { rough: 0.7 },
      )
      for (let i = 0; i < 6; i++) c.box(steel, s * 1.1, 0.79, 0.9 + i * 0.16, 0.7, 0.04, 0.04, metal)
      c.box(0x6a5f45, s * 1.5, 0.78, -0.9, 0.5, 0.34, 0.9, { rough: 0.9, bevel: 0.08 })
      c.tube(dark, s * 0.75, 0.35, -2.75, 0.12, 0.7, 0.12, { rot: flatLoft, ...metal })
    }
    c.tube(dark, 0, 0.9, 0.1, 2.3, 0.2, 2.3, { ...metal, sides: 26 })
    loft(
      u,
      [
        { y: 0, w: 1.15, d: 1.2, n: 2.6 },
        { y: 0.35, w: 1.1, d: 1.1, n: 2.8 },
        { y: 0.72, w: 0.72, d: 0.72, n: 2.6, z: 0.15 },
      ],
      {
        color: (a, y) => (y > 0.5 ? second : Math.cos(a) < -0.96 ? accent : base),
        ...paint,
        seg: 28,
        round: [0.1, 0.3],
      },
    )
    u.tube(dark, 0, 0.38, -1.25, 0.62, 0.7, 0.62, { rot: flatLoft, ...metal })
      .tube(steel, 0, 0.38, -2.5, 0.27, 2.3, 0.27, { rot: flatLoft, ...metal })
      .tube(dark, 0, 0.38, -3.7, 0.4, 0.5, 0.4, { rot: flatLoft, ...metal })
      .tube(glowing, 0, 0.38, -3.96, 0.2, 0.02, 0.2, { rot: flatLoft, glow: 2.4 })
    for (let i = 0; i < 3; i++) u.ring(base2, 0, 0.38, -1.8 - i * 0.32, 0.17, 0.03, metal)
    u.tube(dark, 0.35, 0.8, 0.25, 0.66, 0.14, 0.66, { ...metal, sides: 18 })
      .box(glass, 0.35, 0.95, -0.02, 0.44, 0.2, 0.04, { rough: 0.05, rot: [-0.3, 0, 0] })
      .limb(steel, [-0.5, 0.6, 0.7], [-0.6, 1.9, 0.9], 0.02, 0.012, metal)
      .ball(0xff3a2a, -0.6, 1.92, 0.9, 0.07, 0.07, 0.07, { glow: 3 })
    u.box(base2, -0.95, 0.35, 0.4, 0.3, 0.42, 1, { ...paint, bevel: 0.06 }).box(
      base2,
      0.95,
      0.35,
      0.4,
      0.3,
      0.42,
      1,
      { ...paint, bevel: 0.06 },
    )
    for (let i = 0; i < 4; i++)
      for (const s of [-1, 1])
        u.tube(
          dark,
          s * 0.95 + ((i % 2) - 0.5) * 0.14,
          0.28 + Math.floor(i / 2) * 0.15,
          -0.12,
          0.09,
          0.05,
          0.09,
          { rot: flatLoft, rough: 0.9 },
        )
    return {
      body: c,
      turret: { at: [0, 1, 0.1], clay: u },
      seats: [
        [-0.5, 0.95, -1.35],
        [0.35, 1.75, 0.38],
      ],
      muzzle: [0, 1.38, -4],
      jets: [
        [[-0.95, 0.5, 3.15], 0.32],
        [[0.95, 0.5, 3.15], 0.32],
      ],
      wake: 3,
      y: 0.05,
    }
  },
  skimmer() {
    const c = new Clay()
    for (const s of [-1, 1]) {
      // Two floats, joined by a deck.
      loft(
        c,
        [
          { y: -2, w: 0.26, d: 0.24 },
          { y: -1.2, w: 0.36, d: 0.32 },
          { y: 0.8, w: 0.33, d: 0.3 },
          { y: 1.9, w: 0.17, d: 0.2, z: 0.08 },
          { y: 2.5, w: 0.05, d: 0.08, z: 0.2 },
        ],
        {
          color: (a, y) => (Math.cos(a) > 0.3 ? 0xe8ecec : base),
          ...paint,
          seg: 22,
          sub: 5,
          round: [0.5, 0.6],
        },
        [s * 0.95, -0.14, 0],
        flatLoft,
      )
      loft(
        c,
        [
          { y: 1.55, w: 0.262, d: 0.262, z: 0.035 },
          { y: 1.9, w: 0.18, d: 0.21, z: 0.08 },
          { y: 2.5, w: 0.06, d: 0.09, z: 0.2 },
        ],
        { color: accent, ...paint, seg: 22, sub: 4, round: [0, 0.6] },
        [s * 0.95, -0.14, 0],
        flatLoft,
      )
      c.box(second, s * 0.95, 0.17, -0.2, 0.14, 0.05, 1.9, { ...paint, bevel: 0.02 })
        .box(steel, s * 0.5, 0.1, -0.7, 0.7, 0.08, 0.16, metal)
        .box(steel, s * 0.5, 0.1, 0.9, 0.7, 0.08, 0.16, metal)
      engine(c, s * 0.62, 0.42, 1.65, 0.23, 1.05)
      c.box(base2, s * 0.95, 0.5, 1.8, 0.06, 0.7, 0.6, { ...paint, rot: [-0.3, 0, s * -0.15] }).box(
        accent,
        s * 1,
        0.82,
        1.92,
        0.07,
        0.12,
        0.52,
        { ...paint, rot: [-0.3, 0, s * -0.15] },
      )
      c.ball(0xfff2d0, s * 0.95, 0.02, -2.02, 0.12, 0.08, 0.12, { glow: 2.6 })
    }
    loft(
      c,
      [
        { y: -1.5, w: 0.5, d: 0.16, n: 3 },
        { y: -0.6, w: 0.58, d: 0.2, n: 3 },
        { y: 0.7, w: 0.5, d: 0.18, n: 3 },
        { y: 1.5, w: 0.2, d: 0.08, n: 2.4 },
      ],
      { color: (a) => (Math.cos(a) < -0.85 ? second : base), ...paint, seg: 24, sub: 5, round: [0.5, 0.6] },
      [0, 0.16, 0],
      flatLoft,
    )
    c.box(leather, 0, 0.42, 0.45, 0.36, 0.16, 1.7, { rough: 0.6, bevel: 0.06 }).box(
      leather,
      0,
      0.56,
      1.28,
      0.36,
      0.28,
      0.12,
      { rough: 0.6, bevel: 0.05 },
    )
    c.box(base2, 0, 0.5, -0.6, 0.34, 0.34, 0.4, { ...paint, bevel: 0.08, rot: [0.25, 0, 0] }).box(
      glowing,
      0,
      0.7,
      -0.52,
      0.2,
      0.02,
      0.14,
      { glow: 1.6, rot: [0.5, 0, 0] },
    )
    c.limb(dark, [-0.4, 0.76, -0.38], [0.4, 0.76, -0.38], 0.024, 0.024, { rough: 0.8 }).box(
      glass,
      0,
      0.84,
      -0.72,
      0.46,
      0.34,
      0.02,
      { rough: 0.05, rot: [-0.7, 0, 0] },
    )
    c.tube(dark, 0, 0.14, -1.55, 0.1, 0.8, 0.1, { rot: flatLoft, ...metal }).tube(
      glowing,
      0,
      0.14,
      -1.96,
      0.05,
      0.02,
      0.05,
      { rot: flatLoft, glow: 2.4 },
    )
    return {
      body: c,
      seats: [
        [0, 0.52, -0.05],
        [0, 0.52, 0.5],
        [0, 0.52, 1],
      ],
      muzzle: [0, 0.14, -2],
      jets: [
        [[-0.62, 0.42, 2.25], 0.22],
        [[0.62, 0.42, 2.25], 0.22],
      ],
      wake: 2.2,
      y: 0,
    }
  },
}
type Cast = { body: T.BufferGeometry; turret?: T.BufferGeometry; kit: Kit }
const casts = new Map<Vehicle, Cast>()
// Hull colors: base, second, accent, lights.
const coats: Record<Vehicle, number[][]> = {
  bike: [
    [0x8a5a3a, 0xd9cdb4, 0xd9743a, 0xff9a4a],
    [0x4f6f5a, 0xcfd6c4, 0xe0b040, 0x8fffd0],
    [0x3a4652, 0xb9c6cd, 0xc4453a, 0x7fd6ff],
    [0xc9c2b0, 0x7a3a2f, 0x2f6f9a, 0xffb060],
  ],
  speeder: [
    [0xb5603a, 0xe6d8bc, 0x3a3f45, 0xffa04a],
    [0x3f6f8c, 0xe8ecec, 0xe0a63a, 0x7fd6ff],
    [0xd9c9a0, 0x8a3a2f, 0x4a5a4a, 0xffc060],
    [0x5a5f4a, 0xc9c2a0, 0xd9743a, 0xa8ffb0],
  ],
  tank: [
    [0xb9bfc0, 0x3f6f9a, 0xe0a63a, 0x7fd6ff],
    [0x6f7355, 0x3d4232, 0xc9a04a, 0xffa04a],
    [0x5a3a35, 0x2a2629, 0xd93a2a, 0xff5a30],
  ],
  skimmer: [
    [0xe2e8ea, 0x2f7f9a, 0xe07a3a, 0x8ff0ff],
    [0xe0b53a, 0x2a3a44, 0xe8ecec, 0x8ff0ff],
    [0x3f7f78, 0xe6e0cc, 0xd9543a, 0xa8ffe0],
  ],
}
const plume = new T.ConeGeometry(1, 1, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5)
plume.userData.shared = true

export class VehicleModel {
  root = new T.Group()
  seats: T.Vector3[]
  muzzle: T.Vector3
  private inner = new T.Group()
  private turret?: T.Mesh
  private material: Matter
  private jets: T.Mesh[] = []
  private flame: T.ShaderMaterial
  private wash: T.Mesh
  private washMaterial: T.ShaderMaterial
  private rest: { seats: T.Vector3[]; muzzle: T.Vector3 }
  private lean = new T.Vector2()
  private push = 0
  private off: number
  private kit: Kit

  constructor(
    readonly kind: Vehicle,
    seed: number,
  ) {
    let cast = casts.get(kind)
    if (!cast) {
      const kit = makers[kind]()
      cast = { kit, body: kit.body.build(), turret: kit.turret?.clay.build() }
      cast.body.userData.shared = true
      if (cast.turret) cast.turret.userData.shared = true
      casts.set(kind, cast)
    }
    const r = rng(Math.floor(Math.abs(seed) * 6151) + 3),
      coat = coats[kind][Math.floor(r() * coats[kind].length)]
    this.kit = cast.kit
    this.off = r() * 20
    this.material = matter({ slots: coat, panels: kind === 'tank' ? 0.7 : 0.42, wear: 0.45, rim: 0.05 })
    const add = (g: T.BufferGeometry, to: T.Object3D) => {
      const m = new T.Mesh(g, this.material)
      m.castShadow = m.receiveShadow = true
      to.add(m)
      return m
    }
    add(cast.body, this.inner)
    if (cast.turret) {
      this.turret = add(cast.turret, this.inner)
      this.turret.position.set(...cast.kit.turret!.at)
    }
    this.flame = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { color: { value: new T.Color(coat[3]) }, power: { value: 0 }, time: { value: 0 } },
      vertexShader:
        'varying vec3 p; varying float rim; void main(){ p = position; vec4 e = modelViewMatrix * vec4(position, 1.); rim = abs(dot(normalize(mat3(modelViewMatrix) * vec3(position.xy, 0.)), normalize(e.xyz))); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader:
        'varying vec3 p; varying float rim; uniform vec3 color; uniform float power, time; void main(){ float z = p.z, a = pow(1. - z, 1.8) * smoothstep(.05, .9, rim) * (.75 + .25 * sin(z * 26. - time * 46.)); gl_FragColor = vec4(mix(color, vec3(1.), .55 * (1. - z)) * a * power * 2.4, 1.); }',
    })
    for (const [at, w] of cast.kit.jets) {
      const m = new T.Mesh(plume, this.flame)
      m.position.set(...at)
      m.scale.set(w, w, 1)
      this.jets.push(m)
      this.inner.add(m)
    }
    // Soft light the repulsors throw on the ground.
    this.washMaterial = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { color: { value: new T.Color(coat[3]) }, power: { value: 0.3 } },
      vertexShader:
        'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader:
        'varying vec2 v; uniform vec3 color; uniform float power; void main(){ float d = max(0., 1. - length(v)); gl_FragColor = vec4(color * d * d * power, 1.); }',
    })
    this.wash = new T.Mesh(new T.PlaneGeometry(cast.kit.wake * 1.5, cast.kit.wake * 2), this.washMaterial)
    this.wash.rotation.x = -Math.PI / 2
    this.wash.position.y = -0.62
    this.root.add(this.inner, this.wash)
    this.rest = {
      seats: cast.kit.seats.map((s) => new T.Vector3(...s)),
      muzzle: new T.Vector3(...cast.kit.muzzle),
    }
    this.seats = this.rest.seats.map((s) => s.clone())
    this.muzzle = this.rest.muzzle.clone()
  }
  // `turn` is the steering, -1 to 1, positive to the left like yaw.
  update(s: { speed: number; turn: number; boost: number; hurt: number }, dt: number, t: number) {
    const f = 1 - Math.exp(-dt * 5),
      fast = Math.min(1, Math.abs(s.speed) / 30),
      agile = { bike: 0.62, speeder: 0.24, tank: 0.07, skimmer: 0.34 }[this.kind],
      swing = T.MathUtils.clamp(s.turn, -1, 1)
    this.lean.x += (swing * agile * (0.35 + fast * 0.65) - this.lean.x) * f
    const thrust = T.MathUtils.clamp((s.speed - this.push) * 0.06, -0.16, 0.16)
    this.push += (s.speed - this.push) * Math.min(1, dt * 3)
    this.lean.y += (thrust * (this.kind === 'tank' ? 0.4 : 1) - this.lean.y) * f
    const i = this.inner,
      w = t + this.off,
      idle = 1 - fast * 0.7
    i.position.set(0, this.kit.y + Math.sin(w * 1.9) * 0.035 * idle + Math.sin(w * 13) * 0.006 * fast, 0)
    i.rotation.set(
      this.lean.y + Math.sin(w * 1.3) * 0.012 * idle,
      this.lean.x * 0.15,
      this.lean.x + Math.sin(w * 1.1 + 1) * 0.014 * idle,
    )
    i.updateMatrix()
    this.rest.seats.forEach((q, k) => this.seats[k].copy(q).applyMatrix4(i.matrix))
    this.muzzle.copy(this.rest.muzzle).applyMatrix4(i.matrix)
    if (this.turret) this.turret.rotation.y = this.lean.x * 2 + Math.sin(w * 0.3) * 0.04 * idle
    const power = 0.1 + fast * 0.75 + s.boost * 0.9
    this.flame.uniforms.power.value = power * (0.9 + 0.1 * Math.sin(w * 31))
    this.flame.uniforms.time.value = t
    for (const j of this.jets) j.scale.z = 0.25 + fast * 1.1 + s.boost * 1.6
    this.washMaterial.uniforms.power.value = 0.16 + fast * 0.1
    const u = this.material.userData.u
    u.hurt.value = T.MathUtils.clamp(s.hurt, 0, 1)
    u.power.value = s.hurt > 0.75 ? 0.5 + 0.5 * Math.sin(w * 23) * Math.sin(w * 7) : 1 + s.boost * 0.8
  }
  dispose() {
    this.root.removeFromParent()
    this.material.dispose()
    this.flame.dispose()
    this.washMaterial.dispose()
    this.wash.geometry.dispose()
  }
}
