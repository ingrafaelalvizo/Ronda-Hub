// Houses, halls and town plans. Each world has its own building style.
import type { PlanetId } from './data'
import {
  barrels,
  colors,
  crates,
  drum,
  flag,
  lampPost,
  rail,
  room,
  stairs,
  type Fin,
  type Kit,
  type Skin,
} from './ground-kit'

type R = () => number
const metal: Fin = { metal: 0.7, rough: 0.38 }
export type Style = { skin: Skin; lamp: number; pave: number; cloth: number[]; folkName: string }
const skin = (
  wall: number,
  wall2: number,
  trim: number,
  roof: number,
  floor: number,
  glow: number,
  fin?: Fin,
): Skin => ({ wall, wall2, trim, roof, floor, glow, fin })
export const styles: Record<PlanetId, Style> = {
  solace: {
    skin: skin(0xefeae0, 0xd9d2c4, 0xb08a4a, 0x3f7f8c, 0xb9a88c, 0xffd9a0, { rough: 0.62 }),
    lamp: 0xffd9a0,
    pave: 0xcfc6b4,
    cloth: [0x2f6fa5, 0xe0b040, 0xffffff, 0xb24a3a],
    folkName: 'terrace',
  },
  kharat: {
    skin: skin(0xd9b384, 0xc59a68, 0x6f4a30, 0xcfa574, 0xa9825a, 0xffb060, { rough: 0.95 }),
    lamp: 0xffb060,
    pave: 0xc9a273,
    cloth: [0xc4563a, 0xd9a441, 0x6f4f8c, 0x2f7f7a],
    folkName: 'dust',
  },
  veyra: {
    skin: skin(0x8a6644, 0x6e4f35, 0x4a3323, 0x55683a, 0x7d5d40, 0xffc872, { rough: 0.9 }),
    lamp: 0x9dffc8,
    pave: 0x8a7658,
    cloth: [0x4f8f5f, 0xd9a441, 0x8c4a6b, 0xe6dcc0],
    folkName: 'root',
  },
  nerith: {
    skin: skin(0xdfe6ea, 0xb9c6cd, 0x3f5866, 0xc9d5db, 0x77858d, 0xa8e6ff, { rough: 0.4 }),
    lamp: 0xa8e6ff,
    pave: 0x8d9aa2,
    cloth: [0xe07a3a, 0x2f7f9a, 0xf0f0ea, 0xd9c04a],
    folkName: 'tide',
  },
  morrow: {
    skin: skin(0x857a7c, 0x5f565a, 0xa85c38, 0x4f484c, 0x6f6668, 0xff6a30, { rough: 0.6, metal: 0.25 }),
    lamp: 0xff7a3a,
    pave: 0x7a7072,
    cloth: [0x7a1f1a, 0x3a3a40, 0x9a5a2a],
    folkName: 'forge',
  },
  hyoth: {
    skin: skin(0xc9d2d8, 0x8f9ca6, 0xd9772f, 0xdfe8ee, 0x6a747c, 0xffcf8a, { rough: 0.6 }),
    lamp: 0xffcf8a,
    pave: 0x9aa9b5,
    cloth: [0xd9772f, 0x3f6f9a, 0x8a3a3a],
    folkName: 'frost',
  },
}

// ---- Furniture ----
function table(k: Kit, x: number, z: number, c: number, seat: number, n = 3) {
  k.tube(c, x, 0.78, z, 1.3, 0.1, 1.3, { rough: 0.5 })
    .tube(colors.dark, x, 0.42, z, 0.2, 0.72, 0.2, metal)
    .block(x, z, 0, 0.84, { r: 0.6 })
  k.fine(() => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + 0.4
      k.tube(seat, x + Math.cos(a) * 1.1, 0.45, z + Math.sin(a) * 1.1, 0.46, 0.12, 0.46, { rough: 0.6 }).tube(
        colors.dark,
        x + Math.cos(a) * 1.1,
        0.22,
        z + Math.sin(a) * 1.1,
        0.1,
        0.42,
        0.1,
        metal,
      )
    }
    k.tube(0x4fb0a0, x + 0.2, 0.91, z - 0.1, 0.11, 0.18, 0.11, { glow: 0.5, rough: 0.2 }).tube(
      0xd9a441,
      x - 0.25,
      0.89,
      z + 0.18,
      0.1,
      0.14,
      0.1,
      { glow: 0.4, rough: 0.2 },
    )
  })
}
function shelves(k: Kit, x: number, z: number, yaw: number, w: number, r: R, c: number) {
  k.at(x, 0, z, yaw, () => {
    k.box(c, 0, 1.05, 0, w, 2.1, 0.12, { rough: 0.8 }).block(0, -0.2, 0, 2.1, { w, d: 0.55 })
    for (let j = 0; j < 4; j++) k.box(c, 0, 0.14 + j * 0.62, -0.24, w, 0.06, 0.5, { rough: 0.8 })
    k.fine(() => {
      for (let j = 0; j < 3; j++)
        for (let a = -w / 2 + 0.25; a < w / 2 - 0.1; a += 0.32 + r() * 0.3) {
          const h = 0.16 + r() * 0.26,
            p = [0xb5743f, 0x5f8f8a, 0xd9c9a0, 0x8c4a3a, 0x54606b][Math.floor(r() * 5)]
          if (r() < 0.5) k.tube(p, a, 0.17 + j * 0.62 + h / 2, -0.24, 0.2, h, 0.2, { rough: 0.4, sides: 8 })
          else k.box(p, a, 0.17 + j * 0.62 + h / 2, -0.24, 0.24, h, 0.26, { rough: 0.7 })
        }
    })
  })
}
export type Use = 'home' | 'cantina' | 'shop' | 'barracks' | 'vault' | 'lab' | 'empty'
// Fills a room whose door is on the front wall.
export function furnish(k: Kit, use: Use, w: number, d: number, s: Style, r: R) {
  const { skin: q } = s,
    c = q.trim
  k.tube(0xffe2b8, 0, 2.95, 0, 0.9, 0.08, 0.9, { glow: 1.8 }).lamp(0, 2.5, 0, 0xffd2a0, 2)
  if (use === 'cantina') {
    const z = d / 2 - 2.7
    k.box(c, 0, 0.55, z, w * 0.52, 1.1, 0.7, { rough: 0.6, solid: true }).box(
      q.wall2,
      0,
      1.13,
      z - 0.06,
      w * 0.64,
      0.09,
      0.95,
      { rough: 0.25, metal: 0.2 },
    )
    k.box(s.lamp, 0, 0.16, z - 0.37, w * 0.5, 0.05, 0.03, { glow: 2.4 })
    shelves(k, 0, d / 2 - 0.55, 0, w * 0.6, r, c)
    k.post('folk', 0, z + 1.15, 0)
      .post('folk', -1.6, z - 1.1, Math.PI)
      .post('folk', 1.9, z - 1.2, Math.PI - 0.3)
    for (const [x, zz] of [
      [-w * 0.28, -d * 0.1],
      [w * 0.29, -d * 0.16],
      [-w * 0.3, -d * 0.34],
      [w * 0.05, 0],
    ])
      table(k, x, zz, q.wall2, c)
    k.fine(() => {
      for (let i = 0; i < 5; i++)
        k.tube(c, -w * 0.24 + i * w * 0.12, 0.72, z - 0.95, 0.42, 0.1, 0.42, { rough: 0.5 }).tube(
          colors.steel,
          -w * 0.24 + i * w * 0.12,
          0.35,
          z - 0.95,
          0.09,
          0.7,
          0.09,
          metal,
        )
    })
    k.box(s.cloth[0], -w / 2 + 0.5, 2.2, 0, 0.06, 1.3, 2.4, { rough: 0.9 })
  } else if (use === 'shop') {
    k.box(c, w * 0.12, 0.5, d * 0.12, w * 0.45, 1, 0.8, { rough: 0.7, solid: true }).box(
      q.wall2,
      w * 0.12,
      1.03,
      d * 0.12,
      w * 0.47,
      0.08,
      0.95,
      { rough: 0.4 },
    )
    shelves(k, 0, d / 2 - 0.55, 0, w * 0.75, r, c)
    shelves(k, -w / 2 + 0.55, 0, Math.PI / 2, d * 0.5, r, c)
    k.post('folk', w * 0.12, d * 0.12 + 1.1, 0).spot('buyer', w * 0.12, 0, d * 0.12 - 1.1, {
      label: 'Trade with the merchant',
    })
    crates(k, w * 0.3, -d * 0.3, 2, r)
  } else if (use === 'barracks') {
    for (const sx of [-1, 1])
      for (let i = 0; i < 2; i++) {
        const z = -d * 0.12 + i * d * 0.32,
          x = sx * (w / 2 - 1.5)
        for (const y of [0.5, 1.6])
          k.box(c, x, y, z, 2, 0.12, 1, metal).box(
            s.cloth[i % s.cloth.length],
            x,
            y + 0.14,
            z,
            1.9,
            0.16,
            0.92,
            { rough: 0.95 },
          )
        k.block(x, z, 0, 1.8, { w: 2, d: 1 })
        for (const e of [-0.95, 0.95]) k.box(colors.dark, x + e, 0.95, z, 0.08, 1.9, 1, metal)
      }
    k.box(c, 0, 0.9, d / 2 - 0.9, 3, 1.8, 0.6, { ...metal, solid: true })
    k.fine(() => {
      for (let i = 0; i < 4; i++)
        k.box(colors.black, -1.05 + i * 0.7, 1.1, d / 2 - 1.24, 0.12, 1.1, 0.1, metal)
    })
    k.post('guard', 1.2, d / 2 - 2, Math.PI).post('guard', -1.4, 0, 0)
  } else if (use === 'vault') {
    for (const sx of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const z = -d * 0.2 + i * 1.9
        k.box(colors.steel, sx * (w / 2 - 1), 0.9, z, 1, 1.8, 1.6, { ...metal, solid: true })
        k.fine(() => {
          for (let j = 0; j < 6; j++)
            k.box(
              0x5a636b,
              sx * (w / 2 - 1.53),
              0.35 + Math.floor(j / 2) * 0.55,
              z - 0.38 + (j % 2) * 0.76,
              0.06,
              0.46,
              0.66,
              metal,
            ).box(
              s.lamp,
              sx * (w / 2 - 1.57),
              0.42 + Math.floor(j / 2) * 0.55,
              z - 0.38 + (j % 2) * 0.76,
              0.04,
              0.05,
              0.16,
              { glow: 2 },
            )
        })
      }
    const z = d / 2 - 1.8
    k.tube(colors.dark, 0, 0.3, z, 2.6, 0.6, 2.6, { ...metal, solid: true })
      .tube(0xc9a14a, 0, 1.25, z, 1.3, 1.3, 1.3, { metal: 0.9, rough: 0.3, solid: true, sides: 8 })
      .ring(s.lamp, 0, 1.3, z, 0.82, 0.05, { glow: 2.6, rot: [Math.PI / 2, 0, 0] })
    k.spot('vault', 0, 0, z - 2, { label: 'Crack the vault', r: 2.6 })
    k.post('guard', -1.7, z - 2, 0).post('guard', 1.7, z - 2, 0)
  } else if (use === 'lab') {
    for (const sx of [-1, 1]) {
      const x = sx * (w / 2 - 1.4)
      k.tube(colors.dark, x, 0.2, d * 0.15, 1.6, 0.4, 1.6, metal)
        .tube(0x8fe0d8, x, 1.5, d * 0.15, 1.3, 2.3, 1.3, { rough: 0.1, glow: 0.35, solid: true })
        .tube(colors.dark, x, 2.8, d * 0.15, 1.6, 0.4, 1.6, metal)
    }
    k.box(c, 0, 0.6, d / 2 - 1.1, w * 0.5, 1.2, 0.9, { ...metal, solid: true }).box(
      s.lamp,
      0,
      1.6,
      d / 2 - 0.8,
      w * 0.45,
      0.8,
      0.06,
      { glow: 1.1 },
    )
    k.post('folk', 0, d / 2 - 2.3, Math.PI)
  } else if (use === 'home') {
    k.box(c, w / 2 - 1.5, 0.3, d / 2 - 1.6, 2.1, 0.6, 1.2, { rough: 0.8, solid: true }).box(
      s.cloth[1],
      w / 2 - 1.5,
      0.66,
      d / 2 - 1.6,
      2,
      0.2,
      1.1,
      { rough: 0.95 },
    )
    table(k, -w * 0.2, d * 0.1, q.wall2, c, 2)
    shelves(k, -w * 0.15, d / 2 - 0.55, 0, w * 0.4, r, c)
    k.box(s.cloth[0], 0, 0.13, -d * 0.1, 2.4, 0.03, 1.7, { rough: 1 }).post('folk', w * 0.14, d * 0.02, 0.6)
  }
}

// ---- Shells ----
type Shell = { w: number; d: number; tall: number; use: Use; open: boolean; r: R }
function terrace(k: Kit, s: Style, o: Shell) {
  const { skin: q } = s,
    { w, d, tall, r } = o,
    h = 3.9
  if (o.open) room(k, w, d, h, q, [{ side: 0 }])
  else room(k, w, d, h, q, [])
  if (!o.open)
    k.box(q.trim, 0, 1.35, -d / 2 - 0.02, 2, 2.7, 0.16, { rough: 0.5 }).box(
      q.roof,
      0,
      1.35,
      -d / 2 - 0.08,
      1.6,
      2.4,
      0.1,
      { rough: 0.35 },
    )
  // Rounded corner piers, stepped upper floors and a slim dome.
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      k.tube(q.wall2, a * (w / 2 - 0.1), h / 2 - 0.2, b * (d / 2 - 0.1), 1.1, h + 0.8, 1.1, {
        rough: 0.6,
        solid: true,
      })
  k.box(q.trim, 0, h + 0.36, 0, w + 0.7, 0.16, d + 0.7, { metal: 0.6, rough: 0.35 })
  let y = h + 0.3,
    fw = w * 0.72,
    fd = d * 0.72
  for (let i = 1; i < tall; i++) {
    const fh = 3.3
    k.box(q.wall, 0, y + fh / 2, d * 0.06 * i, fw, fh, fd, { rough: 0.62, bevel: 0.1, solid: true }).box(
      q.trim,
      0,
      y + fh + 0.06,
      d * 0.06 * i,
      fw + 0.4,
      0.16,
      fd + 0.4,
      { metal: 0.6, rough: 0.35 },
    )
    k.fine(() => {
      for (let j = 0; j < 3; j++)
        k.box(q.glow, (j - 1) * fw * 0.29, y + fh * 0.55, d * 0.06 * i - fd / 2 - 0.04, 0.7, 1.9, 0.1, {
          glow: 0.85,
          rough: 0.3,
        }).dome(q.trim, (j - 1) * fw * 0.29, y + fh * 0.55 + 0.95, d * 0.06 * i - fd / 2, 0.95, 0.5, 0.3, {
          metal: 0.5,
          rough: 0.4,
        })
    })
    y += fh + 0.1
    fw *= 0.74
    fd *= 0.74
  }
  const top = d * 0.06 * (tall - 1)
  if (r() < 0.7) {
    const dw = Math.min(fw, fd) * 1.12
    k.tube(q.wall2, 0, y + 0.35, top, dw, 0.8, dw, { rough: 0.6, sides: 24 }).dome(
      q.roof,
      0,
      y + 0.7,
      top,
      dw * 0.96,
      dw * 0.95,
      dw * 0.96,
      { metal: 0.35, rough: 0.3 },
    )
    k.cone(q.trim, 0, y + 0.7 + dw * 0.62, top, 0.22, 2.2, 0.22, { metal: 0.9, rough: 0.25 })
  } else
    for (let i = 0; i < 5; i++)
      k.ball(
        [0x5f8f4a, 0x7ba65a, 0x4a7a44][i % 3],
        (i - 2) * fw * 0.2,
        y + 0.35,
        top + (r() - 0.5) * fd * 0.5,
        1 + r() * 0.7,
        0.9 + r() * 0.5,
        1,
        { rough: 0.95 },
      )
  // Hanging planters.
  k.fine(() => {
    for (const a of [-1, 1]) {
      k.box(q.wall2, a * w * 0.33, 0.45, -d / 2 - 0.55, 1.9, 0.6, 0.6, { rough: 0.7, solid: true })
      for (let i = 0; i < 5; i++)
        k.ball(
          [0x5f8f4a, 0xd9577a, 0x7ba65a, 0xf0c050, 0x6b9a52][i],
          a * w * 0.33 - 0.7 + i * 0.35,
          0.92 + (i % 2) * 0.12,
          -d / 2 - 0.55,
          0.48,
          0.44,
          0.48,
          { rough: 0.95 },
        )
    }
  })
}
function adobe(k: Kit, s: Style, o: Shell) {
  const { skin: q } = s,
    { r } = o,
    rad = Math.min(o.w, o.d) / 2,
    h = 3.2
  if (o.open) drum(k, rad, h, q, 2.9, { dome: 0.3 })
  else {
    k.tube(q.wall, 0, h / 2 - 0.3, 0, rad * 2, h + 0.6, rad * 2, {
      rough: 0.95,
      top: 0.47,
      sides: 22,
      solid: true,
    }).dome(q.roof, 0, h - 0.05, 0, rad * 1.9, rad * 1.1, rad * 1.9, { rough: 0.95 })
    k.box(q.trim, 0, 1.25, -rad + 0.05, 1.7, 2.5, 0.5, { rough: 0.9 }).box(
      0x3a5f66,
      0,
      1.2,
      -rad - 0.14,
      1.3,
      2.2,
      0.2,
      { metal: 0.4, rough: 0.6 },
    )
  }
  if (o.tall > 1) {
    k.tube(q.wall, rad * 0.55, 3.3, rad * 0.5, rad * 0.95, 7.6, rad * 0.95, {
      rough: 0.95,
      top: 0.42,
      solid: true,
    }).dome(q.roof, rad * 0.55, 7.05, rad * 0.5, rad * 0.84, rad * 0.5, rad * 0.84, { rough: 0.95 })
    k.fine(() => {
      for (const a of [-0.5, 0.5])
        k.tube(
          q.glow,
          rad * 0.55 + Math.sin(a) * rad * 0.45,
          5.4,
          rad * 0.5 - Math.cos(a) * rad * 0.45,
          0.5,
          0.9,
          0.3,
          { glow: 1, sides: 8 },
        )
    })
  }
  // Moisture stacks, cables and an awning on poles.
  const a = r() * 6.28,
    sx = Math.cos(a) * rad * 0.5,
    sz = Math.sin(a) * rad * 0.5
  k.tube(colors.steel, sx, h + rad * 0.3 + 0.6, sz, 0.3, 5.4, 0.3, metal).tube(
    q.trim,
    sx,
    h + rad * 0.3,
    sz,
    0.8,
    0.9,
    0.8,
    { rough: 0.9 },
  )
  for (let i = 0; i < 3; i++)
    k.tube(colors.steel, sx, h + rad * 0.3 + 1.7 + i * 0.5, sz, 0.95 - i * 0.2, 0.1, 0.95 - i * 0.2, metal)
  k.fine(() => {
    // Small windows, clay pipes and roof beams all around.
    for (let i = 0; i < 9; i++) {
      const b = 0.7 + i * 0.61,
        x = -Math.sin(b) * rad,
        z = -Math.cos(b) * rad
      k.box(colors.wood, x * 1.02, 2.72, z * 1.02, 0.18, 0.18, 0.9, { rough: 0.9, rot: [0, b, 0] })
      if (!o.open && i % 3 === 1)
        k.box(q.trim, x, 1.7, z, 1.1, 1.1, 0.24, { rough: 0.9, rot: [0, b, 0], bevel: 0.06 }).box(
          q.glow,
          x * 1.02,
          1.7,
          z * 1.02,
          0.7,
          0.7,
          0.16,
          { glow: 0.9, rot: [0, b, 0] },
        )
    }
  })
  if (r() < 0.75) {
    const c = s.cloth[Math.floor(r() * s.cloth.length)]
    k.box(c, 0, 2.95, -rad - 1.3, 3.6, 0.07, 2.6, { rough: 0.95, rot: [-0.16, 0, 0] })
    for (const e of [-1, 1])
      k.tube(colors.wood, e * 1.7, 1.3, -rad - 2.5, 0.12, 2.7, 0.12, { rough: 0.9, solid: true })
  }
  k.fine(() => barrels(k, rad * 0.75, -rad * 0.95, 2, 0x8a6a4a))
}
function hut(k: Kit, s: Style, o: Shell) {
  const { skin: q } = s,
    { w, d, r } = o,
    h = 3.1
  room(k, w, d, h, q, o.open ? [{ side: 0 }] : [], { roof: true })
  if (!o.open) k.box(q.trim, 0, 1.25, -d / 2 - 0.03, 1.7, 2.5, 0.14, { rough: 0.9 })
  // Log posts, and a steep living roof.
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      k.limb(q.trim, [a * w * 0.52, -0.8, b * d * 0.52], [a * w * 0.47, h + 0.5, b * d * 0.47], 0.3, 0.22, {
        rough: 0.95,
      }).block(a * w * 0.5, b * d * 0.5, -0.5, h, { r: 0.3 })
  const peak = 2.6 + o.tall * 0.9,
    slope = Math.atan2(peak, w / 2 + 0.9),
    len = Math.hypot(peak, w / 2 + 0.9)
  for (const a of [-1, 1]) {
    k.box(q.roof, a * (w / 4 + 0.4), h + peak / 2 + 0.1, 0, len, 0.34, d + 1.9, {
      rough: 1,
      rot: [0, 0, -a * slope],
    })
    k.fine(() => {
      for (let i = 0; i < 7; i++) {
        const t = r(),
          zz = (r() - 0.5) * (d + 1)
        k.ball(
          [0x5f7a3c, 0x728f48, 0x4a6336][i % 3],
          a * (w / 2 + 0.7) * t,
          h + peak * (1 - t) + 0.26,
          zz,
          1.3 + r(),
          0.5,
          1.2 + r(),
          { rough: 1 },
        )
      }
    })
  }
  for (const b of [-1, 1]) {
    k.box(q.wall2, 0, h + peak * 0.3, b * (d / 2 - 0.2), w * 0.55, peak * 0.62, 0.2, { rough: 0.9 }).box(
      q.wall2,
      0,
      h + peak * 0.64,
      b * (d / 2 - 0.2),
      w * 0.28,
      peak * 0.4,
      0.2,
      { rough: 0.9 },
    )
    k.tube(q.glow, 0, h + peak * 0.45, b * (d / 2 - 0.06), 0.9, 0.2, 0.9, {
      glow: 1.1,
      rot: [Math.PI / 2, 0, 0],
      sides: 10,
    })
    k.limb(
      q.trim,
      [-w / 2 - 1.2, h - 0.3, b * (d / 2 + 0.8)],
      [0.5, h + peak + 0.9, b * (d / 2 + 0.8)],
      0.16,
      0.1,
      { rough: 0.9 },
    ).limb(
      q.trim,
      [w / 2 + 1.2, h - 0.3, b * (d / 2 + 0.8)],
      [-0.5, h + peak + 0.9, b * (d / 2 + 0.8)],
      0.16,
      0.1,
      { rough: 0.9 },
    )
  }
  k.fine(() => {
    for (let i = 0; i < 4; i++)
      k.ball(s.lamp, (i - 1.5) * w * 0.24, h - 0.35 - (i % 2) * 0.2, -d / 2 - 0.7, 0.26, 0.34, 0.26, {
        glow: 2.4,
      })
  })
}
function pod(k: Kit, s: Style, o: Shell) {
  const { skin: q } = s,
    { r } = o,
    rad = Math.min(o.w, o.d) / 2,
    h = 3.3
  if (o.open) drum(k, rad, h, q, 2.9, { dome: 0.26 })
  else
    k.tube(q.wall, 0, h / 2, 0, rad * 2, h, rad * 2, { rough: 0.35, sides: 26, solid: true })
      .dome(q.roof, 0, h + 0.1, 0, rad * 2, rad * 0.75, rad * 2, { rough: 0.3 })
      .box(q.trim, 0, 1.3, -rad, 1.9, 2.6, 0.5, { rough: 0.5 })
      .box(s.lamp, 0, 2.5, -rad - 0.27, 1.5, 0.08, 0.05, { glow: 2.5 })
  k.tube(q.trim, 0, 0.35, 0, rad * 2 + 0.5, 0.24, rad * 2 + 0.5, { rough: 0.5, metal: 0.4, sides: 26 })
  for (let i = 1; i < o.tall; i++) {
    const rr = rad * (0.82 - i * 0.14),
      y = h + 0.5 + (i - 1) * 3.5
    k.tube(q.wall, 0, y + 1.6, 0, rr * 2, 3.3, rr * 2, { rough: 0.35, sides: 26, solid: true })
      .tube(q.glow, 0, y + 1.8, 0, rr * 2 + 0.06, 1, rr * 2 + 0.06, { glow: 0.8, sides: 26, rough: 0.2 })
      .tube(q.trim, 0, y + 3.3, 0, rr * 2 + 0.5, 0.22, rr * 2 + 0.5, { rough: 0.4, metal: 0.4, sides: 26 })
    if (i === o.tall - 1) k.dome(q.roof, 0, y + 3.4, 0, rr * 2, rr * 0.9, rr * 2, { rough: 0.3 })
    k.fine(() => {
      for (let j = 0; j < 12; j++)
        k.box(
          q.trim,
          Math.cos(j * 0.5236) * (rr + 0.05),
          y + 1.8,
          Math.sin(j * 0.5236) * (rr + 0.05),
          0.12,
          1.1,
          0.12,
          { rough: 0.5 },
        )
    })
  }
  if (r() < 0.6)
    k.tube(colors.steel, rad * 0.6, h + rad * 0.5 - 0.2, rad * 0.3, 0.1, 6.9, 0.1, metal).ball(
      colors.red,
      rad * 0.6,
      h + rad * 0.5 + 3.3,
      rad * 0.3,
      0.2,
      0.2,
      0.2,
      { glow: 3 },
    )
}
function works(k: Kit, s: Style, o: Shell) {
  const { skin: q } = s,
    { w, d, r } = o,
    h = 4.6
  room(k, w, d, h, q, o.open ? [{ side: 0, w: 2.8, h: 3.1 }] : [], { windows: false, t: 0.5 })
  if (!o.open) k.box(q.trim, 0, 1.6, -d / 2 - 0.04, 3, 3.2, 0.2, metal)
  // Leaning buttresses, ember slits, and stacks.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++)
      k.box(q.wall2, side * (w / 2 + 0.4), h / 2 - 0.2, (i - 1) * d * 0.36, 0.9, h + 0.9, 0.8, {
        ...q.fin,
        rot: [0, 0, side * 0.13],
      }).block(side * (w / 2 + 0.5), (i - 1) * d * 0.36, -0.5, h, { w: 1, d: 0.8 })
    for (let i = 0; i < 2; i++)
      k.box(q.glow, side * (w / 2 + 0.03), h * 0.62, (i - 0.5) * d * 0.36, 0.1, 0.36, d * 0.22, { glow: 2.2 })
  }
  let y = h + 0.3
  for (let i = 1; i < o.tall; i++) {
    const k2 = 1 - i * 0.2
    k.box(q.wall, 0, y + 2, 0.4 * i, w * k2, 4, d * k2, { ...q.fin, solid: true, bevel: 0.14 }).box(
      q.trim,
      0,
      y + 0.3,
      0.4 * i,
      w * k2 + 0.3,
      0.3,
      d * k2 + 0.3,
      metal,
    )
    for (let j = 0; j < 4; j++)
      k.box(q.glow, (j - 1.5) * w * k2 * 0.22, y + 2.4, 0.4 * i - (d * k2) / 2 - 0.02, w * 0.09, 0.5, 0.1, {
        glow: 2,
      })
    y += 4
  }
  for (let i = 0; i < 2; i++) {
    const x = (i - 0.5) * w * 0.45,
      c = 5 + r() * 5
    k.tube(q.wall2, x, h + c / 2, d * 0.3, 1.7, c, 1.7, { ...q.fin, top: 0.36, solid: true, sides: 14 })
      .tube(q.trim, x, h + c, d * 0.3, 1.5, 0.4, 1.5, metal)
      .tube(q.glow, x, h + c + 0.12, d * 0.3, 0.95, 0.3, 0.95, { glow: 3.2 })
  }
  k.fine(() => {
    for (const side of [-1, 1])
      k.curve(
        q.trim,
        [
          [side * w * 0.42, 0.2, -d / 2 - 0.4],
          [side * w * 0.42, h * 0.7, -d / 2 - 0.45],
          [side * w * 0.3, h + 0.5, -d / 2],
          [side * w * 0.2, h + 1, 0],
        ],
        [0.16, 0.16],
        metal,
      )
  })
}
function quonset(k: Kit, s: Style, o: Shell) {
  const { skin: q } = s,
    { w, d, r } = o,
    h = 3
  room(k, w, d, h, q, o.open ? [{ side: 0 }] : [], { windows: false })
  if (!o.open) k.box(q.trim, 0, 1.3, -d / 2 - 0.05, 1.9, 2.6, 0.2, { rough: 0.6 })
  // A ribbed vault of curved plates, snow on its back.
  const A = w * 0.53,
    B = w * 0.35,
    foot = 2.5,
    n = 11,
    arc = (t: number, out = 0): [number, number] => [
      -Math.cos(t * Math.PI) * (A + out),
      foot + Math.sin(t * Math.PI) * (B + out),
    ]
  for (let i = 0; i < n; i++) {
    const [x0, y0] = arc(i / n),
      [x1, y1] = arc((i + 1) / n)
    k.box(q.roof, (x0 + x1) / 2, (y0 + y1) / 2, 0, Math.hypot(x1 - x0, y1 - y0) + 0.1, 0.22, d + 0.7, {
      rough: 0.75,
      rot: [0, 0, Math.atan2(y1 - y0, x1 - x0)],
    })
  }
  for (let i = 0; i <= 4; i++) {
    const z = (i / 4 - 0.5) * (d + 0.6)
    k.curve(
      i % 4 ? q.wall2 : q.trim,
      [0, 0.17, 0.34, 0.5, 0.66, 0.83, 1].map((t) => [...arc(t, 0.1), z] as [number, number, number]),
      i % 4 ? [0.14, 0.14] : [0.24, 0.24],
      { rough: 0.6, seg: 7 },
    )
  }
  k.box(q.trim, 0, h + 0.15, -d / 2 - 0.4, 2.8, 0.14, 1, { rough: 0.6 }).box(
    s.lamp,
    0,
    h + 0.05,
    -d / 2 - 0.6,
    1.6,
    0.07,
    0.2,
    { glow: 3 },
  )
  for (let i = 1; i < o.tall; i++)
    k.box(q.wall2, w * 0.18, h + w * 0.3 - 0.4 + i * 1.3, d * 0.1, w * 0.36, 4.6, w * 0.4, {
      rough: 0.6,
      bevel: 0.1,
    })
      .box(q.trim, w * 0.18, h + w * 0.3 + 1.95 + i * 1.3, d * 0.1, w * 0.4, 0.2, w * 0.44, { rough: 0.5 })
      .box(q.glow, w * 0.18, h + w * 0.3 + i * 1.6 + 0.4, d * 0.1 - w * 0.2, w * 0.28, 0.7, 0.1, {
        glow: 1.4,
      })
  // Gable ends above the door line: panels, ribs, a round window and a heater.
  for (const e of [-1, 1]) {
    const z = e * (d / 2 - 0.06)
    for (let i = 0; i < 5; i++) {
      const y = h + 0.05 + ((i + 0.5) / 5) * (foot + B - h - 0.05)
      k.box(
        i % 2 ? q.wall : q.wall2,
        0,
        y,
        z,
        2 * A * Math.sqrt(Math.max(0.05, 1 - ((y - foot + 0.12) / B) ** 2)),
        (foot + B - h) / 5 + 0.04,
        0.3,
        { rough: 0.7 },
      )
    }
    k.tube(q.trim, 0, h + w * 0.15, z + e * 0.14, 1.5, 0.2, 1.5, {
      rough: 0.5,
      rot: [Math.PI / 2, 0, 0],
      sides: 16,
    }).tube(q.glow, 0, h + w * 0.15, z + e * 0.2, 1.1, 0.2, 1.1, {
      glow: 1.2,
      rot: [Math.PI / 2, 0, 0],
      sides: 16,
    })
    k.fine(() => {
      for (const a of [-1, 1]) k.box(q.trim, a * w * 0.33, 1.5, z + e * 0.2, 0.2, 2.9, 0.12, { rough: 0.6 })
      if (e > 0)
        k.box(q.wall2, -w * 0.12, 1, z + 0.55, 1.7, 1.3, 0.8, { ...metal, bevel: 0.08 })
          .box(colors.dark, -w * 0.12, 1, z + 0.97, 1.3, 0.9, 0.06, metal)
          .curve(
            colors.steel,
            [
              [-w * 0.12 + 0.6, 1.5, z + 0.5],
              [w * 0.1, 2.2, z + 0.5],
              [w * 0.1, h + 0.2, z + 0.1],
            ],
            [0.1, 0.1],
            metal,
          )
    })
  }
  k.fine(() => {
    k.tube(colors.steel, -w * 0.3, h + 1.6, d * 0.2, 0.3, 2.6, 0.3, metal).cone(
      colors.steel,
      -w * 0.3,
      h + 3,
      d * 0.2,
      0.7,
      0.4,
      0.7,
      metal,
    )
    if (r() < 0.6) barrels(k, w * 0.36, -d / 2 - 1, 3, 0xd9772f)
  })
}
const shells: Record<PlanetId, (k: Kit, s: Style, o: Shell) => void> = {
  solace: terrace,
  kharat: adobe,
  veyra: hut,
  nerith: pod,
  morrow: works,
  hyoth: quonset,
}
export function house(k: Kit, id: PlanetId, o: Shell) {
  const s = styles[id]
  shells[id](k, s, o)
  if (o.open) {
    const round = id === 'kharat' || id === 'nerith',
      side = Math.min(o.w, o.d)
    furnish(k, o.use, round ? side * 0.74 : o.w - 0.8, round ? side * 0.74 : o.d - 0.8, s, o.r)
  }
}

// ---- Civic pieces ----
// The control mast in the middle of a square: flags, a hologram ring and the console.
export function beacon(k: Kit, s: Style) {
  const { skin: q } = s
  k.tube(q.wall2, 0, 0.2, 0, 7.4, 0.4, 7.4, { rough: 0.7, solid: true, sides: 8 }).tube(
    q.trim,
    0,
    0.5,
    0,
    5,
    0.3,
    5,
    { rough: 0.5, metal: 0.4, solid: true, sides: 8 },
  )
  k.tube(flag, 0, 0.42, 0, 5.5, 0.07, 5.5, { glow: 2.2, sides: 8 })
  k.tube(colors.dark, 0, 1.6, 0, 1.7, 2.4, 1.7, { ...metal, top: 0.34, solid: true, sides: 8 }).tube(
    colors.steel,
    0,
    7,
    0,
    0.55,
    9,
    0.55,
    { ...metal, top: 0.25, solid: true },
  )
  for (let i = 0; i < 4; i++)
    k.at(0, 0, 0, (i * Math.PI) / 2 + 0.78, () =>
      k
        .box(colors.dark, 0, 1.7, -0.95, 0.35, 2.6, 0.9, { ...metal, rot: [0.28, 0, 0] })
        .box(flag, 0, 2.3, -0.92, 0.1, 1.2, 0.5, { glow: 2, rot: [0.28, 0, 0] }),
    )
  for (let i = 0; i < 3; i++)
    k.ring(flag, 0, 9 + i * 0.9, 0, 1.5 - i * 0.35, 0.06, { glow: 3, rot: [Math.PI / 2, 0, 0] })
  k.ball(flag, 0, 11.7, 0, 0.6, 0.6, 0.6, { glow: 4 }).lamp(0, 4, 0, flag, 2)
  k.box(colors.dark, 0, 1.15, -2.1, 1.3, 1, 0.5, { ...metal, rot: [0.25, 0, 0] })
    .box(flag, 0, 1.5, -2.25, 1, 0.5, 0.06, { glow: 1.6, rot: [0.9, 0, 0] })
    .block(0, -2.1, 0, 1.6, { w: 1.3, d: 0.6 })
  for (let i = 0; i < 4; i++) k.at(0, 0, 0, (i * Math.PI) / 2 + 0.78, () => banner(k, 0, -6.2, 6.4))
}
export function banner(k: Kit, x: number, z: number, h = 5) {
  const y = k.ground(x, z)
  k.tube(colors.dark, x, y + h / 2, z, 0.15, h, 0.15, { ...metal, solid: true, sides: 8 }).tube(
    colors.dark,
    x,
    y + 0.15,
    z,
    0.7,
    0.3,
    0.7,
    metal,
  )
  k.box(colors.dark, x + 0.6, y + h - 0.2, z, 1.3, 0.08, 0.08, metal)
  // Three strips of dark worn cloth, torn at different lengths, with a hem in the color of the side.
  for (const [dx, len] of [
    [-0.35, 2.9],
    [0, 2.45],
    [0.35, 2.7],
  ])
    k.box(0x24252a, x + 0.66 + dx, y + h - 0.24 - len / 2, z, 0.352, len, 0.04, { rough: 1, bevel: 0.01 })
  k.box(flag - 0x200, x + 0.66, y + h - 0.42, z, 1.07, 0.3, 0.05, { rough: 1 })
  k.emblem(x + 0.66, y + h - 1.35, z, 0.86, 0, true)
}
export function relay(k: Kit, s: Style, label: string, id: string) {
  const { skin: q } = s
  k.tube(q.wall2, 0, 0.15, 0, 4.6, 0.5, 4.6, { rough: 0.8, solid: true, sides: 6 }).tube(
    colors.dark,
    0,
    1.3,
    0,
    2.2,
    2,
    2.2,
    { ...metal, solid: true, sides: 6 },
  )
  k.tube(flag, 0, 1.4, 0, 2.3, 0.18, 2.3, { glow: 2.4, sides: 6 }).tube(
    colors.steel,
    0,
    3.1,
    0,
    1.1,
    1.8,
    1.1,
    { ...metal, top: 0.3 },
  )
  for (let i = 0; i < 3; i++)
    k.ring(colors.steel, 0, 2.9 + i * 0.5, 0, 0.95 - i * 0.16, 0.09, { ...metal, rot: [Math.PI / 2, 0, 0] })
  k.ball(flag, 0, 4.5, 0, 0.75, 0.75, 0.75, { glow: 3.4 })
  for (let i = 0; i < 3; i++)
    k.at(0, 0, 0, i * 2.094 + 1, () =>
      k.curve(
        colors.dark,
        [
          [0, 1.8, -1],
          [0, 2.1, -1.7],
          [0, 1.1, -2.1],
          [0, 0.1, -2.3],
        ],
        [0.13, 0.13],
        metal,
      ),
    )
  k.box(colors.steel, 0, 1.1, -1.35, 0.9, 0.7, 0.3, metal).box(s.lamp, 0, 1.2, -1.52, 0.6, 0.3, 0.05, {
    glow: 1.6,
  })
  k.spot('relay', 0, 0, -2.7, { label, id, r: 3 }).post('guard', 2.9, -2.2, 0.3)
}
export function cage(k: Kit, s: Style, id: string) {
  const w = 7,
    d = 5.4,
    h = 3.2
  k.box(s.skin.wall2, 0, 0.1, 0, w + 0.6, 0.36, d + 0.6, { rough: 0.8, solid: true })
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      k.box(colors.dark, (a * w) / 2, h / 2, (b * d) / 2, 0.4, h, 0.4, { ...metal, solid: true })
  for (const y of [0.5, h - 0.1])
    for (const b of [-1, 1])
      k.box(colors.steel, 0, y, (b * d) / 2, w, 0.12, 0.12, metal).box(
        colors.steel,
        (b * w) / 2,
        y,
        0,
        0.12,
        0.12,
        d,
        metal,
      )
  for (let i = 1; i < 14; i++) {
    const x = (i / 14 - 0.5) * w
    if (Math.abs(x) > 1.1) k.box(colors.steel, x, h / 2, -d / 2, 0.08, h, 0.08, metal)
    k.box(colors.steel, x, h / 2, d / 2, 0.08, h, 0.08, metal)
  }
  for (let i = 1; i < 11; i++)
    for (const a of [-1, 1]) k.box(colors.steel, (a * w) / 2, h / 2, (i / 11 - 0.5) * d, 0.08, h, 0.08, metal)
  k.box(colors.dark, 0, h, 0, w + 0.3, 0.12, d + 0.3, metal)
  for (const a of [-1, 1])
    k.block((a * w) / 2, 0, 0, h, { w: 0.2, d, thin: true })
      .block(a * (w / 4 + 0.55), -d / 2, 0, h, { w: w / 2 - 1.1, d: 0.2, thin: true })
      .box(flag, a * 1.15, h / 2, -d / 2, 0.12, h, 0.24, { glow: 2.2 })
  k.block(0, d / 2, 0, h, { w, d: 0.2, thin: true })
  k.box(colors.wood, 1.9, 0.5, 1.6, 2.4, 0.12, 0.6, { rough: 0.9 })
    .post('guard', 2.6, -4, 0)
    .spot('cage', 0, 0.2, -d / 2 - 1.1, { label: 'Holding pen', id, r: 3.2 })
}
export function stall(k: Kit, s: Style, r: R) {
  const c = s.cloth[Math.floor(r() * s.cloth.length)],
    c2 = s.cloth[Math.floor(r() * s.cloth.length)]
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      k.tube(colors.wood, a * 1.8, 1.25, b * 1.1, 0.13, 2.6 + (b > 0 ? 0.5 : 0), 0.13, {
        rough: 0.9,
        solid: true,
        sides: 7,
      })
  for (let i = 0; i < 6; i++)
    k.box(i % 2 ? c : c2, -1.75 + i * 0.7, 2.78, -0.15, 0.7, 0.06, 3.1, { rough: 0.95, rot: [-0.18, 0, 0] })
  k.box(s.skin.trim, 0, 0.5, -0.5, 3.5, 1, 1, { rough: 0.85, solid: true }).box(
    s.skin.wall2,
    0,
    1.03,
    -0.5,
    3.7,
    0.08,
    1.2,
    { rough: 0.8 },
  )
  k.fine(() => {
    for (let i = 0; i < 16; i++) {
      const p = [0xd9573a, 0xe0b040, 0x7ba65a, 0x8c5a9a, 0x4f9a9a, 0xe8d9b0][Math.floor(r() * 6)],
        x = -1.5 + (i % 8) * 0.43,
        z = -0.8 + Math.floor(i / 8) * 0.55
      if (i % 5 === 0) k.tube(p, x, 1.25, z, 0.24, 0.36, 0.24, { rough: 0.3, glow: 0.3, sides: 8 })
      else k.ball(p, x, 1.17, z, 0.28, 0.24, 0.28, { rough: 0.6 })
    }
    k.ball(s.lamp, 1.2, 2.2, -1.1, 0.24, 0.3, 0.24, { glow: 2.6 })
  })
  k.post('folk', 0, 0.65, 0).post('folk', 0.9 * (r() < 0.5 ? -1 : 1), -2, Math.PI)
}
export function bench(k: Kit, c: number, c2: number) {
  k.box(c, 0, 0.48, 0, 2.2, 0.12, 0.6, { rough: 0.7 })
    .box(c2, 0, 0.22, 0, 1.8, 0.44, 0.34, { rough: 0.7 })
    .block(0, 0, 0, 0.54, { w: 2.2, d: 0.6 })
}
const garage = ['bike', 'speeder', 'tank', 'skimmer'] as const
export function speederPark(k: Kit, s: Style, kind: (typeof garage)[number], n: number) {
  k.box(s.pave, 0, 0.04, 0, 7.5, 0.16, 6.5, { rough: 0.9 })
  for (const a of [-1, 1]) k.box(s.lamp, a * 3.5, 0.14, 0, 0.12, 0.05, 6, { glow: 1.6 })
  const name = { bike: 'speeder bike', speeder: 'landspeeder', tank: 'hover tank', skimmer: 'wave skimmer' }[
    kind
  ]
  for (let i = 0; i < n; i++)
    k.spot('speeder', n > 1 ? i * 3.4 - 1.7 : 0, 0.1, 0, {
      label: 'Take a ' + name,
      n: garage.indexOf(kind),
      r: 3.2,
    })
}
// A tall landmark for each style, so towns can be found from far away.
export function landmark(k: Kit, id: PlanetId) {
  const s = styles[id],
    q = s.skin
  if (id === 'solace') {
    k.tube(q.wall2, 0, 1, 0, 11, 3, 11, { rough: 0.6, solid: true, sides: 28 }).tube(
      q.wall,
      0,
      17,
      0,
      7,
      32,
      7,
      { rough: 0.5, top: 0.3, solid: true, sides: 24 },
    )
    for (let i = 0; i < 4; i++)
      k.tube(q.trim, 0, 8 + i * 6.5, 0, 6.9 - i * 0.62, 0.35, 6.9 - i * 0.62, {
        metal: 0.8,
        rough: 0.3,
        sides: 24,
      }).tube(q.glow, 0, 10 + i * 6.5, 0, 6.4 - i * 0.6, 0.7, 6.4 - i * 0.6, { glow: 0.9, sides: 24 })
    for (let i = 0; i < 3; i++)
      k.at(0, 0, 0, i * 2.094, () =>
        k.curve(
          q.wall,
          [
            [0, 1, -7],
            [0, 12, -5.2],
            [0, 26, -3.6],
            [0, 37, -5.6],
          ],
          [0.9, 0.7, 0.5, 0.15],
          { rough: 0.5, flat: 0.4 },
        ),
      )
    k.tube(q.wall, 0, 34, 0, 9, 1.4, 9, { rough: 0.5, sides: 28 })
      .dome(q.roof, 0, 34.7, 0, 7.6, 7, 7.6, { metal: 0.4, rough: 0.25 })
      .cone(q.trim, 0, 41, 0, 0.5, 8, 0.5, { metal: 0.9, rough: 0.2 })
  } else if (id === 'kharat') {
    k.tube(q.wall, 0, 8, 0, 9, 18, 9, { rough: 0.95, top: 0.33, solid: true, sides: 20 })
    for (let i = 0; i < 9; i++)
      k.at(0, 3 + i * 1.5, 0, i * 1.3, () =>
        k.limb(colors.wood, [0, 0, -3], [0, 0.1, -5.3], 0.14, 0.12, { rough: 0.9 }),
      )
    k.tube(q.trim, 0, 17.3, 0, 7.6, 0.6, 7.6, { rough: 0.9 })
      .dome(q.roof, 0, 17.6, 0, 6.6, 6, 6.6, { rough: 0.95 })
      .tube(colors.steel, 0, 25, 0, 0.3, 9, 0.3, metal)
    k.tilt(0, 24, -1.4, 1.1, 0, 0, () =>
      k
        .tube(colors.steel, 0, 0, 0, 3.4, 0.5, 3.4, { ...metal, top: 0.3 })
        .tube(s.lamp, 0, 0.6, 0, 0.3, 1.2, 0.3, { glow: 2 }),
    )
  } else if (id === 'veyra') {
    k.tube(q.trim, 0, 11, 0, 1.6, 24, 1.6, { rough: 0.95, top: 0.3, solid: true })
    for (let i = 0; i < 12; i++)
      k.at(0, 4 + i * 1.5, 0, i * 0.9, () =>
        k
          .limb(q.trim, [0, 0, 0], [0, 0.8, -3.6 + i * 0.13], 0.16, 0.08, { rough: 0.9 })
          .ball(i % 3 ? s.lamp : 0xffc872, 0, 0.1, -3.5 + i * 0.13, 0.7, 0.95, 0.7, { glow: 2.2 }),
      )
    k.ball(s.lamp, 0, 24, 0, 2.2, 2.8, 2.2, { glow: 1.8 }).lamp(0, 6, 0, s.lamp, 2)
  } else if (id === 'nerith') {
    k.tube(q.trim, 0, 1, 0, 9, 2, 9, { metal: 0.4, rough: 0.5, solid: true, sides: 26 })
      .tube(q.wall, 0, 14, 0, 4.4, 26, 4.4, { rough: 0.35, solid: true, sides: 24 })
      .tube(q.wall, 0, 26, 0, 11, 5, 11, { rough: 0.35, top: 0.3, sides: 28 })
      .tube(q.glow, 0, 29.4, 0, 9, 1.8, 9, { glow: 1, sides: 28 })
      .dome(q.roof, 0, 30.3, 0, 10, 4, 10, { rough: 0.3 })
    for (let i = 0; i < 3; i++)
      k.tube(q.trim, 0, 6 + i * 6, 0, 5, 0.5, 5, { metal: 0.5, rough: 0.4, sides: 24 })
    k.tube(colors.steel, 0, 37, 0, 0.3, 10, 0.3, metal).ball(colors.red, 0, 42, 0, 0.7, 0.7, 0.7, { glow: 4 })
  } else if (id === 'morrow') {
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094,
        h = 24 + i * 7
      k.at(Math.sin(a) * 3.6, 0, Math.cos(a) * 3.6, a, () => {
        k.tube(q.wall2, 0, h / 2 - 0.5, 0, 5.2, h, 5.2, { ...q.fin, top: 0.3, solid: true, sides: 12 })
          .tube(q.glow, 0, h - 0.3, 0, 2.6, 0.5, 2.6, { glow: 4 })
          .tube(q.trim, 0, h * 0.7, 0, 4.1, 0.6, 4.1, metal)
        for (let j = 0; j < 4; j++) k.box(q.glow, 0, 4 + j * 4, 2.3 - j * 0.14, 0.6, 1.4, 0.3, { glow: 2.4 })
      })
    }
    k.box(q.trim, 0, 15, 0, 6, 1, 6, metal).lamp(0, 5, -4, s.lamp, 2)
  } else {
    for (let i = 0; i < 4; i++)
      k.limb(
        q.trim,
        [Math.cos(i * 1.571 + 0.78) * 4, -0.5, Math.sin(i * 1.571 + 0.78) * 4],
        [Math.cos(i * 1.571 + 0.78) * 0.7, 25, Math.sin(i * 1.571 + 0.78) * 0.7],
        0.28,
        0.16,
        { rough: 0.6 },
      ).block(Math.cos(i * 1.571 + 0.78) * 3.9, Math.sin(i * 1.571 + 0.78) * 3.9, 0, 3, { r: 0.4 })
    for (let j = 1; j < 6; j++) {
      const e = 4 - j * 0.58,
        y = j * 4.2
      for (let i = 0; i < 4; i++) {
        const a = i * 1.571 + 0.78,
          b = a + 1.571
        k.limb(
          colors.steel,
          [Math.cos(a) * e, y, Math.sin(a) * e],
          [Math.cos(b) * e, y + (j % 2 ? 1.2 : 0), Math.sin(b) * e],
          0.1,
          0.1,
          { ...metal, plain: true },
        )
      }
    }
    k.tube(q.wall, 0, 26, 0, 4, 2.6, 4, { rough: 0.5, sides: 16 })
      .tube(q.glow, 0, 26.4, 0, 4.1, 0.9, 4.1, { glow: 1.4, sides: 16 })
      .tube(colors.steel, 0, 31, 0, 0.25, 8, 0.25, metal)
      .ball(colors.red, 0, 35, 0, 0.7, 0.7, 0.7, { glow: 4 })
    k.tilt(1.8, 21, -1.5, 1.2, 0, -0.4, () => k.dome(q.wall, 0, 0, 0, 4, -1.6, 4, { rough: 0.5 }))
  }
}

// ---- Town plans ----
export function town(k: Kit, id: PlanetId, tid: string, n: number, r: R) {
  const s = styles[id]
  beacon(k, s)
  k.spot('beacon', 0, 0.65, -3.1, { label: 'Control beacon', id: 'beacon:' + tid, r: 3.4 })
  for (const a of [0.5, 2.1, 3.9, 5.4]) k.post('guard', -Math.sin(a) * 7.5, -Math.cos(a) * 7.5, a)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.283 + 0.39
    lampPost(k, -Math.sin(a) * 15.5, -Math.cos(a) * 15.5, s.lamp)
    if (i % 2) k.at(-Math.sin(a) * 12.4, 0, -Math.cos(a) * 12.4, a, () => bench(k, s.skin.wall2, s.skin.trim))
    if (i % 2 === 0) k.post('folk', -Math.sin(a + 0.2) * 12.5, -Math.cos(a + 0.2) * 12.5, a + 2 + r())
  }
  // Four streets leave the square at yaw 0, 90, 180 and 270 degrees.
  const inner: Use[] = ['cantina', 'shop', 'home', 'empty', 'barracks', 'empty', 'home', 'lab'],
    outer: Use[] = [
      'vault',
      'empty',
      'home',
      'empty',
      'shop',
      'empty',
      'empty',
      'home',
      'empty',
      'empty',
      'home',
      'empty',
      'barracks',
      'empty',
      'empty',
      'empty',
    ]
  const lot = (a: number, rad: number, use: Use, big: number) => {
    const w = (use === 'cantina' ? 14 : use === 'vault' ? 12 : 9.5) + r() * 1.6 * big,
      d = (use === 'cantina' ? 13 : use === 'vault' ? 13 : 9.5) + r() * 1.2
    k.at(-Math.sin(a) * rad, 0, -Math.cos(a) * rad, a + Math.PI, () =>
      house(k, id, {
        w,
        d,
        tall: use === 'empty' ? 1 + Math.floor(r() * 3) : 1 + Math.floor(r() * 2),
        use,
        open: use !== 'empty',
        r,
      }),
    )
  }
  const quarter = Math.PI / 2
  for (let q = 0; q < 4; q++) {
    for (let i = 0; i < 2; i++)
      lot(q * quarter + quarter * (i ? 0.71 : 0.29), 30.5, inner[(q * 2 + i + n * 3) % 8], 0.6)
    for (let i = 0; i < 4; i++)
      lot(q * quarter + quarter * (0.155 + i * 0.23), 57, outer[(q * 4 + i + n * 5) % 16], 1)
  }
  for (let q = 0; q < 4; q++)
    k.at(0, 0, 0, q * quarter, () => {
      // Street furniture, looking outward along -z.
      for (const z of [-24, -40, -56, -72]) lampPost(k, z % 32 ? 5 : -5, z, s.lamp)
      k.post('patrol', 0, -44, 0)
      if (q === n % 4)
        for (let i = 0; i < 6; i++)
          k.at(i % 2 ? 4.9 : -4.9, 0, -45 - Math.floor(i / 2) * 6, i % 2 ? Math.PI / 2 : -Math.PI / 2, () =>
            stall(k, s, r),
          )
      if (q === (n + 1) % 4) {
        k.at(13, 0, -76, 0, () => cage(k, s, 'cage:' + tid))
        k.at(-12, 0, -77, 0, () => speederPark(k, s, 'bike', 2))
      }
      if (q === (n + 2) % 4) {
        k.at(-15, 0, -78, 0.2, () => landmark(k, id))
        k.at(12, 0, -77, 0, () => speederPark(k, s, 'speeder', 1))
      }
      if (q === (n + 3) % 4) k.at(13, 0, -78, 0, () => speederPark(k, s, 'tank', 1))
      if (q !== n % 4)
        k.at(q % 2 ? 26 : -26, 0, -71, 0, () =>
          relay(k, s, 'Shield relay', 'relay:' + tid + ':' + (((q - n + 4) % 4) - 1)),
        )
      // Gate posts.
      for (const a of [-1, 1]) {
        k.box(s.skin.wall2, a * 6.6, 2, -84, 1.6, 5, 1.6, { ...s.skin.fin, solid: true, bevel: 0.14 })
          .box(s.skin.trim, a * 6.6, 4.7, -84, 2, 0.4, 2, metal)
          .box(flag, a * 6.6, 3.2, -84.85, 0.5, 1.8, 0.1, { glow: 1.4 })
      }
      k.box(s.skin.trim, 0, 5.6, -84, 15, 0.5, 0.9, metal).box(s.lamp, 0, 5.3, -84, 11, 0.1, 0.3, {
        glow: 1.6,
      })
      k.post('guard', 4.6, -82, 0)
        .post('guard', -4.6, -86, 0)
        .post('folk', 2.5, -33 - r() * 8, r() * 6)
      crates(k, 7.6, -52 + q * 2, 3, r)
      banner(k, 3.4, -18.5, 5)
    })
}
// A platform city on the sea: one main deck, six outer decks, bridges, and docks at the waterline.
export const deckY = 9
export function seaTown(k: Kit, id: PlanetId, tid: string, n: number, r: R) {
  const s = styles[id],
    q = s.skin,
    deck = (rad: number) => {
      k.tube(q.trim, 0, deckY - 0.5, 0, rad * 2, 1, rad * 2, {
        rough: 0.6,
        metal: 0.3,
        sides: 40,
        solid: true,
      }).tube(q.floor, 0, deckY + 0.02, 0, rad * 2 - 1, 0.1, rad * 2 - 1, { rough: 0.7, sides: 40 })
      k.tube(s.lamp, 0, deckY - 0.5, 0, rad * 2 + 0.08, 0.14, rad * 2 + 0.08, { glow: 2, sides: 40 })
      k.tube(q.wall2, 0, deckY - 2.6, 0, rad * 1.5, 3.4, rad * 1.5, { rough: 0.5, sides: 28, top: 0.66 })
      // Inlaid plates, lanes and drains.
      const spokes = rad > 24 ? 18 : 10
      k.fine(() => {
        k.tube(q.wall2, 0, deckY + 0.075, 0, rad * 1.52, 0.02, rad * 1.52, {
          rough: 0.5,
          metal: 0.2,
          sides: 40,
        })
          .tube(q.floor, 0, deckY + 0.085, 0, rad * 1.44, 0.02, rad * 1.44, { rough: 0.62, sides: 40 })
          .tube(q.wall2, 0, deckY + 0.095, 0, rad * 0.8, 0.02, rad * 0.8, {
            rough: 0.5,
            metal: 0.2,
            sides: 32,
          })
          .tube(q.floor, 0, deckY + 0.105, 0, rad * 0.76, 0.02, rad * 0.76, { rough: 0.62, sides: 32 })
        for (let i = 0; i < spokes; i++)
          k.at(0, deckY, 0, (i / spokes) * 6.283, () => {
            k.box(q.wall2, 0, 0.1, -rad * 0.68, 0.1, 0.03, rad * 0.56, { rough: 0.5 })
            if (i % 2) k.box(colors.dark, 0, 0.1, -rad * 0.86, 2.2, 0.04, 0.5, metal)
            else k.box(s.lamp, 0, 0.1, -rad * 0.9, 0.5, 0.05, 0.14, { glow: 1.8 })
          })
      })
      const legs = rad > 24 ? 6 : 3
      for (let i = 0; i < legs; i++) {
        const a = (i / legs) * 6.283 + 0.3
        k.tube(
          q.wall2,
          Math.cos(a) * rad * 0.62,
          deckY / 2 - 16,
          Math.sin(a) * rad * 0.62,
          2.6,
          deckY + 30,
          2.6,
          { rough: 0.6, solid: true, sides: 14 },
        ).tube(q.trim, Math.cos(a) * rad * 0.62, 0.6, Math.sin(a) * rad * 0.62, 3.2, 1.6, 3.2, {
          metal: 0.4,
          rough: 0.6,
          sides: 14,
        })
      }
    }
  const main = 31,
    far = 66
  deck(main)
  k.at(0, deckY, 0, 0, () => {
    beacon(k, s)
    k.spot('beacon', 0, 0.65, -3.1, { label: 'Control beacon', id: 'beacon:' + tid, r: 3.4 })
  })
  const uses: Use[] = ['cantina', 'vault', 'shop', 'lab', 'barracks', 'home']
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + 0.26 * n
    k.at(0, deckY, 0, a, () => {
      // Six streets, six houses between them.
      k.at(0, 0, 0, Math.PI / 6, () => {
        k.at(0, 0, -22.5, Math.PI, () =>
          house(k, id, {
            w: 10.5,
            d: 10.5,
            tall: 1 + Math.floor(r() * 2),
            use: i % 2 ? 'home' : 'empty',
            open: i % 2 > 0,
            r,
          }),
        )
        rail(k, -5.5, -30.3, 5.5, -30.3, 0, q.trim, s.lamp)
      })
      k.post(i % 2 ? 'guard' : 'folk', 1.6, -15, 0).post('folk', -2, -25, Math.PI)
      k.limb(q.trim, [3.2, 0, -14], [3.2, 3.6, -14], 0.07, 0.07, metal)
        .ball(s.lamp, 3.2, 3.8, -14, 0.5, 0.5, 0.5, { glow: 3 })
        .lamp(3.2, 3.4, -14, s.lamp)
      for (const e of [-1, 1])
        k.box(q.wall, e * 4.4, 0.4, -27.4, 1.5, 0.8, 3, { rough: 0.5, solid: true, bevel: 0.1 })
          .box(0x3a3026, e * 4.4, 0.8, -27.4, 1.2, 0.06, 2.7, { rough: 1 })
          .plant('bush', e * 4.4, -28.1, 0.75, 0.8)
          .plant('bush', e * 4.4, -26.7, 0.6, 0.8)
      // Bridge.
      const len = far - main - 15
      k.box(q.floor, 0, -0.3, -main - len / 2, 5.2, 0.6, len + 3, {
        rough: 0.7,
        metal: 0.2,
        solid: true,
      }).box(q.trim, 0, -0.8, -main - len / 2, 2.4, 0.7, len + 2, metal)
      for (const e of [-1, 1]) {
        rail(k, e * 2.5, -main - 0.6, e * 2.5, -main - len + 0.6, 0, q.trim, s.lamp)
        k.curve(
          q.wall,
          [
            [e * 2.9, -0.5, -main + 1],
            [e * 2.9, 4, -main - len / 2],
            [e * 2.9, -0.5, -main - len - 1],
          ],
          [0.28, 0.2, 0.28],
          { rough: 0.4 },
        )
      }
      k.post('patrol', 0, -far, 0)
    })
    k.at(-Math.sin(a) * far, 0, -Math.cos(a) * far, a, () => {
      const use = uses[i],
        rad = 16.5
      deck(rad)
      k.at(0, deckY, 0, 0, () => {
        k.at(0, 0, 4, Math.PI, () =>
          house(k, id, {
            w: use === 'vault' || use === 'cantina' ? 15 : 12.5,
            d: use === 'vault' || use === 'cantina' ? 15 : 12.5,
            tall: 1 + (i % 3),
            use,
            open: true,
            r,
          }),
        )
        if (i % 2)
          k.at(-10.5, 0, 6.5, 1.9, () => relay(k, s, 'Shield relay', 'relay:' + tid + ':' + (i - 1) / 2))
        else k.at(-10, 0, 7.6, 2.2, () => stall(k, s, r))
        k.post('guard', 3, 13.6, Math.PI).post('folk', -4.5, 12.4, 2)
        for (let j = 0; j < 9; j++) {
          // Rail around the outer edge, open at the bridge and at the stairs.
          const b0 = -1.95 + j * 0.433,
            b1 = b0 + 0.433
          if (i % 2 === 0 && (j === 4 || j === 3)) continue
          rail(
            k,
            Math.sin(b0) * (rad - 0.6),
            -Math.cos(b0) * (rad - 0.6),
            Math.sin(b1) * (rad - 0.6),
            -Math.cos(b1) * (rad - 0.6),
            0,
            q.trim,
          )
        }
        if (i === 1) k.at(9.5, 0, 6, -2.2, () => landmark(k, id))
        if (i === 3) k.at(9.2, 0, 7.2, -2.3, () => cage(k, s, 'cage:' + tid))
        crates(k, 8.6, 9.6 - (i % 2) * 20, 3, r)
      })
      if (i % 2 === 0) {
        // Stairs down to a floating dock.
        k.at(-2, 0.9, -rad - deckY * 1.9, Math.PI, () =>
          stairs(k, 0, 0, 4, deckY - 0.9, q.floor, { rails: q.trim, run: 0.72, base: -1 }),
        )
        k.at(0, 0.9, -rad - deckY * 1.9 - 7, 0, () => {
          k.box(q.floor, 0, -0.35, 0, 18, 0.7, 15, { rough: 0.75, metal: 0.2, solid: true }).box(
            0xd9772f,
            0,
            -0.4,
            -7.55,
            18,
            0.5,
            0.15,
            { rough: 0.6 },
          )
          for (const e of [-1, 1])
            for (const g of [-1, 1])
              k.tube(q.trim, e * 8.6, 0.3, g * 7, 0.8, 3, 0.8, { rough: 0.5, solid: true }).ball(
                s.lamp,
                e * 8.6,
                2,
                g * 7,
                0.5,
                0.4,
                0.5,
                { glow: 3 },
              )
          k.at(4.4, 0, -3, 0, () => speederPark(k, s, 'skimmer', 2))
          barrels(k, -7, -3, 5, 0xd9772f)
          k.post('guard', -3, -5, 0)
        })
      }
    })
  }
  for (const a of [1, 4])
    k.at(0, deckY, 0, 0, () => k.post('guard', -Math.sin(a) * 7.6, -Math.cos(a) * 7.6, a))
}
