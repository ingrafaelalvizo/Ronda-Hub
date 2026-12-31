import { Kit, Paint, shade } from './kit'
import type { Tile } from './shared'

const timber = 0x8a5a38,
  dark = 0x5d3d28,
  plaster = 0xf3e3c0,
  stone = 0xb3aea4,
  slab = 0x97938c,
  straw = 0xe2b75a,
  tile = 0xc85f3d,
  slate = 0x5c7391,
  green = 0x6fa64a
const back = Math.PI

function house(k: Kit, x: number, z: number, w: number, d: number, h: number, roof: number, turned = false) {
  k.box(stone, x, 0.09, z, w + 0.12, 0.18, d + 0.12)
  k.box(plaster, x, 0.1 + h / 2, z, w, h, d, { c: 0.02 })
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) k.box(timber, x + (sx * w) / 2, 0.1 + h / 2, z + (sz * d) / 2, 0.1, h, 0.1)
  k.box(timber, x, h + 0.06, z, w + 0.08, 0.1, d + 0.08)
  if (turned) k.roof(roof, x, h + 0.1, z, d + 0.34, w * 0.52, w + 0.36, { ry: back / 2 })
  else k.roof(roof, x, h + 0.1, z, w + 0.34, d * 0.52, d + 0.36)
}
function door(k: Kit, x: number, z: number, ry = 0, w = 0.34, h = 0.62) {
  k.box(dark, x, h / 2 + 0.12, z, w + 0.12, h + 0.1, 0.07, { ry })
  k.box(0xa8683c, x + Math.sin(ry) * 0.03, h / 2 + 0.1, z + Math.cos(ry) * 0.03, w, h, 0.07, { ry })
}
function chimney(k: Kit, x: number, y: number, z: number, h = 0.7) {
  k.box(slab, x, y, z, 0.26, h, 0.26)
  k.box(shade(slab, 0.8), x, y + h / 2, z, 0.34, 0.1, 0.34)
}
function bush(k: Kit, x: number, z: number, s = 0.4) {
  k.lump(green, x, s * 0.4, z, s, s * 0.85, s, { kind: Paint.leaf })
}
function barrel(k: Kit, x: number, z: number) {
  k.rod(0x9b6a3f, x, 0.17, z, 0.13, 0.34, { n: 9 })
  k.rod(0x4b4a4c, x, 0.17, z, 0.137, 0.05, { n: 9 })
}
function crate(k: Kit, x: number, y: number, z: number, s = 0.28, ry = 0.2) {
  k.box(0xb98650, x, y + s / 2, z, s, s, s, { ry })
  k.box(0x8a5d36, x, y + s / 2, z, s + 0.02, s * 0.22, s + 0.02, { ry })
}
function fence(k: Kit, x1: number, z1: number, x2: number, z2: number) {
  const length = Math.hypot(x2 - x1, z2 - z1),
    n = Math.round(length / 0.42),
    ry = Math.atan2(-(z2 - z1), x2 - x1)
  for (let i = 0; i <= n; i++)
    k.box(0xb48a5c, x1 + ((x2 - x1) * i) / n, 0.17, z1 + ((z2 - z1) * i) / n, 0.07, 0.36, 0.07, { ry })
  k.box(0xc79b68, (x1 + x2) / 2, 0.24, (z1 + z2) / 2, length, 0.05, 0.04, { ry })
}
function battlement(k: Kit, c: number, y: number, w: number, d: number, x = 0, z = 0, n = 3) {
  for (let i = 0; i < n; i++) {
    const f = (i / (n - 1) - 0.5) * 2
    for (const s of [-1, 1]) {
      k.box(c, x + (f * (w - 0.2)) / 2, y, z + (s * (d - 0.16)) / 2, 0.24, 0.24, 0.16)
      if (i && i < n - 1) k.box(c, x + (s * (w - 0.16)) / 2, y, z + (f * (d - 0.2)) / 2, 0.16, 0.24, 0.24)
    }
  }
}
const home = (k: Kit, l: number) => {
  if (l === 0) {
    house(k, -0.1, 0, 1.6, 1.35, 0.95, straw)
    door(k, -0.35, 0.7)
    k.window(0.35, 0.68, 0.69).window(-0.45, 0.68, -0.69, back).window(0.25, 0.68, -0.69, back)
    chimney(k, 0.45, 1.6, -0.2)
    fence(k, -1.2, 1.15, -0.65, 1.15)
    fence(k, -0.05, 1.15, 1.2, 1.15)
    bush(k, 1, 0.75, 0.46)
    bush(k, 1, -0.7, 0.36)
    barrel(k, -1.1, 0.4)
  } else if (l === 1) {
    house(k, -0.35, 0, 1.5, 1.55, 1.25, tile, true)
    house(k, 0.72, 0.12, 0.95, 1.2, 0.85, tile)
    door(k, -0.35, 0.8)
    k.window(-0.35, 1.2, 0.79, 0, 0.34).window(-0.7, 0.75, -0.79, back).window(0, 0.75, -0.79, back)
    k.window(-0.35, 1.3, -0.79, back).window(0.8, 0.62, 0.74).window(0.8, 0.62, -0.5, back)
    k.window(-1.12, 0.8, 0, -back / 2)
    chimney(k, 0.75, 1.5, -0.1, 0.8)
    bush(k, 0.85, 1.05, 0.4)
    bush(k, -1.15, 0.95, 0.42)
    barrel(k, 1.2, -0.75)
  } else {
    house(k, -0.55, 0, 1.25, 1.75, 1.75, slate, true)
    house(k, 0.62, 0.1, 1.2, 1.5, 1.35, tile)
    k.box(plaster, -0.55, 1.35, 0.95, 0.8, 0.7, 0.34)
    k.box(timber, -0.55, 0.98, 0.98, 0.9, 0.08, 0.42)
    door(k, -0.55, 0.9)
    door(k, 0.62, 0.87)
    for (const y of [0.75, 1.5]) for (const x of [-0.85, -0.25]) k.window(x, y, -0.89, back)
    k.window(-0.55, 1.4, 1.13, 0, 0.4).window(0.35, 1, 0.86).window(0.95, 1, 0.86)
    k.window(0.3, 0.85, -0.66, back)
      .window(0.95, 0.85, -0.66, back)
      .window(-1.19, 1.3, 0, -back / 2)
    chimney(k, 0.95, 2, -0.1, 0.8)
    chimney(k, -0.9, 2.45, -0.4, 0.7)
    k.flag(0.05, 1.7, 0.3, 0.9, 0.4, 0.26)
    bush(k, 1.2, 1.1, 0.36)
    bush(k, 0, 1.15, 0.32)
  }
}
const field = (k: Kit, l: number) => {
  k.box(0x8b5f3c, 0, 0.05, 0.1, 2.75, 0.1, 2.5, { c: 0.04 })
  const start = l ? -0.35 : -0.85
  for (let r = 0; r < (l ? 5 : 6); r++) {
    const z = start + r * 0.38
    k.box(0x77502f, 0, 0.11, z, 2.6, 0.08, 0.2)
    for (let i = 0; i < 11; i++) {
      const x = -1.2 + i * 0.24
      if (l && z < -0.1 && x < 0.1) continue
      k.rod(0xe8c14f, x, 0.36, z, 0.1, 0.5, {
        top: 0.05,
        n: 5,
        kind: Paint.crop,
        rz: k.random() * 0.16 - 0.08,
      })
    }
  }
  fence(k, -1.35, 1.38, 1.35, 1.38)
  if (!l) {
    // Scarecrow
    k.rod(timber, 0.95, 0.6, 0.9, 0.035, 1.2, { n: 5 })
    k.box(0xffffff, 0.95, 0.82, 0.9, 0.8, 0.26, 0.14, { kind: Paint.team })
    k.ball(0xe8c887, 0.95, 1.12, 0.9, 0.26)
    k.rod(0x9b7440, 0.95, 1.3, 0.9, 0.24, 0.06)
    k.rod(0x9b7440, 0.95, 1.38, 0.9, 0.12, 0.2, { top: 0.07 })
    crate(k, -1.15, 0.1, -1)
  } else {
    // Mill, the sails are a separate mesh
    k.rod(stone, -0.62, 0.35, -0.62, 0.62, 0.7, { top: 0.56, n: 12 })
    k.rod(plaster, -0.62, 1.2, -0.62, 0.55, 1.1, { top: 0.4, n: 12 })
    k.rod(l > 1 ? slate : tile, -0.62, 2.05, -0.62, 0.52, 0.65, { top: 0.03, n: 12 })
    k.rod(dark, -0.62, 1.65, -0.16, 0.06, 0.4, { rx: back / 2, n: 6 })
    door(k, -0.62, 0.02)
    k.window(-0.62, 1.2, -1.1, back, 0.24)
    if (l > 1) {
      house(k, 0.72, -0.75, 1.15, 0.85, 0.7, tile)
      k.window(0.72, 0.55, -1.19, back)
      for (const x of [0.3, 0.65]) k.ball(0xf0d9a2, x, 0.24, -0.15, 0.3, 0.34, 0.26)
    }
  }
}
const woodmill = (k: Kit, l: number) => {
  k.box(0xa57c52, 0, 0.04, 0, 2.6, 0.08, 2.5)
  for (const x of [-1, 0.35]) for (const z of [-0.95, 0.35]) k.rod(timber, x, 0.6, z, 0.07, 1.2, { n: 6 })
  k.roof(l > 1 ? slate : l ? tile : straw, -0.32, 1.18, -0.3, 1.9, 0.62, 1.75)
  k.box(0x9d7146, -0.32, 0.5, -0.95, 1.4, 0.8, 0.08)
  k.box(timber, -0.32, 0.36, -0.2, 1.5, 0.14, 0.46)
  k.rod(0xb98a58, -0.2, 0.52, -0.2, 0.12, 1.3, { rz: back / 2, n: 8 })
  const logs = [
    [0, 0.16],
    [0.32, 0.16],
    [0.64, 0.16],
    [0.16, 0.42],
    [0.48, 0.42],
    [0.32, 0.68],
  ]
  for (const [z, y] of logs.slice(0, l ? 6 : 3)) {
    k.rod(0x855632, 0.9, y, 0.4 + z, 0.14, 1.15, { rz: back / 2, n: 8 })
    k.rod(0xe5c08a, 0.9, y, 0.4 + z, 0.115, 1.17, { rz: back / 2, n: 8 })
  }
  for (let i = 0; i < 4 + l; i++)
    k.box(0xe0b478, -0.75, 0.13 + i * 0.08, 0.95, 1.05, 0.06, 0.5, { ry: (i % 2) * 0.06 })
  k.rod(0xc99a62, 1.05, 0.14, -0.75, 0.2, 0.28)
  if (l) {
    house(k, 0.92, -0.7, 0.75, 1, 1.35, l > 1 ? slate : tile)
    k.window(0.92, 0.8, -1.22, back).window(1.31, 0.8, -0.7, back / 2)
    chimney(k, 1.1, 2, -0.6, 0.6)
  }
  if (l > 1) k.flag(-1.15, 1.2, -1.05, 1.1, 0.5)
}
const mine = (k: Kit, l: number) => {
  k.lump(0x9a968e, -0.45, 0.35, -0.55, 1.9, 1.5 + l * 0.35, 1.5)
  k.lump(0xaaa59b, 0.6, 0.25, -0.75, 1.4, 1.2 + l * 0.3, 1.1)
  k.lump(0x8d8982, -1, 0.15, 0.25, 0.9, 0.8, 0.9)
  k.box(0x2b2522, -0.3, 0.42, 0.18, 0.6, 0.75, 0.2)
  for (const x of [-0.65, 0.05]) k.box(timber, x, 0.45, 0.3, 0.12, 0.9, 0.12)
  k.box(timber, -0.3, 0.93, 0.3, 0.98, 0.14, 0.16)
  for (const x of [-0.48, -0.12]) k.box(0x6c6a6b, x, 0.03, 0.85, 0.05, 0.05, 1.1)
  for (let i = 0; i < 4; i++) k.box(dark, -0.3, 0.02, 0.42 + i * 0.28, 0.6, 0.04, 0.09)
  k.box(0x7a5a3e, -0.3, 0.27, 0.95, 0.5, 0.3, 0.5)
  for (const [x, z] of [
    [-0.42, 0.85],
    [-0.18, 1],
    [-0.3, 0.92],
  ])
    k.lump(0xc3beb4, x, 0.47, z, 0.24)
  k.rod(timber, 0.85, 1, 0.45, 0.08, 2, { n: 6 })
  k.box(timber, 0.55, 1.95, 0.45, 1.3, 0.1, 0.1)
  k.rod(0xd9c79c, 0.05, 1.5, 0.45, 0.018, 0.9, { n: 4 })
  k.box(0xcfc9be, 0.05, 0.98, 0.45, 0.34, 0.24, 0.26)
  for (let i = 0; i < 3 + l * 2; i++)
    k.box(0xc9c3b8, 0.75 + (i % 3) * 0.3, 0.13 + Math.floor(i / 3) * 0.24, 1.05, 0.27, 0.22, 0.3, {
      ry: k.random() * 0.2,
    })
  if (l) {
    house(k, 1.02, -0.1, 0.65, 0.8, 0.85, slate, true)
    k.window(1.02, 0.6, -0.52, back, 0.22)
  }
  if (l > 1) k.flag(-0.4, 1.35, -0.6, 1, 0.55)
}
const market = (k: Kit, l: number) => {
  k.box(0xc8b48e, 0, 0.04, 0, 2.7, 0.08, 2.6)
  house(k, 0, -0.5, 1.9, 1.15, 1 + l * 0.35, l > 1 ? slate : tile)
  door(k, 0, 0.1, 0, 0.42)
  k.window(-0.62, 0.68, 0.09).window(0.62, 0.68, 0.09)
  k.window(-0.55, 0.68, -1.09, back).window(0.2, 0.68, -1.09, back)
  if (l) k.window(0, 1.3, 0.09).window(0.55, 1.2, -1.09, back)
  chimney(k, 0.6, 1.75 + l * 0.35, -0.6, 0.8)
  for (const s of l ? [-1, 1] : [-1]) {
    const x = s * 0.8
    for (const dx of [-0.42, 0.42]) k.rod(timber, x + dx, 0.5, 1.12, 0.035, 1, { n: 5 })
    for (let i = 0; i < 5; i++)
      k.box(0xffffff, x - 0.4 + i * 0.2, 1.02, 0.86, 0.2, 0.05, 0.72, {
        rx: 0.3,
        kind: i % 2 ? Paint.solid : Paint.team,
      })
    k.box(0x9b6b41, x, 0.32, 0.85, 0.9, 0.1, 0.45)
    for (let i = 0; i < 4; i++)
      k.ball([0xd9503f, 0xf0c03e, 0x79ae45, 0xe58a3b][i], x - 0.3 + i * 0.2, 0.45, 0.85, 0.17)
    crate(k, x, 0.08, 0.85, 0.2)
  }
  if (!l) {
    crate(k, 0.65, 0.08, 0.75)
    crate(k, 1, 0.08, 0.85, 0.32, -0.3)
    barrel(k, 0.85, 0.4)
  }
  if (l > 1) k.flag(-0.85, 1.75, -0.5, 1.1, 0.5)
}
const road = (k: Kit, l: number) => {
  k.box(0xb9b0a0, 0, 0.04, 0, 3.1, 0.08, 3.1)
  for (let x = 0; x < 7; x++)
    for (let z = 0; z < 7; z++)
      if ((x - 3) ** 2 + (z - 3) ** 2 > 3)
        k.add(
          chamferTile(k.random()),
          (x + z) % 2 ? 0xd2c8b4 : 0xc3b8a4,
          (x - 3) * 0.43,
          0.09,
          (z - 3) * 0.43,
        )
  k.rod(slab, 0, 0.2, 0, 0.68, 0.3, { n: 14 })
  k.rod(0x58b7d6, 0, 0.36, 0, 0.56, 0.04, { n: 14 })
  k.rod(0xd8d2c4, 0, 0.6, 0, 0.12, 0.7, { n: 8 })
  if (l) k.rod(0xd8d2c4, 0, 0.92, 0, 0.12, 0.14, { top: 0.34, n: 10 })
  if (l > 1) k.ball(0xf0c445, 0, 1.22, 0, 0.34)
  for (const [x, z] of [
    [-1.2, -1.2],
    [1.2, 1.2],
    [1.2, -1.2],
    [-1.2, 1.2],
  ]) {
    k.rod(0x494a52, x, 0.55, z, 0.035, 1, { n: 5 })
    k.box(0xffd07a, x, 1.12, z, 0.17, 0.22, 0.17, { kind: Paint.window })
    k.rod(0x494a52, x, 1.28, z, 0.15, 0.1, { top: 0.02, n: 4 })
  }
  k.box(timber, -0.95, 0.24, 0, 0.2, 0.07, 0.8)
  k.box(timber, 0.95, 0.24, 0, 0.2, 0.07, 0.8)
}
function chamferTile(r: number) {
  return new Kit().box(0xffffff, 0, 0, 0, 0.38 + r * 0.02, 0.06, 0.38, { c: 0.02 }).done()
}
const barracks = (k: Kit, l: number) => {
  k.box(0xc0a77d, 0, 0.04, 0.2, 2.7, 0.08, 2.3)
  house(k, -0.2, -0.65, 2, 1.05, 0.95 + l * 0.2, 0x7c4037)
  door(k, -0.2, -0.1, 0, 0.5, 0.7)
  k.window(-0.85, 0.65, -0.11)
    .window(0.45, 0.65, -0.11)
    .window(-0.7, 0.65, -1.19, back)
    .window(0.3, 0.65, -1.19, back)
  const h = 1.7 + l * 0.35
  k.box(stone, 0.95, h / 2, -0.7, 0.75, h, 0.95)
  battlement(k, slab, h + 0.1, 0.8, 1, 0.95, -0.7)
  k.window(0.95, h - 0.5, -0.21, 0, 0.2, 0.34).window(0.95, h - 0.5, -1.19, back, 0.2, 0.34)
  k.flag(0.95, h, -0.7, 1.3, 0.75, 0.45)
  for (const x of [-1, -0.45]) {
    // Training dummies
    k.rod(timber, x, 0.4, 0.75, 0.04, 0.8, { n: 5 })
    k.ball(0xdcb56a, x, 0.6, 0.75, 0.3, 0.42, 0.26)
    k.box(timber, x, 0.66, 0.75, 0.6, 0.06, 0.06)
  }
  k.box(timber, 0.55, 0.4, 1.05, 0.95, 0.06, 0.06)
  for (const x of [0.12, 0.98]) k.box(timber, x, 0.3, 1.05, 0.07, 0.6, 0.07)
  for (let i = 0; i < 4 + l; i++) k.rod(0xcfd4d8, 0.24 + i * 0.13, 0.55, 1.0, 0.018, 1, { n: 4, rx: -0.12 })
  k.rod(0xffffff, 1.15, 0.5, 0.55, 0.24, 0.06, { rx: back / 2, ry: 0.4, kind: Paint.team, n: 12 })
}
const tower = (k: Kit, l: number) => {
  const h = 2.1 + l * 0.45
  k.rod(slab, 0, 0.16, 0, 1, 0.32, { n: 8 })
  if (l) {
    k.rod(stone, 0, h / 2 + 0.2, 0, 0.78, h, { top: 0.62, n: 10 })
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      k.box(shade(stone, 0.88), Math.sin(a) * 0.71, 0.5 + i * 0.21, Math.cos(a) * 0.71, 0.26, 0.13, 0.08, {
        ry: a,
      })
    }
  } else {
    for (const x of [-0.55, 0.55])
      for (const z of [-0.55, 0.55]) k.box(timber, x, h / 2 + 0.2, z, 0.16, h, 0.16)
    for (const s of [-1, 1]) {
      k.box(0x9b6b41, s * 0.55, 1.1, 0, 0.07, 0.1, 1.5, { rx: 0.8 })
      k.box(0x9b6b41, 0, 1.1, s * 0.55, 1.5, 0.1, 0.07, { rz: 0.8 })
    }
    for (let i = 0; i < 7; i++) k.box(0xb98650, 0, 0.4 + i * 0.28, 0.66, 0.34, 0.05, 0.06)
  }
  k.rod(l ? slab : 0xa3744a, 0, h + 0.28, 0, 0.72, 0.18, { top: 0.92, n: l ? 10 : 8 })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * back * 2
    k.box(l ? stone : timber, Math.sin(a) * 0.82, h + 0.52, Math.cos(a) * 0.82, 0.3, 0.3, 0.1, { ry: a })
  }
  for (const x of [-0.6, 0.6]) for (const z of [-0.5, 0.5]) k.rod(timber, x, h + 0.9, z, 0.045, 1, { n: 5 })
  k.rod(l > 1 ? slate : 0x7c4037, 0, h + 1.75, 0, 1.1, 0.8, { top: 0.03, n: 8 })
  k.flag(0, h + 2, 0, 0.9, 0.6)
}
const wall = (k: Kit, l: number) => {
  if (!l) {
    for (let i = 0; i < 12; i++) {
      const x = -1.55 + i * 0.282,
        h = 1.3 + (i % 3) * 0.08
      k.rod(i % 2 ? 0x96683f : 0xa87848, x, h / 2, 0.35, 0.14, h, { n: 7 })
      k.rod(0xd9b07a, x, h + 0.12, 0.35, 0.14, 0.26, { top: 0.01, n: 7 })
    }
    for (const y of [0.45, 1]) k.box(dark, 0, y, 0.2, 3.2, 0.1, 0.08)
  } else {
    const h = 1.35 + l * 0.25
    k.box(stone, 0, h / 2, 0.35, 3.3, h, 0.7)
    for (let i = 0; i < 14; i++)
      k.box(
        shade(stone, 0.88 + k.random() * 0.2),
        -1.4 + (i % 7) * 0.46,
        0.4 + Math.floor(i / 7) * 0.62,
        0.71,
        0.36,
        0.2,
        0.06,
      )
    for (let i = 0; i < 6; i++) k.box(slab, -1.45 + i * 0.58, h + 0.13, 0.62, 0.34, 0.28, 0.17)
    k.box(0xa3744a, 0, h - 0.25, -0.15, 3.2, 0.08, 0.4)
  }
  // Walkway, stakes and supplies fill the plot
  for (let i = 0; i < 5; i++)
    k.rod(0xa87848, -1.2 + i * 0.6, 0.3, 1.15, 0.07, 0.8, { rx: 0.7, top: 0.01, n: 5 })
  crate(k, -0.9, 0, -0.75)
  crate(k, -0.6, 0, -0.95, 0.34)
  barrel(k, 0.7, -0.8)
  bush(k, 1.2, -0.95, 0.4)
  k.flag(1.45, l ? 1.5 : 1, 0.35, 1, 0.5)
}
const wonder = (k: Kit) => {
  const marble = 0xf1ece0,
    gold = 0xf0c445
  k.box(0xd8d0bf, 0, 0.1, 0, 2.9, 0.2, 2.9)
  k.box(marble, 0, 0.3, 0, 2.5, 0.22, 2.5)
  k.box(marble, 0, 0.5, 0, 2.1, 0.2, 2.1)
  for (const x of [-0.8, 0.8])
    for (const z of [-0.8, 0.8]) {
      k.rod(marble, x, 1.3, z, 0.15, 1.45, { top: 0.12, n: 10 })
      k.box(marble, x, 0.66, z, 0.4, 0.14, 0.4)
      k.box(marble, x, 2.05, z, 0.42, 0.14, 0.42)
    }
  k.box(marble, 0, 2.22, 0, 2.2, 0.22, 2.2)
  k.rod(marble, 0, 2.45, 0, 0.95, 0.26, { n: 16 })
  k.add(new Kit().ball(0xffffff, 0, 0, 0, 1.65, 1.5, 1.65, { n: 2 }).done(), 0x4aa6a0, 0, 2.55, 0)
  k.rod(gold, 0, 3.45, 0, 0.12, 0.5, { top: 0.03 })
  k.ball(gold, 0, 3.75, 0, 0.26)
  // The river queen
  k.rod(gold, 0, 0.95, 0, 0.34, 0.75, { top: 0.16, n: 10 })
  k.ball(gold, 0, 1.45, 0, 0.3)
  k.rod(gold, 0, 1.66, 0, 0.12, 0.14, { top: 0.17, n: 6 })
  for (const [x, z] of [
    [-1.25, -1.25],
    [1.25, -1.25],
    [-1.25, 1.25],
    [1.25, 1.25],
  ]) {
    k.box(marble, x, 0.4, z, 0.3, 0.44, 0.3)
    k.ball(0xffc65a, x, 0.75, z, 0.24, 0.32, 0.24, { kind: Paint.glow })
  }
}
const hall = (k: Kit, l: number) => {
  k.box(slab, 0, 0.12, 0, 2.95, 0.24, 2.8)
  k.box(0xc9c3b6, 0, 0.26, 0, 2.7, 0.1, 2.55)
  const h = 1.35 + l * 0.3
  k.box(plaster, 0, 0.3 + h / 2, -0.1, 1.9, h, 1.7)
  for (const x of [-0.95, -0.32, 0.32, 0.95])
    for (const z of [-0.95, 0.75]) k.box(timber, x, 0.3 + h / 2, z, 0.1, h, 0.08)
  k.box(timber, 0, h * 0.6, 0.76, 1.95, 0.08, 0.06)
  k.box(timber, 0, h * 0.6, -0.96, 1.95, 0.08, 0.06)
  k.roof(l ? slate : tile, 0, h + 0.3, -0.1, 2.35, 0.95, 2.1, { rows: 5 })
  door(k, 0, 0.8, 0, 0.55, 0.85)
  for (const x of [-0.62, 0.62])
    k.window(x, 0.95, 0.77, 0, 0.32, 0.46).window(x, 0.95, -0.97, back, 0.32, 0.46)
  k.window(0, 0.95, -0.97, back, 0.32, 0.46)
  k.box(0xffffff, 0, 1.45, 0.86, 0.66, 0.5, 0.05, { kind: Paint.team })
  const t = 2.6 + l * 0.5
  const spire = (x: number, z: number, top: number, r: number) => {
    k.rod(stone, x, top / 2, z, r, top, { top: r * 0.88, n: 10 })
    k.rod(slab, x, top, z, r * 0.95, 0.16, { top: r * 1.15, n: 10 })
    k.rod(l ? slate : tile, x, top + r * 1.05, z, r * 1.25, r * 2, { top: 0.03, n: 10 })
    k.window(x, top - 0.45, z + r * 0.9, 0, 0.18, 0.32).window(x, top - 0.45, z - r * 0.9, back, 0.18, 0.32)
    k.flag(x, top + r * 1.9, z, 0.8, 0.55)
  }
  spire(-1.1, -0.85, t, 0.42)
  if (l) spire(1.1, -0.85, t - 0.3, 0.42)
  if (l > 1) {
    spire(1.12, 0.9, t - 1, 0.34)
    spire(-1.12, 0.9, t - 1, 0.34)
    k.ball(0xf0c445, 0, h + 1.5, -0.1, 0.34)
  }
  for (const x of [-0.42, 0.42]) k.box(0xffcf73, x, 0.85, 0.9, 0.12, 0.2, 0.12, { kind: Paint.window })
}
const makers: Record<Exclude<Tile, ''>, (k: Kit, level: number) => void> = {
  home,
  field,
  woodmill,
  mine,
  market,
  road,
  barracks,
  tower,
  wall,
  wonder,
  hall,
}
export function building(kind: Exclude<Tile, ''>, level: number) {
  const k = new Kit()
  makers[kind](k, level)
  return k.done()
}
function body(k: Kit, coat: number, hat?: number) {
  for (const [s, kind] of [
    [-1, Paint.legL],
    [1, Paint.legR],
  ] as const) {
    k.box(0x584637, s * 0.075, 0.15, 0, 0.1, 0.26, 0.11, { kind })
    k.box(0x3d2e25, s * 0.075, 0.035, 0.025, 0.11, 0.07, 0.17, { kind })
  }
  k.rod(coat, 0, 0.42, 0, 0.17, 0.36, { top: 0.12, n: 8, kind: Paint.shirt })
  for (const [s, kind] of [
    [-1, Paint.armL],
    [1, Paint.armR],
  ] as const) {
    k.box(coat, s * 0.18, 0.46, 0, 0.08, 0.2, 0.1, { kind })
    k.ball(0xf0c39c, s * 0.18, 0.33, 0, 0.09, 0.09, 0.09, { n: 0, kind })
  }
  k.ball(0xf3c8a2, 0, 0.72, 0, 0.27, 0.27, 0.26)
  for (const s of [-1, 1]) k.box(0x2d221e, s * 0.055, 0.73, 0.122, 0.03, 0.045, 0.02)
  if (hat !== undefined) k.ball(hat, 0, 0.78, -0.03, 0.29, 0.22, 0.27)
}
export const props = {
  sails(k: Kit) {
    for (let i = 0; i < 4; i++) {
      const a = (i * back) / 2,
        c = Math.cos(a),
        s = Math.sin(a)
      k.box(dark, -s * 0.55, c * 0.55, 0, 0.06, 1.1, 0.05, { rz: a })
      k.box(0xfff6e2, -s * 0.68 + c * 0.14, c * 0.68 + s * 0.14, 0.01, 0.26, 0.76, 0.025, { rz: a })
    }
    k.ball(dark, 0, 0, 0.04, 0.16)
  },
  saw(k: Kit) {
    k.rod(0xc9ced2, 0, 0, 0, 0.34, 0.03, { rx: back / 2, n: 14 })
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * back * 2
      k.box(0xe6eaed, Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0, 0.09, 0.09, 0.03, { rz: a })
    }
  },
  scaffold(k: Kit) {
    for (const x of [-1.25, 0, 1.25])
      for (const z of [-1.25, 1.25]) k.rod(0xc08f58, x, 1.1, z, 0.045, 2.2, { n: 5 })
    for (const y of [0.75, 1.5])
      for (const s of [-1, 1]) {
        k.box(0xd9a96c, 0, y, s * 1.25, 2.7, 0.06, 0.3)
        k.box(0xc08f58, s * 1.25, y, 0, 0.06, 0.06, 2.5)
      }
    k.box(0xc08f58, 0, 1.1, 1.28, 2.6, 0.06, 0.06, { rz: 0.62 })
    k.box(0xc08f58, 0, 1.1, -1.28, 2.6, 0.06, 0.06, { rz: -0.62 })
  },
  shroud(k: Kit) {
    // Unscouted military or workshop building under canvas
    k.box(0xffffff, 0, 0.72, 0, 1.9, 1.4, 1.7, { kind: Paint.team, c: 0.12 })
    k.box(0xe9dcc0, 0, 1.5, 0, 2.05, 0.2, 1.85, { c: 0.08 })
    for (const x of [-0.98, 0.98])
      for (const z of [-0.88, 0.88]) k.rod(timber, x, 0.85, z, 0.05, 1.7, { n: 5 })
    for (const s of [-1, 1]) k.box(0xe9dcc0, 0, 0.72, s * 0.87, 0.24, 1.42, 0.05)
    crate(k, 1.2, 0, 0.9)
    crate(k, -1.15, 0, 1, 0.34)
  },
  stakes(k: Kit) {
    for (const x of [-1.3, 1.3])
      for (const z of [-1.3, 1.3]) {
        k.rod(0xc79b68, x, 0.15, z, 0.045, 0.34, { n: 5 })
        k.box(0xffffff, x, 0.3, z, 0.11, 0.08, 0.11, { kind: Paint.team })
      }
  },
  citizen: (k: Kit) => {
    body(k, 0xffffff, 0x7c5230)
  },
  farmer: (k: Kit) => {
    body(k, 0xffffff)
    k.rod(0xe2be6b, 0, 0.83, 0, 0.23, 0.035, { n: 10 })
    k.rod(0xe2be6b, 0, 0.9, 0, 0.13, 0.13, { top: 0.09, n: 8 })
  },
  guard: (k: Kit) => {
    body(k, 0xffffff)
    k.rod(0xbac2c8, 0, 0.82, 0, 0.155, 0.16, { top: 0.05, n: 8 })
    k.rod(0x8c5f3a, 0.2, 0.62, 0.05, 0.02, 1.1, { n: 5, kind: Paint.armR })
    k.rod(0xdfe5e8, 0.2, 1.22, 0.05, 0.05, 0.2, { top: 0.005, n: 4, kind: Paint.armR })
    k.rod(0xffffff, -0.2, 0.42, 0.1, 0.17, 0.05, { rx: back / 2, kind: Paint.team, n: 10 })
    k.ball(0xe8d28a, -0.2, 0.42, 0.14, 0.09)
  },
  swordsman: (k: Kit) => {
    body(k, 0xffffff)
    k.rod(0xbac2c8, 0, 0.82, 0, 0.16, 0.15, { top: 0.08, n: 8 })
    k.box(0xffffff, 0, 0.95, -0.02, 0.04, 0.16, 0.2, { kind: Paint.team })
    k.box(0xe6ebee, 0.19, 0.58, 0.14, 0.035, 0.56, 0.06, { kind: Paint.armR, rx: 0.5 })
    k.box(0xc99a3e, 0.19, 0.36, 0.03, 0.14, 0.04, 0.06, { kind: Paint.armR })
    k.rod(0xffffff, -0.2, 0.42, 0.1, 0.19, 0.05, { rx: back / 2, kind: Paint.team, n: 10 })
  },
  archer: (k: Kit) => {
    body(k, 0xffffff, 0x3f6b3c)
    k.rod(0x8a5a38, -0.2, 0.5, 0.14, 0.02, 0.72, { n: 4, kind: Paint.armL })
    k.rod(0x9b6a3f, 0.05, 0.52, -0.16, 0.07, 0.34, { rz: 0.3, n: 6 })
  },
  rider: (k: Kit) => {
    const coat = 0x9a6a42
    for (const [x, z, kind] of [
      [-0.12, 0.26, 6],
      [0.12, 0.26, 7],
      [-0.12, -0.28, 7],
      [0.12, -0.28, 6],
    ] as const)
      k.box(shade(coat, 0.8), x, 0.17, z, 0.09, 0.34, 0.1, { kind })
    k.ball(coat, 0, 0.46, 0, 0.36, 0.36, 0.86)
    k.box(coat, 0, 0.68, 0.42, 0.16, 0.42, 0.2, { rx: 0.45 })
    k.box(coat, 0, 0.88, 0.6, 0.15, 0.16, 0.32, { rx: 0.25 })
    k.box(0x4a3021, 0, 0.74, 0.32, 0.05, 0.4, 0.14, { rx: 0.45 })
    k.box(0x4a3021, 0, 0.46, -0.47, 0.07, 0.34, 0.08, { rx: 0.25 })
    k.box(0xffffff, 0, 0.62, -0.02, 0.4, 0.06, 0.4, { kind: Paint.team })
    k.rod(0xffffff, 0, 0.84, -0.02, 0.15, 0.36, { top: 0.11, n: 8, kind: Paint.shirt })
    k.ball(0xf3c8a2, 0, 1.14, -0.02, 0.25)
    k.rod(0xbac2c8, 0, 1.24, -0.02, 0.15, 0.14, { top: 0.05, n: 8 })
    k.rod(0xdfe5e8, 0.2, 0.95, 0.35, 0.02, 1.2, { rx: 1.25, n: 4 })
  },
  ram(k: Kit) {
    for (const x of [-0.42, 0.42])
      for (const z of [-0.6, 0.6]) {
        k.rod(dark, x, 0.2, z, 0.2, 0.08, { rz: back / 2, n: 10 })
        k.rod(timber, x * 0.9, 0.6, z, 0.045, 0.9, { n: 5 })
      }
    k.box(timber, 0, 0.26, 0, 0.7, 0.08, 1.6)
    k.roof(0x7c4037, 0, 1, 0, 1.7, 0.4, 1.1, { ry: back / 2, rows: 3 })
    k.rod(0x855632, 0, 0.62, 0.25, 0.13, 1.9, { rx: back / 2, n: 8 })
    k.rod(0x777f86, 0, 0.62, 1.25, 0.16, 0.26, { rx: back / 2, top: 0.1, n: 8 })
  },
  sack(k: Kit) {
    k.ball(0xead09a, 0, 0.12, 0, 0.28, 0.3, 0.24)
    k.rod(0xc9a867, 0, 0.29, 0, 0.04, 0.09, { top: 0.08, n: 6 })
  },
  log(k: Kit) {
    for (const [x, y] of [
      [-0.07, 0.07],
      [0.07, 0.07],
      [0, 0.19],
    ])
      k.rod(0x9b6a3f, x, y, 0, 0.065, 0.62, { rx: back / 2, n: 6 })
  },
  block(k: Kit) {
    k.box(0xcbc5ba, 0, 0.12, 0, 0.27, 0.23, 0.25)
  },
  chest(k: Kit) {
    k.box(0x9b5f34, 0, 0.1, 0, 0.3, 0.2, 0.22)
    k.box(0xf0c445, 0, 0.21, 0, 0.26, 0.06, 0.18)
  },
  raft(k: Kit) {
    for (let i = 0; i < 6; i++)
      k.rod(i % 2 ? 0x9b6a3f : 0xad7b4b, -0.6 + i * 0.24, 0.05, 0, 0.12, 2.6, { rx: back / 2, n: 7 })
    for (const z of [-0.8, 0.8]) k.box(dark, 0, 0.18, z, 1.45, 0.07, 0.12)
    k.flag(0, 0.15, -1.1, 1.5, 0.7, 0.5)
  },
  barge(k: Kit) {
    k.box(0x7a4d2e, 0, 0.12, 0, 0.95, 0.36, 2.1, { c: 0.12 })
    k.box(0xa3744a, 0, 0.31, 0, 0.78, 0.05, 1.85)
    k.box(0x7a4d2e, 0, 0.32, 1.15, 0.6, 0.34, 0.4, { rx: -0.4, c: 0.1 })
    k.box(0x7a4d2e, 0, 0.38, -1.08, 0.85, 0.4, 0.3, { rx: 0.25, c: 0.08 })
    k.rod(timber, 0, 1.25, 0.15, 0.05, 1.9, { n: 6 })
    k.box(timber, 0, 2, 0.15, 1.3, 0.06, 0.06)
    k.box(0xfff3da, 0, 1.45, 0.24, 1.2, 1.05, 0.05, { rx: 0.06 })
    k.box(0xffffff, 0, 1.45, 0.275, 0.34, 1.06, 0.04, { rx: 0.06, kind: Paint.team })
    crate(k, 0.12, 0.33, -0.55, 0.32)
    crate(k, -0.2, 0.33, -0.35, 0.26)
    k.ball(0xead09a, 0.18, 0.46, -0.15, 0.28)
  },
  skiff(k: Kit) {
    k.box(0xb4794a, 0, 0.08, 0, 0.5, 0.2, 1.1, { c: 0.08 })
    k.box(0x8a5a38, 0, 0.17, 0, 0.36, 0.04, 0.9)
    k.box(0xe2b75a, 0, 0.2, 0.05, 0.4, 0.05, 0.12)
    k.rod(0xffffff, 0, 0.38, -0.1, 0.13, 0.32, { top: 0.1, n: 7, kind: Paint.shirt })
    k.ball(0xf3c8a2, 0, 0.64, -0.1, 0.22)
    k.rod(0xe2be6b, 0, 0.74, -0.1, 0.2, 0.05, { n: 9 })
    k.rod(0x7a5536, 0.2, 0.62, 0.4, 0.012, 1.1, { rx: 0.9, n: 4 })
  },
  sheep(k: Kit) {
    for (const [x, z, kind] of [
      [-0.08, 0.13, 6],
      [0.08, 0.13, 7],
      [-0.08, -0.13, 7],
      [0.08, -0.13, 6],
    ] as const)
      k.box(0x3a322d, x, 0.09, z, 0.05, 0.18, 0.05, { kind })
    k.lump(0xf6f1e6, 0, 0.29, 0, 0.36, 0.3, 0.48)
    k.ball(0x3a322d, 0, 0.36, 0.27, 0.15, 0.17, 0.2)
  },
  bird(k: Kit) {
    k.ball(0xf4f4f0, 0, 0, 0, 0.12, 0.1, 0.32)
    k.box(0xe8e8e4, -0.24, 0.02, 0, 0.42, 0.02, 0.15, { rz: -0.2 })
    k.box(0xe8e8e4, 0.24, 0.02, 0, 0.42, 0.02, 0.15, { rz: 0.2 })
  },
  arrow(k: Kit) {
    k.rod(0x6b4630, 0, 0, 0, 0.02, 0.6, { rx: back / 2, n: 4 })
    k.rod(0xdfe5e8, 0, 0, 0.34, 0.045, 0.12, { rx: back / 2, top: 0.005, n: 4 })
    k.box(0xffffff, 0, 0, -0.26, 0.1, 0.02, 0.12, { kind: Paint.team })
  },
  oak(k: Kit) {
    k.rod(0x7a5236, 0, 0.55, 0, 0.17, 1.2, { top: 0.1, n: 6 })
    k.lump(0x63a045, 0, 1.75, 0, 1.6, 1.35, 1.6, { kind: Paint.leaf })
    k.lump(0x74b251, 0.5, 1.45, 0.3, 1, 0.85, 1, { kind: Paint.leaf })
    k.lump(0x578f3d, -0.5, 1.4, -0.25, 1.1, 0.9, 1, { kind: Paint.leaf })
    k.lump(0x80bd58, -0.1, 2.3, 0.1, 0.95, 0.7, 0.9, { kind: Paint.leaf })
  },
  pine(k: Kit) {
    k.rod(0x6e4a32, 0, 0.35, 0, 0.13, 0.8, { n: 6 })
    for (let i = 0; i < 4; i++)
      k.rod([0x2f6b46, 0x357650, 0x3c8157, 0x458d5f][i], 0, 0.85 + i * 0.55, 0, 0.92 - i * 0.2, 0.85, {
        top: 0.05,
        n: 8,
        ry: i,
      })
  },
  rock(k: Kit) {
    k.lump(0xa19c93, 0, 0.18, 0, 0.9, 0.65, 0.75)
    k.lump(0x8f8b84, 0.45, 0.1, 0.25, 0.45, 0.36, 0.42)
  },
  tuft(k: Kit) {
    for (let i = 0; i < 5; i++)
      k.rod(0x7fb04c, (k.random() - 0.5) * 0.4, 0.16, (k.random() - 0.5) * 0.4, 0.05, 0.36, {
        top: 0.005,
        n: 3,
        kind: Paint.leaf,
        rz: k.random() * 0.6 - 0.3,
      })
    for (let i = 0; i < 2; i++)
      k.ball([0xffe27a, 0xfff6f0][i], (i - 0.5) * 0.26, 0.32, i * 0.16 - 0.1, 0.11, 0.08, 0.11, { n: 0 })
  },
  reed(k: Kit) {
    for (let i = 0; i < 6; i++) {
      const x = (k.random() - 0.5) * 0.5,
        z = (k.random() - 0.5) * 0.5
      k.rod(0x88a84a, x, 0.4, z, 0.03, 0.9, {
        top: 0.01,
        n: 4,
        kind: Paint.leaf,
        rz: k.random() * 0.3 - 0.15,
      })
      if (i % 2) k.rod(0x7b4f2c, x, 0.82, z, 0.045, 0.2, { n: 5 })
    }
  },
  bridge(k: Kit) {
    // Spans the river along z
    const n = 13,
      half = 6.4,
      top = (z: number) => 0.18 + 0.95 * Math.cos((z / half) * (back / 2)) ** 1.2
    for (let i = 0; i < n; i++) {
      const z = -half + ((i + 0.5) / n) * half * 2,
        y = top(z),
        slope = (top(z + 0.2) - top(z - 0.2)) / 0.4
      k.box(i % 2 ? 0xc4bcad : 0xcfc7b8, 0, y, z, 1.9, 0.2, 1.05, { rx: -Math.atan(slope) })
      for (const s of [-1, 1]) {
        k.box(slab, s * 0.92, y + 0.3, z, 0.2, 0.5, 1.02, { rx: -Math.atan(slope) })
        if (i % 3 === 0) k.box(stone, s * 0.92, y + 0.55, z, 0.32, 0.75, 0.32)
      }
    }
    for (const z of [-2.3, 2.3]) {
      k.box(slab, 0, -0.35, z, 1.7, 1.9, 0.9)
      k.box(stone, 1.05, -0.6, z, 0.5, 1.2, 0.5, { ry: back / 4 })
      k.box(stone, -1.05, -0.6, z, 0.5, 1.2, 0.5, { ry: back / 4 })
    }
    for (const x of [-0.92, 0.92])
      for (const z of [-half + 0.2, half - 0.2]) {
        k.box(stone, x, 0.75, z, 0.42, 1.5, 0.42)
        k.box(0xffcf73, x, 1.62, z, 0.2, 0.24, 0.2, { kind: Paint.window })
        k.flag(x, 1.5, z, 1.2, 0.6)
      }
  },
  landing(k: Kit) {
    // Unfinished bridge: two jetties waiting for an owner
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++)
        k.box(i % 2 ? 0xa3744a : 0xb58350, 0, 0.16, s * (6.3 - i * 0.44), 1.7, 0.1, 0.4)
      for (const x of [-0.75, 0.75])
        for (const z of [4.6, 6.1]) k.rod(timber, x, 0, s * z, 0.08, 1.2, { n: 6 })
      k.lump(slab, 1.4, 0.15, s * 6.6, 0.7, 0.5, 0.6)
      k.box(0xc9c3b8, -1.4, 0.14, s * 6.7, 0.5, 0.28, 0.35)
      k.box(0xc9c3b8, -1.35, 0.4, s * 6.7, 0.35, 0.24, 0.3)
    }
  },
  dock(k: Kit) {
    for (let i = 0; i < 6; i++) k.box(i % 2 ? 0xa3744a : 0xb58350, 0, 0.14, i * 0.4, 1.1, 0.09, 0.36)
    for (const x of [-0.5, 0.5]) for (const z of [0.1, 1.9]) k.rod(timber, x, 0, z, 0.07, 1.1, { n: 6 })
    barrel(k, 0.35, 0.1)
    crate(k, -0.3, 0.18, 0.2, 0.26)
  },
}
export type Prop = keyof typeof props
export function prop(name: Prop) {
  const k = new Kit()
  props[name](k)
  return k.done()
}
