// Furniture for stations: gardens, market, cathedral, hangars. Same conventions as deckprops.
import * as T from 'three'
import { crest } from './deckbays'
import type { Finish } from '../galaxykeepers/clay'
import {
  bare,
  bot,
  bud,
  cloth,
  disc,
  hoop,
  rubber,
  shell,
  unit,
  work,
  type Draw,
  type Kit,
} from './deckprops'
import { dark, iron, lit, soot, steel } from './shipkit'

const leaf = new T.IcosahedronGeometry(0.5, 0),
  cone = new T.ConeGeometry(0.5, 1, 7)
const greens = [0x3a5230, 0x4f6a38, 0x2f4428, 0x66743c]
const bush = (k: Kit, x: number, y: number, z: number, r: number, n: number, pool = greens) => {
  for (let i = 0; i < n; i++) {
    const a = k.rand() * 6.28,
      q = Math.sqrt(k.rand()) * r
    k.c.mesh(
      leaf,
      pool[Math.floor(k.rand() * pool.length)],
      x + Math.sin(a) * q,
      y + k.rand() * r * 0.5,
      z + Math.cos(a) * q,
      r * (0.5 + k.rand() * 0.4),
      r * (0.45 + k.rand() * 0.4),
      r * (0.5 + k.rand() * 0.4),
      { ...cloth, rot: [k.rand(), k.rand() * 3, k.rand()] },
    )
  }
}
// Letters on a 4 by 5 grid, lit strokes merged along rows.
const font: Record<string, string> = {
  A: '0110 1001 1111 1001 1001',
  B: '1110 1001 1110 1001 1110',
  C: '0111 1000 1000 1000 0111',
  D: '1110 1001 1001 1001 1110',
  E: '1111 1000 1110 1000 1111',
  F: '1111 1000 1110 1000 1000',
  G: '0111 1000 1011 1001 0111',
  H: '1001 1001 1111 1001 1001',
  I: '0110 0110 0110 0110 0110',
  K: '1001 1010 1100 1010 1001',
  L: '1000 1000 1000 1000 1111',
  M: '1001 1111 1111 1001 1001',
  N: '1001 1101 1011 1001 1001',
  O: '0110 1001 1001 1001 0110',
  P: '1110 1001 1110 1000 1000',
  Q: '0110 1001 1001 1011 0111',
  R: '1110 1001 1110 1010 1001',
  S: '0111 1000 0110 0001 1110',
  T: '1111 0110 0110 0110 0110',
  U: '1001 1001 1001 1001 0110',
  W: '1001 1001 1111 1111 1001',
  Y: '1001 1001 0110 0110 0110',
  '&': '0100 1010 0100 1011 0110',
}
function word(k: Kit, text: string, width: number, y: number, z: number, hue: number) {
  const q = width / (text.length * 5 - 1),
    f = lit(2.3)
  ;[...text].forEach((ch, i) => {
    font[ch]?.split(' ').forEach((row, r) => {
      for (let a = 0; a < 4; a++) {
        if (row[a] !== '1') continue
        let b = a
        while (row[b + 1] === '1') b++
        k.c.mesh(
          unit,
          hue,
          -width / 2 + (i * 5 + (a + b + 1) / 2) * q,
          y + (2 - r) * q,
          z,
          (b - a + 1) * q * 0.94,
          q * 0.8,
          0.07,
          f,
        )
        a = b
      }
    })
  })
  return q * 5
}
const lampHue = (k: Kit) => (k.theme === 'synod' ? 0xff4a2c : k.theme === 'lantern' ? 0xffa03c : 0x9fdcff)

export const cityProps: Record<string, Draw> = {
  fountain: (k) => {
    const { c, w, st, h } = k,
      stone: Finish = { rough: 0.5, bevel: 0.04 }
    c.tube(st.rib, 0, 0.26, 0, w, 0.52, w, { ...stone, sides: 40 }).tube(
      0x14506a,
      0,
      0.5,
      0,
      w * 0.88,
      0.1,
      w * 0.88,
      { rough: 0.05, metal: 0.3, sides: 40, glow: 0.12 },
    )
    c.mesh(hoop, st.strip, 0, 0.53, 0, w * 0.92, w * 0.92, w * 0.5, { ...lit(1.2), rot: [Math.PI / 2, 0, 0] })
    const s = w / 7
    c.tube(st.rib, 0, 0.9 * s, 0, 1.1 * s, 1.1 * s, 1.1 * s, { ...stone, sides: 20, top: 0.34 })
      .tube(st.rib, 0, 1.55 * s, 0, 2.9 * s, 0.22 * s, 2.9 * s, { ...stone, sides: 30 })
      .tube(0x2a7f9c, 0, 1.64 * s, 0, 2.6 * s, 0.08, 2.6 * s, { rough: 0.05, sides: 30, glow: 0.2 })
    for (let i = 0; i < 3; i++)
      c.mesh(hoop, 0xd8b25a, 0, 2.9 * s, 0, 1.9 * s, 1.9 * s, 1.9 * s, {
        rough: 0.25,
        metal: 0.8,
        rot: [0.5 + i * 1.05, i * 1.1, 0],
      })
    c.ball(0xbfe8ff, 0, 2.9 * s, 0, 0.8 * s, 0.8 * s, 0.8 * s, lit(1.5))
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283
      let p: [number, number, number] = [Math.sin(a) * 1.35 * s, 1.66 * s, Math.cos(a) * 1.35 * s]
      for (let j = 1; j <= 5; j++) {
        const t = j / 5,
          r = (1.35 + t * 1.3) * s,
          q: [number, number, number] = [
            Math.sin(a) * r,
            (1.66 + 0.5 * t - 1.65 * t * t) * s,
            Math.cos(a) * r,
          ]
        h.limb(0x8fd8ff, p, q, 0.04 * s, 0.05 * s, { plain: true, sides: 5 })
        p = q
      }
    }
    k.bulb(0, 3 * s, 0, 0xaee4ff, 0.8, w * 1.4)
  },
  tree: (k) => {
    const { c, w, st } = k,
      s = w / 1.6,
      dry = [0x5a4a2a, 0x6e5a30, 0x4a4426, 0x3f4a28]
    c.tube(st.rib, 0, 0.3, 0, w * 1.3, 0.6, w * 1.3, { rough: 0.5, sides: 18 }).tube(
      0x3e2f22,
      0,
      0.58,
      0,
      w * 1.14,
      0.1,
      w * 1.14,
      { ...cloth, sides: 18 },
    )
    bush(k, 0, 0.6, 0, w * 0.5, 4, dry)
    let a: [number, number, number] = [0, 0.5, 0]
    const tip: [number, number, number][] = []
    for (let i = 0; i < 3; i++) {
      const b: [number, number, number] = [
        a[0] + (k.rand() - 0.5) * 0.5,
        a[1] + 1.1 * s,
        a[2] + (k.rand() - 0.5) * 0.5,
      ]
      c.limb(0x4a3a2c, a, b, (0.19 - i * 0.04) * s, (0.15 - i * 0.04) * s, { ...cloth, plain: true })
      a = b
      if (i)
        for (let j = 0; j < 3; j++) {
          const t = k.rand() * 6.28,
            q: [number, number, number] = [
              b[0] + Math.sin(t) * 1.3 * s,
              b[1] + (0.5 + k.rand() * 0.5) * s,
              b[2] + Math.cos(t) * 1.3 * s,
            ]
          c.limb(0x4a3a2c, b, q, 0.08 * s, 0.03 * s, { ...cloth, plain: true })
          tip.push(q)
        }
    }
    // Smoke and a year without rain took most of the leaves.
    for (const q of tip) {
      c.limb(0x4a3a2c, q, [q[0] * 1.35, q[1] + 0.5 * s, q[2] * 1.35], 0.03 * s, 0.01, {
        ...cloth,
        plain: true,
      })
      if (k.p.n && k.rand() < 0.75) bush(k, q[0], q[1] - 0.1, q[2], 0.5 * s, 7, dry)
    }
  },
  planter: (k) => {
    const { c, w, st } = k
    c.tube(st.rib, 0, 0.28, 0, w, 0.56, w, { rough: 0.5, sides: 20 })
      .mesh(hoop, st.strip, 0, 0.1, 0, w * 1.01, w * 1.01, 0.8, { ...lit(1.1), rot: [Math.PI / 2, 0, 0] })
      .tube(0x3e2f22, 0, 0.55, 0, w * 0.9, 0.06, w * 0.9, { ...cloth, sides: 18 })
    if (k.theme === 'lantern')
      for (let i = 0; i < 6; i++)
        c.mesh(
          cone,
          0x6a8a5a,
          (k.rand() - 0.5) * w * 0.5,
          0.9,
          (k.rand() - 0.5) * w * 0.5,
          0.2,
          0.5 + k.rand() * 0.9,
          0.2,
          cloth,
        )
    else {
      bush(k, 0, 0.62, 0, w * 0.36, 12)
      for (let i = 0; i < 9; i++)
        c.mesh(
          bud,
          [0xff8a6a, 0xffd25a, 0xf4f0ff, 0xb78aff][i % 4],
          (k.rand() - 0.5) * w * 0.7,
          0.85 + k.rand() * w * 0.14,
          (k.rand() - 0.5) * w * 0.7,
          0.13,
          0.1,
          0.13,
          { rough: 0.7, glow: 0.12 },
        )
    }
  },
  pillar: (k) => {
    // Square cathedral pier with buttress steps and a red seam.
    const { c, w, st } = k,
      h = k.tall
    c.box(st.rib, 0, h / 2, 0, w * 0.72, h, w * 0.72, { ...work, bevel: w * 0.08 })
    for (const [y, q, t] of [
      [0.3, 1, 0.6],
      [0.9, 0.9, 0.6],
      [h - 0.4, 1.05, 0.8],
      [h - 1.1, 0.88, 0.6],
    ] as const)
      c.box(st.low, 0, y, 0, w * q, t, w * q, { ...work, bevel: 0.05 })
    for (let i = 0; i < 4; i++)
      c.at(0, 0, 0, 0, (i * Math.PI) / 2, 0, () => {
        c.box(st.low, 0, h / 2, w * 0.38, w * 0.34, h - 2.4, w * 0.1, work).mesh(
          unit,
          st.strip,
          0,
          h * 0.5,
          w * 0.434,
          w * 0.05,
          (h - 3) * 0.86,
          0.012,
          lit(1.5),
        )
        for (let y = 3; y < h - 2; y += 2.6) c.box(iron, 0, y, w * 0.42, w * 0.44, 0.22, w * 0.1, work)
      })
  },
  banner: (k) => {
    const { c } = k,
      h = k.p.h ?? 4,
      w = k.p.w ?? 1,
      top = h * 1.28,
      blue = k.theme === 'concord',
      col = blue ? 0x24508f : 0x8f1813,
      fold = blue ? 0x1d4379 : 0x7c1511
    c.tube(iron, 0, top, 0.22, 0.09, w * 1.25, 0.09, { ...bare, sides: 8, rot: [0, 0, Math.PI / 2] })
    for (let i = 0; i < 8; i++)
      c.mesh(
        unit,
        i % 2 ? col : fold,
        -w / 2 + (w * (i + 0.5)) / 8,
        top - h / 2 + (i === 3 || i === 4 ? -0.12 * w : 0.06 * w),
        0.2 + Math.sin(i * 1.5) * 0.035,
        w / 7.6,
        h + (i === 3 || i === 4 ? 0.3 * w : 0),
        0.03,
        cloth,
      )
    if (blue) return void crest(k, 0, top - h * 0.38, 0.27, w * 0.32, 0xe6edf2)
    // The order's mark: a split wheel.
    c.mesh(hoop, 0xe9dcc8, 0, top - h * 0.36, 0.27, w * 0.6, w * 0.6, w * 0.8, { rough: 0.7, glow: 0.1 })
    for (let i = 0; i < 3; i++)
      c.mesh(unit, 0xe9dcc8, 0, top - h * 0.36, 0.27, w * 0.07, w * 0.76, 0.02, {
        rough: 0.7,
        glow: 0.1,
        rot: [0, 0, (i * Math.PI) / 3],
      })
    c.mesh(unit, 0x1a1a1c, 0, top - h * 0.72, 0.26, w * 0.8, w * 0.07, 0.02, cloth).mesh(
      unit,
      0x1a1a1c,
      0,
      top - h * 0.78,
      0.26,
      w * 0.8,
      w * 0.03,
      0.02,
      cloth,
    )
  },
  rug: (k) => {
    const w = k.p.w ?? 2,
      d = k.p.d ?? 4
    k.c.mesh(unit, 0x451110, 0, 0.012, 0, w, 0.014, d, cloth)
    for (const s of [-1, 1])
      k.c.mesh(unit, 0x8a6a3c, s * w * 0.44, 0.021, 0, w * 0.03, 0.006, d * 0.99, { rough: 0.6, metal: 0.4 })
  },
  brazier: (k) => {
    const { c, w, h, st } = k
    c.tube(st.low, 0, 0.08, 0, w * 0.8, 0.16, w * 0.8, { ...work, sides: 10 })
      .tube(iron, 0, 0.5, 0, w * 0.22, 0.8, w * 0.22, { ...bare, sides: 8 })
      .tube(iron, 0, 1, 0, w, 0.3, w, { ...bare, sides: 12, top: 0.62 })
      .mesh(disc, 0xff8a30, 0, 1.13, 0, w * 0.86, 0.06, w * 0.86, lit(2.4))
    for (let i = 0; i < 7; i++)
      h.mesh(
        cone,
        i % 2 ? 0xff8a2a : 0xff5216,
        (k.rand() - 0.5) * w * 0.5,
        1.4,
        (k.rand() - 0.5) * w * 0.5,
        w * 0.34,
        0.5 + k.rand() * 0.6,
        w * 0.34,
      )
    k.bulb(0, 1.7, 0, 0xff8038, 0.95, 5.5)
  },
  throne: (k) => {
    const { c, w, tall: h, st } = k,
      f: Finish = { ...work, bevel: 0.05 }
    c.box(st.low, 0, 0.12, 0.1, w, 0.24, w, f)
      .box(st.rib, 0, 0.5, 0, w * 0.5, 0.55, w * 0.46, f)
      .box(0x6e1814, 0, 0.8, -0.02, w * 0.42, 0.1, w * 0.4, { ...cloth, bevel: 0.04 })
    c.box(st.rib, 0, h * 0.5, w * 0.25, w * 0.54, h * 0.9, 0.18, f).mesh(
      unit,
      st.strip,
      0,
      h * 0.62,
      w * 0.25 - 0.1,
      w * 0.06,
      h * 0.5,
      0.02,
      lit(1.8),
    )
    for (const s of [-1, 1]) {
      c.box(st.low, s * w * 0.3, 0.9, 0, w * 0.1, 0.12, w * 0.46, f)
      for (let i = 0; i < 4; i++)
        c.box(
          st.low,
          s * w * (0.2 + i * 0.08),
          h * (0.95 - i * 0.12),
          w * 0.28,
          w * 0.06,
          h * (0.5 - i * 0.07),
          0.1,
          { ...f, rot: [0, 0, -s * (0.12 + i * 0.16)] },
        )
    }
    k.bulb(0, h * 0.6, -0.8, 0xff4a30, 0.5, 4)
  },
  statue: (k) => {
    // Robed giant leaning on a blade; the republic one points to the lanes.
    const { c, w, tall: h } = k,
      red = k.theme === 'synod' || k.theme === 'separatist',
      m = red ? 0x3a3c42 : 0xb9b2a0,
      f: Finish = { rough: red ? 0.45 : 0.7, metal: red ? 0.5 : 0 },
      u = (h * 0.84) / 2
    c.box(k.st.low, 0, h * 0.06, 0, w, h * 0.12, w, { ...work, bevel: 0.06 }).box(
      k.st.rib,
      0,
      h * 0.13,
      0,
      w * 0.86,
      h * 0.04,
      w * 0.86,
      { ...work, bevel: 0.03 },
    )
    c.at(
      0,
      h * 0.15,
      0,
      0,
      0,
      0,
      () => {
        c.tube(m, 0, 0.5, 0, 0.66, 1, 0.5, { ...f, sides: 14, top: 0.3 })
        for (let i = 0; i < 9; i++)
          c.limb(
            m,
            [Math.sin(i * 0.7) * 0.32, 0.02, Math.cos(i * 0.7) * 0.25],
            [Math.sin(i * 0.7) * 0.17, 0.95, Math.cos(i * 0.7) * 0.13],
            0.045,
            0.02,
            { ...f, plain: true },
          )
        c.ball(m, 0, 1.24, 0, 0.5, 0.62, 0.32, f)
          .ball(m, 0, 1.68, 0.02, 0.22, 0.27, 0.24, f)
          .ball(m, 0, 1.72, -0.03, 0.3, 0.34, 0.3, f)
        if (red) c.mesh(unit, 0xff3a20, 0, 1.69, 0.135, 0.13, 0.02, 0.02, lit(2.2))
        for (const s of [-1, 1]) {
          c.ball(m, s * 0.25, 1.42, 0, 0.2, 0.2, 0.22, f)
          if (red)
            c.limb(m, [s * 0.26, 1.4, 0], [s * 0.22, 1.08, 0.2], 0.08, 0.07, f).limb(
              m,
              [s * 0.22, 1.08, 0.2],
              [s * 0.03, 0.96, 0.33],
              0.07,
              0.05,
              f,
            )
        }
        if (red)
          c.box(iron, 0, 0.46, 0.36, 0.09, 0.95, 0.035, work)
            .box(iron, 0, 0.95, 0.36, 0.34, 0.05, 0.06, work)
            .tube(dark, 0, 1.06, 0.36, 0.05, 0.2, 0.05, { ...bare, sides: 7 })
        else
          c.limb(m, [0.26, 1.4, 0], [0.48, 1.66, 0.16], 0.08, 0.065, f)
            .limb(m, [0.48, 1.66, 0.16], [0.62, 1.98, 0.3], 0.06, 0.035, f)
            .limb(m, [-0.26, 1.4, 0], [-0.3, 1.02, 0.1], 0.08, 0.065, f)
            .limb(m, [-0.3, 1.02, 0.1], [-0.12, 0.92, 0.27], 0.06, 0.05, f)
      },
      u,
    )
    k.bulb(0, h * 0.4, w, lampHue(k), 0.4, h)
  },
  wartable: (k) => {
    const { c, w, st } = k
    c.tube(st.low, 0, 0.35, 0, w * 0.72, 0.7, w * 0.72, { ...work, sides: 12 })
      .tube(st.rib, 0, 0.84, 0, w, 0.18, w, { ...work, sides: 12 })
      .mesh(disc, soot, 0, 0.94, 0, w * 0.86, 0.02, w * 0.86, { rough: 0.15, metal: 0.5 })
      .mesh(hoop, 0xff3a20, 0, 0.95, 0, w * 0.9, w * 0.9, w * 0.5, { ...lit(2), rot: [Math.PI / 2, 0, 0] })
    k.screen(0, 0.96, 0, w * 0.82, w * 0.82, 2, { rx: -Math.PI / 2, color: 0xff4a2c })
    k.screen(0, 0.95 + w * 0.26, 0, w * 0.9, w * 0.5, 5, { color: 0xff5a38 })
    k.screen(0, 0.95 + w * 0.26, 0, w * 0.9, w * 0.5, 5, { color: 0xff5a38, ry: Math.PI / 2 })
    for (let i = 0; i < 12; i++)
      c.at(0, 0, 0, 0, (i / 12) * 6.283, 0, () =>
        c.mesh(unit, i % 3 ? 0xff4a2c : 0xffc46a, 0, 0.94, w * 0.47, w * 0.08, 0.02, 0.08, lit(1.5)),
      )
    k.bulb(0, 1.8, 0, 0xff4a30, 0.9, w * 1.6 + 1)
  },
  gate: (k) => {
    // Hangar mouth: a heavy frame around a thin field that keeps the air in.
    const { c, st } = k,
      w = k.p.w ?? 20,
      h = k.p.h ?? 10
    for (const s of [-1, 1]) {
      c.box(st.low, (s * (w + 1)) / 2, h / 2, 0, 1.4, h + 1, 1.2, { ...work, bevel: 0.15 })
      for (let y = 0.8; y < h; y += 1.5)
        c.mesh(unit, Math.round(y / 1.5) % 2 ? 0xe0a526 : dark, s * (w / 2 - 0.24), y, 0.4, 0.06, 1, 0.5, {
          rough: 0.6,
        }).mesh(unit, lampHue(k), s * (w / 2 + 0.5), y, 0.62, 0.3, 0.16, 0.04, lit(2))
    }
    c.box(st.low, 0, h + 0.3, 0, w + 2.4, 1.2, 1.2, { ...work, bevel: 0.15 })
    for (let i = 0; i < w / 2.4; i++)
      c.mesh(unit, lampHue(k), -w / 2 + 1.2 + i * 2.4, h - 0.32, 0.1, 1.2, 0.06, 0.3, lit(2.2))
    for (let i = 0; i < w / 1.2; i++)
      c.mesh(unit, i % 2 ? 0xe0a526 : dark, -w / 2 + 0.6 + i * 1.2, 0.015, 0.9, 1, 0.014, 0.5, {
        rough: 0.6,
        rot: [0, 0.5, 0],
      })
    k.screen(0, h / 2, -0.25, w, h, 4, { color: k.theme === 'synod' ? 0xff5a38 : 0x58b4ff })
    k.bulb(0, h * 0.5, 2.5, k.theme === 'synod' ? 0xff6a48 : 0x8fc8ff, 0.8, w * 0.7)
  },
  padring: (k) => {
    const { c } = k,
      w = k.p.w ?? 16
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * 6.283
      if (i % 12 === 0) continue
      c.mesh(
        unit,
        i % 2 ? 0xe0a526 : 0x23262a,
        Math.sin(a) * w * 0.48,
        0.014,
        Math.cos(a) * w * 0.48,
        w * 0.06,
        0.014,
        0.34,
        { rough: 0.6, rot: [0, a, 0] },
      )
    }
    for (let i = 0; i < 16; i++)
      c.mesh(
        disc,
        lampHue(k),
        Math.sin(i * 0.3927) * w * 0.44,
        0.02,
        Math.cos(i * 0.3927) * w * 0.44,
        0.24,
        0.03,
        0.24,
        lit(2),
      )
    for (const s of [-1, 1])
      c.mesh(unit, 0xd8dce0, s * w * 0.1, 0.014, 0, w * 0.025, 0.014, w * 0.4, { rough: 0.6 })
  },
  mast: (k) => {
    const { c, tall: h } = k
    c.tube(iron, 0, h / 2, 0, 0.18, h, 0.18, { ...bare, sides: 8 }).box(dark, 0, h, 0, 1.2, 0.4, 0.3, work)
    for (const s of [-1, 1]) c.mesh(unit, 0xfff0d0, s * 0.3, h, 0.16, 0.44, 0.26, 0.03, lit(2.6))
    k.bulb(0, h, 1, 0xfff0d0, 0.6, 9)
  },
  bar: (k) => {
    const { c, w, d, st } = k
    if (w === d) return // drawn by barring
    c.box(st.low, 0, 0.5, -d * 0.06, w, 1, d * 0.72, { ...work, bevel: 0.04 }).box(
      k.theme === 'concord' ? 0xe8ecee : k.theme === 'synod' ? 0x18191c : 0x6b4528,
      0,
      1.06,
      0.02,
      w + 0.1,
      0.1,
      d,
      { rough: 0.3, metal: 0.1, bevel: 0.03 },
    )
    const n = Math.round(w / 0.9)
    for (let i = 0; i < n; i++)
      c.box(st.band, -w / 2 + (w * (i + 0.5)) / n, 0.52, d * 0.3, (w / n) * 0.84, 0.7, 0.05, {
        ...shell,
        rough: 0.5,
      })
    c.mesh(unit, lampHue(k), 0, 0.97, d * 0.44, w * 0.98, 0.04, 0.03, lit(2))
      .mesh(unit, lampHue(k), 0, 0.08, d * 0.34, w * 0.98, 0.04, 0.03, lit(1.5))
      .tube(0xb58a42, 0, 0.2, d * 0.5, 0.06, w * 0.96, 0.06, {
        rough: 0.3,
        metal: 0.8,
        sides: 7,
        rot: [0, 0, Math.PI / 2],
      })
    for (let i = 0; i < n; i++)
      if (k.rand() < 0.6)
        c.tube(
          [0x7fe0d8, 0xff9a4a, 0xe86aa0, 0xd8d2c0][Math.floor(k.rand() * 4)],
          -w / 2 + (w * (i + 0.5)) / n,
          1.2,
          k.rand() * 0.2,
          0.1,
          0.18,
          0.1,
          { rough: 0.2, glow: 0.5, sides: 8 },
        )
    if (w > 3.5)
      for (let i = 0; i < w / 1.5 - 1; i++)
        c.at(
          -w / 2 + 1 + i * 1.5,
          0,
          d / 2 + 0.42,
          0,
          0,
          0,
          () =>
            void c
              .tube(iron, 0, 0.36, 0, 0.09, 0.72, 0.09, { ...bare, sides: 8 })
              .tube(dark, 0, 0.02, 0, 0.36, 0.04, 0.36, { ...bare, sides: 12 })
              .tube(0x7a2f2a, 0, 0.77, 0, 0.4, 0.1, 0.4, { ...cloth, sides: 14 }),
        )
    k.bulb(0, 1.3, d * 0.8, lampHue(k), 0.6, 3 + w * 0.5)
  },
  barring: (k) => {
    // Round bar with a tower of bottles in the middle.
    const { c, st } = k,
      n = 20
    for (let i = 0; i < n; i++)
      c.at(0, 0, 0, 0, (i / n) * 6.283, 0, () => {
        c.box(st.low, 0, 0.5, 2.45, 0.82, 1, 0.4, { ...work, bevel: 0.03 })
          .box(st.band, 0, 0.5, 2.68, 0.66, 0.7, 0.05, shell)
          .box(0x7a4e2c, 0, 1.06, 2.5, 0.86, 0.1, 0.66, { rough: 0.3, metal: 0.1, bevel: 0.02 })
          .mesh(unit, 0xffa03c, 0, 0.96, 2.76, 0.84, 0.04, 0.03, lit(2.2))
        if (i % 2)
          c.tube(iron, 0, 0.36, 3.25, 0.09, 0.72, 0.09, { ...bare, sides: 8 }).tube(
            0x8a3428,
            0,
            0.77,
            3.25,
            0.42,
            0.1,
            0.42,
            { ...cloth, sides: 14 },
          )
        else if (k.rand() < 0.7)
          c.tube([0x7fe0d8, 0xff9a4a, 0xe86aa0][i % 3], 0, 1.2, 2.6, 0.1, 0.18, 0.1, {
            rough: 0.2,
            glow: 0.6,
            sides: 8,
          })
      })
    for (let t = 0; t < 4; t++) {
      const r = 0.95 - t * 0.16,
        y = 1 + t * 0.55
      c.tube(0x5a3c24, 0, y, 0, r * 2, 0.07, r * 2, { rough: 0.5, sides: 20 }).mesh(
        hoop,
        0xffb050,
        0,
        y - 0.05,
        0,
        r * 1.96,
        r * 1.96,
        0.9,
        { ...lit(2), rot: [Math.PI / 2, 0, 0] },
      )
      for (let i = 0; i < 14 - t * 2; i++) {
        const a = (i / (14 - t * 2)) * 6.283,
          q = [0x5fd8b0, 0xff8a3a, 0xd85a9a, 0x6a9aff, 0xffd060][Math.floor(k.rand() * 5)]
        c.tube(q, Math.sin(a) * r * 0.84, y + 0.18, Math.cos(a) * r * 0.84, 0.13, 0.28, 0.13, {
          rough: 0.15,
          glow: 0.45,
          sides: 7,
        }).tube(q, Math.sin(a) * r * 0.84, y + 0.37, Math.cos(a) * r * 0.84, 0.05, 0.14, 0.05, {
          rough: 0.15,
          sides: 6,
        })
      }
    }
    c.tube(iron, 0, 1.6, 0, 0.3, 3.2, 0.3, { ...bare, sides: 10 })
    k.bulb(0, 2.4, 0, 0xffa850, 1.2, 8)
  },
  bottles: (k) => {
    const { c, st } = k,
      w = k.p.w ?? 6
    c.box(st.low, 0, 1.9, 0, w, 2.2, 0.1, { ...work, bevel: 0.03 }).mesh(
      unit,
      lampHue(k),
      0,
      1.95,
      0.06,
      w * 0.94,
      1.9,
      0.01,
      lit(0.5),
    )
    for (let j = 0; j < 4; j++) {
      c.box(st.rib, 0, 1.05 + j * 0.5, 0.2, w, 0.05, 0.36, shell)
      for (let i = 0; i < w / 0.24; i++) {
        if (k.rand() < 0.16) continue
        const q = [0x5fd8b0, 0xff8a3a, 0xd85a9a, 0x6a9aff, 0xffd060, 0xe8e6e0][Math.floor(k.rand() * 6)],
          x = -w / 2 + 0.16 + i * 0.24,
          t = 0.2 + k.rand() * 0.12
        c.tube(q, x, 1.08 + j * 0.5 + t / 2, 0.22, 0.12, t, 0.12, { rough: 0.15, glow: 0.35, sides: 6 }).tube(
          q,
          x,
          1.1 + j * 0.5 + t,
          0.22,
          0.045,
          0.1,
          0.045,
          { rough: 0.15, sides: 5 },
        )
      }
    }
    k.bulb(0, 2, 0.9, lampHue(k), 0.7, 4 + w * 0.4)
  },
  stage: (k) => {
    const { c, w, st } = k
    c.tube(st.low, 0, 0.22, 0, w, 0.44, w, { ...work, sides: 30 }).tube(
      k.theme === 'concord' ? 0x9a6b42 : 0x3a2a22,
      0,
      0.47,
      0,
      w * 0.97,
      0.06,
      w * 0.97,
      { rough: 0.45, sides: 30 },
    )
    for (let i = 0; i < 18; i++)
      c.mesh(
        disc,
        i % 2 ? 0xff5aa0 : 0x5ad8ff,
        Math.sin(i * 0.349) * w * 0.5,
        0.3,
        Math.cos(i * 0.349) * w * 0.5,
        0.14,
        0.14,
        0.14,
        lit(2),
      )
    k.bulb(0, 3, 0.5, 0xff6ab0, 0.8, w * 1.2)
    k.bulb(1.5, 2.4, 1, 0x5ad8ff, 0.6, w)
  },
  band: (k) => {
    // Instruments: glowing drums, a bent horn, a keyboard ring. Musicians are people, not furniture.
    const { c } = k
    c.at(0, 0.5, 0, 0, 0, 0, () => {
      for (const [x, z, r] of [
        [-1.3, 0.2, 0.34],
        [-0.9, -0.3, 0.26],
        [-1.7, -0.3, 0.42],
      ] as const)
        c.tube(0x8a3a2a, x, 0.45, z, r * 2, 0.6, r * 2, { rough: 0.4, sides: 16 }).mesh(
          disc,
          0xffe0b0,
          x,
          0.76,
          z,
          r * 1.9,
          0.03,
          r * 1.9,
          { glow: 0.5 },
        )
      c.tube(iron, 1.3, 0.5, -0.3, 0.08, 1, 0.08, { ...bare, sides: 8 })
      for (let i = 0; i < 9; i++)
        c.at(
          1.3,
          1,
          -0.3,
          0,
          -1.3 + i * 0.32,
          0,
          () =>
            void c.box(i % 2 ? 0xe8e2d2 : 0x2a2a2e, 0, 0, 0.5, 0.15, 0.05, 0.4, { rough: 0.3, bevel: 0.01 }),
        )
      let a: [number, number, number] = [0.15, 1.5, -0.5]
      for (let i = 1; i < 9; i++) {
        const t = i * 0.55,
          b: [number, number, number] = [
            0.15 + Math.sin(t) * 0.24,
            1.5 - i * 0.12,
            -0.5 + Math.cos(t) * 0.24 - 0.24,
          ]
        c.limb(0xd8a84a, a, b, 0.03 + i * 0.006, 0.036 + i * 0.006, { rough: 0.25, metal: 0.8, plain: true })
        a = b
      }
      c.tube(0xd8a84a, a[0], a[1] - 0.16, a[2], 0.18, 0.36, 0.18, {
        rough: 0.25,
        metal: 0.8,
        sides: 14,
        top: 1.1,
        rot: [2.6, 0, 0],
      })
    })
  },
  arcade: (k) => {
    const { c, w, h, st } = k
    c.tube(st.low, 0, 0.4, 0, w * 0.62, 0.8, w * 0.62, { ...work, sides: 10 })
      .tube(st.band, 0, 0.84, 0, w, 0.14, w, { ...shell, sides: 10 })
      .mesh(disc, soot, 0, 0.92, 0, w * 0.86, 0.03, w * 0.86, { rough: 0.1, metal: 0.5 })
      .mesh(hoop, 0xff5aa0, 0, 0.93, 0, w * 0.92, w * 0.92, w * 0.6, {
        ...lit(2.2),
        rot: [Math.PI / 2, 0, 0],
      })
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698,
        r = w * (i % 2 ? 0.3 : 0.16)
      h.mesh(
        i % 3 ? leaf : cone,
        [0x5ae0ff, 0xff6ab0, 0xffd05a][i % 3],
        Math.sin(a) * r,
        1.06,
        Math.cos(a) * r,
        0.14,
        0.2 + (i % 3) * 0.07,
        0.14,
      )
    }
    k.screen(0, 1.7, 0, w * 0.9, w * 0.5, 1, { color: 0xff6ab0 })
    k.bulb(0, 1.3, 0, 0xff6ab0, 0.7, 4)
  },
  sign: (k) => {
    const w = k.p.w ?? 4,
      text = k.p.text ?? '',
      hue =
        k.theme === 'lantern'
          ? [0xff4f9a, 0xffb03a, 0x4fe0ff, 0xff6a3a, 0x9f7fff, 0x6fffa0][text.length % 6]
          : k.theme === 'synod'
            ? 0xff4a30
            : 0xbfe6ff
    k.c.at(0, k.p.y ? 0 : 0, 0.34, 0, 0, 0, () => {
      const t = word(k, text, w, 0, 0.1, hue)
      k.c.box(dark, 0, 0, 0, w + 0.5, t + 0.44, 0.1, { ...work, bevel: 0.04 })
      for (const s of [-1, 1])
        k.c
          .mesh(unit, hue, 0, s * (t / 2 + 0.16), 0.06, w + 0.3, 0.04, 0.03, lit(1.6))
          .box(iron, s * w * 0.4, 0, -0.2, 0.1, 0.1, 0.4, work)
    })
    k.bulb(0, 0, 1.5, hue, 0.9, 4 + w)
  },
  gantry: (k) => {
    // Round plinth with four arms for the ship display.
    const { c, w, st } = k
    c.tube(st.low, 0, 0.2, 0, w, 0.4, w, { ...work, sides: 32 })
      .tube(soot, 0, 0.42, 0, w * 0.9, 0.06, w * 0.9, { rough: 0.15, metal: 0.5, sides: 32 })
      .mesh(hoop, lampHue(k), 0, 0.46, 0, w * 0.92, w * 0.92, w * 0.5, {
        ...lit(2),
        rot: [Math.PI / 2, 0, 0],
      })
    for (let i = 0; i < 4; i++)
      c.at(0, 0, 0, 0, i * 1.571 + 0.785, 0, () => {
        c.box(st.rib, 0, 1.1, w * 0.55, 0.5, 2.2, 0.5, { ...work, bevel: 0.06 })
          .limb(st.band, [0, 2.2, w * 0.55], [0, 4.2, w * 0.62], 0.2, 0.15, work)
          .limb(st.band, [0, 4.2, w * 0.62], [0, 4.9, w * 0.3], 0.14, 0.09, work)
          .box(iron, 0, 4.8, w * 0.26, 0.3, 0.3, 0.5, work)
          .mesh(unit, lampHue(k), 0, 4.7, w * 0.2, 0.2, 0.1, 0.1, lit(2.6))
          .ball(iron, 0, 4.2, w * 0.62, 0.5, 0.5, 0.5, bare)
      })
    k.bulb(0, 2.4, 0, lampHue(k), 1, w * 1.6)
  },
  scope: (k) => {
    const { c } = k
    for (let i = 0; i < 3; i++)
      c.limb(iron, [0, 1.2, 0], [Math.sin(i * 2.094) * 0.5, 0.02, Math.cos(i * 2.094) * 0.5], 0.035, 0.03, {
        ...bare,
        plain: true,
      })
    c.at(
      0,
      1.4,
      0,
      0.35,
      0,
      0,
      () =>
        void c
          .tube(0xd0a040, 0, 0, -0.35, 0.28, 1.3, 0.28, {
            rough: 0.3,
            metal: 0.75,
            sides: 14,
            rot: [Math.PI / 2, 0, 0],
          })
          .tube(0xe8ecee, 0, 0, 0.4, 0.2, 0.4, 0.2, { ...bare, sides: 12, rot: [Math.PI / 2, 0, 0] })
          .tube(dark, 0, 0, 0.66, 0.13, 0.14, 0.13, { ...rubber, sides: 10, rot: [Math.PI / 2, 0, 0] }),
    )
  },
  mirror: (k) => {
    const { c, st } = k
    c.box(st.rib, 0, 1.2, 0.14, 1.5, 2.3, 0.14, { ...shell, bevel: 0.06 }).box(
      0xbfd0da,
      0,
      1.2,
      0.2,
      1.24,
      2.04,
      0.05,
      { rough: 0.02, metal: 1 },
    )
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++)
        c.mesh(bud, 0xfff0d8, s * 0.69, 0.4 + i * 0.32, 0.23, 0.09, 0.09, 0.09, lit(2.2))
    k.bulb(0, 1.4, 1, 0xfff0d8, 0.4, 3)
  },
  board: (k) => {
    // Mission wall: one big display and smaller ones around it.
    const { c, w, d, tall: h, st } = k
    c.box(st.low, 0, h / 2 + 0.1, 0, w, h, d * 0.5, { ...work, bevel: 0.06 }).box(
      st.rib,
      0,
      0.5,
      d * 0.3,
      w * 0.94,
      0.14,
      d * 0.5,
      shell,
    )
    k.screen(0, h * 0.62, d * 0.27, w * 0.5, h * 0.56, 0, { color: lampHue(k) })
    for (const s of [-1, 1]) {
      k.screen(s * w * 0.37, h * 0.76, d * 0.27, w * 0.2, h * 0.26, s > 0 ? 2 : 3, { color: 0xffc46a })
      k.screen(s * w * 0.37, h * 0.46, d * 0.27, w * 0.2, h * 0.26, s > 0 ? 1 : 0, { color: lampHue(k) })
    }
    for (let i = 0; i < 10; i++)
      c.mesh(
        unit,
        i % 3 ? steel : 0xffb03a,
        -w * 0.4 + i * w * 0.089,
        0.59,
        d * 0.36,
        w * 0.05,
        0.03,
        0.08,
        i % 3 ? bare : lit(1.5),
      )
    c.mesh(unit, lampHue(k), 0, h + 0.08, d * 0.28, w * 0.9, 0.06, 0.05, lit(2))
    k.bulb(0, h * 0.6, 1.2, lampHue(k), 0.8, 3 + w)
  },
  stall: (k) => {
    // Market stall with an awning, goods and hanging lamps.
    const { c, w, d, st } = k,
      n = k.p.n ?? 0,
      hues = [
        [0xc2452c, 0xe8cfa0],
        [0x2f7f86, 0xe8cfa0],
        [0xb8862c, 0x5a2f1e],
        [0x6a4a8a, 0xd8c8a8],
        [0x4f7a3c, 0xe0d0a0],
        [0xa83a5a, 0xe8d0b0],
      ][n % 6]
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        c.tube(
          0x4a3626,
          x * (w / 2 - 0.08),
          z > 0 ? 1.15 : 1.4,
          z * (d / 2 - 0.08),
          0.1,
          z > 0 ? 2.3 : 2.8,
          0.1,
          { rough: 0.8, sides: 7 },
        )
    c.box(0x5c4630, 0, 0.48, d * 0.18, w, 0.92, d * 0.56, { rough: 0.8, bevel: 0.03 })
      .box(0x7a5c3c, 0, 0.97, d * 0.2, w + 0.1, 0.07, d * 0.62, { rough: 0.8, bevel: 0.015 })
      .box(st.low, 0, 1.2, -d * 0.46, w, 2.3, 0.05, work)
    for (let i = 0; i < 9; i++)
      c.mesh(
        unit,
        hues[i % 2],
        -w / 2 + (w * (i + 0.5)) / 9,
        2.56 + (i % 2) * 0.01,
        0.12,
        w / 9,
        0.05,
        d * 1.36,
        { ...cloth, rot: [0.28, 0, 0] },
      ).mesh(unit, hues[i % 2], -w / 2 + (w * (i + 0.5)) / 9, 2.2, d * 0.77, w / 9.2, 0.26, 0.03, cloth)
    for (let i = 0; i < 16; i++) {
      const x = -w * 0.44 + (i % 8) * w * 0.125,
        z = d * (0.08 + Math.floor(i / 8) * 0.26),
        t = (n + Math.floor(i / 4)) % 4
      if (t === 0)
        for (let j = 0; j < 3; j++)
          c.mesh(
            bud,
            [0xe86a2c, 0xc83a5a, 0x8ab83a][(n + i) % 3],
            x + (j - 1) * 0.1,
            1.08,
            z + (j % 2) * 0.1,
            0.15,
            0.15,
            0.15,
            { rough: 0.5 },
          )
      else if (t === 1)
        c.tube([0x5fd8c0, 0xffa040, 0xb06aff][(i + n) % 3], x, 1.14, z, 0.14, 0.3, 0.14, {
          rough: 0.15,
          glow: 0.7,
          sides: 7,
        })
      else if (t === 2)
        c.box([steel, iron, 0x9a7a3a][i % 3], x, 1.09, z, 0.26, 0.16, 0.18, {
          ...work,
          rot: [0, k.rand() * 2, 0],
        }).tube(dark, x, 1.2, z, 0.08, 0.14, 0.08, { ...bare, sides: 6 })
      else c.mesh(disc, [0xc8803a, 0x8a5a2c][i % 2], x, 1.05, z, 0.26, 0.09, 0.26, { rough: 0.9 })
    }
    for (let i = 0; i < 3; i++) {
      const hue = [0xffb050, 0xff7a3a, 0xffd080][i],
        x = (i - 1) * w * 0.33
      c.limb(dark, [x, 2.5, d * 0.62], [x, 2.0, d * 0.62], 0.01, 0.01, { ...bare, plain: true })
        .ball(hue, x, 1.9, d * 0.62, 0.24, 0.28, 0.24, lit(2))
        .tube(iron, x, 2.05, d * 0.62, 0.14, 0.05, 0.14, { ...bare, sides: 8 })
    }
    k.bulb(0, 1.8, d * 0.8, 0xffa850, 0.9, 5)
  },
  botline: (k) => {
    // Conveyor with bots in every stage of assembly, and arms over them.
    const { c, w, st } = k
    c.box(st.low, 0, 0.35, 0, w, 0.5, 1.9, { ...work, bevel: 0.05 }).box(
      soot,
      0,
      0.63,
      0,
      w * 0.995,
      0.06,
      1.5,
      rubber,
    )
    for (let x = -w / 2 + 0.3; x < w / 2; x += 0.6) c.mesh(unit, iron, x, 0.67, 0, 0.06, 0.03, 1.46, bare)
    for (const s of [-1, 1])
      c.mesh(unit, 0xff4a2c, 0, 0.45, s * 0.96, w * 0.97, 0.05, 0.03, lit(1.8)).box(
        st.rib,
        0,
        0.66,
        s * 0.86,
        w,
        0.14,
        0.16,
        work,
      )
    const n = Math.round(w / 2.2)
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / n
      c.at(x, 0.66, 0, 0, Math.PI / 2, 0, () => {
        if (i > n * 0.55) bot(k, 0, 0, 1)
        else if (i > n * 0.25) c.at(0, -0.7, 0, 0, 0, 0, () => bot(k, 0, 0, 0.98))
        else
          c.box(0x6b5e4e, 0, 0.2, 0, 0.3, 0.38, 0.2, work)
            .box(0x6b5e4e, 0.4, 0.1, 0.3, 0.15, 0.14, 0.34, work)
            .limb(iron, [-0.4, 0.06, -0.3], [-0.35, 0.06, 0.3], 0.04, 0.03, { ...bare, plain: true })
      })
      if (i % 2) continue
      c.at(x + 1, 0, -1.25, 0, 0, 0, () => {
        const reach = 0.5 + k.rand() * 0.5
        c.tube(st.rib, 0, 0.5, 0, 0.6, 1, 0.6, { ...work, sides: 12 })
          .ball(0xc87a2a, 0, 1.15, 0, 0.5, 0.5, 0.5, work)
          .limb(0xc87a2a, [0, 1.15, 0], [0, 2.5, -0.1], 0.14, 0.11, work)
          .limb(0xc87a2a, [0, 2.5, -0.1], [-reach, 2.35, 1], 0.1, 0.07, work)
          .limb(iron, [-reach, 2.35, 1], [-reach, 1.95, 1.15], 0.05, 0.02, bare)
        if (i % 4 === 0) {
          k.h.mesh(bud, 0xffc080, -reach, 1.9, 1.15, 0.3, 0.3, 0.3)
          k.bulb(-reach, 1.9, 1.15, 0xffb060, 0.5, 4)
        }
      })
    }
    k.bulb(0, 1.2, 1.5, 0xff5a38, 0.5, 7)
  },
}
