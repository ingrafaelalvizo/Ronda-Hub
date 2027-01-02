// Furniture for ships. At yaw 0 a piece stands against the -z side and is used from +z. Seats look toward -z.
import * as T from 'three'
import { Clay, type Finish } from '../galaxykeepers/clay'
import type { Prop, Theme } from './decks'
import type { Bulb, Style } from './deckshell'
import { A, bare as metal, dark, iron, lit, rubber as gum, soot, steel } from './shipkit'

export type Screen = { m: T.Matrix4; w: number; h: number; kind: number; color: number }
export type Kit = {
  c: Clay
  h: Clay // holograms, drawn additive
  st: Style
  theme: Theme
  rand: () => number
  w: number
  d: number
  tall: number
  p: Prop
  // Live displays: 0 text, 1 wave, 2 globe, 3 bars, 4 force field, 5 star map
  screen: (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    kind: number,
    o?: { rx?: number; ry?: number; color?: number },
  ) => void
  bulb: (x: number, y: number, z: number, color: number, power: number, range: number) => void
  // Words and icons, see signs.ts.
  mark: (
    name: string,
    x: number,
    y: number,
    z: number,
    h: number,
    color: number,
    o?: { rx?: number; ry?: number; rz?: number; align?: -1 | 0 | 1; glow?: number; w?: number },
  ) => void
}
export type Draw = (k: Kit) => void

export const unit = new T.BoxGeometry(1, 1, 1),
  bud = new T.IcosahedronGeometry(0.5, 1),
  orb = new T.IcosahedronGeometry(0.5, 2),
  disc = new T.CylinderGeometry(0.5, 0.5, 1, 20),
  hoop = new T.TorusGeometry(0.5, 0.03, 6, 32)
export const cloth: Finish = { rough: 0.92 },
  shell: Finish = { rough: 0.45, metal: 0.1, bevel: 0.03 },
  work: Finish = { rough: 0.5, metal: 0.45, bevel: 0.02, plain: true },
  bare: Finish = { ...metal, plain: true }, // no round ends on rods: rooms hold hundreds of them
  rubber: Finish = { ...gum, plain: true }
export const glowOf = (k: Kit) => k.st.strip
const separatist = (k: Kit) => k.theme === 'separatist' || k.theme === 'synod'
const pale = (k: Kit) => k.theme === 'republic' || k.theme === 'concord'
const fabric = (k: Kit) =>
  pale(k)
    ? 0x3b5f8c
    : separatist(k)
      ? 0x531815
      : k.theme === 'corsair'
        ? 0x6e4326
        : k.theme === 'lantern'
          ? 0x7a2f2a
          : 0x5d4a34
const keys = (k: Kit, x: number, y: number, z: number, w: number, d: number, rx: number, n = 12) =>
  k.c.at(x, y, z, rx, 0, 0, () => {
    const cols = Math.max(3, Math.round(n / 2))
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < cols; i++) {
        const on = k.rand()
        k.c.mesh(
          unit,
          on < 0.24 ? k.st.strip : on < 0.34 ? 0xffc65a : on < 0.4 ? 0xff5240 : on < 0.7 ? steel : soot,
          -w / 2 + (w * (i + 0.5)) / cols,
          0.01,
          -d * 0.25 + j * d * 0.5,
          (w / cols) * 0.55,
          0.018,
          d * 0.26,
          on < 0.4 ? lit(1.3) : bare,
        )
      }
  })

const seat: Draw = (k) => {
  const { c, st } = k,
    f = fabric(k)
  c.tube(iron, 0, 0.17, 0, 0.16, 0.34, 0.16, { ...bare, sides: 10 }).tube(dark, 0, 0.03, 0, 0.5, 0.06, 0.5, {
    ...bare,
    sides: 12,
  })
  c.box(st.rib, 0, 0.38, 0, 0.56, 0.1, 0.56, shell).box(f, 0, 0.46, -0.01, 0.48, 0.1, 0.5, {
    ...cloth,
    bevel: 0.04,
  })
  c.box(st.rib, 0, 0.84, 0.3, 0.56, 0.9, 0.09, { ...shell, rot: [0.14, 0, 0] })
  for (const y of [0.64, 0.83, 1.02])
    c.box(f, 0, y, 0.24 + (y - 0.64) * 0.14, 0.46, 0.17, 0.09, { ...cloth, bevel: 0.04, rot: [0.14, 0, 0] })
  c.box(f, 0, 1.3, 0.33, 0.3, 0.2, 0.1, { ...cloth, bevel: 0.045, rot: [0.14, 0, 0] })
  for (const s of [-1, 1])
    c.box(st.rib, s * 0.32, 0.6, 0, 0.08, 0.06, 0.42, shell)
      .limb(iron, [s * 0.32, 0.4, 0.14], [s * 0.32, 0.58, 0.14], 0.02, 0.02, bare)
      .mesh(unit, A, s * 0.1, 0.92, 0.19, 0.04, 0.5, 0.012, { ...cloth, rot: [0.14, 0, 0] })
}
const crate =
  (big: boolean): Draw =>
  (k) => {
    const { c, w, d, tall: h } = k,
      pool = pale(k)
        ? [0xc3ccd2, 0x8896a3, 0x3e6d9e]
        : separatist(k)
          ? [0x3b3d43, 0x551c19, 0x2d3438]
          : [0x8b7a55, 0x5d6b50, 0x94603a, 0x5b6b78],
      col = pool[Math.floor(k.rand() * pool.length)],
      t = big ? 0.13 : 0.08
    c.box(col, 0, h / 2, 0, w - t, h - t * 0.8, d - t, { rough: 0.7, metal: 0.15, bevel: 0.03 })
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) c.box(iron, (sx * (w - t)) / 2, h / 2, (sz * (d - t)) / 2, t, h, t, work)
    for (const y of [t / 2, h - t / 2])
      for (const s of [-1, 1])
        c.box(iron, 0, y, (s * (d - t)) / 2, w - t, t, t, work).box(
          iron,
          (s * (w - t)) / 2,
          y,
          0,
          t,
          t,
          d - t,
          work,
        )
    for (const s of [-1, 1]) {
      c.box(dark, 0, h * 0.62, s * (d / 2 - t * 0.35), w * 0.3, h * 0.14, t * 0.4, work).mesh(
        unit,
        k.rand() < 0.3 ? 0xff5a3a : 0x6fff9a,
        w * 0.2,
        h * 0.62,
        s * (d / 2 - t * 0.2),
        0.05,
        0.05,
        0.02,
        lit(1.8),
      )
      c.mesh(
        unit,
        0xd8d2c0,
        -w * 0.22,
        h * 0.3,
        s * (d / 2 - t * 0.45),
        w * 0.2,
        h * 0.14,
        0.012,
        cloth,
      ).mesh(unit, dark, s * (w / 2 - t * 0.45), h * 0.5, 0, 0.012, h * 0.5, d * 0.06, bare)
    }
    if (big && k.rand() < 0.6)
      c.box(0x6a6f5a, (k.rand() - 0.5) * w * 0.3, h + 0.13, 0, w * 0.45, 0.26, d * 0.5, {
        ...cloth,
        bevel: 0.07,
      })
  }
const gauge = (k: Kit, x: number, y: number, z: number, r: number) =>
  k.c
    .mesh(disc, steel, x, y, z, r * 2, 0.03, r * 2, { ...bare, rot: [Math.PI / 2, 0, 0] })
    .mesh(disc, 0xe9e2c8, x, y, z + 0.012, r * 1.6, 0.02, r * 1.6, { glow: 0.25, rot: [Math.PI / 2, 0, 0] })
    .mesh(unit, 0xc22a1a, x + r * 0.25, y + r * 0.2, z + 0.026, r * 0.9, 0.012, 0.004, { rot: [0, 0, 0.7] })
// Engines: a caged column of light.
const reactor: Draw = (k) => {
  const { c, h, w, tall, st } = k,
    hot = separatist(k) ? 0xff5030 : k.theme === 'nomad' || k.theme === 'hauler' ? 0xffb04a : 0x6fc8ff
  c.tube(st.low, 0, 0.16, 0, w, 0.32, w, { ...work, sides: 16 }).tube(
    st.rib,
    0,
    0.38,
    0,
    w * 0.86,
    0.14,
    w * 0.86,
    { ...work, sides: 16 },
  )
  c.tube(st.low, 0, tall - 0.18, 0, w * 0.96, 0.36, w * 0.96, { ...work, sides: 16 }).tube(
    st.rib,
    0,
    tall - 0.42,
    0,
    w * 0.8,
    0.14,
    w * 0.8,
    { ...work, sides: 16 },
  )
  c.mesh(disc, hot, 0, tall / 2, 0, w * 0.36, tall - 0.7, w * 0.36, lit(2.6))
  h.mesh(disc, hot, 0, tall / 2, 0, w * 0.5, tall - 0.8, w * 0.5)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + 0.3
    c.box(iron, Math.sin(a) * w * 0.38, tall / 2, Math.cos(a) * w * 0.38, 0.08, tall - 0.5, 0.12, {
      ...work,
      rot: [0, a, 0],
    })
  }
  for (let y = 0.8; y < tall - 0.6; y += Math.max(0.42, tall * 0.13))
    c.mesh(hoop, steel, 0, y, 0, w * 0.82, w * 0.82, w * 0.82, { ...bare, rot: [Math.PI / 2, 0, 0] })
  c.box(st.rib, 0, 0.78, w * 0.46, w * 0.36, 0.42, 0.12, work)
  gauge(k, -w * 0.08, 0.84, w * 0.46 + 0.07, 0.07)
  gauge(k, w * 0.09, 0.84, w * 0.46 + 0.07, 0.07)
  k.bulb(0, tall / 2, w * 0.2, hot, 1.3, tall * 1.4 + 2)
}
const holo: Draw = (k) => {
  const { c, w, st } = k,
    hue = separatist(k) ? 0xff4a2e : k.theme === 'nomad' ? 0xffb04a : 0x58b8ff
  c.tube(st.low, 0, 0.1, 0, w * 0.7, 0.2, w * 0.7, { ...work, sides: 20 }).tube(
    dark,
    0,
    0.45,
    0,
    w * 0.5,
    0.6,
    w * 0.5,
    { ...work, sides: 12, top: 0.36 },
  )
  c.tube(st.rib, 0, 0.82, 0, w, 0.16, w, { ...shell, sides: 24 }).mesh(
    disc,
    soot,
    0,
    0.91,
    0,
    w * 0.84,
    0.02,
    w * 0.84,
    { rough: 0.15, metal: 0.4 },
  )
  c.mesh(hoop, hue, 0, 0.92, 0, w * 0.86, w * 0.86, w * 0.5, { ...lit(2), rot: [Math.PI / 2, 0, 0] })
  for (let i = 0; i < 6; i++)
    c.at(0, 0, 0, 0, (i / 6) * 6.283, 0, () => keys(k, 0, 0.9, w * 0.46, w * 0.2, 0.08, 0.3, 6))
  k.screen(0, 0.96 + w * 0.34, 0, w * 0.95, w * 0.68, 5, { color: hue })
  k.screen(0, 0.925, 0, w * 0.78, w * 0.78, 2, { color: hue, rx: -Math.PI / 2 })
  k.bulb(0, 1.5, 0, hue, 0.55, 2.4 + w)
}
const gunseat: Draw = (k) => {
  seat(k)
  const { c, st } = k
  for (const s of [-1, 1]) {
    c.limb(iron, [s * 0.34, 0.5, -0.2], [s * 0.22, 0.95, -0.5], 0.03, 0.026, bare)
    c.tube(dark, s * 0.2, 1.02, -0.5, 0.055, 0.2, 0.055, { ...rubber, sides: 7 }).mesh(
      unit,
      0xff4030,
      s * 0.2,
      1.13,
      -0.5,
      0.03,
      0.02,
      0.03,
      lit(1.6),
    )
  }
  c.box(st.low, 0, 0.92, -0.56, 0.34, 0.1, 0.1, work).mesh(
    hoop,
    glowOf(k),
    0,
    1.42,
    -0.62,
    0.42,
    0.42,
    0.3,
    lit(1.6),
  )
  c.mesh(unit, glowOf(k), 0, 1.42, -0.62, 0.3, 0.008, 0.008, lit(1.6)).mesh(
    unit,
    glowOf(k),
    0,
    1.42,
    -0.62,
    0.008,
    0.3,
    0.008,
    lit(1.6),
  )
  c.limb(iron, [0, 0.95, -0.58], [0, 1.22, -0.62], 0.018, 0.018, bare).mesh(
    hoop,
    iron,
    0,
    0.02,
    0,
    1.5,
    1.5,
    1.4,
    { ...bare, rot: [Math.PI / 2, 0, 0] },
  )
  k.screen(-0.42, 1.12, -0.44, 0.24, 0.2, 1, { ry: 0.6 })
  k.screen(0.42, 1.12, -0.44, 0.24, 0.2, 3, { ry: -0.6 })
}
const consoleAt: Draw = (k) => {
  const { c, w, d, st } = k
  c.box(st.low, 0, 0.36, -d * 0.1, w * 0.94, 0.72, d * 0.7, work).box(st.rib, 0, 0.74, 0, w, 0.08, d, shell)
  c.box(dark, 0, 0.8, d * 0.1, w * 0.94, 0.05, d * 0.66, { ...work, rot: [0.18, 0, 0] })
  keys(k, 0, 0.835, d * 0.12, w * 0.86, d * 0.5, 0.18, Math.round(w * 12))
  c.box(st.rib, 0, 1.02, -d * 0.36, w * 0.96, 0.5, 0.08, { ...shell, rot: [-0.2, 0, 0] })
  const n = Math.max(1, Math.round(w / 0.75))
  for (let i = 0; i < n; i++)
    k.screen(
      -w / 2 + (w * (i + 0.5)) / n,
      1.03,
      -d * 0.36 + 0.06,
      (w / n) * 0.84,
      0.36,
      [3, 1, 0, 2][(i + Math.floor(k.rand() * 4)) % 4],
      { rx: -0.2 },
    )
  c.mesh(unit, st.strip, 0, 0.08, d * 0.26, w * 0.8, 0.03, 0.02, lit(1.4))
}
const slab = (k: Kit) => {
  // A figure frozen in a glowing slab.
  const { c, w, tall: h, d } = k
  c.box(iron, 0, h / 2, -d * 0.1, w, h, d * 0.7, { ...work, bevel: 0.05 }).box(
    0x39424a,
    0,
    h / 2,
    d * 0.2,
    w * 0.8,
    h * 0.88,
    d * 0.3,
    { rough: 0.35, metal: 0.6, bevel: 0.05 },
  )
  const g: Finish = { rough: 0.62, metal: 0.4 },
    b = 0x56626c,
    z = d * 0.32,
    u = h / 2.2
  c.ball(b, 0, 1.72 * u, z, 0.2 * u, 0.28 * u, 0.17, g)
    .ball(b, 0, 1.25 * u, z - 0.02, 0.42 * u, 0.7 * u, 0.15, g)
    .ball(b, 0, 0.84 * u, z - 0.03, 0.34 * u, 0.42 * u, 0.14, g)
  for (const s of [-1, 1])
    c.limb(b, [s * 0.1 * u, 0.8 * u, z - 0.03], [s * 0.12 * u, 0.24 * u, z - 0.04], 0.085 * u, 0.06 * u, {
      ...g,
      plain: true,
    })
      .limb(b, [s * 0.24 * u, 1.45 * u, z - 0.03], [s * 0.16 * u, 1.42 * u, z + 0.07], 0.055 * u, 0.04 * u, {
        ...g,
        plain: true,
      })
      .ball(b, s * 0.15 * u, 1.5 * u, z + 0.08, 0.1 * u, 0.13 * u, 0.06, g)
  for (const s of [-1, 1]) {
    c.mesh(unit, 0x66d8ff, s * w * 0.44, h * 0.5, d * 0.27, 0.03, h * 0.7, 0.02, lit(1.7))
    for (let i = 0; i < 4; i++)
      c.mesh(
        unit,
        [0xff5a3a, 0x6fff9a, 0xffc65a][i % 3],
        s * w * 0.34,
        h * (0.06 + i * 0.02),
        d * 0.36,
        0.05,
        0.02,
        0.01,
        lit(1.5),
      )
  }
  k.bulb(0, h * 0.6, d, 0x7fd8ff, 0.35, 2)
}
const bot = (k: Kit, x: number, z: number, s = 1) => {
  // A folded battle bot waiting for orders.
  const { c } = k,
    m = 0x6b5e4e,
    f: Finish = { rough: 0.5, metal: 0.45 }
  c.at(x, 0, z, 0, 0, 0, () => {
    c.box(m, 0, 1.18 * s, 0, 0.3 * s, 0.38 * s, 0.2 * s, { ...f, bevel: 0.04 }).box(
      m,
      0,
      1.6 * s,
      0.1 * s,
      0.15 * s,
      0.14 * s,
      0.34 * s,
      { ...f, bevel: 0.03, rot: [0.5, 0, 0] },
    )
    c.limb(iron, [0, 1.36 * s, 0], [0, 1.54 * s, 0], 0.03 * s, 0.03 * s, { ...f, plain: true }).tube(
      iron,
      0,
      0.92 * s,
      0,
      0.1 * s,
      0.18 * s,
      0.1 * s,
      { ...f, sides: 6 },
    )
    for (const e of [-1, 1]) {
      c.mesh(unit, 0xff3a20, e * 0.045 * s, 1.58 * s, 0.24 * s, 0.03 * s, 0.03 * s, 0.03 * s, lit(2.4))
      c.limb(m, [e * 0.1 * s, 0.86 * s, 0], [e * 0.12 * s, 0.46 * s, 0.1 * s], 0.035 * s, 0.03 * s, {
        ...f,
        plain: true,
      })
        .limb(iron, [e * 0.12 * s, 0.46 * s, 0.1 * s], [e * 0.11 * s, 0.05 * s, -0.02], 0.03 * s, 0.024 * s, {
          ...f,
          plain: true,
        })
        .mesh(unit, m, e * 0.11 * s, 0.03 * s, 0.05 * s, 0.09 * s, 0.05 * s, 0.24 * s, f)
      c.limb(m, [e * 0.2 * s, 1.3 * s, 0], [e * 0.24 * s, 0.98 * s, 0.03], 0.034 * s, 0.028 * s, {
        ...f,
        plain: true,
      }).limb(iron, [e * 0.24 * s, 0.98 * s, 0.03], [e * 0.1 * s, 0.94 * s, 0.22 * s], 0.028 * s, 0.022 * s, {
        ...f,
        plain: true,
      })
    }
  })
}
export { bot }

export const shipProps: Record<string, Draw> = {
  dash: (k) => {
    // The wide instrument shelf under the front window.
    const { c, w, st } = k
    c.at(0, 0, 0.5, 0, 0, 0, () => {
      c.box(st.low, 0, 0.36, -0.1, w * 0.9, 0.72, 0.46, work).box(
        st.rib,
        0,
        0.77,
        -0.08,
        w,
        0.07,
        0.62,
        shell,
      )
      for (const s of [-1, 0, 1])
        c.at(s * w * 0.34, 0.79, 0.06 + Math.abs(s) * 0.1, 0, -s * 0.34, 0, () => {
          c.box(dark, 0, 0.06, 0.02, w * 0.32, 0.06, 0.5, { ...work, rot: [0.32, 0, 0] })
          keys(k, 0, 0.1, 0.12, w * 0.28, 0.26, 0.32, 16)
          k.screen(
            s * w * 0.34 - s * 0.02,
            1.0,
            0.46 + Math.abs(s) * 0.1,
            w * 0.28,
            0.26,
            s < 0 ? 1 : s > 0 ? 3 : 2,
            { rx: -0.5, ry: -s * 0.34 },
          )
          c.box(dark, 0, 0.19, -0.16, w * 0.31, 0.3, 0.07, { ...work, rot: [-0.5, 0, 0] })
        })
      for (const s of [-1, 1])
        c.limb(iron, [s * 0.17, 0.72, 0.3], [s * 0.15, 0.98, 0.42], 0.026, 0.022, bare).tube(
          dark,
          s * 0.13,
          1.0,
          0.43,
          0.05,
          0.2,
          0.05,
          { ...rubber, sides: 7, rot: [0.3, 0, s * 0.35] },
        )
      for (let i = 0; i < 3; i++)
        c.limb(
          steel,
          [w * 0.13 + i * 0.05, 0.84, 0.3],
          [w * 0.13 + i * 0.05, 1.0, 0.24 + i * 0.03],
          0.012,
          0.012,
          { ...bare, plain: true },
        ).mesh(
          bud,
          [A, 0xffc65a, 0xd33a2a][i],
          w * 0.13 + i * 0.05,
          1.01,
          0.24 + i * 0.03,
          0.045,
          0.045,
          0.045,
        )
      c.mesh(unit, st.strip, 0, 0.1, 0.14, w * 0.8, 0.03, 0.02, lit(1.5))
    })
    k.bulb(0, 1.1, 0.9, st.strip, 0.3, 2.2)
  },
  seat,
  gunseat,
  holo,
  reactor,
  core: reactor,
  console: consoleAt,
  desk: consoleAt,
  crate: crate(false),
  bigcrate: crate(true),
  command: (k) => {
    k.c
      .tube(k.st.low, 0, 0.09, 0, 2, 0.18, 2, { ...work, sides: 28 })
      .mesh(hoop, k.st.strip, 0, 0.19, 0, 1.9, 1.9, 0.6, { ...lit(1.5), rot: [Math.PI / 2, 0, 0] })
    k.c.at(0, 0.18, 0, 0, 0, 0, () => seat(k), 1.15)
    for (const s of [-1, 1])
      k.screen(s * 0.62, 1.05, -0.3, 0.34, 0.24, s > 0 ? 0 : 3, { rx: -0.3, ry: -s * 0.7 })
  },
  rail: (k) => {
    const { c, w, st } = k
    for (const x of [-w / 2, 0, w / 2]) c.tube(iron, x, 0.5, 0, 0.06, 1, 0.06, { ...bare, sides: 8 })
    for (const y of [0.55, 1])
      c.tube(y > 0.9 ? st.rib : steel, 0, y, 0, 0.06, w, 0.06, {
        ...bare,
        sides: 8,
        rot: [0, 0, Math.PI / 2],
      })
  },
  screen: (k) => {
    const w = k.p.w ?? 1.4,
      h = k.p.h ?? 0.8,
      y = k.p.y ?? 1.5
    k.c.at(0, -y, 0, 0, 0, 0, () =>
      k.c
        .box(k.st.rib, 0, y, 0.02, w + 0.14, h + 0.14, 0.1, work)
        .box(dark, 0, y, 0.06, w + 0.04, h + 0.04, 0.04, work),
    )
    k.screen(0, 0, 0.09, w, h, Math.floor(k.rand() * 4))
    k.bulb(0, 0, 0.8, k.st.strip, 0.25, 1.6 + w)
  },
  jump: (k) => {
    const { c, st } = k
    for (const x of [-0.5, 0.5])
      c.box(fabric(k), x, 0.46, 0.12, 0.44, 0.1, 0.42, { ...cloth, bevel: 0.04 })
        .box(fabric(k), x, 0.95, -0.08, 0.44, 0.74, 0.09, { ...cloth, bevel: 0.04 })
        .mesh(unit, A, x - 0.12, 0.95, -0.02, 0.05, 0.72, 0.012, cloth)
        .mesh(unit, A, x + 0.12, 0.95, -0.02, 0.05, 0.72, 0.012, cloth)
    c.box(st.low, 0, 0.36, 0, 1.1, 0.1, 0.3, work).box(st.rib, 0, 1.4, -0.1, 1.1, 0.1, 0.12, work)
  },
  medbed: (k) => {
    const { c, w, d, st } = k
    c.box(st.low, 0, 0.25, 0, w * 0.5, 0.5, d * 0.6, shell)
      .box(0xe8eef0, 0, 0.56, 0, w, 0.14, d, { ...shell, bevel: 0.05 })
      .box(separatist(k) ? 0x4a1a18 : 0x7fb6c8, 0, 0.66, 0.02, w * 0.9, 0.1, d * 0.84, {
        ...cloth,
        bevel: 0.05,
      })
      .box(0xf2f4f2, -w * 0.36, 0.74, 0, w * 0.16, 0.1, d * 0.6, { ...cloth, bevel: 0.045 })
    for (const s of [-1, 1])
      c.tube(steel, 0, 1.15, s * d * 0.5, 0.05, 1, 0.05, { ...bare, sides: 8, rot: [0, 0, 0] })
    c.box(st.rib, 0, 1.68, 0, 0.3, 0.1, d + 0.1, shell).mesh(
      unit,
      0x8fffe0,
      0,
      1.62,
      0,
      0.16,
      0.02,
      d * 0.8,
      lit(2),
    )
    k.screen(w * 0.34, 1.25, -d * 0.44, 0.5, 0.34, 1, { color: 0x6fffd0 })
    c.box(st.rib, w * 0.34, 1.25, -d * 0.5, 0.58, 0.42, 0.06, work)
    k.bulb(0, 1.55, 0.1, 0x9fffe8, 0.5, 2.6)
  },
  shelf: (k) => {
    const { c, w, d, st } = k,
      h = k.tall
    for (const s of [-1, 1]) c.box(st.rib, (s * w) / 2, h / 2, 0, 0.06, h, d, work)
    c.box(st.low, 0, h / 2, -d / 2 + 0.02, w, h, 0.04, work)
    for (let y = 0.15; y < h; y += 0.5) {
      c.box(st.rib, 0, y, 0, w, 0.04, d, work)
      for (let x = -w / 2 + 0.16; x < w / 2 - 0.1; x += 0.2 + k.rand() * 0.16) {
        const t = k.rand(),
          q = 0.14 + k.rand() * 0.2
        if (t < 0.4)
          c.box(
            [0xa83a2c, 0x3b6d8c, 0xc7b58a, 0x59684a, 0x8a8f94][Math.floor(k.rand() * 5)],
            x,
            y + 0.02 + q / 2,
            0,
            0.17,
            q,
            d * 0.6,
            { rough: 0.7, bevel: 0.02 },
          )
        else if (t < 0.75)
          c.tube(
            [0x5f9c86, 0xb86a34, 0x8fb0c0, 0x7a5a9c][Math.floor(k.rand() * 4)],
            x,
            y + 0.02 + q / 2,
            0.02,
            0.13,
            q,
            0.13,
            { rough: 0.3, metal: 0.2, sides: 9 },
          )
      }
      c.mesh(unit, st.strip, 0, y - 0.03, d / 2 - 0.02, w * 0.9, 0.015, 0.015, lit(1.2))
    }
  },
  cell: (k) => {
    // Bars of light in a heavy frame. The cage is behind it, toward -z.
    const { c, w, tall: h, st } = k
    for (const s of [-1, 1])
      c.box(st.low, (s * w) / 2, h / 2, 0, 0.18, h, 0.26, { ...work, bevel: 0.04 }).mesh(
        unit,
        0xff5a30,
        (s * w) / 2,
        h * 0.5,
        0.135,
        0.04,
        h * 0.6,
        0.01,
        lit(1.8),
      )
    c.box(st.low, 0, h - 0.1, 0, w, 0.2, 0.26, { ...work, bevel: 0.04 }).box(
      st.low,
      0,
      0.06,
      0,
      w,
      0.12,
      0.26,
      work,
    )
    const n = Math.round(w / 0.24)
    for (let i = 1; i < n; i++) {
      c.mesh(unit, 0xff6a3a, -w / 2 + (w * i) / n, h / 2, 0, 0.025, h - 0.3, 0.025, lit(2.2))
      k.h.mesh(unit, 0xff5a30, -w / 2 + (w * i) / n, h / 2, 0, 0.09, h - 0.3, 0.02)
    }
    c.box(st.rib, w / 2 + 0.02, 1.2, 0.15, 0.2, 0.28, 0.06, work).mesh(
      unit,
      0xff3a20,
      w / 2 + 0.02,
      1.25,
      0.185,
      0.1,
      0.06,
      0.01,
      lit(2),
    )
    k.bulb(0, 1.3, 0.3, 0xff6038, 0.45, 2.6)
  },
  locker: (k) => {
    // Wardrobe: suits on a lit rail, or a refit cradle for machines.
    const { c, w, d, tall: h, st } = k
    c.box(st.low, 0, h / 2, -d * 0.4, w, h, d * 0.2, work)
      .box(st.rib, 0, h - 0.06, 0, w + 0.06, 0.12, d, shell)
      .box(st.rib, 0, 0.06, 0, w + 0.06, 0.12, d, shell)
    for (const s of [-1, 1])
      c.box(st.rib, (s * w) / 2, h / 2, 0, 0.09, h, d, shell).mesh(
        unit,
        st.strip,
        s * (w / 2 - 0.06),
        h / 2,
        d * 0.3,
        0.02,
        h * 0.8,
        0.03,
        lit(1.7),
      )
    if (separatist(k)) {
      c.mesh(hoop, steel, 0, 1.35, 0.05, 0.9, 0.9, 1.4, bare).mesh(
        unit,
        0xff4a30,
        0,
        1.35,
        -d * 0.28,
        0.5,
        0.9,
        0.02,
        lit(0.9),
      )
      for (const s of [-1, 1])
        c.limb(iron, [s * 0.42, 1.8, -0.1], [s * 0.3, 1.45, 0.2], 0.04, 0.03, bare).limb(
          steel,
          [s * 0.3, 1.45, 0.2],
          [s * 0.12, 1.5, 0.28],
          0.025,
          0.012,
          bare,
        )
    } else {
      const n = Math.max(2, Math.round(w / 0.42)),
        pool = pale(k) ? [0xe3e8ec, 0x3c6ea8, 0xe3e8ec, 0x6b7a88] : [0x7a5c3c, 0x4d5b3c, 0x8a3c2c, 0x5a6670]
      c.tube(steel, 0, h - 0.3, 0, 0.035, w * 0.94, 0.035, { ...bare, sides: 6, rot: [0, 0, Math.PI / 2] })
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + (w * (i + 0.5)) / n,
          q = pool[i % pool.length]
        c.box(q, x, 1.32, -0.02, 0.26, 0.62, 0.22, { rough: 0.8, bevel: 0.07 })
          .box(q, x - 0.16, 1.25, -0.02, 0.1, 0.56, 0.14, { rough: 0.8, bevel: 0.05 })
          .box(q, x + 0.16, 1.25, -0.02, 0.1, 0.56, 0.14, { rough: 0.8, bevel: 0.05 })
          .box(dark, x, 0.8, -0.02, 0.24, 0.5, 0.18, { rough: 0.85, bevel: 0.06 })
        c.ball(q, x, 0.3, 0.02, 0.26, 0.26, 0.26, { rough: 0.35, metal: 0.2 }).mesh(
          unit,
          soot,
          x,
          0.31,
          0.14,
          0.18,
          0.05,
          0.04,
          { rough: 0.1, metal: 0.5 },
        )
      }
    }
    k.bulb(0, h * 0.7, d * 0.8, 0xfff0d8, 0.35, 2)
  },
  bunk: (k) => {
    const { c, w, d, st } = k
    for (const y of [0.42, 1.5]) {
      c.box(st.rib, 0, y, 0, w, 0.12, d, shell)
        .box(fabric(k), 0.06, y + 0.12, 0.02, w * 0.86, 0.15, d * 0.86, { ...cloth, bevel: 0.06 })
        .box(0xddd8cc, -w * 0.38, y + 0.22, 0, w * 0.17, 0.11, d * 0.6, { ...cloth, bevel: 0.05 })
      c.box(pale(k) ? 0xdfe5ea : 0xa08a62, w * 0.16, y + 0.2, 0.03, w * 0.55, 0.05, d * 0.88, {
        ...cloth,
        bevel: 0.02,
      }).mesh(unit, st.strip, -w * 0.3, y + 0.62, -d * 0.46, 0.3, 0.03, 0.03, lit(1.6))
    }
    for (const s of [-1, 1]) c.box(st.low, (s * w) / 2, 1, 0, 0.07, 2, d, work)
    c.box(st.low, 0, 0.18, 0, w * 0.96, 0.34, d * 0.9, work)
  },
  rack: (k) => {
    const { c, w, d, st } = k,
      n = Math.max(2, Math.round(w / 0.6))
    c.box(st.low, 0, 1.05, -d * 0.4, w, 2.1, 0.1, work)
      .box(st.rib, 0, 2.08, 0, w + 0.1, 0.14, d, work)
      .box(st.rib, 0, 0.05, 0, w + 0.1, 0.1, d, work)
    for (let i = 0; i <= n; i++) c.box(st.rib, -w / 2 + (w * i) / n, 1.05, -d * 0.15, 0.07, 2, d * 0.6, work)
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / n
      bot(k, x, 0, 1)
      c.mesh(unit, 0xff3a20, x, 1.98, d * 0.3, (w / n) * 0.5, 0.03, 0.02, lit(1.8))
    }
    k.bulb(0, 1.7, 0.6, 0xff4a2c, 0.4, 2.4)
  },
  carbon: slab,
  barrel: (k) => {
    const { c, w, tall: h } = k,
      col = [0x9c5a2c, 0x4d6a72, 0x6d7350, 0xa8a294][Math.floor(k.rand() * 4)]
    c.tube(col, 0, h / 2, 0, w, h, w, { rough: 0.65, metal: 0.3, sides: 14 })
    for (const y of [0.1, 0.38, 0.66, 0.92])
      c.tube(iron, 0, h * y, 0, w * 1.05, 0.05, w * 1.05, { ...bare, sides: 14 })
    c.tube(dark, w * 0.2, h + 0.01, 0, 0.1, 0.04, 0.1, { ...bare, sides: 8 })
  },
  tank: (k) => {
    const { c, h: q, w, tall: h, st } = k
    c.tube(st.low, 0, 0.2, 0, w, 0.4, w, { ...work, sides: 18 }).tube(st.rib, 0, h - 0.15, 0, w, 0.3, w, {
      ...work,
      sides: 18,
    })
    c.mesh(disc, separatist(k) ? 0x5a1410 : 0x145a52, 0, h / 2, 0, w * 0.66, h - 0.6, w * 0.66, {
      glow: 0.55,
      rough: 0.2,
    })
    q.mesh(disc, separatist(k) ? 0xff4a30 : 0x5fffd8, 0, h / 2, 0, w * 0.84, h - 0.6, w * 0.84)
    for (let i = 0; i < 4; i++)
      c.box(
        iron,
        Math.sin(i * 1.571 + 0.78) * w * 0.42,
        h / 2,
        Math.cos(i * 1.571 + 0.78) * w * 0.42,
        0.06,
        h - 0.5,
        0.06,
        work,
      )
    for (let i = 0; i < 8; i++)
      q.mesh(
        bud,
        0xffffff,
        (k.rand() - 0.5) * w * 0.4,
        0.5 + k.rand() * (h - 1),
        (k.rand() - 0.5) * w * 0.4,
        0.05,
      )
    k.bulb(0, h * 0.5, 0.3, separatist(k) ? 0xff5030 : 0x6fffe0, 0.6, 2.4 + w)
  },
  ramp: (k) => {
    // A closed loading ramp with hazard marks and a control post.
    const { c, w, st } = k
    c.box(st.low, 0, 1.1, -0.16, w, 2.2, 0.16, { ...work, bevel: 0.04 })
    for (let i = 0; i < 5; i++) c.box(st.rib, 0, 0.3 + i * 0.42, -0.06, w * 0.86, 0.1, 0.06, work)
    for (const s of [-1, 1]) {
      c.box(st.rib, (s * w) / 2, 1.15, -0.06, 0.2, 2.3, 0.28, { ...work, bevel: 0.03 })
      for (let i = 0; i < 6; i++)
        c.mesh(unit, i % 2 ? dark : 0xe0a526, (s * w) / 2, 0.25 + i * 0.2, 0.086, 0.18, 0.2, 0.006, {
          rough: 0.6,
        })
      c.limb(steel, [s * w * 0.4, 1.9, 0], [s * w * 0.44, 0.15, 0.1], 0.04, 0.04, bare)
    }
    for (let i = 0; i < Math.round(w / 0.3); i++)
      c.mesh(unit, i % 2 ? dark : 0xe0a526, -w / 2 + 0.15 + i * 0.3, 0.012, 0.32, 0.26, 0.012, 0.16, {
        rough: 0.6,
        rot: [0, 0.5, 0],
      })
    c.box(dark, w / 2 - 0.1, 1.3, 0.14, 0.18, 0.3, 0.06, work)
      .mesh(unit, 0x6fff9a, w / 2 - 0.1, 1.36, 0.175, 0.09, 0.07, 0.01, lit(2.2))
      .mesh(unit, 0xffb02a, 0, 2.28, 0, w * 0.5, 0.05, 0.05, lit(1.8))
    k.bulb(0, 2, 0.6, 0xffc060, 0.35, 2.6)
  },
  hatch: (k) => {
    const { c, w, st } = k
    c.tube(st.low, 0, 0.012, 0, w, 0.03, w, { ...work, sides: 24 }).mesh(
      hoop,
      0xff5030,
      0,
      0.03,
      0,
      w * 0.92,
      w * 0.92,
      0.6,
      { ...lit(1.5), rot: [Math.PI / 2, 0, 0] },
    )
    for (let i = 0; i < 6; i++)
      c.mesh(
        unit,
        st.rib,
        Math.sin(i * 1.047) * w * 0.22,
        0.03,
        Math.cos(i * 1.047) * w * 0.22,
        0.03,
        0.012,
        w * 0.42,
        { ...bare, rot: [0, i * 1.047, 0] },
      )
    for (let i = 0; i < 12; i++)
      c.mesh(
        unit,
        i % 2 ? dark : 0xd99a20,
        Math.sin(i * 0.5236) * w * 0.47,
        0.032,
        Math.cos(i * 0.5236) * w * 0.47,
        0.14,
        0.01,
        0.07,
        { rough: 0.6, rot: [0, i * 0.5236, 0] },
      )
  },
  strap: (k) => {
    const { c } = k
    for (const s of [-0.5, 0, 0.5])
      c.mesh(unit, 0xb88a3a, s, 1.1, 0.05, 0.06, 1.9, 0.014, cloth).box(
        steel,
        s,
        1.3,
        0.065,
        0.11,
        0.1,
        0.03,
        bare,
      )
    c.tube(iron, 0, 2.02, 0.05, 0.05, 1.4, 0.05, { ...bare, sides: 6, rot: [0, 0, Math.PI / 2] }).tube(
      iron,
      0,
      0.2,
      0.05,
      0.05,
      1.4,
      0.05,
      { ...bare, sides: 6, rot: [0, 0, Math.PI / 2] },
    )
  },
  arch: (k) => {
    // Pressure door frame, open.
    const { c, st } = k,
      w = k.p.w ?? 2,
      h = k.p.h ?? 2.3,
      t = h > 3.5 ? 0.34 : 0.17
    for (const s of [-1, 1]) {
      c.box(st.rib, s * (w / 2 - t / 2), h / 2, 0, t, h, 0.42, { ...work, bevel: 0.03 }).mesh(
        unit,
        st.strip,
        s * (w / 2 - t - 0.004),
        h * 0.5,
        0,
        0.012,
        h * 0.62,
        0.05,
        lit(1.8),
      )
      c.at(s * (w / 2 - t), h - t, 0, 0, 0, s * 0.785, () =>
        c.box(st.rib, 0, 0, 0, t * 2.6, t * 1.1, 0.38, work),
      )
      c.box(st.low, s * (w / 2 - t / 2), 0.12, 0, t * 1.25, 0.24, 0.5, work)
    }
    c.box(st.rib, 0, h - t / 2, 0, w, t, 0.42, { ...work, bevel: 0.03 }).box(
      A,
      0,
      h - t / 2,
      0,
      w * 0.3,
      t * 0.7,
      0.45,
      work,
    )
    c.mesh(unit, st.low, 0, 0.008, 0, w - t, 0.016, 0.4, { rough: 0.5, metal: 0.5 })
  },
  table: (k) => {
    const { c, w, st } = k,
      wood = k.theme === 'corsair' || k.theme === 'lantern' || k.theme === 'nomad' || k.theme === 'hauler'
    c.tube(iron, 0, 0.37, 0, 0.12, 0.74, 0.12, { ...bare, sides: 10 })
      .tube(dark, 0, 0.03, 0, w * 0.5, 0.06, w * 0.5, { ...bare, sides: 16 })
      .tube(wood ? 0x6b4a2e : st.rib, 0, 0.76, 0, w, 0.07, w, { rough: 0.55, sides: 24 })
      .mesh(hoop, steel, 0, 0.76, 0, w, w, w * 1.2, { ...bare, rot: [Math.PI / 2, 0, 0] })
    for (let i = 0; i < 4; i++) {
      const a = k.rand() * 6.28,
        r = w * (0.15 + k.rand() * 0.2)
      if (i < 3)
        c.tube([0x7fc8d8, 0xd88a3a, 0xe8e2d0][i], Math.sin(a) * r, 0.86, Math.cos(a) * r, 0.08, 0.13, 0.08, {
          rough: 0.25,
          metal: 0.2,
          sides: 9,
          glow: i < 2 ? 0.35 : 0,
        })
      else c.mesh(disc, 0xd9d2c0, Math.sin(a) * r, 0.805, Math.cos(a) * r, 0.24, 0.02, 0.24)
    }
    if (k.theme === 'lantern' || k.theme === 'synod' || k.theme === 'concord') {
      const hue = k.theme === 'synod' ? 0xff4a30 : k.theme === 'lantern' ? 0xffa040 : 0x9fe0ff
      c.tube(hue, 0, 0.9, 0, 0.1, 0.18, 0.1, { ...lit(1.8), sides: 8 })
      k.bulb(0, 1.2, 0, hue, 0.45, 3.2)
    }
  },
  stool: (k) =>
    void k.c
      .tube(iron, 0, 0.22, 0, 0.09, 0.44, 0.09, { ...bare, sides: 8 })
      .tube(dark, 0, 0.02, 0, 0.34, 0.04, 0.34, { ...bare, sides: 12 })
      .tube(fabric(k), 0, 0.47, 0, 0.4, 0.1, 0.4, { ...cloth, sides: 14 }),
  couch: (k) => {
    const { c, w, d, st } = k,
      n = Math.max(2, Math.round(w / 0.75)),
      f = fabric(k)
    c.box(st.low, 0, 0.18, 0, w, 0.3, d * 0.94, work)
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / n
      c.box(f, x, 0.42, 0.06, (w / n) * 0.96, 0.18, d * 0.8, { ...cloth, bevel: 0.07 }).box(
        f,
        x,
        0.74,
        -d * 0.36,
        (w / n) * 0.96,
        0.52,
        0.2,
        { ...cloth, bevel: 0.08, rot: [-0.14, 0, 0] },
      )
    }
    for (const s of [-1, 1])
      c.box(f, s * (w / 2 - 0.08), 0.56, 0.02, 0.16, 0.26, d * 0.86, { ...cloth, bevel: 0.07 })
  },
  bench: (k) => {
    const { c, w, d, st } = k
    for (const s of [-1, 1]) c.box(st.low, s * w * 0.38, 0.2, 0, 0.14, 0.4, d * 0.8, work)
    c.box(k.theme === 'concord' ? 0x9a6b42 : st.rib, 0, 0.45, 0, w, 0.1, d, {
      rough: 0.6,
      bevel: 0.035,
    }).mesh(unit, st.strip, 0, 0.37, 0, w * 0.7, 0.02, d * 0.5, lit(1.2))
  },
  column: (k) => {
    const { c, w, st } = k,
      h = k.tall
    c.tube(st.rib, 0, h / 2, 0, w * 0.8, h, w * 0.8, { ...work, sides: 12 })
      .tube(st.low, 0, 0.2, 0, w, 0.4, w, { ...work, sides: 12 })
      .tube(st.low, 0, h - 0.2, 0, w, 0.4, w, { ...work, sides: 12 })
    for (let i = 0; i < 4; i++)
      c.mesh(
        unit,
        st.strip,
        Math.sin(i * 1.571) * w * 0.4,
        h * 0.5,
        Math.cos(i * 1.571) * w * 0.4,
        0.05,
        h * 0.5,
        0.05,
        lit(1.3),
      )
  },
  generator: (k) => {
    const { c, w, d, st } = k
    c.box(st.low, 0, 0.14, 0, w, 0.28, d, work).tube(st.band, 0, 0.86, 0, 1.06, w * 0.66, 1.06, {
      rough: 0.5,
      metal: 0.35,
      sides: 18,
      rot: [0, 0, Math.PI / 2],
    })
    for (let i = 0; i < 6; i++)
      c.tube(iron, -w * 0.28 + (i * w * 0.56) / 5, 0.86, 0, 1.14, 0.06, 1.14, {
        ...bare,
        sides: 18,
        rot: [0, 0, Math.PI / 2],
      })
    for (const s of [-1, 1])
      c.tube(st.rib, s * w * 0.4, 0.86, 0, 0.8, w * 0.14, 0.8, {
        ...work,
        sides: 14,
        rot: [0, 0, Math.PI / 2],
      })
    c.box(st.rib, w * 0.2, 0.75, d * 0.42, w * 0.4, 0.6, 0.14, work)
    gauge(k, w * 0.12, 0.88, d * 0.42 + 0.08, 0.09)
    gauge(k, w * 0.3, 0.88, d * 0.42 + 0.08, 0.09)
    c.mesh(unit, 0xff9a30, w * 0.2, 0.64, d * 0.42 + 0.075, w * 0.26, 0.05, 0.01, lit(1.8))
    c.limb(iron, [-w * 0.3, 1.2, -d * 0.2], [-w * 0.3, 2.2, -d * 0.4], 0.09, 0.09, { ...bare, plain: true })
  },
  tools: (k) => {
    const { c, w, d, st } = k
    c.box(st.band, 0, 0.44, 0, w, 0.72, d * 0.9, { rough: 0.5, metal: 0.3, bevel: 0.03 }).box(
      0x6b5236,
      0,
      0.84,
      0,
      w + 0.06,
      0.07,
      d,
      { rough: 0.8, bevel: 0.015 },
    )
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 3; i++)
        c.box(st.rib, -w / 3 + (i * w) / 3, 0.2 + j * 0.23, d * 0.45, w * 0.3, 0.2, 0.03, work).mesh(
          unit,
          dark,
          -w / 3 + (i * w) / 3,
          0.25 + j * 0.23,
          d * 0.47,
          w * 0.14,
          0.02,
          0.02,
          bare,
        )
    c.box(st.low, 0, 1.4, -d * 0.44, w, 1, 0.05, work)
    for (let i = 0; i < 9; i++)
      c.mesh(
        unit,
        i % 3 ? steel : st.band,
        -w * 0.42 + i * w * 0.105,
        1.4 + (k.rand() - 0.5) * 0.3,
        -d * 0.4,
        0.035,
        0.24 + k.rand() * 0.24,
        0.03,
        bare,
      )
    c.box(iron, w * 0.22, 0.95, 0, 0.26, 0.16, 0.2, work)
      .ball(steel, -w * 0.2, 0.95, 0.02, 0.18, 0.14, 0.18, bare)
      .mesh(unit, st.strip, 0, 1.95, -d * 0.36, w * 0.8, 0.04, 0.05, lit(2))
    k.bulb(0, 1.8, 0.2, 0xfff0d0, 0.4, 2.4)
  },
  hang: (k) => {
    // Loose cable loops, chains and a hook under the ceiling.
    const { c } = k,
      big = k.p.y! > 5,
      s = big ? 2.2 : 1
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.34 * s,
        l = (0.5 + k.rand() * 0.5) * s,
        dip = (0.14 + k.rand() * 0.22) * s
      let a: [number, number, number] = [-l, 0, z]
      for (let j = 1; j <= 6; j++) {
        const t = j / 6,
          b: [number, number, number] = [-l + 2 * l * t, -dip * 4 * t * (1 - t), z + (k.rand() - 0.5) * 0.05]
        c.limb([0x2a2724, 0x6b3a24, 0x3a4248, 0x8a6a2c][i], a, b, 0.022 * s, 0.022 * s, {
          ...rubber,
          plain: true,
          sides: 5,
        })
        a = b
      }
    }
  },
  ladder: (k) => {
    const { c } = k
    for (const s of [-1, 1]) c.box(steel, s * 0.22, 1.35, -0.05, 0.05, 2.7, 0.06, bare)
    for (let y = 0.25; y < 2.7; y += 0.3)
      c.tube(iron, 0, y, -0.03, 0.035, 0.44, 0.035, { ...bare, sides: 6, rot: [0, 0, Math.PI / 2] })
    c.mesh(hoop, k.st.strip, 0, 2.66, 0.35, 0.9, 0.9, 0.8, { ...lit(1.8), rot: [Math.PI / 2, 0, 0] })
  },
  game: (k) => {
    // Round hologram board with little beasts on it.
    const { c, w, st, h } = k
    c.tube(st.low, 0, 0.3, 0, w * 0.5, 0.6, w * 0.5, { ...work, sides: 18, top: 0.34 }).tube(
      st.rib,
      0,
      0.66,
      0,
      w,
      0.14,
      w,
      { ...shell, sides: 28 },
    )
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 12; i++) {
        const a = ((i + 0.5) / 12) * 6.283,
          q = w * (0.12 + r * 0.12)
        c.mesh(
          unit,
          (i + r) % 2 ? 0xd9c48a : 0x2b2723,
          Math.sin(a) * q,
          0.735,
          Math.cos(a) * q,
          w * 0.05 + r * w * 0.045,
          0.012,
          w * 0.11,
          { rough: 0.4, rot: [0, a, 0], glow: (i + r) % 2 ? 0.25 : 0 },
        )
      }
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4,
        q = w * (0.13 + (i % 3) * 0.12),
        x = Math.sin(a) * q,
        z = Math.cos(a) * q,
        hue = i % 2 ? 0x6fe0ff : 0xffb45a
      h.at(x, 0.75, z, 0, a, 0, () => {
        h.ball(hue, 0, 0.1, 0, 0.09, 0.15, 0.1).ball(hue, 0, 0.21, 0.02, 0.075, 0.07, 0.09)
        for (const s of [-1, 1])
          h.limb(hue, [s * 0.03, 0.07, 0], [s * 0.04, 0, 0], 0.014, 0.012, { plain: true }).limb(
            hue,
            [s * 0.045, 0.14, 0],
            [s * 0.09, 0.19 - (i % 2) * 0.1, 0.03],
            0.012,
            0.01,
            { plain: true },
          )
        if (i % 3 === 0) h.cone(hue, 0, 0.28, 0, 0.03, 0.09)
      })
    }
    k.bulb(0, 1, 0, 0x8fe0ff, 0.5, 2.8)
  },
  curve: (k) => {
    // Bench bent around a table.
    const { c, st } = k,
      r = k.w / 2 + 0.55
    for (let i = 0; i < 9; i++) {
      const a = -1.5 + (i * 3) / 8
      c.at(-Math.sin(a) * r, 0, -Math.cos(a) * r, 0, a, 0, () => {
        const w = (r * 3) / 8
        c.box(st.low, 0, 0.18, 0, w * 1.04, 0.34, 0.5, work)
          .box(0x7a4a2a, 0, 0.42, 0.02, w * 1.02, 0.15, 0.54, { ...cloth, bevel: 0.06 })
          .box(0x7a4a2a, 0, 0.78, -0.24, w * 1.06, 0.56, 0.16, { ...cloth, bevel: 0.07, rot: [-0.12, 0, 0] })
      })
    }
  },
  vend: (k) => {
    const { c, w, d, tall: h } = k,
      hue = [0xff5a9a, 0x4fd8ff, 0xffb03a][Math.floor(k.rand() * 3)]
    c.box(iron, 0, h / 2, 0, w, h, d, { ...work, bevel: 0.05 })
      .box(hue, 0, h * 0.9, d * 0.47, w * 0.86, h * 0.11, 0.05, lit(1.5))
      .box(soot, -w * 0.1, h * 0.58, d * 0.48, w * 0.62, h * 0.46, 0.04, { rough: 0.12, metal: 0.4 })
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 4; i++)
        c.tube(
          [0xe86a3a, 0x58c88a, 0xf0d060, 0x6a9ae8][(i + j) % 4],
          -w * 0.32 + i * w * 0.15,
          h * (0.43 + j * 0.15),
          d * 0.5,
          0.08,
          0.16,
          0.06,
          { glow: 0.7, sides: 7 },
        )
    c.box(dark, 0, h * 0.2, d * 0.48, w * 0.6, h * 0.1, 0.04, work).mesh(
      unit,
      0x6fff9a,
      w * 0.34,
      h * 0.6,
      d * 0.51,
      0.08,
      0.14,
      0.01,
      lit(1.6),
    )
    k.bulb(0, h * 0.7, d, hue, 0.45, 3)
  },
}
